/* Zaino in Spalla — stesso giocatore su più dispositivi: un codice, progressi uniti in automatico.
   Stelle e timbri: vince il migliore. Punti: ogni dispositivo tiene il conto dei suoi e si sommano,
   così rimandare due volte gli stessi dati non li raddoppia mai. */
(function(){
"use strict";
const LETTERE='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',K=pid=>'zaino_sync_'+pid;
const leggi=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
const scrivi=(k,o)=>{try{localStorage.setItem(k,JSON.stringify(o))}catch(e){}};
const legame=pid=>leggi(K(pid)),dati=pid=>pid===PL.cur?SAVE:(leggi('zaino_save_'+pid)||{});
const caso=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>LETTERE[x%32]).join('');
const bello=c=>c.slice(0,4)+'-'+c.slice(4);
const QUADERNI=['best','stamps','enw','stc','mac','itc','scc'],CHI=['name','avatar','g','tutto'];
const MSG={OFFLINE:'Serve internet: riprova quando c’è la connessione 📶',CODICE_SBAGLIATO:'Codice sbagliato: controlla le lettere 🔍',SPAZIO_FINITO:'Non c’è più posto per nuovi codici.'};
const spiega=e=>{const m=String(e&&e.message||'');for(const k in MSG)if(m.includes(k))return MSG[k];return 'Qualcosa non ha funzionato, riprova tra poco.'};

/* unisce due quaderni: per ogni voce resta il valore più alto */
function meglio(a,b){
 if(typeof a==='object'&&a&&typeof b==='object'&&b){const o={...a};for(const k in b)o[k]=k in a?meglio(a[k],b[k]):b[k];return o}
 return typeof a==='number'&&typeof b==='number'?Math.max(a,b):a==null?b:a}
const punti=s=>({...(s.ptsM||{geo:s.pts||0}),_:s.pts||0});
const somma=c=>{const o={};for(const d in c)for(const m in c[d])o[m]=(o[m]||0)+(+c[d][m]||0);return o};

/* mette nel conto di questo dispositivo i punti fatti dall'ultima volta */
function conta(l,s){
 const p=punti(s),mio=l.conti[l.io]=l.conti[l.io]||{};
 for(const m in p){const d=p[m]-(l.visti[m]||0);if(d>0)mio[m]=(mio[m]||0)+d}
 l.visti=p;
 const chi=JSON.stringify(CHI.map(k=>s[k]??null));if(chi!==l.chi){l.chi=chi;l.quando=Date.now()}}
const fuori=(l,s)=>{const o={conti:l.conti,chi:{t:l.quando}};for(const k of CHI)o.chi[k]=s[k]??null;for(const k of QUADERNI)if(s[k])o[k]=s[k];return o};

/* porta dentro quello che arriva dagli altri dispositivi */
function unisci(pid,l,R){
 const s=dati(pid);conta(l,s);
 const prima=JSON.stringify(s);
 l.conti=meglio(l.conti,R.conti||{});
 for(const k of QUADERNI)if(R[k])s[k]=meglio(s[k]||{},R[k]);
 const t=somma(l.conti);s.pts=t._||0;delete t._;s.ptsM={geo:0,st:0,en:0,ma:0,...t};
 if(R.chi&&R.chi.t>l.quando){for(const k of CHI)if(R.chi[k]!=null)s[k]=typeof R.chi[k]==='string'?R.chi[k].slice(0,16):R.chi[k];else delete s[k];l.quando=R.chi.t}
 l.visti=punti(s);l.chi=JSON.stringify(CHI.map(k=>s[k]??null));
 scrivi('zaino_save_'+pid,s);scrivi(K(pid),l);
 const me=PL.list.find(p=>p.pid===pid);if(me){me.nick=s.name;me.avatar=s.avatar;me.pts=s.pts;savePL()}
 return prima!==JSON.stringify(s)}

const ordina=o=>o&&typeof o==='object'?Object.keys(o).sort().map(k=>[k,ordina(o[k])]):o;
const uguali=(a,b)=>JSON.stringify(ordina(a))===JSON.stringify(ordina(b));
let lavoro=null;
function allinea(pid=PL.cur){
 if(!legame(pid))return Promise.resolve(false);
 return lavoro=(lavoro||Promise.resolve()).catch(()=>{}).then(()=>giro(pid))}
async function giro(pid){
 let cambiato=false;
 for(let i=0;i<5;i++){
  if(!legame(pid))return false;
  const cod=legame(pid).cod,r=await SFIDE.rpc('sync_get',{p_codice:cod}),l=legame(pid);if(!l||l.cod!==cod)return false;
  cambiato=unisci(pid,l,r.dati)||cambiato;
  const mio=fuori(l,dati(pid));let fatto=uguali(mio,r.dati);
  if(!fatto)fatto=(await SFIDE.rpc('sync_put',{p_codice:cod,p_ver:r.ver,p_dati:mio})).ver;
  if(fatto){const x=legame(pid);if(x){x.fatto=Date.now();scrivi(K(pid),x)}
   if(cambiato&&pid===PL.cur&&document.getElementById('hello'))go(home);
   return true}}
 throw new Error('OCCUPATO')}

let attesa=0;
const presto=ms=>{clearTimeout(attesa);if(legame(PL.cur))attesa=setTimeout(()=>allinea().catch(()=>{}),ms)};

const nuovo=(cod,s)=>({cod,io:caso(6),conti:{},visti:{},chi:JSON.stringify(CHI.map(k=>s[k]??null)),quando:s.name?Date.now():0});
async function crea(pid){
 const s=dati(pid),l=nuovo(caso(8),s);conta(l,s);
 await SFIDE.rpc('sync_put',{p_codice:l.cod,p_ver:0,p_dati:fuori(l,s)});l.fatto=Date.now();scrivi(K(pid),l)}
/* entra con un codice: usa il giocatore con lo stesso nome o quello ancora vuoto, altrimenti ne aggiunge uno */
async function entra(cod){
 const r=await SFIDE.rpc('sync_get',{p_codice:cod}),R=r.dati||{},chi=R.chi||{};
 let p=PL.list.find(x=>(legame(x.pid)||{}).cod===cod);
 if(!p){
  p=PL.list.find(x=>!legame(x.pid)&&x.nick&&x.nick.toLowerCase()===String(chi.name||'').toLowerCase())||PL.list.find(x=>!legame(x.pid)&&!x.nick&&!x.pts);
  if(!p){p={pid:newPid()};PL.list.push(p);savePL()}
  const s=dati(p.pid),l=nuovo(cod,s),qui=punti(s),la=somma(R.conti||{});
  l.quando=0;l.visti=qui;const mio=l.conti[l.io]={};for(const m in qui)if(qui[m]>(la[m]||0))mio[m]=qui[m]-(la[m]||0); // punti già copiati: non si contano due volte
  unisci(p.pid,l,R)}
 switchPlayer(p.pid);await allinea(p.pid);return p}

/* ---------- schermate ---------- */
const testa=t=>`<div class="topnav"><button class="iconbtn" id="back">←</button><h2>${t}</h2></div>`;
const pagina=h=>{app.innerHTML=`<div class="screen">${clouds()}<div class="wrap" style="z-index:1;max-width:760px">${h}</div></div>`;app.querySelector('#back').onclick=()=>go(players)};
const errore=e=>{const d=app.querySelector('#sferr');if(d)d.innerHTML=`<p class="sf-note" style="color:#c62f45">${spiega(e)}</p>`};
const occupa=(b,f)=>{b.onclick=async()=>{SFX.tap();const t=b.innerHTML;b.disabled=true;b.innerHTML='⏳ Un momento…';try{await f()}catch(e){errore(e)}if(b.isConnected){b.disabled=false;b.innerHTML=t}}};
function schermo(pid){
 const p=PL.list.find(x=>x.pid===pid)||{},l=legame(pid),nome=esc(p.nick||'questo giocatore');
 if(!l){
  pagina(testa('📱 Su più dispositivi')+`<div class="card"><h3>${esc(p.avatar||'🎒')} ${nome} anche su un altro tablet o telefono</h3>
   <p class="sf-note">Crea un codice e scrivilo sull’altro dispositivo, una volta sola. Da lì in poi stelle, punti e timbri saranno uguali dappertutto.</p>
   <div class="row" style="margin-top:14px"><button class="btn green" id="crea">✨ Crea il codice</button></div><div id="sferr"></div>
   <p class="sf-note">🔒 Il codice è come una chiave: dallo solo a chi è in famiglia. Come nome usa un soprannome.</p></div>`);
  occupa(app.querySelector('#crea'),async()=>{await crea(pid);SFX.ok();go(schermo,pid)});return}
 const q=l.fatto?new Date(l.fatto).toLocaleString('it-IT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 pagina(testa('📱 Su più dispositivi')+`<div class="card" style="text-align:center"><h3>Il codice di ${nome}</h3><div class="sf-code" style="font-size:clamp(28px,8vw,40px);letter-spacing:4px;user-select:text;-webkit-user-select:text">${bello(l.cod)}</div>
  <p class="sf-note">Sull’altro dispositivo apri il gioco, tocca <b>👥 Chi gioca?</b> e poi <b>📱 Ho il codice di un giocatore</b>.</p>
  ${q?`<p class="sf-note">✅ Ultimo allineamento: ${q}</p>`:''}<div id="sferr"></div>
  <div class="row" style="margin-top:14px"><button class="btn green" id="ora">🔄 Allinea adesso</button></div></div>
  <div class="row" style="margin-top:22px"><button class="btn white small" id="via">Scollega questo dispositivo</button></div>`);
 occupa(app.querySelector('#ora'),async()=>{await allinea(pid);SFX.ok();go(schermo,pid)});
 app.querySelector('#via').onclick=()=>{if(confirm('Questo dispositivo non si allineerà più. I progressi restano, qui e sugli altri. Scollegare?')){localStorage.removeItem(K(pid));go(schermo,pid)}};
}
function conCodice(){
 pagina(testa('📱 Ho il codice')+`<div class="card"><h3>Scrivi il codice del giocatore</h3><input class="sf-input" id="cod" maxlength="12" placeholder="ABCD-2345" autocomplete="off" autocapitalize="characters" spellcheck="false">
  <div id="sferr"></div><div class="row" style="margin-top:14px"><button class="btn green" id="ok">Porta qui i progressi</button></div>
  <p class="sf-note">Il codice si crea sull’altro dispositivo: <b>👥 Chi gioca?</b>, poi il pulsante 📱 accanto al nome.</p></div>`);
 occupa(app.querySelector('#ok'),async()=>{
  const c=app.querySelector('#cod').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!/^[A-HJ-NP-Z2-9]{8}$/.test(c))throw new Error('CODICE_SBAGLIATO');
  await entra(c);SFX.ok();go(home)});
}
window.SYNC={schermo,conCodice,tocca:()=>presto(5000),cambio:()=>presto(300),legato:pid=>!!legame(pid),allinea};
addEventListener('online',()=>presto(500));
document.addEventListener('visibilitychange',()=>presto(document.hidden?0:300));
addEventListener('load',()=>presto(300));
})();
