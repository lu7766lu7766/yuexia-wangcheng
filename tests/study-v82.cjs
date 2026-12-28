/* v82 學習紀錄欄位：補齊、清洗、換班分開、存讀後不變 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
test('v82 學習紀錄：舊存檔補齊、壞值清掉、分班各一份、重新載入不變', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await page.goto('http://localhost'); await page.waitForFunction(() => typeof validStudy === 'function' && typeof newAdventure === 'function');
  assert.deepEqual(await page.evaluate(() => validStudy({ 'pro-02': { first: [true, 'x', false], miss: -3, lose: 400 }, 'pro-99': {}, review: { 'pro-03': true, 'pro-04': 1 } })), {
    review: { 'pro-03': true }, 'pro-01': { first: [null], miss: 0, lose: 0 }, 'pro-02': { first: [true, null], miss: 0, lose: 99 },
    'pro-03': { first: [null, null], miss: 0, lose: 0 }, 'pro-04': { first: [null], miss: 0, lose: 0 }, 'pro-05': { first: [null], miss: 0, lose: 0 },
    'ch1-giant': { first: [null, null], miss: 0, lose: 0 } });
  await page.evaluate(() => { newAdventure(); S.started = true; S.study['pro-01'].first[0] = false; S.study['pro-01'].miss = 2; S.hallChest = true; save(); });
  await page.reload(); await page.waitForFunction(() => typeof validStudy === 'function');
  assert.deepEqual(await page.evaluate(() => [S.study['pro-01'], S.hallChest]), [{ first: [false], miss: 2, lose: 0 }, true]);
  assert.deepEqual(await page.evaluate(() => { applyClass('113'); return [S.study['pro-01'].first[0], S.hallChest]; }), [null, false]);
  assert.deepEqual(await page.evaluate(() => { applyClass('112'); return [S.study['pro-01'].miss, S.hallChest]; }), [2, true]);
  assert.deepEqual(errors, []);
});
