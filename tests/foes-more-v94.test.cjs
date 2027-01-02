/* v94 十三種新怪（T-27）：每種有自己的預備→出手→空檔，躲得掉、打得倒、換房與倒下不留東西。
   用一間假的試打場，停掉遊戲迴圈後一格一格往前推，結果固定。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const KINDS = ['hound', 'archer', 'merman', 'raven', 'ghost', 'spider', 'clockwork', 'mimic', 'inkslime', 'quill', 'snakehead', 'rubble', 'portrait'];

async function open(t, job = 'builder', { castle = false, reduced = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  if (!castle) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (typeof CASTLE !== 'undefined') CASTLE.on = false; }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}

/* 試打場：平地、左邊一個坑（魚人用）、右邊一座石台 */
async function arena(page, kinds = KINDS) {
  await page.evaluate(kinds => {
    ZONES.rooms.court = { name: '試打場', width: 1170, bg: 'z-bg-square', safe: true, gaps: [{ from: 190, to: 300 }], platforms: [{ x1: 820, x2: 1100, top: 330 }], things: [], foes: kinds };
    phaserGame.scene.start('Explore', Zones.data('court', '', { startX: 500 }));
  }, kinds);
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.hero.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = () => battleScene; let now = s().time.now;
    const T = window.T = {
      step(ms = 1000 / 60) {
        for (let i = 0; i < Math.max(1, Math.round(ms / (1000 / 60))); i++) {
          now = Math.max(now, s().time.now) + 1000 / 60;
          phaserGame.headlessStep(now, 1000 / 60);
          if (s().physics.world.isPaused) s().clearHitstop();
        }
      },
      clear() {
        const g = s();
        g.clearFoeShots();
        for (const m of g.mobs.getChildren().slice()) {
          for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy();
          g.dropEliteLook(m); m.destroy();
        }
        g.mobs.clear(false, false); g.respawns = []; g.quakeAir.clear();
        g.clearAttacks(); g.clearClassActions(); g.cast = null; g.quake = null; g.dash = null;
        g.eliteG?.clear(); resetBattleInput();
      },
      spawn(kind, x, opt, elite = false) {
        s().spawnMobs([[x, kind, elite, opt]]);
        return s().mobs.getChildren().at(-1);
      },
      place(x, y = GROUND_Y) {
        const g = s();
        g.hero.body.reset(x, y); g.hero.setVelocity(0, 0); g.syncHeroBody();
        g.hp = g.maxhp; g.invulnUntil = 0; g.hurtUntil = 0; g.lockUntil = 0; g.atkPoseUntil = 0; g.comboRestUntil = 0; g.magicReadyAt = 0; g.mana = 100;
      },
      pose: m => m.more.def.names[+m.frame.name.slice(1)],
    };
    T.clear(); s().gear.dodge = 0;
  });
}

/* 每種怪怎麼擺：x＝怪、hero＝站在哪會被打、lock＝預備到幾毫秒後落點就固定了（之後才跑得掉） */
const SETUP = {
  hound: { x: 720, hero: 560, lock: 120 }, archer: { x: 720, hero: 420, lock: 120 }, merman: { x: 720, hero: 500, lock: 120 },
  raven: { x: 700, hero: 560, lock: 390 }, ghost: { x: 700, hero: 560, lock: 1160 }, spider: { x: 660, hero: 640, lock: 120 },
  clockwork: { x: 700, hero: 610, lock: 120 }, mimic: { x: 700, hero: 620, lock: 120 }, inkslime: { x: 720, hero: 540, lock: 430 },
  quill: { x: 720, hero: 560, lock: 120 }, snakehead: { x: 720, hero: 640, lock: 120 }, rubble: { x: 720, hero: 570, lock: 120 },
  portrait: { x: 700, hero: 615, lock: 120 },
};

