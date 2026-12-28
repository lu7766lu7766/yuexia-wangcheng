require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v61 蝠與霧：點一下持續變身、上下左右控制、持續耗魔、再點一次變回；霧比蝠慢 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job = 'mechanic', opt = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', ...opt }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async j => { await showSelect(); S.tutorialDone = true; FOES.off = true; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test'); pickJob(j); pickGender('男版'); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep();
    let now = s.time.now;
    const step = (n = 1, d = 1000 / 60) => { for (let i = 0; i < n; i++) { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); } };
    const stick = (x = 0, y = 0) => { BattleInput.axisX = x; BattleInput.axisY = y; };
    const place = (x = 1200, y = GROUND_Y) => { stick(); BattleInput.jump = false; if (s.form !== '人') s.revertForm('teacher'); s.transformCdUntilByForm = {}; s.mana = 100; s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); step(40); s.mana = 100; };
    window.fl = { s, step, stick, place, high: () => GROUND_Y - s.hero.body.bottom };
  });
  return page;
}

for (const job of ['builder', 'mechanic', 'appraiser']) test(`${job}：蝠與霧點一下持續變身、四個方向都能控制、放開停在空中、霧比蝠慢`, { timeout: 60000 }, async t => {
  const page = await open(t, job);
  const r = await page.evaluate(() => {
    const { s, step, stick, place, high } = fl, out = {};
    for (const form of ['蝙蝠', '霧']) for (const lv of [1, 3]) {
      S.relicLevels.bat = S.relicLevels.mist = lv; place(1700); s.transform(form); step(90);
      const o = out[form + lv] = { after: s.form, high: high() };
      const go = (x, y) => { s.mana = 100; const a = [s.hero.x, high()]; stick(x, y); step(30); const v = [s.hero.body.velocity.x, -s.hero.body.velocity.y]; stick(); step(25); return { d: [s.hero.x - a[0], high() - a[1]], v }; };
      o.right = go(1, 0); o.left = go(-1, 0); o.up = go(0, -1); o.down = go(0, .9);
      const h0 = high(), x0 = s.hero.x; s.mana = 100; let lo = 1e9, hi = -1e9; for (let i = 0; i < 180; i++) { step(); lo = Math.min(lo, high()); hi = Math.max(hi, high()); }
      o.hover = [hi - lo, Math.abs(s.hero.x - x0)]; o.drain = 100 - s.mana; o.still = s.form;
      s.transform(form); step(); o.back = s.form; step(90); o.landed = high(); o.moves = s.hero.body.blocked.down;
    }
    S.relicLevels.bat = S.relicLevels.mist = 1; return out;
  });
  for (const [k, o] of Object.entries(r)) {
    const m = k + JSON.stringify(o), form = k.slice(0, -1);
    assert.equal(o.after, form, '1.5 秒後仍在變身 ' + m); assert.ok(o.high > 15, '變身先離地 ' + m);
    assert.ok(o.right.d[0] > 40 && Math.abs(o.right.d[1]) < 12 && o.left.d[0] < -40, m);
    assert.ok(o.up.d[1] > 40 && o.down.d[1] < -40 && Math.abs(o.up.d[0]) < 3, m);
    assert.ok(o.hover[0] < 14 && o.hover[1] < 2, '放開就停在空中 ' + m);
    assert.ok(o.drain > 10 && o.still === form, '持續耗魔 ' + m);
    assert.ok(o.back === '人' && Math.abs(o.landed) < 1 && o.moves, '再點一次變回並落地 ' + m);
  }
  for (const lv of [1, 3]) for (const [dir, axis] of [['right', 0], ['up', 1]])
    assert.ok(r['霧' + lv][dir].v[axis] < r['蝙蝠' + lv][dir].v[axis] * .7, '霧明顯比蝠慢 ' + dir + lv);
});

test('魔力用完自動變回並先提醒；連續點兩下不會互相抵消；蝠霧可以互換；變回後不會自己跳', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, stick, place, high } = fl, out = {};
    place(); s.transform('霧'); let n = 0, warn = ''; while (s.form === '霧' && n < 1200) { step(); n++; if (!warn && /快用完/.test($('tutorialMsg').textContent)) warn = s.mana; }
    out.mist = [n / 60, warn, $('tutorialMsg').textContent]; step(120); out.fell = high();
    place(); s.transform('蝙蝠'); s.transform('蝙蝠'); out.double = s.form; step(30); s.transform('霧'); out.swap = s.form; step(30); s.transform('蝙蝠'); out.swap2 = s.form;
    BattleInput.jump = true; step(40); s.transform('蝙蝠'); const y = high(); let top = y; for (let i = 0; i < 90; i++) { step(); top = Math.max(top, high()); } out.jump = top - y;
    BattleInput.jump = false; place(1700); s.transform('狼'); step(60); out.wolf = s.form;
    return out;
  });
  assert.ok(r.mist[0] > 4.5 && r.mist[0] < 7 && r.mist[1] < 25 && r.mist[1] > 20 && /魔力耗盡/.test(r.mist[2]), JSON.stringify(r));
  assert.deepEqual([r.fell, r.double, r.swap, r.swap2, r.wolf], [0, '蝙蝠', '霧', '蝙蝠', '人'], JSON.stringify(r));
  assert.ok(r.jump < 40, '按住「上」時變回，只有原本的餘速，不會多跳一下 ' + JSON.stringify(r));
});

