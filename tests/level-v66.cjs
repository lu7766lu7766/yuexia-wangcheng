/* v66 打怪升級與菁英怪 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

const pure = expr => {
  const ctx = vm.createContext({ Math });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'level.js'), 'utf8') + '\n;globalThis.out=(' + expr + ')', ctx);
  return JSON.parse(JSON.stringify(ctx.out));
};

async function open(t, job = 'builder', lv = 1, gender = '男版') {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async ([job, lv, gender]) => {
    await showSelect();
    S.tutorialDone = true; S.calmMode = true; S.hero.lv = lv;
    pickJob(job); pickGender(gender); startGame();
  }, [job, lv, gender]);
  await ready(page);
  return page;
}
async function ready(page) {
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    let now = s.time.now;
    s.fxHitstop = () => {};
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; s.tweens.getDelta = () => d; phaserGame.headlessStep(now, d); };
    const run = n => { for (let i = 0; i < n; i++) step(); };
    const wipe = () => { for (const m of s.mobs.getChildren().slice()) { m.getData('shadow')?.destroy(); for (const k of ['hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.respawns = []; };
    /* 清場後只放一隻，主角站在 1000（離門 200） */
    const arena = (kind, gap, elite = true) => {
      S.calmMode = false; s.applyCalm(); wipe();
      s.clearClassActions(); s.clearAttacks();
      s.hero.setPosition(1000, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; s.dead = false;
      for (let i = 0; i < 30; i++) step();
      s.hp = s.maxhp; s.mana = 100; s.invulnUntil = 0;
      s.spawnMobs([[1000 + gap, kind, elite]]);
      return s.mobs.getChildren().at(-1);
    };
    /* 直接進入預警，不等走位 */
    const windup = m => { m.elite.wait = 0; let i = 0; while (!m.elite.act && i++ < 120) step(); return m.elite.act; };
    window.ws = { s, step, run, wipe, arena, windup };
  });
}

test('v66 升級公式：需求、上限、連跳兩級、滿級、經驗遞減與菁英機率', () => {
  assert.equal(pure('Array.from({length:19},(_,i)=>heroNeed(i+1)).reduce((a,b)=>a+b)'), 3040);
  assert.deepEqual(pure('[levelMul(1),+levelMul(20).toFixed(2)]'), [1, 1.38]);
  assert.deepEqual(pure('[0,1,2,3,4,5].map(n=>heroCap(n))'), [5, 8, 11, 14, 17, 20]);
  assert.equal(pure('heroCap(0,12)'), 12, '已經練到的等級不倒扣');
  assert.deepEqual(pure('(()=>{const h=validHero({lv:1,xp:20});const up=addHeroXp(h,50,5);return [up,h]})()'), [2, { lv: 3, xp: 5 }]);
  assert.deepEqual(pure('(()=>{const h=validHero({lv:5,xp:0});const up=addHeroXp(h,999,5),kept=h.xp;return [up,h.lv,kept,addHeroXp(h,1,8),h.lv]})()'), [0, 5, 84, 1, 6], '到上限時存在差一點，上限提高後一隻就升級');
  assert.deepEqual(pure('(()=>{const h=validHero({lv:19,xp:0});addHeroXp(h,9999,20);return h})()'), { lv: 20, xp: 0 });
  assert.deepEqual(pure('[null,5,[],{lv:"x",xp:-3},{lv:99,xp:7},{lv:3,xp:9999},{lv:2.7,xp:"8"}].map(v=>validHero(v))'),
    [{ lv: 1, xp: 0 }, { lv: 1, xp: 0 }, { lv: 1, xp: 0 }, { lv: 1, xp: 0 }, { lv: 20, xp: 0 }, { lv: 3, xp: 54 }, { lv: 2, xp: 8 }]);
  assert.deepEqual(pure('[mobXp("skeleton",1),mobXp("skeleton",4),mobXp("skeleton",5),mobXp("skeleton",20),mobXp("gargoyle",8),mobXp("imp",3,true)]'), [10, 10, 7, 1, 16, 30]);
  assert.deepEqual(pure('[eliteChance(1),eliteChance(2),eliteChance(3),eliteChance(20)]'), [0, 0, .15, .4]);
  assert.deepEqual(pure('[eliteStats(1),eliteStats(20)]'), [{ hp: 95, dmg: 12 }, { hp: 122, dmg: 15 }]);
});

