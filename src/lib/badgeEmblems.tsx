import { useId, type ReactNode } from 'react';
import type { BadgeCode, BadgePolarity } from './database.types';

export type EmblemMetal = 'green' | 'amber' | 'red';

const INK = '#11221a';

interface EmblemIds {
  clip: string;
  bg: string;
  rim: string;
  ball: string;
  gold: string;
  beer: string;
  foam: string;
  red: string;
  steel: string;
  ironDark: string;
  wood: string;
  turf: string;
  pine: string;
  sand: string;
  water: string;
  flame: string;
  cloud: string;
  vortex: string;
}

function makeIds(prefix: string): EmblemIds {
  return {
    clip: `${prefix}-clip`,
    bg: `${prefix}-bg`,
    rim: `${prefix}-rim`,
    ball: `${prefix}-ball`,
    gold: `${prefix}-gold`,
    beer: `${prefix}-beer`,
    foam: `${prefix}-foam`,
    red: `${prefix}-red`,
    steel: `${prefix}-steel`,
    ironDark: `${prefix}-iron`,
    wood: `${prefix}-wood`,
    turf: `${prefix}-turf`,
    pine: `${prefix}-pine`,
    sand: `${prefix}-sand`,
    water: `${prefix}-water`,
    flame: `${prefix}-flame`,
    cloud: `${prefix}-cloud`,
    vortex: `${prefix}-vortex`,
  };
}

function GolfBall({
  cx,
  cy,
  r,
  ballId,
}: {
  cx: number;
  cy: number;
  r: number;
  ballId: string;
}) {
  const dimple = Math.max(0.7, r * 0.12);
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${ballId})`} stroke={INK} strokeWidth="1.5" />
      <circle cx={cx - r * 0.28} cy={cy - r * 0.22} r={dimple} fill="#9fb0a8" />
      <circle cx={cx + r * 0.22} cy={cy - r * 0.26} r={dimple} fill="#9fb0a8" />
      <circle cx={cx} cy={cy + r * 0.05} r={dimple} fill="#9fb0a8" />
      <circle cx={cx - r * 0.24} cy={cy + r * 0.3} r={dimple} fill="#9fb0a8" />
      <circle cx={cx + r * 0.28} cy={cy + r * 0.25} r={dimple} fill="#9fb0a8" />
    </>
  );
}

function TurfBase({ turfId }: { turfId: string }) {
  return (
    <path
      d="M10 47 Q32 41 54 47 L56 58 L8 58 Z"
      fill={`url(#${turfId})`}
      stroke={INK}
      strokeWidth="1.5"
    />
  );
}

/**
 * Métal officiel de chaque badge (3 Métaux Club-House issus du logo Tee2Beer) :
 * - amber : Coups d'éclat manuels (Or Bière)
 * - green : Trophées automatiques (Vert Club-House)
 * - red   : Chambrage manuel & automatique (Rouge Drapeau)
 */
export const BADGE_EMBLEM_METAL: Record<BadgeCode, EmblemMetal> = {
  longest_drive: 'amber',
  best_iron_7: 'amber',
  best_approach: 'amber',
  best_putter: 'amber',
  woodcutter: 'red',
  sandbox: 'red',
  submarine: 'red',
  windshield_wiper: 'red',
  stroke_winner: 'green',
  match_play_king: 'green',
  remontada: 'green',
  sniper: 'green',
  metronome: 'green',
  clubhouse_pillar: 'green',
  red_lantern: 'red',
  duel_victim: 'red',
  house_of_cards: 'red',
  lumberjack: 'red',
  rollercoaster: 'red',
  course_ghost: 'red',
};

/**
 * Source unique des 20 illustrations couleur façon logo Tee2Beer
 * (Sélection validée : 1A, 2A, 3A, 4C, 5A, 6B, 7B, 8A, 9A, 10A, 11B, 12C, 13A, 14A, 15A, 16B, 17C, 18A, 19B, 20A).
 */