test('三種變身各有用處：霧穿柵欄但上不了高台、過不了斷橋；蝠都飛得過；柵欄裡變回不卡住；陽台邊平飛不卡', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, stick, place, high } = fl, out = {}; for (const p of s.shardPickups) if (p.id !== 'demo-platform') p.taken = true; // 免得撿碎片的提示蓋掉要驗的提示
    const fly = (form, x, y, n, x0) => { place(x0); s.transform(form); stick(0, y); step(100); stick(x, 0); for (let i = 0; i < n; i++) { s.mana = 100; step(); } stick(); };
    fly('霧', 1, 0, 90, DEMO.fenceX - 70); out.fence = s.hero.x > DEMO.fenceX + 40;
    fly('霧', 0, -1, 1, 4080); let top = 0; stick(.6, -1); for (let i = 0; i < 200; i++) { s.mana = 100; step(); top = Math.max(top, high()); } out.mistTop = top; out.mistShard = s.shardPickups.some(p => p.id === 'demo-platform' && p.taken); out.mistMsg = $('tutorialMsg').textContent;
    s.transform('霧'); let best = 0; for (let i = 0; i < 60; i++) { BattleInput.jumpTap = i % 6 === 0; stick(1, 0); step(); best = Math.max(best, high()); } out.mistJump = best;
    fly('霧', 1, 0, 200, 3560); out.mistBridge = s.hero.x <= BRIDGE_MID;
    fly('蝙蝠', 1, 0, 90, 3560); out.batBridge = s.hero.x > DEMO.bridgeGap[1];
    place(3560); s.transform('蝙蝠'); stick(1, 0); step(30); stick(0, 1); step(80); out.gap = [s.hero.x > DEMO.bridgeGap[0], high()]; stick(1, 0); step(80); out.gapOut = [s.hero.x > DEMO.bridgeGap[1], high() >= 0];
    fly('蝙蝠', 1, -1, 0, 4080); stick(1, 0); step(50); stick(); s.transform('蝙蝠'); step(90); out.platform = Math.round(high());
    for (const dx of [-15, 15]) for (const to of ['霧', '蝙蝠', '狼']) { place(DEMO.fenceX - 100); s.transform('霧'); step(20); s.hero.x = DEMO.fenceX + dx; s.syncHeroBody(); s.transform(to); step(20); const b = s.hero.body, f = s.fenceZone.body; (out.stuck ||= []).push(s.form !== '霧' && (b.right <= f.left + 1 || b.left >= f.right - 1)); }
    const b0 = BALCONIES[0]; out.ledge = [];
    for (const off of [2, 8, 13]) { place(b0.x1 - 90); s.transform('蝙蝠'); s.hero.setPosition(b0.x1 - 90, b0.top + off).setVelocity(0, 0); s.syncHeroBody(); stick(1, 0); step(70); out.ledge.push(s.hero.x > b0.x2); }
    place(b0.x1 + 60, b0.top - 90); s.transform('蝙蝠'); stick(0, 1); step(90); out.stand = Math.round(b0.top - s.hero.body.bottom);
    return out;
  });
  const m = JSON.stringify(r);
  assert.ok(r.fence && r.mistBridge && r.batBridge, m);
  assert.equal(r.mistShard, false, '高台的碎片要用蝠拿 ' + m);
  assert.ok(r.mistTop > 225 && r.mistTop < 256 && /高台/.test(r.mistMsg) && r.mistJump < 256, m);
  assert.ok(r.gap[0] && Math.abs(r.gap[1]) < 1 && r.gapOut.every(Boolean), m);
  assert.equal(r.platform, 260, m); assert.ok(r.stuck.every(Boolean), m); assert.ok(r.ledge.every(Boolean), m); assert.equal(r.stand, 0, m);
});

