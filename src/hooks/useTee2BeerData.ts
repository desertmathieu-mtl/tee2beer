import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  Course,
  CourseReview,
  Group,
  GroupMember,
  HeadToHeadDuel,
  Hole,
  PlayAgain,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
  SeasonTitle,
} from '../lib/database.types';
import {
  DEMO_COURSES,
  DEMO_DUELS,
  DEMO_GROUP,
  DEMO_HOLES,
  DEMO_MEMBERS,
  DEMO_PLAYERS,
  DEMO_PLAYER_STATS,
  DEMO_REVIEWS,
  DEMO_ROUNDS,
  DEMO_ROUND_BADGES,
  DEMO_ROUND_PLAYERS,
  DEMO_ROUND_SCORES,
  DEMO_SEASON_TITLES,
} from '../lib/demoData';

export interface SaveRoundPayload {
  courseId: string;
  playedOn: string;
  holesPlayed: number;
  scores: Array<{
    player_id: string;
    hole_number: number;
    par: number;
    strokes: number;
  }>;
}

export interface UpsertReviewPayload {
  course_id: string;
  price_per_person: number | null;
  accessibility: number | null;
  course_quality: number | null;
  greens_quality: number | null;
  difficulty: number | null;
  practice_rating: number | null;
  location_rating: number | null;
  value_rating: number | null;
  beer_rating: number | null;
  play_again: PlayAgain;
  comment: string | null;
}

export interface CreateCoursePayload {
  name: string;
  hole_count: number;
  par_total: number;
  course_rating?: number | null;
  slope_rating?: number | null;
  address?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  website_url?: string | null;
  holes: Array<{
    hole_number: number;
    par: number;
    distance_yards: number | null;
    stroke_index: number | null;
  }>;
}

export interface UpdateCourseGeoPayload {
  latitude: number;
  longitude: number;
  address?: string | null;
  city?: string | null;
  website_url?: string | null;
}

