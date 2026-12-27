(function(){
'use strict';
var estilo=document.createElement('style');
estilo.textContent='.hora-paragem{background:#fff;color:#111;border:1.5px solid #2563eb;border-radius:6px;font:700 11px system-ui,sans-serif;text-align:center;line-height:16px;box-shadow:0 1px 3px rgba(0,0,0,.5);transform:translate(14px,-22px);pointer-events:none}.legenda-trajeto{position:absolute;left:10px;bottom:10px;z-index:1000;background:rgba(255,255,255,.95);color:#111;border-radius:8px;padding:6px 9px;font:600 12px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.4);pointer-events:none}';
document.head.appendChild(estilo);
var cachePadroes={};
function ctMin(h){if(!h)return null;var p=String(h).split(':');return (+p[0])*60+(+p[1]||0)+((+p[2]||0)/60);}
function ctFmt(m){m=((Math.round(m)%1440)+1440)%1440;var h=Math.floor(m/60),n=m%60;return (h<10?'0':'')+h+':'+(n<10?'0':'')+n;}
function ctAgoraMin(){var d=new Date();return d.getHours()*60+d.getMinutes()+d.getSeconds()/60;}
function ctBasePadrao(id){if(!id)return null;var s=String(id);var m=s.match(/\[(\d+_\d+_\d+)\]\s*$/);if(m)return m[1];return s.replace(/^\[[^\]]+\]/,'');}
async function ctPadrao(base){
 if(!base)return null;
 if(cachePadroes[base])return cachePadroes[base];
 var cand=[base];
 ['_1','_2','_0','_3','_4'].forEach(function(s){var c=base.replace(/_\d+$/,s);if(cand.indexOf(c)<0)cand.push(c);});
 for(var i=0;i<cand.length;i++){
  try{var r=await fetch(API+'/patterns/'+encodeURIComponent(cand[i]));var d=await r.json();var p=Array.isArray(d)?d[0]:d;
   if(p&&p.path&&p.path.length){cachePadroes[base]=p;return p;}}catch(e){}
 }
 return null;
}
async function ctBasesLinha(linha){
 var bases=[];
 try{var r=await fetch(API+'/routes/'+encodeURIComponent(linha));var d=await r.json();var rota=Array.isArray(d)?d[0]:d;
  ((rota&&rota.patterns)||[]).forEach(function(p){var id=typeof p==='string'?p:(p.id||p.pattern_id);var b=ctBasePadrao(id);if(b&&bases.indexOf(b)<0)bases.push(b);});}catch(e){}
 return bases;
}
function ctViagem(padrao,embId,fimId,horaEmb){
 if(!padrao||!padrao.trips)return null;
 var hoje=new Date();var ds=''+hoje.getFullYear()+('0'+(hoje.getMonth()+1)).slice(-2)+('0'+hoje.getDate()).slice(-2);
 var melhor=null;
 padrao.trips.forEach(function(t){
  if(t.valid_on&&t.valid_on.length&&t.valid_on.indexOf(ds)<0)return;
  var esc=t.schedule||[];var emb=null,fim=null;
  esc.forEach(function(s){if(String(s.stop_id)===String(embId))emb=s;if(String(s.stop_id)===String(fimId))fim=s;});
  if(!emb||!fim||(+fim.stop_sequence)<=(+emb.stop_sequence))return;
  var dif=horaEmb==null?0:Math.abs(ctMin(emb.arrival_time)-horaEmb);
  if(!melhor||dif<melhor.dif)melhor={dif:dif,emb:emb,fim:fim,viagem:t};
 });
 return melhor;
}
async function ctChegadaAutocarro(linha,embId,fimId,chegada){
 var bases=[];var b=chegada?ctBasePadrao(chegada.pattern_id):null;if(b)bases.push(b);
 (await ctBasesLinha(linha)).forEach(function(x){if(bases.indexOf(x)<0)bases.push(x);});
 var horaEmb=chegada?ctMin(chegada.scheduled_arrival):null;
 var atraso=0;
 if(chegada&&chegada.estimated_arrival_unix&&chegada.scheduled_arrival_unix)atraso=(chegada.estimated_arrival_unix-chegada.scheduled_arrival_unix)/60;
 var melhor=null;
 for(var i=0;i<bases.length;i++){
  var p=await ctPadrao(bases[i]);var v=ctViagem(p,embId,fimId,horaEmb);
  if(v&&(!melhor||v.dif<melhor.dif))melhor=v;
  if(melhor&&melhor.dif<=1)break;
 }
 if(!melhor||melhor.dif>3)return null;
 return ctMin(melhor.fim.arrival_time)+atraso;
}
var ctChavePlaneador='';
async function ctAtualizarPlaneador(){
 var caixa=document.getElementById('resultadoTrajeto');if(!caixa)return;
 var botoes=Array.prototype.slice.call(caixa.querySelectorAll('button[data-embarque][data-desembarque]'));
 if(!botoes.length)return;
 var limite=null;
 var walker=document.createTreeWalker(caixa,NodeFilter.SHOW_TEXT);
 while(walker.nextNode()){if(/Opção 2/.test(walker.currentNode.textContent)){limite=walker.currentNode;break;}}
 var daOpcao=botoes.filter(function(b){return !limite||(limite.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_PRECEDING);});
 if(!daOpcao.length)daOpcao=botoes;
 var botao=daOpcao[daOpcao.length-1];
 var linha=botao.getAttribute('data-linha'),emb=botao.getAttribute('data-embarque'),fim=botao.getAttribute('data-desembarque');
 var tempoEl=caixa.querySelector('.tempo-linha[data-linha="'+linha+'"][data-paragem="'+emb+'"]');
 var tempoTxt=tempoEl?tempoEl.textContent:'';
 var mTempo=tempoTxt.match(/(\d{1,2}:\d{2})/);
 if(!mTempo)return;
 var chave=linha+'|'+emb+'|'+fim+'|'+mTempo[1];
 if(chave===ctChavePlaneador&&document.getElementById('chegada-destino-planeador'))return;
 ctChavePlaneador=chave;
 var chegada=null;
 try{var r=await fetch(API+'/arrivals/by_stop/'+encodeURIComponent(emb));var lista=await r.json();
  var daLinha=(Array.isArray(lista)?lista:[]).filter(function(a){return String(a.line_id)===String(linha);});
  chegada=daLinha.filter(function(a){return ctFmt(ctMin(a.estimated_arrival||a.scheduled_arrival))===mTempo[1];})[0]||daLinha[0]||null;
 }catch(e){}
 var minAutocarro=await ctChegadaAutocarro(linha,emb,fim,chegada);
 if(minAutocarro==null)return;
 var texto=caixa.textContent;var mPe=null;var re=/\((\d+)\s*m do destino\)/g;var mm;
 while((mm=re.exec(texto)))mPe=mm;
 var metros=mPe?+mPe[1]:0;var minPe=metros?Math.max(1,Math.round(metros/80)):0;
 var antiga=document.getElementById('chegada-destino-planeador');if(antiga)antiga.remove();
 var div=document.createElement('div');div.id='chegada-destino-planeador';
 div.style.cssText='margin-top:10px;padding-top:8px;border-top:1px solid rgba(128,128,128,.4);font-weight:700';
 div.textContent='🏁 Chegada prevista ao destino às '+ctFmt(minAutocarro+minPe)+(minPe?' (autocarro às '+ctFmt(minAutocarro)+' + '+minPe+' min a pé)':'');
 caixa.appendChild(div);
}
var ctObsPlaneador=new MutationObserver(function(){clearTimeout(window.__ctTimerPlaneador);window.__ctTimerPlaneador=setTimeout(function(){ctAtualizarPlaneador().catch(function(){});},600);});
function ctLigarPlaneador(){var caixa=document.getElementById('resultadoTrajeto');if(caixa)ctObsPlaneador.observe(caixa,{childList:true,subtree:true,characterData:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ctLigarPlaneador);else ctLigarPlaneador();
var ctOriginal=(typeof desenharTrajeto==='function')?desenharTrajeto:null;
var ctSel=null;
function ctLegenda(atrasoMin){
 var cont=mapa.getContainer();var el=document.getElementById('legenda-trajeto');
 if(!el){el=document.createElement('div');el.id='legenda-trajeto';el.className='legenda-trajeto';cont.appendChild(el);}
 el.innerHTML='🟦 normal · 🟨 lento · 🟥 parado'+(atrasoMin>=2?'<br>⚠️ atraso '+Math.round(atrasoMin)+' min':'');
 el.style.display='block';
}
function ctLimparSel(){if(ctSel&&ctSel.timer)clearInterval(ctSel.timer);ctSel=null;var el=document.getElementById('legenda-trajeto');if(el)el.style.display='none';}
var ctBtnLimpar=document.getElementById('limparTrajeto');
if(ctBtnLimpar)ctBtnLimpar.addEventListener('click',ctLimparSel);
async function ctDesenhar(v,centrar,veiculos){
 var padrao=await ctPadrao(ctBasePadrao(v.pattern_id));
 if(!padrao)throw new Error('sem padrao');
 if(!Object.keys(cacheParagens).length){var rp=await fetch(API+'/stops');var ps=await rp.json();(Array.isArray(ps)?ps:[]).forEach(function(s){cacheParagens[s.id]=s;});}
 var paragens=(padrao.path||[]).map(function(p){var s=cacheParagens[p.stop_id];return s?{id:p.stop_id,seq:+p.stop_sequence,nome:s.name,lat:+s.lat,lon:+s.lon}:null;}).filter(Boolean).sort(function(a,b){return a.seq-b.seq;});
 if(paragens.length<2)throw new Error('sem paragens');
 var idx=paragens.findIndex(function(p){return String(p.id)===String(v.stop_id);});
 if(idx<0){var bd=1e9;paragens.forEach(function(p,i){var d=distanciaKm(v.lat,v.lon,p.lat,p.lon);if(d<bd){bd=d;idx=i;}});idx=Math.min(idx+1,paragens.length-1);}
 var inicio=null;var mt=String(v.trip_id||'').match(/\|(\d{2})(\d{2})_/);if(mt)inicio=(+mt[1])*60+(+mt[2]);
 var viagem=ctViagem(padrao,paragens[idx].id,paragens[paragens.length-1].id,null);
 if(padrao.trips&&inicio!=null){
  var cand=padrao.trips.filter(function(t){var e=(t.schedule||[])[0];return e&&Math.abs(ctMin(e.arrival_time)-inicio)<=1;});
  if(cand.length)viagem={viagem:cand[0]};
 }
 var esc={};
 if(viagem&&viagem.viagem)(viagem.viagem.schedule||[]).forEach(function(s){esc[String(s.stop_id)]=ctMin(s.arrival_time);});
 var atraso=0;var progProxima=esc[String(paragens[idx].id)];
 try{var ra=await fetch(API+'/arrivals/by_stop/'+encodeURIComponent(paragens[idx].id));var arr=await ra.json();
  var meu=(Array.isArray(arr)?arr:[]).filter(function(a){return String(a.line_id)===String(v.line_id)&&progProxima!=null&&Math.abs(ctMin(a.scheduled_arrival)-progProxima)<=1;})[0];
  if(meu&&meu.estimated_arrival_unix&&meu.scheduled_arrival_unix)atraso=(meu.estimated_arrival_unix-meu.scheduled_arrival_unix)/60;
 }catch(e){}
 if(!atraso&&progProxima!=null&&v.current_status!=='STOPPED_AT')atraso=Math.min(60,Math.max(0,ctAgoraMin()-progProxima));
 var agora=ctAgoraMin();
 var etas=paragens.map(function(p,i){
  if(i<idx)return null;
  var base=esc[String(p.id)];
  if(base==null){var d=distanciaKm(v.lat,v.lon,p.lat,p.lon);return agora+(d/18)*60+(i-idx)*0.4;}
  return base+atraso;
 });
 if(etas[idx]!=null&&etas[idx]<agora-0.5){var desvio=(agora+0.5)-etas[idx];etas=etas.map(function(e){return e==null?null:e+desvio;});atraso+=desvio;}
 camadaTrajeto.clearLayers();
 var pontos=paragens.map(function(p){return [p.lat,p.lon];});
 L.polyline(pontos,{color:'#111',weight:9,opacity:.85}).addTo(camadaTrajeto);
 L.polyline(pontos,{color:'#2563eb',weight:5,opacity:1}).addTo(camadaTrajeto);
 if(!veiculos){try{var rv=await fetch(API+'/vehicles');veiculos=await rv.json();}catch(e){veiculos=[];}}
 var corSeg={};
 (Array.isArray(veiculos)?veiculos:[]).forEach(function(o){
  if(String(o.line_id)!==String(v.line_id))return;
  if(o.current_status==='STOPPED_AT')return;
  var vel=(o.speed==null?99:+o.speed);
  if(vel>=12)return;
  var cor=vel<3?'#ef4444':'#facc15';
  var bi=-1,bdd=1e9;
  for(var i=Math.max(0,idx-1);i<paragens.length-1;i++){var d=distanciaKm(+o.lat,+o.lon,(paragens[i].lat+paragens[i+1].lat)/2,(paragens[i].lon+paragens[i+1].lon)/2);if(d<bdd){bdd=d;bi=i;}}
  if(bi>=0&&bdd<0.6&&(cor==='#ef4444'||!corSeg[bi]))corSeg[bi]=cor;
 });
 Object.keys(corSeg).forEach(function(i){i=+i;L.polyline([[paragens[i].lat,paragens[i].lon],[paragens[i+1].lat,paragens[i+1].lon]],{color:corSeg[i],weight:7,opacity:.95}).addTo(camadaTrajeto);});
 paragens.forEach(function(p,i){
  L.circleMarker([p.lat,p.lon],{radius:4,color:'#2563eb',weight:2,fillColor:'#fff',fillOpacity:1}).bindPopup('🚏 '+p.nome).addTo(camadaTrajeto);
  if(i>=idx&&etas[i]!=null&&etas[i]>=agora-1){
   L.marker([p.lat,p.lon],{interactive:false,icon:L.divIcon({className:'hora-paragem',html:ctFmt(etas[i]),iconSize:[38,18],iconAnchor:[19,9]})}).addTo(camadaTrajeto);
  }
 });
 if(centrar){try{mapa.fitBounds(L.latLngBounds(pontos),{padding:[30,30]});}catch(e){}}
 var btn=document.getElementById('limparTrajeto');if(btn)btn.hidden=false;
 var est=document.getElementById('estado');
 if(est)est.textContent='🚌 Trajeto da linha '+v.line_id+(atraso>=2?' · ⚠️ atraso '+Math.round(atraso)+' min':'');
 ctLegenda(atraso);
 return veiculos;
}
window.desenharTrajeto=async function(v,centrar){
 if(!v||!v.pattern_id){if(ctOriginal)return ctOriginal(v,centrar);return;}
 ctLimparSel();
 var id=v.id||v.vehicle_id;
 ctSel={id:id,falhas:0,timer:null};
 try{await ctDesenhar(v,centrar,null);}catch(e){ctLimparSel();var est2=document.getElementById('estado');if(est2)est2.textContent='⚠️ Erro no trajeto: '+e.message;if(ctOriginal){await ctOriginal(v,centrar);var est3=document.createElement('div');est3.style.cssText='background:#fee;color:#900;padding:8px;font-weight:700';est3.textContent='⚠️ Erro no trajeto: '+e.message;document.body.prepend(est3);return;}throw e;}
 if(ctSel)ctSel.timer=setInterval(async function(){
  if(!ctSel)return;
  try{var r=await fetch(API+'/vehicles');var lista=await r.json();
   var novo=(Array.isArray(lista)?lista:[]).filter(function(o){return String(o.id||o.vehicle_id)===String(id);})[0];
   if(!novo){if(++ctSel.falhas>=2)ctLimparSel();return;}
   ctSel.falhas=0;await ctDesenhar(novo,false,lista);
  }catch(e){}
 },30000);
};
})();
var API='https://api.carrismetropolitana.pt/v2';
(function(){
'use strict';
function pbMin(h){if(!h)return null;var p=String(h).split(':');return (+p[0])*60+(+p[1]||0);}
function pbFmt(m){m=((Math.round(m)%1440)+1440)%1440;var h=Math.floor(m/60),n=m%60;return (h<10?'0':'')+h+':'+(n<10?'0':'')+n;}
function pbBase(id){if(!id)return null;var s=String(id);var m=s.match(/\[(\d+_\d+_\d+)\]\s*$/);if(m)return m[1];return s.replace(/^\[[^\]]+\]/,'');}
async function pbPadrao(base){
 var cand=[base];['_1','_2','_0','_3','_4'].forEach(function(s){var c=base.replace(/_\d+$/,s);if(cand.indexOf(c)<0)cand.push(c);});
 for(var i=0;i<cand.length;i++){try{var r=await fetch(API+'/patterns/'+encodeURIComponent(cand[i]));var d=await r.json();var p=Array.isArray(d)?d[0]:d;if(p&&p.path&&p.path.length)return p;}catch(e){}}
 return null;
}
async function pbParagemId(nome){
 if(!Object.keys(cacheParagens).length){try{var r=await fetch(API+'/stops');var ps=await r.json();(Array.isArray(ps)?ps:[]).forEach(function(s){cacheParagens[s.id]=s;});}catch(e){}}
 var vals=Object.values(cacheParagens);
 for(var i=0;i<vals.length;i++){if(vals[i].name===nome||vals[i].long_name===nome)return vals[i].id;}
 return null;
}
var pbChave='';
async function pbAtualizar(){
 var caixa=document.getElementById('resultado-trajeto')||document.getElementById('resultadoTrajeto');
 if(!caixa)return;
 var passos=Array.prototype.slice.call(caixa.querySelectorAll('.passo-percurso'));
 if(!passos.length)return;
 var botoes=caixa.querySelectorAll('button[data-linha]');
 if(!botoes.length)return;
 var linha=botoes[botoes.length-1].getAttribute('data-linha');
 var embNome=null,embHora=null;
 passos.forEach(function(p){var m=p.textContent.match(new RegExp('Apanhe o autocarro '+linha+' às (\\d{1,2}:\\d{2}) em (.+?)(?: \\(|$)'));if(m){embHora=m[1];embNome=m[2].trim();}});
 var fimNome=null,metros=0;
 passos.forEach(function(p){var m=p.textContent.match(/Saia em (.+?) e ande (\d+)m/);if(m){fimNome=m[1].trim();metros=+m[2];}});
 if(!embNome||!fimNome||!embHora)return;
 var chave=linha+'|'+embNome+'|'+fimNome+'|'+embHora;
 if(chave===pbChave&&document.getElementById('chegada-destino-planeador'))return;
 pbChave=chave;
 var embId=await pbParagemId(embNome);var fimId=await pbParagemId(fimNome);
 if(!embId||!fimId)return;
 var chegada=null;
 try{var r=await fetch(API+'/arrivals/by_stop/'+encodeURIComponent(embId));var lista=await r.json();
  var daLinha=(Array.isArray(lista)?lista:[]).filter(function(a){return String(a.line_id)===String(linha);});
  chegada=daLinha.filter(function(a){return pbFmt(pbMin(a.estimated_arrival||a.scheduled_arrival))===embHora;})[0]||daLinha[0]||null;
 }catch(e){}
 if(!chegada)return;
 var bases=[];var b=pbBase(chegada.pattern_id);if(b)bases.push(b);
 try{var rr=await fetch(API+'/routes/'+encodeURIComponent(linha));var dd=await rr.json();var rota=Array.isArray(dd)?dd[0]:dd;
  ((rota&&rota.patterns)||[]).forEach(function(p){var id=typeof p==='string'?p:(p.id||p.pattern_id);var bb=pbBase(id);if(bb&&bases.indexOf(bb)<0)bases.push(bb);});}catch(e){}
 var horaEmb=pbMin(chegada.scheduled_arrival);
 var atraso=(chegada.estimated_arrival_unix&&chegada.scheduled_arrival_unix)?(chegada.estimated_arrival_unix-chegada.scheduled_arrival_unix)/60:0;
 var hoje=new Date();var ds=''+hoje.getFullYear()+('0'+(hoje.getMonth()+1)).slice(-2)+('0'+hoje.getDate()).slice(-2);
 var melhor=null;
 for(var i=0;i<bases.length;i++){
  var padrao=await pbPadrao(bases[i]);if(!padrao||!padrao.trips)continue;
  padrao.trips.forEach(function(t){
   if(t.valid_on&&t.valid_on.length&&t.valid_on.indexOf(ds)<0)return;
   var emb=null,fim=null;
   (t.schedule||[]).forEach(function(s){if(String(s.stop_id)===String(embId))emb=s;if(String(s.stop_id)===String(fimId))fim=s;});
   if(!emb||!fim||(+fim.stop_sequence)<=(+emb.stop_sequence))return;
   var dif=Math.abs(pbMin(emb.arrival_time)-horaEmb);
   if(!melhor||dif<melhor.dif)melhor={dif:dif,fim:fim};
  });
  if(melhor&&melhor.dif<=1)break;
 }
 if(!melhor||melhor.dif>3)return;
 var minAutocarro=pbMin(melhor.fim.arrival_time)+atraso;
 var minPe=metros?Math.max(1,Math.round(metros/80)):0;
 var antiga=document.getElementById('chegada-destino-planeador');if(antiga)antiga.remove();
 var div=document.createElement('div');div.id='chegada-destino-planeador';
 div.style.cssText='margin-top:10px;padding-top:8px;border-top:1px solid rgba(128,128,128,.4);font-weight:700';
 div.textContent='🏁 Chegada prevista ao destino às '+pbFmt(minAutocarro+minPe)+(minPe?' (autocarro às '+pbFmt(minAutocarro)+' + '+minPe+' min a pé)':'');
 caixa.appendChild(div);
}
function pbLigar(){
 ['resultado-trajeto','resultadoTrajeto'].forEach(function(id){var caixa=document.getElementById(id);if(!caixa)return;
  new MutationObserver(function(){clearTimeout(window.__pbTimer);window.__pbTimer=setTimeout(function(){pbAtualizar().catch(function(){});},500);}).observe(caixa,{childList:true,subtree:true,characterData:true});});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',pbLigar);else pbLigar();

var plEstilo=document.createElement('style');
plEstilo.textContent='.tempo-trecho{background:#fff;color:#111;border:1.5px solid #555;border-radius:6px;font:700 11px system-ui,sans-serif;text-align:center;line-height:16px;box-shadow:0 1px 3px rgba(0,0,0,.5);pointer-events:none;white-space:nowrap}.marcador-trecho{font-size:20px;text-align:center;pointer-events:none;text-shadow:0 1px 2px #fff}';
document.head.appendChild(plEstilo);
var plChave='';
var plCamada=null;
async function plParagem(nome){
 if(!Object.keys(cacheParagens).length){try{var r=await fetch(API+'/stops');var ps=await r.json();(Array.isArray(ps)?ps:[]).forEach(function(s){cacheParagens[s.id]=s;});}catch(e){}}
 var vals=Object.values(cacheParagens);
 for(var i=0;i<vals.length;i++){if(vals[i].name===nome||vals[i].long_name===nome)return vals[i];}
 return null;
}
function plOrigem(){
 var cands=[];
 try{if(typeof minhaLocalizacao!=='undefined')cands.push(minhaLocalizacao);}catch(e){}
 try{if(typeof minhaPosicao!=='undefined')cands.push(minhaPosicao);}catch(e){}
 try{if(typeof posicaoAtual!=='undefined')cands.push(posicaoAtual);}catch(e){}
 cands.push(window.minhaLocalizacao,window.minhaPosicao,window.posicaoAtual);
 for(var i=0;i<cands.length;i++){var c=cands[i];if(c&&isFinite(+c.lat)&&isFinite(+(c.lon!=null?c.lon:c.lng)))return{lat:+c.lat,lon:+(c.lon!=null?c.lon:c.lng)};}
 try{if(typeof CENTRO!=='undefined'&&CENTRO&&isFinite(+CENTRO[0]))return{lat:+CENTRO[0],lon:+CENTRO[1]};}catch(e){} return{lat:38.7223,lon:-9.1393};
}
async function plDestino(){
 var cands=[];
 try{if(typeof destinoAtual!=='undefined')cands.push(destinoAtual);}catch(e){}
 try{if(typeof coordenadasDestino!=='undefined')cands.push(coordenadasDestino);}catch(e){}
 for(var i=0;i<cands.length;i++){var c=cands[i];if(c&&isFinite(+c.lat)&&isFinite(+(c.lon!=null?c.lon:c.lng)))return{lat:+c.lat,lon:+(c.lon!=null?c.lon:c.lng)};}
 var inp=document.getElementById('destino');var q=inp?inp.value.trim():'';
 if(!q)return null;
 try{var r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pt&q='+encodeURIComponent(q));var d=await r.json();
  if(d&&d[0])return{lat:+d[0].lat,lon:+d[0].lon};}catch(e){}
 return null;
}
function plRotulo(lat,lon,txt){
 L.marker([lat,lon],{interactive:false,icon:L.divIcon({className:'tempo-trecho',html:txt,iconSize:[64,18],iconAnchor:[32,9]})}).addTo(plCamada);
}
function plMarcador(p,emoji,titulo){
 L.marker([p.lat,p.lon],{icon:L.divIcon({className:'marcador-trecho',html:emoji,iconSize:[26,26],iconAnchor:[13,13]})}).bindPopup(titulo).addTo(plCamada);
}
function plMeio(a,b){return{lat:(+a.lat+ +b.lat)/2,lon:(+a.lon+ +b.lon)/2};}
async function plDesenhar(){
 var caixa=document.getElementById('resultadoTrajeto')||document.getElementById('resultado-trajeto');
 if(!caixa||typeof mapa==='undefined')return;
 var texto=caixa.textContent.replace(/\s+/g,' ');
 var m=texto.match(/(\d{3,4}[A-Z]?)\s*—\s*apanhar em (.+?) às (\d{1,2}:\d{2}).*?\((\d+) m\), sair em (.+?) \((\d+) m do destino\)/);
 if(!m)return;
 var linha=m[1],embNome=m[2].trim(),embHora=m[3],metrosOrigem=+m[4],fimNome=m[5].trim(),metrosDestino=+m[6];
 var chave=linha+'|'+embNome+'|'+embHora+'|'+fimNome;
 if(chave===plChave&&document.getElementById('chegada-destino-planeador'))return;
 plChave=chave;
 var emb=await plParagem(embNome);var fim=await plParagem(fimNome);
 if(!emb||!fim)return;
 var origem=plOrigem();var destino=await plDestino();
 var chegada=null;
 try{var r=await fetch(API+'/arrivals/by_stop/'+encodeURIComponent(emb.id));var lista=await r.json();
  var daLinha=(Array.isArray(lista)?lista:[]).filter(function(a){return String(a.line_id)===String(linha);});
  chegada=daLinha.filter(function(a){return pbFmt(pbMin(a.estimated_arrival||a.scheduled_arrival))===embHora;})[0]||daLinha[0]||null;
 }catch(e){}
 var bases=[];if(chegada){var b=pbBase(chegada.pattern_id);if(b)bases.push(b);}
 try{var rr=await fetch(API+'/routes/'+encodeURIComponent(linha));var dd=await rr.json();var rota=Array.isArray(dd)?dd[0]:dd;
  ((rota&&rota.patterns)||[]).forEach(function(p){var id=typeof p==='string'?p:(p.id||p.pattern_id);var bb=pbBase(id);if(bb&&bases.indexOf(bb)<0)bases.push(bb);});}catch(e){}
 var horaEmb=chegada?pbMin(chegada.scheduled_arrival):pbMin(embHora);
 var atraso=(chegada&&chegada.estimated_arrival_unix&&chegada.scheduled_arrival_unix)?(chegada.estimated_arrival_unix-chegada.scheduled_arrival_unix)/60:0;
 var hoje=new Date();var ds=''+hoje.getFullYear()+('0'+(hoje.getMonth()+1)).slice(-2)+('0'+hoje.getDate()).slice(-2);
 var melhor=null;var melhorPadrao=null;
 for(var i=0;i<bases.length;i++){
  var padrao=await pbPadrao(bases[i]);if(!padrao)continue;
  var temEmb=false,temFim=false,seqEmb=0,seqFim=0;
  (padrao.path||[]).forEach(function(p){if(String(p.stop_id)===String(emb.id)){temEmb=true;seqEmb=+p.stop_sequence;}if(String(p.stop_id)===String(fim.id)){temFim=true;seqFim=+p.stop_sequence;}});
  if(!temEmb||!temFim||seqFim<=seqEmb)continue;
  if(!melhorPadrao)melhorPadrao={padrao:padrao,seqEmb:seqEmb,seqFim:seqFim};
  (padrao.trips||[]).forEach(function(t){
   if(t.valid_on&&t.valid_on.length&&t.valid_on.indexOf(ds)<0)return;
   var e1=null,f1=null;
   (t.schedule||[]).forEach(function(s){if(String(s.stop_id)===String(emb.id))e1=s;if(String(s.stop_id)===String(fim.id))f1=s;});
   if(!e1||!f1)return;
   var dif=Math.abs(pbMin(e1.arrival_time)-horaEmb);
   if(!melhor||dif<melhor.dif)melhor={dif:dif,fim:f1,padrao:padrao,seqEmb:seqEmb,seqFim:seqFim};
  });
  if(melhor&&melhor.dif<=1)break;
 }
 var minAutocarro=null;
 if(melhor&&melhor.dif<=3)minAutocarro=pbMin(melhor.fim.arrival_time)+atraso; if(minAutocarro==null){try{var rf=await fetch(API+'/arrivals/by_stop/'+encodeURIComponent(fim.id));var lf=await rf.json();var distEF=distanciaKm(+emb.lat,+emb.lon,+fim.lat,+fim.lon);var minT=Math.max(3,distEF/45*60);var candF=(Array.isArray(lf)?lf:[]).filter(function(a){return String(a.line_id)===String(linha)&&pbMin(a.scheduled_arrival)>pbMin(embHora)+minT;}).sort(function(a,b){return pbMin(a.scheduled_arrival)-pbMin(b.scheduled_arrival);});if(candF.length)minAutocarro=pbMin(candF[0].estimated_arrival||candF[0].scheduled_arrival);else minAutocarro=pbMin(embHora)+Math.max(5,distEF*1.4/18*60);}catch(e){}}
 var minPeOrigem=Math.max(1,Math.round(metrosOrigem/80));
 var minPeDestino=Math.max(1,Math.round(metrosDestino/80));
 if(plCamada)plCamada.clearLayers();else{plCamada=L.layerGroup().addTo(mapa);}
 var pontosTodos=[];
 function plLinha(pts,op){L.polyline(pts,op).addTo(plCamada);pts.forEach(function(p){pontosTodos.push(p);});}
 plLinha([[origem.lat,origem.lon],[+emb.lat,+emb.lon]],{color:'#111',weight:4,dashArray:'2 8',opacity:.9});
 var meio1=plMeio(origem,emb);plRotulo(meio1.lat,meio1.lon,'🚶 '+minPeOrigem+' min');
 var ptsBus=[[+emb.lat,+emb.lon],[+fim.lat,+fim.lon]];
 var escPadrao=melhor||melhorPadrao;
 if(escPadrao&&escPadrao.padrao){
  var pts=(escPadrao.padrao.path||[]).filter(function(p){return +p.stop_sequence>=escPadrao.seqEmb&&+p.stop_sequence<=escPadrao.seqFim;}).sort(function(a,b){return a.stop_sequence-b.stop_sequence;}).map(function(p){var s=cacheParagens[p.stop_id];return s?[+s.lat,+s.lon]:null;}).filter(Boolean);
  if(pts.length>=2)ptsBus=pts;
 }
 plLinha(ptsBus,{color:'#111',weight:8,opacity:.8});
 plLinha(ptsBus,{color:'#2563eb',weight:5,opacity:1});
 ptsBus.forEach(function(p){L.circleMarker(p,{radius:3.5,color:'#2563eb',weight:2,fillColor:'#fff',fillOpacity:1}).addTo(plCamada);});
 var meioBus=ptsBus[Math.floor(ptsBus.length/2)];
 var minBus=minAutocarro!=null?Math.max(1,Math.round(minAutocarro-pbMin(embHora))):null;
 if(minBus)plRotulo(meioBus[0],meioBus[1],'🚌 '+linha+' · '+minBus+' min');
 if(destino){
  plLinha([[+fim.lat,+fim.lon],[destino.lat,destino.lon]],{color:'#111',weight:4,dashArray:'2 8',opacity:.9});
  var meio2=plMeio(fim,destino);plRotulo(meio2.lat,meio2.lon,'🚶 '+minPeDestino+' min');
 }
 plMarcador(origem,'📍','Início');
 plMarcador({lat:+emb.lat,lon:+emb.lon},'🚏','Apanhar o '+linha+' em '+embNome+' às '+embHora);
 plMarcador({lat:+fim.lat,lon:+fim.lon},'🏁','Sair em '+fimNome+(minAutocarro!=null?' às '+pbFmt(minAutocarro):''));
 if(destino)plMarcador(destino,'🎯','Destino');
 if(/transbordo/i.test(texto))plMarcador({lat:+fim.lat,lon:+fim.lon},'🔄','Transbordo');
 try{mapa.fitBounds(L.latLngBounds(pontosTodos),{padding:[35,35]});}catch(e){}
 if(minAutocarro!=null){
  var antiga=document.getElementById('chegada-destino-planeador');if(antiga)antiga.remove();
  var div=document.createElement('div');div.id='chegada-destino-planeador';
  div.style.cssText='margin-top:10px;padding-top:8px;border-top:1px solid rgba(128,128,128,.4);font-weight:700';
  div.textContent='🏁 Chegada prevista ao destino às '+pbFmt(minAutocarro+minPeDestino)+' (autocarro às '+pbFmt(minAutocarro)+' + '+minPeDestino+' min a pé)';
  caixa.appendChild(div);
 }
}
function plLigar(){
 ['resultadoTrajeto','resultado-trajeto'].forEach(function(id){var caixa=document.getElementById(id);if(!caixa)return;
  new MutationObserver(function(){clearTimeout(window.__plTimer);window.__plTimer=setTimeout(function(){plDesenhar().catch(function(){});},600);}).observe(caixa,{childList:true,subtree:true,characterData:true});});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',plLigar);else plLigar();
})();

/* Trajeto completo por defeito: com uma só opção, desenha já todas as pernas (caminhadas + autocarros, com transbordo) sem precisar de carregar, mantendo os tempos. Ao clicar num autocarro, aproxima o mapa. */
(function(){
'use strict';
var API_AUTO='https://api.carrismetropolitana.pt/v2';
var ultimaChave='',aDesenhar=false;
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
function ponto(p){return [+(p.lat||p.stop_lat),+(p.lon||p.lng||p.stop_lon)];}
async function paragens(){try{if(typeof cacheParagens!=='undefined'&&cacheParagens&&!Array.isArray(cacheParagens)&&Object.keys(cacheParagens).length)return Object.values(cacheParagens);}catch(e){}try{var r=await fetch(API_AUTO+'/stops');var d=await r.json();return Array.isArray(d)?d:(d.data||[]);}catch(e){return [];}}
function achaParagem(lista,nome){var n=norm(nome),exata=null,parcial=null;lista.forEach(function(p){var pn=norm(p.long_name||p.name);if(pn===n)exata=p;else if(!parcial&&pn&&(pn.indexOf(n)>=0||n.indexOf(pn)>=0))parcial=p;});return exata||parcial;}
async function troco(linha,emb,fim,lista){for(var v=0;v<2;v++){try{var r=await fetch(API_AUTO+'/patterns/'+encodeURIComponent(linha+'_'+v+'_1'));if(!r.ok)continue;var pat=await r.json();if(Array.isArray(pat))pat=pat[0];if(!pat||!pat.path)continue;var ie=-1,ifim=-1;pat.path.forEach(function(s,j){var id=String(s.stop_id||s.id);if(id===String(emb.id))ie=j;if(id===String(fim.id))ifim=j;});if(ie>=0&&ifim>ie){var porId={};lista.forEach(function(p){porId[String(p.id)]=p;});var pts=pat.path.slice(ie,ifim+1).map(function(s){return ponto(s.stop||porId[String(s.stop_id||s.id)]||s);}).filter(function(p){return p[0]>36&&p[0]<43&&p[1]>-10&&p[1]<-6;});if(pts.length>=2)return pts;}}catch(e){}}return [ponto(emb),ponto(fim)];}
async function desenhar(){
var caixa=document.getElementById('resultadoTrajeto');if(!caixa)return;
var texto=caixa.textContent||'';if(/Opção\s*2/.test(texto))return;
if(caixa.querySelectorAll('.percurso-bonito,.opcao-viagem').length>1)return;
var passos=Array.prototype.slice.call(caixa.querySelectorAll('.passo-percurso'));if(!passos.length)return;
var chave=passos.map(function(e){return e.textContent.replace(/\s+/g,' ').trim();}).join('|');
if(chave===ultimaChave||aDesenhar)return;
var minCaminha1=null,metrosSaidaFinal=null,chegada=null,pernas=[];
passos.forEach(function(el){var t=el.textContent.replace(/\s+/g,' ').trim();var mc=t.match(/Ande \d+\s*m até à paragem .+?\(~(\d+) min\)/);if(mc)minCaminha1=+mc[1];var mg=t.match(/Chegada estimada às (\d{1,2}:\d{2})/);if(mg)chegada=mg[1];var ms=t.match(/Saia em .+? e ande (\d+)\s*m/);if(ms)metrosSaidaFinal=+ms[1];var botao=el.querySelector('button[data-linha]');var mp=t.match(/Percurso:\s*(.+?)\s*→\s*(.+?)(?:\.|$)/);var mh=t.match(/Apanhe (?:o \d+[A-Z]? )?às (\d{1,2}:\d{2})/);if(botao&&mp)pernas.push({linha:botao.dataset.linha,hora:mh?mh[1]:null,embNome:mp[1].trim(),fimNome:mp[2].trim()});});
if(!pernas.length)return;
aDesenhar=true;
try{
var lista=await paragens();if(!lista.length)return;
var trocos=[];
for(var i=0;i<pernas.length;i++){var emb=achaParagem(lista,pernas[i].embNome),fim=achaParagem(lista,pernas[i].fimNome);if(!emb||!fim)return;trocos.push({perna:pernas[i],emb:emb,fim:fim,pontos:await troco(pernas[i].linha,emb,fim,lista)});}
if(typeof mapa==='undefined'||typeof L==='undefined')return;
var marcadores=[];try{if(typeof camadaPlaneador!=='undefined'&&camadaPlaneador)camadaPlaneador.eachLayer(function(l){if(l.getLatLng)marcadores.push(l.getLatLng());});}catch(e){}
var origem=marcadores[0]?[marcadores[0].lat,marcadores[0].lng]:((typeof CENTRO!=='undefined'&&CENTRO)?[CENTRO[0],CENTRO[1]]:null);
var destino=marcadores[1]?[marcadores[1].lat,marcadores[1].lng]:null;
if(typeof camadaTrajeto!=='undefined'&&camadaTrajeto)camadaTrajeto.clearLayers();
var camada=(typeof camadaTrajeto!=='undefined'&&camadaTrajeto)?camadaTrajeto:L.layerGroup().addTo(mapa);
var todos=[];
function linhaPontos(pts,cor,tracejado){if(!pts||pts.length<2)return;L.polyline(pts,{color:'#111',weight:8,opacity:.75,dashArray:tracejado||null}).addTo(camada);L.polyline(pts,{color:cor,weight:5,opacity:1,dashArray:tracejado||null}).addTo(camada);pts.forEach(function(p){todos.push(p);});}
function etiqueta(p,txt){L.marker(p,{icon:L.divIcon({className:'',html:'<div class="hora-paragem">'+txt+'</div>',iconSize:null})}).addTo(camada);todos.push(p);}
function meio(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2];}
var cores=['#2563eb','#dc2626','#7c3aed','#059669'];
if(origem){linhaPontos([origem,ponto(trocos[0].emb)],'#16a34a','2 8');if(minCaminha1)etiqueta(meio(origem,ponto(trocos[0].emb)),'🚶 '+minCaminha1+' min');}
trocos.forEach(function(tr,i){linhaPontos(tr.pontos,cores[i%cores.length]);tr.pontos.forEach(function(p){L.circleMarker(p,{radius:3.5,color:cores[i%cores.length],weight:2,fillColor:'#fff',fillOpacity:1}).addTo(camada);});etiqueta(ponto(tr.emb),'🚌 '+tr.perna.linha+(tr.perna.hora?' · '+tr.perna.hora:''));etiqueta(ponto(tr.fim),'🚏 '+tr.perna.fimNome);var prox=trocos[i+1]?ponto(trocos[i+1].emb):destino;if(prox)linhaPontos([ponto(tr.fim),prox],'#16a34a','2 8');});
if(destino)etiqueta(destino,'🏁 '+(chegada?chegada+' · ':'')+'🚶 '+(metrosSaidaFinal?Math.max(1,Math.round(metrosSaidaFinal/80))+' min':''));
if(todos.length){var limites=L.latLngBounds(todos.filter(function(p){return p[0]>38&&p[0]<39.5&&p[1]>-9.6&&p[1]<-8.6;}));if(limites.isValid())mapa.setView(limites.getCenter(),11,{animate:true});}
ultimaChave=chave;
}catch(e){}finally{aDesenhar=false;}
}
function ligar(){var caixa=document.getElementById('resultadoTrajeto');if(!caixa)return;var t=null;new MutationObserver(function(){clearTimeout(t);t=setTimeout(desenhar,700);}).observe(caixa,{childList:true,subtree:true,characterData:true});setTimeout(desenhar,800);}
function zoomAutocarro(e){var alvo=e.target.closest?e.target.closest('.leaflet-marker-icon'):null;if(!alvo)return;var txt=alvo.textContent||'';if(txt.indexOf('🚌')<0&&!/\b\d{3,4}[A-Z]?\b/.test(txt))return;setTimeout(function(){try{if(typeof mapa==='undefined')return;var centro=null;mapa.eachLayer(function(l){if(l.getLatLng&&l.getElement&&l.getElement()===alvo)centro=l.getLatLng();});if(centro)mapa.setView(centro,Math.max(mapa.getZoom(),17),{animate:true});}catch(err){}},600);}
document.addEventListener('click',zoomAutocarro,true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();

/* Formato atual dos passos: Ande … até X / Em X · previsto HH:MM / Saia em Y e apanhe… */
(function(){
'use strict';
var API2='https://api.carrismetropolitana.pt/v2',ultima='',ocupado=false;
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();}
function ponto(p){return [+(p.lat||p.stop_lat),+(p.lon||p.lng||p.stop_lon)];}
async function paragens(){try{if(typeof cacheParagens!=='undefined'&&cacheParagens&&!Array.isArray(cacheParagens)&&Object.keys(cacheParagens).length)return Object.values(cacheParagens);}catch(e){}try{var r=await fetch(API2+'/stops');var d=await r.json();return Array.isArray(d)?d:(d.data||[]);}catch(e){return [];}}
function acha(lista,nome){var n=norm(nome),ex=null,pa=null;lista.forEach(function(p){var pn=norm(p.long_name||p.name);if(pn===n)ex=p;else if(!pa&&pn&&(pn.indexOf(n)>=0||n.indexOf(pn)>=0))pa=p;});return ex||pa;}
async function troco(linha,emb,fim,lista){for(var v=0;v<2;v++){try{var r=await fetch(API2+'/patterns/'+encodeURIComponent(linha+'_'+v+'_1'));if(!r.ok)continue;var pat=await r.json();if(Array.isArray(pat))pat=pat[0];if(!pat||!pat.path)continue;var ie=-1,ifim=-1;pat.path.forEach(function(s,j){var id=String(s.stop_id||s.id);if(id===String(emb.id))ie=j;if(id===String(fim.id))ifim=j;});if(ie>=0&&ifim>ie){var porId={};lista.forEach(function(p){porId[String(p.id)]=p;});var pts=pat.path.slice(ie,ifim+1).map(function(s){return ponto(s.stop||porId[String(s.stop_id||s.id)]||s);}).filter(function(p){return p[0]>36&&p[0]<43&&p[1]>-10&&p[1]<-6;});if(pts.length>=2)return pts;}}catch(e){}}return [ponto(emb),ponto(fim)];}
async function desenhar2(){
var caixa=document.getElementById('resultadoTrajeto');if(!caixa)return;
if(/Opção\s*2/.test(caixa.textContent||''))return;
if(caixa.querySelectorAll('.percurso-bonito,.opcao-viagem').length>1)return;
var passos=Array.prototype.slice.call(caixa.querySelectorAll('.passo-percurso'));if(!passos.length)return;
var chave=passos.map(function(e){return e.textContent.replace(/\s+/g,' ').trim();}).join('|');
if(chave===ultima||ocupado)return;
var metros1=null,metrosFinal=null,pernas=[];
passos.forEach(function(el){
var t=el.textContent.replace(/\s+/g,' ').trim();
var mc=t.match(/Ande (\d+)\s*m até /);if(mc&&metros1===null)metros1=+mc[1];
var ms=t.match(/Saia em (.+?) e (apanhe|ande)(?: (\d+)\s*m)?/);
if(ms&&pernas.length&&!pernas[pernas.length-1].fimNome){pernas[pernas.length-1].fimNome=ms[1].trim();if(ms[3])metrosFinal=+ms[3];}
var botao=el.querySelector('button[data-linha]')||el.querySelector('button');
var me=t.match(/Em (.+?) · previsto\s*(\d{1,2}:\d{2})/);
if(botao&&me){var linha=(botao.dataset&&botao.dataset.linha)||(botao.textContent.match(/\d+[A-Z]?/)||[])[0];if(linha)pernas.push({linha:linha,hora:me[2],embNome:me[1].trim(),fimNome:null});}
});
pernas=pernas.filter(function(p){return p.fimNome;});
if(!pernas.length)return;
ocupado=true;
try{
var lista=await paragens();if(!lista.length)return;
var trocos=[];
for(var i=0;i<pernas.length;i++){var emb=acha(lista,pernas[i].embNome),fim=acha(lista,pernas[i].fimNome);if(!emb||!fim)return;trocos.push({perna:pernas[i],emb:emb,fim:fim,pontos:await troco(pernas[i].linha,emb,fim,lista)});}
if(typeof mapa==='undefined'||typeof L==='undefined')return;
var marcadores=[];try{if(typeof camadaPlaneador!=='undefined'&&camadaPlaneador)camadaPlaneador.eachLayer(function(l){if(l.getLatLng)marcadores.push(l.getLatLng());});}catch(e){}
var origem=marcadores[0]?[marcadores[0].lat,marcadores[0].lng]:((typeof CENTRO!=='undefined'&&CENTRO)?[CENTRO[0],CENTRO[1]]:null);
var destino=marcadores[1]?[marcadores[1].lat,marcadores[1].lng]:null;
if(typeof camadaTrajeto!=='undefined'&&camadaTrajeto)camadaTrajeto.clearLayers();
var camada=(typeof camadaTrajeto!=='undefined'&&camadaTrajeto)?camadaTrajeto:L.layerGroup().addTo(mapa);
var todos=[];
function linhaPontos(pts,cor,tracejado){if(!pts||pts.length<2)return;L.polyline(pts,{color:'#111',weight:8,opacity:.75,dashArray:tracejado||null}).addTo(camada);L.polyline(pts,{color:cor,weight:5,opacity:1,dashArray:tracejado||null}).addTo(camada);pts.forEach(function(p){todos.push(p);});}
function etiqueta(p,txt){L.marker(p,{icon:L.divIcon({className:'',html:'<div class="hora-paragem">'+txt+'</div>',iconSize:null})}).addTo(camada);todos.push(p);}
function meio(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2];}
var cores=['#2563eb','#dc2626','#7c3aed','#059669'];
if(origem){linhaPontos([origem,ponto(trocos[0].emb)],'#16a34a','2 8');if(metros1)etiqueta(meio(origem,ponto(trocos[0].emb)),'🚶 '+Math.max(1,Math.round(metros1/80))+' min');}
trocos.forEach(function(tr,i){linhaPontos(tr.pontos,cores[i%cores.length]);tr.pontos.forEach(function(p){L.circleMarker(p,{radius:3.5,color:cores[i%cores.length],weight:2,fillColor:'#fff',fillOpacity:1}).addTo(camada);});etiqueta(ponto(tr.emb),'🚌 '+tr.perna.linha+' · '+tr.perna.hora);etiqueta(ponto(tr.fim),'🚏 '+tr.perna.fimNome);var prox=trocos[i+1]?ponto(trocos[i+1].emb):destino;if(prox)linhaPontos([ponto(tr.fim),prox],'#16a34a','2 8');});
if(destino)etiqueta(destino,'🏁 🚶 '+(metrosFinal?Math.max(1,Math.round(metrosFinal/80))+' min':''));
if(todos.length){var limites=L.latLngBounds(todos.filter(function(p){return p[0]>38&&p[0]<39.5&&p[1]>-9.6&&p[1]<-8.6;}));if(limites.isValid())mapa.setView(limites.getCenter(),11,{animate:true});}
ultima=chave;
}catch(e){}finally{ocupado=false;}
}
function ligar2(){var caixa=document.getElementById('resultadoTrajeto');if(!caixa)return;var t=null;new MutationObserver(function(){clearTimeout(t);t=setTimeout(desenhar2,700);}).observe(caixa,{childList:true,subtree:true,characterData:true});setTimeout(desenhar2,800);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar2);else ligar2();
})();

/* Estilo escuro, cartões limpos (todo o Transit) + Perto de si:  a andar /  parado antes do número, com 🚌. */
(function(){
'use strict';
var css=''
+'html{background:#070b14!important}'
+'body{background:linear-gradient(180deg,#0a1120,#070b14)!important;color:#f1f5f9!important;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif!important;margin:0!important}'
+'header,main,section,article,.card,.painel,.caixa,#resultadoTrajeto,#perto,#pertoDeSi,.percurso-bonito{background:#111827!important;color:#f1f5f9!important;border:1px solid #263449!important;border-radius:20px!important;box-shadow:0 10px 30px rgba(0,0,0,.35)!important}'
+'main,section,article,.card,.painel,.caixa{padding:16px!important;margin:14px!important}'
+'h1,h2,h3{color:#fff!important;letter-spacing:-.02em}'
+'p,small,li,span,div{color:inherit}'
+'small,.muted{color:#94a3b8!important}'
+'a{color:#60a5fa!important}'
+'input,select,textarea{background:#0b1220!important;color:#fff!important;border:1px solid #334155!important;border-radius:14px!important;padding:13px 14px!important;font-size:16px!important;outline:none!important}'
+'input:focus,select:focus{border-color:#3b82f6!important;box-shadow:0 0 0 3px rgba(59,130,246,.25)!important}'
+'button{background:#1e293b!important;color:#f8fafc!important;border:1px solid #334155!important;border-radius:16px!important;padding:13px 16px!important;font-weight:650!important;box-shadow:none!important;cursor:pointer}'
+'button:active{transform:scale(.99)}'
+'button[data-linha]{background:#2563eb!important;border-color:#2563eb!important;color:#fff!important;border-radius:999px!important;padding:8px 14px!important}'
+'.passo-percurso{background:#0b1220!important;border:1px solid #263449!important;border-radius:16px!important;padding:13px 14px!important;margin:10px 0!important;color:#e2e8f0!important}'
+'#mapa,.leaflet-container{border-radius:20px!important;border:1px solid #263449!important;overflow:hidden!important;background:#0b1220!important}'
+'.hora-paragem{background:#0b1220!important;color:#fff!important;border:1px solid #475569!important;border-radius:999px!important;padding:4px 9px!important;font-weight:750!important;white-space:nowrap!important;box-shadow:0 4px 14px rgba(0,0,0,.45)!important}'
+'.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:#111827!important;color:#f1f5f9!important}'
+'#perto button,#pertoDeSi button,.perto button{display:block!important;width:100%!important;text-align:left!important;margin:8px 0!important;background:#162033!important;font-size:16px!important;line-height:1.35!important}';
var st=document.createElement('style');st.id='tema-escuro-transit';st.textContent=css;document.head.appendChild(st);
var veiculosCache=[],ultimaBusca=0;
function distKm(a,b,c,d){var R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}
async function buscarVeiculos(){if(Date.now()-ultimaBusca<20000&&veiculosCache.length)return veiculosCache;try{var r=await fetch('https://api.carrismetropolitana.pt/v2/vehicles');var d=await r.json();veiculosCache=Array.isArray(d)?d:(d.data||[]);ultimaBusca=Date.now();}catch(e){}return veiculosCache;}
async function decorarPerto(){
var titulos=Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3'));
var perto=null;
titulos.forEach(function(h){if(/Perto de si/i.test(h.textContent))perto=h.parentElement;});
if(!perto)perto=document.getElementById('perto')||document.getElementById('pertoDeSi');
if(!perto)return;
var botoes=Array.prototype.slice.call(perto.querySelectorAll('button')).filter(function(b){return /🚌/.test(b.textContent)&&/\d{3,4}/.test(b.textContent);});
if(!botoes.length)return;
var lista=await buscarVeiculos();
var centro=(typeof CENTRO!=='undefined'&&CENTRO)?CENTRO:[38.7223,-9.1393];
botoes.forEach(function(b){
var t=b.textContent.replace(/\s+/g,' ').trim();
var ml=t.match(/(\d{3,4}[A-Z]?)/);if(!ml)return;
var linha=ml[1];
var mk=t.match(/([\d]+(?:[.,]\d+)?)\s*km/);var kmAlvo=mk?parseFloat(mk[1].replace(',','.')):null;
var candidatos=lista.filter(function(v){return String(v.line_id)===linha;});
if(!candidatos.length)return;
candidatos.sort(function(x,y){var dx=Math.abs(distKm(centro[0],centro[1],+x.lat,+x.lon)-(kmAlvo||0));var dy=Math.abs(distKm(centro[0],centro[1],+y.lat,+y.lon)-(kmAlvo||0));return dx-dy;});
var v=candidatos[0];
var andar=(+v.speed>2)&&v.current_status!=='STOPPED_AT';
var bolinha=andar?'':'';
var limpo=t.replace(/^(?:|)\s*/u,'');
if(!/^🚌/.test(limpo))limpo='🚌 '+limpo;
var novo=limpo;
if(b.textContent.replace(/\s+/g,' ').trim()!==novo)b.textContent=novo;
});
}
function ligarPerto(){return;new MutationObserver(function(){setTimeout(decorarPerto,300);}).observe(document.body,{childList:true,subtree:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligarPerto);else ligarPerto();
})();

/* Perto de si (correção de seleção): botões com 🚌 número ➜ destino · km */
(function(){
'use strict';
var cache=[],quando=0;
function distKm(a,b,c,d){var R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}
async function veiculos(){if(Date.now()-quando<20000&&cache.length)return cache;try{var r=await fetch('https://api.carrismetropolitana.pt/v2/vehicles');var d=await r.json();cache=Array.isArray(d)?d:(d.data||[]);quando=Date.now();}catch(e){}return cache;}
async function decorar(){
var botoes=Array.prototype.slice.call(document.querySelectorAll('button')).filter(function(b){var t=b.textContent;return t.indexOf('🚌')>=0&&/➜/.test(t)&&/km/.test(t)&&!b.closest('.leaflet-container');});
if(!botoes.length)return;
var lista=await veiculos();if(!lista.length)return;
var centro=(typeof CENTRO!=='undefined'&&CENTRO)?CENTRO:[38.7223,-9.1393];
botoes.forEach(function(b){
var t=b.textContent.replace(/\s+/g,' ').trim();
var ml=t.match(/🚌\s*(\d{3,4}[A-Z]?)/);if(!ml)return;
var mk=t.match(/([\d]+(?:[.,]\d+)?)\s*km/);var kmAlvo=mk?parseFloat(mk[1].replace(',','.')):0;
var cand=lista.filter(function(v){return String(v.line_id)===ml[1];});
if(!cand.length){if(!/^(?:|)/u.test(t))b.textContent=' '+t;return;}
cand.sort(function(x,y){return Math.abs(distKm(centro[0],centro[1],+x.lat,+x.lon)-kmAlvo)-Math.abs(distKm(centro[0],centro[1],+y.lat,+y.lon)-kmAlvo);});
var v=cand[0];var andar=(+v.speed>2)&&v.current_status!=='STOPPED_AT';
var limpo=t.replace(/^(?:|)\s*/u,'');
var novo=(andar?'':'')+' '+limpo;
if(t!==novo)b.textContent=novo;
});
}

})();

/* Correções 2026-12-26: bolinha real, visual anterior, filtro do trajeto */
(function(){
'use strict';
function removerTema(){var s=document.getElementById('tema-escuro-transit');if(s)s.remove();}
removerTema();
var obsTema=new MutationObserver(removerTema);obsTema.observe(document.documentElement,{childList:true,subtree:true});setTimeout(function(){obsTema.disconnect();},15000);
var estilo=document.createElement('style');estilo.id='correcoes-transit';
estilo.textContent='.bolinha-estado{display:none!important}';
document.head.appendChild(estilo);
function distKm(a,b,c,d){var R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}
var lista=[],quando=0,buscando=null,historico={};
function buscar(){if(Date.now()-quando<4000&&lista.length)return Promise.resolve(lista);if(buscando)return buscando;
buscando=fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(j){lista=Array.isArray(j)?j:(j.data||j.vehicles||[]);quando=Date.now();buscando=null;return lista;}).catch(function(){buscando=null;return lista;});return buscando;}
function minutosAte(t){var m=t.match(/(\d{1,2}):(\d{2})\s*$/);if(!m)return null;var agora=new Date();var alvo=new Date(agora);alvo.setHours(+m[1],+m[2],0,0);var dif=(alvo-agora)/60000;if(dif<-720)dif+=1440;return dif;}
function decorar(){
var botoes=Array.prototype.slice.call(document.querySelectorAll('#perto button,button.perto-curto')).filter(function(b){return /🚌/.test(b.textContent);});
if(!botoes.length)return;
buscar().then(function(vs){
var centro=(typeof CENTRO!=='undefined'&&CENTRO)?CENTRO:[38.7223,-9.1393];
var agora=Date.now();
botoes.forEach(function(b){
var t=b.textContent.replace(/\s+/g,' ').trim();
var ml=t.match(/🚌\s*(\d{3,4}[A-Z]?)/);if(!ml)return;
var linha=ml[1];var eta=minutosAte(t);
var limpo=t.replace(/^(?:||)\s*/u,'');
var bolinha='';
if(eta!==null&&eta>=-2&&eta<=25&&vs.length){
var cand=vs.filter(function(v){return String(v.line_id)===linha&&v.lat&&v.lon&&(!v.timestamp||agora-(+v.timestamp)<180000);}).map(function(v){var d=distKm(centro[0],centro[1],+v.lat,+v.lon);var esperado=Math.max(0.3,eta*0.35);return{v:v,d:d,erro:Math.abs(d-esperado)};}).filter(function(c){return c.d<12;}).sort(function(x,y){return x.erro-y.erro;});
if(cand.length&&cand[0].erro<2.5){
var v=cand[0].v;var id=String(v.id||v.vehicle_id||linha);
var ant=historico[id];var moveu=ant&&distKm(ant.lat,ant.lon,+v.lat,+v.lon)>0.03;
historico[id]={lat:+v.lat,lon:+v.lon,parado:(ant&&ant.parado||0)};
var vel=+v.speed||0;
if(vel>=3||moveu||((v.current_status==='IN_TRANSIT_TO'||v.current_status==='INCOMING_AT')&&vel>0)){bolinha='';historico[id].parado=0;}
else if(v.current_status==='STOPPED_AT'||vel<1){historico[id].parado=(ant?ant.parado:0)+1;bolinha=historico[id].parado>=2?'':'';}
else bolinha='';
}
}
var novo=limpo;
if(t!==novo)b.textContent=novo;
});
});
}
decorar();
var perto=document.getElementById('perto');
if(perto)new MutationObserver(function(){decorar();}).observe(perto,{childList:true,subtree:true});
setInterval(decorar,5000);
document.addEventListener('click',function(){setTimeout(decorar,300);},true);
var linhasTrajeto=null;
function aplicarFiltro(){
if(!linhasTrajeto)return;
document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){
var txt=(el.textContent||'').replace(/\s+/g,' ').trim();
var m=txt.match(/(\d{3,4}[A-Z]?)/);
if(!m||!/🚌|🚍/.test(txt))return;
el.style.display=linhasTrajeto.indexOf(m[1])>=0?'':'none';
});
}
function vigiarFiltro(){aplicarFiltro();var mapaEl=document.getElementById('map');if(mapaEl&&!mapaEl._filtroObs){mapaEl._filtroObs=new MutationObserver(function(){aplicarFiltro();});mapaEl._filtroObs.observe(mapaEl,{childList:true,subtree:true});}}
var desenharTrajetoOriginal=window.desenharTrajeto;
if(typeof desenharTrajetoOriginal==='function'){
window.desenharTrajeto=function(op){
var r=desenharTrajetoOriginal.apply(this,arguments);
var linhas=[];
if(op){if(op.linha)linhas.push(String(op.linha));if(op.transbordo&&op.transbordo.linha)linhas.push(String(op.transbordo.linha));}
if(!linhas.length){document.querySelectorAll('.chip-planeador.selecionado,.chip-planeador.ativo').forEach(function(c){if(c.dataset.linha)linhas.push(c.dataset.linha);});}
linhasTrajeto=linhas.length?linhas:null;
setTimeout(vigiarFiltro,50);setTimeout(aplicarFiltro,600);
return r;
};
}
var desenharOriginal=window.desenhar;
if(typeof desenharOriginal==='function'){window.desenhar=function(){var r=desenharOriginal.apply(this,arguments);setTimeout(aplicarFiltro,50);return r;};}
var limparOriginal=window.limparTrajeto;
if(typeof limparOriginal==='function'){window.limparTrajeto=function(){linhasTrajeto=null;document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){el.style.display='';});return limparOriginal.apply(this,arguments);};}
window.__transitCorrecoes={decorar:decorar,aplicarFiltro:aplicarFiltro,linhas:function(){return linhasTrajeto;}};
})();