function renderEmblemArtwork(code: BadgeCode | undefined, polarity: BadgePolarity, ids: EmblemIds): ReactNode {
  switch (code) {
    // 1A — Big Bertha : Canon & balle enflammée
    case 'longest_drive':
      return (
        <>
          <TurfBase turfId={ids.turf} />
          <path
            d="M35 23 C43 16 53 16 54 22 C50 24 48 28 41 29 Z"
            fill={`url(#${ids.flame})`}
            stroke={INK}
            strokeWidth="1.3"
          />
          <path
            d="M14 38 L37 22 L42 29 L21 44 Z"
            fill={`url(#${ids.ironDark})`}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M35 21 L42 30" stroke={`url(#${ids.gold})`} strokeWidth="3" strokeLinecap="round" />
          <circle cx="25" cy="43" r="8" fill={`url(#${ids.wood})`} stroke={INK} strokeWidth="1.6" />
          <circle cx="25" cy="43" r="4.8" fill="none" stroke="#f0dfb0" strokeWidth="1.1" />
          <circle cx="25" cy="43" r="2.2" fill={`url(#${ids.gold})`} stroke={INK} strokeWidth="1.2" />
          <GolfBall cx={48} cy={21} r={5.4} ballId={ids.ball} />
        </>
      );

    // 2A — Lucky 7 : Lame Fer 7 chromée
    case 'best_iron_7':
      return (
        <>
          <path d="M20 12 L25 32" stroke={`url(#${ids.ironDark})`} strokeWidth="3.6" strokeLinecap="round" />
          <path
            d="M23 30 L27 30 C28 36 33 37 45 34 C49 33 51 37 49 43 C47 48 39 51 28 49 C22 48 20 42 23 30 Z"
            fill={`url(#${ids.steel})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M31 37 H43 L36 47"
            fill="none"
            stroke={`url(#${ids.red})`}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M31 37 H43 L36 47"
            fill="none"
            stroke={INK}
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M46 18 L48 22 L52 24 L48 26 L46 30 L44 26 L40 24 L44 22 Z"
            fill="#fff4c2"
            stroke={INK}
            strokeWidth="1"
          />
        </>
      );

    // 3A — Chirurgien : Balle collée au mât
    case 'best_approach':
      return (
        <>
          <ellipse cx="32" cy="46" rx="22" ry="9" fill={`url(#${ids.turf})`} stroke={INK} strokeWidth="1.6" />
          <ellipse cx="35" cy="45" rx="4.5" ry="2.2" fill="#0b1f16" stroke="#d0b56e" strokeWidth="1" />
          <path
            d="M12 29 Q21 15 26 42"
            fill="none"
            stroke="#fff7d6"
            strokeWidth="1.8"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
          <path d="M35 45 V16" stroke={`url(#${ids.steel})`} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M36 16 C42 15 47 17 50 18 L46 23 L50 27 C45 27 40 26 36 27 Z"
            fill={`url(#${ids.red})`}
            stroke="#f0dfb0"
            strokeWidth="1.2"
          />
          <path
            d="M36 16 C42 15 47 17 50 18 L46 23 L50 27 C45 27 40 26 36 27 Z"
            fill="none"
            stroke={INK}
            strokeWidth="1"
          />
          <GolfBall cx={26} cy={44} r={5} ballId={ids.ball} />
        </>
      );

    // 4C — Sniper : Snake Putt téléguidé
    case 'best_putter':
      return (
        <>
          <ellipse cx="32" cy="44" rx="22" ry="13" fill={`url(#${ids.turf})`} stroke={INK} strokeWidth="1.6" />
          <path
            d="M16 49 C22 41 25 49 32 41 C37 36 39 39 42 36"
            fill="none"
            stroke={INK}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M16 49 C22 41 25 49 32 41 C37 36 39 39 42 36"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <ellipse cx="43" cy="35" rx="4.5" ry="2.2" fill="#0b1f16" stroke="#f0dfb0" strokeWidth="1" />
          <path d="M43 35 V15" stroke={`url(#${ids.steel})`} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M44 15 L54 19 L44 23 Z" fill={`url(#${ids.red})`} stroke={INK} strokeWidth="1.2" />
          <GolfBall cx={17} cy={48} r={4.8} ballId={ids.ball} />
        </>
      );

    // 5A — Bûcheron : Sapin & ricochet de balle
    case 'woodcutter':
      return (
        <>
          <TurfBase turfId={ids.turf} />
          <rect x="24" y="38" width="6.5" height="12" rx="1" fill={`url(#${ids.wood})`} stroke={INK} strokeWidth="1.5" />
          <path
            d="M27 12 L15 26 H21 L13 35 H20 L12 42 H42 L34 35 H41 L33 26 H39 Z"
            fill={`url(#${ids.pine})`}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M35 28 L42 22 L40 29 L47 30 L40 33 L43 39 L36 34 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.2"
          />
          <GolfBall cx={47} cy={22} r={4.8} ballId={ids.ball} />
        </>
      );

    // 6B — Bac à sable : Seau de plage & pelle
    case 'sandbox':
      return (
        <>
          <path
            d="M8 45 Q32 35 56 45 L56 58 L8 58 Z"
            fill={`url(#${ids.sand})`}
            stroke={INK}
            strokeWidth="1.6"
          />
          <path
            d="M21 25 H41 L38 45 H24 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="20" y="23" width="22" height="4" rx="1.5" fill={`url(#${ids.red})`} stroke={INK} strokeWidth="1.5" />
          <path d="M23 23 C25 14 37 14 39 23" fill="none" stroke="#f0dfb0" strokeWidth="1.8" />
          <path d="M44 19 L49 38" stroke={`url(#${ids.wood})`} strokeWidth="3" strokeLinecap="round" />
          <path
            d="M46 37 L53 36 L52 45 C49 47 46 45 46 37 Z"
            fill={`url(#${ids.turf})`}
            stroke={INK}
            strokeWidth="1.4"
          />
          <GolfBall cx={20} cy={44} r={4.8} ballId={ids.ball} />
        </>
      );

    // 7B — Sous-marin : Balle avec masque & tuba
    case 'submarine':
      return (
        <>
          <path
            d="M8 42 Q20 36 32 42 T56 42 L56 58 L8 58 Z"
            fill={`url(#${ids.water})`}
            stroke={INK}
            strokeWidth="1.6"
          />
          <path
            d="M44 33 V17 C44 14 47 13 49 14"
            fill="none"
            stroke={INK}
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <path
            d="M44 33 V17 C44 14 47 13 49 14"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <GolfBall cx={31} cy={34} r={12} ballId={ids.ball} />
          <rect
            x="20"
            y="28"
            width="22"
            height="9"
            rx="4.2"
            fill="#59c9f0"
            stroke={`url(#${ids.red})`}
            strokeWidth="2.4"
          />
          <rect x="20" y="28" width="22" height="9" rx="4.2" fill="none" stroke={INK} strokeWidth="1.2" />
          <path d="M24 31 H30" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        </>
      );

    // 8A — Essuie-glace : Pare-brise & balai
    case 'windshield_wiper':
      return (
        <>
          <path
            d="M13 43 L19 20 Q32 15 45 20 L51 43 Q32 39 13 43 Z"
            fill={`url(#${ids.water})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M19 39 A17 17 0 0 1 45 39 L32 42 Z" fill="#dff6ff" opacity="0.72" />
          <path
            d="M20 28 A16 16 0 0 1 44 28"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="2"
            strokeDasharray="3 2.5"
          />
          <path d="M32 44 L43 22" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M38 19 L46 27" stroke={`url(#${ids.gold})`} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="32" cy="44" r="3" fill={`url(#${ids.gold})`} stroke={INK} strokeWidth="1.4" />
          <GolfBall cx={21} cy={31} r={4.2} ballId={ids.ball} />
        </>
      );

    // 9A — Stroke Play : Couronne royale & rubis
    case 'stroke_winner':
      return (
        <>
          <path
            d="M15 43 L13 23 L24 31 L32 17 L40 31 L51 23 L49 43 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <rect x="16" y="40" width="32" height="6" rx="2" fill={`url(#${ids.red})`} stroke={INK} strokeWidth="1.5" />
          <circle cx="32" cy="17" r="3" fill={`url(#${ids.ball})`} stroke={INK} strokeWidth="1.3" />
          <circle cx="13" cy="23" r="2.2" fill="#fff0b3" stroke={INK} strokeWidth="1.2" />
          <circle cx="51" cy="23" r="2.2" fill="#fff0b3" stroke={INK} strokeWidth="1.2" />
          <circle cx="32" cy="34" r="2.8" fill={`url(#${ids.red})`} stroke={INK} strokeWidth="1.2" />
        </>
      );

    // 10A — Match Play : Drapeau du logo dans le trou
    case 'match_play_king':
      return (
        <>
          <ellipse cx="32" cy="46" rx="20" ry="8" fill={`url(#${ids.turf})`} stroke={INK} strokeWidth="1.6" />
          <ellipse cx="30" cy="46" rx="5.2" ry="2.4" fill="#0b1f16" stroke="#f0dfb0" strokeWidth="1.1" />
          <path d="M30 46 L27 14" stroke={`url(#${ids.steel})`} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="27" cy="14" r="2" fill={`url(#${ids.gold})`} stroke={INK} strokeWidth="1.1" />
          <path
            d="M28 15 C36 13 42 15 48 18 L44 24 L49 29 C42 29 35 27 29 29 Z"
            fill={`url(#${ids.red})`}
            stroke="#f0dfb0"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M28 15 C36 13 42 15 48 18 L44 24 L49 29 C42 29 35 27 29 29 Z"
            fill="none"
            stroke={INK}
            strokeWidth="0.9"
          />
          <GolfBall cx={42} cy={46} r={4.6} ballId={ids.ball} />
        </>
      );

    // 11B — Remontada : Flèche de remontée & couronne
    case 'remontada':
      return (
        <>
          <path
            d="M13 38 L22 45 L33 34 L46 18"
            fill="none"
            stroke={INK}
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13 38 L22 45 L33 34 L46 18"
            fill="none"
            stroke={`url(#${ids.flame})`}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M38 17 H48 V27"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15 24 L14 16 L20 20 L24 14 L28 20 L34 16 L33 24 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.3"
          />
        </>
      );

    // 12C — Machine à par : Balle sur tee & Ruban PAR
    case 'sniper':
      return (
        <>
          <path
            d="M27 36 H37 L34 40 L33 50 H31 L30 40 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.5"
          />
          <GolfBall cx={32} cy={27} r={9.5} ballId={ids.ball} />
          <rect
            x="16"
            y="40"
            width="32"
            height="10"
            rx="3"
            fill={`url(#${ids.red})`}
            stroke="#f0dfb0"
            strokeWidth="1.3"
          />
          <text
            x="32"
            y="47.4"
            textAnchor="middle"
            fontFamily="Outfit, Plus Jakarta Sans, system-ui, sans-serif"
            fontSize="8.2"
            fontWeight="900"
            fill="#fff7d6"
            letterSpacing="0.8"
          >
            PAR
          </text>
        </>
      );

    // 13A — Métronome : Métronome bois & laiton
    case 'metronome':
      return (
        <>
          <path
            d="M26 14 H38 L46 49 H18 Z"
            fill={`url(#${ids.wood})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M29 19 H35 L38 43 H26 Z" fill={`url(#${ids.foam})`} stroke={INK} strokeWidth="1.2" />
          <path d="M29 25 H35 M28.5 30 H35.5 M28 35 H36" stroke="#8f6c28" strokeWidth="1.1" />
          <path d="M32 43 L44 18" stroke={`url(#${ids.gold})`} strokeWidth="2.6" strokeLinecap="round" />
          <rect
            x="37"
            y="23"
            width="6"
            height="5"
            rx="1"
            transform="rotate(24 40 25)"
            fill={`url(#${ids.red})`}
            stroke={INK}
            strokeWidth="1.2"
          />
          <rect x="17" y="45" width="30" height="5" rx="1.5" fill={`url(#${ids.gold})`} stroke={INK} strokeWidth="1.4" />
        </>
      );

    // 14A — Pilier de club-house : Chope Tee2Beer (mini-logo)
    case 'clubhouse_pillar':
      return (
        <>
          <path
            d="M40 27 H46 C49 27 49 41 46 41 H40"
            fill="none"
            stroke={`url(#${ids.steel})`}
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <path
            d="M40 27 H46 C49 27 49 41 46 41 H40"
            fill="none"
            stroke={INK}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect
            x="19"
            y="23"
            width="22"
            height="25"
            rx="3.5"
            fill={`url(#${ids.beer})`}
            stroke={INK}
            strokeWidth="1.7"
          />
          <path
            d="M24 27 V44 M30 27 V44 M36 27 V44"
            stroke="#f7d683"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            d="M17 24 C16 18 22 15 26 18 C29 14 36 14 38 18 C43 17 45 21 42 25 C38 26 36 29 33 27 C30 30 26 26 23 29 C20 29 18 27 17 24 Z"
            fill={`url(#${ids.foam})`}
            stroke={INK}
            strokeWidth="1.5"
          />
          <GolfBall cx={28} cy={46} r={5.2} ballId={ids.ball} />
        </>
      );

    // 15A — Cuillère en bois : Cuillère en bois & ruban or
    case 'red_lantern':
      return (
        <>
          <path d="M17 48 L36 29" stroke={INK} strokeWidth="7.2" strokeLinecap="round" />
          <path d="M17 48 L36 29" stroke={`url(#${ids.wood})`} strokeWidth="4.4" strokeLinecap="round" />
          <ellipse
            cx="42"
            cy="23"
            rx="9"
            ry="11.5"
            transform="rotate(45 42 23)"
            fill={`url(#${ids.wood})`}
            stroke={INK}
            strokeWidth="1.7"
          />
          <ellipse
            cx="42"
            cy="23"
            rx="5.5"
            ry="7.8"
            transform="rotate(45 42 23)"
            fill="#6e3e14"
            opacity="0.65"
          />
          <circle cx="27" cy="38" r="3.4" fill={`url(#${ids.gold})`} stroke={INK} strokeWidth="1.3" />
        </>
      );

    // 16B — Jour sans : Nuage d'orage sur la balle
    case 'duel_victim':
      return (
        <>
          <path
            d="M18 33 C14 33 12 29 14 25 C15 21 20 20 23 22 C25 16 34 15 38 20 C43 19 49 23 48 28 C51 30 49 34 45 34 H18 Z"
            fill={`url(#${ids.cloud})`}
            stroke={INK}
            strokeWidth="1.6"
          />
          <path
            d="M33 31 L27 40 H32 L29 48 L39 37 H34 L37 31 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M20 38 L18 43 M44 38 L42 43" stroke="#7dd3fc" strokeWidth="2.2" strokeLinecap="round" />
          <GolfBall cx={44} cy={47} r={4.4} ballId={ids.ball} />
        </>
      );

    // 17C — Fébrile : Lip-out tremblant au bord
    case 'house_of_cards':
      return (
        <>
          <ellipse cx="32" cy="44" rx="20" ry="10" fill={`url(#${ids.turf})`} stroke={INK} strokeWidth="1.6" />
          <ellipse cx="36" cy="43" rx="6" ry="3" fill="#0b1f16" stroke="#f0dfb0" strokeWidth="1.1" />
          <path
            d="M20 42 C24 32 36 33 43 24"
            fill="none"
            stroke="#fff0b3"
            strokeWidth="2"
            strokeDasharray="3 2.5"
          />
          <GolfBall cx={44} cy={23} r={5.6} ballId={ids.ball} />
          <path
            d="M36 16 C39 14 43 14 46 16"
            fill="none"
            stroke="#fff0b3"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      );

    // 18A — Trou noir : Vortex cosmique & balle aspirée
    case 'lumberjack':
      return (
        <>
          <circle cx="32" cy="32" r="22" fill={`url(#${ids.vortex})`} />
          <ellipse
            cx="32"
            cy="32"
            rx="19"
            ry="7.5"
            transform="rotate(-22 32 32)"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="2.6"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="14"
            ry="5"
            transform="rotate(-22 32 32)"
            fill="none"
            stroke="#fff0b3"
            strokeWidth="1.2"
            opacity="0.85"
          />
          <circle cx="32" cy="32" r="8.5" fill="#070a12" stroke="#f0dfb0" strokeWidth="1.2" />
          <GolfBall cx={45} cy={22} r={4.6} ballId={ids.ball} />
        </>
      );

    // 19B — Yo-Yo : Montagnes russes & boucle
    case 'rollercoaster':
      return (
        <>
          <path d="M18 38 V50 M32 24 V50 M46 42 V50" stroke="#f0dfb0" strokeWidth="1.6" opacity="0.7" />
          <path
            d="M10 42 C16 42 18 22 25 22 C31 22 33 44 39 44 C44 44 46 27 54 24"
            fill="none"
            stroke={INK}
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <path
            d="M10 42 C16 42 18 22 25 22 C31 22 33 44 39 44 C44 44 46 27 54 24"
            fill="none"
            stroke={`url(#${ids.gold})`}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <GolfBall cx={25} cy={19} r={5} ballId={ids.ball} />
        </>
      );

    // 20A — Fantôme du parcours : Fantôme à visière de golf
    case 'course_ghost':
      return (
        <>
          <path
            d="M19 47 V30 C19 20 25 15 32 15 C39 15 45 20 45 30 V47 L40 43 L36 47 L32 43 L28 47 L24 43 Z"
            fill={`url(#${ids.foam})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M21 23 C25 19 39 19 43 23 L48 25 C41 26 26 26 20 24 Z"
            fill="#095c44"
            stroke={INK}
            strokeWidth="1.4"
          />
          <circle cx="27.5" cy="30" r="2.2" fill={INK} />
          <circle cx="36.5" cy="30" r="2.2" fill={INK} />
          <ellipse cx="32" cy="35" rx="2.5" ry="2" fill="#c2332c" />
        </>
      );

    // Fallbacks si un code est absent
    default:
      return polarity === 'malus' ? (
        <>
          <path
            d="M32 15 L49 45 H15 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M32 25 V35" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="40.5" r="2" fill={INK} />
        </>
      ) : (
        <>
          <path
            d="M32 14 L36.8 24.5 L48.2 26 L39.8 34 L42 45.4 L32 39.8 L22 45.4 L24.2 34 L15.8 26 L27.2 24.5 Z"
            fill={`url(#${ids.gold})`}
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </>
      );
  }
}

function getBgStops(metal: EmblemMetal): [string, string, string] {
  if (metal === 'amber') return ['#eab654', '#c97f21', '#7c470c'];
  if (metal === 'red') return ['#d4423b', '#a82721', '#5e1310'];
  return ['#138462', '#095c44', '#052f22'];
}

export interface BadgeEmblemSvgProps {
  code?: BadgeCode;
  polarity?: BadgePolarity;
  className?: string;
  size?: number;
  /** Préfixe d'ID optionnel (utile hors React DOM / export Canvas via renderToStaticMarkup) */
  idPrefix?: string;
}

/**
 * Emblème illustré 100 % autonome (style sceau du logo Tee2Beer) :
 * - Double anneau laiton + contour sombre
 * - Fond radial 3 Métaux (Vert Club-House / Or Bière / Rouge Drapeau)
 * - Illustration en couleurs avec dégradés & reflets (compatible DOM + Canvas 2D)
 */
export function BadgeEmblemSvg({
  code,
  polarity = 'bonus',
  className = 'h-full w-full',
  size,
  idPrefix,
}: BadgeEmblemSvgProps) {
  const reactId = useId();
  const safePrefix = (idPrefix ?? `t2b-${reactId}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const ids = makeIds(safePrefix);
  const metal: EmblemMetal = code
    ? BADGE_EMBLEM_METAL[code]
    : polarity === 'malus'
      ? 'red'
      : 'green';
  const [bg0, bg1, bg2] = getBgStops(metal);

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={ids.clip}>
          <circle cx="32" cy="32" r="24.5" />
        </clipPath>
        <radialGradient id={ids.bg} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={bg0} />
          <stop offset="60%" stopColor={bg1} />
          <stop offset="100%" stopColor={bg2} />
        </radialGradient>
        <linearGradient id={ids.rim} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f7ecc4" />
          <stop offset="45%" stopColor="#d0b56e" />
          <stop offset="100%" stopColor="#94742d" />
        </linearGradient>
        <radialGradient id={ids.ball} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="68%" stopColor="#eef2ef" />
          <stop offset="100%" stopColor="#bcc8c2" />
        </radialGradient>
        <linearGradient id={ids.gold} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff0b3" />
          <stop offset="50%" stopColor="#e2a944" />
          <stop offset="100%" stopColor="#9e6314" />
        </linearGradient>
        <linearGradient id={ids.beer} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f2c04e" />
          <stop offset="55%" stopColor="#d18a2a" />
          <stop offset="100%" stopColor="#9c560d" />
        </linearGradient>
        <linearGradient id={ids.foam} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fffef9" />
          <stop offset="100%" stopColor="#e8dfc0" />
        </linearGradient>
        <linearGradient id={ids.red} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e34d44" />
          <stop offset="60%" stopColor="#c2332c" />
          <stop offset="100%" stopColor="#7d1b16" />
        </linearGradient>
        <linearGradient id={ids.steel} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f3f7f9" />
          <stop offset="50%" stopColor="#b4c4cc" />
          <stop offset="100%" stopColor="#60737d" />
        </linearGradient>
        <linearGradient id={ids.ironDark} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#5a6c75" />
          <stop offset="50%" stopColor="#2c3a42" />
          <stop offset="100%" stopColor="#141d22" />
        </linearGradient>
        <linearGradient id={ids.wood} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#cf9254" />
          <stop offset="55%" stopColor="#9b5f29" />
          <stop offset="100%" stopColor="#5e3410" />
        </linearGradient>
        <linearGradient id={ids.turf} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#76b051" />
          <stop offset="100%" stopColor="#3c6e2f" />
        </linearGradient>
        <linearGradient id={ids.pine} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4e9e54" />
          <stop offset="60%" stopColor="#266e38" />
          <stop offset="100%" stopColor="#144522" />
        </linearGradient>
        <linearGradient id={ids.sand} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f7e4b4" />
          <stop offset="65%" stopColor="#dfb96d" />
          <stop offset="100%" stopColor="#b88d3e" />
        </linearGradient>
        <linearGradient id={ids.water} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#62c3e8" />
          <stop offset="55%" stopColor="#277ea6" />
          <stop offset="100%" stopColor="#134561" />
        </linearGradient>
        <linearGradient id={ids.flame} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#c2332c" />
          <stop offset="48%" stopColor="#e87e24" />
          <stop offset="100%" stopColor="#fff099" />
        </linearGradient>
        <linearGradient id={ids.cloud} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e3ebf0" />
          <stop offset="100%" stopColor="#8fa3b0" />
        </linearGradient>
        <radialGradient id={ids.vortex} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#05080f" />
          <stop offset="48%" stopColor="#151026" />
          <stop offset="76%" stopColor="#d18a2a" />
          <stop offset="100%" stopColor="#fff0a6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Contour extérieur sombre */}
      <circle cx="32" cy="32" r="31" fill={INK} />
      {/* Anneau laiton principal */}
      <circle cx="32" cy="32" r="29.4" fill={`url(#${ids.rim})`} />
      {/* Liseré sombre interne */}
      <circle cx="32" cy="32" r="26.8" fill={INK} />
      {/* Disque coloré du métal */}
      <circle cx="32" cy="32" r="25.2" fill={`url(#${ids.bg})`} />
      {/* Fin filet laiton intérieur */}
      <circle
        cx="32"
        cy="32"
        r="23.6"
        fill="none"
        stroke="#f0dfb0"
        strokeOpacity="0.38"
        strokeWidth="0.9"
      />
      {/* Illustration en couleurs */}
      <g clipPath={`url(#${ids.clip})`}>{renderEmblemArtwork(code, polarity, ids)}</g>
      {/* Reflet verre subtil en haut */}
      <path
        d="M14 21 C20 11, 44 11, 50 21 C42 15, 22 15, 14 21 Z"
        fill="#ffffff"
        opacity="0.16"
      />
    </svg>
  );
}
