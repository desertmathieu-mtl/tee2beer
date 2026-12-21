import { describe, expect, it } from 'vitest';
import type { RoundBadge, RoundPlayer, RoundScore } from './database.types';
import {
  computeMatchPlaySoloWins,
  computeRoundHoleHighlights,
  groupRoundBadgesByPlayer,
} from './roundHighlights';

const participants: RoundPlayer[] = [
  {
    round_id: 'r1',
    player_id: 'p1',
    holes_completed: 18,
    total_strokes: 84,
    par_total: 72,
    equiv_18: 84,
    score_differential: 12,
    is_whs_exact: false,
  },
  {
    round_id: 'r1',
    player_id: 'p2',
    holes_completed: 18,
    total_strokes: 89,
    par_total: 72,
    equiv_18: 89,
    score_differential: 17,
    is_whs_exact: false,
  },
  {
    round_id: 'r1',
    player_id: 'p3',
    holes_completed: 18,
    total_strokes: 98,
    par_total: 72,
    equiv_18: 98,
    score_differential: 26,
    is_whs_exact: false,
  },
];

describe('computeMatchPlaySoloWins', () => {
  it('counts only holes won outright among at least 2 players', () => {
    const scores: RoundScore[] = [
      // Trou 1 : p1 gagne seul (3 vs 4 vs 5)
      { round_id: 'r1', player_id: 'p1', hole_number: 1, par: 4, strokes: 3 },
      { round_id: 'r1', player_id: 'p2', hole_number: 1, par: 4, strokes: 4 },
      { round_id: 'r1', player_id: 'p3', hole_number: 1, par: 4, strokes: 5 },
      // Trou 2 : égalité en tête (4 vs 4 vs 6) -> personne ne marque
      { round_id: 'r1', player_id: 'p1', hole_number: 2, par: 4, strokes: 4 },
      { round_id: 'r1', player_id: 'p2', hole_number: 2, par: 4, strokes: 4 },
      { round_id: 'r1', player_id: 'p3', hole_number: 2, par: 4, strokes: 6 },
      // Trou 3 : p2 gagne seul (2 vs 3 vs 4)
      { round_id: 'r1', player_id: 'p1', hole_number: 3, par: 3, strokes: 3 },
      { round_id: 'r1', player_id: 'p2', hole_number: 3, par: 3, strokes: 2 },
      { round_id: 'r1', player_id: 'p3', hole_number: 3, par: 3, strokes: 4 },
      // Trou 4 : 1 seul joueur -> ignoré
      { round_id: 'r1', player_id: 'p1', hole_number: 4, par: 4, strokes: 3 },
    ];

    expect(computeMatchPlaySoloWins(scores)).toEqual({ p1: 1, p2: 1 });
  });
});

describe('computeRoundHoleHighlights', () => {
  it('groups eagles and birdies by player in participant rank order with sorted hole numbers', () => {
    const scores: RoundScore[] = [
      { round_id: 'r1', player_id: 'p2', hole_number: 9, par: 4, strokes: 3 }, // birdie
      { round_id: 'r1', player_id: 'p1', hole_number: 14, par: 5, strokes: 3 }, // eagle
      { round_id: 'r1', player_id: 'p1', hole_number: 11, par: 3, strokes: 2 }, // birdie
      { round_id: 'r1', player_id: 'p1', hole_number: 4, par: 4, strokes: 3 }, // birdie
      { round_id: 'r1', player_id: 'p3', hole_number: 1, par: 4, strokes: 4 }, // par
      { round_id: 'r1', player_id: 'p3', hole_number: 2, par: 4, strokes: 6 }, // double
    ];

    const res = computeRoundHoleHighlights(scores, participants);
    expect(res.totalEagles).toBe(1);
    expect(res.totalBirdies).toBe(3);
    expect(res.eagles).toEqual([{ playerId: 'p1', holes: [14] }]);
    expect(res.birdies).toEqual([
      { playerId: 'p1', holes: [4, 11] },
      { playerId: 'p2', holes: [9] },
    ]);
  });

  it('returns empty lists when no eagle or birdie occurred', () => {
    const scores: RoundScore[] = [
      { round_id: 'r1', player_id: 'p1', hole_number: 1, par: 4, strokes: 4 },
      { round_id: 'r1', player_id: 'p2', hole_number: 1, par: 4, strokes: 5 },
    ];
    const res = computeRoundHoleHighlights(scores, participants);
    expect(res).toEqual({ eagles: [], birdies: [], totalEagles: 0, totalBirdies: 0 });
  });
});

describe('groupRoundBadgesByPlayer', () => {
  it('excludes stroke_winner and match_play_king, groups by player rank, and puts bonus before malus', () => {
    const badges: RoundBadge[] = [
      { id: 'b1', round_id: 'r1', player_id: 'p1', badge_code: 'stroke_winner', polarity: 'bonus', source: 'auto' },
      { id: 'b2', round_id: 'r1', player_id: 'p2', badge_code: 'match_play_king', polarity: 'bonus', source: 'auto' },
      { id: 'b3', round_id: 'r1', player_id: 'p3', badge_code: 'red_lantern', polarity: 'malus', source: 'auto' },
      { id: 'b4', round_id: 'r1', player_id: 'p2', badge_code: 'submarine', polarity: 'malus', source: 'manual' },
      { id: 'b5', round_id: 'r1', player_id: 'p2', badge_code: 'best_putter', polarity: 'bonus', source: 'manual' },
      { id: 'b6', round_id: 'r1', player_id: 'p1', badge_code: 'longest_drive', polarity: 'bonus', source: 'manual' },
    ];

    const grouped = groupRoundBadgesByPlayer(badges, participants);
    expect(grouped.map((g) => g.playerId)).toEqual(['p1', 'p2', 'p3']);
    expect(grouped[0].badges.map((b) => b.badge_code)).toEqual(['longest_drive']);
    expect(grouped[1].badges.map((b) => b.badge_code)).toEqual(['best_putter', 'submarine']);
    expect(grouped[2].badges.map((b) => b.badge_code)).toEqual(['red_lantern']);
  });
});
