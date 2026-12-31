/* v94 分揀室跑圖房：資料、跳得到、跑圖路線與支線路線（三職、無道具）、密境、寶箱、掉坑、怪、舊存檔。playwright */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, fresh, run, inRoom, jump, put, solve, route, walkOut, jumpUp, unreachable, pits, waves, JOBS } = require('./lib/run-bot-v94.cjs');
const RUN = ['sort-r1', 'sort-r2', 'sort-r3', 'sort-r4'];

const left = (jumpAt, until) => ({ jump: jumpAt, dir: 'left', until });
const gear = [{ to: 2100 }, { wait: fresh('gear', "q.thing('gear').ledge.top>469") }, { to: 1945 }, { wait: "q.thing('gear').ledge.top<161" }, left(1850, 1720)];
/* v95 沒有升降籠：走到天花板缺口正下方起跳（jumpUp） */
const R1_UP = [...gear, left(1610, 1480), left(1410, 1290), left(1162, 1040), { to: 872 }];
const R1_GROUND = [...gear, { to: 1150 }, left(765, 580), { to: 110 }];
const go = id => ({ wait: fresh(id, `!q.thing('${id}').out`) });
const R2 = [{ to: 2150 }, go('j1'), { to: 1945 }, go('j2'), { to: 1660 }, go('j3'), { to: 1440 }, left(1365, 1150),
  { to: 1040 }, go('w1'), { to: 855 }, go('w2'), { to: 680 }, go('w3'), { to: 180 }];
const R2_UP = [left(2285, 2200), left(2165, 2010), go('u1'), left(1945, 1780), left(1675, 1500), left(1415, 1200)];
/* v95 照大地圖左右翻面：路線用原本的數字寫，再照房寬翻過去（跟 run-parts.js 的 mirrorRoom 同一條算式） */
const right = (jumpAt, until) => ({ jump: jumpAt, until });
const mirror = (W, list) => list.map(s => s.to !== undefined ? { to: W - s.to }
  : s.jump !== undefined ? { jump: W - s.jump, dir: s.dir === 'left' ? 'right' : 'left', ...(s.until === undefined ? {} : { until: W - s.until }) }
  : s.blade ? { ...s, dir: s.dir === 'left' ? 'right' : 'left', until: W - s.until } : s);
const R3 = mirror(3200, [{ to: 2440 }, left(2435, 2320), left(2262, 2130), left(2072, 1850), { to: 1520 }, left(1515, 1390), left(1332, 1200), left(1142, 940), { to: 430 }]);
const R3_UP = mirror(3200, [left(1866, 1800), left(1742, 1640)]);
/* 廢信坑右邊三階、廢件輸送道右端三階 */
const PIT_UP = [right(810, 940), left(910, 740), right(780, 920)];
const TABLE_UP = [left(2780, 2775), left(2740, 2600), right(2635, 2770), { to: 2780 }];
const R4 = mirror(2400, [left(2075, 1900), left(1815, 1620), { to: 1440 }, { wait: 's.hero.body.blocked.down' }, { blade: 'blade1', dir: 'left', until: 955 }, left(935, 740),
  { blade: 'blade2', dir: 'left', until: 260 }, { to: 160 }]);
/* 等擺錘盪到遠端再迎上去：抵達點換到邊緣入口後，剛好會在它折返時起跳 */
for (const [id, x] of [['blade1', 1375], ['blade2', 2045]]) R4.splice(R4.findIndex(s => s.blade === id), 0, { wait: `q.thing('${id}').tip.x > ${x}` });
const R4_UP = mirror(2400, [{ jump: 1462, until: 1590 }, { jump: 1645, until: 1860 }, { jump: 1925, until: 2150 }]);

