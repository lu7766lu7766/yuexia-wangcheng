/* v95 分揀室、回信室拆掉電梯：每個新的上下口都用真按鍵走一遍（方向鍵、跳、按上），
   並確認沒解謎、沒拉開關時不會誤掉，也不會被關住。SR_SHOTS=資料夾 會順便拍圖。 */
const test = require('node:test'), assert = require('node:assert/strict');
const { open, run, inRoom, solve } = require('./lib/run-bot-v94.cjs');
const { where, walk, hop, stays, climb, drop, press, shot, at } = require('./lib/walk-keys-v95.cjs');

const flags = async (page, sort, reply) => { await solve(page, 'pro-04', sort); await solve(page, 'pro-05', reply); };
const why = (page, room, id) => run(page, ([r, i]) => { const q = battleScene.quest; return Passage.blocker(r, Castle.openings(r).find(o => o.id === i), q.key === r ? q : null) }, [room, id]);

test('資料：分揀室、回信室沒有升降籠，缺口互相接得上', async t => {
  const page = await open(t);
  const r = await run(page, () => ({
    ride: ['pro-04', 'pro-05'].flatMap(z => Object.keys(Castle.zone(z).rooms).flatMap(k => Castle.openings(k).filter(o => o.pass === 'ride').map(o => k + '.' + o.id))),
    check: Castle.check(),
    pending: Castle.pending
  }));
  assert.deepEqual(r.ride, []);
  assert.deepEqual(r.check, []);
  assert.deepEqual(r.pending, []);
});

