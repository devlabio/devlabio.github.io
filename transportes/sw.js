const CACHE='devlabio-transit-v1.0-20261226';
const FICHEIROS=['./','./index.html','./manifest.webmanifest','./banner.webp','./icon.webp','./icon-192.png','./icon-512.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(FICHEIROS)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(chaves){return Promise.all(chaves.filter(function(c){return c!==CACHE}).map(function(c){return caches.delete(c)}))}).then(function(){return clients.claim()}))});
async function iconePng(tamanho){
 const cache=await caches.open(CACHE);
 const guardado=await cache.match('./icon-'+tamanho+'.png');
 if(guardado)return guardado;
 const resposta=await fetch('./icon.webp');
 const blob=await resposta.blob();
 const bitmap=await createImageBitmap(blob);
 const tela=new OffscreenCanvas(tamanho,tamanho);
 const ctx=tela.getContext('2d');
 ctx.fillStyle='#000';ctx.fillRect(0,0,tamanho,tamanho);
 ctx.drawImage(bitmap,0,0,tamanho,tamanho);
 const png=await tela.convertToBlob({type:'image/png'});
 const resultado=new Response(png,{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}});
 cache.put('./icon-'+tamanho+'.png',resultado.clone());
 return resultado;
}
self.addEventListener('fetch',function(e){
 const url=new URL(e.request.url);
 const icone=url.pathname.match(/icon-(192|512)\.png$/);
 if(icone){e.respondWith(iconePng(Number(icone[1])).catch(function(){return fetch('./icon.webp')}));return}
 if(e.request.method!=='GET')return;
 e.respondWith(fetch(e.request,{cache:'reload'}).then(function(resposta){
  if(url.origin===location.origin&&resposta.ok){const copia=resposta.clone();caches.open(CACHE).then(function(c){c.put(e.request,copia)})}
  return resposta;
 }).catch(function(){
  return caches.match(e.request).then(function(guardado){return guardado||caches.match('./index.html')});
 }));
});

/* Transit v1.0: ativar já, sem cache antiga. */
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});



