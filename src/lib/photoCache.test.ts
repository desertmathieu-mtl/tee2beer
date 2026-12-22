import { describe, expect, it } from 'vitest';
import { MAX_CACHED_PHOTOS, PHOTO_CACHE_NAME, makePhotoCacheRequestUrl } from './photoCache';

describe('photoCache helpers', () => {
  it('construit une clé stable indépendante des jetons d’URL signée', () => {
    const keyA = makePhotoCacheRequestUrl('g1/r1/1700000000-photo.webp');
    const keyB = makePhotoCacheRequestUrl('/g1/r1/1700000000-photo.webp');
    expect(keyA).toBe(keyB);
    expect(keyA).toContain('tee2beer-photo-cache.local');
    expect(keyA).not.toContain('token=');
  });

  it('applique un plafond raisonnable de photos mises en cache', () => {
    expect(PHOTO_CACHE_NAME).toBe('tee2beer-photos-v1');
    expect(MAX_CACHED_PHOTOS).toBeGreaterThanOrEqual(50);
    expect(MAX_CACHED_PHOTOS).toBeLessThanOrEqual(120);
  });
});
