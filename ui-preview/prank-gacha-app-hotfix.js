const el=id=>document.getElementById(id)
if(location.pathname.endsWith('/index.html')&&location.hash.startsWith('#screen='))location.replace('screen.html'+location.hash)
const screen=location.pathname.endsWith('/screen.html')
const stage=screen?nightStage(el('stage')):null
let session, recipientRequest, last, channel, sharedChannel
const room=screen?(location.hash.slice(8)||'default'):(history.state?.gachaRoom||'live-main')
if(!screen)history.replaceState({...history.state,gachaRoom:room},'')
channel=new BroadcastChannel('prank-gacha-'+room)
sharedChannel=new BroadcastChannel('prank-gacha-live-shared')
const STORAGE_KEY='buzhi.prank.gacha.broadcast'
let lastPlayedId=''
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const play=prize=>{
 const sid=prize.soundId||''
 if(sid&&sid===lastPlayedId)return
 if(sid)lastPlayedId=sid
 const art=/^[a-z0-9-]+\.(png|webp)$/.test(prize.asset||'')?'<img src="'+prize.asset+'" alt="">':'<span class="symbol" aria-hidden="true">✧</span>'
 stage.play({start:Date.now(),sec:8,demo:prize.demo===true,onReveal:()=>{
  const msg={revealSound:prize.soundId}
  channel.postMessage(msg)
  sharedChannel.postMessage(msg)
 },html:'<div class="scene play"><div class="category">✦ '+(prize.kind==='voluntary_task'?'自愿整活':'直播揭晓')+' ✦</div>'+art+'<h3>'+escape(prize.name)+'</h3></div>'})
}
function postToScreen(msg){
 channel.postMessage(msg)
 sharedChannel.postMessage(msg)
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({...msg,_ts:Date.now(),_nonce:Math.random()}))}catch{}
}
if(screen){
 document.body.classList.add('screen-only')
 const onScreenMsg=data=>{
  if(!data||typeof data!=='object')return
  if(data.ping){
   channel.postMessage({ready:true})
   sharedChannel.postMessage({ready:true})
   return
  }
  if(typeof data.name!=='string')return
  play(data)
  if(data.demo){
   channel.postMessage({demoPlaying:true})
   sharedChannel.postMessage({demoPlaying:true})
  }
 }
 channel.onmessage=e=>onScreenMsg(e.data)
 sharedChannel.onmessage=e=>onScreenMsg(e.data)
 window.addEventListener('storage',e=>{
  if(e.key!==STORAGE_KEY||!e.newValue)return
  try{onScreenMsg(JSON.parse(e.newValue))}catch{}
 })
 channel.postMessage({ready:true})
 sharedChannel.postMessage({ready:true})
}else{
 const report=s=>el('status').textContent=s
 let audioContext, audioEnabled=true, currentSound
 const buffers=new Map()
 async function unlockAudio(){
  if(!audioEnabled)return
  try{
   audioContext??=new AudioContext()
   await audioContext.resume()
  }catch{el('sound-status').textContent='浏览器未允许播音，请再点一次开启音效。'}
 }
 async function sound(name,id){
  if(!audioEnabled||!audioContext||currentSound?.id!==id)return
  try{
   if(!buffers.has(name)){
    const loading=fetch(name+'.mp3').then(r=>{
     if(!r.ok)throw Error('音效读取失败')
     return r.arrayBuffer()
    }).then(b=>audioContext.decodeAudioData(b)).catch(e=>{buffers.delete(name);throw e})
    buffers.set(name,loading)
   }
   const buffer=await buffers.get(name)
   if(!audioEnabled||currentSound?.id!==id)return
   const source=audioContext.createBufferSource()
   const volume=audioContext.createGain()
   volume.gain.value=Number(el('sound-volume').value)/100
   source.buffer=buffer;source.connect(volume).connect(audioContext.destination)
   currentSound.sources.add(source)
   source.onended=()=>currentSound?.sources.delete(source)
   source.start()
  }catch{el('sound-status').textContent='音效加载失败，请刷新重试。'}
 }
 function stopSounds(){
  for(const source of currentSound?.sources||[])source.stop()
  currentSound=null
 }
 function sendShow(prize){
  stopSounds()
  const id=crypto.randomUUID()
  currentSound={id,kind:prize.kind,sources:new Set(),revealed:false}
  postToScreen({...prize,soundId:id})
  void sound('crank',id)
 }
 el('sound').onclick=()=>{
  audioEnabled=!audioEnabled
  el('sound').setAttribute('aria-pressed',String(audioEnabled))
  el('sound').textContent=audioEnabled?'音效已开':'音效已关'
  if(!audioEnabled)stopSounds()
  else void unlockAudio()
 }
 el('sound-volume').oninput=()=>void unlockAudio()
 async function api(path,body){
  const token=sessionStorage.getItem('buzhi-online-token')
  if(!token)throw Error('请先登录岛民账号')
  const r=await fetch('/api/winter/live-gacha/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body&&JSON.stringify(body)})
  const data=await r.json()
  if(!r.ok)throw Error(data.error)
  return data
 }
 async function history(){
  const rows=await api('records?id='+encodeURIComponent(session.id))
  el('history').replaceChildren(...rows.slice(-8).reverse().map(r=>Object.assign(document.createElement('p'),{textContent:r.result.prize.name+' · '+r.recipient})))
 }
 api('sessions').then(sessions=>{
  el('session').replaceChildren(...sessions.map(s=>new Option(new Date(s.start).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · 剩余 '+s.remaining+' 次',s.id)))
  if(sessions.length)el('load').click()
  else report('暂无已开放的直播场次，请先在后台勾选「开放场次」并保存。')
 }).catch(e=>report(e.message))
 el('load').onclick=async()=>{try{recipientRequest=null;session=await api('session?id='+encodeURIComponent(el('session').value.trim()));report('已读取场次 · 剩余 '+session.remaining+' 次（请查找并选定收奖岛民后点「确认代抽」）');el('roll').disabled=false;await history()}catch(e){report('读取场次失败：'+e.message)}}
 el('find').onclick=async()=>{try{const d=await api('find?q='+encodeURIComponent(el('query').value));el('recipient').replaceChildren(...d.items.map(u=>new Option(u.nickname+' · '+u.id,u.id)));if(!d.items.length)report('未找到匹配的已认证岛民，请更换关键词重试');else report('已找到 '+d.items.length+' 位岛民，请选择后点击「确认代抽」')}catch(e){report('查找失败：'+e.message)}}
 let screenWindow, demoPending=false, pendingPrize=null, demoTimer, screenReady=false
 const demoStatus=message=>{el('demo-status').textContent=message}
 function openScreen(){
  if(screenWindow&&!screenWindow.closed){screenWindow.focus();return true}
  screenWindow=window.open('screen.html#screen='+room,'gacha-screen-'+room)
  if(!screenWindow){demoStatus('浏览器拦截了弹窗，请允许本站弹窗后重试。');return false}
  return true
 }
 el('pop').onclick=()=>{if(openScreen())demoStatus('正在打开独立播报窗口…')}
 const broadcast=prize=>{
  const publicPrize={name:prize.name,asset:prize.asset,kind:prize.kind}
  if(screenReady){sendShow(publicPrize);return}
  pendingPrize=publicPrize
  if(openScreen()){
   demoStatus('正在唤醒独立播报窗口播放开奖动画…')
   setTimeout(()=>{if(pendingPrize===publicPrize){pendingPrize=null;sendShow(publicPrize)}},900)
  }
 }
 const onControlMsg=data=>{
  if(!data||typeof data!=='object')return
  if(data.revealSound&&currentSound?.id===data.revealSound&&!currentSound.revealed){
   currentSound.revealed=true
   void sound(currentSound.kind==='voluntary_task'?'joke':'chime',currentSound.id)
  }
  if(data.demoPlaying){
   clearTimeout(demoTimer)
   demoTimer=null
   demoStatus('独立窗口正在播放排练 · 不扣额度')
  }
  if(!data.ready)return
  screenReady=true
  if(pendingPrize){
   const p=pendingPrize;pendingPrize=null
   sendShow(p)
   demoStatus('独立窗口已连接并开始播放')
   return
  }
  if(demoPending){
   demoPending=false
   sendShow({name:'排练用扭蛋 · 不发奖',demo:true,kind:'voluntary_task'})
  }else if(!demoTimer){
   demoStatus('独立窗口已连接')
  }
 }
 channel.onmessage=e=>onControlMsg(e.data)
 sharedChannel.onmessage=e=>onControlMsg(e.data)
 el('demo').onclick=()=>{
  void unlockAudio()
  clearTimeout(demoTimer)
  demoPending=true
  if(!openScreen()){demoPending=false;return}
  demoStatus('正在连接独立窗口并启动排练…')
  demoTimer=setTimeout(()=>{
   demoTimer=null
   demoPending=false
   demoStatus('未收到播报窗口响应，请确认独立窗口已打开且在同一浏览器中。')
  },6000)
  postToScreen({ping:true})
 }
 el('replay').onclick=()=>{if(!last)return;void unlockAudio();broadcast(last)}
 el('roll').onclick=async()=>{
  if(!session){report('请先点击「读取场次」');return}
  const recId=el('recipient').value
  if(!recipientRequest&&!recId){report('请先在「搜寻已认证岛民」里输入昵称点「查找」并选定一位收奖岛民！');return}
  if(recipientRequest&&(recipientRequest.sessionId!==session.id||recipientRequest.revision!==session.revision)){recipientRequest=null}
  if(!confirm(recipientRequest?'重试上一次代抽？':'确认为 '+el('recipient').selectedOptions[0].textContent+' 消耗 1 次直播额度？'))return
  void unlockAudio()
  el('roll').disabled=true
  recipientRequest??={themeId:'prank_live',sessionId:session.id,revision:session.revision,recipientId:recId,requestId:crypto.randomUUID()}
  try{
   const result=await api('roll',recipientRequest)
   recipientRequest=null
   const prize=result?.prize||result?.result?.prize
   if(!prize||typeof prize.name!=='string')throw Error('开奖结果缺少奖品名称')
   last=prize;broadcast(last);el('replay').disabled=false
   report('✓ 代抽成功：'+last.name)
   try{
    session=await api('session?id='+encodeURIComponent(session.id))
    report('✓ 代抽成功：'+last.name+'（本场剩余 '+session.remaining+' 次）')
   }catch{}
   await history()
  }catch(e){
   const msg=e.message||String(e)
   if(/无权限|权限|未开放|不在.*时间|已结束|未开始|已更新|不存在|额度|库存|无效/.test(msg)){
    recipientRequest=null
    report('代抽未执行：'+msg)
   }else{
    report('代抽请求异常：'+msg+'（再次点击将安全重试原请求）')
   }
  }
  finally{el('roll').disabled=false}
 }
}
