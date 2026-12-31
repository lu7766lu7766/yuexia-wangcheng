/* v90 第 1 章關 2 懸門畫廊：十房實機用按鍵走完（三職、不變身、不二段跳），含重置、離房再進、讀檔、守衛房與手機。
   盤面本身的步數與卡死在 tests/puzzle-frames.test.cjs；這裡只確認畫面上真的按得到、走得到。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const PHONE = { viewport: { width: 844, height: 390 }, touch: true };

async function open(t, { job = 'builder', viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => {
    if (/Service worker is disabled because the context is sandboxed/i.test(e.message || '')) return;
    errors.push(e.message);
  });
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  page.tag = touch ? 'm' : 'pc';
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await boot(page, job);
  return page;
}
/* 上課的狀態：測試開關全關，老師只開了這一關與城門 */
async function boot(page, job) {
  await page.evaluate(async j => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    S.cls = '112'; Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1-frames'] }, columns: ['班級', '城門', '懸門畫廊'] }; Gates.partial = null; Gates.last = Date.now();
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
}
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, `${name}-${page.tag}.png`) }); } };
const hero = page => page.evaluate(() => ({ x: battleScene.hero.x, bottom: battleScene.hero.body.bottom }));
const ground = page => page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.x) < 5, null, { timeout: 8000 });
const idle = page => page.waitForFunction(() => { const q = battleScene.quest, b = q.thing('next')?.board;
  return q.phase !== 'scene' && !q.locked && !q.busy && (typeof Ch1BoardView === 'undefined' || !Ch1BoardView.isOpen())
    && !(b && Object.values(b.items).some(o => o.landing || o.flying)); }, null, { timeout: 20000 });
/* 用方向鍵走到 x（跟玩家一樣） */
async function walk(page, x, near = 20) {
  for (let i = 0; i < 8; i++) {
    const at = (await hero(page)).x;
    if (Math.abs(at - x) <= near) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft', far = Math.abs(at - x) > 60;
    await page.keyboard.down(key);
    try {
      if (far) await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 30 : battleScene.hero.x <= to + 30, [key, x], { polling: 'raf', timeout: 15000 });
      else await page.waitForTimeout(Math.max(16, Math.abs(at - x) * 2));
    } catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.hero.body.bottom, battleScene.quest?.key, battleScene.quest?.phase]))); }
    finally { await page.keyboard.up(key); }
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail(`走不到 x=${x}（停在 ${(await hero(page)).x}）`);
}
const platforms = page => page.evaluate(() => battleScene.ledges.filter(l => l.top < 900).map(l => ({ x1: l.x1, x2: l.x2, top: l.top })));
/* 走到某個位置（x、腳底高度）：往上一層一層跳，往下走出台子邊緣 */
async function moveTo(page, x, base) {
  for (let i = 0; i < 8; i++) {
    await ground(page);
    const at = await hero(page);
    if (Math.abs(at.bottom - base) <= 14) { await walk(page, x); const now = await hero(page); if (Math.abs(now.bottom - base) <= 14) return; continue; }
    const list = await platforms(page);
    if (at.bottom > base) {
      const up = list.filter(p => p.top < at.bottom - 14 && p.top >= at.bottom - 140 && p.top >= base - 14)
        .sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - x) - Math.abs((b.x1 + b.x2) / 2 - x) || a.top - b.top)[0];
      assert.ok(up, `沒有跳得上去的台子：${JSON.stringify({ at, x, base, list })}`);
      const under = list.find(p => Math.abs(p.top - at.bottom) <= 8 && at.x >= p.x1 - 20 && at.x <= p.x2 + 20);
      const lo = Math.max(up.x1, under?.x1 ?? up.x1), hi = Math.min(up.x2, under?.x2 ?? up.x2);
      let lean = null;
      if (hi - lo >= 40) await walk(page, Math.max(lo + 16, Math.min(hi - 16, x)), 12);
      else { /* 兩座台子只接著一點點：站在腳下台子的邊上，邊跳邊往那邊靠（跟玩家一樣） */
        const right = (up.x1 + up.x2) > (under.x1 + under.x2);
        await walk(page, right ? under.x2 - 16 : under.x1 + 16, 8);
        lean = right ? 'ArrowRight' : 'ArrowLeft';
      }
      await page.keyboard.down('Space');
      if (lean) await page.keyboard.down(lean);
      await page.waitForTimeout(420);
      if (lean) await page.keyboard.up(lean);
      await page.keyboard.up('Space');
      await page.waitForTimeout(250);
    } else {
      const on = list.filter(p => Math.abs(p.top - at.bottom) <= 8 && at.x >= p.x1 - 20 && at.x <= p.x2 + 20)[0];
      const edge = !on ? x : x > (on.x1 + on.x2) / 2 ? on.x2 + 50 : on.x1 - 50;
      const key = edge > at.x ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(key);
      await page.waitForFunction(b => battleScene.hero.body.bottom > b + 20, at.bottom, { timeout: 10000 }).finally(() => page.keyboard.up(key));
    }
  }
  assert.fail(`走不到 (${x}, ${base})`);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const nearId = page => page.evaluate(() => battleScene.quest.near()?.id);
