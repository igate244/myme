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
  if (url.origin === location.origin && url.pathname.startsWith('/video-play/')) {
    e.respondWith(playVideo(req, url.pathname.slice('/video-play/'.length)));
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

/* 動画を少しずつ再生する（src/utils/videoStream.ts）。どこから読むかは、そのたびに開いている画面に聞く */
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'video-ready' && e.ports[0]) e.ports[0].postMessage(true);
});

const askPage = (page, msg) =>
  new Promise((ok, no) => {
    const c = new MessageChannel();
    const timer = setTimeout(() => no(new Error('late')), 20000);
    c.port1.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data) ok(e.data);
      else no(new Error('unknown'));
    };
    page.postMessage(msg, [c.port2]);
  });

/* 頼まれた所より短く切って返しても、Chrome は続きをまた頼んでくる。ほか（Safari など）は、頼んだ所まで全部続けて来るのを待つことがある */
const SHORT_OK = /Chrome\//.test(self.navigator.userAgent);

const playVideo = async (req, id) => {
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || 'bytes=0-');
  if (!m) return new Response(null, { status: 416 });
  const from = Number(m[1]);
  const want = m[2] === '' ? null : Number(m[2]) + 1;
  try {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const part = async (at) => {
      const got = await Promise.any(pages.map((p) => askPage(p, { type: 'video-part', id, from: at, to: want })));
      if (got.failed) throw new Error('failed');
      if (!got.url) return got;
      const res = await fetch(got.url, { headers: got.headers, cache: 'no-store', signal: req.signal });
      if (!res.ok) throw new Error('failed');
      return { ...got, body: res.body };
    };
    const first = await part(from);
    if (!first.body) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${first.size}` } });
    const end = SHORT_OK ? first.to : Math.min(first.size, want === null ? first.size : want);
    return new Response(end === first.to ? first.body : joined(first, end, part), {
      status: 206,
      headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${from}-${end - 1}/${first.size}`, 'Content-Length': String(end - from), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
};

/* 少しずつ読んだものを、続けて1本に。向こうが受け取った分だけ、次を読む */
const joined = (first, end, part) => {
  let now = first;
  let reader = first.body.getReader();
  return new ReadableStream({
    async pull(c) {
      for (;;) {
        const { done, value } = await reader.read();
        if (!done) return c.enqueue(value);
        if (now.to >= end) return c.close();
        now = await part(now.to);
        if (!now.body) return c.error(new Error('short'));
        reader = now.body.getReader();
      }
    },
    cancel: (why) => reader.cancel(why),
  });
};
