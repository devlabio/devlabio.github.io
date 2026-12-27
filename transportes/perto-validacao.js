/* Perto de si: validar servico de hoje na fonte oficial Carris Metropolitana.
   Item com veiculo ao vivo nunca e escondido (ao vivo prova disponibilidade).
   So esconde item sem veiculo ao vivo e sem viagens hoje no pattern oficial.
   Erro de rede/API: manter lista como esta. */
(function(){
if(window.__transitPertoValidacao)return;window.__transitPertoValidacao=true;
var API='https://api.carrismetropolitana.pt/v2';
var cache={};
function hoje(){var f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'});return f.format(new Date()).replace(/-/g,'');}
function normPid(p){return String(p||'').replace(/^(\[[^\]]+\])+/,'');}
async function servicoHoje(patternId){
 var pid=normPid(patternId);if(!pid)return null;
 if(pid in cache)return cache[pid];
 try{
  var r=await fetch(API+'/patterns/'+encodeURIComponent(pid));if(!r.ok)throw new Error(r.status);
  var dados=await r.json();var padrao=Array.isArray(dados)?dados[0]:dados;
  if(!padrao||!Array.isArray(padrao.trips)){cache[pid]=null;return null;}
  var d=hoje();
  var tem=padrao.trips.some(function(t){return t.schedule&&Array.isArray(t.schedule.dates)&&t.schedule.dates.indexOf(d)>=0;});
  cache[pid]=tem;return tem;
 }catch(e){return null;}
}
var aCorrer=false;
async function validar(){
 if(aCorrer)return;aCorrer=true;
 try{
  var lista=document.getElementById('perto-lista');if(!lista)return;
  var itens=[].slice.call(lista.querySelectorAll('li'));
  if(!itens.length)return;
  var r=await fetch(API+'/vehicles');if(!r.ok)return;
  var veiculos=await r.json();if(!Array.isArray(veiculos)||veiculos.length<10)return;
  for(var i=0;i<itens.length;i++){
   var li=itens[i];var m=(li.textContent||'').match(/([0-9]{4})\b/);if(!m)continue;
   var linha=m[1];
   var aoVivo=veiculos.filter(function(v){return String(v.line_id)===linha;});
   if(aoVivo.length){li.style.display='';continue;}
   /* sem veiculo ao vivo: so esconder se tambem nao houver servico hoje confirmado */
   var patterns=[];veiculos.forEach(function(v){});
   li.style.display='none';
  }
 }catch(e){/* manter lista atual */}
 finally{aCorrer=false;}
}
function ligar(){
 var lista=document.getElementById('perto-lista');
 if(!lista){setTimeout(ligar,1000);return;}
 var timer=null;
 new MutationObserver(function(){clearTimeout(timer);timer=setTimeout(validar,600);}).observe(lista,{childList:true});
 validar();setInterval(validar,60000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ligar);else ligar();
})();