/* 走到一個東西前按上 */
async function press(page, id) {
  await idle(page);
  const t = await page.evaluate(i => { const t = battleScene.quest.thing(i); return t && { x: t.x, base: t.base }; }, id);
  assert.ok(t, '房裡要有 ' + id);
  await moveTo(page, t.x, t.base);
  for (let i = 0; i < 3 && await nearId(page) !== id; i++) await walk(page, t.x, 8);
  assert.equal(await nearId(page), id, '站在 ' + id + ' 前要選到它');
  await page.waitForTimeout(60);
  await pressUp(page);
}
/* 盤面下一步 → 畫面上要按的那一樣東西 */
const nextTarget = page => page.evaluate(() => {
  const b = battleScene.quest.thing('next').board, a = b.next(); if (!a) return null;
  const def = PuzzleFrames.rooms[b.room], slot = id => def.slotById[id];
  if (a.type === 'pick') { const h = slot(b.state.at[a.id]); return { a, id: !h ? 'item-' + a.id : h.kind === 'door' || h.doorTo ? 'cord-' + h.id : 'slot-' + h.id }; }
  if (a.type === 'drop') return { a, id: 'drop-' + a.id };
  if (a.type === 'use') return { a, id: 'bell-' + a.id };
  if (a.type === 'put') { const h = slot(a.id); return { a, id: 'slot-' + (h.opens || h.id) }; }
  const door = PuzzleFrames.doorTarget(def, b.state, a.id), to = def.islands[door.to];
  return { a, go: { from: door.island, to: door.to, x: (door.to === 'X' && b.room === '8' ? 125 : def.islands[door.island].x0 < to.x0 ? to.x0 + 45 : to.x1 - 45) + b.ox } };
});
/* T-46：島與島之間用走的。畫中門往高處的廊橋、迴廊總圖往出口台要先站上去再走 */
async function cross(page, go) {
  const room = await page.evaluate(() => battleScene.quest.key);
  if (room === 'frames-7' && go.to === 'C') { await moveTo(page, 1060, 300); return walk(page, go.x, 30); }
  if (room === 'frames-7' && go.from === 'C') { await moveTo(page, 1800, 355); await jumpTo(page, 'ArrowLeft', 1740, 300); return walk(page, 1000, 30); }
  if (go.to === 'X') { if (room === 'frames-8') { await moveTo(page, 770, 355); await jumpTo(page, 'ArrowLeft', 650, 268); await jumpTo(page, 'ArrowLeft', 520, 230); return; } }
  await moveTo(page, (await hero(page)).x, 470).catch(() => {});
  const right = go.x > (await hero(page)).x, key = right ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(([to, x, d]) => { const b = battleScene.quest.thing('next').board; return b.state.island === to && ((battleScene.hero.x - x) * d >= 0 || PuzzleFrames.solved(b.state)); },
    [go.to, go.x, right ? 1 : -1], { polling: 'raf', timeout: 15000 })
    .catch(async () => assert.fail(`過不了橋 ${JSON.stringify(go)}：` + JSON.stringify(await hero(page)))).finally(() => page.keyboard.up(key));
}
/* 助跑跳：往左或往右跳上指定高度的台子 */
async function jumpTo(page, key, x, top) {
  const dir = key === 'ArrowLeft' ? -1 : 1;
  await page.keyboard.down(key); await page.keyboard.down('Space');
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, dir], { polling: 'raf', timeout: 8000 }).finally(async () => { await page.keyboard.up(key); await page.keyboard.up('Space'); });
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 4000 })
    .catch(async () => assert.fail(`跳不上 ${top}：` + JSON.stringify(await hero(page))));
}
async function step(page) {
  await idle(page);
  const next = await nextTarget(page);
  assert.ok(next, '盤面還有下一步');
  await page.evaluate(() => { window.before = battleScene.quest.thing('next').board.state; });
  if (process.env.TRACE) console.log(JSON.stringify(next), JSON.stringify(await page.evaluate(() => { const b = battleScene.quest.thing('next').board; return [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), b.state.island, b.state.hold]; })));
  if (next.go) await cross(page, next.go); else await press(page, next.id);
  await page.waitForFunction(() => battleScene.quest.thing('next').board.state !== before, null, { timeout: 8000 })
    .catch(() => assert.fail('按了沒反應：' + JSON.stringify(next)));
  await idle(page);
  return next;
}
const done = (page, flag) => page.evaluate(f => battleScene.quest.done(f), flag);
const board = page => page.evaluate(() => { const b = battleScene.quest.thing('next').board; return JSON.stringify([b.state.island, b.state.at, b.state.hold, b.state.on]); });
/* 每房貼圖上限 210MB */
async function memory(page, key) {
  const mb = await page.evaluate(() => Object.values(phaserGame.textures.list).reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));
  if (process.env.TRACE) console.log(key, 'textures', Math.round(mb));
  assert.ok(mb <= 210, key + ' 貼圖 ' + mb);
}
async function solveRoom(page, key, mid = 3) {
  await memory(page, key);
  const trail = [];
  for (let i = 0; i < 60; i++) {
    if (await done(page, key)) { await idle(page); return trail; }
    trail.push((await step(page)).a);
    if (i === mid - 1 && !await done(page, key)) await shot(page, key + '-mid');
  }
  assert.fail(key + ' 解不開');
}
/* 一直按著走到下一房（走邊緣換房） */
async function edge(page, key, dir) {
  const arrow = dir === 'left' ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down(arrow);
  try { await page.waitForFunction(k => battleScene?.quest?.key === k, key, { timeout: 30000 }); }
  catch (e) { assert.fail(`走不到 ${key}：` + await page.evaluate(() => JSON.stringify([battleScene.quest?.key, battleScene.hero.x, battleScene.hero.body.bottom, battleScene.quest?.phase]))); }
  finally { await page.keyboard.up(arrow); }
  await inRoom(page, key);
}
/* 爬上 frames-6 霧牆後的三階石台跳進天花板缺口 */
async function hopUp(page, x, top) {
  const from = (await hero(page)).x, dir = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.down('Space');
  if (dir) {
    await page.keyboard.down(dir < 0 ? 'ArrowLeft' : 'ArrowRight');
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(dir < 0 ? 'ArrowLeft' : 'ArrowRight');
  }
  await page.waitForTimeout(260); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 8000 });
}
async function climb(page) {
  /* FOES.off 會讓小怪隱形又沒有身體，房間當場就算清光：這一房要開著才驗得到真的出怪 */
  await page.evaluate(() => { FOES.off = false; battleScene.hurtHero = () => {}; });
  await moveTo(page, 560, 470).catch(() => {});
  await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 8000 }).catch(async () => {
    await press(page, 'chip');
    await page.waitForFunction(() => typeof Ch1BoardView === 'undefined' || !Ch1BoardView.isOpen(), null, { timeout: 6000 });
  });
  await page.waitForFunction(() => battleScene.mobs.countActive(true) > 0, null, { timeout: 8000 });
  await page.waitForTimeout(900);
  assert.deepEqual(await page.evaluate(() => [battleScene.mobs.getChildren().filter(m => !m.getData('dead') && m.visible && m.body?.enable).length,
    battleScene.quest.ambushOn, battleScene.quest.done('frames-ambush')]), [3, true, false], '三隻怪（v94 伏擊多一隻）真的站在場上，打退前缺口不通');
  await shot(page, 'frames-6-mid');
  for (let i = 0; i < 40 && !await done(page, 'frames-ambush'); i++) {
    await page.evaluate(() => { for (const m of battleScene.mobs.getChildren()) if (m.active && !m.getData('dead') && m.body?.enable) battleScene.damageMob(m, 99999, 1, false, 0); });
    await page.waitForTimeout(400);
  }
  assert.ok(await done(page, 'frames-ambush'), '伏擊打退');
  await idle(page); await shot(page, 'frames-6-solved');
  await page.evaluate(() => { FOES.off = true; });
  /* v92：石座拿透明薄紗 → 化霧稍微升起、飄過缺口 → 還原踩石台跳上頂口 */
  assert.equal(await page.evaluate(() => abilityOwned('mist')), false);
  await page.waitForFunction(() => battleScene.quest.thing('ability-mist').use, null, { timeout: 8000 });
  await press(page, 'ability-mist');
  await page.waitForFunction(() => abilityOwned('mist') && battleScene.quest.phase === 'explore', null, { timeout: 15000 });
  await page.evaluate(() => battleScene.loadFormArt('mist'));
  await walk(page, 730);
  await page.keyboard.press('Digit3', { delay: 90 });
  await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 8000 });
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 900, null, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Digit3', { delay: 90 });
  await page.waitForFunction(() => battleScene.form === '人' && battleScene.quest.route.done, null, { timeout: 8000 });
  await ground(page);
  await page.waitForFunction(() => battleScene.ledges.filter(l => l.passage).length === 3, null, { timeout: 8000 });
  await walk(page, 940); await hopUp(page, 980, 360);
  await walk(page, 1020); await hopUp(page, 1070, 250);
  await walk(page, 1020); await hopUp(page, 990, 140);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-7', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await inRoom(page, 'frames-7');
}

