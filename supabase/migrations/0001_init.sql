-- =============================================================================
-- Tee2Beer — 0001_init.sql
-- Schéma complet (11 tables incluant round_badges), index, GRANT et RLS multi-groupes
-- =============================================================================

create extension if not exists pgcrypto;

-- Schéma privé (non exposé au Data API PostgREST) pour les helpers RLS
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. TABLES PRINCIPALES (11 tables)
-- -----------------------------------------------------------------------------

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) > 0),
  email text unique,
  must_change_password boolean not null default false,
  is_guest boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8)),
  created_by uuid references public.players (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, player_id)
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) > 0),
  hole_count smallint not null default 18 check (hole_count in (9, 18)),
  par_total smallint not null default 72 check (par_total between 27 and 80),
  course_rating numeric(4, 1) check (course_rating is null or course_rating between 25.0 and 85.0),
  slope_rating smallint check (slope_rating is null or slope_rating between 55 and 155),
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  city text,
  created_at timestamptz not null default now()
);

create table if not exists public.holes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  hole_number smallint not null check (hole_number between 1 and 18),
  par smallint not null check (par between 3 and 6),
  stroke_index smallint check (stroke_index is null or stroke_index between 1 and 18),
  distance_yards smallint check (distance_yards is null or distance_yards between 50 and 750),
  unique (course_id, hole_number)
);

create table if not exists public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  price_per_person numeric(7, 2) check (price_per_person is null or price_per_person >= 0),
  accessibility numeric(2, 1) check (accessibility is null or accessibility between 0 and 5),
  course_quality numeric(2, 1) check (course_quality is null or course_quality between 0 and 5),
  greens_quality numeric(2, 1) check (greens_quality is null or greens_quality between 0 and 5),
  difficulty numeric(2, 1) check (difficulty is null or difficulty between 0 and 5),
  practice_rating numeric(2, 1) check (practice_rating is null or practice_rating between 0 and 5),
  location_rating numeric(2, 1) check (location_rating is null or location_rating between 0 and 5),
  value_rating numeric(2, 1) check (value_rating is null or value_rating between 0 and 5),
  beer_rating numeric(2, 1) check (beer_rating is null or beer_rating between 0 and 5),
  play_again text not null default 'yes' check (play_again in ('yes', 'maybe', 'no')),
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, course_id, player_id)
);

create table if not exists public.rounds (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  played_on date not null,
  holes_played smallint not null default 18 check (holes_played between 1 and 18),
  stroke_winner_id uuid references public.players (id) on delete set null,
  hole_play_winner_id uuid references public.players (id) on delete set null,
  remontada_player_id uuid references public.players (id) on delete set null,
  house_of_cards_player_id uuid references public.players (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, course_id, played_on)
);

create table if not exists public.round_scores (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  hole_number smallint not null check (hole_number between 1 and 18),
  par smallint not null check (par between 3 and 6),
  strokes smallint not null check (strokes between 1 and 20),
  unique (round_id, player_id, hole_number)
);

create table if not exists public.round_players (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  holes_completed smallint not null check (holes_completed between 1 and 18),
  total_strokes smallint not null check (total_strokes > 0),
  par_total smallint not null check (par_total > 0),
  equiv_18 numeric(5, 1) not null,
  score_differential numeric(5, 1) not null,
  is_whs_exact boolean not null default false,
  unique (round_id, player_id)
);

create table if not exists public.round_badges (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  badge_code text not null check (
    badge_code in (
      'remontada',
      'house_of_cards',
      'sniper',
      'lumberjack',
      'metronome',
      'rollercoaster',
      'stroke_winner',
      'red_lantern',
      'match_play_king',
      'duel_victim',
      'clubhouse_pillar',
      'course_ghost'
    )
  ),
  polarity text not null check (polarity in ('bonus', 'malus')),
  meta_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (round_id, player_id, badge_code)
);

create table if not exists public.player_stats (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  season_year integer not null default 0, -- 0 = cumul toutes saisons
  rounds_played integer not null default 0,
  avg_equiv_18 numeric(5, 1),
  best_equiv_18 numeric(5, 1),
  stroke_wins integer not null default 0,
  hole_play_wins integer not null default 0,
  remontada_count integer not null default 0,
  house_of_cards_count integer not null default 0,
  handicap_index numeric(4, 1),
  handicap_is_estimated boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (group_id, player_id, season_year)
);

