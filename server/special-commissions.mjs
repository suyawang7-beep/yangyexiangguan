import {commissionPeriod} from './commissions.mjs';

export function createSpecialCommissions({db,tx,now,error,audit,grantReward,ready}){
 db.exec(`CREATE TABLE IF NOT EXISTS special_commissions(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  reward INTEGER NOT NULL,
  claim_limit TEXT NOT NULL,
  requires_review INTEGER NOT NULL,
  status TEXT NOT NULL,
  revision INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS special_commission_submissions(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  commission_id TEXT NOT NULL REFERENCES special_commissions(id),
  period TEXT NOT NULL,
  body TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'pending',
  revision INTEGER NOT NULL DEFAULT 1,
  definition_revision INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(user_id,commission_id,period)
 );`);

 const cols=new Set(db.prepare('PRAGMA table_info(special_commissions)').all().map(c=>c.name));
 if(!cols.has('reward_type'))db.exec("ALTER TABLE special_commissions ADD COLUMN reward_type TEXT NOT NULL DEFAULT 'tickets'");
 if(!cols.has('reward_coins'))db.exec('ALTER TABLE special_commissions ADD COLUMN reward_coins REAL NOT NULL DEFAULT 0');
 if(!cols.has('reward_tickets'))db.exec('ALTER TABLE special_commissions ADD COLUMN reward_tickets INTEGER NOT NULL DEFAULT 1');
 if(!cols.has('threshold'))db.exec("ALTER TABLE special_commissions ADD COLUMN threshold TEXT NOT NULL DEFAULT ''");

 const definition=id=>db.prepare('SELECT * FROM special_commissions WHERE id=?').get(id);
 const period=t=>t.claim_limit==='week'?commissionPeriod(now()).week:'once';
 const active=t=>t&&t.status==='active'&&Date.parse(t.starts_at)<=Date.parse(now())&&Date.parse(now())<Date.parse(t.ends_at);
 const normalizeReward=t=>{
  const rewardType=['coins','tickets','both'].includes(t.reward_type)?t.reward_type:'tickets';
  const rewardCoins=Number(t.reward_coins||0);
  const rewardTickets=Number.isSafeInteger(t.reward_tickets)?t.reward_tickets:(Number.isSafeInteger(t.reward)?t.reward:1);
  return {
   rewardType,
   rewardCoins:rewardType==='tickets'?0:rewardCoins,
   rewardTickets:rewardType==='coins'?0:rewardTickets
  };
 };

 function requireTask(id){
  const t=definition(id);
  if(!active(t))throw error(409,'特别委托当前未开放');
  if(!t.requires_review)throw error(409,'免审核特别委托尚未接入服务端完成验证');
  return t;
 }

 function configure(b){
  const {id,name,description,startsAt,endsAt,limit,requiresReview,status,expectedRevision}=b;
  const rewardType=b.rewardType||'tickets';
  const rewardCoins=b.rewardCoins!==undefined?Number(b.rewardCoins):0;
  const rewardTickets=b.rewardTickets!==undefined?Number(b.rewardTickets):(b.reward!==undefined?Number(b.reward):1);
  const threshold=typeof b.threshold==='string'?b.threshold.trim():'';
  if(
   b.confirmed!==true||
   typeof id!=='string'||!/^[a-z][a-z0-9-]{1,50}$/.test(id)||
   typeof name!=='string'||!name.trim()||name.length>80||
   typeof description!=='string'||!description.trim()||description.length>2000||
   threshold.length>200||
   typeof startsAt!=='string'||typeof endsAt!=='string'||
   !Number.isFinite(Date.parse(startsAt))||!Number.isFinite(Date.parse(endsAt))||
   Date.parse(endsAt)<=Date.parse(startsAt)||
   !['coins','tickets','both'].includes(rewardType)||
   !Number.isFinite(rewardCoins)||rewardCoins<0||rewardCoins>500||Math.round(rewardCoins*10)!==rewardCoins*10||
   !Number.isSafeInteger(rewardTickets)||rewardTickets<0||rewardTickets>20||
   (rewardType==='coins'&&rewardCoins<=0)||
   (rewardType==='tickets'&&rewardTickets<=0)||
   (rewardType==='both'&&(rewardCoins<=0||rewardTickets<=0))||
   !['once','week'].includes(limit)||
   typeof requiresReview!=='boolean'||
   !['draft','active','paused','archived'].includes(status)||
   !Number.isSafeInteger(expectedRevision)||expectedRevision<0
  )throw error(400,'特别委托配置无效');

  const finalCoins=rewardType==='tickets'?0:rewardCoins;
  const finalTickets=rewardType==='coins'?0:rewardTickets;
  const legacyReward=Math.max(1,finalTickets||Math.round(finalCoins)||1);

  return tx(()=>{
   const old=definition(id);
   if((old?.revision||0)!==expectedRevision)throw error(409,'委托已更新，请刷新');
   db.prepare(`INSERT INTO special_commissions(id,name,description,starts_at,ends_at,reward,claim_limit,requires_review,status,revision,reward_type,reward_coins,reward_tickets,threshold)
    VALUES(?,?,?,?,?,?,?,?,?,1,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
     name=excluded.name,description=excluded.description,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
     reward=excluded.reward,claim_limit=excluded.claim_limit,requires_review=excluded.requires_review,
     status=excluded.status,revision=special_commissions.revision+1,
     reward_type=excluded.reward_type,reward_coins=excluded.reward_coins,reward_tickets=excluded.reward_tickets,threshold=excluded.threshold`)
    .run(id,name.trim(),description.trim(),new Date(startsAt).toISOString(),new Date(endsAt).toISOString(),legacyReward,limit,requiresReview?1:0,status,rewardType,finalCoins,finalTickets,threshold);
   audit('commission.configure',{id,expectedRevision,status,rewardType,rewardCoins:finalCoins,rewardTickets:finalTickets});
   return adminList();
  });
 }

 function adminList(){
  return {
   definitions:db.prepare('SELECT * FROM special_commissions ORDER BY rowid DESC').all().map(t=>({...t,...normalizeReward(t),threshold:t.threshold||''})),
   submissions:db.prepare(`SELECT s.id,s.user_id AS userId,u.nickname,s.commission_id AS commissionId,s.period,s.body,s.decision,s.revision,s.created_at AS createdAt
    FROM special_commission_submissions s LEFT JOIN users u ON u.id=s.user_id ORDER BY s.id DESC LIMIT 100`).all()
  };
 }

 function submitSpecial(id,b){
  ready(id);
  const body=typeof b.content==='string'?b.content.trim():'';
  if([...body].length<15||body.length>2000)throw error(400,'参与说明需15至2000字');
  return tx(()=>{
   ready(id);
   const t=requireTask(b.id),p=period(t);
   if(db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=?').get(id,'special:'+t.id)&&t.claim_limit==='once')throw error(409,'已经领取过此特别委托');
   const old=db.prepare('SELECT id,decision,definition_revision FROM special_commission_submissions WHERE user_id=? AND commission_id=? AND period=?').get(id,t.id,p);
   if(old){
    if(old.decision!=='rejected'&&old.definition_revision===t.revision)throw error(409,'已提交本期说明，请等待审核');
    if(db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=? AND period=?').get(id,'special:'+t.id,p))throw error(409,'本期奖励已领取');
    db.prepare("UPDATE special_commission_submissions SET body=?,decision='pending',revision=revision+1,definition_revision=? WHERE id=?").run(body,t.revision,old.id);
    audit('commission.special.resubmit',{userId:id,commissionId:t.id});
    return {id:old.id};
   }
   const row=db.prepare('INSERT INTO special_commission_submissions(user_id,commission_id,period,body,definition_revision,created_at) VALUES(?,?,?,?,?,?)').run(id,t.id,p,body,t.revision,now());
   audit('commission.special.submit',{userId:id,commissionId:t.id});
   return {id:Number(row.lastInsertRowid)};
  });
 }

 function reviewSpecial(b){
  if(b.confirmed!==true||!Number.isSafeInteger(b.id)||!Number.isSafeInteger(b.expectedRevision)||!['approved','rejected'].includes(b.decision))throw error(400,'审核参数无效');
  return tx(()=>{
   const r=db.prepare('UPDATE special_commission_submissions SET decision=?,revision=revision+1 WHERE id=? AND revision=?').run(b.decision,b.id,b.expectedRevision);
   if(!r.changes)throw error(409,'投稿已更新，请刷新');
   audit('commission.special.review',{id:b.id,decision:b.decision});
   return adminList();
  });
 }

 function claim(id,b){
  ready(id);
  return tx(()=>{
   ready(id);
   const t=requireTask(b.taskId.slice(8)),p=period(t);
   const rw=normalizeReward(t);
   const prior=db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=? AND period=?').get(id,b.taskId,p);
   if(prior)return {alreadyClaimed:true};
   const evidence=db.prepare("SELECT id,definition_revision FROM special_commission_submissions WHERE user_id=? AND commission_id=? AND period=? AND decision='approved'").get(id,t.id,p);
   if(!evidence)throw error(409,'参与说明尚未审核通过');
   if(evidence.definition_revision!==t.revision)throw error(409,'委托规则已变更，请联系岛主核对');
   const row=db.prepare('INSERT INTO commission_claims(user_id,task_id,period,evidence,amount,claimed_at,reward_type,reward_coins,reward_tickets) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id,b.taskId,p,String(evidence.id),rw.rewardTickets||Math.round(rw.rewardCoins)||1,now(),rw.rewardType,rw.rewardCoins,rw.rewardTickets);
   grantReward({userId:id,claimId:Number(row.lastInsertRowid),taskName:t.name,...rw});
   audit('commission.special.claim',{userId:id,commissionId:t.id,...rw});
   return {claimed:true,reward:rw};
  });
 }

 function items(id){
  return db.prepare("SELECT * FROM special_commissions WHERE status='active'").all().filter(active).map(t=>{
   const p=period(t),rw=normalizeReward(t);
   const claimed=!!db.prepare('SELECT 1 FROM commission_claims WHERE user_id=? AND task_id=? AND period=?').get(id,'special:'+t.id,p);
   const submission=db.prepare('SELECT decision,definition_revision FROM special_commission_submissions WHERE user_id=? AND commission_id=? AND period=?').get(id,t.id,p);
   return {
    id:'special:'+t.id,
    name:t.name,
    description:t.description,
    threshold:t.threshold||'',
    period:t.claim_limit,
    batch:1,
    startsAt:t.starts_at,
    endsAt:t.ends_at,
    ...rw,
    claimed,
    available:!!t.requires_review,
    completed:claimed||(submission?.decision==='approved'&&submission.definition_revision===t.revision),
    submitted:!!submission,
    decision:submission?.decision||null,
    unavailableReason:t.requires_review?null:'尚未接入服务端完成验证'
   };
  });
 }

 return {configure,adminList,submitSpecial,reviewSpecial,claim,items};
}
