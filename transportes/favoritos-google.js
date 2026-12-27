/* Favoritos Google opcional simples pequeno. Privacidade: so linhas favoritas; sem nome/email guardados. Migra atuais sem perder (uniao local+Google). Backup antes: backup-transit-20261227-2031-perto-horarios */
(function(){try{
var CHAVE='devlabio-transit-favoritos',OPT='transit-google-favoritos',utilizador=null,ultimo='';
function locais(){try{var v=JSON.parse(localStorage.getItem(CHAVE)||'[]');return Array.isArray(v)?v.map(String):[];}catch(e){return[];}}
function desenhar(linhas){var caixa=document.getElementById('favoritos');if(!caixa)return;caixa.innerHTML='';linhas.forEach(function(l){var b=document.createElement('button');b.type='button';b.className='fav';b.textContent='⭐ '+l;b.onclick=function(){var c=document.getElementById('horarios-linha'),v=document.getElementById('horarios-botao');if(c)c.value=l;if(v)v.click();};caixa.appendChild(b);});}
function guardarLocal(linhas){ultimo=JSON.stringify(linhas);localStorage.setItem(CHAVE,ultimo);desenhar(linhas);}
function carregar(src){return new Promise(function(ok,erro){var s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=erro;document.head.appendChild(s);});}
var pronto=null;
function iniciarFirebase(){if(pronto)return pronto;var base='https://www.gstatic.com/firebasejs/10.12.2/';pronto=carregar(base+'firebase-app-compat.js').then(function(){return carregar(base+'firebase-auth-compat.js');}).then(function(){return carregar(base+'firebase-firestore-compat.js');}).then(function(){if(!firebase.apps.length)firebase.initializeApp({apiKey:'AIzaSyB3IbgH9zQ_sLD5n53zuzcq7tr7y6y9qf4',authDomain:'devlabio-transit.firebaseapp.com',projectId:'devlabio-transit',storageBucket:'devlabio-transit.firebasestorage.app',messagingSenderId:'888823975126',appId:'1:888823975126:web:c6b0a58d2feb14736ccd77'});firebase.auth().onAuthStateChanged(function(u){utilizador=u;botao.textContent=u?'G Favoritos ✓':'G Favoritos';if(u)sincronizar();});});return pronto;}
function doc(){return firebase.firestore().collection('favoritos').doc(utilizador.uid);}
function sincronizar(){if(!utilizador)return;doc().get().then(function(s){var nuvem=s.exists&&Array.isArray(s.data().linhas)?s.data().linhas.map(String):[];var uniao=Array.from(new Set(locais().concat(nuvem))).slice(0,50);guardarLocal(uniao);return doc().set({linhas:uniao});}).catch(function(){botao.textContent='G Favoritos';});}
var caixa=document.getElementById('favoritos');if(!caixa)return;
var botao=document.createElement('button');botao.type='button';botao.textContent='G Favoritos';botao.title='Opcional. Só guardamos as linhas favoritas; não guardamos nome nem email.';botao.style.cssText='margin:6px 0 0 6px;padding:6px 10px;font-size:13px;border-radius:999px;cursor:pointer';
var nota=document.createElement('small');nota.textContent=' Opcional: só favoritos, sem dados pessoais.';nota.style.opacity='.75';
caixa.after(botao);botao.after(nota);
botao.onclick=function(){if(utilizador){if(confirm('Terminar sessão Google? Os favoritos ficam neste aparelho.')){localStorage.removeItem(OPT);firebase.auth().signOut();}return;}if(!confirm('Favoritos Google (opcional): só guardamos as linhas favoritas. Não guardamos nome nem email. Os favoritos atuais são mantidos e juntos aos da conta. Continuar?'))return;localStorage.setItem(OPT,'1');botao.textContent='G …';iniciarFirebase().then(function(){return firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider());}).catch(function(){botao.textContent='G Favoritos';});};
setInterval(function(){if(!utilizador)return;var atual=JSON.stringify(locais());if(atual!==ultimo){ultimo=atual;doc().set({linhas:locais().slice(0,50)}).catch(function(){});}},2000);
if(localStorage.getItem(OPT)==='1')iniciarFirebase().catch(function(){});
}catch(e){}})();
