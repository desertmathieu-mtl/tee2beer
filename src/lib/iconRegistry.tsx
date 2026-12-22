import {
  Award,
  BarChart3,
  Beer,
  Camera,
  Crown,
  Download,
  Flag,
  Flame,
  Ghost,
  MapPin,
  Medal,
  Navigation,
  Ruler,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  Trophy,
  User,
  UserCog,
  Users,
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
  /** Classes Tailwind du médaillon rond lorsqu'il est débloqué / actif (Style 2 — 3 Métaux Club-House) */
  discClass: string;
  /** Classes Tailwind de la pastille de décompte flottante (façon MisterProno) */
  pillClass: string;
  /** Dégradé Canvas 2D (carte WhatsApp) miroir exact du médaillon */
  canvasColors: [string, string];
  /** Couleur de l'anneau métallique sur Canvas 2D */
  canvasRing: string;
  /** Couleur de l'icône SVG sur Canvas 2D */
  canvasIconColor: string;
}

type SvgIconProps = SVGProps<SVGSVGElement>;

const BASE_SVG_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.95,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
};

/* ============================================================================
 * ICÔNES SVG PERSONNALISÉES — MODES DE JEU, SCORES & 16 BADGES SUR MESURE
 * ============================================================================ */

/** 10A — Drapeau de golf planté dans son trou (Match Play & cible distances de club). */
export function GolfFlagHoleIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} strokeWidth={2} {...props}>
      <path d="M11 19V3.5" />
      <path d="M11 4l8 3.2L11 10.5" fill="currentColor" fillOpacity={0.22} />
      <ellipse cx="11" cy="19.2" rx="6.5" ry="2.3" />
      <ellipse cx="11" cy="19.2" rx="2.4" ry="0.95" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Aigle ailes déployées pour les Eagles (-2). */
export function EagleScoreIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} strokeWidth={1.9} {...props}>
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

/** Oiseau en plein vol pour les Birdies (-1). */
export function BirdieScoreIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} strokeWidth={2} {...props}>
      <path d="M16 7h.01" />
      <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" />
      <path d="m20 7 2 .5-2 .5" />
      <path d="M10 18v3" />
      <path d="M14 17.75V21" />
      <path d="M7 18a6 6 0 0 0 3.84-10.61" />
    </svg>
  );
}

/** Balle de golf posée sur son tee pour les Pars (E). */
export function GolfBallTeeIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} strokeWidth={2} {...props}>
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

/** 1C — Big Bertha : Canon & boulet. */
export function CannonDriveIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M4 13 15 7l2.5 4.2-10 6.3Z" fill="currentColor" fillOpacity={0.22} />
      <circle cx="8" cy="17.5" r="3" />
      <circle cx="19.8" cy="7.5" r="1.8" fill="currentColor" stroke="none" />
      <path d="M18 4.5l1-1.5M21 10.5l1.5.5" />
    </svg>
  );
}

/** 2B — Lucky 7 : Lame de Fer 7. */
export function IronSevenIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M7 3v10.5" />
      <path
        d="M7 13.5 18.5 11c1.1-.2 2 .6 2 1.8v2.7c0 1.4-1 2.6-2.4 2.9L9.5 20c-1.5.3-2.5-.9-2.5-2.4v-4.1Z"
        fill="currentColor"
        fillOpacity={0.22}
      />
      <path d="M12.5 14h3.5l-2 3.5" strokeWidth={1.8} />
    </svg>
  );
}

/** 3A — Chirurgien : Balle collée au mât. */
export function ApproachPinIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M11 18V3.5" />
      <path d="M11 4l7.5 2.8L11 9.8" fill="currentColor" fillOpacity={0.24} />
      <ellipse cx="12" cy="18.8" rx="7.5" ry="2.6" />
      <circle cx="11" cy="18.8" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="18.3" r="1.7" fill="currentColor" />
      <path d="M4 11c2.5-3.5 7-3.5 10.5 4" strokeDasharray="2 2.2" />
    </svg>
  );
}

/** 4A — Sniper (Putter) : Putter → trou direct. */
export function PutterHoleIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M5 4v13" />
      <rect x="4" y="16.5" width="5.5" height="3" rx="1" fill="currentColor" fillOpacity={0.25} />
      <path d="M11 18h4.5" strokeDasharray="1.8 2" />
      <ellipse cx="18.5" cy="18.5" rx="3" ry="1.4" fill="currentColor" fillOpacity={0.3} />
      <circle cx="13" cy="15.5" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** 5B — Bûcheron : Sapin + ricochet de balle. */
