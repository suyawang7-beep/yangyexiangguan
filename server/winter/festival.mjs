import {randomInt} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const integer=(v,max=100000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const local=iso=>new Date(Date.parse(iso)+28800000).toISOString().slice(0,10);
export const TOY_KEYS=['bird','cat','lighthouse','tree','house','star','zhizhi','caicai','prince'];
const DEFAULT_REWARDS=[
 {coins:20,tickets:3},
 {coins:30,tickets:0},
 {coins:20,tickets:2},
 {coins:30,tickets:0},
 {coins:30,tickets:0},
 {coins:30,tickets:0},
 {coins:40,tickets:3}
];
const defaults={theme:"auto",homeMode:"pearl",dayMode:"auto",liveLabel:"",revision:0,enabled:false,fx:false,start:'2026-12-24T16:00:00.000Z',end:'2026-12-31T16:00:00.000Z',
 freeMakeupEnabled:true,freeMakeupDay:'2026-12-25',freeMakeupUntil:'2026-12-31T16:00:00.000Z',
 thresholds:[0,10,30,60],manual:0,rewards:DEFAULT_REWARDS,pool:[]};

function normalizePoolItem(p,catalog){
 if(!p||typeof p!=='object')fail(400,'奖池配置无效');
 if(!integer(p.weight,10000)||!p.weight||!catalog.some(c=>c.id===p.id&&c.channels.includes('gacha')))fail(400,'奖品须已发布、可扭蛋且概率大于 0');
 const toy=p.toy===undefined||p.toy===null||p.toy===''?null:String(p.toy);
 if(toy!==null&&!TOY_KEYS.includes(toy))fail(400,'绑定的扭蛋展示摆件无效');
 const stock=p.stock===undefined||p.stock===null||p.stock===''?null:p.stock;
 if(stock!==null&&!integer(stock,10000000))fail(400,'奖品库存上限须为非负整数或留空不限');
 return {id:p.id,weight:p.weight,toy,stock};
}

function normalize(body,catalog){
 const theme=body.theme===undefined?"auto":body.theme;
 if(!["auto","daily","pearl"].includes(theme))fail(400,"请选择有效的网站主题");
 const homeMode=body.homeMode===undefined?"pearl":body.homeMode;
 if(!["pearl","tree"].includes(homeMode))fail(400,"请选择有效的首页模式");
 const dayMode=body.dayMode===undefined?"auto":body.dayMode;
 if(!["auto","day","night"].includes(dayMode))fail(400,"请选择有效的日夜模式");
 const liveLabel=body.liveLabel===undefined?"":String(body.liveLabel).trim();
 if(liveLabel.length>60)fail(400,"今日直播文案最多 60 字");
 const {enabled,fx,start,end,thresholds,manual,rewards,pool}=body;
 if(typeof enabled!=='boolean'||typeof fx!=='boolean'||![start,end].every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d)))||Date.parse(start)>=Date.parse(end))fail(400,'请检查开放时间与开关');
 const freeMakeupEnabled=body.freeMakeupEnabled===undefined?true:Boolean(body.freeMakeupEnabled);
 const freeMakeupDay=body.freeMakeupDay===undefined||body.freeMakeupDay===null||body.freeMakeupDay===''?local(start):String(body.freeMakeupDay).trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(freeMakeupDay))fail(400,'免费补签日期格式无效（应为 YYYY-MM-DD）');
 const freeMakeupUntilRaw=body.freeMakeupUntil===undefined||body.freeMakeupUntil===null||body.freeMakeupUntil===''?end:String(body.freeMakeupUntil).trim();
 if(!Number.isFinite(Date.parse(freeMakeupUntilRaw)))fail(400,'免费补签截止时间无效');
 const days=1+(Date.parse(local(new Date(Date.parse(end)-1).toISOString()))-Date.parse(local(start)))/86400000;
 if(!Array.isArray(thresholds)||thresholds.length!==4||thresholds[0]!==0||thresholds.some((v,i)=>!integer(v,10000000)||(i&&v<=thresholds[i-1]))||!integer(manual,4))fail(400,'成长门槛须从 0 开始依次递增');
 if(days>31||!Array.isArray(rewards)||rewards.length!==days||rewards.some(r=>!integer(r?.coins)||!integer(r?.tickets,100)))fail(400,'请为每个活动日配置整数奖励，最多 31 天');
 if(!Array.isArray(pool)||pool.length>50)fail(400,'奖池配置无效');
 const normalizedPool=pool.map(p=>normalizePoolItem(p,catalog));
 if(new Set(normalizedPool.map(p=>p.id)).size!==normalizedPool.length||(normalizedPool.length&&normalizedPool.reduce((v,p)=>v+p.weight,0)!==10000))fail(400,'奖品须已发布、可扭蛋且不重复，概率总和必须为 100%');
 return {theme,homeMode,dayMode,liveLabel,enabled,fx,start:new Date(start).toISOString(),end:new Date(end).toISOString(),freeMakeupEnabled,freeMakeupDay,freeMakeupUntil:new Date(freeMakeupUntilRaw).toISOString(),thresholds,manual,rewards:rewards.map(({coins,tickets})=>({coins,tickets})),pool:normalizedPool};
}

