require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v60 大絕放完才能動：施放中推搖桿、跳、攻擊、職技、變身、進門、挨打都不會中斷，招式照樣打到 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

for (const [job, gender] of [['builder', '男版'], ['mechanic', '女版'], ['appraiser', '女版']]) test(`v60 大絕（${job}）施放中不能動，也不會被中斷`, { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async ([j, g]) => { await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob(j); pickGender(g); startGame(); }, [job, gender]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  const r = await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); let now = s.time.now;
    /* 停格用實際時間計時，逐格推進時直接放掉 */
    const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.step(now, 1000 / 60); s.clearHitstop(); };
    for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    const mobs = s.mobs.getChildren(); mobs.forEach(m => m.body.enable = false);
    const m = mobs.find(m => m.getData('pre') === 'sk');
    const cast = act => {
      BattleInput.axisX = 0; for (let i = 0; i < 80; i++) step();
      s.mana = 100; s.magicReadyAt = 0; s.hp = s.maxhp; s.dead = false; s.invulnUntil = 0; s.hurtUntil = 0; s.atkBufferUntil = 0; s.face = 1;
      s.hero.setPosition(900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); step();
      m.body.enable = true; m.setPosition(1130, m.getData('baseY')); m.body.updateFromGameObject(); m.setData({ hp: 1e4, maxhp: 1e4, home: 1130, lockUntil: 1e12, dead: false });
      const seq = s.atkSeq, t0 = now; BattleInput.magicTap = 1; step(); const ok = !!s.cast; let end = 0, attacked = 0, walked = 0, jumped = 0, formed = 0, fx = 0, dashed = 0, x = s.hero.x;
      for (let i = 0; i < 100 && !s.dead; i++) {
        if (s.cast) act(i);
        step(); BattleInput.jumpTap = BattleInput.attackTap = BattleInput.dashTap = false;
        if (s.attacks.some(a => a.magic)) fx = now - t0;
        if (s.cast) { end = now - t0; const jump = Math.abs(s.hero.x - x); if (jump > .5 && jump < 60) walked++; if (!s.hero.body.blocked.down) jumped++; if (s.form !== '人') formed++; if (s.dash) dashed++; if (s.atkSeq !== seq) attacked++; }
        x = s.hero.x;
      }
      BattleInput.axisX = 0; m.body.enable = false;
      return { ok, end, fx, walked, jumped, formed, dashed, attacked, dmg: 1e4 - m.getData('hp'), hp: s.hp, dead: s.dead };
    };
    const out = { still: cast(() => {}) };
    out.push = cast(() => { BattleInput.axisX = -1; });
    out.mash = cast(i => { BattleInput.axisX = i % 20 < 10 ? 1 : -1; if (i % 6 === 0) BattleInput.jumpTap = BattleInput.attackTap = true; if (i % 7 === 0) BattleInput.dashTap = 1; if (i % 9 === 0) transform('狼'); });
    out.hit = {}; for (const at of [1, 8, 18, 26]) { let lost = 0; out.hit[at] = cast(i => { if (i === at) { const hp = s.hp; s.hurtHero(8, 950); lost = hp - s.hp; } }); out.hit[at].lost = lost; }
    s.mana = 100; s.magicReadyAt = 0; s.hero.setPosition(700, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 40; i++) step();
    BattleInput.magicTap = 1; step(); out.near = !!s.doorInRange() && !!s.cast; s.tryEnterDoor(); out.door = canResumeExplore() && !!s.cast; for (let i = 0; i < 80; i++) step();
    out.lethal = cast(i => { if (i === 3) { s.hp = 5; s.hurtHero(8, 950); } });
    return out;
  });
  const msg = JSON.stringify(r), all = [r.still, r.push, r.mash, ...Object.values(r.hit)];
  for (const x of all) {
    assert.ok(x.ok && x.dmg > 0, '招式放完並打到 ' + msg);
    assert.ok(Math.abs(x.end - r.still.end) < 20, '鎖定時間不因按鍵或挨打改變 ' + msg);
    assert.deepEqual([x.walked, x.jumped, x.formed, x.dashed, x.attacked], [0, 0, 0, 0, 0], '施放中不能動 ' + msg);
    assert.ok(x.fx <= x.end + 20, '招式還在飛就不能走 ' + msg);
  }
  /* 瞬殺穿過去之後本來就有短暫無敵，後半段打不到 */
  for (const [at, x] of Object.entries(r.hit)) assert.equal(x.lost, job === 'mechanic' && at > 8 ? 0 : 8, '挨打照樣扣血 ' + msg);
  assert.ok(r.near && r.door, '施放中不會進門 ' + msg);
  assert.ok(r.lethal.dead, '血不夠還是會倒下 ' + msg);
  assert.deepEqual(errors, []);
});
