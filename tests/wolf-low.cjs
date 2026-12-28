require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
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
    S.tutorialDone = true; FOES.off = false; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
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

test('v55 急速狼衝撞傷每一種小怪（含飛行），撞擊時不會反被近身打傷；助跑中挨信件會痛並中斷', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = wl, out = [];
    const all = s.mobs.getChildren().slice(), kinds = [...new Set(all.map(m => m.getData('pre')))];
    for (const pre of kinds) for (const dt of [1000 / 60, 100]) for (const hold of [true]) {
      all.forEach(m => { if (m.body) m.body.enable = false; });
      const m = all.find(m => m.active && m.getData('pre') === pre);
      place(300);
      m.body.enable = true; m.setPosition(2700, m.getData('baseY')); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, home: 2700, lastAtk: 0, lockUntil: 0, ramUntil: 0, telegraphUntil: 0 });
      BattleInput.wolf = hold; s.transform('狼');
      const hp0 = s.hp;
      for (let t = 0; t < 1130; t += dt) step(dt);
      out.push([pre, Math.round(dt), hold, 500 - m.getData('hp'), hp0 - s.hp]);
    }
    /* 自然漂浮一整個週期，任何高度都撞得到（漂浮速度相位不同，最高會比出生點高約 30） */
    const drift = [];
    for (const pre of kinds.filter(k => k !== 'sk')) for (const up of [-30, -20, -10, 0, 10]) {
      const m = all.find(m => m.active && m.getData('pre') === pre);
      place(300);
      m.body.enable = true; m.setPosition(2700, m.getData('baseY') + up); m.body.updateFromGameObject();
      m.setData({ hp: 500, home: 2700, lastAtk: 0, lockUntil: s.time.now + 5000, ramUntil: 0 }); m.setVelocity(0, 0);
      BattleInput.wolf = true; s.transform('狼');
      for (let i = 0; i < 68; i++) step();
      drift.push([pre, up, 500 - m.getData('hp')]); m.body.enable = false;
    }
    /* 陽台上的狼不會隔著石板撞到地面的骷髏 */
    const ledge = s.ledges.find(p => GROUND_Y - p.top > 100), sk = all.find(m => m.active && m.getData('pre') === 'sk');
    place(300); s.hero.setPosition(ledge.x1 + 20, ledge.top); s.syncHeroBody(); for (let i = 0; i < 4; i++) step();
    sk.body.enable = true; sk.setPosition((ledge.x1 + ledge.x2) / 2, sk.getData('baseY')); sk.body.updateFromGameObject();
    sk.setData({ hp: 500, lockUntil: s.time.now + 5000, ramUntil: 0 });
    const stood = s.hero.y === ledge.top; s.transform('狼'); for (let i = 0; i < 20; i++) step();
    const through = [stood, 500 - sk.getData('hp')]; sk.body.enable = false;
    all.forEach(m => { if (m.body) m.body.enable = false; });
    place(300); BattleInput.wolf = true; s.transform('狼'); step(); s.hurtHero(10, 999);
    return { kinds, out, drift, through, letter: s.maxhp - s.hp, form: s.form };
  });
  assert.deepEqual([...r.kinds].sort(), ['gargoyle', 'grimoire', 'imp', 'sk'], JSON.stringify(r.kinds));
  for (const row of r.out) assert.deepEqual(row.slice(3), [12, 0], JSON.stringify(row));
  for (const row of r.drift) assert.equal(row[2], 12, '飄到高點也要撞得到 ' + JSON.stringify(row));
  assert.deepEqual(r.through, [true, 0], '陽台上不能撞到樓下 ' + JSON.stringify(r.through));
  assert.deepEqual([r.letter, r.form], [10, '人']);
});

