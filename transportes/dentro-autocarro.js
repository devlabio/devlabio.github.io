/* Dentro do autocarro: correlacao de trajetoria GPS <-> veiculo oficial.
   Metropolitana + Carris Lisboa/elettricos. Posicao do veiculo estimada entre
   atualizacoes oficiais pela velocidade/rumo das ultimas posicoes oficiais
   (cap 45s), corrigida a cada posicao oficial nova. Sem dados inventados. */
(function(){
if(window.__transitDentro)return;window.__transitDentro=true;
var gps=null,gpsAnt=null,velGps=0,rumoGps=null,veiculos={},candidato=null,confirmacoes=0,ativo=null,grupo=null,aviso=null,ultimoVisto=0;
function mapaOk(){return typeof mapa!=='undefined'&&mapa&&typeof L!=='undefined';}
function dist(a,b){var R=6371000,dLat=(b[0]-a[0])*Math.PI/180,dLon=(b[1]-a[1])*Math.PI/180;var x=dLon*Math.cos((a[0]+b[0])/2*Math.PI/180);return Math.sqrt(x*x+dLat*dLat)*R;}
function rumo(a,b){var y=Math.sin((b[1]-a[1])*Math.PI/180)*Math.cos(b[0]*Math.PI/180);var x=Math.cos(a[0]*Math.PI/180)*Math.sin(b[0]*Math.PI/180)-Math.sin(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.cos((b[1]-a[1])*Math.PI/180);return (Math.atan2(y,x)*180/Math.PI+360)%360;}
function difRumo(a,b){if(a==null||b==null)return 0;var d=Math.abs(a-b)%360;return d>180?360-d:d;}
function estimar(v,agora){
 if(!v.ant)return v.pos;
 var dt=(agora-v.t)/1000;if(dt<=0||dt>45)return v.pos;
 var dtAnt=(v.t-v.antT)/1000;if(dtAnt<=0)return v.pos;
 var vLat=(v.pos[0]-v.ant[0])/dtAnt,vLon=(v.pos[1]-v.ant[1])/dtAnt;
 var vel=Math.sqrt(Math.pow(vLat*111320,2)+Math.pow(vLon*111320*Math.cos(v.pos[0]*Math.PI/180),2));
 if(vel>25)return v.pos;
 return [v.pos[0]+vLat*dt,v.pos[1]+vLon*dt];
}
function registar(id,dados){
 var agora=Date.now();var v=veiculos[id];
 if(v&&(v.pos[0]!==dados.pos[0]||v.pos[1]!==dados.pos[1])){dados.ant=v.pos;dados.antT=v.t;}
 else if(v){dados.ant=v.ant;dados.antT=v.antT;}
 dados.t=v&&v.pos[0]===dados.pos[0]&&v.pos[1]===dados.pos[1]?v.t:agora;
 veiculos[id]=dados;
}
async function buscarMetro(){
 try{var r=await fetch('https://api.carrismetropolitana.pt/v2/vehicles');if(!r.ok)return;var lista=await r.json();
 (lista||[]).forEach(function(v){var lat=Number(v.lat),lon=Number(v.lon);if(!isFinite(lat)||!isFinite(lon))return;registar('m:'+(v.id||v.vehicle_id||(v.line_id+'_'+v.pattern_id)),{linha:String(v.line_id||''),destino:v.headsign||'',pos:[lat,lon],vel:Number(v.speed)||0,pattern:v.pattern_id,fonte:'metro'});});}catch(e){}
}
function varint(b,p){var r=0n,s=0n;while(p.i<b.length){var x=b[p.i++];r|=BigInt(x&127)<<s;if(!(x&128))break;s+=7n;}return r;}
function campos(b){var p={i:0},o={};while(p.i<b.length){var chave=Number(varint(b,p));if(!chave)break;var num=chave>>3,tipo=chave&7,val=null;if(tipo===0){val=varint(b,p);}else if(tipo===2){var n=Number(varint(b,p));val=b.slice(p.i,p.i+n);p.i+=n;}else if(tipo===5){val=b.slice(p.i,p.i+4);p.i+=4;}else if(tipo===1){val=b.slice(p.i,p.i+8);p.i+=8;}else break;if(!o[num])o[num]=[];o[num].push(val);}return o;}
function texto(b){return b?new TextDecoder().decode(b):'';}
function float32(b){return b?new DataView(b.buffer,b.byteOffset,4).getFloat32(0,true):NaN;}
async function buscarCarris(){
 try{var r=await fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/realtime/vehiclepositions');if(!r.ok)return;var feed=campos(new Uint8Array(await r.arrayBuffer()));
 (feed[2]||[]).forEach(function(ent){var e=campos(ent);if(!e[4])return;var v=campos(e[4][0]);if(!v[1]||!v[2])return;var viagem=campos(v[1][0]),pos=campos(v[2][0]);var linha=texto(viagem[5]&&viagem[5][0]).split('_')[0].toUpperCase();var lat=float32(pos[1]&&pos[1][0]),lon=float32(pos[2]&&pos[2][0]);if(!linha||!isFinite(lat)||!isFinite(lon))return;registar('c:'+texto(viagem[1]&&viagem[1][0]),{linha:linha,destino:'',pos:[lat,lon],vel:0,fonte:'carris'});});}catch(e){}
}
function limparAtivo(){ativo=null;candidato=null;confirmacoes=0;if(grupo&&mapaOk()){try{mapa.removeLayer(grupo);}catch(e){}grupo=null;}if(aviso){aviso.remove();aviso=null;}}
async function desenharTrajeto(v){
 if(v.fonte!=='metro'||!v.pattern)return;
 try{
  var pid=String(v.pattern).replace(/^(\[[^\]]+\])+/,'');
  var padrao=await (await fetch('https://api.carrismetropolitana.pt/v2/patterns/'+encodeURIComponent(pid))).json();
  if(Array.isArray(padrao))padrao=padrao[0];
  if(!padrao)return;
  var coords=[];
  if(padrao.shape_id){try{var forma=await (await fetch('https://api.carrismetropolitana.pt/v2/shapes/'+encodeURIComponent(padrao.shape_id))).json();var pts=(forma&&forma.points)||[];coords=pts.map(function(p){return[Number(p.shape_pt_lat),Number(p.shape_pt_lon)];}).filter(function(p){return isFinite(p[0])&&isFinite(p[1]);});}catch(e){}}
  var stops=await (await fetch('https://api.carrismetropolitana.pt/v2/stops')).json();
  var mapaStops={};(stops||[]).forEach(function(s){mapaStops[s.id]=s;});
  var pontos=(padrao.path||[]).map(function(p){return mapaStops[p.stop_id];}).filter(Boolean);
  if(coords.length<2)coords=pontos.map(function(s){return[Number(s.lat),Number(s.lon)];});
  if(!grupo||coords.length<2)return;
  L.polyline(coords,{color:'#1565c0',weight:6,opacity:.95}).addTo(grupo);
  pontos.forEach(function(s){L.circleMarker([Number(s.lat),Number(s.lon)],{radius:5,color:'#1565c0',weight:3,fillColor:'#fff',fillOpacity:1}).addTo(grupo);});
  if(padrao.headsign&&aviso)aviso.textContent='Esta dentro do autocarro '+v.linha+' em direcao a '+padrao.headsign;
 }catch(e){}
}
function ativar(v){
 ativo=v;ultimoVisto=Date.now();
 if(!mapaOk())return;
 grupo=L.layerGroup().addTo(mapa);
 L.circle(gps,{radius:35,color:'#2e7d32',weight:4,fillColor:'#2e7d32',fillOpacity:.18}).addTo(grupo);
 var mapaEl=document.getElementById('mapa');
 aviso=document.createElement('div');
 aviso.style.cssText='position:absolute;z-index:1200;left:10px;right:10px;top:64px;background:#2e7d32d9;color:#fff;border-radius:12px;padding:9px 11px;font:700 14px system-ui;text-align:center';
 aviso.textContent='Esta dentro do autocarro '+v.linha+(v.destino?' em direcao a '+v.destino:'');
 if(mapaEl)mapaEl.appendChild(aviso);
 desenharTrajeto(v);
}
function avaliar(){
 if(!gps)return;
 var agora=Date.now();
 if(ativo){
  var va=veiculos[ativo.id];
  if(va&&dist(gps,estimar(va,agora))<250)ultimoVisto=agora;
  if(agora-ultimoVisto>90000||velGps<2&&agora-ultimoVisto>30000)limparAtivo();
  return;
 }
 if(velGps<10){candidato=null;confirmacoes=0;return;}
 var melhor=null,melhorD=1e9;
 Object.keys(veiculos).forEach(function(id){
  var v=veiculos[id];var est=estimar(v,agora);var d=dist(gps,est);
  if(d>150)return;
  var velV=v.vel;
  if(v.ant){var dt=(v.t-v.antT)/1000;if(dt>0)velV=dist(v.ant,v.pos)/dt*3.6;}
  if(velV>0&&Math.abs(velV-velGps)>22)return;
  if(v.ant&&difRumo(rumoGps,rumo(v.ant,v.pos))>70)return;
  if(d<melhorD){melhorD=d;melhor={id:id,linha:v.linha,destino:v.destino,pattern:v.pattern,fonte:v.fonte};}
 });
 if(!melhor){candidato=null;confirmacoes=0;return;}
 if(candidato===melhor.id)confirmacoes++;else{candidato=melhor.id;confirmacoes=1;}
 if(confirmacoes>=3)ativar(melhor);
}
function aoPosicao(pos){
 var lat=pos.coords.latitude,lon=pos.coords.longitude;
 if(!isFinite(lat)||!isFinite(lon))return;
 var agora=pos.timestamp||Date.now();
 if(gpsAnt){var dt=(agora-gpsAnt.t)/1000;if(dt>=2){var d=dist(gpsAnt.pos,[lat,lon]);velGps=d/dt*3.6;if(d>8)rumoGps=rumo(gpsAnt.pos,[lat,lon]);gpsAnt={pos:[lat,lon],t:agora};}}
 else gpsAnt={pos:[lat,lon],t:agora};
 if(pos.coords.speed!=null&&isFinite(pos.coords.speed))velGps=pos.coords.speed*3.6;
 if(pos.coords.heading!=null&&isFinite(pos.coords.heading))rumoGps=pos.coords.heading;
 gps=[lat,lon];
 avaliar();
}
function ligar(){
 buscarMetro();buscarCarris();
 setInterval(buscarMetro,15000);setInterval(buscarCarris,15000);
 if(navigator.geolocation)navigator.geolocation.watchPosition(aoPosicao,function(){},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();

/* 2026-12-27 Transit: preload sem texto descritivo; Perto de si só autocarros disponíveis agora (veículo oficial ao vivo), formato 🚌 número → destino · HH:MM oficial da viagem na paragem perto do utilizador, sem estado/cor/metros; clique Perto/mapa: autocarro 3D com número e km/h, linha azul (atrás transparente, à frente forte), paragens seguintes com hora oficial compacta, outros ocultos. Backup: backup-transit-20261227-1633-preload-perto-mapa */
(function(){'use strict';if(window.__transitPertoMapa)return;window.__transitPertoMapa=1;
var API='https://api.carrismetropolitana.pt/v2/';
function limparPreload(){document.querySelectorAll('#transit-problema,#preload-transit p,#transit-loading p').forEach(function(e){e.remove();});document.querySelectorAll('#preload-transit,#transit-loading').forEach(function(el){el.querySelectorAll('div,span').forEach(function(x){var t=x.textContent.trim();if(x.children.length===0&&(/problema técnico/i.test(t)||/^v1\.1\s*—/.test(t)))x.remove();if(t==='Transit v1.0')x.textContent='Transit v1.1';});});}
limparPreload();var lp=setInterval(limparPreload,250);setTimeout(function(){clearInterval(lp);limparPreload();},9000);
var css=document.createElement('style');css.textContent='.transit-bus3d{width:96px;text-align:center;filter:drop-shadow(0 4px 5px rgba(0,0,0,.45))}.transit-bus-vel{display:inline-block;background:#ffd400;color:#111;font:700 12px system-ui,sans-serif;padding:2px 7px;border-radius:999px;border:2px solid #111;margin-top:-4px}.transit-bus-icon{background:none;border:none}.transit-paragem-label{background:none;border:none}.transit-paragem-label span{white-space:nowrap;background:rgba(255,255,255,.92);border:1px solid #1565c0;color:#0d2b45;font:600 10px system-ui,sans-serif;padding:1px 4px;border-radius:6px}';document.head.appendChild(css);
function j(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json();});}
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
var veicCache={t:0,d:[]},parCache=null,patCache={},shapeCache={};
function veiculos(){if(Date.now()-veicCache.t<12000&&veicCache.d.length)return Promise.resolve(veicCache.d);return j(API+'vehicles').then(function(d){veicCache={t:Date.now(),d:Array.isArray(d)?d:[]};return veicCache.d;});}
function paragens(){if(parCache)return Promise.resolve(parCache);return j(API+'stops').then(function(d){parCache={};(d||[]).forEach(function(s){parCache[String(s.id)]=s;});return parCache;});}
function padrao(pid){pid=String(pid||'').replace(/^\[[^\]]+\]/,'');if(!pid)return Promise.resolve(null);if(patCache[pid])return Promise.resolve(patCache[pid]);return j(API+'patterns/'+encodeURIComponent(pid)).then(function(d){var p=Array.isArray(d)?d[0]:d;patCache[pid]=p;return p;});}
function forma(sid){if(!sid)return Promise.resolve([]);if(shapeCache[sid])return Promise.resolve(shapeCache[sid]);return j(API+'shapes/'+encodeURIComponent(sid)).then(function(d){var pts=(d&&d.points?d.points:d)||[];pts=pts.slice().sort(function(a,b){return a.shape_pt_sequence-b.shape_pt_sequence;}).map(function(p){return[+p.shape_pt_lat,+p.shape_pt_lon];}).filter(function(p){return isFinite(p[0])&&isFinite(p[1]);});shapeCache[sid]=pts;return pts;});}
function dist(a,b){var R=6371000,x=(b[1]-a[1])*Math.PI/180*Math.cos((a[0]+b[0])*Math.PI/360),y=(b[0]-a[0])*Math.PI/180;return Math.sqrt(x*x+y*y)*R;}
function fmtHora(h){var m=String(h||'').match(/(\d{1,2}):(\d{2})/);return m?('0'+(+m[1]%24)).slice(-2)+':'+m[2]:null;}
function horaViagem(p,tripId,stopId){if(!p||!p.trips)return null;var t=null;p.trips.forEach(function(x){if(x.trip_id===tripId)t=x;});if(!t||!t.schedule)return null;var e=null;t.schedule.forEach(function(s){if(String(s.stop_id)===String(stopId))e=s;});return e?fmtHora(e.arrival_time_24h||e.departure_time_24h):null;}
var aFiltrar=false;
function filtrarPerto(force){var lista=document.getElementById('perto-lista');var botoes=[].slice.call(document.querySelectorAll('#linhas-perto button'));
if(aFiltrar)return;var itens=lista?[].slice.call(lista.children).filter(function(el){return el.textContent.indexOf('🚌')>=0;}):[];
if(!itens.length&&!botoes.length)return;
if(lista&&!force){var sig=itens.map(function(el){return el.textContent+'|'+el.style.display;}).join('~');if(sig===lista.dataset.sigFiltrada)return;}
aFiltrar=true;
Promise.all([veiculos(),paragens()]).then(function(res){var vs=res[0],stops=res[1];
var pos=(typeof posicao!=='undefined'&&posicao)?posicao:null;var pertoIds={};
if(pos)Object.keys(stops).forEach(function(id){var s=stops[id];if(dist(pos,[+s.lat,+s.lon])<=250)pertoIds[id]=1;});
botoes.forEach(function(b){var m=b.textContent.match(/(\d{3,4}[A-Za-z]?)/);if(!m)return;var vivos=vs.some(function(v){return String(v.line_id)===m[1];});if(m[1].length>=4&&!vivos){b.style.display='none';return;}b.style.display='';b.style.color='';var novo=b.textContent.replace(/Sem confirmação|Em andamento|Parado|🟢|🔴|⚪/g,'').replace(/·\s*\d+\s*m\b/g,'').replace(/\s*·\s*·\s*/g,' · ').replace(/\s+·\s*$/,'').trim();if(b.textContent!==novo)b.textContent=novo;});
var jobs=itens.map(function(el){var m=el.textContent.match(/🚌\s*(\d{3,4}[A-Za-z]?)\s*→\s*([^·]+)/);if(!m){el.style.display='none';return Promise.resolve();}
var linha=m[1],dest=m[2].trim();
var vivos=vs.filter(function(v){return String(v.line_id)===linha&&isFinite(+v.lat)&&isFinite(+v.lon);});
if(!vivos.length){el.style.display='none';return Promise.resolve();}
var ordenados=vivos.slice().sort(function(a,b){return pos?dist(pos,[+a.lat,+a.lon])-dist(pos,[+b.lat,+b.lon]):0;});
var escolhido=ordenados[0],hora=null;
var seq=Promise.resolve();
ordenados.slice(0,4).forEach(function(v){seq=seq.then(function(){if(hora)return null;return padrao(v.pattern_id).then(function(p){if(!p||!p.path)return;var idxV=-1;p.path.forEach(function(s,i){if(String(s.stop_id)===String(v.stop_id))idxV=i;});for(var i=Math.max(0,idxV);i<p.path.length;i++){var sid=String(p.path[i].stop_id);if(pertoIds[sid]){var h=horaViagem(p,v.trip_id,sid);if(h){hora=h;escolhido=v;break;}}}}).catch(function(){});});});
return seq.then(function(){el.style.display='';el.style.color='';el.dataset.linha=linha;el.dataset.veiculo=escolhido.id||'';el.dataset.pattern=escolhido.pattern_id||'';el.dataset.trip=escolhido.trip_id||'';var novo='🚌 '+linha+' → '+dest+(hora?' · '+hora:'');if(el.textContent!==novo)el.textContent=novo;el.title=hora?('Hora prevista oficial na paragem perto de si: '+hora):'';});
});
return Promise.all(jobs).then(function(){if(lista)lista.dataset.sigFiltrada=itens.map(function(el){return el.textContent+'|'+el.style.display;}).join('~');});
}).catch(function(){}).then(function(){aFiltrar=false;});
}
var obsPerto=null;
setInterval(function(){var l=document.getElementById('perto-lista');if(l&&!obsPerto){obsPerto=new MutationObserver(function(){filtrarPerto(false);});obsPerto.observe(l,{childList:true});}filtrarPerto(false);},1000);
setInterval(function(){filtrarPerto(true);},20000);
var grupo=null,sel=null,refresh=null;
function fechar(){if(grupo&&typeof mapa!=='undefined')mapa.removeLayer(grupo);grupo=null;sel=null;document.body.classList.remove('trajeto-ativo');var r=document.getElementById('trajeto-rotulo');if(r)r.remove();if(refresh){clearInterval(refresh);refresh=null;}}
function svgBus(linha,vel){var v=(vel!=null&&isFinite(+vel))?(' · '+Math.round(+vel)+' km/h'):'';
return '<div class="transit-bus3d"><svg viewBox="0 0 96 72" width="96" height="72" aria-label="Autocarro '+esc(linha)+'">'
+'<polygon points="18,24 38,10 82,24 62,16" fill="#ffe45c" stroke="#111" stroke-width="2"/>'
+'<polygon points="18,24 62,16 62,50 18,58" fill="#ffd400" stroke="#111" stroke-width="2"/>'
+'<polygon points="62,16 82,24 82,56 62,50" fill="#f5b800" stroke="#111" stroke-width="2"/>'
+'<polygon points="23,28 57,21 57,33 23,40" fill="#bfe3ff" stroke="#111"/>'
+'<polygon points="66,23 78,28 78,39 66,35" fill="#bfe3ff" stroke="#111"/>'
+'<text x="25" y="52" font-family="system-ui" font-size="14" font-weight="800" fill="#111">'+esc(linha)+'</text>'
+'<circle cx="30" cy="58" r="7" fill="#111" stroke="#fff" stroke-width="2"/><circle cx="70" cy="54" r="7" fill="#111" stroke="#fff" stroke-width="2"/>'
+'<circle cx="76" cy="46" r="3" fill="#fff8c5" stroke="#111"/></svg>'
+'<div class="transit-bus-vel">🚌 '+esc(linha)+esc(v)+'</div></div>';}
function mostrar(v,centrar){if(typeof mapa==='undefined'||typeof L==='undefined'||!v)return;
Promise.all([padrao(v.pattern_id).catch(function(){return null;}),paragens().catch(function(){return{};})]).then(function(res){var p=res[0]||{path:[],headsign:''},stops=res[1];
return forma(p.shape_id).catch(function(){return[];}).then(function(coords){
var lat=+v.lat,lon=+v.lon;
if(!coords||coords.length<2){coords=(p.path||[]).map(function(s){var st=stops[String(s.stop_id)];return st?[+st.lat,+st.lon]:null;}).filter(Boolean);}
if(coords.length<2)coords=[[lat,lon],[lat,lon]];
var idx=0,md=1e18;coords.forEach(function(c,i){var d=dist([lat,lon],c);if(d<md){md=d;idx=i;}});
var atras=coords.slice(0,idx+1).concat([[lat,lon]]);
var frente=[[lat,lon]].concat(coords.slice(idx+1));
if(!mapa.getPane('trajeto')){mapa.createPane('trajeto');mapa.getPane('trajeto').style.zIndex=650;}
if(grupo)mapa.removeLayer(grupo);
grupo=L.layerGroup();
if(atras.length>1)L.polyline(atras,{pane:'trajeto',color:'#1565c0',weight:6,opacity:.22}).addTo(grupo);
if(frente.length>1)L.polyline(frente,{pane:'trajeto',color:'#1565c0',weight:6,opacity:.95}).addTo(grupo);
var idxV=-1;(p.path||[]).forEach(function(s,i){if(String(s.stop_id)===String(v.stop_id))idxV=i;});
(p.path||[]).slice(Math.max(0,idxV)).forEach(function(s){var st=stops[String(s.stop_id)];if(!st)return;var ll=[+st.lat,+st.lon];
L.circleMarker(ll,{pane:'trajeto',radius:5,color:'#1565c0',weight:2,fillColor:'#fff',fillOpacity:1}).addTo(grupo);
var hora=horaViagem(p,v.trip_id,s.stop_id);
L.marker(ll,{pane:'trajeto',interactive:false,icon:L.divIcon({className:'transit-paragem-label',html:'<span>'+esc(st.name||s.stop_id)+(hora?' · '+hora:'')+'</span>',iconSize:[1,1],iconAnchor:[-8,8]})}).addTo(grupo);});
L.marker([lat,lon],{pane:'trajeto',zIndexOffset:1000,icon:L.divIcon({className:'transit-bus-icon',html:svgBus(v.line_id,v.speed),iconSize:[96,96],iconAnchor:[48,66]})}).addTo(grupo);
grupo.addTo(mapa);document.body.classList.add('trajeto-ativo');sel=v;
var mapaEl=document.getElementById('mapa');var rot=document.getElementById('trajeto-rotulo');
if(mapaEl){if(!rot){rot=document.createElement('div');rot.id='trajeto-rotulo';rot.style.cssText='position:absolute;z-index:1300;left:10px;right:10px;top:10px;background:rgba(10,25,47,.92);color:#fff;border-radius:12px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;font:600 14px system-ui';mapaEl.appendChild(rot);}
rot.innerHTML='<span>🚌 '+esc(v.line_id)+' → '+esc(p.headsign||'')+'</span>';
var btn=document.createElement('button');btn.type='button';btn.textContent='Mostrar todos';btn.style.cssText='background:#ffd400;color:#111;border:0;border-radius:999px;padding:6px 10px;font-weight:700';btn.onclick=function(ev){ev.stopPropagation();fechar();};rot.appendChild(btn);}
if(centrar)mapa.fitBounds(L.latLngBounds(coords.concat([[lat,lon]])),{padding:[30,30]});
if(!refresh)refresh=setInterval(function(){if(!sel)return;veiculos().then(function(vs){var nv=null;vs.forEach(function(x){if(x.id===sel.id)nv=x;});if(!nv){var cand=vs.filter(function(x){return String(x.line_id)===String(sel.line_id)&&x.pattern_id===sel.pattern_id;});cand.sort(function(a,b){return dist([+sel.lat,+sel.lon],[+a.lat,+a.lon])-dist([+sel.lat,+sel.lon],[+b.lat,+b.lon]);});nv=cand[0];}if(nv)mostrar(nv,false);}).catch(function(){});},15000);
});}).catch(function(){});}
window.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;
if(t.closest('#trajeto-rotulo'))return;
var item=t.closest('#perto-lista > div, #perto-lista li');
if(item){var m=item.textContent.match(/(\d{3,4}[A-Za-z]?)/);if(!m)return;e.preventDefault();e.stopPropagation();
veiculos().then(function(vs){var cand=vs.filter(function(v){return String(v.line_id)===m[1]&&isFinite(+v.lat);});var escV=null;
cand.forEach(function(v){if(item.dataset.veiculo&&v.id===item.dataset.veiculo)escV=v;});
if(!escV){var pos=(typeof posicao!=='undefined'&&posicao)?posicao:null;cand.sort(function(a,b){return pos?dist(pos,[+a.lat,+a.lon])-dist(pos,[+b.lat,+b.lon]):0;});escV=cand[0];}
if(escV)mostrar(escV,true);}).catch(function(){});return;}
if(t.closest('#mapa')&&!t.closest('.leaflet-control,button,a')){
if(typeof mapa==='undefined')return;var vs=veicCache.d;if(!vs.length)return;
var pt;try{pt=mapa.mouseEventToContainerPoint(e);}catch(err){return;}
var tip=t.closest('.leaflet-tooltip');var linhaTip=tip?(tip.textContent.match(/(\d{3,4}[A-Za-z]?)/)||[])[1]:null;var melhor=null,md=1e9;vs.forEach(function(v){if(!isFinite(+v.lat))return;if(linhaTip&&String(v.line_id)!==linhaTip)return;var p=mapa.latLngToContainerPoint([+v.lat,+v.lon]);var d=Math.hypot(p.x-pt.x,p.y-pt.y);if(d<md){md=d;melhor=v;}});
if(melhor&&md<=90){e.preventDefault();e.stopPropagation();mostrar(melhor,true);}}
},true);
veiculos().catch(function(){});paragens().catch(function(){});setInterval(function(){veiculos().catch(function(){});},15000);
})();

