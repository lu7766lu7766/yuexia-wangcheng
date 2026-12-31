/* T-08 盜賊匕首式三連斬：三下方向不同、逐格武器握在手上、第三下甩出再回手、大小一致、刀身有透視變化。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

for (const [gender, g] of [['男版', 'm'], ['女版', 'f']]) test(`盜賊 ${gender}：三連斬方向、握點、拋接、大小與刀身透視`, { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async gender => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('mechanic'); pickGender(gender); startGame(); }, gender);
  await page.waitForFunction(() => battleScene?.cfg.jobKey === 'mechanic' && battleScene.sys.isActive() && battleScene.hero?.body.blocked.down);

  const r = await page.evaluate(() => {
    const s = battleScene, b = s.hero.body, art = s.cfg.sheet.slice(5), base = WEAPON_SCALE;
    phaserGame.loop.sleep();
    s.fxShake = () => {}; s.fxHitstop = () => {}; s.cameras.main.shake = () => {}; s.mobs.clear(true, true);
    let now = s.time.now;
    const step = (dt = 8) => phaserGame.step(now += dt, dt), at = time => { while (now < time) step(Math.min(8, time - now)); };
    /* 圖上量：腳底高度、握點周圍有沒有手 */
    const pixels = (key, frame) => {
      const f = s.textures.get(key).get(frame), c = document.createElement('canvas'); c.width = c.height = 512;
      const q = c.getContext('2d', { willReadFrequently: true });
      q.drawImage(f.source.image, f.cutX, f.cutY, 512, 512, 0, 0, 512, 512);
      return q.getImageData(0, 0, 512, 512).data;
    };
    const art3 = ['atk1', 'atk2', 'atk3'].map(k => s.motion[k]);
    const frames = art3.map((m, stage) => Array.from({ length: m.n }, (_, i) => {
      const d = pixels(m.key, m.frame(i)), hand = m.hand[i];
      let sole = 0, grip = 0;
      for (let y = 511; y >= 0 && !sole; y--) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 128) { sole = y; break; }
      for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (d[((hand[1] + y) * 512 + hand[0] + x) * 4 + 3] > 128) grip++;
      return { stage, i, sole, grip, pivot: m.pivot[2 * i + 1], stature: m.statures?.[i] ?? m.stature, anchor: WEAPON_ANCHORS[art]['atk' + (stage + 1)][i] };
    }));

    const swings = [];
    for (const stage of [0, 1, 2]) {
      s.clearAttacks(); s.comboStage = -1; s.lastAtk = -Infinity; s.atkBufferUntil = 0;
      for (let i = 0; i < 40; i++) step(16);
      s.face = 1; s.hero.setVelocity(0, 0);
      const x0 = b.center.x, m = art3[stage], pts = [], paint = s.thiefPaint;
      s.thiefPaint = function (g, polys, fade) { for (const p of polys) if (p.kind === 'slashEdge') pts.push(p.pts.map(q => [q.x - b.center.x, q.y - b.bottom])); return paint.call(this, g, polys, fade); };
      s.startComboStage(stage);
      const t0 = now, shown = {}, dur = s.weapon().stages[stage].dur;
      let far = 0, hidden = 0, flying = 0, caughtAt = null, moved = 0;
      for (let tt = 8; tt <= dur + 16; tt += 8) {
        at(t0 + tt);
        moved = Math.max(moved, Math.abs(b.center.x - x0));
        const bm = s.boomerang, w = s.heroWeapon, v = s.heroVisual;
        if (bm?.released) { flying++; if (bm.pos) far = Math.max(far, bm.pos.x - b.center.x); }
        else if (stage === 2 && flying && caughtAt === null) caughtAt = tt;
        if (v.texture.key !== m.key) continue;
        let i = 0; for (let k = 0; k < m.n; k++) if (String(m.frame(k)) === String(v.frame.name)) i = k;
        if (!w.visible) { hidden++; (shown[i] ||= { held: false }); continue; }
        const hand = s.motionTip(m, i, b.center.x, b.bottom, 1, undefined, 'hand');
        const rec = shown[i] ||= { held: true, gap: 0, width: 9, flip: false };
        rec.held = true;
        rec.gap = Math.max(rec.gap || 0, Math.hypot(w.x - hand.x, w.y - hand.y));
        /* 每格停夠久之後的寬度比（過渡中的不算） */
        rec.last = Math.abs(w.scaleY) / base; rec.flip = w.flipY;
      }
      s.thiefPaint = paint;
      const all = pts.flat();
      swings.push({ stage, shown, far, hidden, flying, caughtAt, moved, dur,
        box: all.length && { w: Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])), h: Math.max(...all.map(p => p[1])) - Math.min(...all.map(p => p[1])) },
        first: pts[0], last: pts.at(-1), boomerang: !!s.boomerang });
    }
    return { frames, swings, widths: ['atk1', 'atk2', 'atk3'].map(k => Math.min(...WEAPON_ANCHORS[art][k].filter(Boolean).map(a => a[3]))) };
  });
  assert.deepEqual(errors, []);

  /* 十格：腳底一致、人物比例一致、握點上確實有手（第九格是張開的手，刀已脫手） */
  const flat = r.frames.flat();
  assert.equal(flat.length, 10);
  for (const f of flat) {
    assert.ok(Math.abs(f.sole - f.pivot) <= 4, '腳底貼齊錨點 ' + JSON.stringify(f));
    assert.equal(f.stature, 300, JSON.stringify(f));
    if (f.anchor) assert.ok(f.grip > 40, '握點要落在手上 ' + JSON.stringify(f));
  }
  assert.deepEqual(flat.map(f => !!f.anchor), [true, true, true, true, true, true, true, true, false, true]);
  const heads = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/v94/盜賊三連斬_頭部位置.json'), 'utf8'))['mechanic-' + g];
  const radii = Object.values(heads).flat().map(h => h[3]);
  assert.ok(radii.length === 10 && Math.max(...radii) - Math.min(...radii) <= 1, '頭的大小一致 ' + radii);

  /* 逐格：畫面上的武器就在手的位置；第三下的張手格收起手上的刀 */
  const [chop, sweep, rise] = r.swings;
  for (const s of r.swings) {
    assert.ok(s.moved <= 1, '出招原地不動 ' + s.moved);
    for (const [i, f] of Object.entries(s.shown)) if (f.held) assert.ok(f.gap < 1, `第 ${s.stage + 1} 下第 ${i} 格武器離手 ${f.gap}`);
  }
  assert.deepEqual(Object.keys(chop.shown), ['0', '1', '2']);
  assert.deepEqual(Object.keys(sweep.shown), ['0', '1', '2']);
  assert.deepEqual(Object.keys(rise.shown), ['0', '1', '2', '3']);

  /* 三下方向不同：下劈是立的弧、由上往下；橫掃是扁的弧、由後往前；第三下由下往上 */
  assert.ok(chop.box.h > 90 && sweep.box.h < 60 && sweep.box.w > sweep.box.h * 2.5, JSON.stringify([chop.box, sweep.box, rise.box]));
  const mean = (pts, k) => pts.reduce((n, p) => n + p[k], 0) / pts.length;
  assert.ok(mean(chop.last, 1) > mean(chop.first, 1) + 10, '下劈由上往下');
  assert.ok(mean(sweep.last, 0) > mean(sweep.first, 0), '橫掃由後往前');
  assert.ok(mean(rise.last, 1) < mean(rise.first, 1) - 30, '上挑由下往上');

  /* 第三下甩出去、飛遠、回到手上 */
  assert.ok(rise.flying > 20 && rise.far > 180, JSON.stringify([rise.flying, rise.far]));
  assert.ok(rise.hidden > 20 && rise.shown[2].held === false, '飛出去時手上沒有刀');
  assert.ok(rise.caughtAt >= 400 && rise.caughtAt <= 430 && !rise.boomerang && rise.shown[3].held, JSON.stringify([rise.caughtAt, rise.shown]));

  /* 刀身透視：三下的最小寬度比各不相同，橫掃最扁（≤ .5），而且畫面上真的變窄、有翻面 */
  assert.equal(new Set(r.widths).size, 3, JSON.stringify(r.widths));
  assert.ok(r.widths[1] <= .5 && r.widths[1] < r.widths[0] && r.widths[1] < r.widths[2], JSON.stringify(r.widths));
  const seen = r.swings.map(s => Object.values(s.shown).filter(f => f.held).map(f => f.last));
  assert.ok(Math.min(...seen[1]) <= .5, '橫掃畫面上的寬度比 ' + seen[1]);
  assert.ok(seen[0].some(v => v > .9) && Object.values(sweep.shown).some(f => f.flip), JSON.stringify(seen));
});
