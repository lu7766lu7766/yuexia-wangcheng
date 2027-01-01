/* v67 教師版／學生版分開、清除本機紀錄 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
/* 只在測試裡用的密碼：載入時把程式裡的雜湊換掉，正式密碼不寫在任何地方 */
const PW = 'Test-pass 99', SALT = '00112233445566778899aabbccddeeff';
const KEY = JSON.stringify({ salt: SALT, rounds: 1000, hash: crypto.pbkdf2Sync('testpass99', Buffer.from(SALT, 'hex'), 1000, 32, 'sha256').toString('hex') });
const teacherSource = fs.readFileSync(path.join(ROOT, 'js/story/teacher.js'), 'utf8');

async function open(t, { w = 1280, h = 720, touch = false, live = true, accept = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.dialogs = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => { page.dialogs.push(d.message()); return accept ? d.accept() : d.dismiss(); });
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const js = body => route.fulfill({ contentType: 'text/javascript; charset=utf-8', body });
    if (url.pathname === '/js/story/teacher.js') return js(teacherSource.replace(/\/\*KEY\*\/.*?\/\*KEY\*\//, KEY));
    if (live && url.pathname === '/js/core/game.js') return js(fs.readFileSync(path.join(ROOT, 'js/core/game.js'), 'utf8').replace('TRIAL={on:true}', 'TRIAL={on:false}').replace('trial:true}', 'trial:false}')); /* 正式版的解鎖規則 */
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore, null, { timeout: 30000 });
async function play(page) {
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); pickGender('男版'); startGame(); });
  await ready(page);
}
async function login(page, pw = PW) {
  await page.click('#btnTeacher');
  await page.fill('#teacherPw', pw);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.getElementById('teacherEnter').disabled);
}
const seen = (page, sel) => page.evaluate(q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => e.textContent.trim() || e.id), sel);
const tap = (page, sel) => page.locator(sel).click();
const next = page => page.locator('.ls-nav-btn.primary').click();