test('v55 狼影只在急速時出現：五隻分身等距跟在身後、由近到遠變淡、步伐各不同，畫面上看得到；停下後消失；減少動態效果時不畫', { timeout: 60000 }, async t => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await open(t, 'mechanic', { reducedMotion });
    const r = await page.evaluate(() => {
      const { s, step, place } = wl, out = {};
      s.mobs.getChildren().forEach(m => m.body.enable = false);
      const echo = () => (s.wolfEcho?.spr || []).filter(g => g.visible);
      const look = () => { const cam = s.cameras.main, g = echo();
        return { n: g.length, gaps: g.map((q, i) => Math.round((i ? g[i - 1].x : s.heroVisual.x) - q.x)), alpha: g.map(q => q.alpha),
          onScreen: g.filter(q => q.x > cam.scrollX && q.x < cam.scrollX + cam.width).length, wolf: g.every(q => q.texture.key === 'form-wolf-sheet' && q.depth < s.heroVisual.depth),
          frames: new Set([s.heroVisual.frame.name, ...g.map(q => q.frame.name)].map(String)).size, rush: !!s.autoForm?.rush }; };
      for (const [name, dt, frames, hold] of [['點一下', 1000 / 60, 20, false], ['加速中', 1000 / 60, 22, true], ['急速', 1000 / 60, 68, true], ['低幀', 100, 11, true]]) {
        place(100); BattleInput.wolf = hold; s.transform('狼');
        for (let i = 0; i < frames; i++) step(dt);
        out[name] = look();
      }
      BattleInput.wolf = false; for (let i = 0; i < 60; i++) step();
      out.left = echo().length;
      /* 手動形態沿用等距殘影 */
      S.transformMode = 'manual'; place(300); s.transform('狼'); BattleInput.axisX = 1;
      for (let i = 0; i < 60; i++) step();
      const xs = s.fxGhosts.filter(g => g.active && g.spr.tintTopLeft === 0x6f9dff).sort((a, b) => a.born - b.born || a.spr.x - b.spr.x).map(g => g.spr.x);
      out.manual = { n: xs.length, gaps: xs.slice(1).map((x, i) => Math.round(x - xs[i])), any: s.fxGhosts.filter(g => g.active).length };
      BattleInput.axisX = 0; s.revertForm('toggle'); S.transformMode = 'auto';
      return out;
    });
    const m = reducedMotion + JSON.stringify(r);
    for (const name of ['點一下', '加速中']) assert.deepEqual([r[name].n, r[name].rush], [0, false], m);
    for (const name of ['急速', '低幀']) {
      const e = r[name]; assert.ok(e.rush, m);
      if (reducedMotion === 'reduce') { assert.equal(e.n, 0, m); continue; }
      assert.ok(e.n === 5 && e.wolf && e.onScreen >= 3 && e.frames >= 5, m);
      assert.ok(e.gaps.every(g => Math.abs(g - 118) <= 1), m);
      assert.ok(e.alpha[0] >= .9 && e.alpha.every((a, i) => !i || a < e.alpha[i - 1]) && e.alpha[4] >= .3, m);
    }
    assert.equal(r.left, 0, m);
    if (reducedMotion === 'reduce') assert.equal(r.manual.any, 0, m);
    else assert.ok(r.manual.n >= 2 && r.manual.gaps.every(g => Math.abs(g - 84) <= 2), m);
  }
});

