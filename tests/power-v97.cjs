/* v97 省電（T-81）：被選單、地圖、主選單蓋住就不重畫；手機少畫四成像素；高更新率螢幕不多畫；設定可換 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, w, h, dpr, touch) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: !!touch, isMobile: !!touch, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort();
    const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1)));
    return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  /* 數「真的走完一格（含重畫）」的次數 */
  await page.evaluate(() => { window.__drawn = 0; phaserGame.events.on('postrender', () => { window.__drawn++; }); });
  return page;
}
const drawn = async (page, ms = 2000) => { await page.waitForTimeout(150); const a = await page.evaluate(() => window.__drawn); await page.waitForTimeout(ms); return (await page.evaluate(() => window.__drawn)) - a; };

test('v97 省電：選單、地圖、裝備、主選單蓋住時幾乎不重畫，關掉馬上接著玩', { timeout: 120000 }, async t => {
  const page = await open(t, 844, 390, 3, true);
  const play = await drawn(page); assert.ok(play > 60, '玩的時候照常畫：' + play);
  for (const [name, open, close] of [['選單', () => openMenu(), () => closeMenu()], ['設定', () => openSettings(), () => closeSettings()], ['地圖', () => showMap(), () => goBattle?.()]]) {
    await page.evaluate(open); const n = await drawn(page);
    assert.ok(n <= 6, name + '開著時兩秒內重畫 ' + n + ' 次');
    if (name === '地圖') break;
    await page.evaluate(close); await page.waitForFunction(() => battleScene.sys.isActive());
    const x = await page.evaluate(() => battleScene.hero.x);
    await page.keyboard.down('ArrowRight'); await page.waitForFunction(x => battleScene.hero.x > x + 40, x, { timeout: 8000 }); await page.keyboard.up('ArrowRight');
  }
  await page.evaluate(() => backToTitle());
  const n = await drawn(page); assert.ok(n <= 6, '主選單兩秒內重畫 ' + n + ' 次');
});
test('v97 省電：守衛出題時減半重畫，關掉題目就恢復', { timeout: 90000 }, async t => {
  const page = await open(t, 844, 390, 2, true);
  await page.evaluate(() => { Lantern.off = true; battleScene.quest.old = true; Zones.enter('square', 'back'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, null, { timeout: 30000 });
  await page.evaluate(() => battleScene.quest.ask()); await page.waitForFunction(() => QuestUi.mode === 'quiz' && Power.resting);
  assert.equal(await page.evaluate(() => Power.every), 2);
  const quiz = await drawn(page);
  await page.evaluate(() => QuestUi.close()); await page.waitForFunction(() => !Power.resting);
  const play = await drawn(page);
  assert.ok(quiz <= 62 && quiz < play * .7, `出題 ${quiz}、平常 ${play}`);
});
test('v97 在主選單時畫布被系統收走又還回來：回遊戲會重建，不會一片黑', { timeout: 90000 }, async t => {
  const page = await open(t, 844, 390, 2, true);
  const lost = await page.evaluate(async () => {
    backToTitle(); const g = window.oldGame = phaserGame, x = g.renderer.gl.getExtension('WEBGL_lose_context'), wait = ms => new Promise(r => setTimeout(r, ms));
    await wait(200); x.loseContext(); await wait(300); x.restoreContext(); await wait(500);
    return [g.renderer.gl.isContextLost(), gameLost()];
  });
  assert.deepEqual(lost, [false, true]);
  await page.evaluate(() => startGame());
  await page.waitForFunction(() => phaserGame && phaserGame !== oldGame && battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => gameLost()), false);
});
test('v97 省電：停住時轉向，畫面會補畫，不會留一片空白', { timeout: 90000 }, async t => {
  const page = await open(t, 1180, 820, 2, true);
  await page.evaluate(() => openMenu()); await page.waitForTimeout(300);
  const before = await page.evaluate(() => window.__drawn);
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(900);
  const s = await page.evaluate(() => ({ n: window.__drawn, w: phaserGame.canvas.width }));
  assert.equal(s.w, 1755); assert.ok(s.n > before, '畫布換大小後要補畫');
});
test('v97 省電：高更新率螢幕隔格畫，時間照走不變慢', { timeout: 60000 }, async t => {
  const page = await open(t, 844, 390, 3, true);
  const r = await page.evaluate(() => {
    const game = { scene: { scenes: [{ sys: { settings: { status: 5 } } }], _queue: [], _pending: [] }, canvas: { width: 1, height: 1 } }, out = {};
    for (const hz of [60, 90, 120, 144, 240]) for (const mode of ['auto', 'fine']) {
      const keep = Power.mode; Power.mode = mode; Power._gaps = []; Power._acc = Power._n = 0; Power._last = 0;
      let steps = 0, sum = 0; const gap = 1000 / hz;
      for (let i = 1; i <= hz * 2; i++) { const d = Power.tick(game, i * gap, gap); if (i > hz && d) { steps++; sum += d; } }
      out[hz + mode] = [steps, Math.round(sum)]; Power.mode = keep;
    }
    Power._gaps = []; return out;
  });
  for (const [hz, n] of [[60, 60], [90, 90], [120, 60], [144, 72], [240, 60]]) {
    assert.ok(Math.abs(r[hz + 'auto'][0] - n) <= 1, hz + 'Hz 自動：' + r[hz + 'auto']); assert.ok(Math.abs(r[hz + 'auto'][1] - 1000) <= 20, hz + 'Hz 一秒要走滿一秒');
    assert.equal(r[hz + 'fine'][0], hz, '精細不隔格');
  }
});
test('v97 省電：設定三種細緻度馬上生效、重開還在，跟不上降過級的會重試', { timeout: 90000 }, async t => {
  const page = await open(t, 844, 390, 3, true);
  const w = () => page.evaluate(() => phaserGame.canvas.width);
  assert.equal(await w(), 1755);
  await page.evaluate(() => { openSettings(); document.querySelector('[data-set-tab="screen"]').click(); });
  for (const [mode, width] of [['fine', 2340], ['save', 1463], ['auto', 1755]]) {
    await page.locator(`#setPower input[value="${mode}"]`).check({ force: true }); assert.equal(await w(), width, mode);
  }
  await page.evaluate(() => { Sharp.cap = 1; Sharp.fit(); }); assert.equal(await w(), 1170);
  await page.evaluate(() => Power.set('fine')); assert.equal(await w(), 2340);
  assert.equal(await page.evaluate(() => localStorage.getItem('wangcheng-power')), 'fine');
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  assert.deepEqual(await page.evaluate(() => [Power.mode, document.querySelector('#setPower input:checked').value]), ['fine', 'fine']);
});
test('v97 省電：平板維持高細緻度', { timeout: 60000 }, async t => {
  const page = await open(t, 1180, 820, 2, true); assert.equal(await page.evaluate(() => phaserGame.canvas.width), 2340);
});
