-- =============================================================================
-- Tee2Beer — 0002_rpc_stats.sql
-- Calculs métier exclusivement côté serveur :
--   • Équivalent 18 trous & Différentiel WHS (exact ou estimé)
--   • Index WHS (paliers standards sur les 20 dernières parties, plafond 54.0)
--   • Vainqueur Stroke Play & Vainqueur Trou par Trou (Match Play)
--   • Badges automatiques Remontada & Château de carte (>= 5 coups d'avance à t < N)
--   • Duels face-à-face & sauvegarde idempotente de partie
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
-- 2. Recalcul complet des statistiques d'un groupe (saison 0 = cumul + chaque année)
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
begin
  -- Vérification d'appartenance (sauf appel service_role / postgres)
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
  where group_id = p_group_id;

  foreach v_season in array v_seasons loop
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
    with scoped_rounds as (
      select r.*
      from public.rounds r
      where r.group_id = p_group_id
        and (v_season = 0 or extract(year from r.played_on)::int = v_season)
    ),
    member_players as (
      select gm.player_id
      from public.group_members gm
      where gm.group_id = p_group_id
      union
      select distinct rp.player_id
      from public.round_players rp
      join scoped_rounds sr on sr.id = rp.round_id
    ),
    recent_20 as (
      select
        rp.player_id,
        rp.score_differential,
        rp.is_whs_exact,
        row_number() over (
          partition by rp.player_id
          order by sr.played_on desc, sr.created_at desc, sr.id desc
        ) as rn
      from public.round_players rp
      join scoped_rounds sr on sr.id = rp.round_id
    ),
    whs_calc as (
      select
        player_id,
        private.compute_whs_index(
          array_agg(score_differential order by rn asc)
        ) as handicap_index,
        coalesce(bool_or(not is_whs_exact), true) as handicap_is_estimated
      from recent_20
      where rn <= 20
      group by player_id
    ),
    perf as (
      select
        rp.player_id,
        count(*)::int as rounds_played,
        round(avg(rp.equiv_18), 2) as avg_equiv_18,
        min(rp.equiv_18) as best_equiv_18
      from public.round_players rp
      join scoped_rounds sr on sr.id = rp.round_id
      group by rp.player_id
    ),
    awards as (
      select
        mp.player_id,
        count(*) filter (where sr.stroke_winner_id = mp.player_id)::int as stroke_wins,
        count(*) filter (where sr.hole_play_winner_id = mp.player_id)::int as hole_play_wins,
        count(*) filter (where sr.remontada_player_id = mp.player_id)::int as remontada_count,
        count(*) filter (where sr.house_of_cards_player_id = mp.player_id)::int as house_of_cards_count
      from member_players mp
      left join scoped_rounds sr on true
      group by mp.player_id
    )
    select
      p_group_id,
      mp.player_id,
      v_season,
      coalesce(perf.rounds_played, 0),
      perf.avg_equiv_18,
      perf.best_equiv_18,
      coalesce(awards.stroke_wins, 0),
      coalesce(awards.hole_play_wins, 0),
      coalesce(awards.remontada_count, 0),
      coalesce(awards.house_of_cards_count, 0),
      whs_calc.handicap_index,
      coalesce(whs_calc.handicap_is_estimated, true),
      now()
    from member_players mp
    left join perf on perf.player_id = mp.player_id
    left join awards on awards.player_id = mp.player_id
    left join whs_calc on whs_calc.player_id = mp.player_id
    where v_season = 0 or coalesce(perf.rounds_played, 0) > 0;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Finalisation d'une partie : round_players, vainqueurs, badges & stats groupe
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
  v_stroke_winner_id uuid;
  v_hole_play_winner_id uuid;
  v_remontada_id uuid;
  v_house_of_cards_id uuid;
  v_player_count int;
begin
  select * into v_round from public.rounds where id = p_round_id;
  if not found then
    raise exception 'Partie introuvable: %', p_round_id;
  end if;

  if (select auth.uid()) is not null and not private.is_group_member(v_round.group_id) then
    raise exception 'Accès refusé à cette partie' using errcode = '42501';
  end if;

  select * into v_course from public.courses where id = v_round.course_id;

  -- Recalcul idempotent de round_players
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
    round((sum(rs.strokes)::numeric * 18.0) / count(*), 2) as equiv_18,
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

  select count(*), coalesce(max(holes_completed), 0)
  into v_player_count, v_max_hole
  from public.round_players
  where round_id = p_round_id;

  -- Vainqueur Stroke Play (uniquement si >= 2 joueurs et minimum unique sur le nb max de trous)
  if v_player_count >= 2 then
    with full_players as (
      select player_id, total_strokes
      from public.round_players
      where round_id = p_round_id
        and holes_completed = v_max_hole
    ),
    min_score as (
      select min(total_strokes) as best_strokes from full_players
    )
    select
      case when count(*) = 1 then min(fp.player_id::text)::uuid else null end
    into v_stroke_winner_id
    from full_players fp, min_score ms
    where fp.total_strokes = ms.best_strokes;

    -- Vainqueur Trou par Trou (Match Play) : seul meilleur score sur le plus de trous
    with hole_min as (
      select
        hole_number,
        min(strokes) as best_strokes,
        count(*) as players_on_hole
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
      select winner_id as player_id, count(*)::int as holes_won
      from hole_solo_winners
      where winner_id is not null
      group by winner_id
    ),
    top_tally as (
      select max(holes_won) as max_won from tally
    )
    select
      case when count(*) = 1 then min(t.player_id::text)::uuid else null end
    into v_hole_play_winner_id
    from tally t, top_tally tt
    where t.holes_won = tt.max_won;

    -- Badges Remontada & Château de carte :
    -- Un joueur != vainqueur Stroke Play mène d'au moins 5 coups à un trou intermédiaire t < N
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
      select player_id
      into v_house_of_cards_id
      from leads
      where lead_margin >= 5
      order by lead_margin desc, hole_number desc
      limit 1;

      if v_house_of_cards_id is not null then
        v_remontada_id := v_stroke_winner_id;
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
-- 4. Sauvegarde idempotente d'une partie + scores + finalisation atomique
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
-- 5. Duels face-à-face calculés exclusivement côté serveur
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
-- 6. Validation du changement de mot de passe obligatoire (1re connexion)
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

-- -----------------------------------------------------------------------------
-- 7. Rejoindre un groupe via code d'invitation
-- -----------------------------------------------------------------------------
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

-- Droits d'exécution réservés aux utilisateurs authentifiés (pas à anon)
revoke all on function public.recompute_group_stats(uuid) from public;
revoke all on function public.finalize_round_outcomes(uuid) from public;
revoke all on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) from public;
revoke all on function public.get_head_to_head_duels(uuid, int) from public;
revoke all on function public.complete_first_password_change() from public;
revoke all on function public.join_group_by_invite_code(text) from public;

grant execute on function public.recompute_group_stats(uuid) to authenticated;
grant execute on function public.finalize_round_outcomes(uuid) to authenticated;
grant execute on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) to authenticated;
grant execute on function public.get_head_to_head_duels(uuid, int) to authenticated;
grant execute on function public.complete_first_password_change() to authenticated;
grant execute on function public.join_group_by_invite_code(text) to authenticated;