/* 2026-12-27 A chegar: paragem do utilizador por GPS (<=250m), autocarro em movimento <=1000m dessa paragem, pattern confirmado a passar nela à frente, hora oficial da viagem. Aviso compacto fixo no fundo/meio do mapa, texto curto não extensível. Backup: backup-transit-20261227-1653-a-chegar */
(function(){'use strict';if(window.__transitAChegar)return;window.__transitAChegar=1;
var API='https://api.carrismetropolitana.pt/v2/',parCache=null,patCache={};
function j(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json();});}
function dist(a,b){var R=6371000,x=(b[1]-a[1])*Math.PI/180*Math.cos((a[0]+b[0])*Math.PI/360),y=(b[0]-a[0])*Math.PI/180;return Math.sqrt(x*x+y*y)*R;}
function fmtHora(h){var m=String(h||'').match(/(\d{1,2}):(\d{2})/);return m?('0'+(+m[1]%24)).slice(-2)+':'+m[2]:null;}
function aviso(){var mapaEl=document.getElementById('mapa');if(!mapaEl)return null;var el=document.getElementById('transit-a-chegar');
if(!el){el=document.createElement('div');el.id='transit-a-chegar';el.setAttribute('role','status');
el.style.cssText='position:absolute;z-index:1300;left:50%;bottom:12px;transform:translateX(-50%);max-width:calc(100% - 24px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;display:none;background:rgba(10,25,47,.94);color:#fff;border:1px solid rgba(255,212,0,.85);border-radius:999px;padding:7px 12px;font:700 13px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35)';
mapaEl.appendChild(el);}return el;}
function esconder(){var el=aviso();if(el)el.style.display='none';}
function padrao(pid){pid=String(pid||'').replace(/^\[[^\]]+\]/,'');if(!pid)return Promise.resolve(null);if(patCache[pid])return Promise.resolve(patCache[pid]);return j(API+'patterns/'+encodeURIComponent(pid)).then(function(d){var p=Array.isArray(d)?d[0]:d;patCache[pid]=p;return p;});}
function horaViagem(p,tripId,stopId){if(!p||!p.trips)return null;var t=null;p.trips.forEach(function(x){if(x.trip_id===tripId)t=x;});if(!t||!t.schedule)return null;var e=null;t.schedule.forEach(function(s){if(String(s.stop_id)===String(stopId))e=s;});return e?fmtHora(e.arrival_time_24h||e.departure_time_24h):null;}
var aVer=false;
function verificar(){if(aVer)return;var pos=(typeof posicao!=='undefined'&&posicao)?posicao:null;if(!pos){esconder();return;}aVer=true;
var pStops=parCache?Promise.resolve(parCache):j(API+'stops').then(function(d){parCache=d||[];return parCache;});
Promise.all([pStops,j(API+'vehicles')]).then(function(res){var stops=res[0],vs=res[1]||[];
var paragem=null,dp=1e18;stops.forEach(function(s){var d=dist(pos,[+s.lat,+s.lon]);if(d<dp){dp=d;paragem=s;}});
if(!paragem||dp>250){esconder();return null;}
var linhas=(paragem.lines||[]).map(String);
var cand=vs.filter(function(v){return isFinite(+v.lat)&&isFinite(+v.lon)&&(+v.speed>0||v.current_status==='IN_TRANSIT_TO')&&(!linhas.length||linhas.indexOf(String(v.line_id))>=0);})
.map(function(v){return{v:v,d:dist([+paragem.lat,+paragem.lon],[+v.lat,+v.lon])};})
.filter(function(x){return x.d<=1000;}).sort(function(a,b){return a.d-b.d;}).slice(0,12);
var melhor=null;var seq=Promise.resolve();
cand.forEach(function(x){seq=seq.then(function(){if(melhor)return null;return padrao(x.v.pattern_id).then(function(p){if(!p||!p.path)return;
var idxParagem=-1,idxVeiculo=-1;p.path.forEach(function(s,i){if(String(s.stop_id)===String(paragem.id))idxParagem=i;if(String(s.stop_id)===String(x.v.stop_id))idxVeiculo=i;});
if(idxParagem<0||(idxVeiculo>=0&&idxParagem<idxVeiculo))return;
var hora=horaViagem(p,x.v.trip_id,paragem.id);if(!hora)return;
melhor={linha:String(x.v.line_id),d:Math.round(x.d),hora:hora};}).catch(function(){});});});
return seq.then(function(){var el=aviso();if(!el)return;
if(!melhor){el.style.display='none';return;}
el.textContent='🚌 A chegar '+melhor.linha+' · '+melhor.d+'m · '+melhor.hora;
el.style.display='block';});
}).catch(function(){esconder();}).then(function(){aVer=false;});}
setInterval(verificar,10000);setTimeout(verificar,2000);
})();
/* Fix2 2026-12-27: deteção trajetória 2 leituras + Perto mapa. Reverter: remover bloco. */
(function(){'use strict';if(window.__transitFix2)return;window.__transitFix2=1;
var API='https://api.carrismetropolitana.pt/v2/';
var st=document.createElement('style');st.textContent=".transit-fix-ativo .leaflet-trajeto-pane{display:none!important}.transit-fix-ativo #trajeto-rotulo{display:none!important}body.transit-fix-ativo .leaflet-marker-pane .leaflet-marker-icon:not(.transit-fix-bus):not(.transit-fix-stop){display:none!important}#transit-fix-bus-badge{display:none!important}.transit-fix-bus{background:none!important;border:0!important;display:block!important;opacity:1!important;visibility:visible!important;z-index:9999!important}body.transit-fix-ativo .leaflet-transitbus-pane .leaflet-marker-icon.transit-fix-bus,body.trajeto-ativo .leaflet-transitbus-pane .leaflet-marker-icon#transit-fix-bus-badge{display:none!important}.transit-fix-bus{display:block!important;opacity:1!important;visibility:visible!important}body.transit-fix-ativo .leaflet-transitfix-pane .leaflet-marker-icon.transit-fix-stop{display:block!important;opacity:1!important;visibility:visible!important}.transit-fix-bus3d{transform:perspective(120px) rotateX(18deg);background:linear-gradient(180deg,#ffe45c,#ffb800);color:#111;border:3px solid #111;border-radius:10px;box-shadow:0 6px 14px rgba(0,0,0,.45),inset 0 -6px 0 rgba(0,0,0,.25);text-align:center;padding:3px 4px;line-height:1.05}.transit-fix-bus3d b{font-size:17px;display:block}.transit-fix-bus3d span{font-size:10px;font-weight:700}.transit-fix-stop{background:#fff;border:2px solid #0b4fd6;border-radius:50%}.transit-fix-hora{background:rgba(255,255,255,.94);border:1px solid #0b4fd6;color:#073a8a;font-weight:700;font-size:10px;padding:0 3px;border-radius:6px;box-shadow:none}.transit-fix-hora:before{display:none}body.transit-fix-ativo .leaflet-tooltip-pane .leaflet-tooltip:not(.transit-fix-hora):not(.transit-fix-buslabel){display:none!important}body.transit-fix-ativo .leaflet-overlay-pane{display:none!important}body.transit-fix-ativo .leaflet-marker-pane .leaflet-marker-icon:not(.transit-fix-bus):not(.transit-fix-stop){display:none!important}#mapa .leaflet-bottom{margin-bottom:82px}[id*=contador]{bottom:6px!important;margin-bottom:82px!important}";document.head.appendChild(st);
function j(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json();});}
function dist(a,b){var x=(b[1]-a[1])*111320*Math.cos((a[0]+b[0])*Math.PI/360),y=(b[0]-a[0])*110540;return Math.hypot(x,y);}
function rumo(a,b){var x=(b[1]-a[1])*Math.cos(a[0]*Math.PI/180),y=b[0]-a[0];return (Math.atan2(x,y)*180/Math.PI+360)%360;}
function difR(a,b){var d=Math.abs(a-b)%360;return d>180?360-d:d;}
function desloc(p,r,m){var a=r*Math.PI/180;return [p[0]+m*Math.cos(a)/110540,p[1]+m*Math.sin(a)/(111320*Math.cos(p[0]*Math.PI/180))];}
function esc(s){return String(s==null?'':s).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});}
var patCache={},parCache=null,grupo=null,rotulo=null,marcador=null,ativoId=null,seqMostrar=0,dentroId=null,ultimoMatch=0,fechando=false;
function paragens(){if(!parCache)parCache=j(API+'stops').then(function(d){var m={};(d||[]).forEach(function(s){m[String(s.id)]=s;});return m;}).catch(function(){parCache=null;return {};});return parCache;}
function coordsForma(s){var c=[];function add(x){if(Array.isArray(x)&&x.length>=2&&isFinite(+x[0])&&isFinite(+x[1])){if(Math.abs(+x[0])<=90&&Math.abs(+x[1])>90)c.push([+x[0],+x[1]]);else c.push([+x[1],+x[0]]);}else if(x&&typeof x==='object'&&isFinite(+x.lat)&&isFinite(+x.lon))c.push([+x.lat,+x.lon]);else if(x&&isFinite(+x.shape_pt_lat)&&isFinite(+x.shape_pt_lon))c.push([+x.shape_pt_lat,+x.shape_pt_lon]);}
 if(!s)return c;var g=s.geojson||s.geometry||s.shape||s;if(g&&g.coordinates){(g.type==='MultiLineString'?g.coordinates.flat():g.coordinates).forEach(add);return c;}
 var arr=Array.isArray(s)?s:(s.points||s.coordinates||[]);arr.forEach(add);return c;}
