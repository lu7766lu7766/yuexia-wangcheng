/* v94 地圖室跑圖房（水晶礦道、斷軌懸橋、蛛網豎坑、觀星露台）：資料、走得通（三職、無道具）、支線與密境、寶箱、掉坑回得來、分波、存檔與密語。
   設 SHOTS=資料夾 會存每間三種尺寸的截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const RUN = ['map-r1', 'map-r2', 'map-r3', 'map-r4'];

async function open(t, { job = 'builder', foes = false, viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-03']; FOES.off = !foes; pickJob(job); startGame();
  }, [job, foes]);
  await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => {
    /* 自動玩家：照步驟按方向鍵與跳。{to} 走到 x；{jump,dir,until} 走到 jump 起跳、飛到 until 放開；{wait} 等條件；{blade,until} 邊躲擺錘邊前進 */
    const real = KeyInput.isDown, bot = window.bot = { right: false, left: false, jump: false };
    KeyInput.isDown = a => a in bot ? bot[a] || real(a) : real(a);
    window.stop = () => { bot.right = bot.left = bot.jump = false; };
    window.runSteps = (list, room, limit = 60000) => new Promise(done => {
      let i = 0, stage = 0, seen = null; const t0 = performance.now();
      /* 被機關打回去：從頭找第一個還沒走過的步驟（人也是回到那裡接著走） */
      const passed = (st, x) => {
        if (st.to !== undefined) return x >= st.to - 5 && x <= st.to + 5 ? true : null;
        if (st.jump !== undefined) return (st.dir === 'left' ? x < st.jump - 20 : x > st.jump + 20);
        if (st.blade) return st.dir === 'left' ? x <= st.until : x >= st.until;
        return null;
      };
      const rewind = x => { stop(); i = 0; stage = 0; while (list[i]) { const st = list[i]; delete st.px; let done = passed(st, x);
        if (done === null) { const next = list.slice(i + 1).find(n => n.jump !== undefined || n.blade), dir = next?.dir === 'left' || list.some(n => n.dir === 'left') ? -1 : 1;
          done = st.to !== undefined ? (x - st.to) * dir >= 0 : !!next && passed(next, x); }
        if (!done) break; i++; } };
      const tick = () => {
        const s = battleScene, q = s.quest, h = s.hero, b = h?.body, falls = q?.run?.falls || 0;
        seen ??= falls; if (falls !== seen) { seen = falls; rewind(h.x); }
        const st = list[i];
        if (!st || q?.key !== room || performance.now() - t0 > limit) { stop(); return done({ ok: !st, at: i, key: q?.key, x: Math.round(h.x), y: Math.round(b.bottom), falls: q?.run?.falls || 0, ms: Math.round(performance.now() - t0) }); }
        const floor = b.blocked.down, next = () => { i++; stage = 0; };
        if (st.to !== undefined) {
          stage ||= h.x < st.to ? 'right' : 'left'; bot.right = stage === 'right'; bot.left = stage === 'left';
          if (stage === 'right' ? h.x >= st.to : h.x <= st.to) { stop(); next(); }
        } else if (st.jump !== undefined) {
          const dir = st.dir || 'right', past = x => dir === 'right' ? h.x >= x : h.x <= x;
          if (stage === 0) { bot[dir] = true; if (past(st.jump) && floor) { bot.jump = true; BattleInput.jumpTap = true; stage = 1; } }
          else if (stage === 1) { if (!floor) stage = 2; }
          else { bot[dir] = st.until === undefined || !past(st.until); if (floor) { stop(); next(); } else if (b.velocity.y > 0) bot.jump = false; }
        } else if (st.blade) {
          /* 刀迎面盪過來才跳；刀往遠處盪時在後面等。69＝刀刃半寬＋受擊箱半寬 */
          const p = q.thing(st.blade).tip, now = performance.now(), v = st.px === undefined ? 0 : (p.x - st.px) / Math.max(8, now - st.pt) * 1000; st.px = p.x; st.pt = now;
          const side = st.dir === 'left' ? -1 : 1, dir = st.dir || 'right', gap = (p.x - h.x) * side, coming = v * side < -80;
          if (!floor) bot[dir] = true;
          else bot[dir] = gap < -69 || coming || gap > 130;
          if (floor && coming && gap > 45 && gap - 69 < (260 - v * side) * .15) { bot.jump = true; BattleInput.jumpTap = true; }
          else if (b.velocity.y > 0) bot.jump = false;
          if ((h.x - st.until) * side >= 0 && floor) { stop(); next(); }
        } else {
          stop(); if (new Function('s', 'q', 'h', 'return ' + st.wait)(s, q, h)) next();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
  return page;
}
async function inRoom(page, key) {
  await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !q.passage?.riding && !enteringExplore; }, key, { timeout: 30000 });
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
async function jump(page, key, at = '') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
}
const put = (page, x, y = 470) => run(page, ([x, y]) => { const s = battleScene, q = s.quest; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); q.lastX = x; if (q.run) q.run.safe = [x, y]; }, [x, y]);
const solve = (page, flags) => run(page, list => { const w = zoneWorld('pro-03'); w.solved = [...list]; delete w.puzzle; }, flags);
async function route(page, room, steps, label) {
  const r = await run(page, ([s, k]) => runSteps(s, k), [steps, room]);
  assert.ok(r.ok, label + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
  return r;
}
/* 邊緣：走過去；升降籠：站上去；洞：按著方向掉下去 */
async function walkOut(page, dir, to) {
  await run(page, d => { bot[d] = true; }, dir);
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}
/* 走到本房右端、往右走出去 */
const exitRight = async (page, to) => { await put(page, (await run(page, () => battleScene.quest.data.width || 1170)) - 90); await walkOut(page, 'right', to); };
const rideOn = async (page, x, to) => { await put(page, x); await inRoom(page, to); };

const moverX = (id, op, v) => `q.thing('${id}').ledge.x1${op}${v}`;
const R1 = [{ to: 2160 }, { jump: 2180, until: 2350 }, { jump: 2405, until: 2500 }, { jump: 2545, until: 2660 }, { jump: 2705, until: 2830 }, { to: 2840 }];
const R1_UP = [{ jump: 1025, until: 1100 }, { jump: 1145, until: 1270 }, { jump: 1308, until: 1465 }];
const R2 = [{ to: 450 }, { wait: moverX('cartA', '<', 502) }, { to: 580 }, { wait: moverX('cartA', '>', 956) }, { to: 1085 },
  { wait: moverX('cartB', '<', 1122) }, { to: 1200 }, { wait: moverX('cartB', '>', 1336) }, { to: 1770 }, { jump: 1985, until: 2130 }, { jump: 2285, until: 2430 }, { to: 2930 }];
const R2_UP = [{ jump: 585, until: 660 }, { jump: 705, until: 820 }, { jump: 865, until: 990 }];
/* v95 豎坑與露台左右翻面：步驟照原本的寫，x 換成「房寬 − x」、方向對調 */
const flip = (W, list) => list.map(st => ({ ...st, ...(st.to !== undefined && { to: W - st.to }),
  ...(st.jump !== undefined && { jump: W - st.jump, dir: st.dir === 'left' ? 'right' : 'left' }),
  ...(st.until !== undefined && { until: W - st.until }), ...(st.blade && { dir: st.dir === 'left' ? 'right' : 'left' }) }));
/* 豎坑：先敲開石堆，再一層層上下 */
const R3A = flip(2800, [{ to: 1080 }]);
const R3B = flip(2800, [{ to: 1345 }, { jump: 1370, until: 1440 }, { jump: 1505, until: 1630 }, { jump: 1688, until: 1810 }, { jump: 1885, until: 1960 },
  { jump: 2015, until: 2120 }, { jump: 2188, until: 2290 }, { jump: 2348, until: 2460 }, { to: 2640 }]);
const R3C = flip(2800, [{ to: 2540 }, { jump: 2535, dir: 'left', until: 2480 }, { jump: 2505, until: 2610 }, { jump: 2650, until: 2710 }, { to: 2700 }]);
const R4_UP = flip(2400, [{ jump: 2015, dir: 'left', until: 1930 }, { jump: 1868, dir: 'left', until: 1770 }, { jump: 1712, dir: 'left', until: 1560 },
  { blade: 'blade1', dir: 'left', until: 1080 }, { jump: 1062, dir: 'left', until: 870 }, { blade: 'blade2', dir: 'left', until: 520 }, { jump: 495, dir: 'left', until: 390 }, { to: 340 }]);
/* 露台西側掉到地面：踩矮台爬得回擺錘那一層 */
const R4_BACK = flip(2400, [{ to: 900 }, { jump: 905, until: 970 }, { jump: 990, until: 1080 }]);
const exitTo = async (page, room, from) => {
  const at = await run(page, ([r, f]) => Castle.openings(r).find(o => o.to === f), [room, from]);
  await jump(page, room, at.id);
};
const attack = async (page, face, flag) => {
  for (let i = 0; i < 8; i++) {
    if (await run(page, f => zoneWorld('pro-03').solved.includes(f), flag)) return;
    await run(page, f => { battleScene.face = f; }, face); await page.keyboard.press('z'); await page.waitForTimeout(700);
  }
  assert.fail('敲不開 ' + flag);
};
/* 站在最高的石台上跳進頂口 */
const jumpUp = async (page, to) => { await page.keyboard.down('Space'); await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 15000 }); await page.keyboard.up('Space'); await inRoom(page, to); };

