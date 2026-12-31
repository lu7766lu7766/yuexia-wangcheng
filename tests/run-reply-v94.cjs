/* v94 回信室跑圖房：資料、跳得到、跑圖路線與支線路線（三職、無道具）、密境、寶箱、掉坑、怪、舊存檔。playwright */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, fresh, run, inRoom, jump, put, solve, route, walkOut, rideOn, jumpUp, unreachable, pits, waves, JOBS } = require('./lib/run-bot-v94.cjs');
const RUN = ['reply-r1', 'reply-r2', 'reply-r3', 'reply-r4'];

const left = (jumpAt, until) => ({ jump: jumpAt, dir: 'left', until });
const right = (jumpAt, until) => ({ jump: jumpAt, until });
const shelves = [right(735, 840), right(875, 990), right(1035, 1180)];
const R1_CAGE = [...shelves, right(1245, 1390), right(1425, 1560), right(1608, 1740), { to: 2028 }];
const R1_GROUND = [...shelves, { to: 2500 }]; /* 過了最高那座之後一路往右走，一階一階掉下去就到地面 */
const R2 = [{ to: 500 }, { wait: fresh('ferryA', "q.thing('ferryA').ledge.x1<601") }, right(545, 660),
  { wait: "q.thing('ferryA').ledge.x1>815&&q.thing('ferryB').ledge.x1<985" }, right(905, 1040),
  { wait: "q.thing('ferryB').ledge.x1>1145" }, right(1245, 1400), { to: 1640 },
  { wait: fresh('ferryC', "q.thing('ferryC').ledge.x1<1721") }, right(1665, 1780), { wait: "q.thing('ferryC').ledge.x1>2075" }, right(2180, 2350), { to: 2648 }];
const R2_UP = [right(370, 470), right(505, 660), { wait: fresh('lift', "q.thing('lift').ledge.top>249") }, right(708, 900),
  { wait: "q.thing('lift').ledge.top<151" }, right(935, 1130)];
const R3 = [left(2285, 2090), left(1545, 1330), left(965, 750), { to: 422 }];
const R3_UP = [left(1902, 1810), left(1750, 1650)];
const R4 = [left(2075, 1900), left(1775, 1580), left(1455, 1260), { to: 1070 }, { wait: 's.hero.body.blocked.down' }, { blade: 'blade1', dir: 'left', until: 580 },
  { blade: 'blade2', dir: 'left', until: 140 }, { to: 125 }];
const R4_UP = [{ blade: 'blade2', until: 560 }, { blade: 'blade1', until: 1040 }, right(1090, 1200), right(1300, 1500), right(1620, 1840), right(1940, 2150)];

test('資料：Castle.check() 為空；四間跑圖房登記好', async t => {
  const page = await open(t);
  const r = await run(page, rooms => ({
    check: Castle.check(), built: rooms.filter(k => Castle.roomDef(k)?.built),
    cells: rooms.map(k => !!Castle.zone('pro-05').rooms[k]?.grid),
    blocked: Castle.openings('reply-2').find(o => o.id === 'to-reply3').to + ' ' + Castle.openings('reply-3').find(o => o.id === 'to-reply2').to
  }), RUN);
  assert.deepEqual(r, { check: [], built: RUN, cells: [true, true, true, true], blocked: 'reply-r1 reply-r1' });
});

test('跳得到：每間從兩端的地面，水平 ≤190、往上 ≤118 走得到每一塊地與石台', async t => {
  const page = await open(t);
  assert.deepEqual(await unreachable(page, RUN), []);
});

for (const job of JOBS) test('跑圖路線走到守衛房（' + job + '，無道具、不解 3／4／7）', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  await solve(page, 'pro-05', ['reply-2', 'reply-5', 'reply-ambush', 'reply-8']);
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await jump(page, 'reply-2', 'to-reply1');
  const two = await run(page, () => battleScene.quest.data.width);
  await put(page, two - 90); await walkOut(page, 'right', 'reply-r1');
  await route(page, 'reply-r1', R1_CAGE, '藏書高塔到升降籠'); await inRoom(page, 'reply-r2');
  await route(page, 'reply-r2', R2, '墨河渡橋'); await inRoom(page, 'reply-5');
  await put(page, 90); await walkOut(page, 'left', 'reply-6');
  await rideOn(page, 990, 'reply-r3');
  await route(page, 'reply-r3', R3, '飛頁長廊'); await inRoom(page, 'reply-8');
  assert.equal(await run(page, () => zoneWorld('pro-05').solved.some(f => ['reply-3', 'reply-4', 'reply-7'].includes(f))), false);
});

