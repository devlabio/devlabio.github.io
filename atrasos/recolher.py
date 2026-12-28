# Recolha de testes de atrasos - Carris Metropolitana (API oficial)
# Atraso = estimated_arrival_unix - scheduled_arrival_unix, so com correspondencia por trip_id.
# Destino = headsign oficial das chegadas; sem destino oficial fica vazio, nunca inventado.
# Sem correspondencia estimada/programada: conta como sem dados, nunca inventa atraso.
import json, os, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = 'https://api.carrismetropolitana.pt/v2'
FICHEIRO = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dados.json')
MAX_PARAGENS = 300

def obter(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'devlabio-atrasos-testes'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))

def chegadas(stop_id):
    try:
        return stop_id, obter(BASE + '/arrivals/by_stop/' + str(stop_id))
    except Exception:
        return stop_id, None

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
    try:
        with open(FICHEIRO, encoding='utf-8') as f:
            dados = json.load(f)
    except Exception:
        dados = {'amostras': []}
    amostras = [a for a in dados.get('amostras', []) if a.get('t', 0) > agora - 86400]
    amostras.append({'t': agora, 'veiculos': len(veiculos), 'amostrados': com + sem, 'com': com, 'sem': sem, 'linhas': linhas})
    dados = {'atualizado': agora, 'estado': estado, 'fonte': 'Carris Metropolitana API oficial', 'amostras': amostras[-300:]}
    with open(FICHEIRO, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
    print(estado, 'veiculos', len(veiculos), 'com', com, 'sem', sem)

if __name__ == '__main__':
    main()