function pertoLinha(coords,cum,pt){if(!coords||coords.length<2)return null;var best=null;
 for(var i=0;i<coords.length-1;i++){var a=coords[i],b=coords[i+1],kx=111320*Math.cos(pt[0]*Math.PI/180),ky=110540;
  var ax=(a[1]-pt[1])*kx,ay=(a[0]-pt[0])*ky,bx=(b[1]-pt[1])*kx,by=(b[0]-pt[0])*ky,dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy;
  var t=L2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L2)):0,d=Math.hypot(ax+t*dx,ay+t*dy);
  if(!best||d<best.d)best={d:d,idx:i,t:t,arc:(cum?cum[i]:0)+t*dist(a,b),rumo:rumo(a,b),pos:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]};}return best;}
function padrao(pid){pid=String(pid||'').replace(/^\[[^\]]+\]/,'');if(!pid)return Promise.resolve(null);if(patCache[pid])return patCache[pid];
 patCache[pid]=Promise.all([j(API+'patterns/'+encodeURIComponent(pid)).catch(function(){return null;}),paragens()]).then(function(res){
  var p=Array.isArray(res[0])?res[0][0]:res[0];if(!p){delete patCache[pid];return null;}
  var stops=(p.path||[]).slice().sort(function(a,b){return (+a.stop_sequence||0)-(+b.stop_sequence||0);}).map(function(s){var o=res[1][String(s.stop_id)]||{};return {id:String(s.stop_id),seq:+s.stop_sequence||0,nome:o.name||s.stop_id,pos:[+o.lat,+o.lon]};}).filter(function(s){return isFinite(s.pos[0])&&isFinite(s.pos[1]);});
  var formaP=(stops.length>=2?Promise.resolve(stops):Promise.all((p.path||[]).map(function(s){return j(API+'stops/'+encodeURIComponent(s.stop_id)).then(function(o){o=Array.isArray(o)?o[0]:o;return o?{id:String(s.stop_id),seq:+s.stop_sequence||0,nome:o.name||s.stop_id,pos:[+o.lat,+o.lon]}:null;}).catch(function(){return null;});})).then(function(ss){stops=ss.filter(function(s){return s&&isFinite(s.pos[0]);});return stops;})).then(function(){return p.shape_id?j(API+'shapes/'+encodeURIComponent(String(p.shape_id).replace(/^\[[^\]]+\]/,''))).then(coordsForma).catch(function(){return [];}) : [];});
  return formaP.then(function(coords){if(!coords||coords.length<2)coords=stops.map(function(s){return s.pos;});
   var cum=[0];for(var i=1;i<coords.length;i++)cum.push(cum[i-1]+dist(coords[i-1],coords[i]));
   stops.forEach(function(s){var n=pertoLinha(coords,cum,s.pos);s.arc=n?n.arc:0;});
   return {id:pid,raw:p,coords:coords,cum:cum,stops:stops,destino:p.headsign||''};});
 }).catch(function(){delete patCache[pid];return null;});return patCache[pid];}
