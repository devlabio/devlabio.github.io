/* Transit: botoes simbolos e contador curto dentro do mapa; Para onde vai a seguir; ordem e nome paragem; tema/cores intactos. */
(function(){
var sim={'Normal':'🗺️','Satélite':'🛰️','Trânsito':'🚦'};
function titulo(re){var hs=document.querySelectorAll('h2');for(var i=0;i<hs.length;i++)if(re.test(hs[i].textContent))return hs[i];return null;}
function seccao(re){var h=titulo(re);return h?(h.closest('section')||h.parentElement):null;}
function depois(a,b){return a&&b&&!!(a.compareDocumentPosition(b)&4);}
function f(){
try{
var mapaEl=document.getElementById('mapa');if(!mapaEl)return;
mapaEl.style.position='relative';
/* logo, aviso, botoes topo: so tamanho */
var img=document.querySelector('img[alt="devlabio Transit"]');
if(img){img.style.height='72px';img.style.width='100%';img.style.objectFit='cover';img.style.objectPosition='left center';}
document.querySelectorAll('div,p,span').forEach(function(e){if(e.children.length===0&&/greve/i.test(e.textContent)){e.style.fontSize='13px';e.style.lineHeight='1.3';}});
document.querySelectorAll('button').forEach(function(b){var t=b.textContent.trim();if(/Instalar aplicativo/.test(t))b.textContent='Instalar';if(/^(Instalar|🔗 Partilhar|💡 Sugestões)$/.test(b.textContent.trim())){b.style.padding='6px 10px';b.style.fontSize='13px';}});
/* botoes tipo mapa: pequenos, so simbolos, dentro do mapa */
var btns=[].slice.call(document.querySelectorAll('[data-camada],#btn-transito'));
if(btns.length){var grupo=btns[0].parentElement;
btns.forEach(function(b){var t=b.dataset.camada=='satelite'?'Satélite':(b.dataset.camada=='transito'||b.id=='btn-transito')?'Trânsito':'Normal';b.title=t;b.setAttribute('aria-label',t);if(b.textContent.trim()!==sim[t])b.textContent=sim[t];b.style.width='34px';b.style.height='34px';b.style.minWidth='34px';b.style.padding='0';b.style.fontSize='17px';b.style.lineHeight='1';if(!b.dataset.mapaStop){b.dataset.mapaStop='1';['pointerdown','touchstart','mousedown','dblclick'].forEach(function(ev){b.addEventListener(ev,function(e){e.stopPropagation();},{passive:true});});}});
if(grupo&&grupo.parentElement!==mapaEl){grupo.style.position='absolute';grupo.style.top='8px';grupo.style.right='8px';grupo.style.zIndex='1000';grupo.style.display='flex';grupo.style.gap='4px';grupo.style.margin='0';grupo.style.pointerEvents='auto';mapaEl.appendChild(grupo);}}
/* contador curto dentro do mapa, inferior centro */
var els=document.querySelectorAll('div,span,p'),alvo=null;
for(var i=0;i<els.length;i++){var tx=els[i].textContent.trim();if(/num raio/.test(tx)&&/a circular/.test(tx)&&tx.length<70&&(!alvo||tx.length<alvo.textContent.trim().length))alvo=els[i];}
if(alvo){if(alvo.children.length===0){var curto=alvo.textContent.replace(/num raio de 1 km/,'num raio 1 km').replace(/\s+/g,' ').trim();if(alvo.textContent.trim()!==curto)alvo.textContent=curto;}
alvo.style.position='absolute';alvo.style.bottom='8px';alvo.style.left='50%';alvo.style.transform='translateX(-50%)';alvo.style.zIndex='1000';alvo.style.pointerEvents='none';alvo.style.whiteSpace='nowrap';alvo.style.fontSize='12px';alvo.style.padding='4px 10px';alvo.style.borderRadius='999px';alvo.style.margin='0';if(alvo.parentElement!==mapaEl)mapaEl.appendChild(alvo);}
/* Para onde vai a seguir ao mapa: extrair titulo+formulario da seccao do mapa */
var destino=mapaEl.closest('section');
var paraCaixa=document.getElementById('para-caixa');
if(!paraCaixa&&destino){var h=titulo(/Para onde vai/);if(h&&destino.contains(h)){paraCaixa=document.createElement('section');paraCaixa.id='para-caixa';paraCaixa.className=destino.className;var linha=h.nextElementSibling;paraCaixa.appendChild(h);if(linha&&!linha.contains(mapaEl))paraCaixa.appendChild(linha);var estado=document.getElementById('estado');if(estado)paraCaixa.appendChild(estado);var res=document.getElementById('resultado-rota');if(res)paraCaixa.appendChild(res);destino.parentElement.insertBefore(paraCaixa,destino.nextSibling);}}
/* nome paragem sempre visivel */
var lista=document.getElementById('perto-lista');
if(lista&&lista.parentElement){var p=document.getElementById('perto-paragem');if(!p){p=document.createElement('div');p.id='perto-paragem';}if(!p.textContent.trim())p.textContent='📍 Paragem mais próxima';p.style.display='block';if(p.parentElement!==lista.parentElement||p.nextSibling!==lista)lista.parentElement.insertBefore(p,lista);}
/* ordem: mapa, Para onde vai, Perto de si, Horarios, Aplicacoes, copyright */
var perto=seccao(/Perto de si/),hor=seccao(/Horários/),apps=seccao(/Aplicações|^Apps$/),foot=document.querySelector('footer');
var seq=[paraCaixa,perto,hor,apps,foot].filter(Boolean);
var main=document.querySelector('main');
if(main&&seq.length){var ok=depois(destino,seq[0]);for(var j=0;j+1<seq.length;j++)ok=ok&&depois(seq[j],seq[j+1]);if(!ok)seq.forEach(function(s){main.appendChild(s);});}
}catch(e){}
}
f();setInterval(f,2000);
/* nome curto da paragem mais proxima */
var paragens=null,pos=null;
function porNome(){if(!paragens||!pos)return;var melhor=null,md=1e18;paragens.forEach(function(s){var la=parseFloat(s.lat),lo=parseFloat(s.lon);if(isNaN(la)||isNaN(lo))return;var d=(la-pos.lat)*(la-pos.lat)+(lo-pos.lon)*(lo-pos.lon);if(d<md){md=d;melhor=s;}});if(melhor){var nome=(melhor.tts_name||melhor.long_name||melhor.name||'').trim();if(nome.length>32)nome=nome.slice(0,32).trim();var p=document.getElementById('perto-paragem');if(p&&nome)p.textContent='📍 '+nome;}}
if(navigator.geolocation)navigator.geolocation.watchPosition(function(g){pos={lat:g.coords.latitude,lon:g.coords.longitude};if(!paragens){fetch('https://api.carrismetropolitana.pt/v2/stops').then(function(r){return r.json();}).then(function(j){paragens=Array.isArray(j)?j:(j.data||[]);porNome();}).catch(function(){});}else porNome();},function(){},{enableHighAccuracy:true,maximumAge:10000});
})();
