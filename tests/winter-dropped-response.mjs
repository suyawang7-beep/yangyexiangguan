import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAccount} from './helpers/membership.cjs';

async function startServer(folder,port,token){
 const base='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server/index.mjs'],{
  env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DB_PATH:join(folder,'db.sqlite'),ASSET_DIR:join(folder,'assets'),ADMIN_TOKEN:token,ENABLE_WINTER_COMMERCE:'1'},
  stdio:'ignore'
 });
 for(let i=0;i<100;i++){
  try{if((await fetch(base+'/health')).ok)return {server,base}}catch{}
  await new Promise(r=>setTimeout(r,50));
 }
 server.kill();
 throw Error('startup failed');
}

async function stopServer(server){
 if(server&&server.exitCode===null){
  const done=new Promise(r=>server.once('exit',r));
  server.kill();
  await done;
 }
}

async function api(base,path,body,auth,expected=200){
 const r=await fetch(base+'/api/'+path,{
  method:body!==undefined?'POST':'GET',
  headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(auth?{authorization:'Bearer '+auth}:{})},
  ...(body!==undefined?{body:JSON.stringify(body)}:{})
 });
 const json=await r.json();
 assert.equal(r.status,expected,`${path}: ${JSON.stringify(json)}`);
 return json;
}

/**
 * Fault-injecting HTTP proxy that forwards the request to the real server,
 * waits for the real server to finish committing (200 OK), then destroys the
 * client socket without returning the response body/headers.
 */
function startDropProxy(targetPort,dropPaths){
 const droppedOnce=new Set();
 return new Promise(resolve=>{
  const proxy=http.createServer((req,res)=>{
   const chunks=[];
   req.on('data',c=>chunks.push(c));
   req.on('end',()=>{
    const body=Buffer.concat(chunks);
    const up=http.request({hostname:'127.0.0.1',port:targetPort,path:req.url,method:req.method,headers:req.headers},upRes=>{
     const outChunks=[];
     upRes.on('data',c=>outChunks.push(c));
     upRes.on('end',()=>{
      if(dropPaths.has(req.url)&&!droppedOnce.has(req.url)){
       droppedOnce.add(req.url);
       // Server has committed! Now simulate dropped response / socket reset.
       req.socket.destroy();
       return;
      }
      res.writeHead(upRes.statusCode,upRes.headers);
      res.end(Buffer.concat(outChunks));
     });
    });
    up.on('error',()=>req.socket.destroy());
    up.end(body);
   });
  });
  proxy.listen(0,'127.0.0.1',()=>resolve({proxy,proxyBase:'http://127.0.0.1:'+proxy.address().port}));
 });
}

