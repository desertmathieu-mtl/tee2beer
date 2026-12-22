import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Course,
  Player,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import {
  BADGE_META,
  formatDateFr,
  formatDecimal,
  formatRelativePar,
} from '../../lib/format';
import { resolvePlayerAvatar } from '../../lib/avatar';
import { APP_ICONS } from '../../lib/iconRegistry';
import {
  computeMatchPlayHoleWinners,
  computeMatchPlaySoloWins,
  computeMatchWinnerMargin,
  computeRoundHoleHighlights,
  computeStrokeWinnerDiffVsSecond,
  formatSignedDiff,
  groupRoundBadgesByPlayer,
} from '../../lib/roundHighlights';
import { BadgeMedallion } from '../../components/BadgeMedallion';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { RoundCommentsWall } from '../../components/RoundCommentsWall';
import { RoundPhotosCard } from '../../components/RoundPhotosCard';
import { RoundSharePanel } from '../../components/RoundSharePanel';
import { ScoreCell } from '../../components/ScoreCell';
import { useRoundSocial } from '../../hooks/useRoundSocial';

const AwardIcon = APP_ICONS.awards;
const StrokePlayIcon = APP_ICONS.strokePlay;
const MatchPlayIcon = APP_ICONS.matchPlay;
const EagleIcon = APP_ICONS.eagle;
const BirdieIcon = APP_ICONS.birdie;

interface RoundDetailSheetProps {
  round: Round;
  course?: Course;
  participants: RoundPlayer[];
  scores: RoundScore[];
  badges: RoundBadge[];
  playersById: Record<string, Player>;
  currentPlayerId: string | null;
  isCurrentUserOwner: boolean;
  isDemo: boolean;
  onClose?: () => void;
  onSelectPrevious?: () => void;
  onSelectNext?: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onSelectPlayer?: (playerId: string) => void;
}

function formatBadgeMeta(badge: RoundBadge): string | null {
  const m = badge.meta_json;
  if (!m) return null;
  if (typeof m.deficit_overcome === 'number') return `+${m.deficit_overcome} coups remontés`;
  if (typeof m.lost_lead === 'number') return `${m.lost_lead} coups perdus`;
  if (typeof m.pars_or_better === 'number') return `${m.pars_or_better} pars & mieux`;
  if (typeof m.big_scores === 'number') return `${m.big_scores} doubles+`;
  if (typeof m.std_dev === 'number') return `Écart ±${m.std_dev}`;
  return null;
}

function formatHoleTags(holes: number[]): string {
  return holes.map((h) => `T${h}`).join(', ');
}

/**
 * Vue complète de carte de score — rendue en pleine largeur (Mobile & Desktop, zéro modale).
 * Met en avant le podium Vainqueurs (Stroke Play / Match Play), les Eagles & Birdies de la partie,
 * et les badges regroupés par joueur (Option A, compact sans 3e ligne).
 */
