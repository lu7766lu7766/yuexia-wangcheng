/* v92 城門的狼石座與矮拱、主幹壁龕、換房收尾：桌機真按鍵與手機 844×390 觸控從入口實走。
   能力的發放用遊戲自己的那一套（石座拿取）；要直接先給的地方才叫 grantAbility（沒有時退回舊遺物）。
   設定 SHOTS 目錄就存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;

async function open(t, { job = 'builder', phone = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => startQuest('pro-01')); await inRoom(page, 'bridge');
  page.cdp = phone ? await ctx.newCDPSession(page) : null;
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && ['explore', 'puzzle'].includes(battleScene.quest.phase), key, { timeout: 30000 });
const run = (page, fn, arg) => page.evaluate(fn, arg);
const at = page => run(page, () => { const s = battleScene, q = s.quest; return { room: q.key, x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), form: s.form, done: !!q.route?.done, goal: q.goal(), say: $('tutorialMsg').textContent }; });
const has = (page, key) => run(page, key => typeof abilityOwned === 'function' ? !!abilityOwned(key) : !!S.relics?.[key], key);
const give = (page, key) => run(page, key => { if (typeof grantAbility === 'function') grantAbility(key, 'test'); else S.relics = { ...S.relics, [key]: true }; }, key);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const press = async (page, key, ms = 90) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
async function jumpTo(page, key, entry = 'back') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, entry]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await inRoom(page, key);
}
/* 按著走到指定的 x 才放開 */
async function walk(page, x) {
  const key = (await at(page)).x < x ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(([x, right]) => right ? battleScene.hero.x >= x : battleScene.hero.x <= x, [x, key === 'ArrowRight'], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key); await page.waitForTimeout(150);
}
/* 手機：在搖桿區按住、往指定方向推，條件成立才放開 */
async function stick(page, dx, dy, fn, arg) {
  const box = await page.locator('#joyZone').boundingBox(), x = box.x + box.width * .4, y = box.y + box.height * .6;
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx / 2, y: y + dy / 2, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
  await page.waitForFunction(fn, arg, { polling: 'raf', timeout: 20000 });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
}
/* 放手後還會滑一小段，電腦忙的時候滑更遠：提早放手、依上一次滑多遠修正。faceRight＝要從左邊走過來、停下時面向右 */
const walkTouch = async (page, x, faceRight = false) => {
  let lead = 36;
  for (let i = 0; i < 20; i++) {
    const [from, face] = await run(page, () => [battleScene.hero.x, battleScene.face]), dist = Math.abs(from - x);
    if (dist < 24 && (!faceRight || face > 0)) return;
    const to = faceRight && (from > x || dist < 24) ? x - 90 : x, right = from < to, far = Math.abs(from - to), near = far < 90;
    const stop = right ? to - Math.min(lead, far - 4) : to + Math.min(lead, far - 4);
    await stick(page, (right ? 1 : -1) * (near ? 40 : 70), 0, ([x, right]) => right ? battleScene.hero.x >= x : battleScene.hero.x <= x, [stop, right]);
    lead = Math.max(12, Math.min(90, Math.abs((await run(page, () => battleScene.hero.x)) - stop)));
  }
  assert.fail('觸控走不到 ' + x + ' ' + JSON.stringify(await at(page)));
};
/* 從吊橋走右邊緣進前庭 */
async function intoCourt(page, phone) {
  await run(page, () => { zoneWorld('pro-01').solved.push('bridge'); });
  await jumpTo(page, 'bridge', 'toCourt');
  if (phone) await stick(page, 70, 0, () => battleScene.quest.key === 'rampart'); else { await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene?.quest?.key === 'rampart', null, { polling: 'raf' }); await page.keyboard.up('ArrowRight'); }
  await inRoom(page, 'rampart');
  await jumpTo(page, 'court', 'toBridge'); /* v94 吊橋和前庭之間是城外棧道，走法在 run-city-v94 */
}
const pedestal = page => run(page, () => { const t = battleScene.quest.thing('ability-wolf'); return { usable: !!t.use, mark: t.mark() }; });
const raised = page => page.waitForFunction(() => !!battleScene.quest.thing('ability-wolf').use, null, { timeout: 15000 });
const takenDone = page => page.waitForFunction(() => battleScene.quest.phase === 'explore' && !battleScene.quest.thing('ability-wolf').use, null, { timeout: 15000 });
const arched = page => page.waitForFunction(() => battleScene.quest.routeDone('court-arch') && battleScene.form === '人', null, { timeout: 15000 });

