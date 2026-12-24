-- AS Coaching : comptage de l'utilisation et tableau de bord du créateur.
-- À coller dans Supabase > SQL Editor > Run, après supabase/avis.sql et supabase/groupes.sql. Peut être relancé sans risque.
-- On compte des actions par jour (appli ouverte, séance lancée…), jamais leur contenu ni leur heure.
-- Le tableau de bord ne sort que des totaux : aucun nom, aucun e-mail.

-- 1. Une ligne par personne, jour, appli et action. Supprimée avec le compte, et au bout de 13 mois.
create table if not exists public.usages (
  user_id uuid not null references auth.users(id) on delete cascade,
  jour    date not null,
  app     text not null,
  action  text not null,
  n       integer not null default 1 check (n between 1 and 999),
  primary key (user_id, jour, app, action)
);
create index if not exists usages_jour on public.usages(jour);
-- Les personnes qui ne veulent pas être comptées
create table if not exists public.usages_refus (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.usages enable row level security;
alter table public.usages_refus enable row level security;
-- chacun relit ses lignes (téléchargement de ses données) ; toute écriture passe par les fonctions plus bas
revoke all on table public.usages, public.usages_refus from public, anon, authenticated;
grant select on table public.usages, public.usages_refus to authenticated;
drop policy if exists "usages : les siens" on public.usages;
create policy "usages : les siens" on public.usages for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "usages : son refus" on public.usages_refus;
create policy "usages : son refus" on public.usages_refus for select to authenticated using (user_id = (select auth.uid()));

-- 2. Compter une action. Réponse : faux si la personne a refusé, l'appli arrête alors d'envoyer.
create or replace function public.usage_ajout(p_app text, p_action text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.usages_refus where user_id = u) then return false; end if;
  if p_app = any (array['portail','run','lift','bike','fit','swim','multi','hybrid','mobility','cross','fuel','mind'])
     and p_action = any (array['ouvre','plan','debut','fin','note','import','bilan','analyse','essai','groupe','defi','invite']) then
    insert into public.usages as x (user_id, jour, app, action) values (u, public.as_jour(), p_app, p_action)
      on conflict (user_id, jour, app, action) do update set n = least(x.n + 1, 999);
  end if;
  delete from public.usages where jour < public.as_jour() - 395;
  return true;
end $$;

-- 3. Accepter ou refuser d'être compté. Refuser efface aussi ce qui a déjà été compté.
create or replace function public.usage_choix(p_compter boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'unauthorized'; end if;
  if p_compter is null then raise exception 'choix'; end if;
  if p_compter then delete from public.usages_refus where user_id = u;
  else
    insert into public.usages_refus(user_id) values (u) on conflict do nothing;
    delete from public.usages where user_id = u;
  end if;
end $$;

-- 4. Le tableau de bord. Pour toute personne absente de la table admins : null.
--    p_moi faux : l'activité des administrateurs n'est pas comptée.
--    Qui a refusé n'apparaît que dans le nombre d'inscrits et de nouveaux.
create or replace function public.tableau_bord(p_jours integer default 30, p_moi boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d0 date := public.as_jour(); nb integer := least(greatest(coalesce(p_jours, 30), 1), 365); d1 date := d0 - nb + 1; r jsonb;
begin
  if not exists (select 1 from public.admins where user_id = auth.uid()) then return null; end if;
  with g as materialized (
    select u.id, (u.created_at at time zone 'Europe/Paris')::date as cree, u.email_confirmed_at is not null as conf,
           exists (select 1 from public.usages_refus x where x.user_id = u.id) as refus
      from auth.users u
     where coalesce(p_moi, false) or not exists (select 1 from public.admins a where a.user_id = u.id)),
  o as materialized (select x.* from public.usages x join g on g.id = x.user_id where not g.refus),
  -- séances enregistrées depuis l'inscription, tirées de l'XP commune : date et appli seulement
  s as materialized (
    select e.user_id, e.day, case when e.id like 'fit-%' then 'fit' when e.app = 'ride' then 'bike' else e.app end as app
      from public.as_events e join g on g.id = e.user_id
     where not g.refus and e.id not like 'perf-%' and e.day between g.cree and d0),
  p as (select user_id, min(jour) as d from o group by user_id),
  n as (select g.*, exists (select 1 from o where o.user_id = g.id and o.app <> 'portail') as ouvre,
               exists (select 1 from o where o.user_id = g.id and o.action = 'plan') as plan,
               (select count(*) from s where s.user_id = g.id) as ses
          from g where g.cree >= d1 and not g.refus)
  select jsonb_build_object(
    'jours', nb, 'aujourdhui', d0,
    'depuis', (select min(jour) from public.usages),
    'inscrits', (select count(*) from g),
    'nouveaux', (select count(*) from g where cree >= d1),
    'refus', (select count(*) from g where refus),
    'actifs', jsonb_build_object(
      'jour', (select count(distinct user_id) from o where jour = d0),
      'semaine', (select count(distinct user_id) from o where jour > d0 - 7),
      'mois', (select count(distinct user_id) from o where jour > d0 - 30)),
    'serie', (select jsonb_agg(jsonb_build_object('j', j::date, 'n', (select count(distinct user_id) from o where o.jour = j::date)) order by j)
                from generate_series(d1::timestamp, d0::timestamp, interval '1 day') j),
    'seances', (select count(*) from s where day >= d1),
    'applis', (select coalesce(jsonb_agg(to_jsonb(t) order by t.gens desc, t.seances desc, t.app), '[]'::jsonb) from (
        select a.app, (select count(distinct user_id) from o where o.app = a.app and o.jour >= d1) as gens,
               (select coalesce(sum(o.n), 0) from o where o.app = a.app and o.action = 'ouvre' and o.jour >= d1) as ouvertures,
               (select count(*) from s where s.app = a.app and s.day >= d1) as seances
          from (select app from o where jour >= d1 union select app from s where day >= d1) a) t),
    'fonctions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.gens desc, t.n desc), '[]'::jsonb) from (
        select action, count(distinct user_id) as gens, sum(o.n) as n from o where jour >= d1 and action <> 'ouvre' group by action) t),
    'detail', (select coalesce(jsonb_agg(to_jsonb(t) order by t.gens desc, t.n desc, t.app), '[]'::jsonb) from (
        select action, app, count(distinct user_id) as gens, sum(o.n) as n from o where jour >= d1 and action <> 'ouvre' group by action, app) t),
    -- revenus au moins une fois k jours ou plus après leur premier jour compté, parmi ceux qui sont là depuis assez longtemps
    'fidelite', (select jsonb_agg(jsonb_build_object('k', k,
        'base', (select count(*) from p where p.d <= d0 - k),
        'n', (select count(*) from p where p.d <= d0 - k and exists (select 1 from o where o.user_id = p.user_id and o.jour >= p.d + k))) order by k)
        from unnest(array[1, 7, 30]) k),
    'etapes', (select jsonb_build_array(count(*), count(*) filter (where conf), count(*) filter (where ouvre or ses > 0),
        count(*) filter (where plan), count(*) filter (where ses >= 1), count(*) filter (where ses >= 3)) from n)
  ) into r;
  return r;
end $$;

-- 5. Droits : fonctions appelables seulement une fois connecté
revoke all on function public.usage_ajout(text, text), public.usage_choix(boolean), public.tableau_bord(integer, boolean) from public, anon, authenticated;
grant execute on function public.usage_ajout(text, text), public.usage_choix(boolean), public.tableau_bord(integer, boolean) to authenticated;
