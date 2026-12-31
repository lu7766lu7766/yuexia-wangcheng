require('./helpers/corridor.cjs'); /* v84：拿長廊當練功場，見 helpers/corridor.cjs */
/* v94 刺客瞬殺「拔刀一閃、背後才綻放」與城堡殘響 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function load(browser, t, { reduced = false, mobile = false, init } = {}) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  if (init) await page.addInitScript(init);
  await page.goto('http://localhost');
  return page;
}

/* ---------- 瞬殺 ---------- */
async function arena(browser, t, opts) {
  const page = await load(browser, t, opts);
  await page.evaluate(() => showSelect());
  await page.evaluate(() => { pickJob('mechanic'); pickGender('男版'); });
  await page.evaluate(() => { S.tutorialDone = true; startGame(); });
  await page.waitForFunction(() => battleScene?.kbReady && battleScene.hero.body.blocked.down && !enteringExplore);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    s.fxShake = () => {};
    for (const m of s.mobs.getChildren()) m.disableBody(true, true);
    for (const c of s.candles) c.setData('on', false);
    let now = s.time.now;
    const step = (ms = 1000 / 60) => { now = Math.max(now, s.time.now) + ms; s.clearHitstop(); phaserGame.step(now, ms); };
    const reset = (foes = 0, hp = 1000) => {
      s.clearClassActions(); s.clearAttacks();
      for (const m of s.mobs.getChildren()) m.disableBody(true, true);
      s.hero.setPosition(700, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
      s.invulnUntil = Infinity; s.mana = 100; s.magicReadyAt = 0; s.hurtUntil = 0; s.atkPoseUntil = 0;
      for (let i = 0; i < 4; i++) step();
      return s.mobs.getChildren().slice(0, foes).map((m, i) => {
        m.enableBody(false, 0, 0, true, true); m.setPosition(s.hero.x + 100 + i * 110, GROUND_Y); m.body.updateFromGameObject();
        m.y += GROUND_Y - m.body.bottom; m.body.updateFromGameObject(); m.body.moves = false;
        m.setData({ hp, maxhp: hp, dead: false, lockUntil: Infinity });
        return m;
      });
    };
    /* 記下每一道斬弧第一次真的畫出來的時間與那一刻敵人的血量 */
    const log = { arcs: new Map(), sounds: [], flash: 0, embers: 0, dim: 0 };
    const arc = s.blinkArc, flash = s.blinkFlash, embers = s.blinkEmbers, play = window.playSfx;
    s.blinkArc = function (q, x, y, face, ang, len, bend, width, t, gone) {
      const id = Math.round(len) + ':' + ang.toFixed(3) + ':' + Math.round(x / 90);
      if (t >= 0 && gone < 1 && !log.arcs.has(id)) log.arcs.set(id, this.time.now - q.at);
      return arc.apply(this, arguments);
    };
    s.blinkFlash = function () { log.flash++; return flash.apply(this, arguments); };
    s.blinkEmbers = function (q, m, t) { if (t >= BLINK_FX.shatter) log.embers++; return embers.apply(this, arguments); };
    window.playSfx = (kind, o) => { log.sounds.push({ kind, at: s.time.now }); return play(kind, o); };
    /* 演出自己的圖形與壓暗層都有 blink- 開頭的名字 */
    const layers = () => s.children.list.filter(o => o.name?.startsWith('blink-')).length;
    const clear = () => { log.arcs.clear(); log.sounds.length = 0; log.flash = log.embers = 0; };
    /* 起手走到命中那一幀 */
    const castToHit = () => {
      const dims = [];
      clear(); s.startMagic(1);
      while (s.cast && !s.cast.released) { step(); if (s.blinkFx?.dim && s.blinkFx.at === null) dims.push(s.blinkFx.dim.alpha); }
      return dims;
    };
    window.fx = { s, step, reset, log, layers, castToHit, clear };
  });
  return page;
}

