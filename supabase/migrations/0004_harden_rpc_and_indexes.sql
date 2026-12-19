-- =============================================================================
-- Tee2Beer — 0004_harden_rpc_and_indexes.sql
-- Révoque explicitement l'accès anon aux RPC SECURITY DEFINER et indexe toutes
-- les clés étrangères restantes (audit Supabase Advisors).
-- =============================================================================

revoke execute on function public.recompute_player_handicap(uuid, uuid, int) from anon, public;
revoke execute on function public.recompute_group_stats(uuid) from anon, public;
revoke execute on function public.finalize_round_outcomes(uuid) from anon, public;
revoke execute on function public.get_season_titles(uuid, int) from anon, public;
revoke execute on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) from anon, public;
revoke execute on function public.get_head_to_head_duels(uuid, int) from anon, public;
revoke execute on function public.complete_first_password_change() from anon, public;
revoke execute on function public.join_group_by_invite_code(text) from anon, public;

grant execute on function public.recompute_player_handicap(uuid, uuid, int) to authenticated, service_role;
grant execute on function public.recompute_group_stats(uuid) to authenticated, service_role;
grant execute on function public.finalize_round_outcomes(uuid) to authenticated, service_role;
grant execute on function public.get_season_titles(uuid, int) to authenticated, service_role;
grant execute on function public.save_round_with_scores(uuid, uuid, date, smallint, jsonb) to authenticated, service_role;
grant execute on function public.get_head_to_head_duels(uuid, int) to authenticated, service_role;
grant execute on function public.complete_first_password_change() to authenticated, service_role;
grant execute on function public.join_group_by_invite_code(text) to authenticated, service_role;

create index if not exists idx_course_reviews_course_id on public.course_reviews (course_id);
create index if not exists idx_groups_created_by on public.groups (created_by);
create index if not exists idx_player_stats_player_id on public.player_stats (player_id);
create index if not exists idx_rounds_stroke_winner_id on public.rounds (stroke_winner_id);
create index if not exists idx_rounds_hole_play_winner_id on public.rounds (hole_play_winner_id);
create index if not exists idx_rounds_remontada_player_id on public.rounds (remontada_player_id);
create index if not exists idx_rounds_house_of_cards_player_id on public.rounds (house_of_cards_player_id);
