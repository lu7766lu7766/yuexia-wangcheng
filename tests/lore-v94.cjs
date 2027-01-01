/* v94 知識卡（lore.js）：36 張卡、解開才滑出、戰鬥中延後、換房補出、細看暫停、收集頁、舊存檔與密語、守衛答錯提示、版面。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const DOC = fs.readFileSync(path.join(ROOT, 'docs/v94/體檢與五輪優化.md'), 'utf8').split('## 知識卡內容')[1];
const ROWS = DOC.split('\n').filter(l => /^- [a-z]+-?\d｜/.test(l)).map(l => l.slice(2).split('｜'));

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, foes = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async off => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = off; pickJob('builder'); startGame();
  }, !foes);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; });
  return page;
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down
    && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
}
const solve = (page, flag) => page.evaluate(f => battleScene.quest.solve(f), flag);
const shown = page => page.waitForSelector('#loreCard:not([hidden])', { timeout: 20000 });
const gone = page => page.waitForFunction(() => !$('loreCard') || $('loreCard').hidden, null, { timeout: 20000 });
const cardRoom = page => page.evaluate(() => $('loreCard') && !$('loreCard').hidden ? $('loreCard').dataset.room : null);
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
const paused = page => page.evaluate(() => phaserGame.scene.isPaused('Explore'));

test('36 張卡：房號存在、解開旗標＝房號、內容跟設計稿一字不差、守衛題對照得到', { timeout: 90000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => ({
    cards: LORE_CARDS.map(c => [c.room, c.title, c.did, c.web, c.tryIt]),
    rooms: LORE_CARDS.map(c => ({ room: c.room, solve: ZONES.rooms[c.room]?.solve, name: ZONES.rooms[c.room]?.name })),
    quiz: Object.entries(LORE_QUIZ).map(([stage, table]) => {
      const ids = new Set();
      for (const pg of questPages(QUEST_ROOMS[stage])) {
        const bank = pg.type === 'order' ? pg.groups : typeof pg.items === 'function' ? pg.items(0, []) : pg.items;
        for (const it of bank) { ids.add(it.id); for (const r of it.rows || []) ids.add(stage === 'pro-05' ? (r.options[r.ans].includes('／') ? 'close' : 'open') : r.id); }
      }
      return { stage, unknown: stage === 'pro-03' ? [] : Object.keys(table).filter(id => !ids.has(id)), bad: Object.values(table).filter(room => !LORE_CARDS.some(c => c.room === room && c.zone === stage)) };
    })
  }));
  assert.equal(ROWS.length, 36);
  assert.deepEqual(info.cards, ROWS);
  for (const r of info.rooms) { assert.ok(r.name, r.room + ' 房間存在'); assert.equal(r.solve, r.room, r.room + ' 的解開旗標'); }
  for (const q of info.quiz) { assert.deepEqual(q.unknown, [], q.stage + ' 題目 id'); assert.deepEqual(q.bad, [], q.stage + ' 指到本區的卡'); }
});

test('解開才滑出：約 0.8 秒後、不暫停不搶焦點、6 秒收起、重進與重解不再跳；換房在下一間補出', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'hall-2');
  assert.equal(await cardRoom(page), null, '還沒解開不出現');
  await page.evaluate(() => { window.t0 = performance.now(); battleScene.quest.solve('hall-2'); });
  await shown(page);
  const at = await page.evaluate(() => ({ wait: performance.now() - t0, focus: document.activeElement?.id || '', tab: $('loreCard').tabIndex }));
  assert.ok(at.wait >= 700, '等了 ' + at.wait);
  assert.equal(at.focus === 'loreCard', false);
  assert.equal(at.tab, -1);
  assert.equal(await paused(page), false);
  assert.match(await page.textContent('#loreCard'), /打開網址就是寄信.*剛才你.*真的網站/);
  await gone(page);
  assert.ok(await page.evaluate(() => performance.now() - t0 >= 6500), '停夠 6 秒');
  await solve(page, 'hall-2');
  await go(page, 'hall-1'); await go(page, 'hall-2');
  await page.waitForTimeout(1500);
  assert.equal(await cardRoom(page), null);
  assert.equal(await page.evaluate(() => Lore.queue.length), 0);
  /* 解開後馬上換房：下一間補出 */
  await solve(page, 'hall-3');
  await go(page, 'hall-4');
  await shown(page);
  assert.equal(await cardRoom(page), 'hall-3');
});

