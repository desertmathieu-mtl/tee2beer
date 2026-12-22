import { useCallback, useEffect, useState } from 'react';
import type {
  ReactionEmoji,
  RoundComment,
  RoundCommentReaction,
  RoundPhoto,
} from '../lib/database.types';
import {
  MAX_PHOTOS_PER_ROUND,
  optimizeRoundPhoto,
  type OptimizedPhotoResult,
} from '../lib/photoOptimize';
import {
  cachePhotoBlob,
  deleteCachedPhoto,
  getCachedPhotoBlobUrl,
  resolvePersistentPhotoUrl,
} from '../lib/photoCache';
import { supabase } from '../lib/supabase';

const PHOTO_BUCKET = 'round-photos';
const SIGNED_URL_TTL_SECONDS = 3600;
/** Durée du cache mémoire session (< TTL 60 min des URLs signées pour réutiliser le cache HTTP navigateur) */
const SOCIAL_CACHE_TTL_MS = 45 * 60 * 1000;

interface DemoSocialStoreEntry {
  comments: RoundComment[];
  reactions: RoundCommentReaction[];
  photos: RoundPhoto[];
}

interface RoundSocialCacheEntry extends DemoSocialStoreEntry {
  expiresAt: number;
}

const roundSocialCache = new Map<string, RoundSocialCacheEntry>();

export function invalidateRoundSocialCache(roundId?: string): void {
  if (roundId) {
    roundSocialCache.delete(roundId);
  } else {
    roundSocialCache.clear();
  }
}

function writeRoundSocialCache(roundId: string, entry: DemoSocialStoreEntry): void {
  roundSocialCache.set(roundId, {
    comments: entry.comments,
    reactions: entry.reactions,
    photos: entry.photos,
    expiresAt: Date.now() + SOCIAL_CACHE_TTL_MS,
  });
}

function patchRoundSocialCache(
  roundId: string,
  updater: (prev: DemoSocialStoreEntry) => DemoSocialStoreEntry
): void {
  const existing = roundSocialCache.get(roundId);
  if (!existing) return;
  const next = updater({
    comments: existing.comments,
    reactions: existing.reactions,
    photos: existing.photos,
  });
  roundSocialCache.set(roundId, {
    ...next,
    expiresAt: existing.expiresAt,
  });
}

const DEMO_GOLF_PHOTO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0ea5e9"/>
          <stop offset="55%" stop-color="#bae6fd"/>
          <stop offset="100%" stop-color="#fef3c7"/>
        </linearGradient>
        <linearGradient id="fairway" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="100%" stop-color="#047857"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#sky)"/>
      <circle cx="655" cy="120" r="56" fill="#fde047" opacity="0.9"/>
      <path d="M0 340 Q210 280 420 330 T800 315 L800 600 L0 600 Z" fill="#059669"/>
      <path d="M0 390 Q260 325 510 385 T800 370 L800 600 L0 600 Z" fill="url(#fairway)"/>
      <ellipse cx="470" cy="450" rx="160" ry="52" fill="#34d399"/>
      <ellipse cx="482" cy="448" rx="12" ry="5" fill="#064e3b"/>
      <line x1="482" y1="448" x2="482" y2="255" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
      <path d="M484 258 L560 284 L484 310 Z" fill="#f59e0b"/>
      <circle cx="430" cy="462" r="9" fill="#ffffff"/>
      <text x="48" y="545" font-family="system-ui,sans-serif" font-size="26" font-weight="800" fill="#ecfdf5">Trou 18 — Saint-Raphaël</text>
    </svg>`
  );

const DEMO_CLUBHOUSE_PHOTO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <defs>
        <linearGradient id="sunset" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#063b2c"/>
          <stop offset="55%" stop-color="#095c44"/>
          <stop offset="100%" stop-color="#d18a2a"/>
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#sunset)"/>
      <circle cx="400" cy="260" r="130" fill="#d0b56e" opacity="0.22"/>
      <rect x="330" y="210" width="140" height="175" rx="18" fill="#d18a2a" stroke="#f7f2e1" stroke-width="6"/>
      <path d="M470 245 H510 C530 245 530 345 510 345 H470" fill="none" stroke="#f7f2e1" stroke-width="14" stroke-linejoin="round"/>
      <path d="M318 220 C315 182 350 165 378 184 C398 160 442 162 456 186 C485 180 492 212 472 228 Z" fill="#f7f2e1"/>
      <text x="48" y="545" font-family="system-ui,sans-serif" font-size="26" font-weight="800" fill="#f7f2e1">19e trou — La tournée de Pierre</text>
    </svg>`
  );