test('資料：Castle.check() 為空；主線 2→礦道→懸橋→5、6→豎坑→8 接上，3、4、7 是支線', async t => {
  const page = await open(t);
  const r = await run(page, rooms => ({
    check: Castle.check(),
    built: rooms.filter(k => Castle.roomDef(k)?.built),
    to: rooms.map(k => Castle.openings(k).map(o => o.to).sort().join()),
    two: Castle.openings('map-2').map(o => o.to).sort().join()
  }), RUN);
  assert.deepEqual(r, { check: [], built: RUN, to: ['map-2,map-3,map-8,map-r2', 'map-5,map-r1,stardome' /* v97 橋尾往右進星圖穹頂 */, 'map-6,map-8,map-r4', 'map-r3'], two: 'map-1,map-r1' });
});

test('跳躍上限：坑上每一段空隙 ≤190；每一階比下面高 ≤118', async t => {
  const page = await open(t);
  const bad = await run(page, rooms => rooms.flatMap(key => {
    const d = ZONES.rooms[key], out = [];
    const spans = d.things.filter(t => t.type === 'run-crumble' || t.type === 'run-mover').map(t => ({ x1: Math.min(t.x1, t.x1 + (t.to?.x || 0)), x2: Math.max(t.x2, t.x2 + (t.to?.x || 0)), top: t.top ?? GROUND_Y, low: t.to?.top ?? t.top ?? GROUND_Y }));
    const ledges = [...d.steps.map(s => ({ ...s, low: s.top })), ...spans];
    for (const g of d.gaps) {
      let at = g.from;
      for (const s of ledges.filter(s => s.x2 > g.from && s.x1 < g.to).sort((a, b) => a.x1 - b.x1)) { if (s.x1 - at > 190) out.push(key + ' 坑 ' + at + '→' + s.x1); at = Math.max(at, s.x2); }
      if (g.to - at > 190) out.push(key + ' 坑 ' + at + '→' + g.to);
    }
    let solid = [], last = 0;
    for (const g of [...d.gaps].sort((a, b) => a.from - b.from)) { solid.push({ x1: last, x2: g.from, top: GROUND_Y }); last = g.to; }
    solid.push({ x1: last, x2: d.width, top: GROUND_Y });
    const hi = p => Math.min(p.top, p.low ?? p.top), lo = p => Math.max(p.top, p.low ?? p.top);
    const reach = [...solid], left = ledges.filter(p => p.top < GROUND_Y);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of [...left]) if (reach.some(q => hi(q) - lo(p) <= 118 && q.x1 <= p.x2 + 190 && q.x2 >= p.x1 - 190)) { reach.push(p); left.splice(left.indexOf(p), 1); grew = true; }
    }
    for (const p of left) out.push(key + ' 上不去的台 x' + p.x1 + ' y' + p.top);
    return out;
  }), RUN);
  assert.deepEqual(bad, []);
});

