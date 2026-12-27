require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v76 星落：威力要明顯勝過同時間的普攻、演出與扣血同一刻、不越過柵欄、結束後不留東西 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, gender, { block, reduced } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) && !block?.test(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async g => { await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob('appraiser'); pickGender(g); startGame(); }, gender);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); let now = s.time.now; s.fxHitstop = () => {}; Math.random = () => .5; /* 不出暴擊、傷害固定 */
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const mobs = s.mobs.getChildren(); mobs.forEach(m => { m.body.enable = false; m.setPosition(-900, 0); });
    const put = (i, x, y = 416) => { const m = mobs[i]; m.body.enable = true; m.body.moves = false; m.setPosition(x, y).setData({ hp: 1e6, maxhp: 1e6, home: x, lockUntil: Infinity }); m.body.updateFromGameObject(); return m; };
    const stand = (x, y = GROUND_Y) => { s.clearAttacks(); s.cast = null; s.comboRestUntil = 0; s.atkPoseUntil = 0; s.comboStage = -1; s.lastAtk = -1e9; s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 20; i++) step(); s.hp = s.maxhp; s.invulnUntil = 1e12; };
    const cast = (x, y, face) => { stand(x, y); s.magicReadyAt = 0; s.mana = 100; s.startMagic(face); return s.cast; };
    window.q = { s, step, put, stand, cast, mobs };
  });
  return page;
}

test('v76 同樣站著不動的時間裡，星落打單體至少是普攻的 2.2 倍，一群敵人每隻都吃到巨星；放完才能移動', { timeout: 60000 }, async t => {
  const page = await open(t, '女版');
  const r = await page.evaluate(() => {
    const { s, step, put, stand, cast } = q, hero = s.hero, a = put(0, 1210), lost = m => 1e6 - m.getData('hp');
    const c = cast(1000, GROUND_Y, 1), from = s.time.now; let moved = 0;
    BattleInput.right = true; while (s.cast === c) { step(); if (s.cast === c) moved = Math.max(moved, Math.abs(hero.body.center.x - c.x0 || 0), Math.abs(hero.body.velocity.x)); } BattleInput.right = false;
    const spent = s.time.now - from, star = lost(a);
    a.setData('hp', 1e6); stand(1000); const start = s.time.now; while (s.time.now - start < spent + 400) { if (s.time.now - start < spent) s.attack(1); step(); }
    const basic = lost(a), group = [put(0, 1120), put(1, 1210), put(2, 1300)]; cast(1000, GROUND_Y, 1); for (let i = 0; i < 100; i++) step();
    return { spent, star, basic, moved, group: group.map(lost), close: (() => { group.slice(1).forEach(m => { m.body.enable = false; }); put(0, 1010); cast(1000, GROUND_Y, 1); for (let i = 0; i < 100; i++) step(); return lost(a); })(), cost: s.spellCost(), atk: s.cfg.stats.atk };
  });
  const m = JSON.stringify(r);
  assert.ok(r.star >= r.basic * 2.2 && r.star <= r.basic * 5, m);
  assert.ok(r.group.every(v => v >= r.atk * 5.5), m);
  assert.ok(r.close >= r.atk * 5.5, '貼在身前也要打得到 ' + m);
  assert.ok(r.moved === 0 && r.spent > 1000 && r.spent < 1400 && r.cost === 65, m);
});

test('v76 巨星觸地、爆光、聲音與扣血在同一幀；小星剛敲過護盾，巨星那一下仍算數', { timeout: 60000 }, async t => {
  const page = await open(t, '男版');
  const r = await page.evaluate(() => {
    const { s, step, put, cast } = q, a = put(0, 1210), log = [], real = playSfx; let n = 0, shake = 0;
    playSfx = (k, o) => { if (k === 'starfall') log.push([n, !!o.big]); return real(k, o); };
    const cam = s.cameras.main, was = cam.shake; cam.shake = function (d, i) { shake = Math.max(shake, i); return was.apply(this, arguments); };
    const c = cast(1000, GROUND_Y, 1), hits = [], booms = []; let hp = 1e6, dim = 0, sky = 0, count = 0;
    while (s.starShow && n < 200) { n++; step(); if (!s.starShow) break; dim = Math.max(dim, s.starShow.dim.alpha); sky = Math.max(sky, s.starShow.sky.alpha);
      const now = a.getData('hp'); if (now < hp) hits.push([n, hp - now]); hp = now; if (s.starShow.booms.length > count) { count = s.starShow.booms.length; booms.push([n, s.starShow.booms.at(-1).a.visible]); } }
    const fight = s.bossFight; s.bossFight = { lastShieldHit: 9e9 }; s.starLand({ ...c.stars[4], comet: null }); const shield = s.bossFight.lastShieldHit; s.bossFight = fight;
    return { log, hits, booms, shake, dim, sky, n, shield: shield === -Infinity, left: s.starShow };
  });
  const m = JSON.stringify(r);
  assert.equal(r.log.length, 6, m); assert.deepEqual(r.log.slice(0, 5).map(l => l[1]), [false, false, false, false, true], m);
  assert.deepEqual(r.hits.map(h => h[0]), r.log.slice(0, 5).map(l => l[0]), m); assert.deepEqual(r.booms.map(b => b[0]), r.hits.map(h => h[0]), m);
  assert.ok(r.booms.every(b => b[1]) && r.hits[4][1] > r.hits[0][1] * 4 && r.shake >= .012 && r.dim > .5 && r.sky > .9 && r.shield && r.left === null, m);
});

