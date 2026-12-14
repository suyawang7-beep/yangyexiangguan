const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
export function createTickets({db,now}){
 db.exec('CREATE TABLE IF NOT EXISTS winter_ticket_ledger(user_id TEXT NOT NULL REFERENCES users(id),source TEXT NOT NULL,delta INTEGER NOT NULL CHECK(delta<>0),reason TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,source))');
 function balance(userId){let total=0;for(const r of db.prepare('SELECT delta FROM winter_ticket_ledger WHERE user_id=?').iterate(userId)){total+=r.delta;if(!Number.isSafeInteger(total))fail(409,'扭蛋券数量超出范围')}return total}
 function change(userId,{source,delta,reason}){
  if(!db.isTransaction)fail(500,'扭蛋券变动必须在资产结算事务内执行');
  if(typeof source!=='string'||!source||source.length>200||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||typeof reason!=='string'||!reason.trim()||reason.length>300)fail(400,'扭蛋券变动无效');
  const old=db.prepare('SELECT delta,reason FROM winter_ticket_ledger WHERE user_id=? AND source=?').get(userId,source);
  if(old){if(old.delta!==delta||old.reason!==reason)fail(409,'扭蛋券来源编号已用于其他内容');return {source,delta}}
  const next=balance(userId)+delta;if(!Number.isSafeInteger(next)||next<0)fail(409,'扭蛋券不足或数量超出范围');
  db.prepare('INSERT INTO winter_ticket_ledger VALUES(?,?,?,?,?)').run(userId,source,delta,reason,now());return {source,delta};
 }
 return {balance,change};
}