for (const job of JOBS) test('主線走得通（' + job + '，無道具、不解支線）：礦道→懸橋→換號、礦坑→豎坑→總站', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  await solve(page, ['map-2', 'map-5', 'map-ambush']);
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await exitTo(page, 'map-r1', 'map-2');
  await route(page, 'map-r1', R1, '水晶礦道'); await jumpUp(page, 'map-r2');
  await route(page, 'map-r2', R2, '斷軌懸橋'); await run(page, () => { bot.right = true; }); await page.waitForFunction(() => battleScene.quest.key !== 'map-r2' || battleScene.passageSlide, null, { polling: 'raf' }); await run(page, () => stop()); await inRoom(page, 'map-5'); /* v95 橋盡頭掉下缺口 */
  await exitTo(page, 'map-r3', 'map-6');
  await route(page, 'map-r3', R3A, '豎坑石堆前'); await attack(page, -1, 'map-web');
  await route(page, 'map-r3', R3B, '蛛網豎坑'); await route(page, 'map-r3', R3C, '右端石台'); await jumpUp(page, 'map-8'); /* v95 */
  assert.equal(await run(page, () => zoneWorld('pro-03').solved.some(f => ['map-3', 'map-4', 'map-7', 'map-wall'].includes(f))), false);
});

test('支線與密境：礦道往右進轉盤間；敲開裂牆進觀星露台、走得回來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, ['map-2']);
  await jump(page, 'map-r1'); await exitRight(page, 'map-3');
  await put(page, 90); await walkOut(page, 'left', 'map-r1');
  await jump(page, 'map-r3'); await put(page, 2540); await page.waitForTimeout(200); await attack(page, 1, 'map-wall');
  await walkOut(page, 'right', 'map-r4');
  await walkOut(page, 'left', 'map-r3');
});

