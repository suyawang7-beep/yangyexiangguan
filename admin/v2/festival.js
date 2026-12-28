import {mountWinterManagement} from './winter-management.js';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const cn=t=>new Date(Date.parse(t)+28800000).toISOString().slice(0,16).replace('T',' ');
const stages=['幼苗','展枝','挂愿','繁星'];
const TOYS=[['','自动匹配摆件'],['bird','01 围巾肥啾'],['cat','02 毛帽屁宝'],['lighthouse','03 初雪灯塔'],['tree','04 圣诞许愿树'],['house','05 岛主小屋'],['star','06 暖冬星星'],['zhizhi','07 雪日吱吱'],['caicai','08 雪日菜菜'],['prince','09 雪啾小王子']];
const newReqId=()=>'adm-tk-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);

export async function mountFestival(ctx){
 const {root,request,confirmAction,isCurrent}=ctx;
 const $=q=>root.querySelector(q),all=q=>Array.from(root.querySelectorAll(q));
 const api=(p,b)=>request('winter/'+p,b);
 root.innerHTML='<h2>冬日庆典管理</h2><p role="status">正在读取活动设置…</p>';
 try{
 if(!(await api('status')).enabled){$('p').textContent='冬日模块未启用。服务端设置 ENABLE_WINTER_COMMERCE=1 后可管理，活动默认关闭。';return}
 const [s,cat]=await Promise.all([api('festival'),api('catalog')]);if(!isCurrent())return;
 const c=s.config,statsMap=new Map((s.poolStats||[]).map(x=>[x.id,x]));
 root.innerHTML=`<style>
 #winter-root{min-width:0;color:#111d38;overflow-wrap:anywhere}
 #winter-root .banner{border-radius:18px;padding:20px;color:#f8f5ee;background:radial-gradient(ellipse at 96% 110%,#afa7cf,transparent 59%),linear-gradient(120deg,#111d38,#354d7f);margin-bottom:14px}
 #winter-root .banner h2{color:inherit;margin:6px 0}#winter-root .banner small{color:#dbe9ff;letter-spacing:2px}
 #winter-root nav,#winter-root .line{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:10px 0}
 #winter-root button{cursor:pointer;border:1px solid #afc9e8;border-radius:12px;padding:9px 12px;background:white;color:#243959}
 #winter-root button[aria-selected=true],#winter-root button.primary{background:#283f72;color:white}
 #winter-root button:disabled{opacity:.5}
 #winter-root input,#winter-root select,#winter-root textarea{padding:9px;border:1px solid #bccce6;border-radius:9px;color:#111d38;background:white;max-width:100%;min-width:0}
 #winter-root input[type=number]{width:96px}#winter-root input[type=checkbox]{width:18px;height:18px;vertical-align:middle}
 #winter-root label{display:block;margin:8px 0}#winter-root [hidden]{display:none!important}
 #winter-root article{padding:14px;background:#f4f7ff;border-radius:14px;margin-bottom:8px}
 #winter-root [role=status]{color:#79416a;min-height:1.5em}#winter-root .date{font-variant-numeric:tabular-nums}
 #winter-root .pill{display:inline-block;padding:2px 8px;border-radius:12px;background:#e4edff;font-size:12px;color:#283f72}
 </style><div class="banner"><small>WINTER STARLIGHT　✧　不吱岛</small><h2>冬日庆典管理</h2>
 <div>${s.active?'活动进行中':c.enabled?'未在开放期':'活动关闭'}　·　已挂愿 ${s.count}　·　${stages[s.stage-1]}　·　首页：${(c.homeMode||'pearl')==='tree'?'星愿之树':'冬日贝母'}　·　版本 ${c.revision}</div></div>
 <nav></nav><p role="status"></p>
 <form id="festival-form">
 <div data-pane="0"><h3>网站主题与首页模式</h3>
 <label>前台外观 <select name="theme">
 ${[['auto','跟随庆典时间'],['pearl','冬日贝母 · 常开'],['daily','日常青绿 · 常开']].map(([k,v])=>`<option value="${k}" ${k===(c.theme||'auto')?'selected':''}>${v}</option>`).join('')}
 </select></label><p>当前显示 · ${s.pearl?'冬日贝母':'日常青绿'}。跟随庆典时，活动结束自动恢复青绿。常开仅切换外观，不影响领奖或商品上架。</p>
 <label>庆典首页模式 <select name="homeMode">
 ${[['pearl','冬日贝母原首页（应急回滚默认）'],['tree','星愿之树冬日首页（需已备齐或验收无字底图）']].map(([k,v])=>`<option value="${k}" ${k===(c.homeMode||'pearl')?'selected':''}>${v}</option>`).join('')}
 </select></label>
 <label>星愿之树日夜切换 <select name="dayMode">
 ${[['auto','按北京时间自动（06:00–18:00 白天）'],['day','常亮白天'],['night','常亮夜晚']].map(([k,v])=>`<option value="${k}" ${k===(c.dayMode||'auto')?'selected':''}>${v}</option>`).join('')}
 </select></label>
 <label>今日直播文案（可选，最多 60 字）<input type="text" name="liveLabel" maxlength="60" placeholder="留空按 12.25–12.31 默认排期显示" value="${esc(c.liveLabel||'')}"></label>
 <h3>活动时间 · 北京时间</h3><label><input name="enabled" type="checkbox" ${c.enabled?'checked':''}> 开放冬日庆典（许愿、签到、每日免费扭蛋与特效）</label>
 <div class="line">${['start','end'].map((k,i)=>`<label>${i?'结束（不含）':'开始'} <input required type="datetime-local" name="${k}" value="${cn(c[k]).replace(' ','T')}"></label>`).join('')}</div>
 <p>时间控制许愿、七日签到、跨年特效与每日免费扭蛋；活动结束后自动取消每日免费抽，扭蛋机与周边商店仍可常驻开放（消耗永久扭蛋券/金币）。</p>
 <label><input name="fx" type="checkbox" ${c.fx?'checked':''}> 跨年特效 · 透明冰晶星光</label><p>只在活动开放时显示。与主题设置独立。</p></div>
 <div data-pane="1"><h3>树木成长阶段</h3><label>生长方式 <select name="manual">${['按通过审核的愿望数自动生长',...stages].map((n,i)=>`<option value="${i}" ${i===c.manual?'selected':''}>${n}</option>`).join('')}</select></label><p>每个阶段所需的累计愿望数</p>
 ${stages.map((n,i)=>`<label>${n}　<input type="number" min="0" max="10000000" value="${c.thresholds[i]}" data-step required ${i?'':'readonly'}> 份</label>`).join('')}</div>
 <div data-pane="2"><h3>每日签到奖励与补签管理</h3><p>与日常签到共用每日记录，已发奖励不追溯。最新默认 7 日合计 200 金币 + 8 扭蛋券（第 1 天 20 金币+3 券，第 2/4/5/6 天每日 30 金币，第 3 天 20 金币+2 券，第 7 天 40 金币+3 券），可按日微调。</p><div id="rewards"></div>
 <article style="border:1px solid #bfd3ec;margin-top:14px">
  <h4 style="margin:0 0 8px">免费补签设置（优先于背包补签卡）</h4>
  <label><input name="freeMakeupEnabled" type="checkbox" ${c.freeMakeupEnabled!==false?'checked':''}> 开启免费首日补签</label>
  <div class="line">
   <label>免费补签日期 <input type="date" name="freeMakeupDay" value="${esc(c.freeMakeupDay||'2026-12-25')}"></label>
   <label>免费补签截止时间（北京时间，不含） <input type="datetime-local" name="freeMakeupUntil" value="${cn(c.freeMakeupUntil||c.end).replace(' ','T')}"></label>
  </div>
  <small>免费补签与普通签到共用唯一日期记录，每个认证岛民该日奖励仅发放一次，保存请点下方「确认并保存活动设置」。</small>
 </article>
 <article id="makeup-grant-box" style="border:1px solid #bfd3ec;margin-top:12px">
  <h4 style="margin:0 0 8px">批量发放补签卡（makeup_checkin 道具）</h4>
  <div class="line">
   <label>发放范围 <select id="mk-scope">
    <option value="missed_day">仅给指定日期漏签的已认证岛民</option>
    <option value="all_verified">全部已认证岛民</option>
    <option value="users">指定岛民编号</option>
   </select></label>
   <label id="mk-day-wrap">漏签日期 <input type="date" id="mk-day" value="${esc(c.freeMakeupDay||'2026-12-25')}"></label>
   <label>每人张数 <input type="number" id="mk-amount" min="1" max="20" step="1" value="1"></label>
  </div>
  <label id="mk-users-wrap" hidden>岛民编号（多个用逗号或换行分隔）<textarea id="mk-users" rows="2" placeholder="BZI-..."></textarea></label>
  <div class="line">
   <label>发放说明 <input id="mk-reason" maxlength="120" value="冬日七日签到补签卡发放"></label>
   <label>幂等请求编号 <input id="mk-reqid" value="${newReqId().replace('adm-tk-','adm-mk-')}"></label>
   <button type="button" class="primary" id="mk-grant-btn">确认批量发放补签卡</button>
  </div>
  <p id="mk-grant-status" role="status" style="margin:4px 0 0;font-weight:600"></p>
 </article>
 </div>
 <div data-pane="3"><h3>扭蛋奖池、展示摆件与库存配置</h3><p>12.25–12.31 每日免费抽 1 次，额外抽消耗 1 张永久扭蛋券；活动结束后取消每日免费抽，仍可常驻消耗扭蛋券抽取（保留长期任务换券与后台发券）。空奖池或零库存自动禁抽且绝不扣券/不扣免费次数。</p>
 <article id="quick-prize-box" style="border:1.5px solid #9dbce6;margin-bottom:14px">
  <h4 style="margin:0 0 8px">＋ 快速新建奖品并直接加入下方奖池（无需跳转标签页）</h4>
  <div class="line">
   <label>奖品类型 <select id="qp-kind"><option value="coins">金币（入原金币余额）</option><option value="jiubi">啾币（线下周边池统计）</option><option value="makeup_checkin">补签次数（打卡活动补签）</option><option value="avatar_frame">头像框（头像佩戴）</option><option value="medal">勋章（档案佩戴）</option><option value="badge">徽章（收藏）</option><option value="souvenir">普通纪念品</option></select></label>
   <label>奖品名称 <input id="qp-name" maxlength="80" placeholder="例如：50 金币 / 10 啾币 / 补签×1 / 初雪头像框"></label>
   <label id="qp-amt-wrap">数量/面额 <input id="qp-amount" type="number" min="0.1" step="0.1" max="100000" value="10"></label>
   <label>稀有度 <select id="qp-rarity"><option>N</option><option>R</option><option selected>SR</option><option>SSR</option><option>UR</option></select></label>
  </div>
  <div class="line">
   <label>奖品图片（金币/啾币/补签可留空） <select id="qp-asset"><option value="">— 留空或选择已上传素材 —</option></select></label>
   <label>展示摆件 <select id="qp-toy">${TOYS.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
   <label>概率 % <input id="qp-wt" type="number" min="0.01" step="0.01" max="100" value="10"></label>
   <label>库存上限 <input id="qp-stock" type="number" min="1" step="1" max="10000000" placeholder="留空不限"></label>
   <button type="button" class="primary" id="qp-create">一键新建并加入奖池</button>
  </div>
  <small>新建后会自动发布并填入下方奖池列表；全部奖品权重合计 100% 后点下方「发布正式奖池」按钮生效。</small>
 </article>
 <div id="pool-sync-banner" style="padding:10px 12px;border-radius:10px;margin-bottom:10px;border:1px solid #b5cceb;background:#eef5ff;font-size:13px"></div>
 <div id="prizes"></div>
 <div class="line">
  <button type="button" id="add-prize">添加已有奖品行</button>
  <strong id="total"></strong>
  <button type="button" id="save-pool-draft">保存奖池草稿</button>
  <button type="button" class="primary" id="publish-pool-now">发布正式奖池（总概率 100%）</button>
 </div>
 <p id="pool-action-status" role="status" style="margin:4px 0 8px;font-weight:600"></p>
 </div>
 <button class="primary">确认并保存活动设置</button> <button id="reload" type="button">重新读取</button></form>
 <div data-pane="4"></div><div data-pane="5"></div><div data-pane="6"></div><div data-pane="7"></div>`;

 const form=$('form'),f=form.elements,msg=$('[role=status]');
 const feedback=e=>msg.textContent=e.message||e;
 const iso=v=>new Date(v+':00+08:00').toISOString();
 const map=new Map(c.rewards.map((r,i)=>[cn(c.start).slice(0,10),r]).map(([date,r],i)=>[new Date(Date.parse(date)+i*86400000).toISOString().slice(0,10),r]));
 function collect(){for(const el of all('[data-day]')){const [a,b]=el.querySelectorAll('input');map.set(el.dataset.day,{coins:a.valueAsNumber,tickets:b.valueAsNumber})}}
 function days(){
  collect();const el=$('#rewards');el.replaceChildren();
  if(!f.start.value||!f.end.value)return;
  const from=Date.parse(f.start.value.slice(0,10)),end=Date.parse(f.end.value+'Z');
  if(end<=Date.parse(f.start.value+'Z')||end-from>31*86400000){el.textContent='请设置有效的活动时间，最长 31 个自然日';return}
  for(let t=from;t<end;t+=86400000){
   const day=new Date(t).toISOString().slice(0,10),r=map.get(day)||{coins:0,tickets:0};
   el.insertAdjacentHTML('beforeend',`<div class="line" data-day="${day}"><strong class="date">${day}</strong><label>金币 <input type="number" required min="0" max="100000" value="${r.coins}"></label><label>扭蛋券 <input type="number" required min="0" max="100" value="${r.tickets}"></label></div>`)
  }
 }
 f.start.onchange=f.end.onchange=days;days();

 let liveCatalog=cat;
 let currentRev=c.revision;
 const KIND_NAMES={souvenir:'纪念品',badge:'徽章',medal:'勋章',avatar_frame:'头像框',title:'头衔',coins:'金币',jiubi:'啾币',makeup_checkin:'补签'};

 function pool(){
  return all('[data-prize]').map(el=>{
   const id=el.querySelector('[data-pid]').value;
   const weight=Math.round((Number(el.querySelector('[data-wt]').value)||0)*100);
   const toy=el.querySelector('[data-toy]').value||null;
   const rawStock=el.querySelector('[data-stock]').value.trim();
   const stock=rawStock===''?null:Number(rawStock);
   return {id,weight,toy,stock};
  });
 }
 function updatePoolBanner(){
  const items=pool(),sum=items.reduce((a,r)=>a+r.weight,0);
  const pubCount=(c.pool||[]).length;
  const banner=$('#pool-sync-banner');
  const pubBtn=$('#publish-pool-now');
  $('#total').textContent=items.length?'合计 '+(sum/100).toFixed(2)+'%':'已暂停';
  if(pubBtn)pubBtn.disabled=!(items.length>0&&sum===10000);
  if(!banner)return;
  if(pubCount===0&&items.length>0){
   banner.style.background='#fff6f0';banner.style.borderColor='#d97757';banner.style.color='#8a2c17';
   banner.textContent=`⚠️ 当前线上已发布奖池为空（前台显示「奖池筹备中」），已载入 ${items.length} 项草稿。核对总概率为 100.00% 后，请点击下方「发布正式奖池」按钮立即上线！`;
  }else if(pubCount===0){
   banner.style.background='#fff6f0';banner.style.borderColor='#d97757';banner.style.color='#8a2c17';
   banner.textContent='当前线上奖池为空（前台显示「奖池筹备中」）。请添加奖品并使总概率等于 100.00%，然后点击「发布正式奖池」。';
  }else{
   banner.style.background='#effaf3';banner.style.borderColor='#48a868';banner.style.color='#155724';
   banner.textContent=`✓ 当前线上正式奖池已生效（共 ${pubCount} 款奖品）。修改奖池请使用下方「保存奖池草稿」或「发布正式奖池」，保存活动总设置不会清空奖池。`;
  }
 }
 function total(){updatePoolBanner()}
 function prize(p){
  const row=document.createElement('div');row.className='line';row.dataset.prize='';
  const opts=(liveCatalog.products||[]).filter(r=>r.published?.channels.includes('gacha'));
  const st=p?statsMap.get(p.id):null;
  const stockNote=st?`已抽 ${st.drawn}`+(st.stock!=null?` / 余 ${st.remaining}`:' / 不限'):'';
  row.innerHTML=`<select data-pid aria-label="选择奖品" required><option value="">选择奖品</option>${opts.map(o=>`<option value="${esc(o.id)}" ${p?.id===o.id?'selected':''}>[${esc(KIND_NAMES[o.published.kind||'souvenir']||'纪念品')}] ${esc(o.published.name)} · ${esc(o.id)}</option>`).join('')}</select>`+
   `<input data-wt type="number" aria-label="概率" min=".01" step=".01" max="100" required value="${p?p.weight/100:1}">% `+
   `<select data-toy aria-label="绑定展示摆件">${TOYS.map(([k,v])=>`<option value="${k}" ${(p?.toy||'')===k?'selected':''}>${v}</option>`).join('')}</select>`+
   `<input data-stock type="number" aria-label="奖池库存上限" min="0" step="1" max="10000000" placeholder="库存不限" value="${p&&p.stock!=null?p.stock:''}">`+
   (stockNote?`<span class="pill">${stockNote}</span>`:'')+
   `<button type="button">移除</button>`;
  row.querySelector('button').onclick=()=>{row.remove();total()};row.oninput=total;$('#prizes').append(row);total()
 }
 const initialPool=(c.pool&&c.pool.length)?c.pool:(Array.isArray(s.poolDraft)&&s.poolDraft.length?s.poolDraft:(Array.isArray(c.poolDraft)?c.poolDraft:[]));
 initialPool.forEach(prize);total();$('#add-prize').onclick=()=>prize();

 const poolStatus=$('#pool-action-status');
 $('#save-pool-draft').onclick=async()=>{
  try{
   const items=pool();
   if(!await confirmAction(`保存当前 ${items.length} 项奖池草稿？暂不改变线上奖池，也不会覆盖活动时间/签到/首页设置。`))return;
   poolStatus.style.color='#283f72';poolStatus.textContent='正在保存奖池草稿…';
   const res=await api('pool/draft',{pool:items,revision:currentRev,confirmed:true});
   currentRev=res.revision;c.revision=res.revision;
   poolStatus.style.color='#157347';poolStatus.textContent=`奖池草稿已保存（共 ${res.poolDraft.length} 项，版本 v${res.revision}）。`;
  }catch(err){poolStatus.style.color='#b42318';poolStatus.textContent='草稿保存失败：'+(err.message||err)+'（已保留当前表单内容）';}
 };
 $('#publish-pool-now').onclick=async()=>{
  try{
   const items=pool(),sum=items.reduce((a,r)=>a+r.weight,0);
   if(!items.length)throw Error('奖池为空，请至少添加 1 个奖品');
   if(sum!==10000)throw Error(`当前总概率为 ${(sum/100).toFixed(2)}%，必须恰好等于 100.00% 才能发布`);
   if(!await confirmAction(`确认发布正式扭蛋奖池（共 ${items.length} 款奖品，总概率 100.00%）？发布后前台扭蛋屋将立即生效。`))return;
   poolStatus.style.color='#283f72';poolStatus.textContent='正在校验并发布正式奖池…';
   const res=await api('pool/publish',{pool:items,revision:currentRev,confirmed:true});
   currentRev=res.revision;c.revision=res.revision;c.pool=res.poolPublished;
   updatePoolBanner();
   poolStatus.style.color='#157347';poolStatus.textContent=`✓ 正式奖池已发布生效！共 ${res.poolPublished.length} 款奖品（总概率 100.00%，版本 v${res.revision}）。`;
  }catch(err){poolStatus.style.color='#b42318';poolStatus.textContent='发布正式奖池失败：'+(err.message||err)+'（已保留当前草稿，不会丢失）';}
 };

 // Load souvenir assets for quick-create picker & wire quick-create button
 const qpKind=$('#qp-kind'),qpAmtWrap=$('#qp-amt-wrap'),qpAsset=$('#qp-asset');
 const syncAmtVis=()=>{qpAmtWrap.hidden=!['coins','jiubi','makeup_checkin'].includes(qpKind.value)};
 qpKind.onchange=syncAmtVis;syncAmtVis();
 request('souvenir-assets').then(res=>{
  if(!isCurrent())return;
  for(const item of (res.items||[])){
   const url=item.imageUrl||item.url||('/assets/souvenirs/'+item.imageHash+'.webp');
   qpAsset.append(new Option(item.itemName+' · '+url.slice(-18),url));
  }
 }).catch(()=>{});
 $('#qp-create').onclick=async()=>{
  try{
   const kind=qpKind.value;
   const name=$('#qp-name').value.trim();
   if(!name)throw Error('请填写奖品名称');
   const needAmt=['coins','jiubi','makeup_checkin'].includes(kind);
   const grantAmount=needAmt?Number($('#qp-amount').value||1):1;
   const rarity=$('#qp-rarity').value;
   const front=qpAsset.value.trim();
   const toy=$('#qp-toy').value||null;
   const weight=Math.round(Number($('#qp-wt').value||1)*100);
   const rawStock=$('#qp-stock').value.trim();
   const stock=rawStock===''?null:Number(rawStock);
   const id='gacha-'+kind.replace('_','-')+'-'+Date.now().toString(36).slice(-5)+Math.random().toString(36).slice(2,5);
   if(!await confirmAction(`确认新建并发布扭蛋奖品「${name}」（类型：${KIND_NAMES[kind]}）并加入奖池列表？`))return;
   await api('products/draft',{id,name,description:name,series:'winter-2026',rarity,kind,grantAmount,channels:['gacha'],assets:front?{front}:{},expectedRevision:0,confirmed:true});
   liveCatalog=await api('products/publish',{id,expectedRevision:1,confirmed:true});
   if(!isCurrent())return;
   // Refresh options in existing prize selects too
   const opts=(liveCatalog.products||[]).filter(r=>r.published?.channels.includes('gacha'));
   for(const sel of all('[data-pid]')){
    const curVal=sel.value;
    sel.innerHTML=`<option value="">选择奖品</option>${opts.map(o=>`<option value="${esc(o.id)}">[${esc(KIND_NAMES[o.published.kind||'souvenir']||'纪念品')}] ${esc(o.published.name)} · ${esc(o.id)}</option>`).join('')}`;
    sel.value=curVal;
   }
   prize({id,weight,toy,stock});
   $('#qp-name').value='';
   msg.textContent=`已新建并发布「${name}」且加入下方奖池列表，请核对权重合计 100% 后点「发布正式奖池」。`;
  }catch(err){feedback(err)}
 };
 $('#reload').onclick=async()=>{if(await confirmAction('重新读取并放弃尚未保存的设置？')&&isCurrent())mountFestival(ctx)};

 form.noValidate=true;form.onsubmit=async e=>{
  e.preventDefault();try{
   if(!form.checkValidity())throw Error('请检查日期、成长、签到与奖品字段是否有效');
   collect();
   const body={
    theme:f.theme.value,homeMode:f.homeMode.value,dayMode:f.dayMode.value,liveLabel:f.liveLabel.value,
    revision:currentRev,enabled:f.enabled.checked,fx:f.fx.checked,start:iso(f.start.value),end:iso(f.end.value),
    freeMakeupEnabled:f.freeMakeupEnabled.checked,
    freeMakeupDay:f.freeMakeupDay.value||cn(c.start).slice(0,10),
    freeMakeupUntil:f.freeMakeupUntil.value?iso(f.freeMakeupUntil.value):iso(f.end.value),
    manual:+f.manual.value,thresholds:all('[data-step]').map(x=>x.valueAsNumber),
    rewards:all('[data-day]').map(x=>map.get(x.dataset.day)),confirmed:true
   };
   if(!await confirmAction('保存网站主题、首页模式、活动时间、特效、成长、签到与免费补签设置？（不会覆盖或清空已配置的扭蛋奖池）'))return;
   await api('festival',body);if(isCurrent()){await mountFestival(ctx);$('[role=status]').textContent='活动设置已保存（未改动扭蛋奖池）；如需发布奖池请点击「发布正式奖池」。'}
  }catch(e){feedback(e)}
 };

 const mkScope=$('#mk-scope'),mkDayWrap=$('#mk-day-wrap'),mkUsersWrap=$('#mk-users-wrap');
 const syncMkScope=()=>{if(!mkScope)return;mkDayWrap.hidden=mkScope.value!=='missed_day';mkUsersWrap.hidden=mkScope.value!=='users'};
 if(mkScope){mkScope.onchange=syncMkScope;syncMkScope();}
 const mkGrantBtn=$('#mk-grant-btn');
 if(mkGrantBtn)mkGrantBtn.onclick=async()=>{
  const st=$('#mk-grant-status');
  try{
   const scope=$('#mk-scope').value;
   const payload={
    scope,
    targetDay:$('#mk-day').value.trim(),
    userIds:$('#mk-users').value.trim(),
    amount:Number($('#mk-amount').value),
    reason:$('#mk-reason').value.trim(),
    requestId:$('#mk-reqid').value.trim(),
    confirmed:true
   };
   if(!await confirmAction(`确认批量发放补签卡？（范围：${scope}，每人 ${payload.amount} 张，原因：${payload.reason}）`))return;
   mkGrantBtn.disabled=true;
   st.textContent='正在发放补签卡…';
   const res=await api('makeup-cards/grant',payload);
   st.textContent=`发放完成：共向 ${res.grantedCount} 位已认证岛民各发放 ${res.amount} 张补签卡（幂等跳过 ${res.skippedCount} 位，道具 ${res.productId}）。`;
   $('#mk-reqid').value=newReqId().replace('adm-tk-','adm-mk-');
  }catch(e){st.textContent='发放失败：'+(e.message||e)}
  finally{mkGrantBtn.disabled=false}
 };

 let generation=0;
 async function list(i,offset=0){
  const seq=++generation,w=i===4,area=$('[data-pane="'+i+'"]');
  try{const d=await api((w?'wishes':'records')+'?offset='+offset);if(seq!==generation||!isCurrent())return;
   area.innerHTML=w?'<h3>许愿审核</h3><p>待审优先，仅通过的内容匿名展示。驳回后岛民可重写。</p>':'<h3>兑换记录</h3><p>商店订单、扭蛋与签到流水 · 北京时间</p>';
   if(!d.rows.length)area.insertAdjacentHTML('beforeend','<p>暂无记录</p>');
   for(const r of d.rows){
    const el=document.createElement('article');
    el.innerHTML=`<small>${esc(cn(r.created_at))}</small>`;
    if(w){
     el.insertAdjacentHTML('beforeend',`<p>${esc(r.message)}</p><strong>${({pending:'待审',approved:'已通过',rejected:'已驳回'})[r.state]}</strong> `);
     for(const [state,label] of [['approved','通过'],['rejected','驳回']])if(state!==r.state){
      const button=document.createElement('button');button.textContent=label;button.onclick=async()=>{try{if(!await confirmAction(label+'这份愿望？'))return;
       const v=await api('review',{id:r.id,message:r.message,from:r.state,state,confirmed:true});$('.banner div').textContent=(v.active?'活动进行中':'未开放')+' · 已挂愿 '+v.count+' · '+stages[v.stage-1]+' · 版本 '+v.revision;await list(i,offset)
      }catch(e){feedback(e)}};el.append(button)}
    }else el.insertAdjacentHTML('beforeend',`<p>${esc(r.kind)} · ${esc(r.name)} × ${r.quantity}　${r.kind==='扭蛋(免费)'?'每日免费':(r.amount?r.amount+(r.kind==='商店'?' 金币':' 券'):'')}</p><small>${esc(r.user_id)} / ${esc(r.request_id)}</small>`);
    area.append(el)}
   for(const [n,dir] of [['上一页',-1],['下一页',1]]){const btn=document.createElement('button');btn.textContent=n;btn.disabled=dir<0?!offset:!d.more;btn.onclick=()=>list(i,offset+50*dir);area.append(btn)}
  }catch(e){feedback(e)}
 }

 let ticketOffset=0,ticketQuery='',ticketFilterUid='';
 async function mountTickets(){
  const area=$('[data-pane="7"]');
  area.innerHTML=`<h3>扭蛋券发放与账本管理</h3>
  <p>手动发放直接写入永久扭蛋券账本并记录后台审计；相同请求编号重放自动幂等，不会重复发券。</p>
  <form id="tk-grant-form">
   <div class="line">
    <label>岛民编号 <input name="userId" required placeholder="BZI-..."></label>
    <label>发放张数 <input name="amount" type="number" min="1" max="1000" required value="1"></label>
    <label>发放原因 <input name="reason" required maxlength="200" placeholder="例如：直播活动补发"></label>
    <label>请求编号（幂等防重）<input name="requestId" required pattern="[-a-zA-Z0-9_]{8,80}" value="${newReqId()}"></label>
   </div>
   <button class="primary" type="submit">确认手动发放扭蛋券</button>
   <button type="button" id="tk-new-id">生成新编号</button>
  </form>
  <h3>查询岛民扭蛋券余额</h3>
  <form id="tk-search-form" class="line">
   <input name="q" placeholder="输入昵称或 BZI 编号（留空看最近 30 位）" value="${esc(ticketQuery)}">
   <button type="submit">查询余额</button>
   <button type="button" id="tk-clear-filter">查看全部流水</button>
  </form>
  <div id="tk-users"></div>
  <h3>扭蛋券发放与消耗账本</h3>
  <div id="tk-ledger"></div>`;

  const grantForm=$('#tk-grant-form');
  $('#tk-new-id').onclick=()=>{grantForm.elements.requestId.value=newReqId()};
  grantForm.onsubmit=async e=>{
   e.preventDefault();
   const gf=grantForm.elements;
   const payload={userId:gf.userId.value.trim(),amount:Number(gf.amount.value),reason:gf.reason.value.trim(),requestId:gf.requestId.value.trim(),confirmed:true};
   if(!await confirmAction(`确认向 ${payload.userId} 手动发放 ${payload.amount} 张扭蛋券？（原因：${payload.reason}）`))return;
   try{
    const res=await api('tickets/grant',payload);
    msg.textContent=res.already?`幂等重放：该编号已发放过，当前余额 ${res.balance} 张。`:`发放成功：${payload.userId} +${res.delta} 张，当前余额 ${res.balance} 张。`;
    gf.requestId.value=newReqId();
    await loadTickets();
   }catch(err){feedback(err)}
  };
  $('#tk-search-form').onsubmit=e=>{e.preventDefault();ticketQuery=e.target.elements.q.value.trim();ticketOffset=0;loadTickets()};
  $('#tk-clear-filter').onclick=()=>{ticketFilterUid='';ticketOffset=0;loadTickets()};
  await loadTickets();
 }

 async function loadTickets(){
  const area=$('[data-pane="7"]');if(!area)return;
  try{
   const qs=new URLSearchParams({q:ticketQuery,offset:String(ticketOffset),...(ticketFilterUid?{userId:ticketFilterUid}:{})});
   const d=await api('tickets?'+qs.toString());if(!isCurrent())return;
   const uBox=$('#tk-users');uBox.replaceChildren();
   for(const u of d.users){
    const art=document.createElement('article');
    art.innerHTML=`<strong>${esc(u.nickname)}</strong> <small>${esc(u.id)}</small> · 余额 <b>${u.balance}</b> 张 `;
    const pick=document.createElement('button');pick.type='button';pick.textContent='填入发放';
    pick.onclick=()=>{$('#tk-grant-form').elements.userId.value=u.id};
    const flt=document.createElement('button');flt.type='button';flt.textContent='只看此人账本';
    flt.onclick=()=>{ticketFilterUid=u.id;ticketOffset=0;loadTickets()};
    art.append(pick,' ',flt);uBox.append(art);
   }
   if(!d.users.length)uBox.innerHTML='<p>未找到匹配岛民</p>';

   const lBox=$('#tk-ledger');lBox.replaceChildren();
   if(ticketFilterUid)lBox.insertAdjacentHTML('beforeend',`<p>当前筛选岛民：<code>${esc(ticketFilterUid)}</code></p>`);
   for(const r of d.ledger.rows){
    const art=document.createElement('article');
    art.innerHTML=`<small>${esc(cn(r.created_at))}</small><p><b>${r.delta>0?'+'+r.delta:r.delta} 券</b> · ${esc(r.reason)} · ${esc(r.nickname||r.user_id)}</p><small>${esc(r.user_id)} / ${esc(r.source)}</small>`;
    lBox.append(art);
   }
   if(!d.ledger.rows.length)lBox.insertAdjacentHTML('beforeend','<p>暂无扭蛋券流水</p>');
   for(const [n,dir] of [['上一页',-1],['下一页',1]]){
    const btn=document.createElement('button');btn.type='button';btn.textContent=n;
    btn.disabled=dir<0?!ticketOffset:!d.ledger.more;
    btn.onclick=()=>{ticketOffset+=50*dir;loadTickets()};
    lBox.append(btn);
   }
  }catch(e){feedback(e)}
 }

 let shopLoaded=false,ticketsLoaded=false;
 function show(i){
  msg.textContent='';
  all('nav button').forEach((el,j)=>el.setAttribute('aria-selected',i===j));
  all('[data-pane]').forEach(el=>el.hidden=+el.dataset.pane!==i);
  form.hidden=i>3;
  if(i===4||i===6)list(i);
  if(i===5&&!shopLoaded){shopLoaded=true;mountWinterManagement({...ctx,root:$('[data-pane="5"]')})}
  if(i===7){if(!ticketsLoaded){ticketsLoaded=true;mountTickets()}else loadTickets()}
 }
 ;['活动与特效','树木成长','签到奖励','扭蛋奖池','许愿审核','OC 周边商店','兑换记录','扭蛋券管理'].forEach((label,i)=>{
  const b=document.createElement('button');b.textContent=label;b.onclick=()=>show(i);$('nav').append(b)
 });
 show(0);
 }catch(e){if(isCurrent())root.querySelector('[role=status]').textContent=e.message}
}
