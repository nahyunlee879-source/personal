/* ============================================================
 * sw.js — NAYU Lang v3.0.0 서비스 워커 (오프라인 앱 셸 + 시드·리더 캐시 + 3D·버터 컷아웃·픽셀 루아·폰트 에셋)
 * ------------------------------------------------------------
 * 전략
 *  - 앱 셸(HTML/CSS/JS/아이콘/manifest/seed/3D·버터·픽셀 루아 png/폰트): precache + stale-while-revalidate
 *  - 동일 출처 정적 자산: cache-first (없으면 network → cache)
 *  - 페이지 내비게이션: network-first → 실패 시 캐시된 index.html
 *  - 외부 도메인(공식 콘텐츠 링크·오디오): 가로채지 않음
 * 버전 문자열을 올리면 activate에서 옛 캐시를 지운다.
 * ============================================================ */
const VERSION = 'v3.1.0';
const CACHE = 'nayu-lang-' + VERSION;
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './fsrs.js',
  './store.js',
  './ui.js',
  './langs.js',
  './gamification.js',
  './character.js',
  './curriculum.js',
  './stats.js',
  './planner.js',
  './butter.js',
  './routine.js',
  './anchors.js',
  './shell.js',
  './views/today.js',
  './views/review.js',
  './views/learn.js',
  './views/grammar.js',
  './views/library.js',
  './views/mining.js',
  './views/speak.js',
  './views/play.js',
  './views/drops.js',
  './views/cloze.js',
  './views/dictation.js',
  './views/reader.js',
  './views/me.js',
  './views/session.js',
  './views/roadmap.js',
  './views/weak.js',
  './views/order.js',
  './views/tdaf.js',
  './data/seed.json',
  './data/reader.json',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/lua/lua_idle.png',
  './assets/lua/lua_cheer.png',
  './assets/lua/lua_praise.png',
  './assets/lua/lua_remind.png',
  './assets/lua/lua_headset.png',
  './assets/lua/lua_glasses.png',
  './assets/lua/lua_scarf.png',
  './assets/lua/lua_nib.png',
  './assets/lua_pixel/lua_idle.png',
  './assets/lua_pixel/lua_cheer.png',
  './assets/lua_pixel/lua_praise.png',
  './assets/lua_pixel/lua_remind.png',
  './assets/lua_pixel/lua_headset.png',
  './assets/lua_pixel/lua_glasses.png',
  './assets/lua_pixel/lua_scarf.png',
  './assets/lua_pixel/lua_nib.png',
  './assets/lua_butter/lua_idle.png',
  './assets/lua_butter/lua_cheer.png',
  './assets/lua_butter/lua_praise.png',
  './assets/lua_butter/lua_remind.png',
  './assets/lua_butter/lua_headset.png',
  './assets/lua_butter/lua_glasses.png',
  './assets/lua_butter/lua_scarf.png',
  './assets/lua_butter/lua_nib.png',
  './assets/fonts/Galmuri11.woff2',
  './assets/fonts/Galmuri11-Bold.woff2',
  './assets/fonts/PressStart2P.woff2',
  './assets/fonts/CormorantGaramond-SemiBold.woff2',
  './assets/fonts/CormorantGaramond-MediumItalic.woff2',
  './assets/fonts/Parisienne-Regular.woff2',
  './audio/ep1.mp3',
  './audio/ep2.mp3',
  './audio/ep3.mp3',
  './audio/ep4.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('nayu-lang-') && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 공식 콘텐츠 링크는 그대로 네트워크

  // 페이지 내비게이션: network-first, offline fallback → cached index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 그 외 동일 출처 자산: cache-first → network → cache 저장
  event.respondWith(
    caches.match(req, { ignoreSearch: false }).then((cached) => {
      if (cached) {
        // 백그라운드에서 조용히 갱신 (stale-while-revalidate)
        event.waitUntil(
          fetch(req).then((res) => {
            if (res && res.ok) return caches.open(CACHE).then((c) => c.put(req, res.clone()));
          }).catch(() => {})
        );
        return cached;
      }
      return fetch(req).then((res) => {
        if (res && res.ok && url.pathname.match(/\.(js|css|json|html|png|svg|webmanifest|mp3)$/)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
