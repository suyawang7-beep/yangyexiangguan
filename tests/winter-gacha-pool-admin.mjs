import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';

const ADMIN_TOKEN='gacha-pool-admin-token-0123456789abcdef';
const WEBP_B64=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64').toString('base64');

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
  try{if((await fetch(`${base}/health`)).ok)return {child,base,dbPath:join(folder,'island.sqlite'),assetDir:join(folder,'assets')}}catch{}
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
 const json=await r.json().catch(()=>null);
 return {status:r.status,json};
}

test('Dedicated gacha pool admin: upload frame & title, isolated pool draft/publish, auto-match toy GO, roll & equip, disable preserves inventory',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'buzhi-gacha-pool-'));
 const port=16600+Math.floor(Math.random()*300);
 const {child,base,dbPath,assetDir}=await startServer(folder,port);
 try{
  // 1. Register & verify resident
  const reg=await api(base,'/api/register',{body:{nickname:'星雪岛民',password:'password-pool-12345'}});
  assert.equal(reg.status,200);
  const user=reg.json;
  const app=await api(base,'/api/membership/apply',{token:user.token,body:{douyinId:'dy_pool_e2e',note:'ok'}});
  assert.equal(app.status,200);
  const rev=await api(base,'/api/admin/memberships/review',{admin:true,body:{userId:user.id,action:'approve',verificationCode:app.json.verificationCode,note:'ok',confirmed:true}});
  assert.equal(rev.status,200);

  // 2. Enable festival with custom homeMode='pearl', standard Dec 25-31 window & 200+8 rewards
  const initFest=await api(base,'/api/admin/winter/festival',{admin:true});
  const baseCfg=initFest.json.config;
  const savedFest=await api(base,'/api/admin/winter/festival',{admin:true,body:{...baseCfg,enabled:true,homeMode:'pearl',theme:'pearl',confirmed:true,revision:baseCfg.revision}});
  assert.equal(savedFest.status,200);

  // 3. Upload transparent avatar frame art & horizontal title plate art
  const upFrame=await api(base,'/api/admin/souvenir-assets/save',{admin:true,body:{itemName:'snow-frame',description:'雪花头像框',license:'不吱岛官方素材',base64:WEBP_B64,expectedRevision:0,confirmed:true}});
  assert.equal(upFrame.status,200);
  const frameUrl=(upFrame.json.items||[]).find(x=>x.itemName==='snow-frame')?.imageUrl;
  assert.ok(frameUrl,'frameUrl present');

  const upPlate=await api(base,'/api/admin/souvenir-assets/save',{admin:true,body:{itemName:'snow-title-plate',description:'初雪头衔底板',license:'不吱岛官方素材',base64:WEBP_B64,expectedRevision:0,confirmed:true}});
  assert.equal(upPlate.status,200);
  const plateUrl=(upPlate.json.items||[]).find(x=>x.itemName==='snow-title-plate')?.imageUrl;
  assert.ok(plateUrl,'plateUrl present');

  // 4. Create & publish avatar_frame prize and title prize (with plate image)
  const d1=await api(base,'/api/admin/winter/products/draft',{admin:true,body:{
   id:'winter-frame-ice',name:'冰晶星光头像框',description:'透明底头像框',series:'winter-2026',rarity:'SSR',kind:'avatar_frame',sortOrder:1,channels:['gacha'],assets:{front:frameUrl},expectedRevision:0,confirmed:true
  }});
  assert.equal(d1.status,200);
  assert.equal((await api(base,'/api/admin/winter/products/publish',{admin:true,body:{id:'winter-frame-ice',expectedRevision:1,confirmed:true}})).status,200);

  const d2=await api(base,'/api/admin/winter/products/draft',{admin:true,body:{
   id:'winter-title-frost',name:'初雪守望者',description:'限定横板头衔',series:'winter-2026',rarity:'SR',kind:'title',sortOrder:2,channels:['gacha'],assets:{front:plateUrl},expectedRevision:0,confirmed:true
  }});
  assert.equal(d2.status,200);
  assert.equal((await api(base,'/api/admin/winter/products/publish',{admin:true,body:{id:'winter-title-frost',expectedRevision:1,confirmed:true}})).status,200);

  // 5. Save pool DRAFT with incomplete probability (60%) -> allowed (200), publish with 60% -> rejected (400)
  const p0=await api(base,'/api/admin/winter/pool',{admin:true});
  assert.equal(p0.status,200);
  const draftRes=await api(base,'/api/admin/winter/pool/draft',{admin:true,body:{
   pool:[{id:'winter-frame-ice',weight:6000,stock:50,toy:null}],
   revision:p0.json.revision,confirmed:true
  }});
  assert.equal(draftRes.status,200);

  const badPub=await api(base,'/api/admin/winter/pool/publish',{admin:true,body:{
   pool:[{id:'winter-frame-ice',weight:6000,stock:50,toy:null}],
   revision:draftRes.json.revision,confirmed:true
  }});
  assert.equal(badPub.status,400);

  // 6. Publish pool with 100% probability and auto-match toy (toy: null) -> succeeds!
  const goodPub=await api(base,'/api/admin/winter/pool/publish',{admin:true,body:{
   pool:[
    {id:'winter-frame-ice',weight:10000,stock:50,toy:null}
   ],
   revision:draftRes.json.revision,confirmed:true
  }});
  assert.equal(goodPub.status,200,JSON.stringify(goodPub.json));

  // Verify festival start, end, rewards, homeMode, theme, enabled were NOT overwritten!
  const afterFest=await api(base,'/api/admin/winter/festival',{admin:true});
  assert.equal(afterFest.json.config.start,savedFest.json.start);
  assert.equal(afterFest.json.config.end,savedFest.json.end);
  assert.deepEqual(afterFest.json.config.rewards,savedFest.json.rewards);
  assert.equal(afterFest.json.config.homeMode,'pearl');
  assert.equal(afterFest.json.config.theme,'pearl');
  assert.equal(afterFest.json.config.enabled,true);

  // 6b. Saving general festival settings (without pool field) MUST preserve published pool and keep gachaOpen:true
  const festBeforeSave=await api(base,'/api/admin/winter/festival',{admin:true});
  const {pool:_omitPool,poolDraft:_omitDraft,...generalOnly}=festBeforeSave.json.config;
  const saveGeneral=await api(base,'/api/admin/winter/festival',{admin:true,body:{...generalOnly,liveLabel:'冬日直播测试',revision:festBeforeSave.json.config.revision,confirmed:true}});
  assert.equal(saveGeneral.status,200,JSON.stringify(saveGeneral.json));
  assert.equal(saveGeneral.json.pool.length,1,'saving festival settings must never wipe published pool');
  const pubCheck=await api(base,'/api/winter/festival');
  assert.equal(pubCheck.json.gachaOpen,true,'gachaOpen must stay true after saving general settings');
  assert.equal(pubCheck.json.pool.length,1,'public pool must stay populated after saving general settings');
  goodPub.json.revision=saveGeneral.json.revision;

  // 7. Launch gate verify-winter-launch-config.mjs MUST pass (GO) with auto-match toy (toy: null)!
  const gateOut=execFileSync(process.execPath,['tools/verify-winter-launch-config.mjs','--db',dbPath,'--assets',assetDir,'--require-enabled'],{encoding:'utf8'});
  const gateJson=JSON.parse(gateOut);
  assert.equal(gateJson.verdict,'GO',gateOut);

  // 8. Resident rolls gacha (daily free roll!) -> wins winter-frame-ice -> auto-unlocked -> equips in personal center!
  const roll1=await api(base,'/api/winter/roll',{token:user.token,body:{requestId:'e2e-roll-frame-001',revision:goodPub.json.revision}});
  assert.equal(roll1.status,200,JSON.stringify(roll1.json));
  assert.equal(roll1.json.id,'winter-frame-ice');
  assert.equal(roll1.json.newlyUnlocked,true);

  const eqFrame=await api(base,'/api/winter/cosmetics/equip',{token:user.token,body:{slot:'avatar_frame',productId:'winter-frame-ice'}});
  assert.equal(eqFrame.status,200);
  assert.equal(eqFrame.json.identity.avatarFrame?.productId,'winter-frame-ice');

  // 9. Switch pool to 100% title prize, grant 1 ticket, roll & equip gacha title with plateImage!
  const pubTitle=await api(base,'/api/admin/winter/pool/publish',{admin:true,body:{
   pool:[{id:'winter-title-frost',weight:10000,stock:null,toy:null}],
   revision:goodPub.json.revision,confirmed:true
  }});
  assert.equal(pubTitle.status,200);
  const gr=await api(base,'/api/admin/winter/tickets/grant',{admin:true,body:{userId:user.id,amount:1,reason:'测试发券',requestId:'grant-tk-e2e-001',confirmed:true}});
  assert.equal(gr.status,200,JSON.stringify(gr.json));
  const roll2=await api(base,'/api/winter/roll',{token:user.token,body:{requestId:'e2e-roll-title-002',revision:pubTitle.json.revision}});
  assert.equal(roll2.status,200,JSON.stringify(roll2.json));
  assert.equal(roll2.json.id,'winter-title-frost');
  assert.equal(roll2.json.newlyUnlocked,true);

  const eqTitle=await api(base,'/api/winter/cosmetics/equip',{token:user.token,body:{slot:'title',titleId:'prod:winter-title-frost'}});
  assert.equal(eqTitle.status,200,JSON.stringify(eqTitle.json));
  assert.equal(eqTitle.json.identity.title?.name,'初雪守望者');
  assert.equal(eqTitle.json.identity.title?.plateImage,plateUrl);

  // 10. Disabling winter-frame-ice preserves resident's inventory & equipped frame, while blocking it from new pool publish!
  const disDraft=await api(base,'/api/admin/winter/products/draft',{admin:true,body:{
   id:'winter-frame-ice',name:'冰晶星光头像框',description:'透明底头像框',series:'winter-2026',rarity:'SSR',kind:'avatar_frame',sortOrder:1,disabled:true,channels:['gacha'],assets:{front:frameUrl},expectedRevision:2,confirmed:true
  }});
  assert.equal(disDraft.status,200);
  assert.equal((await api(base,'/api/admin/winter/products/publish',{admin:true,body:{id:'winter-frame-ice',expectedRevision:3,confirmed:true}})).status,200);

  const meAfterDisable=await api(base,'/api/me',{token:user.token});
  assert.equal(meAfterDisable.json.identity.avatarFrame?.productId,'winter-frame-ice','disabling prize must preserve resident ownership');

  const blockedPub=await api(base,'/api/admin/winter/pool/publish',{admin:true,body:{
   pool:[{id:'winter-frame-ice',weight:10000,stock:50,toy:null}],
   revision:pubTitle.json.revision,confirmed:true
  }});
  assert.equal(blockedPub.status,400,'disabled prize cannot be published into active pool');
 }finally{
  if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill()});
  rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
