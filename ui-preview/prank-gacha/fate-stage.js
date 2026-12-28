/* 不吱岛 | 只播报已确定的结果。此脚本与 fate-show.html 同目录。 */
(function(){
 const url=new URL('fate-show.html',document.currentScript.src);
 const kinds=['fortune','absurd','trick','destiny'];
 function normalize(d){
   const box=document.createElement('template');
   if(typeof d.html==='string')box.innerHTML=d.html;
   const find=x=>box.content.querySelector(x);
   const title=String(d.title||find('h3')?.textContent||'').trim();
   const tag=find('.category')?.textContent||'';
   let index=kinds.indexOf(d.fx);
   if(index<0)index=/无厘头/.test(tag)?1:/整活/.test(tag)?2:/特殊/.test(tag)?3:0;
   let image='';
   try{const raw=d.image||find('img')?.getAttribute('src');
     if(raw){const u=new URL(raw,document.baseURI);
       if(['http:','https:','blob:'].includes(u.protocol)||u.protocol==='file:'&&location.protocol==='file:'||/^data:image\/(png|jpeg|webp);base64,/i.test(raw))image=u.href;
     }
   }catch{}
   return {title,index,image,caption:String(d.caption||''),name:String(d.name||'神秘岛民'),demo:!!d.demo,rarity:['N','R','SR','SSR','UR'].includes(d.rarity)?d.rarity:'',quick:!!d.quick};
 }
 window.nightStage=function(host){
   const f=document.createElement('iframe');f.title='福祸相依 · 命运揭晓';
   f.style.cssText='display:block;border:0;width:100%;aspect-ratio:16/9;'+(host===document.body?'width:100vw;height:100dvh;':'');
   let ready=false,live=true,pending=null,timer,deadline=0;
   function reset(){clearTimeout(timer);pending=null;if(ready&&live)f.contentWindow.stopShow()}
   function start(){
     if(!pending||!live||!ready)return;
     if(deadline<=Date.now())return reset();
     if(deadline-Date.now()<1200)pending.quick=true;
     f.contentWindow.runShow(pending);timer=setTimeout(reset,deadline-Date.now());
   }
   f.onload=()=>{if(!live)return;ready=typeof f.contentWindow.runShow==='function';start()};
   f.src=url.href;host.replaceChildren(f);
   return {play(d){
     if(!live||!d)return;reset();const event=normalize(d);
     if(!event.title)return;
     pending=event;deadline=(Number(d.start)||Date.now())+3160+Math.max(1,Number(d.sec)||8)*1000;
     start()
   },reset,skip(){if(pending){pending.quick=true;if(ready)f.contentWindow.jump()}},
   destroy(){reset();live=false;f.onload=null;f.remove()}};
 }
})();