test('瞬殺：第一道斬弧和傷害、命中聲同一幀，約 110 ms 內依序綻開、250 ms 內收乾淨，播完物件全收掉', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await arena(browser, t);
  const r = await page.evaluate(() => {
    const { s, step, reset, log, layers, castToHit } = fx;
    const foes = reset(2), before = layers(), hp0 = foes.map(m => m.getData('hp'));
    const x0 = s.hero.x;
    const dims = castToHit();
    const q = s.blinkFx, hitAt = s.time.now;
    const atHit = {
      hp: foes.map(m => m.getData('hp')), arcs: [...log.arcs.values()], marks: q.marks.length, drawn: q.g.commandBuffer.length,
      hitSound: log.sounds.some(l => l.kind === 'hit' && l.at === hitAt), dim: q.dim.alpha, dimDepth: q.dim.depth,
      heroDepth: s.heroVisual.depth, foeDepth: foes[0].depth, hud: s.children.list.filter(o => o.depth >= 50).length,
      moved: s.hero.x - x0, invuln: s.invulnUntil,
    };
    while (s.time.now - hitAt < 130) step();
    const byFoe = [...log.arcs.values()].sort((a, b) => a - b);
    const hpLater = foes.map(m => m.getData('hp'));
    while (s.time.now - hitAt < 170) step();
    const dimGone = !s.blinkFx.dim;
    while (s.time.now - hitAt < 750) step();
    return { hp0, dims, atHit, byFoe, hpLater, dimGone, flash: log.flash, embers: log.embers,
      after: s.blinkFx, before, end: layers(), gone: !q.g.scene && !q.glow.scene };
  });
  assert.ok(r.atHit.hp.every((hp, i) => hp < r.hp0[i]), '兩隻都受傷 ' + r.atHit.hp);
  assert.deepEqual(r.hpLater, r.atHit.hp, '後面的斬弧只是餘韻，不再扣血');
  assert.equal(r.atHit.marks, 2);
  assert.deepEqual(r.atHit.arcs, [0, 0], '每隻的第一道和傷害同一幀');
  assert.ok(r.atHit.drawn > 0 && r.atHit.hitSound, '當幀就畫出來，命中聲也同一幀');
  assert.ok(r.byFoe.length === 6, '每隻 3 道，線條乾淨 ' + r.byFoe.length);
  assert.ok(r.byFoe.at(-1) <= 125 && r.byFoe.at(-1) >= 85, '最後一道在 125 ms 內 ' + r.byFoe);
  assert.ok(new Set(r.byFoe.map(v => Math.round(v / 30))).size >= 3, '依序出現，不是一起跳出來 ' + r.byFoe);
  assert.ok(r.dims.length > 4 && r.dims[0] < r.dims.at(-1), '起手期間漸入 ' + r.dims);
  assert.ok(r.atHit.dim >= .35 && r.atHit.dim <= .5 && r.dims.every(a => a <= .5), '壓暗深度 ' + r.atHit.dim);
  assert.ok(r.atHit.dimDepth > r.atHit.foeDepth && r.atHit.dimDepth < r.atHit.heroDepth, '只壓背景與怪，主角保持亮');
  assert.ok(r.dimGone, '命中後約 150 ms 壓暗退掉');
  assert.ok(r.flash > 0 && r.embers > 0, '最後一道有短白閃、收勢有火星');
  assert.ok(Math.abs(r.atHit.moved - 460) < 2, '衝得比 v94 遠（320 → 460） ' + r.atHit.moved);
  assert.equal(r.after, null);
  assert.ok(r.gone);
  assert.equal(r.end, r.before, '物件數回到原值');
});

test('瞬殺沒打到人：橫貫光痕加兩道月牙；打死的敵人被銷毀後斬弧照樣播完', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await arena(browser, t);
  const r = await page.evaluate(() => {
    const { s, step, reset, log, layers, castToHit } = fx;
    reset(0);
    const before = layers();
    castToHit();
    const miss = { trace: !!s.blinkFx.trace, mid: s.blinkFx.mid.length, marks: s.blinkFx.marks.length };
    for (let i = 0; i < 12; i++) step();
    miss.arcs = log.arcs.size;
    for (let i = 0; i < 40; i++) step();
    miss.clean = s.blinkFx === null && layers() === before;
    /* 打死：殘血，命中後敵人直接銷毀 */
    const [foe] = reset(1, 1);
    castToHit();
    const killed = foe.getData('dead'), mark = s.blinkFx.marks[0], at = { x: mark.x, y: mark.y };
    foe.getData('shadow').destroy(); foe.destroy();
    for (let i = 0; i < 12; i++) step();
    const stay = s.blinkFx.marks[0];
    const kill = { killed, arcs: log.arcs.size, target: stay.target, same: stay.x === at.x && stay.y === at.y };
    for (let i = 0; i < 40; i++) step();
    kill.clean = s.blinkFx === null && layers() === before;
    /* 名額上限：手機一次最多畫 8 個目標 */
    reset(0);
    for (let i = 0; i < 12; i++) s.fxSlashMark(700 + i * 20, 400, 1, null);
    const cap = s.blinkFx.marks.length;
    s.clearBlinkFx();
    return { miss, kill, cap };
  });
  assert.deepEqual(r.miss, { trace: true, mid: 2, marks: 0, arcs: 2, clean: true });
  assert.deepEqual(r.kill, { killed: true, arcs: 3, target: null, same: true, clean: true });
  assert.equal(r.cap, 8);
});

