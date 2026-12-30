require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v80 守衛倒下的演出、歇腳間（補滿、存檔、換職業） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, { w = 1280, h = 720, touch = false, job = 'builder' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async j => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); startGame(); }, job);
  await ready(page, () => battleScene?.mode === 'explore'); return page;
}
const ready = async (page, fn) => { await page.waitForFunction(fn, null, { timeout: 30000 }); await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 }); };
const goto = (page, x) => page.evaluate(x => battleScene.hero.body.reset(x, battleScene.hero.y), x);
const mark = (page, kind) => page.waitForFunction(k => battleScene.heroMark?.kind === k, kind);
const choose = (page, name) => page.evaluate(n => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === n).click(); }, name);
async function enterRoom(page, x = 430) { await goto(page, x); await page.waitForFunction(() => battleScene.nearDoor?.id === 'rest'); await page.keyboard.press('ArrowUp'); await ready(page, () => battleScene?.quest?.id === 'rest'); }
async function guard(page, id) {
  await page.evaluate(id => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ startQuest(id); }, id); await ready(page, () => battleScene?.quest?.phase === 'explore');
  await page.evaluate(() => { battleScene.quest.q.pass = true; battleScene.quest.startFight(); }); await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 20000 });
}

test('歇腳間：兩扇門都到得了；按上補滿血魔、寫入自動存檔、再選存檔或換職業（不用先打贏守衛）', { timeout: 120000 }, async t => {
  const page = await open(t);
  assert.deepEqual(await page.evaluate(() => battleScene.doorSprites.filter(d => d.id === 'rest').map(d => d.label.text)), ['歇腳間', '歇腳間']);
  await goto(page, 430); await mark(page, 'seen');
  await page.evaluate(() => { battleScene.hp = 50; }); await mark(page, 'new'); /* 受傷了才提醒該休息 */
  await page.evaluate(() => { battleScene.hp = 30; battleScene.mana = 5; });
  await enterRoom(page, 2925); assert.equal(await page.evaluate(() => S.posX), 2925);
  assert.equal(await page.evaluate(() => battleScene.hp), 30, '走進來不會自己補滿'); assert.ok(await page.evaluate(() => battleScene.mana) < 40);
  await goto(page, 120); await page.waitForFunction(() => battleScene.nearDoor?.id === 'exit'); await page.keyboard.press('ArrowUp'); await ready(page, () => battleScene?.mode === 'explore');
  assert.equal(await page.evaluate(() => battleScene.hp), 30, '沒喝泉水就離開也不會補'); await enterRoom(page, 2925);
  await page.evaluate(() => { S.moonShards = 2; localStorage.removeItem('wangcheng-auto-v2'); });
  await goto(page, 540); await mark(page, 'new'); await page.keyboard.press('ArrowUp');
  const mid = await page.waitForFunction(() => { const s = battleScene; return s.quest.busy && s.hp > 45 && s.hp < s.maxhp - 20 && [s.hp, s.mana]; }); /* 是慢慢滿，不是一下跳滿 */
  assert.ok((await mid.jsonValue())[0] > 45);
  const x0 = await page.evaluate(() => battleScene.hero.x); await page.keyboard.down('ArrowRight'); await page.keyboard.press('Space'); await page.waitForTimeout(350); await page.keyboard.up('ArrowRight');
  assert.deepEqual(await page.evaluate(x => [Math.abs(battleScene.hero.x - x) < 6, battleScene.hero.body.blocked.down], x0), [true, true], '補血時站定');
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 8000 });
  const r = await page.evaluate(() => ({ hp: battleScene.hp === battleScene.maxhp, mp: battleScene.mana, auto: JSON.parse(localStorage.getItem('wangcheng-auto-v2') || 'null')?.data?.classes?.['112']?.moonShards, btn: [...document.querySelectorAll('#questUi button')].map(b => b.textContent), text: $('questUi').innerText }));
  assert.deepEqual([r.hp, r.mp, r.auto, r.btn], [true, 100, 2, ['存到紀錄格', '換職業', '繼續冒險']]); assert.match(r.text, /自動存好了/); assert.match(r.text, /想換職業隨時可以換/);
  await choose(page, '存到紀錄格'); assert.equal(await page.evaluate(() => slotMode === 'save' && !$('slotPanel').classList.contains('hidden')), true);
  await page.evaluate(() => { saveToSlot(0); closeSlots(); }); assert.equal(await page.evaluate(() => !!readSlots()[0]), true);
  await goto(page, 120); await page.waitForFunction(() => battleScene.nearDoor?.id === 'exit'); await page.keyboard.press('ArrowUp'); await ready(page, () => battleScene?.mode === 'explore');
  assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x) - 2925) < 60, '回到原來那扇門前');
});

test('歇腳間換職業：新遊戲就能換、可以一直換，換完留在泉水旁；離開就不能換；選單不再有換職業，教師版照舊', { timeout: 120000 }, async t => {
  const page = await open(t);
  await goto(page, 430); await mark(page, 'seen');
  assert.deepEqual(await page.evaluate(() => { openMenu(); const a = $('menuJob').hidden; closeMenu(); const is = Teacher.is; Teacher.is = () => true; openMenu(); const b = $('menuJob').hidden; closeMenu(); Teacher.is = is; return [a, b]; }), [true, false]);
  await enterRoom(page); await goto(page, 640); await mark(page, 'seen'); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 8000 }); await choose(page, '換職業');
  assert.equal(await page.evaluate(() => $('jobPanel').classList.contains('hidden')), false);
  await page.evaluate(() => { pickSwap('mechanic'); swapJob(); });
  await ready(page, () => battleScene?.quest?.id === 'rest' && battleScene.cfg.jobKey === 'mechanic');
  assert.deepEqual(await page.evaluate(() => [S.job, S.jobPass, Math.abs(battleScene.hero.x - 640) < 30]), ['mechanic', false, true]);
  await page.evaluate(() => { openJobPanel(); pickSwap('builder'); swapJob(); });
  await ready(page, () => battleScene?.quest?.id === 'rest' && battleScene.cfg.jobKey === 'builder');
  await goto(page, 120); await page.waitForFunction(() => battleScene.nearDoor?.id === 'exit'); await page.keyboard.press('ArrowUp'); await ready(page, () => battleScene?.mode === 'explore' && !battleScene.quest);
  assert.equal(await page.evaluate(() => { openJobPanel(); return $('jobPanel').classList.contains('hidden'); }), true, '離開歇腳間就不能換');
});

