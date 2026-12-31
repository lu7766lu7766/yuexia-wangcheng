require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v55 三職差異與平衡、第三下重擊後喘息、鑑定師使勁的動作 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, job, gender = '男版') {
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
  await page.evaluate(async ([job, gender]) => {
    await showSelect();
    S.tutorialDone = true; FOES.off = true; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    pickJob(job); pickGender(gender); startGame();
  }, [job, gender]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    s.hero.setPosition(900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
    for (let i = 0; i < 60; i++) step();
    window.cb = { s, step };
  });
  return page;
}

test('v55 三職實打：戰士最痛範圍大、刺客最快爆擊最高、法師最遠、每秒傷害略低', { timeout: 120000 }, async t => {
  const rows = {};
  await Promise.all(['builder', 'mechanic', 'appraiser'].map(async job => {
    const page = await open(t, job);
    rows[job] = await page.evaluate(() => {
      const { s, step } = cb, m = s.mobs.getChildren().find(m => m.getData('pre') === 'sk');
      const put = x => {
        m.body.enable = true; m.setPosition(x, m.getData('baseY')).setVelocity(0, 0); m.body.updateFromGameObject();
        m.setData({ hp: 1e6, maxhp: 1e6, home: x, dead: false, lockUntil: Infinity });
      };
      /* 去掉運氣：先量不爆擊的傷害，再乘上爆擊的期望值 */
      const st = s.cfg.stats, luck = 1 + st.crit * ((st.critMul || 2) - 1), crit = st.crit, random = Math.random; st.crit = 0; Math.random = () => .5;
      const hits = []; const old = s.damageMob;
      s.damageMob = function (t, dmg, face, crit, stage) { hits.push([s.time.now, dmg, crit, stage]); return old.call(this, t, dmg, face, crit, stage, 0); };
      const settle = () => { for (let i = 0; i < 130; i++) step(); };
      /* 連按不停 24 秒 */
      const t0 = s.time.now; let swings = s.atkSeq;
      while (s.time.now - t0 < 24000) { put(s.hero.x + 85); s.attack(1); step(); }
      swings = s.atkSeq - swings;
      const dealt = hits.reduce((n, h) => n + h[1], 0) * luck; Math.random = random;
      const number = [0, 1, 2].map(k => { const h = hits.filter(h => h[3] === k); return h.reduce((n, x) => n + x[1], 0) / h.length; });
      settle();
      /* 三段各自的最遠觸及 */
      const reach = [0, 1, 2].map(stage => {
        let far = 0;
        for (let d = 60; d <= 640; d += 10) {
          hits.length = 0; s.comboRestUntil = 0; s.comboStage = stage - 1; put(s.hero.x + d); s.startComboStage(stage, 1);
          for (let i = 0; i < 48; i++) { put(s.hero.x + d); step(); }
          if (hits.length) far = d;
          s.clearBoomerang(); s.clearAttacks(); s.atkPoseUntil = 0;
        }
        return far;
      });
      return { number, dps: dealt / 24, rate: swings / 24, hit: dealt / swings, crits: crit, luck, reach, atk: s.cfg.stats.atk };
    });
  }));
  const { builder: b, mechanic: m, appraiser: a } = rows, info = JSON.stringify(rows);
  t.diagnostic(info);
  assert.ok(b.atk > m.atk && m.atk > a.atk, info);
  assert.ok(b.hit > m.hit * 1.3 && b.hit > a.hit * 1.1, '單下傷害：戰士最重 ' + info);
  assert.ok(m.rate > b.rate * 1.2 && b.rate > a.rate * 1.1 && b.rate > 2, '攻速：刺客最快，戰士只稍慢 ' + info);
  assert.ok(b.dps > m.dps && m.dps > a.dps * 1.15 && m.dps < a.dps * 1.7, 'v95 法師遠遠打所以每秒傷害最低，但不能差太多 ' + info);
  assert.ok(m.crits > b.crits * 3 && m.crits >= a.crits * 2 && m.crits <= .25, '刺客爆擊最高，但不是每兩刀就一次 ' + info);
  assert.ok(m.luck > 1.2 && b.luck < 1.1 && a.luck < 1.2, info);
  /* v94 第三下跳出來的每個數字都要比前兩下大（刺客的迴旋刃去、回各一次） */
  for (const r of [b, m, a]) assert.ok(r.number[2] > r.number[0] * 1.1 && r.number[2] > r.number[1] * 1.05, '第三下要看得出比較重 ' + info);
  assert.ok(b.number[2] > b.number[0] * 1.8 && a.number[2] > a.number[0] * 1.8, info);
  for (const i of [0, 1, 2]) {
    assert.ok(a.reach[i] > b.reach[i] * 1.6 && a.reach[i] >= 390 && a.reach[i] <= 480, 'v62 法師仍最遠，但射程普通 ' + info);
    /* v74 依使用者回饋：戰士只打得到鎚頭構得到的地方（數字是到怪物中心，含怪的半身），不再比刺客遠 */
    assert.ok(b.reach[i] >= 120 && b.reach[i] <= 170, '戰士的距離要貼合鐵鎚 ' + info);
  }
});