/* 跑一招：回傳階段順序、姿勢、扣了幾次血 */
function cycle(page, kind, dodge, elite = false) {
  return page.evaluate(([kind, cfg, dodge, elite]) => {
    const s = battleScene; T.clear(); T.place(cfg.hero);
    const m = T.spawn(kind, cfg.x, undefined, elite);
    const stages = [], poses = new Set(); let hits = 0, hp = s.hp, dodged = false, started = false, windMs = 0, bang = false, red = 0;
    const band = window.dangerBand, spot = window.dangerSpot; /* 紅色警告有沒有畫出來 */
    window.dangerBand = (...a) => { red++; return band(...a); }; window.dangerSpot = (...a) => { red++; return spot(...a); };
    for (let i = 0; i < 1400; i++) {
      const a = m.more.a, stage = a?.stage;
      if (stage && stages.at(-1) !== stage) stages.push(stage);
      if (stage) { started = true; m.setData('lastAtk', 1e12); } /* 只看這一招 */
      if (stage === 'wind') { windMs += 1000 / 60; bang ||= m.getData('warnTxt').visible; }
      poses.add(T.pose(m));
      if (dodge && !dodged && stage === 'wind' && a.age > cfg.lock) {
        dodged = true;
        s.hero.body.reset(cfg.x < 585 ? 1140 : (cfg.hero < cfg.x ? Math.min(1140, cfg.x + 440) : 90), GROUND_Y); s.syncHeroBody(); s.invulnUntil = 0;
      }
      T.step();
      if (s.hp < hp) hits++; hp = s.hp;
      if (started) m.setData('lastAtk', 1e12); /* 收招會重設冷卻，再壓回去 */
      if (started && !m.more.a && !s.foeShots.length) break;
    }
    window.dangerBand = band; window.dangerSpot = spot;
    return { red, stages, poses: [...poses], hits, windMs, bang, names: m.more.def.names, left: s.foeShots.length };
  }, [kind, SETUP[kind], dodge, elite]);
}

test('每種新怪：預備→出手→空檔，站著不動剛好挨一下，預備時跑開就打不到', { timeout: 120000 }, async t => {
  const page = await open(t); await arena(page);
  const bad = [];
  for (const kind of KINDS) {
    const stand = await cycle(page, kind, false), run = await cycle(page, kind, true);
    const info = JSON.stringify({ stand, run: { stages: run.stages, hits: run.hits } });
    if (stand.stages.join() !== 'wind,go,rest') bad.push(kind + ' 順序 ' + info);
    if (stand.hits !== 1) bad.push(kind + ' 站著挨了 ' + stand.hits + ' 下 ' + info);
    if (run.hits !== 0) bad.push(kind + ' 跑開還是挨打 ' + info);
    if (stand.poses.length < 3) bad.push(kind + ' 姿勢太少 ' + stand.poses);
    if (stand.bang || stand.red) bad.push(kind + ' 是一般小怪，不該有紅色警告或驚嘆號');
    if (stand.windMs < 380) bad.push(kind + ' 預備太短 ' + stand.windMs);
    if (stand.left || run.left) bad.push(kind + ' 投射物沒清掉');
  }
  assert.deepEqual(bad, []);
});

test('紅色預告畫到哪、就只打到哪：每種用紅帶預告的怪，出手判定不超出最後一次紅帶', { timeout: 120000 }, async t => {
  const page = await open(t); await arena(page);
  const bad = await page.evaluate(([kinds, setup]) => {
    const s = battleScene, out = [], band = s.moreBand, strike = s.moreStrike; s.gear.dodge = 0;
    for (const kind of kinds) for (const side of [-1, 1]) {
      let warn = null, hit = null;
      s.moreBand = function (a, b, ...rest) { warn = [Math.min(a, b), Math.max(a, b)]; return band.call(this, a, b, ...rest); };
      s.moreStrike = function (m, a, l, r, ...rest) { hit = hit ? [Math.min(hit[0], l), Math.max(hit[1], r)] : [l, r]; return strike.call(this, m, a, l, r, ...rest); };
      T.clear(); T.place(side < 0 ? setup[kind].hero : 2 * setup[kind].x - setup[kind].hero); const m = T.spawn(kind, setup[kind].x);
      if (m.more.hang) { m.setData('hp', m.getData('maxhp') - 1); T.step(1600); warn = hit = null; }
      for (let i = 0; i < 400 && m.more.a?.stage !== 'rest'; i++) { s.invulnUntil = 1e12; T.step(); }
      if (!warn || !hit || hit[0] < warn[0] - 1 || hit[1] > warn[1] + 1) out.push([kind, side, warn, hit]);
    }
    s.moreBand = band; s.moreStrike = strike; return out;
  }, [['hound', 'merman', 'ghost', 'spider', 'clockwork', 'mimic', 'quill', 'rubble', 'portrait'], { ...SETUP, merman: { x: 700, hero: 620 } }]);
  assert.deepEqual(bad, []);
});

