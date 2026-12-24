/* AS Coaching · referral: one link per person, a badge once a newcomer who accepted it has done a first session.
   The database (supabase/parrainage.sql) only gives counts to the referrer. Until that script has run, nothing here is shown.
   Uses the helpers of the portal page: $, esc, sb, USER, NM, V, HOME, toast, soft, render. */
const PAR=(()=>{
 let E=null,uid=null,inv=null;const LSP='asc_par',LSV='asc_par_vu';
 const LV=[[1,'Bronze','#a4592a'],[3,'Argent','#66707f'],[5,'Or','#a87400']],lvl=n=>LV.filter(l=>n>=l[0]).length;
 const rpc=async(n,a)=>{const{data,error}=await sb.rpc(n,a);if(error)throw error;return data};
 const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}return null};
 const pl=(n,w)=>n+'\u00a0'+w+(n>1?'s':'');
 /* same shield as the badges of the apps */
 const badge=(l,z)=>`<svg width="${z}" height="${z}" viewBox="0 0 48 48" aria-hidden="true" style="flex:none"><path d="M24 3l17 6v13c0 11-7.5 19-17 23C14.5 41 7 33 7 22V9z" fill="${l?LV[l-1][2]:'#dfe2e9'}"/><g fill="none" stroke="${l?'#fff':'#8d93a2'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="19" cy="17" r="4"/><path d="M12 30c.5-5 3-7.5 7-7.5s6.5 2.5 7 7.5M33 17v8M29 21h8"/></g></svg>`;
 const keep=q=>{const m=q.match(/[?&]parrain=([A-Za-z0-9]{4,8})\b/);if(m)ls(LSP,m[1].toUpperCase());return!!m};
 /* the code also travels with the new account: the e-mail link may open in another browser */
 const code=()=>{const c=ls(LSP)||USER&&USER.user_metadata&&USER.user_metadata.parrain||'';return/^[A-Z0-9]{4,8}$/.test(c)?c:''};
 const seen=()=>{const[u,n]=(ls(LSV)||'').split('|');return USER&&u===USER.id?+n||0:0};
 const load=async()=>{if(!sb||!USER)return;const me=USER.id,same=()=>USER&&USER.id===me;if(uid!==me){uid=me;E=null;inv=null}
  try{const e=await rpc('parrainage_etat');if(!same())return;E=e;const c=code();
   if(c&&!E.filleul&&ls('asc_par_non')!==me+'|'+c){const a=await rpc('parrain_apercu',{p_code:c});if(!same())return;
    if(a.etat==='ok')inv={code:c,par:a.par||''};else{inv=null;if(ls(LSP)){ls(LSP,null);const t={ancien:'Cette invitation est réservée aux nouveaux comptes.',soi:'C’est ton propre lien d’invitation.',inconnu:'Ce lien d’invitation ne marche plus.'}[a.etat];if(t)toast(t)}}}
   else inv=null}catch(e){}
  if(same()&&(V==='jour'||V==='prof'))soft()};
 /* on the first page: an invitation to answer, or a badge just earned */
 const card=()=>{if(!USER||uid!==USER.id)return'';
  if(inv)return `<div class="card" id="parI"><b>${inv.par?esc(inv.par)+' t’a invité ici':'Un ami t’a invité ici'}</b><p>Confirme, et ta première séance comptera pour son badge Parrain. Cette personne verra un nombre d’amis, jamais ton nom ni tes séances.</p><div class="qr"><button type="button" class="b2" data-p="yes" style="background:var(--ink);color:#fff;border-color:var(--ink)">Confirmer</button><button type="button" class="b2" data-p="no">Non merci</button></div></div>`;
  const l=E?lvl(E.valides):0;return l>seen()?`<div class="card" style="display:flex;gap:12px;align-items:center">${badge(l,44)}<div style="flex:1;min-width:0"><b>Badge Parrain ${LV[l-1][1]} gagné</b><p style="margin:2px 0 0;font-size:14px">Merci d’avoir fait découvrir AS Coaching.</p></div><button type="button" class="b2" style="margin:0" data-v="prof">Voir</button></div>`:''};
 /* in the profile: the badge, where it stands, and the link */
 const prof=()=>{if(!E||!USER||uid!==USER.id)return'';const n=E.valides,l=lvl(n),nx=LV[l];if(l>seen())ls(LSV,USER.id+'|'+l);
  return `<div class="card prof" id="parP" style="margin-top:10px"><div style="display:flex;gap:12px;align-items:center">${badge(l,52)}<div style="min-width:0"><b>${l?'Badge Parrain '+LV[l-1][1]:'Invite tes amis'}</b><p style="margin:2px 0 0;font-size:14px">${n?pl(n,'ami')+(n>1?' ont':' a')+' commencé grâce à toi. ':'Gagne le badge Parrain quand un ami invité fait sa première séance. '}${n&&nx?`Badge ${nx[1]} à ${nx[0]} amis.`:''}${E.attente?` ${pl(E.attente,'inscrit')}, pas encore de séance.`:''}</p></div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="bg" type="button" data-p="inv">Inviter un ami</button></div>
  ${E.filleul?`<p style="margin:0;font-size:14px">${E.par?esc(E.par)+' t’a fait':'Un ami t’a fait'} découvrir AS Coaching. <button type="button" class="lnk" data-p="cut" style="font-size:14px">Retirer ce lien</button></p>`:''}</div>`};
 /* code of the person, created the first time it is needed; '' when it cannot be read */
 const mine=async()=>{if(!E||!USER||uid!==USER.id)return'';if(!E.code)try{const me=uid,c=await rpc('parrain_code');if(uid!==me)return'';E.code=c}catch(e){return''}return E.code};
 const share=async()=>{const c=await mine();if(!c)return toast('Impossible pour le moment, réessaie');AS_USE('invite');GRP.link(c)};
 const answer=async(yes,c)=>{try{await rpc('parrain_repondre',{p_code:c||null,p_oui:yes})}catch(e){return toast('Impossible pour le moment, réessaie')}
  if(c&&!yes)ls('asc_par_non',USER.id+'|'+c);if(!yes&&!c&&code())ls('asc_par_non',USER.id+'|'+code());ls(LSP,null);inv=null;toast(yes?'C’est noté, merci !':c?'Invitation refusée':'Lien retiré');await load()};
 document.addEventListener('click',async e=>{const b=e.target.closest('[data-p]');if(!b||!USER)return;b.disabled=true;const p=b.dataset.p;
  if(p==='inv')await share();else if(p==='yes'||p==='no')await answer(p==='yes',inv&&inv.code);else if(p==='cut')await answer(false);b.disabled=false});
 return{keep,code,load,card,prof,mine,pending:()=>!!ls(LSP),reset:()=>{E=null;uid=null;inv=null}}
})();