for (const job of ['builder', 'mechanic', 'appraiser']) test('桌機真按鍵：' + job + '（Lv1、沒裝備）從入口走：沒鑰匙不出石座 → 拿獸印 → 鑽過矮拱 → 進內門機房', { timeout: 240000 }, async t => {
  const page = await open(t, { job }), manual = job === 'appraiser';
  if (manual) await run(page, () => { S.transformMode = 'manual'; });
  assert.deepEqual(await run(page, () => [TRIAL.on, AIR_JUMP.trial, S.hero.lv, S.equipment.length]), [false, false, 1, 0]);
  await intoCourt(page);
  assert.equal(await has(page, 'wolf'), false, '新學生沒有能力');
  assert.deepEqual(await pedestal(page), { usable: false, mark: 'seen' });
  /* 平日左右橫越不受矮拱影響 */
  await walk(page, 1250); await walk(page, 620);
  assert.equal((await at(page)).done, false);
  if (job === 'builder') await shot(page, 'desktop-1-before');
  /* 第一把鑰匙：石座升起 */
  await run(page, () => battleScene.quest.giveKey('moon'));
  if (job === 'builder') { await page.waitForTimeout(260); await shot(page, 'desktop-2-rising'); }
  await raised(page); await walk(page, 790);
  await press(page, 'ArrowUp');
  if (job === 'builder') { await page.waitForTimeout(420); await shot(page, 'desktop-3-take'); }
  await takenDone(page);
  assert.equal(await has(page, 'wolf'), true);
  assert.match((await at(page)).say, /按 1 化成狼/);
  /* 化狼鑽過去 */
  await page.evaluate(() => battleScene.loadFormArt('wolf'));
  if ((await at(page)).x > 850) await walk(page, 800);
  await walk(page, 830);
  await press(page, 'Digit1');
  if (manual) {
    await page.waitForFunction(() => battleScene.form === '狼');
    await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1060, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(500); await press(page, 'Digit1');
  }
  await arched(page);
  if (job === 'builder') { await page.waitForTimeout(350); await shot(page, 'desktop-4-after'); }
  /* 三把鑰匙到齊、重新進房：矮拱要再鑽一次，沒鑽按大門進不去 */
  await run(page, () => { for (const k of ['drop', 'bell']) battleScene.quest.giveKey(k); });
  await jumpTo(page, 'court', 'toBridge');
  await page.waitForFunction(() => battleScene.quest.done('gate') && battleScene.quest.phase === 'explore', null, { timeout: 20000 });
  assert.equal((await at(page)).goal, '目標：化狼鑽過矮拱，點亮獸印');
  await walk(page, 965); await press(page, 'ArrowUp'); await page.waitForTimeout(600);
  let now = await at(page); assert.equal(now.room, 'court'); assert.match(now.say, /門上的獸印還暗著/);
  await press(page, 'KeyZ'); await page.waitForTimeout(700); assert.equal((await at(page)).room, 'court');
  assert.equal(await run(page, () => battleScene.quest.go('engine1', 'back')), false, '直接叫換房也過不去');
  assert.match(await run(page, () => battleScene.quest.blockReason(Castle.openings('court').find(o => o.id === 'gate'))), /獸印/);
  await walk(page, 820); await press(page, 'ArrowRight'); await run(page, () => { battleScene.face = 1; battleScene.transformCdUntilByForm = {}; });
  await press(page, 'Digit1');
  if (manual) {
    await page.waitForFunction(() => battleScene.form === '狼');
    await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1060, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(500); await press(page, 'Digit1');
  }
  await arched(page);
  assert.equal((await at(page)).goal, '目標：走進內門機房');
  await walk(page, 965); await press(page, 'ArrowUp');
  await inRoom(page, 'engine1');
});

