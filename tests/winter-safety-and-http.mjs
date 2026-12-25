import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAccount} from './helpers/membership.cjs';

async function startServer(folder,port,token,extraEnv={}){
 const base='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server/index.mjs'],{
  env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DB_PATH:join(folder,'db.sqlite'),ASSET_DIR:join(folder,'assets'),ADMIN_TOKEN:token,...extraEnv},
  stdio:'ignore'
 });
 for(let i=0;i<100;i++){
  try{if((await fetch(base+'/health')).ok)return {server,base}}catch{}
  await new Promise(r=>setTimeout(r,50));
 }
 server.kill();
 throw Error('server startup failed');
}

async function stopServer(server){
 if(server&&server.exitCode===null){
  const done=new Promise(r=>server.once('exit',r));
  server.kill();
  await done;
 }
}

async function api(base,path,body,auth,status=200){
 const r=await fetch(base+'/api/'+path,{
  method:body!==undefined?'POST':'GET',
  headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(auth?{authorization:'Bearer '+auth}:{})},
  ...(body!==undefined?{body:JSON.stringify(body)}:{})
 });
 const json=await r.json();
 assert.equal(r.status,status,`${path}: ${JSON.stringify(json)}`);
 return json;
}

test('winter operations export, guest FK-safe deletion, theme assets and full festival HTTP flow',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'winter-safety-'));
 const port=60700+Math.floor(Math.random()*500);
 const token='winter-safety-admin-'+'z'.repeat(32);
 let server;
 try{
  const started=await startServer(folder,port,token,{ENABLE_WINTER_COMMERCE:'1',LONG_TERM_OPERATIONS:'1'});
  server=started.server;
  const {base}=started;

  // 1. Verify Winter Pearl static assets, HTML injection, and bespoke standalone winter pages/assets
  const homeHtml=await (await fetch(base+'/')).text();
  assert(homeHtml.includes('/winter-theme.css?v=pearl1'));
  assert(homeHtml.includes('/winter-theme.js?v=pearl1'));
  assert.equal((await fetch(base+'/assets/winter-duo.png')).status,200);
  assert.equal((await fetch(base+'/assets/pearl-flake.svg')).status,200);

  assert.equal((await fetch(base+'/winter-shop.html')).status,403,'winter-shop closed by default');
  await api(base,'admin/site-modules',{id:'winter_shop',state:'open',openAt:null,expectedRevision:0,confirmed:true},token);
  for(const page of ['/winter-checkin.html','/winter-gacha.html','/winter-shop.html']){
   const res=await fetch(base+page);
   assert.equal(res.status,200,page);
   const text=await res.text();
   assert(!text.includes('/winter-theme.css'),page+' must keep isolated bespoke theme');
  }
  for(const asset of [
   '/assets/decor/winter-checkin-scene.webp',
   '/assets/decor/winter-checkin-zhizhi.webp',
   '/assets/decor/winter-checkin-caicai.webp',
   '/assets/winter-gacha/scene.png',
   '/assets/winter-gacha/title.svg',
   '/assets/winter-gacha/toys/bird.png',
   '/assets/winter-gacha/toys/prince.png',
   '/assets/winter-pool/coast.png',
   '/assets/winter-pool/catalog.json',
   '/assets/winter-pool/icons/01.png',
   '/assets/winter-pool/fonts/title.ttf',
   '/assets/winter-pool/fonts/mark.ttf'
  ]){
   assert.equal((await fetch(base+asset)).status,200,asset);
  }
  const manifest=await api(base,'assets-manifest',undefined,null);
  assert.equal(manifest.assets['decor/winter-checkin-scene.webp'],true);
  assert.equal(manifest.assets['decor/winter-checkin-zhizhi.webp'],true);
  assert.equal(manifest.assets['decor/winter-checkin-caicai.webp'],true);
  assert('decor/winter-gacha-scene.webp' in manifest.assets);
  assert('decor/winter-gacha-toy-bird.webp' in manifest.assets);
  assert('decor/winter-pool-coast.webp' in manifest.assets);

  // 2. Register & verify synthetic user
  const u=await api(base,'register',{nickname:'Winter safety',password:'winter-safe-pass-20261223'},null);
  await verifyAccount(base,token,u);

  // 3. Publish gacha & shop product, offer, and open festival around current serverTime
  await api(base,'admin/winter/products/draft',{id:'winter-pin',expectedRevision:0,name:'贝母徽章',description:'合成测试',series:'winter-2026',rarity:'SR',channels:['shop','gacha'],assets:{},confirmed:true},token);
  await api(base,'admin/winter/products/publish',{id:'winter-pin',expectedRevision:1,confirmed:true},token);
  await api(base,'admin/winter/offers/draft',{id:'offer-pin',expectedRevision:0,productId:'winter-pin',priceTenths:100,stock:5,perUserLimit:2,enabled:true,startsAt:null,endsAt:null,confirmed:true},token);
  await api(base,'admin/winter/offers/publish',{id:'offer-pin',expectedRevision:1,confirmed:true},token);

  const fest=await api(base,'admin/winter/festival',undefined,token);
  const nowMs=Date.parse(fest.serverTime);
  const bjToday=new Date(nowMs+28800000).toISOString().slice(0,10);
  const startIso=new Date(bjToday+'T00:00:00+08:00').toISOString();
  const endIso=new Date(Date.parse(startIso)+7*86400000).toISOString();
  const rewards=[100,50,50,50,50,50,150].map((coins,i)=>({coins,tickets:i===0?2:i%2}));
  await api(base,'admin/winter/festival',{
   theme:'pearl',enabled:true,fx:true,start:startIso,end:endIso,
   thresholds:[0,1,2,3],manual:0,rewards,pool:[{id:'winter-pin',weight:10000}],
   revision:fest.revision,confirmed:true
  },token);

  // 4. Exercise wish, checkin/stamp dedup, gacha roll, and shop purchase
  await api(base,'winter/wish',{message:'祝2026冬日庆典顺利上线'},u.token);
  const stampRes=await api(base,'winter/stamp',{},u.token);
  assert.equal(stampRes.coins,100);
  assert.equal(stampRes.tickets,2);
  // Legacy /api/checkin & /checkin.html are closed (410) in winter mode; coins stay exact
  const oldChkRes=await fetch(`${base}/api/checkin`,{method:'POST',headers:{Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:'{}'});
  assert.equal(oldChkRes.status,410);
  const oldPageRes=await fetch(`${base}/checkin.html`);
  assert.equal(oldPageRes.status,410);
  const meAfterCheckin=await api(base,'me',undefined,u.token);
  assert.equal(meAfterCheckin.coins,150);

  const view=await api(base,'winter/festival',undefined,null);
  assert.equal(view.active,true);
  assert.equal(view.pearl,true);

  const rollRes=await api(base,'winter/roll',{requestId:'roll-safe-001',revision:view.revision},u.token);
  assert.equal(rollRes.id,'winter-pin');
  assert.equal(rollRes.free,true);
  const rollReplay=await api(base,'winter/roll',{requestId:'roll-safe-001',revision:view.revision},u.token);
  assert.equal(rollReplay.already,true);
  const rollPaid=await api(base,'winter/roll',{requestId:'roll-safe-002',revision:view.revision},u.token);
  assert.equal(rollPaid.free,false);

  const quote=await api(base,'winter/shop/quote',{offerId:'offer-pin',quantity:1},u.token);
  await api(base,'winter/shop/buy',{...quote,requestId:'order-safe-001'},u.token);

  // 5. Verify operations JSON export includes all 11 winter_* tables
  const exported=await api(base,'admin/export',undefined,token);
  assert.equal(exported.data.winterSettings.length,1);
  assert.equal(exported.data.winterProducts.length,1);
  assert.equal(exported.data.winterOffers.length,1);
  assert.equal(exported.data.winterInventory.length,1);
  assert.equal(exported.data.winterOrders.length,1);
  assert.equal(exported.data.winterMovements.length,3);
  assert.equal(exported.data.winterTicketLedger.length,2);
  assert.equal(exported.data.winterWishes.length,1);
  assert.equal(exported.data.winterStamps.length,1);
  assert.equal(exported.data.winterRolls.length,2);
  assert.equal(exported.data.winterFreeRolls.length,1);

  // 6. Revoke membership so user becomes deletable as a guest, then preview & delete cleanly (no FK failure)
  await api(base,'admin/memberships/review',{userId:u.id,action:'revoke',confirmed:true,verificationCode:meAfterCheckin.membership.verificationCode,note:'synthetic cleanup test'},token);
  const preview=await api(base,'admin/visitors/preview-delete',{ids:[u.id]},token);
  assert.equal(preview.counts.winterWishes,1);
  assert.equal(preview.counts.winterStamps,1);
  assert.equal(preview.counts.winterRolls,2);
  assert.equal(preview.counts.winterFreeRolls,1);
  assert.equal(preview.counts.winterInventory,1);
  assert.equal(preview.counts.winterOrders,1);
  assert.equal(preview.counts.winterTickets,2);

  const del=await api(base,'admin/visitors/delete',{token:preview.token,confirm:'确认删除所选游客'},token);
  assert.equal(del.deleted,1);
 }finally{
  await stopServer(server);
  rmSync(folder,{recursive:true,force:true});
 }
});

