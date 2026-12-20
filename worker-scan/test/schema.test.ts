import { describe, expect, it } from 'vitest';
import { normalizeScannedScorecard } from '../src/schema';

describe('normalizeScannedScorecard', () => {
  it('normalizes structured Gemini output with array-of-objects scores and course geo fields', () => {
    const result = normalizeScannedScorecard({
      course_name: 'Club de Golf Saint-Raphaël',
      course_address: '1111 Montée de l’Église',
      course_city: "L'Île-Bizard, QC",
      course_website: 'golfstraphael.com',
      played_on: '2026-09-14',
      holes_played: 9,
      holes: [
        { hole_number: 1, par: 4, distance_yards: 375, stroke_index: 5 },
        { hole_number: 2, par: 5, distance_yards: 508, stroke_index: 1 },
      ],
      players: [
        {
          raw_name: 'Mathieu',
          scores: [
            { hole_number: 1, strokes: 4 },
            { hole_number: 2, strokes: 6 },
            { hole_number: 3, strokes: 99 }, // invalid, should be ignored
          ],
        },
      ],
      confidence_notes: ['Trou 3 peu lisible'],
    });

    expect(result.course_name).toBe('Club de Golf Saint-Raphaël');
    expect(result.course_address).toBe('1111 Montée de l’Église');
    expect(result.course_city).toBe("L'Île-Bizard, QC");
    expect(result.course_website).toBe('https://golfstraphael.com/');
    expect(result.played_on).toBe('2026-09-14');
    expect(result.holes_played).toBe(9);
    expect(result.holes).toHaveLength(9);
    expect(result.holes[0]).toEqual({
      hole_number: 1,
      par: 4,
      distance_yards: 375,
      stroke_index: 5,
    });
    expect(result.players).toHaveLength(1);
    expect(result.players[0].scores).toEqual({ 1: 4, 2: 6 });
    expect(result.confidence_notes).toContain('Trou 3 peu lisible');
  });

  it('infers 18 holes when scores go past hole 9 and warns when course is missing', () => {
    const result = normalizeScannedScorecard({
      course_name: '',
      played_on: 'invalid-date',
      players: [
        {
          raw_name: 'Pierre',
          scores: { '1': 4, '10': 5, '18': 4 },
        },
      ],
    });

    expect(result.course_name).toBeNull();
    expect(result.played_on).toBeNull();
    expect(result.holes_played).toBe(18);
    expect(result.holes).toHaveLength(18);
    expect(result.players[0].scores[18]).toBe(4);
    expect(result.confidence_notes.length).toBeGreaterThan(0);
  });

  it('preserves 10-hole scorecards (like Golf Tao) without forcing 18 holes', () => {
    const result = normalizeScannedScorecard({
      course_name: 'Golf Tao',
      played_on: '2026-08-22',
      holes_played: 10,
      players: [
        {
          raw_name: 'Pierre',
          scores: {
            '1': 4,
            '2': 6,
            '3': 7,
            '4': 8,
            '5': 5,
            '6': 5,
            '7': 7,
            '8': 4,
            '9': 6,
            '10': 7,
          },
        },
      ],
    });

    expect(result.holes_played).toBe(10);
    expect(result.holes).toHaveLength(10);
    expect(result.players[0].scores[10]).toBe(7);
  });
});

