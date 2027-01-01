/* v97 探索場地的能力密室：單跳搆不到，二段跳拿得到寶箱，站上去頭和驚嘆號都在畫面內；
   絞盤要把這間房的機關都動過才轉得動，飛上去、二段跳上去也一樣 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, enter, act, got, floor } = require('./helpers/field.cjs');

/* 站在高台正下方，在空中再按一次跳（沒有能力時第二下沒有作用），回傳站到哪一層 */
const leapUp = (page, x, y) => page.evaluate(([x, y]) => new Promise(done => {
  const s = battleScene, b = s.hero.body; s.invulnUntil = 1e12; s.quest.place(x, y); let n = 0, second = false; const t0 = performance.now();
  const tick = () => {
    if (n++ === 3) { BattleInput.jump = true; BattleInput.jumpTap = true; }
    if (!second && n > 8 && b.velocity.y > -60) { second = true; BattleInput.jumpTap = true; }
    if (second && b.velocity.y > 50) BattleInput.jump = false;
    if (second && n > 20 && b.blocked.down || performance.now() - t0 > 5000) { BattleInput.jump = false; return done(Math.round(b.bottom)); }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); }), [x, y]);

for (const [job, rooms] of [['builder', ['mailtower', 'stardome', 'sort-field']], ['mechanic', ['reply-field', 'stack-field']], ['appraiser', ['mailtower']]])
  test(`${job}：高台上的寶箱要二段跳才拿得到（${rooms.join('、')}）`, { timeout: 90000 }, async t => {
    const page = await open(t, job);
    await page.evaluate(() => { S.lit = ['pro-01', 'ch1', 'ch1-stack']; }); /* 第 1 章要前面的關亮了才進得去 */
    for (const own of [false, true]) {
      if (own) await page.evaluate(() => grantAbility('airJump', 'test'));
      for (const room of rooms) {
        await enter(page, room, '');
        const N = await page.evaluate(room => { const F = FIELD_BLOCKS.find(F => F.room === room); return { ...F.nook, top: F.nook.floor - FIELD_NOOK_RISE, zone: Castle.zoneOf(room), last: F.chests.at(-1) }; }, room);
        assert.equal(N.last, N.id, '密室寶箱接在最後面');
        assert.equal(await leapUp(page, N.x, N.floor), own ? N.top : N.floor, room + (own ? ' 二段跳要站得上去' : ' 單跳不可以搆到'));
        if (!own) continue;
        await page.waitForTimeout(500); /* 鏡頭跟上 */
        const see = await page.evaluate(id => { const s = battleScene, v = s.cameras.main.worldView, h = s.heroVisual.getBounds(), m = s.quest.thing(id);
          return { head: h.top - v.y, mark: m.mark?.(), roof: s.physics.world.bounds.y }; }, N.id);
        assert.ok(see.head >= 0, `${room} 人頭跑出畫面 ${see.head}`);
        assert.ok(see.roof <= N.top - 120, `${room} 天花板太低，蝙蝠飛不上去 ${see.roof}`);
        await act(page); await got(page, N.zone, N.id);
      }
    }
  });

for (const [job, rooms] of [['appraiser', ['mailtower', 'stardome', 'sort-field']], ['mechanic', ['reply-field', 'stack-field']]])
  test(`${job}：沒動機關就站到絞盤旁，轉不動也不會過（${rooms.join('、')}）`, { timeout: 90000 }, async t => {
    const page = await open(t, job);
    await page.evaluate(() => { S.lit = ['pro-01', 'ch1', 'ch1-stack']; for (const a of ['airJump', 'bat']) grantAbility(a, 'test'); });
    for (const room of rooms) {
      await enter(page, room, '');
      const W = await page.evaluate(() => { const t = battleScene.quest.things.find(t => t.def?.type === 'field-winch' || t.type === 'field-winch'), d = ZONES.rooms[battleScene.quest.key].things.find(o => o.type === 'field-winch');
        battleScene.invulnUntil = 1e12; battleScene.quest.place(d.x, d.base); return { need: (d.need || []).length, left: t.left, mark: t.mark(), flag: d.flag }; });
      assert.ok(W.need > 0, room + ' 絞盤要寫明需要哪些機關');
      assert.equal(W.left, W.need); assert.equal(W.mark, 'shut');
      await floor(page); await act(page); await page.waitForTimeout(300);
      assert.equal(await page.evaluate(f => battleScene.quest.done(f), W.flag), false, room + ' 絞盤被略過機關轉開了');
    }
  });
