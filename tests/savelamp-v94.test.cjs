/* v94 存檔燈（T-06）：燈位表掃描、點燈存檔、重新整理後倒下回燈、進度保留、守衛戰不必重答、月光泉、舊存檔、跳過演出。
   設 SHOTS=資料夾 會存「燈未亮／已亮／倒下／重新開始」的電腦與手機截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.dead, key, { timeout: 30000 });
const start = async (page, id, key) => { await page.evaluate(i => startQuest(i), id); await inRoom(page, key); };
const go = async (page, key, keep = {}) => { await page.evaluate(([k, keep]) => Zones.enter(k, '', keep), [key, keep]); await inRoom(page, key); };
/* 清掉怪（不讓牠打斷），再按著右鍵或左鍵真的走過去 */
const walkTo = async (page, x) => {
  await page.evaluate(x => { const s = battleScene; for (const m of s.mobs.getChildren()) m.setData('lockUntil', Infinity); s.invulnUntil = s.time.now + 60000; BattleInput.axisX = Math.sign(x - s.hero.x); window.__dir = BattleInput.axisX; }, x);
  await page.waitForFunction(x => (battleScene.hero.x - x) * window.__dir >= 0, x, { timeout: 20000 });
  await page.evaluate(() => { BattleInput.axisX = 0; });
};
const die = page => page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(99999, s.hero.x + 40); if (!s.dead) throw new Error('沒有倒下'); });
const castle = page => page.evaluate(() => { const c = Castle.world(); return { savepoint: c.savepoint || null, lamps: c.lamps || [] }; });
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

test('燈位表：每區 3 盞（城門另加前庭和四間跑圖房、信使大廳與第 1 章三區另加跑圖房、主幹與第 1 章前廳各 1、分揀室、回信室、第 1 章疊石庭探索場地各 1），避開門、缺口、地洞、升降籠、怪的出生點', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const bad = [], count = {};
    for (const [key, x] of Object.entries(SAVE_LAMPS)) {
      const room = ZONES.rooms[key];
      if (!room) { bad.push(key + ' 沒有這個房間'); continue; }
      const zone = Castle.zoneOf(key), width = room.width || 1170, say = m => bad.push(key + ' ' + m);
      count[zone] = (count[zone] || 0) + 1;
      if (room.arena) say('是守衛／Boss 房');
      if (room.ambush || (room.things || []).some(o => /ambush/.test(o.type))) say('是伏擊房');
      if (x < 80 || x > width - 80) say('太靠房間邊緣');
      for (const g of room.gaps || []) if (x > g.from - 40 && x < g.to + 40) say('在缺口上');
      for (const o of Castle.openings(key)) {
        if (!Number.isFinite(o.x)) continue;
        const half = (o.w || 100) / 2;
        if ((o.pass === 'ride' || o.pass === 'boat' || (o.pass === 'hole' && o.dir === 'down' && !o.shaft)) && Math.abs(x - o.x) < half + 20) say('壓到開口 ' + o.id);
      }
      if (!Passage.safeAt(key, x + SAVE_LAMP.stand, saveLampBase(key))) say('倒下後站起來的地方太靠近缺口');
      for (const o of room.things || []) if (o.type === 'door' && Math.abs(x - o.x) < 80) say('壓到門 ' + o.id);
      for (const m of [...(room.mobs || []), ...(room.afterMobs?.mobs || [])]) if (Math.abs(x - m[0]) < 100) say('太靠近怪的出生點 ' + m[0]);
    }
    return { bad, count };
  });
  assert.deepEqual(r.bad, []);
  assert.deepEqual(r.count, { 'pro-01': 9, 'pro-02': 6, 'pro-03': 8, 'pro-04': 8, 'pro-05': 8, trunk: 1, ch1: 2, 'ch1-stack': 6, 'ch1-frames': 5, 'ch1-giant': 5 });
});