test('v66 打倒小怪得經驗並升級：血魔全滿、傷害變重；課堂 EXP、碎片、座號都不動', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, arena } = ws, out = {};
    S.exp['5'] = 7; S.used.push(5); save();
    const before = JSON.stringify([S.exp, S.log, S.used, S.lit, S.boss, S.moonShards]);
    out.base = [s.maxhp, s.lvMul];
    S.hero.xp = 18;
    const m = arena('skeleton', 200, false); s.hp = 30; s.mana = 5;
    s.damageMob(m, 999, 1, false, 0);
    out.up = [S.hero.lv, S.hero.xp, s.hp, s.maxhp, s.mana, s.lvMul];
    out.text = [heroBar().text, S.classes[S.cls].hero === S.hero, JSON.parse(sessionStorage.getItem('wangcheng-live')).classes[S.cls].hero];
    out.same = before === JSON.stringify([S.exp, S.log, S.used, S.lit, S.boss, S.moonShards]);
    addExp(0, '測試'); out.hero = { ...S.hero };
    /* 傷害倍率：固定亂數比同一下 */
    const rnd = Math.random; Math.random = () => .5;
    const hurt = lv => { S.trialHeroLv = lv; s.applyGear(); const a = arena('gargoyle', 60, false); a.setData({ hp: 9999, maxhp: 9999 });
      s.hitAttackTargets({ hitSet: new Set(), stage: 0, dmgMul: 1, knock: 0, face: 1, impact: 'hammer' }, x => x === a); return 9999 - a.getData('hp'); };
    out.dmg = [hurt(1), hurt(20)]; const a = ws.s.mobs.getChildren().at(-1), h0 = a.getData('hp'); s.poisonHit(a, 6); out.poison = h0 - a.getData('hp');
    Math.random = rnd; S.trialHeroLv = 0; s.applyGear();
    return out;
  });
  assert.deepEqual(r.base, [160, 1]);
  assert.deepEqual(r.up, [2, 3, 163, 163, 100, 1.02]);
  assert.deepEqual(r.text, ['Lv 2　3 / 40', true, { lv: 2, xp: 3 }]);
  assert.ok(r.same, '打怪不會改到課堂紀錄');
  assert.deepEqual(r.hero, { lv: 2, xp: 3 }, '課堂發 EXP 不會加戰鬥等級');
  assert.ok(Math.abs(r.dmg[1] / r.dmg[0] - 1.38) < .03, r.dmg.join());
  assert.equal(r.poison, 6, '中毒是固定傷害');
});

test('v66 等級上限跟著點亮的房間；點亮房間有經驗、只給一次；到上限會提示', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic', 5);
  const r = await page.evaluate(() => {
    const { s, arena } = ws, out = {};
    S.hero.xp = 80; arena('imp', 300, false);
    s.earnXp(30, 1000, 300); out.full = [S.hero.lv, S.hero.xp, heroBar().text];
    s.earnXp(30, 1000, 300); out.told = [document.getElementById('tutorialMsg').textContent, S.hero.xp];
    currentRoom = ROOMS[0]; finishRoom(false); out.room = [S.hero.lv, S.hero.xp, document.getElementById('tutorialMsg').textContent];
    currentRoom = ROOMS[0]; finishRoom(false); out.again = [S.hero.lv, S.hero.xp];
    return out;
  });
  assert.deepEqual(r.full, [5, 84, 'Lv 5　點亮下一間房再升級']);
  assert.match(r.told[0], /目前最高 Lv 5/); assert.equal(r.told[1], 84);
  assert.deepEqual(r.room.slice(0, 2), [6, 34]); assert.match(r.room[2], /升到 Lv 6/);
  assert.deepEqual(r.again, [6, 34]);
});

