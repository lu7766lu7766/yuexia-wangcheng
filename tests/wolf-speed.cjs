require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v54 狼衝：越衝越快到 10 倍、鏡頭跟得上、高速撞到實物會彈回 */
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

test('v54 按住越衝越快，0.92 秒到原速 10 倍，助跑比 v54 略長；各職業與等級、各種幀率走的距離一致；鏡頭一直看得到狼', { timeout: 90000 }, async t => {
  for (const [job, base, level] of [['builder', 480, 1], ['mechanic', 640, 1], ['appraiser', 560, 1], ['mechanic', 784, 3]]) {
    const page = await open(t, job, level);
    const r = await page.evaluate(() => {
      const { s, step, place } = ws, out = { v: [], at: {}, off: [] };
      place(100); BattleInput.wolf = true; s.transform('狼');
      for (let i = 0; i < 90 && !s.autoForm?.bounce && s.form === '狼'; i++) {
        const x = s.hero.x; step();
        if (s.autoForm && !s.autoForm.bounce) out.v.push((s.hero.x - x) * 60);
        const cam = s.cameras.main; out.off.push(Math.round(s.hero.x - cam.scrollX));
      }
      out.width = s.cameras.main.width;
      for (const dt of [1000 / 144, 1000 / 60, 1000 / 20, 100]) {
        place(100); BattleInput.wolf = true; s.transform('狼');
        const t0 = s.time.now; while (s.time.now - t0 < 920) step(dt);
        out.at[Math.round(dt)] = [s.time.now - t0, s.hero.x];
      }
      return out;
    });
    const m = job + JSON.stringify(r), top = Math.max(...r.v);
    assert.ok(Math.abs(top / base - 10) < .1, '急速要是原速 10 倍 ' + m);
    assert.ok(r.v[1] < base * 1.2, '起步是原速 ' + m);
    const rising = r.v.slice(1, 42); /* 最後一步可能是撞牆前的短步 */
    assert.ok(rising.every((v, i) => !i || v > rising[i - 1]), '要一路變快 ' + m);
    assert.ok(r.off.every(x => x > 40 && x < r.width - 40), '狼不能衝出畫面 ' + m);
    /* 同一時間點推算回來的位置相同（急速段每毫秒走 base/100） */
    const ref = Object.values(r.at).map(([ms, x]) => x - (ms - 920) * base / 100);
    assert.ok(Math.max(...ref) - Math.min(...ref) < 4, '距離不能隨幀率改變 ' + JSON.stringify(r.at));
    /* v54 助跑 3.2 倍原速（0.8 秒）；現在約 3.7 倍，只多一點點 */
    const runup = (ref[0] - 100) / base; assert.ok(runup > 3.5 && runup < 3.9, runup + m);
    await page.close();
  }
});

test('v54 高速撞到鐵柵欄與場地盡頭會彈回來，不穿牆、不掉進斷橋；低速碰到只會停下', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = [];
    const fence = s.fenceZone.body;
    for (const dt of [1000 / 60, 50, 100, 250]) for (const hold of [true, false])
      for (const [name, x, face, lo, hi] of [['柵欄', 1200, 1, 3781, fence.left - 32], ['左邊界', 2500, -1, 36, 400]]) {
        place(x, face); BattleInput.wolf = true; s.transform('狼');
        let hit = null, back = 0, high = 0, low = 0, wrong = false, bounces = 0, was = false;
        for (let t = 0; t < 3500 && s.form === '狼'; t += dt) {
          step(dt);
          const b = s.autoForm?.bounce;
          if (b && !was) { bounces++; hit ??= b.x; if (!hold) BattleInput.wolf = false; }
          was = !!b;
          if (hit !== null) { back = Math.max(back, (hit - s.hero.x) * face); high = Math.max(high, b ? b.y - s.hero.y : 0); }
          low = Math.max(low, s.hero.body.bottom); wrong ||= face > 0 ? s.hero.x > hi + .01 : s.hero.x < lo - .01;
        }
        BattleInput.wolf = false; for (let i = 0; i < 40; i++) step();
        out.push({ name, dt: Math.round(dt), hold, hit, bounces, back: Math.round(back), high: Math.round(high), low, wrong, end: s.hero.x, safe: s.hero.x >= lo && s.hero.x <= hi, form: s.form });
      }
    /* 低速：貼近柵欄起跑，不彈 */
    place(fence.left - 120); BattleInput.wolf = true; s.transform('狼');
    let slow = false; for (let i = 0; i < 60 && s.form === '狼'; i++) { step(); slow ||= !!s.autoForm?.bounce; }
    /* 頂著柵欄一直按，不會累積速度後突然彈開 */
    place(fence.left - 33); BattleInput.wolf = true; s.transform('狼');
    let push = false; for (let i = 0; i < 90; i++) { step(); push ||= !!s.autoForm?.bounce; }
    BattleInput.wolf = false;
    return { out, slow, push, form: s.form };
  });
  for (const o of r.out) {
    const m = JSON.stringify(o);
    assert.ok(o.hit !== null && !o.wrong && o.safe && o.form === '人' && o.low <= 471, m);
    assert.ok(o.back >= 90 && o.back <= 180, '要明顯彈回 ' + m);
    if (o.dt < 100) assert.ok(o.high > 30, '彈回時離地 ' + m);
    assert.ok(o.bounces === 1, '彈一次就好，不會在牆邊抖個不停 ' + m);
  }
  assert.deepEqual([r.slow, r.push, r.form], [false, false, '人']);
});

