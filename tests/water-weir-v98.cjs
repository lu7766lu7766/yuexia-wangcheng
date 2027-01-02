/* v98.4 水池兩端的擋水石牆、地圖上人的位置。
   使用者 2027-01-02：「蓄水旁邊沒有東西圍著，背離現實物理」「地圖中的小圈應該代表角色位置，也不會跟著移動」 */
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
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = !mobs; pickJob('builder'); startGame();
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
async function enter(page, key) {
  await page.evaluate(k => { phaserGame.loop.wake(); Zones.enter(k, 'back'); }, key);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
  await page.evaluate(() => { phaserGame.loop.sleep(); T.now = battleScene.time.now; T.step(20); battleScene.invulnUntil = 1e12; });
}

test('每一池水的兩端都有牆：滿的時候走不過、單跳過得去也出得來；排乾沉進地板', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const room of ['water1', 'water2', 'water3', 'engine2', 'engine3']) {
    await enter(page, room);
    const out = await page.evaluate(() => {
      const q = battleScene.quest, res = [];
      const walls = p => q.walls.filter(w => w.low && (Math.abs(w.x - p.x1) < 30 || Math.abs(w.x - p.x2) < 30));
      T.fill(true);
      for (const p of T.pools()) {
        const w = walls(p), L = p.x1 - 70;
        T.put(L); const walk = T.go(1, 50)[0] < p.x1;
        T.put(L + 20); const over = T.go(1, 22, true)[0] > p.x1;
        /* 從裡面出來：挑沒有浮箱的那一頭 */
        const box = q.things.find(o => o.type === 'crate'), dir = box && box.x > (p.x1 + p.x2) / 2 ? -1 : 1, edge = dir > 0 ? p.x2 : p.x1, out = ([x]) => (x - edge) * dir > 0;
        T.put(edge - dir * 40); const stuck = !out(T.go(dir, 30)), back = out(T.go(dir, 26, true));
        res.push({ id: p.id, walls: w.length, higher: w.every(x => x.art.o.y < p.level - 4), walk, over, stuck, back });
      }
      T.fill(false);
      for (const [i, p] of T.pools().entries()) { T.put(p.x1 - 70); res[i].dry = T.go(1, 40)[0] > p.x1; res[i].sunk = walls(p).every(x => x.art.o.y >= 466); }
      return res;
    });
    for (const r of out) assert.deepEqual(r, { id: r.id, walls: 2, higher: true, walk: true, over: true, stuck: true, back: true, dry: true, sunk: true }, room);
  }
});

test('注水時站在牆的位置會被托上去，不會卡進牆裡；伏擊的怪跳得過牆來', { timeout: 120000 }, async t => {
  const page = await open(t, true);
  await enter(page, 'water2');
  const r = await page.evaluate(() => {
    const p = T.pools()[0]; T.put(p.x1 - 12); T.fill(true); const up = T.at();
    T.put(p.x1 - 130); const s = battleScene, kind = s.quest.data.ambush.mobs.find(([, k]) => k === 'skeleton');
    for (const m of s.mobs.getChildren().slice()) m.destroy();
    s.quest.spawnAmbush([[p.x1 + 70, kind[1]]], 0, true); T.step(5);
    const m = s.mobs.getChildren().at(-1); let min = m.x; for (let i = 0; i < 900 && m.active && min > p.x1 - 24; i++) { T.step(); min = Math.min(min, m.x); }
    T.step(60); return { up, crossed: min < p.x1 - 20, foot: Math.round(m.body.bottom), lowest: Math.round(min), x1: p.x1 };
  });
  assert.equal(r.up[1], 395, '托在牆頂：' + JSON.stringify(r));
  assert.ok(r.crossed, '怪過不來：' + JSON.stringify(r)); assert.ok(Math.abs(r.foot - 470) < 6, '怪要落回地面：' + JSON.stringify(r));
});

test('小地圖和大地圖上的圓點跟著人走', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'court');
  const mini = [];
  for (const x of [200, 1300, 2400]) mini.push(await page.evaluate(x => { T.put(x); T.step(30); const d = battleScene.quest.mapHere, c = battleScene.quest.miniC; return { on: d.visible, map: d.x - 1056 + c.x * 34, in: d.x > 962 && d.x < 1150 }; }, x));
  assert.ok(mini.every(m => m.on && m.in), JSON.stringify(mini));
  assert.ok(mini[1].map - mini[0].map > 60 && mini[2].map - mini[1].map > 60, '人往右走，點就往右移：' + JSON.stringify(mini));
  const big = [];
  for (const x of [200, 2400]) big.push(await page.evaluate(x => {
    T.put(x); CastleMap.view.model = CastleMap.model(); openTools('map'); CastleMap.render();
    const i = document.querySelector('#cmSvg .is-here [data-icon="here"]'), f = document.querySelector('#cmSvg .is-here .cm-floor');
    const at = (+i.getAttribute('x') + i.getAttribute('width') / 2 - f.getAttribute('x')) / f.getAttribute('width'); closeTools(); return at;
  }, x));
  assert.ok(big[0] < .2 && big[1] > .8, '大地圖的圓點在房間裡的相對位置：' + big);
});
