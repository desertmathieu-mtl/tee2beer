-- =============================================================================
-- Tee2Beer — 0006_fix_finalize_round_outcomes.sql
-- Corrige les agrégats GROUP BY dans les bornes Stroke/Match Play et supporte
-- les parties 9 trous du retour (#10..#18) dans le calcul Remontada.
-- =============================================================================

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

  delete from public.round_badges where round_id = p_round_id;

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
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      select p_round_id, rp.player_id, 'stroke_winner', 'bonus', jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
      from public.round_players rp where rp.round_id = p_round_id and rp.player_id = v_stroke_winner_id
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_red_lantern_id is not null then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      select p_round_id, rp.player_id, 'red_lantern', 'malus', jsonb_build_object('total_strokes', rp.total_strokes, 'equiv_18', rp.equiv_18)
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
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_hole_play_winner_id, 'match_play_king', 'bonus', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_duel_victim_id is not null and v_duel_victim_id <> coalesce(v_hole_play_winner_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_duel_victim_id, 'duel_victim', 'malus', '{}'::jsonb)
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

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
        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (p_round_id, v_remontada_id, 'remontada', 'bonus', jsonb_build_object('deficit_overcome', v_peak_lead, 'at_hole', v_peak_hole))
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (p_round_id, v_house_of_cards_id, 'house_of_cards', 'malus', jsonb_build_object('lost_lead', v_peak_lead, 'at_hole', v_peak_hole))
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
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_sniper_id, 'sniper', 'bonus', jsonb_build_object('pars_or_better', v_sniper_count))
      on conflict (round_id, player_id, badge_code) do nothing;
    end if;

    if v_lumberjack_id is not null and v_lumberjack_id <> coalesce(v_sniper_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
      values (p_round_id, v_lumberjack_id, 'lumberjack', 'malus', jsonb_build_object('big_scores', v_lumberjack_count))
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
        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (p_round_id, v_metronome_id, 'metronome', 'bonus', jsonb_build_object('std_dev', v_metronome_std))
        on conflict (round_id, player_id, badge_code) do nothing;

        insert into public.round_badges (round_id, player_id, badge_code, polarity, meta_json)
        values (p_round_id, v_rollercoaster_id, 'rollercoaster', 'malus', jsonb_build_object('std_dev', v_rollercoaster_std))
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

revoke execute on function public.finalize_round_outcomes(uuid) from anon, public;
grant execute on function public.finalize_round_outcomes(uuid) to authenticated, service_role;
