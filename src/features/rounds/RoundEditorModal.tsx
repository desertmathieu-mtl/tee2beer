import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Save } from 'lucide-react';
import type {
  Course,
  Hole,
  ManualBadgeAssignment,
  ManualBadgeCode,
  Player,
  Round,
  RoundBadge,
  RoundScore,
} from '../../lib/database.types';
import type { SaveRoundPayload } from '../../hooks/useTee2BeerData';
import { MANUAL_MATCH_BADGES } from '../../lib/format';
import { getInitialRoundEditorPlayerIds } from '../../lib/roundsCalendar';
import { ManualBadgesPicker } from '../../components/ManualBadgesPicker';

interface RoundEditorModalProps {
  courses: Course[];
  holes: Hole[];
  players: Player[];
  currentPlayerId: string | null;
  existingRound: Round | null;
  existingScores: RoundScore[];
  existingBadges?: RoundBadge[];
  onClose: () => void;
  onSave: (payload: SaveRoundPayload) => Promise<void>;
}

/**
 * Formulaire de saisie/édition de partie — rendu inline (sans modale).
 */
export function RoundEditorModal({
  courses,
  holes,
  players,
  currentPlayerId,
  existingRound,
  existingScores,
  existingBadges = [],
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

  const orderedPlayers = useMemo(() => {
    if (!currentPlayerId) return players;
    return [...players].sort((a, b) => {
      if (a.id === currentPlayerId) return -1;
      if (b.id === currentPlayerId) return 1;
      return a.display_name.localeCompare(b.display_name, 'fr');
    });
  }, [players, currentPlayerId]);

  const initialPlayerIds = useMemo(
    () => getInitialRoundEditorPlayerIds(existingScores, players, currentPlayerId),
    [existingScores, players, currentPlayerId]
  );

  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(initialPlayerIds);

  const [manualBadges, setManualBadges] = useState<Partial<Record<ManualBadgeCode, string>>>(() => {
    const manualCodeSet = new Set<string>(MANUAL_MATCH_BADGES.map((b) => b.code));
    const init: Partial<Record<ManualBadgeCode, string>> = {};
    for (const rb of existingBadges) {
      if (manualCodeSet.has(rb.badge_code)) {
        init[rb.badge_code as ManualBadgeCode] = rb.player_id;
      }
    }
    return init;
  });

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

    const manualAssignments: ManualBadgeAssignment[] = Object.entries(manualBadges)
      .filter(([, pid]) => Boolean(pid))
      .map(([code, pid]) => ({
        badge_code: code as ManualBadgeCode,
        player_id: pid as string,
      }));

    setSaving(true);
    try {
      await onSave({
        courseId,
        playedOn,
        holesPlayed,
        scores: scoreRows,
        manualBadges: manualAssignments,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
      setSaving(false);
    }
  }

  const holeIndices = Array.from({ length: holesPlayed }, (_, i) => i + 1);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--color-hairline)] bg-white px-3.5 text-xs font-extrabold text-[var(--color-ink)] shadow-2xs transition hover:border-emerald-300"
      >
        <ArrowLeft className="h-4 w-4 text-emerald-600" />
        Retour aux parties
      </button>

      <div className="fun-card overflow-hidden rounded-3xl">
        <div className="hero-fairway px-5 py-4 text-white">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
            Saisie manuelle
          </p>
          <h2 className="font-display mt-0.5 text-xl font-extrabold sm:text-2xl">
            {existingRound ? 'Modifier la partie' : 'Nouvelle partie'}
          </h2>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Parcours, date et format */}
          <div className="space-y-3 rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-4">
            <div>
              <label
                htmlFor="editor-course"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
              >
                Parcours
              </label>
              <select
                id="editor-course"
                value={courseId}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm font-semibold focus:border-emerald-500"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.hole_count}T • Par {c.par_total})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="editor-date"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]"
                >
                  Date
                </label>
                <input
                  id="editor-date"
                  type="date"
                  required
                  value={playedOn}
                  onChange={(e) => setPlayedOn(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm font-medium focus:border-emerald-500"
                />
              </div>

              <div>
                <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                  Format
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {[9, 18].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setHolesPlayed(n)}
                      className={`min-h-[44px] rounded-xl text-xs font-extrabold transition ${
                        holesPlayed === n
                          ? 'hero-fairway text-white shadow-xs'
                          : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:text-[var(--color-ink)]'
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
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Joueurs présents
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {orderedPlayers.map((p) => {
                  const active = selectedPlayerIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      aria-pressed={active}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                        active
                          ? 'hero-fairway text-white shadow-xs'
                          : 'border border-[var(--color-hairline)] bg-white text-[var(--color-muted)] hover:border-emerald-300'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      {p.display_name}
                      {p.is_guest && <span className="opacity-75">(invité)</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Grille de saisie trou par trou */}
          {selectedPlayerIds.length > 0 && (
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-3 sm:p-4">
              <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Saisie trou par trou ({holesPlayed} trous)
              </p>

              <div className="scorecard-scroll overflow-x-auto pb-1">
                <table className="w-full min-w-[260px] border-collapse text-center text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-hairline)] text-[10px] font-extrabold uppercase text-[var(--color-muted)]">
                      <th className="py-2 text-left">Trou</th>
                      <th className="py-2">Par</th>
                      {selectedPlayerIds.map((pid) => {
                        const pl = players.find((p) => p.id === pid);
                        return (
                          <th key={pid} className="max-w-[76px] truncate px-1 py-2">
                            {pl?.display_name ?? 'Joueur'}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-hairline)]/60">
                    {holeIndices.map((h) => (
                      <tr key={h}>
                        <td className="score-mono py-1.5 text-left font-extrabold text-[var(--color-muted)]">
                          #{h}
                        </td>
                        <td className="px-1 py-1">
                          <select
                            aria-label={`Par trou ${h}`}
                            value={pars[h] ?? 4}
                            onChange={(e) =>
                              setPars((prev) => ({ ...prev, [h]: Number(e.target.value) }))
                            }
                            className="score-mono min-h-[38px] rounded-xl border border-[var(--color-hairline)] bg-[var(--color-linen)] px-2 text-xs font-bold"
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
                          const pl = players.find((p) => p.id === pid);
                          return (
                            <td key={pid} className="px-1 py-1">
                              <input
                                type="number"
                                inputMode="numeric"
                                aria-label={`Score ${pl?.display_name ?? 'Joueur'} trou ${h}`}
                                min={1}
                                max={20}
                                value={val}
                                placeholder={String(pars[h] ?? 4)}
                                onChange={(e) => updateStroke(pid, h, e.target.value)}
                                className="score-mono min-h-[40px] w-14 rounded-xl border border-[var(--color-hairline)] bg-white py-1 text-center text-sm font-extrabold text-[var(--color-ink)] focus:border-emerald-500"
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

          {/* Attribution des badges de match manuels */}
          {selectedPlayerIds.length > 0 && (
            <div className="rounded-2xl border border-[var(--color-hairline)] bg-white p-4">
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                Badges de match manuels (optionnels)
              </p>
              <ManualBadgesPicker
                players={players.filter((p) => selectedPlayerIds.includes(p.id))}
                value={manualBadges}
                onChange={setManualBadges}
              />
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-hairline)] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-bold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="hero-fairway inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:brightness-105 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Enregistrement…' : 'Enregistrer la partie'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
