/* 雲城協奏曲 PWA service worker：預快取遊戲檔案，離線可玩。
   改版時 bump CACHE_VERSION，舊快取會在 activate 清掉。 */
const CACHE_PREFIX = "yuexia-v";
const CACHE_VERSION = CACHE_PREFIX + "80";
const CORE_CACHE = CACHE_VERSION + "-core";
const PRECACHE = [
  "assets/hd76/fx-star-burst.webp",
  "assets/hd76/fx-star-comet.webp",
  "assets/hd76/fx-star-sigil.webp",
  "assets/hd75/fx-quake-chunk.webp",
  "assets/hd75/fx-quake-dust.webp",
  "assets/hd75/fx-quake-rock.webp",
  "assets/hd75/hero-builder-f-quake.webp",
  "assets/hd75/hero-builder-m-quake.webp",
  "assets/hd73/hall-box.webp",
  "assets/hd73/hall-counter.webp",
  "assets/hd73/hall-desk.webp",
  "assets/hd73/hall-face.webp",
  "assets/hd73/hall-foe-face.webp",
  "assets/hd80/rest-room.webp",
  "assets/hd80/rest-font.webp",
  "assets/hd73/hall-gate.webp",
  "assets/hd73/hall-npc.webp",
  "assets/hd73/hall-tube.webp",
  "assets/hd73/map-book.webp",
  "assets/hd73/map-envelope.webp",
  "assets/hd73/map-face.webp",
  "assets/hd73/map-foe-face.webp",
  "assets/hd73/map-gate.webp",
  "assets/hd73/map-npc.webp",
  "assets/hd73/map-post.webp",
  "assets/hd73/map-sign.webp",
  "assets/hd73/reply-face.webp",
  "assets/hd73/reply-foe-face.webp",
  "assets/hd73/reply-foe.webp",
  "assets/hd73/reply-gate.webp",
  "assets/hd73/reply-letter.webp",
  "assets/hd73/reply-npc.webp",
  "assets/hd73/reply-quill.webp",
  "assets/hd73/reply-rubbing.webp",
  "assets/hd73/reply-slab.webp",
  "assets/hd73/sort-blue.webp",
  "assets/hd73/sort-face.webp",
  "assets/hd73/sort-foe-face.webp",
  "assets/hd73/sort-gate.webp",
  "assets/hd73/sort-green.webp",
  "assets/hd73/sort-npc.webp",
  "assets/hd73/sort-red.webp",
  "assets/hd73/sort-yellow.webp",
  "./",
  "index.html?v=80",
  "style.css?v=80",
  "prologue.js?v=80",
  "lesson.js?v=80",
  "gear.js?v=80",
  "level.js?v=80",
  "teacher.js?v=80",
  "slots.js?v=80",
  "gates.js?v=80",
  "quest-rooms.js?v=80",
  "quest-foes.js?v=80",
  "game.js?v=80",
  "boss.js?v=80",
  "quest.js?v=80",
  "jobs.js?v=80",
  "world.js?v=80",
  "music.js?v=80",
  "pwa.js?v=80",
  "manifest.webmanifest?v=80",
  "assets/phaser.min.js?v=80",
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
  "assets/hd53/form-wolf-low.webp",
  "assets/hd23/form-bat-fly.webp",
  "assets/hd23/form-mist-drift.webp",
  "assets/hd72/face-keeper.webp",
  "assets/hd72/face-statue.webp",
  "assets/hd72/keeper.webp",
  "assets/hd72/clock.webp",
  "assets/hd72/mirror.webp",
  "assets/hd72/lamp.webp",
  "assets/hd72/dovecote.webp",
  "assets/hd72/dove.webp",
  "assets/hd72/gate.webp",
  "assets/hd72/plinth.webp",
  "assets/hd72/brazier.webp",
  "assets/hd72/item-hourglass.webp",
  "assets/hd72/item-abacus.webp",
  "assets/hd72/item-notebook.webp",
  "assets/hd72/item-album.webp",
  "assets/hd72/item-market.webp",
  "assets/hd72/item-friend.webp",
  "assets/hd72/item-ship.webp",
  "assets/hd72/item-notice.webp",
  "assets/sprites2/boss-messenger.png",
  "assets/sprites2/fx-door-glow.png",
  "assets/sprites2/fx-dust.png",
  "assets/sprites2/fx-ember.png",
  "assets/sprites2/fx-heart-flash.png",
  "assets/sprites2/fx-hit-spark.png",
  "assets/sprites2/fx-impact-ring.png",
  "assets/sprites2/fx-letter-trail.png",
  "assets/sprites2/fx-light-pillar.png",
  "assets/sprites2/fx-particle.png",
  "assets/sprites2/fx-smoke.png",
  "assets/ui/dice-medallion.png",
  "assets/ui/frame-button.png",
  "assets/ui/frame-panel.png",
  "assets/ui/gem-gold.png",
  "assets/ui/gem-red.png",
  "assets/ui/parchment.png",
  "assets/ui/stained-glass.png",
  "assets/ui/stone-gold-tile.png",
  "assets/ui/stone-tile.png",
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

const OPTIONAL_PRECACHE = [
  /* v58 音效：缺檔時遊戲用內建合成音 */
  "assets/sfx58/bat-1.wav",
  "assets/sfx58/boom-1.wav",
  "assets/sfx58/crash-1.wav",
  "assets/sfx58/guard-1.wav",
  "assets/sfx58/guard-2.wav",
  "assets/sfx58/guard-3.wav",
  "assets/sfx58/hit-wrench-1.wav",
  "assets/sfx58/hit-wrench-2.wav",
  "assets/sfx58/hit-wrench-3.wav",
  "assets/sfx58/hit-wrench-4.wav",
  "assets/sfx58/land-1.wav",
  "assets/sfx58/land-2.wav",
  "assets/sfx58/land-3.wav",
  "assets/sfx58/quake-1.wav",
  "assets/sfx58/throw-wrench-1.wav",
  "assets/sfx58/throw-wrench-2.wav",
  "assets/sfx59/cast-bolt-1.wav",
  "assets/sfx59/cast-bolt-2.wav",
  "assets/sfx59/cast-bolt-3.wav",
  "assets/sfx59/cast-bolt-4.wav",
  "assets/sfx59/cast-heavy-1.wav",
  "assets/sfx59/cast-heavy-2.wav",
  "assets/sfx59/hit-magic-1.wav",
  "assets/sfx59/hit-magic-2.wav",
  "assets/sfx59/hit-magic-3.wav",
  "assets/sfx59/hit-magic-4.wav",
  "assets/sfx59/hit-magic-heavy-1.wav",
  "assets/sfx59/hit-magic-heavy-2.wav",
  "assets/sfx77/blades-1.wav",
  "assets/sfx77/boss-heavy-1.wav",
  "assets/sfx77/charge-1.wav",
  "assets/sfx77/charge-2.wav",
  "assets/sfx77/charge-3.wav",
  "assets/sfx77/crit-1.wav",
  "assets/sfx77/crit-2.wav",
  "assets/sfx77/dash-1.wav",
  "assets/sfx77/dash-2.wav",
  "assets/sfx77/dash-3.wav",
  "assets/sfx77/door-1.wav",
  "assets/sfx77/door-locked-1.wav",
  "assets/sfx77/foe-blade-1.wav",
  "assets/sfx77/foe-blade-2.wav",
  "assets/sfx77/foe-ink-1.wav",
  "assets/sfx77/foe-ink-2.wav",
  "assets/sfx77/foe-paper-1.wav",
  "assets/sfx77/foe-paper-2.wav",
  "assets/sfx77/foe-roar-1.wav",
  "assets/sfx77/foe-roar-2.wav",
  "assets/sfx77/foe-spell-1.wav",
  "assets/sfx77/foe-spell-2.wav",
  "assets/sfx77/foe-warn-1.wav",
  "assets/sfx77/gag-meow-1.wav",
  "assets/sfx77/gag-meow-2.wav",
  "assets/sfx77/gag-pop-1.wav",
  "assets/sfx77/gag-pop-2.wav",
  "assets/sfx77/gag-slap-1.wav",
  "assets/sfx77/gag-slap-2.wav",
  "assets/sfx77/gear-equip-1.wav",
  "assets/sfx77/gear-equip-2.wav",
  "assets/sfx77/heart-heal-1.wav",
  "assets/sfx77/hero-down-1.wav",
  "assets/sfx77/hero-revive-1.wav",
  "assets/sfx77/hit-claw-1.wav",
  "assets/sfx77/hit-claw-2.wav",
  "assets/sfx77/hit-claw-3.wav",
  "assets/sfx77/hit-hammer-1.wav",
  "assets/sfx77/hit-hammer-2.wav",
  "assets/sfx77/hit-hammer-3.wav",
  "assets/sfx77/hit-hammer-4.wav",
  "assets/sfx77/hurt-1.wav",
  "assets/sfx77/hurt-2.wav",
  "assets/sfx77/hurt-3.wav",
  "assets/sfx77/jump-1.wav",
  "assets/sfx77/jump-2.wav",
  "assets/sfx77/jump-3.wav",
  "assets/sfx77/kill-1.wav",
  "assets/sfx77/kill-2.wav",
  "assets/sfx77/kill-3.wav",
  "assets/sfx77/land-hard-1.wav",
  "assets/sfx77/land-hard-2.wav",
  "assets/sfx77/level-up-1.wav",
  "assets/sfx77/light-1.wav",
  "assets/sfx77/light-2.wav",
  "assets/sfx77/light-3.wav",
  "assets/sfx77/loot-get-1.wav",
  "assets/sfx77/mist-1.wav",
  "assets/sfx77/npc-talk-1.wav",
  "assets/sfx77/npc-talk-2.wav",
  "assets/sfx77/prop-bell-1.wav",
  "assets/sfx77/prop-spark-1.wav",
  "assets/sfx77/prop-spark-2.wav",
  "assets/sfx77/prop-stamp-1.wav",
  "assets/sfx77/prop-stamp-2.wav",
  "assets/sfx77/quiz-ok-1.wav",
  "assets/sfx77/quiz-wrong-1.wav",
  "assets/sfx77/revert-1.wav",
  "assets/sfx77/save-chime-1.wav",
  "assets/sfx77/shield-break-1.wav",
  "assets/sfx77/stage-clear-1.wav",
  "assets/sfx77/stars-1.wav",
  "assets/sfx77/swing-claw-1.wav",
  "assets/sfx77/swing-claw-2.wav",
  "assets/sfx77/swing-claw-3.wav",
  "assets/sfx77/swing-hammer-1.wav",
  "assets/sfx77/swing-hammer-2.wav",
  "assets/sfx77/swing-hammer-3.wav",
  "assets/sfx77/swing-hammer-4.wav",
  "assets/sfx77/swing-wrench-1.wav",
  "assets/sfx77/swing-wrench-2.wav",
  "assets/sfx77/swing-wrench-3.wav",
  "assets/sfx77/swing-wrench-4.wav",
  "assets/sfx77/ui-click-1.wav",
  "assets/sfx77/ui-click-2.wav",
  "assets/sfx77/wolf-1.wav",
  /* v59 法師的法球與紫晶爆光：缺圖時遊戲改用手繪版 */
  "assets/hd59/fx-orb.webp",
  "assets/hd59/fx-shard.webp",
  "assets/hd59/fx-magic-hit.webp",
  "assets/hd65/hero-appraiser-f-atk1.webp",
  "assets/hd65/hero-appraiser-f-atk2.webp",
  "assets/hd65/hero-appraiser-f-atk3.webp",
  "assets/hd65/hero-appraiser-f-charge.webp",
  "assets/hd65/hero-appraiser-f-hurt.webp",
  "assets/hd65/hero-appraiser-f-idle.webp",
  "assets/hd65/hero-appraiser-f-jump.webp",
  "assets/hd65/hero-appraiser-f-run.webp",
  "assets/hd65/hero-appraiser-m-atk1.webp",
  "assets/hd65/hero-appraiser-m-atk2.webp",
  "assets/hd65/hero-appraiser-m-atk3.webp",
  "assets/hd65/hero-appraiser-m-charge.webp",
  "assets/hd65/hero-appraiser-m-hurt.webp",
  "assets/hd65/hero-appraiser-m-idle.webp",
  "assets/hd65/hero-appraiser-m-jump.webp",
  "assets/hd65/hero-appraiser-m-run.webp",
  "assets/hd65/hero-builder-f-atk1.webp",
  "assets/hd65/hero-builder-f-atk2.webp",
  "assets/hd65/hero-builder-f-atk3.webp",
  "assets/hd65/hero-builder-f-guard.webp",
  "assets/hd65/hero-builder-f-hurt.webp",
  "assets/hd65/hero-builder-f-idle.webp",
  "assets/hd65/hero-builder-f-jump.webp",
  "assets/hd65/hero-builder-f-run.webp",
  "assets/hd65/hero-builder-m-atk1.webp",
  "assets/hd65/hero-builder-m-atk2.webp",
  "assets/hd65/hero-builder-m-atk3.webp",
  "assets/hd65/hero-builder-m-guard.webp",
  "assets/hd65/hero-builder-m-hurt.webp",
  "assets/hd65/hero-builder-m-idle.webp",
  "assets/hd65/hero-builder-m-jump.webp",
  "assets/hd65/hero-builder-m-run.webp",
  "assets/hd65/hero-mechanic-f-atk1.webp",
  "assets/hd65/hero-mechanic-f-atk2.webp",
  "assets/hd65/hero-mechanic-f-atk3.webp",
  "assets/hd65/hero-mechanic-f-hurt.webp",
  "assets/hd65/hero-mechanic-f-idle.webp",
  "assets/hd65/hero-mechanic-f-jump.webp",
  "assets/hd65/hero-mechanic-f-run.webp",
  "assets/hd65/hero-mechanic-m-atk1.webp",
  "assets/hd65/hero-mechanic-m-atk2.webp",
  "assets/hd65/hero-mechanic-m-atk3.webp",
  "assets/hd65/hero-mechanic-m-hurt.webp",
  "assets/hd65/hero-mechanic-m-idle.webp",
  "assets/hd65/hero-mechanic-m-jump.webp",
  "assets/hd65/hero-mechanic-m-run.webp",
  "assets/hd78/i-a-frost.webp",
  "assets/hd78/i-b-iron.webp",
  "assets/hd78/i-b-wind.webp",
  "assets/hd78/i-b0.webp",
  "assets/hd78/i-c-fire.webp",
  "assets/hd78/i-c-gold.webp",
  "assets/hd78/i-o0.webp",
  "assets/hd78/i-o1.webp",
  "assets/hd78/i-o2.webp",
  "assets/hd78/i-o3.webp",
  "assets/hd78/i-o4.webp",
  "assets/hd78/i-o5.webp",
  "assets/hd65/i-w-appraiser-0.webp",
  "assets/hd65/i-w-appraiser-1.webp",
  "assets/hd65/i-w-appraiser-2.webp",
  "assets/hd78/i-a-blood.webp",
  "assets/hd78/i-a-compass.webp",
  "assets/hd78/i-a-crown.webp",
  "assets/hd78/i-a-star.webp",
  "assets/hd78/i-a-wind.webp",
  "assets/hd78/i-b-gold.webp",
  "assets/hd78/i-b-slip.webp",
  "assets/hd78/i-b-spike.webp",
  "assets/hd78/i-b-star.webp",
  "assets/hd78/i-c-book.webp",
  "assets/hd78/i-c-heart.webp",
  "assets/hd78/i-c-moon.webp",
  "assets/hd78/i-c-phoenix.webp",
  "assets/hd78/i-c-rage.webp",
  "assets/hd78/i-c-thorn.webp",
  "assets/hd78/i-o10.webp",
  "assets/hd78/i-o11.webp",
  "assets/hd78/i-o6.webp",
  "assets/hd78/i-o7.webp",
  "assets/hd78/i-o8.webp",
  "assets/hd78/i-o9.webp",
  "assets/hd78/i-w-appraiser-6.webp",
  "assets/hd78/i-w-appraiser-7.webp",
  "assets/hd78/i-w-builder-6.webp",
  "assets/hd78/i-w-builder-7.webp",
  "assets/hd78/i-w-mechanic-6.webp",
  "assets/hd78/i-w-mechanic-7.webp",
  "assets/hd78/w-appraiser-6.webp",
  "assets/hd78/w-appraiser-7.webp",
  "assets/hd78/w-builder-6.webp",
  "assets/hd78/w-builder-7.webp",
  "assets/hd78/w-mechanic-6.webp",
  "assets/hd78/w-mechanic-7.webp",
  "assets/hd77/i-w-appraiser-3.webp",
  "assets/hd65/i-w-appraiser-4.webp",
  "assets/hd65/i-w-appraiser-5.webp",
  "assets/hd65/i-w-builder-0.webp",
  "assets/hd65/i-w-builder-1.webp",
  "assets/hd65/i-w-builder-2.webp",
  "assets/hd65/i-w-builder-3.webp",
  "assets/hd77/i-w-builder-4.webp",
  "assets/hd65/i-w-builder-5.webp",
  "assets/hd65/i-w-mechanic-0.webp",
  "assets/hd65/i-w-mechanic-1.webp",
  "assets/hd77/i-w-mechanic-2.webp",
  "assets/hd65/i-w-mechanic-3.webp",
  "assets/hd65/i-w-mechanic-4.webp",
  "assets/hd65/i-w-mechanic-5.webp",
  "assets/hd65/w-appraiser-0f.webp",
  "assets/hd65/w-appraiser-0m.webp",
  "assets/hd65/w-appraiser-1.webp",
  "assets/hd65/w-appraiser-2.webp",
  "assets/hd77/w-appraiser-3.webp",
  "assets/hd65/w-appraiser-4.webp",
  "assets/hd65/w-appraiser-5.webp",
  "assets/hd65/w-builder-0f.webp",
  "assets/hd65/w-builder-0m.webp",
  "assets/hd65/w-builder-1.webp",
  "assets/hd65/w-builder-2.webp",
  "assets/hd65/w-builder-3.webp",
  "assets/hd77/w-builder-4.webp",
  "assets/hd65/w-builder-5.webp",
  "assets/hd65/w-mechanic-0.webp",
  "assets/hd65/w-mechanic-1.webp",
  "assets/hd77/w-mechanic-2.webp",
  "assets/hd65/w-mechanic-3.webp",
  "assets/hd65/w-mechanic-4.webp",
  "assets/hd65/w-mechanic-5.webp",
  "assets/hd64/gear-whetstone.webp",
  "assets/hd78/i-b-moon.webp",
  "assets/hd78/i-c-lens.webp",
  "assets/hd78/i-a-tower.webp",
  "assets/hd78/i-c-ask.webp",
  "assets/hd62/fx-boss-scroll.webp",
  "assets/hd62/fx-boss-flame.webp",
  "assets/bgm77/title.mp3",
  "assets/bgm77/explore.mp3",
  "assets/bgm77/search.mp3",
  "assets/bgm77/battle.mp3",
  "assets/bgm77/boss.mp3",
  "assets/bgm77/win.mp3",
  "assets/bgm77/lose.mp3",
  /* v50 信使姿勢與骷髏兵：缺圖時遊戲退回舊圖 */
  "assets/hd50/boss-messenger-idle.webp",
  "assets/hd50/boss-messenger-throw.webp",
  "assets/hd50/boss-messenger-charge.webp",
  "assets/hd50/boss-messenger-kneel.webp",
  "assets/hd50/enemy-skeleton.webp",
  /* v42 新圖：尚未出圖時 404 會被 allSettled 吃掉，之後補圖免改程式 */
  "assets/hd50/wrench.webp",
  "assets/hd51/hammer-m.webp",
  "assets/hd51/hammer-f.webp",
];

/* 一次最多抓 6 個：上百個同時下載會和正在進場的遊戲搶網路，手機上會把遊戲的圖擠到沒有回應。 */
async function addAll(cache, urls) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < urls.length) {
      const i = next++;
      [results[i]] = await Promise.allSettled([cache.add(new Request(urls[i], { cache: "reload" }))]);
    }
  }));
  return results;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    // 新版全部寫入成功後才接管，失敗時僅刪除此版本。
    const results = await addAll(cache, PRECACHE);
    const failure = results.find(result => result.status === "rejected");
    if (failure) {
      await caches.delete(CORE_CACHE);
      throw failure.reason;
    }
    // 聚氣有內建替代姿勢，缺圖時仍可安裝這一版。
    await addAll(cache, OPTIONAL_PRECACHE);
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
        // 不用下一版 HTML 覆寫目前安裝完成的離線首頁。
        const fresh = await fetch(req);
        if (fresh.ok) return fresh;
      } catch {}
      const cache = await caches.open(CORE_CACHE);
      return (await cache.match("index.html?v=80")) || (await cache.match("./")) || Response.error();
    })());
    return;
  }

  // 程式碼網路優先，只有本版教材允許老師單檔更新後寫回離線副本。
  if (/\/(style\.css|prologue\.js|music\.js|jobs\.js|world\.js|lesson\.js|gear\.js|level\.js|teacher\.js|slots\.js|gates\.js|quest-rooms\.js|quest-foes\.js|quest\.js|game\.js|boss\.js|pwa\.js|manifest\.webmanifest)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CORE_CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh.ok) {
          if (url.pathname.endsWith("/prologue.js") && await cache.match(req)) {
            await cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        }
      } catch {}
      return (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true })) || Response.error();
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
