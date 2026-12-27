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
/* Bloco 1: mapa autocarros live + localizacao aproximar. Backup antes: backup-transit-20261227-0512 */
(function(){try{
if(typeof mapa==='undefined'||typeof L==='undefined')return;
var camada=L.layerGroup().addTo(mapa);
var contador=document.createElement('div');contador.id='contador-final';
contador.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:9998;background:rgba(20,20,20,.92);color:#fff;border:1px solid #666;border-radius:999px;padding:10px 16px;font:700 15px system-ui;box-shadow:0 6px 18px rgba(0,0,0,.5);max-width:92vw;text-align:center';
contador.textContent='🚌 a procurar autocarros…';document.body.appendChild(contador);
var caixa=document.getElementById('mapa');caixa.style.position='relative';
var botao=document.createElement('button');botao.type='button';botao.textContent='📍 Aproximar localização';
botao.style.cssText='position:absolute;right:10px;bottom:10px;z-index:9999;background:linear-gradient(#555,#222);color:#fff;border:1px solid #777;border-radius:999px;padding:10px 14px;font:700 14px system-ui;box-shadow:0 4px 12px rgba(0,0,0,.5)';
caixa.appendChild(botao);
var marcadorEu=null;
function aproximar(){if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(function(p){var eu=[p.coords.latitude,p.coords.longitude];try{posicao=eu;}catch(e){}mapa.setView(eu,16);if(marcadorEu)mapa.removeLayer(marcadorEu);marcadorEu=L.circleMarker(eu,{radius:9,color:'#fff',weight:3,fillColor:'#2196f3',fillOpacity:1}).addTo(mapa).bindPopup('📍 Está aqui').openPopup();atualizar();},function(){},{enableHighAccuracy:true,timeout:8000});}
botao.onclick=aproximar;
function distancia(a,b){var R=6371000,dLat=(b[0]-a[0])*Math.PI/180,dLon=(b[1]-a[1])*Math.PI/180;var x=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLon/2)*Math.sin(dLon/2);return 2*R*Math.asin(Math.sqrt(x));}
var eletricos=['12E','15E','18E','24E','25E','28E'];
async function atualizar(){try{
var r=await fetch('https://api.carrismetropolitana.pt/v2/vehicles');var lista=await r.json();
camada.clearLayers();var centro=mapa.getCenter();var perto=0;var total=0;
lista.forEach(function(v){if(!v||v.lat==null||v.lon==null)return;total++;var linha=String(v.line_id||v.route_id||'?');var eletrico=eletricos.indexOf(linha)>=0;
if(distancia([centro.lat,centro.lng],[v.lat,v.lon])<=1000)perto++;
L.circleMarker([v.lat,v.lon],{radius:11,color:'#111',weight:2,fillColor:eletrico?'#ffcc00':'#00c853',fillOpacity:.95}).addTo(camada).bindTooltip((eletrico?'🚋 ':'🚌 ')+linha,{permanent:true,direction:'top',offset:[0,-10]}).bindPopup((eletrico?'🚋 Elétrico ':'🚌 Autocarro ')+linha);});
contador.textContent='🚌 '+perto+' num raio de 1 km · '+total+' a circular';
}catch(e){contador.textContent='🚌 autocarros indisponíveis agora';}}
atualizar();setInterval(atualizar,5000);mapa.on('moveend',atualizar);
}catch(e){}})();
/* Mensagem problema tecnico no preload. Backup antes: backup-transit-20261227-0519 */
(function(){try{var vezes=0;var t=setInterval(function(){vezes++;var ecra=document.getElementById('transit-loading');if(ecra&&!document.getElementById('transit-problema')){var m=document.createElement('div');m.id='transit-problema';m.style.cssText='color:#ffcc80;font-size:14px;max-width:420px';m.textContent='⚠️ Se demorar mais de 5 segundos, pode ser um problema técnico. Feche e volte a abrir.';ecra.appendChild(m);}var contadores=document.querySelectorAll('#contador-final');for(var i=1;i<contadores.length;i++)contadores[i].remove();var botoes=[].filter.call(document.querySelectorAll('button'),function(b){return /Aproximar localização/.test(b.textContent);});for(var j=1;j<botoes.length;j++)botoes[j].remove();if(vezes>40)clearInterval(t);},250);}catch(e){}})();
/* Texto exato preload. Backup antes: backup-transit-20261227-0524 */
(function(){try{var vezes=0;var t=setInterval(function(){vezes++;var m=document.getElementById('transit-problema');if(m)m.textContent='⚠️ Problema técnico. Agradecemos a compreensão.';if(vezes>40)clearInterval(t);},250);}catch(e){}})();

/* Texto completo preload. Backup antes: backup-transit-20261227-0528 */
(function(){try{var vezes=0;var t=setInterval(function(){vezes++;var m=document.getElementById('transit-problema');if(m)m.textContent='Tivemos um problema técnico, está a ser reposto gradualmente. Agradecemos a sua compreensão.';if(vezes>40)clearInterval(t);},250);}catch(e){}})();

/* Mensagem completa abaixo no preload. Backup antes: backup-transit-20261227-0530 */
(function(){try{var vezes=0;var t=setInterval(function(){vezes++;var ecra=document.getElementById('transit-loading');var m=document.getElementById('transit-problema');if(ecra&&m){m.textContent='Tivemos um problema técnico, está a ser reposto gradualmente. Agradecemos a sua compreensão.';m.style.cssText='color:#ffcc80;font-size:15px;max-width:460px;line-height:1.45;text-align:center';if(ecra.lastElementChild!==m&&ecra.children.length>1)ecra.insertBefore(m,ecra.lastElementChild);}if(vezes>40)clearInterval(t);},250);}catch(e){}})();

