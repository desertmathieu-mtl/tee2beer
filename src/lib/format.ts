import type { BadgeCode, BadgePolarity, CourseReview, ManualBadgeCode } from './database.types';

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

const COURSE_STOP_WORDS = new Set([
  'golf',
  'club',
  'parcours',
  'de',
  'du',
  'des',
  'le',
  'la',
  'les',
  'et',
  'au',
  'aux',
  'd',
  'l',
]);

function normalizeCourseTokens(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !COURSE_STOP_WORDS.has(token));
}

/**
 * Associe un nom de parcours lu par OCR à un parcours existant en base.
 * Ignore les mots génériques ("golf", "club", "de"…) pour éviter les faux positifs.
 * Retourne l'ID du parcours reconnu, ou null si inconnu en base.
 */
export function matchScannedCourse(
  rawName: string | null | undefined,
  courses: Array<{ id: string; name: string }>
): string | null {
  if (!rawName || !rawName.trim() || courses.length === 0) return null;

  const rawNorm = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // 1. Correspondance exacte (sans accents)
  for (const c of courses) {
    const cNorm = c.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (cNorm === rawNorm) return c.id;
  }

  // 2. Recoupement de mots-clés significatifs (hors "golf", "club", etc.)
  const rawTokens = normalizeCourseTokens(rawName);
  if (rawTokens.length === 0) return null;

  let bestId: string | null = null;
  let bestScore = 0;

  for (const c of courses) {
    const cTokens = normalizeCourseTokens(c.name);
    if (cTokens.length === 0) continue;

    let overlap = 0;
    for (const rt of rawTokens) {
      if (cTokens.some((ct) => ct === rt || (ct.length >= 4 && rt.length >= 4 && (ct.includes(rt) || rt.includes(ct))))) {
        overlap += 1;
      }
    }

    if (overlap === 0) continue;
    const ratio = overlap / Math.min(rawTokens.length, cTokens.length);
    if (ratio >= 0.6 && ratio > bestScore) {
      bestScore = ratio;
      bestId = c.id;
    }
  }

  return bestId;
}

export interface BadgeMetaItem {
  label: string;
  shortLabel: string;
  polarity: BadgePolarity;
  description: string;
  source: 'auto' | 'manual';
  category?: 'chaos' | 'highlight';
}

export const MANUAL_MATCH_BADGES: Array<{
  code: ManualBadgeCode;
  label: string;
  shortLabel: string;
  polarity: BadgePolarity;
  category: 'chaos' | 'highlight';
  description: string;
}> = [
  // Chaos / chambrage
  {
    code: 'woodcutter',
    label: 'Bûcheron',
    shortLabel: 'Bûcheron',
    polarity: 'malus',
    category: 'chaos',
    description: 'Abonné aux arbres, troncs et sous-bois',
  },
  {
    code: 'sandbox',
    label: 'Bac à sable',
    shortLabel: 'Bac à sable',
    polarity: 'malus',
    category: 'chaos',
    description: 'Abonné aux bunkers toute la partie',
  },
  {
    code: 'submarine',
    label: 'Sous-marin',
    shortLabel: 'Sous-marin',
    polarity: 'malus',
    category: 'chaos',
    description: "Pluie de balles envoyées à l'eau",
  },
  {
    code: 'windshield_wiper',
    label: 'Essuie-glace',
    shortLabel: 'Essuie-glace',
    polarity: 'malus',
    category: 'chaos',
    description: 'Trajectoires gauche-droite sur tout le parcours',
  },
  // Coups d'éclat
  {
    code: 'longest_drive',
    label: 'Big Bertha',
    shortLabel: 'Big Bertha',
    polarity: 'bonus',
    category: 'highlight',
    description: 'Le plus long coup au driver de la partie',
  },
  {
    code: 'best_iron_7',
    label: 'Lucky 7',
    shortLabel: 'Lucky 7',
    polarity: 'bonus',
    category: 'highlight',
    description: 'Coup magnifique au fer 7',
  },
  {
    code: 'best_approach',
    label: 'Chirurgien',
    shortLabel: 'Chirurgien',
    polarity: 'bonus',
    category: 'highlight',
    description: 'Meilleure approche près du drapeau',
  },
  {
    code: 'best_putter',
    label: 'Sniper',
    shortLabel: 'Sniper',
    polarity: 'bonus',
    category: 'highlight',
    description: 'Meilleur coup au putter sur les greens',
  },
];

