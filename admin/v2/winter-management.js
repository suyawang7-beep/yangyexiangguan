import {mountSingleImageUploader} from './image-uploader.js';

export async function mountWinterManagement({root,request,confirmAction,isCurrent}){
 const KIND_LABELS={souvenir:'普通周边 / 纪念品',badge:'徽章',medal:'勋章',avatar_frame:'头像框',title:'头衔',makeup_checkin:'七日补签卡'};
 const FULFILL_LABELS={virtual:'虚拟发放',physical:'实物周边（核销码）'};
 const VSTATUS_LABELS={pending:'待核销',shipped:'已发货',completed:'已完成',cancelled:'已取消'};
 const EDITION_LABELS={regular:'常驻',limited:'限定'};
 const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const toBjInput=iso=>iso?new Date(Date.parse(iso)+28800000).toISOString().slice(0,16):'';
 const fromBjInput=v=>v?new Date(v+':00+08:00').toISOString():null;

 root.innerHTML=`
  <style>
   .ocm-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:18px;align-items:start}
   .ocm-card{background:#fff;border:1px solid #d9e4f2;border-radius:14px;padding:16px;box-shadow:0 4px 14px rgba(32,56,99,.05);min-width:0}
   .ocm-card h3{margin:0 0 10px;font-size:16px;color:#1e3558}
   .ocm-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
   .ocm-row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
   .ocm-shelf{display:grid;gap:10px;max-height:760px;overflow:auto}
   .ocm-item{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid #dce6f4;background:#f8fbff}
   .ocm-thumb{width:58px;height:58px;border-radius:10px;background:#fff;border:1px solid #d5e2f2;display:grid;place-items:center;overflow:hidden;flex-shrink:0}
   .ocm-thumb img{width:100%;height:100%;object-fit:contain}
   .ocm-meta{min-width:0;flex:1;font-size:12.5px;color:#4a6386}
   .ocm-meta strong{display:block;font-size:14px;color:#1c3559;margin-bottom:2px;overflow-wrap:anywhere}
   .ocm-badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;margin:0 5px 2px 0;background:#e6f0fc;color:#2c5286}
   .ocm-badge.phy{background:#f7ead8;color:#8a5218}
   .ocm-badge.off{background:#eee;color:#666}
   .ocm-badge.limited{background:#f3e7ff;color:#6a3f94}
   .ocm-acts{display:flex;gap:6px;flex-wrap:wrap}
   .ocm-oc-list{display:flex;flex-wrap:wrap;gap:6px;max-height:132px;overflow:auto;padding:8px;border:1px solid #d9e4f2;border-radius:10px;background:#f8fbff}
   .ocm-oc-list label{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;border:1px solid #d5e2f2;background:#fff;font-size:12px;margin:0!important;cursor:pointer}
   .ocm-oc-list input{width:14px;height:14px;margin:0}
   .ocm-hint{font-size:12px;color:#667a96;line-height:1.55}
   .ocm-preview{border:1px solid #e3eaf6;border-radius:18px;background:linear-gradient(155deg,#fffefb,#f1f7ff 58%,#f8f3fd);padding:14px;text-align:center}
   .ocm-preview img{max-width:100%;max-height:170px;object-fit:contain;filter:none}
   .ocm-preview .art{height:176px;display:grid;place-items:center;border-radius:12px;background:rgba(255,255,255,.55);margin-bottom:8px}
   .ocm-preview .name{font-size:16px;font-weight:700;color:#22395f;overflow-wrap:anywhere}
   .ocm-preview .sub{font-size:12.5px;color:#5d7196;margin-top:4px;line-height:1.6;overflow-wrap:anywhere}
   .ocm-preview .price{font-size:20px;font-weight:800;color:#33558d;margin-top:6px}
   .ocm-split{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
   .ocm-orders{margin-top:18px}
   .ocm-order-row{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid #dce6f4;background:#fff;margin-bottom:8px;font-size:12.5px}
   .ocm-code{display:inline-block;padding:2px 8px;border-radius:6px;background:#eef4ff;border:1px dashed #7b9fd4;font-family:monospace;font-weight:700;color:#1c3d72}
   .ocm-cats details{margin-bottom:14px}
   .ocm-cats summary{cursor:pointer;font-weight:700;color:#1e3558}
   .ocm-cat-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px 10px;border:1px solid #dce6f4;border-radius:10px;margin-top:6px;background:#f8fbff;font-size:12.5px}
   .ocm-audit-row{padding:9px 11px;border:1px solid #f0d9b6;background:#fffaf0;border-radius:10px;margin-bottom:7px;font-size:12.5px;color:#704c19}
   @media(max-width:960px){.ocm-grid{grid-template-columns:1fr}.ocm-row2,.ocm-row3{grid-template-columns:1fr}.ocm-order-row{grid-template-columns:1fr}}
  </style>
  <h2>岛民 OC 周边商店 · 商品目录与订单</h2>
  <p>商店拥有独立目录、金币售价、库存、限购、上下架与展示文案，不再跟随扭蛋奖品的发布或停用状态。添加扭蛋奖品不会自动上架商店；只有在此处创建并发布商店商品后，商品才会出现在前排。商品可关联岛民回廊中的真实 OC，可关联多个，也可留空。</p>
  <p data-status role="status" style="font-weight:600;color:#234678">正在读取…</p>
  <div data-editor hidden>
   <details class="ocm-card ocm-cats">
    <summary>周边类型配置（徽章 / 透扇 / 小卡 / 钥匙扣 / 明信片 / 壁纸 …）</summary>
    <form data-category-form style="margin-top:10px">
     <div class="ocm-row3">
      <label>分类编号<input name="id" required pattern="[a-zA-Z0-9_-]{2,64}" placeholder="例如 badge"></label>
      <label>分类名称<input name="name" required maxlength="40" placeholder="例如 徽章"></label>
      <label>排序值<input name="sortOrder" type="number" step="1" value="50"></label>
     </div>
     <div class="ocm-split" style="margin-top:8px">
      <label style="display:flex;align-items:center;gap:6px"><input name="enabled" type="checkbox" checked style="width:auto">启用</label>
      <button type="submit" data-cat-save>保存分类</button>
      <button type="button" data-cat-new>新建分类</button>
     </div>
     <p data-cat-status role="status" class="ocm-hint"></p>
    </form>
    <div data-category-list></div>
   </details>

   <div class="ocm-grid">
    <form data-shop-form class="ocm-card integration-form">
     <h3 data-form-title>新建商店商品</h3>
     <div>
      <div style="font-size:13px;font-weight:600;margin-bottom:4px">1. 上传展示图（PNG / WebP / JPG，自动转高质量 WebP）</div>
      <div data-winter-uploader></div>
     </div>
     <label>或从纪念品素材库快选
      <select data-souvenir-picker><option value="">— 选择已上传透明素材 —</option></select>
     </label>
     <div class="ocm-row2">
      <label>商品名称<input name="name" required maxlength="100" placeholder="例如：菜菜雪日透扇 / 吱吱初雪徽章"></label>
      <label>商品编号（留空自动生成）<input name="id" pattern="[a-zA-Z0-9_-]{2,64}" placeholder="留空自动生成"></label>
     </div>
     <div class="ocm-row2">
      <label>周边类型<select name="categoryId" required></select></label>
      <label>限定 / 常驻
       <select name="edition"><option value="regular">常驻</option><option value="limited">限定</option></select>
      </label>
     </div>
     <label>限定说明（可选，例如「2026 冬日限定」）<input name="editionLabel" maxlength="30"></label>
     <div class="ocm-row2">
      <label>商品类型
       <select name="kind">
        <option value="souvenir">普通周边 / 纪念品</option>
        <option value="badge">徽章</option>
        <option value="medal">勋章（虚拟收藏）</option>
        <option value="avatar_frame">头像框（虚拟装扮）</option>
        <option value="title">头衔（虚拟装扮）</option>
        <option value="makeup_checkin">七日签到补签卡（虚拟道具）</option>
       </select>
      </label>
      <label>实物 / 虚拟
       <select name="fulfillment">
        <option value="virtual">虚拟发放（进入收藏 / 权益）</option>
        <option value="physical">实物周边（生成核销码）</option>
       </select>
      </label>
     </div>
     <div class="ocm-row2">
      <label>稀有度（收藏展示用）<select name="rarity"><option>N</option><option>R</option><option>SR</option><option selected>SR</option><option>SSR</option><option>UR</option></select></label>
      <label>所属系列<input name="series" maxlength="80" value="岛民 OC 周边"></label>
     </div>
     <div>
      <div style="font-size:13px;font-weight:600;margin-bottom:4px">2. 关联岛民 OC（可多选，真实 OC 来自岛民回廊；可留空）</div>
      <div data-oc-list class="ocm-oc-list"></div>
     </div>
     <label>商品简介<textarea name="description" maxlength="2000" rows="2" placeholder="展示在商店详情页；可介绍画面、材质、OC 与系列"></textarea></label>
     <label>兑换须知<textarea name="notes" maxlength="2000" rows="2" placeholder="例如：虚拟物品购买后自动进入收藏/权益；实物周边购买后生成核销码，联系岛主发货"></textarea></label>
     <div class="ocm-row3">
      <label>售价（金币）<input name="price" type="number" required min="0.1" step="0.1" value="30"></label>
      <label>总库存（件）<input name="stock" type="number" required min="0" step="1" value="50"></label>
      <label>每人限购（件）<input name="perUserLimit" type="number" required min="1" step="1" value="1"></label>
     </div>
     <div class="ocm-row2">
      <label>单份发放数量（补签卡有效）<input name="grantAmount" type="number" min="1" step="1" value="1"></label>
      <label>排序值（越小越靠前）<input name="sortOrder" type="number" step="1" value="50"></label>
     </div>
     <div class="ocm-row2">
      <label>上架时间（北京时间，留空立即）<input name="startsAt" type="datetime-local"></label>
      <label>下架时间（北京时间，留空常驻）<input name="endsAt" type="datetime-local"></label>
     </div>
     <div class="ocm-row2">
      <label>展示图 URL（上传自动填入）<input name="front" placeholder="上传图片或快选后自动填入"></label>
      <label>背面图 URL（可选）<input name="back" placeholder="可选"></label>
     </div>
     <label style="display:flex;align-items:center;gap:8px"><input name="enabled" type="checkbox" checked style="width:auto">允许在商店销售（取消勾选可暂存不上架）</label>
     <div class="ocm-acts" style="margin-top:10px">
      <button type="submit" data-mode="publish" style="background:#2b6cb0;color:#fff;border-color:#2b6cb0">保存并发布上架</button>
      <button type="submit" data-mode="draft">仅保存草稿</button>
      <button type="button" data-reset-form>清空表单</button>
     </div>
     <p class="ocm-hint" style="margin-top:8px">保存草稿不会出现在前台；确认「保存并发布上架」后才进入商店目录。本页只写入商店目录，不会修改扭蛋奖池或福祸相依场次。</p>
    </form>

    <div>
     <section class="ocm-card">
      <h3>实时预览 · 前台卡片</h3>
      <div class="ocm-preview" data-preview></div>
      <p class="ocm-hint" style="margin-top:10px">前台商品图保持插画原色，不做全页滤镜。展示图、名称、OC、限定标记、价格与履约方式会实时更新。</p>
     </section>
     <section class="ocm-card" style="margin-top:14px">
      <div class="ocm-split" style="justify-content:space-between;margin-bottom:8px">
       <h3 style="margin:0">商店货架（独立目录）</h3>
       <button type="button" data-reload>刷新</button>
      </div>
      <div class="ocm-row2" style="margin-bottom:8px">
       <input data-shelf-search type="search" placeholder="搜索商品名称 / OC / 系列">
       <select data-shelf-filter><option value="all">全部状态</option><option value="on">在售</option><option value="off">草稿/未上架</option></select>
      </div>
      <div class="ocm-shelf" data-shelf></div>
     </section>
    </div>
   </div>

   <section class="ocm-card" style="margin-top:14px">
    <h3>目录体检 · 旧商品待分类清单（只读）</h3>
    <p class="ocm-hint">只读审计各目录关系：主档渠道、常规扭蛋奖池、商店上架记录与分类。系统不会自动重新分配旧商品；请人工核对后再编辑。</p>
    <div data-audit>正在读取…</div>
   </section>

   <section class="ocm-card ocm-orders">
    <div class="ocm-split" style="justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px">
     <h3 style="margin:0">订单与实物履约管理</h3>
     <div class="ocm-acts">
      <select data-order-filter>
       <option value="all">全部订单</option>
       <option value="physical">仅实物核销订单</option>
       <option value="pending">仅待核销</option>
       <option value="shipped">仅已发货</option>
       <option value="completed">仅已完成</option>
       <option value="cancelled">仅已取消</option>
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
 const ocListEl=root.querySelector('[data-oc-list]');
 const previewEl=root.querySelector('[data-preview]');
 const auditEl=root.querySelector('[data-audit]');
 const categoryForm=root.querySelector('[data-category-form]');
 const categoryListEl=root.querySelector('[data-category-list]');
 const catStatus=root.querySelector('[data-cat-status]');
 const categorySelect=form.elements.categoryId;
 const shelfSearch=root.querySelector('[data-shelf-search]');
 const shelfFilter=root.querySelector('[data-shelf-filter]');
 let state={products:[],offers:[],categories:[]},ocs=[],orders=[],audit=null;
 let busy=false,submitMode='publish',editingOfferId=null,editingProductId=null,editingAssets={};
 let editingCategoryId=null;
 const current=()=>isCurrent();

 form.querySelectorAll('button[data-mode]').forEach(b=>{b.onclick=()=>{submitMode=b.dataset.mode}});
 picker.onchange=()=>{if(picker.value){form.elements.front.value=picker.value;uploader.setRemoteUrl(picker.value);updatePreview()}};
 form.elements.kind.onchange=()=>{
  const kind=form.elements.kind.value;
  if(['avatar_frame','medal','title'].includes(kind))form.elements.fulfillment.value='virtual';
  if(kind!=='makeup_checkin')form.elements.grantAmount.value='1';
  updatePreview();
 };
 form.elements.front.addEventListener('input',()=>{uploader.setRemoteUrl(form.elements.front.value.trim());updatePreview()});
 form.addEventListener('input',updatePreview);

 const uploader=mountSingleImageUploader(root.querySelector('[data-winter-uploader]'),{
  promptTitle:'拖拽或选择 PNG / WebP / JPG 展示图',
  promptSub:'自动转为高质量透明 WebP 并上传关联，无需手填 URL',
  async onConverted(res,{setStatus,setRemoteUrl}){
   const itemName=(form.elements.name.value.trim()||res.baseName||'oc-shop-item').slice(0,40)+'-'+Date.now().toString(36);
   setStatus('正在上传透明素材并关联…',false);
   const saved=await request('souvenir-assets/save',{itemName,description:'岛民 OC 周边商店素材',license:'不吱岛官方素材',base64:res.base64,expectedRevision:0,confirmed:true});
   const found=(saved.items||[]).find(x=>x.itemName===itemName);
   if(!found?.imageUrl)throw new Error('服务器未返回素材地址');
   form.elements.front.value=found.imageUrl;
   editingAssets={...editingAssets,front:found.imageUrl};
   setRemoteUrl(found.imageUrl);
   setStatus('已自动上传并关联展示图！',false);
   updatePreview();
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

 function categoryName(id){return state.categories.find(c=>c.id===id)?.name||(id?'待分类':'待分类')}
 function ocName(id){return ocs.find(o=>o.id===id)?.name||id}
 function getLegacyItem(offer){
  if(offer?.draft?.item)return offer.draft.item;
  if(offer?.published?.item)return offer.published.item;
  const prod=state.products.find(p=>p.id===(offer?.draft?.productId||offer?.productId));
  const p=prod?.published||prod?.draft;
  if(!p)return {name:'',description:'',categoryId:null,ocIds:[],kind:'souvenir',fulfillment:'virtual',grantAmount:1,rarity:'N',series:'',edition:'regular',editionLabel:'',notes:'',sortOrder:0,assets:{}};
  return {name:p.name||'',description:p.description||'',categoryId:null,ocIds:[],kind:p.kind||'souvenir',fulfillment:p.fulfillment||'virtual',grantAmount:p.grantAmount||1,rarity:p.rarity||'N',series:p.series||'',edition:'regular',editionLabel:'',notes:'',sortOrder:p.sortOrder||0,assets:p.assets||{}};
 }

 function renderCategories(){
  const current=categorySelect.value;
  categorySelect.replaceChildren();
  for(const c of state.categories){
   const opt=new Option(c.name+(c.enabled?'':'（已停用）'),c.id);
   categorySelect.append(opt);
  }
  if([...categorySelect.options].some(o=>o.value===current))categorySelect.value=current;
  categoryListEl.replaceChildren();
  if(!state.categories.length){categoryListEl.textContent='暂无分类';return}
  for(const c of state.categories){
   const row=document.createElement('div');row.className='ocm-cat-row';
   row.innerHTML=`<span class="ocm-badge">${esc(c.id)}</span><strong>${esc(c.name)}</strong><span>排序 ${c.sortOrder}</span><span class="ocm-badge ${c.enabled?'':'off'}">${c.enabled?'启用':'停用'}</span>`;
   const edit=document.createElement('button');edit.type='button';edit.textContent='编辑';
   edit.onclick=()=>{editingCategoryId=c.id;categoryForm.elements.id.value=c.id;categoryForm.elements.id.readOnly=true;categoryForm.elements.name.value=c.name;categoryForm.elements.sortOrder.value=c.sortOrder;categoryForm.elements.enabled.checked=c.enabled};
   row.append(edit);categoryListEl.append(row);
  }
 }
 function resetCategoryForm(){
  editingCategoryId=null;categoryForm.reset();categoryForm.elements.id.readOnly=false;categoryForm.elements.sortOrder.value='50';categoryForm.elements.enabled.checked=true;
 }
 root.querySelector('[data-cat-new]').onclick=()=>{resetCategoryForm();catStatus.textContent=''};
 categoryForm.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const old=editingCategoryId?state.categories.find(c=>c.id===editingCategoryId):null;
  const body={id:categoryForm.elements.id.value.trim(),name:categoryForm.elements.name.value.trim(),sortOrder:Number(categoryForm.elements.sortOrder.value||0),enabled:categoryForm.elements.enabled.checked,expectedRevision:old?.revision||0,confirmed:true};
  if(!await confirmAction((old?'确认修改':'确认新建')+'周边类型「'+body.name+'」？'))return;
  busy=true;catStatus.textContent='正在保存分类…';
  try{
   const res=await request('winter/shop/categories/save',body);
   if(!current())return;
   state.categories=res.categories||state.categories;
   renderCategories();resetCategoryForm();
   catStatus.textContent='✓ 已保存周边类型，前台筛选会立即使用最新分类。';
   status.textContent='已读取 '+state.categories.length+' 个周边类型。';
  }catch(err){catStatus.textContent='保存失败：'+err.message}
  finally{busy=false}
 };

 function renderOcChoices(selected=[]){
  const set=new Set(selected);
  ocListEl.replaceChildren();
  if(!ocs.length){ocListEl.textContent='暂无可关联 OC';return}
  for(const oc of ocs){
   const label=document.createElement('label');
   const input=document.createElement('input');input.type='checkbox';input.value=oc.id;input.checked=set.has(oc.id);
   input.onchange=updatePreview;
   label.append(input,document.createTextNode(oc.name));
   ocListEl.append(label);
  }
 }

 function fillForm(offer,prod){
  const f=form.elements,item=getLegacyItem(offer);
  editingOfferId=offer?.id||null;editingProductId=offer?.draft?.productId||prod?.id||null;
  editingAssets={...(item.assets||{})};
  root.querySelector('[data-form-title]').textContent=offer?'编辑商店商品：'+(item.name||''):'新建商店商品';
  f.id.value=editingProductId||'';
  f.id.readOnly=!!offer;
  f.name.value=item.name||'';
  f.categoryId.value=item.categoryId||state.categories.find(c=>c.enabled)?.id||'';
  f.edition.value=item.edition||'regular';
  f.editionLabel.value=item.editionLabel||'';
  f.kind.value=['souvenir','badge','medal','avatar_frame','title','makeup_checkin'].includes(item.kind)?item.kind:'souvenir';
  f.fulfillment.value=item.fulfillment||'virtual';
  f.rarity.value=item.rarity||'N';
  f.series.value=item.series||'岛民 OC 周边';
  f.description.value=item.description||'';
  f.notes.value=item.notes||'';
  f.grantAmount.value=item.grantAmount||1;
  f.sortOrder.value=item.sortOrder??50;
  f.front.value=item.assets?.front||'';
  f.back.value=item.assets?.back||'';
  const o=offer?.draft||offer?.published;
  if(o){
   f.price.value=(o.priceTenths||300)/10;
   f.stock.value=o.stock??0;
   f.perUserLimit.value=o.perUserLimit??1;
   f.startsAt.value=toBjInput(o.startsAt);
   f.endsAt.value=toBjInput(o.endsAt);
   f.enabled.checked=Boolean(o.enabled);
  }else{
   f.price.value='30';f.stock.value='50';f.perUserLimit.value='1';f.startsAt.value='';f.endsAt.value='';f.enabled.checked=true;
  }
  renderOcChoices(item.ocIds||[]);
  uploader.setRemoteUrl(f.front.value.trim());
  updatePreview();
  form.scrollIntoView({behavior:'smooth',block:'nearest'});
 }
 function resetForm(){
  editingOfferId=null;editingProductId=null;editingAssets={};
  form.reset();form.elements.id.readOnly=false;
  form.elements.series.value='岛民 OC 周边';form.elements.rarity.value='SR';form.elements.price.value='30';form.elements.stock.value='50';
  form.elements.perUserLimit.value='1';form.elements.grantAmount.value='1';form.elements.sortOrder.value='50';form.elements.enabled.checked=true;
  form.elements.categoryId.value=state.categories.find(c=>c.enabled)?.id||'';
  form.elements.edition.value='regular';form.elements.kind.value='souvenir';form.elements.fulfillment.value='virtual';
  renderOcChoices([]);uploader.clear();
  root.querySelector('[data-form-title]').textContent='新建商店商品';
  updatePreview();
 }
 root.querySelector('[data-reset-form]').onclick=resetForm;

 function updatePreview(){
  const f=form.elements;
  const selectedOcs=Array.from(ocListEl.querySelectorAll('input:checked')).map(x=>x.value);
  const price=Number(f.price.value||0);
  const cat=state.categories.find(c=>c.id===f.categoryId.value)?.name||'待分类';
  const edition=f.edition.value==='limited'?(f.editionLabel.value.trim()||'限定'):'常驻';
  const art=f.front.value.trim();
  previewEl.innerHTML=`
   <div class="art">${art?`<img src="${esc(art)}" alt="前台商品卡片实时预览">`:'<span class="ocm-hint">上传展示图后在此实时预览</span>'}</div>
   <div class="name">${esc(f.name.value.trim()||'未命名 OC 周边')}</div>
   <div class="sub">
    <span class="ocm-badge">${esc(cat)}</span>
    <span class="ocm-badge ${f.edition.value==='limited'?'limited':''}">${esc(edition)}</span>
    <span class="ocm-badge ${f.fulfillment.value==='physical'?'phy':''}">${esc(FULFILL_LABELS[f.fulfillment.value]||'')}</span>
    ${selectedOcs.map(id=>`<span class="ocm-badge">${esc(ocName(id))}</span>`).join('')}
   </div>
   <div class="price">${(Number.isFinite(price)?price:0)} 金币</div>
   <div class="sub">${esc(selectedOcs.length?'关联 OC：'+selectedOcs.map(ocName).join('、'):'未关联 OC（允许留空）')}</div>
   <div class="sub">库存 ${esc(f.stock.value||0)} · 每人限购 ${esc(f.perUserLimit.value||1)}</div>
  `;
 }

 function renderShelf(){
  shelfEl.replaceChildren();
  const q=(shelfSearch.value||'').trim().toLowerCase(),filter=shelfFilter.value;
  const offers=state.offers.slice().sort((a,b)=>{
   const ia=(a.draft.item||getLegacyItem(a)).sortOrder??0,ib=(b.draft.item||getLegacyItem(b)).sortOrder??0;return ia-ib||String(a.id).localeCompare(String(b.id));
  });
  let shown=0;
  for(const offer of offers){
   const item=getLegacyItem(offer),pub=offer.published||null,live=pub?.item||null;
   const isOn=Boolean(live&&pub?.enabled);
   if(filter==='on'&&!isOn)continue;if(filter==='off'&&isOn)continue;
   const ocNames=(item.ocIds||[]).map(ocName).join('、');
   const hay=[item.name,item.series,ocNames,item.categoryId,categoryName(item.categoryId)].join(' ').toLowerCase();
   if(q&&!hay.includes(q))continue;
   shown++;
   const div=document.createElement('div');div.className='ocm-item';
   div.innerHTML=`
    <div class="ocm-thumb">${item.assets?.front?`<img src="${esc(item.assets.front)}" alt="">`:'<span>🎁</span>'}</div>
    <div class="ocm-meta">
     <strong>${esc(item.name||'(未命名)')}</strong>
     <div>
      <span class="ocm-badge">${esc(categoryName(item.categoryId))}</span>
      <span class="ocm-badge ${item.edition==='limited'?'limited':''}">${esc(item.edition==='limited'?(item.editionLabel||'限定'):'常驻')}</span>
      <span class="ocm-badge ${item.fulfillment==='physical'?'phy':''}">${esc(FULFILL_LABELS[item.fulfillment]||item.fulfillment)}</span>
      <span class="ocm-badge ${isOn?'':'off'}">${isOn?'在售中':'草稿/未上架'}</span>
     </div>
     <div style="margin-top:3px">${pub?(pub.priceTenths/10)+' 金币':'未发布'} · 已售 ${offer.sold||0} · 余量 ${pub?Math.max(0,(pub.stock||0)-(offer.sold||0)):'—'} · 限购 ${pub?.perUserLimit||'—'}</div>
     <div style="margin-top:3px">OC：${esc(ocNames||'未关联')} · 排序 ${esc(item.sortOrder??0)}</div>
    </div>
    <div class="ocm-acts">
     <button type="button" data-edit>编辑</button>
     ${offer.published?`<button type="button" data-toggle>${isOn?'下架':'上架'}</button>`:''}
    </div>`;
   div.querySelector('[data-edit]').onclick=()=>fillForm(offer);
   const tBtn=div.querySelector('[data-toggle]');
   if(tBtn){
    tBtn.onclick=async()=>{
     if(busy||!await confirmAction((isOn?'下架':'重新上架')+'「'+(item.name||offer.id)+'」？'))return;
     busy=true;
     try{
      const draft=offer.draft||{};
      const payload={...draft,productId:offer.draft.productId||offer.productId,item:getLegacyItem(offer),enabled:!isOn,expectedRevision:offer.revision,confirmed:true};
      const next=await request('winter/offers/draft',payload);
      const saved=(next.offers||[]).find(x=>x.id===offer.id);
      await request('winter/offers/publish',{id:offer.id,expectedRevision:saved.revision,confirmed:true});
      status.textContent=(!isOn?'已上架：':'已下架：')+(item.name||offer.id);
      await load();
     }catch(e){status.textContent='切换失败：'+e.message}
     finally{busy=false}
    };
   }
   shelfEl.append(div);
  }
  if(!shown)shelfEl.innerHTML='<p style="color:#667a96">当前筛选/搜索下没有商店商品。新建商品并发布后会出现在这里。</p>';
 }

 function renderAudit(){
  if(!audit){auditEl.textContent='暂无审计数据';return}
  const s=audit.summary||{};
  const pending=audit.pending||[];
  auditEl.innerHTML=`<p class="ocm-hint">主档 ${s.products||0} 个 · 常规扭蛋奖池 ${s.gachaPoolItems||0} 项 · 商店上架记录 ${s.shopListings||0} 条 · 待人工确认 ${s.pending||0} 项</p>`;
  if(!pending.length){auditEl.insertAdjacentHTML('beforeend','<p style="color:#2b6a4f;font-weight:600">✓ 当前没有待分类或目录关系异常的主档。</p>');return}
  for(const p of pending){
   const row=document.createElement('div');row.className='ocm-audit-row';
   row.innerHTML=`<strong>${esc(p.name)}</strong> <code>${esc(p.id)}</code><br>${p.reasons.map(esc).map(x=>'· '+x).join('<br>')}`;
   auditEl.append(row);
  }
 }

 function renderOrders(){
  ordersEl.replaceChildren();
  if(!orders.length){ordersEl.innerHTML='<p style="color:#667a96">当前筛选下暂无商店订单。</p>';return}
  for(const o of orders){
   const row=document.createElement('div');row.className='ocm-order-row';
   const isPhy=o.fulfillment==='physical'||Boolean(o.voucher);
   const v=o.voucher||{};
   row.innerHTML=`
    <div>
     <strong>${esc(o.productName)} × ${o.quantity}</strong>（${(o.totalTenths||0)/10} 金币）
     <div style="color:#586e8e;margin-top:2px">岛民：${esc(o.nickname)}（${esc(o.userId)}） · ${esc((o.createdAt||'').slice(0,16).replace('T',' '))}</div>
     ${isPhy?`<div style="margin-top:4px">核销码：<span class="ocm-code">${esc(v.code||'—')}</span> · 当前：<strong>${esc(VSTATUS_LABELS[v.status||'pending']||v.status)}</strong></div>`:'<div style="color:#527a66;margin-top:2px">✓ 虚拟发放已自动进入收藏/权益</div>'}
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
    `:'<div></div><div></div>'}`;
   const saveBtn=row.querySelector('[data-v-save]');
   if(saveBtn){
    saveBtn.onclick=async()=>{
     if(busy)return;
     const nextSt=row.querySelector('[data-v-status]').value,nextNote=row.querySelector('[data-v-note]').value.trim();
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
  const [catRes,auditRes]=await Promise.all([request('winter/catalog'),request('winter/catalog/audit').catch(()=>null)]);
  if(!current())return;
  state=catRes;audit=auditRes;
  if(!state.categories?.length)state.categories=[];
  if(!state.products)state.products=[];
  if(!state.offers)state.offers=[];
  renderCategories();renderShelf();renderAudit();
  status.textContent='已读取商店商品目录（'+state.offers.length+' 条上架记录 / '+state.categories.length+' 个分类 / '+state.products.length+' 个物品主档）';
 }
 async function loadOrders(){
  const f=orderFilter.value;
  const qs=f==='physical'?'?fulfillment=physical':f==='all'?'':'?fulfillment=physical&status='+encodeURIComponent(f);
  const res=await request('winter/orders'+qs);
  if(!current())return;
  orders=res.items||[];renderOrders();
 }
 async function loadOcs(){
  try{const list=await request('oc');ocs=Array.isArray(list)?list:[]}catch{ocs=[]}
  if(!current())return;
  if(!ocListEl.children.length)renderOcChoices([]);
  renderShelf();
 }
 const refreshShop=async()=>{await load();await loadOcs()};

 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const f=form.elements;
  const productId=(f.id.value.trim()||('oc-shop-'+Date.now().toString(36))).replace(/[^a-zA-Z0-9_-]/g,'-');
  const offerId=editingOfferId||('oc-offer-'+productId);
  const priceTenths=Math.round(Number(f.price.value)*10);
  if(!Number.isSafeInteger(priceTenths)||priceTenths<1){status.textContent='请输入有效金币价格（最多一位小数）';return}
  const selectedOcs=Array.from(ocListEl.querySelectorAll('input:checked')).map(x=>x.value);
  const assets={};
  const front=f.front.value.trim(),back=f.back.value.trim();
  if(front)assets.front=front;if(back)assets.back=back;
  if(!front&&editingAssets.thumb)assets.thumb=editingAssets.thumb;
  if(!front&&editingAssets.front)assets.front=editingAssets.front;
  const item={name:f.name.value.trim(),description:f.description.value.trim(),categoryId:f.categoryId.value,ocIds:selectedOcs,kind:f.kind.value,fulfillment:f.fulfillment.value,grantAmount:f.kind.value==='makeup_checkin'?Number(f.grantAmount.value||1):1,rarity:f.rarity.value,series:f.series.value.trim()||'岛民 OC 周边',edition:f.edition.value,editionLabel:f.editionLabel.value.trim(),notes:f.notes.value.trim(),sortOrder:Number(f.sortOrder.value||0),assets};
  const isPublish=submitMode==='publish';
  if(!await confirmAction(isPublish?'保存并立即发布上架「'+item.name+'」？':'仅保存「'+item.name+'」为草稿（前台不可见）？'))return;
  busy=true;
  try{
   const oldOffer=editingOfferId?state.offers.find(o=>o.id===editingOfferId):null;
   const offerPayload={id:offerId,productId,priceTenths,stock:Number(f.stock.value),perUserLimit:Number(f.perUserLimit.value),enabled:f.enabled.checked,startsAt:fromBjInput(f.startsAt.value),endsAt:fromBjInput(f.endsAt.value),item,expectedRevision:oldOffer?.revision||0,confirmed:true};
   let next=await request('winter/offers/draft',offerPayload);
   if(!current())return;
   const saved=(next.offers||[]).find(o=>o.id===offerId);
   if(!saved)throw new Error('服务器未返回商店上架记录');
   editingOfferId=offerId;editingProductId=productId;editingAssets=assets;
   if(isPublish){
    next=await request('winter/offers/publish',{id:offerId,expectedRevision:saved.revision,confirmed:true});
    status.textContent='✓ 已保存并发布上架：「'+item.name+'」（'+(priceTenths/10)+' 金币）';
   }else{
    status.textContent='✓ 已保存草稿：「'+item.name+'」（前台不可见）';
   }
   if(!current())return;
   state=next;audit=await request('winter/catalog/audit').catch(()=>audit);
   renderCategories();renderShelf();renderAudit();
   f.id.value=productId;f.id.readOnly=true;
  }catch(err){
   status.textContent='操作未完成（表单输入已保留）：'+err.message;
  }finally{busy=false}
 };

 root.querySelector('[data-reload]').onclick=()=>refreshShop().catch(e=>{status.textContent=e.message});
 root.querySelector('[data-reload-orders]').onclick=()=>loadOrders().catch(e=>{status.textContent=e.message});
 orderFilter.onchange=()=>loadOrders().catch(e=>{status.textContent=e.message});
 shelfSearch.oninput=renderShelf;shelfFilter.onchange=renderShelf;

 try{
  const flags=await request('winter/status');if(!current())return;
  if(!flags.enabled){status.textContent='冬日商店模块未启用。';return}
  root.querySelector('[data-editor]').hidden=false;
  await loadOcs();
  await Promise.all([load(),loadSouvenirs(),loadOrders()]);
 }catch(e){if(current())status.textContent=e.message}
}
