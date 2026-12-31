/* v95 第 1 章三關拆掉升降籠：每個新的上下口用真按鍵跳得上去、掉得下去（三職業、沒有道具、沒有二段跳），
   還沒解謎不會被關住，打通前的捷徑走不過去 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open: openBot, run, inRoom, jump, put, solve, JOBS } = require('./lib/run-bot-v94.cjs');
const ZONES3 = ['ch1-stack', 'ch1-frames', 'ch1-giant'];
const ALL = {
  'ch1-stack': ['stack-2', 'stack-3', 'stack-4', 'stack-5', 'stack-6', 'stack-7', 'stack-8', 'stack-title'],
  'ch1-frames': ['frames-2', 'frames-3', 'frames-4', 'frames-5', 'frames-ambush', 'frames-7', 'frames-8'],
  'ch1-giant': ['giant-2', 'giant-3', 'giant-4', 'giant-5', 'giant-ambush', 'giant-7', 'giant-8']
};

async function open(t, job = 'builder') {
  const page = await openBot(t, { job });
  await run(page, () => { Gates.data = { at: Date.now(), classes: { [S.cls || '112']: ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] }; Gates.partial = null; Gates.last = Date.now(); });
  return page;
}
const state = async (page, flags) => { for (const z of ZONES3) await solve(page, z, flags[z] || []); };
const enter = async (page, key, at = '') => { await jump(page, key, at); await run(page, () => { battleScene.invulnUntil = 1e12; }); };
const hero = page => run(page, () => ({ key: battleScene.quest.key, x: Math.round(battleScene.hero.x), y: Math.round(battleScene.hero.body.bottom) }));
const landed = page => page.waitForFunction(() => battleScene.hero.body.blocked.down || battleScene.hero.body.touching.down, null, { timeout: 8000 });
const settle = async (page, x, y = 470) => { await page.waitForTimeout(250); await put(page, x, y); await page.waitForTimeout(250); await landed(page); };

async function walk(page, x) {
  const h = await hero(page), dir = x > h.x ? 1 : -1, key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
  if (Math.abs(x - h.x) <= 8) return;
  await page.keyboard.down(key);
  try { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, dir], { polling: 'raf', timeout: 8000 }); } finally { await page.keyboard.up(key); }
}
/* 按著方向鍵走到換房（掉進缺口、走過邊緣） */
async function walkInto(page, dir, to, label) {
  const key = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  try { await inRoom(page, to); }
  catch (e) { assert.fail(label + ' 沒換到 ' + to + ' ' + JSON.stringify(await hero(page))); }
  finally { await page.keyboard.up(key); }
}
/* 跳上一階：往那邊按著方向跳，落在指定高度 */
async function hop(page, x, top, label) {
  const h = await hero(page), dir = x > h.x ? 1 : -1, arrow = Math.abs(x - h.x) > 10 ? (dir > 0 ? 'ArrowRight' : 'ArrowLeft') : null;
  await page.keyboard.down('Space');
  if (arrow) await page.keyboard.down(arrow);
  try {
    await page.waitForFunction(() => battleScene.hero.body.velocity.y < -20, null, { polling: 'raf', timeout: 4000 });
    if (arrow) { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, dir], { polling: 'raf', timeout: 4000 }); await page.keyboard.up(arrow); }
    await page.waitForFunction(() => battleScene.hero.body.velocity.y >= 0, null, { polling: 'raf', timeout: 4000 });
  } finally { await page.keyboard.up('Space'); if (arrow) await page.keyboard.up(arrow); }
  await landed(page);
  const at = await hero(page);
  assert.ok(Math.abs(at.y - top) <= 6, label + ' 跳不上 y' + top + '（停在 ' + JSON.stringify(at) + '）');
}
/* 在頂口正下方原地起跳 */
async function jumpOut(page, to, label) {
  await page.keyboard.down('Space');
  try { await inRoom(page, to); }
  catch (e) { assert.fail(label + ' 跳不進 ' + to + ' ' + JSON.stringify(await hero(page))); }
  finally { await page.keyboard.up('Space'); }
}
/* 抵達以後站著不動：不會自己又掉進別的缺口或走掉 */
async function stays(page, key, label) {
  await page.waitForTimeout(900);
  assert.equal((await hero(page)).key, key, label + ' 抵達後又被帶走');
}

