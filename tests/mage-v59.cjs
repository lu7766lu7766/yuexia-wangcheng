/* v59 女鑑定師各動作一樣高；法球命中的光、聲音、停格與怪物反應同一刻發生 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, gender, noArt) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) && !(noArt && file.includes('hd59')) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; S.calmMode = false; pickJob('appraiser'); pickGender(g); startGame(); }, gender);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.invulnUntil = Infinity;
    let now = s.time.now;
    window.cb = { s, step: (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); } };
    s.mobs.getChildren().forEach(m => { m.body.enable = false; });
  });
  return page;
}

test('v59 女鑑定師站著、跑步、起跳一樣大：以頭頂到地面的實際像素量', { timeout: 60000 }, async t => {
  const page = await open(t, '女版');
  const r = await page.evaluate(() => {
    const { s } = cb, v = s.heroVisual;
    const tall = (key, name) => { /* 圖上最高的不透明像素（頭頂；法杖不會高過頭）到腳底基準線，換成畫面高度 */
      v.stop().setTexture(key, name); s.heroVisualFrame = null; s.syncHeroVisual();
      const f = v.frame, c = document.createElement('canvas'); c.width = f.cutWidth; c.height = f.cutHeight;
      const x = c.getContext('2d'); x.drawImage(f.source.image, f.cutX, f.cutY, c.width, c.height, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let y = 0; y < c.height; y++) { let n = 0; for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 40) n++; if (n > 6) return (v.displayOriginY - y) * v.scaleY; }
    };
    const run = s.motion.run;
    return { idle: tall(s.cfg.sheet, '__BASE'), run: Array.from({ length: run.n }, (_, i) => tall(run.key, run.frame(i))), jump: tall(s.heroJumpSheet, 0) };
  });
  const top = Math.max(...r.run), msg = JSON.stringify(r);
  assert.ok(Math.abs(top / r.idle - 1) < .03, '跑步最高的一格要和站姿同高 ' + msg);
  assert.ok(Math.min(...r.run) / r.idle > .94, '跑步途中不會縮小 ' + msg);
  assert.ok(Math.abs(r.jump / r.idle - 1) < .03, '起跳和站姿同高 ' + msg);
});

for (const gender of ['男版', '女版']) test(`v59 ${gender}法球命中：爆光、聲音、停格、染色、後仰都在扣血那一刻；第三下明顯更重；缺圖也正常`, { timeout: 90000 }, async t => {
  const run = async noArt => {
    const page = await open(t, gender, noArt);
    return page.evaluate(() => {
      const { s, step } = cb, m = s.mobs.getChildren().find(m => m.getData('pre') === 'sk'), out = [];
      let ev = [];
      const wrap = (name, tag) => { const f = s[name]; s[name] = function (...a) { ev.push({ tag, at: s.time.now, a: a.filter(v => typeof v === 'number') }); return name === 'fxHitstop' ? undefined : f.apply(this, a); }; };
      wrap('fxMagicHit', 'blast'); wrap('fxHitstop', 'stop'); wrap('fxSpark', 'spark');
      const play = window.playSfx; window.playSfx = (k, o) => { ev.push({ tag: k, at: s.time.now, o }); return play(k, o); };
      for (const stage of [0, 1, 2]) {
        s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.lockUntil = s.atkPoseUntil = 0; s.cfg.stats.crit = 0;
        for (let i = 0; i < 40; i++) step();
        s.hero.setPosition(900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
        m.body.enable = true; m.setPosition(1130, m.getData('baseY')).setVelocity(0, 0); m.body.updateFromGameObject();
        m.setData({ hp: 1000, maxhp: 1000, home: 1130, dead: false, lockUntil: Infinity });
        ev = []; const x0 = m.x; s.startComboStage(stage, 1);
        let hurt = 0, tint = 0, angle = 0, push = 0;
        for (let i = 0; i < 70; i++) { step(); if (!hurt && m.getData('hp') < 1000) { hurt = s.time.now; tint = m.tintTopLeft; } angle = Math.max(angle, m.angle); push = Math.max(push, m.x - x0); }
        out.push({ stage, hurt, tint, angle, push, end: m.angle, ev: ev.filter(e => ['blast', 'stop', 'hit', 'spark'].includes(e.tag)), cue: sfxCues('hit', { src: 'magic', stage })[0][0] });
      }
      return out;
    });
  };
  const [r] = await Promise.all([run(false), run(true).then(r => assert.ok(r.every(x => x.hurt && x.ev.some(e => e.tag === 'blast')), '缺圖 ' + JSON.stringify(r)))]);
  for (const x of r) {
    const msg = JSON.stringify(x), at = tag => x.ev.filter(e => e.tag === tag).map(e => e.at);
    assert.deepEqual([at('blast'), at('stop'), at('hit')], [[x.hurt], [x.hurt], [x.hurt]], '同一刻發生 ' + msg);
    assert.equal(x.ev.filter(e => e.tag === 'spark').length, 0, '不再另外冒橘色星星 ' + msg);
    assert.equal(x.tint, 0xcf9dff, '怪物染成紫晶色 ' + msg);
    assert.ok(x.angle > 6 && Math.abs(x.end) < 2.5, '往後仰再站直 ' + msg);
    assert.ok(x.push > 30, '被轟退 ' + msg);
  }
  const stop = x => x.ev.find(e => e.tag === 'stop').a[0];
  assert.ok(stop(r[2]) >= stop(r[0]) * 1.6 && r[2].push > r[0].push * 1.5, '第三下更重 ' + JSON.stringify(r));
  assert.deepEqual(r.map(x => x.cue), ['hit-magic', 'hit-magic', 'hit-magic-heavy']);
});