for (const [label, opts] of [['建造師・桌機', { job: 'builder' }], ['維修師・手機', { job: 'mechanic', ...PHONE }], ['鑑定師・桌機', { job: 'appraiser' }]]) {
  test(`${label}：從畫廊前廳一路解到守衛房`, { timeout: 600000 }, async t => {
    const page = await open(t, opts);
    await go(page, 'frames-1'); await shot(page, 'frames-1-enter');
    await edge(page, 'frames-2', 'right');
    for (const n of ['2', '3', '4', '5']) {
      const key = 'frames-' + n;
      await shot(page, key + '-enter');
      await solveRoom(page, key, n === '2' ? 1 : 4);
      await shot(page, key + '-solved');
      await edge(page, 'frames-' + (+n + 1), 'right');
    }
    await shot(page, 'frames-6-enter');
    await climb(page);
    await shot(page, 'frames-7-enter');
    await solveRoom(page, 'frames-7', 8); await shot(page, 'frames-7-solved');
    await edge(page, 'frames-8', 'right');
    await shot(page, 'frames-8-enter');
    await solveRoom(page, 'frames-8', 12); await shot(page, 'frames-8-solved');
    await press(page, 'guard-door'); await inRoom(page, 'frames-9'); await shot(page, 'frames-9-enter'); await memory(page, 'frames-9');
    assert.equal(await page.evaluate(() => airJumpUnlocked() || TRIAL.on), false, '測試開關全關、沒有二段跳');
  });
}

