-- =============================================================================
-- Tee2Beer — 0003_auth_auto_link.sql
-- Relie automatiquement un compte auth.users créé à son profil public.players
-- dès que l'adresse courriel correspond (insensible à la casse).
-- =============================================================================

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null then
    update public.players
    set
      auth_user_id = new.id,
      email = lower(new.email),
      is_guest = false,
      updated_at = now()
    where lower(email) = lower(new.email)
      and auth_user_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_link_player on auth.users;
create trigger on_auth_user_created_link_player
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();
