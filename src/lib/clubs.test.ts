import { describe, expect, it } from 'vitest';
import { CLUB_CATALOG, computeClubRange, sanitizeClubDistances } from './clubs';

describe('club distances helpers', () => {
  it('defines the 9 expected golf clubs in order from Driver to SW', () => {
    expect(CLUB_CATALOG.map((c) => c.key)).toEqual([
      'driver',
      'wood_3',
      'hybrid',
      'iron_6',
      'iron_7',
      'iron_8',
      'iron_9',
      'pw',
      'sw',
    ]);
  });

  it('computes ±10% range accurately', () => {
    expect(computeClubRange(150)).toEqual({ min: 135, target: 150, max: 165 });
    expect(computeClubRange(240)).toEqual({ min: 216, target: 240, max: 264 });
    expect(computeClubRange(85)).toEqual({ min: 77, target: 85, max: 94 });
  });

  it('sanitizes unknown keys and out-of-range values', () => {
    const cleaned = sanitizeClubDistances({
      driver: 245.4,
      iron_7: '152',
      sw: 5, // trop petit (< 10)
      pw: 500, // trop grand (> 400)
      putter: 15, // clé inconnue
    });
    expect(cleaned).toEqual({
      driver: 245,
      iron_7: 152,
    });
  });
});
