import {mountLiveGacha} from './live-gacha.js';
import {mountFestival} from './festival.js';
import {mountModulesManagement} from './modules-management.js';
import {mountWeatherManagement} from './weather-management.js';
import {mountSouvenirManagement} from './souvenir-management.js';
import {mountCommissionManagement} from './commission-management.js';
import {mountTitleManagement} from './title-management.js';
import {mountOcBindings} from './oc-bindings.js';
import {mountGachaPoolManagement} from './gacha-pool-management.js';
import {mountOperations} from './operations.js';
import {connectAdmin} from './adapter.js';
const $=s=>document.querySelector(s),escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let operations=null,operationsNode=null,operationRoute=null;
let dashboard=null;
let token='',data=null,config=null,fusion=null,assets=[],page='overview',loading=false,generation=0;
const api=connectAdmin(()=>token);
const modules=[['overview','◈','管理总览'],['modules','⊞','模块开放管理'],['winter','❄','冬日庆典管理'],['live-gacha','✧','福祸相依扭蛋机'],['gacha-pool','◎','扭蛋奖池管理'],['commissions','⚑','海风委托簿'],['cards','▤','卡牌与卡池'],['residents','♧','岛民管理'],['oc-bindings','✦','OC归属与头像'],['activity','⚑','活动与内容'],['assets','▧','素材管理'],['souvenirs','◇','纪念品素材'],['weather','☁','气象台管理'],['titles','♧','岛民称号'],['fusion','✧','融卡历史归档'],['safety','≋','记录与安全']];
const legacy={cards:[['cards','卡牌资料'],['characters','OC人物关联']],residents:[['users','全部岛民'],['user-details','岛民详情与流水'],['coins','金币寄送与历史'],['members','认证审核'],['account-recovery','账号找回审核'],['recovery','查找与找回'],['visitors','游客管理'],['residents','居民物语与创作']],activity:[['office','事务所开放设置'],['activity','总活动时间'],['codes','兑换码与临时委托'],['code-statistics','兑换统计'],['announcements','公告草稿与发布'],['island-mail','信箱及物品寄送'],['messages','留言'],['quiz-results','默契小测记录'],['task-writings','文字任务']],assets:[['assets','素材上传及恢复'],['asset-check','素材检查']],safety:[['audit','完整审计'],['backups','备份与导出'],['site-maintenance','维护模式'],['visual','视效管理'],['test-cleanup','测试记录清理']]};
function links(name){return '<section class="panel"><h2>选择要办理的事项</h2><p>点击后展开对应操作，每次只显示一项。</p><div class="integration-links">'+(legacy[name]||[]).map(([route,title])=>'<button type="button" data-operation="'+route+'">'+escape(title)+'</button>').join('')+'</div></section>';}
const groupFor=route=>Object.entries(legacy).find(([,items])=>items.some(([r])=>r===route))?.[0]||(['assets','asset-check'].includes(route)?'assets':null);
async function ensureOperations(){if(operations)return;const g=generation;const r=await fetch('/admin/v2/operations.html',{cache:'no-store'});if(!r.ok)throw Error('运营表单加载失败');const markup=await r.text();if(g!==generation)return;const root=document.createElement('div');root.className='legacy-operations';const mounted=await mountOperations({root,markup,request:api.request,getToken:()=>token,confirmAction:confirmChange,promptAction:promptChange,onNavigate:openOperation});if(g!==generation){mounted.dispose();return;}operationsNode=root;operations=mounted;}
function openOperation(route){const group=groupFor(route);if(group&&group!==page){page=group;operationRoute=route;render();}else{operationRoute=route;operations.show(route);operationsNode.hidden=false;operationsNode.scrollIntoView({block:'start',behavior:'auto'});}}
function promptChange(message){return new Promise(resolve=>{const d=document.createElement('dialog'),p=document.createElement('p'),input=document.createElement('input'),ok=document.createElement('button'),cancel=document.createElement('button');p.textContent=message;input.setAttribute('aria-label','确认文字');ok.textContent='确认执行';cancel.textContent='取消';let value=null;ok.onclick=()=>{value=input.value;d.close();};cancel.onclick=()=>d.close();d.onclose=()=>{d.remove();resolve(value);};d.append(p,input,cancel,ok);document.body.append(d);d.showModal();input.focus();});}

function managementContext(root){
 const currentGeneration=generation,currentPage=page;
 const isCurrent=()=>currentGeneration===generation&&currentPage===page&&root.isConnected;
 return {root,isCurrent,confirmAction:confirmChange,request:async(path,body)=>{
  if(!isCurrent())throw Error('管理会话已结束');
  const response=await api.request(path,body);
  if(!isCurrent())throw Error('管理会话已结束');
  return response;
 }};
}

