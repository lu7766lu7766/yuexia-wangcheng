/* 換職業畫面在筆電、桌機、平板、手機橫拿：數值長條看得到、比得出來，文字不被切掉（T-118）。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 60000 });
  return page;
}

test('各種尺寸：四條數值長條夠長、三張卡都在畫面裡、武器說明不擠成一直排', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { window.canSwapJob = () => true; openJobPanel(); });
  for (const [width, height] of [[1825, 895], [1600, 900], [1440, 900], [1366, 768], [1280, 720], [1181, 720], [1180, 820], [1024, 768], [768, 1024], [844, 390]]) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(), all = q => [...document.querySelectorAll('#jobPanel ' + q)];
      return { bars: all('.job-stats i').map(e => Math.round(box(e).width)), right: Math.max(...all('.job-card').map(e => box(e).right)), cut: all('.job-stats>span, .job-best').filter(e => e.scrollWidth > e.clientWidth + 1).length,
        over: all('.job-card').filter(c => [...c.querySelectorAll('.job-stats>span')].some(e => box(e).right > box(c).right || box(e).bottom > box(c).bottom)).length, note: Math.min(...all('.job-best small').map(e => Math.round(box(e).width))) };
    });
    const at = width + '×' + height;
    assert.equal(r.bars.length, 12, at); assert.ok(Math.min(...r.bars) >= (height < 480 ? 30 : 80), at + ' 長條 ' + Math.min(...r.bars));
    assert.ok(r.right <= width && !r.cut && !r.over, at + JSON.stringify(r)); assert.ok(r.note >= 80, at + ' 說明寬 ' + r.note);
  }
});
