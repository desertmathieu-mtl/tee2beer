import { useRef, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, Loader2, Trash2, X } from 'lucide-react';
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
 * Galerie photo d'une partie — rendu 100 % inline (zéro modale).
 * Compresse automatiquement chaque photo en WebP/JPEG avant envoi pour économiser l'espace.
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
  const [expandedPhotoId, setExpandedPhotoId] = useState<string | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const expandedPhoto = expandedPhotoId
    ? photos.find((p) => p.id === expandedPhotoId) ?? null
    : null;
  const canAddMore = Boolean(currentPlayerId) && photos.length < MAX_PHOTOS_PER_ROUND;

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
      await onDeletePhoto(photo);
      if (expandedPhotoId === photo.id) setExpandedPhotoId(null);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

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

      {/* Zone d'ajout inline (zéro modale) */}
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

      {/* Aperçu agrandi INLINE (zéro modale) */}
      {expandedPhoto && (() => {
        const author = playersById[expandedPhoto.player_id];
        const canDelete =
          currentPlayerId === expandedPhoto.player_id || isCurrentUserOwner;
        const formatLabel = expandedPhoto.mime_type === 'image/webp' ? 'WebP' : 'JPEG';

        return (
          <div
            data-testid="expanded-round-photo"
            className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xs"
          >
            <div className="relative bg-slate-900/5">
              {expandedPhoto.signed_url ? (
                <img
                  src={expandedPhoto.signed_url}
                  alt={expandedPhoto.caption ?? 'Photo souvenir de la partie'}
                  className="max-h-[420px] w-full object-contain bg-slate-950/5"
                />
              ) : (
                <div className="flex h-48 items-center justify-center text-xs text-[var(--color-muted)]">
                  Aperçu indisponible
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setExpandedPhotoId(null);
                  setConfirmDeleteId(null);
                }}
                aria-label="Fermer l'aperçu photo"
                className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/75 text-white shadow-sm backdrop-blur-xs transition hover:bg-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                {expandedPhoto.caption && (
                  <p className="break-words text-xs font-bold text-[var(--color-ink)]">
                    {expandedPhoto.caption}
                  </p>
                )}
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--color-muted)]">
                  <span>Par</span>
                  {author && onSelectPlayer ? (
                    <button
                      type="button"
                      onClick={() => onSelectPlayer(author.id)}
                      className="font-bold text-emerald-800 underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-600"
                    >
                      {author.display_name}
                    </button>
                  ) : (
                    <span className="font-bold text-[var(--color-ink)]">
                      {author?.display_name ?? 'Membre'}
                    </span>
                  )}
                  <span>•</span>
                  <span>{formatPhotoDate(expandedPhoto.created_at)}</span>
                  <span>•</span>
                  <span className="score-mono">
                    {formatFileSizeFr(expandedPhoto.size_bytes)} · {formatLabel}
                  </span>
                </p>
              </div>

              {canDelete && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {confirmDeleteId === expandedPhoto.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-[var(--color-muted)]"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === expandedPhoto.id}
                        onClick={() => void handleDelete(expandedPhoto)}
                        className="min-h-[36px] rounded-xl bg-rose-600 px-3 text-[11px] font-extrabold text-white disabled:opacity-60"
                      >
                        {deletingId === expandedPhoto.id ? 'Suppression…' : 'Supprimer'}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(expandedPhoto.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Grille de vignettes */}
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
          {photos.map((photo) => {
            const author = playersById[photo.player_id];
            const isExpanded = expandedPhotoId === photo.id;
            return (
              <button
                key={photo.id}
                type="button"
                aria-pressed={isExpanded}
                onClick={() => {
                  setConfirmDeleteId(null);
                  setExpandedPhotoId((prev) => (prev === photo.id ? null : photo.id));
                }}
                className={`group relative aspect-[4/3] overflow-hidden rounded-2xl border bg-slate-100 text-left transition ${
                  isExpanded
                    ? 'border-emerald-500 ring-2 ring-emerald-400/70'
                    : 'border-[var(--color-hairline)] hover:border-emerald-300'
                }`}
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
    </section>
  );
}
