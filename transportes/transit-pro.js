(function(){'use strict';
var extra=document.getElementById('extra');if(!extra)return;
var T=window.Transit||{},esc=T.esc||function(s){return String(s||'');},norm=T.norm||function(s){return String(s||'').toLowerCase();};
function cartao(url,titulo,texto){return '<a class="cartao" href="'+url+'" target="_blank" rel="noopener"><b>'+titulo+' ↗</b><span>'+texto+'</span></a>';}
extra.innerHTML=
'<section class="seccao" id="para-onde"><h2>🧭 Para onde vai?</h2><p>Escolha duas paragens da Carris Metropolitana e veja se há uma linha direta comum. Para outros percursos (Carris cidade, CP, Metro, barcos), abrimos o planeador externo — aqui não inventamos horários.</p>'
+'<div class="campo"><label for="origem">De onde</label><input id="origem" list="paragens-lista" placeholder="Ex.: Colégio Militar" autocomplete="off"></div>'
+'<div class="campo"><label for="destino">Para onde</label><input id="destino" list="paragens-lista" placeholder="Ex.: Odivelas" autocomplete="off"></div><datalist id="paragens-lista"></datalist>'
+'<button class="acao" id="planear" type="button">Ver ligação</button><p id="rota" aria-live="polite"></p></section>'
+'<section class="seccao" id="horarios"><h2>🕐 Horários</h2><p>Horários oficiais de cada operador (ligações externas). Nesta página, posições ao vivo só de Carris, Carris Metropolitana e Elétricos — <b>CP, Metro e Barcos: sem dados ao vivo</b>.</p><div class="grelha">'
+cartao('https://www.carris.pt/','Carris','Autocarros e elétricos de Lisboa')
+cartao('https://www.carrismetropolitana.pt/','Carris Metropolitana','Área metropolitana de Lisboa')
+cartao('https://www.cp.pt/','CP','Comboios — sem dados ao vivo aqui')
+cartao('https://www.metrolisboa.pt/','Metro de Lisboa','Sem dados ao vivo aqui')
+cartao('https://ttsl.pt/','Transtejo / Soflusa','Barcos — sem dados ao vivo aqui')
+cartao('https://www.fertagus.pt/','Fertagus','Comboios da ponte')
+'</div></section>'
+'<section class="seccao" id="empresas"><h2>🏢 Empresas</h2><p>Sites oficiais dos operadores e da autoridade de transportes.</p><div class="grelha">'
+cartao('https://www.carris.pt/','Carris','carris.pt')+cartao('https://www.carrismetropolitana.pt/','Carris Metropolitana','carrismetropolitana.pt')
+cartao('https://www.cp.pt/','CP','cp.pt')+cartao('https://www.metrolisboa.pt/','Metro de Lisboa','metrolisboa.pt')
+cartao('https://ttsl.pt/','Transtejo / Soflusa','ttsl.pt')+cartao('https://www.aml.pt/','Área Metropolitana de Lisboa','aml.pt')
+'</div></section>'
+'<section class="seccao" id="app"><h2>📱 Instalar, partilhar e sugestões</h2><p>Guarde o Transit no ecrã principal do telemóvel, partilhe com quem anda de autocarro e diga-nos o que falta.</p>'
+'<button class="acao" id="instalar" type="button">Instalar app</button><button class="acao sec" id="partilhar" type="button">Partilhar</button>'
+'<a class="acao sec" style="display:inline-block;text-decoration:none" target="_blank" rel="noopener" href="https://github.com/devlabio/devlabio.github.io/issues/new?title=Sugest%C3%A3o%20Transit">Enviar sugestão ↗</a>'
+'<p id="app-nota" aria-live="polite"></p></section>'
+'<footer><b>devlabio · Transit</b><br>Posições ao vivo: Carris (GTFS-RT) e Carris Metropolitana (API pública), atualizadas a cada 15 segundos.<br>CP, Metro e Barcos ainda sem fonte ao vivo ligada — sem dados, sem invenções.<br>Projeto independente, sem afiliação aos operadores. Confirme sempre no site oficial.<br>Mapa © OpenStreetMap.</footer>';
var lista=document.getElementById('paragens-lista'),carregado=false;
function preencher(){if(carregado||!T.carregarParagens)return;carregado=true;T.carregarParagens().then(function(paragens){
var vistos={},html='';paragens.forEach(function(p){if(p.name&&!vistos[p.name]){vistos[p.name]=1;html+='<option value="'+esc(p.name)+'">';}});lista.innerHTML=html;});}
['origem','destino'].forEach(function(id){document.getElementById(id).addEventListener('focus',preencher);});
document.getElementById('planear').addEventListener('click',function(){
var o=document.getElementById('origem').value.trim(),d=document.getElementById('destino').value.trim(),rota=document.getElementById('rota');
if(!o||!d){rota.textContent='Escreva a origem e o destino.';return;}
rota.textContent='A procurar ligação direta…';
var externo='https://www.google.com/maps/dir/?api=1&travelmode=transit&origin='+encodeURIComponent(o+', Lisboa')+'&destination='+encodeURIComponent(d+', Lisboa');
function fim(msg){rota.innerHTML=msg+' <a target="_blank" rel="noopener" href="'+externo+'">Abrir planeador de percursos ↗</a>';}
if(!T.carregarParagens){fim('Planeador básico indisponível agora.');return;}
T.carregarParagens().then(function(paragens){
function achar(nome){var t=norm(nome),exato=null,parcial=null;paragens.forEach(function(p){if(norm(p.name)===t)exato=exato||p;else if(!parcial&&norm(p.name).indexOf(t)>=0)parcial=p;});return exato||parcial;}
var po=achar(o),pd=achar(d);
if(!po||!pd){fim('Não encontrei '+(po?('“'+esc(d)+'”'):('“'+esc(o)+'”'))+' nas paragens Metropolitana (a Carris cidade não está neste conjunto).');return;}
var comuns=(po.lines||[]).filter(function(l){return (pd.lines||[]).indexOf(l)>=0;});
if(comuns.length)fim('Ligação direta Metropolitana: <b>linha(s) '+esc(comuns.join(', '))+'</b> de '+esc(po.name)+' para '+esc(pd.name)+'. Confirme o sentido e o horário no site oficial.');
else fim('Sem linha direta Metropolitana entre '+esc(po.name)+' e '+esc(pd.name)+' (pode precisar de transbordo).');
}).catch(function(){fim('Não consegui carregar as paragens agora.');});});
var promptInstalar=null,notaApp=document.getElementById('app-nota');
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();promptInstalar=e;});
document.getElementById('instalar').addEventListener('click',function(){
if(promptInstalar){promptInstalar.prompt();promptInstalar.userChoice.then(function(){promptInstalar=null;});}
else notaApp.textContent='No telemóvel: menu do navegador → “Adicionar ao ecrã principal” / “Instalar app”.';});
document.getElementById('partilhar').addEventListener('click',function(){
var dados={title:'Transit (devlabio)',text:'Autocarros e elétricos ao vivo em Lisboa',url:location.href.split('?')[0]};
if(navigator.share)navigator.share(dados).catch(function(){});
else if(navigator.clipboard)navigator.clipboard.writeText(dados.url).then(function(){notaApp.textContent='Ligação copiada: '+dados.url;});
else notaApp.textContent=dados.url;});
})();
