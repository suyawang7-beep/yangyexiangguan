import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createCommerce} from '../server/winter/commerce.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE users(id TEXT PRIMARY KEY);
  CREATE TABLE wallet(user_id TEXT PRIMARY KEY,tenths INTEGER);
  CREATE TABLE oc_profiles(id TEXT PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',sort_order INTEGER NOT NULL DEFAULT 0,hidden INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
  INSERT INTO oc_profiles VALUES('oc-official-caicai','菜菜','',-200,0,'2026-12-28T00:00:00.000Z');
  INSERT INTO users VALUES('legacy-user');
  INSERT INTO wallet VALUES('legacy-user',10000);`);
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const out=f();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}};
 const build=()=>createCommerce({db,tx,now:()=> '2026-12-28T00:00:00.000Z',verify:()=>{},balanceTenths:userId=>db.prepare('SELECT tenths FROM wallet WHERE user_id=?').get(userId).tenths,debit:(userId,tenths)=>db.prepare('UPDATE wallet SET tenths=tenths-? WHERE user_id=?').run(tenths,userId),audit:()=>{},assetExists:()=>true});
 return {db,build};
}

test('a legacy product+offer keeps its history and gains a one-time independent shop snapshot on restart',()=>{
 const {db,build}=fixture();
 try{
  const first=build();
  first.saveProduct({id:'legacy-product',name:'旧商品',description:'旧商品说明',series:'2026 冬日庆典',rarity:'SR',kind:'badge',fulfillment:'virtual',grantAmount:1,channels:['shop','gacha'],assets:{},expectedRevision:0,confirmed:true});
  first.publishProduct({id:'legacy-product',expectedRevision:1,confirmed:true});
  first.saveOffer({id:'legacy-offer',productId:'legacy-product',priceTenths:500,stock:3,perUserLimit:2,enabled:true,startsAt:null,endsAt:null,expectedRevision:0,confirmed:true});
  first.publishOffer({id:'legacy-offer',expectedRevision:1,confirmed:true});
  const before=first.adminList().offers.find(o=>o.id==='legacy-offer');
  assert.equal(before.draft.item,null,'legacy draft had no item snapshot');
  assert.equal(before.published.item.name,'旧商品','publishing an old offer captures the product snapshot');
  assert.equal(before.draft.priceTenths,500);

  // Simulate a server restart with the new code: startup compatibility backfill adds the snapshot to the draft too,
  // while preserving the master product, old offer ID, sold counter and catalog rows.
  const restarted=build();
  const offer=restarted.adminList().offers.find(o=>o.id==='legacy-offer');
  assert.equal(offer.draft.item.name,'旧商品');
  assert.equal(offer.published.item.name,'旧商品');
  assert.equal(offer.draft.productId,'legacy-product');
  assert.equal(offer.published.priceTenths,500);
  assert.equal(offer.draft.stock,3);
  assert.equal(offer.draft.perUserLimit,2);
  assert.equal(offer.sold,0);
  assert.equal(restarted.catalog().some(p=>p.id==='legacy-product'),true,'legacy master stays in the gacha item catalog');
  const shop=restarted.shopCatalog();
  assert.equal(shop.items.length,1);
  assert.equal(shop.items[0].id,'legacy-product');
  assert.equal(shop.items[0].name,'旧商品');
  assert.equal(shop.items[0].priceTenths,500);
  assert.equal(shop.items[0].remaining,3);
  assert.equal(shop.items[0].categoryId,null);
  assert.equal(shop.items[0].categoryName,'待分类');
  assert.equal(shop.items[0].ocIds.length,0,'no OC is fabricated for legacy items');
 }finally{db.close()}
});
