import { describe, expect, it } from 'vitest';
import {
  BADGE_META,
  MANUAL_MATCH_BADGES,
  classifyHoleScore,
  computeReviewOverall,
  formatRelativePar,
} from './format';

describe('format helpers', () => {
  it('formats relative par scores', () => {
    expect(formatRelativePar(72, 72)).toBe('E');
    expect(formatRelativePar(83, 72)).toBe('+11');
    expect(formatRelativePar(70, 72)).toBe('-2');
  });

  it('classifies hole scores into golf notations', () => {
    expect(classifyHoleScore(3, 5)).toBe('eagle');
    expect(classifyHoleScore(3, 4)).toBe('birdie');
    expect(classifyHoleScore(4, 4)).toBe('par');
    expect(classifyHoleScore(5, 4)).toBe('bogey');
    expect(classifyHoleScore(6, 4)).toBe('double');
    expect(classifyHoleScore(8, 4)).toBe('double');
  });

  it('computes average overall review rating across non-null criteria', () => {
    const overall = computeReviewOverall({
      id: '1',
      group_id: 'g',
      course_id: 'c',
      player_id: 'p',
      price_per_person: 80,
      accessibility: 4,
      course_quality: 5,
      greens_quality: 4,
      difficulty: 3,
      practice_rating: null,
      location_rating: 4,
      value_rating: 4,
      beer_rating: 5,
      play_again: 'yes',
      comment: null,
    });
    expect(overall).toBeCloseTo(29 / 7, 4);
  });

  it('defines 6+6 automatic mirror badges and 4+4 manual match badges', () => {
    const entries = Object.values(BADGE_META);
    const auto = entries.filter((b) => b.source === 'auto');
    const manual = entries.filter((b) => b.source === 'manual');
    expect(auto.filter((b) => b.polarity === 'bonus')).toHaveLength(6);
    expect(auto.filter((b) => b.polarity === 'malus')).toHaveLength(6);
    expect(manual.filter((b) => b.polarity === 'bonus')).toHaveLength(4);
    expect(manual.filter((b) => b.polarity === 'malus')).toHaveLength(4);
    expect(MANUAL_MATCH_BADGES).toHaveLength(8);
    expect(MANUAL_MATCH_BADGES.filter((b) => b.category === 'chaos')).toHaveLength(4);
    expect(MANUAL_MATCH_BADGES.filter((b) => b.category === 'highlight')).toHaveLength(4);
  });
});
