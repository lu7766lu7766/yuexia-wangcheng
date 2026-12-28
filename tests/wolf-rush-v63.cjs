require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v63 急速狼衝：真實長廊與 Boss 場都衝得到，急速時無敵並撞傷敵人 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, job = 'builder', level = 1) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async ([job, level]) => {
    await showSelect();
    S.tutorialDone = true; FOES.off = true; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    S.relicLevels = { ...S.relicLevels, wolf: level };
    pickJob(job); pickGender('男版'); startGame();
  }, [job, level]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const place = (x, face = 1, y = GROUND_Y) => {
      BattleInput.wolf = false; BattleInput.axisX = 0;
      if (s.form !== '人') s.revertForm('teacher');
      s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
      if (y === GROUND_Y) for (let i = 0; i < 40; i++) step();
      s.mana = 100; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
    };
    /* 暫停回來：時鐘往前跳，但遊戲迴圈的 delta 仍是一幀 */
    const jump = ms => { now = Math.max(now, s.time.now) + ms; phaserGame.step(now, 1000 / 60); };
    window.ws = { s, step, place, jump };
  });
  return page;
}

/* 前面的案例關掉了小怪，這裡要用真的長廊 */
const live = page => page.evaluate(() => {
  FOES.off = false;
  const { s } = ws; ws.init = s.mobs.getChildren().map(m => [m, m.getData('home'), m.getData('baseY')]);
  ws.reset = () => {
    ws.init.forEach(([m, x, y]) => { m.body.enable = true; m.setPosition(x, y).setVelocity(0, 0); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, dead: false, ramUntil: 0, lastAtk: 0, lockUntil: 0, telegraphUntil: 0 }); });
    s.hp = s.maxhp; s.invulnUntil = 0;
  };
});

test('v63 三職從長廊起點按住狼衝：一路撞開五隻怪，不受傷、不中斷；起跑點離怪太近才會受傷', { timeout: 90000 }, async t => {
  for (const [job, level] of [['builder', 1], ['mechanic', 1], ['appraiser', 1], ['mechanic', 3]]) {
    const page = await open(t, job, level); await live(page);
    const r = await page.evaluate(() => {
      const { s, step, place, reset } = ws, out = [];
      for (const dt of [1000 / 60, 1000 / 20, 100]) for (const from of [100, 700]) {
        place(from); reset(); BattleInput.wolf = true; s.transform('狼');
        for (let t = 0; t < 1600 && s.form === '狼' && s.hero.x < 3300; t += dt) step(dt);
        out.push({ dt: Math.round(dt), from, form: s.form, x: Math.round(s.hero.x), hurt: s.maxhp - s.hp, dealt: ws.init.map(([m]) => 500 - m.getData('hp')) });
        BattleInput.wolf = false; for (let i = 0; i < 60; i++) step();
      }
      return out;
    });
    for (const o of r) {
      const m = job + JSON.stringify(o);
      if (o.from === 100) assert.ok(o.form === '狼' && o.x >= 3300 && o.hurt === 0 && o.dealt.every(d => d > 0), m);
      else assert.ok(o.form === '人' && o.hurt === 8 && o.dealt.every(d => d === 0), m);
    }
    await page.close();
  }
});

test('v63 急速時任何傷害都無效且不中斷；助跑、煞車停下後的保護時間過了就恢復正常', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = {};
    const go = () => { place(100); s.hp = s.maxhp; s.invulnUntil = 0; BattleInput.wolf = true; s.transform('狼'); };
    go(); while (!s.autoForm.rush) { out.before = s.hero.x - 100; step(); }
    out.at = s.hero.x - 100;
    for (let i = 0; i < 20; i++) { s.hurtHero(18, s.hero.x + 50); step(); }
    out.rush = [s.form, s.maxhp - s.hp];
    BattleInput.wolf = false; let n = 0; while (s.form === '狼' && n++ < 60) { s.hurtHero(18, 0); step(); }
    s.hurtHero(18, 0); out.stop = [s.form, s.maxhp - s.hp];
    for (let i = 0; i < 24; i++) step(); s.hurtHero(18, 0); out.after = s.maxhp - s.hp;
    /* 急速撞上場地盡頭：彈回途中也無敵，重新起跑就不再無敵 */
    s.hp = s.maxhp; place(1500, -1); s.invulnUntil = 0; BattleInput.wolf = true; s.transform('狼');
    n = 0; while (!s.autoForm.bounce && n++ < 120) step();
    out.bounce = !!s.autoForm.bounce; while (s.autoForm.bounce) { s.hurtHero(18, 0); step(); }
    out.bounced = [s.form, s.maxhp - s.hp];
    for (let i = 0; i < 6; i++) step(); s.hurtHero(18, 0); out.again = [s.form, s.maxhp - s.hp];
    /* 急速時反推轉向：掉頭後要重新助跑 */
    BattleInput.wolf = false; for (let i = 0; i < 60; i++) step();
    go(); while (!s.autoForm.rush) step(); BattleInput.axisX = -1; BattleInput.joyActive = true;
    n = 0; while (s.autoForm.face > 0 && n++ < 60) step(); for (let i = 0; i < 4; i++) step();
    out.turn = [s.autoForm.face, !!s.autoForm.rush]; s.hurtHero(18, 0); out.turned = s.maxhp - s.hp;
    BattleInput.joyActive = false; BattleInput.axisX = 0; BattleInput.wolf = false;
    return out;
  });
  const m = JSON.stringify(r);
  assert.ok(r.before < 560 && r.at >= 560, m);
  assert.deepEqual([r.rush, r.stop, r.after], [['狼', 0], ['人', 0], 18], m);
  assert.deepEqual([r.bounce, r.bounced, r.again], [true, ['狼', 0], ['人', 18]], m);
  assert.deepEqual([r.turn, r.turned], [[-1, false], 18], m);
});

