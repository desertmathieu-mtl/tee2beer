import type { BadgeCode, BadgePolarity } from '../lib/database.types';
import { BadgeEmblemSvg } from '../lib/badgeEmblems';
import { getBadgeVisual } from '../lib/iconRegistry';

export type BadgeMedallionSize = 'xs' | 'sm' | 'md' | 'lg';

interface BadgeMedallionProps {
  code?: BadgeCode;
  polarity?: BadgePolarity;
  unlocked?: boolean;
  /** Si fourni et > 0, affiche la pastille de décompte flottante façon MisterProno */
  count?: number;
  size?: BadgeMedallionSize;
  interactiveHover?: boolean;
  className?: string;
}

const SIZE_STYLES: Record<BadgeMedallionSize, { disc: string; pill: string }> = {
  xs: {
    disc: 'h-7 w-7',
    pill: '-right-1 -top-1 min-h-[16px] min-w-[16px] px-1 text-[9px]',
  },
  sm: {
    disc: 'h-10 w-10',
    pill: '-right-1 -top-1 min-h-[20px] min-w-[20px] px-1 text-[10px]',
  },
  md: {
    disc: 'h-13 w-13 sm:h-15 sm:w-15',
    pill: '-right-1 -top-1 min-h-[22px] min-w-[22px] px-1.5 text-[10px]',
  },
  lg: {
    disc: 'h-16 w-16 sm:h-[70px] sm:w-[70px]',
    pill: '-right-1 -top-1 min-h-[24px] min-w-[24px] px-1.5 text-[11px]',
  },
};

/**
 * Médaillon illustré façon sceau du logo Tee2Beer (ou grisé si verrouillé) partagé entre
 * Parties, Profil, Palmarès et Scan. Toutes les illustrations proviennent de `badgeEmblems.tsx`.
 */
export function BadgeMedallion({
  code,
  polarity,
  unlocked = true,
  count,
  size = 'md',
  interactiveHover = false,
  className = '',
}: BadgeMedallionProps) {
  const visual = getBadgeVisual(code, polarity);
  const styles = SIZE_STYLES[size];
  const showCountPill = unlocked && typeof count === 'number' && count > 0;

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <span
        className={`flex items-center justify-center overflow-hidden rounded-full transition-transform duration-200 ${styles.disc} ${
          interactiveHover ? 'group-hover:scale-105' : ''
        } ${
          unlocked
            ? 'shadow-md shadow-[#06231b]/30'
            : 'border-2 border-dashed border-slate-300 bg-slate-100 p-0.5 opacity-55 grayscale'
        }`}
      >
        <BadgeEmblemSvg
          code={code}
          polarity={polarity}
          className={`h-full w-full ${unlocked ? '' : 'opacity-80'}`}
        />
      </span>

      {showCountPill && (
        <span
          className={`score-mono absolute inline-flex items-center justify-center rounded-full font-extrabold shadow-sm ring-2 ${styles.pill} ${visual.pillClass}`}
        >
          {count > 1 ? `×${count}` : '1'}
        </span>
      )}
    </div>
  );
}
