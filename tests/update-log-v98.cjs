/* 主選單的更新日誌：點得進去、捲得動、關得掉；圖示在右上角、跟登入圖示一樣大，不擋主選單 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
test('更新日誌：主選單打開、方向鍵捲動、Esc 關閉；圖示在右上角，兩個選項與「接著上次」不超出畫面', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  for (const [w, h] of [[1280, 720], [844, 390], [667, 375], [1024, 768]]) {
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: w, height: h } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    const out = await page.evaluate(() => {
      $('btnContinue').hidden = $('resumeLocation').hidden = false; $('btnContinue').textContent = '接著上次的冒險：攻城師・Lv 12'; $('resumeLocation').textContent = '雲城・中央前庭';
      return ['.title-logo svg', '#btnNew', '#btnLoad', '#btnLog', '#btnContinue', '#resumeLocation'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [q, Math.round(r.top), Math.round(r.bottom), Math.round(r.right)]; });
    });
    for (const [q, top, bottom, right] of out) assert.ok(top >= -2 && bottom <= h + 2 && right <= w + 2, `${w}×${h} ${q} 超出畫面 ${top}～${bottom}`);
    assert.ok(out[2][1] >= out[1][2], `${w}×${h} 選項疊在一起`);
    const ico = await page.evaluate(() => { const box = q => document.querySelector(q).getBoundingClientRect(), a = box('#btnLog'), g = box('#btnCloudIco'), all = [...document.querySelectorAll('#scr-title button')].filter(b => b.id !== 'btnLog' && b.checkVisibility()).map(b => b.getBoundingClientRect());
      return { same: a.width === g.width && a.height === g.height, size: a.width, right: a.left > innerWidth / 2, top: a.bottom < innerHeight / 2, clear: all.every(r => r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom), menu: !document.querySelector('.title-main #btnLog') }; });
    assert.deepEqual({ ...ico, size: ico.size >= 36 }, { same: true, size: true, right: true, top: true, clear: true, menu: true }, `${w}×${h}`);
    await page.click('#btnLog'); await page.waitForFunction(() => document.querySelectorAll('#logList time').length > 80);
    const now = await page.evaluate(() => [document.querySelector('#logList h3').textContent.includes('v' + GAME_VERSION), $('logList').scrollHeight > $('logList').clientHeight, $('logClose').getBoundingClientRect().bottom <= innerHeight]);
    assert.deepEqual(now, [true, true, true]);
    await page.keyboard.press('ArrowDown'); assert.ok(await page.evaluate(() => $('logList').scrollTop > 0), '按下可以往下捲');
    const focus = []; for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); focus.push(await page.evaluate(() => document.activeElement.id)); }
    assert.deepEqual(focus, ['logClose', 'logList', 'logClose'], 'Tab 留在視窗裡');
    await page.keyboard.press('Escape'); assert.deepEqual(await page.evaluate(() => [$('logPanel').classList.contains('hidden'), document.activeElement.id]), [true, 'btnLog']);
    assert.deepEqual(errors, []); await page.close();
  }
});
