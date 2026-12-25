/* v64 裝備真的影響戰鬥、右上角圖示鍵與遊戲選單 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, job = 'builder', level = 1) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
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
  await page.evaluate(async ([job, level]) => {
    await showSelect();
    S.tutorialDone = true; S.calmMode = true; S.relicOverride = { wolf: true, bat: true, mist: true };
    S.relicLevels = { ...S.relicLevels, wolf: level };
    pickJob(job); pickGender('男版'); startGame();
  }, [job, level]);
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

test('v64 測試期間全部裝備都已取得、預設不穿；穿脫立即改變數值，全脫回到原本，重新整理後保留', { timeout: 90000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    const page = await open(t, job);
    const r = await page.evaluate(() => {
      const { s } = ws, out = { owned: GEAR.every(gearOwned), relics: Object.keys(RELICS).every(relicUnlocked), worn: GEAR.filter(g => gearWorn(g.id)).length, base: [s.maxhp, s.hp, s.spellCost()] };
      S.calmMode = false; s.hp = s.maxhp / 2; openTools('equip'); wearAll(true);
      out.all = [s.maxhp, s.hp, s.spellCost()]; out.mods = s.gear; out.cards = document.querySelectorAll('#equip .gear-slot.on').length;
      wearAll(false); out.off = [s.maxhp, s.hp, s.spellCost()]; out.clean = JSON.stringify(s.gear) === JSON.stringify(GEAR_BASE);
      toggleGear('emblem'); toggleGear('nothing'); out.one = [S.gearOn.slice(), s.maxhp];
      out.saved = JSON.parse(localStorage.getItem('wangcheng')).gearOn;
      return out;
    });
    const m = job + JSON.stringify(r), [hp, , cost] = r.base;
    assert.ok(r.owned && r.relics && r.worn === 0 && r.cards === 8 && r.clean, m);
    assert.deepEqual(r.all, [Math.round(hp * 1.4), Math.round(Math.round(hp * 1.4) / 2), Math.round(cost * .7)], m);
    assert.deepEqual(r.off, [hp, Math.round(hp / 2), cost], m);
    assert.deepEqual([r.one, r.saved], [[['emblem'], Math.round(hp * 1.4)], ['emblem']], m);
    await page.reload(); assert.deepEqual(await page.evaluate(() => [S.gearOn, gearMods().hp]), [['emblem'], 1.4]);
    await page.close();
  }
});

test('v64 每件裝備在戰鬥中都有效：傷害、減傷、速度、喘息、暴擊、魔法、回魔', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const r = await page.evaluate(() => {
    const { s, step, place } = ws, out = {}, rnd = Math.random, m = s.mobs.getChildren()[0];
    const wear = ids => { S.gearOn = ids; s.applyGear(); s.hp = s.maxhp; s.invulnUntil = 0; };
    const strike = extra => { m.body.enable = true; m.setPosition(400, m.getData('baseY')); m.setData({ hp: 9999, maxhp: 9999, dead: false }); m.body.updateFromGameObject();
      s.hitAttackTargets({ hitSet: new Set(), face: 1, stage: 0, knock: 0, dmgMul: 1, ...extra }, x => x === m); m.body.enable = false; return 9999 - m.getData('hp'); };
    s.fxHitstop = () => {}; /* 打擊停頓靠真實時間解除，手動推進時會一直停著 */
    place(300); Math.random = () => .5; /* 不暴擊、浮動固定 1.05 */
    for (const [k, ids] of [['none', []], ['weapon', ['weapon']], ['tome', ['tome']]]) { wear(ids); out[k] = [strike({}), strike({ spell: true })]; }
    Math.random = () => .15; for (const [k, ids] of [['plain', []], ['lens', ['lens']]]) { wear(ids); out[k] = strike({}); }
    Math.random = rnd;
    for (const [k, ids] of [['hurt', []], ['shield', ['shield']]]) { wear(ids); const hp = s.hp; s.hurtHero(10, 0); out[k] = hp - s.hp; for (let i = 0; i < 70; i++) step(); }
    for (const [k, ids] of [['walk', []], ['boots', ['boots']]]) { wear(ids); place(300); BattleInput.axisX = 1; for (let i = 0; i < 60; i++) step(); const x = s.hero.x; for (let i = 0; i < 30; i++) step(); out[k] = s.hero.x - x; BattleInput.axisX = 0; for (let i = 0; i < 30; i++) step(); }
    for (const [k, ids] of [['rest', []], ['cloak', ['cloak']]]) { wear(ids); s.startComboStage(2, 1); out[k] = Math.round(s.comboRestUntil - s.comboStageEnd); for (let i = 0; i < 90; i++) step(); }
    for (const [k, ids] of [['mana', []], ['amulet', ['amulet']]]) { wear(ids); s.mana = 10; for (let i = 0; i < 60; i++) step(); out[k] = s.mana - 10; }
    /* 靴子只加人形，變身速度看遺物 */
    wear(['boots']); s.mana = 100; s.lastTransformAt = -1e9; s.transform('蝙蝠'); for (let i = 0; i < 20; i++) step(); BattleInput.axisX = 1; BattleInput.joyActive = true; for (let i = 0; i < 60; i++) step(); out.bat = s.hero.body.velocity.x; BattleInput.axisX = 0; BattleInput.joyActive = false;
    return out;
  });
  const m = JSON.stringify(r), near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, a + ' vs ' + b + ' ' + m);
  near(r.weapon[0] / r.none[0], 1.3, .05); assert.equal(r.none[1], r.none[0], m);
  near(r.tome[1] / r.none[0], 1.5, .05); assert.equal(r.tome[0], r.none[0], m);
  near(r.lens / r.plain, 2.4, .1); assert.deepEqual([r.hurt, r.shield], [10, 6], m);
  near(r.boots / r.walk, 1.2, .03); assert.ok(r.rest > 0 && r.cloak === r.rest / 2, m);
  near(r.mana, 8, .3); near(r.amulet, 12, .4); near(r.bat, 240 * 1.25, 8);
});

