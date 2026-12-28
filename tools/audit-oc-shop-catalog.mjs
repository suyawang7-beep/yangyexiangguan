#!/usr/bin/env node
// Read-only directory audit for the three winter catalogs: OC shop, regular winter gacha, live prank gacha.
// Usage:
//   node tools/audit-oc-shop-catalog.mjs --public https://buzhi.click
//   node tools/audit-oc-shop-catalog.mjs --db /path/to/island.sqlite --json
// Never writes to the database and never prints user rows.
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const args=process.argv.slice(2);
const json=args.includes('--json');
const publicIndex=args.indexOf('--public');
const dbIndex=args.indexOf('--db');
const base=publicIndex>=0?(args[publicIndex+1]&&!args[publicIndex+1].startsWith('--')?args[publicIndex+1]:'https://buzhi.click'):'';
const dbPath=dbIndex>=0?args[dbIndex+1]:(process.env.DB_PATH||'./data/island.sqlite');

const channelsOf=p=>Array.isArray(p?.channels)?p.channels:[];

function classify(products,shopOffers,poolIds,liveRewardIds,{includeDrafts=false}={}){
 const offerByProduct=new Map(shopOffers.map(o=>[o.productId||o.product_id||o.product?.id,o]));
 const out=products.map(p=>{
  const master=p.published||p.draft||p;
  const channels=channelsOf(master);
  const disabled=!!master.disabled;
  const published=p.published!==undefined?!!p.published:true;
  const inGachaPool=poolIds.has(p.id);
  const offer=offerByProduct.get(p.id)||null;
  const shopPublished=offer?(offer.published?true:false):false;
  const item=offer?.published?.item||offer?.draft?.item||null;
  const inLiveRewards=liveRewardIds.has(p.id);
  const reasons=[];
  if(channels.includes('shop')&&channels.includes('gacha'))reasons.push('同时标记商店与扭蛋渠道，需确认归属');
  if(!channels.length)reasons.push('没有任何渠道标记');
  if(published&&channels.includes('gacha')&&!inGachaPool)reasons.push('已发布为扭蛋奖品但不在当前常规扭蛋奖池');
  if(published&&channels.includes('shop')&&!offer)reasons.push('标记商店渠道但没有商店上架记录');
  if(disabled&&inGachaPool)reasons.push('主档已停用但仍在常规扭蛋奖池');
  if(includeDrafts&&!published&&!offer)reasons.push('草稿主档未加入任何目录');
  if(offer&&offer.published&&item&&!item.categoryId)reasons.push('商店商品尚未选择周边类型');
  return {id:p.id,name:master.name||p.name||'',kind:master.kind||'',rarity:master.rarity||'',channels,disabled,published,inGachaPool,shopOfferId:offer?.id||null,shopPublished,inLiveRewards,reasons};
 });
 return {products:out,pending:out.filter(x=>x.reasons.length),summary:{products:out.length,gachaPoolItems:poolIds.size,shopListings:shopOffers.length,liveRewardItems:liveRewardIds.size,pending:out.filter(x=>x.reasons.length).length}};
}

async function fromPublic(){
 const get=async p=>{const r=await fetch(base.replace(/\/$/,'')+p);if(!r.ok)throw Error(p+' → HTTP '+r.status);return r.json()};
 const [catalog,festival,offersRes]=await Promise.all([get('/api/winter/catalog'),get('/api/winter/festival'),get('/api/winter/shop/offers')]);
 const products=(catalog.items||[]).map(p=>({id:p.id,draft:p,published:p}));
 const offers=(offersRes.items||[]).map(o=>({id:o.id,productId:o.productId,draft:o,published:o}));
 const poolIds=new Set((festival.pool||[]).map(p=>p.id));
 const liveRewardIds=new Set();
 const result=classify(products,offers,poolIds,liveRewardIds);
 result.source={mode:'public-api',base,note:'公开接口只暴露已发布商品与已发布商店上架记录；草稿与直播场次内虚拟奖励映射无法从公开接口读取。'};
 result.revision=null;
 return result;
}

