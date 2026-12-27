const el=id=>document.getElementById(id)
if(location.pathname.endsWith('/index.html')&&location.hash.startsWith('#screen='))location.replace('screen.html'+location.hash)
const screen=location.pathname.endsWith('/screen.html')
const stage=screen?nightStage(el('stage')):null
let session, recipientRequest, last, channel
const room=screen?location.hash.slice(8):(history.state?.gachaRoom||crypto.randomUUID())
if(!screen)history.replaceState({...history.state,gachaRoom:room},'')
channel=new BroadcastChannel('prank-gacha-'+room)
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const play=prize=>{
 const art=/^[a-z0-9-]+\.(png|webp)$/.test(prize.asset||'')?'<img src="'+prize.asset+'" alt="">':'<span class="symbol" aria-hidden="true">✧</span>'
 stage.play({start:Date.now(),sec:8,demo:prize.demo===true,onReveal:()=>channel.postMessage({revealSound:prize.soundId}),html:'<div class="scene play"><div class="category">✦ '+(prize.kind==='voluntary_task'?'自愿整活':'直播揭晓')+' ✦</div>'+art+'<h3>'+escape(prize.name)+'</h3></div>'})
}
if(screen){
 document.body.classList.add('screen-only');

 channel.onmessage=e=>{
  if(e.data?.ping){channel.postMessage({ready:true});return}
  if(typeof e.data?.name!=='string')return
  play(e.data)
  if(e.data.demo)channel.postMessage({demoPlaying:true})
 }
 channel.postMessage({ready:true})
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
  channel.postMessage({...prize,soundId:id})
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
 }).catch(e=>report(e.message))
 el('load').onclick=async()=>{try{session=await api('session?id='+encodeURIComponent(el('session').value.trim()));report('直播剩余 '+session.remaining+' 次');el('roll').disabled=false;await history()}catch(e){report(e.message)}}
 el('find').onclick=async()=>{try{const d=await api('find?q='+encodeURIComponent(el('query').value));el('recipient').replaceChildren(...d.items.map(u=>new Option(u.nickname+' · '+u.id,u.id)))}catch(e){report(e.message)}}
 let screenWindow, demoPending=false, demoTimer
 const demoStatus=message=>{el('demo-status').textContent=message}
 function openScreen(){
  if(screenWindow&&!screenWindow.closed){screenWindow.focus();return true}
  // Same-origin, fixed destination. Detach the opener before loading the screen.
  screenWindow=window.open('about:blank','gacha-screen-'+room)
  if(!screenWindow){demoStatus('浏览器拦截了弹窗，请允许本站弹窗后重试。');return false}
  screenWindow.opener=null
  screenWindow.location.replace('screen.html#screen='+room)
  return true
 }
 el('pop').onclick=()=>{if(openScreen())demoStatus('正在打开独立播报窗口…')}
 const broadcast=prize=>{const publicPrize={name:prize.name,asset:prize.asset,kind:prize.kind};sendShow(publicPrize)}
 channel.onmessage=e=>{
  if(e.data?.revealSound&&currentSound?.id===e.data.revealSound&&!currentSound.revealed){
   currentSound.revealed=true
   void sound(currentSound.kind==='voluntary_task'?'joke':'chime',currentSound.id)
  }
  if(e.data?.demoPlaying){
   clearTimeout(demoTimer)
   demoTimer=null
   demoStatus('独立窗口正在播放排练 · 不扣额度')
  }
  if(!e.data?.ready)return
  if(demoPending){
   demoPending=false
   sendShow({name:'排练用扭蛋 · 不发奖',demo:true,kind:'voluntary_task'})
  }else if(!demoTimer){
   demoStatus('独立窗口已连接')
  }
 }
 el('demo').onclick=()=>{
  void unlockAudio()
  clearTimeout(demoTimer)
  demoPending=true
  if(!openScreen()){demoPending=false;return}
  demoStatus('正在连接独立窗口并启动排练…')
  demoTimer=setTimeout(()=>{
   demoTimer=null
   demoPending=false
   demoStatus('未收到播报窗口响应，请重新打开独立窗口后再试。')
  },6000)
  channel.postMessage({ping:true})
 }
 el('replay').onclick=()=>{void unlockAudio();broadcast(last)}
 el('roll').onclick=async()=>{
  if(!session||(!recipientRequest&&!el('recipient').value))return
  if(!confirm(recipientRequest?'重试上一次代抽？':'确认为 '+el('recipient').selectedOptions[0].textContent+' 消耗 1 次直播额度？'))return
  void unlockAudio()
  el('roll').disabled=true
  recipientRequest??={themeId:'prank_live',sessionId:session.id,revision:session.revision,recipientId:el('recipient').value,requestId:crypto.randomUUID()}
  try{
   const result=await api('roll',recipientRequest)
   recipientRequest=null
   last=result.prize;broadcast(last);el('replay').disabled=false
   report('已记录 · '+last.name);await history()
  }catch(e){report(e.message+'。再次点击将重试原请求。')}
  finally{el('roll').disabled=false}
 }
}