test('v66 每班各自一份等級；CSV 匯出再匯入都在、舊 CSV 從 Lv 1 開始；試用等級不改真正的等級也不補血', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser', 7);
  const r = await page.evaluate(async () => {
    const { s } = ws, out = {};
    S.hero.xp = 40; save(); const home = S.cls;
    applyClass('203'); syncGear(); out.other = [{ ...S.hero }, s.maxhp];
    applyClass(home); syncGear(); out.back = [{ ...S.hero }, s.maxhp];
    let blob; const make = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return make.call(URL, b); };
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = () => {}; exportCSV(); HTMLAnchorElement.prototype.click = click;
    const csv = await blob.text(); window.alert = () => {};
    const load = async text => { document.getElementById('csvFile').onchange({ target: { files: [{ text: async () => text }], value: '' } }); await new Promise(r => setTimeout(r, 60)); };
    S.hero.lv = 2; S.hero.xp = 1; await load(csv); out.csv = [{ ...S.hero }, S.classes[home].hero === S.hero, s.maxhp];
    await load(csv.replace(/戰鬥等級,.*\n/, '')); out.oldCsv = { ...S.hero };
    await load(csv);
    s.hp = Math.round(s.maxhp / 2);
    setTrialHeroLv(20); out.trial = [heroLv(), { ...S.hero }, s.maxhp, s.hp, heroBar().text];
    gainHeroXp(500); out.noXp = { ...S.hero };
    TRIAL.on = false; out.off = heroLv(); TRIAL.on = true;
    setTrialHeroLv(0); out.end = [heroLv(), s.maxhp, s.hp];
    return out;
  });
  assert.deepEqual(r.other, [{ lv: 1, xp: 0 }, 85]);
  assert.deepEqual(r.back, [{ lv: 7, xp: 40 }, 95]);
  assert.deepEqual(r.csv, [{ lv: 7, xp: 40 }, true, 95]);
  assert.deepEqual(r.oldCsv, { lv: 1, xp: 0 });
  assert.deepEqual([r.trial[0], r.trial[1], r.trial[2], r.trial[4]], [20, { lv: 7, xp: 40 }, 117, 'Lv 20　試用中']);
  assert.ok(Math.abs(r.trial[3] - 59) <= 1, '血量照比例換算 ' + r.trial[3]);
  assert.deepEqual(r.noXp, { lv: 7, xp: 40 }); assert.equal(r.off, 7);
  assert.equal(r.end[0], 7); assert.ok(Math.abs(r.end[2] - 48) <= 1);
});

test('v66 里程碑：5 級擊倒回血、10 級擊倒菁英回血魔、15 級愛心變多；倒下時不補血', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, arena, run } = ws, out = {};
    const kill = (lv, elite) => { S.trialHeroLv = 0; S.hero.lv = lv; S.hero.xp = 0; s.applyGear(); const m = arena('imp', 300, elite); s.hp = 50; s.mana = 20; s.damageMob(m, 999, 1, false, 0); return [s.hp - 50, Math.round(s.mana - 20)]; };
    out.kill = [kill(1, false), kill(5, false), kill(10, false), kill(10, true)];
    const heart = lv => { S.hero.lv = lv; s.applyGear(); ws.wipe(); s.hp = 50; const h = s.heartsGroup.create(s.hero.x, s.hero.y - 40, 'heart', 0); h.body.setSize(30, 30); run(3); return s.hp - 50; };
    out.heart = [heart(14), heart(15)];
    /* 倒下的同時中毒打死怪而升級：不補血、不復活 */
    S.hero.lv = 2; S.hero.xp = 39; s.applyGear(); const m = arena('imp', 300, false); s.hp = 1; s.hurtHero(50, 1200); s.damageMob(m, 999, 1, false, 0, 0, 'proc');
    out.dead = [s.dead, s.hp, S.hero.lv]; run(150); out.alive = [s.dead, s.hp === s.maxhp, s.maxhp];
    return out;
  });
  assert.deepEqual(r.kill, [[0, 0], [4, 0], [4, 0], [16, 15]]);
  assert.deepEqual(r.heart, [20, 28]);
  assert.deepEqual(r.dead, [true, 0, 3]); assert.deepEqual(r.alive, [false, true, 166]);
});