/* 往上：[房, 起點, 一階一階的落點 [x, 高度], 起跳的 x, 到哪一房] */
const UP = {
  'stack-5→r1': ['stack-5', [1290, 470], [[1340, 380], [1400, 290], [1340, 200], [1390, 110]], 1390, 'stack-r1'],
  'r2→stack-6': ['stack-r2', [310, 470], [[310, 360], [235, 230]], 250, 'stack-6'],
  'r2→stack-8': ['stack-r2', [2780, 160], [], 2900, 'stack-8'],
  'stack-8→歇腳間': ['stack-8', [230, 470], [[240, 380], [390, 290], [310, 200], [390, 110]], 390, 'ch1-rest'],
  'frames-2→r1': ['frames-2', [1150, 470], [[1250, 360], [1210, 230]], 1180, 'frames-r1'],
  'frames-5→r1': ['frames-5', [255, 470], [[255, 360], [370, 230]], 380, 'frames-r1'],
  'r2→frames-8': ['frames-r2', [2540, 470], [[2540, 360], [2610, 230]], 2560, 'frames-8'],
  'giant-1→岔路廳': ['giant-1', [400, 470], [[400, 360], [290, 230]], 300, 'ch1-fork'],
  'r1→giant-2': ['giant-r1', [430, 470], [[430, 360], [320, 230]], 330, 'giant-2'],
  'r1→giant-5': ['giant-r1', [2620, 470], [[2620, 360], [2500, 230]], 2505, 'giant-5'],
  'r2→giant-6': ['giant-r2', [2700, 160], [], 2560, 'giant-6']
};
/* 往下：[房, 起點, 往哪邊走, 到哪一房] */
const DOWN = {
  'r1→stack-5': ['stack-r1', [340, 470], 'left', 'stack-5'],
  'stack-6→r2': ['stack-6', [1200, 220], 'right', 'stack-r2'],
  'stack-8→r2': ['stack-8', [1600, 470], 'right', 'stack-r2'],
  'r1→frames-2': ['frames-r1', [240, 160], 'left', 'frames-2'],
  'r1→frames-5': ['frames-r1', [2130, 470], 'right', 'frames-5'],
  'frames-8→r2': ['frames-8', [290, 470], 'left', 'frames-r2'],
  'giant-2→r1': ['giant-2', [1600, 470], 'right', 'giant-r1'],
  'giant-5→r1': ['giant-5', [250, 470], 'left', 'giant-r1'],
  'giant-6→r2': ['giant-6', [1240, 470], 'right', 'giant-r2'],
  '岔路廳→giant-1': ['ch1-fork', [1420, 470], 'right', 'giant-1']
};
async function goUp(page, name, { from = true } = {}) {
  const [room, start, hops, x, to] = UP[name];
  if (from) { await enter(page, room); await settle(page, ...start); }
  for (const [hx, top] of hops) await hop(page, hx, top, name);
  /* 已經站在頂口正下方就原地起跳：快轉時再挪幾步容易衝過頭、掉下最高那一階 */
  if (Math.abs((await hero(page)).x - x) > 50) await walk(page, x);
  if (to === 'ch1-rest') { /* 歇腳間是月光泉畫面，不是一般房間 */
    await page.keyboard.down('Space');
    try { await page.waitForFunction(() => battleScene?.quest?.constructor?.name === 'RestRoom', null, { timeout: 15000 }); } finally { await page.keyboard.up('Space'); }
    return;
  }
  await jumpOut(page, to, name); await stays(page, to, name);
}
async function goDown(page, name) {
  const [room, start, dir, to] = DOWN[name];
  await enter(page, room); await settle(page, ...start);
  await walkInto(page, dir, to, name); await stays(page, to, name);
}

test('資料：Castle.check() 為空；三關沒有任何升降籠', async t => {
  const page = await open(t);
  const r = await run(page, zones => ({ check: Castle.check(), rides: zones.flatMap(z => Object.entries(Castle.zone(z).openings).flatMap(([k, list]) => list.filter(o => o.pass === 'ride').map(o => k + '.' + o.id))) }), ZONES3);
  assert.deepEqual(r, { check: [], rides: [] });
});