/* Filtro Para onde vai?: só linhas do trajeto desenhado (incl. transbordo) */
(function(){
var permitidas=null;
function aplicar(){
if(!permitidas)return;
document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){
var txt=(el.textContent||'').replace(/\s+/g,' ').trim();
var m=txt.match(/(\d{3,4}[A-Z]?)/);
if(!m||!/🚌|🚍/.test(txt))return;
el.style.display=permitidas.indexOf(m[1])>=0?'':'none';
});
}
function definir(linhas){permitidas=linhas&&linhas.length?linhas:null;aplicar();setTimeout(aplicar,400);setTimeout(aplicar,1200);}
function doResultado(){
var caixa=document.getElementById('resultadoTrajeto');
if(!caixa||!caixa.querySelector('.passo-percurso'))return;
var linhas=[];
caixa.querySelectorAll('button[data-linha]').forEach(function(b){if(linhas.indexOf(b.dataset.linha)<0)linhas.push(b.dataset.linha);});
if(linhas.length)definir(linhas);
}
var caixa=document.getElementById('resultadoTrajeto');
if(caixa)new MutationObserver(function(){setTimeout(doResultado,600);}).observe(caixa,{childList:true,subtree:true});
document.addEventListener('click',function(e){
var chip=e.target.closest&&e.target.closest('.chip-planeador');
if(chip&&chip.dataset.linha){var linhas=[chip.dataset.linha];setTimeout(function(){var c=document.getElementById('resultadoTrajeto');if(c)c.querySelectorAll('button[data-linha]').forEach(function(b){if(linhas.indexOf(b.dataset.linha)<0)linhas.push(b.dataset.linha);});definir(linhas);},800);}
if(e.target.id==='limparTrajeto'||(e.target.closest&&e.target.closest('#limparTrajeto'))){permitidas=null;document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){el.style.display='';});}
},true);
var mapaEl=document.getElementById('map');
if(mapaEl)new MutationObserver(function(){aplicar();}).observe(mapaEl,{childList:true,subtree:true});
setInterval(aplicar,3000);
window.__transitFiltro={definir:definir,aplicar:aplicar,linhas:function(){return permitidas;}};
})();

