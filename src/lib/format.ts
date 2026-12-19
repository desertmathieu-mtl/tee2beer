import type { BadgeCode, BadgePolarity, CourseReview } from './database.types';

export function formatDateFr(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('fr-CA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatRelativePar(totalStrokes: number, parTotal: number): string {
  const diff = totalStrokes - parTotal;
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(digits);
}

export function formatPriceCad(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${Math.round(value)} $`;
}

export type ScoreKind = 'eagle' | 'birdie' | 'par' | 'bogey' | 'double';

export function classifyHoleScore(strokes: number, par: number): ScoreKind {
  const diff = strokes - par;
  if (diff <= -2) return 'eagle';
  if (diff === -1) return 'birdie';
  if (diff === 0) return 'par';
  if (diff === 1) return 'bogey';
  return 'double';
}

export const REVIEW_CRITERIA = [
  { key: 'course_quality', label: 'Qualité du golf' },
  { key: 'greens_quality', label: 'Qualité des greens' },
  { key: 'beer_rating', label: "Bière d'après-game" },
  { key: 'location_rating', label: 'Lieu & cadre' },
  { key: 'value_rating', label: 'Rapport qualité / tarif' },
  { key: 'accessibility', label: 'Accessibilité' },
  { key: 'difficulty', label: 'Difficulté' },
  { key: 'practice_rating', label: 'Practice & accueil' },
] as const;

export type ReviewCriterionKey = (typeof REVIEW_CRITERIA)[number]['key'];

export function computeReviewOverall(review: CourseReview): number | null {
  const values = REVIEW_CRITERIA.map((c) => review[c.key]).filter(
    (v): v is number => typeof v === 'number' && !Number.isNaN(v)
  );
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export const BADGE_META: Record<
  BadgeCode,
  { label: string; shortLabel: string; polarity: BadgePolarity; description: string }
> = {
  remontada: {
    label: 'Remontada',
    shortLabel: 'Remontada',
    polarity: 'bonus',
    description: 'Victoire après avoir été mené de ≥ 5 coups',
  },
  house_of_cards: {
    label: 'Château de carte',
    shortLabel: 'Château',
    polarity: 'malus',
    description: 'Avance de ≥ 5 coups perdue en cours de partie',
  },
  sniper: {
    label: 'Sniper',
    shortLabel: 'Sniper',
    polarity: 'bonus',
    description: 'Plus grand nombre de pars, birdies ou eagles',
  },
  lumberjack: {
    label: 'Bûcheron',
    shortLabel: 'Bûcheron',
    polarity: 'malus',
    description: 'Plus grand nombre de gros scores (double+)',
  },
  metronome: {
    label: 'Métronome',
    shortLabel: 'Métronome',
    polarity: 'bonus',
    description: 'Écart-type le plus régulier trou par trou',
  },
  rollercoaster: {
    label: 'Montagnes russes',
    shortLabel: 'Grand Huit',
    polarity: 'malus',
    description: 'Plus forte volatilité entre meilleur et pire trou',
  },
  stroke_winner: {
    label: 'Stroke Play',
    shortLabel: 'Stroke',
    polarity: 'bonus',
    description: 'Score brut total le plus bas de la partie',
  },
  red_lantern: {
    label: 'Lanterne rouge',
    shortLabel: 'Lanterne',
    polarity: 'malus',
    description: 'Score brut total le plus élevé de la partie',
  },
  match_play_king: {
    label: 'Roi Match Play',
    shortLabel: 'Trous',
    polarity: 'bonus',
    description: 'Plus grand nombre de trous gagnés seul',
  },
  duel_victim: {
    label: 'Victime des duels',
    shortLabel: 'Victime',
    polarity: 'malus',
    description: 'Moins de trous gagnés seul sur la partie',
  },
  clubhouse_pillar: {
    label: 'Pilier Clubhouse',
    shortLabel: 'Clubhouse',
    polarity: 'bonus',
    description: 'Meilleure participation et avis bière',
  },
  course_ghost: {
    label: 'Fantôme',
    shortLabel: 'Fantôme',
    polarity: 'malus',
    description: 'Plus faible présence sur la saison',
  },
};
