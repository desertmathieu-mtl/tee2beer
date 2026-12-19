import { useState, type FormEvent } from 'react';
import { Save, X } from 'lucide-react';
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
    accessibility_rating: existingReview?.accessibility_rating ?? 4,
    course_quality_rating: existingReview?.course_quality_rating ?? 4,
    greens_quality_rating: existingReview?.greens_quality_rating ?? 4,
    difficulty_rating: existingReview?.difficulty_rating ?? 3,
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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[var(--color-ink)]/70 backdrop-blur-[2px] sm:items-center"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-[var(--color-linen)] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-hairline)] bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-fairway)]">
              Mon avis
            </p>
            <h2 className="font-display truncate text-lg font-bold text-[var(--color-ink)]">
              {course.name}
            </h2>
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
          {/* Prix + À refaire */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Tarif / pers. ($)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="ex. 75"
                className="score-mono mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2 text-sm font-semibold outline-none focus:border-[var(--color-fairway)] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                À refaire ?
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'yes', label: 'Oui' },
                    { id: 'maybe', label: 'Bof' },
                    { id: 'no', label: 'Non' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlayAgain(opt.id)}
                    className={`rounded-xl py-2 text-xs font-bold transition ${
                      playAgain === opt.id
                        ? 'bg-[var(--color-fairway)] text-white'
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
          <div className="space-y-2.5 rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Notes (0 à 5)
            </p>
            {REVIEW_CRITERIA.map((criterion) => (
              <RatingBar
                key={criterion.key}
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
            ))}
          </div>

          {/* Commentaire */}
          <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Commentaire
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="État des greens, rythme de jeu, sélection de bières sur la terrasse…"
              className="mt-1.5 w-full resize-none rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-3 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-[var(--color-clay-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-clay)]">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--color-hairline)] bg-white px-5 py-3.5 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--color-hairline)] px-4 py-2.5 text-xs font-semibold text-[var(--color-muted)]"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-fairway)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--color-fairway-dark)] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>
  );
}
