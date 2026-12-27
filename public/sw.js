const STATIC_CACHE = 'nexora-static-v2';
const API_CACHE = 'nexora-api-v2';
const OFFLINE_URL = '/offline';

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/maskable-192x192.png',
  '/icons/maskable-512x512.png',
  '/icons/apple-touch-icon.png',
];

const SAFE_READ_API_PATTERNS = [
  /^\/api\/courses$/,
  /^\/api\/courses\/enrolled$/,
  /^\/api\/courses\/\d+\/modules$/,
  /^\/api\/materials$/,
  /^\/api\/dashboard\/student$/,
  /^\/api\/dashboard\/teacher$/,
  /^\/api\/teacher\/courses\/\d+\/dashboard$/,
  /^\/api\/question-bank\/\d+$/,
];

const NEVER_CACHE_API_PREFIXES = [
  '/api/auth/',
  '/api/chat/',
  '/api/admin/',
  '/api/notifications',
  '/api/quizzes',
  '/api/attendance',
  '/api/uploads/',
];

function isSafeReadApiPath(pathname) {
  if (NEVER_CACHE_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  return SAFE_READ_API_PATTERNS.some((pattern) => pattern.test(pathname));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_ASSETS.map((asset) => cache.add(asset).catch(() => null))
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== API_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data.type === 'CLEAR_USER_CACHES') {
    event.waitUntil(caches.delete(API_CACHE));
  }
});

function isStaticAssetPath(pathname) {
  const isLocalDev =
    self.location.hostname === 'localhost' ||
    self.location.hostname === '127.0.0.1';
  if (!isLocalDev && pathname.startsWith('/_next/static/')) {
    return true;
  }
  return (
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/images/') ||
    pathname === '/favicon.svg' ||
    pathname === '/manifest.json'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // NEVER cache private uploads
  if (url.pathname.startsWith('/uploads/')) {
    return;
  }

  // Strictly bypass sensitive APIs; network-first + offline fallback only for explicit safe read allowlist
  if (url.pathname.startsWith('/api/')) {
    if (!isSafeReadApiPath(url.pathname)) {
      return;
    }

    event.respondWith(
      fetch(request)
        .then(async (response) => {
          const cacheControl =
            (response.headers && response.headers.get('Cache-Control')) || '';
          if (response.status === 401 || response.status === 403) {
            const cache = await caches.open(API_CACHE);
            await cache.delete(request);
          } else if (
            response.ok &&
            response.type === 'basic' &&
            !cacheControl.toLowerCase().includes('no-store')
          ) {
            const copy = response.clone();
            const cache = await caches.open(API_CACHE);
            await cache.put(request, copy);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(API_CACHE);
          const cached = await cache.match(request);
          return (
            cached ||
            new Response(
              JSON.stringify({
                success: false,
                message: 'You are offline and no cached copy is available.',
              }),
              {
                status: 503,
                headers: { 'Content-Type': 'application/json; charset=utf-8' },
              }
            )
          );
        })
    );
    return;
  }

  // Navigation requests: network-first, fallback to /offline when disconnected
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return (
          cachedOffline ||
          new Response('You are offline. Please check your connection.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
    return;
  }

  // Public static assets: stale-while-revalidate for fast loads + freshness
  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
