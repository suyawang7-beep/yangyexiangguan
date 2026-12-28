import {createHash} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const text=(value,max,label)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail(400,label+'无效');return value.trim()};
const id=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{2,64}$/.test(value))fail(400,'编号无效');return value};
const integer=(value,min,max)=>{if(!Number.isSafeInteger(value)||value<min||value>max)fail(400,'整数范围无效');return value};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ASSET_URL=/^\/assets\/souvenirs\/[a-f0-9]{64}\.(?:webp|png|jpg)$/;
export const SHOP_CATEGORY_DEFAULTS=[
 {id:'badge',name:'徽章',sortOrder:10},
 {id:'fan',name:'透扇',sortOrder:20},
 {id:'card',name:'小卡',sortOrder:30},
 {id:'keychain',name:'钥匙扣',sortOrder:40},
 {id:'postcard',name:'明信片',sortOrder:50},
 {id:'wallpaper',name:'壁纸',sortOrder:60},
 {id:'other',name:'其他周边',sortOrder:90}
];
const SHOP_KINDS=new Set(['souvenir','badge','medal','avatar_frame','title','makeup_checkin']);
const UNIQUE_COSMETIC_KINDS=new Set(['avatar_frame','medal','title']);
export function createCommerce({db,tx,now,verify,balanceTenths,debit,audit,assetExists=()=>false}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_products(id TEXT PRIMARY KEY,draft TEXT NOT NULL,published TEXT,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_offers(id TEXT PRIMARY KEY,product_id TEXT NOT NULL REFERENCES winter_products(id),draft TEXT NOT NULL,published TEXT,revision INTEGER NOT NULL,sold INTEGER NOT NULL DEFAULT 0 CHECK(sold>=0),updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_inventory(user_id TEXT NOT NULL REFERENCES users(id),product_id TEXT NOT NULL REFERENCES winter_products(id),quantity INTEGER NOT NULL CHECK(quantity>=0),first_at TEXT NOT NULL,PRIMARY KEY(user_id,product_id));
 CREATE TABLE IF NOT EXISTS winter_orders(user_id TEXT NOT NULL,request_id TEXT NOT NULL,payload_hash TEXT NOT NULL,offer_id TEXT NOT NULL REFERENCES winter_offers(id),quantity INTEGER NOT NULL CHECK(quantity>0),result TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_id));
 CREATE TABLE IF NOT EXISTS winter_movements(id INTEGER PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),product_id TEXT NOT NULL REFERENCES winter_products(id),delta INTEGER NOT NULL,source TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,product_id,source));
 CREATE TABLE IF NOT EXISTS winter_shop_categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,sort_order INTEGER NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);`);
 for(const c of SHOP_CATEGORY_DEFAULTS)db.prepare('INSERT OR IGNORE INTO winter_shop_categories(id,name,sort_order,enabled,revision,updated_at) VALUES(?,?,?,1,1,?)').run(c.id,c.name,c.sortOrder,now());
 const row=(table,key)=>db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id(key));
 function guard(body,old){if(body.confirmed!==true||!Number.isSafeInteger(body.expectedRevision))fail(400,'请确认操作并提供版本');if((old?.revision||0)!==body.expectedRevision)fail(409,'配置已变化，请重新读取')}
 const VALID_KINDS=['souvenir','badge','medal','avatar_frame','title','coins','jiubi','makeup_checkin'];
 const VALID_FULFILLMENT=new Set(['virtual','physical']);
 const VALID_FULFILL_STATUS=new Set(['pending','shipped','completed','cancelled']);
 const VALID_RARITY=new Set(['N','R','SR','SSR','UR']);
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
  for(const [key,url]of Object.entries(body.assets)){if(!['front','back','thumb'].includes(key)||typeof url!=='string'||!ASSET_URL.test(url))fail(400,'素材必须引用受管理的纪念品图片');assets[key]=url}
  return {id:id(body.id),name:text(body.name,100,'名称'),description:typeof body.description==='string'&&body.description.length<=2000?body.description:fail(400,'说明无效'),series:text(body.series,80,'系列'),rarity:body.rarity,kind,fulfillment,grantAmount,disabled,sortOrder,channels:[...new Set(body.channels)].sort(),assets,placeholder:!assets.front};
 }
 function normalizeAssets(raw,label='素材配置无效'){
  if(raw===undefined||raw===null)return {};
  if(typeof raw!=='object'||Array.isArray(raw))fail(400,label);
  const assets={};
  for(const [key,url]of Object.entries(raw)){
   if(!['front','back','thumb'].includes(key)||typeof url!=='string'||!ASSET_URL.test(url))fail(400,'素材必须引用受管理的纪念品图片');
   assets[key]=url;
  }
  return assets;
 }
 function categories(includeDisabled=false){
  return db.prepare('SELECT id,name,sort_order AS sortOrder,enabled,revision,updated_at AS updatedAt FROM winter_shop_categories '+(includeDisabled?'':'WHERE enabled=1 ')+'ORDER BY sort_order,id').all().map(r=>({...r,enabled:!!r.enabled}));
 }
 function saveCategory(body){
  const cid=id(body.id),name=text(body.name,40,'周边类型名称');
  const sortOrder=body.sortOrder===undefined||body.sortOrder===null||body.sortOrder===''?0:Number(body.sortOrder);
  if(!Number.isSafeInteger(sortOrder)||Math.abs(sortOrder)>100000)fail(400,'排序值须为整数');
  if(typeof body.enabled!=='boolean')fail(400,'分类启用状态无效');
  return tx(()=>{
   const old=db.prepare('SELECT revision FROM winter_shop_categories WHERE id=?').get(cid);
   if((old?.revision||0)!==body.expectedRevision||body.confirmed!==true)fail(409,'分类配置已变化，请刷新确认');
   const ts=now();
   db.prepare('INSERT INTO winter_shop_categories(id,name,sort_order,enabled,revision,updated_at) VALUES(?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,sort_order=excluded.sort_order,enabled=excluded.enabled,revision=winter_shop_categories.revision+1,updated_at=excluded.updated_at').run(cid,name,sortOrder,body.enabled?1:0,ts);
   audit('winter.shop.category',{id:cid,name,enabled:body.enabled});
   return {categories:categories(true)};
  });
 }
 function normalizeItem(raw,{legacy=false}={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))fail(400,'商店商品目录信息无效');
  const name=text(raw.name,100,'商品名称');
  const description=typeof raw.description==='string'&&raw.description.length<=2000?raw.description:fail(400,'商品简介无效');
  const categoryRaw=raw.categoryId===undefined||raw.categoryId===null||raw.categoryId===''?null:id(raw.categoryId);
  if(categoryRaw&&!db.prepare('SELECT 1 FROM winter_shop_categories WHERE id=?').get(categoryRaw))fail(400,'周边类型不存在');
  const rawOcs=raw.ocIds===undefined||raw.ocIds===null?[]:raw.ocIds;
  if(!Array.isArray(rawOcs)||rawOcs.length>12||rawOcs.some(v=>typeof v!=='string'||!/^oc-[A-Za-z0-9_-]{8,30}$/.test(v)))fail(400,'关联 OC 无效');
  const ocIds=[...new Set(rawOcs)];
  for(const oc of ocIds)if(!db.prepare('SELECT 1 FROM oc_profiles WHERE id=?').get(oc))fail(400,'关联 OC 不存在');
  const kind=raw.kind===undefined||raw.kind===null||raw.kind===''?'souvenir':String(raw.kind);
  if(!legacy&&!SHOP_KINDS.has(kind))fail(400,'该商品类型不支持金币兑换（不支持扭蛋券、啾币等货币）');
  if(!VALID_KINDS.includes(kind))fail(400,'商品类型无效');
  const fulfillment=raw.fulfillment===undefined||raw.fulfillment===null||raw.fulfillment===''?'virtual':String(raw.fulfillment);
  if(!VALID_FULFILLMENT.has(fulfillment))fail(400,'履约方式无效');
  if(!legacy&&UNIQUE_COSMETIC_KINDS.has(kind)&&fulfillment!=='virtual')fail(400,'装扮类商品仅支持虚拟发放');
  let grantAmount=1;
  if(kind==='makeup_checkin'){
   const rawAmt=raw.grantAmount===undefined||raw.grantAmount===null||raw.grantAmount===''?1:Number(raw.grantAmount);
   if(!Number.isSafeInteger(rawAmt)||rawAmt<1||rawAmt>100)fail(400,'补签卡数量须为 1 至 100 的整数');
   grantAmount=rawAmt;
  }
  const rarity=VALID_RARITY.has(raw.rarity)?raw.rarity:'N';
  const series=typeof raw.series==='string'?raw.series.trim().slice(0,80):'';
  const edition=raw.edition==='limited'?'limited':'regular';
  const editionLabel=typeof raw.editionLabel==='string'?raw.editionLabel.trim().slice(0,30):'';
  const notes=typeof raw.notes==='string'&&raw.notes.length<=2000?raw.notes:fail(400,'兑换须知无效');
  const sortOrder=raw.sortOrder===undefined||raw.sortOrder===null||raw.sortOrder===''?0:Number(raw.sortOrder);
  if(!Number.isSafeInteger(sortOrder)||Math.abs(sortOrder)>100000)fail(400,'排序值须为整数');
  const assets=normalizeAssets(raw.assets);
  return {name,description,categoryId:categoryRaw,ocIds,kind,fulfillment,grantAmount,rarity,series,edition,editionLabel,notes,sortOrder,assets};
 }
 function legacyItemFromProduct(p){
  return {name:p.name||'未命名商品',description:p.description||'',categoryId:null,ocIds:[],kind:p.kind||'souvenir',fulfillment:p.fulfillment||'virtual',grantAmount:Number(p.grantAmount||1),rarity:VALID_RARITY.has(p.rarity)?p.rarity:'N',series:p.series||'',edition:'regular',editionLabel:'',notes:'',sortOrder:Number(p.sortOrder||0),assets:normalizeAssets(p.assets||{},'商品素材无效')};
 }
 function withItemDefaults(item){return {categoryId:null,ocIds:[],kind:'souvenir',fulfillment:'virtual',grantAmount:1,rarity:'N',series:'',edition:'regular',editionLabel:'',notes:'',sortOrder:0,assets:{},...item}}
 function offer(body){
  if(typeof body.enabled!=='boolean')fail(400,'开放状态无效');
  const startsAt=body.startsAt===null?null:new Date(body.startsAt),endsAt=body.endsAt===null?null:new Date(body.endsAt);
  if(body.startsAt!==null&&(typeof body.startsAt!=='string'||!Number.isFinite(+startsAt))||body.endsAt!==null&&(typeof body.endsAt!=='string'||!Number.isFinite(+endsAt)))fail(400,'时间无效');
  if(startsAt&&endsAt&&startsAt>=endsAt)fail(400,'结束时间必须晚于开始时间');
  const item=body.item===undefined||body.item===null?null:normalizeItem(body.item);
  return {id:id(body.id),productId:id(body.productId),priceTenths:integer(body.priceTenths,1,10000000),stock:integer(body.stock,0,10000000),perUserLimit:integer(body.perUserLimit,1,100000),enabled:body.enabled,startsAt:startsAt?.toISOString()||null,endsAt:endsAt?.toISOString()||null,item};
 }
 const withKind=p=>p?{kind:'souvenir',fulfillment:'virtual',grantAmount:1,disabled:false,sortOrder:0,...p}:null;
 function adminList(){return {products:db.prepare('SELECT * FROM winter_products ORDER BY id').all().map(r=>({id:r.id,draft:withKind(JSON.parse(r.draft)),published:withKind(r.published?JSON.parse(r.published):null),revision:r.revision})).sort((a,b)=>(a.draft.sortOrder-b.draft.sortOrder)||a.id.localeCompare(b.id)),offers:db.prepare('SELECT * FROM winter_offers ORDER BY id').all().map(r=>({id:r.id,draft:JSON.parse(r.draft),published:r.published?JSON.parse(r.published):null,revision:r.revision,sold:r.sold})),categories:categories(true)}}
 function saveProduct(body){const config=product(body);return tx(()=>{const old=row('winter_products',config.id);guard(body,old);db.prepare('INSERT INTO winter_products VALUES(?,?,NULL,1,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,revision=winter_products.revision+1,updated_at=excluded.updated_at').run(config.id,JSON.stringify(config),now());audit('winter.product.draft',{id:config.id,kind:config.kind,fulfillment:config.fulfillment,disabled:config.disabled});return adminList()})}
 function publishProduct(body){return tx(()=>{const old=row('winter_products',body.id);guard(body,old);if(!old)fail(404,'商品不存在');const config=product(JSON.parse(old.draft));if(Object.values(config.assets).some(url=>!assetExists(url)))fail(409,'素材文件不存在，请先上传再发布');db.prepare('UPDATE winter_products SET published=draft,revision=revision+1,updated_at=? WHERE id=?').run(now(),old.id);audit('winter.product.publish',{id:old.id,kind:config.kind,fulfillment:config.fulfillment,disabled:config.disabled});return adminList()})}
 function ensureMasterForOffer(productId,item){
  if(row('winter_products',productId))return;
  if(!item)fail(400,'商品不存在');
  const draft={id:productId,name:item.name,description:item.description,series:item.series||'岛民 OC 周边',rarity:item.rarity||'N',kind:item.kind||'souvenir',fulfillment:item.fulfillment||'virtual',grantAmount:item.grantAmount||1,disabled:false,sortOrder:item.sortOrder||0,channels:['shop'],assets:item.assets||{},placeholder:!item.assets?.front};
  db.prepare('INSERT INTO winter_products(id,draft,published,revision,updated_at) VALUES(?,?,NULL,1,?)').run(productId,JSON.stringify(draft),now());
 }
 function legacyPublishedItem(productId){
  const pRow=row('winter_products',productId);
  if(!pRow?.published)fail(400,'商品尚未发布或未开放商店途径');
  const p=withKind(JSON.parse(pRow.published));
  if(!Array.isArray(p.channels)||!p.channels.includes('shop'))fail(400,'商品尚未发布或未开放商店途径');
  return legacyItemFromProduct(p);
 }
 function saveOffer(body){const config=offer(body);return tx(()=>{const old=row('winter_offers',config.id);guard(body,old);if(!row('winter_products',config.productId))ensureMasterForOffer(config.productId,config.item);if(old&&old.product_id!==config.productId)fail(400,'已创建商品的关联不能更换');if(config.stock<(old?.sold||0))fail(400,'总库存不能低于已售数量');db.prepare('INSERT INTO winter_offers VALUES(?,?,?,NULL,1,0,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,revision=winter_offers.revision+1,updated_at=excluded.updated_at').run(config.id,config.productId,JSON.stringify(config),now());audit('winter.offer.draft',{id:config.id});return adminList()})}
 function publishOffer(body){return tx(()=>{const old=row('winter_offers',body.id);guard(body,old);if(!old)fail(404,'上架记录不存在');const config=offer(JSON.parse(old.draft));let configItem=config.item;
  if(!configItem)configItem=legacyPublishedItem(config.productId);
  else {
   if(Object.values(configItem.assets||{}).some(url=>!assetExists(url)))fail(409,'素材文件不存在，请先上传再发布');
  }
  if(config.stock<old.sold)fail(409,'库存已经变化');
  const published={...config,item:configItem};
  db.prepare('UPDATE winter_offers SET published=?,revision=revision+1,updated_at=? WHERE id=?').run(JSON.stringify(published),now(),old.id);
  audit('winter.offer.publish',{id:old.id,productId:config.productId,categoryId:configItem.categoryId||null,kind:configItem.kind,fulfillment:configItem.fulfillment});
  return adminList()})}
 function catalog(){return db.prepare('SELECT id,published,revision FROM winter_products WHERE published IS NOT NULL ORDER BY id').all().map(r=>({...withKind(JSON.parse(r.published)),revision:r.revision})).sort((a,b)=>(a.sortOrder-b.sortOrder)||a.id.localeCompare(b.id))}
 function itemSnapshot(productId){const pRow=row('winter_products',productId);if(!pRow)return null;const raw=pRow.published||pRow.draft;return raw?withKind(JSON.parse(raw)):null}
 function offerSnapshot(offerRow){
  if(!offerRow?.published)return null;
  const o=JSON.parse(offerRow.published);
  if(o.item)return {offer:o,item:withItemDefaults(o.item)};
  const pRow=row('winter_products',o.productId);
  const p=pRow?(pRow.published||pRow.draft):null;
  if(!p)return null;
  return {offer:{...o,item:legacyItemFromProduct(JSON.parse(p))},item:{...legacyItemFromProduct(JSON.parse(p))}};
 }
 function shopItemView(entry){
  const {offer:o,item}=entry;
  const cat=o.item.categoryId?db.prepare('SELECT name FROM winter_shop_categories WHERE id=?').get(o.item.categoryId):null;
  return {...withItemDefaults(item),id:o.productId,offerId:o.id,productId:o.productId,categoryName:cat?.name||(o.item.categoryId?'': '待分类'),priceTenths:o.priceTenths,stock:o.stock,sold:offerRowSold(o.id),remaining:Math.max(0,o.stock-offerRowSold(o.id)),perUserLimit:o.perUserLimit,enabled:o.enabled,startsAt:o.startsAt,endsAt:o.endsAt};
 }
 function offerRowSold(offerId){return db.prepare('SELECT sold FROM winter_offers WHERE id=?').get(offerId)?.sold||0}
 function shopCatalog({admin=false}={}){
  const nowMs=Date.parse(now());
  const rows=db.prepare('SELECT * FROM winter_offers WHERE published IS NOT NULL ORDER BY id').all();
  const items=[];
  for(const r of rows){
   const entry=offerSnapshot(r);if(!entry)continue;
   const o=entry.offer;
   if(!admin){
    if(!o.enabled)continue;
    if(o.startsAt&&nowMs<Date.parse(o.startsAt))continue;
    if(o.endsAt&&nowMs>=Date.parse(o.endsAt))continue;
   }
   const view=shopItemView(entry);
   items.push(view);
  }
  items.sort((a,b)=>(a.sortOrder-b.sortOrder)||a.name.localeCompare(b.name)||a.offerId.localeCompare(b.offerId));
  return {items,categories:categories(false),serverTime:now(),timezone:'Asia/Shanghai'};
 }
 const inventory=userId=>db.prepare('SELECT product_id AS productId,quantity,first_at AS firstAt FROM winter_inventory WHERE user_id=? ORDER BY product_id').all(userId).map(r=>({...r}));
 function currentOfferItem(offerId){const r=row('winter_offers',offerId);if(!r?.published)fail(404,'商品未上架');const entry=offerSnapshot(r);if(!entry)fail(409,'商品目录数据缺失');return {row:r,...entry};}
 function quote(userId,body){verify(userId);const {row:r,offer:o,item:p}=currentOfferItem(body.offerId);const quantity=integer(body.quantity,1,100),at=Date.parse(now());if(!o.enabled||(o.startsAt&&at<Date.parse(o.startsAt))||(o.endsAt&&at>=Date.parse(o.endsAt)))fail(409,'商品当前不可购买');
  if(UNIQUE_COSMETIC_KINDS.has(p.kind)){
   const ownedQty=db.prepare('SELECT COALESCE(quantity,0) q FROM winter_inventory WHERE user_id=? AND product_id=?').get(userId,o.productId)?.q||0;
   if(ownedQty>0)fail(409,'你已拥有该装扮，无需重复购买');
   if(quantity>1)fail(400,'装扮类商品单次仅限购买 1 件');
  }
  const purchased=db.prepare('SELECT COALESCE(SUM(quantity),0) n FROM winter_orders WHERE user_id=? AND offer_id=?').get(userId,r.id).n;
  if(purchased+quantity>o.perUserLimit)fail(409,'超过限购数量');if(r.sold+quantity>o.stock)fail(409,'库存不足');const totalTenths=o.priceTenths*quantity;
  return {offerId:o.id,productId:o.productId,quantity,totalTenths,quoteId:digest([userId,o,r.published,quantity])};
 }
 function buy(userId,body){verify(userId);const payload={offerId:id(body.offerId),quantity:integer(body.quantity,1,100),quoteId:text(body.quoteId,64,'报价编号')},requestId=id(body.requestId),hash=digest(payload);
  return tx(()=>{const prior=db.prepare('SELECT * FROM winter_orders WHERE user_id=? AND request_id=?').get(userId,requestId);if(prior){if(prior.payload_hash!==hash)fail(409,'请求编号已用于其他内容');return JSON.parse(prior.result)}const q=quote(userId,payload);if(q.quoteId!==payload.quoteId)fail(409,'报价已经变化，请重新确认');if(balanceTenths(userId)<q.totalTenths)fail(409,'金币不足');
   const {offer:o,item:p}=currentOfferItem(q.offerId);const productView={...withItemDefaults(p),id:q.productId};
   debit(userId,q.totalTenths,'周边购买 '+requestId);
   db.prepare('UPDATE winter_offers SET sold=sold+? WHERE id=?').run(q.quantity,q.offerId);
   const addQty=p.kind==='makeup_checkin'?q.quantity*Math.max(1,Number(p.grantAmount||1)):q.quantity;
   db.prepare('INSERT INTO winter_inventory VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=winter_inventory.quantity+excluded.quantity').run(userId,q.productId,addQty,now());
   db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(userId,q.productId,addQty,'order:'+requestId,now());
   const isPhysical=p.fulfillment==='physical';
   const voucher=isPhysical?{code:makeVoucherCode(userId,requestId),status:'pending',note:'',updatedAt:now()}:null;
   const result={requestId,...q,product:productView,fulfillment:p.fulfillment,voucher,coins:balanceTenths(userId)/10,inventory:inventory(userId),createdAt:now()};db.prepare('INSERT INTO winter_orders VALUES(?,?,?,?,?,?,?)').run(userId,requestId,hash,q.offerId,q.quantity,JSON.stringify(result),result.createdAt);audit('winter.order.paid',{userId,requestId,offerId:q.offerId,totalTenths:q.totalTenths,fulfillment:p.fulfillment,voucherCode:voucher?.code||null});return result;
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
 function offers(){return db.prepare('SELECT published,sold FROM winter_offers WHERE published IS NOT NULL ORDER BY id').all().map(r=>{const o=JSON.parse(r.published);return {...o,remaining:Math.max(0,o.stock-r.sold)}})}
 // Compatibility backfill: old offers stored only the offer fields. Capture a one-time item snapshot from the
 // product master so shop publication no longer follows product publish/disabled/channels changes.
 function backfillOfferItems(){
  return tx(()=>{
   let changed=0;
   for(const r of db.prepare('SELECT * FROM winter_offers ORDER BY id').all()){
    const pRow=row('winter_products',r.product_id);if(!pRow)continue;
    const source=pRow.published||pRow.draft;if(!source)continue;
    const legacy=legacyItemFromProduct(JSON.parse(source));
    const draft=JSON.parse(r.draft),published=r.published?JSON.parse(r.published):null;
    let nextDraft=draft,nextPublished=published,changedRow=false;
    if(!draft.item){nextDraft={...draft,item:legacy};changedRow=true}
    if(published&&!published.item){nextPublished={...published,item:legacy};changedRow=true}
    if(changedRow){
     db.prepare('UPDATE winter_offers SET draft=?,published=?,revision=?,updated_at=? WHERE id=?').run(JSON.stringify(nextDraft),nextPublished?JSON.stringify(nextPublished):null,r.revision+1,now(),r.id);
     changed++;
    }
   }
   if(changed)audit('winter.offer.backfill',{changed});
   return changed;
  });
 }
 function catalogInventoryRelations(){
  return {
   products:db.prepare('SELECT id,draft,published,revision FROM winter_products ORDER BY id').all().map(r=>({id:r.id,draft:withKind(JSON.parse(r.draft)),published:r.published?withKind(JSON.parse(r.published)):null,revision:r.revision})),
   offers:db.prepare('SELECT id,product_id AS productId,draft,published,revision,sold FROM winter_offers ORDER BY id').all().map(r=>({id:r.id,productId:r.productId,draft:JSON.parse(r.draft),published:r.published?JSON.parse(r.published):null,revision:r.revision,sold:r.sold})),
   categories:categories(true)
  };
 }
 try{backfillOfferItems()}catch(e){audit('winter.offer.backfill.error',{message:e.message})}
 return {adminList,saveProduct,publishProduct,saveOffer,publishOffer,catalog,shopCatalog,offers,quote,buy,inventory,orders,adminOrders,fulfillOrder,categories,saveCategory,itemSnapshot,catalogInventoryRelations};
}
