import { useEffect } from 'react';
import { CheckCircle2, MoreVertical, PlusSquare, X } from 'lucide-react';
import type { InstallPlatform, IosBrowserKind } from '../lib/pwa';
import { APP_ICONS } from '../lib/iconRegistry';

const InstallIcon = APP_ICONS.installApp;
const ScanIcon = APP_ICONS.navScan;
const StatsIcon = APP_ICONS.navStats;
const BeerIcon = APP_ICONS.beer;

/**
 * Icône Partager iOS (carré avec flèche vers le haut) fidèle à Safari iOS.
 */
function IosShareIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}

interface PwaInstallModalProps {
  isOpen: boolean;
  platform: InstallPlatform;
  iosBrowser: IosBrowserKind;
  canPromptNatively: boolean;
  installing: boolean;
  onInstall: () => Promise<void>;
  onDismiss: () => void;
}

/**
 * Modale d'installation PWA façon MisterProno :
 * - Android / Chrome / Edge avec `beforeinstallprompt` : bouton d'installation natif en 1 tap.
 * - iOS (Safari / autres navigateurs) : guide visuel en 3 étapes « Partager → Sur l'écran d'accueil → Ajouter ».
 * - Android sans prompt natif / Desktop : guide rapide via le menu du navigateur.
 */
export function PwaInstallModal({
  isOpen,
  platform,
  iosBrowser,
  canPromptNatively,
  installing,
  onInstall,
  onDismiss,
}: PwaInstallModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onDismiss]);

  if (!isOpen) return null;

  const isIos = platform === 'ios';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl border border-emerald-200/80 bg-white shadow-2xl"
      >
        {/* En-tête festif Tee2Beer */}
        <div className="hero-fairway relative overflow-hidden px-5 pb-5 pt-5 text-white">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-amber-300/20 blur-2xl" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <img
                src="/logo-96.png"
                alt="Logo Tee2Beer"
                width={56}
                height={56}
                className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-lg ring-2 ring-white/30"
              />
              <div className="min-w-0">
                <span className="inline-flex items-center rounded-full bg-amber-300/25 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                  Application mobile
                </span>
                <h2
                  id="pwa-install-title"
                  className="font-display mt-1 text-xl font-extrabold leading-tight"
                >
                  Installer Tee2Beer
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fermer la fenêtre d'installation"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="relative z-10 mt-3 text-xs font-medium leading-relaxed text-emerald-50">
            Ajoute Tee2Beer sur ton écran d&apos;accueil pour ouvrir tes cartes en plein écran,
            sans barre de navigateur, directement depuis le parcours ou le clubhouse.
          </p>
        </div>

        {/* Contenu principal */}
        <div className="space-y-4 p-5">
          {/* 3 avantages rapides */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-[var(--color-linen)] p-2.5">
              <ScanIcon className="mx-auto h-4 w-4 text-emerald-600" />
              <p className="mt-1 text-[10px] font-extrabold leading-tight text-[var(--color-ink)]">
                Scan IA rapide
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--color-linen)] p-2.5">
              <StatsIcon className="mx-auto h-4 w-4 text-amber-500" />
              <p className="mt-1 text-[10px] font-extrabold leading-tight text-[var(--color-ink)]">
                Palmarès live
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--color-linen)] p-2.5">
              <BeerIcon className="mx-auto h-4 w-4 text-amber-600" />
              <p className="mt-1 text-[10px] font-extrabold leading-tight text-[var(--color-ink)]">
                Plein écran
              </p>
            </div>
          </div>

          {/* Cas 1 : Installation native disponible (Android Chrome / Edge / Desktop Chromium) */}
          {canPromptNatively ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <p className="font-medium leading-relaxed">
                  Ton appareil prend en charge l&apos;installation directe en 1 clic — aucun passage
                  par le store requis.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <button
                  id="pwa-install-confirm-btn"
                  type="button"
                  disabled={installing}
                  onClick={() => void onInstall()}
                  className="hero-beer inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-slate-950 shadow-md transition hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
                >
                  <InstallIcon className="h-4 w-4" />
                  {installing ? 'Installation…' : "Installer l'application"}
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="min-h-[44px] rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-4 text-xs font-extrabold text-[var(--color-muted)] transition hover:text-[var(--color-ink)]"
                >
                  Plus tard
                </button>
              </div>
            </div>
          ) : isIos ? (
            /* Cas 2 : Guide iOS (iPhone / iPad) */
            <div className="space-y-3">
              {iosBrowser === 'other' && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                  Astuce iOS : ouvre <span className="font-extrabold">tee2beer.com</span> dans{' '}
                  <span className="font-extrabold">Safari</span> si l&apos;option d&apos;ajout
                  n&apos;apparaît pas dans ce navigateur.
                </div>
              )}

              <ol className="space-y-2.5 text-xs text-[var(--color-ink)]">
                <li className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/75 p-3">
                  <span className="score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">Appuie sur le bouton Partager</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Dans la barre en bas de Safari (ou en haut sur iPad)
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 ring-1 ring-sky-200">
                    <IosShareIcon className="h-5 w-5" />
                  </span>
                </li>

                <li className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/75 p-3">
                  <span className="score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    2
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">Choisis « Sur l&apos;écran d&apos;accueil »</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Fais défiler le menu Partager vers le bas
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                    <PlusSquare className="h-5 w-5" />
                  </span>
                </li>

                <li className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/75 p-3">
                  <span className="score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    3
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">Confirme avec « Ajouter »</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      L&apos;icône Tee2Beer apparaîtra comme une vraie app
                    </p>
                  </div>
                </li>
              </ol>

              <button
                type="button"
                onClick={onDismiss}
                className="hero-fairway inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl px-4 text-sm font-extrabold text-white shadow-sm transition hover:brightness-105"
              >
                J&apos;ai compris
              </button>
            </div>
          ) : (
            /* Cas 3 : Fallback Android (navigateur sans beforeinstallprompt) ou Desktop ouvert manuellement */
            <div className="space-y-3">
              <ol className="space-y-2.5 text-xs text-[var(--color-ink)]">
                <li className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/75 p-3">
                  <span className="score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">Ouvre le menu de ton navigateur</p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Icône trois points en haut à droite de Chrome / Edge / Samsung Internet
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-700">
                    <MoreVertical className="h-5 w-5" />
                  </span>
                </li>

                <li className="flex items-center gap-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/75 p-3">
                  <span className="score-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-extrabold text-white">
                    2
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">
                      Appuie sur « Installer l&apos;application »
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                      Ou « Ajouter à l&apos;écran d&apos;accueil » selon ton navigateur
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
                    <InstallIcon className="h-5 w-5" />
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={onDismiss}
                className="hero-fairway inline-flex min-h-[46px] w-full items-center justify-center rounded-2xl px-4 text-sm font-extrabold text-white shadow-sm transition hover:brightness-105"
              >
                J&apos;ai compris
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
