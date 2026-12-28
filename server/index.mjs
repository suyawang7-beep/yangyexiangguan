import {createLiveGacha} from './winter/live-gacha.mjs';
import {createFestival} from './winter/festival.mjs';
import {createSiteModules} from './winter/modules.mjs';
import {createCosmetics} from './winter/cosmetics.mjs';
import {createTickets} from './winter/tickets.mjs';
import {createCommerce} from './winter/commerce.mjs';
import {WINTER_ASSET_HELP} from './winter/assets.mjs';
import {createWeatherContent} from './weather-content.mjs';
import {createSouvenirAssets} from './souvenir-assets.mjs';
import {createResidentTitles} from './resident-titles.mjs';
import {createOcIdentity} from './oc-identity.mjs';
import {createCommissions} from './commissions.mjs';
import {createMailBatches} from './mail-batches.mjs';
import {coinTenths,ledgerBalance,validCoinAmount,sumCoinRows} from './money.mjs';
import {createFusionQuota} from './fusion-quota.mjs';
import {createAdminV2Config} from './admin-v2-config.mjs';
import {createTopicAssets} from './topic-assets.mjs';
import {serveAdminV2} from './admin-v2-pages.mjs';
import {createFeatureAccess} from './feature-access.mjs';
import {createCoinCodeAdmin} from './coin-code-admin.mjs';
import {createQuiz} from './quiz.mjs';
import {listTaskWritings} from './task-writings.mjs';
import {createMessageBoard} from './message-board.mjs';
import {createAccountRecovery} from './account-recovery.mjs';
import {createResidentCenter} from './resident-center.mjs';
import {createMembership} from './membership.mjs';
import {listVisitors} from './visitors.mjs';
import {createMaintenance} from './maintenance.mjs';
import {assetHelp} from './asset-help.mjs';
import {TODAY_CARDS} from './card-release.mjs';
import {PLANNED_SIXTY_CARDS} from './card-expansion-planned.mjs';
import http from 'node:http';
import {createOperations,streamBackup} from './operations.mjs';
import {activityPhase,validateActivity} from './activity.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomInt,createHash,timingSafeEqual,scryptSync} from 'node:crypto';
import {mkdirSync,readFileSync,existsSync,writeFileSync,renameSync,unlinkSync,copyFileSync,readdirSync,statSync} from 'node:fs';
import {dirname,resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const SITE_HTML=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const ADMIN_PAGES=new Set(['island-mail','quiz-results','task-writings','messages','overview','activity','codes','announcements','visual','code-statistics','test-cleanup','users','user-details','audit','characters','cards','assets','asset-check','backups','members','visitors','site-maintenance','coins','office','recovery','residents','account-recovery']);
const ADMIN_SCRIPTS=new Set(['quiz-results.js','task-writings.js','messages.js','navigation.js','membership.js','maintenance.js','residents.js','account-recovery.js','feature-access.js','mail-batches.js']);
const ADMIN_HTML=readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
const PORT=Number(process.env.PORT||4178),HOST=process.env.HOST||'127.0.0.1',DB_PATH=resolve(process.env.DB_PATH||'./data/island.sqlite'),ADMIN=process.env.ADMIN_TOKEN||'';
const BUILD_REVISION=/^[a-f0-9]{7,40}$/i.test(process.env.RAILWAY_GIT_COMMIT_SHA||'')?process.env.RAILWAY_GIT_COMMIT_SHA:'unknown';
if(ADMIN.length<32)throw Error('Set a random ADMIN_TOKEN of at least 32 characters');
mkdirSync(dirname(DB_PATH),{recursive:true});
const ASSET_DIR=resolve(process.env.ASSET_DIR||resolve(dirname(DB_PATH),'assets'));
mkdirSync(ASSET_DIR,{recursive:true});
const db=new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
const schema=[
'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,nickname TEXT NOT NULL,secret_hash TEXT NOT NULL,created_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL)',
'CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL REFERENCES users(id),amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS tasks(user_id TEXT NOT NULL REFERENCES users(id),task_id TEXT NOT NULL,redeemed_at TEXT NOT NULL,PRIMARY KEY(user_id,task_id))',
'CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY,task_id TEXT NOT NULL,redeemed_by TEXT REFERENCES users(id),redeemed_at TEXT)',
 'CREATE TABLE IF NOT EXISTS coin_redemption_campaigns(id TEXT PRIMARY KEY,code_hash TEXT NOT NULL UNIQUE,amount_tenths INTEGER NOT NULL CHECK(amount_tenths>0),max_uses INTEGER NOT NULL CHECK(max_uses>0),redeemed_count INTEGER NOT NULL DEFAULT 0 CHECK(redeemed_count>=0 AND redeemed_count<=max_uses),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS coin_redemption_claims(campaign_id TEXT NOT NULL REFERENCES coin_redemption_campaigns(id),user_id TEXT NOT NULL REFERENCES users(id),amount_tenths INTEGER NOT NULL,redeemed_at TEXT NOT NULL,PRIMARY KEY(campaign_id,user_id))',
'CREATE TABLE IF NOT EXISTS bonuses(user_id TEXT NOT NULL REFERENCES users(id),threshold INTEGER NOT NULL,PRIMARY KEY(user_id,threshold))',
'CREATE TABLE IF NOT EXISTS checkins(user_id TEXT NOT NULL REFERENCES users(id),day TEXT NOT NULL,PRIMARY KEY(user_id,day))',
'CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL REFERENCES users(id),card_id TEXT NOT NULL,rarity TEXT NOT NULL,created_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS card_fusions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,source_a TEXT NOT NULL,source_b TEXT NOT NULL,result_card_id TEXT NOT NULL,result_rarity TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,request_id))',
'CREATE TABLE IF NOT EXISTS announcements(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,body TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS admin_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS visual_settings(key TEXT PRIMARY KEY,enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),updated_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS activity_settings(id INTEGER PRIMARY KEY CHECK(id=1),starts_at TEXT,ends_at TEXT,updated_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS asset_layouts(name TEXT PRIMARY KEY,settings TEXT NOT NULL,updated_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS oc_profiles(id TEXT PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT \'\',sort_order INTEGER NOT NULL DEFAULT 0,hidden INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS card_profiles(card_id TEXT PRIMARY KEY,name TEXT NOT NULL,story TEXT NOT NULL DEFAULT \'\',oc_id TEXT,updated_at TEXT NOT NULL,rarity TEXT)'
];
for(const statement of schema)db.exec(statement);
if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='password_hash'))db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
db.exec("CREATE TABLE IF NOT EXISTS site_maintenance (id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)), message TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)");
function maintenanceState(){const row=db.prepare('SELECT enabled,message,updated_at FROM site_maintenance WHERE id=1').get();return {enabled:!!row?.enabled,message:row?.message||'岛主正在整理海风送来的冬日礼物，小岛暂时休港，请稍后再来赴约 ♡',updatedAt:row?.updated_at||null}}
function saveSiteMaintenance(b){if(typeof b.enabled!=='boolean'||typeof b.message!=='string'||b.message.length>300)throw error(400,'请输入有效的维护设置，公告最多300字');const t=now();db.prepare('INSERT INTO site_maintenance(id,enabled,message,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,message=excluded.message,updated_at=excluded.updated_at').run(b.enabled?1:0,b.message.trim(),t);auditAdmin('site.maintenance',{enabled:b.enabled});return maintenanceState()}
function maintenanceHtml(message){const escaped=message.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>不吱岛 · 暂时休港</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:system-ui,"Microsoft YaHei",sans-serif;color:#285b7a;background:radial-gradient(circle at 20% 20%,#fff8 0,transparent 38%),linear-gradient(145deg,#b8e9f5,#d8effd 55%,#e9e2ff)}main{width:min(100%,640px);padding:clamp(30px,7vw,70px);border:1px solid #fff;border-radius:34px;text-align:center;background:#ffffff80;box-shadow:0 20px 75px #3e81ab26;backdrop-filter:blur(12px)}h1{font-size:clamp(30px,6vw,49px);margin:18px 0}p{font-size:17px;line-height:2;white-space:pre-wrap;overflow-wrap:anywhere}.symbol{font-size:48px}small{color:#6084a0}</style></head><body><main><div class="symbol">🌊</div><h1>不吱岛 · 暂时休港</h1><p>'+escaped+'</p><small>海风会替我们守着这座小岛，稍后再见 ♡</small></main></body></html>'}

const TASKS=new Set(['letter','memory','quiz','creative','support','commission','wish','live','song','islander','party']);
const CARDS=[...Array.from({length:1},(_,i)=>({id:'UR-'+(i+1),rarity:'UR'})),...Array.from({length:2},(_,i)=>({id:'SSR-'+(i+1),rarity:'SSR'})),...Array.from({length:4},(_,i)=>({id:'SR-'+(i+1),rarity:'SR'})),...Array.from({length:4},(_,i)=>({id:'R-'+(i+1),rarity:'R'})),...Array.from({length:5},(_,i)=>({id:'N-'+(i+1),rarity:'N'})),
  ...Array.from({length:1},(_,i)=>({id:'UR-'+(i+2),rarity:'UR'})),
  ...Array.from({length:2},(_,i)=>({id:'SSR-'+(i+3),rarity:'SSR'})),
  ...Array.from({length:2},(_,i)=>({id:'SR-'+(i+5),rarity:'SR'})),
  ...Array.from({length:5},(_,i)=>({id:'R-'+(i+5),rarity:'R'})),
  ...Array.from({length:6},(_,i)=>({id:'N-'+(i+6),rarity:'N'})),
  ...Array.from({length:28},(_,i)=>{const id='LOCK-'+String(i+33).padStart(2,'0');return TODAY_CARDS.find(c=>c.id===id)||PLANNED_SIXTY_CARDS.find(c=>c.id===id)||{id,rarity:'N',unreleased:true}})];
const CARD_TITLES=['岛屿与永恒','许愿的瞬间','与你共赴星海','海风来信','今日晴朗','雪啾旧梦','岛上的花','贝壳耳语','停靠的心愿','漂流的旋律','一片新绿','浪花一朵','小岛邮戳','口袋星光','来客留名','晚安小啾'];
const OFFICIAL_OC=[['oc-official-caicai','菜菜','不吱岛的共同岛主，与吱吱一起守护小岛、欢迎每一位登岛的朋友。',-200],['oc-official-zhizhi','吱吱','不吱岛的共同岛主，与菜菜一起筹备庆典，收藏岛上每一份相遇与故事。',-199]];
for(const [id,name,description,sort] of OFFICIAL_OC)db.prepare('INSERT OR IGNORE INTO oc_profiles(id,name,description,sort_order,hidden,updated_at) VALUES(?,?,?,?,0,?)').run(id,name,description,sort,new Date().toISOString());
function listOc(publicOnly=false){const rows=db.prepare('SELECT id,name,description,sort_order AS sortOrder,hidden,updated_at AS updatedAt FROM oc_profiles '+(publicOnly?'WHERE hidden=0 ':'')+'ORDER BY sort_order ASC,id ASC').all();return rows.map(r=>({...r,hidden:!!r.hidden,image:r.id==='oc-official-caicai'?'/assets/characters/caicai.webp':r.id==='oc-official-zhizhi'?'/assets/characters/zhizhi.webp':'/assets/oc/'+r.id+'.webp',avatarUrl:typeof ocIdentity!=='undefined'&&ocIdentity?ocIdentity.avatarUrl(r.id):null,residentIdentity:typeof ocIdentity!=='undefined'&&ocIdentity?ocIdentity.publicIdentityForOc(r.id):null}))}
function saveOc(b){const id=b.id?String(b.id):'oc-'+rand(9);if(!/^oc-[A-Za-z0-9_-]{8,30}$/.test(id))throw error(400,'OC 编号无效');const name=String(b.name||'').trim(),description=String(b.description||'').trim(),sortOrder=Number(b.sortOrder??0);if(!name||name.length>60||description.length>2000||!Number.isSafeInteger(sortOrder)||Math.abs(sortOrder)>100000)throw error(400,'OC 资料格式不正确');const hidden=b.hidden===true?1:0;db.prepare('INSERT INTO oc_profiles(id,name,description,sort_order,hidden,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,description=excluded.description,sort_order=excluded.sort_order,hidden=excluded.hidden,updated_at=excluded.updated_at').run(id,name,description,sortOrder,hidden,now());auditAdmin('oc.save',{id,hidden});return {id}}
if(!db.prepare('PRAGMA table_info(card_profiles)').all().some(c=>c.name==='oc_id_2'))db.exec('ALTER TABLE card_profiles ADD COLUMN oc_id_2 TEXT');
if(!db.prepare('PRAGMA table_info(card_profiles)').all().some(c=>c.name==='rarity'))db.exec('ALTER TABLE card_profiles ADD COLUMN rarity TEXT');
function getCards(){const profiles=new Map(db.prepare('SELECT card_id,name,story,oc_id,oc_id_2,rarity FROM card_profiles').all().map(r=>[r.card_id,r]));return CARDS.map((c,i)=>({...c,rarity:profiles.get(c.id)?.rarity||c.rarity,unreleased:!!c.unreleased,previewId:'BZ-'+String(i+1).padStart(2,'0'),name:profiles.get(c.id)?.name||c.name||CARD_TITLES[i]||(c.unreleased?'未公开卡面':'星海回忆 '+String(i+1).padStart(2,'0')),story:profiles.has(c.id)?profiles.get(c.id).story:(c.story||null),characters:[profiles.get(c.id)?.oc_id,profiles.get(c.id)?.oc_id_2].filter(Boolean).map(id=>db.prepare('SELECT name FROM oc_profiles WHERE id=?').get(id)?.name).filter(Boolean).join('、')||null,ocId:profiles.get(c.id)?.oc_id||null,ocId2:profiles.get(c.id)?.oc_id_2||null,image:'/assets/cards/'+c.id+'.webp'}))}
function saveCard(b,guard=()=>{}){
 if(Object.keys(b).some(k=>!['cardId','name','story','ocId','ocId2','rarity'].includes(k)))throw error(400,'只能编辑卡片资料');
 const id=String(b.cardId||'');if(!CARDS.some(c=>c.id===id))throw error(400,'卡片编号无效');
 const name=String(b.name||'').trim(),story=String(b.story||'').trim(),ocId=b.ocId?String(b.ocId):null,ocId2=b.ocId2?String(b.ocId2):null;
 const rarity=Object.hasOwn(b,'rarity')?(typeof b.rarity==='string'?b.rarity.toUpperCase():b.rarity):undefined;
 if(!name||name.length>80||story.length>3000)throw error(400,'卡片资料格式不正确');
 if(Object.hasOwn(b,'rarity')&&!['UR','SSR','SR','R','N'].includes(rarity))throw error(400,'请选择有效的卡片稀有度');
 if(ocId&&!db.prepare('SELECT id FROM oc_profiles WHERE id=?').get(ocId))throw error(400,'关联人物不存在');
 if(ocId2&&!db.prepare('SELECT id FROM oc_profiles WHERE id=?').get(ocId2))throw error(400,'第二位关联人物不存在');
 if(ocId2&&!ocId)throw error(400,'请先设置第一位人物');if(ocId&&ocId===ocId2)throw error(400,'两个人物位置不能选择同一人物');
 return tx(()=>{
  guard();const cards=getCards(),savedRarity=rarity??cards.find(c=>c.id===id).rarity;
  if(rarity&&!cards.some(c=>!c.unreleased&&['SSR','SR'].includes(c.id===id?rarity:c.rarity)))throw error(400,'至少保留一张公开SR或SSR卡片供首抽使用');
  db.prepare('INSERT INTO card_profiles(card_id,name,story,oc_id,oc_id_2,updated_at,rarity) VALUES(?,?,?,?,?,?,?) ON CONFLICT(card_id) DO UPDATE SET name=excluded.name,story=excluded.story,oc_id=excluded.oc_id,oc_id_2=excluded.oc_id_2,updated_at=excluded.updated_at,rarity=excluded.rarity').run(id,name,story,ocId,ocId2,now(),savedRarity);
  auditAdmin('card.save',{id,ocId,rarity:savedRarity});return {id};
 })
}

const sha=s=>createHash('sha256').update(String(s)).digest('hex'),rand=n=>randomBytes(n).toString('base64url'),now=()=>new Date().toISOString(),day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
// The one-off campaign's plaintext is intentionally not stored in source; only its SHA-256 hash is persisted.
const COIN_CODE_CAMPAIGN_ID='island-coin-1314-40',COIN_CODE_HASH=process.env.NODE_ENV==='test'&&process.env.BUZHI_TEST_COIN_REDEMPTION_CODE?sha(String(process.env.BUZHI_TEST_COIN_REDEMPTION_CODE).trim().toUpperCase()):'1fafa63ba7335d42b6e695ff0b3cc6c41798ae37e94b0f486d0138f0a128b247';
db.prepare('INSERT OR IGNORE INTO coin_redemption_campaigns(id,code_hash,amount_tenths,max_uses,redeemed_count,active,created_at) VALUES(?,?,1314,40,0,1,?)').run(COIN_CODE_CAMPAIGN_ID,COIN_CODE_HASH,now());
const error=(status,message)=>Object.assign(new Error(message),{status});
const eq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)};
function tx(f){db.exec('BEGIN IMMEDIATE');try{const out=f();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}
function auth(req){const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];if(!token)throw error(401,'请先登录');const s=db.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND expires>?').get(sha(token),Date.now());if(!s)throw error(401,'登录已失效');return s.user_id}
const weatherContent=createWeatherContent({db,assetDir:ASSET_DIR,audit:auditAdmin});
const souvenirAssets=createSouvenirAssets({db,assetDir:ASSET_DIR,audit:auditAdmin});
const topicAssets=process.env.ENABLE_TOPIC_ASSETS==='1'?createTopicAssets({db,assetDir:ASSET_DIR,slots:JSON.parse(readFileSync(new URL('./topic-asset-slots.json',import.meta.url),'utf8').replace(/^\uFEFF/,'')),audit:auditAdmin}):null;
function admin(req){const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];if(!token||!eq(token,ADMIN))throw error(403,'无管理权限')}
function balance(id){return ledgerBalance(db,id)}
function earn(id,amount,reason){db.prepare('INSERT INTO ledger(user_id,amount,reason,created_at) VALUES(?,?,?,?)').run(id,coinTenths(amount)/10,reason,now())}
db.exec("CREATE TABLE IF NOT EXISTS admin_coin_grants (request_id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL)");

