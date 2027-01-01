/* v92 能力障礙零件（crawl／mist／fly／doubleJump）：用同一間測試房跑遍失敗與成功的情況。
   存檔端的 abilityOwned／abilityAvailable／grantAbility 由這裡放替身；二段跳觸發時呼叫 quest.onAirJump()。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    window.__own = {};
    window.abilityOwned = k => !!__own[k]; window.abilityAvailable = k => !!__own[k];
    window.grantAbility = k => { const fresh = !__own[k]; __own[k] = true; if (k !== 'airJump') S.relics = { ...S.relics, [k]: true }; return fresh; };
    await showSelect(); S.tutorialDone = true; FOES.off = true; S.transformMode = 'manual'; pickJob(job); startGame();
    window.T = {
      now: 0, freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
      step(n = 1, dt = 1000 / 60) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(T.now += dt, dt); } },
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; s.quest.routeForget(); },
      give(...keys) { for (const k of keys) grantAbility(k, 'test'); AIR_JUMP.trial = !!__own.airJump; },
      /* 往一個方向走（或飛）n 格 */
      go(axis, n, dt) { BattleInput.axisX = axis; T.step(n, dt); BattleInput.axisX = 0; },
      rest() { const s = battleScene; if (s.form !== '人') s.revertForm('toggle'); s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.lastTransformAt = -1e9; T.step(30); },
      form(f, mana = 100) { const s = battleScene; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.lastTransformAt = -1e9; s.mana = mana; s.transform(f); return s.form; },
      hurt() { const s = battleScene; s.invulnUntil = 0; s.hurtHero(4, s.hero.x + 60); },
      at() { const s = battleScene, q = s.quest; return { x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), form: s.form, done: !!q.route?.done, room: q.key, mana: Math.round(s.mana) }; },
      say() { return $('tutorialMsg').textContent; },
    };
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => startQuest('pro-01')); await inRoom(page, 'bridge');
  await page.evaluate(() => { const proto = Object.getPrototypeOf(battleScene), air = proto.airJump; proto.airJump = function (...a) { air.apply(this, a); this.quest?.onAirJump?.(); }; });
  await page.evaluate(() => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))));
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
const run = (page, fn, arg) => page.evaluate(fn, arg);

/* 四種障礙的測試房。長的爬行道（long）比狼點一下衝的距離長，用來測中途停下 */
const KINDS = {
  crawl: { key: 'wolf', fromX: 800, toX: 950 },
  long: { kind: 'crawl', key: 'wolf', fromX: 800, toX: 1400 },
  mist: { key: 'mist', fromX: 800, toX: 960 },
  gap: { kind: 'mist', key: 'mist', fromX: 800, toX: 960, top: 380 },
  fly: { key: 'bat', fromX: 900, toX: 1080, top: 230 },
  doubleJump: { key: 'airJump', fromX: 900, toX: 1100, top: 245 },
};
async function lab(page, name, { platforms, extra = {}, at = 'back' } = {}) {
  await run(page, ([name, spec, platforms, extra, at]) => {
    T.wake();
    const pro = Castle.zone('pro-01');
    if (!pro.rooms.lab) Castle.registerRoom('pro-01', 'lab', { name: '測試房', grid: { x: -8, y: 4, w: 1, h: 1 } });
    const kind = spec.kind || name, high = kind === 'fly' || kind === 'doubleJump';
    ZONES.rooms.lab = {
      name: '測試房', width: 1900, bg: 'z-bg-court', gaps: [], platforms: platforms || (high ? [{ x1: spec.fromX, x2: spec.toX, top: spec.top }] : []),
      intro: '測試房', goal: '目標：測試', hints: [], abilityRoute: { id: 'lab-' + name, kind, ...spec }, ...extra,
      things: [
        { type: 'door', id: 'back', x: 90, to: 'court', at: 'toBridge', label: '回前庭' },
        ...(high ? [{ type: 'door', id: 'high', x: (spec.fromX + spec.toX) / 2, base: spec.top, to: 'court', at: 'toBridge', label: '高台的門', needRoute: 'lab-' + name }] : []),
      ],
    };
    if (battleScene.quest) battleScene.quest.old = true;
    Zones.enter('lab', at);
  }, [name, KINDS[name], platforms, extra, at]);
  await page.waitForFunction(() => battleScene?.quest?.key === 'lab' && !battleScene.quest.old);
  await inRoom(page, 'lab'); await run(page, () => { T.freeze(); T.step(20); });
}

