require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v71 老師的關卡開關：試算表打勾，遊戲只讀 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
/* 照真正的試算表：右邊有空白欄與說明欄，下面有一串只有勾選框的空列 */
const HEAD = '"班級","城門","信使大廳","地圖室","分揀室","回信室","Boss","","使用說明"';
const row = (cls, open) => `"${cls}",` + [0, 1, 2, 3, 4, 5].map(i => `"${open.includes(i) ? 'TRUE' : 'FALSE'}"`).join(',') + ',"","一列一個班，打勾＝開放。"';
const sheet = (...rows) => [HEAD, ...rows, row('', []), row('', [])].join('\n') + '\n';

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
  await page.evaluate(async cls => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); $('cls').value = cls; startGame(); }, cls);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
}
const states = page => page.evaluate(() => ROOMS.map(r => roomUnlock(r.id).open));

test('v71 只開放打勾的關：門、地圖、推薦下一站一致；老師勾選後不用重開遊戲就能進；點亮過的不會再鎖', { timeout: 90000 }, async t => {
  const page = await open(t, sheet(row('112', [0]), row('203', [0, 1, 2])));
  await play(page);
  assert.deepEqual(await states(page), [true, false, false, false, false]);
  await page.evaluate(() => { battleScene.hero.body.reset(1200, battleScene.hero.y); }); await page.waitForFunction(() => battleScene.heroMark.kind === 'shut');
  await page.evaluate(() => tryEnterDoor()); assert.match(await page.textContent('#tutorialMsg'), /老師還沒開放這一關/); assert.equal(await page.locator('#view-room').isVisible(), false);
  await page.evaluate(() => { S.lit.push('pro-01'); openTools('map'); renderMap(); });
  assert.equal(await page.evaluate(() => nextRoom()), undefined, '沒有開放的下一站就不推薦');
  assert.equal(await page.locator('#map .room.locked').count(), 5); assert.match(await page.locator('#map .room').nth(1).textContent(), /還沒開放/);
  page.body = sheet(row('112', [1]), row('203', [0])); 
  await page.evaluate(() => { Gates.last -= 20000; }); await page.locator('#map .room').nth(1).click(); /* 點鎖住的關會順便重新讀取 */
  await page.waitForFunction(() => roomUnlock('pro-02').open);
  assert.deepEqual(await states(page), [true, true, false, false, false], '城門已點亮，老師關掉也不再鎖');
  assert.deepEqual(await page.evaluate(() => [$('courseMsg').textContent, $('tutorialMsg').textContent].filter(s => s.includes('🔒'))), [], '開放後不留著舊的鎖住提示');
  assert.match(await page.locator('#map .room').nth(1).textContent(), /推薦下一站/);
  await page.locator('#map .room').nth(1).click(); await page.waitForFunction(() => battleScene?.quest?.id === 'pro-02' && battleScene.hero?.body?.blocked.down);
  await page.evaluate(() => leaveQuest()); await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest); await page.evaluate(() => openLesson('pro-02')); assert.equal(await page.locator('#view-room').isVisible(), true);
  await page.evaluate(() => finishRoom(false)); assert.deepEqual(await page.evaluate(() => S.lit), ['pro-01'], '學生在教材按完成不點亮');
  await page.evaluate(() => { closeTools(); openRoom('pro-02'); }); await page.waitForFunction(() => battleScene?.quest?.id === 'pro-02' && battleScene.hero?.body?.blocked.down);
  page.body = sheet(row('112', [])); await page.evaluate(() => Gates.refresh(0)); /* 打到一半老師把這關關掉 */
  await page.evaluate(() => { const q = battleScene.quest; QuestUi.close(); q.q.pass = true; q.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => S.lit), ['pro-01', 'pro-02'], '已經進去的那一關做完仍然算數');
  assert.deepEqual([...new Set(page.asked.map(a => a[0] + a[2]))], ['GET']); assert.ok(page.asked.every(a => !/112|203|builder/.test(a[1])), '讀取時不送出班級或學生資料');
});

