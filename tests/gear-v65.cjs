/* v65 紙娃娃裝備與打寶（含 v64 的右上角圖示鍵、遊戲選單、老師工具隱藏） */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, job = 'builder', level = 1, gender = '男版') {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.addInitScript(() => { try { sessionStorage.setItem('wangcheng-role', 'teacher'); } catch (e) {} });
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
  await page.evaluate(async ([job, level, gender]) => {
    await showSelect();
    S.tutorialDone = true; S.calmMode = true; S.relicOverride = { wolf: true, bat: true, mist: true };
    S.relicLevels = { ...S.relicLevels, wolf: level };
    pickJob(job); pickGender(gender); startGame();
  }, [job, level, gender]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const place = (x, face = 1, y = GROUND_Y) => {
      BattleInput.wolf = false; BattleInput.axisX = 0;
      if (s.form !== '人') s.revertForm('teacher');
      s.hero.setPosition(x, y).setVelocity(0, 0); s.syncHeroBody(); s.face = face;
      if (y === GROUND_Y) for (let i = 0; i < 40; i++) step();
      s.mana = 100; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
    };
    /* 暫停回來：時鐘往前跳，但遊戲迴圈的 delta 仍是一幀 */
    const jump = ms => { now = Math.max(now, s.time.now) + ms; phaserGame.step(now, 1000 / 60); };
    window.ws = { s, step, place, jump };
  });
  return page;
}

test('v65 舊存檔穿著的八件搬進新部位；CSV 匯出再匯入，收藏、穿著、碎片與保底都在；壞資料回到預設', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const out = {};
    out.old = freshLoot(['weapon', 'shield', 'tome', 'cloak', 'boots', 'lens', 'amulet', 'emblem']).wear;
    out.bad = [null, 5, 'x', [], { own: 'w', wear: 3, scraps: -4 }, { own: ['沒有這件', 'o1', 'o1'], wear: { outfit: 'b-wind', boots: 'o1', weapon: { builder: 'w-mechanic-1', x: 'o1' } }, scraps: 'NaN', dry: 1e9 }].map(v => validLoot(v));
    return out;
  });
  assert.deepEqual(r.old, { weapon: {}, outfit: 'o3', boots: 'b-moon', charm: 'c-lens', aura: 'a-forge' });
  for (const l of r.bad.slice(0, 5)) assert.deepEqual([l.own, l.wear, l.scraps], [[], { weapon: {}, outfit: 'o0', boots: 'b0', charm: null, aura: null }, 0]);
  assert.deepEqual([r.bad[5].own, r.bad[5].wear], [['o1'], { weapon: {}, outfit: 'o0', boots: 'b0', charm: null, aura: null }]);
  /* 真的從 v64 存檔重新整理進來 */
  await page.evaluate(() => { const d = JSON.parse(sessionStorage.getItem('wangcheng-live')); d.gearOn = ['emblem', 'cloak']; delete d.loot; for (const c of Object.values(d.classes)) delete c.loot; window.save = () => {}; sessionStorage.setItem('wangcheng-live', JSON.stringify(d)); });
  await page.reload();
  assert.deepEqual(await page.evaluate(() => [S.loot.wear.aura, S.loot.wear.outfit, 'gearOn' in S, S.loot === S.classes[S.cls].loot]), ['a-tower', 'o4', false, true]);
  const csv = await page.evaluate(async () => {
    Object.assign(S.loot, { own: ['w-mechanic-3', 'o1'], scraps: 7, dry: 4, fine: 2, fresh: ['o1'] }); wearGear('w-builder-4', 'weapon'); wearGear('o1', 'outfit'); save();
    let text; const make = URL.createObjectURL; URL.createObjectURL = b => { text = b.text(); return make.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {}; exportCSV(); return text;
  });
  assert.match(csv, /裝備庫/);
  const back = await page.evaluate(async text => {
    const want = JSON.stringify(S.loot); S.loot = S.classes[S.cls].loot = freshLoot(); save(); window.confirm = () => true; window.alert = () => {};
    const input = document.getElementById('csvFile'), dt = new DataTransfer(); dt.items.add(new File([text], 'a.csv')); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 600)); return [want, JSON.stringify(S.loot)];
  }, csv);
  assert.equal(back[1], back[0]);
});