test('v94 爆擊率：裝備疊滿也不超過 45%，第三下多 15%，扣到負數算 0', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic');
  const r = await page.evaluate(() => ({ base: critRate(.2), heavy: critRate(.2, true), full: critRate(.9), fullHeavy: critRate(.44, true), low: critRate(-.1),
    best: Object.values(JOBS).map(j => j.crit + GEAR.reduce((n, g) => n + Math.max(0, g.mod?.crit || 0), 0)) }));
  assert.deepEqual([r.base, +r.heavy.toFixed(2), r.full, r.fullHeavy, r.low], [.2, .35, .45, .45, 0]);
  assert.ok(Math.max(...r.best) < .5, '裝備加總本身也不離譜 ' + JSON.stringify(r));
});

test('v55 第三下重擊後要喘息：期間不能出普攻但能走動和衝刺，早按不會自己補打、快喘完才按會接上，攻擊鍵顯示冷卻', { timeout: 120000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    const page = await open(t, job);
    const r = await page.evaluate(() => {
      const { s, step } = cb, w = s.weapon(), out = { rest: w.stages[2].rest };
      const third = () => {
        s.comboRestUntil = 0; for (let i = 0; i < 70; i++) step();
        s.attack(1); let guard = 0;
        while (s.comboStage !== 2 && guard++ < 200) { s.attack(1); step(); }
        s.atkBufferUntil = 0; s.comboQueued = false;
        const end = s.comboStageEnd; while (s.time.now < end + 20) step();
        return end;
      };
      /* 不按就不會自己打；喘完才能打 */
      let end = third(), seq = s.atkSeq;
      out.early = s.comboRestUntil - end;
      s.updateCooldownUI(); out.label = document.getElementById('tAtk').getAttribute('aria-label');
      const x = s.hero.x; BattleInput.axisX = -1; for (let i = 0; i < 8; i++) step(); BattleInput.axisX = 0; out.walk = x - s.hero.x;
      while (s.time.now < end + out.rest + 100) step();
      out.idle = s.atkSeq - seq; s.attack(1); out.after = s.atkSeq - seq; out.stage = s.comboStage;
      /* v58 重擊揮出中、喘息前段亂按：不記住，放手後不會自己多打一發（鍵盤與觸控鍵各走一次） */
      s.comboRestUntil = 0; for (let i = 0; i < 70; i++) step();
      s.attack(1); let g0 = 0; while (s.comboStage !== 2 && g0++ < 200) { s.attack(1); step(); }
      end = s.comboStageEnd; seq = s.atkSeq;
      for (let i = 0; s.time.now < end + out.rest - 180; i++) {
        if (i % 6 === 0) { if (i % 12) { BattleInput.attack = true; BattleInput.attackTap = 1; } else s.attack(1); out.mashed = (out.mashed || 0) + 1; }
        step(); BattleInput.attack = false;
      }
      while (s.time.now < end + out.rest + 1200) step();
      out.ghost = s.atkSeq - seq;
      /* 快喘完時才按：剛好在喘完那一刻接上第一段 */
      end = third(); while (s.time.now < end + out.rest - 120) step();
      seq = s.atkSeq; s.attack(1); out.blocked = s.atkSeq - seq;
      while (s.atkSeq === seq && s.time.now < end + 2000) step();
      out.queued = [s.lastAtk - end, s.comboStage];
      /* 快喘完時按了攻擊、馬上變身或變回人形：不會跨形態自己補打一發 */
      out.cross = [];
      for (const back of [false, true]) {
        end = third(); while (s.time.now < end + out.rest - 100) step();
        if (back) { s.form = '蝙蝠'; s.applyFormVisual('蝙蝠'); s.lastAtk = s.time.now - (w.formCd || w.cd) + 80; s.atkBufferUntil = 0; }
        s.attack(1); const held = s.atkBufferUntil > s.time.now; seq = s.atkSeq;
        if (back) s.revertForm('toggle'); else { S.transformMode = 'manual'; s.mana = 100; s.transform('蝙蝠'); }
        const form = s.form; for (let i = 0; i < 60; i++) step();
        out.cross.push([held, form, s.atkSeq - seq]);
        if (s.form !== '人') s.revertForm('toggle'); for (let i = 0; i < 90; i++) step();
      }
      /* 喘息中可以用職技、可以變身攻擊 */
      third(); s.kbDash = false; s.startDash?.(1); out.dash = !!s.dash; s.clearClassActions();
      end = third(); s.applyFormVisual('蝙蝠'); s.form = '蝙蝠'; s.lastAtk = 0; seq = s.atkSeq; s.attack(1); out.form = s.atkSeq - seq; s.revertForm('teacher');
      /* 用過職技後，喘息條仍畫在腳下（職技會移動自己的圖層原點） */
      for (let i = 0; i < 60; i++) step();
      const sk = BattleInput; sk.dash = true; sk.dashTap = 1; for (let i = 0; i < 20; i++) step(); sk.dash = false; for (let i = 0; i < 60; i++) step();
      third(); step(); out.bar = [s.effortFx.x, s.effortFx.y, s.effortFx.commandBuffer.length > 0];
      /* 喘息中先按攻擊、再改按職技：職技馬上出來 */
      s.attack(1); sk.dash = true; sk.dashTap = 1; for (let i = 0; i < 3; i++) step(); out.swap = !!s.dash; sk.dash = false; for (let i = 0; i < 60; i++) step();
      /* 重擊出手前挨打：不罰喘息 */
      s.invulnUntil = 0; s.attack(1); let g2 = 0; while (s.comboStage !== 2 && g2++ < 200) { s.attack(1); step(); }
      out.hadRest = s.comboRestUntil > 0; s.hurtHero(1, s.hero.x + 50); out.hurtRest = s.comboRestUntil; for (let i = 0; i < 90; i++) step();
      /* 前兩下之後沒有喘息 */
      for (let i = 0; i < 90; i++) step(); s.attack(1); out.first = s.comboRestUntil;
      return out;
    });
    const m = job + JSON.stringify(r);
    assert.ok(r.rest >= 200 && r.rest <= 500 && Math.abs(r.early - r.rest) < 1, m);
    assert.match(r.label, /冷卻中/, m);
    assert.ok(r.walk > 5, '喘息時可以走動 ' + m);
    assert.deepEqual([r.idle, r.after, r.stage, r.blocked], [0, 1, 0, 0], m);
    assert.ok(r.mashed >= 5 && r.ghost === 0, '沒再按就不能自己多打一發 ' + m);
    assert.deepEqual(r.cross, [[true, '蝙蝠', 0], [true, '人', 0]], '變身前後不能自己補打 ' + m);
    assert.ok(r.queued[0] >= r.rest - 1 && r.queued[0] < r.rest + 34 && r.queued[1] === 0, m);
    assert.deepEqual([r.dash, r.form, r.first], [true, 1, 0], m);
    assert.deepEqual(r.bar, [0, 0, true], m);
    assert.deepEqual([r.swap, r.hadRest, r.hurtRest], [true, true, 0], m);
    await page.close();
  }
});

