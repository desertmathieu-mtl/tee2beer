-- =============================================================================
-- Tee2Beer — Migration 0017 : Micro-RPC d'empreintes de synchronisation cache
-- =============================================================================
-- Permet au client (IndexedDB + Stale-While-Revalidate) de vérifier en 1 seule
-- requête (~260 octets) si des données ont changé par bloc (profil/groupes,
-- membres, parcours/trous, avis/wishlist, parties/stats) avant de ne recharger
-- que les blocs réellement modifiés.

create or replace function public.get_group_sync_versions(
  p_group_id uuid
)
returns table (
  user_groups_version text,
  members_version text,
  courses_version text,
  reviews_version text,
  rounds_version text
)
language sql
stable
security definer
set search_path = ''
as $$
  with auth_guard as (
    select 1
    where (select auth.uid()) is null
       or private.is_group_member(p_group_id)
  ),
  self_player as (
    select p.id, p.display_name, p.must_change_password, p.club_distances, p.avatar_config, p.updated_at
    from public.players p, auth_guard
    where p.auth_user_id = (select auth.uid())
    limit 1
  )
  select
    -- 1. Profil courant + liste des groupes de l'utilisateur
    coalesce(
      (
        select
          coalesce(sp.id::text, 'none')
          || ':' || coalesce(sp.updated_at::text, '0')
          || ':' || md5(
            coalesce(sp.display_name, '')
            || '|' || coalesce(sp.must_change_password::text, '')
            || '|' || coalesce(sp.avatar_config::text, '')
            || '|' || coalesce(sp.club_distances::text, '')
            || '|' || coalesce((
              select string_agg(g.id::text || ':' || g.name || ':' || g.invite_code, ',' order by g.id)
              from public.group_members gm
              join public.groups g on g.id = gm.group_id
              where gm.player_id = sp.id
            ), '')
          )
        from self_player sp
      ),
      'anon'
    )::text as user_groups_version,

    -- 2. Membres du groupe actif (rôles, noms, avatars, distances de clubs)
    (
      select
        count(*)::text
        || ':' || coalesce(max(gm.joined_at)::text, '0')
        || ':' || coalesce(max(p.updated_at)::text, '0')
        || ':' || md5(
          coalesce(
            string_agg(
              p.id::text
              || ':' || p.display_name
              || ':' || gm.role
              || ':' || coalesce(p.avatar_config::text, '')
              || ':' || coalesce(p.club_distances::text, ''),
              '|' order by p.id
            ),
            ''
          )
        )
      from public.group_members gm
      join public.players p on p.id = gm.player_id
      cross join auth_guard
      where gm.group_id = p_group_id
    )::text as members_version,

    -- 3. Parcours publics + trous
    (
      select
        count(*)::text
        || ':' || coalesce(max(c.created_at)::text, '0')
        || ':' || (select count(*)::text from public.holes)
        || ':' || md5(
          coalesce(
            string_agg(
              c.id::text
              || ':' || c.name
              || ':' || coalesce(c.latitude::text, '')
              || ':' || coalesce(c.longitude::text, '')
              || ':' || coalesce(c.address, '')
              || ':' || coalesce(c.city, '')
              || ':' || coalesce(c.website_url, ''),
              '|' order by c.id
            ),
            ''
          )
        )
      from public.courses c
      cross join auth_guard
    )::text as courses_version,

    -- 4. Avis parcours + liste "À faire" + votes
    (
      select
        coalesce((
          select count(*)::text || ':' || coalesce(max(cr.updated_at)::text, '0')
          from public.course_reviews cr
          where cr.group_id = p_group_id
        ), '0:0')
        || '|' || coalesce((
          select count(*)::text || ':' || coalesce(max(w.created_at)::text, '0')
          from public.group_course_wishlist w
          where w.group_id = p_group_id
        ), '0:0')
        || '|' || coalesce((
          select count(*)::text || ':' || coalesce(max(v.created_at)::text, '0')
          from public.group_course_wishlist_votes v
          where v.group_id = p_group_id
        ), '0:0')
      from auth_guard
    )::text as reviews_version,

    -- 5. Parties, badges de match et statistiques agrégées du groupe
    (
      select
        coalesce((
          select count(*)::text
            || ':' || coalesce(max(r.updated_at)::text, '0')
            || ':' || coalesce(max(r.created_at)::text, '0')
          from public.rounds r
          where r.group_id = p_group_id
        ), '0:0:0')
        || '|' || coalesce((
          select count(*)::text || ':' || coalesce(max(rb.created_at)::text, '0')
          from public.round_badges rb
          join public.rounds r on r.id = rb.round_id
          where r.group_id = p_group_id
        ), '0:0')
        || '|' || coalesce((
          select count(*)::text || ':' || coalesce(max(ps.updated_at)::text, '0')
          from public.player_stats ps
          where ps.group_id = p_group_id
        ), '0:0')
      from auth_guard
    )::text as rounds_version;
$$;

revoke execute on function public.get_group_sync_versions(uuid) from anon, public;
grant execute on function public.get_group_sync_versions(uuid) to authenticated, service_role;