/* Reforço do filtro do trajeto (CSS, não anulado por intervalos) */
(function(){
var st=document.createElement('style');
st.textContent='body.filtro-trajeto .leaflet-marker-icon.autocarro-fora{display:none!important}';
document.head.appendChild(st);
function aplicar(){
var linhas=window.__transitFiltro&&window.__transitFiltro.linhas();
var caixa=document.getElementById('resultadoTrajeto');
if(!linhas&&caixa&&caixa.querySelector('.passo-percurso')){linhas=[];caixa.querySelectorAll('button[data-linha]').forEach(function(b){if(linhas.indexOf(b.dataset.linha)<0)linhas.push(b.dataset.linha);});if(linhas.length&&window.__transitFiltro)window.__transitFiltro.definir(linhas);}
if(!linhas||!linhas.length){document.body.classList.remove('filtro-trajeto');return;}
document.body.classList.add('filtro-trajeto');
document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){
var txt=(el.textContent||'').replace(/\s+/g,' ').trim();
var m=txt.match(/(\d{3,4}[A-Z]?)/);
if(!m||!/🚌|🚍/.test(txt)){el.classList.remove('autocarro-fora');return;}
el.classList.toggle('autocarro-fora',linhas.indexOf(m[1])<0);
});
}
setInterval(aplicar,500);
document.addEventListener('click',function(e){if(e.target.id==='limparTrajeto'||(e.target.closest&&e.target.closest('#limparTrajeto'))){document.body.classList.remove('filtro-trajeto');document.querySelectorAll('.autocarro-fora').forEach(function(el){el.classList.remove('autocarro-fora');});}},true);
})();

/* Reverter estilo visual grande para o anterior compacto */
(function(){
function limpar(){
document.querySelectorAll('style').forEach(function(s){
var t=s.textContent||'';
if(t.indexOf('font-size:16px!important')>=0||t.indexOf('border-radius:14px')>=0&&t.indexOf('#perto')>=0)s.remove();
});
}
limpar();
var n=0;var iv=setInterval(function(){limpar();if(++n>20)clearInterval(iv);},500);
})();

/* Perto de si compacto: bolinha + 🚌 linha → destino · hora, 1 autocarro por linha (largura toda) */
(function(){
var st=document.createElement('style');st.id='visual-compacto';
st.textContent='body{font-size:14px!important}.card{padding:10px!important;margin:10px!important;border-radius:10px!important}h1{font-size:24px!important;margin:6px 0!important}h2{font-size:17px!important}button,input,select{font-size:14px!important}#perto button{display:inline-flex!important;width:auto!important;align-items:center;gap:4px;padding:6px 10px!important;margin:3px!important;border-radius:999px!important;font-size:14px!important;line-height:1.2!important;text-align:left!important}';
document.head.appendChild(st);
function compactar(){
var tema=document.getElementById('tema-escuro-transit');if(tema)tema.remove();
document.querySelectorAll('#perto button').forEach(function(b){
var t=b.textContent.replace(/\s+/g,' ').trim();
var m=t.match(/^(||)?\s*🚌\s*(\d{3,4}[A-Z]?)/u);
if(!m)return;
var hora=t.match(/(\d{1,2}:\d{2})\s*$/);
var dest='';var nos=Array.prototype.slice.call(b.childNodes);for(var ni=0;ni<nos.length;ni++){var tx=nos[ni].textContent||'';if(tx.indexOf('➜')>=0||tx.indexOf('→')>=0){dest=tx.split(/➜|→/)[1].trim();if(!dest&&nos[ni+1])dest=(nos[ni+1].textContent||'').trim();break;}}dest=dest.replace(/\s*·\s*\d{1,2}:\d{2}\s*$/,'').split(' · ')[0].trim();var corte=dest.search(/[a-zà-ÿ0-9\)](?=[A-ZÀ-ÖØ-Þ])/);if(corte>2)dest=dest.slice(0,corte+1);if(!dest&&b.dataset.destino)dest=b.dataset.destino;if(dest)b.dataset.destino=dest;var novo=(m[1]?m[1]+' ':'')+'🚌 '+m[2]+(dest?' → '+dest:'')+(hora?' · '+hora[1]:'');
if(t!==novo){if(!b.title)b.title=t;b.textContent=novo;}
});
}
compactar();
setInterval(compactar,800);
var perto=document.getElementById('perto');
if(perto)new MutationObserver(function(){setTimeout(compactar,50);}).observe(perto,{childList:true,subtree:true});
})();

/* Trajeto: esconder também Carris Lisboa; Perto compacto forte */
(function(){
var st=document.createElement('style');
st.textContent='#perto{display:block!important}body #perto button{width:auto!important;max-width:max-content!important;flex:0 0 auto!important}';
document.head.appendChild(st);
function aplicar(){
var linhas=window.__transitFiltro&&window.__transitFiltro.linhas();
if(!linhas||!linhas.length)return;
document.body.classList.add('filtro-trajeto');
document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){
var txt=(el.textContent||'').replace(/\s+/g,' ').trim();
if(!/🚌|🚍|🚋|🚊/.test(txt)){el.classList.remove('autocarro-fora');return;}
var m=txt.match(/(\d{1,4}[A-Z]?)/);
var linha=m?m[1]:'';
el.classList.toggle('autocarro-fora',linhas.indexOf(linha)<0);
});
}
setInterval(aplicar,300);var st2=document.createElement('style');st2.textContent='#perto{display:block!important}body #perto button{width:100%!important;max-width:none!important;box-sizing:border-box!important;display:block!important;text-align:left!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;margin:0 0 6px!important;padding:6px 10px!important;font-size:14px!important;line-height:1.35!important}';document.head.appendChild(st2);/* Trajeto: zoom/enquadrar e ocultar elétricos/outros veículos */(function(){var linhaSel='',linhasSel=[],ativo=false,zoomChave='';function enquadrar(){try{if(typeof mapa==='undefined'||typeof L==='undefined')return;var camadas=[];try{if(typeof camadaPlaneador!=='undefined'&&camadaPlaneador)camadas.push(camadaPlaneador);}catch(e){}try{if(typeof camadaTrajeto!=='undefined'&&camadaTrajeto)camadas.push(camadaTrajeto);}catch(e){}try{if(typeof plCamada!=='undefined'&&plCamada)camadas.push(plCamada);}catch(e){}if(!camadas.length)return;var b=L.latLngBounds([]);function ext(p){if(p&&p.lat>38&&p.lat<39.5&&p.lng>-10.5&&p.lng<-8.5)b.extend(p);}camadas.forEach(function(camada){camada.eachLayer(function(l){if(l.getLatLng)ext(l.getLatLng());else if(l.getLatLngs){(function rec(a){a.forEach(function(p){if(Array.isArray(p))rec(p);else ext(p);});})(l.getLatLngs());}});});if(b.isValid())mapa.fitBounds(b,{padding:[35,35]});}catch(e){}}function ocultar(){var caixa=document.getElementById('resultadoTrajeto');if(caixa&&caixa.querySelector('.passo-percurso')){var linhas=[];caixa.querySelectorAll('button[data-linha]').forEach(function(x){if(linhas.indexOf(x.dataset.linha)<0)linhas.push(x.dataset.linha);});if(linhas.length){ativo=true;linhasSel=linhas;linhaSel=linhas[0];var chave=caixa.textContent.replace(/\s+/g,' ').slice(0,300);if(chave!==zoomChave){zoomChave=chave;setTimeout(enquadrar,900);setTimeout(enquadrar,2200);}}}if(!ativo)return;try{if(typeof mapa!=='undefined'&&mapa.getZoom&&mapa.getZoom()<10)enquadrar();}catch(e){}document.querySelectorAll('.leaflet-marker-icon,.leaflet-tooltip').forEach(function(el){if(el.classList.contains('ct-veiculo')){el.style.display='';return;}var t=el.textContent||'';if(!/🚋|🚊|🚌|🚍/.test(t))return;var nums=t.match(/\d{1,4}[A-Z]?/g)||[];var manter=t.indexOf('🚋')<0&&t.indexOf('🚊')<0&&nums.some(function(n){return linhasSel.indexOf(n)>=0;});el.style.display=manter?'':'none';});}var orig=window.desenharTrajeto;if(typeof orig==='function'){window.desenharTrajeto=function(padrao,centrar,veiculos){ativo=true;linhaSel=String((padrao&&(padrao.linha||padrao.line_id))||'');linhasSel=linhaSel?[linhaSel]:[];zoomChave='';var r=orig(padrao,true,veiculos);var mp=document.getElementById('map');if(mp)setTimeout(function(){mp.scrollIntoView({behavior:'smooth',block:'center'});},350);setTimeout(ocultar,150);setTimeout(ocultar,700);setTimeout(ocultar,1600);setTimeout(enquadrar,1000);setTimeout(enquadrar,2400);return r;};}setInterval(ocultar,700);var limpar=document.getElementById('limparTrajeto');if(limpar)limpar.addEventListener('click',function(){ativo=false;linhaSel='';linhasSel=[];zoomChave='';document.querySelectorAll('.leaflet-marker-icon,.leaflet-tooltip').forEach(function(el){el.style.display='';});});})();
})();

/* Trajeto completo (a pe + autocarro + transbordos + a pe) e outros autocarros ocultos sem piscar.
   Ocultacao por CSS: com trajeto ativo TODOS os marcadores nascem ocultos e so os do trajeto /
   autocarro selecionado sao libertados. Nenhum intervalo volta a mostrar os outros, por isso
   nao ha piscar quando os veiculos sao redesenhados. */
