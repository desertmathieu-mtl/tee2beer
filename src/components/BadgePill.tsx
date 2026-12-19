import {
  Activity,
  Beer,
  Crosshair,
  Crown,
  Flame,
  Ghost,
  Layers,
  ShieldAlert,
  Swords,
  TrendingDown,
  Zap,
} from 'lucide-react';
import type { BadgeCode, BadgePolarity } from '../lib/database.types';

interface BadgePillProps {
  kind: 'bonus' | 'malus' | 'whs' | 'estimated';
  label: string;
  code?: BadgeCode;
  title?: string;
}

function getBadgeIcon(code?: BadgeCode, polarity?: BadgePolarity) {
  switch (code) {
    case 'stroke_winner':
      return Crown;
    case 'red_lantern':
      return TrendingDown;
    case 'match_play_king':
      return Swords;
    case 'duel_victim':
      return ShieldAlert;
    case 'remontada':
      return Flame;
    case 'house_of_cards':
      return Layers;
    case 'sniper':
      return Crosshair;
    case 'lumberjack':
      return Zap;
    case 'metronome':
      return Activity;
    case 'rollercoaster':
      return Activity;
    case 'clubhouse_pillar':
      return Beer;
    case 'course_ghost':
      return Ghost;
    default:
      return polarity === 'malus' ? ShieldAlert : Crown;
  }
}

export function BadgePill({ kind, label, code, title }: BadgePillProps) {
  if (kind === 'whs') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-md bg-[var(--color-fairway-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--color-fairway)]"
      >
        {label}
      </span>
    );
  }

  if (kind === 'estimated') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-md bg-[var(--color-amber-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#9e5d06]"
      >
        {label}
      </span>
    );
  }

  const Icon = getBadgeIcon(code, kind);

  if (kind === 'bonus') {
    return (
      <span
        title={title}
        className="inline-flex items-center gap-1 rounded-full border border-[var(--color-fairway)]/20 bg-[var(--color-fairway-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-fairway)]"
      >
        <Icon className="h-3 w-3 shrink-0" />
        {label}
      </span>
    );
  }

  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full border border-[var(--color-clay)]/20 bg-[var(--color-clay-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-clay)]"
    >
      <Icon className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}
