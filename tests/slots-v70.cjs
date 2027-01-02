/* v70 手動存檔 10 格；v74 另有一格自動存檔，不佔這 10 格 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { w = 1280, h = 720, touch = false, seed = {} } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const errors = [];
  const tab = async () => {
    const page = await ctx.newPage();
    page.asked = []; page.answer = true;
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { page.asked.push([d.type(), d.message()]); return page.answer ? d.accept() : d.dismiss(); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    return page;
  };
  const go = async page => { await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done); return page; };
  const page = await tab();
  if (Object.keys(seed).length) { /* 先在同一個網址放好舊資料，再開遊戲 */
    await page.route('**/seed', r => r.fulfill({ contentType: 'text/html', body: 'x' }));
    await page.goto('http://localhost/seed'); await page.evaluate(o => { for (const k in o) localStorage.setItem(k, o[k]); }, seed);
  }
  t.after(() => assert.deepEqual(errors, []));
  page.newTab = async () => go(await tab());
  return go(page);
}
/* v84 大地圖開著沒有信使長廊：開遊戲、讀回進度都落在主幹底層大廳；關著才是長廊 */
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && (CASTLE.on ? battleScene.quest?.key === 'trunk-hall' : battleScene.mode === 'explore') && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
async function play(page, job = 'builder', cls = '112') {
  await page.evaluate(async ([job, cls]) => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); pickGender('男版'); $('cls').value = cls; startGame(); }, [job, cls]);
  await ready(page);
}
const slots = page => page.evaluate(() => readSlots().map(s => s && [s.job, s.cls, s.lit, s.lv]));
const stored = page => page.evaluate(() => [localStorage.getItem('wangcheng'), localStorage.getItem('wangcheng-slots')]);

test('v70 自動存檔不會寫進 10 格；按「存檔」選一格才寫入，新分頁從「讀取紀錄」接著玩，內容都還在', { timeout: 120000 }, async t => {
  const page = await open(t);
  /* v82 沒有任何紀錄也能翻開旅誌（輸入旅誌密語） */
  assert.deepEqual(await page.evaluate(() => [$('btnContinue').hidden, $('btnLoad').disabled, $('loadNote').textContent]), [true, false, '讀取紀錄']);
  await page.click('#btnNew'); await page.waitForFunction(() => !$('scr-select').classList.contains('hidden'));
  await play(page);
  assert.equal(await page.evaluate(() => unsaved()), false, '剛開局不必提醒');
  await page.evaluate(() => { S.lit.push('pro-01', 'pro-02'); S.hero.lv = 7; S.moonShards = 3; S.loot.own.push('b-moon'); S.clues.push('線索一'); save(); backToTitle(); });
  assert.deepEqual(await stored(page), [null, null], '沒按存檔就不寫進裝置');
  assert.equal(await page.textContent('#btnContinue'), '回到剛才的冒險（2/5 房）');
  await page.click('#btnContinue'); await ready(page);
  await page.click('#btnMenu'); assert.equal(await page.textContent('#menuSave'), '存檔（有新進度）');
  assert.equal(await page.locator('#menuSystem').evaluate(b => b.classList.contains('has-news')), true, '系統有紅點'); await page.click('#menuSystem'); await page.click('#menuSave'); assert.equal(await page.locator('#slotList .slot').count(), 10);
  assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await page.locator('#slotList .slot').nth(3).click();
  assert.match(await page.textContent('#slotStatus'), /已存到第 4 格/); assert.match(await page.locator('#slotList .slot').nth(3).textContent(), /攻城師（男）・112 班・Lv 7・2\/5 房.*目前這局/);
  assert.deepEqual((await slots(page)).map((s, i) => s && [i, ...s]).filter(Boolean), [[3, 'builder', '112', 2, 7]]);
  await page.click('#slotClose'); assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), false);
  assert.equal(await page.evaluate(() => unsaved()), false); assert.deepEqual(page.asked, []);
  const b = await page.newTab();
  assert.equal(await b.evaluate(() => S.lit.length), 0, '另一個分頁沒有進行中的局');
  assert.match(await b.textContent('#btnContinue'), /^接著上次的冒險：攻城師（男）・112 班・Lv 7・2\/5 房$/); assert.equal(await b.textContent('#loadNote'), '讀取紀錄（1/10）');
  await b.click('#btnLoad'); assert.equal(await b.locator('#slotList .slot:disabled').count(), 9);
  await b.locator('#slotList .slot[data-slot="3"]').click(); await ready(b);
  assert.deepEqual(await b.evaluate(() => [S.job, S.gender, S.cls, S.lit, S.hero.lv, S.moonShards, S.loot.own.includes('b-moon'), S.clues, unsaved()]),
    ['builder', '男版', '112', ['pro-01', 'pro-02'], 7, 3, true, ['線索一'], false]);
});