-- -----------------------------------------------------------------------------
-- 2. INDEXES DE PERFORMANCE
-- -----------------------------------------------------------------------------

create index if not exists idx_players_auth_user_id on public.players (auth_user_id);
create index if not exists idx_group_members_player_id on public.group_members (player_id);
create index if not exists idx_holes_course_id on public.holes (course_id);
create index if not exists idx_course_reviews_group_course on public.course_reviews (group_id, course_id);
create index if not exists idx_course_reviews_player on public.course_reviews (player_id);
create index if not exists idx_rounds_group_played_on on public.rounds (group_id, played_on desc);
create index if not exists idx_rounds_course_id on public.rounds (course_id);
create index if not exists idx_round_scores_round_player on public.round_scores (round_id, player_id);
create index if not exists idx_round_scores_player on public.round_scores (player_id);
create index if not exists idx_round_players_round on public.round_players (round_id);
create index if not exists idx_round_players_player on public.round_players (player_id);
create index if not exists idx_round_badges_round on public.round_badges (round_id);
create index if not exists idx_round_badges_player_code on public.round_badges (player_id, badge_code);
create index if not exists idx_player_stats_group_season on public.player_stats (group_id, season_year);

-- -----------------------------------------------------------------------------
-- 3. DROITS POSTGRESQL EXPLICITES (service_role & authenticated, filtré par RLS)
-- -----------------------------------------------------------------------------

grant usage on schema public to authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select, update on public.players to authenticated;
grant select, update on public.groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, insert, update on public.courses to authenticated;
grant select, insert, update on public.holes to authenticated;
grant select, insert, update, delete on public.course_reviews to authenticated;
grant select, insert, update, delete on public.rounds to authenticated;
grant select, insert, update, delete on public.round_scores to authenticated;
grant select on public.round_players to authenticated;
grant select on public.round_badges to authenticated;
grant select on public.player_stats to authenticated;

-- -----------------------------------------------------------------------------
-- 4. HELPERS RLS DANS LE SCHÉMA PRIVÉ (anti-récursion, SECURITY DEFINER isolé)
-- -----------------------------------------------------------------------------

create or replace function private.current_player_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.players p
  where p.auth_user_id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    join public.players p on p.id = gm.player_id
    where gm.group_id = p_group_id
      and p.auth_user_id = (select auth.uid())
  );
$$;

create or replace function private.is_group_owner(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    join public.players p on p.id = gm.player_id
    where gm.group_id = p_group_id
      and gm.role = 'owner'
      and p.auth_user_id = (select auth.uid())
  );
$$;

create or replace function private.shares_group_with_player(p_target_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm_me
    join public.players p_me on p_me.id = gm_me.player_id
    join public.group_members gm_other on gm_other.group_id = gm_me.group_id
    where p_me.auth_user_id = (select auth.uid())
      and gm_other.player_id = p_target_player_id
  );
$$;