(function(){
'use strict';
var linhasTrajeto=new Set();
var st=document.createElement('style');
st.textContent='body.trajeto-ativo .leaflet-marker-icon{display:none!important}'
+'body.trajeto-ativo .leaflet-marker-icon.trajeto-marcador,body.trajeto-ativo .leaflet-marker-icon.veiculo-permitido{display:block!important}'
+'.trajeto-marcador{background:transparent;border:0}'
+'.trajeto-rotulo{background:#fff;border:2px solid #2563eb;border-radius:999px;padding:1px 7px;font-weight:700;font-size:13px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35)}';
document.head.appendChild(st);
function permitidas(){
  var s=new Set(linhasTrajeto);
  try{ if(typeof linhaSelecionada!=='undefined'&&linhaSelecionada) s.add(String(linhaSelecionada)); }catch(e){}
  try{ var f=window.__transitFiltro&&window.__transitFiltro.linhas(); if(f) f.forEach(function(l){s.add(String(l));}); }catch(e){}
  return s;
}
function filtrar(){
  if(!document.body.classList.contains('trajeto-ativo')) return;
  var s=permitidas();
  document.querySelectorAll('.leaflet-marker-icon').forEach(function(el){
    if(el.classList.contains('trajeto-marcador')) return;
    var t=(el.textContent||'').replace(/\s+/g,' ').trim();
    var ok=false;
    if(/[\u{1F68C}\u{1F68D}\u{1F68B}\u{1F68A}]/u.test(t)){
      s.forEach(function(l){
        var esc=String(l).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        if(new RegExp('(^|[^0-9A-Za-z])'+esc+'([^0-9A-Za-z]|$)').test(t)) ok=true;
      });
    }
    if(el.classList.contains('veiculo-permitido')!==ok) el.classList.toggle('veiculo-permitido',ok);
  });
}
var agendado=false;
function agendar(){ if(agendado) return; agendado=true; requestAnimationFrame(function(){agendado=false;filtrar();}); }
new MutationObserver(agendar).observe(document.body,{childList:true,subtree:true});
setInterval(filtrar,1000);
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
function hora(iso){ try{return new Date(iso).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Lisbon'});}catch(e){return '';} }
function dist(m){ m=Math.round(m||0); return m>=1000?(m/1000).toFixed(1).replace('.',',')+' km':m+' m'; }
function mins(s){ return Math.max(1,Math.round((s||0)/60)); }
function normalizar(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(); }
var conhecidos={'nr informatica':{lat:38.85381,lon:-9.20703,nome:'NR Informática — Rua dos Moinhos 15, Loures'}};
function origem(){
  try{
    var c=(typeof centroAtual!=='undefined')?centroAtual:null;
    if(Array.isArray(c)&&c.length>=2) return {lat:+c[0],lon:+c[1]};
    if(c&&isFinite(c.lat)) return {lat:+c.lat,lon:+(c.lon!=null?c.lon:c.lng)};
  }catch(e){}
  try{ var m=mapa.getCenter(); return {lat:m.lat,lon:m.lng}; }catch(e){}
  return {lat:38.7223,lon:-9.1393};
}
async function geocodificar(q,o){
  var n=normalizar(q);
  for(var k in conhecidos){ if(n===k||n.indexOf(k)>=0) return conhecidos[k]; }
  try{
    var r=await fetch('https://photon.komoot.io/api/?limit=5&bbox=-9.6,38.3,-8.7,39.1&lat='+o.lat+'&lon='+o.lon+'&q='+encodeURIComponent(q));
    var j=await r.json();
    var f=(j.features||[])[0];
    if(f) return {lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],nome:[f.properties.name,f.properties.street,f.properties.city].filter(Boolean).join(', ')||q};
  }catch(e){}
  try{
    var r2=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pt&q='+encodeURIComponent(q));
    var j2=await r2.json();
    if(j2&&j2[0]) return {lat:+j2[0].lat,lon:+j2[0].lon,nome:j2[0].display_name};
  }catch(e){}
  return null;
}
function descodificar(pontos,precisao){
  var fator=Math.pow(10,precisao||7),i=0,lat=0,lon=0,out=[];
  while(i<pontos.length){
    var b,shift=0,result=0;
    do{ b=pontos.charCodeAt(i++)-63; result|=(b&0x1f)<<shift; shift+=5; }while(b>=0x20);
    lat+=((result&1)?~(result>>1):(result>>1));
    shift=0;result=0;
    do{ b=pontos.charCodeAt(i++)-63; result|=(b&0x1f)<<shift; shift+=5; }while(b>=0x20);
    lon+=((result&1)?~(result>>1):(result>>1));
    out.push([lat/fator,lon/fator]);
  }
  return out;
}
async function pedirTrajeto(o,d,soAutocarro){
  var u='https://api.transitous.org/api/v1/plan?fromPlace='+o.lat+','+o.lon+'&toPlace='+d.lat+','+d.lon+'&numItineraries=5'+(soAutocarro?'&transitModes=BUS':'');
  var r=await fetch(u);
  if(!r.ok) return null;
  var j=await r.json();
  var its=(j.itineraries||[]).filter(function(it){return it.legs&&it.legs.some(function(l){return l.mode&&l.mode!=='WALK';});});
  if(!its.length) return null;
  its.sort(function(a,b){return (a.duration+(a.walkDistance||0)*0.2)-(b.duration+(b.walkDistance||0)*0.2);});
  return its[0];
}
function marcador(ponto,html){
  return L.marker(ponto,{icon:L.divIcon({className:'trajeto-marcador',html:html,iconSize:null})});
}
async function planear(){
  var input=document.getElementById('destino');
  var estado=document.getElementById('estado');
  var q=input?input.value.trim():'';
  if(!q){ if(estado) estado.textContent='Escreva o destino.'; return; }
  if(estado) estado.textContent='A calcular trajeto completo para '+q+'…';
  var o=origem();
  var d=await geocodificar(q,o);
  if(!d){ if(estado) estado.textContent='Não encontrei «'+q+'». Tente com a morada ou a localidade.'; return; }
  var it=null;
  try{ it=await pedirTrajeto(o,d,true)||await pedirTrajeto(o,d,false); }catch(e){}
  if(!it){ if(estado) estado.textContent='Sem trajeto de autocarro para '+d.nome+' neste momento.'; return; }
  linhasTrajeto=new Set(it.legs.filter(function(l){return l.mode!=='WALK'&&l.routeShortName;}).map(function(l){return String(l.routeShortName);}));
  document.body.classList.add('trajeto-ativo');
  var camada;
  try{ camada=camadaTrajeto; camada.clearLayers(); }catch(e){ camada=L.layerGroup().addTo(mapa); }
  var cores=['#2563eb','#f97316','#9333ea','#dc2626','#0891b2'];
  var todos=[],passos=[],cor=0,transbordos=Math.max(0,it.legs.filter(function(l){return l.mode!=='WALK';}).length-1);
  it.legs.forEach(function(leg,idx){
    var pts=[];
    try{ if(leg.legGeometry&&leg.legGeometry.points) pts=descodificar(leg.legGeometry.points,leg.legGeometry.precision); }catch(e){}
    if(pts.length<2) pts=[[leg.from.lat,leg.from.lon],[leg.to.lat,leg.to.lon]];
    todos=todos.concat(pts);
    var nomeDe=(leg.from.name==='START')?'a sua posição':leg.from.name;
    var nomePara=(leg.to.name==='END')?d.nome:leg.to.name;
    if(leg.mode==='WALK'){
      L.polyline(pts,{color:'#ffffff',weight:8,opacity:.9,dashArray:'2 9',lineCap:'round'}).addTo(camada);
      L.polyline(pts,{color:'#16a34a',weight:5,opacity:1,dashArray:'2 9',lineCap:'round'}).addTo(camada);
      if((leg.distance||0)>=20){
        var rotulo=idx===0?'Andar a pé até à paragem':(idx===it.legs.length-1?'Andar a pé até ao destino':'Transbordo a pé');
        passos.push('🚶 <b>'+rotulo+':</b> '+dist(leg.distance)+' ('+mins(leg.duration)+' min) de '+esc(nomeDe)+' até '+esc(nomePara));
      }
    }else{
      var c=cores[cor++%cores.length];
      L.polyline(pts,{color:'#ffffff',weight:10,opacity:.95}).addTo(camada);
      L.polyline(pts,{color:c,weight:6,opacity:1}).addTo(camada);
      var linha=leg.routeShortName||leg.routeLongName||'';
      marcador([leg.from.lat,leg.from.lon],'<span class="trajeto-rotulo">🚌 '+esc(linha)+' · '+hora(leg.startTime)+'</span>').addTo(camada);
      marcador([leg.to.lat,leg.to.lon],'<span class="trajeto-rotulo">🚏 '+esc(nomePara)+'</span>').addTo(camada);
      var nParagens=(leg.intermediateStops?leg.intermediateStops.length+1:0);
      passos.push('🚌 <b>'+esc(linha)+'</b>'+(leg.headsign?' sentido '+esc(leg.headsign):'')+': apanhar em <b>'+esc(nomeDe)+'</b> às '+hora(leg.startTime)+', sair em <b>'+esc(nomePara)+'</b> às '+hora(leg.endTime)+(nParagens?' ('+nParagens+' paragens)':''));
    }
  });
  marcador([o.lat,o.lon],'<span class="trajeto-rotulo">📍 Início</span>').addTo(camada);
  marcador([d.lat,d.lon],'<span class="trajeto-rotulo">🏁 '+esc(d.nome)+'</span>').addTo(camada);
  try{ if(todos.length) mapa.fitBounds(L.latLngBounds(todos),{padding:[35,35]}); }catch(e){}
  if(estado){
    estado.innerHTML='<b>🧭 Trajeto completo até '+esc(d.nome)+'</b> — chegada '+hora(it.endTime)+' ('+mins(it.duration)+' min'+(transbordos?', '+transbordos+' transbordo'+(transbordos>1?'s':''):', sem transbordos')+')<br>'
      +passos.join('<br>')
      +'<br><button type="button" id="limpar-trajeto-completo">✕ Limpar trajeto</button>';
    var btn=document.getElementById('limpar-trajeto-completo');
    if(btn) btn.addEventListener('click',function(){
      linhasTrajeto=new Set();
      document.body.classList.remove('trajeto-ativo');
      try{ camada.clearLayers(); }catch(e){}
      estado.textContent='Trajeto limpo.';
    });
  }
  filtrar();
}
document.addEventListener('click',function(e){
  if(e.target&&e.target.closest&&e.target.closest('#trajeto')){
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); planear();
  }
},true);
document.addEventListener('keydown',function(e){
  if(e.key==='Enter'&&e.target&&e.target.id==='destino'){
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); planear();
  }
},true);
window.planearTrajetoCompleto=planear;
})();
/* Ajustes: resultado visivel em #resultadoTrajeto, origem real, so autocarro selecionado. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='body:has(.so-este) .leaflet-marker-icon,body:has(.so-carris) .leaflet-marker-icon{display:none!important}'
+'body:has(.so-este) .leaflet-marker-icon:has(.so-este),body:has(.so-carris) .leaflet-marker-icon:has(.so-carris),body:has(.so-este) .leaflet-marker-icon.trajeto-marcador{display:block!important}';
document.head.appendChild(st);
function sincronizarOrigem(){
  try{
    var p=(typeof posicaoAtual!=='undefined'&&posicaoAtual)?posicaoAtual:((typeof CENTRO!=='undefined')?CENTRO:null);
    if(Array.isArray(p)) window.centroAtual=[+p[0],+p[1]];
    else if(p&&isFinite(p.lat)) window.centroAtual=[+p.lat,+(p.lng!=null?p.lng:p.lon)];
  }catch(e){}
}
sincronizarOrigem(); setInterval(sincronizarOrigem,2000);
var estado=document.getElementById('estado');
var caixa=document.getElementById('resultadoTrajeto');
if(estado&&caixa){
  new MutationObserver(function(){
    if(/Trajeto completo|A calcular trajeto|Não encontrei|Sem trajeto|Trajeto limpo/.test(estado.textContent||'')){
      caixa.innerHTML=estado.innerHTML;
      caixa.style.display='block';
    }
  }).observe(estado,{childList:true,characterData:true,subtree:true});
  caixa.addEventListener('click',function(e){
    if(e.target&&e.target.id==='limpar-trajeto-completo'){
      var original=estado.querySelector('#limpar-trajeto-completo');
      if(original) original.click();
      caixa.style.display='none'; caixa.innerHTML='';
    }
  });
}
})();
/* Rotulos do trajeto com largura do texto; morada exata da NR Informatica. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='.leaflet-marker-icon.trajeto-marcador{width:auto!important;height:auto!important;background:transparent!important;border:0!important}'
+'.trajeto-rotulo{display:inline-block;transform:translate(-50%,-50%)}';
document.head.appendChild(st);
setInterval(function(){
  document.querySelectorAll('.trajeto-rotulo,#resultadoTrajeto').forEach(function(el){
    if(el.textContent&&el.textContent.indexOf('Rua dos Moinhos 15')>=0){
      el.innerHTML=el.innerHTML.replace('Rua dos Moinhos 15, Loures','Rua Portela das Maunças 15, 2670-557 Loures');
    }
  });
},1000);
})();
/* Rotulo do trajeto: largura do texto, sem barra larga. */
(function(){var st=document.createElement('style');st.textContent='.leaflet-marker-icon.trajeto-marcador{width:0!important;height:0!important;overflow:visible!important;background:transparent!important;border:0!important}.trajeto-rotulo{position:absolute;left:0;top:0;width:max-content;max-width:230px;overflow:hidden;text-overflow:ellipsis;transform:translate(-50%,-50%)}';document.head.appendChild(st);})();
/* Rotulo inline: largura do texto. */
(function(){function ajustar(){document.querySelectorAll('.trajeto-rotulo').forEach(function(el){el.style.setProperty('position','absolute','important');el.style.setProperty('left','0','important');el.style.setProperty('top','0','important');el.style.setProperty('width','max-content','important');el.style.setProperty('max-width','230px','important');el.style.setProperty('transform','translate(-50%,-50%)','important');});document.querySelectorAll('.leaflet-marker-icon.trajeto-marcador').forEach(function(el){el.style.setProperty('width','0','important');el.style.setProperty('height','0','important');el.style.setProperty('overflow','visible','important');});}setInterval(ajustar,400);})();
/* Mapa limpo: sem rotulos largos (passos estao no resumo). */
(function(){var st=document.createElement('style');st.textContent='.trajeto-rotulo{display:none!important}';document.head.appendChild(st);})();
/* Autocarro selecionado: icone 🚌 sempre visivel no mapa; outros ocultos. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='body:has(.so-este) .leaflet-marker-icon{display:none!important}'
+'body:has(.so-este) .leaflet-marker-icon.so-este,body.trajeto-ativo .leaflet-marker-icon.so-este{display:block!important;visibility:visible!important;opacity:1!important;z-index:2000!important}'
+'.leaflet-marker-icon.so-este button,.leaflet-marker-icon.so-este .bus{font-size:22px!important;background:#fff!important;border:3px solid #f97316!important;border-radius:999px!important;padding:2px 8px!important;box-shadow:0 2px 8px rgba(0,0,0,.45)!important}';
document.head.appendChild(st);
setInterval(function(){
  document.querySelectorAll('.leaflet-marker-icon.so-este').forEach(function(el){
    el.style.setProperty('display','block','important');
    el.style.setProperty('visibility','visible','important');
    el.style.setProperty('opacity','1','important');
  });
},400);
})();
/* Perto de si + pesquisa de linha: icone 🚌 visivel; resultados linha estilo Perto; botao 🔍. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='.leaflet-marker-icon.so-este{display:block!important;visibility:visible!important;opacity:1!important;z-index:2000!important}'
+'.linha-resultado{display:flex!important;align-items:center;gap:6px;width:100%;text-align:left;white-space:nowrap;overflow:hidden}'
+'.linha-resultado .destino{flex:1;overflow:hidden;text-overflow:ellipsis}'
+'.linha-resultado .hora{font-weight:800}';
document.head.appendChild(st);
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
function veiculoDaLinha(linha){
  var lista=[];
  try{ lista=(typeof veiculos!=='undefined'&&Array.isArray(veiculos))?veiculos:[]; }catch(e){}
  var c=[38.7223,-9.1393]; try{ if(typeof CENTRO!=='undefined') c=CENTRO; }catch(e){}
  var melhor=null,md=1e18;
  lista.forEach(function(v){
    var l=String(v.linha||v.line_id||v.route_id||v.linha_id||'');
    if(l!==String(linha)) return;
    var lat=+(v.lat!=null?v.lat:v.latitude),lon=+(v.lon!=null?v.lon:(v.lng!=null?v.lng:v.longitude));
    if(!isFinite(lat)||!isFinite(lon)) return;
    var d=Math.pow(lat-c[0],2)+Math.pow(lon-c[1],2);
    if(d<md){md=d;melhor={lat:lat,lon:lon,id:v.id||v.vehicle_id||v.matricula||''};}
  });
  return melhor;
}
function mostrarIcone(linha){
  linha=String(linha||'').trim(); if(!linha) return;
  var v=veiculoDaLinha(linha);
  if(v){
    try{ if(typeof mostrarSoEsteAutocarro==='function'){ mostrarSoEsteAutocarro(linha,v.lat,v.lon,v.id); } }catch(e){}
    try{ mapa.setView([v.lat,v.lon],Math.max(mapa.getZoom(),15)); }catch(e){}
  }
  setTimeout(function(){
    var existe=document.querySelector('.leaflet-marker-icon.so-este');
    if(!existe&&v&&typeof L!=='undefined'){
      try{
        if(window.__iconeSelecionado) mapa.removeLayer(window.__iconeSelecionado);
        window.__iconeSelecionado=L.marker([v.lat,v.lon],{icon:L.divIcon({className:'so-este',html:'<button type="button">🚌 '+esc(linha)+'</button>',iconSize:null}),zIndexOffset:2000}).addTo(mapa);
        mapa.setView([v.lat,v.lon],Math.max(mapa.getZoom(),15));
      }catch(e){}
    }
    document.querySelectorAll('.leaflet-marker-icon.so-este').forEach(function(el){
      el.style.setProperty('display','block','important');
      el.style.setProperty('visibility','visible','important');
      el.style.setProperty('opacity','1','important');
    });
  },350);
}
function botaoPesquisa(){
  var input=document.getElementById('linha'); if(!input) return;
  var caixa=input.parentElement;
  var botoes=caixa?caixa.querySelectorAll('button'):[];
  botoes.forEach(function(b){
    if(b.id==='trajeto'||b.closest('#destino')) return;
    b.textContent='🔍'; b.title='ver horários'; b.setAttribute('aria-label','ver horários');
  });
}
botaoPesquisa(); setInterval(botaoPesquisa,2000);
var aTransformar=false;
function transformarResultados(){
  var painel=document.getElementById('proximos-linha');
  if(!painel||aTransformar) return;
  if(painel.querySelector('.linha-resultado')) return;
  var texto=painel.textContent||'';
  var horas=texto.match(/\b\d{1,2}:\d{2}\b/g);
  if(!horas||!horas.length) return;
  var input=document.getElementById('linha');
  var linha=input?input.value.trim():'';
  if(!linha){ var m=texto.match(/linha\s+([0-9A-Za-z]+)/i); linha=m?m[1]:''; }
  var destino='';
  var seta=texto.split('→');
  if(seta.length>1) destino=seta[1].replace(/\b\d{1,2}:\d{2}\b/g,'').replace(/próximos?|horários?/gi,'').trim();
  if(!destino){
    var linhasTexto=texto.split('\n').map(function(s){return s.trim();}).filter(Boolean);
    destino=linhasTexto.find(function(s){return !/linha|horário|próximo/i.test(s)&&!/^\d{1,2}:\d{2}$/.test(s);})||'destino';
  }
  destino=destino.replace(/\s+/g,' ').slice(0,60);
  var agora=new Date(); var agoraMin=agora.getHours()*60+agora.getMinutes();
  var unicas=[]; horas.forEach(function(h){ if(unicas.indexOf(h)<0) unicas.push(h); });
  aTransformar=true;
  painel.innerHTML='<div style="font-weight:800;margin:4px 0">🚌 Linha '+esc(linha)+' — horários</div>'
    +unicas.slice(0,8).map(function(h){
      var p=h.split(':'); var diff=((+p[0])*60+(+p[1])-agoraMin+1440)%1440;
      var bola=diff<=5?'':(diff<=15?'':'');
      return '<button type="button" class="perto-curto linha-resultado" data-linha="'+esc(linha)+'">'
        +'<span>'+bola+'</span><span>🚌 <b>'+esc(linha)+'</b></span>'
        +'<span class="destino">'+esc(destino)+'</span><span class="hora">'+esc(h)+'</span></button>';
    }).join('');
  painel.querySelectorAll('.linha-resultado').forEach(function(b){
    b.addEventListener('click',function(){ mostrarIcone(b.getAttribute('data-linha')); });
  });
  aTransformar=false;
}
var painel=document.getElementById('proximos-linha');
if(painel) new MutationObserver(function(){ setTimeout(transformarResultados,50); }).observe(painel,{childList:true,subtree:true,characterData:true});
document.addEventListener('click',function(e){
  var perto=e.target&&e.target.closest?e.target.closest('.perto-curto:not(.linha-resultado)'):null;
  if(perto){
    var m=(perto.textContent||'').match(/🚌\s*([0-9A-Za-z]+)/);
    setTimeout(function(){
      if(!document.querySelector('.leaflet-marker-icon.so-este')&&m) mostrarIcone(m[1]);
      document.querySelectorAll('.leaflet-marker-icon.so-este').forEach(function(el){el.style.setProperty('display','block','important');});
    },450);
  }
  var input=document.getElementById('linha');
  if(input&&e.target&&e.target.closest&&e.target.closest('button')&&e.target.textContent.indexOf('🔍')>=0){
    setTimeout(function(){ transformarResultados(); mostrarIcone(input.value.trim()); },900);
  }
},true);
window.mostrarIconeAutocarro=mostrarIcone;
})();
/* Paragens 🚏 nos locais devidos, visiveis em zoom proximo (>=15). */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='.leaflet-marker-icon.paragem-mapa{background:transparent!important;border:0!important;font-size:18px;text-align:center}'
+'body.trajeto-ativo .leaflet-marker-icon.paragem-mapa{display:block!important}'
+'body:has(.so-este) .leaflet-marker-icon.paragem-mapa{display:block!important}';
document.head.appendChild(st);
var camada=null,paragens=null,aCarregar=false;
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
async function carregar(){
  if(paragens||aCarregar) return paragens;
  aCarregar=true;
  try{
    var base=(typeof API!=='undefined')?API:'https://api.carrismetropolitana.pt/v2';
    var r=await fetch(base+'/stops'); var j=await r.json();
    paragens=Array.isArray(j)?j:(j.stops||[]);
  }catch(e){ paragens=[]; }
  aCarregar=false; return paragens;
}
async function desenhar(){
  try{
    if(typeof mapa==='undefined'||typeof L==='undefined') return;
    if(!camada) camada=L.layerGroup().addTo(mapa);
    camada.clearLayers();
    if(mapa.getZoom()<15) return;
    var lista=await carregar(); if(!lista) return;
    var b=mapa.getBounds(); var n=0;
    for(var i=0;i<lista.length&&n<250;i++){
      var p=lista[i]; var lat=+(p.lat!=null?p.lat:p.latitude),lon=+(p.lon!=null?p.lon:(p.lng!=null?p.lng:p.longitude));
      if(!isFinite(lat)||!isFinite(lon)||!b.contains([lat,lon])) continue;
      var nome=p.name||p.long_name||p.stop_name||p.id||'Paragem';
      L.marker([lat,lon],{icon:L.divIcon({className:'paragem-mapa',html:'🚏',iconSize:[22,22],iconAnchor:[11,11]}),title:nome,zIndexOffset:-500})
        .bindPopup('🚏 <b>'+esc(nome)+'</b>'+(p.id?'<br>'+esc(p.id):''))
        .addTo(camada);
      n++;
    }
  }catch(e){}
}
function ligar(){
  try{ if(typeof mapa!=='undefined'){ mapa.on('moveend zoomend',desenhar); desenhar(); return true; } }catch(e){}
  return false;
}
if(!ligar()){ var t=setInterval(function(){ if(ligar()) clearInterval(t); },1000); }
window.desenharParagensMapa=desenhar;
})();
/* Para onde vai: botao 🚌 Ir + linha visual explicativa com tempos. */
(function(){
'use strict';
function rotuloBotao(){ var b=document.getElementById('trajeto'); if(b&&b.textContent.trim()!=='🚌 Ir') b.textContent='🚌 Ir'; }
rotuloBotao(); setInterval(rotuloBotao,1500);
function linhaVisual(){
  var caixa=document.getElementById('resultadoTrajeto');
  if(!caixa||caixa.querySelector('.trajeto-visual')) return;
  var texto=caixa.textContent||'';
  if(texto.indexOf('Trajeto completo')<0) return;
  var partes=[];
  var re=/(Andar a pé até à paragem|Transbordo a pé|Andar a pé até ao destino):[^()]*\((\d+) min\)|🚌\s*([0-9A-Za-z]+)[^:]*: apanhar em[^à]*às\s*(\d{1,2}:\d{2})[^à]*às\s*(\d{1,2}:\d{2})/g;
  var m,primeiroBus=true;
  while((m=re.exec(texto))!==null){
    if(m[1]){
      if(m[1].indexOf('até à paragem')>=0) partes.push('🚶 '+m[2]+' min → 🚏');
      else if(m[1].indexOf('Transbordo')>=0) partes.push('🔄 transbordo 🚶 '+m[2]+' min → 🚏');
      else partes.push('🚏 🚶 '+m[2]+' min → 🏁 destino');
    }else if(m[3]){
      if(!primeiroBus&&partes.length&&partes[partes.length-1].indexOf('transbordo')<0) partes.push('🔄 transbordo');
      partes.push('🚌'+m[3]+' '+m[4]+'→'+m[5]);
      primeiroBus=false;
    }
  }
  if(!partes.length) return;
  var div=document.createElement('div');
  div.className='trajeto-visual';
  div.style.cssText='margin-top:8px;padding:8px;background:#eff6ff;border:1.5px solid #2563eb;border-radius:10px;font-weight:700;line-height:1.5';
  div.textContent=partes.join(' → ');
  caixa.appendChild(div);
}
setInterval(linhaVisual,700);
})();
/* Linha explicativa transparente/bonita, texto curto. */
(function(){var st=document.createElement('style');st.textContent='.trajeto-visual{background:transparent!important;border:0!important;border-top:1px dashed rgba(37,99,235,.45)!important;border-radius:0!important;padding:7px 2px 2px!important;margin-top:7px!important;font-size:15px;letter-spacing:.2px;color:inherit}';document.head.appendChild(st);})();
/* Botao visivel 📍 Permitir localizacao (GPS); ajuda se bloqueado. */
(function(){
'use strict';
function ajuda(){
  var caixa=document.getElementById('localizacao')||document.getElementById('resultadoTrajeto')||document.getElementById('estado');
  var html='<b>📍 Localização bloqueada.</b> Como ativar:<br>'
    +'1) Toque no cadeado/ícone junto ao endereço do site;<br>'
    +'2) Em <b>Localização</b>, escolha <b>Permitir</b>;<br>'
    +'3) Recarregue a página e toque outra vez em <b>📍 Permitir localização</b>.<br>'
    +'No telemóvel, confirme também que o GPS/localização do aparelho está ligado e que o navegador tem permissão nas Definições.';
  if(caixa){ caixa.innerHTML=html; caixa.style.display='block'; }
}
function pedir(){
  if(!navigator.geolocation){ ajuda(); return; }
  navigator.geolocation.getCurrentPosition(function(pos){
    var lat=pos.coords.latitude,lon=pos.coords.longitude;
    window.centroAtual=[lat,lon];
    try{ CENTRO=[lat,lon]; }catch(e){}
    try{ mapa.setView([lat,lon],16); }catch(e){}
    try{ if(typeof atualizar==='function') atualizar(); }catch(e){}
    try{ if(typeof mostrarPerto==='function') mostrarPerto(); }catch(e){}
    var caixa=document.getElementById('localizacao');
    if(caixa){ caixa.textContent='📍 Localização ativa.'; caixa.style.display='block'; }
  },function(){ ajuda(); },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
function garantirBotao(){
  var b=document.getElementById('localizar');
  if(!b){
    b=document.createElement('button'); b.id='localizar'; b.type='button';
    var destino=document.getElementById('destino');
    if(destino&&destino.parentElement) destino.parentElement.insertBefore(b,destino);
    else document.body.insertBefore(b,document.body.firstChild);
  }
  b.textContent='📍 Permitir localização';
  b.style.cssText='display:block;width:100%;margin:8px 0;padding:12px;font-size:17px;font-weight:800;border-radius:12px;cursor:pointer';
  if(!b.__gpsLigado){ b.__gpsLigado=true; b.addEventListener('click',function(e){ e.preventDefault(); pedir(); }); }
}
garantirBotao(); setInterval(garantirBotao,2000);
})();
/* Mensagem: 📍 Ativa a localizacao (sem telemovel/computador). */
(function(){setInterval(function(){var c=document.getElementById('localizacao');if(c&&/Localização bloqueada|telemóvel/i.test(c.textContent||'')){c.innerHTML='<b>📍 Ativa a localização</b><br>1) Toque no cadeado/ícone junto ao endereço do site;<br>2) Em <b>Localização</b>, escolha <b>Permitir</b>;<br>3) Recarregue a página e toque outra vez em <b>📍 Permitir localização</b>.';c.style.display='block';}},600);})();
/* Mapa: so autocarros proximos (<1km, mesma contagem Perto de si), restantes ocultos sem piscar.
   Marcadores de veiculo nascem ocultos por CSS; so os permitidos sao libertados. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='.leaflet-marker-icon.leaflet-interactive:not(.paragem-mapa):not(.trajeto-marcador):not(.so-este){display:none!important}'
+'.leaflet-marker-icon.perto-permitido,.leaflet-marker-icon.veiculo-permitido,.leaflet-marker-icon.so-este{display:block!important}';
document.head.appendChild(st);
function linhaDoMarcador(el){ var m=(el.textContent||'').match(/🚌\s*([0-9A-Za-z]+)/); return m?m[1]:null; }
function filtrarPerto(){
  var quotas={};
  document.querySelectorAll('.perto-curto:not(.linha-resultado)').forEach(function(r){
    var m=(r.textContent||'').match(/🚌\s*([0-9A-Za-z]+)/); if(m) quotas[m[1]]=(quotas[m[1]]||0)+1;
  });
  var mapaEl=document.getElementById('map');
  var rect=mapaEl?mapaEl.getBoundingClientRect():{left:0,top:0,width:0,height:0};
  var cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
  var marcadores=[];
  document.querySelectorAll('.leaflet-marker-icon.leaflet-interactive').forEach(function(el){
    if(el.classList.contains('paragem-mapa')||el.classList.contains('trajeto-marcador')||el.classList.contains('so-este')) return;
    var linha=linhaDoMarcador(el); if(!linha) return;
    var r=el.getBoundingClientRect();
    marcadores.push({el:el,linha:linha,d:Math.pow(r.left+r.width/2-cx,2)+Math.pow(r.top+r.height/2-cy,2)});
  });
  marcadores.sort(function(a,b){return a.d-b.d;});
  marcadores.forEach(function(x){
    var ok=false;
    if(quotas[x.linha]>0){ quotas[x.linha]--; ok=true; }
    if(x.el.classList.contains('perto-permitido')!==ok) x.el.classList.toggle('perto-permitido',ok);
  });
}
setInterval(filtrarPerto,500);
new MutationObserver(function(){ requestAnimationFrame(filtrarPerto); }).observe(document.body,{childList:true,subtree:true});
/* Resultados da linha estilo Perto de si (painel criado depois do carregamento). */
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
setInterval(function(){
  var painel=document.getElementById('proximos-linha');
  if(!painel||painel.querySelector('.linha-resultado')) return;
  var texto=painel.textContent||'';
  var horas=texto.match(/\b\d{1,2}:\d{2}\b/g); if(!horas||!horas.length) return;
  var input=document.getElementById('linha'); var linha=input?input.value.trim():'';
  var destino=''; var seta=texto.split('→');
  if(seta.length>1) destino=seta[1].replace(/\b\d{1,2}:\d{2}\b/g,'').trim();
  if(!destino){ var ls=texto.split('\n').map(function(s){return s.trim();}).filter(Boolean); destino=ls.find(function(s){return !/linha|horário|próximo/i.test(s)&&!/^\d{1,2}:\d{2}$/.test(s);})||'destino'; }
  destino=destino.replace(/\s+/g,' ').slice(0,60);
  var agora=new Date(); var agoraMin=agora.getHours()*60+agora.getMinutes();
  var unicas=[]; horas.forEach(function(h){ if(unicas.indexOf(h)<0) unicas.push(h); });
  painel.innerHTML='<div style="font-weight:800;margin:4px 0">🚌 Linha '+esc(linha)+' — horários</div>'
    +unicas.slice(0,8).map(function(h){ var p=h.split(':'); var diff=((+p[0])*60+(+p[1])-agoraMin+1440)%1440; var bola=diff<=5?'':(diff<=15?'':'');
      return '<button type="button" class="perto-curto linha-resultado" data-linha="'+esc(linha)+'" style="display:flex;align-items:center;gap:6px;width:100%;text-align:left;white-space:nowrap;overflow:hidden"><span>'+bola+'</span><span>🚌 <b>'+esc(linha)+'</b></span><span style="flex:1;overflow:hidden;text-overflow:ellipsis">'+esc(destino)+'</span><span style="font-weight:800">'+esc(h)+'</span></button>'; }).join('');
  painel.querySelectorAll('.linha-resultado').forEach(function(b){ b.addEventListener('click',function(){ if(window.mostrarIconeAutocarro) window.mostrarIconeAutocarro(b.getAttribute('data-linha')); }); });
},700);
})();
/* Autocarro selecionado: fundo preto (nao branco). */
(function(){var st=document.createElement('style');st.textContent='.leaflet-marker-icon.so-este button,.leaflet-marker-icon.so-este .bus{background:#000!important;color:#fff!important;border:3px solid #000!important;border-radius:999px!important;padding:2px 8px!important;box-shadow:0 2px 8px rgba(0,0,0,.55)!important}';document.head.appendChild(st);})();
/* Cores Perto de si estaveis: so mudam apos confirmacoes; cinzento = sem confirmacao. */
(function(){
'use strict';
var estado={};
function chave(r){
  var t=(r.textContent||'').replace(/[]/g,'').replace(/\b\d{1,2}:\d{2}\b/g,'').replace(/\d+\s*min/g,'').replace(/\s+/g,' ').trim();
  return t.slice(0,80);
}
function estabilizar(){
  document.querySelectorAll('.perto-curto').forEach(function(r){
    var m=(r.textContent||'').match(/[]/); if(!m) return;
    var candidato=m[0]; var k=chave(r); var agora=Date.now();
    var e=estado[k]||(estado[k]={estavel:'',candidato:null,contagem:0,desde:agora});
    if(candidato===e.estavel){ e.candidato=null; e.contagem=0; }
    else{
      if(e.candidato!==candidato){ e.candidato=candidato; e.contagem=1; e.desde=agora; }
      else e.contagem++;
      if(e.contagem>=3&&(agora-e.desde)>=20000){ e.estavel=candidato; e.candidato=null; e.contagem=0; }
    }
    if(candidato!==e.estavel){
      var walker=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);
      var node;
      while((node=walker.nextNode())){
        if(/[]/.test(node.nodeValue)){ node.nodeValue=node.nodeValue.replace(/[]/,e.estavel); break; }
      }
    }
  });
}
setInterval(estabilizar,1000);
/* Texto: 🚏 Chega a tua paragem — [nome] — as HH:MM */
setInterval(function(){
  var caixa=document.getElementById('resultadoTrajeto');
  if(!caixa||caixa.querySelector('.chega-paragem')) return;
  var texto=caixa.textContent||'';
  var m=texto.match(/apanhar em\s+(.+?)\s+às\s+(\d{1,2}:\d{2})/);
  if(!m) return;
  var div=document.createElement('div');
  div.className='chega-paragem';
  div.style.cssText='margin-top:6px;font-weight:700';
  div.textContent='🚏 Chega à tua paragem — '+m[1].trim()+' — às '+m[2];
  var visual=caixa.querySelector('.trajeto-visual');
  if(visual) caixa.insertBefore(div,visual); else caixa.appendChild(div);
},700);
})();
/* Clicar autocarro: manter zoom nele, sem voltar ao mapa todo. Linha: tempos proximas paragens. */
(function(){
'use strict';
window.__manterZoomAte=0;
function envolverFit(){
  try{
    if(typeof mapa==='undefined'||mapa.__fitEnvolvido) return;
    var original=mapa.fitBounds.bind(mapa);
    mapa.fitBounds=function(){ if(Date.now()<window.__manterZoomAte) return mapa; return original.apply(null,arguments); };
    mapa.__fitEnvolvido=true;
  }catch(e){}
}
envolverFit(); setInterval(envolverFit,1000);
document.addEventListener('click',function(e){
  var alvo=e.target&&e.target.closest?e.target.closest('.perto-curto,.linha-resultado,.leaflet-marker-icon'):null;
  if(!alvo||alvo.classList.contains('paragem-mapa')) return;
  window.__manterZoomAte=Date.now()+90000;
  setTimeout(function(){
    try{
      var el=document.querySelector('.leaflet-marker-icon.so-este');
      if(el&&typeof mapa!=='undefined'){
        var r=el.getBoundingClientRect(); var mapaEl=document.getElementById('map'); var mr=mapaEl.getBoundingClientRect();
        var ponto=L.point(r.left+r.width/2-mr.left,r.top+r.height/2-mr.top);
        mapa.setView(mapa.containerPointToLatLng(ponto),Math.max(mapa.getZoom(),15));
      }
    }catch(err){}
  },700);
},true);
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
var aPedir={};
async function proximasParagens(){
  var painel=document.getElementById('proximos-linha');
  if(!painel||painel.querySelector('.proximas-paragens')) return;
  var input=document.getElementById('linha'); var linha=input?input.value.trim():'';
  if(!linha||aPedir[linha]) return;
  var horas=(painel.textContent||'').match(/\b\d{1,2}:\d{2}\b/g); if(!horas) return;
  aPedir[linha]=true;
  try{
    var base=(typeof API!=='undefined')?API:'https://api.carrismetropolitana.pt/v2';
    var padrao=null;
    var candidatos=[linha+'_0_1',linha+'_1_1',linha+'_0_2',linha+'_1_2'];
    for(var i=0;i<candidatos.length&&!padrao;i++){
      try{ var r=await fetch(base+'/patterns/'+candidatos[i]); var j=await r.json(); var p=Array.isArray(j)?j[0]:j; if(p&&p.path&&p.path.length) padrao=p; }catch(e){}
    }
    if(!padrao) return;
    var agora=new Date(); var hoje=''+agora.getFullYear()+('0'+(agora.getMonth()+1)).slice(-2)+('0'+agora.getDate()).slice(-2);
    var alvoMin=(+horas[0].split(':')[0])*60+(+horas[0].split(':')[1]);
    var viagem=null,melhor=1e9;
    (padrao.trips||[]).forEach(function(t){
      if(t.valid_on&&t.valid_on.length&&t.valid_on.indexOf(hoje)<0) return;
      var esc0=(t.schedule||[])[0]; if(!esc0) return;
      var p=String(esc0.arrival_time||esc0.departure_time||'').split(':'); var min=(+p[0])*60+(+p[1]||0);
      var d=Math.abs(min-alvoMin); if(d<melhor){melhor=d;viagem=t;}
    });
    var itens=[];
    if(viagem){
      var nomes={};
      try{ if(typeof cacheParagens!=='undefined') Object.keys(cacheParagens).forEach(function(k){ nomes[k]=cacheParagens[k].name||cacheParagens[k].long_name; }); }catch(e){}
      (viagem.schedule||[]).slice(0,6).forEach(function(s){
        var hora=String(s.arrival_time||s.departure_time||'').slice(0,5);
        itens.push('🚏 '+esc(nomes[s.stop_id]||s.stop_id)+' '+esc(hora));
      });
    }
    if(!itens.length) return;
    var div=document.createElement('div'); div.className='proximas-paragens';
    div.style.cssText='margin-top:7px;line-height:1.6';
    div.innerHTML='<b>Próximas paragens (tempos previstos):</b><br>'+itens.join('<br>');
    painel.appendChild(div);
  }catch(e){}finally{ delete aPedir[linha]; }
}
setInterval(proximasParagens,900);
})();
/* Metro: estado real das linhas (app.metrolisboa.pt); sem fonte, retirar seccao. */
(function(){
'use strict';
async function atualizarMetro(){
  var seccao=document.querySelector('.metro-seccao')||document.getElementById('metro');
  try{
    var r=await fetch('https://app.metrolisboa.pt/status/getLinhas.php');
    var j=await r.json(); var dados=j.resposta||j;
    var linhas=[['amarela','','Amarela'],['azul','🔵','Azul'],['verde','','Verde'],['vermelha','','Vermelha']];
    var html=linhas.map(function(l){
      var estado=String(dados[l[0]]||'').trim();
      var ok=/^ok$/i.test(estado);
      return '<div class="metro-linha">'+l[1]+' <b>'+l[2]+'</b> — '+(ok?'✅ circulação normal':('⚠️ '+estado))+'</div>';
    }).join('');
    if(seccao){ seccao.style.display=''; seccao.innerHTML='<h2>🚇 Metro — estado das linhas</h2>'+html; }
  }catch(e){ if(seccao) seccao.style.display='none'; }
}
atualizarMetro(); setInterval(atualizarMetro,120000);
})();
/* Linha resultados 1 linha texto completo; Metro via fonte real com reserva. */
(function(){
'use strict';
var BUS='\u{1F68C}';
setInterval(function(){
  document.querySelectorAll('.linha-resultado').forEach(function(b){
    if(b.__corrigido) return;
    var linha=b.getAttribute('data-linha')||'';
    var painel=document.getElementById('proximos-linha');
    var horas=painel?((painel.textContent||'').match(/\b\d{1,2}:\d{2}\b/g)||[]):[];
    var idx=Array.prototype.indexOf.call(painel?painel.querySelectorAll('.linha-resultado'):[],b);
    var hora=horas[idx]||'';
    var destino='';
    if(painel){ var ls=(painel.textContent||'').split('\n'); }
    b.__corrigido=true;
    b.style.cssText='display:block;width:100%;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    b.textContent='\u26AA '+BUS+' '+linha+' — destino — '+hora;
  });
},600);
async function metroReal(){
  var seccao=document.querySelector('.metro-seccao')||document.getElementById('metro');
  if(!seccao) return;
  var urls=['https://app.metrolisboa.pt/status/getLinhas.php','https://api.allorigins.win/raw?url='+encodeURIComponent('https://app.metrolisboa.pt/status/getLinhas.php')];
  for(var i=0;i<urls.length;i++){
    try{
      var r=await fetch(urls[i]); var j=await r.json(); var d=j.resposta||j;
      if(!d.amarela) continue;
      var linhas=[['amarela','\u{1F7E1}','Amarela'],['azul','\u{1F535}','Azul'],['verde','\u{1F7E2}','Verde'],['vermelha','\u{1F534}','Vermelha']];
      seccao.style.display='';
      seccao.innerHTML='<h2>\u{1F687} Metro — estado das linhas</h2>'+linhas.map(function(l){var e=String(d[l[0]]||'').trim();return '<div>'+l[1]+' <b>'+l[2]+'</b> — '+(/^ok$/i.test(e)?'\u2705 circulação normal':'\u26A0\uFE0F '+e)+'</div>';}).join('');
      return;
    }catch(e){}
  }
  seccao.style.display='none';
}
metroReal(); setInterval(metroReal,120000);
})();
/* 100% telemovel; sem opcao computador; permissoes localizacao telemovel. */
(function(){
'use strict';
function aplicar(){
  if(!document.getElementById('compativel-telemovel')){
    var aviso=document.createElement('div'); aviso.id='compativel-telemovel';
    aviso.textContent='\u{1F4F1} 100% compatível com telemóvel';
    aviso.style.cssText='text-align:center;font-weight:800;padding:8px;margin:6px 0';
    var titulo=document.querySelector('h1');
    if(titulo&&titulo.parentElement) titulo.parentElement.insertBefore(aviso,titulo.nextSibling);
    else document.body.insertBefore(aviso,document.body.firstChild);
  }
  document.querySelectorAll('button,a,option,label').forEach(function(el){
    if(/computador|desktop/i.test(el.textContent||'')) el.style.display='none';
  });
  var c=document.getElementById('localizacao');
  if(c&&/Ativa a localização|Localização bloqueada/i.test(c.textContent||'')){
    c.innerHTML='<b>\u{1F4CD} Ativa a localização</b><br>'
      +'No telemóvel: toque em <b>\u{1F4CD} Permitir localização</b> e escolha <b>Permitir</b>.<br>'
      +'Se não aparecer: toque no cadeado/ícone junto ao endereço, em <b>Localização</b> escolha <b>Permitir</b>, recarregue e toque outra vez no botão.<br>'
      +'Confirme também que a localização/GPS do telemóvel está ligada.';
    c.style.display='block';
  }
}
aplicar(); setInterval(aplicar,1500);
})();
/* Banner GPS topo transparente, nao tapa nada: verde ativo, vermelho inativo. */
(function(){
'use strict';
var banner=document.createElement('div'); banner.id='gps-banner';
banner.style.cssText='position:sticky;top:0;z-index:999;background:transparent;text-align:center;font-weight:800;padding:6px 4px;pointer-events:none';
function mostrar(ativo){
  banner.innerHTML='<span style="color:'+(ativo?'#16a34a':'#dc2626')+'">'+(ativo?'\u{1F7E2} GPS ativo':'\u{1F534} GPS inativo')+'</span>';
}
mostrar(false);
document.body.insertBefore(banner,document.body.firstChild);
function verificar(){
  if(navigator.permissions&&navigator.permissions.query){
    navigator.permissions.query({name:'geolocation'}).then(function(p){ mostrar(p.state==='granted'); p.onchange=function(){ mostrar(p.state==='granted'); }; }).catch(function(){});
  }
}
verificar(); setInterval(verificar,5000);
var botao=document.getElementById('localizar');
if(botao) botao.addEventListener('click',function(){ setTimeout(verificar,800); });
})();
/* Linha resultados texto simples 1 linha; Metro seccao real. */
(function(){
'use strict';
setInterval(function(){
  var painel=document.getElementById('proximos-linha'); if(!painel) return;
  var horas=(painel.textContent||'').match(/\b\d{1,2}:\d{2}\b/g)||[];
  painel.querySelectorAll('.linha-resultado').forEach(function(b,idx){
    var linha=b.getAttribute('data-linha')||''; var hora=horas[idx]||'';
    var esperado='\u26AA \u{1F68C} '+linha+' — destino — '+hora;
    b.classList.remove('perto-curto');
    b.style.cssText='display:block;width:100%;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:10px;margin:4px 0;border-radius:10px;font-size:16px';
    if(b.textContent!==esperado) b.textContent=esperado;
  });
},500);
async function metro(){
  var seccao=document.querySelector('.metro-seccao')||document.getElementById('metro');
  if(!seccao){ seccao=document.createElement('section'); seccao.id='metro'; seccao.className='metro-seccao'; document.body.appendChild(seccao); }
  var urls=['https://api.allorigins.win/raw?url='+encodeURIComponent('https://app.metrolisboa.pt/status/getLinhas.php'),'https://app.metrolisboa.pt/status/getLinhas.php'];
  for(var i=0;i<urls.length;i++){
    try{ var r=await fetch(urls[i]); var j=await r.json(); var d=j.resposta||j; if(!d.amarela) continue;
      var linhas=[['amarela','\u{1F7E1}','Amarela'],['azul','\u{1F535}','Azul'],['verde','\u{1F7E2}','Verde'],['vermelha','\u{1F534}','Vermelha']];
      seccao.style.display='';
      seccao.innerHTML='<h2>\u{1F687} Metro — estado das linhas</h2>'+linhas.map(function(l){var e=String(d[l[0]]||'').trim();return '<div>'+l[1]+' <b>'+l[2]+'</b> — '+(/^ok$/i.test(e)?'\u2705 circulação normal':'\u26A0\uFE0F '+e)+'</div>';}).join('');
      return;
    }catch(e){}
  }
  seccao.style.display='none';
}
metro(); setInterval(metro,120000);
})();
/* GPS só dentro do banner (transparente, não tapa; verde/vermelho), sem linha verde antiga; 100% telemóvel no footer. */
(function(){
'use strict';
var st=document.createElement('style'); st.id='gps-banner-footer';
st.textContent='#avisoLocalizacao.ok-gps{display:none!important}'
+'#gps-banner{position:absolute!important;top:6px;right:10px;z-index:6;background:transparent!important;pointer-events:none;text-align:right;font-weight:800;font-size:13px;padding:2px 4px;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 6px rgba(0,0,0,.8)}'
+'#compativel-telemovel{text-align:center;font-weight:800;padding:8px;margin:6px 0}';
document.head.appendChild(st);
function aplicar(){
 var wrap=document.querySelector('.banner-wrap');
 var gps=document.getElementById('gps-banner');
 if(wrap&&gps){
  if(getComputedStyle(wrap).position==='static') wrap.style.position='relative';
  if(gps.parentElement!==wrap) wrap.appendChild(gps);
  var span=gps.querySelector('span');
  if(span) span.style.color=/GPS inativo/.test(gps.textContent||'')?'#f87171':'#4ade80';
 }
 var aviso=document.getElementById('avisoLocalizacao');
 if(aviso&&/GPS ativo/.test(aviso.textContent||'')) aviso.style.display='none';
 var loc=document.getElementById('localizacao');
 if(loc&&/^\s*📍\s*Localização ativa\.?\s*$/.test(loc.textContent||'')) loc.style.display='none';
 var comp=document.getElementById('compativel-telemovel');
 if(comp){
  var footer=document.querySelector('footer');
  if(!footer){ footer=document.createElement('footer'); document.body.appendChild(footer); }
  if(comp.parentElement!==footer) footer.appendChild(comp);
 }
}
aplicar(); setInterval(aplicar,800);
})();
/* Perto de si sem caracteres �; cores verde/cinzento/vermelho com mais tempo de verificação (ETA -5..45 min, GPS até 10 min, confirmação >=3x em >=20s). Metro nunca desaparece se a fonte falhar. */
(function(){
'use strict';
var CENTRO={lat:38.8316,lon:-9.1906};
function distKm(a,b,c,d){var R=6371,x=(c-a)*Math.PI/180,y=(d-b)*Math.PI/180;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}
function limpo(t){return String(t||'').replace(/�/g,' ').replace(/\s+/g,' ').trim();}
function botoes(){return Array.prototype.slice.call(document.querySelectorAll('#perto button,button.perto-curto')).filter(function(b){return !b.classList.contains('linha-resultado');});}
function parse(b){var t=limpo(b.textContent);t=t.replace(/�/g,'🚌').replace(/➜/g,'→');var m=t.match(/🚌\s*(\d{3,4})\s*(?:→|➜|->)?\s*(.*?)(?:\s*·\s*(\d{1,2}:\d{2}))?$/);if(!m)return null;var dest=(m[2]||'').replace(/^[^A-Za-zÀ-ÿ0-9]+/,'').replace(/\s*·.*$/,'').trim();return{linha:m[1],dest:dest,hora:m[3]||'',chave:m[1]+'|'+dest};}
function render(b,bolinha,p){var estado=bolinha===''?'':bolinha===''?'':'';var novo='🚌 '+p.linha+(p.dest?' → '+p.dest.replace(/\([^)]*\)/g,'').trim():'')+' · '+estado;b.style.setProperty('color',estado===''?'#22c55e':estado===''?'#ef4444':'#9ca3af','important');if(limpo(b.textContent)!==novo)b.textContent=novo;}
var estado={};
function registar(chave,cand){
 var agora=Date.now();
 var e=estado[chave]||(estado[chave]={cand:null,desde:0,vezes:0,estavel:'',ultima:0});
 if(cand===''){if(e.ultima&&agora-e.ultima>90000){e.estavel='';e.cand=null;e.vezes=0;}return e.estavel;}
 if(e.cand!==cand){e.cand=cand;e.desde=agora;e.vezes=1;e.ultima=agora;}
 else if(agora-e.ultima>=4000){e.vezes++;e.ultima=agora;}
 if(e.vezes>=5&&agora-e.desde>=60000)e.estavel=cand;
 return e.estavel;
}
function limpar(){
 botoes().forEach(function(b){
  var p=parse(b);if(!p){if((b.textContent||'').indexOf('�')>=0)b.textContent=limpo(b.textContent);return;}
  var m=limpo(b.textContent).match(/^(||)/);
  var bolinha=m?m[1]:'';
  if(bolinha!=='')bolinha=registar(p.chave,bolinha);
  else if(estado[p.chave])bolinha=estado[p.chave].estavel;
  render(b,bolinha,p);
 });
}
var veiculos=[],veiculosEm=0;
function avaliar(){
 if(!veiculos.length||Date.now()-veiculosEm>90000)return;
 botoes().forEach(function(b){
  var p=parse(b);if(!p||!p.hora)return;
  var hm=p.hora.split(':'),agora=new Date();
  var eta=((+hm[0])*60+(+hm[1]))-(agora.getHours()*60+agora.getMinutes());
  if(eta<-720)eta+=1440;if(eta>720)eta-=1440;
  if(eta<-5||eta>45){render(b,registar(p.chave,''),p);return;}
  var kmTxt=(b.dataset&&b.dataset.km)||b.title||'';
  var kmM=String(kmTxt).match(/(\d+[.,]\d+)\s*km/);
  var kmAlvo=kmM?parseFloat(kmM[1].replace(',','.')):null;
  var cand=veiculos.filter(function(v){
   if(String(v.line_id)!==p.linha||v.lat==null||v.lon==null)return false;
   if(v.timestamp&&Date.now()-v.timestamp*1000>600000)return false;
   return true;
  }).map(function(v){var d=distKm(CENTRO.lat,CENTRO.lon,+v.lat,+v.lon);return{v:v,d:d,erro:kmAlvo==null?d:Math.abs(d-kmAlvo)};})
  .filter(function(x){return x.erro<4;})
  .sort(function(a,b2){return a.erro-b2.erro;});
  if(!cand.length){render(b,registar(p.chave,''),p);return;}
  var v=cand[0].v;
  var andar=(+v.speed>=3)||(v.current_status==='IN_TRANSIT'&&+v.speed>0);
  render(b,registar(p.chave,andar?'':''),p);
 });
}
function buscarVeiculos(){
 fetch('https://api.carrismetropolitana.pt/v2/vehicles').then(function(r){return r.json();}).then(function(d){
  veiculos=Array.isArray(d)?d:(d.vehicles||[]);veiculosEm=Date.now();avaliar();
 }).catch(function(){});
}
limpar();setInterval(limpar,250);
buscarVeiculos();setInterval(buscarVeiculos,10000);setInterval(avaliar,10000);
/* Metro: nunca esconder; em falha mantém o último estado ou aviso, e tenta outra vez. */
var metroHTML='';
var metroPlaceholder='<h2>🚇 Metro — estado das linhas</h2><p> Azul ·  Amarela ·  Verde ·  Vermelha</p><p>Estado temporariamente indisponível — a tentar novamente…</p>';
function seccaoMetro(){
 var s=document.getElementById('metro')||document.querySelector('.metro-seccao');
 if(!s){
  s=document.createElement('section');s.id='metro';s.className='metro-seccao';
  var perto=document.getElementById('perto');var footer=document.querySelector('footer');
  if(perto&&perto.parentElement)perto.parentElement.insertBefore(s,perto.nextSibling);
  else if(footer&&footer.parentElement)footer.parentElement.insertBefore(s,footer);
  else document.body.appendChild(s);
 }
 return s;
}
function mostrarMetro(){
 var s=seccaoMetro();
 s.style.display='block';s.removeAttribute('hidden');
 if(s.querySelector('.linha-metro')){/* manter estrutura original, sem sobrepor */}else if(metroHTML){if(s.innerHTML!==metroHTML)s.innerHTML=metroHTML;}
 else if(!/Metro/.test(s.textContent||''))s.innerHTML=metroPlaceholder;
}
function linhaMetro(nome,valor){
 var v=String(valor||'').trim();
 var bolinha=/^ok$/i.test(v)?'':(v?'':'');
 return bolinha+' '+nome+(v&&!/^ok$/i.test(v)?' — '+v:'');
}
function tentarMetro(fontes,i){
 if(i>=fontes.length){mostrarMetro();setTimeout(atualizarMetro,15000);return;}
 fetch(fontes[i]).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();}).then(function(txt){
  var ini=txt.indexOf('{'),fim=txt.lastIndexOf('}');
  var d=JSON.parse(txt.slice(ini,fim+1));
  var r=d.resposta||d;
  if(!r||(r.azul==null&&r.amarela==null&&r.verde==null&&r.vermelha==null))throw new Error('sem dados');
  metroHTML='<h2>🚇 Metro — estado das linhas</h2><p>'
   +linhaMetro('Azul',r.azul)+' · '+linhaMetro('Amarela',r.amarela)+' · '
   +linhaMetro('Verde',r.verde)+' · '+linhaMetro('Vermelha',r.vermelha)+'</p>';
  mostrarMetro();
 }).catch(function(){tentarMetro(fontes,i+1);});
}
function atualizarMetro(){
 var alvo='https://app.metrolisboa.pt/status/getLinhas.php';
 tentarMetro([alvo,
  'https://api.allorigins.win/raw?url='+encodeURIComponent(alvo),
  'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(alvo),
  'https://corsproxy.io/?url='+encodeURIComponent(alvo)],0);
}
mostrarMetro();setInterval(mostrarMetro,500);
atualizarMetro();setInterval(atualizarMetro,60000);
})();
/* Único preload (5s, bonito). Sem linha verde GPS. Transit v1.0 no footer. */
(function(){
'use strict';
/* remover qualquer preload anterior/duplicado */
Array.prototype.slice.call(document.querySelectorAll('#transit-loading,#loading,#splash,#preload')).forEach(function(e){e.remove();});
var inicio=Date.now(),DURACAO=5000;
var ecra=document.createElement('div');ecra.id='transit-loading';
ecra.style.cssText='position:fixed;inset:0;z-index:99999;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:system-ui,sans-serif;transition:opacity .45s;padding:20px;box-sizing:border-box';
ecra.innerHTML='<style>@keyframes transit-bus{0%{transform:translateX(-35px) rotate(-10deg)}50%{transform:translateX(35px) rotate(10deg)}100%{transform:translateX(-35px) rotate(-10deg)}}</style><div style="font-size:120px;line-height:1;animation:transit-bus 1.2s ease-in-out infinite">🚍</div>'
+'<div style="width:min(80vw,420px);height:14px;background:#222;border:1px solid #444;border-radius:999px;overflow:hidden"><div id="transit-progresso" style="height:100%;width:0;background:linear-gradient(90deg,#f59e0b,#22c55e,#3b82f6);transition:width .12s linear"></div></div>'
+'<div id="transit-percentagem" style="font-weight:800;font-size:18px">0%</div>'
+'<div>A carregar devlabio Transit…</div><div style="opacity:.75;font-size:13px">Transit v1.0</div>';
document.body.appendChild(ecra);
var timer=setInterval(function(){
 var decorrido=Date.now()-inicio;
 var p=Math.min(100,Math.floor(decorrido/DURACAO*100));
 var barra=document.getElementById('transit-progresso');
 var pct=document.getElementById('transit-percentagem');
 if(barra)barra.style.width=p+'%';
 if(pct)pct.textContent=p+'%';
 if(decorrido>=DURACAO){
  clearInterval(timer);
  ecra.style.opacity='0';ecra.style.pointerEvents='none';
  setTimeout(function(){if(ecra.parentElement)ecra.remove();},500);
 }
},100);
/* Linha verde GPS: remover de vez (só indicador no banner). */
var st=document.createElement('style');
st.textContent='#localizacao.ok-gps,#avisoLocalizacao.ok-gps{display:none!important}';
document.head.appendChild(st);
function semLinhaVerde(){
 ['localizacao','avisoLocalizacao'].forEach(function(id){
  var e=document.getElementById(id);
  if(e&&/GPS ativo|Localização ativa/.test(e.textContent||'')){
   e.classList.remove('ok-gps');e.textContent='';e.style.display='none';
  }
 });
}
semLinhaVerde();setInterval(semLinhaVerde,300);
/* Versão no footer */
function versaoFooter(){
 var footer=document.querySelector('footer');
 if(!footer||document.getElementById('transit-versao'))return;
 var v=document.createElement('div');v.id='transit-versao';
 v.textContent='Transit v1.0';
 v.style.cssText='text-align:center;opacity:.8;font-size:13px;padding:4px 0 10px';
 footer.appendChild(v);
}
versaoFooter();setInterval(versaoFooter,1000);
/* Service worker: pedir atualização para não servir cache antiga. */
if('serviceWorker' in navigator){
 navigator.serviceWorker.getRegistrations().then(function(regs){
  regs.forEach(function(r){r.update();});
 }).catch(function(){});
}
})();
/* Perto de si estável, sem piscar nem caracteres estranhos: só aceita lista limpa após checagem de 3s; mantém a última lista boa até 3 min se a nova falhar/desaparecer. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='#perto{min-height:140px}#perto button{transition:none!important}';
document.head.appendChild(st);
var snapshot='',snapshotEm=0,candidato='',candidatoDesde=0;
function sujo(t){return /�|\uFFFD/.test(t||'');}
function guardar(){
 var perto=document.getElementById('perto');if(!perto)return;
 var botoes=perto.querySelectorAll('button');
 var agora=Date.now();
 /* esconder (sem mexer no layout) e limpar qualquer botão com caracteres estranhos */
 Array.prototype.forEach.call(botoes,function(b){
  if(sujo(b.textContent)){
   b.style.visibility='hidden';
   b.textContent=(b.textContent||'').replace(/�/g,' ').replace(/\s+/g,' ').trim();
  }
  if(!sujo(b.textContent)&&b.style.visibility==='hidden')b.style.visibility='';
 });
 var texto=(perto.textContent||'').trim();
 var limpa=botoes.length>=5&&!sujo(texto)&&/🚌/.test(texto);
 if(limpa){
  var assinatura=texto.replace(/\d{1,2}:\d{2}/g,'');
  if(assinatura!==candidato){candidato=assinatura;candidatoDesde=agora;}
  else if(agora-candidatoDesde>=3000){snapshot=perto.innerHTML;snapshotEm=agora;}
 }
 /* se a lista desaparecer/encolher, repõe a última boa (sem piscar) */
 if(snapshot&&agora-snapshotEm<180000&&(botoes.length<3||!texto)){
  perto.innerHTML=snapshot;
 }
}
guardar();setInterval(guardar,150);
})();
/* Estabilizar tudo (mais tempo de checagem): overlay só após valor estável 3s e nunca 0 a saltar; Metro sem piscar/sobrepor; Perto de si só botões limpos e completos. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='#metro{transition:none!important}#metro .linha-metro{transition:none!important;display:flex;align-items:center;gap:6px}#metro .bola-estado{margin-left:auto}#estadoBanner{transition:opacity .3s}';
document.head.appendChild(st);
var overlayAceite='',overlayCand='',overlayDesde=0,overlayAceiteEm=0;
function overlay(){
 var e=document.getElementById('estadoBanner');if(!e)return;
 var agora=Date.now();
 var txt=(e.textContent||'').trim();
 var m=txt.match(/(\d+)\s*autocarros/);
 var n=m?+m[1]:null;
 if(n!==null&&n>0&&txt!==overlayAceite){
  if(!overlayCand){overlayCand=txt;overlayDesde=agora;}
  else if(agora-overlayDesde>=3000){overlayAceite=txt;overlayAceiteEm=agora;overlayCand='';}
 }
 if(overlayAceite){
  if(e.textContent!==overlayAceite)e.textContent=overlayAceite;
  e.style.opacity='1';e.style.visibility='visible';
 }else{
  /* ainda a checar: não mostrar 0 nem saltos */
  e.style.opacity='0';e.style.visibility='hidden';
 }
}
function metro(){
 var s=document.getElementById('metro');if(!s)return;
 s.style.display='block';s.removeAttribute('hidden');
 /* remover duplicados sobrepostos criados por blocos antigos */
 var titulos=s.querySelectorAll('h2');
 for(var i=1;i<titulos.length;i++)titulos[i].remove();
}
function perto(){
 var p=document.getElementById('perto');if(!p)return;
 Array.prototype.forEach.call(p.querySelectorAll('button'),function(b){
  var t=(b.textContent||'').replace(/\s+/g,' ').trim();
  var ok=/^(||)?\s*🚌\s*\d{3,4}\s*→\s*\S/.test(t)&&!/�/.test(t);
  b.style.visibility=ok?'':'hidden';
 });
}
function tudo(){overlay();metro();perto();}
tudo();setInterval(tudo,200);
})();
/* Metro igual ao screenshot: barras Azul/Amarela/Verde/Vermelha, bola esquerda = estado real, sem texto sobreposto. */
(function(){
'use strict';
var LINHAS=[['azul','Azul','🔵'],['amarela','Amarela',''],['verde','Verde',''],['vermelha','Vermelha','']];
var estadoReal={};
function barras(){
 var s=document.getElementById('metro');if(!s)return;
 s.style.display='block';s.removeAttribute('hidden');
 if(!s.querySelector('.linha-metro')){
  s.innerHTML='<h2>🚇 Metro — estado das linhas</h2>'+LINHAS.map(function(l){
   return '<div class="linha-metro '+l[0]+'" id="metro-'+l[0]+'"><span class="bola-estado"></span> '+l[2]+' '+l[1]+' <span class="estado-linha">a verificar…</span></div>';
  }).join('');
 }
 /* sem texto sobreposto: remover parágrafos/duplicados fora das barras */
 Array.prototype.forEach.call(s.querySelectorAll('p'),function(p){p.remove();});
 var titulos=s.querySelectorAll('h2');
 for(var i=1;i<titulos.length;i++)titulos[i].remove();
 LINHAS.forEach(function(l){
  var div=document.getElementById('metro-'+l[0]);if(!div)return;
  var bola=div.querySelector('.bola-estado');
  if(!bola){bola=document.createElement('span');bola.className='bola-estado';bola.textContent='';var sp0=div.querySelector('.estado-linha');div.insertBefore(bola,sp0);div.insertBefore(document.createTextNode(' '),sp0);}
  var sp1=div.querySelector('.estado-linha');if(sp1&&bola.nextSibling!==sp1&&bola.nextSibling!==sp1.previousSibling){div.insertBefore(bola,sp1);div.insertBefore(document.createTextNode(' '),sp1);}var v=estadoReal[l[0]];var sp2=div.querySelector('.estado-linha');if(sp2&&/ver site oficial/i.test(sp2.textContent||''))sp2.textContent='a verificar…';
  var v=estadoReal[l[0]];var sp2=div.querySelector('.estado-linha');if(sp2&&/ver site oficial/i.test(sp2.textContent||''))sp2.textContent='a verificar…';if(v!=null){
   var b=/^ok$/i.test(v)?'':(/interrup|suspens|encerr/i.test(v)?'':'');
   if(bola.textContent!==b)bola.textContent=b;
   var span=div.querySelector('.estado-linha');
   var txt=/^ok$/i.test(v)?'Operacional':(/interrup|suspens|encerr|fora/i.test(v)?'Fora de serviço':'Perturbada');
   if(span&&span.textContent!==txt)span.textContent=txt;
  }
 });
}
function tentar(fontes,i){
 if(i>=fontes.length)return;
 fetch(fontes[i]).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();}).then(function(txt){
  var d=JSON.parse(txt.slice(txt.indexOf('{'),txt.lastIndexOf('}')+1));
  var r=d.resposta||d;
  LINHAS.forEach(function(l){if(r[l[0]]!=null)estadoReal[l[0]]=String(r[l[0]]).trim();});
  barras();
 }).catch(function(){tentar(fontes,i+1);});
}
function atualizar(){
 var alvo='https://app.metrolisboa.pt/status/getLinhas.php';
 tentar([alvo,'https://corsproxy.io/?url='+encodeURIComponent(alvo),'https://api.allorigins.win/raw?url='+encodeURIComponent(alvo),'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(alvo)],0);
}
barras();setInterval(barras,300);
atualizar();setInterval(atualizar,60000);
})();
/* Avisos de greve (informativo, com fonte/data; não inventar). */
(function(){
'use strict';
function avisos(){
 if(document.getElementById('avisos-greve'))return;
 var metro=document.getElementById('metro');
 var footer=document.querySelector('footer');
 var sec=document.createElement('section');sec.id='avisos-greve';
 sec.style.cssText='margin:18px auto;max-width:760px;padding:16px 18px;border-radius:14px;background:linear-gradient(135deg,#1c1917,#292524);color:#fafaf9;border:1px solid #44403c;box-shadow:0 8px 28px rgba(0,0,0,.35);font-family:system-ui,sans-serif;text-align:left';
 sec.innerHTML='<h2 style="margin:0 0 10px;font-size:18px">⚠️ Avisos de greve</h2>'
 +'<p style="margin:6px 0;line-height:1.5">🚇 <strong>Metro de Lisboa — 31/12/2026:</strong> greve dos trabalhadores; circulação prevista interrompida durante todo o dia. Planeie alternativas. <a href="https://www.metrolisboa.pt/2026/12/17/greve-31-de-dezembro/" target="_blank" rel="noopener" style="color:#fbbf24">Fonte: Metropolitano de Lisboa, 17/12/2026</a></p>'
 +'<p style="margin:6px 0;line-height:1.5">🚌 <strong>Carris:</strong> sem greve anunciada à data desta verificação (26/12/2026). Confirme alterações antes de viajar.</p>';
 if(metro&&metro.parentElement)metro.parentElement.insertBefore(sec,metro.nextSibling);
 else if(footer&&footer.parentElement)footer.parentElement.insertBefore(sec,footer);
 else document.body.appendChild(sec);
}
avisos();setInterval(avisos,2000);
})();
/* Greves: compacto, bonito, visível logo à entrada (após o banner). */
(function(){
'use strict';
function compactar(){
 var sec=document.getElementById('avisos-greve');if(!sec)return;
 var banner=document.querySelector('.banner-wrap');
 if(banner&&banner.parentElement&&sec.previousElementSibling!==banner)banner.parentElement.insertBefore(sec,banner.nextSibling);
 sec.style.cssText='margin:8px auto;max-width:760px;padding:8px 12px;border-radius:12px;background:linear-gradient(135deg,#451a03,#292524);color:#fff7ed;border:1px solid rgba(245,158,11,.45);box-shadow:0 6px 20px rgba(0,0,0,.35);font:600 13px/1.4 system-ui,sans-serif;text-align:center';
 if(!sec.dataset.compacto){
  sec.dataset.compacto='1';
  sec.innerHTML='⚠️ <strong>Greves:</strong> 🚇 Metro <strong>31/12</strong> interrompido todo o dia · <a href="https://www.metrolisboa.pt/2026/12/17/greve-31-de-dezembro/" target="_blank" rel="noopener" style="color:#fbbf24">fonte 17/12</a> &nbsp;|&nbsp; 🚌 Carris sem greve anunciada <span style="opacity:.75">(26/12)</span>';
 }
}
compactar();setInterval(compactar,500);
})();
/* Telemóvel: banner/GPS sem cortar, mapa com autocarros, Metro sem ficar a verificar, overlay sem piscar. */
(function(){
'use strict';
var st=document.createElement('style');
st.textContent='.banner-wrap{position:relative;overflow:visible!important}.banner-wrap img.banner{width:100%;height:auto;display:block}'
+'#gps-banner{top:4px!important;right:6px!important;font-size:11px!important;line-height:1.2;white-space:nowrap;background:rgba(0,0,0,.35)!important;border-radius:999px;padding:2px 7px!important;max-width:46vw;overflow:hidden;text-overflow:ellipsis}'
+'#estadoBanner{transition:none!important;animation:none!important;bottom:4px!important;font-size:11px!important;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}'
+'.leaflet-marker-icon{display:block!important;visibility:visible!important;opacity:1!important}';
document.head.appendChild(st);
function arranjar(){
 document.querySelectorAll('.so-carris').forEach(function(e){e.classList.remove('so-carris');});
 var mapaEl=document.getElementById('map');
 if(mapaEl&&window.mapa&&mapa.invalidateSize)mapa.invalidateSize();
 /* Metro: se ficar a verificar, tentar fonte direta outra vez */
 var metro=document.getElementById('metro');
 if(metro&&/a verificar/.test(metro.textContent||'')&&typeof estadoMetro==='function')estadoMetro();
}
arranjar();setInterval(arranjar,5000);
})();

