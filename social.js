/* =====================================================================
   ZenPanel : fonctions sociales (étape 1 : contacts)
   Ce fichier se place à côté de index.html et se charge avec :
   <script src="social.js"></script>   (juste avant </body>)

   Données Firestore utilisées :
   - handles/{pseudo#1234}   : annuaire code -> uid (lecture à l'unité seulement)
   - profiles/{uid}          : pseudo + code de la personne
   - requests/{from_to}      : demandes de contact en attente
   - friends/{uidA_uidB}     : contacts acceptés (2 membres)
   ===================================================================== */
(function(){
'use strict';

/* ---------- Style ---------- */
const st=document.createElement('style');
st.textContent=`
.nav{position:relative}
.badge{position:absolute;top:5px;right:12px;min-width:19px;height:19px;padding:0 5px;border-radius:99px;display:grid;place-items:center;font-size:11px;font-weight:700;color:#fff;background:linear-gradient(180deg,#ff8aa0,#f0456b);box-shadow:0 0 12px rgba(255,90,130,.6),inset 0 1px 0 rgba(255,255,255,.5)}
.badge[hidden]{display:none}
.card{border-radius:var(--r-lg,26px);padding:20px;margin-bottom:14px;background:var(--gfill,var(--surface));border:1px solid var(--gb,var(--line));-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);box-shadow:var(--gshadow,none)}
.person{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--r-md,16px);margin-bottom:10px;background:var(--gfill2,var(--surface));border:1px solid var(--gb,var(--line));-webkit-backdrop-filter:blur(18px) saturate(170%);backdrop-filter:blur(18px) saturate(170%);box-shadow:var(--gshadow2,none)}
.pav{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:700;color:#fff;flex:none;background:hsl(var(--h,220) 60% 48%);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.5),0 4px 12px rgba(0,0,0,.25)}
.pn{flex:1;min-width:0}
.pn b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pact{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.mycode{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:4px 0 8px}
.mycode b{font-size:26px;letter-spacing:-.02em;font-weight:700;overflow-wrap:anywhere}
.ctitle{font-size:15px;font-weight:600;margin:20px 0 10px;display:flex;align-items:center;gap:8px}
.ctitle span{font-weight:400;color:var(--muted)}
`;
document.head.appendChild(st);

/* ---------- Onglet dans la navigation ---------- */
const side=document.querySelector('.side');
const anchor=side.querySelector('[data-view="calendar"]')||side.querySelector('[data-view="home"]');
const btn=document.createElement('button');
btn.className='nav';btn.dataset.a='go';btn.dataset.view='contacts';
btn.innerHTML='<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.9.7 3.2 2.5 3.5 5.2"/></svg>Contacts<span class="badge" id="ctBadge" hidden></span>';
anchor.after(btn);
TITLES.contacts='Contacts';

/* ---------- État ---------- */
const ct={profile:null,loaded:false,err:'',incoming:[],outgoing:[],friends:[],names:{},unsubs:[]};
let ctRename=false,ctBusy=false;

function badge(){
  const b=document.getElementById('ctBadge');if(!b)return;
  const n=ct.incoming.length;b.hidden=!n;b.textContent=n>9?'9+':String(n);
}
function ui(){badge();if(view==='contacts')refreshUI()}

async function names(uids){
  const need=[...new Set(uids)].filter(u=>u&&!ct.names[u]);
  if(!need.length||!fb)return;
  await Promise.all(need.map(async u=>{
    try{const s=await fb.m.getDoc(fb.m.doc(fb.db,'profiles',u));ct.names[u]=s.exists()?s.data():{pseudo:'Utilisateur',handle:''}}
    catch(e){console.error(e)}
  }));
  ui();
}

/* ---------- Écoute en direct ---------- */
function startContacts(){
  stopContacts();
  if(!fb||!user)return;
  const m=fb.m,db=fb.db,uid=user.uid;
  const fail=e=>{
    console.error(e);
    ct.err=e.code==='permission-denied'
      ?"Les règles Firestore ne sont pas à jour. Colle les nouvelles règles dans Firebase (Firestore, onglet Règles) puis clique sur Publier."
      :'Impossible de charger les contacts.';
    ct.loaded=true;ui();
  };
  const reqs=s=>s.docs.map(d=>({id:d.id,...d.data()}));
  ct.unsubs=[
    m.onSnapshot(m.doc(db,'profiles',uid),s=>{ct.profile=s.exists()?s.data():null;ct.loaded=true;ct.err='';ui()},fail),
    m.onSnapshot(m.query(m.collection(db,'requests'),m.where('to','==',uid)),s=>{ct.incoming=reqs(s);names(ct.incoming.map(r=>r.from));ui()},fail),
    m.onSnapshot(m.query(m.collection(db,'requests'),m.where('from','==',uid)),s=>{ct.outgoing=reqs(s);names(ct.outgoing.map(r=>r.to));ui()},fail),
    m.onSnapshot(m.query(m.collection(db,'friends'),m.where('members','array-contains',uid)),s=>{
      ct.friends=s.docs.map(d=>{const mem=d.data().members||[];return{id:d.id,other:mem.find(x=>x!==uid),since:d.data().since}}).filter(f=>f.other);
      names(ct.friends.map(f=>f.other));ui();
    },fail)
  ];
}
function stopContacts(){
  ct.unsubs.forEach(u=>{try{u()}catch(e){}});
  ct.unsubs=[];ct.profile=null;ct.loaded=false;ct.err='';ct.incoming=[];ct.outgoing=[];ct.friends=[];ct.names={};
  ctRename=false;badge();
}

/* ---------- Profil et code personnel ---------- */
const PSEUDO_RE=/^[A-Za-z0-9._-]{3,20}$/;
async function claimHandle(pseudo){
  const m=fb.m,db=fb.db,uid=user.uid,old=ct.profile?.handleKey;
  for(let i=0;i<8;i++){
    const tag=String(Math.floor(1000+Math.random()*9000));
    const handle=pseudo+'#'+tag,key=handle.toLowerCase();
    try{await m.setDoc(m.doc(db,'handles',key),{uid})}
    catch(e){if(e.code==='permission-denied'&&i<7)continue;throw e}
    await m.setDoc(m.doc(db,'profiles',uid),{pseudo,handle,handleKey:key,created:ct.profile?.created||Date.now()});
    if(old&&old!==key){try{await m.deleteDoc(m.doc(db,'handles',old))}catch(e){console.error(e)}}
    return handle;
  }
}
async function saveProfile(){
  const i=document.getElementById('ctPseudo');if(!i||ctBusy)return;
  const p=i.value.trim();
  if(!PSEUDO_RE.test(p)){toast('Pseudo : 3 à 20 caractères (lettres, chiffres, point, tiret)');return}
  ctBusy=true;
  try{await claimHandle(p);ctRename=false;toast('Profil enregistré')}
  catch(e){console.error(e);toast(e.code==='permission-denied'?'Règles Firestore à mettre à jour':"Impossible d'enregistrer le profil")}
  ctBusy=false;ui();
}

/* ---------- Demandes et contacts ---------- */
async function sendRequest(){
  const i=document.getElementById('ctAdd');if(!i||ctBusy)return;
  const m0=i.value.trim().match(/^([A-Za-z0-9._-]{3,20})\s*#\s*(\d{4})$/);
  if(!m0){toast('Entre un code du type pseudo#1234');return}
  const m=fb.m,db=fb.db,uid=user.uid,key=(m0[1]+'#'+m0[2]).toLowerCase();
  ctBusy=true;
  try{
    const h=await m.getDoc(m.doc(db,'handles',key));
    if(!h.exists()){toast('Aucune personne avec ce code');ctBusy=false;return}
    const to=h.data().uid;
    if(to===uid){toast("C'est ton propre code");ctBusy=false;return}
    if(ct.friends.some(f=>f.other===to)){toast('Déjà dans tes contacts');ctBusy=false;return}
    const inc=ct.incoming.find(r=>r.from===to);
    if(inc){ctBusy=false;await acceptRequest(inc.id);i.value='';return}
    if(ct.outgoing.some(r=>r.to===to)){toast('Demande déjà envoyée');ctBusy=false;return}
    await m.setDoc(m.doc(db,'requests',uid+'_'+to),{from:uid,to,createdAt:Date.now()});
    i.value='';toast('Demande envoyée');
  }catch(e){console.error(e);toast(e.code==='permission-denied'?'Règles Firestore à mettre à jour':"Impossible d'envoyer la demande")}
  ctBusy=false;
}
async function acceptRequest(id){
  const r=ct.incoming.find(x=>x.id===id);if(!r)return;
  const m=fb.m,db=fb.db,members=[r.from,user.uid].sort();
  try{
    await m.setDoc(m.doc(db,'friends',members.join('_')),{members,since:Date.now()});
    await m.deleteDoc(m.doc(db,'requests',id));
    toast('Contact ajouté');
  }catch(e){console.error(e);toast("Impossible d'accepter la demande")}
}
async function deleteDocSafe(col,id,msg){
  try{await fb.m.deleteDoc(fb.m.doc(fb.db,col,id));if(msg)toast(msg)}
  catch(e){console.error(e);toast('Action impossible pour le moment')}
}

/* ---------- Vue ---------- */
function person(u,sub,actions){
  const n=ct.names[u]||{pseudo:'…',handle:''};
  return `<li class="person" style="--h:${hue(n.pseudo)}"><span class="pav">${esc(n.pseudo.charAt(0).toUpperCase())}</span><div class="pn"><b>${esc(n.pseudo)}</b><span class="muted small">${esc(sub||n.handle)}</span></div><div class="pact">${actions}</div></li>`;
}
function profileForm(){
  return `<section class="card"><h2>${ct.profile?'Changer de pseudo':'Crée ton profil'}</h2>
    <p class="muted" style="margin-bottom:14px">${ct.profile?'Ton code change aussi : tes contacts actuels restent.':"Choisis un pseudo. ZenPanel y ajoute 4 chiffres pour créer ton code personnel (par exemple enzo#4821). Tes amis t'ajoutent avec ce code : ton adresse e-mail reste privée."}</p>
    <div class="row" style="margin-bottom:0"><input class="grow" id="ctPseudo" maxlength="20" autocapitalize="off" autocomplete="off" placeholder="Ton pseudo" value="${esc(ct.profile?.pseudo||'')}" aria-label="Pseudo">
      <button class="btn" data-a="ct-save">Enregistrer</button>${ct.profile?'<button class="ghost" data-a="ct-cancel">Annuler</button>':''}</div>
    <p class="muted small" style="margin-top:10px">3 à 20 caractères : lettres, chiffres, point, tiret ou tiret bas.</p></section>`;
}
views.contacts=function(){
  if(!SYNC_ENABLED||fbFailed)return `<p class="empty">Les contacts demandent un compte : configure Firebase et connecte-toi.</p>`;
  if(!user)return `<section class="card"><h2>Contacts</h2><p class="muted" style="margin-bottom:14px">Connecte-toi pour ajouter des contacts avec leur code personnel.</p><button class="btn" data-a="open-gate">Se connecter</button></section>`;
  if(ct.err)return `<section class="card"><h2>Contacts indisponibles</h2><p class="err" role="alert">${esc(ct.err)}</p><button class="ghost" data-a="ct-retry">Réessayer</button></section>`;
  if(!ct.loaded)return `<p class="empty">Chargement…</p>`;
  if(!ct.profile||ctRename)return profileForm();
  const inc=ct.incoming.map(r=>person(r.from,'Veut t\'ajouter',`<button class="btn" data-a="ct-accept" data-id="${esc(r.id)}">Accepter</button><button class="ghost" data-a="ct-decline" data-id="${esc(r.id)}">Refuser</button>`)).join('');
  const out=ct.outgoing.map(r=>person(r.to,'En attente de réponse',`<button class="ghost" data-a="ct-cancel-req" data-id="${esc(r.id)}">Annuler</button>`)).join('');
  const fr=ct.friends.map(f=>person(f.other,'',`<button class="ghost" data-a="ct-remove" data-id="${esc(f.id)}">Retirer</button>`)).join('');
  return `<section class="card"><p class="muted small">Ton code personnel</p>
      <div class="mycode"><b>${esc(ct.profile.handle)}</b><button class="ghost" data-a="ct-copy">Copier</button><button class="ghost" data-a="ct-rename">Changer de pseudo</button></div>
      <p class="muted small">Donne ce code à tes amis pour qu'ils t'envoient une demande.</p></section>
    <div class="row"><input class="grow" id="ctAdd" placeholder="Ajouter un contact : pseudo#1234" autocapitalize="off" autocomplete="off" aria-label="Code du contact"><button class="btn" data-a="ct-add">Envoyer la demande</button></div>
    ${ct.incoming.length?`<p class="ctitle">Demandes reçues <span>(${ct.incoming.length})</span></p><ul>${inc}</ul>`:''}
    ${ct.outgoing.length?`<p class="ctitle">Demandes envoyées <span>(${ct.outgoing.length})</span></p><ul>${out}</ul>`:''}
    <p class="ctitle">Mes contacts <span>(${ct.friends.length})</span></p>
    ${ct.friends.length?`<ul>${fr}</ul>`:`<p class="empty">Aucun contact pour l'instant. Envoie ta première demande avec le code d'un ami.</p>`}`;
};

/* ---------- Actions ---------- */
Object.assign(A,{
  'ct-save':saveProfile,
  'ct-rename'(){ctRename=true;render('#ctPseudo')},
  'ct-cancel'(){ctRename=false;render()},
  'ct-copy'(){
    const h=ct.profile?.handle;if(!h)return;
    (navigator.clipboard?navigator.clipboard.writeText(h):Promise.reject()).then(()=>toast('Code copié')).catch(()=>toast(h));
  },
  'ct-add':sendRequest,
  'ct-accept'(b){acceptRequest(b.dataset.id)},
  'ct-decline'(b){deleteDocSafe('requests',b.dataset.id,'Demande refusée')},
  'ct-cancel-req'(b){deleteDocSafe('requests',b.dataset.id,'Demande annulée')},
  'ct-remove'(b){
    if(b.dataset.armed){deleteDocSafe('friends',b.dataset.id,'Contact retiré')}
    else{b.dataset.armed=1;b.textContent='Confirmer';setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent='Retirer'}},3000)}
  },
  'ct-retry'(){ct.err='';startContacts();render()}
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing||e.shiftKey)return;
  if(e.target.id==='ctAdd'){e.preventDefault();sendRequest()}
  else if(e.target.id==='ctPseudo'){e.preventDefault();saveProfile()}
});

/* ---------- Branchement sur la connexion au compte ---------- */
const _start=window.startSync,_stop=window.stopSync;
window.startSync=function(){_start();startContacts()};
window.stopSync=function(){_stop();stopContacts()};
if(fb&&user)startContacts();
})();