test('v70 十格各自獨立：蓋掉別格、讀取或開新局會不見的進度都先問；取消就什麼都不動', { timeout: 120000 }, async t => {
  const page = await open(t);
  await play(page, 'builder', '112');
  await page.evaluate(() => { S.lit.push('pro-01'); saveToSlot(0); });
  await page.evaluate(() => newAdventure()); assert.deepEqual(page.asked, [], '已存檔就直接開新局');
  assert.deepEqual(await page.evaluate(() => [S.lit, S.hero.lv, hasLive(), Object.keys(S.classes)]), [[], 1, false, ['112']]);
  await play(page, 'appraiser', '301');
  await page.evaluate(() => { S.lit.push('pro-01', 'pro-02', 'pro-03'); openSlots('save'); });
  page.answer = false; await page.locator('#slotList .slot').first().click();
  assert.match(page.asked[0][1], /第 1 格已經有紀錄：\n攻城師（男）・112 班/); assert.deepEqual((await slots(page))[0], ['builder', '112', 1, 1]);
  await page.locator('#slotList .slot').nth(9).click(); assert.equal(page.asked.length, 1, '空格不用問');
  await page.locator('#slotList .slot').nth(9).click(); assert.equal(page.asked.length, 1, '存回自己那一格不用問');
  await page.evaluate(() => { closeSlots(); S.lit.push('pro-04'); });
  assert.equal(await page.evaluate(() => loadFromSlot(0)), false); assert.match(page.asked[1][1], /還沒存進紀錄格/);
  await page.evaluate(() => newAdventure()); assert.match(page.asked[2][1], /還沒存進紀錄格/); assert.equal(await page.evaluate(() => S.lit.length), 4);
  page.answer = true; await page.evaluate(() => openMenu()); await page.click('#menuSystem'); await page.locator('#pausePanel').getByRole('button', { name: '讀取紀錄' }).click();
  await page.locator('#slotList .slot[data-slot="0"]').click(); await page.waitForFunction(() => S.job === 'builder'); await ready(page);
  assert.deepEqual(await page.evaluate(() => [S.job, S.cls, S.lit, Object.keys(S.classes)]), ['builder', '112', ['pro-01'], ['112']]);
  /* 讀回來之後繼續玩，不會動到紀錄格裡的內容 */
  await page.evaluate(() => { S.lit.push('pro-05'); S.hero.lv = 20; save(); });
  assert.deepEqual([(await slots(page))[0], (await slots(page))[9]], [['builder', '112', 1, 1], ['appraiser', '301', 3, 1]]);
});