test('v65 六個角色換任何一把武器：站、跑、跳、三段普攻、職技、大絕、受擊每一格都拿著同一把；丟出去才不在手上；預設武器與基本服裝不換色', { timeout: 240000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版']) {
    const page = await open(t, job, 1, gender);
    const r = await page.evaluate(() => {
      const { s, step, place } = ws, bad = [], seen = new Set(), key = id => weaponTexture(id, s.cfg.sheet); s.fxHitstop = () => {};
      for (const g of GEAR.filter(g => g.job === S.job)) {
        wearGear(g.id, 'weapon'); s.applyGear(); place(300);
        const watch = name => { const w = s.heroWeapon, v = s.heroVisual, a = s.weaponMap.get(v.texture.key)?.[Number(v.frame.name) || 0], thrown = !!s.boomerang?.released;
          seen.add(name);
          if (!s.weaponMap.has(v.texture.key)) bad.push([g.id, name, '這張圖沒有握點', v.texture.key]);
          else if (!a && !thrown && !s.boomerang && name !== 'atk2') bad.push([g.id, name, '手上沒有武器', v.texture.key, v.frame.name]);
          if (w.visible && w.texture.key.replace('-grip', '') !== key(g.id)) bad.push([g.id, name, '拿錯武器', w.texture.key]); };
        const run = (name, n) => { for (let i = 0; i < n; i++) { step(); watch(name); } };
        run('idle', 6); BattleInput.axisX = 1; run('run', 40); BattleInput.axisX = 0; run('stop', 12);
        BattleInput.jumpTap = true; run('jump', 60);
        for (let k = 0; k < 3; k++) { let n = 0; while (s.comboStage !== k && n++ < 90) { s.attack(1); step(); } run('atk' + k, 8); } run('rest', 70);
        BattleInput.dash = true; BattleInput.dashTap = 1; run('skill', 24); BattleInput.dash = false; run('skillEnd', 30);
        s.mana = 100; s.magicCdUntil = 0; BattleInput.magicTap = 1; run('magic', 80);
        s.invulnUntil = 0; s.hurtHero(1, s.hero.x + 40); run('hurt', 40);
      }
      wearGear('w-' + S.job + '-0', 'weapon'); s.applyGear();
      const plain = s.heroVisual.pipeline?.name; wearGear('o1', 'outfit'); s.applyGear(); step(); const dyed = s.heroVisual.pipeline?.name;
      wearGear('o0', 'outfit'); s.applyGear(); step();
      return { bad: bad.slice(0, 6), seen: seen.size, plain, dyed, back: s.heroVisual.pipeline?.name };
    });
    assert.deepEqual(r.bad, [], job + gender); assert.ok(r.seen >= 11);
    assert.ok(r.dyed === 'HeroCloth' && r.plain !== 'HeroCloth' && r.back === r.plain, JSON.stringify(r));
    await page.close();
  }
});

test('v65 換色只動衣服：臉與頭髮的顏色不變，shader 與裝備頁算式一致', { timeout: 90000 }, async t => {
  const page = await open(t, 'mechanic');
  const r = await page.evaluate(() => {
    const out = {};
    for (const [job, cloth] of [['builder', [40, 60, 130]], ['mechanic', [20, 110, 100]], ['appraiser', [90, 60, 140]]]) {
      const px = new Uint8ClampedArray([...cloth, 255, 236, 190, 160, 255, 60, 40, 30, 255, 200, 160, 60, 255, 120, 120, 124, 255]), old = [...px];
      dyePixels(px, job, [355, 1, 1.15]); out[job] = [old.slice(0, 4).join() !== [...px.slice(0, 4)].join(), old.slice(4).join() === [...px.slice(4)].join(), px[0] > px[2]];
    }
    return out;
  });
  for (const j of Object.keys(r)) assert.deepEqual(r[j], [true, true, true], j);
});

test('v65 每件非武器裝備、每組套裝都有效；套裝要兩件都穿；換裝血量照比例；重新整理後還穿著', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = {}, rnd = Math.random, m = s.mobs.getChildren()[0];
    const wear = (...ids) => { S.loot.wear = freshLoot().wear; for (const id of ids) wearGear(id, gearById(id).slot); s.applyGear(); s.hp = s.maxhp; s.invulnUntil = 0; };
    const strike = extra => { m.body.enable = true; m.setPosition(400, m.getData('baseY')); m.setData({ hp: 9999, maxhp: 9999, dead: false }); m.body.updateFromGameObject();
      s.hitAttackTargets({ hitSet: new Set(), face: 1, stage: 0, knock: 0, dmgMul: 1, ...extra }, x => x === m); m.body.enable = false; return 9999 - m.getData('hp'); };
    s.fxHitstop = () => {}; place(300); Math.random = () => .5;
    for (const ids of [[], ['a-forge'], ['o5'], ['o1'], ['c-fire'], ['o1', 'c-fire']]) { wear(...ids); out['d' + ids] = [strike({}), strike({ spell: true })]; }
    Math.random = () => .15; for (const ids of [[], ['c-lens'], ['o2'], ['o2', 'b-moon']]) { wear(...ids); out['c' + ids] = strike({}); } Math.random = rnd;
    for (const ids of [[], ['o3'], ['b-iron'], ['b-wind'], ['a-frost'], ['o3', 'a-tower']]) { wear(...ids); const hp = s.hp; s.hurtHero(20, 0); out['h' + ids] = hp - s.hp; for (let i = 0; i < 70; i++) step(); }
    for (const ids of [[], ['b-moon'], ['b-wind'], ['b-iron']]) { wear(...ids); place(300); BattleInput.axisX = 1; for (let i = 0; i < 60; i++) step(); const x = s.hero.x; for (let i = 0; i < 30; i++) step(); out['w' + ids] = s.hero.x - x; BattleInput.axisX = 0; for (let i = 0; i < 30; i++) step(); }
    for (const ids of [[], ['o4'], ['o4', 'a-frost']]) { wear(...ids); s.startComboStage(2, 1); out['r' + ids] = Math.round(s.comboRestUntil - s.comboStageEnd); for (let i = 0; i < 90; i++) step(); }
    for (const ids of [[], ['c-ask'], ['c-ask', 'o5']]) { wear(...ids); s.mana = 10; for (let i = 0; i < 60; i++) step(); out['m' + ids] = s.mana - 10; }
    wear(); out.max = [s.maxhp]; s.hp = s.maxhp / 2; wearGear('a-tower', 'aura'); s.applyGear(); out.max.push(s.maxhp, s.hp); wearGear('b-iron', 'boots'); s.applyGear(); out.max.push(s.maxhp);
    out.cost = [s.spellCost()]; wearGear('o5', 'outfit'); s.applyGear(); out.cost.push(s.spellCost()); wearGear('a-frost', 'aura'); s.applyGear(); out.cost.push(s.spellCost(), $('tMagic').querySelector('.skill-state').textContent);
    wear('c-gold'); out.luck = s.gear.luck; out.sets = GEAR_SETS.length;
    save(); return out;
  });
  const m = JSON.stringify(r), near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, a + ' vs ' + b + ' ' + m), base = r.d[0];
  near(r['da-forge'][0] / base, 1.3, .05); near(r.do5[1] / base, 1.5, .05); assert.equal(r.do5[0], base); near(r.do1[0] / base, 1.18, .05); near(r['dc-fire'][0] / base, 1.12, .05);
  near(r['do1,c-fire'][0] / base, 1.18 * 1.12 * 1.08, .05);
  near(r['cc-lens'] / r.c, 2.4, .1); near(r.co2 / r.c, 2, .1); near(r['co2,b-moon'] / r.c, 2, .1);
  assert.deepEqual([r.h, r.ho3, r['hb-iron'], r['hb-wind'], r['ha-frost'], r['ho3,a-tower']], [20, 13, 16, 22, 17, 12], m);
  near(r['wb-moon'] / r.w, 1.2, .03); near(r['wb-wind'] / r.w, 1.3, .03); near(r['wb-iron'] / r.w, .9, .03);
  assert.deepEqual([r.r, r.ro4, r['ro4,a-frost']], [400, 200, 160], m);
  near(r.m, 8, .3); near(r['mc-ask'], 12, .4); near(r['mc-ask,o5'], 15, .5);
  assert.deepEqual([r.max, r.cost, r.luck, r.sets], [[160, 224, 112, 258], [50, 35, 32, '32'], .05, 5], m);
  await page.reload(); assert.equal(await page.evaluate(() => S.loot.wear.charm), 'c-gold');
});

