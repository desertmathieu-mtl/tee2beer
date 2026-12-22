import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  ClubDistances,
  Course,
  CourseReview,
  CourseWishlistItem,
  CourseWishlistVote,
  Group,
  GroupMember,
  HeadToHeadDuel,
  Hole,
  ManualBadgeAssignment,
  PlayAgain,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
  SeasonTitle,
} from '../lib/database.types';
import { sanitizeClubDistances } from '../lib/clubs';
import {
  DEFAULT_AVATAR_CONFIG,
  readLocalAvatar,
  sanitizeAvatarConfig,
  writeLocalAvatar,
  type PlayerAvatarConfig,
} from '../lib/avatar';
import { BADGE_META } from '../lib/format';
import {
  clearAllPersistentDataCaches,
  deleteCachedRoundScores,
  diffSyncVersions,
  findStaleScoreRoundIds,
  readAllCachedRoundScoresForGroup,
  readCachedGroupSnapshot,
  readCachedRoundScores,
  readLastActiveGroupId,
  writeCachedGroupSnapshot,
  writeCachedRoundScoresBatch,
  writeLastActiveGroupId,
  type CachedGroupSnapshot,
  type CachedRoundScoresEntry,
  type GroupSyncVersions,
} from '../lib/localDataCache';
import { clearPhotoBlobCache } from '../lib/photoCache';
import { invalidateRoundSocialCache } from './useRoundSocial';

const EMPTY_DUELS_BY_SEASON: Record<number, HeadToHeadDuel[]> = {};
const EMPTY_TITLES_BY_YEAR: Record<number, SeasonTitle[]> = {};

/** Projections SQL explicites — zéro select('*'), pas d'emails de tiers ni de métadonnées inutiles */
const SELECT_SELF_PLAYER =
  'id, auth_user_id, display_name, email, must_change_password, is_guest, club_distances, avatar_config';
const SELECT_MEMBER_PLAYER =
  'id, auth_user_id, display_name, must_change_password, is_guest, club_distances, avatar_config';
const SELECT_GROUP = 'id, name, invite_code, created_by';
const SELECT_COURSE =
  'id, name, hole_count, par_total, course_rating, slope_rating, latitude, longitude, address, city, website_url';
const SELECT_HOLE = 'id, course_id, hole_number, par, stroke_index, distance_yards';
const SELECT_REVIEW =
  'id, group_id, course_id, player_id, price_per_person, accessibility, course_quality, greens_quality, difficulty, practice_rating, location_rating, value_rating, beer_rating, play_again, comment, updated_at';
const SELECT_ROUND =
  'id, group_id, course_id, played_on, holes_played, stroke_winner_id, hole_play_winner_id, remontada_player_id, house_of_cards_player_id, updated_at';
const SELECT_ROUND_PLAYER =
  'round_id, player_id, holes_completed, total_strokes, par_total, equiv_18, score_differential, is_whs_exact';
const SELECT_ROUND_SCORE = 'round_id, player_id, hole_number, par, strokes';
const SELECT_ROUND_BADGE = 'id, round_id, player_id, badge_code, polarity, source, meta_json';
const SELECT_PLAYER_STAT =
  'group_id, player_id, season_year, rounds_played, avg_equiv_18, best_equiv_18, stroke_wins, hole_play_wins, remontada_count, house_of_cards_count, handicap_index, handicap_is_estimated';
const SELECT_WISHLIST = 'group_id, course_id, proposed_by, note, estimated_price, created_at';
const SELECT_WISHLIST_VOTE = 'group_id, course_id, player_id';

function readLocalClubDistances(playerId: string): ClubDistances {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`tee2beer:club_distances:${playerId}`);
    if (!raw) return {};
    return sanitizeClubDistances(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    return {};
  }
}

function writeLocalClubDistances(playerId: string, distances: ClubDistances): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`tee2beer:club_distances:${playerId}`, JSON.stringify(distances));
  } catch {
    // Stockage local indisponible
  }
}
const DEMO_GROUP_ID = 'g-dimanche';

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
  manualBadges?: ManualBadgeAssignment[];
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

export interface AddCourseWishlistPayload {
  courseId: string;
  note?: string | null;
  estimatedPrice?: number | null;
}