test('每一間都進得去、走到燈前會亮；有機關要解的房間地上不放燈，一進門就記住', { timeout: 300000 }, async t => {
  const page = await open(t);
  await trialMode.set(page, true);
  const keys = await page.evaluate(() => Object.keys(SAVE_LAMPS)), quiet = [];
  for (const key of keys) {
    await page.evaluate(k => Zones.enter(k, '', { startX: SAVE_LAMPS[k], startY: saveLampBase(k) }), key);
    await page.waitForFunction(k => battleScene?.quest?.key === k && Castle.world().lamps?.includes(k), key, { timeout: 30000 });
    const r = await page.evaluate(k => ({ x: battleScene.quest.saveLamp.x, lit: battleScene.quest.saveLamp.lit, sp: Castle.world().savepoint.room, drawn: battleScene.children.list.some(o => /^save-lamp/.test(o.texture?.key || '')), reset: battleScene.quest.resettable() }), key);
    assert.deepEqual(r, { x: await page.evaluate(k => SAVE_LAMPS[k], key), lit: true, sp: key, drawn: !r.reset, reset: r.reset }, key);
    if (r.reset) quiet.push(key);
  }
  assert.ok(quiet.length >= 15 && quiet.includes('map-5') && quiet.includes('map-8'), quiet.join());
});

test('走到燈前自動點亮並存檔；重新整理後在別房倒下回到那盞燈，血魔補滿、解開的機關與寶物都在、怪重生', { timeout: 150000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { window.__toast = []; const old = journalSaved; journalSaved = text => { if (text) window.__toast.push(text); old(text); }; });
  await start(page, 'pro-01', 'bridge'); await go(page, 'court');
  assert.deepEqual(await castle(page), { savepoint: { kind: 'lamp', zone: 'pro-01', room: 'bridge' }, lamps: ['bridge'] }, '進過解謎房：門口就記住了；前庭的燈還沒點');
  await page.evaluate(() => { window.__toast.length = 0; });
  await shot(page, 'desktop-1-unlit');
  await walkTo(page, 385);
  await page.waitForFunction(() => Castle.world().lamps?.includes('court'));
  assert.deepEqual(await page.evaluate(() => window.__toast), ['已存檔'], '點亮的當下跳出已存檔');
  await shot(page, 'desktop-2-lit');
  assert.deepEqual(await castle(page), { savepoint: { kind: 'lamp', zone: 'pro-01', room: 'court' }, lamps: ['bridge', 'court'] });
  const stored = () => page.evaluate(() => { const a = readAuto(); return a?.data.classes[a.data.cls].castle; });
  assert.deepEqual((await stored())?.savepoint, { kind: 'lamp', zone: 'pro-01', room: 'court' }, '點燈當下就自動存檔');
  await walkTo(page, 280); await walkTo(page, 550);
  assert.deepEqual(await page.evaluate(() => window.__toast), ['已存檔'], '走過亮著的燈不重複跳訊息');

  /* 存一點進度，走到別房，重新整理 */
  await page.evaluate(() => { const w = zoneWorld('pro-01'); w.solved.push('bridge', 'water1'); w.keys.push(ZONE_KEYS[0][0]); w.chests.push('court-chest'); S.exp.__probe = 7; save(true); });
  await go(page, 'water2');
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { continueGame(); });
  await inRoom(page, 'water2');
  const before = await page.evaluate(() => ({ exp: JSON.stringify(S.exp), own: S.loot.own.length, equip: S.equipment.length }));
  await page.evaluate(() => { CastleRun.mobRespawn.set('court', new Map([[0, 1e15], [1, 1e15]])); battleScene.mana = 3; window.__say = []; const old = setMsg; setMsg = (m, ...a) => { window.__say.push(m); old(m, ...a); }; });
  await die(page);
  await shot(page, 'desktop-3-down');
  await inRoom(page, 'court');
  const after = await page.evaluate(() => {
    const s = battleScene, w = zoneWorld('pro-01');
    return { x: Math.round(s.hero.x), full: s.hp === s.maxhp && s.mana === (s.maxMana || 100), solved: ['bridge', 'water1'].every(f => w.solved.includes(f)), keys: w.keys.includes(ZONE_KEYS[0][0]), chests: w.chests.includes('court-chest'),
      exp: JSON.stringify(S.exp), own: S.loot.own.length, equip: S.equipment.length, mobs: s.mobs.getChildren().length + (s.quest.pendingEntryMobs?.length || 0), msg: window.__say.join('｜') };
  });
  assert.ok(Math.abs(after.x - 430) < 12, '站在燈旁：' + after.x);
  assert.deepEqual([after.full, after.solved, after.keys, after.chests], [true, true, true, true]);
  assert.deepEqual([after.exp, after.own, after.equip], [before.exp, before.own, before.equip]);
  assert.ok(after.mobs >= 2, '怪要重生：' + after.mobs);
  assert.match(after.msg, /存檔點/);
  await shot(page, 'desktop-4-restart');
});