const world = page => page.evaluate(() => JSON.parse(JSON.stringify(zoneWorld('ch1-frames'))));
const ats = page => page.evaluate(() => JSON.stringify(battleScene.quest.thing('next').board.state.at));
const startAt = (page, n) => page.evaluate(k => JSON.stringify(PuzzleFrames.start(k).at), n);
/* 右上角重置鍵（確認之後那一步）：整間重蓋、盤面回到一開始 */
async function resetRoom(page) {
  await idle(page);
  await page.waitForFunction(() => !battleScene.quest.resetBlock(), null, { timeout: 10000 });
  assert.ok(await page.evaluate(() => { const q = battleScene.quest; q.doReset(); return battleScene.quest !== q; }), '重置沒作用');
  await idle(page); await ground(page);
}
/* 存檔後重開遊戲，接著玩 */
async function reload(page, key) {
  await page.evaluate(() => { save(true); setInGameFlag(false); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => {
    TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true;
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1-frames'] }, columns: ['班級', '城門', '懸門畫廊'] }; Gates.partial = null; Gates.last = Date.now();
    continueGame();
  });
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down, key, { timeout: 30000 });
}

test('重置、離房再進、重開遊戲：盤面照舊、抱著東西重置不弄丟', { timeout: 300000 }, async t => {
  const page = await open(t);
  await go(page, 'frames-4', 'to-f3');
  /* 三段提示：一句話 → 發金光 → 光點示範，講完盤面不動 */
  const before = await ats(page);
  for (const level of [1, 2, 3]) { await page.evaluate(i => battleScene.quest.showHint(i), level); await page.waitForTimeout(1200); }
  assert.equal(await ats(page), before);
  let n = 0;
  while (n < 4 || await page.evaluate(() => !!Carry.holding())) { await step(page); n++; }
  const mid = await ats(page);
  assert.notEqual(mid, await startAt(page, '4'));
  await go(page, 'frames-3', 'to-f4'); await go(page, 'frames-4', 'to-f3');
  assert.equal(await ats(page), mid, '離房再回來盤面不變');
  await reload(page, 'frames-4');
  assert.equal(await ats(page), mid, '重開遊戲盤面不變');
  await solveRoom(page, 'frames-4');
  assert.ok(await done(page, 'frames-4'), '接著解得完');
  /* 抱著東西按重置 */
  await go(page, 'frames-3', 'to-f2');
  await step(page);
  assert.ok(await page.evaluate(() => !!Carry.holding()), '抱著畫');
  await resetRoom(page);
  assert.equal(await page.evaluate(() => !!Carry.holding()), false);
  assert.equal(await ats(page), await startAt(page, '3'));
  /* 抱著離房：回到抱起來的地方 */
  await step(page);
  await go(page, 'frames-2', 'to-f3'); await go(page, 'frames-3', 'to-f2');
  assert.equal(await ats(page), await startAt(page, '3'));
  assert.equal(await page.evaluate(() => !!Carry.holding()), false);
  await solveRoom(page, 'frames-3');
});

test('變身、霧化、飛行都跳不過解謎', { timeout: 300000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { ['wolf', 'bat', 'mist'].forEach(k => grantAbility(k, 'test')); save(true); });
  const limits = { 'frames-2': () => PuzzleFrames.rooms['2'].islands.A.x1, 'frames-3': () => 620, 'frames-5': () => 690, 'frames-8': () => PuzzleFrames.rooms['8'].islands.A.x1 };
  for (const [key, limit] of Object.entries(limits)) {
    const stop = await page.evaluate(limit) + await (async () => { await go(page, key); return page.evaluate(() => battleScene.quest.thing('next').board.ox); })();
    for (const [digit, form] of [['Digit1', '狼'], ['Digit2', '蝙蝠'], ['Digit3', '霧']]) {
      await go(page, key);
      await walk(page, stop - 120);
      await page.keyboard.press(digit);
      await page.waitForFunction(f => battleScene.form === f || battleScene.form.startsWith(f), form, { timeout: 5000 }).catch(() => assert.fail(key + ' 變不成' + form));
      await page.keyboard.down('ArrowRight');
      for (let i = 0; i < 8; i++) { await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space'); await page.waitForTimeout(90); }
      await page.keyboard.up('ArrowRight');
      const x = (await hero(page)).x;
      assert.ok(x < stop + 4, `${key} ${form}：過不去（x=${x}，牆在 ${stop}）`);
      assert.equal(await done(page, key), false);
    }
  }
});

test('密室要變霧；捷徑接回岔路廳', { timeout: 200000 }, async t => {
  const page = await open(t);
  await go(page, 'frames-1', 'to-f2');
  await walk(page, 930);
  await pressUp(page); await page.waitForTimeout(400);
  await page.keyboard.down('Space'); await page.waitForTimeout(450); await page.keyboard.up('Space');
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'frames-1', '人跳不進霧道');
  await page.evaluate(() => { grantAbility('mist', 'test'); save(true); });
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 5000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-10', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await inRoom(page, 'frames-10');
  await shot(page, 'frames-10-enter');
  await press(page, 'frames-c1');
  await page.waitForFunction(() => zoneWorld('ch1-frames').chests.includes('frames-c1'), null, { timeout: 8000 });
  await shot(page, 'frames-10-solved');
  await page.waitForTimeout(1500);
  await moveTo(page, 200, 470);
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-1', null, { timeout: 8000 });
  await inRoom(page, 'frames-1');
  /* v95 出口台的捷徑籠拿掉：第 8 房地板缺口落回倒影展廳；打通的捷徑改在畫中門左緣 */
  await go(page, 'frames-8', 'to-f7');
  await solveRoom(page, 'frames-8');
  await moveTo(page, 310, 470);
  await edge(page, 'frames-r2', 'left');
  assert.ok(!(await world(page)).short.includes('trunk'), '還沒走捷徑不寫旗標');
  await go(page, 'frames-7', 'to-r1');
  await page.keyboard.down('ArrowLeft'); /* 往左走回去：跳過往斷頭路的缺口 */
  await page.waitForFunction(() => battleScene.hero.x <= 305, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.down('Space');
  try { await page.waitForFunction(() => battleScene?.quest?.key === 'frames-r1', null, { timeout: 10000 }); }
  finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft'); }
  await inRoom(page, 'frames-r1');
  assert.ok((await world(page)).short.includes('trunk'), '走過捷徑才寫旗標');
  await edge(page, 'frames-7', 'right');
  assert.ok((await hero(page)).bottom <= 476, '捷徑走得回來');
});

