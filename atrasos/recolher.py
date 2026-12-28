# Recolha Atrasos e Greves - Carris Metropolitana + estado Metro Lisboa
# Atraso CM = estimated_arrival_unix - scheduled_arrival_unix, por trip_id; destino = headsign oficial.
# Metro: endpoint publico oficial app.metrolisboa.pt/status/getLinhas.php (sem chave, via servidor/Actions).
# Tempos de espera Metro da plataforma API podem exigir chave: nao sao inventados aqui.
import json, os, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://api.carrismetropolitana.pt/v2'
METRO_URL = 'https://app.metrolisboa.pt/status/getLinhas.php'
FICHEIRO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dados.json')
MAX_PARAGENS = 300

def obter(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'devlabio-atrasos-greves'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))

def chegadas(stop_id):
    try:
        return stop_id, obter(BASE + '/arrivals/by_stop/' + str(stop_id))
    except Exception:
        return stop_id, None

def estado_metro():
    try:
        dados = obter(METRO_URL)
        resp = dados.get('resposta', {}) if isinstance(dados, dict) else {}
        linhas = {}
        for nome, chave_tipo in [('amarela', 'tipo_msg_am'), ('azul', 'tipo_msg_az'), ('verde', 'tipo_msg_vd'), ('vermelha', 'tipo_msg_vm')]:
            texto = str(resp.get(nome, '')).strip()
            baixo = texto.lower()
            if not texto:
                estado = 'sem dados'
            elif baixo == 'ok':
                estado = 'normal'
            elif any(p in baixo for p in ['parada', 'suspens', 'encerrad', 'interrompid', 'sem circulacao', 'sem circulação']):
                estado = 'parada'
            else:
                estado = 'perturbada'
            linhas[nome] = {'estado': estado, 'texto': texto, 'tipo': str(resp.get(chave_tipo, ''))}
        return linhas
    except Exception:
        return {}

def main():
    agora = int(time.time())
    estado = 'ok'
    try:
        veiculos = obter(BASE + '/vehicles')
    except Exception as e:
        veiculos = []
        estado = 'falha a obter veiculos: ' + type(e).__name__
    validos = [v for v in veiculos if v.get('line_id') and v.get('stop_id') and v.get('trip_id')]
    paragens = sorted(set(str(v['stop_id']) for v in validos))
    if len(paragens) > MAX_PARAGENS:
        inicio = (agora // 300 * 50) % len(paragens)
        amostra = [paragens[(inicio + i) % len(paragens)] for i in range(MAX_PARAGENS)]
    else:
        amostra = paragens
    amostra_set = set(amostra)
    por_trip = {}
    destino_por_trip = {}
    falhas = 0
    if amostra:
        with ThreadPoolExecutor(max_workers=12) as ex:
            for stop_id, lista in ex.map(chegadas, amostra):
                if lista is None:
                    falhas += 1
                    continue
                for a in lista:
                    if a.get('trip_id') and a.get('headsign'):
                        destino_por_trip[a['trip_id']] = str(a['headsign']).strip()
                    if a.get('trip_id') and a.get('estimated_arrival_unix') and a.get('scheduled_arrival_unix'):
                        atraso = int(a['estimated_arrival_unix']) - int(a['scheduled_arrival_unix'])
                        if -3600 <= atraso <= 7200:
                            por_trip[a['trip_id']] = atraso
    linhas = {}
    com = 0
    sem = 0
    for v in validos:
        if str(v['stop_id']) not in amostra_set:
            continue
        linha = str(v['line_id']) + '|' + destino_por_trip.get(v['trip_id'], '')
        reg = linhas.setdefault(linha, [0, 0, 0, 0])
        atraso = por_trip.get(v['trip_id'])
        if atraso is None:
            reg[3] += 1
            sem += 1
        else:
            reg[0] += 1
            reg[1] += atraso
            if reg[0] == 1 or atraso > reg[2]:
                reg[2] = atraso
            com += 1
    if falhas:
        estado = estado + '; falhas chegadas: ' + str(falhas) if estado != 'ok' else 'parcial: falhas chegadas ' + str(falhas)
    metro = estado_metro()
    try:
        with open(FICHEIRO, encoding='utf-8') as f:
            dados = json.load(f)
    except Exception:
        dados = {'amostras': []}
    amostras = [a for a in dados.get('amostras', []) if a.get('t', 0) > agora - 86400]
    amostras.append({'t': agora, 'veiculos': len(veiculos), 'amostrados': com + sem, 'com': com, 'sem': sem, 'linhas': linhas, 'metro': metro})
    dados = {'atualizado': agora, 'estado': estado, 'fonte': 'Carris Metropolitana API oficial + Metro Lisboa estado linhas', 'amostras': amostras[-300:]}
    with open(FICHEIRO, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
    print(estado, 'veiculos', len(veiculos), 'com', com, 'sem', sem, 'metro', metro)

if __name__ == '__main__':
    main()
