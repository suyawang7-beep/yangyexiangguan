import {createSpecialCommissions} from './special-commissions.mjs';
import {createHash} from 'node:crypto';

export const DEFAULT_COMMISSION_TASKS=[
 {
  id:'quiz',
  name:'岛民默契试炼',
  description:'完成今日五道岛屿默契题并答对至少 3 题，每日限领一次。',
  period:'day',
  batch:1,
  enabled:true,
  rewardType:'coins',
  rewardCoins:5,
  rewardTickets:0,
  maxClaims:1
 },
 {
  id:'diary',
  name:'岛屿观察日记',
  description:'记录一件小事或本周心情（30～2000 字），防止重复提交，每周限领一次。',
  period:'week',
  batch:1,
  enabled:true,
  rewardType:'tickets',
  rewardCoins:0,
  rewardTickets:1,
  maxClaims:1
 },
 {
  id:'greeting',
  name:'海风问候',
  description:'每日主题留言，写下一句给小岛或岛民的问候（5～300 字），每日限领一次。',
  period:'day',
  batch:2,
  enabled:false,
  rewardType:'coins',
  rewardCoins:5,
  rewardTickets:0,
  maxClaims:1
 },
 {
  id:'creative',
  name:'岛民创作',
  description:'每周在个人中心提交原创作品，经岛主审核通过后可领取奖励，每周限领一次。',
  period:'week',
  batch:2,
  enabled:false,
  rewardType:'tickets',
  rewardCoins:0,
  rewardTickets:2,
  maxClaims:1
 },
 {
  id:'exploration',
  name:'海岛探索',
  description:'每周完成指定地标真实互动（需服务端完成验证后方可领取），每周限领一次。',
  period:'week',
  batch:2,
  enabled:false,
  rewardType:'tickets',
  rewardCoins:0,
  rewardTickets:1,
  maxClaims:1
 }
];

const TASK_DEF_MAP=new Map(DEFAULT_COMMISSION_TASKS.map(t=>[t.id,t]));

export function commissionPeriod(at){
 const date=new Date(Date.parse(at)+28800000),day=date.toISOString().slice(0,10);
 date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
 return {day,week:date.toISOString().slice(0,10),once:'once'};
}

