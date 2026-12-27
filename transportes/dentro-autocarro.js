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
