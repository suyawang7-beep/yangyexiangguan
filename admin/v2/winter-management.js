import {mountSingleImageUploader} from './image-uploader.js';

export async function mountWinterManagement({root,request,confirmAction,isCurrent}){
 const KIND_LABELS={souvenir:'普通纪念品',badge:'徽章',medal:'勋章',avatar_frame:'头像框',title:'头衔',coins:'金币',jiubi:'啾币',makeup_checkin:'补签次数'};
 root.innerHTML='<h2>冬日周边资料库与商店</h2><p>商品、库存与原金币账本共用真实服务。支持普通纪念品、徽章、勋章、头像框、头衔、金币、啾币与补签次数，均可在「扭蛋奖池管理」一键创建并发布。</p><p data-status role="status">正在读取…</p><div data-editor hidden><div data-list></div><form data-product class="integration-form"><h3>周边 / 扭蛋奖品资料草稿</h3><label>商品编号<input name="id" required pattern="[a-zA-Z0-9_-]{2,64}"></label><label>名称<input name="name" required maxlength="100"></label><label>说明<textarea name="description" maxlength="2000"></textarea></label><label>系列<input name="series" required maxlength="80"></label><label>稀有度<select name="rarity"><option>N</option><option>R</option><option>SR</option><option>SSR</option><option>UR</option></select></label><label>奖品类型<select name="kind"><option value="souvenir">普通纪念品</option><option value="badge">徽章</option><option value="medal">勋章（岛民档案显示）</option><option value="avatar_frame">头像框（岛民头像显示）</option><option value="title">头衔（支持横向无字底板）</option><option value="coins">金币（自动入原金币账本）</option><option value="jiubi">啾币（线下周边池累计）</option><option value="makeup_checkin">补签次数（打卡活动补签）</option></select></label><label>发放数量/面额（金币/啾币/补签次数有效）<input name="grantAmount" type="number" min="0.1" step="0.1" max="100000" value="1"></label><label>获取途径<select name="channels" multiple><option value="shop" selected>商店</option><option value="gacha">扭蛋</option><option value="checkin">签到（预留）</option><option value="special">特别活动（预留）</option></select></label><div><div style="font-size:13px;font-weight:600;margin-bottom:4px">直接上传透明素材（PNG / WebP / JPG，自动转 WebP 并填入主图）</div><div data-winter-uploader></div></div><label>或从纪念品素材库快选（自动填入主图）<select data-souvenir-picker><option value="">— 选择已上传透明素材图片 —</option></select></label><label>主图 URL（自动关联，金币/啾币/补签可留空）<input name="front" placeholder="上传图片或从素材库选择后自动填入"></label><label>背面图 URL（back，可选）<input name="back" placeholder="/assets/souvenirs/内容哈希.webp"></label><label>缩略图 URL（thumb，可选）<input name="thumb" placeholder="/assets/souvenirs/内容哈希.webp"></label><p>普通纪念品/徽章/头像框/勋章均支持透明 PNG/WebP/JPG（前端自动转高质量透明 WebP，≤ 4 MiB）。</p><button type="submit">保存商品草稿</button></form><form data-offer class="integration-form"><h3>上架草稿</h3><label>上架编号<input name="id" required></label><label>商品编号<input name="productId" required></label><label>价格（金币）<input name="price" type="number" required min="0.1" step="0.1"></label><label>总库存<input name="stock" type="number" min="0" required step="1"></label><label>每人限购<input name="perUserLimit" type="number" min="1" required step="1"></label><label>开放时间（北京时间，留空不限）<input name="startsAt" type="datetime-local"></label><label>关闭时间（北京时间，留空不限）<input name="endsAt" type="datetime-local"></label><label><input name="enabled" type="checkbox">允许销售</label><button type="submit">保存上架草稿</button></form><button type="button" data-reload>重新读取（放弃表单修改）</button></div>';
 const status=root.querySelector('[data-status]'),productForm=root.querySelector('[data-product]'),offerForm=root.querySelector('[data-offer]'),picker=root.querySelector('[data-souvenir-picker]');
 let state={products:[],offers:[]},busy=false;
 const current=()=>isCurrent();
 picker.onchange=()=>{if(picker.value)productForm.elements.front.value=picker.value};

 const uploader=mountSingleImageUploader(root.querySelector('[data-winter-uploader]'),{
  promptTitle:'拖拽或选择 PNG / WebP / JPG 主图素材',
  promptSub:'自动转为透明 WebP 并上传关联，无需手填 URL',
  async onConverted(res,{setStatus,setRemoteUrl}){
   const itemName=(productForm.elements.name.value.trim()||res.baseName||'winter-item').slice(0,40)+'-'+Date.now().toString(36);
   setStatus('正在上传透明素材并关联…',false);
   const saved=await request('souvenir-assets/save',{itemName,description:'冬日周边主图素材',license:'不吱岛官方素材',base64:res.base64,expectedRevision:0,confirmed:true});
   const found=(saved.items||[]).find(x=>x.itemName===itemName);
   if(!found?.imageUrl)throw new Error('服务器未返回素材地址');
   productForm.elements.front.value=found.imageUrl;
   setRemoteUrl(found.imageUrl);
   setStatus('已自动上传并填入主图！',false);
   await loadSouvenirs();
  },
  onError(e){status.textContent='素材上传失败：'+e.message;}
 });
 const observer=new MutationObserver(()=>{if(!root.isConnected){uploader.destroy();observer.disconnect()}});
 observer.observe(document.body,{childList:true,subtree:true});

 async function loadSouvenirs(){
  try{
   const res=await request('souvenir-assets');
   if(!current())return;
   picker.replaceChildren(new Option('— 选择已上传透明素材图片 —',''));
   for(const item of (res.items||[])){
    const url=item.imageUrl||item.url||('/assets/souvenirs/'+item.imageHash+'.webp');
    picker.append(new Option(item.itemName+' · '+url.slice(-18),url));
   }
  }catch{}
 }

 function show(){
  const list=root.querySelector('[data-list]');list.replaceChildren();
  for(const [kind,items] of [['商品',state.products],['上架',state.offers]]){
   for(const item of items){
    const section=document.createElement('section'),name=document.createElement('p'),edit=document.createElement('button'),publish=document.createElement('button');
    const kindTag=kind==='商品'?' · '+(KIND_LABELS[item.draft.kind||'souvenir']||'普通纪念品'):'';
    name.textContent=kind+' '+item.id+' · 编辑版本 '+item.revision+' · '+(item.published?'已有发布版':'未发布')+(kind==='上架'?' · 已售 '+item.sold+' · 在售余量 '+(item.published?item.published.stock-item.sold:'—')+' · 草稿总库存 '+item.draft.stock:' · '+item.draft.name+' ['+item.draft.rarity+']'+kindTag);
    edit.textContent='编辑草稿';edit.type='button';
    edit.onclick=()=>{
     const f=kind==='商品'?productForm:offerForm;
     for(const [key,value] of Object.entries(item.draft))if(f.elements[key])f.elements[key].type==='checkbox'?f.elements[key].checked=value:f.elements[key].value=value??'';
     if(kind==='商品'){
      f.elements.kind.value=item.draft.kind||'souvenir';
      f.elements.grantAmount.value=item.draft.grantAmount||1;
      for(const option of f.elements.channels.options)option.selected=item.draft.channels.includes(option.value);
      f.elements.front.value=item.draft.assets?.front||'';
      f.elements.back.value=item.draft.assets?.back||'';
      f.elements.thumb.value=item.draft.assets?.thumb||'';
     }else{
      f.elements.price.value=item.draft.priceTenths/10;
      for(const k of ['startsAt','endsAt'])f.elements[k].value=item.draft[k]?new Date(Date.parse(item.draft[k])+28800000).toISOString().slice(0,16):'';
     }
    };
    publish.type='button';publish.textContent='发布已保存草稿';
    publish.onclick=()=>act(kind==='商品'?'products/publish':'offers/publish',{id:item.id,expectedRevision:item.revision},'发布 '+item.id+' 已保存草稿？不会包含表单中未保存的修改。');
    section.append(name,edit,publish);list.append(section);
   }
  }
 }

 async function load(){
  state=await request('winter/catalog');
  if(!current())return;
  show();
  status.textContent='已读取真实草稿与发布状态';
 }

 async function act(route,body,message){
  if(busy||!await confirmAction(message)||!current())return;
  busy=true;root.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{await request('winter/'+route,{...body,confirmed:true});if(current())await load()}
  catch(e){if(current())status.textContent=e.message+'；请核对版本后重试'}
  finally{busy=false;if(current())root.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }

 productForm.onsubmit=e=>{
  e.preventDefault();
  const f=productForm.elements,old=state.products.find(p=>p.id===f.id.value);
  const assets={};
  for(const k of ['front','back','thumb']){const v=f[k].value.trim();if(v)assets[k]=v}
  act('products/draft',{id:f.id.value,name:f.name.value,description:f.description.value,series:f.series.value,rarity:f.rarity.value,kind:f.kind.value,grantAmount:Number(f.grantAmount.value||1),channels:[...f.channels.selectedOptions].map(o=>o.value),assets,expectedRevision:old?.revision||0},'保存商品草稿？暂不改变公开目录。');
 };

 offerForm.onsubmit=e=>{
  e.preventDefault();
  const f=offerForm.elements,old=state.offers.find(o=>o.id===f.id.value),iso=v=>v?new Date(v+':00+08:00').toISOString():null;
  try{
   const price=Number(f.price.value)*10;
   if(!Number.isSafeInteger(price))throw Error('价格最多一位小数');
   act('offers/draft',{id:f.id.value,productId:f.productId.value,priceTenths:price,stock:Number(f.stock.value),perUserLimit:Number(f.perUserLimit.value),enabled:f.enabled.checked,startsAt:iso(f.startsAt.value),endsAt:iso(f.endsAt.value),expectedRevision:old?.revision||0},'保存上架草稿？暂不改变公开价格和库存。');
  }catch(err){status.textContent=err.message}
 };

 root.querySelector('[data-reload]').onclick=async()=>{if(await confirmAction('放弃未保存的表单内容并重新读取？'))try{await load();await loadSouvenirs()}catch(e){if(current())status.textContent=e.message}};
 try{
  const flags=await request('winter/status');if(!current())return;
  if(!flags.enabled){status.textContent='冬日商店模块未启用。原站业务不受影响；仅在隔离环境启用测试后对接。';return}
  root.querySelector('[data-editor]').hidden=false;
  await Promise.all([load(),loadSouvenirs()]);
 }catch(e){if(current())status.textContent=e.message}
}
