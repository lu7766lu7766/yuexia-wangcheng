/* 雲城協奏曲 PWA service worker：預快取遊戲檔案，離線可玩。
   改版時 bump CACHE_VERSION，舊快取會在 activate 清掉。 */
const CACHE_PREFIX = "yuexia-v";
const CACHE_VERSION = CACHE_PREFIX + "82";
const CORE_CACHE = CACHE_VERSION + "-core";
/* 必載：入口程式、標題與選角、信使長廊共用素材；任何一個抓不到，這一版就不接管。
   職業動作、武器、關卡、配樂與音效由用到的畫面載入，之後留在快取。新增檔案時二選一放進下面兩份清單。
   場景包（scene.js、intro.js、背景／門／道具圖）：index.html 掛的 js／css、第一次進長廊就看得到的圖放 PRECACHE；
   各關的背景、道具與開場演出的大圖放 OFFLINE_ASSETS（下面兩份清單最後面都留了位置）。
   新的 js 還要加進最下面 fetch 的「網路優先」檔名清單，否則更新後會新舊混用（offline.cjs 會抓到）。 */
const PRECACHE = [
  "index.html?v=82",
  "style.css?v=82",
  "prologue.js?v=82",
  "lesson.js?v=82",
  "gear.js?v=82",
  "level.js?v=82",
  "teacher.js?v=82",
  "slots.js?v=82",
  "gates.js?v=82",
  "quest-rooms.js?v=82",
  "quest-foes.js?v=82",
  "game.js?v=82",
  "boss.js?v=82",
  "quest.js?v=82",
  "zones.js?v=82",
  "zones-rooms.js?v=82",
  "zones-square.js?v=82",
  "jobs.js?v=82",
  "proof.js?v=82",
  "world.js?v=82",
  "foes.js?v=82",
  "music.js?v=82",
  "pwa.js?v=82",
  "manifest.webmanifest?v=82",
  "assets/phaser.min.js?v=82",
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
  "qr.js?v=82",
  "pass.js?v=82",
  "assets/ui/icon-192.png?v=82",
  "assets/ui/apple-touch-icon.png?v=82",
  "assets/hd12/candle.webp",
  "assets/hd12/corridor-far.webp",
  "assets/hd12/corridor-fore.webp",
  "assets/hd12/corridor-mid.webp",
  "assets/hd12/heart.webp",
  "assets/hd12/menu-castle.webp",
  "assets/hd12/select-hall.webp",
  "assets/hd13/floor-hd.webp",
  "assets/hd13/ui-stone.webp",
  "assets/hd14/fx-hit-hd.webp",
  "assets/hd14/ico-bat.webp",
  "assets/hd14/ico-mist.webp",
  "assets/hd14/ico-wolf.webp",
  "assets/hd14/portrait-appraiser-f.webp",
  "assets/hd14/portrait-appraiser-m.webp",
  "assets/hd14/portrait-builder-f.webp",
  "assets/hd14/portrait-builder-m.webp",
  "assets/hd14/portrait-mechanic-f.webp",
  "assets/hd14/portrait-mechanic-m.webp",
  "assets/hd14/weapon-appraiser.webp",
  "assets/hd14/weapon-builder.webp",
  "assets/hd14/weapon-mechanic.webp",
  "assets/hd27/door-boss.webp",
  "assets/hd27/door-lit.webp",
  "assets/hd27/door.webp",
  "assets/hd81/foe-gargoyle-s.webp",
  "assets/hd81/foe-grimoire-s.webp",
  "assets/hd81/foe-imp-s.webp",
  "assets/hd81/foe-skeleton-s.webp",
  /* 第一關分類題的手機圖示：很小、人人第一關就用到 */
  "assets/hd82/phone-alarm.svg",
  "assets/hd82/phone-torch.svg",
  "assets/hd82/phone-camera.svg",
  "assets/hd82/phone-calc.svg",
  "assets/hd82/phone-photos.svg",
  "assets/hd82/phone-saved.svg",
  "assets/hd82/phone-stopwatch.svg",
  "assets/hd82/phone-message.svg",
  "assets/hd82/phone-live.svg",
  "assets/hd82/phone-bus.svg",
  "assets/hd82/phone-notice.svg",
  "assets/hd82/phone-send.svg",
  "assets/hd82/phone-stream.svg",
  "assets/hd82/phone-rain.svg",
  "scene.js?v=82",
  "intro.js?v=82",
  "assets/hd82/sign-stone.webp",
  "assets/hd82/door-gate.webp",
  "assets/hd82/door-hall.webp",
  "assets/hd82/door-map.webp",
  "assets/hd82/door-reply.webp",
  "assets/hd82/door-rest.webp",
  "assets/hd82/door-sort.webp",
];

