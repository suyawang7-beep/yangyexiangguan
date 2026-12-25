import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';

const ADMIN_TOKEN='oc-identity-admin-token-0123456789abcdef';
const WEBP_BYTES=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const WEBP_B64=WEBP_BYTES.toString('base64');

async function startServer(folder,port){
 const child=spawn(process.execPath,['server/index.mjs'],{
  env:{
   ...process.env,
   HOST:'127.0.0.1',
   PORT:String(port),
   DB_PATH:join(folder,'island.sqlite'),
   ASSET_DIR:join(folder,'assets'),
   ADMIN_TOKEN,
   ENABLE_WINTER_COMMERCE:'1',
   LONG_TERM_OPERATIONS:'1'
  },
  stdio:'pipe'
 });
 let err='';
 child.stderr.on('data',d=>{err+=d.toString()});
 const base=`http://127.0.0.1:${port}`;
 for(let i=0;i<60;i++){
  try{const r=await fetch(`${base}/health`);if(r.ok)return {child,base,dbPath:join(folder,'island.sqlite'),assetDir:join(folder,'assets')}}catch{}
  await new Promise(r=>setTimeout(r,100));
 }
 child.kill();
 throw Error('server failed to start: '+err);
}

async function api(base,path,opts={}){
 const headers={'content-type':'application/json'};
 if(opts.admin)headers.authorization='Bearer '+ADMIN_TOKEN;
 if(opts.token)headers.authorization='Bearer '+opts.token;
 const r=await fetch(base+path,{
  method:opts.body!==undefined?'POST':'GET',
  headers,
  ...(opts.body!==undefined?{body:JSON.stringify(opts.body)}:{})
 });
 const text=await r.text();
 let json=null;
 try{json=JSON.parse(text)}catch{}
 return {status:r.status,json,text,headers:r.headers};
}

