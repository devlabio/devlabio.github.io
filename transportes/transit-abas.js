/* Transit fase 1: abas abaixo do mapa. Reorganiza os modulos existentes movendo os nos do DOM (sem os recriar), por isso botoes, formularios e listeners continuam a funcionar. Nao toca no banner, no mapa, na caixa do veiculo (#caixa), no GPS nem nas linhas azuis. */
(function () {
  'use strict';
  if (window.__transitAbasFase1) return;
  window.__transitAbasFase1 = true;
  var ABAS = [['perto','Perto de si'],['partidas','Partidas'],['planear','Planear'],['avisos','Avisos']];
  var PROTEGIDOS = ['mapa','mapaWrap','caixa','detalhes','info','tecnico','linha','detalhe','veiculo','estado','lista','banner','filtros','legenda','rodape','gps','transit-abas'];
  function norm(s){return (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
  function destino(titulo){
    var t = norm(titulo);
    if (/perto de mim|perto de si|favoritos/.test(t)) return 'perto';
    if (/planear|para onde vai|percurso/.test(t)) return 'planear';
    if (/alerta|aviso|lotacao|offline|instalar|atraso|sem dados/.test(t)) return 'avisos';
    if (/partida|horario|chegada|empresa|comboio|operador|metro|barco|autocarro/.test(t)) return 'partidas';
    if (/^\s*cp\b|cp \//.test(t)) return 'partidas';
    return null;
  }
  function protegido(el){
    if (!el || el.nodeType !== 1) return true;
    if (PROTEGIDOS.indexOf(el.id) >= 0) return true;
    if (el.closest('#mapa,.leaflet-container,header,nav,#banner,#caixa,#info,#linha,#transit-abas')) return true;
    if (el.querySelector && el.querySelector('#mapa,#caixa')) return true;
    return false;
  }
  function iniciar(){
    var mapa = document.getElementById('mapa');
    if (!mapa || document.getElementById('transit-abas')) return;
    var legenda = document.querySelector('.legenda'); var ancora = (legenda && (mapa.compareDocumentPosition(legenda) & 4)) ? legenda : (document.getElementById('mapaWrap') || mapa);
    var estilo = document.createElement('style');
    estilo.id = 'transit-abas-estilo';
    estilo.textContent =
      '#transit-abas{box-sizing:border-box;max-width:100%;margin:10px 8px 4px}'+
      '#transit-abas *{box-sizing:border-box}'+
      '.transit-abas-barra{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}'+
      '.transit-aba{min-height:48px;padding:8px 2px;border:1px solid #b9c6d4;border-radius:12px;background:#fff;color:#123;font:600 14px/1.15 system-ui,sans-serif;cursor:pointer;white-space:normal;overflow-wrap:break-word}'+
      '.transit-aba[aria-selected="true"]{background:#0b5ed7;border-color:#0b5ed7;color:#fff}'+
      '.transit-aba:focus-visible{outline:3px solid #7db3f5;outline-offset:2px}'+
      '.transit-aba-painel{max-width:100%;overflow-x:auto}'+
      '.transit-aba-painel[hidden]{display:none!important}'+
      '.transit-aba-painel>*{max-width:100%}'+
      '.transit-aba-painel table{display:block;max-width:100%;overflow-x:auto}'+
      '.transit-aba-painel img,.transit-aba-painel input,.transit-aba-painel select{max-width:100%}'+
      '.transit-aba-vazio{margin:14px 4px;color:#456;font:14px system-ui,sans-serif}';
    document.head.appendChild(estilo);
    var raiz = document.createElement('div'); raiz.id = 'transit-abas';
    var barra = document.createElement('div');
    barra.className = 'transit-abas-barra';
    barra.setAttribute('role','tablist');
    barra.setAttribute('aria-label','Modulos Transit');
    raiz.appendChild(barra);
    var botoes = {}, paineis = {};
    ABAS.forEach(function(par){
      var id = par[0];
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'transit-aba';
      b.id = 'transit-aba-btn-' + id; b.textContent = par[1];
      b.setAttribute('role','tab');
      b.setAttribute('aria-controls','transit-aba-painel-' + id);
      b.setAttribute('aria-selected','false');
      b.addEventListener('click', function(){ ativar(id, true); });
      barra.appendChild(b); botoes[id] = b;
      var p = document.createElement('div');
      p.className = 'transit-aba-painel'; p.id = 'transit-aba-painel-' + id;
      p.setAttribute('role','tabpanel'); p.setAttribute('aria-labelledby', b.id);
      var vazio = document.createElement('p');
      vazio.className = 'transit-aba-vazio'; vazio.textContent = 'A carregar\u2026';
      p.appendChild(vazio); raiz.appendChild(p); paineis[id] = p;
    });
    barra.addEventListener('keydown', function(ev){
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      var ids = ABAS.map(function(p){ return p[0]; });
      var atual = ids.filter(function(id){ return botoes[id].getAttribute('aria-selected') === 'true'; })[0] || 'perto';
      var i = ids.indexOf(atual);
      i = (i + (ev.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
      ativar(ids[i], true); botoes[ids[i]].focus();
    });
    function ativar(id, guardar){
      ABAS.forEach(function(par){
        var ativa = par[0] === id;
        botoes[par[0]].setAttribute('aria-selected', ativa ? 'true' : 'false');
        botoes[par[0]].tabIndex = ativa ? 0 : -1;
        paineis[par[0]].hidden = !ativa;
      });
      if (guardar && window.history && history.replaceState) {
        try { history.replaceState(null, '', '#aba=' + id); } catch (e) {}
      }
    }
    var recolhendo = false;
    function recolher(){
      if (recolhendo) return; recolhendo = true;
      try {
        var candidatos = document.querySelectorAll('section,article,.cartao,.seccao');
        Array.prototype.forEach.call(candidatos, function(el){
          if (el.dataset.transitAba || protegido(el)) return;
          if (!(mapa.compareDocumentPosition(el) & 4)) return;
          var titulos = Array.prototype.filter.call(el.children, function(c){ return /^H[234]$/.test(c.tagName) && destino(c.textContent); }); if (titulos.length > 1) { var grupo = null; Array.prototype.slice.call(el.childNodes).forEach(function(no){ if (no.nodeType === 1 && /^H[234]$/.test(no.tagName) && destino(no.textContent)) { var dg = destino(no.textContent); grupo = document.createElement('section'); grupo.className = el.className || 'cartao'; grupo.dataset.transitAba = dg; paineis[dg].appendChild(grupo); } if (grupo) grupo.appendChild(no); }); el.dataset.transitAba = 'dividido'; if (!el.childNodes.length && el.parentNode) el.parentNode.removeChild(el); return; } var titulo = el.querySelector('h1,h2,h3,h4');
          if (!titulo) return;
          var dest = destino(titulo.textContent);
          if (!dest) return;
          el.dataset.transitAba = dest;
          paineis[dest].appendChild(el);
        });
        ABAS.forEach(function(par){
          var p = paineis[par[0]];
          var vazio = p.querySelector('.transit-aba-vazio');
          if (vazio) vazio.hidden = !!p.querySelector('[data-transit-aba]');
        });
      } finally { recolhendo = false; }
    }
    ancora.parentNode.insertBefore(raiz, ancora.nextSibling);
    var inicial = 'perto';
    var m = /#aba=(perto|partidas|planear|avisos)/.exec(location.hash || '');
    if (m) inicial = m[1];
    ativar(inicial, false); recolher();
    [300,1000,3000].forEach(function(ms){ setTimeout(recolher, ms); });
    window.addEventListener('load', recolher);
    if (window.MutationObserver) {
      var obs = new MutationObserver(function(muts){
        for (var i = 0; i < muts.length; i++) {
          var nos = muts[i].addedNodes;
          for (var j = 0; j < nos.length; j++) {
            var n = nos[j];
            if (n.nodeType !== 1 || raiz.contains(n)) continue;
            if (n.matches && (n.matches('section,article,.cartao,.seccao') || (n.querySelector && n.querySelector('section,article,.cartao,.seccao')))) { recolher(); return; }
          }
        }
      });
      obs.observe(document.body, {childList:true, subtree:true});
    }
  }
  if (document.getElementById('mapa')) iniciar();
  else document.addEventListener('DOMContentLoaded', iniciar);
})();
