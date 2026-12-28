/* Linha azul a seguir a estrada, nunca a ligar paragens a direito.
   - Carris Metropolitana: forma oficial (GeoJSON) de /shapes/<shape_id>
     do padrao selecionado em api.carrismetropolitana.pt.
   - Carris (autocarros e eletricos): geometria das vias (ways) das
     relacoes de rota do OpenStreetMap, ja obtida pela pagina via
     Overpass; aqui apenas se suaviza a polilinha.
   Carregar depois do Leaflet e antes do script principal. */
(function () {
  'use strict';
  if (!window.L || !L.polyline || window.__rotaForma) return;
  var AZUIS = { '#0066ff': 1, '#1450c8': 1 };
  var fetchOriginal = window.fetch.bind(window);
  var formas = {};   // shape_id -> Promise<linhas>
  var padroes = {};  // assinatura das paragens -> {shape_id,linhas} | {erro:true}
  var ultimo = null; // diagnostico da ultima linha azul desenhada

  function assinatura(pts) {
    return pts.map(function (p) {
      return (+p[0]).toFixed(6) + ',' + (+p[1]).toFixed(6);
    }).join(';');
  }

  // Suavizacao leve de Chaikin (corta os cantos a 1/4), extremos intactos.
  // Segmentos muito curtos ficam como estao, para nao multiplicar pontos
  // nas formas oficiais, que ja sao densas.
  function suavizar(pts) {
    var limpos = [];
    (pts || []).forEach(function (p) {
      if (!p || !isFinite(+p[0]) || !isFinite(+p[1])) return;
      var q = [+p[0], +p[1]], u = limpos[limpos.length - 1];
      if (!u || Math.abs(u[0] - q[0]) > 1e-7 || Math.abs(u[1] - q[1]) > 1e-7) limpos.push(q);
    });
    if (limpos.length < 3) return limpos;
    var saida = [limpos[0]];
    for (var i = 0; i < limpos.length - 1; i++) {
      var a = limpos[i], b = limpos[i + 1];
      var d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > 0.00008) {
        saida.push([a[0] + (b[0] - a[0]) * 0.25, a[1] + (b[1] - a[1]) * 0.25]);
        saida.push([a[0] + (b[0] - a[0]) * 0.75, a[1] + (b[1] - a[1]) * 0.75]);
      }
      saida.push(b);
    }
    return saida;
  }

  function geoParaLinhas(geo) {
    var g = geo && geo.geometry ? geo.geometry : geo;
    if (!g) return [];
    var linhas = g.type === 'LineString' ? [g.coordinates]
      : g.type === 'MultiLineString' ? g.coordinates : [];
    return linhas.map(function (linha) {
      return (linha || []).map(function (c) { return [c[1], c[0]]; });
    }).filter(function (linha) { return linha.length > 1; });
  }

  function obterForma(shapeId) {
    if (!formas[shapeId]) {
      formas[shapeId] = (async function () {
        var ctrl = ('AbortController' in window) ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
        try {
          var res = await fetchOriginal(
            'https://api.carrismetropolitana.pt/shapes/' + encodeURIComponent(shapeId),
            ctrl ? { signal: ctrl.signal } : undefined);
          if (!res.ok) return [];
          return geoParaLinhas(await res.json());
        } catch (e) {
          return [];
        } finally {
          if (timer) clearTimeout(timer);
        }
      })();
    }
    return formas[shapeId];
  }

  // Ao carregar um padrao da Metropolitana, buscar ja a sua forma oficial
  // para a linha nascer com a forma da estrada (sem passar pela reta
  // entre paragens). Se a forma falhar, regista-se o erro e a pagina
  // mantem o comportamento anterior para esse padrao.
  window.fetch = async function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var res = await fetchOriginal(input, init);
    var m = url.match(/api\.carrismetropolitana\.pt\/patterns\/([^/?#]+)/);
    if (m && res.ok) {
      try {
        var padrao = await res.clone().json();
        var pts = (padrao.path || []).map(function (x) {
          return x && x.stop ? [+x.stop.lat, +x.stop.lon] : null;
        }).filter(function (p) { return p && isFinite(p[0]) && isFinite(p[1]); });
        if (pts.length > 1) {
          var linhas = padrao.shape_id ? await obterForma(padrao.shape_id) : [];
          padroes[assinatura(pts)] = linhas.length
            ? { shape_id: padrao.shape_id, linhas: linhas }
            : { erro: true };
        }
      } catch (e) { /* sem forma: fica o desenho anterior */ }
    }
    return res;
  };

  var polylineOriginal = L.polyline.bind(L);
  L.polyline = function (pts, opcoes) {
    opcoes = Object.assign({}, opcoes || {});
    var azul = !!AZUIS[opcoes.color]; var halo = opcoes.color === '#ffffff' && opcoes.weight >= 10; var rota = (azul || halo) && Array.isArray(pts) && pts.length > 1 &&
      Array.isArray(pts[0]) && !Array.isArray(pts[0][0]);
    if (!rota) return polylineOriginal(pts, opcoes);
    opcoes.lineJoin = 'round';
    opcoes.lineCap = 'round';
    opcoes.smoothFactor = 1.2;
    var forma = padroes[assinatura(pts)];
    if (forma && forma.linhas) {
      var suaves = forma.linhas.map(suavizar);
      if (azul) ultimo = {
        fonte: 'Carris Metropolitana: shape oficial',
        shape_id: forma.shape_id,
        paragens: pts.length,
        segmentos: suaves.length,
        pontos: suaves.reduce(function (n, l) { return n + l.length; }, 0),
        em: new Date().toISOString()
      };
      return polylineOriginal(suaves.length === 1 ? suaves[0] : suaves, opcoes);
    }
    if (forma && forma.erro) return polylineOriginal(pts, opcoes);
    // Carris / eletricos: pts ja e a geometria de uma via da relacao
    // de rota OSM; suavizar e juntar aos segmentos recentes.
    var suave = suavizar(pts);
    var agora = Date.now();
    if (azul && ultimo && ultimo.fonte.indexOf('OSM') === 0 && agora - ultimo._t < 3000) {
      ultimo.segmentos += 1;
      ultimo.pontos += suave.length;
      ultimo._t = agora;
      ultimo.em = new Date(agora).toISOString();
    } else {
      if (azul) ultimo = {
        fonte: 'OSM: geometria da relacao de rota (Carris/eletrico)',
        shape_id: null, paragens: null, segmentos: 1,
        pontos: suave.length, _t: agora, em: new Date(agora).toISOString()
      };
    }
    return polylineOriginal(suave, opcoes);
  };

  window.__rotaForma = {
    get ultimo() { return ultimo; },
    padroes: padroes,
    suavizar: suavizar
  };
})();