const demoStore = new Map<string, DemoSocialStoreEntry>([
  [
    'r-2026-09-14',
    {
      comments: [
        {
          id: 'demo-c-1',
          round_id: 'r-2026-09-14',
          group_id: 'g-dimanche',
          player_id: 'p-pierre',
          body: '6 coups d’avance au trou 11 et tout qui s’écroule sur le retour… je paye la première tournée au 19e trou !',
          created_at: '2026-09-14T21:15:00Z',
        },
        {
          id: 'demo-c-2',
          round_id: 'r-2026-09-14',
          group_id: 'g-dimanche',
          player_id: 'p-mathieu',
          body: 'Merci pour le Fébrile Pierre, la Remontada fait tellement plaisir sur le 18 !',
          created_at: '2026-09-14T21:24:00Z',
        },
      ],
      reactions: [
        { comment_id: 'demo-c-1', player_id: 'p-mathieu', emoji: '😂' },
        { comment_id: 'demo-c-1', player_id: 'p-laurence', emoji: '🍺' },
        { comment_id: 'demo-c-1', player_id: 'p-marc', emoji: '💀' },
        { comment_id: 'demo-c-2', player_id: 'p-laurence', emoji: '🔥' },
        { comment_id: 'demo-c-2', player_id: 'p-pierre', emoji: '👏' },
      ],
      photos: [
        {
          id: 'demo-p-1',
          round_id: 'r-2026-09-14',
          group_id: 'g-dimanche',
          player_id: 'p-mathieu',
          storage_path: 'g-dimanche/r-2026-09-14/demo-18.webp',
          caption: 'Arrivée au green du 18 sous le soleil de fin d’après-midi',
          width: 1280,
          height: 960,
          size_bytes: 94208,
          mime_type: 'image/webp',
          created_at: '2026-09-14T20:42:00Z',
          signed_url: DEMO_GOLF_PHOTO_SVG,
        },
        {
          id: 'demo-p-2',
          round_id: 'r-2026-09-14',
          group_id: 'g-dimanche',
          player_id: 'p-pierre',
          storage_path: 'g-dimanche/r-2026-09-14/demo-19.webp',
          caption: 'La tournée au 19e trou après la Remontada',
          width: 1280,
          height: 960,
          size_bytes: 82944,
          mime_type: 'image/webp',
          created_at: '2026-09-14T21:10:00Z',
          signed_url: DEMO_CLUBHOUSE_PHOTO_SVG,
        },
      ],
    },
  ],
]);

function getDemoEntry(roundId: string): DemoSocialStoreEntry {
  const existing = demoStore.get(roundId);
  if (existing) return existing;
  const fresh: DemoSocialStoreEntry = { comments: [], reactions: [], photos: [] };
  demoStore.set(roundId, fresh);
  return fresh;
}

function isMissingTableOrBucketError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('not found') ||
    msg.includes('schema cache')
  );
}

export interface UseRoundSocialParams {
  roundId: string;
  groupId: string;
  currentPlayerId: string | null;
  isDemo: boolean;
}