test('v65 十八把武器的特殊效果都會發生，換武器後不留舊效果', { timeout: 180000 }, async t => {
  const got = {};
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    const page = await open(t, job);
    got[job] = await page.evaluate(() => {
      const { s, step } = ws, out = {}; s.fxHitstop = () => {}; S.calmMode = false; s.applyCalm(); const wipe = () => { for (const m of s.mobs.getChildren().slice()) { m.getData('shadow').destroy(); m.destroy(); } }; wipe(); s.respawns.length = 0;
      const D = { builder: 110, mechanic: 110, appraiser: 230 }[S.job];
      const setup = (id, xs = [0, 90]) => { wipe(); wearGear(id, 'weapon'); s.applyGear(); for (let i = 0; i < 50; i++) step(); s.hero.setPosition(1300, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; s.hp = s.maxhp; s.mana = 50;
        s.spawnMobs(xs.map(x => [1300 + D + x, 'skeleton'])); const ms = s.mobs.getChildren().slice(-xs.length); ms.forEach(m => m.setData({ hp: 1e6, maxhp: 1e6, lockUntil: 1e12 })); s.comboStage = -1; s.invulnUntil = 1e12; step(); return ms; };
      const lost = m => 1e6 - m.getData('hp'), swing = (stage, wait = 700) => { s.startComboStage(stage, 1); const at = s.time.now; while (s.time.now < at + wait) { s.invulnUntil = 1e12; step(); } };
      const J = S.job, W = n => 'w-' + J + '-' + n, rnd = Math.random; Math.random = () => .5;
      if (J === 'builder') {
        let m = setup(W(0), [0, 200]); swing(2); out.base = m.map(lost); out.dur0 = s.weapon().stages[0].dur; out.front0 = s.weapon().stages[0].ring.front;
        m = setup(W(1), [0, 200]); swing(2); out.bolt = m.map(lost);
        m = setup(W(2)); swing(0, 300); out.slow = [m[0].getData('slowUntil') > s.time.now, s.chilled(m[0])]; m[0].setData('lockUntil', 0); s.hero.x = 900; s.syncHeroBody(); for (let i = 0; i < 4; i++) step(); out.slowV = Math.abs(m[0].body.velocity.x);
        m = setup(W(3)); swing(2, 1000); out.rock = lost(m[0]); out.rockTune = [s.weapon().stages[0].dur, s.weapon().stages[0].ring.front, s.arm.tune.quake];
        setup(W(4)); out.swift = [s.weapon().stages[0].dur, s.weapon().stages[2].rest];
        m = setup(W(5)); swing(0, 400); const plain = lost(m[0]); s.hp = 50; s.mana = 0; s.invulnUntil = 0; BattleInput.dash = true; BattleInput.dashTap = 1; for (let i = 0; i < 6; i++) step(); s.invulnUntil = 0; s.hurtHero(8, 1500); out.guard = [s.hp, Math.round(s.mana), !!s.empower]; BattleInput.dash = false; for (let i = 0; i < 12; i++) step();
        const h = lost(m[0]); m[0].setPosition(1300 + D, m[0].y); s.hero.setPosition(1300, GROUND_Y); s.syncHeroBody(); swing(0, 400); out.counter = [(lost(m[0]) - h) / plain, s.hp, s.empower];
      } else if (J === 'mechanic') {
        let m = setup(W(1)); s.startComboStage(2, 1); while (!s.boomerang?.released) step(); for (let i = 0; i < 8; i++) step(); out.twin = [!!s.boomerang.twin, Math.round(s.weapon().stages[2].reach)]; for (let i = 0; i < 60; i++) step(); out.twinGone = !s.boomerang;
        m = setup(W(2)); swing(0, 260); swing(1, 260); const a = lost(m[0]); out.poison = [m[0].getData('poison').n]; for (let i = 0; i < 90; i++) step(); out.poison.push(lost(m[0]) - a); for (let i = 0; i < 260; i++) step(); out.poison.push(m[0].getData('poison'));
        m = setup(W(3)); let n = 0; const real = s.damageMob; s.damageMob = function (x, ...r) { if (x === m[0]) n++; return real.call(this, x, ...r); }; s.mana = 0; swing(2, 640); delete s.damageMob; out.cleave = [n, s.mana > 8 + 5, !!s.boomerang];
        m = setup(W(4), [90]); swing(2, 720); out.chain = Math.round(m[0].x - s.hero.x);
        setup(W(5)); s.invulnUntil = 0; BattleInput.dashTap = 1; for (let i = 0; i < 4; i++) step(); s.hurtHero(8, 1500); out.phantom = [s.hp === s.maxhp, s.empower?.kind, s.maxhp]; for (let i = 0; i < 30; i++) step(); s.startComboStage(2, 1); out.phantom.push(s.comboRestUntil); for (let i = 0; i < 180; i++) step(); out.phantom.push(s.empower);
        setup(W(5)); s.mana = 100; out.blinkCost = s.spellCost();
      } else {
        const count = (id, stage, xs, wait) => { const m = setup(W(id), xs); let n = 0; const real = s.damageMob; s.damageMob = function (...r) { n++; return real.apply(this, r); }; const mana = s.mana; swing(stage, wait); delete s.damageMob; return [n, m.map(lost), s.mana - mana, m]; };
        out.base = count(0, 0, [0, 90], 900).slice(0, 2); out.double = count(1, 0, [0, 90], 900).slice(0, 2); out.blast = [count(2, 2, [0, 90, 230], 1300)[0], count(0, 2, [0, 90, 230], 1300)[0]];
        out.leech = Math.round(count(3, 0, [0, 90], 900)[2] - 8 * .9); out.pierce = count(4, 0, [0, 90, 180], 900).slice(0, 2);
        const e = count(5, 2, [0, 90], 1500); out.meteor = [e[0], Math.round(e[2] - 8 * 1.5), s.meteors.length]; const poor = () => { const m = setup(W(5)); s.mana = 0; s.gear.regen = -8; let n = 0; const real = s.damageMob; s.damageMob = function (...r) { n++; return real.apply(this, r); }; swing(2, 1500); delete s.damageMob; return n; }; out.poor = poor(); s.applyGear();
        out.skin = [s.magicSkin, s.textures.exists('fx-orb-w-appraiser-5')]; wearGear(W(0), 'weapon'); s.applyGear(); step(); out.skin.push(s.magicSkin, s.textures.getTextureKeys().filter(k => /^fx-(orb|shard|magic-hit)-w/.test(k)).length);
      }
      Math.random = rnd; return out;
    });
    await page.close();
  }
  const m = JSON.stringify(got), { builder: b, mechanic: k, appraiser: a } = got;
  assert.ok(b.bolt[0] === b.base[0] && b.bolt[1] > b.base[1] && b.bolt[1] > 0, '落雷 ' + m);
  assert.ok(b.slow[0] && b.slow[1] && b.slowV > 0 && b.slowV <= 98 * .6 + 1, '凍慢 ' + m);
  assert.ok(b.rock > b.base[0] * 1.25 && b.rockTune[0] > b.dur0 && b.rockTune[1] === b.front0 + 20 && b.rockTune[2] === 420, m);
  assert.ok(b.swift[0] < b.dur0 * .8 && b.swift[1] === 200, m);
  assert.deepEqual([b.guard[0], b.guard[2], b.counter[1], b.counter[2]], [50, true, 58, null], m); assert.ok(b.guard[1] >= 12 && Math.abs(b.counter[0] - 3.6) < .25, m);
  assert.ok(k.twin[0] && k.twin[1] === 310 && k.twinGone, m);
  assert.ok(k.poison[0] === 2 && k.poison[1] >= 12 && k.poison[2] === null, m);
  assert.ok(k.cleave[0] === 2 && k.cleave[1] && !k.cleave[2], m); assert.ok(k.chain > 60 && k.chain < 110, m);
  assert.deepEqual([k.phantom, k.blinkCost], [[true, 'phantom', 94, 0, null], 30], m);
  assert.ok(a.double[0] === 2 && a.double[1][1] === 0 && a.base[0] === 2, m); assert.ok(a.blast[0] > a.blast[1], m); assert.ok(Math.abs(a.leech - 12) <= 2, m);
  assert.ok(a.pierce[0] === 3 && a.pierce[1][2] > a.pierce[1][0], m); assert.ok(a.meteor[0] >= 3 && a.meteor[1] <= -9 && a.meteor[2] === 0 && a.poor < a.meteor[0], m);
  assert.deepEqual(a.skin, ['-w-appraiser-5', true, '', 0], m);
});

