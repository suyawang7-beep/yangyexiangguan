const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const toLocal=iso=>iso?new Date(Date.parse(iso)+28800000).toISOString().slice(0,16):'';
const fromLocal=val=>val?new Date(val+':00+08:00').toISOString():null;

export async function mountModulesManagement({root,request,confirmAction,isCurrent}){
 root.innerHTML=`<h2>模块开放管理</h2>
 <p>统一控制各前台模块的开放状态：<b>立即开放</b>、<b>暂未开放</b> 或 <b>北京时间定时开放</b>。保存后立即生效，无需重新部署。</p>
 <p>未开放模块将在首页、导航、个人中心、3D 导览统一显示「即将开放」并拦截直达网址与业务接口；已有作品、订单、库存与历史数据均完整保留。</p>
 <p data-status role="status">正在读取模块开放状态…</p>
 <div data-list class="integration-grid"></div>`;

 const status=root.querySelector('[data-status]');
 const list=root.querySelector('[data-list]');
 let busy=false;

 function render(data){
  list.replaceChildren();
  for(const m of (data.items||[])){
   const form=document.createElement('form');
   form.className='panel integration-form';
   const badge=m.isOpen?'🟢 当前已开放':(m.state==='scheduled'?'🕒 定时待开放':'🔒 暂未开放');
   form.innerHTML=`<h3>${esc(m.name)} <small style="font-weight:500;opacity:.8">${badge}</small></h3>
    <p>${esc(m.description)}<br><small>入口路径：<code>${esc(m.path)}</code> · 版本 v${m.revision}${m.openAtBeijing?' · 定时：'+esc(m.openAtBeijing):''}</small></p>
    <label>开放模式
     <select name="state">
      <option value="open" ${m.state==='open'?'selected':''}>立即开放</option>
      <option value="closed" ${m.state==='closed'?'selected':''}>暂未开放（拦截入口与接口）</option>
      <option value="scheduled" ${m.state==='scheduled'?'selected':''}>北京时间定时开放</option>
     </select>
    </label>
    <label data-openat-wrap ${m.state==='scheduled'?'':'hidden'}>定时开放时间（北京时间 UTC+8）
     <input name="openAt" type="datetime-local" value="${esc(toLocal(m.openAt))}">
    </label>
    <button type="submit" class="primary">确认并保存</button>`;

   const sel=form.elements.state;
   const wrap=form.querySelector('[data-openat-wrap]');
   sel.onchange=()=>{wrap.hidden=sel.value!=='scheduled'};

   form.onsubmit=async e=>{
    e.preventDefault();
    if(busy||!isCurrent())return;
    const state=sel.value;
    const openAt=state==='scheduled'?fromLocal(form.elements.openAt.value):null;
    if(state==='scheduled'&&!openAt){status.textContent='请先选择定时开放的北京时间';return}
    const label={open:'立即开放',closed:'暂未开放',scheduled:'定时开放（'+form.elements.openAt.value.replace('T',' ')+' 北京时间）'}[state];
    if(!await confirmAction(`确认将「${m.name}」设为：${label}？保存后立即生效。`)||!isCurrent())return;
    busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
     const next=await request('site-modules',{id:m.id,state,openAt,expectedRevision:m.revision,confirmed:true});
     if(!isCurrent())return;
     render(next);
     status.textContent=`已更新「${m.name}」为 ${label}，前后台已立即生效。`;
    }catch(err){
     if(isCurrent())status.textContent=err.message+'（请刷新后重试）';
    }finally{
     busy=false;
     if(isCurrent())root.querySelectorAll('button').forEach(b=>b.disabled=false);
    }
   };
   list.append(form);
  }
 }

 async function load(){
  const data=await request('site-modules');
  if(!isCurrent())return;
  render(data);
  status.textContent='已读取最新模块开放状态（服务器北京时间同步）';
 }

 try{await load()}catch(e){if(isCurrent())status.textContent=e.message}
}