for (const job of JOBS) test('上路（' + job + '）：四個高處寶箱不靠二段跳拿得到', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  for (const [room, x, y, steps] of [['map-r1', 990, 470, R1_UP], ['map-r2', 545, 470, R2_UP], ['map-r3', 950, 160, null], ['map-r4', 250, 470, R4_UP]]) {
    await jump(page, room); await put(page, x, y); await page.waitForTimeout(150);
    if (steps) await route(page, room, steps, room + ' 上路');
    else await put(page, 840, 250);
    const at = await run(page, () => { const c = battleScene.quest.things.find(t => t.def.type === 'run-mapchest').def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; });
    assert.ok(at[0] < 110 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
  await put(page, 1600); await page.waitForTimeout(150); await route(page, 'map-r4', R4_BACK, '露台地面爬回去');
  assert.ok(await run(page, () => Math.abs(battleScene.hero.body.bottom - 250) < 8), '回到上層');
});

test('寶箱：走到前面按上拿得到；兩段路的支線獎勵要解開才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  const take = async (room, x, y) => { await jump(page, room); await put(page, x, y); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900); };
  await take('map-r1', 1470, 160); await take('map-r3', 820, 250);
  assert.deepEqual(await run(page, () => zoneWorld('pro-03').chests.filter(c => c.startsWith('map-r')).sort()), ['map-r1-chest', 'map-r3-chest']);
  await take('map-4', 1600, 470);
  assert.equal(await run(page, () => zoneWorld('pro-03').chests.includes('map-4-chest')), false);
  await solve(page, ['map-2', 'map-3', 'map-4']); await take('map-4', 1600, 470);
  assert.equal(await run(page, () => zoneWorld('pro-03').chests.includes('map-4-chest')), true);
});

test('掉坑與陷阱：每個坑都回得到石台上、只扣一點血、不會扣死', { timeout: 400000 }, async t => {
  const page = await open(t);
  for (const key of RUN) {
    await jump(page, key);
    for (const g of await run(page, () => battleScene.quest.data.gaps)) {
      const before = await run(page, () => { battleScene.hp = battleScene.maxhp; battleScene.invulnUntil = 0; return battleScene.maxhp; });
      await page.waitForTimeout(1000);
      /* 坑中間上方可能有屋脊，從坑裡面（地面以下）放下去 */
      await run(page, x => { const s = battleScene; s.hero.setPosition(x, GROUND_Y + 60); s.hero.setVelocity(0, 200); s.syncHeroBody(); s.quest.lastX = x; }, (g.from + g.to) / 2);
      await page.waitForFunction(() => { const s = battleScene; return s.hero.body.blocked.down && s.hero.body.bottom <= GROUND_Y + 2; }, null, { timeout: 10000 });
      const r = await run(page, () => ({ key: battleScene.quest.key, x: battleScene.hero.x, hp: battleScene.hp }));
      assert.equal(r.key, key); assert.ok(r.x < g.from || r.x > g.to, key + ' 回到坑外 ' + JSON.stringify([g, r]));
      assert.ok(r.hp >= before - Math.ceil(before * .08) && r.hp < before, key + ' 扣血 ' + r.hp + '/' + before);
    }
    await page.waitForTimeout(1000);
    await run(page, () => { const s = battleScene, g = s.quest.data.gaps[0], x = (g.from + g.to) / 2; s.hp = 1; s.invulnUntil = 0; s.hero.setPosition(x, GROUND_Y + 60); s.syncHeroBody(); });
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom <= GROUND_Y + 2, null, { timeout: 10000 });
    assert.deepEqual(await run(page, () => [battleScene.hp, battleScene.dead]), [1, false], key);
  }
});