export function createCommissions({db,tx,now,error,audit,earn,grantTickets,getBalances,verify,requireOpen}){
 db.exec(`CREATE TABLE IF NOT EXISTS commission_diaries(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  week TEXT NOT NULL,
  body TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id,week),
  UNIQUE(user_id,content_hash)
 );
 CREATE TABLE IF NOT EXISTS commission_greetings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  body TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id,day)
 );
 CREATE TABLE IF NOT EXISTS commission_explorations(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  week TEXT NOT NULL,
  landmark_id TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  UNIQUE(user_id,week)
 );
 CREATE TABLE IF NOT EXISTS commission_claims(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  task_id TEXT NOT NULL,
  period TEXT NOT NULL,
  evidence TEXT NOT NULL,
  amount INTEGER NOT NULL,
  claimed_at TEXT NOT NULL,
  UNIQUE(user_id,task_id,period),
  UNIQUE(user_id,task_id,evidence)
 );
 CREATE TABLE IF NOT EXISTS commission_task_configs(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  period TEXT NOT NULL CHECK(period IN ('day','week','once')),
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  reward_type TEXT NOT NULL CHECK(reward_type IN ('coins','tickets','both')),
  reward_coins REAL NOT NULL DEFAULT 0,
  reward_tickets INTEGER NOT NULL DEFAULT 0,
  max_claims INTEGER NOT NULL DEFAULT 1,
  starts_at TEXT,
  ends_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
 );`);

 const claimCols=new Set(db.prepare('PRAGMA table_info(commission_claims)').all().map(c=>c.name));
 if(!claimCols.has('reward_type'))db.exec("ALTER TABLE commission_claims ADD COLUMN reward_type TEXT NOT NULL DEFAULT 'legacy'");
 if(!claimCols.has('reward_coins'))db.exec('ALTER TABLE commission_claims ADD COLUMN reward_coins REAL NOT NULL DEFAULT 0');
 if(!claimCols.has('reward_tickets'))db.exec('ALTER TABLE commission_claims ADD COLUMN reward_tickets INTEGER NOT NULL DEFAULT 0');

 const ready=id=>{verify(id);requireOpen()};

 function grantReward({userId,claimId,taskName,rewardType,rewardCoins,rewardTickets}){
  const reason='海风委托簿 · '+taskName;
  if((rewardType==='coins'||rewardType==='both')&&rewardCoins>0){
   earn(userId,rewardCoins,reason);
  }
  if((rewardType==='tickets'||rewardType==='both')&&rewardTickets>0){
   if(!grantTickets)throw error(503,'扭蛋券系统未启用，暂无法发放扭蛋券奖励');
   grantTickets(userId,{source:'commission:'+claimId,delta:rewardTickets,reason});
  }
 }

 function taskConfig(id){
  const def=TASK_DEF_MAP.get(id);
  if(!def)return null;
  const row=db.prepare('SELECT * FROM commission_task_configs WHERE id=?').get(id);
  if(!row)return {...def,startsAt:null,endsAt:null,revision:0,updatedAt:null};
  return {
   id:def.id,
   batch:def.batch,
   name:row.name,
   description:row.description,
   period:row.period,
   enabled:!!row.enabled,
   rewardType:row.reward_type,
   rewardCoins:Number(row.reward_coins||0),
   rewardTickets:Number(row.reward_tickets||0),
   maxClaims:Number(row.max_claims||1),
   startsAt:row.starts_at||null,
   endsAt:row.ends_at||null,
   revision:row.revision,
   updatedAt:row.updated_at
  };
 }

 function allTaskConfigs(){
  return DEFAULT_COMMISSION_TASKS.map(d=>taskConfig(d.id));
 }

 function isTaskWindowActive(t,atMs=Date.parse(now())){
  if(!t.enabled)return false;
  if(t.startsAt&&atMs<Date.parse(t.startsAt))return false;
  if(t.endsAt&&atMs>=Date.parse(t.endsAt))return false;
  return true;
 }

 function configureTask(b){
  if(!b||typeof b!=='object'||Array.isArray(b))throw error(400,'任务配置无效');
  if(b.confirmed!==true)throw error(400,'请确认保存任务配置');
  const id=String(b.id||'').trim();
  const def=TASK_DEF_MAP.get(id);
  if(!def)throw error(400,'无效的标准委托编号');
  const name=typeof b.name==='string'?b.name.trim():def.name;
  const description=typeof b.description==='string'?b.description.trim():def.description;
  const period=String(b.period||def.period);
  const enabled=b.enabled===true;
  const rewardType=String(b.rewardType||def.rewardType);
  const rewardCoins=Number(b.rewardCoins??0);
  const rewardTickets=Number(b.rewardTickets??0);
  const maxClaims=Number(b.maxClaims??1);
  const startsAt=b.startsAt?new Date(b.startsAt).toISOString():null;
  const endsAt=b.endsAt?new Date(b.endsAt).toISOString():null;

  if(
   !name||name.length>60||
   !description||description.length>500||
   !['day','week','once'].includes(period)||
   !['coins','tickets','both'].includes(rewardType)||
   !Number.isFinite(rewardCoins)||rewardCoins<0||rewardCoins>500||Math.round(rewardCoins*10)!==rewardCoins*10||
   !Number.isSafeInteger(rewardTickets)||rewardTickets<0||rewardTickets>20||
   (rewardType==='coins'&&rewardCoins<=0)||
   (rewardType==='tickets'&&rewardTickets<=0)||
   (rewardType==='both'&&(rewardCoins<=0||rewardTickets<=0))||
   !Number.isSafeInteger(maxClaims)||maxClaims<1||maxClaims>10||
   (b.startsAt&&!Number.isFinite(Date.parse(b.startsAt)))||
   (b.endsAt&&!Number.isFinite(Date.parse(b.endsAt)))||
   (startsAt&&endsAt&&Date.parse(endsAt)<=Date.parse(startsAt))||
   !Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0
  )throw error(400,'委托配置参数无效，请检查奖励、周期与时间范围');

  const finalCoins=rewardType==='tickets'?0:rewardCoins;
  const finalTickets=rewardType==='coins'?0:rewardTickets;

  return tx(()=>{
   const old=db.prepare('SELECT revision FROM commission_task_configs WHERE id=?').get(id);
   const currentRev=old?old.revision:0;
   if(currentRev!==b.expectedRevision)throw error(409,'委托配置已被更新，请刷新后重试');
   db.prepare(`INSERT INTO commission_task_configs(id,name,description,period,enabled,reward_type,reward_coins,reward_tickets,max_claims,starts_at,ends_at,revision,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)
    ON CONFLICT(id) DO UPDATE SET
     name=excluded.name,description=excluded.description,period=excluded.period,enabled=excluded.enabled,
     reward_type=excluded.reward_type,reward_coins=excluded.reward_coins,reward_tickets=excluded.reward_tickets,
     max_claims=excluded.max_claims,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
     revision=commission_task_configs.revision+1,updated_at=excluded.updated_at`)
    .run(id,name,description,period,enabled?1:0,rewardType,finalCoins,finalTickets,maxClaims,startsAt,endsAt,now());
   audit('commission.task.configure',{id,enabled,period,rewardType,rewardCoins:finalCoins,rewardTickets:finalTickets,startsAt,endsAt});
   return adminList();
  });
 }

 function evidence(id,taskId,p){
  if(taskId==='quiz')return db.prepare('SELECT day FROM quiz_attempts WHERE user_id=? AND day=? AND score>=3').get(id,p.day)?.day||null;
  if(taskId==='diary')return db.prepare('SELECT id FROM commission_diaries WHERE user_id=? AND week=?').get(id,p.week)?.id?.toString()||null;
  if(taskId==='greeting')return db.prepare('SELECT id FROM commission_greetings WHERE user_id=? AND day=?').get(id,p.day)?.id?.toString()||null;
  if(taskId==='creative')return db.prepare("SELECT w.id FROM resident_works w JOIN resident_work_reviews r ON r.work_id=w.id WHERE w.user_id=? AND w.status='submitted' AND r.decision='approved' AND w.updated_at<=r.reviewed_at AND NOT EXISTS(SELECT 1 FROM commission_claims c WHERE c.user_id=w.user_id AND c.task_id='creative' AND c.evidence=CAST(w.id AS TEXT)) ORDER BY r.reviewed_at,w.id LIMIT 1").get(id)?.id?.toString()||null;
  if(taskId==='exploration')return db.prepare('SELECT id FROM commission_explorations WHERE user_id=? AND week=?').get(id,p.week)?.id?.toString()||null;
  return null;
 }

 const special=createSpecialCommissions({db,tx,now,error,audit,grantReward,ready});

 function list(id){
  verify(id);
  const p=commissionPeriod(now()),atMs=Date.parse(now());
  const configs=allTaskConfigs();
  const stdItems=configs.filter(t=>t.enabled).map(t=>{
   const period=p[t.period]||p.day;
   const claimed=!!db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=? AND period=?').get(id,t.id,period);
   const active=isTaskWindowActive(t,atMs);
   const proof=evidence(id,t.id,p);
   const unavailableReason=!active?'当前不在任务开放时间内':(t.id==='exploration'&&!proof?'需完成指定地标互动并由服务端验证后方可领取':null);
   return {
    id:t.id,
    name:t.name,
    description:t.description,
    period:t.period,
    batch:t.batch,
    rewardType:t.rewardType,
    rewardCoins:t.rewardCoins,
    rewardTickets:t.rewardTickets,
    maxClaims:t.maxClaims,
    startsAt:t.startsAt,
    endsAt:t.endsAt,
    claimed,
    available:active&&t.id!=='exploration',
    completed:claimed||!!proof,
    unavailableReason
   };
  });
  const specialItems=special.items(id);
  const balances=getBalances?getBalances(id):{coins:0,tickets:0};
  return {
   name:'岛民事务所 · 海风委托簿',
   timezone:'Asia/Shanghai',
   day:p.day,
   week:p.week,
   balances,
   items:[...stdItems,...specialItems]
  };
 }

 function diary(id,b){
  ready(id);
  const cfg=taskConfig('diary');
  if(!isTaskWindowActive(cfg))throw error(403,'岛屿观察日记当前未开放');
  const body=typeof b.content==='string'?b.content.trim():'',normalized=body.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');
  if([...normalized].length<30||[...body].length>2000)throw error(400,'观察日记有效内容需至少30字，最多2000字');
  const hash=createHash('sha256').update(normalized).digest('hex');
  return tx(()=>{
   ready(id);
   const {week}=commissionPeriod(now());
   if(db.prepare('SELECT 1 FROM commission_diaries WHERE user_id=? AND content_hash=?').get(id,hash))throw error(409,'请勿重复提交相同内容的观察日记');
   if(db.prepare('SELECT 1 FROM commission_diaries WHERE user_id=? AND week=?').get(id,week))throw error(409,'本周已提交观察日记');
   db.prepare('INSERT INTO commission_diaries(user_id,week,body,content_hash,created_at) VALUES(?,?,?,?,?)').run(id,week,body,hash,now());
   audit('commission.diary',{userId:id,week});
   return list(id);
  });
 }

 function greeting(id,b){
  ready(id);
  const cfg=taskConfig('greeting');
  if(!isTaskWindowActive(cfg))throw error(403,'海风问候当前未开放');
  const body=typeof b.content==='string'?b.content.trim():'',normalized=body.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');
  if([...normalized].length<5||[...body].length>300)throw error(400,'海风问候需至少5字，最多300字');
  const hash=createHash('sha256').update(normalized).digest('hex');
  return tx(()=>{
   ready(id);
   const {day}=commissionPeriod(now());
   if(db.prepare('SELECT 1 FROM commission_greetings WHERE user_id=? AND day=?').get(id,day))throw error(409,'今日已留下海风问候');
   db.prepare('INSERT INTO commission_greetings(user_id,day,body,content_hash,created_at) VALUES(?,?,?,?,?)').run(id,day,body,hash,now());
   audit('commission.greeting',{userId:id,day});
   return list(id);
  });
 }

 function claim(id,b){
  ready(id);
  if(typeof b.taskId==='string'&&b.taskId.startsWith('special:')){
   const res=special.claim(id,b);
   return {...list(id),...res};
  }
  const cfg=taskConfig(b.taskId);
  if(!cfg)throw error(400,'委托不存在');
  if(!isTaskWindowActive(cfg))throw error(403,cfg.name+'当前未开放');
  return tx(()=>{
   ready(id);
   const p=commissionPeriod(now()),period=p[cfg.period]||p.day;
   if(db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=? AND period=?').get(id,cfg.id,period))return {...list(id),alreadyClaimed:true};
   const proof=evidence(id,cfg.id,p);
   if(!proof){
    if(cfg.id==='exploration')throw error(409,'海岛探索尚未完成服务端互动验证，禁止领取');
    throw error(409,'尚未完成委托或审核未通过');
   }
   const result=db.prepare('INSERT INTO commission_claims(user_id,task_id,period,evidence,amount,claimed_at,reward_type,reward_coins,reward_tickets) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id,cfg.id,period,proof,cfg.rewardTickets||Math.round(cfg.rewardCoins)||1,now(),cfg.rewardType,cfg.rewardCoins,cfg.rewardTickets);
   grantReward({userId:id,claimId:Number(result.lastInsertRowid),taskName:cfg.name,rewardType:cfg.rewardType,rewardCoins:cfg.rewardCoins,rewardTickets:cfg.rewardTickets});
   audit('commission.claim',{userId:id,taskId:cfg.id,period,rewardType:cfg.rewardType,rewardCoins:cfg.rewardCoins,rewardTickets:cfg.rewardTickets});
   return {...list(id),claimed:true};
  });
 }

 function adminList(){
  const sp=special.adminList();
  const grants=db.prepare(`SELECT c.id,c.user_id AS userId,u.nickname,c.task_id AS taskId,c.period,c.reward_type AS rewardType,c.reward_coins AS rewardCoins,c.reward_tickets AS rewardTickets,c.amount,c.claimed_at AS claimedAt
   FROM commission_claims c LEFT JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 100`).all();
  return {
   tasks:allTaskConfigs(),
   definitions:sp.definitions,
   submissions:sp.submissions,
   grants
  };
 }

 return {
  list,
  diary,
  greeting,
  claim,
  configureTask,
  configure:special.configure,
  adminList,
  submitSpecial:special.submitSpecial,
  reviewSpecial:special.reviewSpecial
 };
}