/* 每一條上下口：從下面跳上去，再從上面掉回來（單向的另外列） */
const SORT = ['sort-ambush'], WALL = ['sort-wall'], REPLY = ['reply-2', 'reply-3', 'reply-ambush'];
const PAIRS = {
  'sort-r1↔r2': async page => {
    await at(page, 'sort-r1', 1035);
    await shot(page, 'sort-r1-steps');
    await climb(page, { steps: [[1035, 360], [1050, 250], [960, 140]], hole: 870, to: 'sort-r2' }, '大齒輪台→蒸汽長廊');
    await shot(page, 'sort-r2-arrive');
    await drop(page, 2480, 'sort-r1', '蒸汽長廊→大齒輪台');
  },
  'sort-6↔r3': async page => {
    await at(page, 'sort-6', 790);
    await shot(page, 'sort-6-steps');
    await climb(page, { steps: [[940, 360], [730, 250], [920, 140]], hole: 925, to: 'sort-r3' }, '廢信坑→廢件輸送道');
    await shot(page, 'sort-r3-arrive');
    await drop(page, 140, 'sort-6', '廢件輸送道→廢信坑');
  },
  'sort-r3→8': async page => {
    await at(page, 'sort-r3', 2640);
    await shot(page, 'sort-r3-steps');
    await climb(page, { steps: [[2780, 360], [2580, 250], [2780, 140]], hole: 2780, to: 'sort-8' }, '廢件輸送道→總分揀台');
    await shot(page, 'sort-8-arrive');
    /* 鐵柵蓋著：走回那個位置不會掉回去；什麼都沒解也能往左走出去 */
    await walk(page, 160); await page.waitForTimeout(500);
    assert.equal((await where(page)).room, 'sort-8');
    await walk(page, 20); await inRoom(page, 'sort-7');
  },
  'sort-r2→5': async page => {
    await at(page, 'sort-r2', 300);
    await shot(page, 'sort-r2-end');
    await drop(page, 110, 'sort-5', '蒸汽長廊→停擺的機器');
    await shot(page, 'sort-5-arrive');
    /* sort-5 沒解也能往右走回去 */
    const w = await run(page, () => ZONES.rooms['sort-5'].width || Castle.roomDef('sort-5').width);
    await walk(page, w - 8, 4); await inRoom(page, 'sort-4');
  },
  /* v95 左右走的邊：裂牆破了以後走出去、走回來；掉到地面的人也跳得回高台 */
  'sort-r3↔r4': async page => {
    await at(page, 'sort-r3', 2880);
    await walk(page, 3195, 4); await stays(page, 'sort-r4', '廢件輸送道→鐘擺天井');
    await shot(page, 'sort-r4-arrive');
    await walk(page, 960);
    /* 一階一階：走到那一階的邊緣再跳下一階（地面 → 360 → 250 → 140） */
    await hop(page, [810, 360]); await walk(page, 755, 6);
    await hop(page, [570, 250]); await walk(page, 475, 6);
    await hop(page, [320, 140]);
    await walk(page, 5, 4); await stays(page, 'sort-r3', '鐘擺天井→廢件輸送道');
  },
  'reply-r3↔r4': async page => {
    await at(page, 'reply-r3', 320);
    await walk(page, 5, 4); await stays(page, 'reply-r4', '飛頁長廊→塔頂簷道');
    await shot(page, 'reply-r4-arrive');
    await walk(page, 1270);
    await hop(page, [1280, 360]); await walk(page, 1305, 6);
    await hop(page, [1480, 250]); await walk(page, 1620, 6);
    await hop(page, [1800, 250]); await walk(page, 1930, 6);
    await hop(page, [2100, 140]);
    await walk(page, 2395, 4); await stays(page, 'reply-r3', '塔頂簷道→飛頁長廊');
  },
  'reply-3↔4': async page => {
    await at(page, 'reply-3', 1050, 470, 'to-reply2');
    await shot(page, 'reply-3-steps');
    await climb(page, { steps: [[1050, 360], [1020, 250], [890, 140]], hole: 830, to: 'reply-4' }, '忘了關→門中門');
    await shot(page, 'reply-4-arrive');
    /* 地板蓋還蓋著：走過去不會掉 */
    await walk(page, 1000); await walk(page, 880); await page.waitForTimeout(400);
    assert.equal((await where(page)).room, 'reply-4', '蓋著的地板口不可以掉下去');
    await walk(page, 1080, 8); await press(page);
    await shot(page, 'reply-4-hatch');
    await drop(page, 915, 'reply-3', '門中門→忘了關');
    await shot(page, 'reply-3-back');
  },
  'reply-r1↔r2': async page => {
    await at(page, 'reply-r1', 1800, 160);
    await shot(page, 'reply-r1-steps');
    await walk(page, 1875, 8);
    await climb(page, { steps: [[1990, 140]], hole: 2020, to: 'reply-r2' }, '藏書高塔→墨河渡橋');
    await shot(page, 'reply-r2-arrive');
    await drop(page, 120, 'reply-r1', '墨河渡橋→藏書高塔');
  },
  'reply-r2↔5': async page => {
    await at(page, 'reply-r2', 2500);
    await shot(page, 'reply-r2-steps');
    await climb(page, { steps: [[2500, 360], [2700, 250], [2500, 140]], hole: 2500, to: 'reply-5' }, '墨河渡橋→兩扇月門');
    await shot(page, 'reply-5-arrive');
    /* 兩扇月門沒解：拉開地板蓋就能原路回去 */
    await walk(page, 750); await page.waitForTimeout(400);
    assert.equal((await where(page)).room, 'reply-5', '蓋著的地板口不可以掉下去');
    assert.ok(await why(page, 'reply-5', 'to-reply4'), '忘了關沒解時不可以走進門中門');
    await walk(page, 520, 8); await press(page);
    await shot(page, 'reply-5-hatch');
    await drop(page, 750, 'reply-r2', '兩扇月門→墨河渡橋');
  },
  'reply-6↔r3': async page => {
    await at(page, 'reply-6', 840, 470, 'to-reply5');
    await shot(page, 'reply-6-steps');
    await climb(page, { steps: [[840, 360], [1045, 250], [840, 140]], hole: 835, to: 'reply-r3' }, '墨水庫→飛頁長廊');
    await shot(page, 'reply-r3-arrive');
    await drop(page, 3060, 'reply-6', '飛頁長廊→墨水庫');
  },
  'reply-r3 絞盤→6→7→8 繞路': async page => {
    /* 牆沒破：絞盤拉不動，走過去不會掉 */
    await at(page, 'reply-r3', 700);
    await walk(page, 530, 8); await press(page);
    await walk(page, 300); await page.waitForTimeout(300);
    assert.equal((await where(page)).room, 'reply-r3', '裂牆沒破時地板口要蓋著');
    await run(page, () => zoneWorld('pro-05').solved.push('reply-wall'));
    await walk(page, 530, 8); await press(page);
    await shot(page, 'reply-r3-winch');
    await drop(page, 420, 'reply-6', '飛頁長廊絞盤口→墨水庫');
    await shot(page, 'reply-6-bypass');
    /* 不會二段跳也上得去 */
    await walk(page, 520);
    await climb(page, { steps: [[460, 370], [300, 275], [240, 165]], hole: 240, to: 'reply-7' }, '墨水庫→雙層交錯（繞路）');
    await shot(page, 'reply-7-bypass');
    await walk(page, 1655, 3); await inRoom(page, 'reply-8');
    assert.ok(await run(page, () => !zoneWorld('pro-05').solved.includes('reply-7')), '繞路不可以替玩家記成解過第 7 房');
  },
  'reply-8→5 捷徑': async page => {
    await at(page, 'reply-8', 1700, 470, 'to-reply7');
    await shot(page, 'reply-8-open');
    await drop(page, 1800, 'reply-5', '失控長廊→兩扇月門');
    await shot(page, 'reply-5-short');
    assert.ok(await run(page, () => zoneWorld('pro-05').solved.includes('reply-short') && zoneWorld('pro-05').short.includes('trunk')), '捷徑旗標要照舊寫入');
  }
};
const FLAGS = {
  'sort-r1↔r2': [[], []], 'sort-6↔r3': [SORT, []], 'sort-r3→8': [SORT, []], 'sort-r2→5': [[], []], 'sort-r3↔r4': [WALL, []], 'reply-r3↔r4': [[], ['reply-wall']],
  'reply-3↔4': [[], REPLY], 'reply-r1↔r2': [[], []], 'reply-r2↔5': [[], []], 'reply-6↔r3': [[], REPLY],
  'reply-r3 絞盤→6→7→8 繞路': [[], ['reply-ambush', 'reply-5']], 'reply-8→5 捷徑': [[], ['reply-5', 'reply-7', 'reply-8']]
};
/* 盜賊走全部；另外兩個職業走最費跳躍的幾條與左右走的邊（三職都要過） */
const BOTH = ['sort-6↔r3', 'sort-r3→8', 'sort-r3↔r4', 'reply-r3↔r4'];
for (const [job, names] of [['appraiser', Object.keys(PAIRS)], ['builder', [...BOTH, 'reply-r2↔5']], ['mechanic', [...BOTH, 'reply-3↔4']]]) {
  test(`真按鍵走上下口（${job}）`, async t => {
    const page = await open(t, { job });
    for (const name of names) {
      await t.test(name, async () => {
        await flags(page, ...FLAGS[name]);
        await PAIRS[name](page);
      });
    }
  });
}
