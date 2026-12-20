-- =============================================================================
-- Tee2Beer — 0010_real_user_signup.sql
-- Vraie création de compte utilisateur :
-- 1. Met à jour private.handle_new_auth_user() pour créer automatiquement un
--    profil public.players lors d'une inscription (ou relier un profil existant
--    si l'adresse courriel était déjà pré-enregistrée).
-- 2. Si l'utilisateur a indiqué un invite_code dans ses métadonnées d'inscription,
--    l'ajoute automatiquement comme membre du groupe correspondant.
-- 3. Ajoute la RPC idempotente public.ensure_my_player_profile() en filet de sécurité.
-- =============================================================================

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
  v_email text;
  v_raw_name text;
  v_display_name text;
  v_invite_code text;
  v_group_id uuid;
begin
  v_email := nullif(lower(trim(coalesce(new.email, ''))), '');
  v_raw_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  v_display_name := coalesce(
    v_raw_name,
    nullif(initcap(split_part(coalesce(v_email, ''), '@', 1)), ''),
    'Golfeur'
  );
  v_display_name := left(v_display_name, 50);

  -- 1. Relier un profil existant (ex. membres pré-créés) si l'email correspond
  if v_email is not null then
    update public.players
       set auth_user_id = new.id,
           email = v_email,
           is_guest = false,
           updated_at = now()
     where lower(email) = v_email
       and auth_user_id is null
     returning id into v_player_id;
  end if;

  -- 2. Sinon créer un nouveau profil joueur
  if v_player_id is null then
    insert into public.players (
      auth_user_id,
      display_name,
      email,
      must_change_password,
      is_guest
    )
    values (
      new.id,
      v_display_name,
      v_email,
      false,
      false
    )
    on conflict (auth_user_id) do update
      set updated_at = now()
    returning id into v_player_id;
  end if;

  -- 3. Rejoindre automatiquement un groupe si un code d'invitation valide a été fourni
  v_invite_code := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  if v_invite_code <> '' and v_player_id is not null then
    select g.id
      into v_group_id
      from public.groups g
     where upper(g.invite_code) = v_invite_code
     limit 1;

    if v_group_id is not null then
      insert into public.group_members (group_id, player_id, role)
      values (v_group_id, v_player_id, 'member')
      on conflict (group_id, player_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_link_player on auth.users;
create trigger on_auth_user_created_link_player
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- Filet de sécurité côté client si un compte authentifié n'avait pas encore de ligne public.players
create or replace function public.ensure_my_player_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_user record;
  v_player public.players%rowtype;
  v_email text;
  v_display_name text;
  v_invite_code text;
  v_group_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;

  select * into v_player from public.players where auth_user_id = v_uid limit 1;

  if not found then
    select id, email, raw_user_meta_data
      into v_user
      from auth.users
     where id = v_uid;

    v_email := nullif(lower(trim(coalesce(v_user.email, ''))), '');
    v_display_name := left(
      coalesce(
        nullif(trim(coalesce(v_user.raw_user_meta_data ->> 'display_name', '')), ''),
        nullif(initcap(split_part(coalesce(v_email, ''), '@', 1)), ''),
        'Golfeur'
      ),
      50
    );

    if v_email is not null then
      update public.players
         set auth_user_id = v_uid,
             email = v_email,
             is_guest = false,
             updated_at = now()
       where lower(email) = v_email
         and auth_user_id is null
       returning * into v_player;
    end if;

    if v_player.id is null then
      insert into public.players (auth_user_id, display_name, email, must_change_password, is_guest)
      values (v_uid, v_display_name, v_email, false, false)
      on conflict (auth_user_id) do update set updated_at = now()
      returning * into v_player;
    end if;

    v_invite_code := upper(trim(coalesce(v_user.raw_user_meta_data ->> 'invite_code', '')));
    if v_invite_code <> '' then
      select g.id
        into v_group_id
        from public.groups g
       where upper(g.invite_code) = v_invite_code
       limit 1;

      if v_group_id is not null then
        insert into public.group_members (group_id, player_id, role)
        values (v_group_id, v_player.id, 'member')
        on conflict (group_id, player_id) do nothing;
      end if;
    end if;
  end if;

  return to_jsonb(v_player);
end;
$$;

revoke all on function public.ensure_my_player_profile() from anon, public;
grant execute on function public.ensure_my_player_profile() to authenticated, service_role;
