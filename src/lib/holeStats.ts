import type { RoundScore } from './database.types';

export type TrackedPar = 3 | 4 | 5;

export interface ParBreakdown {
  par: TrackedPar;
  holesPlayed: number;
  expectedStrokes: number | null;
  expectedToPar: number | null;
  eagles: number;
  birdies: number;
  pars: number;
  bogeys: number;
  doublePlus: number;
}

export interface PlayerHolePerformance {
  totalHoles: number;
  totals: {
    eagles: number;
    birdies: number;
    pars: number;
    parsOrBetter: number;
  };
  byPar: Record<TrackedPar, ParBreakdown>;
}

const TRACKED_PARS: TrackedPar[] = [3, 4, 5];

/**
 * Calcule les statistiques trou par trou d'un joueur (filtrées sur les parties de la période) :
 * - Compteurs d'Eagles (<= par-2), Birdies (par-1) et Pars (= par) par Par 3, Par 4 et Par 5 + Total.
 * - Espérance de nombre de coups (moyenne) sur Par 3, Par 4 et Par 5.
 */
export function computePlayerHolePerformance(
  roundScores: RoundScore[],
  playerId: string,
  scopedRoundIds: Set<string>
): PlayerHolePerformance {
  const accum: Record<
    TrackedPar,
    {
      holes: number;
      strokesSum: number;
      eagles: number;
      birdies: number;
      pars: number;
      bogeys: number;
      doublePlus: number;
    }
  > = {
    3: { holes: 0, strokesSum: 0, eagles: 0, birdies: 0, pars: 0, bogeys: 0, doublePlus: 0 },
    4: { holes: 0, strokesSum: 0, eagles: 0, birdies: 0, pars: 0, bogeys: 0, doublePlus: 0 },
    5: { holes: 0, strokesSum: 0, eagles: 0, birdies: 0, pars: 0, bogeys: 0, doublePlus: 0 },
  };

  let totalHoles = 0;
  let totalEagles = 0;
  let totalBirdies = 0;
  let totalPars = 0;

  for (const rs of roundScores) {
    if (rs.player_id !== playerId || !scopedRoundIds.has(rs.round_id)) continue;

    totalHoles += 1;
    const diff = rs.strokes - rs.par;
    const isEagle = diff <= -2;
    const isBirdie = diff === -1;
    const isPar = diff === 0;
    const isBogey = diff === 1;

    if (isEagle) totalEagles += 1;
    else if (isBirdie) totalBirdies += 1;
    else if (isPar) totalPars += 1;

    if (rs.par === 3 || rs.par === 4 || rs.par === 5) {
      const bucket = accum[rs.par];
      bucket.holes += 1;
      bucket.strokesSum += rs.strokes;
      if (isEagle) bucket.eagles += 1;
      else if (isBirdie) bucket.birdies += 1;
      else if (isPar) bucket.pars += 1;
      else if (isBogey) bucket.bogeys += 1;
      else bucket.doublePlus += 1;
    }
  }

  const byPar = {} as Record<TrackedPar, ParBreakdown>;
  for (const par of TRACKED_PARS) {
    const b = accum[par];
    const expected = b.holes > 0 ? b.strokesSum / b.holes : null;
    byPar[par] = {
      par,
      holesPlayed: b.holes,
      expectedStrokes: expected,
      expectedToPar: expected !== null ? expected - par : null,
      eagles: b.eagles,
      birdies: b.birdies,
      pars: b.pars,
      bogeys: b.bogeys,
      doublePlus: b.doublePlus,
    };
  }

  return {
    totalHoles,
    totals: {
      eagles: totalEagles,
      birdies: totalBirdies,
      pars: totalPars,
      parsOrBetter: totalEagles + totalBirdies + totalPars,
    },
    byPar,
  };
}
