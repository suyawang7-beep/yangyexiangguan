import { randomInt, randomUUID } from 'node:crypto'
import { createFortuneCatalog } from './fortune-catalog.mjs'

const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }) }
export function createLiveGacha({db,tx,now,verify,audit,grant}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_gacha_operators(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS live_gacha_sessions(id TEXT PRIMARY KEY, config TEXT NOT NULL, remaining INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS live_gacha_draws(id TEXT PRIMARY KEY, operator TEXT NOT NULL,
      request TEXT NOT NULL, signature TEXT NOT NULL, session TEXT NOT NULL, recipient TEXT NOT NULL,
      result TEXT NOT NULL, state TEXT NOT NULL, UNIQUE(operator,request));
  `)
  const catalog = createFortuneCatalog({ db, tx, now, audit, fail, validateVirtual: (id) => !!grant?.validate?.(id) })
  const assetFile = (row, fallback = '') => catalog.assetFor(row?.asset_id)?.file || row?.asset_file || fallback
  function settlePrize(prize, recipientId, drawId) {
    if (prize.kind === 'virtual') {
      grant.deliver(recipientId, prize.productId, drawId, prize.grant || null)
      return 'delivered'
    }
    if (prize.kind === 'coins' || prize.kind === 'jiubi') {
      const amount = Number(prize.grantAmount || prize.grant_amount || 0)
      if (!Number.isSafeInteger(amount) || amount < 1) fail(400, '货币奖励数量未配置')
      catalog.recordCurrency({ userId: recipientId, currency: prize.kind, amount, drawId, source: 'fortune-gacha' })
      grant?.currency?.(recipientId, prize.kind, amount, drawId)
      return 'delivered'
    }
    if (prize.kind === 'special') {
      catalog.recordEntitlement({ userId: recipientId, drawId, prizeId: prize.id, prizeName: prize.name, category: prize.category || '' })
      return 'delivered'
    }
    return 'pending'
  }
  const stockState = (row) => row && row.enabled
    ? { stock_remaining: row.stock_remaining, unlimited: row.unlimited ? 1 : 0 }
    : { stock_remaining: 0, unlimited: 0 }

  function enrichCatalogSession(s) {
    if (!s.catalog) return s
    const stock = new Map(s.pool.map((p) => [p.id, stockState(catalog.rowById(p.id))]))
    const base = s.baseReward || catalog.settings()
    const effective = catalog.effectiveWeights(s.pool, stock, { targets: base.targets || [], ratio: base.ratio || [] })
    return {
      ...s,
      baseReward: { targets: base.targets || [], ratio: base.ratio || [] },
      effectiveWeightTotal: effective.total,
      pool: s.pool.map((p) => {
        const row = catalog.rowById(p.id)
        return {
          ...p,
          name: row?.name || p.name,
          category: row?.category ?? p.category ?? '',
          rarity: row?.rarity ?? p.rarity ?? '',
          asset: assetFile(row, p.asset || ''),
          assetId: row?.asset_id ?? p.assetId ?? null,
          stock: row ? (row.unlimited ? 0 : row.stock_remaining) : 0,
          stockTotal: row?.stock_total ?? 0,
          stockRemaining: row ? (row.unlimited ? 0 : row.stock_remaining) : 0,
          stockUnlimited: !!(row?.unlimited && row.enabled),
          soldOut: !(row && row.enabled && (row.unlimited || row.stock_remaining > 0)),
          available: !!(row && row.enabled && (row.unlimited || row.stock_remaining > 0)),
          effectiveWeight: effective.effective.get(p.id) || 0,
          probabilityPct: effective.probabilities.get(p.id) || 0,
          userLimit: row?.user_limit ?? p.userLimit ?? 0,
          requiresManual: !!(row?.requires_manual ?? p.requiresManual),
          skippable: !!(row?.skippable ?? p.skippable ?? 1),
          baseReward: !!(row?.base_reward ?? p.baseReward),
          effectType: row?.effect_type ?? p.effectType ?? 'auto',
          rewardContent: row?.reward_content ?? p.rewardContent ?? '',
          revealText: row?.reveal_text ?? p.revealText ?? '',
          description: row?.description ?? p.description ?? ''
        }
      })
    }
  }

  const get = id => {
    const row = db.prepare('SELECT * FROM live_gacha_sessions WHERE id=?').get(id)
    if (!row) fail(404,'未找到直播场次')
    const used=db.prepare('SELECT COUNT(*) AS count FROM live_gacha_draws WHERE session=?').get(id).count
    return enrichCatalogSession({...JSON.parse(row.config),id,remaining:row.remaining,used,limit:row.remaining+used})
  }
  const user = id => {
    if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(id)) fail(404,'岛民不存在')
  }
  const operator = id => {
    if (!db.prepare('SELECT 1 FROM live_gacha_operators WHERE id=?').get(id)) fail(403,'没有直播扭蛋权限')
  }
  function bind(b) {
    if (b.confirmed!==true || typeof b.enabled!=='boolean') fail(400,'请确认权限变更')
    return tx(()=>{
      user(b.id)
      db.prepare(b.enabled?'INSERT OR IGNORE INTO live_gacha_operators VALUES(?)':'DELETE FROM live_gacha_operators WHERE id=?').run(b.id)
      audit('live-gacha.operator',{id:b.id,enabled:b.enabled})
      return {ok:true}
    })
  }
  function publish(b) {
    return tx(()=>{
      if (b.confirmed!==true || typeof b.enabled!=='boolean' || !Number.isSafeInteger(b.limit) || b.limit<1 || b.limit>500 ||
          !Number.isFinite(Date.parse(b.start)) || !(Date.parse(b.start)<Date.parse(b.end))) fail(400,'请核对场次和额度')
      const id=randomUUID()
      let pool, catalogMode=false, snapshot=null
      if (b.catalog===true) {
        catalogMode=true
        const rows=catalog.activeRows()
        if (!rows.length) fail(400,'正式奖池尚未导入')
        const base=catalog.settings()
        const targets=(base.targets||[]).filter(t=>rows.some(r=>r.id===t))
        const poolSum=rows.reduce((n,r)=>n+r.weight,0)
        if (poolSum!==10000) fail(400,'正式奖池启用奖品权重须合计 10000')
        if (targets.length && !targets.every(t=>rows.some(r=>r.id===t))) fail(400,'售罄权重接收奖品不在启用奖池中')
        if (rows.length>100) fail(400,'奖池最多支持 100 款奖品')
        pool=rows.map(p=>{
          if (p.kind==='virtual' && !grant?.validate(p.product_id)) fail(400,`奖品「${p.name}」的正式发放商品未发布或不可用`)
          if (p.kind==='virtual' && !p.product_id) fail(400,`奖品「${p.name}」缺少正式商品 ID`)
          if ((p.kind==='coins' || p.kind==='jiubi') && !(p.grant_amount >= 1)) fail(400,`奖品「${p.name}」的货币发放数量未配置`)
          const productSnapshot=p.kind==='virtual'?grant?.snapshot?.(p.product_id)??null:null
          if (p.kind==='virtual' && p.product_id && !productSnapshot && grant?.snapshot) fail(400,`奖品「${p.name}」的发放快照无法生成`)
          return {id:p.id,name:p.name,category:p.category,rarity:p.rarity,weight:p.weight,stock:p.unlimited?0:p.stock_remaining,
            kind:p.kind,asset:assetFile(p),assetId:p.asset_id||null,productId:p.kind==='virtual'?p.product_id:null,
            unlimited:!!p.unlimited,userLimit:p.user_limit,requiresManual:!!p.requires_manual,skippable:!!p.skippable,baseReward:!!p.base_reward,grantAmount:p.grant_amount,effectType:p.effect_type||'auto',rewardContent:p.reward_content||'',revealText:p.reveal_text||'',description:p.description||'',
            ...(productSnapshot?{grant:productSnapshot}:{})}
        })
        snapshot={targets:(base.targets||[]),ratio:(base.ratio||[])}
      } else {
        if (!Array.isArray(b.pool) || b.pool.length===0 || b.pool.length>100) fail(400,'请核对场次和额度')
        const seen=new Set()
        pool=b.pool.map(p=>{
          if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(p.id) || seen.has(p.id) || typeof p.name!=='string' || !p.name.trim() || p.name.length>100 ||
            !Number.isSafeInteger(p.weight) || p.weight<1 || !Number.isSafeInteger(p.stock) || p.stock<1 ||
            !['physical','voluntary_task','virtual','special','coins','jiubi'].includes(p.kind) ||
            (p.kind==='virtual' && !grant?.validate(p.productId))) fail(400,'奖品、库存或发放映射未确认')
          seen.add(p.id)
          // 虚拟奖励在发布时固定发放快照，避免后续商店或主档状态变化影响已发布场次。
          const productSnapshot=p.kind==='virtual'?grant?.snapshot?.(p.productId)??null:null
          return {id:p.id,name:p.name,weight:p.weight,stock:p.stock,kind:p.kind,asset:/^[a-z0-9-]+\.(png|webp)$/.test(p.asset||"")?p.asset:"",productId:p.productId??null,...(productSnapshot?{grant:productSnapshot}:{})}
        })
        if (pool.reduce((n,p)=>n+p.weight,0)!==10000) fail(400,'奖池权重须合计 10000')
      }
      const config={enabled:b.enabled,start:new Date(b.start).toISOString(),end:new Date(b.end).toISOString(),pool,revision:1,
        ...(catalogMode?{catalog:true,catalogVersion:2,baseReward:snapshot}: {})}
      db.prepare('INSERT INTO live_gacha_sessions VALUES(?,?,?)').run(id,JSON.stringify(config),b.limit)
      audit('live-gacha.publish',{id,limit:b.limit,catalog:catalogMode,count:pool.length})
      return get(id)
    })
  }
  function roll(actor,b) {
    return tx(()=>{
      operator(actor)
      if (b.themeId!=='prank_live' || typeof b.sessionId!=='string' || typeof b.recipientId!=='string' ||
          !/^[A-Za-z0-9_-]{12,100}$/.test(b.requestId||'') || !Number.isSafeInteger(b.revision)) fail(400,'抽取参数无效')
      const quantity=b.quantity===undefined?1:b.quantity
      if(quantity!==1&&quantity!==10)fail(400,'仅支持单抽或十连')
      const parts=[b.themeId,b.sessionId,b.recipientId,b.revision]
      const signature=JSON.stringify(quantity===1?parts:[...parts,quantity])
      const requestAt=i=>i===0?b.requestId:b.requestId+':'+i
      const response=items=>quantity===1?items[0]:{sessionId:b.sessionId,items}
      const old=db.prepare('SELECT signature,result FROM live_gacha_draws WHERE operator=? AND request=?').get(actor,b.requestId)
      if (old) {
        if (old.signature!==signature) fail(409,'请求编号已用于其他抽取')
        if(quantity===1)return JSON.parse(old.result)
        const read=db.prepare('SELECT result FROM live_gacha_draws WHERE operator=? AND request=?')
        return response(Array.from({length:quantity},(_,i)=>JSON.parse(read.get(actor,requestAt(i)).result)))
      }
      const s=get(b.sessionId), time=now()
      if (!s.enabled || time<s.start || time>=s.end || s.revision!==b.revision || !s.remaining) fail(409,'场次未开放、额度不足或配置已更新')
      verify(b.recipientId)
      if(s.remaining<quantity)fail(409,'剩余直播额度不足 '+quantity+' 次')
      const insert=db.prepare('INSERT INTO live_gacha_draws VALUES(?,?,?,?,?,?,?,?)')
      const results=[]
      if (s.catalog) {
        const stock=new Map(s.pool.map(p=>[p.id,stockState(catalog.rowById(p.id))]))
        const limits=new Map()
        for(const p of s.pool){
          const row=catalog.rowById(p.id)
          if(row?.user_limit>0){
            const won=db.prepare("SELECT COUNT(*) AS n FROM live_gacha_draws WHERE recipient=? AND json_extract(result,'$.prize.name')=?").get(b.recipientId,row.name).n
            limits.set(p.id,won)
          }
        }
        let units=0
        for(const p of s.pool){const st=stock.get(p.id);if(st.unlimited)units+=quantity;else units+=Math.min(st.stock_remaining,quantity)}
        if(units<quantity)fail(409,'奖池剩余库存不足 '+quantity+' 份')
        for(let i=0;i<quantity;i++){
          const exclude=new Set()
          for(const [id,count] of limits){
            const row=catalog.rowById(id)
            if(row&&count>=row.user_limit)exclude.add(id)
          }
          const base=s.baseReward||catalog.settings()
          const effective=catalog.effectiveWeights(s.pool,stock,{targets:base.targets||[],ratio:base.ratio||[],exclude})
          if(!effective.total||!effective.available.length)fail(409,'奖池没有可抽取的奖品')
          // 使用百万分比整数权重，兼容 8:5 这类不会整除的售罄权重分配。
          const scale=1000000
          const totalUnits=Math.max(1,Math.round(effective.total*scale))
          let pick=randomInt(totalUnits)
          let prizeId=effective.available[effective.available.length-1]
          for(const id of effective.available){
            const weight=Math.round((effective.effective.get(id)||0)*scale)
            if((pick-=weight)<0){prizeId=id;break}
          }
          const p=s.pool.find(x=>x.id===prizeId)
          const row=catalog.rowById(prizeId)
          if(!p||!row||!row.enabled)fail(409,'奖池配置已更新，请刷新场次')
          if(row.user_limit>0&&(limits.get(prizeId)||0)>=row.user_limit)fail(409,'该岛民已达到此奖品的单人中奖限制')
          if(!row.unlimited){
            const updated=db.prepare('UPDATE fortune_gacha_prizes SET stock_remaining=stock_remaining-1,updated_at=? WHERE id=? AND enabled=1 AND stock_remaining>0').run(time,prizeId)
            if(!updated.changes)fail(409,'奖品库存已售罄，请重试')
            stock.get(prizeId).stock_remaining--
          }
          if(row.user_limit>0)limits.set(prizeId,(limits.get(prizeId)||0)+1)
          const id=randomUUID()
          const probabilityPct=effective.probabilities.get(prizeId)||0
          const prize={...p,name:row.name,category:row.category,rarity:row.rarity,asset:assetFile(row,p.asset||''),assetId:row.asset_id||null,
            stock:row.unlimited?0:row.stock_remaining,stockUnlimited:!!row.unlimited,userLimit:row.user_limit,requiresManual:!!row.requires_manual,
            skippable:!!row.skippable,baseReward:!!row.base_reward,grantAmount:row.grant_amount,effectType:row.effect_type||'auto',rewardContent:row.reward_content||'',revealText:row.reveal_text||p.revealText||'',description:row.description||p.description||'',probabilityPct}
          const result={id,sessionId:s.id,revision:s.revision,prize,time,probabilityPct,effectiveWeight:effective.effective.get(prizeId)||0,totalWeight:effective.total}
          const state=settlePrize(prize,b.recipientId,id)
          insert.run(id,actor,requestAt(i),signature,s.id,b.recipientId,JSON.stringify(result),state)
          audit('live-gacha.roll',{id,actor,recipient:b.recipientId,session:s.id,catalog:true,probabilityPct})
          results.push(result)
        }
      } else {
        const sold=new Map(db.prepare("SELECT json_extract(result,'$.prize.id') AS id,COUNT(*) AS count FROM live_gacha_draws WHERE session=? GROUP BY 1").all(s.id).map(p=>[p.id,p.count]))
        const available=s.pool.reduce((n,p)=>n+Math.max(0,p.stock-(sold.get(p.id)||0)),0)
        if(available<quantity)fail(409,'奖池剩余库存不足 '+quantity+' 份')
        for(let i=0;i<quantity;i++){
          const pool=s.pool.filter(p=>(sold.get(p.id)||0)<p.stock)
          if(!pool.length)fail(409,'奖池剩余库存不足')
          let pick=randomInt(pool.reduce((n,p)=>n+p.weight,0))
          const prize=pool.find(p=>(pick-=p.weight)<0)
          sold.set(prize.id,(sold.get(prize.id)||0)+1)
          const id=randomUUID()
          const result={id,sessionId:s.id,revision:s.revision,prize,time}
          const state=settlePrize(prize,b.recipientId,id)
          insert.run(id,actor,requestAt(i),signature,s.id,b.recipientId,JSON.stringify(result),state)
          audit('live-gacha.roll',{id,actor,recipient:b.recipientId,session:s.id})
          results.push(result)
        }
      }
      db.prepare('UPDATE live_gacha_sessions SET remaining=remaining-? WHERE id=?').run(quantity,s.id)
      return response(results)
    })
  }
  function records(session,cursor=0) {
    return db.prepare('SELECT rowid AS cursor, id,recipient,operator,result,state FROM live_gacha_draws WHERE session=? AND rowid>? ORDER BY rowid LIMIT 100')
      .all(session,cursor).map(row=>({...row,result:JSON.parse(row.result)}))
  }
  function recordsPage(session,page) {
    get(session)
    if(!Number.isSafeInteger(page)||page<1||page>1000000) fail(400,'页码无效')
    const size=8
    const {total}=db.prepare('SELECT COUNT(*) AS total FROM live_gacha_draws WHERE session=?').get(session)
    const pages=Math.max(1,Math.ceil(total/size))
    page=Math.min(page,pages)
    const items=db.prepare('SELECT id,recipient,operator,result,state FROM live_gacha_draws WHERE session=? ORDER BY rowid DESC LIMIT ? OFFSET ?')
      .all(session,size,(page-1)*size).map(row=>({...row,result:JSON.parse(row.result)}))
    return {items,page,pages,total}
  }
  function manage(b) {
    return tx(()=>{
      const s=get(b.id)
      if (s.confirmed!==true && b.confirmed!==true) fail(409,'请刷新并确认场次修改')
      if (b.confirmed!==true || b.revision!==s.revision || typeof b.enabled!=='boolean') fail(409,'请刷新并确认场次修改')
      let pool=s.pool
      if(!s.catalog){
        const sold=new Map(db.prepare("SELECT json_extract(result,'$.prize.id') id,count(*) n FROM live_gacha_draws WHERE session=? GROUP BY 1").all(s.id).map(r=>[r.id,r.n]))
        pool=s.pool.map(p=>{
          const stock=b.stock?.[p.id]??p.stock
          if (!Number.isSafeInteger(stock)||stock<(sold.get(p.id)||0)) fail(400,'库存不能低于已抽数量')
          return {...p,stock}
        })
      } else if (b.stock) {
        fail(400,'正式奖池库存请在奖池管理中修改，不能按场次覆盖')
      }
      const total=b.limit===undefined?s.limit:b.limit
      if(!Number.isSafeInteger(total)||total<Math.max(1,s.used)||(b.limit!==undefined&&total>500))fail(400,'场次总额须在 1–500 之间且不能低于已用次数')
      const raw=JSON.parse(db.prepare('SELECT config FROM live_gacha_sessions WHERE id=?').get(s.id).config)
      const config={...raw,enabled:b.enabled,revision:s.revision+1}
      let weightsChanged=false
      if(!s.catalog)config.pool=pool
      else if(b.weights!==undefined){
        if(!b.weights||typeof b.weights!=='object'||Array.isArray(b.weights))fail(400,'场次权重配置格式无效')
        const nextWeights=new Map((raw.pool||[]).map(p=>[p.id,p.weight]))
        for(const [id,value] of Object.entries(b.weights)){
          if(!nextWeights.has(id))fail(400,'场次权重包含不存在的奖品：'+id)
          if(!Number.isSafeInteger(value)||value<0||value>10000)fail(400,'场次奖品权重须为 0–10000 的整数基点')
          nextWeights.set(id,value)
        }
        const sum=(raw.pool||[]).reduce((n,p)=>n+nextWeights.get(p.id),0)
        if(sum!==10000)fail(400,'场次奖池权重合计须为 10000，当前 '+sum)
        config.pool=(raw.pool||[]).map(p=>({...p,weight:nextWeights.get(p.id)}))
        weightsChanged=true
      }
      db.prepare('UPDATE live_gacha_sessions SET config=?,remaining=? WHERE id=?').run(JSON.stringify(config),total-s.used,s.id)
      audit('live-gacha.manage',{session:s.id,enabled:b.enabled,previousLimit:s.limit,limit:total,weightsChanged})
      return get(s.id)
    })
  }
  function preview(actor,b) {
    operator(actor)
    const s=get(b.sessionId)
    const time=now()
    if(b.revision!==undefined && b.revision!==s.revision) fail(409,'场次配置已更新，请刷新')
    if(!s.pool.length) fail(409,'场次奖池为空')
    if(s.catalog){
      const stock=new Map(s.pool.map(p=>[p.id,stockState(catalog.rowById(p.id))]))
      const base=s.baseReward||catalog.settings()
      const effective=catalog.effectiveWeights(s.pool,stock,{targets:base.targets||[],ratio:base.ratio||[]})
      if(!effective.total||!effective.available.length)fail(409,'奖池没有可预览的奖品')
      const scale=1000000, totalUnits=Math.max(1,Math.round(effective.total*scale))
      let pick=randomInt(totalUnits), prizeId=effective.available[effective.available.length-1]
      for(const id of effective.available){const weight=Math.round((effective.effective.get(id)||0)*scale);if((pick-=weight)<0){prizeId=id;break}}
      const p=s.pool.find(x=>x.id===prizeId), row=catalog.rowById(prizeId)
      if(!p||!row||!row.enabled)fail(409,'奖池配置已更新')
      const probabilityPct=effective.probabilities.get(prizeId)||0
      const prize={...p,name:row.name,category:row.category,rarity:row.rarity,asset:assetFile(row,p.asset||''),assetId:row.asset_id||null,
        stock:row.unlimited?0:row.stock_remaining,stockUnlimited:!!row.unlimited,grantAmount:row.grant_amount,effectType:row.effect_type||'auto',rewardContent:row.reward_content||'',revealText:row.reveal_text||p.revealText||'',description:row.description||p.description||'',probabilityPct}
      return {test:true,sessionId:s.id,revision:s.revision,time,prize,probabilityPct,effectiveWeight:effective.effective.get(prizeId)||0,totalWeight:effective.total}
    }
    const sold=new Map(db.prepare("SELECT json_extract(result,'$.prize.id') AS id,COUNT(*) AS count FROM live_gacha_draws WHERE session=? GROUP BY 1").all(s.id).map(p=>[p.id,p.count]))
    const pool=s.pool.filter(p=>(sold.get(p.id)||0)<p.stock)
    if(!pool.length)fail(409,'奖池没有可预览的奖品')
    let pick=randomInt(pool.reduce((n,p)=>n+p.weight,0))
    const prize=pool.find(p=>(pick-=p.weight)<0)
    return {test:true,sessionId:s.id,revision:s.revision,time,prize}
  }
  function handle(b) {
    return tx(()=>{
      const row=db.prepare('SELECT * FROM live_gacha_draws WHERE id=?').get(b.id)
      if (!row) fail(404,'中奖记录不存在')
      const kind=JSON.parse(row.result).prize.kind
      const allowed=kind==='physical'?['delivered']:kind==='voluntary_task'?['completed','deferred','waived']:kind==='special'?['delivered']:[]
      if (b.confirmed!==true || !['pending','deferred'].includes(row.state) ||
          row.state!==b.previous || !allowed.includes(b.state) || b.state===row.state) fail(409,'状态已变更或不允许此操作')
      db.prepare('UPDATE live_gacha_draws SET state=? WHERE id=?').run(b.state,row.id)
      audit('live-gacha.handle',{id:row.id,previous:row.state,state:b.state})
      return {ok:true}
    })
  }
  const sessions=()=>db.prepare('SELECT id FROM live_gacha_sessions ORDER BY rowid DESC LIMIT 100').all().map(r=>get(r.id))
  return {bind,publish,roll,preview,operator,get,sessions,manage,records,recordsPage,handle,
    catalog, catalogView:()=>catalog.view(), importCatalog:(b)=>catalog.importCatalog(b), setCatalogStock:(b)=>catalog.setStock(b),
    updateCatalogItem:(b)=>catalog.updateItem(b), updateCatalogWeights:(b)=>catalog.updateWeights(b),
    saveCatalogAsset:(b)=>catalog.saveAsset(b), setCatalogItemAsset:(b)=>catalog.setItemAsset(b),
    ledger:()=>catalog.ledgerRows(), entitlements:()=>catalog.entitlementRows(), manageEntitlement:(b)=>catalog.manageEntitlement(b)}
}
