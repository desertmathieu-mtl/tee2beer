import type {
  Course,
  CourseReview,
  CourseWishlistItem,
  CourseWishlistVote,
  Group,
  GroupMember,
  HeadToHeadDuel,
  Hole,
  Player,
  PlayerStat,
  Round,
  RoundBadge,
  RoundPlayer,
  RoundScore,
  SeasonTitle,
} from './database.types';

export const DATA_CACHE_DB_NAME = 'tee2beer-data-cache-v1';
export const DATA_CACHE_DB_VERSION = 1;
export const DATA_CACHE_SCHEMA_VERSION = 1;

const STORE_SNAPSHOTS = 'snapshots';
const STORE_ROUND_SCORES = 'round_scores';
const STORE_META = 'meta';

export interface GroupSyncVersions {
  user_groups_version: string;
  members_version: string;
  courses_version: string;
  reviews_version: string;
  rounds_version: string;
}

export interface SyncDiffResult {
  anyChanged: boolean;
  userGroups: boolean;
  members: boolean;
  courses: boolean;
  reviews: boolean;
  rounds: boolean;
}

export interface CachedGroupSnapshot {
  key: string; // `${userId}:${groupId}`
  schemaVersion: number;
  userId: string;
  groupId: string;
  savedAt: number;
  versions: GroupSyncVersions | null;
  currentPlayer: Player;
  groups: Group[];
  members: GroupMember[];
  courses: Course[];
  holes: Hole[];
  holesVersion: string | null;
  reviews: CourseReview[];
  courseWishlist: CourseWishlistItem[];
  courseWishlistVotes: CourseWishlistVote[];
  rounds: Round[];
  roundPlayers: RoundPlayer[];
  roundBadges: RoundBadge[];
  playerStats: PlayerStat[];
  duelsBySeason: Record<number, HeadToHeadDuel[]>;
  seasonTitlesByYear: Record<number, SeasonTitle[]>;
}

export interface CachedRoundScoresEntry {
  key: string; // `${userId}:${roundId}`
  userId: string;
  groupId: string;
  roundId: string;
  updatedAt: string | null;
  scores: RoundScore[];
  savedAt: number;
}

interface MetaEntry {
  key: string;
  value: string;
  updatedAt: number;
}

/**
 * Compare les empreintes locales et serveur par bloc afin de ne télécharger
 * que les tranches réellement modifiées depuis la dernière ouverture.
 */
export function diffSyncVersions(
  cached: GroupSyncVersions | null | undefined,
  remote: GroupSyncVersions
): SyncDiffResult {
  if (!cached) {
    return {
      anyChanged: true,
      userGroups: true,
      members: true,
      courses: true,
      reviews: true,
      rounds: true,
    };
  }
  const userGroups = cached.user_groups_version !== remote.user_groups_version;
  const members = cached.members_version !== remote.members_version;
  const courses = cached.courses_version !== remote.courses_version;
  const reviews = cached.reviews_version !== remote.reviews_version;
  const rounds = cached.rounds_version !== remote.rounds_version;
  return {
    anyChanged: userGroups || members || courses || reviews || rounds,
    userGroups,
    members,
    courses,
    reviews,
    rounds,
  };
}

/**
 * Retourne uniquement les `round_id` absents du cache local ou dont le
 * `updated_at` serveur a changé (évite de retélécharger tout l'historique `round_scores`).
 */
export function findStaleScoreRoundIds(
  rounds: Round[],
  cachedByRoundId: Record<string, CachedRoundScoresEntry | undefined>
): string[] {
  const stale: string[] = [];
  for (const r of rounds) {
    const entry = cachedByRoundId[r.id];
    const remoteStamp = r.updated_at ?? r.created_at ?? null;
    if (!entry) {
      stale.push(r.id);
      continue;
    }
    if (remoteStamp && entry.updatedAt !== remoteStamp) {
      stale.push(r.id);
    }
  }
  return stale;
}

const IDB_TIMEOUT_MS = 1800;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      if (!db) dbPromise = null;
      resolve(db);
    };
    const timer = globalThis.setTimeout(() => finish(null), IDB_TIMEOUT_MS);

    try {
      const req = indexedDB.open(DATA_CACHE_DB_NAME, DATA_CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_ROUND_SCORES)) {
          const store = db.createObjectStore(STORE_ROUND_SCORES, { keyPath: 'key' });
          store.createIndex('by_user_group', ['userId', 'groupId'], { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        finish(db);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> {
  return openCacheDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val: T | null) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timer);
        resolve(val);
      };
      const timer = globalThis.setTimeout(() => finish(null), IDB_TIMEOUT_MS);

      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = action(store);
        req.onsuccess = () => finish(req.result ?? null);
        req.onerror = () => finish(null);
        tx.onabort = () => finish(null);
      } catch {
        finish(null);
      }
    });
  });
}

