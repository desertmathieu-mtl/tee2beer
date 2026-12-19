import { useMemo, useState } from 'react';
import { Calendar, Pencil, Trash2, X } from 'lucide-react';
import type {
  Course,
  Player,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
} from '../../lib/database.types';
import { BADGE_META, formatDateFr, formatDecimal, formatRelativePar } from '../../lib/format';
import { BadgePill } from '../../components/BadgePill';
import { ScoreCell } from '../../components/ScoreCell';

interface RoundDetailSheetProps {
  round: Round;
  course?: Course;
  participants: RoundPlayer[];
  scores: RoundScore[];
  badges: RoundBadge[];
  playersById: Record<string, Player>;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--color-ink)]/60 backdrop-blur-[2px] sm:items-center"
    >
      <div className="flex max-h-[92dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-[var(--color-linen)] shadow-2xl sm:rounded-3xl">
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-hairline)] bg-white px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display truncate text-xl font-bold text-[var(--color-ink)]">
              {course?.name ?? 'Carte de score'}
            </h2>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--color-muted)]">
              <Calendar className="h-3.5 w-3.5" />
              {formatDateFr(round.played_on)} • {round.holes_played} trous • Par {parTotal}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-full bg-[var(--color-linen)] p-2 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contenu scrollable */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {/* Badges Bonus (vert) & Malus (rouge) */}
          {badges.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-[var(--color-hairline)] bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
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
                <div className="flex flex-wrap gap-1.5 border-t border-[var(--color-hairline)]/60 pt-2">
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

          {/* Tableau récapitulatif */}
          <div className="overflow-hidden rounded-2xl border border-[var(--color-hairline)] bg-white">
            <div className="grid grid-cols-[1fr_48px_46px_58px_60px] border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/70 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              <span>Joueur</span>
              <span className="text-right">Brut</span>
              <span className="text-right">Par</span>
              <span className="text-right">Éq. 18</span>
              <span className="text-right">Diff.</span>
            </div>
            <div className="divide-y divide-[var(--color-hairline)]/60">
              {participants.map((rp) => {
                const player = playersById[rp.player_id];
                const isWinner = round.stroke_winner_id === rp.player_id;
                return (
                  <div
                    key={rp.player_id}
                    className="grid grid-cols-[1fr_48px_46px_58px_60px] items-center px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <p
                        className={`truncate font-semibold ${
                          isWinner ? 'text-[var(--color-fairway)]' : 'text-[var(--color-ink)]'
                        }`}
                      >
                        {player?.display_name ?? 'Joueur'}
                      </p>
                      <span className="text-[10px] text-[var(--color-muted)]">
                        {rp.is_whs_exact ? 'WHS exact' : 'Diff. estimé'}
                      </span>
                    </div>
                    <span className="score-mono text-right text-sm font-bold text-[var(--color-ink)]">
                      {rp.total_strokes}
                    </span>
                    <span className="score-mono text-right font-semibold text-[var(--color-muted)]">
                      {formatRelativePar(rp.total_strokes, rp.par_total)}
                    </span>
                    <span className="score-mono text-right font-semibold text-[var(--color-ink)]">
                      {formatDecimal(rp.equiv_18, 1)}
                    </span>
                    <span className="score-mono text-right font-semibold text-[var(--color-fairway)]">
                      {formatDecimal(rp.score_differential, 1)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Carte de score trou par trou */}
          <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                Carte trou par trou
              </p>
              <div className="flex items-center gap-2 text-[10px] text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full border border-[var(--color-fairway)] bg-[var(--color-fairway-soft)]" />
                  Birdie
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-[var(--color-clay)] bg-[var(--color-clay-soft)]" />
                  Double+
                </span>
              </div>
            </div>

            <div className="scorecard-scroll overflow-x-auto pb-1">
              <table className="w-max min-w-full border-collapse text-center">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] text-[11px] font-bold text-[var(--color-muted)]">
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
                    <th className="score-mono bg-[var(--color-fairway)] px-2.5 py-2 text-white">
                      TOT
                    </th>
                  </tr>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)]/55 text-[11px] font-semibold text-[var(--color-muted)]">
                    <td className="sticky left-0 z-10 bg-[#f9f8f4] py-1.5 pr-3 text-left">Par</td>
                    {frontHoles.map((h) => (
                      <td key={h} className="score-mono px-1.5 py-1.5">
                        {parByHole[h] ?? 4}
                      </td>
                    ))}
                    <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 font-bold text-[var(--color-ink)]">
                      {parFront}
                    </td>
                    {backHoles.map((h) => (
                      <td key={h} className="score-mono px-1.5 py-1.5">
                        {parByHole[h] ?? 4}
                      </td>
                    ))}
                    {backHoles.length > 0 && (
                      <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 font-bold text-[var(--color-ink)]">
                        {parBack}
                      </td>
                    )}
                    <td className="score-mono bg-[var(--color-fairway-soft)] px-2.5 py-1.5 font-bold text-[var(--color-fairway)]">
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
                        <td className="sticky left-0 z-10 max-w-[92px] truncate bg-white py-2 pr-3 text-left text-xs font-semibold text-[var(--color-ink)]">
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
                        <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 text-xs font-bold text-[var(--color-ink)]">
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
                          <td className="score-mono bg-[var(--color-linen)] px-2 py-1.5 text-xs font-bold text-[var(--color-ink)]">
                            {backSum || '—'}
                          </td>
                        )}
                        <td className="score-mono bg-[var(--color-fairway-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--color-fairway)]">
                          {rp.total_strokes}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-hairline)] bg-white px-5 py-3.5 safe-bottom">
          {confirmDelete ? (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-clay)]">
                Supprimer cette partie ?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-[var(--color-hairline)] px-3 py-2 text-xs font-semibold text-[var(--color-muted)]"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="rounded-xl bg-[var(--color-clay)] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60"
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-clay)]/25 px-3 py-2 text-xs font-semibold text-[var(--color-clay)] hover:bg-[var(--color-clay-soft)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer
              </button>

              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-fairway)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--color-fairway-dark)]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Modifier les scores
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
