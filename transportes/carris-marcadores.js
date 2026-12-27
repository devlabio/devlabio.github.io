/* Marcadores Carris Lisboa/elettricos - feed oficial gateway.carris.pt GTFS-RT.
   Camada propria, aspeto igual ao Metropolitana. Se o feed falhar, mensagem honesta. */
(function(){
if(window.__transitCarrisMarcadores)return;window.__transitCarrisMarcadores=true;
var URLS=[
 'https://gateway.carris.pt/gateway/gtfs/api/v2.11/GTFS/realtime/vehiclepositions',
 'https://gateway.carris.pt/gateway/gtfs/api/v2.8/GTFS/realtime/vehiclepositions',
 'https://gateway.carris.pt/gateway/xtranpassengerapi/api/v2.10/GTFS/realtime/vehiclepositions'
];
var camada=null,anteriores={},marcadores={},ultimaLista=[];
function mapaOk(){return typeof mapa!=='undefined'&&mapa&&typeof L!=='undefined';}
function varint(b,p){var r=0n,s=0n;while(p.i<b.length){var x=b[p.i++];r|=BigInt(x&127)<<s;if(!(x&128))break;s+=7n;}return r;}
function campos(b){var p={i:0},o={};while(p.i<b.length){var chave=Number(varint(b,p));if(!chave)break;var num=chave>>3,tipo=chave&7,val=null;if(tipo===0){val=varint(b,p);}else if(tipo===2){var n=Number(varint(b,p));val=b.slice(p.i,p.i+n);p.i+=n;}else if(tipo===5){val=b.slice(p.i,p.i+4);p.i+=4;}else if(tipo===1){val=b.slice(p.i,p.i+8);p.i+=8;}else break;if(!o[num])o[num]=[];o[num].push(val);}return o;}
function texto(b){return b?new TextDecoder().decode(b):'';}
function float32(b){return b?new DataView(b.buffer,b.byteOffset,4).getFloat32(0,true):NaN;}
function estado(msg){var el=document.getElementById('carris-estado');if(!msg){if(el)el.remove();return;}var mapaEl=document.getElementById('mapa');if(!mapaEl)return;if(!el){el=document.createElement('div');el.id='carris-estado';el.style.cssText='position:absolute;z-index:1100;left:10px;bottom:10px;background:#fff8e1;color:#5d4037;border:1px solid #ffb300;border-radius:10px;padding:6px 9px;font:600 12px system-ui;max-width:80%';mapaEl.appendChild(el);}el.textContent=msg;}
async function buscar(){
 var ultimoErro='';
 for(var u=0;u<URLS.length;u++){
  try{
   var r=await fetch(URLS[u],{cache:'no-store'});
   if(!r.ok){ultimoErro='HTTP '+r.status;continue;}
   var feed=campos(new Uint8Array(await r.arrayBuffer()));
   var lista=[];
   (feed[2]||[]).forEach(function(ent){var e=campos(ent);if(!e[4])return;var v=campos(e[4][0]);if(!v[1]||!v[2])return;var viagem=campos(v[1][0]),pos=campos(v[2][0]);var linha=texto(viagem[5]&&viagem[5][0]).split('_')[0].toUpperCase();var lat=float32(pos[1]&&pos[1][0]),lon=float32(pos[2]&&pos[2][0]);var vel=float32(pos[5]&&pos[5][0]);if(!linha||!isFinite(lat)||!isFinite(lon))return;lista.push({linha:linha,trip:texto(viagem[1]&&viagem[1][0]),lat:lat,lon:lon,vel:isFinite(vel)&&vel>0?Math.round(vel*3.6):null});});
   if(lista.length)return lista;
   ultimoErro='feed sem veiculos';
  }catch(e){ultimoErro=String(e&&e.message||e);}
 }
 throw new Error(ultimoErro);
}
function desenhar(){if(!mapaOk())return;if(!camada)camada=L.layerGroup().addTo(mapa);var limites=mapa.getBounds().pad(0.2);var vistos={};ultimaLista.forEach(function(v){if(!limites.contains([v.lat,v.lon]))return;vistos[v.trip]=1;var eletrico=/^E$/.test(v.linha);var texto=(v.vel!=null?v.vel+' km/h · ':'')+(eletrico?'🚋 ':'🚌 ')+v.linha;var m=marcadores[v.trip];if(!m){m=L.circleMarker([v.lat,v.lon],{radius:10,color:'#111',weight:2,fillColor:'#ffd400',fillOpacity:1}).bindTooltip(texto,{permanent:true,direction:'right',className:'etiqueta-autocarro'});marcadores[v.trip]=m;}else{m.setLatLng([v.lat,v.lon]);if(m.getTooltip())m.setTooltipContent(texto);}if(!camada.hasLayer(m))m.addTo(camada);});Object.keys(marcadores).forEach(function(k){if(!vistos[k]){camada.removeLayer(marcadores[k]);delete marcadores[k];}});} async function atualizar(){ async function atualizar(){
 async function atualizar(){
    if(!mapaOk())return;
 try{
  var lista=await buscar();
  window.__carrisVeiculos=lista.length;
  if(!camada)camada=L.layerGroup().addTo(mapa);
  ultimaLista=lista;desenhar();if(false)
  lista.forEach(function(v){
   var eletrico=/E$/.test(v.linha);var ant=anteriores[v.trip];var velTxt=v.vel!=null?' — '+v.vel+' km/h':'';var velTxt2=velTxt.replace(' \u2014 ','')+(velTxt?' km/h':''):'';if(v.vel==null&&ant){var dt=(Date.now()-ant.t)/1000;if(dt>5){var dLat=(v.lat-ant.lat)*111320,dLon=(v.lon-ant.lon)*111320*Math.cos(v.lat*Math.PI/180);var vv=Math.round(Math.sqrt(dLat*dLat+dLon*dLon)/dt*3.6);if(vv>=0&&vv<90)velTxt=' \u2014 '+vv+' km/h';}}anteriores[v.trip]={lat:v.lat,lon:v.lon,t:Date.now()};
   L.circleMarker([v.lat,v.lon],{radius:10,color:'#111',weight:2,fillColor:'#ffd400',fillOpacity:1})
    .bindTooltip((v.vel!=null?v.vel+' km/h · ':'')+((eletrico?'\uD83D\uDE8B ':'\uD83D\uDE8C ')+v.linha),{permanent:true,direction:'right',className:'etiqueta-autocarro'})
    .addTo(camada);
  });
  estado(null);
 }catch(e){
  window.__carrisVeiculos=0;
  estado('Carris Lisboa: feed oficial temporariamente indisponivel ('+String(e&&e.message||e)+')');
 }
}
function ligar(){if(!mapaOk()){setTimeout(ligar,500);return;}atualizar();setInterval(atualizar,10000);var tDesenhar=null;mapa.on('moveend zoomend',function(){clearTimeout(tDesenhar);tDesenhar=setTimeout(desenhar,150);});setInterval(function(){var vistos={};document.querySelectorAll('.leaflet-tooltip').forEach(function(el){var chave=(el.textContent||'')+'|'+(el.style.transform||'');if(vistos[chave])el.remove();else vistos[chave]=1;});},3000);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();
