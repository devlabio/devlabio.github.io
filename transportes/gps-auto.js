/* GPS do dispositivo uma vez ao abrir: alta precisão, centra/zoom 1x, sem seguir/recentrar, sem IP. */
(function(){
if(window.__transitGpsAuto)return;window.__transitGpsAuto=true;
var ZOOM=17,marcador=null,circulo=null,feito=false;
function mapaOk(){return typeof mapa!=='undefined'&&mapa&&typeof L!=='undefined';}
function erro(e){var m=(e&&e.code===1)?'GPS recusado.':'GPS indisponível.';var n=document.getElementById('nota');if(n)n.textContent=m;}
function aoPosicao(pos){
if(feito||!mapaOk())return;feito=true;
var lat=pos.coords.latitude,lon=pos.coords.longitude,prec=pos.coords.accuracy||0;
if(!isFinite(lat)||!isFinite(lon))return;
var ll=[lat,lon];
try{if(typeof eu!=='undefined'&&eu&&eu!==marcador){mapa.removeLayer(eu);}}catch(e){}
marcador=L.circleMarker(ll,{radius:9,color:'#fff',weight:3,fillColor:'#1565c0',fillOpacity:1}).addTo(mapa);
if(prec>0)circulo=L.circle(ll,{radius:Math.min(prec,1000),color:'#1565c0',weight:1,fillOpacity:0.12}).addTo(mapa);
mapa.setView(ll,ZOOM);
}
function ligar(){
if(!mapaOk()){setTimeout(ligar,500);return;}
if(!navigator.geolocation){erro(null);return;}
navigator.geolocation.getCurrentPosition(aoPosicao,erro,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();
