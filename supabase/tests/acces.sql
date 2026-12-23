-- Accès, calculs et suppression des groupes et défis, avec de faux comptes. Finit toujours par une erreur 'BILAN' : elle annule tout.
-- Aucun crochet dans le bilan = tout est bon. Peut donc aussi être joué sur la base en service.
do $T$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); x uuid := gen_random_uuid(); r text := ''; t date := (now() at time zone 'Europe/Paris')::date;
 m0 date := date_trunc('week', t)::date; g uuid; gc text; j jsonb; k jsonb; d1 uuid; d2 uuid; d3 uuid; dc text; n int; v numeric; s text; u uuid; f text; n0 int;
begin
 select count(*) into n0 from auth.users;
 insert into auth.users(id,email) select q, q||'@example.invalid' from unnest(array[a,b,c,x]) q;
 -- séances : A course + vélo + muscu + mental + bonus ; B course seulement ; C mobilité
 insert into public.runs(user_id,id,date,data) values (a,'r1',m0,'{"km":10.5,"min":60,"hr":150,"t":"ef"}'),(b,'r1',m0,'{"km":5,"min":30}'),(b,'r2',m0,'{"km":"9999","min":1e9}');
 insert into public.as_bike_profils(user_id,data) values (a,jsonb_build_object('v',1,'rides',jsonb_build_array(jsonb_build_object('id','bike-1','km',40,'min',90,'ap',222),jsonb_build_object('id','bike-old','km',500,'min',90)))),(b,'{"rides":"abc"}');
 insert into public.as_swim_profils(user_id,data) values (a,'{"swims":[{"id":"swim-1","m":1500,"min":30}]}');
 insert into public.as_multi_profils(user_id,data) values (a,jsonb_build_object('done',jsonb_build_object(m0||'-bike-end',jsonb_build_object('min',45,'st','ok')))),(b,'{"done":[]}');
 insert into public.as_lift_profils(user_id,data) values (a,jsonb_build_object('hist',jsonb_build_array(jsonb_build_object('d',m0,'sets',jsonb_build_array(1,2,3,4)))));
 insert into public.as_events(user_id,app,id,day,xp,label) values (a,'run','r1',m0,100,'Endurance'),(a,'run','perf-x',m0,100,'bonus'),(a,'ride','bike-1',m0,100,'Nom secret'),(a,'ride','fit-1',m0,10,'pos'),(a,'swim','swim-1',m0,10,''),
  (a,'multi',m0||'-bike-end',m0,10,'x'),(a,'lift',m0::text,m0,10,'x'),(a,'mind','q',m0,10,'Moral bas'),(a,'fuel','q',m0,10,'x'),(a,'mobility','q',m0,10,'x'),(a,'run','futur',t+1,10,'x'),
  (b,'run','r1',m0,100,'Endurance'),(b,'run','r2',m0,100,'Seuil'),(c,'mobility','m1',m0,10,'Mob');
 -- ligue existante, créée par AS Run, sans aucun partage
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 select (q->>'id')::uuid, q->>'code' into g, gc from (select public.create_league('Test','Alice') q) z;
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',b)::text, true); set local role authenticated;
 perform public.join_league(gc,'Bob');
 insert into public.league_stats(user_id,data) values (b, jsonb_build_object('name','Bobby','lvl',7,'streak',3,'ws',jsonb_build_array(jsonb_build_object('m',m0-7,'p',4,'d',3),jsonb_build_object('m',m0,'p',4,'d',1)),'feed',jsonb_build_array(jsonb_build_object('k','r1','date',m0,'n','Endurance','min',30))));
 j := public.groupe_detail(g);
 if j#>>'{membres,0,nom}' <> 'Bobby' or (j#>>'{membres,0,p}')::int <> 4 or (j#>>'{membres,0,d}')::int <> 1 or (j#>>'{membres,0,niv}')::int <> 7 or (j#>>'{membres,0,serie}')::int <> 3 or (j#>>'{membres,0,sc1}')::numeric <> .75 then r := r||' [ligue existante '||(j->'membres')||']'; end if;
 if j#>>'{membres,1,tout}' <> 'false' or (j#>>'{membres,1,p}')::int <> 0 then r := r||' [A sans accord visible]'; end if;
 if jsonb_array_length(j->'fil') <> 1 or j#>>'{fil,0,k}' <> b||':r1' then r := r||' [fil existant '||(j->'fil')||']'; end if;
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated; select count(*) into n from public.league_stats; if n <> 0 then r := r||' [A lit les chiffres bruts de B]'; end if;
 -- A accepte le partage sans le fil
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 insert into public.group_shares(user_id,plan) values (a, jsonb_build_object(m0,10));
 j := public.groupe_detail(g); k := (select q from jsonb_array_elements(j->'membres') q where q->>'me' = 'true');
 if (k->>'d')::int <> 5 or (k->>'p')::int <> 10 or (k->>'sc')::numeric <> .5 then r := r||' [décompte A '||k||']'; end if;
 if jsonb_array_length(j->'fil') <> 1 then r := r||' [fil A sans accord]'; end if;
 update public.group_shares set feed = true;
 j := public.groupe_detail(g); if jsonb_array_length(j->'fil') <> 6 then r := r||' [fil A '||(j->'fil')||']'; end if;
 if j::text ~ 'secret|Moral|222|10\.5|perf|"hr"' then r := r||' [FUITE détail '||j||']'; end if;
 insert into public.cheers(league_id,run_key,from_user,to_user) values (g,b||':r1',a,b);
 j := public.groupe_detail(g); if not exists (select 1 from jsonb_array_elements(j->'fil') q where q->>'k' = b||':r1' and (q->>'bravos')::int = 1 and (q->>'moi')::boolean) then r := r||' [bravo]'; end if;
 -- défis
 k := public.creer_defi(jsonb_build_object('name','Km vélo','mode','chacun','metric','km','sport','ride','goal',100,'start',m0,'end',m0+27,'league',g,'nom','Alice')); d1 := (k->>'id')::uuid;
 if (k#>>'{membres,0,total}')::numeric <> 40 then r := r||' [km vélo '||k||']'; end if;
 k := public.creer_defi(jsonb_build_object('name','Km tous','mode','max','metric','km','sport','tous','start',m0,'end',m0+27,'nom','Alice'));  if (k#>>'{membres,0,total}')::numeric <> 52 then r := r||' [km tous '||k||']'; end if; dc := k->>'code'; d2 := (k->>'id')::uuid;
 k := public.creer_defi(jsonb_build_object('name','Heures','mode','chacun','metric','heures','sport','tous','goal',3,'start',m0,'end',m0+6,'nom','Alice')); if (k#>>'{membres,0,total}')::numeric <> 4.0 then r := r||' [heures '||k||']'; end if;
 k := public.creer_defi(jsonb_build_object('name','4 par semaine','mode','chacun','metric','seances','sport','tous','goal',4,'hebdo',true,'start',m0,'end',m0+13,'nom','Alice')); if (k#>>'{membres,0,ok}')::int <> 1 or (k#>>'{membres,0,sem,0}')::numeric <> 5 then r := r||' [hebdo '||k||']'; end if;
 k := public.creer_defi(jsonb_build_object('name','Jours','mode','chacun','metric','jours','sport','tous','goal',4,'start',m0,'end',m0+13,'nom','Alice')); if (k#>>'{membres,0,total}')::numeric <> 1 then r := r||' [jours '||k||']'; end if;
 k := public.creer_defi(jsonb_build_object('name','Duel','duel',true,'adversaire',b,'league',g,'mode','max','metric','seances','sport','run','start',m0,'end',m0+13,'nom','Alice')); d3 := (k->>'id')::uuid; if k#>>'{attente,0}' <> 'Bob' then r := r||' [duel attente]'; end if;
 foreach s in array array['{"mode":"max","goal":3}','{"mode":"equipe","duel":true,"goal":3}','{"end":"2020-01-01"}','{"goal":-1}','{"hebdo":true,"goal":3,"end":"'||m0+9||'"}','{"goal":3,"league":"'||x||'"}','{"goal":3,"end":"'||m0+200||'"}','{"goal":3,"metric":"poids"}','{"goal":3,"sport":"mind"}'] loop
  begin perform public.creer_defi(jsonb_build_object('name','Bad','mode','chacun','metric','seances','sport','run','start',m0,'end',m0+13)||s::jsonb); r := r||' [accepté '||s||']'; exception when others then null; end; end loop;
 -- B : membre du groupe
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',b)::text, true); set local role authenticated;
 j := public.groupes_etat()->'defis'; if jsonb_array_length(j) <> 2 then r := r||' [B voit '||jsonb_array_length(j)||' défis]'; end if;
 if exists (select 1 from jsonb_array_elements(j) q where q->>'membres' is not null or q->>'code' is not null) then r := r||' [FUITE résultats avant accord]'; end if;
 perform public.participer_defi(d1,null,'Bob'); k := public.participer_defi(d3,null,'Bob'); if jsonb_array_length(k->'membres') <> 2 or (k#>>'{membres,0,total}')::numeric <> 2 then r := r||' [duel '||k||']'; end if;
 begin perform public.participer_defi(d2,null,'Bob'); r := r||' [entrée sans code]'; exception when others then null; end;
 perform public.quitter_defi(d1,true); select count(*) into n from public.defi_members where defi_id = d1; if n <> 1 then r := r||' [B supprime le défi de A]'; end if;
 begin perform public.retirer_membre(g,a); r := r||' [B retire A]'; exception when others then null; end;
 -- X : personne extérieure
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',x)::text, true); set local role authenticated;
 begin perform public.groupe_detail(g); r := r||' [FUITE groupe]'; exception when others then null; end;
 foreach u in array array[d1,d2,d3] loop begin perform public.participer_defi(u,null,'X'); r := r||' [X entre]'; exception when others then null; end; end loop;
 foreach f in array array['group_shares','defis','defi_members','league_stats','cheers','leagues','league_members'] loop execute 'select count(*) from public.'||f into n; if n <> 0 then r := r||' [FUITE '||f||' '||n||']'; end if; end loop;
 foreach f in array array['insert into public.defis(code,name,mode,metric,sport,start_day,end_day) values (''A'',''aa'',''max'',''km'',''run'',current_date,current_date)','insert into public.defi_members(defi_id,user_id) values ('''||d1||''','''||x||''')','update public.defi_members set accepted=true','delete from public.defis','insert into public.group_shares(user_id) values ('''||a||''')',
   'select * from public.as_seances(array['''||a||'''::uuid],current_date-9,current_date)','select public.as_defi_json('''||d2||''','''||a||''')'] loop begin execute f; r := r||' [FUITE '||f||']'; exception when insufficient_privilege then null; end; end loop;
 k := public.defi_apercu(dc); if k->>'membres' is not null or k->>'par' <> 'Alice' then r := r||' [aperçu '||k||']'; end if;
 perform public.participer_defi(null,lower(dc),'Xav');
 if public.defi_apercu((select code from public.defis limit 1)) is not null then r := r||' [X lit un défi]'; end if;
 -- anonyme
 reset role; perform set_config('request.jwt.claims','',true); set local role anon;
 foreach f in array array['select public.groupes_etat()','select public.groupe_detail('''||g||''')','select public.defi_apercu('''||dc||''')','select * from public.defis','select * from public.group_shares','select public.creer_defi(''{}'')'] loop begin execute f; r := r||' [FUITE anon '||f||']'; exception when insufficient_privilege then null; end; end loop;
 -- C entre puis est retiré : ancien code mort, ses défis du groupe s'arrêtent
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',c)::text, true); set local role authenticated;
 perform public.join_league(gc,'Chloé'); insert into public.group_shares(mob,cible) values (true,2); perform public.participer_defi(d1,null,'Chloé');
 k := (select q from jsonb_array_elements(public.groupe_detail(g)->'membres') q where q->>'me' = 'true'); if (k->>'d')::int <> 1 or (k->>'p')::int <> 2 then r := r||' [mobilité seule '||k||']'; end if;
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 s := public.retirer_membre(g,c); if s = gc then r := r||' [code inchangé]'; end if;
 reset role; select count(*) into n from public.defi_members where user_id = c; if n <> 0 then r := r||' [C reste dans un défi]'; end if;
 -- A supprime son compte : B garde le groupe et en devient responsable
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated; perform public.delete_my_account(); reset role;
 select count(*) into n from public.leagues where id = g and owner = b; if n <> 1 then r := r||' [groupe sans responsable]'; end if;
 select count(*) into n from public.defi_members where user_id = a; if n <> 0 then r := r||' [A reste]'; end if; select count(*) into n from public.group_shares where user_id = a; if n <> 0 then r := r||' [partage A reste]'; end if;
 select count(*) into n from public.defis d where not exists (select 1 from public.defi_members m where m.defi_id = d.id); if n <> 0 then r := r||' ['||n||' défis vides]'; end if;
 select count(*) into n from public.defis where id in (d1,d2,d3); if n <> 3 then r := r||' [défis perdus '||n||']'; end if;
 foreach u in array array[b,c,x] loop perform set_config('request.jwt.claims', json_build_object('sub',u)::text, true); set local role authenticated; perform public.delete_my_account(); reset role; end loop;
 select count(*) into n from public.leagues where id = g; if n <> 0 then r := r||' [groupe reste]'; end if; select count(*) into n from public.defis where id in (d1,d2,d3); if n <> 0 then r := r||' [défis restent]'; end if;
 select count(*) into n from auth.users; if n <> n0 then r := r||' [comptes]'; end if;
 raise exception 'BILAN (tout annulé) :%', r||' fin';
end $T$;
