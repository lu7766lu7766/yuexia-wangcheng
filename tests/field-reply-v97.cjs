/* v97 探索場地「書庫天井」：真按鍵、一級、沒裝備、沒有能力，從忘了關走進去，推書梯、搭吊梯、轉絞盤、回入口。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, enter, inRoom, pos, floor, walk, bot, hop, leap, act, got, has, checkWaves } = require('./helpers/field.cjs');

const part = (page, id) => page.evaluate(id => { const t = battleScene.quest.thing(id); return { x: Math.round(t.x), stop: t.stop, moving: t.moving }; }, id);
/* 面向 dir 敲一下，等梯子滑到底 */
async function strike(page, id, dir, stop) {
  await page.keyboard.press(dir > 0 ? 'ArrowRight' : 'ArrowLeft', { delay: 40 });
  await floor(page);
  for (let i = 0; i < 4 && (await part(page, id)).stop !== stop; i++) { await page.keyboard.press('KeyZ', { delay: 90 }); await page.waitForTimeout(900); }
  assert.equal((await part(page, id)).stop, stop, id + ' 敲得動；人在 ' + JSON.stringify(await pos(page)));
  await page.waitForFunction(id => !battleScene.quest.thing(id).moving, id, { timeout: 8000 });
}

for (const [job, phone] of [['builder', false], ['mechanic', true], ['appraiser', false]]) test(`${job}：忘了關走進書庫天井 → 推書梯往上 → 搭吊梯 → 轉絞盤 → 入口的書階放下來`, { timeout: 200000 }, async t => {
  const page = await open(t, job, phone);
  await page.evaluate(() => zoneWorld('pro-05').solved.push('reply-2', 'reply-3', 'reply-4'));
  await enter(page, 'reply-4', 'to-reply3');
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'reply-field').finally(() => page.keyboard.up('ArrowRight'));
  assert.equal(await page.evaluate(() => ['airJump', 'wolf', 'bat', 'mist'].filter(k => abilityOwned(k)).length), 0, '不靠能力');
  assert.equal(await has(page, 360, 80), false, '書階還沒放下來');
  assert.ok(await page.evaluate(() => { const v = battleScene.cameras.main.worldView; return 650 > v.left && 650 < v.right && 160 > v.top; }), '入口看得到寶箱台');
  /* 下層往右：跳墨坑，走到書梯旁，敲它滑到高台邊 */
  await leap(page, 850, 1000);
  await walk(page, 2095);
  await strike(page, 'ladder-low', 1, 1);
  await hop(page, 1800, 1900, 360); await hop(page, 1790, 1910, 250); await hop(page, 700, 1700, 140);
  /* 中層往左：穿過書牆暗道拿寶箱，走過頭會掉到進門看到的那個寶箱台 */
  await walk(page, 790);
  assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進暗道看得到裡面');
  await act(page); await got(page, 'pro-05', 'reply-field-aisle');
  await walk(page, 660); await floor(page); assert.equal((await pos(page))[2], 200, '缺口底下是寶箱台');
  await walk(page, 650); await act(page); await got(page, 'pro-05', 'reply-field-ledge');
  await hop(page, 150, 600, 140);
  /* 中層的書梯：從右邊敲它往右滑，爬上最上層 */
  await walk(page, 335);
  await strike(page, 'ladder-mid', -1, 1);
  await hop(page, 470, 570, 25); await hop(page, 470, 570, -90); await hop(page, 460, 580, -205); await hop(page, 640, 1090, -320);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -390), '鏡頭跟到最上層');
  /* 吊梯沒人站著會自己滑回來：不會卡死 */
  await walk(page, 1060);
  await strike(page, 'ladder-hang', 1, 1);
  await page.waitForFunction(() => { const t = battleScene.quest.thing('ladder-hang'); return t.stop === 0 && !t.moving; }, null, { timeout: 10000 });
  await walk(page, 1170); await floor(page);
  assert.equal(await page.evaluate(() => battleScene.quest.thing('ladder-hang').parts.includes(battleScene.quest.rider)), true, '站上吊梯了 ' + JSON.stringify(await pos(page)));
  await strike(page, 'ladder-hang', 1, 1);
  assert.ok((await pos(page))[1] > 1580, '人跟著吊梯滑過去 ' + JSON.stringify(await pos(page)));
  await hop(page, 1720, 2320, -320);
  await walk(page, 1950); await act(page); await got(page, 'pro-05', 'reply-field-top');
  await walk(page, 2240); await act(page); await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-field-winch'), null, { timeout: 4000 });
  assert.ok(await page.evaluate(() => Castle.validZoneSave(zoneWorld('pro-05'), 'pro-05').solved.includes('reply-field-winch')), '絞盤轉過，重讀存檔還在');
  /* 回入口：書階放下來了，三步回到中層 */
  await enter(page, 'reply-field', 'to-reply4');
  await page.waitForFunction(() => battleScene.ledges.some(p => p.top === 360 && p.x1 === 30) && battleScene.ledges.some(p => p.top === 250 && p.x1 === 150));
  await hop(page, 30, 130, 360); await hop(page, 150, 250, 250); await hop(page, 150, 600, 140);
  await enter(page, 'reply-field', 'to-reply4');
  await page.keyboard.down('ArrowLeft'); await inRoom(page, 'reply-4').finally(() => page.keyboard.up('ArrowLeft'));
});

test('每一波怪出在自己那一層', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enter(page, 'reply-field', 'to-reply4');
  const waves = await checkWaves(page, 'reply-field', [[500, 470], [1500, 470], [1500, 140], [500, 140], [700, -320], [1750, -320]]);
  assert.ok(waves.some(w => w.mobs.some(m => m[2] && m[3]?.top === -320)), '最上層有菁英');
});

test('會二段跳也要推書梯：從地面搆不到寶箱台與中層，從書頂搆不到最上層；按上也推得動', { timeout: 120000 }, async t => {
  const page = await open(t, 'mechanic');
  await page.evaluate(() => grantAbility('airJump', 'test'));
  await enter(page, 'reply-field', 'to-reply4');
  /* 原地二段跳，量腳能升到多高 */
  const rise = (x, y) => page.evaluate(([x, y]) => new Promise(done => {
    const s = battleScene, b = s.hero.body; s.invulnUntil = 1e12; s.quest.place(x, y); let top = 1e9, n = 0, second = false; const t0 = performance.now();
    BattleInput.jump = true; BattleInput.jumpTap = true;
    const tick = () => { top = Math.min(top, b.bottom); n++;
      if (!second && n > 5 && b.velocity.y > -60) { second = true; BattleInput.jumpTap = true; }
      if (second && b.velocity.y > 50 || performance.now() - t0 > 4000) { BattleInput.jump = false; return done({ top, second, y }); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick); }), [x, y]);
  const a = await rise(400, 470); assert.ok(a.second && a.y - a.top > 200 && a.top > 200, '地面 ' + JSON.stringify(a));
  const b = await rise(1135, 40); assert.ok(b.top > -320, '踏階 ' + JSON.stringify(b));
  const c = await rise(820, -50); assert.ok(c.y - c.top > 200 && c.top > -320, '書頂 ' + JSON.stringify(c));
  await page.evaluate(() => battleScene.quest.place(2110, 470)); await floor(page);
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.def?.id), 'ladder-low', '站在書梯旁，頭上有符號');
  await act(page); await page.waitForFunction(() => battleScene.quest.thing('ladder-low').stop === 1, null, { timeout: 3000 });
});
