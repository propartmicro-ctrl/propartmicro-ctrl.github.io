begin;
-- AS Coaching : parrainage. Chacun a un lien ; quand un nouveau venu l'accepte puis fait sa première séance, le parrain gagne un badge.
-- À coller dans Supabase > SQL Editor > Run, après supabase/groupes.sql. Peut être relancé sans risque.
-- Le parrain ne reçoit que des nombres : jamais le nom, l'e-mail, le sport ou les séances d'un filleul.

-- 1. Le code de chacun, créé seulement quand la personne invite. "valides" est un simple total : il reste si un filleul supprime son compte.
create table if not exists public.parrains (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       text not null unique,
  valides    integer not null default 0 check (valides >= 0),
  created_at timestamptz not null default now()
);
-- La réponse d'un nouveau venu. code vide : invitation refusée, lien retiré, ou parrain parti.
create table if not exists public.parrainages (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       text references public.parrains(code) on delete set null,
  created_at timestamptz not null default now(),
  valide_le  date                                                    -- jour où la première séance a été comptée
);
create index if not exists parrainages_code on public.parrainages(code);
alter table public.parrains enable row level security;
alter table public.parrainages enable row level security;
-- aucune écriture directe : tout passe par les fonctions plus bas
revoke all on table public.parrains, public.parrainages from public, anon, authenticated;
grant select on table public.parrains, public.parrainages to authenticated;
drop policy if exists "parrain : le sien" on public.parrains;
create policy "parrain : le sien" on public.parrains for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "parrainage : le sien" on public.parrainages;
create policy "parrainage : le sien" on public.parrainages for select to authenticated using (user_id = (select auth.uid()));

-- 2. Où j'en suis. Compte au passage les filleuls qui viennent de faire leur première séance, une seule fois chacun.
create or replace function public.parrainage_etat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.parrains;
begin
  if u is null then raise exception 'unauthorized'; end if;
  select * into p from public.parrains where user_id = u;
  if p.code is not null then
    with v as (
      update public.parrainages f set valide_le = public.as_jour()
       where f.code = p.code and f.valide_le is null
         and exists (select 1 from public.as_events e where e.user_id = f.user_id and e.id not like 'perf-%' and e.day <= public.as_jour() + 1)
      returning 1)
    update public.parrains x set valides = x.valides + (select count(*) from v) where x.user_id = u and exists (select 1 from v);
    select * into p from public.parrains where user_id = u;
  end if;
  return jsonb_build_object('code', p.code, 'valides', coalesce(p.valides, 0),
    'attente', (select count(*) from public.parrainages f where f.code = p.code and f.valide_le is null),
    'filleul', exists (select 1 from public.parrainages f where f.user_id = u and f.code is not null),
    'par', (select nullif(left(trim(n.name), 30), '') from public.parrainages f join public.parrains x on x.code = f.code
              join public.profiles n on n.id = x.user_id where f.user_id = u));
end $$;

-- 3. Mon code, créé au premier appel
create or replace function public.parrain_code() returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c text;
begin
  if u is null then raise exception 'unauthorized'; end if;
  select code into c from public.parrains where user_id = u;
  while c is null loop
    insert into public.parrains(user_id, code) values (u, public.as_code()) on conflict do nothing;
    select code into c from public.parrains where user_id = u;
  end loop;
  return c;
end $$;