function horaViagem(p,tripId,stopSeq){if(!p||!p.raw||!p.raw.trips)return null;var t=null;
 p.raw.trips.forEach(function(x){if(tripId&&String(x.trip_id)===String(tripId))t=x;});
 if(!t){var agora=new Date(),mins=agora.getHours()*60+agora.getMinutes(),melhor=1e9;
  p.raw.trips.forEach(function(x){var h=(x.schedule||[]).filter(function(s){return +s.stop_sequence===stopSeq;})[0];if(!h)return;var m=String(h.arrival_time||h.departure_time||'').match(/(\d{1,2}):(\d{2})/);if(!m)return;var dm=Math.abs((+m[1]%24)*60+(+m[2])-mins);if(dm<melhor){melhor=dm;t=x;}});}
 if(!t)return null;var s=(t.schedule||[]).filter(function(x){return +x.stop_sequence===stopSeq;})[0];if(!s)return null;
 var m=String(s.arrival_time||s.departure_time||'').match(/(\d{1,2}):(\d{2})/);return m?('0'+(+m[1]%24)).slice(-2)+':'+m[2]:null;}
function iconeBus(v){var n=esc(v.linha);return L.divIcon({className:'transit-bus-icon',iconSize:[96,92],iconAnchor:[48,72],html:'<div class="transit-bus3d"><svg viewBox="0 0 96 72" width="96" height="72" aria-hidden="true"><polygon points="18,24 38,10 82,24 62,16" fill="#ffe45c" stroke="#111" stroke-width="2"/><polygon points="18,24 62,16 62,50 18,58" fill="#ffd400" stroke="#111" stroke-width="2"/><polygon points="52,46 82,30 82,48 52,64" fill="#ffcf2e" stroke="#111" stroke-width="2"/><polygon points="24,40 48,28 74,34 50,44" fill="#222" opacity=".85"/><circle cx="32" cy="62" r="6" fill="#111"/><circle cx="68" cy="56" r="6" fill="#111"/><text x="52" y="58" text-anchor="middle" font-size="15" font-weight="900" fill="#111">'+n+'</text></svg><div class="transit-bus-vel">🚌 '+n+' · '+Math.round(v.vel||0)+' km/h</div></div>'});}
function fechar(){seqMostrar++;ativoId=null;dentroId=null;if(grupo){try{mapa.removeLayer(grupo);}catch(e){}grupo=null;}marcador=null;
 if(rotulo){rotulo.remove();rotulo=null;}var bd=document.getElementById('transit-fix-bus-badge');if(bd)bd.remove();document.body.classList.remove('transit-fix-ativo');
 if(!fechando){fechando=true;var b=document.querySelector('#trajeto-rotulo button');if(b)b.click();fechando=false;}}
