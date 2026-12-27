import {mountSingleImageUploader} from './image-uploader.js';

export async function mountWinterManagement({root,request,confirmAction,isCurrent}){
 const KIND_LABELS={souvenir:'普通纪念品',badge:'徽章',medal:'勋章',avatar_frame:'头像框',title:'头衔',coins:'金币',jiubi:'啾币',makeup_checkin:'补签卡'};
 const FULFILL_LABELS={virtual:'虚拟直发',physical:'实体核销码'};
 const VSTATUS_LABELS={pending:'待核销',shipped:'已发货',completed:'已完成',cancelled:'已取消'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const toBjInput=iso=>iso?new Date(Date.parse(iso)+28800000).toISOString().slice(0,16):'';
 const fromBjInput=v=>v?new Date(v+':00+08:00').toISOString():null;

 root.innerHTML=`
  <style>
   .wsm-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:18px;align-items:start}
   .wsm-card{background:#fff;border:1px solid #d9e4f2;border-radius:14px;padding:16px;box-shadow:0 4px 14px rgba(32,56,99,.05)}
   .wsm-card h3{margin:0 0 10px;font-size:16px;color:#1e3558}
   .wsm-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
   .wsm-shelf{display:grid;gap:10px;max-height:580px;overflow:auto}
   .wsm-item{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid #dce6f4;background:#f8fbff}
   .wsm-thumb{width:54px;height:54px;border-radius:10px;background:#fff;border:1px solid #d5e2f2;display:grid;place-items:center;overflow:hidden;flex-shrink:0}
   .wsm-thumb img{width:100%;height:100%;object-fit:contain}
   .wsm-meta{min-width:0;flex:1;font-size:12.5px;color:#4a6386}
   .wsm-meta strong{display:block;font-size:14px;color:#1c3559;margin-bottom:2px}
   .wsm-badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;margin-right:5px;background:#e6f0fc;color:#2c5286}
   .wsm-badge.phy{background:#f7ead8;color:#8a5218}
   .wsm-badge.off{background:#eee;color:#666}
   .wsm-acts{display:flex;gap:6px;flex-wrap:wrap}
   .wsm-orders{margin-top:18px}
   .wsm-order-row{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid #dce6f4;background:#fff;margin-bottom:8px;font-size:12.5px}
   .wsm-code{display:inline-block;padding:2px 8px;border-radius:6px;background:#eef4ff;border:1px dashed #7b9fd4;font-family:monospace;font-weight:700;color:#1c3d72}
   @media(max-width:960px){.wsm-grid{grid-template-columns:1fr}.wsm-order-row{grid-template-columns:1fr}}
  </style>
  <h2>冬日周边商店与核销管理</h2>
  <p>单页闭环管理：直接拖拽透明 PNG/WebP/JPG 上传、定价限购并<strong>一键发布上架</strong>。装扮类自动防重复购买；实体周边下单后自动生成唯一核销码（不收集敏感收货地址），下方统一管理发货/核销状态。</p>
  <p data-status role="status" style="font-weight:600;color:#234678">正在读取…</p>
  <div data-editor hidden>
   <div class="wsm-grid">
    <form data-shop-form class="wsm-card integration-form">
     <h3 data-form-title>新建并上架商店周边</h3>
     <div>
      <div style="font-size:13px;font-weight:600;margin-bottom:4px">1. 上传透明素材（PNG / WebP / JPG，自动转高质量透明 WebP）</div>
      <div data-winter-uploader></div>
     </div>
     <label>或从纪念品素材库快选
      <select data-souvenir-picker><option value="">— 选择已上传透明素材 —</option></select>
     </label>
     <div class="wsm-row2">
      <label>周边名称<input name="name" required maxlength="100" placeholder="例如：初雪晶霜头像框 / 冬日限定吧唧"></label>
      <label>商品编号（留空自动生成）<input name="id" pattern="[a-zA-Z0-9_-]{2,64}" placeholder="留空自动生成"></label>
     </div>
     <div class="wsm-row2">
      <label>商品类型
       <select name="kind">
        <option value="avatar_frame">头像框（自动进衣架，防重复买）</option>
        <option value="medal">勋章（自动进衣架，防重复买）</option>
        <option value="title">头衔（自动进衣架，防重复买）</option>
        <option value="makeup_checkin">七日签到补签卡</option>
        <option value="souvenir">普通纪念品 / 电子谷子</option>
        <option value="badge">徽章</option>
       </select>
      </label>
      <label>履约方式
       <select name="fulfillment">
        <option value="virtual">虚拟直发（立即入背包/衣架）</option>
        <option value="physical">线下实体周边（生成唯一核销凭证码）</option>
       </select>
      </label>
     </div>
     <div class="wsm-row2">
      <label>稀有度<select name="rarity"><option>N</option><option>R</option><option selected>SR</option><option>SSR</option><option>UR</option></select></label>
      <label>所属系列<input name="series" required maxlength="80" value="2026 冬日庆典"></label>
     </div>
     <label>商品说明<textarea name="description" maxlength="2000" rows="2" placeholder="展示在商店详情页；实体周边可写明核销领取方式"></textarea></label>
     <div class="wsm-row2">
      <label>售价（金币）<input name="price" type="number" required min="0.1" step="0.1" value="30"></label>
      <label>总库存（件）<input name="stock" type="number" required min="0" step="1" value="50"></label>
     </div>
     <div class="wsm-row2">
      <label>每人限购（件）<input name="perUserLimit" type="number" required min="1" step="1" value="1"></label>
      <label>单份发放数量（补签卡有效）<input name="grantAmount" type="number" min="1" step="1" value="1"></label>
     </div>
     <div class="wsm-row2">
      <label>开售时间（北京时间，留空立即）<input name="startsAt" type="datetime-local"></label>
      <label>停售时间（北京时间，留空常驻）<input name="endsAt" type="datetime-local"></label>
     </div>
     <div class="wsm-row2">
      <label>主图 URL（上传自动填入）<input name="front" placeholder="上传图片或快选后自动填入"></label>
      <label>背面图 URL（双面卡可选）<input name="back" placeholder="可选"></label>
     </div>
     <label style="display:flex;align-items:center;gap:8px"><input name="enabled" type="checkbox" checked style="width:auto">允许在商店销售（取消勾选可暂存不上架）</label>
     <div class="wsm-acts" style="margin-top:10px">
      <button type="submit" data-mode="publish" style="background:#2b6cb0;color:#fff;border-color:#2b6cb0">一键保存并发布上架</button>
      <button type="submit" data-mode="draft">仅保存草稿</button>
      <button type="button" data-reset-form>清空表单</button>
     </div>
    </form>

    <section class="wsm-card">
     <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">当前商店货架与周边库</h3>
      <button type="button" data-reload>刷新</button>
     </div>
     <div class="wsm-shelf" data-shelf></div>
    </section>
   </div>

   <section class="wsm-card wsm-orders">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
     <h3 style="margin:0">订单与实体周边核销管理</h3>
     <div class="wsm-acts">
      <select data-order-filter>
       <option value="all">全部订单</option>
       <option value="physical">仅实体核销订单</option>
       <option value="pending">仅待核销</option>
       <option value="shipped">仅已发货</option>
       <option value="completed">仅已完成</option>
      </select>
      <button type="button" data-reload-orders>刷新订单</button>
     </div>
    </div>
    <div data-orders-list>正在读取订单…</div>
   </section>
  </div>
 `;

 const status=root.querySelector('[data-status]');
 const form=root.querySelector('[data-shop-form]');
 const picker=root.querySelector('[data-souvenir-picker]');
 const shelfEl=root.querySelector('[data-shelf]');
 const ordersEl=root.querySelector('[data-orders-list]');
 const orderFilter=root.querySelector('[data-order-filter]');
 let state={products:[],offers:[]},orders=[],busy=false,submitMode='publish';
 const current=()=>isCurrent();

 form.querySelectorAll('button[data-mode]').forEach(b=>{b.onclick=()=>{submitMode=b.dataset.mode}});
 picker.onchange=()=>{if(picker.value)form.elements.front.value=picker.value};
 form.elements.kind.onchange=()=>{
  if(['avatar_frame','medal','title'].includes(form.elements.kind.value)){
   form.elements.perUserLimit.value='1';
  }
 };

 const uploader=mountSingleImageUploader(root.querySelector('[data-winter-uploader]'),{
  promptTitle:'拖拽或选择 PNG / WebP / JPG 主图素材',
  promptSub:'自动转为高质量透明 WebP 并上传关联，无需手填 URL',
  async onConverted(res,{setStatus,setRemoteUrl}){
   const itemName=(form.elements.name.value.trim()||res.baseName||'shop-item').slice(0,40)+'-'+Date.now().toString(36);
   setStatus('正在上传透明素材并关联…',false);
   const saved=await request('souvenir-assets/save',{itemName,description:'冬日商店周边素材',license:'不吱岛官方素材',base64:res.base64,expectedRevision:0,confirmed:true});
   const found=(saved.items||[]).find(x=>x.itemName===itemName);
   if(!found?.imageUrl)throw new Error('服务器未返回素材地址');
   form.elements.front.value=found.imageUrl;
   setRemoteUrl(found.imageUrl);
   setStatus('已自动上传并关联主图！',false);
   await loadSouvenirs();
  },
  onError(e){status.textContent='素材上传失败：'+e.message}
 });
 const observer=new MutationObserver(()=>{if(!root.isConnected){uploader.destroy();observer.disconnect()}});
 observer.observe(document.body,{childList:true,subtree:true});

 async function loadSouvenirs(){
  try{
   const res=await request('souvenir-assets');
   if(!current())return;
   picker.replaceChildren(new Option('— 选择已上传透明素材 —',''));
   for(const item of (res.items||[])){
    const url=item.imageUrl||item.url||('/assets/souvenirs/'+item.imageHash+'.webp');
    picker.append(new Option(item.itemName+' · '+url.slice(-18),url));
   }
  }catch{}
 }

 function fillForm(prod,offer){
  const f=form.elements;
  const p=prod.draft;
  root.querySelector('[data-form-title]').textContent='编辑商店周边：'+p.name;
  f.id.value=prod.id;
  f.name.value=p.name||'';
  f.kind.value=p.kind||'souvenir';
  f.fulfillment.value=p.fulfillment||'virtual';
  f.rarity.value=p.rarity||'SR';
  f.series.value=p.series||'2026 冬日庆典';
  f.description.value=p.description||'';
  f.grantAmount.value=p.grantAmount||1;
  f.front.value=p.assets?.front||'';
  f.back.value=p.assets?.back||'';
  if(offer){
   f.price.value=(offer.draft.priceTenths||300)/10;
   f.stock.value=offer.draft.stock??50;
   f.perUserLimit.value=offer.draft.perUserLimit??1;
   f.startsAt.value=toBjInput(offer.draft.startsAt);
   f.endsAt.value=toBjInput(offer.draft.endsAt);
   f.enabled.checked=Boolean(offer.draft.enabled);
  }else{
   f.price.value='30';f.stock.value='50';f.perUserLimit.value='1';f.startsAt.value='';f.endsAt.value='';f.enabled.checked=true;
  }
  form.scrollIntoView({behavior:'smooth',block:'nearest'});
 }

 function resetForm(){
  form.reset();
  form.elements.series.value='2026 冬日庆典';
  form.elements.rarity.value='SR';
  form.elements.price.value='30';
  form.elements.stock.value='50';
  form.elements.perUserLimit.value='1';
  form.elements.grantAmount.value='1';
  form.elements.enabled.checked=true;
  root.querySelector('[data-form-title]').textContent='新建并上架商店周边';
 }
 root.querySelector('[data-reset-form]').onclick=resetForm;

 function renderShelf(){
  shelfEl.replaceChildren();
  const offerByProd=new Map();
  for(const o of state.offers)offerByProd.set(o.draft.productId,o);
  const shopProds=state.products.filter(p=>p.draft.channels?.includes('shop')||offerByProd.has(p.id));
  if(!shopProds.length){
   shelfEl.innerHTML='<p style="color:#667a96">商店货架暂无商品，请在左侧上传素材并点击「一键保存并发布上架」。</p>';
   return;
  }
  for(const prod of shopProds){
   const offer=offerByProd.get(prod.id)||null;
   const p=prod.published||prod.draft;
   const liveOffer=offer?.published||null;
   const isOn=Boolean(liveOffer&&liveOffer.enabled&&!p.disabled);
   const rem=liveOffer?Math.max(0,liveOffer.stock-offer.sold):'—';
   const div=document.createElement('div');
   div.className='wsm-item';
   div.innerHTML=`
    <div class="wsm-thumb">${p.assets?.front?`<img src="${esc(p.assets.front)}" alt="">`:'<span>🎁</span>'}</div>
    <div class="wsm-meta">
     <strong>${esc(p.name)}</strong>
     <div>
      <span class="wsm-badge">${esc(KIND_LABELS[p.kind]||p.kind)}</span>
      <span class="wsm-badge ${p.fulfillment==='physical'?'phy':''}">${esc(FULFILL_LABELS[p.fulfillment||'virtual'])}</span>
      <span class="wsm-badge ${isOn?'':'off'}">${isOn?'在售中':'未上架/已停售'}</span>
     </div>
     <div style="margin-top:3px">售价 ${liveOffer?(liveOffer.priceTenths/10)+' 金币':'未定'} · 已售 ${offer?.sold||0} · 余量 ${rem} · 限购 ${liveOffer?.perUserLimit||'—'}</div>
    </div>
    <div class="wsm-acts">
     <button type="button" data-edit>编辑</button>
     ${offer?`<button type="button" data-toggle>${isOn?'下架':'上架'}</button>`:''}
    </div>
   `;
   div.querySelector('[data-edit]').onclick=()=>fillForm(prod,offer);
   const tBtn=div.querySelector('[data-toggle]');
   if(tBtn){
    tBtn.onclick=async()=>{
     if(busy||!await confirmAction((isOn?'下架':'重新上架')+'「'+p.name+'」？'))return;
     busy=true;
     try{
      const nextEn=!isOn;
      const d1=await request('winter/offers/draft',{...offer.draft,enabled:nextEn,expectedRevision:offer.revision,confirmed:true});
      const updated=(d1.offers||[]).find(x=>x.id===offer.id);
      await request('winter/offers/publish',{id:offer.id,expectedRevision:updated.revision,confirmed:true});
      status.textContent=(nextEn?'已上架：':'已下架：')+p.name;
      await load();
     }catch(e){status.textContent='切换失败：'+e.message}
     finally{busy=false}
    };
   }
   shelfEl.append(div);
  }
 }

 function renderOrders(){
  ordersEl.replaceChildren();
  if(!orders.length){
   ordersEl.innerHTML='<p style="color:#667a96">当前筛选下暂无商店订单。</p>';
   return;
  }
  for(const o of orders){
   const row=document.createElement('div');
   row.className='wsm-order-row';
   const isPhy=o.fulfillment==='physical'||Boolean(o.voucher);
   const v=o.voucher||{};
   row.innerHTML=`
    <div>
     <strong>${esc(o.productName)} × ${o.quantity}</strong>（${(o.totalTenths||0)/10} 金币）
     <div style="color:#586e8e;margin-top:2px">岛民：${esc(o.nickname)}（${esc(o.userId)}） · ${esc((o.createdAt||'').slice(0,16).replace('T',' '))}</div>
     ${isPhy?`<div style="margin-top:4px">核销码：<span class="wsm-code">${esc(v.code||'—')}</span> · 当前：<strong>${esc(VSTATUS_LABELS[v.status||'pending']||v.status)}</strong></div>`:'<div style="color:#527a66;margin-top:2px">✓ 虚拟直发已自动入背包/衣架</div>'}
    </div>
    ${isPhy?`
     <div style="display:flex;flex-direction:column;gap:5px">
      <select data-v-status>
       <option value="pending" ${v.status==='pending'?'selected':''}>待核销</option>
       <option value="shipped" ${v.status==='shipped'?'selected':''}>已发货</option>
       <option value="completed" ${v.status==='completed'?'selected':''}>已完成核销</option>
       <option value="cancelled" ${v.status==='cancelled'?'selected':''}>已取消</option>
      </select>
      <input data-v-note maxlength="300" value="${esc(v.note||'')}" placeholder="填写快递单号或线下核销备注">
     </div>
     <button type="button" data-v-save>保存核销状态</button>
    `:'<div></div><div></div>'}
   `;
   const saveBtn=row.querySelector('[data-v-save]');
   if(saveBtn){
    saveBtn.onclick=async()=>{
     if(busy)return;
     const nextSt=row.querySelector('[data-v-status]').value;
     const nextNote=row.querySelector('[data-v-note]').value.trim();
     busy=true;saveBtn.disabled=true;
     try{
      await request('winter/orders/fulfill',{userId:o.userId,requestId:o.requestId,status:nextSt,note:nextNote});
      status.textContent='核销码 '+(v.code||o.requestId)+' 已更新为「'+(VSTATUS_LABELS[nextSt]||nextSt)+'」';
      await loadOrders();
     }catch(e){status.textContent='核销更新失败：'+e.message;saveBtn.disabled=false}
     finally{busy=false}
    };
   }
   ordersEl.append(row);
  }
 }

 async function load(){
  state=await request('winter/catalog');
  if(!current())return;
  renderShelf();
  status.textContent='已读取商店商品与货架（'+state.products.length+' 款周边 / '+state.offers.length+' 条上架记录）';
 }

 async function loadOrders(){
  const f=orderFilter.value;
  const qs=f==='physical'?'?fulfillment=physical':f==='all'?'':'?fulfillment=physical&status='+encodeURIComponent(f);
  const res=await request('winter/orders'+qs);
  if(!current())return;
  orders=res.items||[];
  renderOrders();
 }

 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const f=form.elements;
  const prodId=(f.id.value.trim()||('shop-'+Date.now().toString(36))).replace(/[^a-zA-Z0-9_-]/g,'-');
  const offerId='offer-'+prodId;
  const priceTenths=Math.round(Number(f.price.value)*10);
  if(!Number.isSafeInteger(priceTenths)||priceTenths<1){status.textContent='请输入有效金币价格（最多一位小数）';return}
  const assets={};
  if(f.front.value.trim())assets.front=f.front.value.trim();
  if(f.back.value.trim())assets.back=f.back.value.trim();
  const isPublish=submitMode==='publish';
  if(!await confirmAction(isPublish?'保存并立即发布上架「'+f.name.value.trim()+'」？':'仅保存「'+f.name.value.trim()+'」为草稿？'))return;
  busy=true;
  try{
   const oldProd=state.products.find(p=>p.id===prodId);
   const channels=oldProd?.draft?.channels?Array.from(new Set([...oldProd.draft.channels,'shop'])):['shop'];
   const prodPayload={
    id:prodId,name:f.name.value.trim(),description:f.description.value.trim(),
    series:f.series.value.trim()||'2026 冬日庆典',rarity:f.rarity.value,
    kind:f.kind.value,fulfillment:f.fulfillment.value,grantAmount:Number(f.grantAmount.value||1),
    channels,assets,expectedRevision:oldProd?.revision||0,confirmed:true
   };
   const afterProdDraft=await request('winter/products/draft',prodPayload);
   let prodRev=(afterProdDraft.products||[]).find(p=>p.id===prodId)?.revision||1;
   if(isPublish){
    await request('winter/products/publish',{id:prodId,expectedRevision:prodRev,confirmed:true});
   }
   const latest=await request('winter/catalog');
   const oldOffer=(latest.offers||[]).find(o=>o.id===offerId)||(latest.offers||[]).find(o=>o.draft.productId===prodId);
   const finalOfferId=oldOffer?oldOffer.id:offerId;
   const offerPayload={
    id:finalOfferId,productId:prodId,priceTenths,
    stock:Number(f.stock.value),perUserLimit:Number(f.perUserLimit.value),
    enabled:f.enabled.checked,startsAt:fromBjInput(f.startsAt.value),endsAt:fromBjInput(f.endsAt.value),
    expectedRevision:oldOffer?.revision||0,confirmed:true
   };
   const afterOfferDraft=await request('winter/offers/draft',offerPayload);
   const offerRev=(afterOfferDraft.offers||[]).find(o=>o.id===finalOfferId)?.revision||1;
   if(isPublish){
    await request('winter/offers/publish',{id:finalOfferId,expectedRevision:offerRev,confirmed:true});
    status.textContent='✓ 已保存并发布上架：「'+f.name.value.trim()+'」（售价 '+(priceTenths/10)+' 金币）';
   }else{
    status.textContent='✓ 已保存草稿：「'+f.name.value.trim()+'」（未公开）';
   }
   f.id.value=prodId;
   await load();
  }catch(err){
   status.textContent='操作未完成（表单输入已保留）：'+err.message;
  }finally{busy=false}
 };

 root.querySelector('[data-reload]').onclick=()=>load().catch(e=>{status.textContent=e.message});
 root.querySelector('[data-reload-orders]').onclick=()=>loadOrders().catch(e=>{status.textContent=e.message});
 orderFilter.onchange=()=>loadOrders().catch(e=>{status.textContent=e.message});

 try{
  const flags=await request('winter/status');if(!current())return;
  if(!flags.enabled){status.textContent='冬日商店模块未启用。';return}
  root.querySelector('[data-editor]').hidden=false;
  await Promise.all([load(),loadSouvenirs(),loadOrders()]);
 }catch(e){if(current())status.textContent=e.message}
}