test('v71 沒列在表上的班級會說清楚；Boss 要五間都點亮而且老師開放；老師身分不受限制', { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0, 1, 2, 3, 4]), row('301', [0, 1, 2, 3, 4, 5])));
  await play(page, '999');
  assert.deepEqual(await page.evaluate(() => [roomUnlock('pro-01').open, roomUnlock('pro-01').reason]), [false, '老師還沒開放給「999」班，班級選對了嗎？']);
  const boss = cls => page.evaluate(cls => { applyClass(cls); S.lit.splice(0, 9, ...ROOMS.map(r => r.id)); return roomUnlock('boss'); }, cls);
  assert.deepEqual(await boss('112'), { open: false, reason: '老師還沒開放這一關' }); assert.deepEqual(await boss('301'), { open: true, reason: '' });
  assert.deepEqual(await page.evaluate(() => { S.lit.pop(); const a = roomUnlock('boss').open; applyClass('112'); S.boss = 0; return [a, roomUnlock('boss').open, hasSeal()]; }), [false, true, true]);
  assert.equal(await page.evaluate(() => { applyClass('999'); const keep = Teacher.trial; Teacher.trial = () => true; const r = ROOMS.every(r => roomUnlock(r.id).open); Teacher.trial = keep; return r; }), true);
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

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1280, 720, false]]) test(`v71 ${w}×${h} 老師面板列出每班開放的關卡，按「更新關卡開關」立刻更新，排版不超出、班級再多也按得到最下面的按鈕`, { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0]), row('203', [0, 1])), { w, h, touch });
  await page.evaluate(async () => {
    await CloudEntry.load();
    Cloud.info = () => ({ uid: 't-1', role: 'teacher', signedIn: true, email: 't@example.test' });
    Cloud.status = () => 'teacher';
    Teacher.syncSession();
    CloudUI.open();
  });
  const open_ = () => page.evaluate(() => [...document.querySelectorAll('#gateList li')].map(l => [l.querySelector('b').textContent, l.querySelectorAll('.is-open').length]));
  assert.deepEqual(await open_(), [['112 班', 1], ['203 班', 2]]);
  page.body = sheet(row('112', [0, 1, 2]), row('203', [0, 1]), row('<b>', [])); await page.click('#btnGates'); await page.waitForFunction(() => !$('btnGates').disabled);
  assert.deepEqual(await open_(), [['112 班', 3], ['203 班', 2], ['<b> 班', 0]]);
  assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('#cloudPanel .cloud-card').getBoundingClientRect(), out = [];
    for (const e of document.querySelectorAll('.gate-box button,.gate-box li span,.gate-box p')) { const r = e.getBoundingClientRect(); if (r.left < b.left || r.right > b.right || e.scrollWidth > e.clientWidth + 1 && e.tagName === 'BUTTON') out.push(e.textContent); } return out; }), []);
  for (const n of [0, 2, 6, 14]) {
    page.body = n ? sheet(...Array.from({ length: n }, (_, i) => row(String(101 + i), [0, 1, 2]))) : null; await page.evaluate(() => { Gates.data = null; return Gates.refresh(0); });
    assert.deepEqual(await page.evaluate(() => { const card = document.querySelector('#cloudPanel .cloud-card'), b = card.getBoundingClientRect(), out = [];
      for (const e of card.querySelectorAll('#btnTeacherCloud,#btnTrial,#btnClearDevice,[data-act="logout"],[data-act="close"]')) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect();
        if (r.left < b.left || r.right > b.right) out.push('左右超出 ' + e.textContent); }
      return out; }), [], n + ' 個班級');
  }
});

test('v71 切換測試模式時門牌與地圖立刻同步；換一局或讀檔不沿用上一局的通行', { timeout: 90000 }, async t => {
  const page = await open(t, sheet(row('112', [0, 1])));
  await play(page);
  const door = () => page.evaluate(() => [battleScene.doorSprites.find(d => d.id === 'pro-03').state === 'locked', document.querySelectorAll('#map .room.locked[onclick*="pro-"]').length]);
  assert.deepEqual(await door(), [true, 3]);
  await page.evaluate(() => { Teacher.trial = () => true; gatesChanged(); });
  assert.deepEqual(await door(), [false, 0], '開測試模式後');
  await page.evaluate(() => { Teacher.trial = () => false; gatesChanged(); });
  assert.deepEqual(await door(), [true, 3], '關測試模式後');
  await page.evaluate(() => { openRoom('pro-02'); closeTools(); saveToSlot(0); }); page.body = sheet(row('112', [0])); await page.evaluate(() => Gates.refresh(0));
  assert.equal(await page.evaluate(() => roomUnlock('pro-02').open), true, '同一局已經進去的不會被趕出來');
  await page.evaluate(() => newAdventure()); await play(page); assert.equal(await page.evaluate(() => roomUnlock('pro-02').open), false, '開新的一局');
  await page.evaluate(() => { Gates.enter('pro-02'); loadFromSlot(0); }); assert.equal(await page.evaluate(() => roomUnlock('pro-02').open), false, '讀取紀錄');
});

