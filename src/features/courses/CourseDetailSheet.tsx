import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Calendar,
  ChevronRight,
  ExternalLink,
  Flame,
  Globe,
  Loader2,
  LocateFixed,
  MessageSquarePlus,
  Minus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { APP_ICONS } from '../../lib/iconRegistry';
import type {
  Course,
  CourseReview,
  CourseWishlistItem,
  CourseWishlistVote,
  Hole,
  Player,
  Round,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import type {
  AddCourseWishlistPayload,
  UpdateCourseGeoPayload,
  UpsertReviewPayload,
} from '../../hooks/useTee2BeerData';
import {
  REVIEW_CRITERIA,
  computeReviewOverall,
  formatDateFr,
  formatDecimal,
  formatPriceCad,
  formatRelativePar,
  getSafeHttpUrl,
} from '../../lib/format';
import { buildPlayerCourseProgress } from '../../lib/courseProgress';
import {
  VERDICT_META,
  buildDirectionsUrl,
  formatDistanceKm,
  type GroupVerdict,
} from '../../lib/geo';
import { geocodeCourseWithWorker, isScanWorkerConfigured } from '../../lib/scanApi';
import { scrollPageToTop } from '../../lib/scroll';
import { RatingBar } from '../../components/StarRating';
import { ScoreCell } from '../../components/ScoreCell';
import { CourseReviewModal } from './CourseReviewModal';

const LazyCourseMiniMap = lazy(() =>
  import('./CoursesMapView').then((mod) => ({ default: mod.CourseMiniMap }))
);

const {
  beer: Beer,
  birdie: BirdieIcon,
  navRounds: Flag,
  navCourses: MapPin,
  navigation: Navigation,
  star: Star,
  navStats: Trophy,
  matchPlay: GolfFlag,
  strokePlay: CrownIcon,
  chaosCategory: NemesisIcon,
} = APP_ICONS;

interface CourseDetailSheetProps {
  course: Course;
  holes: Hole[];
  reviews: CourseReview[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundScores: RoundScore[];
  avgOverall: number | null;
  avgBeer: number | null;
  avgPrice: number | null;
  verdict: GroupVerdict;
  distanceKm: number | null;
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  isCurrentUserOwner: boolean;
  wishlistItem: CourseWishlistItem | null;
  wishlistVotes: CourseWishlistVote[];
  accessToken?: string;
  onClose: () => void;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
  onUpdateCourseGeo: (courseId: string, payload: UpdateCourseGeoPayload) => Promise<void>;
  onAddToWishlist: (payload: AddCourseWishlistPayload) => Promise<void>;
  onRemoveFromWishlist: (courseId: string) => Promise<void>;
  onToggleWishlistVote: (courseId: string) => Promise<void>;
  onSelectRound?: (roundId: string) => void;
}

const PLAY_AGAIN_LABELS: Record<CourseReview['play_again'], { text: string; cls: string }> = {
  yes: { text: 'À refaire', cls: 'bg-emerald-100 text-emerald-800' },
  maybe: { text: 'Peut-être', cls: 'bg-amber-100 text-amber-800' },
  no: { text: 'À éviter', cls: 'bg-rose-100 text-rose-700' },
};

function formatCompactDateFr(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat('fr-CA', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Fiche complète d'un parcours — vue dédiée inline (Mobile & Desktop), zéro modale.
 * Ordre : Hero → Carte À faire (si proposé) → GPS & Avis (2 colonnes) → Progression trou par trou du joueur actif
 * (Trou fétiche / Bête noire / Dynamique / Record + tableau) → Historique compact du groupe.
 */
export function CourseDetailSheet({
  course,
  holes,
  reviews,
  rounds,
  roundPlayers,
  roundScores,
  avgOverall,
  avgBeer,
  avgPrice,
  verdict,
  distanceKm,
  playersById,
  currentPlayerId,
  isCurrentUserOwner,
  wishlistItem,
  wishlistVotes,
  accessToken,
  onClose,
  onUpsertReview,
  onUpdateCourseGeo,
  onAddToWishlist,
  onRemoveFromWishlist,
  onToggleWishlistVote,
  onSelectRound,
}: CourseDetailSheetProps) {
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [wishlistError, setWishlistError] = useState<string | null>(null);
  const [selectedProgressPlayerId, setSelectedProgressPlayerId] = useState<string | null>(
    currentPlayerId
  );

  useEffect(() => {
    setSelectedProgressPlayerId(currentPlayerId);
  }, [course.id, currentPlayerId]);

  useEffect(() => {
    if (reviewFormOpen) {
      scrollPageToTop();
    }
  }, [reviewFormOpen]);

  const myReview = useMemo(
    () => reviews.find((r) => r.player_id === currentPlayerId) ?? null,
    [reviews, currentPlayerId]
  );

  const criteriaAverages = useMemo(
    () =>
      REVIEW_CRITERIA.map((criterion) => {
        const vals = reviews
          .map((r) => r[criterion.key])
          .filter((v): v is number => typeof v === 'number');
        const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        return { ...criterion, avg };
      }),
    [reviews]
  );

  const courseRounds = useMemo(
    () =>
      rounds
        .filter((r) => r.course_id === course.id)
        .sort((a, b) => b.played_on.localeCompare(a.played_on)),
    [rounds, course.id]
  );

  // Joueurs du groupe ayant déjà joué sur ce parcours (pour permettre de comparer)
  const courseParticipantPlayers = useMemo(() => {
    const courseRoundIds = new Set(courseRounds.map((r) => r.id));
    const counts = new Map<string, number>();
    for (const rp of roundPlayers) {
      if (courseRoundIds.has(rp.round_id)) {
        counts.set(rp.player_id, (counts.get(rp.player_id) ?? 0) + 1);
      }
    }
    const list: Array<{ player: Player; roundsCount: number }> = [];
    for (const [pid, count] of counts.entries()) {
      const p = playersById[pid];
      if (p) list.push({ player: p, roundsCount: count });
    }
    // Toujours mettre le joueur actif en premier s'il existe
    list.sort((a, b) => {
      if (a.player.id === currentPlayerId) return -1;
      if (b.player.id === currentPlayerId) return 1;
      if (b.roundsCount !== a.roundsCount) return b.roundsCount - a.roundsCount;
      return a.player.display_name.localeCompare(b.player.display_name, 'fr');
    });
    return list;
  }, [courseRounds, roundPlayers, playersById, currentPlayerId]);

  const effectiveProgressPlayerId = selectedProgressPlayerId ?? currentPlayerId;
  const inspectedPlayer = effectiveProgressPlayerId
    ? playersById[effectiveProgressPlayerId] ?? null
    : null;
  const isViewingSelf =
    Boolean(currentPlayerId) && effectiveProgressPlayerId === currentPlayerId;

  const playerProgress = useMemo(
    () =>
      buildPlayerCourseProgress({
        course,
        holes,
        rounds,
        roundPlayers,
        roundScores,
        playerId: effectiveProgressPlayerId,
      }),
    [course, holes, rounds, roundPlayers, roundScores, effectiveProgressPlayerId]
  );

  const hasCoords = typeof course.latitude === 'number' && typeof course.longitude === 'number';
  const safeWebsiteUrl = getSafeHttpUrl(course.website_url);
  const directionsUrl = hasCoords
    ? buildDirectionsUrl(course.latitude as number, course.longitude as number)
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        [course.name, course.address, course.city].filter(Boolean).join(', ')
      )}`;

  const verdictMeta = VERDICT_META[verdict];

  async function handleGeocodeCourse() {
    setGeocoding(true);
    setGeoError(null);
    try {
      const result = await geocodeCourseWithWorker({
        name: course.name,
        address: course.address ?? null,
        city: course.city ?? null,
        accessToken,
      });
      await onUpdateCourseGeo(course.id, {
        latitude: result.latitude,
        longitude: result.longitude,
        address: course.address || result.address,
        city: course.city || result.city,
      });
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : 'Localisation GPS impossible.');
    } finally {
      setGeocoding(false);
    }
  }

  if (reviewFormOpen) {
    return (
      <CourseReviewModal
        course={course}
        existingReview={myReview}
        onClose={() => setReviewFormOpen(false)}
        onSubmit={async (payload) => {
          await onUpsertReview(payload);
          setReviewFormOpen(false);
        }}
      />
    );
  }

  const trendDelta = playerProgress.trendDeltaEquiv18;
  const trendTone =
    trendDelta === null
      ? 'neutral'
      : trendDelta <= -0.5
        ? 'good'
        : trendDelta >= 0.5
          ? 'bad'
          : 'neutral';

  const userVotedWishlist = Boolean(
    currentPlayerId && wishlistVotes.some((v) => v.player_id === currentPlayerId)
  );
  const canManageWishlist = Boolean(
    wishlistItem &&
      (wishlistItem.proposed_by === currentPlayerId || isCurrentUserOwner)
  );
  const wishlistProposer = wishlistItem ? playersById[wishlistItem.proposed_by] ?? null : null;
  const wishlistVoterNames = wishlistVotes
    .map((v) => playersById[v.player_id]?.display_name)
    .filter((n): n is string => Boolean(n));
  const displayedPrice = avgPrice ?? wishlistItem?.estimated_price ?? null;

  async function handleQuickAddWishlist() {
    setWishlistBusy(true);
    setWishlistError(null);
    try {
      await onAddToWishlist({ courseId: course.id });
    } catch (err) {
      setWishlistError(
        err instanceof Error
          ? err.message
          : "Impossible d'ajouter ce parcours à la liste « À faire »."
      );
    } finally {
      setWishlistBusy(false);
    }
  }

  async function handleRemoveWishlist() {
    setWishlistBusy(true);
    setWishlistError(null);
    try {
      await onRemoveFromWishlist(course.id);
    } catch (err) {
      setWishlistError(
        err instanceof Error
          ? err.message
          : 'Impossible de retirer ce parcours de la liste « À faire ».'
      );
    } finally {
      setWishlistBusy(false);
    }
  }

  return (
    <article className="space-y-5">
      {/* Barre de navigation Retour */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-600" />
          Retour aux parcours
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!wishlistItem && currentPlayerId && (
            <button
              id="detail-add-wishlist-btn"
              type="button"
              disabled={wishlistBusy}
              onClick={() => void handleQuickAddWishlist()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-violet-200 bg-violet-50 px-3.5 text-xs font-extrabold text-violet-800 shadow-2xs transition hover:bg-violet-100 disabled:opacity-60"
            >
              {wishlistBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BookmarkPlus className="h-4 w-4" />
              )}
              Ajouter à « À faire »
            </button>
          )}

          <button
            type="button"
            onClick={() => setReviewFormOpen(true)}
            className="hero-beer inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-105"
          >
            <MessageSquarePlus className="h-4 w-4" />
            {myReview ? 'Modifier mon avis' : 'Noter ce parcours'}
          </button>
        </div>
      </div>

      {/* Hero du parcours */}
      <header className="hero-fairway relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${verdictMeta.pillClass}`}>
                {verdictMeta.label}
              </span>
              {wishlistItem && verdict !== 'todo' && (
                <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">
                  À faire
                </span>
              )}
              {distanceKm !== null && (
                <span className="score-mono rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {formatDistanceKm(distanceKm)}
                </span>
              )}
              <span className="score-mono rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                {course.hole_count} trous • Par {course.par_total}
              </span>
            </div>

            <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {course.name}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-50 sm:text-sm">
              <MapPin className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {[course.address, course.city].filter(Boolean).join(', ') || 'Parcours du club'}
              </span>
            </p>
          </div>

          {/* 3 KPIs rapides */}
          <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:min-w-[290px]">
            <div className="rounded-2xl bg-white/15 p-3 text-center backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                Note
              </p>
              <p className="score-mono mt-0.5 flex items-center justify-center gap-1 text-lg font-extrabold text-white">
                <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                {formatDecimal(avgOverall, 1)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 text-center backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                Bière 19e
              </p>
              <p className="score-mono mt-0.5 flex items-center justify-center gap-1 text-lg font-extrabold text-amber-300">
                <Beer className="h-4 w-4" />
                {formatDecimal(avgBeer, 1)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3 text-center backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                {avgPrice === null && wishlistItem?.estimated_price ? 'Tarif est.' : 'Tarif moy.'}
              </p>
              <p className="score-mono mt-0.5 text-lg font-extrabold text-white">
                {formatPriceCad(displayedPrice)}
              </p>
            </div>
          </div>
        </div>
      </header>

      {wishlistError && (
        <p
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700"
        >
          {wishlistError}
        </p>
      )}

      {/* Carte inline Liste « À faire » & votes du groupe */}
      {wishlistItem && (
        <section
          data-testid="course-wishlist-banner"
          className="fun-card space-y-3 rounded-3xl border-violet-200 bg-gradient-to-r from-violet-50/85 via-white to-amber-50/40 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  Dans la liste « À faire »
                </span>
                {wishlistProposer && (
                  <span className="text-xs font-bold text-[var(--color-muted)]">
                    Proposé par{' '}
                    <strong className="text-[var(--color-ink)]">
                      {wishlistProposer.display_name}
                    </strong>
                  </span>
                )}
              </div>

              {wishlistItem.note && (
                <p className="mt-2 break-words text-sm font-semibold leading-relaxed text-[var(--color-ink)]">
                  « {wishlistItem.note} »
                </p>
              )}

              <p className="mt-1.5 text-xs font-medium text-[var(--color-muted)]">
                {wishlistVoterNames.length > 0
                  ? `Chauds pour y aller : ${wishlistVoterNames.join(', ')}`
                  : 'Sois le premier à te montrer chaud pour ce parcours !'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentPlayerId && (
                <button
                  id="detail-wishlist-vote-btn"
                  type="button"
                  aria-pressed={userVotedWishlist}
                  onClick={() => void onToggleWishlistVote(course.id)}
                  className={`score-mono inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition active:scale-95 ${
                    userVotedWishlist
                      ? 'bg-violet-600 text-white shadow-sm hover:bg-violet-700'
                      : 'border border-violet-300 bg-white text-violet-800 hover:bg-violet-50'
                  }`}
                >
                  <Flame className="h-4 w-4" />
                  {userVotedWishlist ? 'Chaud !' : 'Je suis chaud'} ({wishlistVotes.length})
                </button>
              )}

              {canManageWishlist && (
                <button
                  id="detail-remove-wishlist-btn"
                  type="button"
                  disabled={wishlistBusy}
                  onClick={() => void handleRemoveWishlist()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/80 px-3.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                  Retirer
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Fiche club 2 colonnes Desktop / empilé Mobile : GPS & Caractéristiques + Notes & Avis */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Colonne gauche : GPS, Caractéristiques & Trous */}
        <div className="space-y-5 lg:col-span-7">
          <div className="fun-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                  Localisation GPS &amp; Caractéristiques WHS
                </p>
                <p className="score-mono mt-1 text-xs font-bold text-[var(--color-ink)]">
                  Rating : {course.course_rating ?? '—'} • Slope : {course.slope_rating ?? '—'}
                </p>
                {hasCoords && (
                  <p className="score-mono mt-0.5 text-[11px] text-[var(--color-muted)]">
                    GPS : {course.latitude?.toFixed(4)}, {course.longitude?.toFixed(4)}
                  </p>
                )}
              </div>
            </div>

            {hasCoords && (
              <Suspense
                fallback={
                  <div className="flex h-44 items-center justify-center rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] text-xs font-semibold text-[var(--color-muted)]">
                    Chargement de la carte…
                  </div>
                }
              >
                <LazyCourseMiniMap
                  latitude={course.latitude as number}
                  longitude={course.longitude as number}
                  verdict={verdict}
                />
              </Suspense>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hero-fairway inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
              >
                <Navigation className="h-4 w-4" />
                Itinéraire
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              {safeWebsiteUrl && (
                <a
                  href={safeWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-4 text-xs font-extrabold text-[var(--color-ink)] transition hover:bg-white"
                >
                  <Globe className="h-4 w-4 text-emerald-600" />
                  Réserver un départ
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {!hasCoords && isScanWorkerConfigured && (
                <button
                  type="button"
                  disabled={geocoding}
                  onClick={() => void handleGeocodeCourse()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
                >
                  {geocoding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LocateFixed className="h-4 w-4" />
                  )}
                  {geocoding ? 'Localisation…' : 'Localiser GPS'}
                </button>
              )}
            </div>

            {geoError && (
              <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {geoError}
              </p>
            )}

            {holes.length > 0 && (
              <div className="scorecard-scroll overflow-x-auto border-t border-[var(--color-hairline)] pt-3">
                <table className="w-max min-w-full text-center text-xs">
                  <thead>
                    <tr className="text-[var(--color-muted)]">
                      <th className="pr-2 text-left font-extrabold">Trou</th>
                      {holes.map((h) => (
                        <th key={h.id} className="score-mono px-1.5 font-extrabold">
                          {h.hole_number}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="pr-2 text-left font-bold text-[var(--color-ink)]">Par</td>
                      {holes.map((h) => (
                        <td key={h.id} className="score-mono px-1.5 py-1 font-bold">
                          {h.par}
                        </td>
                      ))}
                    </tr>
                    {holes.some((h) => h.distance_yards) && (
                      <tr className="text-[var(--color-muted)]">
                        <td className="pr-2 text-left">Vgs</td>
                        {holes.map((h) => (
                          <td key={h.id} className="score-mono px-1.5 py-0.5 text-[11px]">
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
        </div>

        {/* Colonne droite : Critères & Avis individuels */}
        <div className="space-y-5 lg:col-span-5">
          {reviews.length > 0 && (
            <div className="fun-card space-y-2.5 rounded-3xl p-4 sm:p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Détail des notes du groupe ({reviews.length} avis)
              </p>
              <div className="space-y-2 pt-1">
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

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Avis des membres ({reviews.length})
              </p>
              <button
                type="button"
                onClick={() => setReviewFormOpen(true)}
                className="text-xs font-extrabold text-emerald-700 underline-offset-2 hover:underline"
              >
                {myReview ? 'Modifier le mien' : '+ Ajouter'}
              </button>
            </div>

            {reviews.length === 0 ? (
              <div className="fun-card rounded-3xl border-dashed p-6 text-center text-xs text-[var(--color-muted)]">
                Aucun avis pour ce parcours. Sois le premier à noter la bière du 19e !
              </div>
            ) : (
              reviews.map((rev) => {
                const author = playersById[rev.player_id];
                const overall = computeReviewOverall(rev);
                const badge = PLAY_AGAIN_LABELS[rev.play_again];
                return (
                  <div key={rev.id} className="fun-card rounded-3xl p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-extrabold text-[var(--color-ink)]">
                        {author?.display_name ?? 'Membre'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        <span className="score-mono text-xs font-extrabold text-emerald-700">
                          {formatDecimal(overall, 1)}/5
                        </span>
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)]">
                        « {rev.comment} »
                      </p>
                    )}
                    <div className="mt-2.5 flex items-center gap-3 text-[11px] text-[var(--color-muted)]">
                      <span className="score-mono inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                        <Beer className="h-3 w-3 text-amber-500" /> {formatDecimal(rev.beer_rating, 1)}
                      </span>
                      {rev.price_per_person !== null && (
                        <span className="score-mono font-semibold">
                          {formatPriceCad(rev.price_per_person)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Ma progression sur ce parcours — juste avant l'historique du groupe */}
      <section
        id="course-player-progress-section"
        className="fun-card space-y-4 rounded-3xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              <GolfFlag className="h-4 w-4" />
              {isViewingSelf
                ? `Mes parties sur ce parcours (${playerProgress.roundsCount})`
                : `Parties de ${inspectedPlayer?.display_name ?? 'ce joueur'} (${playerProgress.roundsCount})`}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[var(--color-muted)]">
              Compare chaque trou dans le temps pour suivre tes progrès (ou tes rechutes !)
            </p>
          </div>

          {/* Sélecteur optionnel de joueur pour comparer avec les potes du groupe */}
          {courseParticipantPlayers.length > 1 && (
            <div
              role="group"
              aria-label="Choisir le joueur à comparer"
              className="flex flex-wrap items-center gap-1.5"
            >
              {courseParticipantPlayers.map(({ player, roundsCount }) => {
                const active = player.id === effectiveProgressPlayerId;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => setSelectedProgressPlayerId(player.id)}
                    className={`min-h-[36px] rounded-full px-3 text-xs font-extrabold transition ${
                      active
                        ? 'hero-fairway text-white shadow-xs'
                        : 'border border-[var(--color-hairline)] bg-[var(--color-linen)] text-[var(--color-ink)] hover:border-emerald-300'
                    }`}
                  >
                    {player.display_name}
                    <span className={`score-mono ml-1 text-[10px] ${active ? 'text-amber-200' : 'text-[var(--color-muted)]'}`}>
                      ({roundsCount})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {playerProgress.roundsCount === 0 ? (
          <p className="rounded-2xl bg-[var(--color-linen)] p-4 text-center text-xs font-medium text-[var(--color-muted)]">
            {isViewingSelf
              ? 'Tu n’as pas encore enregistré de partie sur ce parcours. Reviens après ton premier 18 (ou 9) trous pour découvrir ton trou fétiche et ta bête noire !'
              : 'Aucune partie enregistrée sur ce parcours pour ce joueur.'}
          </p>
        ) : (
          <>
            {/* 1res lignes fun façon cartes médaillons : Trou fétiche, Bête noire, Dynamique, Record */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Carte 1 : Trou fétiche */}
              {playerProgress.favoriteHole && (
                <div className="relative overflow-hidden rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 p-3.5 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm ring-4 ring-emerald-100">
                      <BirdieIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                        Trou fétiche
                      </p>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="font-display score-mono text-xl font-extrabold text-[var(--color-ink)]">
                          Trou #{playerProgress.favoriteHole.holeNumber}
                        </span>
                        <span className="score-mono text-[11px] font-bold text-[var(--color-muted)]">
                          Par {playerProgress.favoriteHole.par}
                        </span>
                      </div>
                      <p className="score-mono mt-1 text-xs font-extrabold text-emerald-700">
                        Moy. {formatDecimal(playerProgress.favoriteHole.avgStrokes, 1)}{' '}
                        <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px]">
                          {playerProgress.favoriteHole.avgDiffToPar !== null
                            ? `${playerProgress.favoriteHole.avgDiffToPar > 0 ? '+' : ''}${formatDecimal(
                                playerProgress.favoriteHole.avgDiffToPar,
                                1
                              )}`
                            : '—'}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[var(--color-muted)]">
                        {(playerProgress.favoriteHole.avgDiffToPar ?? 0) <= 0.2
                          ? 'Ton jardin secret'
                          : 'Toujours au rendez-vous'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Carte 2 : Bête noire */}
              {playerProgress.nemesisHole && (
                <div className="relative overflow-hidden rounded-2xl border border-rose-200/90 bg-gradient-to-br from-rose-50 via-white to-orange-50/50 p-3.5 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-sm ring-4 ring-rose-100">
                      <NemesisIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                        Bête noire
                      </p>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="font-display score-mono text-xl font-extrabold text-[var(--color-ink)]">
                          Trou #{playerProgress.nemesisHole.holeNumber}
                        </span>
                        <span className="score-mono text-[11px] font-bold text-[var(--color-muted)]">
                          Par {playerProgress.nemesisHole.par}
                        </span>
                      </div>
                      <p className="score-mono mt-1 text-xs font-extrabold text-rose-600">
                        Moy. {formatDecimal(playerProgress.nemesisHole.avgStrokes, 1)}{' '}
                        <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px]">
                          {playerProgress.nemesisHole.avgDiffToPar !== null
                            ? `${playerProgress.nemesisHole.avgDiffToPar > 0 ? '+' : ''}${formatDecimal(
                                playerProgress.nemesisHole.avgDiffToPar,
                                1
                              )}`
                            : '—'}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[var(--color-muted)]">
                        {(playerProgress.nemesisHole.avgDiffToPar ?? 0) >= 1.5
                          ? 'Le trou qui pique !'
                          : 'À dompter au prochain départ'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Carte 3 : Dynamique / Progrès */}
              <div
                className={`relative overflow-hidden rounded-2xl border p-3.5 shadow-2xs ${
                  trendTone === 'good'
                    ? 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-lime-50/50'
                    : trendTone === 'bad'
                      ? 'border-rose-200/90 bg-gradient-to-br from-rose-50/80 via-white to-amber-50/40'
                      : 'border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white to-slate-50/60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ring-4 ${
                      trendTone === 'good'
                        ? 'bg-gradient-to-br from-emerald-500 to-green-600 ring-emerald-100'
                        : trendTone === 'bad'
                          ? 'bg-gradient-to-br from-rose-500 to-pink-600 ring-rose-100'
                          : 'bg-gradient-to-br from-sky-500 to-blue-600 ring-sky-100'
                    }`}
                  >
                    {trendTone === 'good' ? (
                      <TrendingDown className="h-5 w-5" />
                    ) : trendTone === 'bad' ? (
                      <TrendingUp className="h-5 w-5" />
                    ) : (
                      <Minus className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        trendTone === 'good'
                          ? 'text-emerald-700'
                          : trendTone === 'bad'
                            ? 'text-rose-700'
                            : 'text-sky-700'
                      }`}
                    >
                      Dynamique
                    </p>
                    <p className="font-display score-mono mt-0.5 text-xl font-extrabold text-[var(--color-ink)]">
                      {trendDelta !== null
                        ? `${trendDelta > 0 ? '+' : ''}${formatDecimal(trendDelta, 1)}`
                        : '1re partie'}
                    </p>
                    <p className="score-mono mt-0.5 text-[11px] font-bold text-[var(--color-muted)]">
                      {trendDelta !== null
                        ? 'éq. 18 vs 1re carte'
                        : `Moy. éq.18 : ${formatDecimal(playerProgress.avgEquiv18, 1)}`}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[var(--color-muted)]">
                      {trendDelta === null
                        ? 'Rejoue pour mesurer tes progrès'
                        : trendTone === 'good'
                          ? 'En plein progrès !'
                          : trendTone === 'bad'
                            ? 'La pente glisse un peu…'
                            : 'Régulier comme un métronome'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Carte 4 : Record & Carte idéale */}
              <div className="relative overflow-hidden rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50 via-white to-yellow-50/50 p-3.5 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm ring-4 ring-amber-100">
                    <CrownIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                      Record &amp; Idéale
                    </p>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="font-display score-mono text-xl font-extrabold text-[var(--color-ink)]">
                        {formatDecimal(playerProgress.bestEquiv18, 1)}
                      </span>
                      <span className="text-[11px] font-bold text-[var(--color-muted)]">
                        éq.18
                      </span>
                    </div>
                    <p className="score-mono mt-1 text-xs font-extrabold text-amber-800">
                      {playerProgress.roundsCount >= 2 && playerProgress.eclecticTotal !== null
                        ? `Carte idéale : ${playerProgress.eclecticTotal}`
                        : `Moyenne : ${formatDecimal(playerProgress.avgEquiv18, 1)}`}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[var(--color-muted)]">
                      {playerProgress.roundsCount >= 2
                        ? 'Somme de tes meilleurs trous'
                        : 'Ton premier repère sur ce parcours'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Tableau comparatif trou par trou */}
            <div className="scorecard-scroll overflow-x-auto pb-1">
              <table className="w-max min-w-full border-collapse text-center text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="sticky left-0 z-10 bg-white py-2 pr-3 text-left">
                      Date
                    </th>
                    {playerProgress.holeNumbers.map((h) => (
                      <th key={h} className="score-mono min-w-[34px] px-1 py-2">
                        {h}
                      </th>
                    ))}
                    <th className="score-mono min-w-[54px] border-l border-[var(--color-hairline)] px-2 py-2 text-[var(--color-ink)]">
                      TOT
                    </th>
                    <th className="score-mono min-w-[52px] px-2 py-2">Éq.18</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[var(--color-hairline)]/60">
                  {/* Ligne de référence Par */}
                  <tr className="bg-[var(--color-linen)]/75 text-[11px] font-bold text-[var(--color-muted)]">
                    <td className="sticky left-0 z-10 bg-[var(--color-linen)] py-1.5 pr-3 text-left text-[10px] font-extrabold uppercase">
                      Par
                    </td>
                    {playerProgress.holeNumbers.map((h) => (
                      <td key={h} className="score-mono px-1 py-1.5">
                        {playerProgress.parByHole[h] ?? 4}
                      </td>
                    ))}
                    <td className="score-mono border-l border-[var(--color-hairline)] px-2 py-1.5 font-extrabold text-[var(--color-ink)]">
                      {playerProgress.parTotalCourse}
                    </td>
                    <td className="score-mono px-2 py-1.5">—</td>
                  </tr>

                  {/* Toutes les parties du joueur sélectionné (du plus ancien au plus récent) */}
                  {playerProgress.rows.map((row, idx) => {
                    const isLatest =
                      playerProgress.roundsCount >= 2 && idx === playerProgress.roundsCount - 1;
                    return (
                      <tr
                        key={row.roundId}
                        className={isLatest ? 'bg-emerald-50/50' : 'bg-white'}
                      >
                        <td
                          className={`sticky left-0 z-10 py-1.5 pr-2.5 text-left ${
                            isLatest ? 'bg-emerald-50/95' : 'bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectRound?.(row.roundId)}
                            className="group inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg px-1 text-left text-xs font-extrabold text-[var(--color-ink)] transition hover:text-emerald-700"
                            title={`Ouvrir le détail de la partie du ${formatDateFr(row.playedOn)}`}
                          >
                            <span className="score-mono">{formatCompactDateFr(row.playedOn)}</span>
                            {isLatest && (
                              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-emerald-800">
                                Dern.
                              </span>
                            )}
                          </button>
                        </td>

                        {playerProgress.holeNumbers.map((h) => (
                          <td key={h} className="px-0.5 py-1.5">
                            <ScoreCell
                              strokes={row.scoresByHole[h]}
                              par={playerProgress.parByHole[h] ?? 4}
                              size="sm"
                            />
                          </td>
                        ))}

                        <td className="score-mono border-l border-[var(--color-hairline)] px-2 py-1.5">
                          <div className="font-extrabold text-[var(--color-ink)]">
                            {row.totalStrokes}
                          </div>
                          <div className="text-[10px] font-bold text-[var(--color-muted)]">
                            {formatRelativePar(row.totalStrokes, row.parTotal)}
                          </div>
                        </td>
                        <td className="score-mono px-2 py-1.5 font-extrabold text-emerald-800">
                          {formatDecimal(row.equiv18, 1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {playerProgress.roundsCount >= 2 && (
                  <tfoot className="border-t-2 border-[var(--color-hairline)]">
                    {/* Ligne Moyenne par trou */}
                    <tr className="bg-[var(--color-linen)]/60 text-[11px] font-extrabold">
                      <td className="sticky left-0 z-10 bg-[var(--color-linen)] py-2 pr-3 text-left text-[10px] uppercase text-[var(--color-muted)]">
                        Moy.
                      </td>
                      {playerProgress.holeStats.map((hs) => {
                        const cls =
                          hs.avgDiffToPar === null
                            ? 'text-[var(--color-muted)]/50'
                            : hs.avgDiffToPar <= 0.1
                              ? 'text-emerald-700'
                              : hs.avgDiffToPar >= 1.5
                                ? 'text-rose-600'
                                : 'text-[var(--color-ink)]';
                        return (
                          <td key={hs.holeNumber} className={`score-mono px-1 py-2 ${cls}`}>
                            {hs.avgStrokes !== null ? formatDecimal(hs.avgStrokes, 1) : '—'}
                          </td>
                        );
                      })}
                      <td className="score-mono border-l border-[var(--color-hairline)] px-2 py-2 text-[var(--color-muted)]">
                        —
                      </td>
                      <td className="score-mono px-2 py-2 text-[var(--color-ink)]">
                        {formatDecimal(playerProgress.avgEquiv18, 1)}
                      </td>
                    </tr>

                    {/* Ligne Record par trou (Carte idéale) */}
                    <tr className="bg-amber-50/55 text-[11px] font-extrabold">
                      <td className="sticky left-0 z-10 bg-amber-50 py-2 pr-3 text-left text-[10px] uppercase text-amber-800">
                        Record
                      </td>
                      {playerProgress.holeStats.map((hs) => (
                        <td key={hs.holeNumber} className="px-0.5 py-1.5">
                          <ScoreCell strokes={hs.bestStrokes} par={hs.par} size="sm" />
                        </td>
                      ))}
                      <td className="score-mono border-l border-[var(--color-hairline)] px-2 py-2 font-extrabold text-amber-900">
                        {playerProgress.eclecticTotal ?? '—'}
                      </td>
                      <td className="score-mono px-2 py-2 text-amber-800">
                        {formatDecimal(playerProgress.bestEquiv18, 1)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </section>

      {/* Historique des parties du groupe — juste après les parties du joueur actif, réduit au vainqueur & cliquable */}
      <section
        id="course-group-history-section"
        className="fun-card space-y-3 rounded-3xl p-4 sm:p-5"
      >
        <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
          <Flag className="h-4 w-4 text-emerald-600" />
          Historique du groupe ({courseRounds.length})
        </p>

        {courseRounds.length === 0 ? (
          <p className="rounded-2xl bg-[var(--color-linen)] p-4 text-center text-xs text-[var(--color-muted)]">
            Aucune partie enregistrée sur ce parcours pour le moment.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {courseRounds.map((round) => {
              const winner = round.stroke_winner_id ? playersById[round.stroke_winner_id] : null;

              return (
                <button
                  key={round.id}
                  type="button"
                  onClick={() => onSelectRound?.(round.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/55 px-3.5 py-2 text-left text-xs transition hover:border-emerald-300 hover:bg-emerald-50/50"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[var(--color-ink)]">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate">{formatDateFr(round.played_on)}</span>
                    <span className="score-mono shrink-0 text-[11px] font-semibold text-[var(--color-muted)]">
                      • {round.holes_played}T
                    </span>
                  </span>

                  <span className="inline-flex shrink-0 items-center gap-1.5">
                    {winner ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                        <Trophy className="h-3 w-3 text-amber-500" />
                        {winner.display_name}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                        Égalité
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </article>
  );
}
