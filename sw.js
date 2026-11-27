// Кэш оболочки приложения: открывается мгновенно и без сети.
// Скачанные треки лежат в отдельном кэше 'echohype-audio' — его при обновлении НЕ трогаем.
const CACHE = 'echohype-v4';
const SHELL = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && /^(echohype|ritm)-v\d+$/.test(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// скачанные треки: адрес …/offline/<id> отдаём из кэша 'echohype-audio' (с поддержкой перемотки, где возможно)
async function offlineResponse(req) {
  const c = await caches.open('echohype-audio');
  const r = await c.match(req.url);
  if (!r) return new Response('', { status: 404 });
  const range = req.headers.get('range');
  if (!range || r.type === 'opaque') return r;
  const b = await r.blob();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const s = +m[1] || 0, end = Math.min(m[2] ? +m[2] : b.size - 1, b.size - 1);
  return new Response(b.slice(s, end + 1), { status: 206, headers: {
    'Content-Type': r.headers.get('content-type') || 'audio/mpeg', 'Content-Range': `bytes ${s}-${end}/${b.size}`,
    'Content-Length': String(end - s + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === location.origin && u.pathname.includes('/offline/')) { e.respondWith(offlineResponse(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // музыка и каталоги — напрямую
  // сначала сеть (чтобы обновления приходили сразу), без сети — из кэша
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
