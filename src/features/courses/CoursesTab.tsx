import { useMemo, useState } from 'react';
import { Beer, CheckCircle2, MapPin, Search, Star } from 'lucide-react';
import type { Course, CourseReview, Hole, Player } from '../../lib/database.types';
import type { UpsertReviewPayload } from '../../hooks/useTee2BeerData';
import { computeReviewOverall, formatDecimal, formatPriceCad } from '../../lib/format';
import { CourseDetailSheet } from './CourseDetailSheet';

interface CoursesTabProps {
  courses: Course[];
  holes: Hole[];
  reviews: CourseReview[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
}

type SortKey = 'overall' | 'beer' | 'name';

export function CoursesTab({
  courses,
  holes,
  reviews,
  playersById,
  currentPlayerId,
  onUpsertReview,
}: CoursesTabProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('overall');
  const [onlyPlayAgain, setOnlyPlayAgain] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  const enriched = useMemo(() => {
    return courses.map((course) => {
      const courseReviews = reviews.filter((r) => r.course_id === course.id);
      const overallVals = courseReviews
        .map(computeReviewOverall)
        .filter((v): v is number => v !== null);
      const avgOverall =
        overallVals.length > 0
          ? overallVals.reduce((a, b) => a + b, 0) / overallVals.length
          : null;

      const beerVals = courseReviews
        .map((r) => r.beer_rating)
        .filter((v): v is number => typeof v === 'number');
      const avgBeer =
        beerVals.length > 0 ? beerVals.reduce((a, b) => a + b, 0) / beerVals.length : null;

      const priceVals = courseReviews
        .map((r) => r.price_per_person)
        .filter((v): v is number => typeof v === 'number');
      const avgPrice =
        priceVals.length > 0 ? priceVals.reduce((a, b) => a + b, 0) / priceVals.length : null;

      const yesCount = courseReviews.filter((r) => r.play_again === 'yes').length;
      const playAgainRatio =
        courseReviews.length > 0 ? yesCount / courseReviews.length : 0;

      return {
        course,
        reviews: courseReviews,
        avgOverall,
        avgBeer,
        avgPrice,
        yesCount,
        playAgainRatio,
      };
    });
  }, [courses, reviews]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter((item) => {
        if (q && !item.course.name.toLowerCase().includes(q) && !(item.course.city ?? '').toLowerCase().includes(q)) {
          return false;
        }
        if (onlyPlayAgain && item.yesCount === 0) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'beer') {
          return (b.avgBeer ?? -1) - (a.avgBeer ?? -1);
        }
        if (sortBy === 'name') {
          return a.course.name.localeCompare(b.course.name, 'fr');
        }
        return (b.avgOverall ?? -1) - (a.avgOverall ?? -1);
      });
  }, [enriched, query, sortBy, onlyPlayAgain]);

  const selected = useMemo(
    () => enriched.find((item) => item.course.id === selectedCourseId) ?? null,
    [enriched, selectedCourseId]
  );

  return (
    <section className="space-y-4">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-fairway)]">
          Catalogue & Avis
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
          Parcours ({courses.length})
        </h1>
      </header>

      {/* Recherche + Tri + Filtre À refaire */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un parcours ou une ville…"
            className="w-full rounded-2xl border border-[var(--color-hairline)] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[var(--color-fairway)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSortBy('overall')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              sortBy === 'overall'
                ? 'bg-[var(--color-fairway)] text-white'
                : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
            }`}
          >
            <Star className="h-3 w-3" />
            Note globale
          </button>

          <button
            type="button"
            onClick={() => setSortBy('beer')}
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              sortBy === 'beer'
                ? 'bg-[var(--color-amber)] text-white'
                : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
            }`}
          >
            <Beer className="h-3 w-3" />
            Bière 19e
          </button>

          <button
            type="button"
            onClick={() => setSortBy('name')}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              sortBy === 'name'
                ? 'bg-[var(--color-ink)] text-white'
                : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
            }`}
          >
            A–Z
          </button>

          <button
            type="button"
            onClick={() => setOnlyPlayAgain((v) => !v)}
            className={`ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              onlyPlayAgain
                ? 'bg-[var(--color-fairway-soft)] text-[var(--color-fairway)] ring-1 ring-[var(--color-fairway)]/35'
                : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            À refaire
          </button>
        </div>
      </div>

      {/* Liste des parcours */}
      <div className="space-y-3">
        {filtered.map(({ course, reviews: cReviews, avgOverall, avgBeer, avgPrice, yesCount }) => (
          <article
            key={course.id}
            onClick={() => setSelectedCourseId(course.id)}
            className="cursor-pointer rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs transition hover:border-[var(--color-fairway)]/40 active:scale-[0.995]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-bold text-[var(--color-ink)]">
                  {course.name}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{course.city || (course.latitude ? 'GPS disponible' : 'Parcours du club')}</span>
                  <span>•</span>
                  <span className="score-mono font-semibold text-[var(--color-ink)]">
                    {course.hole_count}T • Par {course.par_total}
                  </span>
                </p>
              </div>

              <div className="flex flex-col items-end shrink-0">
                <span className="score-mono inline-flex items-center gap-1 rounded-xl bg-[var(--color-fairway-soft)] px-2.5 py-1 text-xs font-bold text-[var(--color-fairway)]">
                  <Star className="h-3 w-3 fill-current" />
                  {formatDecimal(avgOverall, 1)}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="score-mono inline-flex items-center gap-1 rounded-full bg-[var(--color-amber-soft)] px-2.5 py-0.5 font-semibold text-[#9e5d06]">
                <Beer className="h-3 w-3" />
                {formatDecimal(avgBeer, 1)}/5
              </span>

              {avgPrice !== null && (
                <span className="score-mono rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 font-semibold text-[var(--color-ink)]">
                  ~{formatPriceCad(avgPrice)}
                </span>
              )}

              {course.course_rating && course.slope_rating && (
                <span className="score-mono rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                  CR {course.course_rating} / Slope {course.slope_rating}
                </span>
              )}

              <span className="ml-auto text-[11px] font-medium text-[var(--color-muted)]">
                {cReviews.length} avis{yesCount > 0 ? ` • ${yesCount} « oui »` : ''}
              </span>
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="rounded-3xl border border-dashed border-[var(--color-hairline)] bg-white/70 p-8 text-center text-xs text-[var(--color-muted)]">
            Aucun parcours ne correspond à ces filtres.
          </div>
        )}
      </div>

      {selected && (
        <CourseDetailSheet
          course={selected.course}
          holes={holes
            .filter((h) => h.course_id === selected.course.id)
            .sort((a, b) => a.hole_number - b.hole_number)}
          reviews={selected.reviews}
          avgOverall={selected.avgOverall}
          avgBeer={selected.avgBeer}
          avgPrice={selected.avgPrice}
          playersById={playersById}
          currentPlayerId={currentPlayerId}
          onClose={() => setSelectedCourseId(null)}
          onUpsertReview={onUpsertReview}
        />
      )}
    </section>
  );
}