test('v67 程式裡只有加鹽雜湊；換密碼工具會寫入新的雜湊、不留下密碼，太短不接受', () => {
  const key = teacherSource.match(/\/\*KEY\*\/(.*?)\/\*KEY\*\//)[1];
  assert.match(key, /^\{salt:"[0-9a-f]{32}",rounds:600000,hash:"[0-9a-f]{64}"\}$/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teacher-'));
  try {
    fs.mkdirSync(dir + '/tools'); fs.mkdirSync(dir + '/js/story', { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'tools/teacher-password.cjs'), dir + '/tools/teacher-password.cjs');
    fs.writeFileSync(dir + '/js/story/teacher.js', teacherSource);
    const run = input => execFileSync(process.execPath, [dir + '/tools/teacher-password.cjs'], { input, stdio: ['pipe', 'pipe', 'pipe'] });
    assert.throws(() => run('ab-12\n'));
    assert.equal(fs.readFileSync(dir + '/js/story/teacher.js', 'utf8'), teacherSource);
    run('Moon Light-2026\n');
    const out = fs.readFileSync(dir + '/js/story/teacher.js', 'utf8'), k = out.match(/\/\*KEY\*\/\{salt:"(\w+)",rounds:(\d+),hash:"(\w+)"\}/);
    assert.equal(k[3], crypto.pbkdf2Sync('moonlight2026', Buffer.from(k[1], 'hex'), +k[2], 32, 'sha256').toString('hex'));
    assert.doesNotMatch(out, /moon ?light/i);
  } finally { fs.rmSync(dir, { recursive: true }); }
});

test('v67 打開就是學生版：主選單、選角、選單、房間、線索、Boss 都看不到老師工具，直接呼叫也不動作', { timeout: 90000 }, async t => {
  const page = await open(t);
  assert.deepEqual(await seen(page, '.teacher-only,#teacherBadge'), []);
  assert.equal(await page.getAttribute('#btnTeacher', 'aria-label'), '教師版');
  await page.click('#btnNew');
  assert.deepEqual(await seen(page, '.teacher-only'), []); assert.equal(await page.locator('#cls').isVisible(), true);
  await play(page);
  await page.click('#btnMenu');
  assert.deepEqual(await seen(page, '.teacher-only'), []);
  assert.deepEqual(await seen(page, '#pausePanel button'), ['繼續遊戲', '存檔', '裝備', '地圖', '線索', '系統']);
  await page.click('#menuSystem');
  assert.deepEqual(await seen(page, '#pausePanel button'), ['讀取紀錄', '線上存檔', '設定', '操作說明', '聲音開', '全螢幕', '回主選單', '返回']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const r = await page.evaluate(() => {
    const out = {}, shown = () => [...document.querySelectorAll('.teacher-only')].filter(e => e.getClientRects().length).map(e => e.textContent.trim());
    openLesson('pro-01'); out.room = shown(); out.quick = document.querySelectorAll('.ls-teacher-quick,.ls-reveal-btn,.ls-teacher-tasks').length;
    document.getElementById('lessonClue').click(); out.clue = shown(); out.pane = document.querySelector('[data-tools-pane]:not(.hidden)').dataset.toolsPane;
    toolsTab('dice'); out.dice = document.querySelector('[data-tools-pane]:not(.hidden)').dataset.toolsPane;
    openTools('tools'); out.tools = document.querySelector('[data-tools-pane]:not(.hidden)').dataset.toolsPane;
    S.lit.push('pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'); showBoss(); out.boss = shown(); out.board = document.querySelectorAll('#bossInteractiveHost button').length > 0; /* v82 共識 1/23：學生端不開黑板，直進戰場 */
    save(); clearDevice(); setTrial(true); out.lit = S.lit.length; out.trial = TRIAL.on; out.saved = !!sessionStorage.getItem('wangcheng-live');
    return out;
  });
  assert.deepEqual(r, { room: [], quick: 0, clue: [], pane: 'clues', dice: 'clues', tools: 'clues', boss: [], board: false, lit: 5, trial: false, saved: true });
  assert.deepEqual(page.dialogs, []);
});

test('v67 學生的教材：不能跳關、中途離開進度還在、看完也不點亮；打贏守衛才點亮，五間都點亮可以打 Boss，不寫入單頁教材的紀錄', { timeout: 120000 }, async t => {
  const page = await open(t);
  await play(page);
  const room = id => page.evaluate(id => openLesson(id), id), lit = () => page.evaluate(() => S.lit.length);
  await room('pro-01');
  await tap(page, '[data-step="3"]'); assert.match(await page.textContent('.ls-footer-hint'), /先依序完成/);
  assert.equal(await page.locator('.ls-nav-btn.primary').isDisabled(), true); assert.equal(await page.locator('.ls-battle-btn').isVisible(), false);
  await page.locator('.ls-choice-card').first().click(); await next(page);
  for (const [a, b] of [['video', 'remote'], ['weather', 'remote'], ['chat', 'remote'], ['calc', 'local'], ['torch', 'local'], ['photo', 'local']]) { await tap(page, `[data-item="${a}"]`); await tap(page, `[data-bucket="${b}"]`); }
  await page.evaluate(() => closeTools()); assert.equal(await lit(), 0);
  await room('pro-01'); assert.equal(await page.getAttribute('.ls-step.is-active', 'data-step'), '2', '回來直接接第三步');
  for (const id of ['map', 'media', 'msg']) { await tap(page, `[data-app="${id}"]`); await tap(page, `[data-need="${id}"]`); }
  await next(page); assert.match(await page.textContent('.ls-reward'), /教材只能複習/);
  const readOnly = async () => { assert.equal(await page.textContent('.ls-nav-btn.primary'), '回主幹' /* v84 沒有長廊 */); assert.equal(await page.locator('.ls-battle-btn').isVisible(), false); await next(page); assert.equal(await lit(), 0, '教材不點亮'); };
  await readOnly();
  await room('pro-02'); await page.locator('.ls-choice-card').nth(0).click(); await page.locator('.ls-choice-card').nth(1).click(); await next(page);
  for (const [m, d] of [['req', 'to-server'], ['res', 'to-client']]) { await tap(page, `[data-msg="${m}"]`); await tap(page, `[data-dir="${d}"]`); }
  await next(page); for (const [id, v] of [['b1', 'req'], ['b2', 'srv'], ['b3', 'ok']]) await tap(page, `[data-break="${id}"] [data-val="${v}"]`);
  await next(page); await readOnly();
  await room('pro-03'); await tap(page, '.ls-dns-btn'); await next(page);
  for (const key of ['protocol', 'host', 'path', 'query']) { await tap(page, `[data-brush="${key}"]`); for (const tok of await page.locator(`[data-part-key="${key}"]`).all()) await tok.click(); }
  await next(page); await tap(page, '[data-fake-opt="real-prize"]'); await next(page); await readOnly();
  await room('pro-04'); for (const c of await page.locator('.ls-guide-card').all()) await c.click(); await next(page);
  for (const c of ['200', '301', '403', '404', '500']) await tap(page, `[data-stamp="${c}"]`);
  await next(page); await tap(page, '[data-net="bad"]'); await tap(page, '[data-fix-path="/notice"]'); await next(page); await readOnly();
  await room('pro-05'); await page.getByRole('button', { name: '瀏覽器渲染畫面' }).click(); await next(page); await tap(page, '[data-bug="closing"]'); await next(page);
  await page.locator('.ls-block-btn').nth(3).click(); await next(page); await readOnly();
  /* 城門走真的關卡打贏守衛 */
  await page.evaluate(() => startQuest('pro-01'));
  await page.waitForFunction(() => battleScene?.quest?.id === 'pro-01' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => Zones.enter('square', 'back')); /* v83：守衛在城門廣場（前面九區的解謎在 zones-c-v83 走過） */
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { const q = battleScene.quest; QuestUi.close(); q.q.pass = true; q.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  /* 結算 →（v94）今天記住這一句 → 選去哪：一路按主要按鈕，出現「回到主幹」就按 */
  await page.waitForFunction(() => {
    QuestUi.lock = 0; const all = [...document.querySelectorAll('#questUi button')], back = all.find(b => b.textContent === '回到主幹');
    if (back) { back.click(); return true; } document.querySelector('#questUi .primary')?.click(); return false;
  }, null, { polling: 200, timeout: 8000 });
  await ready(page);
  assert.deepEqual(await page.evaluate(() => [S.lit.length, relicUnlocked('wolf'), relicUnlocked('mist'), S.moonShards, battleScene.time.now < battleScene.knowledgeBuffUntil, S.hero.lv > 1]), [1, false, false, 1, true, true]);
  await page.evaluate(() => { for (const r of ROOMS.slice(1)) awardRoom(r); save(); });
  assert.deepEqual(await page.evaluate(() => [S.lit.length, roomUnlock('boss').open, localStorage.getItem('yuexia-student-v1'), S.exp]), [5, true, null, {}]);
  await page.evaluate(() => openLesson('pro-02'));
  await tap(page, '[data-step="3"]'); assert.equal(await page.textContent('.ls-nav-btn.primary'), '回主幹' /* v84 沒有長廊 */); assert.equal(await page.locator('.ls-battle-btn').isVisible(), false);
  await next(page); assert.deepEqual(await page.evaluate(() => [S.lit.length, S.moonShards]), [5, 5], '再看一次不會重複領碎片');
});

test('v67 密碼：錯的進不去、連錯五次要等、大小寫與連字號不計較；重新整理還在、離開或新分頁就回學生版', { timeout: 90000 }, async t => {
  const page = await open(t);
  await login(page, ''); assert.match(await page.textContent('#teacherStatus'), /請輸入密碼/);
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#teacherPanel').isVisible(), false);
  for (let i = 0; i < 5; i++) { await login(page, 'nope' + i); assert.match(await page.textContent('#teacherStatus'), i < 4 ? /密碼不對/ : /等 30 秒/); assert.equal(await page.evaluate(() => Teacher.is()), false); await page.keyboard.press('Escape'); }
  await login(page); assert.match(await page.textContent('#teacherStatus'), /請等 \d+ 秒/, '等待期間連正確的也不收'); assert.equal(await page.evaluate(() => Teacher.is()), false);
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await login(page); assert.match(await page.textContent('#teacherStatus'), /請等 \d+ 秒/, '重新整理不能跳過等待'); await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('wangcheng-teacher-wait', JSON.stringify({ fails: 0, until: Date.now() - 1 }))); await page.reload(); await page.waitForFunction(() => preloadState.done);
  /* 驗證途中關掉又立刻重開，舊的那次不算 */
  assert.deepEqual(await page.evaluate(async () => { openTeacher(); $('teacherPw').value = 'testpass99'; const p = teacherLogin({ preventDefault() {} }); closeTeacher(); openTeacher(); await p; const r = [Teacher.is(), $('teacherEnter').disabled]; closeTeacher(); return r; }), [false, false]);
  /* 驗證途中關掉視窗就是取消 */
  assert.equal(await page.evaluate(async () => { openTeacher(); $('teacherPw').value = 'testpass99'; const p = teacherLogin({ preventDefault() {} }); closeTeacher(); await p; return Teacher.is(); }), false);
  /* 顯示／隱藏：空的時候提醒先輸入；打錯時留著內容可以看，重打會整個蓋掉；關掉視窗就清空 */
  const pw = () => page.evaluate(() => [$('teacherPw').type, $('teacherPw').value, $('teacherPwShow').textContent, document.activeElement.id]);
  await page.click('#btnTeacher'); await page.click('#teacherPwShow'); assert.deepEqual(await pw(), ['password', '', '顯示', 'teacherPw']); assert.match(await page.textContent('#teacherStatus'), /先輸入密碼/);
  await page.keyboard.type('wrong-1'); await page.click('#teacherPwShow'); assert.deepEqual(await pw(), ['text', 'wrong-1', '隱藏', 'teacherPw']); assert.equal(await page.textContent('#teacherStatus'), '');
  await page.click('#teacherPwShow'); assert.deepEqual(await pw(), ['password', 'wrong-1', '顯示', 'teacherPw']);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => /密碼不對/.test($('teacherStatus').textContent)); assert.equal((await pw())[1], 'wrong-1');
  await page.click('#teacherPwShow'); assert.deepEqual((await pw()).slice(0, 2), ['text', 'wrong-1']);
  await page.keyboard.press('Escape'); assert.deepEqual((await pw()).slice(0, 3), ['password', '', '顯示']);
  await login(page, 'TESTPASS99');
  assert.deepEqual(await page.evaluate(() => [Teacher.is(), document.body.dataset.role, $('teacherPw').value, $('teacherPw').type]), [true, 'teacher', '', 'password']);
  assert.equal(await page.locator('#teacherZone').isVisible(), true); await page.click('#teacherClose');
  assert.equal(await page.getAttribute('#btnTeacher', 'aria-label'), '教師專區'); assert.equal(await page.locator('#teacherBadge').isVisible(), true);
  await page.reload(); await page.waitForFunction(() => preloadState.done); assert.equal(await page.evaluate(() => Teacher.is()), true);
  const other = await page.context().newPage(); await other.route('**/*', r => { const f = path.join(ROOT, new URL(r.request().url()).pathname.slice(1) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await other.goto('http://localhost'); assert.equal(await other.evaluate(() => Teacher.is()), false, '新分頁是學生版'); await other.close();
  await play(page); await page.click('#btnMenu'); await page.click('#menuTeach');
  assert.deepEqual(await seen(page, '.menu-class button'), ['命運骰', 'EXP 發放', '遺物管理', '換職業', '教師專區', '返回']);
  await page.locator('.menu-class').getByRole('button', { name: '教師專區' }).click(); assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await page.getByRole('button', { name: '離開教師版' }).click();
  assert.deepEqual(await page.evaluate(() => [Teacher.is(), document.body.dataset.role, phaserGame.scene.isPaused('Explore')]), [false, 'student', false]);
  assert.equal(await page.evaluate(() => { openLesson('pro-01'); return document.querySelectorAll('.ls-teacher-quick').length; }), 0);
});

test('v67 老師開過的房間，離開教師版後不會留給學生；還原存檔後從第一步重新闖關；學生從選單看得到線索', { timeout: 90000 }, async t => {
  const page = await open(t);
  await login(page); await page.click('#teacherClose'); await play(page);
  await page.evaluate(() => { openLesson('pro-01'); closeTools(); openTeacher(); }); await page.getByRole('button', { name: '離開教師版' }).click();
  await page.click('#btnMap'); assert.equal(await page.locator('#returnRoom').isVisible(), false);
  assert.equal(await page.evaluate(() => { returnToRoom(); return document.querySelectorAll('.ls-mode-teacher,.ls-reveal-btn,.ls-teacher-quick').length; }), 0);
  /* 點亮前先匯出，點亮後再進一次房間，再匯入舊存檔 */
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportCSV())]);
  await page.evaluate(() => { openLesson('pro-01'); for (const k of [0, 1, 2]) roomProgress('pro-01').add(k); openLesson('pro-01'); });
  await next(page); assert.equal(await page.evaluate(() => S.lit.length), 0, '學生按完教材不點亮');
  await page.evaluate(() => { awardRoom(ROOMS[0]); save(); openLesson('pro-01'); closeTools(); });
  await page.evaluate(() => Teacher.enter());
  await page.setInputFiles('#csvFile', await file.path()); await page.waitForFunction(() => S.lit.length === 0);
  await page.evaluate(() => { Teacher.leave(); openLesson('pro-01'); });
  assert.equal(await page.getAttribute('.ls-step.is-active', 'data-step'), '0'); assert.equal(await page.locator('.ls-reward').count(), 0);
  await page.evaluate(() => { closeTools(); S.clues.push('長廊撿到的線索'); }); await page.click('#btnMenu');
  await page.locator('#pausePanel').getByRole('button', { name: '線索', exact: true }).click(); assert.match(await page.textContent('#clues'), /長廊撿到的線索/);
});

test('v67 清除本機紀錄：每一班都歸零、測試模式關掉、按鍵與音效設定留著，之後不會被寫回；取消就什麼都不動', { timeout: 90000 }, async t => {
  const page = await open(t, { live: false }); /* 用測試版的預設：全部開放 */
  await login(page); await page.click('#teacherClose'); await play(page);
  await page.evaluate(() => {
    for (const r of ROOMS) S.lit.push(r.id); S.hero.lv = 12; S.moonShards = 9; S.boss = 0; save(); applyClass('301'); S.lit.push('pro-01'); saveToSlot(0); applyClass('112'); saveToSlot(6);
    localStorage.setItem('yuexia-student-v1', '{"completed":["pro-01"]}'); localStorage.setItem('yuexia-keymap-v1', '{"keep":1}'); localStorage.setItem('wangcheng-muted', '1');
  });
  assert.deepEqual(await page.evaluate(() => [TRIAL.on, relicUnlocked('bat'), airJumpUnlocked()]), [true, true, true]);
  await page.evaluate(() => openMenu()); await page.click('#menuTeach'); await page.locator('.menu-class').getByRole('button', { name: '教師專區' }).click();
  await page.evaluate(() => { window.yes = confirm; window.confirm = m => { window.asked = m; return false; }; clearDevice(); window.confirm = yes; });
  assert.match(await page.evaluate(() => asked), /10 個紀錄格（目前有 2 個）/); assert.equal(await page.evaluate(() => !!sessionStorage.getItem('wangcheng-live') && readSlots().filter(Boolean).length === 2 && !deviceWiped), true);
  await Promise.all([page.waitForNavigation(), page.click('#btnClearDevice')]);
  await page.waitForFunction(() => preloadState.done);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('wangcheng-slots'), localStorage.getItem('yuexia-student-v1'), localStorage.getItem('yuexia-keymap-v1') !== null, localStorage.getItem('wangcheng-muted'), $('btnContinue').hidden, !$('scr-title').classList.contains('hidden')]),
    [null, null, true, '1', true, true]);
  assert.deepEqual(await page.evaluate(() => [TRIAL.on, AIR_JUMP.trial, S.lit, S.hero.lv, S.moonShards, S.boss, Object.keys(S.classes)]), [false, false, [], 1, 0, 100, ['112']]);
  await play(page);
  assert.deepEqual(await page.evaluate(() => [relicUnlocked('wolf'), relicUnlocked('mist'), relicUnlocked('bat'), airJumpUnlocked(), GEAR.filter(gearOwned).every(g => g.base)]), [false, false, false, false, true]);
  assert.equal(await page.evaluate(() => { deviceWiped = true; const old = sessionStorage.getItem('wangcheng-live'); S.hero.lv = 9; save(); return sessionStorage.getItem('wangcheng-live') === old; }), true, '清除後離開頁面前的存檔不會寫回');
});

