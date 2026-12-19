import { classifyHoleScore } from '../lib/format';

interface ScoreCellProps {
  strokes: number | null | undefined;
  par: number;
  size?: 'sm' | 'md';
}

/**
 * Notation golf traditionnelle avec chiffres tabulaires :
 * - Eagle ou mieux : double cercle ambre
 * - Birdie : cercle vert fairway
 * - Par : chiffre épuré
 * - Bogey : carré discret
 * - Double bogey+ : double carré terracotta
 */
export function ScoreCell({ strokes, par, size = 'md' }: ScoreCellProps) {
  if (strokes === null || strokes === undefined) {
    return <span className="score-mono text-xs text-[var(--color-muted)]/50">—</span>;
  }

  const kind = classifyHoleScore(strokes, par);
  const dim = size === 'sm' ? 'h-6 w-6 text-xs' : 'h-7 w-7 text-[13px]';

  if (kind === 'eagle') {
    return (
      <span
        title="Eagle ou mieux"
        className={`score-mono inline-flex items-center justify-center rounded-full bg-[var(--color-amber)] font-bold text-white ring-2 ring-[var(--color-amber)]/35 ring-offset-1 ${dim}`}
      >
        {strokes}
      </span>
    );
  }

  if (kind === 'birdie') {
    return (
      <span
        title="Birdie"
        className={`score-mono inline-flex items-center justify-center rounded-full border-2 border-[var(--color-fairway)] bg-[var(--color-fairway-soft)] font-bold text-[var(--color-fairway)] ${dim}`}
      >
        {strokes}
      </span>
    );
  }

  if (kind === 'par') {
    return (
      <span
        title="Par"
        className={`score-mono inline-flex items-center justify-center font-semibold text-[var(--color-ink)] ${dim}`}
      >
        {strokes}
      </span>
    );
  }

  if (kind === 'bogey') {
    return (
      <span
        title="Bogey"
        className={`score-mono inline-flex items-center justify-center rounded-[5px] border border-[var(--color-muted)]/45 bg-[var(--color-linen)] font-semibold text-[var(--color-ink)] ${dim}`}
      >
        {strokes}
      </span>
    );
  }

  return (
    <span
      title="Double bogey ou plus"
      className={`score-mono inline-flex items-center justify-center rounded-[5px] border-2 border-[var(--color-clay)]/70 bg-[var(--color-clay-soft)] font-bold text-[var(--color-clay)] ${dim}`}
    >
      {strokes}
    </span>
  );
}
