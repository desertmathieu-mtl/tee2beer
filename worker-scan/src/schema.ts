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
