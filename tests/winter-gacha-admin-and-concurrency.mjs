import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyAccount} from './helpers/membership.cjs';

async function startServer(folder,port,token){
 const base='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server/index.mjs'],{
  env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DB_PATH:join(folder,'db.sqlite'),ASSET_DIR:join(folder,'assets'),ADMIN_TOKEN:token,ENABLE_WINTER_COMMERCE:'1',LONG_TERM_OPERATIONS:'1'},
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

async function rawApi(base,path,body,auth){
 const r=await fetch(base+'/api/'+path,{
  method:body!==undefined?'POST':'GET',
  headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(auth?{authorization:'Bearer '+auth}:{})},
  ...(body!==undefined?{body:JSON.stringify(body)}:{})
 });
 return {status:r.status,json:await r.json()};
}

async function api(base,path,body,auth,expected=200){
 const res=await rawApi(base,path,body,auth);
 assert.equal(res.status,expected,`${path}: ${JSON.stringify(res.json)}`);
 return res.json;
}

test('admin ticket grants, ledger, empty-pool protection, stock cap, concurrency and tree homeMode rollback',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'winter-gacha-conc-'));
 const port=61900+Math.floor(Math.random()*500);
 const token='winter-conc-admin-'+'q'.repeat(32);
 let server;
 try{
  const started=await startServer(folder,port,token);
  server=started.server;
  const {base}=started;

  const u1=await api(base,'register',{nickname:'并发测试一号',password:'winter-conc-pass-20261223'},null);
  const u2=await api(base,'register',{nickname:'并发测试二号',password:'winter-conc-pass-20261223'},null);
  await verifyAccount(base,token,u1);
  await verifyAccount(base,token,u2);

  // 1. Open festival with EMPTY pool first
  const f0=await api(base,'admin/winter/festival',undefined,token);
  const bjToday=new Date(Date.parse(f0.serverTime)+28800000).toISOString().slice(0,10);
  const startIso=new Date(bjToday+'T00:00:00+08:00').toISOString();
  const endIso=new Date(Date.parse(startIso)+7*86400000).toISOString();
  const rewards=[100,50,50,50,50,50,150].map((coins,i)=>({coins,tickets:i%2}));
  await api(base,'admin/winter/festival',{
   theme:'pearl',homeMode:'pearl',dayMode:'auto',liveLabel:'冬日庆典测试场',
   enabled:true,fx:true,start:startIso,end:endIso,
   thresholds:[0,1,2,3],manual:0,rewards,pool:[],
   revision:f0.revision,confirmed:true
  },token);

  // 2. Admin manual ticket grant: 8 concurrent identical requestIds -> only granted ONCE (+3)
  const grantPayload={userId:u1.id,amount:3,reason:'直播活动补发',requestId:'grant-conc-001',confirmed:true};
  const grantResults=await Promise.all(Array.from({length:8},()=>api(base,'admin/winter/tickets/grant',grantPayload,token)));
  assert(grantResults.every(r=>r.balance===3));
  assert.equal(grantResults.filter(r=>!r.already).length,1);

  // Conflicting reuse of same requestId for another user or different amount must fail 409
  await api(base,'admin/winter/tickets/grant',{...grantPayload,amount:5},token,409);
  await api(base,'admin/winter/tickets/grant',{...grantPayload,userId:u2.id},token,409);

  // 3. Empty pool MUST forbid draw and NOT deduct any ticket
  const viewEmpty=await api(base,'winter/festival',undefined,null);
  assert.equal(viewEmpty.pool.length,0);
  await api(base,'winter/roll',{requestId:'roll-empty-001',revision:viewEmpty.revision},u1.token,409);
  assert.equal((await api(base,'winter/tickets',undefined,u1.token)).balance,3);

  // 4. Concurrent winter stamps credit the reward once; legacy check-in stays closed.
  const [stamps]=await Promise.all([
   Promise.all(
    Array.from({length:3},()=>api(base,'winter/stamp',{},u1.token))
   ),
   api(base,'checkin',{},u1.token,410)
  ]);
  assert.equal(stamps.filter(r=>!r.already).length,1);
  const me1=await api(base,'me',undefined,u1.token);
  assert.equal(me1.coins,150); // 50 initial + 100 day-1 winter stamp

  // 5. Publish 2 gacha products with toy binding and finite stock = 1 each (total pool stock = 2)
  await api(base,'admin/winter/products/draft',{id:'gacha-a',expectedRevision:0,name:'雪日吱吱立牌',description:'测试A',series:'winter',rarity:'SR',channels:['gacha'],assets:{},confirmed:true},token);
  await api(base,'admin/winter/products/publish',{id:'gacha-a',expectedRevision:1,confirmed:true},token);
  await api(base,'admin/winter/products/draft',{id:'gacha-b',expectedRevision:0,name:'雪日菜菜立牌',description:'测试B',series:'winter',rarity:'SR',channels:['gacha'],assets:{},confirmed:true},token);
  await api(base,'admin/winter/products/publish',{id:'gacha-b',expectedRevision:1,confirmed:true},token);

  const f1=await api(base,'admin/winter/festival',undefined,token);
  await api(base,'admin/winter/festival',{
   ...f1.config,
   pool:[
    {id:'gacha-a',weight:5000,toy:'zhizhi',stock:1},
    {id:'gacha-b',weight:5000,toy:'caicai',stock:1}
   ],
   revision:f1.revision,confirmed:true
  },token);

  const viewPool=await api(base,'winter/festival',undefined,null);
  assert.equal(viewPool.pool.length,2);
  assert.equal(viewPool.pool[0].toy,'zhizhi');
  assert.equal(viewPool.pool[0].remaining,1);

  // 6. 8 concurrent identical requestId rolls -> uses daily FREE roll once (balance stays 3), 1 item won
  const sameRoll=await Promise.all(Array.from({length:8},()=>api(base,'winter/roll',{requestId:'roll-same-001',revision:viewPool.revision},u1.token)));
  const firstWon=sameRoll[0].id;
  assert(sameRoll.every(r=>r.id===firstWon&&r.free===true));
  assert.equal((await api(base,'winter/tickets',undefined,u1.token)).balance,3);

  // 7. Now only 1 stock remains across the pool, daily free roll is used, while u1 has 3 tickets.
  // Fire 8 concurrent DISTINCT requestId rolls -> EXACTLY 1 must succeed (consuming 1 ticket) and 7 must fail 409!
  const burst=await Promise.all(Array.from({length:8},(_,i)=>rawApi(base,'winter/roll',{requestId:'roll-burst-00'+i,revision:viewPool.revision},u1.token)));
  const wins=burst.filter(r=>r.status===200);
  const rejects=burst.filter(r=>r.status===409);
  assert.equal(wins.length,1,'must never oversell pool stock');
  assert.equal(wins[0].json.free,false,'second roll same day must consume ticket');
  assert.equal(rejects.length,7);
  assert.notEqual(wins[0].json.id,firstWon,'second win must come from remaining stocked prize');

  // Remaining ticket balance must be 2 (3 - 1), and a subsequent roll on exhausted pool must NOT deduct any ticket!
  assert.equal((await api(base,'winter/tickets',undefined,u1.token)).balance,2);
  await api(base,'winter/roll',{requestId:'roll-after-empty',revision:viewPool.revision},u1.token,409);
  assert.equal((await api(base,'winter/tickets',undefined,u1.token)).balance,2);

  // Verify admin ticket ledger & search endpoint
  const tkAdmin=await api(base,'admin/winter/tickets?q=一号',undefined,token);
  assert.equal(tkAdmin.users.length,1);
  assert.equal(tkAdmin.users[0].balance,2);
  assert(tkAdmin.ledger.rows.some(r=>r.source==='admin:grant-conc-001'&&r.delta===3));
  assert.equal(tkAdmin.ledger.rows.filter(r=>r.source.startsWith('draw:')&&r.delta===-1).length,1);

  // 8. Verify Wishing Tree homeMode switch + my-wish + instant rollback to pearl
  const pearlHtml=await (await fetch(base+'/')).text();
  assert(pearlHtml.includes('/winter-theme.css'));

  const f2=await api(base,'admin/winter/festival',undefined,token);
  await api(base,'admin/winter/festival',{...f2.config,homeMode:'tree',dayMode:'night',revision:f2.revision,confirmed:true},token);
  const treeHtml=await (await fetch(base+'/')).text();
  assert(treeHtml.includes('/winter-tree.js'));

  await api(base,'winter/wish',{message:'星愿之树测试心愿'},u1.token);
  const mine=await api(base,'winter/my-wish',undefined,u1.token);
  assert.equal(mine.wish.state,'pending');
  assert.equal(mine.wish.message,'星愿之树测试心愿');

  // Emergency rollback back to pearl
  const f3=await api(base,'admin/winter/festival',undefined,token);
  await api(base,'admin/winter/festival',{...f3.config,homeMode:'pearl',revision:f3.revision,confirmed:true},token);
  const rolledBackHtml=await (await fetch(base+'/')).text();
  assert(rolledBackHtml.includes('/winter-theme.css'));
 }finally{
  await stopServer(server);
  rmSync(folder,{recursive:true,force:true});
 }
});
