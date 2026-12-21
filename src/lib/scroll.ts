/**
 * Remonte immédiatement le défilement de la page tout en haut (Desktop & Mobile PWA,
 * y compris iOS Safari / Android Chrome en mode standalone).
 */
export function scrollPageToTop(): void {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } catch {
    window.scrollTo(0, 0);
  }
  if (typeof document !== 'undefined') {
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }
}
