/* GPS automatico: precisao maxima, centra e aproxima ao abrir e segue com calma. Sem botao Aproximar localizacao. */
(function(){
if(window.__transitGpsAuto)return;window.__transitGpsAuto=true;
var ZOOM=17,inicio=Date.now(),ultima=null,marcador=null,circulo=null,primeira=true,pausaAte=0,programatico=false;
function removerBotao(){var b=document.getElementById('aproximar-localizacao');if(b)b.remove();try{if(typeof eu!=='undefined'&&eu&&eu!==marcador&&mapaOk()&&mapa.hasLayer(eu))mapa.removeLayer(eu);}catch(e){}document.querySelectorAll('button').forEach(function(x){if((x.textContent||'').indexOf('Aproximar localiza')>=0)x.remove();});}
removerBotao();setInterval(removerBotao,1000);
function mapaOk(){return typeof mapa!=='undefined'&&mapa&&typeof L!=='undefined';}
function selecionado(){return document.body.classList.contains('trajeto-ativo')||!!document.getElementById('trajeto-selecionado');}
function aoPosicao(pos){
 if(!mapaOk())return;
 var lat=pos.coords.latitude,lon=pos.coords.longitude,prec=pos.coords.accuracy||0;
 if(!isFinite(lat)||!isFinite(lon))return;
 ultima=[lat,lon];
 try{if(typeof eu!=='undefined'&&eu&&eu!==marcador){mapa.removeLayer(eu);}}catch(e){}
 if(!marcador){marcador=L.circleMarker(ultima,{radius:9,color:'#fff',weight:3,fillColor:'#1565c0',fillOpacity:1}).addTo(mapa);circulo=L.circle(ultima,{radius:Math.min(prec,500),color:'#1565c0',weight:1,fillColor:'#1565c0',fillOpacity:.12}).addTo(mapa);}
 else{marcador.setLatLng(ultima);if(circulo){circulo.setLatLng(ultima);circulo.setRadius(Math.min(prec,500));}}
 if(selecionado()){primeira=false;return;}
 if(Date.now()<pausaAte&&!primeira)return;
 programatico=true;
 if(primeira||(Date.now()-inicio<60000&&mapa.getZoom()<ZOOM)){mapa.setView(ultima,ZOOM);primeira=false;}
 else{var centro=mapa.getCenter();var dist=mapa.distance(centro,ultima);if(dist>25)mapa.panTo(ultima,{animate:true,duration:.6});}
 setTimeout(function(){programatico=false;},800);
}
function aoErro(){/* permissao recusada/sem GPS: manter comportamento atual, sem inventar posicao */}
function ligar(){
 if(!mapaOk()){setTimeout(ligar,500);return;}
 removerBotao();
 mapa.on('dragstart zoomstart',function(){if(!programatico)pausaAte=Date.now()+8000;});
 if(navigator.geolocation){
  var opcoes={enableHighAccuracy:true,maximumAge:0,timeout:15000};
  navigator.geolocation.getCurrentPosition(aoPosicao,aoErro,opcoes);
  navigator.geolocation.watchPosition(aoPosicao,aoErro,opcoes);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();
