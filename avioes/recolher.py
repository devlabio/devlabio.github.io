# Recolhe aviões reais sobre Portugal (adsb.fi -> adsb.lol -> OpenSky).
# As APIs públicas não enviam CORS, por isso a recolha corre no GitHub Actions
# e grava avioes/dados.json; a página lê esse ficheiro e tenta também direto.
import json,time,urllib.request
UA={'User-Agent':'devlabio-avioes/1.0 (+https://devlabio.github.io/avioes/)'}
def buscar(url):
    req=urllib.request.Request(url,headers=UA)
    with urllib.request.urlopen(req,timeout=25) as r:
        return json.load(r)
def norm(lista):
    out=[]
    for a in lista or []:
        try:
            lat,lon=float(a['lat']),float(a['lon'])
        except Exception:
            continue
        if not(36<=lat<=43.5 and -11<=lon<=-5.5):
            continue
        alt=a.get('alt_baro')
        out.append({'hex':a.get('hex',''),'flight':(a.get('flight') or '').strip(),'lat':round(lat,5),'lon':round(lon,5),'alt_baro':0 if alt=='ground' else alt,'gs':a.get('gs'),'track':a.get('track'),'t':a.get('t','')})
    return out
fontes=[
 ('adsb.fi','https://opendata.adsb.fi/api/v3/lat/39.6/lon/-8.6/dist/250',lambda j:norm(j.get('ac') or j.get('aircraft'))),
 ('adsb.lol','https://api.adsb.lol/v2/point/39.6/-8.6/250',lambda j:norm(j.get('ac'))),
 ('OpenSky','https://opensky-network.org/api/states/all?lamin=36.5&lomin=-10.5&lamax=42.5&lomax=-6',lambda j:norm([{'hex':s[0],'flight':s[1],'lon':s[5],'lat':s[6],'alt_baro':None if s[7] is None else round(s[7]*3.28084),'gs':None if s[9] is None else round(s[9]*1.944),'track':s[10]} for s in (j.get('states') or [])])),
]
for nome,url,fn in fontes:
    try:
        avioes=fn(buscar(url))
    except Exception as e:
        print(nome,'falhou:',e);continue
    print(nome,len(avioes),'aviões')
    if avioes:
        with open('avioes/dados.json','w') as f:
            json.dump({'atualizado':int(time.time()),'fonte':nome,'avioes':avioes},f,separators=(',',':'))
        break
else:
    print('Sem dados novos; mantém dados.json anterior.')
