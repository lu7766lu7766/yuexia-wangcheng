require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v51 戰士大幅度掄鎚：揮幅、方向、不打身後、同一把鎚的殘影、大地之鎚躍起與落地弧線 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(browser, gender, { reduced = false, block = null } = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return block?.test(file) || !fs.existsSync(file) ? route.fulfill({ status: 404 }) : route.fulfill({ path: file });
  });
  await page.goto('http://localhost');
  await page.evaluate(async gender => {
    await showSelect();
    S.tutorialDone = true; FOES.off = false;
    pickJob('builder'); pickGender(gender); startGame();
  }, gender);
  await page.waitForFunction(() => battleScene?.cfg.jobKey === 'builder' && battleScene.sys.isActive() &&
    battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, b = s.hero.body;
    let now = s.time.now;
    s.invulnUntil = Infinity;
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
    const step = (d = 1000 / 120) => phaserGame.step(now += d, d);
    const reset = face => {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity;
      s.hero.setPosition(1500, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
      for (let i = 0; i < 6; i++) step();
    };
    /* 平滑弧線繞肩膀走過的總角度（度，正＝過頂往前） */
    const sweep = face => {
      const p = s.trail?.pts.length > 1 ? s.smoothTrail(s.trail.pts) : [];
      let a = 0;
      for (let i = 1; i < p.length; i++) a += Phaser.Math.Angle.Wrap(
        Math.atan2(p[i - 1].y - p[i - 1].oy, p[i - 1].x - p[i - 1].ox) - Math.atan2(p[i].y - p[i].oy, p[i].x - p[i].ox));
      return face * a * 180 / Math.PI;
    };
    const heads = () => (s.trail?.heads || []).filter(h => h.visible).length;
    window.hs = { s, b, step, reset, sweep, heads, now: () => now };
  });
  return { page, errors };
}

test('v51 普攻三段都是大幅度掄動：每段弧線 ≥170°，方向正確，光痕不早於命中窗，並帶同一把鎚的殘影', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  await Promise.all(['男版', '女版'].map(async gender => {
    const { page, errors } = await open(browser, gender);
    const rows = await page.evaluate(() => {
      const { s, step, reset, sweep, heads, now } = hs, out = [];
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) {
        reset(face);
        s.startComboStage(stage);
        const hit = s.attacks.at(-1), t0 = now(), r = { face, stage, max: 0, heads: 0, early: false };
        while (now() < t0 + 260) {
          step();
          const a = sweep(face);
          if (now() < hit.hitStart && s.trail?.pts.length) r.early = true;
          if (Math.abs(a) > Math.abs(r.max)) r.max = a;
          r.heads = Math.max(r.heads, heads());
        }
        for (let i = 0; i < 40; i++) step();
        r.left = heads() + (s.trail?.g.commandBuffer.length || 0);
        out.push(r);
      }
      return out;
    });
    for (const r of rows) {
      const m = gender + JSON.stringify(r);
      assert.ok(r.stage === 1 ? r.max <= -170 : r.max >= 170, '揮幅與方向 ' + m);
      assert.equal(r.early, false, '光痕不早於命中窗 ' + m);
      assert.ok(r.heads >= 3, '沿弧線看得到鎚頭 ' + m);
      assert.equal(r.left, 0, '收招後拖影清乾淨 ' + m);
    }
    assert.deepEqual(errors, []);
  }));
});

test('v51 往背後蓄力不會打到身後的敵人與燭台', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  await Promise.all(['男版', '女版'].map(async gender => {
    const { page, errors } = await open(browser, gender);
    const rows = await page.evaluate(() => {
      const { s, step, reset } = hs, out = [], [mob] = s.mobs.getChildren();
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) for (const dy of [30, 70, 130]) for (const dt of [1000 / 120, 34, 250, 'edge']) {
        reset(face);
        mob.body.enable = true; mob.body.moves = false; mob.setData({ hp: 1000, lockUntil: Infinity });
        mob.setPosition(1500 - face * 95, GROUND_Y - dy); mob.body.updateFromGameObject();
        mob.setPosition(mob.x + (1500 - face * 70 - (face > 0 ? mob.body.right : mob.body.left)), mob.y); mob.body.updateFromGameObject();
        s.startComboStage(stage);
        const hit = s.attacks.at(-1);
        if (dt === 'edge') { /* 有一幀剛好落在命中窗開始後 0.5 ms：下一幀不可回頭拿背後的蓄力格當掃掠起點 */
          step(hit.hitStart + .5 - hs.now());
          for (let i = 0; i < 16; i++) step(1000 / 60);
        } else for (let t = 0; t < 320; t += dt) step(dt);
        out.push({ face, stage, dy, dt, hit: hit.hitSet.has(mob) });
        mob.body.enable = false;
      }
      return out;
    });
    assert.deepEqual(rows.filter(r => r.hit), [], gender);
    assert.deepEqual(errors, []);
  }));
});

