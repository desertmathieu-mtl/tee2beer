import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, Ruler, X } from 'lucide-react';
import type { ClubDistances, ClubKey } from '../lib/database.types';
import { CLUB_CATALOG, computeClubRange, sanitizeClubDistances } from '../lib/clubs';
import { GolfFlagHoleIcon } from './BadgePill';

interface ClubDistancesCardProps {
  distances: ClubDistances | null | undefined;
  playerName: string;
  canEdit: boolean;
  onSave?: (next: ClubDistances) => Promise<{ persistedToServer: boolean }>;
}

function getClubColors(family: 'wood' | 'hybrid' | 'iron' | 'wedge') {
  switch (family) {
    case 'wood':
      return {
        chip: 'bg-amber-100 text-amber-900 ring-amber-200',
        bar: 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500',
        arc: '#d97706',
        flag: 'text-amber-600',
      };
    case 'hybrid':
      return {
        chip: 'bg-sky-100 text-sky-900 ring-sky-200',
        bar: 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500',
        arc: '#2563eb',
        flag: 'text-sky-600',
      };
    case 'iron':
      return {
        chip: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
        bar: 'bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-600',
        arc: '#059669',
        flag: 'text-emerald-600',
      };
    case 'wedge':
      return {
        chip: 'bg-teal-100 text-teal-900 ring-teal-200',
        bar: 'bg-gradient-to-r from-teal-400 via-teal-500 to-cyan-600',
        arc: '#0d9488',
        flag: 'text-teal-600',
      };
  }
}

/**
 * Carte "Mon sac & distances par club" (Driver -> SW) :
 * - Affiche chaque club renseigné avec une barre remplie couvrant ±10 % de la distance cible
 *   et une courbe en pointillé partant de la gauche jusqu'à un drapeau de golf à droite.
 * - Édition 100 % inline (zéro modale) pour le joueur connecté.
 */
