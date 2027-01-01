/* v92 能力資料、輸入、教師試用與舊檔升級。 */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { open, room, touch } = require('./helpers/v91.cjs');

const none = [false, false, false, false];
const all = [true, true, true, true];
const own = page => page.evaluate(() => ABILITY_KEYS.map(key => abilityOwned(key)));

for (const mobile of [false, true]) {
  test(`新學生預設無能力，${mobile ? '手機隱藏變身鍵且說明可查' : '桌機真按鍵仍可查變身提示'}`, { timeout: 90000 }, async t => {
    const page = await open(t, 'builder', mobile);
    await page.evaluate(() => { AIR_JUMP.trial = true; });
    assert.deepEqual(await page.evaluate(() => [TRIAL.on, AIR_JUMP.trial, ...ABILITY_KEYS.map(key => abilityAvailable(key))]), [true, true, ...none]);
    if (mobile) {
      const layout = await page.locator('.skill-transform').evaluateAll(keys => keys.map(key => [getComputedStyle(key).display, key.offsetWidth]));
      assert.deepEqual(layout, Array.from({ length: 3 }, () => ['none', 0]));
    } else {
      const hotkeys = page.locator('.hotkey-row');
      assert.equal(await hotkeys.locator('[data-hk]').count(), 0);
      assert.doesNotMatch(await hotkeys.textContent(), /還沒拿到|在城裡找得到/);
      for (const key of ['Digit1', 'Digit2', 'Digit3']) {
        await page.keyboard.press(key);
        assert.match(await page.locator('#tutorialMsg').textContent(), /還沒拿到.*在城裡找得到/);
        assert.deepEqual(await page.evaluate(() => [battleScene.form, BattleInput.wolf, battleScene.mana]), ['人', false, 100]);
      }
    }
    assert.deepEqual(await own(page), none);
    await page.evaluate(() => { toggleHelp(true); gearTabSet('relic'); renderRelicPanel(); });
    for (const [selector, expected] of [
      [mobile ? '#helpKeys + p' : '#helpKeys', 4], ['#equip', 4], ['#relicPanel', 4],
    ]) {
      assert.equal((await page.locator(selector).textContent()).match(/還沒拿到，在城裡找得到/g)?.length, expected, selector);
    }
  });
}

test('手機取得變身後在已存的自訂位置出現，觸控能變身，放回後立即消失', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', true);
  const wolf = page.locator('.t-wolf');
  const pickCenter = box => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

  // 先用更寬的畫面儲存靠右的按鍵位置，縮窄後必須以實際寬度重新夾制。
  await page.setViewportSize({ width: 932, height: 430 });
  assert.equal(await wolf.boundingBox(), null);
  await page.locator('#btnMenu').tap();
  await page.locator('#menuSystem').tap(); await page.locator('#menuSettings').tap();
  await page.locator('#layoutEditBtn').tap();
  assert.equal(await wolf.getAttribute('aria-disabled'), 'true');
  const center = pickCenter(await wolf.boundingBox());
  const drag = await touch(page, '.t-wolf');
  try {
    await drag.down();
    await drag.move(931 - Math.round(center.x), -25);
    await drag.up();
  } finally {
    await drag.close();
  }
  await page.locator('#layoutDone').tap();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')).btn.wolf);
  const position = await saved();
  assert.ok(position.x > .96 && Math.abs(position.y * 430 - (center.y - 25)) <= 1.5, JSON.stringify(position));
  assert.equal(await wolf.boundingBox(), null);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(position => Math.abs(parseFloat(document.querySelector('.t-wolf').style.left) - position.x * 844) <= 1, position);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/ability-phone-before.png' });

  assert.equal(await page.evaluate(() => grantAbility('wolf', 'test')), true);
  const acquired = await wolf.boundingBox();
  assert.ok(acquired && acquired.width >= 44);
  assert.equal(await wolf.getAttribute('aria-disabled'), 'false');
  assert.equal(await wolf.evaluate(button => button.classList.contains('hint-flash')), true);
  const shown = pickCenter(acquired);
  assert.ok(position.x * 844 - shown.x >= 2, '縮窄後要由按鍵實際尺寸夾住落點');
  assert.ok(Math.abs(shown.x - (844 - 12 - acquired.width / 2)) <= 1);
  assert.ok(Math.abs(shown.y - position.y * 390) <= 1);
  assert.deepEqual(await saved(), position);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/ability-phone-after.png' });

  await page.evaluate(() => battleScene.loadFormArt('wolf'));
  const tap = await touch(page, '.t-wolf');
  try {
    await tap.down();
    await page.waitForFunction(() => battleScene.form === '狼');
    assert.equal(await page.evaluate(() => returnAbility('wolf')), true);
    assert.equal(await wolf.boundingBox(), null);
    assert.equal(await page.evaluate(() => battleScene.form), '人');
    await tap.up();
    await page.waitForFunction(() => !BattleInput.wolf);
  } finally {
    await tap.close();
  }
  assert.deepEqual(await saved(), position);
  assert.deepEqual(await own(page), none);
});

