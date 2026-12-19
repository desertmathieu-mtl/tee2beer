-- =============================================================================
-- Tee2Beer — 0002_rpc_stats.sql
-- Calculs métier exclusivement côté serveur (SECURITY DEFINER) :
--   • Équivalent 18 trous (1 décimale) & Différentiel WHS (exact ou estimé)
--   • recompute_player_handicap (paliers WHS sur 20 dernières parties, plafond 54.0)
--   • finalize_round_outcomes : vainqueurs + 5 paires de badges Bonus ↔ Malus par partie
--   • get_season_titles : 6 paires de Titres de saison Bonus ↔ Malus
--   • get_head_to_head_duels : confrontations face-à-face
--   • save_round_with_scores : sauvegarde idempotente atomique
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helper pur : calcul de l'index WHS à partir d'un tableau de différentiels
--    ordonné du plus récent au plus ancien (max 20)
-- -----------------------------------------------------------------------------
create or replace function private.compute_whs_index(p_diffs numeric[])
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_count int := coalesce(array_length(p_diffs, 1), 0);
  v_take int;
  v_adj numeric := 0.0;
  v_avg numeric;
begin
  if v_count < 3 then
    return null;
  end if;

  if v_count = 3 then
    v_take := 1; v_adj := -2.0;
  elsif v_count = 4 then
    v_take := 1; v_adj := -1.0;
  elsif v_count = 5 then
    v_take := 1; v_adj := 0.0;
  elsif v_count = 6 then
    v_take := 2; v_adj := -1.0;
  elsif v_count between 7 and 8 then
    v_take := 2; v_adj := 0.0;
  elsif v_count between 9 and 11 then
    v_take := 3; v_adj := 0.0;
  elsif v_count between 12 and 14 then
    v_take := 4; v_adj := 0.0;
  elsif v_count between 15 and 16 then
    v_take := 5; v_adj := 0.0;
  elsif v_count between 17 and 18 then
    v_take := 6; v_adj := 0.0;
  elsif v_count = 19 then
    v_take := 7; v_adj := 0.0;
  else
    v_take := 8; v_adj := 0.0;
  end if;

  select avg(d)
  into v_avg
  from (
    select unnest(p_diffs[1:20]) as d
    order by d asc
    limit v_take
  ) lowest;

  return least(54.0, round(v_avg + v_adj, 1));
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Recalcul de l'index & agrégats d'un joueur pour une saison (0 = toutes)
-- -----------------------------------------------------------------------------
create or replace function public.recompute_player_handicap(
  p_group_id uuid,
  p_player_id uuid,
  p_season_year int default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_diffs numeric[];
  v_is_estimated boolean;
  v_index numeric;
  v_rounds_played int;
  v_avg_equiv numeric;
  v_best_equiv numeric;
  v_stroke_wins int;
  v_hole_play_wins int;
  v_remontada int;
  v_house_of_cards int;
begin
  if (select auth.uid()) is not null and not private.is_group_member(p_group_id) then
    raise exception 'Accès refusé à ce groupe' using errcode = '42501';
  end if;

  with scoped as (
    select r.*
    from public.rounds r
    where r.group_id = p_group_id
      and (p_season_year = 0 or extract(year from r.played_on)::int = p_season_year)
  ),
  recent_20 as (
    select
      rp.score_differential,
      rp.is_whs_exact,
      row_number() over (order by s.played_on desc, s.created_at desc, s.id desc) as rn
    from public.round_players rp
    join scoped s on s.id = rp.round_id
    where rp.player_id = p_player_id
  )
  select
    array_agg(score_differential order by rn asc),
    coalesce(bool_or(not is_whs_exact), true)
  into v_diffs, v_is_estimated
  from recent_20
  where rn <= 20;

  v_index := private.compute_whs_index(v_diffs);

  with scoped as (
    select r.*
    from public.rounds r
    where r.group_id = p_group_id
      and (p_season_year = 0 or extract(year from r.played_on)::int = p_season_year)
  )
  select
    count(rp.id)::int,
    round(avg(rp.equiv_18), 1),
    min(rp.equiv_18)
  into v_rounds_played, v_avg_equiv, v_best_equiv
  from public.round_players rp
  join scoped s on s.id = rp.round_id
  where rp.player_id = p_player_id;

  with scoped as (
    select r.*
    from public.rounds r
    where r.group_id = p_group_id
      and (p_season_year = 0 or extract(year from r.played_on)::int = p_season_year)
  )
  select
    count(*) filter (where stroke_winner_id = p_player_id)::int,
    count(*) filter (where hole_play_winner_id = p_player_id)::int,
    count(*) filter (where remontada_player_id = p_player_id)::int,
    count(*) filter (where house_of_cards_player_id = p_player_id)::int
  into v_stroke_wins, v_hole_play_wins, v_remontada, v_house_of_cards
  from scoped;

  if p_season_year <> 0 and coalesce(v_rounds_played, 0) = 0 then
    delete from public.player_stats
    where group_id = p_group_id
      and player_id = p_player_id
      and season_year = p_season_year;
    return;
  end if;

  insert into public.player_stats (
    group_id,
    player_id,
    season_year,
    rounds_played,
    avg_equiv_18,
    best_equiv_18,
    stroke_wins,
    hole_play_wins,
    remontada_count,
    house_of_cards_count,
    handicap_index,
    handicap_is_estimated,
    updated_at
  )
  values (
    p_group_id,
    p_player_id,
    p_season_year,
    coalesce(v_rounds_played, 0),
    v_avg_equiv,
    v_best_equiv,
    coalesce(v_stroke_wins, 0),
    coalesce(v_hole_play_wins, 0),
    coalesce(v_remontada, 0),
    coalesce(v_house_of_cards, 0),
    v_index,
    coalesce(v_is_estimated, true),
    now()
  )
  on conflict (group_id, player_id, season_year)
  do update set
    rounds_played = excluded.rounds_played,
    avg_equiv_18 = excluded.avg_equiv_18,
    best_equiv_18 = excluded.best_equiv_18,
    stroke_wins = excluded.stroke_wins,
    hole_play_wins = excluded.hole_play_wins,
    remontada_count = excluded.remontada_count,
    house_of_cards_count = excluded.house_of_cards_count,
    handicap_index = excluded.handicap_index,
    handicap_is_estimated = excluded.handicap_is_estimated,
    updated_at = now();
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Recalcul global des statistiques de tous les joueurs d'un groupe
-- -----------------------------------------------------------------------------
create or replace function public.recompute_group_stats(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season int;
  v_seasons int[];
  v_player_id uuid;
begin
  if (select auth.uid()) is not null and not private.is_group_member(p_group_id) then
    raise exception 'Accès refusé à ce groupe' using errcode = '42501';
  end if;

  select array_cat(
    array[0],
    coalesce(
      array(
        select distinct extract(year from r.played_on)::int
        from public.rounds r
        where r.group_id = p_group_id
        order by 1
      ),
      array[]::int[]
    )
  ) into v_seasons;

  delete from public.player_stats
  where group_id = p_group_id
    and season_year <> all(v_seasons);

  for v_player_id in
    select gm.player_id from public.group_members gm where gm.group_id = p_group_id
    union
    select distinct rp.player_id
    from public.round_players rp
    join public.rounds r on r.id = rp.round_id
    where r.group_id = p_group_id
  loop
    foreach v_season in array v_seasons loop
      perform public.recompute_player_handicap(p_group_id, v_player_id, v_season);
    end loop;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Finalisation d'une partie : round_players, vainqueurs, round_badges & stats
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
  v_max_hole int;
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
  if not found then
    raise exception 'Partie introuvable: %', p_round_id;
  end if;

  if (select auth.uid()) is not null and not private.is_group_member(v_round.group_id) then
    raise exception 'Accès refusé à cette partie' using errcode = '42501';
  end if;

  select * into v_course from public.courses where id = v_round.course_id;

  -- 1. Recalcul idempotent de round_players (equiv_18 arrondi à 1 décimale)
  delete from public.round_players where round_id = p_round_id;

  insert into public.round_players (
    round_id,
    player_id,
    holes_completed,
    total_strokes,
    par_total,
    equiv_18,
    score_differential,
    is_whs_exact
  )
  select
    p_round_id,
    rs.player_id,
    count(*)::smallint as holes_completed,
    sum(rs.strokes)::smallint as total_strokes,
    sum(rs.par)::smallint as par_total,
    round((sum(rs.strokes)::numeric * 18.0) / count(*), 1) as equiv_18,
    case
      when v_course.course_rating is not null
        and v_course.slope_rating is not null
        and count(*) >= v_course.hole_count
      then round(((sum(rs.strokes)::numeric - v_course.course_rating) * 113.0) / v_course.slope_rating, 1)
      else round(((sum(rs.strokes) - sum(rs.par))::numeric * 18.0) / count(*), 1)
    end as score_differential,
    (
      v_course.course_rating is not null
      and v_course.slope_rating is not null
      and count(*) >= v_course.hole_count
    ) as is_whs_exact
  from public.round_scores rs
  where rs.round_id = p_round_id
  group by rs.player_id;

  -- Recalcul idempotent des badges de la partie
  delete from public.round_badges where round_id = p_round_id;

  select count(*), coalesce(max(holes_completed), 0)
  into v_player_count, v_max_hole
  from public.round_players
  where round_id = p_round_id;

  if v_player_count >= 2 then
    -- A. Vainqueur Stroke Play (stroke_winner) ↔ Lanterne rouge (red_lantern)
    with full_players as (
      select player_id, total_strokes
      from public.round_players
      where round_id = p_round_id
        and holes_completed = v_max_hole
    ),
    bounds as (
      select min(total_strokes) as best_strokes, max(total_strokes) as worst_strokes
      from full_players
    )
    select
      (select case when count(*) = 1 then min(fp.player_id::text)::uuid else null end
       from full_players fp, bounds b where fp.total_strokes = b.best_strokes),
      (select case when count(*) = 1 then min(fp.player_id::text)::uuid else null end
       from full_players fp, bounds b where fp.total_strokes = b.worst_strokes and b.worst_strokes > b.best_strokes)
    into v_stroke_winner_id, v_red_lantern_id;

    if v_stroke_winner_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      select p_round_id, rp.player_id, 'stroke_winner', 'bonus',
             jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
      from public.round_players rp
      where rp.round_id = p_round_id and rp.player_id = v_stroke_winner_id
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_red_lantern_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      select p_round_id, rp.player_id, 'red_lantern', 'malus',
             jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
      from public.round_players rp
      where rp.round_id = p_round_id and rp.player_id = v_red_lantern_id
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    -- B. Roi du Match Play (match_play_king) ↔ Victime des duels (duel_victim)
    with full_players as (
      select player_id
      from public.round_players
      where round_id = p_round_id
        and holes_completed = v_max_hole
    ),
    hole_min as (
      select hole_number, min(strokes) as best_strokes
      from public.round_scores
      where round_id = p_round_id
      group by hole_number
      having count(*) >= 2
    ),
    hole_solo_winners as (
      select
        rs.hole_number,
        case when count(*) = 1 then min(rs.player_id::text)::uuid else null end as winner_id
      from public.round_scores rs
      join hole_min hm on hm.hole_number = rs.hole_number and hm.best_strokes = rs.strokes
      where rs.round_id = p_round_id
      group by rs.hole_number
    ),
    tally as (
      select
        fp.player_id,
        count(hsw.hole_number)::int as holes_won
      from full_players fp
      left join hole_solo_winners hsw on hsw.winner_id = fp.player_id
      group by fp.player_id
    ),
    bounds as (
      select max(holes_won) as max_won, min(holes_won) as min_won from tally
    )
    select
      (select case when count(*) = 1 and b.max_won > 0 then min(t.player_id::text)::uuid else null end
       from tally t, bounds b where t.holes_won = b.max_won),
      (select case when count(*) = 1 and b.max_won > b.min_won then min(t.player_id::text)::uuid else null end
       from tally t, bounds b where t.holes_won = b.min_won)
    into v_hole_play_winner_id, v_duel_victim_id;

    if v_hole_play_winner_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_hole_play_winner_id, 'match_play_king', 'bonus', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_duel_victim_id is not null and v_duel_victim_id <> v_hole_play_winner_id then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_duel_victim_id, 'duel_victim', 'malus', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    -- C. Remontada (remontada) ↔ Château de carte (house_of_cards)
    if v_stroke_winner_id is not null and v_max_hole >= 2 then
      with full_players as (
        select player_id
        from public.round_players
        where round_id = p_round_id
          and holes_completed = v_max_hole
      ),
      cumulative as (
        select
          rs.player_id,
          rs.hole_number,
          sum(rs.strokes) over (
            partition by rs.player_id
            order by rs.hole_number asc
          ) as cum_strokes
        from public.round_scores rs
        join full_players fp on fp.player_id = rs.player_id
        where rs.round_id = p_round_id
      ),
      leads as (
        select
          c1.hole_number,
          c1.player_id,
          (
            select min(c2.cum_strokes)
            from cumulative c2
            where c2.hole_number = c1.hole_number
              and c2.player_id <> c1.player_id
          ) - c1.cum_strokes as lead_margin
        from cumulative c1
        where c1.hole_number < v_max_hole
          and c1.player_id <> v_stroke_winner_id
      )
      select player_id, lead_margin, hole_number
      into v_house_of_cards_id, v_peak_lead, v_peak_hole
      from leads
      where lead_margin >= 5
      order by lead_margin desc, hole_number desc
      limit 1;

      if v_house_of_cards_id is not null then
        v_remontada_id := v_stroke_winner_id;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (
          p_round_id,
          v_remontada_id,
          'remontada',
          'bonus',
          jsonb_build_object('deficit_overcome', v_peak_lead, 'at_hole', v_peak_hole)
        )
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (
          p_round_id,
          v_house_of_cards_id,
          'house_of_cards',
          'malus',
          jsonb_build_object('lost_lead', v_peak_lead, 'at_hole', v_peak_hole)
        )
        on conflict (round_id, player_id, badge_code) do nothing;
      end if;
    end if;

    -- D. Sniper / Chirurgien (sniper) ↔ Bûcheron (lumberjack)
    with perf_holes as (
      select
        rs.player_id,
        count(*) filter (where rs.strokes <= rs.par)::int as pars_or_better,
        count(*) filter (where rs.strokes >= rs.par + 2)::int as big_scores,
        count(*) filter (where rs.strokes >= rs.par + 4)::int as blowups
      from public.round_scores rs
      where rs.round_id = p_round_id
      group by rs.player_id
    )
    select
      (select player_id from perf_holes where pars_or_better > 0 order by pars_or_better desc, big_scores asc limit 1),
      (select pars_or_better from perf_holes where pars_or_better > 0 order by pars_or_better desc, big_scores asc limit 1),
      (select player_id from perf_holes where big_scores > 0 order by big_scores desc, blowups desc limit 1),
      (select big_scores from perf_holes where big_scores > 0 order by big_scores desc, blowups desc limit 1)
    into v_sniper_id, v_sniper_count, v_lumberjack_id, v_lumberjack_count;

    if v_sniper_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (
        p_round_id,
        v_sniper_id,
        'sniper',
        'bonus',
        jsonb_build_object('pars_or_better', v_sniper_count)
      )
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_lumberjack_id is not null and v_lumberjack_id <> coalesce(v_sniper_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (
        p_round_id,
        v_lumberjack_id,
        'lumberjack',
        'malus',
        jsonb_build_object('big_scores', v_lumberjack_count)
      )
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    -- E. Régulier / Métronome (metronome) ↔ Montagnes russes (rollercoaster)
    if v_max_hole >= 3 then
      with vol as (
        select
          rs.player_id,
          round(stddev_pop((rs.strokes - rs.par)::numeric), 2) as std_dev
        from public.round_scores rs
        where rs.round_id = p_round_id
        group by rs.player_id
        having count(*) >= 3
      )
      select
        (select player_id from vol order by std_dev asc limit 1),
        (select std_dev from vol order by std_dev asc limit 1),
        (select player_id from vol order by std_dev desc limit 1),
        (select std_dev from vol order by std_dev desc limit 1)
      into v_metronome_id, v_metronome_std, v_rollercoaster_id, v_rollercoaster_std;

      if v_metronome_id is not null and v_rollercoaster_id is not null and v_metronome_id <> v_rollercoaster_id then
        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (
          p_round_id,
          v_metronome_id,
          'metronome',
          'bonus',
          jsonb_build_object('std_dev', v_metronome_std)
        )
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (
          p_round_id,
          v_rollercoaster_id,
          'rollercoaster',
          'malus',
          jsonb_build_object('std_dev', v_rollercoaster_std)
        )
        on conflict (round_id, player_id, badge_code) do nothing;
      end if;
    end if;
  end if;

  update public.rounds
  set
    holes_played = greatest(1, coalesce(v_max_hole, holes_played)),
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
-- 5. Titres de saison Bonus ↔ Malus (6 paires calculées exclusivement côté serveur)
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
      count(*) filter (where rb.badge_code = 'duel_victim')::int as duel_losses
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
  -- 1. La Remontada d'or ↔ La Main tremblante
  select
    'remontada'::text,
    'La Remontada d''or'::text,
    (select player_id from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    (select remontadas || ' remontada(s)' from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    'La Main tremblante'::text,
    (select player_id from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1),
    (select house_of_cards || ' château(x)' from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1)
  union all
  -- 2. Sniper de l'année ↔ Le Bûcheron de l'année
  select
    'precision'::text,
    'Sniper de l''année'::text,
    (select player_id from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    (select pars_or_better || ' pars & mieux' from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    'Le Bûcheron de l''année'::text,
    (select player_id from hole_totals where big_scores > 0 order by big_scores desc limit 1),
    (select big_scores || ' doubles+' from hole_totals where big_scores > 0 order by big_scores desc limit 1)
  union all
  -- 3. Métronome de la saison ↔ Grand Huit
  select
    'regularity'::text,
    'Métronome de la saison'::text,
    (select player_id from hole_totals order by volatility asc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility asc limit 1),
    'Grand Huit'::text,
    (select player_id from hole_totals order by volatility desc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility desc limit 1)
  union all
  -- 4. Champion Stroke Play ↔ Lanterne rouge
  select
    'stroke'::text,
    'Champion Stroke Play'::text,
    (select player_id from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    (select stroke_wins || ' victoire(s)' from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    'Lanterne rouge'::text,
    (select player_id from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1),
    (select red_lanterns || ' dernière(s)' from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1)
  union all
  -- 5. Roi des Duels ↔ Cible favorite
  select
    'match_play'::text,
    'Roi des Duels'::text,
    (select player_id from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    (select match_wins || ' titre(s) trous' from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    'Cible favorite'::text,
    (select player_id from badge_totals where duel_losses > 0 order by duel_losses desc limit 1),
    (select duel_losses || ' revers' from badge_totals where duel_losses > 0 order by duel_losses desc limit 1)
  union all
  -- 6. Pilier du Clubhouse ↔ Fantôme de la saison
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
-- 6. Sauvegarde idempotente d'une partie + scores + finalisation atomique
-- -----------------------------------------------------------------------------
create or replace function public.save_round_with_scores(
  p_group_id uuid,
  p_course_id uuid,
  p_played_on date,
  p_holes_played smallint,
  p_scores jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round_id uuid;
begin
  if (select auth.uid()) is not null and not private.is_group_member(p_group_id) then
    raise exception 'Accès refusé à ce groupe' using errcode = '42501';
  end if;

  insert into public.rounds (group_id, course_id, played_on, holes_played)
  values (p_group_id, p_course_id, p_played_on, p_holes_played)
  on conflict (group_id, course_id, played_on)
  do update set
    holes_played = excluded.holes_played,
    updated_at = now()
  returning id into v_round_id;

  delete from public.round_scores where round_id = v_round_id;

  insert into public.round_scores (round_id, player_id, hole_number, par, strokes)
  select
    v_round_id,
    (item ->> 'player_id')::uuid,
    (item ->> 'hole_number')::smallint,
    (item ->> 'par')::smallint,
    (item ->> 'strokes')::smallint
  from jsonb_array_elements(p_scores) as item
  where (item ->> 'strokes') is not null
    and (item ->> 'strokes')::int between 1 and 20;

  perform public.finalize_round_outcomes(v_round_id);

  return v_round_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Duels face-à-face calculés exclusivement côté serveur
-- -----------------------------------------------------------------------------
create or replace function public.get_head_to_head_duels(
  p_group_id uuid,
  p_season_year int default 0
)
returns table (
  player_a_id uuid,
  player_b_id uuid,
  matches_played int,
  player_a_wins int,
  player_b_wins int,
  ties int,
  avg_stroke_diff numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with scoped as (
    select r.id as round_id
    from public.rounds r
    where r.group_id = p_group_id
      and (p_season_year = 0 or extract(year from r.played_on)::int = p_season_year)
      and ((select auth.uid()) is null or private.is_group_member(p_group_id))
  ),
  pairs as (
    select
      rp1.player_id as player_a_id,
      rp2.player_id as player_b_id,
      rp1.total_strokes as strokes_a,
      rp2.total_strokes as strokes_b
    from public.round_players rp1
    join public.round_players rp2
      on rp2.round_id = rp1.round_id
     and rp1.player_id < rp2.player_id
     and rp1.holes_completed = rp2.holes_completed
    join scoped s on s.round_id = rp1.round_id
  )
  select
    player_a_id,
    player_b_id,
    count(*)::int as matches_played,
    count(*) filter (where strokes_a < strokes_b)::int as player_a_wins,
    count(*) filter (where strokes_b < strokes_a)::int as player_b_wins,
    count(*) filter (where strokes_a = strokes_b)::int as ties,
    round(avg((strokes_b - strokes_a)::numeric), 1) as avg_stroke_diff
  from pairs
  group by player_a_id, player_b_id
  order by matches_played desc;
$$;

-- -----------------------------------------------------------------------------
-- 8. Validation du changement de mot de passe obligatoire & code d'invitation
-- -----------------------------------------------------------------------------
create or replace function public.complete_first_password_change()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Utilisateur non authentifié' using errcode = '42501';
  end if;

  update public.players
  set
    must_change_password = false,
    updated_at = now()
  where auth_user_id = (select auth.uid());
end;
$$;

create or replace function public.join_group_by_invite_code(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
  v_group_id uuid;
begin
  v_player_id := private.current_player_id();
  if v_player_id is null then
    raise exception 'Profil joueur introuvable' using errcode = '42501';
  end if;

  select id into v_group_id
  from public.groups
  where upper(invite_code) = upper(trim(p_invite_code));

  if v_group_id is null then
    raise exception 'Code d''invitation invalide';
  end if;

  insert into public.group_members (group_id, player_id, role)
  values (v_group_id, v_player_id, 'member')
  on conflict (group_id, player_id) do nothing;

  perform public.recompute_group_stats(v_group_id);

  return v_group_id;
end;
$$;

-- Droits d'exécution explicites (authenticated & service_role uniquement)
revoke all on function public.recompute_player_handicap(uuid, uuid, int) from public;
revoke all on function public.recompute_group_stats(uuid) from public;
revoke all on function public.finalize_round_outcomes(uuid) from public;
revoke all on function public.get_season_titles(uuid, int) from public;
revoke all on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) from public;
revoke all on function public.get_head_to_head_duels(uuid, int) from public;
revoke all on function public.complete_first_password_change() from public;
revoke all on function public.join_group_by_invite_code(text) from public;

grant execute on function public.recompute_player_handicap(uuid, uuid, int) to authenticated, service_role;
grant execute on function public.recompute_group_stats(uuid) to authenticated, service_role;
grant execute on function public.finalize_round_outcomes(uuid) to authenticated, service_role;
grant execute on function public.get_season_titles(uuid, int) to authenticated, service_role;
grant execute on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) to authenticated, service_role;
grant execute on function public.get_head_to_head_duels(uuid, int) to authenticated, service_role;
grant execute on function public.complete_first_password_change() to authenticated, service_role;
grant execute on function public.join_group_by_invite_code(text) to authenticated, service_role;
