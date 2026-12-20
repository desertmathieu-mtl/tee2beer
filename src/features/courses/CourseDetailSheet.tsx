import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Globe,
  Loader2,
  LocateFixed,
  MessageSquarePlus,
} from 'lucide-react';
import { APP_ICONS } from '../../lib/iconRegistry';

const {
  beer: Beer,
  navRounds: Flag,
  navCourses: MapPin,
  navigation: Navigation,
  star: Star,
  navStats: Trophy,
} = APP_ICONS;
import type {
  Course,
  CourseReview,
  Hole,
  Player,
  Round,
  RoundPlayer,
} from '../../lib/database.types';
import type {
  UpdateCourseGeoPayload,
  UpsertReviewPayload,
} from '../../hooks/useTee2BeerData';
import {
  REVIEW_CRITERIA,
  computeReviewOverall,
  formatDateFr,
  formatDecimal,
  formatPriceCad,
} from '../../lib/format';
import {
  VERDICT_META,
  buildDirectionsUrl,
  formatDistanceKm,
  type GroupVerdict,
} from '../../lib/geo';
import { geocodeCourseWithWorker, isScanWorkerConfigured } from '../../lib/scanApi';
import { RatingBar } from '../../components/StarRating';
import { CourseMiniMap } from './CoursesMapView';
import { CourseReviewModal } from './CourseReviewModal';

interface CourseDetailSheetProps {
  course: Course;
  holes: Hole[];
  reviews: CourseReview[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  avgOverall: number | null;
  avgBeer: number | null;
  avgPrice: number | null;
  verdict: GroupVerdict;
  distanceKm: number | null;
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  accessToken?: string;
  onClose: () => void;
  onUpsertReview: (payload: UpsertReviewPayload) => Promise<void>;
  onUpdateCourseGeo: (courseId: string, payload: UpdateCourseGeoPayload) => Promise<void>;
}

const PLAY_AGAIN_LABELS: Record<CourseReview['play_again'], { text: string; cls: string }> = {
  yes: { text: 'À refaire', cls: 'bg-emerald-100 text-emerald-800' },
  maybe: { text: 'Peut-être', cls: 'bg-amber-100 text-amber-800' },
  no: { text: 'À éviter', cls: 'bg-rose-100 text-rose-700' },
};

/**
 * Fiche complète d'un parcours — vue dédiée inline (Mobile & Desktop 2 colonnes), zéro modale.
 */
export function CourseDetailSheet({
  course,
  holes,
  reviews,
  rounds,
  roundPlayers,
  avgOverall,
  avgBeer,
  avgPrice,
  verdict,
  distanceKm,
  playersById,
  currentPlayerId,
  accessToken,
  onClose,
  onUpsertReview,
  onUpdateCourseGeo,
}: CourseDetailSheetProps) {
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const myReview = reviews.find((r) => r.player_id === currentPlayerId) ?? null;

  const criteriaAverages = REVIEW_CRITERIA.map((criterion) => {
    const vals = reviews
      .map((r) => r[criterion.key])
      .filter((v): v is number => typeof v === 'number');
    const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return { ...criterion, avg };
  });

  const courseRounds = useMemo(
    () =>
      rounds
        .filter((r) => r.course_id === course.id)
        .sort((a, b) => b.played_on.localeCompare(a.played_on)),
    [rounds, course.id]
  );

  const hasCoords = typeof course.latitude === 'number' && typeof course.longitude === 'number';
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

        <button
          type="button"
          onClick={() => setReviewFormOpen(true)}
          className="hero-beer inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-105"
        >
          <MessageSquarePlus className="h-4 w-4" />
          {myReview ? 'Modifier mon avis' : 'Noter ce parcours'}
        </button>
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
                Tarif moy.
              </p>
              <p className="score-mono mt-0.5 text-lg font-extrabold text-white">
                {formatPriceCad(avgPrice)}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Contenu 2 colonnes Desktop / empilé Mobile */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Colonne principale : GPS, Caractéristiques, Trous, Historique des parties */}
        <div className="space-y-5 lg:col-span-7">
          <div className="fun-card space-y-3.5 rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                  Localisation GPS & Caractéristiques WHS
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
              <CourseMiniMap
                latitude={course.latitude as number}
                longitude={course.longitude as number}
                verdict={verdict}
              />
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

              {course.website_url && (
                <a
                  href={course.website_url}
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
                  {geocoding ? 'Géocodage…' : 'Localiser GPS'}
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

          {/* Historique des parties du groupe */}
          <div className="fun-card space-y-3 rounded-3xl p-4 sm:p-5">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              <Flag className="h-4 w-4 text-emerald-600" />
              Historique du groupe ({courseRounds.length})
            </p>

            {courseRounds.length === 0 ? (
              <p className="rounded-2xl bg-[var(--color-linen)] p-4 text-center text-xs text-[var(--color-muted)]">
                Aucune partie enregistrée sur ce parcours pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-hairline)]/70">
                {courseRounds.map((round) => {
                  const rPlayers = roundPlayers
                    .filter((rp) => rp.round_id === round.id)
                    .sort((a, b) => a.total_strokes - b.total_strokes);
                  const winner = round.stroke_winner_id
                    ? playersById[round.stroke_winner_id]
                    : null;
                  const bestRp = rPlayers[0];

                  return (
                    <div key={round.id} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[var(--color-ink)]">
                          <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                          {formatDateFr(round.played_on)}
                          <span className="score-mono text-[11px] font-semibold text-[var(--color-muted)]">
                            • {round.holes_played}T
                          </span>
                        </span>
                        {winner && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            <Trophy className="h-3 w-3 text-amber-500" />
                            {winner.display_name}
                            {bestRp ? ` (${bestRp.total_strokes})` : ''}
                          </span>
                        )}
                      </div>

                      {rPlayers.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {rPlayers.map((rp) => {
                            const p = playersById[rp.player_id];
                            return (
                              <span
                                key={rp.player_id}
                                className="score-mono rounded-xl bg-[var(--color-linen)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink)]"
                              >
                                {p?.display_name ?? 'Joueur'} : <strong>{rp.total_strokes}</strong>{' '}
                                <span className="text-[var(--color-muted)]">
                                  (éq.{formatDecimal(rp.equiv_18, 1)})
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Colonne secondaire : Critères & Avis individuels */}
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
    </article>
  );
}