db.exec("CREATE TABLE IF NOT EXISTS island_mail (id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT NOT NULL UNIQUE,user_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,message TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('coins','item')),amount INTEGER NOT NULL DEFAULT 0,item_name TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,claimed_at TEXT)");
db.exec("CREATE INDEX IF NOT EXISTS idx_island_mail_user ON island_mail(user_id,id DESC)");
db.exec("CREATE TABLE IF NOT EXISTS island_items (mail_id INTEGER PRIMARY KEY REFERENCES island_mail(id),user_id TEXT NOT NULL REFERENCES users(id),item_name TEXT NOT NULL,acquired_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_island_items_user ON island_items(user_id,mail_id DESC)");
db.exec("CREATE TABLE IF NOT EXISTS island_mail_fusion_rewards(mail_id INTEGER PRIMARY KEY REFERENCES island_mail(id),amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 100))");
db.exec("CREATE TABLE IF NOT EXISTS island_mail_reward_notes(mail_id INTEGER PRIMARY KEY REFERENCES island_mail(id),reason TEXT NOT NULL)");
function projectMail(row){const note=db.prepare('SELECT reason FROM island_mail_reward_notes WHERE mail_id=?').get(row.id);row={...row,reason:note?.reason||''};const reward=db.prepare('SELECT amount FROM island_mail_fusion_rewards WHERE mail_id=?').get(row.id);return reward?{...row,kind:'fusion',amount:reward.amount,itemName:''}:row}
// Persistent guards also protect data if an older server is rolled back onto this DB.
db.exec("CREATE TRIGGER IF NOT EXISTS guard_fusion_mail_claim BEFORE UPDATE OF claimed_at ON island_mail WHEN OLD.claimed_at IS NULL AND NEW.claimed_at IS NOT NULL AND EXISTS(SELECT 1 FROM island_mail_fusion_rewards f WHERE f.mail_id=NEW.id) AND NOT EXISTS(SELECT 1 FROM fusion_quota_grants g WHERE g.request_id='mail:'||NEW.id AND g.user_id=NEW.user_id) BEGIN SELECT RAISE(ABORT,'融卡邮件须通过支持领取的版本签收'); END");
db.exec("CREATE TRIGGER IF NOT EXISTS guard_fusion_mail_item_backfill BEFORE INSERT ON island_items WHEN EXISTS(SELECT 1 FROM island_mail_fusion_rewards f WHERE f.mail_id=NEW.mail_id) BEGIN SELECT RAISE(IGNORE); END");
// Compatibility for item gifts claimed by the original inbox implementation.
db.exec("INSERT OR IGNORE INTO island_items(mail_id,user_id,item_name,acquired_at) SELECT id,user_id,item_name,claimed_at FROM island_mail WHERE kind='item' AND claimed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM island_mail_fusion_rewards f WHERE f.mail_id=island_mail.id)");
function mailCursor(value){if(value===null)return Number.MAX_SAFE_INTEGER;if(!/^[1-9][0-9]*$/.test(value)||!Number.isSafeInteger(Number(value)))throw error(400,'历史游标无效');return Number(value)}
function mailPage(rows,key='id'){return {items:rows.slice(0,100).map(row=>Object.hasOwn(row,'amount')?projectMail({...row,amount:coinTenths(row.amount)/10}):row),nextBefore:rows.length>100?rows[99][key]:null}}
function mailList(id,before){membership.requireVerified(id);return {...mailPage(db.prepare("SELECT id,title,message,kind,amount,item_name AS itemName,created_at AS createdAt,claimed_at AS claimedAt FROM island_mail WHERE user_id=? AND id<? ORDER BY id DESC LIMIT 101").all(id,before)),coins:balance(id),unclaimed:db.prepare("SELECT COUNT(*) AS n FROM island_mail WHERE user_id=? AND claimed_at IS NULL").get(id).n}}
function islandItems(id,before){membership.requireVerified(id);return mailPage(db.prepare("SELECT mail_id AS mailId,item_name AS itemName,acquired_at AS acquiredAt FROM island_items WHERE user_id=? AND mail_id<? ORDER BY mail_id DESC LIMIT 101").all(id,before),'mailId')}
function validateIslandMail(b){
 const userId=String(b.userId||'').trim(),title=String(b.title||'').trim(),message=String(b.message||'').trim(),kind=String(b.kind||''),itemName=String(b.itemName||'').trim(),requestId=String(b.requestId||'');
 const amount=typeof b.amount==='number'?coinTenths(b.amount)/10:b.amount,reason=typeof b.reason==='string'?b.reason.trim():'';
 if(kind==='fusion')throw error(410,'旧融卡玩法已关闭，不再寄送融卡次数；如需发放奖励请改用金币或永久扭蛋券');
 if(b.reason!==undefined&&(typeof b.reason!=='string'||reason.length<3||reason.length>150))throw error(400,'请填写3至150字的赠送原因');
 if(!/^BZI-[A-Za-z0-9_-]{8,100}$/.test(userId)||title.length<2||title.length>80||message.length>500||!['coins','item','fusion'].includes(kind)||!/^[0-9a-f-]{36}$/i.test(requestId)||kind==='coins'&&(!validCoinAmount(amount))||kind==='fusion'&&(!Number.isSafeInteger(b.amount)||b.amount<1||b.amount>100)||kind==='item'&&(!itemName||itemName.length>80))throw error(400,'请核对岛民编号、信件标题与奖励内容');
 return {userId,title,message,kind,itemName,requestId,amount,reason};
}
function sendIslandMail(b,withinTransaction=false){
 const {userId,title,message,kind,itemName,requestId,amount,reason}=validateIslandMail(b);
 const work=()=>{
  const stored=db.prepare('SELECT id,user_id AS userId,title,message,kind,amount,item_name AS itemName FROM island_mail WHERE request_id=?').get(requestId);const old=stored?projectMail(stored):null;
  if(old){if(old.reason!==reason||old.userId!==userId||old.title!==title||old.message!==message||old.kind!==kind||old.amount!==(['coins','fusion'].includes(kind)?amount:0)||old.itemName!==(kind==='item'?itemName:''))throw error(409,'请求编号已被使用');return {...old,alreadyProcessed:true}}
  const user=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);if(!user)throw error(404,'岛民不存在');
  const result=db.prepare('INSERT INTO island_mail(request_id,user_id,title,message,kind,amount,item_name,created_at) VALUES(?,?,?,?,?,?,?,?)').run(requestId,userId,title,message,kind==='fusion'?'item':kind,kind==='coins'?amount:0,kind==='item'?itemName:'',now());
  if(kind==='fusion')db.prepare('INSERT INTO island_mail_fusion_rewards(mail_id,amount) VALUES(?,?)').run(result.lastInsertRowid,amount);
  if(reason)db.prepare('INSERT INTO island_mail_reward_notes(mail_id,reason) VALUES(?,?)').run(result.lastInsertRowid,reason);
  auditAdmin('mail.send',{reason,id:Number(result.lastInsertRowid),userId,kind,amount:['coins','fusion'].includes(kind)?amount:0,itemName:kind==='item'?itemName:''});
  return {id:Number(result.lastInsertRowid),userId,nickname:user.nickname,alreadyProcessed:false}
 };return withinTransaction?work():tx(work);
}
const mailBatches=createMailBatches({db,tx,error,now,audit:auditAdmin,validate:validateIslandMail,send:b=>sendIslandMail(b,true)});
function claimIslandMail(userId,id){
 membership.requireVerified(userId);
 if(!Number.isSafeInteger(id)||id<1)throw error(400,'邮件编号无效');
 return tx(()=>{
  const stored=db.prepare('SELECT * FROM island_mail WHERE id=? AND user_id=?').get(id,userId);const row=stored?projectMail(stored):null;
  if(!row)throw error(404,'信件不存在');
  if(row.claimed_at)return {fusionDaily:fusionQuota.daily(userId),alreadyClaimed:true,coins:balance(userId),itemName:row.item_name,kind:row.kind,claimedAt:row.claimed_at};
  if(row.kind==='fusion')fusionQuota.claimMail({userId,mailId:id,amount:row.amount,reason:row.reason||'岛民信箱：'+row.title});
  const t=now(),changed=db.prepare('UPDATE island_mail SET claimed_at=? WHERE id=? AND user_id=? AND claimed_at IS NULL').run(t,id,userId);
  if(changed.changes!==1)throw error(409,'领取状态已改变');
  if(row.kind==='coins')earn(userId,row.amount,'岛民信箱：'+row.title);

  else if(row.kind==='item')db.prepare('INSERT INTO island_items(mail_id,user_id,item_name,acquired_at) VALUES(?,?,?,?)').run(id,userId,row.item_name,t);
  auditAdmin('mail.claim',{userId,mailId:id,kind:row.kind,amount:row.amount,reason:row.reason});
  return {fusionDaily:fusionQuota.daily(userId),claimed:true,coins:balance(userId),itemName:row.item_name,kind:row.kind,claimedAt:t}
 })
}
function adminIslandMail(before){return mailPage(db.prepare("SELECT m.id,m.user_id AS userId,u.nickname,m.title,m.message,m.kind,m.amount,m.item_name AS itemName,m.created_at AS createdAt,m.claimed_at AS claimedAt FROM island_mail m JOIN users u ON u.id=m.user_id WHERE m.id<? ORDER BY m.id DESC LIMIT 101").all(before))}

function findIslanders(q){const term=String(q||'').trim();if(term.length<2||term.length>64)throw error(400,'请输入至少2个字符的昵称或通行证ID');const rows=db.prepare("SELECT u.id,u.nickname,CASE WHEN EXISTS(SELECT 1 FROM memberships WHERE user_id=u.id AND status='verified') THEN 'verified' ELSE 'visitor' END AS status FROM users u WHERE u.id LIKE ? OR u.nickname LIKE ? ORDER BY u.created_at DESC LIMIT 30").all('%'+term+'%','%'+term+'%');return {items:rows.map(row=>({...row,coins:balance(row.id)}))}}
function resetIslanderKey(b){const id=String(b.userId||''),confirmed=b.confirmed===true,note=String(b.note||'').trim();if(!/^BZI-[A-Za-z0-9_-]{8,100}$/.test(id)||!confirmed||note.length<6||note.length>200)throw error(400,'请确认身份核验，并填写6至200字找回说明');return tx(()=>{const u=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(id);if(!u)throw error(404,'账户不存在');const recoveryKey=rand(32);db.prepare('UPDATE users SET secret_hash=? WHERE id=?').run(sha(recoveryKey),id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);auditAdmin('account.recovery.reset',{userId:id,reason:note});return {userId:id,nickname:u.nickname,recoveryKey,warning:'仅本次显示新恢复密钥，旧密钥及所有旧会话立即失效；原登录密码保持有效。请让本人在登录页选择“使用原恢复密钥”，不要将新密钥当作密码。请通过核验过的渠道交付本人。'}})}
function coinGrantHistory(){return db.prepare('SELECT g.user_id AS userId,u.nickname,g.amount,g.reason,g.created_at AS createdAt FROM admin_coin_grants g JOIN users u ON u.id=g.user_id ORDER BY g.created_at DESC LIMIT 100').all().map(row=>({...row,amount:coinTenths(row.amount)/10}))}
function session(id){const token=rand(36);db.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(sha(token),id,Date.now()+43200000);return token}
function completedTaskCount(id){return db.prepare("SELECT COUNT(DISTINCT CASE WHEN task_id='letter' OR task_id LIKE 'letter:%' THEN 'letter' WHEN task_id='quiz' OR task_id LIKE 'quiz:%' THEN 'quiz' ELSE task_id END) AS n FROM tasks WHERE user_id=? AND task_id<>'report'").get(id).n}