test('手機 844×390 觸控：從入口走，搖桿上推拿獸印、按「狼」鈕鑽過矮拱、進內門機房', { timeout: 240000 }, async t => {
  const page = await open(t, { job: 'mechanic', phone: true });
  await intoCourt(page, true);
  assert.deepEqual(await pedestal(page), { usable: false, mark: 'seen' });
  await walkTouch(page, 620);
  await shot(page, 'mobile-1-before');
  /* 真的玩時鑰匙在別房拿到，回前庭門前的骷髏已經不在；這裡直接給鑰匙，所以把牠收掉 */
  assert.equal(await run(page, () => battleScene.mobs.getChildren().some(m => m.active && m.x < 1100)), true, '還沒拿鑰匙：門前有骷髏');
  await run(page, () => { for (const m of battleScene.mobs.getChildren()) if (m.x < 1100) m.disableBody(true, true); battleScene.quest.giveKey('drop'); });
  await page.waitForTimeout(260); await shot(page, 'mobile-2-rising');
  await raised(page); await walkTouch(page, 795);
  await stick(page, 0, -75, () => battleScene.quest.phase === 'scene' || !battleScene.quest.thing('ability-wolf').use);
  await page.waitForTimeout(350); await shot(page, 'mobile-3-take');
  await takenDone(page);
  assert.equal(await has(page, 'wolf'), true);
  assert.match((await at(page)).say, /按「狼」鈕化成狼/);
  await page.evaluate(() => battleScene.loadFormArt('wolf'));
  await walkTouch(page, 800, true); /* 從左邊走過來，面向右 */
  await page.locator('.t-wolf').tap();
  await arched(page);
  await page.waitForTimeout(350); await shot(page, 'mobile-4-after');
  await run(page, () => { for (const k of ['moon', 'bell']) battleScene.quest.giveKey(k); });
  await jumpTo(page, 'court', 'toBridge');
  await page.waitForFunction(() => battleScene.quest.done('gate') && battleScene.quest.phase === 'explore', null, { timeout: 20000 });
  const right = await run(page, () => battleScene.mobs.getChildren().filter(m => m.active).map(m => m.x > 1200));
  assert.ok(right.length && right.every(Boolean), '拿到鑰匙回來：門前沒有怪打斷狼衝，怪都在右邊 ' + JSON.stringify(right));
  await walkTouch(page, 800, true);
  await run(page, () => { battleScene.transformCdUntilByForm = {}; });
  await page.locator('.t-wolf').tap(); await arched(page);
  await walkTouch(page, 965);
  await stick(page, 0, -75, () => battleScene.quest.key === 'engine1' || battleScene.quest.busy);
  await inRoom(page, 'engine1');
});

test('三種第一把鑰匙都升起石座；機房解完、待戰、通關後進機房就有往上到守衛廳的門；三條支路照走', { timeout: 200000 }, async t => {
  const page = await open(t);
  await run(page, () => { zoneWorld('pro-01').solved.push('bridge'); });
  for (const key of ['drop', 'moon', 'bell']) {
    await run(page, key => { zoneWorld('pro-01').keys = [key]; }, key);
    await jumpTo(page, 'court', 'toBridge'); await raised(page);
    assert.equal((await pedestal(page)).mark, 'new', key);
  }
  await run(page, () => { zoneWorld('pro-01').keys = []; });
  await jumpTo(page, 'court', 'toBridge'); await page.waitForTimeout(800);
  assert.equal((await pedestal(page)).usable, false);
  /* 三條支路不受獸印影響（v93 水道要先掀開井蓋） */
  await run(page, () => { zoneWorld('pro-01').solved.push('well-open'); });
  for (const [id, to] of [['water', 'water1'], ['tower', 'tower1'], ['belfry', 'belfry1']]) {
    await jumpTo(page, 'court', 'toBridge');
    assert.equal(await run(page, ([id, to]) => { const q = battleScene.quest; return q.routeBlock(q.thing(id).def) === '' && q.go(to, 'back'); }, [id, to]), true, id);
    await inRoom(page, to);
  }
  /* 機房解完（engine3）、守衛待戰（pass）、已點亮：不需要獸印 */
  for (const how of ['engine3', 'pass', 'lit']) {
    await run(page, how => {
      const w = zoneWorld('pro-01'); w.keys = ['drop', 'moon', 'bell']; w.solved = ['bridge', 'gate']; S.lit = [];
      S.quest['pro-01'].pass = false;
      if (how === 'engine3') w.solved.push('engine3'); else if (how === 'pass') S.quest['pro-01'].pass = true; else S.lit = ['pro-01'];
    }, how);
    await jumpTo(page, 'court', 'toBridge');
    assert.equal(await run(page, () => battleScene.quest.routeBlock(battleScene.quest.thing('gate').def)), '', how);
    await run(page, () => { const q = battleScene.quest; q.use(q.thing('gate')); });
    /* v95 門後是機房，守衛廳在機房樓上：機關解完，機房裡就有往上的門，不必再走完三間 */
    await inRoom(page, 'engine1');
    await run(page, () => { const q = battleScene.quest; q.use(q.thing('to-square')); });
    await inRoom(page, 'square');
  }
});

