(function(){
'use strict';
var mapaEl=document.getElementById('mapa');if(!mapaEl)return;
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}
function limparId(id){return String(id||'').replace(/^(\[[^\]]+\])+/,'');}
var caixa=document.createElement('section');caixa.id='veiculoCaixa';
caixa.innerHTML='<style>#veiculoCaixa{display:none;background:#0b2a4a;color:#fff;border-bottom:3px solid #1e90ff;padding:10px 12px;position:relative;font-size:14px}#veiculoCaixa.aberta{display:block}#veiculoCaixa .linha{font-size:26px;font-weight:800}#veiculoCaixa button{background:#123;color:#fff;border:1px solid #69b;border-radius:999px;padding:7px 12px;cursor:pointer}#fecharVeiculo{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%!important}#appTransit{background:#101820;color:#fff;padding:10px 12px;font-size:14px;line-height:1.45}#appTransit h2{font-size:17px;margin:12px 0 6px}#appTransit input{background:#000;color:#fff;border:1px solid #666;border-radius:8px;padding:8px;margin:2px;max-width:44%}#appTransit .cartao{background:#16222e;border:1px solid #2c4256;border-radius:10px;padding:8px 10px;margin:6px 0}#appTransit a{color:#7cc4ff}#appTransit table{border-collapse:collapse;width:100%}#appTransit td,#appTransit th{border:1px solid #334;padding:6px;text-align:left;vertical-align:top}#goAlerta{display:none;background:#7a1f1f;color:#fff;font-weight:800;padding:12px;border-radius:10px;margin:8px 0}</style>'
+'<button id="fecharVeiculo" aria-label="Fechar veículo selecionado">×</button><div><span class="linha" id="vcLinha">—</span> <strong id="vcDestino"></strong></div><div id="vcDetalhes"></div><div id="vcRota"></div><p><button id="vcSeguir">⏸ Parar</button></p><div id="vcParagem"></div>';
var mapaWrap=document.createElement('div');mapaWrap.id='mapaWrap';mapaWrap.style.position='relative';mapaEl.parentNode.insertBefore(mapaWrap,mapaEl);mapaWrap.appendChild(mapaEl);mapaWrap.appendChild(caixa);if(window.L&&L.DomEvent){L.DomEvent.disableClickPropagation(caixa);L.DomEvent.disableScrollPropagation(caixa);}if(window.__transit&&__transit.mapa)setTimeout(function(){__transit.mapa.invalidateSize();},0);var stChip=document.createElement('style');stChip.textContent='#veiculoCaixa{position:absolute!important;left:8px;right:8px;bottom:28px;z-index:1000;width:auto;max-width:none;height:auto!important;min-height:0;max-height:none;overflow:visible;flex-wrap:wrap;padding:7px 9px!important;border:0!important;border-radius:18px;box-sizing:border-box;background:rgba(8,25,45,.92)!important;box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(6px)}#veiculoCaixa .linha{font-size:15px!important;white-space:normal;overflow:visible;max-width:none;display:inline-block;vertical-align:middle}#vcInfo,#vcRota,#vcParagens,#vcChegadas{display:none!important}#veiculoCaixa.aberta{display:flex!important;align-items:center;gap:6px}#vcDetalhes{font-size:11px;line-height:1.3;white-space:normal;overflow:visible;max-width:none}#veiculoCaixa>div{min-width:0;flex:1;overflow:visible;max-height:none;line-height:1.3}#vcDestino{font-size:12px;opacity:.9}#vcSeguir{border:0;border-radius:999px;background:#f5c400;color:#111;font-weight:800;font-size:13px;padding:7px 10px;margin-left:6px;min-height:36px;white-space:nowrap}#veiculoCaixa>div{display:inline-block;vertical-align:middle}#fecharVeiculo{position:static!important;border:0;border-radius:999px;background:rgba(255,255,255,.18);color:#fff;width:26px;height:26px;margin-left:2px;order:4;flex:0 0 auto}#vcAcoes{order:3;flex:0 0 auto}#vcSeguir{padding:4px 8px!important;font-size:12.5px!important;white-space:nowrap}html,body{overflow-x:hidden!important}#appTransit{font-size:13px!important;line-height:1.35!important;max-width:100%!important;box-sizing:border-box!important;overflow-x:hidden!important;padding:8px!important}#appTransit *{box-sizing:border-box!important;max-width:100%!important}#appTransit h2{font-size:16px!important;line-height:1.25!important;margin:14px 0 6px!important;overflow-wrap:anywhere!important}#appTransit h3{font-size:14px!important;margin:10px 0 5px!important;overflow-wrap:anywhere!important}#appTransit p,#appTransit li,#appTransit label{font-size:13px!important;overflow-wrap:anywhere!important}#appTransit table,.seccao table,main table{width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important;font-size:12px!important}#appTransit th,#appTransit td,.seccao th,.seccao td,main th,main td{padding:4px 5px!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word!important;vertical-align:top!important;font-size:12px!important}#appTransit input,#appTransit select,#appTransit button{max-width:100%!important;font-size:13px!important}#vcParagem{order:5;flex:1 1 100%;font-size:12px}#vcParagem:empty{display:none}';document.head.appendChild(stChip);
var sec=document.createElement('section');sec.id='appTransit';
sec.innerHTML='<h2>🚏 Partidas perto de mim</h2><p>Paragens Metropolitana mais próximas com chegadas em tempo real (API oficial). Outros operadores: sem chegadas por paragem integradas — ver tabela abaixo.</p><button class="btn" id="pertoBtn">◎ Usar a minha localização</button> <input id="pertoQ" placeholder="ou pesquise uma paragem" aria-label="Pesquisar paragem"> <button class="btn" id="pertoPesq">Pesquisar paragem</button><div id="pertoRes" aria-live="polite"></div>'
+'<h2>🧭 Planear A → B</h2><p>Compare linhas diretas entre paragens Metropolitana (dados oficiais). Transbordos/outros operadores não são calculados aqui — ligação externa e sites oficiais abaixo.</p><input id="origem" placeholder="Origem (paragem)" aria-label="Origem"><input id="destino" placeholder="Destino (paragem)" aria-label="Destino"><button class="btn" id="planear">Comparar opções</button><div id="planoRes" aria-live="polite"></div>'
+'<h2>🟢 GO — alertas para sair / transbordar</h2><p>Com esta página aberta e localização ativa, avisamos aqui (e vibramos, se possível) a 600 m e 250 m da paragem de saída. Sem página aberta não há alertas.</p><input id="goQ" placeholder="Paragem de saída" aria-label="Paragem de saída"><button class="btn" id="goBtn">Ativar GO</button> <button class="btn" id="goParar">Parar GO</button><div id="goAlerta" role="alert"></div><div id="goEstado" aria-live="polite"></div>'
+'<h2>👥 Lotação</h2><p>Lotação: <strong>sem dados</strong> — nenhuma fonte ao vivo integrada fornece ocupação. Sem estimativas inventadas.</p>'
+'<h2>🚆 CP, Metro, barcos e outros operadores</h2><p>Sem posições ao vivo integradas destes operadores: não foi encontrada API pública oficial sem chave/termos restritivos para uso direto no navegador. Sem contornar chaves. Use estado, horários e alertas oficiais:</p>'
+'<table><tr><th>Operador</th><th>Fonte/API estudada</th><th>Limite</th><th>Nesta página</th></tr>'
+'<tr><td>Carris Metropolitana</td><td>API oficial api.carrismetropolitana.pt (veículos, paragens, padrões, chegadas)</td><td>Pública, CORS aberto</td><td>✅ Ao vivo, rota azul e paragens do padrão, chegadas</td></tr>'
+'<tr><td>Carris + Elétricos</td><td>GTFS-RT oficial gateway.carris.pt</td><td>Público; sem destino/traçado no feed</td><td>✅ Ao vivo; destino/traçado sem dados quando a fonte não dá</td></tr>'
+'<tr><td><a href="https://www.cp.pt/" target="_blank" rel="noopener">CP</a></td><td>Site oficial (horários/estado da circulação)</td><td>Sem API pública documentada sem chave para o navegador</td><td>Linhas Lisboa: Sintra, Azambuja, Cascais, Sado. Estações: Rossio, Oriente, Santa Apolónia, Entrecampos, Sete Rios, Cais do Sodré, Alcântara-Terra. Horários/alertas no site oficial.</td></tr>'
+'<tr><td><a href="https://www.metrolisboa.pt/" target="_blank" rel="noopener">Metro de Lisboa</a></td><td>API oficial do Metro</td><td>Requer credenciais/chave — não contornar</td><td>Linhas Azul, Amarela, Verde, Vermelha; estado das linhas e horários no site oficial. Sem tempos estimados inventados.</td></tr>'
+'<tr><td><a href="https://tt.pt/" target="_blank" rel="noopener">Transtejo Soflusa (TTSL)</a></td><td>Site oficial tt.pt</td><td>Sem API pública ao vivo documentada</td><td>Ligações: Cais do Sodré–Cacilhas, Cais do Sodré–Seixal, Cais do Sodré–Montijo, Belém–Porto Brandão–Trafaria, Terreiro do Paço–Barreiro. Horários/estado no site oficial.</td></tr>'
+'<tr><td><a href="https://www.fertagus.pt/" target="_blank" rel="noopener">Fertagus</a></td><td>Site oficial</td><td>Sem API pública ao vivo documentada</td><td>Lisboa (Roma-Areeiro/Entrecampos/Sete Rios)–Setúbal; horários/alertas oficiais.</td></tr>'
+'<tr><td><a href="https://www.mts.pt/" target="_blank" rel="noopener">MTS — Metro Transportes do Sul</a></td><td>Site oficial</td><td>Sem API pública ao vivo documentada</td><td>Almada/Seixal; horários oficiais.</td></tr>'
+'<tr><td><a href="https://mobi.cascais.pt/" target="_blank" rel="noopener">MobiCascais</a></td><td>Site oficial</td><td>Sem API pública ao vivo documentada</td><td>Autocarros de Cascais; horários oficiais.</td></tr>'
+'<tr><td><a href="https://www.tsuldotejo.pt/" target="_blank" rel="noopener">TST — Transportes Sul do Tejo</a></td><td>Site oficial</td><td>Sem API pública ao vivo documentada</td><td>Margem Sul; horários oficiais. Nota: muitas carreiras TST passaram para a Carris Metropolitana.</td></tr>'
+'<tr><td><a href="https://www.transportesmetropolitanosdelisboa.pt/" target="_blank" rel="noopener">TML / Navegante</a></td><td>Site oficial</td><td>—</td><td>Tarifários e passes da área metropolitana.</td></tr>'
+'<tr><td><a href="https://www.lisbonairport.pt/" target="_blank" rel="noopener">Aeroporto de Lisboa</a></td><td>Site oficial ANA</td><td>Sem dados de voos aqui</td><td>Acessos: Metro, Carris, táxis.</td></tr></table>'
+'<p><a href="atrasos/">⏱ Atrasos e perturbações (devlabio)</a> · Acessibilidade: informação oficial nos sites de cada operador; paragens Metropolitana mostram wheelchair_boarding da fonte quando existe.</p>'
+'<h2>📴 Offline (PWA)</h2><p id="offlineEstado">Cache offline existente do Transit; sem rede, posições/chegadas ficam sem dados até voltar a ligação.</p>';
mapaWrap.after(sec);/* mapa limpo: banner, botoes, mapa; modulos abaixo */
function $(id){return document.getElementById(id);}
var paragensP=null;
function paragens(){if(!paragensP)paragensP=fetch('https://api.carrismetropolitana.pt/stops').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();});return paragensP;}
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function procurar(q){return paragens().then(function(l){var n=norm(q);return l.filter(function(p){return norm(p.name).indexOf(n)>-1;}).slice(0,8);});}
function acess(p){return String(p.wheelchair_boarding)==='1'?'♿ acessível (fonte)':(String(p.wheelchair_boarding)==='2'?'♿ não acessível (fonte)':'♿ acessibilidade: sem dados');}
function chegadas(p,el){el.innerHTML='A carregar chegadas…';fetch('https://api.carrismetropolitana.pt/stops/'+encodeURIComponent(p.id)+'/realtime').then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}).then(function(d){var l=Array.isArray(d)?d:(d.arrivals||[]);el.innerHTML=l.length?l.slice(0,6).map(function(a){var t=a.estimated_arrival||a.scheduled_arrival||a.arrival_time||'';return 'Linha '+esc(a.line_id||a.route_id||'')+(a.headsign?' → '+esc(a.headsign):'')+(t?' · '+esc(String(t).slice(0,19)):'');}).join('<br>'):'Chegadas: sem dados agora na fonte.';}).catch(function(){el.textContent='Chegadas: sem dados (fonte não respondeu).';});}
function cartao(p,extra){var d=document.createElement('div');d.className='cartao';d.innerHTML='<strong>'+esc(p.name)+'</strong>'+(extra?' · '+esc(extra):'')+'<br>Linhas: '+esc((p.lines||[]).join(', ')||'sem dados')+' · '+acess(p)+'<div></div>';chegadas(p,d.querySelector('div'));return d;}
$('pertoBtn').addEventListener('click',function(){var res=$('pertoRes');if(!navigator.geolocation){res.textContent='Localização: sem dados. Pesquise uma paragem.';return;}res.textContent='A localizar…';navigator.geolocation.getCurrentPosition(function(pos){paragens().then(function(l){var perto=l.map(function(p){return{p:p,d:dist(pos.coords.latitude,pos.coords.longitude,+p.lat,+p.lon)};}).filter(function(x){return isFinite(x.d);}).sort(function(a,b){return a.d-b.d;}).slice(0,5);res.innerHTML='';if(!perto.length){res.textContent='Sem paragens encontradas — sem dados.';return;}perto.forEach(function(x){res.appendChild(cartao(x.p,Math.round(x.d)+' m'));});}).catch(function(){res.textContent='Paragens: sem dados (fonte não respondeu).';});},function(){res.textContent='Localização: sem dados (permissão negada). Pesquise uma paragem.';},{timeout:10000});});
$('pertoPesq').addEventListener('click',function(){var q=$('pertoQ').value.trim(),res=$('pertoRes');if(!q){res.textContent='Escreva o nome de uma paragem.';return;}res.textContent='A pesquisar…';procurar(q).then(function(l){res.innerHTML='';if(!l.length){res.textContent='Sem paragens com esse nome — sem dados.';return;}l.forEach(function(p){res.appendChild(cartao(p,''));});}).catch(function(){res.textContent='Paragens: sem dados (fonte não respondeu).';});});
$('planear').addEventListener('click',function(){var o=$('origem').value.trim(),d=$('destino').value.trim(),res=$('planoRes');if(!o||!d){res.textContent='Indique origem e destino.';return;}res.textContent='A comparar…';Promise.all([procurar(o),procurar(d)]).then(function(par){var A=par[0][0],B=par[1][0];if(!A||!B){res.textContent='Origem ou destino não encontrado — sem dados.';}else{var comuns=(A.lines||[]).filter(function(l){return (B.lines||[]).indexOf(l)>-1;});res.innerHTML='<div class="cartao"><strong>'+esc(A.name)+' → '+esc(B.name)+'</strong> · '+(dist(+A.lat,+A.lon,+B.lat,+B.lon)/1000).toFixed(1)+' km em linha reta<br>'+(comuns.length?'✅ Linha(s) direta(s): <strong>'+esc(comuns.join(', '))+'</strong>':'⚠ Sem linha direta comum; transbordo não calculado aqui — sem dados de itinerário completo.')+'<br>Linhas origem: '+esc((A.lines||[]).join(', ')||'sem dados')+'<br>Linhas destino: '+esc((B.lines||[]).join(', ')||'sem dados')+'<br>'+acess(A)+' · '+acess(B)+'<div></div></div>';chegadas(A,res.querySelector('div div'));}var g=document.createElement('p');g.innerHTML='<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(o+', Lisboa')+'&destination='+encodeURIComponent(d+', Lisboa')+'">Itinerário completo (Google Maps, externo)</a> · <a href="atrasos/">Atrasos</a>';res.appendChild(g);}).catch(function(){res.textContent='Planeador: sem dados (fonte não respondeu).';});});
var goWatch=null,goAlvo=null,goAvisou={};
$('goParar').addEventListener('click',function(){if(goWatch!=null)navigator.geolocation.clearWatch(goWatch);goWatch=null;goAlvo=null;$('goAlerta').style.display='none';$('goEstado').textContent='GO parado.';});
$('goBtn').addEventListener('click',function(){var q=$('goQ').value.trim();if(!q){$('goEstado').textContent='Escreva a paragem de saída.';return;}if(!navigator.geolocation){$('goEstado').textContent='GO: sem dados de localização.';return;}$('goEstado').textContent='A procurar…';procurar(q).then(function(l){if(!l.length){$('goEstado').textContent='Paragem não encontrada — sem dados.';return;}goAlvo=l[0];goAvisou={};$('goEstado').textContent='GO ativo para '+goAlvo.name+'. Mantenha a página aberta.';if(goWatch!=null)navigator.geolocation.clearWatch(goWatch);goWatch=navigator.geolocation.watchPosition(function(pos){if(!goAlvo)return;var d=dist(pos.coords.latitude,pos.coords.longitude,+goAlvo.lat,+goAlvo.lon);$('goEstado').textContent='GO: '+goAlvo.name+' a '+Math.round(d)+' m ('+new Date().toLocaleTimeString('pt-PT')+').';[600,250].forEach(function(lim){if(d<=lim&&!goAvisou[lim]){goAvisou[lim]=true;var a=$('goAlerta');a.style.display='block';a.textContent=(lim===250?'🔴 Saia na próxima paragem: ':'🟠 Prepare-se para sair/transbordar: ')+goAlvo.name+' ('+Math.round(d)+' m).';if(navigator.vibrate)navigator.vibrate([300,150,300]);}});},function(){$('goEstado').textContent='GO: sem dados de localização.';},{enableHighAccuracy:true,maximumAge:5000,timeout:15000});}).catch(function(){$('goEstado').textContent='GO: sem dados (fonte não respondeu).';});});
/* Veículo selecionado: seguir centrado, rota azul, movimento suave */
var T=window.transit,sel=null,seguir=false,rotaLayer=null,padrao=null,padraoId=null,cachePadrao={};
function opNome(op){return op==='metropolitana'?'Carris Metropolitana':(op==='eletricos'?'Elétricos Carris':'Carris');}
function fechar(){
 sel=null;seguir=false;padrao=null;padraoId=null;
 if(rotaLayer&&T)rotaLayer.clearLayers();
 caixa.classList.remove('aberta');$('vcParagem').innerHTML='';
}
$('fecharVeiculo').addEventListener('click',fechar);
$('vcSeguir').addEventListener('click',function(){seguir=!seguir;$('vcSeguir').textContent=seguir?'⏸ Parar':'▶ Seguir';});
function atualizarCaixa(){
 if(!sel||!T||!T.veiculos.has(sel))return;
 var reg=T.veiculos.get(sel),v=reg.v;
 $('vcLinha').textContent='Linha '+(v.linha||'sem dados');
 var destino=(padrao&&padrao.headsign)||v.destino||'';
 $('vcDestino').textContent=destino?'→ '+destino:'→ —';
 var prox='sem dados';
 if(padrao&&padrao.paragens.length){
  var alvo=v.paragem?padrao.paragens.filter(function(p){return limparId(p.id)===limparId(v.paragem);})[0]:null;
  if(alvo)prox=alvo.nome;
  else{var md=1e18,m=null;padrao.paragens.forEach(function(p){var d=dist(v.lat,v.lon,p.lat,p.lon);if(d<md){md=d;m=p;}});if(m)prox=m.nome;}
 }else if(v.paragem)prox=limparId(v.paragem);
 $('vcDetalhes').innerHTML='🚏 Próxima paragem: '+esc(prox)+' · Velocidade: '+(v.velocidade!=null&&isFinite(v.velocidade)?Math.round(v.velocidade)+' km/h':'sem dados');
}
function carregarRota(reg){
 var v=reg.v;
 if(!rotaLayer)rotaLayer=L.layerGroup().addTo(T.mapa);
 rotaLayer.clearLayers();padrao=null;
 if(v.op!=='metropolitana'||!v.pattern){$('vcRota').textContent='Traçado/paragens: sem dados na fonte ao vivo da Carris — sem linha inventada.';atualizarCaixa();return;}
 var pid=limparId(v.pattern);padraoId=pid;
 $('vcRota').textContent='A carregar rota azul e paragens do padrão '+pid+'…';
 var prom=cachePadrao[pid]||(cachePadrao[pid]=fetch('https://api.carrismetropolitana.pt/patterns/'+encodeURIComponent(pid)).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}));
 prom.then(function(dados){
  if(sel==null||padraoId!==pid)return;
  var p=Array.isArray(dados)?dados[0]:dados;if(!p)throw new Error('vazio');
  var paragens=(p.path||[]).map(function(e){var s=e.stop||e;return{id:s.id||s.stop_id||e.stop_id,nome:s.name||s.stop_name||e.stop_name||'Paragem',lat:+(s.lat!=null?s.lat:s.stop_lat),lon:+(s.lon!=null?s.lon:s.stop_lon)};}).filter(function(s){return isFinite(s.lat)&&isFinite(s.lon);});
  padrao={headsign:p.headsign||'',paragens:paragens};
  var pontos=paragens.map(function(s){return[s.lat,s.lon];});
  rotaLayer.clearLayers();
  if(pontos.length>1){L.polyline(pontos,{color:'#ffffff',weight:14,opacity:.95,interactive:false}).addTo(rotaLayer);L.polyline(pontos,{color:'#1e90ff',weight:8,opacity:1,interactive:false}).addTo(rotaLayer);}
  paragens.forEach(function(s){var m=L.circleMarker([s.lat,s.lon],{radius:4,color:'#1e90ff',weight:2,fillColor:'#fff',fillOpacity:1});m.bindTooltip(s.nome);m.on('click',function(){chegadas({id:limparId(s.id),name:s.nome},$('vcParagem'));});m.addTo(rotaLayer);});
  $('vcRota').textContent=pontos.length>1?'Linha azul entre as '+paragens.length+' paragens do padrão oficial (fonte sem shape da estrada). Toque numa paragem para chegadas.':'Rota: sem dados no padrão.';
  atualizarCaixa();
 }).catch(function(){delete cachePadrao[pid];if(padraoId===pid)$('vcRota').textContent='Rota/paragens: sem dados (padrão não respondeu). Seguimento continua.';});
}
function selecionar(chave){
 if(!T||!T.veiculos.has(chave))return;
 sel=chave;seguir=true;$('vcSeguir').textContent='⏸ Parar';
 caixa.classList.add('aberta');try{T.mapa.closePopup();}catch(e){}$('vcParagem').innerHTML='';
 var reg=T.veiculos.get(chave);
 T.mapa.setView(reg.marker.getLatLng(),Math.max(T.mapa.getZoom(),15));
 atualizarCaixa();carregarRota(reg);
 /* manter mapa e linha visiveis */
}
function ligarCliques(){
 if(!T||!T.veiculos)return;
 T.veiculos.forEach(function(reg,chave){
  if(reg.marker&&!reg.marker._transitApp){reg.marker._transitApp=true;reg.marker.unbindPopup();reg.marker.on('click',function(){selecionar(chave);});}
 });
 if(sel&&!T.veiculos.has(sel)){caixa.classList.add('aberta');/* manter info/seguir: pode faltar só numa atualização */}
 atualizarCaixa();
}
if(T&&T.mapa){
 T.mapa.on('zoomend moveend',function(){if(sel)$('veiculoCaixa').classList.add('aberta');});T.mapa.on('dragstart',function(){if(seguir){seguir=false;$('vcSeguir').textContent='▶ Seguir';atualizarCaixa();}});
 setInterval(ligarCliques,1000);ligarCliques();
 setInterval(function(){
  if(!sel||!T.veiculos.has(sel))return;
  var reg=T.veiculos.get(sel),v=reg.v,ll=reg.marker.getLatLng();
  var d=dist(ll.lat,ll.lng,v.lat,v.lon);
  if(d>3&&d<4000){var t=Math.min(1,120/Math.max(d,1));reg.marker.setLatLng([ll.lat+(v.lat-ll.lat)*t,ll.lng+(v.lon-ll.lng)*t]);}
  else if(d>=4000)reg.marker.setLatLng([v.lat,v.lon]);
  if(seguir){var c=T.mapa.getCenter(),m=reg.marker.getLatLng();if(Math.abs(m.lat-c.lat)>0.00002||Math.abs(m.lng-c.lng)>0.00002)T.mapa.panTo(m,{animate:false});}
 },500);
}
})();

