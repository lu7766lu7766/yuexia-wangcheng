require('./helpers/corridor.cjs'); /* 這支測的是長廊與守衛戰（大地圖的備援），見 helpers/corridor.cjs */
/* v94 公平：大絕要勝過同時間的普攻；紅色預告畫到哪、就只打到哪；致死的那一格不留招式 */
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job = 'builder') {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore);
  return page;
}

for (const job of ['builder', 'mechanic', 'appraiser'])
  test('大絕單體傷害勝過同時間站著連打：' + job, { timeout: 90000 }, async t => {
    const page = await open(t, job);
    const r = await page.evaluate(() => {
      const s = battleScene; phaserGame.loop.sleep(); let now = s.time.now; s.fxHitstop = () => {}; Math.random = () => .5;
      const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.step(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); };
      const mobs = s.mobs.getChildren(); mobs.forEach(m => { m.body.enable = false; m.setPosition(-900, 0); });
      const m = mobs[0], dist = S.job === 'appraiser' ? 210 : 80;
      const ready = () => {
        s.clearAttacks(); s.clearClassActions(); s.cast = null; s.comboRestUntil = 0; s.atkPoseUntil = 0; s.comboStage = -1; s.lastAtk = -1e9; s.magicReadyAt = 0; s.mana = 100;
        s.hero.setPosition(1000, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
        for (let i = 0; i < 40; i++) step();
        m.body.enable = true; m.body.moves = false; m.setPosition(s.hero.x + dist, 416).setData({ hp: 1e6, maxhp: 1e6, home: m.x, lockUntil: Infinity }); m.body.updateFromGameObject();
      };
      ready(); s.startMagic(1);
      const from = s.time.now; let spent = 0; step();
      while (s.time.now - from < 3000) { if (!spent && s.canAttackNow?.() !== false && !s.cast && s.time.now >= s.atkPoseUntil && s.time.now >= (s.lockUntil || 0)) spent = s.time.now - from; step(); }
      const ult = 1e6 - m.getData('hp');
      ready(); const start = s.time.now;
      while (s.time.now - start < spent + 400) { if (s.time.now - start < spent) s.attack(1); step(); }
      return { spent: Math.round(spent), ult, basic: 1e6 - m.getData('hp') };
    });
    const m = JSON.stringify(r); t.diagnostic(m);
    assert.ok(r.spent > 250 && r.spent < 1600, m);
    assert.ok(r.ult >= r.basic * 1.12, m); assert.ok(r.ult <= r.basic * 6, m);
  });

