/* 使用者 2027-01-01：「某些情況，將手機轉為橫向，會一直抖動」。
   直拿 → 橫拿、切出去再回來、整頁被手機捲開幾格：停下來以後畫面和按鍵一格都不能再動，引擎也不能一直重算 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('手機轉向、跳回遊戲之後畫面停得下來', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 852, height: 393 }, serviceWorkers: 'block', hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  const hold = async (width, height) => {
    const land = width > height;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 3, mobile: true, screenWidth: width, screenHeight: height, screenOrientation: { type: land ? 'landscapePrimary' : 'portraitPrimary', angle: land ? 90 : 0 } });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: land ? { top: 0, left: 59, right: 59, bottom: 21 } : { top: 59, left: 0, right: 0, bottom: 34 } });
  };
  await hold(852, 393);
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.fits = 0; const raw = phaserGame.scale.refresh.bind(phaserGame.scale); phaserGame.scale.refresh = (...a) => { fits++; return raw(...a); };
    /* 停下來以後看 1.3 秒：位置、大小、引擎重算次數 */
    window.still = () => new Promise(done => {
      const from = performance.now(), start = fits, seen = new Map(), els = [...document.querySelectorAll('#phaser-wrap,#phaser-wrap canvas,#domHud,#joyBase,#scr-game button')];
      const tick = () => {
        for (const e of els) { const r = e.getBoundingClientRect(), v = [r.left, r.top, r.width, r.height].join(), set = seen.get(e) || new Set(); set.add(v); seen.set(e, set); }
        if (performance.now() - from < 1300) return requestAnimationFrame(tick);
        const c = phaserGame.canvas.getBoundingClientRect();
        done({ moved: [...seen].filter(([, s]) => s.size > 1).map(([e]) => e.id || e.tagName), fits: fits - start, scroll: scrollY, canvas: [c.left, c.top, c.width, c.height].map(Math.round), margin: phaserGame.canvas.style.marginTop });
      };
      tick();
    });
  });
  const check = async (name, w, h) => {
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => still());
    assert.deepEqual(r, { moved: [], fits: 0, scroll: 0, canvas: [0, 0, w, h], margin: '' }, name);
  };
  await hold(393, 852); await page.waitForTimeout(400); await hold(852, 393);
  await check('直拿轉橫拿', 852, 393);
  await page.evaluate(() => pauseExplore()); await hold(393, 852); await page.waitForTimeout(300); await hold(852, 393); await page.evaluate(() => resumeExplore());
  await check('切出去時轉向、再跳回來', 852, 393);
  await page.evaluate(() => { document.documentElement.style.cssText = document.body.style.cssText = 'overflow:visible!important;height:200vh!important'; scrollTo(0, 20); });
  assert.equal(await page.evaluate(() => scrollY), 20, '先真的捲開');
  await hold(852, 340);
  await check('整頁被捲開 20', 852, 340);
  assert.deepEqual(errors, []);
});
