export interface ScannedHole {
  hole_number: number;
  par: number;
  distance_yards: number | null;
  stroke_index: number | null;
}

export interface ScannedPlayerRow {
  raw_name: string;
  scores: Record<number, number | null>;
}

export interface ScannedScorecard {
  course_name: string | null;
  course_address: string | null;
  course_city: string | null;
  course_website: string | null;
  played_on: string | null;
  holes_played: number;
  holes: ScannedHole[];
  players: ScannedPlayerRow[];
  confidence_notes: string[];
}

function clampInt(value: unknown, min: number, max: number): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value);
    return rounded >= min && rounded <= max ? rounded : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseInt(value.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
      return parsed;
    }
  }
  return null;
}

function normalizeIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

function normalizeOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function normalizeOptionalUrl(value: unknown): string | null {
  const raw = normalizeOptionalString(value);
  if (!raw) return null;
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProto);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Normalise et sécurise la réponse JSON issue de Gemini Flash
 * avant de la renvoyer à l'écran de validation humaine.
 */
export function normalizeScannedScorecard(raw: unknown): ScannedScorecard {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const notes: string[] = [];

  const courseName = normalizeOptionalString(obj.course_name);
  const courseAddress = normalizeOptionalString(obj.course_address);
  const courseCity = normalizeOptionalString(obj.course_city);
  const courseWebsite = normalizeOptionalUrl(obj.course_website);
  const playedOn = normalizeIsoDate(obj.played_on);

  const rawHoles = Array.isArray(obj.holes) ? obj.holes : [];
  const holesMap = new Map<number, ScannedHole>();
  for (const item of rawHoles) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    const num = clampInt(h.hole_number, 1, 18);
    if (!num) continue;
    holesMap.set(num, {
      hole_number: num,
      par: clampInt(h.par, 3, 6) ?? 4,
      distance_yards: clampInt(h.distance_yards, 50, 750),
      stroke_index: clampInt(h.stroke_index, 1, 18),
    });
  }

  const rawPlayers = Array.isArray(obj.players) ? obj.players : [];
  const players: ScannedPlayerRow[] = [];
  let maxScoreHole = 0;

  for (const item of rawPlayers) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const rawName =
      typeof p.raw_name === 'string' && p.raw_name.trim()
        ? p.raw_name.trim()
        : `Joueur ${players.length + 1}`;

    const scores: Record<number, number | null> = {};
    if (Array.isArray(p.scores)) {
      p.scores.forEach((entry, idx) => {
        if (entry && typeof entry === 'object') {
          const e = entry as Record<string, unknown>;
          const holeNum = clampInt(e.hole_number, 1, 18);
          const strokes = clampInt(e.strokes, 1, 20);
          if (holeNum && strokes !== null) {
            scores[holeNum] = strokes;
            if (holeNum > maxScoreHole) maxScoreHole = holeNum;
          }
        } else {
          const holeNum = idx + 1;
          const strokes = clampInt(entry, 1, 20);
          if (holeNum <= 18 && strokes !== null) {
            scores[holeNum] = strokes;
            if (holeNum > maxScoreHole) maxScoreHole = holeNum;
          }
        }
      });
    } else if (p.scores && typeof p.scores === 'object') {
      for (const [k, v] of Object.entries(p.scores as Record<string, unknown>)) {
        const holeNum = clampInt(k, 1, 18);
        const strokes = clampInt(v, 1, 20);
        if (holeNum && strokes !== null) {
          scores[holeNum] = strokes;
          if (holeNum > maxScoreHole) maxScoreHole = holeNum;
        }
      }
    }

    players.push({ raw_name: rawName, scores });
  }

  const declaredCount = clampInt(obj.holes_played, 1, 18);
  const inferredMax = Math.max(maxScoreHole, holesMap.size, declaredCount ?? 0);
  const holesPlayed =
    maxScoreHole >= 10 && maxScoreHole <= 12 && (declaredCount === null || declaredCount <= 12)
      ? maxScoreHole
      : inferredMax > 12
        ? 18
        : Math.max(9, inferredMax || 9);

  const holes: ScannedHole[] = [];
  for (let i = 1; i <= holesPlayed; i++) {
    holes.push(
      holesMap.get(i) ?? {
        hole_number: i,
        par: 4,
        distance_yards: null,
        stroke_index: null,
      }
    );
  }

  if (Array.isArray(obj.confidence_notes)) {
    for (const n of obj.confidence_notes) {
      if (typeof n === 'string' && n.trim()) notes.push(n.trim());
    }
  }
  if (!courseName) {
    notes.push('Nom du parcours non détecté : sélectionne-le manuellement.');
  }
  if (players.length === 0) {
    notes.push('Aucun score de joueur détecté clairement sur cette photo.');
  }

  return {
    course_name: courseName,
    course_address: courseAddress,
    course_city: courseCity,
    course_website: courseWebsite,
    played_on: playedOn,
    holes_played: holesPlayed,
    holes,
    players,
    confidence_notes: notes,
  };
}

