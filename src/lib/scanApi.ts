import type { ScannedScorecard } from './database.types';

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

/**
 * Compresse et redimensionne une photo mobile côté client (max 1600px, JPEG 0.84)
 * de manière asynchrone via canvas.toBlob + Object URL pour préserver la fluidité mobile.
 */
export async function compressScorecardImage(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Impossible de préparer cette photo.');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Impossible de compresser cette photo.'));
      },
      'image/jpeg',
      0.84
    );
  });

  const base64 = await blobToBase64(blob);
  const previewUrl = URL.createObjectURL(blob);
  return {
    base64,
    mimeType: 'image/jpeg',
    previewUrl,
  };
}

export async function scanScorecardWithWorker(params: {
  imageBase64: string;
  mimeType: string;
  knownPlayers: string[];
  knownCourses: string[];
  accessToken?: string;
}): Promise<ScannedScorecard> {
  if (!workerBaseUrl) {
    throw new Error(
      "Le scan photo est temporairement indisponible. Tu peux saisir ta partie manuellement dans l'onglet Parties."
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  const response = await fetch(`${workerBaseUrl}/api/scan-scorecard`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      image_base64: params.imageBase64,
      mime_type: params.mimeType,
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
