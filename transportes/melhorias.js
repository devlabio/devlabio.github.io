/* Transit melhorias: empresa conhecida como destino, ⭐ favoritos após pesquisa
   e aviso de greve em duas linhas, fixo no rodapé do telemóvel, sem reticências. Tema intacto. */
(function () {
  'use strict';
  var CONHECIDOS = [
    { nomes: ['nr informatica', 'nr informatica loures'], nome: 'NR Informática',
      morada: 'R. Portela das Maunças 15, Armz 7A, 2670-557 Loures', lat: 38.8533396, lon: -9.2083051 }
  ];
  function norm(s) { return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function conhecido(q) { var n = norm(q); for (var i = 0; i < CONHECIDOS.length; i++) if (CONHECIDOS[i].nomes.indexOf(n) >= 0 || n.indexOf(CONHECIDOS[i].nomes[0]) === 0) return CONHECIDOS[i]; return null; }

  /* Empresas registadas (ex.: Google) que o Nominatim/OSM não conhece. */
  var fetchOriginal = window.fetch;
  window.fetch = function (url, opcoes) {
    try {
      var u = String(url && url.url ? url.url : url);
      if (u.indexOf('nominatim.openstreetmap.org/search') >= 0) {
        var q = new URL(u).searchParams.get('q') || '';
        var c = conhecido(q.replace(/,?\s*Portugal$/i, ''));
        if (c) { window.__transitDestino = { lat: c.lat, lon: c.lon, nome: c.nome + ', ' + c.morada }; return Promise.resolve(new Response(JSON.stringify([{ lat: String(c.lat), lon: String(c.lon), display_name: c.nome + ', ' + c.morada }]), { headers: { 'Content-Type': 'application/json' } })); }
      }
    } catch (e) {}
    var promessa = fetchOriginal.apply(this, arguments);     try { if (String(url && url.url ? url.url : url).indexOf('nominatim.openstreetmap.org/search') >= 0) promessa.then(function (r) { r.clone().json().then(function (j) { if (j && j[0]) window.__transitDestino = { lat: +j[0].lat, lon: +j[0].lon, nome: j[0].display_name }; }).catch(function () {}); }).catch(function () {}); } catch (e) {}     return promessa;
  };

  var CHAVE_DESTINOS = 'devlabio-transit-destinos-favoritos';
  function lerDestinos() { try { return JSON.parse(localStorage.getItem(CHAVE_DESTINOS) || '[]'); } catch (e) { return []; } }
  function gravarDestinos(d) { try { localStorage.setItem(CHAVE_DESTINOS, JSON.stringify(d)); } catch (e) {} }

  var css = document.createElement('style');
  css.textContent =
    '#avisos-greve br{display:block!important}#avisos-greve{display:block!important;white-space:normal!important;overflow:visible!important;text-overflow:clip!important;max-height:none!important;line-height:1.35!important}' +     '@media (max-width:700px){#avisos-greve{position:fixed!important;left:10px!important;right:10px!important;bottom:calc(10px + env(safe-area-inset-bottom))!important;z-index:9999!important}body{padding-bottom:96px!important}}' +
    '.btn-fav-destino{display:inline-flex;align-items:center;gap:8px;margin:10px 0 2px;padding:10px 18px;border:0;border-radius:999px;cursor:pointer;font:600 15px system-ui,sans-serif;color:#3a2a00;background:linear-gradient(135deg,#ffe082,#ffb300);box-shadow:0 4px 14px rgba(255,179,0,.45);transition:transform .15s,box-shadow .15s}' +
    '.btn-fav-destino:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(255,179,0,.6)}' +
    '.btn-fav-destino.guardado{background:linear-gradient(135deg,#c8e6c9,#66bb6a);color:#10331a;box-shadow:0 4px 14px rgba(102,187,106,.45)}' +
    '#destinos-favoritos{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}' +
    '#destinos-favoritos button{border:1px solid #ffb300;background:rgba(255,179,0,.15);color:inherit;border-radius:999px;padding:6px 12px;cursor:pointer;font:600 14px system-ui,sans-serif}';
  css.textContent += '@media (max-width:700px){#seccao-horarios{padding:12px!important;margin-top:10px!important;margin-bottom:10px!important}#seccao-horarios h2{margin:0 0 8px!important;font-size:20px!important}#seccao-horarios .row{gap:6px!important;margin:6px 0!important}#seccao-horarios input{height:42px!important;min-height:42px!important;max-height:42px!important;padding:8px 10px!important;font-size:16px!important;box-sizing:border-box!important}#seccao-horarios button{padding:8px 10px!important;font-size:14px!important}#seccao-horarios #favoritos{gap:6px!important;margin:6px 0!important}#seccao-horarios p{margin:6px 0!important;font-size:13px!important}}';   css.textContent += '#backup-tema{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0}#backup-tema button{border:1px solid #8886;background:#8882;color:inherit;border-radius:999px;padding:8px 14px;cursor:pointer;font:600 14px system-ui,sans-serif}body.tema-claro{background:#f4f6f8!important;color:#14202b!important}body.tema-claro section,body.tema-claro .card{background:#fff!important;color:#14202b!important}body.tema-claro input,body.tema-claro select{background:#fff!important;color:#14202b!important}body.tema-claro h1,body.tema-claro h2,body.tema-claro h3,body.tema-claro p,body.tema-claro footer{color:#14202b!important}';   document.head.appendChild(css);

  function chipsDestinos() {
    var caixa = document.getElementById('destinos-favoritos');
    if (!caixa) return;
    var valorChips=lerDestinos().join('|'); if(caixa.dataset.valor===valorChips)return; caixa.dataset.valor=valorChips; caixa.innerHTML = '';
    lerDestinos().forEach(function (nome) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = '⭐ ' + nome; b.title = 'Ir para ' + nome;
      b.onclick = function () {
        var inp = document.getElementById('destino'), ir = document.getElementById('ir');
        if (inp) inp.value = nome;
        if (ir) ir.click();
      };
      caixa.appendChild(b);
    });
  }

  function botaoFavorito() {
    var inp = document.getElementById('destino'), estado = document.getElementById('estado');
    if (!inp || !estado) return;
    var nome = inp.value.trim();
    var texto = (estado.textContent || '') + ' ' + ((document.getElementById('resultado-rota') || {}).textContent || '');
    var falhou = /não encontrado|Escreva um destino|Erro a procurar/i.test(texto);
    var aProcurar = /A procurar|A calcular/i.test(texto);
    var antigo = document.getElementById('btn-fav-destino');
    if (!nome || falhou || aProcurar || !texto.trim()) { if (antigo) antigo.remove(); return; }
    var guardado = lerDestinos().some(function (d) { return norm(d) === norm(nome); });
    var b = antigo || document.createElement('button');
    b.id = 'btn-fav-destino'; b.type = 'button';
    b.className = 'btn-fav-destino' + (guardado ? ' guardado' : '');
    b.textContent = guardado ? '⭐ Guardado nos favoritos' : '⭐ Guardar nos favoritos';
    b.onclick = function () {
      var d = lerDestinos();
      if (guardado) d = d.filter(function (x) { return norm(x) !== norm(nome); });
      else d.push(nome);
      gravarDestinos(d); chipsDestinos(); botaoFavorito();
    };
    if (!antigo) estado.parentNode.insertBefore(b, estado.nextSibling);
  }

  function avisoGreve() {
    var greve = document.getElementById('avisos-greve');     if (!greve) { var cand = Array.prototype.slice.call(document.querySelectorAll('div,section,p,a,span,li')).filter(function (el) { var t = (el.textContent || '').trim(); return /Greve/.test(t) && /Fonte:/.test(t) && t.length < 400 && !el.querySelector('h1,h2,input,select'); }); cand.sort(function (a, b) { return a.textContent.length - b.textContent.length; }); greve = null; for (var i = 0; i < cand.length; i++) { var cs = getComputedStyle(cand[i]); if (cs.borderTopWidth !== '0px' || (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent')) { greve = cand[i]; break; } } if (!greve) greve = cand[cand.length - 1] || null; if (greve) greve.id = 'avisos-greve'; }
    var main = document.querySelector('main');
    if (!greve) return;
    /* No telemóvel fica fixo no rodapé (CSS); no resto fica onde está. */
    if (greve.innerHTML.indexOf('Aviso Geral:') >= 0) greve.innerHTML = greve.innerHTML.replace(/Aviso Geral:\s*/, '');    /* Duas linhas, sem reticências: quebra antes da fonte. */
    if (greve.textContent.indexOf('Fonte') >= 0) {
      var html = greve.innerHTML;
      var partes = greve.textContent.replace(/Aviso Geral:\s*/, '').split(/\s*·\s*(?=Fonte\s*:)/); var novo = partes.length > 1 ? partes[0].trim() + '<span style="display:block">' + partes.slice(1).join(' · ').trim() + '</span>' : html;
      if (novo !== html) greve.innerHTML = novo;
    }
  }

  var METRO=[['Campo Grande',38.760,-9.160],['Colégio Militar/Luz',38.752,-9.191],['Carnide',38.759,-9.194],['Pontinha',38.767,-9.196],['Jardim Zoológico',38.742,-9.169],['Entre Campos',38.747,-9.149],['Cidade Universitária',38.752,-9.158],['Saldanha',38.734,-9.145],['Marquês de Pombal',38.725,-9.150],['Baixa-Chiado',38.711,-9.140],['Cais do Sodré',38.706,-9.144],['Rossio',38.714,-9.139],['Alameda',38.737,-9.134],['Areeiro',38.742,-9.134],['Roma',38.748,-9.141],['Alvalade',38.754,-9.144],['Lumiar',38.772,-9.159],['Quinta das Conchas',38.765,-9.155],['Telheiras',38.760,-9.166],['Odivelas',38.793,-9.173],['Senhor Roubado',38.783,-9.168],['Aeroporto',38.768,-9.128],['Oriente',38.768,-9.099],['Moscavide',38.772,-9.103],['Olivais',38.762,-9.114],['Chelas',38.755,-9.114],['Bela Vista',38.742,-9.123],['São Sebastião',38.735,-9.154],['Santa Apolónia',38.713,-9.122],['Terreiro do Paço',38.707,-9.133],['Intendente',38.722,-9.135],['Arroios',38.727,-9.133]]; var CP=[['Santa Apolónia',38.714,-9.122],['Oriente',38.768,-9.100],['Braço de Prata',38.756,-9.104],['Roma-Areeiro',38.744,-9.137],['Entrecampos',38.745,-9.148],['Sete Rios',38.742,-9.166],['Rossio',38.714,-9.141],['Campolide',38.736,-9.163],['Alcântara-Terra',38.705,-9.178],['Benfica',38.752,-9.201],['Cais do Sodré',38.706,-9.145],['Moscavide',38.777,-9.099],['Sacavém',38.794,-9.105],['Póvoa',38.858,-9.060],['Alverca',38.898,-9.038],['Amadora',38.759,-9.235],['Queluz-Belas',38.756,-9.261],['Sintra',38.799,-9.386],['Oeiras',38.688,-9.317],['Cascais',38.700,-9.326],['Pragal',38.670,-9.177],['Coina',38.563,-9.053],['Setúbal',38.523,-8.888]]; function distanciaM(a,b,c,d){var R=6371000,p=Math.PI/180,x=(d-b)*p*Math.cos((a+c)/2*p),y=(c-a)*p;return Math.round(R*Math.sqrt(x*x+y*y));} function maisPerto(lista,lat,lon){var melhor=null;lista.forEach(function(e){var d=distanciaM(lat,lon,e[1],e[2]);if(!melhor||d<melhor.d)melhor={nome:e[0],lat:e[1],lon:e[2],d:d};});return melhor;} function fmtDist(d){return d<1000?('~'+d+' m'):('~'+(d/1000).toFixed(1).replace('.',',')+' km');} function minPe(d){return Math.max(1,Math.round(d/80));} function transbordo(){var dest=window.__transitDestino,estado=document.getElementById('estado');if(!dest||!estado)return;var texto=(estado.textContent||'')+' '+((document.getElementById('resultado-rota')||{}).textContent||'');if(/não encontrado|A procurar|A calcular/i.test(texto)||!texto.trim())return;var linhas=(texto.match(/linhas:\s*([0-9, ]+)/i)||[])[1];var m=maisPerto(METRO,dest.lat,dest.lon),c=maisPerto(CP,dest.lat,dest.lon);var caixa=document.getElementById('transbordo-metro-cp');if(!caixa){caixa=document.createElement('div');caixa.id='transbordo-metro-cp';caixa.style.cssText='margin:10px 0;padding:10px 12px;border:1px solid #8886;border-radius:12px;line-height:1.45';estado.parentNode.insertBefore(caixa,estado.nextSibling);}caixa.innerHTML='<strong>🧭 Como ir — passo a passo</strong> (sem horários inventados)<br>1️⃣ 🚌 Apanhe o autocarro/metro até à estação de transbordo abaixo.'+(linhas?' Autocarro: linhas '+linhas.trim()+' servem a paragem perto do destino.':'')+'<br>2️⃣ 🚇 Metro mais perto do destino: <strong>'+m.nome+'</strong> · '+fmtDist(m.d)+' em linha reta (aprox.) · a pé ~'+minPe(m.d)+' min<br>3️⃣ 🚆 Comboio CP mais perto do destino: <strong>'+c.nome+'</strong> · '+fmtDist(c.d)+' em linha reta (aprox.) · a pé ~'+minPe(c.d)+' min<br>4️⃣ 🚶 Saia na estação mais perto do destino e caminhe até lá (pontinhos no mapa).<br><small>Confirme linhas/horários oficiais: <a href="https://www.metrolisboa.pt/" target="_blank" rel="noopener">metrolisboa.pt</a> · <a href="https://www.cp.pt/" target="_blank" rel="noopener">cp.pt</a>. Sem horários inventados.</small><br>';var antigoBtn=document.getElementById('btn-ver-mapa');if(antigoBtn)antigoBtn.remove();var btn=document.createElement('button');btn.id='btn-ver-mapa';btn.type='button';btn.className='btn-fav-destino';btn.textContent='🗺️ Ver no mapa';btn.onclick=function(){verNoMapa(m,c);};var fav=document.getElementById('btn-fav-destino');if(fav&&fav.parentNode){btn.style.marginLeft='8px';fav.parentNode.insertBefore(btn,fav.nextSibling);}else caixa.appendChild(btn);} function verNoMapa(mDest,cDest){var dest=window.__transitDestino;if(!dest||typeof L==='undefined'||typeof mapa==='undefined')return;function desenhar(origem){document.body.classList.add('trajeto-ativo');window.__transitRotaFixa=true;if(window.__transitRota)mapa.removeLayer(window.__transitRota);var g=L.layerGroup().addTo(mapa);window.__transitRota=g;var mOrig=maisPerto(METRO,origem.lat,origem.lon);var usarMetro=cDest.d>mDest.d;var cOrig=maisPerto(CP,origem.lat,origem.lon);if(!usarMetro&&(cDest.nome==='Oeiras'||cDest.nome==='Cascais'))cOrig={nome:'Cais do Sodré',lat:38.706,lon:-9.145,d:distanciaM(origem.lat,origem.lon,38.706,-9.145)};var entrada=usarMetro?mOrig:cOrig;var saida=usarMetro?mDest:cDest;var modo=usarMetro?'Metro':'CP';var cor=usarMetro?'#e65100':'#1565c0';function ponto(p,rotulo,corP){L.circleMarker([p.lat,p.lon],{radius:8,color:'#111',weight:2,fillColor:corP,fillOpacity:1}).addTo(g).bindTooltip(rotulo,{permanent:true,direction:'top'});}function pe(a,b,rotulo){L.polyline([[a.lat,a.lon],[b.lat,b.lon]],{color:'#ffd54f',weight:4,dashArray:'2 8',lineCap:'round'}).addTo(g).bindTooltip(rotulo);}var dPe1=distanciaM(origem.lat,origem.lon,entrada.lat,entrada.lon);var dMeio=distanciaM(entrada.lat,entrada.lon,saida.lat,saida.lon);var dPe2=distanciaM(saida.lat,saida.lon,dest.lat,dest.lon);var tPe1=minPe(dPe1),tMeio=Math.max(1,Math.round(dMeio/500)),tPe2=minPe(dPe2);pe(origem,entrada,'🚶 A pé '+fmtDist(dPe1)+' · ~'+tPe1+' min');L.polyline([[entrada.lat,entrada.lon],[saida.lat,saida.lon]],{color:cor,weight:5,opacity:.9}).addTo(g).bindTooltip((usarMetro?'🚇 Metro':'🚆 CP')+' '+entrada.nome+' → '+saida.nome+' · estimativa ~'+tMeio+' min (sem horário oficial)');pe(saida,dest,'🚶 A pé '+fmtDist(dPe2)+' · ~'+tPe2+' min');ponto(origem,'📍 Origem','#4fc3f7');ponto(entrada,'🔀 Transbordo: '+entrada.nome+' ('+modo+')',cor);ponto(saida,'🔀 Transbordo: '+saida.nome+' ('+modo+')',cor);ponto(dest,'🏁 Destino','#66bb6a');var el=document.getElementById('mapa');if(el)el.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(function(){mapa.invalidateSize();mapa.fitBounds(L.latLngBounds([[origem.lat,origem.lon],[entrada.lat,entrada.lon],[saida.lat,saida.lon],[dest.lat,dest.lon]]),{padding:[40,40]});},350);var caixa=document.getElementById('transbordo-metro-cp');if(caixa){var resumo=document.getElementById('transbordo-resumo');if(!resumo){resumo=document.createElement('div');resumo.id='trajeto-selecionado';caixa.appendChild(resumo);}resumo.innerHTML='<br>🗺️ Trajeto desenhado: 🚶 ~'+tPe1+' min até <strong>'+entrada.nome+'</strong> · '+(usarMetro?'🚇':'🚆')+' estimativa ~'+tMeio+' min até <strong>'+saida.nome+'</strong> · 🚶 ~'+tPe2+' min até ao destino · <strong>total estimado ~'+(tPe1+tMeio+tPe2)+' min</strong> (sem horários oficiais).<br>📌 Trajeto fixo no mapa: o GPS não recentra até fechar.';var fechar=document.createElement('button');fechar.type='button';fechar.className='btn-fav-destino';fechar.textContent='✕ Fechar trajeto';fechar.onclick=function(){document.body.classList.remove('trajeto-ativo');window.__transitRotaFixa=false;if(window.__transitRota){mapa.removeLayer(window.__transitRota);window.__transitRota=null;}resumo.remove();};resumo.appendChild(document.createElement('br'));resumo.appendChild(fechar);}}if(navigator.geolocation)navigator.geolocation.getCurrentPosition(function(p){desenhar({lat:p.coords.latitude,lon:p.coords.longitude});},function(){var c=mapa.getCenter();desenhar({lat:c.lat,lon:c.lng});},{timeout:6000});else{var c2=mapa.getCenter();desenhar({lat:c2.lat,lon:c2.lng});}} function backupTema() { var CHAVE_TEMA='devlabio-transit-tema'; function aplicarTema(){ var claro=false; try{claro=localStorage.getItem(CHAVE_TEMA)==='claro';}catch(e){} document.body.classList.toggle('tema-claro',claro); var b=document.getElementById('btn-tema'); if(b)b.textContent=claro?'🌙 Tema escuro':'☀️ Tema claro'; } var caixa=document.getElementById('backup-tema'); if(!caixa){ caixa=document.createElement('section'); caixa.id='backup-tema'; caixa.setAttribute('aria-label','Backup e tema'); caixa.innerHTML='<strong>⚙️ Backup e tema</strong>'; var tema=document.createElement('button'); tema.id='btn-tema'; tema.type='button'; tema.onclick=function(){ try{localStorage.setItem(CHAVE_TEMA,document.body.classList.contains('tema-claro')?'escuro':'claro');}catch(e){} aplicarTema(); }; var exp=document.createElement('button'); exp.type='button'; exp.textContent='💾 Exportar backup'; exp.onclick=function(){ var dados={}; for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i); if(/transit/i.test(k))dados[k]=localStorage.getItem(k);} var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'devlabio-transit',dados:dados},null,2)],{type:'application/json'})); a.download='transit-backup.json'; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},2000); }; var imp=document.createElement('button'); imp.type='button'; imp.textContent='📥 Importar backup'; var ficheiro=document.createElement('input'); ficheiro.type='file'; ficheiro.accept='application/json,.json'; ficheiro.style.display='none'; imp.onclick=function(){ficheiro.click();}; ficheiro.onchange=function(){ var f=ficheiro.files&&ficheiro.files[0]; if(!f)return; f.text().then(function(t){ var j=JSON.parse(t),dados=j.dados||j; Object.keys(dados).forEach(function(k){if(/transit/i.test(k))localStorage.setItem(k,dados[k]);}); alert('Backup importado. A página vai recarregar.'); location.reload(); }).catch(function(){alert('Ficheiro de backup inválido.');}); }; caixa.appendChild(tema); caixa.appendChild(exp); caixa.appendChild(imp); caixa.appendChild(ficheiro); } var links=Array.prototype.slice.call(document.querySelectorAll('a')).filter(function(a){return /Táxis Lisboa|Bolt|Uber|Apps/.test(a.textContent||'');}); var ultimo=links[links.length-1]; var alvo=ultimo?((ultimo.parentNode&&ultimo.parentNode.tagName!=='MAIN'&&ultimo.parentNode.tagName!=='BODY')?ultimo.parentNode:ultimo):null; if(alvo&&alvo.parentNode&&alvo.nextSibling!==caixa)alvo.parentNode.insertBefore(caixa,alvo.nextSibling); else if(!caixa.parentNode)(document.querySelector('main')||document.body).appendChild(caixa); aplicarTema(); } function topoFixo() {     if (document.getElementById('topo-fixo')) return;     var imgBanner = document.querySelector('img[src*="transit-banner"]'); var banner = imgBanner ? (imgBanner.closest('div') || imgBanner) : document.querySelector('h1'); var titulo = document.querySelector('h1');     if (!banner || !banner.parentNode) return;     var botoes = Array.prototype.slice.call(document.querySelectorAll('button, a')).filter(function (el) {       return /^(Instalar|.*Partilhar|.*Sugestões)$/.test((el.textContent || '').trim()) || /Instalar aplicativo/.test(el.getAttribute('aria-label') || '');     });     var topo = document.createElement('div');     topo.id = 'topo-fixo';     topo.style.cssText = 'position:sticky;top:0;z-index:9998;background:#05070a;padding-top:6px;padding-bottom:6px;display:flex;flex-direction:column';     banner.parentNode.insertBefore(topo, banner);     if (titulo && titulo !== banner) topo.appendChild(titulo); topo.appendChild(banner);     var linha = botoes.length && botoes[0].parentNode;     if (linha && linha !== topo && botoes.every(function (b) { return linha.contains(b); })) topo.appendChild(linha);     else botoes.forEach(function (b) { topo.appendChild(b); });   }    function iniciar() { var ativo=document.activeElement; if(ativo&&/INPUT|TEXTAREA|SELECT/.test(ativo.tagName))return;
    /* Remover vestígios da secção não pedida, sem tocar no tema do site. */
    backupTema();
    /* Backup e tema mantido, abaixo de Apps. */

    var titHorarios = Array.prototype.slice.call(document.querySelectorAll('h2')).filter(function (h) { return /Horários/.test(h.textContent || ''); })[0]; if (titHorarios) { var secHorarios = titHorarios.closest('section,div'); if (secHorarios && !secHorarios.id) secHorarios.id = 'seccao-horarios'; }     avisoGreve();    topoFixo();    transbordo();
    var inp = document.getElementById('destino');
    if (inp && !document.getElementById('destinos-favoritos')) {
      var caixa = document.createElement('div');
      caixa.id = 'destinos-favoritos';
      caixa.setAttribute('aria-label', 'Destinos favoritos');
      var linha = inp.closest('.row') || inp.parentNode;
      linha.parentNode.insertBefore(caixa, linha.nextSibling);
    }
    chipsDestinos();
    botaoFavorito();
  }
  setInterval(avisoGreve, 500);  iniciar();
  setInterval(function () { iniciar(); }, 2000);  setInterval(avisoGreve, 500);
  ['estado', 'resultado-rota'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) new MutationObserver(botaoFavorito).observe(el, { childList: true, characterData: true, subtree: true });
  });
})();
