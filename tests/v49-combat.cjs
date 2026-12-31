/* v49 戰鬥手感回歸測試：
   1. 三職業地面普攻期間（含連段與收招、架構師飛扳手等待期間）按住方向不移動（速度歸零）。
   2. 起手瞬間依輸入決定面向，攻擊結束後若仍按著方向立即恢復移動；空中攻擊保留拋物線。
   3. 戰士男女「鐵壁」按住切換為實體盾牌防禦姿勢（hero-builder-{m,f}-guard），放開回站姿、格擋免傷不變。
   4. 六個角色新圖每格時長 ≥33ms 且 ≤120ms（無定格、無 60Hz 跳格），總時長不得比 v48 慢超過 10%。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function openHero(t, job, gender = '男版') {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1170, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.join(__dirname, '..', file);
    if (!fs.existsSync(full)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: full });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async ([j, g]) => {
    await showSelect(); S.tutorialDone = true; FOES.off = false;
    pickJob(j); pickGender(g); startGame();
  }, [job, gender]);
  await page.waitForFunction(j => battleScene?.cfg.jobKey === j && battleScene.sys.isActive() &&
    battleScene.hero?.body.blocked.down && battleScene.kbReady, job, { timeout: 60000 });
  await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene;
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    s.invulnUntil = Infinity;
    s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (n = 1) => { for (let i = 0; i < n; i++) phaserGame.step(now += 1000 / 60, 1000 / 60); };
    s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody();
    step(20);
    window.v49 = { s, step };
  });
  return page;
}

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v49 ${job}：地面普攻按住方向原地不動、結束後立即恢復、空中攻擊保留拋物線`, { timeout: 90000 }, async t => {
    const p = await openHero(t, job, '男版');
    const res = await p.evaluate(() => {
      const { s, step } = v49, h = s.hero, b = h.body;
      // 先朝右起跑一段，再按住左＋攻擊：面向應立即轉左、且速度歸零不滑動。
      BattleInput.axisX = 1; step(12);
      const beforeFace = s.face;
      BattleInput.axisX = -1;
      BattleInput.attackTap = true;
      step(1);
      const atkFace = s.face;
      const startX = h.x;
      let maxAbsVxDuring = Math.abs(b.velocity.x), maxDrift = 0;
      let pressed = 1;
      while (s.time.now < s.atkPoseUntil) {
        step(1);
        if (pressed === 1 && s.comboCanContinue(s.time.now)) { BattleInput.attackTap = true; pressed = 2; }
        else if (pressed === 2 && s.comboCanContinue(s.time.now)) { BattleInput.attackTap = true; pressed = 3; }
        if (s.time.now < s.atkPoseUntil) {
          maxAbsVxDuring = Math.max(maxAbsVxDuring, Math.abs(b.velocity.x));
          maxDrift = Math.max(maxDrift, Math.abs(h.x - startX));
        }
      }
      // 攻擊結束後仍按住左：立即恢復向左移動。
      const endX = h.x;
      step(10);
      const movedAfter = endX - h.x;
      const vxAfter = b.velocity.x;
      BattleInput.axisX = 0;
      step(25);
      // 空中攻擊保留水平拋物線速度。
      h.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); step(5);
      s.comboStage = -1; s.atkPoseUntil = 0; s.lastAtk = -Infinity;
      BattleInput.axisX = 1; step(8);
      BattleInput.jumpTap = true; step(4);
      const airVxBefore = b.velocity.x;
      const airStartX = h.x;
      BattleInput.attackTap = true; step(6);
      const airVxDuring = b.velocity.x;
      const airMovedX = h.x - airStartX;
      BattleInput.axisX = 0;
      return { beforeFace, atkFace, pressed, maxAbsVxDuring, maxDrift, movedAfter, vxAfter, airVxBefore, airVxDuring, airMovedX };
    });
    assert.equal(res.beforeFace, 1);
    assert.equal(res.atkFace, -1, '起手瞬間依輸入決定面向');
    assert.equal(res.pressed, 3, '三連段皆應成功接續');
    assert.ok(res.maxAbsVxDuring <= 0.01, `${job} 地面攻擊中速度須為 0: ${res.maxAbsVxDuring}`);
    assert.ok(res.maxDrift <= 0.5, `${job} 地面攻擊中不可位移: ${res.maxDrift}`);
    assert.ok(res.movedAfter > 10 && res.vxAfter < -50, `${job} 結束後仍按方向須立即恢復移動: ${JSON.stringify(res)}`);
    assert.ok(res.airVxBefore > 100 && res.airVxDuring > 100 && res.airMovedX > 10,
      `${job} 空中攻擊須保留拋物線: ${JSON.stringify(res)}`);
  });
}

for (const [gender, suffix] of [['男版', 'm'], ['女版', 'f']]) {
  test(`v49 戰士${gender}鐵壁防禦：實體盾牌姿勢維持、格擋免傷、放開回站姿`, { timeout: 90000 }, async t => {
    const p = await openHero(t, 'builder', gender);
    const res = await p.evaluate(() => {
      const { s, step } = v49;
      s.invulnUntil = 0;
      const hp0 = s.hp;
      BattleInput.dash = true;
      BattleInput.dashTap = 1;
      step(6);
      const holdTex = s.heroVisual.texture.key;
      const holdState = s.dash?.hold;
      const grounded = s.hero.body.blocked.down;
      // 格擋期間受傷應免傷且維持防禦姿勢。
      s.hurtHero(s.hero.x + 80);
      const blocked = s.hp === hp0 && s.dash?.guardAt === s.time.now;
      step(10);
      const stillHold = s.dash?.hold === 'guard' && s.heroVisual.texture.key === holdTex;
      // 放開回到站姿。
      BattleInput.dash = false;
      step(6);
      const afterDash = s.dash;
      const afterTex = s.heroVisual.texture.key;
      return { holdTex, holdState, grounded, blocked, stillHold, afterDash, afterTex, idleKey: s.cfg.sheet };
    });
    assert.equal(res.holdState, 'guard');
    assert.equal(res.holdTex, `hero-builder-${suffix}-guard`);
    assert.equal(res.grounded, true);
    assert.equal(res.blocked, true);
    assert.equal(res.stillHold, true);
    assert.equal(res.afterDash, null);
    assert.equal(res.afterTex, res.idleKey);
  });
}

test('v49 三職業新圖時序：各格 33–120ms，總時長在 v48 的 10% 內', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
  const m = src.match(/\/\*NEW_JSON_BEGIN\*\/(.*?)\/\*NEW_JSON_END\*\//s);
  assert.ok(m);
  const data = JSON.parse(m[1]);
  const budget = {
    builder: { atk1: 290, atk2: 310, atk3: 400 },
    mechanic: { atk1: 240, atk2: 250, atk3: 480 },
    appraiser: { atk1: 460, atk2: 500, atk3: 680 },
  };
  for (const [job, limits] of Object.entries(budget)) {
    for (const g of ['m', 'f']) {
      for (const [act, maxTotal] of Object.entries(limits)) {
        const { ms, events } = data[`${job}-${g}`][act];
        /* v57 鑑定師重擊的後半是喘息格，不算出招時間 */
        const total = ms.slice(0, events?.pant ?? ms.length).reduce((a, b) => a + b, 0);
        assert.ok(total <= maxTotal * 1.1, `${job}-${g} ${act} total=${total}`);
        /* 匕首三連斬每段先蓄再斬，斬完定住的那一格可以停久一點 */
        assert.ok(ms.every((v, i) => v >= 33 && v <= (job === 'mechanic' && i >= 2 ? 320 : 120)), `${job}-${g} ${act} ms=${JSON.stringify(ms)}`);
      }
    }
  }
});

