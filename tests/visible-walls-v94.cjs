/* v94 擋得住的一定看得到：全城每一間房掃一遍「會擋人的東西」，每一樣都要有畫面上的實體；
   反過來，看起來關著的門柵一定真的擋人。清單與做法在 docs/v94/空氣牆清單.md、barrier.js。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async columns => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = false; pickJob('builder'); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns }; Gates.last = Date.now();
  }, COLUMNS);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}

/* 進一間房。solved＝全城機關都解完、捷徑都開了；否則是全新進度 */
async function enter(page, key, solved, at) {
  await page.evaluate(([key, solved, at]) => {
    const s = battleScene;
    S.castle.zones = {}; S.quest = {}; S.lit = [];
    if (solved) {
      const flags = new Set(), shorts = new Set(['trunk']);
      for (const zone of Object.values(Castle.zones)) for (const r of Object.keys(zone.rooms || {})) {
        for (const o of Castle.openings(r)) { if (o.need) flags.add(o.need); if (o.short) shorts.add(o.short); if (o.needShort) shorts.add(o.needShort); }
        const d = ZONES.rooms[r]; if (!d) continue;
        if (d.solve) flags.add(d.solve); if (d.ambush) flags.add(d.ambush.flag);
        for (const thing of d.things || []) { if (thing.flag) flags.add(thing.flag); if (thing.need) flags.add(thing.need); }
      }
      for (const zid of Object.keys(Castle.zones)) { const w = zoneWorld(zid); w.solved = [...flags]; w.short = [...shorts]; w.keys = ['drop', 'moon', 'bell']; }
    }
    s.quest.old = true; s.invulnUntil = 1e12;
    Zones.enter(key, at);
  }, [key, solved, at]);
  await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body; }, key, { timeout: 30000 });
  /* 等房裡的零件跑過幾格（開合、伏擊、名牌） */
  await page.evaluate(() => { window.__from = battleScene.game.loop.frame; });
  await page.waitForFunction(() => battleScene.game.loop.frame - window.__from >= 4);
}

