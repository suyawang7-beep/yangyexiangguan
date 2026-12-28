const fail=(status,message)=>{throw Object.assign(Error(message),{status})};

export const SITE_MODULE_DEFS=[
 {id:'winter_tree',name:'星愿之树首页',defaultState:'open',group:'launch',path:'/winter-tree.html',description:'冬日庆典主会场：星愿之树互动、公开愿签与庆典入口'},
 {id:'winter_gacha',name:'雪啾冬日扭蛋屋',defaultState:'open',group:'launch',path:'/winter-gacha.html',description:'每日免费1次（12.25–12.31）与永久扭蛋券抽取'},
 {id:'office',name:'岛民事务所 · 海风委托簿',defaultState:'open',group:'launch',path:'/office.html',description:'每日默契试炼、每周观察日记与岛主特别委托'},
 {id:'resident',name:'个人中心',defaultState:'open',group:'launch',path:'/resident.html',description:'岛民档案、金币/扭蛋券/纪念品资产、信箱与历史作品'},
 {id:'winter_checkin',name:'七日签到护照',defaultState:'open',group:'launch',path:'/winter-checkin.html',description:'12.25–12.31 七日集章，累计 200 金币 + 8 张永久扭蛋券'},
 {id:'winter_shop',name:'岛民 OC 周边商店',defaultState:'closed',group:'upcoming',path:'/winter-shop.html',description:'以岛屿金币兑换岛民原创 OC 周边（常驻收藏商店，已有订单与库存保留）'},
 {id:'studio',name:'岛民工坊',defaultState:'closed',group:'upcoming',path:'/studio/',description:'自由周边设计编辑器（岛主开启后开放，已有本地草稿保留）'}
];

const DEF_MAP=new Map(SITE_MODULE_DEFS.map(d=>[d.id,d]));

function parseBeijingOpenAt(v){
 if(v===null||v===undefined||v==='')return null;
 if(typeof v!=='string')fail(400,'定时开放时间格式无效');
 const ms=Date.parse(v);
 if(!Number.isFinite(ms))fail(400,'定时开放时间无效');
 return new Date(ms).toISOString();
}

export function formatBeijingTime(iso){
 if(!iso)return '';
 const ms=Date.parse(iso);
 if(!Number.isFinite(ms))return '';
 return new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' ')+' 北京时间';
}

export function moduleClosedHtml(mod){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const schedText=mod.state==='scheduled'&&mod.openAt
  ? `预计开放时间：${formatBeijingTime(mod.openAt)}`
  : '岛主正在做最后的筹备，开放后将第一时间在首页与公告通知。';
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(mod.name)} · 即将开放 · 不吱岛</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#1b3554;background:radial-gradient(circle at 20% 15%,#ffffffcc,transparent 42%),radial-gradient(circle at 85% 85%,#e2d9ff99,transparent 46%),linear-gradient(155deg,#e6f3ff 0%,#f7f4ff 52%,#eef6ff 100%)}main{width:min(100%,520px);padding:clamp(28px,6vw,48px);border:1px solid #ffffffdd;border-radius:28px;text-align:center;background:#ffffffb8;box-shadow:0 20px 60px rgba(34,68,118,.12);backdrop-filter:blur(14px)}.badge{display:inline-block;padding:5px 14px;border-radius:999px;background:#e4f0ff;color:#2c568c;font-size:13px;font-weight:600;letter-spacing:.08em}h1{font-size:clamp(24px,5vw,32px);margin:14px 0 10px;color:#142b4d}p{margin:10px 0;line-height:1.8;color:#4a6382;font-size:15px}.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:22px}.actions a{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 20px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px}.primary{background:linear-gradient(135deg,#2a4b82,#4c6ea8);color:#fff;box-shadow:0 8px 20px rgba(42,75,130,.22)}.secondary{background:#fff;color:#2a4b82;border:1px solid #c5daf5}</style></head><body><main><span class="badge">即将开放</span><h1>${esc(mod.name)}</h1><p>${esc(schedText)}</p><p>您原有的作品、订单、库存与历史记录均完好保留，可在个人中心随时查看。</p><div class="actions"><a class="primary" href="/">返回不吱岛首页</a><a class="secondary" href="/resident.html">前往个人中心</a></div></main></body></html>`;
}

