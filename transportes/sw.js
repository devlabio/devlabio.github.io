/* Transit (devlabio) PWA v2 — ícone autocarro amarelo de frente */
const VERSAO='2026.12.29-pwa37-greves-metro-cp';
const CACHE='devlabio-transit-'+VERSAO;
const FICHEIROS=['./','./index.html','./metro/','./cp/','./barcos/','./manifest.webmanifest','./73607_1_hyoi.jpg','./banner.webp','./transit-banner.jpg','./transit-app.js','./transit-pro.js'];
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(FICHEIROS)}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(chaves){return Promise.all(chaves.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('message',function(e){if(e.data&&e.data.tipo==='VERSAO'&&e.ports[0])e.ports[0].postMessage({versao:VERSAO})});
async function iconePng(tamanho){
  const cache=await caches.open(CACHE);
  const guardado=await cache.match('./icon-'+tamanho+'.png');
  if(guardado)return guardado;
  const resposta=await fetch('./73607_1_hyoi.jpg');
  const blob=await resposta.blob();
  const bitmap=await createImageBitmap(blob);
  const tela=new OffscreenCanvas(tamanho,tamanho);
  const ctx=tela.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,tamanho,tamanho);
  ctx.drawImage(bitmap,0,0,tamanho,tamanho);
  const png=await tela.convertToBlob({type:'image/png'});
  const resultado=new Response(png,{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}});
  cache.put('./icon-'+tamanho+'.png',resultado.clone());
  return resultado;
}
self.addEventListener('fetch',function(e){
  const url=new URL(e.request.url);
  const icone=url.pathname.match(/icon-(192|512)\.png$/);
  if(icone){e.respondWith(iconePng(Number(icone[1])).catch(function(){return fetch('./73607_1_hyoi.jpg')}));return;}
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request,{cache:'reload'}).then(function(resposta){
    if(url.origin===location.origin&&resposta.ok){const copia=resposta.clone();caches.open(CACHE).then(function(c){c.put(e.request,copia)});}
    return resposta;
  }).catch(function(){
    return caches.match(e.request).then(function(guardado){return guardado||caches.match('./index.html')});
  }));
});