test('v63 急速放開或魔力用完：煞車每一格都不受傷，停在小怪面前也不會被判成助跑撞怪', { timeout: 90000 }, async t => {
  const page = await open(t); await live(page);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = [], m = ws.init[0][0];
    ws.init.forEach(([o]) => { o.body.enable = false; });
    const run = (dt, extra, dry, foe) => {
      place(100); s.hp = s.maxhp; s.invulnUntil = 0; BattleInput.wolf = true; s.transform('狼');
      while (!s.autoForm.rush) step(dt);
      for (let i = 0; i < extra; i++) step(dt);
      if (dry) s.mana = 0; else BattleInput.wolf = false;
      if (foe) { m.body.enable = true; m.setPosition(foe, GROUND_Y - 40).setVelocity(0, 0); m.body.updateFromGameObject();
        m.setData({ hp: 500, maxhp: 500, dead: false, home: foe, ramUntil: 0, lastAtk: 0, lockUntil: Infinity }); }
      let n = 0; while (s.form === '狼' && n++ < 200) { if (!foe) s.hurtHero(18, 0); step(dt); }
      const o = { x: s.hero.x, form: s.form, hurt: s.maxhp - s.hp }; m.body.enable = false;
      BattleInput.wolf = false; for (let i = 0; i < 40; i++) step(); return o;
    };
    for (const dt of [1000 / 144, 1000 / 60, 1000 / 30]) for (const dry of [false, true]) for (const extra of [0, 2, 5]) {
      const free = run(dt, extra, dry, 0); out.push({ dt: Math.round(dt), dry, extra, ...free });
      /* 小怪擺在停點前後，讓最後幾格剛好碰上 */
      for (const d of [20, 40, 52, 60, 68]) out.push({ dt: Math.round(dt), dry, extra, d, ...run(dt, extra, dry, free.x + d) });
    }
    return out;
  });
  const bad = r.filter(o => o.hurt || o.form !== '人');
  assert.equal(r.length, 108); assert.deepEqual(bad, []);
});

test('v63 急速撞牆彈回：落地那一格前方貼著小怪也不受傷', { timeout: 60000 }, async t => {
  const page = await open(t); await live(page);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = [], m = ws.init[0][0];
    ws.init.forEach(([o]) => { o.body.enable = false; });
    for (const dt of [1000 / 144, 1000 / 60, 1000 / 30]) for (const d of [10, 30, 50]) {
      place(1500, -1); s.hp = s.maxhp; s.invulnUntil = 0; BattleInput.wolf = true; s.transform('狼');
      while (!s.autoForm.bounce) step(dt);
      BattleInput.wolf = false; const x = s.autoForm.bounce.to - d;
      m.body.enable = true; m.setPosition(x, GROUND_Y - 40).setVelocity(0, 0); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, dead: false, home: x, ramUntil: 0, lastAtk: 0, lockUntil: Infinity });
      let n = 0; while (s.form === '狼' && n++ < 200) step(dt);
      out.push([Math.round(dt), d, s.form, s.maxhp - s.hp]); m.body.enable = false; for (let i = 0; i < 40; i++) step();
    }
    return out;
  });
  assert.equal(r.length, 9); for (const o of r) assert.deepEqual(o.slice(2), ['人', 0], JSON.stringify(r));
});
