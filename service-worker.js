/* 五十音通勤練習：離線快取。改了任何檔案就把版本號 +1，手機才會更新。 */
const PREFIX = 'kana-trainer-';
const CACHE = PREFIX + 'v10';
const FILES = ['./', './index.html', './engine.js', './recog.js', './strokes.js', './audio.js', './audio.bin', './manifest.json', './icon-192.png', './icon-512.png'];
const fill = () => caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))));

self.addEventListener('install', e => e.waitUntil(fill().then(() => self.skipWaiting())));

// 同網域還有其他 App（和弦訓練），只清自己的舊快取
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

// 快取被別的 App 清掉時補回來
self.addEventListener('message', e => {
  if (e.data !== 'heal') return;
  e.waitUntil(caches.open(CACHE).then(c => c.keys()).then(k => k.length < FILES.length ? fill() : 0).catch(() => {}));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then(c => c.match(e.request, { ignoreSearch: true }))
    .then(hit => hit || fetch(e.request)));
});
