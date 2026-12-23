const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;

export function createTickets({db,now,tx,audit}){
 db.exec('CREATE TABLE IF NOT EXISTS winter_ticket_ledger(user_id TEXT NOT NULL REFERENCES users(id),source TEXT NOT NULL,delta INTEGER NOT NULL CHECK(delta<>0),reason TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,source))');

 function balance(userId){
  let total=0;
  for(const r of db.prepare('SELECT delta FROM winter_ticket_ledger WHERE user_id=?').iterate(userId)){
   total+=r.delta;
   if(!Number.isSafeInteger(total))fail(409,'扭蛋券数量超出范围');
  }
  return total;
 }

 function change(userId,{source,delta,reason}){
  if(!db.isTransaction)fail(500,'扭蛋券变动必须在资产结算事务内执行');
  if(typeof source!=='string'||!source||source.length>200||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||typeof reason!=='string'||!reason.trim()||reason.length>300)fail(400,'扭蛋券变动无效');
  const old=db.prepare('SELECT delta,reason FROM winter_ticket_ledger WHERE user_id=? AND source=?').get(userId,source);
  if(old){if(old.delta!==delta||old.reason!==reason)fail(409,'扭蛋券来源编号已用于其他内容');return {source,delta,already:true}}
  const next=balance(userId)+delta;
  if(!Number.isSafeInteger(next)||next<0)fail(409,'扭蛋券不足或数量超出范围');
  db.prepare('INSERT INTO winter_ticket_ledger VALUES(?,?,?,?,?)').run(userId,source,delta,reason,now());
  return {source,delta,already:false};
 }

 function grantAdmin(b){
  if(!tx)fail(500,'未配置事务管理器');
  if(b?.confirmed!==true)fail(400,'请勾选或确认发放扭蛋券操作');
  const userId=typeof b.userId==='string'?b.userId.trim():'';
  const amount=b.amount;
  const reason=typeof b.reason==='string'?b.reason.trim():'';
  const requestId=typeof b.requestId==='string'?b.requestId.trim():'';
  if(!userId||userId.length>100)fail(400,'请填写有效的岛民编号');
  if(!integer(amount,1,1000))fail(400,'单次发放扭蛋券数量须为 1 至 1000 的整数');
  if(!reason||reason.length>200)fail(400,'请填写 1 至 200 字的发放原因');
  if(!/^[-a-zA-Z0-9_]{8,80}$/.test(requestId))fail(400,'发放请求编号须为 8 至 80 位字母数字或连字符');
  const source='admin:'+requestId;
  return tx(()=>{
   const prior=db.prepare('SELECT user_id,delta,reason FROM winter_ticket_ledger WHERE source=?').get(source);
   if(prior){
    if(prior.user_id===userId&&prior.delta===amount&&prior.reason===reason){
     return {userId,delta:amount,balance:balance(userId),source,already:true};
    }
    fail(409,'该发放请求编号已用于其他岛民或数额，请更换编号');
   }
   const user=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);
   if(!user)fail(404,'岛民不存在');
   change(userId,{source,delta:amount,reason});
   audit?.('winter.tickets.grant',{userId,amount,requestId,reason});
   return {userId,nickname:user.nickname,delta:amount,balance:balance(userId),source,already:false};
  });
 }

 function searchUsers(q=''){
  const term=String(q||'').trim();
  const rows=term
   ? db.prepare('SELECT id,nickname,created_at FROM users WHERE id LIKE ? OR nickname LIKE ? ORDER BY created_at DESC LIMIT 30').all('%'+term+'%','%'+term+'%')
   : db.prepare('SELECT id,nickname,created_at FROM users ORDER BY created_at DESC LIMIT 30').all();
  return rows.map(r=>({id:r.id,nickname:r.nickname,createdAt:r.created_at,balance:balance(r.id)}));
 }

 function ledgerPage(offset=0,userId=''){
  if(!integer(offset,0,10000000))fail(400,'页码无效');
  const uid=String(userId||'').trim();
  const sql=uid
   ? 'SELECT l.user_id,u.nickname,l.source,l.delta,l.reason,l.created_at FROM winter_ticket_ledger l LEFT JOIN users u ON u.id=l.user_id WHERE l.user_id=? ORDER BY l.rowid DESC LIMIT 51 OFFSET ?'
   : 'SELECT l.user_id,u.nickname,l.source,l.delta,l.reason,l.created_at FROM winter_ticket_ledger l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.rowid DESC LIMIT 51 OFFSET ?';
  const rows=uid?db.prepare(sql).all(uid,offset):db.prepare(sql).all(offset);
  return {rows:rows.slice(0,50),more:rows.length>50};
 }

 return {balance,change,grantAdmin,searchUsers,ledgerPage};
}