test('crawl：沒能力、錯能力都擋在前面；狼鑽過才算，回程不用能力', { timeout: 150000 }, async t => {
  const page = await open(t); await lab(page, 'crawl');
  let r = await run(page, () => { T.put(700); T.go(1, 90); return { ...T.at(), say: T.say() }; });
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r));
  assert.match(r.say, /還沒有「疾行獸印」/);
  assert.equal(await run(page, () => T.form('狼')), '人', '沒拿到能力不能變身');
  /* 錯能力：蝠飛、霧飄都過不去 */
  for (const f of ['蝙蝠', '霧']) {
    r = await run(page, f => { T.give('bat', 'mist'); T.put(700); if (T.form(f) !== f) return { form: 'x' }; T.go(1, 90); const at = T.at(); T.rest(); return at; }, f);
    assert.ok(r.x < 800 && r.form === f && !r.done, f + JSON.stringify(r));
  }
  /* 拿到能力但沒做動作：人照樣擋著（打完沒拿＝上面那一段；拿了沒做也一樣） */
  r = await run(page, () => { T.give('wolf'); T.put(700); T.go(1, 90); return T.at(); });
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r));
  /* 狼點一下就鑽過去（不耗魔：魔力 0 也行） */
  r = await run(page, () => { T.put(720); battleScene.face = 1; S.transformMode = 'auto'; const f = T.form('狼', 0); T.step(120); S.transformMode = 'manual'; return { f, ...T.at() }; });
  assert.deepEqual([r.form, r.done, r.x > 950], ['人', true, true], JSON.stringify(r));
  /* 回程：人走回去不擋 */
  r = await run(page, () => { T.go(-1, 200); return T.at(); });
  assert.ok(r.x < 800, JSON.stringify(r));
  /* 做完之後人形照常走過去 */
  r = await run(page, () => { T.go(1, 200); return T.at(); });
  assert.ok(r.x > 950, JSON.stringify(r));
});

