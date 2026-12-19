import { useState } from 'react';
import { Beer, ExternalLink, MapPin, MessageSquarePlus, Star, X } from 'lucide-react';
import type { Course, CourseReview, Hole, Player } from '../../lib/database.types';
import type { UpsertReviewPayload } from '../../hooks/useTee2BeerData';
import {
  REVIEW_CRITERIA,
  computeReviewOverall,
  formatDecimal,
  formatPriceCad,
} from '../../lib/format';
import { RatingBar } from '../../components/StarRating';
import { CourseReviewModal } from './CourseReviewModal';

interface CourseDetailSheetProps {
  course: Course;
  holes: Hole[];
  reviews: CourseReview[];
  avgOverall: number | null;
  avgBeer: number | null;
  avgPrice: number | null;
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  onClose: () => void;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
}

const PLAY_AGAIN_LABELS: Record<CourseReview['play_again'], { text: string; cls: string }> = {
  yes: { text: 'À refaire', cls: 'bg-[var(--color-fairway-soft)] text-[var(--color-fairway)]' },
  maybe: { text: 'Pourquoi pas', cls: 'bg-[var(--color-amber-soft)] text-[#9e5d06]' },
  no: { text: 'À éviter', cls: 'bg-[var(--color-clay-soft)] text-[var(--color-clay)]' },
};

export function CourseDetailSheet({
  course,
  holes,
  reviews,
  avgOverall,
  avgBeer,
  avgPrice,
  playersById,
  currentPlayerId,
  onClose,
  onUpsertReview,
}: CourseDetailSheetProps) {
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const myReview = reviews.find((r) => r.player_id === currentPlayerId) ?? null;

  const criteriaAverages = REVIEW_CRITERIA.map((criterion) => {
    const vals = reviews
      .map((r) => r[criterion.key])
      .filter((v): v is number => typeof v === 'number');
    const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return { ...criterion, avg };
  });

  const hasCoords = course.latitude !== null && course.longitude !== null;
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${course.latitude},${course.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(course.name)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--color-ink)]/60 backdrop-blur-[2px] sm:items-center"
    >
      <div className="flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-[var(--color-linen)] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-hairline)] bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-bold text-[var(--color-ink)]">
              {course.name}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <MapPin className="h-3.5 w-3.5" />
              {course.city || 'Parcours'} • {course.hole_count} trous • Par {course.par_total}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-full bg-[var(--color-linen)] p-2 text-[var(--color-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Chiffres clés */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Note globale
              </p>
              <p className="score-mono mt-1 flex items-center justify-center gap-1 text-lg font-bold text-[var(--color-fairway)]">
                <Star className="h-4 w-4 fill-current" />
                {formatDecimal(avgOverall, 1)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Bière 19e
              </p>
              <p className="score-mono mt-1 flex items-center justify-center gap-1 text-lg font-bold text-[var(--color-amber)]">
                <Beer className="h-4 w-4" />
                {formatDecimal(avgBeer, 1)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Tarif moyen
              </p>
              <p className="score-mono mt-1 text-lg font-bold text-[var(--color-ink)]">
                {formatPriceCad(avgPrice)}
              </p>
            </div>
          </div>

          {/* Fiche technique + GPS */}
          <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  Caractéristiques WHS & GPS
                </p>
                <p className="score-mono mt-1 text-xs font-semibold text-[var(--color-ink)]">
                  Rating : {course.course_rating ?? '—'} • Slope : {course.slope_rating ?? '—'}
                </p>
                {hasCoords && (
                  <p className="score-mono mt-0.5 text-[11px] text-[var(--color-muted)]">
                    {course.latitude?.toFixed(4)}, {course.longitude?.toFixed(4)}
                  </p>
                )}
              </div>

              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-fairway-soft)] px-3 py-2 text-xs font-semibold text-[var(--color-fairway)] hover:bg-[var(--color-fairway)] hover:text-white transition"
              >
                <MapPin className="h-3.5 w-3.5" />
                Carte
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            {holes.length > 0 && (
              <div className="scorecard-scroll mt-3 overflow-x-auto border-t border-[var(--color-hairline)] pt-2.5">
                <table className="w-max min-w-full text-center text-[11px]">
                  <thead>
                    <tr className="text-[var(--color-muted)]">
                      <th className="pr-2 text-left font-bold">Trou</th>
                      {holes.map((h) => (
                        <th key={h.id} className="score-mono px-1.5 font-bold">
                          {h.hole_number}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="pr-2 text-left font-semibold text-[var(--color-ink)]">Par</td>
                      {holes.map((h) => (
                        <td key={h.id} className="score-mono px-1.5 py-0.5 font-semibold">
                          {h.par}
                        </td>
                      ))}
                    </tr>
                    {holes.some((h) => h.distance_yards) && (
                      <tr className="text-[var(--color-muted)]">
                        <td className="pr-2 text-left">Vgs</td>
                        {holes.map((h) => (
                          <td key={h.id} className="score-mono px-1.5 py-0.5">
                            {h.distance_yards ?? '—'}
                          </td>
                        ))}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Moyennes par critère */}
          {reviews.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Détail des notes du groupe ({reviews.length} avis)
              </p>
              <div className="space-y-1.5 pt-1">
                {criteriaAverages.map((c) => (
                  <RatingBar
                    key={c.key}
                    label={c.label}
                    value={c.avg}
                    variant={c.key === 'beer_rating' ? 'beer' : 'star'}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Avis individuels */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Avis des membres
            </p>
            {reviews.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[var(--color-hairline)] bg-white/70 p-4 text-center text-xs text-[var(--color-muted)]">
                Aucun avis pour ce parcours. Sois le premier à noter la bière du 19e !
              </p>
            ) : (
              reviews.map((rev) => {
                const author = playersById[rev.player_id];
                const overall = computeReviewOverall(rev);
                const badge = PLAY_AGAIN_LABELS[rev.play_again];
                return (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--color-ink)]">
                        {author?.display_name ?? 'Membre'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        <span className="score-mono text-xs font-bold text-[var(--color-fairway)]">
                          {formatDecimal(overall, 1)}/5
                        </span>
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                        « {rev.comment} »
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--color-muted)]">
                      <span className="score-mono inline-flex items-center gap-1 font-semibold text-[#9e5d06]">
                        <Beer className="h-3 w-3" /> {formatDecimal(rev.beer_rating, 1)}
                      </span>
                      {rev.price_per_person !== null && (
                        <span className="score-mono">{formatPriceCad(rev.price_per_person)}</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="border-t border-[var(--color-hairline)] bg-white px-5 py-3.5 safe-bottom">
          <button
            type="button"
            onClick={() => setReviewModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-fairway)] py-3 text-xs font-semibold text-white hover:bg-[var(--color-fairway-dark)]"
          >
            <MessageSquarePlus className="h-4 w-4" />
            {myReview ? 'Modifier mon avis' : 'Ajouter mon avis sur ce parcours'}
          </button>
        </div>
      </div>

      {reviewModalOpen && (
        <CourseReviewModal
          course={course}
          existingReview={myReview}
          onClose={() => setReviewModalOpen(false)}
          onSubmit={async (payload) => {
            await onUpsertReview(payload);
            setReviewModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
