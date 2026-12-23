/* AS Coaching · sessions of the day, all AS apps together.
   Nothing is planned here: the plan code is read from the live page of each app the person uses (same site), so the portal
   always shows what the app itself would show and there is no copy to maintain. The slices are found by the marks in SRC:
   when an app changes one of them, only that app falls back to "open it to see your session".
   Read only: this file never writes to an account. */
const JOUR=(()=>{
 const pad=n=>String(n).padStart(2,'0'),ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
 const pd=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)},addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
 const monday=s=>{const d=pd(s);d.setDate(d.getDate()-(d.getDay()+6)%7);return ds(d)},dDiff=(a,b)=>Math.round((pd(b)-pd(a))/864e5),today=()=>ds(new Date());
 const wkStart=d=>pd(monday(ds(d))),low1=s=>String(s).replace(/^./,c=>c.toLowerCase());

 /* ---------- what is read from each account table, cut down to what the plans need ---------- */
 const recent=(l,k,n=70)=>{const t=addD(today(),-n);return(l||[]).filter(x=>String(x[k]||'')>=t)};
 const TAB={
  multi:['as_multi_profils',d=>({cfg:d.cfg,done:d.done})],
  bike:['as_bike_profils',d=>({cfg:d.cfg,done:d.done,ftp:d.ftp,lthr:d.lthr,fcmax:d.fcmax,log:recent(d.rides,'date').filter(r=>r.ses).map(r=>({ses:r.ses,min:r.min}))})],
  swim:['as_swim_profils',d=>({cfg:d.cfg,done:d.done,css:d.css,pool:d.pool,sgear:d.sgear,swl:d.swl,log:recent(d.swims,'date').filter(r=>r.ses).map(r=>({ses:r.ses,min:r.min}))})],
  hybrid:['as_hybrid_profils',d=>({cfg:d.cfg,ath:d.ath,opt:d.opt,done:d.done,log:(d.log||[]).map(r=>({ses:r.ses,date:r.date,rpe:r.rpe,min:r.min,sp:r.sp}))})],
  cross:['as_cross_profils',d=>({cfg:d.cfg,opt:d.opt,avoid:d.avoid,sk:d.sk,rm:d.rm,day:d.day,log:recent(d.log,'date').map(r=>({sid:r.sid,date:r.date,min:r.min}))})],
  lift:['as_lift_profils',d=>({prog:d.prog,qf:d.qf,rem:d.rem,link:d.link,hist:recent(d.hist,'d').map(h=>({d:h.d}))})],
  mobility:['as_mobility_profils',d=>({cfg:d.cfg,log:recent(d.log,'date').map(r=>({date:r.date,k:r.k}))})],
  mind:['as_mind_profils',d=>({cfg:d.cfg,log:recent(d.log,'date').map(r=>({date:r.date}))})]};

 /* ---------- plan code of the apps ---------- */
 const cut=(h,a,b)=>{const i=h.indexOf(a);if(i<0)throw Error('mark '+a);const j=h.indexOf(b,i+a.length);if(j<0)throw Error('mark '+b);return h.slice(i,j)};
 const block=(h,x)=>{const i=h.indexOf(x);if(i<0)throw Error('mark '+x);const a=h.lastIndexOf('<script>',i)+8;return h.slice(a,h.indexOf('</'+'script>',i))};
 const run=(code,ret,dep={})=>new Function(...Object.keys(dep),code+'\n;return '+ret)(...Object.values(dep));
 const E0='/* AS Multi: plan engine.';
 const SRC={
  multi:['as-multi',h=>run(cut(h,E0,'const XPR={'),'{buildPlan}')],
  bike:['as-bike',h=>run(cut(h,E0,'/* ASBIL:start */'),'{build:buildBikePlan}')],
  swim:['as-swim',h=>run(cut(h,E0,'/* ASBIL:start */'),'{build:buildSwimPlan}')],
  hybrid:['as-hybrid',h=>run(block(h,'function planOf('),'{planOf,ST,GEAR,RUNK}')],
  cross:['as-cross',h=>run(block(h,'function weekOf('),'{weekOf,ses,wkNo,GEAR,LK}')],
  run:['as-run',h=>run('let CC={};const C=()=>CC;'+cut(h,'/* Zones en % de VMA */','/* ---------- état ---------- */')+cut(h,'/* ---------- plan périodisé ---------- */','const plan=m=>'),
   '{T,week(cfg,wk,m){CC=cfg;const P=basePlan(m),ov=wk&&wk[m];return(ov?ov.filter(o=>!o.skip):P.L.map(([d,t])=>({d,t}))).map(o=>mkItem(m,P,o))}}',{pad,ds,pd,addD,dDiff,monday})],
  lift:['as-lift',h=>(S,multi,ASM)=>run(cut(h,'const PHN={','const DAYN=')+cut(h,'const TRI={','function triPick('),
   '(MULTI=multi,{isTri,linked,mKind,mRest,weekGoal,liftDays,nextSlot,progWeek,progLen,phaseAt,slotsAt})',
   {S,QF:{},ASM,multi,OWN:null,lsGet:()=>null,dkey:ds,wkStart,pad,DAYF:['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche']})]};
 const ENG={},BAD={};let base='../';
 const use=(k,h)=>{try{ENG[k]=SRC[k][1](h);delete BAD[k];return true}catch(e){console.warn('AS '+k+' :',e.message);BAD[k]=1;return false}};
 /* first the copy kept on this device, then the live page; tells the caller when it differs */
 const load=async(k,changed)=>{const u=new URL(base+SRC[k][0]+'/index.html',location.href).href;let c=null,old='';
  try{c=await caches.open('asc-src');const r=await c.match(u);if(r){old=await r.text();use(k,old)}}catch(e){}
  const net=fetch(u,{cache:'no-cache'}).then(async r=>{if(!r.ok)throw Error(r.status);const t=await r.text();if(t===old)return;if(use(k,t)){try{c&&await c.put(u,new Response(t))}catch(e){}}if(old)changed()}).catch(()=>{if(!ENG[k])BAD[k]=1});
  if(!ENG[k])await net};
 const seen={};const ready=async(D,changed)=>{await Promise.all(needs(D).map(k=>seen[k]||(seen[k]=load(k,changed).finally(()=>{if(BAD[k])delete seen[k]}))))};

 /* ---------- who plans what: same rules as in the apps ---------- */
 const mc=D=>D.multi&&D.multi.cfg&&D.multi.cfg.raceDate?D.multi.cfg:null,mOn=D=>{const c=mc(D);return!!c&&c.raceDate>=today()};
 const LINK={run:'linkRun',bike:'linkBike',swim:'linkSwim'},leads=(D,s)=>mOn(D)&&mc(D)[LINK[s]]!==false;
 const own=(D,k)=>!leads(D,k)&&!!(k==='run'?D.prof&&D.prof.cfg:D[k]&&D[k].cfg);
 const hybRuns=D=>!mOn(D)&&!!(D.hybrid&&D.hybrid.cfg)&&(D.hybrid.opt||{}).run!==false;
 const crossOn=D=>!!(D.cross&&(D.cross.cfg||(D.cross.log||[]).length)),liftOn=D=>!!(D.lift&&(D.lift.prog||(D.lift.hist||[]).length));
 const daily=(D,k)=>!!(D[k]&&(D[k].cfg||(D[k].log||[]).length));
 const needs=D=>{const n=[];if(mc(D)&&mc(D).raceDate>=addD(today(),-60))n.push('multi');['run','bike','swim'].forEach(k=>{if(own(D,k)&&!(k==='run'&&hybRuns(D)))n.push(k)});
  if(D.hybrid&&D.hybrid.cfg)n.push('hybrid');if(crossOn(D))n.push('cross');if(liftOn(D))n.push('lift');return n};
 const hasPlan=D=>needs(D).length>0||daily(D,'mobility')||daily(D,'mind');

 /* event → sport app, leaving out bonuses, notes and food entries */
 const sessionEv=e=>!/^perf-/.test(e.id)&&e.app!=='fuel'&&!/^Mental · (point du jour|carnet|bilan)$/.test(e.label||'')&&+e.xp>0;
 const SPA={run:'run',bike:'ride',swim:'swim'},APPN={run:'AS Run',ride:'AS Bike',swim:'AS Swim',lift:'AS Lift',hybrid:'AS Hybrid',cross:'AS Cross',multi:'AS Multi',mobility:'AS Mobility',mind:'AS Mind',fit:'AS Fit'};

 /* one week: {items:[{app,d,id,t,min,st,key,why,u,opt,on}], rest:[dates], bad:[apps]} */
 function week(D,EV,m){
  const t=today(),end=addD(m,6),items=[],bad=new Set(),dayOf=e=>String(e.day).slice(0,10),ev=EV.filter(e=>dayOf(e)>=m&&dayOf(e)<=end&&sessionEv(e)).map(e=>({...e,d:dayOf(e)})),used=new Set();
  const take=f=>{const e=ev.find(x=>!used.has(x)&&f(x));if(e)used.add(e);return e},inW=d=>d>=m&&d<=end;
  const add=o=>items.push({min:0,st:'todo',u:'',...o}),part=(k,f)=>{if(!ENG[k]&&needs(D).includes(k)){bad.add(k);return}try{f(ENG[k])}catch(e){console.warn('AS '+k+' :',e.message);bad.add(k)}};
  const stOf=d=>d&&(d.st==='ok'||d.st==='skip')?d.st:'todo';const viaH=new Set();let rest=[],mw=null,MP=null;
  if(mc(D)&&needs(D).includes('multi'))part('multi',E=>{MP=E.buildPlan({...mc(D),vma:+(D.prof&&D.prof.cfg&&D.prof.cfg.vma)||0},D.multi.done||{});mw=MP.find(w=>w.m===m)||null;if(!mw)return;rest=mw.rest||[];
   mw.s.forEach(s=>{const sp=SPA[s.sport];if(sp&&!leads(D,s.sport)&&own(D,s.sport))return;const d=(D.multi.done||{})[s.id],link=sp&&leads(D,s.sport);let st=stOf(d);
    const e=take(x=>x.app==='multi'&&x.id===s.id)||sp&&(st==='ok'&&d.rid&&take(x=>x.app===sp&&String(x.id)===String(d.rid))||take(x=>x.app===sp&&x.d===s.date&&!/^fit-/.test(x.id)));if(e)st='ok';
    add({app:link?sp:'multi',d:s.date,id:s.id,t:st==='ok'&&d&&d.t||s.t,min:st==='ok'&&d&&d.min||s.min,st,key:s.key&&s.kind!=='race',why:s.why,race:s.kind==='race',u:link&&s.sport!=='run'?'?s='+encodeURIComponent(s.id):''})})});
  if(own(D,'bike'))part('bike',E=>{const b=D.bike,P=E.build({...b.cfg,ftp:b.ftp||0,lthr:b.lthr||0,fcmax:b.fcmax||0},b.done||{});plan1(P,b,'ride','Vélo')});
  if(own(D,'swim'))part('swim',E=>{const b=D.swim,P=E.build({...b.cfg,css:b.css||0,pool:+(b.pool||25),sgear:b.sgear||['planche','pull'],...(b.swl?{swl:b.swl}:{})},b.done||{});plan1(P,b,'swim','Natation')});
  function plan1(P,b,app,n){P.flatMap(w=>w.s).filter(s=>inW(s.date)).forEach(s=>{const r=(b.log||[]).find(x=>x.ses===s.id),st=r?'ok':stOf((b.done||{})[s.id]);if(st==='ok')take(x=>x.app===app&&x.d===s.date&&!/^fit-/.test(x.id));
   add({app,d:s.date,id:s.id,t:s.kind==='race'?s.t:n+' · '+low1(s.t),min:r&&r.min||s.min,st,key:s.key&&s.kind!=='race',why:s.why,race:s.kind==='race',u:'?s='+encodeURIComponent(s.id)})})}
  if(D.hybrid&&D.hybrid.cfg)part('hybrid',E=>{const S=D.hybrid,opt=S.opt||{},vma=+(S.ath||{}).vma||+(D.prof&&D.prof.cfg&&D.prof.cfg.vma)||0,best={},n={};
   (S.log||[]).forEach(r=>{(r.sp||[]).forEach(([e,f,s])=>{if(!E.ST[e]||f<.5||!(s>0))return;const v=Math.round(s/f*(f<1?1.05:1));if(!best[e]||v<best[e])best[e]=v});if(r.rpe>=3){const k=monday(r.date);n[k]=(n[k]||0)+1}});
   const p={cat:'h',div:'open',lvl:2,gear:Object.keys(E.GEAR),weak:[],...S.ath,vma,best},c=mc(D);let tri=null;
   if(c&&opt.link!==false&&c.raceDate>=S.cfg.start){if(!MP&&ENG.multi)MP=ENG.multi.buildPlan(c,D.multi.done||{});if(MP)tri={race:c.raceDate,weeks:MP}}
   const w=E.planOf(S.cfg,p,tri,t,new Set(Object.keys(n).filter(k=>n[k]>=2).map(k=>addD(k,7)))).find(x=>x.m===m);
   (w?w.s:[]).forEach(s=>{const isRun=E.RUNK.includes(s.k),r=(S.log||[]).find(x=>x.ses===s.id),x=isRun?'run':s.k==='fo'?'lift':'';let st=r?'ok':stOf((S.done||{})[s.id]);
    if(r)take(e=>e.app==='hybrid'&&e.d===s.date);else if(x&&s.date<=t&&take(e=>e.app===x&&e.d===s.date)){st='ok';if(x==='lift')viaH.add(s.date)}
    add({app:isRun&&hybRuns(D)?'run':'hybrid',d:s.date,id:s.id,t:s.k==='race'||isRun?s.t:'Hyrox · '+low1(s.t),min:r&&r.min||s.min,st,key:s.key&&s.k!=='race',why:s.why,race:s.k==='race'})})});
  if(own(D,'run')&&!hybRuns(D))part('run',E=>{const c=D.prof.cfg,I=E.week(c,D.prof.wk,m).filter(i=>i.date>=(c.created||''));const fam=x=>['vmac','vmal','seuil','spec','fartlek','rappel'].includes(x)?'q':x==='long'?'l':'e',ty=e=>Object.keys(E.T).find(k=>E.T[k].n===e.label)||'ef';
   I.forEach(i=>{i.e=take(e=>e.app==='run'&&ty(e)===i.t)});I.forEach(i=>{if(!i.e)i.e=take(e=>e.app==='run'&&fam(ty(e))===fam(i.t))});
   I.forEach(i=>add({app:'run',d:i.date,id:'run-'+i.date,t:'Course · '+low1(E.T[i.t].n).replace(/^vMA/,'VMA'),min:i.mn,st:i.e?'ok':'todo',on:i.e&&i.e.d!==i.date?i.e.d:'',key:['long','spec'].includes(i.t),why:i.adj||E.T[i.t].why}))});
  if(crossOn(D))part('cross',E=>{const S=D.cross,cfg={lvl:2,cat:'h',gear:Object.keys(E.GEAR),days:[1,3,5],min:60,force:true,skills:[],care:[],...S.cfg},rm={};E.LK.forEach(l=>{if(S.rm&&S.rm[l]&&S.rm[l].kg>0)rm[l]=S.rm[l].kg});
   const who={cat:cfg.cat,lvl:+cfg.lvl,gear:cfg.gear,care:cfg.care,avoid:S.avoid||[],sk:S.sk||{},rm},c=mc(D),SP={run:['ca','sq'],ride:['sq'],swim:['pu','pl'],hybrid:['sq','hi']};let tri=null;
   if(c&&c.raceDate>=addD(t,-28)&&(S.opt||{}).link!==false&&ENG.multi)tri={race:c.raceDate,weeks:ENG.multi.buildPlan(c,D.multi.done||{})};
   const spEv=e=>/^(perf|fit)-/.test(e.id)?'':e.app==='multi'?(/natation/i.test(e.label)?'swim':/v[ée]lo/i.test(e.label)?'ride':/course|encha/i.test(e.label)?'run':''):e.app;
   const load=d=>[...new Set([...new Set(EV.filter(e=>dayOf(e)===addD(d,-1)).map(spEv).filter(s=>SP[s]))].flatMap(s=>SP[s]))].slice(0,3),dy=S.day||{};
   const w=E.weekOf(cfg,who,m,tri,dy,load);if(w.comp&&EV.some(e=>e.app==='hybrid'&&monday(dayOf(e))===m))w.s=[];
   for(let i=0;i<7;i++){const d=addD(m,i),x=dy[d];if(x&&x.add&&!w.s.some(s=>s.date===d))w.s.push(E.ses(x.bare?{...who,gear:[]}:who,{date:d,wk:E.wkNo(m),min:x.min||(w.comp?Math.min(30,+cfg.min):+cfg.min),seed:Math.round(pd(d).getTime()/864e5)+(x.rr||0)*1000,av:load(d),comp:w.comp?1:0,force:false}))}
   w.s.forEach(s=>{const r=(S.log||[]).find(x=>x.sid===s.id)||(S.log||[]).find(x=>x.date===s.date&&(!x.sid||x.sid.slice(0,10)===s.date));if(r)take(e=>e.app==='cross'&&e.d===r.date);
    add({app:'cross',d:s.date,id:s.id,t:'Cross · '+s.t,min:r&&r.min||s.min,st:r?'ok':'todo',on:r&&r.date!==s.date?r.date:'',why:s.comp?'Haut du corps et gainage, pour ménager tes jambes.':''})})});
  if(liftOn(D))part('lift',mkL=>{const S={...D.lift,hist:D.lift.hist||[],rem:{days:[0,2,4],...D.lift.rem},qf:{dur:30,focus:'full',warm:1,cool:1,mode:'libre',...D.lift.qf}},L=mkL(S,mc(D)?D.multi:null,ENG.multi),prog=S.qf.mode==='prog',pm=prog&&S.prog;
   const did=[...new Set(S.hist.map(h=>h.d).filter(inW))];did.forEach(d=>{if(viaH.has(d))return;while(take(x=>x.app==='lift'&&x.d===d));add({app:'lift',d,id:'lift-'+d,t:'Musculation',st:'ok'})});
   if(prog&&!S.prog)return;const w=pm?Math.round((pd(m)-pd(S.prog.start))/6048e5):0;if(pm&&(w<0||w>=L.progLen()))return;
   let left=L.weekGoal(m)-did.length;const cur=m===monday(t),slots=pm?L.slotsAt(w).filter(s=>!(S.prog.done||{})[w+'-'+s[0]]):null,first=pm&&cur?L.nextSlot():null;if(pm)left=Math.min(left,slots.length);
   const F={full:'corps entier',haut:'haut du corps',bas:'jambes',core:'gainage'},ph=pm?L.phaseAt(w):null,wc=(S.qf.warm?170:0)+(S.qf.cool?200:0);
   L.liftDays(m).filter(d=>d>=t&&!did.includes(d)).slice(0,Math.max(0,left)).forEach((d,i)=>{const s=pm?d===t&&first||(slots.length===1?slots[0]:null):null,ids=s&&(S.prog.sess||{})[s[0]]||[];
    add({app:'lift',d,id:'lift-'+d,t:pm?s?'Musculation · séance '+s[0]+', '+low1(s[1]):'Musculation · séance du programme':'Musculation · '+(F[S.qf.focus]||'séance libre'),min:pm?ids.length?Math.round((ids.length*ph[1]*(40+ph[3])+wc)/60):0:S.qf.dur,why:pm?'Semaine '+(w+1)+' sur '+L.progLen()+' de ton programme, phase '+low1(ph[0])+'.':''})})});
  /* short daily routines: only for today, only for those who use the app, and never presented as a duty */
  [['mobility','Mobilité · routine du jour',10],['mind','Mental · séance du jour',5]].forEach(([k,n,dm])=>{if(!daily(D,k))return;const c=D[k].cfg||{},g=+c.goal||4,days=new Set((D[k].log||[]).map(r=>r.date).filter(inW));
   days.forEach(d=>{const e=take(x=>x.app===k&&x.d===d);while(take(x=>x.app===k&&x.d===d));add({app:k,d,id:k+'-'+d,t:e&&e.label||n,st:'ok',opt:1})});
   if(inW(t)&&!days.has(t)&&days.size<g)add({app:k,d:t,id:k+'-'+t,t:n,min:+c.min||dm,opt:1,why:days.size+' jour'+(days.size>1?'s':'')+' sur '+g+' cette semaine.'})});
  /* everything else done that week, in any app */
  ev.forEach(e=>{if(!used.has(e)){const a=/^fit-/.test(e.id)?'fit':e.app;add({app:APPN[a]?a:'other',d:e.d,id:a+'-'+e.id,t:e.label||APPN[a]||'Séance',st:'ok',extra:1})}});
  const O={swim:0,ride:1,run:2,multi:3,hybrid:4,cross:5,lift:6};
  items.forEach((x,i)=>x.i=i);items.sort((a,b)=>a.d.localeCompare(b.d)||(a.opt||0)-(b.opt||0)||(a.extra||0)-(b.extra||0)||(/Enchaînement/.test(a.t)?1:0)-(/Enchaînement/.test(b.t)?1:0)||(O[a.app]??9)-(O[b.app]??9)||a.i-b.i);
  return{m,items,rest,bad:[...bad]}}

 /* next goal, whichever app holds it */
 function goal(D){const t=today(),o=[],p=(d,n)=>{if(d&&d>=t)o.push({d,n})};if(mc(D))p(mc(D).raceDate,mc(D).raceName||'Ta course');
  [['hybrid','Ton Hyrox'],['bike','Ton épreuve vélo'],['swim','Ton épreuve natation']].forEach(([k,n])=>{const c=D[k]&&D[k].cfg;if(c&&c.goal==='event'&&(k==='hybrid'||own(D,k)))p(c.date,c.name||n)});
  const r=D.prof&&D.prof.cfg;if(own(D,'run')&&r&&!r.noRace)p(r.race,r.goal||'Ta course');return o.sort((a,b)=>a.d.localeCompare(b.d))[0]||null}
 return{TAB,ready,week,goal,hasPlan,APPN,addD,monday,today,pd,dDiff}
})();