test('v66 菁英四招：預警期間不扣血，不躲會中、照等級扣血；跳起來躲得過，招式結束回到原本高度', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', 6);
  const r = await page.evaluate(() => {
    const { s, run, step, arena, windup } = ws, out = {};
    for (const [kind, gap] of [['skeleton', 110], ['imp', 230], ['gargoyle', 200], ['grimoire', 260]]) {
      const play = jump => {
        const m = arena(kind, gap), hp = s.hp; windup(m); const wind = m.elite.wind; let n = 0;
        while (m.elite.act?.stage === 'wind') { step(); n++; if (jump && n * 1000 / 60 > wind - 160 && s.hero.body.blocked.down) s.hero.setVelocityY(-HUMAN_JUMP.velocity); if (n > 200) throw Error('預警沒有結束'); }
        const calm = s.hp === hp || kind === 'skeleton' && s.hp === hp - m.elite.dmg - 2;
        let bolt = s.eliteBolts().length; for (let i = 0; i < 100 && s.hp === hp; i++) { step(); m.elite.wait = 9999; m.setData('lastAtk', s.time.now); }
        const lost = hp - s.hp; for (let i = 0; i < 130; i++) { step(); m.setData('lastAtk', s.time.now); }
        return { ms: Math.round(n * 1000 / 60), calm, lost, bolt, act: !!m.elite.act, off: Math.round(Math.abs(m.y - m.getData('baseY'))), tint: m.isTinted, scale: m.anims.timeScale };
      };
      out[kind] = { stay: play(false), jump: kind === 'grimoire' ? null : play(true) };
    }
    return out;
  });
  const dmg = { skeleton: 15, imp: 13, gargoyle: 13, grimoire: 13 }, wind = { skeleton: 700, imp: 600, gargoyle: 650, grimoire: 550 };
  for (const [k, v] of Object.entries(r)) {
    assert.ok(Math.abs(v.stay.ms - wind[k]) <= 34, k + ' 預警 ' + v.stay.ms);
    assert.ok(v.stay.calm, k + ' 預警期間不扣血');
    assert.equal(v.stay.lost, dmg[k], k + ' 扣血');
    if (v.jump) assert.equal(v.jump.lost, 0, k + ' 跳起來要躲得過');
    for (const x of [v.stay, v.jump].filter(Boolean)) { assert.deepEqual([x.act, x.tint, x.scale], [false, false, 1], k); if (k !== 'skeleton') assert.ok(x.off < 45, k + ' 高度差 ' + x.off); }
  }
  assert.equal(r.grimoire.stay.bolt, 1);
});

test('v66 菁英互動：輕擊打不斷、重擊與魔法打斷；重甲推不動；格擋無傷；咒彈打得碎；鉤鎖與地裂會中斷；急速狼衝不受傷', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', 6);
  const r = await page.evaluate(() => {
    const { s, run, step, arena, windup } = ws, out = {};
    const hit = (m, extra) => s.hitAttackTargets({ hitSet: new Set(), stage: 0, dmgMul: .1, knock: 190, face: 1, impact: 'hammer', ...extra }, x => x === m);
    for (const [name, extra] of Object.entries({ light: {}, heavy: { stage: 2 }, spell: { spell: true, quake: true, originX: 900, impact: null }, hook: { stage: 2, impact: 'throwBack' } })) {
      const m = arena('imp', 230); windup(m); run(5); const hp = m.getData('hp'), x = m.x; hit(m, extra); out[name] = [!!m.elite.act, m.getData('hp') < hp]; run(90);
      out[name].push(m.elite.act ? '' : m.anims.timeScale, m.active && Math.abs(m.y - m.getData('baseY')) < 60);
    }
    { const m = arena('skeleton', 250); m.elite.wait = 9999; run(2); const x = m.x; hit(m, {}); out.armor = [m.x === x, m.getData('lockUntil') <= s.time.now]; hit(m, { stage: 2 }); out.crush = m.x > x; }
    { const m = arena('skeleton', 100); windup(m); s.dash = { hold: 'guard', skill: s.cfg ? { phases: [0, 0, 0, 1e9] } : {}, step: 0, face: 1 }; s.holdActive = () => true; const hp = s.hp; run(48); out.guard = s.hp === hp; delete s.holdActive; s.dash = null; }
    { const m = arena('grimoire', 300); windup(m); while (!s.eliteBolts().length) step(); m.elite.wait = 9999; s.mana = 50; const b = s.eliteBolts()[0], v = Math.hypot(b.body.velocity.x, b.body.velocity.y);
      out.bolt = [Math.round(v), s.foes().includes(b)]; hit(b, { impact: null }); out.broken = [s.eliteBolts().length, s.mana]; }
    { const m = arena('imp', 230); windup(m); const hp = m.getData('hp'); m.setData('poison', { n: 2, until: s.time.now + 4000, next: s.time.now }); s.poisonHit(m, 12); out.poison = [!!m.elite.act, hp - m.getData('hp')]; }
    { const m = arena('imp', 230), hp = s.hp; s.wolfSafe = () => true; windup(m); run(75); out.wolf = s.hp === hp; delete s.wolfSafe; s.damageMob(m, 12, 1, false, 2); out.ram = !!m.elite.act; }
    /* 必掉寶、三倍經驗 */
    { const m = arena('imp', 300); S.hero.xp = 0; const n = s.drops.length; s.damageMob(m, 9999, 1, false, 0); out.reward = [s.drops.length - n, S.hero.xp, !!m.elite.glow]; }
    return out;
  });
  assert.deepEqual(r.light.slice(0, 2), [true, true]);
  for (const k of ['heavy', 'spell', 'hook']) assert.deepEqual([r[k][0], r[k][1], r[k][3]], [false, true, true], k + JSON.stringify(r[k]));
  assert.deepEqual(r.armor, [true, true]); assert.ok(r.crush, '第三下推得動重甲');
  assert.ok(r.guard); assert.deepEqual(r.bolt, [230, true]); assert.deepEqual(r.broken, [0, 54]);
  assert.deepEqual(r.poison, [true, 12]); assert.ok(r.wolf); assert.equal(r.ram, false);
  assert.deepEqual(r.reward, [1, 36, false]);
});