export const BADGE_META: Record<BadgeCode, BadgeMetaItem> = {
  // Automatiques
  remontada: {
    label: 'Remontada',
    shortLabel: 'Remontada',
    polarity: 'bonus',
    source: 'auto',
    description: 'Victoire après avoir été mené de ≥ 5 coups',
  },
  house_of_cards: {
    label: 'Fébrile',
    shortLabel: 'Fébrile',
    polarity: 'malus',
    source: 'auto',
    description: 'Avance de ≥ 5 coups perdue en cours de partie',
  },
  sniper: {
    label: 'Machine à par',
    shortLabel: 'Machine à par',
    polarity: 'bonus',
    source: 'auto',
    description: 'Plus grand nombre de pars, birdies ou eagles',
  },
  lumberjack: {
    label: 'Trou noir',
    shortLabel: 'Trou noir',
    polarity: 'malus',
    source: 'auto',
    description: 'Plus grand nombre de gros scores (double+)',
  },
  metronome: {
    label: 'Métronome',
    shortLabel: 'Métronome',
    polarity: 'bonus',
    source: 'auto',
    description: 'Jeu le plus régulier d’un trou à l’autre',
  },
  rollercoaster: {
    label: 'Yo-Yo',
    shortLabel: 'Yo-Yo',
    polarity: 'malus',
    source: 'auto',
    description: 'Les plus grands écarts entre meilleur et pire trou',
  },
  stroke_winner: {
    label: 'Stroke Play',
    shortLabel: 'Stroke',
    polarity: 'bonus',
    source: 'auto',
    description: 'Score brut total le plus bas de la partie',
  },
  red_lantern: {
    label: 'Cuillère en bois',
    shortLabel: 'Cuillère en bois',
    polarity: 'malus',
    source: 'auto',
    description: 'Score brut total le plus élevé de la partie',
  },
  match_play_king: {
    label: 'Roi Match Play',
    shortLabel: 'Trous',
    polarity: 'bonus',
    source: 'auto',
    description: 'Plus grand nombre de trous gagnés seul',
  },
  duel_victim: {
    label: 'Jour sans',
    shortLabel: 'Jour sans',
    polarity: 'malus',
    source: 'auto',
    description: 'Moins de trous gagnés seul sur la partie',
  },
  clubhouse_pillar: {
    label: 'Pilier Clubhouse',
    shortLabel: 'Clubhouse',
    polarity: 'bonus',
    source: 'auto',
    description: 'Meilleure participation et avis bière',
  },
  course_ghost: {
    label: 'Fantôme',
    shortLabel: 'Fantôme',
    polarity: 'malus',
    source: 'auto',
    description: 'Plus faible présence sur la saison',
  },
  // Manuels : Chaos / chambrage
  woodcutter: {
    label: 'Bûcheron',
    shortLabel: 'Bûcheron',
    polarity: 'malus',
    source: 'manual',
    category: 'chaos',
    description: 'Abonné aux arbres, troncs et sous-bois',
  },
  sandbox: {
    label: 'Bac à sable',
    shortLabel: 'Bac à sable',
    polarity: 'malus',
    source: 'manual',
    category: 'chaos',
    description: 'Abonné aux bunkers toute la partie',
  },
  submarine: {
    label: 'Sous-marin',
    shortLabel: 'Sous-marin',
    polarity: 'malus',
    source: 'manual',
    category: 'chaos',
    description: "Pluie de balles envoyées à l'eau",
  },
  windshield_wiper: {
    label: 'Essuie-glace',
    shortLabel: 'Essuie-glace',
    polarity: 'malus',
    source: 'manual',
    category: 'chaos',
    description: 'Trajectoires gauche-droite sur tout le parcours',
  },
  // Manuels : Coups d'éclat
  longest_drive: {
    label: 'Big Bertha',
    shortLabel: 'Big Bertha',
    polarity: 'bonus',
    source: 'manual',
    category: 'highlight',
    description: 'Le plus long coup au driver de la partie',
  },
  best_iron_7: {
    label: 'Lucky 7',
    shortLabel: 'Lucky 7',
    polarity: 'bonus',
    source: 'manual',
    category: 'highlight',
    description: 'Coup magnifique au fer 7',
  },
  best_approach: {
    label: 'Chirurgien',
    shortLabel: 'Chirurgien',
    polarity: 'bonus',
    source: 'manual',
    category: 'highlight',
    description: 'Meilleure approche près du drapeau',
  },
  best_putter: {
    label: 'Sniper',
    shortLabel: 'Sniper',
    polarity: 'bonus',
    source: 'manual',
    category: 'highlight',
    description: 'Meilleur coup au putter sur les greens',
  },
};

