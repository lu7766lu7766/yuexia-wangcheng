/* v95 T-57（使用者 2026-12-31）：往哪個方向走，就要到大地圖上那個方向緊鄰的房間，左右位置也要對得上。
   規則本身在 castle.js 的 Castle.check()（castleAdjacent、castleOffset）；這裡全城掃一次，並確認故意放錯會被抓到。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('全城每個出口的方向、左右位置都跟大地圖一致；放錯會被擋下', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname.slice(1)); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  const out = await page.evaluate(() => {
    const all = Object.values(Castle.zones).flatMap(z => Object.entries(z.openings).flatMap(([k, l]) => l.map(o => [k, o])));
    const row = (k, o) => k + '.' + o.id;
    const wrong = Castle.check();
    /* 每個有目的地的出口都要寫方向，不然檢查就會漏掉 */
    const blind = all.filter(([, o]) => o.to && !['left', 'right', 'up', 'down'].includes(o.dir)).map(([k, o]) => row(k, o));
    const special = all.filter(([, o]) => o.deep || o.pass === 'boat').map(([k, o]) => row(k, o)).sort();
    const jump = all.filter(([, o]) => o.teleport).map(([k, o]) => row(k, o));
    /* 故意搬走一間、把缺口移到另一頭：都要報錯 */
    const w3 = Castle.roomDef('water3').grid, keep = w3.x; w3.x = keep - 6; const moved = Castle.check().filter(e => /water3/.test(e) && /方向不符|左右對不上|重疊/.test(e)).length; w3.x = keep;
    const hole = Castle.openings('court').find(o => o.id === 'water') && Castle.zones['pro-01'].openings.court.find(o => o.id === 'water'), hx = hole.x; hole.x = 2300; const slid = Castle.check().filter(e => /左右對不上.*court\.water/.test(e)).length; hole.x = hx;
    return { wrong, blind, special, jump, moved, slid, count: all.filter(([, o]) => o.to).length };
  });
  t.diagnostic('掃了 ' + out.count + ' 個出口');
  assert.deepEqual(out.wrong, []); assert.deepEqual(out.blind, []); assert.deepEqual(out.jump, [], '不可以有直接傳過去的出口');
  assert.deepEqual(out.special, ['ch1-lift.up', 'cloud-pier.ferry', 'trunk-hall.to-lift', 'trunk-hall.to-pier'], '例外只有渡船和深井');
  assert.ok(out.moved > 0 && out.slid > 0, JSON.stringify([out.moved, out.slid])); assert.ok(out.count > 200);
});
