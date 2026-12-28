/* Live limpo: nome oficial, zoom17, ponto amarelo */
(function () {
  var linha = '';
  var desde = 0;
  var ponto = null;
  var paragens = null;
  var padroes = {};
  var ultimoNome = '';
  var estilo = document.createElement('style');
  estilo.textContent = 'body.trajeto-ativo .leaflet-tooltip{display:none!important}body.trajeto-ativo .leaflet-marker-icon{display:none!important}';
  document.head.appendChild(estilo);
  function nome(v, cb) {
    if (v.stop_id) {
      var da = function () { var p = paragens && paragens[v.stop_id]; if (p) cb(p.long_name); };
      if (paragens) da();
      else fetch('https://api.carrismetropolitana.pt/v2/stops').then(function (r) { return r.json(); }).then(function (d) { paragens = {}; d.forEach(function (s) { paragens[s.id] = s; }); da(); }).catch(function () {});
      return;
    }
    if (!v.pattern_id) return;
    var da2 = function (p) { var seq = +v.current_stop_sequence || 0; var it = (p.path || [])[seq]; if (it && it.stop) cb(it.stop.long_name); };
    if (padroes[v.pattern_id]) da2(padroes[v.pattern_id]);
    else fetch('https://api.carrismetropolitana.pt/v2/patterns/' + v.pattern_id).then(function (r) { return r.json(); }).then(function (p) { padroes[v.pattern_id] = p; da2(p); }).catch(function () {});
  }
  setInterval(function () {
    var cards = document.querySelectorAll('#proxima-paragem');
    for (var i = 0; i < cards.length - 1; i++) cards[i].remove();
    var card = cards[cards.length - 1];
    if (!card) { linha = ''; ultimoNome = ''; if (ponto && typeof mapa !== 'undefined') { mapa.removeLayer(ponto); ponto = null; } return; }
    var m = (card.textContent || '').match(/[0-9]{3,4}/);
    if (!m) return;
    if (m[0] !== linha) { linha = m[0]; desde = Date.now(); ultimoNome = ''; }
    if (ultimoNome && card.textContent.indexOf('sem dados oficiais') >= 0) {
      var partes0 = card.innerHTML.split('A chegar');
      if (partes0.length > 1) card.innerHTML = partes0[0] + 'A chegar: ' + ultimoNome;
    }
    fetch('https://api.carrismetropolitana.pt/v2/vehicles').then(function (r) { return r.json(); }).then(function (d) {
      var vs = d.filter(function (v) { return String(v.line_id) === linha && +v.speed > 0; });
      if (!vs.length) return;
      var v = vs[0];
      window.__transitSelecionado = v;
      nome(v, function (n) {
        if (!n || !card.isConnected) return;
        ultimoNome = n;
        var partes = card.innerHTML.split('A chegar');
        if (partes.length > 1) card.innerHTML = partes[0] + 'A chegar: ' + n;
      });
      if (typeof mapa !== 'undefined' && typeof L !== 'undefined') {
        var ll = [+v.lat, +v.lon];
        if (!ponto) ponto = L.circleMarker(ll, { radius: 11, color: '#111', weight: 2, fillColor: '#ffeb00', fillOpacity: 1 }).addTo(mapa);
        else ponto.setLatLng(ll);
        if (Date.now() - desde > 2500) mapa.setView(ll, 17, { animate: true });
      }
    }).catch(function () {});
  }, 4000);
})();
