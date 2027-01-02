/* v97 主選單斜排：上下鍵三項都走得到，走到底會繞回去 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), ROOT = path.join(__dirname, '..');
for (const [w, h] of [[1280, 720], [844, 390], [1180, 820]]) test(`${w}×${h} 主選單三項：一直按下會輪完再繞回來，且無鑰匙／問號圖示`, { timeout: 60000 }, async t => {
  const b = await chromium.launch({ channel: 'chrome' }); t.after(() => b.close());
  const p = await (await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' })).newPage();
  await p.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await p.goto('http://localhost'); await p.waitForFunction(() => preloadState.done);
  assert.equal(await p.locator('#btnTeacher,#teacherBadge,.title-tools button[aria-label="操作說明"]').count(), 0);
  await p.evaluate(() => { const c = document.getElementById('btnContinue'); c.hidden = false; c.textContent = '回到剛才的冒險（0/5 房）'; document.getElementById('btnNew').focus(); });
  const walk = async key => { const out = []; for (let i = 0; i < 3; i++) { await p.keyboard.press(key); out.push(await p.evaluate(() => document.activeElement.id)); } return out; };
  assert.deepEqual(await walk('ArrowDown'), ['btnLoad', 'btnContinue', 'btnNew']);
  await p.evaluate(() => document.getElementById('btnContinue').focus());
  assert.deepEqual((await walk('ArrowUp')).slice(0, 2), ['btnLoad', 'btnNew']); /* 再往上是右上角的設定那一排 */
  await p.click('#btnTitleSettings');
  assert.equal(await p.locator('#btnSettingsHelp').isVisible(), true);
  await p.click('#btnSettingsHelp');
  assert.equal(await p.locator('#helpPanel').isVisible(), true);
});