for (const reduced of [false, true]) test('守衛倒下：演完、接住光球才出結算；獎勵在倒下那一刻就存好；生命上限增加' + (reduced ? '（減少動態效果）' : ''), { timeout: 120000 }, async t => {
  const page = await open(t); if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await guard(page, 'pro-01');
  const r = await page.evaluate(async () => {
    const s = battleScene, q = s.quest, wait = ms => new Promise(r => setTimeout(r, ms)), out = { hp0: s.maxhp, lv0: heroLv() };
    s.hp = 20; const t0 = performance.now(); q.won(); out.saved = [S.lit.includes('pro-01'), S.jobPass]; out.early = [];
    while (performance.now() - t0 < 3000) { out.early.push(QuestUi.open); await wait(100); }
    while (QuestUi.mode !== 'card' && performance.now() - t0 < 20000) { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } await wait(40); }
    return { ...out, card: performance.now() - t0, hp: s.hp, max: s.maxhp, want: heroMaxHp(s.gear), gone: !s.boss.visible, got: document.querySelector('.q-got').innerText, bonus: roomHpBonus() };
  });
  assert.deepEqual(r.saved, [true, true]); assert.ok(r.early.every(v => !v), '演出時不跳出對話框');
  assert.ok(r.card > 5000 && r.card < 16000, '結算出現時間 ' + r.card);
  assert.deepEqual([r.gone, r.hp, r.max, r.bonus], [true, r.want, r.want, 4]); assert.ok(r.max > r.hp0); assert.match(r.got, /生命上限 \+4/); assert.doesNotMatch(r.got, /轉職/);
});

test('演出途中離開：不報錯、進度不掉；回長廊鏡頭與畫面正常', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const ms of [300, 1500, 3200, 4300]) {
    await guard(page, 'pro-01'); await page.evaluate(() => battleScene.quest.won()); await page.waitForTimeout(ms);
    await page.evaluate(() => leaveQuest()); await ready(page, () => battleScene?.mode === 'explore');
    assert.deepEqual(await page.evaluate(() => [battleScene.cameras.main.zoom, S.lit, battleScene.children.list.filter(o => o.type === 'Rectangle' && o.fillColor === 0xffffff && o.alpha > .1).length]), [1, ['pro-01'], 0]);
  }
});

for (const [w, h] of [[667, 375], [844, 390]]) test(`手機 ${w}×${h}：歇腳間提示一行、選單在畫面內、按鈕夠大`, { timeout: 90000 }, async t => {
  const page = await open(t, { w, h, touch: true }); await page.evaluate(() => enterRest()); await ready(page, () => battleScene?.quest?.id === 'rest');
  await page.evaluate(() => { battleScene.hp = 30; }); /* 受傷了泉水才亮驚嘆號 */
  const tip = await page.evaluate(() => { const e = $('tutorialMsg'), c = getComputedStyle(e); return (e.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / (parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.5); });
  assert.ok(tip < 1.6, '提示折行 ' + tip);
  await goto(page, 585); await mark(page, 'new'); await page.evaluate(() => tryEnterDoor()); await page.waitForFunction(() => QuestUi.open, null, { timeout: 8000 });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#questUi button')].filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map(b => b.textContent)), []);
});

test('反傷剛好打倒守衛：算打贏，主角不會同時倒下；演完照樣結算', { timeout: 120000 }, async t => {
  const page = await open(t); await guard(page, 'pro-01');
  const r = await page.evaluate(async () => {
    const s = battleScene, q = s.quest, b = s.boss, wait = ms => new Promise(r => setTimeout(r, ms));
    q.clearAct?.(); q.hp = 1; s.hp = 3; s.invulnUntil = 0; s.gear = { ...s.gear, thorn: 500, dodge: 0, revive: 0 };
    b.setPosition(700, s.hero.y); b.body.enable = true; b.body.reset(700, s.hero.y); s.hero.body.reset(640, s.hero.y);
    s.hurtHero(50, 700); const out = { phase: q.phase, dead: !!s.dead, hp: s.hp }; q.won(); /* 重複呼叫不會再演一次 */
    for (let i = 0; i < 300 && QuestUi.mode !== 'card'; i++) { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } await wait(50); }
    return { ...out, end: q.phase, title: $('questUi').innerText, hp2: s.hp === s.maxhp };
  });
  assert.deepEqual([r.phase, r.dead, r.hp, r.end, r.hp2], ['won', false, 3, 'won', true]); assert.match(r.title, /生命上限 \+4/);
});

test('月光泉卡片按 Esc 直接關閉，不會疊出選單；補血時先收掉格擋', { timeout: 90000 }, async t => {
  const page = await open(t); await enterRoom(page); await goto(page, 540); await mark(page, 'seen');
  await page.evaluate(() => { battleScene.quest.drink(); }); assert.equal(await page.evaluate(() => !battleScene.dash && !battleScene.cast && battleScene.quest.rooted), true);
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 8000 }); await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => [QuestUi.open, $('pausePanel').classList.contains('hidden')]), [false, true]);
});
