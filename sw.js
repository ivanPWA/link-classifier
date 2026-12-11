// 超連結分類 service worker：只快取 App 外殼，不快取使用者資料。
// 更新檔案後請把 CACHE_VERSION 往上加，舊快取會在啟用時清掉。
const CACHE_VERSION = "v13";
const CACHE_NAME = "link-classifier-" + CACHE_VERSION;
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192-v2.png",
  "./icon-512-v2.png",
  "./icon-maskable-512-v2.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith("link-classifier-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 分享目標與一般開啟：導覽請求優先走網路，離線時回外殼。
  // 注意：分享參數在 query string 裡，離線回外殼時 query 仍保留在網址上，
  // 頁面載入後會讀 title/text/url 自動存入。
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("./index.html", { ignoreSearch: true }))
    );
    return;
  }

  // 同源靜態檔：快取優先，背景更新。
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
  // 跨源請求（地圖圖磚、Leaflet CDN、抓標題）一律走網路，不快取使用者資料。
});
