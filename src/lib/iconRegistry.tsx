import {
  Activity,
  Award,
  BarChart3,
  Beer,
  Camera,
  CircleDot,
  Crosshair,
  Crown,
  Download,
  Flag,
  Flame,
  Ghost,
  Layers,
  MapPin,
  Medal,
  Mountain,
  Navigation,
  Rocket,
  Ruler,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Target,
  Trees,
  TrendingDown,
  Trophy,
  User,
  UserCog,
  Users,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import type { BadgeCode, BadgePolarity } from './database.types';

/**
 * Type commun compatible avec les icônes lucide-react et nos icônes SVG personnalisées.
 */
export type IconComponent = ComponentType<
  SVGProps<SVGSVGElement> & { strokeWidth?: number | string }
>;

export interface BadgeVisualConfig {
  icon: IconComponent;
  /** Classes Tailwind du médaillon rond lorsqu'il est débloqué / actif */
  discClass: string;
  /** Classes Tailwind de la pastille de décompte flottante (façon MisterProno) */
  pillClass: string;
}

/**
 * Icône drapeau de golf planté dans son trou.
 * Utilisée par défaut pour Match Play (Trou par Trou) et le drapeau cible des distances de club.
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

/**
 * Icône Aigle ailes déployées pour les Eagles (-2).
 */
export function EagleScoreIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path
        d="M2 9c3.5-1 6.5.5 10 4 3.5-3.5 6.5-5 10-4-1.5 3.2-4.2 5.4-7.5 6.2L12 18l-2.5-2.8C6.2 14.4 3.5 12.2 2 9Z"
        fill="currentColor"
        fillOpacity={0.18}
      />
      <path d="M9.5 15.2 8 20l4-1.5L16 20l-1.5-4.8" />
      <path d="M10.5 7.5 12 6l1.5 1.5" />
    </svg>
  );
}

/**
 * Icône Oiseau en plein vol pour les Birdies (-1).
 */
export function BirdieScoreIcon(props: SVGProps<SVGSVGElement>) {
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
      <path d="M16 7h.01" />
      <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" />
      <path d="m20 7 2 .5-2 .5" />
      <path d="M10 18v3" />
      <path d="M14 17.75V21" />
      <path d="M7 18a6 6 0 0 0 3.84-10.61" />
    </svg>
  );
}

/**
 * Icône Balle de golf posée sur son tee pour les Pars (E).
 */
export function GolfBallTeeIcon(props: SVGProps<SVGSVGElement>) {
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
      <circle cx="12" cy="8.5" r="4.5" fill="currentColor" fillOpacity={0.18} />
      <path d="M10.5 7.5h.01" />
      <path d="M13 7h.01" />
      <path d="M12.2 9.5h.01" />
      <path d="M9.5 14h5" />
      <path d="M12 14v7" />
      <path d="M9 21h6" />
    </svg>
  );
}

/**
 * ============================================================================
 * SOURCE UNIQUE DE VÉRITÉ DES ICÔNES MÉTIER TEE2BEER
 * ============================================================================
 * Modifier une icône ici met automatiquement à jour TOUT le site
 * (Navigation, Parties, Parcours, Palmarès, Profil, Badges, Duels et Sac).
 */
export const APP_ICONS = {
  // Modes de jeu & KPIs
  strokePlay: Crown,
  matchPlay: GolfFlagHoleIcon,
  duels: Swords,

  // Scores par trou (Eagle / Birdie / Par)
  eagle: EagleScoreIcon,
  birdie: BirdieScoreIcon,
  par: GolfBallTeeIcon,

  // Navigation principale & sections
  navRounds: Flag,
  navCourses: MapPin,
  navScan: Camera,
  navStats: Trophy,
  navProfile: User,
  accountSettings: UserCog,
  groups: Users,
  installApp: Download,
  smartphone: Smartphone,

  // Widgets & notes
  awards: Award,
  medal: Medal,
  clubs: Ruler,
  holePerformance: BarChart3,
  beer: Beer,
  star: Star,
  navigation: Navigation,

  // Familles de badges & fallbacks
  bonusFallback: Sparkles,
  malusFallback: ShieldAlert,
  chaosCategory: Flame,
  highlightCategory: Sparkles,
} as const satisfies Record<string, IconComponent>;

const AUTO_BONUS_PALETTE = {
  discClass:
    'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 ring-emerald-200 shadow-md shadow-emerald-500/30',
  pillClass: 'bg-slate-900 text-emerald-200 ring-white',
} as const;

const AUTO_MALUS_PALETTE = {
  discClass:
    'bg-gradient-to-br from-rose-500 via-rose-600 to-red-700 ring-rose-200 shadow-md shadow-rose-500/30',
  pillClass: 'bg-slate-900 text-rose-200 ring-white',
} as const;

/**
 * ============================================================================
 * SOURCE UNIQUE DE VÉRITÉ DES 20 BADGES (ICÔNE + PALETTE DU MÉDAILLON)
 * ============================================================================
 * Les badges liés aux modes de jeu réutilisent directement APP_ICONS pour
 * garantir une identité visuelle 100 % idempotente partout dans l'application.
 */
