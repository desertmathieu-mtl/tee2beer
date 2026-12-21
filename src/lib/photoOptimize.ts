export const MAX_PHOTO_HARD_BYTES = 350 * 1024; // 350 Ko (plafond strict serveur)
export const TARGET_PHOTO_BYTES = 180 * 1024; // 180 Ko (cible adaptative économe en data)
export const MAX_PHOTOS_PER_ROUND = 12;

export interface OptimizedPhotoResult {
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  extension: 'webp' | 'jpg';
  width: number;
  height: number;
  sizeBytes: number;
  originalSizeBytes: number;
  savingsPercent: number;
  previewUrl: string;
}

/**
 * Calcule les dimensions redimensionnées en conservant le ratio d'aspect sans jamais agrandir.
 */
export function computeTargetDimensions(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxDimension) {
    return { width: safeW, height: safeH };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

/**
 * Formate une taille de fichier en Ko / Mo (français, sans jargon technique).
 */
export function formatFileSizeFr(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  }
  return `${Math.max(1, Math.round(safe / 1024))} Ko`;
}

/**
 * Pourcentage d'espace économisé après optimisation.
 */
export function computeSavingsPercent(originalBytes: number, optimizedBytes: number): number {
  if (originalBytes <= 0 || optimizedBytes >= originalBytes) return 0;
  return Math.round(((originalBytes - optimizedBytes) / originalBytes) * 100);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImageSource(file: File): Promise<{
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
      // Repli <img> si le navigateur ne décode pas via createImageBitmap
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
      reject(new Error("Impossible de lire cette image. Essaie un format JPG, PNG ou WebP."));
    };
    img.src = objectUrl;
  });
}

const COMPRESSION_STEPS: ReadonlyArray<{ maxDim: number; quality: number }> = [
  { maxDim: 1200, quality: 0.74 },
  { maxDim: 1120, quality: 0.64 },
  { maxDim: 1024, quality: 0.58 },
  { maxDim: 920, quality: 0.5 },
  { maxDim: 800, quality: 0.44 },
];

/**
 * Compresse et redimensionne une photo côté navigateur avant envoi :
 * - Privilégie WebP (repli JPEG si le navigateur n'encode pas WebP)
 * - Supprime automatiquement les métadonnées EXIF via le ré-encodage Canvas
 * - Réduit typiquement une photo mobile de 3–8 Mo à 60–220 Ko (< 350 Ko garantis)
 */
export async function optimizeRoundPhoto(file: File): Promise<OptimizedPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Sélectionne un fichier image (photo JPG, PNG, WebP ou HEIC supporté).');
  }

  const decoded = await decodeImageSource(file);
  try {
    let bestBlob: Blob | null = null;
    let bestMime: 'image/webp' | 'image/jpeg' = 'image/webp';
    let bestDims = { width: decoded.width, height: decoded.height };

    for (const step of COMPRESSION_STEPS) {
      const dims = computeTargetDimensions(decoded.width, decoded.height, step.maxDim);
      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error("Ton navigateur ne permet pas d'optimiser cette photo.");
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, dims.width, dims.height);

      // Essai WebP d'abord (meilleure compression)
      let candidate = await canvasToBlob(canvas, 'image/webp', step.quality);
      let mime: 'image/webp' | 'image/jpeg' = 'image/webp';

      // Certains navigateurs renvoient image/png quand image/webp n'est pas supporté à l'encodage
      if (!candidate || candidate.type !== 'image/webp') {
        candidate = await canvasToBlob(canvas, 'image/jpeg', step.quality);
        mime = 'image/jpeg';
      }

      if (!candidate) continue;

      bestBlob = candidate;
      bestMime = mime;
      bestDims = dims;

      if (candidate.size <= TARGET_PHOTO_BYTES) {
        break;
      }
    }

    if (!bestBlob) {
      throw new Error("Impossible d'optimiser cette photo. Essaie une autre image.");
    }

    if (bestBlob.size > MAX_PHOTO_HARD_BYTES) {
      throw new Error(
        `La photo reste trop lourde après compression (${formatFileSizeFr(bestBlob.size)} / 350 Ko max).`
      );
    }

    const previewUrl = URL.createObjectURL(bestBlob);
    return {
      blob: bestBlob,
      mimeType: bestMime,
      extension: bestMime === 'image/webp' ? 'webp' : 'jpg',
      width: bestDims.width,
      height: bestDims.height,
      sizeBytes: bestBlob.size,
      originalSizeBytes: file.size,
      savingsPercent: computeSavingsPercent(file.size, bestBlob.size),
      previewUrl,
    };
  } finally {
    decoded.cleanup();
  }
}
