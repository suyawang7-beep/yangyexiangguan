export function mountLiveGacha({root,request,confirmAction}){
 const api=(path,body)=>request('winter/live-gacha/'+path,body)
 root.innerHTML=`<h2>福祸相依扭蛋机</h2>
 <p><a href="/prank-gacha/index.html">打开直播操作台</a></p>
 <fieldset><legend>岛主直播权限</legend><input id="operator" aria-label="岛民编号" placeholder="BZI-…"><button id="grant">授权</button><button id="revoke">撤销</button></fieldset>
 <fieldset><legend>场次与独立奖池</legend><label>开始时间 <input id="start" placeholder="2026-12-28T18:00:00+08:00"></label>
 <label>结束时间 <input id="end" placeholder="2026-12-28T22:00:00+08:00"></label>
 <label>直播额度 <input id="limit" type="number" min="1"></label>
 <div style="overflow:auto"><table><thead><tr><th>奖品 ID</th><th>名称</th><th>权重（基点）</th><th>库存</th><th>发放</th><th>正式商品 ID</th><th>素材</th></tr></thead><tbody id="pool"></tbody></table></div>
 <button id="add">添加奖品</button><button id="publish">发布场次（默认关闭）</button></fieldset>
 <h3>管理库存与开关</h3><select id="sessions" aria-label="场次"></select><button id="refresh">刷新</button>
 <div id="stocks"></div><h3>中奖记录与履行</h3><div id="records"></div><button id="more">下一页</button><p id="notice" role="status"></p>`
 const $=id=>root.querySelector('#'+id)
 const notice=s=>{$('notice').textContent=s}
 const bind=(id,fn)=>{$(id).onclick=async()=>{try{await fn()}catch(e){notice(e.message)}}}
 let sessions=[],cursor=0
 function add(){
  const row=$('pool').insertRow()
  const controls=['test-prize','测试奖品','10000','10'].map(value=>Object.assign(document.createElement('input'),{value}))
  const kind=document.createElement('select')
  for(const [value,title] of [['physical','实体待发放'],['voluntary_task','自愿整活'],['virtual','虚拟入库']])kind.add(new Option(title,value))
  controls.push(kind,document.createElement('input'),Object.assign(document.createElement('input'),{placeholder:'01-jiu-coins-3.png'}))
  controls.forEach((node,i)=>{node.setAttribute('aria-label',['奖品 ID','名称','权重','库存','发放','正式商品 ID','素材文件'][i]);row.insertCell().append(node)})
 }
 add()
 async function render(reset=true){
  if(reset)cursor=0
  const s=sessions.find(s=>s.id===$('sessions').value)
  if(!s)return
  const box=$('stocks');box.replaceChildren()
  const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=s.enabled
  const label=document.createElement('label');label.append(enabled,' 开放场次 · 剩余 '+s.remaining+' 次');box.append(label)
  const stock={}
  for(const p of s.pool){
   const row=document.createElement('label')
   const field=document.createElement('input');field.type='number';field.min=0;field.value=p.stock
   stock[p.id]=field;row.append(p.name+' 总库存 ',field);box.append(row)
  }
  const save=document.createElement('button');save.textContent='保存库存和开关';box.append(save)
  save.onclick=async()=>{try{
   if(!await confirmAction('确认保存场次库存和开关？'))return
   await api('manage',{id:s.id,revision:s.revision,enabled:enabled.checked,stock:Object.fromEntries(Object.entries(stock).map(([k,v])=>[k,Number(v.value)])),confirmed:true});await refresh()
  }catch(e){notice(e.message)}}
  const records=await api('records?id='+encodeURIComponent(s.id)+'&cursor='+cursor)
  const list=$('records');list.replaceChildren()
  if(!records.length)list.textContent='本页暂无记录'
  for(const r of records){
   const row=document.createElement('p')
   const states={pending:'待处理',delivered:'已发放',completed:'已完成',deferred:'已延期',waived:'已豁免'}
   row.textContent=[r.result.prize.name,r.recipient,r.operator,new Date(r.result.time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}),states[r.state]].join(' · ')
   const actions=r.result.prize.kind==='physical'?['delivered']:r.result.prize.kind==='voluntary_task'?['completed','deferred','waived']:[]
   if(['pending','deferred'].includes(r.state))for(const state of actions.filter(s=>s!==r.state)){
    const b=document.createElement('button');b.textContent=states[state];row.append(b)
    b.onclick=async()=>{try{if(await confirmAction('确认标记为'+states[state]+'？')){await api('handle',{id:r.id,previous:r.state,state,confirmed:true});await render()}}catch(e){notice(e.message)}}
   }
   list.append(row)
  }
  $('more').disabled=records.length<100
  $('more').onclick=()=>{cursor=records.at(-1).cursor;render(false).catch(e=>notice(e.message))}
 }
 async function refresh(id=$('sessions').value){
  sessions=await api('sessions')
  $('sessions').replaceChildren(...sessions.map(s=>new Option(s.start+' · '+s.id,s.id)))
  if(sessions.some(s=>s.id===id))$('sessions').value=id
  await render()
 }
 $('sessions').onchange=()=>render().catch(e=>notice(e.message))
 bind('refresh',()=>refresh())
 bind('add',add)
 for(const [id,enabled] of [['grant',true],['revoke',false]])bind(id,async()=>{
  if(await confirmAction('确认变更该岛民的直播操作权限？')){await api('operator',{id:$('operator').value.trim(),enabled,confirmed:true});notice('权限已更新')}
 })
 bind('publish',async()=>{
  const pool=[...$('pool').rows].map(row=>{
   const [id,name,weight,stock,kind,productId,asset]=[...row.querySelectorAll('input,select')].map(e=>e.value.trim())
   return {id,name,weight:Number(weight),stock:Number(stock),kind,productId,asset}
  })
  if(!await confirmAction('确认发布该独立奖池？场次初始关闭。'))return
  const s=await api('publish',{start:$('start').value,end:$('end').value,limit:Number($('limit').value),pool,enabled:false,confirmed:true})
  await refresh(s.id);notice('奖池已发布')
 })
 refresh().catch(e=>notice(e.message))
}
