/* v94 高解析畫面：畫布照螢幕像素畫，遊戲座標、點擊位置不變；跟不上時會自動降級；一般筆電維持原樣 */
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
  return page;
}
const state = page => page.evaluate(() => {
  const c = phaserGame.canvas, r = c.getBoundingClientRect(), sm = phaserGame.scale;
  return { k: Sharp.k, w: c.width, h: c.height, base: [sm.baseSize.width, sm.baseSize.height], cam: [battleScene.cameras.main.width, battleScene.cameras.main.height],
    mid: [Math.round(sm.transformX(r.left + r.width / 2 + scrollX)), Math.round(sm.transformY(r.top + r.height / 2 + scrollY))], text: battleScene.children.list.find(o => o.type === 'Text')?.style.resolution };
});
/* 右下角真的有畫到（倍率接錯時畫面只會佔左下一塊） */
const corners = page => page.evaluate(() => new Promise(done => phaserGame.events.once('postrender', () => {
  const img = phaserGame.canvas; /* 直接看畫布：引擎自己的截圖只會讀到一部分 */
  const c = document.createElement('canvas'); c.width = 40; c.height = 20; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 40, 20);
  const lit = (px, py) => { const d = x.getImageData(px, py, 3, 3).data; let n = 0; for (let i = 0; i < d.length; i += 4) n = Math.max(n, d[i] + d[i + 1] + d[i + 2]); return n; };
  done([lit(0, 17), lit(37, 17), lit(0, 4), lit(37, 4)]);
})));

test('v94 高解析：手機與大螢幕照實際像素畫，座標與點擊不變', { timeout: 90000 }, async t => {
  const page = await open(t, 844, 390, 3, true);
  assert.equal((await state(page)).k, 1.5); /* v97 手機自動＝1.5 倍；設定選「精細」才畫到 2 倍 */
  await page.evaluate(() => Power.set('fine'));
  const s = await state(page);
  assert.equal(s.k, 2); assert.deepEqual([s.w, s.h], [2340, 1080]); assert.deepEqual(s.base, [1170, 540]); assert.deepEqual(s.cam, [1170, 540]);
  assert.deepEqual(s.mid, [585, 270]); assert.equal(s.text, 2);
  for (const v of await corners(page)) assert.ok(v > 20, '四個角都要畫得到');
  /* 發光特效會先畫到離螢幕畫面再貼回來：貼完後畫面不可以縮到一角 */
  await page.evaluate(() => battleScene.hurtFlash(battleScene.heroVisual, 60000)); await page.waitForTimeout(400);
  for (const v of await corners(page)) assert.ok(v > 20, '發光時四個角也要畫得到');
});
test('v94 高解析：畫面跟不上就自動降級，不會一直卡', { timeout: 90000 }, async t => {
  const page = await open(t, 1280, 720, 2);
  assert.equal((await state(page)).k, 2);
  const ks = await page.evaluate(() => { const out = []; let now = 0; const real = performance.now; performance.now = () => now; Sharp.last = 0;
    for (let i = 0; i < 400; i++) { now += 34; Sharp.watch(); if (out.at(-1) !== Sharp.k) out.push(Sharp.k); }
    performance.now = real; return out; });
  assert.deepEqual(ks, [2, 1.5, 1.25, 1]);
  const s = await state(page); assert.deepEqual([s.w, s.h], [1170, 540]); assert.deepEqual(s.mid, [585, 270]);
});
test('v94 高解析：螢幕像素本來就差不多的電腦維持原樣', { timeout: 60000 }, async t => {
  const s = await state(await open(t, 1280, 720, 1)); assert.deepEqual([s.k, s.w, s.h], [1, 1170, 540]);
});