for (const job of JOBS) test('每個上下口用真按鍵走得通（' + job + '）', { timeout: 600000 }, async t => {
  const page = await open(t, job);
  assert.equal(await run(page, () => airJumpUnlocked()), false);
  await state(page, { ...ALL, 'ch1-stack': [...ALL['ch1-stack'], 'stack-guard'] });
  for (const name of Object.keys(DOWN)) await t.test('掉下去 ' + name, () => goDown(page, name));
  for (const name of Object.keys(UP)) await t.test('跳上去 ' + name, () => goUp(page, name));
});

/* 環狀捷徑：[房, 起點, 往哪邊走, 到哪一房] */
const RING = [
  ['frames-r1', [2500, 470], 'right', 'frames-7'], ['frames-7', [420, 470], 'left', 'frames-r1'],
  ['giant-r1', [2700, 470], 'right', 'giant-7'], ['giant-7', [420, 470], 'left', 'giant-r1']
];
test('環狀捷徑：打通前兩頭是鐵柵；解開後走得過去、也走得回來', { timeout: 300000 }, async t => {
  const page = await open(t);
  await state(page, { 'ch1-frames': ['frames-2', 'frames-5'], 'ch1-giant': ['giant-2', 'giant-5'] });
  for (const [room, start, dir] of RING) {
    await enter(page, room); await settle(page, ...start);
    if (room === 'frames-7') continue; /* 第 7 房左邊隔著缺口，打通前走不到鐵柵（下面另外查鐵柵） */
    const key = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key); await page.waitForTimeout(1500); await page.keyboard.up(key);
    assert.equal((await hero(page)).key, room, room + ' 鐵柵沒擋住');
  }
  await enter(page, 'frames-7');
  assert.ok(await run(page, () => !!Passage.why(battleScene.quest, Castle.openings('frames-7').find(o => o.id === 'to-r1'))), '第 7 房的捷徑打通前要鎖著');
  await state(page, ALL);
  for (const [room, start, dir, to] of RING) {
    await enter(page, room); await settle(page, ...start);
    if (room === 'frames-7') { /* 往左走回去：跳過往斷頭路的缺口 */
      await page.keyboard.down('ArrowLeft');
      await page.waitForFunction(() => battleScene.hero.x <= 305, null, { polling: 'raf', timeout: 8000 });
      await page.keyboard.down('Space');
      try { await inRoom(page, to); } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft'); }
    } else await walkInto(page, dir, to, '捷徑 ' + room);
    await stays(page, to, '捷徑 ' + room);
  }
  assert.ok(await run(page, () => zoneWorld('ch1-frames').short.includes('trunk') && zoneWorld('ch1-giant').short.includes('trunk')), '走過捷徑照舊寫旗標');
});

test('還沒解謎不會被關住：掉下去的解謎房爬得回去、跳上來的跳得下去', { timeout: 400000 }, async t => {
  const page = await open(t);
  await state(page, {});
  await t.test('雙塔沒解：從斷橋掉下來，踩石台跳得回去', async () => { await goDown(page, 'r1→stack-5'); await goUp(page, 'stack-5→r1', { from: false }).catch(async () => goUp(page, 'stack-5→r1')); });
  await t.test('倒塔沒解：從肋骨長階跳上來，走回缺口掉得下去', async () => { await goUp(page, 'r2→stack-8'); await settle(page, 1600); await walkInto(page, 'right', 'stack-r2', '倒塔回程'); });
  await t.test('描述對不上沒解：從暗道掉下來，跳得回去', async () => { await goDown(page, 'r1→frames-5'); await goUp(page, 'frames-5→r1'); });
  await t.test('迴廊總圖沒解：從倒影展廳跳上來，掉得下去', async () => { await goUp(page, 'r2→frames-8'); await settle(page, 290); await walkInto(page, 'left', 'frames-r2', '迴廊回程'); });
  await t.test('退件沒解：從巨人腳下跳上來，掉得下去', async () => { await goUp(page, 'r1→giant-5'); await settle(page, 250); await walkInto(page, 'left', 'giant-r1', '退件回程'); });
});

