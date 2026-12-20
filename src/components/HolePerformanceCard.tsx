import type { PlayerHolePerformance, TrackedPar } from '../lib/holeStats';
import { formatDecimal } from '../lib/format';
import { APP_ICONS } from '../lib/iconRegistry';

const HolePerfIcon = APP_ICONS.holePerformance;
const SparklesIcon = APP_ICONS.bonusFallback;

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

/**
 * Suivi inspiré du Google Sheet "Suivi golf" :
 * 1. Espérance de nombre de coups sur Par 3, Par 4 et Par 5 (moyenne + écart au par + répartition).
 * 2. Compteurs d'Eagles, Birdies et Pars ventilés sur Par 3, Par 4, Par 5 et Total.
 */
export function HolePerformanceCard({ performance, seasonLabel }: HolePerformanceCardProps) {
  const { totalHoles, totals, byPar } = performance;

  return (
    <div className="fun-card space-y-5 rounded-3xl p-4 sm:p-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <HolePerfIcon className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">
              Eagles, Birdies, Pars &amp; espérance par Par
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {totalHoles > 0
              ? `Calculé sur ${totalHoles} trou${totalHoles > 1 ? 's' : ''} joué${totalHoles > 1 ? 's' : ''} (${seasonLabel})`
              : `Aucun trou enregistré (${seasonLabel})`}
          </p>
        </div>

        {/* Synthèse rapide Eagle / Birdie / Par */}
        {totalHoles > 0 && (
          <div className="score-mono flex flex-wrap items-center gap-1.5 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-amber-900 ring-1 ring-amber-200">
              <SparklesIcon className="h-3.5 w-3.5 text-amber-600" />
              {totals.eagles} Eagle{totals.eagles > 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-200">
              {totals.birdies} Birdie{totals.birdies > 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-sky-800 ring-1 ring-sky-200">
              {totals.pars} Par{totals.pars > 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

      {totalHoles === 0 ? (
        <p className="rounded-2xl bg-[var(--color-linen)] p-5 text-center text-xs text-[var(--color-muted)]">
          Enregistre une première carte trou par trou pour voir tes Eagles, Birdies, Pars et ton
          espérance de coups sur Par 3, Par 4 et Par 5.
        </p>
      ) : (
        <>
          {/* 1. Espérance de nombre de coups sur Par 3, Par 4 et Par 5 */}
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Espérance de nombre de coups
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

          {/* 2. Détail Eagles, Birdies et Pars sur Par 3, Par 4 et Par 5 */}
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
              Suivi Eagle • Birdie • Par
            </p>
            <div className="overflow-hidden rounded-2xl border border-[var(--color-hairline)]">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-hairline)] bg-[var(--color-linen)] text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="px-2.5 py-2.5 text-left sm:px-3.5">Type</th>
                    <th className="px-2 py-2.5 text-center text-amber-800 sm:px-3">Eagle</th>
                    <th className="px-2 py-2.5 text-center text-emerald-800 sm:px-3">Birdie</th>
                    <th className="px-2 py-2.5 text-center text-sky-800 sm:px-3">Par</th>
                    <th className="px-2.5 py-2.5 text-right sm:px-3.5">Espér.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-hairline)]/70 bg-white">
                  {PAR_LIST.map((par) => {
                    const row = byPar[par];
                    return (
                      <tr key={par} className="hover:bg-[var(--color-linen)]/40">
                        <td className="px-2.5 py-2.5 font-extrabold text-[var(--color-ink)] sm:px-3.5">
                          <span>Par {par}</span>
                          <span className="score-mono ml-1.5 text-[10px] font-semibold text-[var(--color-muted)]">
                            ({row.holesPlayed})
                          </span>
                        </td>
                        <td className="score-mono px-2 py-2.5 text-center sm:px-3">
                          <span
                            className={`inline-flex min-w-[26px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${
                              row.eagles > 0
                                ? 'bg-amber-100 text-amber-900'
                                : 'text-slate-300'
                            }`}
                          >
                            {row.eagles}
                          </span>
                        </td>
                        <td className="score-mono px-2 py-2.5 text-center sm:px-3">
                          <span
                            className={`inline-flex min-w-[26px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${
                              row.birdies > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'text-slate-300'
                            }`}
                          >
                            {row.birdies}
                          </span>
                        </td>
                        <td className="score-mono px-2 py-2.5 text-center sm:px-3">
                          <span
                            className={`inline-flex min-w-[26px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-extrabold ${
                              row.pars > 0 ? 'bg-sky-100 text-sky-800' : 'text-slate-300'
                            }`}
                          >
                            {row.pars}
                          </span>
                        </td>
                        <td className="score-mono px-2.5 py-2.5 text-right font-extrabold text-[var(--color-ink)] sm:px-3.5">
                          {row.expectedStrokes !== null
                            ? formatDecimal(row.expectedStrokes, 2)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--color-hairline)] bg-emerald-50/60 font-extrabold">
                    <td className="px-2.5 py-2.5 text-[var(--color-ink)] sm:px-3.5">
                      Total{' '}
                      <span className="score-mono text-[10px] font-bold text-[var(--color-muted)]">
                        ({totalHoles})
                      </span>
                    </td>
                    <td className="score-mono px-2 py-2.5 text-center text-amber-900 sm:px-3">
                      {totals.eagles}
                    </td>
                    <td className="score-mono px-2 py-2.5 text-center text-emerald-800 sm:px-3">
                      {totals.birdies}
                    </td>
                    <td className="score-mono px-2 py-2.5 text-center text-sky-800 sm:px-3">
                      {totals.pars}
                    </td>
                    <td className="score-mono px-2.5 py-2.5 text-right text-emerald-800 sm:px-3.5">
                      {totals.parsOrBetter} Par+
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
