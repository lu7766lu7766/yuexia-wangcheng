/* v97 修石工地的伏擊：第一波離門口夠遠、現身後先站住，鑑定師看得到怪再決定站哪裡；倒下重來也一樣。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, run, jump } = require('./lib/run-bot-v94.cjs');

test('giant-6 伏擊：進門與倒下重來都有看清楚的時間', { timeout: 180000 }, async t => {
  const page = await open(t, { job: 'appraiser', foes: true });
  await run(page, () => { Gates.entered.add(S.cls + '/ch1-giant'); });
  await jump(page, 'giant-6', 'to-5');
  await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 20000 });
  const look = () => run(page, () => { const s = battleScene; return s.mobs.getChildren().filter(m => m.getData('ambush')).map(m => ({ x: Math.round(m.x), gap: Math.round(m.x - s.hero.x), wait: Math.round(m.getData('lockUntil') - s.time.now) })); });
  const check = (list, label) => {
    assert.equal(list.length, 3, label);
    for (const m of list) assert.ok(m.gap >= 500 && m.x < 830 && m.wait > 900, label + ' ' + JSON.stringify(list));
  };
  const first = await look(); check(first, '進門');
  await page.waitForTimeout(700);
  assert.deepEqual((await look()).map(m => m.x), first.map(m => m.x), '還沒到時間就衝過來了');
  await page.waitForFunction(x => battleScene.mobs.getChildren().filter(m => m.getData('ambush')).some((m, i) => Math.abs(m.x - x[i]) > 30), first.map(m => m.x), { timeout: 20000 });
  await run(page, () => { const q = battleScene.quest; q.place(84, 470); q.restartAmbush(); });
  check(await look(), '重來');
});
