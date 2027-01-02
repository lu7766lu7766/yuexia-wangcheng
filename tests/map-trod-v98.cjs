/* v98.4 地圖只亮走過的角落。使用者 2027-01-02：「地圖沒有去到的角落不要亮起來，不要一進去整塊地圖都亮」
   設 SHOTS=資料夾 會順便存截圖。 */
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

const lit = (page, key) => page.evaluate(k => { const w = zoneWorld(Castle.zoneOf(k)), t = Castle.trodOf(w, k); return { seen: w.seen.includes(k), t }; }, key);
const shot = async (page, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };

test('走到哪亮到哪：一進房只亮腳下那一格，走完整間才全亮；沒走到的出口不先畫', { timeout: 120000 }, async t => {
  const page = await open(t, true);
  await enter(page, 'court');
  await page.evaluate(() => { const w = zoneWorld(battleScene.quest.zoneId); T.put(battleScene.worldW - 80); Castle.trodStart(w, 'court'); battleScene.quest.trodRun = null; battleScene.quest.drawMap(); T.step(3); });
  const first = await lit(page, 'court'); assert.ok(first.seen);
  assert.ok(first.t.c > 1, '前庭不只一格'); assert.equal(first.t.m, 1 << (first.t.c * first.t.r - 1), '只亮人站的那一格');
  await shot(page, 'mini-one');
  await page.evaluate(() => showMap()); await page.waitForSelector('#cmSvg .cm-room.is-here');
  const at = () => page.evaluate(() => ({ cells: document.querySelectorAll('#cm-lit-court rect').length, dark: !!document.querySelector('.cm-room[data-room=court] .cm-dark'), info: document.querySelector('.cm-room[data-room=court]').getAttribute('aria-label'), links: [...document.querySelectorAll('#cmSvg [data-link]')].map(g => g.dataset.link).filter(l => l.includes('court')) }));
  const a = await at(); assert.equal(a.cells, 1); assert.ok(a.dark); assert.match(a.info, /還有角落沒走到/);
  await shot(page, 'map-one');
  const want = await page.evaluate(() => { const ops = Castle.openings('court'), s = battleScene; return ops.filter(o => o.dir === 'left').map(o => o.to); });
  for (const k of want) assert.ok(!a.links.some(l => l.split('|').includes(k)), '左邊的出口還沒走到，不該畫：' + k);
  /* 走完整間 */
  await page.evaluate(() => { closeTools(); const s = battleScene; for (let x = s.worldW - 80; x > 40; x -= 60) { s.hero.x = x; s.syncHeroBody(); CastleMap.miniHere(s.quest); } });
  assert.equal((await lit(page, 'court')).t, null, '整間走完就不再記'); await page.evaluate(() => { T.step(3); showMap(); });
  await page.waitForFunction(() => !document.querySelector('.cm-room[data-room=court] .cm-dark'));
  const b = await at(); assert.ok(b.links.length > a.links.length, '走到的出口要畫出來'); await shot(page, 'map-all');
});

test('存檔：舊存檔去過的房間照舊全亮；存了再讀、兩份合併都不掉；高的房間分上下', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = 'pro-01', v = raw => Castle.validZoneSave(raw, z), out = {};
    out.old = v({ seen: ['court'] }).trod;
    out.kept = v({ seen: ['court', 'water1'], trod: { court: '3x1:1', water1: '9x9:1', nope: '3x1:1', bridge: 5 } }).trod;
    out.copy = validWorld({ seen: ['court'], trod: { court: '3x1:1' } }, z).trod;
    const m = (a, b) => Castle.mergeZoneSave(a, b, z).trod;
    out.sum = m({ seen: ['court'], trod: { court: '4x1:1' } }, { seen: ['court'], trod: { court: '4x1:2' } });
    out.fullWins = m({ seen: ['court'], trod: { court: '4x1:1' } }, { seen: ['court'] });
    out.oneSide = m({ seen: ['court'], trod: { court: '4x1:1' } }, { seen: [] });
    out.whole = m({ seen: ['court'], trod: { court: '2x1:1' } }, { seen: ['court'], trod: { court: '2x1:2' } });
    out.tall = Castle.trodGrid('field-hall'); out.grids = Object.keys(ZONES.rooms).map(k => [k, Castle.trodGrid(k)]).filter(([, g]) => g.c * g.r > 30 || g.c < 1);
    out.rise = Object.entries(ZONES.rooms).filter(([, d]) => d.rise > 400).map(([k, d]) => [k, d.rise, Castle.trodGrid(k).r]);
    /* 衝過去：中間經過的那格一起亮，被送到遠處只亮落點；房間改寬之後舊紀錄照位置搬 */
    const w = { trod: { court: '1x1:0' } }, run = {}; Castle.trodStep(w, 'court', { x: .01, y: 1 }, 2340, run); out.a = w.trod.court; Castle.trodStep(w, 'court', { x: .4, y: 1 }, 2340, run); out.b = w.trod.court;
    Castle.trodStep(w, 'court', { x: .01, y: 1 }, 1170, {}); out.c = w.trod.court; const far = { trod: { court: '6x1:1' } }; Castle.trodStep(far, 'court', { x: .99, y: 1 }, 2340, { x: 0, y: 0 }); out.d = far.trod.court;
    return out;
  });
  assert.equal(r.old, undefined); assert.deepEqual(r.kept, { court: '3x1:1' }); assert.deepEqual(r.copy, { court: '3x1:1' });
  assert.deepEqual(r.sum, { court: '4x1:3' }); assert.equal(r.fullWins, undefined); assert.deepEqual(r.oneSide, { court: '4x1:1' }); assert.equal(r.whole, undefined);
  assert.deepEqual(r.grids, []); assert.ok(r.rise.length >= 5 && r.rise.every(x => x[2] >= 2), JSON.stringify(r.rise));
  assert.deepEqual([r.a, r.b, r.c, r.d], ['6x1:1', '6x1:7', '3x1:1', '6x1:x']);
  /* 真的存進去再讀出來 */
  await enter(page, 'court');
  const again = await page.evaluate(() => { const w = zoneWorld('pro-01'); w.trod = { court: '6x1:3' }; save(true); const raw = JSON.parse(JSON.stringify(S)); return Castle.validCastleWorld(raw.castle).zones['pro-01'].trod; });
  assert.deepEqual(again, { court: '6x1:3' });
});
