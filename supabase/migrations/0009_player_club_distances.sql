-- =============================================================================
-- Tee2Beer — 0009_player_club_distances.sql
-- Ajoute le stockage des distances moyennes par club sur public.players
-- (Driver, Bois 3, Hybride, Fer 6, Fer 7, Fer 8, Fer 9, PW, SW — en verges)
-- et la RPC sécurisée public.update_my_club_distances(jsonb).
-- =============================================================================

-- 1. Colonne JSONB typée sur public.players (default objet vide)
alter table public.players
  add column if not exists club_distances jsonb not null default '{}'::jsonb;

alter table public.players
  drop constraint if exists players_club_distances_object_check;

alter table public.players
  add constraint players_club_distances_object_check
  check (jsonb_typeof(club_distances) = 'object');

-- 2. RPC sécurisée : seul le joueur connecté peut modifier ses propres distances
create or replace function public.update_my_club_distances(p_distances jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
  v_key text;
  v_raw text;
  v_val integer;
  v_cleaned jsonb := '{}'::jsonb;
  v_allowed constant text[] := array[
    'driver',
    'wood_3',
    'hybrid',
    'iron_6',
    'iron_7',
    'iron_8',
    'iron_9',
    'pw',
    'sw'
  ];
begin
  v_player_id := private.current_player_id();
  if v_player_id is null then
    raise exception 'Profil joueur introuvable pour ce compte' using errcode = '42501';
  end if;

  if p_distances is null or jsonb_typeof(p_distances) <> 'object' then
    raise exception 'Format de distances invalide (objet JSON attendu)' using errcode = '22023';
  end if;

  foreach v_key in array v_allowed loop
    if p_distances ? v_key and jsonb_typeof(p_distances -> v_key) in ('number', 'string') then
      v_raw := trim(p_distances ->> v_key);
      if v_raw ~ '^[0-9]+(\.[0-9]+)?$' then
        v_val := round(v_raw::numeric)::integer;
        if v_val < 10 or v_val > 400 then
          raise exception 'Distance hors plage (10-400 verges) pour le club %', v_key
            using errcode = '22023';
        end if;
        v_cleaned := v_cleaned || jsonb_build_object(v_key, v_val);
      end if;
    end if;
  end loop;

  update public.players
     set club_distances = v_cleaned,
         updated_at = now()
   where id = v_player_id;

  return v_cleaned;
end;
$$;

revoke all on function public.update_my_club_distances(jsonb) from public;
grant execute on function public.update_my_club_distances(jsonb) to authenticated, service_role;