(function(){
'use strict';
var T=window.Transit;if(!T||!T.mapa||!T.veiculos)return;
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}
function limparId(id){return String(id||'').replace(/^(\[[^\]]+\])+/,'');}
var sel=null,seguir=false,rota=L.layerGroup().addTo(T.mapa),padrao=null,padraoId=null,cache={};
function fechar(){sel=null;seguir=false;padrao=null;padraoId=null;rota.clearLayers();$('veiculoCaixa').classList.remove('aberta');}
$('fecharVeiculo').addEventListener('click',fechar);
$('vcSeguir').addEventListener('click',function(){seguir=!seguir;$('vcSeguir').textContent=seguir?'⏸ Parar':'▶ Seguir';atualizar();});
function atualizar(){if(sel)$('veiculoCaixa').classList.add('aberta');
 if(!sel||!T.veiculos.has(sel))return;
 var v=T.veiculos.get(sel);
 $('vcLinha').textContent='Linha '+(v.linha||'sem dados');
 var destino=(padrao&&padrao.headsign)||v.destino||'';
 $('vcDestino').textContent=destino?'→ '+destino:'→ —';
 var prox=v.paragem||'sem dados';
 if(padrao&&padrao.paragens.length&&!v.paragem){var md=1e18,m=null;padrao.paragens.forEach(function(p){var d=dist(v.lat,v.lon,p.lat,p.lon);if(d<md){md=d;m=p;}});if(m)prox=m.nome;}
 var vel=v.vel!=null?v.vel:v.velocidade;
 $('vcDetalhes').innerHTML='🚏 Próxima paragem: '+esc(prox)+' · Velocidade: '+(vel!=null&&isFinite(vel)?Math.round(vel)+' km/h':'sem dados');
}
function carregarRotaCarris(v,rota){var linha=String(v.linha||'').trim();var el=document.getElementById('vcRota');if(el)el.textContent='A carregar traçado da linha '+linha+'…';var q='[out:json][timeout:25];relation["type"="route"]["route"~"bus|tram"]["ref"="'+linha.replace(/[^A-Za-z0-9]/g,'')+'"](38.60,-9.40,38.90,-9.00);out geom;';fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)}).then(function(r){return r.json();}).then(function(d){var rels=(d.elements||[]).filter(function(e){return e.type==='relation';});var melhor=null,md=1e18;rels.forEach(function(r){(r.members||[]).forEach(function(m){(m.geometry||[]).forEach(function(g){var dd=Math.hypot(v.lat-g.lat,v.lon-g.lon);if(dd<md){md=dd;melhor=r;}});});});if(!melhor||md>0.03){if(el)el.textContent='Traçado: sem dados para a linha '+linha+' perto deste veículo.';return;}rota.clearLayers();(melhor.members||[]).forEach(function(m){if(m.type==='way'&&m.geometry&&m.geometry.length>1){var pts=m.geometry.map(function(g){return[g.lat,g.lon];});L.polyline(pts,{color:'#ffffff',weight:14,opacity:.95,interactive:false}).addTo(rota);L.polyline(pts,{color:'#0066ff',weight:8,opacity:1,interactive:false}).addTo(rota);}});if(el)el.textContent='Linha azul: traçado da linha '+linha+' (OpenStreetMap; GTFS-RT Carris não inclui shape). A seguir o veículo.';}).catch(function(){if(el)el.textContent='Traçado Carris: sem dados agora.';});}function carregarRota(v){
 rota.clearLayers();padrao=null;
 var pid=limparId(v.patternId||v.pattern||'');
 if(v.op!=='metropolitana'||!pid){carregarRotaCarris(v,rota);return;}if(false){$('vcRota').textContent='Traçado/paragens: sem dados na fonte ao vivo da Carris — sem linha inventada.';atualizar();return;}
 padraoId=pid;$('vcRota').textContent='A carregar rota azul e paragens do padrão '+pid+'…';
 var prom=cache[pid]||(cache[pid]=fetch('https://api.carrismetropolitana.pt/patterns/'+encodeURIComponent(pid)).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();}));
 prom.then(function(dados){
  if(!sel||padraoId!==pid)return;
  var p=Array.isArray(dados)?dados[0]:dados;if(!p)throw new Error('vazio');
  var paragens=(p.path||[]).map(function(e){var s=e.stop||e;return{id:s.id||s.stop_id||e.stop_id,nome:s.name||s.stop_name||e.stop_name||'Paragem',lat:+(s.lat!=null?s.lat:s.stop_lat),lon:+(s.lon!=null?s.lon:s.stop_lon)};}).filter(function(s){return isFinite(s.lat)&&isFinite(s.lon);});
  padrao={headsign:p.headsign||'',paragens:paragens};
  var pontos=paragens.map(function(s){return[s.lat,s.lon];});rota.clearLayers();
  if(pontos.length>1){L.polyline(pontos,{color:'#ffffff',weight:14,opacity:.95,interactive:false}).addTo(rota);L.polyline(pontos,{color:'#1e90ff',weight:8,opacity:1,interactive:false}).addTo(rota);}
  paragens.forEach(function(s){var m=L.circleMarker([s.lat,s.lon],{radius:4,color:'#1e90ff',weight:2,fillColor:'#fff',fillOpacity:1});m.bindTooltip(s.nome);m.on('click',function(){$('vcParagem').textContent='🚏 '+s.nome+' — a carregar chegadas…';fetch('https://api.carrismetropolitana.pt/stops/'+encodeURIComponent(limparId(s.id))+'/realtime').then(function(r){return r.json();}).then(function(d){var l=Array.isArray(d)?d:[];$('vcParagem').innerHTML='🚏 <strong>'+esc(s.nome)+'</strong><br>'+(l.length?l.slice(0,6).map(function(a){return 'Linha '+esc(a.line_id||'')+(a.headsign?' → '+esc(a.headsign):'')+' · '+esc(String(a.estimated_arrival||a.scheduled_arrival||'').slice(0,19));}).join('<br>'):'Chegadas: sem dados agora.');}).catch(function(){$('vcParagem').textContent='Chegadas: sem dados.';});});m.addTo(rota);});
  $('vcRota').textContent=pontos.length>1?'Linha azul entre as '+paragens.length+' paragens do padrão oficial (fonte sem shape da estrada). Toque numa paragem para chegadas.':'Rota: sem dados no padrão.';
  atualizar();
 }).catch(function(){delete cache[pid];if(padraoId===pid)$('vcRota').textContent='Rota/paragens: sem dados (padrão não respondeu). Seguimento continua.';});
}
function selecionar(chave){
 if(!T.veiculos.has(chave))return;
 sel=chave;seguir=true;$('vcSeguir').textContent='⏸ Parar';
 $('veiculoCaixa').classList.add('aberta');$('vcParagem').innerHTML='';
 var v=T.veiculos.get(chave);
 if(v.marker)T.mapa.setView(v.marker.getLatLng(),Math.max(T.mapa.getZoom(),15));
 atualizar();carregarRota(v);
}
function ligar(){
 T.veiculos.forEach(function(v,chave){if(v.marker&&!v.marker._transitApp2){v.marker._transitApp2=true;v.marker.unbindPopup();v.marker.on('click',function(){selecionar(chave);});}});
 if(sel&&!T.veiculos.has(sel))$('veiculoCaixa').classList.add('aberta');
 atualizar();
}
T.mapa.on('zoomend moveend',function(){if(sel)$('veiculoCaixa').classList.add('aberta');});T.mapa.on('dragstart',function(){if(seguir){seguir=false;$('vcSeguir').textContent='▶ Seguir';atualizar();}});
setInterval(ligar,1000);ligar();
setInterval(function(){
 if(!sel||!T.veiculos.has(sel))return;
 var v=T.veiculos.get(sel);if(!v.marker)return;
 var ll=v.marker.getLatLng(),d=dist(ll.lat,ll.lng,v.lat,v.lon);
 if(d>3&&d<4000){var t=Math.min(1,150/Math.max(d,1));v.marker.setLatLng([ll.lat+(v.lat-ll.lat)*t,ll.lng+(v.lon-ll.lng)*t]);}
 else if(d>=4000)v.marker.setLatLng([v.lat,v.lon]);
 if(seguir){var c=T.mapa.getCenter(),m=v.marker.getLatLng();if(Math.abs(m.lat-c.lat)>0.00002||Math.abs(m.lng-c.lng)>0.00002)T.mapa.panTo(m,{animate:false});}
},500);
})();

