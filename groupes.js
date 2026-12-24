/* AS Coaching · groups and challenges, all AS apps together (portal tab "Groupes").
   Groups are the leagues of AS Run: same tables, same codes. Everything shown here is computed in the database (supabase/groupes.sql),
   which only returns counts and totals; this file never reads another person's sessions.
   Uses the helpers of the portal page: $, esc, sb, USER, NM, DATA, EV, JOUR, APPS, COL, toast, render. */
const GRP=(()=>{
 let E=null,D={},CUR=null,st='load',at=0,uid=null,busy=false,PLANERR=false;
 const LSI='asc_inv',LSC='rq_lgcur';
 const SPN={tous:'Tous les sports',run:'Course à pied',ride:'Vélo',swim:'Natation',lift:'Musculation',hybrid:'Hyrox',cross:'Cross training',mobility:'Mobilité',multi:'Triathlon'};
 const SPW={tous:'',run:' de course à pied',ride:' de vélo',swim:' de natation',lift:' de musculation',hybrid:' de Hyrox',cross:' de cross training',mobility:' de mobilité'};
 const UN={seances:n=>'séance'+(n>=2?'s':''),jours:n=>'jour'+(n>=2?'s':'')+' actif'+(n>=2?'s':''),km:()=>'km',heures:()=>'h'};
 const nf=n=>(+n).toLocaleString('fr-FR',{maximumFractionDigits:1}),val=(n,m)=>nf(n)+'\u00a0'+UN[m](+n);
 const pl=(n,w)=>n+'\u00a0'+w+(n>1?'s':''),J=JOUR,day=d=>pd(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long'}).replace(/^1 /,'1er ');
 const mon=()=>J.monday(today()),grpName=id=>((E&&E.groupes||[]).find(g=>g.id===id)||{}).name||'';
 const err=e=>{const m=String(e&&(e.message||e.code)||'');return/not_found/.test(m)?'Code inconnu : vérifie les 6 caractères.':/full/.test(m)?'C’est complet, il n’y a plus de place.':/too_many/.test(m)?'Tu as atteint le maximum (5 groupes, 10 défis en cours).':/finished/.test(m)?'Ce défi est déjà terminé.':/bad_dates/.test(m)?'Ces dates ne sont pas possibles.':/not_allowed/.test(m)?'Seul le responsable du groupe peut le faire.':'Impossible pour le moment. Vérifie ta connexion et réessaie.'};
 const rpc=async(n,a)=>{const{data,error}=await sb.rpc(n,a);if(error)throw error;return data};
 const css=`.gs{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.gs>button{flex:1 1 130px;margin:0;min-height:48px}
.gb{border:0;border-radius:14px;background:var(--ink);color:#fff;font-weight:700;font-size:15px;min-height:48px;padding:0 16px}.gb:disabled,.b2:disabled{opacity:.5}
.gch{display:flex;gap:6px;flex-wrap:wrap}.gch button{border:1px solid #c9cdd8;background:#fff;color:var(--ink);border-radius:99px;min-height:44px;padding:0 14px;font-size:14px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gch [aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}
.gr{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.gr:first-child{border-top:0}
.gr .rk{font:800 16px/1 Archivo,sans-serif;color:var(--mut)}.gr b{font-size:16px;overflow-wrap:anywhere}.gr small{display:block;font-size:14px;color:var(--mut);font-weight:400}.gr .sc{text-align:right;font:800 17px/1.2 Archivo,sans-serif}.gr .sc small{font:400 14px/1.3 Inter,sans-serif}
.gl2{grid-column:2/4;height:8px;border-radius:99px;background:#eceef3;overflow:hidden;margin-top:4px}.gl2 i{display:block;height:100%;border-radius:99px;background:var(--gc,var(--ink))}
.card h3{font-size:17px;font-weight:800;overflow-wrap:anywhere}.gsw{display:flex;gap:4px;flex-wrap:wrap;grid-column:2/4;margin-top:4px}.gsw i{flex:1 1 14px;max-width:44px;height:8px;border-radius:4px;background:#eceef3;overflow:hidden}.gsw i::after{content:"";display:block;height:100%;width:var(--w);background:var(--gc,var(--ink))}
.gf{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:15px}.gf:first-child{border-top:0}.gf small{display:block;color:var(--mut);font-size:14px}.gf button{flex:none;border:1px solid #c9cdd8;background:#fff;color:var(--ink);border-radius:99px;min-height:44px;padding:0 14px;font-size:14px;font-weight:600}.gf button[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
.gd{outline:none;border:0;border-radius:22px 22px 0 0;margin:auto auto 0;width:100%;max-width:560px;max-height:92vh;max-height:92dvh;overflow:auto;padding:18px 16px calc(16px + env(safe-area-inset-bottom));background:#fff;color:var(--ink)}@media(min-width:600px){.gd{margin:auto;border-radius:22px}}.gd::backdrop{background:#0e0f1299}
.gd [hidden]{display:none!important}.gd h2{outline:none;font-size:22px;overflow-wrap:anywhere}.gd p{margin:8px 0 0;font-size:15px;color:var(--mut)}.gd label.f{display:block;font-size:15px;font-weight:600;margin-top:14px}.gd input:not([type=checkbox]),.gd select{display:block;width:100%;min-height:48px;padding:0 12px;border:1px solid #8a90a0;border-radius:12px;background:#fff;color:var(--ink);margin-top:4px;font-size:16px}
.gd .ck{display:flex;gap:10px;align-items:flex-start;margin-top:14px;font-size:15px;min-height:44px}.gd .ck input{width:22px;height:22px;flex:none;margin:1px 0 0}.gd .er{color:#b3261e;font-size:15px;margin-top:10px}.gd .er:empty{display:none}.gd ul{margin:8px 0 0;padding-left:20px;font-size:15px}.gd li{margin:4px 0}
.gd .two{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.gcode{font:900 32px/1 Archivo,sans-serif;letter-spacing:6px;text-align:center;background:var(--bg);border-radius:14px;padding:18px 8px;margin-top:12px}.gx{background:none;border:0;color:#b3261e;font-weight:600;min-height:44px;padding:0;font-size:15px}
nav button{position:relative}nav .dotted::after{content:"";position:absolute;top:4px;left:calc(50% + 8px);width:10px;height:10px;border-radius:50%;background:var(--red);border:2px solid #fff}
.card.gn{background:var(--ink);color:#fff}.card.gn p{color:#dfe2ea}`;
 {const s=document.createElement('style');s.textContent=css;document.head.appendChild(s)}

 /* ---------- dialog ---------- */
 let dl=null;const shut=()=>{if(dl&&dl.open)dl.close()};
 const dlg=h=>{if(!dl){dl=document.createElement('dialog');dl.className='gd';dl.addEventListener('click',e=>{if(e.target===dl||e.target.closest('[data-x]'))shut()});document.body.appendChild(dl)}dl.innerHTML=h+'<div class="er" role="alert"></div>';if(!dl.open)dl.showModal();dl.scrollTop=0;{const h=dl.querySelector('h2');h.tabIndex=-1;h.focus()}return dl};
 const fail=(e,b)=>{const x=dl&&dl.querySelector('.er');if(x)x.textContent=typeof e==='string'?e:err(e);if(b)b.disabled=false};
 /* one tap = one call; the dialog stays open with the reason when it fails */
 const act=(b,f)=>{b.onclick=async()=>{b.disabled=true;dl.querySelector('.er').textContent='';try{await f()}catch(e){fail(e,b)}}};
 const nameDef=()=>{const g=(E&&E.groupes||[]).find(g=>g.nom&&g.nom!=='Coureur');return g?g.nom:NM||''};
 const nameF=`<label class="f">Ton prénom ou pseudo, vu par les autres<input id="gN" maxlength="30" autocomplete="nickname" required></label>`;
 const getName=()=>{const v=$('gN').value.trim();if(!v){$('gN').focus();throw Error('__name')}return v};
 const wrapName=f=>async()=>{try{return await f()}catch(e){if(e.message==='__name'){const b=dl.querySelector('.gb');fail('Indique un prénom ou un pseudo.',b);return}throw e}};

 /* ---------- what the person shares ---------- */
 const NEVER='<p>Jamais visibles : ton cœur, ton poids, tes allures, tes parcours, ton ressenti, ni ce que tu fais dans AS Mind, AS Fuel et AS Fit.</p>';
 const SEES='<ul><li>ton prénom ou pseudo, ton niveau AS et ta série</li><li>ton nombre de séances faites et prévues chaque semaine</li></ul>';
 const shareF=()=>{const p=E&&E.partage,n=plan(),np=n.ok&&!Object.keys(n.p).length;return `<label class="ck"><input type="checkbox" id="gF" ${p&&p.feed?'checked':''}><span><b>Montrer aussi mes séances récentes</b><br>Le sport, la durée et, en course, le type de séance. Tes amis pourront te dire bravo. Facultatif.</span></label>${np?`<label class="f">Tu n’as pas de plan en cours. Combien de séances vises-tu par semaine ?<select id="gC">${[1,2,3,4,5,6,7].map(n=>`<option ${n===(p&&p.cible||3)?'selected':''}>${n}</option>`).join('')}</select></label>`:''}`};
 /* planned sessions of this week and the next four, as the "Aujourd'hui" tab shows them */
 function plan(){const p={},m0=mon();let mob=false;if(!LOADED)return{p,mob,ok:false};let bad=false;
  for(let i=0;i<5;i++){const m=J.addD(m0,7*i),W=J.week(DATA,EV,m);if(W.bad.length){bad=true;break}p[m]=W.items.filter(x=>!x.opt&&!x.extra).length}
  if(bad)return{p:{},mob,ok:false};
  /* what was done without a plan is not a plan */
  if(!Object.entries(p).some(([m,n])=>m>m0&&n>0)&&!J.goal(DATA)){const c=DATA.mobility&&DATA.mobility.cfg;if(c&&!EV.some(e=>!['mobility','mind','fuel'].includes(e.app)&&String(e.day)>=J.addD(m0,-28))){mob=true;for(const m in p)p[m]=+c.goal||4}else return{p:{},mob,ok:true}}
  return{p,mob,ok:true}}
 const shareRow=extra=>{const old=E&&E.partage||{},n=plan(),m0=mon(),o={...(old.plan||{})};
  if(n.ok){if(Object.keys(n.p).length){Object.keys(o).forEach(k=>{if(k>m0)delete o[k]});for(const m in n.p)o[m]=m===m0?Math.max(+o[m]||0,n.p[m]):n.p[m]}else Object.keys(o).forEach(k=>{if(k>=m0)delete o[k]})}
  const keep=Object.fromEntries(Object.entries(o).sort().slice(-30));
  return{user_id:USER.id,feed:!!old.feed,cible:old.cible||null,mob:n.ok?n.mob:!!old.mob,plan:keep,...extra}};
 const putShare=async row=>{const{error}=await sb.from('group_shares').upsert({...row,updated_at:new Date().toISOString()});if(error)throw error;const{user_id,...p}=row;E.partage=p};
 const readShare=()=>shareRow({feed:!!($('gF')&&$('gF').checked),...($('gC')?{cible:+$('gC').value}:{})});
 /* the plan can change any day in any app: send it again only when the numbers moved */
 const syncPlan=async()=>{if(!E||!E.partage||!E.groupes.length||!LOADED)return;const r=shareRow({}),p=E.partage,k=o=>JSON.stringify([Object.entries(o.plan||{}).sort(),!!o.mob]);if(k(r)===k(p))return;try{await putShare(r);return true}catch(e){}};

 /* ---------- reading ---------- */
 const load=async()=>{if(!sb||!USER||busy)return;const me=USER.id;if(uid!==me){uid=me;E=null;D={};CUR=null;st='load'}busy=true;
  try{const e=await rpc('groupes_etat');if(!USER||USER.id!==me)return;E=e;if(!E.groupes.some(g=>g.id===CUR)){let k=null;try{k=localStorage.getItem(LSC)}catch(x){}CUR=(E.groupes.find(g=>g.id===k)||E.groupes[0]||{}).id||null}
   await syncPlan();if(CUR)D[CUR]=await rpc('groupe_detail',{p_id:CUR});if(!USER||USER.id!==me)return;st='ok';at=Date.now()}
  catch(e){if(USER&&USER.id===me)st=E?'ok':'err';if(E&&V==='grp')toast('Mise à jour impossible, réessaie')}finally{busy=false}
  dot();if(V==='grp')render();invite()};
 /* a duel waiting for an answer shows on the tab */
 const dot=()=>{const b=document.querySelector('nav [data-v=grp]'),n=E?E.defis.filter(d=>d.etat==='invite'&&!done(d)).length:0;if(!b)return;b.classList.toggle('dotted',n>0);n?b.setAttribute('aria-label','Groupes, '+pl(n,'duel')+' à relever'):b.removeAttribute('aria-label')};
 const again=async()=>{await load()};
 const pick=async id=>{CUR=id;try{localStorage.setItem(LSC,id)}catch(e){}render();try{D[id]=await rpc('groupe_detail',{p_id:id});if(V==='grp')render()}catch(e){toast('Lecture impossible, réessaie')}};

 /* ---------- challenges ---------- */
 const rule=d=>{const s=SPN[d.sport],o=d.mode==='max'?'Le plus de '+({seances:'séances',jours:'jours actifs',km:'kilomètres',heures:'heures'})[d.metric]:val(d.goal,d.metric)+(d.mode==='equipe'?' tous ensemble':d.hebdo?' chaque semaine':' chacun');return s+' · '+o};
 const when=d=>{const t=today(),a=J.dDiff(t,d.start),z=J.dDiff(t,d.end);return z<0?'Terminé le '+day(d.end):a>0?'Commence '+(a===1?'demain':'le '+day(d.start)):z===0?'Dernier jour':'Encore '+pl(z+1,'jour')+', jusqu’au '+day(d.end)};
 const done=d=>d.end<today(),weeks=d=>Math.round((J.dDiff(d.start,d.end)+1)/7);
 const reached=(d,x)=>d.hebdo?x.ok>=weeks(d):d.mode==='chacun'&&+x.total>=+d.goal;
 const verdict=d=>{const L=d.membres||[],n=x=>x.me?'toi':esc(x.nom);if(!L.length)return'';
  if(d.mode==='equipe'){const s=L.reduce((a,x)=>a+ +x.total,0);return s>=+d.goal?'Objectif atteint ensemble. Bravo !':'Objectif manqué : '+val(s,d.metric)+' au total.'}
  if(d.mode==='max'){const b=+L[0].total,w=L.filter(x=>+x.total===b);return b<=0?'Personne n’a marqué cette fois.':w.length>1?'Égalité entre '+w.map(n).join(' et ')+'.':w[0].me?'Tu as gagné. Bravo !':'Victoire de '+n(w[0])+'.'}
  const w=L.filter(x=>reached(d,x));return w.length?'Défi réussi par '+w.map(n).join(', ')+'.':'Personne n’a atteint l’objectif cette fois.'};
 const bars=d=>{const L=d.membres||[],c=COL[d.sport]||'var(--ink)';if(d.start>today())return `<p>${esc(L.map(x=>x.me?'toi':x.nom).join(', '))}</p>`;
  if(d.mode==='equipe'){const s=L.reduce((a,x)=>a+ +x.total,0);return `<div style="--gc:${c};margin-top:10px"><b>${val(s,d.metric)} sur ${nf(d.goal)}</b><div class="gl2"><i style="width:${Math.min(100,100*s/d.goal)}%"></i></div></div><p>${L.map(x=>esc(x.me?'toi':x.nom)+' '+nf(x.total)).join(' · ')}</p>`}
  const top=d.mode==='max'?Math.max(1e-9,...L.map(x=>+x.total)):+d.goal,cw=Math.floor(J.dDiff(d.start,today())/7);let rk=0,last=null;
  return `<div style="--gc:${c};margin-top:6px">${L.map((x,i)=>{const k=d.hebdo?x.ok+'/'+x.total:x.total;if(k!==last){rk=i+1;last=k}const w=weeks(d),ok=reached(d,x);
   return `<div class="gr"><span class="rk">${rk}</span><b>${esc(x.nom)}${x.me?' (toi)':''}${d.hebdo&&!done(d)?`<small>Cette semaine : ${nf(x.sem[cw]||0)} sur ${nf(d.goal)}</small>`:''}</b><span class="sc">${d.hebdo?`${x.ok} / ${w}<small>semaines</small>`:(ok?'✓ ':'')+val(x.total,d.metric)}</span>${d.hebdo?`<span class="gsw" aria-hidden="true">${[...Array(w)].map((_,j)=>`<i style="--w:${Math.min(100,100*(x.sem[j]||0)/d.goal)}%"></i>`).join('')}</span>`:`<span class="gl2" aria-hidden="true"><i style="width:${Math.min(100,100*x.total/top)}%"></i></span>`}</div>`}).join('')}</div>`};
 const defiCard=d=>{const g=d.league?grpName(d.league):'',inv=d.etat==='invite',free=d.etat==='libre',end=done(d);
  return `<article class="card" data-defi="${d.id}"><h3>${esc(d.name)}</h3><p style="margin-top:2px">${esc(rule(d))}<br>${when(d)}${g?' · '+esc(g):''}</p>
  ${inv?`<p style="color:var(--ink)"><b>${esc(d.par||'Quelqu’un')}</b> te propose ce duel.</p><div class="gs"><button type="button" class="gb" data-g="in" data-id="${d.id}">Relever</button><button type="button" class="b2" data-g="no" data-id="${d.id}">Refuser</button></div>`
  :free?`<p>${pl(d.n,'participant')}${d.par?', lancé par '+esc(d.par):''}</p><div class="gs"><button type="button" class="gb" data-g="in" data-id="${d.id}">Relever le défi</button></div>`
  :`${end?`<p style="color:var(--ink);font-weight:600">${verdict(d)}</p>`:''}${bars(d)}${!end&&d.attente?`<p>En attente de réponse : ${esc(d.attente.join(', '))}.</p>`:''}${!end&&d.n<2&&!d.attente?`<p>${d.duel&&d.league?'Ton adversaire a refusé ou quitté ce duel.':'Tu es encore seul sur ce défi.'}</p>`:''}
   <div class="gs">${!end&&d.code&&!(d.duel&&d.n>1)?`<button type="button" class="gb" data-g="link" data-id="${d.id}">Inviter</button>`:''}<button type="button" class="b2" data-g="opt" data-id="${d.id}">Options</button></div>`}</article>`};
 const defiBy=id=>(E.defis||[]).find(d=>d.id===id);
 const joinDefi=(d,code)=>{dlg(`<h2>${esc(d.name)}</h2><p>${esc(rule(d))}<br>${when(d)} · ${pl(d.n,'participant')}</p>${nameF}<p>Les participants verront ce nom et ton total pour ce défi, depuis son premier jour. Rien d’autre.</p><div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">Relever le défi</button></div>`);
  $('gN').value=nameDef();act(dl.querySelector('.gb'),wrapName(async()=>{await rpc('participer_defi',{p_id:d.id,p_code:code||null,p_nom:getName()});AS_USE('defi');shut();toast('C’est parti !');await again()}))};
 const optDefi=d=>{dlg(`<h2>${esc(d.name)}</h2><p>${d.mine?'Tu peux quitter ce défi, ou le supprimer pour tout le monde.':'Si tu quittes ce défi, ton total disparaît pour les autres.'}</p><div class="gs"><button type="button" class="b2" id="gQ">Quitter le défi</button>${d.mine?'<button type="button" class="b2" id="gS" style="color:#b3261e;border-color:#b3261e">Supprimer pour tous</button>':''}<button type="button" class="gb" data-x>Fermer</button></div>`);
  act($('gQ'),async()=>{await rpc('quitter_defi',{p_id:d.id,p_tout:false});shut();toast('Défi quitté');await again()});if($('gS'))act($('gS'),async()=>{await rpc('quitter_defi',{p_id:d.id,p_tout:true});shut();toast('Défi supprimé');await again()})};
 const refuse=async id=>{try{await rpc('quitter_defi',{p_id:id,p_tout:false});toast('Duel refusé');await again()}catch(e){toast('Impossible pour le moment, réessaie')}};

 /* ready-made rules first: most people never need the detailed form */
 const IDEAS=[['4 séances par semaine',{sport:'tous',metric:'seances',mode:'chacun',hebdo:1,goal:4,per:'4s'}],['100 km de vélo',{sport:'ride',metric:'km',mode:'chacun',goal:100,per:'mois'}],['50 km de course ensemble',{sport:'run',metric:'km',mode:'equipe',goal:50,per:'mois'}],['Le plus de jours actifs',{sport:'tous',metric:'jours',mode:'max',per:'4s'}]];
 const newDefi=pre=>{const o={sport:'tous',metric:'seances',mode:'chacun',hebdo:1,goal:4,per:'4s',who:CUR?'g:'+CUR:'lien',...pre},G=E.groupes;let named=false;
  dlg(`<h2>Lancer un défi</h2><p>Choisis une idée, puis change ce que tu veux.</p><div class="gch" style="margin-top:10px">${IDEAS.map((x,i)=>`<button type="button" data-i="${i}" aria-pressed="${!i&&!pre}">${x[0]}</button>`).join('')}</div>
  <label class="f">Avec qui<select id="dW">${G.map(g=>`<option value="g:${g.id}">Le groupe ${esc(g.name)}</option>${g.n>1?`<option value="d:${g.id}">Un duel dans ${esc(g.name)}</option>`:''}`).join('')}<option value="lien">Des amis, par lien</option><option value="duel">Un duel, par lien</option></select></label>
  <label class="f" id="dAl" hidden>Ton adversaire<select id="dA"></select></label>
  <div class="two"><label class="f">Sport<select id="dS">${Object.keys(SPN).filter(k=>k!=='multi').map(k=>`<option value="${k}">${SPN[k]}</option>`).join('')}</select></label><label class="f">On compte<select id="dM"></select></label></div>
  <label class="f">Règle<select id="dR"></select></label>
  <div class="two"><label class="f" id="dGl">Objectif<input id="dG" type="number" min="0.1" step="any" inputmode="decimal"></label><label class="f">Durée<select id="dP"></select></label></div>
  <p id="dI"></p><label class="f">Nom du défi<input id="dN" maxlength="40"></label>${nameF}<p>Les participants verront ce nom et ton total pour ce défi. Rien d’autre.</p>
  <div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">Lancer</button></div>`);
  $('gN').value=nameDef();$('dW').value=o.who;if($('dW').selectedIndex<0)$('dW').value='lien';
  const opts=(id,l,v)=>{$(id).innerHTML=l.map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join('');$(id).value=l.some(x=>x[0]===v)?v:l[0][0]};
  const t=today(),d0=pd(t),m0=mon(),wkEnd=J.addD(m0,6),mEnd=ds(new Date(d0.getFullYear(),d0.getMonth()+1,0)),nx=new Date(d0.getFullYear(),d0.getMonth()+1,1),mName=d=>d.toLocaleDateString('fr-FR',{month:'long'});
  const spans=h=>{const nm=J.addD(m0,7),late=J.dDiff(t,wkEnd)<4,w=n=>{const s=late?nm:m0;return[s,J.addD(s,7*n-1)]};const L=[['1s',late?'La semaine prochaine':'Cette semaine',...w(1)],['2s','2 semaines',...w(2)],['4s','4 semaines',...w(4)],['8s','8 semaines',...w(8)]];
   if(!h)L.push(...(J.dDiff(t,mEnd)>=9?[['mois','Le mois de '+mName(d0),ds(new Date(d0.getFullYear(),d0.getMonth(),1)),mEnd]]:[]),['mois2','Le mois de '+mName(nx),ds(nx),ds(new Date(nx.getFullYear(),nx.getMonth()+1,0))]);return L};
  const duel=()=>/^d/.test($('dW').value);
  const fill=()=>{const km=['tous','run','ride','swim'].includes($('dS').value);opts('dM',[['seances','les séances'],['jours','les jours actifs'],...(km?[['km','les kilomètres']]:[]),['heures','les heures']],o.metric);o.metric=$('dM').value;
   opts('dR',[['chacun1','Chacun atteint l’objectif chaque semaine'],['chacun0','Chacun atteint l’objectif'],...(duel()?[]:[['equipe0','On l’atteint tous ensemble']]),['max0','Le plus haut total gagne']],o.mode+(o.hebdo?1:0));o.mode=$('dR').value.slice(0,-1);o.hebdo=$('dR').value.endsWith('1');
   const S=spans(o.hebdo);opts('dP',S.map(x=>[x[0],x[1]]),o.per==='mois'&&!S.some(x=>x[0]==='mois')?'mois2':o.per);o.per=$('dP').value;const sp=S.find(x=>x[0]===o.per);o.start=sp[2];o.end=sp[3];
   $('dGl').hidden=o.mode==='max';$('dG').value=o.goal||'';
   $('dI').textContent=`Du ${day(o.start)} au ${day(o.end)}.`+(o.metric==='km'?' Seules les séances avec une distance enregistrée comptent.':o.metric==='heures'&&['tous','lift'].includes($('dS').value)?' En musculation, une série compte 3 minutes.':'')+(o.mode==='max'?' Garde quand même tes jours de repos.':'');
   if(!named)$('dN').value=auto();const a=$('dW').value.startsWith('d:');$('dAl').hidden=!a;if(a)adv($('dW').value.slice(2))};
  const auto=()=>{const s=SPW[$('dS').value];return(o.mode==='max'?'Le plus de '+({seances:'séances',jours:'jours actifs',km:'km',heures:'heures'})[o.metric]:nf(o.goal||0)+' '+UN[o.metric](+o.goal||0)).concat(s,o.hebdo?' par semaine':'').slice(0,40)};
  let advOf=null;const adv=async id=>{if(advOf===id)return;advOf=id;$('dA').innerHTML='<option value="">Lecture…</option>';try{const g=D[id]||(D[id]=await rpc('groupe_detail',{p_id:id}));if(advOf===id)opts('dA',g.membres.filter(x=>!x.me).map(x=>[x.u,x.nom]),'')}catch(e){advOf=null;fail(e)}};
  $('dS').value=o.sport;fill();
  dl.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{dl.querySelectorAll('[data-i]').forEach(x=>x.setAttribute('aria-pressed',x===b));Object.assign(o,{hebdo:0},IDEAS[b.dataset.i][1]);$('dS').value=o.sport;named=false;fill()});
  ['dW','dS'].forEach(k=>$(k).onchange=fill);$('dM').onchange=()=>{o.metric=$('dM').value;fill()};$('dR').onchange=()=>{const v=$('dR').value;o.mode=v.slice(0,-1);o.hebdo=v.endsWith('1');fill()};$('dP').onchange=()=>{o.per=$('dP').value;fill()};
  $('dG').oninput=()=>{o.goal=+$('dG').value;if(!named)$('dN').value=auto()};$('dN').oninput=()=>{named=true};
  act(dl.querySelector('.gb'),wrapName(async()=>{const b=dl.querySelector('.gb'),w=$('dW').value,nm=$('dN').value.trim();if(o.mode!=='max'&&!(o.goal>0)){$('dG').focus();return fail('Indique un objectif.',b)}if(o.hebdo&&o.metric==='jours'&&o.goal>7)return fail('Une semaine n’a que 7 jours.',b);if(nm.length<2){$('dN').focus();return fail('Donne un nom au défi.',b)}
   if(w.startsWith('d:')&&!$('dA').value)return fail('Choisis ton adversaire.',b);
   const d=await rpc('creer_defi',{p:{name:nm,duel:duel(),league:/:/.test(w)?w.slice(2):null,adversaire:w.startsWith('d:')?$('dA').value:null,mode:o.mode,metric:o.metric,sport:$('dS').value,hebdo:!!o.hebdo,goal:o.mode==='max'?null:o.goal,start:o.start,end:o.end,nom:getName()}});
   AS_USE('defi');shut();await again();if(d.code)linkUI(d.name,d.code,'defi');else toast(duel()?'Duel proposé':'Défi lancé dans ton groupe')}))};

 /* ---------- groups ---------- */
 const linkUI=(name,code,k)=>{const par=k==='parrain';let url=HOME+'?'+k+'='+code;const txt=par?'J’utilise AS Coaching pour m’entraîner : un plan dans ton sport, avec des badges à gagner. Essaie avec mon lien, c’est gratuit.':k==='defi'?`Je te lance un défi sur AS Coaching : « ${name} ». Tu le relèves ?`:`Rejoins mon groupe « ${name} » sur AS Coaching : chacun suit son plan, dans ses sports, et on s’encourage.`;
  dlg((par?`<h2>Inviter un ami</h2><p>Envoie ce lien à quelqu’un qui n’a pas encore de compte. Il crée le sien et confirme ton invitation. Sa première séance fait avancer ton badge Parrain.</p><p>Ton ami verra ton prénom${NM?' ('+esc(NM)+')':''}. Toi, tu verras un nombre d’amis, jamais leur nom ni leurs séances.</p>`:`<h2>Inviter</h2><p>Envoie ce lien. Tes amis créent leur compte gratuitement, puis rejoignent « ${esc(name)} » d’un geste. Le code marche aussi.</p><div class="gcode">${esc(code)}</div>`)+`<div class="gs"><button type="button" class="b2" id="gCp">Copier le lien</button>${navigator.share?'<button type="button" class="gb" id="gSh">Partager</button>':''}</div><div class="gs"><button type="button" class="b2" data-x>Fermer</button></div>`);
  /* a newcomer who joins a group or a challenge counts for the badge too, if they agree */
  if(!par)PAR.mine().then(c=>{if(c)url+='&parrain='+c});
  $('gCp').onclick=async()=>{try{await navigator.clipboard.writeText(txt+' '+url);$('gCp').textContent='Lien copié'}catch(e){fail('Copie ce lien : '+url)}};if($('gSh'))$('gSh').onclick=()=>navigator.share({title:'AS Coaching',text:txt,url}).catch(()=>{})};
 const newGrp=()=>{const s=!E.partage;dlg(`<h2>Créer un groupe</h2><p>Jusqu’à 20 personnes, sur invitation. Le classement se fait au respect de son propre plan : un débutant peut battre un marathonien.</p><label class="f">Nom du groupe<input id="gG" maxlength="40" placeholder="ex. Les copains du mercredi"></label>${nameF}${s?'<p>Les membres verront :</p>'+SEES+NEVER+shareF():''}<div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">Créer</button></div>`);
  $('gN').value=nameDef();act(dl.querySelector('.gb'),wrapName(async()=>{const n=$('gG').value.trim();if(n.length<2){$('gG').focus();return fail('Donne un nom au groupe.',dl.querySelector('.gb'))}const nm=getName();if(s)await putShare(readShare());const d=await rpc('create_league',{p_name:n,p_display:nm});CUR=d.id;try{localStorage.setItem(LSC,d.id)}catch(e){}AS_USE('groupe');shut();await again();linkUI(n,d.code,'groupe')}))};
 const askCode=(c,msg)=>{dlg(`<h2>J’ai un code</h2><p>Un code de groupe ou de défi, reçu d’un ami.</p><label class="f">Code<input id="gK" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" style="text-transform:uppercase;letter-spacing:3px"></label><div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">Continuer</button></div>`);
  $('gK').value=c||'';if(msg)fail(msg);act(dl.querySelector('.gb'),async()=>{const v=$('gK').value.trim().toUpperCase();if(!v)return fail('Écris le code reçu.',dl.querySelector('.gb'));if(!await openCode(v))fail({message:'not_found'},dl.querySelector('.gb'))})};
 /* a code can be a group or a challenge; `only` comes from an invitation link */
 const openCode=async(c,only)=>{if(only!=='defi'){const g=await rpc('league_preview',{p_code:c});if(g){if(g.joined){shut();toast('Tu es déjà dans « '+g.name+' »')}else joinGrp(c,g);return true}}
  if(only!=='groupe'){const d=await rpc('defi_apercu',{p_code:c});if(d){if(d.etat==='ok'){shut();toast('Tu participes déjà à ce défi')}else joinDefi(d,c);return true}}return false};
 const joinGrp=(c,g)=>{const s=!E.partage;dlg(`<h2>Rejoindre « ${esc(g.name)} » ?</h2><p>${pl(g.members,'membre')}. Le classement se fait au respect du plan de chacun, tous sports confondus.</p>${nameF}<p>Les membres verront :</p>${SEES}${NEVER}${s?shareF():`<p>${E.partage.feed?'Ils verront aussi tes séances récentes (sport et durée), comme dans tes autres groupes.':'Tes séances récentes restent masquées, comme dans tes autres groupes.'}</p>`}<div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">Rejoindre</button></div>`);
  $('gN').value=nameDef();act(dl.querySelector('.gb'),wrapName(async()=>{const nm=getName();if(s)await putShare(readShare());const d=await rpc('join_league',{p_code:c,p_display:nm});CUR=d.id;try{localStorage.setItem(LSC,d.id)}catch(e){}AS_USE('groupe');shut();toast('Bienvenue dans « '+g.name+' »');await again()}))};
 const shareUI=()=>{const p=E.partage;dlg(`<h2>Ce que je partage</h2><p>Le même choix vaut pour tous tes groupes. Les membres voient :</p>${SEES}${NEVER}${shareF()}<div class="gs"><button type="button" class="b2" data-x>Annuler</button><button type="button" class="gb">${p?'Enregistrer':'Partager tous mes sports'}</button></div>`);
  act(dl.querySelector('.gb'),async()=>{await putShare(readShare());shut();toast('C’est enregistré');await again()})};
 const optGrp=g=>{const M=D[g.id]&&D[g.id].membres||[],o=M.filter(x=>!x.me);dlg(`<h2>${esc(g.name)}</h2><label class="f">Ton nom dans ce groupe<input id="gN" maxlength="30"></label><div class="gs"><button type="button" class="gb" id="gR">Enregistrer</button><button type="button" class="b2" id="gSv">Ce que je partage</button></div>
  ${g.mine&&o.length?`<label class="f">Retirer quelqu’un<select id="gM"><option value="">Choisir…</option>${o.map(x=>`<option value="${x.u}">${esc(x.nom)}</option>`).join('')}</select></label><p>Le code du groupe changera, pour que l’ancien ne marche plus.</p><button type="button" class="b2" id="gMr">Retirer du groupe</button>`:''}
  <div class="gs"><button type="button" class="gx" id="gQ">Quitter le groupe</button><button type="button" class="b2" data-x>Fermer</button></div>`);
  $('gN').value=g.nom;act($('gR'),wrapName(async()=>{const{error}=await sb.from('league_members').update({display_name:getName()}).eq('league_id',g.id).eq('user_id',USER.id);if(error)throw error;shut();toast('Nom enregistré');await again()}));$('gSv').onclick=shareUI;
  if($('gMr'))act($('gMr'),async()=>{const u=$('gM').value;if(!u)return fail('Choisis d’abord la personne.',$('gMr'));await rpc('retirer_membre',{p_id:g.id,p_user:u});shut();toast('Personne retirée, nouveau code créé');await again()});
  $('gQ').onclick=()=>{dlg(`<h2>Quitter « ${esc(g.name)} » ?</h2><p>Tu disparais du classement et des défis de ce groupe. ${g.n>1?'Tu pourras revenir avec le code.':'Tu es la dernière personne : le groupe sera supprimé.'}</p><div class="gs"><button type="button" class="gb" data-x>Rester</button><button type="button" class="b2" id="gQ2">Quitter</button></div>`);act($('gQ2'),async()=>{await rpc('leave_league',{p_id:g.id});CUR=null;delete D[g.id];shut();toast('Groupe quitté');await again()})}};
 const clap=async(k,u)=>{const g=D[CUR],f=g&&g.fil.find(x=>x.k===k);if(!f||f.u===USER.id||f.wait)return;const id=CUR,on=!f.moi;f.wait=1;f.moi=on;f.bravos+=on?1:-1;render();
  try{const q=sb.from('cheers'),r=on?await q.insert({league_id:id,run_key:k,from_user:USER.id,to_user:u}):await q.delete().eq('league_id',id).eq('run_key',k).eq('from_user',USER.id);if(r.error&&r.error.code!=='23505')throw r.error}catch(e){f.moi=!on;f.bravos-=on?1:-1;toast('Bravo non envoyé, réessaie')}f.wait=0;render()};

 const ago=d=>{const n=J.dDiff(d,today());return n<=0?'aujourd’hui':n===1?'hier':pd(d).toLocaleDateString('fr-FR',{weekday:'long'})};
 const grpCard=g=>{const d=D[g.id];if(!d)return'<div class="sk"></div><div class="sk"></div>';const nm=Object.fromEntries(d.membres.map(x=>[x.u,x.me?'Toi':x.nom]));let rk=0,last;
  const T=d.membres.map((x,i)=>{if(x.sc!==last){rk=i+1;last=x.sc}return `<div class="gr"><span class="rk">${x.sc==null?'·':rk}</span><b>${esc(x.nom)}${x.me?' (toi)':''}<small>Niv. ${x.niv}${x.serie>0?' · '+x.serie+' sem. d’affilée':''}${x.tout?'':' · course seulement'}</small></b><span class="sc">${x.sc==null?'–':Math.round(x.sc*100)+' %'}<small>${x.p?`${x.d} sur ${x.p}`:'rien de prévu'}</small></span><span class="gl2" aria-hidden="true"><i style="width:${(x.sc||0)*100}%"></i></span></div>`}).join('');
  const best=Math.max(0,...d.membres.map(x=>+x.sc1||0)),ch=best>0?d.membres.filter(x=>+x.sc1===best).map(x=>nm[x.u]):[],s=d.saison,F=d.fil;
  return `<div class="card"><h3>Classement de la semaine</h3><p style="margin-bottom:4px">Part des séances faites sur son propre plan.</p>${T}${ch.length?`<p>En tête la semaine dernière : <b style="color:var(--ink)">${esc(ch.join(', '))}</b>, ${Math.round(best*100)} %.</p>`:''}
   <div class="gs">${d.membres.length<20?`<button type="button" class="gb" data-g="ginv">Inviter</button>`:''}<button type="button" class="b2" data-g="gopt">Réglages</button></div></div>
  <div class="card"><h3>Objectif d’équipe</h3>${+s.goal?`<p>${+s.fait>=+s.goal?`Atteint : ${s.fait} séances ensemble. Bravo !`:`${s.fait} séances sur ${s.goal}, d’ici le ${day(s.fin)}.`}</p><div class="gl2"><i style="width:${Math.min(100,100*s.fait/s.goal)}%"></i></div><p class="note">Semaine ${s.sem} sur 4 · 80 % des séances prévues de tout le monde.</p>`:'<p>Il apparaîtra dès qu’un membre aura des séances prévues.</p>'}</div>
  <div class="card"><h3>Dernières séances</h3>${F.length?F.map(f=>{const me=f.u===USER.id;return `<div class="gf"><span><b>${esc(nm[f.u]||'')}</b> · ${esc(f.label||SPN[f.sport]||'Séance')}${+f.min?' · '+dur(+f.min):''}<small>${ago(f.day)}</small></span>${me?(f.bravos?`<small>${pl(f.bravos,'bravo')}</small>`:''):`<button type="button" data-g="clap" data-k="${esc(f.k)}" data-u="${esc(f.u)}" aria-pressed="${!!f.moi}">Bravo${f.bravos?' · '+f.bravos:''}</button>`}</div>`}).join(''):'<p>Elles s’afficheront ici pour les membres qui acceptent de les montrer.</p>'}</div>`};

 function view(){const h=top1('Groupes et défis','Avec tes amis, chacun à son niveau.')+'<main class="wrap"><div class="sec list" style="padding-top:14px">',z='</div></main>';
  if(st==='err')return h+'<div class="card" role="status"><b>Lecture impossible</b><p>Vérifie ta connexion, puis réessaie.</p><button type="button" class="b2" data-g="again">Réessayer</button></div>'+z;
  if(!E)return h+'<div class="sk"></div><div class="sk"></div>'+z;
  const A=E.defis.filter(d=>!done(d)),I=A.filter(d=>d.etat==='invite'),L=A.filter(d=>d.etat==='libre'),M=A.filter(d=>d.etat==='ok'),O=E.defis.filter(d=>done(d)&&d.etat==='ok').reverse(),g=E.groupes.find(x=>x.id===CUR);
  return h+(g&&!E.partage?`<div class="card gn"><h3>Tes groupes comptent maintenant tous les sports</h3><p>Pour l’instant, ils ne voient que tes séances d’AS Run, comme avant. À toi de choisir.</p><button type="button" class="b2" data-g="share">Choisir ce que je partage</button></div>`:'')
  +I.map(defiCard).join('')
  +`<div class="sh"><h2>Défis</h2></div>${M.map(defiCard).join('')}${L.map(defiCard).join('')}${A.length?'':'<div class="card"><h3>Lance ton premier défi</h3><p>À deux ou à plusieurs : des séances, des kilomètres ou des heures, dans un sport ou dans tous.</p></div>'}<div class="gs" style="margin-top:0"><button type="button" class="gb" data-g="new">Lancer un défi</button><button type="button" class="b2" data-g="code">J’ai un code</button></div>`
  +`<div class="sh"><h2>${g?'Groupe '+esc(g.name):'Groupes'}</h2>${g?`<span>${pl(g.n,'membre')}</span>`:''}</div>${E.groupes.length>1?`<div class="gch">${E.groupes.map(x=>`<button type="button" data-g="pick" data-id="${x.id}" aria-pressed="${x.id===CUR}">${esc(x.name)}</button>`).join('')}</div>`:''}`
  +(g?grpCard(g):'<div class="card"><h3>Entraîne-toi avec tes amis</h3><p>Crée un groupe ou rejoins-en un avec un code. Une seule appli AS suffit pour participer.</p></div>')
  +(E.groupes.length<5?`<button type="button" class="${g?'b2':'gb'}" data-g="grp" style="margin:0">Créer un ${g?'autre ':''}groupe</button>`:'')
  +(O.length?`<div class="sh"><h2>Défis terminés</h2></div>${O.map(defiCard).join('')}`:'')+z}

 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-g]');if(!b||!USER)return;const x=b.dataset,g=E&&E.groupes.find(q=>q.id===CUR);
  if(x.g==='again'){st='load';render();load()}else if(!E)return;
  else if(x.g==='in')joinDefi(defiBy(x.id));else if(x.g==='no'){b.disabled=true;refuse(x.id)}else if(x.g==='opt')optDefi(defiBy(x.id));else if(x.g==='link'){const d=defiBy(x.id);linkUI(d.name,d.code,'defi')}
  else if(x.g==='new')newDefi();else if(x.g==='code')askCode('');else if(x.g==='grp')newGrp();else if(x.g==='share')shareUI();else if(x.g==='pick')pick(x.id);else if(x.g==='ginv')linkUI(g.name,g.code,'groupe');else if(x.g==='gopt')optGrp(g);else if(x.g==='clap')clap(x.k,x.u)});

 /* invitation link: kept on this device until the person is signed in, then opened once */
 const keepInv=q=>{const m=q.match(/[?&](groupe|ligue|defi)=([A-Za-z0-9]{4,8})\b/);if(m)try{localStorage.setItem(LSI,(m[1]==='defi'?'defi':'groupe')+':'+m[2].toUpperCase())}catch(e){}return!!m};
 const pending=()=>{try{return localStorage.getItem(LSI)}catch(e){return null}};
 const invite=async()=>{const p=pending();if(!p||!E||!USER||(dl&&dl.open))return;try{localStorage.removeItem(LSI)}catch(e){}const[k,c]=p.split(':');if(V!=='grp'){V='grp';render()}
  try{if(!await openCode(c,k))askCode(c,'Ce lien ne marche plus. Demande un nouveau code.')}catch(e){askCode(c,err(e))}};
 return{view,load,link:c=>linkUI('',c,'parrain'),keepInv,pending,stale:()=>uid!==(USER&&USER.id)||Date.now()-at>30000,planChanged:()=>{if(!USER)return;if(uid!==USER.id||Date.now()-at>30000)load();else syncPlan().then(c=>{if(c)load()})},reset:()=>{E=null;D={};CUR=null;uid=null;st='load';shut();dot()}}
})();
