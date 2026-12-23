-- AS Coaching : groupes (toutes les applis) et défis.
-- À coller dans Supabase > SQL Editor > Run, après supabase/comptes.sql. Peut être relancé sans risque.
-- Les groupes sont les ligues d'AS Run : mêmes tables, mêmes codes, mêmes membres. Rien n'y est modifié ni effacé.
-- Ne sortent d'ici que des nombres de séances, des totaux (km, heures) et, avec accord, le sport et la durée.
-- Jamais : cardio, poids, allures, parcours, ressenti, AS Mind, AS Fuel, AS Fit.

-- 1. Ce que chacun accepte de partager avec ses groupes. Pas de ligne = rien de plus que ce qu'AS Run partageait déjà.
create table if not exists public.group_shares (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  feed       boolean not null default false,                 -- montrer sport et durée des séances
  plan       jsonb not null default '{}' check (jsonb_typeof(plan) = 'object' and length(plan::text) < 4000), -- {lundi: séances prévues}
  cible      smallint check (cible between 1 and 14),        -- séances par semaine, pour qui n'a pas de plan
  mob        boolean not null default false,                 -- compter la mobilité (seulement si c'est sa seule appli)
  updated_at timestamptz not null default now()
);
alter table public.group_shares enable row level security;
revoke all on table public.group_shares from public, anon, authenticated;
grant select, insert, update, delete on table public.group_shares to authenticated;
drop policy if exists "partage : le sien" on public.group_shares;
create policy "partage : le sien" on public.group_shares for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Les chiffres envoyés par AS Run ne se lisent plus directement entre membres : seule groupe_detail() les donne, selon le choix de chacun.
drop policy if exists "stats : moi et mes ligues" on public.league_stats;
drop policy if exists "stats : les siennes" on public.league_stats;
create policy "stats : les siennes" on public.league_stats for select to authenticated using (user_id = (select auth.uid()));

-- 2. Défis. Aucune écriture directe : tout passe par les fonctions plus bas.
create table if not exists public.defis (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  league_id  uuid references public.leagues(id) on delete cascade, -- vide : défi par lien, hors groupe
  owner      uuid references auth.users(id) on delete set null,
  name       text not null check (char_length(name) between 2 and 40),
  duel       boolean not null default false,
  mode       text not null check (mode in ('chacun','equipe','max')),
  metric     text not null check (metric in ('seances','jours','km','heures')),
  sport      text not null check (sport in ('tous','run','ride','swim','lift','hybrid','cross','mobility')),
  hebdo      boolean not null default false,                       -- objectif à atteindre chaque semaine
  goal       numeric check (goal > 0 and goal <= 20000),
  start_day  date not null,
  end_day    date not null,
  created_at timestamptz not null default now(),
  check (end_day between start_day and start_day + 91),
  check ((mode = 'max') = (goal is null)),
  check (not duel or mode <> 'equipe'),
  check (not hebdo or (mode = 'chacun' and extract(isodow from start_day) = 1 and (end_day - start_day + 1) % 7 = 0))
);
create index if not exists defis_league on public.defis(league_id);
create table if not exists public.defi_members (
  defi_id      uuid not null references public.defis(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Membre' check (char_length(display_name) between 1 and 30),
  accepted     boolean not null default true,                      -- faux : invité à un duel, pas encore répondu
  joined_at    timestamptz not null default now(),
  primary key (defi_id, user_id)
);
create index if not exists defi_members_user on public.defi_members(user_id);
alter table public.defis enable row level security;
alter table public.defi_members enable row level security;
revoke all on table public.defis, public.defi_members from public, anon, authenticated;
grant select on table public.defis, public.defi_members to authenticated;
drop policy if exists "défis : les siens" on public.defis;
create policy "défis : les siens" on public.defis for select to authenticated
  using (owner = (select auth.uid()));
drop policy if exists "défis : ses participations" on public.defi_members;
create policy "défis : ses participations" on public.defi_members for select to authenticated
  using (user_id = (select auth.uid()));

-- 3. Quand quelqu'un quitte un groupe ou supprime son compte : ses défis de ce groupe s'arrêtent, le groupe garde un responsable.
create or replace function public.as_membre_parti() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.defi_members dm using public.defis d
   where d.id = dm.defi_id and d.league_id = old.league_id and dm.user_id = old.user_id;
  update public.leagues l set owner = (select m.user_id from public.league_members m where m.league_id = l.id and m.user_id <> old.user_id order by m.joined_at, m.user_id limit 1)
   where l.id = old.league_id and (l.owner is null or l.owner = old.user_id);
  -- plus aucun groupe : ce qui était partagé n'a plus de raison d'être gardé
  if not exists (select 1 from public.league_members m where m.user_id = old.user_id) then
    delete from public.group_shares where user_id = old.user_id;
    delete from public.league_stats where user_id = old.user_id;
  end if;
  return null;
end $$;
drop trigger if exists as_membre_parti on public.league_members;
create trigger as_membre_parti after delete on public.league_members for each row execute function public.as_membre_parti();
create or replace function public.as_defi_vide() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.defis d where d.id = old.defi_id
     and not exists (select 1 from public.defi_members m where m.defi_id = d.id and m.accepted);
  return null;
end $$;
drop trigger if exists as_defi_vide on public.defi_members;
create trigger as_defi_vide after delete on public.defi_members for each row execute function public.as_defi_vide();

-- 4. Outils internes (non appelables depuis les applis)
create or replace function public.as_jour() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Paris')::date $$;
create or replace function public.as_num(j jsonb, k text, cap numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j->k) = 'number' then least(greatest((j->>k)::numeric, 0), cap) else 0 end $$;
create or replace function public.as_liste(j jsonb) returns jsonb
language sql immutable set search_path = '' as $$ select case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end $$;
create or replace function public.as_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6) $$;

-- Les séances de quelques personnes. as_events dit ce qui compte, sans doublon entre applis ; les tables de chaque appli donnent km et minutes.
create or replace function public.as_seances(p_users uuid[], p_from date, p_to date)
returns table (user_id uuid, app text, id text, day date, sport text, label text, km numeric, min numeric)
language sql stable security definer set search_path = '' as $$
  with e as materialized (
    select e.user_id, e.app, e.id, e.day, e.label,
           case when e.app <> 'multi' then e.app
                else case split_part(e.id, '-', 4) when 'swim' then 'swim' when 'bike' then 'ride' when 'run' then 'run' else 'multi' end end as sport
      from public.as_events e
     where e.user_id = any(p_users) and e.day between p_from and least(p_to, public.as_jour())
       and e.app in ('run','ride','swim','lift','multi','hybrid','cross','mobility')
       and e.id not like 'perf-%' and e.id not like 'fit-%'),
  x as (
    select r.user_id, 'run' as app, r.id, public.as_num(r.data, 'km', 400) as km, public.as_num(r.data, 'min', 1440) as min
      from public.runs r where r.user_id = any(p_users) and r.date between p_from - 1 and p_to + 1
    union all
    select t.user_id, 'ride', j->>'id', public.as_num(j, 'km', 1000), public.as_num(j, 'min', 1440)
      from public.as_bike_profils t, jsonb_array_elements(public.as_liste(t.data->'rides')) j where t.user_id = any(p_users)
    union all
    select t.user_id, 'swim', j->>'id', public.as_num(j, 'm', 50000) / 1000, public.as_num(j, 'min', 1440)
      from public.as_swim_profils t, jsonb_array_elements(public.as_liste(t.data->'swims')) j where t.user_id = any(p_users)
    union all
    select t.user_id, 'hybrid', j->>'id', 0, public.as_num(j, 'min', 1440)
      from public.as_hybrid_profils t, jsonb_array_elements(public.as_liste(t.data->'log')) j where t.user_id = any(p_users)
    union all
    select t.user_id, 'cross', j->>'id', 0, public.as_num(j, 'min', 1440)
      from public.as_cross_profils t, jsonb_array_elements(public.as_liste(t.data->'log')) j where t.user_id = any(p_users)
    union all
    select t.user_id, 'mobility', j->>'id', 0, public.as_num(j, 'min', 1440)
      from public.as_mobility_profils t, jsonb_array_elements(public.as_liste(t.data->'log')) j where t.user_id = any(p_users)
    union all -- musculation : 3 minutes par série, comme la charge totale d'AS Multi
    select t.user_id, 'lift', j->>'d', 0, least(1440, 3 * jsonb_array_length(public.as_liste(j->'sets')))
      from public.as_lift_profils t, jsonb_array_elements(public.as_liste(t.data->'hist')) j where t.user_id = any(p_users)
    union all
    select t.user_id, 'multi', d.key, 0, public.as_num(d.value, 'min', 1440)
      from public.as_multi_profils t, jsonb_each(case when jsonb_typeof(t.data->'done') = 'object' then t.data->'done' else '{}' end) d where t.user_id = any(p_users)),
  y as (select x.user_id, x.app, x.id, sum(x.km) as km, sum(x.min) as min from x group by 1, 2, 3)
  select e.user_id, e.app, e.id, e.day, e.sport, e.label, coalesce(y.km, 0), coalesce(y.min, 0)
    from e left join y on y.user_id = e.user_id and y.app = e.app and y.id = e.id
$$;

-- Séances prévues une semaine donnée : son plan, sinon la dernière semaine connue, sinon son objectif sans plan
create or replace function public.as_prevu(p_plan jsonb, p_cible smallint, p_m date) returns int
language sql stable set search_path = '' as $$
  select coalesce((select least(greatest((k.value)::text::numeric, 0), 30)::int from jsonb_each(p_plan) k
                    where jsonb_typeof(k.value) = 'number' and k.key ~ '^\d{4}-\d\d-\d\d$' and k.key <= p_m::text order by k.key desc limit 1), p_cible::int)
$$;

-- 5. Mes groupes, mon partage et mes défis, en un appel
create or replace function public.groupes_etat() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); t date := public.as_jour(); r jsonb;
begin
  if u is null then raise exception 'unauthorized'; end if;
  select jsonb_build_object(
    'jour', t,
    'partage', (select jsonb_build_object('feed', s.feed, 'cible', s.cible, 'mob', s.mob, 'plan', s.plan) from public.group_shares s where s.user_id = u),
    'groupes', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'mine', l.owner is not distinct from u,
        'nom', m.display_name, 'n', (select count(*) from public.league_members x where x.league_id = l.id)) order by lower(l.name), l.id)
      from public.league_members m join public.leagues l on l.id = m.league_id where m.user_id = u), '[]'),
    'defis', coalesce((select jsonb_agg(public.as_defi_json(d.id, u) order by d.end_day, d.created_at) from public.defis d
      where d.end_day >= t - 30 and (exists (select 1 from public.defi_members m where m.defi_id = d.id and m.user_id = u)
         or (not d.duel and d.end_day >= t and exists (select 1 from public.league_members m where m.league_id = d.league_id and m.user_id = u)))), '[]'))
  into r;
  return r;
