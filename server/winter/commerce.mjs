import {createHash} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const text=(value,max,label)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail(400,label+'无效');return value.trim()};
const id=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{2,64}$/.test(value))fail(400,'编号无效');return value};
const integer=(value,min,max)=>{if(!Number.isSafeInteger(value)||value<min||value>max)fail(400,'整数范围无效');return value};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function createCommerce({db,tx,now,verify,balanceTenths,debit,audit,assetExists=()=>false}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_products(id TEXT PRIMARY KEY,draft TEXT NOT NULL,published TEXT,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_offers(id TEXT PRIMARY KEY,product_id TEXT NOT NULL REFERENCES winter_products(id),draft TEXT NOT NULL,published TEXT,revision INTEGER NOT NULL,sold INTEGER NOT NULL DEFAULT 0 CHECK(sold>=0),updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_inventory(user_id TEXT NOT NULL REFERENCES users(id),product_id TEXT NOT NULL REFERENCES winter_products(id),quantity INTEGER NOT NULL CHECK(quantity>=0),first_at TEXT NOT NULL,PRIMARY KEY(user_id,product_id));
 CREATE TABLE IF NOT EXISTS winter_orders(user_id TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,payload_hash TEXT NOT NULL,offer_id TEXT NOT NULL REFERENCES winter_offers(id),quantity INTEGER NOT NULL CHECK(quantity>0),result TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_id));
 CREATE TABLE IF NOT EXISTS winter_movements(id INTEGER PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),product_id TEXT NOT NULL REFERENCES winter_products(id),delta INTEGER NOT NULL,source TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,product_id,source));`);
 const row=(table,key)=>db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id(key));
 function guard(body,old){if(body.confirmed!==true||!Number.isSafeInteger(body.expectedRevision))fail(400,'请确认操作并提供版本');if((old?.revision||0)!==body.expectedRevision)fail(409,'配置已变化，请重新读取')}
 const VALID_KINDS=['souvenir','badge','medal','avatar_frame','title','coins','jiubi','makeup_checkin'];
 const UNIQUE_COSMETIC_KINDS=new Set(['avatar_frame','medal','title']);
 const VALID_FULFILLMENT=new Set(['virtual','physical']);
 const VALID_FULFILL_STATUS=new Set(['pending','shipped','completed','cancelled']);
 function makeVoucherCode(userId,requestId){
  const h=createHash('sha256').update(userId+':'+requestId).digest('hex').toUpperCase();
  return 'BZM-'+h.slice(0,4)+'-'+h.slice(4,8);
 }
 function product(body){
  if(!['N','R','SR','SSR','UR'].includes(body.rarity))fail(400,'稀有度无效');
  const kind=body.kind===undefined||body.kind===null||body.kind===''?'souvenir':String(body.kind);
  if(!VALID_KINDS.includes(kind))fail(400,'奖品类型无效');
  const fulfillment=body.fulfillment===undefined||body.fulfillment===null||body.fulfillment===''?'virtual':String(body.fulfillment);
  if(!VALID_FULFILLMENT.has(fulfillment))fail(400,'履约方式无效');
  let grantAmount=1;
  if(['coins','jiubi','makeup_checkin'].includes(kind)){
   const raw=body.grantAmount===undefined||body.grantAmount===null||body.grantAmount===''?1:Number(body.grantAmount);
   if(kind==='coins'){
    if(!Number.isFinite(raw)||raw<=0||raw>100000||Math.round(raw*10)!==raw*10)fail(400,'金币数量须为 0.1 至 100000（最多一位小数）');
   }else{
    if(!Number.isSafeInteger(raw)||raw<1||raw>100000)fail(400,'数量/次数须为 1 至 100000 的整数');
   }
   grantAmount=raw;
  }
  const disabled=body.disabled===true;
  const sortOrder=body.sortOrder===undefined||body.sortOrder===null||body.sortOrder===''?0:Number(body.sortOrder);
  if(!Number.isSafeInteger(sortOrder)||Math.abs(sortOrder)>100000)fail(400,'排序值须为整数');
  if(!Array.isArray(body.channels)||!body.channels.length||body.channels.some(c=>!['shop','gacha','checkin','special'].includes(c)))fail(400,'获取途径无效');
  const assets={};if(!body.assets||typeof body.assets!=='object'||Array.isArray(body.assets))fail(400,'素材配置无效');
  for(const [key,url]of Object.entries(body.assets)){if(!['front','back','thumb'].includes(key)||typeof url!=='string'||!/^\/assets\/souvenirs\/[a-f0-9]{64}\.(?:webp|png|jpg)$/.test(url))fail(400,'素材必须引用受管理的纪念品图片');assets[key]=url}
  return {id:id(body.id),name:text(body.name,100,'名称'),description:typeof body.description==='string'&&body.description.length<=2000?body.description:fail(400,'说明无效'),series:text(body.series,80,'系列'),rarity:body.rarity,kind,fulfillment,grantAmount,disabled,sortOrder,channels:[...new Set(body.channels)].sort(),assets,placeholder:!assets.front};
 }
 function offer(body){
  if(typeof body.enabled!=='boolean')fail(400,'开放状态无效');
  const startsAt=body.startsAt===null?null:new Date(body.startsAt),endsAt=body.endsAt===null?null:new Date(body.endsAt);
  if(body.startsAt!==null&&(typeof body.startsAt!=='string'||!Number.isFinite(+startsAt))||body.endsAt!==null&&(typeof body.endsAt!=='string'||!Number.isFinite(+endsAt)))fail(400,'时间无效');
  if(startsAt&&endsAt&&startsAt>=endsAt)fail(400,'结束时间必须晚于开始时间');
  return {id:id(body.id),productId:id(body.productId),priceTenths:integer(body.priceTenths,1,10000000),stock:integer(body.stock,0,10000000),perUserLimit:integer(body.perUserLimit,1,100000),enabled:body.enabled,startsAt:startsAt?.toISOString()||null,endsAt:endsAt?.toISOString()||null};
 }
 const withKind=p=>p?{kind:'souvenir',fulfillment:'virtual',grantAmount:1,disabled:false,sortOrder:0,...p}:null;
 function adminList(){return {products:db.prepare('SELECT * FROM winter_products ORDER BY id').all().map(r=>({id:r.id,draft:withKind(JSON.parse(r.draft)),published:withKind(r.published?JSON.parse(r.published):null),revision:r.revision})).sort((a,b)=>(a.draft.sortOrder-b.draft.sortOrder)||a.id.localeCompare(b.id)),offers:db.prepare('SELECT * FROM winter_offers ORDER BY id').all().map(r=>({id:r.id,draft:JSON.parse(r.draft),published:r.published?JSON.parse(r.published):null,revision:r.revision,sold:r.sold}))}}
 function saveProduct(body){const config=product(body);return tx(()=>{const old=row('winter_products',config.id);guard(body,old);db.prepare('INSERT INTO winter_products VALUES(?,?,NULL,1,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,revision=winter_products.revision+1,updated_at=excluded.updated_at').run(config.id,JSON.stringify(config),now());audit('winter.product.draft',{id:config.id,kind:config.kind,fulfillment:config.fulfillment,disabled:config.disabled});return adminList()})}
 function publishProduct(body){return tx(()=>{const old=row('winter_products',body.id);guard(body,old);if(!old)fail(404,'商品不存在');const config=product(JSON.parse(old.draft));if(Object.values(config.assets).some(url=>!assetExists(url)))fail(409,'素材文件不存在，请先上传再发布');db.prepare('UPDATE winter_products SET published=draft,revision=revision+1,updated_at=? WHERE id=?').run(now(),old.id);audit('winter.product.publish',{id:old.id,kind:config.kind,fulfillment:config.fulfillment,disabled:config.disabled});return adminList()})}
 function saveOffer(body){const config=offer(body);return tx(()=>{const old=row('winter_offers',config.id);guard(body,old);if(!row('winter_products',config.productId))fail(400,'商品不存在');if(old&&old.product_id!==config.productId)fail(400,'已创建商品的关联不能更换');if(config.stock<(old?.sold||0))fail(400,'总库存不能低于已售数量');db.prepare('INSERT INTO winter_offers VALUES(?,?,?,NULL,1,0,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,revision=winter_offers.revision+1,updated_at=excluded.updated_at').run(config.id,config.productId,JSON.stringify(config),now());audit('winter.offer.draft',{id:config.id});return adminList()})}
 function publishOffer(body){return tx(()=>{const old=row('winter_offers',body.id);guard(body,old);if(!old)fail(404,'上架记录不存在');const config=offer(JSON.parse(old.draft)),p=row('winter_products',config.productId);if(!p?.published||!JSON.parse(p.published).channels.includes('shop'))fail(400,'商品尚未发布或未开放商店途径');if(config.stock<old.sold)fail(409,'库存已经变化');db.prepare('UPDATE winter_offers SET published=draft,revision=revision+1,updated_at=? WHERE id=?').run(now(),old.id);audit('winter.offer.publish',{id:old.id});return adminList()})}
 function catalog(){return db.prepare('SELECT id,published,revision FROM winter_products WHERE published IS NOT NULL ORDER BY id').all().map(r=>({...withKind(JSON.parse(r.published)),revision:r.revision})).sort((a,b)=>(a.sortOrder-b.sortOrder)||a.id.localeCompare(b.id))}
 const inventory=userId=>db.prepare('SELECT product_id AS productId,quantity,first_at AS firstAt FROM winter_inventory WHERE user_id=? ORDER BY product_id').all(userId).map(r=>({...r}));
 function quote(userId,body){verify(userId);const r=row('winter_offers',body.offerId);if(!r?.published)fail(404,'商品未上架');const o=JSON.parse(r.published),pRow=row('winter_products',o.productId),quantity=integer(body.quantity,1,100),at=Date.parse(now());if(!pRow?.published)fail(409,'商品当前不可购买');const p=withKind(JSON.parse(pRow.published));if(p.disabled||!p.channels.includes('shop')||!o.enabled||(o.startsAt&&at<Date.parse(o.startsAt))||(o.endsAt&&at>=Date.parse(o.endsAt)))fail(409,'商品当前不可购买');
  if(UNIQUE_COSMETIC_KINDS.has(p.kind)){
   const ownedQty=db.prepare('SELECT COALESCE(quantity,0) q FROM winter_inventory WHERE user_id=? AND product_id=?').get(userId,o.productId)?.q||0;
   if(ownedQty>0)fail(409,'你已拥有该装扮，无需重复购买');
   if(quantity>1)fail(400,'装扮类商品单次仅限购买 1 件');
  }
  const purchased=db.prepare('SELECT COALESCE(SUM(quantity),0) n FROM winter_orders WHERE user_id=? AND offer_id=?').get(userId,r.id).n;
  if(purchased+quantity>o.perUserLimit)fail(409,'超过限购数量');if(r.sold+quantity>o.stock)fail(409,'库存不足');const totalTenths=o.priceTenths*quantity;
  return {offerId:o.id,productId:o.productId,quantity,totalTenths,quoteId:digest([userId,o,pRow.published,quantity])};
 }
 function buy(userId,body){verify(userId);const payload={offerId:id(body.offerId),quantity:integer(body.quantity,1,100),quoteId:text(body.quoteId,64,'报价编号')},requestId=id(body.requestId),hash=digest(payload);
  return tx(()=>{const prior=db.prepare('SELECT * FROM winter_orders WHERE user_id=? AND request_id=?').get(userId,requestId);if(prior){if(prior.payload_hash!==hash)fail(409,'请求编号已用于其他内容');return JSON.parse(prior.result)}const q=quote(userId,payload);if(q.quoteId!==payload.quoteId)fail(409,'报价已经变化，请重新确认');if(balanceTenths(userId)<q.totalTenths)fail(409,'金币不足');
   const p=withKind(JSON.parse(row('winter_products',q.productId).published));debit(userId,q.totalTenths,'周边购买 '+requestId);
   db.prepare('UPDATE winter_offers SET sold=sold+? WHERE id=?').run(q.quantity,q.offerId);
   const addQty=p.kind==='makeup_checkin'?q.quantity*Math.max(1,Number(p.grantAmount||1)):q.quantity;
   db.prepare('INSERT INTO winter_inventory VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=winter_inventory.quantity+excluded.quantity').run(userId,q.productId,addQty,now());
   db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(userId,q.productId,addQty,'order:'+requestId,now());
   const isPhysical=p.fulfillment==='physical';
   const voucher=isPhysical?{code:makeVoucherCode(userId,requestId),status:'pending',note:'',updatedAt:now()}:null;
   const result={requestId,...q,product:p,fulfillment:p.fulfillment,voucher,coins:balanceTenths(userId)/10,inventory:inventory(userId),createdAt:now()};db.prepare('INSERT INTO winter_orders VALUES(?,?,?,?,?,?,?)').run(userId,requestId,hash,q.offerId,q.quantity,JSON.stringify(result),result.createdAt);audit('winter.order.paid',{userId,requestId,offerId:q.offerId,totalTenths:q.totalTenths,fulfillment:p.fulfillment,voucherCode:voucher?.code||null});return result;
  });
 }
 const orders=userId=>db.prepare('SELECT result FROM winter_orders WHERE user_id=? ORDER BY rowid DESC LIMIT 100').all(userId).map(r=>JSON.parse(r.result));
 function adminOrders({status='all',fulfillment='all',limit=120}={}){
  const parsedLimit=Number(limit);
  const pageSize=Number.isSafeInteger(parsedLimit)&&parsedLimit>0?Math.min(500,parsedLimit):120;
  const rows=db.prepare(`WITH orders AS (
   SELECT o.rowid AS sequence,o.user_id AS userId,o.request_id AS requestId,o.offer_id AS offerId,
          o.quantity,o.result,o.created_at AS createdAt,u.nickname,
          coalesce(nullif(json_extract(o.result,'$.fulfillment'),''),nullif(json_extract(o.result,'$.product.fulfillment'),''),'virtual') AS fulfillment
   FROM winter_orders o LEFT JOIN users u ON u.id=o.user_id
  )
  SELECT * FROM orders
  WHERE (?='all' OR fulfillment=?)
    AND (?='all' OR coalesce(nullif(json_extract(result,'$.voucher.status'),''),CASE WHEN fulfillment='physical' THEN 'pending' ELSE 'virtual' END)=?)
  ORDER BY sequence DESC LIMIT ?`).all(fulfillment,fulfillment,status,status,pageSize);
  const out=[];
  for(const r of rows){
   const parsed=JSON.parse(r.result);
   out.push({userId:r.userId,nickname:r.nickname||r.userId,requestId:r.requestId,offerId:r.offerId,productId:parsed.productId,productName:parsed.product?.name||parsed.productId,kind:parsed.product?.kind||'souvenir',fulfillment:r.fulfillment,quantity:r.quantity,totalTenths:parsed.totalTenths||0,voucher:parsed.voucher||null,createdAt:r.createdAt});
  }
  return out;
 }
 function fulfillOrder(body){
  const userId=text(body.userId,80,'岛民编号');
  const requestId=id(body.requestId);
  const nextStatus=String(body.status||'').trim();
  if(!VALID_FULFILL_STATUS.has(nextStatus))fail(400,'核销状态无效');
  const note=typeof body.note==='string'?body.note.trim().slice(0,300):'';
  return tx(()=>{
   const r=db.prepare('SELECT result FROM winter_orders WHERE user_id=? AND request_id=?').get(userId,requestId);
   if(!r)fail(404,'订单不存在');
   const parsed=JSON.parse(r.result);
   const fType=parsed.fulfillment||parsed.product?.fulfillment||'virtual';
   if(fType!=='physical'&&!parsed.voucher)fail(400,'该订单为虚拟直发商品，无需实体核销');
   parsed.fulfillment='physical';
   parsed.voucher={code:parsed.voucher?.code||makeVoucherCode(userId,requestId),status:nextStatus,note,updatedAt:now()};
   db.prepare('UPDATE winter_orders SET result=? WHERE user_id=? AND request_id=?').run(JSON.stringify(parsed),userId,requestId);
   audit('winter.order.fulfill',{userId,requestId,voucherCode:parsed.voucher.code,status:nextStatus,note});
   return parsed;
  });
 }
 function offers(){return db.prepare('SELECT published,sold FROM winter_offers WHERE published IS NOT NULL ORDER BY id').all().map(r=>({...JSON.parse(r.published),remaining:Math.max(0,JSON.parse(r.published).stock-r.sold)}))}
 return {adminList,saveProduct,publishProduct,saveOffer,publishOffer,catalog,offers,quote,buy,inventory,orders,adminOrders,fulfillOrder};
}