function mostrar(v,centrar,prefixo){if(typeof mapa==='undefined'||typeof L==='undefined'||!v||!isFinite(v.pos[0]))return;
 var minha=++seqMostrar;ativoId=v.id;document.body.classList.add('transit-fix-ativo');
 if(!mapa.getPane('transitfix')){mapa.createPane('transitfix');mapa.getPane('transitfix').style.zIndex=660;}if(!mapa.getPane('transitbus')){mapa.createPane('transitbus');mapa.getPane('transitbus').style.zIndex=950;}
 if(grupo){try{mapa.removeLayer(grupo);}catch(e){}}grupo=L.layerGroup().addTo(mapa);
 marcador=L.marker(v.pos,{pane:'transitbus',icon:iconeBus(v),zIndexOffset:10000}).addTo(grupo);
 var mapaEl=document.getElementById('mapa');
 if(!rotulo&&mapaEl){rotulo=document.createElement('div');rotulo.id='transit-fix-rotulo';rotulo.style.cssText='position:absolute;z-index:1400;left:50%;top:10px;transform:translateX(-50%);background:rgba(10,25,47,.94);color:#fff;border-radius:999px;padding:7px 8px 7px 14px;font:700 13px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center;max-width:94%';mapaEl.appendChild(rotulo);}
 function desenhaRotulo(extra){if(!rotulo)return;rotulo.innerHTML='<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(prefixo||'🚌')+' '+esc(v.linha)+(v.destino?' · '+esc(v.destino):'')+(extra?' · '+esc(extra):'')+'</span><button type="button" style="border:0;border-radius:999px;padding:6px 10px;font-weight:800;background:#fff;color:#0b4fd6;white-space:nowrap">Mostrar todos</button>';rotulo.querySelector('button').onclick=fechar;var bd=document.getElementById('transit-fix-bus-badge');if(!bd&&mapaEl){bd=document.createElement('div');bd.id='transit-fix-bus-badge';bd.style.cssText='position:absolute;z-index:1600;left:50%;top:50%;transform:translate(-50%,-110%) perspective(120px) rotateX(18deg);background:linear-gradient(180deg,#ffe45c,#ffb800);color:#111;border:3px solid #111;border-radius:12px;box-shadow:0 8px 18px rgba(0,0,0,.5);text-align:center;padding:5px 12px;line-height:1.05;pointer-events:none';mapaEl.appendChild(bd);}if(bd)bd.innerHTML='<b style="font-size:22px;display:block">'+esc(v.linha)+'</b><span style="font-size:12px;font-weight:800">'+Math.round(v.vel||0)+' km/h</span>';}
 desenhaRotulo('');if(centrar!==false)mapa.setView(v.pos,15,{animate:true});var rep=0,repInt=setInterval(function(){rep++;if(ativoId!==v.id||rep>30){clearInterval(repInt);return;}var f=veiculos[v.id];if(f){v.pos=f.pos;v.vel=f.vel;var bd=document.getElementById('transit-fix-bus-badge');if(bd)bd.innerHTML='<b style="font-size:22px;display:block">'+esc(v.linha)+'</b><span style="font-size:12px;font-weight:800">'+Math.round(v.vel||0)+' km/h</span>';}if(grupo&&!mapa.hasLayer(grupo))grupo.addTo(mapa);if(marcador&&grupo&&!grupo.hasLayer(marcador))marcador.addTo(grupo);if(marcador&&!mapa.hasLayer(marcador))marcador.addTo(mapa);if(marcador){marcador.setLatLng(v.pos);if(marcador.setIcon)marcador.setIcon(iconeBus(v));marcador.setZIndexOffset(10000);}mapa.setView(v.pos,15,{animate:false});},2000);[700,1800,3500,6000,10000,15000].forEach(function(ms){setTimeout(function(){if(ativoId===v.id){mapa.setView(v.pos,15,{animate:false});mapa.setView(v.pos,15,{animate:false});if(marcador){marcador.setLatLng(v.pos);if(marcador.setIcon)marcador.setIcon(iconeBus(v));marcador.setZIndexOffset(10000);}}},ms);});
 var pP=(v.operador==='carris')?Promise.resolve(null):padrao(v.pattern).then(function(p){if(p&&p.coords&&p.coords.length>=2){var nn=pertoLinha(p.coords,p.cum,v.pos);if(!nn||nn.d<=400)return p;}var cands=[];[0,1].forEach(function(d){[1,2,3].forEach(function(n){cands.push(v.linha+'_'+d+'_'+n);});});return Promise.all(cands.map(function(id){return padrao(id).catch(function(){return null;});})).then(function(ps){var melhor=null,md=1e18;ps.forEach(function(q){if(!q||!q.coords||q.coords.length<2)return;var n=pertoLinha(q.coords,q.cum,v.pos),score=n?n.d:1e9;if(v.paragem&&q.stops.some(function(s){return String(s.id)===String(v.paragem);}))score-=500;if(score<md){md=score;melhor=q;}});return melhor;});});
 pP.then(function(p){if(minha!==seqMostrar||ativoId!==v.id)return;
  if(!p||!p.coords||p.coords.length<2){desenhaRotulo('trajeto indisponível');return;}
  if(p.destino&&!v.destino){v.destino=p.destino;desenhaRotulo('');}
  var n=pertoLinha(p.coords,p.cum,v.pos),idx=n?n.idx:0,arcV=n?n.arc:0;
  var tras=p.coords.slice(0,idx+1).concat([v.pos]),frente=[v.pos].concat(p.coords.slice(idx+1));
  L.polyline(p.coords,{pane:'transitfix',color:'#0022ff',weight:9,opacity:1}).addTo(grupo);
  L.polyline(p.coords,{pane:'transitfix',color:'#0022ff',weight:9,opacity:1}).addTo(grupo);mapa.setView(v.pos,15,{animate:false});if(marcador){marcador.setLatLng(v.pos);if(marcador.setIcon)marcador.setIcon(iconeBus(v));marcador.setZIndexOffset(10000);}
  var mostradas=0;p.stops.forEach(function(s){var aFrente=s.arc>=arcV-30;
   var ns=pertoLinha(p.coords,p.cum,s.pos),mk=L.marker(ns?ns.pos:s.pos,{pane:'transitfix',icon:L.divIcon({className:'transit-fix-stop',iconSize:[11,11],iconAnchor:[5,5],html:''}),opacity:aFrente?1:.45}).addTo(grupo);
   if(aFrente&&mostradas<14){mostradas++;var hora=horaViagem(p,v.trip,s.seq);
    if(!hora){var eta=new Date(Date.now()+Math.max(0,s.arc-arcV)/Math.max(4,(v.vel||18)/3.6)*1000);hora='~'+('0'+eta.getHours()).slice(-2)+':'+('0'+eta.getMinutes()).slice(-2);}
    mk.bindTooltip(hora,{permanent:true,direction:'top',offset:[0,-6],className:'transit-fix-hora'});}
   mk.bindPopup('<b>'+esc(s.nome)+'</b>');});
 }).catch(function(){if(minha===seqMostrar)desenhaRotulo('trajeto indisponível');});}
window.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;var card=t.closest('#perto-lista [data-veiculo]');if(!card){if(t.closest('#mapa')&&!t.closest('button')&&typeof mapa!=='undefined'&&typeof veiculos!=='undefined'){var pt=mapa.latLngToContainerPoint(mapa.mouseEventToLatLng(e)),melhor=null,md=91;Object.keys(veiculos).forEach(function(k){var v=veiculos[k],p=mapa.latLngToContainerPoint(v.pos),dd=Math.hypot(p.x-pt.x,p.y-pt.y);if(dd<md){md=dd;melhor=v;}});if(melhor)setTimeout(function(){mostrar(melhor,true);},0);}return;}
 var d=card.dataset,v=veiculos[(d.operador||'metro')+':'+d.veiculo]||veiculos['metro:'+d.veiculo]||veiculos['carris:'+d.veiculo]||{id:(d.operador||'metro')+':'+d.veiculo,operador:d.operador||'metro',linha:d.linha||'',pattern:d.pattern||'',pos:[+(d.lat||d.latitude),+(d.lon||d.longitude)],destino:d.destino||'',vel:+d.velocidade||0,trip:d.trip||''};if(d.pattern)v.pattern=d.pattern;if(d.linha)v.linha=d.linha;
 var me=document.getElementById('mapa');if(me)me.scrollIntoView({behavior:'smooth',block:'center'});if(isFinite(v.pos[0])&&isFinite(v.pos[1]))mostrar(v,true);buscar().then(function(){var f=veiculos[v.id];if(f&&ativoId===v.id){v.pos=f.pos;v.vel=f.vel;mostrar(v,true);}});},true);
var veiculos={},historico=[],candidato=null,recusados={},perguntado={},aAvaliar=false,seqAnterior={};
function registar(v){if(!v.id||!isFinite(v.pos[0]))return;var ant=veiculos[v.id];if(ant&&dist(ant.pos,v.pos)>15){v.ant=ant.pos;v.antT=ant.t;}else if(ant){v.ant=ant.ant;v.antT=ant.antT;}veiculos[v.id]=v;}
function buscarMetro(){return j(API+'vehicles').then(function(d){(d||[]).forEach(function(x){registar({id:'metro:'+x.id,operador:'metro',linha:String(x.line_id||''),pattern:x.pattern_id||'',trip:x.trip_id||'',paragem:x.stop_id||'',pos:[+x.lat,+x.lon],vel:+x.speed||0,rumo:(x.bearing==null?null:+x.bearing),t:+x.timestamp||Date.now(),destino:''});});}).catch(function(){});}
function campos(buf){var out={},i=0;function varint(){var r=0,s=0;while(i<buf.length){var b=buf[i++];r+=(b&127)*Math.pow(2,s);if(!(b&128))break;s+=7;}return r;}
 while(i<buf.length){var tag=varint(),num=Math.floor(tag/8),wire=tag%8;if(!num)break;
  if(wire===0){(out[num]=out[num]||[]).push(varint());}
  else if(wire===2){var len=varint();(out[num]=out[num]||[]).push(buf.slice(i,i+len));i+=len;}
  else if(wire===5){(out[num]=out[num]||[]).push(buf.slice(i,i+4));i+=4;}
  else if(wire===1){(out[num]=out[num]||[]).push(buf.slice(i,i+8));i+=8;}else break;}return out;}
