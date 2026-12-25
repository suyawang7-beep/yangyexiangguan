const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const toLocal=v=>v?new Date(Date.parse(v)+28800000).toISOString().slice(0,16):'';
const fromLocal=v=>v?new Date(v+':00+08:00').toISOString():null;
const rewardSummary=t=>{
 const parts=[];
 if((t.rewardType==='coins'||t.rewardType==='both')&&t.rewardCoins>0)parts.push(t.rewardCoins+' 金币');
 if((t.rewardType==='tickets'||t.rewardType==='both')&&t.rewardTickets>0)parts.push(t.rewardTickets+' 张永久扭蛋券');
 return parts.join(' + ')||'—';
};

export async function mountCommissionManagement({root,request,confirmAction,isCurrent}){
 root.innerHTML=`<h2>岛民事务所 · 海风委托簿管理</h2>
 <p>所有委托奖励均由服务端验证后原子写入原金币账本或永久扭蛋券账本，不创建第二套货币体系；旧融卡次数发放已全面下线。</p>
 <p data-status role="status">正在读取委托配置…</p>
 <h3>标准委托配置（第一批开放 / 第二批预留）</h3>
 <div data-tasks class="integration-grid"></div>
 <h3>岛主特别委托（限时自定义）</h3>
 <div data-definitions class="integration-links" style="margin-bottom:12px"></div>
 <form class="integration-form panel" data-config>
  <label>编号<input name="id" required pattern="[a-z][a-z0-9-]{1,50}" placeholder="如 winter-special-01"></label>
  <label>标题<input name="name" required maxlength="80" placeholder="岛主特别委托标题"></label>
  <label>任务描述<textarea name="description" required maxlength="2000"></textarea></label>
  <label>参与门槛说明（选填，最多200字）<input name="threshold" maxlength="200" placeholder="例如：已认证岛民，附真实活动参与说明"></label>
  <label>开始时间（北京时间）<input name="startsAt" type="datetime-local" required></label>
  <label>结束时间（北京时间）<input name="endsAt" type="datetime-local" required></label>
  <label>奖励类型<select name="rewardType"><option value="tickets">永久扭蛋券</option><option value="coins">金币</option><option value="both">金币 + 永久扭蛋券</option></select></label>
  <label>金币数量<input name="rewardCoins" type="number" min="0" max="500" step="0.1" value="0"></label>
  <label>扭蛋券数量（默认 1–2 张）<input name="rewardTickets" type="number" min="0" max="20" step="1" value="1"></label>
  <label>领取限制<select name="limit"><option value="once">每人一次</option><option value="week">每人每自然周一次</option></select></label>
  <label><input name="requiresReview" type="checkbox" checked>需要岛主审核通过后方可领取</label>
  <label>状态<select name="status"><option value="draft">草稿</option><option value="active">启用</option><option value="paused">停用</option><option value="archived">归档</option></select></label>
  <button type="submit" class="primary">确认并保存特别委托</button>
 </form>
 <h3>特别委托待审核与历史投稿（最近 100 条）</h3>
 <div data-reviews></div>
 <h3>委托奖励发放记录（最近 100 条）</h3>
 <div data-grants></div>`;

 const form=root.querySelector('[data-config]'),status=root.querySelector('[data-status]');
 let definitions=[],busy=false;

 function renderTasks(tasks){
  const box=root.querySelector('[data-tasks]');
  box.replaceChildren();
  for(const t of (tasks||[])){
   const f=document.createElement('form');
   f.className='panel integration-form';
   const batchLabel=t.batch===1?'第一批':'第二批预留';
   f.innerHTML=`<h4>${esc(t.name)} <small>(${batchLabel} · ${t.enabled?'已启用':'已停用'} · v${t.revision})</small></h4>
    <p><small>当前奖励：${esc(rewardSummary(t))} · 周期：${{day:'每日',week:'每周',once:'一次性'}[t.period]||t.period}</small></p>
    <label><input name="enabled" type="checkbox" ${t.enabled?'checked':''}> 启用此委托</label>
    <label>标题<input name="name" maxlength="60" required value="${esc(t.name)}"></label>
    <label>说明<textarea name="description" maxlength="500" required>${esc(t.description)}</textarea></label>
    <label>周期<select name="period"><option value="day" ${t.period==='day'?'selected':''}>每日</option><option value="week" ${t.period==='week'?'selected':''}>每周</option><option value="once" ${t.period==='once'?'selected':''}>一次性</option></select></label>
    <label>奖励类型<select name="rewardType"><option value="coins" ${t.rewardType==='coins'?'selected':''}>金币</option><option value="tickets" ${t.rewardType==='tickets'?'selected':''}>永久扭蛋券</option><option value="both" ${t.rewardType==='both'?'selected':''}>金币 + 扭蛋券</option></select></label>
    <label>金币数量<input name="rewardCoins" type="number" min="0" max="500" step="0.1" value="${esc(t.rewardCoins)}"></label>
    <label>扭蛋券数量<input name="rewardTickets" type="number" min="0" max="20" step="1" value="${esc(t.rewardTickets)}"></label>
    <label>开始时间（北京时间，留空不限）<input name="startsAt" type="datetime-local" value="${esc(toLocal(t.startsAt))}"></label>
    <label>结束时间（北京时间，留空不限）<input name="endsAt" type="datetime-local" value="${esc(toLocal(t.endsAt))}"></label>
    <button type="submit">保存任务配置</button>`;
   f.onsubmit=e=>{
    e.preventDefault();
    const el=f.elements;
    run(async()=>{
     if(!await confirmAction(`确认保存「${el.name.value}」的启停、奖励与时间配置？`))return;
     await request('commissions/task',{
      id:t.id,
      name:el.name.value.trim(),
      description:el.description.value.trim(),
      period:el.period.value,
      enabled:el.enabled.checked,
      rewardType:el.rewardType.value,
      rewardCoins:Number(el.rewardCoins.value||0),
      rewardTickets:Number(el.rewardTickets.value||0),
      maxClaims:1,
      startsAt:fromLocal(el.startsAt.value),
      endsAt:fromLocal(el.endsAt.value),
      expectedRevision:t.revision,
      confirmed:true
     });
    });
   };
   box.append(f);
  }
 }

 async function load(){
  const data=await request('commissions');
  if(!isCurrent())return;
  renderTasks(data.tasks);
  definitions=data.definitions||[];
  const list=root.querySelector('[data-definitions]');
  list.replaceChildren();
  for(const d of definitions){
   const b=document.createElement('button');
   b.type='button';
   b.textContent=`${d.name} · ${d.status} · ${rewardSummary(d)} · v${d.revision}`;
   b.onclick=()=>{
    form.elements.id.value=d.id;
    form.elements.name.value=d.name;
    form.elements.description.value=d.description;
    form.elements.threshold.value=d.threshold||'';
    form.elements.rewardType.value=d.rewardType||'tickets';
    form.elements.rewardCoins.value=d.rewardCoins||0;
    form.elements.rewardTickets.value=d.rewardTickets||1;
    form.elements.limit.value=d.claim_limit;
    form.elements.requiresReview.checked=!!d.requires_review;
    form.elements.status.value=d.status;
    form.elements.startsAt.value=toLocal(d.starts_at);
    form.elements.endsAt.value=toLocal(d.ends_at);
   };
   list.append(b);
  }
  const reviews=root.querySelector('[data-reviews]');
  reviews.replaceChildren();
  if(!(data.submissions||[]).length){
   reviews.innerHTML='<p>暂无特别委托投稿</p>';
  }else{
   for(const r of data.submissions){
    const box=document.createElement('section');
    box.className='panel';
    box.innerHTML=`<h4>${esc(r.nickname||r.userId)} (${esc(r.userId)}) · ${esc(r.commissionId)} · ${esc(r.period)}</h4><p>${esc(r.body)}</p><p>审核状态：<b>${esc({pending:'待审核',approved:'已通过',rejected:'已驳回'}[r.decision]||r.decision)}</b></p>`;
    for(const [decision,label] of [['approved','通过'],['rejected','驳回']]){
     const btn=document.createElement('button');
     btn.type='button';btn.textContent=label;
     btn.onclick=()=>run(async()=>{
      if(!await confirmAction(`确认${label}此参与说明？`))return;
      await request('commissions/review',{id:r.id,decision,expectedRevision:r.revision,confirmed:true});
     });
     box.append(btn,' ');
    }
    reviews.append(box);
   }
  }
  const grants=root.querySelector('[data-grants]');
  const rows=(data.grants||[]).map(g=>`<tr><td>${esc(toLocal(g.claimedAt).replace('T',' '))}</td><td>${esc(g.nickname||g.userId)}</td><td>${esc(g.taskId)}</td><td>${esc(g.period)}</td><td>${esc(g.rewardType==='legacy'?'历史记录':rewardSummary(g))}</td></tr>`).join('');
  grants.innerHTML=`<div class="table-wrap"><table><thead><tr><th>时间（北京时间）</th><th>岛民</th><th>委托</th><th>周期</th><th>发放奖励</th></tr></thead><tbody>${rows||'<tr><td colspan="5">暂无发放记录</td></tr>'}</tbody></table></div>`;
  status.textContent='已读取最新海风委托簿配置与发放记录';
 }

 async function run(fn){
  if(busy||!isCurrent())return;
  busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{await fn();if(!isCurrent())return;await load();status.textContent='服务器已确认并记录审计'}
  catch(e){if(isCurrent())status.textContent=e.message}
  finally{busy=false;if(isCurrent())root.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }

 form.onsubmit=e=>{
  e.preventDefault();
  const f=form.elements;
  const b={
   id:f.id.value.trim(),
   name:f.name.value.trim(),
   description:f.description.value.trim(),
   threshold:f.threshold.value.trim(),
   startsAt:fromLocal(f.startsAt.value),
   endsAt:fromLocal(f.endsAt.value),
   rewardType:f.rewardType.value,
   rewardCoins:Number(f.rewardCoins.value||0),
   rewardTickets:Number(f.rewardTickets.value||0),
   limit:f.limit.value,
   requiresReview:f.requiresReview.checked,
   status:f.status.value,
   expectedRevision:definitions.find(d=>d.id===f.id.value.trim())?.revision||0,
   confirmed:true
  };
  run(async()=>{
   if(!await confirmAction(`确认保存特别委托「${b.name}」配置？`))return;
   await request('commissions/configure',b);
  });
 };

 try{await load()}catch(e){if(isCurrent())status.textContent=e.message}
}
