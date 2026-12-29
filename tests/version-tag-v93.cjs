/* v93 主選單角落與遊戲選單的小版號：兩處都看得到、不被切、不壓到別的按鈕、點不到東西。設 SHOTS=資料夾 會存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}

for (const [w, h, touch] of [[1280, 720, false], [844, 390, true], [667, 375, true]]) test(`小版號 ${w}×${h}：主選單左下角與遊戲選單標題旁`, { timeout: 60000 }, async t => {
  const page = await open(t, { viewport: { width: w, height: h }, touch });
  const look = sel => page.evaluate(sel => {
    const e = document.querySelector(sel), r = e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return { text: e.textContent, want: 'v' + GAME_VERSION, inside: r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      over: [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.checkVisibility() && hit(r, b.getBoundingClientRect())).map(b => b.id || b.textContent) };
  }, sel);
  const snap = async name => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, `ver-${name}-${w}.png`) }); } };
  const title = await look('#scr-title>.ver-tag'); await snap('title');
  assert.equal(title.text, title.want); assert.equal(title.inside, true); assert.deepEqual(title.over, []);
  await page.evaluate(async () => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('pausePanel').classList.contains('hidden'));
  const menu = await look('#menuTitle .ver-tag'); await page.waitForTimeout(300); await snap('menu');
  assert.equal(menu.text, menu.want); assert.equal(menu.inside, true); assert.deepEqual(menu.over, []);
});
