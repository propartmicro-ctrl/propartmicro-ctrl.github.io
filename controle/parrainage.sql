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