test('掉幀也守得住高度與地面；霧換狼再二段跳、二段跳頂點變霧都上不了高台；蝠最高不被上方按鈕遮住', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const r = await page.evaluate(() => {
    const { s, step, stick, place, high } = fl, out = { cap: [], sink: [], wolf: [], jump: [] }, shard = s.shardPickups.find(p => p.id === 'demo-platform');
    grantAbility('airJump', 'test');
    S.relicLevels.mist = S.relicLevels.bat = 3; let peak = 0, low = 0; s.physics.world.on('worldstep', () => { if (s.flying) { peak = Math.max(peak, high()); low = Math.min(low, high()); } });
    for (const dt of [1000 / 60, 50, 100, 150]) {
      place(4170); s.transform('霧'); stick(0, -1); peak = 0; for (let i = 0; i < 3000 / dt; i++) { s.mana = 100; step(1, dt); } out.cap.push(peak);
      place(3560); s.transform('蝙蝠'); stick(1, 0); while (s.hero.x < DEMO.bridgeGap[0] + 40) step(); stick(0, 1); low = 0; for (let i = 0; i < 2000 / dt; i++) { s.mana = 100; step(1, dt); } out.sink.push(low); s.transform('蝙蝠');
      place(4060); s.transform('霧'); stick(0, -1); for (let i = 0; i < 2200 / dt; i++) { s.mana = 100; step(1, dt); } s.face = 1; stick(1, 0); s.transform('狼');
      let best = 0; for (let i = 0; i < 1500 / dt; i++) { if (s.form === '人') BattleInput.jumpTap = true; step(1, dt); best = Math.max(best, high()); } out.wolf.push(best);
      place(4200); BattleInput.jump = BattleInput.jumpTap = true; step(20); BattleInput.jump = false; step(); BattleInput.jump = BattleInput.jumpTap = true; let vy = -1; for (let i = 0; i < 40 && vy < 0; i++) { step(); vy = s.hero.body.velocity.y; } BattleInput.jump = false;
      const at = high(); s.transform('霧'); best = at; for (let i = 0; i < 1500 / dt; i++) { step(1, dt); best = Math.max(best, high()); } out.jump.push([at, best]);
    }
    out.shard = shard.taken; place(1200); s.transform('蝙蝠'); stick(0, -1); step(120); s.mana = 100; const c = document.querySelector('#phaser-wrap canvas').getBoundingClientRect(), cam = s.cameras.main;
    out.batY = c.top + (s.hero.body.center.y - cam.worldView.y) * c.height / cam.worldView.height; out.bar = $('btnMenu').getBoundingClientRect().bottom; out.high = high();
    return out;
  });
  const m = JSON.stringify(r);
  assert.ok(r.cap.every(v => v > 230 && v < 241), m); assert.ok(r.sink.every(v => v > -1), m);
  assert.ok(r.wolf.every(v => v < 256), m); assert.ok(r.jump.every(([a, b]) => a > 235 && b < 256), m);
  assert.equal(r.shard, false, m); assert.ok(r.high > 290 && r.high < 301 && r.batY > r.bar + 20, m);
});

test('飛行中上推搖桿、按 ↑ 是往上飛，不會進門；變回人形才能進門', { timeout: 60000 }, async t => {
  const page = await open(t);
  const setup = form => page.evaluate(form => { const { s, step, place } = fl, d = s.doorSprites.find(d => roomUnlock(d.id).open); place(d.x); s.transform(form); step(20); s.updateDoorPrompt(); return fl.high(); }, form);
  for (const form of ['蝙蝠', '霧']) {
    const from = await setup(form);
    await page.keyboard.down('ArrowUp');
    const r = await page.evaluate(() => { fl.step(40); return [battleScene.form, fl.high(), $('view-room').classList.contains('hidden'), battleScene.nearDoor && battleScene.heroMark.kind]; });
    await page.keyboard.up('ArrowUp');
    assert.ok(r[0] === form && r[1] > from + 60 && r[2] && r[3] === null, JSON.stringify([from, r]));
  }
});

test('手機觸控：點蝠鍵變身、放手仍在、搖桿上推升高、再點一次變回', { timeout: 60000 }, async t => {
  const page = await open(t, 'appraiser', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await page.evaluate(() => { fl.place(); updateSkillUI(); });
  for (const [sel, form] of [['.t-bat', '蝙蝠'], ['.t-mist', '霧']]) {
    await page.locator(sel).tap();
    const a = await page.evaluate(() => { fl.step(60); return [battleScene.form, fl.high()]; });
    const cdp = await page.context().newCDPSession(page), box = await page.locator('#joyBase').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 40 }] });
    const up = await page.evaluate(() => { fl.step(40); updateSkillUI(); return [battleScene.form, fl.high()]; });
    const label = await page.locator(sel).getAttribute('aria-label');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.locator(sel).tap();
    const end = await page.evaluate(() => { const f = battleScene.form; fl.place(); return f; });
    assert.deepEqual([a[0], up[0], end], [form, form, '人']);
    assert.ok(up[1] > a[1] + 60 && /再按變回人形/.test(label), JSON.stringify([a, up, label]));
  }
});