export interface CourseLookupSource {
  title: string;
  url: string;
}

export interface CourseLookupResult {
  name: string;
  hole_count: 9 | 18;
  par_total: number;
  course_rating: number | null;
  slope_rating: number | null;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  website_url: string | null;
  estimated_price: number | null;
  summary: string | null;
  holes: ScannedHole[];
  sources: CourseLookupSource[];
}

function clampFloat(value: unknown, min: number, max: number, decimals = 1): number | null {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number.parseFloat(value.trim().replace(',', '.'))
        : Number.NaN;
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Number(num.toFixed(decimals));
}

/**
 * Extrait un objet JSON depuis une réponse texte libre (ex. réponse Gemini avec Google Search
 * entourée de blocs ```json ... ``` ou de texte explicatif).
 */
export function extractJsonObjectFromText(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Essai direct
  try {
    return JSON.parse(trimmed);
  } catch {
    // continue
  }

  // 2. Bloc markdown ```json ... ``` ou ``` ... ```
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // continue
    }
  }

  // 3. Premier '{' au dernier '}'
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {
      // continue
    }
  }

  return null;
}

/**
 * Normalise et valide le résultat de recherche web d'un parcours de golf.
 * Ne fabrique jamais de trous fictifs : la carte `holes` n'est renvoyée que si
 * de vrais pars par trou ont été détectés.
 */
export function normalizeCourseLookupResult(
  raw: unknown,
  fallbackQuery: string,
  sources: CourseLookupSource[] = []
): CourseLookupResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const name = normalizeOptionalString(obj.name) ?? fallbackQuery.trim();
  const rawHoleCount = clampInt(obj.hole_count, 9, 18);
  const holeCount: 9 | 18 = rawHoleCount !== null && rawHoleCount <= 11 ? 9 : 18;

  const holesMap = new Map<number, ScannedHole>();
  const rawHoles = Array.isArray(obj.holes) ? obj.holes : [];
  for (const item of rawHoles) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    const num = clampInt(h.hole_number, 1, holeCount);
    const par = clampInt(h.par, 3, 6);
    if (num === null || par === null) continue;
    holesMap.set(num, {
      hole_number: num,
      par,
      distance_yards: clampInt(h.distance_yards, 50, 750),
      stroke_index: clampInt(h.stroke_index, 1, 18),
    });
  }

  // Ne conserve la carte de score que si au moins la moitié des trous ont été réellement trouvés
  const minValidHoles = holeCount === 9 ? 9 : 9;
  const holes: ScannedHole[] =
    holesMap.size >= minValidHoles
      ? Array.from(holesMap.values()).sort((a, b) => a.hole_number - b.hole_number)
      : [];

  const holesParSum =
    holes.length === holeCount ? holes.reduce((acc, h) => acc + h.par, 0) : null;
  const declaredPar = clampInt(obj.par_total, 27, 80);
  const parTotal =
    holesParSum !== null && holesParSum >= 27 && holesParSum <= 80
      ? holesParSum
      : declaredPar ?? (holeCount === 9 ? 36 : 72);

  const uniqueSources: CourseLookupSource[] = [];
  const seenUrls = new Set<string>();
  for (const src of sources) {
    const safeUrl = normalizeOptionalUrl(src.url);
    if (!safeUrl || seenUrls.has(safeUrl)) continue;
    seenUrls.add(safeUrl);
    uniqueSources.push({
      title: normalizeOptionalString(src.title)?.slice(0, 80) ?? new URL(safeUrl).hostname,
      url: safeUrl,
    });
    if (uniqueSources.length >= 4) break;
  }

  return {
    name: name.slice(0, 120),
    hole_count: holeCount,
    par_total: parTotal,
    course_rating: clampFloat(obj.course_rating, 25, 85, 1),
    slope_rating: clampInt(obj.slope_rating, 55, 155),
    address: normalizeOptionalString(obj.address)?.slice(0, 140) ?? null,
    city: normalizeOptionalString(obj.city)?.slice(0, 80) ?? null,
    latitude: clampFloat(obj.latitude, -90, 90, 6),
    longitude: clampFloat(obj.longitude, -180, 180, 6),
    website_url: normalizeOptionalUrl(obj.website_url),
    estimated_price: clampFloat(obj.estimated_price, 0, 999, 0),
    summary: normalizeOptionalString(obj.summary)?.slice(0, 260) ?? null,
    holes,
    sources: uniqueSources,
  };
}