export function makeSnapshotKey(userId: string, groupId: string): string {
  return `${userId}:${groupId}`;
}

export function makeRoundScoreKey(userId: string, roundId: string): string {
  return `${userId}:${roundId}`;
}

export async function readLastActiveGroupId(userId: string): Promise<string | null> {
  const entry = await runTx<MetaEntry>(STORE_META, 'readonly', (store) =>
    store.get(`lastGroup:${userId}`)
  );
  return entry?.value ?? null;
}

export async function writeLastActiveGroupId(userId: string, groupId: string): Promise<void> {
  await runTx(STORE_META, 'readwrite', (store) =>
    store.put({
      key: `lastGroup:${userId}`,
      value: groupId,
      updatedAt: Date.now(),
    } satisfies MetaEntry)
  );
}

export async function readCachedGroupSnapshot(
  userId: string,
  groupId: string
): Promise<CachedGroupSnapshot | null> {
  const snap = await runTx<CachedGroupSnapshot>(STORE_SNAPSHOTS, 'readonly', (store) =>
    store.get(makeSnapshotKey(userId, groupId))
  );
  if (!snap || snap.schemaVersion !== DATA_CACHE_SCHEMA_VERSION) return null;
  return snap;
}

export async function writeCachedGroupSnapshot(
  snapshot: Omit<CachedGroupSnapshot, 'key' | 'schemaVersion' | 'savedAt'>
): Promise<void> {
  const record: CachedGroupSnapshot = {
    ...snapshot,
    key: makeSnapshotKey(snapshot.userId, snapshot.groupId),
    schemaVersion: DATA_CACHE_SCHEMA_VERSION,
    savedAt: Date.now(),
  };
  await runTx(STORE_SNAPSHOTS, 'readwrite', (store) => store.put(record));
}

export async function readCachedRoundScores(
  userId: string,
  roundId: string
): Promise<CachedRoundScoresEntry | null> {
  return runTx<CachedRoundScoresEntry>(STORE_ROUND_SCORES, 'readonly', (store) =>
    store.get(makeRoundScoreKey(userId, roundId))
  );
}

export async function readAllCachedRoundScoresForGroup(
  userId: string,
  groupId: string
): Promise<Record<string, CachedRoundScoresEntry>> {
  const db = await openCacheDb();
  if (!db) return {};

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ROUND_SCORES, 'readonly');
      const store = tx.objectStore(STORE_ROUND_SCORES);
      const index = store.index('by_user_group');
      const req = index.getAll([userId, groupId]);
      req.onsuccess = () => {
        const rows = (req.result ?? []) as CachedRoundScoresEntry[];
        const map: Record<string, CachedRoundScoresEntry> = {};
        for (const row of rows) {
          map[row.roundId] = row;
        }
        resolve(map);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function writeCachedRoundScoresBatch(
  entries: Array<Omit<CachedRoundScoresEntry, 'key' | 'savedAt'>>
): Promise<void> {
  if (entries.length === 0) return;
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ROUND_SCORES, 'readwrite');
      const store = tx.objectStore(STORE_ROUND_SCORES);
      const now = Date.now();
      for (const entry of entries) {
        const record: CachedRoundScoresEntry = {
          ...entry,
          key: makeRoundScoreKey(entry.userId, entry.roundId),
          savedAt: now,
        };
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteCachedRoundScores(userId: string, roundId: string): Promise<void> {
  await runTx(STORE_ROUND_SCORES, 'readwrite', (store) =>
    store.delete(makeRoundScoreKey(userId, roundId))
  );
}

/**
 * Purge intégralement les caches IndexedDB (snapshots, scores, méta).
 * Appelé à la déconnexion pour garantir l'étanchéité entre utilisateurs sur un même appareil.
 */
export async function clearAllPersistentDataCaches(): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_ROUND_SCORES, STORE_META], 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).clear();
      tx.objectStore(STORE_ROUND_SCORES).clear();
      tx.objectStore(STORE_META).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
