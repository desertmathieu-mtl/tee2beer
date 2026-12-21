/** Durée minimale d'affichage du splash en mode PWA installée (ms). */
export const PWA_SPLASH_MIN_MS = 1650;

/** Durée minimale d'affichage du splash en navigateur classique (ms). */
export const WEB_SPLASH_MIN_MS = 650;

/** Plafond de sécurité pour ne jamais bloquer l'accès si le réseau est lent ou coupé (ms). */
export const SPLASH_MAX_WAIT_MS = 4500;

/** Durée du fondu de sortie CSS du splash (ms). */
export const SPLASH_FADE_MS = 400;

/** Délai d'inactivité en arrière-plan au-delà duquel on rafraîchit les données au retour (5 min). */
export const PWA_RESUME_REFRESH_MS = 5 * 60 * 1000;

export const BOOT_SPLASH_ELEMENT_ID = 't2b-boot-splash';

/**
 * Calcule la durée minimale souhaitée du splash screen :
 * plus généreuse sur la PWA installée mobile pour prolonger harmonieusement le splash natif
 * tout en laissant le temps de recharger les données en arrière-plan.
 */
export function getSplashMinDurationMs(isStandalone: boolean): number {
  return isStandalone ? PWA_SPLASH_MIN_MS : WEB_SPLASH_MIN_MS;
}

/**
 * Détermine si le splash screen peut disparaître maintenant :
 * - Toujours si le plafond de sécurité (`maxWaitMs`) est atteint
 * - Sinon uniquement lorsque la durée minimale est écoulée ET que les données initiales sont prêtes.
 */
export function shouldDismissSplash(params: {
  elapsedMs: number;
  minDurationMs: number;
  maxWaitMs?: number;
  dataReady: boolean;
}): boolean {
  const maxWait = params.maxWaitMs ?? SPLASH_MAX_WAIT_MS;
  if (params.elapsedMs >= maxWait) return true;
  return params.dataReady && params.elapsedMs >= params.minDurationMs;
}

/**
 * Masque en douceur puis retire du DOM le splash screen de démarrage (`#t2b-boot-splash`).
 */
export function dismissBootSplash(doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) return;
  const el = targetDoc.getElementById(BOOT_SPLASH_ELEMENT_ID);
  if (!el || el.dataset.dismissed === 'true') return;

  el.dataset.dismissed = 'true';
  el.classList.add('t2b-splash-hidden');

  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      el.remove();
    }, SPLASH_FADE_MS + 40);
  } else {
    el.remove();
  }
}
