/* v53 狼衝：全程低姿態、撞得到飛行小怪且不會被反打、等距殘影、耗魔更低 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, job = 'builder', options = {}) {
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
  await page.evaluate(async job => {
    await showSelect();
    S.tutorialDone = true; S.calmMode = false; S.relicOverride = { wolf: true, bat: true, mist: true };
    pickJob(job); pickGender('男版'); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const place = x => {
      BattleInput.wolf = false;
      if (s.form !== '人') s.revertForm('teacher');
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
      for (let i = 0; i < 5; i++) step();
      s.mana = 100; s.hp = s.maxhp; s.invulnUntil = 0; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
      s.fxGhosts.forEach(g => { g.active = false; g.spr.setVisible(false); });
    };
    window.wl = { s, step, place };
  });
  return page;
}

test('v53 狼全程低姿態：六格頭背同高、腳底同一條線，身長是身高的兩倍以上', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = wl;
    const boxes = [];
    const src = s.textures.get('form-wolf-sheet').getSourceImage(), n = src.width / 640;
    const c = document.createElement('canvas'); c.width = 640; c.height = 512;
    const g = c.getContext('2d', { willReadFrequently: true });
    for (let k = 0; k < n; k++) {
      g.clearRect(0, 0, 640, 512); g.drawImage(src, k * 640, 0, 640, 512, 0, 0, 640, 512);
      const a = g.getImageData(0, 0, 640, 512).data;
      let x0 = 640, x1 = 0, y0 = 512, y1 = 0;
      for (let y = 0; y < 512; y++) for (let x = 0; x < 640; x++) if (a[(y * 640 + x) * 4 + 3] > 60) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      boxes.push([x0, y0, x1, y1]);
    }
    s.mobs.getChildren().forEach(m => m.body.enable = false);
    place(300); BattleInput.wolf = true; s.transform('狼');
    const seen = new Set(), feet = [];
    for (let i = 0; i < 60; i++) { step(); seen.add(s.heroVisual.frame.name); feet.push(s.heroVisual.y); }
    return { boxes, seen: seen.size, feet: [Math.min(...feet), Math.max(...feet)], scale: s.heroVisual.scaleY };
  });
  const m = JSON.stringify(r);
  assert.equal(r.boxes.length, 6, m);
  const tops = r.boxes.map(b => b[1]);
  assert.ok(Math.max(...tops) - Math.min(...tops) <= 12, '頭背高度不能一高一低 ' + m);
  for (const [x0, y0, x1, y1] of r.boxes) assert.ok(y1 >= 486 && y1 <= 491 && (x1 - x0) / (y1 - y0) > 2, m);
  assert.equal(r.seen, 6, m);
  assert.ok(r.feet[0] === r.feet[1] && 230 * r.scale < 72, m);
});

test('v53 狼衝撞傷每一種小怪（含飛行），撞擊時不會反被近身打傷；信件照樣會痛', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = wl, out = [];
    const all = s.mobs.getChildren().slice(), kinds = [...new Set(all.map(m => m.getData('pre')))];
    for (const pre of kinds) for (const dt of [1000 / 60, 100]) for (const hold of [false, true]) {
      all.forEach(m => { if (m.body) m.body.enable = false; });
      const m = all.find(m => m.active && m.getData('pre') === pre);
      place(300);
      m.body.enable = true; m.setPosition(500, m.getData('baseY')); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, home: 500, lastAtk: 0, lockUntil: 0, ramUntil: 0, telegraphUntil: 0 });
      BattleInput.wolf = hold; s.transform('狼');
      const hp0 = s.hp;
      for (let t = 0; t < 430; t += dt) step(dt);
      out.push([pre, Math.round(dt), hold, 500 - m.getData('hp'), hp0 - s.hp]);
    }
    /* 自然漂浮一整個週期，任何高度都撞得到（漂浮速度相位不同，最高會比出生點高約 30） */
    const drift = [];
    for (const pre of kinds.filter(k => k !== 'sk')) for (const up of [-30, -20, -10, 0, 10]) {
      const m = all.find(m => m.active && m.getData('pre') === pre);
      place(300);
      m.body.enable = true; m.setPosition(500, m.getData('baseY') + up); m.body.updateFromGameObject();
      m.setData({ hp: 500, home: 500, lastAtk: 0, lockUntil: s.time.now + 5000, ramUntil: 0 }); m.setVelocity(0, 0);
      s.transform('狼');
      for (let i = 0; i < 26; i++) step();
      drift.push([pre, up, 500 - m.getData('hp')]); m.body.enable = false;
    }
    /* 陽台上的狼不會隔著石板撞到地面的骷髏 */
    const ledge = s.ledges.find(p => GROUND_Y - p.top > 100), sk = all.find(m => m.active && m.getData('pre') === 'sk');
    place(300); s.hero.setPosition(ledge.x1 + 20, ledge.top); s.syncHeroBody(); for (let i = 0; i < 4; i++) step();
    sk.body.enable = true; sk.setPosition((ledge.x1 + ledge.x2) / 2, sk.getData('baseY')); sk.body.updateFromGameObject();
    sk.setData({ hp: 500, lockUntil: s.time.now + 5000, ramUntil: 0 });
    const stood = s.hero.y === ledge.top; s.transform('狼'); for (let i = 0; i < 20; i++) step();
    const through = [stood, 500 - sk.getData('hp')]; sk.body.enable = false;
    /* 狼壓著小怪來回衝一秒，也不會被近身打傷 */
    all.forEach(m => { if (m.body) m.body.enable = false; });
    const m = all.find(m => m.active && m.getData('pre') === 'sk');
    place(700); m.body.enable = true; m.setPosition(760, m.getData('baseY')); m.setData({ hp: 500, lastAtk: 0, lockUntil: 0, ramUntil: 0 });
    BattleInput.wolf = true; s.transform('狼');
    for (let i = 0; i < 120; i++) { BattleInput.axisX = s.hero.x > m.x + 60 ? -1 : s.hero.x < m.x - 60 ? 1 : 0; step(); }
    const brawl = { form: s.form, hurt: s.maxhp - s.hp, dealt: 500 - m.getData('hp') };
    BattleInput.axisX = 0; m.body.enable = false;
    place(300); BattleInput.wolf = true; s.transform('狼'); step(); s.hurtHero(10, 999);
    return { kinds, out, drift, through, brawl, letter: s.maxhp - s.hp };
  });
  assert.deepEqual([...r.kinds].sort(), ['gargoyle', 'grimoire', 'imp', 'sk'], JSON.stringify(r.kinds));
  for (const row of r.out) assert.deepEqual(row.slice(3), [12, 0], JSON.stringify(row));
  for (const row of r.drift) assert.equal(row[2], 12, '飄到高點也要撞得到 ' + JSON.stringify(row));
  assert.deepEqual(r.through, [true, 0], '陽台上不能撞到樓下 ' + JSON.stringify(r.through));
  assert.ok(r.brawl.form === '狼' && r.brawl.hurt === 0 && r.brawl.dealt >= 24, JSON.stringify(r.brawl));
  assert.equal(r.letter, 10);
});

