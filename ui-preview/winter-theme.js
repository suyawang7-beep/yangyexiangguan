(()=>{
 const el=id=>document.getElementById(id);
 let live,busy=false,tick,deadline;
 async function call(path,body){
 const headers={};if(body){const t=sessionStorage.getItem('buzhi-online-token');if(!t)throw Error('请先登录岛民账号');headers.Authorization='Bearer '+t;headers['Content-Type']='application/json'}
 const r=await fetch('/api/winter/'+path,{method:body?'POST':'GET',headers,cache:'no-store',redirect:'error',...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'操作未完成');return data
 }
 function tree(stage){
 const crystals=Array.from({length:stage*3},(_,i)=>{const x=32+(i*97)%300,y=12+i*33%90;
 return `<path d="M${x} ${y}l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#fff7" stroke="#fffe" stroke-width=".7"/>`}).join('');
 const branches=Array.from({length:stage+1},(_,i)=>[-1,1].map(d=>`<g transform="translate(180 ${138-i*22}) scale(${d*(1-.12*i)} 1)"><path d="M0 0Q47 -9 75 -42M36 -13Q55 -16 83 -15M50 -23L55 -42" stroke="#d8ebff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M68 -34v12" stroke="white"/><path d="M68 -23l5 7-5 7-5-7Z" fill="#f2dce98a" stroke="white"/></g>`).join('')).join('');
 return `<svg viewBox="0 0 360 168" role="img" aria-label="冬日许愿树"><path d="M0 154Q60 132 160 150T360 150V170H0" fill="#f8f5ee"/><path d="M180 154V${110-stage*22}" stroke="#f8f5ee" stroke-width="6" stroke-linecap="round"/>${branches}${crystals}<path d="M50 41a16 16 0 1 0 22 18Q49 64 50 41" fill="#f8f5ee"/></svg>`
 }
 function update(s){
 live=s;document.documentElement.classList.toggle('winter-on',!!s.active);
 if(!s.fx)el('winter-crystals')?.remove();
 if(!s.active){el('winter-entry')?.remove();el('winter-panel')?.remove();return}
 if(s.fx&&!el('winter-crystals')){
 const sky=document.createElement('div');sky.id='winter-crystals';sky.setAttribute('aria-hidden','true');
 for(let i=0;i<27;i++){const star=document.createElement('i');star.style.cssText=`left:${(i*53+3)%99}%;top:${(i*31+6)%98}%;--s:${8+i%5*4}px;animation-delay:-${i%9}s`;sky.append(star)}
 document.body.append(sky)}
 if(document.body.dataset.page!=='home')return;
 if(!el('winter-entry')){
 const open=document.createElement('button');open.id='winter-entry';open.textContent='✧ 冬日星愿';
 const box=document.createElement('dialog');box.id='winter-panel';box.setAttribute('aria-label','冬日星愿');
 box.innerHTML=`<div class="w-row"><h2>冬日星愿</h2><button id="w-close">关闭</button></div><div class="w-art"></div><p id="w-growth"></p>
 <textarea maxlength="100" placeholder="写一份愿望，审核通过后匿名挂上树" aria-label="新年愿望"></textarea>
 <div class="w-row"><button id="w-send">挂上愿望</button><button id="w-sign">今日签到</button></div>
 <p role="status" id="w-out"></p><p id="w-prizes"></p><button id="w-roll">使用 1 张扭蛋券</button><h3>岛民的心愿</h3><div id="w-list"></div>`;
 document.body.append(open,box);open.onclick=()=>box.showModal();el('w-close').onclick=()=>box.close();
 async function act(path,body,format){
 if(busy)return;busy=true;const out=el('w-out');out.textContent='正在提交…';
 try{const r=await call(path,body);out.textContent=format(r)}catch(e){out.textContent=e.message}finally{busy=false}
 }
 el('w-send').onclick=()=>act('wish',{message:box.querySelector('textarea').value},()=>{box.querySelector('textarea').value='';return '愿望已提交，等待审核。'});
 el('w-sign').onclick=()=>act('stamp',{},r=>r.already?'今天已经盖过章啦。':`签到成功，获得 ${r.coins} 金币和 ${r.tickets} 张扭蛋券。`);
 el('w-roll').onclick=()=>{const pool=live.pool;act('roll',{requestId:crypto.randomUUID(),revision:live.revision},r=>'获得了 '+(pool.find(p=>p.id===r.id)?.name||r.id))};
 }
 el('winter-panel').querySelector('.w-art').innerHTML=tree(s.stage);
 el('w-growth').textContent=`${['幼苗','展枝','挂愿','繁星'][s.stage-1]} · 已挂上 ${s.count} 份愿望`;
 el('w-roll').disabled=!s.pool.length;
 el('w-prizes').textContent=s.pool.map(x=>x.name+' '+x.weight/100+'%').join('　')||'扭蛋机准备中';
 el('w-list').replaceChildren(...s.wishes.map(w=>{const p=document.createElement('p');p.textContent=w.message;return p}))
 }
 async function sync(){
 clearTimeout(tick);let delay=60000;
 try{const s=await call('festival');update(s);clearTimeout(deadline);
 const remain=Date.parse(s.active?s.end:s.start)-Date.parse(s.serverTime);
 if(remain>0)delay=Math.min(delay,remain+50);
 if(s.active)deadline=setTimeout(()=>update({active:false}),Math.max(0,Math.min(remain,125000)))
 }catch{}finally{tick=setTimeout(sync,delay)}
 }
 sync();
})();