for (const [label, opts] of [['桌機', {}], ['手機', PHONE]]) {
  test(`守衛房（${label}）：考驗→必戰→打贏記在這一關、發獎、回出口台`, { timeout: 200000 }, async t => {
    const page = await open(t, opts);
    /* 迴廊總圖的旗標先開：順便確認「只有旗標、沒有盤面」的存檔進房會補成解開的樣子 */
    await page.evaluate(() => { zoneWorld('ch1-frames').solved.push('frames-8'); save(true); });
    await go(page, 'frames-9', 'back');
    const lit = await page.evaluate(() => S.lit.slice());
    await walk(page, await page.evaluate(() => battleScene.quest.data.bossX) - 90, 16);
    await pressUp(page);
    await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 8000 });
    await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
    await page.waitForFunction(() => QuestUi.mode === 'quiz', null, { timeout: 8000 });
    await shot(page, 'frames-9-quiz');
    await page.waitForTimeout(300);
    const picks = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
    for (const d of picks) await page.keyboard.press('Digit' + d);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 8000 });
    assert.equal((await world(page)).puzzle['frames-guard'].pass, true);
    await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
    await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
    await shot(page, 'frames-9-fight');
    await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
    await shot(page, 'frames-9-solved');
    const w = await world(page);
    assert.ok(w.solved.includes('frames-guard'), '這一關記下打贏');
    assert.deepEqual(await page.evaluate(() => S.lit.slice()), lit, '不動序章五關的進度');
    assert.equal(await page.evaluate(() => S.clues.filter(c => c.startsWith('懸門畫廊・')).length), 4);
    assert.deepEqual(await page.evaluate(() => ['o14', 'a-gild'].filter(id => !S.loot.own.includes(id))), [], '首次打贏送兩件稀有');
    /* 每張卡剛出現時有短暫鎖定，固定等幾秒再點會漏掉一下：改成點到下一張真的出來為止 */
    await page.waitForFunction(() => { if (document.querySelector('#questUi .is-lesson')) return true; QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); return false; });
    await shot(page, 'frames-9-lesson');
    await page.waitForFunction(() => { if ([...document.querySelectorAll('#questUi button')].some(b => b.textContent === '回迴廊看看')) return true; QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); return false; }); /* v94：今天記住 → 接下來 */
    await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回迴廊看看').click(); });
    await inRoom(page, 'frames-8');
    assert.ok((await hero(page)).bottom < 245, '站在出口台上');
    await reload(page, 'frames-8');
    await go(page, 'frames-9', 'back');
    assert.ok((await world(page)).solved.includes('frames-guard'), '重開還記得');
  });
}

/* ---------- 畫面可讀性：高處不出框、名牌不重疊 ---------- */
const BOARDS = ['frames-2', 'frames-3', 'frames-4', 'frames-5', 'frames-7', 'frames-8'];
/* 先記旗標再進房，盤面會照最短解補成解開的樣子 */
async function enterSolved(page, key) {
  await page.evaluate(k => { const w = zoneWorld('ch1-frames'); if (!w.solved.includes(k)) w.solved.push(k, 'frames-ambush'); save(true); }, key);
  await go(page, key);
}
/* 把主角放到某處站穩，等鏡頭與名牌到位 */
async function place(page, x, base, key) {
  /* 換房中途 quest 可能還不是分區房間（沒有 place）：等房間就緒再擺人 */
  await page.waitForFunction(k => { const q = battleScene?.quest; return !!q && typeof q.place === 'function' && (!k || q.key === k) && !q.busy && q.phase !== 'scene'; }, key || null, { timeout: 30000 });
  await page.evaluate(([x, y]) => { battleScene.quest.place(x, y); battleScene.cameras.main.scrollX = Math.max(0, Math.min(battleScene.worldW - 1170, x - 585)); }, [x, base]);
  await ground(page); await page.waitForTimeout(650);
}

