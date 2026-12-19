import { useCallback, useMemo, useState } from 'react';
import {
  Beer,
  DollarSign,
  Flag,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  Star,
} from 'lucide-react';
import type {
  Course,
  CourseReview,
  Hole,
  PlayAgain,
  Player,
  Round,
  RoundPlayer,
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
import { CoursesMapView } from './CoursesMapView';

interface CoursesTabProps {
  courses: Course[];
  holes: Hole[];
  reviews: CourseReview[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  accessToken?: string;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
  onUpdateCourseGeo: (courseId: string, payload: UpdateCourseGeoPayload) => Promise<void>;
}

type ViewMode = 'list' | 'map';
type SortKey = 'overall' | 'beer' | 'price' | 'distance' | 'name';
type VerdictFilter = 'all' | PlayAgain;
type HoleFilter = 'all' | '9' | '18';

export function CoursesTab({
  courses,
  holes,
  reviews,
  rounds,
  roundPlayers,
  playersById,
  currentPlayerId,
  accessToken,
  onUpsertReview,
  onUpdateCourseGeo,
}: CoursesTabProps) {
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

  return (
    <section className="space-y-3.5">
      <header className="flex items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-fairway)]">
            Catalogue & Carte GPS
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--color-ink)]">
            Parcours ({filtered.length})
          </h1>
        </div>

        <button
          id="geolocate-me-btn"
          type="button"
          disabled={locating}
          onClick={() => requestUserLocation(false)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            userCoords
              ? 'bg-[#e8f0fe] text-[#1d4ed8] ring-1 ring-[#2563eb]/30'
              : 'border border-[var(--color-hairline)] bg-white text-[var(--color-ink)] hover:border-[var(--color-fairway)]/40'
          }`}
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5" />
          )}
          {userCoords ? 'Localisé' : 'Me localiser'}
        </button>
      </header>

      {/* Bascule Liste | Carte (1 tap) */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--color-hairline)] bg-white p-1 shadow-2xs">
        <button
          id="courses-view-list"
          type="button"
          onClick={() => setViewMode('list')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            viewMode === 'list'
              ? 'bg-[var(--color-fairway)] text-white shadow-2xs'
              : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <List className="h-3.5 w-3.5" />
          Liste
        </button>
        <button
          id="courses-view-map"
          type="button"
          onClick={() => setViewMode('map')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            viewMode === 'map'
              ? 'bg-[var(--color-fairway)] text-white shadow-2xs'
              : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          Carte
        </button>
      </div>

      {geoNotice && (
        <div className="rounded-2xl border border-[var(--color-amber)]/30 bg-[var(--color-amber-soft)]/70 px-3.5 py-2 text-xs text-[#704204]">
          {geoNotice}
        </div>
      )}

      {/* Recherche + Filtres À refaire & Trous */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un parcours, une ville ou une adresse…"
            className="w-full rounded-2xl border border-[var(--color-hairline)] bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[var(--color-fairway)]"
          />
        </div>

        {/* Filtres communs Liste + Carte */}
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
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                verdictFilter === opt.key
                  ? 'bg-[var(--color-fairway-soft)] text-[var(--color-fairway)] ring-1 ring-[var(--color-fairway)]/35'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              {opt.key === 'all' ? 'À refaire : Tous' : opt.label}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-1 rounded-full border border-[var(--color-hairline)] bg-white p-0.5 text-[11px]">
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
                className={`rounded-full px-2 py-0.5 font-semibold transition ${
                  holeFilter === opt.key
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'text-[var(--color-muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tri (mode Liste) */}
        {viewMode === 'list' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSortBy('overall')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                sortBy === 'overall'
                  ? 'bg-[var(--color-fairway)] text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <Star className="h-3 w-3" />
              Note
            </button>

            <button
              type="button"
              onClick={() => setSortBy('beer')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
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
              onClick={() => setSortBy('price')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                sortBy === 'price'
                  ? 'bg-[var(--color-ink)] text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <DollarSign className="h-3 w-3" />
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                sortBy === 'distance'
                  ? 'bg-[#2563eb] text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              <Navigation className="h-3 w-3" />
              Distance
            </button>

            <button
              type="button"
              onClick={() => setSortBy('name')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                sortBy === 'name'
                  ? 'bg-[var(--color-ink)] text-white'
                  : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
              }`}
            >
              A–Z
            </button>
          </div>
        )}
      </div>

      {/* Contenu : Carte ou Liste */}
      {viewMode === 'map' ? (
        <CoursesMapView
          items={filtered}
          userCoords={userCoords}
          onSelectCourse={setSelectedCourseId}
        />
      ) : (
        <div className="space-y-3">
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
                <article
                  key={course.id}
                  onClick={() => setSelectedCourseId(course.id)}
                  className="cursor-pointer rounded-3xl border border-[var(--color-hairline)] bg-white p-4 shadow-2xs transition hover:border-[var(--color-fairway)]/40 active:scale-[0.995]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: vMeta.color }}
                          title={vMeta.label}
                        />
                        <h2 className="truncate text-[15px] font-bold text-[var(--color-ink)]">
                          {course.name}
                        </h2>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--color-muted)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {course.city || (course.latitude ? 'GPS disponible' : 'Parcours du club')}
                        </span>
                        <span>•</span>
                        <span className="score-mono font-semibold text-[var(--color-ink)]">
                          {course.hole_count}T • Par {course.par_total}
                        </span>
                        {distanceKm !== null && (
                          <>
                            <span>•</span>
                            <span className="score-mono font-semibold text-[#1d4ed8]">
                              {formatDistanceKm(distanceKm)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="score-mono inline-flex items-center gap-1 rounded-xl bg-[var(--color-fairway-soft)] px-2.5 py-1 text-xs font-bold text-[var(--color-fairway)]">
                        <Star className="h-3 w-3 fill-current" />
                        {formatDecimal(avgOverall, 1)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="score-mono inline-flex items-center gap-1 rounded-full bg-[var(--color-amber-soft)] px-2.5 py-0.5 font-semibold text-[#9e5d06]">
                      <Beer className="h-3 w-3" />
                      {formatDecimal(avgBeer, 1)}/5
                    </span>

                    {avgPrice !== null && (
                      <span className="score-mono rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 font-semibold text-[var(--color-ink)]">
                        ~{formatPriceCad(avgPrice)}
                      </span>
                    )}

                    {roundsCount > 0 && (
                      <span className="score-mono inline-flex items-center gap-1 rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                        <Flag className="h-3 w-3" />
                        {roundsCount}p
                        {bestEquiv18 !== null ? ` • rec. ${formatDecimal(bestEquiv18, 1)}` : ''}
                      </span>
                    )}

                    <span className="ml-auto text-[11px] font-medium text-[var(--color-muted)]">
                      {cReviews.length} avis
                    </span>
                  </div>
                </article>
              );
            }
          )}

          {filtered.length === 0 && (
            <div className="rounded-3xl border border-dashed border-[var(--color-hairline)] bg-white/70 p-8 text-center text-xs text-[var(--color-muted)]">
              Aucun parcours ne correspond à ces filtres.
            </div>
          )}
        </div>
      )}

      {selected && (
        <CourseDetailSheet
          course={selected.course}
          holes={holes
            .filter((h) => h.course_id === selected.course.id)
            .sort((a, b) => a.hole_number - b.hole_number)}
          reviews={selected.reviews}
          rounds={rounds}
          roundPlayers={roundPlayers}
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
        />
      )}
    </section>
  );
}