for (const job of ['builder', 'mechanic', 'appraiser'])
  test(job + '：普攻打得倒每一種新怪，大絕每一種都扣得到血', { timeout: 180000 }, async t => {
    const page = await open(t, job); await arena(page);
    const r = await page.evaluate(([kinds, setup, job]) => {
      const s = battleScene, out = [];
      /* 貼著怪打；打不到就跳起來打（飛在空中的怪） */
      const fight = (m, frames) => {
        const start = m.getData('hp'); let lastHp = start, dry = 0;
        for (let i = 0; i < frames && m.active && !m.getData('dead'); i++) {
          if (!m.more.hang) m.setData('lastAtk', 1e12); s.invulnUntil = 1e12; /* 掛著的蜘蛛要讓牠掉下來 */ s.hp = s.maxhp; s.mana = 100;
          const dist = job === 'appraiser' ? 170 : 72, dx = m.x - s.hero.x;
          if (i % 45 === 0 && (Math.abs(dx) > dist + 40 || Math.abs(dx) < 30) && s.hero.body.blocked.down) { s.hero.body.reset(Phaser.Math.Clamp(m.x - dist * (m.x > 400 ? 1 : -1), 340, 1100), GROUND_Y); s.syncHeroBody(); }
          const face = Math.sign(m.x - s.hero.x) || 1; s.face = face;
          if (m.getData('hp') < lastHp) { lastHp = m.getData('hp'); dry = 0; } else dry++;
          if (dry > 90 && s.hero.body.blocked.down && i % 40 === 0) { BattleInput.jumpTap = true; BattleInput.jump = true; }
          if (i % 40 === 14) BattleInput.jump = false;
          if (i % 12 === 0) BattleInput.attackTap = face;
          T.step();
        }
        BattleInput.jump = false;
        return start - (m.getData('hp') ?? 0);
      };
      for (const kind of kinds) {
        T.clear(); T.place(setup[kind].hero);
        let m = T.spawn(kind, setup[kind].x);
        fight(m, 1800);
        const killed = !m.active || m.getData('dead');
        T.step(1200);
        /* 大絕：站定放一次 */
        T.clear(); T.place(setup[kind].x - (job === 'appraiser' ? 200 : 90));
        m = T.spawn(kind, setup[kind].x);
        m.setData({ lastAtk: 1e12, hp: 4000, maxhp: 4000 }); /* 攻城師大絕暴擊會超過 400 */ T.step(500);
        if (m.more.hang) { m.setData('hp', 3999); m.setData('lastAtk', 0); T.step(1600); m.setData('lastAtk', 1e12); }
        let ult = 0;
        for (let k = 0; k < 3 && !ult; k++) {
          const hp = m.getData('hp');
          s.hero.body.reset(Phaser.Math.Clamp(m.x - (job === 'appraiser' ? 200 : 90), 340, 1100), GROUND_Y); s.syncHeroBody();
          s.invulnUntil = 1e12; s.mana = 100; s.magicReadyAt = 0; s.atkPoseUntil = 0; s.cast = null;
          BattleInput.magicTap = Math.sign(m.x - s.hero.x) || 1;
          T.step(2600);
          ult = hp - m.getData('hp');
        }
        out.push({ kind, killed, ult });
      }
      return out;
    }, [KINDS, SETUP, job]);
    assert.deepEqual(r.filter(x => !x.killed).map(x => x.kind), [], JSON.stringify(r));
    assert.deepEqual(r.filter(x => !(x.ult > 0)).map(x => x.kind), [], JSON.stringify(r));
  });

