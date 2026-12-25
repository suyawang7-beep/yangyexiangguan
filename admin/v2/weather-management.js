import {mountSingleImageUploader} from './image-uploader.js';

export async function mountWeatherManagement({root,request,confirmAction,isCurrent}){
 root.innerHTML=`<h2>气象台 · 内容与开放管理</h2><p>答案、情绪和署名不上传。这里仅管理公开文案与背景，不修改评分和问答规则。</p><p data-status role="status">正在读取…</p><a href="/weather/" target="_blank" rel="noopener">查看当前正式页面 ↗</a><form class="integration-form"><label><input type="checkbox" name="enabled">开放观测</label><label>标题<input name="title" required maxlength="10"></label><label>首页说明<input name="intro" required maxlength="60"></label><label>娱乐性质说明<textarea name="notice" required maxlength="120"></textarea></label><div><div style="font-size:13px;font-weight:600;margin-bottom:4px">背景图片（支持 PNG / WebP / JPG，自动转 WebP ≤ 4 MiB）</div><div data-weather-uploader></div></div><button type="button" data-preview>预览已保存草稿背景</button><img data-image alt="气象台背景预览" hidden style="width:100%;max-width:480px;aspect-ratio:16/10;object-fit:contain;border-radius:12px"><label>背景来源与授权<textarea name="license" required maxlength="1000"></textarea></label><label>编辑天气<select name="weatherId"></select></label><div data-weather></div><div class="toolbar"><button type="submit" class="primary">保存草稿</button><button type="button" data-publish>发布已保存草稿</button><button type="button" data-reload>放弃修改并重新读取</button></div><p>保存草稿不改变正式页面。发布前需要再次确认。修改背景自动生成新地址避免旧图缓存。</p></form>`;
 const form=root.querySelector('form'),status=root.querySelector('[data-status]'),preview=root.querySelector('[data-image]');
 let state=null,config=null,selected=0,busy=false,dirty=false;
 const keys=['name','desc','sea','broadcast','advice','record'],labels=['天气名称','天气描述','海况','原创播报','今日建议','装置反馈'];

 const uploader=mountSingleImageUploader(root.querySelector('[data-weather-uploader]'),{
  promptTitle:'拖拽或选择气象台背景（PNG / WebP / JPG）',
  promptSub:'自动转为高质量 WebP（≤ 4 MiB，保留原比例）',
  onConverted(){dirty=true;},
  onError(e){status.textContent=e.message;}
 });

 const warn=e=>{if(dirty&&isCurrent()){e.preventDefault();e.returnValue=''}};
 window.addEventListener('beforeunload',warn);
 const observer=new MutationObserver(()=>{if(!root.isConnected){window.removeEventListener('beforeunload',warn);uploader.destroy();observer.disconnect()}});
 observer.observe(document.body,{childList:true,subtree:true});

 function collect(){if(!config)return;for(const k of ['title','intro','notice','license'])config[k]=form.elements[k].value;config.enabled=form.elements.enabled.checked;for(const k of keys)config.weather[selected][k]=form.elements['w_'+k].value}
 function showWeather(){const area=root.querySelector('[data-weather]');area.replaceChildren();keys.forEach((k,i)=>{const label=document.createElement('label');label.textContent=labels[i];const input=document.createElement(k==='name'?'input':'textarea');input.name='w_'+k;input.required=true;input.maxLength={name:12,desc:60,sea:60,broadcast:75,advice:55,record:90}[k];input.value=config.weather[selected][k];label.append(input);area.append(label)})}
 async function load(){state=await request('weather');if(!isCurrent())return;config=structuredClone(state.draft);for(const k of ['title','intro','notice','license'])form.elements[k].value=config[k];form.elements.enabled.checked=config.enabled;form.elements.weatherId.replaceChildren();config.weather.forEach((w,i)=>{const o=document.createElement('option');o.value=i;o.textContent=w.name;form.elements.weatherId.append(o)});selected=0;showWeather();dirty=false;uploader.clear();status.textContent='编辑版本 v'+state.revision+' · 草稿'+(JSON.stringify(state.draft)===JSON.stringify(state.published)?'与正式内容一致':'尚未发布');preview.hidden=true}
 form.oninput=()=>dirty=true;form.elements.weatherId.onchange=()=>{collect();selected=Number(form.elements.weatherId.value);showWeather()};
 root.querySelector('[data-preview]').onclick=async()=>{try{const conv=uploader.getConverted();if(conv){preview.src=conv.webpUrl}else preview.src=(await request('weather/scene')).dataUrl;preview.hidden=false}catch(e){status.textContent=e.message}};
 async function run(action){if(busy||!state)return;collect();if(action==='publish'&&dirty){status.textContent='请先保存草稿，再发布。';return}const base64=uploader.getConverted()?.base64||null;if(!await confirmAction(action==='publish'?'发布已保存的气象台草稿？将改变正式页面开放状态、文案和背景。':'保存草稿？不会改变正式页面。')||!isCurrent())return;busy=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='正在处理…';try{await request('weather/'+action,{expectedRevision:state.revision,confirmed:true,...(action==='draft'?{config,...(base64?{sceneBase64:base64}:{})}:{})});if(!isCurrent())return;await load();status.textContent=action==='publish'?'已正式发布并记录审计。':'草稿已保存，尚未发布。'}catch(e){if(isCurrent())status.textContent=e.message+'；请重新读取核对。'}finally{busy=false;if(isCurrent())form.querySelectorAll('button').forEach(b=>b.disabled=false)}}
 form.onsubmit=e=>{e.preventDefault();run('draft')};root.querySelector('[data-publish]').onclick=()=>run('publish');root.querySelector('[data-reload]').onclick=async()=>{if(!dirty||await confirmAction('放弃未保存修改？'))try{await load()}catch(e){status.textContent=e.message}};
 try{await load()}catch(e){if(isCurrent())status.textContent=e.message}
}
