import { describe, expect, it } from 'vitest';
import {
  computeSavingsPercent,
  computeTargetDimensions,
  formatFileSizeFr,
} from './photoOptimize';
import { computeDuelBarSegments } from '../components/DuelMatchupCard';

describe('photoOptimize helpers', () => {
  it('redimensionne une photo paysage sans dépasser la dimension max', () => {
    expect(computeTargetDimensions(4032, 3024, 1280)).toEqual({ width: 1280, height: 960 });
  });

  it('redimensionne une photo portrait en préservant le ratio', () => {
    expect(computeTargetDimensions(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
  });

  it("n'agrandit jamais une image déjà plus petite que le plafond", () => {
    expect(computeTargetDimensions(800, 600, 1280)).toEqual({ width: 800, height: 600 });
  });

  it('formate proprement les tailles en Ko et Mo (français)', () => {
    expect(formatFileSizeFr(86 * 1024)).toBe('86 Ko');
    expect(formatFileSizeFr(2.4 * 1024 * 1024)).toBe('2,4 Mo');
  });

  it('calcule correctement le pourcentage économisé', () => {
    expect(computeSavingsPercent(3_000_000, 120_000)).toBe(96);
    expect(computeSavingsPercent(100_000, 120_000)).toBe(0);
    expect(computeSavingsPercent(0, 50_000)).toBe(0);
  });
});

describe('computeDuelBarSegments (barres face-à-face idempotentes)', () => {
  it('additionne exactement à 100 % sur tous les cas standards', () => {
    const cases: Array<[number, number, number]> = [
      [5, 0, 5],
      [7, 1, 2],
      [1, 1, 1],
      [0, 0, 4],
      [4, 0, 0],
      [0, 3, 0],
    ];
    for (const [l, t, r] of cases) {
      const seg = computeDuelBarSegments(l, t, r);
      expect(Math.round((seg.leftPct + seg.tiesPct + seg.rightPct) * 100) / 100).toBe(100);
      expect(seg.leftPct).toBeGreaterThanOrEqual(0);
      expect(seg.tiesPct).toBeGreaterThanOrEqual(0);
      expect(seg.rightPct).toBeGreaterThanOrEqual(0);
    }
  });

  it('est symétrique quand on inverse joueur gauche et joueur droite', () => {
    const ab = computeDuelBarSegments(8, 2, 3);
    const ba = computeDuelBarSegments(3, 2, 8);
    expect(ab.leftPct).toBe(ba.rightPct);
    expect(ab.rightPct).toBe(ba.leftPct);
    expect(ab.tiesPct).toBe(ba.tiesPct);
  });

  it('gère un duel vide (0 match) sans NaN', () => {
    expect(computeDuelBarSegments(0, 0, 0)).toEqual({
      leftPct: 0,
      tiesPct: 100,
      rightPct: 0,
    });
  });
});