test('資料：Castle.check() 為空；四間跑圖房登記好；主線跑圖房比必解謎題多', async t => {
  const page = await open(t);
  const r = await run(page, rooms => ({
    check: Castle.check(), built: rooms.filter(k => Castle.roomDef(k)?.built),
    cells: rooms.map(k => !!Castle.zone('pro-04').rooms[k]?.grid),
    blocked: Castle.openings('sort-2').find(o => o.id === 'to-3').to + ' ' + Castle.openings('sort-3').find(o => o.id === 'to-2').to
  }), RUN);
  assert.deepEqual(r, { check: [], built: RUN, cells: [true, true, true, true], blocked: 'sort-r1 sort-r1' });
});

test('跳得到：每間從兩端的地面，水平 ≤190、往上 ≤118 走得到每一塊地與石台', async t => {
  const page = await open(t);
  assert.deepEqual(await unreachable(page, RUN), []);
});

for (const job of JOBS) test('跑圖路線走到守衛房（' + job + '，無道具、不解 3／4／7）', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  await solve(page, 'pro-04', ['sort-2', 'sort-5', 'sort-ambush', 'sort-8']);
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await jump(page, 'sort-1'); await put(page, 90); await walkOut(page, 'left', 'sort-2');
  await put(page, 90); await walkOut(page, 'left', 'sort-r1');
  await route(page, 'sort-r1', R1_UP, '齒輪大廳到天花板缺口'); await jumpUp(page, 'sort-r2');
  await route(page, 'sort-r2', R2, '蒸汽長廊'); await walkOut(page, 'left', 'sort-5');
  await put(page, 90); await walkOut(page, 'left', 'sort-6');
  await put(page, 780); await route(page, 'sort-6', PIT_UP, '廢信坑石台'); await jumpUp(page, 'sort-r3');
  await route(page, 'sort-r3', [...R3, ...TABLE_UP], '廢件輸送道'); await jumpUp(page, 'sort-8');
  const width = await run(page, () => battleScene.quest.data.width);
  await put(page, width - 90); await walkOut(page, 'right', 'sort-9');
  assert.equal(await run(page, () => zoneWorld('pro-04').solved.some(f => ['sort-3', 'sort-4', 'sort-7'].includes(f))), false);
});

for (const job of JOBS) test('支線路線（' + job + '）：齒輪大廳走地面→3→4→5', { timeout: 180000 }, async t => {
  const page = await open(t, { job });
  await solve(page, 'pro-04', ['sort-2', 'sort-3', 'sort-4']);
  await jump(page, 'sort-r1', 'to-2');
  await route(page, 'sort-r1', R1_GROUND, '齒輪大廳地面'); await walkOut(page, 'left', 'sort-3');
  await put(page, 90); await walkOut(page, 'left', 'sort-4');
  await put(page, 90); await walkOut(page, 'left', 'sort-5');
});