test('v65 打寶：掉率約 22%、連七隻必有、精良以下最多連三件、重複變碎片、掉的多半自己能用；鍛造扣碎片', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, st = freshLoot(), out = { n: 0, rare: [0, 0, 0, 0], maxDry: 0, maxFine: 0, mine: 0, weapons: 0, wrong: 0 };
    let fine = 0, plain = 0; const N = 20000, kinds = ['skeleton', 'grimoire', 'imp', 'gargoyle'];
    for (let i = 0; i < N; i++) { const kind = kinds[i % 4], g = rollLoot(st, { kind, job: 'builder', rnd }); if (!g) { plain++; out.maxDry = Math.max(out.maxDry, plain); continue; }
      plain = 0; out.n++; out.rare[g.rare]++; fine = g.rare === 1 ? fine + 1 : 0; out.maxFine = Math.max(out.maxFine, fine); if (g.job) { out.weapons++; if (g.job === 'builder') out.mine++; } if (g.rare < 3 && g.from !== kind) out.wrong++; }
    out.rate = out.n / N; out.expect = [1, 2, 3].map(k => out.rare[k] / out.n);
    let hit = 0; const free = freshLoot(); for (let i = 0; i < 20000; i++) { free.dry = 0; if (rollLoot(free, { kind: 'imp', job: 'builder', rnd })) hit++; } out.raw = hit / 20000;
    let gold = 0; for (let i = 0; i < 20000; i++) { free.dry = 0; if (rollLoot(free, { kind: 'imp', job: 'builder', luck: .05, rnd })) gold++; } out.gold = gold / 20000;
    let guard = 0; for (let i = 0; i < 4000; i++) if (rollLoot(free, { kind: 'boss', job: 'builder', force: true, min: 2, legend: .35, rnd }).rare < 2) guard++; out.guard = guard;
    /* 從零開始收集：真的收得齊 */
    const all = freshLoot(); let kills = 0; while (GEAR.some(g => g.from && !all.own.includes(g.id)) && kills < 5000) { const g = rollLoot(all, { kind: kinds[kills++ % 4], job: 'builder', rnd }); if (g) gainLoot(all, g); } out.kills = kills; out.scraps = all.scraps;
    const s = freshLoot(), o1 = gearById('o1'); out.gain = [gainLoot(s, o1).scraps, gainLoot(s, o1).scraps, gainLoot(s, gearById('a-frost')).scraps, s.own.length, s.scraps];
    TRIAL.on = false; S.loot.scraps = 5; openTools('equip'); gearTabSet('outfit'); craftGear('o2'); out.craft = [S.loot.own.includes('o2'), S.loot.scraps]; S.loot.scraps = 6; craftGear('o2'); craftGear('o3'); out.craft.push(S.loot.own.includes('o2'), S.loot.own.includes('o3'), S.loot.scraps); TRIAL.on = true;
    return out;
  });
  const m = JSON.stringify(r);
  assert.ok(Math.abs(r.raw - .22) < .02 && Math.abs(r.gold - .27) < .02 && r.rate > .22 && r.rate < .34, m); assert.ok(r.maxDry <= 6 && r.maxFine <= 3, m);
  assert.ok(r.expect[0] > .45 && r.expect[1] > .3 && Math.abs(r.expect[2] - .05) < .015, m); assert.ok((r.mine + r.n - r.weapons) / r.n > .66 && r.guard === 0, m);
  assert.ok(r.kills < 1500, '收齊需要的擊倒數 ' + m); assert.deepEqual([r.gain, r.craft], [[0, 1, 0, 2, 1], [false, 5, true, false, 0]], m);
});

