import { describe, expect, it } from 'vitest';
import {
  buildDirectionsUrl,
  computeGroupVerdict,
  formatDistanceKm,
  haversineKm,
} from './geo';
import type { CourseReview } from './database.types';

const baseReview: CourseReview = {
  id: 'r1',
  group_id: 'g1',
  course_id: 'c1',
  player_id: 'p1',
  price_per_person: 40,
  accessibility: 4,
  course_quality: 4,
  greens_quality: 4,
  difficulty: 3,
  practice_rating: 3,
  location_rating: 4,
  value_rating: 4,
  beer_rating: 4,
  play_again: 'yes',
  comment: null,
};

describe('geo helpers', () => {
  it('computes Haversine distance accurately between Montreal and La Prairie', () => {
    const km = haversineKm(45.5017, -73.5673, 45.3939, -73.4299);
    expect(km).toBeGreaterThan(14);
    expect(km).toBeLessThan(18);
    expect(formatDistanceKm(km)).toBe('16 km');
    expect(formatDistanceKm(4.36)).toBe('4.4 km');
  });

  it('determines group verdict colors correctly', () => {
    expect(computeGroupVerdict([])).toBe('unrated');
    expect(computeGroupVerdict([], { inWishlist: true })).toBe('todo');
    expect(computeGroupVerdict([{ ...baseReview, play_again: 'yes' }], { inWishlist: true })).toBe(
      'yes'
    );
    expect(computeGroupVerdict([{ ...baseReview, play_again: 'yes' }])).toBe('yes');
    expect(
      computeGroupVerdict([
        { ...baseReview, play_again: 'yes' },
        { ...baseReview, play_again: 'no' },
      ])
    ).toBe('maybe');
    expect(
      computeGroupVerdict([
        { ...baseReview, play_again: 'no' },
        { ...baseReview, play_again: 'no' },
        { ...baseReview, play_again: 'yes' },
      ])
    ).toBe('no');
  });

  it('builds Google Maps directions deep link', () => {
    expect(buildDirectionsUrl(45.505, -73.304)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=45.505,-73.304'
    );
  });
});