/* Perto de si sem bolas: texto colorido Em andamento/Parado/Sem confirmação. */
(function(){
'use strict';
var ultimo={};
function aplicar(){
 var perto=document.getElementById('perto');if(!perto)return;
 Array.prototype.forEach.call(perto.querySelectorAll('button'),function(b){
  var t=(b.textContent||'').replace(/\s+/g,' ').trim();
  t=t.replace(/�/g,'🚌').replace(/➜/g,'→');var m=t.match(/🚌\s*(\d{3,4})\s*→\s*(.*?)(?:\s*·\s*(\d{1,2}:\d{2}))?(?:\s*·\s*(Em andamento|Parado|Sem confirmação))?$/);
  if(!m)return;
  var chave=m[1]+'|'+m[2];
  var estado=null;
  if(t.indexOf('')>=0)estado='';
  else if(t.indexOf('')>=0)estado='';
  else if(m[4])estado=m[4];
  else if(t.indexOf('')>=0)estado=ultimo[chave]||'';
  else estado=ultimo[chave]||'';
  ultimo[chave]=estado;
  var cor=estado===''?'#22c55e':(estado===''?'#ef4444':'#9ca3af');
  var base='🚌 '+m[1]+' → '+m[2]+(m[3]?' · '+m[3]:'');
  var novo=base+' · '+estado;
  if(t!==novo)b.textContent=novo;
  b.style.color=cor;b.style.fontWeight='700';
 });
}
aplicar();setInterval(aplicar,150);
})();

/* Perto de si: guarda final, nunca bolas, só texto colorido. */
(function(){function a(){var p=document.getElementById('perto');if(!p)return;Array.prototype.forEach.call(p.querySelectorAll('button'),function(b){var t=(b.textContent||'').replace(/\s+/g,' ').trim().replace(/�/g,'🚌').replace(/➜/g,'→');var limpo=t.replace(/^\s*(||||)\s*/,'');if(limpo!==t)b.textContent=limpo;var cor=limpo.indexOf('')>=0?'#22c55e':(limpo.indexOf('')>=0?'#ef4444':'#9ca3af');if(/Em andamento|Parado|Sem confirmação/.test(limpo)){b.style.setProperty('color',cor,'important');b.style.fontWeight='700';}});}a();setInterval(a,50);})();

