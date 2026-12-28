require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v52 狼衝：不穿柵欄、點一下短衝不耗魔、按住一直衝到魔力用完、過橋中途放開不掉下去 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, options = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', ...options });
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
  await page.evaluate(async () => {
    await showSelect();
    S.tutorialDone = true; FOES.off = true; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    pickJob('builder'); pickGender('男版'); startGame();
  });
  await page.waitForFunction(() => battleScene?.cfg.jobKey === 'builder' && battleScene.sys.isActive() &&
    battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    let now = 0;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const place = (x, y = GROUND_Y, face = 1) => {
      BattleInput.wolf = false; BattleInput.axisX = 0;
      if (s.form !== '人') s.revertForm('teacher');
      s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
      if (y === GROUND_Y) for (let i = 0; i < 5; i++) step();
      s.mana = 100; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
    };
    window.wd = { s, step, place, freeze: () => { phaserGame.loop.sleep(); now = s.time.now; } };
  });
  return page;
}

test('v52 狼不能穿過鐵柵欄：貼著、隔一段距離、空中、左右兩向、一鍵與手動、各種幀率、按住與點按', { timeout: 120000 }, async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => {
    const { s, step, place, freeze } = wd, out = []; freeze();
    const fence = s.fenceZone.body, c = fence.center.x;
    for (const mode of ['auto', 'manual']) for (const dt of [1000 / 60, 100, 250]) for (const hold of [false, true])
      for (const gap of [21, 24, 32, 40, 90, 200]) for (const face of [1, -1]) for (const lift of [0, 60, 150]) {
        S.transformMode = mode;
        const x = c - face * (18 + gap);
        place(x, GROUND_Y - lift, face);
        BattleInput.wolf = hold; if (mode === 'manual') BattleInput.axisX = face;
        s.transform('狼');
        let crossed = s.form !== '狼';
        for (let t = 0; t < 900; t += dt) { step(dt); crossed ||= (s.hero.x - c) * face > 0; }
        BattleInput.wolf = false; BattleInput.axisX = 0;
        if (mode === 'manual') s.revertForm('toggle');
        for (let i = 0; i < 20; i++) step();
        if (crossed || (s.hero.x - c) * face > 0) out.push([mode, dt, hold, gap, face, lift, s.hero.x]);
      }
    S.transformMode = 'auto';
    /* 霧照樣能穿過 */
    place(c - 60); s.transformCdUntilByForm['霧'] = 0; s.transform('霧'); BattleInput.axisX = 1;
    for (let i = 0; i < 60; i++) step();
    BattleInput.axisX = 0;
    return { out, mist: s.hero.x > c };
  });
  assert.deepEqual(bad, { out: [], mist: true });
});

test('v52 點一下短衝約 280 px 不耗魔；按住一直衝、只耗不回，魔力用完才變回，之後不會自己再衝', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place, freeze } = wd; freeze();
    place(400);
    BattleInput.wolf = true; s.transform('狼'); step(); step(); BattleInput.wolf = false;
    const t0 = s.autoForm.start; while (s.form === '狼') step();
    const tap = { d: s.hero.x - 400, ms: s.time.now - t0, mana: s.mana };
    place(100);
    BattleInput.wolf = true; s.transform('狼');
    const h0 = s.time.now, xs = [], manas = [];
    /* 反覆掉頭，一直在場地中間跑到魔力用完 */
    for (let i = 0; i < 700 && s.form === '狼'; i++) {
      if (s.hero.x > 1700) BattleInput.axisX = -1; else if (s.hero.x < 900) BattleInput.axisX = 1;
      step(); xs.push(s.hero.x); manas.push(s.mana);
    }
    BattleInput.axisX = 0;
    const hold = { ms: s.time.now - h0, d: xs.reduce((n, x, i) => n + (i ? Math.abs(x - xs[i - 1]) : 0), 0), mana: s.mana, form: s.form, rise: manas.slice(0, -1).some((m, i) => i && m > manas[i - 1]) };
    for (let i = 0; i < 120; i++) step();
    hold.again = s.form !== '人';
    /* 半途放開 */
    place(300); BattleInput.wolf = true; s.transform('狼');
    for (let i = 0; i < 40; i++) step();
    const x = s.hero.x, mid = s.mana, form = s.form; BattleInput.wolf = false; let stop = 0; while (s.form === '狼' && stop < 60) { step(); stop++; }
    const release = { form, after: s.form, moved: s.hero.x - x, stop, mid };
    /* 反推轉向 */
    place(1200); BattleInput.wolf = true; s.transform('狼');
    for (let i = 0; i < 30; i++) step();
    const turnAt = s.hero.x; BattleInput.axisX = -1;
    for (let i = 0; i < 50; i++) step();
    const turn = s.hero.x < turnAt - 100 && s.face === -1;
    /* 失焦或暫停會放開 */
    BattleInput.wolf = true; dispatchEvent(new Event('blur')); const cleared = BattleInput.wolf;
    return { tap, hold, release, turn, cleared };
  });
  const m = JSON.stringify(r);
  assert.ok(Math.abs(r.tap.d - 280) < 25 && r.tap.ms >= 440 && r.tap.ms < 500 && r.tap.mana === 100, m);
  assert.ok(r.hold.form === '人' && r.hold.mana < 1 && !r.hold.rise && !r.hold.again, m);
  /* 100 魔力 ÷ 每秒 15 ＋ 起步 0.45 秒 ≈ 7.1 秒 */
  assert.ok(r.hold.ms > 6900 && r.hold.ms < 7600 && r.hold.d > 6000, m);
  assert.ok(r.release.form === '狼' && r.release.after === '人' && r.release.moved < 260 && r.release.stop <= 14 && r.release.mid < 99, m);
  assert.ok(r.turn && !r.cleared, m);
});

