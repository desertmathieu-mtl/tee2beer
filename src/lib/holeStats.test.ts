import { describe, expect, it } from 'vitest';
import type { RoundScore } from './database.types';
import { computePlayerHolePerformance } from './holeStats';

describe('computePlayerHolePerformance', () => {
  const sampleScores: RoundScore[] = [
    // Par 3 : 2 (birdie), 3 (par), 5 (double) -> moy = 10/3 = 3.333
    { round_id: 'r1', player_id: 'p1', hole_number: 1, par: 3, strokes: 2 },
    { round_id: 'r1', player_id: 'p1', hole_number: 2, par: 3, strokes: 3 },
    { round_id: 'r1', player_id: 'p1', hole_number: 3, par: 3, strokes: 5 },
    // Par 4 : 2 (eagle), 4 (par), 5 (bogey), 6 (double) -> moy = 17/4 = 4.25
    { round_id: 'r1', player_id: 'p1', hole_number: 4, par: 4, strokes: 2 },
    { round_id: 'r1', player_id: 'p1', hole_number: 5, par: 4, strokes: 4 },
    { round_id: 'r1', player_id: 'p1', hole_number: 6, par: 4, strokes: 5 },
    { round_id: 'r1', player_id: 'p1', hole_number: 7, par: 4, strokes: 6 },
    // Par 5 : 3 (eagle), 4 (birdie), 5 (par), 7 (double) -> moy = 19/4 = 4.75
    { round_id: 'r2', player_id: 'p1', hole_number: 8, par: 5, strokes: 3 },
    { round_id: 'r2', player_id: 'p1', hole_number: 9, par: 5, strokes: 4 },
    { round_id: 'r2', player_id: 'p1', hole_number: 10, par: 5, strokes: 5 },
    { round_id: 'r2', player_id: 'p1', hole_number: 11, par: 5, strokes: 7 },
    // Autre joueur (ignoré)
    { round_id: 'r1', player_id: 'p2', hole_number: 1, par: 3, strokes: 1 },
    // Autre saison / partie hors scope (ignorée)
    { round_id: 'r-other', player_id: 'p1', hole_number: 1, par: 3, strokes: 3 },
  ];

  it('aggregates eagles, birdies, pars and expected strokes per Par 3/4/5', () => {
    const perf = computePlayerHolePerformance(sampleScores, 'p1', new Set(['r1', 'r2']));

    expect(perf.totalHoles).toBe(11);
    expect(perf.totals).toEqual({
      eagles: 2,
      birdies: 2,
      pars: 3,
      parsOrBetter: 7,
    });

    expect(perf.byPar[3].holesPlayed).toBe(3);
    expect(perf.byPar[3].expectedStrokes).toBeCloseTo(10 / 3, 4);
    expect(perf.byPar[3].expectedToPar).toBeCloseTo(1 / 3, 4);
    expect(perf.byPar[3]).toMatchObject({ eagles: 0, birdies: 1, pars: 1, bogeys: 0, doublePlus: 1 });

    expect(perf.byPar[4].holesPlayed).toBe(4);
    expect(perf.byPar[4].expectedStrokes).toBeCloseTo(4.25, 4);
    expect(perf.byPar[4].expectedToPar).toBeCloseTo(0.25, 4);
    expect(perf.byPar[4]).toMatchObject({ eagles: 1, birdies: 0, pars: 1, bogeys: 1, doublePlus: 1 });

    expect(perf.byPar[5].holesPlayed).toBe(4);
    expect(perf.byPar[5].expectedStrokes).toBeCloseTo(4.75, 4);
    expect(perf.byPar[5].expectedToPar).toBeCloseTo(-0.25, 4);
    expect(perf.byPar[5]).toMatchObject({ eagles: 1, birdies: 1, pars: 1, bogeys: 0, doublePlus: 1 });
  });

  it('returns null expectations when no holes were played', () => {
    const perf = computePlayerHolePerformance(sampleScores, 'p1', new Set());
    expect(perf.totalHoles).toBe(0);
    expect(perf.byPar[3].expectedStrokes).toBeNull();
    expect(perf.byPar[4].expectedStrokes).toBeNull();
    expect(perf.byPar[5].expectedStrokes).toBeNull();
  });
});