test('已經有能力的人：不出石座與教學，只有一句場景提示，矮拱照樣要鑽；拿到後重新整理還在', { timeout: 200000 }, async t => {
  const page = await open(t);
  await give(page, 'wolf');
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved.push('bridge'); w.keys = ['drop']; });
  await jumpTo(page, 'court', 'toBridge'); await page.waitForTimeout(800);
  assert.equal((await pedestal(page)).usable, false);
  await walk(page, 815); await page.waitForTimeout(300);
  assert.match((await at(page)).say, /化成狼/);
  assert.equal((await at(page)).done, false);
  await run(page, () => { save(true); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await run(page, () => { TRIAL.on = false; AIR_JUMP.trial = false; });
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await inRoom(page, 'court');
  assert.equal(await has(page, 'wolf'), true);
  assert.deepEqual([(await pedestal(page)).usable, (await at(page)).done], [false, false]);
});

test('主幹壁龕：高處要化蝠飛到、矮牆要化狼鑽過才打得開；必經路不受影響', { timeout: 200000 }, async t => {
  const page = await open(t);
  const chests = () => run(page, () => [...zoneWorld('trunk').chests].sort());
  const open_ = id => run(page, id => { const q = battleScene.quest, t = q.thing(id); t.use(); return $('tutorialMsg').textContent; }, id);
  await jumpTo(page, 'trunk-east', '');
  await run(page, () => { battleScene.hero.setPosition(600, 235); battleScene.syncHeroBody(); }); await page.waitForTimeout(300);
  assert.match(await open_('trunk-bat'), /高處的箱子扣著/);
  assert.deepEqual(await chests(), []);
  await give(page, 'bat'); await run(page, () => battleScene.loadFormArt('bat'));
  await run(page, () => { const s = battleScene; s.hero.setPosition(480, 470); s.syncHeroBody(); s.quest.routeForget(); s.mana = 100; s.transform('蝙蝠'); });
  await page.keyboard.down('Space'); await page.waitForTimeout(900); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.quest.routeDone('niche-bat'), null, { polling: 'raf' }); await page.keyboard.up('ArrowRight');
  await run(page, () => { const s = battleScene; s.revertForm('toggle'); s.hero.setPosition(600, 235); s.hero.setVelocity(0, 0); s.syncHeroBody(); });
  await page.waitForTimeout(300); await shot(page, 'desktop-niche-bat');
  await open_('trunk-bat');
  assert.deepEqual(await chests(), ['trunk-bat']);
  await jumpTo(page, 'trunk-west', '');
  await run(page, () => { battleScene.hero.setPosition(770, 470); battleScene.syncHeroBody(); battleScene.quest.routeForget(); });
  await walk(page, 1040); /* 人走得過去 */
  assert.equal((await at(page)).done, false);
  await walk(page, 890);
  assert.match(await open_('trunk-wolf'), /矮牆後的箱子/);
  await shot(page, 'desktop-niche-wolf');
  await give(page, 'wolf'); await run(page, () => battleScene.loadFormArt('wolf'));
  await walk(page, 790); await walk(page, 800);
  await run(page, () => { battleScene.face = 1; battleScene.mana = 100; }); await press(page, 'Digit1');
  await page.waitForFunction(() => battleScene.quest.routeDone('niche-wolf') && battleScene.form === '人');
  assert.equal((await at(page)).room, 'trunk-west', '一衝不會衝出房間');
  await walk(page, 890); await open_('trunk-wolf');
  assert.deepEqual(await chests(), ['trunk-bat', 'trunk-wolf']);
});

