/* 우리 가족 현황판 서비스워커 — 앱 껍데기는 오프라인에서도 열립니다 */
const CACHE = "wb-v28";
const LOCAL = [
  "./",
  "index.html",
  "css/style.css",
  "js/app.js",
  "js/config.js",
  "js/db.js",
  "js/util.js",
  "js/home-sections.js",
  "js/store.js",
  "js/games-data.js",
  "js/korea-map.js",
  "js/korea-map-paths.js",
  "js/views/home.js",
  "js/views/schedule.js",
  "js/views/chat.js",
  "js/views/trips.js",
  "js/views/games.js",
  "js/views/settings.js",
  "js/views/notices.js",
  "js/views/prep.js",
  "js/views/praise.js",
  "js/views/days.js",
  "js/weather.js",
  "manifest.json",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.allSettled(LOCAL.map((u) => c.add(new Request(u, { cache: "reload" })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    // 이 앱의 옛 버전 캐시만 지운다 (같은 주소의 비서실 캐시는 건드리지 않음)
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("wb-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 실시간 DB 통신은 서비스워커가 관여하지 않습니다
  if (url.hostname.includes("firebaseio.com") || url.hostname.includes("firebasedatabase.app") || url.hostname.includes("firebaseapp.com")) return;

  // 화면 이동: 네트워크 우선, 실패하면 캐시된 index.html
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put("index.html", copy)).catch(() => {});
        return res;
      }).catch(() => caches.match("index.html"))
    );
    return;
  }

  // 같은 사이트 파일: 네트워크 우선(항상 최신), 오프라인이면 캐시
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
    );
    return;
  }

  // CDN(Leaflet, Firebase SDK, 지도 타일): 네트워크 우선, 실패하면 캐시
  e.respondWith(
    fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
