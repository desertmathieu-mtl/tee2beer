export type InstallPlatform = 'ios' | 'android' | 'desktop';
export type IosBrowserKind = 'safari' | 'other';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export const PWA_DISMISS_STORAGE_KEY = 'tee2beer:pwa-install-dismissed-at';
/** Durée avant de réafficher automatiquement la proposition après « Plus tard » (7 jours). */
export const PWA_DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Détecte la plateforme cliente (iOS incluant iPadOS en mode desktop, Android ou Desktop).
 */
export function detectInstallPlatform(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): InstallPlatform {
  const ua = userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return 'ios';
  // iPadOS 13+ se présente souvent comme Macintosh avec plusieurs points tactiles
  if (/Macintosh|MacIntel/i.test(platform || ua) && maxTouchPoints > 1) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/**
 * Sur iOS, seule l'ouverture dans Safari propose nativement « Sur l'écran d'accueil ».
 */
export function detectIosBrowser(userAgent: string): IosBrowserKind {
  const ua = userAgent || '';
  const isWebkitSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS|GSA|FBAN|FBAV|Instagram/i.test(ua);
  return isWebkitSafari ? 'safari' : 'other';
}

/**
 * Détermine si l'application tourne déjà en mode PWA installée (standalone / fullscreen / TWA).
 */
export function isStandalonePwa(win?: Window): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target) return false;

  const nav = target.navigator as Navigator & { standalone?: boolean };
  if (nav?.standalone === true) return true;

  if (typeof target.matchMedia === 'function') {
    if (target.matchMedia('(display-mode: standalone)').matches) return true;
    if (target.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (target.matchMedia('(display-mode: minimal-ui)').matches) return true;
  }

  if (typeof target.document?.referrer === 'string' && target.document.referrer.startsWith('android-app://')) {
    return true;
  }

  return false;
}

export function readDismissedTimestamp(storage?: Storage): number | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(PWA_DISMISS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDismissedTimestamp(now = Date.now(), storage?: Storage): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(PWA_DISMISS_STORAGE_KEY, String(now));
  } catch {
    // Stockage indisponible (navigation privée stricte) — ignoré silencieusement
  }
}

export function isRecentlyDismissed(dismissedAt: number | null, now = Date.now()): boolean {
  if (!dismissedAt) return false;
  return now - dismissedAt < PWA_DISMISS_TTL_MS;
}

/**
 * Décide s'il faut afficher automatiquement la modale d'installation PWA :
 * - Jamais si l'application tourne déjà en mode PWA (standalone).
 * - Jamais si l'utilisateur a cliqué « Plus tard » récemment (< 7 jours).
 * - Oui sur Android & iOS, ainsi que sur Desktop dès que `beforeinstallprompt` est disponible.
 */
export function shouldAutoShowInstallPrompt(params: {
  isStandalone: boolean;
  platform: InstallPlatform;
  hasNativePrompt: boolean;
  dismissedAt: number | null;
  now?: number;
}): boolean {
  if (params.isStandalone) return false;
  if (isRecentlyDismissed(params.dismissedAt, params.now)) return false;
  if (params.hasNativePrompt) return true;
  return params.platform === 'ios' || params.platform === 'android';
}