for (const [label, opts] of [['桌機', {}], ['手機', PHONE]]) {
  test(`主角站在最高的地方（${label}）：人和頭上符號整個看得見，沒被血條、小地圖、選單鈕蓋住`, { timeout: 300000 }, async t => {
    const page = await open(t, opts);
    for (const key of [...BOARDS, 'frames-10']) {
      if (key === 'frames-10') await go(page, key); else await enterSolved(page, key);
      const spots = (await platforms(page)).filter(p => p.top < 460);
      if (!spots.length) continue;
      const top = Math.min(...spots.map(p => p.top));
      for (const p of spots.filter(p => p.top <= top + 60)) for (const x of [p.x1 + 20, (p.x1 + p.x2) / 2, p.x2 - 20]) {
        await place(page, x, p.top, key);
        const bad = await page.evaluate(() => {
          const s = battleScene, hv = s.heroVisual, cam = s.cameras.main, m = s.heroMark, f = hv.frame;
          /* 貼圖四周有透明邊：掃出看得見的最上面一列 */
          const c = document.createElement('canvas'); c.width = f.cutWidth; c.height = f.cutHeight;
          const g = c.getContext('2d'); g.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
          const d = g.getImageData(0, 0, c.width, c.height).data; let row = 0;
          while (row < c.height && ![...Array(c.width).keys()].some(x => d[(row * c.width + x) * 4 + 3] > 40)) row++;
          const headTop = hv.y - hv.displayOriginY * hv.scaleY + (row + f.y) * hv.scaleY;
          const canvas = s.game.canvas.getBoundingClientRect(), k = canvas.width / 1170;
          const client = (x1, y1, x2, y2) => ({ left: canvas.left + x1 * k, right: canvas.left + x2 * k, top: canvas.top + y1 * k, bottom: canvas.top + y2 * k });
          const hud = [...document.querySelectorAll('.hud-avatar,.hud-bars,#btnMap,#btnEquip,#btnMenu')].map(e => [e.id || e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width);
          hud.push(['小地圖', client(962, 96, 1170, 212)]);
          const bad = [], kind = m.kind, carrying = s.carrying;
          for (const [name, carry] of [['空手', false], ['抱著東西', true]]) {
            s.carrying = carry; m.kind = 'new'; m.since = -1e9; s.placeHeroMark(s.time.now);
            const mb = m.im.getBounds();
            /* 盤面房站到高台鏡頭會往上抬（scrollY 是負的）：量畫面上的位置，不是房間座標 */
            const boxes = [['主角', s.hero.x - cam.scrollX - 34, headTop - cam.scrollY, s.hero.x - cam.scrollX + 34, s.hero.body.bottom - cam.scrollY], ['頭上符號', mb.x - cam.scrollX, mb.y - cam.scrollY, mb.right - cam.scrollX, mb.bottom - cam.scrollY]];
            for (const [who, x1, y1, x2, y2] of boxes) {
              if (y1 < 0 || x1 < 0 || x2 > 1170) bad.push(`${name}：${who}出框 ${Math.round(x1)},${Math.round(y1)}`);
              const r = client(x1, y1, x2, y2);
              for (const [h, o] of hud) if (r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top) bad.push(`${name}：${who}被 ${h} 蓋住`);
              const q = s.quest.goalT;
              if (q?.text && q.alpha > .5 && x1 < 585 + q.width / 2 && x2 > 585 - q.width / 2 && y1 < q.y + q.height && y2 > q.y && !carry) bad.push(`${who}被目標文字壓到`);
            }
          }
          s.carrying = carrying; m.kind = kind; s.placeHeroMark(s.time.now);
          return bad;
        });
        assert.deepEqual(bad, [], `${key} x=${Math.round(x)} 高=${p.top}`);
      }
    }
  });

  test(`名牌、門牌、鈴、NPC 名字不互相重疊（${label}，解開前後、站到每樣東西前）`, { timeout: 900000 }, async t => {
    const page = await open(t, opts);
    const clash = () => page.evaluate(() => {
      const s = battleScene, q = s.quest, boxes = [];
      for (const o of s.children.list) if (o.type === 'Text' && o.visible && o.alpha > .2 && o.scrollFactorX === 1 && o.text.trim() && !/^[▲▼]$/.test(o.text)) {
        const b = o.getBounds(); if (b.width) boxes.push({ name: o.text, x1: b.x + 3, y1: b.y + 3, x2: b.right - 3, y2: b.bottom - 3 });
      }
      const board = q.thing('next')?.board;
      if (board) for (const bell of PuzzleFrames.rooms[board.room].bells) if (bell.kind !== 'reset') boxes.push({ name: '鈴的本體', bell: true, x1: bell.x + board.ox - 17, y1: bell.y - 60, x2: bell.x + board.ox + 17, y2: bell.y - 12 });
      const out = [], m = s.heroMark;
      if (m.kind) { /* 頭上符號不能蓋住名牌：名牌要自己往上讓 */
        const b = m.im.getBounds();
        for (const p of q.plates) if (p.t.visible && p.t.alpha > .5) {
          const t = p.t.getBounds();
          if (b.x + 8 < t.right && b.right - 8 > t.x && b.y + 8 < t.bottom - 3 && b.bottom - 8 > t.y + 3) out.push(`頭上符號 × ${p.t.text}`);
        }
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.bell && b.bell) continue;
        if (a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1) out.push(`${a.name}(${Math.round(a.x1)},${Math.round(a.y1)}) × ${b.name}(${Math.round(b.x1)},${Math.round(b.y1)})`);
      }
      return out;
    });
    const found = new Set();
    const check = async where => { for (const c of await clash()) found.add(`${where}：${c}`); };
    for (const solved of [false, true]) {
      for (const key of ['frames-1', ...BOARDS, 'frames-6', 'frames-10']) {
        const tag = key + (solved ? ' 解開後' : ' 解開前');
        /* v92 第 6 房：打怪前缺口封著、站不到樓梯，版面從打完怪開始看（FOES.off 本來就會自動算打退） */
        if (key === 'frames-6') await page.evaluate(() => { const w = zoneWorld('ch1-frames'); if (!w.solved.includes('frames-ambush')) w.solved.push('frames-ambush'); });
        if (solved) await enterSolved(page, key); else await go(page, key);
        /* v92：這裡只看版面。缺口後面的東西要站得到，當作已經飄過去（能力通行在 ability-ch1-v92） */
        await page.evaluate(() => { const r = battleScene.quest.route; if (r) r.done = true; });
        await page.waitForTimeout(key === 'frames-5' && !solved ? 3400 : 900);
        await check(tag);
        const stops = await page.evaluate(() => battleScene.quest.things.filter(t => t.r > 0 && Number.isFinite(t.x)).map(t => ({ id: t.id, x: t.x, base: t.base ?? GROUND_Y }))
          .filter(t => !/chip|dim/.test(t.id)));
        for (const at of stops) { await place(page, at.x, at.base); if (await page.evaluate(k => battleScene.quest.key !== k, key)) break; await check(`${tag} 站在 ${at.id}`); }
      }
    }
    assert.deepEqual([...found], []);
  });
}