test('v65 擊倒掉寶當下就存檔；走近撿到有提示與「新」；不撿也會飛過來；22 秒後在看不見的地方重生；平靜模式與練習不掉', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step } = ws, out = {}, run = n => { for (let i = 0; i < n; i++) { s.invulnUntil = 1e12; step(); } }; s.fxHitstop = () => {};
    s.dropLoot(500, 500, { kind: 'imp', force: true }); out.calm = [S.loot.own.length, s.drops.length];
    S.calmMode = false; s.applyCalm(); S.gearSeen = 66; S.loot.fresh.length = 0; refreshChar(); out.badge = [$('btnEquip').classList.contains('has-new')]; s.hero.setPosition(300, GROUND_Y); s.syncHeroBody();
    const real = Math.random; Math.random = () => .01; const mob = s.mobs.getChildren()[0]; mob.setPosition(950, mob.y); s.damageMob(mob, 999, 1, false, 0); Math.random = real;
    out.saved = JSON.parse(sessionStorage.getItem('wangcheng-live')).loot.own.length; out.drops = s.drops.length; out.kind = GEAR_BY_ID.get(S.loot.own[0]).rare; run(60); out.stay = s.drops.length;
    s.hero.setPosition(s.drops[0].x - 20, GROUND_Y); s.syncHeroBody(); run(3); out.took = s.drops.length; out.msg = $('tutorialMsg').textContent; out.badge.push($('btnEquip').classList.contains('has-new'));
    openTools('equip'); out.tab = [gearTab, document.querySelectorAll('.gear-tag.new').length, S.loot.fresh.length]; closeTools(); out.badge.push($('btnEquip').classList.contains('has-new'));
    s.spawnDrop(gainLoot(S.loot, gearById('o1')), 1500, GROUND_Y - 90); run(420); out.fly = s.drops.length;
    out.alive = s.mobs.getChildren().filter(m => !m.getData('dead')).length; s.hero.setPosition(900, GROUND_Y); s.syncHeroBody(); run(22 * 60); out.near = s.respawns.length; s.hero.setPosition(200, GROUND_Y); s.syncHeroBody(); run(5); out.back = [s.respawns.length, s.mobs.getChildren().filter(m => !m.getData('dead')).length];
    /* 斷橋上方掉的寶會落在岸上 */
    s.spawnDrop(gainLoot(S.loot, gearById('o2')), (DEMO.bridgeGap[0] + DEMO.bridgeGap[1]) / 2, 300); const d = s.drops.at(-1); out.gap = d.x < DEMO.bridgeGap[0] || d.x > DEMO.bridgeGap[1];
    return out;
  });
  const m = JSON.stringify(r);
  assert.deepEqual([r.calm, r.badge, r.saved, r.drops, r.kind, r.stay, r.took, r.fly, r.near, r.gap], [[0, 0], [false, true, false], 1, 1, 3, 1, 0, 0, 1, true], m);
  assert.match(r.msg, /撿到傳說裝備/); assert.ok(r.tab[2] === 0, m); assert.deepEqual(r.back, [0, r.alive + 1], m);
});