const enter = async (page, id) => {
  await page.evaluate(id => { S.quest = { [id]: { talk: true, found: QUEST_ROOMS[id].props.map(p => p.id), pass: true, lose: 0 } }; openRoom(id); }, id);
  await page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, id);
  await page.evaluate(() => { battleScene.hero.setPosition(1500, GROUND_Y); battleScene.syncHeroBody(); battleScene.quest.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight');
  await page.evaluate(() => { phaserGame.loop.sleep(); let now = battleScene.time.now; window.step = () => { now = Math.max(now, battleScene.time.now) + 1000 / 60; phaserGame.step(now, 1000 / 60); }; });
};

test('守衛的地面招式：站在紅帶外側 3 像素、貼著牠背後，都不會中；站在紅帶裡會中', { timeout: 180000 }, async t => {
  const page = await open(t), bad = [];
  for (const [id, moves] of [['pro-01', ['charge', 'strike']], ['pro-02', ['pounce', 'strike']], ['pro-03', ['pageBoomerang', 'pageRush', 'strike']], ['pro-04', ['swordDash', 'strike']], ['pro-05', ['inkWave', 'strike']]]) {
    await enter(page, id);
    bad.push(...await page.evaluate(moves => {
      const s = battleScene, q = s.quest, out = [], keep = s.hurtHero, band = window.dangerBand, column = window.dangerColumn; let hits = 0, seen = null, fall = null, why;
      s.hurtHero = (d, x) => { hits++; why = [d, Math.round(x), Math.round(q.boss.x), q.waves.map(w => Math.round(w.x)), q.act?.stage].join(); };
      window.dangerBand = (g, x, y, w, h, k) => { if (h > 40 || !seen || seen.h <= 40) seen = { l: x, r: x + w, h }; return band(g, x, y, w, h, k); };
      window.dangerColumn = (g, x, y, w, ...rest) => { fall = [x, x + w]; return column(g, x, y, w, ...rest); };
      /* 站位：先照預告跑一次看紅帶畫在哪，再站到要測的地方重跑一次 */
      const run = (name, at) => {
        hits = 0; seen = fall = null; q.waves = []; const bx = 1700, hold = at ?? bx - 70;
        const put = x => { s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); };
        put(bx - 70); q.boss.setPosition(bx, q.floorY); q.act = { name, stage: 'wind', t: 0, dir: -1, x: bx - 70 };
        for (let i = 0; i < 500 && !(q.act?.stage === 'open' && !q.waves.length); i++) {
          const a = q.act, C = q.data.boss.moveParams[name], late = a?.name === 'rest' || (name === 'strike' || name === 'swordDash' ? a?.sub === 'raise' && a.t > (C.raise || q.v(C.wind)) * .75 || a?.sub === 'hit' || a?.sub === 'slash' : a?.stage !== 'wind' || a.t > q.v(C.wind) - 40);
          if (a?.stage === 'open' || a?.name !== name && a?.name !== 'rest') { q.act = { name: 'rest', t: 0, len: 1e9 }; }
          if (q.act.name === 'rest' && !q.waves.length) break; /* 收招後只等飛出去的東西跑完 */
          put(late ? hold : bx - 70); step();
          if (name === 'strike' && a?.sub === 'hit') break;
        }
        return hits;
      };
      for (const name of moves) {
        const near = run(name), b = seen; if (b && fall) { b.l = Math.min(b.l, fall[0]); b.r = Math.max(b.r, fall[1]); }
        if (!b) { out.push([q.id, name, '沒有紅帶']); continue }
        if (!near) out.push([q.id, name, '站在紅帶裡卻沒中', b]);
        for (const x of [b.r + 3, b.l - 3]) if (x > q.data.gate + 30 && x < q.data.width - 30) { const n = run(name, x); if (n) out.push([q.id, name, '紅帶外還是中', Math.round(x), b, why]) }
      }
      window.dangerBand = band; window.dangerColumn = column; s.hurtHero = keep; phaserGame.loop.wake(); return out;
    }, moves));
    await page.evaluate(() => leaveQuest()); await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body?.blocked.down);
  }
  assert.deepEqual(bad, []);
});

test('信使突進：第一段和折返都從身後畫起，寬度和判定一樣', { timeout: 60000 }, async t => {
  const page = await open(t), src = fs.readFileSync(path.join(ROOT, 'js/foes/boss.js'), 'utf8');
  assert.equal(await page.evaluate(() => BOSS_ARENA.bandPad), 64);
  assert.match(src, /Math\.abs\(s\.hero\.x-b\.x\)<64&&/);
  assert.equal(src.match(/this\.rushWarn\(a,b\.x-a\.dir\*BOSS_ARENA\.bandPad,/g).length, src.match(/this\.rushWarn\(a,/g).length);
});

test('石刺打倒主角的那一格：招式全部收掉，不會再畫一次、也不會繼續往前跑', { timeout: 60000 }, async t => {
  const page = await open(t); await enter(page, 'pro-02');
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest; q.data.boss.moveParams.masonCollapse = { wave: 300, dmg: 999 };
    s.hero.setPosition(1500, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.invulnUntil = 0; s.hp = 1; s.gear.dodge = 0; q.boss.setPosition(1950, q.floorY);
    q.act = { name: 'rest', t: 0, len: 1e9 }; q.waves = [{ move: 'masonCollapse', x: 1500, dir: 1, hit: false }, { move: 'masonCollapse', x: 1800, dir: 1, hit: false }];
    let n = 0; while (!s.dead && n++ < 10) step();
    const first = [s.dead, q.waves.length, q.fx.commandBuffer.length, q.shots.commandBuffer.length];
    step(); step(); const later = [q.waves.length, q.fx.commandBuffer.length, q.shots.commandBuffer.length];
    delete q.data.boss.moveParams.masonCollapse; phaserGame.loop.wake(); return { first, later };
  });
  assert.deepEqual(r, { first: [true, 0, 0, 0], later: [0, 0, 0] });
});
