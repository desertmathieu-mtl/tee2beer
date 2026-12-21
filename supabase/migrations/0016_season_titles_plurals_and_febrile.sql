-- =============================================================================
-- Tee2Beer — Migration 0016 : Pluriels dynamiques (> 1) & intitulé Fébrile
-- =============================================================================
-- Met à jour `public.get_season_titles` afin que :
--   1. Aucun pluriel entre parenthèses (`victoire(s)`, `titre(s)`, `remontada(s)`, etc.)
--      ne soit renvoyé : le pluriel est appliqué uniquement si le compteur est > 1.
--   2. L'ancien intitulé « Architecte de Château de carte » / « château(x) » soit remplacé
--      par « Fébrile de la saison » et « × Fébrile » (et les autres titres renommés alignés).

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
  -- 1. Champion Stroke Play ↔ Cuillère en bois
  select
    'stroke'::text,
    'Champion Stroke Play'::text,
    (select player_id from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    (select stroke_wins || case when stroke_wins > 1 then ' victoires' else ' victoire' end from badge_totals where stroke_wins > 0 order by stroke_wins desc limit 1),
    'Cuillère en bois'::text,
    (select player_id from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1),
    (select red_lanterns || case when red_lanterns > 1 then ' dernières' else ' dernière' end from badge_totals where red_lanterns > 0 order by red_lanterns desc limit 1)
  union all
  -- 2. Champion Trou par Trou (Match Play) ↔ Jour sans
  select
    'match_play'::text,
    'Champion Trou par Trou'::text,
    (select player_id from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    (select match_wins || case when match_wins > 1 then ' titres trous' else ' titre trous' end from badge_totals where match_wins > 0 order by match_wins desc limit 1),
    'Jour sans'::text,
    (select player_id from badge_totals where duel_losses > 0 order by duel_losses desc limit 1),
    (select duel_losses || ' revers' from badge_totals where duel_losses > 0 order by duel_losses desc limit 1)
  union all
  -- 3. Roi de la Remontada ↔ Fébrile de la saison
  select
    'remontada'::text,
    'Roi de la Remontada'::text,
    (select player_id from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    (select remontadas || case when remontadas > 1 then ' remontadas' else ' remontada' end from badge_totals where remontadas > 0 order by remontadas desc limit 1),
    'Fébrile de la saison'::text,
    (select player_id from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1),
    (select house_of_cards || '× Fébrile' from badge_totals where house_of_cards > 0 order by house_of_cards desc limit 1)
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
  -- 8. Machine à par ↔ Trou noir
  select
    'precision'::text,
    'Machine à par'::text,
    (select player_id from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    (select pars_or_better || case when pars_or_better > 1 then ' pars & mieux' else ' par & mieux' end from hole_totals where pars_or_better > 0 order by pars_or_better desc limit 1),
    'Trou noir'::text,
    (select player_id from hole_totals where big_scores > 0 order by big_scores desc limit 1),
    (select big_scores || case when big_scores > 1 then ' doubles+' else ' double+' end from hole_totals where big_scores > 0 order by big_scores desc limit 1)
  union all
  -- 9. Métronome de la saison ↔ Yo-Yo de la saison
  select
    'regularity'::text,
    'Métronome de la saison'::text,
    (select player_id from hole_totals order by volatility asc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility asc limit 1),
    'Yo-Yo de la saison'::text,
    (select player_id from hole_totals order by volatility desc limit 1),
    (select 'σ ' || volatility from hole_totals order by volatility desc limit 1)
  union all
  -- 10. Pilier du Clubhouse ↔ Fantôme de la saison
  select
    'clubhouse'::text,
    'Pilier du Clubhouse'::text,
    (select p.player_id from participation p order by (p.played_count + p.beer_reviews_count) desc, p.played_count desc limit 1),
    (select p.played_count || case when p.played_count > 1 then ' parties • ' else ' partie • ' end || p.beer_reviews_count || ' avis bière' from participation p order by (p.played_count + p.beer_reviews_count) desc, p.played_count desc limit 1),
    'Fantôme de la saison'::text,
    (select p.player_id from participation p order by p.played_count asc, p.beer_reviews_count asc limit 1),
    (select round((p.played_count / tr.cnt) * 100) || '% présence' from participation p, total_rounds tr order by p.played_count asc, p.beer_reviews_count asc limit 1);
$$;

revoke execute on function public.get_season_titles(uuid, int) from anon, public;
grant execute on function public.get_season_titles(uuid, int) to authenticated, service_role;
