/* Live: A chegar nome oficial, cartao persistente, zoom17, ponto amarelo */
(function () {
  var linha = '', desde = 0, ponto = null, paragens = null, listaParagens = null, padroes = {};
  var ultimoNome = '', ultimoHtml = '', ultimoEstilo = '', ultimoPai = null, vistoEm = 0;
  var estilo = document.createElement('style');
  estilo.textContent = 'body.trajeto-ativo .leaflet-tooltip{display:none!important}body.trajeto-ativo .leaflet-marker-icon{display:none!important}';
  document.head.appendChild(estilo);
  function carregarParagens(cb) {
    if (listaParagens) { cb(); return; }
    fetch('https://api.carrismetropolitana.pt/v2/stops').then(function (r) { return r.json(); }).then(function (d) { listaParagens = d || []; paragens = {}; listaParagens.forEach(function (s) { paragens[s.id] = s; }); cb(); }).catch(function () {});
  }
  function maisProximaFrente(v, candidatos) {
    var rad = (+v.bearing || 0) * Math.PI / 180;
    var bx = Math.sin(rad), by = Math.cos(rad);
    var melhor = null, melhorDist = 1e18;
    candidatos.forEach(function (s) {
      if (!s || s.lat == null) return;
      var dx = (+s.lon - +v.lon) * 85000, dy = (+s.lat - +v.lat) * 111000;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var frente = dx * bx + dy * by;
      if (dist > 30 && frente > 0 && dist < melhorDist) { melhorDist = dist; melhor = s; }
    });
    return melhor;
  }
  function nome(v, cb) {
    carregarParagens(function () {
      if (v.stop_id && paragens[v.stop_id]) { cb(paragens[v.stop_id].long_name); return; }
      var daPattern = function (p) {
        var seq = +v.current_stop_sequence || 0;
        var it = (p.path || [])[seq];
        if (it && it.stop && it.stop.long_name) { cb(it.stop.long_name); return; }
        var cands = (p.path || []).map(function (x) { return x.stop; });
        var s = maisProximaFrente(v, cands);
        if (s) cb(s.long_name);
      };
      if (v.pattern_id) {
        if (padroes[v.pattern_id]) daPattern(padroes[v.pattern_id]);
        else fetch('https://api.carrismetropolitana.pt/v2/patterns/' + v.pattern_id).then(function (r) { return r.json(); }).then(function (p) { padroes[v.pattern_id] = p; daPattern(p); }).catch(function () {});
        return;
      }
      var cands2 = listaParagens.filter(function (s) { return (s.line_ids || []).indexOf(linha) >= 0; });
      var s2 = maisProximaFrente(v, cands2);
      if (s2) cb(s2.long_name);
    });
  }
  function escrever(card, n) {
    var partes = card.innerHTML.split('A chegar');
    if (partes.length > 1) card.innerHTML = partes[0] + 'A chegar: ' + n;
    ultimoHtml = card.innerHTML;
  }
  setInterval(function () {
    var cards = document.querySelectorAll('#proxima-paragem');
    for (var i = 0; i < cards.length - 1; i++) cards[i].remove();
    var card = cards[cards.length - 1];
    if (!card && linha && ultimoHtml && ultimoPai && Date.now() - vistoEm < 180000) {
      card = document.createElement('div');
      card.id = 'proxima-paragem';
      card.setAttribute('style', ultimoEstilo);
      card.innerHTML = ultimoHtml;
      ultimoPai.appendChild(card);
    }
    if (!card) { if (ponto && typeof mapa !== 'undefined') { mapa.removeLayer(ponto); ponto = null; } return; }
    vistoEm = Date.now();
    ultimoPai = card.parentElement;
    ultimoEstilo = card.getAttribute('style') || '';
    if (card.innerHTML.indexOf('sem dados oficiais') < 0) ultimoHtml = card.innerHTML;
    var m = (card.textContent || '').match(/[0-9]{3,4}/);
    if (!m) return;
    if (m[0] !== linha) { linha = m[0]; desde = Date.now(); ultimoNome = ''; }
    if (ultimoNome) escrever(card, ultimoNome);
    fetch('https://api.carrismetropolitana.pt/v2/vehicles').then(function (r) { return r.json(); }).then(function (d) {
      var vs = d.filter(function (v) { return String(v.line_id) === linha && +v.speed > 0; });
      if (!vs.length) return;
      if (typeof mapa !== 'undefined') { var centro = mapa.getCenter(); var velCard = parseInt((card.textContent.match(/([0-9]+) km/) || [0, 0])[1], 10); vs.sort(function (a, b) { var ia = window.__transitSelId && String(a.id) === window.__transitSelId ? -1000 : 0; var ib = window.__transitSelId && String(b.id) === window.__transitSelId ? -1000 : 0; return ia + (velCard > 0 ? Math.abs(+a.speed - velCard) : 0) + (Math.abs(+a.lat - centro.lat) + Math.abs(+a.lon - centro.lng)) * 100 - ib - (velCard > 0 ? Math.abs(+b.speed - velCard) : 0) - (Math.abs(+b.lat - centro.lat) + Math.abs(+b.lon - centro.lng)) * 100; }); vs.sort(function (a, b) { return Math.abs(+a.lat - centro.lat) + Math.abs(+a.lon - centro.lng) - Math.abs(+b.lat - centro.lat) - Math.abs(+b.lon - centro.lng); }); } var v = vs[0];
      window.__transitSelecionado = v; window.__transitSelId = String(v.id);
      nome(v, function (n) { if (n && card.isConnected) { ultimoNome = n; escrever(card, n); } });
      if (typeof mapa !== 'undefined' && typeof L !== 'undefined') {
        var ll = [+v.lat, +v.lon];
        if (!ponto) ponto = L.circleMarker(ll, { radius: 11, color: '#111', weight: 2, fillColor: '#ffeb00', fillOpacity: 1 }).addTo(mapa);
        else ponto.setLatLng(ll);
        if (Date.now() - desde > 2500) mapa.setView(ll, 17, { animate: true });
      }
    }).catch(function () {});
  }, 4000);
})();