export function RoundDetailSheet({
  round,
  course,
  participants,
  scores,
  badges,
  playersById,
  currentPlayerId,
  isCurrentUserOwner,
  isDemo,
  onClose,
  onSelectPrevious,
  onSelectNext,
  onEdit,
  onDelete,
  onSelectPlayer,
}: RoundDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [inspectedBadgeId, setInspectedBadgeId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const social = useRoundSocial({
    roundId: round.id,
    groupId: round.group_id,
    currentPlayerId,
    isDemo,
  });

  const holeNumbers = useMemo(() => {
    const maxHole = Math.max(round.holes_played, ...scores.map((s) => s.hole_number), 1);
    return Array.from({ length: maxHole }, (_, i) => i + 1);
  }, [round.holes_played, scores]);

  const parByHole = useMemo(() => {
    const map: Record<number, number> = {};
    for (const s of scores) {
      if (!map[s.hole_number]) map[s.hole_number] = s.par;
    }
    return map;
  }, [scores]);

  const scoreLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of scores) {
      map.set(`${s.player_id}:${s.hole_number}`, s.strokes);
    }
    return map;
  }, [scores]);

  const frontHoles = holeNumbers.filter((h) => h <= 9);
  const backHoles = holeNumbers.filter((h) => h > 9);
  const parFront = frontHoles.reduce((acc, h) => acc + (parByHole[h] ?? 4), 0);
  const parBack = backHoles.reduce((acc, h) => acc + (parByHole[h] ?? 4), 0);
  const parTotal = parFront + parBack;

  const strokeWinnerPlayer = round.stroke_winner_id ? playersById[round.stroke_winner_id] : null;
  const strokeWinnerRow = round.stroke_winner_id
    ? participants.find((p) => p.player_id === round.stroke_winner_id) ?? null
    : null;
  const matchWinnerPlayer = round.hole_play_winner_id
    ? playersById[round.hole_play_winner_id]
    : null;

  const strokeDiffVsSecond = useMemo(
    () => computeStrokeWinnerDiffVsSecond(participants, round.stroke_winner_id),
    [participants, round.stroke_winner_id]
  );

  const matchWinnerMargin = useMemo(
    () => computeMatchWinnerMargin(participants, scores, round.hole_play_winner_id),
    [participants, scores, round.hole_play_winner_id]
  );

  const matchPlayHoleWinners = useMemo(() => computeMatchPlayHoleWinners(scores), [scores]);

  const matchPlayWinsByPlayer = useMemo(() => computeMatchPlaySoloWins(scores), [scores]);

  const showMatchPlayColumns = participants.length >= 2;

  const holeHighlights = useMemo(
    () => computeRoundHoleHighlights(scores, participants),
    [scores, participants]
  );

  const badgesByPlayer = useMemo(
    () => groupRoundBadgesByPlayer(badges, participants),
    [badges, participants]
  );

  const participantRankById = useMemo(() => {
    const map = new Map<string, number>();
    participants.forEach((p, idx) => map.set(p.player_id, idx));
    return map;
  }, [participants]);

  const inspectedBadge = useMemo(
    () => (inspectedBadgeId ? badges.find((b) => b.id === inspectedBadgeId) ?? null : null),
    [inspectedBadgeId, badges]
  );

  const shareInput = useMemo(
    () => ({
      round,
      course,
      parTotal,
      participants,
      scores,
      badges,
      playersById,
    }),
    [round, course, parTotal, participants, scores, badges, playersById]
  );

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  }

  const hasAnyHighlights = holeHighlights.totalEagles > 0 || holeHighlights.totalBirdies > 0;
  const hasBothHighlights = holeHighlights.totalEagles > 0 && holeHighlights.totalBirdies > 0;
  const hasBothWinners = Boolean(strokeWinnerPlayer && matchWinnerPlayer);

  return (
    <article className="space-y-4">
      {/* Barre de navigation Retour + Précédente / Suivante (Mobile & Desktop) */}
      {(onClose || onSelectPrevious || onSelectNext) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
            >
              <ArrowLeft className="h-4 w-4 text-emerald-600" />
              Parties
            </button>
          ) : (
            <span />
          )}

          {(onSelectPrevious || onSelectNext) && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!onSelectPrevious}
                onClick={onSelectPrevious}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--color-hairline)] bg-white px-3 text-xs font-bold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                title="Partie précédente (plus ancienne)"
              >
                <ChevronLeft className="h-4 w-4 text-emerald-600" />
                <span className="hidden sm:inline">Précédente</span>
              </button>
              <button
                type="button"
                disabled={!onSelectNext}
                onClick={onSelectNext}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--color-hairline)] bg-white px-3 text-xs font-bold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                title="Partie suivante (plus récente)"
              >
                <span className="hidden sm:inline">Suivante</span>
                <ChevronRight className="h-4 w-4 text-emerald-600" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* En-tête festif de la carte */}
      <div className="fun-card overflow-hidden rounded-3xl">
        <div className="hero-fairway flex flex-wrap items-start justify-between gap-3 px-4 py-4 text-white sm:px-5">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold leading-tight sm:text-2xl">
              {course?.name ?? 'Carte de score'}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-emerald-50">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-amber-300" />
                {formatDateFr(round.played_on)}
              </span>
              <span>•</span>
              <span className="score-mono">{round.holes_played}T</span>
              <span>•</span>
              <span className="score-mono">Par {parTotal}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="share-round-btn"
              type="button"
              aria-expanded={shareOpen}
              onClick={() => setShareOpen((prev) => !prev)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                shareOpen
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
              title="Générer la carte image à partager sur WhatsApp"
            >
              <Share2 className="h-3.5 w-3.5" />
              Partager
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="hero-beer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-105"
            >
              <Pencil className="h-3.5 w-3.5" />
              Modifier
            </button>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Aperçu inline de la carte image WhatsApp (zéro modale) */}
          {shareOpen && (
            <RoundSharePanel shareInput={shareInput} onClose={() => setShareOpen(false)} />
          )}

          {/* Podium Vainqueurs (Stroke Play & Match Play) — style médaillons Profil */}
          {(strokeWinnerPlayer || matchWinnerPlayer) && (
            <div
              className={`grid grid-cols-1 gap-2.5 ${hasBothWinners ? 'sm:grid-cols-2' : ''}`}
            >
              {strokeWinnerPlayer && (
                <button
                  type="button"
                  onClick={() => onSelectPlayer?.(strokeWinnerPlayer.id)}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-b from-amber-50/90 to-white p-3.5 text-left shadow-xs transition hover:border-amber-400 sm:flex-col sm:justify-center sm:p-4 sm:text-center"
                >
                  <div className="flex min-w-0 items-center gap-3 sm:flex-col sm:gap-2">
                    <div className="relative inline-flex shrink-0">
                      <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30 ring-4 ring-amber-200/80 transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14">
                        <StrokePlayIcon className="h-6 w-6 sm:h-7 sm:w-7" />
                      </span>
                      {strokeWinnerRow && (
                        <span className="score-mono absolute -right-1.5 -top-1 inline-flex min-w-[26px] items-center justify-center rounded-full bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs ring-2 ring-white">
                          {formatRelativePar(
                            strokeWinnerRow.total_strokes,
                            strokeWinnerRow.par_total
                          )}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 sm:flex sm:flex-col sm:items-center">
                      <p className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-700">
                        Stroke Play
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-extrabold text-[var(--color-ink)] underline decoration-amber-400/70 underline-offset-2 group-hover:text-emerald-700 sm:text-lg">
                        {strokeWinnerPlayer.display_name}
                      </p>
                    </div>
                  </div>

                  {strokeWinnerRow && (
                    <div className="shrink-0 text-right sm:mt-0.5 sm:text-center">
                      <span className="score-mono text-2xl font-extrabold leading-none text-[var(--color-ink)] sm:text-3xl">
                        {strokeWinnerRow.total_strokes}
                      </span>
                      {strokeDiffVsSecond !== null && strokeDiffVsSecond !== 0 ? (
                        <span
                          title={`Écart de ${Math.abs(strokeDiffVsSecond)} ${
                            Math.abs(strokeDiffVsSecond) > 1 ? 'coups' : 'coup'
                          } devant le 2e`}
                          className="score-mono ml-1.5 text-base font-extrabold text-amber-800 sm:text-lg"
                        >
                          ({formatSignedDiff(strokeDiffVsSecond)})
                        </span>
                      ) : (
                        <span className="block text-[11px] font-bold text-amber-800 sm:ml-1.5 sm:inline">
                          coups
                        </span>
                      )}
                    </div>
                  )}
                </button>
              )}

              {matchWinnerPlayer && (
                <button
                  type="button"
                  onClick={() => onSelectPlayer?.(matchWinnerPlayer.id)}
                  title={
                    matchWinnerMargin && matchWinnerMargin.diff > 0
                      ? `${matchWinnerMargin.holesWon} trous gagnés contre ${matchWinnerMargin.runnerUpHolesWon} pour le 2e`
                      : undefined
                  }
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-sky-300/90 bg-gradient-to-b from-sky-50/90 to-white p-3.5 text-left shadow-xs transition hover:border-sky-400 sm:flex-col sm:justify-center sm:p-4 sm:text-center"
                >
                  <div className="flex min-w-0 items-center gap-3 sm:flex-col sm:gap-2">
                    <div className="relative inline-flex shrink-0">
                      <span className="flex h-13 w-13 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white shadow-md shadow-sky-500/30 ring-4 ring-sky-200/80 transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14">
                        <MatchPlayIcon className="h-6 w-6 sm:h-7 sm:w-7" />
                      </span>
                      {matchWinnerMargin && matchWinnerMargin.diff > 0 && (
                        <span className="score-mono absolute -right-1.5 -top-1 inline-flex min-w-[26px] items-center justify-center rounded-full bg-sky-700 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs ring-2 ring-white">
                          {formatSignedDiff(matchWinnerMargin.diff)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 sm:flex sm:flex-col sm:items-center">
                      <p className="font-display text-xs font-extrabold uppercase tracking-wider text-sky-700">
                        Match Play
                      </p>
                      <p className="mt-0.5 truncate font-display text-base font-extrabold text-[var(--color-ink)] underline decoration-sky-400/70 underline-offset-2 group-hover:text-sky-700 sm:text-lg">
                        {matchWinnerPlayer.display_name}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right sm:mt-0.5 sm:text-center">
                    {matchWinnerMargin && matchWinnerMargin.diff > 0 ? (
                      <>
                        <span className="score-mono text-2xl font-extrabold leading-none text-[var(--color-ink)] sm:text-3xl">
                          {formatSignedDiff(matchWinnerMargin.diff)}
                        </span>
                        <span className="block text-[11px] font-bold text-sky-800 sm:ml-1.5 sm:inline">
                          {matchWinnerMargin.diff > 1 ? 'trous' : 'trou'}
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-900">
                        Trou par trou
                      </span>
                    )}
                  </div>
                </button>
              )}
            </div>
          )}

          {/* Exploits de la partie — Eagles (-2) & Birdies (-1), affichés uniquement s'il y en a */}
          {hasAnyHighlights && (
            <div
              className={`grid grid-cols-1 gap-2.5 ${hasBothHighlights ? 'sm:grid-cols-2' : ''}`}
            >
              {holeHighlights.totalEagles > 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50/90 via-white to-amber-50/40 px-3.5 py-3 shadow-2xs">
                  <div className="relative inline-flex shrink-0">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/30 ring-3 ring-amber-200/80">
                      <EagleIcon className="h-5 w-5" />
                    </span>
                    <span className="score-mono absolute -right-1 -top-1 inline-flex min-w-[22px] items-center justify-center rounded-full bg-amber-600 px-1 py-0.5 text-[10px] font-extrabold text-white ring-2 ring-white">
                      -2
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-700">
                      {holeHighlights.totalEagles > 1
                        ? `Eagles (${holeHighlights.totalEagles})`
                        : 'Eagle'}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {holeHighlights.eagles.map((item) => {
                        const p = playersById[item.playerId];
                        const name = p?.display_name ?? 'Joueur';
                        const holeText = formatHoleTags(item.holes);
                        return onSelectPlayer && p ? (
                          <button
                            key={item.playerId}
                            type="button"
                            onClick={() => onSelectPlayer(p.id)}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-950 ring-1 ring-amber-200/90 transition hover:bg-amber-200"
                          >
                            <span>{name}</span>
                            <span className="score-mono text-[11px] text-amber-700">
                              {holeText}
                            </span>
                          </button>
                        ) : (
                          <span
                            key={item.playerId}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-950 ring-1 ring-amber-200/90"
                          >
                            <span>{name}</span>
                            <span className="score-mono text-[11px] text-amber-700">
                              {holeText}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {holeHighlights.totalBirdies > 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-emerald-300/90 bg-gradient-to-r from-emerald-50/90 via-white to-emerald-50/40 px-3.5 py-3 shadow-2xs">
                  <div className="relative inline-flex shrink-0">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-500/30 ring-3 ring-emerald-200/80">
                      <BirdieIcon className="h-5 w-5" />
                    </span>
                    <span className="score-mono absolute -right-1 -top-1 inline-flex min-w-[22px] items-center justify-center rounded-full bg-emerald-700 px-1 py-0.5 text-[10px] font-extrabold text-white ring-2 ring-white">
                      -1
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                      {holeHighlights.totalBirdies > 1
                        ? `Birdies (${holeHighlights.totalBirdies})`
                        : 'Birdie'}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {holeHighlights.birdies.map((item) => {
                        const p = playersById[item.playerId];
                        const name = p?.display_name ?? 'Joueur';
                        const holeText = formatHoleTags(item.holes);
                        return onSelectPlayer && p ? (
                          <button
                            key={item.playerId}
                            type="button"
                            onClick={() => onSelectPlayer(p.id)}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-950 ring-1 ring-emerald-200/90 transition hover:bg-emerald-200"
                          >
                            <span>{name}</span>
                            <span className="score-mono text-[11px] text-emerald-700">
                              {holeText}
                            </span>
                          </button>
                        ) : (
                          <span
                            key={item.playerId}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-950 ring-1 ring-emerald-200/90"
                          >
                            <span>{name}</span>
                            <span className="score-mono text-[11px] text-emerald-700">
                              {holeText}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Option A — Badges par joueur (lignes compactes, sans 3e ligne) */}
          {badgesByPlayer.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AwardIcon className="h-4 w-4 text-emerald-600" />
                  <p className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
                    Badges par joueur
                  </p>
                </div>
              </div>

              {/* Détail inline du badge sélectionné (zéro modale, fond neutre) */}
              {inspectedBadge && (() => {
                const meta = BADGE_META[inspectedBadge.badge_code];
                const holder = playersById[inspectedBadge.player_id];
                const detail = formatBadgeMeta(inspectedBadge);

                return (
                  <div className="space-y-2.5 rounded-2xl border border-slate-200/95 bg-white p-3 text-xs shadow-2xs">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <BadgeMedallion
                          code={inspectedBadge.badge_code}
                          polarity={inspectedBadge.polarity}
                          unlocked
                          size="sm"
                        />
                        <span className="truncate font-display text-xs font-extrabold text-[var(--color-ink)]">
                          {meta.label}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInspectedBadgeId(null)}
                        aria-label="Fermer le détail du badge"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fafaf8] text-[var(--color-muted)] ring-1 ring-slate-200 hover:text-[var(--color-ink)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {detail && (
                        <span className="score-mono inline-flex max-w-full rounded-full bg-[#fafaf8] px-2.5 py-0.5 text-[10px] font-bold text-[var(--color-ink)] ring-1 ring-slate-200">
                          {detail}
                        </span>
                      )}
                      <p className="text-[11px] leading-snug text-[var(--color-muted)]">
                        {meta.description}
                      </p>
                    </div>

                    {holder && onSelectPlayer && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(holder.id)}
                          className="min-h-[36px] rounded-xl bg-[#fafaf8] px-3 text-[11px] font-extrabold text-[var(--color-ink)] shadow-2xs ring-1 ring-slate-200 hover:border-emerald-300 hover:bg-white"
                        >
                          Fiche {holder.display_name}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Lignes par joueur : vrai avatar + nom à gauche, pilules neutres à droite */}
              <div className="divide-y divide-[var(--color-hairline)]/70 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5">
                {badgesByPlayer.map(({ playerId, badges: playerBadges }, rowIdx) => {
                  const player = playersById[playerId];
                  const displayName = player?.display_name ?? 'Joueur';
                  const rank = participantRankById.get(playerId) ?? rowIdx;
                  const playerAvatar = resolvePlayerAvatar(player, rank);

                  return (
                    <div
                      key={playerId}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="flex shrink-0 items-center gap-2.5 sm:w-36">
                        <PlayerAvatar name={displayName} config={playerAvatar} size="sm" />
                        <div className="min-w-0">
                          {onSelectPlayer && player ? (
                            <button
                              type="button"
                              onClick={() => onSelectPlayer(player.id)}
                              className="block max-w-full truncate text-left font-display text-xs font-extrabold text-[var(--color-ink)] underline decoration-emerald-400/60 underline-offset-2 hover:text-emerald-700"
                            >
                              {displayName}
                            </button>
                          ) : (
                            <p className="truncate font-display text-xs font-extrabold text-[var(--color-ink)]">
                              {displayName}
                            </p>
                          )}
                          <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                            {playerBadges.length} {playerBadges.length > 1 ? 'badges' : 'badge'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {playerBadges.map((rb) => {
                          const meta = BADGE_META[rb.badge_code];
                          const isSelected = inspectedBadgeId === rb.id;

                          return (
                            <button
                              key={rb.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                setInspectedBadgeId((prev) => (prev === rb.id ? null : rb.id))
                              }
                              title={`${meta.label} — ${displayName}`}
                              className={`group inline-flex min-h-[34px] items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-bold transition active:scale-[0.98] ${
                                isSelected
                                  ? 'border-[#d0b56e] bg-white text-[var(--color-ink)] ring-2 ring-[#d0b56e]/45'
                                  : 'border-slate-200/95 bg-[#fafaf8] text-[var(--color-ink)] shadow-2xs hover:border-slate-300 hover:bg-white'
                              }`}
                            >
                              <BadgeMedallion
                                code={rb.badge_code}
                                polarity={rb.polarity}
                                unlocked
                                size="xs"
                                interactiveHover
                              />
                              <span>{meta.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Classement de la partie — adaptatif mobile/desktop */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[300px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="px-3 py-2.5 text-left">Joueur</th>
                    <th className="px-2 py-2.5 text-right">Brut</th>
                    <th className="px-2 py-2.5 text-right">Par</th>
                    <th className="px-2 py-2.5 text-right">Éq. 18</th>
                    <th className="px-2 py-2.5 text-right">Diff.</th>
                    {showMatchPlayColumns && (
                      <th
                        className="px-3 py-2.5 text-right text-sky-700"
                        title="Trous remportés seul en Match Play"
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          <MatchPlayIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>Trous</span>
                        </span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/70">
                  {participants.map((rp, idx) => {
                    const player = playersById[rp.player_id];
                    const isWinner = round.stroke_winner_id === rp.player_id;
                    const isMatchWinner = round.hole_play_winner_id === rp.player_id;
                    const mpWins = matchPlayWinsByPlayer[rp.player_id] ?? 0;
                    return (
                      <tr key={rp.player_id} className={isWinner ? 'bg-emerald-50/60' : ''}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`score-mono flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                                isWinner
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {isWinner ? <StrokePlayIcon className="h-3.5 w-3.5" /> : idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {onSelectPlayer && player ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectPlayer(player.id)}
                                    className={`truncate text-left font-bold underline decoration-emerald-400/70 underline-offset-2 hover:text-emerald-600 ${
                                      isWinner ? 'text-emerald-800' : 'text-[var(--color-ink)]'
                                    }`}
                                  >
                                    {player.display_name}
                                  </button>
                                ) : (
                                  <p
                                    className={`truncate font-bold ${
                                      isWinner ? 'text-emerald-800' : 'text-[var(--color-ink)]'
                                    }`}
                                  >
                                    {player?.display_name ?? 'Joueur'}
                                  </p>
                                )}
                                {isMatchWinner && (
                                  <span
                                    title="Vainqueur Match Play (Trou par Trou)"
                                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700"
                                  >
                                    <MatchPlayIcon className="h-3 w-3" />
                                  </span>
                                )}
                              </div>
                              <span className="block text-[10px] font-medium text-[var(--color-muted)]">
                                {rp.is_whs_exact ? 'WHS exact' : 'Diff. estimé'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="score-mono px-2 py-2.5 text-right text-sm font-extrabold text-[var(--color-ink)]">
                          {rp.total_strokes}
                        </td>
                        <td className="score-mono px-2 py-2.5 text-right font-bold text-[var(--color-muted)]">
                          {formatRelativePar(rp.total_strokes, rp.par_total)}
                        </td>
                        <td className="score-mono px-2 py-2.5 text-right font-bold text-[var(--color-ink)]">
                          {formatDecimal(rp.equiv_18, 1)}
                        </td>
                        <td className="score-mono px-2 py-2.5 text-right font-extrabold text-emerald-700">
                          {formatDecimal(rp.score_differential, 1)}
                        </td>
                        {showMatchPlayColumns && (
                          <td
                            data-testid={`recap-mp-wins-${rp.player_id}`}
                            className="score-mono px-3 py-2.5 text-right"
                          >
                            {scores.length === 0 ? (
                              <span className="text-[var(--color-muted)]">—</span>
                            ) : isMatchWinner ? (
                              <span className="inline-flex items-center justify-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-800">
                                {mpWins}
                              </span>
                            ) : (
                              <span
                                className={
                                  mpWins > 0
                                    ? 'font-extrabold text-sky-700'
                                    : 'font-semibold text-[var(--color-muted)]'
                                }
                              >
                                {mpWins}
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Carte de score trou par trou */}
          <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 sm:p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Carte trou par trou
              </p>
              <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-emerald-100" />
                  Birdie
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-rose-500 bg-rose-100" />
                  Double+
                </span>
                {showMatchPlayColumns && (
                  <span className="inline-flex items-center gap-1 font-bold text-sky-700">
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-white">
                      <MatchPlayIcon className="h-2.5 w-2.5" />
                    </span>
                    Trou gagné
                  </span>
                )}
              </div>
            </div>

            <div className="scorecard-scroll overflow-x-auto pb-1">
              <table className="w-max min-w-full border-collapse text-center">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] text-[11px] font-extrabold text-[var(--color-muted)]">
                    <th className="sticky left-0 z-10 bg-white py-2 pr-3 text-left">Trou</th>
                    {frontHoles.map((h) => (
                      <th key={h} className="score-mono px-1.5 py-2">
                        {h}
                      </th>
                    ))}
                    <th className="score-mono bg-[var(--color-linen)] px-2 py-2 text-[var(--color-ink)]">
                      OUT
                    </th>
                    {backHoles.map((h) => (
                      <th key={h} className="score-mono px-1.5 py-2">
                        {h}
                      </th>
                    ))}
                    {backHoles.length > 0 && (
                      <th className="score-mono bg-[var(--color-linen)] px-2 py-2 text-[var(--color-ink)]">
                        IN
                      </th>
                    )}
                    <th
                      className={`score-mono bg-emerald-600 px-2.5 py-2 text-white ${
                        showMatchPlayColumns ? '' : 'rounded-tr-xl'
                      }`}
                    >
                      TOT
                    </th>
                    {showMatchPlayColumns && (
                      <th
                        className="score-mono rounded-tr-xl bg-sky-700 px-2 py-2 text-white"
                        title="Trous gagnés seul en Match Play"
                      >
                        <span className="inline-flex items-center justify-center gap-0.5">
                          <MatchPlayIcon className="h-3 w-3 shrink-0" />
                          <span>MP</span>
                        </span>
                      </th>
                    )}
                  </tr>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/60 text-[11px] font-bold text-[var(--color-muted)]">
                    <td className="sticky left-0 z-10 bg-[#f5f5ef] py-1.5 pr-3 text-left">Par</td>
                    {frontHoles.map((h) => (
                      <td key={h} className="score-mono px-1.5 py-1.5">
                        {parByHole[h] ?? 4}
                      </td>
                    ))}
                    <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 font-extrabold text-[var(--color-ink)]">
                      {parFront}
                    </td>
                    {backHoles.map((h) => (
                      <td key={h} className="score-mono px-1.5 py-1.5">
                        {parByHole[h] ?? 4}
                      </td>
                    ))}
                    {backHoles.length > 0 && (
                      <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 font-extrabold text-[var(--color-ink)]">
                        {parBack}
                      </td>
                    )}
                    <td className="score-mono bg-emerald-100 px-2.5 py-1.5 font-extrabold text-emerald-800">
                      {parTotal}
                    </td>
                    {showMatchPlayColumns && (
                      <td className="score-mono bg-sky-50/70 px-2 py-1.5 text-[11px] font-bold text-sky-700">
                        —
                      </td>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/60">
                  {participants.map((rp) => {
                    const player = playersById[rp.player_id];
                    const isMatchWinner = round.hole_play_winner_id === rp.player_id;
                    const mpWins = matchPlayWinsByPlayer[rp.player_id] ?? 0;
                    const frontSum = frontHoles.reduce(
                      (acc, h) => acc + (scoreLookup.get(`${rp.player_id}:${h}`) ?? 0),
                      0
                    );
                    const backSum = backHoles.reduce(
                      (acc, h) => acc + (scoreLookup.get(`${rp.player_id}:${h}`) ?? 0),
                      0
                    );
                    const renderHoleScoreCell = (h: number) => {
                      const wonHole =
                        showMatchPlayColumns && matchPlayHoleWinners[h] === rp.player_id;
                      return (
                        <td
                          key={h}
                          className={`px-1.5 py-2 ${wonHole ? 'bg-sky-50/90' : ''}`}
                        >
                          <span className="relative inline-flex items-center justify-center">
                            <ScoreCell
                              strokes={scoreLookup.get(`${rp.player_id}:${h}`)}
                              par={parByHole[h] ?? 4}
                              size="sm"
                            />
                            {wonHole && (
                              <span
                                data-testid={`mp-hole-win-${rp.player_id}-${h}`}
                                title={`Trou ${h} gagné en Match Play`}
                                className="absolute -right-2 -top-2 inline-flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-white shadow-2xs ring-2 ring-white"
                              >
                                <MatchPlayIcon className="h-2.5 w-2.5" />
                              </span>
                            )}
                          </span>
                        </td>
                      );
                    };

                    return (
                      <tr key={rp.player_id}>
                        <td className="sticky left-0 z-10 max-w-[96px] truncate bg-white py-2 pr-3 text-left text-xs font-bold text-[var(--color-ink)]">
                          {player?.display_name ?? 'Joueur'}
                        </td>
                        {frontHoles.map(renderHoleScoreCell)}
                        <td className="score-mono bg-[var(--color-linen)] px-2 py-2 text-xs font-extrabold text-[var(--color-ink)]">
                          {frontSum || '—'}
                        </td>
                        {backHoles.map(renderHoleScoreCell)}
                        {backHoles.length > 0 && (
                          <td className="score-mono bg-[var(--color-linen)] px-2 py-2 text-xs font-extrabold text-[var(--color-ink)]">
                            {backSum || '—'}
                          </td>
                        )}
                        <td className="score-mono bg-emerald-100 px-2.5 py-2 text-xs font-extrabold text-emerald-800">
                          {rp.total_strokes}
                        </td>
                        {showMatchPlayColumns && (
                          <td
                            data-testid={`scorecard-mp-wins-${rp.player_id}`}
                            className={`score-mono px-2 py-2 text-xs font-extrabold ${
                              isMatchWinner
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-sky-50/60 text-sky-700/85'
                            }`}
                          >
                            {scores.length === 0 ? '—' : mpWins}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {social.error && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700"
            >
              {social.error}
            </p>
          )}

          {/* Galerie photo optimisée de la partie (zéro modale) */}
          <RoundPhotosCard
            photos={social.photos}
            playersById={playersById}
            currentPlayerId={currentPlayerId}
            isCurrentUserOwner={isCurrentUserOwner}
            loading={social.loading}
            uploading={social.uploadingPhoto}
            onUploadPhoto={social.uploadPhoto}
            onDeletePhoto={social.deletePhoto}
            onSelectPlayer={onSelectPlayer}
          />

          {/* Mur de commentaires & réactions emoji (zéro modale) */}
          <RoundCommentsWall
            comments={social.comments}
            reactions={social.reactions}
            playersById={playersById}
            currentPlayerId={currentPlayerId}
            isCurrentUserOwner={isCurrentUserOwner}
            loading={social.loading}
            submitting={social.submittingComment}
            onAddComment={social.addComment}
            onDeleteComment={social.deleteComment}
            onToggleReaction={social.toggleReaction}
            onSelectPlayer={onSelectPlayer}
          />

          {/* Barre d'actions inline (sans modale) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-hairline)] pt-3">
            {confirmDelete ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-50 p-3">
                <span className="text-xs font-bold text-rose-700">
                  Supprimer définitivement cette partie ?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[var(--color-muted)]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDelete}
                    className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white disabled:opacity-60"
                  >
                    {deleting ? 'Suppression…' : 'Confirmer'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/70 px-3.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer
                </button>

                <button
                  type="button"
                  onClick={onEdit}
                  className="hero-fairway inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
                >
                  <Pencil className="h-4 w-4" />
                  Modifier les scores
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
