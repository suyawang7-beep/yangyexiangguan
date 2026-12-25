const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function fileToSquareWebpBase64(file,size=512){
 const bitmap=await createImageBitmap(file);
 const canvas=document.createElement('canvas');
 canvas.width=size;canvas.height=size;
 const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,size,size);
 const side=Math.min(bitmap.width,bitmap.height);
 const sx=Math.floor((bitmap.width-side)/2);
 const sy=Math.floor((bitmap.height-side)/2);
 ctx.drawImage(bitmap,sx,sy,side,side,0,0,size,size);
 bitmap.close?.();
 const dataUrl=canvas.toDataURL('image/webp',0.92);
 if(!dataUrl.startsWith('data:image/webp;base64,'))throw Error('当前浏览器不支持导出 WebP，请直接上传 .webp 裁剪图');
 return dataUrl.slice('data:image/webp;base64,'.length);
}

export async function mountOcBindings({root,request,confirmAction,isCurrent}){
 root.innerHTML='<h2>OC 归属绑定与头像裁剪管理</h2><p class="muted">正在读取已认证岛民与 OC 资料…</p>';

 async function load(){
  try{
   const [data,hist]=await Promise.all([request('oc/bindings'),request('nicknames/history').catch(()=>({items:[]}))]);
   if(!isCurrent())return;
   render(data,hist?.items||[]);
  }catch(err){
   if(!isCurrent())return;
   root.innerHTML=`<h2>OC 归属绑定与头像裁剪管理</h2><p class="error">${esc(err.message)}</p>`;
  }
 }

 function render(data,nickHistory=[]){
  const {bindings=[],verifiedResidents=[],ocs=[]}=data||{};
  root.innerHTML=`
   <div class="panel">
    <h2>已认证岛民 ↔ 专属 OC 绑定</h2>
    <p class="muted">仅限岛主为<strong>已认证的正式岛民</strong>手动绑定、调整或解除专属 OC。系统不会按昵称自动绑定，岛民也无法自行认领他人角色。</p>
    <p id="oc-bind-status" role="status" aria-live="polite"></p>
    <form id="oc-bind-form" class="integration-form">
     <label>选择已认证岛民（共 ${verifiedResidents.length} 位）
      <select name="userId" required>
       <option value="">请选择已认证岛民…</option>
       ${verifiedResidents.map(u=>`<option value="${esc(u.id)}">${esc(u.nickname)} · ${esc(u.id)}${u.boundOcId?'（当前：'+esc(u.boundOcName||u.boundOcId)+'）':''}</option>`).join('')}
      </select>
     </label>
     <label>选择专属 OC（共 ${ocs.length} 个）
      <select name="ocId" required>
       <option value="">请选择岛民回廊 OC…</option>
       ${ocs.map(o=>`<option value="${esc(o.id)}">${esc(o.name)} · ${esc(o.id)}${o.boundUserId?'（已绑定：'+esc(o.boundNickname||o.boundUserId)+'）':'（未绑定）'}</option>`).join('')}
      </select>
     </label>
     <label><input type="checkbox" name="forceReassign"> 若该 OC 已绑定给其他岛民，允许强制调整归属（将自动解除原归属）</label>
     <button type="submit" class="primary">确认绑定 / 调整归属</button>
    </form>
   </div>

   <div class="panel">
    <h3>当前生效的 OC 归属关系（${bindings.length}）</h3>
    <div class="table-wrap">
     <table>
      <thead><tr><th>岛民</th><th>认证状态</th><th>专属 OC</th><th>OC 头像裁剪图</th><th>更新时间</th><th>操作</th></tr></thead>
      <tbody>
       ${bindings.length?bindings.map(b=>`<tr>
        <td>${esc(b.nickname)}<br><small>${esc(b.userId)}</small></td>
        <td>${esc(b.membershipStatus==='verified'?'已认证':'未认证')}</td>
        <td>${esc(b.ocName)}<br><small>${esc(b.ocId)}</small></td>
        <td>${b.avatarUrl?`<img src="${esc(b.avatarUrl)}" alt="${esc(b.ocName)}头像" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1px solid #cbd9ee">`:'<span class="muted">未上传</span>'}</td>
        <td>${esc(b.updatedAt)}</td>
        <td><button type="button" data-unbind="${esc(b.userId)}" data-label="${esc(b.nickname+' ↔ '+b.ocName)}">解除绑定</button></td>
       </tr>`).join(''):'<tr><td colspan="6">暂无绑定记录</td></tr>'}
      </tbody>
     </table>
    </div>
   </div>

   <div class="panel">
    <h3>独立 OC 头像裁剪素材管理</h3>
    <p class="muted">此处上传的是用于顶部、护照、留言板和个人中心的<strong>独立头像裁剪图</strong>（自动居中裁剪为 512×512 WebP），<strong>不会覆盖或修改</strong>岛民回廊的原始人物立绘。</p>
    <p id="oc-avatar-status" role="status" aria-live="polite"></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px">
     ${ocs.map(o=>`<div class="panel" style="margin:0;padding:12px;display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;align-items:center;gap:10px">
       <img src="${esc(o.image)}" alt="${esc(o.name)}原始立绘" style="width:46px;height:60px;object-fit:cover;border-radius:8px;border:1px solid #d5e2f2;background:#f4f8ff" onerror="this.style.visibility='hidden'">
       ${o.avatarUrl?`<img src="${esc(o.avatarUrl)}" alt="${esc(o.name)}头像裁剪图" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:2px solid #5c8fd6;background:#f4f8ff">`:`<div style="width:52px;height:52px;border-radius:50%;display:grid;place-items:center;border:1px dashed #a9bfd9;color:#6c83a0;font-size:11px;text-align:center">未上传<br>裁剪图</div>`}
       <div style="min-width:0;flex:1">
        <strong>${esc(o.name)}</strong><br>
        <small class="muted">${esc(o.id)}</small><br>
        <small>${o.boundUserId?'归属：'+esc(o.boundNickname):'暂未绑定岛民'}</small>
       </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
       <input type="file" accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg" data-avatar-file="${esc(o.id)}" aria-label="上传 ${esc(o.name)} 头像裁剪图" style="max-width:100%;font-size:12px">
       <button type="button" class="primary" data-upload-avatar="${esc(o.id)}" data-oc-name="${esc(o.name)}">上传裁剪图</button>
       ${o.avatarUrl?`<button type="button" data-delete-avatar="${esc(o.id)}" data-oc-name="${esc(o.name)}">删除裁剪图</button>`:''}
      </div>
     </div>`).join('')}
    </div>
   </div>

   <div class="panel">
    <h3>岛民改名历史与管理员协助修改</h3>
    <p class="muted">岛民可在个人空间「衣架」免费改名（首次不限，之后每 7 天一次）。管理员协助修改不占用岛民 7 天冷却，且不会影响岛民回廊 OC 角色名或归属关系。</p>
    <p id="nick-admin-status" role="status" aria-live="polite"></p>
    <form id="nick-admin-form" class="integration-form">
     <label>选择岛民（或输入 BZI 编号）
      <select name="userId" required>
       <option value="">请选择已认证岛民…</option>
       ${verifiedResidents.map(u=>`<option value="${esc(u.id)}">${esc(u.nickname)} · ${esc(u.id)}</option>`).join('')}
      </select>
     </label>
     <label>新昵称（1–20 字符，允许同名）
      <input name="nickname" required maxlength="20" placeholder="输入新的岛民昵称">
     </label>
     <label>协助修改原因（必填，记入改名历史与审计）
      <input name="reason" required maxlength="120" placeholder="例如：岛民误输入错别字申请协助修改">
     </label>
     <button type="submit" class="primary">确认协助修改昵称</button>
    </form>
    <div class="table-wrap" style="margin-top:12px">
     <table>
      <thead><tr><th>时间</th><th>岛民编号</th><th>原昵称 → 新昵称</th><th>操作方</th><th>说明</th></tr></thead>
      <tbody>
       ${nickHistory.length?nickHistory.map(h=>`<tr>
        <td>${esc(h.createdAt)}</td>
        <td><small>${esc(h.userId)}</small></td>
        <td>${esc(h.oldNickname)} → <strong>${esc(h.newNickname)}</strong></td>
        <td>${h.actor==='admin'?'管理员协助':'岛民自助'}</td>
        <td>${esc(h.reason||'—')}</td>
       </tr>`).join(''):'<tr><td colspan="5">暂无改名历史记录</td></tr>'}
      </tbody>
     </table>
    </div>
   </div>
  `;

  const bindStatus=root.querySelector('#oc-bind-status');
  const avatarStatus=root.querySelector('#oc-avatar-status');

  root.querySelector('#oc-bind-form').onsubmit=async e=>{
   e.preventDefault();
   const fd=new FormData(e.currentTarget);
   const userId=String(fd.get('userId')||'').trim();
   const ocId=String(fd.get('ocId')||'').trim();
   const forceReassign=e.currentTarget.elements.forceReassign.checked;
   if(!userId||!ocId)return;
   const ok=await confirmAction(`确认将岛民 ${userId} 绑定为 ${ocId} 的专属归属人？${forceReassign?'（若该 OC 已有归属将强制转移）':''}`);
   if(!ok||!isCurrent())return;
   bindStatus.textContent='正在保存绑定…';
   try{
    await request('oc/bind',{userId,ocId,forceReassign,confirmed:true});
    bindStatus.textContent='OC 归属绑定已生效。';
    await load();
   }catch(err){
    bindStatus.textContent=err.message;
   }
  };

  root.querySelectorAll('[data-unbind]').forEach(btn=>{
   btn.onclick=async()=>{
    const userId=btn.dataset.unbind;
    const ok=await confirmAction(`确认解除 ${btn.dataset.label} 的专属 OC 绑定？解除后该岛民头像将恢复为默认头像。`);
    if(!ok||!isCurrent())return;
    bindStatus.textContent='正在解除绑定…';
    try{
     await request('oc/unbind',{userId,confirmed:true});
     bindStatus.textContent='已解除 OC 绑定。';
     await load();
    }catch(err){
     bindStatus.textContent=err.message;
    }
   };
  });

  root.querySelectorAll('[data-upload-avatar]').forEach(btn=>{
   btn.onclick=async()=>{
    const ocId=btn.dataset.uploadAvatar;
    const ocName=btn.dataset.ocName||ocId;
    const input=root.querySelector(`[data-avatar-file="${CSS.escape(ocId)}"]`);
    const file=input?.files?.[0];
    if(!file){avatarStatus.textContent='请先为「'+ocName+'」选择一张图片文件。';return;}
    const ok=await confirmAction(`确认上传「${ocName}」的独立 OC 头像裁剪图？（不会影响回廊原始人物立绘）`);
    if(!ok||!isCurrent())return;
    avatarStatus.textContent='正在处理并上传头像裁剪图…';
    try{
     let base64;
     if(file.type==='image/webp'){
      const buf=await file.arrayBuffer();
      const bytes=new Uint8Array(buf);
      let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
      base64=btoa(bin);
     }else{
      base64=await fileToSquareWebpBase64(file,512);
     }
     await request('oc/avatar',{ocId,base64,confirmed:true});
     avatarStatus.textContent='「'+ocName+'」头像裁剪图已更新并即时生效。';
     await load();
    }catch(err){
     avatarStatus.textContent=err.message;
    }
   };
  });

  root.querySelectorAll('[data-delete-avatar]').forEach(btn=>{
   btn.onclick=async()=>{
    const ocId=btn.dataset.deleteAvatar;
    const ocName=btn.dataset.ocName||ocId;
    const ok=await confirmAction(`确认删除「${ocName}」的独立头像裁剪图？（原始立绘仍保留；已使用该头像的岛民将回退为默认头像）`);
    if(!ok||!isCurrent())return;
    avatarStatus.textContent='正在删除头像裁剪图…';
    try{
     await request('oc/avatar/delete',{ocId,confirmed:true});
     avatarStatus.textContent='已删除「'+ocName+'」头像裁剪图。';
     await load();
    }catch(err){
     avatarStatus.textContent=err.message;
    }
   };
  });

  const nickForm=root.querySelector('#nick-admin-form');
  const nickStatus=root.querySelector('#nick-admin-status');
  if(nickForm)nickForm.onsubmit=async e=>{
   e.preventDefault();
   const fd=new FormData(nickForm);
   const userId=String(fd.get('userId')||'').trim();
   const nickname=String(fd.get('nickname')||'').trim();
   const reason=String(fd.get('reason')||'').trim();
   if(!userId||!nickname||!reason)return;
   const ok=await confirmAction(`确认协助将岛民 ${userId} 的昵称修改为「${nickname}」？（原因：${reason}）`);
   if(!ok||!isCurrent())return;
   nickStatus.textContent='正在保存新昵称…';
   try{
    await request('nicknames/update',{userId,nickname,reason,confirmed:true});
    nickStatus.textContent='昵称已协助修改并同步全站。';
    await load();
   }catch(err){
    nickStatus.textContent=err.message;
   }
  };
 }

 await load();
}
