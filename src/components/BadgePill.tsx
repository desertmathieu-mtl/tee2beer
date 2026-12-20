import {
  Activity,
  Beer,
  CircleDot,
  Crosshair,
  Crown,
  Flame,
  Ghost,
  Layers,
  Mountain,
  Rocket,
  ShieldAlert,
  Sparkles,
  Target,
  Trees,
  TrendingDown,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type { SVGProps } from 'react';
import type { BadgeCode, BadgePolarity } from '../lib/database.types';

/**
 * Icône drapeau de golf planté dans son trou (utilisée pour Match Play & graphique distances).
 */
export function GolfFlagHoleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* Mât du drapeau */}
      <path d="M11 19V3.5" />
      {/* Fanion de golf */}
      <path d="M11 4l8 3.2L11 10.5" fill="currentColor" fillOpacity={0.22} />
      {/* Contour du green / collerette du trou */}
      <ellipse cx="11" cy="19.2" rx="6.5" ry="2.3" />
      {/* Trou au pied du mât */}
      <ellipse cx="11" cy="19.2" rx="2.4" ry="0.95" fill="currentColor" stroke="none" />
    </svg>
  );
}

interface BadgePillProps {
  kind: 'bonus' | 'malus' | 'whs' | 'estimated';
  label: string;
  code?: BadgeCode;
  title?: string;
}

export function getBadgeIcon(code?: BadgeCode, polarity?: BadgePolarity) {
  switch (code) {
    case 'stroke_winner':
      return Crown;
    case 'red_lantern':
      return TrendingDown;
    case 'match_play_king':
      return GolfFlagHoleIcon;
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
    // Manuels — Chaos / chambrage
    case 'woodcutter':
      return Trees;
    case 'sandbox':
      return Mountain;
    case 'submarine':
      return Waves;
    case 'windshield_wiper':
      return Wind;
    // Manuels — Coups d'éclat
    case 'longest_drive':
      return Rocket;
    case 'best_iron_7':
      return Sparkles;
    case 'best_approach':
      return Target;
    case 'best_putter':
      return CircleDot;
    default:
      return polarity === 'malus' ? ShieldAlert : Crown;
  }
}

export function BadgePill({ kind, label, code, title }: BadgePillProps) {
  if (kind === 'whs') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-emerald-800"
      >
        {label}
      </span>
    );
  }

  if (kind === 'estimated') {
    return (
      <span
        title={title}
        className="inline-flex items-center rounded-lg bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800"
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
        className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-2xs"
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        {label}
      </span>
    );
  }

  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full border border-rose-300/80 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 shadow-2xs"
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-rose-500" />
      {label}
    </span>
  );
}