test('export, guest deletion and standalone winter pages remain gated when ENABLE_WINTER_COMMERCE is off',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'winter-off-safety-'));
 const port=61300+Math.floor(Math.random()*500);
 const token='winter-off-admin-'+'y'.repeat(32);
 let server;
 try{
  const started=await startServer(folder,port,token,{ENABLE_WINTER_COMMERCE:'0'});
  server=started.server;
  const {base}=started;

  for(const page of ['/winter-checkin.html','/winter-gacha.html','/winter-shop.html']){
   assert.equal((await fetch(base+page)).status,404,page+' must be gated when off');
  }
  const u=await api(base,'register',{nickname:'Normal visitor',password:'normal-safe-pass-20261223'},null);
  const exported=await api(base,'admin/export',undefined,token);
  assert.deepEqual(exported.data.winterOrders,[]);
  assert.deepEqual(exported.data.winterWishes,[]);

  const preview=await api(base,'admin/visitors/preview-delete',{ids:[u.id],unAppliedOnly:true},token);
  assert.equal(preview.counts.winterOrders,0);
  const del=await api(base,'admin/visitors/delete',{token:preview.token,confirm:'确认删除所选游客'},token);
  assert.equal(del.deleted,1);
 }finally{
  await stopServer(server);
  rmSync(folder,{recursive:true,force:true});
 }
});