test('v51 大地之鎚：高高躍起、鎚子由背後掄到地面，落地才出弧線，腳回到地面；減少動態效果時沒有鎚頭殘影', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  await Promise.all([['男版', false], ['女版', false], ['男版', true]].map(async ([gender, reduced]) => {
    const { page, errors } = await open(browser, gender, { reduced });
    const rows = await page.evaluate(() => {
      const { s, step, reset, sweep, heads, now } = hs, out = [];
      for (const face of [1, -1]) {
        reset(face);
        s.magicReadyAt = 0; s.mana = 100;
        s.startMagic(face);
        const cast = s.cast, r = { face, reduced: s.fxReduced, lift: 0, early: false, heads: 0, arc: 0, landLift: null, gap: null };
        while (now() < cast.end + 400) {
          step();
          r.lift = Math.max(r.lift, s.actionLift);
          if (!cast.landed && s.trail?.pts.length) r.early = true;
          if (cast.landed && r.landLift === null) {
            r.landLift = s.actionLift;
            const q = s.motion.quake, tip = s.motionTip(q, q.events.impact, s.hero.body.center.x, s.hero.body.bottom, face, 0);
            r.gap = Math.hypot(s.trail.pts[0].x - tip.x, s.trail.pts[0].y - tip.y);
          }
          r.arc = Math.max(r.arc, sweep(face)); r.heads = Math.max(r.heads, heads());
        }
        r.left = heads() + (s.trail?.g.commandBuffer.length || 0);
        out.push(r);
      }
      return out;
    });
    for (const r of rows) {
      const m = gender + JSON.stringify(r);
      assert.ok(r.lift >= 70 && r.landLift === 0, '躍起與落地 ' + m);
      assert.ok(!r.early && r.arc >= 170 && r.gap <= 8, '落地才出弧線、弧線接到鎚頭 ' + m);
      assert.ok(r.reduced ? r.heads === 0 : r.heads >= 3, m);
      assert.equal(r.left, 0, m);
    }
    assert.equal(rows[0].reduced, reduced);
    assert.deepEqual(errors, []);
  }));
});

test('v51 同一把鎚：殘影缺檔時照常出招；新動作圖每一格人物與鎚子都完整留在格內', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await open(browser, '男版', { block: /hammer-m\.webp$/ });
  const r = await page.evaluate(() => {
    const { s, step, reset, heads } = hs;
    reset(1); s.startComboStage(2);
    let n = 0; for (let i = 0; i < 30; i++) { step(); n = Math.max(n, heads()); }
    const cut = [];
    for (const [a, m] of Object.entries(s.motion)) {
      if (!/^(atk|quake)/.test(a)) continue;
      const img = s.textures.get(m.key).getSourceImage(), c = document.createElement('canvas'); c.width = c.height = 512;
      const x = c.getContext('2d', { willReadFrequently: true }), cols = img.width / 512;
      for (let i = 0; i < m.n; i++) {
        x.clearRect(0, 0, 512, 512); x.drawImage(img, i % cols * 512, Math.floor(i / cols) * 512, 512, 512, 0, 0, 512, 512);
        for (const box of [[0, 0, 512, 1], [0, 0, 1, 512], [511, 0, 1, 512], [0, 511, 512, 1]])
          if (x.getImageData(...box).data.some((v, k) => k % 4 === 3 && v > 24)) cut.push(a + i);
      }
    }
    return { n, pts: s.trail.pts.length, cut, isNew: ['atk1', 'atk2', 'atk3', 'quake'].every(a => s.motion[a].isNew) };
  });
  assert.deepEqual([r.n, r.isNew, r.cut], [0, true, []]);
  assert.deepEqual(errors, []);
});

test('v51 大地之鎚的弧線與鎚頭殘影不畫過柵欄與橋中線', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  await Promise.all(['男版', '女版'].map(async gender => {
    const { page, errors } = await open(browser, gender);
    const rows = await page.evaluate(() => {
      const { s, b, step, now } = hs, fence = s.fenceZone.body, out = [];
      for (const [name, x, face, wall] of [['柵欄左', fence.left - 45, 1, fence.left], ['柵欄右', fence.right + 45, -1, fence.right],
        ['橋左', DEMO.bridgeGap[0] - 25, 1, BRIDGE_MID], ['橋右', DEMO.bridgeGap[1] + 25, -1, BRIDGE_MID]]) {
        s.clearAttacks(); s.cast = null; s.clearQuake(); s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody();
        for (let i = 0; i < 20; i++) step();
        s.magicReadyAt = 0; s.mana = 100; s.startMagic(face);
        const cast = s.cast, r = { name, cast: !!cast, drawn: 0, over: -Infinity };
        let hooked = null;
        while (cast && now() < cast.end + 200) {
          step();
          const tr = s.trail;
          if (tr && tr !== hooked) {
            hooked = tr;
            const fill = tr.g.fillPoints;
            tr.g.fillPoints = function (pts, ...a) { for (const p of pts) { r.drawn++; r.over = Math.max(r.over, face * (p.x - wall)); } return fill.call(this, pts, ...a); };
          }
          for (const h of tr?.heads || []) if (h.visible) { r.over = Math.max(r.over, face * (h.x - wall)); r.heads = (r.heads || 0) + 1; }
        }
        out.push(r);
      }
      return out;
    });
    for (const r of rows) assert.ok(r.cast && r.drawn > 0 && r.over <= .5, gender + JSON.stringify(r));
    assert.deepEqual(errors, []);
  }));
});
