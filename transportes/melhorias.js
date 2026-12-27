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
        if (c) return Promise.resolve(new Response(JSON.stringify([{ lat: String(c.lat), lon: String(c.lon), display_name: c.nome + ', ' + c.morada }]), { headers: { 'Content-Type': 'application/json' } }));
      }
    } catch (e) {}
    return fetchOriginal.apply(this, arguments);
  };

  var CHAVE_DESTINOS = 'devlabio-transit-destinos-favoritos';
  function lerDestinos() { try { return JSON.parse(localStorage.getItem(CHAVE_DESTINOS) || '[]'); } catch (e) { return []; } }
  function gravarDestinos(d) { try { localStorage.setItem(CHAVE_DESTINOS, JSON.stringify(d)); } catch (e) {} }

  var css = document.createElement('style');
  css.textContent =
    '#avisos-greve{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;max-height:none!important;line-height:1.35!important}' +     '@media (max-width:700px){#avisos-greve{position:fixed!important;left:10px!important;right:10px!important;bottom:calc(10px + env(safe-area-inset-bottom))!important;z-index:9999!important}body{padding-bottom:96px!important}}' +
    '.btn-fav-destino{display:inline-flex;align-items:center;gap:8px;margin:10px 0 2px;padding:10px 18px;border:0;border-radius:999px;cursor:pointer;font:600 15px system-ui,sans-serif;color:#3a2a00;background:linear-gradient(135deg,#ffe082,#ffb300);box-shadow:0 4px 14px rgba(255,179,0,.45);transition:transform .15s,box-shadow .15s}' +
    '.btn-fav-destino:hover{transform:translateY(-1px);box-shadow:0 6px 18px rgba(255,179,0,.6)}' +
    '.btn-fav-destino.guardado{background:linear-gradient(135deg,#c8e6c9,#66bb6a);color:#10331a;box-shadow:0 4px 14px rgba(102,187,106,.45)}' +
    '#destinos-favoritos{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}' +
    '#destinos-favoritos button{border:1px solid #ffb300;background:rgba(255,179,0,.15);color:inherit;border-radius:999px;padding:6px 12px;cursor:pointer;font:600 14px system-ui,sans-serif}';
  css.textContent += '#backup-tema{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0}#backup-tema button{border:1px solid #8886;background:#8882;color:inherit;border-radius:999px;padding:8px 14px;cursor:pointer;font:600 14px system-ui,sans-serif}body.tema-claro{background:#f4f6f8!important;color:#14202b!important}body.tema-claro section,body.tema-claro .card{background:#fff!important;color:#14202b!important}body.tema-claro input,body.tema-claro select{background:#fff!important;color:#14202b!important}body.tema-claro h1,body.tema-claro h2,body.tema-claro h3,body.tema-claro p,body.tema-claro footer{color:#14202b!important}';   document.head.appendChild(css);

  function chipsDestinos() {
    var caixa = document.getElementById('destinos-favoritos');
    if (!caixa) return;
    caixa.innerHTML = '';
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
    var greve = document.getElementById('avisos-greve');
    var main = document.querySelector('main');
    if (!greve) return;
    /* No telemóvel fica fixo no rodapé (CSS); no resto fica onde está. */
    /* Duas linhas, sem reticências: quebra antes da fonte. */
    if (!greve.querySelector('br')) {
      var html = greve.innerHTML;
      var novo = html.replace(/\s*·\s*(Fonte\s*:)/, '<br>$1');
      if (novo !== html) greve.innerHTML = novo;
    }
  }

  function backupTema() { var CHAVE_TEMA='devlabio-transit-tema'; function aplicarTema(){ var claro=false; try{claro=localStorage.getItem(CHAVE_TEMA)==='claro';}catch(e){} document.body.classList.toggle('tema-claro',claro); var b=document.getElementById('btn-tema'); if(b)b.textContent=claro?'🌙 Tema escuro':'☀️ Tema claro'; } var caixa=document.getElementById('backup-tema'); if(!caixa){ caixa=document.createElement('section'); caixa.id='backup-tema'; caixa.setAttribute('aria-label','Backup e tema'); caixa.innerHTML='<strong>⚙️ Backup e tema</strong>'; var tema=document.createElement('button'); tema.id='btn-tema'; tema.type='button'; tema.onclick=function(){ try{localStorage.setItem(CHAVE_TEMA,document.body.classList.contains('tema-claro')?'escuro':'claro');}catch(e){} aplicarTema(); }; var exp=document.createElement('button'); exp.type='button'; exp.textContent='💾 Exportar backup'; exp.onclick=function(){ var dados={}; for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i); if(/transit/i.test(k))dados[k]=localStorage.getItem(k);} var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'devlabio-transit',dados:dados},null,2)],{type:'application/json'})); a.download='transit-backup.json'; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},2000); }; var imp=document.createElement('button'); imp.type='button'; imp.textContent='📥 Importar backup'; var ficheiro=document.createElement('input'); ficheiro.type='file'; ficheiro.accept='application/json,.json'; ficheiro.style.display='none'; imp.onclick=function(){ficheiro.click();}; ficheiro.onchange=function(){ var f=ficheiro.files&&ficheiro.files[0]; if(!f)return; f.text().then(function(t){ var j=JSON.parse(t),dados=j.dados||j; Object.keys(dados).forEach(function(k){if(/transit/i.test(k))localStorage.setItem(k,dados[k]);}); alert('Backup importado. A página vai recarregar.'); location.reload(); }).catch(function(){alert('Ficheiro de backup inválido.');}); }; caixa.appendChild(tema); caixa.appendChild(exp); caixa.appendChild(imp); caixa.appendChild(ficheiro); } var links=Array.prototype.slice.call(document.querySelectorAll('a')).filter(function(a){return /Táxis Lisboa|Bolt|Uber|Apps/.test(a.textContent||'');}); var ultimo=links[links.length-1]; var alvo=ultimo?((ultimo.parentNode&&ultimo.parentNode.tagName!=='MAIN'&&ultimo.parentNode.tagName!=='BODY')?ultimo.parentNode:ultimo):null; if(alvo&&alvo.parentNode&&alvo.nextSibling!==caixa)alvo.parentNode.insertBefore(caixa,alvo.nextSibling); else if(!caixa.parentNode)(document.querySelector('main')||document.body).appendChild(caixa); aplicarTema(); } function topoFixo() {     if (document.getElementById('topo-fixo')) return;     var imgBanner = document.querySelector('img[src*="transit-banner"]'); var banner = imgBanner ? (imgBanner.closest('div') || imgBanner) : document.querySelector('h1'); var titulo = document.querySelector('h1');     if (!banner || !banner.parentNode) return;     var botoes = Array.prototype.slice.call(document.querySelectorAll('button, a')).filter(function (el) {       return /^(Instalar|.*Partilhar|.*Sugestões)$/.test((el.textContent || '').trim()) || /Instalar aplicativo/.test(el.getAttribute('aria-label') || '');     });     var topo = document.createElement('div');     topo.id = 'topo-fixo';     topo.style.cssText = 'position:sticky;top:0;z-index:9998;background:inherit;padding-top:6px';     banner.parentNode.insertBefore(topo, banner);     if (titulo && titulo !== banner) topo.appendChild(titulo); topo.appendChild(banner);     var linha = botoes.length && botoes[0].parentNode;     if (linha && linha !== topo && botoes.every(function (b) { return linha.contains(b); })) topo.appendChild(linha);     else botoes.forEach(function (b) { topo.appendChild(b); });   }    function iniciar() {
    /* Remover vestígios da secção não pedida, sem tocar no tema do site. */
    backupTema();
    /* Backup e tema mantido, abaixo de Apps. */

    avisoGreve();    topoFixo();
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
  iniciar();
  setInterval(function () { iniciar(); }, 2000);
  ['estado', 'resultado-rota'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) new MutationObserver(botaoFavorito).observe(el, { childList: true, characterData: true, subtree: true });
  });
})();