test('v71 分頁只有表頭＝還沒開始用；班級與 Boss 欄寫法有出入也認得', { timeout: 60000 }, async t => {
  const page = await open(t, HEAD + '\n');
  assert.deepEqual([await page.evaluate(() => Gates.data), await states(page)], [null, [true, true, true, true, true]]);
  for (const name of ['112班', '１１２', ' 112 班 ']) { page.body = sheet(row(name, [0])); await page.evaluate(() => Gates.refresh(0)); assert.deepEqual(await states(page), [true, false, false, false, false], name); }
  page.body = sheet(row('112', [1])).replace('Boss', 'boss'); await page.evaluate(() => Gates.refresh(0)); assert.deepEqual(await states(page), [false, true, false, false, false]);
  assert.deepEqual(await page.evaluate(() => [null, '', 100, 60].map(boss => hasProgress({ classes: { 112: { boss } } }))), [false, false, false, true]);
});

test('有殘缺列時採用其餘新資料，殘缺班沿用快取或暫時全開，完整快取留待重載', { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0]), row('203', [1]), row('204', [2])));
  const cached = () => page.evaluate(() => localStorage.getItem('wangcheng-gates'));
  const before = await cached();
  const forClass = cls => page.evaluate(cls => { applyClass(cls); return ROOMS.map(r => roomUnlock(r.id).open); }, cls);
  page.body = sheet('１１２班', row('203', [4]), '301');
  await page.evaluate(() => Gates.refresh(0));
  assert.deepEqual(await forClass('112'), [true, false, false, false, false]);
  assert.deepEqual(await forClass('203'), [false, false, false, false, true]);
  assert.deepEqual(await forClass('301'), [true, true, true, true, true]);
  assert.deepEqual(await forClass('204'), [false, false, false, false, false], '有效班級名單中未列出');
  assert.equal(await cached(), before, '部分更新只套用在這次讀取');
  await page.evaluate(async () => {
    await CloudEntry.load();
    Cloud.info = () => ({ uid: 't-1', role: 'teacher', signedIn: true });
    Cloud.status = () => 'teacher';
    Teacher.syncSession();
    CloudUI.open();
  });
  assert.equal(await page.locator('#gateInfo.is-error').count(), 1);
  assert.match(await page.textContent('#gateInfo'), /112.*301.*資料不完整.*其他班級已更新/);
  await page.evaluate(() => {
    Cloud.info = () => null;
    Cloud.status = () => 'out';
    Teacher.syncSession();
    CloudUI.dismiss();
  });
  page.body = sheet(row('112', [3]).slice(0, -1)); /* 結尾引號殘缺 */
  await page.evaluate(() => Gates.refresh(0));
  assert.deepEqual(await forClass('203'), [false, true, false, false, false]);
  assert.deepEqual(await forClass('204'), [false, false, true, false, false]);
  assert.equal(await cached(), before);
  page.body = sheet(row('112', []), row('203', [3]));
  await page.evaluate(() => Gates.refresh(0));
  assert.deepEqual(await forClass('112'), [false, false, false, false, false], '完整而未勾選才是全關');
  assert.deepEqual(await forClass('203'), [false, false, false, true, false]);
  assert.notEqual(await cached(), before);
});

test('真正的試算表格式：空列只有沒勾的勾選框不算錯；勾了卻沒填班級才提醒', { timeout: 60000 }, async t => {
  const page = await open(t, sheet(row('112', [0])));
  const read = text => page.evaluate(text => { const r = Gates.parse(text); return [r.error || '', r.data && Object.keys(r.data.classes)]; }, text);
  assert.deepEqual(await page.evaluate(() => [Gates.error, Gates.failed, Gates.data.classes['112']]), ['', false, ['pro-01']]);
  assert.deepEqual(await read(sheet(row('112', [0]), row('203', [1]))), ['', ['112', '203']]);
  assert.match((await read(sheet(row('112', [0]), row('', [2]))))[0], /沒填班級/);
});
