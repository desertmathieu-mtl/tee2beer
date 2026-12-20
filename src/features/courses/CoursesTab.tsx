import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  Search,
} from 'lucide-react';
import { APP_ICONS } from '../../lib/iconRegistry';

const {
  beer: Beer,
  navRounds: Flag,
  navCourses: MapPin,
  navigation: Navigation,
  star: Star,
} = APP_ICONS;
import type {
  Course,
  CourseReview,
  Hole,
  PlayAgain,
  Player,
  Round,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import type {
  UpdateCourseGeoPayload,
  UpsertReviewPayload,
} from '../../hooks/useTee2BeerData';
import { computeReviewOverall, formatDecimal, formatPriceCad } from '../../lib/format';
import {
  VERDICT_META,
  computeGroupVerdict,
  formatDistanceKm,
  haversineKm,
  type GroupVerdict,
  type UserCoords,
} from '../../lib/geo';
import { CourseDetailSheet } from './CourseDetailSheet';

const LazyCoursesMapView = lazy(() =>
  import('./CoursesMapView').then((mod) => ({ default: mod.CoursesMapView }))
);

interface CoursesTabProps {
  courses: Course[];
  holes: Hole[];
  reviews: CourseReview[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  accessToken?: string;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
  onUpdateCourseGeo: (courseId: string, payload: UpdateCourseGeoPayload) => Promise<void>;
  onSelectRound?: (roundId: string) => void;
}

type ViewMode = 'list' | 'map';
type SortKey = 'overall' | 'beer' | 'price' | 'distance' | 'name';
type VerdictFilter = 'all' | PlayAgain;
type HoleFilter = 'all' | '9' | '18';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function CoursesTab({
  courses,
  holes,
  reviews,
  rounds,
  roundPlayers,
  roundScores,
  playersById,
  currentPlayerId,
  accessToken,
  onUpsertReview,
  onUpdateCourseGeo,
  onSelectRound,
}: CoursesTabProps) {
  const isDesktop = useIsDesktop();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('overall');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');
  const [holeFilter, setHoleFilter] = useState<HoleFilter>('all');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  const [userCoords, setUserCoords] = useState<UserCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const requestUserLocation = useCallback((alsoSortByDistance = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNotice("La géolocalisation n'est pas disponible sur cet appareil.");
      return;
    }
    setLocating(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setLocating(false);
        if (alsoSortByDistance) setSortBy('distance');
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoNotice('Autorisation GPS refusée. Active la localisation pour voir les distances.');
        } else {
          setGeoNotice('Impossible de récupérer ta position GPS pour le moment.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }, []);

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

      const verdict: GroupVerdict = computeGroupVerdict(courseReviews);

      const courseRounds = rounds.filter((r) => r.course_id === course.id);
      const courseRoundIds = new Set(courseRounds.map((r) => r.id));
      const equivVals = roundPlayers
        .filter((rp) => courseRoundIds.has(rp.round_id) && typeof rp.equiv_18 === 'number')
        .map((rp) => rp.equiv_18);
      const bestEquiv18 = equivVals.length > 0 ? Math.min(...equivVals) : null;

      const distanceKm =
        userCoords &&
        typeof course.latitude === 'number' &&
        typeof course.longitude === 'number'
          ? haversineKm(
              userCoords.latitude,
              userCoords.longitude,
              course.latitude,
              course.longitude
            )
          : null;

      return {
        course,
        reviews: courseReviews,
        avgOverall,
        avgBeer,
        avgPrice,
        verdict,
        roundsCount: courseRounds.length,
        bestEquiv18,
        distanceKm,
      };
    });
  }, [courses, reviews, rounds, roundPlayers, userCoords]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter((item) => {
        if (q) {
          const hay = [item.course.name, item.course.city ?? '', item.course.address ?? '']
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (verdictFilter !== 'all' && item.verdict !== verdictFilter) {
          return false;
        }
        if (holeFilter === '9' && item.course.hole_count > 11) {
          return false;
        }
        if (holeFilter === '18' && item.course.hole_count < 12) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'beer') {
          return (b.avgBeer ?? -1) - (a.avgBeer ?? -1);
        }
        if (sortBy === 'price') {
          return (a.avgPrice ?? Number.POSITIVE_INFINITY) - (b.avgPrice ?? Number.POSITIVE_INFINITY);
        }
        if (sortBy === 'distance') {
          return (
            (a.distanceKm ?? Number.POSITIVE_INFINITY) -
            (b.distanceKm ?? Number.POSITIVE_INFINITY)
          );
        }
        if (sortBy === 'name') {
          return a.course.name.localeCompare(b.course.name, 'fr');
        }
        return (b.avgOverall ?? -1) - (a.avgOverall ?? -1);
      });
  }, [enriched, query, verdictFilter, holeFilter, sortBy]);

  const selected = useMemo(
    () => enriched.find((item) => item.course.id === selectedCourseId) ?? null,
    [enriched, selectedCourseId]
  );

  // Vue Fiche Parcours dédiée (zéro modale sur Mobile & Desktop)
  if (selected) {
    return (
      <CourseDetailSheet
        course={selected.course}
        holes={holes
          .filter((h) => h.course_id === selected.course.id)
          .sort((a, b) => a.hole_number - b.hole_number)}
        reviews={selected.reviews}
        rounds={rounds}
        roundPlayers={roundPlayers}
        roundScores={roundScores}
        avgOverall={selected.avgOverall}
        avgBeer={selected.avgBeer}
        avgPrice={selected.avgPrice}
        verdict={selected.verdict}
        distanceKm={selected.distanceKm}
        playersById={playersById}
        currentPlayerId={currentPlayerId}
        accessToken={accessToken}
        onClose={() => setSelectedCourseId(null)}
        onUpsertReview={onUpsertReview}
        onUpdateCourseGeo={onUpdateCourseGeo}
        onSelectRound={onSelectRound}
      />
    );
  }

  return (
    <section className="space-y-4">
      {/* Bannière Hero Fun */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
              Catalogue, Bières & Carte GPS
            </p>
            <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Parcours ({filtered.length})
            </h1>
          </div>

          <button
            id="geolocate-me-btn"
            type="button"
            disabled={locating}
            onClick={() => requestUserLocation(false)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition ${
              userCoords
                ? 'bg-sky-500 text-white shadow-sm'
                : 'hero-beer text-slate-950 shadow-sm hover:brightness-105'
            }`}
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
            {userCoords ? 'Localisé' : 'Me localiser'}
          </button>
        </div>
      </header>

      {/* Bascule Liste | Carte (Mobile & Tablette < lg ; Desktop affiche les deux côte à côte) */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-white p-1.5 shadow-2xs lg:hidden">
        <button
          id="courses-view-list"
          type="button"
          onClick={() => setViewMode('list')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
            viewMode === 'list'
              ? 'hero-fairway text-white shadow-xs'
              : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <List className="h-4 w-4" />
          Liste
        </button>
        <button
          id="courses-view-map"
          type="button"
          onClick={() => setViewMode('map')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
            viewMode === 'map'
              ? 'hero-fairway text-white shadow-xs'
              : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <MapIcon className="h-4 w-4" />
          Carte
        </button>
      </div>

      {geoNotice && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          {geoNotice}
        </div>
      )}

      {/* Recherche + Filtres + Tri */}
      <div className="fun-card space-y-3 rounded-3xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
            <input
              type="search"
              aria-label="Rechercher un parcours"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un parcours, une ville ou une adresse…"
              className="min-h-[44px] w-full rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 py-2.5 pl-10 pr-4 text-sm focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {/* Filtres À refaire & Trous */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'Tous' },
                { key: 'yes', label: 'Oui' },
                { key: 'maybe', label: 'Peut-être' },
                { key: 'no', label: 'Non' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setVerdictFilter(opt.key)}
                className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition ${
                  verdictFilter === opt.key
                    ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-400'
                    : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {opt.key === 'all' ? 'À refaire : Tous' : opt.label}
              </button>
            ))}

            <div className="flex items-center gap-1 rounded-full border border-[var(--color-hairline)] bg-[var(--color-linen)] p-0.5 text-xs">
              {(
                [
                  { key: 'all', label: 'Tous' },
                  { key: '9', label: '9T' },
                  { key: '18', label: '18T' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setHoleFilter(opt.key)}
                  className={`min-h-[34px] rounded-full px-2.5 font-extrabold transition ${
                    holeFilter === opt.key
                      ? 'bg-slate-900 text-white'
                      : 'text-[var(--color-muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tri */}
        {(isDesktop || viewMode === 'list') && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-hairline)]/70 pt-2.5">
            <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Trier :
            </span>
            <button
              type="button"
              onClick={() => setSortBy('overall')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-bold transition ${
                sortBy === 'overall'
                  ? 'hero-fairway text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              Note
            </button>

            <button
              type="button"
              onClick={() => setSortBy('beer')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-bold transition ${
                sortBy === 'beer'
                  ? 'hero-beer text-slate-950'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <Beer className="h-3.5 w-3.5" />
              Bière 19e
            </button>

            <button
              type="button"
              onClick={() => setSortBy('price')}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-bold transition ${
                sortBy === 'price'
                  ? 'bg-slate-900 text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <DollarSign className="h-3.5 w-3.5" />
              Prix
            </button>

            <button
              type="button"
              onClick={() => {
                if (userCoords) {
                  setSortBy('distance');
                } else {
                  requestUserLocation(true);
                }
              }}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-bold transition ${
                sortBy === 'distance'
                  ? 'bg-sky-600 text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              Distance
            </button>

            <button
              type="button"
              onClick={() => setSortBy('name')}
              className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition ${
                sortBy === 'name'
                  ? 'bg-slate-900 text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              A–Z
            </button>
          </div>
        )}
      </div>

      {/* Desktop : Split Liste (5 cols) + Carte (7 cols) | Mobile : Liste ou Carte */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {(isDesktop || viewMode === 'list') && (
          <div className="space-y-3 lg:col-span-5">
            {filtered.map(
              ({
                course,
                reviews: cReviews,
                avgOverall,
                avgBeer,
                avgPrice,
                verdict,
                roundsCount,
                bestEquiv18,
                distanceKm,
              }) => {
                const vMeta = VERDICT_META[verdict];
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => setSelectedCourseId(course.id)}
                    className="fun-card block w-full rounded-3xl p-4 text-left transition hover:border-emerald-300 active:scale-[0.995]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white shadow-2xs"
                            style={{ backgroundColor: vMeta.color }}
                            title={vMeta.label}
                          />
                          <h2 className="truncate font-display text-base font-extrabold text-[var(--color-ink)]">
                            {course.name}
                          </h2>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-[var(--color-muted)]">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">
                            {course.city || (course.latitude ? 'GPS disponible' : 'Parcours du club')}
                          </span>
                          <span>•</span>
                          <span className="score-mono font-bold text-[var(--color-ink)]">
                            {course.hole_count}T • Par {course.par_total}
                          </span>
                          {distanceKm !== null && (
                            <>
                              <span>•</span>
                              <span className="score-mono font-extrabold text-sky-700">
                                {formatDistanceKm(distanceKm)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      <span className="score-mono inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {formatDecimal(avgOverall, 1)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="score-mono inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                        <Beer className="h-3.5 w-3.5 text-amber-600" />
                        {formatDecimal(avgBeer, 1)}/5
                      </span>

                      {avgPrice !== null && (
                        <span className="score-mono rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 font-bold text-[var(--color-ink)]">
                          ~{formatPriceCad(avgPrice)}
                        </span>
                      )}

                      {roundsCount > 0 && (
                        <span className="score-mono inline-flex items-center gap-1 rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-muted)]">
                          <Flag className="h-3 w-3 text-emerald-600" />
                          {roundsCount}p
                          {bestEquiv18 !== null ? ` • rec. ${formatDecimal(bestEquiv18, 1)}` : ''}
                        </span>
                      )}

                      <span className="ml-auto text-[11px] font-semibold text-[var(--color-muted)]">
                        {cReviews.length} avis
                      </span>
                    </div>
                  </button>
                );
              }
            )}

            {filtered.length === 0 && (
              <div className="fun-card rounded-3xl border-dashed p-8 text-center text-xs font-medium text-[var(--color-muted)]">
                Aucun parcours ne correspond à ces filtres.
              </div>
            )}
          </div>
        )}

        {(isDesktop || viewMode === 'map') && (
          <div className="lg:col-span-7 lg:sticky lg:top-20">
            <Suspense
              fallback={
                <div className="fun-card flex h-[420px] items-center justify-center rounded-3xl text-xs font-semibold text-[var(--color-muted)]">
                  Chargement de la carte des parcours…
                </div>
              }
            >
              <LazyCoursesMapView
                items={filtered}
                userCoords={userCoords}
                onSelectCourse={setSelectedCourseId}
              />
            </Suspense>
          </div>
        )}
      </div>
    </section>
  );
}
