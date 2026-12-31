/* 使用者 2027-01-01：「地圖室，車子開出去後會有個不明所以的線框留著，紅色綠色，要重開才會消失」。
   每一間礦車房：先走錯、再照最短解走到底，每一趟到站後都不可以有線框，站名幾秒後要自己收掉。SHOTS=資料夾 會存圖 */
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('地圖室：礦車到站後不留線框，站名自己收掉', { timeout: 170000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  page.on('pageerror', e => { throw e; });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; });
  let wrong = 0, right = 0;
  for (const key of ['map-2', 'map-3', 'map-4', 'map-5', 'map-8']) {
    await page.evaluate(k => { battleScene.quest.old = true; Zones.enter(k, ''); }, key);
    await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && battleScene.quest.puzzle, key, { timeout: 30000 });
    const base = await page.evaluate(() => { window.__kids = new Set(battleScene.children.list); return battleScene.children.length; });
    assert.ok(base > 0);
    for (let step = 0; step < 24; step++) {
      const act = await page.evaluate(first => {
        const q = battleScene.quest, h = q.puzzle.host;
        /* 第一步故意直接發車：多半會走錯 */
        const a = first && h.can('launch') ? 'launch' : q.done(q.data.solve) ? null : h.next();
        if (!a || a === 'reset') return null;
        h.act(a); return a;
      }, step === 0);
      if (!act) break;
      await page.waitForFunction(() => !battleScene.quest.puzzle.host.running, null, { timeout: 15000 });
      if (!act.startsWith('launch')) continue;
      const seen = await page.evaluate(() => {
        const now = battleScene.children.list.filter(o => o.active && o.visible && !__kids.has(o));
        return { frames: now.filter(o => o.type === 'Graphics' && o.commandBuffer.length && o.depth > 4 && o.depth < 5).length, tags: now.filter(o => o.type === 'Text' && /停|送達|中轉|冒牌|新號/.test(o.text)).map(o => o.text) };
      });
      assert.equal(seen.frames, 0, `${key} 第 ${step} 步 ${act}：到站畫了線框`);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${key}-${step}.png`) });
      if (seen.tags.some(x => /停|冒牌/.test(x))) wrong++; else if (seen.tags.length) right++;
      await page.waitForFunction(() => !battleScene.children.list.some(o => o.active && !__kids.has(o) && o.type === 'Text' && o.depth === 8.8 && /停在|已停下|送達|中轉|冒牌|新號/.test(o.text)), null, { timeout: 9000 });
      if (process.env.SHOTS && step < 2) await page.screenshot({ path: path.join(process.env.SHOTS, `${key}-${step}-after.png`) });
    }
  }
  assert.ok(wrong >= 1 && right >= 1, `要真的看到走錯與送達：${wrong}／${right}`);
});