test('逐一取得立即存入兩種存檔；放回、重拿、老師補發與切班', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(() => {
    const found = [], returned = [], callback = [];
    battleScene.quest.onAbilityReturned = key => callback.push([key, battleScene.form, abilityOwned(key)]);
    for (const key of ABILITY_KEYS) {
      const got = grantAbility(key, 'test'), duplicate = grantAbility(key, 'test');
      const live = JSON.parse(sessionStorage.getItem(LIVE_STORE)).classes[S.cls];
      const journal = readAuto().data.classes[S.cls];
      found.push([got, duplicate, abilityOwned(key, live), abilityOwned(key, journal)]);
    }
    for (const key of ABILITY_KEYS) {
      if (RELICS[key]) battleScene.form = RELICS[key].form;
      returned.push([returnAbility(key), returnAbility(key), abilityOwned(key, readAuto().data.classes[S.cls])]);
    }
    const saved = S.cls;
    grantAbility('mist', 'test');
    syncClass();
    applyClass('203');
    const other = ABILITY_KEYS.map(key => abilityOwned(key));
    Teacher.enter();
    setTrial(false);
    teacherRelic('airJump', 'grant');
    const given = abilityOwned('airJump');
    teacherRelic('airJump', 'return');
    const taken = abilityOwned('airJump');
    syncClass();
    applyClass(saved);
    Teacher.leave();
    return { found, returned, callback, other, given, taken, reloaded: ABILITY_KEYS.map(key => abilityOwned(key)) };
  });
  assert.deepEqual(result.found, all.map(() => [true, false, true, true]));
  assert.deepEqual(result.returned, all.map(() => [true, false, false]));
  assert.deepEqual(result.callback, ['wolf', 'mist', 'bat', 'airJump', 'airJump'].map(key => [key, '人', false]));
  assert.deepEqual(result.other, none);
  assert.deepEqual([result.given, result.taken, result.reloaded], [true, false, [false, true, false, false]]);
});

test('教師試用退出後還原形態、靴子和按鍵，學生存檔維持四能力皆無', { timeout: 90000 }, async t => {
  const page = await open(t, 'mechanic', true);
  await page.evaluate(async () => {
    Teacher.enter(); setTrial(true);
    await battleScene.loadFormArt('bat');
    battleScene.transform('蝙蝠');
    wearGear('b-moon', 'boots');
    save(true);
  });
  assert.deepEqual(await page.evaluate(() => [battleScene.form, wornId('boots'), ...ABILITY_KEYS.map(key => abilityAvailable(key))]), ['蝙蝠', 'b-moon', ...all]);
  assert.equal(await page.locator('.t-bat').isVisible(), true);
  assert.deepEqual(await own(page), none);
  assert.deepEqual(await page.evaluate(() => {
    Teacher.leave(); save(true);
    const data = JSON.parse(sessionStorage.getItem(LIVE_STORE)).classes[S.cls];
    return [battleScene.form, wornId('boots'), data.loot.wear.boots,
      ...ABILITY_KEYS.map(key => abilityOwned(key, data)), ...ABILITY_KEYS.map(key => abilityAvailable(key))];
  }), ['人', 'b0', 'b0', ...none, ...none]);
  assert.equal(await page.locator('.t-bat').boundingBox(), null);
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await room(page, 'trunk-hall');
  assert.deepEqual(await own(page), none);
  assert.equal(await page.locator('.t-bat').boundingBox(), null);
});

test('只在真二段跳時通知房間，霧只改旗標時不通知', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(async () => {
    const scene = battleScene, out = [];
    let jumps = 0;
    scene.quest.onAirJump = () => jumps++;
    const jumpTwice = () => {
      v91.put(900); /* 大廳 x300 是渡船，站著會開船 */
      v91.step(12);
      for (let n = 0; n < 2; n++) {
        BattleInput.jump = BattleInput.jumpTap = true;
        v91.step(6);
        BattleInput.jump = false;
        v91.step(8);
      }
      const used = scene.airJumped;
      v91.step(95);
      return used;
    };
    v91.freeze();
    try {
      out.push([jumpTwice(), jumps]);
      grantAbility('airJump', 'test');
      out.push([jumpTwice(), jumps, wornId('boots')]);
    } finally {
      v91.wake();
    }
    grantAbility('mist', 'test');
    await scene.loadFormArt('mist');
    v91.freeze();
    try {
      scene.transform('霧');
      BattleInput.jump = true;
      v91.step(45);
      BattleInput.jump = false;
      out.push([scene.airJumped, jumps]);
    } finally {
      v91.wake();
    }
    return out;
  });
  assert.deepEqual(result, [[false, 0], [true, 1, 'b0'], [true, 1]]);
});