function texto(b){try{return new TextDecoder().decode(b);}catch(e){return '';}}
function f32(b){if(!b||b.length<4)return NaN;return new DataView(b.buffer,b.byteOffset,4).getFloat32(0,true);}
function buscarCarris(){return fetch('https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/realtime/vehiclepositions').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();}).then(function(ab){
 var feed=campos(new Uint8Array(ab));(feed[2]||[]).forEach(function(ent){var e=campos(ent);if(!e[4])return;var vp=campos(e[4][0]);if(!vp[2])return;
  var p=campos(vp[2][0]),viagem=vp[1]?campos(vp[1][0]):{},desc=vp[8]?campos(vp[8][0]):{},linha=viagem[5]?texto(viagem[5][0]):'';if(!linha)return;
  registar({id:'carris:'+(desc[1]?texto(desc[1][0]):''),operador:'carris',linha:linha,pattern:'',trip:viagem[1]?texto(viagem[1][0]):'',pos:[f32(p[1]&&p[1][0]),f32(p[2]&&p[2][0])],vel:p[5]?f32(p[5][0])*3.6:0,rumo:p[3]?f32(p[3][0]):null,t:vp[5]?vp[5][0]*1000:Date.now(),destino:''});});}).catch(function(){});}
function buscar(){return Promise.all([buscarMetro(),buscarCarris()]).then(function(){var agora=Date.now();Object.keys(veiculos).forEach(function(k){if(agora-veiculos[k].t>240000)delete veiculos[k];});
 if(dentroId&&veiculos[dentroId]&&marcador){var v=veiculos[dentroId];marcador.setLatLng(v.pos);if(marcador.setIcon)marcador.setIcon(iconeBus(v));}avaliar();});}
if(navigator.geolocation)navigator.geolocation.watchPosition(function(p){var c=p.coords;historico.push({pos:[c.latitude,c.longitude],t:p.timestamp||Date.now(),vel:(c.speed==null?null:c.speed*3.6),rumo:(c.heading==null||isNaN(c.heading)?null:c.heading),acc:c.accuracy||999});
 var lim=Date.now()-120000;historico=historico.filter(function(h){return h.t>=lim;});avaliar();},function(){},{enableHighAccuracy:true,maximumAge:2000,timeout:15000});
function estadoUser(){var agora=Date.now(),h=historico[historico.length-1];
 if(!h){if(typeof posicao!=='undefined'&&posicao)return {pos:posicao,t:agora,vel:null,rumo:null,acc:50};return null;}
 var vel=h.vel,rumoU=h.rumo,antes=null,i;
 for(i=historico.length-1;i>=0;i--){if(h.t-historico[i].t>=12000){antes=historico[i];break;}}
 if(antes){var d=dist(antes.pos,h.pos),dt=(h.t-antes.t)/1000;if(dt>0)vel=d/dt*3.6;if(d>18)rumoU=rumo(antes.pos,h.pos);}
 return {pos:h.pos,t:h.t,vel:vel,rumo:rumoU,acc:h.acc};}
function estimar(v,agora){var idade=Math.max(0,(agora-v.t)/1000),vel=v.vel||0,r=v.rumo;
 if(v.ant&&v.antT&&v.t>v.antT){var dv=dist(v.ant,v.pos)/((v.t-v.antT)/1000)*3.6;if(dv>2&&dv<90)vel=vel?(vel+dv)/2:dv;if(dist(v.ant,v.pos)>20)r=rumo(v.ant,v.pos);}
 var m=Math.min(Math.min(idade,100)*vel/3.6,520);
 return {pos:(r==null||vel<2)?v.pos:desloc(v.pos,r,m),vel:vel,rumo:r,idade:idade};}
function pergunta(v){var mapaEl=document.getElementById('mapa');if(!mapaEl||(perguntado[v.id]&&Date.now()-perguntado[v.id]<180000))return;perguntado[v.id]=Date.now();
 var el=document.getElementById('transit-fix-pergunta');if(el)el.remove();
 el=document.createElement('div');el.id='transit-fix-pergunta';el.style.cssText='position:absolute;z-index:1500;left:50%;bottom:54px;transform:translateX(-50%);background:rgba(10,25,47,.96);color:#fff;border-radius:999px;padding:8px 8px 8px 16px;font:800 15px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.4);display:flex;gap:8px;align-items:center;white-space:nowrap';
 el.innerHTML='<span>Estás no '+esc(v.linha)+'?</span><button data-r="sim" style="border:0;border-radius:999px;padding:7px 14px;font-weight:900;background:#22c55e;color:#fff">Sim</button><button data-r="nao" style="border:0;border-radius:999px;padding:7px 14px;font-weight:900;background:#fff;color:#111">Não</button>';
 mapaEl.appendChild(el);
 el.querySelector('[data-r=sim]').onclick=function(){el.remove();ativar(v);};
 el.querySelector('[data-r=nao]').onclick=function(){el.remove();recusados[v.id]=Date.now()+600000;candidato=null;};
 setTimeout(function(){if(el.parentNode)el.remove();},45000);}
function ativar(v){dentroId=v.id;ultimoMatch=Date.now();candidato=null;
 document.querySelectorAll('#mapa > div').forEach(function(el){if(/Dentro do/.test(el.textContent||''))el.remove();});
 mostrar(v,true,'🚌 Estás no');}
function avaliar(){if(aAvaliar)return;var u=estadoUser();if(!u||Date.now()-u.t>60000)return;var agora=Date.now(),lista=[];
 Object.keys(veiculos).forEach(function(k){var v=veiculos[k];if(recusados[v.id]&&recusados[v.id]>agora)return;
  var e=estimar(v,agora),d=dist(u.pos,e.pos);if(d>460)return;
  var score=36*Math.exp(-d/190);
  if(u.vel!=null&&(u.vel>3||e.vel>3))score+=20*Math.exp(-Math.abs(u.vel-e.vel)/20);else score+=11;
  if(u.rumo!=null&&e.rumo!=null&&u.vel>7&&e.vel>7)score+=19*(1-difR(u.rumo,e.rumo)/180);else score+=9;
  lista.push({v:v,e:e,d:d,score:score,shape:0,temShape:false});});
 lista.sort(function(a,b){return b.score-a.score;});lista=lista.slice(0,6);
 if(!lista.length){if(dentroId&&agora-ultimoMatch>120000)fechar();return;}
 aAvaliar=true;
 Promise.all(lista.map(function(x){if(x.v.operador!=='metro'||!x.v.pattern)return null;return padrao(x.v.pattern).then(function(p){if(!p||p.coords.length<2)return;
  var nu=pertoLinha(p.coords,p.cum,u.pos),nv=pertoLinha(p.coords,p.cum,x.e.pos);if(!nu||!nv)return;x.temShape=true;
  var s=13*Math.exp(-nu.d/70)+7*Math.exp(-Math.abs(nu.arc-nv.arc)/260);
  if(u.rumo!=null&&u.vel>7)s+=5*(1-difR(u.rumo,nu.rumo)/180);else s+=2.5;
  var seqU=null,seqV=null,dU=1e18;p.stops.forEach(function(sp){var dd=dist(u.pos,sp.pos);if(dd<dU){dU=dd;seqU=sp.seq;}if(String(sp.id)===String(x.v.paragem))seqV=sp.seq;});
  if(seqU!=null&&seqV!=null&&seqU>=seqV-1&&seqU<=seqV+2)s+=3;
  if(seqAnterior[p.id]!=null&&seqU!=null&&seqU>seqAnterior[p.id])s+=2;if(seqU!=null)seqAnterior[p.id]=seqU;
  x.shape=Math.min(25,s);x.dShape=nu.d;}).catch(function(){});})).then(function(){
  aAvaliar=false;lista.forEach(function(x){x.total=x.temShape?x.score+x.shape:x.score/0.75;});lista.sort(function(a,b){return b.total-a.total;});
  var top=lista[0],seg=lista[1];if(!top)return;
  if(dentroId){if(top.v.id===dentroId&&top.total>=38)ultimoMatch=agora;else if(agora-ultimoMatch>120000)fechar();return;}
  var parado=(u.vel==null||u.vel<3);
  if(parado&&top.d>130&&!(top.dShape!=null&&top.dShape<28&&top.d<90))return;
  if(top.total<50)return;
  if(!candidato||candidato.id!==top.v.id)candidato={id:top.v.id,n:1,ultima:agora};
  else if(agora-candidato.ultima>=3000){candidato.n++;candidato.ultima=agora;}
  if(candidato.n<2)return;
  var margem=seg?top.total-seg.total:99;
  if(top.total>=74&&margem>=11)ativar(top.v);else if(top.total>=54)pergunta(top.v);
 }).catch(function(){aAvaliar=false;});}
buscar();setInterval(buscar,15000);setInterval(avaliar,5000);setInterval(function(){document.querySelectorAll('body *').forEach(function(el){if(el.children.length===0&&/num raio de/.test(el.textContent||'')){var p=el;for(var i=0;i<3&&p;i++){p.style.bottom='96px';p.style.marginBottom='0';p=p.parentElement;}}});},2000);
})();

/* Fix3 2026-12-27: sem distintivo enorme; linha opaca forte; centrar icone live. Reverter: apagar este bloco. */
(function(){var st=document.createElement('style');st.textContent='#transit-fix-bus-badge{display:none!important;visibility:hidden!important}body.trajeto-ativo .leaflet-pane path[fill="none"],body.transit-fix-ativo .leaflet-pane path[fill="none"],.leaflet-pane path[fill="none"]{stroke:#0022ff!important;stroke-opacity:1!important;stroke-width:9px!important}.leaflet-trajeto-pane,.leaflet-transitbus-pane{display:block!important;visibility:visible!important;opacity:1!important}.transit-bus-icon{visibility:visible!important;opacity:1!important;width:96px!important;height:92px!important;background:transparent!important;border:0!important}.transit-bus-icon svg{width:96px!important;height:72px!important;display:block}';document.head.appendChild(st);var ultimo=0;setInterval(function(){var els=document.querySelectorAll('div');for(var i=0;i<els.length;i++){if(els[i].children.length<3&&/num raio de/.test(els[i].textContent)){els[i].style.bottom='6px';}}},1000);setInterval(function(){var bd=document.getElementById('transit-fix-bus-badge');if(bd)bd.remove();try{if(typeof mapa==='undefined'||!mapa||!mapa.panBy)return;var ics=document.querySelectorAll('.transit-bus-icon'),ic=null;var rot=(document.body.innerText||'').match(/🚌\s*(\d{3,4})\s*·/),linha=rot?rot[1]:null;for(var i=0;i<ics.length;i++){if(ics[i].getBoundingClientRect().width>10&&(!linha||ics[i].textContent.indexOf(linha)>=0)){ic=ics[i];break;}}if(!ic)return;var r=ic.getBoundingClientRect(),m=document.getElementById('mapa');if(!m)return;var mr=m.getBoundingClientRect();if(r.width<10)return;var dx=(r.left+r.width/2)-(mr.left+mr.width/2),dy=(r.top+r.height/2)-Math.min(mr.top+mr.height*0.38,window.innerHeight*0.70);try{if(mapa.getZoom&&mapa.getZoom()<15)mapa.setZoom(15)}catch(e){}if(Math.abs(dx)>170||Math.abs(dy)>170){if(Date.now()-ultimo<900)return;ultimo=Date.now();mapa.panBy([dx,dy],{animate:false});}}catch(e){}},700);})();

