import {coinTenths,ledgerBalance} from './money.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdirSync,readdirSync,statSync,existsSync,renameSync,unlinkSync,chmodSync,createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {dirname,resolve} from 'node:path';

const fail=(status,message)=>Object.assign(new Error(message),{status});
const manualName=/^manual-\d+-[a-f0-9]{12}\.sqlite$/;
const capacity=200*1024*1024;

export async function streamBackup(res,file){
 const input=createReadStream(file.path);
 res.writeHead(200,{'content-type':'application/octet-stream','content-disposition':'attachment; filename="'+file.name+'"','content-length':file.size,'cache-control':'private, no-store','x-content-type-options':'nosniff'});
 try{await pipeline(input,res)}catch{if(!res.destroyed)res.destroy()}
}

export function createOperations(db,dbPath,audit){
 const hasTable=table=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
 const folder=resolve(dirname(dbPath),'backups');
 function listBackups(){
  if(!existsSync(folder))return [];
  return readdirSync(folder).filter(name=>manualName.test(name)).map(name=>{
   const info=statSync(resolve(folder,name));return {name,size:info.size,createdAt:info.mtime.toISOString()};
  }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 }
 function createBackup(){
  mkdirSync(folder,{recursive:true,mode:0o700});
  const existing=readdirSync(folder).filter(name=>name.endsWith('.sqlite'));
  const used=existing.reduce((total,name)=>total+statSync(resolve(folder,name)).size,0);
  const expected=db.prepare('PRAGMA page_count').get().page_count*db.prepare('PRAGMA page_size').get().page_size;
  if(existing.length>=50||used+expected>capacity)throw fail(409,'备份空间达到保留上限，请先由运维离线转存；系统不会自动删除旧备份');
  const name='manual-'+Date.now()+'-'+randomBytes(6).toString('hex')+'.sqlite';
  const target=resolve(folder,name),temporary=target+'.partial';
  try{
   db.exec("VACUUM INTO '"+temporary.replaceAll("'","''")+"'");
   chmodSync(temporary,0o600);
   const copy=new DatabaseSync(temporary,{readOnly:true});
   try{if(Object.values(copy.prepare('PRAGMA quick_check').get())[0]!=='ok')throw Error('Snapshot integrity check failed')}finally{copy.close()}
   renameSync(temporary,target);
  }finally{if(existsSync(temporary))unlinkSync(temporary)}
  const info=statSync(target);audit('backup.create',{name,size:info.size});
  return {name,size:info.size,createdAt:info.mtime.toISOString()};
 }
 function backupFile(name){
  if(typeof name!=='string'||!manualName.test(name))throw fail(400,'备份文件名无效');
  const path=resolve(folder,name);if(!existsSync(path)||!statSync(path).isFile())throw fail(404,'备份不存在');
  audit('backup.download',{name});return {path,name,size:statSync(path).size};
 }
 function exportOperations(){
  let out;
  db.exec('BEGIN');
  try{
   // Explicit columns: no recovery hashes, sessions, or redemption-code credentials.
   const data={
    mailBatches:hasTable('island_mail_batches')?db.prepare('SELECT id,gift,revision,actor,created_at,confirmed_at FROM island_mail_batches ORDER BY created_at,id').all():[],
    mailBatchRecipients:hasTable('island_mail_batch_recipients')?db.prepare('SELECT batch_id,user_id,verified,status,mail_id,error_code FROM island_mail_batch_recipients ORDER BY batch_id,user_id').all():[],
    mailBatchRetries:hasTable('island_mail_batch_retries')?db.prepare('SELECT request_id,batch_id,created_at FROM island_mail_batch_retries ORDER BY created_at,request_id').all():[],
    mailRewardNotes:hasTable('island_mail_reward_notes')?db.prepare('SELECT mail_id,reason FROM island_mail_reward_notes ORDER BY mail_id').all():[],
    fusionMailRewards:hasTable('island_mail_fusion_rewards')?db.prepare('SELECT mail_id,amount FROM island_mail_fusion_rewards ORDER BY mail_id').all():[],
    cardFusions:hasTable('card_fusions')?db.prepare('SELECT id,user_id,request_id,source_a,source_b,result_card_id,result_rarity,created_at FROM card_fusions ORDER BY id').all():[],
    fusionQuotaGrants:hasTable('fusion_quota_grants')?db.prepare('SELECT request_id,user_id,day,amount,reason,actor,created_at FROM fusion_quota_grants ORDER BY created_at,request_id').all():[],
    quizAttempts:db.prepare('SELECT user_id,day,group_index,score,answers_json,feedback_json,attempts,rewarded,created_at,updated_at FROM quiz_attempts ORDER BY day,user_id').all(),
    memberships:db.prepare('SELECT user_id,status,submitted_at,reviewed_at FROM memberships ORDER BY user_id').all(),
    users:db.prepare('SELECT u.id,u.nickname,u.created_at FROM users u ORDER BY u.rowid').all().map(row=>({...row,coins:ledgerBalance(db,row.id)})),
    ledger:db.prepare('SELECT id,user_id,amount,reason,created_at FROM ledger ORDER BY id').all().map(row=>({...row,amount:coinTenths(row.amount)/10})),
    islandMail:db.prepare('SELECT id,user_id,title,message,kind,amount,item_name,created_at,claimed_at FROM island_mail ORDER BY id').all().map(row=>({...row,amount:coinTenths(row.amount)/10})),
    islandItems:db.prepare('SELECT mail_id,user_id,item_name,acquired_at FROM island_items ORDER BY mail_id').all(),
    tasks:db.prepare('SELECT user_id,task_id,redeemed_at FROM tasks ORDER BY rowid').all(),
    checkins:db.prepare('SELECT user_id,day FROM checkins ORDER BY rowid').all(),
    draws:db.prepare('SELECT id,user_id,card_id,rarity,created_at FROM draws ORDER BY id').all(),
    bonuses:db.prepare('SELECT user_id,threshold FROM bonuses ORDER BY rowid').all(),
    announcements:db.prepare('SELECT id,title,body,published,created_at,updated_at FROM announcements ORDER BY id').all(),
    activitySettings:db.prepare('SELECT starts_at,ends_at,updated_at FROM activity_settings ORDER BY id').all(),
    visualSettings:db.prepare('SELECT key,enabled,updated_at FROM visual_settings ORDER BY key').all(),
    assetLayouts:db.prepare('SELECT name,settings,updated_at FROM asset_layouts ORDER BY name').all(),
    ocProfiles:db.prepare('SELECT id,name,description,sort_order,hidden,updated_at FROM oc_profiles ORDER BY sort_order,id').all(),
    residentOcBindings:hasTable('resident_oc_bindings')?db.prepare('SELECT user_id,oc_id,bound_by,bound_at,updated_at FROM resident_oc_bindings ORDER BY user_id').all():[],
    cardProfiles:db.prepare('SELECT card_id,name,story,oc_id,updated_at FROM card_profiles ORDER BY card_id').all(),
    islandMessages:db.prepare('SELECT id,user_id,body,anonymous,reply,created_at,replied_at,hidden FROM island_messages ORDER BY id').all(),
    winterSettings:hasTable('winter_settings')?db.prepare('SELECT id,config FROM winter_settings ORDER BY id').all():[],
    winterProducts:hasTable('winter_products')?db.prepare('SELECT id,draft,published,revision,updated_at FROM winter_products ORDER BY id').all():[],
    winterOffers:hasTable('winter_offers')?db.prepare('SELECT id,product_id,draft,published,revision,sold,updated_at FROM winter_offers ORDER BY id').all():[],
    winterShopCategories:hasTable('winter_shop_categories')?db.prepare('SELECT id,name,sort_order,enabled,revision,updated_at FROM winter_shop_categories ORDER BY sort_order,id').all():[],
    winterInventory:hasTable('winter_inventory')?db.prepare('SELECT user_id,product_id,quantity,first_at FROM winter_inventory ORDER BY user_id,product_id').all():[],
    liveGachaOperators:hasTable('live_gacha_operators')?db.prepare('SELECT * FROM live_gacha_operators').all():[],
    liveGachaSessions:hasTable('live_gacha_sessions')?db.prepare('SELECT * FROM live_gacha_sessions').all():[],
    liveGachaDraws:hasTable('live_gacha_draws')?db.prepare('SELECT * FROM live_gacha_draws').all():[],
    fortuneGachaPrizes:hasTable('fortune_gacha_prizes')?db.prepare('SELECT * FROM fortune_gacha_prizes ORDER BY sort_order,id').all():[],
    fortuneGachaAssets:hasTable('fortune_gacha_assets')?db.prepare('SELECT * FROM fortune_gacha_assets ORDER BY id').all():[],
    fortuneGachaSettings:hasTable('fortune_gacha_settings')?db.prepare('SELECT * FROM fortune_gacha_settings ORDER BY key').all():[],
    fortuneGachaLedger:hasTable('fortune_gacha_ledger')?db.prepare('SELECT * FROM fortune_gacha_ledger ORDER BY rowid').all():[],
    fortuneGachaEntitlements:hasTable('fortune_gacha_entitlements')?db.prepare('SELECT * FROM fortune_gacha_entitlements ORDER BY rowid').all():[],
    winterOrders:hasTable('winter_orders')?db.prepare('SELECT user_id,request_id,offer_id,quantity,result,created_at FROM winter_orders ORDER BY rowid').all():[],
    winterMovements:hasTable('winter_movements')?db.prepare('SELECT id,user_id,product_id,delta,source,created_at FROM winter_movements ORDER BY id').all():[],
    winterTicketLedger:hasTable('winter_ticket_ledger')?db.prepare('SELECT user_id,source,delta,reason,created_at FROM winter_ticket_ledger ORDER BY rowid').all():[],
    winterResidentCosmetics:hasTable('winter_resident_cosmetics')?db.prepare('SELECT * FROM winter_resident_cosmetics ORDER BY user_id').all():[],
    winterWishes:hasTable('winter_wishes')?db.prepare('SELECT id,user_id,message,state,created_at FROM winter_wishes ORDER BY id').all():[],
    winterStamps:hasTable('winter_stamps')?db.prepare('SELECT user_id,day,coins,tickets,created_at FROM winter_stamps ORDER BY created_at,user_id,day').all():[],
    winterRolls:hasTable('winter_rolls')?db.prepare('SELECT user_id,request_id,product_id,created_at FROM winter_rolls ORDER BY created_at,user_id,request_id').all():[],
    winterFreeRolls:hasTable('winter_free_rolls')?db.prepare('SELECT user_id,day,request_id,created_at FROM winter_free_rolls ORDER BY created_at,user_id,day').all():[]
   };
   const fusionMail=new Map(data.fusionMailRewards.map(r=>[r.mail_id,r.amount])),notes=new Map(data.mailRewardNotes.map(r=>[r.mail_id,r.reason]));
   data.islandMail=data.islandMail.map(row=>({...row,...(fusionMail.has(row.id)?{kind:'fusion',amount:fusionMail.get(row.id),item_name:''}:{}),...(notes.has(row.id)?{reason:notes.get(row.id)}:{})}));
   out={format:'buzhi-operations',version:1,exportedAt:new Date().toISOString(),timezone:'Asia/Shanghai',data};
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e}
  audit('operations.export',{users:out.data.users.length,draws:out.data.draws.length});return out;
 }
 return {listBackups,createBackup,backupFile,exportOperations};
}

