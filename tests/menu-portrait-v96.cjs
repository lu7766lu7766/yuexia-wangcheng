/* 使用者 2027-01-01：「遊戲中進到選單，會看到人物圖像突然縮小」。
   數字格晚一步才補上「擊倒」「印記」，多出一排把立繪擠小。圖故意慢慢給，從打開到全部載好，立繪的大小不可以變。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('打開選單：人物立繪從頭到尾一樣大', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })).newPage();
  let slow = false;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    if (slow && file.endsWith('.webp')) await new Promise(r => setTimeout(r, 200));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; FOES.off = true; Lantern.off = true; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  slow = true;
  for (const [width, height] of [[1180, 820], [844, 390], [667, 320], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    for (const turn of ['第一次', '再開一次']) {
      const seen = await page.evaluate(() => new Promise(done => {
        const sizes = new Set(), until = performance.now() + 3000; openMenu();
        const look = () => {
          const box = document.querySelector('#charSheet .ui-portrait'), imgs = [...document.querySelectorAll('#charSheet img')];
          if (box) sizes.add(box.offsetWidth + 'x' + box.offsetHeight);
          const ready = imgs.length > 1 && imgs.every(i => i.complete && i.naturalWidth);
          if (ready && !look.at) look.at = performance.now();
          if (look.at && performance.now() - look.at > 150 || performance.now() > until) return done({ sizes: [...sizes], ready });
          requestAnimationFrame(look);
        }; look();
      }));
      await page.evaluate(() => closeMenu());
      assert.ok(seen.ready, '圖都載好了'); assert.equal(seen.sizes.length, 1, `${width}×${height} ${turn}：立繪大小變了 ${seen.sizes.join(' → ')}`);
    }
  }
});