test('v70 換職業沿用同一局進度（在歇腳間的月光泉換）；重新整理會接回這一局；已經自動存檔，離開前不再跳提醒', { timeout: 120000 }, async t => {
  const page = await open(t);
  await play(page);
  await page.evaluate(() => { S.lit.push('pro-01'); S.hero.lv = 5; save(); });
  await page.click('#btnMenu'); assert.equal(await page.locator('#menuJob').isVisible(), false, 'v80 學生改到歇腳間換職業');
  await page.keyboard.press('Escape'); await page.evaluate(() => { enterRest(); }); await page.waitForFunction(() => atSpring() && battleScene.hero?.body?.blocked.down);
  await page.evaluate(() => openJobPanel());
  await page.click('[data-job=mechanic]'); await page.click('#jobGo');
  await page.waitForFunction(() => battleScene?.cfg?.jobKey === 'mechanic' && atSpring() && battleScene.hero?.body?.blocked.down);
  assert.deepEqual(await page.evaluate(() => [S.job, S.lit, S.hero.lv]), ['mechanic', ['pro-01'], 5]);
  await page.mouse.click(640, 300);
  /* v82 重新整理回到剛才停的房間（歇腳間），不再丟回長廊 */
  const resumed = () => page.waitForFunction(() => battleScene?.sys.isActive() && atSpring() && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.reload(); await resumed();
  assert.deepEqual(page.asked, [], '自動存檔寫好了就不提醒');
  assert.deepEqual(await page.evaluate(() => [S.job, S.lit, S.hero.lv, unsaved()]), ['mechanic', ['pro-01'], 5, true]);
  await page.evaluate(() => saveToSlot(2)); page.asked.length = 0;
  await page.mouse.click(640, 300); await page.evaluate(() => sessionStorage.removeItem('wangcheng-autoreload-at')); await page.reload(); await resumed();
  assert.deepEqual(page.asked, [], '存過就不提醒');
});

test('v70 舊版的自動存檔搬進第一格，只搬一次；空的舊檔直接清掉', { timeout: 90000 }, async t => {
  const old = JSON.stringify({ job: 'engineer', gender: '男版', cls: '203', started: true, gearOn: ['cloak'], classes: { 203: { lit: ['pro-01', 'pro-02'], exp: {} } } });
  const page = await open(t, { seed: { wangcheng: old } });
  assert.deepEqual((await slots(page))[0], ['engineer', '203', 2, 1]);
  assert.equal((await stored(page))[0], null); assert.equal(await page.textContent('#loadNote'), '讀取紀錄（1/10）');
  await page.click('#btnLoad'); assert.match(await page.locator('#slotList .slot').first().textContent(), /203 班.*之前的自動存檔/); await page.keyboard.press('Escape');
  assert.equal(await page.locator('#slotPanel').isVisible(), false);
  await page.click('#btnLoad'); await page.locator('#slotList .slot').first().click(); await ready(page);
  assert.deepEqual(await page.evaluate(() => [S.job, S.cls, S.lit.length, S.loot.wear.outfit]), ['mechanic', '203', 2, 'o0'], '測試期借穿、其實還沒取得的斗篷換回起始外衣');
  const empty = await open(t, { seed: { wangcheng: JSON.stringify({ job: 'builder', cls: '112', lit: [], classes: { 112: { lit: [], exp: {} } } }) } });
  assert.deepEqual(await stored(empty), [null, null]);
});

test('v70 壞掉的紀錄不會讓遊戲打不開，原始資料留一份；空間不足會說清楚、不假裝存好', { timeout: 90000 }, async t => {
  const page = await open(t, { seed: { 'wangcheng-slots': '[{"at":1' } });
  assert.deepEqual(await page.evaluate(() => [readSlots().filter(Boolean).length, localStorage.getItem('wangcheng-slots-broken')]), [0, '[{"at":1']);
  await play(page);
  assert.equal(await page.evaluate(() => { S.lit.push('pro-01'); openSlots('save'); const old = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'wangcheng-slots') throw new Error('Quota'); return old.call(this, k, v); }; const ok = saveToSlot(1); Storage.prototype.setItem = old; return ok; }), false);
  assert.match(page.asked[0][1], /存檔失敗/); assert.deepEqual(await page.evaluate(() => [unsaved(), S.slot]), [true, -1], '沒存成就不可以當成這一格');
  assert.equal(await page.evaluate(() => saveToSlot(1)), true);
  await page.evaluate(() => { const l = readSlots(); l[1].data.classes['112'].lit = 'x'; l[1].data.job = '?'; l[4] = 5; localStorage.setItem('wangcheng-slots', JSON.stringify(l)); closeSlots(); });
  await page.evaluate(() => loadFromSlot(1)); await ready(page);
  assert.deepEqual(await page.evaluate(() => [S.job, S.lit]), ['builder', []]);
});

test('v94 讀不懂的自動存檔先留原文：遊戲照常開、之後的自動存檔不會把它蓋掉、清除紀錄時一起清掉', { timeout: 90000 }, async t => {
  const page = await open(t, { seed: { 'wangcheng-auto-v2': '{"data":{"job":' } }), kept = () => page.evaluate(() => localStorage.getItem('wangcheng-auto-v2-broken'));
  assert.equal(await page.evaluate(() => readAuto()), null); assert.equal(await kept(), '{"data":{"job":');
  await play(page);
  await page.evaluate(() => { S.lit.push('pro-01'); save(); flushAuto(); });
  assert.equal(await page.evaluate(() => !!readAuto()), true, '新的一局照樣自動存檔'); assert.equal(await kept(), '{"data":{"job":');
  assert.match(await page.evaluate(() => fetch('js/story/teacher.js').then(r => r.text())), /AUTO_STORE\+"-broken"/, '清除清單要包含這份備份');
});

test('v70 蓋掉別人的紀錄一定先問：別的分頁存過、換了班級、套用別份進度，都不算「目前這局」', { timeout: 120000 }, async t => {
  const page = await open(t);
  await play(page, 'builder', '112');
  await page.evaluate(() => { S.lit.push('pro-01'); saveToSlot(0); saveToSlot(0); }); assert.deepEqual(page.asked, []);
  const b = await page.newTab(); await play(b, 'appraiser', '301');
  await b.evaluate(() => { S.lit.push('pro-01', 'pro-02', 'pro-03'); return saveToSlot(0); /* 問過才存的，晚一拍寫完 */ }); assert.equal(b.asked.length, 1);
  page.answer = false; await page.evaluate(() => openSlots('save'));
  assert.doesNotMatch(await page.locator('#slotList .slot').first().textContent(), /目前這局/);
  await page.locator('#slotList .slot').first().click(); assert.match(page.asked[0][1], /301 班/); assert.deepEqual((await slots(page))[0], ['appraiser', '301', 3, 1]);
  await page.evaluate(() => { closeSlots(); saveToSlot(1); }); page.asked.length = 0;
  await page.evaluate(() => { backToTitle(); applyClass('205'); saveToSlot(1); }); assert.equal(page.asked.length, 1, '換了班級'); 
  await page.evaluate(() => { applyClass('112'); saveToSlot(1); }); assert.equal(page.asked.length, 1, '換回原本的班級就是同一局');
  await page.evaluate(() => { adoptState({ ...blankState(), cls: '112', started: true, classes: { '112': { ...blankClass(), hero: { lv: 8, xp: 0 } } } }); });
  await page.waitForFunction(() => S.slot === undefined); assert.equal(await page.evaluate(() => unsaved()), true);
  page.answer = false; page.asked.length = 0; await page.evaluate(() => saveToSlot(1)); assert.equal(page.asked.length, 1, '套用新進度之後');
});

