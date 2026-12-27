function nightStage(host){
 host.innerHTML='<div class="theater prank"><div class="prank-tint"></div><div class="crank-mask"></div><canvas width="1672" height="941" aria-hidden="true"></canvas><div class="marquee"></div><div class="prank-title">福祸相依<span>直播特别款</span></div><div class="prank-sticker"><b>✷</b> 肥啾恶作剧部</div><div class="reveal"></div></div>';
 const el=host.firstChild,ctx=el.querySelector('canvas').getContext('2d'),out=el.querySelector('.reveal'),label=el.querySelector('.marquee'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const colors=['#b5bcf7','#ddc5ee','#a9d8ed','#f5d6b2','#c3d8fa','#f3cfe0'];
 const keys=['bird','cat','lighthouse','tree','house','star','zhizhi','caicai','prince'];
 const toys=keys.map(k=>{const i=new Image();i.src='gacha-toys/'+k+'.png';return i});
 const balls=Array.from({length:12},(_,i)=>({x:570+(i%6)*100+(i>=6?12:0),y:510-Math.floor(i/6)*104,vx:0,vy:0,a:i*.13,r:49+(i%3)*1.5,c:colors[i%6],i}));
 function draw(b,scale=1){
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(scale,scale);ctx.rotate(b.a);const r=b.r;
  const g=ctx.createRadialGradient(-r*.32,-r*.38,3,0,0,r);
  g.addColorStop(0,'#f8fbff');g.addColorStop(.56,b.c+'ce');g.addColorStop(.82,'#edf5ffca');g.addColorStop(1,'#ffffffed');
  ctx.beginPath();ctx.arc(0,0,r,0,7);ctx.fillStyle=g;ctx.shadowColor='#466a964a';ctx.shadowBlur=7;ctx.fill();ctx.shadowBlur=0;ctx.clip();
  const toy=toys[b.i%toys.length];
  if(toy?.complete&&toy.naturalWidth){ctx.globalAlpha=.53;ctx.filter='blur(2.3px) saturate(.67)';ctx.drawImage(toy,-r*.7,-r*.67,r*1.4,r*1.4);ctx.filter='none';ctx.globalAlpha=1}
  const frost=ctx.createRadialGradient(0,0,r*.28,0,0,r);frost.addColorStop(0,'#fff1');frost.addColorStop(.7,'#fff2');frost.addColorStop(1,'#fff9');ctx.fillStyle=frost;ctx.fillRect(-r,-r,r*2,r*2);
  ctx.beginPath();ctx.arc(0,0,r-1.5,0,7);ctx.strokeStyle='#fffe';ctx.lineWidth=2.1;ctx.stroke();
  ctx.beginPath();ctx.ellipse(-r*.27,-r*.64,r*.14,r*.045,-.42,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.beginPath();ctx.ellipse(r*.22,r*.82,r*.10,r*.035,-.15,0,7);ctx.fill();ctx.restore()
 }
 function step(dt,t){
  for(const b of balls){
   if(t>=0&&t<1.8){b.vx+=Math.sin(b.y*.022+t*8)*dt*880;b.vy+=(b.y>420?-1850:0)*dt}
   b.vy+=860*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.a+=b.vx*dt/76;
  }
  for(let k=0;k<5;k++)balls.forEach((b,i)=>{
   for(const a of balls.slice(0,i)){
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.01,D=b.r+a.r;if(d>=D)continue;
    const x=dx/d,y=dy/d,p=(D-d)/2,v=Math.min(0,(b.vx-a.vx)*x+(b.vy-a.vy)*y)*.81;
    b.x+=x*p;a.x-=x*p;b.y+=y*p;a.y-=y*p;b.vx-=x*v;b.vy-=y*v;a.vx+=x*v;a.vy+=y*v
   }
   if(b.x<523+b.r||b.x>1124-b.r){b.x=Math.max(523+b.r,Math.min(1124-b.r,b.x));b.vx*=-.65}
   if(b.y>566-b.r){b.y=566-b.r;b.vy=-Math.abs(b.vy)*.55;b.vx*=.94}
   if(b.y<257+b.r){b.y=257+b.r;b.vy=Math.abs(b.vy)*.6}
  })
 }
 function crank(t){
  ctx.save();ctx.translate(822,682);
  const angle=t>=0&&t<1.6&&!reduced?Math.PI*(1-Math.cos(Math.PI*t/1.6)):0;
  const plate=ctx.createRadialGradient(-23,-24,3,0,0,72);plate.addColorStop(0,'#fff9fa');plate.addColorStop(1,'#ded5e8');
  ctx.fillStyle=plate;ctx.beginPath();ctx.arc(0,0,71,0,7);ctx.fill();ctx.strokeStyle='#8e96b9';ctx.lineWidth=2;ctx.stroke();
  ctx.rotate(angle);ctx.shadowColor='#465e8270';ctx.shadowBlur=6;ctx.shadowOffsetX=3;ctx.shadowOffsetY=5;
  const shaft=ctx.createLinearGradient(-11,0,11,0);['#d2cada','#fff8fc','#e4dce6'].forEach((c,i)=>shaft.addColorStop(i/2,c));
  ctx.fillStyle=shaft;ctx.beginPath();ctx.roundRect(-10,0,20,119,10);ctx.fill();
  ctx.fillStyle=plate;ctx.beginPath();ctx.arc(0,0,24,0,7);ctx.fill();
  const knob=ctx.createRadialGradient(-8,110,2,0,120,27);knob.addColorStop(0,'#fff3ec');knob.addColorStop(.24,'#ecacbd');knob.addColorStop(1,'#9976bc');
  ctx.fillStyle=knob;ctx.beginPath();ctx.arc(0,120,25,0,7);ctx.fill();ctx.restore()
 }
 let elapsed=0,last=0,active=null,shown=false,raf=0;
 function frame(ms){
  const dt=Math.max(0,Math.min(.045,(ms-last)/1000));last=ms;
  if(active)elapsed+=dt;
  const t=active?elapsed:-1;
  ctx.clearRect(0,0,1672,941);
  if(!reduced)for(let n=0;n<3;n++)step(dt/3,t);
  balls.forEach((b,i)=>draw(t<0&&!reduced?{...b,y:b.y-2-2*Math.sin(ms/630+i*.8),a:b.a+.045*Math.sin(ms/950+i)}:b));crank(t);
  if(t>=0&&t<2.5&&!reduced){
   ctx.save();ctx.globalCompositeOperation='screen';
   const glow=ctx.createLinearGradient(0,217,0,390);glow.addColorStop(0,'rgba(243,196,255,'+(.2+.13*Math.sin(t*13))+')');glow.addColorStop(1,'#f5caff00');ctx.fillStyle=glow;ctx.fillRect(530,242,594,180);ctx.restore()
  }
  if(t>=2.13&&t<3.05){const f=reduced?1:Math.min(1,(t-2.13)*2.1);draw({x:1020,y:676+f*63,a:f*3,c:'#e7d1fa',r:56,i:8},.5+f*.7)}
  if(t>=3.05&&!shown){shown=true;active.onReveal?.();out.innerHTML=active.html;el.classList.add('won');label.textContent=active.demo?'排练试抽 · 不发奖':'冬日庆典 · 结果展示'}
  if(active&&t>=3.05+active.sec){reset();return}
  if(active||!reduced)raf=requestAnimationFrame(frame)
 }
 function reset(){cancelAnimationFrame(raf);active=null;shown=false;out.innerHTML='';label.textContent='冬日庆典 · 扭蛋直播';el.classList.remove('won');frame(performance.now())}
 for(let i=0;i<150;i++)step(.012,-1);
 reset();Promise.all(toys.map(i=>i.decode().catch(()=>{}))).then(()=>{if(reduced&&!active&&el.isConnected)frame(performance.now())});
 return {play(d){reset();cancelAnimationFrame(raf);active=d;elapsed=0;label.textContent=d.demo?'排练试抽 · 不发奖':'冬日庆典 · 开奖中';balls.forEach(b=>{b.vx=Math.random()*840-420;b.vy=-Math.random()*720});frame(performance.now())},reset,destroy(){cancelAnimationFrame(raf);host.innerHTML=''}}
}
