import {existsSync,mkdirSync,readFileSync,renameSync,statSync,unlinkSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';

const fail=(status,message)=>{throw Object.assign(Error(message),{status})};

const OC_ID_RE=/^oc-[A-Za-z0-9_-]{3,40}$/;
const USER_ID_RE=/^BZI-[A-Za-z0-9_-]{8,100}$/;
const AVATAR_FILE_RE=/^[A-Za-z0-9_-]+\.webp$/;

export function ocPortraitUrl(ocId){
 if(ocId==='oc-official-caicai')return '/assets/characters/caicai.webp';
 if(ocId==='oc-official-zhizhi')return '/assets/characters/zhizhi.webp';
 return '/assets/oc/'+ocId+'.webp';
}

function isWebp(buf){
 return Buffer.isBuffer(buf)&&buf.length>=12&&buf.length<=4*1024*1024&&buf.subarray(0,4).toString('ascii')==='RIFF'&&buf.subarray(8,12).toString('ascii')==='WEBP';
}

export function createOcIdentity({db,tx,now,assetDir,audit,getCosmetics,getTitles}){
 db.exec(`CREATE TABLE IF NOT EXISTS resident_oc_bindings(
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  oc_id TEXT NOT NULL UNIQUE REFERENCES oc_profiles(id),
  bound_by TEXT NOT NULL DEFAULT 'admin',
  bound_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS resident_nickname_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  old_nickname TEXT NOT NULL,
  new_nickname TEXT NOT NULL,
  actor TEXT NOT NULL CHECK(actor IN ('resident','admin')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
 );`);

 const avatarDir=resolve(assetDir,'oc-avatars');
 mkdirSync(avatarDir,{recursive:true});

 function hasTable(name){
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 }

 function avatarDiskPath(ocId){
  if(!OC_ID_RE.test(String(ocId||'')))return null;
  const target=resolve(avatarDir,ocId+'.webp');
  if(!target.startsWith(avatarDir+sep))return null;
  return target;
 }

 function avatarUrl(ocId){
  const p=avatarDiskPath(ocId);
  if(!p||!existsSync(p))return null;
  return '/assets/oc-avatars/'+ocId+'.webp?v='+Math.trunc(statSync(p).mtimeMs);
 }

 function avatarFile(filename){
  const name=String(filename||'');
  if(!AVATAR_FILE_RE.test(name))fail(404,'OC 头像不存在');
  const target=resolve(avatarDir,name);
  if(!target.startsWith(avatarDir+sep)||!existsSync(target))fail(404,'OC 头像尚未上传');
  return readFileSync(target);
 }

 function resetAvatarSourceToDefault(userId){
  if(!userId||!hasTable('winter_resident_cosmetics'))return;
  const cols=db.prepare('PRAGMA table_info(winter_resident_cosmetics)').all().map(c=>c.name);
  if(!cols.includes('avatar_source'))return;
  db.prepare("UPDATE winter_resident_cosmetics SET avatar_source='default',updated_at=? WHERE user_id=? AND avatar_source='oc'").run(now(),userId);
 }

 function getBoundOc(userId){
  if(!userId)return null;
  const verified=db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND status='verified'").get(userId);
  if(!verified)return null;
  const row=db.prepare(`SELECT b.oc_id AS id,o.name,o.hidden,b.bound_at AS boundAt,b.updated_at AS updatedAt
   FROM resident_oc_bindings b JOIN oc_profiles o ON o.id=b.oc_id WHERE b.user_id=?`).get(userId);
  if(!row)return null;
  return {
   id:row.id,
   name:row.name,
   hidden:!!row.hidden,
   image:ocPortraitUrl(row.id),
   avatarUrl:avatarUrl(row.id),
   boundAt:row.boundAt,
   updatedAt:row.updatedAt
  };
 }

 function getEquippedTitle(userId,cosEq){
  if(cosEq?.title)return {id:cosEq.title.id,name:cosEq.title.name,plateImage:cosEq.title.plateImage||null};
  const titlesSvc=typeof getTitles==='function'?getTitles():null;
  if(!titlesSvc||!hasTable('resident_equipped_title'))return null;
  const row=db.prepare(`SELECT c.id,c.name
   FROM resident_equipped_title e
   JOIN resident_titles t ON t.user_id=e.user_id AND t.title_id=e.title_id
   JOIN resident_title_catalog c ON c.id=t.title_id
   WHERE e.user_id=? AND t.revoked=0 AND c.enabled=1`).get(userId);
  return row?{id:row.id,name:row.name,plateImage:null}:null;
 }

 function identitySummary(userId){
  const u=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);
  if(!u)return null;
  const verified=!!db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND status='verified'").get(userId);
  const boundOc=verified?getBoundOc(userId):null;
  const cosSvc=typeof getCosmetics==='function'?getCosmetics():null;
  const eq=cosSvc?cosSvc.equippedSummary(userId):null;
  const rawSource=eq?.avatarSource==='oc'?'oc':'default';
  const avatarSource=(rawSource==='oc'&&boundOc?.avatarUrl)?'oc':'default';
  const title=verified?getEquippedTitle(userId,eq):null;
  const avatarFrame=eq?.avatarFrame?{
   productId:eq.avatarFrame.productId,
   name:eq.avatarFrame.name,
   image:eq.avatarFrame.image||null,
   rarity:eq.avatarFrame.rarity||'N'
  }:null;
  const medals=(Array.isArray(eq?.medals)?eq.medals:[]).slice(0,3).map(m=>({
   productId:m.productId,
   name:m.name,
   image:m.image||null,
   rarity:m.rarity||'N'
  }));
  return {
   userId:u.id,
   nickname:u.nickname,
   verified,
   avatarSource,
   avatarUrl:avatarSource==='oc'?boundOc.avatarUrl:null,
   avatarFrame,
   medals,
   title,
   boundOc:boundOc?{
    id:boundOc.id,
    name:boundOc.name,
    image:boundOc.image,
    avatarUrl:boundOc.avatarUrl
   }:null
  };
 }

 function publicIdentity(userId){
  const full=identitySummary(userId);
  if(!full)return null;
  return {
   nickname:full.nickname,
   verified:full.verified,
   avatarSource:full.avatarSource,
   avatarUrl:full.avatarUrl,
   avatarFrame:full.avatarFrame,
   medals:full.medals,
   title:full.title,
   boundOc:full.boundOc?{
    id:full.boundOc.id,
    name:full.boundOc.name,
    avatarUrl:full.boundOc.avatarUrl
   }:null
  };
 }

 function publicIdentityForOc(ocId){
  const row=db.prepare(`SELECT b.user_id AS userId
   FROM resident_oc_bindings b
   JOIN memberships m ON m.user_id=b.user_id AND m.status='verified'
   WHERE b.oc_id=?`).get(ocId);
  if(!row)return null;
  const pub=publicIdentity(row.userId);
  if(!pub)return null;
  return {
   nickname:pub.nickname,
   avatarSource:pub.avatarSource,
   avatarUrl:pub.avatarUrl,
   avatarFrame:pub.avatarFrame,
   medals:pub.medals,
   title:pub.title
  };
 }

 function adminList(){
  const bindings=db.prepare(`SELECT b.user_id AS userId,u.nickname,COALESCE(m.status,'visitor') AS membershipStatus,
   b.oc_id AS ocId,o.name AS ocName,o.hidden AS ocHidden,b.bound_at AS boundAt,b.updated_at AS updatedAt
   FROM resident_oc_bindings b
   JOIN users u ON u.id=b.user_id
   JOIN oc_profiles o ON o.id=b.oc_id
   LEFT JOIN memberships m ON m.user_id=b.user_id
   ORDER BY b.updated_at DESC,b.user_id ASC`).all().map(r=>({
    ...r,
    ocHidden:!!r.ocHidden,
    image:ocPortraitUrl(r.ocId),
    avatarUrl:avatarUrl(r.ocId),
    hasAvatarCrop:!!avatarUrl(r.ocId)
   }));

  const verifiedResidents=db.prepare(`SELECT u.id,u.nickname,b.oc_id AS boundOcId,o.name AS boundOcName
   FROM users u
   JOIN memberships m ON m.user_id=u.id AND m.status='verified'
   LEFT JOIN resident_oc_bindings b ON b.user_id=u.id
   LEFT JOIN oc_profiles o ON o.id=b.oc_id
   ORDER BY u.created_at DESC,u.id ASC`).all();

  const ocs=db.prepare(`SELECT o.id,o.name,o.description,o.sort_order AS sortOrder,o.hidden,o.updated_at AS updatedAt,
   b.user_id AS boundUserId,u.nickname AS boundNickname
   FROM oc_profiles o
   LEFT JOIN resident_oc_bindings b ON b.oc_id=o.id
   LEFT JOIN users u ON u.id=b.user_id
   ORDER BY o.sort_order ASC,o.id ASC`).all().map(o=>({
    ...o,
    hidden:!!o.hidden,
    image:ocPortraitUrl(o.id),
    avatarUrl:avatarUrl(o.id),
    hasAvatarCrop:!!avatarUrl(o.id)
   }));

  return {bindings,verifiedResidents,ocs};
 }

 function bind(body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效的绑定请求');
  if(body.confirmed!==true)fail(400,'请先确认 OC 绑定操作');
  const userId=String(body.userId||'').trim();
  const ocId=String(body.ocId||'').trim();
  const forceReassign=body.forceReassign===true;
  if(!USER_ID_RE.test(userId))fail(400,'岛民编号格式无效');
  if(!OC_ID_RE.test(ocId))fail(400,'OC 编号格式无效');

  return tx(()=>{
   const user=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);
   if(!user)fail(404,'岛民账号不存在');
   const mem=db.prepare('SELECT status FROM memberships WHERE user_id=?').get(userId);
   if(!mem||mem.status!=='verified')fail(403,'仅可为已认证的正式岛民绑定专属 OC');
   const oc=db.prepare('SELECT id,name FROM oc_profiles WHERE id=?').get(ocId);
   if(!oc)fail(404,'目标 OC 不存在');

   const existingOwner=db.prepare('SELECT user_id AS userId FROM resident_oc_bindings WHERE oc_id=?').get(ocId);
   let previousOwnerId=null;
   if(existingOwner&&existingOwner.userId!==userId){
    if(!forceReassign)fail(409,'该 OC 已绑定给其他岛民（'+existingOwner.userId+'），请先解除原绑定或勾选强制调整归属');
    previousOwnerId=existingOwner.userId;
    db.prepare('DELETE FROM resident_oc_bindings WHERE user_id=?').run(previousOwnerId);
    resetAvatarSourceToDefault(previousOwnerId);
   }

   const stamp=now();
   db.prepare(`INSERT INTO resident_oc_bindings(user_id,oc_id,bound_by,bound_at,updated_at)
    VALUES(?,?,'admin',?,?)
    ON CONFLICT(user_id) DO UPDATE SET oc_id=excluded.oc_id,updated_at=excluded.updated_at`)
    .run(userId,ocId,stamp,stamp);

   if(avatarUrl(ocId)){
    const cols=db.prepare('PRAGMA table_info(winter_resident_cosmetics)').all().map(c=>c.name);
    if(cols.includes('avatar_source')){
     db.prepare(`INSERT INTO winter_resident_cosmetics(user_id,avatar_frame_id,medal_id,medal_ids_json,avatar_source,updated_at) VALUES(?,NULL,NULL,'[]','oc',?) ON CONFLICT(user_id) DO UPDATE SET avatar_source='oc',updated_at=excluded.updated_at`).run(userId,stamp);
    }
   }else{
    resetAvatarSourceToDefault(userId);
   }

   audit?.('oc.binding.save',{userId,ocId,previousOwnerId,forceReassign});
   return {
    binding:{userId,nickname:user.nickname,ocId,ocName:oc.name,avatarUrl:avatarUrl(ocId)},
    previousOwnerId,
    identity:identitySummary(userId)
   };
  });
 }

 function unbind(body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效的解绑请求');
  if(body.confirmed!==true)fail(400,'请先确认解除 OC 绑定操作');
  const userId=String(body.userId||'').trim();
  if(!USER_ID_RE.test(userId))fail(400,'岛民编号格式无效');

  return tx(()=>{
   const existing=db.prepare('SELECT oc_id AS ocId FROM resident_oc_bindings WHERE user_id=?').get(userId);
   if(!existing)fail(404,'该岛民当前未绑定专属 OC');
   db.prepare('DELETE FROM resident_oc_bindings WHERE user_id=?').run(userId);
   resetAvatarSourceToDefault(userId);
   audit?.('oc.binding.remove',{userId,ocId:existing.ocId});
   return {unbound:true,userId,ocId:existing.ocId,identity:identitySummary(userId)};
  });
 }

 function saveAvatar(body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效的头像上传数据');
  if(body.confirmed!==true)fail(400,'请先确认上传 OC 头像裁剪图');
  const ocId=String(body.ocId||'').trim();
  if(!OC_ID_RE.test(ocId))fail(400,'OC 编号格式无效');
  const oc=db.prepare('SELECT id,name FROM oc_profiles WHERE id=?').get(ocId);
  if(!oc)fail(404,'目标 OC 不存在');
  const raw=String(body.base64||body.content||'').trim().replace(/^data:image\/webp;base64,/i,'');
  if(!raw||raw.length>5600000)fail(400,'OC 头像裁剪图数据为空或过大');
  const buf=Buffer.from(raw,'base64');
  if(!isWebp(buf))fail(400,'OC 头像裁剪图必须为有效的 WebP 图片（不超过 4MB）');
  const target=avatarDiskPath(ocId);
  const tmp=target+'.tmp-'+Date.now();
  writeFileSync(tmp,buf);
  renameSync(tmp,target);
  const url=avatarUrl(ocId);
  const cols=db.prepare('PRAGMA table_info(winter_resident_cosmetics)').all().map(c=>c.name);
  if(cols.includes('avatar_source')){
   const stamp=now();
   for(const row of db.prepare('SELECT user_id FROM resident_oc_bindings WHERE oc_id=?').all(ocId)){
    db.prepare(`INSERT INTO winter_resident_cosmetics(user_id,avatar_frame_id,medal_id,medal_ids_json,avatar_source,updated_at) VALUES(?,NULL,NULL,'[]','oc',?) ON CONFLICT(user_id) DO UPDATE SET avatar_source='oc',updated_at=excluded.updated_at`).run(row.user_id,stamp);
   }
  }
  audit?.('oc.avatar.upload',{ocId,bytes:buf.length});
  return {ocId,ocName:oc.name,avatarUrl:url,bytes:buf.length};
 }

 function removeAvatar(body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效请求');
  if(body.confirmed!==true)fail(400,'请先确认删除 OC 头像裁剪图');
  const ocId=String(body.ocId||'').trim();
  if(!OC_ID_RE.test(ocId))fail(400,'OC 编号格式无效');
  const oc=db.prepare('SELECT id FROM oc_profiles WHERE id=?').get(ocId);
  if(!oc)fail(404,'目标 OC 不存在');
  const target=avatarDiskPath(ocId);
  if(target&&existsSync(target))unlinkSync(target);
  const owner=db.prepare('SELECT user_id AS userId FROM resident_oc_bindings WHERE oc_id=?').get(ocId);
  if(owner)resetAvatarSourceToDefault(owner.userId);
  audit?.('oc.avatar.delete',{ocId});
  return {ocId,avatarUrl:null};
 }

 const NICKNAME_COOLDOWN_MS=7*86400000;
 function bjDateTime(iso){
  if(!iso)return null;
  const ms=Date.parse(iso);
  if(!Number.isFinite(ms))return null;
  return new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' ')+' 北京时间';
 }
 function validateNickname(raw){
  if(typeof raw!=='string')fail(400,'昵称请填写 1–20 个字符');
  const trimmed=raw.trim();
  const len=Array.from(trimmed).length;
  if(len<1||len>20)fail(400,'昵称请填写 1–20 个字符');
  if(/[\r\n\t\x00-\x1f\x7f]/.test(trimmed))fail(400,'昵称不能包含换行或控制字符');
  return trimmed;
 }

 function nicknamePolicy(userId){
  const last=db.prepare("SELECT created_at AS createdAt FROM resident_nickname_history WHERE user_id=? AND actor='resident' ORDER BY id DESC LIMIT 1").get(userId);
  if(!last){
   return {canChange:true,isFirstChange:true,cooldownDays:7,lastChangedAt:null,nextAvailableAt:null,nextAvailableBeijing:null};
  }
  const nowMs=Date.parse(now());
  const nextMs=Date.parse(last.createdAt)+NICKNAME_COOLDOWN_MS;
  const canChange=nowMs>=nextMs;
  const nextIso=new Date(nextMs).toISOString();
  return {
   canChange,
   isFirstChange:false,
   cooldownDays:7,
   lastChangedAt:last.createdAt,
   nextAvailableAt:canChange?null:nextIso,
   nextAvailableBeijing:canChange?null:bjDateTime(nextIso)
  };
 }

 function changeNickname(userId,body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效请求');
  const nextName=validateNickname(body.nickname);
  return tx(()=>{
   const user=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);
   if(!user)fail(404,'岛民账号不存在');
   if(user.nickname===nextName)fail(400,'新昵称与当前昵称相同，无需重复保存');
   const policy=nicknamePolicy(userId);
   if(!policy.canChange){
    fail(429,`每 7 天可免费修改一次昵称，预计 ${policy.nextAvailableBeijing} 后可再次修改`);
   }
   const stamp=now();
   db.prepare('UPDATE users SET nickname=? WHERE id=?').run(nextName,userId);
   db.prepare("INSERT INTO resident_nickname_history(user_id,old_nickname,new_nickname,actor,reason,created_at) VALUES(?,?,?,'resident','',?)").run(userId,user.nickname,nextName,stamp);
   return {
    userId,
    previousNickname:user.nickname,
    nickname:nextName,
    identity:identitySummary(userId),
    nicknamePolicy:nicknamePolicy(userId)
   };
  });
 }

 function adminChangeNickname(body){
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'请提交有效请求');
  if(body.confirmed!==true)fail(400,'请先勾选确认协助修改昵称');
  const userId=String(body.userId||'').trim();
  if(!USER_ID_RE.test(userId))fail(400,'岛民编号格式无效');
  const nextName=validateNickname(body.nickname);
  const reason=String(body.reason||'').trim();
  if(!reason||reason.length>120)fail(400,'请填写 1–120 字的协助修改原因');
  return tx(()=>{
   const user=db.prepare('SELECT id,nickname FROM users WHERE id=?').get(userId);
   if(!user)fail(404,'岛民账号不存在');
   if(user.nickname===nextName)fail(400,'新昵称与当前昵称相同');
   const stamp=now();
   db.prepare('UPDATE users SET nickname=? WHERE id=?').run(nextName,userId);
   db.prepare("INSERT INTO resident_nickname_history(user_id,old_nickname,new_nickname,actor,reason,created_at) VALUES(?,?,?,'admin',?,?)").run(userId,user.nickname,nextName,reason,stamp);
   audit?.('resident.nickname.admin_update',{userId,oldNickname:user.nickname,newNickname:nextName,reason});
   return {
    userId,
    previousNickname:user.nickname,
    nickname:nextName,
    identity:identitySummary(userId),
    nicknamePolicy:nicknamePolicy(userId)
   };
  });
 }

 function nicknameHistory(userIdFilter=''){
  const uid=String(userIdFilter||'').trim();
  const rows=uid
   ? db.prepare(`SELECT h.id,h.user_id AS userId,u.nickname AS currentNickname,h.old_nickname AS oldNickname,h.new_nickname AS newNickname,h.actor,h.reason,h.created_at AS createdAt
      FROM resident_nickname_history h LEFT JOIN users u ON u.id=h.user_id WHERE h.user_id=? ORDER BY h.id DESC LIMIT 100`).all(uid)
   : db.prepare(`SELECT h.id,h.user_id AS userId,u.nickname AS currentNickname,h.old_nickname AS oldNickname,h.new_nickname AS newNickname,h.actor,h.reason,h.created_at AS createdAt
      FROM resident_nickname_history h LEFT JOIN users u ON u.id=h.user_id ORDER BY h.id DESC LIMIT 100`).all();
  return {items:rows};
 }

 return {
  avatarUrl,
  avatarFile,
  getBoundOc,
  identitySummary,
  publicIdentity,
  publicIdentityForOc,
  nicknamePolicy,
  changeNickname,
  adminChangeNickname,
  nicknameHistory,
  adminList,
  bind,
  unbind,
  saveAvatar,
  removeAvatar
 };
}
