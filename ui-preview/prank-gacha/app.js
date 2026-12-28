const el=id=>document.getElementById(id)
if(location.pathname.endsWith('/index.html')&&location.hash.startsWith('#screen='))location.replace('screen.html'+location.hash)
const screen=location.pathname.endsWith('/screen.html')
const stage=screen?nightStage(el('stage')):null
let session, recipientRequest, channel
let lastPrizes=[], lastWinnerName='神秘岛民', lastSec=8
const room=screen?location.hash.slice(8):crypto.randomUUID()

channel=new BroadcastChannel('prank-gacha-'+room)
const FX_BY_CATEGORY={
  '虚拟奖励及特殊权益':'fortune',
  '实体及福利奖励':'fortune',
  '无厘头及整蛊奖励':'absurd',
  '整活任务及惩罚':'trick',
  '命运特殊道具':'destiny',
}
const FX_VALUES=new Set(['fortune','absurd','trick','destiny'])
function fxForPrize(prize){
  const requested=prize?.fx||prize?.effectType
  if(FX_VALUES.has(requested))return requested
  if(prize?.category&&FX_BY_CATEGORY[prize.category])return FX_BY_CATEGORY[prize.category]
  const text=String(prize?.category||'')
  if(/命运|特殊/.test(text))return 'destiny'
  if(/整活|任务|惩罚/.test(text))return 'trick'
  if(/无厘头|整蛊/.test(text))return 'absurd'
  return 'fortune'
}
function maskName(optionText){
  const nickname=String(optionText||'').split(' · ')[0].trim()
  if(!nickname)return '神秘岛民'
  return nickname.length<=1?nickname+'**':nickname.slice(0,1)+'**'
}
const play=prize=>{
  stage.play({
    title:prize.title||prize.name||'',
    caption:prize.caption||prize.revealText||prize.rewardContent||'',
    name:prize.winner||prize.winnerName||'神秘岛民',
    fx:prize.fx||fxForPrize(prize),
    image:prize.image||prize.asset||'',
    demo:prize.demo===true,
    rarity:prize.rarity||'',
    start:prize.start||Date.now(),
    sec:prize.sec||8,
    quick:prize.quick===true,
  })
}
if(screen){
  document.body.classList.add('screen-only')
  channel.onmessage=e=>{
    if(e.data?.skip){stage?.skip?.();return}
    if(e.data?.reset){stage?.reset?.();return}
    if(e.data?.ping){channel.postMessage({ready:true});return}
    if(typeof e.data?.title!=='string')return
    play(e.data)
    if(e.data.demo)channel.postMessage({demoPlaying:true})
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stage?.reset?.()})
  channel.postMessage({ready:true})
}else{
  const report=s=>el('status').textContent=s
  let audioContext, audioEnabled=true, currentSound
  const buffers=new Map()
  let showQueue=[], showTimer=null, currentShow=null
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
    if(currentSound?.revealTimer)clearTimeout(currentSound.revealTimer)
    for(const source of currentSound?.sources||[])source.stop()
    currentSound=null
    el('skip').disabled=true
  }
  function showItem(prize,{demo=false,winner='神秘岛民',sec=8}={}){
    return {
      title:prize.name||'',
      caption:prize.revealText||prize.caption||prize.rewardContent||'',
      winner,
      image:prize.asset||prize.image||'',
      fx:fxForPrize(prize),
      rarity:prize.rarity||'',
      kind:prize.kind||'physical',
      demo:demo===true,
      sec,
    }
  }
  function sendShow(item){
    stopSounds()
    const id=crypto.randomUUID()
    item.start=Date.now()
    currentSound={id,kind:item.kind,sources:new Set(),revealed:false,revealTimer:null}
    currentSound.revealTimer=setTimeout(()=>{
      if(currentSound?.id!==id||currentSound.revealed)return
      currentSound.revealed=true
      currentSound.revealTimer=null
      void sound(currentSound.kind==='voluntary_task'?'joke':'chime',id)
    },3160)
    channel.postMessage({...item,soundId:id})
    el('skip').disabled=false
    void sound('crank',id)
  }
  function stopQueue(){
    if(showTimer)clearTimeout(showTimer)
    showTimer=null;showQueue=[];currentShow=null
    el('skip').disabled=true
  }
  function playNext(){
    if(!showQueue.length){showTimer=null;currentShow=null;el('skip').disabled=true;return}
    currentShow=showQueue.shift()
    sendShow(currentShow)
    showTimer=setTimeout(playNext,3160+Math.max(1,Number(currentShow.sec)||8)*1000+120)
  }
  function queuePrizes(prizes,{demo=false,winner='神秘岛民',sec=8}={}){
    if(!Array.isArray(prizes)||!prizes.length)return
    stopQueue()
    showQueue=prizes.map(prize=>showItem(prize,{demo,winner,sec}))
    playNext()
  }
  function resetShow(){
    stopQueue()
    stopSounds()
    channel.postMessage({reset:true})
  }
  function skipCurrent(){
    if(currentSound&&!currentSound.revealed){
      if(currentSound.revealTimer)clearTimeout(currentSound.revealTimer)
      currentSound.revealTimer=null
      currentSound.revealed=true
      void sound(currentSound.kind==='voluntary_task'?'joke':'chime',currentSound.id)
    }
    channel.postMessage({skip:true})
  }
  el('sound').onclick=()=>{
    audioEnabled=!audioEnabled
    el('sound').setAttribute('aria-pressed',String(audioEnabled))
    el('sound').textContent=audioEnabled?'音效已开':'音效已关'
    if(!audioEnabled)stopSounds()
    else void unlockAudio()
  }
  el('sound-volume').oninput=()=>void unlockAudio()
  el('skip').onclick=()=>{void unlockAudio();skipCurrent()}
  async function api(path,body){
    const token=sessionStorage.getItem('buzhi-online-token')
    if(!token)throw Error('请先登录岛民账号')
    const r=await fetch('/api/winter/live-gacha/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body&&JSON.stringify(body)})
    const data=await r.json()
    if(!r.ok)throw Object.assign(new Error(data.error),{status:r.status})
    return data
  }
  const pendingKey='buzhi.live-gacha.pending'
  try{recipientRequest=JSON.parse(sessionStorage.getItem(pendingKey)||'null')}catch{sessionStorage.removeItem(pendingKey)}
  function savePending(value){
    recipientRequest=value
    if(value)sessionStorage.setItem(pendingKey,JSON.stringify(value))
    else sessionStorage.removeItem(pendingKey)
  }
  let recordPage=1, pageRequest=0
  async function history(page=1){
    const request=++pageRequest
    const id=session.id
    const data=await api('records?id='+encodeURIComponent(id)+'&page='+page)
    if(request!==pageRequest||session?.id!==id)return
    recordPage=data.page
    el('history').replaceChildren(...data.items.map(r=>Object.assign(document.createElement('p'),{textContent:r.result.prize.name+' · '+r.recipient})))
    if(!data.total)el('history').textContent='暂无正式中奖记录'
    el('page-state').textContent='第 '+data.page+' / '+data.pages+' 页 · '+data.total+' 条'
    el('prev-page').disabled=data.page<=1
    el('next-page').disabled=data.page>=data.pages
  }
  for(const [id,delta] of [['prev-page',-1],['next-page',1]]){
    el(id).onclick=()=>history(recordPage+delta).catch(e=>report(e.message))
  }
  function renderProbabilities(s){
    const box=el('probabilities')
    if(!box)return
    const pool=Array.isArray(s?.pool)?s.pool:[]
    if(!pool.length){box.textContent='本场次暂无奖品';return}
    const items=pool.map(p=>{
      const prob=typeof p.probabilityPct==='number'?p.probabilityPct:(Number(p.weight)||0)/100
      return {name:p.name,rarity:p.rarity||'',prob,soldOut:!!p.soldOut,stock:p.stockUnlimited?'不限':(p.stockRemaining??p.stock??0)}
    }).sort((a,b)=>b.prob-a.prob)
    box.replaceChildren(...items.map(p=>Object.assign(document.createElement('p'),{textContent:`${p.rarity?p.rarity+' · ':''}${p.name} · ${p.prob.toFixed(2)}%${p.soldOut?' · 已售罄（权重已转入基础奖励）':' · 余 '+p.stock}`})))
    if(s.catalog&&items.some(p=>p.soldOut))box.append(Object.assign(document.createElement('p'),{className:'muted',textContent:'售罄奖品的权重按 8:5 转入基础金币奖励；概率随库存实时变化。'}))
  }
  function showQuota(s){
    el('remaining').textContent='正式直播剩余 '+s.remaining+' 次'
    const option=[...el('session').options].find(option=>option.value===s.id)
    if(option)option.textContent=new Date(s.start).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · 剩余 '+s.remaining+' 次'
    const open=s.enabled&&Date.now()>=Date.parse(s.start)&&Date.now()<Date.parse(s.end)
    el('roll').disabled=recipientRequest?(recipientRequest.quantity||1)!==1:!open||s.remaining<1
    el('roll-ten').disabled=recipientRequest?recipientRequest.quantity!==10:!open||s.remaining<10
    renderProbabilities(s)
  }
  api('sessions').then(sessions=>{
    el('session').replaceChildren(...sessions.map(s=>new Option(new Date(s.start).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · 剩余 '+s.remaining+' 次',s.id)))
    if(recipientRequest)el('session').value=recipientRequest.sessionId
    if(sessions.length)el('load').click()
  }).catch(e=>report(e.message))
  el('load').onclick=async()=>{
    try{
      resetShow()
      session=await api('session?id='+encodeURIComponent(recipientRequest?.sessionId||el('session').value.trim()))
      el('session').value=session.id
      showQuota(session)
      await history()
    }catch(e){report(e.message)}
  }
  el('find').onclick=async()=>{try{const d=await api('find?q='+encodeURIComponent(el('query').value));el('recipient').replaceChildren(...d.items.map(u=>new Option(u.nickname+' · '+u.id,u.id)))}catch(e){report(e.message)}}
  let screenWindow, demoPending=false, demoTimer, demoPrize=null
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
  channel.onmessage=e=>{
    if(e.data?.demoPlaying){
      clearTimeout(demoTimer)
      demoTimer=null
      demoStatus('独立窗口正在播放排练 · 不扣额度')
    }
    if(!e.data?.ready)return
    if(demoPending&&demoPrize){
      demoPending=false
      clearTimeout(demoTimer)
      demoTimer=null
      const prize=demoPrize
      demoPrize=null
      queuePrizes([prize],{demo:true,winner:'神秘岛民',sec:8})
    }else if(!demoTimer){
      demoStatus('独立窗口已连接')
    }
  }
  el('demo').onclick=async()=>{
    void unlockAudio()
    if(!session){demoStatus('请先读取场次后再排练');return}
    clearTimeout(demoTimer)
    if(!openScreen())return
    demoStatus('正在读取当前概率并准备排练（不扣额度、不写记录）…')
    try{
      const data=await api('preview',{sessionId:session.id,revision:session.revision})
      stopQueue()
      stopSounds()
      demoPrize={...data.prize,demo:true}
      demoPending=true
      demoStatus('正在连接独立窗口并启动排练…')
      demoTimer=setTimeout(()=>{
        demoTimer=null
        demoPending=false
        demoStatus('未收到播报窗口响应，请重新打开独立窗口后再试。')
      },6000)
      channel.postMessage({ping:true})
    }catch(e){
      demoPending=false
      demoStatus('排练读取失败：'+e.message+'（未扣额度、未写记录）')
    }
  }
  el('replay').onclick=()=>{
    void unlockAudio()
    if(!lastPrizes.length)return
    queuePrizes(lastPrizes,{winner:lastWinnerName,sec:lastSec})
  }
  async function draw(quantity){
    if(!session||(!recipientRequest&&!el('recipient').value))return
    if(!confirm(recipientRequest?'重试上一次代抽？':'确认为 '+el('recipient').selectedOptions[0].textContent+' 消耗 '+quantity+' 次直播额度？'))return
    void unlockAudio()
    el('roll').disabled=true
    el('roll-ten').disabled=true
    el('load').disabled=true
    el('session').disabled=true
    if(!recipientRequest)savePending({themeId:'prank_live',sessionId:session.id,revision:session.revision,recipientId:el('recipient').value,quantity,requestId:crypto.randomUUID()})
    try{
      const result=await api('roll',recipientRequest)
      const expected=recipientRequest.quantity||1
      const prizes=expected===10?result?.items:[result]
      if(!Array.isArray(prizes)||prizes.length!==expected||prizes.some(item=>!item?.prize?.name))throw Error('未收到完整开奖结果')
      savePending(null)
      clearTimeout(demoTimer)
      demoTimer=null
      demoPending=false
      lastPrizes=prizes.map(item=>item.prize)
      lastWinnerName=maskName(el('recipient').selectedOptions[0]?.textContent)
      lastSec=expected===10?4:8
      queuePrizes(lastPrizes,{winner:lastWinnerName,sec:lastSec})
      el('replay').disabled=false
      const label=expected===1?lastPrizes[0].name:'十连揭晓 '+lastPrizes.length+' 抽'
      report('已记录 · '+label)
      try{
        session=await api('session?id='+encodeURIComponent(result.sessionId))
        showQuota(session)
        await history()
      }catch{report('已记录 · '+label+'。额度或记录加载失败，请点读取场次。')}
    }catch(e){
      if(e.status>=400&&e.status<500){
        savePending(null)
        report(e.message+'。请读取场次后再试。')
      }else{report(e.message+'。再次点击将重试原请求。')}
    }
    finally{el('load').disabled=false;el('session').disabled=false;if(session)showQuota(session)}
  }
  el('roll').onclick=()=>draw(1)
  el('roll-ten').onclick=()=>draw(10)
}
