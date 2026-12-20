-- =============================================================================
-- Tee2Beer — 0008_groups_and_manual_badges.sql
-- 1. Multi-groupes : RPC create_group(text) & add_guest_to_group(uuid, text)
-- 2. Badges de match manuels (1 titulaire max / badge / partie) :
--    • Chaos / chambrage : woodcutter, sandbox, submarine, windshield_wiper
--    • Coups d'éclat     : longest_drive, best_iron_7, best_approach, best_putter
-- 3. Préservation des badges manuels dans finalize_round_outcomes
-- 4. Titres saisonniers miroirs dans get_season_titles
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Colonne source ('auto' | 'manual') et contrainte élargie sur round_badges
-- -----------------------------------------------------------------------------
alter table public.round_badges
  add column if not exists source text not null default 'auto';

alter table public.round_badges
  drop constraint if exists round_badges_source_check;

alter table public.round_badges
  add constraint round_badges_source_check
  check (source in ('auto', 'manual'));

alter table public.round_badges
  drop constraint if exists round_badges_badge_code_check;

alter table public.round_badges
  add constraint round_badges_badge_code_check
  check (
    badge_code in (
      -- Automatiques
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
      'course_ghost',
      -- Manuels : Chaos / chambrage
      'woodcutter',
      'sandbox',
      'submarine',
      'windshield_wiper',
      -- Manuels : Coups d'éclat
      'longest_drive',
      'best_iron_7',
      'best_approach',
      'best_putter'
    )
  );

-- 1 titulaire maximum par badge manuel sur une même partie
create unique index if not exists idx_round_badges_manual_one_holder
  on public.round_badges (round_id, badge_code)
  where source = 'manual';

