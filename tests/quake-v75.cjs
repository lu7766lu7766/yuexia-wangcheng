require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v75 大地之鎚：真的騰空的姿勢、從地面頂出的手繪岩柱 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, gender, { block, reduced } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) && !block?.test(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); pickGender(g); startGame(); }, gender);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    s.mobs.getChildren().forEach(m => { m.body.enable = false; m.setPosition(-900, 0); });
    window.q = { s, step, cast(x, y, face) { s.clearQuake(); s.clearAttacks(); s.cast = null; s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 20; i++) step(); s.magicReadyAt = 0; s.mana = 100; s.startMagic(face); } };
  });
  return page;
}

for (const gender of ['男版', '女版']) test(`v75 ${gender}大地之鎚：離地時一定是騰空的姿勢，站地的格子不會飄在空中，落地才算打到`, { timeout: 60000 }, async t => {
  const page = await open(t, gender);
  const r = await page.evaluate(() => {
    const { s, step, cast } = q, out = [];
    for (const face of [1, -1]) {
      cast(1000, GROUND_Y, face); const m = s.motion.quake, c = s.cast, seen = new Set(), bad = []; let top = 0;
      while (s.cast === c) { step(); const f = Number(s.heroVisual.frame.name); if (s.heroVisual.texture.key !== m.key) continue; seen.add(f); top = Math.max(top, s.actionLift);
        if (s.actionLift > 6 && m.grounded[f]) bad.push([f, s.actionLift]); if (!s.quake && f >= m.events.impact) bad.push(['早到', f]); }
      out.push({ bad, top, seen: seen.size, n: m.n, isNew: m.isNew, start: c.startup, air: m.grounded.filter(v => !v).length });
    }
    return out;
  });
  for (const v of r) { assert.deepEqual(v.bad, [], JSON.stringify(v)); assert.ok(v.isNew && v.top >= 90 && v.air >= 4 && v.seen >= v.n - 1 && v.start <= 480, JSON.stringify(v)); }
});

test('v75 岩柱由近到遠從地面頂出：底部貼地、不越過裂縫範圍，被打中的敵人腳下同一刻就有一根，結束後清乾淨', { timeout: 60000 }, async t => {
  const page = await open(t, '男版');
  const r = await page.evaluate(() => {
    const { s, step, cast } = q, out = [], [mob] = s.mobs.getChildren(), fence = s.fenceZone.body;
    for (const [name, x, y, face] of [['平地', 1000, GROUND_Y, 1], ['往左', 1400, GROUND_Y, -1], ['柵欄前', fence.left - 120, GROUND_Y, 1], ['高台', 4300, DEMO.platform.top, 1]]) {
      cast(x, y, face); const near = name === '平地';
      if (near) { mob.body.enable = true; mob.body.moves = false; mob.setData({ hp: 1e6, maxhp: 1e6, lockUntil: Infinity }); mob.setPosition(1210, 416); mob.body.updateFromGameObject(); }
      let n = 0; while (!s.quake && n++ < 100) step();
      const art = s.quake.art, all = art.all, edges = s.quake.edges, first = new Map(), row = { name, rocks: 0, over: 0, float: 0, tall: 0, under: null };
      while (s.quake && n++ < 400) {
        step(); if (!s.quake) break;
        if (near && row.under === null && mob.getData('hp') < 1e6) row.under = art.rocks.some(k => k.img.visible && Math.abs(k.img.x - mob.body.center.x) < 34);
        for (const k of art.rocks) if (k.img.visible) {
          if (!first.has(k)) first.set(k, n);
          const i = k.img, shown = i.scaleY * i.frame.realHeight * (i._crop ? i._crop.height / i.frame.realHeight : 1);
          row.float = Math.max(row.float, Math.abs(i.y + shown - (y + 4))); row.tall = Math.max(row.tall, shown);
          row.over = Math.max(row.over, edges[0] - (i.x - k.h * .29), i.x + k.h * .29 - edges[1]);
        }
      }
      row.rocks = first.size; const main = art.rocks.filter(k => k.delay > 0).sort((a, b) => Math.abs(a.img.x - x) - Math.abs(b.img.x - x)).map(k => first.get(k));
      row.order = main.every((v, i) => !i || v >= main[i - 1]); row.left = all.filter(o => o.active).length; mob.body.enable = false; mob.setPosition(-900, 0); out.push(row);
    }
    return out;
  });
  for (const v of r) { const m = JSON.stringify(v); assert.ok(v.rocks >= (/高台|柵欄/.test(v.name) ? 1 : 3) && v.order && v.left === 0 && v.over <= 0 && v.float < 2 && v.tall >= 60 && v.tall <= 150, m); }
  assert.ok(r[0].rocks >= 4 && r[0].under === true, JSON.stringify(r[0]));
});

test('v75 岩石圖缺檔時照樣出招；減少動態效果時岩柱直接出現、不噴碎石', { timeout: 60000 }, async t => {
  for (const opt of [{ block: /fx-quake/ }, { reduced: true }]) {
    const page = await open(t, '女版', opt);
    const r = await page.evaluate(() => { const { s, step, cast } = q; cast(1000, GROUND_Y, 1); let n = 0; while (!s.quake && n++ < 100) step(); const a = s.quake.art; for (let i = 0; i < 8; i++) step();
      const o = [!!a, a?.chunks.length ?? 0, a?.rocks.every(k => k.img.visible) ?? null]; for (let i = 0; i < 130; i++) step(); return [...o, s.quake, s.cast]; });
    assert.deepEqual(r, opt.block ? [false, 0, null, null, null] : [true, 0, true, null, null]);
    await page.close();
  }
});