function table(headers,rows){return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>'<th>'+escape(h)+'</th>').join('')}</tr></thead><tbody>${rows.length?rows.map(row=>'<tr>'+row.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join(''):`<tr><td colspan="${headers.length}">暂无记录</td></tr>`}</tbody></table></div>`;}
function status(text,bad=false){const el=$('#operation-status');if(el){el.textContent=text;el.classList.toggle('error',bad);}}
function field(label,name,value,type='text'){return `<label>${label}<input name="${name}" type="${type}" ${type==='datetime-local'?'step="0.001"':''} value="${escape(value)}"></label>`;}
const featureNames={pool:'卡池抽卡',office:'岛民事务所 · 海风委托簿',fusion:'羽翼融卡工坊（已下线）'};
function featureForm(id){const f=config.features[id];return `<form class="panel integration-form" data-feature="${id}"><h2>${featureNames[id]}</h2><p>配置来源：${f.source==='activity'?'继承总活动':'独立配置'} · 时间均为北京时间</p><label><input name="enabled" type="checkbox" ${f.enabled?'checked':''}> 允许开放（同时受起止时间约束）</label>${field('开放时间；留空不限制','startsAt',localTime(f.startsAt),'datetime-local')}${field('关闭时间；留空不限制','endsAt',localTime(f.endsAt),'datetime-local')}<button class="primary" type="submit">确认并保存独立设置</button></form>`;}
function localTime(v){return v?new Date(Date.parse(v)+8*3600000).toISOString().slice(0,23):'';}
function iso(v){return v?new Date((v.length===16?v+':00':v)+'+08:00').toISOString():null;}
function render(){
 if(!data)return;const title=modules.find(m=>m[0]===page)[2];$('#breadcrumb').textContent=title;$('#navigation').innerHTML=modules.map(([id,icon,label])=>`<button data-nav="${id}" ${page===id?'aria-current="page"':''}><span>${icon}</span>${label}</button>`).join('');let body='';
 if(page==='overview'){const o=data.overview;body='<div class="stats">'+[['岛民总数',o.users],['抽卡记录',o.draws],['未兑换任务码',o.codesUnused],['已发布公告',o.announcementsPublished],['流通金币余额',dashboard.coinsTotal]].map(([label,n])=>`<section class="stat"><span>${label}</span><strong>${escape(n??'数据暂不可用')}</strong></section>`).join('')+'</div><section class="panel"><h2>真实运营状态与待办</h2><p>维护：'+(dashboard.maintenance.enabled?'开启':'关闭')+' · 卡池：'+escape(dashboard.features.pool.phase)+' · 事务所：'+escape(dashboard.features.office.phase)+'</p><div class="integration-links"><button data-operation="members">待认证 '+dashboard.pending.memberships+'</button><button data-operation="account-recovery">待找回审核 '+dashboard.pending.recovery+'</button><button data-operation="residents">待作品审核 '+dashboard.pending.works+'</button></div></section><section class="panel"><h2>一套真实运营系统</h2><p>卡牌资料、卡池和事务所开关可在新控制台直接编辑。运营功能已迁入当前控制台，共用本次登录。日活趋势尚未接入，不展示示例统计。</p><p>当前代码版本：<code>'+escape(data.buildRevision)+'</code></p></section>'+links('activity');}
 if(page==='cards')body=`<section class="panel"><h2>真实卡牌目录 · ${config.cards.length} 项</h2><input id="card-search" type="search" aria-label="搜索卡牌" placeholder="搜索编号或卡名"><div id="cards-table"></div></section><form id="card-editor" class="panel integration-form"><h2>编辑卡牌资料</h2><label>卡牌<select id="edit-card" name="cardId">${config.cards.map(c=>`<option value="${escape(c.id)}">${escape(c.id+' · '+c.name)}</option>`).join('')}</select></label>${field('卡名','name','')}<label>卡片故事<textarea name="story" maxlength="3000"></textarea></label><label>稀有度<select name="rarity">${['UR','SSR','SR','R','N'].map(v=>'<option>'+v+'</option>').join('')}</select></label>${['ocId','ocId2'].map((name,i)=>`<label>关联人物${i+1}<select name="${name}"><option value="">不关联</option>${config.characters.map(c=>`<option value="${escape(c.id)}">${escape(c.name)}</option>`).join('')}</select></label>`).join('')}<p>更改稀有度会影响原卡池参与范围；不会更改历史抽卡记录。卡面更换请使用下方原素材管理入口。</p><button class="primary" type="submit">确认并保存卡牌资料</button></form>`+links('cards');
 if(page==='residents')body='<section class="panel"><h2>最近岛民资料</h2><p>最多100条，非全库总数。金币按原接口单位展示。</p>'+table(['编号','昵称','身份','金币','任务数','抽卡记录数'],data.residents.items.map(u=>[u.id,u.nickname,u.status,u.coins,u.tasks,u.draws]))+'</section>'+links('residents');
 if(page==='modules')body='<section class="panel" id="modules-management"></section>';
 if(page==='activity')body='<div class="integration-grid">'+featureForm('pool')+featureForm('office')+'</div>'+links('activity');
 if(page==='fusion')body='<section class="panel"><h2>旧融卡玩法已关闭（历史归档只读）</h2><p>旧融卡工坊、旧融卡入口与新融卡操作均已下线，系统不再发放融卡次数。岛民历史卡片、融合结果与记录完整保留，可按昵称或编号只读查询。</p><form id="quota-search" class="toolbar"><label>昵称或BZI编号<input name="q" required minlength="2" placeholder="输入岛民昵称或BZI编号"></label><button type="submit">查询历史记录</button></form><p id="quota-status" role="status"></p><div id="quota-results"></div></section>';

 if(page==='commissions')body='<section class="panel" id="commission-management"></section>';
 if(page==='live-gacha')body='<section class="panel" id="live-gacha-admin"></section>';
 if(page==='winter')body='<section class="panel" id="winter-root"></section>';
 if(page==='gacha-pool')body='<section class="panel" id="gacha-pool-management"></section>';
 if(page==='weather')body='<section class="panel" id="weather-management"></section>';
 if(page==='souvenirs')body='<section class="panel" id="souvenir-management"></section>';
 if(page==='titles')body='<section class="panel" id="title-management"></section>';
 if(page==='oc-bindings')body='<section class="panel" id="oc-bindings-management"></section>';
 if(page==='assets')body=links('assets');
 if(page==='safety')body='<section class="panel"><h2>最近管理员审计</h2><p>最多100条；详细内容及备份通过原入口查询。</p>'+table(['编号','操作','时间'],data.audit.items.map(a=>[a.id,a.action,a.created_at]))+'</section>'+links('safety');
 if(operationsNode)operationsNode.remove();
 $('#content').innerHTML=`<div class="page-heading"><div><p class="eyebrow">海岛控制台</p><h1>${title}</h1><p>原服务端 · 真实运营数据</p></div><button id="refresh-data">重新读取</button></div><p id="operation-status" role="status" aria-live="polite"></p>`+body;
 if(operationsNode){$('#content').append(operationsNode);const route=operationRoute;operationsNode.hidden=!route;if(route)operations.show(route);}
 $('#content').onclick=e=>{const button=e.target.closest('[data-operation]');if(button){e.preventDefault();openOperation(button.dataset.operation);}};
 if(page==='modules')mountModulesManagement(managementContext($('#modules-management')));
 if(page==='commissions')mountCommissionManagement(managementContext($('#commission-management')));
 if(page==='live-gacha')mountLiveGacha(managementContext($('#live-gacha-admin')));
 if(page==='winter')mountFestival(managementContext($('#winter-root')));
 if(page==='gacha-pool')mountGachaPoolManagement(managementContext($('#gacha-pool-management')));
 if(page==='weather')mountWeatherManagement(managementContext($('#weather-management')));
 if(page==='souvenirs')mountSouvenirManagement(managementContext($('#souvenir-management')));
 if(page==='titles')mountTitleManagement(managementContext($('#title-management')));
 if(page==='oc-bindings')mountOcBindings(managementContext($('#oc-bindings-management')));
 if(page==='fusion')$('#quota-search').onsubmit=searchQuota;
 $('#refresh-data').onclick=refresh;if(page==='cards'){$('#card-search').oninput=renderCards;renderCards();$('#edit-card').onchange=fillCard;fillCard();$('#card-editor').onsubmit=saveCard;}
 if(page==='activity')document.querySelectorAll('[data-feature]').forEach(f=>f.onsubmit=saveFeature);
}

let quotaQueryGeneration=0;
async function searchQuota(e){e?.preventDefault();const input=$('#quota-search input').value.trim(),g=generation,query=++quotaQueryGeneration;$('#quota-status').textContent='正在读取历史记录…';try{const result=await api.request('fusion/quotas?q='+encodeURIComponent(input));if(g!==generation||query!==quotaQueryGeneration||page!=='fusion')return;$('#quota-status').textContent='匹配 '+result.items.length+' 位岛民（只读归档）';$('#quota-results').replaceChildren();for(const item of result.items){const box=document.createElement('section');box.className='panel';const name=document.createElement('h3');name.textContent=item.nickname+' · '+item.id;const history=document.createElement('div');history.innerHTML=table(['历史融卡时间','材料一','材料二','结果','稀有度'],item.recentFusions.map(r=>[r.at,r.first,r.second,r.result,r.rarity]));const grantHistory=document.createElement('div'),historyButton=document.createElement('button');historyButton.type='button';historyButton.textContent='查看历史补发记录（只读）';historyButton.onclick=async()=>{try{const r=await api.request('fusion/grants?userId='+encodeURIComponent(item.id));if(g!==generation||page!=='fusion')return;grantHistory.innerHTML=table(['时间','数量','原因','管理员','有效日期'],r.items.map(x=>[x.createdAt,x.amount,x.reason,x.actor,x.day]));}catch(err){status(err.message,true);}};box.append(name,history,historyButton,grantHistory);$('#quota-results').append(box);}}catch(err){if(g===generation&&page==='fusion')$('#quota-status').textContent=err.message;}}

function renderCards(){const q=$('#card-search').value.trim().toLowerCase();$('#cards-table').innerHTML=table(['编号','卡名','稀有度','目录状态'],config.cards.filter(c=>String(c.id+' '+c.name).toLowerCase().includes(q)).map(c=>[c.id,c.name,c.rarity,c.unreleased?'未公开':'已公开（开放另受活动限制）']));}
function fillCard(){const f=$('#card-editor'),c=config.cards.find(c=>c.id===f.elements.cardId.value);for(const k of ['name','story','rarity','ocId','ocId2'])f.elements[k].value=c[k]||'';}
let confirming=false;
function confirmChange(message){return new Promise(resolve=>{if(confirming){resolve(false);return;}confirming=true;const d=document.createElement('dialog'),p=document.createElement('p'),ok=document.createElement('button'),cancel=document.createElement('button');p.textContent=message;ok.textContent='确认修改';ok.className='primary';cancel.textContent='取消';d.setAttribute('aria-label','确认管理操作');d.append(p,cancel,ok);document.body.append(d);let result=false;ok.onclick=()=>{result=true;d.close();};cancel.onclick=()=>d.close();d.onclose=()=>{confirming=false;d.remove();resolve(result);};d.showModal();cancel.focus();});}
async function commit(action,payload,message){if(loading)return;const g=generation,revision=config.revision;if(!await confirmChange(message)||g!==generation)return;loading=true;document.querySelectorAll('#content button').forEach(b=>b.disabled=true);try{const next=await api.save({action,payload,expectedRevision:revision,confirmed:true});if(g!==generation)return;config=next;render();status('已保存并由服务端确认。');}catch(e){if(g===generation)status(e.message+'；请重新读取配置后再提交。',true);}finally{loading=false;document.querySelectorAll('#content button').forEach(b=>b.disabled=false);}}
function saveCard(e){e.preventDefault();const f=e.currentTarget,payload=Object.fromEntries(new FormData(f));commit('card',payload,'确认保存 '+payload.cardId+' 的卡名、故事、稀有度及关联人物？');}
function saveFeature(e){e.preventDefault();const f=e.currentTarget;try{const payload={feature:f.dataset.feature,enabled:f.elements.enabled.checked,startsAt:iso(f.elements.startsAt.value),endsAt:iso(f.elements.endsAt.value)};commit('feature',payload,'确认修改'+featureNames[payload.feature]+'的独立开关与北京时间范围？');}catch(err){status(err.message,true);}}
function logout(message='已退出。'){generation++;operations?.dispose();operations=null;operationsNode=null;operationRoute=null;document.querySelectorAll('dialog').forEach(d=>d.close());token='';data=null;config=null;fusion=null;assets=[];$('#admin-token').value='';$('#content').replaceChildren();$('#app').hidden=true;$('#login-screen').hidden=false;$('#login-message').textContent=message;}
async function refresh(){if(loading)return;loading=true;const g=generation;try{const [d,c,f,a,ds]=await Promise.all([api.load(),api.config(),api.fusion(),api.assets(),api.status()]);if(g!==generation)return;data=AdminModel.validate(d);dashboard=ds;config=c;fusion=f;assets=a;await ensureOperations();if(g!==generation)return;render();}catch(e){if(g===generation)logout(e.message);}finally{loading=false;}}
$('#admin-login').onsubmit=async e=>{e.preventDefault();if(loading)return;token=$('#admin-token').value.trim();$('#admin-token').value='';$('#login-message').textContent='正在验证管理员身份…';await refresh();if(data){$('#login-screen').hidden=true;$('#app').hidden=false;$('#login-message').textContent='';}};
$('#navigation').onclick=e=>{const b=e.target.closest('[data-nav]');if(!b||!data||loading)return;page=b.dataset.nav;operationRoute=null;refresh();document.body.classList.remove('menu-open');$('#mobile-menu').setAttribute('aria-expanded','false');$('#content').focus();};
$('#logout').onclick=()=>logout();$('#mobile-menu').onclick=()=>{const open=document.body.classList.toggle('menu-open');$('#mobile-menu').setAttribute('aria-expanded',String(open));};$('#close-menu').onclick=()=>{document.body.classList.remove('menu-open');$('#mobile-menu').setAttribute('aria-expanded','false');};document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#close-menu').click();});
