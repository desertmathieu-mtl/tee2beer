import { describe, expect, it } from 'vitest';
import {
  PWA_DISMISS_TTL_MS,
  detectInstallPlatform,
  detectIosBrowser,
  isRecentlyDismissed,
  shouldAutoShowInstallPrompt,
} from './pwa';

describe('pwa helpers', () => {
  it('détecte correctement iOS (iPhone, iPad, iPadOS), Android et Desktop', () => {
    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
      )
    ).toBe('ios');

    // iPadOS en mode ordinateur (MacIntel + tactile)
    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        'MacIntel',
        5
      )
    ).toBe('ios');

    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
      )
    ).toBe('android');

    expect(
      detectInstallPlatform(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'MacIntel',
        0
      )
    ).toBe('desktop');
  });

  it('distingue Safari iOS des autres navigateurs iOS (Chrome, in-app)', () => {
    expect(
      detectIosBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
      )
    ).toBe('safari');

    expect(
      detectIosBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.108 Mobile/15E148 Safari/604.1'
      )
    ).toBe('other');
  });

  it('gère le délai de masquage (7 jours) et la politique d’ouverture automatique', () => {
    const now = 1_750_000_000_000;

    // Jamais si déjà en mode PWA standalone
    expect(
      shouldAutoShowInstallPrompt({
        isStandalone: true,
        platform: 'ios',
        hasNativePrompt: true,
        dismissedAt: null,
        now,
      })
    ).toBe(false);

    // Masqué récemment (< 7 jours)
    expect(isRecentlyDismissed(now - 1000 * 60 * 60, now)).toBe(true);
    expect(
      shouldAutoShowInstallPrompt({
        isStandalone: false,
        platform: 'android',
        hasNativePrompt: true,
        dismissedAt: now - 1000 * 60 * 60,
        now,
      })
    ).toBe(false);

    // Réaffiché une fois le délai dépassé
    expect(isRecentlyDismissed(now - PWA_DISMISS_TTL_MS - 1, now)).toBe(false);
    expect(
      shouldAutoShowInstallPrompt({
        isStandalone: false,
        platform: 'ios',
        hasNativePrompt: false,
        dismissedAt: now - PWA_DISMISS_TTL_MS - 1,
        now,
      })
    ).toBe(true);

    // Desktop sans beforeinstallprompt ne force pas l'ouverture auto, mais oui avec prompt natif
    expect(
      shouldAutoShowInstallPrompt({
        isStandalone: false,
        platform: 'desktop',
        hasNativePrompt: false,
        dismissedAt: null,
        now,
      })
    ).toBe(false);

    expect(
      shouldAutoShowInstallPrompt({
        isStandalone: false,
        platform: 'desktop',
        hasNativePrompt: true,
        dismissedAt: null,
        now,
      })
    ).toBe(true);
  });
});