test('高層的燈：站上城牆外壁中層才會亮；倒下回到那一層的燈旁', { timeout: 120000 }, async t => {
  const page = await open(t);
  await start(page, 'pro-01', 'bridge');
  await go(page, 'outerwall', { startX: 2200 }); /* 在燈的正下方、地面上 */
  assert.equal(await page.evaluate(() => Castle.world().lamps.includes('outerwall')), false, '在下面那一層走過不算');
  await go(page, 'outerwall', { startX: 2120, startY: 120 });
  await walkTo(page, 2200);
  await page.waitForFunction(() => Castle.world().lamps.includes('outerwall'));
  await shot(page, 'desktop-outerwall-lamp');
  await go(page, 'court');
  await die(page);
  await inRoom(page, 'outerwall');
  const p = await page.evaluate(() => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
  assert.ok(Math.abs(p[0] - 2240) < 12 && Math.abs(p[1] - 120) < 6, '站回中層的燈旁：' + p);
});

test('守衛戰倒下回守衛房前的燈，不跳選單；再走進去直接開打不必重答', { timeout: 120000 }, async t => {
  const page = await open(t);
  await start(page, 'pro-02', 'hall-1');
  await page.evaluate(() => { zoneWorld('pro-02').solved.push('hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8'); questState('pro-02').pass = true; save(true); });
  await go(page, 'hall-8', { startX: await page.evaluate(() => SAVE_LAMPS['hall-8']) }); /* v95 燈讓開新缺口 */
  await page.waitForFunction(() => Castle.world().savepoint?.room === 'hall-8');
  await page.evaluate(() => Zones.enter('hall-9', 'back'));
  await inRoom(page, 'hall-9');
  const fight = () => page.evaluate(() => { const q = battleScene.quest; q.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode || ''; });
  assert.equal(await fight(), '', '通過考驗的直接開戰');
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 20000 });
  const lose0 = await page.evaluate(() => battleScene.quest.q.lose);
  await die(page);
  await inRoom(page, 'hall-8');
  const r = await page.evaluate(() => ({ card: QuestUi.open, pass: questState('pro-02').pass, lose: questState('pro-02').lose, hp: battleScene.hp === battleScene.maxhp, fightClass: $('scr-game').classList.contains('quest-fight') }));
  assert.deepEqual(r, { card: false, pass: true, lose: lose0 + 1, hp: true, fightClass: false });
  await page.evaluate(() => Zones.enter('hall-9', 'back'));
  await inRoom(page, 'hall-9');
  assert.equal(await fight(), '');
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 20000 });
});