test('瞬殺減少動態：不壓暗、不閃、不噴火星，斬弧只有 2 道', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await arena(browser, t, { reduced: true, mobile: true });
  const r = await page.evaluate(() => {
    const { s, step, reset, log, layers, castToHit } = fx;
    reset(1);
    const before = layers();
    const dims = castToHit();
    const out = { dims, dim: s.blinkFx.dim, first: [...log.arcs.values()], reduced: s.fxReduced };
    for (let i = 0; i < 12; i++) step();
    out.arcs = log.arcs.size;
    for (let i = 0; i < 30; i++) step();
    return { ...out, flash: log.flash, embers: log.embers, clean: s.blinkFx === null && layers() === before };
  });
  assert.deepEqual(r, { dims: [], dim: null, first: [0], reduced: true, arcs: 2, flash: 0, embers: 0, clean: true });
});

test('瞬殺被打斷、換房、重置、死亡、暫停時演出立刻清掉，壓暗層不殘留', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await arena(browser, t);
  const r = await page.evaluate(async () => {
    const { s, step, reset, layers, castToHit } = fx;
    const run = (cut, startup) => {
      reset(1);
      const before = layers();
      if (startup) { s.startMagic(1); step(); step(); step(); }
      else castToHit();
      const live = layers() > before;
      cut();
      return live && s.blinkFx === null && layers() === before;
    };
    const out = {};
    out.roomSwap = run(() => s.clearAttacks());                 /* zones.js 換房 */
    out.roomReset = run(() => s.clearClassActions());           /* 重置、傳送、掉坑 */
    out.pause = run(() => resetBattleInput());                  /* 暫停、失焦 */
    out.startup = run(() => s.clearClassActions(), true);
    out.cast = run(() => { s.cast = null; step(); }, true);     /* 招式被別的流程收掉 */
    /* v60：大絕中挨打不中斷，演出照常播完、照常收掉 */
    reset(1);
    const before = layers();
    s.startMagic(1); step(); step();
    s.invulnUntil = 0; s.hurtHero(3, s.hero.x + 40); step();
    out.hurtKeeps = !!s.cast && !!s.blinkFx;
    s.invulnUntil = Infinity;
    for (let i = 0; i < 70; i++) step();
    out.hurtClean = s.blinkFx === null && layers() === before;
    out.death = run(() => { s.invulnUntil = 0; s.hp = 1; s.die(); }); /* 最後跑：倒下後角色會飄起來 */
    return out;
  });
  assert.deepEqual(r, { roomSwap: true, roomReset: true, pause: true, startup: true, cast: true, death: true, hurtKeeps: true, hurtClean: true });
});

/* ---------- 城堡殘響：用離線音訊環境把整條遊戲音訊鏈算出來 ---------- */
const offlineAudio = () => {
  const Offline = window.OfflineAudioContext;
  window.impulses = 0;
  window.AudioContext = class extends Offline {
    constructor() { super(2, 44100 * 3, 44100); }
    get state() { return 'running'; }
    createBuffer(c, len, sr) { if (len > 44100) window.impulses++; return super.createBuffer(c, len, sr); }
  };
};
const measure = () => {
  window.render = async () => {
    const buf = await audioCtx.startRendering(), ch = [0, 1].map(c => buf.getChannelData(c));
    return (from, to) => {
      let peak = 0;
      for (const x of ch) for (let i = Math.floor(from * 44100); i < Math.min(x.length, to * 44100); i++) peak = Math.max(peak, Math.abs(x[i]));
      return peak;
    };
  };
  window.ready = async names => {
    AudioSfx.unlock();
    AudioSfx.prepare('mechanic', names);
    while (!names.every(n => AudioSfx.loaded(n) === SFX_FILES[n].n)) await new Promise(ok => setTimeout(ok, 20));
  };
};
async function audioPage(browser, t, extra) {
  const page = await load(browser, t, { init: offlineAudio });
  await page.evaluate(measure);
  if (extra) await page.evaluate(extra);
  return page;
}

