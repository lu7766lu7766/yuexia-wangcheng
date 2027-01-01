/* v97 分揀室通風口來回：密室的地板缺口，蝠按著下掉得回廢信坑；人掉下去的速度接得上，不會停一下再掉。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, run, jump } = require('./lib/run-bot-v94.cjs');

test('sort-10 ↔ sort-6：蝠按下掉得回去；人穿過地板不停頓', { timeout: 180000 }, async t => {
  const page = await open(t);
  await run(page, () => { Gates.entered.add(S.cls + '/pro-04'); zoneWorld('pro-04').solved = ['sort-ambush']; grantAbility('airJump', 'test'); grantAbility('bat', 'test'); save(true); });
  const back = () => page.waitForFunction(() => battleScene.quest.key === 'sort-6' && !battleScene.quest.busy, null, { timeout: 6000 });
  const clear = () => run(page, () => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.mobs.clear(false, false); s.quest.edgeLockUntil = 0; s.mana = 100; });
  /* 蝠：停在缺口上方按下 */
  await jump(page, 'sort-10', 'to-6'); await clear();
  await page.keyboard.press('Digit2'); await page.waitForFunction(() => battleScene.form === '蝙蝠');
  await run(page, () => battleScene.quest.place(300, 420));
  await page.waitForTimeout(400);
  assert.equal(await run(page, () => battleScene.quest.key), 'sort-10', '只是停在缺口上不可以自己掉下去');
  await page.keyboard.down('ArrowDown'); await back(); await page.keyboard.up('ArrowDown');
  /* 人：走進缺口；進廢信坑的第一刻就在往下掉 */
  await jump(page, 'sort-10', 'to-6'); await clear();
  if (await run(page, () => battleScene.form !== '人')) { await page.keyboard.press('Digit2'); await page.waitForFunction(() => battleScene.form === '人'); }
  await run(page, () => {
    battleScene.quest.place(400, 470);
    const slide = Passage.slide; Passage.slide = function (room, ...a) { window.arriveVy = battleScene.hero.body.velocity.y; return slide.call(this, room, ...a); };
  });
  await page.keyboard.down('ArrowLeft'); await back(); await page.keyboard.up('ArrowLeft');
  assert.ok(await run(page, () => window.arriveVy) >= 260, '從通風口出來時停住了 ' + await run(page, () => window.arriveVy));
});
