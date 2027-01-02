/* v98.4 掉落物不會跑掉。使用者 2027-01-02：「掉落的物品會移動，剛剛有個愛心飄出地圖了」 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, mobs = false) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async mobs => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob('builder'); startGame();
    window.T = {
      step(n = 1) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); phaserGame.step(T.now += 1000 / 60, 1000 / 60); } },
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; T.step(5); },
      go(dir, n, jump) { BattleInput.axisX = dir; if (jump) BattleInput.jump = BattleInput.jumpTap = true; T.step(n); BattleInput.axisX = 0; BattleInput.jump = false; T.step(40); return T.at(); },
      at: () => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)],
      pools: () => battleScene.quest.things.filter(o => o.type === 'pool'),
      fill(full) { for (const p of T.pools()) p.set(full); T.step(140); } };
  }, mobs);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}

async function arena(page, room = 'court') {
  await page.evaluate(k => { Castle.gateStatus = () => ({ open: true, reason: '' }); phaserGame.loop.wake(); Zones.enter(k, ''); }, room);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, room, { timeout: 60000 });
  await page.evaluate(() => {
    phaserGame.loop.sleep(); T.now = battleScene.time.now;
    T.clear = () => { const s = battleScene; s.clearElites(); for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } };
    T.elite = (kind, gap = 200) => { T.clear(); const s = battleScene; s.hp = s.maxhp; s.invulnUntil = 0; s.spawnMobs([[s.hero.x + gap, kind, true]]); const m = s.mobs.getChildren().at(-1); m.setData({ untouchable: false }); return m; };
    T.hitWith = o => ({ hitSet: new Set(), ...o });
  });
}

test('愛心落地就停、不滑出房間；掉進缺口會飛回來被撿到；裝備也留在房間裡', { timeout: 120000 }, async t => {
  const page = await open(t); await arena(page);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {}, heart = (x, y, vx) => { const h = s.heartsGroup.create(x, y, 'heart', 0); s.hdFit(h, 38); h.body.setSize(30, 30); h.setVelocity(vx, -190); h.setBounce(.45); return h; };
    T.clear(); s.invulnUntil = 1e12; T.put(200);
    const x0 = [700, 800, 900, 1000, 600].find(x => !(s.quest.data.gaps || []).some(g => x > g.from - 90 && x < g.to + 90));
    const a = heart(x0, 380, 60); T.step(150); const x1 = a.x; T.step(240); out.slide = [Math.round(x1 - x0), Math.round(a.x - x1), a.active];
    const b = heart(s.worldW - 50, 380, 400), c = heart((s.worldL || 0) + 50, 380, -400); T.step(120); out.edge = [b.x <= s.worldW - 30, c.x >= (s.worldL || 0) + 30, b.active && b.y < 540, c.active && c.y < 540];
    for (const h of [a, b, c]) h.destroy();
    s.hp = 20; const n = s.hearts, d = heart(s.hero.x + 300, 560, 0); T.step(200); out.back = [d.active, s.hearts - n, s.hp > 20];
    s.spawnDrop({ g: GEAR[3], scraps: 1 }, s.worldW - 52, 300); const drop = s.drops.at(-1); drop.vx = 900; T.step(60); out.gear = drop.x <= s.worldW - 30;
    return out;
  });
  assert.ok(Math.abs(r.slide[0]) < 90, JSON.stringify(r)); assert.equal(r.slide[1], 0, '停下來之後不會再滑'); assert.ok(r.slide[2]);
  assert.deepEqual(r.edge, [true, true, true, true]); assert.deepEqual(r.back, [false, 1, true]); assert.ok(r.gear);
});

/* v98.11 使用者 2027-01-02：「愛心這道具看起來很突兀」「地板跟背景的銜接很生硬」 */
test('紅寶石心尖端站在石面上、光跟著走；每段地面都有收邊，缺口處斷開', { timeout: 120000 }, async t => {
  const page = await open(t); await arena(page, 'trunk-hall');
  const r = await page.evaluate(() => {
    const s = battleScene, h = s.dropHeart(s.hero.x + 160, 380, { vx: 60 }); T.step(260);
    const g = h.getData('glow'), out = { foot: h.y + h.displayHeight / 2, size: h.displayHeight, glow: [g.x - h.x, g.y - h.y], art: s.textures.get('heart').getSourceImage().width };
    h.destroy(); out.gone = !g.active && !s.tweens.getTweensOf(g).length;
    const [, top, , tall] = s.floorEdges.find(e => e.depth === FLOOR_EDGE.depth.shade).commandBuffer.slice(-4); out.shade = top + tall;
    const strips = s.floorEdges.filter(e => e.type === 'TileSprite'), front = strips.filter(e => e.y === GROUND_Y), back = strips.filter(e => e.y < GROUND_Y);
    out.spans = s.floorTiles.map(f => [f.x - f.width / 2, f.x + f.width / 2]); out.front = front.map(e => [e.x, e.x + e.width]); out.back = back.map(e => [e.x, e.x + e.width]);
    out.order = back.every(e => e.depth < 1.25) && front.every(e => e.depth > 2 && e.depth < s.heroVisual.depth); return out;
  });
  assert.ok(Math.abs(r.foot - 470) <= 2, JSON.stringify(r)); assert.ok(r.size > 40 && r.art > 48); assert.deepEqual(r.glow.map(Math.round), [0, 0]); assert.ok(r.gone);
  assert.ok(r.spans.length > 1); assert.deepEqual(r.front, r.spans); assert.deepEqual(r.back, r.spans); assert.ok(r.order); assert.equal(r.shade, 470, '背景的影子要一路暗到站立線，不然坑口上緣會露出一條亮帶');
  await page.evaluate(() => phaserGame.loop.wake()); await page.evaluate(() => Zones.enter('hall-2', '')); await page.waitForFunction(() => battleScene?.quest?.key === 'hall-2' && !enteringExplore);
  const again = await page.evaluate(() => [battleScene.floorEdges.every(e => e.active), battleScene.children.list.filter(o => o.type === 'TileSprite' && o.displayTexture.key === 'floor-edge').length, battleScene.floorTiles.length * 2]);
  assert.ok(again[0]); assert.equal(again[1], again[2], '換房後舊的收邊要拆掉');
});