async function fromDb(){
 if(!existsSync(dbPath))throw Error('数据库不存在：'+resolve(dbPath));
 const {DatabaseSync}=await import('node:sqlite');
 const db=new DatabaseSync(dbPath,{readOnly:true});
 try{
  const has=n=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(n);
  const products=has('winter_products')?db.prepare('SELECT id,draft,published FROM winter_products ORDER BY id').all().map(r=>({id:r.id,draft:JSON.parse(r.draft),published:r.published?JSON.parse(r.published):null})):[];
  const offers=has('winter_offers')?db.prepare('SELECT id,product_id AS productId,draft,published FROM winter_offers ORDER BY id').all().map(r=>({id:r.id,productId:r.productId,draft:JSON.parse(r.draft),published:r.published?JSON.parse(r.published):null})):[];
  let pool=[];if(has('winter_settings')){const row=db.prepare('SELECT config FROM winter_settings WHERE id=1').get();if(row)pool=JSON.parse(row.config).pool||[]}
  const poolIds=new Set(pool.map(p=>p.id));
  const liveRewardIds=new Set();
  const sessions=[];
  if(has('live_gacha_sessions')){
   for(const row of db.prepare('SELECT id,config FROM live_gacha_sessions ORDER BY id').all()){
    const c=JSON.parse(row.config);sessions.push({id:row.id,enabled:!!c.enabled,poolCount:(c.pool||[]).length});
    for(const p of (c.pool||[]))if(p.productId)liveRewardIds.add(p.productId);
   }
  }
  const result=classify(products,offers,poolIds,liveRewardIds,{includeDrafts:true});
  result.source={mode:'sqlite-readonly',db:resolve(dbPath)};
  result.liveSessions=sessions;
  if(has('winter_shop_categories'))result.categories=db.prepare('SELECT id,name,sort_order AS sortOrder,enabled FROM winter_shop_categories ORDER BY sort_order,id').all();
  return result;
 }finally{db.close()}
}

function markdown(result){
 const lines=[];
 lines.push('# 冬日三套目录 · 只读体检报告','');
 lines.push(`- 数据源：${result.source.mode==='public-api'?result.source.base:result.source.db}`);
 lines.push(`- 物品主档：${result.summary.products} 个`);
 lines.push(`- 常规扭蛋奖池：${result.summary.gachaPoolItems} 项`);
 lines.push(`- 商店上架记录：${result.summary.shopListings} 条`);
 lines.push(`- 直播场次虚拟奖励映射：${result.summary.liveRewardItems} 个`);
 lines.push(`- 待人工确认：${result.summary.pending} 项`,'');
 if(result.source.note)lines.push('> '+result.source.note,'');
 lines.push('## 待人工确认清单','');
 if(!result.pending.length)lines.push('当前没有待分类或目录关系异常的主档。','');
 for(const p of result.pending){
  lines.push(`### ${p.name}（\`${p.id}\`）`,'');
  lines.push(`- 类型 / 稀有度：${p.kind||'—'} / ${p.rarity||'—'}`);
  lines.push(`- 渠道：${p.channels.length?p.channels.join('、'):'（无）'}`);
  lines.push(`- 主档：${p.published?'已发布':'草稿'}${p.disabled?' · 已停用':''}`);
  lines.push(`- 常规扭蛋奖池：${p.inGachaPool?'在池中':'不在池中'} · 商店上架：${p.shopOfferId?`${p.shopOfferId}（${p.shopPublished?'已发布':'草稿'}）`:'无'}`);
  lines.push(`- 原因：${p.reasons.join('；')}`,'');
 }
 lines.push('## 全部物品主档','');
 lines.push('| 编号 | 名称 | 类型 | 稀有度 | 渠道 | 状态 | 扭蛋池 | 商店 | 备注 |');
 lines.push('|---|---|---|---|---|---|---|---|---|');
 for(const p of result.products){
  lines.push(`| \`${p.id}\` | ${p.name.replaceAll('|','\\|')} | ${p.kind||'—'} | ${p.rarity||'—'} | ${p.channels.join('+')||'—'} | ${p.published?'已发布':'草稿'}${p.disabled?'/停用':''} | ${p.inGachaPool?'在池':'—'} | ${p.shopOfferId?'已上架':'—'} | ${p.reasons.join('；')||'—'} |`);
 }
 return lines.join('\n')+'\n';
}

const result=base?await fromPublic():await fromDb();
if(json)process.stdout.write(JSON.stringify(result,null,2)+'\n');
else process.stdout.write(markdown(result));
