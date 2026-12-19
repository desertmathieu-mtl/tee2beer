import { Crown, Flame, Layers, Swords } from 'lucide-react';

interface BadgePillProps {
  kind: 'stroke' | 'match' | 'remontada' | 'house_of_cards' | 'whs' | 'estimated';
  label: string;
}

export function BadgePill({ kind, label }: BadgePillProps) {
  switch (kind) {
    case 'stroke':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-fairway-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-fairway)]">
          <Crown className="h-3 w-3 shrink-0" />
          {label}
        </span>
      );
    case 'match':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#e9eff6] px-2.5 py-0.5 text-[11px] font-semibold text-[#1e4b7a]">
          <Swords className="h-3 w-3 shrink-0" />
          {label}
        </span>
      );
    case 'remontada':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[#9e5d06]">
          <Flame className="h-3 w-3 shrink-0" />
          {label}
        </span>
      );
    case 'house_of_cards':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-clay-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-clay)]">
          <Layers className="h-3 w-3 shrink-0" />
          {label}
        </span>
      );
    case 'whs':
      return (
        <span className="inline-flex items-center rounded-md bg-[var(--color-fairway-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--color-fairway)]">
          {label}
        </span>
      );
    case 'estimated':
      return (
        <span className="inline-flex items-center rounded-md bg-[var(--color-amber-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#9e5d06]">
          {label}
        </span>
      );
  }
}
