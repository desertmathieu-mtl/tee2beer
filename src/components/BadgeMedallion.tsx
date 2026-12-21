import type { BadgeCode, BadgePolarity } from '../lib/database.types';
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

const SIZE_STYLES: Record<
  BadgeMedallionSize,
  { disc: string; icon: string; ring: string; pill: string }
> = {
  xs: {
    disc: 'h-6 w-6',
    icon: 'h-3.5 w-3.5',
    ring: 'ring-1',
    pill: '-right-1 -top-1 min-h-[16px] min-w-[16px] px-1 text-[9px]',
  },
  sm: {
    disc: 'h-10 w-10',
    icon: 'h-5 w-5',
    ring: 'ring-2',
    pill: '-right-1 -top-1 min-h-[20px] min-w-[20px] px-1 text-[10px]',
  },
  md: {
    disc: 'h-12 w-12 sm:h-14 sm:w-14',
    icon: 'h-5 w-5 sm:h-6 sm:w-6',
    ring: 'ring-2',
    pill: '-right-1 -top-1 min-h-[22px] min-w-[22px] px-1.5 text-[10px]',
  },
  lg: {
    disc: 'h-16 w-16 sm:h-[68px] sm:w-[68px]',
    icon: 'h-7 w-7',
    ring: 'ring-[3px]',
    pill: '-right-1 -top-1 min-h-[24px] min-w-[24px] px-1.5 text-[11px]',
  },
};

/**
 * Médaillon rond coloré (ou grisé si verrouillé) partagé entre la vitrine Profil
 * et la page Palmarès (Titres de saison & Compteur de badges).
 * Toutes les icônes et palettes proviennent exclusivement de `iconRegistry.tsx`.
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
  const Icon = visual.icon;
  const styles = SIZE_STYLES[size];
  const showCountPill = unlocked && typeof count === 'number' && count > 0;

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <span
        className={`flex items-center justify-center rounded-full transition-transform duration-200 ${styles.disc} ${
          interactiveHover ? 'group-hover:scale-105' : ''
        } ${
          unlocked
            ? `${visual.discClass} text-white ${styles.ring}`
            : 'border-2 border-dashed border-slate-300 bg-slate-100 text-slate-400 opacity-75 grayscale'
        }`}
      >
        <Icon className={`${styles.icon} ${unlocked ? 'drop-shadow-2xs' : 'opacity-70'}`} />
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
