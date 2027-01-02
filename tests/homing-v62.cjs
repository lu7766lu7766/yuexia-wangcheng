require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v62 法師普攻追蹤（射程普通）、蝙蝠大小照真人比例、每一題前都有重點卡 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, gender = '男版', opt = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', ...opt }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { sessionStorage.setItem('wangcheng-role', 'teacher'); } catch (e) {} }); /* 教師帶領可以直接翻各步驟 */
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  if (!job) return page;
  await page.evaluate(async ([j, g]) => { await showSelect(); S.tutorialDone = true; FOES.off = false; for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test'); pickJob(j); pickGender(g); startGame(); }, [job, gender]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.invulnUntil = Infinity; s.fxHitstop = () => {};
    let now = s.time.now;
    window.hm = { s, step: (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); } };
    s.candles.forEach(c => c.setData('on', false));
  });
  return page;
}

test('法球追著移動的目標跑：往上飛、往下逃、走開、從高處往下打都中；射程外與背後不追', { timeout: 90000 }, async t => {
  const out = await Promise.all(['男版', '女版'].map(async g => {
    const page = await open(t, 'appraiser', g);
    return page.evaluate(() => {
      const { s, step } = hm, mobs = s.mobs.getChildren(), m = mobs[0], b = s.hero.body, out = [];
      const put = (o, x, cy) => { o.body.updateFromGameObject(); o.setPosition(o.x + x - o.body.center.x, o.y + cy - o.body.center.y); o.body.updateFromGameObject(); };
      const shoot = (name, face, stage, heroY, move, hz = 60) => {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.comboRestUntil = s.hurtUntil = s.lockUntil = s.atkPoseUntil = 0;
        mobs.forEach(o => { o.body.moves = false; o.body.enable = o === m; put(o, -900, 300); o.setData({ hp: 1000, dead: false, lockUntil: Infinity }); });
        s.hero.setPosition(1000, heroY).setVelocity(0, 0); s.syncHeroBody(); b.moves = false; s.face = face;
        const x0 = b.center.x, at = k => { const [x, y] = move(k); put(m, x0 + face * x, y); };
        at(0); s.startComboStage(stage, face); const hit = s.attacks.at(-1), ys = [];
        for (let i = 0; i < 200 && s.time.now < hit.hitEnd + 30; i++) { step(1000 / hz); at(Math.max(0, s.time.now - hit.hitStart) / 1000); if (hit.fly && s.attacks.includes(hit)) ys.push(hit.fly.y); }
        b.moves = true; out.push({ name, face, stage, hz, hurt: m.getData('hp') < 1000, dy: ys.length ? ys.at(-1) - ys[0] : 0, n: ys.length });
      };
      for (const face of [1, -1]) for (const stage of [0, 1, 2]) for (const hz of [60, 24]) {
        const G = GROUND_Y;
        shoot('up', face, stage, G, k => [270, G - 150 - 160 * k], hz);
        shoot('down', face, stage, G, k => [270, G - 180 + 300 * k], hz);
        shoot('away', face, stage, G, k => [230 + 180 * k, G - 45], hz);
        shoot('balcony', face, stage, 348, () => [300, G - 45], hz);
        shoot('far', face, stage, G, () => [560, G - 45], hz);
        shoot('behind', face, stage, G, () => [-160, G - 45], hz);
      }
      return out;
    });
  }));
  for (const r of out.flat()) {
    const m = JSON.stringify(r), miss = r.name === 'far' || r.name === 'behind';
    assert.equal(r.hurt, !miss, m);
    if (miss) assert.ok(Math.abs(r.dy) < .001, '沒有目標就水平飛 ' + m);
    if (r.hz === 60 && r.name === 'up') assert.ok(r.dy < -10, '會往上追 ' + m);
    if (r.hz === 60 && r.name === 'balcony') assert.ok(r.dy > 40, '會往下追 ' + m);
  }
});

