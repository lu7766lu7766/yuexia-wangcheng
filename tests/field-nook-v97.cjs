/* v97 探索場地的能力密室：單跳搆不到，二段跳拿得到寶箱；拿完下來還在同一間 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, enter, act, got } = require('./helpers/field.cjs');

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
        await act(page); await got(page, N.zone, N.id);
      }
    }
  });
