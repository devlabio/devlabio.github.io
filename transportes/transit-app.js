(function(){
'use strict';
var mapaEl=document.getElementById('mapa');if(!mapaEl)return;
var sec=document.createElement('section');
sec.innerHTML='<style>#appTransit{background:#101820;padding:10px 12px;font-size:14px;line-height:1.45}#appTransit h2{font-size:17px;margin:10px 0 6px}#appTransit input{background:#000;color:#fff;border:1px solid #666;border-radius:8px;padding:8px;margin:2px;max-width:44%}#appTransit .cartao{background:#16222e;border:1px solid #2c4256;border-radius:10px;padding:8px 10px;margin:6px 0}#appTransit a{color:#7cc4ff}#goAlerta{display:none;background:#7a1f1f;color:#fff;font-weight:800;padding:12px;border-radius:10px;margin:8px 0}</style>'
+'<h2>🚏 Partidas perto de mim</h2><p>Paragens Metropolitana mais próximas e chegadas em tempo real (fonte oficial). Carris: sem chegadas por paragem nesta página — veja veículos no mapa.</p>'
+'<button class="btn" id="pertoBtn">◎ Usar a minha localização</button> <input id="pertoQ" placeholder="ou pesquise uma paragem (ex.: Amadora)" aria-label="Pesquisar paragem"> <button class="btn" id="pertoPesq">Pesquisar paragem</button><div id="pertoRes" aria-live="polite"></div>'
+'<h2>🧭 Planear A → B</h2><p>Compare linhas diretas entre paragens Metropolitana (dados oficiais de paragens/linhas). Transbordos e outros operadores: sem cálculo nesta página — use a ligação externa ou os sites oficiais em ℹ.</p>'
+'<input id="origem" placeholder="Origem (paragem)" aria-label="Origem"><input id="destino" placeholder="Destino (paragem)" aria-label="Destino"><button class="btn" id="planear">Comparar opções</button><div id="planoRes" aria-live="polite"></div>'
+'<h2>⭐ Favoritos</h2><input id="favQ" placeholder="Linha Metropolitana (ex.: 1002)" aria-label="Linha favorita"><button class="btn" id="favAdd">Guardar favorito</button><div id="favRes"></div>'
+'<h2>🟢 GO — alertas para sair / transbordar</h2><p>Escolha a paragem onde deve sair. Com esta página aberta e localização ativa, avisamos aqui (e vibramos, se o aparelho permitir) a 600 m e a 250 m. Sem página aberta não há alertas.</p>'
+'<input id="goQ" placeholder="Paragem de saída" aria-label="Paragem de saída"><button class="btn" id="goBtn">Ativar GO</button> <button class="btn" id="goParar">Parar GO</button><div id="goAlerta" role="alert"></div><div id="goEstado" aria-live="polite"></div>'
+'<h2>👥 Lotação</h2><p>Lotação dos veículos: <strong>sem dados</strong> — as fontes ao vivo usadas não fornecem ocupação. Não mostramos estimativas inventadas.</p>'
+'<h2>📴 Offline</h2><p id="offlineEstado">A preparar cache offline (PWA)… Sem rede, a página pode abrir da cache, mas posições/chegadas ficam sem dados até voltar a ligação.</p>';
sec.id='appTransit';
mapaEl.after(sec);/* mapa limpo inicial: banner, botoes, mapa; modulos compactos abaixo */
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}
var paragensP=null;
function paragens(){if(!paragensP)paragensP=fetch('https://api.carrismetropolitana.pt/stops').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});return paragensP;}
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function procurar(q){return paragens().then(function(l){var n=norm(q);return l.filter(function(p){return norm(p.name).indexOf(n)>-1;}).slice(0,8);});}
function acess(p){return String(p.wheelchair_boarding)==='1'?'♿ acessível (fonte)':(String(p.wheelchair_boarding)==='2'?'♿ não acessível (fonte)':'♿ acessibilidade: sem dados');}
function chegadas(p,el){
 el.innerHTML='A carregar chegadas…';
 fetch('https://api.carrismetropolitana.pt/stops/'+encodeURIComponent(p.id)+'/realtime').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){
  var l=Array.isArray(d)?d:(d.arrivals||[]);
  el.innerHTML=l.length?l.slice(0,6).map(function(a){var t=a.estimated_arrival||a.scheduled_arrival||a.arrival_time||'';return 'Linha '+esc(a.line_id||a.route_id||'')+(a.headsign?' → '+esc(a.headsign):'')+(t?' · '+esc(String(t).slice(0,19)):'');}).join('<br>'):'Chegadas: sem dados agora na fonte.';
 }).catch(function(){el.textContent='Chegadas: sem dados (fonte não respondeu).';});
}
function cartaoParagem(p,extra){
 var d=document.createElement('div');d.className='cartao';
 d.innerHTML='<strong>'+esc(p.name)+'</strong>'+(extra?' · '+esc(extra):'')+'<br>Linhas: '+esc((p.lines||[]).join(', ')||'sem dados')+' · '+acess(p)+'<div></div>';
 chegadas(p,d.querySelector('div'));return d;
}
$('pertoBtn').addEventListener('click',function(){
 var res=$('pertoRes');
 if(!navigator.geolocation){res.textContent='Localização: sem dados (navegador sem suporte). Pesquise uma paragem.';return;}
 res.textContent='A localizar e a procurar paragens…';
 navigator.geolocation.getCurrentPosition(function(pos){
  paragens().then(function(l){
   var perto=l.map(function(p){return{p:p,d:dist(pos.coords.latitude,pos.coords.longitude,+p.lat,+p.lon)};}).filter(function(x){return isFinite(x.d);}).sort(function(a,b){return a.d-b.d;}).slice(0,5);
   res.innerHTML='';
   if(!perto.length){res.textContent='Sem paragens Metropolitana encontradas — sem dados.';return;}
   perto.forEach(function(x){res.appendChild(cartaoParagem(x.p,Math.round(x.d)+' m'));} );
  }).catch(function(){res.textContent='Paragens: sem dados (fonte não respondeu).';});
 },function(){res.textContent='Localização: sem dados (permissão negada). Pesquise uma paragem.';},{timeout:10000});
});
$('pertoPesq').addEventListener('click',function(){
 var q=$('pertoQ').value.trim(),res=$('pertoRes');if(!q){res.textContent='Escreva o nome de uma paragem.';return;}
 res.textContent='A pesquisar…';
 procurar(q).then(function(l){res.innerHTML='';if(!l.length){res.textContent='Sem paragens com esse nome — sem dados.';return;}l.forEach(function(p){res.appendChild(cartaoParagem(p,''));});}).catch(function(){res.textContent='Paragens: sem dados (fonte não respondeu).';});
});
$('planear').addEventListener('click',function(){
 var o=$('origem').value.trim(),d=$('destino').value.trim(),res=$('planoRes');
 if(!o||!d){res.textContent='Indique origem e destino (nomes de paragens Metropolitana).';return;}
 res.textContent='A comparar…';
 Promise.all([procurar(o),procurar(d)]).then(function(par){
  var A=par[0][0],B=par[1][0];
  if(!A||!B){res.textContent='Origem ou destino não encontrado nas paragens Metropolitana — sem dados. Tente outro nome ou a ligação externa abaixo.';}
  else{
   var comuns=(A.lines||[]).filter(function(l){return (B.lines||[]).indexOf(l)>-1;});
   var km=(dist(+A.lat,+A.lon,+B.lat,+B.lon)/1000).toFixed(1);
   res.innerHTML='<div class="cartao"><strong>'+esc(A.name)+' → '+esc(B.name)+'</strong> · '+km+' km em linha reta<br>'
   +(comuns.length?'✅ Linha(s) direta(s) (mesma linha nas duas paragens): <strong>'+esc(comuns.join(', '))+'</strong>. Confirme sentido/horário nas chegadas da origem e no site oficial.':'⚠ Sem linha direta comum nos dados das paragens. Transbordo não calculado nesta página — sem dados de itinerário completo.')
   +'<br>Linhas na origem: '+esc((A.lines||[]).join(', ')||'sem dados')+'<br>Linhas no destino: '+esc((B.lines||[]).join(', ')||'sem dados')
   +'<br>'+acess(A)+' · '+acess(B)+'<div></div></div>';
   chegadas(A,res.querySelector('div div'));
  }
  var g=document.createElement('p');
  g.innerHTML='<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(o+', Lisboa')+'&destination='+encodeURIComponent(d+', Lisboa')+'">Comparar itinerário completo (Google Maps, externo)</a> · <a href="atrasos/">Ver Atrasos</a>';
  res.appendChild(g);
 }).catch(function(){res.textContent='Planeador: sem dados (fonte de paragens não respondeu).';});
});
function favs(){try{return JSON.parse(localStorage.getItem('transit-favoritos')||'[]');}catch(e){return[];}}
function mostrarFavs(){
 var l=favs(),res=$('favRes');res.innerHTML='';
 if(!l.length){res.textContent='Sem favoritos guardados neste aparelho.';return;}
 l.forEach(function(linha){
  var d=document.createElement('div');d.className='cartao';
  d.innerHTML='⭐ Linha <strong>'+esc(linha)+'</strong> <span>a verificar veículos ao vivo…</span> ';
  var b=document.createElement('button');b.className='btn';b.textContent='Remover';
  b.addEventListener('click',function(){localStorage.setItem('transit-favoritos',JSON.stringify(favs().filter(function(x){return x!==linha;})));mostrarFavs();});
  d.appendChild(b);res.appendChild(d);
  fetch('https://api.carrismetropolitana.pt/vehicles').then(function(r){return r.json();}).then(function(v){
   var n=(Array.isArray(v)?v:[]).filter(function(x){return String(x.line_id)===String(linha)&&Date.now()-(+x.timestamp)*1000<180000;}).length;
   d.querySelector('span').textContent=n?n+' veículo(s) ao vivo agora (Metropolitana). Pesquise a linha acima para selecionar no mapa.':'sem veículos ao vivo agora — sem dados.';
  }).catch(function(){d.querySelector('span').textContent='sem dados (fonte não respondeu).';});
 });
}
$('favAdd').addEventListener('click',function(){
 var q=$('favQ').value.trim();if(!q){$('favRes').textContent='Escreva uma linha para guardar.';return;}
 var l=favs();if(l.indexOf(q)<0)l.push(q);localStorage.setItem('transit-favoritos',JSON.stringify(l));$('favQ').value='';mostrarFavs();
});
mostrarFavs();
var goWatch=null,goAlvo=null,goAvisou={};
function pararGo(msg){if(goWatch!=null)navigator.geolocation.clearWatch(goWatch);goWatch=null;goAlvo=null;$('goEstado').textContent=msg||'GO parado.';}
$('goParar').addEventListener('click',function(){$('goAlerta').style.display='none';pararGo('GO parado.');});
$('goBtn').addEventListener('click',function(){
 var q=$('goQ').value.trim();if(!q){$('goEstado').textContent='Escreva a paragem onde deve sair.';return;}
 if(!navigator.geolocation){$('goEstado').textContent='GO: sem dados (navegador sem localização).';return;}
 $('goEstado').textContent='A procurar paragem…';
 procurar(q).then(function(l){
  if(!l.length){$('goEstado').textContent='Paragem não encontrada — sem dados. Tente outro nome.';return;}
  goAlvo=l[0];goAvisou={};$('goAlerta').style.display='none';
  $('goEstado').textContent='GO ativo para '+goAlvo.name+'. Mantenha esta página aberta.';
  if(goWatch!=null)navigator.geolocation.clearWatch(goWatch);
  goWatch=navigator.geolocation.watchPosition(function(pos){
   if(!goAlvo)return;
   var d=dist(pos.coords.latitude,pos.coords.longitude,+goAlvo.lat,+goAlvo.lon);
   $('goEstado').textContent='GO: '+goAlvo.name+' a '+Math.round(d)+' m (atualizado às '+new Date().toLocaleTimeString('pt-PT')+').';
   [600,250].forEach(function(lim){
    if(d<=lim&&!goAvisou[lim]){goAvisou[lim]=true;var a=$('goAlerta');a.style.display='block';a.textContent=(lim===250?'🔴 Saia na próxima paragem: ':'🟠 Prepare-se para sair/transbordar: ')+goAlvo.name+' ('+Math.round(d)+' m).';if(navigator.vibrate)navigator.vibrate([300,150,300]);}
   });
  },function(){$('goEstado').textContent='GO: sem dados de localização (permissão negada ou indisponível).';},{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
 }).catch(function(){$('goEstado').textContent='GO: sem dados (fonte de paragens não respondeu).';});
});
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('sw.js').then(function(){$('offlineEstado').textContent='Cache offline ativa (PWA): a página abre sem rede, mas posições/chegadas ficam sem dados até voltar a ligação.';}).catch(function(){$('offlineEstado').textContent='Cache offline: sem dados (não foi possível ativar neste navegador).';});
}else{$('offlineEstado').textContent='Cache offline: sem dados (navegador sem service worker).';}
window.addEventListener('offline',function(){$('offlineEstado').textContent='Sem rede agora: a mostrar cache; posições/chegadas sem dados até voltar a ligação.';});
window.addEventListener('online',function(){$('offlineEstado').textContent='Ligação restabelecida: dados ao vivo a atualizar.';});
})();
/* mapa-posicao-20261229: banner, botoes/filtros, mapa alto logo abaixo, modulos abaixo */(function(){var n=0;function por(){n++;var w=document.getElementById('mapaWrap')||document.getElementById('mapa');var a=document.querySelector('.barra');if(w&&a&&a.parentNode){var m=document.getElementById('mapa');if(m){m.style.height='calc(100dvh - 252px)';m.style.minHeight='430px';}if(a.nextElementSibling!==w){a.parentNode.insertBefore(w,a.nextSibling);setTimeout(function(){window.dispatchEvent(new Event('resize'));},60);}var s=document.getElementById('appTransit');if(s&&s.parentNode&&w.nextElementSibling!==s&&(w.compareDocumentPosition(s)&2)){w.parentNode.insertBefore(s,w.nextSibling);}}var mods=[].slice.call(document.querySelectorAll('#appTransit,section,.cartao'));mods.reverse().forEach(function(el){if(el!==w&&!el.contains(w)&&!w.contains(el)&&(w.compareDocumentPosition(el)&2)&&!(el.closest&&el.closest('.transitAbas'))){w.parentNode.insertBefore(el,w.nextSibling);}});if(n>300)clearInterval(t);}var t=setInterval(por,400);por();})();
