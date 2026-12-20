import type { PlayerHolePerformance, TrackedPar } from '../lib/holeStats';
import { formatDecimal } from '../lib/format';
import { APP_ICONS, type IconComponent } from '../lib/iconRegistry';

const HolePerfIcon = APP_ICONS.holePerformance;

interface HolePerformanceCardProps {
  performance: PlayerHolePerformance;
  seasonLabel: string;
}

const PAR_LIST: TrackedPar[] = [3, 4, 5];

function formatExpectedDiff(diff: number | null): string {
  if (diff === null || Number.isNaN(diff)) return '—';
  const rounded = Number(diff.toFixed(2));
  if (rounded === 0) return 'E';
  return rounded > 0 ? `+${rounded.toFixed(2)}` : rounded.toFixed(2);
}

interface ScoreTierConfig {
  id: 'eagles' | 'birdies' | 'pars';
  label: string;
  deltaTag: string;
  icon: IconComponent;
  total: number;
  byPar: Record<TrackedPar, number>;
  cardUnlockedClass: string;
  cardLockedClass: string;
  discUnlockedClass: string;
  discLockedClass: string;
  tagUnlockedClass: string;
  tagLockedClass: string;
  labelClass: string;
  pillActiveClass: string;
}

/**
 * Suivi inspiré du Google Sheet "Suivi golf" — Option 1 (Médaillons Podium + Espérance par Par) :
 * 1. 3 grandes cartes médaillons pour Eagles (-2), Birdies (-1) et Pars (E) avec ventilation P3 / P4 / P5.
 * 2. Espérance de nombre de coups sur Par 3, Par 4 et Par 5 (moyenne + écart au par + répartition).
 */