test('crawl：中途停下、受擊、能力被放回、重置、倒下、離房再回，都退回入口這一側或清掉紀錄', { timeout: 200000 }, async t => {
  const page = await open(t); await lab(page, 'long'); await run(page, () => T.give('wolf'));
  /* 點一下衝的距離不夠長：停在半路 → 退回入口 */
  let r = await run(page, () => { T.put(730); battleScene.face = 1; S.transformMode = 'auto'; T.form('狼'); T.step(150); S.transformMode = 'manual'; return { ...T.at(), say: T.say() }; });
  assert.ok(r.x < 800 && r.form === '人' && !r.done, JSON.stringify(r));
  assert.match(r.say, /停在半路/);
  /* 中途受擊 */
  r = await run(page, () => { T.rest(); T.put(740); T.form('狼'); T.go(1, 20); const mid = T.at(); T.hurt(); T.step(20); return { mid, ...T.at() }; });
  assert.ok(r.mid.x > 800 && r.mid.x < 1400, JSON.stringify(r));
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r));
  /* 中途被收回能力 */
  r = await run(page, () => { T.step(120); T.rest(); T.put(740); T.form('狼'); T.go(1, 20); const mid = T.at(); __own.wolf = false; battleScene.quest.onAbilityReturned('wolf'); T.step(20); return { mid, ...T.at() }; });
  assert.ok(r.mid.x > 800 && r.x < 800 && r.form === '人' && !r.done, JSON.stringify(r));
  await run(page, () => T.give('wolf'));
  /* 做完 → 重置後清掉 */
  await lab(page, 'crawl');
  const pass = () => run(page, () => { T.rest(); T.put(720); battleScene.face = 1; T.form('狼'); T.go(1, 60); T.rest(); return T.at(); });
  r = await pass(); assert.equal(r.done, true, JSON.stringify(r));
  assert.equal(await run(page, () => { const q = battleScene.quest; q.resetRoute(); T.step(10); return T.at().done; }), false);
  /* 做完 → 倒下：回門口、紀錄清掉、前面照擋 */
  r = await pass(); assert.equal(r.done, true);
  await run(page, () => { delete Castle.world().savepoint; /* v96 解謎房一進門就記住復活點；這裡驗的是還沒有存檔點時回本房入口 */ T.wake(); T.put(600); battleScene.hp = 1; T.hurt(); });
  await page.waitForFunction(() => !battleScene.dead && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  r = await run(page, () => { T.freeze(); return T.at(); });
  assert.ok(!r.done && r.x < 800 && r.room === 'lab', JSON.stringify(r));
  /* 做完 → 離房再回 */
  r = await pass(); assert.equal(r.done, true);
  await lab(page, 'crawl');
  r = await run(page, () => { T.put(700); T.go(1, 90); return T.at(); });
  assert.ok(!r.done && r.x < 800, JSON.stringify(r));
  /* 做完 → 能力被放回：紀錄清掉 */
  r = await pass(); assert.equal(r.done, true);
  assert.equal(await run(page, () => { __own.wolf = false; battleScene.quest.onAbilityReturned('wolf'); return T.at().done; }), false);
});

test('crawl：掉幀與狼極速不漏判', { timeout: 150000 }, async t => {
  const page = await open(t);
  for (const dt of [1000 / 60, 1000 / 20, 100, 200]) {
    await lab(page, 'long');
    /* 按住衝刺：越衝越快，一格可以跨很遠 */
    const r = await run(page, dt => {
      T.give('wolf'); T.put(250); battleScene.face = 1; S.transformMode = 'auto'; battleScene.mana = 100; BattleInput.wolf = true; BattleInput.axisX = 1;
      T.form('狼'); for (let i = 0; i < 400 && !battleScene.quest.route.done; i++) T.step(1, dt);
      BattleInput.wolf = false; BattleInput.axisX = 0; T.step(90); S.transformMode = 'manual'; return T.at();
    }, dt);
    assert.equal(r.done, true, dt + ' ' + JSON.stringify(r));
  }
});

