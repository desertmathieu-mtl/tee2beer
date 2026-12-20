export interface DuelBarSegments {
  leftPct: number;
  tiesPct: number;
  rightPct: number;
}

/**
 * Calcule les largeurs exactes (somme = 100 %) des 3 segments d'une barre de face-à-face.
 */
export function computeDuelBarSegments(
  leftWins: number,
  ties: number,
  rightWins: number
): DuelBarSegments {
  const safeLeft = Math.max(0, leftWins);
  const safeTies = Math.max(0, ties);
  const safeRight = Math.max(0, rightWins);
  const total = safeLeft + safeTies + safeRight;
  if (total <= 0) {
    return { leftPct: 0, tiesPct: 100, rightPct: 0 };
  }
  const leftPct = Number(((safeLeft / total) * 100).toFixed(2));
  const rightPct = Number(((safeRight / total) * 100).toFixed(2));
  const tiesPct = Number(Math.max(0, 100 - leftPct - rightPct).toFixed(2));
  return { leftPct, tiesPct, rightPct };
}

interface DuelMatchupCardProps {
  leftName: string;
  rightName: string;
  leftWins: number;
  ties: number;
  rightWins: number;
  matches: number;
  onClickLeft?: () => void;
  onClickRight?: () => void;
}

/**
 * Carte de duel face-à-face unique (100 % idempotente entre Palmarès et Profil joueur).
 * Couleurs unifiées : gauche = émeraude, égalités = ardoise, droite = ambre.
 */
export function DuelMatchupCard({
  leftName,
  rightName,
  leftWins,
  ties,
  rightWins,
  matches,
  onClickLeft,
  onClickRight,
}: DuelMatchupCardProps) {
  const { leftPct, tiesPct, rightPct } = computeDuelBarSegments(leftWins, ties, rightWins);
  const totalMatches = Math.max(matches, leftWins + ties + rightWins);

  return (
    <div
      data-testid="duel-matchup-card"
      className="rounded-2xl border border-[var(--color-hairline)] bg-[var(--color-linen)]/70 p-3.5"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--color-ink)]">
        {onClickLeft ? (
          <button
            type="button"
            onClick={onClickLeft}
            className="min-h-[36px] min-w-0 flex-1 truncate text-left underline decoration-emerald-400/70 underline-offset-2 transition hover:text-emerald-700"
          >
            {leftName}
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-left text-emerald-800">{leftName}</span>
        )}

        <span
          className="score-mono shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold shadow-2xs ring-1 ring-slate-200/80"
          aria-label={`${leftName} ${leftWins}, égalités ${ties}, ${rightName} ${rightWins}`}
        >
          <span className="text-emerald-700">{leftWins}</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="text-slate-600">{ties}</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="text-amber-600">{rightWins}</span>
        </span>

        {onClickRight ? (
          <button
            type="button"
            onClick={onClickRight}
            className="min-h-[36px] min-w-0 flex-1 truncate text-right underline decoration-amber-400/80 underline-offset-2 transition hover:text-amber-700"
          >
            {rightName}
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate text-right text-[var(--color-ink)]">
            {rightName}
          </span>
        )}
      </div>

      <div
        className="mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-slate-200"
        role="img"
        aria-label={`Répartition des duels : ${leftName} ${leftWins}, égalités ${ties}, ${rightName} ${rightWins}`}
      >
        {leftPct > 0 && (
          <div style={{ width: `${leftPct}%` }} className="bg-emerald-500 transition-all" />
        )}
        {tiesPct > 0 && (
          <div style={{ width: `${tiesPct}%` }} className="bg-slate-300 transition-all" />
        )}
        {rightPct > 0 && (
          <div style={{ width: `${rightPct}%` }} className="bg-amber-400 transition-all" />
        )}
      </div>

      <p className="mt-1.5 text-center text-[11px] font-medium text-[var(--color-muted)]">
        {totalMatches} {totalMatches > 1 ? 'confrontations' : 'confrontation'}
      </p>
    </div>
  );
}