export interface ScanImagePayload {
  base64: string;
  mimeType: string;
  label: 'aller' | 'retour' | null;
}

const DEFAULT_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function normalizeScanMimeType(value: unknown, allowed: Set<string>): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : 'image/jpeg';
  if (!allowed.has(raw)) return 'image/jpeg';
  return raw === 'image/jpg' ? 'image/jpeg' : raw;
}

function normalizeScanLabel(value: unknown): 'aller' | 'retour' | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (v === 'aller' || v === 'front') return 'aller';
  if (v === 'retour' || v === 'back') return 'retour';
  return null;
}

/**
 * Valide et normalise le payload photo du scan de carte :
 * - Format multi-photos (`images: [{ image_base64, mime_type, label }]`, 1 à 2 photos Aller/Retour)
 * - Format historique 1 photo (`image_base64` + `mime_type`)
 */
export function normalizeScanImagesPayload(
  body: unknown,
  limits?: {
    maxImages?: number;
    maxSingleBytes?: number;
    maxTotalBytes?: number;
    allowedMimeTypes?: Set<string>;
  }
):
  | { ok: true; images: ScanImagePayload[] }
  | { ok: false; status: 400 | 413; error: string } {
  const maxImages = limits?.maxImages ?? 2;
  const maxSingleBytes = limits?.maxSingleBytes ?? 8 * 1024 * 1024;
  const maxTotalBytes = limits?.maxTotalBytes ?? 14 * 1024 * 1024;
  const allowedMimes = limits?.allowedMimeTypes ?? DEFAULT_ALLOWED_MIMES;

  const obj = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawList: Array<{ base64: unknown; mime: unknown; label: unknown }> = [];

  if (Array.isArray(obj.images) && obj.images.length > 0) {
    if (obj.images.length > maxImages) {
      return {
        ok: false,
        status: 400,
        error: `Maximum ${maxImages} photos par analyse (Aller + Retour).`,
      };
    }
    for (const item of obj.images) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      rawList.push({
        base64: rec.image_base64,
        mime: rec.mime_type,
        label: rec.label,
      });
    }
  } else if (typeof obj.image_base64 === 'string' && obj.image_base64.length > 0) {
    rawList.push({
      base64: obj.image_base64,
      mime: obj.mime_type,
      label: null,
    });
  }

  const images: ScanImagePayload[] = [];
  let totalBytes = 0;

  for (const entry of rawList) {
    if (typeof entry.base64 !== 'string' || entry.base64.trim().length === 0) {
      continue;
    }
    const base64 = entry.base64;
    if (base64.length > maxSingleBytes) {
      return { ok: false, status: 413, error: 'Photo trop volumineuse (max 8 Mo).' };
    }
    totalBytes += base64.length;
    if (totalBytes > maxTotalBytes) {
      return {
        ok: false,
        status: 413,
        error: 'Les photos réunies sont trop volumineuses (max 14 Mo).',
      };
    }
    images.push({
      base64,
      mimeType: normalizeScanMimeType(entry.mime, allowedMimes),
      label: normalizeScanLabel(entry.label),
    });
  }

  if (images.length === 0) {
    return { ok: false, status: 400, error: 'Aucune photo reçue pour la lecture.' };
  }

  return { ok: true, images };
}