test('鎖定了就打得到、沒碰到就不會炸：各種遠近高低的目標，途中目標消失也不會隔空打到地面的怪', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser', '女版');
  const r = await page.evaluate(() => {
    const { s, step } = hm, mobs = s.mobs.getChildren(), [a, c] = mobs, b = s.hero.body, G = GROUND_Y, bad = [], n = { shot: 0, lock: 0, hurt: 0, ghost: 0 };
    const put = (o, x, cy) => { o.body.updateFromGameObject(); o.setPosition(o.x + x - o.body.center.x, o.y + cy - o.body.center.y); o.body.updateFromGameObject(); };
    const shoot = (face, stage, hz, x, cy, vanish) => {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.comboRestUntil = s.hurtUntil = s.lockUntil = s.atkPoseUntil = 0;
      mobs.forEach(o => { o.body.moves = false; o.body.enable = o === a || vanish && o === c; put(o, -900, 300); o.setData({ hp: 1000, dead: false, lockUntil: Infinity }); });
      s.hero.setPosition(1000, G).setVelocity(0, 0); s.syncHeroBody(); b.moves = false; s.face = face;
      const x0 = b.center.x; put(a, x0 + face * x, cy); if (vanish) put(c, x0 + face * 330, G - 45);
      s.startComboStage(stage, face); const hit = s.attacks.at(-1); let locked = false, last = null, at = null;
      const hurt = () => a.getData('hp') < 1000 || c.getData('hp') < 1000;
      for (let i = 0; i < 90 && s.time.now < hit.hitEnd + 30; i++) {
        step(1000 / hz); if (hit.fly) last = { ...hit.fly }; locked ||= !!hit.target;
        if (vanish && s.time.now > hit.hitStart + vanish) a.body.enable = false;
        if (hurt()) { at = last; break; }
      }
      n.shot++; const m = { face, stage, hz, x, cy, vanish, locked, hurt: hurt(), at };
      if (locked) n.lock++; if (at) n.hurt++;
      if (!vanish && locked && !at) bad.push(['鎖定卻沒打到', m]);
      if (at) { /* 爆開時法球要真的碰到其中一隻（貼身那一段除外） */
        const ry = hit.profile.ry, rx = hit.profile.rx, touch = [a, c].filter(o => o.getData('hp') < 1000).some(({ body }) => at.y + ry + 3 >= body.top && at.y - ry - 3 <= body.bottom);
        if (!touch && x > 130) bad.push(['沒碰到就炸', m]);
      }
      if (vanish && c.getData('hp') === 1000) n.ghost++;
    };
    for (const face of [1, -1]) for (const stage of [0, 2]) {
      for (const hz of [60, 24]) for (const x of [70, 110, 145, 190, 250, 330]) for (const up of [45, 110, 170, 230, 290]) shoot(face, stage, hz, x, G - up);
      for (const v of [40, 80, 120]) shoot(face, stage, 60, 210, G - 270, v);
    }
    b.moves = true; return { bad: bad.slice(0, 6), count: bad.length, n };
  });
  assert.equal(r.count, 0, JSON.stringify(r)); assert.ok(r.n.lock > 120 && r.n.hurt > 120 && r.n.ghost > 0, JSON.stringify(r.n));
});

test('法球攔截信使的咒卷：遠近都打得碎，畫面真的碰到；赤焰不追、站著打不碎', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser', '女版');
  await page.evaluate(() => { phaserGame.loop.wake(); S.lit = ROOMS.map(r => r.id); showBoss(); startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body.blocked.down);
  const rows = await page.evaluate(() => {
    const s = battleScene, f = s.bossFight, out = []; phaserGame.loop.sleep(); s.fxHitstop = () => {}; let now = s.time.now;
    const step = d => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    let broke = false; const original = f.breakLetter.bind(f); f.breakLetter = l => { original(l); if (!l.active) broke = true; }; /* 撞到主角也會消失，只算被打碎的 */
    for (const urgent of [false, true]) for (const x of [230, 300, 400]) for (const stage of [0, 1, 2]) for (const dist of [120, 160, 205, 250, 290, 330]) {
      f.clearLetters(); f.clearAttack(); f.attack.until = Infinity; f.shield = 50; s.clearAttacks(); s.invulnUntil = Infinity;
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; s.comboStage = -1; s.lastAtk = -Infinity; s.comboRestUntil = s.hurtUntil = s.lockUntil = s.atkPoseUntil = 0;
      const from = { x: 834, y: GROUND_Y - (urgent ? BOSS_RULE.lowHeight : 112) };
      f.throwLetter(from, urgent ? Math.PI : Math.atan2(s.hero.body.center.y - 20 - from.y, x - from.x), urgent);
      const l = f.letters()[0]; let hit = null, near = null; broke = false; let at = 0, chased = false;
      for (let i = 0; i < 200 && l.active && l.x > x - 40; i++) {
        if (!hit && l.x - x <= dist) { s.startComboStage(stage, 1); hit = s.attacks.at(-1); }
        const b = l.body, box = [b.top, b.bottom]; if (!hit || s.time.now < hit.hitStart) at = b.left - s.hero.body.right; step(1000 / 60);
        chased ||= urgent && hit?.target === l;
        if (hit?.fly) near = Math.max(0, box[0] - hit.fly.y, hit.fly.y - box[1]) - hit.profile.ry;
      }
      out.push({ urgent, x, stage, dist, broke, late: at < 30, near, chased });
    }
    phaserGame.loop.wake(); return out;
  });
  assert.ok(rows.filter(r => !r.urgent && !r.late).length >= 36, '大多數距離都來得及攔');
  for (const r of rows) {
    const m = JSON.stringify(r); if (process.env.SHOW) console.log(m);
    if (r.urgent || !r.late) assert.equal(r.broke, !r.urgent, m); /* 法球離杖時咒卷已貼到身上（不到 30 px）算出手太晚 */
    assert.equal(r.chased, false, m);
    if (!r.urgent && r.dist >= 205) assert.ok(r.near !== null && r.near < 4, '畫面要碰到 ' + m);
  }
});

