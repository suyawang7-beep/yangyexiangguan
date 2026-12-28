import { randomInt, randomUUID } from 'node:crypto'

const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }) }
export function createLiveGacha({db,tx,now,verify,audit,grant}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_gacha_operators(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS live_gacha_sessions(id TEXT PRIMARY KEY, config TEXT NOT NULL, remaining INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS live_gacha_draws(id TEXT PRIMARY KEY, operator TEXT NOT NULL,
      request TEXT NOT NULL, signature TEXT NOT NULL, session TEXT NOT NULL, recipient TEXT NOT NULL,
      result TEXT NOT NULL, state TEXT NOT NULL, UNIQUE(operator,request));
  `)
  const get = id => {
    const row = db.prepare('SELECT * FROM live_gacha_sessions WHERE id=?').get(id)
    if (!row) fail(404,'未找到直播场次')
    const used=db.prepare('SELECT COUNT(*) AS count FROM live_gacha_draws WHERE session=?').get(id).count
    return {...JSON.parse(row.config),id,remaining:row.remaining,used,limit:row.remaining+used}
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
          !Array.isArray(b.pool) || b.pool.length===0 || b.pool.length>100 ||
          !Number.isFinite(Date.parse(b.start)) || !(Date.parse(b.start)<Date.parse(b.end))) fail(400,'请核对场次和额度')
      const seen=new Set()
      const pool=b.pool.map(p=>{
        if (!/^[a-z0-9-]{1,80}$/.test(p.id) || seen.has(p.id) || typeof p.name!=='string' || !p.name.trim() || p.name.length>100 ||
          !Number.isSafeInteger(p.weight) || p.weight<1 || !Number.isSafeInteger(p.stock) || p.stock<1 ||
          !['physical','voluntary_task','virtual'].includes(p.kind) ||
          (p.kind==='virtual' && !grant?.validate(p.productId))) fail(400,'奖品、库存或发放映射未确认')
        seen.add(p.id)
        // 虚拟奖励在发布时固定发放快照，避免后续商店或主档状态变化影响已发布场次。
        const snapshot=p.kind==='virtual'?grant?.snapshot?.(p.productId)??null:null
        return {id:p.id,name:p.name,weight:p.weight,stock:p.stock,kind:p.kind,asset:/^[a-z0-9-]+\.(png|webp)$/.test(p.asset||"")?p.asset:"",productId:p.productId??null,...(snapshot?{grant:snapshot}:{})}
      })
      if (pool.reduce((n,p)=>n+p.weight,0)!==10000) fail(400,'奖池权重须合计 10000')
      const id=randomUUID()
      const config={enabled:b.enabled,start:new Date(b.start).toISOString(),end:new Date(b.end).toISOString(),pool,revision:1}
      db.prepare('INSERT INTO live_gacha_sessions VALUES(?,?,?)').run(id,JSON.stringify(config),b.limit)
      audit('live-gacha.publish',{id,limit:b.limit})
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
      const sold=new Map(db.prepare("SELECT json_extract(result,'$.prize.id') AS id,COUNT(*) AS count FROM live_gacha_draws WHERE session=? GROUP BY 1").all(s.id).map(p=>[p.id,p.count]))
      if(s.remaining<quantity)fail(409,'剩余直播额度不足 '+quantity+' 次')
      const available=s.pool.reduce((n,p)=>n+Math.max(0,p.stock-(sold.get(p.id)||0)),0)
      if(available<quantity)fail(409,'奖池剩余库存不足 '+quantity+' 份')
      const insert=db.prepare('INSERT INTO live_gacha_draws VALUES(?,?,?,?,?,?,?,?)')
      const results=[]
      for(let i=0;i<quantity;i++){
        const pool=s.pool.filter(p=>(sold.get(p.id)||0)<p.stock)
        let pick=randomInt(pool.reduce((n,p)=>n+p.weight,0))
        const prize=pool.find(p=>(pick-=p.weight)<0)
        sold.set(prize.id,(sold.get(prize.id)||0)+1)
        const id=randomUUID()
        const result={id,sessionId:s.id,revision:s.revision,prize,time}
        if(prize.kind==='virtual')grant.deliver(b.recipientId,prize.productId,id,prize.grant||null)
        insert.run(id,actor,requestAt(i),signature,s.id,b.recipientId,JSON.stringify(result),prize.kind==='virtual'?'delivered':'pending')
        audit('live-gacha.roll',{id,actor,recipient:b.recipientId,session:s.id})
        results.push(result)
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
      if (b.confirmed!==true || b.revision!==s.revision || typeof b.enabled!=='boolean') fail(409,'请刷新并确认场次修改')
      const sold=new Map(db.prepare("SELECT json_extract(result,'$.prize.id') id,count(*) n FROM live_gacha_draws WHERE session=? GROUP BY 1").all(s.id).map(r=>[r.id,r.n]))
      const pool=s.pool.map(p=>{
        const stock=b.stock?.[p.id]??p.stock
        if (!Number.isSafeInteger(stock)||stock<(sold.get(p.id)||0)) fail(400,'库存不能低于已抽数量')
        return {...p,stock}
      })
      const total=b.limit===undefined?s.limit:b.limit
      if(!Number.isSafeInteger(total)||total<Math.max(1,s.used)||(b.limit!==undefined&&total>500))fail(400,'场次总额须在 1–500 之间且不能低于已用次数')
      const {remaining,id,used,limit,...config}=s
      db.prepare('UPDATE live_gacha_sessions SET config=?,remaining=? WHERE id=?').run(JSON.stringify({...config,pool,enabled:b.enabled,revision:s.revision+1}),total-used,s.id)
      audit('live-gacha.manage',{session:s.id,enabled:b.enabled,previousLimit:limit,limit:total})
      return get(s.id)
    })
  }
  function handle(b) {
    return tx(()=>{
      const row=db.prepare('SELECT * FROM live_gacha_draws WHERE id=?').get(b.id)
      if (!row) fail(404,'中奖记录不存在')
      const kind=JSON.parse(row.result).prize.kind
      const allowed=kind==='physical'?['delivered']:kind==='voluntary_task'?['completed','deferred','waived']:[]
      if (b.confirmed!==true || !['pending','deferred'].includes(row.state) ||
          row.state!==b.previous || !allowed.includes(b.state) || b.state===row.state) fail(409,'状态已变更或不允许此操作')
      db.prepare('UPDATE live_gacha_draws SET state=? WHERE id=?').run(b.state,row.id)
      audit('live-gacha.handle',{id:row.id,previous:row.state,state:b.state})
      return {ok:true}
    })
  }
  const sessions=()=>db.prepare('SELECT id FROM live_gacha_sessions ORDER BY rowid DESC LIMIT 100').all().map(r=>get(r.id))
  return {bind,publish,roll,operator,get,sessions,manage,records,recordsPage,handle}
}
