import { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Check, Pencil, Share2, Trash2, X } from 'lucide-react';
import type {
  Course,
  Player,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import { BADGE_META, formatDateFr, formatDecimal, formatRelativePar } from '../../lib/format';
import { APP_ICONS } from '../../lib/iconRegistry';
import { BadgeMedallion } from '../../components/BadgeMedallion';
import { RoundCommentsWall } from '../../components/RoundCommentsWall';
import { RoundPhotosCard } from '../../components/RoundPhotosCard';
import { ScoreCell } from '../../components/ScoreCell';
import { useRoundSocial } from '../../hooks/useRoundSocial';

const AwardIcon = APP_ICONS.awards;
const StrokePlayIcon = APP_ICONS.strokePlay;
const MatchPlayIcon = APP_ICONS.matchPlay;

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

/**
 * Vue complète de carte de score — rendue inline (Mobile vue dédiée + Desktop panneau droit), zéro modale.
 * Aligne son esthétique sur Profil & Palmarès avec des médaillons ronds colorés pour les badges de la partie.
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
  onEdit,
  onDelete,
  onSelectPlayer,
}: RoundDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [inspectedBadgeId, setInspectedBadgeId] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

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

  const bonusBadges = badges.filter((b) => b.polarity === 'bonus');
  const malusBadges = badges.filter((b) => b.polarity === 'malus');

  const strokeWinnerPlayer = round.stroke_winner_id ? playersById[round.stroke_winner_id] : null;
  const strokeWinnerRow = round.stroke_winner_id
    ? participants.find((p) => p.player_id === round.stroke_winner_id) ?? null
    : null;
  const matchWinnerPlayer = round.hole_play_winner_id
    ? playersById[round.hole_play_winner_id]
    : null;

  const inspectedBadge = useMemo(
    () => (inspectedBadgeId ? badges.find((b) => b.id === inspectedBadgeId) ?? null : null),
    [inspectedBadgeId, badges]
  );

  async function handleShareRound() {
    const lines: string[] = [
      `⛳ ${course?.name ?? 'Partie de golf'} — ${formatDateFr(round.played_on)} (${round.holes_played}T, Par ${parTotal})`,
    ];
    if (strokeWinnerPlayer) {
      lines.push(
        `🏆 Stroke Play : ${strokeWinnerPlayer.display_name}${
          strokeWinnerRow ? ` (${strokeWinnerRow.total_strokes})` : ''
        }`
      );
    }
    if (matchWinnerPlayer) {
      lines.push(`🚩 Match Play : ${matchWinnerPlayer.display_name}`);
    }
    if (participants.length > 0) {
      lines.push('');
      participants.forEach((rp, idx) => {
        const pName = playersById[rp.player_id]?.display_name ?? 'Joueur';
        lines.push(
          `${idx + 1}. ${pName} : ${rp.total_strokes} (${formatRelativePar(
            rp.total_strokes,
            rp.par_total
          )}, éq.18 ${formatDecimal(rp.equiv_18, 1)})`
        );
      });
    }
    const highlightBadges = badges.filter((b) =>
      [
        'remontada',
        'house_of_cards',
        'longest_drive',
        'best_iron_7',
        'best_approach',
        'best_putter',
        'woodcutter',
        'sandbox',
        'submarine',
        'windshield_wiper',
      ].includes(b.badge_code)
    );
    if (highlightBadges.length > 0) {
      lines.push('');
      lines.push(
        highlightBadges
          .map((b) => {
            const meta = BADGE_META[b.badge_code];
            const pName = playersById[b.player_id]?.display_name ?? 'Joueur';
            return `${meta?.label ?? b.badge_code} : ${pName}`;
          })
          .join(' • ')
      );
    }
    lines.push('🍺 tee2beer.com');

    const text = lines.join('\n');
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Tee2Beer — ${course?.name ?? 'Carte de score'}`,
          text,
        });
        return;
      }
    } catch {
      // L'utilisateur a annulé le partage natif ou non supporté → repli presse-papiers
    }

    try {
      await navigator.clipboard.writeText(text);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      // Presse-papiers indisponible
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  }

  function renderBadgeTile(rb: RoundBadge) {
    const meta = BADGE_META[rb.badge_code];
    const player = playersById[rb.player_id];
    const detail = formatBadgeMeta(rb);
    const isSelected = inspectedBadgeId === rb.id;
    const isBonus = rb.polarity === 'bonus';

    return (
      <button
        key={rb.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setInspectedBadgeId((prev) => (prev === rb.id ? null : rb.id))}
        title={`${meta.label} — ${player?.display_name ?? 'Joueur'}`}
        className={`group flex flex-col items-center rounded-2xl border p-2.5 text-center transition ${
          isSelected
            ? isBonus
              ? 'border-emerald-400 bg-emerald-50/90 ring-2 ring-emerald-300'
              : 'border-rose-400 bg-rose-50/90 ring-2 ring-rose-300'
            : isBonus
              ? 'border-emerald-200/80 bg-gradient-to-b from-emerald-50/60 to-white hover:border-emerald-300'
              : 'border-rose-200/80 bg-gradient-to-b from-rose-50/60 to-white hover:border-rose-300'
        }`}
      >
        <BadgeMedallion
          code={rb.badge_code}
          polarity={rb.polarity}
          unlocked
          size="md"
          interactiveHover
        />
        <span
          className={`mt-2 line-clamp-1 text-[10px] font-extrabold uppercase tracking-wide ${
            isBonus ? 'text-emerald-800' : 'text-rose-700'
          }`}
        >
          {meta.shortLabel}
        </span>
        <span className="mt-0.5 max-w-full truncate font-display text-xs font-extrabold text-[var(--color-ink)]">
          {player?.display_name ?? 'Joueur'}
        </span>
        {detail && (
          <span className="score-mono mt-0.5 max-w-full truncate text-[10px] font-bold text-[var(--color-muted)]">
            {detail}
          </span>
        )}
      </button>
    );
  }

  return (
    <article className="space-y-4">
      {/* Bouton Retour (Mobile / Tablette) */}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300 lg:hidden"
        >
          <ArrowLeft className="h-4 w-4 text-emerald-600" />
          Retour aux parties
        </button>
      )}

      {/* En-tête festif de la carte */}
      <div className="fun-card overflow-hidden rounded-3xl">
        <div className="hero-fairway flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
              Carte de score officielle
            </p>
            <h2 className="font-display mt-0.5 text-xl font-extrabold leading-tight sm:text-2xl">
              {course?.name ?? 'Carte de score'}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-emerald-50">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-amber-300" />
                {formatDateFr(round.played_on)}
              </span>
              <span>•</span>
              <span className="score-mono">{round.holes_played} trous</span>
              <span>•</span>
              <span className="score-mono">Par {parTotal}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              id="share-round-btn"
              type="button"
              onClick={() => void handleShareRound()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-white/25"
              title="Partager ou copier le résumé de la partie"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-amber-300" />
                  Copié !
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Partager
                </>
              )}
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
          {/* Podium Vainqueurs (Stroke Play & Match Play) */}
          {(strokeWinnerPlayer || matchWinnerPlayer) && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {strokeWinnerPlayer && (
                <button
                  type="button"
                  onClick={() => onSelectPlayer?.(strokeWinnerPlayer.id)}
                  className="group flex items-center gap-3 rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50/90 via-white to-emerald-50/40 p-3 text-left transition hover:border-amber-400"
                >
                  <BadgeMedallion
                    code="stroke_winner"
                    polarity="bonus"
                    unlocked
                    size="sm"
                    interactiveHover
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                      Vainqueur Stroke Play
                    </p>
                    <p className="truncate font-display text-sm font-extrabold text-[var(--color-ink)] underline decoration-amber-400/70 underline-offset-2 group-hover:text-emerald-700">
                      {strokeWinnerPlayer.display_name}
                    </p>
                  </div>
                  {strokeWinnerRow && (
                    <span className="score-mono shrink-0 rounded-xl bg-amber-100/90 px-2.5 py-1 text-xs font-extrabold text-amber-950">
                      {strokeWinnerRow.total_strokes} (
                      {formatRelativePar(strokeWinnerRow.total_strokes, strokeWinnerRow.par_total)})
                    </span>
                  )}
                </button>
              )}

              {matchWinnerPlayer && (
                <button
                  type="button"
                  onClick={() => onSelectPlayer?.(matchWinnerPlayer.id)}
                  className="group flex items-center gap-3 rounded-2xl border border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/40 p-3 text-left transition hover:border-sky-400"
                >
                  <BadgeMedallion
                    code="match_play_king"
                    polarity="bonus"
                    unlocked
                    size="sm"
                    interactiveHover
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800">
                      Vainqueur Match Play
                    </p>
                    <p className="truncate font-display text-sm font-extrabold text-[var(--color-ink)] underline decoration-sky-400/70 underline-offset-2 group-hover:text-sky-700">
                      {matchWinnerPlayer.display_name}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-100/90 px-2.5 py-1 text-[11px] font-extrabold text-sky-900">
                    <MatchPlayIcon className="h-3.5 w-3.5" />
                    Trous
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Badges de la partie — Médaillons ronds fun façon Profil & Palmarès */}
          {badges.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AwardIcon className="h-4 w-4 text-emerald-600" />
                  <p className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
                    Badges de la partie
                  </p>
                </div>
                <div className="score-mono flex items-center gap-1.5 text-[11px] font-extrabold">
                  {bonusBadges.length > 0 && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                      +{bonusBadges.length} Bonus
                    </span>
                  )}
                  {malusBadges.length > 0 && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-700">
                      {malusBadges.length} Malus
                    </span>
                  )}
                </div>
              </div>

              {/* Détail inline du médaillon sélectionné (zéro modale) */}
              {inspectedBadge && (() => {
                const meta = BADGE_META[inspectedBadge.badge_code];
                const holder = playersById[inspectedBadge.player_id];
                const detail = formatBadgeMeta(inspectedBadge);
                const isBonus = inspectedBadge.polarity === 'bonus';

                return (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 text-xs ${
                      isBonus
                        ? 'border-emerald-200 bg-emerald-50/90'
                        : 'border-rose-200 bg-rose-50/90'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <BadgeMedallion
                        code={inspectedBadge.badge_code}
                        polarity={inspectedBadge.polarity}
                        unlocked
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-xs font-extrabold text-[var(--color-ink)]">
                            {meta.label}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                              isBonus
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {isBonus ? 'Bonus' : 'Malus'}
                          </span>
                          {detail && (
                            <span className="score-mono rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-ink)] ring-1 ring-slate-200">
                              {detail}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          {meta.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {holder && onSelectPlayer && (
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(holder.id)}
                          className="min-h-[36px] rounded-xl bg-white px-2.5 text-[11px] font-extrabold text-emerald-800 shadow-2xs ring-1 ring-emerald-200 hover:bg-emerald-50"
                        >
                          Fiche {holder.display_name}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInspectedBadgeId(null)}
                        aria-label="Fermer le détail du badge"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--color-muted)] ring-1 ring-slate-200 hover:text-[var(--color-ink)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {bonusBadges.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                    Bonus
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {bonusBadges.map(renderBadgeTile)}
                  </div>
                </div>
              )}

              {malusBadges.length > 0 && (
                <div
                  className={`space-y-2 ${
                    bonusBadges.length > 0 ? 'border-t border-[var(--color-hairline)]/80 pt-3' : ''
                  }`}
                >
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                    Malus &amp; chambrage
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {malusBadges.map(renderBadgeTile)}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Classement de la partie — adaptatif mobile/desktop */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[280px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="px-3 py-2.5 text-left">Joueur</th>
                    <th className="px-2 py-2.5 text-right">Brut</th>
                    <th className="px-2 py-2.5 text-right">Par</th>
                    <th className="px-2 py-2.5 text-right">Éq. 18</th>
                    <th className="px-3 py-2.5 text-right">Diff.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/70">
                  {participants.map((rp, idx) => {
                    const player = playersById[rp.player_id];
                    const isWinner = round.stroke_winner_id === rp.player_id;
                    const isMatchWinner = round.hole_play_winner_id === rp.player_id;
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
                        <td className="score-mono px-3 py-2.5 text-right font-extrabold text-emerald-700">
                          {formatDecimal(rp.score_differential, 1)}
                        </td>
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
              <div className="flex items-center gap-2.5 text-[10px] font-semibold text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-emerald-100" />
                  Birdie
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-rose-500 bg-rose-100" />
                  Double+
                </span>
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
                    <th className="score-mono rounded-tr-xl bg-emerald-600 px-2.5 py-2 text-white">
                      TOT
                    </th>
                  </tr>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/60 text-[11px] font-bold text-[var(--color-muted)]">
                    <td className="sticky left-0 z-10 bg-[#f6faf7] py-1.5 pr-3 text-left">Par</td>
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/60">
                  {participants.map((rp) => {
                    const player = playersById[rp.player_id];
                    const frontSum = frontHoles.reduce(
                      (acc, h) => acc + (scoreLookup.get(`${rp.player_id}:${h}`) ?? 0),
                      0
                    );
                    const backSum = backHoles.reduce(
                      (acc, h) => acc + (scoreLookup.get(`${rp.player_id}:${h}`) ?? 0),
                      0
                    );
                    return (
                      <tr key={rp.player_id}>
                        <td className="sticky left-0 z-10 max-w-[96px] truncate bg-white py-2 pr-3 text-left text-xs font-bold text-[var(--color-ink)]">
                          {player?.display_name ?? 'Joueur'}
                        </td>
                        {frontHoles.map((h) => (
                          <td key={h} className="px-1 py-1.5">
                            <ScoreCell
                              strokes={scoreLookup.get(`${rp.player_id}:${h}`)}
                              par={parByHole[h] ?? 4}
                              size="sm"
                            />
                          </td>
                        ))}
                        <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 text-xs font-extrabold text-[var(--color-ink)]">
                          {frontSum || '—'}
                        </td>
                        {backHoles.map((h) => (
                          <td key={h} className="px-1 py-1.5">
                            <ScoreCell
                              strokes={scoreLookup.get(`${rp.player_id}:${h}`)}
                              par={parByHole[h] ?? 4}
                              size="sm"
                            />
                          </td>
                        ))}
                        {backHoles.length > 0 && (
                          <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 text-xs font-extrabold text-[var(--color-ink)]">
                            {backSum || '—'}
                          </td>
                        )}
                        <td className="score-mono bg-emerald-100 px-2.5 py-1.5 text-xs font-extrabold text-emerald-800">
                          {rp.total_strokes}
                        </td>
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