export function TreeRicochetIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M10 3 5 11h3l-3.5 6h11L12 11h3L10 3Z" fill="currentColor" fillOpacity={0.2} />
      <path d="M10 17v4" />
      <path d="M20 7l-4.5 4.5 4.5 4.5" strokeDasharray="2 1.8" />
      <circle cx="20" cy="16" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** 6B — Bac à sable : Râteau de bunker. */
export function BunkerRakeIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M18 4 9.5 13.5" strokeWidth={2.1} />
      <path d="M5.5 10.5l8 7" strokeWidth={2.1} />
      <path d="M5.5 10.5 3.8 12.4M8.2 12.8 6.5 14.7M10.8 15.2 9.1 17.1M13.5 17.5l-1.7 1.9" />
      <path d="M4 20.5c3-1.2 6-1.2 9 0 2.5 1 5 .8 7-.3" />
    </svg>
  );
}

/** 7A — Sous-marin : Périscope hors de l'eau. */
export function PeriscopeIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M12 16V6.5a2 2 0 0 1 2-2h3.5" strokeWidth={2.2} />
      <rect x="16.5" y="3" width="3" height="3" rx="0.8" fill="currentColor" fillOpacity={0.3} />
      <path d="M3 16.5c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0" />
      <path d="M3 20c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0" />
    </svg>
  );
}

/** 8A — Essuie-glace : Essuie-glace de pare-brise. */
export function WindshieldWiperIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M3 16a9.5 9.5 0 0 1 18 0" strokeDasharray="2.5 2.5" />
      <path d="M12 19 17.5 8" strokeWidth={2.4} />
      <circle cx="12" cy="19" r="1.8" fill="currentColor" />
      <path d="M5 10.5 3.5 13l2.6.8M19 10.5 20.5 13l-2.6.8" />
    </svg>
  );
}

/** 11B — Remontada : Phénix qui renaît. */
export function PhoenixComebackIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path
        d="M3 10c3-2 6 0 9 3 3-3 6-5 9-3-1.5 4-4.5 6.5-9 7.5C7.5 16.5 4.5 14 3 10Z"
        fill="currentColor"
        fillOpacity={0.24}
      />
      <path d="M12 4c1 1.8 1.5 3.2 0 5-1.5-1.8-1-3.2 0-5ZM9 17.5 7.5 21M15 17.5 16.5 21M12 17.5V21" />
    </svg>
  );
}

/** 12A — Pars & mieux (Sniper auto) : Flèche dans le mille. */
export function BullseyeArrowIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <circle cx="11" cy="13" r="7.5" />
      <circle cx="11" cy="13" r="3.8" fill="currentColor" fillOpacity={0.22} />
      <path d="M11 13 20 4" strokeWidth={2.2} />
      <path d="M17 4h3v3" />
    </svg>
  );
}

/** 13A — Métronome : Vrai métronome mécanique. */
export function MetronomeIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M6 20 10 4h4l4 16H6Z" fill="currentColor" fillOpacity={0.22} />
      <path d="M12 17 17.5 6.5" strokeWidth={2.2} />
      <circle cx="15.8" cy="9.8" r="1.6" fill="currentColor" />
      <path d="M8.5 16h7" />
    </svg>
  );
}

/** 15B — Lanterne rouge : Cuillère en bois. */
export function WoodenSpoonIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <ellipse
        cx="15.5"
        cy="8.5"
        rx="3.5"
        ry="4.8"
        transform="rotate(35 15.5 8.5)"
        fill="currentColor"
        fillOpacity={0.25}
      />
      <path d="M12.2 12.2 4.5 19.8" strokeWidth={2.4} />
    </svg>
  );
}

/** 16A — Victime des duels : Drapeau blanc (reddition). */
export function WhiteFlagIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M6 21V4" strokeWidth={2.2} />
      <path
        d="M6 5c3-1.2 5.5 1.2 8.5 0 1.8-.7 3-.5 4.5.2v8.2c-1.5-.7-2.7-.9-4.5-.2-3 1.2-5.5-1.2-8.5 0V5Z"
        fill="currentColor"
        fillOpacity={0.28}
      />
    </svg>
  );
}

/** 17A — Château de carte : Pyramide de cartes qui s'écroule. */
export function HouseOfCardsIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M3 20 6.5 12 10 20M10 20l3.5-8 3.5 8" fill="currentColor" fillOpacity={0.18} />
      <path d="M6.5 12h7" />
      <path d="M9.5 12 13 4.5l5.5 4.5" strokeWidth={2.1} />
      <path d="M18.5 12l2 2.5M19.5 6.5l2-.5" />
    </svg>
  );
}