/* Sem duplicados + zoom mobile nao volta a linha inteira */
(function () {
  var fitOriginal = null;
  setInterval(function () {
    var cards = document.querySelectorAll('#proxima-paragem');
    for (var i = 0; i < cards.length - 1; i++) cards[i].remove();
    var vistos = {};
    document.querySelectorAll('.leaflet-tooltip').forEach(function (t) {
      var k = (t.textContent || '').trim();
      if (vistos[k]) t.style.display = 'none';
      else { vistos[k] = 1; if (t.style.display === 'none') t.style.display = ''; }
    });
    if (typeof mapa === 'undefined') return;
    if (cards.length && !fitOriginal) {
      fitOriginal = mapa.fitBounds.bind(mapa);
      mapa.fitBounds = function () { return mapa; };
      try { mapa.invalidateSize(); } catch (e) {}
    }
    if (!cards.length && fitOriginal) { mapa.fitBounds = fitOriginal; fitOriginal = null; }
  }, 500);
})();

/* So uma mensagem A chegar */
(function () {
  setInterval(function () {
    var els = [];
    document.querySelectorAll('div,span,p').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (t.indexOf('A chegar') >= 0 && t.length < 220 && !el.querySelector('#proxima-paragem')) els.push(el);
    });
    els.sort(function (a, b) { return a.textContent.length - b.textContent.length; });
    var manter = null;
    els.forEach(function (el) {
      if (!manter && el.id === 'proxima-paragem') manter = el;
    });
    if (!manter) manter = els[0];
    els.forEach(function (el) { if (el !== manter && !manter.contains(el) && !el.contains(manter)) el.style.display = 'none'; });
  }, 500);
})();