grant execute on function private.current_player_id() to authenticated, service_role;
grant execute on function private.is_group_member(uuid) to authenticated, service_role;
grant execute on function private.is_group_owner(uuid) to authenticated, service_role;
grant execute on function private.shares_group_with_player(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (isolation stricte par groupe)
-- -----------------------------------------------------------------------------

alter table public.players enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.courses enable row level security;
alter table public.holes enable row level security;
alter table public.course_reviews enable row level security;
alter table public.rounds enable row level security;
alter table public.round_scores enable row level security;
alter table public.round_players enable row level security;
alter table public.round_badges enable row level security;
alter table public.player_stats enable row level security;

-- players
create policy "players_select_group_or_self"
  on public.players for select
  to authenticated
  using (
    auth_user_id = (select auth.uid())
    or private.shares_group_with_player(id)
  );

create policy "players_update_self"
  on public.players for update
  to authenticated
  using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

-- groups
create policy "groups_select_member"
  on public.groups for select
  to authenticated
  using (private.is_group_member(id));

create policy "groups_update_owner"
  on public.groups for update
  to authenticated
  using (private.is_group_owner(id))
  with check (private.is_group_owner(id));

-- group_members
create policy "group_members_select_member"
  on public.group_members for select
  to authenticated
  using (private.is_group_member(group_id));

create policy "group_members_insert_owner"
  on public.group_members for insert
  to authenticated
  with check (private.is_group_owner(group_id));

create policy "group_members_delete_owner"
  on public.group_members for delete
  to authenticated
  using (private.is_group_owner(group_id));

-- courses & holes
create policy "courses_select_authenticated"
  on public.courses for select
  to authenticated
  using (true);

create policy "courses_insert_authenticated"
  on public.courses for insert
  to authenticated
  with check (private.current_player_id() is not null);

create policy "courses_update_authenticated"
  on public.courses for update
  to authenticated
  using (private.current_player_id() is not null)
  with check (private.current_player_id() is not null);

create policy "holes_select_authenticated"
  on public.holes for select
  to authenticated
  using (true);

create policy "holes_insert_authenticated"
  on public.holes for insert
  to authenticated
  with check (private.current_player_id() is not null);

create policy "holes_update_authenticated"
  on public.holes for update
  to authenticated
  using (private.current_player_id() is not null)
  with check (private.current_player_id() is not null);

-- course_reviews
create policy "course_reviews_select_member"
  on public.course_reviews for select
  to authenticated
  using (private.is_group_member(group_id));

create policy "course_reviews_insert_own"
  on public.course_reviews for insert
  to authenticated
  with check (
    private.is_group_member(group_id)
    and (player_id = private.current_player_id() or private.is_group_owner(group_id))
  );

create policy "course_reviews_update_own"
  on public.course_reviews for update
  to authenticated
  using (
    private.is_group_member(group_id)
    and (player_id = private.current_player_id() or private.is_group_owner(group_id))
  )
  with check (
    private.is_group_member(group_id)
    and (player_id = private.current_player_id() or private.is_group_owner(group_id))
  );

create policy "course_reviews_delete_own"
  on public.course_reviews for delete
  to authenticated
  using (
    private.is_group_member(group_id)
    and (player_id = private.current_player_id() or private.is_group_owner(group_id))
  );

-- rounds
create policy "rounds_select_member"
  on public.rounds for select
  to authenticated
  using (private.is_group_member(group_id));

create policy "rounds_insert_member"
  on public.rounds for insert
  to authenticated
  with check (private.is_group_member(group_id));

create policy "rounds_update_member"
  on public.rounds for update
  to authenticated
  using (private.is_group_member(group_id))
  with check (private.is_group_member(group_id));

create policy "rounds_delete_member"
  on public.rounds for delete
  to authenticated
  using (private.is_group_member(group_id));

-- round_scores
create policy "round_scores_select_member"
  on public.round_scores for select
  to authenticated
  using (
    exists (
      select 1 from public.rounds r
      where r.id = round_scores.round_id
        and private.is_group_member(r.group_id)
    )
  );

create policy "round_scores_insert_member"
  on public.round_scores for insert
  to authenticated
  with check (
    exists (
      select 1 from public.rounds r
      where r.id = round_scores.round_id
        and private.is_group_member(r.group_id)
    )
  );

create policy "round_scores_update_member"
  on public.round_scores for update
  to authenticated
  using (
    exists (
      select 1 from public.rounds r
      where r.id = round_scores.round_id
        and private.is_group_member(r.group_id)
    )
  )
  with check (
    exists (
      select 1 from public.rounds r
      where r.id = round_scores.round_id
        and private.is_group_member(r.group_id)
    )
  );

create policy "round_scores_delete_member"
  on public.round_scores for delete
  to authenticated
  using (
    exists (
      select 1 from public.rounds r
      where r.id = round_scores.round_id
        and private.is_group_member(r.group_id)
    )
  );

-- round_players, round_badges & player_stats : lecture seule côté client (calculs serveur RPC)
create policy "round_players_select_member"
  on public.round_players for select
  to authenticated
  using (
    exists (
      select 1 from public.rounds r
      where r.id = round_players.round_id
        and private.is_group_member(r.group_id)
    )
  );

create policy "round_badges_select_member"
  on public.round_badges for select
  to authenticated
  using (
    exists (
      select 1 from public.rounds r
      where r.id = round_badges.round_id
        and private.is_group_member(r.group_id)
    )
  );

create policy "player_stats_select_member"
  on public.player_stats for select
  to authenticated
  using (private.is_group_member(group_id));