/* Fix4 2026-12-27: icone estavel, sem saltos zoom, sem tiles pretos. Reverter: apagar este bloco. */
(function(){var st=document.createElement('style');st.textContent='.leaflet-tile{opacity:1!important;transition:none!important}.leaflet-fade-anim .leaflet-tile{transition:none!important}.transit-bus-icon{transition:none!important;pointer-events:none!important}body.transit-fix-ativo .leaflet-trajeto-pane{display:none!important}';document.head.appendChild(st);function ativo(){return document.body.classList.contains('trajeto-ativo')||document.body.classList.contains('transit-fix-ativo');}function aplicar(){try{if(typeof mapa==='undefined'||!mapa||mapa._fix4)return !!(typeof mapa!=='undefined'&&mapa&&mapa._fix4);mapa._fix4=1;mapa.options.zoomAnimation=false;mapa.options.fadeAnimation=false;mapa.options.markerZoomAnimation=false;try{mapa.eachLayer(function(l){if(l&&l.options&&l._url){l.options.keepBuffer=8;l.options.updateWhenIdle=false;l.options.updateWhenZooming=false;}});}catch(e){}var fit=mapa.fitBounds.bind(mapa);mapa.fitBounds=function(){if(ativo())return mapa;return fit.apply(null,arguments);};var sv=mapa.setView.bind(mapa),ult=0;mapa.setView=function(c,z,o){if(ativo()){var agora=Date.now(),za=mapa.getZoom?mapa.getZoom():null;if(z!=null&&za!=null&&Math.abs(za-15)<0.1&&z!==15)z=15;var primeira=(z===15&&za!==15);if(!primeira&&agora-ult<4000)return mapa;ult=agora;}var oo={};if(o)for(var k in o)oo[k]=o[k];oo.animate=false;return sv(c,z,oo);};var pan=mapa.panBy.bind(mapa),ultPan=0;mapa.panBy=function(p,o){var agora=Date.now();if(agora-ultPan<4000)return mapa;ultPan=agora;var oo={};if(o)for(var k in o)oo[k]=o[k];oo.animate=false;return pan(p,oo);};return true;}catch(e){return false;}}if(!aplicar()){var t=setInterval(function(){if(aplicar())clearInterval(t);},500);setTimeout(function(){clearInterval(t);},20000);}})();

/* Fix5: contador nao tapa icone com trajeto ativo. */
(function(){setInterval(function(){var ativo=document.body.classList.contains('trajeto-ativo')||document.body.classList.contains('transit-fix-ativo');var els=document.querySelectorAll('div,span');for(var i=0;i<els.length;i++){if(els[i].textContent.length<60&&/num raio de/.test(els[i].textContent))els[i].style.display=ativo?'none':'';}},700);})();

/* Fix6 2026-12-27: Perto de si = paragem mais proxima (ate 1 km), nome curto, autocarros live que ainda vao passar la, hora prevista, sem metros/status/cor. Reverter: apagar este bloco. */
(function(){var API='https://api.carrismetropolitana.pt/v2/';var lista=document.getElementById('perto-lista');if(!lista||!navigator.geolocation)return;var st=document.createElement('style');st.textContent='#perto-lista button{border-left:none!important}#perto-paragem{font-weight:800;margin:6px 2px 8px}';document.head.appendChild(st);var cab=document.createElement('div');cab.id='perto-paragem';lista.parentNode.insertBefore(cab,lista);function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}function curto(n){n=String(n||'').split(/\s+-\s+|,/)[0].trim();if(n.length>30)n=n.slice(0,30).replace(/\s+\S*$/,'')+'…';return n;}function limpo(id){return String(id||'').replace(/^\[[^\]]+\]/,'');}function hora(min){var d=new Date(Date.now()+min*60000);return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}var paragens=null,pos=null,assinatura='';function buscarParagens(){if(paragens)return Promise.resolve(paragens);return fetch(API+'stops').then(function(r){return r.json();}).then(function(j){paragens=Array.isArray(j)?j:(j.data||[]);return paragens;});}function atualizar(){if(!pos)return;buscarParagens().then(function(ps){var melhor=null,md=1e18;ps.forEach(function(p){var la=parseFloat(p.lat),lo=parseFloat(p.lon);if(isNaN(la)||isNaN(lo))return;var d=dist(pos[0],pos[1],la,lo);if(d<md){md=d;melhor=p;}});if(!melhor||md>1000){cab.textContent='';if(assinatura!=='vazio'){assinatura='vazio';lista.innerHTML='<div style="opacity:.7">Sem paragem num raio de 1 km.</div>';}return;}if(!cab.parentNode)lista.parentNode.insertBefore(cab,lista);cab.style.display='block';cab.textContent='📍 '+curto(melhor.tts_name||melhor.long_name||melhor.name||'Paragem');return Promise.all([fetch(API+'stops/'+melhor.id).then(function(r){return r.json();}),fetch(API+'vehicles').then(function(r){return r.json();}),fetch(API+'lines').then(function(r){return r.json();})]).then(function(res){var par=Array.isArray(res[0])?res[0][0]:res[0];var veiculos=Array.isArray(res[1])?res[1]:(res[1].data||[]);var linhas=Array.isArray(res[2])?res[2]:(res[2].data||[]);var porLinha={};linhas.forEach(function(l){porLinha[l.id]=l;});var pats=melhor.pattern_ids||(par&&par.patterns)||melhor.patterns||[];return Promise.all(pats.slice(0,24).map(function(pid){var id=limpo(pid.id||pid);return fetch(API+'patterns/'+id).then(function(r){return r.json();}).then(function(j){return Array.isArray(j)?j[0]:j;}).catch(function(){return null;});})).then(function(padroes){var itens=[];padroes.forEach(function(p){if(!p||!p.path)return;var alvo=null;p.path.forEach(function(sp){if(String(sp.stop_id)===String(melhor.id))alvo=sp;});if(!alvo)return;var linha=porLinha[p.line_id]||{};var nome=linha.short_name||String(p.line_id||'').split('_')[0];veiculos.forEach(function(v){if(limpo(v.pattern_id)!==limpo(p.id))return;var seq=v.current_stop_sequence;if(seq!=null&&alvo.stop_sequence!=null&&seq>alvo.stop_sequence)return;var d=dist(parseFloat(v.lat),parseFloat(v.lon),parseFloat(melhor.lat),parseFloat(melhor.lon))*1.3;var vel=Math.min(50,Math.max(12,parseFloat(v.speed)||18));var min=d/(vel*1000/60);if(!(min>=0&&min<=90))return;itens.push({linha:nome,destino:p.headsign||'',min:min,veiculo:v.id});});});itens.sort(function(a,b){return a.min-b.min;});var vistos={},finais=[];itens.forEach(function(it){var k=it.linha+'|'+it.destino;if(vistos[k])return;vistos[k]=1;finais.push(it);});finais=finais.slice(0,8);var sig=cab.textContent+'#'+finais.map(function(it){return it.linha+it.destino+hora(it.min);}).join('|');if(sig===assinatura&&lista.children.length)return;assinatura=sig;if(!finais.length){lista.innerHTML='<div style="opacity:.7">Sem autocarros a caminho desta paragem.</div>';return;}lista.innerHTML='';finais.forEach(function(it){var b=document.createElement('button');b.type='button';b.dataset.veiculo=it.veiculo||'';b.dataset.linha=it.linha;b.title=it.destino+' · '+hora(it.min);b.textContent='🚌 '+it.linha+' → '+it.destino+' · '+hora(it.min);b.addEventListener('click',function(){var m=document.getElementById('mapa');if(m)m.scrollIntoView({behavior:'smooth',block:'center'});});lista.appendChild(b);});});});}).catch(function(){});}navigator.geolocation.watchPosition(function(p){pos=[p.coords.latitude,p.coords.longitude];atualizar();},function(){},{enableHighAccuracy:true,maximumAge:15000,timeout:20000});setInterval(atualizar,20000);})();

/* Fix7 2026-12-27: Perto de si logo abaixo do mapa. Reverter: apagar este bloco. */
(function(){function mover(){var mapa=document.getElementById('mapa');if(!mapa)return false;var hs=document.querySelectorAll('h2'),h=null;for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()==='Perto de si'){h=hs[i];break;}}if(!h)return false;var sec=h.closest('section')||h.parentElement;if(!sec||sec.contains(mapa))return false;if(sec.dataset.movido)return true;sec.dataset.movido='1';sec.style.marginTop='14px';mapa.parentNode.insertBefore(sec,mapa.nextSibling);return true;}if(!mover()){var t=setInterval(function(){if(mover())clearInterval(t);},500);setTimeout(function(){clearInterval(t);},15000);}})();