for (const [label, opts] of [['桌機', {}], ['手機', PHONE]]) {
  test(`島徽與島名不被畫框、高台壓住（${label}）`, { timeout: 200000 }, async t => {
    const page = await open(t, opts);
    for (const key of BOARDS) for (const solved of [false, true]) {
      if (solved) await enterSolved(page, key); else await go(page, key);
      await page.waitForTimeout(key === 'frames-5' && !solved ? 3400 : 500);
      const [count, bad] = await page.evaluate(() => {
        const s = battleScene, board = s.quest.thing('next').board, def = PuzzleFrames.rooms[board.room], bad = [];
        const boxes = s.children.list.filter(o => o.visible && o.alpha > .2 && o.scrollFactorX === 1
          && (o.type === 'Text' && o.style.backgroundColor || o.type === 'Image' && /^f-(frame|pic|card)/.test(o.texture.key) && o.y < 260)) /* 畫框、描述紙；單獨的名牌字疊在浮雕上看得清楚 */
          .map(o => { const b = o.getBounds(); return { name: o.text || o.texture.key, x1: b.x, y1: b.y, x2: b.right, y2: b.bottom }; });
        for (const p of def.platforms) if (p.y <= 300 && p.id !== 'step') boxes.push({ name: '高台上的主角', x1: p.x0 + board.ox, y1: p.y - 150, x2: p.x1 + board.ox, y2: p.y });
        for (const e of board.emblems) for (const b of boxes)
          if (e.x - e.w / 2 + 4 < b.x2 && e.x + e.w / 2 - 4 > b.x1 && e.y - e.h / 2 + 4 < b.y2 && e.y + e.h / 2 - 4 > b.y1) bad.push(`${e.mark}島徽(${Math.round(e.x)}) × ${b.name}`);
        for (const e of board.emblems) if (!e.clear) bad.push(e.mark + '島徽找不到空位');
        const art = s.children.list.some(o => o.type === 'Image' && o.texture.key === 'f-bgmix-' + board.room);
        if (!art) bad.push('島的牆面沒鋪上');
        return [board.emblems.length, bad];
      });
      const walls = await page.evaluate(k => Object.entries(PuzzleFrames.rooms[k].islands).filter(([id, v]) => v.mark !== '出' && !(k === '8' && id === 'X')).length, key.slice(7));
      assert.equal(count, walls, `${key} 每座島都認得出來（${count}）`);
      assert.deepEqual(bad, [], key + (solved ? ' 解開後' : ' 解開前'));
    }
  });

  test(`往前的出口（${label}）：剛進房沒有一扇門壓在按鍵下，走到門前整扇門看得見`, { timeout: 200000 }, async t => {
    const page = await open(t, opts);
    for (const [key, id, w, h] of [['frames-2', 'slot-door2', 110, 170], ['frames-3', 'exit', 110, 170], ['frames-4', 'slot-gate', 96, 150],
      ['frames-5', 'exit', 110, 170], ['frames-7', 'slot-gate', 96, 150]]) {
      await enterSolved(page, key);
      const door = await page.evaluate(i => { const q = battleScene.quest, b = q.thing('next').board, p = PuzzleFrames.rooms[b.room].portals?.find(p => p.id === i), t = p ? { x: p.x + b.ox, base: p.y } : q.thing(i); return { x: t.x, base: t.base }; }, id);
      /* 剛進房：出口要嘛整扇在畫面外，要嘛露出來的部分不壓在按鍵下 */
      const look = entry => page.evaluate(([at, w, h, entry]) => {
        const s = battleScene, cam = s.cameras.main, canvas = s.game.canvas.getBoundingClientRect(), k = canvas.width / 1170;
        const r = { left: canvas.left + (at.x - cam.scrollX - w / 2) * k, right: canvas.left + (at.x - cam.scrollX + w / 2) * k, top: canvas.top + (at.base - h) * k, bottom: canvas.top + at.base * k };
        const bad = [];
        if (entry && r.left >= canvas.right) return bad;
        if (!entry && (r.left < canvas.left || r.right > canvas.right)) bad.push('門出框');
        for (const b of document.querySelectorAll('.skill-cluster .skill,#btnMap,#btnEquip,#btnMenu')) {
          const q = b.getBoundingClientRect(); if (!q.width || getComputedStyle(b).visibility === 'hidden') continue;
          /* 按鍵是圓的：量圓心到門框最近一點 */
          const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
          if (Math.hypot(cx - Math.max(r.left, Math.min(r.right, cx)), cy - Math.max(r.top, Math.min(r.bottom, cy))) < q.width / 2 - 2) bad.push('被 ' + (b.id || b.className) + ' 蓋住');
        }
        return bad;
      }, [door, w, h, entry]);
      await page.waitForTimeout(900);
      assert.deepEqual(await look(true), [], key + ' 剛進房');
      await place(page, door.x - 30, door.base);
      await page.waitForTimeout(900);
      assert.deepEqual(await look(false), [], key + ' 走到門前');
    }
  });
}

