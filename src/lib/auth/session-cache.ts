import { User } from '@/types';

interface CachedSessionEntry {
  user: User;
  expiresAt: number;
  loaderRef: unknown;
}

declare global {
  var __edusphereAuthUserCache: Map<number, CachedSessionEntry> | undefined;
}

const DEFAULT_TTL_MS = 15_000;
const MAX_CACHE_ENTRIES = 2_000;

function getCacheStore(): Map<number, CachedSessionEntry> {
  if (!globalThis.__edusphereAuthUserCache) {
    globalThis.__edusphereAuthUserCache = new Map<number, CachedSessionEntry>();
  }
  return globalThis.__edusphereAuthUserCache;
}

function resolveTtlMs(): number {
  const raw = process.env.AUTH_SESSION_CACHE_TTL_MS?.trim();
  if (!raw) return DEFAULT_TTL_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_TTL_MS;
  return parsed;
}

/**
 * Returns a short-lived cached User record ONLY when the loader function
 * reference matches (preventing stale cache hits under test mocks) and TTL has
 * not expired. Callers still verify token_version, account_status, and role.
 */
export function getCachedAuthUser(
  userId: number,
  loaderRef: unknown
): User | null {
  const ttlMs = resolveTtlMs();
  if (ttlMs <= 0) return null;

  const store = getCacheStore();
  const entry = store.get(userId);
  if (!entry) return null;

  if (entry.loaderRef !== loaderRef || Date.now() >= entry.expiresAt) {
    store.delete(userId);
    return null;
  }

  // Touch LRU insertion order
  store.delete(userId);
  store.set(userId, entry);
  return entry.user;
}

export function setCachedAuthUser(
  userId: number,
  user: User,
  loaderRef: unknown
): void {
  const ttlMs = resolveTtlMs();
  if (ttlMs <= 0) return;

  const store = getCacheStore();
  if (store.size >= MAX_CACHE_ENTRIES && !store.has(userId)) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }

  store.set(userId, {
    user,
    expiresAt: Date.now() + ttlMs,
    loaderRef,
  });
}

export function invalidateAuthUserCache(userId: number): void {
  getCacheStore().delete(userId);
}

export function clearAllAuthUserCache(): void {
  getCacheStore().clear();
}
