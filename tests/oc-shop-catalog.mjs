import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAccount} from './helpers/membership.cjs';

test('OC shop catalog is isolated from winter gacha and live prank gacha',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'oc-shop-isolation-'));
 const port=61700+Math.floor(Math.random()*400);
 const base='http://127.0.0.1:'+port;
 const token='oc-shop-isolation-admin-'+'x'.repeat(32);
 const dbFile=join(folder,'db.sqlite');
 let server;
 const stop=async()=>{if(server&&server.exitCode===null){const p=new Promise(r=>server.once('exit',r));server.kill();await p}};
 const start=async()=>{
  server=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DB_PATH:dbFile,ASSET_DIR:join(folder,'assets'),ADMIN_TOKEN:token,ENABLE_WINTER_COMMERCE:'1'},stdio:'ignore'});
  for(let i=0;i<120;i++){try{if((await fetch(base+'/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,50))}
  throw Error('startup failed');
 };
 const api=async(path,body=(null),auth=token,status=200)=>{
  const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const json=await r.json();
  assert.equal(r.status,status,path+' → '+JSON.stringify(json));
  return json;
 };
 const openModule=async id=>{const mods=await api('admin/site-modules');const m=mods.items.find(x=>x.id===id);assert.ok(m);await api('admin/site-modules',{id,state:'open',openAt:null,expectedRevision:m.revision,confirmed:true})};
 const item=(overrides={})=>({
  name:'菜菜雪日透扇',description:'岛民原创 OC 菜菜 · 雪日透扇',categoryId:'fan',ocIds:['oc-official-caicai'],
  kind:'souvenir',fulfillment:'virtual',grantAmount:1,rarity:'SR',series:'2026 冬日 OC 周边',
  edition:'limited',editionLabel:'2026 冬日限定',notes:'虚拟收藏品，购买后进入个人收藏。',sortOrder:10,assets:{},...overrides
 });
 const draftOffer=async(body)=>{const res=await api('admin/winter/offers/draft',{...body,confirmed:true,expectedRevision:0});return res.offers.find(o=>o.id===body.id)};
 const publishOffer=async(id,rev)=>{const res=await api('admin/winter/offers/publish',{id,expectedRevision:rev,confirmed:true});return res.offers.find(o=>o.id===id)};
 try{
  await start();
  await openModule('winter_shop');
  const a=await api('register',{nickname:'OC商店验收甲',password:'OcShopIsolationA2026!'},null);
  const b=await api('register',{nickname:'OC商店验收乙',password:'OcShopIsolationB2026!'},null);
  await verifyAccount(base,token,a);await verifyAccount(base,token,b);
  const db=new DatabaseSync(dbFile);
  for(const u of [a,b])db.prepare('INSERT INTO ledger(user_id,amount,reason,created_at) VALUES(?,?,\'OC商店隔离验收金币\',?)').run(u.id,100000,new Date().toISOString());
  db.close();

  // Admin-configurable shop categories and real-OC validation.
  await api('admin/winter/shop/categories/save',{id:'acrylic',name:'亚克力',sortOrder:70,enabled:true,expectedRevision:0,confirmed:true});
  let shop0=await api('winter/shop/catalog',null,null);
  assert.ok(shop0.categories.some(c=>c.id==='acrylic'),'admin category is exposed to storefront filters');
  await api('admin/winter/offers/draft',{id:'oc-offer-bad-oc',productId:'oc-shop-bad-oc',priceTenths:100,stock:1,perUserLimit:1,enabled:true,startsAt:null,endsAt:null,item:item({ocIds:['oc-does-not-exist']}),expectedRevision:0,confirmed:true},token,400);
  await api('admin/winter/offers/draft',{id:'oc-offer-bad-kind',productId:'oc-shop-bad-kind',priceTenths:100,stock:1,perUserLimit:1,enabled:true,startsAt:null,endsAt:null,item:item({kind:'coins'}),expectedRevision:0,confirmed:true},token,400);

  // 1) A shop listing has its own published snapshot and works even when its master item is unpublished/disabled.
  const offer1=await draftOffer({id:'oc-offer-fan-1',productId:'oc-shop-fan-1',priceTenths:520,stock:2,perUserLimit:1,enabled:true,startsAt:null,endsAt:null,item:item({ocIds:['oc-official-caicai','oc-official-zhizhi']})});
  await publishOffer('oc-offer-fan-1',offer1.revision);
  let shop=await api('winter/shop/catalog',null,null);
  assert.equal(shop.items.length,1,'new shop item is listed');
  assert.equal(shop.items[0].name,'菜菜雪日透扇');
  assert.deepEqual(shop.items[0].ocIds,['oc-official-caicai','oc-official-zhizhi'],'a shop item may link multiple real OCs');
  assert.equal(shop.items[0].categoryName,'透扇');
  assert.equal(shop.items[0].edition,'limited');
  let legacy=await api('winter/catalog',null,null);
  assert.equal(legacy.items.some(x=>x.id==='oc-shop-fan-1'),false,'shop item is not in the gacha item catalog');
  let adminCat=await api('admin/winter/catalog');
  const master1=adminCat.products.find(p=>p.id==='oc-shop-fan-1');
  assert.ok(master1);
  assert.equal(master1.published,null,'creating a shop listing must not publish the master as a gacha prize');
  assert.deepEqual(master1.draft.channels,['shop']);
  // Deliberately publish/disable the master to prove the shop snapshot is independent.
  await api('admin/winter/products/draft',{...master1.draft,name:'已停用的主档名称',disabled:true,expectedRevision:master1.revision,confirmed:true});
  await api('admin/winter/products/publish',{id:'oc-shop-fan-1',expectedRevision:master1.revision+1,confirmed:true});
  shop=await api('winter/shop/catalog',null,null);
  assert.equal(shop.items[0].name,'菜菜雪日透扇','shop name must not follow master rename');
  assert.equal(shop.items[0].enabled,true);

  // 2) Atomic purchase / replay / per-user limit / stock / balance consistency.
  const beforeA=await api('me',undefined,a.token),beforeB=await api('me',undefined,b.token);
  const q1=await api('winter/shop/quote',{offerId:'oc-offer-fan-1',quantity:1},a.token);
  assert.equal(q1.totalTenths,520);
  const buyA=await api('winter/shop/buy',{offerId:q1.offerId,quantity:1,quoteId:q1.quoteId,requestId:'oc-shop-buy-a-0001'},a.token);
  const replayA=await api('winter/shop/buy',{offerId:q1.offerId,quantity:1,quoteId:q1.quoteId,requestId:'oc-shop-buy-a-0001'},a.token);
  assert.deepEqual(replayA,buyA,'identical request must replay the same order');
  assert.equal(buyA.coins,Math.round((beforeA.coins-52)*10)/10);
  assert.equal(buyA.inventory.find(x=>x.productId==='oc-shop-fan-1').quantity,1);
  await api('winter/shop/quote',{offerId:'oc-offer-fan-1',quantity:1},a.token,409);
  const qB=await api('winter/shop/quote',{offerId:'oc-offer-fan-1',quantity:1},b.token);
  const buyB=await api('winter/shop/buy',{offerId:qB.offerId,quantity:1,quoteId:qB.quoteId,requestId:'oc-shop-buy-b-0001'},b.token);
  assert.equal(buyB.coins,Math.round((beforeB.coins-52)*10)/10);
  adminCat=await api('admin/winter/catalog');
  assert.equal(adminCat.offers.find(o=>o.id==='oc-offer-fan-1').sold,2,'shop stock decremented exactly twice');
  assert.equal(adminCat.offers.find(o=>o.id==='oc-offer-fan-1').published.stock,2);

  // 3) A one-stock offer with concurrent identical submissions stays exactly one order.
  const offer2=await draftOffer({id:'oc-offer-badge-1',productId:'oc-shop-badge-1',priceTenths:200,stock:1,perUserLimit:5,enabled:true,startsAt:null,endsAt:null,item:item({name:'吱吱冬日徽章',description:'岛民原创 OC 吱吱 · 冬日徽章',categoryId:'badge',ocIds:['oc-official-zhizhi'],kind:'badge',series:'岛民 OC 周边'})});
  await publishOffer('oc-offer-badge-1',offer2.revision);
  const q2=await api('winter/shop/quote',{offerId:'oc-offer-badge-1',quantity:1},a.token);
  const payload={offerId:q2.offerId,quantity:1,quoteId:q2.quoteId,requestId:'oc-shop-buy-a-0002'};
  const results=await Promise.all(Array.from({length:6},()=>api('winter/shop/buy',payload,a.token)));
  for(const r of results)assert.deepEqual(r,results[0]);
  adminCat=await api('admin/winter/catalog');
  assert.equal(adminCat.offers.find(o=>o.id==='oc-offer-badge-1').sold,1,'one-stock offer cannot oversell');
  await api('winter/shop/quote',{offerId:'oc-offer-badge-1',quantity:1},b.token,409);
  const ordersA=await api('winter/orders',undefined,a.token);
  assert.equal(ordersA.items.filter(o=>o.offerId==='oc-offer-badge-1').length,1,'duplicate request produced exactly one order');
  const afterA=await api('me',undefined,a.token);
  assert.equal(Math.round((beforeA.coins-afterA.coins)*10),720,'balance tracks 520 + 200 tenths exactly');

  // 4) Regular winter gacha prize: explicit add to its pool only, never auto-listed in the shop or live sessions.
  await api('admin/winter/products/draft',{id:'gacha-prize-round-1',name:'扭蛋金币奖',description:'常规扭蛋奖品',series:'winter-2026',rarity:'R',kind:'coins',grantAmount:10,channels:['gacha'],assets:{},expectedRevision:0,confirmed:true});
  await api('admin/winter/products/publish',{id:'gacha-prize-round-1',expectedRevision:1,confirmed:true});
  let pool=await api('admin/winter/pool');
  const poolItem={id:'gacha-prize-round-1',weight:10000,toy:null,stock:100};
  pool=await api('admin/winter/pool/draft',{pool:[poolItem],revision:pool.revision,confirmed:true});
  pool=await api('admin/winter/pool/publish',{pool:[poolItem],revision:pool.revision,confirmed:true});
  assert.equal(pool.poolPublished.length,1);
  shop=await api('winter/shop/catalog',null,null);
  assert.deepEqual(shop.items.map(x=>x.id).sort(),['oc-shop-badge-1','oc-shop-fan-1'],'gacha prize must not auto-list in the shop');
  adminCat=await api('admin/winter/catalog');
  assert.equal(adminCat.offers.some(o=>o.draft.productId==='gacha-prize-round-1'),false,'no shop offer is created by adding a gacha prize');
  assert.equal((await api('admin/winter/live-gacha/sessions')).length,0,'gacha prize is not added to live sessions');

  // 5) Live prank prize: its session/reward snapshot is independent from regular gacha and shop.
  await api('admin/winter/products/draft',{id:'live-special-frame',name:'直播限定头像框',description:'福祸相依直播特别奖励',series:'live',rarity:'SSR',kind:'avatar_frame',fulfillment:'virtual',channels:['special'],assets:{},expectedRevision:0,confirmed:true});
  await api('admin/winter/products/publish',{id:'live-special-frame',expectedRevision:1,confirmed:true});
  await api('admin/winter/live-gacha/operator',{id:a.id,enabled:true,confirmed:true});
  const session=await api('admin/winter/live-gacha/publish',{enabled:true,confirmed:true,start:new Date(Date.now()-60000).toISOString(),end:new Date(Date.now()+3600000).toISOString(),limit:5,pool:[{id:'live-prank-prize',name:'直播限定头像框',weight:10000,stock:3,kind:'virtual',productId:'live-special-frame',asset:''}]});
  assert.equal(session.pool[0].grant.kind,'avatar_frame');
  assert.equal((await api('admin/winter/live-gacha/sessions')).length,1);
  shop=await api('winter/shop/catalog',null,null);
  assert.deepEqual(shop.items.map(x=>x.id).sort(),['oc-shop-badge-1','oc-shop-fan-1'],'live prize must not auto-list in the shop');
  const poolNow=await api('admin/winter/pool');
  assert.deepEqual(poolNow.poolPublished.map(x=>x.id),['gacha-prize-round-1'],'live prize must not change the regular gacha pool');
  // Disabling the master after publishing the live session must not break the already-published session.
  adminCat=await api('admin/winter/catalog');
  const liveMaster=adminCat.products.find(p=>p.id==='live-special-frame');
  assert.ok(liveMaster);
  await api('admin/winter/products/draft',{...liveMaster.published,disabled:true,expectedRevision:liveMaster.revision,confirmed:true});
  await api('admin/winter/products/publish',{id:'live-special-frame',expectedRevision:liveMaster.revision+1,confirmed:true});
  const roll=await api('winter/live-gacha/roll',{themeId:'prank_live',sessionId:session.id,recipientId:b.id,requestId:'live-roll-isolation-0001',revision:1},a.token);
  assert.equal(roll.prize.id,'live-prank-prize');
  const invB=await api('winter/inventory',undefined,b.token);
  assert.ok(invB.items.some(x=>x.productId==='live-special-frame'&&x.quantity>=1),'live snapshot still delivers after master disable');

  // 6) Shop stock toggle has no effect on the gacha pool or live session.
  const oldOffer=(await api('admin/winter/catalog')).offers.find(o=>o.id==='oc-offer-badge-1');
  const paused=await api('admin/winter/offers/draft',{...oldOffer.draft,item:oldOffer.draft.item||item({name:'吱吱冬日徽章',categoryId:'badge',ocIds:['oc-official-zhizhi'],kind:'badge'}),enabled:false,expectedRevision:oldOffer.revision,confirmed:true});
  await api('admin/winter/offers/publish',{id:'oc-offer-badge-1',expectedRevision:paused.offers.find(o=>o.id==='oc-offer-badge-1').revision,confirmed:true});
  shop=await api('winter/shop/catalog',null,null);
  assert.deepEqual(shop.items.map(x=>x.id),['oc-shop-fan-1'],'unpublished shop listing disappears from storefront');
  assert.equal((await api('admin/winter/pool')).poolPublished.length,1,'shop off-shelf does not touch gacha pool');
  assert.equal((await api('admin/winter/live-gacha/sessions')).length,1,'shop off-shelf does not touch live sessions');

  // 7) Classification audit is available and does not auto-reassign anything.
  const audit=await api('admin/winter/catalog/audit');
  assert.ok(audit.summary.products>=4);
  assert.ok(Array.isArray(audit.pending));
 }finally{
  await stop();
  try{rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}
 }
});
