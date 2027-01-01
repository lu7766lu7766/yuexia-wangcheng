/* v97 重置這間：素材要等載入時，換房是晚一點才做完的；答錯次數與提示進度要帶到「新房」，不是寫回舊房。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('重置時要等素材：照顧設定帶到新房', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1170, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), file = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (u.host !== 'game.test' || !fs.existsSync(file)) return r.fulfill({ status: 404, body: '' });
    await r.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
  });
  await page.goto('http://game.test/');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; pickJob('builder'); pickGender('男版'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  await page.evaluate(() => { Zones.enter('engine2', ''); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'engine2' && !battleScene.quest.busy, null, { timeout: 20000 });
  await page.evaluate(() => {
    const q = battleScene.quest; q.fails = 3; q.hint = 2; window.__old = q;
    /* 多掛一張還沒載過的圖：逼 edgeGo 走「等素材」那一條 */
    const own = Castle.roomTextures.bind(Castle);
    Castle.roomTextures = k => [...own(k), ['zz-late', 'assets/hd82/ledge-iron.webp']];
    for (const m of battleScene.mobs.getChildren().slice()) m.destroy();
    battleScene.mobs.clear(false, false); q.ambushOn = false; q.doReset();
  });
  await page.waitForFunction(() => battleScene.quest !== window.__old && !battleScene.quest.busy, null, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.key, battleScene.quest.fails, battleScene.quest.hint]), ['engine2', 3, 2]);
  assert.deepEqual(errors, []);
});