test('OC binding, independent avatar crop, 3-medal + title identity sync, and strict anonymous privacy',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'buzhi-oc-identity-'));
 const port=16100+Math.floor(Math.random()*500);
 const {child,base,dbPath}=await startServer(folder,port);
 try{
  // 1. Register two users: Alice (same nickname as OC to verify NO auto-binding!) and Bob (unverified)
  const regA=await api(base,'/api/register',{body:{nickname:'星海小鹿',password:'password-alice-1234'}});
  assert.equal(regA.status,200);
  const alice=regA.json;

  const regB=await api(base,'/api/register',{body:{nickname:'海风旅人',password:'password-bob-12345'}});
  assert.equal(regB.status,200);
  const bob=regB.json;

  // Create a custom OC named exactly like Alice to prove zero auto-binding by nickname
  const ocSave=await api(base,'/api/admin/oc',{admin:true,body:{id:'oc-starlight01',name:'星海小鹿',description:'回廊原立绘角色',sortOrder:10,hidden:false}});
  assert.equal(ocSave.status,200);

  // Check Alice has NO auto-bound OC
  const meBefore=await api(base,'/api/me',{token:alice.token});
  assert.equal(meBefore.status,200);
  assert.equal(meBefore.json.identity.boundOc,null);
  assert.equal(meBefore.json.identity.avatarSource,'default');

  // Verify Alice via membership apply + approve; keep Bob unverified first
  const applyA=await api(base,'/api/membership/apply',{token:alice.token,body:{douyinId:'dy_alice_01',note:'正式岛民申请'}});
  assert.equal(applyA.status,200,JSON.stringify(applyA.json));
  const approveA=await api(base,'/api/admin/memberships/review',{admin:true,body:{userId:alice.id,action:'approve',verificationCode:applyA.json.verificationCode,note:'ok',confirmed:true}});
  assert.equal(approveA.status,200,JSON.stringify(approveA.json));

  // 2. Binding guards:
  // Unverified Bob cannot be bound (403)
  const bindBobUnverified=await api(base,'/api/admin/oc/bind',{admin:true,body:{userId:bob.id,ocId:'oc-starlight01',confirmed:true}});
  assert.equal(bindBobUnverified.status,403);

  // Resident cannot self-bind via admin endpoint (403)
  const selfBind=await api(base,'/api/admin/oc/bind',{token:alice.token,body:{userId:alice.id,ocId:'oc-starlight01',confirmed:true}});
  assert.equal(selfBind.status,403);

  // Admin binds verified Alice to oc-starlight01
  const bindA=await api(base,'/api/admin/oc/bind',{admin:true,body:{userId:alice.id,ocId:'oc-starlight01',confirmed:true}});
  assert.equal(bindA.status,200,JSON.stringify(bindA.json));
  assert.equal(bindA.json.binding.ocId,'oc-starlight01');

  // Verify Bob too, then attempt conflicting bind without forceReassign -> 409
  const applyB=await api(base,'/api/membership/apply',{token:bob.token,body:{douyinId:'dy_bob_02',note:'Bob 申请'}});
  assert.equal(applyB.status,200);
  const approveB=await api(base,'/api/admin/memberships/review',{admin:true,body:{userId:bob.id,action:'approve',verificationCode:applyB.json.verificationCode,note:'ok',confirmed:true}});
  assert.equal(approveB.status,200);
  const conflictBind=await api(base,'/api/admin/oc/bind',{admin:true,body:{userId:bob.id,ocId:'oc-starlight01',confirmed:true}});
  assert.equal(conflictBind.status,409);

  // Alice cannot switch to 'oc' avatar before crop is uploaded (400)
  const noCropSwitch=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'avatar_source',source:'oc'}});
  assert.equal(noCropSwitch.status,400);

  // 3. Independent OC avatar crop upload (rejects invalid bytes, accepts valid WebP, leaves original portrait intact)
  const badAvatar=await api(base,'/api/admin/oc/avatar',{admin:true,body:{ocId:'oc-starlight01',base64:Buffer.from('not-a-webp').toString('base64'),confirmed:true}});
  assert.equal(badAvatar.status,400);

  const goodAvatar=await api(base,'/api/admin/oc/avatar',{admin:true,body:{ocId:'oc-starlight01',base64:WEBP_B64,confirmed:true}});
  assert.equal(goodAvatar.status,200);
  assert.match(goodAvatar.json.avatarUrl,/^\/assets\/oc-avatars\/oc-starlight01\.webp\?v=\d+$/);

  const avRes=await fetch(base+goodAvatar.json.avatarUrl);
  assert.equal(avRes.status,200);
  assert.equal(avRes.headers.get('content-type'),'image/webp');
  assert.equal(avRes.headers.get('x-content-type-options'),'nosniff');
  assert.equal(existsSync(join(folder,'assets','oc','oc-starlight01.webp')),false,'original portrait slot untouched by avatar crop');

  // 4. Create 1 avatar_frame + 4 medals, grant all to Alice in winter_inventory, and grant 1 title
  const artRes=await api(base,'/api/admin/souvenir-assets/save',{admin:true,body:{itemName:'frame1',description:'头像框测试素材',license:'不吱岛官方原创素材',base64:WEBP_B64,expectedRevision:0,confirmed:true}});
  assert.equal(artRes.status,200,JSON.stringify(artRes.json));
  const artUrl=artRes.json.url;

  async function createAndPublish(id,name,kind){
   const d=await api(base,'/api/admin/winter/products/draft',{admin:true,body:{id,name,description:name,series:'winter-2026',rarity:'SR',kind,channels:['gacha'],assets:{front:artUrl},expectedRevision:0,confirmed:true}});
   assert.equal(d.status,200,JSON.stringify(d.json));
   const p=await api(base,'/api/admin/winter/products/publish',{admin:true,body:{id,confirmed:true,expectedRevision:1}});
   assert.equal(p.status,200,JSON.stringify(p.json));
  }
  await createAndPublish('frame-snow','霜花头像框','avatar_frame');
  await createAndPublish('medal-1','星光勋章一','medal');
  await createAndPublish('medal-2','星光勋章二','medal');
  await createAndPublish('medal-3','星光勋章三','medal');
  await createAndPublish('medal-4','星光勋章四','medal');

  // Grant items to Alice directly in winter_inventory (simulating unlocked drops)
  const db=new DatabaseSync(dbPath);
  const ts=new Date().toISOString();
  for(const pid of ['frame-snow','medal-1','medal-2','medal-3','medal-4']){
   db.prepare('INSERT INTO winter_inventory(user_id,product_id,quantity,first_at) VALUES(?,?,1,?)').run(alice.id,pid,ts);
  }
  db.close();

  // Grant a title via admin API
  const grantTitle=await api(base,'/api/admin/titles/change',{admin:true,body:{requestId:'req-title-alice-001',userId:alice.id,titleId:'resident',action:'grant',reason:'测试授予称号',confirmed:true}});
  assert.equal(grantTitle.status,200);

  // Alice switches to OC avatar, equips frame, tries 4 medals (rejected 400), equips 3 medals, equips 1 title
  const eqAv=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'avatar_source',source:'oc'}});
  assert.equal(eqAv.status,200);
  assert.equal(eqAv.json.identity.avatarSource,'oc');
  assert.equal(eqAv.json.identity.avatarUrl,goodAvatar.json.avatarUrl);

  const eqFrame=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'avatar_frame',productId:'frame-snow'}});
  assert.equal(eqFrame.status,200);

  const eqFour=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'medals',productIds:['medal-1','medal-2','medal-3','medal-4']}});
  assert.equal(eqFour.status,400);

  const eqThree=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'medals',productIds:['medal-1','medal-2','medal-3']}});
  assert.equal(eqThree.status,200);
  assert.equal(eqThree.json.identity.medals.length,3);

  const eqTitle=await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'title',titleId:'resident'}});
  assert.equal(eqTitle.status,200);
  assert.equal(eqTitle.json.identity.title?.id,'resident');

  // 5. Post one real-name message and wait/insert one anonymous message for Alice
  const msgReal=await api(base,'/api/messages',{token:alice.token,body:{body:'实名留言测试！',anonymous:false}});
  assert.equal(msgReal.status,200);
  // Insert anonymous message directly to avoid 60s rate limit in test
  const db2=new DatabaseSync(dbPath);
  db2.prepare('INSERT INTO island_messages(user_id,body,anonymous,created_at) VALUES(?,?,1,?)').run(alice.id,'匿名秘密心事！',new Date().toISOString());
  db2.close();

  // 6. Verify unified server identity across all 5 surfaces
  const me=await api(base,'/api/me',{token:alice.token});
  const pass=await api(base,'/api/winter/passport',{token:alice.token});
  const msgs=await api(base,'/api/messages');
  const ocs=await api(base,'/api/oc');

  assert.equal(me.status,200);
  assert.equal(pass.status,200);
  assert.equal(msgs.status,200);
  assert.equal(ocs.status,200);

  // Surface 1 & 2: /api/me & /api/winter/passport match identically
  assert.deepEqual(me.json.identity,pass.json.identity);
  assert.equal(me.json.identity.avatarSource,'oc');
  assert.equal(me.json.identity.avatarFrame.productId,'frame-snow');
  assert.deepEqual(me.json.identity.medals.map(m=>m.productId),['medal-1','medal-2','medal-3']);
  assert.equal(me.json.identity.title.id,'resident');
  assert.equal(me.json.identity.boundOc.id,'oc-starlight01');

  // Surface 3: /api/messages (non-anonymous shows full identity without userId; anonymous leaks NOTHING!)
  const realMsg=msgs.json.items.find(m=>m.body==='实名留言测试！');
  const anonMsg=msgs.json.items.find(m=>m.body==='匿名秘密心事！');
  assert.ok(realMsg&&anonMsg);
  assert.equal(realMsg.anonymous,false);
  assert.equal(realMsg.identity.avatarSource,'oc');
  assert.equal(realMsg.identity.avatarUrl,goodAvatar.json.avatarUrl);
  assert.equal(realMsg.identity.avatarFrame.productId,'frame-snow');
  assert.equal(realMsg.identity.medals.length,3);
  assert.equal(realMsg.identity.title.id,'resident');
  assert.equal('userId' in realMsg.identity,false,'public message must not leak userId');

  // Strict anonymous privacy assertion
  assert.equal(anonMsg.anonymous,true);
  assert.equal(anonMsg.author,'匿名岛民');
  assert.equal(anonMsg.identity,null);
  const anonSerialized=JSON.stringify(anonMsg);
  for(const forbidden of [alice.id,'星海小鹿','oc-starlight01','oc-avatars','frame-snow','medal-1','海风常驻居民']){
   assert.equal(anonSerialized.includes(forbidden),false,'anonymous message leaked: '+forbidden);
  }

  // Surface 5: /api/oc preserves original portrait image AND exposes public residentIdentity
  const ocEntry=ocs.json.find(o=>o.id==='oc-starlight01');
  assert.ok(ocEntry);
  assert.equal(ocEntry.image,'/assets/oc/oc-starlight01.webp','original portrait URL preserved');
  assert.equal(ocEntry.avatarUrl,goodAvatar.json.avatarUrl);
  assert.equal(ocEntry.residentIdentity.nickname,'星海小鹿');
  assert.equal(ocEntry.residentIdentity.avatarSource,'oc');
  assert.equal(ocEntry.residentIdentity.avatarFrame.productId,'frame-snow');
  assert.equal(ocEntry.residentIdentity.medals.length,3);
  assert.equal(ocEntry.residentIdentity.title.id,'resident');

  // 7. Live sync check: Alice changes to default avatar, 1 medal, no title -> all surfaces reflect immediately
  await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'avatar_source',source:'default'}});
  await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'medals',productIds:['medal-2']}});
  await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'title',titleId:null}});

  const me2=await api(base,'/api/me',{token:alice.token});
  const pass2=await api(base,'/api/winter/passport',{token:alice.token});
  const msgs2=await api(base,'/api/messages');
  const ocs2=await api(base,'/api/oc');
  assert.equal(me2.json.identity.avatarSource,'default');
  assert.equal(me2.json.identity.avatarUrl,null);
  assert.deepEqual(me2.json.identity.medals.map(m=>m.productId),['medal-2']);
  assert.equal(me2.json.identity.title,null);
  assert.deepEqual(pass2.json.identity,me2.json.identity);
  assert.equal(msgs2.json.items.find(m=>m.body==='实名留言测试！').identity.avatarSource,'default');
  assert.equal(ocs2.json.find(o=>o.id==='oc-starlight01').residentIdentity.medals.length,1);

  // 8. Admin unbind resets boundOc and avatarSource
  await api(base,'/api/winter/cosmetics/equip',{token:alice.token,body:{slot:'avatar_source',source:'oc'}});
  const unbindRes=await api(base,'/api/admin/oc/unbind',{admin:true,body:{userId:alice.id,confirmed:true}});
  assert.equal(unbindRes.status,200);
  assert.equal(unbindRes.json.identity.boundOc,null);
  assert.equal(unbindRes.json.identity.avatarSource,'default');
  const ocs3=await api(base,'/api/oc');
  assert.equal(ocs3.json.find(o=>o.id==='oc-starlight01').residentIdentity,null);
 }finally{
  child.kill();
  rmSync(folder,{recursive:true,force:true});
 }
});