export const BADGE_VISUALS: Record<BadgeCode, BadgeVisualConfig> = {
  // --- Coups d'éclat (manuels) ---
  longest_drive: {
    icon: Rocket,
    discClass:
      'bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 ring-amber-200 shadow-md shadow-amber-500/30',
    pillClass: 'bg-slate-900 text-amber-300 ring-white',
  },
  best_iron_7: {
    icon: Sparkles,
    discClass:
      'bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-500 ring-yellow-200 shadow-md shadow-amber-500/30',
    pillClass: 'bg-slate-900 text-yellow-300 ring-white',
  },
  best_approach: {
    icon: Target,
    discClass:
      'bg-gradient-to-br from-emerald-400 via-teal-500 to-emerald-700 ring-emerald-200 shadow-md shadow-emerald-500/30',
    pillClass: 'bg-slate-900 text-emerald-300 ring-white',
  },
  best_putter: {
    icon: CircleDot,
    discClass:
      'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 ring-sky-200 shadow-md shadow-sky-500/30',
    pillClass: 'bg-slate-900 text-sky-200 ring-white',
  },

  // --- Chaos & chambrage (manuels) ---
  woodcutter: {
    icon: Trees,
    discClass:
      'bg-gradient-to-br from-rose-500 via-red-600 to-amber-700 ring-rose-200 shadow-md shadow-rose-500/30',
    pillClass: 'bg-slate-900 text-rose-200 ring-white',
  },
  sandbox: {
    icon: Mountain,
    discClass:
      'bg-gradient-to-br from-orange-400 via-amber-600 to-rose-600 ring-orange-200 shadow-md shadow-orange-500/30',
    pillClass: 'bg-slate-900 text-orange-200 ring-white',
  },
  submarine: {
    icon: Waves,
    discClass:
      'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-700 ring-cyan-200 shadow-md shadow-cyan-500/30',
    pillClass: 'bg-slate-900 text-cyan-200 ring-white',
  },
  windshield_wiper: {
    icon: Wind,
    discClass:
      'bg-gradient-to-br from-fuchsia-500 via-rose-500 to-pink-600 ring-pink-200 shadow-md shadow-rose-500/30',
    pillClass: 'bg-slate-900 text-pink-200 ring-white',
  },

  // --- Trophées automatiques (Bonus) ---
  stroke_winner: {
    icon: APP_ICONS.strokePlay,
    ...AUTO_BONUS_PALETTE,
  },
  match_play_king: {
    icon: APP_ICONS.matchPlay,
    ...AUTO_BONUS_PALETTE,
  },
  remontada: {
    icon: Flame,
    ...AUTO_BONUS_PALETTE,
  },
  sniper: {
    icon: Crosshair,
    ...AUTO_BONUS_PALETTE,
  },
  metronome: {
    icon: Activity,
    ...AUTO_BONUS_PALETTE,
  },
  clubhouse_pillar: {
    icon: APP_ICONS.beer,
    ...AUTO_BONUS_PALETTE,
  },

  // --- Malus automatiques ---
  red_lantern: {
    icon: TrendingDown,
    ...AUTO_MALUS_PALETTE,
  },
  duel_victim: {
    icon: APP_ICONS.malusFallback,
    ...AUTO_MALUS_PALETTE,
  },
  house_of_cards: {
    icon: Layers,
    ...AUTO_MALUS_PALETTE,
  },
  lumberjack: {
    icon: Zap,
    ...AUTO_MALUS_PALETTE,
  },
  rollercoaster: {
    icon: Activity,
    ...AUTO_MALUS_PALETTE,
  },
  course_ghost: {
    icon: Ghost,
    ...AUTO_MALUS_PALETTE,
  },
};

/**
 * Correspondance entre les 10 catégories de titres de saison (RPC `get_season_titles`)
 * et leurs badges miroirs Bonus ↔ Malus.
 */
export const SEASON_TITLE_BADGE_MAP: Record<string, { bonus: BadgeCode; malus: BadgeCode }> = {
  stroke: { bonus: 'stroke_winner', malus: 'red_lantern' },
  match_play: { bonus: 'match_play_king', malus: 'duel_victim' },
  remontada: { bonus: 'remontada', malus: 'house_of_cards' },
  drive_wood: { bonus: 'longest_drive', malus: 'woodcutter' },
  iron_sand: { bonus: 'best_iron_7', malus: 'sandbox' },
  approach_water: { bonus: 'best_approach', malus: 'submarine' },
  putter_wiper: { bonus: 'best_putter', malus: 'windshield_wiper' },
  precision: { bonus: 'sniper', malus: 'lumberjack' },
  regularity: { bonus: 'metronome', malus: 'rollercoaster' },
  clubhouse: { bonus: 'clubhouse_pillar', malus: 'course_ghost' },
};

export function getBadgeVisual(code?: BadgeCode, polarity?: BadgePolarity): BadgeVisualConfig {
  if (code && BADGE_VISUALS[code]) {
    return BADGE_VISUALS[code];
  }
  if (polarity === 'malus') {
    return {
      icon: APP_ICONS.malusFallback,
      ...AUTO_MALUS_PALETTE,
    };
  }
  return {
    icon: APP_ICONS.strokePlay,
    ...AUTO_BONUS_PALETTE,
  };
}

export function getBadgeIcon(code?: BadgeCode, polarity?: BadgePolarity): IconComponent {
  return getBadgeVisual(code, polarity).icon;
}

export function getSeasonTitleBadgeCodes(
  categoryCode: string
): { bonus: BadgeCode; malus: BadgeCode } | null {
  return SEASON_TITLE_BADGE_MAP[categoryCode] ?? null;
}
