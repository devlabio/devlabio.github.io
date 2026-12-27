/* Preload autocarro anterior — estilo mantido, voltar atras do backup. Backup antes: backup-transit-20261227-0511. Saltar/rodas em backup-transit-20261227-0511. */
(function(){try{
document.querySelectorAll('#transit-loading,#loading,#splash,#preload').forEach(function(el){el.remove();});
var inicio=Date.now();var DURACAO=5000;
var ecra=document.createElement('div');ecra.id='transit-loading';
ecra.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:system-ui;text-align:center;padding:24px;transition:opacity .45s';
ecra.innerHTML='<style>@keyframes transit-bus{0%{transform:translateX(-35px) rotate(-10deg)}50%{transform:translateX(35px) rotate(10deg)}100%{transform:translateX(-35px) rotate(-10deg)}}</style>'+
'<div style="font-size:96px;line-height:1;animation:transit-bus 1.1s ease-in-out infinite">🚌</div>'+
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
