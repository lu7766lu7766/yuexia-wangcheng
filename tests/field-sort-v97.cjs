/* v97 探索場地「輸送塔」：真按鍵、一級、沒裝備、沒有能力，從廢信坑走進去繞一圈、拉下總閘、回入口。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, enter, inRoom, pos, floor, walk, bot, hop, leap, act, got, has, checkWaves } = require('./helpers/field.cjs');

/* 站到從滑槽掉下來的包裹上 */
const board = (page, id) => bot(page, `
  const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0, pool = s.quest.thing(arg).pool;
  const p = memo.p && memo.p.state === 'ride' ? memo.p : (memo.p = pool.find(p => p.state === 'ride' && p.x > 2240));
  if (on && p && s.quest.rider === p) { keys.left = keys.right = keys.jump = false; return true; }
  const goal = p ? p.x : 2200;
  keys.right = h.x < goal - 10; keys.left = h.x > goal + 10;
  if (p && on && Math.abs(goal - h.x) < 110 && !keys.jump) { keys.jump = true; BattleInput.jumpTap = true; }
  else if (b.velocity.y > 0 || on) keys.jump = false;
  return false;`, id);
for (const [job, phone] of [['builder', false], ['mechanic', true], ['appraiser', false]]) test(`${job}：廢信坑走進輸送塔 → 繞三層 → 拉總閘 → 入口的貨架伸出來`, { timeout: 200000 }, async t => {
  const page = await open(t, job, phone);
  await enter(page, 'sort-6', 'to-5');
  await walk(page, 40).catch(() => {}); await page.keyboard.down('ArrowLeft'); await inRoom(page, 'sort-field').finally(() => page.keyboard.up('ArrowLeft'));
  assert.equal(await page.evaluate(() => ['airJump', 'wolf', 'bat', 'mist'].filter(k => abilityOwned(k)).length), 0, '不靠能力');
  assert.equal(await has(page, 360, 2345), false, '貨架還沒伸出來');
  /* 一進門看得到高處的寶箱 */
  await walk(page, 2240);
  assert.ok(await page.evaluate(() => { const v = battleScene.cameras.main.worldView; return 2025 > v.left && 2025 < v.right && 200 > v.top; }), '入口看得到寶箱台');
  /* 地面往左：逆著帶子走、跳過缺口 */
  await leap(page, 1305, 1150);
  await walk(page, 620);
  await hop(page, 420, 560, 360); await hop(page, 230, 370, 250); await hop(page, 430, 820, 130);
  /* 中層：往下走暗道（逆著帶子），拿暗道裡的寶箱 */
  await hop(page, 890, 960, 130);
  await walk(page, 1500); assert.equal((await pos(page))[2], 130);
  assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進暗道看得到裡面');
  await act(page); await got(page, 'pro-04', 'sort-field-tunnel');
  /* 缺口底下就是進門看到的寶箱 */
  await walk(page, 2020); await floor(page); assert.equal((await pos(page))[2], 240, '缺口底下是寶箱台');
  await walk(page, 2025); await act(page); await got(page, 'pro-04', 'sort-field-ledge');
  await hop(page, 2070, 2390, 130);
  /* 沒有包裹上不去：在帶子左端對著高台全力跳一次 */
  assert.equal(await page.evaluate(() => battleScene.quest.rider === battleScene.quest.thing('dock')), true, '站在卸貨帶上');
  const best = await bot(page, `
    const h = s.hero, b = h.body;
    if (!memo.up) { keys.left = h.x > 2085; if (h.x <= 2085 && b.blocked.down) { memo.up = performance.now(); memo.min = b.bottom; keys.jump = true; BattleInput.jumpTap = true; } return false; }
    memo.min = Math.min(memo.min, b.bottom); keys.left = h.x > 1990;
    if (performance.now() - memo.up > 250 && b.blocked.down) { s.quest.jumpBest = memo.min; return true; }
    return false;`, 0).then(() => page.evaluate(() => [battleScene.quest.jumpBest, Math.round(battleScene.hero.body.bottom)]));
  assert.ok(best[0] > -50 && best[1] !== -50, '只靠跳躍上不了高台：' + best);
  await hop(page, 2070, 2390, 130); await walk(page, 2230);
  /* 踩包裹上去 */
  await board(page, 'chute-dock');
  assert.equal((await pos(page))[2], 66, '站在包裹上');
  await bot(page, `
    const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0;
    if (!memo.up) { if (h.x <= 2110) { memo.up = performance.now(); keys.jump = true; BattleInput.jumpTap = true; keys.left = true; } return false; }
    if (b.velocity.y > 0) keys.jump = false;
    keys.left = h.x > 1990;
    return on && performance.now() - memo.up > 250;`, 0);
  assert.equal((await pos(page))[2], -50, '從包裹跳上高台');
  await hop(page, 2120, 2240, -160); await hop(page, 1760, 2060, -260);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -300), '鏡頭跟到最上層');
  await hop(page, 1300, 1690, -260); await hop(page, 900, 1220, -260);
  await walk(page, 960); await act(page); await got(page, 'pro-04', 'sort-field-top');
  await hop(page, 620, 820, -260); await hop(page, 180, 540, -260);
  await walk(page, 270); await act(page); await page.waitForFunction(() => zoneWorld('pro-04').solved.includes('sort-switch'), null, { timeout: 4000 });
  assert.ok(await page.evaluate(() => Castle.validZoneSave(zoneWorld('pro-04'), 'pro-04').solved.includes('sort-switch')), '總閘拉過，重讀存檔還在');
  /* 回入口：從最上層往下掉就行 */
  await walk(page, 580); await floor(page);
  assert.ok((await pos(page))[2] > -260, '掉到下層');
  await enter(page, 'sort-field', 'to-sort6');
  await page.waitForFunction(() => battleScene.ledges.some(p => p.top === 360) && battleScene.ledges.some(p => p.top === 250 && p.x1 === 2170));
  /* 地面的帶子倒轉了：站著不動會被往裡面送 */
  await walk(page, 1800); const x0 = (await pos(page))[1]; await page.waitForFunction(x => battleScene.hero.x < x - 40, x0, { timeout: 4000 });
  await walk(page, 2340); await hop(page, 2300, 2390, 360); await hop(page, 2170, 2270, 250); await hop(page, 2070, 2390, 130);
  /* 走得回廢信坑 */
  await enter(page, 'sort-field', 'to-sort6');
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'sort-6').finally(() => page.keyboard.up('ArrowRight'));
});

test('每一波怪出在自己那一層，帶子不會把怪送走', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enter(page, 'sort-field', 'to-sort6');
  const waves = await checkWaves(page, 'sort-field', [[2050, 470], [960, 470], [500, 130], [1000, -60], [1800, 130], [1900, -260], [1000, -260]]);
  assert.ok(waves.some(w => w.mobs.some(m => m[2] && m[3]?.top === -260)), '最上層有菁英');
});
