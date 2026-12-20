import type { ClubDistances, ClubKey } from './database.types';

export interface ClubSpec {
  key: ClubKey;
  label: string;
  shortLabel: string;
  family: 'wood' | 'hybrid' | 'iron' | 'wedge';
  /** Hauteur relative de la trajectoire parabolique (0.35 = tendue, 0.92 = haute) */
  arcHeight: number;
  placeholder: number;
}

export const CLUB_CATALOG: ClubSpec[] = [
  { key: 'driver', label: 'Driver', shortLabel: 'DR', family: 'wood', arcHeight: 0.48, placeholder: 235 },
  { key: 'wood_3', label: 'Bois 3', shortLabel: 'B3', family: 'wood', arcHeight: 0.54, placeholder: 210 },
  { key: 'hybrid', label: 'Hybride', shortLabel: 'HY', family: 'hybrid', arcHeight: 0.6, placeholder: 190 },
  { key: 'iron_6', label: 'Fer 6', shortLabel: 'F6', family: 'iron', arcHeight: 0.66, placeholder: 165 },
  { key: 'iron_7', label: 'Fer 7', shortLabel: 'F7', family: 'iron', arcHeight: 0.72, placeholder: 150 },
  { key: 'iron_8', label: 'Fer 8', shortLabel: 'F8', family: 'iron', arcHeight: 0.78, placeholder: 138 },
  { key: 'iron_9', label: 'Fer 9', shortLabel: 'F9', family: 'iron', arcHeight: 0.84, placeholder: 125 },
  { key: 'pw', label: 'PW', shortLabel: 'PW', family: 'wedge', arcHeight: 0.9, placeholder: 110 },
  { key: 'sw', label: 'SW', shortLabel: 'SW', family: 'wedge', arcHeight: 0.95, placeholder: 85 },
];

export const CLUB_KEYS: ClubKey[] = CLUB_CATALOG.map((c) => c.key);

export interface ClubRange {
  min: number;
  target: number;
  max: number;
}

/**
 * Calcule la plage ±10 % autour de la distance cible d'un club (arrondie à l'entier).
 */
export function computeClubRange(distance: number): ClubRange {
  const target = Math.round(distance);
  return {
    min: Math.round(target * 0.9),
    target,
    max: Math.round(target * 1.1),
  };
}

/**
 * Nettoie et borne les distances saisies (clés autorisées uniquement, entiers 10..400 verges).
 */
export function sanitizeClubDistances(
  raw: Record<string, unknown> | ClubDistances | null | undefined
): ClubDistances {
  if (!raw || typeof raw !== 'object') return {};
  const allowed = new Set<string>(CLUB_KEYS);
  const cleaned: ClubDistances = {};

  for (const [k, v] of Object.entries(raw)) {
    if (!allowed.has(k)) continue;
    const num = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(num)) continue;
    const rounded = Math.round(num);
    if (rounded >= 10 && rounded <= 400) {
      cleaned[k as ClubKey] = rounded;
    }
  }
  return cleaned;
}
