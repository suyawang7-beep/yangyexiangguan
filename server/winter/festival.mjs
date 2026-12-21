import {randomInt} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const integer=(v,max=100000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const local=iso=>new Date(Date.parse(iso)+28800000).toISOString().slice(0,10);
const defaults={theme:"auto",revision:0,enabled:false,fx:false,start:'2026-12-24T16:00:00.000Z',end:'2026-12-31T16:00:00.000Z',
 thresholds:[0,10,30,60],manual:0,rewards:[100,50,50,50,50,50,150].map((coins,i)=>({coins,tickets:i%2})),pool:[]};
function normalize(body,catalog){
 const theme=body.theme===undefined?"auto":body.theme;
 if(!["auto","daily","pearl"].includes(theme))fail(400,"请选择有效的网站主题");
 const {enabled,fx,start,end,thresholds,manual,rewards,pool}=body;
 if(typeof enabled!=='boolean'||typeof fx!=='boolean'||![start,end].every(d=>typeof d==='string'&&Number.isFinite(Date.parse(d)))||Date.parse(start)>=Date.parse(end))fail(400,'请检查开放时间与开关');
 const days=1+(Date.parse(local(new Date(Date.parse(end)-1).toISOString()))-Date.parse(local(start)))/86400000;
 if(!Array.isArray(thresholds)||thresholds.length!==4||thresholds[0]!==0||thresholds.some((v,i)=>!integer(v,10000000)||(i&&v<=thresholds[i-1]))||!integer(manual,4))fail(400,'成长门槛须从 0 开始依次递增');
 if(days>31||!Array.isArray(rewards)||rewards.length!==days||rewards.some(r=>!integer(r?.coins)||!integer(r?.tickets,100)))fail(400,'请为每个活动日配置整数奖励，最多 31 天');
 if(!Array.isArray(pool)||pool.length>50||pool.some(p=>!integer(p?.weight,10000)||!p.weight||!catalog.some(c=>c.id===p.id&&c.channels.includes('gacha')))||new Set(pool.map(p=>p.id)).size!==pool.length||pool.length&&pool.reduce((v,p)=>v+p.weight,0)!==10000)fail(400,'奖品须已发布、可扭蛋且不重复，概率总和必须为 100%');
 return {theme,enabled,fx,start:new Date(start).toISOString(),end:new Date(end).toISOString(),thresholds,manual,rewards:rewards.map(({coins,tickets})=>({coins,tickets})),pool:pool.map(({id,weight})=>({id,weight}))};
}
export function createFestival({db,now,tx,audit,verify,tickets,commerce,earn}){
 db.exec(`CREATE TABLE IF NOT EXISTS winter_settings(id INTEGER PRIMARY KEY,config TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_wishes(id INTEGER PRIMARY KEY,user_id TEXT NOT NULL UNIQUE REFERENCES users(id),message TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS winter_stamps(user_id TEXT REFERENCES users(id),day TEXT,coins INTEGER,tickets INTEGER,created_at TEXT NOT NULL,PRIMARY KEY(user_id,day));
 CREATE TABLE IF NOT EXISTS winter_rolls(user_id TEXT REFERENCES users(id),request_id TEXT,product_id TEXT,created_at TEXT NOT NULL,PRIMARY KEY(user_id,request_id));`);
 const config=()=>JSON.parse(db.prepare('SELECT config FROM winter_settings WHERE id=1').get()?.config||'null')||defaults;
 function status(){
  const c=config(),time=now(),active=c.enabled&&time>=c.start&&time<c.end;
  const count=db.prepare("SELECT COUNT(*) n FROM winter_wishes WHERE state='approved'").get().n;
  const stage=c.manual||c.thresholds.filter(t=>count>=t).length;
  const theme=c.theme||"auto";
  return {theme,pearl:theme==="pearl"||(theme==="auto"&&active),active,stage,count,fx:active&&c.fx,start:c.start,end:c.end,serverTime:time,revision:c.revision};
 }
 function check(){if(!status().active)fail(409,'冬日庆典尚未开放或已结束')}
 function save(b){return tx(()=>{
  if(b.confirmed!==true||b.revision!==config().revision)fail(409,'设置已更新，请刷新再操作');
  const c={...normalize({theme:config().theme,...b},commerce.catalog()),revision:b.revision+1};
  db.prepare('INSERT OR REPLACE INTO winter_settings VALUES(1,?)').run(JSON.stringify(c));
  audit('winter.settings',c);return c
 })}
 function submit(uid,b){verify(uid);return tx(()=>{check();
  if(typeof b.message!=='string'||!b.message.trim()||b.message.length>100)fail(400,'愿望限 1–100 字');
  const result=db.prepare("INSERT INTO winter_wishes(user_id,message,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state='pending',message=excluded.message,created_at=excluded.created_at WHERE state='rejected'").run(uid,b.message.trim(),now());
  if(!result.changes)fail(409,'已提交愿望，请勿重复挂签');return {state:'pending'}
 })}
 function review(b){return tx(()=>{
  if(!integer(b.id,Number.MAX_SAFE_INTEGER)||!['approved','rejected','pending'].includes(b.from)||!['approved','rejected'].includes(b.state)||b.confirmed!==true||typeof b.message!=='string')fail(400,'请核对审核内容');
  const r=db.prepare('UPDATE winter_wishes SET state=? WHERE id=? AND state=? AND message=?').run(b.state,b.id,b.from,b.message);
  if(!r.changes)fail(409,'愿望已变更，请刷新');audit('winter.review',{id:b.id,state:b.state});return status()
 })}
 function view(){
  const s=status();if(!s.active)return {theme:s.theme,pearl:s.pearl,active:false,serverTime:s.serverTime,start:s.start,end:s.end,fx:false};
  const c=config(),products=commerce.catalog();
  return {...s,wishes:db.prepare("SELECT message FROM winter_wishes WHERE state='approved' ORDER BY id DESC LIMIT 30").all(),
    rewards:c.rewards,pool:c.pool.map(p=>({...p,name:products.find(x=>x.id===p.id)?.name||p.id}))}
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
  if(old)return {id:old.product_id,already:true};
  check();const c=config();if(!c.pool.length||b.revision!==c.revision)fail(409,'奖池未启用或已更新，请刷新');
  const items=commerce.catalog();if(!c.pool.every(p=>items.some(x=>x.id===p.id&&x.channels.includes('gacha'))))fail(409,'奖池维护中');
  let n=randomInt(10000);const {id}=c.pool.find(p=>(n-=p.weight)<0);
  const source='draw:'+b.requestId;
  tickets.change(uid,{source,delta:-1,reason:'冬日扭蛋'});
  db.prepare('INSERT INTO winter_rolls VALUES(?,?,?,?)').run(uid,b.requestId,id,now());
  db.prepare('INSERT INTO winter_inventory VALUES(?,?,1,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=quantity+1').run(uid,id,now());
  db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,1,?,?)').run(uid,id,source,now());
  return {id}
 })}
 function page(kind,offset){
  if(!integer(offset,10000000))fail(400,'页码无效');
  const sql=kind==='wishes'?
   "SELECT id,message,state,created_at FROM winter_wishes ORDER BY state='pending' DESC,id DESC":
   `SELECT user_id,request_id,quantity,json_extract(result,'$.product.name') name,created_at,'商店' kind,json_extract(result,'$.totalTenths')/10.0 amount FROM winter_orders
   UNION ALL SELECT user_id,request_id,1,coalesce(json_extract(p.published,'$.name'),r.product_id),created_at,'扭蛋',1 FROM winter_rolls r LEFT JOIN winter_products p ON r.product_id=p.id
   UNION ALL SELECT user_id,day,1,coins||' 金币 / '||tickets||' 券',created_at,'签到',0 FROM winter_stamps ORDER BY created_at DESC,user_id,request_id`;
  const rows=db.prepare(sql+' LIMIT 51 OFFSET ?').all(offset);return {rows:rows.slice(0,50),more:rows.length>50};
 }
 function passport(uid){
  verify(uid);
  const {start,end}=config();
  const days=db.prepare("SELECT day FROM winter_stamps WHERE user_id=? AND day BETWEEN ? AND ? ORDER BY day").all(uid,local(start),local(new Date(Date.parse(end)-1).toISOString())).map(r=>r.day);
  return {days,tickets:tickets.balance(uid)}
 }
 return {passport,config,status,view,save,submit,review,page,stamp,roll}
}
