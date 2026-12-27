/* Preload autocarro a saltar, rodas a girar. Backup antes: backup-transit-20261227-0506. Anterior em backup-transit-20261227-0501. */
(function(){try{
document.querySelectorAll('#transit-loading,#loading,#splash,#preload').forEach(function(el){el.remove();});
var inicio=Date.now();var DURACAO=5000;
var ecra=document.createElement('div');ecra.id='transit-loading';
ecra.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:system-ui;text-align:center;padding:24px;transition:opacity .45s';
ecra.innerHTML='<style>'+
'@keyframes transit-saltar{0%,100%{transform:translateY(0) rotate(-2deg)}30%{transform:translateY(-30px) rotate(3deg)}55%{transform:translateY(0) scaleY(.94)}70%{transform:translateY(-16px) rotate(-3deg)}}'+
'@keyframes transit-rodas{from{transform:rotate(0)}to{transform:rotate(360deg)}}'+
'@keyframes transit-estrada{from{background-position-x:0}to{background-position-x:-56px}}'+
'.t-bus{position:relative;width:230px;height:118px;animation:transit-saltar .72s ease-in-out infinite;transform-origin:50% 100%}'+
'.t-corpo{position:absolute;left:0;right:0;top:0;height:92px;background:linear-gradient(#ffd54f,#ffb300);border:4px solid #263238;border-radius:26px 34px 18px 18px;box-shadow:inset 0 8px 0 rgba(255,255,255,.45),0 10px 22px rgba(0,0,0,.55)}'+
'.t-janelas{position:absolute;top:14px;left:16px;right:16px;height:36px;background:repeating-linear-gradient(90deg,#b3e5fc 0 34px,#263238 34px 40px);border:3px solid #263238;border-radius:12px}'+
'.t-faixa{position:absolute;left:0;right:0;bottom:14px;height:12px;background:#00c853}'+
'.t-roda{position:absolute;bottom:-4px;width:44px;height:44px;border-radius:50%;border:6px solid #111;background:conic-gradient(#eceff1 0 18deg,#546e7a 18deg 36deg,#eceff1 36deg 54deg,#546e7a 54deg 72deg,#eceff1 72deg 90deg,#546e7a 90deg 108deg,#eceff1 108deg 126deg,#546e7a 126deg 144deg,#eceff1 144deg 162deg,#546e7a 162deg 180deg,#eceff1 180deg 198deg,#546e7a 198deg 216deg,#eceff1 216deg 234deg,#546e7a 234deg 252deg,#eceff1 252deg 270deg,#546e7a 270deg 288deg,#eceff1 288deg 306deg,#546e7a 306deg 324deg,#eceff1 324deg 342deg,#546e7a 342deg 360deg);box-shadow:0 4px 8px rgba(0,0,0,.6);animation:transit-rodas .45s linear infinite}'+
'.t-estrada{width:min(80vw,420px);height:10px;border-radius:99px;background:repeating-linear-gradient(90deg,#fff 0 34px,transparent 34px 56px);background-size:56px 100%;animation:transit-estrada .35s linear infinite;opacity:.85}'+
'</style>'+
'<div class="t-bus"><div class="t-corpo"><div class="t-janelas"></div><div class="t-faixa"></div></div><div class="t-roda" style="left:28px"></div><div class="t-roda" style="right:28px"></div></div>'+
'<div class="t-estrada"></div>'+
'<div style="font-size:32px;font-weight:900">devlabio Transit</div>'+
'<div style="width:min(80vw,420px);height:14px;background:#222;border:1px solid #444;border-radius:999px;overflow:hidden"><div id="transit-progresso" style="width:0;height:100%;background:#00c853;border-radius:999px"></div></div>'+
'<div id="transit-percentagem" style="font-weight:800;font-size:18px">0%</div>'+
'<div>A carregar devlabio Transit…</div>'+
'<div style="opacity:.75;font-size:13px">Transit v1.0</div>';
document.body.appendChild(ecra);
var timer=setInterval(function(){
var decorrido=Date.now()-inicio;
var percentagem=Math.min(100,Math.floor(decorrido/DURACAO*100));
var barra=document.getElementById('transit-progresso');
var texto=document.getElementById('transit-percentagem');
if(barra)barra.style.width=percentagem+'%';
if(texto)texto.textContent=percentagem+'%';
if(decorrido>=DURACAO){clearInterval(timer);ecra.style.opacity='0';ecra.style.pointerEvents='none';setTimeout(function(){ecra.remove();},500);}
},100);
}catch(e){}})();
(function(){try{if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(reg){reg.update();});}).catch(function(){});}}catch(e){}})();