test('殘響：有送出、尾音收得乾淨；靜音與停止全部連尾音一起停，下一聲照樣有', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  let page = await audioPage(browser, t);
  const wet = await page.evaluate(async () => {
    await ready(['prop-bell']);
    const lazy = impulses;
    const ok = playSfx('prop-bell');
    const peak = await render();
    return { ok, lazy, built: impulses, dry: peak(0, .4), tail: peak(.75, 1.2), late: peak(1.2, 1.5), end: peak(2.6, 3) };
  });
  assert.ok(wet.ok && wet.lazy === 0 && wet.built === 1, '脈衝第一次播音才建立 ' + JSON.stringify(wet));
  assert.ok(wet.dry > .05 && wet.tail > .003, '乾聲之後有尾音 ' + JSON.stringify(wet));
  assert.ok(wet.tail > wet.late && wet.end < .001, '尾音一路衰減到收掉 ' + JSON.stringify(wet));
  for (const stop of ['AudioSfx.setMuted(true)', 'AudioSfx.stopAll()', 'AudioSfx.suspend()']) {
    page = await audioPage(browser, t);
    const r = await page.evaluate(async stop => {
      await ready(['prop-bell']);
      playSfx('prop-bell');
      eval(stop);
      await new Promise(ok => setTimeout(ok, 90));
      const peak = await render();
      return peak(.05, 3);
    }, stop);
    assert.ok(r < .0005, stop + ' 之後沒有聲音 ' + r);
  }
  page = await audioPage(browser, t);
  const again = await page.evaluate(async () => {
    await ready(['prop-bell', 'level-up']);
    playSfx('prop-bell'); AudioSfx.stopAll();
    await new Promise(ok => setTimeout(ok, 90));
    playSfx('level-up');
    const peak = await render();
    return { tail: peak(1.2, 1.7), built: impulses };
  });
  assert.ok(again.tail > .002 && again.built === 1, '停止後重建匯流排，脈衝不重算 ' + JSON.stringify(again));
});

/* v96 起揮空（.05）與一般命中（.12）帶一點點城堡回音，其餘照舊 */
test('殘響：分級送出，連打的聲音是乾的', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await audioPage(browser, t);
  const r = await page.evaluate(async () => {
    await ready(['jump', 'ui-click', 'swing-wrench', 'land']);
    for (const k of ['jump', 'ui-click', 'land']) playSfx(k, { job: 'mechanic' });
    const peak = await render();
    const amount = (k, o) => reverbAmount(k, o);
    return {
      tail: peak(.6, 3), impulses,
      much: ['prop-bell', 'puzzle-solved', 'stage-clear', 'level-up', 'quiz-ok', 'quiz-wrong', 'door', 'chest-open', 'foe-roar', 'boss-heavy', 'hero-down', 'transform'].map(k => amount(k)),
      mid: [amount('magic'), amount('hit', { crit: true }), amount('boom')],
      low: [amount('attack'), amount('jump'), amount('land'), amount('ui-click'), amount('hit', { light: true }), amount('hit', {})],
    };
  });
  assert.equal(r.impulses, 0, '只有乾聲時不用建脈衝');
  assert.equal(r.tail, 0, '跳、落地、介面沒有尾音');
  assert.ok(r.much.every(v => v >= .5), JSON.stringify(r.much));
  assert.ok(r.mid.every(v => v >= .15 && v < .5), JSON.stringify(r.mid));
  assert.ok(r.low.every(v => v <= .12), JSON.stringify(r.low));
});

test('殘響：十聲大場面疊在一起也不削波', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const page = await audioPage(browser, t);
  const r = await page.evaluate(async () => {
    const events = [['boss-heavy'], ['foe-roar'], ['prop-bell'], ['stage-clear'], ['level-up'], ['door'], ['chest-open'],
      ['magic', { job: 'mechanic' }], ['boom'], ['hit', { src: 'wrench', crit: true, killed: true }]];
    await ready([...new Set(events.flatMap(([k, o]) => sfxCues(k, o || {}).map(c => c[0])))]);
    Music.stop();
    const played = events.map(([k, o]) => playSfx(k, o));
    const peak = await render();
    return { played: played.every(Boolean), peak: peak(0, 3) };
  });
  assert.ok(r.played && r.peak > .2 && r.peak < 1, JSON.stringify(r));
});

test('殘響：不支援或建立失敗時照舊播乾聲，遊戲不中斷', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  for (const broken of [
    () => { window.AudioContext.prototype.createConvolver = undefined; },
    () => { window.AudioContext.prototype.createConvolver = () => { throw Error('不支援'); }; },
  ]) {
    const page = await audioPage(browser, t, broken);
    const r = await page.evaluate(async () => {
      await ready(['prop-bell', 'level-up']);
      const ok = [playSfx('prop-bell'), playSfx('level-up')];
      AudioSfx.stopAll();
      await new Promise(done => setTimeout(done, 60));
      ok.push(playSfx('quiz-ok'), playSfx('door'));
      const peak = await render();
      return { ok, dry: peak(0, .4), tail: peak(2, 3) };
    });
    assert.deepEqual(r.ok, [true, true, true, true]);
    assert.ok(r.dry > .05 && r.tail === 0, JSON.stringify(r));
  }
});