test('v64 正式版（TRIAL.on＝false）照房間取得；變身等級的測試切換不動到存檔', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const out = {}; S.relicOverride = { wolf: null, bat: null, mist: null }; S.relicLevels = { wolf: 1, mist: 1, bat: 1 };
    openTools('equip'); wearAll(true); setTrialLevel('wolf', 3); out.trial = [relicLevel('wolf'), savedRelicLevel('wolf'), relicStats('wolf').ramDmg];
    TRIAL.on = false; renderEquip(); battleScene.applyGear();
    out.formal = [relicLevel('wolf'), relicUnlocked('wolf'), GEAR.filter(gearOwned).map(g => g.id), battleScene.maxhp, document.querySelectorAll('#equip .gear-slot:disabled').length, document.querySelectorAll('#equip .gear-lv button').length];
    for (const room of ROOMS) { S.lit.push(room.id); grantDrop(room); } out.rooms = GEAR.filter(g => !gearOwned(g)).map(g => g.id);
    S.boss = 0; out.end = GEAR.every(gearOwned); TRIAL.on = true; return out;
  });
  const m = JSON.stringify(r);
  assert.deepEqual(r.trial, [3, 1, 26], m); assert.deepEqual(r.formal, [1, false, ['amulet'], 160, 7, 0], m);
  assert.deepEqual([r.rooms, r.end], [['weapon'], true], m);
});

test('v64 右上角四顆圖示鍵與選單：Esc 開關、暫停與恢復、各項都通；手機不裁切、不蓋住提示', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => phaserGame.loop.wake());
  const paused = () => page.evaluate(() => phaserGame.scene.isPaused('Explore')), shown = id => page.locator(id).isVisible();
  assert.deepEqual(await page.locator('.game-top .hud-ico:visible').evaluateAll(a => a.map(b => b.getAttribute('aria-label'))), ['地圖', '裝備', '設定', '選單']);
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
      closeMenu(); openTools('equip'); const eq = document.querySelector('#equip');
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

test('v64 終審修正：魔法鍵耗魔跟著換裝、未取得的裝備不會過關後自己穿上、選單點背景關閉、「新」看過就記住', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step } = ws, out = {}, cost = () => document.querySelector('#tMagic .skill-state').textContent;
    s.mana = 100; step(); out.cost = [cost()]; toggleGear('tome'); out.cost.push(cost()); toggleGear('tome'); out.cost.push(cost());
    out.isNew = [btnEquip.classList.contains('has-new')]; openTools('equip'); closeTools(); out.isNew.push(btnEquip.classList.contains('has-new'), JSON.parse(localStorage.getItem('wangcheng')).gearSeen);
    openMenu(); const open = () => !pausePanel.classList.contains('hidden'); out.menu = [open()]; document.querySelector('.menu-card').click(); out.menu.push(open()); pausePanel.click(); out.menu.push(open(), s.scene.isPaused());
    toggleHelp(true); openMenu(); out.menu.push(open()); toggleHelp(false);
    /* 正式版：測試期穿過的在載入班級時就脫掉，之後過關也不會自己穿上 */
    wearAll(true); TRIAL.on = false; applyClass(S.cls); syncGear(); out.worn = [S.gearOn.slice(), s.maxhp];
    const room = ROOMS.find(x => x.id === GEAR.find(g => g.id === 'emblem').room);
    openRoom(room.id); finishRoom(false); out.after = [gearOwned(GEAR.find(g => g.id === 'emblem')), gearWorn('emblem'), s.maxhp, gearMods().hp];
    toggleGear('emblem'); out.wear = s.maxhp; TRIAL.on = true; return out;
  });
  assert.deepEqual(r, { cost: ['50', '35', '50'], isNew: [true, false, true], menu: [true, true, false, false, false], worn: [['amulet'], 160], after: [true, false, 160, 1], wear: 224 }, JSON.stringify(r));
});

test('v64 667×375 裝備頁一屏放得下，不必捲動也不裁切', { timeout: 60000 }, async t => {
  const page = await open(t); await page.setViewportSize({ width: 667, height: 375 });
  const r = await page.evaluate(() => { openTools('equip'); wearAll(true); const e = document.getElementById('equip');
    return { over: e.scrollHeight - e.clientHeight, foot: Math.round(document.querySelector('.gear-foot').getBoundingClientRect().bottom), low: Math.round(e.querySelector('.gear-main').getBoundingClientRect().bottom) }; });
  assert.ok(r.over <= 1 && r.foot < 370 && r.low <= 375, JSON.stringify(r));
});