export interface PhotoUploadSummary {
  originalSizeBytes: number;
  sizeBytes: number;
  savingsPercent: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

export function useRoundSocial({
  roundId,
  groupId,
  currentPlayerId,
  isDemo,
}: UseRoundSocialParams) {
  const [comments, setComments] = useState<RoundComment[]>([]);
  const [reactions, setReactions] = useState<RoundCommentReaction[]>([]);
  const [photos, setPhotos] = useState<RoundPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const load = useCallback(
    async (force = false) => {
      setError(null);
      if (isDemo || !supabase) {
        const entry = getDemoEntry(roundId);
        setComments([...entry.comments]);
        setReactions([...entry.reactions]);
        setPhotos([...entry.photos]);
        setLoading(false);
        return;
      }

      if (!force) {
        const cached = roundSocialCache.get(roundId);
        if (cached && cached.expiresAt > Date.now()) {
          setComments(cached.comments);
          setReactions(cached.reactions);
          setPhotos(cached.photos);
          setLoading(false);
          return;
        }
      }

      setLoading(true);
      try {
        const sb = supabase;
        const [commentsRes, photosRes] = await Promise.all([
          sb
            .from('round_comments')
            .select('id, round_id, group_id, player_id, body, created_at')
            .eq('round_id', roundId)
            .order('created_at', { ascending: true }),
          sb
            .from('round_photos')
            .select(
              'id, round_id, group_id, player_id, storage_path, caption, width, height, size_bytes, mime_type, created_at'
            )
            .eq('round_id', roundId)
            .order('created_at', { ascending: false }),
        ]);

        if (commentsRes.error && !isMissingTableOrBucketError(commentsRes.error)) {
          throw commentsRes.error;
        }
        if (photosRes.error && !isMissingTableOrBucketError(photosRes.error)) {
          throw photosRes.error;
        }

        const loadedComments = (commentsRes.data ?? []) as RoundComment[];
        const loadedPhotos = (photosRes.data ?? []) as RoundPhoto[];

        // Réactions chargées uniquement pour les commentaires de cette partie
        let loadedReactions: RoundCommentReaction[] = [];
        if (loadedComments.length > 0) {
          const commentIds = loadedComments.map((c) => c.id);
          const reactionsRes = await sb
            .from('round_comment_reactions')
            .select('comment_id, player_id, emoji, created_at')
            .in('comment_id', commentIds);
          if (reactionsRes.error && !isMissingTableOrBucketError(reactionsRes.error)) {
            throw reactionsRes.error;
          }
          loadedReactions = (reactionsRes.data ?? []) as RoundCommentReaction[];
        }

        // 1. Vérifie d'abord le cache persistant navigateur (Cache API par storage_path → 0 egress Storage)
        let hydratedPhotos = loadedPhotos;
        if (loadedPhotos.length > 0) {
          const cachedUrls = await Promise.all(
            loadedPhotos.map((p) => getCachedPhotoBlobUrl(p.storage_path))
          );
          const uncachedPaths = loadedPhotos
            .filter((_p, idx) => !cachedUrls[idx])
            .map((p) => p.storage_path);

          const signedByPath = new Map<string, string>();
          if (uncachedPaths.length > 0) {
            const signedRes = await sb.storage
              .from(PHOTO_BUCKET)
              .createSignedUrls(uncachedPaths, SIGNED_URL_TTL_SECONDS);
            if (!signedRes.error && signedRes.data) {
              for (const item of signedRes.data) {
                if (item.path && item.signedUrl) {
                  signedByPath.set(item.path, item.signedUrl);
                }
              }
            }
          }

          hydratedPhotos = await Promise.all(
            loadedPhotos.map(async (p, idx) => {
              const localHit = cachedUrls[idx];
              if (localHit) {
                return { ...p, signed_url: localHit };
              }
              const remoteSigned = signedByPath.get(p.storage_path);
              if (!remoteSigned) return p;
              const persistentUrl = await resolvePersistentPhotoUrl(p.storage_path, remoteSigned);
              return { ...p, signed_url: persistentUrl };
            })
          );
        }

        writeRoundSocialCache(roundId, {
          comments: loadedComments,
          reactions: loadedReactions,
          photos: hydratedPhotos,
        });
        setComments(loadedComments);
        setReactions(loadedReactions);
        setPhotos(hydratedPhotos);
      } catch {
        setError('Impossible de charger les commentaires et photos pour le moment.');
      } finally {
        setLoading(false);
      }
    },
    [roundId, isDemo]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const addComment = useCallback(
    async (rawBody: string) => {
      const body = rawBody.trim();
      if (!body) return;
      if (!currentPlayerId) {
        throw new Error('Connecte-toi pour publier un commentaire.');
      }

      setSubmittingComment(true);
      setError(null);
      try {
        if (isDemo || !supabase) {
          const entry = getDemoEntry(roundId);
          const created: RoundComment = {
            id: `demo-c-${Date.now()}`,
            round_id: roundId,
            group_id: groupId,
            player_id: currentPlayerId,
            body,
            created_at: new Date().toISOString(),
          };
          entry.comments = [...entry.comments, created];
          setComments([...entry.comments]);
          return;
        }

        const { data, error: insertErr } = await supabase
          .from('round_comments')
          .insert({
            round_id: roundId,
            group_id: groupId,
            player_id: currentPlayerId,
            body,
          })
          .select('id, round_id, group_id, player_id, body, created_at')
          .single();

        if (insertErr) {
          throw new Error(
            isMissingTableOrBucketError(insertErr)
              ? 'Le mur de commentaires sera actif juste après la mise à jour du club.'
              : "Impossible d'envoyer ton commentaire. Réessaie dans un instant."
          );
        }

        const created = data as RoundComment;
        setComments((prev) => [...prev, created]);
        patchRoundSocialCache(roundId, (prev) => ({
          ...prev,
          comments: [...prev.comments, created],
        }));
      } finally {
        setSubmittingComment(false);
      }
    },
    [currentPlayerId, groupId, isDemo, roundId]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      setError(null);
      if (isDemo || !supabase) {
        const entry = getDemoEntry(roundId);
        entry.comments = entry.comments.filter((c) => c.id !== commentId);
        entry.reactions = entry.reactions.filter((r) => r.comment_id !== commentId);
        setComments([...entry.comments]);
        setReactions([...entry.reactions]);
        return;
      }

      const prevComments = comments;
      const prevReactions = reactions;
      setComments((curr) => curr.filter((c) => c.id !== commentId));
      setReactions((curr) => curr.filter((r) => r.comment_id !== commentId));

      const { error: delErr } = await supabase
        .from('round_comments')
        .delete()
        .eq('id', commentId);

      if (delErr) {
        setComments(prevComments);
        setReactions(prevReactions);
        setError('Impossible de supprimer ce commentaire.');
        return;
      }

      patchRoundSocialCache(roundId, (prev) => ({
        ...prev,
        comments: prev.comments.filter((c) => c.id !== commentId),
        reactions: prev.reactions.filter((r) => r.comment_id !== commentId),
      }));
    },
    [comments, isDemo, reactions, roundId]
  );

  const toggleReaction = useCallback(
    async (commentId: string, emoji: ReactionEmoji) => {
      if (!currentPlayerId) return;
      setError(null);

      const alreadyReacted = reactions.some(
        (r) =>
          r.comment_id === commentId &&
          r.player_id === currentPlayerId &&
          r.emoji === emoji
      );

      if (isDemo || !supabase) {
        const entry = getDemoEntry(roundId);
        if (alreadyReacted) {
          entry.reactions = entry.reactions.filter(
            (r) =>
              !(
                r.comment_id === commentId &&
                r.player_id === currentPlayerId &&
                r.emoji === emoji
              )
          );
        } else {
          entry.reactions = [
            ...entry.reactions,
            {
              comment_id: commentId,
              player_id: currentPlayerId,
              emoji,
              created_at: new Date().toISOString(),
            },
          ];
        }
        setReactions([...entry.reactions]);
        return;
      }

      // Mise à jour optimiste immédiate
      const prevReactions = reactions;
      if (alreadyReacted) {
        setReactions((curr) =>
          curr.filter(
            (r) =>
              !(
                r.comment_id === commentId &&
                r.player_id === currentPlayerId &&
                r.emoji === emoji
              )
          )
        );
        const { error: delErr } = await supabase
          .from('round_comment_reactions')
          .delete()
          .eq('comment_id', commentId)
          .eq('player_id', currentPlayerId)
          .eq('emoji', emoji);
        if (delErr) {
          setReactions(prevReactions);
          setError('Impossible de mettre à jour cette réaction.');
        } else {
          patchRoundSocialCache(roundId, (prev) => ({
            ...prev,
            reactions: prev.reactions.filter(
              (r) =>
                !(
                  r.comment_id === commentId &&
                  r.player_id === currentPlayerId &&
                  r.emoji === emoji
                )
            ),
          }));
        }
      } else {
        const added: RoundCommentReaction = {
          comment_id: commentId,
          player_id: currentPlayerId,
          emoji,
          created_at: new Date().toISOString(),
        };
        setReactions((curr) => [...curr, added]);
        const { error: insErr } = await supabase.from('round_comment_reactions').insert({
          comment_id: commentId,
          player_id: currentPlayerId,
          emoji,
        });
        if (insErr) {
          setReactions(prevReactions);
          setError('Impossible de mettre à jour cette réaction.');
        } else {
          patchRoundSocialCache(roundId, (prev) => ({
            ...prev,
            reactions: [...prev.reactions, added],
          }));
        }
      }
    },
    [currentPlayerId, isDemo, reactions, roundId]
  );

  const uploadPhoto = useCallback(
    async (file: File, rawCaption?: string): Promise<PhotoUploadSummary> => {
      if (!currentPlayerId) {
        throw new Error('Connecte-toi pour ajouter une photo.');
      }
      if (photos.length >= MAX_PHOTOS_PER_ROUND) {
        throw new Error(`Maximum ${MAX_PHOTOS_PER_ROUND} photos par partie atteint.`);
      }

      setUploadingPhoto(true);
      setError(null);
      let optimized: OptimizedPhotoResult | null = null;
      try {
        optimized = await optimizeRoundPhoto(file);
        const caption = rawCaption?.trim() ? rawCaption.trim().slice(0, 140) : null;
        const uuid =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const storagePath = `${groupId}/${roundId}/${uuid}.${optimized.extension}`;

        if (isDemo || !supabase) {
          const entry = getDemoEntry(roundId);
          const created: RoundPhoto = {
            id: `demo-p-${Date.now()}`,
            round_id: roundId,
            group_id: groupId,
            player_id: currentPlayerId,
            storage_path: storagePath,
            caption,
            width: optimized.width,
            height: optimized.height,
            size_bytes: optimized.sizeBytes,
            mime_type: optimized.mimeType,
            created_at: new Date().toISOString(),
            signed_url: optimized.previewUrl,
          };
          entry.photos = [created, ...entry.photos];
          setPhotos([...entry.photos]);
          return {
            originalSizeBytes: optimized.originalSizeBytes,
            sizeBytes: optimized.sizeBytes,
            savingsPercent: optimized.savingsPercent,
            mimeType: optimized.mimeType,
          };
        }

        const sb = supabase;
        const { error: uploadErr } = await sb.storage
          .from(PHOTO_BUCKET)
          .upload(storagePath, optimized.blob, {
            contentType: optimized.mimeType,
            cacheControl: '31536000',
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(
            isMissingTableOrBucketError(uploadErr)
              ? "L'ajout de photos sera actif juste après la mise à jour du club."
              : "Impossible d'envoyer la photo. Vérifie ta connexion et réessaie."
          );
        }

        const { data: row, error: dbErr } = await sb
          .from('round_photos')
          .insert({
            round_id: roundId,
            group_id: groupId,
            player_id: currentPlayerId,
            storage_path: storagePath,
            caption,
            width: optimized.width,
            height: optimized.height,
            size_bytes: optimized.sizeBytes,
            mime_type: optimized.mimeType,
          })
          .select(
            'id, round_id, group_id, player_id, storage_path, caption, width, height, size_bytes, mime_type, created_at'
          )
          .single();

        if (dbErr) {
          // Nettoyage du fichier orphelin si l'insertion échoue
          await sb.storage.from(PHOTO_BUCKET).remove([storagePath]);
          throw new Error("Impossible d'enregistrer la photo sur cette partie.");
        }

        // Met en cache le blob localement immédiatement (0 egress Storage sur l'upload)
        const cachedBlobUrl = await cachePhotoBlob(storagePath, optimized.blob);
        URL.revokeObjectURL(optimized.previewUrl);

        const createdPhoto: RoundPhoto = {
          ...(row as RoundPhoto),
          signed_url: cachedBlobUrl,
        };

        setPhotos((prev) => [createdPhoto, ...prev]);
        patchRoundSocialCache(roundId, (prev) => ({
          ...prev,
          photos: [createdPhoto, ...prev.photos],
        }));

        return {
          originalSizeBytes: optimized.originalSizeBytes,
          sizeBytes: optimized.sizeBytes,
          savingsPercent: optimized.savingsPercent,
          mimeType: optimized.mimeType,
        };
      } catch (err) {
        if (optimized && !(isDemo || !supabase)) {
          URL.revokeObjectURL(optimized.previewUrl);
        }
        throw err;
      } finally {
        setUploadingPhoto(false);
      }
    },
    [currentPlayerId, groupId, isDemo, photos.length, roundId]
  );

  const deletePhoto = useCallback(
    async (photo: RoundPhoto) => {
      setError(null);
      if (isDemo || !supabase) {
        const entry = getDemoEntry(roundId);
        entry.photos = entry.photos.filter((p) => p.id !== photo.id);
        setPhotos([...entry.photos]);
        return;
      }

      const prevPhotos = photos;
      setPhotos((curr) => curr.filter((p) => p.id !== photo.id));

      const { error: dbErr } = await supabase
        .from('round_photos')
        .delete()
        .eq('id', photo.id);

      if (dbErr) {
        setPhotos(prevPhotos);
        setError('Impossible de supprimer cette photo.');
        return;
      }

      patchRoundSocialCache(roundId, (prev) => ({
        ...prev,
        photos: prev.photos.filter((p) => p.id !== photo.id),
      }));

      // Libère immédiatement le cache local et l'espace disque serveur associé
      void deleteCachedPhoto(photo.storage_path);
      await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
    },
    [isDemo, photos, roundId]
  );

  const reload = useCallback(() => load(true), [load]);

  return {
    comments,
    reactions,
    photos,
    loading,
    error,
    submittingComment,
    uploadingPhoto,
    addComment,
    deleteComment,
    toggleReaction,
    uploadPhoto,
    deletePhoto,
    reload,
  };
}