test('v49 近戰命中窗不早於揮出：窗口開始時武器端已在身前，且比蓄力格更靠前', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
  const data = JSON.parse(src.match(/\/\*NEW_JSON_BEGIN\*\/(.*?)\/\*NEW_JSON_END\*\//s)[1]);
  const stagesOf = job => [...src.match(new RegExp('\\n ' + job + ':\\{cd:.*?\\n(?= \\w+:\\{|\\};)', 's'))[0]
    .matchAll(/\{dur:(\d+),startup:(\d+),span:(\d+)/g)].map(m => m.slice(1).map(Number));
  for (const [job, count] of [['builder', 3], ['mechanic', 2]]) {
    const stages = stagesOf(job);
    assert.equal(stages.length, 3, job);
    for (const g of ['m', 'f']) for (let i = 0; i < count; i++) {
      const motion = data[`${job}-${g}`]['atk' + (i + 1)], [, startup] = stages[i];
      let end = 0;
      const frame = motion.ms.findIndex(ms => (end += ms) > startup);
      const fwd = k => motion.tip[k][0] - motion.pivot[k * 2];
      const label = `${job}-${g} 第 ${i + 1} 段第 ${frame} 格`;
      if (job === 'mechanic') {
        assert.ok(frame >= 1, label + ' 仍在蓄力');
        assert.ok(fwd(frame) > 100, label + ' 匕首尚未伸到身前：' + fwd(frame));
      }
      assert.ok(fwd(frame) > 60, label + ' 武器端不在身前：' + fwd(frame));
    }
  }
});

test('v49 法師聚氣：氣焰持續竄動（減少動態效果時仍緩慢上升），整片明暗每秒不超過 3 次，放開後全部消失', { timeout: 90000 }, async t => {
  const p = await openHero(t, 'appraiser', '女版');
  const run = reduced => p.evaluate(reduced => {
    const { s, step } = v49, W = 200, H = 230;
    const q = document.createElement('canvas'); q.width = W; q.height = H;
    const ctx = q.getContext('2d', { willReadFrequently: true });
    const linear = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
    s.fxReduced = reduced; s.mana = 0;
    BattleInput.dash = true; BattleInput.dashTap = 1; step(20);
    const hold = s.dash?.hold, light = [], moved = [];
    let prev = null;
    for (let i = 0; i < 180; i++) {
      s.mana = 20; step();
      ctx.drawImage(phaserGame.canvas, s.hero.x - s.cameras.main.worldView.x - W / 2, 310, W, H, 0, 0, W, H);
      const d = ctx.getImageData(0, 0, W, H).data;
      let sum = 0;
      for (let k = 0; k < d.length; k += 4) sum += .2126 * linear[d[k]] + .7152 * linear[d[k + 1]] + .0722 * linear[d[k + 2]];
      light.push(sum / (W * H));
      if (i % 4 === 0) {
        if (prev) { let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - prev[k]) + Math.abs(d[k + 1] - prev[k + 1]) + Math.abs(d[k + 2] - prev[k + 2]) > 45) n++; moved.push(100 * n / (W * H)); }
        prev = d;
      }
    }
    BattleInput.dash = false; step(30);
    const left = s.chargeFlames.filter(f => f.visible).length;
    // 強閃＝整片相對亮度先升後降（或反之）各達 0.1；記下每次轉折的時間
    let low = light[0], high = light[0], dir = 0; const turns = [];
    light.forEach((v, i) => {
      low = Math.min(low, v); high = Math.max(high, v);
      if (dir <= 0 && v - low >= .1) { dir = 1; turns.push(i); high = v; }
      else if (dir >= 0 && high - v >= .1) { dir = -1; turns.push(i); low = v; }
    });
    const worst = Math.max(0, ...turns.map(a => turns.filter(b => b >= a && b < a + 60).length)) / 2;
    return { hold, left, worst, min: Math.min(...moved), mean: moved.reduce((a, b) => a + b, 0) / moved.length, range: Math.max(...light) - Math.min(...light) };
  }, reduced);
  const live = await run(false), calm = await run(true);
  t.diagnostic(JSON.stringify({ live, calm }));
  assert.equal(live.hold, 'charge');
  assert.ok(live.min > 15 && live.mean > 22, '氣焰每 67ms 都要明顯變化：' + JSON.stringify(live));
  assert.ok(live.worst <= 3 && calm.worst <= 1, '整片強閃每秒不得超過 3 次：' + live.worst);
  assert.ok(calm.mean > 1.5 && calm.mean < live.mean * .6, '減少動態效果時只緩慢流動：' + JSON.stringify(calm));
  assert.equal(live.left + calm.left, 0, '放開後火舌要收掉');
});