/* Bloco Perto de si 250m. Backup antes: backup-transit-20261227-0532 */
(function(){try{if(document.getElementById('perto-si'))return;var main=document.querySelector('main');if(!main)return;var sec=document.createElement('section');sec.id='perto-si';sec.innerHTML='<h2 style="color:#fff">Perto de si</h2><div id="perto-lista"></div>';var destino=main.querySelector('section');main.insertBefore(sec,destino||null);function dist(a,b){var R=6371000,x=(b[0]-a[0])*Math.PI/180,y=(b[1]-a[1])*Math.PI/180;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}async function carregar(eu){try{var rs=await Promise.all([fetch('https://api.carrismetropolitana.pt/v2/stops').then(function(r){return r.json();}),fetch('https://api.carrismetropolitana.pt/v2/lines').then(function(r){return r.json();})]);var linhas={};rs[1].forEach(function(l){linhas[l.id]=l;});var vistos={},itens=[];rs[0].forEach(function(s){if(s.lat==null||s.lon==null||dist(eu,[s.lat,s.lon])>250)return;var ids=s.line_ids||s.lines||s.route_ids||[];ids.forEach(function(id){var l=linhas[id]||linhas[String(id).split('_')[0]];if(!l||vistos[l.short_name])return;vistos[l.short_name]=1;var partes=String(l.long_name||'').split(' - ');itens.push('🚌 '+l.short_name+' → '+(partes[partes.length-1]||''));});});document.getElementById('perto-lista').innerHTML=itens.slice(0,12).map(function(t){return '<div style="color:#fff;padding:6px 0">'+t+'</div>';}).join('');}catch(e){}}if(navigator.geolocation)navigator.geolocation.getCurrentPosition(function(p){carregar([p.coords.latitude,p.coords.longitude]);},function(){},{enableHighAccuracy:true,timeout:8000});}catch(e){}})();

/* Bloco Horarios. Backup antes: backup-transit-20261227-0534 */
(function(){try{if(document.getElementById('seccao-horarios'))return;var main=document.querySelector('main');var sec=document.createElement('section');sec.id='seccao-horarios';sec.innerHTML='<h2>🕐 Horários</h2><div style="display:grid;grid-template-columns:minmax(120px,1fr) 58px 58px;gap:10px;align-items:stretch"><input id="linha" maxlength="4" placeholder="Linha" aria-label="Linha" style="min-width:0;height:58px"><button id="lupa-linha" type="button" aria-label="ver horários" style="height:58px">🔍</button><button id="favorito-estrela" type="button" aria-label="favorito" style="height:58px">⭐</button></div><div id="proximos-linha" style="margin-top:10px;color:#fff"></div>';var perto=document.getElementById('perto-si');if(perto&&perto.nextSibling)main.insertBefore(sec,perto.nextSibling);else main.appendChild(sec);var input=sec.querySelector('#linha'),saida=sec.querySelector('#proximos-linha');async function procurar(linha){linha=String(linha||input.value).trim().toUpperCase().slice(0,4);if(!linha)return;input.value=linha;saida.textContent='A procurar horários…';try{var linhas=await fetch('https://api.carrismetropolitana.pt/v2/lines').then(function(r){return r.json();});var l=linhas.find(function(x){return String(x.short_name).toUpperCase()===linha;});if(!l){saida.textContent='Linha não encontrada.';return;}var padrao=l.patterns&&l.patterns[0];var tempos=[];if(padrao){var p=await fetch('https://api.carrismetropolitana.pt/v2/patterns/'+padrao).then(function(r){return r.json();});var agora=new Date();var min=agora.getHours()*60+agora.getMinutes();(p.trips||[]).forEach(function(t){var s=t.schedule&&t.schedule[0];if(!s)return;var h=String(s.arrival_time_24h||'').split(':');var m=(+h[0])*60+(+h[1]);if(m>=min)tempos.push(s.arrival_time_24h.slice(0,5));});tempos.sort();}saida.innerHTML='<div>🚌 '+l.short_name+' → '+String(l.long_name||'').split(' - ').pop()+'</div>'+(tempos.length?'<div>Próximas partidas: '+tempos.slice(0,6).join(' · ')+'</div>':'<div>Sem partidas próximas hoje.</div>');}catch(e){saida.textContent='Horários indisponíveis agora.';}}sec.querySelector('#lupa-linha').onclick=function(){procurar();};input.onkeydown=function(e){if(e.key==='Enter')procurar();};sec.querySelector('#favorito-estrela').onclick=function(){var linha=input.value.trim().toUpperCase().slice(0,4);if(!linha)return;var favs=[];try{favs=JSON.parse(localStorage.getItem('devlabio-transit-favoritos')||'[]');}catch(e){}var i=favs.indexOf(linha);if(i>=0)favs.splice(i,1);else favs.push(linha);localStorage.setItem('devlabio-transit-favoritos',JSON.stringify(favs));saida.textContent=i>=0?'⭐ '+linha+' removido dos favoritos.':'⭐ '+linha+' guardado nos favoritos.';};var favCaixa=document.getElementById('favoritos');if(favCaixa)favCaixa.addEventListener('click',function(e){var t=e.target.textContent.replace('⭐','').trim();if(t){e.preventDefault();e.stopPropagation();procurar(t);sec.scrollIntoView();}},true);}catch(e){}})();