export function createFestival({db,now,tx,audit,verify,tickets,commerce,earn}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_settings(id INTEGER PRIMARY KEY,config TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_wishes(id INTEGER PRIMARY KEY,user_id TEXT NOT NULL UNIQUE REFERENCES users(id),message TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_stamps(user_id TEXT REFERENCES users(id),day TEXT,coins INTEGER,tickets INTEGER,created_at TEXT NOT NULL,PRIMARY KEY(user_id,day));
 CREATE TABLE IF NOT EXISTS winter_rolls(user_id TEXT REFERENCES users(id),request_id TEXT,product_id TEXT,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_id));
 CREATE TABLE IF NOT EXISTS winter_free_rolls(user_id TEXT NOT NULL REFERENCES users(id),day TEXT NOT NULL,request_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,day));`);
 const config=()=>{
  const stored=JSON.parse(db.prepare('SELECT config FROM winter_settings WHERE id=1').get()?.config||'null');
  return stored?{...defaults,...stored}:defaults;
 };
 function drawnCounts(){
  const map=new Map();
  for(const r of db.prepare('SELECT product_id,COUNT(*) n FROM winter_rolls GROUP BY product_id').all())map.set(r.product_id,r.n);
  return map;
 }
 function enrichPool(pool,products){
  const counts=drawnCounts();
  return pool.map(p=>{
   const prod=products.find(x=>x.id===p.id);
   const drawn=counts.get(p.id)||0;
   const stock=p.stock===undefined?null:p.stock;
   const remaining=stock===null?null:Math.max(0,stock-drawn);
   return {...p,toy:p.toy||null,stock,drawn,remaining,name:prod?.name||p.id,rarity:prod?.rarity||'',image:prod?.assets?.front||prod?.assets?.thumb||null};
  });
 }
 function status(){
  const c=config(),time=now(),active=c.enabled&&time>=c.start&&time<c.end;
  const gachaOpen=c.enabled&&time>=c.start&&c.pool.length>0;
  const count=db.prepare("SELECT COUNT(*) n FROM winter_wishes WHERE state='approved'").get().n;
  const stage=c.manual||c.thresholds.filter(t=>count>=t).length;
  const theme=c.theme||"auto";
  const homeMode=c.homeMode||"pearl";
  const dayMode=c.dayMode||"auto";
  const liveLabel=c.liveLabel||"";
  return {theme,homeMode,dayMode,liveLabel,pearl:theme==="pearl"||(theme==="auto"&&active),active,gachaOpen,freeRollActive:active,stage,count,fx:active&&c.fx,start:c.start,end:c.end,serverTime:time,revision:c.revision};
 }
 function check(){if(!status().active)fail(409,'冬日庆典尚未开放或已结束')}
 function save(b){return tx(()=>{
  const cur=config();
  if(b.confirmed!==true||b.revision!==cur.revision)fail(409,'设置已更新，请刷新再操作');
  const nextPool=b.pool!==undefined?b.pool:cur.pool;
  const nextDraft=b.pool!==undefined?(b.pool.length?nextPool:(cur.poolDraft??[])):(cur.poolDraft??cur.pool);
  const c={...normalize({theme:cur.theme,homeMode:cur.homeMode,dayMode:cur.dayMode,liveLabel:cur.liveLabel,freeMakeupEnabled:cur.freeMakeupEnabled,freeMakeupDay:cur.freeMakeupDay,freeMakeupUntil:cur.freeMakeupUntil,...b,pool:nextPool},commerce.catalog()),poolDraft:nextDraft,revision:b.revision+1};
  db.prepare('INSERT OR REPLACE INTO winter_settings VALUES(1,?)').run(JSON.stringify(c));
  audit('winter.settings',c);return c
 })}
 function poolAdmin(){
  const c=config(),products=commerce.catalog();
  const draft=Array.isArray(c.poolDraft)?c.poolDraft:c.pool;
  return {
   revision:c.revision,
   poolPublished:enrichPool(c.pool,products),
   poolDraft:enrichPool(draft,products),
   drawnCounts:Object.fromEntries(drawnCounts())
  };
 }
 function normalizeDraftPoolItem(p){
  if(!p||typeof p!=='object')fail(400,'奖池项格式无效');
  const id=String(p.id||'').trim();
  if(!id)fail(400,'奖池项缺少奖品编号');
  const weight=Number(p.weight??0);
  if(!Number.isSafeInteger(weight)||weight<0||weight>10000)fail(400,'概率权重须为 0 至 10000 的整数（万分比）');
  const toy=p.toy===undefined||p.toy===null||p.toy===''?null:String(p.toy);
  if(toy!==null&&!TOY_KEYS.includes(toy))fail(400,'绑定的展示摆件无效');
  const stock=p.stock===undefined||p.stock===null||p.stock===''?null:Number(p.stock);
  if(stock!==null&&(!Number.isSafeInteger(stock)||stock<0||stock>10000000))fail(400,'库存上限须为非负整数或留空不限');
  return {id,weight,toy,stock};
 }
 function savePoolDraft(b){return tx(()=>{
  const cur=config();
  if(b.confirmed!==true||b.revision!==cur.revision)fail(409,'奖池版本已变化，请先刷新');
  if(!Array.isArray(b.pool)||b.pool.length>50)fail(400,'奖池草稿最多包含 50 个奖品');
  const draft=b.pool.map(normalizeDraftPoolItem);
  if(new Set(draft.map(x=>x.id)).size!==draft.length)fail(400,'奖池中不能添加重复奖品');
  const next={...cur,poolDraft:draft,revision:cur.revision+1};
  db.prepare('INSERT OR REPLACE INTO winter_settings VALUES(1,?)').run(JSON.stringify(next));
  audit('winter.pool.draft',{count:draft.length,weightSum:draft.reduce((s,x)=>s+x.weight,0)});
  return poolAdmin();
 })}
 function publishPool(b){return tx(()=>{
  const cur=config();
  if(b.confirmed!==true||b.revision!==cur.revision)fail(409,'奖池版本已变化，请先刷新');
  const rawPool=Array.isArray(b.pool)?b.pool:(Array.isArray(cur.poolDraft)?cur.poolDraft:cur.pool);
  if(!Array.isArray(rawPool)||!rawPool.length||rawPool.length>50)fail(400,'发布正式奖池至少需要 1 个奖品（最多 50 个）');
  const catalog=commerce.catalog();
  const counts=drawnCounts();
  const normalized=rawPool.map(p=>normalizePoolItem(p,catalog));
  if(new Set(normalized.map(x=>x.id)).size!==normalized.length)fail(400,'奖池中不能包含重复奖品');
  const total=normalized.reduce((s,x)=>s+x.weight,0);
  if(total!==10000)fail(400,`奖池总概率当前为 ${(total/100).toFixed(2)}%，必须恰好等于 100.00% 才能发布`);
  for(const item of normalized){
   const prod=catalog.find(c=>c.id===item.id);
   if(!prod)fail(400,`奖品 ${item.id} 尚未发布`);
   if(prod.disabled)fail(400,`奖品「${prod.name}」已停用，请移出奖池或重新启用后再发布`);
   const noArtOk=['coins','jiubi','makeup_checkin','title'].includes(prod.kind);
   if(!noArtOk&&!prod.assets?.front)fail(400,`奖品「${prod.name}」缺少必要透明素材图，请先上传后再发布`);
   const drawn=counts.get(item.id)||0;
   if(item.stock!==null&&item.stock<=drawn)fail(400,`奖品「${prod.name}」库存上限（${item.stock}）不能小于或等于已抽出数量（${drawn}）`);
  }
  const next={...cur,pool:normalized,poolDraft:normalized,revision:cur.revision+1};
  db.prepare('INSERT OR REPLACE INTO winter_settings VALUES(1,?)').run(JSON.stringify(next));
  audit('winter.pool.publish',{count:normalized.length,ids:normalized.map(x=>x.id)});
  return poolAdmin();
 })}
 function submit(uid,b){verify(uid);return tx(()=>{check();
  if(typeof b.message!=='string'||!b.message.trim()||b.message.length>100)fail(400,'愿望限 1–100 字');
  const result=db.prepare("INSERT INTO winter_wishes(user_id,message,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state='pending',message=excluded.message,created_at=excluded.created_at WHERE state='rejected'").run(uid,b.message.trim(),now());
  if(!result.changes)fail(409,'已提交愿望，请勿重复挂签');return {state:'pending'}
 })}
 function myWish(uid){verify(uid);const row=db.prepare('SELECT id,message,state,created_at FROM winter_wishes WHERE user_id=?').get(uid);return {wish:row||null}}
 function review(b){return tx(()=>{
  if(!integer(b.id,Number.MAX_SAFE_INTEGER)||!['approved','rejected','pending'].includes(b.from)||!['approved','rejected'].includes(b.state)||b.confirmed!==true||typeof b.message!=='string')fail(400,'请核对审核内容');
  const r=db.prepare('UPDATE winter_wishes SET state=? WHERE id=? AND state=? AND message=?').run(b.state,b.id,b.from,b.message);
  if(!r.changes)fail(409,'愿望已变更，请刷新');audit('winter.review',{id:b.id,state:b.state});return status()
 })}
 function view(){
  const s=status(),c=config(),products=commerce.catalog();
  const poolVisible=c.enabled&&s.serverTime>=c.start;
  const pool=poolVisible?enrichPool(c.pool,products):[];
  if(!s.active)return {theme:s.theme,homeMode:s.homeMode,dayMode:s.dayMode,liveLabel:s.liveLabel,pearl:s.pearl,active:false,gachaOpen:poolVisible&&pool.length>0,freeRollActive:false,serverTime:s.serverTime,start:s.start,end:s.end,fx:false,revision:s.revision,pool};
  return {...s,gachaOpen:pool.length>0,freeRollActive:true,wishes:db.prepare("SELECT message FROM winter_wishes WHERE state='approved' ORDER BY id DESC LIMIT 30").all(),
    rewards:c.rewards,pool}
 }
 function adminDetail(){
  const c=config(),products=commerce.catalog();
  const draft=Array.isArray(c.poolDraft)?c.poolDraft:c.pool;
  return {...status(),config:c,poolStats:enrichPool(c.pool,products),poolDraft:enrichPool(draft,products)};
 }
 function stamp(uid){verify(uid);return tx(()=>{
  check();const c=config(),day=local(now()),i=(Date.parse(day)-Date.parse(local(c.start)))/86400000;
  const prior=db.prepare('SELECT coins,tickets FROM winter_stamps WHERE user_id=? AND day=?').get(uid,day);
  if(prior)return {...prior,already:true};
  const r=c.rewards[i];if(!r)fail(409,'请刷新日期');
  const added=db.prepare('INSERT OR IGNORE INTO checkins(user_id,day) VALUES(?,?)').run(uid,day);
  const paid=added.changes?0:db.prepare("SELECT coalesce(sum(amount),0) n FROM ledger WHERE user_id=? AND reason=?").get(uid,'签到 '+day).n;
  const coins=Math.max(0,r.coins-paid);
  db.prepare('INSERT INTO winter_stamps VALUES(?,?,?,?,?)').run(uid,day,coins,r.tickets,now());
  if(coins)earn(uid,coins,'冬日签到 '+day);
  if(r.tickets)tickets.change(uid,{source:'stamp:'+day,delta:r.tickets,reason:'冬日签到'});
  return {coins,tickets:r.tickets}
 })}
 function roll(uid,b){verify(uid);return tx(()=>{
  if(typeof b.requestId!=='string'||!/^[-a-zA-Z0-9_]{8,80}$/.test(b.requestId))fail(400,'请检查请求编号');
  const old=db.prepare('SELECT product_id FROM winter_rolls WHERE user_id=? AND request_id=?').get(uid,b.requestId);
  if(old){
   const bound=config().pool.find(p=>p.id===old.product_id)?.toy||null;
   const wasFree=!!db.prepare('SELECT 1 FROM winter_free_rolls WHERE user_id=? AND request_id=?').get(uid,b.requestId);
   const makeupAward=db.prepare(`SELECT 'makeup_checkin' AS kind, m.delta AS grantAmount, coalesce(i.quantity,0) AS quantity
    FROM winter_movements m JOIN winter_products p ON p.id=m.product_id
    LEFT JOIN winter_inventory i ON i.user_id=m.user_id AND i.product_id=m.product_id
    WHERE m.user_id=? AND m.product_id=? AND m.source=? AND m.delta>0
      AND json_extract(p.published,'$.kind')='makeup_checkin'`).get(uid,old.product_id,'draw:'+b.requestId);
   return {id:old.product_id,toy:bound,free:wasFree,already:true,...makeupAward};
  }
  const c=config(),time=now();
  if(!c.enabled||time<c.start)fail(409,'冬日扭蛋屋尚未开放');
  if(!c.pool.length||b.revision!==c.revision)fail(409,'奖池未启用或已更新，请刷新');
  const items=commerce.catalog();if(!c.pool.every(p=>items.some(x=>x.id===p.id&&x.channels.includes('gacha'))))fail(409,'奖池维护中');
  const counts=drawnCounts();
  const eligible=c.pool.filter(p=>p.stock===null||p.stock===undefined||(counts.get(p.id)||0)<p.stock);
  if(!eligible.length)fail(409,'奖池暂无可抽库存，暂不可抽取');
  const totalWeight=eligible.reduce((sum,p)=>sum+p.weight,0);
  let n=randomInt(totalWeight);
  const picked=eligible.find(p=>(n-=p.weight)<0)||eligible[eligible.length-1];
  const {id}=picked;
  const source='draw:'+b.requestId;
  const freeWindow=time>=c.start&&time<c.end;
  let usedFree=false;
  if(freeWindow){
   const freeIns=db.prepare('INSERT OR IGNORE INTO winter_free_rolls(user_id,day,request_id,created_at) VALUES(?,?,?,?)').run(uid,local(time),b.requestId,time);
   usedFree=freeIns.changes===1;
  }
  if(!usedFree)tickets.change(uid,{source,delta:-1,reason:'冬日扭蛋'});
  const priorQty=db.prepare('SELECT quantity FROM winter_inventory WHERE user_id=? AND product_id=?').get(uid,id)?.quantity||0;
  const pubRow=db.prepare('SELECT published FROM winter_products WHERE id=?').get(id);
  const pub=pubRow?.published?JSON.parse(pubRow.published):{};
  const prodKind=pub.kind||'souvenir';
  const grantAmount=Number(pub.grantAmount||1);
  const invDelta=(prodKind==='jiubi'||prodKind==='makeup_checkin')?Math.max(1,Math.trunc(grantAmount)):1;
  db.prepare('INSERT INTO winter_rolls VALUES(?,?,?,?)').run(uid,b.requestId,id,time);
  db.prepare('INSERT INTO winter_inventory VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=quantity+?').run(uid,id,invDelta,time,invDelta);
  db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(uid,id,invDelta,source,time);
  if(prodKind==='coins'&&grantAmount>0){
   earn(uid,grantAmount,'冬日扭蛋奖励 · '+(pub.name||id));
  }
  return {id,toy:picked.toy||null,free:usedFree,kind:prodKind,grantAmount,quantity:priorQty+invDelta,newlyUnlocked:priorQty===0&&(prodKind==='medal'||prodKind==='avatar_frame'||prodKind==='title')}
 })}
 function page(kind,offset){
  if(!integer(offset,10000000))fail(400,'页码无效');
  const sql=kind==='wishes'?
   "SELECT id,message,state,created_at FROM winter_wishes ORDER BY state='pending' DESC,id DESC":
   `SELECT user_id,request_id,quantity,json_extract(result,'$.product.name') name,created_at,'商店' kind,json_extract(result,'$.totalTenths')/10.0 amount FROM winter_orders
   UNION ALL SELECT r.user_id,r.request_id,1,coalesce(json_extract(p.published,'$.name'),r.product_id),r.created_at,CASE WHEN f.request_id IS NOT NULL THEN '扭蛋(免费)' ELSE '扭蛋' END,CASE WHEN f.request_id IS NOT NULL THEN 0 ELSE 1 END FROM winter_rolls r LEFT JOIN winter_products p ON r.product_id=p.id LEFT JOIN winter_free_rolls f ON f.user_id=r.user_id AND f.request_id=r.request_id
   UNION ALL SELECT user_id,day,1,coins||' 金币 / '||tickets||' 券',created_at,'签到',0 FROM winter_stamps ORDER BY created_at DESC,user_id,request_id`;
  const rows=db.prepare(sql+' LIMIT 51 OFFSET ?').all(offset);return {rows:rows.slice(0,50),more:rows.length>50};
 }
 function makeupCardSlots(uid){
  const rows=db.prepare(`SELECT i.product_id AS productId, i.quantity
   FROM winter_inventory i
   LEFT JOIN winter_products p ON p.id=i.product_id
   WHERE i.user_id=? AND i.quantity>0
     AND (json_extract(coalesce(p.published,p.draft),'$.kind')='makeup_checkin' OR i.product_id='makeup-checkin-card')
   ORDER BY i.product_id`).all(uid);
  const total=rows.reduce((sum,r)=>sum+Number(r.quantity||0),0);
  return {total,slots:rows};
 }
 function freeMakeupInfo(c,serverTime,signedDays){
  const startDay=local(c.start);
  const endDay=local(new Date(Date.parse(c.end)-1).toISOString());
  const today=local(serverTime);
  const enabled=c.freeMakeupEnabled!==false;
  const day=c.freeMakeupDay||startDay;
  const until=c.freeMakeupUntil||c.end;
  const inWindow=Boolean(enabled&&day&&serverTime<until&&day>=startDay&&day<=endDay&&day<today);
  const available=Boolean(inWindow&&!signedDays.includes(day));
  return {enabled,day,until,inWindow,available};
 }
 function makeup(uid,b){verify(uid);return tx(()=>{
  check();
  const c=config(),time=now();
  const targetDay=String(b?.day||'').trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(targetDay))fail(400,'请选择有效的补签日期');
  const prior=db.prepare('SELECT coins,tickets FROM winter_stamps WHERE user_id=? AND day=?').get(uid,targetDay);
  if(prior){
   return {...prior,day:targetDay,already:true,free:false,usedCard:false,makeupCards:makeupCardSlots(uid).total};
  }
  const startDay=local(c.start);
  const endDay=local(new Date(Date.parse(c.end)-1).toISOString());
  const today=local(time);
  const i=Math.round((Date.parse(targetDay)-Date.parse(startDay))/86400000);
  const r=c.rewards[i];
  if(targetDay<startDay||targetDay>endDay||!r)fail(400,'该日期不在本次七日签到活动范围内');
  if(targetDay===today)fail(409,'今天请直接使用正常签到盖章，无需消耗补签卡');
  if(targetDay>today)fail(400,'未来日期不可提前补签');

  const freeInfo=freeMakeupInfo(c,time,[]);
  const isFree=Boolean(freeInfo.inWindow&&targetDay===freeInfo.day);
  let usedProductId=null;
  if(!isFree){
   const inv=makeupCardSlots(uid);
   if(!inv.slots.length||inv.total<1)fail(409,'补签卡不足，可通过雪啾扭蛋屋或岛主发放获取');
   usedProductId=inv.slots[0].productId;
   const dec=db.prepare('UPDATE winter_inventory SET quantity=quantity-1 WHERE user_id=? AND product_id=? AND quantity>=1').run(uid,usedProductId);
   if(dec.changes!==1)fail(409,'补签卡不足，请刷新重试');
   db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(uid,usedProductId,-1,'makeup:'+targetDay,time);
  }

  const added=db.prepare('INSERT OR IGNORE INTO checkins(user_id,day) VALUES(?,?)').run(uid,targetDay);
  const paid=added.changes?0:db.prepare("SELECT coalesce(sum(amount),0) n FROM ledger WHERE user_id=? AND reason=?").get(uid,'签到 '+targetDay).n;
  const coins=Math.max(0,r.coins-paid);
  db.prepare('INSERT INTO winter_stamps VALUES(?,?,?,?,?)').run(uid,targetDay,coins,r.tickets,time);
  if(coins)earn(uid,coins,(isFree?'冬日首日免费补签 ':'冬日补签 ')+targetDay);
  if(r.tickets)tickets.change(uid,{source:'stamp:'+targetDay,delta:r.tickets,reason:isFree?'冬日首日免费补签':'冬日补签'});
  return {day:targetDay,coins,tickets:r.tickets,free:isFree,usedCard:!isFree,usedProductId,makeupCards:makeupCardSlots(uid).total};
 })}
 function grantMakeupCards(b){return tx(()=>{
  if(b?.confirmed!==true)fail(400,'请勾选确认发放补签卡');
  const amount=Number(b.amount);
  if(!integer(amount,20)||amount<1)fail(400,'单次每人发放补签卡数量须为 1 至 20 的整数');
  const requestId=String(b.requestId||'').trim();
  if(!/^[-a-zA-Z0-9_]{8,80}$/.test(requestId))fail(400,'发放请求编号须为 8 至 80 位字母数字或连字符');
  const reason=String(b.reason||'').trim();
  if(!reason||reason.length>120)fail(400,'请填写 1 至 120 字的发放说明');
  const scope=String(b.scope||'users').trim();
  if(!['all_verified','missed_day','users'].includes(scope))fail(400,'发放范围无效');

  const time=now();
  // Reuse existing makeup_checkin product or ensure standard system card exists
  let prodRow=db.prepare("SELECT id FROM winter_products WHERE json_extract(coalesce(published,draft),'$.kind')='makeup_checkin' ORDER BY id LIMIT 1").get();
  let productId=prodRow?.id||'makeup-checkin-card';
  if(!prodRow){
   const cardDoc=JSON.stringify({id:productId,name:'七日签到补签卡',description:'可用于补签冬日七日签到中已过去且漏签的任意日期。',series:'冬日庆典',rarity:'SR',kind:'makeup_checkin',grantAmount:1,channels:['special'],assets:{front:'',back:'',thumb:''},sortOrder:0,disabled:false});
   db.prepare('INSERT OR IGNORE INTO winter_products(id,draft,published,revision,updated_at) VALUES(?,?,?,1,?)').run(productId,cardDoc,cardDoc,time);
  }

  let targetIds=[];
  if(scope==='all_verified'){
   targetIds=db.prepare("SELECT user_id FROM memberships WHERE status='verified' ORDER BY user_id").all().map(r=>r.user_id);
  }else if(scope==='missed_day'){
   const targetDay=String(b.targetDay||'').trim();
   if(!/^\d{4}-\d{2}-\d{2}$/.test(targetDay))fail(400,'请提供有效的漏签日期（YYYY-MM-DD）');
   targetIds=db.prepare("SELECT m.user_id FROM memberships m WHERE m.status='verified' AND NOT EXISTS(SELECT 1 FROM winter_stamps s WHERE s.user_id=m.user_id AND s.day=?) ORDER BY m.user_id").all(targetDay).map(r=>r.user_id);
  }else{
   const raw=Array.isArray(b.userIds)?b.userIds:String(b.userIds||'').split(/[\s,，;；]+/);
   targetIds=[...new Set(raw.map(x=>String(x||'').trim()).filter(Boolean))];
   if(!targetIds.length||targetIds.length>500)fail(400,'请提供 1 至 500 个有效的岛民编号');
   for(const uid of targetIds){
    const ok=db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND status='verified'").get(uid);
    if(!ok)fail(400,`岛民 ${uid} 不存在或尚未通过认证`);
   }
  }

  let grantedCount=0,skippedCount=0;
  for(const uid of targetIds){
   const source='admin-makeup:'+requestId+':'+uid;
   if(db.prepare('SELECT 1 FROM winter_movements WHERE user_id=? AND source=?').get(uid,source)){
    skippedCount++;
    continue;
   }
   db.prepare('INSERT INTO winter_inventory VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=quantity+?').run(uid,productId,amount,time,amount);
   db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(uid,productId,amount,source,time);
   grantedCount++;
  }
  audit('winter.makeup.grant',{scope,productId,amount,grantedCount,skippedCount,requestId,reason});
  return {productId,amount,grantedCount,skippedCount,totalTargets:targetIds.length,requestId};
 })}
 function passport(uid){
  verify(uid);
  const s=status(),c=config(),today=local(s.serverTime);
  const startDay=local(c.start),endDay=local(new Date(Date.parse(c.end)-1).toISOString());
  const days=db.prepare("SELECT day FROM winter_stamps WHERE user_id=? AND day BETWEEN ? AND ? ORDER BY day").all(uid,startDay,endDay).map(r=>r.day);
  const freeRollUsedToday=!!db.prepare('SELECT 1 FROM winter_free_rolls WHERE user_id=? AND day=?').get(uid,today);
  const inv=makeupCardSlots(uid);
  const freeMakeup=freeMakeupInfo(c,s.serverTime,days);
  const missedDays=[];
  const totalDays=Math.min(31,Array.isArray(c.rewards)?c.rewards.length:7);
  for(let i=0;i<totalDays;i++){
   const d=new Date(Date.parse(startDay)+i*86400000).toISOString().slice(0,10);
   if(d<today&&!days.includes(d))missedDays.push(d);
  }
  return {days,tickets:tickets.balance(uid),makeupCards:inv.total,freeMakeup,missedDays,freeRollAvailable:s.active&&!freeRollUsedToday,freeRollUsedToday,gachaOpen:s.gachaOpen}
 }
 return {passport,config,status,view,adminDetail,poolAdmin,savePoolDraft,publishPool,save,submit,myWish,review,page,stamp,makeup,grantMakeupCards,roll}
}