test('mist：沒能力、沒魔、中途沒魔都過不去；飄過才算；有高度缺口要飄得夠高', { timeout: 200000 }, async t => {
  const page = await open(t); await lab(page, 'mist');
  let r = await run(page, () => { T.put(700); T.go(1, 90); return { ...T.at(), say: T.say() }; });
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r)); assert.match(r.say, /還沒有「透明薄紗」/);
  /* 錯能力：狼衝撞在前面 */
  r = await run(page, () => { T.give('wolf'); T.put(700); battleScene.face = 1; T.form('狼'); T.go(1, 90); const at = T.at(); T.rest(); return at; });
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r));
  /* 沒魔：變不了；旁邊的回魔光補到 60 */
  r = await run(page, () => { T.give('mist'); T.put(520); const f = T.form('霧', 0); const before = T.at(); T.put(730); T.step(5); return { f, before, after: T.at() }; });
  assert.equal(r.f, '人'); assert.ok(r.before.mana < 15 && r.after.mana >= 60, JSON.stringify(r));
  /* 中途沒魔：退回入口 */
  r = await run(page, () => { T.put(760); T.form('霧', 16); T.go(1, 120); return { ...T.at(), say: T.say() }; });
  assert.ok(r.x < 800 && r.form === '人' && !r.done, JSON.stringify(r));
  /* 中途自己變回人形、中途受擊 */
  for (const how of ['toggle', 'hurt']) {
    r = await run(page, how => {
      T.step(90); T.rest(); T.put(760); T.form('霧');
      for (let i = 0; i < 90 && battleScene.hero.x < 860; i++) T.go(1, 1);
      const mid = T.at();
      if (how === 'hurt') { T.hurt(); T.step(30); if (battleScene.form === '霧') T.rest(); } else battleScene.revertForm('toggle');
      T.step(30); return { mid, ...T.at() };
    }, how);
    assert.ok(r.mid.x > 800 && r.x < 800 && !r.done, how + JSON.stringify(r));
  }
  /* 飄過才算，回程不用能力 */
  r = await run(page, () => { T.step(90); T.rest(); T.put(740); T.form('霧'); T.go(1, 150); T.rest(); return T.at(); });
  assert.ok(r.done && r.x > 960, JSON.stringify(r));
  r = await run(page, () => { T.go(-1, 200); return T.at(); });
  assert.ok(r.x < 800, JSON.stringify(r));
  /* 有高度缺口：貼地飄不過，升起來才過得去 */
  await lab(page, 'gap');
  r = await run(page, () => { T.put(700); T.form('霧'); BattleInput.axisY = 1; T.go(1, 90); BattleInput.axisY = 0; const low = T.at(); T.rest(); return low; });
  assert.ok(r.x < 800 && !r.done, JSON.stringify(r));
  r = await run(page, () => { T.put(700); T.form('霧'); BattleInput.axisY = -1; T.step(45); BattleInput.axisY = 0; T.go(1, 180); const at = T.at(); T.rest(); return at; });
  assert.ok(r.done && r.x > 960, JSON.stringify(r));
});

test('fly：蝠飛到羽翼記號才算；站上去、霧、二段跳都不開門；先記完成，變回人形就能進', { timeout: 200000 }, async t => {
  const page = await open(t); await lab(page, 'fly');
  /* 直接站上高台（沒做動作）：門不開 */
  let r = await run(page, () => { T.put(990, 230); T.step(10); const q = battleScene.quest, d = q.thing('high'); d.use(); T.step(10); return { mark: d.mark(), say: T.say(), ...T.at() }; });
  assert.deepEqual([r.mark, r.done, r.room], ['shut', false, 'lab'], JSON.stringify(r));
  assert.match(r.say, /還沒有「天空羽翼」/);
  /* 二段跳、霧都不算 */
  r = await run(page, () => {
    T.give('airJump', 'mist'); T.put(840); T.step(20);
    const jump = () => { BattleInput.jumpTap = true; BattleInput.jump = true; };
    jump(); T.go(1, 18); BattleInput.jump = false; T.step(2); jump(); T.go(1, 40); BattleInput.jump = false; T.step(60);
    const dj = T.at(); T.put(850); T.form('霧'); BattleInput.axisY = -1; T.go(1, 90); BattleInput.axisY = 0; const mist = T.at(); T.rest(); return { dj, mist };
  });
  assert.deepEqual([r.dj.done, r.mist.done], [false, false], JSON.stringify(r));
  /* 沒魔：變不了蝠 */
  assert.equal(await run(page, () => { T.give('bat'); return T.form('蝙蝠', 0); }), '人');
  /* 中途沒魔：掉回地面，沒完成 */
  r = await run(page, () => { T.put(850); T.form('蝙蝠', 11); BattleInput.axisY = -1; T.go(1, 120); BattleInput.axisY = 0; T.step(60); return T.at(); });
  assert.ok(!r.done && r.form === '人', JSON.stringify(r));
  /* 飛到記號：完成；飛行中按上不進門，變回人形就進得去 */
  r = await run(page, () => { T.rest(); T.put(850); T.form('蝙蝠'); BattleInput.axisY = -1; T.step(60); BattleInput.axisY = 0; T.go(1, 30); return T.at(); });
  assert.ok(r.done, JSON.stringify(r));
  await run(page, () => { T.rest(); T.put(990, 230); T.step(10); T.wake(); battleScene.quest.thing('high').use(); });
  await inRoom(page, 'court');
});