test('幽魂淡出時打不到；寶箱怪靠近前不動、先下手多一半傷害還多一片碎片；發條衛兵停住時更痛', { timeout: 90000 }, async t => {
  const page = await open(t); await arena(page, ['ghost', 'mimic', 'clockwork']);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {};
    const hit = (m, extra = {}) => { const hp = m.getData('hp'); s.damageMob(m, 10, 1, false, 0, 0, undefined, extra); if (s.physics.world.isPaused) s.clearHitstop(); return hp - m.getData('hp'); };
    T.clear(); T.place(560);
    let m = T.spawn('ghost', 700);
    for (let i = 0; i < 400 && !(m.more.a?.stage === 'wind' && m.more.a.age > 750); i++) T.step();
    out.faded = [hit(m), s.foes().includes(m), m.alpha < .2, s.attackBodies().has(m)];
    for (let i = 0; i < 400 && m.more.a?.stage !== 'rest'; i++) T.step();
    out.after = [hit(m), s.foes().includes(m)];
    T.clear(); T.place(90);
    m = T.spawn('mimic', 700); const x0 = m.x; const seen = new Set(); let moved = 0;
    for (let i = 0; i < 360; i++) { T.step(); moved = Math.max(moved, Math.abs(m.x - x0)); seen.add(T.pose(m)); }
    out.still = [moved < 4, seen.has('shut'), seen.has('peek'), !m.more.a, !m.getData('warnTxt').visible];
    const scraps = S.loot.scraps;
    out.first = hit(m); m.setData('hp', 1); hit(m); out.scrap = S.loot.scraps - scraps;
    T.step(1200); T.clear(); T.place(90);
    m = T.spawn('mimic', 700); T.place(640);
    for (let i = 0; i < 120 && !m.more.awake; i++) T.step();
    out.woke = m.more.awake; T.place(90); T.step(2500); out.plain = hit(m);
    T.clear(); T.place(610);
    m = T.spawn('clockwork', 700); m.setData({ hp: 999, maxhp: 999 });
    let punches = 0, was = '';
    for (let i = 0; i < 700 && !m.more.a?.stall; i++) { if (m.more.a?.stage === 'go' && was !== 'go') punches++; was = m.more.a?.stage; T.step(); s.invulnUntil = 1e12; s.hero.body.reset(610, GROUND_Y); }
    out.punches = punches; T.step(100); const pose = T.pose(m); out.stall = [hit(m), pose];
    T.step(1700); m.more.a = null; m.setFlipX(true);
    s.hero.body.reset(600, GROUND_Y); s.syncHeroBody();
    out.front = [hit(m), hit(m, { ultimate: true })];
    return out;
  });
  assert.deepEqual(r.faded, [0, false, true, false], JSON.stringify(r));
  assert.deepEqual(r.after, [10, true]);
  assert.deepEqual(r.still, [true, true, true, true, true], JSON.stringify(r));
  assert.equal(r.first, 15); assert.equal(r.scrap, 1); assert.ok(r.woke); assert.equal(r.plain, 10);
  assert.equal(r.punches, 2); assert.equal(r.stall[0], 15); assert.equal(r.stall[1], 'spent');
  assert.deepEqual(r.front, [5, 13]); /* 正面擋普攻；大絕擋不住，還打中硬殼弱點 ×1.3 */
});

test('墨水怪只分一次：兩隻小的一下就倒、不給經驗、不會再長回來', { timeout: 90000 }, async t => {
  const page = await open(t); await arena(page, ['inkslime']);
  const r = await page.evaluate(() => {
    const s = battleScene; T.clear(); T.place(90);
    const m = T.spawn('inkslime', 700); const kills = s.kills;
    s.damageMob(m, 999, 1, false, 0, 0); if (s.physics.world.isPaused) s.clearHitstop();
    const kids = s.mobs.getChildren().filter(k => k !== m);
    const born = kids.map(k => [k.getData('hp'), k.more.small, k.getData('untouchable'), k.getData('spawnIdx') === undefined, k.getData('noRespawn'), k.scaleY < m.scaleY * .7]);
    T.step(900);
    const ready = kids.map(k => [!!k.getData('untouchable'), Math.round(k.body.bottom)]);
    const xp = []; const earn = s.earnXp; s.earnXp = n => xp.push(n);
    for (const k of kids) { s.damageMob(k, 1, 1, false, 0, 0); if (s.physics.world.isPaused) s.clearHitstop(); }
    T.step(1500); s.earnXp = earn;
    return { n: kids.length, born, ready, left: s.mobs.getChildren().length, xp, kills: s.kills - kills };
  });
  assert.equal(r.n, 2);
  for (const k of r.born) assert.deepEqual(k, [1, true, true, true, true, true], JSON.stringify(r));
  for (const [hidden, foot] of r.ready) { assert.equal(hidden, false); assert.ok(Math.abs(foot - 470) < 3, JSON.stringify(r)); }
  assert.equal(r.left, 0); assert.deepEqual(r.xp, []); assert.equal(r.kills, 3);
});

