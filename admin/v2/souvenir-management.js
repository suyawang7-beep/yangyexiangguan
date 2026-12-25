import {mountSingleImageUploader,mountBatchImageUploader} from './image-uploader.js';

export async function mountSouvenirManagement({root,request,confirmAction,isCurrent}){
 root.innerHTML=`
  <h2>纪念品素材区</h2>
  <p>支持直接选择或拖拽 <strong>PNG / WebP / JPG</strong>，前端自动转换为高质量 WebP（保留 PNG 真实透明通道与原始比例，转换后 ≤ 4 MiB），显示转换前后预览与文件大小。这里只管理素材，不发放物品，不修改已领取记录。</p>
  <p role="status" data-status>正在读取素材…</p>
  <input type="search" data-search aria-label="搜索纪念品" placeholder="搜索纪念品名称">
  <div data-list class="integration-links"></div>

  <form class="integration-form">
   <h3>单张新增 / 编辑素材</h3>
   <label>物品完整名称<input name="itemName" required maxlength="100" placeholder="须与奖品或邮件寄送的物品名称一致"></label>
   <div>
    <div style="font-size:13px;font-weight:600;margin-bottom:4px">上传图片（PNG / WebP / JPG，自动转透明 WebP ≤ 4 MiB）</div>
    <div data-single-uploader></div>
   </div>
   <label>物品说明<textarea name="description" maxlength="1000"></textarea></label>
   <label>来源与授权说明<textarea name="license" maxlength="1000" required placeholder="例如：不吱岛冬日庆典官方原创素材">不吱岛冬日庆典官方素材</textarea></label>
   <p>替换图片使用内容哈希新地址，避免浏览器旧图缓存。更名会建立另一条绑定，不改历史物品名称，保留旧素材与历史收藏。</p>
   <div><button type="submit" class="primary">确认保存素材</button><button type="button" data-reset>清空 / 新建</button></div>
  </form>

  <section class="panel" style="margin-top:16px">
   <h3>批量上传多张素材（支持逐项失败重试）</h3>
   <p class="muted">可一次选择或拖拽多张 PNG / WebP / JPG，默认以文件名作为素材名称（上传前可逐个修改），失败项支持单独重试。</p>
   <label style="display:block;margin-bottom:10px">批量默认来源与授权说明
    <input type="text" data-batch-license maxlength="1000" value="不吱岛冬日庆典官方素材">
   </label>
   <div data-batch-uploader></div>
   <p role="status" data-batch-status class="muted"></p>
  </section>
 `;

 const form=root.querySelector('form'),status=root.querySelector('[data-status]'),list=root.querySelector('[data-list]'),batchStatus=root.querySelector('[data-batch-status]');
 let items=[],busy=false,dirty=false;
 const clean=()=>{dirty=false};
 const warn=e=>{if(dirty&&isCurrent()){e.preventDefault();e.returnValue=''}};
 window.addEventListener('beforeunload',warn);

 const singleUploader=mountSingleImageUploader(root.querySelector('[data-single-uploader]'),{
  promptTitle:'拖拽 PNG / WebP / JPG 到此，或点击选择',
  promptSub:'自动转为高质量 WebP（保留透明通道与原比例，≤ 4 MiB）',
  onConverted(res){
   dirty=true;
   if(!form.elements.itemName.value.trim())form.elements.itemName.value=res.baseName.slice(0,100);
   status.textContent=`已准备素材：${res.origType} → WebP，确认后点击「确认保存素材」。`;
  },
  onError(err){status.textContent=err.message}
 });

 const batchUploader=mountBatchImageUploader(root.querySelector('[data-batch-uploader]'),{
  async onUploadItem(item){
   const name=String(item.name||'').trim();
   if(!name||name.length>100)throw new Error('素材名称须为 1–100 字');
   const license=String(root.querySelector('[data-batch-license]').value||'').trim()||'不吱岛冬日庆典官方素材';
   const old=items.find(i=>i.itemName===name);
   const result=await request('souvenir-assets/save',{
    itemName:name,
    description:old?.description||name,
    license,
    expectedRevision:old?.revision||0,
    confirmed:true,
    base64:item.converted.base64
   });
   if(isCurrent()){
    items=result.items;
    draw();
   }
   return result;
  },
  onBatchComplete({total,okCount,failCount}){
   if(!isCurrent())return;
   batchStatus.textContent=failCount
    ?`批量上传完成：成功 ${okCount} / ${total}，失败 ${failCount} 项（可点击单项「重试」或「仅重试失败项」）`
    :`批量上传全部成功：共 ${okCount} 项已入库！`;
  }
 });

 const observer=new MutationObserver(()=>{
  if(!root.isConnected){
   window.removeEventListener('beforeunload',warn);
   singleUploader.destroy();
   batchUploader.destroy();
   observer.disconnect();
  }
 });
 observer.observe(document.body,{subtree:true,childList:true});

 function reset(){
  form.reset();
  form.elements.license.value='不吱岛冬日庆典官方素材';
  singleUploader.clear();
  dirty=false;
 }

 function draw(){
  list.replaceChildren();
  const q=root.querySelector('[data-search]').value.toLowerCase();
  for(const item of items.filter(i=>i.itemName.toLowerCase().includes(q))){
   const b=document.createElement('button');
   b.type='button';
   const image=document.createElement('img');
   image.src=item.imageUrl;image.alt='';
   image.style='width:64px;height:64px;object-fit:contain;background:repeating-conic-gradient(#eef3fa 0% 25%,#fff 0% 50%) 50%/12px 12px;border-radius:8px';
   const text=document.createElement('span');
   text.textContent=item.itemName+' · v'+item.revision;
   b.append(image,text);
   b.onclick=async()=>{
    if(dirty&&!await confirmAction('放弃当前未保存修改，打开另一份素材？'))return;
    reset();
    for(const k of ['itemName','description','license'])form.elements[k].value=item[k];
    singleUploader.setRemoteUrl(item.imageUrl);
    status.textContent='编辑版本 '+item.revision+' · '+new Date(item.updatedAt).toLocaleString('zh-CN');
   };
   list.append(b);
  }
  if(!list.children.length)list.textContent='暂无匹配素材，可在下方单张或批量上传。';
 }

 root.querySelector('[data-search]').oninput=draw;
 form.oninput=()=>dirty=true;
 root.querySelector('[data-reset]').onclick=async()=>{if(!dirty||await confirmAction('放弃未保存修改并清空表单？'))reset()};

 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const name=form.elements.itemName.value.trim(),old=items.find(i=>i.itemName===name);
  const conv=singleUploader.getConverted();
  const base64=conv?.base64||null;
  if(!old&&!base64){status.textContent='新素材请先选择或拖拽上传一张 PNG / WebP / JPG 图片';return}
  if(!await confirmAction('保存“'+name+'”的素材？这不会发放物品或改变用户资产。')||!isCurrent())return;
  busy=true;
  form.querySelectorAll('button').forEach(b=>b.disabled=true);
  status.textContent='正在上传并保存…';
  try{
   const result=await request('souvenir-assets/save',{
    itemName:name,
    description:form.elements.description.value,
    license:form.elements.license.value,
    expectedRevision:old?.revision||0,
    confirmed:true,
    ...(base64?{base64}:{})
   });
   if(!isCurrent())return;
   items=result.items;
   clean();
   const saved=items.find(i=>i.itemName===name);
   singleUploader.clear();
   if(saved)singleUploader.setRemoteUrl(saved.imageUrl);
   draw();
   status.textContent='服务端已保存，审计已记录。旧素材与历史收藏均保持不变。';
  }catch(err){
   if(isCurrent())status.textContent=err.message+'；已保留未保存内容，可直接重试。';
  }finally{
   busy=false;
   if(isCurrent())form.querySelectorAll('button').forEach(b=>b.disabled=false);
  }
 };

 try{
  items=(await request('souvenir-assets')).items;
  if(!isCurrent())return;
  draw();
  status.textContent='已读取 '+items.length+' 份素材';
 }catch(e){
  if(isCurrent())status.textContent=e.message;
 }
}