const SEASON_TITLE_DISPLAY_OVERRIDES: Record<string, { bonus?: string; malus?: string }> = {
  stroke: { malus: 'Cuillère en bois' },
  match_play: { malus: 'Jour sans' },
  remontada: { malus: 'Fébrile de la saison' },
  precision: { bonus: 'Machine à par', malus: 'Trou noir' },
  regularity: { malus: 'Yo-Yo de la saison' },
};

/**
 * Harmonise les intitulés des titres de saison avec les noms de badges actuels.
 */
export function resolveSeasonTitleDisplay(
  categoryCode: string,
  polarity: BadgePolarity,
  fallbackTitle: string
): string {
  return SEASON_TITLE_DISPLAY_OVERRIDES[categoryCode]?.[polarity] ?? fallbackTitle;
}

/**
 * Valide qu'une URL externe utilise strictement http:// ou https:// (protection anti-XSS).
 */
export function getSafeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Formate proprement les métriques des titres de saison :
 * - Convertit "σ 0.41" en "Écart ±0.4"
 * - Remplace l'ancien libellé "château(x)" par "× Fébrile"
 * - Résout dynamiquement les pluriels entre parenthèses (pluriel uniquement si nombre > 1)
 * - Corrige les accords singuliers si une métrique renvoie "1 parties", "1 pars & mieux", etc.
 */
export function formatMetricDisplay(label: string | null | undefined): string {
  if (!label) return '';

  // 1. Remplace σ technique
  let out = label.replace(/σ\s*([0-9]+(?:[.,][0-9]+)?)/gi, (_m, rawNum: string) => {
    const num = Number(rawNum.replace(',', '.'));
    if (Number.isNaN(num)) return `Écart ±${rawNum}`;
    return `Écart ±${num.toFixed(1)}`;
  });

  // 2. Retire "château" suite au renommage du badge en "Fébrile"
  out = out.replace(/(\d+)\s+ch[aâ]teau(?:\(x\)|x)?/gi, '$1× Fébrile');

  // 3. Résout les pluriels entre parenthèses selon le nombre qui précède (> 1 => pluriel)
  out = out.replace(
    /(\d+)\s+([a-zA-ZÀ-ÿ-]+)\((s|x|es)\)/gi,
    (_m, rawCount: string, word: string, suffix: string) => {
      const count = Number(rawCount);
      return `${rawCount} ${word}${count > 1 ? suffix : ''}`;
    }
  );

  // 4. Corrige les pluriels figés côté SQL lorsque le compteur vaut 0 ou 1
  out = out
    .replace(/\b([01])\s+parties\b/gi, '$1 partie')
    .replace(/\b([01])\s+pars\s*&\s*mieux\b/gi, '$1 par & mieux')
    .replace(/\b([01])\s+doubles\+/gi, '$1 double+');

  return out;
}

/**
 * Traduit les messages d'erreur d'authentification en français naturel pour l'utilisateur.
 */
export function formatAuthErrorFr(rawMessage: string | null | undefined, fallback: string): string {
  if (!rawMessage) return fallback;
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Courriel ou mot de passe incorrect.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Un compte existe déjà avec ce courriel. Essaie de te connecter.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme ton adresse courriel via le lien reçu avant de te connecter.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  if (lower.includes('same password') || lower.includes('different from the old password')) {
    return 'Choisis un nouveau mot de passe différent de l’ancien.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Trop de tentatives. Attends quelques instants avant de réessayer.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Vérifie le format de ton adresse courriel.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Connexion réseau impossible. Vérifie ton accès Internet puis réessaie.';
  }
  return rawMessage;
}