test('舉著武器擋得下投射物、衝刺無敵穿得過；數量有上限；擊倒與倒下都清乾淨', { timeout: 90000 }, async t => {
  const page = await open(t); await arena(page, ['archer', 'rubble']);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {};
    const arrow = () => s.spawnFoeShot({ kind: 'arrow', x: 700, y: GROUND_Y - 58, vx: -430, vy: 0, hw: 20, hh: 5, dmg: 8, range: 640 });
    T.clear(); T.place(500); arrow(); let hp = s.hp; T.step(800); out.plain = [hp - s.hp, s.foeShots.length];
    T.place(500); s.invulnUntil = s.time.now + 5000; arrow(); hp = s.hp; T.step(600); out.dash = [hp - s.hp, s.foeShots.length, s.foeShots[0]?.x < 470]; T.step(1500);
    T.place(500); s.face = 1; s.dash = { step: 0, phase: 0, startedAt: s.time.now, skill: CLASS_SKILLS.builder, hold: 'guard', minUntil: 0, distance: 0 };
    const held = s.holdActive; s.holdActive = () => true; const skillHeld = s.skillHeld; s.skillHeld = () => true;
    arrow(); hp = s.hp; T.step(500); out.guard = [hp - s.hp, s.foeShots.length];
    s.holdActive = held; s.skillHeld = skillHeld; s.dash = null;
    T.clear(); for (let i = 0; i < 30; i++) arrow(); out.cap = s.foeShots.length; s.clearFoeShots();
    /* 放箭的怪倒下，牠的箭跟著消失 */
    T.clear(); T.place(420); const a = T.spawn('archer', 720);
    for (let i = 0; i < 300 && !s.foeShots.length; i++) T.step();
    const g = s.foeShots[0]?.g; s.damageMob(a, 999, 1, false, 0, 0); out.dead = [!!g, s.foeShots.length, g?.scene === undefined];
    /* 主角倒下 */
    T.clear(); T.place(570); const b = T.spawn('rubble', 720);
    for (let i = 0; i < 300 && !s.foeShots.length; i++) T.step();
    const n = s.foeShots.length; s.hp = 1; s.invulnUntil = 0; s.hurtHero(99, 700);
    out.down = [n > 0, s.foeShots.length, b.more.a, s.children.list.filter(o => s.foeShots.some(p => p.g === o)).length];
    return out;
  });
  assert.deepEqual(r.plain, [8, 0], JSON.stringify(r));
  assert.deepEqual(r.dash, [0, 1, true], JSON.stringify(r));
  assert.deepEqual(r.guard, [0, 0], JSON.stringify(r));
  assert.equal(r.cap, 12);
  assert.deepEqual(r.dead, [true, 0, true]);
  assert.deepEqual(r.down, [true, 0, null, 0]);
});

