-- AS Coaching : comptes et protection des données.
-- À coller dans Supabase > SQL Editor > Run. Peut être relancé sans risque.

-- 1. Suppression du compte par la personne elle-même.
--    Toutes les tables de l'écosystème pointent vers auth.users avec "on delete cascade" :
--    supprimer le compte efface donc aussi toutes ses données, dans toutes les applis.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'unauthorized'; end if;
  -- ligues dont la personne est le seul membre : plus personne ne pourrait les ouvrir
  delete from public.leagues l
   where exists (select 1 from public.league_members m where m.league_id = l.id and m.user_id = u)
     and not exists (select 1 from public.league_members m where m.league_id = l.id and m.user_id <> u);
  delete from auth.users where id = u;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 2. Ligues : un membre peut changer son nom affiché, rien d'autre.
--    Avant, il pouvait aussi changer league_id et entrer dans une ligue sans son code.
revoke update on table public.league_members from authenticated;
grant update (display_name) on table public.league_members to authenticated;

-- 3. Droits inutiles aux applis. "truncate" vide une table sans tenir compte des règles d'accès.
revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;