test('v52 狼衝過斷橋：按住一路衝過、橋上放開或魔力用完都會先到對岸；按住撞柵欄就停在柵欄前', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place, freeze } = wd, out = []; freeze();
    const [left, right] = DEMO.bridgeGap;
    for (const [name, x, face, y] of [['左到右', left - 400, 1, GROUND_Y], ['右到左', right + 100, -1, GROUND_Y], ['空中', left - 330, 1, GROUND_Y - 120]])
      for (const how of ['按住', '放開', '魔力用完', '點一下']) for (const dt of [1000 / 60, 100]) {
        place(x, y, face);
        const start = how === '點一下' ? (face > 0 ? left - 200 : right + 100) : x;
        if (start !== x) place(start, y, face);
        BattleInput.wolf = true; s.transform('狼');
        let low = 0;
        for (let t = 0; t < 2600; t += dt) {
          if (how === '點一下') BattleInput.wolf = false;
          if (s.overBridgeGap(s.hero.x)) { if (how === '放開') BattleInput.wolf = false; if (how === '魔力用完') s.mana = 0; }
          step(dt); low = Math.max(low, s.hero.body.bottom);
          if (how !== '按住' && s.form === '人' && t > 700) break;
          if (how === '按住' && face < 0 && s.hero.x < left - 60) BattleInput.wolf = false;
        }
        BattleInput.wolf = false; for (let i = 0; i < 30; i++) step();
        out.push([name, how, dt, face > 0 ? s.hero.x > right - 21 && s.hero.x < s.fenceZone.body.left : s.hero.x < left + 21, low <= GROUND_Y + 1, s.form, Math.round(s.hero.x)]);
      }
    /* 從高台衝出去會落地，不會一直浮在空中 */
    const p = DEMO.platform; place(p.x1 + 60, p.top, -1); for (let i = 0; i < 5; i++) step();
    BattleInput.wolf = true; s.transform('狼'); for (let i = 0; i < 75; i++) step();
    const fell = [s.hero.y > p.top + 20, s.hero.y <= GROUND_Y]; BattleInput.wolf = false;
    return { out, fell };
  });
  for (const row of r.out) assert.deepEqual(row.slice(3, 6), [true, true, '人'], JSON.stringify(row));
  assert.deepEqual(r.fell, [true, true]);
});

test('v52 實際按鍵與觸控：鍵盤 1 或手機狼鍵按住持續衝、放開就變回人形', { timeout: 60000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const cdp = await page.context().newCDPSession(page);
  for (const kind of ['鍵盤', '觸控']) {
    await page.evaluate(() => { wd.place(300); updateSkillUI(); });
    const box = await page.locator('.t-wolf').boundingBox();
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (kind === '鍵盤') await page.keyboard.down('1'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForFunction(() => battleScene.autoForm && battleScene.time.now > battleScene.autoForm.until + 400 && battleScene.mana < 95);
    assert.equal(await page.evaluate(() => battleScene.form), '狼', kind);
    if (kind === '鍵盤') await page.keyboard.up('1'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => battleScene.form === '人');
    assert.ok(await page.evaluate(() => battleScene.mana > 5 && battleScene.hero.x > 700), kind);
  }
});