test('石台與坑：台上的怪不掉下來、地面怪打不到台上的人、不掉進缺口、魚人從坑裡跳出來', { timeout: 90000 }, async t => {
  const page = await open(t); await arena(page);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {};
    /* 弩手、蜘蛛、畫中人放在指定高度 */
    T.clear(); T.place(90);
    const a = T.spawn('archer', 960, { top: 330 }), sp = T.spawn('spider', 600, { top: 150 }), po = T.spawn('portrait', 500, { top: 400 });
    T.step(3000);
    out.high = [Math.round(a.body.bottom), a.x > 820 && a.x < 1100, Math.abs(sp.y - 150) < 5, Math.round(po.y + po.more.foot)];
    /* 台上被打退也不會掉下去 */
    for (let i = 0; i < 12; i++) { s.damageMob(a, 1, 1, false, 0, 420); T.step(250); }
    out.knock = [Math.round(a.body.bottom), a.x <= 1100 - a.more.bw / 2 + 2];
    /* 主角站在台上，地面怪打不到 */
    T.clear(); T.place(960, 330);
    for (const [k, x] of [['hound', 900], ['quill', 1000], ['clockwork', 940], ['spider', 880], ['rubble', 1040], ['mimic', 980], ['inkslime', 860]]) T.spawn(k, x, k === 'spider' ? { top: 440 } : undefined);
    s.mobs.getChildren().filter(m => m.more.hang).forEach(m => m.destroy());
    const hp = s.hp; let lost = 0;
    for (let i = 0; i < 600; i++) { s.hero.body.reset(960, 330); s.syncHeroBody(); T.step(); lost = Math.max(lost, hp - s.hp); }
    out.platform = lost;
    /* 缺口：追人也不掉下去 */
    T.clear(); T.place(90);
    const ground = ['hound', 'quill', 'clockwork', 'rubble', 'inkslime', 'archer'].map((k, i) => T.spawn(k, 340 + i * 26));
    let low = 0;
    for (let i = 0; i < 600; i++) { s.hero.body.reset(90, GROUND_Y); s.syncHeroBody(); s.invulnUntil = 1e12; T.step(); for (const m of ground) { low = Math.max(low, m.body.bottom); if (m.x > 190 && m.x < 300 && !m.more.arc) out.inGap = m.getData('kind'); } }
    out.low = Math.round(low);
    /* 魚人泡在坑裡 */
    T.clear(); T.place(600);
    const me = T.spawn('merman', 245);
    T.step(600);
    out.pit = [me.more.pit, me.getData('untouchable'), s.foes().includes(me), me.alpha];
    s.hero.body.reset(430, GROUND_Y); s.syncHeroBody();
    for (let i = 0; i < 600 && (me.more.pit || me.more.arc); i++) { s.invulnUntil = 1e12; T.step(); }
    s.invulnUntil = 1e12; T.step(100);
    out.leap = [me.more.pit, !!me.getData('untouchable'), Math.round(me.body.bottom), me.x > 300 || me.x < 190, s.foes().includes(me)];
    return out;
  });
  assert.deepEqual(r.high, [330, true, true, 400], JSON.stringify(r));
  assert.deepEqual(r.knock, [330, true], JSON.stringify(r));
  assert.equal(r.platform, 0);
  assert.equal(r.inGap, undefined, JSON.stringify(r)); assert.ok(r.low <= 473, JSON.stringify(r));
  assert.deepEqual(r.pit, [true, true, false, 0], JSON.stringify(r));
  assert.deepEqual(r.leap, [false, false, 470, true, true], JSON.stringify(r));
});