test('還沒解開：往解謎房的缺口和倒著走的邊緣門都關著', { timeout: 300000 }, async t => {
  const page = await open(t);
  await state(page, {});
  const shut = [['stack-6', 'to-r2'], ['stack-8', 'short-fork'], ['stack-5', 'from-4'], ['frames-r1', 'to-frames2'], ['frames-r1', 'to-f7'], ['frames-2', 'to-r1'], ['frames-4', 'to-f3'], ['frames-5', 'to-f4'], ['frames-7', 'to-r1'], ['frames-8', 'to-f7'],
    ['giant-2', 'to-r1'], ['giant-r1', 'to-giant2'], ['giant-r1', 'to-g7'], ['giant-7', 'to-r1'], ['giant-8', 'to-7'], ['giant-5', 'to-4']];
  for (const [room, id] of shut) {
    await enter(page, room);
    assert.ok(await run(page, i => !!Passage.why(battleScene.quest, Castle.openings(battleScene.quest.key).find(o => o.id === i)), id), room + '.' + id + ' 應該關著');
  }
  /* 關著的缺口踩上去不會掉 */
  for (const [room, start, dir] of [['stack-6', [1210, 220], 'right'], ['frames-r1', [240, 160], 'left'], ['giant-2', [1600, 470], 'right']]) {
    await enter(page, room); await settle(page, ...start);
    const key = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key); await page.waitForTimeout(800); await page.keyboard.up(key);
    const at = await hero(page);
    assert.ok(at.key === room && at.y <= start[1] + 4, room + ' 關著的缺口掉下去了 ' + JSON.stringify(at));
  }
});

/* 第 6 房崖頂中間多了往肋骨長階的缺口（主線往下），支線第 7 房要跳過去 */
test('採石坑崖頂：三職業跳得過缺口走到第 7 房', { timeout: 300000 }, async t => {
  for (const job of JOBS) await t.test(job, async st => {
    const page = await open(st, job);
    await state(page, ALL);
    await enter(page, 'stack-6'); await run(page, () => { battleScene.quest.route.done = true; });
    await settle(page, 1110, 220);
    await page.keyboard.down('ArrowRight');
    try {
      await page.waitForFunction(() => battleScene.hero.x >= 1225, null, { polling: 'raf', timeout: 8000 });
      await page.keyboard.down('Space');
      await inRoom(page, 'stack-7');
    } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight'); }
  });
});

test('舊存檔停在拆掉的捷徑籠：落在左邊入口，不會卡在半空', { timeout: 120000 }, async t => {
  const page = await open(t);
  await state(page, ALL);
  for (const [room, entry] of [['frames-8', 'to-f7'], ['giant-8', 'to-7']]) {
    await enter(page, room, 'short-fork');
    const at = await run(page, () => ({ at: battleScene.quest.entry, key: battleScene.quest.key, down: battleScene.hero.body.blocked.down }));
    assert.equal(at.key, room); assert.ok(at.down, room + ' ' + entry + ' ' + JSON.stringify(at));
    await stays(page, room, '舊代號');
  }
});

test('每個入口代號進房（讀檔、重整、手機）都站得住，不會一進門就掉進缺口', { timeout: 500000 }, async t => {
  const page = await open(t);
  await state(page, { ...ALL, 'ch1-stack': [...ALL['ch1-stack'], 'stack-guard'] });
  const list = await run(page, zones => zones.flatMap(z => Object.entries(Castle.zone(z).openings).flatMap(([k, ops]) =>
    ZONES.rooms[k].arena ? [] : [[k, ''], ...ops.filter(o => !o.ability && o.kind !== 'door').map(o => [k, o.id])])), ZONES3);
  for (const viewport of [{ width: 1280, height: 720 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await run(page, mobile => { window.isDesktopReal ||= isDesktop; isDesktop = mobile ? () => false : window.isDesktopReal; }, viewport.width < 900);
    for (const [room, id] of list) {
      await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [room, id]);
      await page.waitForTimeout(1200);
      const at = await hero(page);
      assert.equal(at.key, room, room + ' 從 ' + (id || '預設入口') + '（' + viewport.width + '）進房就掉走了 ' + JSON.stringify(at));
    }
  }
});

