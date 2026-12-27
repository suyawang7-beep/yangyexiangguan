(async()=>{
 const token=sessionStorage.getItem('buzhi-online-token')
 if(!token)return
 try{
  const response=await fetch('/api/winter/live-gacha/sessions',{headers:{Authorization:'Bearer '+token},cache:'no-store'})
  if(!response.ok)return
  const sessions=await response.json()
  if(!Array.isArray(sessions))return
  const link=document.createElement('a')
  link.href='/prank-gacha/index.html'
  link.textContent='福祸相依扭蛋机 · 岛主直播入口'
  link.style.cssText='position:relative;z-index:20;display:block;width:fit-content;max-width:90%;margin:16px auto;padding:10px 18px;border:1px solid #b1a1d7;border-radius:24px;background:#f5efff;color:#443072;font-weight:700;text-align:center'
  const header=document.querySelector('header')
  if(header)header.after(link)
  else document.body.prepend(link)
 }catch{}
})()