const FUSION_RARITIES={N:['N','SR','SSR','UR'],R:['N','R','SSR','UR'],SR:['N','R','SR','SSR','UR']};
function cardInventory(id){
 const owned=new Map();
 for(const item of db.prepare('SELECT card_id FROM draws WHERE user_id=?').all(id))owned.set(item.card_id,(owned.get(item.card_id)||0)+1);
 const history=db.prepare('SELECT source_a,source_b,result_card_id FROM card_fusions WHERE user_id=? ORDER BY id').all(id);
 for(const h of history){for(const key of [h.source_a,h.source_b])owned.set(key,(owned.get(key)||0)-1);owned.set(h.result_card_id,(owned.get(h.result_card_id)||0)+1)}
 return Object.fromEntries([...owned].filter(([,count])=>count>0));
}
function fuseCards(id,b){
 throw error(410,'旧融卡工坊已关闭，历史卡片与融合记录均已完整保留在回忆收藏室');
 const first=String(b?.first||''),second=String(b?.second||''),requestId=String(b?.requestId||'');
 if(!/^[a-f0-9-]{20,80}$/i.test(requestId))throw error(400,'融卡请求编号无效');
 return tx(()=>{
  const previous=db.prepare('SELECT source_a,source_b,result_card_id,result_rarity,created_at FROM card_fusions WHERE user_id=? AND request_id=?').get(id,requestId);
  if(previous){
   if(previous.source_a!==first||previous.source_b!==second)throw error(409,'同一融卡请求不能更换材料');
   return {card:{id:previous.result_card_id,rarity:previous.result_rarity},profile:state(id),alreadyCompleted:true};
  }
  featureAccess.requireActive('fusion');
  const quota=fusionQuota.daily(id);if(quota.remaining<=0)throw error(409,'今天的'+quota.limit+'次融卡机会已用完，明天00:00（北京时间）刷新');
  const cards=getCards().filter(c=>!c.unreleased),byId=new Map(cards.map(c=>[c.id,c]));
  const a=byId.get(first),z=byId.get(second);
  if(!a||!z||a.rarity!==z.rarity||!Object.hasOwn(FUSION_RARITIES,a.rarity))throw error(400,'请选择两张同等级的N、R或SR卡');
  const owned=cardInventory(id),required=first===second?2:1;
  if((owned[first]||0)<required||(owned[second]||0)<(first===second?required:1))throw error(409,'材料卡数量不足，请刷新收藏后重试');
  const options=cards.filter(c=>FUSION_RARITIES[a.rarity].includes(c.rarity));
  if(!options.length)throw error(409,'当前没有符合融卡规则的公开卡片');
  const card=options[randomInt(options.length)],createdAt=now();
  db.prepare('INSERT INTO card_fusions(user_id,request_id,source_a,source_b,result_card_id,result_rarity,created_at) VALUES(?,?,?,?,?,?,?)').run(id,requestId,first,second,card.id,card.rarity,createdAt);
  return {card:{id:card.id,rarity:card.rarity},profile:state(id),alreadyCompleted:false};
 });
}
function state(id){const u=db.prepare('SELECT id,nickname,created_at FROM users WHERE id=?').get(id);return {...u,longTermOperations,quiz:quiz.status(id),status:membership.get(id).status==='verified'?'islander':'visitor',membership:membership.get(id),taskProgress:{completed:completedTaskCount(id)},coins:balance(id),ledger:db.prepare('SELECT amount,reason,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100').all(id).map(row=>({...row,amount:coinTenths(row.amount)/10})),tasks:db.prepare('SELECT task_id FROM tasks WHERE user_id=?').all(id).map(x=>x.task_id).filter(x=>(!x.startsWith('letter:')||x==='letter:'+day())&&(!x.startsWith('quiz:')||x==='quiz:'+day())),bonuses:db.prepare('SELECT threshold FROM bonuses WHERE user_id=?').all(id).map(x=>x.threshold),checkins:db.prepare('SELECT day FROM checkins WHERE user_id=? ORDER BY day DESC').all(id).map(x=>x.day),draws:db.prepare('SELECT card_id,rarity,created_at FROM draws WHERE user_id=? ORDER BY id DESC').all(id),inventory:cardInventory(id),cosmetics:winterCosmetics?winterCosmetics.equippedSummary(id):null,identity:ocIdentity.identitySummary(id),fusionDaily:fusionQuota.daily(id),fusions:db.prepare('SELECT source_a AS first,source_b AS second,result_card_id AS result, result_rarity AS rarity,created_at AS at FROM card_fusions WHERE user_id=? ORDER BY id DESC LIMIT 50').all(id)}}
function getActivity(){const row=db.prepare('SELECT starts_at,ends_at FROM activity_settings WHERE id=1').get();const settings={startsAt:row?.starts_at??null,endsAt:row?.ends_at??null};const at=Date.now();return {...settings,timezone:'Asia/Shanghai',phase:activityPhase(settings,at),serverTime:new Date(at).toISOString()}}
function requireActiveActivity(){const phase=getActivity().phase;if(phase!=='active')throw error(403,phase==='upcoming'?'活动尚未开始，暂不能登记、兑奖、签到或抽卡':'活动已结束，已有账户和收藏仍可查看')}
function saveActivity(payload,guard=()=>{}){let settings;try{settings=validateActivity(payload)}catch(e){throw error(400,e.message)}return tx(()=>{guard();db.prepare('INSERT INTO activity_settings(id,starts_at,ends_at,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET starts_at=excluded.starts_at,ends_at=excluded.ends_at,updated_at=excluded.updated_at').run(settings.startsAt,settings.endsAt,now());auditAdmin('activity.update',settings);return getActivity()})}
const featureAccess=createFeatureAccess(db,{getActivity,tx,audit:auditAdmin,error});
const adminV2Config=createAdminV2Config({cards:getCards,characters:listOc,activity:getActivity,feature:featureAccess.read,saveCard,saveActivity,saveFeature:featureAccess.save,error});
function passwordHash(value){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(value,salt,64).toString('hex')}
function passwordValid(value,stored){if(!stored||typeof value!=='string')return false;const [salt,hash]=stored.split(':');if(!salt||!hash||!/^[a-f0-9]{128}$/.test(hash))return false;return timingSafeEqual(scryptSync(value,salt,64),Buffer.from(hash,'hex'))}
function checkPassword(value){if(typeof value!=='string'||value.length<10||value.length>128)throw error(400,'密码需为10至128个字符')}
function updatePassword(id,b){checkPassword(b.password);const user=db.prepare('SELECT password_hash FROM users WHERE id=?').get(id);if(user.password_hash&&!passwordValid(b.currentPassword,user.password_hash))throw error(403,'原密码错误');db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(passwordHash(b.password),id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);return {ok:true,message:'密码已设置，请使用新密码重新登录'}}
const registerDedup=new Map();
function register(b){const nickname=String(b.nickname||'').trim();checkPassword(b.password);if(!nickname||[...nickname].length>20)throw error(400,'昵称须为 1-20 字');const reqId=b.requestId===undefined||b.requestId===null||b.requestId===''?null:String(b.requestId).trim();if(reqId!==null&&!/^[-a-zA-Z0-9_]{8,80}$/.test(reqId))throw error(400,'请检查请求编号');const fp=reqId?sha(nickname+'\n'+String(b.password||'')):null;if(reqId){const nowMs=Date.now();for(const [k,v] of registerDedup)if(nowMs-v.at>300000)registerDedup.delete(k);const hit=registerDedup.get(reqId);if(hit){if(hit.fp!==fp)throw error(409,'请求编号已被用于不同登记内容，请刷新重试');return {...hit.res,already:true}}}const created=tx(()=>{const id='BZI-'+rand(12),recoveryKey=rand(32);db.prepare('INSERT INTO users(id,nickname,secret_hash,created_at,password_hash) VALUES(?,?,?,?,?)').run(id,nickname,sha(recoveryKey),now(),passwordHash(b.password));db.prepare('INSERT INTO tasks VALUES(?,?,?)').run(id,'report',now());earn(id,50,'首次登岛通行证奖励');return {id,recoveryKey,token:session(id),profile:state(id)}});if(reqId){if(registerDedup.size>=500)registerDedup.delete(registerDedup.keys().next().value);registerDedup.set(reqId,{fp,at:Date.now(),res:created})}return created}
function login(b){
 const {method}=b;
 if(method!==undefined&&!['password','recovery'].includes(method))throw error(400,'登录方式无效');
 const id=typeof b.id==='string'?b.id.trim():'',key=typeof b.recoveryKey==='string'?b.recoveryKey.trim():'',password=typeof b.password==='string'?b.password:'';
 const invalid='编号、密码或原恢复密钥不正确';
 if(!/^BZI-[A-Za-z0-9_-]{8,100}$/.test(id)||password.length>128||key.length>128)throw error(401,invalid);
 const user=db.prepare('SELECT secret_hash,password_hash FROM users WHERE id=?').get(id);
 if(!user)throw error(401,invalid);
 const passwordOK=method!=='recovery'&&passwordValid(password,user.password_hash);
 const recoveryOK=method!=='password'&&key&&eq(sha(key),user.secret_hash);
 if(!passwordOK&&!recoveryOK)throw error(401,invalid);
 return {token:session(id),profile:state(id),needsPassword:!user.password_hash,loginMethod:passwordOK?'password':'recovery'}
}
db.exec("CREATE TABLE IF NOT EXISTS task_writings (user_id TEXT NOT NULL REFERENCES users(id),task_key TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,task_key))");
function submitWriting(id,b){if(longTermOperations)throw error(410,'生日文字任务已归档，请使用海风委托簿');membership.requireVerified(id);featureAccess.requireActive('office');const task=String(b.taskId||'');if(task!=='letter'&&task!=='memory')throw error(400,'任务类型不支持直接填写');const body=String(b.content||'').trim(),length=Array.from(body.replace(/\s/g,'')).length;if(length<15||length>2000)throw error(400,'请填写至少15个字，最多2000字');return tx(()=>{featureAccess.requireActive('office');const key=task==='letter'?'letter:'+day():task;if(db.prepare('SELECT 1 FROM tasks WHERE user_id=? AND task_id=?').get(id,key))throw error(409,task==='letter'?'今日生日来信已领取金币，明天再来吧':'岛屿回忆已经领取过金币');const stamp=now();db.prepare('INSERT INTO task_writings(user_id,task_key,body,created_at) VALUES(?,?,?,?)').run(id,key,body,stamp);db.prepare('INSERT INTO tasks VALUES(?,?,?)').run(id,key,stamp);earn(id,25,'文字任务 '+task);const n=completedTaskCount(id);for(const threshold of [3,6,9])if(n>=threshold&&!db.prepare('SELECT 1 FROM bonuses WHERE user_id=? AND threshold=?').get(id,threshold)){db.prepare('INSERT INTO bonuses VALUES(?,?)').run(id,threshold);earn(id,25,'阶段奖励 '+threshold)}return state(id)})}
function redeem(id,b){if(longTermOperations)throw error(410,'旧生日任务已归档，请使用海风委托簿');membership.requireVerified(id);featureAccess.requireActive('office');const task=String(b.taskId||''),code=String(b.code||'').trim();if(!TASKS.has(task))throw error(400,'任务不存在');if(task==='quiz')throw error(400,'默契小测已改为直接答题领取金币');if(task==='letter'||task==='memory')throw error(400,'此任务已改为直接填写文字领取金币');return tx(()=>{featureAccess.requireActive('office');const row=db.prepare('SELECT task_id,redeemed_by FROM codes WHERE hash=?').get(sha(code));if(!row||row.task_id!==task||row.redeemed_by)throw error(400,'完成代码无效或已兑换');const taskKey=task==='letter'?'letter:'+day():task;if(db.prepare('SELECT 1 FROM tasks WHERE user_id=? AND task_id=?').get(id,taskKey))throw error(409,task==='letter'?'今日生日来信奖励已领取，明天北京时间00:00后可再次领取':'该任务已完成');db.prepare('UPDATE codes SET redeemed_by=?,redeemed_at=? WHERE hash=?').run(id,now(),sha(code));db.prepare('INSERT INTO tasks VALUES(?,?,?)').run(id,taskKey,now());earn(id,25,'任务 '+taskKey);const n=completedTaskCount(id);for(const threshold of [3,6,9])if(n>=threshold&&!db.prepare('SELECT 1 FROM bonuses WHERE user_id=? AND threshold=?').get(id,threshold)){db.prepare('INSERT INTO bonuses VALUES(?,?)').run(id,threshold);earn(id,25,'阶段奖励 '+threshold)}return state(id)})}
function redeemCoinCode(id,b){membership.requireVerified(id);featureAccess.requireActive('office');const code=String(b.code||'').trim().toUpperCase();if(!code||code.length>80)throw error(400,'请输入有效的金币兑换码');return tx(()=>{featureAccess.requireActive('office');const campaign=db.prepare('SELECT id,amount_tenths AS amountTenths,max_uses AS maxUses,redeemed_count AS redeemedCount,active FROM coin_redemption_campaigns WHERE code_hash=?').get(sha(code));if(!campaign||!campaign.active)throw error(400,'金币兑换码无效或已失效');if(db.prepare('SELECT 1 FROM coin_redemption_claims WHERE campaign_id=? AND user_id=?').get(campaign.id,id))throw error(409,'每位岛民只能兑换该兑换码一次');if(campaign.redeemedCount>=campaign.maxUses)throw error(409,'该兑换码的40次兑换额度已用完');const amount=campaign.amountTenths/10;db.prepare('INSERT INTO coin_redemption_claims(campaign_id,user_id,amount_tenths,redeemed_at) VALUES(?,?,?,?)').run(campaign.id,id,campaign.amountTenths,now());const updated=db.prepare('UPDATE coin_redemption_campaigns SET redeemed_count=redeemed_count+1 WHERE id=? AND active=1 AND redeemed_count<max_uses').run(campaign.id);if(!updated.changes)throw error(409,'该兑换码的40次兑换额度已用完');earn(id,amount,'金币兑换码奖励 '+campaign.id);auditAdmin('coin-code.redeem',{campaignId:campaign.id,userId:id,amount,remainingUses:campaign.maxUses-campaign.redeemedCount-1});return {amount,remainingUses:campaign.maxUses-campaign.redeemedCount-1,profile:state(id)}})}
function checkin(id){if(winterFestival?.status().active){siteModules.requireOpen('winter_checkin');winterFestival.stamp(id);return state(id)}membership.requireVerified(id);requireActiveActivity();return tx(()=>{const today=day();if(db.prepare('SELECT 1 FROM checkins WHERE user_id=? AND day=?').get(id,today))throw error(409,'今日已签到');db.prepare('INSERT INTO checkins VALUES(?,?)').run(id,today);earn(id,10,'签到 '+today);return state(id)})}
function draw(id){membership.requireVerified(id);featureAccess.requireActive('pool');return tx(()=>{featureAccess.requireActive('pool');if(balance(id)<50)throw error(409,'金币不足');const first=db.prepare('SELECT COUNT(*) AS n FROM draws WHERE user_id=?').get(id).n===0;const visible=getCards().filter(c=>!c.unreleased).map(({id,rarity})=>({id,rarity})),pool=first?visible.filter(c=>c.rarity==='SSR'||c.rarity==='SR'):visible;if(!pool.length)throw error(409,'卡池暂未准备好，请稍后再试');const card=pool[randomInt(pool.length)];earn(id,-50,'抽卡 '+card.id);db.prepare('INSERT INTO draws(user_id,card_id,rarity,created_at) VALUES(?,?,?,?)').run(id,card.id,card.rarity,now());return {card,profile:state(id)}})}
const coinCodeAdmin=createCoinCodeAdmin({db,tx,sha,rand,now,error,audit:auditAdmin});
function codes(b){if(longTermOperations)throw error(410,'旧生日任务完成码已归档');if(b.kind==='coins'||b.taskId==='commission')throw error(410,'人工金币赠送已统一改为信箱领取；已发出的兑换码仍按原规则有效');if(b.kind&&b.kind!=='task')throw error(400,'兑换码类型无效');const task=String(b.taskId||''),count=Number(b.count||1);if(task==='quiz')throw error(400,'默契小测已改为直接答题，无需生成完成代码');if(!TASKS.has(task)||!Number.isInteger(count)||count<1||count>100)throw error(400,'任务或数量无效');return tx(()=>{const out=[];for(let i=0;i<count;i++){const c='ISL-'+rand(18);db.prepare('INSERT INTO codes(hash,task_id) VALUES(?,?)').run(sha(c),task);out.push(c)}return {taskId:task,codes:out}})}
const VISUAL_KEYS={collectionGrid:false,collectionFan:true,collectionRing:false,ocSlider:true,ocStagger:false,ocDepth:false,effectWater:true,effectStars:true,effectIsland:true,effectProgress:true,effectGuide:true,effectDraw:true,effectCheckin:true};
function getVisualSettings(){const rows=db.prepare('SELECT key,enabled FROM visual_settings').all();const result={...VISUAL_KEYS};for(const row of rows)if(Object.hasOwn(result,row.key))result[row.key]=!!row.enabled;return result}
function saveVisualSettings(payload){if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).length!==Object.keys(VISUAL_KEYS).length||Object.keys(payload).some(key=>!Object.hasOwn(VISUAL_KEYS,key)||typeof payload[key]!=='boolean'))throw error(400,'视效配置格式无效');if(!['collectionGrid','collectionFan','collectionRing'].some(k=>payload[k])||!['ocSlider','ocStagger','ocDepth'].some(k=>payload[k]))throw error(400,'每个画廊必须至少保留一种展示方式');return tx(()=>{const stmt=db.prepare('INSERT INTO visual_settings(key,enabled,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at');for(const [k,v] of Object.entries(payload))stmt.run(k,v?1:0,now());auditAdmin('visual.update',{settings:payload});return getVisualSettings()})}
function auditAdmin(action,details){db.prepare('INSERT INTO admin_audit(action,details,created_at) VALUES(?,?,?)').run(action,JSON.stringify(details),now())}
const longTermOperations=process.env.LONG_TERM_OPERATIONS==='1';
const fusionQuota=createFusionQuota({db,tx,now,error,audit:auditAdmin});
const operations=createOperations(db,DB_PATH,auditAdmin);
const membership=createMembership(db,auditAdmin,tx);
const residentCenter=createResidentCenter(db,membership);
function awardTaskStages(id){const n=completedTaskCount(id);for(const threshold of [3,6,9])if(n>=threshold&&!db.prepare('SELECT 1 FROM bonuses WHERE user_id=? AND threshold=?').get(id,threshold)){db.prepare('INSERT INTO bonuses VALUES(?,?)').run(id,threshold);earn(id,25,'阶段奖励 '+threshold)}}
const siteModules=createSiteModules({db,tx,now,audit:auditAdmin});
const winterTickets=process.env.ENABLE_WINTER_COMMERCE==='1'?createTickets({db,now,tx,audit:auditAdmin}):null;
const winterCommerce=process.env.ENABLE_WINTER_COMMERCE==='1'?createCommerce({db,tx,now,verify:id=>membership.requireVerified(id),balanceTenths:id=>coinTenths(balance(id)),debit:(id,tenths,reason)=>earn(id,-tenths/10,reason),audit:auditAdmin,assetExists:url=>existsSync(resolve(ASSET_DIR,'souvenirs',url.split('/').pop()))}):null;
// 福祸相依（直播）只引用物品主档做发放入库，不跟随商店上架/停售或常规扭蛋发布状态；
// 新场次会在发布时保存发放快照，已存在的历史场次保持原样并按主档兼容兜底。
const liveKinds=new Set(['jiubi','avatar_frame','title','decoration','medal']);
const liveProduct=id=>{const p=winterCommerce?.itemSnapshot(id);return p&&liveKinds.has(p.kind)?p:null};
const liveGacha=winterCommerce?createLiveGacha({db,tx,now,verify:id=>membership.requireVerified(id),audit:auditAdmin,grant:{
 validate:id=>!!liveProduct(id),
 snapshot:id=>{const p=liveProduct(id);return p?{kind:p.kind,grantAmount:Number(p.grantAmount||1),name:p.name}:null},
 deliver(uid,productId,drawId,snapshot){
  const product=liveProduct(productId);
  if(!product)throw error(409,'正式奖励已停用');
  const kind=snapshot?.kind||product.kind;
  const quantity=kind==='jiubi'?Number(snapshot?.grantAmount??product.grantAmount??1):1;
  const time=now();
  db.prepare('INSERT INTO winter_inventory VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=quantity+?').run(uid,productId,quantity,time,quantity);
  db.prepare('INSERT INTO winter_movements(user_id,product_id,delta,source,created_at) VALUES(?,?,?,?,?)').run(uid,productId,quantity,'live-gacha:'+drawId,time);
 },
 currency(uid,currency,amount,drawId){
  if(currency==='coins')earn(uid,amount,'福祸相依扭蛋机金币奖励:'+drawId);
 }
}}):null;
const winterFestival=winterCommerce?createFestival({db,tx,now,verify:id=>membership.requireVerified(id),tickets:winterTickets,commerce:winterCommerce,earn,audit:auditAdmin}):null;
function winterCatalogAudit(){
 const rel=winterCommerce.catalogInventoryRelations();
 const poolIds=new Set((winterFestival?.config?.().pool||[]).map(p=>p.id));
 const offerByProduct=new Map(rel.offers.map(o=>[o.productId,o]));
 const products=rel.products.map(p=>{
  const master=p.published||p.draft;
  const channels=master.channels||[];
  const inGachaPool=poolIds.has(p.id);
  const shopOffer=offerByProduct.get(p.id)||null;
  const reasons=[];
  if(channels.includes('shop')&&channels.includes('gacha'))reasons.push('同时标记商店与扭蛋渠道，需确认归属');
  if(!channels.length)reasons.push('没有任何渠道标记');
  if(p.published&&channels.includes('gacha')&&!inGachaPool)reasons.push('已发布为扭蛋奖品但不在当前常规扭蛋奖池');
  if(p.published&&channels.includes('shop')&&!shopOffer)reasons.push('标记商店渠道但没有商店上架记录');
  if(master.disabled&&inGachaPool)reasons.push('主档已停用但仍在常规扭蛋奖池');
  if(!p.published&&!shopOffer)reasons.push('草稿主档未加入任何目录');
  if(shopOffer?.published&&shopOffer.published.item&&!shopOffer.published.item.categoryId)reasons.push('商店商品尚未选择周边类型');
  return {id:p.id,name:master.name,kind:master.kind,rarity:master.rarity,channels,disabled:!!master.disabled,published:!!p.published,inGachaPool,shopOfferId:shopOffer?.id||null,shopPublished:!!shopOffer?.published,reasons};
 });
 return {generatedAt:now(),products,pending:products.filter(x=>x.reasons.length),summary:{products:products.length,gachaPoolItems:poolIds.size,shopListings:rel.offers.length,pending:products.filter(x=>x.reasons.length).length}};
}
const residentTitles=createResidentTitles({db,tx,now,error,audit:auditAdmin,verify:id=>membership.requireVerified(id)});
let winterCosmetics=null;
const ocIdentity=createOcIdentity({db,tx,now,assetDir:ASSET_DIR,audit:auditAdmin,getCosmetics:()=>winterCosmetics,getTitles:()=>residentTitles});
winterCosmetics=winterCommerce?createCosmetics({db,tx,now,verify:id=>membership.requireVerified(id),audit:auditAdmin,getBoundOc:uid=>ocIdentity.getBoundOc(uid),getTitles:()=>residentTitles,getIdentity:uid=>ocIdentity.identitySummary(uid)}):null;
const officeOpenGuard=()=>{siteModules.requireOpen('office');if(featureAccess.read('office').source==='independent')featureAccess.requireActive('office')};
const quiz=createQuiz(db,{membership,requireActiveActivity:officeOpenGuard,tx,earn,state,awardTaskStages,longTerm:true});
const commissions=createCommissions({db,tx,now,error,audit:auditAdmin,earn,grantTickets:winterTickets?(uid,opt)=>winterTickets.change(uid,opt):null,getBalances:uid=>({coins:balance(uid),tickets:winterTickets?winterTickets.balance(uid):0}),verify:id=>membership.requireVerified(id),requireOpen:officeOpenGuard});
const requireTitles=()=>residentTitles;
const requireCommissions=()=>commissions;
const accountRecovery=createAccountRecovery(db,auditAdmin,tx);
const messageBoard=createMessageBoard(db,auditAdmin,tx,{resolveIdentity:uid=>ocIdentity.publicIdentity(uid)});
const maintenance=createMaintenance(db,operations,auditAdmin,tx);
function withWinter(html){
 if(!winterFestival)return html;
 const files='<link rel="stylesheet" href="/winter-theme.css?v=pearl1"><script defer src="/winter-theme.js?v=pearl1"></script>';
 return html.includes('</head>')?html.replace('</head>',files+'</head>'):html.replace('</title>','</title>'+files)
}
function adminAudit(){return db.prepare('SELECT id,action,details,created_at FROM admin_audit ORDER BY id DESC LIMIT 100').all().map(row=>({...row,details:JSON.parse(row.details)}))}
function codeStats(){return db.prepare('SELECT task_id,COUNT(*) total,SUM(CASE WHEN redeemed_by IS NULL THEN 1 ELSE 0 END) unused,SUM(CASE WHEN redeemed_by IS NOT NULL THEN 1 ELSE 0 END) redeemed FROM codes GROUP BY task_id ORDER BY task_id').all()}
function userDetail(id){if(!/^BZI-[A-Za-z0-9_-]{8,100}$/.test(id))throw error(400,'参与者编号无效');const user=db.prepare('SELECT id,nickname,created_at FROM users WHERE id=?').get(id);if(!user)throw error(404,'岛民不存在');return {user,ledger:db.prepare('SELECT amount,reason,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 200').all(id).map(row=>({...row,amount:coinTenths(row.amount)/10})),tasks:db.prepare('SELECT task_id,redeemed_at FROM tasks WHERE user_id=? ORDER BY redeemed_at DESC').all(id),checkins:db.prepare('SELECT day FROM checkins WHERE user_id=? ORDER BY day DESC LIMIT 90').all(id),draws:db.prepare('SELECT card_id,rarity,created_at FROM draws WHERE user_id=? ORDER BY id DESC LIMIT 100').all(id)}}
function overview(){return {users:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,redeemed:db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE task_id<>'report'").get().n,draws:db.prepare('SELECT COUNT(*) AS n FROM draws').get().n,codesUnused:db.prepare('SELECT COUNT(*) AS n FROM codes WHERE redeemed_by IS NULL').get().n,announcementsPublished:db.prepare('SELECT COUNT(*) AS n FROM announcements WHERE published=1').get().n}}
function listUsers(){return db.prepare("SELECT u.id,u.nickname,u.created_at,CASE WHEN EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.status='verified') THEN 'islander' ELSE 'visitor' END AS status,(SELECT COUNT(*) FROM tasks t WHERE t.user_id=u.id) tasks,(SELECT COUNT(*) FROM draws d WHERE d.user_id=u.id) draws FROM users u ORDER BY u.created_at DESC LIMIT 100").all().map(row=>({...row,coins:balance(row.id)}))}
// Existing accounts have no verified-islander field: never delete all 'visitor' profiles.
function cleanupCandidates(){
 const cutoff=new Date(Date.now()-24*3600000).toISOString();
 return db.prepare(`SELECT u.id,u.nickname,u.created_at FROM users u
 WHERE u.created_at < ?
 AND (u.nickname LIKE '远程测试%' OR u.nickname LIKE '新版页面测试%' OR u.nickname LIKE '自动化测试%' OR u.nickname LIKE '测试岛民%')
 AND NOT EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM quiz_attempts q WHERE q.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM island_mail m WHERE m.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM island_items i WHERE i.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM card_fusions f WHERE f.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM fusion_quota_grants g WHERE g.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM checkins c WHERE c.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM draws d WHERE d.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM bonuses b WHERE b.user_id=u.id)
 AND NOT EXISTS(SELECT 1 FROM codes c WHERE c.redeemed_by=u.id)
 AND NOT EXISTS(SELECT 1 FROM tasks t WHERE t.user_id=u.id AND t.task_id<>'report')
 AND NOT EXISTS(SELECT 1 FROM ledger l WHERE l.user_id=u.id AND (l.amount<>50 OR l.reason<>'首次登岛通行证奖励'))`+['winter_wishes','winter_stamps','winter_rolls','winter_free_rolls','winter_inventory','winter_orders','winter_movements','winter_ticket_ledger'].filter(t=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)).map(t=>` AND NOT EXISTS(SELECT 1 FROM ${t} w WHERE w.user_id=u.id)`).join('')+`
${liveGacha?" AND NOT EXISTS(SELECT 1 FROM live_gacha_operators x WHERE x.id=u.id) AND NOT EXISTS(SELECT 1 FROM live_gacha_draws x WHERE x.recipient=u.id OR x.operator=u.id)":''}
 ORDER BY u.created_at LIMIT 500`).all(cutoff)
}
function cleanupPreview(){
 const rows=cleanupCandidates();
 return {count:rows.length,ids:rows.map(r=>r.id),sample:rows.slice(0,20).map(r=>({nickname:r.nickname,created_at:r.created_at})),scope:'仅清理24小时前创建、符合测试昵称、没有任何正式参与行为的账户'};
}
function cleanupTestAccounts(b){
 const preview=cleanupPreview();
 if(b.confirm!=='确认清理测试账户'||!Array.isArray(b.ids)||JSON.stringify(b.ids)!==JSON.stringify(preview.ids))throw error(409,'候选账户发生变化，请重新预览确认');
 if(!preview.count)return {deleted:0};
 const folder=resolve(dirname(DB_PATH),'backups');mkdirSync(folder,{recursive:true});
 const file=resolve(folder,'before-test-cleanup-'+Date.now()+'-'+randomBytes(5).toString('hex')+'.sqlite');
 db.exec("VACUUM INTO '"+file.replaceAll("'","''")+"'");
 return tx(()=>{const delSessions=db.prepare('DELETE FROM sessions WHERE user_id=?'),delLedger=db.prepare('DELETE FROM ledger WHERE user_id=?'),delTasks=db.prepare('DELETE FROM tasks WHERE user_id=?'),delUsers=db.prepare('DELETE FROM users WHERE id=?');
 for(const id of preview.ids){delSessions.run(id);delLedger.run(id);delTasks.run(id);delUsers.run(id)}
 auditAdmin('users.test_cleanup',{deleted:preview.count,backup:file.split('/').pop()});
 return {deleted:preview.count,backupCreated:true}
 });
}
function announcements(adminView=false){return db.prepare('SELECT id,title,body,published,created_at,updated_at FROM announcements '+(adminView?'':'WHERE published=1 ')+'ORDER BY id DESC LIMIT 100').all()}
function saveAnnouncement(b){const title=String(b.title||'').trim(),body=String(b.body||'').trim(),published=b.published===true?1:0,id=b.id==null?null:Number(b.id);if(!title||title.length>80||!body||body.length>1500)throw error(400,'公告标题须为 1–80 字，正文须为 1–1500 字');if(id!==null&&(!Number.isSafeInteger(id)||id<1))throw error(400,'公告编号无效');return tx(()=>{const t=now();if(id===null)db.prepare('INSERT INTO announcements(title,body,published,created_at,updated_at) VALUES(?,?,?,?,?)').run(title,body,published,t,t);else{const result=db.prepare('UPDATE announcements SET title=?,body=?,published=?,updated_at=? WHERE id=?').run(title,body,published,t,id);if(!result.changes)throw error(404,'公告不存在')}return announcements(true)})}
function deleteAnnouncement(b){const id=Number(b.id);if(!Number.isSafeInteger(id)||id<1)throw error(400,'公告编号无效');const result=db.prepare('DELETE FROM announcements WHERE id=?').run(id);if(!result.changes)throw error(404,'公告不存在');return {deleted:id}}
const ASSET_NAMES=new Set(['characters/zhizhi.webp','characters/caicai.webp','decor/home-background.webp','decor/home-poster.webp','decor/island-map.webp','decor/office-background.webp','decor/checkin-background.webp','decor/checkin-memorial.webp','decor/post-office-background.webp','decor/collection-background.webp','decor/mailbox-background.webp',...CARDS.map(card=>'cards/'+card.id+'.webp')]);
for(const name of Object.keys(WINTER_ASSET_HELP))ASSET_NAMES.add(name);
function allAssetNames(){return [...ASSET_NAMES,...listOc().map(p=>'oc/'+p.id+'.webp')]}
function assetPath(name){if(!ASSET_NAMES.has(name)&&!(/^oc\/oc-[A-Za-z0-9_-]{8,30}\.webp$/.test(name)&&db.prepare('SELECT id FROM oc_profiles WHERE id=?').get(name.slice(3,-5))))throw error(400,'素材位置无效');return resolve(ASSET_DIR,name)}
function assetReadPath(name){const uploaded=assetPath(name);if(existsSync(uploaded))return uploaded;const bundled=resolve(fileURLToPath(new URL('..',import.meta.url)),'assets',name);return existsSync(bundled)?bundled:null}
function versionFolder(name){return resolve(ASSET_DIR,'history',name)}
function assetVersions(name){assetPath(name);const folder=versionFolder(name);if(!existsSync(folder))return [];return readdirSync(folder).filter(f=>/^[0-9TZ.-]+-[a-f0-9]{12}\.webp$/.test(f)).sort().reverse().slice(0,20).map(f=>({version:f,size:statSync(resolve(folder,f)).size}))}
const ASSET_LAYOUT_DEFAULT={scale:100,x:50,y:50,opacity:100,fit:'contain',layer:0};
function getAssetLayouts(){const out={};for(const row of db.prepare('SELECT name,settings FROM asset_layouts').all()){if(allAssetNames().includes(row.name)){try{out[row.name]=JSON.parse(row.settings)}catch{}}}return out}
function saveAssetLayout(b){const name=String(b.name||'');assetPath(name);const settings=b.settings;if(!settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).length!==6)throw error(400,'布局参数不完整');const fields=['scale','x','y','opacity','fit','layer'];if(fields.some(k=>!Object.hasOwn(settings,k)))throw error(400,'布局参数不完整');for(const [k,min,max] of [['scale',30,250],['x',0,100],['y',0,100],['opacity',0,100],['layer',-5,5]])if(typeof settings[k]!=='number'||!Number.isFinite(settings[k])||settings[k]<min||settings[k]>max)throw error(400,'布局数值超出范围');if(!['contain','cover'].includes(settings.fit))throw error(400,'裁切方式不受支持');db.prepare('INSERT INTO asset_layouts(name,settings,updated_at) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET settings=excluded.settings,updated_at=excluded.updated_at').run(name,JSON.stringify(settings),now());auditAdmin('asset.layout',{name,settings});return {name,settings}}
function assetStatus(){return allAssetNames().map(name=>({name,help:WINTER_ASSET_HELP[name]??assetHelp(name),uploaded:!!assetReadPath(name),url:'/assets/'+name,versions:assetVersions(name).length}))}
function backupAsset(name){const filepath=assetPath(name);if(!existsSync(filepath))return null;const folder=versionFolder(name);mkdirSync(folder,{recursive:true});const version=now().replace(/[:]/g,'-')+'-'+randomBytes(6).toString('hex')+'.webp';copyFileSync(filepath,resolve(folder,version));return version}
function saveAsset(b){const name=String(b.name||'');const filepath=assetPath(name),raw=String(b.base64||'');if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)||raw.length>5600000)throw error(400,'图片内容无效或超过 4 MB');const bytes=Buffer.from(raw,'base64');if(bytes.length<24||bytes.length>4*1024*1024||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||!['VP8 ','VP8L','VP8X'].includes(bytes.toString('ascii',12,16)))throw error(400,'仅允许有效的 WebP 图片（最大 4 MB）');mkdirSync(dirname(filepath),{recursive:true});const temp=filepath+'.'+rand(8)+'.tmp';try{writeFileSync(temp,bytes,{flag:'wx',mode:0o600});const previous=backupAsset(name);renameSync(temp,filepath);auditAdmin('asset.upload',{name,size:bytes.length,previous})}finally{if(existsSync(temp))unlinkSync(temp)}return {name,size:bytes.length,url:'/assets/'+name}}
function saveFortuneAsset(b){
 if(!liveGacha)throw error(404,'直播模块未启用');
 if(b.confirmed!==true)throw error(400,'请确认素材上传');
 const id=String(b.id||'').trim();
 if(!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id))throw error(400,'素材 ID 无效');
 const raw=String(b.base64||'');
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)||raw.length>5600000)throw error(400,'图片内容无效或超过 4 MB');
 const bytes=Buffer.from(raw,'base64');
 if(bytes.length<24||bytes.length>4*1024*1024)throw error(400,'图片大小须为 24 字节至 4 MB');
 let mime,ext,width=null,height=null;
 if(bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47&&bytes[4]===0x0d&&bytes[5]===0x0a&&bytes[6]===0x1a&&bytes[7]===0x0a){
  if(bytes.toString('ascii',12,16)!=='IHDR')throw error(400,'PNG 图片缺少 IHDR 头');
  width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);mime='image/png';ext='png';
  if(width<1||height<1||width>4096||height>4096)throw error(400,'PNG 图片尺寸超出 4096×4096');
 }else if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(bytes.toString('ascii',12,16))){
  mime='image/webp';ext='webp';
 }else throw error(400,'仅允许有效的 PNG 或 WebP 图片');
 const folder=resolve(ASSET_DIR,'fortune-gacha');
 mkdirSync(folder,{recursive:true});
 const rel='fortune-gacha/'+id+'.'+ext;
 const filepath=resolve(folder,id+'.'+ext);
 if(!filepath.startsWith(folder+sep))throw error(400,'素材路径无效');
 if(existsSync(filepath)){const history=resolve(folder,'history');mkdirSync(history,{recursive:true});copyFileSync(filepath,resolve(history,id+'-'+now().replace(/[:]/g,'-')+'-'+randomBytes(6).toString('hex')+'.'+ext));}
 const temp=filepath+'.'+rand(8)+'.tmp';
 try{writeFileSync(temp,bytes,{flag:'wx',mode:0o600});renameSync(temp,filepath)}finally{if(existsSync(temp))unlinkSync(temp)}
 const asset=liveGacha.saveCatalogAsset({confirmed:true,id,file:rel,mime,width,height,label:b.label||''});
 if(b.itemId)liveGacha.setCatalogItemAsset({itemId:String(b.itemId),assetId:id,confirmed:true});
 auditAdmin('fortune-gacha.asset.upload',{id,size:bytes.length,width,height,itemId:b.itemId||null});
 return {asset,url:'/prank-gacha/'+rel,width,height};
}
function restoreAsset(b){const name=String(b.name||''),version=String(b.version||'');const filepath=assetPath(name);if(!/^[0-9TZ.-]+-[a-f0-9]{12}\.webp$/.test(version))throw error(400,'版本编号无效');const source=resolve(versionFolder(name),version);if(!existsSync(source))throw error(404,'历史版本不存在');mkdirSync(dirname(filepath),{recursive:true});const previous=backupAsset(name);const temp=filepath+'.'+rand(8)+'.tmp';try{copyFileSync(source,temp);renameSync(temp,filepath)}finally{if(existsSync(temp))unlinkSync(temp)}auditAdmin('asset.restore',{name,version,previous});return {name,url:'/assets/'+name,restored:version}}

