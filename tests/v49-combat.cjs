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
    await showSelect(); S.tutorialDone = true; S.calmMode = false;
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
    appraiser: { atk1: 420, atk2: 460, atk3: 540 },
  };
  for (const [job, limits] of Object.entries(budget)) {
    for (const g of ['m', 'f']) {
      for (const [act, maxTotal] of Object.entries(limits)) {
        const ms = data[`${job}-${g}`][act].ms;
        const total = ms.reduce((a, b) => a + b, 0);
        assert.ok(total <= maxTotal * 1.1, `${job}-${g} ${act} total=${total}`);
        assert.ok(ms.every(v => v >= 33 && v <= 120), `${job}-${g} ${act} ms=${JSON.stringify(ms)}`);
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
        assert.ok(frame >= 2, label + ' 仍在蓄力');
        assert.ok(fwd(frame) > 100, label + ' 扳手尚未伸到身前：' + fwd(frame));
      }
      assert.ok(fwd(frame) > 60, label + ' 武器端不在身前：' + fwd(frame));
    }
  }
});