export function useTee2BeerData(session: Session | null, isDemo: boolean) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundPlayers, setRoundPlayers] = useState<RoundPlayer[]>([]);
  const [roundScores, setRoundScores] = useState<RoundScore[]>([]);
  const [roundBadges, setRoundBadges] = useState<RoundBadge[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [duelsBySeason, setDuelsBySeason] = useState<Record<number, HeadToHeadDuel[]>>({});
  const [seasonTitlesByYear, setSeasonTitlesByYear] = useState<Record<number, SeasonTitle[]>>({});

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? groups[0] ?? null,
    [groups, activeGroupId]
  );

  const playersById = useMemo(() => {
    const map: Record<string, Player> = {};
    for (const m of members) {
      if (m.player) map[m.player.id] = m.player;
    }
    if (currentPlayer) map[currentPlayer.id] = currentPlayer;
    return map;
  }, [members, currentPlayer]);

  const coursesById = useMemo(() => {
    const map: Record<string, Course> = {};
    for (const c of courses) map[c.id] = c;
    return map;
  }, [courses]);

  const loadSeasonDerived = useCallback(
    async (groupId: string, seasonYear: number) => {
      if (isDemo) {
        setDuelsBySeason((prev) => ({ ...prev, [seasonYear]: DEMO_DUELS }));
        setSeasonTitlesByYear((prev) => ({ ...prev, [seasonYear]: DEMO_SEASON_TITLES }));
        return;
      }
      if (!supabase) return;

      const [duelsRes, titlesRes] = await Promise.all([
        supabase.rpc('get_head_to_head_duels', {
          p_group_id: groupId,
          p_season_year: seasonYear,
        }),
        supabase.rpc('get_season_titles', {
          p_group_id: groupId,
          p_season_year: seasonYear,
        }),
      ]);

      if (!duelsRes.error && Array.isArray(duelsRes.data)) {
        setDuelsBySeason((prev) => ({
          ...prev,
          [seasonYear]: duelsRes.data as HeadToHeadDuel[],
        }));
      }
      if (!titlesRes.error && Array.isArray(titlesRes.data)) {
        setSeasonTitlesByYear((prev) => ({
          ...prev,
          [seasonYear]: titlesRes.data as SeasonTitle[],
        }));
      }
    },
    [isDemo]
  );

  const refresh = useCallback(async () => {
    if (isDemo) {
      setCurrentPlayer((prev) => prev ?? DEMO_PLAYERS[0]);
      setGroups([DEMO_GROUP]);
      setActiveGroupId((prev) => prev ?? DEMO_GROUP.id);
      setMembers(DEMO_MEMBERS);
      setCourses(DEMO_COURSES);
      setHoles(DEMO_HOLES);
      setReviews(DEMO_REVIEWS);
      setRounds(DEMO_ROUNDS);
      setRoundPlayers(DEMO_ROUND_PLAYERS);
      setRoundScores(DEMO_ROUND_SCORES);
      setRoundBadges(DEMO_ROUND_BADGES);
      setPlayerStats(DEMO_PLAYER_STATS);
      setDuelsBySeason({ 0: DEMO_DUELS, 2026: DEMO_DUELS.slice(0, 4), 2025: DEMO_DUELS.slice(1, 2) });
      setSeasonTitlesByYear({ 0: DEMO_SEASON_TITLES, 2026: DEMO_SEASON_TITLES, 2025: DEMO_SEASON_TITLES });
      setError(null);
      return;
    }

    if (!supabase || !session?.user) {
      setCurrentPlayer(null);
      setGroups([]);
      setMembers([]);
      setRounds([]);
      setRoundBadges([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let { data: playerRow, error: playerErr } = await supabase
        .from('players')
        .select('*')
        .eq('auth_user_id', session.user.id)
        .maybeSingle();

      if (playerErr) throw playerErr;

      // Fallback si auth_user_id n'est pas encore lié mais que l'email correspond
      if (!playerRow && session.user.email) {
        const byEmail = await supabase
          .from('players')
          .select('*')
          .ilike('email', session.user.email)
          .maybeSingle();
        if (!byEmail.error && byEmail.data) {
          playerRow = byEmail.data;
        }
      }

      if (!playerRow) {
        throw new Error(
          `Aucun profil joueur lié à ${session.user.email ?? 'ce compte'} (auth_user_id: ${session.user.id}). Vérifie public.players.auth_user_id et les politiques RLS dans Supabase.`
        );
      }
      setCurrentPlayer(playerRow as Player);

      const { data: membershipRows, error: memErr } = await supabase
        .from('group_members')
        .select('group_id, role, groups(*)')
        .eq('player_id', playerRow.id);

      if (memErr) throw memErr;

      const userGroups: Group[] = (membershipRows ?? [])
        .map((row) => (row as unknown as { groups: Group | null }).groups)
        .filter((g): g is Group => Boolean(g));

      setGroups(userGroups);
      const targetGroupId =
        activeGroupId && userGroups.some((g) => g.id === activeGroupId)
          ? activeGroupId
          : userGroups[0]?.id ?? null;
      setActiveGroupId(targetGroupId);

      if (!targetGroupId) {
        setMembers([]);
        setRounds([]);
        setRoundPlayers([]);
        setRoundScores([]);
        setRoundBadges([]);
        setPlayerStats([]);
        setReviews([]);
        return;
      }

      const [
        membersRes,
        coursesRes,
        holesRes,
        reviewsRes,
        roundsRes,
        statsRes,
      ] = await Promise.all([
        supabase
          .from('group_members')
          .select('group_id, player_id, role, joined_at, player:players(*)')
          .eq('group_id', targetGroupId),
        supabase.from('courses').select('*').order('name', { ascending: true }),
        supabase.from('holes').select('*').order('hole_number', { ascending: true }),
        supabase.from('course_reviews').select('*').eq('group_id', targetGroupId),
        supabase
          .from('rounds')
          .select('*')
          .eq('group_id', targetGroupId)
          .order('played_on', { ascending: false }),
        supabase.from('player_stats').select('*').eq('group_id', targetGroupId),
      ]);

      if (membersRes.error) throw membersRes.error;
      if (coursesRes.error) throw coursesRes.error;
      if (holesRes.error) throw holesRes.error;
      if (reviewsRes.error) throw reviewsRes.error;
      if (roundsRes.error) throw roundsRes.error;
      if (statsRes.error) throw statsRes.error;

      setMembers((membersRes.data ?? []) as unknown as GroupMember[]);
      setCourses((coursesRes.data ?? []) as Course[]);
      setHoles((holesRes.data ?? []) as Hole[]);
      setReviews((reviewsRes.data ?? []) as CourseReview[]);

      const loadedRounds = (roundsRes.data ?? []) as Round[];
      setRounds(loadedRounds);
      setPlayerStats((statsRes.data ?? []) as PlayerStat[]);

      const roundIds = loadedRounds.map((r) => r.id);
      if (roundIds.length > 0) {
        const [rpRes, rsRes, rbRes] = await Promise.all([
          supabase.from('round_players').select('*').in('round_id', roundIds),
          supabase
            .from('round_scores')
            .select('*')
            .in('round_id', roundIds)
            .order('hole_number', { ascending: true }),
          supabase.from('round_badges').select('*').in('round_id', roundIds),
        ]);
        if (rpRes.error) throw rpRes.error;
        if (rsRes.error) throw rsRes.error;
        setRoundPlayers((rpRes.data ?? []) as RoundPlayer[]);
        setRoundScores((rsRes.data ?? []) as RoundScore[]);
        // Tolère l'absence éventuelle de round_badges sur une ancienne base
        setRoundBadges(!rbRes.error ? ((rbRes.data ?? []) as RoundBadge[]) : []);
      } else {
        setRoundPlayers([]);
        setRoundScores([]);
        setRoundBadges([]);
      }

      await loadSeasonDerived(targetGroupId, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement Supabase.');
    } finally {
      setLoading(false);
    }
  }, [isDemo, session, activeGroupId, loadSeasonDerived]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveRound = useCallback(
    async (payload: SaveRoundPayload): Promise<string> => {
      if (!activeGroup) throw new Error('Aucun groupe actif.');

      if (isDemo) {
        const existing = rounds.find(
          (r) =>
            r.group_id === activeGroup.id &&
            r.course_id === payload.courseId &&
            r.played_on === payload.playedOn
        );
        const roundId = existing?.id ?? `r-demo-${Date.now()}`;
        const nextRound: Round = {
          id: roundId,
          group_id: activeGroup.id,
          course_id: payload.courseId,
          played_on: payload.playedOn,
          holes_played: payload.holesPlayed,
          stroke_winner_id: null,
          hole_play_winner_id: null,
          remontada_player_id: null,
          house_of_cards_player_id: null,
        };

        const byPlayer = new Map<string, typeof payload.scores>();
        for (const s of payload.scores) {
          const list = byPlayer.get(s.player_id) ?? [];
          list.push(s);
          byPlayer.set(s.player_id, list);
        }

        const course = coursesById[payload.courseId];
        const nextRp: RoundPlayer[] = [];
        for (const [playerId, list] of byPlayer.entries()) {
          const total = list.reduce((a, b) => a + b.strokes, 0);
          const parTotal = list.reduce((a, b) => a + b.par, 0);
          const hc = list.length;
          const equiv18 = Number(((total * 18) / hc).toFixed(1));
          const isExact = Boolean(
            course?.course_rating && course?.slope_rating && hc >= course.hole_count
          );
          const diff = isExact
            ? Number((((total - course!.course_rating!) * 113) / course!.slope_rating!).toFixed(1))
            : Number((((total - parTotal) * 18) / hc).toFixed(1));
          nextRp.push({
            round_id: roundId,
            player_id: playerId,
            holes_completed: hc,
            total_strokes: total,
            par_total: parTotal,
            equiv_18: equiv18,
            score_differential: diff,
            is_whs_exact: isExact,
          });
        }

        const nextBadges: RoundBadge[] = [];
        if (nextRp.length >= 2) {
          const sorted = [...nextRp].sort((a, b) => a.total_strokes - b.total_strokes);
          if (sorted[0].total_strokes < sorted[1].total_strokes) {
            nextRound.stroke_winner_id = sorted[0].player_id;
            nextBadges.push({
              id: `rb-demo-sw-${roundId}`,
              round_id: roundId,
              player_id: sorted[0].player_id,
              badge_code: 'stroke_winner',
              polarity: 'bonus',
            });
          }
          const last = sorted[sorted.length - 1];
          if (last.total_strokes > sorted[0].total_strokes) {
            nextBadges.push({
              id: `rb-demo-rl-${roundId}`,
              round_id: roundId,
              player_id: last.player_id,
              badge_code: 'red_lantern',
              polarity: 'malus',
            });
          }
        }

        setRounds((prev) =>
          [nextRound, ...prev.filter((r) => r.id !== roundId)].sort((a, b) =>
            b.played_on.localeCompare(a.played_on)
          )
        );
        setRoundPlayers((prev) => [...prev.filter((rp) => rp.round_id !== roundId), ...nextRp]);
        setRoundBadges((prev) => [...prev.filter((rb) => rb.round_id !== roundId), ...nextBadges]);
        setRoundScores((prev) => [
          ...prev.filter((rs) => rs.round_id !== roundId),
          ...payload.scores.map((s) => ({ ...s, round_id: roundId })),
        ]);
        return roundId;
      }

      if (!supabase) throw new Error('Supabase non configuré.');

      const rpcRes = await supabase.rpc('save_round_with_scores', {
        p_group_id: activeGroup.id,
        p_course_id: payload.courseId,
        p_played_on: payload.playedOn,
        p_holes_played: payload.holesPlayed,
        p_scores: payload.scores,
      });

      if (!rpcRes.error && rpcRes.data) {
        await refresh();
        return rpcRes.data as string;
      }

      const { data: roundRow, error: roundErr } = await supabase
        .from('rounds')
        .upsert(
          {
            group_id: activeGroup.id,
            course_id: payload.courseId,
            played_on: payload.playedOn,
            holes_played: payload.holesPlayed,
          },
          { onConflict: 'group_id,course_id,played_on' }
        )
        .select('id')
        .single();

      if (roundErr) throw roundErr;
      const roundId = roundRow.id as string;

      const { error: delErr } = await supabase
        .from('round_scores')
        .delete()
        .eq('round_id', roundId);
      if (delErr) throw delErr;

      if (payload.scores.length > 0) {
        const { error: insErr } = await supabase.from('round_scores').insert(
          payload.scores.map((s) => ({
            round_id: roundId,
            player_id: s.player_id,
            hole_number: s.hole_number,
            par: s.par,
            strokes: s.strokes,
          }))
        );
        if (insErr) throw insErr;
      }

      const { error: finErr } = await supabase.rpc('finalize_round_outcomes', {
        p_round_id: roundId,
      });
      if (finErr) throw finErr;

      await refresh();
      return roundId;
    },
    [activeGroup, isDemo, rounds, coursesById, refresh]
  );

  const deleteRound = useCallback(
    async (roundId: string) => {
      if (!activeGroup) return;
      if (isDemo) {
        setRounds((prev) => prev.filter((r) => r.id !== roundId));
        setRoundPlayers((prev) => prev.filter((rp) => rp.round_id !== roundId));
        setRoundScores((prev) => prev.filter((rs) => rs.round_id !== roundId));
        setRoundBadges((prev) => prev.filter((rb) => rb.round_id !== roundId));
        return;
      }
      if (!supabase) return;
      const { error: delErr } = await supabase.from('rounds').delete().eq('id', roundId);
      if (delErr) throw delErr;
      await supabase.rpc('recompute_group_stats', { p_group_id: activeGroup.id });
      await refresh();
    },
    [activeGroup, isDemo, refresh]
  );

  const upsertReview = useCallback(
    async (payload: UpsertReviewPayload) => {
      if (!activeGroup || !currentPlayer) throw new Error('Session requise.');

      if (isDemo) {
        const reviewId = `rev-demo-${activeGroup.id}-${payload.course_id}-${currentPlayer.id}`;
        const next: CourseReview = {
          id: reviewId,
          group_id: activeGroup.id,
          player_id: currentPlayer.id,
          ...payload,
          updated_at: new Date().toISOString(),
        };
        setReviews((prev) => [
          ...prev.filter(
            (r) =>
              !(
                r.group_id === activeGroup.id &&
                r.course_id === payload.course_id &&
                r.player_id === currentPlayer.id
              )
          ),
          next,
        ]);
        return;
      }

      if (!supabase) throw new Error('Supabase non configuré.');

      const { error: revErr } = await supabase.from('course_reviews').upsert(
        {
          group_id: activeGroup.id,
          player_id: currentPlayer.id,
          ...payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'group_id,course_id,player_id' }
      );
      if (revErr) throw revErr;
      await refresh();
    },
    [activeGroup, currentPlayer, isDemo, refresh]
  );

  const createCourseWithHoles = useCallback(
    async (payload: CreateCoursePayload): Promise<Course> => {
      if (isDemo) {
        const newCourse: Course = {
          id: `c-demo-${Date.now()}`,
          name: payload.name.trim(),
          hole_count: payload.hole_count,
          par_total: payload.par_total,
          course_rating: payload.course_rating ?? null,
          slope_rating: payload.slope_rating ?? null,
          latitude: payload.latitude ?? null,
          longitude: payload.longitude ?? null,
          address: payload.address ?? null,
          city: payload.city ?? null,
          website_url: payload.website_url ?? null,
        };
        const newHoles: Hole[] = payload.holes.map((h) => ({
          id: `h-${newCourse.id}-${h.hole_number}`,
          course_id: newCourse.id,
          ...h,
        }));
        setCourses((prev) => [...prev, newCourse]);
        setHoles((prev) => [...prev, ...newHoles]);
        return newCourse;
      }

      if (!supabase) throw new Error('Supabase non configuré.');

      const { data: courseRow, error: cErr } = await supabase
        .from('courses')
        .insert({
          name: payload.name.trim(),
          hole_count: payload.hole_count,
          par_total: payload.par_total,
          course_rating: payload.course_rating ?? null,
          slope_rating: payload.slope_rating ?? null,
          address: payload.address ?? null,
          city: payload.city ?? null,
          latitude: payload.latitude ?? null,
          longitude: payload.longitude ?? null,
          website_url: payload.website_url ?? null,
        })
        .select('*')
        .single();
      if (cErr) throw cErr;

      if (payload.holes.length > 0) {
        const { error: hErr } = await supabase.from('holes').insert(
          payload.holes.map((h) => ({
            course_id: courseRow.id,
            hole_number: h.hole_number,
            par: h.par,
            distance_yards: h.distance_yards,
            stroke_index: h.stroke_index,
          }))
        );
        if (hErr) throw hErr;
      }

      await refresh();
      return courseRow as Course;
    },
    [isDemo, refresh]
  );

  const updateCourseGeo = useCallback(
    async (courseId: string, payload: UpdateCourseGeoPayload): Promise<void> => {
      if (isDemo) {
        setCourses((prev) =>
          prev.map((c) =>
            c.id === courseId
              ? {
                  ...c,
                  latitude: payload.latitude,
                  longitude: payload.longitude,
                  address: payload.address ?? c.address ?? null,
                  city: payload.city ?? c.city ?? null,
                  website_url: payload.website_url ?? c.website_url ?? null,
                }
              : c
          )
        );
        return;
      }

      if (!supabase) throw new Error('Supabase non configuré.');

      const patch: Record<string, unknown> = {
        latitude: payload.latitude,
        longitude: payload.longitude,
      };
      if (payload.address !== undefined) patch.address = payload.address;
      if (payload.city !== undefined) patch.city = payload.city;
      if (payload.website_url !== undefined) patch.website_url = payload.website_url;

      const { error: updErr } = await supabase
        .from('courses')
        .update(patch)
        .eq('id', courseId);
      if (updErr) throw updErr;

      setCourses((prev) =>
        prev.map((c) =>
          c.id === courseId
            ? {
                ...c,
                latitude: payload.latitude,
                longitude: payload.longitude,
                address: payload.address !== undefined ? payload.address : c.address,
                city: payload.city !== undefined ? payload.city : c.city,
                website_url:
                  payload.website_url !== undefined ? payload.website_url : c.website_url,
              }
            : c
        )
      );
    },
    [isDemo]
  );

  const completeFirstPasswordChange = useCallback(
    async (newPassword: string) => {
      if (isDemo) {
        setCurrentPlayer((prev) => (prev ? { ...prev, must_change_password: false } : prev));
        return;
      }
      if (!supabase || !session?.user) throw new Error('Session non active.');

      const { error: authErr } = await supabase.auth.updateUser({ password: newPassword });
      if (authErr) throw authErr;

      const rpcErr = (await supabase.rpc('complete_first_password_change')).error;
      if (rpcErr) {
        const { error: updErr } = await supabase
          .from('players')
          .update({ must_change_password: false })
          .eq('auth_user_id', session.user.id);
        if (updErr) throw updErr;
      }

      setCurrentPlayer((prev) => (prev ? { ...prev, must_change_password: false } : prev));
    },
    [isDemo, session]
  );

  const joinGroupByCode = useCallback(
    async (inviteCode: string) => {
      if (isDemo) return;
      if (!supabase) throw new Error('Supabase non configuré.');
      const { data, error: joinErr } = await supabase.rpc('join_group_by_invite_code', {
        p_invite_code: inviteCode,
      });
      if (joinErr) throw joinErr;
      if (typeof data === 'string') setActiveGroupId(data);
      await refresh();
    },
    [isDemo, refresh]
  );

  const toggleDemoFirstLoginModal = useCallback(() => {
    if (!isDemo) return;
    setCurrentPlayer((prev) =>
      prev ? { ...prev, must_change_password: !prev.must_change_password } : prev
    );
  }, [isDemo]);

  return {
    loading,
    error,
    currentPlayer,
    groups,
    activeGroup,
    setActiveGroupId,
    members,
    playersById,
    courses,
    coursesById,
    holes,
    reviews,
    rounds,
    roundPlayers,
    roundScores,
    roundBadges,
    playerStats,
    duelsBySeason,
    seasonTitlesByYear,
    loadSeasonDerived,
    refresh,
    saveRound,
    deleteRound,
    upsertReview,
    createCourseWithHoles,
    updateCourseGeo,
    completeFirstPasswordChange,
    joinGroupByCode,
    toggleDemoFirstLoginModal,
  };
}