test('v65 Boss 戰：每階段送沒拿過的稀有武器、封印完成送本職傳說，都有了送碎片；答題時護盾與中毒不動；中毒最多磨到剩 1', { timeout: 90000 }, async t => {
  const page = await open(t, 'mechanic');
  await page.evaluate(() => { S.calmMode = false; S.lit = ROOMS.map(r => r.id); wearGear('w-mechanic-2', 'weapon'); save(); phaserGame.loop.wake(); startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight?.phase === 'break' && battleScene.kbReady);
  const r = await page.evaluate(() => {
    const s = battleScene, f = s.bossFight, out = {}; phaserGame.loop.sleep(); s.clearHitstop(); s.fxHitstop = () => {}; f.updateAttack = () => {}; let now = s.time.now; const run = n => { for (let i = 0; i < n; i++) { now = Math.max(now, s.time.now) + 1000 / 60; s.invulnUntil = 1e12; phaserGame.step(now, 1000 / 60); } };
    const venom = () => s.boss.setData('poison', { n: 3, until: s.time.now + 4000, next: s.time.now + 200 });
    f.shield = 40; venom(); run(150); out.drain = 40 - f.shield; f.shield = 2; venom(); run(150); out.floor = [f.shield, f.phase]; venom();
    f.phase = 'answer'; f.shield = 30; run(150); out.quiet = [f.shield, s.boss.getData('poison')];
    out.loot = []; for (let k = 0; k < 3; k++) { f.question = { options: [{ ok: true, why: '好' }] }; f.phase = 'answer'; f.complete(); out.loot.push(f.reward); if (k < 2) f.startStage(f.nextStage()); }
    out.own = S.loot.own.map(id => [gearById(id).job, gearById(id).rare]); S.loot.own = GEAR.filter(g => g.from).map(g => g.id); const n = S.loot.scraps; out.full = [f.giveLoot(), S.loot.scraps - n]; return out;
  });
  const m = JSON.stringify(r);
  assert.ok(r.drain >= 4 && r.drain <= 6, m); assert.deepEqual([r.floor, r.quiet], [[1, 'break'], [30, null]], m);
  assert.deepEqual(r.own, [['mechanic', 2], ['mechanic', 2], ['mechanic', 3]], m); assert.match(r.loot[2], /傳說裝備「幽影瞬切扳」/); assert.deepEqual(r.full, ['鍛造碎片 +8。', 8], m);
});

test('v65 正式版（TRIAL.on＝false）：一開始只有基本五件，過關照樣取得；測試期穿過的不殘留；變身等級切換不動存檔', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const out = {}, own = () => GEAR.filter(gearOwned).map(g => g.id); S.relicOverride = { wolf: null, bat: null, mist: null }; S.relicLevels = { wolf: 1, mist: 1, bat: 1 };
    openTools('equip'); setTrialLevel('wolf', 3); out.trial = [GEAR.every(gearOwned), relicLevel('wolf'), savedRelicLevel('wolf'), relicStats('wolf').ramDmg];
    for (const id of ['w-builder-3', 'o3', 'b-moon', 'c-lens', 'a-tower']) pickGear(id); out.on = [wornGear().map(g => g.id), battleScene.maxhp];
    pickGear('c-lens'); out.off = wornId('charm'); pickGear('w-mechanic-1'); out.other = wornId('weapon');
    TRIAL.on = false; syncGear(); renderEquip(); out.formal = [own(), wornGear().map(g => g.id), battleScene.maxhp, relicLevel('wolf')];
    pickGear('a-tower'); out.lack = wornId('aura'); out.text = document.querySelector('.gear-detail').textContent;
    for (const room of ROOMS) { S.lit.push(room.id); grantDrop(room); } out.rooms = own().length; out.aura = wornId('aura'); S.boss = 0; out.end = gearOwned(gearById('a-forge')); TRIAL.on = true; return out;
  });
  const m = JSON.stringify(r);
  assert.deepEqual(r.trial, [true, 3, 1, 26], m); assert.deepEqual(r.on, [['w-builder-3', 'o3', 'b-moon', 'c-lens', 'a-tower'], 224], m); assert.deepEqual([r.off, r.other], [null, 'w-builder-3'], m);
  assert.deepEqual(r.formal, [['o0', 'b0', 'c-ask', 'w-builder-0', 'w-mechanic-0', 'w-appraiser-0'], ['w-builder-0', 'o0', 'b0'], 160, 1], m);
  assert.equal(r.lack, null, m); assert.match(r.text, /完成「.+」取得/); assert.deepEqual([r.rooms, r.aura, r.end], [12, null, true], m);
});

test('v65 667×375 裝備頁每個部位一屏放得下，字不被切；十二項數值都在', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic'); await page.setViewportSize({ width: 667, height: 375 });
  const r = await page.evaluate(() => { openTools('equip'); const e = $('equip'), out = [];
    for (const id of ['w-mechanic-3', 'o5', 'b-iron', 'c-lens', 'a-frost']) { gearTabSet(gearById(id).slot); pickGear(id);
      const cut = [...e.querySelectorAll('.gear-card b,.gear-card em,.gear-detail p,.gear-stats div,.gear-tab')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map(x => x.textContent);
      out.push([e.scrollHeight - e.clientHeight, Math.round($('equip').querySelector('.gear-foot').getBoundingClientRect().bottom) < 372, cut, e.querySelectorAll('.gear-stats div').length]); }
    return out; });
  for (const x of r) { assert.ok(x[0] <= 1 && x[1] && x[3] === 12, JSON.stringify(r)); assert.deepEqual(x[2], []); }
});

