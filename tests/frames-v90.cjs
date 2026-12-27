/* v90 第 1 章關 2 懸門畫廊：十房實機用按鍵走完（三職、不變身、不二段跳），含歸位鈴、離房再進、讀檔、守衛房與手機。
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
  page.on('pageerror', e => errors.push(e.message));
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
  return q.phase !== 'scene' && !q.locked && !q.busy && !(b && Object.values(b.items).some(o => o.landing || o.flying)); }, null, { timeout: 20000 });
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
  return { a, id: (slot(a.id) ? 'slot-' : 'portal-') + a.id };
});
async function step(page) {
  await idle(page);
  const next = await nextTarget(page);
  assert.ok(next, '盤面還有下一步');
  await page.evaluate(() => { window.before = battleScene.quest.thing('next').board.state; });
  if (process.env.TRACE) console.log(JSON.stringify(next), JSON.stringify(await page.evaluate(() => { const b = battleScene.quest.thing('next').board; return [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), b.state.island, b.state.hold]; })));
  await press(page, next.id);
  await page.waitForFunction(() => battleScene.quest.thing('next').board.state !== before, null, { timeout: 8000 })
    .catch(() => assert.fail('按了沒反應：' + JSON.stringify(next)));
  await idle(page);
  return next;
}
const done = (page, flag) => page.evaluate(f => battleScene.quest.done(f), flag);
const board = page => page.evaluate(() => { const b = battleScene.quest.thing('next').board; return JSON.stringify([b.state.island, b.state.at, b.state.hold, b.state.on]); });
async function solveRoom(page, key, mid = 3) {
  const trail = [];
  for (let i = 0; i < 60; i++) {
    if (await done(page, key)) return trail;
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
/* 第 6 房：伏擊打退（怪物直接清掉，戰鬥本身不在這裡測）→ 走上樓梯 */
async function climb(page) {
  await moveTo(page, 560, 470).catch(() => {});
  await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 8000 }).catch(async () => { await press(page, 'chip'); });
  await page.waitForFunction(() => battleScene.mobs.countActive(true) > 0, null, { timeout: 8000 });
  for (let i = 0; i < 40 && !await done(page, 'frames-ambush'); i++) {
    await page.evaluate(() => { for (const m of battleScene.mobs.getChildren()) if (m.active && !m.getData('dead') && m.body?.enable) battleScene.damageMob(m, 99999, 1, false, 0); });
    await page.waitForTimeout(400);
  }
  assert.ok(await done(page, 'frames-ambush'), '伏擊打退');
  await idle(page); await moveTo(page, 1030, 470);
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-7', null, { timeout: 8000 }).finally(() => page.keyboard.up('ArrowUp'));
  await inRoom(page, 'frames-7');
}

module.exports = { open, go, shot, step, solveRoom, press, moveTo, walk, edge, climb, inRoom, idle, done, board, PHONE };
if (require.main === module) {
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
        if (n === '2' || n === '3' || n === '5') await edge(page, 'frames-' + (+n + 1), 'right');
        else { await press(page, 'slot-gate'); await inRoom(page, 'frames-5'); }
      }
      await shot(page, 'frames-6-enter');
      await climb(page);
      await shot(page, 'frames-7-enter');
      await solveRoom(page, 'frames-7', 8); await shot(page, 'frames-7-solved');
      await press(page, 'slot-gate'); await inRoom(page, 'frames-8');
      await shot(page, 'frames-8-enter');
      await solveRoom(page, 'frames-8', 12); await shot(page, 'frames-8-solved');
      await press(page, 'guard-door'); await inRoom(page, 'frames-9'); await shot(page, 'frames-9-enter');
      assert.equal(await page.evaluate(() => battleScene.hero.airJumps || 0), 0, '全程沒有二段跳');
    });
  }
}