test('怪分波出現：每間 10～20 隻；寶箱怪蹲在斷軌盡頭的高台，先下手識得破', { timeout: 240000 }, async t => {
  const page = await open(t, { foes: true });
  for (const key of RUN) {
    await jump(page, key);
    await run(page, () => { battleScene.invulnUntil = 1e12; });
    const waves = await run(page, () => battleScene.quest.data.things.find(t => t.type === 'run-course').waves);
    const total = waves.reduce((n, w) => n + w.mobs.length, 0);
    assert.ok(total >= 10 && total <= 20 && waves.length >= 3 && waves.length <= 4, key + ' ' + total + ' 隻 ' + waves.length + ' 波');
    const count = () => run(page, () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length);
    for (const w of waves) { await run(page, x => { const s = battleScene; s.hero.setPosition(x, 200); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, (w.zone[0] + w.zone[1]) / 2); await page.waitForTimeout(900); }
    assert.ok(await count() >= total - 2, key + ' 走過三段，怪都出來了 ' + await count() + '/' + total);
  }
  await jump(page, 'map-r2');
  await run(page, () => { battleScene.invulnUntil = 1e12; }); await put(page, 2450); await page.waitForTimeout(900);
  const find = () => run(page, () => { const m = battleScene.mobs.getChildren().find(m => m.getData('kind') === 'mimic'); return m && [m.more.awake === true, Math.round(m.x), Math.round(m.body.bottom)]; });
  const shut = await find();
  assert.ok(shut && !shut[0] && Math.abs(shut[2] - 250) < 12 && shut[1] > 2820 && shut[1] < 2960, '蹲在高台上裝睡 ' + shut);
});

test('存檔與密語：新房、新寶箱、敲開的牆帶得走；改版前的密語不會算成走過或開過', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const c = blankClass(), map = { here: 'map-2', safe: '', solved: ['map-2', 'map-web', 'map-wall'], keys: [], chests: ['map-c1', 'map-r2-chest', 'map-4-chest'], short: [], seen: ['map-1', 'map-2', 'map-r1', 'map-r2', 'map-r4'], log: {} };
    c.castle = { v: 1, zone: 'pro-03', room: 'map-2', entry: '', rest: null, echoes: [], rewards: [], zones: { 'pro-03': map } };
    S.cls = '112'; const out = encodePass({ job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } }), back = decodePass(out.code).c.castle.zones['pro-03'];
    return { solved: [...back.solved].sort(), chests: [...back.chests].sort(), seen: [...back.seen].sort(), lost: out.report };
  });
  assert.deepEqual(r, { solved: ['map-2', 'map-wall', 'map-web'], chests: ['map-4-chest', 'map-c1', 'map-r2-chest'], seen: ['map-1', 'map-2', 'map-r1', 'map-r2', 'map-r4'], lost: [] });
  /* v87 實際匯出的密語（地圖室進度） */
  const old = await run(page, code => { const w = decodePass(code).c.castle?.zones?.['pro-03']; return { had: !!w?.solved.includes('map-2'), seen: (w?.seen || []).filter(k => MAP_RUN.includes(k)), chests: (w?.chests || []).filter(k => MAP_RUN_CHESTS.includes(k)), walls: (w?.solved || []).filter(f => f === 'map-web' || f === 'map-wall') }; }, '64000-00000-00000-00000-00000-00000-00000-00000-00000-FR000-00G3G-01YA9');
  assert.deepEqual(old, { had: true, seen: [], chests: [], walls: [] });
});

const SHOTS = process.env.SHOTS;
test('截圖：每間三段 × 手機、iPad、電腦', { skip: !SHOTS, timeout: 600000 }, async t => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const spots = { 'map-r1': [[420], [1500], [2500]], 'map-r2': [[420], [1600], [2700]], 'map-r3': [[620, 160], [1200], [2500]], 'map-r4': [[2150], [1500, 250], [700, 250]] };
  for (const [name, view] of [['phone', { viewport: { width: 844, height: 390 }, touch: true }], ['ipad', { viewport: { width: 1180, height: 820 }, touch: true }], ['pc', {}]]) {
    const page = await open(t, { foes: true, ...view });
    for (const key of RUN) {
      await jump(page, key);
      for (const [i, [x, y]] of spots[key].entries()) {
        await run(page, () => { battleScene.invulnUntil = 1e12; });
        await put(page, x, y || 470); await page.waitForTimeout(1600);
        await page.screenshot({ path: path.join(SHOTS, name + '-' + key + '-' + (i + 1) + '.png') });
      }
    }
    await page.context().browser().close();
  }
});