test('v54 狼影只在急速時出現：等距、銀藍色、停下後消失；減少動態效果時不畫', { timeout: 60000 }, async t => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await open(t, 'mechanic', { reducedMotion });
    const r = await page.evaluate(() => {
      const { s, step, place } = wl, out = {};
      s.mobs.getChildren().forEach(m => m.body.enable = false);
      const trail = () => s.fxGhosts.filter(g => g.active && g.spr.tintTopLeft === 0x6f9dff && g.ttl >= 260).sort((a, b) => a.born - b.born || a.spr.x - b.spr.x);
      for (const [name, dt, frames, hold] of [['點一下', 1000 / 60, 20, false], ['加速中', 1000 / 60, 40, true], ['按住', 1000 / 60, 58, true], ['低幀', 100, 10, true]]) {
        place(300); BattleInput.wolf = hold; s.transform('狼');
        for (let i = 0; i < frames; i++) step(dt);
        const g = trail(), xs = g.map(g => g.spr.x);
        out[name] = { n: g.length, gaps: xs.slice(1).map((x, i) => Math.round(x - xs[i])), wolf: g.every(g => g.spr.texture.key === 'form-wolf-sheet'),
          behind: g.every(g => g.spr.x <= s.heroVisual.x + 1), fade: g.every((q, i) => !i || q.spr.alpha >= g[i - 1].spr.alpha - .001) };
      }
      BattleInput.wolf = false; for (let i = 0; i < 60; i++) step();
      out.left = trail().length;
      /* 手動形態跑起來也是同一種殘影 */
      S.transformMode = 'manual'; place(300); s.transform('狼'); BattleInput.axisX = 1;
      for (let i = 0; i < 60; i++) step();
      const xs = trail().map(g => g.spr.x); out.manual = { n: xs.length, gaps: xs.slice(1).map((x, i) => Math.round(x - xs[i])), any: s.fxGhosts.filter(g => g.active).length };
      BattleInput.axisX = 0; s.revertForm('toggle'); S.transformMode = 'auto';
      return out;
    });
    const m = reducedMotion + JSON.stringify(r);
    for (const name of ['點一下', '加速中', '按住', '低幀']) {
      if (reducedMotion === 'reduce' || name === '點一下' || name === '加速中') { assert.equal(r[name].n, 0, m); continue; }
      assert.ok(r[name].n >= 2 && r[name].wolf && r[name].behind && r[name].fade, m);
      assert.ok(r[name].gaps.every(g => Math.abs(g - 150) <= 2), m);
    }
    assert.equal(r.left, 0, m);
    if (reducedMotion === 'reduce') assert.equal(r.manual.any, 0, m);
    else assert.ok(r.manual.n >= 2 && r.manual.gaps.every(g => Math.abs(g - 84) <= 2), m);
  }
});