-- 4. Une invitation vue par la personne connectée. "ok" : elle peut l'accepter.
--    Réservé aux comptes de moins de 30 jours, créés après celui du parrain, et sans parrain.
create or replace function public.parrain_apercu(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.parrains; r public.parrainages; ne timestamptz; np timestamptz;
begin
  if u is null then raise exception 'unauthorized'; end if;
  select * into p from public.parrains where code = upper(trim(p_code));
  if p.code is null then return jsonb_build_object('etat', 'inconnu'); end if;
  if p.user_id = u then return jsonb_build_object('etat', 'soi'); end if;
  select * into r from public.parrainages where user_id = u;
  if r.code is not null or r.valide_le is not null then return jsonb_build_object('etat', 'deja'); end if;
  select created_at into ne from auth.users where id = u;
  select created_at into np from auth.users where id = p.user_id;
  if ne is null or np is null or ne < now() - interval '30 days' or ne <= np then return jsonb_build_object('etat', 'ancien'); end if;
  return jsonb_build_object('etat', 'ok', 'par', (select nullif(left(trim(n.name), 30), '') from public.profiles n where n.id = p.user_id));
end $$;

-- 5. Accepter une invitation, la refuser, ou retirer le lien plus tard (p_oui faux)
create or replace function public.parrain_repondre(p_code text, p_oui boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); e text;
begin
  if u is null then raise exception 'unauthorized'; end if;
  if p_oui then
    e := public.parrain_apercu(p_code)->>'etat';
    if e <> 'ok' then raise exception 'refused_%', e; end if;
    insert into public.parrainages(user_id, code) values (u, upper(trim(p_code)))
      on conflict (user_id) do update set code = excluded.code, created_at = now()
      where public.parrainages.code is null and public.parrainages.valide_le is null;
  else
    insert into public.parrainages(user_id) values (u) on conflict (user_id) do update set code = null;
  end if;
end $$;

-- 6. Droits : fonctions appelables seulement une fois connecté
revoke all on function public.parrainage_etat(), public.parrain_code(), public.parrain_apercu(text), public.parrain_repondre(text, boolean) from public, anon, authenticated;
grant execute on function public.parrainage_etat(), public.parrain_code(), public.parrain_apercu(text), public.parrain_repondre(text, boolean) to authenticated;
-- Accès, comptage et suppression du parrainage, avec de faux comptes. Finit toujours par une erreur 'BILAN' : elle annule tout.
-- Aucun crochet dans le bilan = tout est bon. Peut donc aussi être joué sur la base en service.
do $T$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); v uuid := gen_random_uuid(); r text := ''; j jsonb; ca text; cb text; n int; n0 int; f text;
begin
 select count(*) into n0 from auth.users;
 -- A parrain ancien, B et C nouveaux, V vieux compte
 insert into auth.users(id,email,created_at) values (a,a||'@example.invalid',now()-interval '60 days'),(b,b||'@example.invalid',now()-interval '1 day'),(c,c||'@example.invalid',now()),(v,v||'@example.invalid',now()-interval '50 days');
 insert into public.profiles(id,name) values (a,'Alice') on conflict (id) do update set name=excluded.name;
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 j := public.parrainage_etat(); if j->>'code' is not null or (j->>'valides')::int<>0 or (j->>'filleul')::boolean then r := r||' [départ '||j||']'; end if;
 ca := public.parrain_code(); if ca !~ '^[A-Z0-9]{6}$' or public.parrain_code()<>ca then r := r||' [code]'; end if;
 if public.parrain_apercu(ca)->>'etat'<>'soi' then r := r||' [soi]'; end if;
 begin perform public.parrain_repondre(ca,true); r := r||' [auto-parrainage]'; exception when raise_exception then null; end;
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',v)::text, true); set local role authenticated;
 if public.parrain_apercu(ca)->>'etat'<>'ancien' or public.parrain_apercu('ZZZZ')->>'etat'<>'inconnu' then r := r||' [vieux compte]'; end if;
 -- B refuse, change d'avis, accepte
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',b)::text, true); set local role authenticated;
 j := public.parrain_apercu(lower(ca)); if j->>'etat'<>'ok' or j->>'par'<>'Alice' then r := r||' [aperçu '||j||']'; end if;
 perform public.parrain_repondre(ca,false); if (public.parrainage_etat()->>'filleul')::boolean then r := r||' [refus]'; end if;
 perform public.parrain_repondre(ca,true); j := public.parrainage_etat(); if not (j->>'filleul')::boolean or j->>'par'<>'Alice' then r := r||' [accord '||j||']'; end if;
 if public.parrain_apercu(ca)->>'etat'<>'deja' then r := r||' [deja]'; end if;
 cb := public.parrain_code();
 -- B ne lit ni n'écrit rien d'autre que ses lignes
 select count(*) into n from public.parrains; if n<>1 then r := r||' [B lit '||n||' parrains]'; end if;
 select count(*) into n from public.parrainages; if n<>1 then r := r||' [B lit parrainages]'; end if;
 foreach f in array array['update public.parrains set valides=99','insert into public.parrainages(user_id) values ('''||c||''')','update public.parrainages set valide_le=current_date','delete from public.parrainages','truncate public.parrains'] loop begin execute f; r := r||' [ECRITURE '||f||']'; exception when insufficient_privilege then null; end; end loop;
 -- A : inscrit sans séance, rien qui désigne B
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 j := public.parrainage_etat(); if (j->>'valides')::int<>0 or (j->>'attente')::int<>1 or j::text like '%'||b||'%' then r := r||' [attente '||j||']'; end if;
 -- pas de cercle : A est plus ancien que B
 if public.parrain_apercu(cb)->>'etat'<>'ancien' then r := r||' [cercle]'; end if;
 select count(*) into n from public.parrainages; if n<>0 then r := r||' [A lit ses filleuls]'; end if;
 reset role; insert into public.as_events(user_id,app,id,day,xp) values (b,'mind','perf-1',current_date,5);
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 if (public.parrainage_etat()->>'valides')::int<>0 then r := r||' [bonus compté]'; end if;
 reset role; insert into public.as_events(user_id,app,id,day,xp) values (b,'mobility','x1',current_date,5);
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated;
 j := public.parrainage_etat(); j := public.parrainage_etat(); if (j->>'valides')::int<>1 or (j->>'attente')::int<>0 then r := r||' [compte '||j||']'; end if;
 -- B retire le lien puis tente de revenir : pas de second point
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',b)::text, true); set local role authenticated;
 perform public.parrain_repondre(null,false); if (public.parrainage_etat()->>'filleul')::boolean then r := r||' [lien reste]'; end if;
 begin perform public.parrain_repondre(ca,true); r := r||' [double point]'; exception when raise_exception then null; end;
 -- anonyme
 reset role; perform set_config('request.jwt.claims','',true); set local role anon;
 foreach f in array array['select public.parrainage_etat()','select public.parrain_code()','select public.parrain_apercu('''||ca||''')','select public.parrain_repondre('''||ca||''',true)','select * from public.parrains','select * from public.parrainages'] loop begin execute f; r := r||' [FUITE anon '||f||']'; exception when insufficient_privilege then null; end; end loop;
 -- C accepte, B supprime son compte : le total de A reste ; puis A part : C garde son compte, sans lien
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',c)::text, true); set local role authenticated; perform public.parrain_repondre(ca,true);
 reset role; perform set_config('request.jwt.claims', json_build_object('sub',b)::text, true); set local role authenticated; perform public.delete_my_account(); reset role;
 select count(*) into n from public.parrainages where user_id=b; if n<>0 then r := r||' [B reste]'; end if; select count(*) into n from public.parrains where user_id=b; if n<>0 then r := r||' [code B reste]'; end if;
 select valides into n from public.parrains where user_id=a; if n<>1 then r := r||' [total perdu]'; end if;
 perform set_config('request.jwt.claims', json_build_object('sub',a)::text, true); set local role authenticated; perform public.delete_my_account(); reset role;
 select count(*) into n from public.parrains where user_id=a; if n<>0 then r := r||' [A reste]'; end if;
 select count(*) into n from public.parrainages where user_id=c and code is null; if n<>1 then r := r||' [C mal détaché]'; end if;
 perform set_config('request.jwt.claims', json_build_object('sub',c)::text, true); set local role authenticated; j := public.parrainage_etat(); if (j->>'filleul')::boolean then r := r||' [C garde un lien]'; end if; perform public.delete_my_account(); reset role;
 perform set_config('request.jwt.claims', json_build_object('sub',v)::text, true); set local role authenticated; perform public.delete_my_account(); reset role;
 select count(*) into n from auth.users; if n<>n0 then r := r||' [comptes]'; end if;
 raise exception 'BILAN (tout annulé) :%', r||' fin';
end $T$;