test('v57 鑑定師連續普攻要連貫又使勁：蓄力、推出、收回一氣呵成，段與段之間不跳格；重擊後撐杖喘一口再站直；腳底不離地', { timeout: 120000 }, async t => {
  for (const gender of ['男版', '女版']) {
    const page = await open(t, 'appraiser', gender);
    const r = await page.evaluate(() => {
      const { s, step } = cb, out = {};
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const g = c.getContext('2d', { willReadFrequently: true });
      for (const a of ['atk1', 'atk2', 'atk3']) {
        const d = s.motion[a], img = s.textures.get(d.key).getSourceImage(), rows = [];
        for (let i = 0; i < d.n; i++) {
          g.clearRect(0, 0, 512, 512); const cols = img.width / 512; g.drawImage(img, i % cols * 512, Math.floor(i / cols) * 512, 512, 512, 0, 0, 512, 512);
          const p = g.getImageData(0, 0, 512, 512).data; let low = 0, top = 512, head = 0, n = 0;
          for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (p[(y * 512 + x) * 4 + 3] > 90) {
            low = y; if (x < 235) top = Math.min(top, y); /* 頭頂；法杖在 235 px 之後 */
            if (x < 235 && y < top + 30) { head += x; n++; }
          }
          rows.push([low, Math.round(head / n - d.pivot[2 * i]), top]);
        }
        out[a] = { isNew: d.isNew, file: d.file, rows, release: d.events.release, tips: d.tip.map((p, i) => [p[0] - d.pivot[2 * i], p[1]]) };
      }
      /* 按著不放連打一輪半，記下實際播出的每一格 */
      const third = 2, heavy = s.motion.atk3.key, played = [];
      const shown = () => { const k = s.heroVisual.texture.key, at = k.slice(-4) + '/' + s.heroVisual.frame.name; if (played.at(-1) !== at) played.push(at); };
      s.attack(1); for (let i = 0; i < 150; i++) { s.attack(1); step(); shown(); }
      out.played = played;
      for (let i = 0; i < 130; i++) step();
      s.attack(1); let guard = 0;
      while (s.comboStage !== third && guard++ < 200) { s.attack(1); step(); }
      s.atkBufferUntil = 0; s.comboQueued = false;
      while (s.time.now < s.comboStageEnd + 20) step();
      const seen = [], start = s.time.now;
      while (s.time.now < start + 380) { step(); if (s.heroVisual.texture.key === heavy) seen.push(Number(s.heroVisual.frame.name)); }
      out.pant = [...new Set(seen)]; BattleInput.axisX = 1; for (let i = 0; i < 6; i++) step(); BattleInput.axisX = 0;
      out.moved = s.heroVisual.texture.key; return out;
    });
    const m = gender + JSON.stringify(r);
    for (const a of ['atk1', 'atk2', 'atk3']) {
      const { isNew, file, rows, release, tips } = r[a];
      assert.ok(isNew && file.startsWith('assets/hd65/'), m);
      assert.ok(rows.every(([low]) => low >= 478 && low <= 482), '腳底要貼地 ' + m);
      assert.ok(Math.max(...rows.map(q => q[1])) - Math.min(...rows.map(q => q[1])) >= { atk1: 24, atk2: 12, atk3: 40 }[a], '上身要前後擺動、一下比一下用力，不能只有手在動 ' + m);
      assert.ok(tips[release][0] - Math.min(...tips.slice(0, release).map(p => p[0])) > 50, '法杖要用力推出去 ' + m);
    }
    /* 連貫：實際播出的相鄰兩格，頭的位置不能跳；段與段、喘完接回第一下也一樣 */
    const pose = at => { const [a, i] = at.split('/'); return r[a].rows[i]; };
    const jumps = r.played.slice(1).map((at, i) => { const [, x, y] = pose(at), [, u, v] = pose(r.played[i]); return [r.played[i], at, Math.round(Math.hypot(x - u, y - v))]; });
    const worst = jumps.sort((a, b) => b[2] - a[2])[0];
    t.diagnostic(gender + ' 最大跳動 ' + worst + '；頭部前後幅度 ' + ['atk1', 'atk2', 'atk3'].map(a => Math.max(...r[a].rows.map(q => q[1])) - Math.min(...r[a].rows.map(q => q[1]))));
    assert.ok(worst[2] <= 34, '相鄰兩格跳太大 ' + worst);
    const key = 'hero42-appraiser-' + (gender === '男版' ? 'm' : 'f') + '-atk3';
    assert.ok(r.pant.length >= 6 && r.pant.every((f, i) => f >= 13 && (!i || f === r.pant[i - 1] + 1)), '喘息要一格一格往下走，不能來回閃 ' + m);
    assert.notEqual(r.moved, key, '一走動就不再喘 ' + m);
    await page.close();
  }
});
