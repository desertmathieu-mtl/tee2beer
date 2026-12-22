import type { ScannedHole, ScannedScorecard } from './database.types';

const workerBaseUrl =
  (import.meta.env.VITE_SCAN_WORKER_URL as string | undefined)?.trim().replace(/\/$/, '') ?? '';

export const isScanWorkerConfigured = Boolean(workerBaseUrl);

export interface GeocodedCourseResult {
  latitude: number;
  longitude: number;
  address: string | null;
  city: string | null;
  display_name: string;
  provider: 'google' | 'nominatim';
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

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.split(',')[1] ?? '');
    };
    reader.onerror = () => reject(new Error('Impossible de lire la photo sélectionnée.'));
    reader.readAsDataURL(blob);
  });
}

async function decodeScorecardSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Repli <img> si le navigateur mobile ne décode pas le fichier via createImageBitmap
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire cette photo. Essaie un format JPG, PNG ou WebP.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresse et redimensionne une photo mobile côté client (max 1280px, JPEG 0.78)
 * de manière asynchrone via canvas.toBlob + Object URL pour préserver la fluidité mobile.
 */
export async function compressScorecardImage(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const decoded = await decodeScorecardSource(file);
  try {
    const maxDimension = 1280;
    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Impossible de préparer cette photo.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Impossible de compresser cette photo.'));
        },
        'image/jpeg',
        0.78
      );
    });

    const base64 = await blobToBase64(blob);
    const previewUrl = URL.createObjectURL(blob);
    return {
      base64,
      mimeType: 'image/jpeg',
      previewUrl,
    };
  } finally {
    decoded.cleanup();
  }
}

export interface ScanImageInput {
  base64: string;
  mimeType: string;
  label?: 'aller' | 'retour';
}

export async function scanScorecardWithWorker(params: {
  images?: ScanImageInput[];
  imageBase64?: string;
  mimeType?: string;
  knownPlayers: string[];
  knownCourses: string[];
  accessToken?: string;
}): Promise<ScannedScorecard> {
  if (!workerBaseUrl) {
    throw new Error(
      "Le scan photo est temporairement indisponible. Tu peux saisir ta partie manuellement dans l'onglet Parties."
    );
  }

  const normalizedImages: ScanImageInput[] =
    params.images && params.images.length > 0
      ? params.images
      : params.imageBase64
        ? [{ base64: params.imageBase64, mimeType: params.mimeType ?? 'image/jpeg' }]
        : [];

  if (normalizedImages.length === 0) {
    throw new Error('Ajoute au moins une photo de la carte de score.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  const first = normalizedImages[0];
  const response = await fetch(`${workerBaseUrl}/api/scan-scorecard`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      image_base64: first.base64,
      mime_type: first.mimeType,
      images: normalizedImages.map((img) => ({
        image_base64: img.base64,
        mime_type: img.mimeType,
        label: img.label,
      })),
      known_players: params.knownPlayers,
      known_courses: params.knownCourses,
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      (errPayload as { error?: string }).error ||
        'Impossible de lire cette photo. Réessaie avec une image plus nette.'
    );
  }

  const data = (await response.json()) as { scorecard: ScannedScorecard };
  return data.scorecard;
}

export async function geocodeCourseWithWorker(params: {
  name: string;
  address?: string | null;
  city?: string | null;
  accessToken?: string;
}): Promise<GeocodedCourseResult> {
  if (!workerBaseUrl) {
    throw new Error('La localisation automatique est temporairement indisponible.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  const response = await fetch(`${workerBaseUrl}/api/geocode-course`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: params.name,
      address: params.address ?? null,
      city: params.city ?? null,
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      (errPayload as { error?: string }).error ||
        'Localisation automatique impossible pour le moment.'
    );
  }

  return (await response.json()) as GeocodedCourseResult;
}

export async function lookupCourseWithWorker(params: {
  query: string;
  city?: string | null;
  accessToken?: string;
}): Promise<CourseLookupResult> {
  if (!workerBaseUrl) {
    throw new Error('La recherche automatique est temporairement indisponible.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  const response = await fetch(`${workerBaseUrl}/api/lookup-course`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      query: params.query.trim(),
      city: params.city?.trim() || null,
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      (errPayload as { error?: string }).error ||
        'Impossible de récupérer les infos de ce parcours pour le moment.'
    );
  }

  const data = (await response.json()) as { course: CourseLookupResult };
  return data.course;
}

/**
 * Résultat réaliste utilisé uniquement en mode démo hors-ligne.
 */
export function buildDemoCourseLookup(query: string, city?: string | null): CourseLookupResult {
  const clean = query.trim();
  const lower = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (lower.includes('legende')) {
    const pars = [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 5, 3, 4, 4, 3, 4, 5, 4];
    const yards = [378, 512, 162, 395, 356, 148, 524, 368, 389, 372, 505, 174, 402, 344, 155, 381, 496, 398];
    return {
      name: 'Club de Golf Les Légendes',
      hole_count: 18,
      par_total: 72,
      course_rating: 70.1,
      slope_rating: 124,
      address: '600 Rue des Légendes',
      city: 'Saint-Jean-sur-Richelieu, QC',
      latitude: 45.3248,
      longitude: -73.3106,
      website_url: 'https://www.golfleslegendes.com',
      estimated_price: 78,
      summary:
        'Parcours de 18 trous boisé et vallonné en Montérégie, réputé pour ses greens rapides et sa terrasse conviviale.',
      holes: pars.map((par, i) => ({
        hole_number: i + 1,
        par,
        distance_yards: yards[i],
        stroke_index: ((i * 5) % 18) + 1,
      })),
      sources: [
        { title: 'Club de Golf Les Légendes — Site officiel', url: 'https://www.golfleslegendes.com' },
      ],
    };
  }

  const pars = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 5, 3, 4, 4, 3, 4, 5, 4];
  return {
    name: clean || 'Nouveau Club de Golf',
    hole_count: 18,
    par_total: 72,
    course_rating: 69.8,
    slope_rating: 121,
    address: '100 Chemin du Golf',
    city: city?.trim() || 'Montérégie, QC',
    latitude: 45.442,
    longitude: -73.321,
    website_url: 'https://www.google.com/search?q=' + encodeURIComponent(`${clean} golf`),
    estimated_price: 72,
    summary: 'Exemple de fiche pré-remplie en mode démo — vérifie et ajuste les détails librement.',
    holes: pars.map((par, i) => ({
      hole_number: i + 1,
      par,
      distance_yards: par === 3 ? 158 : par === 5 ? 505 : 374,
      stroke_index: i + 1,
    })),
    sources: [],
  };
}