test('蝙蝠大小：身長連翼約為人身高的四成到一半，貼合碰撞框，其他形態不變', { timeout: 60000 }, async t => {
  const page = await open(t, 'builder');
  const r = await page.evaluate(() => {
    const { s, step } = hm, v = s.heroVisual;
    const box = () => { /* 目前這格的不透明範圍，換成畫面像素 */
      const f = v.frame, c = document.createElement('canvas'); c.width = f.realWidth; c.height = f.realHeight;
      const g = c.getContext('2d', { willReadFrequently: true }); HeroPack.draw(g, f);
      const d = g.getImageData(0, 0, c.width, c.height).data; let l = 1e9, r = -1, t = 1e9, b = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
      return [(r - l) * Math.abs(v.scaleX), (b - t) * Math.abs(v.scaleY)];
    };
    const man = box()[1]; s.mana = 100; s.transform('蝙蝠');
    const size = []; for (let i = 0; i < 80; i++) { step(); if (i > 30) size.push(box()); }
    const b = s.hero.body, off = [v.x - b.center.x, v.y - b.bottom];
    return { man, w: Math.max(...size.map(x => x[0])), h: Math.max(...size.map(x => x[1])), body: [b.width, b.height], off };
  });
  const m = JSON.stringify(r);
  assert.ok(r.man > 135 && r.man < 165, m);
  assert.ok(r.w / r.man > .36 && r.w / r.man < .55, '寬 ' + m);
  assert.ok(r.h / r.man < .45, '高 ' + m);
  assert.ok(r.w > r.body[0] && r.w < r.body[0] * 2.1, '畫面和碰撞框相稱 ' + m);
});

for (const [w, h] of [[1280, 720], [844, 390], [667, 375]]) test(`${w}×${h}：五間房前三步，題目上方都先有重點與例子，字夠大、不多於兩行規則、不洩漏答案`, { timeout: 90000 }, async t => {
  const page = await open(t, null, null, { viewport: { width: w, height: h } });
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); pickGender('男版'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body.blocked.down && battleScene.kbReady);
  /* 前三步沒做完不能跳去第四步：這裡只看版面，直接打開四步 */
  const rows = await page.evaluate(() => ROOMS.flatMap(room => {
    const E = window.LessonEngine, mount = E.mountRoom; E.mountRoom = (host, r, o) => mount.call(E, host, r, { ...o, mode: 'teacher' });
    openLesson(room.id); E.mountRoom = mount;
    return [0, 1, 2, 3].map(step => {
      document.querySelector(`.ls-step[data-step="${step}"]`).click();
      const body = document.querySelector('.ls-stage .ls-body'), card = body.querySelector('.ls-primer'), q = body.querySelector('.ls-q');
      const stage = document.querySelector('.ls-stage').getBoundingClientRect(), c = card?.getBoundingClientRect(), p = card?.querySelector('p');
      return { id: room.id + step, step, card: !!card, before: !!card && !!q && !!(card.compareDocumentPosition(q) & 4), len: card?.textContent.length,
        font: p && parseFloat(getComputedStyle(p).fontSize), lines: p && p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight),
        inView: !!c && c.top >= stage.top - 1 && c.bottom <= stage.bottom + 1, qView: !!q && q.getBoundingClientRect().bottom <= stage.bottom + 1, overflow: document.querySelector('.ls-stage').scrollWidth > document.querySelector('.ls-stage').clientWidth + 1 };
    });
  }));
  assert.equal(rows.length, 20);
  for (const r of rows) {
    const m = JSON.stringify(r);
    if (r.step === 3) { assert.equal(r.card, false, m); continue; }
    assert.ok(r.card && r.before, '題目前要先教 ' + m);
    assert.ok(r.len < 115 && r.lines < 2.2, '短 ' + m);
    assert.ok(r.font >= 13.5 && r.inView && r.qView && !r.overflow, '重點和題目一進來就看得到 ' + m);
  }
});