test('v66 菁英不擾民：1 級沒有、長廊最多一隻、門前不突襲、追太遠會回去、暫停回來不會瞬間出手；平靜、倒下、重開都清乾淨', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', 1);
  const r = await page.evaluate(() => {
    const { s, run, step, arena, windup, wipe } = ws, out = {}, rnd = Math.random;
    S.calmMode = false; s.applyCalm();
    const count = lv => { S.hero.lv = lv; s.applyGear(); wipe(); eliteAgainAt = 0; s.spawnCorridorMobs(); return s.eliteAlive(); };
    Math.random = () => 0; out.count = [count(1), count(3), count(20)];
    s.respawns = [{ kind: 'imp', home: 2600, at: 0 }, { kind: 'skeleton', home: 2700, at: 0 }]; step(); out.respawn = [s.eliteAlive(), s.mobs.getLength()]; Math.random = rnd;
    S.hero.lv = 6; s.applyGear();
    { const m = arena('imp', 220); s.hero.setPosition(1200, GROUND_Y); s.syncHeroBody(); m.setPosition(1420, m.y); m.setData('home', 1420); m.elite.wait = 0; run(60); out.door = !!m.elite.act; }
    { const m = arena('imp', 200); m.elite.wait = 1e9; m.setData('home', 1550); m.x = 1200; run(3); out.back = m.elite.back && m.body.velocity.x > 0; run(200); out.home = !m.elite.back && Math.abs(m.x - 1550) < 150; }
    { const m = arena('imp', 230); windup(m); run(3); const hp = s.hp; ws.s.time.now += 5000; step(); out.pause = [m.elite.act?.stage, s.hp === hp]; }
    { const m = arena('grimoire', 260); windup(m); while (!s.eliteBolts().length) step(); S.calmMode = true; s.applyCalm(); out.calm = [!!m.elite.act, s.eliteBolts().length, m.elite.glow.visible, m.elite.label.visible, m.elite.ring.visible, s.eliteDrawn]; S.calmMode = false; s.applyCalm(); step(); out.wake = m.elite.glow.visible; }
    { const m = arena('imp', 230); windup(m); run(4); s.invulnUntil = 0; s.hp = 1; s.hurtHero(99, 1200); const x = m.x; out.die = [s.dead, !!m.elite.act, s.eliteDrawn]; run(30); out.still = Math.abs(m.x - x) < 5; run(100); out.revive = !s.dead; }
    { const m = arena('grimoire', 260); windup(m); while (!s.eliteBolts().length) step(); s.invulnUntil = 0; s.hp = 1; s.hurtHero(99, 1200); out.bolts = s.eliteBolts().length; run(130); }
    { const m = arena('imp', 230); windup(m); run(6); s.physics.world.pause(); const age = m.elite.act.age; step(); step(); out.freeze = [m.elite.act.age === age, s.eliteDrawn]; s.physics.world.resume(); }
    { const m = arena('imp', 230); windup(m); m.setData('slowUntil', s.time.now + 9000); run(44); out.iced = [m.elite.act?.stage, m.getData('warnTxt').visible]; }
    { const m = arena('imp', 300), e = m.elite, parts = [e.glow, e.ring, e.label]; m.destroy(); out.parts = parts.map(o => o.active); }
    return out;
  });
  assert.deepEqual(r.count, [0, 1, 1]); assert.deepEqual(r.respawn, [1, 7]);
  assert.equal(r.door, false); assert.ok(r.back); assert.ok(r.home);
  assert.deepEqual(r.pause, ['wind', true]);
  assert.deepEqual(r.calm, [false, 0, false, false, false, false]); assert.ok(r.wake);
  assert.deepEqual(r.die, [true, false, false]); assert.ok(r.still); assert.ok(r.revive);
  assert.deepEqual(r.parts, [false, false, false]);
  assert.equal(r.bolts, 0, '倒下時飛行中的咒彈一起收掉'); assert.deepEqual(r.freeze, [true, true], '停格中紅光留著'); assert.deepEqual(r.iced, ['wind', true], '冰凍時驚嘆號和紅光一起');
  /* 獎勵戰：12 級起兩隻，守衛給經驗；回長廊沒有殘留 */
  await page.evaluate(() => { S.hero.lv = 12; S.hero.xp = 0; phaserGame.loop.wake(); startBattle(''); });
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  const b = await page.evaluate(() => { const s = battleScene, n = s.eliteAlive(), hp = s.maxhp; s.damageBoss(9999, 1, false); return [n, hp, S.hero.xp, s.eliteDrawn]; });
  assert.deepEqual(b, [2, Math.round(160 * 1.22), 60, false]);
});