test('菁英：每種新怪都放大、血傷加倍率、掉得出裝備，打得倒', { timeout: 90000 }, async t => {
  const page = await open(t); await arena(page);
  const r = await page.evaluate(kinds => kinds.map(kind => {
    const s = battleScene; T.clear(); T.place(90);
    const n = T.spawn(kind, 560), e = T.spawn(kind, 720, undefined, true), d = e.more.def;
    const row = { kind, big: e.scaleY / n.scaleY, hp: e.getData('maxhp'), plain: n.getData('maxhp'), base: d.hp, dmg: s.moreDmg(e), baseDmg: d.dmg, name: e.elite.name, loot: lootTable(kind, { job: S.job, elite: true }).filter(x => x.g.rare < 3).length, normal: lootTable(kind, { job: S.job }).length };
    T.step(800);
    e.setData('untouchable', false); s.damageMob(e, 9999, 1, false, 0, 0); if (s.physics.world.isPaused) s.clearHitstop();
    row.dead = e.getData('dead'); T.step(900); return row;
  }), KINDS);
  /* 每一區、每一種怪（含舊怪）：菁英的血一定是同房一般的三倍以上 */
  const zones = await page.evaluate(() => {
    const s = battleScene, was = s.cfg.zone, out = [];
    for (const zone of Object.keys(ENCOUNTER_HP)) {
      const room = Object.keys(ZONES.rooms).find(k => Castle.zoneOf(k) === zone); if (!room) { out.push([zone, '沒有房間']); continue; }
      s.cfg.zone = room;
      for (const kind of Object.keys(ELITES)) { T.clear(); T.place(90); const n = T.spawn(kind, 560), e = T.spawn(kind, 720, undefined, true); if (!(e.getData('maxhp') >= n.getData('maxhp') * 3.1)) out.push([zone, kind, n.getData('maxhp'), e.getData('maxhp')]); }
    }
    s.cfg.zone = was; T.clear(); return out;
  });
  assert.deepEqual(zones.filter(x => x[1] !== '沒有房間'), []);
  for (const x of r) {
    assert.ok(Math.abs(x.big - 1.32) < .02, JSON.stringify(x)); assert.ok(x.hp >= Math.max(220, x.plain * 3.1), JSON.stringify(x));
    assert.ok(x.dmg > x.baseDmg, JSON.stringify(x)); assert.ok(!x.name.startsWith('強壯的'), x.name); assert.ok(x.loot > 0 && x.normal > 0, JSON.stringify(x)); assert.ok(x.dead, x.kind);
  }
});

for (const reduced of [false, true])
  test('十三種同場 30 秒不當機、同時預備不超過兩隻' + (reduced ? '（減少動態）' : ''), { timeout: 150000 }, async t => {
    const page = await open(t, 'builder', { reduced }); await arena(page);
    const r = await page.evaluate(kinds => {
      const s = battleScene; T.clear(); T.place(560);
      kinds.forEach((k, i) => T.spawn(k, 90 + i * 82, undefined, i === 4));
      let most = 0, shots = 0, started = new Set(), x = 560, dir = 1;
      for (let i = 0; i < 1800; i++) {
        x += dir * 3; if (x > 1100 || x < 340) dir = -dir;
        if (i % 3 === 0) { s.hero.body.reset(x, s.hero.y); s.syncHeroBody(); }
        s.hp = s.maxhp;
        if (i % 150 === 0) BattleInput.jumpTap = true;
        if (i % 40 === 0) BattleInput.attackTap = dir;
        T.step();
        const winding = s.mobs.getChildren().filter(m => m.more && !m.getData('dead') && m.more.a?.stage === 'wind' && !m.more.a.first);
        most = Math.max(most, winding.length); winding.forEach(m => started.add(m.getData('kind'))); shots = Math.max(shots, s.foeShots.length);
      }
      return { most, shots, started: started.size };
    }, KINDS);
    assert.ok(r.most <= 2, JSON.stringify(r)); assert.ok(r.shots <= 12, JSON.stringify(r)); assert.ok(r.started >= 6, JSON.stringify(r));
  });

test('真的換房：箭、紅色預警和怪都不留到下一間', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', { castle: true });
  const code = fs.readFileSync(path.join(ROOT, 'docs', '契約_大地圖資料.md'), 'utf8').match(/```js\n(\/\* 獨立新區檔案範例[\s\S]*?)```/)[1];
  await page.evaluate(code => {
    (new Function(code))();
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', '範例區'] }, columns: ['班級', '城門', '範例區'] };
    Zones.enter('mini-a', '');
  }, code);
  const settled = key => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.busy && !enteringExplore && battleScene.hero.body.blocked.down, key, { timeout: 30000 });
  await settled('mini-a');
  await page.evaluate(() => {
    const s = battleScene; s.invulnUntil = 1e12;
    s.spawnMobs([[s.hero.x + 300, 'archer'], [s.hero.x + 420, 'spider']]);
  });
  await page.waitForFunction(() => battleScene.foeShots.length > 0, null, { timeout: 20000 });
  const before = await page.evaluate(() => { window.shot = battleScene.foeShots[0].g; return battleScene.mobs.getLength(); });
  assert.ok(before >= 2);
  await page.evaluate(() => Zones.edgeGo(battleScene.quest, 'mini-b', 'right', { at: 'from-a' }));
  await settled('mini-b');
  const r = await page.evaluate(() => ({ shots: battleScene.foeShots.length, gone: window.shot.scene === undefined, more: battleScene.mobs.getChildren().filter(m => m.more).length }));
  assert.deepEqual(r, { shots: 0, gone: true, more: 0 });
});