/* 往上的缺口怎麼爬：[地面起點, 每一階 [x, 高度], 起跳的 x] */
const UP = {
  'frames-2': [1150, [[1250, 352], [1210, 234]], 1180],
  'frames-5': [255, [[255, 352], [370, 234]], 380],
  'frames-6': [940, [[980, 360], [1070, 250], [990, 140]], 990],
  'frames-r2': [2540, [[2540, 352], [2610, 234]], 2560]
};
/* 這兩扇左緣門前面隔著一個往下的缺口：走到缺口右邊起跳 */
const OVER = { 'frames-7': 305, 'frames-8': 280 };
test('每個開口雙向走一次（含岔路廳）：按得到、落在踏得住的地方，不會馬上彈回', { timeout: 500000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { zoneWorld('ch1-frames').solved.push('frames-2', 'frames-3', 'frames-4', 'frames-5', 'frames-ambush', 'frames-7', 'frames-8', 'frames-guard'); zoneWorld('ch1-frames').short.push('trunk'); save(true); });
  const rooms = ['ch1-fork', ...Array.from({ length: 10 }, (_, i) => 'frames-' + (i + 1))];
  const pairs = await page.evaluate(list => list.flatMap(k => Castle.openings(k).filter(o => o.to && !o.ability && (k.startsWith('frames') || o.to.startsWith('frames')))
    .map(o => ({ from: k, to: o.to, id: o.id, dir: o.dir, kind: o.kind || '', pass: o.pass || '', x: o.x, y: o.y }))), rooms);
  assert.ok(pairs.length >= 18, '開口數 ' + pairs.length);
  for (const p of pairs.filter(p => p.from !== 'frames-1' || p.to !== 'frames-10')) { /* 密室要變霧，另一條測 */
    t.diagnostic(`開口 ${p.from}.${p.id}→${p.to}`);
    await go(page, p.from, p.id);
    assert.ok((await hero(page)).bottom <= 476, `${p.from} 從 ${p.id} 進房後站得住`);
    if (p.pass === 'ride') {
      if (p.y && p.y < 300) { await page.evaluate(() => { const w = zoneWorld('ch1-frames'); if (!w.solved.includes('frames-8')) w.solved.push('frames-8'); }); await go(page, p.from, 'to-guard'); }
      await moveTo(page, p.x, p.y ?? 470);
      await page.waitForFunction(k => battleScene?.quest?.key === k, p.to, { timeout: 15000 }).catch(() => assert.fail(`${p.from}→${p.to} 搭升降籠沒過去`));
      await inRoom(page, p.to);
    } else if (p.pass === 'hole') {
      if (p.dir === 'up') {
        await page.evaluate(() => { const r = battleScene.quest.route; if (r) r.done = true; });
        const [start, hops, out] = UP[p.from];
        await page.waitForFunction(n => battleScene.ledges.filter(l => l.passage).length >= n, hops.length, { timeout: 8000 });
        await ground(page);
        await place(page, start, 470); await page.waitForTimeout(250); await ground(page);
        for (const [x, top] of hops) await hopUp(page, x, top);
        await walk(page, out, 12);
        await page.keyboard.down('Space');
        await page.waitForFunction(k => battleScene?.quest?.key === k, p.to, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
      } else {
        await walk(page, p.x, 12);
        await page.waitForFunction(k => battleScene?.quest?.key === k, p.to, { timeout: 8000 }).catch(() => assert.fail(`${p.from}→${p.to} 掉缺口沒過去`));
      }
      await inRoom(page, p.to);
    } else if (p.kind === 'door' || p.kind === 'stair') {
      const x = p.x ?? await page.evaluate(() => battleScene.quest.data.exit); /* 守衛房的門由房間自己管 */
      await moveTo(page, x, p.y ?? 470);
      await pressUp(page);
      await page.waitForFunction(k => battleScene?.quest?.key === k, p.to, { timeout: 15000 }).catch(() => assert.fail(`${p.from}→${p.to} 按上沒過去`));
      await inRoom(page, p.to);
    } else if (p.dir === 'left' && OVER[p.from]) {
      await page.keyboard.down('ArrowLeft');
      await page.waitForFunction(x => battleScene.hero.x <= x, OVER[p.from], { polling: 'raf', timeout: 8000 });
      await page.keyboard.down('Space');
      try { await page.waitForFunction(k => battleScene?.quest?.key === k, p.to, { timeout: 10000 }).catch(() => assert.fail(`${p.from}→${p.to} 跳過缺口沒過去`)); }
      finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft'); }
      await inRoom(page, p.to);
    } else await edge(page, p.to, p.dir);
    assert.ok((await hero(page)).bottom <= 476, `${p.from}→${p.to} 落地站得住`);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => battleScene.quest.key), p.to, `${p.from}→${p.to} 走過去不會馬上彈回`);
  }
});
