-- =============================================================================
-- Tee2Beer — 0014_group_membership_management.sql
-- 1. RPC public.remove_group_member(group_id, player_id) : un capitaine peut
--    retirer un membre (hors lui-même) tout en préservant l'historique des parties.
-- 2. RPC public.leave_group(group_id) : tout membre peut quitter un groupe ;
--    si le seul capitaine quitte alors qu'un autre membre actif reste, le rôle
--    de capitaine est transmis automatiquement au membre le plus ancien.
-- 3. Mise à jour douce de handle_new_auth_user / ensure_my_player_profile pour
--    ne pas imposer must_change_password = true lorsqu'un membre crée lui-même
--    son compte avec son propre mot de passe.
-- =============================================================================

create or replace function public.remove_group_member(
  p_group_id uuid,
  p_player_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_player_id();
  v_deleted integer := 0;
begin
  if v_me is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;

  if not private.is_group_owner(p_group_id) then
    raise exception 'Seul un capitaine du groupe peut retirer un membre.' using errcode = '42501';
  end if;

  if p_player_id = v_me then
    raise exception 'Utilise l''option Quitter le groupe pour partir toi-même.' using errcode = '22023';
  end if;

  delete from public.group_members
   where group_id = p_group_id
     and player_id = p_player_id;

  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'Ce joueur ne fait pas partie du groupe.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'group_id', p_group_id,
    'removed_player_id', p_player_id
  );
end;
$$;

create or replace function public.leave_group(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_player_id();
  v_my_role text;
  v_other_owners integer := 0;
  v_next_owner_id uuid;
begin
  if v_me is null then
    raise exception 'Authentification requise' using errcode = '42501';
  end if;

  select gm.role
    into v_my_role
    from public.group_members gm
   where gm.group_id = p_group_id
     and gm.player_id = v_me;

  if v_my_role is null then
    raise exception 'Tu ne fais pas partie de ce groupe.' using errcode = '22023';
  end if;

  -- Si le seul capitaine quitte, transmettre le capitanat au membre actif le plus ancien
  if v_my_role = 'owner' then
    select count(*)
      into v_other_owners
      from public.group_members gm
     where gm.group_id = p_group_id
       and gm.player_id <> v_me
       and gm.role = 'owner';

    if v_other_owners = 0 then
      select gm.player_id
        into v_next_owner_id
        from public.group_members gm
        join public.players p on p.id = gm.player_id
       where gm.group_id = p_group_id
         and gm.player_id <> v_me
         and p.is_guest = false
       order by gm.joined_at asc
       limit 1;

      if v_next_owner_id is not null then
        update public.group_members
           set role = 'owner'
         where group_id = p_group_id
           and player_id = v_next_owner_id;
      end if;
    end if;
  end if;

  delete from public.group_members
   where group_id = p_group_id
     and player_id = v_me;

  return jsonb_build_object(
    'left_group_id', p_group_id,
    'promoted_owner_id', v_next_owner_id
  );
end;
$$;

revoke all on function public.remove_group_member(uuid, uuid) from anon, public;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated, service_role;

revoke all on function public.leave_group(uuid) from anon, public;
grant execute on function public.leave_group(uuid) to authenticated, service_role;

-- Lorsqu'un membre pré-enregistré crée lui-même son compte avec son propre mot de passe,
-- relier automatiquement son profil et passer must_change_password = false.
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

  if v_email is not null then
    update public.players
       set auth_user_id = new.id,
           email = v_email,
           is_guest = false,
           must_change_password = false,
           updated_at = now()
     where lower(email) = v_email
       and auth_user_id is null
     returning id into v_player_id;
  end if;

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
             must_change_password = false,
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
