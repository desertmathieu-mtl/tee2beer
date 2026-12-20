import { describe, expect, it } from 'vitest';
import { buildPlayerCourseProgress } from './courseProgress';
import type { Course, Hole, Round, RoundPlayer, RoundScore } from './database.types';

const COURSE: Course = {
  id: 'c-1',
  name: 'Golf Test',
  hole_count: 3,
  par_total: 12,
  course_rating: null,
  slope_rating: null,
  latitude: null,
  longitude: null,
};

const HOLES: Hole[] = [
  { id: 'h-1', course_id: 'c-1', hole_number: 1, par: 4, stroke_index: 1, distance_yards: 360 },
  { id: 'h-2', course_id: 'c-1', hole_number: 2, par: 3, stroke_index: 2, distance_yards: 150 },
  { id: 'h-3', course_id: 'c-1', hole_number: 3, par: 5, stroke_index: 3, distance_yards: 490 },
];

const ROUNDS: Round[] = [
  {
    id: 'r-new',
    group_id: 'g-1',
    course_id: 'c-1',
    played_on: '2026-08-15',
    holes_played: 3,
    stroke_winner_id: 'p-1',
    hole_play_winner_id: 'p-1',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
  {
    id: 'r-old',
    group_id: 'g-1',
    course_id: 'c-1',
    played_on: '2025-07-10',
    holes_played: 3,
    stroke_winner_id: 'p-2',
    hole_play_winner_id: 'p-2',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
  {
    id: 'r-other-player',
    group_id: 'g-1',
    course_id: 'c-1',
    played_on: '2025-09-01',
    holes_played: 3,
    stroke_winner_id: 'p-2',
    hole_play_winner_id: 'p-2',
    remontada_player_id: null,
    house_of_cards_player_id: null,
  },
];

const ROUND_PLAYERS: RoundPlayer[] = [
  { round_id: 'r-old', player_id: 'p-1', holes_completed: 3, total_strokes: 16, par_total: 12, equiv_18: 96, score_differential: 24, is_whs_exact: false },
  { round_id: 'r-new', player_id: 'p-1', holes_completed: 3, total_strokes: 13, par_total: 12, equiv_18: 78, score_differential: 6, is_whs_exact: false },
  { round_id: 'r-other-player', player_id: 'p-2', holes_completed: 3, total_strokes: 14, par_total: 12, equiv_18: 84, score_differential: 12, is_whs_exact: false },
];

const ROUND_SCORES: RoundScore[] = [
  // r-old (p-1): 6, 3, 7 = 16
  { id: 's1', round_id: 'r-old', player_id: 'p-1', hole_number: 1, par: 4, strokes: 6 },
  { id: 's2', round_id: 'r-old', player_id: 'p-1', hole_number: 2, par: 3, strokes: 3 },
  { id: 's3', round_id: 'r-old', player_id: 'p-1', hole_number: 3, par: 5, strokes: 7 },
  // r-new (p-1): 4, 3, 6 = 13
  { id: 's4', round_id: 'r-new', player_id: 'p-1', hole_number: 1, par: 4, strokes: 4 },
  { id: 's5', round_id: 'r-new', player_id: 'p-1', hole_number: 2, par: 3, strokes: 3 },
  { id: 's6', round_id: 'r-new', player_id: 'p-1', hole_number: 3, par: 5, strokes: 6 },
  // r-other-player (p-2 only)
  { id: 's7', round_id: 'r-other-player', player_id: 'p-2', hole_number: 1, par: 4, strokes: 5 },
  { id: 's8', round_id: 'r-other-player', player_id: 'p-2', hole_number: 2, par: 3, strokes: 4 },
  { id: 's9', round_id: 'r-other-player', player_id: 'p-2', hole_number: 3, par: 5, strokes: 5 },
];

describe('buildPlayerCourseProgress', () => {
  it('orders active player rounds chronologically and computes hole averages, eclectic best, and trend', () => {
    const progress = buildPlayerCourseProgress({
      course: COURSE,
      holes: HOLES,
      rounds: ROUNDS,
      roundPlayers: ROUND_PLAYERS,
      roundScores: ROUND_SCORES,
      playerId: 'p-1',
    });

    // Only p-1's 2 rounds, sorted chronologically (oldest -> newest)
    expect(progress.roundsCount).toBe(2);
    expect(progress.rows.map((r) => r.roundId)).toEqual(['r-old', 'r-new']);

    // Trend: 78 - 96 = -18 (en progrès!)
    expect(progress.trendDeltaEquiv18).toBe(-18);
    expect(progress.bestEquiv18).toBe(78);
    expect(progress.avgEquiv18).toBe(87);

    // Hole averages & bests:
    // H1 (par 4): 6, 4 => avg 5.0 (+1.0), best 4
    // H2 (par 3): 3, 3 => avg 3.0 (0.0), best 3
    // H3 (par 5): 7, 6 => avg 6.5 (+1.5), best 6
    expect(progress.holeStats[0]).toMatchObject({ holeNumber: 1, avgStrokes: 5, avgDiffToPar: 1, bestStrokes: 4 });
    expect(progress.holeStats[1]).toMatchObject({ holeNumber: 2, avgStrokes: 3, avgDiffToPar: 0, bestStrokes: 3 });
    expect(progress.holeStats[2]).toMatchObject({ holeNumber: 3, avgStrokes: 6.5, avgDiffToPar: 1.5, bestStrokes: 6 });

    // Eclectic total: 4 + 3 + 6 = 13
    expect(progress.eclecticTotal).toBe(13);
    expect(progress.favoriteHole?.holeNumber).toBe(2);
    expect(progress.nemesisHole?.holeNumber).toBe(3);
  });

  it('returns empty rows gracefully when the active player has not played the course', () => {
    const progress = buildPlayerCourseProgress({
      course: COURSE,
      holes: HOLES,
      rounds: ROUNDS,
      roundPlayers: ROUND_PLAYERS,
      roundScores: ROUND_SCORES,
      playerId: 'p-unknown',
    });

    expect(progress.roundsCount).toBe(0);
    expect(progress.rows).toEqual([]);
    expect(progress.trendDeltaEquiv18).toBeNull();
    expect(progress.eclecticTotal).toBeNull();
    expect(progress.favoriteHole).toBeNull();
    expect(progress.nemesisHole).toBeNull();
  });
});