test('v67 測試模式開關：遊戲中切換立刻生效、變身會變回、沒取得的裝備脫下；重新整理照舊', { timeout: 90000 }, async t => {
  const page = await open(t, { live: false });
  await login(page); await page.click('#teacherClose'); await play(page);
  await page.evaluate(() => { wearGear('b-moon', 'boots'); wearGear('w-builder-3', 'weapon'); S.trialHeroLv = 20; gearChanged(); battleScene.mana = 100; transform('蝙蝠'); });
  assert.deepEqual(await page.evaluate(() => [battleScene.form, wornId('boots'), heroLv(), airJumpUnlocked()]), ['蝙蝠', 'b-moon', 20, true]);
  await page.evaluate(() => openTeacher()); assert.equal(await page.textContent('#btnTrial'), '測試模式：開'); await page.click('#btnTrial');
  assert.equal(await page.textContent('#btnTrial'), '測試模式：關');
  const off = () => page.evaluate(() => [TRIAL.on, battleScene?.form, wornId('boots'), wornId('weapon'), heroLv(), airJumpUnlocked(), relicUnlocked('bat')]);
  assert.deepEqual(await off(), [false, '人', 'b0', 'w-builder-0', 1, false, false]);
  assert.equal(await page.evaluate(() => battleScene.maxhp === heroMaxHp(gearMods(wornGear()))), true);
  await page.evaluate(() => { closeTeacher(); backToTitle(); }); await page.reload(); await page.waitForFunction(() => preloadState.done);
  assert.deepEqual(await page.evaluate(() => [TRIAL.on, AIR_JUMP.trial]), [false, false]);
  await page.click('#btnTeacher'); await page.click('#btnTrial');
  assert.deepEqual(await page.evaluate(() => [TRIAL.on, AIR_JUMP.trial, relicUnlocked('bat')]), [true, true, true]);
});

