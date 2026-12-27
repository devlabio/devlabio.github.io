/* Preload Transit v1.0 — nao mexer. Todos os outros blocos apagados; adicionar um a um. Backup: backup-transit-20261227-0457 */
(function(){try{
if(document.getElementById('transit-preload'))return;
var ecra=document.createElement('div');ecra.id='transit-preload';
ecra.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:system-ui;text-align:center;padding:24px;transition:opacity .45s';
ecra.innerHTML='<style>@keyframes transit-bus{0%{transform:translateX(-28px) rotate(-2deg)}50%{transform:translateX(28px) rotate(2deg)}100%{transform:translateX(-28px) rotate(-2deg)}}</style>'+
'<div style="font-size:88px;line-height:1;animation:transit-bus 1.1s ease-in-out infinite">🚌</div>'+
'<div style="font-size:30px;font-weight:800">devlabio Transit</div>'+
'<div style="width:min(320px,82vw);height:14px;background:#263238;border:1px solid #455a64;border-radius:99px;overflow:hidden"><div id="transit-preload-bar" style="width:0;height:100%;background:linear-gradient(90deg,#00c853,#69f0ae);border-radius:99px;transition:width .12s linear"></div></div>'+
'<div id="transit-preload-pct" style="font-size:22px;font-weight:800">0%</div>'+
'<div style="color:#b0bec5">A carregar transportes…</div>'+
'<div style="position:absolute;bottom:22px;color:#78909c;font-size:13px">Transit v1.0</div>';
document.body.appendChild(ecra);
var inicio=Date.now(),duracao=5000;
var t=setInterval(function(){var p=Math.min(100,Math.round((Date.now()-inicio)/duracao*100));var bar=document.getElementById('transit-preload-bar');var pct=document.getElementById('transit-preload-pct');if(bar)bar.style.width=p+'%';if(pct)pct.textContent=p+'%';if(p>=100){clearInterval(t);ecra.style.opacity='0';setTimeout(function(){ecra.remove();},500);}},100);
}catch(e){}})();
(function(){try{if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){});}}catch(e){}})();
