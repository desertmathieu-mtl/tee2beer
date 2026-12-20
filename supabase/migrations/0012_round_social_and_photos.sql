-- =============================================================================
-- Tee2Beer — 0012_round_social_and_photos.sql
-- 1. Mur de commentaires sur les parties (`public.round_comments`)
-- 2. Réactions emoji sur les commentaires (`public.round_comment_reactions`)
-- 3. Galerie photos optimisées sur les parties (`public.round_photos`)
-- 4. Bucket Supabase Storage privé `round-photos` plafonné à 350 Ko (WebP / JPEG)
--    avec isolation multi-groupes stricte (RLS sur tables + storage.objects).
-- =============================================================================

-- Utilitaire sûr pour parser un UUID depuis le 1er segment de chemin Storage
create or replace function private.try_uuid(p_text text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text is null then
    return null;
  end if;
  return p_text::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

grant execute on function private.try_uuid(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Table public.round_comments
-- -----------------------------------------------------------------------------
create table if not exists public.round_comments (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 600),
  created_at timestamptz not null default now()
);

create index if not exists idx_round_comments_round_created
  on public.round_comments (round_id, created_at asc);

create index if not exists idx_round_comments_group_id
  on public.round_comments (group_id);

create index if not exists idx_round_comments_player_id
  on public.round_comments (player_id);

create or replace function private.enforce_round_comment_group()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_round_group_id uuid;
begin
  select r.group_id into v_round_group_id
    from public.rounds r
   where r.id = new.round_id;

  if v_round_group_id is null then
    raise exception 'Partie introuvable' using errcode = '23503';
  end if;

  new.group_id := v_round_group_id;
  new.body := trim(new.body);
  return new;
end;
$$;

drop trigger if exists trg_round_comments_group on public.round_comments;
create trigger trg_round_comments_group
  before insert on public.round_comments
  for each row
  execute function private.enforce_round_comment_group();

alter table public.round_comments enable row level security;

drop policy if exists "round_comments_select_member" on public.round_comments;
create policy "round_comments_select_member"
  on public.round_comments for select
  to authenticated
  using (private.is_group_member(group_id));

drop policy if exists "round_comments_insert_member" on public.round_comments;
create policy "round_comments_insert_member"
  on public.round_comments for insert
  to authenticated
  with check (
    private.is_group_member(group_id)
    and player_id = private.current_player_id()
  );

drop policy if exists "round_comments_delete_author_or_owner" on public.round_comments;
create policy "round_comments_delete_author_or_owner"
  on public.round_comments for delete
  to authenticated
  using (
    private.is_group_member(group_id)
    and (
      player_id = private.current_player_id()
      or private.is_group_owner(group_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Table public.round_comment_reactions
-- -----------------------------------------------------------------------------
create table if not exists public.round_comment_reactions (
  comment_id uuid not null references public.round_comments(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '😂', '🍺', '⛳', '👏', '💀')),
  created_at timestamptz not null default now(),
  primary key (comment_id, player_id, emoji)
);

create index if not exists idx_round_comment_reactions_player_id
  on public.round_comment_reactions (player_id);

alter table public.round_comment_reactions enable row level security;

drop policy if exists "round_comment_reactions_select_member" on public.round_comment_reactions;
create policy "round_comment_reactions_select_member"
  on public.round_comment_reactions for select
  to authenticated
  using (
    exists (
      select 1
        from public.round_comments c
       where c.id = comment_id
         and private.is_group_member(c.group_id)
    )
  );

drop policy if exists "round_comment_reactions_insert_member" on public.round_comment_reactions;
create policy "round_comment_reactions_insert_member"
  on public.round_comment_reactions for insert
  to authenticated
  with check (
    player_id = private.current_player_id()
    and exists (
      select 1
        from public.round_comments c
       where c.id = comment_id
         and private.is_group_member(c.group_id)
    )
  );

drop policy if exists "round_comment_reactions_delete_own" on public.round_comment_reactions;
create policy "round_comment_reactions_delete_own"
  on public.round_comment_reactions for delete
  to authenticated
  using (
    player_id = private.current_player_id()
    and exists (
      select 1
        from public.round_comments c
       where c.id = comment_id
         and private.is_group_member(c.group_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 3. Table public.round_photos (métadonnées + plafond 350 Ko & max 12 / partie)
-- -----------------------------------------------------------------------------
create table if not exists public.round_photos (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  storage_path text not null unique,
  caption text check (caption is null or char_length(trim(caption)) <= 140),
  width smallint check (width is null or width between 1 and 2048),
  height smallint check (height is null or height between 1 and 2048),
  size_bytes integer not null check (size_bytes between 1 and 358400),
  mime_type text not null check (mime_type in ('image/webp', 'image/jpeg')),
  created_at timestamptz not null default now()
);

create index if not exists idx_round_photos_round_created
  on public.round_photos (round_id, created_at asc);

create index if not exists idx_round_photos_group_id
  on public.round_photos (group_id);

create index if not exists idx_round_photos_player_id
  on public.round_photos (player_id);

create or replace function private.enforce_round_photo_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_round_group_id uuid;
  v_existing_count integer;
begin
  select r.group_id into v_round_group_id
    from public.rounds r
   where r.id = new.round_id;

  if v_round_group_id is null then
    raise exception 'Partie introuvable' using errcode = '23503';
  end if;

  select count(*) into v_existing_count
    from public.round_photos p
   where p.round_id = new.round_id;

  if v_existing_count >= 12 then
    raise exception 'Maximum 12 photos par partie atteint' using errcode = '22023';
  end if;

  if left(new.storage_path, 37) <> (v_round_group_id::text || '/') then
    raise exception 'Chemin de stockage invalide pour ce groupe' using errcode = '42501';
  end if;

  new.group_id := v_round_group_id;
  if new.caption is not null then
    new.caption := nullif(trim(new.caption), '');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_round_photos_limits on public.round_photos;
create trigger trg_round_photos_limits
  before insert on public.round_photos
  for each row
  execute function private.enforce_round_photo_limits();

alter table public.round_photos enable row level security;

drop policy if exists "round_photos_select_member" on public.round_photos;
create policy "round_photos_select_member"
  on public.round_photos for select
  to authenticated
  using (private.is_group_member(group_id));

drop policy if exists "round_photos_insert_member" on public.round_photos;
create policy "round_photos_insert_member"
  on public.round_photos for insert
  to authenticated
  with check (
    private.is_group_member(group_id)
    and player_id = private.current_player_id()
  );

drop policy if exists "round_photos_delete_author_or_owner" on public.round_photos;
create policy "round_photos_delete_author_or_owner"
  on public.round_photos for delete
  to authenticated
  using (
    private.is_group_member(group_id)
    and (
      player_id = private.current_player_id()
      or private.is_group_owner(group_id)
    )
  );

-- Droits SQL explicites pour authenticated & service_role
grant select, insert, delete on public.round_comments to authenticated;
grant select, insert, delete on public.round_comment_reactions to authenticated;
grant select, insert, delete on public.round_photos to authenticated;

grant all on public.round_comments to service_role;
grant all on public.round_comment_reactions to service_role;
grant all on public.round_photos to service_role;

-- -----------------------------------------------------------------------------
-- 4. Bucket Supabase Storage privé `round-photos` (350 Ko max, WebP / JPEG)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'round-photos',
  'round-photos',
  false,
  358400,
  array['image/webp', 'image/jpeg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 358400,
      allowed_mime_types = array['image/webp', 'image/jpeg'];

drop policy if exists "round_photos_storage_select" on storage.objects;
create policy "round_photos_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'round-photos'
    and private.is_group_member(private.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "round_photos_storage_insert" on storage.objects;
create policy "round_photos_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'round-photos'
    and private.is_group_member(private.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "round_photos_storage_delete" on storage.objects;
create policy "round_photos_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'round-photos'
    and private.is_group_member(private.try_uuid((storage.foldername(name))[1]))
  );
