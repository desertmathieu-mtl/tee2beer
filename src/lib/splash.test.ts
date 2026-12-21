import { describe, expect, it } from 'vitest';
import {
  PWA_SPLASH_MIN_MS,
  SPLASH_MAX_WAIT_MS,
  WEB_SPLASH_MIN_MS,
  getSplashMinDurationMs,
  shouldDismissSplash,
} from './splash';

describe('splash timing helpers', () => {
  it('allonge la durée minimale en mode PWA installée par rapport au navigateur classique', () => {
    expect(getSplashMinDurationMs(true)).toBe(PWA_SPLASH_MIN_MS);
    expect(getSplashMinDurationMs(false)).toBe(WEB_SPLASH_MIN_MS);
    expect(getSplashMinDurationMs(true)).toBeGreaterThan(getSplashMinDurationMs(false));
  });

  it('maintient le splash tant que la durée minimale ou les données ne sont pas prêtes', () => {
    // Données prêtes mais durée minimale pas encore atteinte
    expect(
      shouldDismissSplash({
        elapsedMs: 800,
        minDurationMs: PWA_SPLASH_MIN_MS,
        dataReady: true,
      })
    ).toBe(false);

    // Durée minimale atteinte mais données encore en cours de chargement
    expect(
      shouldDismissSplash({
        elapsedMs: 2100,
        minDurationMs: PWA_SPLASH_MIN_MS,
        dataReady: false,
      })
    ).toBe(false);

    // Durée minimale atteinte ET données chargées → disparaît
    expect(
      shouldDismissSplash({
        elapsedMs: PWA_SPLASH_MIN_MS,
        minDurationMs: PWA_SPLASH_MIN_MS,
        dataReady: true,
      })
    ).toBe(true);
  });

  it('applique toujours le plafond de sécurité pour ne jamais bloquer hors-ligne', () => {
    expect(
      shouldDismissSplash({
        elapsedMs: SPLASH_MAX_WAIT_MS,
        minDurationMs: PWA_SPLASH_MIN_MS,
        dataReady: false,
      })
    ).toBe(true);
  });
});