function readBody(req,maxSize=8192){return new Promise((ok,no)=>{let chunks='',size=0;req.on('data',d=>{size+=d.length;if(size>maxSize){no(error(413,'请求过大'));req.destroy();return}chunks+=d});req.on('end',()=>{try{ok(chunks?JSON.parse(chunks):{})}catch{no(error(400,'JSON 无效'))}});req.on('error',no)})}
function send(res,code,data){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data))}
http.createServer(async(req,res)=>{try{res.setHeader('x-buzhi-revision',BUILD_REVISION);const url=new URL(req.url||'/', 'http://localhost'),path=url.pathname;
if(path==='/api/admin/site-maintenance'&&req.method==='GET'){admin(req);return send(res,200,maintenanceState())}
if(path==='/api/admin/site-maintenance'&&req.method==='POST'){admin(req);if(!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'请使用 JSON');return send(res,200,saveSiteMaintenance(await readBody(req,8192)))}
if(path==='/api/site-maintenance'&&req.method==='GET')return send(res,200,maintenanceState());
if(maintenanceState().enabled&&!path.startsWith('/admin')&&!path.startsWith('/api/admin/')&&path!=='/health'){
 if(path.startsWith('/api/'))throw error(503,'小岛正在维护中，暂时无法操作，请稍后再来');
 if(req.method==='GET'&&(path==='/'||path==='/legacy'||path.endsWith('.html'))){res.writeHead(503,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','retry-after':'300'});return res.end(maintenanceHtml(maintenanceState().message))}
 if(req.method!=='GET'&&req.method!=='HEAD')throw error(503,'小岛正在维护中');
}
if(req.method==='GET'&&path==='/membership-client.js'){const body=readFileSync(new URL('../client/membership.js',import.meta.url),'utf8');res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(body)}
const pageNames=new Set(['resident.html','index.html','passport.html','verify.html','office.html','checkin.html','draw.html','fusion.html','collection.html','mailbox.html','guide.html','guide-legacy.html','islanders.html']);
const winterPages=new Set(['winter-checkin.html','winter-gacha.html','winter-shop.html','winter-tree.html','winter-tree-fx-preview.html']);
const previewRoot=fileURLToPath(new URL('../ui-preview/',import.meta.url)).replace(/[\\/]$/,'');
const suffix=path==='/'?'index.html':path.startsWith('/ui-preview/')?path.slice('/ui-preview/'.length):path.slice(1);
if((req.method==='GET'||req.method==='HEAD')&&['/studio','/studio/','/studio/index.html'].includes(path)){
 if(maintenanceState().enabled){res.writeHead(503,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','retry-after':'300'});return res.end(req.method==='HEAD'?undefined:maintenanceHtml(maintenanceState().message))}
 if(!siteModules.isOpen('studio')){res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(req.method==='HEAD'?undefined:siteModules.closedHtml('studio'))}
 if(path==='/studio'){res.writeHead(302,{location:'/studio/'});return res.end()}
 const body=readFileSync(resolve(previewRoot,'studio/index.html'),'utf8');
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
 return res.end(req.method==='HEAD'?undefined:body)
}
if((req.method==='GET'||req.method==='HEAD')&&/^\/studio\/(?:studio\.css|studio\.js|catalog\.js)$/.test(path)){
 const file=resolve(previewRoot,'.'+path);
 if(!existsSync(file))throw error(404,'工坊静态资源不存在');
 const body=readFileSync(file);
 const ct=path.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8';
 res.writeHead(200,{'content-type':ct,'content-length':body.length,'cache-control':'public, max-age=120','x-content-type-options':'nosniff'});
 return res.end(req.method==='HEAD'?undefined:body)
}
if(req.method==='GET'&&/^\/prank-gacha\/fortune-gacha\/[a-z0-9][a-z0-9._-]{0,159}\.(?:png|webp)$/.test(path)){
 const name=path.slice('/prank-gacha/fortune-gacha/'.length);
 if(!/^[a-z0-9][a-z0-9._-]{0,159}\.(?:png|webp)$/.test(name)||name.includes('..'))throw error(400,'素材路径无效');
 const filename=resolve(ASSET_DIR,'fortune-gacha',name);
 if(!filename.startsWith(resolve(ASSET_DIR,'fortune-gacha')+sep)||!existsSync(filename))throw error(404,'素材尚未上传');
 res.writeHead(200,{'content-type':extname(filename)==='.png'?'image/png':'image/webp','cache-control':'public, max-age=60','x-content-type-options':'nosniff'});
 return res.end(readFileSync(filename))
}
if(req.method==='GET'&&/^\/prank-gacha\/(?:(?:index|screen|fate-show)\.html|style\.css|(?:stage|fate-stage)\.js|app\.js|(?:crank|joke|chime)\.mp3|(?:gacha-toys\/)?[a-z0-9-]+\.(?:png|webp))$/.test(path)){
 const filename=resolve(previewRoot,path.slice(1));
 if(!existsSync(filename))throw error(404,'素材不存在');
 res.writeHead(200,{'content-type':{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'}[extname(filename)],'cache-control':'no-store'});
 return res.end(readFileSync(filename))
}
if(req.method==='GET'&&(path==='/weather'||path==='/weather/')){if(path==='/weather'){res.writeHead(302,{location:'/weather/'});return res.end()}res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(withWinter(readFileSync(resolve(previewRoot,'weather/index.html'),'utf8')))}
if(req.method==='GET'&&/^\/weather\/(?:weather\.js|weather\.css|collectible-material\.css|launch-finish\.css|sky-birds\.css|layout-finish\.css|assets\/cloud-observatory\.webp)$/.test(path)){const file=resolve(previewRoot,'.'+path);res.writeHead(200,{'content-type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'image/webp','cache-control':'public,max-age=120','x-content-type-options':'nosniff'});return res.end(readFileSync(file))}
if(req.method==='GET'&&path.startsWith('/assets/weather-scenes/')){const body=weatherContent.file(path.split('/').pop());res.writeHead(200,{'content-type':'image/webp','cache-control':'public,max-age=31536000,immutable','x-content-type-options':'nosniff'});return res.end(body)}
if((req.method==='GET'||req.method==='HEAD')&&/^\/guide3d\/[a-zA-Z0-9_./-]+\.(?:glb|wasm|jpg|jpeg|png|webp|svg|js|mjs|css|json)$/.test(path)){const g3Root=resolve(previewRoot,'guide3d');const rel=path.slice('/guide3d/'.length);if(rel.includes('..'))throw error(404,'3D 导览资源不存在');const file=resolve(g3Root,rel);if(!file.startsWith(g3Root+sep)||!existsSync(file))throw error(404,'3D 导览资源不存在');const ext=extname(file).toLowerCase();const mime={'.glb':'model/gltf-binary','.wasm':'application/wasm','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'}[ext];const cache=(rel.startsWith('src/')||rel.startsWith('data/'))?'public, max-age=300':'public, max-age=86400';const body=readFileSync(file);res.writeHead(200,{'content-type':mime,'content-length':body.length,'cache-control':cache,'x-content-type-options':'nosniff'});return res.end(req.method==='HEAD'?undefined:body);}
const winterPageModule={'winter-shop.html':'winter_shop','winter-gacha.html':'winter_gacha','winter-checkin.html':'winter_checkin','winter-tree.html':'winter_tree'};
if(req.method==='GET'&&!path.startsWith('/api/')&&winterPages.has(suffix)){if(!winterCommerce)throw error(404,'冬日庆典模块尚未开放');const modId=winterPageModule[suffix];if(modId&&!siteModules.isOpen(modId)){res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(siteModules.closedHtml(modId));}let html=readFileSync(resolve(previewRoot,suffix),'utf8');if(suffix==='winter-shop.html'){const pearl=!!winterFestival.status().pearl;html=html.replace('<body class="buzhi-pool"','<body class="buzhi-pool'+(pearl?' winter-pearl':'')+'"');}res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(html);}
if(req.method==='GET'&&!path.startsWith('/api/')&&pageNames.has(suffix)&&path!=='/legacy'){
 if(suffix==='fusion.html'){res.writeHead(410,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>羽翼融卡工坊已下线 · 不吱岛</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#1b3554;background:linear-gradient(155deg,#e6f3ff 0%,#f7f4ff 52%,#eef6ff 100%)}main{width:min(100%,520px);padding:clamp(28px,6vw,48px);border:1px solid #fff;border-radius:28px;text-align:center;background:#ffffffcc;box-shadow:0 20px 60px rgba(34,68,118,.12)}h1{font-size:clamp(22px,5vw,30px);margin:10px 0}p{line-height:1.8;color:#4a6382;font-size:15px}.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:20px}.actions a{display:inline-flex;align-items:center;min-height:42px;padding:0 20px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px}.p{background:#2a4b82;color:#fff}.s{background:#fff;color:#2a4b82;border:1px solid #c5daf5}</style></head><body><main><h1>旧融卡工坊已关闭</h1><p>原融卡玩法已正式下线，不再开放新的融卡操作。您所有的历史卡片、融合结果与记录均完好保留，不会删除或重置。</p><div class="actions"><a class="p" href="/collection.html">前往回忆收藏室</a><a class="s" href="/">返回首页</a></div></main></body></html>');}
 if(suffix==='checkin.html'&&winterCommerce){res.writeHead(410,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>旧版每日签到已关闭 · 不吱岛</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#1b3554;background:linear-gradient(155deg,#e6f3ff 0%,#f7f4ff 52%,#eef6ff 100%)}main{width:min(100%,520px);padding:clamp(28px,6vw,48px);border:1px solid #fff;border-radius:28px;text-align:center;background:#ffffffcc;box-shadow:0 20px 60px rgba(34,68,118,.12)}h1{font-size:clamp(22px,5vw,30px);margin:10px 0}p{line-height:1.8;color:#4a6382;font-size:15px}.actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:20px}.actions a{display:inline-flex;align-items:center;min-height:42px;padding:0 20px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px}.p{background:#2a4b82;color:#fff}.s{background:#fff;color:#2a4b82;border:1px solid #c5daf5}</style></head><body><main><h1>旧版每日签到已关闭</h1><p>原日常每日签到已关闭，请前往冬日「七日签到护照」参与签到领金币与扭蛋券。您原有的历史签到记录与金币余额均完好保留。</p><div class="actions"><a class="p" href="/winter-checkin.html">前往七日签到护照</a><a class="s" href="/">返回首页</a></div></main></body></html>');}
 if(suffix==='office.html'&&!siteModules.isOpen('office')){res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(siteModules.closedHtml('office'));}
 if(suffix==='resident.html'&&!siteModules.isOpen('resident')){res.writeHead(403,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(siteModules.closedHtml('resident'));}
 if(suffix==='index.html'&&winterFestival&&winterFestival.status().homeMode==='tree'&&winterFestival.status().active&&siteModules.isOpen('winter_tree')){const treeHtml=readFileSync(resolve(previewRoot,'winter-tree.html'),'utf8');res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(treeHtml);}
 if(suffix==='guide.html'&&process.env.GUIDE_MODE!=='legacy'){const gHtml=readFileSync(resolve(previewRoot,'guide.html'),'utf8');res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(gHtml);}
 const targetPage=(suffix==='guide.html'&&process.env.GUIDE_MODE==='legacy')?'guide-legacy.html':(suffix==='office.html'?(process.env.OFFICE_MODE==='legacy'?'commissions-legacy.html':'commissions.html'):(suffix==='resident.html'&&process.env.RESIDENT_MODE==='legacy'?'resident-legacy.html':suffix));
 const html=readFileSync(resolve(previewRoot,targetPage),'utf8').replace('<head>','<head><script>window.__BUZHI_PRODUCTION__=true</script>').replace('</head>','<script src="/membership-client.js" defer></script></head>');
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
 return res.end(withWinter(html));
}
if(req.method==='GET'&&path==='/legacy'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(SITE_HTML)}
if(req.method==='GET'&&/^\/assets\/winter-tree\/(bloom|shore|bird|wish)\.mp3$/.test(path)){const file=resolve(previewRoot,'.'+path);if(!existsSync(file))throw error(404,'\u58f0\u97f3\u7d20\u6750\u4e0d\u5b58\u5728');const body=readFileSync(file);res.writeHead(200,{'content-type':'audio/mpeg','content-length':body.length,'cache-control':'public,max-age=86400','x-content-type-options':'nosniff'});return res.end(body)}
if(req.method==='GET'&&!path.startsWith('/assets/souvenirs/')&&!(path.startsWith('/assets/')&&path.endsWith('.webp')&&!path.startsWith('/assets/winter-tree/')&&!path.startsWith('/assets/winter-duo/')&&!path.startsWith('/assets/passport-3d/'))&&/^(?:\/ui-preview\/)?(?:assets\/[a-zA-Z0-9_/-]+\.(?:svg|webp|png|woff2|ttf|json|css|mp4|txt)|[a-zA-Z0-9-]+\.(?:css|js))$/.test(suffix)){
const file=resolve(previewRoot,suffix);
if(!file.startsWith(previewRoot+sep)||!existsSync(file))throw error(404,'预览素材不存在');
const body=readFileSync(file);const ext=extname(file);
const headers={'content-type':{'.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.json':'application/json; charset=utf-8','.mp4':'video/mp4','.txt':'text/plain; charset=utf-8'}[ext]||'application/octet-stream','cache-control':'public,max-age=120','x-content-type-options':'nosniff'};
if(ext==='.mp4'){
 headers['accept-ranges']='bytes';
 if(req.headers.range){
  const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  const start=range?.[1]?Number(range[1]):Math.max(0,body.length-Number(range?.[2]));
  const end=range?.[1]&&range[2]?Math.min(Number(range[2]),body.length-1):body.length-1;
  if(!range||(!range[1]&&!range[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=body.length||end<start){res.writeHead(416,{...headers,'content-range':'bytes */'+body.length});return res.end();}
  res.writeHead(206,{...headers,'content-range':`bytes ${start}-${end}/${body.length}`,'content-length':end-start+1});return res.end(body.subarray(start,end+1));
 }
}
res.writeHead(200,headers);return res.end(body);
}
if(req.method==='GET'&&/^\/assets\/(characters|cards|decor|oc)\/[a-zA-Z0-9_-]+\.webp$/.test(path)){const name=path.slice('/assets/'.length);try{assetPath(name)}catch{throw error(404,'素材不存在')}const uploaded=assetPath(name);const file=existsSync(uploaded)?uploaded:resolve(fileURLToPath(new URL('..',import.meta.url)),'.'+path);if(!existsSync(file)&&PLANNED_SIXTY_CARDS.some(c=>c.id+'.webp'===name.slice('cards/'.length))){const id=name.slice('cards/'.length,-5);const card=getCards().find(c=>c.id===id);const shades={UR:['#d9a94c','#fff2bc'],SSR:['#c28d4b','#fff3d4'],SR:['#9072ba','#f2e9ff'],R:['#699fc5','#ecf8ff'],N:['#76a698','#edf9f3']};const [stroke,pale]=shades[card.rarity]||shades.N;const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" viewBox="0 0 600 840"><defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="${pale}"/><stop offset="1" stop-color="#e0f0fa"/></linearGradient></defs><rect width="600" height="840" rx="30" fill="url(#sea)"/><rect x="22" y="22" width="556" height="796" rx="24" fill="none" stroke="${stroke}" stroke-width="9"/><circle cx="300" cy="325" r="120" fill="none" stroke="${stroke}" stroke-opacity=".38" stroke-width="6"/><path d="M220 330 Q300 245 380 330 Q300 420 220 330 M130 540 Q220 500 300 540 T470 540" fill="none" stroke="${stroke}" stroke-width="7" stroke-linecap="round"/><text x="300" y="135" font-size="40" fill="#476a80" text-anchor="middle">BUZHI ISLAND</text><text x="300" y="670" font-size="58" font-weight="bold" fill="#31536b" text-anchor="middle">${id}</text><text x="300" y="732" font-size="32" fill="#476a80" text-anchor="middle">${card.rarity} · PLACEHOLDER</text></svg>`;res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(svg)}if(!existsSync(file))throw error(404,'素材尚未上传');const body=readFileSync(file);res.writeHead(200,{'content-type':'image/webp','cache-control':'no-store, max-age=0','x-content-type-options':'nosniff'});return res.end(body)}if(req.method==='GET'&&path.startsWith('/admin/')&&ADMIN_SCRIPTS.has(path.slice(7))){const body=readFileSync(new URL('../admin/'+path.slice(7),import.meta.url),'utf8');res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(body)}if(req.method==='GET'&&path.startsWith('/assets/topic-versions/')){if(!topicAssets)throw error(404,'未启用');const f=topicAssets.file(path.slice('/assets/topic-versions/'.length));res.writeHead(200,{'content-type':f.type,'cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff'});return res.end(f.body)}if(req.method==='GET'&&path.startsWith('/assets/souvenirs/')){const sname=path.slice('/assets/souvenirs/'.length);const body=souvenirAssets.file(sname);const stype=sname.endsWith('.png')?'image/png':sname.endsWith('.jpg')?'image/jpeg':'image/webp';res.writeHead(200,{'content-type':stype,'cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff'});return res.end(body)}if(req.method==='GET'&&path.startsWith('/assets/oc-avatars/')){const body=ocIdentity.avatarFile(path.slice('/assets/oc-avatars/'.length));res.writeHead(200,{'content-type':'image/webp','cache-control':'no-store, max-age=0','x-content-type-options':'nosniff'});return res.end(body)}if(serveAdminV2(req,res,path))return;if((path==='/admin'||(path.startsWith('/admin/')&&ADMIN_PAGES.has(path.slice(7))))&&req.method==='GET'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(ADMIN_HTML)}if((path==='/'||path==='/index.html')&&req.method==='GET'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(SITE_HTML)}if(path==='/health'&&req.method==='GET')return send(res,200,{ok:true});if(!path.startsWith('/api/'))throw error(404,'未找到');if(path.startsWith('/api/admin/'))admin(req);if(req.method==='POST'&&!String(req.headers['content-type']||'').startsWith('application/json'))throw error(415,'请使用 JSON');const b=req.method==='POST'?await readBody(req,(path==='/api/admin/weather/draft'||path==='/api/admin/souvenir-assets/save'||path==='/api/admin/assets/upload'||path==='/api/admin/topic-assets/draft'||path==='/api/admin/oc/avatar'||path==='/api/admin/winter/live-gacha/catalog/import'||path==='/api/admin/winter/live-gacha/asset')?5600000:path==='/api/resident/work'?24000:8192):{};let data;
if(path.startsWith('/api/winter/live-gacha/')||path.startsWith('/api/admin/winter/live-gacha/')){
 if(!liveGacha)throw error(404,'直播模块未启用');
 const action=path.split('/').pop(),adminRoute=path.startsWith('/api/admin/');
 if(adminRoute&&req.method==='GET'&&action==='sessions')return send(res,200,liveGacha.sessions());
 if(adminRoute&&req.method==='GET'&&action==='catalog')return send(res,200,liveGacha.catalogView());
 if(adminRoute&&req.method==='POST'&&path.endsWith('/catalog/import'))return send(res,200,liveGacha.importCatalog(b));
 if(adminRoute&&req.method==='POST'&&path.endsWith('/catalog/stock'))return send(res,200,liveGacha.setCatalogStock(b));
 if(adminRoute&&req.method==='POST'&&path.endsWith('/catalog/item-asset'))return send(res,200,liveGacha.setCatalogItemAsset(b));
 if(adminRoute&&req.method==='POST'&&path.endsWith('/catalog/item'))return send(res,200,liveGacha.updateCatalogItem(b));
 if(adminRoute&&req.method==='POST'&&path.endsWith('/catalog/weights'))return send(res,200,liveGacha.updateCatalogWeights(b));
 if(adminRoute&&req.method==='GET'&&action==='ledger')return send(res,200,liveGacha.ledger());
 if(adminRoute&&req.method==='GET'&&action==='entitlements')return send(res,200,liveGacha.entitlements());
 if(adminRoute&&req.method==='POST'&&path.endsWith('/entitlements/manage'))return send(res,200,liveGacha.manageEntitlement(b));
 if(adminRoute&&req.method==='POST'&&path.endsWith('/asset'))return send(res,200,await saveFortuneAsset(b));
 if(adminRoute&&req.method==='GET'&&action==='records')return send(res,200,url.searchParams.has('page')?liveGacha.recordsPage(url.searchParams.get('id'),Number(url.searchParams.get('page'))):liveGacha.records(url.searchParams.get('id'),Math.max(0,Number(url.searchParams.get('cursor'))||0)));
 if(adminRoute&&req.method==='POST'&&action==='manage')return send(res,200,liveGacha.manage(b));
 if(adminRoute&&req.method==='POST'&&action==='handle')return send(res,200,liveGacha.handle(b));
 if(adminRoute&&req.method==='POST'&&action==='operator')return send(res,200,liveGacha.bind(b));
 if(adminRoute&&req.method==='POST'&&action==='publish')return send(res,200,liveGacha.publish(b));
 if(!adminRoute){
  const uid=auth(req);liveGacha.operator(uid);
  if(req.method==='POST'&&action==='roll')return send(res,200,liveGacha.roll(uid,b));
  if(req.method==='POST'&&action==='preview')return send(res,200,liveGacha.preview(uid,b));
  if(req.method==='GET'&&action==='sessions')return send(res,200,liveGacha.sessions());
  if(req.method==='GET'&&action==='records')return send(res,200,url.searchParams.has('page')?liveGacha.recordsPage(url.searchParams.get('id'),Number(url.searchParams.get('page'))):liveGacha.records(url.searchParams.get('id'),Math.max(0,Number(url.searchParams.get('cursor'))||0)));
  if(req.method==='GET'&&action==='catalog')return send(res,200,liveGacha.catalogView());
  if(req.method==='GET'&&action==='session')return send(res,200,liveGacha.get(url.searchParams.get('id')));
  if(req.method==='GET'&&action==='find')return send(res,200,{items:findIslanders(url.searchParams.get('q')).items.filter(u=>u.status==='verified').map(({id,nickname})=>({id,nickname}))});
 }
 throw error(404,'操作不存在')
}
if(path==='/api/admin/winter/status'&&req.method==='GET')return send(res,200,{enabled:!!winterCommerce});
if(path.startsWith('/api/winter/')||path.startsWith('/api/admin/winter/')){
 if(!winterCommerce)throw error(404,'冬日商店模块尚未开放');
 if(req.method==='POST'&&(!b||typeof b!=='object'||Array.isArray(b)))throw error(400,'请提交有效对象');
 const get=req.method==='GET',post=req.method==='POST';
 if(path==='/api/admin/winter/festival'&&get)data=winterFestival.adminDetail();
 else if(path==='/api/admin/winter/pool'&&get)data=winterFestival.poolAdmin();
 else if(path==='/api/admin/winter/pool/draft'&&post)data=winterFestival.savePoolDraft(b);
 else if(path==='/api/admin/winter/pool/publish'&&post)data=winterFestival.publishPool(b);
 else if(path==='/api/admin/winter/tickets'&&get)data={users:winterTickets.searchUsers(url.searchParams.get('q')||''),ledger:winterTickets.ledgerPage(Number(url.searchParams.get('offset')||0),url.searchParams.get('userId')||'')};
 else if(path==='/api/admin/winter/tickets/grant'&&post)data=winterTickets.grantAdmin(b);
 else if(path==='/api/admin/winter/festival'&&post)data=winterFestival.save(b);
 else if(path==='/api/admin/winter/review'&&post)data=winterFestival.review(b);
 else if(get&&['/api/admin/winter/wishes','/api/admin/winter/records'].includes(path))data=winterFestival.page(path.split('/').pop(),Number(url.searchParams.get('offset')));
 else if(path==='/api/winter/festival'&&get)data=winterFestival.view();
 else if(path==='/api/winter/wish'&&post){siteModules.requireOpen('winter_tree');data=winterFestival.submit(auth(req),b)}
 else if(path==='/api/winter/my-wish'&&get)data=winterFestival.myWish(auth(req));
 else if(path==='/api/winter/passport'&&get){const uid=auth(req);data={...winterFestival.passport(uid),identity:ocIdentity.identitySummary(uid)};}
 else if(path==='/api/winter/stamp'&&post){siteModules.requireOpen('winter_checkin');data=winterFestival.stamp(auth(req))}
 else if(path==='/api/winter/makeup'&&post){siteModules.requireOpen('winter_checkin');data=winterFestival.makeup(auth(req),b)}
 else if(path==='/api/admin/winter/makeup-cards/grant'&&post)data=winterFestival.grantMakeupCards(b);
 else if(path==='/api/winter/roll'&&post){siteModules.requireOpen('winter_gacha');data=winterFestival.roll(auth(req),b)}
 else if(path==='/api/admin/winter/catalog'&&get)data=winterCommerce.adminList();
 else if(path==='/api/admin/winter/products/draft'&&post)data=winterCommerce.saveProduct(b);
 else if(path==='/api/admin/winter/products/publish'&&post)data=winterCommerce.publishProduct(b);
 else if(path==='/api/admin/winter/offers/draft'&&post)data=winterCommerce.saveOffer(b);
 else if(path==='/api/admin/winter/offers/publish'&&post)data=winterCommerce.publishOffer(b);
 else if(path==='/api/admin/winter/orders'&&get){const sp=new URL(req.url,'http://localhost').searchParams;data={items:winterCommerce.adminOrders({status:sp.get('status')||'all',fulfillment:sp.get('fulfillment')||'all',limit:sp.get('limit')||120})}}
 else if(path==='/api/admin/winter/orders/fulfill'&&post)data=winterCommerce.fulfillOrder(b);
 else if(path==='/api/winter/catalog'&&get)data={items:winterCommerce.catalog()};
 else if(path==='/api/winter/shop/offers'&&get)data={items:winterCommerce.offers(),serverTime:now(),timezone:'Asia/Shanghai'};
 else if(path==='/api/winter/shop/catalog'&&get)data=winterCommerce.shopCatalog();
 else if(path==='/api/admin/winter/shop/categories'&&get)data={categories:winterCommerce.categories(true)};
 else if(path==='/api/admin/winter/shop/categories/save'&&post)data=winterCommerce.saveCategory(b);
 else if(path==='/api/admin/winter/catalog/audit'&&get)data=winterCatalogAudit();
 else if(path==='/api/winter/shop/quote'&&post){siteModules.requireOpen('winter_shop');data=winterCommerce.quote(auth(req),b)}
 else if(path==='/api/winter/shop/buy'&&post){siteModules.requireOpen('winter_shop');data=winterCommerce.buy(auth(req),b)}
 else if(path==='/api/winter/inventory'&&get){const userId=auth(req);membership.requireVerified(userId);data={items:winterCommerce.inventory(userId)}}
 else if(path==='/api/winter/tickets'&&get){const userId=auth(req);membership.requireVerified(userId);data={balance:winterTickets.balance(userId)}}
 else if(path==='/api/winter/orders'&&get){const userId=auth(req);membership.requireVerified(userId);data={items:winterCommerce.orders(userId)}}
 else if(path==='/api/winter/cosmetics'&&get){const uid=auth(req);data={...winterCosmetics.read(uid),nicknamePolicy:ocIdentity.nicknamePolicy(uid)};}
 else if(path==='/api/winter/cosmetics/equip'&&post){siteModules.requireOpen('resident');data=winterCosmetics.equip(auth(req),b)}
 else throw error(404,'冬日接口不存在');
 return send(res,200,data);
}
if(path==='/api/resident/nickname/policy'&&req.method==='GET')return send(res,200,ocIdentity.nicknamePolicy(auth(req)));
if(path==='/api/resident/nickname'&&req.method==='POST'){siteModules.requireOpen('resident');return send(res,200,ocIdentity.changeNickname(auth(req),b));}
if(path==='/api/admin/nicknames/history'&&req.method==='GET')return send(res,200,ocIdentity.nicknameHistory(url.searchParams.get('userId')||''));
if(path==='/api/admin/nicknames/update'&&req.method==='POST')return send(res,200,ocIdentity.adminChangeNickname(b));
if(path==='/api/register'&&req.method==='POST')data=register(b);
else if(path==='/api/login'&&req.method==='POST')data=login(b);
else if(path==='/api/recovery/request'&&req.method==='POST')data=accountRecovery.request(b,req.socket.remoteAddress);
else if(path==='/api/recovery/reset'&&req.method==='POST')data=accountRecovery.reset(b);
else if(path==='/api/admin/recovery/requests'&&req.method==='GET'){admin(req);data=accountRecovery.list()}
else if(path==='/api/admin/recovery/review'&&req.method==='POST'){admin(req);data=accountRecovery.review(b)}
else if(path==='/api/me'&&req.method==='GET')data=state(auth(req));
else if(path==='/api/island-mail'&&req.method==='GET')data=mailList(auth(req),mailCursor(url.searchParams.get('before')));
else if(path==='/api/island-items'&&req.method==='GET')data=islandItems(auth(req),mailCursor(url.searchParams.get('before')));
else if(path==='/api/island-mail/claim'&&req.method==='POST')data=claimIslandMail(auth(req),b.id);
else if(path==='/api/admin/island-mail'&&req.method==='GET'){admin(req);data=adminIslandMail(mailCursor(url.searchParams.get('before')))}
else if(path==='/api/admin/island-mail/batches'&&req.method==='GET'){admin(req);data=url.searchParams.has('id')?mailBatches.status(url.searchParams.get('id')):mailBatches.list()}
else if(/^\/api\/admin\/island-mail\/batches\/(preview|confirm|process|retry)$/.test(path)&&req.method==='POST'){admin(req);data=mailBatches[path.split('/').pop()](b)}
else if(path==='/api/admin/island-mail/send'&&req.method==='POST'){admin(req);data=sendIslandMail(b)}

else if(path==='/api/password'&&req.method==='POST')data=updatePassword(auth(req),b);
else if(path==='/api/admin/residents'&&req.method==='GET'){admin(req);data=residentCenter.adminList()}
else if(path==='/api/admin/residents/review'&&req.method==='POST'){admin(req);data=residentCenter.adminReview(b)}
else if(path==='/api/resident'&&req.method==='GET')data=residentCenter.read(auth(req));
else if(path==='/api/resident/profile'&&req.method==='POST'){siteModules.requireOpen('resident');data=residentCenter.save(auth(req),b)}
else if(path==='/api/resident/work'&&req.method==='POST'){siteModules.requireOpen('resident');data=residentCenter.work(auth(req),b)}
else if(path==='/api/membership'&&req.method==='GET')data=membership.get(auth(req));
else if(path==='/api/membership/apply'&&req.method==='POST')data=membership.apply(auth(req),b);
else if(path==='/api/admin/memberships'&&req.method==='GET'){admin(req);data=membership.list(new URL(req.url,'http://localhost').searchParams)}
else if(path==='/api/admin/memberships/review'&&req.method==='POST'){admin(req);data=membership.review(b)}
else if(path==='/api/admin/visitors'&&req.method==='GET'){admin(req);data=listVisitors(db,new URL(req.url,'http://localhost').searchParams)}
else if(path==='/api/admin/visitors/preview-delete'&&req.method==='POST'){admin(req);data=maintenance.previewGuests(b)}
else if(path==='/api/admin/visitors/delete'&&req.method==='POST'){admin(req);data=maintenance.deleteGuests(b)}
else if(path==='/api/admin/audit/preview-clear'&&req.method==='POST'){admin(req);data=maintenance.previewAudit(b)}
else if(path==='/api/admin/audit/clear'&&req.method==='POST'){admin(req);data=maintenance.clearAudit(b)}
else if(path==='/api/titles'&&req.method==='GET')data=requireTitles().read(auth(req));
else if(path==='/api/titles/sync'&&req.method==='POST')data=requireTitles().sync(auth(req));
else if(path==='/api/titles/equip'&&req.method==='POST')data=requireTitles().equip(auth(req),b);
else if(path==='/api/admin/titles'&&req.method==='GET'){admin(req);data={catalogue:requireTitles().catalogue()}}
else if(path==='/api/admin/titles/configure'&&req.method==='POST'){admin(req);data=requireTitles().configure(b)}
else if(path==='/api/admin/titles/change'&&req.method==='POST'){admin(req);data=requireTitles().adminChange(b)}
else if(path==='/api/site-modules'&&req.method==='GET')data=siteModules.list();
else if(path==='/api/admin/site-modules'&&req.method==='GET'){admin(req);data=siteModules.list()}
else if(path==='/api/admin/site-modules'&&req.method==='POST'){admin(req);data=siteModules.save(b)}
else if(path==='/api/admin/commissions'&&req.method==='GET'){admin(req);data=requireCommissions().adminList()}
else if(path==='/api/admin/commissions/task'&&req.method==='POST'){admin(req);data=requireCommissions().configureTask(b)}
else if(path==='/api/admin/commissions/configure'&&req.method==='POST'){admin(req);data=requireCommissions().configure(b)}
else if(path==='/api/admin/commissions/review'&&req.method==='POST'){admin(req);data=requireCommissions().reviewSpecial(b)}
else if(path==='/api/commissions/special'&&req.method==='POST')data=requireCommissions().submitSpecial(auth(req),b);
else if(path==='/api/commissions'&&req.method==='GET')data=requireCommissions().list(auth(req));
else if(path==='/api/commissions/claim'&&req.method==='POST')data=requireCommissions().claim(auth(req),b);
else if(path==='/api/commissions/diary'&&req.method==='POST')data=requireCommissions().diary(auth(req),b);
else if(path==='/api/commissions/greeting'&&req.method==='POST')data=requireCommissions().greeting(auth(req),b);
else if(path==='/api/quiz'&&req.method==='GET')data=quiz.today(auth(req));
else if(path==='/api/quiz/submit'&&req.method==='POST')data=quiz.submit(auth(req),b);
else if(path==='/api/admin/quiz-results'&&req.method==='GET'){admin(req);data=quiz.adminList(new URL(req.url,'http://localhost').searchParams)}
else if(path==='/api/task-writing'&&req.method==='POST')data=submitWriting(auth(req),b);
else if(path==='/api/redeem'&&req.method==='POST')data=redeem(auth(req),b);
else if(path==='/api/redeem-coin-code'&&req.method==='POST')data=redeemCoinCode(auth(req),b);
else if(path==='/api/checkin'&&req.method==='POST'){if(winterCommerce)throw error(410,'旧版每日签到已关闭，请前往七日签到护照参与签到');data=checkin(auth(req));}
else if(path==='/api/draw'&&req.method==='POST')data=draw(auth(req));
else if(path==='/api/fuse'&&req.method==='POST')data=fuseCards(auth(req),b);
else if(path==='/api/messages'&&req.method==='GET')data={items:messageBoard.publicRows(),accepting:getActivity().phase==='active'};
else if(path==='/api/messages'&&req.method==='POST'){requireActiveActivity();data=messageBoard.submit(auth(req),b)}
else if(path==='/api/admin/task-writings'&&req.method==='GET'){admin(req);data=listTaskWritings(db,new URL(req.url,'http://localhost').searchParams)}
else if(path==='/api/admin/messages'&&req.method==='GET'){admin(req);data=messageBoard.adminRows()}
else if(path==='/api/admin/messages/reply'&&req.method==='POST'){admin(req);data=messageBoard.reply(b)}
else if(path==='/api/admin/messages/moderate'&&req.method==='POST'){admin(req);data=messageBoard.moderate(b)}
else if(path==='/api/announcements'&&req.method==='GET')data=announcements(false);
else if(path==='/api/assets-manifest'&&req.method==='GET')data={assets:Object.fromEntries(allAssetNames().map(name=>[name,!!assetReadPath(name)])),versions:Object.fromEntries(allAssetNames().map(name=>[name,assetReadPath(name)?Math.trunc(statSync(assetReadPath(name)).mtimeMs):0])),layouts:getAssetLayouts()};
else if(path==='/api/activity'&&req.method==='GET')data=getActivity();
else if(path==='/api/feature-access'&&req.method==='GET')data={pool:featureAccess.read('pool'),office:featureAccess.read('office'),fusion:featureAccess.read('fusion')};
else if(path==='/api/admin/feature-access'&&req.method==='GET'){admin(req);data={pool:featureAccess.read('pool'),office:featureAccess.read('office'),fusion:featureAccess.read('fusion')}}
else if(path==='/api/admin/feature-access'&&req.method==='POST'){admin(req);data=featureAccess.save(b)}
else if(path==='/api/admin/activity'&&req.method==='GET'){admin(req);data=getActivity()}
else if(path==='/api/admin/activity'&&req.method==='POST'){admin(req);data=saveActivity(b)}
else if(path==='/api/catalog'&&req.method==='GET')data={cards:getCards().filter(c=>!c.unreleased),totalSlots:CARDS.length,visibleCards:CARDS.filter(c=>!c.unreleased).length,cost:50,firstDrawRarities:['SSR','SR'],timezone:'Asia/Shanghai',nicknameMaxLength:20};
else if(path==='/api/oc'&&req.method==='GET')data=listOc(true);
else if(path==='/api/admin/oc'&&req.method==='GET'){admin(req);data=listOc()}
else if(path==='/api/admin/oc'&&req.method==='POST'){admin(req);data=saveOc(b)}
else if(path==='/api/admin/oc/bindings'&&req.method==='GET'){admin(req);data=ocIdentity.adminList()}
else if(path==='/api/admin/oc/bind'&&req.method==='POST'){admin(req);data=ocIdentity.bind(b)}
else if(path==='/api/admin/oc/unbind'&&req.method==='POST'){admin(req);data=ocIdentity.unbind(b)}
else if(path==='/api/admin/oc/avatar'&&req.method==='POST'){admin(req);data=ocIdentity.saveAvatar(b)}
else if(path==='/api/admin/oc/avatar/delete'&&req.method==='POST'){admin(req);data=ocIdentity.removeAvatar(b)}
else if(path==='/api/admin/cards'&&req.method==='GET'){admin(req);data=getCards()}
else if(path==='/api/admin/cards'&&req.method==='POST'){admin(req);data=saveCard(b)}
else if(path==='/api/visual-settings'&&req.method==='GET')data=getVisualSettings();
else if(path==='/api/admin/announcements'&&req.method==='GET'){admin(req);data=announcements(true)}
else if(path==='/api/admin/announcements'&&req.method==='POST'){admin(req);data=saveAnnouncement(b);auditAdmin('announcement.save',{id:b.id??null,published:b.published===true})}
else if(path==='/api/admin/announcements/delete'&&req.method==='POST'){admin(req);data=deleteAnnouncement(b);auditAdmin('announcement.delete',{id:data.deleted})}
else if(path==='/api/admin/users'&&req.method==='GET'){admin(req);data=listUsers()}
else if(path==='/api/admin/test-cleanup'&&req.method==='GET'){admin(req);data=cleanupPreview()}
else if(path==='/api/admin/test-cleanup'&&req.method==='POST'){admin(req);data=cleanupTestAccounts(b)}
else if(path==='/api/admin/codes'&&req.method==='POST'){admin(req);data=codes(b);if(data.kind!=='coins')auditAdmin('codes.generate',{taskId:data.taskId,count:data.codes.length})}
else if(path==='/api/weather/config'&&req.method==='GET')data=weatherContent.publicConfig();
else if(path==='/api/admin/weather'&&req.method==='GET')data=weatherContent.read();
else if(path==='/api/admin/weather/scene'&&req.method==='GET')data=weatherContent.scenePreview();
else if(path==='/api/admin/weather/draft'&&req.method==='POST')data=weatherContent.draft(b);
else if(path==='/api/admin/weather/publish'&&req.method==='POST')data=weatherContent.publish(b);
else if(path==='/api/admin/souvenir-assets'&&req.method==='GET')data=souvenirAssets.list();
else if(path==='/api/admin/souvenir-assets/save'&&req.method==='POST')data=souvenirAssets.save(b);
else if(path==='/api/admin/topic-assets'&&req.method==='GET'){if(!topicAssets)throw error(503,'专题素材模块尚未启用');data=topicAssets.list(url.searchParams.get('topic'))}
else if(path==='/api/admin/topic-assets/draft'&&req.method==='POST'){if(!topicAssets)throw error(503,'专题素材模块尚未启用');data=topicAssets.draft(b)}
else if(path==='/api/admin/topic-assets/publish'&&req.method==='POST'){if(!topicAssets)throw error(503,'专题素材模块尚未启用');data=topicAssets.publish(b)}
else if(path==='/api/topic-assets'&&req.method==='GET'){if(!topicAssets)throw error(404,'活动未接入');data=topicAssets.publicManifest(url.searchParams.get('topic'))}
else if(path==='/api/admin/overview'&&req.method==='GET'){admin(req);data=overview()}
else if(path==='/api/admin/v2/config'&&req.method==='GET'){data=adminV2Config.read()}
else if(path==='/api/admin/v2/config'&&req.method==='POST'){data=adminV2Config.save(b)}
else if(path==='/api/admin/fusion/quotas'&&req.method==='GET'){data=fusionQuota.query(url.searchParams.get('q'))}
else if(path==='/api/admin/fusion/grants'&&req.method==='POST'){throw error(410,'手动补发请通过岛民信箱发送，收件人领取后到账')}
else if(path==='/api/admin/fusion/grants'&&req.method==='GET'){data=fusionQuota.history(url.searchParams.get('userId'))}
else if(path==='/api/admin/v2/status'&&req.method==='GET'){data={maintenance:maintenanceState(),activity:getActivity(),features:{pool:featureAccess.read('pool'),office:featureAccess.read('office'),fusion:featureAccess.read('fusion')},coinsTotal:sumCoinRows(db.prepare('SELECT amount FROM ledger').iterate()),pending:{memberships:db.prepare("SELECT COUNT(*) AS n FROM memberships WHERE status='pending'").get().n,recovery:db.prepare("SELECT COUNT(*) AS n FROM account_recovery_requests WHERE status='pending'").get().n,works:db.prepare("SELECT COUNT(*) AS n FROM resident_works w WHERE w.status='submitted' AND NOT EXISTS(SELECT 1 FROM resident_work_reviews r WHERE r.work_id=w.id)").get().n}}}
else if(path==='/api/admin/v2/fusion'&&req.method==='GET'){data={records:db.prepare('SELECT COUNT(*) AS n FROM card_fusions').get().n,inventoryWrites:false,source:'original-fusion-service'}}
else if(path==='/api/admin/v2/read-model'&&req.method==='GET'){admin(req);data={schemaVersion:1,buildRevision:BUILD_REVISION,readOnly:true,overview:overview(),cards:getCards(),residents:{items:listUsers(),limit:100,scope:'latest'},audit:{items:adminAudit(),limit:100,scope:'latest'},legacyAdmin:'/admin',capabilities:{writes:false,fusion:false}}}
else if(path==='/api/admin/assets'&&req.method==='GET'){admin(req);data=assetStatus()}
else if(path==='/api/admin/assets/layout'&&req.method==='POST'){admin(req);data=saveAssetLayout(b)}
else if(path==='/api/admin/assets/upload'&&req.method==='POST'){admin(req);data=saveAsset(b)}
else if(path==='/api/admin/assets/versions'&&req.method==='GET'){admin(req);data=assetVersions(String(new URL(req.url,'http://localhost').searchParams.get('name')||''))}
else if(path==='/api/admin/assets/restore'&&req.method==='POST'){admin(req);data=restoreAsset(b)}
else if(path==='/api/admin/visual-settings'&&req.method==='GET'){admin(req);data=getVisualSettings()}
else if(path==='/api/admin/visual-settings'&&req.method==='POST'){admin(req);data=saveVisualSettings(b)}
else if(path==='/api/admin/islanders/find'&&req.method==='GET'){admin(req);data=findIslanders(new URL(req.url,'http://localhost').searchParams.get('q'))}
else if(path==='/api/admin/islanders/reset-key'&&req.method==='POST'){admin(req);data=resetIslanderKey(b)}
else if(path==='/api/admin/coins/preview'&&req.method==='GET'){admin(req);const id=String(new URL(req.url,'http://localhost').searchParams.get('id')||'');if(!/^BZI-[A-Za-z0-9_-]{8,100}$/.test(id))throw error(400,'岛民ID格式不正确');const u=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(id);if(!u)throw error(404,'岛民不存在');data={...u,coins:balance(id)}}
else if(path==='/api/admin/coins/grant'&&req.method==='POST'){admin(req);throw error(410,'手动赠币请通过岛民信箱发送，收件人领取后到账')}
else if(path==='/api/admin/coins/history'&&req.method==='GET'){admin(req);data=coinGrantHistory()}
else if(path==='/api/admin/user'&&req.method==='GET'){admin(req);data=userDetail(String(new URL(req.url,'http://localhost').searchParams.get('id')||''))}
else if(path==='/api/admin/code-stats'&&req.method==='GET'){admin(req);data=codeStats()}
else if(path==='/api/admin/coin-code-stats'&&req.method==='GET'){admin(req);data=coinCodeAdmin.list()}
else if(path==='/api/admin/backups'&&req.method==='GET'){admin(req);data=operations.listBackups()}
else if(path==='/api/admin/backups'&&req.method==='POST'){admin(req);data=operations.createBackup()}
else if(path==='/api/admin/backups/download'&&req.method==='GET'){admin(req);const file=operations.backupFile(new URL(req.url,'http://localhost').searchParams.get('name'));return streamBackup(res,file)}
else if(path==='/api/admin/export'&&req.method==='GET'){admin(req);const out=operations.exportOperations();res.writeHead(200,{'content-type':'application/json; charset=utf-8','content-disposition':'attachment; filename="buzhi-operations-'+Date.now()+'.json"','cache-control':'private, no-store','x-content-type-options':'nosniff'});return res.end(JSON.stringify(out))}
else if(path==='/api/admin/audit'&&req.method==='GET'){admin(req);data=adminAudit()}
else throw error(404,'未找到');
send(res,200,data)}catch(e){if(res.headersSent||res.destroyed){if(!res.destroyed)res.destroy();return}send(res,e.status||500,{error:e.status?e.message:'内部错误'})}}).listen(PORT,HOST,()=>console.log('Buzhi server listening on '+HOST+':'+PORT));






