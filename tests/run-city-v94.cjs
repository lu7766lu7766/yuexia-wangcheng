/* v94 城門跑圖房（城外棧道、地下墓道、城牆屋脊、大鐘機房）：資料、走得通（三職、無道具）、支線、高處寶箱、掉坑回得來、分波、舊存檔與密語。
   設 SHOTS=資料夾 會存每間三種尺寸的截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const { installBot, RAMPART, RAMPART_UP, CATACOMB, CATACOMB_UP, ROOFTOPS, ROOFTOPS_UP, CLOCKHALL, CLOCKHALL_UP, moverX, spikesDone, SIDE } = require('./lib/run-city-bot.cjs');
const RUN = ['rampart', 'catacomb', 'rooftops', 'clockhall'];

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
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = !foes; pickJob(job); startGame();
  }, [job, foes]);
  await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await installBot(page);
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
const solve = (page, flags) => run(page, list => { const w = zoneWorld('pro-01'); w.solved = [...list]; delete w.puzzle; }, flags);
async function route(page, room, steps, label) {
  const r = await run(page, ([s, k]) => runSteps(s, k), [steps, room]);
  assert.ok(r.ok, label + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
  return r;
}
/* 邊緣：走過去；洞：按著方向掉下去 */
async function walkOut(page, dir, to) {
  await run(page, d => { bot[d] = true; }, dir);
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}
/* 真的跳一下：按住跳躍鍵、空中往 x 修方向，落在 top 那一階 */
async function hop(page, x, top) {
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  const from = await run(page, () => battleScene.hero.x), dir = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from), key = dir < 0 ? 'left' : 'right';
  await page.keyboard.down('Space');
  if (dir) { await run(page, k => { bot[k] = true; }, key); await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 8000 }); await run(page, () => stop()); }
  await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 })
    .catch(async () => { throw new Error(`跳不上 (${x},${top})：` + JSON.stringify(await run(page, () => [battleScene.quest.key, battleScene.hero.x, battleScene.hero.body.bottom]))); });
}

/* 主線用到的旗標：吊橋放下、三區第一間解開（第二間都不用解） */
const MAIN = ['bridge', 'tower1', 'water1', 'belfry1'];
/* [跑圖房, 從哪一房走進來, 路線, 走到哪一房] */
const MAINLINE = [['rampart', 'bridge', RAMPART, 'court'], ['catacomb', 'water1', CATACOMB, 'water3'], ['rooftops', 'tower1', ROOFTOPS, 'tower3'], ['clockhall', 'belfry1', CLOCKHALL, 'belfry3']];
const exitTo = async (page, room, from) => {
  const at = await run(page, ([r, f]) => Castle.openings(r).find(o => o.to === f), [room, from]);
  await jump(page, room, at.id);
};

test('資料：Castle.check() 為空；四間都接上、三個第二間改成支線', async t => {
  const page = await open(t);
  const r = await run(page, rooms => ({
    check: Castle.check(),
    built: rooms.filter(k => Castle.roomDef(k)?.built),
    to: rooms.map(k => Castle.openings(k).map(o => o.to).sort().join()),
    skip: ['bridge', 'court', 'tower1', 'water1', 'belfry1'].filter(k => Castle.openings(k).some(o => ['tower2', 'water2', 'belfry2'].includes(o.to)))
  }), RUN);
  assert.deepEqual(r, { check: [], built: RUN, to: ['bridge,court,outerwall,outerwall', 'water1,water2,water3', 'tower1,tower2,tower3', 'belfry1,belfry2,belfry3'], skip: [] });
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

for (const job of JOBS) test('主線走得通（' + job + '，無道具、不解第二間）：四間都走到下一區', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  await solve(page, MAIN);
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  for (const [room, from, steps, to] of MAINLINE) {
    await exitTo(page, room, from);
    await route(page, room, steps, room);
    await walkOut(page, 'right', to); /* v95 用走的接到尾房 */
  }
  assert.equal(await run(page, () => zoneWorld('pro-01').solved.some(f => ['tower2', 'water2', 'belfry2'].includes(f))), false);
});

test('支線：三間跑圖房跳石台上第二間，沒解開也從地板口掉得回來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, MAIN);
  for (const [room, branch] of [['catacomb', 'water2'], ['rooftops', 'tower2'], ['clockhall', 'belfry2']]) {
    await jump(page, room);
    const steps = SIDE[room];
    await put(page, steps[0][0] - 60); await page.waitForTimeout(200);
    for (const [x, y] of steps) await hop(page, x, y);
    await page.keyboard.down('Space'); try { await inRoom(page, branch); } finally { await page.keyboard.up('Space'); }
    await page.waitForTimeout(500);
    await walkOut(page, 'left', room);
    assert.equal(await run(page, () => zoneWorld('pro-01').solved.some(f => ['tower2', 'water2', 'belfry2'].includes(f))), false);
  }
});