test('v70 連續快速讀兩格，畫面一定是最後讀的那一格；匯入只有等級的進度也算還沒存檔', { timeout: 90000 }, async t => {
  const page = await open(t);
  await play(page, 'builder', '112'); await page.evaluate(() => { S.lit.push('pro-01'); saveToSlot(0); newAdventure(); });
  await page.waitForFunction(() => !enteringExplore); await play(page, 'appraiser', '301'); await page.evaluate(() => { S.lit.push('pro-01', 'pro-02'); saveToSlot(1); });
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(async () => { loadFromSlot(0); await new Promise(r => setTimeout(r, 150)); loadFromSlot(1); });
  await page.waitForFunction(() => S.job === 'appraiser' && battleScene?.cfg.jobKey === 'appraiser' && battleScene.hero?.body.blocked.down && !enteringExplore);
  assert.deepEqual(await page.evaluate(() => [S.cls, S.lit.length, phaserGame.scene.isPaused('Explore')]), ['301', 2, false]);
  assert.deepEqual(await page.evaluate(() => [hasProgress({ classes: { 1: { hero: { lv: 8, xp: 0 } } } }), hasProgress({ classes: { 1: { clues: ['x'] } } }), hasProgress({ classes: { 1: blankClass() } }), slotOf({ cls: '1', classes: { 1: { boss: '' } } }).boss]), [true, true, false, 100]);
});

test('v70 選單鍵的紅點：過關或升級後亮起，存檔就熄掉；光打怪加經驗不會亮', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  const dot = () => page.evaluate(() => { refreshChar(); return $('btnMenu').classList.contains('needs-save'); });
  assert.equal(await dot(), false); await page.evaluate(() => { S.hero.xp = 3; }); assert.deepEqual([await dot(), await page.evaluate(() => unsaved())], [false, true]);
  await page.evaluate(() => { awardRoom(ROOMS[0]); }); assert.equal(await dot(), true);
  await page.evaluate(() => saveToSlot(0)); assert.equal(await dot(), false);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) test(`v70 ${w}×${h} 主選單、遊戲選單、紀錄格都在畫面內、字不被切`, { timeout: 60000 }, async t => {
  const page = await open(t, { w, h, touch });
  const check = async (what, sel, box) => assert.deepEqual(await page.evaluate(([sel, box]) => {
    const out = [], b = document.querySelector(box).getBoundingClientRect();
    for (const e of document.querySelectorAll(sel)) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), n = e.textContent.trim().slice(0, 20);
      if (r.left < Math.max(0, b.left) - .5 || r.right > Math.min(innerWidth, b.right) + .5) out.push('超出左右 ' + n);
      if (box !== '#slotPanel .help-card' && (r.top < -.5 || r.bottom > innerHeight + .5)) out.push('超出上下 ' + n);
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push('字被切 ' + n); }
    return out; }, [sel, box]), [], what);
  await check('主選單', '#scr-title button', 'body');
  await play(page, 'appraiser', '112');
  await page.evaluate(() => { for (const r of ROOMS) S.lit.push(r.id); S.hero.lv = 20; S.boss = 0; for (let i = 0; i < 9; i++) saveToSlot(i); S.hero.xp = 9; openMenu(); });
  await check('遊戲選單', '#pausePanel button', '#pausePanel .help-card'); await page.click('#menuSystem'); await page.click('#menuSave');
  await check('紀錄格', '#slotPanel button', '#slotPanel .help-card');
  await page.locator('#slotList .slot').nth(9).scrollIntoViewIfNeeded(); await page.locator('#slotList .slot').nth(9).click(); assert.match(await page.textContent('#slotStatus'), /第 10 格/);
  await page.locator('#slotClose').scrollIntoViewIfNeeded(); await page.click('#slotClose');
  await page.evaluate(() => backToTitle()); await check('有紀錄的主選單', '#scr-title button', 'body');
});
