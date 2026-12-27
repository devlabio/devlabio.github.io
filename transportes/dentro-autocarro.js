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
