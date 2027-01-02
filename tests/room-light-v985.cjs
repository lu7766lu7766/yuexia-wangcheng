/* 光影（T-120）：每張背景都有資料與圖；設定可以關、馬上生效、重開記得住；關掉就跟以前一模一樣，不多載圖 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
global.ZONES = { rooms: {} };
const { lightAt, lightClear, lightSpots } = require('../js/ui/room-light.js');

test('光影規則：離燈越近越接近燈的顏色；前景不放在洞口、坑、機關、石台、出入口前面', () => {
  const lamps = [[500, 400, 200, 0xffe0b0]];
  assert.equal(lightAt(0xb0c0e0, lamps, 1500, 400), 0xb0c0e0, '沒有燈就是環境色'); assert.equal(lightAt(0xb0c0e0, lamps, 500, 400), 0xffe0b0);
  const c = lightClear({ gaps: [{ from: 900, to: 1000 }], platforms: [{ x1: 300, x2: 500, top: 300 }], things: [{ type: 'lever', x: 1500 }, { type: 'run-spikes', x1: 1700, x2: 1780 }, { type: 'run-mover', x1: 1820, x2: 1860, to: { x: 120 } }, { type: 'candle', x: 700 }] },
    [{ dir: 'down', x: 1200 }, { dir: 'up', x: 2000 }, { dir: 'right' }], 2600);
  const free = (list, x) => !list.some(([a, b]) => x > a && x < b);
  for (const x of [950, 1200, 1500, 1740, 1970, 2550]) assert.ok(!free(c.low, x), '貼地前景要讓開 ' + x);
  for (const x of [400, 2000]) assert.ok(!free(c.high, x), '垂下來的要讓開 ' + x);
  assert.ok(free(c.low, 700), '燭台前可以放');
  for (const x of lightSpots(2600, c.low, 240, 900)) assert.ok(c.low.every(([a, b]) => x + 240 <= a || x - 240 >= b));
});

async function open(t, w = 1280, h = 720) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000, serviceWorkers: 'block' })).newPage(), errors = [];
  page.asked = []; page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); page.asked.push(u.pathname);
    const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1)));
    return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done); return page;
}
async function start(page) {
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = Lantern.off = StoryBeats.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
}
async function enter(page, key) {
  await page.evaluate(k => { battleScene.quest.old = true; Zones.enter(k, ''); }, key);
  await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body && !enteringExplore; }, key, { timeout: 30000 });
}
const look = page => page.evaluate(() => { const s = battleScene, q = s.quest; return { light: !!q.roomLight, bg: q._bgImg.visible, tinted: s.heroVisual.isTinted, art: s.textures.getTextureKeys().filter(k => /^rl-.*-(far|near|low|high)$/.test(k)).sort(), n: s.children.list.filter(o => /^rl-/.test(o.texture?.key || '')).length }; });

test('每張房間背景都有光影資料，用到的圖都在；離線清單也有', { timeout: 60000 }, async t => {
  const page = await open(t), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const r = await page.evaluate(() => ({ miss: Object.entries(ZONES.rooms).filter(([, d]) => d.bg && !LIGHT_BG[d.bg]).map(([k]) => k), art: [...new Set(Object.keys(ZONES.rooms).flatMap(k => roomLightArt(k).map(a => a[1])))] }));
  assert.deepEqual(r.miss, [], '加了新背景要跑 tools/light/bake.py'); assert.ok(r.art.length > 80);
  for (const f of r.art) { assert.ok(fs.existsSync(path.join(ROOT, f)), f); assert.ok(sw.includes(f), '離線清單少了 ' + f); }
});

test('預設開啟；設定關掉馬上回到原本的畫面、也不再載光影的圖；重開記得住；再打開馬上回來', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page); await enter(page, 'court');
  let s = await look(page); assert.ok(s.light && !s.bg && s.tinted && s.art.includes('rl-z-bg-court-near'), JSON.stringify(s));
  await page.evaluate(() => { openSettings(); document.querySelector('[data-set-tab="screen"]').click(); });
  assert.equal(await page.isVisible('#setLight'), true);
  await page.locator('#setLight input[value="off"]').check({ force: true });
  s = await look(page); assert.deepEqual([s.light, s.bg, s.tinted, s.n], [false, true, false, 0], '關掉就跟以前一樣');
  await page.evaluate(() => closeSettings()); page.asked.length = 0; await enter(page, 'trunk-hall');
  s = await look(page); assert.deepEqual([s.light, s.bg, s.art], [false, true, []]); assert.deepEqual(page.asked.filter(u => u.includes('/light/')), []);
  await page.reload(); await page.waitForFunction(() => preloadState.done); assert.equal(await page.evaluate(() => RoomLight.on), false);
  await start(page); await enter(page, 'court'); assert.equal((await look(page)).light, false);
  await page.evaluate(() => RoomLight.set(true)); await page.waitForFunction(() => battleScene.quest.roomLight); s = await look(page); assert.ok(!s.bg && s.n > 2);
});

test('受傷閃紅、倒下的顏色不會被燈光蓋掉；換房後背景與顏色還原，同一張背景的鄰房也有光影', { timeout: 90000 }, async t => {
  const page = await open(t, 844, 390); await start(page); await enter(page, 'water1');
  assert.equal(await page.evaluate(() => { const v = battleScene.heroVisual; v.setTint(0xff0000); battleScene.quest.roomLight.update(0, 16); const red = v.tintTopLeft; v.clearTint(); battleScene.quest.roomLight.update(0, 16); return red === 0xff0000 || red === 255; }), true);
  await enter(page, 'water2'); const s = await look(page); assert.ok(s.light && !s.bg);
  const r = await page.evaluate(() => { const q = battleScene.quest; return { cap: Castle.textureBytes(battleScene) <= CASTLE_TEX_CAP, lit: q.roomLight.front.every(f => f.im.alpha === 0 || !q.roomLight.hides(f)) }; });
  assert.deepEqual(r, { cap: true, lit: true });
  /* 會變暗的只有背景：暗角在怪、洞口與字的後面 */
  await enter(page, 'trunk-hall');
  const d = await page.evaluate(() => { const l = battleScene.children.list, v = l.find(o => o.texture?.key === 'rl-vignette'); return [v.depth, Math.min(battleScene.heroVisual.depth, ...l.filter(o => o.type === 'Text' && o.visible && o.scrollFactorX === 1 && o.depth > 1.205).map(o => o.depth))]; });
  assert.ok(d[0] < d[1], '暗角壓到人或洞口的字 ' + d);
});