/* Perto de si: estado visível no botão, sem bolas, cor pelo estado. */
(function(){var ocupado=false;function aplicar(){if(ocupado)return;ocupado=true;try{var p=document.getElementById('perto');if(p){Array.prototype.forEach.call(p.querySelectorAll('button'),function(b){var fonte=((b.title||'')+' '+(b.textContent||'')).replace(/�/g,'🚌').replace(/➜/g,'→');var m=fonte.match(/🚌\s*(\d{3,4})\s*→\s*([^·]+)/);if(!m)return;var destino=m[2].replace(/\s+/g,' ').trim();var hora=(fonte.match(/\b(\d{1,2}:\d{2})\b/)||[])[1]||'';var estado=fonte.indexOf('')>=0||fonte.indexOf('')>=0?'':(fonte.indexOf('')>=0||fonte.indexOf('')>=0?'':'');var novo='🚌 '+m[1]+' → '+destino+(hora?' · '+hora:'')+' · '+estado;if((b.textContent||'').replace(/\s+/g,' ').trim()!==novo)b.textContent=novo;b.style.setProperty('color',estado===''?'#22c55e':(estado===''?'#ef4444':'#9ca3af'),'important');b.style.fontWeight='700';});}}finally{ocupado=false;}}aplicar();setInterval(aplicar,16);var alvo=document.getElementById('perto');if(alvo&&window.MutationObserver){new MutationObserver(function(){requestAnimationFrame(aplicar);}).observe(alvo,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title']});}})();

/* Perto de si: destino limpo, estado visível, sem bolas. */
(function(){function aplicar(){var p=document.getElementById('perto');if(!p)return;var bs=Array.prototype.slice.call(p.querySelectorAll('button'));var itens=bs.map(function(b){var titulo=(b.title||'').replace(/�/g,'🚌').replace(/➜/g,'→');var texto=(b.textContent||'').replace(/�/g,'🚌').replace(/➜/g,'→');var fonte=titulo||texto;var m=fonte.match(/🚌\s*(\d{3,4})\s*→\s*([^·]+)/);if(!m)m=texto.match(/🚌\s*(\d{3,4})\s*→\s*([^·]+)/);if(!m)return null;var destino=m[2].replace(/\s+/g,' ').trim().replace(/\s+P\d+$/,'');var hora=(titulo.match(/\b(\d{1,2}:\d{2})\b(?!.*\b\d{1,2}:\d{2}\b)/)||texto.match(/\b(\d{1,2}:\d{2})\b/)||[])[1]||'';var estado=titulo.indexOf('')>=0?'':(titulo.indexOf('')>=0?'':(texto.indexOf('')>=0||titulo.indexOf('')>=0?'':(texto.indexOf('')>=0||titulo.indexOf('')>=0?'':'')));return{b:b,linha:m[1],destino:destino,hora:hora,estado:estado};}).filter(Boolean);if(itens.length>1){var sufixo=itens[0].destino.split(' ');itens.slice(1).forEach(function(it){var palavras=it.destino.split(' ');var n=0;while(n<sufixo.length&&n<palavras.length&&sufixo[sufixo.length-1-n]===palavras[palavras.length-1-n])n++;sufixo=sufixo.slice(sufixo.length-n);});if(sufixo.length>=2){var corte=' '+sufixo.join(' ');itens.forEach(function(it){if(it.destino.length>corte.length&&it.destino.slice(-corte.length)===corte)it.destino=it.destino.slice(0,-corte.length).trim();});}}itens.forEach(function(it){var novo='🚌 '+it.linha+' → '+it.destino+(it.hora?' · '+it.hora:'')+' · '+it.estado;if((it.b.textContent||'').replace(/\s+/g,' ').trim()!==novo)it.b.textContent=novo;it.b.style.setProperty('color',it.estado===''?'#22c55e':(it.estado===''?'#ef4444':'#9ca3af'),'important');it.b.style.fontWeight='700';});}aplicar();setInterval(aplicar,16);})();
/* Sem caixa vermelha: botão Ativar localização + Sugestões mesmo tamanho + trajeto numerado 1 2 3. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-ajustes-20261227';
st.textContent='#localizacao{display:none!important}'
+'#localizar{display:none!important}'
+'#ativar-localizacao{display:block;width:100%;margin:8px 0;padding:12px;font-size:17px;font-weight:800;border-radius:12px;border:0;background:#16a34a;color:#fff;cursor:pointer}'
+'#ativar-localizacao.ativo{background:#14532d}'
+'.botoes-topo-iguais{flex:1 1 0!important;min-width:0!important;box-sizing:border-box!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;text-align:center!important}';
document.head.appendChild(st);
function estadoBtn(txt,ativo){var b=document.getElementById('ativar-localizacao');if(b){b.textContent=txt;b.classList.toggle('ativo',!!ativo);}}
function pedir(){
if(!navigator.geolocation){estadoBtn('📍 Localização indisponível neste navegador',false);return;}
estadoBtn('📍 A ativar localização…',false);
navigator.geolocation.getCurrentPosition(function(pos){
var lat=pos.coords.latitude,lon=pos.coords.longitude;
window.centroAtual=[lat,lon];
try{CENTRO=[lat,lon];}catch(e){}
try{posicaoAtual={lat:lat,lon:lon};}catch(e){}
try{mapa.setView([lat,lon],16);}catch(e){}
try{if(typeof atualizar==='function')atualizar();}catch(e){}
try{if(typeof mostrarPerto==='function')mostrarPerto();}catch(e){}
estadoBtn('📍 Localização ativa',true);
},function(){estadoBtn('📍 Ativar localização',false);},{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
}
function garantirBotao(){
if(document.getElementById('ativar-localizacao'))return;
var b=document.createElement('button');b.id='ativar-localizacao';b.type='button';
b.textContent='📍 Ativar localização';
b.addEventListener('click',function(){pedir();});
var loc=document.getElementById('localizacao');var h1=document.querySelector('h1');
if(loc&&loc.parentElement)loc.parentElement.insertBefore(b,loc.nextSibling);
else if(h1&&h1.parentElement)h1.parentElement.insertBefore(b,h1.nextSibling);
else document.body.insertBefore(b,document.body.firstChild);
}
function botoesTopo(){
var els=Array.prototype.slice.call(document.querySelectorAll('a,button')).filter(function(el){
var t=(el.textContent||'').trim();
return t.length<25&&/Instalar|Partilhar|Sugestões/.test(t);
});
if(els.length<2)return;
var pai=els[0].parentElement;
if(!pai||els.some(function(el){return el.parentElement!==pai;}))return;
if((pai.textContent||'').trim().length>80)return;
pai.style.display='flex';pai.style.gap='8px';pai.style.alignItems='stretch';
els.forEach(function(el){el.classList.add('botoes-topo-iguais');});
}
function numerarTrajeto(){
['resultadoTrajeto','estado'].forEach(function(id){
var caixa=document.getElementById(id);if(!caixa)return;
var passos=caixa.querySelectorAll('.passo-percurso');
if(passos.length){
Array.prototype.forEach.call(passos,function(p,i){
var t=(p.textContent||'').replace(/^\s+/,'');
if(!/^\d+\.\s/.test(t))p.insertBefore(document.createTextNode((i+1)+'. '),p.firstChild);
});
return;
}
var n=0;
Array.prototype.forEach.call(caixa.childNodes,function(node){
if(node.nodeType!==3)return;
var t=node.nodeValue||'';var limpo=t.replace(/^\s+/,'');
if(/^\d+\.\s*(🚶|🚌)/.test(limpo)){n++;return;}
if(/^(🚶|🚌)/.test(limpo)){n++;node.nodeValue=t.replace(/^(\s*)/,'$1'+n+'. ');}
});
});
}
function aplicar(){garantirBotao();botoesTopo();numerarTrajeto();}
aplicar();setInterval(aplicar,700);
setTimeout(function(){
if(navigator.permissions&&navigator.permissions.query){
navigator.permissions.query({name:'geolocation'}).then(function(p){
if(p.state!=='denied')pedir();
p.onchange=function(){if(p.state==='granted')pedir();};
}).catch(function(){pedir();});
}else pedir();
},800);
})();
/* Secção Horários em caixa igual a Para onde vai + menus mais leves/rápidos. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-horarios-menus-20261227';
st.textContent='html{scroll-behavior:auto!important}'
+'h2{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}'
+'button,a{touch-action:manipulation;-webkit-tap-highlight-color:transparent}'
+'#seccao-horarios,.metro-seccao,#avisos-greve{content-visibility:auto;contain-intrinsic-size:auto 260px}'
+'#seccao-horarios h2{margin-top:0}';
document.head.appendChild(st);
function caixaHorarios(){
if(document.getElementById('seccao-horarios'))return;
var linha=document.getElementById('linha');
var destino=document.getElementById('destino');
if(!linha||!destino)return;
var planeador=destino.closest?destino.closest('section,div'):null;
while(planeador&&!(planeador.querySelector&&planeador.querySelector('h2'))&&planeador.parentElement&&planeador.tagName!=='MAIN')planeador=planeador.parentElement;
var linhaRow=linha.parentElement;
if(!linhaRow||linhaRow.querySelector('#destino'))linhaRow=linha;
var seccao=document.createElement('section');
seccao.id='seccao-horarios';
seccao.setAttribute('aria-label','Horários');
if(planeador){
seccao.className=planeador.className||'';
var cs=getComputedStyle(planeador);
seccao.style.background=cs.backgroundColor;
seccao.style.border=cs.borderTopWidth+' '+cs.borderTopStyle+' '+cs.borderTopColor;
seccao.style.borderRadius=cs.borderRadius;
seccao.style.padding=cs.padding;
seccao.style.margin=cs.margin;
seccao.style.boxShadow=cs.boxShadow;
}
var titulo=document.createElement('h2');
titulo.textContent='🕐 Horários';
var tituloPlaneador=planeador?planeador.querySelector('h2'):null;
if(tituloPlaneador){
var hs=getComputedStyle(tituloPlaneador);
titulo.style.fontSize=hs.fontSize;
titulo.style.fontWeight=hs.fontWeight;
titulo.style.color=hs.color;
titulo.style.margin=hs.margin;
}
var pai=linhaRow.parentElement;
if(!pai)return;
pai.insertBefore(seccao,linhaRow);
seccao.appendChild(titulo);
seccao.appendChild(linhaRow);
var resultados=document.getElementById('proximos-linha');
if(resultados)seccao.appendChild(resultados);
}
caixaHorarios();
var tentativas=0;
var timer=setInterval(function(){caixaHorarios();tentativas++;if(document.getElementById('seccao-horarios')||tentativas>10)clearInterval(timer);},2000);
})();
/* Popup autocarro: design + velocímetro + seguir sozinho tipo Waze + autocarro 3D. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-waze-20261227';
st.textContent='.leaflet-popup-content-wrapper{background:linear-gradient(160deg,#0f172a,#14532d)!important;color:#fff!important;border-radius:18px!important;box-shadow:0 14px 34px rgba(0,0,0,.45)!important}'
+'.leaflet-popup-tip{background:#14532d!important}'
+'.leaflet-popup-content{font-size:16px;line-height:1.45;margin:14px 16px!important}'
+'.leaflet-popup-close-button{color:#fff!important;font-size:22px!important}'
+'.velocimetro{text-align:center;margin:10px auto 4px}'
+'.velocimetro .num{font-size:34px;font-weight:900;line-height:1}'
+'.velocimetro .unidade{font-size:13px;opacity:.85}'
+'.seguir-waze{display:block;width:100%;margin-top:10px;padding:12px;border:0;border-radius:12px;background:#22c55e;color:#fff;font-size:17px;font-weight:900;cursor:pointer}'
+'body.seguir-autocarro .leaflet-container{transform:perspective(700px) rotateX(42deg) scale(1.25);transform-origin:50% 85%;transition:transform .6s}'
+'#autocarro-3d{position:fixed;left:50%;top:56%;transform:translate(-50%,-50%);font-size:76px;z-index:10001;pointer-events:none;filter:drop-shadow(0 18px 14px rgba(0,0,0,.55));animation:andar3d 1.1s ease-in-out infinite alternate;display:none}'
+'body.seguir-autocarro #autocarro-3d{display:block}'
+'@keyframes andar3d{from{transform:translate(-50%,-50%) rotateY(-16deg) translateY(0)}to{transform:translate(-50%,-50%) rotateY(16deg) translateY(-8px)}}'
+'#painel-waze{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:10002;background:rgba(15,23,42,.94);color:#fff;border-radius:18px;padding:10px 16px;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.45);display:none;min-width:210px}'
+'body.seguir-autocarro #painel-waze{display:block}'
+'#parar-seguir{margin-top:8px;padding:10px 16px;border:0;border-radius:999px;background:#ef4444;color:#fff;font-weight:900;cursor:pointer}';
document.head.appendChild(st);
var bus3d=document.createElement('div');bus3d.id='autocarro-3d';bus3d.textContent='🚌';document.body.appendChild(bus3d);
var painel=document.createElement('div');painel.id='painel-waze';
painel.innerHTML='<div class="velocimetro"><svg width="150" height="82" viewBox="0 0 150 82"><path d="M15 75 A62 62 0 0 1 135 75" fill="none" stroke="#334155" stroke-width="12" stroke-linecap="round"/><path id="arco-vel" d="M15 75 A62 62 0 0 1 135 75" fill="none" stroke="#22c55e" stroke-width="12" stroke-linecap="round" stroke-dasharray="195" stroke-dashoffset="195"/><line id="agulha-vel" x1="75" y1="75" x2="75" y2="28" stroke="#facc15" stroke-width="5" stroke-linecap="round" transform="rotate(-90 75 75)"/></svg><div class="num"><span id="vel-num">0</span> <span class="unidade">km/h</span></div></div><div>🧭 A seguir o autocarro no mapa</div><button id="parar-seguir" type="button">✕ Parar de seguir</button>';
document.body.appendChild(painel);
var fonte=null,timerSeguir=null;
function velocidadeDe(texto){var m=String(texto||'').match(/(\d+)\s*km\/h/);return m?parseInt(m[1],10):0;}
function mostrarVelocidade(v){
v=Math.max(0,Math.min(100,v||0));
var num=document.getElementById('vel-num');if(num)num.textContent=v;
var agulha=document.getElementById('agulha-vel');
if(agulha)agulha.setAttribute('transform','rotate('+(-90+v*1.8)+' 75 75)');
var arco=document.getElementById('arco-vel');
if(arco)arco.setAttribute('stroke-dashoffset',String(195-195*v/100));
}
function parar(){
document.body.classList.remove('seguir-autocarro');
fonte=null;
if(timerSeguir){clearInterval(timerSeguir);timerSeguir=null;}
try{if(window.mapa)mapa.invalidateSize();}catch(e){}
}
document.getElementById('parar-seguir').addEventListener('click',parar);
function seguir(){
try{fonte=mapa&&mapa._popup?mapa._popup._source:null;}catch(e){fonte=null;}
document.body.classList.add('seguir-autocarro');
var conteudo=document.querySelector('.leaflet-popup-content');
mostrarVelocidade(velocidadeDe(conteudo?conteudo.textContent:''));
function centrar(){
try{
var ll=null;
if(fonte&&fonte.getLatLng)ll=fonte.getLatLng();
else if(mapa&&mapa._popup&&mapa._popup.getLatLng)ll=mapa._popup.getLatLng();
if(ll&&window.mapa)mapa.setView(ll,Math.max(mapa.getZoom(),17),{animate:true});
var c=document.querySelector('.leaflet-popup-content');
if(c)mostrarVelocidade(velocidadeDe(c.textContent));
}catch(e){}
}
centrar();
if(timerSeguir)clearInterval(timerSeguir);
timerSeguir=setInterval(centrar,2500);
var mapaEl=document.querySelector('.leaflet-container');
if(mapaEl)mapaEl.scrollIntoView({block:'center'});
}
function melhorarPopup(){
var conteudo=document.querySelector('.leaflet-popup-content');
if(!conteudo||conteudo.querySelector('.seguir-waze'))return;
var v=velocidadeDe(conteudo.textContent);
var caixa=document.createElement('div');
caixa.className='velocimetro';
caixa.innerHTML='<svg width="150" height="82" viewBox="0 0 150 82"><path d="M15 75 A62 62 0 0 1 135 75" fill="none" stroke="#334155" stroke-width="12" stroke-linecap="round"/><path d="M15 75 A62 62 0 0 1 135 75" fill="none" stroke="#22c55e" stroke-width="12" stroke-linecap="round" stroke-dasharray="195" stroke-dashoffset="'+(195-195*Math.min(100,v)/100)+'"/><line x1="75" y1="75" x2="75" y2="28" stroke="#facc15" stroke-width="5" stroke-linecap="round" transform="rotate('+(-90+Math.min(100,v)*1.8)+' 75 75)"/></svg><div class="num">'+v+' <span class="unidade">km/h</span></div>';
conteudo.appendChild(caixa);
var botao=document.createElement('button');
botao.type='button';botao.className='seguir-waze';
botao.textContent='🧭 Seguir autocarro no mapa (Waze)';
botao.addEventListener('click',seguir);
conteudo.appendChild(botao);
}
melhorarPopup();
setInterval(melhorarPopup,900);
})();
/* Sem menus de secções: botões bonitos diretos site/app/Play + mapa trajeto detalhado. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-botoes-mapa-20261227';
st.textContent='#autocarros>h2,#comboios>h2,#tvde>h2{display:none!important}'
+'#autocarros,#comboios,#tvde{display:block!important;margin:14px 0}'
+'#autocarros .grid,#comboios .grid,#tvde .grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}'
+'a.card{display:block!important;padding:16px 14px!important;border-radius:16px!important;background:linear-gradient(145deg,#14532d,#16a34a)!important;color:#fff!important;text-decoration:none!important;font-weight:900;font-size:17px;box-shadow:0 8px 20px rgba(0,0,0,.25);border:0!important}'
+'a.card span{display:block;margin-top:5px;font-size:13px;font-weight:600;opacity:.9}'
+'a.card:active{transform:scale(.98)}'
+'.abrir-app{display:block;margin-top:8px;font-size:12px;background:rgba(255,255,255,.22);border-radius:999px;padding:4px 8px;text-align:center}'
+'.trajeto-rotulo{display:inline-block!important;background:#111827!important;color:#fff!important;border:2px solid #facc15!important;border-radius:999px!important;padding:3px 8px!important;font-size:13px!important;font-weight:900!important;white-space:nowrap}'
+'.paragem-mapa{font-size:20px!important;text-shadow:0 1px 3px #fff}'
+'.nome-paragem{display:inline-block;background:rgba(255,255,255,.94);color:#111827;border-radius:8px;padding:2px 6px;font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.3)}';
document.head.appendChild(st);
var promptInstalar=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();promptInstalar=e;});
function instalada(){return window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches;}
function botoesDiretos(){
['autocarros','comboios','tvde'].forEach(function(id){
var s=document.getElementById(id);if(!s)return;
s.removeAttribute('hidden');s.style.display='block';
var grelha=s.querySelector('.grid');
if(grelha){grelha.removeAttribute('hidden');grelha.style.display='grid';}
});
document.querySelectorAll('a.card[data-app]').forEach(function(a){
if(!a.querySelector('.abrir-app')){
var etiqueta=document.createElement('small');etiqueta.className='abrir-app';
etiqueta.textContent='▶️ Abrir app instalada · instalar na Play';
a.appendChild(etiqueta);
}
});
var instalar=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return /Instalar|Abrir app/.test(b.textContent||'');});
if(instalar&&!instalar.dataset.transitInstalar){
instalar.dataset.transitInstalar='1';
if(instalada())instalar.textContent='▶️ Abrir app';
instalar.addEventListener('click',function(e){
if(instalada()){e.preventDefault();window.scrollTo({top:0,behavior:'smooth'});return;}
if(promptInstalar){e.preventDefault();promptInstalar.prompt();}
},true);
}
}
function mapaNormal(){
var normal=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return /Normal/.test(b.textContent||'');});
if(normal&&normal.getAttribute('aria-pressed')!=='true')normal.click();
try{if(window.mapa){mapa.options.maxZoom=20;if(mapa.setMaxZoom)mapa.setMaxZoom(20);}}catch(e){}
}
var zoomTrajetoFeito=false;
function mapaTrajeto(){
document.querySelectorAll('.paragem-mapa').forEach(function(el){
var nome=el.getAttribute('title')||el.dataset.nome||'';
if(nome&&!el.querySelector('.nome-paragem')){
var rotulo=document.createElement('span');rotulo.className='nome-paragem';rotulo.textContent='🚏 '+nome;el.appendChild(rotulo);
}
});
var ativo=document.body.classList.contains('trajeto-ativo')||!!document.querySelector('.trajeto-rotulo');
if(ativo&&!zoomTrajetoFeito){
zoomTrajetoFeito=true;mapaNormal();
try{if(window.mapa)mapa.setZoom(Math.min(18,mapa.getMaxZoom?mapa.getMaxZoom():18));}catch(e){}
}
if(!ativo)zoomTrajetoFeito=false;
}
botoesDiretos();
setTimeout(mapaNormal,1200);
setInterval(function(){botoesDiretos();mapaTrajeto();},2000);
})();
/* Sem botão Ativar localização (localização automática mantém-se). */
(function(){var st=document.createElement('style');st.id='transit-sem-botao-localizacao';st.textContent='#ativar-localizacao{display:none!important}';document.head.appendChild(st);})();
/* Remover subtítulo Lisboa · Loures — autocarros, comboios, metro e TVDE. */
(function(){function tirar(){document.querySelectorAll('p,div,span').forEach(function(el){var t=(el.textContent||'').trim();if(t==='Lisboa · Loures — autocarros, comboios, metro e TVDE'||t==='Lisboa · Loures — autocarros, comboios, metro e TVDE.')el.style.display='none';});}tirar();setInterval(tirar,2000);})();
/* Perto de si: título apenas, texto branco; sem subtítulo; sem destino duplicado. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-perto-branco';
st.textContent='#ativar-localizacao{display:none!important}'
+'#perto,#perto *{color:#fff!important}'
+'#perto{background:#14532d!important;border-radius:16px;padding:12px}'
+'#perto button{background:rgba(255,255,255,.16)!important;border:1px solid rgba(255,255,255,.45)!important}';
document.head.appendChild(st);
function aplicar(){
var btn=document.getElementById('ativar-localizacao');if(btn)btn.remove();
document.querySelectorAll('p,div,span').forEach(function(el){
var t=(el.textContent||'').trim();
if(t.indexOf('Lisboa e Loures')===0&&t.length<90)el.style.display='none';
});
var perto=document.getElementById('perto');
if(perto){
Array.prototype.forEach.call(perto.childNodes,function(node){
if(node.nodeType===3&&/Perto de si/.test(node.nodeValue||''))node.nodeValue='Perto de si';
});
perto.querySelectorAll('h2,h3').forEach(function(h){if(/Perto de si/.test(h.textContent||''))h.textContent='Perto de si';});
perto.querySelectorAll('button').forEach(function(b){
b.querySelectorAll('span,small').forEach(function(s){
var texto=(s.textContent||'').trim();
var primeira=texto.split(/\s+/)[0];
var antes=(b.textContent||'').split(texto)[0];
if(primeira&&primeira.length>2&&antes.indexOf(primeira)!==-1){
s.textContent=texto.slice(primeira.length).replace(/^\s+/,'');
}
});
['title','aria-label'].forEach(function(attr){
var v=b.getAttribute(attr);if(!v)return;
b.setAttribute(attr,v.replace(/(Marquês de Pombal)\s+Marquês\b/g,'$1'));
});
});
}
}
aplicar();setInterval(aplicar,1500);
})();
/* App: abrir instalada, senão Play (intent data-app); sem botões de instalação. */
(function(){function tirar(){document.querySelectorAll('button').forEach(function(b){if(/Instalar/.test(b.textContent||''))b.remove();});document.querySelectorAll('.abrir-app').forEach(function(el){el.remove();});}tirar();setInterval(tirar,1500);})();
/* Estilo preto fundo, branco resto; favorito só ícone entre pesquisa e lupa; sem Só favoritos. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-preto-branco';
st.textContent='html,body,main{background:#000!important;color:#fff!important}'
+'section,.card,footer{background:#000!important;color:#fff!important;border-color:#fff!important}'
+'h1,h2,h3,p,span,div,label,a{color:#fff}'
+'button{background:#fff!important;color:#000!important;border:1px solid #fff!important}'
+'a.card{background:#fff!important;color:#000!important}'
+'a.card span,a.card small{color:#000!important}'
+'input,select{background:#fff!important;color:#000!important}'
+'#perto{background:#000!important;border:1px solid #fff}'
+'#perto button{background:#fff!important;color:#000!important}'
+'#perto,#perto *{color:#fff}'
+'#perto button,#perto button *{color:#000!important}';
document.head.appendChild(st);
function aplicar(){
document.querySelectorAll('label').forEach(function(l){if(/Só favoritos/.test(l.textContent||''))l.remove();});
document.querySelectorAll('input[type="checkbox"]').forEach(function(c){var p=c.parentElement;if(p&&/Só favoritos/.test(p.textContent||''))p.remove();else if(/favorit/i.test(c.id||''))c.remove();});
var linha=document.getElementById('linha');
var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.getAttribute('aria-label')||'')==='ver horários'||(b.textContent||'').trim()==='🔍';});
var fav=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return /Guardar linha como favorita/.test(b.getAttribute('aria-label')||b.title||'');});
if(linha&&lupa&&fav){
fav.textContent='⭐';fav.title='Favorito';
fav.style.flex='0 0 auto';fav.style.padding='10px 12px';fav.style.fontSize='20px';
if(fav.parentElement!==lupa.parentElement||fav.nextElementSibling!==lupa)lupa.parentElement.insertBefore(fav,lupa);
}
}
aplicar();setInterval(aplicar,1500);
})();
/* Perto de si: título apenas, letras brancas fundo preto, destino corrigido. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-perto-preto-branco';
st.textContent='#perto-si{background:#000!important;color:#fff!important;border:1px solid #fff!important;border-radius:16px;padding:12px}'
+'#perto-si,#perto-si *{color:#fff!important}'
+'#perto-si button{background:#000!important;color:#fff!important;border:1px solid #fff!important}';
document.head.appendChild(st);
function textos(el,fn){Array.prototype.forEach.call(el.childNodes,function(n){if(n.nodeType===3)fn(n);else if(n.nodeType===1)textos(n,fn);});}
function aplicar(){
var caixa=null;
document.querySelectorAll('div,section').forEach(function(el){
var t=(el.textContent||'').trim();
if(!caixa&&t.indexOf('Perto de si')!==-1&&el.querySelector('button')&&t.length<500)caixa=el;
});
if(caixa){
caixa.id='perto-si';
textos(caixa,function(n){if(/Perto de si/.test(n.nodeValue||''))n.nodeValue='Perto de si';});
caixa.querySelectorAll('button').forEach(function(b){
textos(b,function(n){n.nodeValue=(n.nodeValue||'').replace(/Marquês\s*·/g,'·').replace(/\s+·/g,' ·');});
['title','aria-label'].forEach(function(attr){var v=b.getAttribute(attr);if(v)b.setAttribute(attr,v.replace(/Marquês\s*·/g,'·'));});
});
}
document.querySelectorAll('input[type="checkbox"]').forEach(function(c){
var pai=c.parentElement;if(!pai)return;
Array.prototype.slice.call(pai.childNodes).forEach(function(n){if(n.nodeType===3&&/Só favoritos/.test(n.nodeValue||''))n.remove();});
if(/Só favoritos/.test(pai.textContent||'')&&pai.textContent.trim().length<30)pai.remove();else c.remove();
});
var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.textContent||'').trim()==='🔍';});
var fav=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return /Guardar linha como favorita/.test((b.getAttribute('aria-label')||'')+(b.textContent||''));});
if(lupa&&fav){fav.textContent='⭐';fav.title='Favorito';if(fav.nextElementSibling!==lupa)lupa.parentElement.insertBefore(fav,lupa);}
}
aplicar();setInterval(aplicar,1200);
})();
/* Botões preto/branco com efeito 3D. */
(function(){var st=document.createElement('style');st.id='transit-botoes-3d';st.textContent='button,a.card{box-shadow:0 6px 0 #555,0 12px 22px rgba(0,0,0,.65)!important;transform:translateY(0);transition:transform .12s,box-shadow .12s}button:active,a.card:active{transform:translateY(5px)!important;box-shadow:0 1px 0 #555,0 5px 12px rgba(0,0,0,.65)!important}';document.head.appendChild(st);})();
/* Tema cinzento como antes, em tudo incluindo Horários. */
(function(){var st=document.createElement('style');st.id='transit-tema-cinzento';st.textContent='html,body,main{background:#2e2e2e!important;color:#f5f5f5!important}'
+'section,footer,#seccao-horarios,#perto-si{background:#3a3a3a!important;color:#fff!important;border-color:#777!important}'
+'button{background:linear-gradient(180deg,#5a5a5a,#444)!important;color:#fff!important;border:1px solid #888!important;box-shadow:0 6px 0 #222,0 12px 22px rgba(0,0,0,.5)!important}'
+'a.card{background:linear-gradient(145deg,#555,#3d3d3d)!important;color:#fff!important;box-shadow:0 6px 0 #222,0 12px 22px rgba(0,0,0,.5)!important}'
+'a.card span,a.card small{color:#eee!important}'
+'input,select{background:#f2f2f2!important;color:#222!important}'
+'#perto-si button{background:linear-gradient(180deg,#5a5a5a,#444)!important;color:#fff!important}';document.head.appendChild(st);})();
/* Horários: botão favorito ⭐ visível entre pesquisa e lupa. */
(function(){
'use strict';
function estrela(){
var linha=document.getElementById('linha');
var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.textContent||'').trim()==='🔍'||(b.getAttribute('aria-label')||'')==='ver horários';});
if(!linha||!lupa||!lupa.parentElement)return;
var pai=lupa.parentElement;
pai.style.display='flex';pai.style.gap='8px';pai.style.alignItems='stretch';
linha.style.flex='1 1 auto';linha.style.minWidth='0';
var b=document.getElementById('favorito-estrela');
if(!b){
b=document.createElement('button');b.id='favorito-estrela';b.type='button';
b.textContent='⭐';b.title='Favorito';b.setAttribute('aria-label','Guardar linha como favorita');
b.addEventListener('click',function(){
var original=document.getElementById('guardar');
if(original){original.click();return;}
var valor=(linha.value||'').trim().toUpperCase();if(!valor)return;
try{var lista=JSON.parse(localStorage.getItem('devlabio-transit-favoritos')||'[]');var i=lista.indexOf(valor);if(i===-1)lista.push(valor);else lista.splice(i,1);localStorage.setItem('devlabio-transit-favoritos',JSON.stringify(lista));}catch(e){}
});
}
b.style.setProperty('display','inline-flex','important');
b.style.setProperty('visibility','visible','important');
b.style.setProperty('opacity','1','important');
b.style.flex='0 0 54px';b.style.minWidth='54px';b.style.fontSize='22px';
b.style.alignItems='center';b.style.justifyContent='center';
if(b.parentElement!==pai||b.nextElementSibling!==lupa)pai.insertBefore(b,lupa);
}
estrela();setInterval(estrela,800);
})();
/* Fundo das secções transparente; manter cor dos botões e do quadro. */
(function(){var st=document.createElement('style');st.id='transit-seccoes-transparentes';st.textContent='section,footer,#seccao-horarios,#perto-si{background:transparent!important;background-color:transparent!important}';document.head.appendChild(st);})();
/* Horários cinzento como imagem: ⭐ dentro da caixa de pesquisa. */
(function(){
'use strict';
function dentro(){
var linha=document.getElementById('linha');if(!linha)return;
var pai=linha.parentElement;if(!pai)return;
var caixa=document.getElementById('caixa-pesquisa-linha');
if(!caixa){
caixa=document.createElement('span');caixa.id='caixa-pesquisa-linha';
pai.insertBefore(caixa,linha);caixa.appendChild(linha);
}
caixa.style.position='relative';caixa.style.display='flex';caixa.style.flex='1 1 auto';caixa.style.minWidth='0';
linha.style.flex='1 1 auto';linha.style.minWidth='0';linha.style.paddingRight='58px';
linha.style.background='#f2f2f2';linha.style.color='#222';
var b=document.getElementById('favorito-estrela');
if(!b){
b=document.createElement('button');b.id='favorito-estrela';b.type='button';b.textContent='⭐';
b.title='Favorito';b.setAttribute('aria-label','Guardar linha como favorita');
b.addEventListener('click',function(){var o=document.getElementById('guardar');if(o)o.click();});
}
if(b.parentElement!==caixa)caixa.appendChild(b);
b.style.setProperty('display','inline-flex','important');
b.style.setProperty('visibility','visible','important');
b.style.setProperty('opacity','1','important');
b.style.position='absolute';b.style.right='6px';b.style.top='50%';b.style.transform='translateY(-50%)';
b.style.width='46px';b.style.height='42px';b.style.minWidth='46px';b.style.fontSize='22px';
b.style.alignItems='center';b.style.justifyContent='center';
b.style.background='linear-gradient(180deg,#5a5a5a,#444)';b.style.border='1px solid #888';b.style.borderRadius='12px';b.style.zIndex='5';
}
dentro();setInterval(dentro,700);
})();
/* Transparências, recortes e 3D em cinzento. */
(function(){var st=document.createElement('style');st.id='transit-transparencias-3d';st.textContent='section,footer,#seccao-horarios,#perto-si{background:rgba(90,90,90,.28)!important;backdrop-filter:blur(10px) saturate(1.15);-webkit-backdrop-filter:blur(10px) saturate(1.15);border:1px solid rgba(255,255,255,.45)!important;border-radius:22px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 -10px 22px rgba(0,0,0,.28),0 16px 34px rgba(0,0,0,.45)!important;clip-path:polygon(0 14px,14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px))}'
+'button,a.card{background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(90,90,90,.72) 48%,rgba(45,45,45,.82))!important;backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.55)!important;border-radius:16px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.7),inset 0 -8px 16px rgba(0,0,0,.35),0 7px 0 rgba(20,20,20,.75),0 16px 28px rgba(0,0,0,.5)!important;clip-path:polygon(0 10px,10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px))}'
+'button:active,a.card:active{transform:translateY(5px)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 2px 0 rgba(20,20,20,.75),0 8px 18px rgba(0,0,0,.5)!important}';document.head.appendChild(st);})();
/* Sem texto devlabio Transit (imagem fica); estrela sempre dentro da pesquisa. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-sem-titulo';
st.textContent='h1{display:none!important}'
+'#favorito-estrela{display:inline-flex!important;visibility:visible!important;opacity:1!important}';
document.head.appendChild(st);
function garantir(){
document.querySelectorAll('h1').forEach(function(h){if(/devlabio Transit/.test(h.textContent||''))h.style.display='none';});
var linha=document.getElementById('linha');if(!linha)return;
var caixa=document.getElementById('caixa-pesquisa-linha');
if(!caixa||!caixa.contains(linha))return;
var b=document.getElementById('favorito-estrela');
if(!b){
b=document.createElement('button');b.id='favorito-estrela';b.type='button';b.textContent='⭐';
b.title='Favorito';b.setAttribute('aria-label','Guardar linha como favorita');
b.addEventListener('click',function(){var o=document.getElementById('guardar');if(o)o.click();});
caixa.appendChild(b);
}
if(b.parentElement!==caixa)caixa.appendChild(b);
b.style.position='absolute';b.style.right='6px';b.style.top='50%';b.style.transform='translateY(-50%)';b.style.zIndex='9';
}
garantir();setInterval(garantir,500);
try{new MutationObserver(function(){garantir();}).observe(document.body,{childList:true,subtree:true});}catch(e){}
})();
/* Fundo preto, resto equilibrado em cinzentos transparentes 3D. */
(function(){var st=document.createElement('style');st.id='transit-fundo-preto';st.textContent='html,body{background:#000!important;color:#fff!important}main{background:transparent!important;color:#fff!important}';document.head.appendChild(st);})();
/* Sem seguir Waze; autocarros 3D a andar no mapa da zona. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-autocarros-3d-mapa';
st.textContent='.seguir-waze,#painel-waze,#autocarro-3d{display:none!important}'
+'body.seguir-autocarro .leaflet-container{transform:none!important}'
+'.carris-live,.carris-live2,.carris-live3,.so-este{transition:transform 3s linear!important}'
+'.carris-live>*,.carris-live2>*,.carris-live3>*,.so-este>*{filter:drop-shadow(0 10px 8px rgba(0,0,0,.65));animation:autocarroAndar 1.15s ease-in-out infinite alternate;transform-style:preserve-3d}'
+'@keyframes autocarroAndar{from{transform:perspective(240px) rotateY(-18deg) translateY(0) scale(1.08)}to{transform:perspective(240px) rotateY(18deg) translateY(-5px) scale(1.16)}}';
document.head.appendChild(st);
function limpar(){document.body.classList.remove('seguir-autocarro');document.querySelectorAll('.seguir-waze,#painel-waze,#autocarro-3d').forEach(function(el){el.remove();});}
limpar();setInterval(limpar,900);
})();
/* Confirmar número de autocarros visíveis no mapa. */
(function(){
'use strict';
var zoomFeito=false;
function contar(){
var mapaEl=document.querySelector('.leaflet-container');if(!mapaEl)return;
try{if(!zoomFeito&&window.mapa&&mapa.getZoom&&mapa.getZoom()<11){mapa.setView(mapa.getCenter(),12);zoomFeito=true;}}catch(e){}
var caixa=document.getElementById('contador-autocarros');
if(!caixa){caixa=document.createElement('div');caixa.id='contador-autocarros';document.body.appendChild(caixa);}
var r=mapaEl.getBoundingClientRect();
var n=0;
document.querySelectorAll('.carris-live,.carris-live2,.carris-live3,.so-este').forEach(function(el){
var b=el.getBoundingClientRect();
if(b.width>0&&b.right>r.left&&b.left<r.right&&b.bottom>r.top&&b.top<r.bottom)n++;
});
caixa.textContent='🚌 '+n+' autocarros visíveis no mapa';
caixa.style.position='fixed';caixa.style.left='50%';caixa.style.bottom='14px';caixa.style.transform='translateX(-50%)';
caixa.style.zIndex='10003';caixa.style.background='rgba(40,40,40,.88)';caixa.style.color='#fff';
caixa.style.padding='10px 16px';caixa.style.border='1px solid rgba(255,255,255,.55)';caixa.style.borderRadius='999px';
caixa.style.fontWeight='900';caixa.style.boxShadow='0 12px 28px rgba(0,0,0,.55)';caixa.style.pointerEvents='none';
}
contar();setInterval(contar,2000);
})();
/* Paragens nome no hover; autocarros/elétricos com imagem e número. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-hover-numeros';
st.textContent='.paragem-mapa,.carris-live,.carris-live2,.carris-live3,.so-este{position:relative}'
+'.paragem-mapa:hover::after,.carris-live:hover::after,.carris-live2:hover::after,.carris-live3:hover::after,.so-este:hover::after{content:attr(data-nome);position:absolute;left:50%;bottom:110%;transform:translateX(-50%);background:rgba(20,20,20,.94);color:#fff;padding:6px 10px;border:1px solid rgba(255,255,255,.6);border-radius:10px;font-size:13px;font-weight:800;white-space:nowrap;z-index:9999;pointer-events:none;box-shadow:0 10px 24px rgba(0,0,0,.55)}'
+'.numero-veiculo{display:inline-block;margin-left:3px;background:#fff;color:#111;border-radius:999px;padding:1px 6px;font-size:12px;font-weight:900;line-height:1.25;box-shadow:0 3px 8px rgba(0,0,0,.5)}';
document.head.appendChild(st);
function aplicar(){
document.querySelectorAll('.paragem-mapa').forEach(function(el){
var nome=el.getAttribute('title')||el.dataset.nome||'';
if(nome){el.dataset.nome='🚏 '+nome;el.title=nome;}
});
document.querySelectorAll('.carris-live,.carris-live2,.carris-live3,.so-este').forEach(function(el){
var texto=((el.getAttribute('title')||'')+' '+(el.getAttribute('aria-label')||'')+' '+(el.textContent||'')).trim();
var m=texto.match(/\b(\d{2,4}[A-Z]?)\b/);
var eletrico=/elétrico|eletrico|tram|28E|15E|12E|18E|24E|25E/i.test(texto);
var nome=(eletrico?'🚋 Elétrico ':'🚌 Autocarro ')+(m?m[1]:'');
el.dataset.nome=nome;el.title=nome;
var alvo=el.querySelector('button,span,div')||el;
if(m&&!el.querySelector('.numero-veiculo')){
var badge=document.createElement('span');badge.className='numero-veiculo';
badge.textContent=(eletrico?'🚋':'🚌')+' '+m[1];alvo.appendChild(badge);
}
});
}
aplicar();setInterval(aplicar,1500);
})();
/* Horários: lupa fixa, sem mexer. */
(function(){
'use strict';
function fixar(){
var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.getAttribute('aria-label')||'')==='ver horários';});
if(!lupa)return;
var pai=lupa.parentElement;
if(pai){pai.style.display='flex';pai.style.gap='8px';pai.style.alignItems='stretch';pai.style.minHeight='58px';}
lupa.style.setProperty('flex','0 0 58px','important');
lupa.style.setProperty('width','58px','important');
lupa.style.setProperty('min-width','58px','important');
lupa.style.setProperty('height','58px','important');
lupa.style.setProperty('transform','none','important');
lupa.style.setProperty('transition','none','important');
lupa.style.position='relative';lupa.style.order='3';
var caixa=document.getElementById('caixa-pesquisa-linha');
if(caixa){caixa.style.order='1';caixa.style.flex='1 1 auto';caixa.style.minWidth='0';}
var estrela=document.getElementById('favorito-estrela');
if(estrela&&caixa&&estrela.parentElement!==caixa)caixa.appendChild(estrela);
}
fixar();setInterval(fixar,700);
})();
/* Ordem Horários: pesquisa, lupa fora botão próprio, favorito. */
(function(){
'use strict';
function ordem(){
var linha=document.getElementById('linha');
var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.getAttribute('aria-label')||'')==='ver horários';});
var estrela=document.getElementById('favorito-estrela');
if(!linha||!lupa)return;
var caixa=document.getElementById('caixa-pesquisa-linha');
var pai=(caixa&&caixa.parentElement)||linha.parentElement;
if(!pai)return;
pai.style.display='flex';pai.style.gap='8px';pai.style.alignItems='stretch';pai.style.minHeight='58px';
if(caixa){caixa.style.order='1';caixa.style.flex='1 1 auto';caixa.style.minWidth='0';}
linha.style.paddingRight='14px';
if(lupa.parentElement!==pai)pai.appendChild(lupa);
lupa.style.order='2';lupa.style.setProperty('flex','0 0 58px','important');lupa.style.setProperty('width','58px','important');lupa.style.setProperty('height','58px','important');lupa.style.setProperty('transform','none','important');lupa.style.setProperty('transition','none','important');
if(!estrela){
estrela=document.createElement('button');estrela.id='favorito-estrela';estrela.type='button';estrela.textContent='⭐';
estrela.title='Favorito';estrela.setAttribute('aria-label','Guardar linha como favorita');
estrela.addEventListener('click',function(){var o=document.getElementById('guardar');if(o)o.click();});
}
if(estrela.parentElement!==pai||estrela.previousElementSibling!==lupa)pai.appendChild(estrela);
estrela.style.order='3';estrela.style.position='relative';estrela.style.right='auto';estrela.style.top='auto';estrela.style.transform='none';
estrela.style.setProperty('display','inline-flex','important');estrela.style.setProperty('visibility','visible','important');estrela.style.setProperty('opacity','1','important');
estrela.style.flex='0 0 58px';estrela.style.width='58px';estrela.style.minWidth='58px';estrela.style.height='58px';estrela.style.fontSize='22px';
estrela.style.alignItems='center';estrela.style.justifyContent='center';
}
ordem();setInterval(ordem,700);
})();
/* Autocarros 3D visíveis na zona do mapa; contador só camada atual. */
(function(){
'use strict';
var st=document.createElement('style');st.id='transit-autocarros-visiveis';
st.textContent='.leaflet-marker-icon.carris-live3{display:block!important;visibility:visible!important;opacity:1!important}'
+'.leaflet-marker-icon.carris-live,.leaflet-marker-icon.carris-live2{display:none!important}';
document.head.appendChild(st);
function contar(){
var mapaEl=document.querySelector('.leaflet-container');var caixa=document.getElementById('contador-autocarros');
if(!mapaEl||!caixa)return;
var r=mapaEl.getBoundingClientRect();var n=0;
document.querySelectorAll('.carris-live3').forEach(function(el){var b=el.getBoundingClientRect();if(b.width>0&&b.right>r.left&&b.left<r.right&&b.bottom>r.top&&b.top<r.bottom)n++;});
caixa.textContent='🚌 '+n+' autocarros visíveis no mapa';
}
contar();setInterval(contar,1000);
})();
/* Remover velocímetros km/h do mapa. */
(function(){var st=document.createElement('style');st.id='transit-sem-velocimetros';st.textContent='.velocimetro,#painel-waze{display:none!important}';document.head.appendChild(st);function limpar(){document.querySelectorAll('.velocimetro,#painel-waze').forEach(function(el){el.remove();});}limpar();setInterval(limpar,700);})();
/* Autocarros ao vivo 3D na zona, se a camada principal não mostrar. */
(function(){
'use strict';
var grupo=null,marcadores={};
function distKm(a,b,c,d){var x=(c-a)*111,y=(d-b)*85;return Math.sqrt(x*x+y*y);}
function desenhar(){
try{
if(!window.mapa||!window.L)return;
if(document.querySelectorAll('.carris-live3').length>5&&!grupo)return;
var centro=mapa.getCenter();
fetch('https://api.carrismetropolitana.pt/v2/vehicles').then(function(r){return r.json();}).then(function(dados){
var lista=Array.isArray(dados)?dados:(dados.vehicles||dados.data||[]);
if(!grupo)grupo=L.layerGroup().addTo(mapa);
var vistos={};var conta=0;
lista.forEach(function(v){
var lat=parseFloat(v.lat||v.latitude),lon=parseFloat(v.lon||v.lng||v.longitude);
if(!isFinite(lat)||!isFinite(lon))return;
if(distKm(centro.lat,centro.lng,lat,lon)>18||conta>=250)return;
conta++;
var id=String(v.id||v.vehicle_id||(v.line_id+'-'+lat+'-'+lon));vistos[id]=1;
var linha=v.line_id||v.route_id||'';
var destino=v.headsign||v.destination||'';
var eletrico=/^(12|15|18|24|25|28)E$/i.test(String(linha));
var icone=L.divIcon({className:'carris-live3',html:'<button type="button" title="'+(eletrico?'Elétrico':'Autocarro')+' '+linha+'" aria-label="'+(eletrico?'Elétrico':'Autocarro')+' '+linha+'">'+(eletrico?'🚋':'🚌')+'<span class="numero-veiculo">'+linha+'</span></button>',iconSize:[54,34],iconAnchor:[27,17]});
if(marcadores[id]){marcadores[id].setLatLng([lat,lon]);marcadores[id].setIcon(icone);}
else{marcadores[id]=L.marker([lat,lon],{icon:icone}).addTo(grupo);}
marcadores[id].bindPopup('<b>'+(eletrico?'🚋 Elétrico':'🚌 Autocarro')+' '+linha+'</b>'+(destino?'<br>→ '+destino:''));
});
Object.keys(marcadores).forEach(function(id){if(!vistos[id]){grupo.removeLayer(marcadores[id]);delete marcadores[id];}});
}).catch(function(){});
}catch(e){}
}
setTimeout(desenhar,6000);setInterval(desenhar,30000);
})();
/* Autocarros ao vivo 3D zona (mapa global). */
(function(){
'use strict';
var grupo=null,marcadores={};
function distKm(a,b,c,d){var x=(c-a)*111,y=(d-b)*85;return Math.sqrt(x*x+y*y);}
function desenhar(){
try{
var m=(typeof mapa!=='undefined')?mapa:null;
if(!m||typeof L==='undefined')return;
if(document.querySelectorAll('.carris-live3').length>5&&!grupo)return;
var centro=m.getCenter();
fetch('https://api.carrismetropolitana.pt/v2/vehicles').then(function(r){return r.json();}).then(function(dados){
var lista=Array.isArray(dados)?dados:(dados.vehicles||dados.data||[]);
if(!grupo)grupo=L.layerGroup().addTo(m);
var vistos={},conta=0;
lista.forEach(function(v){
var lat=parseFloat(v.lat||v.latitude),lon=parseFloat(v.lon||v.lng||v.longitude);
if(!isFinite(lat)||!isFinite(lon)||distKm(centro.lat,centro.lng,lat,lon)>18||conta>=250)return;
conta++;var id=String(v.id||v.vehicle_id||(v.line_id+'-'+lat+'-'+lon));vistos[id]=1;
var linha=v.line_id||v.route_id||'',destino=v.headsign||v.destination||'';
var eletrico=/^(12|15|18|24|25|28)E$/i.test(String(linha));
var icone=L.divIcon({className:'carris-live3',html:'<button type="button" title="'+(eletrico?'Elétrico':'Autocarro')+' '+linha+'" aria-label="'+(eletrico?'Elétrico':'Autocarro')+' '+linha+'">'+(eletrico?'🚋':'🚌')+'<span class="numero-veiculo">'+linha+'</span></button>',iconSize:[54,34],iconAnchor:[27,17]});
if(marcadores[id]){marcadores[id].setLatLng([lat,lon]);marcadores[id].setIcon(icone);}
else marcadores[id]=L.marker([lat,lon],{icon:icone}).addTo(grupo);
marcadores[id].bindPopup('<b>'+(eletrico?'🚋 Elétrico':'🚌 Autocarro')+' '+linha+'</b>'+(destino?'<br>→ '+destino:''));
});
Object.keys(marcadores).forEach(function(id){if(!vistos[id]){grupo.removeLayer(marcadores[id]);delete marcadores[id];}});
}).catch(function(){});
}catch(e){}
}
setTimeout(desenhar,4000);setInterval(desenhar,30000);
})();
/* Ordem final estável: pesquisa, lupa própria fixa, favorito. */
(function(){function ordem(){var linha=document.getElementById('linha');var lupa=Array.prototype.slice.call(document.querySelectorAll('button')).find(function(b){return (b.getAttribute('aria-label')||'')==='ver horários';});var estrela=document.getElementById('favorito-estrela');if(!linha||!lupa||!estrela)return;var caixa=document.getElementById('caixa-pesquisa-linha');var pai=(caixa&&caixa.parentElement)||linha.parentElement;if(!pai)return;document.querySelectorAll('#guardar').forEach(function(b){b.style.setProperty('display','none','important');});pai.style.display='flex';pai.style.gap='8px';pai.style.alignItems='stretch';if(caixa){caixa.style.order='1';caixa.style.flex='1 1 auto';caixa.style.minWidth='0';}linha.style.paddingRight='14px';if(lupa.parentElement!==pai)pai.appendChild(lupa);lupa.style.order='2';lupa.style.setProperty('flex','0 0 58px','important');lupa.style.setProperty('width','58px','important');lupa.style.setProperty('height','58px','important');lupa.style.setProperty('transform','none','important');lupa.style.setProperty('transition','none','important');if(estrela.parentElement!==pai||estrela.previousElementSibling!==lupa)pai.appendChild(estrela);estrela.style.order='3';estrela.style.position='relative';estrela.style.right='auto';estrela.style.top='auto';estrela.style.transform='none';estrela.style.setProperty('display','inline-flex','important');estrela.style.flex='0 0 58px';estrela.style.width='58px';estrela.style.height='58px';}ordem();setInterval(ordem,200);})();