test('月光泉喝過就是存檔點；舊存檔沒有存檔點照舊規則；任意鍵可跳過、兩秒內能動', { timeout: 150000 }, async t => {
  const page = await open(t);
  await start(page, 'pro-02', 'hall-1');
  /* 舊存檔：欄位整個不存在，讀進來也不會長出來 */
  const old = await page.evaluate(() => Castle.validCastleWorld({ v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: null, echoes: [], rewards: [], zones: {} }));
  assert.deepEqual(['savepoint' in old, 'lamps' in old, 'fallen' in old], [false, false, false]);
  await go(page, 'hall-3', { startX: 140 });
  assert.equal((await castle(page)).savepoint, null);
  await die(page);
  await inRoom(page, 'hall-3');
  await page.waitForFunction(() => battleScene.hp === Math.ceil(battleScene.maxhp / 2), null, { timeout: 10000 });

  /* 月光泉 */
  await page.evaluate(() => Zones.enter('rest'));
  await page.waitForFunction(() => atSpring() && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { battleScene.hp = 10; battleScene.quest.thing('spring').use(); });
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 20000 });
  assert.deepEqual((await castle(page)).savepoint, { kind: 'spring', zone: 'trunk', room: 'rest' });
  await page.evaluate(() => QuestUi.close());
  await go(page, 'hall-3', { startX: 140 });
  await die(page);
  await page.waitForFunction(() => atSpring() && !battleScene.dead && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => [battleScene.hp === battleScene.maxhp, Math.abs(battleScene.hero.x - REST_ROOM.font) < 130]), [true, true]);

  /* 之後點了燈，燈就是最近的存檔點 */
  await go(page, 'hall-5', { startX: 150 });
  await page.waitForFunction(() => Castle.world().savepoint?.room === 'hall-5');
  const timed = async press => {
    await go(page, 'hall-3', { startX: 140 });
    const t0 = Date.now();
    await die(page);
    if (press) { await page.waitForTimeout(350); assert.equal(await page.evaluate(() => battleScene.dead), true); await page.keyboard.press('k'); }
    await inRoom(page, 'hall-5');
    return Date.now() - t0;
  };
  const plain = await timed(false), skipped = await timed(true);
  t.diagnostic(`倒下到能操作：等 ${plain} ms、按鍵跳過 ${skipped} ms`);
  const delays = await page.evaluate(() => {
    const s = battleScene, seen = [], call = s.time.delayedCall;
    s.time.delayedCall = ms => (seen.push(ms), { remove() {} });
    for (const calm of [false, true]) { s.fxReduced = calm; SaveLamp.fall(s, true, () => {}); }
    s.time.delayedCall = call; s.events.emit('shutdown-probe');
    return seen;
  });
  assert.deepEqual(delays, [1100, 500], '回存檔點的演出時間，減少動態時更短');
});

test('第 1 章 Boss 倒下回前廳的燈，打到第幾段記著，回來不必重答', { timeout: 120000 }, async t => {
  const page = await open(t);
  await trialMode.set(page, true);
  await go(page, 'ch1-ante', { startX: 1075 });
  await page.waitForFunction(() => Castle.world().savepoint?.room === 'ch1-ante');
  const boss = async () => { await page.evaluate(() => Zones.enter('ch1-boss', 'from-ante')); await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-boss' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 }); };
  await boss();
  await page.evaluate(() => { const q = battleScene.quest; q.stage = 2; q.phase = 'fight'; q.startStage(); });
  await die(page);
  await inRoom(page, 'ch1-ante');
  assert.equal(await page.evaluate(() => QuestUi.open), false);
  assert.deepEqual(await page.evaluate(() => Castle.world().fallen), { room: 'ch1-boss', stage: 2 });
  await boss();
  await page.evaluate(() => battleScene.quest.use({ id: 'challenge' }));
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.stage, battleScene.quest.phase, QuestUi.open]), [2, 'fight', false]);
});

test('迷途信使戰倒下也回存檔燈，戰場畫面收乾淨', { timeout: 120000 }, async t => {
  const page = await open(t);
  await start(page, 'pro-01', 'bridge');
  await walkTo(page, 400);
  await page.waitForFunction(() => Castle.world().savepoint?.room === 'bridge');
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.told = [...(S.told || []), 'boss:intro']; startBossBattle(); });
  await page.waitForFunction(() => battleScene?.bossFight && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await die(page);
  await inRoom(page, 'bridge');
  assert.deepEqual(await page.evaluate(() => [!!battleScene.bossFight, bossArenaOn, $('scr-game').classList.contains('boss-mode'), battleScene.hp === battleScene.maxhp]), [false, false, false, true]);
});

test('手機：燈未亮、已亮、倒下、重新開始', { timeout: 120000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true });
  await start(page, 'pro-01', 'bridge'); await go(page, 'court');
  await shot(page, 'mobile-1-unlit');
  await walkTo(page, 385);
  await page.waitForFunction(() => Castle.world().lamps?.includes('court'));
  await shot(page, 'mobile-2-lit');
  await die(page);
  if (SHOTS) await page.waitForTimeout(700);
  await shot(page, 'mobile-3-down');
  await inRoom(page, 'court');
  await page.waitForFunction(() => battleScene.cameras.main.fadeEffect.isRunning === false);
  await shot(page, 'mobile-4-restart');
});
