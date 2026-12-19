import { useState, type FormEvent } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import type { Course, CourseReview, PlayAgain } from '../../lib/database.types';
import type { UpsertReviewPayload } from '../../hooks/useTee2BeerData';
import { REVIEW_CRITERIA, type ReviewCriterionKey } from '../../lib/format';
import { RatingBar } from '../../components/StarRating';

interface CourseReviewModalProps {
  course: Course;
  existingReview: CourseReview | null;
  onClose: () => void;
  onSubmit: (payload: UpsertReviewPayload) => Promise<void>;
}

/**
 * Formulaire d'avis personnel sur un parcours — rendu inline (sans modale).
 */
export function CourseReviewModal({
  course,
  existingReview,
  onClose,
  onSubmit,
}: CourseReviewModalProps) {
  const [price, setPrice] = useState(
    existingReview?.price_per_person !== null && existingReview?.price_per_person !== undefined
      ? String(existingReview.price_per_person)
      : ''
  );
  const [playAgain, setPlayAgain] = useState<PlayAgain>(existingReview?.play_again ?? 'yes');
  const [comment, setComment] = useState(existingReview?.comment ?? '');
  const [ratings, setRatings] = useState<Record<ReviewCriterionKey, number | null>>({
    accessibility: existingReview?.accessibility ?? 4,
    course_quality: existingReview?.course_quality ?? 4,
    greens_quality: existingReview?.greens_quality ?? 4,
    difficulty: existingReview?.difficulty ?? 3,
    practice_rating: existingReview?.practice_rating ?? 3,
    location_rating: existingReview?.location_rating ?? 4,
    value_rating: existingReview?.value_rating ?? 4,
    beer_rating: existingReview?.beer_rating ?? 4,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const parsedPrice = price.trim() ? Number(price) : null;
      await onSubmit({
        course_id: course.id,
        price_per_person: parsedPrice !== null && !Number.isNaN(parsedPrice) ? parsedPrice : null,
        ...ratings,
        play_again: playAgain,
        comment: comment.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'avis.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
      >
        <ArrowLeft className="h-4 w-4 text-emerald-600" />
        Retour à la fiche parcours
      </button>

      <div className="fun-card overflow-hidden rounded-3xl">
        <div className="hero-fairway px-5 py-4 text-white">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
            Mon avis du 19e trou
          </p>
          <h2 className="font-display mt-0.5 text-xl font-extrabold sm:text-2xl">{course.name}</h2>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          {/* Prix + À refaire */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="review-price"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Tarif / pers. ($)
              </label>
              <input
                id="review-price"
                type="number"
                min={0}
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="ex. 75"
                className="score-mono mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm font-bold focus:border-emerald-500"
              />
            </div>

            <div>
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                À refaire ?
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'yes', label: 'Oui', activeCls: 'bg-emerald-600 text-white' },
                    { id: 'maybe', label: 'Peut-être', activeCls: 'bg-amber-500 text-slate-950' },
                    { id: 'no', label: 'Non', activeCls: 'bg-rose-600 text-white' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlayAgain(opt.id)}
                    aria-pressed={playAgain === opt.id}
                    className={`min-h-[44px] rounded-xl text-xs font-extrabold transition ${
                      playAgain === opt.id
                        ? `${opt.activeCls} shadow-xs`
                        : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 8 critères 0–5 */}
          <div className="space-y-2 rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Notes (0 à 5)
            </p>
            <div className="divide-y divide-[var(--color-hairline)]/50">
              {REVIEW_CRITERIA.map((criterion) => (
                <div key={criterion.key} className="py-1.5 first:pt-1 last:pb-0">
                  <RatingBar
                    label={criterion.label}
                    value={ratings[criterion.key]}
                    variant={criterion.key === 'beer_rating' ? 'beer' : 'star'}
                    onChange={(val) =>
                      setRatings((prev) => ({
                        ...prev,
                        [criterion.key]: val,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Commentaire */}
          <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <label
              htmlFor="review-comment"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
            >
              Commentaire
            </label>
            <textarea
              id="review-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="État des greens, rythme de jeu, sélection de bières sur la terrasse…"
              className="mt-1.5 w-full resize-none rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-3 text-sm focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-hairline)] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-bold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="hero-fairway inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Enregistrement…' : 'Enregistrer mon avis'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
