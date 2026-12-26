/* v60 鑑定師真的在跳（蹲→躍起→收腿→俯身→蹲落）、三職二段跳、變身依完成房數解鎖 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, gender, { save, noArt } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    if (url.pathname === '/game.js') return route.fulfill({contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(__dirname, '../game.js'), 'utf8').replace('TRIAL={on:true}', 'TRIAL={on:false}')}); /* 驗正式版的解鎖規則 */
    return fs.existsSync(file) && !(noArt && /hd65\/hero-appraiser-[mf]-jump/.test(file)) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  if (save) { await page.evaluate(s => sessionStorage.setItem('wangcheng-live', JSON.stringify(s)), save); await page.reload(); }
  await page.evaluate(async ([j, g]) => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); pickGender(g); startGame(); }, [job, gender]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  /* 變身圖改成解鎖（或第一次變身）時才抓：這些案例中途才開放變身，先把三種形態載好 */
  await page.evaluate(() => Promise.all(Object.keys(FORM_ASSETS).map(k => battleScene.loadFormArt(k))));
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.invulnUntil = Infinity;
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const settle = (x = 900, y = GROUND_Y) => { BattleInput.jump = false; s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 40; i++) step(); };
    const press = (hold = true) => { BattleInput.jump = false; step(); BattleInput.jump = hold; BattleInput.jumpTap = true; step(); };
    window.cb = { s, step, settle, press, high: () => GROUND_Y - s.hero.body.bottom };
  });
  return page;
}

for (const gender of ['女版', '男版']) test(`v60 ${gender}鑑定師跳躍：先蹲再躍起、空中換三種以上姿勢、衣襬會動、蹲著落地，身高與站姿一致`, { timeout: 60000 }, async t => {
  const page = await open(t, 'appraiser', gender);
  const r = await page.evaluate(() => {
    const { s, step, settle, high } = cb, v = s.heroVisual, log = []; settle();
    BattleInput.jump = BattleInput.jumpTap = true;
    for (let i = 0; i < 75; i++) {
      step();
      const jump = v.texture.key === s.heroJumpSheet;
      log.push({ t: i, f: jump ? +v.frame.name : -1, high: high(), feet: GROUND_Y - v.y - s.heroVisualLift, angle: v.angle, scale: v.scaleY, vy: s.hero.body.velocity.y });
    }
    return { log, idle: FORM_BODY['人'].display / s.heroPoses[s.cfg.sheet][0] };
  });
  const { log } = r, at = n => log.filter(x => x.f === n), msg = JSON.stringify(log.map(x => [x.f, Math.round(x.high)]));
  assert.equal(log[0].f, 0, '按下的那一幀就蹲 ' + msg);
  assert.ok(log[0].vy < -700, '身體立刻離地，沒有輸入延遲');
  assert.ok(at(0).every(x => x.high > 5 ? x.feet < x.high * .25 : true), '蹲的時候腳還踩在地上');
  assert.ok(at(0).length >= 2 && at(0).length <= 5, '蹲只佔起跳的一瞬間 ' + msg);
  for (const pair of [[1, 2], [3, 4], [5, 6], [7, 8]]) assert.ok(pair.every(n => at(n).length), '每種姿勢的兩格都輪到 ' + pair + msg);
  assert.ok(Math.max(...at(1).concat(at(2)).map(x => x.t)) < Math.min(...at(7).concat(at(8)).map(x => x.t)), '先躍起後俯身');
  const land = log.findIndex((x, i) => i > 10 && x.high < 1);
  assert.ok(log.slice(land + 1, land + 7).every(x => x.f === 9), '落地先蹲 ' + msg);
  assert.equal(log.at(-1).f, -1, '蹲完站起來');
  assert.ok(new Set(log.filter(x => x.f > 0).map(x => Math.round(x.angle))).size > 5, '傾角跟著跳躍連續變化');
  assert.ok(Math.abs(at(3).at(-1).scale / r.idle - 1) < .02, '空中和站著一樣大');
});

test('v60 鑑定師跳躍圖缺圖時照樣能跳、能二段跳', { timeout: 60000 }, async t => {
  const page = await open(t, 'appraiser', '女版', { noArt: true });
  const top = await page.evaluate(() => { const { s, step, settle, press, high } = cb; settle(); press(); let m = 0; for (let i = 0; i < 24; i++) step(); press(); for (let i = 0; i < 60; i++) { step(); m = Math.max(m, high()); } return m; });
  assert.ok(top > 220, String(top));
});

