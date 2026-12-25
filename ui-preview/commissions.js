(()=>{'use strict';
const $=id=>document.getElementById(id);
const credential=sessionStorage.getItem('buzhi-online-token')||'';
let busy=false,quiz=null,activePeriod='all';

const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};

function rewardLabel(t){
 const parts=[];
 if((t.rewardType==='coins'||t.rewardType==='both')&&t.rewardCoins>0)parts.push(t.rewardCoins+' 金币');
 if((t.rewardType==='tickets'||t.rewardType==='both')&&t.rewardTickets>0)parts.push(t.rewardTickets+' 张永久扭蛋券');
 return parts.join(' + ')||'奖励待配置';
}

function periodLabel(t){
 if(t.id.startsWith('special:'))return t.period==='week'?'每周特别委托':'限时特别委托';
 return {day:'每日委托',week:'每周委托',once:'一次性委托'}[t.period]||'岛屿委托';
}

function groupOf(t){
 return t.id.startsWith('special:')?'special':(t.period==='week'?'week':'day');
}

async function api(path,body){
 if(credential!==(sessionStorage.getItem('buzhi-online-token')||''))throw Error('登录账号已切换，请刷新');
 const r=await fetch('/api/'+path,{
  method:body?'POST':'GET',
  cache:'no-store',
  headers:{authorization:'Bearer '+credential,...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'请求失败');
 if(credential!==(sessionStorage.getItem('buzhi-online-token')||''))throw Error('登录账号已切换，请刷新');
 return data;
}

async function act(fn,okText='这份委托已记入小岛档案'){
 if(busy)return;
 busy=true;
 document.querySelectorAll('#tasks button,form button').forEach(b=>b.disabled=true);
 try{
  await fn();
  await load();
  $('message').textContent=okText;
 }catch(e){
  $('message').textContent=e.message;
 }finally{
  busy=false;
  document.querySelectorAll('form button').forEach(b=>b.disabled=false);
 }
}

function renderQuota(balances){
 const q=$('quota');
 q.replaceChildren();
 const b=balances||{coins:0,tickets:0};
 const coinSpan=node('span','当前资产：'+b.coins+' 金币　·　');
 q.append(coinSpan);
 if(window.BuzhiTicketUI){
  q.append(window.BuzhiTicketUI.createIcon(18),node('span',' '+b.tickets+' 张永久扭蛋券'));
 }else{
  q.append(node('span',b.tickets+' 张永久扭蛋券'));
 }
}

function applyFilter(){
 document.querySelectorAll('#tasks article').forEach(c=>{
  c.hidden=activePeriod!=='all'&&c.dataset.period!==activePeriod;
 });
}

async function load(){
 const data=await api('commissions');
 renderQuota(data.balances);
 $('tasks').replaceChildren();
 const items=data.items||[];
 if(!items.length){
  $('tasks').append(node('p','当前暂无开放中的委托，请留意岛主公告。'));
  return;
 }
 for(const t of items){
  const card=node('article','');
  card.dataset.period=groupOf(t);
  card.className='commission-slip';
  card.dataset.task=t.id;
  card.dataset.state=t.claimed?'claimed':t.completed?'ready':!t.available?'locked':'open';

  const statusText=t.unavailableReason
   ||(t.claimed?'奖励已领取并记入账本'
   :t.completed?'已完成，点击下方按钮收下奖励'
   :t.submitted?'参与说明审核状态：'+({pending:'待审核',approved:'已通过',rejected:'已驳回，可重新提交'}[t.decision]||t.decision)
   :'等你留下这一段小岛故事');

  card.append(
   node('h2',t.name),
   node('p',periodLabel(t)+' · 奖励 '+rewardLabel(t)),
   node('p',statusText)
  );
  if(t.threshold)card.append(node('p','参与门槛：'+t.threshold));
  if(t.description)card.append(node('p',t.description));

  if(!t.claimed&&t.available&&!t.completed){
   const actionLabel={
    quiz:'开始今日默契试炼',
    diary:'写观察日记',
    greeting:'写下今日海风问候',
    creative:'前往个人中心投稿'
   }[t.id]||(t.id.startsWith('special:')?'提交参与说明':'查看详情');

   const start=node('button',actionLabel);
   start.type='button';
   start.onclick=()=>{
    if(t.id.startsWith('special:')){
     const content=prompt('请填写 15 至 2000 字的真实参与说明，提交岛主审核');
     if(content!==null)act(()=>api('commissions/special',{id:t.id.slice(8),content}),'参与说明已提交，审核通过后可领取奖励');
     return;
    }
    if(t.id==='creative'){location.href='/resident.html';return}
    if(t.id==='diary'){
     $('editor').hidden=false;$('editor-title').textContent=t.name;
     $('diary-form').hidden=false;$('greeting-form').hidden=true;$('quiz-form').hidden=true;
     $('diary').focus();return;
    }
    if(t.id==='greeting'){
     $('editor').hidden=false;$('editor-title').textContent=t.name;
     $('greeting-form').hidden=false;$('diary-form').hidden=true;$('quiz-form').hidden=true;
     $('greeting').focus();return;
    }
    if(t.id==='quiz'){
     act(async()=>{
      quiz=await api('quiz');
      $('editor').hidden=false;$('editor-title').textContent='今日五道默契题（答对至少 3 题）';
      $('diary-form').hidden=true;$('greeting-form').hidden=true;$('quiz-form').hidden=false;
      $('questions').replaceChildren();
      for(const q of quiz.questions){
       const f=node('fieldset','');
       f.append(node('legend',q.prompt));
       for(const o of q.options){
        const label=node('label',''),input=document.createElement('input');
        input.type='radio';input.name=q.id;input.value=o.id;input.required=true;
        label.append(input,document.createTextNode(o.text));
        f.append(label);
       }
       $('questions').append(f);
      }
     },'已展开今日默契题');
    }
   };
   card.append(start);
  }

  const claim=node('button',t.claimed?'已领取':'领取奖励');
  claim.type='button';
  claim.disabled=t.claimed||!t.available||!t.completed;
  claim.onclick=()=>act(()=>api('commissions/claim',{taskId:t.id}),'奖励已到账：'+rewardLabel(t));
  card.append(claim);
  $('tasks').append(card);
 }
 applyFilter();
}

document.querySelectorAll('#task-filters button[data-period]').forEach(button=>{
 button.onclick=()=>{
  activePeriod=button.dataset.period;
  document.querySelectorAll('#task-filters button[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  applyFilter();
 };
});

$('diary-form').onsubmit=e=>{
 e.preventDefault();
 act(async()=>{
  await api('commissions/diary',{content:$('diary').value});
  $('diary-form').hidden=true;$('editor').hidden=true;$('diary').value='';
 },'本周观察日记已记录，现在可以领取 1 张永久扭蛋券啦');
};

$('greeting-form').onsubmit=e=>{
 e.preventDefault();
 act(async()=>{
  await api('commissions/greeting',{content:$('greeting').value});
  $('greeting-form').hidden=true;$('editor').hidden=true;$('greeting').value='';
 },'今日海风问候已记录，现在可以领取奖励啦');
};

$('quiz-form').onsubmit=e=>{
 e.preventDefault();
 act(async()=>{
  const form=new FormData(e.target);
  const out=await api('quiz/submit',{date:quiz.date,answers:quiz.questions.map(q=>({questionId:q.id,optionId:form.get(q.id)}))});
  $('quiz-form').hidden=true;$('editor').hidden=true;
  alert('答对 '+out.score+' 题。'+(out.passed?'已达标，现在可点击「领取奖励」收下 5 金币！':'需答对至少 3 题，可重试。'));
 },'答题结果已记录');
};

if(!credential){
 $('message').replaceChildren(document.createTextNode('请先'),Object.assign(document.createElement('a'),{href:'/passport.html',textContent:'登录岛民通行证'}));
 return;
}
(window.BuzhiTicketUI?window.BuzhiTicketUI.load():Promise.resolve()).then(()=>load()).then(()=>$('message').textContent='今天的小岛，也有新的小事等你完成').catch(e=>$('message').textContent=e.message);
})();
