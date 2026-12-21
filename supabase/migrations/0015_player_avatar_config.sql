-- 0015_player_avatar_config.sql
-- Persiste l'avatar personnalisé de chaque joueur sur public.players afin qu'il soit
-- visible par tous les membres de ses groupes (Parties, Palmarès, Profil, Carte WhatsApp).

alter table public.players
  add column if not exists avatar_config jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'players_avatar_config_is_object'
      and conrelid = 'public.players'::regclass
  ) then
    alter table public.players
      add constraint players_avatar_config_is_object
      check (avatar_config is null or jsonb_typeof(avatar_config) = 'object');
  end if;
end $$;

-- Reprise automatique des avatars déjà enregistrés dans auth.users.raw_user_meta_data
update public.players p
set avatar_config = u.raw_user_meta_data -> 'tee2beer_avatar'
from auth.users u
where p.auth_user_id = u.id
  and p.avatar_config is null
  and u.raw_user_meta_data ? 'tee2beer_avatar'
  and jsonb_typeof(u.raw_user_meta_data -> 'tee2beer_avatar') = 'object';