test('舊檔遷移表與守衛、捷徑、舊靴子的正反案例，版本標記後只跑一次', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(() => {
    const cases = [];
    function check(name, data, expected) {
      const c = { boss: 100, ...data };
      const first = migrateAbilities(c), owned = ABILITY_KEYS.filter(key => abilityOwned(key, c));
      c.relics.wolf = false;
      const again = migrateAbilities(c);
      cases.push({ name, first, owned, expected, again, remainedFalse: !c.relics.wolf, version: c.abilityVersion, hasOverride: Object.hasOwn(c, 'relicOverride') });
    }
    const world = (id, value) => ({ castle: { zones: { [id]: value } } });
    const rows = [
      ['wolf', 1, 'pro-01', 'ch1-giant', 'giant'],
      ['mist', 2, 'pro-02', 'ch1-frames', 'frames'],
      ['bat', 3, 'pro-04', 'ch1-stack', 'stack'],
      ['airJump', 4, 'pro-05', null, null],
    ];
    const litIds = ['pro-03', 'pro-05', 'pro-04', 'pro-02'];
    for (const [key, count, stage, branch, place] of rows) {
      check(key + ' 舊補發', { relicOverride: { [key]: true } }, [key]);
      check(key + ' 舊持有', { relics: { [key]: true } }, [key]);
      check(key + ' 舊放回', { lit: [stage], relics: { [key]: true }, relicOverride: { [key]: false } },
        ['wolf', key].filter(k => k !== key));
      const counts = ['pro-03', ...['pro-01', 'pro-02', 'pro-04', 'pro-05'].filter(id => id !== stage)];
      for (const n of [count - 1, count]) {
        const lit = counts.slice(0, n);
        check(key + ' 點亮 ' + n, { lit }, rows.filter(([, c, id]) => n >= c || lit.includes(id)).map(([k]) => k));
      }
      check(key + ' 對應通關', { lit: [stage] }, key === 'wolf' ? [key] : ['wolf', key]);
      check(key + ' 守衛待戰', { quest: { [stage]: { pass: true } } }, [key]);
      check(key + ' 守衛未過', { quest: { [stage]: { answered: 1, pass: false } } }, []);
      if (branch) {
        check(key + ' 守衛完成', world(branch, { solved: [place + '-guard'] }), [key]);
        check(key + ' 分章守衛待戰', world(branch, { puzzle: { [place + '-guard']: { pass: true } } }), [key]);
        check(key + ' 分章守衛未過', world(branch, { puzzle: { [place + '-guard']: { pass: false } } }), []);
      }
      const zone = branch || stage;
      const prefix = place || 'reply';
      for (const n of [7, 8, 9]) {
        const room = prefix + '-' + n;
        check(room + ' 目前位置', { castle: { zone, room } }, [key]);
        check(room + ' 錯區位置', { castle: { zone: 'trunk', room } }, []);
        check(room + ' 讀 here', { quest: { [zone]: { world: { here: room } } } }, [key]);
        check(room + ' 讀 seen', world(zone, { seen: [room] }), [key]);
        check(room + ' 讀 solved', world(zone, { solved: [room] }), [key]);
      }
      check(key + ' 第六房', world(zone, { here: prefix + '-6', seen: [prefix + '-6'], solved: [prefix + '-ambush'] }), []);
      check(key + ' 有效捷徑', world(zone, { short: ['trunk'] }), [key]);
      check(key + ' 無效捷徑', world(zone, { short: ['unknown'] }), []);
    }
    for (const [zone, prefix, key] of [['pro-02', 'hall', 'mist'], ['pro-04', 'sort', 'bat']]) {
      for (const n of [7, 8, 9]) check(prefix + n, world(zone, { seen: [prefix + '-' + n] }), [key]);
      check(prefix + ' 捷徑旗標', world(zone, { solved: [prefix + '-short'] }), [key]);
      check(prefix + ' 第六房', world(zone, { seen: [prefix + '-6'], solved: [prefix + '-ambush'] }), []);
    }
    for (const id of ['engine1', 'engine2', 'engine3', 'square']) check(id, { castle: { room: id } }, ['wolf']);
    for (const id of ['engine2-chain', 'engine2-fight', 'engine3-lock']) check(id, world('pro-01', { solved: [id] }), ['wolf']);
    check('石巨人待戰', { quest: { 'ch1-giant': { pass: true } } }, ['wolf']);
    check('第一把鑰匙', world('pro-01', { keys: ['drop'], short: ['water'], here: 'court' }), []);
    check('通關 Boss 保留全部', { boss: 0, relicOverride: { wolf: false } }, ABILITY_KEYS);
    check('合法持有靴子', { loot: { own: ['b-moon'] } }, ['airJump']);
    check('只有試穿靴子', { loot: { wear: { boots: 'b-moon' } } }, []);
    check('點亮欄位不重複計入無效項', { lit: [...litIds.slice(0, 1), 'pro-03', 'bad'] }, ['wolf']);
    return cases;
  });
  for (const { name, expected, ...actual } of result) {
    assert.deepEqual(actual, { first: true, owned: expected, again: false, remainedFalse: true, version: 1, hasOverride: false }, name);
  }
});

