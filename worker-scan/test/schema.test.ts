import { describe, expect, it } from 'vitest';
import {
  extractJsonObjectFromText,
  normalizeCourseLookupResult,
  normalizeScanImagesPayload,
  normalizeScannedScorecard,
} from '../src/schema';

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

describe('normalizeCourseLookupResult', () => {
  it('extracts JSON wrapped in markdown fences and normalizes full 18-hole scorecard + rating/slope', () => {
    const rawText = `Voici les infos trouvées :
\`\`\`json
{
  "name": "Club de Golf Les Légendes",
  "hole_count": 18,
  "par_total": 72,
  "course_rating": 70.1,
  "slope_rating": 124,
  "address": "600 Rue des Légendes",
  "city": "Saint-Jean-sur-Richelieu, QC",
  "website_url": "golfleslegendes.com",
  "estimated_price": 79,
  "summary": "Parcours boisé de 18 trous en Montérégie.",
  "holes": [
    {"hole_number": 1, "par": 4, "distance_yards": 378, "stroke_index": 7},
    {"hole_number": 2, "par": 5, "distance_yards": 512, "stroke_index": 3},
    {"hole_number": 3, "par": 3, "distance_yards": 162, "stroke_index": 15},
    {"hole_number": 4, "par": 4, "distance_yards": 395, "stroke_index": 1},
    {"hole_number": 5, "par": 4, "distance_yards": 356, "stroke_index": 11},
    {"hole_number": 6, "par": 3, "distance_yards": 148, "stroke_index": 17},
    {"hole_number": 7, "par": 5, "distance_yards": 524, "stroke_index": 5},
    {"hole_number": 8, "par": 4, "distance_yards": 368, "stroke_index": 9},
    {"hole_number": 9, "par": 4, "distance_yards": 389, "stroke_index": 13},
    {"hole_number": 10, "par": 4, "distance_yards": 372, "stroke_index": 8},
    {"hole_number": 11, "par": 5, "distance_yards": 505, "stroke_index": 4},
    {"hole_number": 12, "par": 3, "distance_yards": 174, "stroke_index": 14},
    {"hole_number": 13, "par": 4, "distance_yards": 402, "stroke_index": 2},
    {"hole_number": 14, "par": 4, "distance_yards": 344, "stroke_index": 12},
    {"hole_number": 15, "par": 3, "distance_yards": 155, "stroke_index": 18},
    {"hole_number": 16, "par": 4, "distance_yards": 381, "stroke_index": 6},
    {"hole_number": 17, "par": 5, "distance_yards": 496, "stroke_index": 10},
    {"hole_number": 18, "par": 4, "distance_yards": 398, "stroke_index": 16}
  ]
}
\`\`\``;

    const extracted = extractJsonObjectFromText(rawText);
    const result = normalizeCourseLookupResult(extracted, 'golf les légendes', [
      { title: 'Golf Les Légendes', url: 'https://golfleslegendes.com' },
      { title: 'Malicious', url: 'javascript:alert(1)' },
    ]);

    expect(result.name).toBe('Club de Golf Les Légendes');
    expect(result.hole_count).toBe(18);
    expect(result.par_total).toBe(72);
    expect(result.course_rating).toBe(70.1);
    expect(result.slope_rating).toBe(124);
    expect(result.website_url).toBe('https://golfleslegendes.com/');
    expect(result.holes).toHaveLength(18);
    expect(result.sources).toEqual([
      { title: 'Golf Les Légendes', url: 'https://golfleslegendes.com/' },
    ]);
  });

  it('drops incomplete/fabricated partial hole lists below 9 holes and clamps out-of-range values', () => {
    const result = normalizeCourseLookupResult(
      {
        name: 'Golf Test',
        hole_count: 18,
        par_total: 71,
        course_rating: 999,
        slope_rating: 20,
        holes: [
          { hole_number: 1, par: 4 },
          { hole_number: 2, par: 5 },
        ],
      },
      'golf test'
    );

    expect(result.course_rating).toBeNull();
    expect(result.slope_rating).toBeNull();
    expect(result.par_total).toBe(71);
    expect(result.holes).toEqual([]);
  });
});

describe('normalizeScanImagesPayload', () => {
  it('supports legacy single-photo payload and normalizes image/jpg to image/jpeg', () => {
    const res = normalizeScanImagesPayload({
      image_base64: 'AAAA',
      mime_type: 'image/jpg',
    });
    expect(res).toEqual({
      ok: true,
      images: [{ base64: 'AAAA', mimeType: 'image/jpeg', label: null }],
    });
  });

  it('supports Aller + Retour 2-photo payload with labels', () => {
    const res = normalizeScanImagesPayload({
      images: [
        { image_base64: 'FRONT9', mime_type: 'image/jpeg', label: 'aller' },
        { image_base64: 'BACK9', mime_type: 'image/webp', label: 'retour' },
      ],
    });
    expect(res).toEqual({
      ok: true,
      images: [
        { base64: 'FRONT9', mimeType: 'image/jpeg', label: 'aller' },
        { base64: 'BACK9', mimeType: 'image/webp', label: 'retour' },
      ],
    });
  });

  it('rejects more than 2 photos, empty payloads, and oversized totals', () => {
    const tooMany = normalizeScanImagesPayload({
      images: [
        { image_base64: 'A' },
        { image_base64: 'B' },
        { image_base64: 'C' },
      ],
    });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.status).toBe(400);

    const empty = normalizeScanImagesPayload({});
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.status).toBe(400);

    const tooBig = normalizeScanImagesPayload(
      {
        images: [
          { image_base64: '123456', label: 'aller' },
          { image_base64: '123456', label: 'retour' },
        ],
      },
      { maxSingleBytes: 10, maxTotalBytes: 10 }
    );
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.status).toBe(413);
  });
});



