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

/**
 * Compresse et redimensionne une photo mobile côté client (max 1600px, JPEG 0.84)
 * pour un envoi rapide vers le Cloudflare Worker + Gemini Flash.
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
    throw new Error('Impossible de préparer la compression image.');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const base64 = dataUrl.split(',')[1] ?? '';
  return {
    base64,
    mimeType: 'image/jpeg',
    previewUrl: dataUrl,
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
      "VITE_SCAN_WORKER_URL n'est pas configuré. Déploie worker-scan puis ajoute son URL dans Cloudflare Pages."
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
    const errPayload = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(
      (errPayload as { error?: string }).error || `Erreur du worker de scan (${response.status})`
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
    throw new Error("VITE_SCAN_WORKER_URL n'est pas configuré pour le géocodage.");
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
    const errPayload = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(
      (errPayload as { error?: string }).error || `Géocodage impossible (${response.status})`
    );
  }

  return (await response.json()) as GeocodedCourseResult;
}