test('v65 換武器時畫面上還有爆光與法球：來回換十八次不當機、貼圖不累積', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser');
  const r = await page.evaluate(() => { const { s, step } = ws; s.fxHitstop = () => {}; S.calmMode = false; s.applyCalm(); const n0 = s.textures.getTextureKeys().length;
    for (let k = 0; k < 18; k++) { wearGear('w-appraiser-' + k % 6, 'weapon'); s.applyGear(); s.hero.setPosition(750, GROUND_Y); s.syncHeroBody(); s.startComboStage(k % 3, 1); for (let i = 0; i < 26; i++) { s.invulnUntil = 1e12; step(); } }
    wearGear('w-appraiser-0', 'weapon'); s.applyGear(); for (let i = 0; i < 60; i++) step(); return [n0, s.textures.getTextureKeys().length]; });
  assert.ok(r[1] <= r[0] + 1, String(r));
});

test('v64 右上角三顆圖示鍵與選單（設定收在選單裡）：Esc 開關、暫停與恢復、各項都通；手機不裁切、不蓋住提示', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => phaserGame.loop.wake());
  const paused = () => page.evaluate(() => phaserGame.scene.isPaused('Explore')), shown = id => page.locator(id).isVisible();
  assert.deepEqual(await page.locator('.game-top .hud-ico:visible').evaluateAll(a => a.map(b => b.getAttribute('aria-label'))), ['地圖', '裝備', '選單']);
  await page.keyboard.press('Escape'); assert.ok(await shown('#pausePanel') && await paused());
  await page.keyboard.press('Escape'); assert.ok(!await shown('#pausePanel') && !await paused());
  await page.click('#btnMenu'); await page.click('#menuResume'); assert.ok(!await shown('#pausePanel') && !await paused());
  for (const [label, target] of [['地圖', '#view-map'], ['裝備', '#equip'], ['命運骰', '#diceOut'], ['EXP 發放', '#expSeat'], ['遺物管理', '#relicPanel']]) {
    await page.click('#btnMenu'); await page.locator('#pausePanel').getByRole('button', { name: label, exact: true }).click();
    assert.ok(await shown(target) && await paused(), label); await page.evaluate(() => closeTools());
  }
  await page.click('#btnMenu'); await page.locator('#pausePanel').getByRole('button', { name: '設定', exact: true }).click(); assert.ok(await shown('#settingsPanel') && await paused());
  await page.keyboard.press('Escape'); assert.ok(!await shown('#settingsPanel') && !await shown('#pausePanel') && !await paused(), 'Esc 先關設定，不會又打開選單');
  const calm = await page.evaluate(() => S.calmMode); await page.click('#btnMenu'); await page.click('#btnCalm'); await page.click('#btnMute');
  assert.ok(await shown('#pausePanel') && await paused() && await page.evaluate(() => S.calmMode) !== calm, '切換音效與平靜模式時選單留著、遊戲仍暫停');
  await page.keyboard.press('Escape');
  for (const [w, h] of [[667, 375], [740, 360], [844, 390], [932, 430], [1024, 768], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => { setMsg('沿長廊往右探索，走到門口點進門按鈕進房間答題。'); openMenu(); });
    const r = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(), out = [], inside = e => { const b = box(e); return b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth + .5 && b.bottom <= innerHeight + .5; };
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      for (const b of document.querySelectorAll('.game-top .hud-ico,#pausePanel button')) if (b.offsetParent && !inside(b)) out.push('裁切 ' + b.textContent);
      const msg = box(document.querySelector('#tutorialMsg'));
      for (const b of document.querySelectorAll('.game-top .hud-ico')) { if (hit(msg, box(b))) out.push('提示蓋住 ' + b.textContent); if (box(b).width < 40 || box(b).height < 40) out.push('太小'); }
      if (hit(msg, box(document.querySelector('#domHud .bar')))) out.push('提示蓋住血條');
      closeMenu(); openTools('equip'); gearTabSet('relic'); const eq = document.querySelector('#equip');
      for (const b of eq.querySelectorAll('button')) if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push('字被切 ' + b.textContent);
      const hero = box(eq.querySelector('.gear-hero')); for (const d of eq.querySelectorAll('.gear-stats dd')) if (box(d).right > hero.right - 4) out.push('數值超出 ' + d.textContent);
      if (eq.scrollWidth > eq.clientWidth + 1) out.push('裝備頁左右超出');
      const last = [...eq.querySelectorAll('.gear-lv button')].at(-1); last.scrollIntoView(); if (!inside(last)) out.push('捲不到等級鍵');
      closeTools(); return out;
    });
    assert.deepEqual(r, [], w + '×' + h);
  }
});

test('v64 地圖與裝備頁不放老師工具（計時、匯出、重置、命運骰），課堂工具頁照常', { timeout: 60000 }, async t => {
  const page = await open(t);
  for (const [w, h] of [[1280, 720], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    const seen = await page.evaluate(() => Object.fromEntries(['map', 'equip', 'tools'].map(v => {
      openMenu(); menuGo(() => openTools(v)); if (v === 'tools') toolsTab('dice');
      const vis = q => [...document.querySelectorAll(q)].some(e => e.getClientRects().length > 0);
      const o = [vis('[onclick^="timerStart"],#timerSmall'), vis('[onclick^="exportCSV"]'), vis('[data-main-tab="tools"]'), vis('#charCard [onclick^="closeTools"]')];
      closeTools(); return [v, o];
    })));
    assert.deepEqual(seen, { map: [false, false, false, true], equip: [false, false, false, true], tools: [true, true, true, true] }, `${w}x${h}`);
  }
});

test('v65 跑步每一格武器都在同一隻手上：相鄰格握點不跳', { timeout: 60000 }, async t => {
  const page = await open(t);
  const far = await page.evaluate(() => Object.entries(WEAPON_ANCHORS).flatMap(([who, a]) => a.run.map((p, i) => {
    const q = a.run[(i || a.run.length) - 1]; return [who, i, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]))];
  })).filter(r => r[2] > (r[0].startsWith('mechanic') ? 60 : 12)));
  assert.deepEqual(far, []);
});

