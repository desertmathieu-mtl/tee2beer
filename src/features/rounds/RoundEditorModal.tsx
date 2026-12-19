import { useMemo, useState, type FormEvent } from 'react';
import { Check, Save, X } from 'lucide-react';
import type { Course, Hole, Player, Round, RoundScore } from '../../lib/database.types';
import type { SaveRoundPayload } from '../../hooks/useTee2BeerData';

interface RoundEditorModalProps {
  courses: Course[];
  holes: Hole[];
  players: Player[];
  existingRound: Round | null;
  existingScores: RoundScore[];
  onClose: () => void;
  onSave: (payload: SaveRoundPayload) => Promise<void>;
}

export function RoundEditorModal({
  courses,
  holes,
  players,
  existingRound,
  existingScores,
  onClose,
  onSave,
}: RoundEditorModalProps) {
  const defaultCourseId = existingRound?.course_id ?? courses[0]?.id ?? '';
  const [courseId, setCourseId] = useState(defaultCourseId);
  const [playedOn, setPlayedOn] = useState(
    existingRound?.played_on ?? new Date().toISOString().slice(0, 10)
  );
  const [holesPlayed, setHolesPlayed] = useState<number>(
    existingRound?.holes_played ??
      courses.find((c) => c.id === defaultCourseId)?.hole_count ??
      18
  );

  const initialPlayerIds = useMemo(() => {
    if (existingScores.length > 0) {
      return Array.from(new Set(existingScores.map((s) => s.player_id)));
    }
    return players.slice(0, Math.min(3, players.length)).map((p) => p.id);
  }, [existingScores, players]);

  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(initialPlayerIds);

  const courseHolesMap = useMemo(() => {
    const map: Record<number, number> = {};
    for (const h of holes) {
      if (h.course_id === courseId) map[h.hole_number] = h.par;
    }
    return map;
  }, [holes, courseId]);

  const [pars, setPars] = useState<Record<number, number>>(() => {
    const init: Record<number, number> = {};
    for (let h = 1; h <= 18; h++) {
      const fromExisting = existingScores.find((s) => s.hole_number === h)?.par;
      init[h] = fromExisting ?? courseHolesMap[h] ?? 4;
    }
    return init;
  });

  const [strokesGrid, setStrokesGrid] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const s of existingScores) {
      init[`${s.player_id}:${s.hole_number}`] = s.strokes;
    }
    return init;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCourseChange(nextCourseId: string) {
    setCourseId(nextCourseId);
    const nextCourse = courses.find((c) => c.id === nextCourseId);
    if (nextCourse) {
      setHolesPlayed(nextCourse.hole_count);
    }
    const nextPars: Record<number, number> = {};
    for (let h = 1; h <= 18; h++) {
      const hole = holes.find((item) => item.course_id === nextCourseId && item.hole_number === h);
      nextPars[h] = hole?.par ?? 4;
    }
    setPars(nextPars);
  }

  function togglePlayer(playerId: string) {
    setSelectedPlayerIds((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
    );
  }

  function updateStroke(playerId: string, holeNum: number, raw: string) {
    const parsed = Number.parseInt(raw, 10);
    setStrokesGrid((prev) => {
      const next = { ...prev };
      if (Number.isNaN(parsed) || parsed < 1) {
        delete next[`${playerId}:${holeNum}`];
      } else {
        next[`${playerId}:${holeNum}`] = Math.min(20, parsed);
      }
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!courseId) {
      setError('Sélectionne un parcours.');
      return;
    }
    if (selectedPlayerIds.length === 0) {
      setError('Sélectionne au moins un joueur.');
      return;
    }

    const scoreRows: SaveRoundPayload['scores'] = [];
    for (const pid of selectedPlayerIds) {
      for (let h = 1; h <= holesPlayed; h++) {
        const val = strokesGrid[`${pid}:${h}`];
        if (val && val >= 1 && val <= 20) {
          scoreRows.push({
            player_id: pid,
            hole_number: h,
            par: pars[h] ?? 4,
            strokes: val,
          });
        }
      }
    }

    if (scoreRows.length === 0) {
      setError('Saisis au moins un score avant de sauvegarder.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        courseId,
        playedOn,
        holesPlayed,
        scores: scoreRows,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
      setSaving(false);
    }
  }

  const holeIndices = Array.from({ length: holesPlayed }, (_, i) => i + 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--color-ink)]/60 backdrop-blur-[2px] sm:items-center"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-[var(--color-linen)] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-hairline)] bg-white px-5 py-4">
          <h2 className="font-display text-xl font-bold text-[var(--color-ink)]">
            {existingRound ? 'Modifier la partie' : 'Nouvelle partie'}
          </h2>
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
          {/* Parcours, date et trous */}
          <div className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Parcours
              </label>
              <select
                value={courseId}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2.5 text-sm font-medium outline-none focus:border-[var(--color-fairway)] focus:bg-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.hole_count}T • Par {c.par_total})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={playedOn}
                  onChange={(e) => setPlayedOn(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 px-3 py-2 text-sm outline-none focus:border-[var(--color-fairway)] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  Format
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {[9, 18].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setHolesPlayed(n)}
                      className={`rounded-xl py-2 text-xs font-bold transition ${
                        holesPlayed === n
                          ? 'bg-[var(--color-fairway)] text-white'
                          : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)]'
                      }`}
                    >
                      {n} trous
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sélection des joueurs */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Joueurs présents
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {players.map((p) => {
                  const active = selectedPlayerIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[var(--color-fairway)] text-white'
                          : 'border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 text-[var(--color-muted)]'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {p.display_name}
                      {p.is_guest && <span className="opacity-70">(invité)</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Grille de saisie trou par trou */}
          {selectedPlayerIds.length > 0 && (
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Saisie trou par trou
              </p>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-center text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-hairline)] text-[10px] font-bold uppercase text-[var(--color-muted)]">
                      <th className="py-1.5 text-left">Trou</th>
                      <th className="py-1.5">Par</th>
                      {selectedPlayerIds.map((pid) => {
                        const pl = players.find((p) => p.id === pid);
                        return (
                          <th key={pid} className="max-w-[68px] truncate px-1 py-1.5">
                            {pl?.display_name ?? 'Joueur'}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-hairline)]/50">
                    {holeIndices.map((h) => (
                      <tr key={h}>
                        <td className="score-mono py-1.5 text-left font-bold text-[var(--color-muted)]">
                          #{h}
                        </td>
                        <td className="px-1 py-1">
                          <select
                            aria-label={`Par trou ${h}`}
                            value={pars[h] ?? 4}
                            onChange={(e) =>
                              setPars((prev) => ({ ...prev, [h]: Number(e.target.value) }))
                            }
                            className="score-mono rounded-lg border border-[var(--color-hairline)] bg-[var(--color-linen)] px-1.5 py-1 text-xs font-semibold"
                          >
                            {[3, 4, 5, 6].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        {selectedPlayerIds.map((pid) => {
                          const key = `${pid}:${h}`;
                          const val = strokesGrid[key] ?? '';
                          return (
                            <td key={pid} className="px-1 py-1">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={20}
                                value={val}
                                placeholder={String(pars[h] ?? 4)}
                                onChange={(e) => updateStroke(pid, h, e.target.value)}
                                className="score-mono w-12 rounded-lg border border-[var(--color-hairline)] bg-white py-1 text-center text-sm font-bold text-[var(--color-ink)] outline-none focus:border-[var(--color-fairway)]"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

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
            {saving ? 'Calcul serveur…' : 'Enregistrer & Calculer'}
          </button>
        </div>
      </form>
    </div>
  );
}
