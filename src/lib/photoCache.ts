export const PHOTO_CACHE_NAME = 'tee2beer-photos-v1';
/** Plafond de photos conservées sur l'appareil (~80 × 150 Ko ≈ 12 Mo max). */
export const MAX_CACHED_PHOTOS = 80;

const PHOTO_CACHE_ORIGIN = 'https://tee2beer-photo-cache.local';

/** URLs `blob:` vivantes pendant la session pour éviter les doublons / fuites mémoire. */
const sessionBlobUrls = new Map<string, string>();
/** Déduplication des téléchargements en cours pour un même `storagePath`. */
const inflightDownloads = new Map<string, Promise<string>>();

export function makePhotoCacheRequestUrl(storagePath: string): string {
  const clean = storagePath.replace(/^\/+/, '');
  return `${PHOTO_CACHE_ORIGIN}/${encodeURIComponent(clean)}`;
}

function hasCacheStorage(): boolean {
  return typeof caches !== 'undefined' && typeof caches.open === 'function';
}

function registerSessionBlobUrl(storagePath: string, blob: Blob): string {
  const existing = sessionBlobUrls.get(storagePath);
  if (existing) return existing;
  const objectUrl = URL.createObjectURL(blob);
  sessionBlobUrls.set(storagePath, objectUrl);
  return objectUrl;
}

async function trimPhotoCache(cache: Cache): Promise<void> {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHED_PHOTOS) return;
    const excess = keys.length - MAX_CACHED_PHOTOS;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  } catch {
    // Nettoyage best-effort
  }
}

/**
 * Cherche une photo déjà mise en cache par son `storage_path` stable (zéro egress Supabase Storage).
 */
export async function getCachedPhotoBlobUrl(storagePath: string): Promise<string | null> {
  if (!storagePath) return null;
  const memUrl = sessionBlobUrls.get(storagePath);
  if (memUrl) return memUrl;
  if (!hasCacheStorage()) return null;

  try {
    const cache = await caches.open(PHOTO_CACHE_NAME);
    const match = await cache.match(makePhotoCacheRequestUrl(storagePath));
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    return registerSessionBlobUrl(storagePath, blob);
  } catch {
    return null;
  }
}

/**
 * Enregistre directement un blob photo (par ex. juste après upload) dans la Cache API persistante.
 */
export async function cachePhotoBlob(storagePath: string, blob: Blob): Promise<string> {
  const objectUrl = registerSessionBlobUrl(storagePath, blob);
  if (!hasCacheStorage()) return objectUrl;

  try {
    const cache = await caches.open(PHOTO_CACHE_NAME);
    const resp = new Response(blob, {
      headers: {
        'Content-Type': blob.type || 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
    await cache.put(makePhotoCacheRequestUrl(storagePath), resp);
    await trimPhotoCache(cache);
  } catch {
    // Stockage plein ou navigation privée — la photo reste affichée via son blob URL session
  }
  return objectUrl;
}

/**
 * Retourne une URL locale persistante pour une photo :
 * 1. Hit Cache API par `storage_path` → 0 octet consommé sur Supabase Storage
 * 2. Miss → télécharge une seule fois via `signedUrl`, stocke durablement sous `storage_path`
 */
export async function resolvePersistentPhotoUrl(
  storagePath: string,
  signedUrl: string
): Promise<string> {
  if (!storagePath) return signedUrl;

  const cached = await getCachedPhotoBlobUrl(storagePath);
  if (cached) return cached;

  if (!signedUrl || !hasCacheStorage()) return signedUrl;

  const existing = inflightDownloads.get(storagePath);
  if (existing) return existing;

  const task = (async () => {
    try {
      const response = await fetch(signedUrl, { mode: 'cors' });
      if (!response.ok) return signedUrl;
      const blob = await response.blob();
      if (!blob || blob.size === 0) return signedUrl;
      return await cachePhotoBlob(storagePath, blob);
    } catch {
      return signedUrl;
    } finally {
      inflightDownloads.delete(storagePath);
    }
  })();

  inflightDownloads.set(storagePath, task);
  return task;
}

/**
 * Retire une photo supprimée du cache persistant et libère son URL `blob:`.
 */
export async function deleteCachedPhoto(storagePath: string): Promise<void> {
  const memUrl = sessionBlobUrls.get(storagePath);
  if (memUrl) {
    URL.revokeObjectURL(memUrl);
    sessionBlobUrls.delete(storagePath);
  }
  if (!hasCacheStorage()) return;

  try {
    const cache = await caches.open(PHOTO_CACHE_NAME);
    await cache.delete(makePhotoCacheRequestUrl(storagePath));
  } catch {
    // Ignoré silencieusement
  }
}

/**
 * Vide intégralement le cache persistant des photos (appelé à la déconnexion).
 */
export async function clearPhotoBlobCache(): Promise<void> {
  for (const url of sessionBlobUrls.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignoré
    }
  }
  sessionBlobUrls.clear();
  inflightDownloads.clear();

  if (!hasCacheStorage()) return;
  try {
    await caches.delete(PHOTO_CACHE_NAME);
  } catch {
    // Ignoré
  }
}