for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版']) test(`v60 二段跳（${gender}${job}）：空中再按一次、每次離地只有一次、落地恢復，高度到不了蝠的平台`, { timeout: 60000 }, async t => {
  const page = await open(t, job, gender);
  const r = await page.evaluate(() => {
    const { s, step, settle, press, high } = cb, out = {};
    const run = n => { let m = 0; for (let i = 0; i < n; i++) { step(); m = Math.max(m, high()); } return m; };
    settle(); press(); out.single = run(80);
    /* 在每個時機按第二下，找最高 */
    out.tops = [];
    for (let at = 4; at <= 40; at += 3) { settle(); press(); run(at); press(); const used = s.airJumped; out.tops.push([at, used, run(100)]); }
    settle(); press(); run(24); press(); run(14); const vy = s.hero.body.velocity.y; press(); out.third = s.hero.body.velocity.y >= vy - 1; run(100);
    settle(); press(); run(20); press(); out.again = s.airJumped; run(100); out.reset = !s.airJumped;
    /* 輕點第二下跳得比較低 */
    settle(); press(); run(24); press(false); out.tap = run(100);
    /* 快落地時按：留給落地後的正常一跳 */
    settle(); press(); while (high() > 45 || s.hero.body.velocity.y < 0) step(); press(); out.saved = !s.airJumped; out.buffered = run(40);
    /* 走出平台後沒跳過：空中可以跳一次 */
    settle(900, GROUND_Y - 200); s.hero.setPosition(900, GROUND_Y - 200).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 9; i++) step(); s.coyoteUntil = 0; press(); out.fall = s.airJumped && s.hero.body.velocity.y < -400; run(100);
    /* 受擊硬直中不能 */
    settle(); press(); run(20); s.hurtUntil = s.time.now + 300; press(); out.hurt = s.airJumped; run(100);
    /* 架構師翻一圈後角度回正 */
    settle(); press(); run(24); press(); let spin = 0; for (let i = 0; i < 30; i++) { step(); spin = Math.max(spin, Math.abs(s.heroVisual.angle)); } out.spin = spin; out.after = Math.abs(s.heroVisual.angle); run(80);
    out.left = s.children.list.filter(o => o.name === 'air-step').length;
    out.platform = GROUND_Y - DEMO.platform.top;
    return out;
  });
  const msg = JSON.stringify(r), best = Math.max(...r.tops.map(x => x[2]));
  assert.ok(best > r.single * 1.4, '二段跳要明顯更高 ' + msg);
  assert.ok(best < r.platform, '不能取代蝠 ' + msg);
  assert.ok(r.third && r.again && r.reset, '只有一次、落地恢復 ' + msg);
  assert.ok(r.tap < best - 25, '輕點較低 ' + msg);
  assert.ok(r.saved && r.buffered > 100, '快落地的按鍵接成正常跳躍 ' + msg);
  assert.ok(r.fall, '走下平台也能用 ' + msg);
  assert.equal(r.hurt, false, '受擊中不能 ' + msg);
  assert.equal(r.left, 0, '踏點特效有收掉');
  if (job === 'mechanic') { assert.ok(r.spin > 150, '架構師翻身 ' + msg); assert.ok(r.after < 12, '翻完回正 ' + msg); } else assert.ok(r.spin < 60, msg);
});

test('v60 二段跳：鍵盤與手機跳躍鍵都能用，變成狼時沒有', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic', '男版');
  const key = async () => { await page.keyboard.press('Space'); };
  await page.evaluate(() => cb.settle()); await key(); await page.evaluate(() => { for (let i = 0; i < 12; i++) cb.step(); });
  assert.equal(await page.evaluate(() => cb.s.airJumped), false);
  await key(); await page.evaluate(() => { for (let i = 0; i < 3; i++) cb.step(); });
  assert.equal(await page.evaluate(() => cb.s.airJumped), true);
  assert.equal(await page.evaluate(() => {
    const { s, step, settle, press } = cb; for (let i = 0; i < 90; i++) step();
    S.relicOverride = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; settle(); s.transform('狼'); for (let i = 0; i < 5; i++) step();
    press(); for (let i = 0; i < 8; i++) step(); press(); return s.form === '狼' && !s.airJumped;
  }), true);
});