/** 18A — Doubles+ (Gros scores) : Bombe (Trou explosion). */
export function BlowupBombIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <circle cx="10.5" cy="14" r="6.2" fill="currentColor" fillOpacity={0.26} />
      <path d="M14.5 9.5 17 7c1-1 2.2-.8 2.8.2" />
      <path d="M19 3.5v2M21.5 6h-2M17 4.5l1.2 1.2" strokeWidth={1.8} />
      <path d="M8.5 12.2a2.5 2.5 0 0 1 2.5-1.5" />
    </svg>
  );
}

/** 19B — Montagnes russes : Pics extrêmes haut/bas. */
export function RollercoasterPeaksIcon(props: SvgIconProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props}>
      <path d="M2.5 15 7 5l4.5 14L16 6l5.5 11" strokeWidth={2.2} />
      <circle cx="7" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="11.5" cy="19" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ============================================================================
 * ICÔNES ILLUSTRÉES DU MENU PRINCIPAL (1A, 2A, 3A, 4A, 5A — STYLE LOGO TEE2BEER)
 * Réutilisent les dégradés mutualisés de `<BadgeEmblemSharedDefs />` (0 <defs> dupliqués).
 * ============================================================================ */

const MENU_INK = '#11221a';

type MenuIconProps = SVGProps<SVGSVGElement> & { strokeWidth?: number | string };