/* 在頁面裡掃目前這一間。fight＝假裝正在打（出口一律不給走），看每個出口落下的東西 */
function scan(fight) {
  const s = battleScene, q = s.quest, h = s.hero, W = s.worldW, out = [];
  const save = [h.x, h.y], phase = q.phase, ambush = q.ambushOn;
  const put = (x, bottom) => { h.setPosition(x, bottom - (h.body.bottom - h.y)); s.syncHeroBody(); };
  const sides = q.passage?.sides || [];
  const data = ZONES.rooms[q.key], canFight = !!(data.ambush || data.arena || data.make || (data.things || []).some(x => /ambush/.test(x.type)));
  const gates = () => sides.forEach(side => { side.fresh = true; Passage.barrierStep(q, side); });
  if (fight) { q.ambushOn = true; q.phase = 'fight'; }
  put(W / 2, GROUND_Y); gates();

  const shown = o => { for (let p = o; p; p = p.parentContainer) if (!p.active || !p.visible || p.alpha <= .5) return false; return true; };
  /* 一樣東西看得到的範圍；沒有外框的 Graphics 用牆宣告的上下緣 */
  const boxes = art => [].concat(art || []).map(a => {
    const o = a?.o || a; if (!o || !shown(o) || o.depth <= 1.2) return null;
    if (a.o) return { left: o.x ? o.x - 20 : -Infinity, right: o.x ? o.x + 20 : Infinity, top: o.y + a.top, bottom: o.y + a.bottom };
    if (o.gateH) return { left: o.x - o.width / 2, right: o.x + o.width / 2, top: o.y - o.gateH, bottom: o.y };
    if (!o.getBounds) return null;
    const r = o.getBounds(); return { left: r.x, right: r.right, top: r.y, bottom: r.bottom };
  }).filter(Boolean);
  const covers = (w, bottom) => boxes(w.art).some(b => {
    const reach = Math.max(w.half, 30) + 30;
    return b.right >= w.x - reach && b.left <= w.x + reach && b.right > 0 && b.left < W && Math.min(b.bottom, bottom) - Math.max(b.top, bottom - 110) >= 30;
  });
  const chasm = w => q.openGaps().some(g => g.to > w.x - w.half - 60 && g.from < w.x + w.half + 60);
  /* 主角站在某一側、某個高度時這道牆擋不擋；回傳擋到的最低高度 */
  const HEIGHTS = [GROUND_Y, 362, 330, 250, 180];
  const active = w => {
    for (const bottom of HEIGHTS) for (const side of [-1, 1]) {
      put(Phaser.Math.Clamp(w.x + side * (w.half + 50), 20, W - 20), bottom);
      if (w.on()) return bottom;
    }
    return null;
  };

  /* 1. 每一道擋著的牆都看得到 */
  for (const [i, w] of (q.walls || []).entries()) {
    const bottom = active(w); if (bottom === null) continue;
    const ok = w.isFog ? shown(w.fog.sprite) : w.gap ? chasm(w) : covers(w, bottom);
    if (!ok) out.push(`牆 ${i} x=${Math.round(w.x)} 高度${bottom} ${w.gap ? '找不到斷口' : '看不到實體'} ${w.msg ? w.msg() : ''}`);
    if (w.barrier && (!fight || canFight) && !w.barrier.img?.list?.some(o => o.type === 'Image')) out.push(`牆 ${i} 鐵柵沒有用到圖`);
  }
  /* 2. 每一個不給走的左右出口，路上都有看得到的東西 */
  for (const op of Castle.openings(q.key)) {
    if (Passage.veiled(op) || Passage.isPass(op) || op.kind === 'door' || op.dir !== 'left' && op.dir !== 'right') continue;
    const y = Passage.y(op), right = op.dir === 'right', between = x => right ? x > W / 2 && x <= W + 1 : x < W / 2 && x >= -1;
    put(W / 2, y);
    const why = Passage.why(q, op); if (!why) continue;
    put(right ? W - 90 : 90, y);
    const fog = q.fogWalls?.some(f => (f.id === op.id || !f.vertical && f.dir === op.dir && (!f.band || y > f.band[0] && y <= f.band[1] + 4)) && f.active() && shown(f.sprite));
    const gate = sides.some(side => side.op.id === op.id && side.shut && shown(side.img));
    const wall = (q.walls || []).some(w => !w.barrier && !w.isFog && between(w.x) && (w.gap ? y >= GROUND_Y - 1 && chasm(w) : covers(w, y)));
    const route = q.routeBarrier?.();
    if (!(fog || gate || wall || route && between(route.x))) out.push(`出口 ${op.id}（${op.dir}, y=${y}）擋人卻看不到：${why}`);
  }
  /* 3. 關著的缺口看得到蓋子 */
  /* 井蓋由房間自己畫（H.grate 清空）時，要在缺口上看到井蓋的圖 */
  const lid = H => s.children.list.some(o => shown(o) && /well-shut/.test(o.texture?.key || '') && o.getBounds().right > H.x0 && o.getBounds().x < H.x1);
  for (const H of q.passage?.holes || []) if (!H.cage && H.shut && !H.grate.some(shown) && !(H.grate.length === 0 && lid(H))) out.push(`缺口 ${H.op.id} 關著但沒有畫面`);
  /* 4. 反向：看起來關著的門柵一定擋得住 */
  const DOORS = ['p93-shutter', 'z-shutter', 'z-door-stone', 'h-door', 'm-door', 'r-door', 's-door', 'c1s-gate', 'z-grate', 'h-fence', 't-fence-iron'];
  const looks = [];
  const walk = list => { for (const o of list) { if (!shown(o)) continue; if (o.gateH) looks.push({ o, name: '鐵柵', b: boxes(o)[0] }); else if (o.list) walk(o.list); else if (DOORS.includes(o.texture?.key)) looks.push({ o, name: o.texture.key, b: boxes(o)[0] }); } };
  walk(s.children.list);
  for (const { o, name, b } of looks) {
    if (!b || b.bottom < GROUND_Y - 150 && name !== '鐵柵') continue; /* 懸在頭上的石楣、已升起的門 */
    /* 不是拿來擋路的：貼在背景的裝飾（側井前的柵）、水裡及膝的閘板、套在寶箱外的柵 */
    if (o.depth < 5 || b.bottom - b.top < 100 || s.hallChest?.fence.includes(o)) continue;
    if (b.right <= 0 || b.left >= W) continue;
    const bottom = Math.min(GROUND_Y, b.bottom), center = (b.left + b.right) / 2;
    const held = (q.walls || []).some(w => {
      if (Math.abs(w.x - center) > w.half + (b.right - b.left) / 2 + 40) return false;
      put(Phaser.Math.Clamp(w.x + (center < W / 2 ? 1 : -1) * (w.half + 50), 20, W - 20), bottom); return w.on();
    });
    if (!held) out.push(`${name} 看起來關著卻穿得過去 x=${Math.round(center)} 下緣=${Math.round(b.bottom)}`);
  }

  q.ambushOn = ambush; q.phase = phase; h.setPosition(...save); s.syncHeroBody(); q.lastX = h.x; gates();
  return out;
}