test('v60 變身：完成 1／2／3 間房依序解鎖狼、霧、蝠；老師收回仍有效；舊存檔進場就補上並告知', { timeout: 60000 }, async t => {
  const page = await open(t, 'appraiser', '女版', { save: { cls: '112', started: true, tutorialDone: true, classes: { 112: { lit: ['pro-01', 'pro-02'], relics: { wolf: true, mist: false, bat: false } } } } });
  assert.deepEqual(await page.evaluate(() => ['wolf', 'mist', 'bat'].map(relicUnlocked)), [true, true, false], '舊存檔進場補上霧');
  /* v82 告知改成長廊字幕＋鍵閃一下（記在 S.told），不再是一行系統訊息 */
  assert.equal(await page.evaluate(() => S.told.includes('mist') && !S.told.includes('bat')), true);
  const r = await page.evaluate(() => {
    const out = [], all = ROOMS.map(r => r.id);
    for (let n = 0; n <= 3; n++) { S.lit.length = 0; S.lit.push(...all.slice(0, n)); S.relics.wolf = S.relics.mist = S.relics.bat = false; S.relicOverride = { wolf: null, mist: null, bat: null }; checkRelicUnlocks(true); updateSkillUI(); out.push(['wolf', 'mist', 'bat'].map(relicUnlocked).filter(Boolean).length); }
    S.relicOverride.bat = false; out.push(relicUnlocked('bat'));
    S.lit.length = 0; S.boss = 0; S.relics.wolf = S.relics.mist = S.relics.bat = false; S.relicOverride.bat = null; checkRelicUnlocks(false); out.push(['wolf', 'mist', 'bat'].every(relicUnlocked));
    return out;
  });
  assert.deepEqual(r, [0, 1, 2, 3, false, true]);
});

test('v60 二段跳的取得條件：測試期間全開；關掉測試開關後，完成 4 間房（或 Boss 倒下）才有', { timeout: 60000 }, async t => {
  const page = await open(t, 'builder', '女版');
  const r = await page.evaluate(() => {
    const { s, step, settle, press } = cb, all = ROOMS.map(r => r.id), out = {};
    const can = () => { settle(); press(); for (let i = 0; i < 20; i++) step(); press(); const used = s.airJumped; for (let i = 0; i < 90; i++) step(); return used; };
    S.lit.length = 0; S.boss = 100; out.trial = [AIR_JUMP.trial, can()];
    AIR_JUMP.trial = false; S.lit.push(...all.slice(0, 3)); out.three = can();
    setMsg(awardRoom(ROOMS[3]).message); out.said = $('tutorialMsg').textContent; out.four = can();
    S.lit.length = 0; S.boss = 0; out.boss = can(); renderRelicPanel(); out.panel = $('relicPanel').textContent; return out;
  });
  assert.deepEqual([r.trial, r.three, r.four, r.boss], [[true, true], false, true, true], JSON.stringify(r));
  assert.match(r.said, /月影之靴/); assert.match(r.panel, /二段跳・月影之靴：可以使用/);
});

test('v60 二段跳翻不過鐵柵欄，也跳不過斷橋（仍要靠霧與狼／蝠）', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic', '男版');
  const r = await page.evaluate(() => {
    const { s, step } = cb;
    const go = x0 => {
      let best = -1e9;
      for (const run of [20, 60, 100, 140]) for (const at of [18, 24, 30]) {
        BattleInput.jump = false; BattleInput.axisX = 0; s.hero.setPosition(x0 - run, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 12; i++) step();
        BattleInput.axisX = 1; for (let i = 0; i < 6; i++) step(); BattleInput.jump = BattleInput.jumpTap = true; for (let i = 0; i < at; i++) step();
        BattleInput.jump = false; step(); BattleInput.jump = BattleInput.jumpTap = true;
        for (let i = 0; i < 80; i++) { step(); best = Math.max(best, s.hero.x); }
      }
      return best;
    };
    return { fence: go(DEMO.fenceX - 40), wall: s.fenceZone.body.left, bridge: go(DEMO.bridgeGap[0] - 20), mid: BRIDGE_MID };
  });
  assert.ok(r.fence < r.wall && r.bridge <= r.mid + 1, JSON.stringify(r));
});