test('打鬥中不出現：解開後有怪就等打完；守衛對話開著也等', { timeout: 150000 }, async t => {
  const page = await open(t, { foes: true });
  await page.evaluate(() => { S.hp = 9999; });
  const clear = () => page.evaluate(() => {
    battleScene.dead = false;
    for (const m of battleScene.mobs.getChildren()) { m.setData('dead', true); if (m.body) m.body.enable = false; m.setActive(false).setVisible(false); }
  });
  await go(page, 'tower2'); await clear();
  await solve(page, 'tower2'); /* 解開後伏擊 */
  await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 20000 });
  await page.waitForTimeout(2000);
  assert.equal(await cardRoom(page), null, '伏擊中不出現');
  assert.equal(await page.evaluate(() => Lore.queue.length + Number(!!Lore.now)), 1, '卡還排著');
  await page.waitForFunction(() => {
    for (const m of battleScene.mobs.getChildren()) { m.setData('dead', true); if (m.body) m.body.enable = false; m.setActive(false).setVisible(false); }
    return !!$('loreCard') && !$('loreCard').hidden;
  }, null, { timeout: 40000, polling: 200 });
  assert.equal(await cardRoom(page), 'tower2');
  await page.evaluate(() => QuestUi.card('測試', '<p>對話中</p>', [['好', () => QuestUi.close()]]));
  await gone(page);
  await page.evaluate(() => QuestUi.close());
  await shown(page);
});

test('細看：按 I 或點卡片打開並暫停，Esc／按鈕關閉後恢復；標籤當文字顯示、用等寬字', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.keyboard.press('KeyI');
  assert.equal(await page.locator('#lorePanel:not(.hidden)').count(), 0, '沒有卡時 I 不做事');
  await go(page, 'reply-2');
  await solve(page, 'reply-2'); await shown(page);
  const plain = () => page.evaluate(() => ['#loreCard', '#lorePanel', '#loreBook'].flatMap(s => [...document.querySelectorAll(s + ' a, ' + s + ' body, ' + s + ' html, ' + s + ' strong, ' + s + ' code *')]).length);
  assert.equal(await plain(), 0);
  assert.match(await page.textContent('#loreCard'), /<b>重要<\/b>/);
  await page.keyboard.press('KeyI');
  await page.waitForSelector('#lorePanel:not(.hidden)');
  assert.equal(await paused(page), true);
  assert.match(await page.textContent('#lorePanel'), /試試看/);
  const code = await page.evaluate(() => [...document.querySelectorAll('#lorePanel code')].map(c => [c.textContent, getComputedStyle(c).fontFamily]));
  assert.ok(code.some(([text, font]) => text === '<b>' && /mono|Menlo|Consolas/i.test(font)), JSON.stringify(code));
  await page.keyboard.press('Escape');
  await page.waitForSelector('#lorePanel', { state: 'hidden' });
  assert.equal(await paused(page), false);
  assert.equal(await page.locator('#pausePanel:not(.hidden)').count(), 0, 'Esc 只關卡片，不開暫停選單');
  assert.equal(await cardRoom(page), null, '細看過就收掉');
  for (const room of ['reply-3', 'reply-4', 'reply-7', 'reply-8']) {
    await page.evaluate(r => { zoneWorld('pro-05').solved.push(r); Lore.open(r); }, room);
    assert.equal(await plain(), 0, room);
    await page.click('#lorePanel .lore-close');
    assert.equal(await paused(page), false);
  }
  await go(page, 'reply-5'); await solve(page, 'reply-5'); await shown(page);
  await page.click('#loreCard');
  await page.waitForSelector('#lorePanel:not(.hidden)');
  assert.equal(await paused(page), true);
  await page.click('#lorePanel .lore-close');
  assert.equal(await paused(page), false);
});