test('v66 戰鬥畫面只有等級、沒有 EXP 字樣；課堂 EXP 留在老師工具；等級頁看得到進度與里程碑', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic', 5);
  await page.evaluate(() => { S.exp['3'] = 12; S.hero.xp = 40; });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const out = { hud: document.getElementById('domHud').textContent, bar: document.getElementById('hudLvFill').style.width, tool: document.querySelector('.tools-exp [data-exp-text]').textContent };
    showMain(); gearTabSet('level');
    const p = document.querySelector('.level-pane'); out.pane = p.textContent; out.on = p.querySelectorAll('.level-perks .on').length; out.btn = p.querySelectorAll('.level-trial button').length;
    TRIAL.on = false; renderEquip(); out.live = document.querySelectorAll('.level-trial').length; TRIAL.on = true;
    return out;
  });
  assert.match(r.hud, /Lv 5　40 \/ 85/); assert.doesNotMatch(r.hud, /EXP/);
  assert.equal(r.bar, '47%'); assert.equal(r.tool, 'EXP 12（12 / 20）');
  assert.match(r.pane, /還能再存 44 經驗；目前最高 Lv 5，再點亮一間房可到 Lv 8/); assert.deepEqual([r.on, r.btn, r.live], [1, 6, 0]);
});

test('v66 獎勵戰中從工具頁匯入別職存檔，關掉工具頁就換成新角色與新等級', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', 4);
  await page.evaluate(() => { phaserGame.loop.wake(); startBattle(''); });
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(async () => {
    window.alert = () => {};
    showMap();
    const csv = '#雲城協奏曲存檔（匯入可還原）\n班級,112\n職業,mechanic\n外觀,女版\n已點亮房間,pro-01|pro-02\n戰鬥等級,9,10\n';
    document.getElementById('csvFile').onchange({ target: { files: [{ text: async () => csv }], value: '' } });
    await new Promise(r => setTimeout(r, 80));
    closeTools();
  });
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.cfg?.jobKey === 'mechanic' && battleScene.hero?.body.blocked.down, null, { timeout: 30000 });
  assert.deepEqual(await page.evaluate(() => [S.hero, battleScene.maxhp, battleScene.cfg.sheet]), [{ lv: 9, xp: 10 }, Math.round(110 * 1.16), 'hero-mechanic-f']);
});

test('v69 場景裡沒有破圖：四種菁英怪、獎勵戰與穿滿裝備的主角都有貼圖', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser', 6, '女版');
  const broken = () => page.evaluate(() => battleScene.children.list.filter(o => o.texture?.key === '__MISSING').map(o => o.type + '@' + Math.round(o.x)));
  const kinds = await page.evaluate(() => {
    const { s, step, arena } = ws, out = [];
    for (const [slot, id] of [['charm', 'c-lens'], ['aura', 'a-tower'], ['boots', 'b-moon']]) wearGear(id, slot);
    s.applyGear();
    for (const kind of Object.keys(ELITES)) { const m = arena(kind, 260); step(); out.push([kind, m.elite.ring.texture.key, m.elite.glow.texture.key]); }
    return out;
  });
  assert.deepEqual(kinds.map(k => k.slice(1)), kinds.map(() => ['elite-ring', 'dress-glow'])); assert.equal(kinds.length, 4);
  assert.deepEqual(await broken(), []);
  await page.evaluate(() => { S.hero.lv = 12; phaserGame.loop.wake(); startBattle(''); });
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.hero?.body.blocked.down && battleScene.kbReady && battleScene.eliteAlive() === 2);
  assert.deepEqual(await broken(), []);
});
