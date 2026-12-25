/* v71 老師的關卡開關：試算表打勾，遊戲只讀 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const HEAD = '"班級","城門","信使大廳","地圖室","分揀室","回信室","Boss"';
const row = (cls, open) => `"${cls}",` + [0, 1, 2, 3, 4, 5].map(i => `"${open.includes(i) ? 'TRUE' : 'FALSE'}"`).join(',');
const sheet = (...rows) => [HEAD, ...rows].join('\n') + '\n';

async function open(t, body, { w = 1280, h = 720, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.body = body; page.asked = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') {
      page.asked.push([route.request().method(), url.search, route.request().headers().cookie || '']);
      return page.body === null ? route.abort() : route.fulfill({ contentType: page.mime || 'text/csv; charset=utf-8', body: page.body, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done && Gates.last && !Gates.busy);
  return page;
}
async function play(page, cls = '112') {
  await page.evaluate(async cls => { await showSelect(); S.tutorialDone = true; S.calmMode = true; pickJob('builder'); $('cls').value = cls; startGame(); }, cls);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
}
const states = page => page.evaluate(() => ROOMS.map(r => roomUnlock(r.id).open));

test('v71 只開放打勾的關：門、地圖、推薦下一站一致；老師勾選後不用重開遊戲就能進；點亮過的不會再鎖', { timeout: 90000 }, async t => {
  const page = await open(t, sheet(row('112', [0]), row('203', [0, 1, 2])));
  await play(page);
  assert.deepEqual(await states(page), [true, false, false, false, false]);
  await page.evaluate(() => { battleScene.hero.body.reset(1200, battleScene.hero.y); }); await page.waitForFunction(() => !$('doorEntry').hidden);
  assert.match(await page.textContent('#doorEntry'), /老師還沒開放這一關/);
  await page.evaluate(() => tryEnterDoor()); assert.equal(await page.locator('#view-room').isVisible(), false);
  await page.evaluate(() => { S.lit.push('pro-01'); openTools('map'); renderMap(); });
  assert.equal(await page.evaluate(() => nextRoom()), undefined, '沒有開放的下一站就不推薦');
  assert.equal(await page.locator('#map .room.locked').count(), 5); assert.match(await page.locator('#map .room').nth(1).textContent(), /還沒開放/);
  page.body = sheet(row('112', [1]), row('203', [0])); 
  await page.evaluate(() => { Gates.last -= 20000; }); await page.locator('#map .room').nth(1).click(); /* 點鎖住的關會順便重新讀取 */
  await page.waitForFunction(() => roomUnlock('pro-02').open);
  assert.deepEqual(await states(page), [true, true, false, false, false], '城門已點亮，老師關掉也不再鎖');
  assert.match(await page.locator('#map .room').nth(1).textContent(), /推薦下一站/);
  await page.locator('#map .room').nth(1).click(); assert.equal(await page.locator('#view-room').isVisible(), true);
  page.body = sheet(row('112', [])); await page.evaluate(() => Gates.refresh(0));
  await page.evaluate(() => finishRoom(false)); assert.deepEqual(await page.evaluate(() => S.lit), ['pro-01', 'pro-02'], '已經進去的那一關做完仍然算數');
  assert.deepEqual([...new Set(page.asked.map(a => a[0] + a[2]))], ['GET']); assert.ok(page.asked.every(a => !/112|203|builder/.test(a[1])), '讀取時不送出班級或學生資料');
});

test('v71 沒列在表上的班級會說清楚；Boss 要五間都點亮而且老師開放；老師身分不受限制', { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0, 1, 2, 3, 4]), row('301', [0, 1, 2, 3, 4, 5])));
  await play(page, '999');
  assert.deepEqual(await page.evaluate(() => [roomUnlock('pro-01').open, roomUnlock('pro-01').reason]), [false, '還沒有開放給「999」班，請確認班級有沒有選對']);
  const boss = cls => page.evaluate(cls => { applyClass(cls); S.lit.splice(0, 9, ...ROOMS.map(r => r.id)); return roomUnlock('boss'); }, cls);
  assert.deepEqual(await boss('112'), { open: false, reason: '老師還沒開放這一關' }); assert.deepEqual(await boss('301'), { open: true, reason: '' });
  assert.deepEqual(await page.evaluate(() => { S.lit.pop(); const a = roomUnlock('boss').open; applyClass('112'); S.boss = 0; return [a, roomUnlock('boss').open, hasSeal()]; }), [false, true, true]);
  assert.equal(await page.evaluate(() => { applyClass('999'); Teacher.enter(); const r = ROOMS.every(r => roomUnlock(r.id).open); Teacher.leave(); return r; }), true);
});

test('v71 沒有這個分頁＝全部開放；斷網沿用上次內容；網頁式錯誤或壞資料不會把遊戲鎖死', { timeout: 90000 }, async t => {
  const page = await open(t, '"班級","座號","職業"\n"112","1","builder"\n');
  assert.deepEqual([await states(page), await page.evaluate(() => Gates.data)], [[true, true, true, true, true], null]);
  page.body = null; await page.evaluate(() => Gates.refresh(0)); assert.deepEqual(await states(page), [true, true, true, true, true]);
  page.body = sheet(row('112', [0])); await page.evaluate(() => Gates.refresh(0)); assert.deepEqual(await states(page), [true, false, false, false, false]);
  page.body = null; await page.reload(); await page.waitForFunction(() => preloadState.done && Gates.last && !Gates.busy);
  assert.deepEqual([await states(page), await page.evaluate(() => Gates.failed)], [[true, false, false, false, false], true], '斷網沿用上次');
  page.body = '<html>登入</html>'; page.mime = 'text/html'; await page.evaluate(() => Gates.refresh(0)); assert.deepEqual(await states(page), [true, false, false, false, false]);
  await page.evaluate(() => localStorage.setItem('wangcheng-gates', '{"classes":{"112":5}}')); page.body = null; await page.reload(); await page.waitForFunction(() => preloadState.done && Gates.last && !Gates.busy);
  assert.deepEqual(await states(page), [true, true, true, true, true], '壞掉的暫存不採用');
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1280, 720, false]]) test(`v71 ${w}×${h} 教師專區列出每班開放的關卡，按「更新關卡開關」立刻更新，排版不超出`, { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0]), row('203', [0, 1])), { w, h, touch });
  assert.equal(await page.evaluate(() => $('gateList').childElementCount), 0, '學生版不列出');
  await page.evaluate(() => { Teacher.enter(); openTeacher(); });
  const open_ = () => page.evaluate(() => [...document.querySelectorAll('#gateList li')].map(l => [l.querySelector('b').textContent, l.querySelectorAll('.is-open').length]));
  assert.deepEqual(await open_(), [['112 班', 1], ['203 班', 2]]);
  page.body = sheet(row('112', [0, 1, 2]), row('203', [0, 1]), row('<b>', [])); await page.click('#btnGates'); await page.waitForFunction(() => !$('btnGates').disabled);
  assert.deepEqual(await open_(), [['112 班', 3], ['203 班', 2], ['<b> 班', 0]]);
  assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('.teacher-card').getBoundingClientRect(), out = [];
    for (const e of document.querySelectorAll('.gate-box button,.gate-box li span,.gate-box p')) { const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || e.scrollWidth > e.clientWidth + 1 && e.tagName === 'BUTTON') out.push(e.textContent); } return out; }), []);
});