export function HolePerformanceCard({ performance, seasonLabel }: HolePerformanceCardProps) {
  const { totalHoles, totals, byPar } = performance;

  const pctParOrBetter =
    totalHoles > 0 ? ((totals.parsOrBetter / totalHoles) * 100).toFixed(1) : '0.0';

  const scoreTiers: ScoreTierConfig[] = [
    {
      id: 'eagles',
      label: 'Eagles',
      deltaTag: '-2',
      icon: APP_ICONS.eagle,
      total: totals.eagles,
      byPar: { 3: byPar[3].eagles, 4: byPar[4].eagles, 5: byPar[5].eagles },
      cardUnlockedClass:
        'border-amber-300/90 bg-gradient-to-b from-amber-50/90 to-white shadow-xs',
      cardLockedClass: 'border-dashed border-amber-200/90 bg-amber-50/25',
      discUnlockedClass:
        'bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white ring-4 ring-amber-200/80 shadow-md shadow-amber-500/30',
      discLockedClass:
        'border-2 border-dashed border-amber-300 bg-amber-50/80 text-amber-400',
      tagUnlockedClass: 'bg-amber-600 text-white',
      tagLockedClass: 'bg-amber-200 text-amber-800',
      labelClass: 'text-amber-700',
      pillActiveClass: 'bg-amber-100 text-amber-900 ring-1 ring-amber-200/90 font-extrabold',
    },
    {
      id: 'birdies',
      label: 'Birdies',
      deltaTag: '-1',
      icon: APP_ICONS.birdie,
      total: totals.birdies,
      byPar: { 3: byPar[3].birdies, 4: byPar[4].birdies, 5: byPar[5].birdies },
      cardUnlockedClass:
        'border-emerald-300/90 bg-gradient-to-b from-emerald-50/90 to-white shadow-xs',
      cardLockedClass: 'border-dashed border-emerald-200/90 bg-emerald-50/25',
      discUnlockedClass:
        'bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 text-white ring-4 ring-emerald-200/80 shadow-md shadow-emerald-500/30',
      discLockedClass:
        'border-2 border-dashed border-emerald-300 bg-emerald-50/80 text-emerald-400',
      tagUnlockedClass: 'bg-emerald-700 text-white',
      tagLockedClass: 'bg-emerald-200 text-emerald-800',
      labelClass: 'text-emerald-700',
      pillActiveClass: 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200/90 font-extrabold',
    },
    {
      id: 'pars',
      label: 'Pars',
      deltaTag: 'E',
      icon: APP_ICONS.par,
      total: totals.pars,
      byPar: { 3: byPar[3].pars, 4: byPar[4].pars, 5: byPar[5].pars },
      cardUnlockedClass:
        'border-sky-300/90 bg-gradient-to-b from-sky-50/90 to-white shadow-xs',
      cardLockedClass: 'border-dashed border-sky-200/90 bg-sky-50/25',
      discUnlockedClass:
        'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 text-white ring-4 ring-sky-200/80 shadow-md shadow-sky-500/30',
      discLockedClass:
        'border-2 border-dashed border-sky-300 bg-sky-50/80 text-sky-400',
      tagUnlockedClass: 'bg-sky-700 text-white',
      tagLockedClass: 'bg-sky-200 text-sky-800',
      labelClass: 'text-sky-700',
      pillActiveClass: 'bg-sky-100 text-sky-800 ring-1 ring-sky-200/90 font-extrabold',
    },
  ];

  return (
    <div className="fun-card space-y-5 rounded-3xl p-4 sm:p-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <HolePerfIcon className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Eagles, Birdies, Pars &amp; espérance
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {totalHoles > 0
              ? `Calculé sur ${totalHoles} trou${totalHoles > 1 ? 's' : ''} joué${totalHoles > 1 ? 's' : ''} (${seasonLabel})`
              : `Aucun trou enregistré (${seasonLabel})`}
          </p>
        </div>

        {totalHoles > 0 && (
          <span className="score-mono inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200">
            {totals.parsOrBetter} Par+ ({pctParOrBetter} %)
          </span>
        )}
      </div>

      {totalHoles === 0 ? (
        <p className="rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
          Enregistre une première carte trou par trou pour voir tes Eagles, Birdies, Pars et ton
          espérance de coups sur Par 3, Par 4 et Par 5.
        </p>
      ) : (
        <>
          {/* 1. Mise en avant Eagle • Birdie • Par en 3 grandes cartes médaillons */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {scoreTiers.map((tier) => {
              const unlocked = tier.total > 0;
              const Icon = tier.icon;

              return (
                <div
                  key={tier.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition sm:flex-col sm:justify-center sm:p-4 sm:text-center ${
                    unlocked ? tier.cardUnlockedClass : tier.cardLockedClass
                  }`}
                >
                  {/* Médaillon + pastille -2 / -1 / E */}
                  <div className="flex min-w-0 items-center gap-3 sm:flex-col sm:gap-2">
                    <div className="relative inline-flex shrink-0">
                      <span
                        className={`flex h-13 w-13 items-center justify-center rounded-full sm:h-14 sm:w-14 ${
                          unlocked ? tier.discUnlockedClass : tier.discLockedClass
                        }`}
                      >
                        <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                      </span>
                      <span
                        className={`score-mono absolute -right-1.5 -top-1 inline-flex min-w-[24px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold shadow-xs ring-2 ring-white ${
                          unlocked ? tier.tagUnlockedClass : tier.tagLockedClass
                        }`}
                      >
                        {tier.deltaTag}
                      </span>
                    </div>

                    <div className="min-w-0 sm:flex sm:flex-col sm:items-center">
                      <p
                        className={`font-display text-xs font-extrabold uppercase tracking-wider ${
                          unlocked ? tier.labelClass : 'text-slate-400'
                        }`}
                      >
                        {tier.label}
                      </p>

                      {/* Compteur Desktop/Tablette centré sous le titre */}
                      <p
                        className={`score-mono mt-0.5 hidden text-3xl font-extrabold leading-tight sm:block ${
                          unlocked ? 'text-[var(--color-ink)]' : 'text-slate-300'
                        }`}
                      >
                        {tier.total}
                      </p>

                      {/* Ventilation Par 3 / Par 4 / Par 5 */}
                      <div className="mt-1.5 flex flex-wrap gap-1 sm:mt-2.5 sm:justify-center">
                        {PAR_LIST.map((par) => {
                          const qty = tier.byPar[par];
                          return (
                            <span
                              key={par}
                              className={`score-mono rounded-full px-2 py-0.5 text-[11px] ${
                                qty > 0
                                  ? tier.pillActiveClass
                                  : 'bg-[var(--color-linen)] font-semibold text-slate-400'
                              }`}
                            >
                              P{par}: {qty}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Compteur Mobile aligné à droite */}
                  <p
                    className={`score-mono shrink-0 text-3xl font-extrabold leading-none sm:hidden ${
                      unlocked ? 'text-[var(--color-ink)]' : 'text-slate-300'
                    }`}
                  >
                    {tier.total}
                  </p>
                </div>
              );
            })}
          </div>

          {/* 2. Espérance de nombre de coups sur Par 3, Par 4 et Par 5 */}
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Espérance de nombre de coups par Par
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {PAR_LIST.map((par) => {
                const row = byPar[par];
                const hasData = row.holesPlayed > 0 && row.expectedStrokes !== null;
                const diff = row.expectedToPar;
                const diffBadgeClass =
                  diff === null
                    ? 'bg-slate-100 text-slate-500'
                    : diff <= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : diff <= 1.2
                        ? 'bg-sky-100 text-sky-800'
                        : diff <= 2.2
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-rose-100 text-rose-700';

                const parsOrBetter = row.eagles + row.birdies + row.pars;
                const pctParPlus =
                  row.holesPlayed > 0 ? Math.round((parsOrBetter / row.holesPlayed) * 100) : 0;
                const pctBogey =
                  row.holesPlayed > 0 ? Math.round((row.bogeys / row.holesPlayed) * 100) : 0;
                const pctDouble = Math.max(0, 100 - pctParPlus - pctBogey);

                return (
                  <div
                    key={par}
                    className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/65 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--color-ink)]">
                        Par {par}
                      </span>
                      <span
                        className={`score-mono rounded-full px-2 py-0.5 text-[11px] font-extrabold ${diffBadgeClass}`}
                      >
                        {formatExpectedDiff(diff)}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <p className="score-mono text-2xl font-extrabold text-[var(--color-ink)]">
                        {hasData ? formatDecimal(row.expectedStrokes, 2) : '—'}
                        {hasData && (
                          <span className="ml-1 font-sans text-xs font-semibold text-[var(--color-muted)]">
                            coups
                          </span>
                        )}
                      </p>
                      <span className="score-mono text-[11px] font-bold text-[var(--color-muted)]">
                        {row.holesPlayed} trou{row.holesPlayed > 1 ? 's' : ''}
                      </span>
                    </div>

                    {hasData && (
                      <div className="mt-2.5 space-y-1">
                        <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-200">
                          <div
                            style={{ width: `${pctParPlus}%` }}
                            className="bg-emerald-500"
                            title={`Par ou mieux : ${pctParPlus} %`}
                          />
                          <div
                            style={{ width: `${pctBogey}%` }}
                            className="bg-amber-400"
                            title={`Bogey : ${pctBogey} %`}
                          />
                          <div
                            style={{ width: `${pctDouble}%` }}
                            className="bg-rose-400"
                            title={`Double+ : ${pctDouble} %`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-bold text-[var(--color-muted)]">
                          <span className="text-emerald-700">{pctParPlus}% Par+</span>
                          <span>{pctBogey}% Bogey</span>
                          <span className="text-rose-600">{pctDouble}% 2+</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