test('前景不擋東西：全城每件機關都算進去；鏡頭捲到哪裡，怪、地刺、平台、吊絲前面都沒有前景', { timeout: 240000 }, async t => {
  const page = await open(t); await start(page);
  /* 資料：所有跑圖房，每件機關佔的地方都在貼地前景的避開清單裡（自己從資料找座標，不借用程式的算法） */
  const miss = await page.evaluate(() => Object.entries(ZONES.rooms).filter(([k, d]) => !d.safe && !d.arena && !d.rise).flatMap(([k, d]) => {
    const things = [...d.things || [], ...zoneExtra(k)], c = lightClear(d, Passage.openings(k), d.width || 1170, things), spots = lightSpots(d.width || 1170, c.low, 240, 900);
    return things.filter(t => t.type !== 'candle').flatMap(t => [t.x, t.x1, t.x2, ...Array.isArray(t.slots) ? t.slots : []].filter(Number.isFinite).filter(x => spots.some(p => Math.abs(p - x) < 240)).map(x => k + ' ' + t.id + ' ' + x));
  }));
  assert.deepEqual(miss, []);
  const run = await page.evaluate(() => Object.entries(ZONES.rooms).filter(([, d]) => !d.safe && !d.arena && !d.rise && !d.bgPin && LIGHT_BG[d.bg]?.front && (d.foes || d.mobs)).map(([k]) => k));
  assert.ok(run.length > 30 && run.includes('map-r1') && run.includes('frames-r2'));
  const bad = [];
  for (const k of ['map-r1', 'frames-r2', 'hall-r2', 'hall-r4', 'sort-r2', 'trunk-west', 'bonegorge'].filter(k => run.includes(k))) {
    await enter(page, k);
    bad.push(...await page.evaluate(() => {
      const s = battleScene, q = s.quest, L = q.roomLight, cam = s.cameras.main, out = [], box = f => { const b = f.im.getBounds(); return [b.left - cam.scrollX * f.im.scrollFactorX, b.right - cam.scrollX * f.im.scrollFactorX, b.top, b.bottom]; };
      if (!L) return [q.key + ' 沒有光影'];
      q.spawnRoomMobs?.(q.availableMobs(q.data.mobs || []), false, false); cam.stopFollow();
      for (let x = 0; x <= s.worldW - 1170; x += 60) {
        cam.setScroll(x, 0); L.update(0, 16, true);
        for (const f of L.front.filter(f => f.im.visible && f.im.alpha > .05)) { const [l, r, top, low] = box(f);
          for (const m of s.mobs.getChildren()) if (m.active && m.visible && !m.getData('dead') && m.body.right - x > l + 8 && m.body.left - x < r - 8 && (m.more?.hang && top < 30 || m.body.bottom > top + 20 && m.body.top < low - 20)) out.push(q.key + ' ' + m.getData('kind') + '@' + Math.round(m.x) + ' 捲 ' + x);
          for (const p of q.things) if (p.def.x1 !== undefined && f.im.y > 300 && p.def.x2 - x > l + 60 && p.def.x1 - x < r - 60) out.push(q.key + ' ' + p.id + ' 捲 ' + x); }
      }
      return out;
    }));
  }
  assert.deepEqual([...new Set(bad)], []);
  await enter(page, 'map-r1'); assert.ok(await page.evaluate(() => { /* 蜘蛛就在岩石後面時，岩石真的會淡掉 */
    const s = battleScene, L = s.quest.roomLight, f = L.front.find(f => f.list === L.clear.high); if (!f) return false;
    L.where = () => []; L.update(0, 16, true); const cam = s.cameras.main; cam.stopFollow(); cam.setScroll(0, 0); L.update(0, 16, true);
    L.where = () => [[f.im.x - 20, f.im.x + 20, 200, 240, true]]; L.update(0, 16, true); return f.im.alpha === 0; }));
});

test('守衛房與魔王房也有光影；沒有前景；關掉就還原', { timeout: 150000 }, async t => {
  const page = await open(t); await start(page);
  const rooms = await page.evaluate(() => Object.entries(ZONES.rooms).filter(([, d]) => d.arena).map(([k]) => k)); assert.ok(rooms.length >= 9);
  for (const k of rooms) {
    await enter(page, k); await page.waitForFunction(() => battleScene.quest.roomLight, null, { timeout: 15000 });
    const r = await page.evaluate(() => { const q = battleScene.quest; return [q.bgPic.visible, q.roomLight.front.length, Castle.textureBytes(battleScene) <= CASTLE_TEX_CAP]; });
    assert.deepEqual(r, [false, 0, true], k);
  }
  await page.evaluate(() => RoomLight.set(false)); assert.deepEqual(await page.evaluate(() => [battleScene.quest.bgPic.visible, !!battleScene.quest.roomLight]), [true, false]);
  await page.evaluate(() => RoomLight.set(true)); await page.waitForFunction(() => battleScene.quest.roomLight);
});