export function ClubDistancesCard({
  distances,
  playerName,
  canEdit,
  onSave,
}: ClubDistancesCardProps) {
  const cleanDistances = useMemo(() => sanitizeClubDistances(distances), [distances]);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<ClubKey, string>>(() => {
    const init = {} as Record<ClubKey, string>;
    for (const club of CLUB_CATALOG) {
      const val = cleanDistances[club.key];
      init[club.key] = val !== undefined ? String(val) : '';
    }
    return init;
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!editing) {
      const next = {} as Record<ClubKey, string>;
      for (const club of CLUB_CATALOG) {
        const val = cleanDistances[club.key];
        next[club.key] = val !== undefined ? String(val) : '';
      }
      setDraft(next);
    }
  }, [cleanDistances, editing]);

  const filledClubs = useMemo(
    () =>
      CLUB_CATALOG.filter((c) => typeof cleanDistances[c.key] === 'number').map((c) => ({
        club: c,
        range: computeClubRange(cleanDistances[c.key]!),
      })),
    [cleanDistances]
  );

  // Échelle commune (en verges) avec marge pour +10 % + icône drapeau
  const maxScale = useMemo(() => {
    const maxVal = filledClubs.reduce((acc, item) => Math.max(acc, item.range.max), 0);
    if (maxVal === 0) return 260;
    return Math.max(200, Math.ceil((maxVal * 1.06) / 20) * 20);
  }, [filledClubs]);

  const scaleTicks = useMemo(() => {
    const step = maxScale <= 220 ? 50 : 60;
    const ticks: number[] = [0];
    for (let v = step; v < maxScale - step * 0.4; v += step) {
      ticks.push(v);
    }
    ticks.push(maxScale);
    return ticks;
  }, [maxScale]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onSave) return;
    setStatus(null);

    const parsed: Record<string, number> = {};
    for (const club of CLUB_CATALOG) {
      const raw = draft[club.key].trim();
      if (!raw) continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 10 || num > 400) {
        setStatus({
          kind: 'err',
          text: `Distance invalide pour ${club.label} (entre 10 et 400 verges).`,
        });
        return;
      }
      parsed[club.key] = Math.round(num);
    }

    setSaving(true);
    try {
      const res = await onSave(sanitizeClubDistances(parsed));
      setEditing(false);
      setStatus(
        res.persistedToServer
          ? { kind: 'ok', text: 'Distances de ton sac enregistrées.' }
          : {
              kind: 'info',
              text: 'Distances sauvegardées sur cet appareil (en attente de la migration SQL).',
            }
      );
    } catch (err) {
      setStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : "Impossible d'enregistrer les distances.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fun-card space-y-4 rounded-3xl p-4 sm:p-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Ruler className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              {canEdit ? 'Mon sac & distances' : `Sac & distances de ${playerName}`}
            </h3>
            {filledClubs.length > 0 && (
              <span className="score-mono rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
                {filledClubs.length}/{CLUB_CATALOG.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Plage remplie à <strong className="text-[var(--color-ink)]">±10 %</strong> de chaque
            distance cible (en verges).
          </p>
        </div>

        {canEdit && onSave && !editing && (
          <button
            id="edit-club-distances-btn"
            type="button"
            onClick={() => {
              setStatus(null);
              setEditing(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
          >
            <Pencil className="h-3.5 w-3.5" />
            {filledClubs.length > 0 ? 'Modifier mes distances' : 'Renseigner mon sac'}
          </button>
        )}
      </div>

      {status && (
        <p
          className={`rounded-2xl px-3.5 py-2 text-xs font-bold ${
            status.kind === 'ok'
              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
              : status.kind === 'info'
                ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'
                : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
          }`}
        >
          {status.text}
        </p>
      )}

      {/* Mode édition inline (zéro modale) */}
      {editing ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {CLUB_CATALOG.map((club) => {
              const colors = getClubColors(club.family);
              const valStr = draft[club.key];
              const parsed = Number(valStr);
              const previewRange =
                valStr.trim() !== '' && Number.isFinite(parsed) && parsed >= 10 && parsed <= 400
                  ? computeClubRange(parsed)
                  : null;

              return (
                <div
                  key={club.key}
                  className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`club-dist-${club.key}`}
                      className="flex items-center gap-2 text-xs font-extrabold text-[var(--color-ink)]"
                    >
                      <span
                        className={`score-mono inline-flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-extrabold ring-1 ${colors.chip}`}
                      >
                        {club.shortLabel}
                      </span>
                      {club.label}
                    </label>
                    <span className="score-mono text-[11px] font-bold text-[var(--color-muted)]">
                      {previewRange ? `${previewRange.min}–${previewRange.max} vg` : '±10 %'}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id={`club-dist-${club.key}`}
                      type="number"
                      inputMode="numeric"
                      min={10}
                      max={400}
                      step={1}
                      value={valStr}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, [club.key]: e.target.value }))
                      }
                      placeholder={`Ex. ${club.placeholder}`}
                      className="score-mono min-h-[44px] w-full rounded-xl border border-[var(--color-hairline)] bg-white px-3 py-2 text-sm font-bold text-[var(--color-ink)] focus:border-emerald-500"
                    />
                    <span className="shrink-0 text-xs font-bold text-[var(--color-muted)]">vg</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setStatus(null);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[var(--color-hairline)] bg-white px-4 text-xs font-extrabold text-[var(--color-muted)] hover:text-[var(--color-ink)]"
            >
              <X className="h-4 w-4" />
              Annuler
            </button>
            <button
              id="save-club-distances-btn"
              type="submit"
              disabled={saving}
              className="hero-fairway inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Enregistrement…' : 'Enregistrer mon sac'}
            </button>
          </div>
        </form>
      ) : filledClubs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-emerald-200 bg-[var(--color-linen)]/70 p-6 text-center">
          <GolfFlagHoleIcon className="mx-auto h-7 w-7 text-emerald-600/70" />
          <p className="mt-2 text-xs font-bold text-[var(--color-ink)]">
            {canEdit
              ? 'Aucune distance de club renseignée pour le moment.'
              : `${playerName} n'a pas encore renseigné les distances de son sac.`}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Driver, Bois 3, Hybride, Fers 6 à 9, PW et SW — avec portée ±10 % et trajectoire vers le
            drapeau.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Bandeau trajectoire globale : courbe en pointillé de gauche à droite jusqu'au drapeau */}
          <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-teal-50/50 to-emerald-50/90 px-3.5 pb-2.5 pt-3">
            <div className="relative h-12 w-full">
              <svg
                viewBox="0 0 100 32"
                preserveAspectRatio="none"
                className="h-full w-full overflow-visible"
                aria-hidden="true"
              >
                {/* Sol fairway */}
                <line
                  x1="2"
                  y1="28"
                  x2="95"
                  y2="28"
                  stroke="#a7f3d0"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                {/* Courbe en pointillé qui part de la gauche (tee) et va à droite jusqu'au drapeau */}
                <path
                  d="M 2 27 Q 50 -2 95 26"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* Point de départ (tee) à gauche */}
              <span
                className="absolute bottom-[3px] left-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-white ring-2 ring-emerald-600"
                title="Départ (0 vg)"
              />

              {/* Drapeau de golf avec trou à droite */}
              <span
                className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-emerald-700 shadow-xs ring-1 ring-emerald-200"
                title={`Objectif (${maxScale} vg)`}
              >
                <GolfFlagHoleIcon className="h-5 w-5" />
              </span>
            </div>

            {/* Graduations en verges */}
            <div className="score-mono mt-1 flex items-center justify-between text-[10px] font-extrabold text-emerald-800/80">
              {scaleTicks.map((tick) => (
                <span key={tick}>{tick === 0 ? '0 vg' : `${tick} vg`}</span>
              ))}
            </div>
          </div>

          {/* Lignes de chaque club : plage remplie ±10 % + courbe en pointillé vers le drapeau */}
          <div className="space-y-2.5">
            {filledClubs.map(({ club, range }) => {
              const colors = getClubColors(club.family);
              const minPct = Math.max(0, Math.min(100, (range.min / maxScale) * 100));
              const maxPct = Math.max(minPct + 2, Math.min(100, (range.max / maxScale) * 100));
              const targetPct = Math.max(minPct, Math.min(maxPct, (range.target / maxScale) * 100));
              const widthPct = Math.max(3, maxPct - minPct);
              // Hauteur du sommet de l'arc parabolique (plus petit y = plus haut)
              const ctrlY = Math.round(22 - club.arcHeight * 19);

              return (
                <div
                  key={club.key}
                  className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/55 px-3 py-2.5 transition hover:border-emerald-300/80"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    {/* Nom du club + récap mobile */}
                    <div className="flex items-center justify-between gap-2 sm:w-28 sm:shrink-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`score-mono inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold ring-1 ${colors.chip}`}
                        >
                          {club.shortLabel}
                        </span>
                        <span className="truncate text-xs font-extrabold text-[var(--color-ink)]">
                          {club.label}
                        </span>
                      </div>

                      {/* Valeur cible + plage ±10 % sur mobile */}
                      <div className="score-mono flex shrink-0 items-baseline gap-1.5 sm:hidden">
                        <span className="text-xs font-extrabold text-[var(--color-ink)]">
                          {range.target} vg
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--color-muted)]">
                          ({range.min}–{range.max})
                        </span>
                      </div>
                    </div>

                    {/* Piste graphique : courbe en pointillé + barre remplie ±10 % + drapeau */}
                    <div className="relative h-11 w-full shrink-0 sm:h-10 sm:w-auto sm:min-w-0 sm:flex-1">
                      {/* Courbe en pointillé partant de la gauche jusqu'au drapeau à droite */}
                      <svg
                        viewBox="0 0 100 32"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                        aria-hidden="true"
                      >
                        <path
                          d={`M 1 25 Q ${(targetPct * 0.52).toFixed(1)} ${ctrlY} ${targetPct.toFixed(1)} 23`}
                          fill="none"
                          stroke={colors.arc}
                          strokeOpacity={0.55}
                          strokeWidth="1.6"
                          strokeDasharray="3.5 3.5"
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      </svg>

                      {/* Rail de fond */}
                      <div className="absolute bottom-1.5 left-0 right-0 h-3 rounded-full bg-slate-200/80" />

                      {/* Point de départ gauche (tee) */}
                      <span className="absolute bottom-[9px] left-0 h-1.5 w-1.5 rounded-full bg-slate-500" />

                      {/* Ligne remplie couvrant exactement ±10 % de la distance */}
                      <div
                        style={{ left: `${minPct}%`, width: `${widthPct}%` }}
                        title={`${club.label} : ${range.min} à ${range.max} vg (cible ${range.target} vg)`}
                        className={`absolute bottom-1.5 h-3 rounded-full shadow-2xs ${colors.bar}`}
                      />

                      {/* Repère central sur la distance cible exacte */}
                      <span
                        style={{ left: `${targetPct}%` }}
                        className="pointer-events-none absolute bottom-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-white shadow-xs ring-1 ring-slate-900/20"
                      />

                      {/* Drapeau de golf au point d'arrivée de la courbe */}
                      <span
                        style={{ left: `${Math.min(97, targetPct)}%` }}
                        className={`pointer-events-none absolute bottom-4 -translate-x-1/2 ${colors.flag}`}
                        aria-hidden="true"
                      >
                        <GolfFlagHoleIcon className="h-4 w-4 drop-shadow-2xs" />
                      </span>
                    </div>

                    {/* Valeur cible + plage ±10 % sur Desktop */}
                    <div className="score-mono hidden w-24 shrink-0 text-right sm:block">
                      <p className="text-xs font-extrabold text-[var(--color-ink)]">
                        {range.target} vg
                      </p>
                      <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                        {range.min}–{range.max}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