test('commit-then-dropped-response for winter/roll and winter/shop/buy recovers idempotently with same requestId and rejects altered replay',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'winter-drop-'));
 const port=62500+Math.floor(Math.random()*500);
 const token='winter-drop-admin-'+'d'.repeat(32);
 let server,proxy;
 try{
  const started=await startServer(folder,port,token);
  server=started.server;
  const {base}=started;
  const p=await startDropProxy(port,new Set(['/api/winter/roll','/api/winter/shop/buy']));
  proxy=p.proxy;
  const {proxyBase}=p;

  const u=await api(base,'register',{nickname:'断网重试测试',password:'winter-drop-pass-20261223'},null);
  await verifyAccount(base,token,u);
  await api(base,'admin/winter/tickets/grant',{userId:u.id,amount:2,reason:'断网测试券',requestId:'grant-drop-001',confirmed:true},token);

  // Publish product + shop offer + gacha pool
  await api(base,'admin/winter/products/draft',{id:'drop-item',expectedRevision:0,name:'防丢响应徽章',description:'测试',series:'winter',rarity:'SR',channels:['shop','gacha'],assets:{},confirmed:true},token);
  await api(base,'admin/winter/products/publish',{id:'drop-item',expectedRevision:1,confirmed:true},token);
  await api(base,'admin/winter/offers/draft',{id:'drop-offer',expectedRevision:0,productId:'drop-item',priceTenths:200,stock:5,perUserLimit:3,enabled:true,startsAt:null,endsAt:null,confirmed:true},token);
  await api(base,'admin/winter/offers/publish',{id:'drop-offer',expectedRevision:1,confirmed:true},token);

  const f0=await api(base,'admin/winter/festival',undefined,token);
  const bjToday=new Date(Date.parse(f0.serverTime)+28800000).toISOString().slice(0,10);
  const startIso=new Date(bjToday+'T00:00:00+08:00').toISOString();
  const endIso=new Date(Date.parse(startIso)+7*86400000).toISOString();
  const rewards=[100,50,50,50,50,50,150].map((coins,i)=>({coins,tickets:i%2}));
  await api(base,'admin/winter/festival',{
   ...f0.config,enabled:true,start:startIso,end:endIso,rewards,
   pool:[{id:'drop-item',weight:10000,toy:'bird',stock:5}],
   revision:f0.revision,confirmed:true
  },token);
  const view=await api(base,'winter/festival',undefined,null);

  // === CASE 1A: Daily free winter/roll commits on server, response drops in transit ===
  const freeReq={requestId:'roll-drop-free-01',revision:view.revision};
  await assert.rejects(()=>fetch(proxyBase+'/api/winter/roll',{
   method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+u.token},
   body:JSON.stringify(freeReq)
  }));
  // Server committed FREE roll: balance stays 2, inventory = 1
  assert.equal((await api(base,'winter/tickets',undefined,u.token)).balance,2);
  assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,1);

  // Client replays EXACT SAME requestId -> recovers original FREE roll without debiting ticket!
  const recoveredFree=await api(proxyBase,'winter/roll',freeReq,u.token);
  assert.equal(recoveredFree.id,'drop-item');
  assert.equal(recoveredFree.free,true);
  assert.equal(recoveredFree.already,true);
  assert.equal((await api(base,'winter/tickets',undefined,u.token)).balance,2);
  assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,1);

  // === CASE 1B: 2nd roll (consumes 1 ticket) commits on server, response drops in transit ===
  const p2=await startDropProxy(port,new Set(['/api/winter/roll']));
  try{
   const paidReq={requestId:'roll-drop-paid-02',revision:view.revision};
   await assert.rejects(()=>fetch(p2.proxyBase+'/api/winter/roll',{
    method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+u.token},
    body:JSON.stringify(paidReq)
   }));
   // Server committed 1 ticket debit (2 -> 1) & inventory = 2
   assert.equal((await api(base,'winter/tickets',undefined,u.token)).balance,1);
   assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,2);
   // Replay recovers exact paid roll, ZERO extra debit!
   const recoveredPaid=await api(p2.proxyBase,'winter/roll',paidReq,u.token);
   assert.equal(recoveredPaid.id,'drop-item');
   assert.equal(recoveredPaid.free,false);
   assert.equal(recoveredPaid.already,true);
   assert.equal((await api(base,'winter/tickets',undefined,u.token)).balance,1);
   assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,2);
  }finally{
   await new Promise(r=>p2.proxy.close(r));
  }

  // === CASE 2: winter/shop/buy commits on server, response drops in transit ===
  await api(base,'admin/site-modules',{id:'winter_shop',state:'open',openAt:null,expectedRevision:0,confirmed:true},token);
  const quote=await api(base,'winter/shop/quote',{offerId:'drop-offer',quantity:1},u.token);
  const buyPayload={offerId:quote.offerId,quantity:quote.quantity,quoteId:quote.quoteId,requestId:'buy-drop-exact-01'};
  await assert.rejects(()=>fetch(proxyBase+'/api/winter/shop/buy',{
   method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+u.token},
   body:JSON.stringify(buyPayload)
  }));
  // Server DID commit 20 coins debit (50 -> 30) & +1 inventory (2 -> 3)
  assert.equal((await api(base,'me',undefined,u.token)).coins,30);
  assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,3);

  // Client replays EXACT SAME requestId + original payload -> recovers exact order snapshot, ZERO double charge!
  const recoveredBuy=await api(proxyBase,'winter/shop/buy',buyPayload,u.token);
  assert.equal(recoveredBuy.requestId,'buy-drop-exact-01');
  assert.equal(recoveredBuy.coins,30);
  assert.equal((await api(base,'me',undefined,u.token)).coins,30);
  assert.equal((await api(base,'winter/inventory',undefined,u.token)).items[0].quantity,3);

  // Altered payload reusing same requestId MUST fail 409!
  await api(proxyBase,'winter/shop/buy',{...buyPayload,quantity:2},u.token,409);
 }finally{
  if(proxy)await new Promise(r=>proxy.close(r));
  await stopServer(server);
  rmSync(folder,{recursive:true,force:true});
 }
});