test('圖集與離線清單：每種八格、裝得下、不留底色；不在首次載入清單', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(async kinds => {
    const bad = [], files = [];
    for (const kind of kinds) {
      const A = FOE_ART[kind], c = A.s, file = foeFile(kind, true), idle = FOE_BACKUP[kind][1]; files.push(file, idle);
      const art = MORE_FOE_SHEETS[kind] ? kind : 'hound'; /* 還沒有圖的用獵犬頂著 */
      if (!file.endsWith('foe-' + art + '-s.webp')) bad.push(kind + ' 圖檔不對 ' + file);
      if (A.names.length !== 8) bad.push(kind + ' 不是八格');
      const im = new Image(); im.src = file; await im.decode();
      if (im.width !== c.w * 4 || im.height !== c.h * 2) bad.push(kind + ' 尺寸不符');
      const cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h; const x = cv.getContext('2d', { willReadFrequently: true });
      A.names.forEach((n, i) => {
        x.clearRect(0, 0, c.w, c.h); x.drawImage(im, -(i % 4) * c.w, -Math.floor(i / 4) * c.h); const d = x.getImageData(0, 0, c.w, c.h).data;
        let on = 0, pink = 0;
        for (let p = 0; p < d.length; p += 4) { if (d[p + 3] < 40) continue; on++; if (d[p] > d[p + 1] + 90 && d[p + 2] > d[p + 1] + 90 && d[p] > 180 && d[p + 2] > 180) pink++; }
        if (on < c.stature * c.stature * .05) bad.push(kind + '.' + n + ' 幾乎空白');
        if (pink > on * .01) bad.push(kind + '.' + n + ' 殘留底色 ' + pink);
      });
    }
    return { bad, files, own: Object.keys(MORE_FOE_SHEETS) };
  }, KINDS);
  assert.deepEqual(info.bad, []);
  for (const kind of info.own) for (const f of [`foe-${kind}-s.webp`, `foe-${kind}-idle.webp`, `${kind}.json`]) assert.ok(fs.existsSync(path.join(ROOT, 'assets/hd94/foes', f)), '缺檔 ' + f);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), first = sw.slice(0, sw.indexOf('const OFFLINE_ASSETS'));
  for (const f of info.files) { assert.ok(sw.includes('"' + f + '"'), 'sw.js 缺 ' + f); assert.ok(!first.includes(f), '不可放首次載入 ' + f); }
});

test('裝圖工具：放進資料夾、跑一次就換上，壞掉的圖不裝', { timeout: 90000 }, t => {
  const os = require('node:os'), { spawnSync } = require('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'foe-art-')); t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const src = path.join(tmp, 'in'), root = path.join(tmp, 'root'), art = path.join(ROOT, 'assets/hd94/foes');
  fs.mkdirSync(src); fs.mkdirSync(path.join(root, 'js/foes'), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'sw.js'), path.join(root, 'sw.js'));
  const meta = JSON.parse(fs.readFileSync(path.join(art, 'hound.json'), 'utf8'));
  const put = (kind, m) => { fs.copyFileSync(path.join(art, 'foe-hound-s.webp'), path.join(src, `foe-${kind}-s.webp`)); fs.writeFileSync(path.join(src, kind + '.json'), JSON.stringify(m)); };
  put('archer', meta); put('rubble', { ...meta, w: meta.w + 1 });
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/foe-art.cjs'), src, '--root=' + root], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /✓ archer/); assert.match(r.stdout, /✗ rubble/);
  const sheets = fs.readFileSync(path.join(root, 'js/foes/foes-more-art.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sheets, /archer:\{w:\d+/); assert.doesNotMatch(sheets, /rubble/);
  assert.ok(sw.includes('"assets/hd94/foes/foe-archer-s.webp"') && !sw.includes('foe-rubble'), 'sw.js 清單');
  assert.ok(fs.existsSync(path.join(root, 'assets/hd94/foes/foe-archer-idle.webp')));
});
