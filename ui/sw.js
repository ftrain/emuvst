// STELLATE 88's service worker: the screen offline, once it has been opened at its own site (docs/IPHONE.md).
// tools/build_pwa.mjs writes the deployable copy of ui/ and fills in VERSION (a hash of every file) and ASSETS (every
// file in the tree) below; this file as it is in ui/ (VERSION 'dev', no list) keeps what it fetches as it goes and
// asks the network first, so a page served straight from ui/ while working on it is never stale.
// A new deployment changes VERSION, so this file changes, so the browser installs it: it fetches the whole list into
// a new cache and only then takes over, and the old cache is deleted. A file is answered from the cache first.
'use strict';
const VERSION = 'dev'; /* @VERSION */
const ASSETS = []; /* @ASSETS */
const CACHE = 's88-' + VERSION;
const DEV = VERSION === 'dev';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // in pieces, so one slow file does not hold the rest; any file missing fails the install (and the old one stays)
    for (let i = 0; i < ASSETS.length; i += 8) await c.addAll(ASSETS.slice(i, i + 8).map(a => new Request(a, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('s88-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  // the page itself, whatever its query (?lores=1) or hash: index.html
  const key = r.mode === 'navigate' ? new URL('./', self.registration.scope).href : url.origin + url.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const fresh = async () => {
      const res = await fetch(r.mode === 'navigate' ? key : r);
      if (res.ok && res.status === 200) c.put(key, res.clone()).catch(() => {});
      return res;
    };
    if (DEV) { try { return await fresh(); } catch (x) { const hit = await c.match(key); if (hit) return hit; throw x; } }
    const hit = await c.match(key) || (r.mode === 'navigate' ? await c.match(new URL('index.html', self.registration.scope).href) : null);
    return hit || fresh();
  })());
});
