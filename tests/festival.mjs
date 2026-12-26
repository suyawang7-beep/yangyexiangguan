import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createFestival} from '../server/winter/festival.mjs';
import {createTickets} from '../server/winter/tickets.mjs';
import {createCommerce} from '../server/winter/commerce.mjs';
test('Beijing boundaries, moderation, reward, inventory and redemption replay',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a'),('b');CREATE TABLE checkins(user_id,day,UNIQUE(user_id,day));CREATE TABLE ledger(user_id,amount,reason)");
 let time='2026-12-24T16:00:00.000Z';
 const now=()=>time,tx=fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
 const env={db,now,tx,verify:()=>{},audit:()=>{},earn:(...args)=>db.prepare('INSERT INTO ledger VALUES(?,?,?)').run(...args)};
 const commerce=createCommerce(env),tickets=createTickets(env),m=createFestival({...env,tickets,commerce});
 assert.equal(m.view().active,false);
 const ok={confirmed:true,expectedRevision:0};
 commerce.saveProduct({...ok,id:'gift',name:'礼物',description:'',series:'winter',rarity:'R',channels:['gacha'],assets:{}});
 commerce.publishProduct({...ok,id:'gift',expectedRevision:1});
 const cfg={...m.config(),enabled:true,fx:true,confirmed:true,thresholds:[0,1,2,3],pool:[{id:'gift',weight:10000}]};
 assert.throws(()=>m.save({...cfg,pool:[{id:'gift',weight:9999}]}));
 assert.throws(()=>m.save({...cfg,end:cfg.start}));
 m.save(cfg);assert.throws(()=>m.save(cfg));
 m.submit('a',{message:'新年'});assert.equal(m.view().wishes.length,0);
 m.review({id:1,from:'pending',state:'approved',message:'新年',confirmed:true});assert.equal(m.view().stage,2);
 m.review({id:1,from:'approved',state:'rejected',message:'新年',confirmed:true});assert.equal(m.view().count,0);
 m.submit('a',{message:'平安'});assert.throws(()=>m.review({id:1,from:'pending',state:'approved',message:'新年',confirmed:true}));
 assert.equal(m.stamp('a').coins,20);assert.equal(tickets.balance('a'),3);assert(m.stamp('a').already);
 assert.deepEqual(m.passport('a').days,['2026-12-25']);
 assert.equal(m.passport('a').freeRollAvailable,true);
 // User b has 0 tickets: gets 1 daily free roll during 12.25-12.31, replay stays free, 2nd roll same day fails 409
 const freeRoll={requestId:'free-12345',revision:1};
 const bFirst=m.roll('b',freeRoll);
 assert.equal(bFirst.id,'gift');assert.equal(bFirst.free,true);
 const bReplay=m.roll('b',freeRoll);
 assert.equal(bReplay.already,true);assert.equal(bReplay.free,true);
 assert.equal(tickets.balance('b'),0);
 assert.throws(()=>m.roll('b',{requestId:'free-second-1',revision:1}));
 assert.equal(commerce.inventory('b')[0].quantity,1);
 // Next Beijing day (12.26): user a stamps (+30 coins, 0 tickets), rolls once free + once with ticket
 time='2026-12-25T16:00:00.000Z';
 const day2=m.stamp('a');assert.equal(day2.coins,30);assert.equal(day2.tickets,0);assert.equal(tickets.balance('a'),3);
 const aFree=m.roll('a',{requestId:'a-free-day2',revision:1});assert.equal(aFree.free,true);assert.equal(tickets.balance('a'),3);
 const roll={requestId:'test-12345',revision:1};
 const aPaid=m.roll('a',roll);assert.equal(aPaid.id,'gift');assert.equal(aPaid.free,false);
 assert(m.roll('a',roll).already);assert.equal(tickets.balance('a'),2);assert.equal(commerce.inventory('a')[0].quantity,2);
 assert.equal(m.page('records',0).rows.length,5);
 // After festival ends (2027-01-01 00:00 CST): stamps/fx/free-roll stop, permanent ticket gacha stays open!
 time=cfg.end;
 assert.equal(m.view().fx,false);assert.equal(m.view().active,false);assert.equal(m.view().freeRollActive,false);assert.equal(m.view().gachaOpen,true);
 assert.throws(()=>m.stamp('a'));
 // User b (0 tickets) cannot roll after festival ends (no free roll!)
 assert.throws(()=>m.roll('b',{requestId:'after-end-b',revision:1}));
 // User a (2 tickets) CAN still roll permanently using tickets!
 const afterEnd=m.roll('a',{requestId:'after-end-a',revision:1});
 assert.equal(afterEnd.id,'gift');assert.equal(afterEnd.free,false);assert.equal(tickets.balance('a'),1);
 db.close();
});

test('theme overrides stay separate from the clock, reward access and effects',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a')");
 let clock='2026-12-24T15:59:59.000Z';
 const env={db,now:()=>clock,tx:f=>f(),audit:()=>{},verify:()=>{}};
 const commerce=createCommerce(env),tickets=createTickets(env);
 const m=createFestival({...env,commerce,tickets});
 const save=options=>m.save({...m.config(),confirmed:true,...options});
 assert.equal(m.view().pearl,false);
 assert.throws(()=>save({theme:'other'}));
 save({theme:'pearl',fx:true});
 assert.equal(m.view().pearl,true);
 assert.equal(m.view().active,false);
 assert.equal(m.view().fx,false);
 assert.throws(()=>m.stamp('a'));
 save({theme:'auto',enabled:true});
 assert.equal(m.view().pearl,false);
 clock=m.config().start;
 assert.equal(m.view().pearl,true);
 save({theme:'daily'});
 assert.equal(m.view().pearl,false);
 assert.equal(m.view().active,true);
 assert.equal(m.view().fx,true);
 save({theme:'auto'});
 clock=m.config().end;
 assert.equal(m.view().pearl,false);
 assert.equal(m.view().active,false);
 assert.deepEqual(m.passport('a'),{
  days:[],tickets:0,makeupCards:0,
  freeMakeup:{enabled:true,day:'2026-12-25',until:m.config().end,inWindow:false,available:false},
  missedDays:['2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31'],
  freeRollAvailable:false,freeRollUsedToday:false,gachaOpen:false
 });
 db.close();
});