/* 設定頁明確要求「下載全部」後才拉這份清單。 */
const OFFLINE_ASSETS = [
  "assets/sfx77/ui-click-2.wav",
  "assets/sfx77/ui-click-1.wav",
  "assets/sfx77/door-1.wav",
  "assets/ui/icon-512.png",
  "assets/ui/icon-maskable-512.png",
  "assets/bgm77/battle.mp3",
  "assets/bgm77/boss.mp3",
  "assets/bgm77/explore.mp3",
  "assets/bgm77/lose.mp3",
  "assets/bgm77/search.mp3",
  "assets/bgm77/title.mp3",
  "assets/bgm77/win.mp3",
  "assets/hd12/bat.webp",
  "assets/hd12/boss-clean.webp",
  "assets/hd12/boss-messenger.webp",
  "assets/hd12/enemy-gargoyle.webp",
  "assets/hd12/enemy-grimoire.webp",
  "assets/hd12/enemy-letter-imp.webp",
  "assets/hd12/mist.webp",
  "assets/hd12/room-clean.webp",
  "assets/hd12/wolf.webp",
  "assets/hd14/fx-slash-hd.webp",
  "assets/hd20/hero-appraiser-f-attack.webp",
  "assets/hd20/hero-appraiser-f-hurt.webp",
  "assets/hd20/hero-appraiser-f-walk.webp",
  "assets/hd20/hero-appraiser-m-attack.webp",
  "assets/hd20/hero-appraiser-m-hurt.webp",
  "assets/hd20/hero-appraiser-m-walk.webp",
  "assets/hd20/hero-builder-f-attack.webp",
  "assets/hd20/hero-builder-f-hurt.webp",
  "assets/hd20/hero-builder-f-walk.webp",
  "assets/hd20/hero-builder-m-attack.webp",
  "assets/hd20/hero-builder-m-hurt.webp",
  "assets/hd20/hero-builder-m-walk.webp",
  "assets/hd20/hero-mechanic-f-attack.webp",
  "assets/hd20/hero-mechanic-f-hurt.webp",
  "assets/hd20/hero-mechanic-f-walk.webp",
  "assets/hd20/hero-mechanic-m-attack.webp",
  "assets/hd20/hero-mechanic-m-hurt.webp",
  "assets/hd20/hero-mechanic-m-walk.webp",
  "assets/hd23/form-bat-fly.webp",
  "assets/hd23/form-mist-drift.webp",
  "assets/hd23/hero-appraiser-f-attack2.webp",
  "assets/hd23/hero-appraiser-f-jump.webp",
  "assets/hd23/hero-appraiser-m-attack2.webp",
  "assets/hd23/hero-appraiser-m-jump.webp",
  "assets/hd23/hero-builder-f-attack2.webp",
  "assets/hd23/hero-builder-f-jump.webp",
  "assets/hd23/hero-builder-m-attack2.webp",
  "assets/hd23/hero-builder-m-jump.webp",
  "assets/hd23/hero-mechanic-f-attack2.webp",
  "assets/hd23/hero-mechanic-f-jump.webp",
  "assets/hd23/hero-mechanic-m-attack2.webp",
  "assets/hd23/hero-mechanic-m-jump.webp",
  "assets/hd50/boss-messenger-charge.webp",
  "assets/hd50/boss-messenger-idle.webp",
  "assets/hd50/boss-messenger-kneel.webp",
  "assets/hd50/boss-messenger-throw.webp",
  "assets/hd50/enemy-skeleton.webp",
  "assets/hd50/wrench.webp",
  "assets/hd51/hammer-f.webp",
  "assets/hd51/hammer-m.webp",
  "assets/hd53/form-wolf-low.webp",
  "assets/hd59/fx-magic-hit.webp",
  "assets/hd59/fx-orb.webp",
  "assets/hd59/fx-shard.webp",
  "assets/hd62/fx-boss-flame.webp",
  "assets/hd62/fx-boss-scroll.webp",
  "assets/hd64/gear-whetstone.webp",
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
  "assets/hd65/i-w-appraiser-0.webp",
  "assets/hd65/i-w-appraiser-1.webp",
  "assets/hd65/i-w-appraiser-2.webp",
  "assets/hd65/i-w-appraiser-4.webp",
  "assets/hd65/i-w-appraiser-5.webp",
  "assets/hd65/i-w-builder-0.webp",
  "assets/hd65/i-w-builder-1.webp",
  "assets/hd65/i-w-builder-2.webp",
  "assets/hd65/i-w-builder-3.webp",
  "assets/hd65/i-w-builder-5.webp",
  "assets/hd65/i-w-mechanic-0.webp",
  "assets/hd65/i-w-mechanic-1.webp",
  "assets/hd65/i-w-mechanic-3.webp",
  "assets/hd65/i-w-mechanic-4.webp",
  "assets/hd65/i-w-mechanic-5.webp",
  "assets/hd65/w-appraiser-0f.webp",
  "assets/hd65/w-appraiser-0m.webp",
  "assets/hd65/w-appraiser-1.webp",
  "assets/hd65/w-appraiser-2.webp",
  "assets/hd65/w-appraiser-4.webp",
  "assets/hd65/w-appraiser-5.webp",
  "assets/hd65/w-builder-0f.webp",
  "assets/hd65/w-builder-0m.webp",
  "assets/hd65/w-builder-1.webp",
  "assets/hd65/w-builder-2.webp",
  "assets/hd65/w-builder-3.webp",
  "assets/hd65/w-builder-5.webp",
  "assets/hd65/w-mechanic-0.webp",
  "assets/hd65/w-mechanic-1.webp",
  "assets/hd65/w-mechanic-3.webp",
  "assets/hd65/w-mechanic-4.webp",
  "assets/hd65/w-mechanic-5.webp",
  "assets/hd72/brazier.webp",
  "assets/hd72/clock.webp",
  "assets/hd72/dove.webp",
  "assets/hd72/dovecote.webp",
  "assets/hd72/face-keeper.webp",
  "assets/hd72/face-statue.webp",
  "assets/hd72/gate.webp",
  "assets/hd72/item-abacus.webp",
  "assets/hd72/item-album.webp",
  "assets/hd72/item-friend.webp",
  "assets/hd72/item-hourglass.webp",
  "assets/hd72/item-market.webp",
  "assets/hd72/item-notebook.webp",
  "assets/hd72/item-notice.webp",
  "assets/hd72/item-ship.webp",
  "assets/hd72/keeper.webp",
  "assets/hd72/lamp.webp",
  "assets/hd72/mirror.webp",
  "assets/hd72/plinth.webp",
  "assets/hd73/hall-box.webp",
  "assets/hd73/hall-counter.webp",
  "assets/hd73/hall-desk.webp",
  "assets/hd73/hall-face.webp",
  "assets/hd73/hall-foe-face.webp",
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
  "assets/hd73/sort-face.webp",
  "assets/hd73/sort-foe-face.webp",
  "assets/hd73/sort-gate.webp",
  "assets/hd73/sort-npc.webp",
  "assets/hd75/fx-quake-chunk.webp",
  "assets/hd75/fx-quake-dust.webp",
  "assets/hd75/fx-quake-rock.webp",
  "assets/hd75/hero-builder-f-quake.webp",
  "assets/hd75/hero-builder-m-quake.webp",
  "assets/hd76/fx-star-burst.webp",
  "assets/hd76/fx-star-comet.webp",
  "assets/hd76/fx-star-sigil.webp",
  "assets/hd77/i-w-appraiser-3.webp",
  "assets/hd77/i-w-builder-4.webp",
  "assets/hd77/i-w-mechanic-2.webp",
  "assets/hd77/w-appraiser-3.webp",
  "assets/hd77/w-builder-4.webp",
  "assets/hd77/w-mechanic-2.webp",
  "assets/hd78/i-a-blood.webp",
  "assets/hd78/i-a-compass.webp",
  "assets/hd78/i-a-crown.webp",
  "assets/hd78/i-a-frost.webp",
  "assets/hd78/i-a-star.webp",
  "assets/hd78/i-a-tower.webp",
  "assets/hd78/i-a-wind.webp",
  "assets/hd78/i-b-gold.webp",
  "assets/hd78/i-b-iron.webp",
  "assets/hd78/i-b-moon.webp",
  "assets/hd78/i-b-slip.webp",
  "assets/hd78/i-b-spike.webp",
  "assets/hd78/i-b-star.webp",
  "assets/hd78/i-b-wind.webp",
  "assets/hd78/i-b0.webp",
  "assets/hd78/i-c-ask.webp",
  "assets/hd78/i-c-book.webp",
  "assets/hd78/i-c-fire.webp",
  "assets/hd78/i-c-gold.webp",
  "assets/hd78/i-c-heart.webp",
  "assets/hd78/i-c-lens.webp",
  "assets/hd78/i-c-moon.webp",
  "assets/hd78/i-c-phoenix.webp",
  "assets/hd78/i-c-rage.webp",
  "assets/hd78/i-c-thorn.webp",
  "assets/hd78/i-o0.webp",
  "assets/hd78/i-o1.webp",
  "assets/hd78/i-o10.webp",
  "assets/hd78/i-o11.webp",
  "assets/hd78/i-o2.webp",
  "assets/hd78/i-o3.webp",
  "assets/hd78/i-o4.webp",
  "assets/hd78/i-o5.webp",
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
  "assets/hd80/rest-font.webp",
  "assets/hd80/rest-room.webp",
  "assets/hd81/foe-gargoyle.webp",
  "assets/hd81/foe-grimoire.webp",
  "assets/hd81/foe-imp.webp",
  "assets/hd81/foe-ink.webp",
  "assets/hd81/foe-skeleton.webp",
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
  "assets/sfx77/wolf-1.wav",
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
  /* 最終 Boss 的祭壇、寶石、盾紋與石台：進戰場才抓 */
  "assets/hd82/seal-altar.webp",
  "assets/hd82/seal-gem.webp",
  "assets/hd82/shield-rune.webp",
  "assets/hd82/ledge-stone.webp",
  /* 場景包：各關背景、平台、道具、長廊主題門與裝飾、開場三張插畫 */
  "assets/hd82/bg-gate.webp",
  "assets/hd82/bg-hall.webp",
  "assets/hd82/bg-map.webp",
  "assets/hd82/bg-reply.webp",
  "assets/hd82/bg-sort.webp",
  "assets/hd82/chest-open.webp",
  "assets/hd82/chest-shut.webp",
  "assets/hd82/deco-bell.webp",
  "assets/hd82/deco-floor-line.webp",
  "assets/hd82/deco-gear.webp",
  "assets/hd82/deco-letter.webp",
  "assets/hd82/deco-tube.webp",
  "assets/hd82/door-gate-on.webp",
  "assets/hd82/door-hall-on.webp",
  "assets/hd82/door-map-on.webp",
  "assets/hd82/door-reply-on.webp",
  "assets/hd82/door-sort-on.webp",
  "assets/hd82/fence-iron.webp",
  "assets/hd82/intro-1.webp",
  "assets/hd82/intro-2.webp",
  "assets/hd82/intro-3.webp",
  "assets/hd82/ledge-brass.webp",
  "assets/hd82/ledge-iron.webp",
  "assets/hd82/ledge-wood.webp",
  "assets/hd82/sort-blue.webp",
  "assets/hd82/sort-green.webp",
  "assets/hd82/sort-red.webp",
  "assets/hd82/sort-yellow.webp",
  "assets/hd82/stamp-press.webp",
  /* v83 城門解謎版：進到城門的房間才抓 */
  "assets/hd82/barrel.webp",
  "assets/hd82/bg-bridge.webp",
  "assets/hd82/bg-court.webp",
  "assets/hd82/bridge-chain.webp",
  "assets/hd82/bridge.webp",
  "assets/hd82/chute.webp",
  "assets/hd82/door-stone.webp",
  "assets/hd82/key-bell.webp",
  "assets/hd82/key-drop.webp",
  "assets/hd82/key-moon.webp",
  "assets/hd82/lever-off.webp",
  "assets/hd82/lever-on.webp",
  "assets/hd82/lock-bell-open.webp",
  "assets/hd82/lock-bell.webp",
  "assets/hd82/lock-drop-open.webp",
  "assets/hd82/lock-drop.webp",
  "assets/hd82/lock-moon-open.webp",
  "assets/hd82/lock-moon.webp",
  "assets/hd82/telegraph.webp",
  "assets/hd82/bell-moon.webp",
  "assets/hd82/bell-sun.webp",
  "assets/hd82/bg-belfry.webp",
  "assets/hd82/bg-tower.webp",
  "assets/hd82/bg-water.webp",
  "assets/hd82/boards.webp",
  "assets/hd82/crate.webp",
  "assets/hd82/farbell-off.webp",
  "assets/hd82/farbell-on.webp",
  "assets/hd82/grate.webp",
  "assets/hd82/lift.webp",
  "assets/hd82/lightstone-off.webp",
  "assets/hd82/lightstone-on.webp",
  "assets/hd82/mirror-right.webp",
  "assets/hd82/mirror-up.webp",
  "assets/hd82/mirror-wall.webp",
  "assets/hd82/mirror-window.webp",
  "assets/hd82/plate-off.webp",
  "assets/hd82/plate-on.webp",
  "assets/hd82/reset-bell.webp",
  "assets/hd82/slot.webp",
  "assets/hd82/valve-blue.webp",
  "assets/hd82/valve-gold.webp",
  "assets/hd83/chest-open.webp",
  "assets/hd83/chest-shut.webp",
  "assets/hd83/chandelier.webp",
  "assets/hd83/bg-square.webp",
  "assets/hd83/chandelier-down.webp",
  "assets/hd83/chandelier-chain.webp",
  "assets/hd83/bridge-gear.webp"
];