test('v65 換色只用在人形：穿紅袍變蝙蝠、霧、狼維持原色，變身中換衣服也是，變回人又是紅袍', { timeout: 90000 }, async t => {
  const page = await open(t);
  const got = await page.evaluate(() => {
    const s = battleScene, on = () => s.heroVisual.pipeline.name, out = [];
    wearGear('o1', 'outfit'); s.applyGear(); out.push(['人', on()]);
    for (const f of ['蝙蝠', '霧', '狼']) {
      s.mana = 100; s.transformCdUntilByForm = {}; s.lastTransformAt = -1e9; s.transform(f); out.push([s.form, on()]);
      wearGear('o5', 'outfit'); s.applyGear(); out.push([s.form, on()]);
      wearGear('o1', 'outfit'); s.applyGear(); s.revertForm('teacher'); out.push([s.form, on()]);
    }
    wearGear('o0', 'outfit'); s.applyGear(); out.push(['素', on()]);
    return out;
  });
  const want = f => f === '人' ? 'HeroCloth' : 'other';
  assert.deepEqual(got.map(([f, p]) => [f, p === 'HeroCloth' ? p : 'other']), [['人', 'HeroCloth'],
    ...['蝙蝠', '霧', '狼'].flatMap(f => [[f, want(f)], [f, want(f)], ['人', 'HeroCloth']]), ['素', 'other']]);
});

test('v65 換成別的職業後，法杖換色的貼圖與動畫都釋放', { timeout: 90000 }, async t => {
  const page = await open(t, 'appraiser');
  const tinted = () => [battleScene.textures.getTextureKeys(), Object.keys(battleScene.anims.anims.entries)].map(l => l.filter(k => /^fx-(orb|shard|magic-hit)-w-/.test(k)).length);
  assert.deepEqual(await page.evaluate(`wearGear('w-appraiser-1','weapon');battleScene.applyGear();(${tinted})()`), [3, 1]);
  await page.evaluate(async () => {
    phaserGame.loop.wake(); window.lastHero = battleScene.hero; backToTitle(); await showSelect(); pickJob('builder'); pickGender('男版'); startGame();
  });
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero && battleScene.sys.isActive() && battleScene.kbReady);
  assert.deepEqual(await page.evaluate(`(${tinted})()`), [0, 0]);
});

for (const [name, mode] of [['從工具頁回遊戲', 'tools'], ['回主選單再繼續冒險', 'title'], ['獎勵戰打到一半去匯入', 'battle']])
  test('v65 匯入別的職業的存檔（' + name + '）：背後的角色不會拿到別職武器，回到遊戲就換成新角色', { timeout: 90000 }, async t => {
    const page = await open(t);
    page.on('dialog', d => d.accept());
    const csv = await page.evaluate(async () => {
      let text; const make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = b => { text = b.text(); return make.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {};
      S.job = 'mechanic'; S.gender = '女版'; wearGear('w-mechanic-3', 'weapon'); exportCSV();
      S.job = 'builder'; S.gender = '男版'; save(); URL.createObjectURL = make; HTMLAnchorElement.prototype.click = click;
      phaserGame.loop.wake(); return text;
    });
    if (mode === 'battle') {
      await page.evaluate(() => { window.lastHero = battleScene.hero; startBattle(''); });
      await page.waitForFunction(() => battleScene.mode === 'battle' && battleScene.hero !== window.lastHero && battleScene.sys.isActive() && battleScene.kbReady && document.getElementById('battleCountdown').textContent);
    }
    if (mode === 'tools') await page.evaluate(() => showMap());
    else await page.evaluate(async () => { backToTitle(); await showSelect(); });
    await page.setInputFiles('#csvFile', { name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.waitForFunction(() => S.job === 'mechanic');
    assert.deepEqual(await page.evaluate(() => [battleScene.cfg.jobKey, battleScene.arm.g.job]), ['builder', 'builder']);
    await page.waitForFunction(() => !enteringExplore);
    await page.evaluate(m => { window.lastHero = battleScene.hero; if (m === 'tools') closeTools(); else { showTitle(); continueGame(); } }, mode);
    await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero && battleScene.sys.isActive() && battleScene.kbReady);
    assert.deepEqual(await page.evaluate(() => [battleScene.mode, battleScene.cfg.sheet, battleScene.arm.g.id, document.getElementById('battleCountdown').textContent]), ['explore', 'hero-mechanic-f', 'w-mechanic-3', '']);
  });

test('v65 地裂敲到一半換武器：裂痕、停格與還沒算的傷害都收掉', { timeout: 60000 }, async t => {
  const page = await open(t);
  const got = await page.evaluate(() => {
    const { s, step, place } = ws; place(700); s.mana = 100; s.magicCdUntil = 0; s.startMagic(1);
    let n = 0; while (!s.quake && n++ < 200) step();
    const had = !!s.quake; wearGear('w-builder-3', 'weapon'); s.applyGear();
    const left = [!!s.quake, !!s.quakeFreeze, s.physics.world.isPaused]; for (let i = 0; i < 60; i++) step();
    return { had, left, idle: s.heroVisual.visible };
  });
  assert.deepEqual(got, { had: true, left: [false, false, false], idle: true });
});
