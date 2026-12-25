/* Presentation adapter. Existing client owns authentication and all business writes. */
(() => {
 'use strict';
 const $=selector=>document.querySelector(selector),make=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node};
 // The original client intentionally stops before constructing private panels when logged out.
 if(!$('#island-items-list'))return;
 const center=$('#center'),hero=$('.resident-hero'),originalIdentity=$('#hello').closest('section');
 let account=null,revision=0;
 const opening=make('div','journal-opening'),identity=make('section','resident-card journal-identity');identity.id='journal-identity';identity.setAttribute('aria-labelledby','hello');
 identity.innerHTML='<div class="journal-person"><span class="journal-avatar" id="journal-avatar" aria-hidden="true">岛</span><div><p class="journal-caption">欢迎回岛</p><div id="journal-person-copy"></div></div></div><p class="resident-muted journal-bio" id="journal-bio">这页日记，留给你慢慢书写。</p><dl class="journal-stats"><div><dt>我的金币</dt><dd><span id="journal-coins">—</span><small> 枚</small></dd></div><div><dt>回忆收藏</dt><dd><span id="journal-owned">—</span><small> / <span id="journal-total">—</span></small></dd></div></dl><a class="journal-checkin" href="/winter-checkin.html"><span id="journal-checkin">正在查看签到</span><span aria-hidden="true">↗</span></a>';
 identity.querySelector('#journal-person-copy').append($('#hello'),$('#status'));originalIdentity.remove();
 hero.id='journal-welcome';hero.querySelector('.resident-chip').remove();hero.querySelector('p').innerHTML='欢迎回到海风里。<br>把来信、回忆和小小的纪念，<br>慢慢收进属于你的这一页。';hero.querySelector('.resident-seal').textContent='菜菜与吱吱的小岛日记';hero.querySelector('.resident-note').textContent='海风替你留了一页 ♡';
 const quick=make('div','journal-quick');quick.innerHTML='<a class="resident-btn primary" href="/winter-checkin.html">留下今日脚印</a><a class="resident-btn" href="guide.html">去小岛走走</a>';hero.append(quick);opening.append(hero,identity);center.prepend(opening);
 const mail=$('#island-mail-panel'),grid=make('div','journal-main-grid'),collection=make('section','resident-card journal-collection');collection.id='journal-collection';collection.setAttribute('aria-labelledby','journal-collection-title');
 collection.innerHTML='<div class="journal-section-head"><h2 id="journal-collection-title">我的回忆展台</h2><span class="journal-drawn-star" aria-hidden="true">✧</span></div><p class="resident-muted" id="journal-collection-copy">正在翻开你的收藏……</p><div class="journal-memory-stage" id="journal-memory-stage" aria-live="polite"></div><div class="journal-progress" role="progressbar" id="journal-progress" aria-label="卡片收藏进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><div class="journal-collection-footer"><a class="resident-btn" href="collection.html">打开回忆收藏室 ↗</a><button class="resident-btn" type="button" id="journal-retry" hidden>重试读取收藏</button></div>';
 mail.classList.add('journal-mail');const mailHeading=mail.querySelector('h2'),count=$('#island-mail-count');mailHeading.replaceChildren(document.createTextNode('海风捎来的信 '),count);mailHeading.id='journal-mail-title';mail.setAttribute('aria-labelledby',mailHeading.id);mail.querySelector('p.resident-muted:not(#island-mail-balance)').textContent='来自菜菜与吱吱的心意，签收后也会一直留在这里。';
 const items=make('section','resident-card journal-items');items.id='journal-items';items.setAttribute('aria-labelledby','journal-items-title');const itemHeading=$('#island-items-list').previousElementSibling;itemHeading.id='journal-items-title';itemHeading.textContent='小岛纪念架';const itemCopy=make('p','resident-muted','每一件小物，都记得被你收下的那一天。');items.append(itemHeading,itemCopy,$('#island-items-list'),$('#island-items-more'));
 const journey=make('section','resident-card journal-journey');journey.setAttribute('aria-labelledby','journal-journey-title');journey.innerHTML='<h2 id="journal-journey-title">在小岛留下的足迹</h2><p class="resident-muted">从第一次相遇，到慢慢攒下的回忆。</p><ol id="journal-journey" class="journal-timeline"></ol>';
 grid.append(mail,collection);opening.after(grid);hero.append(journey);journey.classList.add("journal-inline-journey");items.hidden=true;center.append(items);
 const secondary=make('section','journal-secondary');secondary.id='my-desk';secondary.setAttribute('aria-labelledby','journal-desk-title');secondary.innerHTML='<div class="journal-desk-heading"><div><p class="journal-desk-overline">MY LITTLE DESK · 海岛书页</p><h2 id="journal-desk-title">我的书桌</h2><p class="resident-muted">故事草稿、人物羁绊与个人资料，安稳地放在这里。</p></div><div class="journal-desk-actions"><a class="resident-btn primary" href="resident.html">返回个人中心</a><a class="resident-btn" href="islanders.html">拜访岛民回廊</a></div></div>';
 const tabs=$('.resident-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','书桌内容');
 tabs.querySelector('[data-tab="profile"]').classList.remove('resident-hidden');tabs.querySelector('[data-tab="profile"]').textContent='个人资料';tabs.querySelector('[data-tab="works"]').textContent='创作工坊';tabs.querySelector('[data-tab="relations"]').textContent='我的羁绊';tabs.prepend(tabs.querySelector('[data-tab="works"]'));
 const syncTabs=()=>tabs.querySelectorAll('button').forEach(button=>{button.setAttribute('aria-pressed',String(button.classList.contains('active')));button.setAttribute('aria-controls',button.dataset.tab)});tabs.addEventListener('click',syncTabs);syncTabs();
 const profile=$('#profile');profile.querySelector('h2').textContent='我的岛屿档案';profile.querySelector('p').textContent='居住岛屿选择暂未开放，已有资料仍然保留，请等待岛主公布。';profile.querySelector('select').disabled=true;profile.querySelector('textarea').readOnly=true;profile.querySelector('button').disabled=true;profile.querySelector('button').textContent='档案编辑暂未开放';
 const password=$('#password-form').closest('section'),accountPanel=make('details','resident-card journal-account');accountPanel.innerHTML='<summary>登录与账户安全<span>管理我的登录密码</span></summary>';password.classList.add('journal-account-body');accountPanel.append(password);
 secondary.append(tabs,$('#works'),$('#relations'),profile,accountPanel);center.append(secondary);
 const footer=make('footer','journal-footer');footer.innerHTML='<img src="assets/island-mark.svg" alt="" width="28" height="28"><p>今天的海风，也替你收藏好了。</p><a href="index.html">回到不吱岛</a>';center.append(footer);center.tabIndex=-1;
 // Keep the dashboard free of desk forms. The desk is a distinct same-page navigation view.
 // No second user session, no new API, and no duplication of form event handlers.
 const deskLink=$('#desk-nav-link');
 function syncResidentView(){
  const onDesk=window.location.hash==='#my-desk';
  opening.classList.toggle('resident-hidden',onDesk);
  grid.classList.toggle('resident-hidden',onDesk);
  secondary.classList.toggle('resident-hidden',!onDesk);
  document.body.dataset.residentView=onDesk?'desk':'home';
  if(deskLink){if(onDesk)deskLink.setAttribute('aria-current','page');else deskLink.removeAttribute('aria-current')}
 }
 window.addEventListener('hashchange',syncResidentView);
 syncResidentView();
 const skip=make('a','journal-skip','跳到我的岛屿生活');skip.href='#center';$('.resident-wrap').prepend(skip);
 const brand=$('.resident-nav>a');brand.className='journal-brand';brand.innerHTML='<img src="assets/island-mark.svg" alt="" width="32" height="32">不吱岛<span>回到海风里</span>';
 const valid=value=>typeof value==='string'&&value.length>0&&Number.isFinite(Date.parse(value));
 const coins=value=>{if(Number.isFinite(value))$('#journal-coins').textContent=String(value)};
 function renderIdentity(me,resident){
  account=me;$('#hello').textContent=me.nickname;$('#journal-avatar').textContent=Array.from(me.nickname||'岛')[0];$('#journal-bio').textContent=resident.profile.bio||'这页日记，留给你慢慢书写。';coins(me.coins);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());$('#journal-checkin').textContent=(me.checkins||[]).includes(today)?'今日已签到':'今日还未签到 · 去留下脚印';
  const events=[],add=(title,date)=>{if(valid(date))events.push({title,date})};add('初次登岛',me.created_at);if(me.membership?.status==='verified')add('最近认证审核通过',me.membership.reviewedAt);
  const draws=(me.draws||[]).filter(d=>valid(d.created_at)).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));if(draws[0])add('收下第一张回忆卡',draws[0].created_at);
  const days=(me.checkins||[]).filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)).sort();if(days[0])add('第一次留下签到脚印',days[0]+'T00:00:00+08:00');
  // Checkins store dates only. Sort by Beijing calendar day without inventing intraday order.
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}),dayKey=value=>day.format(new Date(value));
  const list=$('#journal-journey');list.replaceChildren();for(const event of events.sort((a,b)=>dayKey(a.date).localeCompare(dayKey(b.date)))){const row=make('li'),time=make('time');time.dateTime=event.date;time.textContent=new Date(event.date).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric'});row.append(make('strong','',event.title),time);list.append(row)}if(!events.length)list.append(make('li','resident-muted','新的足迹，会随着你在小岛的生活慢慢留下。'));
 }
 function renderCollection(catalog){
  if(!Array.isArray(catalog.cards))throw Error('目录暂不可用');
  const owned=new Set(account.inventory?Object.entries(account.inventory).filter(([,qty])=>qty>0).map(([id])=>id):(account.draws||[]).map(draw=>draw.card_id)),cards=catalog.cards.filter(card=>!card.unreleased),mine=cards.filter(card=>owned.has(card.id));$('#journal-owned').textContent=String(mine.length);$('#journal-total').textContent=String(cards.length);$('#journal-collection-copy').textContent=mine.length?'已珍藏 '+mine.length+' 张不同的回忆，最近的相遇放在这里。':'第一张回忆，正在小岛的某处等待与你相遇。';
  const seen=new Set(),recent=[];for(const draw of account.draws||[]){const card=mine.find(card=>card.id===draw.card_id);if(card&&!seen.has(card.id)){seen.add(card.id);recent.push(card)}if(recent.length===3)break}for(const card of mine){if(recent.length===3)break;if(!seen.has(card.id)){seen.add(card.id);recent.push(card)}}
  const stage=$('#journal-memory-stage');stage.replaceChildren();
  for(const card of recent){const link=make('a','journal-memory');link.href='collection.html';link.setAttribute('aria-label','在收藏室查看 '+card.name);const figure=make('figure'),image=make('img');image.alt=card.name;image.width=180;image.height=252;image.loading='lazy';image.decoding='async';if(typeof card.image==='string'&&/^\/assets\/cards\/[A-Za-z0-9_-]+\.webp$/.test(card.image))image.src=card.image;const fallback=make('span','journal-image-fallback','回忆卡面暂不可用');fallback.hidden=!!image.getAttribute('src');image.addEventListener('error',()=>{image.hidden=true;fallback.hidden=false},{once:true});if(!image.getAttribute('src'))image.hidden=true;figure.append(image,fallback,make('figcaption','',card.name));link.append(figure,make('span','journal-rarity',card.rarity));stage.append(link)}
  if(!recent.length){const empty=make('div','journal-empty'),image=make('img');image.src='assets/memory-card-back.svg';image.alt='';image.width=100;image.height=140;empty.append(image,make('p','','还没有收藏卡片，去和第一段回忆相遇吧。'));stage.append(empty)}
  const progress=$('#journal-progress'),percent=cards.length?Math.round(mine.length/cards.length*100):0;progress.setAttribute('aria-valuenow',String(percent));progress.setAttribute('aria-valuetext',mine.length+' / '+cards.length+' 张');progress.firstElementChild.style.width=percent+'%';progress.hidden=false;$('#journal-retry').hidden=true;
 }
 async function loadCollection(){const current=++revision;$('#journal-retry').disabled=true;try{const token=sessionStorage.getItem('buzhi-online-token')||'',response=await fetch('/api/catalog',{headers:{Authorization:'Bearer '+token}});if(!response.ok)throw Error('暂不可用');const catalog=await response.json();if(current===revision)renderCollection(catalog)}catch{if(current!==revision)return;$('#journal-owned').textContent=$('#journal-total').textContent='—';$('#journal-collection-copy').textContent='收藏暂时无法读取，你的回忆仍然安全保留。';$('#journal-memory-stage').replaceChildren(make('p','resident-muted','可以稍后重试，或打开回忆收藏室。'));$('#journal-progress').hidden=true;$('#journal-retry').hidden=false}finally{if(current===revision)$('#journal-retry').disabled=false}}
 $('#journal-retry').onclick=()=>{if(account)loadCollection()};
 document.addEventListener('buzhi:resident-ready',event=>{renderIdentity(event.detail.me,event.detail.resident);loadCollection()});
 document.addEventListener('buzhi:resident-balance',event=>coins(event.detail));
 // Defer scripts can arrive at different speeds; do not depend on catching a one-time event.
 if(center.buzhiJournalState){renderIdentity(center.buzhiJournalState.me,center.buzhiJournalState.resident);loadCollection()}
})();