test('收集頁：n／36、依區分組、鎖住的顯示房名；收滿給一次碎片；讀檔與密語自動推算', { timeout: 120000 }, async t => {
  const page = await open(t);
  const book = () => page.evaluate(() => { openTools('tools'); toolsTab('clues'); return {
    head: document.querySelector('#loreBook h3').textContent, jump: $('loreJump').textContent,
    regions: [...document.querySelectorAll('#loreBook h4')].map(h => h.textContent.replace(/\s+/g, ' ')),
    open: [...document.querySelectorAll('#loreBook button[data-lore]')].map(b => b.dataset.lore),
    locked: [...document.querySelectorAll('#loreBook .is-locked')].map(e => e.textContent) }; });
  let b = await book();
  assert.equal(b.head, '知識卡 0／36'); assert.match(b.jump, /0／36/);
  assert.equal(b.regions.length, 5); assert.equal(b.locked.length, 36);
  assert.ok(b.locked[0].includes(await page.evaluate(() => ZONES.rooms.tower1.name)));
  /* 解滿城門以外留一間：最後一間解開那一下給 1 片 */
  const before = await page.evaluate(() => { zoneWorld('pro-01').solved.push('tower1', 'tower2', 'tower3', 'water1', 'water2', 'water3', 'belfry1', 'belfry2', 'belfry3', 'engine1', 'engine2'); return S.loot.scraps; });
  await page.evaluate(() => enterExplore(true));
  await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await go(page, 'engine3'); await solve(page, 'engine3'); await shown(page);
  assert.match(await page.textContent('#loreCard'), /城門知識卡收滿！鍛造碎片 \+1/);
  assert.equal(await page.evaluate(() => S.loot.scraps), before + 2); /* 收滿 1 片＋v94 第 5 輪解謎回報 1 片 */
  await solve(page, 'engine3');
  assert.equal(await page.evaluate(() => S.loot.scraps), before + 2, '重解不再給');
  b = await book();
  assert.equal(b.head, '知識卡 12／36'); assert.match(b.regions[0], /12／12.*收滿/); assert.equal(b.open.length, 12);
  await page.click('#loreBook button[data-lore="tower1"]');
  await page.waitForSelector('#lorePanel:not(.hidden)');
  assert.match(await page.textContent('#lorePanel'), /內容從遠方來/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#lorePanel', { state: 'hidden' });
  assert.equal(await page.locator('#scr-game:not(.hidden)').count(), 0, '從線索頁關掉還停在線索頁');
  /* 密語帶得走：讀進來卡都在、碎片不重複領、不補跳卡片 */
  const round = await page.evaluate(() => {
    const code = encodePass(S).code, p = decodePass(code);
    CastleRun.reset();
    adoptState({ ...blankState(), job: p.job, gender: p.gender, cls: '112', tutorialDone: p.tutorialDone, classes: { 112: p.c }, started: true, posX: 300, fromPass: true });
    return { n: Lore.count(), scraps: S.loot.scraps, queue: Lore.queue.length };
  });
  assert.deepEqual(round, { n: 12, scraps: before + 2, queue: 0 });
  /* 舊存檔：只有關卡紀錄、沒有大地圖欄位；沒解過任何房的更舊存檔是 0 張 */
  const old = await page.evaluate(() => {
    const world = { here: '', solved: ['tower1', 'bridge', 'water1'], keys: [], chests: [], short: [], seen: [] };
    const load = quest => { CastleRun.reset(); adoptState({ ...blankState(), job: 'builder', cls: '112', classes: { 112: { ...blankClass(), quest } }, started: true }); return Lore.count(); };
    return [load({ 'pro-01': { talk: false, found: [], pass: false, lose: 0, answered: 0, world } }), load({})];
  });
  assert.deepEqual(old, [2, 0]);
});

test('守衛題答錯：指回拿到的那張卡；沒拿到、對不上的不加；題目與選項不變', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => startQuest('pro-02'));
  await page.waitForFunction(() => /^hall-/.test(battleScene?.quest?.key || '') && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => zoneWorld('pro-02').solved.push('hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8'));
  await go(page, 'hall-9', 'back');
  const wrong = () => page.evaluate(() => {
    QuestUi.close();
    const q = battleScene.quest; q.page = 1; q.q.answered = 1; q.ask();
    const d = QuestUi.quizDeal;
    QuestUi.state.picks = d.map(it => (it.ansIndex + 1) % it.options.length); QuestUi.lock = 0; QuestUi.submit();
    return { id: d[0].id, hint: document.querySelector('#questUi .q-lore')?.textContent || '', buttons: [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent) };
  });
  const none = await wrong();
  assert.equal(none.hint, '', '還沒拿到卡');
  assert.equal(none.buttons.length, 2);
  await page.evaluate(() => zoneWorld('pro-02').solved.push('hall-2', 'hall-3'));
  const got = await wrong();
  const title = await page.evaluate(id => Lore.card(LORE_QUIZ['pro-02'][id]).title, got.id);
  assert.equal(got.hint, `想一想知識卡〈${title}〉`);
  assert.deepEqual(got.buttons, none.buttons);
  await page.click('#questUi .q-lore button');
  await page.waitForSelector('#lorePanel:not(.hidden)');
  assert.ok((await page.textContent('#lorePanel')).includes(title));
  await page.click('#lorePanel .lore-close');
  assert.equal(await page.locator('#questUi .q-box').count(), 1, '回到原本的結果框');
});