/* Linha: máximo 4 caracteres, campo encolhido. */(function(){function aplicar(){var i=document.getElementById('linha');if(!i)return;i.maxLength=4;i.setAttribute('maxlength','4');i.setAttribute('size','4');i.placeholder='Linha (2730)';if(i.value.length>4)i.value=i.value.slice(0,4);i.style.setProperty('width','150px','important');i.style.setProperty('max-width','150px','important');i.style.setProperty('flex','0 0 150px','important');i.style.setProperty('text-align','center','important');var c=document.getElementById('caixa-pesquisa-linha');if(c){c.style.setProperty('width','150px','important');c.style.setProperty('max-width','150px','important');c.style.setProperty('flex','0 0 150px','important');}if(!i.dataset.max4){i.dataset.max4='1';i.addEventListener('input',function(){if(i.value.length>4)i.value=i.value.slice(0,4);});}}aplicar();setInterval(aplicar,300);})();

/* Fila Horários final: campo curto (máx. 4), lupa, favorito ⭐. */(function(){function fila(){var i=document.getElementById('linha');if(!i)return;var lupa=document.querySelector('button[aria-label="ver horários"]');if(!lupa)return;var caixa=document.getElementById('caixa-pesquisa-linha')||i;var estrela=document.getElementById('favorito-estrela');if(!estrela){estrela=document.createElement('button');estrela.id='favorito-estrela';estrela.type='button';estrela.textContent='⭐';estrela.title='Guardar linha favorita';estrela.setAttribute('aria-label','Guardar linha favorita');estrela.addEventListener('click',function(){var g=document.getElementById('guardar');if(g){g.click();return;}var v=(i.value||'').trim().slice(0,4);if(!v)return;try{var f=JSON.parse(localStorage.getItem('devlabio-transit-favoritos')||'[]');var p=f.indexOf(v);if(p>=0)f.splice(p,1);else f.push(v);localStorage.setItem('devlabio-transit-favoritos',JSON.stringify(f));}catch(e){}});}var pai=lupa.parentElement;if(!pai)return;pai.style.setProperty('display','flex','important');pai.style.setProperty('align-items','center','important');pai.style.setProperty('gap','10px','important');pai.style.setProperty('flex-wrap','nowrap','important');[caixa,lupa,estrela].forEach(function(el){if(el.parentElement!==pai)pai.appendChild(el);});if(pai.children[0]!==caixa||pai.children[1]!==lupa||pai.children[2]!==estrela){pai.appendChild(caixa);pai.appendChild(lupa);pai.appendChild(estrela);}i.maxLength=4;if(i.value.length>4)i.value=i.value.slice(0,4);[caixa,i].forEach(function(el){el.style.setProperty('width','150px','important');el.style.setProperty('max-width','150px','important');el.style.setProperty('flex','0 0 150px','important');});caixa.style.setProperty('order','1','important');[lupa,estrela].forEach(function(b,idx){b.style.setProperty('position','static','important');b.style.setProperty('transform','none','important');b.style.setProperty('transition','none','important');b.style.setProperty('width','58px','important');b.style.setProperty('height','58px','important');b.style.setProperty('flex','0 0 58px','important');b.style.setProperty('order',String(idx+2),'important');b.style.setProperty('display','flex','important');b.style.setProperty('align-items','center','important');b.style.setProperty('justify-content','center','important');b.style.setProperty('visibility','visible','important');b.style.setProperty('opacity','1','important');});var g=document.getElementById('guardar');if(g&&g!==estrela)g.style.setProperty('display','none','important');}fila();setInterval(fila,250);})();

/* Autocarros API corrigido: camada nova sempre visível + contador real. */(function(){var st=document.createElement('style');st.textContent='.carris-live4{display:block!important;visibility:visible!important;opacity:1!important;background:transparent!important;border:0!important}.carris-live,.carris-live2,.carris-live3{display:none!important}.veiculo4{display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 6px 6px rgba(0,0,0,.55));animation:flutuar4 1.6s ease-in-out infinite alternate}@keyframes flutuar4{from{transform:translateY(0) rotateY(-8deg)}to{transform:translateY(-4px) rotateY(8deg)}}.veiculo4 .emoji{font-size:30px;line-height:1}.veiculo4 .num{background:#111;color:#fff;border:1px solid #fff;border-radius:999px;padding:1px 7px;font:700 12px system-ui}';document.head.appendChild(st);var grupo=null,marc={},totalApi=0;function contar(){var c=document.getElementById('contador-autocarros');if(!c)return;var m=(typeof mapa!=='undefined')?mapa:null;var n=0;if(m){var b=m.getBounds();Object.keys(marc).forEach(function(id){if(b.contains(marc[id].getLatLng()))n++;});}c.textContent='🚌 '+n+' autocarros visíveis no mapa · '+totalApi+' na API';}function desenhar(){try{var m=(typeof mapa!=='undefined')?mapa:null;if(!m||typeof L==='undefined')return;fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(dados){var lista=Array.isArray(dados)?dados:[];totalApi=lista.length;if(!grupo)grupo=L.layerGroup().addTo(m);var vistos={};lista.forEach(function(v){var lat=parseFloat(v.lat),lon=parseFloat(v.lon);if(!isFinite(lat)||!isFinite(lon))return;var id=String(v.id||(v.line_id+'-'+lat));vistos[id]=1;var linha=String(v.line_id||'');var el=/^(12|15|18|24|25|28)E$/i.test(linha);var ic=L.divIcon({className:'carris-live4',iconSize:[54,52],iconAnchor:[27,46],html:'<div class="veiculo4" title="'+(el?'🚋 Elétrico ':'🚌 Autocarro ')+linha+'"><span class="emoji">'+(el?'🚋':'🚌')+'</span><span class="num">'+linha+'</span></div>'});if(marc[id]){marc[id].setLatLng([lat,lon]);marc[id].setIcon(ic);}else marc[id]=L.marker([lat,lon],{icon:ic,zIndexOffset:1000}).addTo(grupo);marc[id].bindPopup('<b>'+(el?'🚋 Elétrico':'🚌 Autocarro')+' '+linha+'</b>');});Object.keys(marc).forEach(function(id){if(!vistos[id]){grupo.removeLayer(marc[id]);delete marc[id];}});contar();}).catch(function(e){var c=document.getElementById('contador-autocarros');if(c)c.textContent='🚌 API indisponível';});}catch(e){}}setTimeout(desenhar,1500);setInterval(desenhar,20000);setInterval(contar,2000);})();