(function(){
'use strict';
var old=document.getElementById('planear');if(!old)return;
var btn=old.cloneNode(true);old.parentNode.replaceChild(btn,old);
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}
btn.addEventListener('click',function(){
 var o=$('origem').value.trim(),d=$('destino').value.trim(),res=$('planoRes');
 if(!o||!d){res.textContent='Indique origem e destino.';return;}
 res.textContent='A comparar…';
 fetch('https://api.carrismetropolitana.pt/stops').then(function(r){return r.json();}).then(function(l){
  function find(q){var n=norm(q);return l.filter(function(p){return norm(p.name).indexOf(n)>-1;})[0];}
  var A=find(o),B=find(d);
  if(!A||!B){res.innerHTML='Origem ou destino não encontrado — sem dados. <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(o+', Lisboa')+'&destination='+encodeURIComponent(d+', Lisboa')+'">Itinerário externo</a>';return;}
  var comuns=(A.lines||[]).filter(function(x){return (B.lines||[]).indexOf(x)>-1;});
  res.innerHTML='<div class="cartao"><strong>'+esc(A.name)+' → '+esc(B.name)+'</strong> · '+(dist(+A.lat,+A.lon,+B.lat,+B.lon)/1000).toFixed(1)+' km em linha reta<br>'+(comuns.length?'✅ Linha(s) direta(s): <strong>'+esc(comuns.join(', '))+'</strong>':'⚠ Sem linha direta comum; transbordo não calculado aqui — sem dados de itinerário completo.')+'<br>Linhas origem: '+esc((A.lines||[]).join(', ')||'sem dados')+'<br>Linhas destino: '+esc((B.lines||[]).join(', ')||'sem dados')+'</div><p><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(o+', Lisboa')+'&destination='+encodeURIComponent(d+', Lisboa')+'">Itinerário completo (Google Maps, externo)</a> · <a href="atrasos/">Atrasos</a></p>';
 }).catch(function(){res.textContent='Planeador: sem dados (fonte não respondeu).';});
});
})();
/* mapa-posicao-20261229: banner, botoes/filtros, mapa alto logo abaixo, modulos abaixo */(function(){var n=0;function por(){n++;var w=document.getElementById('mapaWrap')||document.getElementById('mapa');var a=document.querySelector('.barra');if(w&&a&&a.parentNode){var m=document.getElementById('mapa');if(m){m.style.height='calc(100dvh - 252px)';m.style.minHeight='430px';}if(a.nextElementSibling!==w){a.parentNode.insertBefore(w,a.nextSibling);setTimeout(function(){window.dispatchEvent(new Event('resize'));},60);}var s=document.getElementById('appTransit');if(s&&s.parentNode&&w.nextElementSibling!==s&&(w.compareDocumentPosition(s)&2)){w.parentNode.insertBefore(s,w.nextSibling);}}var mods=[].slice.call(document.querySelectorAll('#appTransit,section,.cartao'));mods.reverse().forEach(function(el){if(el!==w&&!el.contains(w)&&!w.contains(el)&&(w.compareDocumentPosition(el)&2)&&!(el.closest&&el.closest('.transitAbas'))){w.parentNode.insertBefore(el,w.nextSibling);}});if(n>300)clearInterval(t);}var t=setInterval(por,400);por();})();