test('v54 急速撞到 Boss 會造成傷害並彈回來，不會穿過去', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = [];
    s.tweens.killTweensOf(s.boss);
    for (const dt of [1000 / 60, 100]) for (const face of [1, -1]) {
      s.boss.body.enable = true; s.boss.setData({ hp: 500, dead: false, ramUntil: 0 });
      const bx = face > 0 ? 2100 : 1400; place(face > 0 ? 150 : 3350, face); s.boss.setPosition(bx, 370); s.boss.body.updateFromGameObject();
      BattleInput.wolf = true; s.transform('狼');
      let hit = null, through = false;
      for (let t = 0; t < 1500; t += dt) {
        s.boss.setPosition(bx, 370).setVelocity(0, 0); step(dt);
        if (s.autoForm?.bounce && hit === null) { hit = s.autoForm.bounce.x; BattleInput.wolf = false; }
        through ||= (s.hero.x - bx) * face > 0;
      }
      out.push({ dt: Math.round(dt), face, hit, through, dealt: 500 - s.boss.getData('hp') });
    }
    return out;
  });
  for (const o of r) assert.ok(o.hit !== null && !o.through && o.dealt === 12, JSON.stringify(o));
});

test('v54 急速衝過小怪：撞傷並直接穿過，不會彈回', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = [];
    const all = s.mobs.getChildren().slice(), kinds = [...new Set(all.map(m => m.getData('pre')))];
    for (const pre of kinds) for (const dt of [1000 / 60, 100]) {
      const m = all.find(m => m.getData('pre') === pre);
      place(300); m.body.enable = true; m.setPosition(2700, m.getData('baseY')); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, home: 2700, lastAtk: 0, lockUntil: s.time.now + 5000, ramUntil: 0 });
      BattleInput.wolf = true; s.transform('狼');
      let bounced = false, v = 0;
      while (s.hero.x < 3000 && s.form === '狼') { step(dt); bounced ||= !!s.autoForm?.bounce; v = s.autoForm?.v / s.autoForm?.top; }
      out.push({ pre, dt: Math.round(dt), x: s.hero.x, bounced, v, dealt: 500 - m.getData('hp') });
      m.body.enable = false;
    }
    return out;
  });
  assert.equal(r.length, 8);
  for (const o of r) assert.ok(o.x >= 3000 && !o.bounced && o.v > .95 && o.dealt === 12, JSON.stringify(o));
});

test('v54 衝刺、煞車、彈回途中暫停或卡住數秒，回來不會瞬移；換場景鏡頭狀態歸零', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place, jump } = ws, out = [];
    for (const [name, x, frames, keep] of [['起步', 300, 5, true], ['急速', 300, 58, true], ['急速後放開', 300, 58, false], ['斷橋上', 3540, 12, false], ['彈回中', 1300, 66, true]]) {
      place(x); BattleInput.wolf = true; s.transform('狼');
      for (let i = 0; i < frames; i++) step();
      const from = s.hero.x, bounce = !!s.autoForm.bounce, gap = s.overBridgeGap(from), v = s.autoForm.v;
      if (!keep) BattleInput.wolf = false;
      jump(5000);
      out.push({ name, bounce, gap, moved: Math.abs(s.hero.x - from), limit: Math.max(1500, v * 1.3) / 60 /* 正常一幀的距離；短衝起步約 21 px */ });
      BattleInput.wolf = false; let low = 0;
      for (let i = 0; i < 90; i++) { step(); low = Math.max(low, s.hero.body.bottom); }
      Object.assign(out.at(-1), { low, form: s.form });
    }
    place(300); BattleInput.wolf = true; s.transform('狼'); for (let i = 0; i < 55; i++) step();
    const during = s.wolfCam; BattleInput.wolf = false;
    s.scene.restart(); step(); step();
    return { out, during, after: battleScene.wolfCam };
  });
  const by = Object.fromEntries(r.out.map(o => [o.name, o]));
  assert.ok(by['斷橋上'].gap && by['彈回中'].bounce, JSON.stringify(r));
  for (const o of r.out) assert.ok(o.moved <= o.limit && o.low <= 471 && o.form === '人', JSON.stringify(o));
  assert.ok(r.during > .8 && r.after === 0, JSON.stringify([r.during, r.after]));
});