test('v67 學生在「裝備 → 變身」用月光碎片升級；碎片不夠、還沒解鎖都不能按', { timeout: 60000 }, async t => {
  const page = await open(t);
  await play(page);
  await page.evaluate(() => { grantAbility('wolf', 'test'); S.moonShards = 4; openTools('equip'); gearTabSet('relic'); });
  assert.equal(await page.locator('.gear-relic .up').count(), 1);
  await page.click('.gear-relic .up');
  assert.deepEqual(await page.evaluate(() => [relicLevel('wolf'), S.moonShards]), [2, 1]);
  assert.equal(await page.locator('.gear-relic .up').isDisabled(), true);
  await page.evaluate(() => { S.moonShards = 3; renderEquip(); }); await page.click('.gear-relic .up');
  assert.deepEqual([await page.evaluate(() => relicLevel('wolf')), await page.locator('.gear-relic .up').count()], [3, 0]);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) test(`v67 ${w}×${h} 教師專區、選單、變身升級與領獎列都在畫面內、字不被切`, { timeout: 60000 }, async t => {
  const page = await open(t, { w, h, touch });
  const check = async (what, sel, box) => assert.deepEqual(await page.evaluate(([sel, box]) => {
    const out = [], b = document.querySelector(box).getBoundingClientRect();
    for (const e of document.querySelectorAll(sel)) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), n = e.textContent.trim() || e.id;
      if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) out.push('超出畫面 ' + n);
      if (r.left < b.left - .5 || r.right > b.right + .5) out.push('超出外框 ' + n);
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push('字被切 ' + n); }
    return out; }, [sel, box]), [], what);
  await page.click('#btnTeacher'); await check('登入', '#teacherPanel button,#teacherPw', '.teacher-card');
  await page.keyboard.press('Escape'); await login(page); await check('專區', '#teacherPanel button,#teacherZone p,#teacherZone a', '.teacher-card');
  await page.click('#teacherClose'); await play(page); await page.evaluate(() => openMenu()); for (const part of ['main', 'sys', 'class']) { await page.evaluate(p => menuPage(p), part); await check('選單 ' + part, '#pausePanel button', '#pausePanel .help-card'); }
  await page.evaluate(() => { closeMenu(); Teacher.leave(); for (const k of [0, 1, 2]) roomProgress('pro-01').add(k); openLesson('pro-01'); }); await check('領獎', '.ls-footer button', '.ls-footer');
  await page.evaluate(() => { for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test'); S.moonShards = 9; openTools('equip'); gearTabSet('relic'); });
  assert.equal(await page.locator('.gear-relic .up').count(), 3);
  for (let i = 0; i < 3; i++) assert.equal(await page.evaluate(i => { const c = document.querySelectorAll('.gear-relic')[i].getBoundingClientRect(), b = document.querySelectorAll('.gear-relic .up')[i], r = b.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && b.scrollWidth <= b.clientWidth + 1; }, i), true, '升級鈕在卡片內 ' + i);
});