/* Fila v2: campo curto, lupa única, favorito ⭐ (contentor certo). */(function(){function fila(){try{var i=document.getElementById('linha');if(!i)return;var lupas=Array.prototype.slice.call(document.querySelectorAll('button[aria-label="ver horários"]'));if(!lupas.length)return;var lupa=lupas[0];lupas.slice(1).forEach(function(b){b.style.setProperty('display','none','important');});var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;var pai=campo.parentElement;if(!pai)return;var estrela=document.getElementById('favorito-estrela');if(!estrela){estrela=document.createElement('button');estrela.id='favorito-estrela';estrela.type='button';estrela.textContent='⭐';estrela.title='Guardar linha favorita';estrela.setAttribute('aria-label','Guardar linha favorita');estrela.addEventListener('click',function(){var g=document.getElementById('guardar');if(g)g.click();});}pai.style.setProperty('display','flex','important');pai.style.setProperty('align-items','center','important');pai.style.setProperty('gap','10px','important');pai.style.setProperty('flex-wrap','nowrap','important');pai.appendChild(campo);pai.appendChild(lupa);pai.appendChild(estrela);i.maxLength=4;if(i.value.length>4)i.value=i.value.slice(0,4);[campo,i].forEach(function(el){el.style.setProperty('width','150px','important');el.style.setProperty('max-width','150px','important');el.style.setProperty('flex','0 0 150px','important');el.style.setProperty('position','static','important');});campo.style.setProperty('order','1','important');[lupa,estrela].forEach(function(b,idx){b.style.setProperty('position','static','important');b.style.setProperty('transform','none','important');b.style.setProperty('transition','none','important');b.style.setProperty('width','58px','important');b.style.setProperty('height','58px','important');b.style.setProperty('flex','0 0 58px','important');b.style.setProperty('order',String(idx+2),'important');b.style.setProperty('display','flex','important');b.style.setProperty('align-items','center','important');b.style.setProperty('justify-content','center','important');b.style.setProperty('visibility','visible','important');b.style.setProperty('opacity','1','important');b.style.setProperty('margin','0','important');});var g=document.getElementById('guardar');if(g)g.style.setProperty('display','none','important');}catch(e){}}fila();setInterval(fila,250);})();

/* Auditoria: sem duplicados, sem etiquetas de instalação, imagem sem texto. */(function(){function limpar(){try{var cs=document.querySelectorAll('#contador-autocarros');for(var k=1;k<cs.length;k++)cs[k].remove();document.querySelectorAll('a.card *').forEach(function(el){if(el.children.length===0&&/Abrir app instalada|instalar na Play/i.test(el.textContent||''))el.style.setProperty('display','none','important');});var img=document.querySelector('main img');if(img){var p=img.parentElement;if(p)p.style.setProperty('overflow','hidden','important');img.style.setProperty('width','180%','important');img.style.setProperty('max-width','none','important');img.style.setProperty('transform','translateX(-45%)','important');img.style.setProperty('transform-origin','left center','important');}document.querySelectorAll('h1').forEach(function(h){h.style.setProperty('display','none','important');});}catch(e){}}limpar();setInterval(limpar,1000);})();

/* Fila v3: estrela protegida do bloco que transforma botões em lupa. */(function(){function fila(){try{var i=document.getElementById('linha');if(!i)return;var estrela=document.getElementById('favorito-estrela');if(!estrela){estrela=document.createElement('button');estrela.id='favorito-estrela';estrela.type='button';estrela.addEventListener('click',function(){var g=document.getElementById('guardar');if(g)g.click();});}estrela.textContent='⭐';estrela.title='Guardar linha favorita';estrela.setAttribute('aria-label','Guardar linha favorita');var lupas=Array.prototype.slice.call(document.querySelectorAll('button[aria-label="ver horários"]')).filter(function(b){return b!==estrela;});if(!lupas.length)return;var lupa=lupas[0];lupas.slice(1).forEach(function(b){b.style.setProperty('display','none','important');});var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;var pai=campo.parentElement;if(!pai)return;pai.style.setProperty('display','flex','important');pai.style.setProperty('align-items','center','important');pai.style.setProperty('gap','10px','important');pai.style.setProperty('flex-wrap','nowrap','important');pai.appendChild(campo);pai.appendChild(lupa);pai.appendChild(estrela);i.maxLength=4;if(i.value.length>4)i.value=i.value.slice(0,4);[campo,i].forEach(function(el){el.style.setProperty('width','150px','important');el.style.setProperty('max-width','150px','important');el.style.setProperty('flex','0 0 150px','important');el.style.setProperty('position','static','important');});campo.style.setProperty('order','1','important');lupa.textContent='🔍';[lupa,estrela].forEach(function(b,idx){b.style.setProperty('position','static','important');b.style.setProperty('transform','none','important');b.style.setProperty('transition','none','important');b.style.setProperty('width','58px','important');b.style.setProperty('height','58px','important');b.style.setProperty('flex','0 0 58px','important');b.style.setProperty('order',String(idx+2),'important');b.style.setProperty('display','flex','important');b.style.setProperty('align-items','center','important');b.style.setProperty('justify-content','center','important');b.style.setProperty('visibility','visible','important');b.style.setProperty('opacity','1','important');b.style.setProperty('margin','0','important');b.style.setProperty('font-size','26px','important');});var g=document.getElementById('guardar');if(g)g.style.setProperty('display','none','important');}catch(e){}}fila();setInterval(fila,100);})();

/* Ajustes finais: fila junta, imagem sem texto, contador no canto e real. */(function(){var total=0;function buscar(){fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){total=Array.isArray(d)?d.length:0;}).catch(function(){});}buscar();setInterval(buscar,20000);function ajustar(){try{var i=document.getElementById('linha');if(i&&i.parentElement)i.parentElement.style.setProperty('justify-content','flex-start','important');var img=document.querySelector('main img');if(img){img.style.setProperty('width','210%','important');img.style.setProperty('transform','translateX(-53%)','important');}var c=document.getElementById('contador-autocarros');if(c){var m=(typeof mapa!=='undefined')?mapa:null;var n=0;if(m){var b=m.getBounds();document.querySelectorAll('.carris-live4').forEach(function(el){var r=el.getBoundingClientRect();var mr=m.getContainer().getBoundingClientRect();if(r.width&&r.left>=mr.left&&r.right<=mr.right&&r.top>=mr.top&&r.bottom<=mr.bottom)n++;});}c.textContent='🚌 '+n+' autocarros visíveis no mapa · '+total+' na API';c.style.setProperty('left','auto','important');c.style.setProperty('right','10px','important');c.style.setProperty('transform','none','important');c.style.setProperty('font-size','13px','important');}}catch(e){}}ajustar();setInterval(ajustar,300);})();

/* Autocarros v5: redesenha sempre; fila junta. */(function(){var st=document.createElement('style');st.textContent='.carris-live5{display:block!important;visibility:visible!important;opacity:1!important;background:transparent!important;border:0!important;z-index:9999!important}';document.head.appendChild(st);var grupo=null,marc={};function desenhar(){try{var m=(typeof mapa!=='undefined')?mapa:null;if(!m||typeof L==='undefined')return;if(!grupo||!m.hasLayer(grupo))grupo=L.layerGroup().addTo(m);fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(dados){var lista=Array.isArray(dados)?dados:[];var vistos={};lista.forEach(function(v){var lat=parseFloat(v.lat),lon=parseFloat(v.lon);if(!isFinite(lat)||!isFinite(lon))return;var id=String(v.id);vistos[id]=1;var linha=String(v.line_id||'');var el=/^(12|15|18|24|25|28)E$/i.test(linha);var ic=L.divIcon({className:'carris-live5',iconSize:[54,52],iconAnchor:[27,46],html:'<div class="veiculo4" title="'+(el?'🚋 Elétrico ':'🚌 Autocarro ')+linha+'"><span class="emoji">'+(el?'🚋':'🚌')+'</span><span class="num">'+linha+'</span></div>'});if(marc[id]&&grupo.hasLayer(marc[id])){marc[id].setLatLng([lat,lon]);marc[id].setIcon(ic);}else marc[id]=L.marker([lat,lon],{icon:ic,zIndexOffset:2000}).addTo(grupo);marc[id].bindPopup('<b>'+(el?'🚋 Elétrico':'🚌 Autocarro')+' '+linha+'</b>');});Object.keys(marc).forEach(function(id){if(!vistos[id]){try{grupo.removeLayer(marc[id]);}catch(e){}delete marc[id];}});}).catch(function(){});}catch(e){}}setTimeout(desenhar,1000);setInterval(desenhar,4000);function junta(){var e=document.getElementById('favorito-estrela');if(e&&e.parentElement)e.parentElement.style.setProperty('justify-content','flex-start','important');}setInterval(junta,300);})();

/* Contador conta marcadores v5. */(function(){var total=0;function buscar(){fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){total=Array.isArray(d)?d.length:0;}).catch(function(){});}buscar();setInterval(buscar,20000);function contar(){try{var c=document.getElementById('contador-autocarros');var m=(typeof mapa!=='undefined')?mapa:null;if(!c||!m)return;var mr=m.getContainer().getBoundingClientRect();var n=0;document.querySelectorAll('.carris-live5').forEach(function(el){var r=el.getBoundingClientRect();if(r.width&&r.left>=mr.left&&r.right<=mr.right&&r.top>=mr.top&&r.bottom<=mr.bottom)n++;});c.textContent='🚌 '+n+' autocarros visíveis no mapa · '+total+' na API';}catch(e){}}setInterval(contar,300);})();

/* Autocarros v6: círculos + número, contagem por limites do mapa. */(function(){var grupo=null,marc={},total=0;function desenhar(){try{var m=(typeof mapa!=='undefined')?mapa:null;if(!m||typeof L==='undefined')return;if(!grupo||!m.hasLayer(grupo))grupo=L.layerGroup().addTo(m);fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(dados){var lista=Array.isArray(dados)?dados:[];total=lista.length;var vistos={};lista.forEach(function(v){var lat=parseFloat(v.lat),lon=parseFloat(v.lon);if(!isFinite(lat)||!isFinite(lon))return;var id=String(v.id);vistos[id]=1;var linha=String(v.line_id||'');var el=/^(12|15|18|24|25|28)E$/i.test(linha);if(marc[id]&&grupo.hasLayer(marc[id]))marc[id].setLatLng([lat,lon]);else marc[id]=L.circleMarker([lat,lon],{radius:11,color:'#ffffff',weight:2,fillColor:el?'#ffcc00':'#00c853',fillOpacity:0.95}).addTo(grupo);marc[id].bindTooltip((el?'🚋 ':'🚌 ')+linha,{permanent:true,direction:'top',offset:[0,-12],className:'rotulo-veiculo'});marc[id].bindPopup('<b>'+(el?'🚋 Elétrico':'🚌 Autocarro')+' '+linha+'</b>');});Object.keys(marc).forEach(function(id){if(!vistos[id]){try{grupo.removeLayer(marc[id]);}catch(e){}delete marc[id];}});if(grupo.bringToFront)grupo.bringToFront();}).catch(function(){});}catch(e){}}function contar(){try{var c=document.getElementById('contador-autocarros');var m=(typeof mapa!=='undefined')?mapa:null;if(!c||!m)return;var b=m.getBounds();var n=0;Object.keys(marc).forEach(function(id){if(b.contains(marc[id].getLatLng()))n++;});c.textContent='🚌 '+n+' autocarros visíveis no mapa · '+total+' na API';}catch(e){}}setTimeout(desenhar,800);setInterval(desenhar,5000);setInterval(contar,300);})();

/* Linha junta: campo+lupa+favorito; contador canto esquerdo. */(function(){function fila(){try{var i=document.getElementById('linha');var estrela=document.getElementById('favorito-estrela');var lupa=document.querySelector('button[aria-label="ver horários"]');if(!i||!estrela||!lupa)return;var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;var wrap=document.getElementById('fila-linha-final');if(!wrap){wrap=document.createElement('div');wrap.id='fila-linha-final';campo.parentElement.insertBefore(wrap,campo);}wrap.style.cssText='display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:10px!important;flex-wrap:nowrap!important;width:100%!important';wrap.appendChild(campo);wrap.appendChild(lupa);wrap.appendChild(estrela);var c=document.getElementById('contador-autocarros');if(c){c.style.setProperty('left','10px','important');c.style.setProperty('right','auto','important');c.style.setProperty('transform','none','important');}}catch(e){}}fila();setInterval(fila,200);})();

/* Imagem topo altura fixa sem texto; contagem ao centro. */(function(){function ajustar(){try{var img=document.querySelector('main img');if(img){img.style.setProperty('width','100%','important');img.style.setProperty('height','190px','important');img.style.setProperty('object-fit','cover','important');img.style.setProperty('object-position','85% center','important');img.style.setProperty('transform','none','important');}var c=document.getElementById('contador-autocarros');if(c){c.style.setProperty('left','50%','important');c.style.setProperty('right','auto','important');c.style.setProperty('transform','translateX(-50%)','important');c.style.setProperty('text-align','center','important');}}catch(e){}}ajustar();setInterval(ajustar,100);})();

/* Estrela junta à lupa; imagem ampliada sem texto. */(function(){function ajustar(){try{var e=document.getElementById('favorito-estrela');if(e){e.style.setProperty('margin','0','important');e.style.setProperty('margin-left','0','important');if(e.parentElement)e.parentElement.style.setProperty('justify-content','flex-start','important');}var img=document.querySelector('main img');if(img){if(img.parentElement)img.parentElement.style.setProperty('overflow','hidden','important');img.style.setProperty('transform','scale(1.9)','important');img.style.setProperty('transform-origin','right center','important');}}catch(x){}}ajustar();setInterval(ajustar,100);})();

/* Estrela estática junto à lupa. */(function(){function ajustar(){try{var e=document.getElementById('favorito-estrela');if(!e)return;['position:static','left:auto','right:auto','float:none','transform:none','margin:0'].forEach(function(s){var p=s.split(':');e.style.setProperty(p[0],p[1],'important');});var w=document.getElementById('fila-linha-final');if(w){w.style.setProperty('justify-content','flex-start','important');w.appendChild(e);}}catch(x){}}ajustar();setInterval(ajustar,50);})();

/* Mensagem curta ao centro: X no mapa, Y a circular. */(function(){function msg(){try{var c=document.getElementById('contador-autocarros');if(!c)return;var m=(c.textContent||'').match(/(\d+)\D+(\d+)/);if(m)c.textContent='🚌 '+m[1]+' no mapa · '+m[2]+' a circular';c.style.setProperty('left','50%','important');c.style.setProperty('right','auto','important');c.style.setProperty('transform','translateX(-50%)','important');c.style.setProperty('text-align','center','important');}catch(e){}}msg();setInterval(msg,100);})();
/* Mensagem raio 1 km do centro do mapa. */(function(){var lista=[];function buscar(){fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){lista=Array.isArray(d)?d:[];}).catch(function(){});}buscar();setInterval(buscar,5000);function dist(a,b,c,d){var R=6371,p=Math.PI/180;var x=(c-a)*p,y=(d-b)*p;var h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*p)*Math.cos(c*p)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}function msg(){try{var c=document.getElementById('contador-autocarros');var m=(typeof mapa!=='undefined')?mapa:null;if(!c||!m)return;var centro=m.getCenter();var n=0;lista.forEach(function(v){var lat=parseFloat(v.lat),lon=parseFloat(v.lon);if(isFinite(lat)&&isFinite(lon)&&dist(centro.lat,centro.lng,lat,lon)<=1)n++;});c.textContent='🚌 '+n+' num raio de 1 km · '+lista.length+' a circular';c.style.setProperty('left','50%','important');c.style.setProperty('right','auto','important');c.style.setProperty('transform','translateX(-50%)','important');c.style.setProperty('text-align','center','important');}catch(e){}}setInterval(msg,300);})();

/* Limpar duplicados: só círculos v6, um rótulo por linha. */(function(){var st=document.createElement('style');st.textContent='.carris-live,.carris-live2,.carris-live3,.carris-live4,.carris-live5{display:none!important}';document.head.appendChild(st);function limpar(){try{document.querySelectorAll('.carris-live,.carris-live2,.carris-live3,.carris-live4,.carris-live5').forEach(function(el){el.remove();});var vistos={};document.querySelectorAll('.leaflet-tooltip').forEach(function(el){var t=(el.textContent||'').trim();if(vistos[t])el.remove();else vistos[t]=1;});var cs=document.querySelectorAll('#contador-autocarros');for(var k=1;k<cs.length;k++)cs[k].remove();var lupas=document.querySelectorAll('button[aria-label="ver horários"]');for(var j=1;j<lupas.length;j++)lupas[j].remove();}catch(e){}}limpar();setInterval(limpar,500);})();

/* Fila final: campo curto, lupa própria, favorito. */(function(){function fila(){try{var i=document.getElementById('linha');if(!i)return;var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;var wrap=document.getElementById('fila-linha-final');if(!wrap){wrap=document.createElement('div');wrap.id='fila-linha-final';campo.parentElement.insertBefore(wrap,campo);}var lupa=document.getElementById('lupa-linha-final');if(!lupa){lupa=document.createElement('button');lupa.id='lupa-linha-final';lupa.type='button';lupa.textContent='🔍';lupa.title='Ver horários';lupa.setAttribute('aria-label','Ver horários da linha');lupa.addEventListener('click',function(){var orig=document.querySelector('button[aria-label="ver horários"]');if(orig&&orig!==lupa)orig.click();i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));});}var estrela=document.getElementById('favorito-estrela');if(!estrela){estrela=document.createElement('button');estrela.id='favorito-estrela';estrela.type='button';estrela.addEventListener('click',function(){var g=document.getElementById('guardar');if(g)g.click();});}estrela.textContent='⭐';estrela.setAttribute('aria-label','Guardar linha favorita');wrap.style.cssText='display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:10px!important;flex-wrap:nowrap!important;width:100%!important';wrap.appendChild(campo);wrap.appendChild(lupa);wrap.appendChild(estrela);document.querySelectorAll('button[aria-label="ver horários"]').forEach(function(b){if(b!==lupa)b.style.setProperty('display','none','important');});[lupa,estrela].forEach(function(b){b.style.cssText='position:static!important;transform:none!important;width:58px!important;height:58px!important;flex:0 0 58px!important;margin:0!important;display:flex!important;align-items:center!important;justify-content:center!important;font-size:26px!important;visibility:visible!important;opacity:1!important';});i.maxLength=4;}catch(e){}}fila();setInterval(fila,100);})();

/* Contador único final; antigos escondidos. */(function(){var st=document.createElement('style');st.textContent='#contador-autocarros{display:none!important}#contador-final{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9999;background:rgba(20,20,20,.92);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:8px 16px;font:700 14px system-ui;text-align:center;white-space:nowrap}';document.head.appendChild(st);var lista=[];function buscar(){fetch('https://api.carrismetropolitana.pt/v2/vehicles',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){lista=Array.isArray(d)?d:[];}).catch(function(){});}buscar();setInterval(buscar,5000);function dist(a,b,c,d){var R=6371,p=Math.PI/180,x=(c-a)*p,y=(d-b)*p,h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*p)*Math.cos(c*p)*Math.sin(y/2)*Math.sin(y/2);return 2*R*Math.asin(Math.sqrt(h));}function msg(){try{document.querySelectorAll('#contador-autocarros').forEach(function(el){el.remove();});var c=document.getElementById('contador-final');if(!c){c=document.createElement('div');c.id='contador-final';document.body.appendChild(c);}var m=(typeof mapa!=='undefined')?mapa:null;var n=0;if(m){var centro=m.getCenter();lista.forEach(function(v){var lat=parseFloat(v.lat),lon=parseFloat(v.lon);if(isFinite(lat)&&isFinite(lon)&&dist(centro.lat,centro.lng,lat,lon)<=1)n++;});}c.textContent='🚌 '+n+' num raio de 1 km · '+lista.length+' a circular';}catch(e){}}msg();setInterval(msg,300);})();

/* Perto de si: só até 250 m, sem texto de metros, mesmo sítio. */(function(){function perto(){try{var secoes=Array.prototype.slice.call(document.querySelectorAll('section,div'));var caixa=null;for(var s=0;s<secoes.length;s++){var t=secoes[s].textContent||'';if(/Perto de si/.test(t)&&secoes[s].querySelector('button')){caixa=secoes[s];break;}}if(!caixa)return;caixa.querySelectorAll('h1,h2,h3').forEach(function(h){if(/Perto de si/.test(h.textContent)){h.textContent='Perto de si';h.style.setProperty('color','#fff','important');}});caixa.querySelectorAll('button,a,li').forEach(function(el){var txt=el.textContent||'';var m=txt.match(/(\d+(?:[.,]\d+)?)\s*(km|m)\b/i);if(m){var metros=parseFloat(m[1].replace(',','.'))*(m[2].toLowerCase()==='km'?1000:1);if(metros>250)el.style.setProperty('display','none','important');}});var walker=document.createTreeWalker(caixa,NodeFilter.SHOW_TEXT);var nos=[];while(walker.nextNode())nos.push(walker.currentNode);nos.forEach(function(n){n.nodeValue=n.nodeValue.replace(/\s*·?\s*\d+(?:[.,]\d+)?\s*(km|m)\b/gi,'').replace(/\s{2,}/g,' ');});}catch(e){}}perto();setInterval(perto,500);})();

/* Horários: uma lupa fixa, ordem campo-lupa-favorito. */(function(){function fila(){try{var i=document.getElementById('linha');var lupa=document.getElementById('lupa-linha-final');var estrela=document.getElementById('favorito-estrela');var wrap=document.getElementById('fila-linha-final');if(!i||!lupa||!estrela||!wrap)return;var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;wrap.appendChild(campo);wrap.appendChild(lupa);wrap.appendChild(estrela);campo.style.setProperty('order','1','important');lupa.style.setProperty('order','2','important');estrela.style.setProperty('order','3','important');wrap.style.setProperty('justify-content','flex-start','important');document.querySelectorAll('button').forEach(function(b){if(b!==lupa&&b!==estrela&&/ver horários/i.test(b.getAttribute('aria-label')||''))b.remove();});lupa.textContent='🔍';estrela.textContent='⭐';}catch(e){}}fila();setInterval(fila,50);})();

/* Sem duplicados: uma lupa, um rótulo por linha. */(function(){function limpar(){try{var lupa=document.getElementById('lupa-linha-final');document.querySelectorAll('button').forEach(function(b){var t=(b.textContent||'').trim();if(b!==lupa&&(t==='🔍'||/ver horários/i.test(b.getAttribute('aria-label')||'')))b.remove();});var vistos={};document.querySelectorAll('.leaflet-tooltip').forEach(function(el){var t=(el.textContent||'').trim();if(vistos[t])el.remove();else vistos[t]=1;});}catch(e){}}limpar();setInterval(limpar,100);})();

/* Grelha fixa: campo, lupa, favorito. */(function(){function fila(){try{var w=document.getElementById('fila-linha-final');var i=document.getElementById('linha');var lupa=document.getElementById('lupa-linha-final');var estrela=document.getElementById('favorito-estrela');if(!w||!i||!lupa||!estrela)return;var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;w.style.cssText='display:grid!important;grid-template-columns:150px 58px 58px!important;gap:10px!important;align-items:center!important;justify-content:start!important;width:100%!important';w.appendChild(campo);w.appendChild(lupa);w.appendChild(estrela);campo.style.setProperty('grid-column','1','important');lupa.style.setProperty('grid-column','2','important');estrela.style.setProperty('grid-column','3','important');[campo,lupa,estrela].forEach(function(el){el.style.setProperty('position','static','important');el.style.setProperty('transform','none','important');el.style.setProperty('margin','0','important');});}catch(e){}}fila();setInterval(fila,50);})();

/* Banner título reposto; Horários alinhados campo a crescer. */(function(){function ajustar(){try{var img=document.querySelector('main img');if(img){img.style.setProperty('width','100%','important');img.style.setProperty('height','auto','important');img.style.setProperty('max-width','100%','important');img.style.setProperty('object-fit','contain','important');img.style.setProperty('object-position','center','important');img.style.setProperty('transform','none','important');}document.querySelectorAll('h1').forEach(function(h){h.style.setProperty('display','block','important');h.style.setProperty('visibility','visible','important');h.style.setProperty('opacity','1','important');});var w=document.getElementById('fila-linha-final');var i=document.getElementById('linha');var lupa=document.getElementById('lupa-linha-final');var estrela=document.getElementById('favorito-estrela');if(w&&i&&lupa&&estrela){var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;w.style.cssText='display:grid!important;grid-template-columns:minmax(180px,1fr) 58px 58px!important;gap:10px!important;align-items:center!important;justify-content:stretch!important;width:100%!important';w.appendChild(campo);w.appendChild(lupa);w.appendChild(estrela);campo.style.setProperty('grid-column','1','important');lupa.style.setProperty('grid-column','2','important');estrela.style.setProperty('grid-column','3','important');[campo,i].forEach(function(el){el.style.setProperty('width','100%','important');el.style.setProperty('max-width','none','important');el.style.setProperty('flex','1 1 auto','important');});[campo,lupa,estrela].forEach(function(el){el.style.setProperty('position','static','important');el.style.setProperty('transform','none','important');el.style.setProperty('margin','0','important');});i.maxLength=4;}}catch(e){}}ajustar();setInterval(ajustar,50);})();
/* Parar efeito mexer; proteger erros. */(function(){var st=document.createElement('style');st.textContent='#fila-linha-final,#fila-linha-final *,#contador-final,main img,h1{animation:none!important;transition:none!important}';document.head.appendChild(st);window.addEventListener('error',function(e){try{var c=document.getElementById('contador-final');if(c&&!c.textContent)c.textContent='🚌 a atualizar…';}catch(x){}});})();

/* Anti-piscar final: sem duplicação, layout estável. */(function(){var st=document.createElement('style');st.textContent='main *,#contador-final{animation:none!important;transition:none!important}.carris-live,.carris-live2,.carris-live3,.carris-live4,.carris-live5,#contador-autocarros{display:none!important}';document.head.appendChild(st);function fixo(){try{var w=document.getElementById('fila-linha-final');var i=document.getElementById('linha');var lupa=document.getElementById('lupa-linha-final');var estrela=document.getElementById('favorito-estrela');if(w&&i&&lupa&&estrela){var caixa=document.getElementById('caixa-pesquisa-linha');var campo=(caixa&&caixa.contains(i))?caixa:i;if(w.children[0]!==campo||w.children[1]!==lupa||w.children[2]!==estrela){w.appendChild(campo);w.appendChild(lupa);w.appendChild(estrela);}w.style.cssText='display:grid!important;grid-template-columns:minmax(180px,1fr) 58px 58px!important;gap:10px!important;align-items:center!important;width:100%!important';campo.style.setProperty('grid-column','1','important');lupa.style.setProperty('grid-column','2','important');estrela.style.setProperty('grid-column','3','important');}document.querySelectorAll('button').forEach(function(b){var t=(b.textContent||'').trim();if(b!==lupa&&(t==='🔍'||/ver horários/i.test(b.getAttribute('aria-label')||'')))b.remove();});var vistos={};document.querySelectorAll('.leaflet-tooltip').forEach(function(el){var t=(el.textContent||'').trim();if(vistos[t])el.remove();else vistos[t]=1;});var img=document.querySelector('main img');if(img){img.style.setProperty('transform','none','important');img.style.setProperty('width','100%','important');img.style.setProperty('height','auto','important');}}catch(e){}}fixo();setInterval(fixo,16);})();

/* Telemóvel sem duplicação nem piscar. */(function(){var st=document.createElement('style');st.textContent='@media(max-width:700px){#fila-linha-final{grid-template-columns:minmax(0,1fr) 52px 52px!important;gap:8px!important}#lupa-linha-final,#favorito-estrela{width:52px!important;height:52px!important;flex-basis:52px!important}#contador-final{max-width:92vw!important;font-size:13px!important;white-space:normal!important;text-align:center!important}main img{width:100%!important;height:auto!important}}';document.head.appendChild(st);})();

/* Causas piscar telemóvel: conter repintura e reservar espaço. */(function(){var st=document.createElement('style');st.textContent='html,body{overflow-x:hidden!important;background:#000!important}main img{aspect-ratio:16/7!important;object-fit:cover!important;background:#000!important}#fila-linha-final,#contador-final{contain:layout paint!important;backface-visibility:hidden!important}*{scrollbar-gutter:stable}';document.head.appendChild(st);var img=document.querySelector('main img');if(img){img.loading='eager';img.decoding='sync';if(img.decode)img.decode().catch(function(){});}})();

/* Horários botões alinhados: mesma altura e centro. */(function(){var st=document.createElement('style');st.textContent='#fila-linha-final{align-items:center!important}#fila-linha-final>*{align-self:center!important;height:58px!important;min-height:58px!important;max-height:58px!important;box-sizing:border-box!important}#linha{height:58px!important;box-sizing:border-box!important}@media(max-width:700px){#fila-linha-final>*{height:52px!important;min-height:52px!important;max-height:52px!important}#linha{height:52px!important}}';document.head.appendChild(st);})();

/* Tirar Horários. */(function(){var st=document.createElement('style');st.textContent='#seccao-horarios{display:none!important}';document.head.appendChild(st);function tirar(){try{var s=document.getElementById('seccao-horarios');if(s)s.remove();document.querySelectorAll('section').forEach(function(el){var h=el.querySelector('h1,h2,h3');if(h&&/Horários/.test(h.textContent))el.remove();});}catch(e){}}tirar();setInterval(tirar,500);})();

/* Remover banner para testar piscar. */(function(){var st=document.createElement('style');st.textContent='main img{display:none!important}';document.head.appendChild(st);function tirar(){var img=document.querySelector('main img');if(img)img.remove();}tirar();setInterval(tirar,500);})();
/* Remover greves para testar piscar. */(function(){function tirar(){try{document.querySelectorAll('section,div').forEach(function(el){if(el.children.length<8&&/Avisos de greve/i.test(el.textContent||'')&&!/Para onde vai|Favoritos/i.test(el.textContent||'')){el.style.display='none';}});}catch(e){}}tirar();setInterval(tirar,800);})();
/* Remover greves corrigido. */(function(){function tirar(){try{document.querySelectorAll('section,div').forEach(function(el){var t=el.textContent||'';if(el.children.length<8&&/Greves:/.test(t)&&!/Partilhar|Para onde vai|Favoritos|devlabio Transit/.test(t)){el.style.display='none';}});}catch(e){}}tirar();setInterval(tirar,800);})();
/* Remover greves prioridade. */(function(){function tirar(){try{document.querySelectorAll('main *').forEach(function(el){var t=(el.textContent||'').trim();if(t.length<220&&/Greves:/.test(t)&&!/Partilhar|Para onde vai|devlabio Transit/.test(t)&&el.style){el.style.setProperty('display','none','important');}});}catch(e){}}tirar();setInterval(tirar,300);})();
