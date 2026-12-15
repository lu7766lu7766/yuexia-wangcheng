/* 月下網城 PWA service worker：預快取遊戲檔案，離線可玩。
   改版時 bump CACHE_VERSION，舊快取會在 activate 清掉。 */
const CACHE_VERSION = "yuexia-v16";
const CORE_CACHE = CACHE_VERSION + "-core";
const RUNTIME_CACHE = CACHE_VERSION + "-runtime";
const PHASER_CDN = "assets/phaser.min.js?v=16";
const PRECACHE = [
  "./",
  "index.html?v=16",
  "style.css?v=16",
  "game.js?v=16",
  "pwa.js?v=16",
  "manifest.webmanifest?v=16",
  "assets/phaser.min.js?v=16",
  "assets/hd12/bat.webp",
  "assets/hd12/boss-clean.webp",
  "assets/hd12/boss-messenger.webp",
  "assets/hd12/candle.webp",
  "assets/hd12/corridor-far.webp",
  "assets/hd12/corridor-fore.webp",
  "assets/hd12/corridor-mid.webp",
  "assets/hd12/door-boss.webp",
  "assets/hd12/door-lit.webp",
  "assets/hd12/door.webp",
  "assets/hd12/enemy-gargoyle.webp",
  "assets/hd12/enemy-grimoire.webp",
  "assets/hd12/enemy-letter-imp.webp",
  "assets/hd14/fx-slash-hd.webp",
  "assets/hd14/fx-hit-hd.webp",
  "assets/hd13/floor-hd.webp",
  "assets/hd13/ui-stone.webp",
  "assets/hd12/heart.webp",
  "assets/hd12/hero-appraiser-f.webp",
  "assets/hd12/hero-appraiser-m.webp",
  "assets/hd12/hero-builder-f.webp",
  "assets/hd12/hero-builder-m.webp",
  "assets/hd12/hero-mechanic-f.webp",
  "assets/hd12/hero-mechanic-m.webp",
  "assets/hd14/ico-bat.webp",
  "assets/hd14/ico-mist.webp",
  "assets/hd14/ico-wolf.webp",
  "assets/hd12/menu-castle.webp",
  "assets/hd12/mist.webp",
  "assets/hd14/portrait-appraiser-f.webp",
  "assets/hd14/portrait-appraiser-m.webp",
  "assets/hd14/portrait-builder-f.webp",
  "assets/hd14/portrait-builder-m.webp",
  "assets/hd14/portrait-mechanic-f.webp",
  "assets/hd14/portrait-mechanic-m.webp",
  "assets/hd12/room-clean.webp",
  "assets/hd12/select-hall.webp",
  "assets/hd14/weapon-appraiser.webp",
  "assets/hd14/weapon-builder.webp",
  "assets/hd14/weapon-mechanic.webp",
  "assets/hd12/wolf.webp",
  "assets/hd15/hero-builder-m-atk.webp",
  "assets/hd15/hero-builder-f-atk.webp",
  "assets/hd15/hero-mechanic-m-atk.webp",
  "assets/hd15/hero-mechanic-f-atk.webp",
  "assets/hd15/hero-appraiser-m-atk.webp",
  "assets/hd15/hero-appraiser-f-atk.webp",
  "assets/ui/icon-192.png",
  "assets/ui/icon-512.png",
  "assets/ui/icon-maskable-512.png",
  "assets/ui/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  // 立刻接管：不要等預快取跑完，否則手機會繼續被舊 SW 餵舊版畫面
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    // 逐檔快取：單檔失敗不拖垮整包安裝
    await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
    // Phaser CDN 一併預快取，離線也能進探索畫面
    try { await cache.add(PHASER_CDN); } catch (e) { /* 首次連線時 runtime 再補 */ }
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(CACHE_VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isPhaser = req.url === PHASER_CDN;
  if (!sameOrigin && !isPhaser) return;

  // 導覽請求（含 ?mode=student）：網路優先拿新版，離線退回快取首頁
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CORE_CACHE);
        cache.put("index.html?v=16", fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(CORE_CACHE);
        return (await cache.match("index.html?v=16")) || (await cache.match("index.html", { ignoreSearch: true })) || (await cache.match("./")) || Response.error();
      }
    })());
    return;
  }

  // 程式碼檔案：網路優先拿新版（舊策略 ignoreSearch 會讓 ?v=16 仍命中舊快取），離線才退回快取
  if (/\/(style\.css|game\.js|pwa\.js|manifest\.webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CORE_CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch (e) {
        return (await cache.match(req, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }

  // 其餘靜態檔案（圖片等）：快取優先，背景更新（stale-while-revalidate）
  event.respondWith((async () => {
    const cache = await caches.open(sameOrigin ? CORE_CACHE : RUNTIME_CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  })());
});
