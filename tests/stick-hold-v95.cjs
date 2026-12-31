/* v95 短演出結束後，拇指還按在搖桿上就接著走（以前要放開再按一次）；拇指在演出中放開則停住；對話照舊清掉。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('手機：演出前後一直按著搖桿會接著走，演出中放開就不走', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; FOES.off = true; Lantern.off = true; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  await page.evaluate(() => { battleScene.quest.old = true; Zones.enter('trunk-west', 'to-hall'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-west' && !battleScene.quest.old && battleScene.hero.body.blocked.down && !battleScene.quest.locked, null, { timeout: 20000 });
  const cdp = await page.context().newCDPSession(page), box = await page.locator('#joyZone').boundingBox(), x = box.x + 90, y = box.y + box.height - 90;
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const place = () => page.evaluate(() => { battleScene.quest.place(1000, 470); });
  const push = async () => { await touch('touchStart', [{ x, y }]); await touch('touchMove', [{ x: x - 60, y }]); await page.waitForFunction(() => battleScene.hero.body.velocity.x < -100); };
  /* 1. 一直按著 */
  await place(); await push();
  await page.evaluate(() => { battleScene.quest.cutscene(400, () => { window.after = battleScene.hero.x; }); });
  assert.equal(await page.evaluate(() => battleScene.hero.body.velocity.x), 0, '演出中站定');
  await page.waitForFunction(() => window.after !== undefined && battleScene.hero.x < window.after - 40, null, { timeout: 4000 });
  await touch('touchEnd', []); await page.waitForFunction(() => battleScene.hero.body.velocity.x === 0);
  /* 2. 演出中放開 */
  await place(); await push();
  await page.evaluate(() => { window.done = false; battleScene.quest.cutscene(400, () => { window.done = true; window.after = battleScene.hero.x; }); });
  await touch('touchEnd', []); await page.waitForFunction(() => window.done); await page.waitForTimeout(250);
  assert.ok(await page.evaluate(() => Math.abs(battleScene.hero.x - window.after) < 1 && !BattleInput.joyActive && BattleInput.axisX === 0), '放開後不會自己走');
  /* 3. 一般清輸入（對話、換頁、失焦）照舊全清 */
  await push(); await page.evaluate(() => resetBattleInput());
  assert.deepEqual(await page.evaluate(() => [BattleInput.joyActive, BattleInput.axisX]), [false, 0]);
  await touch('touchEnd', []); assert.deepEqual(errors, []);
});
