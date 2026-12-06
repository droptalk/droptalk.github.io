// TRASSA: Service Worker (ТЗ 1.2а, 3.3). Сетевого кода нет, кроме загрузки своего списка файлов при установке.
// Живёт без CSP (заголовков на Pages нет), поэтому tools/build.mjs проверяет: ни importScripts, ни eval, ни чужих адресов.
'use strict';
const VERSION = "1.2a";
const FILES = ["./","sw.js","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png"];
const CACHE = 'trassa-' + VERSION;
const scope = () => new URL('./', self.registration.scope).href;

// Установка: файлы скачиваются мимо HTTP-кэша. Если VERSION в скачанном ./ другой — CDN отдал смесь версий: отказ.
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const res = await Promise.all(FILES.map(f => fetch(new URL(f, scope()).href, { cache: 'reload', credentials: 'omit', redirect: 'error' })));
    if (res.some(r => !r.ok)) throw new Error('файл не скачан');
    const page = await res[0].clone().text();
    const m = page.match(/<meta name="trassa-version" content="([^"]*)">/);
    if (!m || m[1] !== VERSION) throw new Error('смесь версий');
    const c = await caches.open(CACHE);
    await Promise.all(FILES.map((f, i) => c.put(new URL(f, scope()).href, res[i])));
  })());
});
// Новая версия включается при следующем запуске (без skipWaiting); старые кэши удаляются после активации.
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('trassa-') && k !== CACHE) await caches.delete(k);
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (u.origin !== self.location.origin || req.method !== 'GET') return;       // чужие адреса, HEAD (время), WebSocket — мимо
  const base = scope();
  if (req.mode === 'navigate') {                                                 // любая навигация в своей области — ./ из кэша
    if (!u.href.startsWith(base)) return;
    e.respondWith(caches.open(CACHE).then(c => c.match(base)).then(r => r || fetch(req)));
    return;
  }
  if (u.search) return;                                                          // ./?t=… и прочие запросы с параметрами — мимо
  const name = u.href.startsWith(base) ? u.href.slice(base.length) || './' : null;
  if (name === null || !FILES.includes(name === '' ? './' : name)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(u.href)).then(r => r || fetch(req)));
});