export function createSiteModules({db,tx,now,audit}){
 db.exec(`CREATE TABLE IF NOT EXISTS site_modules(
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK(state IN ('open','closed','scheduled')),
  open_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
 );`);

 function resolveOne(id,atMs=Date.parse(now())){
  const def=DEF_MAP.get(id);
  if(!def)fail(400,'未知模块：'+id);
  const row=db.prepare('SELECT state,open_at,revision,updated_at FROM site_modules WHERE id=?').get(id);
  const state=row?row.state:def.defaultState;
  const openAt=row?row.open_at:null;
  const revision=row?row.revision:0;
  const updatedAt=row?row.updated_at:null;
  let isOpen=false;
  if(state==='open')isOpen=true;
  else if(state==='scheduled'&&openAt&&Number.isFinite(Date.parse(openAt)))isOpen=atMs>=Date.parse(openAt);
  const label=isOpen?'已开放':(state==='scheduled'&&openAt?'定时开放中':'即将开放');
  return {
   id:def.id,
   name:def.name,
   group:def.group,
   path:def.path,
   description:def.description,
   state,
   openAt,
   openAtBeijing:openAt?formatBeijingTime(openAt):null,
   isOpen,
   label,
   revision,
   updatedAt,
   timezone:'Asia/Shanghai'
  };
 }

 function list(){
  const atMs=Date.parse(now());
  const items=SITE_MODULE_DEFS.map(d=>resolveOne(d.id,atMs));
  const map=Object.fromEntries(items.map(x=>[x.id,x]));
  return {items,modules:map,serverTime:now(),timezone:'Asia/Shanghai'};
 }

 function isOpen(id){
  return resolveOne(id).isOpen;
 }

 function requireOpen(id){
  const m=resolveOne(id);
  if(m.isOpen)return m;
  const hint=m.state==='scheduled'&&m.openAtBeijing?`（预计 ${m.openAtBeijing} 开放）`:'';
  fail(403,`${m.name}尚未开放${hint}，已有作品、订单与库存仍可在个人中心查看`);
 }

 function save(b){
  if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'请提交有效的模块开放设置');
  if(b.confirmed!==true)fail(400,'请确认模块开放设置变更');
  const id=String(b.id||'').trim();
  if(!DEF_MAP.has(id))fail(400,'无效的模块编号');
  const state=String(b.state||'').trim();
  if(!['open','closed','scheduled'].includes(state))fail(400,'开放状态须为 open、closed 或 scheduled');
  const openAt=state==='scheduled'?parseBeijingOpenAt(b.openAt):null;
  if(state==='scheduled'&&!openAt)fail(400,'定时开放必须设置有效的北京时间');
  if(!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0)fail(400,'请提供有效的版本号');
  return tx(()=>{
   const old=db.prepare('SELECT revision FROM site_modules WHERE id=?').get(id);
   const currentRev=old?old.revision:0;
   if(currentRev!==b.expectedRevision)fail(409,'模块配置已被其他操作更新，请刷新后重试');
   const ts=now();
   db.prepare(`INSERT INTO site_modules(id,state,open_at,revision,updated_at) VALUES(?,?,?,1,?)
    ON CONFLICT(id) DO UPDATE SET state=excluded.state,open_at=excluded.open_at,revision=site_modules.revision+1,updated_at=excluded.updated_at`)
    .run(id,state,openAt,ts);
   audit?.('site-modules.update',{id,state,openAt});
   return list();
  });
 }

 return {list,get:resolveOne,isOpen,requireOpen,save,closedHtml:id=>moduleClosedHtml(resolveOne(id))};
}