/* 一次最多抓 6 個：上百個同時下載會和正在進場的遊戲搶網路，手機上會把遊戲的圖擠到沒有回應。 */
async function addAll(cache, urls, { missingOnly = false, onProgress } = {}) {
  const results = [];
  let next = 0, finished = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < urls.length) {
      const i = next++;
      const url=urls[i];
      [results[i]] = await Promise.allSettled([(async()=>{
        if(missingOnly&&await cache.match(url,{ignoreSearch:true}))return;
        // 程式隨版換查詢參數，素材換路徑，首次開頁與安裝可共用 HTTP 快取。
        await cache.add(new Request(url));
      })()]);
      onProgress?.(++finished,urls.length);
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
    await self.skipWaiting();
  })());
});

let offlineDownload=null;
async function downloadOffline(port){
  const cache=await caches.open(CORE_CACHE);
  const results=await addAll(cache,OFFLINE_ASSETS,{missingOnly:true,onProgress:(done,total)=>port.postMessage({done,total})});
  const failures=results.filter(r=>r.status==="rejected").length;
  port.postMessage({complete:!failures,failures});
}
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "KEEP") event.waitUntil(caches.open(CORE_CACHE).then(cache => addAll(cache, event.data.urls, { missingOnly: true })));
  const port=event.ports[0];if(!port||event.data?.type!=="DOWNLOAD_OFFLINE")return;
  if(offlineDownload){port.postMessage({busy:true});return}
  offlineDownload=downloadOffline(port).catch(()=>port.postMessage({complete:false})).finally(()=>{offlineDownload=null});
  event.waitUntil(offlineDownload);
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const old=keys.filter(k=>k.startsWith(CACHE_PREFIX)&&!k.startsWith(CACHE_VERSION+"-"));
    // v81 已下載的舊圖音留給新版使用，程式與首頁只用各版自己的副本。
    const target=await caches.open(CORE_CACHE);
    const allowed=new Set(OFFLINE_ASSETS);
    for(const key of old){
      const from=await caches.open(key);
      await Promise.all((await from.keys()).map(async req=>{
        const p=new URL(req.url).pathname.slice(new URL(self.registration.scope).pathname.length);
        if(allowed.has(p)&&!await target.match(req,{ignoreSearch:true})){
          const res=await from.match(req);if(res?.ok)await target.put(req,res).catch(()=>{});
        }
      }));
    }
    await Promise.all(old.map(k=>caches.delete(k)));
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
      return (await cache.match("index.html?v=82")) || (await cache.match("./")) || Response.error();
    })());
    return;
  }

  // 程式碼網路優先，只有本版教材允許老師單檔更新後寫回離線副本。
  if (/\/(style\.css|prologue\.js|music\.js|jobs\.js|world\.js|foes\.js|lesson\.js|gear\.js|level\.js|teacher\.js|slots\.js|pass\.js|qr\.js|gates\.js|quest-rooms\.js|quest-foes\.js|quest\.js|zones\.js|zones-rooms\.js|zones-square\.js|proof\.js|game\.js|boss\.js|scene\.js|intro\.js|pwa\.js|manifest\.webmanifest)$/.test(url.pathname)) {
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
    if (res && res.status === 200) event.waitUntil(cache.put(req, res.clone()).catch(()=>{}));
    return res;
  })());
});
