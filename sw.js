/* همراه درس — Service Worker
 * Shell cache + runtime cache for same-origin and CORS-enabled CDN assets.
 * Keeps other applications' caches untouched and supports safe upgrades.
 */
'use strict';
const CACHE_PREFIX = 'hamrah-dars-';
const CACHE_VERSION = 'v13';
const SHELL_CACHE = CACHE_PREFIX + CACHE_VERSION + '-shell';
const RUNTIME_CACHE = CACHE_PREFIX + CACHE_VERSION + '-runtime';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg',
  './apple-touch-icon.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isCacheable(response) {
  return response && response.ok &&
    (response.type === 'basic' || response.type === 'cors' || response.type === 'default');
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.url.startsWith('chrome-extension:')) return;

  const url = new URL(request.url);
  // Never intercept other origins' navigations; CDN subresources are cached after
  // a successful CORS/basic fetch so libraries and OCR language assets can persist.
  const sameOrigin = url.origin === self.location.origin;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (isCacheable(response)) {
          const cache = await caches.open(SHELL_CACHE);
          cache.put('./index.html', response.clone()).catch(() => {});
        }
        return response;
      } catch (_) {
        return (await caches.match(request)) ||
          (await caches.match('./index.html')) ||
          Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (isCacheable(response)) {
        const cache = await caches.open(sameOrigin ? SHELL_CACHE : RUNTIME_CACHE);
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (_) {
      return cached || Response.error();
    }
  })());
});