test('全城每一間房：擋人的地方都看得到，看起來關著的都擋得住（沒解、解完、打鬥中）', async t => {
  const page = await open(t);
  const keys = await page.evaluate(() => Object.keys(ZONES.rooms).filter(k => !ZONES.rooms[k].restBack));
  assert.ok(keys.length > 80, `房間數 ${keys.length}`);
  const bad = [];
  for (const solved of [false, true]) for (const key of keys) {
    await enter(page, key, solved);
    for (const fight of [false, true]) {
      const found = await page.evaluate(scan, fight);
      for (const line of found) bad.push(`${key}［${solved ? '解完' : '沒解'}${fight ? '・打鬥中' : ''}］${line}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('伏擊出口：鐵柵落下擋人、撞到震一下，清完怪升起放行；重進房直接是開的', async t => {
  const page = await open(t);
  await enter(page, 'sort-6', false);
  await page.waitForFunction(() => battleScene.quest.ambushOn && battleScene.quest.passage.sides.some(x => x.op.dir === 'right' && x.shut), null, { timeout: 20000 });
  const gate = () => page.evaluate(() => { const side = battleScene.quest.passage.sides.find(x => x.op.dir === 'right'); return { shut: side.shut, visible: !!side.img?.visible, x: side.img?.x, y: side.img?.y, hero: battleScene.hero.x, width: battleScene.worldW }; });
  await page.evaluate(() => { const s = battleScene, q = s.quest; s.hero.x = s.worldW - 200; s.syncHeroBody(); q.lastX = s.hero.x; });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => { const side = battleScene.quest.passage.sides.find(x => x.op.dir === 'right'); return side.img.shaking; }, null, { polling: 'raf', timeout: 20000 });
  const held = await gate();
  assert.ok(held.shut && held.visible && held.hero < held.x - 20, JSON.stringify(held));
  await page.keyboard.up('ArrowRight');
  /* v94 伏擊有兩波：第一波清掉還會再來，全部清完才放行 */
  await page.waitForFunction(() => { const s = battleScene; for (const m of s.mobs.getChildren().slice()) m.setData('dead', true); return !s.quest.ambushOn; }, null, { timeout: 20000 });
  /* 升起的途中仍擋著，畫面升到頂才一起放行 */
  await page.waitForFunction(() => { const side = battleScene.quest.passage.sides.find(x => x.op.dir === 'right'); return !side.want; }, null, { polling: 'raf', timeout: 20000 });
  await page.waitForFunction(() => { const side = battleScene.quest.passage.sides.find(x => x.op.dir === 'right'); return !side.shut && !side.img.visible; }, null, { timeout: 20000 });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene?.quest && battleScene.quest.key !== 'sort-6' && battleScene.hero?.body, null, { timeout: 20000 });
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => { battleScene.quest.old = true; Zones.enter('sort-6'); });
  await page.waitForFunction(() => { const q = battleScene?.quest; return q && !q.old && q.key === 'sort-6'; });
  assert.equal(await page.evaluate(() => battleScene.quest.passage.sides.some(x => x.op.dir === 'right' && (x.shut || x.img?.visible))), false, '重進房不重播、直接是開的');
});