test('高處寶箱：三間不靠二段跳拿得到', { timeout: 240000 }, async t => {
  const page = await open(t);
  for (const [room, entry, x, steps, chest] of [['sort-r1', 'to-2', null, R1_UP.slice(0, -1), 'sort-r1-chest'],
    ['sort-r2', 'to-r1', 2300, R2_UP, 'sort-r2-chest'], ['sort-r3', 'to-sort6', 1320, R3_UP, 'sort-r3-chest']]) {
    await jump(page, room, entry); if (x !== null) await put(page, x);
    if (room === 'sort-r1') await route(page, room, [...gear, left(1610, 1480), left(1410, 1260)], room + ' 上路');
    else await route(page, room, steps, room + ' 上路');
    const at = await run(page, id => { const c = battleScene.quest.things.find(t => t.def.id === id).def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; }, chest);
    assert.ok(at[0] < 110 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
});

test('鐘擺天井密境：裂牆打三下進得去、走到底、爬回頂口出得來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await jump(page, 'sort-r3', 'to-sort8'); await put(page, 2880);
  await run(page, () => { bot.right = true; }); await page.waitForTimeout(600); await run(page, () => stop());
  assert.equal(await run(page, () => battleScene.quest.key), 'sort-r3', '牆沒打破過不去');
  for (let i = 0; i < 8 && !(await run(page, () => battleScene.quest.done('sort-wall'))); i++) { await page.keyboard.press('KeyZ'); await page.waitForTimeout(450); }
  assert.equal(await run(page, () => battleScene.quest.done('sort-wall')), true);
  /* v95 裂牆後面是左右走的邊：走出右邊就是鐘擺天井的高台 */
  await walkOut(page, 'right', 'sort-r4');
  await route(page, 'sort-r4', R4, '鐘擺天井');
  await put(page, 960); await route(page, 'sort-r4', R4_UP, '爬回去'); await walkOut(page, 'left', 'sort-r3');
  await page.waitForTimeout(1500);
  assert.deepEqual(await run(page, () => [battleScene.quest.key, battleScene.hero.x < 3200 - 185, battleScene.hero.body.blocked.down]), ['sort-r3', false, true], '回到輸送道右端，站得住，不會又走回天井');
});

test('蒸汽浪：剛停的那一刻起一路往左走，三道都過得去', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'sort-r2', 'to-r1'); await put(page, 1010);
  await route(page, 'sort-r2', [go('w1'), { to: 500 }], '蒸汽浪');
});

test('輸送帶：站著不動會被帶著走', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'sort-r3', 'to-sort6'); await put(page, 340);
  await page.waitForTimeout(1200);
  assert.ok(await run(page, () => battleScene.hero.x) > 410, '被往右帶');
});

test('掉坑：每個坑都回得到坑外、只扣一點血、不會扣死', { timeout: 300000 }, async t => {
  const page = await open(t);
  await pits(page, RUN);
});

test('怪分波出現：每間 10～20 隻、先單獨一隻', { timeout: 180000 }, async t => {
  const page = await open(t, { foes: true });
  assert.deepEqual(await waves(page, RUN), { 'sort-r1': 15, 'sort-r2': 16, 'sort-r3': 16, 'sort-r4': 13 });
});

test('支線門口的寶箱要解開第 4 房才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'sort-4');
  const opened = () => run(page, () => zoneWorld('pro-04').chests.includes('sort-4-chest'));
  await put(page, 985); await page.waitForTimeout(400); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900);
  assert.equal(await opened(), false);
  await solve(page, 'pro-04', ['sort-2', 'sort-3', 'sort-4']); await jump(page, 'sort-4', 'to-3');
  await put(page, 985); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-04').chests.includes('sort-4-chest'), null, { timeout: 10000 });
});

test('密語：新房、裂牆、新寶箱往返一致；只點亮過分揀室的密語不會多出新寶箱', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const zone = () => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {} });
    const make = (lit, z) => {
      const c = blankClass(); c.lit = lit;
      c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: { zone: 'pro-01', room: 'court', id: 'court-rest' }, echoes: [], rewards: [], zones: z ? { 'pro-04': z } : {} };
      return decodePass(encodePass({ job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } }).code).c.castle.zones['pro-04'];
    };
    const z = zone();
    z.solved = ['sort-2', 'sort-wall']; z.chests = ['sort-r1-chest', 'sort-r4-chest', 'sort-4-chest']; z.seen = ['sort-r1', 'sort-r4'];
    const back = make(['pro-01'], z), lit = make(['pro-01', 'pro-04']);
    return { solved: [...back.solved].sort(), chests: [...back.chests].sort(), seen: [...back.seen].sort(),
      lit: [lit.solved.includes('sort-8'), lit.solved.includes('sort-wall'), lit.chests.filter(c => c !== 'sort-vent-chest')] };
  });
  assert.deepEqual(r, { solved: ['sort-2', 'sort-wall'], chests: ['sort-4-chest', 'sort-r1-chest', 'sort-r4-chest'], seen: ['sort-r1', 'sort-r4'], lit: [true, false, []] });
});
