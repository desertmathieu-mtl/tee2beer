-- =============================================================================
-- Tee2Beer — 0013_course_wishlist.sql
-- Liste "À faire" (propositions de parcours par groupe) + votes d'intérêt ("Chaud !")
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table public.group_course_wishlist
-- -----------------------------------------------------------------------------
create table if not exists public.group_course_wishlist (
  group_id uuid not null references public.groups (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  proposed_by uuid not null references public.players (id) on delete cascade,
  note text check (note is null or char_length(trim(note)) <= 280),
  estimated_price numeric(7, 2) check (estimated_price is null or estimated_price >= 0),
  created_at timestamptz not null default now(),
  primary key (group_id, course_id)
);

create index if not exists idx_group_course_wishlist_course_id
  on public.group_course_wishlist (course_id);

create index if not exists idx_group_course_wishlist_proposed_by
  on public.group_course_wishlist (proposed_by);

create or replace function private.normalize_course_wishlist_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.note is not null then
    new.note := nullif(trim(new.note), '');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_group_course_wishlist_normalize on public.group_course_wishlist;
create trigger trg_group_course_wishlist_normalize
  before insert or update on public.group_course_wishlist
  for each row
  execute function private.normalize_course_wishlist_row();

alter table public.group_course_wishlist enable row level security;

drop policy if exists "group_course_wishlist_select_member" on public.group_course_wishlist;
create policy "group_course_wishlist_select_member"
  on public.group_course_wishlist for select
  to authenticated
  using (private.is_group_member(group_id));

drop policy if exists "group_course_wishlist_insert_member" on public.group_course_wishlist;
create policy "group_course_wishlist_insert_member"
  on public.group_course_wishlist for insert
  to authenticated
  with check (
    private.is_group_member(group_id)
    and proposed_by = private.current_player_id()
  );

drop policy if exists "group_course_wishlist_update_proposer_or_owner" on public.group_course_wishlist;
create policy "group_course_wishlist_update_proposer_or_owner"
  on public.group_course_wishlist for update
  to authenticated
  using (
    private.is_group_member(group_id)
    and (
      proposed_by = private.current_player_id()
      or private.is_group_owner(group_id)
    )
  )
  with check (
    private.is_group_member(group_id)
    and (
      proposed_by = private.current_player_id()
      or private.is_group_owner(group_id)
    )
  );

drop policy if exists "group_course_wishlist_delete_proposer_or_owner" on public.group_course_wishlist;
create policy "group_course_wishlist_delete_proposer_or_owner"
  on public.group_course_wishlist for delete
  to authenticated
  using (
    private.is_group_member(group_id)
    and (
      proposed_by = private.current_player_id()
      or private.is_group_owner(group_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Table public.group_course_wishlist_votes ("Chaud !")
-- -----------------------------------------------------------------------------
create table if not exists public.group_course_wishlist_votes (
  group_id uuid not null,
  course_id uuid not null,
  player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, course_id, player_id),
  foreign key (group_id, course_id)
    references public.group_course_wishlist (group_id, course_id)
    on delete cascade
);

create index if not exists idx_group_course_wishlist_votes_player_id
  on public.group_course_wishlist_votes (player_id);

alter table public.group_course_wishlist_votes enable row level security;

drop policy if exists "group_course_wishlist_votes_select_member" on public.group_course_wishlist_votes;
create policy "group_course_wishlist_votes_select_member"
  on public.group_course_wishlist_votes for select
  to authenticated
  using (private.is_group_member(group_id));

drop policy if exists "group_course_wishlist_votes_insert_own" on public.group_course_wishlist_votes;
create policy "group_course_wishlist_votes_insert_own"
  on public.group_course_wishlist_votes for insert
  to authenticated
  with check (
    private.is_group_member(group_id)
    and player_id = private.current_player_id()
  );

drop policy if exists "group_course_wishlist_votes_delete_own" on public.group_course_wishlist_votes;
create policy "group_course_wishlist_votes_delete_own"
  on public.group_course_wishlist_votes for delete
  to authenticated
  using (
    private.is_group_member(group_id)
    and player_id = private.current_player_id()
  );

-- Droits SQL explicites pour authenticated & service_role
grant select, insert, update, delete on public.group_course_wishlist to authenticated;
grant select, insert, delete on public.group_course_wishlist_votes to authenticated;

grant all on public.group_course_wishlist to service_role;
grant all on public.group_course_wishlist_votes to service_role;
