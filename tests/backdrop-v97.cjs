/* v97 背景鋪滿：手機尺寸走進每一間房，整面的背景層（含拼接的牆面）不可以在鏡頭走得到的地方提早結束；
   往上長的房間，背景圖底部全黑的那幾列不可以露在畫面裡。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..');

test('每一間房的整面背景都鋪滿左右兩端；探索場地在地面看不到背景圖的黑底', { timeout: 300000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await trialMode.set(page, true);
  const keys = await page.evaluate(() => Object.keys(ZONES.rooms)), bad = [];
  for (const key of keys) {
    await page.evaluate(k => Zones.enter(k, '', {}), key);
    await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.dead, key, { timeout: 30000 });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    bad.push(...await page.evaluate(() => {
      const s = battleScene, cam = s.cameras.main, b = cam._bounds, q = s.quest, out = [], say = m => out.push(q.key + ' ' + m);
      for (const o of s.children.list) {
        if (!['Image', 'TileSprite', 'Rectangle'].includes(o.type) || !o.visible || o.depth < .9 || o.depth > 2.1 || /^field-g-ribs/.test(o.texture?.key)) continue; /* 肋拱自己在房間裡收尾，不是整面背景 */
        const w = o.displayWidth; if (o.displayHeight < 300 || w < 600) continue;
        for (const [side, sx] of [['左', b.x], ['右', Math.max(b.x, b.x + b.width - cam.width)]]) {
          const pin = q.data.bgPin && (o === q._bgImg || /^rl-.+-(far|near)$/.test(o.texture?.key)); /* rl-＝光影把同一張背景拆成的遠近兩層 */ /* 對準房內物件的背景（月光泉）只須鋪滿房牆內，牆外由 edge-wall 接 */
          const left = o.x - o.originX * w - (pin ? 0 : sx * o.scrollFactorX);
          const gap = side === '左' ? left : (pin ? q.data.width : cam.width) - left - w;
          if (gap > 1) say(side + '邊缺 ' + Math.round(gap) + '（' + (o.texture?.key || o.type) + '）');
        }
      }
      const dead = q.data.rise && q._bgImg && FIELD_BG_DEAD[q.data.bg];
      if (dead) {
        const im = q._bgImg, end = im.y - im.originY * im.displayHeight + (im.height - dead) * im.scaleY;
        if (end < 539) say('在地面看得到背景黑底 ' + Math.round(540 - end));
      }
      return out;
    }));
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(errors, []);
});