/* Fix8 2026-12-27: ordem Para onde vai, mapa, Perto de si, Aplicacoes, footer; logo/aviso/botoes menores. Sem alterar tema/cores. Reverter: apagar este bloco. */
(function(){function titulo(t){var hs=document.querySelectorAll('h2');for(var i=0;i<hs.length;i++){if(hs[i].textContent.replace(/[^A-Za-zÀ-ÿ ]/g,'').trim().indexOf(t)===0)return hs[i];}return null;}function seccao(h){return h?(h.closest('section')||h.parentElement):null;}function aplicar(){var mapa=document.getElementById('mapa');if(!mapa)return false;var img=document.querySelector('img[alt="devlabio Transit"]');if(img){img.style.height='72px';img.style.width='100%';img.style.objectFit='cover';img.style.objectPosition='left center';}var els=document.querySelectorAll('div,section,p');for(var i=0;i<els.length;i++){if(els[i].children.length<4&&/Aviso Geral/.test(els[i].textContent)&&els[i].textContent.length<220){els[i].style.fontSize='13px';els[i].style.lineHeight='1.3';els[i].style.whiteSpace='normal';els[i].style.display='-webkit-box';els[i].style.webkitLineClamp='2';els[i].style.webkitBoxOrient='vertical';els[i].style.overflow='hidden';}}var botoes=document.querySelectorAll('button,a');botoes.forEach(function(b){var t=b.textContent.trim();if(/Instalar aplicativo/.test(t)){b.textContent='Instalar';}if(/^(Instalar|🔗 Partilhar|💡 Sugestões)$/.test(b.textContent.trim())){b.style.padding='8px 10px';b.style.fontSize='14px';b.style.minHeight='0';}});var hPara=titulo('Para onde vai'),hPerto=titulo('Perto de si'),hHor=titulo('Horários'),hApps=titulo('Apps');var secPara=seccao(hPara),secHor=seccao(hHor),secApps=seccao(hApps);var footer=document.querySelector('footer');var main=document.querySelector('main')||mapa.parentNode;if(secPara&&secHor&&secPara!==secHor&&secHor.parentNode){secHor.parentNode.insertBefore(secPara,secHor);}var lista=document.getElementById('perto-lista'),cab=document.getElementById('perto-paragem');if(hPerto&&lista){var novo=document.getElementById('perto-caixa');if(!novo){novo=document.createElement('section');novo.id='perto-caixa';novo.className=(seccao(hPerto)||{}).className||'cartao';novo.style.marginTop='14px';}novo.appendChild(hPerto);if(cab)novo.appendChild(cab);novo.appendChild(lista);mapa.parentNode.insertBefore(novo,mapa.nextSibling);}if(secHor&&secApps&&secHor.parentNode){secApps.parentNode.insertBefore(secHor,secApps);}if(secApps&&footer&&footer.parentNode){footer.parentNode.insertBefore(secApps,footer);}if(footer&&footer.parentNode){footer.parentNode.appendChild(footer);}return true;}if(!aplicar()){var t=setInterval(function(){if(aplicar())clearInterval(t);},500);setTimeout(function(){clearInterval(t);},15000);}else{setTimeout(aplicar,1500);}})();

/* Fix9 2026-12-27: ordem final e nome paragem sempre visivel, sem alterar tema/cores. Reverter: apagar este bloco. */
(function(){function titulo(t){var hs=document.querySelectorAll('h2');for(var i=0;i<hs.length;i++){if(hs[i].textContent.replace(/[^A-Za-zÀ-ÿ ]/g,'').trim().indexOf(t)===0)return hs[i];}return null;}function seccao(h){return h?(h.closest('section')||h.parentElement):null;}function tamanhos(){var img=document.querySelector('img[alt="devlabio Transit"]');if(img){img.style.setProperty('height','72px','important');img.style.setProperty('width','100%','important');img.style.setProperty('object-fit','cover','important');img.style.setProperty('object-position','left center','important');}document.querySelectorAll('div,section,p').forEach(function(el){if(el.children.length<6&&/Aviso Geral/.test(el.textContent)&&el.textContent.length<260){el.style.setProperty('font-size','13px','important');el.style.setProperty('line-height','1.3','important');el.style.setProperty('white-space','normal','important');}});document.querySelectorAll('button,a').forEach(function(b){if(/Instalar aplicativo/.test(b.textContent))b.textContent='Instalar';if(/^(Instalar|🔗 Partilhar|💡 Sugestões)$/.test(b.textContent.trim())){b.style.setProperty('padding','8px 10px','important');b.style.setProperty('font-size','14px','important');}});}function ordem(){tamanhos();var main=document.querySelector('main');if(!main)return;var secPara=seccao(titulo('Para onde vai')),secHor=seccao(titulo('Horários')),secApps=seccao(titulo('Apps'));var perto=document.getElementById('perto-caixa');var footer=document.querySelector('footer');[secPara,perto,secHor,secApps,footer].forEach(function(el){if(el)main.appendChild(el);});document.querySelectorAll('main > section').forEach(function(s){if(!s.textContent.trim())s.style.display='none';});try{if(typeof mapa!=='undefined'&&mapa&&mapa.invalidateSize)mapa.invalidateSize();}catch(e){}}ordem();setTimeout(ordem,1200);setTimeout(ordem,3500);var pos=null,paragens=null;function dist(a,b,c,d){var R=6371000,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180,s=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(s));}function curto(n){n=String(n||'Paragem').split(/\s+-\s+|,/)[0].trim();if(n.length>32)n=n.slice(0,32).replace(/\s+\S*$/,'')+'…';return n||'Paragem';}function nome(){var lista=document.getElementById('perto-lista');if(!lista||!pos)return;var cab=document.getElementById('perto-paragem');if(!cab){cab=document.createElement('div');cab.id='perto-paragem';}cab.style.display='block';cab.style.fontWeight='800';cab.style.margin='6px 2px 8px';if(cab.parentNode!==lista.parentNode||cab.nextSibling!==lista)lista.parentNode.insertBefore(cab,lista);function por(ps){var melhor=null,md=1e18;ps.forEach(function(p){var la=parseFloat(p.lat),lo=parseFloat(p.lon);if(isNaN(la)||isNaN(lo))return;var d=dist(pos[0],pos[1],la,lo);if(d<md){md=d;melhor=p;}});if(melhor)cab.textContent='📍 '+curto(melhor.tts_name||melhor.long_name||melhor.name);else if(!cab.textContent)cab.textContent='📍 Paragem mais próxima';}if(paragens)por(paragens);else fetch('https://api.carrismetropolitana.pt/v2/stops').then(function(r){return r.json();}).then(function(j){paragens=Array.isArray(j)?j:(j.data||[]);por(paragens);}).catch(function(){if(!cab.textContent)cab.textContent='📍 Paragem mais próxima';});}if(navigator.geolocation)navigator.geolocation.watchPosition(function(p){pos=[p.coords.latitude,p.coords.longitude];nome();},function(){},{enableHighAccuracy:true,maximumAge:15000,timeout:20000});setInterval(nome,5000);})();

/* Fix10: Para onde vai antes do mapa; nome paragem sempre; tema intacto. */
(function(){function f(){try{var hs=document.querySelectorAll('h2'),para=null;for(var i=0;i<hs.length;i++)if(/Para onde vai/.test(hs[i].textContent))para=hs[i];var mapa=document.getElementById('mapa');if(para&&mapa&&false){var sec=para.closest('section')||para.parentElement,a=mapa;while(a.parentElement&&!a.parentElement.contains(sec))a=a.parentElement;if(a!==sec&&a.parentElement){a.parentElement.insertBefore(sec,a);setTimeout(function(){try{if(typeof mapa!=='undefined'&&mapa.invalidateSize)mapa.invalidateSize();}catch(e){}window.dispatchEvent(new Event('resize'));},400);}}var lista=document.getElementById('perto-lista');if(lista&&lista.parentElement){var p=document.getElementById('perto-paragem');if(!p){p=document.createElement('div');p.id='perto-paragem';}if(!p.textContent.trim())p.textContent='📍 Paragem mais próxima';p.style.display='block';if(p.parentElement!==lista.parentElement||p.nextSibling!==lista)lista.parentElement.insertBefore(p,lista);}}catch(e){}}f();setInterval(f,3000);})();

/* Fix11: Normal/Satelite/Transito pequenos so simbolos dentro do mapa; Para onde vai a seguir; tema intacto. */
(function(){var sim={'Normal':'🗺️','Satélite':'🛰️','Trânsito':'🚦'};function f(){try{var mapaEl=document.getElementById('mapa');if(!mapaEl)return;var btns=[].slice.call(document.querySelectorAll('[data-camada],#btn-transito');if(btns.length){var grupo=btns[0].parentElement;btns.forEach(function(b){var t=b.dataset.camada=='satelite'?'Satélite':(b.dataset.camada=='transito'||b.id=='btn-transito')?'Trânsito':'Normal';if(sim[t]){b.dataset.mapaTipo=t;b.title=t;b.setAttribute('aria-label',t);b.textContent=sim[t];}b.style.width='34px';b.style.height='34px';b.style.minWidth='34px';b.style.padding='0';b.style.fontSize='17px';b.style.lineHeight='1';if(!b.dataset.mapaStop){b.dataset.mapaStop='1';['pointerdown','touchstart','mousedown','dblclick'].forEach(function(ev){b.addEventListener(ev,function(e){e.stopPropagation();},{passive:true});});}});if(grupo&&grupo.parentElement!==mapaEl){mapaEl.style.position='relative';grupo.style.position='absolute';grupo.style.top='8px';grupo.style.right='8px';grupo.style.zIndex='1000';grupo.style.display='flex';grupo.style.gap='4px';grupo.style.margin='0';grupo.style.pointerEvents='auto';mapaEl.appendChild(grupo);}}var hs=document.querySelectorAll('h2'),para=null;for(var i=0;i<hs.length;i++)if(/Para onde vai/.test(hs[i].textContent))para=hs[i];var perto=document.getElementById('perto-caixa')||document.getElementById('perto-lista');if(para&&perto&&!(mapaEl.compareDocumentPosition(para)&4&&para.compareDocumentPosition(perto)&4)){var sec=para.closest('section')||para.parentElement,a=mapaEl;while(a.parentElement&&!a.parentElement.contains(sec))a=a.parentElement;if(a!==sec&&a.parentElement)a.parentElement.insertBefore(sec,a.nextSibling);}}catch(e){}}f();setInterval(f,2000);})();

/* Fix12: contador curto dentro do mapa, inferior centro; tema intacto. */
(function(){function f(){try{var mapaEl=document.getElementById('mapa');if(!mapaEl)return;var els=document.querySelectorAll('div,span,p'),alvo=null;for(var i=0;i<els.length;i++){var t=els[i].textContent.trim();if(/num raio/.test(t)&&/a circular/.test(t)&&t.length<70&&(!alvo||t.length<alvo.textContent.trim().length))alvo=els[i];}if(!alvo)return;var curto=alvo.textContent.replace(/num raio de 1 km/,'num raio 1 km').replace(/\s+/g,' ').trim();if(alvo.children.length===0&&alvo.textContent.trim()!==curto)alvo.textContent=curto;mapaEl.style.position='relative';alvo.style.position='absolute';alvo.style.bottom='8px';alvo.style.left='50%';alvo.style.transform='translateX(-50%)';alvo.style.zIndex='1000';alvo.style.pointerEvents='none';alvo.style.whiteSpace='nowrap';alvo.style.fontSize='12px';alvo.style.padding='4px 10px';alvo.style.borderRadius='999px';alvo.style.margin='0';if(alvo.parentElement!==mapaEl)mapaEl.appendChild(alvo);}catch(e){}}f();setInterval(f,2000);})();
