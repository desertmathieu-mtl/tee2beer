import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type { Player, RoundPhoto } from '../lib/database.types';
import { formatFileSizeFr, MAX_PHOTOS_PER_ROUND } from '../lib/photoOptimize';
import type { PhotoUploadSummary } from '../hooks/useRoundSocial';

interface RoundPhotosCardProps {
  photos: RoundPhoto[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  isCurrentUserOwner: boolean;
  loading: boolean;
  uploading: boolean;
  onUploadPhoto: (file: File, caption?: string) => Promise<PhotoUploadSummary>;
  onDeletePhoto: (photo: RoundPhoto) => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
}

function formatPhotoDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-CA', {
    day: 'numeric',
    month: 'short',
  }).format(d);
}

/**
 * Galerie photo d'une partie avec visionneuse quasi plein écran (lightbox) :
 * - Clic/tap sur une photo → modale immersive avec navigation Précédente / Suivante,
 *   raccourcis clavier (← / → / Échap), swipe tactile mobile et bandeau de miniatures.
 * - Compresse automatiquement chaque photo en WebP/JPEG avant envoi pour économiser l'espace.
 */
export function RoundPhotosCard({
  photos,
  playersById,
  currentPlayerId,
  isCurrentUserOwner,
  loading,
  uploading,
  onUploadPhoto,
  onDeletePhoto,
  onSelectPlayer,
}: RoundPhotosCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const activeIndex = activePhotoId ? photos.findIndex((p) => p.id === activePhotoId) : -1;
  const activePhoto = activeIndex >= 0 ? photos[activeIndex] : null;
  const hasMultiplePhotos = photos.length > 1;
  const canAddMore = Boolean(currentPlayerId) && photos.length < MAX_PHOTOS_PER_ROUND;

  const closeLightbox = useCallback(() => {
    setActivePhotoId(null);
    setConfirmDeleteId(null);
  }, []);

  const goToPrevious = useCallback(() => {
    if (photos.length <= 1 || activeIndex < 0) return;
    const prevIdx = (activeIndex - 1 + photos.length) % photos.length;
    setActivePhotoId(photos[prevIdx].id);
    setConfirmDeleteId(null);
  }, [activeIndex, photos]);

  const goToNext = useCallback(() => {
    if (photos.length <= 1 || activeIndex < 0) return;
    const nextIdx = (activeIndex + 1) % photos.length;
    setActivePhotoId(photos[nextIdx].id);
    setConfirmDeleteId(null);
  }, [activeIndex, photos]);

  // Verrouille le scroll de la page et gère le clavier (Échap, ←, →) lorsque la visionneuse est ouverte
  useEffect(() => {
    if (!activePhoto) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPrevious();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePhoto, closeLightbox, goToNext, goToPrevious]);

  function handleTouchStart(e: React.TouchEvent) {
    if (!hasMultiplePhotos || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !hasMultiplePhotos || e.changedTouches.length === 0) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    // Déclenche le changement de photo uniquement sur un swipe franchement horizontal
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goToNext();
      else goToPrevious();
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadNotice(null);
    try {
      const summary = await onUploadPhoto(file, captionDraft);
      setCaptionDraft('');
      setComposerOpen(false);
      const savedMsg =
        summary.savingsPercent >= 10
          ? `Photo ajoutée (${formatFileSizeFr(summary.originalSizeBytes)} → ${formatFileSizeFr(summary.sizeBytes)}, -${summary.savingsPercent} %)`
          : `Photo ajoutée (${formatFileSizeFr(summary.sizeBytes)})`;
      setUploadNotice(savedMsg);
      window.setTimeout(() => setUploadNotice(null), 5000);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Impossible d'ajouter cette photo pour le moment."
      );
    }
  }

  async function handleDelete(photo: RoundPhoto) {
    setDeletingId(photo.id);
    try {
      const remaining = photos.filter((p) => p.id !== photo.id);
      const currentIdx = photos.findIndex((p) => p.id === photo.id);
      await onDeletePhoto(photo);
      if (activePhotoId === photo.id) {
        if (remaining.length === 0) {
          setActivePhotoId(null);
        } else {
          const nextPhoto = remaining[Math.min(currentIdx, remaining.length - 1)];
          setActivePhotoId(nextPhoto.id);
        }
      }
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  const lightboxModal =
    activePhoto && typeof document !== 'undefined'
      ? createPortal(
          (() => {
            const author = playersById[activePhoto.player_id];
            const canDelete =
              currentPlayerId === activePhoto.player_id || isCurrentUserOwner;
            const formatLabel = activePhoto.mime_type === 'image/webp' ? 'WebP' : 'JPEG';

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Visionneuse photo de la partie"
                data-testid="round-photo-lightbox"
                onClick={closeLightbox}
                className="safe-top safe-bottom fixed inset-0 z-[100] flex flex-col justify-between bg-slate-950/92 p-3 text-white backdrop-blur-md sm:p-5"
              >
                {/* Barre supérieure : compteur + auteur + actions */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      data-testid="lightbox-counter"
                      className="score-mono shrink-0 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-extrabold text-[#f7f2e1]"
                    >
                      {activeIndex + 1} / {photos.length}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {author && onSelectPlayer ? (
                          <button
                            type="button"
                            onClick={() => {
                              closeLightbox();
                              onSelectPlayer(author.id);
                            }}
                            className="underline decoration-[#d0b56e]/70 underline-offset-2 hover:text-[#f7f2e1]"
                          >
                            {author.display_name}
                          </button>
                        ) : (
                          author?.display_name ?? 'Membre'
                        )}
                      </p>
                      <p className="truncate text-[11px] text-slate-300">
                        {formatPhotoDate(activePhoto.created_at)}
                        {' · '}
                        <span className="score-mono">
                          {formatFileSizeFr(activePhoto.size_bytes)} {formatLabel}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {canDelete &&
                      (confirmDeleteId === activePhoto.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === activePhoto.id}
                            onClick={() => void handleDelete(activePhoto)}
                            className="min-h-[44px] rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white shadow hover:bg-rose-500 disabled:opacity-60"
                          >
                            {deletingId === activePhoto.id ? 'Suppression…' : 'Confirmer'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(activePhoto.id)}
                          aria-label="Supprimer cette photo"
                          className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-rose-300 transition hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="h-4.5 w-4.5" />
                        </button>
                      ))}

                    <button
                      ref={closeButtonRef}
                      type="button"
                      data-testid="lightbox-close-btn"
                      onClick={closeLightbox}
                      aria-label="Fermer la photo"
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/12 text-white transition hover:bg-white/25"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Zone centrale quasi plein écran avec flèches & swipe */}
                <div
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  className="relative mx-auto my-2 flex min-h-0 w-full max-w-6xl flex-1 items-center justify-center"
                >
                  {hasMultiplePhotos && (
                    <button
                      type="button"
                      data-testid="lightbox-prev-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        goToPrevious();
                      }}
                      aria-label="Photo précédente"
                      className="absolute left-0 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-slate-950/65 text-white shadow-lg backdrop-blur-xs transition hover:bg-slate-900 sm:left-2 sm:h-12 sm:w-12"
                    >
                      <ChevronLeft className="h-6 w-6" />
                    </button>
                  )}

                  <div className="flex h-full w-full items-center justify-center px-1 sm:px-14">
                    {activePhoto.signed_url ? (
                      <img
                        src={activePhoto.signed_url}
                        alt={activePhoto.caption ?? 'Photo souvenir de la partie'}
                        width={activePhoto.width ?? undefined}
                        height={activePhoto.height ?? undefined}
                        onClick={(e) => e.stopPropagation()}
                        className="h-auto w-auto max-h-[74dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl sm:max-h-[80dvh] sm:max-w-[86vw]"
                      />
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex h-52 w-72 items-center justify-center rounded-2xl bg-white/10 text-xs text-slate-300"
                      >
                        Aperçu indisponible
                      </div>
                    )}
                  </div>

                  {hasMultiplePhotos && (
                    <button
                      type="button"
                      data-testid="lightbox-next-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        goToNext();
                      }}
                      aria-label="Photo suivante"
                      className="absolute right-0 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-slate-950/65 text-white shadow-lg backdrop-blur-xs transition hover:bg-slate-900 sm:right-2 sm:h-12 sm:w-12"
                    >
                      <ChevronRight className="h-6 w-6" />
                    </button>
                  )}
                </div>

                {/* Pied de modale : légende + bandeau de miniatures si plusieurs photos */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mx-auto flex w-full max-w-4xl flex-col items-center gap-2.5"
                >
                  {activePhoto.caption && (
                    <p
                      data-testid="lightbox-caption"
                      className="max-w-2xl break-words text-center text-xs font-semibold text-white/95 sm:text-sm"
                    >
                      {activePhoto.caption}
                    </p>
                  )}

                  {hasMultiplePhotos && (
                    <div
                      aria-label="Sélectionner une photo"
                      className="flex max-w-full items-center gap-2 overflow-x-auto px-1 py-1"
                    >
                      {photos.map((thumb, idx) => {
                        const isCurrent = thumb.id === activePhoto.id;
                        return (
                          <button
                            key={thumb.id}
                            type="button"
                            aria-label={`Afficher la photo ${idx + 1}`}
                            aria-current={isCurrent ? 'true' : undefined}
                            onClick={() => {
                              setActivePhotoId(thumb.id);
                              setConfirmDeleteId(null);
                            }}
                            className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                              isCurrent
                                ? 'border-[#d0b56e] opacity-100 ring-2 ring-[#d0b56e]/50'
                                : 'border-white/20 opacity-60 hover:opacity-95'
                            }`}
                          >
                            {thumb.signed_url ? (
                              <img
                                src={thumb.signed_url}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center bg-white/10 text-[10px]">
                                {idx + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })(),
          document.body
        )
      : null;

  return (
    <section
      aria-label="Souvenirs photo de la partie"
      className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Camera className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
              Souvenirs photo
              <span className="score-mono ml-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-muted)] ring-1 ring-slate-200">
                {photos.length}/{MAX_PHOTOS_PER_ROUND}
              </span>
            </h3>
            <p className="text-[11px] text-[var(--color-muted)]">
              Optimisées automatiquement pour rester ultra légères
            </p>
          </div>
        </div>

        {canAddMore && (
          <button
            id="toggle-photo-composer-btn"
            type="button"
            disabled={uploading}
            onClick={() => {
              setUploadError(null);
              setComposerOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-emerald-800 shadow-2xs ring-1 ring-emerald-200 transition hover:bg-emerald-50 disabled:opacity-60"
          >
            <ImagePlus className="h-4 w-4 text-emerald-600" />
            {composerOpen ? 'Fermer' : 'Ajouter une photo'}
          </button>
        )}
      </div>

      {/* Zone d'ajout inline */}
      {composerOpen && canAddMore && (
        <div className="space-y-2.5 rounded-2xl border border-emerald-200/90 bg-white p-3">
          <label className="block">
            <span className="text-[11px] font-bold text-[var(--color-muted)]">
              Légende (optionnelle)
            </span>
            <input
              type="text"
              maxLength={140}
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="Ex. Birdie au 14, la bière bien méritée au 19e…"
              className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2.5 text-xs font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:border-emerald-400 focus:bg-white focus:outline-none"
            />
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--color-muted)]">
              Compression automatique WebP (&lt; 350 Ko)
            </span>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="hero-fairway inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Optimisation et envoi…
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  Choisir ou prendre une photo
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {uploadNotice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{uploadNotice}</span>
        </p>
      )}

      {uploadError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
        >
          {uploadError}
        </p>
      )}

      {/* Grille de vignettes cliquables → ouvre la visionneuse quasi plein écran */}
      {loading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="aspect-[4/3] animate-pulse rounded-2xl bg-slate-200/70"
            />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-hairline)] bg-white/80 px-4 py-5 text-center">
          <p className="text-xs font-bold text-[var(--color-ink)]">
            Aucune photo souvenir pour cette partie
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
            Immortalise le départ du 1, un coup magique ou la bière du 19e trou !
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {photos.map((photo, idx) => {
            const author = playersById[photo.player_id];
            return (
              <button
                key={photo.id}
                type="button"
                data-testid={`round-photo-thumb-${idx}`}
                aria-label={`Ouvrir en grand : ${photo.caption ?? `Photo ${idx + 1} de ${author?.display_name ?? 'la partie'}`}`}
                onClick={() => {
                  setConfirmDeleteId(null);
                  setActivePhotoId(photo.id);
                }}
                className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-slate-100 text-left transition hover:border-emerald-400"
              >
                {photo.signed_url ? (
                  <img
                    src={photo.signed_url}
                    alt={photo.caption ?? `Photo de ${author?.display_name ?? 'la partie'}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[11px] text-[var(--color-muted)]">
                    Photo
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/55 text-white opacity-85 backdrop-blur-xs transition group-hover:opacity-100"
                >
                  <Expand className="h-3.5 w-3.5" />
                </span>

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-2.5 pb-2 pt-6">
                  {photo.caption && (
                    <p className="line-clamp-1 text-[11px] font-bold text-white">
                      {photo.caption}
                    </p>
                  )}
                  <p className="text-[10px] font-semibold text-emerald-100/90">
                    {author?.display_name ?? 'Membre'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {lightboxModal}
    </section>
  );
}
