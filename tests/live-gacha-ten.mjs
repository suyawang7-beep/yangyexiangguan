import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createLiveGacha} from '../server/winter/live-gacha.mjs'

test('ten draws settle atomically, replay safely, and preserve spent quota when edited',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES('host'),('resident'); CREATE TABLE delivery(id TEXT)")
 let failAt=4
 const g=createLiveGacha({db,now:()=> '2026-12-28T00:00:00.000Z',verify:id=>assert.equal(id,'resident'),audit(){},
  tx(f){db.exec('BEGIN IMMEDIATE');try{const r=f();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},
  grant:{validate:()=>true,deliver(uid,product,id){db.prepare('INSERT INTO delivery VALUES(?)').run(id);if(db.prepare('SELECT COUNT(*) n FROM delivery').get().n===failAt)throw Error('failed grant')}}
 })
 g.bind({id:'host',enabled:true,confirmed:true})
 const s=g.publish({enabled:true,confirmed:true,start:'2026-12-27T00:00:00Z',end:'2026-12-29T00:00:00Z',limit:20,pool:[{id:'test',name:'测试',weight:10000,stock:12,kind:'virtual',productId:'test'}]})
 const req={themeId:'prank_live',sessionId:s.id,recipientId:'resident',requestId:'ten-req-123456',revision:1,quantity:10}
 assert.throws(()=>g.roll('host',req),/failed grant/)
 assert.equal(g.get(s.id).remaining,20)
 assert.equal(g.recordsPage(s.id,1).total,0)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM delivery').get().n,0)
 failAt=0
 const won=g.roll('host',req)
 assert.equal(won.items.length,10)
 assert.deepEqual(g.roll('host',req),won)
 assert.throws(()=>g.roll('host',{...req,quantity:1}),{status:409})
 assert.throws(()=>g.roll('host',{...req,requestId:'ten-req-stock2'}),{status:409})
 assert.equal(g.recordsPage(s.id,2).items.length,2)
 assert.throws(()=>g.manage({id:s.id,revision:1,confirmed:true,enabled:true,limit:9}),{status:400})
 const updated=g.manage({id:s.id,revision:1,confirmed:true,enabled:true,limit:50})
 assert.deepEqual([updated.limit,updated.used,updated.remaining],[50,10,40])
 assert.deepEqual(g.roll('host',req),won)
 db.close()
})