export function useTee2BeerData(session: Session | null, isDemo: boolean) {
  const [loading, setLoading] = useState(false);
  const [initialLoadSettled, setInitialLoadSettled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentPlayer, setCurrentPlayer] = useState<Player | null>(null);
  const [avatarConfig, setAvatarConfig] = useState<PlayerAvatarConfig>(DEFAULT_AVATAR_CONFIG);
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [courseWishlist, setCourseWishlist] = useState<CourseWishlistItem[]>([]);
  const [courseWishlistVotes, setCourseWishlistVotes] = useState<CourseWishlistVote[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundPlayers, setRoundPlayers] = useState<RoundPlayer[]>([]);
  const [roundScores, setRoundScores] = useState<RoundScore[]>([]);
  const [roundBadges, setRoundBadges] = useState<RoundBadge[]>([]);
  const [playerStats, setPlayerStats] = useState<PlayerStat[]>([]);
  const [duelsBySeason, setDuelsBySeason] = useState<Record<number, HeadToHeadDuel[]>>({});
  const [seasonTitlesByYear, setSeasonTitlesByYear] = useState<Record<number, SeasonTitle[]>>({});

  const activeGroupIdRef = useRef<string | null>(null);
  const loadedGroupIdRef = useRef<string | null>(null);
  const refreshSeqRef = useRef(0);
  const derivedRequestsRef = useRef<Set<string>>(new Set());
  const holesLoadedRef = useRef(false);
  const holesVersionRef = useRef<string | null>(null);
  const holesInFlightRef = useRef<Promise<void> | null>(null);
  const allScoresGroupRef = useRef<string | null>(null);
  const allScoresInFlightRef = useRef<Promise<void> | null>(null);
  const loadedScoreRoundIdsRef = useRef<Set<string>>(new Set());
  const scoreRoundInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const syncVersionsRef = useRef<GroupSyncVersions | null>(null);
  const sessionRef = useRef<Session | null>(session);
  sessionRef.current = session;
  const sessionUserId = session?.user?.id ?? null;

  const latestStateRef = useRef({
    currentPlayer,
    groups,
    members,
    courses,
    holes,
    reviews,
    courseWishlist,
    courseWishlistVotes,
    rounds,
    roundPlayers,
    roundBadges,
    playerStats,
    duelsBySeason,
    seasonTitlesByYear,
  });
  latestStateRef.current = {
    currentPlayer,
    groups,
    members,
    courses,
    holes,
    reviews,
    courseWishlist,
    courseWishlistVotes,
    rounds,
    roundPlayers,
    roundBadges,
    playerStats,
    duelsBySeason,
    seasonTitlesByYear,
  };

  const fetchSyncVersions = useCallback(
    async (groupId: string): Promise<GroupSyncVersions | null> => {
      if (isDemo || !supabase) return null;
      try {
        const { data, error: verErr } = await supabase
          .rpc('get_group_sync_versions', { p_group_id: groupId })
          .maybeSingle();
        if (verErr || !data) return null;
        return data as GroupSyncVersions;
      } catch {
        return null;
      }
    },
    [isDemo]
  );

  const persistSnapshot = useCallback(
    async (
      groupId: string,
      overrides?: Partial<Omit<CachedGroupSnapshot, 'key' | 'schemaVersion' | 'savedAt' | 'userId' | 'groupId'>>
    ) => {
      if (isDemo || !sessionUserId || !groupId) return;
      const cur = latestStateRef.current;
      const resolvedPlayer = overrides?.currentPlayer ?? cur.currentPlayer;
      if (!resolvedPlayer) return;

      await writeCachedGroupSnapshot({
        userId: sessionUserId,
        groupId,
        versions: overrides?.versions !== undefined ? overrides.versions : syncVersionsRef.current,
        currentPlayer: resolvedPlayer,
        groups: overrides?.groups ?? cur.groups,
        members: overrides?.members ?? cur.members,
        courses: overrides?.courses ?? cur.courses,
        holes: overrides?.holes ?? cur.holes,
        holesVersion:
          overrides?.holesVersion !== undefined ? overrides.holesVersion : holesVersionRef.current,
        reviews: overrides?.reviews ?? cur.reviews,
        courseWishlist: overrides?.courseWishlist ?? cur.courseWishlist,
        courseWishlistVotes: overrides?.courseWishlistVotes ?? cur.courseWishlistVotes,
        rounds: overrides?.rounds ?? cur.rounds,
        roundPlayers: overrides?.roundPlayers ?? cur.roundPlayers,
        roundBadges: overrides?.roundBadges ?? cur.roundBadges,
        playerStats: overrides?.playerStats ?? cur.playerStats,
        duelsBySeason: overrides?.duelsBySeason ?? cur.duelsBySeason,
        seasonTitlesByYear: overrides?.seasonTitlesByYear ?? cur.seasonTitlesByYear,
      });
      await writeLastActiveGroupId(sessionUserId, groupId);
    },
    [isDemo, sessionUserId]
  );

  const syncCacheAfterMutation = useCallback(
    async (
      groupId: string,
      overrides?: Partial<Omit<CachedGroupSnapshot, 'key' | 'schemaVersion' | 'savedAt' | 'userId' | 'groupId'>>
    ) => {
      if (isDemo || !sessionUserId || !groupId) return;
      const freshVersions = await fetchSyncVersions(groupId);
      if (freshVersions) {
        syncVersionsRef.current = freshVersions;
      }
      await persistSnapshot(groupId, {
        ...overrides,
        versions: freshVersions ?? syncVersionsRef.current,
      });
    },
    [isDemo, sessionUserId, fetchSyncVersions, persistSnapshot]
  );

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

  const ensureHoles = useCallback(async () => {
    if (isDemo || !supabase || holesLoadedRef.current) return;
    if (holesInFlightRef.current) return holesInFlightRef.current;

    const sb = supabase;
    const task = (async () => {
      const { data, error: holesErr } = await sb
        .from('holes')
        .select(SELECT_HOLE)
        .order('hole_number', { ascending: true });
      if (!holesErr && data) {
        const rows = data as Hole[];
        holesLoadedRef.current = true;
        holesVersionRef.current = syncVersionsRef.current?.courses_version ?? null;
        setHoles(rows);
        if (activeGroupIdRef.current) {
          void persistSnapshot(activeGroupIdRef.current, {
            holes: rows,
            holesVersion: holesVersionRef.current,
          });
        }
      }
    })().finally(() => {
      holesInFlightRef.current = null;
    });

    holesInFlightRef.current = task;
    return task;
  }, [isDemo, persistSnapshot]);

  const ensureRoundScores = useCallback(
    async (roundId: string) => {
      if (isDemo || !supabase || !roundId) return;
      const currentGroupId = activeGroupIdRef.current;
      if (
        (currentGroupId && allScoresGroupRef.current === currentGroupId) ||
        loadedScoreRoundIdsRef.current.has(roundId)
      ) {
        return;
      }
      const existingPromise = scoreRoundInFlightRef.current.get(roundId);
      if (existingPromise) return existingPromise;

      const sb = supabase;
      const task = (async () => {
        const roundMeta = latestStateRef.current.rounds.find((r) => r.id === roundId);
        const expectedStamp = roundMeta?.updated_at ?? roundMeta?.created_at ?? null;

        // Niveau 3 : vérifie le cache persistant IndexedDB par round_id avant de requêter Supabase
        if (sessionUserId) {
          const cached = await readCachedRoundScores(sessionUserId, roundId);
          const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
          if (cached && (isOffline || !expectedStamp || cached.updatedAt === expectedStamp)) {
            loadedScoreRoundIdsRef.current.add(roundId);
            setRoundScores((prev) => [
              ...prev.filter((s) => s.round_id !== roundId),
              ...cached.scores,
            ]);
            return;
          }
        }

        const { data, error: scErr } = await sb
          .from('round_scores')
          .select(SELECT_ROUND_SCORE)
          .eq('round_id', roundId)
          .order('player_id', { ascending: true })
          .order('hole_number', { ascending: true });
        if (!scErr && data) {
          loadedScoreRoundIdsRef.current.add(roundId);
          const rows = data as RoundScore[];
          setRoundScores((prev) => [...prev.filter((s) => s.round_id !== roundId), ...rows]);
          if (sessionUserId && currentGroupId) {
            void writeCachedRoundScoresBatch([
              {
                userId: sessionUserId,
                groupId: currentGroupId,
                roundId,
                updatedAt: expectedStamp,
                scores: rows,
              },
            ]);
          }
        }
      })().finally(() => {
        scoreRoundInFlightRef.current.delete(roundId);
      });

      scoreRoundInFlightRef.current.set(roundId, task);
      return task;
    },
    [isDemo, sessionUserId]
  );

  const ensureAllRoundScores = useCallback(async () => {
    if (isDemo || !supabase) return;
    const targetGroupId = activeGroupIdRef.current;
    if (!targetGroupId || allScoresGroupRef.current === targetGroupId) return;
    if (allScoresInFlightRef.current) return allScoresInFlightRef.current;

    const sb = supabase;
    const task = (async () => {
      const groupRounds = latestStateRef.current.rounds.filter((r) => r.group_id === targetGroupId);
      const roundStampById = new Map<string, string | null>();
      for (const r of groupRounds) {
        roundStampById.set(r.id, r.updated_at ?? r.created_at ?? null);
      }

      // Niveau 3 : lit d'abord les scores déjà persistés en IndexedDB et ne télécharge que le delta
      const cachedMap: Record<string, CachedRoundScoresEntry> = sessionUserId
        ? await readAllCachedRoundScoresForGroup(sessionUserId, targetGroupId)
        : {};
      const staleIds =
        groupRounds.length > 0 ? findStaleScoreRoundIds(groupRounds, cachedMap) : [];
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

      if (groupRounds.length > 0 && (staleIds.length === 0 || isOffline)) {
        const mergedFromCache: RoundScore[] = [];
        for (const r of groupRounds) {
          const entry = cachedMap[r.id];
          if (entry) {
            mergedFromCache.push(...entry.scores);
            loadedScoreRoundIdsRef.current.add(r.id);
          }
        }
        if (activeGroupIdRef.current !== targetGroupId) return;
        allScoresGroupRef.current = targetGroupId;
        setRoundScores(mergedFromCache);
        return;
      }

      // Delta léger (<= 40 parties manquantes ou modifiées) : ne télécharge que ces parties !
      if (staleIds.length > 0 && staleIds.length <= 40) {
        const fetched: RoundScore[] = [];
        const pageSize = 1000;
        for (let from = 0; ; from += pageSize) {
          const { data: batch, error: batchErr } = await sb
            .from('round_scores')
            .select(SELECT_ROUND_SCORE)
            .in('round_id', staleIds)
            .order('round_id', { ascending: true })
            .order('player_id', { ascending: true })
            .order('hole_number', { ascending: true })
            .range(from, from + pageSize - 1);
          if (batchErr) return;
          const rows = (batch ?? []) as RoundScore[];
          fetched.push(...rows);
          if (rows.length < pageSize) break;
        }

        if (activeGroupIdRef.current !== targetGroupId) return;

        const fetchedByRound = new Map<string, RoundScore[]>();
        for (const id of staleIds) fetchedByRound.set(id, []);
        for (const s of fetched) {
          const list = fetchedByRound.get(s.round_id);
          if (list) list.push(s);
          else fetchedByRound.set(s.round_id, [s]);
        }

        if (sessionUserId) {
          void writeCachedRoundScoresBatch(
            staleIds.map((rid) => ({
              userId: sessionUserId,
              groupId: targetGroupId,
              roundId: rid,
              updatedAt: roundStampById.get(rid) ?? null,
              scores: fetchedByRound.get(rid) ?? [],
            }))
          );
        }

        const mergedAll: RoundScore[] = [];
        const staleSet = new Set(staleIds);
        for (const r of groupRounds) {
          if (staleSet.has(r.id)) {
            mergedAll.push(...(fetchedByRound.get(r.id) ?? []));
          } else if (cachedMap[r.id]) {
            mergedAll.push(...cachedMap[r.id].scores);
          }
          loadedScoreRoundIdsRef.current.add(r.id);
        }
        allScoresGroupRef.current = targetGroupId;
        setRoundScores(mergedAll);
        return;
      }

      // Premier chargement complet (appareil neuf avec > 40 parties) : pagination via rounds!inner() (zéro risque 414)
      const pageSize = 1000;
      const all: RoundScore[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data: batch, error: batchErr } = await sb
          .from('round_scores')
          .select(`${SELECT_ROUND_SCORE}, rounds!inner()`)
          .eq('rounds.group_id', targetGroupId)
          .order('round_id', { ascending: true })
          .order('player_id', { ascending: true })
          .order('hole_number', { ascending: true })
          .range(from, from + pageSize - 1);
        if (batchErr) return;
        const rows = (batch ?? []) as unknown as RoundScore[];
        all.push(...rows);
        if (rows.length < pageSize) break;
      }

      if (activeGroupIdRef.current !== targetGroupId) return;
      allScoresGroupRef.current = targetGroupId;

      const grouped = new Map<string, RoundScore[]>();
      for (const s of all) {
        loadedScoreRoundIdsRef.current.add(s.round_id);
        const list = grouped.get(s.round_id);
        if (list) list.push(s);
        else grouped.set(s.round_id, [s]);
      }

      if (sessionUserId) {
        void writeCachedRoundScoresBatch(
          groupRounds.map((r) => ({
            userId: sessionUserId,
            groupId: targetGroupId,
            roundId: r.id,
            updatedAt: roundStampById.get(r.id) ?? null,
            scores: grouped.get(r.id) ?? [],
          }))
        );
      }

      setRoundScores(all);
    })().finally(() => {
      allScoresInFlightRef.current = null;
    });

    allScoresInFlightRef.current = task;
    return task;
  }, [isDemo, sessionUserId]);

  const loadSeasonDerived = useCallback(
    async (groupId: string, seasonYear: number, force = false) => {
      const requestKey = `${groupId}:${seasonYear}`;
      if (!force && derivedRequestsRef.current.has(requestKey)) {
        return;
      }
      derivedRequestsRef.current.add(requestKey);

      try {
        if (isDemo) {
          if (groupId !== DEMO_GROUP_ID) {
            return;
          }
          const demo = await import('../lib/demoData');
          setDuelsBySeason((prev) => ({ ...prev, [seasonYear]: demo.DEMO_DUELS }));
          setSeasonTitlesByYear((prev) => ({ ...prev, [seasonYear]: demo.DEMO_SEASON_TITLES }));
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

        if (duelsRes.error && titlesRes.error) {
          derivedRequestsRef.current.delete(requestKey);
          return;
        }

        // Ignore les réponses obsolètes si l'utilisateur a changé de groupe entre-temps
        if (activeGroupIdRef.current && activeGroupIdRef.current !== groupId) {
          return;
        }

        const nextDuelsList =
          !duelsRes.error && Array.isArray(duelsRes.data)
            ? (duelsRes.data as HeadToHeadDuel[])
            : latestStateRef.current.duelsBySeason[seasonYear] ?? [];
        const nextTitlesList =
          !titlesRes.error && Array.isArray(titlesRes.data)
            ? (titlesRes.data as SeasonTitle[])
            : latestStateRef.current.seasonTitlesByYear[seasonYear] ?? [];

        const nextDuelsMap = {
          ...latestStateRef.current.duelsBySeason,
          [seasonYear]: nextDuelsList,
        };
        const nextTitlesMap = {
          ...latestStateRef.current.seasonTitlesByYear,
          [seasonYear]: nextTitlesList,
        };

        setDuelsBySeason(nextDuelsMap);
        setSeasonTitlesByYear(nextTitlesMap);

        void persistSnapshot(groupId, {
          duelsBySeason: nextDuelsMap,
          seasonTitlesByYear: nextTitlesMap,
        });
      } catch {
        derivedRequestsRef.current.delete(requestKey);
      }
    },
    [isDemo, persistSnapshot]
  );

  /**
   * Rafraîchissement léger après création/modification/suppression d'une partie :
   * recharge uniquement les tables liées aux parties et stats (sans retélécharger parcours/trous/membres/avis).
   */
  const refreshRoundsAndStats = useCallback(
    async (groupId: string, updatedRoundId?: string, deletedRoundId?: string) => {
      if (isDemo || !supabase) return;
      const sb = supabase;
      const [roundsRes, rpRes, rbRes, statsRes, updatedScoresRes, freshVersions] =
        await Promise.all([
          sb
            .from('rounds')
            .select(SELECT_ROUND)
            .eq('group_id', groupId)
            .order('played_on', { ascending: false }),
          sb
            .from('round_players')
            .select(`${SELECT_ROUND_PLAYER}, rounds!inner()`)
            .eq('rounds.group_id', groupId),
          sb
            .from('round_badges')
            .select(`${SELECT_ROUND_BADGE}, rounds!inner()`)
            .eq('rounds.group_id', groupId),
          sb.from('player_stats').select(SELECT_PLAYER_STAT).eq('group_id', groupId),
          updatedRoundId
            ? sb
                .from('round_scores')
                .select(SELECT_ROUND_SCORE)
                .eq('round_id', updatedRoundId)
                .order('player_id', { ascending: true })
                .order('hole_number', { ascending: true })
            : Promise.resolve({ data: null, error: null }),
          fetchSyncVersions(groupId),
        ]);

      if (activeGroupIdRef.current !== groupId) return;

      const nextRounds =
        !roundsRes.error && roundsRes.data
          ? (roundsRes.data as Round[])
          : latestStateRef.current.rounds;
      const nextRp =
        !rpRes.error && rpRes.data
          ? (rpRes.data as unknown as RoundPlayer[])
          : latestStateRef.current.roundPlayers;
      const nextRb =
        !rbRes.error && rbRes.data
          ? (rbRes.data as unknown as RoundBadge[])
          : latestStateRef.current.roundBadges;
      const nextStats =
        !statsRes.error && statsRes.data
          ? (statsRes.data as PlayerStat[])
          : latestStateRef.current.playerStats;

      setRounds(nextRounds);
      setRoundPlayers(nextRp);
      setRoundBadges(nextRb);
      setPlayerStats(nextStats);

      if (freshVersions) {
        syncVersionsRef.current = freshVersions;
      }

      if (deletedRoundId) {
        loadedScoreRoundIdsRef.current.delete(deletedRoundId);
        setRoundScores((prev) => prev.filter((s) => s.round_id !== deletedRoundId));
        if (sessionUserId) {
          void deleteCachedRoundScores(sessionUserId, deletedRoundId);
        }
      } else if (updatedRoundId && !updatedScoresRes.error && updatedScoresRes.data) {
        loadedScoreRoundIdsRef.current.add(updatedRoundId);
        const freshScores = updatedScoresRes.data as RoundScore[];
        setRoundScores((prev) => [
          ...prev.filter((s) => s.round_id !== updatedRoundId),
          ...freshScores,
        ]);
        if (sessionUserId) {
          const updatedMeta = nextRounds.find((r) => r.id === updatedRoundId);
          void writeCachedRoundScoresBatch([
            {
              userId: sessionUserId,
              groupId,
              roundId: updatedRoundId,
              updatedAt: updatedMeta?.updated_at ?? updatedMeta?.created_at ?? null,
              scores: freshScores,
            },
          ]);
        }
      }

      void persistSnapshot(groupId, {
        versions: freshVersions ?? syncVersionsRef.current,
        rounds: nextRounds,
        roundPlayers: nextRp,
        roundBadges: nextRb,
        playerStats: nextStats,
      });

      derivedRequestsRef.current.clear();
      void loadSeasonDerived(groupId, 0, true);
    },
    [isDemo, sessionUserId, fetchSyncVersions, persistSnapshot, loadSeasonDerived]
  );

  const refresh = useCallback(
    async (overrideGroupId?: string, options?: { force?: boolean }) => {
      if (isDemo) {
        const demo = await import('../lib/demoData');
        setCurrentPlayer((prev) => prev ?? demo.DEMO_PLAYERS[0]);
        setGroups((prev) => (prev.length > 0 ? prev : [demo.DEMO_GROUP]));
        setActiveGroupId((prev) => {
          const next = overrideGroupId ?? prev ?? demo.DEMO_GROUP.id;
          activeGroupIdRef.current = next;
          loadedGroupIdRef.current = next;
          return next;
        });
        setMembers((prev) => (prev.length > 0 ? prev : demo.DEMO_MEMBERS));
        setCourses((prev) => (prev.length > 0 ? prev : demo.DEMO_COURSES));
        setHoles((prev) => (prev.length > 0 ? prev : demo.DEMO_HOLES));
        setReviews((prev) => (prev.length > 0 ? prev : demo.DEMO_REVIEWS));
        setCourseWishlist((prev) => (prev.length > 0 ? prev : demo.DEMO_COURSE_WISHLIST));
        setCourseWishlistVotes((prev) =>
          prev.length > 0 ? prev : demo.DEMO_COURSE_WISHLIST_VOTES
        );
        setRounds((prev) => (prev.length > 0 ? prev : demo.DEMO_ROUNDS));
        setRoundPlayers((prev) => (prev.length > 0 ? prev : demo.DEMO_ROUND_PLAYERS));
        setRoundScores((prev) => (prev.length > 0 ? prev : demo.DEMO_ROUND_SCORES));
        setRoundBadges((prev) => (prev.length > 0 ? prev : demo.DEMO_ROUND_BADGES));
        setPlayerStats((prev) => (prev.length > 0 ? prev : demo.DEMO_PLAYER_STATS));
        setDuelsBySeason((prev) =>
          Object.keys(prev).length > 0
            ? prev
            : {
                0: demo.DEMO_DUELS,
                2026: demo.DEMO_DUELS.slice(0, 4),
                2025: demo.DEMO_DUELS.slice(1, 2),
              }
        );
        setSeasonTitlesByYear((prev) =>
          Object.keys(prev).length > 0
            ? prev
            : {
                0: demo.DEMO_SEASON_TITLES,
                2026: demo.DEMO_SEASON_TITLES,
                2025: demo.DEMO_SEASON_TITLES,
              }
        );
        setError(null);
        setInitialLoadSettled(true);
        return;
      }

      const activeSession = sessionRef.current;
      if (!supabase || !sessionUserId || !activeSession?.user) {
        activeGroupIdRef.current = null;
        loadedGroupIdRef.current = null;
        derivedRequestsRef.current.clear();
        allScoresGroupRef.current = null;
        loadedScoreRoundIdsRef.current.clear();
        holesLoadedRef.current = false;
        holesVersionRef.current = null;
        syncVersionsRef.current = null;
        invalidateRoundSocialCache();
        void clearAllPersistentDataCaches();
        void clearPhotoBlobCache();
        setCurrentPlayer(null);
        setGroups([]);
        setActiveGroupId(null);
        setMembers([]);
        setRounds([]);
        setRoundScores([]);
        setRoundBadges([]);
        setCourseWishlist([]);
        setCourseWishlistVotes([]);
        setInitialLoadSettled(true);
        return;
      }

      const force = Boolean(options?.force);
      const seq = ++refreshSeqRef.current;
      const desiredGroupId =
        overrideGroupId ??
        activeGroupIdRef.current ??
        (await readLastActiveGroupId(sessionUserId));

      if (seq !== refreshSeqRef.current) return;

      // -----------------------------------------------------------------------
      // NIVEAU 1 : Stale-While-Revalidate + validation par empreinte (~260 o)
      // -----------------------------------------------------------------------
      let cachedSnap: CachedGroupSnapshot | null = null;
      if (desiredGroupId) {
        cachedSnap = await readCachedGroupSnapshot(sessionUserId, desiredGroupId);
        if (seq !== refreshSeqRef.current) return;

        if (cachedSnap) {
          // Affichage instantané depuis IndexedDB avant tout appel réseau
          const serverDistances = sanitizeClubDistances(cachedSnap.currentPlayer.club_distances);
          const mergedDistances =
            Object.keys(serverDistances).length > 0
              ? serverDistances
              : readLocalClubDistances(cachedSnap.currentPlayer.id);
          const hydratedCachedPlayer: Player = {
            ...cachedSnap.currentPlayer,
            club_distances: mergedDistances,
          };

          activeGroupIdRef.current = cachedSnap.groupId;
          loadedGroupIdRef.current = cachedSnap.groupId;
          syncVersionsRef.current = cachedSnap.versions;
          holesVersionRef.current = cachedSnap.holesVersion;
          holesLoadedRef.current =
            cachedSnap.holes.length > 0 &&
            (!cachedSnap.versions ||
              cachedSnap.holesVersion === cachedSnap.versions.courses_version);

          setCurrentPlayer(hydratedCachedPlayer);
          setGroups(cachedSnap.groups);
          setActiveGroupId((prev) =>
            prev === cachedSnap!.groupId ? prev : cachedSnap!.groupId
          );
          setMembers(cachedSnap.members);
          setCourses(cachedSnap.courses);
          if (cachedSnap.holes.length > 0) {
            setHoles(cachedSnap.holes);
          }
          setReviews(cachedSnap.reviews);
          setCourseWishlist(cachedSnap.courseWishlist);
          setCourseWishlistVotes(cachedSnap.courseWishlistVotes);
          setRounds(cachedSnap.rounds);
          setRoundPlayers(cachedSnap.roundPlayers);
          setRoundBadges(cachedSnap.roundBadges);
          setPlayerStats(cachedSnap.playerStats);
          if (Object.keys(cachedSnap.duelsBySeason).length > 0) {
            setDuelsBySeason(cachedSnap.duelsBySeason);
            for (const yr of Object.keys(cachedSnap.duelsBySeason)) {
              derivedRequestsRef.current.add(`${cachedSnap.groupId}:${yr}`);
            }
          }
          if (Object.keys(cachedSnap.seasonTitlesByYear).length > 0) {
            setSeasonTitlesByYear(cachedSnap.seasonTitlesByYear);
          }
          setError(null);
          setInitialLoadSettled(true);
        }
      }

      // Hors-ligne avec cache local valide : reste consultable sans erreur réseau
      if (cachedSnap && typeof navigator !== 'undefined' && !navigator.onLine) {
        setLoading(false);
        return;
      }

      // Voie rapide : 1 seule micro-RPC compare les 5 empreintes et ne recharge que les blocs modifiés
      if (!force && cachedSnap && cachedSnap.versions) {
        setLoading(true);
        try {
          const remoteVersions = await fetchSyncVersions(cachedSnap.groupId);
          if (seq !== refreshSeqRef.current) return;

          if (remoteVersions) {
            const diff = diffSyncVersions(cachedSnap.versions, remoteVersions);

            // Cas optimal (~85 % des ouvertures) : 0 changement → 0 requête table !
            if (!diff.anyChanged) {
              syncVersionsRef.current = remoteVersions;
              if (
                !cachedSnap.duelsBySeason[0] ||
                !cachedSnap.seasonTitlesByYear[0]
              ) {
                void loadSeasonDerived(cachedSnap.groupId, 0, false);
              }
              return;
            }

            // Rechargement delta : uniquement les tranches dont l'empreinte a changé
            const sb = supabase;
            const targetGroupId = cachedSnap.groupId;

            let nextPlayer = cachedSnap.currentPlayer;
            let nextGroups = cachedSnap.groups;
            let nextMembers = cachedSnap.members;
            let nextCourses = cachedSnap.courses;
            let nextHoles = cachedSnap.holes;
            let nextHolesVersion = cachedSnap.holesVersion;
            let nextReviews = cachedSnap.reviews;
            let nextWishlist = cachedSnap.courseWishlist;
            let nextWishlistVotes = cachedSnap.courseWishlistVotes;
            let nextRounds = cachedSnap.rounds;
            let nextRoundPlayers = cachedSnap.roundPlayers;
            let nextRoundBadges = cachedSnap.roundBadges;
            let nextPlayerStats = cachedSnap.playerStats;

            const deltaTasks: Promise<void>[] = [];
            let groupStillAccessible = true;

            if (diff.userGroups) {
              deltaTasks.push(
                (async () => {
                  const { data: pRow, error: pErr } = await sb
                    .from('players')
                    .select(SELECT_SELF_PLAYER)
                    .eq('auth_user_id', sessionUserId)
                    .maybeSingle();
                  if (pErr || !pRow) return;
                  const hydratedP = pRow as Player;
                  const srvDist = sanitizeClubDistances(hydratedP.club_distances);
                  nextPlayer = {
                    ...hydratedP,
                    club_distances:
                      Object.keys(srvDist).length > 0
                        ? srvDist
                        : readLocalClubDistances(hydratedP.id),
                  };
                  const { data: memRows, error: memErr } = await sb
                    .from('group_members')
                    .select(`group_id, role, groups(${SELECT_GROUP})`)
                    .eq('player_id', hydratedP.id);
                  if (!memErr && memRows) {
                    nextGroups = memRows
                      .map((row) => (row as unknown as { groups: Group | null }).groups)
                      .filter((g): g is Group => Boolean(g));
                    if (!nextGroups.some((g) => g.id === targetGroupId)) {
                      groupStillAccessible = false;
                    }
                  }
                })()
              );
            }

            if (diff.members) {
              deltaTasks.push(
                (async () => {
                  const { data, error: mErr } = await sb
                    .from('group_members')
                    .select(
                      `group_id, player_id, role, joined_at, player:players(${SELECT_MEMBER_PLAYER})`
                    )
                    .eq('group_id', targetGroupId);
                  if (!mErr && data) {
                    nextMembers = data as unknown as GroupMember[];
                  }
                })()
              );
            }

            if (diff.courses) {
              deltaTasks.push(
                (async () => {
                  const { data, error: cErr } = await sb
                    .from('courses')
                    .select(SELECT_COURSE)
                    .order('name', { ascending: true });
                  if (!cErr && data) {
                    nextCourses = data as Course[];
                    holesLoadedRef.current = false;
                    nextHoles = [];
                    nextHolesVersion = null;
                    holesVersionRef.current = null;
                  }
                })()
              );
            }

            if (diff.reviews) {
              deltaTasks.push(
                (async () => {
                  const [revRes, wishRes, voteRes] = await Promise.all([
                    sb
                      .from('course_reviews')
                      .select(SELECT_REVIEW)
                      .eq('group_id', targetGroupId),
                    sb
                      .from('group_course_wishlist')
                      .select(SELECT_WISHLIST)
                      .eq('group_id', targetGroupId)
                      .order('created_at', { ascending: false }),
                    sb
                      .from('group_course_wishlist_votes')
                      .select(SELECT_WISHLIST_VOTE)
                      .eq('group_id', targetGroupId),
                  ]);
                  if (!revRes.error && revRes.data) {
                    nextReviews = revRes.data as CourseReview[];
                  }
                  if (!wishRes.error && wishRes.data) {
                    nextWishlist = wishRes.data as CourseWishlistItem[];
                  }
                  if (!voteRes.error && voteRes.data) {
                    nextWishlistVotes = voteRes.data as CourseWishlistVote[];
                  }
                })()
              );
            }

            if (diff.rounds) {
              deltaTasks.push(
                (async () => {
                  const [rRes, rpRes, rbRes, stRes] = await Promise.all([
                    sb
                      .from('rounds')
                      .select(SELECT_ROUND)
                      .eq('group_id', targetGroupId)
                      .order('played_on', { ascending: false }),
                    sb
                      .from('round_players')
                      .select(`${SELECT_ROUND_PLAYER}, rounds!inner()`)
                      .eq('rounds.group_id', targetGroupId),
                    sb
                      .from('round_badges')
                      .select(`${SELECT_ROUND_BADGE}, rounds!inner()`)
                      .eq('rounds.group_id', targetGroupId),
                    sb
                      .from('player_stats')
                      .select(SELECT_PLAYER_STAT)
                      .eq('group_id', targetGroupId),
                  ]);
                  if (!rRes.error && rRes.data) nextRounds = rRes.data as Round[];
                  if (!rpRes.error && rpRes.data) {
                    nextRoundPlayers = rpRes.data as unknown as RoundPlayer[];
                  }
                  if (!rbRes.error && rbRes.data) {
                    nextRoundBadges = rbRes.data as unknown as RoundBadge[];
                  }
                  if (!stRes.error && stRes.data) {
                    nextPlayerStats = stRes.data as PlayerStat[];
                  }
                })()
              );
            }

            await Promise.all(deltaTasks);
            if (seq !== refreshSeqRef.current) return;

            if (groupStillAccessible) {
              if (diff.userGroups) {
                setCurrentPlayer(nextPlayer);
                setGroups(nextGroups);
              }
              if (diff.members) setMembers(nextMembers);
              if (diff.courses) {
                setCourses(nextCourses);
                setHoles(nextHoles);
              }
              if (diff.reviews) {
                setReviews(nextReviews);
                setCourseWishlist(nextWishlist);
                setCourseWishlistVotes(nextWishlistVotes);
              }
              if (diff.rounds) {
                setRounds(nextRounds);
                setRoundPlayers(nextRoundPlayers);
                setRoundBadges(nextRoundBadges);
                setPlayerStats(nextPlayerStats);
                allScoresGroupRef.current = null;
                loadedScoreRoundIdsRef.current.clear();
                derivedRequestsRef.current.clear();
                void loadSeasonDerived(targetGroupId, 0, true);
              }

              syncVersionsRef.current = remoteVersions;
              void persistSnapshot(targetGroupId, {
                versions: remoteVersions,
                currentPlayer: nextPlayer,
                groups: nextGroups,
                members: nextMembers,
                courses: nextCourses,
                holes: nextHoles,
                holesVersion: nextHolesVersion,
                reviews: nextReviews,
                courseWishlist: nextWishlist,
                courseWishlistVotes: nextWishlistVotes,
                rounds: nextRounds,
                roundPlayers: nextRoundPlayers,
                roundBadges: nextRoundBadges,
                playerStats: nextPlayerStats,
              });
              return;
            }
          }
        } catch {
          // En cas d'échec réseau temporaire alors que le cache est hydraté, on garde le cache
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            return;
          }
        } finally {
          if (seq === refreshSeqRef.current) {
            setLoading(false);
          }
        }
      }

      // -----------------------------------------------------------------------
      // Chargement complet (1re ouverture sur l'appareil, force: true, ou repli)
      // -----------------------------------------------------------------------
      setLoading(true);
      setError(null);

      try {
        let { data: playerRow, error: playerErr } = await supabase
          .from('players')
          .select(SELECT_SELF_PLAYER)
          .eq('auth_user_id', sessionUserId)
          .maybeSingle();

        if (playerErr) throw playerErr;
        if (seq !== refreshSeqRef.current) return;

        // Fallback si auth_user_id n'est pas encore lié mais que l'email correspond
        if (!playerRow && activeSession.user.email) {
          const byEmail = await supabase
            .from('players')
            .select(SELECT_SELF_PLAYER)
            .ilike('email', activeSession.user.email)
            .maybeSingle();
          if (!byEmail.error && byEmail.data) {
            playerRow = byEmail.data;
          }
        }

        // Filet de sécurité : crée automatiquement le profil joueur pour un nouveau compte
        if (!playerRow) {
          const ensured = await supabase.rpc('ensure_my_player_profile');
          if (!ensured.error && ensured.data) {
            playerRow = ensured.data;
          }
        }

        if (seq !== refreshSeqRef.current) return;

        if (!playerRow) {
          throw new Error(
            "Ton profil joueur n'est pas encore prêt. Déconnecte-toi puis réessaie dans quelques instants."
          );
        }
        const hydratedPlayer = playerRow as Player;
        const serverDistances = sanitizeClubDistances(hydratedPlayer.club_distances);
        const mergedDistances =
          Object.keys(serverDistances).length > 0
            ? serverDistances
            : readLocalClubDistances(hydratedPlayer.id);
        const finalPlayer: Player = {
          ...hydratedPlayer,
          club_distances: mergedDistances,
        };
        setCurrentPlayer(finalPlayer);

        const { data: membershipRows, error: memErr } = await supabase
          .from('group_members')
          .select(`group_id, role, groups(${SELECT_GROUP})`)
          .eq('player_id', playerRow.id);

        if (memErr) throw memErr;
        if (seq !== refreshSeqRef.current) return;

        const userGroups: Group[] = (membershipRows ?? [])
          .map((row) => (row as unknown as { groups: Group | null }).groups)
          .filter((g): g is Group => Boolean(g));

        setGroups(userGroups);
        const targetGroupId =
          desiredGroupId && userGroups.some((g) => g.id === desiredGroupId)
            ? desiredGroupId
            : userGroups[0]?.id ?? null;

        activeGroupIdRef.current = targetGroupId;
        loadedGroupIdRef.current = targetGroupId;
        allScoresGroupRef.current = null;
        loadedScoreRoundIdsRef.current.clear();
        setActiveGroupId((prev) => (prev === targetGroupId ? prev : targetGroupId));

        if (!targetGroupId) {
          setMembers([]);
          setRounds([]);
          setRoundPlayers([]);
          setRoundScores([]);
          setRoundBadges([]);
          setPlayerStats([]);
          setReviews([]);
          setCourseWishlist([]);
          setCourseWishlistVotes([]);
          return;
        }

        // Vague unique parallèle + empreintes de synchronisation pour les prochaines ouvertures
        const [
          membersRes,
          coursesRes,
          reviewsRes,
          roundsRes,
          rpRes,
          rbRes,
          statsRes,
          wishlistRes,
          wishlistVotesRes,
          freshVersions,
        ] = await Promise.all([
          supabase
            .from('group_members')
            .select(`group_id, player_id, role, joined_at, player:players(${SELECT_MEMBER_PLAYER})`)
            .eq('group_id', targetGroupId),
          supabase.from('courses').select(SELECT_COURSE).order('name', { ascending: true }),
          supabase.from('course_reviews').select(SELECT_REVIEW).eq('group_id', targetGroupId),
          supabase
            .from('rounds')
            .select(SELECT_ROUND)
            .eq('group_id', targetGroupId)
            .order('played_on', { ascending: false }),
          supabase
            .from('round_players')
            .select(`${SELECT_ROUND_PLAYER}, rounds!inner()`)
            .eq('rounds.group_id', targetGroupId),
          supabase
            .from('round_badges')
            .select(`${SELECT_ROUND_BADGE}, rounds!inner()`)
            .eq('rounds.group_id', targetGroupId),
          supabase.from('player_stats').select(SELECT_PLAYER_STAT).eq('group_id', targetGroupId),
          supabase
            .from('group_course_wishlist')
            .select(SELECT_WISHLIST)
            .eq('group_id', targetGroupId)
            .order('created_at', { ascending: false }),
          supabase
            .from('group_course_wishlist_votes')
            .select(SELECT_WISHLIST_VOTE)
            .eq('group_id', targetGroupId),
          fetchSyncVersions(targetGroupId),
        ]);

        if (membersRes.error) throw membersRes.error;
        if (coursesRes.error) throw coursesRes.error;
        if (reviewsRes.error) throw reviewsRes.error;
        if (roundsRes.error) throw roundsRes.error;
        if (rpRes.error) throw rpRes.error;
        if (statsRes.error) throw statsRes.error;
        if (seq !== refreshSeqRef.current) return;

        const loadedMembers = (membersRes.data ?? []) as unknown as GroupMember[];
        const loadedCourses = (coursesRes.data ?? []) as Course[];
        const loadedReviews = (reviewsRes.data ?? []) as CourseReview[];
        const loadedWishlist = !wishlistRes.error
          ? ((wishlistRes.data ?? []) as CourseWishlistItem[])
          : [];
        const loadedWishlistVotes = !wishlistVotesRes.error
          ? ((wishlistVotesRes.data ?? []) as CourseWishlistVote[])
          : [];
        const loadedRounds = (roundsRes.data ?? []) as Round[];
        const loadedRp = (rpRes.data ?? []) as unknown as RoundPlayer[];
        const loadedRb = !rbRes.error ? ((rbRes.data ?? []) as unknown as RoundBadge[]) : [];
        const loadedStats = (statsRes.data ?? []) as PlayerStat[];

        syncVersionsRef.current = freshVersions;
        if (force) {
          holesLoadedRef.current = false;
          holesVersionRef.current = null;
        }

        setMembers(loadedMembers);
        setCourses(loadedCourses);
        setReviews(loadedReviews);
        setCourseWishlist(loadedWishlist);
        setCourseWishlistVotes(loadedWishlistVotes);
        setRounds(loadedRounds);
        setRoundPlayers(loadedRp);
        setRoundBadges(loadedRb);
        setRoundScores([]);
        setPlayerStats(loadedStats);

        void persistSnapshot(targetGroupId, {
          versions: freshVersions,
          currentPlayer: finalPlayer,
          groups: userGroups,
          members: loadedMembers,
          courses: loadedCourses,
          holes: force ? [] : latestStateRef.current.holes,
          holesVersion: force ? null : holesVersionRef.current,
          reviews: loadedReviews,
          courseWishlist: loadedWishlist,
          courseWishlistVotes: loadedWishlistVotes,
          rounds: loadedRounds,
          roundPlayers: loadedRp,
          roundBadges: loadedRb,
          playerStats: loadedStats,
        });

        // Charge les duels et titres en arrière-plan sans bloquer le premier affichage des parties
        void loadSeasonDerived(targetGroupId, 0, true);
      } catch (err) {
        if (seq === refreshSeqRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : 'Impossible de charger les données. Vérifie ta connexion.'
          );
        }
      } finally {
        if (seq === refreshSeqRef.current) {
          setLoading(false);
          setInitialLoadSettled(true);
        }
      }
    },
    [isDemo, sessionUserId, fetchSyncVersions, persistSnapshot, loadSeasonDerived]
  );

  // Chargement initial ou changement de session / mode démo
  useEffect(() => {
    loadedGroupIdRef.current = null;
    derivedRequestsRef.current.clear();
    if (sessionUserId && !isDemo) {
      setInitialLoadSettled(false);
    }
    void refresh();
  }, [refresh, sessionUserId, isDemo]);

  // Bascule vers un autre groupe sélectionné par l'utilisateur
  useEffect(() => {
    if (isDemo) return;
    if (activeGroupId && activeGroupId !== loadedGroupIdRef.current) {
      void refresh(activeGroupId);
    }
  }, [isDemo, activeGroupId, refresh]);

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
              source: 'auto',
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
              source: 'auto',
            });
          }
        }

        if (payload.manualBadges && payload.manualBadges.length > 0) {
          const seenCodes = new Set<string>();
          for (const mb of payload.manualBadges) {
            if (!mb.player_id || seenCodes.has(mb.badge_code)) continue;
            seenCodes.add(mb.badge_code);
            const meta = BADGE_META[mb.badge_code];
            nextBadges.push({
              id: `rb-demo-m-${roundId}-${mb.badge_code}`,
              round_id: roundId,
              player_id: mb.player_id,
              badge_code: mb.badge_code,
              polarity: meta.polarity,
              source: 'manual',
            });
          }
        }

        setRounds((prev) =>
          [nextRound, ...prev.filter((r) => r.id !== roundId)].sort((a, b) =>
            b.played_on.localeCompare(a.played_on)
          )
        );
        setRoundPlayers((prev) => [...prev.filter((rp) => rp.round_id !== roundId), ...nextRp]);
        setRoundBadges((prev) => {
          const keptManual =
            payload.manualBadges === undefined
              ? prev.filter((rb) => rb.round_id === roundId && rb.source === 'manual')
              : [];
          return [
            ...prev.filter((rb) => rb.round_id !== roundId),
            ...keptManual,
            ...nextBadges,
          ];
        });
        setRoundScores((prev) => [
          ...prev.filter((rs) => rs.round_id !== roundId),
          ...payload.scores.map((s) => ({ ...s, round_id: roundId })),
        ]);
        return roundId;
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');

      let savedRoundId: string;
      const rpcRes = await supabase.rpc('save_round_with_scores', {
        p_group_id: activeGroup.id,
        p_course_id: payload.courseId,
        p_played_on: payload.playedOn,
        p_holes_played: payload.holesPlayed,
        p_scores: payload.scores,
      });

      if (!rpcRes.error && rpcRes.data) {
        savedRoundId = rpcRes.data as string;
      } else {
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
        savedRoundId = roundRow.id as string;

        const { error: delErr } = await supabase
          .from('round_scores')
          .delete()
          .eq('round_id', savedRoundId);
        if (delErr) throw delErr;

        if (payload.scores.length > 0) {
          const { error: insErr } = await supabase.from('round_scores').insert(
            payload.scores.map((s) => ({
              round_id: savedRoundId,
              player_id: s.player_id,
              hole_number: s.hole_number,
              par: s.par,
              strokes: s.strokes,
            }))
          );
          if (insErr) throw insErr;
        }

        const { error: finErr } = await supabase.rpc('finalize_round_outcomes', {
          p_round_id: savedRoundId,
        });
        if (finErr) throw finErr;
      }

      // Enregistre les badges manuels de match si fournis (1 titulaire max par badge)
      if (payload.manualBadges !== undefined) {
        const { error: mbErr } = await supabase.rpc('set_round_manual_badges', {
          p_round_id: savedRoundId,
          p_badges: payload.manualBadges,
        });
        if (mbErr) throw mbErr;
      }

      derivedRequestsRef.current.clear();
      await refreshRoundsAndStats(activeGroup.id, savedRoundId);
      return savedRoundId;
    },
    [activeGroup, isDemo, rounds, coursesById, refreshRoundsAndStats]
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
      // Nettoie les fichiers photo éventuels avant la suppression en cascade pour ne laisser aucun orphelin
      try {
        const { data: photoRows } = await supabase
          .from('round_photos')
          .select('storage_path')
          .eq('round_id', roundId);
        const paths = (photoRows ?? [])
          .map((row: { storage_path?: string }) => row.storage_path)
          .filter((p): p is string => Boolean(p));
        if (paths.length > 0) {
          await supabase.storage.from('round-photos').remove(paths);
        }
      } catch {
        // Ne bloque pas la suppression si la table ou le bucket n'existe pas encore
      }
      const { error: delErr } = await supabase.from('rounds').delete().eq('id', roundId);
      if (delErr) throw delErr;
      invalidateRoundSocialCache(roundId);
      await supabase.rpc('recompute_group_stats', { p_group_id: activeGroup.id });
      derivedRequestsRef.current.clear();
      await refreshRoundsAndStats(activeGroup.id, undefined, roundId);
    },
    [activeGroup, isDemo, refreshRoundsAndStats]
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

      if (!supabase) throw new Error('Service momentanément indisponible.');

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

      const { data: freshReviews } = await supabase
        .from('course_reviews')
        .select(SELECT_REVIEW)
        .eq('group_id', activeGroup.id);
      if (freshReviews) {
        const nextReviews = freshReviews as CourseReview[];
        setReviews(nextReviews);
        void syncCacheAfterMutation(activeGroup.id, { reviews: nextReviews });
      }
    },
    [activeGroup, currentPlayer, isDemo, syncCacheAfterMutation]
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
        setCourses((prev) =>
          [...prev, newCourse].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        );
        setHoles((prev) => [...prev, ...newHoles]);
        return newCourse;
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');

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
        .select(SELECT_COURSE)
        .single();
      if (cErr) throw cErr;

      let insertedHoles: Hole[] = [];
      if (payload.holes.length > 0) {
        const { data: holeRows, error: hErr } = await supabase
          .from('holes')
          .insert(
            payload.holes.map((h) => ({
              course_id: courseRow.id,
              hole_number: h.hole_number,
              par: h.par,
              distance_yards: h.distance_yards,
              stroke_index: h.stroke_index,
            }))
          )
          .select(SELECT_HOLE);
        if (hErr) throw hErr;
        insertedHoles = (holeRows ?? []) as Hole[];
      }

      const createdCourse = courseRow as Course;
      const nextCourses = [
        ...latestStateRef.current.courses.filter((c) => c.id !== createdCourse.id),
        createdCourse,
      ].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      setCourses(nextCourses);

      let nextHoles = latestStateRef.current.holes;
      if (insertedHoles.length > 0) {
        nextHoles = [
          ...latestStateRef.current.holes.filter((h) => h.course_id !== createdCourse.id),
          ...insertedHoles,
        ];
        setHoles(nextHoles);
      }

      if (activeGroupIdRef.current) {
        void syncCacheAfterMutation(activeGroupIdRef.current, {
          courses: nextCourses,
          holes: nextHoles,
        });
      }
      return createdCourse;
    },
    [isDemo, syncCacheAfterMutation]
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

      if (!supabase) throw new Error('Service momentanément indisponible.');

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

      const nextCourses = latestStateRef.current.courses.map((c) =>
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
      );
      setCourses(nextCourses);
      if (activeGroupIdRef.current) {
        void syncCacheAfterMutation(activeGroupIdRef.current, { courses: nextCourses });
      }
    },
    [isDemo, syncCacheAfterMutation]
  );

  const addCourseToWishlist = useCallback(
    async (payload: AddCourseWishlistPayload): Promise<void> => {
      if (!activeGroup || !currentPlayer) {
        throw new Error('Rejoins ou sélectionne un groupe pour proposer un parcours.');
      }
      const cleanNote = payload.note?.trim() ? payload.note.trim().slice(0, 280) : null;
      const cleanPrice =
        typeof payload.estimatedPrice === 'number' &&
        Number.isFinite(payload.estimatedPrice) &&
        payload.estimatedPrice >= 0
          ? Number(payload.estimatedPrice.toFixed(2))
          : null;

      if (isDemo || !supabase) {
        const entry: CourseWishlistItem = {
          group_id: activeGroup.id,
          course_id: payload.courseId,
          proposed_by: currentPlayer.id,
          note: cleanNote,
          estimated_price: cleanPrice,
          created_at: new Date().toISOString(),
        };
        setCourseWishlist((prev) => [
          entry,
          ...prev.filter(
            (w) => !(w.group_id === activeGroup.id && w.course_id === payload.courseId)
          ),
        ]);
        setCourseWishlistVotes((prev) => {
          const exists = prev.some(
            (v) =>
              v.group_id === activeGroup.id &&
              v.course_id === payload.courseId &&
              v.player_id === currentPlayer.id
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              group_id: activeGroup.id,
              course_id: payload.courseId,
              player_id: currentPlayer.id,
              created_at: new Date().toISOString(),
            },
          ];
        });
        return;
      }

      const { data: row, error: insErr } = await supabase
        .from('group_course_wishlist')
        .upsert(
          {
            group_id: activeGroup.id,
            course_id: payload.courseId,
            proposed_by: currentPlayer.id,
            note: cleanNote,
            estimated_price: cleanPrice,
          },
          { onConflict: 'group_id,course_id' }
        )
        .select(SELECT_WISHLIST)
        .single();

      if (insErr) {
        const msg = (insErr.message ?? '').toLowerCase();
        if (insErr.code === '42P01' || insErr.code === 'PGRST205' || msg.includes('schema cache')) {
          throw new Error('La liste « À faire » sera active juste après la mise à jour du club.');
        }
        throw new Error("Impossible d'ajouter ce parcours à la liste « À faire ».");
      }

      const created = row as CourseWishlistItem;
      setCourseWishlist((prev) => [
        created,
        ...prev.filter(
          (w) => !(w.group_id === activeGroup.id && w.course_id === payload.courseId)
        ),
      ]);

      // Ajoute automatiquement le vote « Chaud ! » du membre qui propose le golf
      const { error: voteErr } = await supabase
        .from('group_course_wishlist_votes')
        .upsert(
          {
            group_id: activeGroup.id,
            course_id: payload.courseId,
            player_id: currentPlayer.id,
          },
          { onConflict: 'group_id,course_id,player_id' }
        );
      if (!voteErr) {
        setCourseWishlistVotes((prev) => {
          const exists = prev.some(
            (v) =>
              v.group_id === activeGroup.id &&
              v.course_id === payload.courseId &&
              v.player_id === currentPlayer.id
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              group_id: activeGroup.id,
              course_id: payload.courseId,
              player_id: currentPlayer.id,
              created_at: new Date().toISOString(),
            },
          ];
        });
      }
      void syncCacheAfterMutation(activeGroup.id);
    },
    [activeGroup, currentPlayer, isDemo, syncCacheAfterMutation]
  );

  const removeCourseFromWishlist = useCallback(
    async (courseId: string): Promise<void> => {
      if (!activeGroup) return;

      const prevWishlist = courseWishlist;
      const prevVotes = courseWishlistVotes;
      const nextWishlist = courseWishlist.filter(
        (w) => !(w.group_id === activeGroup.id && w.course_id === courseId)
      );
      const nextVotes = courseWishlistVotes.filter(
        (v) => !(v.group_id === activeGroup.id && v.course_id === courseId)
      );
      setCourseWishlist(nextWishlist);
      setCourseWishlistVotes(nextVotes);

      if (isDemo || !supabase) return;

      const { error: delErr } = await supabase
        .from('group_course_wishlist')
        .delete()
        .eq('group_id', activeGroup.id)
        .eq('course_id', courseId);

      if (delErr) {
        setCourseWishlist(prevWishlist);
        setCourseWishlistVotes(prevVotes);
        throw new Error('Impossible de retirer ce parcours de la liste « À faire ».');
      }

      void syncCacheAfterMutation(activeGroup.id, {
        courseWishlist: nextWishlist,
        courseWishlistVotes: nextVotes,
      });
    },
    [activeGroup, courseWishlist, courseWishlistVotes, isDemo, syncCacheAfterMutation]
  );

  const toggleCourseWishlistVote = useCallback(
    async (courseId: string): Promise<void> => {
      if (!activeGroup || !currentPlayer) return;

      const alreadyVoted = courseWishlistVotes.some(
        (v) =>
          v.group_id === activeGroup.id &&
          v.course_id === courseId &&
          v.player_id === currentPlayer.id
      );

      const prevVotes = courseWishlistVotes;
      const nextVotes = alreadyVoted
        ? courseWishlistVotes.filter(
            (v) =>
              !(
                v.group_id === activeGroup.id &&
                v.course_id === courseId &&
                v.player_id === currentPlayer.id
              )
          )
        : [
            ...courseWishlistVotes,
            {
              group_id: activeGroup.id,
              course_id: courseId,
              player_id: currentPlayer.id,
              created_at: new Date().toISOString(),
            },
          ];
      setCourseWishlistVotes(nextVotes);

      if (isDemo || !supabase) return;

      if (alreadyVoted) {
        const { error: delErr } = await supabase
          .from('group_course_wishlist_votes')
          .delete()
          .eq('group_id', activeGroup.id)
          .eq('course_id', courseId)
          .eq('player_id', currentPlayer.id);
        if (delErr) {
          setCourseWishlistVotes(prevVotes);
          return;
        }
      } else {
        const { error: insErr } = await supabase
          .from('group_course_wishlist_votes')
          .insert({
            group_id: activeGroup.id,
            course_id: courseId,
            player_id: currentPlayer.id,
          });
        if (insErr) {
          setCourseWishlistVotes(prevVotes);
          return;
        }
      }

      void syncCacheAfterMutation(activeGroup.id, { courseWishlistVotes: nextVotes });
    },
    [activeGroup, courseWishlistVotes, currentPlayer, isDemo, syncCacheAfterMutation]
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

  const selectGroup = useCallback(
    (nextGroupId: string) => {
      if (activeGroupIdRef.current === nextGroupId) return;
      activeGroupIdRef.current = nextGroupId;
      derivedRequestsRef.current.clear();
      setActiveGroupId(nextGroupId);
      if (!isDemo) {
        setDuelsBySeason({});
        setSeasonTitlesByYear({});
      }
    },
    [isDemo]
  );

  const joinGroupByCode = useCallback(
    async (inviteCode: string) => {
      if (isDemo) {
        const clean = inviteCode.trim().toUpperCase();
        const found = groups.find((g) => g.invite_code.toUpperCase() === clean);
        if (found) {
          activeGroupIdRef.current = found.id;
          loadedGroupIdRef.current = found.id;
          setActiveGroupId(found.id);
          return;
        }
        throw new Error('En mode démo, utilise le code TEE2BEER ou crée un nouveau groupe.');
      }
      if (!supabase) throw new Error('Service momentanément indisponible.');
      const { data, error: joinErr } = await supabase.rpc('join_group_by_invite_code', {
        p_invite_code: inviteCode,
      });
      if (joinErr) throw joinErr;
      const joinedGroupId = typeof data === 'string' ? data : undefined;
      if (joinedGroupId) {
        activeGroupIdRef.current = joinedGroupId;
        loadedGroupIdRef.current = joinedGroupId;
        derivedRequestsRef.current.clear();
        setDuelsBySeason({});
        setSeasonTitlesByYear({});
        setActiveGroupId(joinedGroupId);
      }
      await refresh(joinedGroupId);
    },
    [isDemo, groups, refresh]
  );

  const createGroup = useCallback(
    async (name: string): Promise<Group> => {
      const clean = name.trim();
      if (clean.length < 2) {
        throw new Error('Indique un nom de groupe (2 caractères minimum).');
      }

      if (isDemo) {
        const demo = await import('../lib/demoData');
        const owner = currentPlayer ?? demo.DEMO_PLAYERS[0];
        const randomCode = Math.random().toString(36).slice(2, 10).toUpperCase();
        const newGroup: Group = {
          id: `g-demo-${Date.now()}`,
          name: clean,
          invite_code: randomCode,
          created_by: owner.id,
        };
        activeGroupIdRef.current = newGroup.id;
        loadedGroupIdRef.current = newGroup.id;
        derivedRequestsRef.current.clear();
        setGroups((prev) => [...prev, newGroup]);
        setMembers((prev) => [
          ...prev,
          {
            group_id: newGroup.id,
            player_id: owner.id,
            role: 'owner',
            player: owner,
          },
        ]);
        setActiveGroupId(newGroup.id);
        return newGroup;
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');
      const { data, error: createErr } = await supabase.rpc('create_group', {
        p_name: clean,
      });
      if (createErr) throw createErr;

      const created = data as Group;
      if (created?.id) {
        activeGroupIdRef.current = created.id;
        loadedGroupIdRef.current = created.id;
        derivedRequestsRef.current.clear();
        setGroups((prev) => (prev.some((g) => g.id === created.id) ? prev : [...prev, created]));
        setDuelsBySeason({});
        setSeasonTitlesByYear({});
        setActiveGroupId(created.id);
      }
      await refresh(created?.id);
      return created;
    },
    [isDemo, currentPlayer, refresh]
  );

  const addGuestToGroup = useCallback(
    async (displayName: string): Promise<void> => {
      if (!activeGroup) throw new Error('Aucun groupe actif.');
      const clean = displayName.trim();
      if (clean.length < 2) {
        throw new Error('Indique le prénom ou surnom du joueur (2 caractères minimum).');
      }

      if (isDemo) {
        const guest: Player = {
          id: `p-demo-guest-${Date.now()}`,
          auth_user_id: null,
          display_name: clean,
          email: null,
          must_change_password: false,
          is_guest: true,
        };
        setMembers((prev) => [
          ...prev,
          {
            group_id: activeGroup.id,
            player_id: guest.id,
            role: 'member',
            player: guest,
          },
        ]);
        return;
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');
      const { error: guestErr } = await supabase.rpc('add_guest_to_group', {
        p_group_id: activeGroup.id,
        p_display_name: clean,
      });
      if (guestErr) throw guestErr;

      const { data: freshMembers } = await supabase
        .from('group_members')
        .select(`group_id, player_id, role, joined_at, player:players(${SELECT_MEMBER_PLAYER})`)
        .eq('group_id', activeGroup.id);
      if (freshMembers) {
        const nextMembers = freshMembers as unknown as GroupMember[];
        setMembers(nextMembers);
        void syncCacheAfterMutation(activeGroup.id, { members: nextMembers });
      }
    },
    [activeGroup, isDemo, syncCacheAfterMutation]
  );

  const removeMemberFromGroup = useCallback(
    async (groupId: string, playerId: string): Promise<void> => {
      if (currentPlayer && playerId === currentPlayer.id) {
        throw new Error('Utilise « Quitter le groupe » pour quitter toi-même.');
      }

      if (isDemo || !supabase) {
        setMembers((prev) =>
          prev.filter((m) => !(m.group_id === groupId && m.player_id === playerId))
        );
        return;
      }

      const { error: remErr } = await supabase.rpc('remove_group_member', {
        p_group_id: groupId,
        p_player_id: playerId,
      });
      if (remErr) {
        const msg = (remErr.message ?? '').toLowerCase();
        if (remErr.code === '42883' || msg.includes('could not find the function')) {
          // Repli direct si la migration 0014 n'est pas encore appliquée (politique group_members_delete_owner déjà existante)
          const { error: delErr } = await supabase
            .from('group_members')
            .delete()
            .eq('group_id', groupId)
            .eq('player_id', playerId);
          if (delErr) {
            throw new Error('Impossible de retirer ce membre du groupe.');
          }
        } else {
          throw new Error(remErr.message || 'Impossible de retirer ce membre du groupe.');
        }
      }

      const nextMembers = latestStateRef.current.members.filter(
        (m) => !(m.group_id === groupId && m.player_id === playerId)
      );
      setMembers(nextMembers);
      void syncCacheAfterMutation(groupId, { members: nextMembers });
    },
    [currentPlayer, isDemo, syncCacheAfterMutation]
  );

  const leaveGroup = useCallback(
    async (groupId: string): Promise<void> => {
      if (!currentPlayer) return;

      const remainingGroups = groups.filter((g) => g.id !== groupId);
      const nextGroupId =
        activeGroupIdRef.current === groupId
          ? remainingGroups[0]?.id ?? null
          : activeGroupIdRef.current;

      if (isDemo || !supabase) {
        setGroups(remainingGroups);
        setMembers((prev) =>
          prev.filter((m) => !(m.group_id === groupId && m.player_id === currentPlayer.id))
        );
        activeGroupIdRef.current = nextGroupId;
        loadedGroupIdRef.current = nextGroupId;
        setActiveGroupId(nextGroupId);
        return;
      }

      const { error: leaveErr } = await supabase.rpc('leave_group', {
        p_group_id: groupId,
      });
      if (leaveErr) {
        const msg = (leaveErr.message ?? '').toLowerCase();
        if (leaveErr.code === '42883' || msg.includes('could not find the function')) {
          throw new Error(
            'La fonction « Quitter le groupe » sera active juste après la mise à jour du club.'
          );
        }
        throw new Error(leaveErr.message || 'Impossible de quitter ce groupe pour le moment.');
      }

      derivedRequestsRef.current.clear();
      activeGroupIdRef.current = nextGroupId;
      loadedGroupIdRef.current = nextGroupId;
      setGroups(remainingGroups);
      setActiveGroupId(nextGroupId);
      await refresh(nextGroupId ?? undefined, { force: true });
    },
    [currentPlayer, groups, isDemo, refresh]
  );

  const saveClubDistances = useCallback(
    async (next: ClubDistances): Promise<{ persistedToServer: boolean }> => {
      if (!currentPlayer) throw new Error('Profil joueur introuvable.');
      const cleaned = sanitizeClubDistances(next);

      const applyLocalState = () => {
        setCurrentPlayer((prev) => (prev ? { ...prev, club_distances: cleaned } : prev));
        setMembers((prev) =>
          prev.map((m) =>
            m.player_id === currentPlayer.id && m.player
              ? { ...m, player: { ...m.player, club_distances: cleaned } }
              : m
          )
        );
      };

      if (isDemo) {
        applyLocalState();
        return { persistedToServer: true };
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');

      const { data, error: rpcErr } = await supabase.rpc('update_my_club_distances', {
        p_distances: cleaned,
      });

      if (!rpcErr) {
        const persisted = sanitizeClubDistances(
          (data as Record<string, unknown> | null) ?? cleaned
        );
        writeLocalClubDistances(currentPlayer.id, persisted);
        const nextPlayer: Player = { ...currentPlayer, club_distances: persisted };
        const nextMembers = latestStateRef.current.members.map((m) =>
          m.player_id === currentPlayer.id && m.player
            ? { ...m, player: { ...m.player, club_distances: persisted } }
            : m
        );
        setCurrentPlayer(nextPlayer);
        setMembers(nextMembers);
        if (activeGroupIdRef.current) {
          void syncCacheAfterMutation(activeGroupIdRef.current, {
            currentPlayer: nextPlayer,
            members: nextMembers,
          });
        }
        return { persistedToServer: true };
      }

      // Si la migration SQL 0009 n'est pas encore exécutée, bascule proprement en local sans erreur bloquante
      const errCode = (rpcErr as { code?: string }).code ?? '';
      const errMsg = rpcErr.message ?? '';
      if (
        errCode === 'PGRST202' ||
        errCode === '42883' ||
        errCode === '42703' ||
        /update_my_club_distances|club_distances/i.test(errMsg)
      ) {
        writeLocalClubDistances(currentPlayer.id, cleaned);
        applyLocalState();
        return { persistedToServer: false };
      }

      throw rpcErr;
    },
    [currentPlayer, isDemo, syncCacheAfterMutation]
  );

  // Synchronise l'avatar personnalisé (public.players.avatar_config > user_metadata Auth > localStorage)
  useEffect(() => {
    if (!currentPlayer) {
      setAvatarConfig(DEFAULT_AVATAR_CONFIG);
      return;
    }
    const dbAvatar = currentPlayer.avatar_config;
    const metaAvatar = (
      session?.user?.user_metadata as { tee2beer_avatar?: unknown } | undefined
    )?.tee2beer_avatar;
    const rawAvatar = dbAvatar ?? metaAvatar;
    if (rawAvatar) {
      const sanitized = sanitizeAvatarConfig(rawAvatar);
      setAvatarConfig(sanitized);
      writeLocalAvatar(currentPlayer.id, sanitized);
    } else {
      setAvatarConfig(readLocalAvatar(currentPlayer.id));
    }
  }, [currentPlayer?.id, currentPlayer?.avatar_config, session?.user?.user_metadata]);

  const updateMyProfile = useCallback(
    async (payload: { displayName: string; avatar: PlayerAvatarConfig }): Promise<void> => {
      if (!currentPlayer) throw new Error('Profil joueur introuvable.');
      const cleanName = payload.displayName.trim();
      if (cleanName.length < 2 || cleanName.length > 50) {
        throw new Error('Le nom doit contenir entre 2 et 50 caractères.');
      }
      const cleanAvatar = sanitizeAvatarConfig(payload.avatar);

      writeLocalAvatar(currentPlayer.id, cleanAvatar);
      setAvatarConfig(cleanAvatar);

      const nextPlayer: Player = {
        ...currentPlayer,
        display_name: cleanName,
        avatar_config: cleanAvatar,
      };
      const nextMembers = latestStateRef.current.members.map((m) =>
        m.player_id === currentPlayer.id && m.player
          ? { ...m, player: { ...m.player, display_name: cleanName, avatar_config: cleanAvatar } }
          : m
      );

      if (isDemo) {
        setCurrentPlayer(nextPlayer);
        setMembers(nextMembers);
        return;
      }

      if (!supabase) throw new Error('Service momentanément indisponible.');

      const { error: playerErr } = await supabase
        .from('players')
        .update({ display_name: cleanName, avatar_config: cleanAvatar })
        .eq('id', currentPlayer.id);
      if (playerErr) throw playerErr;

      setCurrentPlayer(nextPlayer);
      setMembers(nextMembers);
      if (activeGroupIdRef.current) {
        void syncCacheAfterMutation(activeGroupIdRef.current, {
          currentPlayer: nextPlayer,
          members: nextMembers,
        });
      }
    },
    [currentPlayer, isDemo, syncCacheAfterMutation]
  );

  const toggleDemoFirstLoginModal = useCallback(() => {
    if (!isDemo) return;
    setCurrentPlayer((prev) =>
      prev ? { ...prev, must_change_password: !prev.must_change_password } : prev
    );
  }, [isDemo]);

  // Filtrage propre par groupe actif (essentiel en mode démo multi-groupes)
  const scopedMembers = useMemo(
    () => (activeGroup ? members.filter((m) => m.group_id === activeGroup.id) : members),
    [members, activeGroup]
  );
  const scopedReviews = useMemo(
    () => (activeGroup ? reviews.filter((r) => r.group_id === activeGroup.id) : reviews),
    [reviews, activeGroup]
  );
  const scopedRounds = useMemo(
    () => (activeGroup ? rounds.filter((r) => r.group_id === activeGroup.id) : rounds),
    [rounds, activeGroup]
  );
  const scopedRoundIds = useMemo(() => new Set(scopedRounds.map((r) => r.id)), [scopedRounds]);
  const scopedRoundPlayers = useMemo(
    () => roundPlayers.filter((rp) => scopedRoundIds.has(rp.round_id)),
    [roundPlayers, scopedRoundIds]
  );
  const scopedRoundScores = useMemo(
    () => roundScores.filter((rs) => scopedRoundIds.has(rs.round_id)),
    [roundScores, scopedRoundIds]
  );
  const scopedRoundBadges = useMemo(
    () => roundBadges.filter((rb) => scopedRoundIds.has(rb.round_id)),
    [roundBadges, scopedRoundIds]
  );
  const scopedPlayerStats = useMemo(
    () => (activeGroup ? playerStats.filter((st) => st.group_id === activeGroup.id) : playerStats),
    [playerStats, activeGroup]
  );
  const scopedDuelsBySeason = useMemo(() => {
    if (isDemo && activeGroup && activeGroup.id !== DEMO_GROUP_ID) return EMPTY_DUELS_BY_SEASON;
    return duelsBySeason;
  }, [isDemo, activeGroup, duelsBySeason]);
  const scopedSeasonTitlesByYear = useMemo(() => {
    if (isDemo && activeGroup && activeGroup.id !== DEMO_GROUP_ID) return EMPTY_TITLES_BY_YEAR;
    return seasonTitlesByYear;
  }, [isDemo, activeGroup, seasonTitlesByYear]);

  const scopedPlayersById = useMemo(() => {
    const map: Record<string, Player> = { ...playersById };
    for (const m of scopedMembers) {
      if (m.player) map[m.player.id] = m.player;
    }
    return map;
  }, [playersById, scopedMembers]);
  const scopedCourseWishlist = useMemo(
    () =>
      activeGroup
        ? courseWishlist.filter((w) => w.group_id === activeGroup.id)
        : courseWishlist,
    [courseWishlist, activeGroup]
  );
  const scopedCourseWishlistVotes = useMemo(
    () =>
      activeGroup
        ? courseWishlistVotes.filter((v) => v.group_id === activeGroup.id)
        : courseWishlistVotes,
    [courseWishlistVotes, activeGroup]
  );

  return {
    loading,
    initialLoadSettled,
    error,
    currentPlayer,
    avatarConfig,
    groups,
    activeGroup,
    setActiveGroupId: selectGroup,
    members: scopedMembers,
    playersById: scopedPlayersById,
    courses,
    coursesById,
    holes,
    reviews: scopedReviews,
    courseWishlist: scopedCourseWishlist,
    courseWishlistVotes: scopedCourseWishlistVotes,
    rounds: scopedRounds,
    roundPlayers: scopedRoundPlayers,
    roundScores: scopedRoundScores,
    roundBadges: scopedRoundBadges,
    playerStats: scopedPlayerStats,
    duelsBySeason: scopedDuelsBySeason,
    seasonTitlesByYear: scopedSeasonTitlesByYear,
    loadSeasonDerived,
    ensureHoles,
    ensureRoundScores,
    ensureAllRoundScores,
    refresh,
    saveRound,
    deleteRound,
    upsertReview,
    createCourseWithHoles,
    updateCourseGeo,
    addCourseToWishlist,
    removeCourseFromWishlist,
    toggleCourseWishlistVote,
    completeFirstPasswordChange,
    joinGroupByCode,
    createGroup,
    addGuestToGroup,
    removeMemberFromGroup,
    leaveGroup,
    saveClubDistances,
    updateMyProfile,
    toggleDemoFirstLoginModal,
  };
}
