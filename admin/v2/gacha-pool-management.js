const esc=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const KIND_META={
 avatar_frame:{label:'头像框',needArt:true,hint:'上传透明底 PNG/WebP 头像框，抽中自动解锁，个人中心可佩戴'},
 medal:{label:'勋章',needArt:true,hint:'上传透明底 PNG/WebP 勋章，抽中自动解锁，最多佩戴 3 枚'},
 title:{label:'头衔',needArt:false,hint:'填写头衔名称，可选上传横向无字底板（前台叠加渲染文字），抽中自动解锁并可佩戴'},
 souvenir:{label:'普通纪念品',needArt:true,hint:'上传透明底 PNG/WebP 纪念品图，抽中记入个人收藏'},
 badge:{label:'徽章',needArt:true,hint:'上传透明底 PNG/WebP 徽章图，抽中记入徽章收藏'},
 coins:{label:'金币',needArt:false,hint:'虚拟货币奖励，抽中直接计入现有金币账本，无需上传图片'},
 jiubi:{label:'啾币',needArt:false,hint:'线下周边池计数，抽中自动累加，无需上传图片'},
 makeup_checkin:{label:'补签次数',needArt:false,hint:'活动补签次数，抽中自动累加，无需上传图片'}
};

const TOY_LABELS=[
 ['','自动匹配摆件（推荐）'],
 ['bird','围巾肥啾'],
 ['cat','毛帽屁宝'],
 ['lighthouse','初雪灯塔'],
 ['tree','圣诞许愿树'],
 ['house','岛主小屋'],
 ['star','暖冬星星'],
 ['zhizhi','雪日吱吱'],
 ['caicai','雪日菜菜'],
 ['prince','雪啾小王子']
];

async function fileToTransparentWebpBase64(file){
 if(!file)throw Error('请先选择 PNG 或 WebP 图片');
 if(!['image/png','image/webp'].includes(file.type)&&!/\.(png|webp)$/i.test(file.name||'')){
  throw Error('仅支持透明 PNG 或 WebP 素材');
 }
 if(file.type==='image/webp'){
  const buf=await file.arrayBuffer();
  const bytes=new Uint8Array(buf);
  let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
  return btoa(bin);
 }
 const bitmap=await createImageBitmap(file);
 const maxSide=1200;
 const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
 const w=Math.max(1,Math.round(bitmap.width*scale));
 const h=Math.max(1,Math.round(bitmap.height*scale));
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,w,h);
 ctx.drawImage(bitmap,0,0,w,h);
 bitmap.close?.();
 const dataUrl=canvas.toDataURL('image/webp',0.92);
 if(!dataUrl.startsWith('data:image/webp;base64,'))throw Error('浏览器无法导出透明 WebP，请直接上传 .webp 文件');
 return dataUrl.slice('data:image/webp;base64,'.length);
}

function makeFreshId(){
 return 'prize-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
}

