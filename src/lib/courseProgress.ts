import type { Course, Hole, Round, RoundPlayer, RoundScore } from './database.types';

export interface PlayerCourseRoundRow {
  roundId: string;
  playedOn: string;
  holesPlayed: number;
  holesCompleted: number;
  scoresByHole: Record<number, number>;
  totalStrokes: number;
  parTotal: number;
  diffToPar: number;
  equiv18: number;
}

export interface PlayerCourseHoleStat {
  holeNumber: number;
  par: number;
  attempts: number;
  avgStrokes: number | null;
  avgDiffToPar: number | null;
  bestStrokes: number | null;
}

export interface PlayerCourseProgress {
  holeNumbers: number[];
  parByHole: Record<number, number>;
  parTotalCourse: number;
  rows: PlayerCourseRoundRow[];
  holeStats: PlayerCourseHoleStat[];
  roundsCount: number;
  bestEquiv18: number | null;
  avgEquiv18: number | null;
  /** Delta d'équivalent 18 trous entre la dernière partie et la première (négatif = progrès). */
  trendDeltaEquiv18: number | null;
  eclecticTotal: number | null;
  eclecticHolesCount: number;
  favoriteHole: PlayerCourseHoleStat | null;
  nemesisHole: PlayerCourseHoleStat | null;
}

/**
 * Construit le tableau chronologique des parties du joueur actif sur un parcours donné
 * afin de comparer chaque trou dans le temps (moyenne par trou, record éclectique, tendance).
 */
export function buildPlayerCourseProgress(params: {
  course: Course;
  holes: Hole[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  playerId: string | null;
}): PlayerCourseProgress {
  const { course, holes, rounds, roundPlayers, roundScores, playerId } = params;

  const courseRoundsAsc = rounds
    .filter((r) => r.course_id === course.id)
    .sort((a, b) => a.played_on.localeCompare(b.played_on));

  const courseRoundIds = new Set(courseRoundsAsc.map((r) => r.id));

  const parByHole: Record<number, number> = {};
  let maxHole = Math.max(course.hole_count || 0, 0);

  for (const h of holes) {
    if (h.course_id === course.id) {
      parByHole[h.hole_number] = h.par;
      if (h.hole_number > maxHole) maxHole = h.hole_number;
    }
  }

  // Index des scores du joueur actif pour ce parcours
  const scoresByRound = new Map<string, RoundScore[]>();
  if (playerId) {
    for (const s of roundScores) {
      if (!courseRoundIds.has(s.round_id)) continue;
      if (!parByHole[s.hole_number] && s.par > 0) {
        parByHole[s.hole_number] = s.par;
      }
      if (s.hole_number > maxHole) maxHole = s.hole_number;

      if (s.player_id === playerId) {
        const list = scoresByRound.get(s.round_id) ?? [];
        list.push(s);
        scoresByRound.set(s.round_id, list);
      }
    }
  }

  const rpByRound = new Map<string, RoundPlayer>();
  if (playerId) {
    for (const rp of roundPlayers) {
      if (rp.player_id === playerId && courseRoundIds.has(rp.round_id)) {
        rpByRound.set(rp.round_id, rp);
      }
    }
  }

  const rows: PlayerCourseRoundRow[] = [];
  if (playerId) {
    for (const round of courseRoundsAsc) {
      const pScores = scoresByRound.get(round.id) ?? [];
      const rp = rpByRound.get(round.id);
      if (pScores.length === 0 && !rp) continue;

      const scoresByHole: Record<number, number> = {};
      let computedTotal = 0;
      let computedPar = 0;
      for (const s of pScores) {
        scoresByHole[s.hole_number] = s.strokes;
        computedTotal += s.strokes;
        computedPar += s.par || parByHole[s.hole_number] || 4;
      }

      const holesCompleted = rp?.holes_completed ?? pScores.length;
      const totalStrokes = rp?.total_strokes ?? computedTotal;
      const parTotal = rp?.par_total ?? computedPar;
      const equiv18 =
        rp?.equiv_18 ??
        (holesCompleted > 0 ? Math.round(((totalStrokes * 18) / holesCompleted) * 10) / 10 : totalStrokes);

      if (holesCompleted <= 0) continue;

      rows.push({
        roundId: round.id,
        playedOn: round.played_on,
        holesPlayed: round.holes_played,
        holesCompleted,
        scoresByHole,
        totalStrokes,
        parTotal,
        diffToPar: totalStrokes - parTotal,
        equiv18,
      });
    }
  }

  const holeNumbers = Array.from({ length: Math.max(maxHole, 0) }, (_, i) => i + 1);
  for (const h of holeNumbers) {
    if (!parByHole[h]) parByHole[h] = 4;
  }
  const parTotalCourse = holeNumbers.reduce((acc, h) => acc + parByHole[h], 0);

  const holeStats: PlayerCourseHoleStat[] = holeNumbers.map((h) => {
    const par = parByHole[h] ?? 4;
    const vals: number[] = [];
    for (const row of rows) {
      const v = row.scoresByHole[h];
      if (typeof v === 'number' && v > 0) vals.push(v);
    }
    if (vals.length === 0) {
      return {
        holeNumber: h,
        par,
        attempts: 0,
        avgStrokes: null,
        avgDiffToPar: null,
        bestStrokes: null,
      };
    }
    const sum = vals.reduce((a, b) => a + b, 0);
    const avg = Math.round((sum / vals.length) * 10) / 10;
    const avgDiff = Math.round((sum / vals.length - par) * 10) / 10;
    const best = Math.min(...vals);
    return {
      holeNumber: h,
      par,
      attempts: vals.length,
      avgStrokes: avg,
      avgDiffToPar: avgDiff,
      bestStrokes: best,
    };
  });

  const roundsCount = rows.length;
  const bestEquiv18 =
    roundsCount > 0 ? Math.min(...rows.map((r) => r.equiv18)) : null;
  const avgEquiv18 =
    roundsCount > 0
      ? Math.round((rows.reduce((acc, r) => acc + r.equiv18, 0) / roundsCount) * 10) / 10
      : null;
  const trendDeltaEquiv18 =
    roundsCount >= 2
      ? Math.round((rows[roundsCount - 1].equiv18 - rows[0].equiv18) * 10) / 10
      : null;

  const playedHoleStats = holeStats.filter((hs) => hs.bestStrokes !== null);
  const eclecticHolesCount = playedHoleStats.length;
  const eclecticTotal =
    eclecticHolesCount > 0
      ? playedHoleStats.reduce((acc, hs) => acc + (hs.bestStrokes ?? 0), 0)
      : null;

  let favoriteHole: PlayerCourseHoleStat | null = null;
  let nemesisHole: PlayerCourseHoleStat | null = null;

  if (playedHoleStats.length >= 2) {
    const sorted = [...playedHoleStats].sort((a, b) => {
      const diff = (a.avgDiffToPar ?? 0) - (b.avgDiffToPar ?? 0);
      if (diff !== 0) return diff;
      return a.holeNumber - b.holeNumber;
    });
    favoriteHole = sorted[0];
    nemesisHole = sorted[sorted.length - 1];
    if (favoriteHole.holeNumber === nemesisHole.holeNumber) {
      nemesisHole = null;
    }
  }

  return {
    holeNumbers,
    parByHole,
    parTotalCourse,
    rows,
    holeStats,
    roundsCount,
    bestEquiv18,
    avgEquiv18,
    trendDeltaEquiv18,
    eclecticTotal,
    eclecticHolesCount,
    favoriteHole,
    nemesisHole,
  };
}
