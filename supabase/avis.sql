-- AS Coaching : avis des testeurs, envoyés depuis chaque appli par le bouton « Avis ».
-- À coller dans Supabase > SQL Editor > Run. Peut être relancé sans risque.

-- 1. Un avis par ligne. Il est supprimé avec le compte, comme toutes les autres données.
create table if not exists public.avis (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  app        text not null check (char_length(app) between 1 and 20),
  version    text check (char_length(version) <= 40),
  appareil   text check (char_length(appareil) <= 200),
  ecran      text check (char_length(ecran) <= 40),
  genre      text not null default 'autre' check (genre in ('bug','idee','autre')),
  texte      text not null check (char_length(texte) between 1 and 4000)
);
create index if not exists avis_user_id on public.avis(user_id);
alter table public.avis enable row level security;
-- la personne envoie et relit ses propres avis ; l'auteur et la date ne peuvent pas être falsifiés
revoke all on table public.avis from public, anon, authenticated;
grant select on table public.avis to authenticated;
grant insert (app, version, appareil, ecran, genre, texte) on table public.avis to authenticated;
drop policy if exists "avis : envoyer le sien" on public.avis;
create policy "avis : envoyer le sien" on public.avis for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "avis : relire les siens" on public.avis;
create policy "avis : relire les siens" on public.avis for select to authenticated using (user_id = (select auth.uid()));

-- 2. Qui peut lire tous les avis. Table fermée : elle ne se remplit que d'ici, à la main :
--    insert into public.admins select id from auth.users where email = '…' on conflict do nothing;
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admins enable row level security;
revoke all on table public.admins from public, anon, authenticated;

-- 3. Lecture des avis par le créateur, dans le portail. Pour toute autre personne : null.
create or replace function public.avis_recus()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.admins where user_id = auth.uid()) then
    coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from (
      select a.id, a.created_at, a.app, a.version, a.appareil, a.ecran, a.genre, a.texte, p.name as nom, u.email
        from public.avis a join auth.users u on u.id = a.user_id left join public.profiles p on p.id = a.user_id
       order by a.id desc limit 300) t), '[]'::jsonb)
  end
$$;
revoke all on function public.avis_recus() from public, anon;
grant execute on function public.avis_recus() to authenticated;