for (const [w, h, touch, notch] of [[844, 390, true], [667, 375, true], [1024, 768, true], [1366, 768, false], [667, 320, true], [568, 270, true], [852, 393, true, { top: 0, left: 59, right: 59, bottom: 21 }], [812, 330, true, { top: 0, left: 44, right: 44, bottom: 21 }]]) {
  test(`版面 ${w}×${h}${notch ? '（有瀏海）' : ''}：滑出卡不出界、不蓋按鍵與 HUD、字至少 14px；細看與收集頁不出界`, { timeout: 90000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch });
    if (notch) { /* 使用者 2027-01-01：手機版知識卡超出螢幕（卡在瀏海底下） */
      await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: notch });
      await page.evaluate(() => { SafeArea.v = null; });
    }
    const safe = notch || { left: 0, right: 0, top: 0, bottom: 0 };
    const fit = (root, keys) => page.evaluate(([root, keys, safe]) => {
      const out = [], el = document.querySelector(root), box = el.getBoundingClientRect();
      const out1 = (r, n) => { if (r.left < safe.left - .5 || r.right > innerWidth - safe.right + .5 || r.top < safe.top - .5 || r.bottom > innerHeight - safe.bottom + .5) out.push('出界 ' + n); };
      if (keys) out1(box, root);
      for (const e of [el, ...el.querySelectorAll('*')]) {
        if (!e.getClientRects().length || e.closest('svg') || e.matches('.sr-only')) continue;
        if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14) out.push('字太小 ' + e.className);
        const r = e.getBoundingClientRect();
        if (r.left < box.left - .5 || r.right > box.right + .5) out.push('超出卡片 ' + (e.className || e.tagName));
      }
      if (keys) for (const n of document.querySelectorAll('#scr-game button,#joyBase,#domHud')) {
        const r = n.getBoundingClientRect();
        if (n !== el && r.width && r.height && Math.min(box.right, r.right) - Math.max(box.left, r.left) > 1 && Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top) > 1) out.push('蓋到 ' + (n.id || n.textContent.trim().slice(0, 8)));
      }
      return out;
    }, [root, keys, safe]);
    for (const room of ['reply-8', 'sort-4']) { /* 字最多、左上有「追逐」鈕的房間 */
      await go(page, room);
      await page.evaluate(() => { Lore.reset(); battleScene.fxReduced = true; });
      await solve(page, room); await shown(page);
      assert.deepEqual(await fit('#loreCard', true), [], room);
      assert.equal(await page.evaluate(() => getComputedStyle($('loreCard')).animationName), 'none', '減少動態直接出現');
      const hero = await page.evaluate(() => { const s = battleScene, c = s.game.canvas.getBoundingClientRect(), v = s.cameras.main.worldView, r = $('loreCard').getBoundingClientRect();
        const x = c.left + (s.hero.x - v.x) * c.width / v.width, y = c.top + (s.hero.body.bottom - 60 - v.y) * c.height / v.height;
        return x > r.left && x < r.right && y > r.top && y < r.bottom; });
      assert.equal(hero, false, '不蓋主角');
      assert.deepEqual(await page.evaluate(safe => [...document.querySelectorAll('#scr-game button,body>button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && b.checkVisibility() && (r.left < safe.left - .5 || r.right > innerWidth - safe.right + .5); }).map(b => b.id || b.textContent.trim()), safe), [], '按鈕伸進瀏海');
      await shot(page, `${w}x${h}-card-${room}`);
      await page.click('#loreCard');
      await page.waitForSelector('#lorePanel:not(.hidden)');
      assert.deepEqual(await fit('#lorePanel .lore-detail', false), []);
      assert.ok(await page.evaluate(safe => { const r = document.querySelector('.lore-detail').getBoundingClientRect(); const c = document.querySelector('.lore-close').getBoundingClientRect(); return r.top >= safe.top && r.bottom <= innerHeight - safe.bottom && r.left >= safe.left && r.right <= innerWidth - safe.right && c.top > r.top && c.bottom < r.bottom; }, safe), '細看整張在看得到的地方，關閉鈕也在');
      const gone2 = await page.evaluate(safe => { const q = battleScene.quest, c = battleScene.game.canvas.getBoundingClientRect(), k = c.width / battleScene.scale.width; return c.left + (q.mapG.x + 1150 * q.mapG.scaleX) * k - (innerWidth - safe.right); }, safe);
      assert.ok(gone2 <= 1, '小地圖右邊伸進瀏海 ' + gone2);
      await page.click('#lorePanel .lore-close');
    }
    await page.evaluate(() => { openTools('tools'); toolsTab('clues'); $('loreBook').scrollIntoView(); });
    assert.deepEqual(await fit('#loreBook', false), []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  });
}

for (const [w, h, job] of [[568, 320, 'mechanic'], [667, 320, 'appraiser'], [844, 390, 'builder']])
  test(`知識卡和裝備卡同時要出現（${w}×${h}）：不蓋到任何按鈕，擺不下就排隊，兩張最後都看得到`, { timeout: 90000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await page.evaluate(job => { for (const a of ['airJump', 'bat', 'mist', 'wolf']) grantAbility(a, 'test'); S.job = job; }, job);
    await go(page, 'sort-4'); await page.evaluate(() => Lore.reset());
    await solve(page, 'sort-4'); await shown(page);
    await page.evaluate(() => { const g = gearById('o3'); S.loot.own.push(g.id); Treasure.offer(g); });
    const over = () => page.evaluate(() => { const out = [];
      for (const id of ['loreCard', 'treasureCard']) { const el = $(id); if (!el || el.hidden) continue; const a = { left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight };
        for (const n of document.querySelectorAll('#scr-game button,#joyBase')) { if (el.contains(n) || !n.checkVisibility({ visibilityProperty: true })) continue; const r = n.getBoundingClientRect();
          if (r.width && Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2) out.push(id + ' 蓋到 ' + (n.id || n.className)); } } return out; });
    await page.waitForTimeout(400); assert.deepEqual(await over(), [], '兩張同時');
    await page.waitForFunction(() => $('treasureCard') && !$('treasureCard').hidden, null, { timeout: 15000 });
    await page.waitForTimeout(300); assert.deepEqual(await over(), [], '裝備卡出來以後');
  });