for (const job of JOBS) test('上路（' + job + '）：四個高處寶箱不靠二段跳拿得到', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  for (const [room, x, y, steps] of [['rampart', 1080, 470, RAMPART_UP], ['catacomb', 980, 470, CATACOMB_UP], ['rooftops', 1765, 250, ROOFTOPS_UP], ['clockhall', 900, 470, CLOCKHALL_UP]]) {
    await jump(page, room); await put(page, x, y); await page.waitForTimeout(150); await route(page, room, steps, room + ' 上路');
    const at = await run(page, () => { const c = battleScene.quest.things.find(t => t.def.type === 'run-cache').def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; });
    assert.ok(at[0] < 110 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
});

test('寶箱：跑圖房的給鍛造碎片不給月光碎片；支線房的要解開才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  const before = await run(page, () => [S.loot.scraps, S.moonShards || 0]);
  await jump(page, 'rampart'); await put(page, 1740, 160); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-01').chests.includes('rampart-cache'), null, { timeout: 10000 });
  const after = await run(page, () => [S.loot.scraps, S.moonShards || 0]);
  assert.deepEqual(after, [before[0] + 4, before[1]]);
  await solve(page, ['bridge', 'tower1']);
  await jump(page, 'tower2'); await put(page, 390); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(700);
  assert.equal(await run(page, () => zoneWorld('pro-01').chests.includes('tower2-cache')), false);
  await solve(page, ['bridge', 'tower1', 'tower2']); await jump(page, 'tower2');
  await put(page, 390); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-01').chests.includes('tower2-cache'), null, { timeout: 10000 });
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

test('怪分波出現：每間 10～20 隻', { timeout: 240000 }, async t => {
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
});

test('舊存檔與密語：停在第二間的舊存檔讀得進來；舊旗標往返一致，新房和新寶箱列在帶不走', { timeout: 180000 }, async t => {
  const page = await open(t);
  for (const key of ['tower2', 'water2', 'belfry2', 'tower3', 'water3', 'belfry3']) { await jump(page, key); assert.equal(await run(page, () => battleScene.quest.key), key); }
  const r = await run(page, () => {
    const c = blankClass(), city = { here: 'tower2', safe: '', solved: ['bridge', 'tower1', 'tower2', 'water1'], keys: [], chests: ['tower-chest', 'rampart-cache', 'tower2-cache'], short: [], seen: ['bridge', 'court', 'tower2', 'rampart', 'rooftops'], log: {} };
    c.castle = { v: 1, zone: 'pro-01', room: 'tower2', entry: '', rest: null, echoes: [], rewards: [], zones: { 'pro-01': city } };
    S.cls = '112'; const state = { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } };
    const out = encodePass(state), back = decodePass(out.code).c.castle.zones['pro-01'];
    return { solved: [...back.solved].sort(), chests: back.chests, seen: [...back.seen].sort(), report: JSON.stringify(out) };
  });
  assert.deepEqual(r.solved, ['bridge', 'tower1', 'tower2', 'water1']);
  assert.deepEqual(r.chests, ['tower-chest']);
  assert.deepEqual(r.seen, ['bridge', 'court', 'tower2']);
  assert.match(r.report, /城門跑圖房走過的紀錄和新寶箱/);
});

test('存檔：新房與新寶箱自動、手動存檔都記得；舊密語讀進來不會算成走過或開過', { timeout: 180000 }, async t => {
  let page = await open(t);
  await jump(page, 'rampart');
  await run(page, () => { zoneWorld('pro-01').chests.push('rampart-cache'); save(true); saveToSlot(0); flushAuto(); });
  const has = () => run(page, () => { const w = zoneWorld('pro-01'); return [w.seen.includes('rampart'), w.chests.includes('rampart-cache')]; });
  for (const how of ['自動', '手動']) {
    /* 開新分頁（同一台裝置）：同分頁重新整理會直接接回遊戲，看不到主選單 */
    const ctx = page.context(); await page.close({ runBeforeUnload: true }); page = await ctx.newPage(); page.on('dialog', d => d.accept());
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    if (how === '自動') await page.click('#btnContinue'); else await run(page, () => loadFromSlot(0));
    await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
    assert.deepEqual(await has(), [true, true], how);
  }
  /* v87 實際匯出的密語（城門整區進度全滿）：新房、新寶箱都不能因此算數 */
  const old = await run(page, code => { const w = decodePass(code).c.castle?.zones?.['pro-01']; return { had: !!w?.solved.includes('bridge') && w.chests.length > 0, seen: (w?.seen || []).filter(k => CITY_RUN.includes(k)), chests: (w?.chests || []).filter(k => CITY_CHESTS.includes(k)) }; }, '64000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-01S9V');
  assert.deepEqual(old, { had: true, seen: [], chests: [] });
});

const SHOTS = process.env.SHOTS;
test('截圖：每間三段 × 手機、iPad、電腦', { skip: !SHOTS, timeout: 600000 }, async t => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const spots = { rampart: [[420], [1150], [2000]], catacomb: [[480], [1100], [2700]], rooftops: [[420], [1700, 250], [2600]], clockhall: [[500], [1250], [2600]] };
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