end $$;

-- Un défi vu par quelqu'un. Les résultats ne sont donnés qu'aux participants.
create or replace function public.as_defi_json(p_id uuid, p_u uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.defis; ids uuid[]; me public.defi_members; res jsonb := null;
begin
  select * into d from public.defis where id = p_id;
  select * into me from public.defi_members where defi_id = p_id and user_id = p_u;
  select array_agg(user_id) into ids from public.defi_members where defi_id = p_id and accepted;
  if me.accepted then
    with s as (select s.user_id, (s.day - d.start_day) / 7 as w, s.day, s.km, s.min from public.as_seances(ids, d.start_day, d.end_day) s
                where case d.sport when 'tous' then s.sport <> 'mobility' else s.sport = d.sport end),
    v as (select s.user_id, s.w, case d.metric when 'seances' then count(*)::numeric when 'jours' then count(distinct s.day)::numeric
                                      when 'km' then sum(s.km) else sum(s.min) / 60 end as v from s group by 1, 2),
    m as (select m.user_id, m.display_name, m.joined_at, coalesce(sum(v.v), 0) as total,
                 coalesce(jsonb_object_agg(v.w, round(v.v, 1)) filter (where v.w is not null), '{}') as sem,
                 count(*) filter (where d.hebdo and v.v >= d.goal) as ok
            from public.defi_members m left join v on v.user_id = m.user_id where m.defi_id = p_id and m.accepted group by 1, 2, 3)
    select jsonb_agg(jsonb_build_object('u', m.user_id, 'me', m.user_id = p_u, 'nom', m.display_name, 'total', round(m.total, 1), 'sem', m.sem, 'ok', m.ok)
             order by case when d.hebdo then m.ok else 0 end desc, m.total desc, m.joined_at) into res from m;
  end if;
  return jsonb_build_object('id', d.id, 'league', d.league_id, 'name', d.name, 'duel', d.duel, 'mode', d.mode, 'metric', d.metric, 'sport', d.sport,
    'hebdo', d.hebdo, 'goal', d.goal, 'start', d.start_day, 'end', d.end_day, 'mine', d.owner is not distinct from p_u,
    'etat', case when me.user_id is null then 'libre' when me.accepted then 'ok' else 'invite' end,
    'code', case when me.accepted and d.league_id is null then d.code end, 'n', coalesce(array_length(ids, 1), 0),
    'par', (select m.display_name from public.defi_members m where m.defi_id = d.id and m.user_id = d.owner),
    'attente', case when me.accepted then (select jsonb_agg(m.display_name) from public.defi_members m where m.defi_id = d.id and not m.accepted) end,
    'membres', res);
end $$;

-- 6. Un groupe : classement de la semaine, semaine passée, objectif d'équipe sur 4 semaines, fil et bravos
create or replace function public.groupe_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); t date := public.as_jour(); m0 date; s0 date; l public.leagues; ids uuid[]; r jsonb;
begin
  if u is null or not exists (select 1 from public.league_members where league_id = p_id and user_id = u) then raise exception 'not_found'; end if;
  select * into l from public.leagues where id = p_id;
  select array_agg(user_id) into ids from public.league_members where league_id = p_id;
  m0 := date_trunc('week', t)::date;
  s0 := date_trunc('week', l.season_start)::date; s0 := s0 + 28 * greatest(0, (m0 - s0) / 28);
  with s as materialized (select * from public.as_seances(ids, m0 - 84, m0 + 6)),
  mb as (select m.user_id, m.display_name, m.joined_at, g.user_id is not null as tout, g.feed, g.plan, g.cible, coalesce(g.mob, false) as mob, ls.data as ls, ls.updated_at as lsat
           from public.league_members m left join public.group_shares g on g.user_id = m.user_id left join public.league_stats ls on ls.user_id = m.user_id
          where m.league_id = p_id),
  wk as (select distinct w::date as w from (select generate_series(m0 - 84, m0, '7 days') w union all select generate_series(s0, s0 + 21, '7 days')) q),
  pw as ( -- prévu et fait, par personne et par semaine
    select mb.user_id, wk.w,
      case when z.tous then public.as_prevu(mb.plan, mb.cible, wk.w) else (o.x->>'p')::numeric::int end as p,
      case when z.tous then (select count(*) from s where s.user_id = mb.user_id and s.day between wk.w and wk.w + 6 and (mb.mob or s.sport <> 'mobility'))::int
           else (o.x->>'d')::numeric::int end as d
      from mb cross join wk
      left join lateral (select x from jsonb_array_elements(public.as_liste(mb.ls->'ws')) x where x->>'m' = wk.w::text
                          and jsonb_typeof(x->'p') = 'number' and jsonb_typeof(x->'d') = 'number' limit 1) o on true
      -- semaines d'avant le partage : ce qu'AS Run avait déjà envoyé, sinon l'objectif sans plan
      cross join lateral (select mb.tout and (o.x is null or public.as_prevu(mb.plan, null, wk.w) is not null) as tous) z),
  q as (select pw.*, case when p > 0 then least(1, d::numeric / p) end as sc from pw),
  st as ( -- semaines d'affilée à 75 % au moins ; la semaine en cours ne casse rien
    select mb.user_id, (select count(*) from q where q.user_id = mb.user_id and q.w <= m0 and q.sc >= .75
        and q.w > coalesce((select max(z.w) from q z where z.user_id = mb.user_id and z.w < m0 and coalesce(z.sc, 0) < .75), '-infinity')) as n from mb),
  li as (select mb.*, q.p, q.d, q.sc, q1.sc as sc1,
           case when mb.tout then (select count(*) from generate_series(1, 200) n where 75 * n * (n + 1) <= (select coalesce(sum(e.xp), 0) from public.as_events e where e.user_id = mb.user_id)) + 1
                else public.as_num(mb.ls, 'lvl', 999) end as lvl,
           case when mb.tout then greatest(st.n, case when mb.lsat > now() - interval '14 days' then public.as_num(mb.ls, 'streak', 999) else 0 end) else public.as_num(mb.ls, 'streak', 999) end as serie,
           left(case when mb.tout then mb.display_name else coalesce(nullif(mb.ls->>'name', ''), mb.display_name) end, 30) as nom
         from mb join q on q.user_id = mb.user_id and q.w = m0 join q q1 on q1.user_id = mb.user_id and q1.w = m0 - 7 join st on st.user_id = mb.user_id),
  f as (
    select * from (select s.user_id, s.user_id || ':' || case when s.app = 'run' then '' else s.app || ':' end || s.id as k, s.day::text as day, s.sport,
             case when s.app = 'run' then s.label end as label, round(s.min) as min, row_number() over (partition by s.user_id order by s.day desc, s.id desc) as i
        from s join mb on mb.user_id = s.user_id and mb.tout and mb.feed where s.day > t - 7 and (mb.mob or s.sport <> 'mobility')) z where i <= 6
    union all
    select mb.user_id, mb.user_id || ':' || (x->>'k'), x->>'date', 'run', left(x->>'n', 60), round(public.as_num(x, 'min', 1440)), 1
      from mb, jsonb_array_elements(public.as_liste(mb.ls->'feed')) x where not mb.tout and x->>'date' > (t - 7)::text and x->>'date' <= t::text),
  se as (select coalesce(ceil(.8 * sum(coalesce(p, 0))), 0) as goal, coalesce(sum(least(coalesce(d, 0), coalesce(p, 0))), 0) as fait from q where w between s0 and s0 + 21)
  select jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'mine', l.owner is not distinct from u, 'semaine', m0,
    'membres', (select jsonb_agg(jsonb_build_object('u', user_id, 'me', user_id = u, 'nom', nom, 'niv', greatest(lvl, 1), 'serie', serie, 'p', coalesce(p, 0), 'd', coalesce(d, 0),
        'sc', round(sc, 3), 'sc1', round(sc1, 3), 'tout', tout) order by sc desc nulls last, serie desc, lower(nom)) from li),
    'saison', (select jsonb_build_object('n', (s0 - date_trunc('week', l.season_start)::date) / 28 + 1, 'sem', (m0 - s0) / 7 + 1, 'fin', s0 + 27, 'goal', goal, 'fait', fait) from se),
    'fil', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'u', user_id, 'day', day, 'sport', sport, 'label', label, 'min', min,
        'bravos', (select count(*) from public.cheers c where c.league_id = p_id and c.run_key = k),
        'moi', exists (select 1 from public.cheers c where c.league_id = p_id and c.run_key = k and c.from_user = u)) order by day desc, k) from (select * from f order by day desc, k limit 15) f), '[]'))
  into r;
  return r;
