import type { CourseReview } from './database.types';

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
  { key: 'course_quality_rating', label: 'Qualité du golf' },
  { key: 'greens_quality_rating', label: 'Qualité des greens' },
  { key: 'beer_rating', label: "Bière d'après-game" },
  { key: 'location_rating', label: 'Lieu & cadre' },
  { key: 'value_rating', label: 'Rapport qualité / tarif' },
  { key: 'accessibility_rating', label: 'Accessibilité' },
  { key: 'difficulty_rating', label: 'Difficulté' },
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