export async function mountGachaPoolManagement({root,request,confirmAction,isCurrent}){
 root.innerHTML='<h2>扭蛋奖品与奖池管理</h2><p class="muted">正在读取奖品库与奖池配置…</p>';

 const state={
  products:[],
  poolRevision:0,
  poolPublished:[],
  poolDraft:[],
  drawnCounts:{},
  // Filter state
  search:'',
  kindFilter:'all',
  statusFilter:'active',
  // Form state (preserved on error so retry never loses inputs or duplicates!)
  form:{
   id:makeFreshId(),
   isEdit:false,
   expectedRevision:0,
   name:'',
   description:'',
   kind:'avatar_frame',
   rarity:'SR',
   grantAmount:1,
   sortOrder:0,
   defaultStock:'',
   imageUrl:'',
   disabled:false,
   uploading:false
  },
  statusMsg:'',
  statusErr:false,
  poolMsg:'',
  poolErr:false,
  busy:false
 };

 async function reload(preserveDraft=false){
  const [cat,pool]=await Promise.all([
   request('winter/catalog'),
   request('winter/pool')
  ]);
  if(!isCurrent())return;
  state.products=cat.products||[];
  state.poolRevision=pool.revision||0;
  state.poolPublished=pool.poolPublished||[];
  state.drawnCounts=pool.drawnCounts||{};
  if(!preserveDraft){
   state.poolDraft=(pool.poolDraft||[]).map(x=>({
    id:x.id,
    weight:x.weight||0,
    stock:x.stock===null||x.stock===undefined?'':x.stock,
    toy:x.toy||''
   }));
  }
  render();
 }

 function productById(id){
  return state.products.find(p=>p.id===id)||null;
 }

 function publishedProduct(id){
  const p=productById(id);
  return p?.published||p?.draft||null;
 }

 function resetForm(){
  state.form={
   id:makeFreshId(),
   isEdit:false,
   expectedRevision:0,
   name:'',
   description:'',
   kind:'avatar_frame',
   rarity:'SR',
   grantAmount:1,
   sortOrder:0,
   defaultStock:'',
   imageUrl:'',
   disabled:false,
   uploading:false
  };
 }

 function loadForEdit(prod){
  const src=prod.draft||prod.published;
  state.form={
   id:prod.id,
   isEdit:true,
   expectedRevision:prod.revision||0,
   name:src.name||'',
   description:src.description||'',
   kind:src.kind||'souvenir',
   rarity:src.rarity||'SR',
   grantAmount:src.grantAmount||1,
   sortOrder:src.sortOrder||0,
   defaultStock:'',
   imageUrl:src.assets?.front||'',
   disabled:!!src.disabled,
   uploading:false
  };
  state.statusMsg='正在编辑「'+src.name+'」（编号 '+prod.id+'）';
  state.statusErr=false;
  render();
  root.querySelector('#gp-form-card')?.scrollIntoView({behavior:'smooth',block:'start'});
 }

 function poolStats(){
  let totalBp=0;
  const issues=[];
  for(const item of state.poolDraft){
   const bp=Math.round(Number(item.weight)||0);
   totalBp+=bp;
   const p=productById(item.id);
   const pub=p?.published;
   if(!pub){issues.push(`「${item.id}」尚未发布到奖品库`);continue;}
   if(pub.disabled)issues.push(`「${pub.name}」已停用`);
   if(bp<=0)issues.push(`「${pub.name}」概率须大于 0%`);
   const meta=KIND_META[pub.kind]||KIND_META.souvenir;
   if(meta.needArt&&!pub.assets?.front)issues.push(`「${pub.name}」缺少透明素材图`);
   const drawn=state.drawnCounts[item.id]||0;
   if(item.stock!==''&&item.stock!==null&&item.stock!==undefined){
    const st=Number(item.stock);
    if(!Number.isSafeInteger(st)||st<=drawn)issues.push(`「${pub.name}」库存须大于已抽出数（${drawn}）`);
   }
  }
  if(!state.poolDraft.length)issues.push('奖池为空，请至少加入 1 个奖品');
  if(totalBp!==10000)issues.push(`当前概率合计 ${(totalBp/100).toFixed(2)}%，需调整至 100.00%`);
  return {totalBp,remainBp:10000-totalBp,issues,canPublish:issues.length===0};
 }

 async function handleFileUpload(file){
  if(!file)return;
  state.form.uploading=true;
  state.statusMsg='正在转换并上传透明素材…';
  state.statusErr=false;
  render();
  try{
   const base64=await fileToTransparentWebpBase64(file);
   const itemName=(state.form.name||file.name.replace(/\.[^.]+$/,'')||'gacha-art').slice(0,40)+'-'+Date.now().toString(36);
   const res=await request('souvenir-assets/save',{
    itemName,
    description:'扭蛋奖品透明素材',
    license:'不吱岛官方素材',
    base64,
    expectedRevision:0,
    confirmed:true
   });
   const found=(res.items||[]).find(x=>x.itemName===itemName);
   state.form.imageUrl=found?.imageUrl||res.imageUrl||res.url||'';
   if(!state.form.imageUrl)throw Error('服务器未返回素材地址，请重试');
   state.statusMsg='透明素材上传成功，可立即预览并保存奖品。';
   state.statusErr=false;
  }catch(err){
   state.statusMsg='素材上传失败：'+err.message+'（已保留表单内容，可重试）';
   state.statusErr=true;
  }finally{
   state.form.uploading=false;
   render();
  }
 }

 async function savePrize(andAddToPool){
  if(state.busy)return;
  const f=state.form;
  const meta=KIND_META[f.kind]||KIND_META.souvenir;
  if(!f.name.trim()){state.statusMsg='请填写奖品名称';state.statusErr=true;render();return;}
  if(meta.needArt&&!f.imageUrl){state.statusMsg=`${meta.label}必须先上传透明 PNG/WebP 素材图`;state.statusErr=true;render();return;}
  state.busy=true;
  state.statusMsg='正在保存并发布奖品…';
  state.statusErr=false;
  render();
  try{
   const curProd=productById(f.id);
   const rev=curProd?curProd.revision:f.expectedRevision;
   const payload={
    id:f.id,
    name:f.name.trim(),
    description:f.description.trim()||f.name.trim(),
    series:'winter-2026',
    rarity:f.rarity,
    kind:f.kind,
    grantAmount:['coins','jiubi','makeup_checkin'].includes(f.kind)?Number(f.grantAmount||1):1,
    sortOrder:Number(f.sortOrder||0),
    disabled:!!f.disabled,
    channels:['gacha'],
    assets:f.imageUrl?{front:f.imageUrl}:{},
    expectedRevision:rev,
    confirmed:true
   };
   const afterDraft=await request('winter/products/draft',payload);
   const updated=(afterDraft.products||[]).find(p=>p.id===f.id);
   const pubRev=updated?updated.revision:(rev+1);
   await request('winter/products/publish',{id:f.id,expectedRevision:pubRev,confirmed:true});
   await reload(true);
   if(andAddToPool&&!state.poolDraft.some(x=>x.id===f.id)){
    const rem=Math.max(0,10000-state.poolDraft.reduce((s,x)=>s+(Number(x.weight)||0),0));
    state.poolDraft.push({
     id:f.id,
     weight:rem>0?rem:0,
     stock:f.defaultStock!==''?Number(f.defaultStock):'',
     toy:''
    });
   }
   const savedName=f.name.trim();
   resetForm();
   state.statusMsg=andAddToPool?`奖品「${savedName}」已保存并加入下方当前奖池草稿！`:`奖品「${savedName}」已保存到奖品库！`;
   state.statusErr=false;
  }catch(err){
   // Keep ALL unsaved inputs & same f.id so retry NEVER duplicates!
   state.statusMsg='保存失败：'+err.message+'（已保留所有未保存内容，可直接重试，不会重复创建）';
   state.statusErr=true;
  }finally{
   state.busy=false;
   render();
  }
 }

 async function toggleDisable(prod){
  if(state.busy)return;
  const src=prod.draft||prod.published;
  const nextDisabled=!src.disabled;
  const ok=await confirmAction(nextDisabled
   ?`确认停用「${src.name}」？停用后不会删除岛民已获得的收藏与历史资产，且该奖品无法继续发布进奖池。`
   :`确认重新启用「${src.name}」？`);
  if(!ok||!isCurrent())return;
  state.busy=true;
  try{
   const afterDraft=await request('winter/products/draft',{...src,disabled:nextDisabled,expectedRevision:prod.revision,confirmed:true});
   const updated=(afterDraft.products||[]).find(p=>p.id===prod.id);
   await request('winter/products/publish',{id:prod.id,expectedRevision:updated.revision,confirmed:true});
   await reload(true);
   state.statusMsg=`已${nextDisabled?'停用':'启用'}「${src.name}」（历史收藏与资产完好保留）。`;
   state.statusErr=false;
  }catch(err){
   state.statusMsg='操作失败：'+err.message;
   state.statusErr=true;
  }finally{
   state.busy=false;
   render();
  }
 }

 async function saveOrPublishPool(isPublish){
  if(state.busy)return;
  const st=poolStats();
  if(isPublish&&!st.canPublish){
   state.poolMsg='发布校验未通过：'+st.issues.join('；');
   state.poolErr=true;
   render();
   return;
  }
  const ok=await confirmAction(isPublish
   ?`确认发布正式扭蛋奖池（共 ${state.poolDraft.length} 个奖品，总概率 100.00%）？本操作仅更新奖池，绝不覆盖签到、活动时间或首页设置。`
   :`确认保存当前奖池草稿（共 ${state.poolDraft.length} 个奖品）？`);
  if(!ok||!isCurrent())return;
  state.busy=true;
  state.poolMsg=isPublish?'正在校验并发布正式奖池…':'正在保存奖池草稿…';
  state.poolErr=false;
  render();
  try{
   const poolPayload=state.poolDraft.map(x=>({
    id:x.id,
    weight:Math.round(Number(x.weight)||0),
    stock:x.stock===''||x.stock===null||x.stock===undefined?null:Number(x.stock),
    toy:x.toy||null
   }));
   const res=await request(isPublish?'winter/pool/publish':'winter/pool/draft',{
    pool:poolPayload,
    revision:state.poolRevision,
    confirmed:true
   });
   state.poolRevision=res.revision;
   state.poolPublished=res.poolPublished||[];
   state.drawnCounts=res.drawnCounts||{};
   state.poolDraft=(res.poolDraft||[]).map(x=>({
    id:x.id,
    weight:x.weight||0,
    stock:x.stock===null||x.stock===undefined?'':x.stock,
    toy:x.toy||''
   }));
   state.poolMsg=isPublish?'正式奖池已发布生效！（活动时间、七日签到与首页模式均未改动）':'奖池草稿已保存（未发布到前台）。';
   state.poolErr=false;
  }catch(err){
   state.poolMsg=(isPublish?'发布失败：':'草稿保存失败：')+err.message;
   state.poolErr=true;
  }finally{
   state.busy=false;
   render();
  }
 }

 function render(){
  const f=state.form;
  const meta=KIND_META[f.kind]||KIND_META.souvenir;
  const showAmount=['coins','jiubi','makeup_checkin'].includes(f.kind);
  const st=poolStats();
  const inPoolIds=new Set(state.poolDraft.map(x=>x.id));

  const filteredProducts=state.products.filter(p=>{
   const src=p.published||p.draft;
   if(!src)return false;
   if(state.kindFilter!=='all'&&src.kind!==state.kindFilter)return false;
   if(state.statusFilter==='active'&&src.disabled)return false;
   if(state.statusFilter==='disabled'&&!src.disabled)return false;
   if(state.search){
    const q=state.search.toLowerCase();
    if(!`${p.id} ${src.name} ${src.description||''}`.toLowerCase().includes(q))return false;
   }
   return true;
  });

  const checkerBg='background:repeating-conic-gradient(#eef2f9 0% 25%,#ffffff 0% 50%) 50%/16px 16px';
  const titlePlatePreview=f.kind==='title'
   ?`<div style="margin-top:8px;display:inline-flex;align-items:center;justify-content:center;min-width:160px;min-height:36px;padding:4px 16px;border-radius:999px;font-weight:700;color:#223f6f;${f.imageUrl?`background:url('${esc(f.imageUrl)}') center/100% 100% no-repeat`:'background:linear-gradient(135deg,#e7f1ff,#f4ecff);border:1px solid #b8cdec'}">${esc(f.name||'头衔文字预览')}</div>`
   :'';

  root.innerHTML=`
   <style>
    .gp-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:16px;align-items:start}
    @media(max-width:1040px){.gp-grid{grid-template-columns:1fr}}
    .gp-dropzone{border:2px dashed #93b3df;border-radius:14px;padding:16px;text-align:center;cursor:pointer;transition:.2s;${checkerBg}}
    .gp-dropzone.over{border-color:#446fc2;background:#ebf3ff}
    .gp-meter{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;margin-bottom:12px;border:1.5px solid ${st.totalBp===10000?'#48a868':'#d97757'};background:${st.totalBp===10000?'#effaf3':'#fff7f4'}}
    .gp-card{display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;border:1px solid #d5e2f3;background:#fff;margin-bottom:8px}
    .gp-thumb{width:54px;height:54px;border-radius:10px;display:grid;place-items:center;flex-shrink:0;overflow:hidden;border:1px solid #dce6f5;${checkerBg}}
    .gp-thumb img{width:100%;height:100%;object-fit:contain}
    .gp-pool-row{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;border:1px solid #d5e2f3;background:#fff;margin-bottom:8px;overflow:hidden}
    .gp-pool-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
    .gp-pool-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:end}
    .gp-pool-fields input,.gp-pool-fields select{width:100%;box-sizing:border-box;min-width:0}
    @media(max-width:640px){.gp-pool-fields{grid-template-columns:1fr}}
    .gp-badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;background:#eef4ff;color:#2c4d85;border:1px solid #cadbf5}
    .gp-err{color:#b42318;font-weight:600}
    .gp-ok{color:#157347;font-weight:600}
   </style>

   <section class="panel" id="gp-form-card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
     <h2>${f.isEdit?`编辑奖品 · ${esc(f.name)}`:'＋ 新建扭蛋奖品（支持拖拽上传透明素材）'}</h2>
     ${f.isEdit?'<button type="button" id="gp-new-btn">取消编辑 / 改为新建</button>':''}
    </div>
    <p class="muted" style="margin:4px 0 10px">${esc(meta.hint)}</p>
    ${state.statusMsg?`<p role="status" class="${state.statusErr?'gp-err':'gp-ok'}">${esc(state.statusMsg)}</p>`:''}

    <div style="display:grid;grid-template-columns:220px minmax(0,1fr);gap:16px;align-items:start">
     <div>
      <div id="gp-dropzone" class="gp-dropzone" tabindex="0" role="button" aria-label="拖拽或点击上传透明 PNG/WebP 素材">
       ${f.imageUrl
        ?`<img src="${esc(f.imageUrl)}" alt="素材预览" style="max-width:100%;max-height:150px;object-fit:contain;display:block;margin:0 auto">`
        :`<div style="padding:18px 8px;color:#526d95"><strong>拖拽 PNG / WebP 到此</strong><br><small>或点击选择透明底素材</small></div>`}
       <input type="file" id="gp-file" accept="image/png,image/webp" hidden>
      </div>
      <div style="display:flex;gap:6px;margin-top:8px;justify-content:center;flex-wrap:wrap">
       <button type="button" id="gp-pick-file">${f.uploading?'上传中…':(f.imageUrl?'更换素材':'选择图片')}</button>
       ${f.imageUrl?'<button type="button" id="gp-clear-img">清除图片</button>':''}
      </div>
      ${titlePlatePreview}
     </div>

     <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
      <label>奖品名称 *
       <input id="gp-name" value="${esc(f.name)}" maxlength="100" placeholder="例如：冰晶星光头像框 / 雪夜守望者">
      </label>
      <label>奖品类型 *
       <select id="gp-kind">
        ${Object.entries(KIND_META).map(([k,v])=>`<option value="${k}" ${f.kind===k?'selected':''}>${v.label}</option>`).join('')}
       </select>
      </label>
      <label>稀有度
       <select id="gp-rarity">
        ${['UR','SSR','SR','R','N'].map(r=>`<option value="${r}" ${f.rarity===r?'selected':''}>${r}</option>`).join('')}
       </select>
      </label>
      ${showAmount?`<label>单次发放数量
       <input id="gp-amount" type="number" step="${f.kind==='coins'?'0.1':'1'}" min="${f.kind==='coins'?'0.1':'1'}" value="${esc(f.grantAmount)}">
      </label>`:''}
      <label>加入奖池默认库存（留空不限）
       <input id="gp-stock" type="number" min="1" step="1" value="${esc(f.defaultStock)}" placeholder="留空表示不限库存">
      </label>
      <label>排序值（越小越靠前）
       <input id="gp-sort" type="number" step="1" value="${esc(f.sortOrder)}">
      </label>
      <label style="grid-column:1/-1">奖品说明
       <input id="gp-desc" value="${esc(f.description)}" maxlength="500" placeholder="简短介绍奖品外观或用途">
      </label>
      <div style="grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">
       <button type="button" class="primary" id="gp-save-add" ${state.busy||f.uploading?'disabled':''}>${f.isEdit?'保存修改并保留在奖池':'保存并直接加入当前奖池'}</button>
       <button type="button" id="gp-save-only" ${state.busy||f.uploading?'disabled':''}>仅保存到奖品库</button>
      </div>
     </div>
    </div>
   </section>

   <div class="gp-grid">
    <section class="panel">
     <h3>奖品库（共 ${filteredProducts.length} / ${state.products.length} 项）</h3>
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <input id="gp-search" type="search" value="${esc(state.search)}" placeholder="搜索名称或编号…" style="flex:1;min-width:140px">
      <select id="gp-filter-kind">
       <option value="all" ${state.kindFilter==='all'?'selected':''}>全部类型</option>
       ${Object.entries(KIND_META).map(([k,v])=>`<option value="${k}" ${state.kindFilter===k?'selected':''}>${v.label}</option>`).join('')}
      </select>
      <select id="gp-filter-status">
       <option value="active" ${state.statusFilter==='active'?'selected':''}>启用中</option>
       <option value="disabled" ${state.statusFilter==='disabled'?'selected':''}>已停用</option>
       <option value="all" ${state.statusFilter==='all'?'selected':''}>全部状态</option>
      </select>
     </div>
     <div id="gp-lib-list">
      ${filteredProducts.length?filteredProducts.map(p=>{
       const src=p.published||p.draft;
       const inPool=inPoolIds.has(p.id);
       const km=KIND_META[src.kind]||KIND_META.souvenir;
       return `<div class="gp-card" style="${src.disabled?'opacity:.62':''}">
        <div class="gp-thumb">${src.assets?.front?`<img src="${esc(src.assets.front)}" alt="${esc(src.name)}">`:`<small>${esc(km.label)}</small>`}</div>
        <div style="flex:1;min-width:0">
         <strong>${esc(src.name)}</strong> <span class="gp-badge">${esc(km.label)}</span> <span class="gp-badge">${esc(src.rarity)}</span> ${src.disabled?'<span class="gp-badge" style="background:#fee4e2;color:#b42318">已停用</span>':''}
         <div class="muted" style="font-size:12px">${esc(p.id)} · 排序 ${src.sortOrder||0}${['coins','jiubi','makeup_checkin'].includes(src.kind)?` · 数量 ${src.grantAmount}`:''}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
         ${!src.disabled&&!inPool?`<button type="button" class="primary" data-add-pool="${esc(p.id)}">加入奖池</button>`:(inPool?'<button type="button" disabled>已在奖池</button>':'')}
         <button type="button" data-edit-prod="${esc(p.id)}">编辑</button>
         <button type="button" data-toggle-prod="${esc(p.id)}">${src.disabled?'启用':'停用'}</button>
        </div>
       </div>`;
      }).join(''):'<p class="muted">暂无符合条件的奖品。</p>'}
     </div>
    </section>

    <section class="panel">
     <h3>当前扭蛋奖池（独立发布，绝不影响签到/活动时间/首页）</h3>
     <div class="gp-meter">
      <div><strong>当前合计：${(st.totalBp/100).toFixed(2)}%</strong></div>
      <div>剩余待分配：<strong>${(st.remainBp/100).toFixed(2)}%</strong></div>
      <div style="flex:1;text-align:right" class="${st.canPublish?'gp-ok':'gp-err'}">${st.canPublish?'✓ 校验通过，可发布正式奖池':esc(st.issues[0])}</div>
     </div>
     ${state.poolMsg?`<p role="status" class="${state.poolErr?'gp-err':'gp-ok'}">${esc(state.poolMsg)}</p>`:''}

     <div id="gp-pool-list">
      ${state.poolDraft.length?state.poolDraft.map((item,idx)=>{
       const src=publishedProduct(item.id)||{name:item.id,kind:'souvenir',rarity:'N',assets:{}};
       const km=KIND_META[src.kind]||KIND_META.souvenir;
       const drawn=state.drawnCounts[item.id]||0;
       const pct=(Number(item.weight||0)/100).toFixed(2);
       return `<div class="gp-pool-row" data-pool-idx="${idx}">
        <div class="gp-pool-head">
         <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
          <div class="gp-thumb" style="width:42px;height:42px">${src.assets?.front?`<img src="${esc(src.assets.front)}" alt="${esc(src.name)}">`:`<small>${esc(km.label.slice(0,2))}</small>`}</div>
          <div style="min-width:0">
           <strong style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(src.name)}</strong>
           <small class="muted">${esc(km.label)} · ${esc(src.rarity)} · 已抽 ${drawn}</small>
          </div>
         </div>
         <button type="button" data-pool-remove="${idx}" style="flex-shrink:0">移出</button>
        </div>
        <div class="gp-pool-fields">
         <label style="font-size:12px">概率 (%)
          <input type="number" step="0.01" min="0" max="100" value="${pct}" data-pool-pct="${idx}">
         </label>
         <label style="font-size:12px">库存上限
          <input type="number" step="1" min="0" value="${esc(item.stock)}" placeholder="不限" data-pool-stock="${idx}">
         </label>
         <label style="font-size:12px">展示摆件（独立）
          <select data-pool-toy="${idx}">
           ${TOY_LABELS.map(([k,v])=>`<option value="${k}" ${(item.toy||'')===k?'selected':''}>${v}</option>`).join('')}
          </select>
         </label>
        </div>
       </div>`;
      }).join(''):'<p class="muted">当前奖池为空，请从左侧奖品库点击「加入奖池」或在上方新建奖品。</p>'}
     </div>

     <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
      <button type="button" id="gp-pool-draft" ${state.busy?'disabled':''}>保存奖池草稿</button>
      <button type="button" class="primary" id="gp-pool-publish" ${state.busy||!st.canPublish?'disabled':''}>发布正式奖池（总概率 100%）</button>
      <span class="muted" style="align-self:center;font-size:12px">当前线上已发布：${state.poolPublished.length} 项</span>
     </div>
    </section>
   </div>
  `;

  // Bind form inputs (preserve on every change)
  const bindVal=(sel,key,transform=v=>v)=>{
   const el=root.querySelector(sel);
   if(el)el.oninput=()=>{state.form[key]=transform(el.value);if(key==='name'&&state.form.kind==='title')render();};
  };
  bindVal('#gp-name','name');
  bindVal('#gp-desc','description');
  bindVal('#gp-amount','grantAmount');
  bindVal('#gp-stock','defaultStock');
  bindVal('#gp-sort','sortOrder',v=>Number(v||0));
  const kindSel=root.querySelector('#gp-kind');
  if(kindSel)kindSel.onchange=()=>{state.form.kind=kindSel.value;render();};
  const rarSel=root.querySelector('#gp-rarity');
  if(rarSel)rarSel.onchange=()=>{state.form.rarity=rarSel.value;};

  // Dropzone & file upload
  const dz=root.querySelector('#gp-dropzone');
  const fi=root.querySelector('#gp-file');
  root.querySelector('#gp-pick-file').onclick=()=>fi.click();
  dz.onclick=()=>fi.click();
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('over');};
  dz.ondragleave=()=>dz.classList.remove('over');
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove('over');const file=e.dataTransfer?.files?.[0];if(file)handleFileUpload(file);};
  fi.onchange=()=>{if(fi.files?.[0])handleFileUpload(fi.files[0]);};
  const clearBtn=root.querySelector('#gp-clear-img');
  if(clearBtn)clearBtn.onclick=()=>{state.form.imageUrl='';render();};
  const newBtn=root.querySelector('#gp-new-btn');
  if(newBtn)newBtn.onclick=()=>{resetForm();state.statusMsg='';render();};

  root.querySelector('#gp-save-add').onclick=()=>savePrize(true);
  root.querySelector('#gp-save-only').onclick=()=>savePrize(false);

  // Filters
  const sIn=root.querySelector('#gp-search');
  if(sIn)sIn.oninput=()=>{state.search=sIn.value;render();};
  const fk=root.querySelector('#gp-filter-kind');
  if(fk)fk.onchange=()=>{state.kindFilter=fk.value;render();};
  const fs=root.querySelector('#gp-filter-status');
  if(fs)fs.onchange=()=>{state.statusFilter=fs.value;render();};

  // Library actions
  root.querySelectorAll('[data-add-pool]').forEach(b=>{
   b.onclick=()=>{
    const id=b.dataset.addPool;
    if(state.poolDraft.some(x=>x.id===id))return;
    const rem=Math.max(0,10000-state.poolDraft.reduce((s,x)=>s+(Number(x.weight)||0),0));
    state.poolDraft.push({id,weight:rem>0?rem:0,stock:'',toy:''});
    render();
   };
  });
  root.querySelectorAll('[data-edit-prod]').forEach(b=>{
   b.onclick=()=>{const p=productById(b.dataset.editProd);if(p)loadForEdit(p);};
  });
  root.querySelectorAll('[data-toggle-prod]').forEach(b=>{
   b.onclick=()=>{const p=productById(b.dataset.toggleProd);if(p)toggleDisable(p);};
  });

  // Pool draft live editing
  root.querySelectorAll('[data-pool-pct]').forEach(inp=>{
   inp.onchange=()=>{
    const idx=Number(inp.dataset.poolPct);
    const val=Math.max(0,Math.min(100,Number(inp.value)||0));
    state.poolDraft[idx].weight=Math.round(val*100);
    render();
   };
  });
  root.querySelectorAll('[data-pool-stock]').forEach(inp=>{
   inp.onchange=()=>{
    const idx=Number(inp.dataset.poolStock);
    state.poolDraft[idx].stock=inp.value===''?'':Math.max(0,Math.trunc(Number(inp.value)||0));
    render();
   };
  });
  root.querySelectorAll('[data-pool-toy]').forEach(sel=>{
   sel.onchange=()=>{
    const idx=Number(sel.dataset.poolToy);
    state.poolDraft[idx].toy=sel.value;
   };
  });
  root.querySelectorAll('[data-pool-remove]').forEach(b=>{
   b.onclick=()=>{
    state.poolDraft.splice(Number(b.dataset.poolRemove),1);
    render();
   };
  });

  root.querySelector('#gp-pool-draft').onclick=()=>saveOrPublishPool(false);
  root.querySelector('#gp-pool-publish').onclick=()=>saveOrPublishPool(true);
 }

 try{
  await reload(false);
 }catch(err){
  if(isCurrent())root.innerHTML=`<h2>扭蛋奖品与奖池管理</h2><p class="error">${esc(err.message)}</p>`;
 }
}