end $$;

-- 7. Responsable du groupe : retirer quelqu'un. Le code change, pour qu'il ne puisse pas revenir avec l'ancien.
create or replace function public.retirer_membre(p_id uuid, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if auth.uid() is null or p_user = auth.uid() or not exists (select 1 from public.leagues where id = p_id and owner = auth.uid()) then raise exception 'not_allowed'; end if;
  delete from public.league_members where league_id = p_id and user_id = p_user;
  if not found then raise exception 'not_found'; end if;
  delete from public.cheers where league_id = p_id and p_user in (from_user, to_user);
  loop c := public.as_code(); exit when not exists (select 1 from public.leagues where code = c); end loop;
  update public.leagues set code = c where id = p_id;
  return c;
end $$;

-- 8. Défis : créer, voir une invitation, participer, quitter
create or replace function public.creer_defi(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); t date := public.as_jour(); lg uuid := nullif(p->>'league', '')::uuid; adv uuid := nullif(p->>'adversaire', '')::uuid;
  nom text := coalesce(nullif(left(trim(p->>'nom'), 30), ''), 'Membre'); c text; i uuid; s date := (p->>'start')::date; e date := (p->>'end')::date; dl boolean := coalesce((p->>'duel')::boolean, false);
begin
  if u is null then raise exception 'unauthorized'; end if;
  if (select count(*) from public.defi_members m join public.defis d on d.id = m.defi_id where m.user_id = u and m.accepted and d.end_day >= t) >= 10 then raise exception 'too_many'; end if;
  if s < t - 31 or s > t + 62 or e < t then raise exception 'bad_dates'; end if;
  if lg is not null and not exists (select 1 from public.league_members where league_id = lg and user_id = u) then raise exception 'not_found'; end if;
  if lg is not null and dl and (adv is null or adv = u or not exists (select 1 from public.league_members where league_id = lg and user_id = adv)) then raise exception 'not_found'; end if;
  loop c := public.as_code(); exit when not exists (select 1 from public.defis where code = c); end loop;
  insert into public.defis(code, league_id, owner, name, duel, mode, metric, sport, hebdo, goal, start_day, end_day)
    values (c, lg, u, left(trim(p->>'name'), 40), dl, p->>'mode', p->>'metric', p->>'sport', coalesce((p->>'hebdo')::boolean, false), (p->>'goal')::numeric, s, e) returning id into i;
  insert into public.defi_members(defi_id, user_id, display_name) values (i, u, nom);
  if dl and lg is not null then
    insert into public.defi_members(defi_id, user_id, display_name, accepted) select i, adv, display_name, false from public.league_members where league_id = lg and user_id = adv;
  end if;
  return public.as_defi_json(i, u);
end $$;

create or replace function public.defi_apercu(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.as_defi_json(d.id, auth.uid())
    from public.defis d where d.code = upper(trim(p_code)) and d.league_id is null and auth.uid() is not null
$$;

-- p_code pour un défi par lien, p_id pour un défi de groupe ou un duel reçu
create or replace function public.participer_defi(p_id uuid, p_code text, p_nom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); d public.defis; inv boolean;
begin
  if u is null then raise exception 'unauthorized'; end if;
  select * into d from public.defis x where case when p_code is not null then x.code = upper(trim(p_code)) and x.league_id is null else x.id = p_id end for update;
  if d.id is null then raise exception 'not_found'; end if;
  select not accepted into inv from public.defi_members where defi_id = d.id and user_id = u;
  if inv is null then
    if p_code is null and (d.duel or d.league_id is null or not exists (select 1 from public.league_members where league_id = d.league_id and user_id = u)) then raise exception 'not_found'; end if;
    if (select count(*) from public.defi_members where defi_id = d.id) >= (case when d.duel then 2 else 20 end) then raise exception 'full'; end if;
  elsif not inv then return public.as_defi_json(d.id, u);
  end if;
  if d.end_day < public.as_jour() then raise exception 'finished'; end if;
  if (select count(*) from public.defi_members m join public.defis x on x.id = m.defi_id where m.user_id = u and m.accepted and x.end_day >= public.as_jour()) >= 10 then raise exception 'too_many'; end if;
  insert into public.defi_members(defi_id, user_id, display_name) values (d.id, u, coalesce(nullif(left(trim(p_nom), 30), ''), 'Membre'))
    on conflict (defi_id, user_id) do update set accepted = true, display_name = excluded.display_name;
  return public.as_defi_json(d.id, u);
end $$;

-- Quitter un défi ou refuser une invitation ; p_tout : le créateur supprime le défi pour tout le monde
create or replace function public.quitter_defi(p_id uuid, p_tout boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if p_tout then delete from public.defis where id = p_id and owner = auth.uid();
  else delete from public.defi_members where defi_id = p_id and user_id = auth.uid(); end if;
end $$;

-- 9. Droits : seules les fonctions prévues pour les applis sont appelables, et seulement une fois connecté
revoke all on function public.as_membre_parti(), public.as_defi_vide(), public.as_jour(), public.as_num(jsonb, text, numeric), public.as_liste(jsonb), public.as_code(),
  public.as_seances(uuid[], date, date), public.as_prevu(jsonb, smallint, date), public.as_defi_json(uuid, uuid),
  public.groupes_etat(), public.groupe_detail(uuid), public.retirer_membre(uuid, uuid), public.creer_defi(jsonb), public.defi_apercu(text),
  public.participer_defi(uuid, text, text), public.quitter_defi(uuid, boolean) from public, anon, authenticated;
grant execute on function public.groupes_etat(), public.groupe_detail(uuid), public.retirer_membre(uuid, uuid), public.creer_defi(jsonb), public.defi_apercu(text),
  public.participer_defi(uuid, text, text), public.quitter_defi(uuid, boolean) to authenticated;