test('分頁舊單班、舊自動、手動格、CSV 與舊密語經真實讀檔入口遷移', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  const oldPass = require('./helpers/pass-v89-codes.json')[0].code;
  await page.evaluate(() => {
    const auto = { run: 'foreign', rev: 'a0', kept: true, data: { started: true, run: 'foreign', lit: ['pro-03'] } };
    localStorage.setItem(AUTO_STORE, JSON.stringify(auto));
    const legacy = { cls: '112', started: true, tutorialDone: true, run: 'own',
      relicOverride: { mist: false, bat: true }, relics: { mist: true }, lit: ['pro-01', 'pro-02'] };
    leaveQuietly = true;
    autoStolen = true;
    stolenBase = progressMark();
    sessionStorage.setItem(LIVE_STORE, JSON.stringify(legacy));
    Storage.prototype.setItem = () => {}; /* 重新整理前遊戲可能剛好自動存檔，會蓋掉上面放的舊檔 */
  });
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await room(page, 'trunk-hall');
  assert.deepEqual(await own(page), [true, false, true, false]);
  assert.deepEqual(await page.evaluate(() => [JSON.parse(sessionStorage.getItem(LIVE_STORE)).classes[112].abilityVersion, flushAuto(), readAuto().run]), [1, false, 'foreign']);
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await room(page, 'trunk-hall');
  assert.deepEqual(await own(page), [true, false, true, false]);
  assert.equal(await page.evaluate(() => readAuto().run), 'foreign');

  await page.evaluate(() => {
    const old = { cls: '203', started: true, tutorialDone: true, run: 'slot',
      classes: { 203: { quest: { 'pro-05': { pass: true } } }, 204: { relicOverride: { wolf: true } } } };
    writeSlots([slotOf(old)]);
    loadFromSlot(0);
  });
  await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await room(page, 'trunk-hall');
  assert.deepEqual(await own(page), [false, false, false, true]);
  assert.deepEqual(await page.evaluate(() => [classState('204').relics.wolf, flushAuto(), readAuto().run]), [true, false, 'foreign']);

  await page.evaluate(() => {
    localStorage.removeItem(AUTO_STORE);
    const run = 'old-auto', data = { cls: '204', started: true, tutorialDone: true,
      classes: { 204: { castle: { room: 'frames-8', zone: 'ch1-frames' } } } };
    localStorage.setItem(OLD_AUTO, JSON.stringify({ ...slotOf(data), run, rev: 'old' }));
    loadAuto();
  });
  await page.waitForFunction(() => S.run === 'old-auto' && !enteringExplore);
  assert.deepEqual(await own(page), [false, true, false, false]);

  await page.evaluate(() => {
    Teacher.enter();
    const auto = { run: 'foreign', rev: 'a1', kept: true, data: { started: true, run: 'foreign', lit: ['pro-03'] } };
    localStorage.setItem(AUTO_STORE, JSON.stringify(auto));
  });
  const csv = text => page.setInputFiles('#csvFile', {
    name: 'abilities.csv', mimeType: 'text/csv', buffer: Buffer.from(text),
  });
  await csv('班級,205\n已點亮房間,pro-01|pro-02\n遺物,wolf:1|mist:1\n遺物覆寫,mist:0|bat:1\n');
  await page.waitForFunction(() => S.cls === '205');
  assert.deepEqual(await own(page), [true, false, true, false]);
  assert.deepEqual(await page.evaluate(() => [flushAuto(), readAuto().run]), [false, 'foreign']);
  await csv('班級,206\n已點亮房間,pro-01|pro-02|pro-03|pro-04\n能力版本,1\n遺物,wolf:0|mist:0|bat:0|airJump:1\n');
  await page.waitForFunction(() => S.cls === '206');
  assert.deepEqual(await own(page), [false, false, false, true]);
  await page.evaluate(code => {
    passPending = decodePass(code);
    $('cls').value = '207';
    importPass();
  }, oldPass);
  await page.waitForFunction(() => S.cls === '207' && !enteringExplore);
  assert.deepEqual(await own(page), none);
  assert.deepEqual(await page.evaluate(() => [S.abilityVersion, flushAuto(), readAuto().run]), [1, false, 'foreign']);
});
