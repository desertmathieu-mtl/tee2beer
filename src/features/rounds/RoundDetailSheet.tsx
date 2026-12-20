import { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Pencil, Trash2 } from 'lucide-react';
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
import { BadgePill } from '../../components/BadgePill';
import { ScoreCell } from '../../components/ScoreCell';

const StrokePlayIcon = APP_ICONS.strokePlay;

interface RoundDetailSheetProps {
  round: Round;
  course?: Course;
  participants: RoundPlayer[];
  scores: RoundScore[];
  badges: RoundBadge[];
  playersById: Record<string, Player>;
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
  if (typeof m.std_dev === 'number') return `σ ${m.std_dev}`;
  return null;
}

/**
 * Vue complète de carte de score — rendue inline (Mobile vue dédiée + Desktop panneau droit), zéro modale.
 */
export function RoundDetailSheet({
  round,
  course,
  participants,
  scores,
  badges,
  playersById,
  onClose,
  onEdit,
  onDelete,
  onSelectPlayer,
}: RoundDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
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
          {/* Badges Bonus & Malus */}
          {badges.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-3.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Badges de la partie (Bonus ↔ Malus)
              </p>

              {bonusBadges.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {bonusBadges.map((rb) => {
                    const meta = BADGE_META[rb.badge_code];
                    const name = playersById[rb.player_id]?.display_name ?? 'Joueur';
                    const detail = formatBadgeMeta(rb);
                    return (
                      <BadgePill
                        key={rb.id}
                        kind="bonus"
                        code={rb.badge_code}
                        label={`${meta.label} : ${name}${detail ? ` (${detail})` : ''}`}
                        title={meta.description}
                      />
                    );
                  })}
                </div>
              )}

              {malusBadges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-[var(--color-hairline)] pt-2">
                  {malusBadges.map((rb) => {
                    const meta = BADGE_META[rb.badge_code];
                    const name = playersById[rb.player_id]?.display_name ?? 'Joueur';
                    const detail = formatBadgeMeta(rb);
                    return (
                      <BadgePill
                        key={rb.id}
                        kind="malus"
                        code={rb.badge_code}
                        label={`${meta.label} : ${name}${detail ? ` (${detail})` : ''}`}
                        title={meta.description}
                      />
                    );
                  })}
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
