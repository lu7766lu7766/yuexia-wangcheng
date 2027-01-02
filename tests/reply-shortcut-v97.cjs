/* v97 回信室回程捷徑：藏書高塔入口旁的地板口。鐵柵關著踩得過去，扳開拉桿才掉得到上層迴廊；從下面跳不回去。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;

test('藏書高塔的地板口：關著踩得過去、扳開拉桿掉回上層迴廊、下面跳不回去', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  const ready = key => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero.body.blocked.down && !battleScene.quest.busy && !battleScene.passageSlide, key, { timeout: 20000 });
  await page.evaluate(() => { zoneWorld('pro-05').solved.push('reply-2'); Zones.enter('reply-r1', 'to-2'); });
  await ready('reply-r1');
  await page.evaluate(() => { const s = battleScene; for (const m of s.mobs.getChildren()) m.setData('lockUntil', Infinity); s.invulnUntil = 1e12; });
  const where = () => page.evaluate(() => [battleScene.quest.key, Math.round(battleScene.hero.body.bottom)]);
  const walk = async x => {
    const dir = await page.evaluate(x => Math.sign(x - battleScene.hero.x), x), key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    await page.waitForFunction(([x, dir]) => (battleScene.hero.x - x) * dir >= 0, [x, dir], { polling: 'raf', timeout: 15000 });
    await page.keyboard.up(key);
  };
  await walk(620); await page.waitForTimeout(200);
  assert.deepEqual(await where(), ['reply-r1', 470], '鐵柵關著，踩得過去');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'shortcut-shut.png') }); }
  await page.keyboard.press('ArrowUp', { delay: 90 });
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-hatch') && !battleScene.quest.passage.holes.find(h => h.op.id === 'short-trunk').shut, null, { timeout: 8000 });
  if (SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(SHOTS, 'shortcut-open.png') }); }
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-upper', null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('ArrowLeft');
  await ready('trunk-upper');
  assert.deepEqual(await where(), ['trunk-upper', 470]);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'shortcut-arrive.png') }); }
  await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  await ready('trunk-upper');
  assert.equal((await where())[0], 'trunk-upper', '只能下不能上');
  assert.deepEqual(errors, []);
});