test('v76 星星不越過柵欄與橋中線；高台上放會落在高台，超出高台的落到下面；中斷與放完都不留下任何圖', { timeout: 60000 }, async t => {
  const page = await open(t, '女版');
  const r = await page.evaluate(() => {
    const { s, step, put, cast } = q, fence = s.fenceZone.body, top = DEMO.platform.top, out = [];
    for (const [name, x, y, face] of [['柵欄前', fence.left - 140, GROUND_Y, 1], ['柵欄後', fence.right + 140, GROUND_Y, -1], ['貼著柵欄', fence.left - 40, GROUND_Y, 1], ['橋前', 3520, GROUND_Y, 1], ['高台', DEMO.platform.x1 + 20, top, 1], ['高台邊', DEMO.platform.x2 - 20, top, 1]]) {
      if (name === '高台邊') { q.mobs[0].body.enable = false; q.mobs[0].setPosition(-900, 0); }
      if (name === '高台') put(0, DEMO.platform.x2 - 20, top - 54); const c = cast(x, y, face); let over = -1e9, n = 0; const all = new Set();
      while (s.starShow && n++ < 200) { step(); s.starShow?.all.forEach(o => all.add(o)); for (const b of s.starShow?.booms || []) { const stop = c.stars[0].stopX; if (stop !== undefined) over = Math.max(over, (b.x - stop) * face + b.rx, (b.x - stop) * face + Math.max(b.a.displayWidth, b.b?.displayWidth || 0) / 2, (s.starShow.x - stop) * face + s.starShow.disc.displayWidth * s.starShow.sky.scaleX / 2); } }
      out.push({ name, bottom: q.mobs[0].body.bottom, over: Math.round(over), foot: c.stars.map(h => h.originY), left: [...all].filter(o => o.active).length, hurt: 1e6 - q.mobs[0].getData('hp'), stop: c.stars[4].stopX !== undefined });
    }
    q.mobs[0].body.enable = false; const all = []; for (const end of [() => s.clearAttacks(), () => { s.invulnUntil = 0; s.hp = 1; s.hurtHero(99, 0); }]) { cast(1000, GROUND_Y, 1); for (let i = 0; i < 50; i++) step(); const o = s.starShow.all.slice(); end(); all.push([s.starShow, o.filter(v => v.active).length]); }
    return { out, all, top, ground: GROUND_Y };
  });
  const m = JSON.stringify(r);
  for (const v of r.out) { assert.equal(v.left, 0, m); if (/柵欄|橋/.test(v.name)) assert.ok(v.stop && v.over <= 1, m); }
  assert.ok(r.out[4].foot.every(y => y === r.top) && r.out[4].hurt >= 90 && r.out[5].foot.every(y => y === r.ground), m);
  assert.deepEqual(r.all, [[null, 0], [null, 0]], m);
});

test('v76 圖檔缺了照樣放得出來；減少動態效果時沒有白光、震動，傷害一樣', { timeout: 60000 }, async t => {
  const run = async opt => {
    const page = await open(t, '女版', opt);
    return page.evaluate(() => {
      const { s, step, put, cast } = q, a = put(0, 1210); let white = 0, shake = 0, n = 0; s.cameras.main.shake = () => { shake++; };
      const art = s.textures.exists('fx-star-comet'); cast(1000, GROUND_Y, 1); while (s.starShow && n++ < 200) { step(); white = Math.max(white, s.starShow?.white.alpha || 0); }
      return { art, white: white > .1, shake: shake > 0, hurt: 1e6 - a.getData('hp'), left: s.starShow };
    });
  };
  const [ok, none, calm] = await Promise.all([run(), run({ block: /fx-star/ }), run({ reduced: true })]);
  assert.deepEqual([ok.art, ok.white, ok.shake, none.art, none.white, calm.white, calm.shake], [true, true, true, false, true, false, false], JSON.stringify([ok, none, calm]));
  assert.ok(ok.hurt === none.hurt && ok.hurt === calm.hurt && ok.left === null && calm.left === null, JSON.stringify([ok, none, calm]));
});
