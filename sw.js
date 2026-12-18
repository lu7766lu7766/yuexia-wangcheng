/* 雲城協奏曲 PWA service worker：預快取遊戲檔案，離線可玩。
   改版時 bump CACHE_VERSION，舊快取會在 activate 清掉。 */
const CACHE_PREFIX = "yuexia-v";
const CACHE_VERSION = CACHE_PREFIX + "32";
const CORE_CACHE = CACHE_VERSION + "-core";
const PRECACHE = [
  "./",
  "index.html?v=32",
  "style.css?v=32",
  "prologue.js?v=32",
  "game.js?v=32",
  "pwa.js?v=32",
  "manifest.webmanifest?v=32",
  "assets/phaser.min.js?v=32",
  "assets/hd12/bat.webp",
  "assets/hd12/boss-clean.webp",
  "assets/hd12/boss-messenger.webp",
  "assets/hd12/candle.webp",
  "assets/hd12/corridor-far.webp",
  "assets/hd12/corridor-fore.webp",
  "assets/hd12/corridor-mid.webp",
  "assets/hd27/door-boss.webp",
  "assets/hd27/door-lit.webp",
  "assets/hd27/door.webp",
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
  "assets/hd20/hero-appraiser-f-walk.webp",
  "assets/hd20/hero-appraiser-f-attack.webp",
  "assets/hd20/hero-appraiser-f-hurt.webp",
  "assets/hd20/hero-appraiser-m-walk.webp",
  "assets/hd20/hero-appraiser-m-attack.webp",
  "assets/hd20/hero-appraiser-m-hurt.webp",
  "assets/hd20/hero-builder-f-walk.webp",
  "assets/hd20/hero-builder-f-attack.webp",
  "assets/hd20/hero-builder-f-hurt.webp",
  "assets/hd20/hero-builder-m-walk.webp",
  "assets/hd20/hero-builder-m-attack.webp",
  "assets/hd20/hero-builder-m-hurt.webp",
  "assets/hd20/hero-mechanic-f-walk.webp",
  "assets/hd20/hero-mechanic-f-attack.webp",
  "assets/hd20/hero-mechanic-f-hurt.webp",
  "assets/hd20/hero-mechanic-m-walk.webp",
  "assets/hd20/hero-mechanic-m-attack.webp",
  "assets/hd20/hero-mechanic-m-hurt.webp",
  "assets/hd23/hero-builder-m-jump.webp",
  "assets/hd23/hero-builder-m-attack2.webp",
  "assets/hd23/hero-builder-f-jump.webp",
  "assets/hd23/hero-builder-f-attack2.webp",
  "assets/hd23/hero-mechanic-m-jump.webp",
  "assets/hd23/hero-mechanic-m-attack2.webp",
  "assets/hd23/hero-mechanic-f-jump.webp",
  "assets/hd23/hero-mechanic-f-attack2.webp",
  "assets/hd23/hero-appraiser-m-jump.webp",
  "assets/hd23/hero-appraiser-m-attack2.webp",
  "assets/hd23/hero-appraiser-f-jump.webp",
  "assets/hd23/hero-appraiser-f-attack2.webp",
  "assets/hd23/form-wolf-run.webp",
  "assets/hd23/form-bat-fly.webp",
  "assets/hd23/form-mist-drift.webp",
  "assets/ui/moon-emblem.png",
  "assets/ui/divider.png",
  "assets/ui/arch-frame.png",
  "assets/ui/gem-blue.png",
  "assets/ui/gem-green.png",
  "assets/ui/gem-purple.png",
  "assets/ui/icon-192.png",
  "assets/ui/icon-512.png",
  "assets/ui/icon-maskable-512.png",
  "assets/ui/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    // 僅 v31 → v32 已確認素材相同。之後改版預設重新下載，避免沿用舊圖。
    const oldCache = CACHE_VERSION === "yuexia-v32" && await caches.has("yuexia-v31-core")
      ? await caches.open("yuexia-v31-core") : null;
    // 等所有寫入結束再判斷，避免不完整的新版取代可離線啟動的舊版。
    const results = await Promise.allSettled(PRECACHE.map(async (url) => {
      const versioned = url === "./" || url.includes("?v=");
      if (!versioned && oldCache) {
        const hit = await oldCache.match(url);
        if (hit && hit.ok) { await cache.put(url, hit); return; }
      }
      // 版本化檔案與首頁繞過 HTTP 快取，確保 v32 拿到新版
      await cache.add(versioned ? new Request(url, { cache: "reload" }) : url);
    }));
    const failure = results.find(result => result.status === "rejected");
    if (failure) {
      await caches.delete(CORE_CACHE);
      throw failure.reason;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && !k.startsWith(CACHE_VERSION + "-")).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 導覽請求（含 ?mode=student）：網路優先拿新版，離線退回快取首頁
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CORE_CACHE);
        if (fresh && fresh.ok) cache.put("index.html?v=32", fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(CORE_CACHE);
        return (await cache.match("index.html?v=32")) || (await cache.match("index.html", { ignoreSearch: true })) || (await cache.match("./")) || Response.error();
      }
    })());
    return;
  }

  // 程式碼檔案：網路優先拿新版（舊策略 ignoreSearch 會讓 ?v=32 仍命中舊快取），離線才退回快取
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

  // 其餘靜態檔案（圖片、Phaser 等）：快取優先，命中即不再連網重抓；未命中才抓並補進快取
  event.respondWith((async () => {
    const cache = await caches.open(CORE_CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(req);
    if (res && res.status === 200) cache.put(req, res.clone());
    return res;
  })());
});
