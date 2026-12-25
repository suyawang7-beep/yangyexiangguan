(()=>{
 const el=id=>document.getElementById(id);
 let live,busy=false,tick,deadline;
 async function call(path,body,personal=false,account=false){
 const headers={};if(body||personal){const t=sessionStorage.getItem('buzhi-online-token');if(!t)throw Error('请先登录岛民账号');headers.Authorization='Bearer '+t;headers['Content-Type']='application/json'}
 const r=await fetch((account?'/api/':'/api/winter/')+path,{method:body?'POST':'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'操作未完成'),{status:r.status});return data
 }
 const dateAt=(iso,i=0)=>new Date(Date.parse(iso)+28800000+i*86400000).toISOString().slice(0,10);
 const root=document.documentElement;
 const home=document.body.dataset.page==='home';
 const signin=document.body.dataset.page==='checkin';
 const isOffice=/\/(?:office|commissions)\.html$/.test(location.pathname)||document.body.dataset.page==='office';
 const isResident=/\/resident\.html$/.test(location.pathname);
 if(isOffice)document.body.dataset.winterPage='office';
 if(isResident)document.body.dataset.winterPage='resident';
 if(isOffice||isResident){
  fetch('/api/assets-manifest',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(m=>{
   if(!m?.assets)return;
   if(isOffice&&m.assets['decor/winter-office-sea.webp'])root.style.setProperty('--winter-office-bg','url("/assets/decor/winter-office-sea.webp?v='+(m.versions?.['decor/winter-office-sea.webp']||1)+'")');
   if(isResident&&m.assets['decor/winter-space-desk.webp'])root.style.setProperty('--winter-space-bg','url("/assets/decor/winter-space-desk.webp?v='+(m.versions?.['decor/winter-space-desk.webp']||1)+'")');
  }).catch(()=>{});
 }
 const token=()=>sessionStorage.getItem('buzhi-online-token');
 const PENDING_ROLL_KEY='buzhi-winter-pending-roll',PENDING_ORDER_KEY='buzhi-winter-pending-order';
 const readPending=k=>{try{const v=JSON.parse(sessionStorage.getItem(k)||'null');return v&&v.tokenPrefix===(token()||'').slice(0,12)?v:null}catch{return null}};
 const savePending=(k,v)=>{try{if(v)sessionStorage.setItem(k,JSON.stringify(v));else sessionStorage.removeItem(k)}catch{}};
 const isUncertain=e=>!e||!e.status||e.name==='TimeoutError'||e.name==='TypeError'||e.name==='AbortError';
 function make(tag,label){const n=document.createElement(tag);n.textContent=label;return n}
 function skin(on){
  if(root.classList.toggle('winter-on',on)!==!!el('pearl-snow')){
   document.dispatchEvent(new Event('buzhi:theme'));
   if(!on){el('pearl-snow')?.remove();return}
   const layer=make('div','');layer.id='pearl-snow';layer.setAttribute('aria-hidden','true');
   for(let i=0;i<35;i++){
    const flake=make('i',i%8?'•':'✧');
    flake.style.cssText='left:'+i*67%100+'%;font-size:'+(i%8?7+i%7:20)+'px;animation-duration:'+(16+i%7)+'s;animation-delay:-'+(i*3.275%19)+'s';
    layer.append(flake)
   }
   document.body.append(layer)
  }
 }
 function tree(stage){
  const snow=['#b0c7e1','#d6e6ff','#f8f5ff','#ffffff'];
  let art='<svg viewBox="0 0 400 205" role="img" aria-label="许愿树"><circle cx="60" cy="43" r="16" fill="#fff7f1"/><circle cx="67" cy="37" r="15" fill="#465e92"/><path fill="#c0d9f7" d="M0 158Q60 133 115 158T240 156T400 153V205H0Z"/><path fill="#f7faff" d="M0 179Q200 148 400 174V205H0Z"/>';
  for(let i=0;i<30;i++)art+='<circle cx="'+(i*69%399)+'" cy="'+(i*41%150)+'" r="'+(i%3*.45+.5)+'" fill="#fff9"/>';
  art+='<g transform="translate(200 172) scale('+(0.48+stage*.125)+')"><path fill="#6574a0" d="M-25 2Q-3 -5 -6 -67L-52 -100L-8 -78L1 -138L7 -75L67 -104L9 -61Q2 -4 26 2Z"/>';
  for(let i=0;i<stage*3+3;i++){
   const a=i*2.4,x=Math.round(Math.sin(a)*Math.sqrt(i)*24),y=Math.round(-106+Math.cos(a)*Math.sqrt(i)*10);
   art+='<ellipse cx="'+x+'" cy="'+y+'" rx="35" ry="23" fill="#9fb8e2"/><ellipse cx="'+x+'" cy="'+(y-6)+'" rx="35" ry="21" fill="'+snow[(i+stage)%3+1]+'"/>'
  }
  for(let i=1;i<=stage*2;i++){
   const x=(i%2?1:-1)*(12+i*11),y=-70+i*13%36;
   art+='<path d="M'+x+' -94V'+y+'" stroke="white"/><path transform="translate('+x+' '+y+')" d="M0 -11L3 -3L9 0L3 3L0 11L-3 3L-9 0L-3 -3Z" fill="#f2dce9c9" stroke="white"/>'
  }
  return art+'</g></svg>'
 }
 let page=0,seq=0;
 function stamps(days=[]){
  const first=dateAt(live.start);
  el('w-days').replaceChildren(...live.rewards.map((r,i)=>{
   const d=dateAt(first+'T00:00:00+08:00',i),done=days.includes(d);
   const n=make('span',d.slice(5).replace('-','.')+' '+(done?'✓':''));
   n.classList.toggle('stamped',done);n.append(make('small',r.coins+' 金币 · '+r.tickets+' 券'));return n
  }));
  const today=days.includes(dateAt(live.serverTime));
  el('w-sign').disabled=today;el('w-sign').textContent=today?'今天已盖章':'今日盖章'
 }
 async function loadPage(i){
  page=i;const v=++seq,box=el('winter-panel'),current=()=>v===seq&&box.isConnected;
  box.querySelectorAll('[data-wpage]').forEach((b,k)=>b.hidden=i!==k);
  box.querySelectorAll('nav button').forEach((b,k)=>b.setAttribute('aria-pressed',i===k));
  const info=el('w-info');info.textContent='';
  try{
   if(i===3){await shop(current);return}
   if(!i)return;
   if(i===1)stamps();
   if(!token()){info.textContent='请先在个人中心登录。';return}
   const r=await call('passport',null,true);if(!current())return;
   if(i===1)stamps(r.days);
   if(el('w-roll'))el('w-roll').textContent=r.freeRollAvailable?'今日免费扭蛋 1 次':'使用 1 张扭蛋券';
   info.textContent='已盖章 '+r.days.length+' / '+live.rewards.length+'　·　扭蛋券 '+r.tickets+' 张'+(r.freeRollAvailable?'　·　今日免费扭蛋可用':'')
  }catch(e){if(current())info.textContent=e.message}
 }
 async function shop(current){
  const shelf=el('w-shop');shelf.textContent='正在整理货架…';
  const [goods,sale]=await Promise.all([call('catalog'),call('shop/offers')]);
  if(!current())return;
  shelf.replaceChildren();
  const pendingOrd=readPending(PENDING_ORDER_KEY);
  if(pendingOrd){
   const warn=make('article','');
   const retryBtn=make('button','核实上次兑换结果');
   retryBtn.onclick=()=>act(async()=>{
    try{
     const r=await call('shop/buy',{offerId:pendingOrd.offerId,quantity:pendingOrd.quantity,quoteId:pendingOrd.quoteId,requestId:pendingOrd.requestId});
     savePending(PENDING_ORDER_KEY,null);wallet(r.coins);
     return '已核实兑换成功：「'+pendingOrd.itemName+'」× '+r.quantity+'，余额 '+r.coins+' 金币。'
    }catch(e){
     if(isUncertain(e))throw e;
     const ordRes=await call('orders',null,true);
     const m=(ordRes.items||[]).find(o=>o.requestId===pendingOrd.requestId);
     savePending(PENDING_ORDER_KEY,null);
     return m?'已从订单核实成功：「'+pendingOrd.itemName+'」× '+m.quantity+'。':'已核实上次未成单（'+e.message+'），可重新兑换。'
    }
   });
   warn.append(make('strong','存在未确认订单：'+pendingOrd.itemName),make('p','已锁定新下单，请先用原请求编号核实结果。'),retryBtn);
   shelf.append(warn)
  }
  for(const o of sale.items){
   const p=goods.items.find(x=>x.id===o.productId&&x.channels.includes('shop'));
   if(!p||!o.enabled||o.startsAt&&sale.serverTime<o.startsAt||o.endsAt&&sale.serverTime>=o.endsAt)continue;
   const row=make('article',''),btn=make('button',pendingOrd?'请先核实未决订单':o.remaining?'兑换 1 件':'售罄');
   if(p.assets.thumb||p.assets.front){const img=new Image();img.alt='';img.src=p.assets.thumb||p.assets.front;row.append(img)}
   row.append(make('strong',p.name),make('p',p.description),make('p',o.priceTenths/10+' 金币 · 剩 '+o.remaining+' 件 · 每人限 '+o.perUserLimit+' 件'),btn);
   btn.disabled=!o.remaining||!!pendingOrd;
   btn.onclick=()=>act(async()=>{
    if(readPending(PENDING_ORDER_KEY))return '请先核实上次未决订单。';
    const q=await call('shop/quote',{offerId:o.id,quantity:1});
    if(!current()||!el('winter-panel').open||!confirm('确认用 '+q.totalTenths/10+' 金币兑换「'+p.name+'」× 1？'))return '已取消';
    const rec={requestId:reqId(),offerId:q.offerId,quantity:q.quantity,quoteId:q.quoteId,totalTenths:q.totalTenths,itemName:p.name,tokenPrefix:(token()||'').slice(0,12)};
    savePending(PENDING_ORDER_KEY,rec);
    try{
     const r=await call('shop/buy',{offerId:rec.offerId,quantity:rec.quantity,quoteId:rec.quoteId,requestId:rec.requestId});
     savePending(PENDING_ORDER_KEY,null);wallet(r.coins);return '已兑换 '+p.name+'，余额 '+r.coins+' 金币。'
    }catch(e){
     if(!isUncertain(e))savePending(PENDING_ORDER_KEY,null);
     throw e
    }
   });shelf.append(row)
  }
  if(!shelf.children.length)shelf.textContent='货架正在补货，请稍后再来。';
  if(token()){
   const r=await call('inventory',null,true);if(!current())return;
   shelf.append(make('h3','我的周边'),make('p',r.items.map(x=>(goods.items.find(g=>g.id===x.productId)?.name||x.productId)+' × '+x.quantity).join('、')||'还没有收藏'))
  }
 }
 function reqId(){
  if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
  if(globalThis.crypto?.getRandomValues){const b=new Uint8Array(16);crypto.getRandomValues(b);return 'w-'+[...b].map(x=>x.toString(16).padStart(2,'0')).join('')}
  return 'w-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12)
 }
 function wallet(coins){document.querySelectorAll('[data-balance]').forEach(n=>n.textContent=coins)}
 async function act(work){
  if(busy)return;busy=true;const out=el('w-out');out.textContent='正在提交…';
  try{out.textContent=await work()}catch(e){out.textContent=isUncertain(e)?'网络超时或响应丢失，已锁定原请求编号，请点击核实结果，勿重复提交。':e.message}
  finally{busy=false;if(out.isConnected)loadPage(page)}
 }
 function mount(){
  const open=make('button',signin?'❄ 冬日护照':'✧ 冬日星愿');open.id='winter-entry';
  const box=make('dialog','');box.id='winter-panel';box.setAttribute('aria-label','冬日庆典');
  box.innerHTML=`<div class="w-row"><h2>冬日星愿</h2><button id="w-close">关闭</button></div>
  <nav><button>许愿树</button><button>签到护照</button><button>扭蛋机</button><button>周边店</button></nav>
  <p id="w-info"></p><p role="status" id="w-out"></p>
  <div data-wpage><div class="w-art"></div><p id="w-growth"></p>
  <textarea maxlength="100" placeholder="写一份愿望，审核通过后匿名挂上树" aria-label="新年愿望"></textarea>
  <button id="w-send">挂上愿望</button><h3>岛民的心愿</h3><div id="w-list"></div></div>
  <div data-wpage hidden><h3>冬日登岛护照</h3><p><a href="/winter-checkin.html">打开完整七日签到手账 ↗</a></p><div id="w-days"></div><button id="w-sign">今日盖章</button></div>
  <div data-wpage hidden><p><a href="/winter-gacha.html">进入雪啾冬日扭蛋屋 ↗</a></p><div id="w-orb" aria-hidden="true">✧</div><p id="w-prizes"></p><button id="w-roll">扭一扭（活动期内每日免费 1 次）</button></div>
  <div data-wpage hidden><p><a href="/winter-shop.html">打开不吱岛常驻周边池 / 商店 ↗</a></p><div id="w-shop"></div></div>`;
  document.body.append(open,box);
  open.onclick=()=>{box.showModal();loadPage(signin?1:0)};
  box.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{el('w-out').textContent='';loadPage(i)});
  el('w-close').onclick=()=>box.close();
  el('w-send').onclick=()=>act(async()=>{
   const field=box.querySelector('textarea');await call('wish',{message:field.value});field.value='';return '愿望已提交，等待审核。'
  });
  el('w-sign').onclick=()=>act(async()=>{
   const r=await call('stamp',{});
   if(!r.already)call('me',null,true,true).then(p=>wallet(p.coins)).catch(()=>{});
   return r.already?'今天已经盖过章啦。':'签到成功，获得 '+r.coins+' 金币和 '+r.tickets+' 张扭蛋券。'
  });
  el('w-roll').onclick=()=>act(async()=>{
   const {pool,revision}=live;
   let rec=readPending(PENDING_ROLL_KEY);
   if(!rec){rec={requestId:reqId(),revision,tokenPrefix:(token()||'').slice(0,12)};savePending(PENDING_ROLL_KEY,rec)}
   try{
    const r=await call('roll',{requestId:rec.requestId,revision:rec.revision});
    savePending(PENDING_ROLL_KEY,null);
    const costTag=r.free?'（今日免费 1 次）':'（消耗 1 券）';
    return (r.already?'已核实上次结果：':'获得了 ')+(pool.find(p=>p.id===r.id)?.name||r.id)+' '+costTag
   }catch(e){
    if(!isUncertain(e))savePending(PENDING_ROLL_KEY,null);
    throw e
   }
  })
 }
 async function mountResidentWinter(){
  if(!location.pathname.endsWith('/resident.html'))return;
  const center=el('center');if(!center||center.classList.contains('resident-hidden'))return;
  if(!token())return;
  let card=el('winter-resident-card');
  if(!card){
   card=document.createElement('section');
   card.id='winter-resident-card';
   card.className='resident-card';
   card.setAttribute('aria-label','冬日周边与扭蛋券');
   const anchor=center.querySelector('.journal-main-grid')||center.querySelector('.journal-opening');
   if(anchor)anchor.after(card);else center.append(card);
  }
  card.innerHTML='<h2>❄ 冬日周边与庆典资产</h2><p class="resident-muted">正在读取扭蛋券、周边收藏与订单…</p>';
  try{
   const [cat,inv,tk,ord,pass,man,cosData]=await Promise.all([
    call('catalog').catch(()=>({items:[]})),
    call('inventory',null,true),
    call('tickets',null,true),
    call('orders',null,true),
    call('passport',null,true),
    fetch('/api/assets-manifest',{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({})),
    call('cosmetics',null,true).catch(()=>({equipped:{avatarFrame:null,medal:null},unlocked:{avatarFrames:[],medals:[],souvenirs:[]}}))
   ]);
   const mData=man&&(man.data||man)||{};
   const mAssets=mData.assets||{},mVers=mData.versions||{};
   const iconUrl=mAssets['decor/gacha-ticket-icon.webp']?'/assets/decor/gacha-ticket-icon.webp?v='+(mVers['decor/gacha-ticket-icon.webp']||1):'';
   const fullUrl=mAssets['decor/gacha-ticket-full.webp']?'/assets/decor/gacha-ticket-full.webp?v='+(mVers['decor/gacha-ticket-full.webp']||1):'';
   const svgMarkup='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM16 6v2m0 3v2m0 3v2"/></svg>';
   const names=new Map((cat.items||[]).map(p=>[p.id,p.name]));
   card.replaceChildren();
   const h2=make('h2','❄ 冬日周边与庆典资产');
   const bal=tk.balance||0;
   const freePart=pass.freeRollAvailable?'　·　今日免费扭蛋：可用（1/1）':'';
   const assetBar=document.createElement('div');
   assetBar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 12px;margin:8px 0 12px;border-radius:14px;background:rgba(244,248,255,.85);border:1px solid rgba(190,210,238,.7)';
   const iconWrap=document.createElement('span');
   iconWrap.style.cssText='display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex-shrink:0';
   iconWrap.innerHTML=(iconUrl?'<img src="'+iconUrl+'" alt="" decoding="async" style="display:block;width:100%;height:100%;object-fit:contain;filter:none;mix-blend-mode:normal" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'')+'<span'+(iconUrl?' hidden':'')+'>'+svgMarkup+'</span>';
   const balInfo=make('span','永久扭蛋券：'+bal+' 张'+freePart+'　·　七日签到：'+(pass.days?.length||0)+' 天　·　冬日藏品：'+(inv.items?.length||0)+' 种');
   balInfo.style.cssText='font-weight:600;flex:1;min-width:180px';
   const detailBtn=document.createElement('button');
   detailBtn.type='button';detailBtn.className='resident-btn';detailBtn.textContent='查看票券详情';
   detailBtn.onclick=()=>{
    let dlg=el('winter-ticket-detail-dlg');
    if(!dlg){
     dlg=document.createElement('dialog');dlg.id='winter-ticket-detail-dlg';
     dlg.style.cssText='width:min(420px,92vw);border:1.5px solid #fff;border-radius:20px;padding:22px;background:linear-gradient(160deg,#f6faff,#fff);color:#223861;box-shadow:0 20px 56px rgba(18,38,77,.32);text-align:center';
     dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
     document.body.append(dlg);
    }
    const fullImg=fullUrl?'<img src="'+fullUrl+'" alt="不吱岛永久扭蛋券" decoding="async" style="display:block;width:min(340px,100%);height:auto;margin:10px auto;object-fit:contain;filter:none;mix-blend-mode:normal" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'';
    dlg.innerHTML='<h3 style="margin:0 0 8px">不吱岛 · 永久扭蛋券</h3>'+fullImg+'<div'+(fullUrl?' hidden':'')+' style="margin:14px auto">'+svgMarkup+'</div><p style="font-weight:700;margin:8px 0">当前持有：'+bal+' 张（永久有效）</p><p class="resident-muted" style="text-align:left;line-height:1.65">12.25–12.31 每日免费扭蛋 1 次，优先使用免费次数；2027.01.01 起取消每日免费次数，继续使用永久扭蛋券抽取，余额永久保留不清空。</p><div style="display:flex;justify-content:center;gap:10px;margin-top:14px;flex-wrap:wrap"><a class="resident-btn primary" href="/winter-gacha.html">前往冬日扭蛋屋 ↗</a><button type="button" class="resident-btn" id="winter-ticket-dlg-close">关闭</button></div>';
    dlg.querySelector('#winter-ticket-dlg-close').onclick=()=>dlg.close();
    if(!dlg.open)dlg.showModal();
   };
   assetBar.append(iconWrap,balInfo,detailBtn);
   const nav=make('p','');
   for(const [href,label] of [['/winter-shop.html','打开常驻周边商店 ↗'],['/winter-checkin.html','七日签到手账 ↗'],['/winter-gacha.html','冬日扭蛋屋 ↗']]){
    const a=document.createElement('a');a.href=href;a.textContent=label;a.className='resident-btn';a.style.marginRight='8px';nav.append(a);
   }

   // === Cosmetics: Avatar Frame on #journal-avatar + Medal in Archive (#journal-person-copy & #profile) ===
   let curCos=cosData||{equipped:{avatarFrame:null,medal:null},unlocked:{avatarFrames:[],medals:[],souvenirs:[]}};
   let previewFrame=null,previewMedal=null,previewActive=false;
   const applyEquippedToPage=eq=>{
    const av=el('journal-avatar');
    if(av){
     av.style.position='relative';
     av.style.overflow='visible';
     let ov=el('winter-avatar-frame-overlay');
     if(eq?.avatarFrame?.image){
      if(!ov){
       ov=document.createElement('img');ov.id='winter-avatar-frame-overlay';ov.alt=eq.avatarFrame.name||'头像框';ov.decoding='async';
       ov.style.cssText='position:absolute;inset:-18%;width:136%;height:136%;object-fit:contain;pointer-events:none;z-index:2;filter:none;mix-blend-mode:normal';
       av.append(ov);
      }
      ov.src=eq.avatarFrame.image;ov.alt=eq.avatarFrame.name||'头像框';
     }else if(ov){ov.remove()}
    }
    const personCopy=el('journal-person-copy');
    if(personCopy){
     let badge=el('winter-archive-medal-badge');
     if(eq?.medal){
      if(!badge){
       badge=document.createElement('div');badge.id='winter-archive-medal-badge';
       badge.style.cssText='display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:3px 10px 3px 6px;border-radius:999px;background:rgba(240,247,255,.92);border:1px solid rgba(160,192,232,.75);font-size:12px;font-weight:600;color:#213d69';
       personCopy.append(badge);
      }
      badge.replaceChildren();
      if(eq.medal.image){
       const im=document.createElement('img');im.src=eq.medal.image;im.alt=eq.medal.name;im.decoding='async';
       im.style.cssText='width:22px;height:22px;object-fit:contain;flex-shrink:0;filter:none';
       badge.append(im);
      }
      badge.append(make('span','🏅 '+eq.medal.name));
     }else if(badge){badge.remove()}
    }
    const prof=el('profile');
    if(prof){
     let pm=el('winter-profile-medal-display');
     if(eq?.medal){
      if(!pm){
       pm=document.createElement('div');pm.id='winter-profile-medal-display';
       pm.style.cssText='display:flex;align-items:center;gap:10px;padding:10px 12px;margin:10px 0;border-radius:14px;background:rgba(244,248,255,.85);border:1px solid rgba(186,208,238,.7)';
       prof.insertBefore(pm,prof.querySelector('form')||null);
      }
      pm.replaceChildren();
      if(eq.medal.image){
       const im=document.createElement('img');im.src=eq.medal.image;im.alt=eq.medal.name;im.decoding='async';
       im.style.cssText='width:38px;height:38px;object-fit:contain;flex-shrink:0;filter:none';
       pm.append(im);
      }
      const txt=make('div','');
      txt.append(make('strong','当前档案勋章：'+eq.medal.name));
      if(eq.medal.description)txt.append(make('p',eq.medal.description));
      pm.append(txt);
     }else if(pm){pm.remove()}
    }
   };

   const cosBox=document.createElement('section');
   cosBox.id='winter-cosmetics-panel';
   cosBox.style.cssText='margin:14px 0;padding:14px;border-radius:16px;background:rgba(247,250,255,.88);border:1px solid rgba(190,210,238,.75)';
   const cosStatus=make('p','');cosStatus.className='resident-muted';cosStatus.setAttribute('role','status');

   function renderCosmetics(){
    applyEquippedToPage(curCos.equipped);
    cosBox.replaceChildren();
    cosBox.append(make('h3','✨ 我的岛屿装扮（头像框与勋章）'));
    const shownFrame=previewActive?previewFrame:curCos.equipped?.avatarFrame;
    const shownMedal=previewActive?previewMedal:curCos.equipped?.medal;
    const nickChar=Array.from(el('hello')?.textContent||'岛')[0]||'岛';

    // Live Preview Bar
    const prevBar=document.createElement('div');
    prevBar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:16px;padding:12px 14px;margin:8px 0 12px;border-radius:14px;background:#fff;border:1px solid rgba(188,208,236,.75)';
    const avPrev=document.createElement('div');
    avPrev.style.cssText='position:relative;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#cfe6fb,#e7dffd);color:#234470;font-weight:700;font-size:22px;flex-shrink:0';
    avPrev.textContent=nickChar;
    if(shownFrame?.image){
     const fim=document.createElement('img');fim.src=shownFrame.image;fim.alt=shownFrame.name;fim.decoding='async';
     fim.style.cssText='position:absolute;inset:-18%;width:136%;height:136%;object-fit:contain;pointer-events:none;filter:none';
     avPrev.append(fim);
    }
    const prevInfo=document.createElement('div');
    prevInfo.style.cssText='flex:1;min-width:180px;display:flex;flex-direction:column;gap:4px';
    prevInfo.append(
     make('strong',(previewActive?'预览效果':'当前佩戴')+' · 头像框：'+(shownFrame?shownFrame.name:'未佩戴')),
     make('span','档案勋章：'+(shownMedal?shownMedal.name:'未佩戴'))
    );
    if(shownMedal?.image){
     const mRow=document.createElement('div');mRow.style.cssText='display:inline-flex;align-items:center;gap:6px;margin-top:2px';
     const mim=document.createElement('img');mim.src=shownMedal.image;mim.alt=shownMedal.name;mim.decoding='async';
     mim.style.cssText='width:26px;height:26px;object-fit:contain;filter:none';
     mRow.append(mim,make('span',shownMedal.name));
     prevInfo.append(mRow);
    }
    prevBar.append(avPrev,prevInfo);
    if(previewActive){
     const resetPrev=document.createElement('button');resetPrev.type='button';resetPrev.className='resident-btn';resetPrev.textContent='恢复当前佩戴';
     resetPrev.onclick=()=>{previewActive=false;renderCosmetics()};
     prevBar.append(resetPrev);
    }
    cosBox.append(prevBar,cosStatus);

    async function doEquip(slot,productId,label){
     try{
      cosStatus.textContent='正在保存装扮设置…';
      curCos=await call('cosmetics/equip',{slot,productId},true);
      previewActive=false;
      cosStatus.textContent=productId?('已佩戴：'+label):('已卸下'+(slot==='avatar_frame'?'头像框':'勋章'));
      renderCosmetics();
     }catch(err){cosStatus.textContent=err.message}
    }

    const renderGroup=(title,slot,items,equippedItem)=>{
     const wrap=document.createElement('div');wrap.style.marginTop='10px';
     const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px';
     head.append(make('strong',title+'（已解锁 '+items.length+' 款）'));
     if(equippedItem){
      const unBtn=document.createElement('button');unBtn.type='button';unBtn.className='resident-btn';unBtn.textContent='卸下当前'+(slot==='avatar_frame'?'头像框':'勋章');
      unBtn.onclick=()=>doEquip(slot,null,'');
      head.append(unBtn);
     }
     wrap.append(head);
     if(!items.length){
      const empty=make('p','暂未解锁'+title+'，可在雪啾冬日扭蛋屋抽取获得。');empty.className='resident-muted';
      wrap.append(empty);return wrap;
     }
     const grid=document.createElement('div');
     grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px';
     for(const item of items){
      const isEq=equippedItem?.productId===item.productId;
      const tile=document.createElement('div');
      tile.style.cssText='padding:10px;border-radius:12px;background:#fff;border:1.5px solid '+(isEq?'#4a78c2':'rgba(195,212,238,.75)')+';display:flex;flex-direction:column;gap:6px;align-items:center;text-align:center';
      if(item.image){
       const im=document.createElement('img');im.src=item.image;im.alt=item.name;im.decoding='async';
       im.style.cssText='width:64px;height:64px;object-fit:contain;filter:none';
       tile.append(im);
      }
      tile.append(make('strong',item.name),make('small',item.rarity+' · 收藏 × '+item.quantity+(isEq?' · 已佩戴':'')));
      const btns=document.createElement('div');btns.style.cssText='display:flex;gap:6px;flex-wrap:wrap;justify-content:center';
      const pBtn=document.createElement('button');pBtn.type='button';pBtn.className='resident-btn';pBtn.textContent='预览';
      pBtn.onclick=()=>{
       previewActive=true;
       previewFrame=slot==='avatar_frame'?item:curCos.equipped?.avatarFrame;
       previewMedal=slot==='medal'?item:curCos.equipped?.medal;
       cosStatus.textContent='正在预览「'+item.name+'」（未保存，点击佩戴即可生效）';
       renderCosmetics();
      };
      const eqBtn=document.createElement('button');eqBtn.type='button';eqBtn.className=isEq?'resident-btn':'resident-btn primary';
      eqBtn.textContent=isEq?'卸下':(equippedItem?'更换佩戴':'佩戴');
      eqBtn.onclick=()=>doEquip(slot,isEq?null:item.productId,item.name);
      btns.append(pBtn,eqBtn);
      tile.append(btns);
      grid.append(tile);
     }
     wrap.append(grid);
     return wrap;
    };

    cosBox.append(
     renderGroup('头像框','avatar_frame',curCos.unlocked?.avatarFrames||[],curCos.equipped?.avatarFrame||null),
     renderGroup('岛民勋章','medal',curCos.unlocked?.medals||[],curCos.equipped?.medal||null)
    );
   }
   renderCosmetics();

   const sumBox=document.createElement('p');
   const jTotal=curCos.summary?.jiubiTotal||0,mTotal=curCos.summary?.makeupTotal||0;
   sumBox.textContent='啾币累计（线下周边池）：'+jTotal+'　·　活动补签次数：'+mTotal+' 次';
   sumBox.style.cssText='font-weight:600;margin:8px 0';
   const badgeItems=curCos.unlocked?.badges||[];
   const badgeHead=make('h3','我的徽章收藏');
   const badgeText=make('p',badgeItems.map(x=>x.name+' × '+x.quantity).join('、')||'暂未获得徽章。');
   const invHead=make('h3','我的普通纪念品');
   const souvenirItems=curCos.unlocked?.souvenirs||(inv.items||[]).map(x=>({name:names.get(x.productId)||x.productId,quantity:x.quantity}));
   const invText=make('p',souvenirItems.map(x=>x.name+' × '+x.quantity).join('、')||'暂未获得普通纪念品，前往扭蛋屋收集吧。');
   const ordHead=make('h3','近期周边兑换订单');
   const ordList=document.createElement('div');
   const recent=(ord.items||[]).slice(0,5);
   if(!recent.length)ordList.append(make('p','暂无兑换订单。'));
   else for(const o of recent){
    const line=make('p',(o.product?.name||o.productId)+' × '+o.quantity+' · '+(o.totalTenths/10)+' 金币 · '+new Date(o.createdAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}));
    line.className='resident-muted';ordList.append(line);
   }
   card.append(h2,assetBar,sumBox,nav,cosBox,badgeHead,badgeText,invHead,invText,ordHead,ordList);
  }catch(e){
   card.innerHTML='<h2>❄ 冬日周边与庆典资产</h2><p class="resident-muted">暂未读取到冬日资产：'+e.message+'</p>';
  }
 }
 document.addEventListener('buzhi:resident-ready',()=>{mountResidentWinter()});
 if(el('center')?.buzhiJournalState)mountResidentWinter();
 function update(s){
 live=s;skin(s.pearl??s.active);
 if(!s.fx)el('winter-crystals')?.remove();
 if(!s.active){seq++;el('winter-entry')?.remove();el('winter-panel')?.remove();return}
 if(s.fx&&!el('winter-crystals')){
 const sky=document.createElement('div');sky.id='winter-crystals';sky.setAttribute('aria-hidden','true');
 for(let i=0;i<27;i++){const star=document.createElement('i');star.style.cssText=`left:${(i*53+3)%99}%;top:${(i*31+6)%98}%;--s:${8+i%5*4}px;animation-delay:-${i%9}s`;sky.append(star)}
 document.body.append(sky)}
 if(!home&&!signin)return; if(!el("winter-entry"))mount();else if(el("winter-panel").open)loadPage(page);
 el('winter-panel').querySelector('.w-art').innerHTML=tree(s.stage);
 el('w-growth').textContent=`${['幼苗','展枝','挂愿','繁星'][s.stage-1]} · 已挂上 ${s.count} 份愿望`;
 el('w-roll').disabled=!s.pool.length;
 el('w-prizes').textContent=s.pool.map(x=>x.name+' '+x.weight/100+'%').join('　')||'扭蛋机准备中';
 el('w-list').replaceChildren(...s.wishes.map(w=>{const p=document.createElement('p');p.textContent=w.message;return p}))
 }
 async function sync(){
 clearTimeout(tick);let delay=60000;
 try{const s=await call('festival');update(s);clearTimeout(deadline);
 const remain=Date.parse(s.active?s.end:s.start)-Date.parse(s.serverTime);
 if(remain>0)delay=Math.min(delay,remain+50);
 if(s.active)deadline=setTimeout(()=>update({active:false,pearl:s.theme==='pearl'}),Math.max(0,Math.min(remain,125000)))
  }catch{}finally{tick=setTimeout(sync,delay)}
 }
 function lockClosedLinks(mods){
  if(!mods)return;
  const map={'/winter-shop.html':'winter_shop','/studio/':'studio','/studio':'studio','/winter-gacha.html':'winter_gacha','/winter-checkin.html':'winter_checkin','/office.html':'office','/resident.html':'resident'};
  document.querySelectorAll('a[href]').forEach(a=>{
   let p;try{p=new URL(a.href,location.origin).pathname}catch{return}
   if(p==='/fusion.html'){a.remove();return}
   const id=map[p];if(!id||!mods[id]||mods[id].isOpen)return;
   if(a.dataset.modLocked==='1')return;
   a.dataset.modLocked='1';a.setAttribute('aria-disabled','true');a.style.opacity='0.62';a.style.cursor='not-allowed';
   a.title=mods[id].name+(mods[id].openAtBeijing?' · 预计 '+mods[id].openAtBeijing+' 开放':' · 即将开放');
   if(!a.textContent.includes('即将开放'))a.textContent=a.textContent.replace(/\s*↗$/,'').trim()+'（即将开放）';
   a.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
  });
 }
 let cachedMods=null;
 async function syncModules(){
  try{const r=await fetch('/api/site-modules',{cache:'no-store'});if(r.ok){const d=await r.json();cachedMods=d.modules||null;window.__BUZHI_MODULES__=cachedMods;lockClosedLinks(cachedMods)}}catch{}
 }
 new MutationObserver(()=>{if(cachedMods)lockClosedLinks(cachedMods)}).observe(document.documentElement,{childList:true,subtree:true});
 syncModules();
 sync();
})();