test('v55 助跑途中碰到怪會受傷、狼衝中斷；背後的怪、無敵時間、斷橋上方不算', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, place } = wl, out = [], all = s.mobs.getChildren().slice();
    const kinds = [...new Set(all.map(m => m.getData('pre')))].filter(k => k === 'sk' || k === 'gargoyle');
    all.forEach(m => m.body.enable = false);
    const put = (m, x, y) => { m.body.enable = true; m.setPosition(x, y ?? m.getData('baseY')).setVelocity(0, 0); m.body.updateFromGameObject();
      m.setData({ hp: 500, maxhp: 500, home: x, lastAtk: 0, lockUntil: Infinity, ramUntil: 0 }); };
    const run = (m, from, at, face, dt, hold, frames = 60) => {
      place(from); s.face = face; s.invulnUntil = 0; s.hp = s.maxhp; put(m, at, GROUND_Y - 40);
      BattleInput.wolf = hold; s.transform('狼'); let cut = null, past = false;
      for (let t = 0; t < frames * 1000 / 60 && cut === null; t += dt) { step(dt); past ||= (s.hero.x - at) * face > 0; if (s.form !== '狼') cut = s.time.now; }
      const o = { hurt: s.maxhp - s.hp, dealt: 500 - m.getData('hp'), form: s.form, past, x: s.hero.x };
      BattleInput.wolf = false; for (let i = 0; i < 60; i++) step(); o.again = s.form; m.body.enable = false; return o;
    };
    for (const pre of kinds) { const m = all.find(m => m.getData('pre') === pre);
      for (const dt of [1000 / 60, 100]) for (const face of [1, -1]) for (const [hold, d] of [[false, 200], [true, 200], [true, 500]])
        out.push({ pre, dt: Math.round(dt), face, hold, d, ...run(m, 1800, 1800 + face * d, face, dt, hold) }); }
    const m = all.find(m => m.getData('pre') === 'sk');
    const behind = run(m, 1800, 1760, 1, 1000 / 60, true, 20);
    /* 受擊後的無敵時間：穿過去，不受傷也不撞傷怪 */
    place(1800); s.face = 1; s.hp = s.maxhp; put(m, 2000); s.invulnUntil = s.time.now + 900; BattleInput.wolf = true; s.transform('狼');
    for (let i = 0; i < 26; i++) step(); const safe = { form: s.form, hurt: s.maxhp - s.hp, dealt: 500 - m.getData('hp'), x: s.hero.x }; m.body.enable = false;
    /* 斷橋上方不中斷 */
    const gx = (DEMO.bridgeGap[0] + DEMO.bridgeGap[1]) / 2; place(DEMO.bridgeGap[0] - 60); s.face = 1; s.hp = s.maxhp; s.invulnUntil = 0; put(m, gx, GROUND_Y - 40);
    BattleInput.wolf = true; s.transform('狼'); let low = 0; for (let i = 0; i < 24; i++) { step(); low = Math.max(low, s.hero.body.bottom); } BattleInput.wolf = false; for (let i = 0; i < 40; i++) { step(); low = Math.max(low, s.hero.body.bottom); }
    m.body.enable = false;
    /* Boss 也一樣：助跑中撞上是自己受傷，Boss 不掉血 */
    s.tweens.killTweensOf(s.boss); const boss = [];
    for (const d of [220, 500]) { place(1000); s.face = 1; s.hp = s.maxhp; s.invulnUntil = 0;
      s.boss.body.enable = true; s.boss.setData({ hp: 500, dead: false, ramUntil: 0 }); BattleInput.wolf = true; s.transform('狼');
      for (let i = 0; i < 60 && s.form === '狼'; i++) { s.boss.setPosition(1000 + d, 370).setVelocity(0, 0); s.boss.body.updateFromGameObject(); step(); }
      boss.push([s.form, s.maxhp - s.hp, 500 - s.boss.getData('hp'), s.hero.x < 1000 + d, s.hero.body.velocity.x < -100]); BattleInput.wolf = false; s.boss.body.enable = false; for (let i = 0; i < 40; i++) step(); }
    /* 急速中倒下：狼影馬上收掉 */
    place(100); s.invulnUntil = 0; BattleInput.wolf = true; s.transform('狼'); for (let i = 0; i < 70; i++) step();
    const ghosts = (s.wolfEcho?.spr || []).slice(), live = ghosts.filter(g => g.visible).length;
    s.die(); step(); const fallen = [live, ghosts.filter(g => g.visible).length];
    return { out, behind, safe, low, boss, fallen };
  });
  for (const o of r.out) {
    const m = JSON.stringify(o);
    assert.deepEqual([o.hurt, o.dealt, o.form, o.past, o.again], [8, 0, '人', false, '人'], m);
  }
  assert.deepEqual([r.behind.hurt, r.behind.dealt, r.behind.form], [0, 0, '狼'], JSON.stringify(r.behind));
  assert.ok(r.safe.form === '狼' && !r.safe.hurt && !r.safe.dealt && r.safe.x > 2000, JSON.stringify(r.safe));
  assert.ok(r.low <= 471, '不能掉進斷橋 ' + r.low);
  for (const b of r.boss) assert.deepEqual(b, ['人', 8, 0, true, true], '要被撞退 ' + JSON.stringify(r.boss));
  assert.deepEqual(r.fallen, [5, 0], '急速中倒下，狼影不能定格 ' + r.fallen);
});
