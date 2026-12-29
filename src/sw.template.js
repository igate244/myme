// ビルド時にキャッシュ名とプリキャッシュ一覧が埋め込まれる（build.mjs）
const CACHE = 'myme-__VERSION__';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('myme-') && k !== CACHE && k !== 'myme-sdk' && k !== 'myme-photo-thumbs').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase の SDK（gstatic）は一度読んだらキャッシュして、オフラインでも起動できるようにする
  if (url.host === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(
      caches.open('myme-sdk').then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => (res.ok && c.put(req, res.clone()), res))),
      ),
    );
    return;
  }
  if (url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/')) return; // Firebase の通信などはそのままネットへ

  // 画面遷移：ネット優先（新しい版をすぐ反映）。電波が弱くて返事が遅い・つながらないときは、控えで開く
  // 控えの画面は、この版の JS・CSS とそろえておく（新しい版の画面だけ混ぜると、次にオフラインで開けなくなる）
  if (req.mode === 'navigate') {
    const net = fetch(req);
    const kept = () => caches.open(CACHE).then((c) => c.match('./'));
    const late = new Promise((ok) => setTimeout(ok, 2500)).then(kept);
    e.respondWith(
      Promise.race([net.then((res) => (res.ok ? res : Promise.reject(res))), late])
        .then((res) => res || net)
        .catch(() => kept().then((hit) => hit || net)),
    );
    return;
  }

  // それ以外（ハッシュ付きJS/CSS・アイコン）：キャッシュ優先
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