test('試煉場：過得去之後風停、鐵柵升起，用人形就走得回入口；沒過去以前照擋', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jumpTo(page, 'trial-field', 'fromHall');
  const walls = () => run(page, () => battleScene.quest.walls.filter(w => w.x === 520 || w.x === 960).map(w => w.on()));
  assert.deepEqual(await walls(), [true, true]);
  /* 過了斷橋、還沒過鐵柵 */
  await run(page, () => { battleScene.hero.setPosition(830, 470); battleScene.syncHeroBody(); battleScene.quest.lastX = 830; });
  await page.waitForFunction(() => !battleScene.quest.walls.find(w => w.x === 520).on());
  assert.deepEqual(await walls(), [false, true]);
  await page.waitForTimeout(800); assert.deepEqual(await walls(), [false, true]);
  /* 從最裡面走回來：穿過鐵柵、跳過斷橋 */
  await run(page, () => { battleScene.hero.setPosition(1110, 470); battleScene.syncHeroBody(); battleScene.quest.lastX = 1110; });
  await page.waitForFunction(() => !battleScene.quest.walls.find(w => w.x === 960).on());
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.x < 632, null, { polling: 'raf', timeout: 10000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.hero.x < 400 && battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 10000 });
  await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft');
  assert.deepEqual(await run(page, () => [battleScene.quest.key, battleScene.form]), ['trial-field', '人']);
});

test('換房收尾：飛行狀態走進剛用能力穿過的出口或禁變身房，落地是人形、沒有殘留速度', { timeout: 120000 }, async t => {
  const page = await open(t); await give(page, 'bat'); await run(page, () => battleScene.loadFormArt('bat'));
  const enter = opening => run(page, opening => {
    const pro = Castle.zone('pro-01');
    if (!pro.rooms.lab) Castle.registerRoom('pro-01', 'lab', { name: '測試房', grid: { x: -8, y: 4, w: 1, h: 1 } });
    ZONES.rooms.lab = { name: '測試房', width: 1170, bg: 'z-bg-court', gaps: [], platforms: [], intro: '測試房', goal: '目標：測試', hints: [], noForm: !opening, noAirJump: true, solve: 'lab-x', things: [] };
    if (battleScene.quest) battleScene.quest.old = true;
    Zones.enter('lab', '', { carry: { dir: 'right', face: 1, vx: 420, vy: -300, form: '蝙蝠', hp: battleScene.hp, mana: 80, wasAirborne: true, fromY: 250, cdLeft: {} }, opening: opening || {} });
  }, opening);
  for (const opening of [null, { needRoute: 'x' }]) {
    await enter(opening);
    /* 進房第一刻就要是人形：等落地才看的話，蝙蝠飛到魔力用完也會變回人，查不出來 */
    const r = await (await page.waitForFunction(() => { const s = battleScene; return s?.quest?.key === 'lab' && !s.quest.old && s.hero?.body && [s.form, !!s.autoForm, s.hero.body.allowGravity, Math.abs(s.hero.body.velocity.x) < 1, s.mana >= 80]; }, null, { polling: 'raf' })).jsonValue();
    assert.deepEqual(r, ['人', false, true, true, true], JSON.stringify(opening));
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 3000 });
  }
});

test('鐘樓：直接踩到升到頂的台子不算解開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jumpTo(page, 'belfry1', 'back');
  await run(page, () => {
    const q = battleScene.quest, L = q.thing('lift'); L.lock(L.high);
  });
  await page.waitForFunction(() => { const L = battleScene.quest.thing('lift'); return L.ledge.top <= L.high + .5; }, null, { timeout: 20000 });
  await run(page, () => { const s = battleScene, L = s.quest.thing('lift'); s.hero.setPosition((L.ledge.x1 + L.ledge.x2) / 2, L.ledge.top - 6); s.hero.setVelocity(0, 0); s.syncHeroBody(); });
  await page.waitForTimeout(800);
  assert.equal(await run(page, () => battleScene.quest.done('belfry1')), false);
  assert.match(await run(page, () => $('tutorialMsg').textContent), /要從下面搭/);
});