test('v71 主選單只有開始與讀取；教師入口是右下角半透明的鑰匙，清除紀錄收在教師專區，取消就不清', { timeout: 60000 }, async t => {
  const page = await open(t, { accept: false });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.title-main button')].filter(b => b.getClientRects().length).map(b => b.querySelector('b').textContent)), ['踏入雲城', '翻開旅誌']);
  const key = await page.evaluate(() => { const e = $('btnTeacher'), r = e.getBoundingClientRect(); return [e.textContent.trim(), +getComputedStyle(e).opacity < .5, r.right > innerWidth - 30, r.bottom > innerHeight - 30, r.width >= 44 && r.height >= 44]; });
  assert.deepEqual(key, ['', true, true, true, true]);
  await page.evaluate(() => { S.lit.push('pro-01'); S.started = true; saveToSlot(0); });
  assert.equal(await page.locator('#btnClearDevice').isVisible(), false); await page.evaluate(() => clearDevice()); assert.deepEqual(page.dialogs, []);
  await login(page); await page.click('#btnClearDevice');
  assert.equal(page.dialogs.length, 1); assert.match(page.dialogs[0], /清除這台裝置上的全部紀錄/);
  assert.equal(await page.evaluate(() => readSlots()[0].lit), 1);
});
test('v68 穿上光環腳下沒有圈，數值照舊', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  const r = await page.evaluate(() => {
    const s = battleScene; S.loot.own.push('a-tower', 'a-frost', 'a-forge'); s.scene.pause();
    const look = id => { S.loot.wear.aura = id; s.applyGear(); s.syncDress(s.time.now); return [s.children.list.filter(o => o.visible && o !== s.heroHalo).length, s.maxhp /* 光環戴在頭後面（v94），腳下仍不能多東西 */, !!s.dress.ring, s.textures.exists('dress-ring')]; };
    return [null, 'a-tower', 'a-frost', 'a-forge'].map(look);
  });
  for (const x of r) assert.deepEqual([x[0], x[2], x[3]], [r[0][0], false, false]);
  assert.ok(r[1][1] > r[0][1] * 1.3, '燈塔徽記仍加生命');
});
