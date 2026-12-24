/* AS Coaching · usage dashboard, for the owner only, and everyone's choice to be counted or not.
   The database (supabase/usages.sql) returns totals to an admin and nothing to anyone else. It never returns a name.
   Until that script has run, nothing here is shown. Uses the helpers of the portal page: $, esc, sb, USER, V, APPS, top1, toast, soft, render. */
const BORD=(()=>{
 let D=null,uid=null,nb=30,moi=false,st='',at=0,no=null,pick=-1,seq=0;
 const ACT={plan:'Plan ou réglages enregistrés',debut:'Séance guidée lancée',fin:'Séance guidée gardée',note:'Séance notée à la main',import:'Import d’un fichier de montre',bilan:'Bilan de séance rouvert',analyse:'Analyse de position (AS Fit)',essai:'Essai de réglage (AS Fit)',groupe:'Groupe créé ou rejoint',defi:'Défi lancé ou relevé',invite:'Lien de parrainage affiché'};
 const STEP=['Compte créé','E-mail confirmé','Une appli ouverte','Plan ou réglages enregistrés','Première séance enregistrée','Trois séances enregistrées'];
 const pl=(n,w)=>fr(n)+'\u00a0'+w+(n>1?'s':''),pers=n=>pl(n,'personne'),of=k=>APPS.find(a=>a.k===(k==='bike'?'ride':k))||{n:k==='portail'?'Portail':'Autre',i:'icones/coaching-192.png'};
 const dj=(d,o)=>pd(d).toLocaleDateString('fr-FR',o||{day:'numeric',month:'long'});
 const load=async()=>{if(!sb||!USER)return;const me=USER.id,k=++seq;if(uid!==me){uid=me;D=null}st='load';
  try{const{data,error}=await sb.rpc('tableau_bord',{p_jours:nb,p_moi:moi});if(k!==seq||!USER||USER.id!==me)return;if(error)throw error;D=data;st=data?'ok':'no';at=Date.now()}catch(e){if(k!==seq||!USER||USER.id!==me)return;st='err'}
  pick=-1;if(V==='bord')soft()};
 const tile=(n,t,s)=>`<div class="card"><div class="bdn">${n}</div><div class="bdt">${t}</div>${s?`<div class="bds">${s}</div>`:''}</div>`;
 const bar=(v,m)=>`<div class="bdb"><i style="width:${m?Math.max(v?2:0,100*v/m):0}%"></i></div>`;
 /* days before the count began are left out: they are unknown, not empty */
 const chart=()=>{const S=(D.serie||[]).filter(x=>D.depuis&&x.j>=D.depuis);if(S.length<2)return'<p style="margin:0">La courbe apparaîtra à partir du deuxième jour de comptage.</p>';
  const m=Math.max(1,...S.map(x=>x.n)),c=pick>=0&&S[pick]?S[pick]:S[S.length-1];
  return `<p class="bdr" id="bdR" role="status">${read(c)}</p><div class="bdg" role="img" aria-label="Personnes actives par jour, au plus ${m}"><span class="bdm">${m}</span>${S.map((x,i)=>`<span class="bdc" data-bi="${i}"><i style="height:${100*x.n/m}%"></i></span>`).join('')}</div><div class="bdx"><span>${dj(S[0].j,{day:'numeric',month:'short'})}</span><span>${dj(S[S.length-1].j,{day:'numeric',month:'short'})}</span></div>
  <details class="bdd"><summary>Voir les chiffres</summary><table><thead><tr><th scope="col">Jour</th><th scope="col">Personnes</th></tr></thead><tbody>${S.slice().reverse().map(x=>`<tr><td>${dj(x.j,{weekday:'short',day:'numeric',month:'short'})}</td><td>${x.n}</td></tr>`).join('')}</tbody></table></details>`};
 const read=x=>`<b>${pers(x.n)}</b> ${x.j===D.aujourdhui?'aujourd’hui':'le '+dj(x.j,{weekday:'long',day:'numeric',month:'long'})}`;
 const sec=(t,s)=>`<div class="sh"><h2>${t}</h2>${s?`<span>${s}</span>`:''}</div>`;
 const body=()=>{const a=D.actifs,A=D.applis||[],F=D.fonctions||[],E=D.etapes||[],mA=Math.max(1,...A.map(x=>x.gens)),mF=Math.max(1,...F.map(x=>x.gens)),per=nb+' derniers jours',few=D.inscrits-D.refus<20;
  return `<div class="bdk">${tile(fr(D.inscrits),'Inscrits',D.nouveaux?'+'+fr(D.nouveaux)+' en '+nb+' jours':'aucun nouveau en '+nb+' jours')}${tile(fr(a.jour),'Actifs aujourd’hui')}${tile(fr(a.semaine),'Actifs sur 7 jours')}${tile(fr(a.mois),'Actifs sur 30 jours')}</div>
  ${D.depuis?'':'<div class="card"><b>Rien de compté pour l’instant</b><p>Les ouvertures et les actions s’ajouteront ici dès qu’une personne connectée ouvrira une appli.</p></div>'}
  ${sec('Personnes actives par jour')}<div class="card">${chart()}</div>
  ${sec('Applis',per)}<div class="card bdl">${A.map(x=>{const p=of(x.app);return `<div class="bdi"><img src="${p.i}" alt=""><div><div class="bdh"><b>${esc(p.n)}</b><span>${pers(x.gens)}</span></div>${bar(x.gens,mA)}<div class="bds">${pl(x.ouvertures,'ouverture')}${x.app==='portail'?'':' · '+pl(x.seances,'séance')+' enregistrée'+(x.seances>1?'s':'')}</div></div></div>`}).join('')||'<p style="margin:0">Aucune appli ouverte sur cette période.</p>'}</div>
  ${sec('Fonctions utilisées',per)}<div class="card bdl">${F.map(x=>{const L=(D.detail||[]).filter(d=>d.action===x.action);return `<details class="bdd"><summary><span class="bdh"><b>${ACT[x.action]||esc(x.action)}</b><span>${pers(x.gens)}</span></span>${bar(x.gens,mF)}<span class="bds">${fr(x.n)} fois</span></summary><ul>${L.map(d=>`<li>${esc(of(d.app).n)} : ${pers(d.gens)}, ${fr(d.n)} fois</li>`).join('')}</ul></details>`}).join('')||'<p style="margin:0">Aucune fonction utilisée sur cette période.</p>'}</div>
  ${sec('Qui revient ?','depuis le début')}<div class="bdk t">${(D.fidelite||[]).map(x=>tile(x.base?Math.round(100*x.n/x.base)+'\u00a0%':'–',x.k===1?'le lendemain ou après':'après '+x.k+' jours ou plus',x.base?`${x.n} sur ${x.base}`:'trop tôt')).join('')}</div>
  ${sec('Étapes des nouveaux',per)}<div class="card bdl">${E[0]?E.map((n,i)=>`<div><div class="bdh"><b>${STEP[i]}</b><span>${n} sur ${E[0]}</span></div>${bar(n,E[0])}</div>`).join(''):'<p style="margin:0">Aucune inscription sur cette période.</p>'}</div>
  <div class="card"><b>Comment lire ces chiffres</b><ul class="bdu">${D.depuis?`<li>Les ouvertures et les fonctions sont comptées depuis le ${dj(D.depuis)}. Un plan créé avant n’apparaît pas.</li>`:''}<li>Une séance est « enregistrée » quand elle rapporte de l’XP : ces totaux remontent à l’inscription de chacun.</li><li>Seules les personnes connectées sont comptées. Une action faite sans réseau peut manquer si l’appli est fermée avant son retour.</li>${D.refus?`<li>${pers(D.refus)} ${D.refus>1?'ont':'a'} refusé le comptage : présent${D.refus>1?'es':'e'} seulement dans les inscrits.</li>`:''}${few?'<li>Avec aussi peu de monde, une personne change tout : regarde les tendances, pas les pourcentages.</li>':''}</ul>
  <label class="bdq"><input type="checkbox" id="bdM" ${moi?'checked':''}><span>Me compter aussi</span></label></div>`};
 const view=()=>{if(!uid||!USER||uid!==USER.id)D=null;
  return top1('Tableau de bord','Des totaux seulement, visibles par toi seul.')+`<main class="wrap"><div class="sec" style="padding-top:14px"><div class="qr" style="margin:0"><button type="button" class="b2" style="margin:0;flex-basis:140px" data-v="prof">Retour au profil</button><button type="button" class="b2" style="margin:0;flex-basis:140px" data-b="re">Actualiser</button></div>
  <div class="bdp" role="group" aria-label="Période">${[7,30,90].map(n=>`<button type="button" data-b="${n}" aria-pressed="${n===nb}">${n} jours</button>`).join('')}</div>
  ${st==='err'?`<div class="card" role="status" style="margin-bottom:10px"><b>Lecture impossible</b><p>${D?'Voici les derniers chiffres lus.':'Vérifie ta connexion, puis touche Actualiser.'}</p></div>`:''}${D?body():st==='err'?'':'<div class="sk"></div><div class="sk" style="margin-top:8px"></div>'}</div></main>`};
 /* each person's choice, in the profile: null while unknown, then nothing is shown */
 const mine=async()=>{no=null;if(!sb||!USER)return;const me=USER.id;try{const{data,error}=await sb.from('usages_refus').select('user_id').eq('user_id',me).maybeSingle();if(error||!USER||USER.id!==me)return;no=!!data;if(V==='prof')soft()}catch(e){}};
 const choice=()=>no===null?'':`<label class="bdq"><input type="checkbox" id="bdC" ${no?'':'checked'}><span>Compter mon utilisation<small>Quelles applis et fonctions servent, jamais ce que tu y écris ni tes mesures. Cela aide à les améliorer.</small></span></label>`;
 document.addEventListener('change',async e=>{const t=e.target;
  if(t.id==='bdM'){moi=t.checked;load()}
  else if(t.id==='bdC'){const on=t.checked,me=USER&&USER.id;t.disabled=true;try{const{error}=await sb.rpc('usage_choix',{p_compter:on});if(error)throw error;if(USER&&USER.id===me)no=!on;toast(on?'Merci, c’est noté':'Comptage arrêté et effacé')}catch(x){toast('Impossible pour le moment, réessaie')}
   if(V==='prof'){const c=$('bdC');if(c){c.checked=!no;c.disabled=false}}}});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-b]');if(!b||V!=='bord')return;if(b.dataset.b!=='re')nb=+b.dataset.b;load();render()});
 /* finger or mouse on a day: its number is written above the bars */
 const over=e=>{const c=e.target.closest&&e.target.closest('[data-bi]');if(!c||!D)return;pick=+c.dataset.bi;const S=D.serie.filter(x=>x.j>=D.depuis);$('bdR').innerHTML=read(S[pick]);document.querySelectorAll('.bdc.on').forEach(x=>x.classList.remove('on'));c.classList.add('on')};
 document.addEventListener('pointerover',over);document.addEventListener('click',over);
 return{view,load,mine,choice,stale:()=>!D||Date.now()-at>6e4,known:()=>no!==null,reset:()=>{D=null;uid=null;no=null;st='';moi=false;seq++}}
})();
