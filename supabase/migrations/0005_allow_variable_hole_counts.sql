-- =============================================================================
-- Tee2Beer — 0005_allow_variable_hole_counts.sql
-- Autorise les parcours à nombre de trous variable (ex. 10T Golf TAO, 11T Express).
-- =============================================================================

alter table public.courses drop constraint if exists courses_hole_count_check;
alter table public.courses add constraint courses_hole_count_check check (hole_count between 1 and 18);

alter table public.courses drop constraint if exists courses_par_total_check;
alter table public.courses add constraint courses_par_total_check check (par_total between 18 and 90);
