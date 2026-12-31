/* v95 修石工地擴成大工地（giant-6）：三職、沒有二段跳與變身，用真按鍵從井右邊走到往碎石工道的缺口、
   走到最右邊的石縫，再走回井邊。playwright */
const test = require('node:test'), assert = require('node:assert/strict');
const { open, run, solve, JOBS } = require('./lib/run-bot-v94.cjs');
const { where, arrow, floor, walk, hop, stays, drop, at } = require('./lib/walk-keys-v95.cjs');

/* 助跑起跳跨過缺口：朝 past 走，到 from 起跳，落地要已經過了 past（跳得遠的職業會落在石台上，也算過） */
async function leap(page, from, past, label) {
  const d = Math.sign(past - from);
  await floor(page);
  await page.keyboard.down(arrow(d));
  try {
    await page.waitForFunction(([x, td]) => (battleScene.hero.x - x) * td >= 0, [from, d], { polling: 'raf', timeout: 15000 });
    await page.keyboard.down('Space');
    await page.waitForFunction(([x, td]) => (battleScene.hero.x - x) * td >= 0 && battleScene.hero.body.blocked.down, [past, d], { polling: 'raf', timeout: 8000 });
  } catch (e) { assert.fail(`${label}：跳不過去 ${JSON.stringify(await where(page))}`); }
  finally { await page.keyboard.up('Space'); await page.keyboard.up(arrow(d)); }
  const now = await where(page);
  assert.equal(now.room, 'giant-6', label + '：掉到別間了');
}

for (const job of JOBS) test(`修石工地走得到、走得回來（${job}）`, { timeout: 200000 }, async t => {
  const page = await open(t, { job });
  await run(page, () => { Gates.entered.add(S.cls + '/ch1-giant'); });
  await solve(page, 'ch1-giant', ['giant-ambush']);
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await at(page, 'giant-6', 1250);
  await run(page, () => { battleScene.invulnUntil = 1e12; }); /* 吊石錘另有節奏，這裡只看路通不通 */
  /* 往右：踩石台過坑 → 走到缺口掉進碎石工道 */
  await walk(page, 1420);
  for (const s of [[1560, 360], [1720, 250], [1920, 160]]) await hop(page, s);
  await drop(page, 2350, 'giant-r2', '工地→碎石工道');
  /* 從碎石工道跳回來，再往右跨過缺口到石縫 */
  await at(page, 'giant-6', 2200);
  await run(page, () => { battleScene.invulnUntil = 1e12; });
  await leap(page, 2270, 2420, '缺口往右');
  /* 石縫的牆在 x2920（半寬 26），人走到牆前就停住 */
  await walk(page, 2872); await stays(page, 'giant-6', '石縫前');
  const atCrack = await where(page);
  assert.ok(atCrack.x > 2850 && atCrack.y === 470, '走得到最右邊的石縫 ' + JSON.stringify(atCrack));
  /* 原路走回井右邊：跨缺口、跳大坑 */
  await leap(page, 2435, 2280, '缺口往左');
  await leap(page, 1855, 1645, '大坑往左');
  await walk(page, 1250); await stays(page, 'giant-6', '回到井右邊');
  /* 大坑往右也能直接跳（不一定要踩石台） */
  await leap(page, 1645, 1855, '大坑往右');
});