for (const job of JOBS) test('支線路線（' + job + '）：藏書高塔走地面→忘了關', { timeout: 180000 }, async t => {
  const page = await open(t, { job });
  await solve(page, 'pro-05', ['reply-2']);
  await jump(page, 'reply-r1', 'to-2');
  await route(page, 'reply-r1', R1_GROUND, '藏書高塔地面'); await walkOut(page, 'right', 'reply-3');
});

test('高處寶箱：三間不靠二段跳拿得到', { timeout: 240000 }, async t => {
  const page = await open(t);
  for (const [room, entry, x, steps, chest] of [['reply-r1', 'to-2', null, [...R1_CAGE.slice(0, -1), { to: 1880 }], 'reply-r1-chest'],
    ['reply-r2', 'to-r1', 320, [...R2_UP, { to: 1140 }], 'reply-r2-chest'], ['reply-r3', 'to-reply6', 1960, R3_UP, 'reply-r3-chest']]) {
    await jump(page, room, entry); if (x !== null) await put(page, x);
    await route(page, room, steps, room + ' 上路');
    const at = await run(page, id => { const c = battleScene.quest.things.find(t => t.def.id === id).def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; }, chest);
    assert.ok(at[0] < 110 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
});

test('塔頂簷道密境：裂牆打三下進得去、走到底、爬回頂口出得來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await jump(page, 'reply-r3', 'to-reply8'); await put(page, 320);
  await run(page, () => { bot.left = true; }); await page.waitForTimeout(600); await run(page, () => stop());
  assert.equal(await run(page, () => battleScene.quest.key), 'reply-r3', '牆沒打破過不去');
  for (let i = 0; i < 8 && !(await run(page, () => battleScene.quest.done('reply-wall'))); i++) { await page.keyboard.press('KeyZ'); await page.waitForTimeout(450); }
  assert.equal(await run(page, () => battleScene.quest.done('reply-wall')), true);
  await walkOut(page, 'left', 'reply-r4');
  await route(page, 'reply-r4', R4, '塔頂簷道');
  await route(page, 'reply-r4', R4_UP, '爬回去'); await put(page, 2180, 140); await jumpUp(page, 'reply-r3');
});

test('掉坑：每個坑都回得到坑外、只扣一點血、不會扣死', { timeout: 300000 }, async t => {
  const page = await open(t);
  await pits(page, RUN);
});

test('怪分波出現：每間 5～8 隻、先單獨一隻', { timeout: 180000 }, async t => {
  const page = await open(t, { foes: true });
  assert.deepEqual(await waves(page, RUN), { 'reply-r1': 7, 'reply-r2': 7, 'reply-r3': 7, 'reply-r4': 7 });
});

test('支線門口的寶箱要解開第 4 房才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'reply-4');
  const opened = () => run(page, () => zoneWorld('pro-05').chests.includes('reply-4-chest'));
  await put(page, 430); await page.waitForTimeout(400); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900);
  assert.equal(await opened(), false);
  await solve(page, 'pro-05', ['reply-2', 'reply-3', 'reply-4']); await jump(page, 'reply-4', 'to-reply3');
  await put(page, 430); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-05').chests.includes('reply-4-chest'), null, { timeout: 10000 });
});

test('密語：新房、裂牆、新寶箱往返一致；只點亮過回信室的密語不會多出新寶箱', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const zone = () => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {} });
    const make = (lit, z) => {
      const c = blankClass(); c.lit = lit;
      c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: { zone: 'pro-01', room: 'court', id: 'court-rest' }, echoes: [], rewards: [], zones: z ? { 'pro-05': z } : {} };
      return decodePass(encodePass({ job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } }).code).c.castle.zones['pro-05'];
    };
    const z = zone();
    z.solved = ['reply-2', 'reply-wall']; z.chests = ['reply-r1-chest', 'reply-r4-chest', 'reply-4-chest']; z.seen = ['reply-r1', 'reply-r4'];
    const back = make(['pro-01'], z), lit = make(['pro-01', 'pro-05']);
    return { solved: [...back.solved].sort(), chests: [...back.chests].sort(), seen: [...back.seen].sort(),
      lit: [lit.solved.includes('reply-8'), lit.solved.includes('reply-wall'), lit.chests.filter(c => !/^reply-c[123]$/.test(c))] };
  });
  assert.deepEqual(r, { solved: ['reply-2', 'reply-wall'], chests: ['reply-4-chest', 'reply-r1-chest', 'reply-r4-chest'], seen: ['reply-r1', 'reply-r4'], lit: [true, false, []] });
});
