-- =============================================================================
-- Tee2Beer — 0011_security_hardening.sql
-- 1. Révoque explicitement EXECUTE sur update_my_club_distances pour anon/public.
-- 2. Ajoute une contrainte HTTP/HTTPS sur courses.website_url (anti-XSS).
-- 3. Empêche un utilisateur authenticated de modifier directement les colonnes
--    sensibles de public.players (must_change_password, email, is_guest, auth_user_id)
--    hors des RPC SECURITY DEFINER dédiées.
-- =============================================================================

-- 1. Révocation explicite anon sur update_my_club_distances
revoke all on function public.update_my_club_distances(jsonb) from anon, public;
grant execute on function public.update_my_club_distances(jsonb) to authenticated, service_role;

-- 2. Validation HTTP/HTTPS sur courses.website_url
update public.courses
   set website_url = null
 where website_url is not null
   and website_url !~* '^https?://';

alter table public.courses
  drop constraint if exists courses_website_url_http_check;

alter table public.courses
  add constraint courses_website_url_http_check
  check (website_url is null or website_url ~* '^https?://');

-- 3. Protection des colonnes sensibles de public.players contre un UPDATE direct
create or replace function private.guard_player_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Les RPC SECURITY DEFINER (complete_first_password_change, ensure_my_player_profile, etc.)
  -- et service_role ne s'exécutent pas avec current_user = 'authenticated'.
  if current_user = 'authenticated' then
    if new.auth_user_id is distinct from old.auth_user_id then
      raise exception 'Modification non autorisée sur auth_user_id' using errcode = '42501';
    end if;
    if new.must_change_password is distinct from old.must_change_password then
      raise exception 'Utilise le changement de mot de passe pour valider la première connexion' using errcode = '42501';
    end if;
    if new.is_guest is distinct from old.is_guest then
      raise exception 'Modification non autorisée sur le statut invité' using errcode = '42501';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Modification non autorisée sur l’adresse courriel' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_player_self_update on public.players;
create trigger trg_guard_player_self_update
  before update on public.players
  for each row
  execute function private.guard_player_self_update();
