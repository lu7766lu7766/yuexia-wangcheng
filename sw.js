/* 月下網城 PWA service worker：預快取遊戲檔案，離線可玩。
   改版時 bump CACHE_VERSION，舊快取會在 activate 清掉。 */
const CACHE_VERSION = "yuexia-v7";
const CORE_CACHE = CACHE_VERSION + "-core";
const RUNTIME_CACHE = CACHE_VERSION + "-runtime";
const PHASER_CDN = "https://cdn.jsdelivr.net/npm/phaser@3.60.0/dist/phaser.min.js";
const PRECACHE = [
  "./",
  "index.html?v=7",
  "style.css?v=7",
  "game.js?v=7",
  "pwa.js?v=7",
  "manifest.webmanifest?v=7",
  "assets/bg2/boss-clean.webp",
  "assets/bg2/corridor-far.webp",
  "assets/bg2/corridor-fore.png",
  "assets/bg2/corridor-mid.png",
  "assets/bg2/door-lit.png",
  "assets/bg2/door.png",
  "assets/bg2/floor.png",
  "assets/bg2/menu-castle.webp",
  "assets/bg2/room-clean.webp",
  "assets/bg2/select-hall.webp",
  "assets/sprites2/README.md",
  "assets/sprites2/atlas.json",
  "assets/sprites2/bat.png",
  "assets/sprites2/boss-messenger.png",
  "assets/sprites2/candle.png",
  "assets/sprites2/enemies85.json",
  "assets/sprites2/enemy-gargoyle.png",
  "assets/sprites2/enemy-grimoire.png",
  "assets/sprites2/enemy-letter-imp.png",
  "assets/sprites2/fx-atlas.json",
  "assets/sprites2/fx-door-glow.png",
  "assets/sprites2/fx-dust.png",
  "assets/sprites2/fx-ember.png",
  "assets/sprites2/fx-heart-flash.png",
  "assets/sprites2/fx-hit-spark.png",
  "assets/sprites2/fx-impact-ring.png",
  "assets/sprites2/fx-letter-trail.png",
  "assets/sprites2/fx-light-pillar.png",
  "assets/sprites2/fx-magic-orb.png",
  "assets/sprites2/fx-particle.png",
  "assets/sprites2/fx-slash-appraiser.png",
  "assets/sprites2/fx-slash-builder.png",
  "assets/sprites2/fx-slash-mechanic.png",
  "assets/sprites2/fx-smoke.png",
  "assets/sprites2/heart.png",
  "assets/sprites2/hero-appraiser-f.png",
  "assets/sprites2/hero-appraiser-m.png",
  "assets/sprites2/hero-builder-f.png",
  "assets/sprites2/hero-builder-m.png",
  "assets/sprites2/hero-mechanic-f.png",
  "assets/sprites2/hero-mechanic-m.png",
  "assets/sprites2/mist.png",
  "assets/sprites2/skeleton.png",
  "assets/sprites2/wolf.png",
  "assets/portraits/appraiser-f.webp",
  "assets/portraits/appraiser-m.webp",
  "assets/portraits/builder-f.webp",
  "assets/portraits/builder-m.webp",
  "assets/portraits/mechanic-f.webp",
  "assets/portraits/mechanic-m.webp",
  "assets/ui/apple-touch-icon.png",
  "assets/ui/arch-frame.png",
  "assets/ui/dice-medallion.png",
  "assets/ui/divider.png",
  "assets/ui/frame-button.png",
  "assets/ui/frame-panel.png",
  "assets/ui/gem-blue.png",
  "assets/ui/gem-gold.png",
  "assets/ui/gem-green.png",
  "assets/ui/gem-purple.png",
  "assets/ui/gem-red.png",
  "assets/ui/icon-192.png",
  "assets/ui/icon-512.png",
  "assets/ui/icon-maskable-512.png",
  "assets/ui/moon-emblem.png",
  "assets/ui/parchment.png",
  "assets/ui/stained-glass.png",
  "assets/ui/stone-gold-tile.png",
  "assets/ui/stone-tile.png",
  "assets/ui/weapon-appraiser.png",
  "assets/ui/weapon-builder.png",
  "assets/ui/weapon-mechanic.png"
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
        cache.put("index.html?v=7", fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(CORE_CACHE);
        return (await cache.match("index.html?v=7")) || (await cache.match("index.html", { ignoreSearch: true })) || (await cache.match("./")) || Response.error();
      }
    })());
    return;
  }

  // 程式碼檔案：網路優先拿新版（舊策略 ignoreSearch 會讓 ?v=7 仍命中舊快取），離線才退回快取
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