-- -----------------------------------------------------------------------------
-- 2. RPC Multi-groupes : création de groupe & ajout d'un invité
-- -----------------------------------------------------------------------------
create or replace function public.create_group(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_group public.groups%rowtype;
begin
  v_player_id := private.current_player_id();
  if v_player_id is null then
    raise exception 'Profil joueur introuvable pour ce compte' using errcode = '42501';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 80 then
    raise exception 'Le nom du groupe doit contenir entre 2 et 80 caractères' using errcode = '22023';
  end if;

  insert into public.groups (name, created_by)
  values (v_clean_name, v_player_id)
  returning * into v_group;

  insert into public.group_members (group_id, player_id, role)
  values (v_group.id, v_player_id, 'owner')
  on conflict (group_id, player_id) do nothing;

  return jsonb_build_object(
    'id', v_group.id,
    'name', v_group.name,
    'invite_code', v_group.invite_code,
    'created_by', v_group.created_by,
    'created_at', v_group.created_at
  );
end;
$$;

create or replace function public.add_guest_to_group(
  p_group_id uuid,
  p_display_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_name text := trim(coalesce(p_display_name, ''));
  v_player public.players%rowtype;
begin
  if not private.is_group_owner(p_group_id) then
    raise exception 'Seul le propriétaire du groupe peut ajouter un invité' using errcode = '42501';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 50 then
    raise exception 'Le prénom / nom doit contenir entre 2 et 50 caractères' using errcode = '22023';
  end if;

  insert into public.players (display_name, is_guest, must_change_password)
  values (v_clean_name, true, false)
  returning * into v_player;

  insert into public.group_members (group_id, player_id, role)
  values (p_group_id, v_player.id, 'member')
  on conflict (group_id, player_id) do nothing;

  return jsonb_build_object(
    'id', v_player.id,
    'display_name', v_player.display_name,
    'is_guest', v_player.is_guest
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. RPC Attribution idempotente des badges manuels d'une partie
--    p_badges : [{"badge_code": "submarine", "player_id": "<uuid>"}, ...]
-- -----------------------------------------------------------------------------
create or replace function public.set_round_manual_badges(
  p_round_id uuid,
  p_badges jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_item jsonb;
  v_code text;
  v_player_id uuid;
  v_polarity text;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if not found then
    raise exception 'Partie introuvable: %', p_round_id;
  end if;

  if (select auth.uid()) is not null and not private.is_group_member(v_round.group_id) then
    raise exception 'Accès refusé à cette partie' using errcode = '42501';
  end if;

  -- Remplacement idempotent des badges manuels de cette partie uniquement
  delete from public.round_badges
  where round_id = p_round_id
    and source = 'manual';

  if p_badges is null or jsonb_typeof(p_badges) <> 'array' then
    return;
  end if;

  for v_item in select * from jsonb_array_elements(p_badges) loop
    v_code := v_item ->> 'badge_code';
    if (v_item ->> 'player_id') is null or trim(v_item ->> 'player_id') = '' then
      continue;
    end if;
    v_player_id := (v_item ->> 'player_id')::uuid;

    if v_code in ('woodcutter', 'sandbox', 'submarine', 'windshield_wiper') then
      v_polarity := 'malus';
    elsif v_code in ('longest_drive', 'best_iron_7', 'best_approach', 'best_putter') then
      v_polarity := 'bonus';
    else
      raise exception 'Badge manuel non reconnu: %', v_code using errcode = '22023';
    end if;

    -- Vérifie que le joueur appartient bien au groupe de la partie
    if not exists (
      select 1 from public.group_members gm
      where gm.group_id = v_round.group_id
        and gm.player_id = v_player_id
    ) then
      raise exception 'Le joueur % ne fait pas partie du groupe', v_player_id using errcode = '42501';
    end if;

    -- 1 titulaire max par badge manuel sur une partie : le dernier gagnant remplace si doublon dans le payload
    delete from public.round_badges
    where round_id = p_round_id
      and badge_code = v_code
      and source = 'manual';

    insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
    values (p_round_id, v_player_id, v_code, v_polarity, 'manual', jsonb_build_object('manual', true))
    on conflict (round_id, player_id, badge_code)
    do update set source = 'manual', polarity = excluded.polarity, meta_json = excluded.meta_json;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. finalize_round_outcomes : préserve les badges manuels (source = 'manual')
-- -----------------------------------------------------------------------------
create or replace function public.finalize_round_outcomes(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.rounds%rowtype;
  v_course public.courses%rowtype;
  v_max_holes_completed int;
  v_max_hole_num int;
  v_player_count int;
  v_stroke_winner_id uuid;
  v_red_lantern_id uuid;
  v_hole_play_winner_id uuid;
  v_duel_victim_id uuid;
  v_remontada_id uuid;
  v_house_of_cards_id uuid;
  v_peak_lead int;
  v_peak_hole int;
  v_sniper_id uuid;
  v_sniper_count int;
  v_lumberjack_id uuid;
  v_lumberjack_count int;
  v_metronome_id uuid;
  v_metronome_std numeric;
  v_rollercoaster_id uuid;
  v_rollercoaster_std numeric;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if not found then raise exception 'Partie introuvable: %', p_round_id; end if;

  if (select auth.uid()) is not null and not private.is_group_member(v_round.group_id) then
    raise exception 'Accès refusé à cette partie' using errcode = '42501';
  end if;

  select * into v_course from public.courses where id = v_round.course_id;

  delete from public.round_players where round_id = p_round_id;

  insert into public.round_players (
    round_id, player_id, holes_completed, total_strokes, par_total,
    equiv_18, score_differential, is_whs_exact
  )
  select
    p_round_id,
    rs.player_id,
    count(*)::smallint,
    sum(rs.strokes)::smallint,
    sum(rs.par)::smallint,
    round((sum(rs.strokes)::numeric * 18.0) / count(*), 1),
    case
      when v_course.course_rating is not null and v_course.slope_rating is not null and count(*) >= v_course.hole_count
      then round(((sum(rs.strokes)::numeric - v_course.course_rating) * 113.0) / v_course.slope_rating, 1)
      else round(((sum(rs.strokes) - sum(rs.par))::numeric * 18.0) / count(*), 1)
    end,
    (v_course.course_rating is not null and v_course.slope_rating is not null and count(*) >= v_course.hole_count)
  from public.round_scores rs
  where rs.round_id = p_round_id
  group by rs.player_id;

  -- Ne recalcule que les badges automatiques (les badges manuels du scan sont préservés)
  delete from public.round_badges where round_id = p_round_id and source = 'auto';

  select count(*), coalesce(max(holes_completed), 0)
  into v_player_count, v_max_holes_completed
  from public.round_players where round_id = p_round_id;

  select coalesce(max(hole_number), 0)
  into v_max_hole_num
  from public.round_scores where round_id = p_round_id;

  if v_player_count >= 2 then
    with full_players as (
      select player_id, total_strokes from public.round_players
      where round_id = p_round_id and holes_completed = v_max_holes_completed
    ),
    bounds as (select min(total_strokes) as best_strokes, max(total_strokes) as worst_strokes from full_players)
    select
      (select case when count(*) = 1 then min(fp.player_id::text)::uuid else null end
       from full_players fp, bounds b where fp.total_strokes = b.best_strokes),
      (select case when count(*) = 1 and max(b.worst_strokes) > min(b.best_strokes) then min(fp.player_id::text)::uuid else null end
       from full_players fp, bounds b where fp.total_strokes = b.worst_strokes)
    into v_stroke_winner_id, v_red_lantern_id;

    if v_stroke_winner_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      select p_round_id, rp.player_id, 'stroke_winner', 'bonus', 'auto', jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
      from public.round_players rp where rp.round_id = p_round_id and rp.player_id = v_stroke_winner_id
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_red_lantern_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      select p_round_id, rp.player_id, 'red_lantern', 'malus', 'auto', jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
      from public.round_players rp where rp.round_id = p_round_id and rp.player_id = v_red_lantern_id
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    with full_players as (
      select player_id from public.round_players where round_id = p_round_id and holes_completed = v_max_holes_completed
    ),
    hole_min as (
      select hole_number, min(strokes) as best_strokes from public.round_scores
      where round_id = p_round_id group by hole_number having count(*) >= 2
    ),
    hole_solo_winners as (
      select rs.hole_number, case when count(*) = 1 then min(rs.player_id::text)::uuid else null end as winner_id
      from public.round_scores rs join hole_min hm on hm.hole_number = rs.hole_number and hm.best_strokes = rs.strokes
      where rs.round_id = p_round_id group by rs.hole_number
    ),
    tally as (
      select fp.player_id, count(hsw.hole_number)::int as holes_won
      from full_players fp left join hole_solo_winners hsw on hsw.winner_id = fp.player_id group by fp.player_id
    ),
    bounds as (select max(holes_won) as max_won, min(holes_won) as min_won from tally)
    select
      (select case when count(*) = 1 and max(b.max_won) > 0 then min(t.player_id::text)::uuid else null end
       from tally t, bounds b where t.holes_won = b.max_won),
      (select case when count(*) = 1 and max(b.max_won) > min(b.min_won) then min(t.player_id::text)::uuid else null end
       from tally t, bounds b where t.holes_won = b.min_won)
    into v_hole_play_winner_id, v_duel_victim_id;

    if v_hole_play_winner_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      values (p_round_id, v_hole_play_winner_id, 'match_play_king', 'bonus', 'auto', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_duel_victim_id is not null and v_duel_victim_id <> coalesce(v_hole_play_winner_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      values (p_round_id, v_duel_victim_id, 'duel_victim', 'malus', 'auto', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    -- Remontada ↔ Château de carte (>= 5 coups d'avance perdus)
    if v_stroke_winner_id is not null and v_max_holes_completed >= 2 then
      with full_players as (
        select player_id from public.round_players where round_id = p_round_id and holes_completed = v_max_holes_completed
      ),
      cumulative as (
        select rs.player_id, rs.hole_number,
               sum(rs.strokes) over (partition by rs.player_id order by rs.hole_number asc) as cum_strokes
        from public.round_scores rs join full_players fp on fp.player_id = rs.player_id
        where rs.round_id = p_round_id
      ),
      leads as (
        select c1.hole_number, c1.player_id,
               (select min(c2.cum_strokes) from cumulative c2 where c2.hole_number = c1.hole_number and c2.player_id <> c1.player_id) - c1.cum_strokes as lead_margin
        from cumulative c1
        where c1.hole_number < v_max_hole_num and c1.player_id <> v_stroke_winner_id
      )
      select player_id, lead_margin, hole_number into v_house_of_cards_id, v_peak_lead, v_peak_hole
      from leads where lead_margin >= 5 order by lead_margin desc, hole_number desc limit 1;

      if v_house_of_cards_id is not null then
        v_remontada_id := v_stroke_winner_id;
        insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
        values (p_round_id, v_remontada_id, 'remontada', 'bonus', 'auto', jsonb_build_object('deficit_overcome', v_peak_lead, 'at_hole', v_peak_hole))
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
        values (p_round_id, v_house_of_cards_id, 'house_of_cards', 'malus', 'auto', jsonb_build_object('lost_lead', v_peak_lead, 'at_hole', v_peak_hole))
        on conflict (round_id, player_id, badge_code) do nothing;
      end if;
    end if;

    with perf_holes as (
      select rs.player_id,
             count(*) filter (where rs.strokes <= rs.par)::int as pars_or_better,
             count(*) filter (where rs.strokes >= rs.par + 2)::int as big_scores,
             count(*) filter (where rs.strokes >= rs.par + 4)::int as blowups
      from public.round_scores rs where rs.round_id = p_round_id group by rs.player_id
    )
    select
      (select player_id from perf_holes where pars_or_better > 0 order by pars_or_better desc, big_scores asc limit 1),
      (select pars_or_better from perf_holes where pars_or_better > 0 order by pars_or_better desc, big_scores asc limit 1),
      (select player_id from perf_holes where big_scores > 0 order by big_scores desc, blowups desc limit 1),
      (select big_scores from perf_holes where big_scores > 0 order by big_scores desc, blowups desc limit 1)
    into v_sniper_id, v_sniper_count, v_lumberjack_id, v_lumberjack_count;

    if v_sniper_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      values (p_round_id, v_sniper_id, 'sniper', 'bonus', 'auto', jsonb_build_object('pars_or_better', v_sniper_count))
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_lumberjack_id is not null and v_lumberjack_id <> coalesce(v_sniper_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
      values (p_round_id, v_lumberjack_id, 'lumberjack', 'malus', 'auto', jsonb_build_object('big_scores', v_lumberjack_count))
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_max_holes_completed >= 3 then
      with vol as (
        select rs.player_id, round(stddev_pop((rs.strokes - rs.par)::numeric), 2) as std_dev
        from public.round_scores rs where rs.round_id = p_round_id group by rs.player_id having count(*) >= 3
      )
      select
        (select player_id from vol order by std_dev asc limit 1),
        (select std_dev from vol order by std_dev asc limit 1),
        (select player_id from vol order by std_dev desc limit 1),
        (select std_dev from vol order by std_dev desc limit 1)
      into v_metronome_id, v_metronome_std, v_rollercoaster_id, v_rollercoaster_std;

      if v_metronome_id is not null and v_rollercoaster_id is not null and v_metronome_id <> v_rollercoaster_id then
        insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
        values (p_round_id, v_metronome_id, 'metronome', 'bonus', 'auto', jsonb_build_object('std_dev', v_metronome_std))
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, source, meta_json)
        values (p_round_id, v_rollercoaster_id, 'rollercoaster', 'malus', 'auto', jsonb_build_object('std_dev', v_rollercoaster_std))
        on conflict (round_id, player_id, badge_code) do nothing;
      end if;
    end if;
  end if;

  update public.rounds set
    holes_played = greatest(1, coalesce(v_max_holes_completed, holes_played)),
    stroke_winner_id = v_stroke_winner_id,
    hole_play_winner_id = v_hole_play_winner_id,
    remontada_player_id = v_remontada_id,
    house_of_cards_player_id = v_house_of_cards_id,
    updated_at = now()
  where id = p_round_id;

  perform public.recompute_group_stats(v_round.group_id);

  return jsonb_build_object(
    'round_id', p_round_id,
    'stroke_winner_id', v_stroke_winner_id,
    'hole_play_winner_id', v_hole_play_winner_id,
    'remontada_player_id', v_remontada_id,
    'house_of_cards_player_id', v_house_of_cards_id
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. get_season_titles : Champions + Retournements + Titres miroirs de match
-- -----------------------------------------------------------------------------
create or replace function public.get_season_titles(
  p_group_id uuid,
  p_season_year int default 0
)
returns table (
  category_code text,
  bonus_title text,
  bonus_player_id uuid,
  bonus_metric text,
  malus_title text,
  malus_player_id uuid,
  malus_metric text
)
language sql
stable
security definer
set search_path = ''
as $$
  with auth_guard as (
    select 1 where (select auth.uid()) is null or private.is_group_member(p_group_id)
  ),
  scoped_rounds as (
    select r.*
    from public.rounds r, auth_guard
    where r.group_id = p_group_id
      and (p_season_year = 0 or extract(year from r.played_on)::int = p_season_year)
  ),
  total_rounds as (
    select greatest(count(*), 1)::numeric as cnt from scoped_rounds
  ),
  members as (
    select gm.player_id
    from public.group_members gm, auth_guard
    where gm.group_id = p_group_id
  ),
  badge_totals as (
    select
      rb.player_id,
      count(*) filter (where rb.badge_code = 'remontada')::int as remontadas,
      count(*) filter (where rb.badge_code = 'house_of_cards')::int as house_of_cards,
      count(*) filter (where rb.badge_code = 'stroke_winner')::int as stroke_wins,
      count(*) filter (where rb.badge_code = 'red_lantern')::int as red_lanterns,
      count(*) filter (where rb.badge_code = 'match_play_king')::int as match_wins,
      count(*) filter (where rb.badge_code = 'duel_victim')::int as duel_losses,
      -- Badges manuels de match
      count(*) filter (where rb.badge_code = 'longest_drive')::int as longest_drives,
      count(*) filter (where rb.badge_code = 'woodcutter')::int as woodcutters,
      count(*) filter (where rb.badge_code = 'best_iron_7')::int as best_iron_7s,
      count(*) filter (where rb.badge_code = 'sandbox')::int as sandboxes,
      count(*) filter (where rb.badge_code = 'best_approach')::int as best_approaches,
      count(*) filter (where rb.badge_code = 'submarine')::int as submarines,
      count(*) filter (where rb.badge_code = 'best_putter')::int as best_putters,
      count(*) filter (where rb.badge_code = 'windshield_wiper')::int as windshield_wipers
    from public.round_badges rb
    join scoped_rounds sr on sr.id = rb.round_id
    group by rb.player_id
  ),
  hole_totals as (
    select
      rs.player_id,
      count(*) filter (where rs.strokes <= rs.par)::int as pars_or_better,
      count(*) filter (where rs.strokes >= rs.par + 2)::int as big_scores,
      round(stddev_pop((rs.strokes - rs.par)::numeric), 2) as volatility
    from public.round_scores rs
    join scoped_rounds sr on sr.id = rs.round_id
    group by rs.player_id
    having count(*) >= 6
  ),
  participation as (
    select
      m.player_id,
      count(distinct rp.round_id)::int as played_count,
      (
        select count(*)::int
        from public.course_reviews cr
        where cr.group_id = p_group_id
          and cr.player_id = m.player_id
          and cr.beer_rating is not null
      ) as beer_reviews_count
    from members m
    left join public.round_players rp
      on rp.player_id = m.player_id
     and rp.round_id in (select id from scoped_rounds)
    group by m.player_id
  )
  -- 1. Champion Stroke Play ↔ Lanterne rouge
  select
    'stroke'::text,
    'Champion Stroke Play'::text,
    (select player_id from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    (select stroke_wins || ' victoire(s)' from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    'Lanterne rouge'::text,
    (select player_id from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1),
    (select red_lanterns || ' dernière(s)' from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1)
  union all
  -- 2. Champion Trou par Trou (Match Play) ↔ Cible favorite
  select
    'match_play'::text,
    'Champion Trou par Trou'::text,
    (select player_id from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    (select match_wins || ' titre(s) trous' from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    'Cible favorite'::text,
    (select player_id from badge_totals where duel_losses > 0 order by duel_losses desc limit 1),
    (select duel_losses || ' revers' from badge_totals where duel_losses > 0 order by duel_losses desc limit 1)
  union all
  -- 3. Roi de la Remontada ↔ Architecte de Château de carte
  select
    'remontada'::text,
    'Roi de la Remontada'::text,
    (select player_id from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    (select remontadas || ' remontada(s)' from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    'Architecte de Château de carte'::text,
    (select player_id from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1),
    (select house_of_cards || ' château(x)' from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1)
  union all
  -- 4. Big Bertha de la saison ↔ Grand Bûcheron
  select
    'drive_wood'::text,
    'Big Bertha de la saison'::text,
    (select player_id from badge_totals where longest_drives > 0 order by longest_drives desc limit 1),
    (select longest_drives || '× Big Bertha' from badge_totals where longest_drives > 0 order by longest_drives desc limit 1),
    'Grand Bûcheron'::text,
    (select player_id from badge_totals where woodcutters > 0 order by woodcutters desc limit 1),
    (select woodcutters || '× Bûcheron' from badge_totals where woodcutters > 0 order by woodcutters desc limit 1)
  union all
  -- 5. Lucky 7 de la saison ↔ Roi du Bac à sable
  select
    'iron_sand'::text,
    'Lucky 7 de la saison'::text,
    (select player_id from badge_totals where best_iron_7s > 0 order by best_iron_7s desc limit 1),
    (select best_iron_7s || '× Lucky 7' from badge_totals where best_iron_7s > 0 order by best_iron_7s desc limit 1),
    'Roi du Bac à sable'::text,
    (select player_id from badge_totals where sandboxes > 0 order by sandboxes desc limit 1),
    (select sandboxes || '× Bac à sable' from badge_totals where sandboxes > 0 order by sandboxes desc limit 1)
  union all
  -- 6. Chirurgien de la saison ↔ Amiral Sous-marin
  select
    'approach_water'::text,
    'Chirurgien de la saison'::text,
    (select player_id from badge_totals where best_approaches > 0 order by best_approaches desc limit 1),
    (select best_approaches || '× Chirurgien' from badge_totals where best_approaches > 0 order by best_approaches desc limit 1),
    'Amiral Sous-marin'::text,
    (select player_id from badge_totals where submarines > 0 order by submarines desc limit 1),
    (select submarines || '× Sous-marin' from badge_totals where submarines > 0 order by submarines desc limit 1)
  union all
  -- 7. Sniper des greens ↔ Essuie-glace d'or
  select
    'putter_wiper'::text,
    'Sniper des greens'::text,
    (select player_id from badge_totals where best_putters > 0 order by best_putters desc limit 1),
    (select best_putters || '× Sniper' from badge_totals where best_putters > 0 order by best_putters desc limit 1),
    'Essuie-glace d''or'::text,
    (select player_id from badge_totals where windshield_wipers > 0 order by windshield_wipers desc limit 1),
    (select windshield_wipers || '× Essuie-glace' from badge_totals where windshield_wipers > 0 order by windshield_wipers desc limit 1)
  union all
  -- 8. Machine à Pars ↔ Festival de doubles+
  select
    'precision'::text,
    'Machine à Pars'::text,
    (select player_id from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    (select pars_or_better || ' pars & mieux' from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    'Festival de doubles+'::text,
    (select player_id from hole_totals where big_scores > 0 order by big_scores desc limit 1),
    (select big_scores || ' doubles+' from hole_totals where big_scores > 0 order by big_scores desc limit 1)
  union all
  -- 9. Métronome de la saison ↔ Grand Huit
  select
    'regularity'::text,
    'Métronome de la saison'::text,
    (select player_id from hole_totals order by volatility asc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility asc limit 1),
    'Grand Huit'::text,
    (select player_id from hole_totals order by volatility desc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility desc limit 1)
  union all
  -- 10. Pilier du Clubhouse ↔ Fantôme de la saison
  select
    'clubhouse'::text,
    'Pilier du Clubhouse'::text,
    (select p.player_id from participation p order by (p.played_count + p.beer_reviews_count) desc, p.played_count desc limit 1),
    (select p.played_count || ' parties • ' || p.beer_reviews_count || ' avis bière' from participation p order by (p.played_count + p.beer_reviews_count) desc, p.played_count desc limit 1),
    'Fantôme de la saison'::text,
    (select p.player_id from participation p order by p.played_count asc, p.beer_reviews_count asc limit 1),
    (select round((p.played_count / tr.cnt) * 100) || '% présence' from participation p, total_rounds tr order by p.played_count asc, p.beer_reviews_count asc limit 1);
$$;

-- -----------------------------------------------------------------------------
-- 6. Droits RPC : révocation explicite anon / public
-- -----------------------------------------------------------------------------
revoke execute on function public.create_group(text) from anon, public;
revoke execute on function public.add_guest_to_group(uuid, text) from anon, public;
revoke execute on function public.set_round_manual_badges(uuid, jsonb) from anon, public;
revoke execute on function public.finalize_round_outcomes(uuid) from anon, public;
revoke execute on function public.get_season_titles(uuid, int) from anon, public;

grant execute on function public.create_group(text) to authenticated, service_role;
grant execute on function public.add_guest_to_group(uuid, text) to authenticated, service_role;
grant execute on function public.set_round_manual_badges(uuid, jsonb) to authenticated, service_role;
grant execute on function public.finalize_round_outcomes(uuid) to authenticated, service_role;
grant execute on function public.get_season_titles(uuid, int) to authenticated, service_role;
