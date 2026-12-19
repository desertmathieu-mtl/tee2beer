-- =============================================================================
-- Tee2Beer — 0007_course_geo_fields.sql
-- Ajoute address et website_url à public.courses (city, latitude, longitude déjà présents).
-- =============================================================================

alter table public.courses
  add column if not exists address text,
  add column if not exists website_url text;