/** 1A — Parties : Carte de score & crayon de golf. */
export function MenuRoundsIcon({ strokeWidth: _sw, ...props }: MenuIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <rect x="6" y="6" width="26" height="32" rx="4.5" fill="url(#t2b-sh-foam)" stroke={MENU_INK} strokeWidth="2.2" />
      <rect x="6" y="6" width="26" height="9" rx="3.5" fill="url(#t2b-sh-bg-green)" stroke={MENU_INK} strokeWidth="2" />
      <path d="M11 21 H26 M11 27 H23 M11 33 H20" stroke="#9aa8a0" strokeWidth="2" strokeLinecap="round" />
      <circle cx="13" cy="21" r="2.2" fill="#095c44" />
      <circle cx="13" cy="27" r="2.2" fill="#d18a2a" />
      <path
        d="M25 32 L38 15 L43 19 L30 36 L23 39 Z"
        fill="url(#t2b-sh-gold)"
        stroke={MENU_INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M36 17 L41 21" stroke="url(#t2b-sh-red)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** 2A — Parcours : Pin GPS Golf & drapeau rouge. */
export function MenuCoursesIcon({ strokeWidth: _sw, ...props }: MenuIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <path
        d="M24 43 C24 43 9 30.5 9 19.5 C9 11.2 15.7 5 24 5 C32.3 5 39 11.2 39 19.5 C39 30.5 24 43 24 43 Z"
        fill="url(#t2b-sh-bg-green)"
        stroke={MENU_INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="19.5" r="10.5" fill="url(#t2b-sh-foam)" stroke="url(#t2b-sh-gold)" strokeWidth="2.2" />
      <path d="M22 27 V12.5" stroke={MENU_INK} strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M22.5 13 L31 16.5 L22.5 20 Z"
        fill="url(#t2b-sh-red)"
        stroke={MENU_INK}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <ellipse cx="22" cy="27" rx="3.2" ry="1.3" fill="url(#t2b-sh-turf)" />
    </svg>
  );
}

/** 3A — Scanner : Appareil photo Club-House & étincelle IA. */
export function MenuScanIcon({ strokeWidth: _sw, ...props }: MenuIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8 16 H14 L17 11 H31 L34 16 H40 C42.2 16 44 17.8 44 20 V36 C44 38.2 42.2 40 40 40 H8 C5.8 40 4 38.2 4 36 V20 C4 17.8 5.8 16 8 16 Z"
        fill="url(#t2b-sh-foam)"
        stroke={MENU_INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="28" r="8.5" fill="url(#t2b-sh-gold)" stroke={MENU_INK} strokeWidth="2" />
      <circle cx="24" cy="28" r="5.2" fill="url(#t2b-sh-bg-green)" stroke={MENU_INK} strokeWidth="1.6" />
      <circle cx="22.2" cy="26.2" r="1.6" fill="#ffffff" opacity="0.85" />
      <path
        d="M38 7 L39.6 10.4 L43 12 L39.6 13.6 L38 17 L36.4 13.6 L33 12 L36.4 10.4 Z"
        fill="#fff0b3"
        stroke={MENU_INK}
        strokeWidth="1.2"
      />
    </svg>
  );
}

/** 4A — Palmarès : Coupe dorée & ruban rouge. */
export function MenuStatsIcon({ strokeWidth: _sw, ...props }: MenuIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14 12 H8 C8 20 11 24 16 25 M34 12 H40 C40 20 37 24 32 25"
        fill="none"
        stroke="url(#t2b-sh-gold)"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M14 9 H34 V20 C34 26.5 29.8 30.5 24 30.5 C18.2 30.5 14 26.5 14 20 Z"
        fill="url(#t2b-sh-gold)"
        stroke={MENU_INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="21" y="30" width="6" height="6" fill="url(#t2b-sh-gold)" stroke={MENU_INK} strokeWidth="1.8" />
      <rect x="14" y="36" width="20" height="6" rx="2" fill="url(#t2b-sh-red)" stroke={MENU_INK} strokeWidth="2" />
      <path
        d="M24 14 L25.6 17.5 L29.4 18 L26.6 20.5 L27.3 24.2 L24 22.4 L20.7 24.2 L21.4 20.5 L18.6 18 L22.4 17.5 Z"
        fill="#fff7d6"
        stroke={MENU_INK}
        strokeWidth="1.1"
      />
    </svg>
  );
}

/** 5A — Golfeur : Golfeur en plein swing & arc doré. */
export function MenuProfileIcon({ strokeWidth: _sw, ...props }: MenuIconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <path
        d="M11 26 C9 14 19 6 33 10"
        fill="none"
        stroke="url(#t2b-sh-gold)"
        strokeWidth="3"
        strokeDasharray="4 3"
        strokeLinecap="round"
      />
      <circle cx="24" cy="14" r="4.5" fill="url(#t2b-sh-foam)" stroke={MENU_INK} strokeWidth="2" />
      <path
        d="M20 12 C22 9.5 27 9.5 29 12 L32 13 C27 13.5 22 13.5 19.5 12.5 Z"
        fill="url(#t2b-sh-bg-green)"
        stroke={MENU_INK}
        strokeWidth="1.4"
      />
      <path
        d="M18 28 L23 20 H27 L31 28 L28 41 H25 L24 31 L20 41 H17 Z"
        fill="url(#t2b-sh-bg-green)"
        stroke={MENU_INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M28 21 L38 11" stroke="url(#t2b-sh-steel)" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse
        cx="39.5"
        cy="10"
        rx="3.4"
        ry="2.1"
        transform="rotate(-35 39.5 10)"
        fill="url(#t2b-sh-gold)"
        stroke={MENU_INK}
        strokeWidth="1.5"
      />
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

  // Icônes illustrées couleur du menu principal (Desktop & Mobile — 1A..5A)
  menuRounds: MenuRoundsIcon,
  menuCourses: MenuCoursesIcon,
  menuScan: MenuScanIcon,
  menuStats: MenuStatsIcon,
  menuProfile: MenuProfileIcon,

  // Navigation & sections (glyphes compacts pour textes, formulaires et cartes)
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

/**
 * Palettes Style 2 — « Médaille Frappée 3 Métaux » inspirées du logo Tee2Beer :
 * - Vert Club-House & or laiton : trophées automatiques positifs
 * - Or Bière & crème : coups d'éclat manuels (Big Bertha, Lucky 7, Chirurgien, Sniper)
 * - Bordeaux Drapeau & cuivre : chambrage (manuels & automatiques)
 */
const AUTO_BONUS_PALETTE = {
  discClass:
    'bg-gradient-to-br from-[#0d7657] via-[#095c44] to-[#063b2c] text-[#f7f2e1] ring-[#d0b56e] shadow-md shadow-[#063b2c]/35',
  pillClass: 'bg-slate-900 text-amber-200 ring-white',
  canvasColors: ['#0d7657', '#063b2c'] as [string, string],
  canvasRing: '#d0b56e',
  canvasIconColor: '#f7f2e1',
} as const;

const MANUAL_HIGHLIGHT_PALETTE = {
  discClass:
    'bg-gradient-to-br from-[#e2a944] via-[#d18a2a] to-[#8f5612] text-[#fcf7eb] ring-[#e6d6a3] shadow-md shadow-[#8f5612]/35',
  pillClass: 'bg-slate-900 text-amber-200 ring-white',
  canvasColors: ['#e2a944', '#8f5612'] as [string, string],
  canvasRing: '#e6d6a3',
  canvasIconColor: '#fcf7eb',
} as const;

const AUTO_MALUS_PALETTE = {
  discClass:
    'bg-gradient-to-br from-[#c2332c] via-[#98231e] to-[#6e1a16] text-[#f7f2e1] ring-[#d0b56e] shadow-md shadow-[#6e1a16]/35',
  pillClass: 'bg-slate-900 text-amber-200 ring-white',
  canvasColors: ['#c2332c', '#6e1a16'] as [string, string],
  canvasRing: '#d0b56e',
  canvasIconColor: '#f7f2e1',
} as const;

/**
 * ============================================================================
 * SOURCE UNIQUE DE VÉRITÉ DES 20 BADGES (ICÔNE + PALETTE DU MÉDAILLON)
 * ============================================================================
 * Les badges liés aux modes de jeu réutilisent directement APP_ICONS pour
 * garantir une identité visuelle 100 % idempotente partout dans l'application.
 */
export const BADGE_VISUALS: Record<BadgeCode, BadgeVisualConfig> = {
  // --- Coups d'éclat (manuels — Or Bière) ---
  longest_drive: {
    icon: CannonDriveIcon, // 1C : Canon & boulet
    ...MANUAL_HIGHLIGHT_PALETTE,
  },
  best_iron_7: {
    icon: IronSevenIcon, // 2B : Lame de Fer 7
    ...MANUAL_HIGHLIGHT_PALETTE,
  },
  best_approach: {
    icon: ApproachPinIcon, // 3A : Balle collée au mât
    ...MANUAL_HIGHLIGHT_PALETTE,
  },
  best_putter: {
    icon: PutterHoleIcon, // 4A : Putter → trou direct
    ...MANUAL_HIGHLIGHT_PALETTE,
  },

  // --- Chaos & chambrage (manuels — Bordeaux Cuivre) ---
  woodcutter: {
    icon: TreeRicochetIcon, // 5B : Sapin + ricochet de balle
    ...AUTO_MALUS_PALETTE,
  },
  sandbox: {
    icon: BunkerRakeIcon, // 6B : Râteau de bunker
    ...AUTO_MALUS_PALETTE,
  },
  submarine: {
    icon: PeriscopeIcon, // 7A : Périscope hors de l'eau
    ...AUTO_MALUS_PALETTE,
  },
  windshield_wiper: {
    icon: WindshieldWiperIcon, // 8A : Essuie-glace de pare-brise
    ...AUTO_MALUS_PALETTE,
  },

  // --- Trophées automatiques (Vert Club-House) ---
  stroke_winner: {
    icon: APP_ICONS.strokePlay, // 9A : Couronne royale
    ...AUTO_BONUS_PALETTE,
  },
  match_play_king: {
    icon: APP_ICONS.matchPlay, // 10A : Drapeau dans le trou
    ...AUTO_BONUS_PALETTE,
  },
  remontada: {
    icon: PhoenixComebackIcon, // 11B : Phénix qui renaît
    ...AUTO_BONUS_PALETTE,
  },
  sniper: {
    icon: BullseyeArrowIcon, // 12A : Flèche dans le mille
    ...AUTO_BONUS_PALETTE,
  },
  metronome: {
    icon: MetronomeIcon, // 13A : Vrai métronome
    ...AUTO_BONUS_PALETTE,
  },
  clubhouse_pillar: {
    icon: APP_ICONS.beer, // 14A : Chope moussante
    ...AUTO_BONUS_PALETTE,
  },

  // --- Chambrage automatique (Bordeaux Cuivre) ---
  red_lantern: {
    icon: WoodenSpoonIcon, // 15B : Cuillère en bois
    ...AUTO_MALUS_PALETTE,
  },
  duel_victim: {
    icon: WhiteFlagIcon, // 16A : Drapeau blanc
    ...AUTO_MALUS_PALETTE,
  },
  house_of_cards: {
    icon: HouseOfCardsIcon, // 17A : Pyramide qui s'écroule
    ...AUTO_MALUS_PALETTE,
  },
  lumberjack: {
    icon: BlowupBombIcon, // 18A : Bombe (Trou noir)
    ...AUTO_MALUS_PALETTE,
  },
  rollercoaster: {
    icon: RollercoasterPeaksIcon, // 19B : Pics extrêmes haut/bas
    ...AUTO_MALUS_PALETTE,
  },
  course_ghost: {
    icon: Ghost, // 20A : Fantôme classique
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
