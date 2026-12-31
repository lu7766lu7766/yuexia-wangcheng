/* v94 抱著東西時的兩個例外：讀別份進度不能把舊盤面寫進去；解開機關時手上的東西要放回去，不能卡住雙手。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => { if (!/Service worker is disabled because the context is sandboxed/i.test(e.message)) errors.push(e.message); }); /* 小網頁在沙盒裡，和遊戲無關 */ page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    TRIAL.on = false; AIR_JUMP.trial = false; S.cls = '112';
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1-frames'] }, columns: ['班級', '城門', '懸門畫廊'] }; Gates.partial = null; Gates.last = Date.now();
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame();
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down);
  await page.evaluate(() => { battleScene.quest.old = true; Zones.enter('frames-7', 'to-f6'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-7' && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && battleScene.quest.phase !== 'scene');
  /* 走到畫前按上抱起來 */
  await page.evaluate(() => { battleScene.hero.setPosition(470, battleScene.hero.y); battleScene.syncHeroBody(); }); await page.waitForTimeout(500);
  await page.keyboard.press('ArrowUp', { delay: 60 }); await page.waitForFunction(() => !!Carry.holding());
  await page.waitForTimeout(400);
  return page;
}

test('抱著東西時換一份進度：雙手放空，舊房間的盤面不會寫進新的進度', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => { adoptState({ ...blankState(), job: S.job, gender: S.gender, cls: S.cls, tutorialDone: true, started: true }); return { hold: !!Carry.holding(), board: S.castle?.zones?.['ch1-frames']?.puzzle || null }; });
  assert.equal(r.hold, false); assert.equal(r.board, null);
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => !!S.castle?.zones?.['ch1-frames']?.puzzle), false, '過一會兒也沒有寫進來');
});

test('解開的時候手上還抱著東西：自動放回原位，馬上能攻擊', { timeout: 60000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => battleScene.quest.solve('frames-7'));
  await page.waitForFunction(() => !Carry.busy() && battleScene.quest.phase !== 'scene', null, { timeout: 8000 });
  await page.evaluate(() => { const h = battleScene.hero; for (let x = 480; x < 780; x += 10) { h.setPosition(x, h.y); battleScene.syncHeroBody(); if (!battleScene.doorInRange()) return; } throw new Error('找不到空地'); }); /* 站在機關前面時攻擊鍵是「看一看」，挪到旁邊的空地 */
  const before = await page.evaluate(() => battleScene.atkSeq);
  await page.waitForFunction(() => Ch1BoardView.isOpen(), null, { timeout: 8000 }); await page.evaluate(() => Ch1BoardView.closeModal()); await page.waitForTimeout(500); /* 解開後浮出的小網頁先關掉 */
  await page.keyboard.press('KeyZ', { delay: 80 });
  await page.waitForFunction(n => battleScene.atkSeq > n, before, { timeout: 5000 });
});