test('fly：狼速與掉幀一格跨過整段也算（前後座標判定）', { timeout: 150000 }, async t => {
  const page = await open(t); await lab(page, 'fly');
  const r = await run(page, () => {
    T.give('bat'); T.put(850); T.form('蝙蝠'); T.step(2);
    const s = battleScene, q = s.quest; s.hero.setPosition(850, 200); s.syncHeroBody(); q.routeForget(); q.routeStep(); /* 先記下起點 */
    s.hero.setPosition(1200, 180); s.syncHeroBody(); q.routeStep(); return T.at();
  });
  assert.equal(r.done, true, JSON.stringify(r));
});

test('doubleJump：單跳上不去、沒靴子不算；真的二段跳並落台才算', { timeout: 200000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async t => {
    const page = await open(t, { job }); await lab(page, 'doubleJump');
    const leap = double => run(page, double => {
      T.put(840); T.step(30);
      const press = () => { BattleInput.jumpTap = true; BattleInput.jump = true; };
      let used = false; press();
      for (let i = 0; i < 110; i++) {
        const h = battleScene.hero, b = h.body;
        if (double && !used && i > 6 && b.velocity.y > -60) { BattleInput.jumpTap = true; used = true; } /* 一直按著：第二段才跳得滿 */
        BattleInput.axisX = h.x < 980 && b.bottom < 250 || h.x < 870 ? 1 : h.x < 960 && b.bottom < 300 ? 1 : 0;
        T.step();
      }
      BattleInput.axisX = 0; BattleInput.jump = false; T.step(40); return T.at();
    }, double);
    let r = await leap(true);
    assert.ok(!r.done && r.y === 470, '沒靴子：' + JSON.stringify(r));
    await run(page, () => T.give('airJump'));
    r = await leap(false); assert.ok(!r.done && r.y === 470, '只跳一次：' + JSON.stringify(r));
    r = await leap(true); assert.ok(r.done && r.y === 245, '二段跳落台：' + JSON.stringify(r));
    /* 能力被放回 → 紀錄清掉、退回地面 */
    r = await run(page, () => { __own.airJump = false; battleScene.quest.onAbilityReturned('airJump'); T.step(10); return T.at(); });
    assert.ok(!r.done && r.y === 470 && r.x < 900, JSON.stringify(r));
  });
});

test('讀檔、重生落在能力牆裡或高台出口：改落安全入口', { timeout: 150000 }, async t => {
  const page = await open(t);
  /* 用房間的入口鍵模擬：落點在牆裡 */
  const land = async (name, at) => {
    await lab(page, name, { extra: { abilityRoute: { id: 'lab-' + name, kind: name, ...KINDS[name] } }, at });
    return run(page, () => T.at());
  };
  await lab(page, 'crawl');
  let r = await run(page, () => { T.wake(); battleScene.quest.old = true; return Castle.openings('lab').length; });
  await run(page, () => { ZONES.rooms.lab.things.push({ type: 'door', id: 'inwall', x: 880, to: 'court', label: '牆裡' }, { type: 'door', id: 'onhigh', x: 990, base: 230, to: 'court', label: '高台' }); });
  await run(page, () => { Zones.enter('lab', 'inwall'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'lab' && !battleScene.quest.old); await inRoom(page, 'lab');
  r = await run(page, () => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
  assert.ok(r[0] < 800 && r[1] === 470, JSON.stringify(r));
  await run(page, () => {
    ZONES.rooms.lab.abilityRoute = { id: 'lab-fly', kind: 'fly', key: 'bat', fromX: 900, toX: 1080, top: 230 };
    ZONES.rooms.lab.platforms = [{ x1: 900, x2: 1080, top: 230 }];
    battleScene.quest.old = true; Zones.enter('lab', 'onhigh');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'lab' && !battleScene.quest.old); await inRoom(page, 'lab');
  r = await run(page, () => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
  assert.ok(r[0] < 900 && r[1] === 470, JSON.stringify(r));
});
