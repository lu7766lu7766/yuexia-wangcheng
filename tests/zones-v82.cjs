/* v82 城門解謎版：分區房間、存檔、機關、石門、會載人的平台（開關關著時城門照舊） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, { job = 'builder', on = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([j, on]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; ZONES.on = on; CASTLE.on = on; /* 關掉＝整套退回舊版（城堡大地圖要靠分區房） */
    await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(j); startGame();
    /* 停掉時鐘自己一幀一幀走：結果不受機器快慢影響 */
    window.T = {
      now: 0, freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
      step(n = 1, dt = 1000 / 60) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(T.now += dt, dt); } }, /* 停格靠真實時間解除，這裡直接解 */
      /* 不用 body.reset：它到下一幀前腳底高度是錯的 */
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; },
    };
  }, [job, on]);
  /* v84：大地圖開著沒有舊長廊，開場在主幹底層大廳 */
  await page.waitForFunction(on => (on ? battleScene?.quest?.key === 'trunk-hall' : battleScene?.mode === 'explore') && battleScene.hero?.body?.blocked.down && !enteringExplore, on, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
const inRest = page => page.waitForFunction(() => battleScene?.quest?.key === 'court-rest' && !battleScene.quest.busy && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
const forms = page => page.evaluate(() => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))));
/* v97 前庭的歇腳口是井：走過去不會掉，在口子上跳一下才落進去 */
async function fallToRest(page) {
  await page.evaluate(() => T.put(1640));
  await page.waitForFunction(() => !battleScene.quest.busy && battleScene.hero.body.blocked.down); /* 剛進房站穩了才按，不然按鍵會被吃掉 */
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1745); await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.x) < 5);
  await page.keyboard.press('Space', { delay: 120 }); await inRest(page);
}
/* v96 解謎房一進門就記住復活點；這幾條驗的是「還沒有存檔點」的規則，先拿掉 */
async function start(page) { await page.evaluate(() => startQuest('pro-01')); await inRoom(page, 'bridge'); await page.evaluate(() => { const w = Castle.world(); delete w.savepoint; delete w.lamps; syncClass(); }); }
async function jump(page, key, at) { await page.evaluate(([k, at]) => Zones.enter(k, at), [key, at]); await inRoom(page, key); }
/* v84 走過房間邊緣換房：按著方向鍵走到下一間 */
/* 回傳換房那一幀的站位（之後放開方向鍵前還會多走幾步，機器忙的時候更多，不能拿來量落點） */
async function edge(page, arrow, to) { await page.keyboard.down(arrow); const at = await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero.x, to, { polling: 'raf' }); await page.keyboard.up(arrow); await inRoom(page, to); return at.jsonValue(); }
/* 站到某樣東西前面按上 */
async function up(page, x) {
  await page.evaluate(x => T.put(x), x); await page.waitForFunction(x => { const n = battleScene.quest.near(); return battleScene.heroMark?.kind && n && Math.abs(n.x - x) <= (n.r ?? 80); }, x);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(80); await page.keyboard.up('ArrowUp');
}
/* 測試房：正式房間還沒有石門、升降平台，用同一套元件組一間 */
async function lab(page, extra = {}, more = [], at = 'back') {
  await page.evaluate(([extra, more]) => {
    if (typeof Castle !== 'undefined') {
      const pro = Castle.zone('pro-01');
      if (pro) {
        if (!pro.rooms.lab) Castle.registerRoom('pro-01', 'lab', { name: '測試房', grid: { x: -8, y: 4, w: 1, h: 1 } });
        if (!pro.solved.includes('labdoor')) pro.solved.push('labdoor');
      }
    }
    ZONES.rooms.lab = {
      name: '測試房', width: 1900, bg: 'z-bg-court', gaps: [], platforms: [], intro: '測試房', goal: '目標：測試', hints: [], ...extra,
      things: [
        { type: 'door', id: 'back', x: 90, to: 'court', at: 'toBridge', label: '回前庭' },
        { type: 'switch', id: 'sw', x: 500, states: 3 },
        { type: 'stone', id: 'stone', x: 900, flag: 'labdoor' },
        { type: 'lever', id: 'lever', x: 1010, flag: 'labdoor' },
        { type: 'lift', id: 'lift', x1: 1200, x2: 1440, low: GROUND_Y, high: 345, speed: 90 },
        ...more,
      ],
    };
  }, [extra, more]);
  await jump(page, 'lab', at);
}
/* 右邊蓋一座中台，台上台下各一些東西 */
const BALCONY = { platforms: [{ x1: 1550, x2: 1850, top: 345 }] };
const UPSTAIRS = [
  { type: 'switch', id: 'hi', x: 1640, base: 345 }, { type: 'switch', id: 'lo', x: 1760 },
  { type: 'door', id: 'attic', x: 1700, base: 345, to: 'court', at: 'toBridge', label: '樓上的門' },
];

test('開關關著：城門照舊，不建分區、不存 world、不載分區圖', { timeout: 90000 }, async t => {
  const page = await open(t, { on: false });
  await page.evaluate(() => startQuest('pro-01')); await page.waitForFunction(() => battleScene?.quest?.phase === 'explore' && battleScene.hero?.body?.blocked.down);
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.constructor.name, battleScene.cfg.zone, battleScene.worldW, 'world' in S.quest['pro-01'],
    battleScene.textures.getTextureKeys().filter(k => k.startsWith('z-')).length]), ['QuestRoom', undefined, 2330, false, 0]);
});

test('吊橋外：掉下缺口救回不扣血；強風擋住狼衝與蝙蝠；木桶放下吊橋後走得過去；切房往返位置、血魔都帶著', { timeout: 150000 }, async t => {
  const page = await open(t); await start(page);
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.phase, Math.round(battleScene.hero.x), battleScene.quest.goal()]), ['puzzle', 90, '目標：把吊橋放下來']);
  /* 直接走進缺口 */
  await page.evaluate(() => { T.put(890); battleScene.hp = 77; });
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => /掉下去了/.test($('tutorialMsg').textContent), null, { timeout: 8000 }); await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.x < 930);
  assert.deepEqual(await page.evaluate(() => [battleScene.hp, questState('pro-01').lose]), [77, 0]);
  /* 變身飛不過去 */
  await forms(page);
  const far = await page.evaluate(() => {
    const s = battleScene, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; T.freeze();
    for (const form of ['蝙蝠', '霧', '狼']) {
      T.put(870); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.transform(form); if (s.form !== form) throw new Error('沒變成' + form);
      let max = 0; BattleInput.axisX = 1; for (let i = 0; i < 150; i++) { s.mana = 100; T.step(); max = Math.max(max, s.hero.x); }
      BattleInput.axisX = 0; out[form] = max; if (s.form !== '人') s.revertForm('toggle'); T.step(60);
    }
    T.wake(); return out;
  });
  for (const [form, x] of Object.entries(far)) assert.ok(x < 1080, form + ' 到了 ' + x);
  /* 敲木桶 */
  await page.evaluate(() => T.put(790)); await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  await page.evaluate(() => { battleScene.face = 1; }); await page.keyboard.press('z');
  await page.waitForFunction(() => battleScene.quest.done('bridge') && battleScene.quest.floors?.length, null, { timeout: 8000 });
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.phase, battleScene.quest.goal(), zoneWorld('pro-01').log.bridge.tries >= 1]), ['explore', '目標：走過吊橋，進城門', true]);
  await page.evaluate(() => { battleScene.hp = 61; battleScene.mana = 33; T.put(890); });
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1510, null, { timeout: 15000 }); await page.keyboard.up('ArrowRight');
  assert.equal(await page.evaluate(() => Math.abs(battleScene.hero.body.bottom - GROUND_Y) < 2), true, '走在橋面上');
  const landed = await edge(page, 'ArrowRight', 'rampart'); /* v94 吊橋右邊是城外棧道 */
  assert.ok(landed >= 79 && landed <= 96, '落在吊橋側入口 ' + landed);
  assert.deepEqual(await page.evaluate(() => [battleScene.hp, Math.floor(battleScene.mana) >= 33, zoneWorld('pro-01').here, zoneWorld('pro-01').safe, zoneWorld('pro-01').seen]),
    [61, true, 'rampart', 'to-bridge', ['bridge', 'rampart']]);
  const back = await edge(page, 'ArrowLeft', 'bridge');
  assert.ok(back <= 1527 && back >= 1510, '落在棧道側入口 ' + back);
  assert.deepEqual(await page.evaluate(() => [battleScene.hp, battleScene.quest.done('bridge'), battleScene.grounds.length]), [61, true, 3], '橋一直是放下的');
  /* 大地圖沒有長廊：「返回」就是留在目前的房間 */
  await edge(page, 'ArrowRight', 'rampart'); await page.evaluate(() => { battleScene.quest.old = true; leaveQuest(); });
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old && battleScene.quest.key === 'rampart' && battleScene.hero?.body?.blocked.down);
  assert.ok(await page.evaluate(() => battleScene.hero.x >= 79 && battleScene.hero.x <= 120));
  /* 走到主幹再從地圖回城門：分區圖釋放、停在上次的房間 */
  await jump(page, 'trunk-hall', '');
  /* 底層大廳自己有通往別區的路口，霧牆圖是它要用的（z-cm-fogblob 由那張畫出來） */
  assert.deepEqual(await page.evaluate(() => { const mine = [...CastleMap.roomArt('trunk-hall').map(a => a[0]), 'z-cm-fogblob'];
    return battleScene.textures.getTextureKeys().filter(k => k.startsWith('z-') && !k.startsWith('z-cv-') && !mine.includes(k)); }), [], '離開城門就釋放分區圖');
  await page.evaluate(() => startQuest('pro-01')); await inRoom(page, 'rampart');
  assert.equal(await page.evaluate(() => Math.round(battleScene.hero.x)), 120);
});

for (const job of ['builder', 'mechanic', 'appraiser']) test('吊橋：' + job + ' 不變身、不二段跳就解得開', { timeout: 90000 }, async t => {
  const page = await open(t, { job }); await start(page);
  if (job === 'appraiser') { /* 法師也可以隔著缺口直接打拉桿 */
    await page.evaluate(() => { T.put(916); battleScene.face = 1; }); await page.waitForFunction(() => battleScene.hero.body.blocked.down);
    await page.keyboard.press('z'); await page.waitForFunction(() => battleScene.quest.done('bridge'), null, { timeout: 8000 });
    return;
  }
  await up(page, 842); await page.waitForFunction(() => battleScene.quest.done('bridge'), null, { timeout: 8000 });
});

test('提示三段：暫停與對話不計時；一句話 → 發金光 → 示範，示範不會替你解開', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest, out = []; T.freeze();
    const see = () => [q.hint, q.glow.visible, q.done('bridge')];
    q.idle = 0; T.step(120); out.push(q.idle > 1500 && q.idle < 2500);
    s.scene.pause(); const a = q.idle; T.step(120); s.scene.resume(); T.step(); out.push(q.idle - a < 100);
    q.say0(''); QuestUi.say('npc', ['…'], null, { talk: { npc: '守門人' }, scene: { bossFace: 'assets/hd72/face-keeper.webp' }, art: 'assets/hd82/' }); const b = q.idle; T.step(120); out.push(q.idle === b); QuestUi.close();
    q.idle = 39000; T.step(); out.push(see()); T.step(90); out.push(see());
    q.idle = 80100; T.step(); out.push(see());
    q.idle = 120100; T.step(400); out.push(see(), zoneWorld('pro-01').log.bridge.hints);
    T.wake(); return out;
  });
  assert.deepEqual(r, [true, true, true, [0, false, false], [1, false, false], [2, true, false], [3, true, false], 3]);
});

test('前庭：普通跳躍拿得到寶箱；還沒開的路、三道鎖、歇腳間往返與轉職都回到原地', { timeout: 150000 }, async t => {
  const page = await open(t); await start(page); await jump(page, 'court', 'toBridge');
  /* v93：只有井口要按（驚嘆號）；鐘樓、城樓改用跳台與升降籠走過去，地面不出符號。城門要三把鑰匙 */
  await page.evaluate(() => T.put(545)); await page.waitForFunction(() => battleScene.heroMark.kind === 'new');
  for (const x of [190, 1325]) { await page.evaluate(x => T.put(x), x); await page.waitForTimeout(500); assert.equal(await page.evaluate(() => battleScene.heroMark.kind || null), null, x + ' 一般通路不出驚嘆號'); }
  for (const [x, text] of [[965, /還差「水滴」「月亮」「鐘」/]]) {
    await up(page, x); assert.match(await page.evaluate(() => $('tutorialMsg').textContent), text);
    assert.equal(await page.evaluate(() => battleScene.heroMark.kind), 'shut');
  }
  await page.evaluate(() => T.put(1525)); await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  assert.equal(await page.evaluate(() => battleScene.quest.near()), null, '在地面按不到台上的寶箱');
  await page.keyboard.down('Space'); await page.waitForTimeout(600); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 345) < 3);
  const shards = await page.evaluate(() => S.moonShards);
  await page.keyboard.press('ArrowUp'); await page.waitForFunction(() => zoneWorld('pro-01').chests.length);
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => [S.moonShards, zoneWorld('pro-01').chests]), [shards + 1, ['court-chest']], '只能拿一次');
  /* 歇腳間 */
  await page.evaluate(() => { battleScene.hp = 45; }); await fallToRest(page);
  assert.equal(await page.evaluate(() => battleScene.hp), 45);
  await page.evaluate(() => { openJobPanel(); pickSwap('mechanic'); swapJob(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court-rest' && !battleScene.quest.busy && battleScene.cfg.jobKey === 'mechanic' && battleScene.hero?.body?.blocked.down);
  await jump(page, 'court', 'rest');
  assert.deepEqual(await page.evaluate(() => [Math.round(battleScene.hero.x), battleScene.cfg.jobKey, zoneWorld('pro-01').chests.length]), [1640, 'mechanic', 1]);
  /* 三把鑰匙到齊：鎖一道道解開 */
  await page.evaluate(() => { for (const k of ['drop', 'moon', 'bell']) battleScene.quest.giveKey(k); });
  assert.equal(await page.evaluate(() => battleScene.quest.goal()), '目標：找三把鑰匙打開城門（3/3）');
  await jump(page, 'court', 'toBridge'); await page.waitForFunction(() => battleScene.quest.done('gate') && battleScene.quest.phase === 'explore', null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.goal(), $('tutorialMsg').textContent]), ['目標：到大門旁的石座拿獸印', '城門打開了！門上的獸印還暗著，化成狼鑽過門前的矮拱。']);
  /* v92 能力要在路上拿：石座拿獸印、化狼鑽過矮拱，目標才指向內門機房 */
  await up(page, 815); await page.waitForFunction(() => relicUnlocked('wolf') && battleScene.quest.phase === 'explore', null, { timeout: 15000 });
  await page.evaluate(async () => { for (const m of battleScene.mobs.getChildren()) m.disableBody(true, true); await battleScene.loadFormArt('wolf'); T.put(815); battleScene.face = 1; battleScene.mana = 100; battleScene.transform('狼'); });
  await page.waitForFunction(() => battleScene.quest.routeDone('court-arch') && battleScene.form === '人');
  assert.equal(await page.evaluate(() => battleScene.quest.goal()), '目標：走進內門機房'); /* v83 城門後先是內門機房 */
});

test('探索倒下：回到進房的門口、血補一半、機關保留、不算敗北', { timeout: 90000 }, async t => {
  const page = await open(t); await start(page); await lab(page, { mobs: [[1650, 'skeleton']] });
  await page.evaluate(() => { const q = battleScene.quest; q.solve('labdoor'); T.put(600); battleScene.invulnUntil = 0; battleScene.hp = 3; battleScene.hurtHero(20, 700); });
  assert.equal(await page.evaluate(() => battleScene.dead), true, '探索時會受傷');
  await page.waitForFunction(() => !battleScene.dead && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => [battleScene.hp === Math.ceil(battleScene.maxhp / 2), Math.round(battleScene.hero.x), questState('pro-01').lose, battleScene.quest.done('labdoor'), battleScene.quest.key]),
    [true, 90, 0, true, 'lab']);
});

test('機關：一次揮擊只算一次、0.45 秒內不重複；大絕、迴旋回程、附傷、太遠都不算；右上角重置轉回原位', { timeout: 150000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async t => {
    const page = await open(t, { job }); await start(page); await lab(page, { solve: 'labsolve' }); await forms(page);
    const r = await page.evaluate(() => {
      const s = battleScene, q = s.quest, sw = q.thing('sw'), out = {}; T.freeze();
      const rest = () => { T.step(150); T.put(440); T.step(30); s.face = 1; s.mana = 100; };
      rest(); s.attack(1); T.step(60); out.once = sw.count;
      rest(); const c0 = sw.count; for (let i = 0; i < 60; i++) { s.attack(1); T.step(1); } out.mash = sw.count - c0; /* 連打一秒 */
      rest(); const c1 = sw.count; s.startMagic(1); T.step(240); out.ult = [sw.count - c1, s.mana < 100];
      rest(); const c2 = sw.count; for (const hit of [{ spell: true }, { quake: true, spell: true }, { impact: 'throwBack' }, { impact: 'proc' }]) { s.atkSeq++; q.strike(hit, () => true); } out.other = sw.count - c2;
      rest(); T.put(250); s.atkSeq++; q.strike({}, t => t === sw); out.far = sw.count - c2;
      rest(); const n = sw.count; q.strike({ seq: 9001 }, t => t === sw); T.step(10); q.strike({ seq: 9002 }, t => t === sw); out.cool = sw.count - n;
      /* 敲到不在原位，下面用重置轉回去 */
      rest(); if (sw.state === 0) { s.attack(1); T.step(60); } out.moved = sw.state !== 0;
      T.wake(); return out;
    });
    assert.equal(r.once, 1); assert.ok(r.mash >= 1 && r.mash <= 3, '連打 ' + r.mash);
    assert.deepEqual([r.ult, r.other, r.far, r.cool, r.moved], [[0, true], 0, 0, 1, true]);
    await page.waitForFunction(() => !battleScene.quest.busy && !battleScene.quest.resetBlock() && battleScene.hero.body.blocked.down);
    await page.evaluate(() => battleScene.quest.doReset());
    await page.waitForFunction(() => battleScene.quest.thing('sw').state === 0);
  });
});

test('石門：衝刺、狼衝、瞬移、擊退、遠程、地裂都過不去；旗標完成才開', { timeout: 150000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async t => {
    const page = await open(t, { job }); await start(page); await lab(page); await forms(page);
    const r = await page.evaluate(() => {
      const s = battleScene, q = s.quest, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; T.freeze();
      const rest = x => { T.step(90); if (s.form !== '人') s.revertForm('toggle'); T.put(x); s.mana = 100; s.hp = s.maxhp; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; T.step(20); s.face = 1; };
      const run = (n, f) => { let max = 0; for (let i = 0; i < n; i++) { f?.(i); T.step(); max = Math.max(max, s.hero.x); } BattleInput.axisX = 0; return max; };
      for (const form of ['狼', '蝙蝠', '霧']) { rest(700); s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); out[form] = run(150, () => { BattleInput.axisX = 1; s.mana = 100; }); }
      rest(780); out.dash = [s.limitDash(600) < 900 - 44 - 780, 0]; s.startDash({ dir: 1, at: s.time.now }); s.kbDashTap = true; out.dash[1] = run(120, i => { if (i < 30) BattleInput.axisX = 1; });
      rest(800); s.startMagic(1); out.ult = run(240);
      rest(830); s.invulnUntil = 0; s.hurtHero(8, 700); out.knock = run(60);
      rest(760); for (let i = 0; i < 3; i++) { s.attack(1); T.step(40); } T.step(90);
      out.ranged = [s.attackBarrier(760, 400, 1, 20), s.quakeSurface(760, GROUND_Y)[1], q.done('labdoor')];
      /* 開門 */
      q.solve('labdoor'); T.step(90); rest(800); out.opened = run(120, () => { BattleInput.axisX = 1; });
      T.wake(); return out;
    });
    for (const k of ['狼', '蝙蝠', '霧', 'ult', 'knock']) assert.ok(r[k] < 900 - 44, k + ' 到了 ' + r[k]);
    assert.equal(r.dash[0], true); assert.ok(r.dash[1] < 900 - 44, 'dash 到了 ' + r.dash[1]);
    assert.deepEqual(r.ranged, [856, 856, false]); assert.ok(r.opened > 960, '開門後走得過 ' + r.opened);
  });
});

test('升降平台：30／60 格與掉幀都黏著上下；起跳、變身、走出邊緣立刻放開', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page); await lab(page); await forms(page);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest, L = q.thing('lift'), out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; T.freeze();
    const off = () => Math.abs(s.hero.body.bottom - L.ledge.top);
    const board = () => { L.go(GROUND_Y); T.step(150); if (s.form !== '人') s.revertForm('toggle'); T.put(1320); T.step(20); };
    const ride = (dt, frames) => { let worst = 0; for (let i = 0; i < frames; i++) { T.step(1, dt); worst = Math.max(worst, off()); } return worst; };
    for (const [name, dt, n] of [['f60', 1000 / 60, 100], ['f30', 1000 / 30, 50], ['drop', 140, 12]]) {
      board(); L.go(345); const a = ride(dt, n), top = s.hero.body.bottom; L.go(GROUND_Y); const b = ride(dt, n);
      out[name] = [a < 1.5, Math.round(top), b < 1.5, Math.round(s.hero.body.bottom), q.rider === L];
    }
    /* 起跳 */
    board(); L.go(345); T.step(40); BattleInput.jump = true; T.step(8); out.jump = [q.rider === null, L.ledge.top - s.hero.body.bottom > 10]; BattleInput.jump = false; T.step(120);
    out.landed = off() < 1.5;
    /* 走出邊緣 */
    board(); L.go(345); T.step(120); BattleInput.axisX = 1; T.step(60); BattleInput.axisX = 0; T.step(60); out.edge = [q.rider === null, s.hero.x > 1440, Math.round(s.hero.body.bottom)];
    /* 變身 */
    board(); L.go(345); T.step(120); s.mana = 100; s.transform('霧'); T.step(1); out.form = q.rider === null && s.form === '霧'; T.step(30); if (s.form !== '人') s.revertForm('toggle');
    T.wake(); return out;
  });
  for (const k of ['f60', 'f30', 'drop']) assert.deepEqual(r[k], [true, 345, true, 470, true], k);
  assert.deepEqual([r.jump, r.landed, r.edge, r.form], [[true, true], true, [true, true, 470], true]);
});

test('存檔：world 進紀錄格、切班、CSV 都留著；髒資料整理掉；舊存檔的待戰資格保留、舊線索不變鑰匙', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page);
  assert.equal(await page.evaluate(() => hasProgress({ ...S, started: false, lit: [], exp: {}, classes: { 112: classState('112') } })), false, '剛進門還不算進度');
  const marks = await page.evaluate(() => {
    const a = progressMark(), auto = autoMarkNow(), w = zoneWorld('pro-01'); w.here = 'court'; w.safe = 'toBridge';
    const b = progressMark(), moved = autoMarkNow() !== auto;
    battleScene.quest.solve('bridge'); battleScene.quest.giveKey('drop', 'water'); zoneWorld('pro-01').chests.push('court-chest'); save();
    return [a === b, moved, progressMark() !== a, classProgress(classState(S.cls))];
  });
  assert.deepEqual(marks, [true, true, true, true]);
  const want = await page.evaluate(() => JSON.stringify(zoneWorld('pro-01')));
  await page.evaluate(() => { saveToSlot(0); });
  const kept = await page.evaluate(() => {
    const cls = S.cls; syncClass(); S.cls = '301'; applyClass('301'); const other = S.quest['pro-01']?.world; S.cls = cls; applyClass(cls); syncClass();
    return [other === undefined, JSON.stringify(zoneWorld('pro-01')), JSON.stringify(readSlots()[0].data.classes[cls].quest['pro-01'].world)];
  });
  assert.deepEqual(kept, [true, want, want]);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportCSV())]);
  const csv = fs.readFileSync(await download.path());
  await page.evaluate(() => Teacher.enter()); /* v82 匯入只給教師 */
  await page.evaluate(() => { S.quest = {}; save(); });
  await page.setInputFiles('#csvFile', { name: 'a.csv', mimeType: 'text/csv', buffer: csv });
  await page.waitForFunction(() => S.quest['pro-01']?.world?.keys?.length === 1);
  assert.equal(await page.evaluate(() => JSON.stringify(S.quest['pro-01'].world)), want);
  assert.deepEqual(await page.evaluate(() => validQuest({ 'pro-01': { world: { here: '<b>', keys: ['drop', 'drop', 'gold'], solved: 'x', seen: ['court', 5], log: { bridge: { tries: -1, hints: 2, first: 'y' }, '!!': {} } } } })['pro-01'].world),
    { here: '', safe: '', solved: [], keys: ['drop'], chests: [], short: [], seen: ['court'], log: { bridge: { tries: 0, hints: 2 } } });
  /* 舊存檔：答對還沒打贏的，城門算開著；舊線索不換成鑰匙 */
  await page.evaluate(() => { delete S.castle; S.quest = validQuest({ 'pro-01': { talk: true, found: ['clock'], pass: true, lose: 2 } }); S.lit = ['pro-01']; save(); ZONES.on = true; Zones.enter('court', 'toBridge'); });
  await inRoom(page, 'court');
  assert.deepEqual(await page.evaluate(() => [zoneWorld('pro-01').keys, battleScene.quest.thing('gate').opened(), questState('pro-01').pass, questState('pro-01').lose, S.lit]), [[], true, true, 2, ['pro-01']]);
});

/* ===== Neon 驗收後補的 ===== */
test('上下層：地面按不到、敲不到中台上的機關，中台上也碰不到地面的', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page); await lab(page, BALCONY, UPSTAIRS);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest, hi = q.thing('hi'), lo = q.thing('lo'), out = {}; T.freeze();
    const at = (x, y) => { T.step(150); T.put(x, y); T.step(30); s.face = 1; };
    const swing = sw => { const n = sw.count; s.attack(1); T.step(60); return sw.count - n; };
    at(1640, 470); out.belowNear = q.near()?.id || null; at(1590, 470); out.belowHit = swing(hi);
    at(1640, 345); out.upNear = q.near()?.id; at(1590, 345); out.upHit = swing(hi);
    at(1790, 345); out.upOverLo = q.near()?.id || null; at(1720, 345); out.upHitLo = swing(lo);
    at(1760, 470); out.downNear = q.near()?.id;
    /* 就算碰撞框蓋得到（跳斬、往上揮），隔層也不算 */
    at(1600, 470); s.atkSeq++; const n = hi.count; q.strike({}, t => t === hi); out.forced = hi.count - n;
    T.wake(); return out;
  });
  assert.deepEqual(r, { belowNear: null, belowHit: 0, upNear: 'hi', upHit: 1, upOverLo: null, upHitLo: 0, downNear: 'lo', forced: 0 });
});

test('演出、對話、切房時站定：走不動、跳不了、一鍵變身收掉；三把鑰匙進前庭鏡頭帶到城門再回來', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page); await jump(page, 'court', 'toBridge');
  await page.waitForTimeout(700); /* index.html 另外有一支定時同步上方列 */
  assert.equal(await page.evaluate(() => $('hudClues').textContent), '鑰匙 0/3', '上方列不寫線索');
  const talk = await page.evaluate(() => {
    const s = battleScene, q = s.quest; T.freeze(); T.put(600); T.step(20); q.say('守門人', 'assets/hd72/face-keeper.webp', ['…']);
    const x = s.hero.x; BattleInput.axisX = 1; BattleInput.jump = true; T.step(40);
    const out = [q.rooted, Math.abs(s.hero.x - x) < 2, s.hero.body.blocked.down]; BattleInput.axisX = 0; BattleInput.jump = false; QuestUi.close();
    /* 切房：一鍵狼衝中按上，淡出時不能繼續衝 */
    S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'auto'; T.step(30); s.mana = 100; s.transform('狼'); T.step(2);
    q.go('bridge', 'toCourt'); out.push(s.autoForm === null, s.form); const x2 = s.hero.x; BattleInput.axisX = 1; T.step(5); out.push(Math.abs(s.hero.x - x2) < 2); BattleInput.axisX = 0;
    T.wake(); return out;
  });
  assert.deepEqual(talk, [true, true, true, true, '人', true]);
  await inRoom(page, 'bridge');
  await page.evaluate(() => { for (const k of ['drop', 'moon', 'bell']) battleScene.quest.giveKey(k); Zones.enter('court', 'tower'); }); /* 從右半邊進房，看得出鏡頭去了城門又回來 */
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.hero?.body?.blocked.down);
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.phase, battleScene.quest.rooted]), ['scene', true], '一進門就鎖住');
  await page.waitForFunction(() => battleScene.cameras.main.scrollX < 600, null, { timeout: 8000 });
  await page.waitForFunction(() => battleScene.quest.done('gate') && battleScene.quest.phase === 'explore' && battleScene.cameras.main.scrollX > 700, null, { timeout: 12000 });
});

test('斷崖：缺口上方二段跳不被吃掉、掉進坑不能橫移鑽回地面、落腳點只記地面', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest; T.freeze();
    T.put(1010, GROUND_Y - 20); s.hero.setVelocityY(400); const soon = s.landingSoon(); s.hero.setVelocity(0, 0);
    T.put(750); T.step(30); $('tutorialMsg').textContent = '';
    T.put(934, GROUND_Y + 18); let climbed = false; BattleInput.axisX = -1;
    for (let i = 0; i < 6; i++) { T.step(); if (s.hero.x < 930 && !/掉下去了/.test($('tutorialMsg').textContent)) climbed = true; }
    BattleInput.axisX = 0; T.step(30);
    const out = { soon, climbed, rescued: /掉下去了/.test($('tutorialMsg').textContent), x: Math.round(s.hero.x) }; T.wake(); return out;
  });
  assert.deepEqual([r.soon, r.climbed, r.rescued], [false, false, true]); assert.ok(r.x <= 870, '回到橋前 ' + r.x);
  await lab(page, BALCONY, UPSTAIRS);
  assert.deepEqual(await page.evaluate(() => { const s = battleScene; T.freeze(); T.put(600); T.step(20); const a = s.quest.safe.map(Math.round); T.put(1620, 345); T.step(20); const b = s.quest.safe.map(Math.round); T.wake(); return [a, b]; }), [[600, 470], [600, 470]]);
});

test('出手就記下是第幾招：法球、二連、迴旋扳手、變身撲擊都一樣；飛到一半接下一招也不會吃掉下一次', { timeout: 150000 }, async t => {
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async t => {
    const page = await open(t, { job }); await start(page); await lab(page); await forms(page);
    const r = await page.evaluate(() => {
      const s = battleScene, q = s.quest, sw = q.thing('sw'); T.freeze();
      const rest = () => { T.step(150); if (s.form !== '人') s.revertForm('toggle'); T.put(440); T.step(30); s.face = 1; s.mana = 100; };
      const tagged = () => s.attacks.at(-1)?.seq === s.atkSeq && s.attacks.every(h => h.seq > 0); /* 前一招還在飛的保留自己的號碼 */
      const out = {}; rest(); s.arm.fx = 'double'; s.attack(1); out.first = s.cfg.jobKey === 'mechanic' && !s.attacks.length ? true : tagged() && s.attacks.length === 2; s.arm.fx = null;
      rest(); let boom = true; for (let stage = 1; stage <= 2; stage++) { s.startComboStage(stage, 1); if (s.boomerang) boom = s.boomerang.out.seq === s.atkSeq; if (s.attacks.length) out['stage' + stage] = tagged(); T.step(30); } out.boom = boom;
      S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; rest(); s.transform('蝙蝠'); T.step(30); s.attack(1); out.form = tagged();
      /* 出手後、打到前就接下一招 */
      rest(); const n = sw.count; s.attack(1); s.atkSeq++; const next = s.atkSeq; T.step(60); rest(); q.strike({ seq: next }, t => t === sw); out.later = sw.count - n;
      T.wake(); return out;
    });
    for (const [k, v] of Object.entries(r)) assert.equal(v, k === 'later' ? 2 : true, k);
  });
});

test('升降平台：一鍵狼衝不和平台搶高度；倒數、交會停頓、兩台雙向換乘、來回都照設定', { timeout: 150000 }, async t => {
  const page = await open(t); await start(page);
  const pair = { speed: 90, low: 470, high: 345, meet: 407.5, pause: 1.5 };
  await lab(page, {}, [
    { type: 'lift', id: 'a', x1: 1480, x2: 1620, ...pair }, { type: 'lift', id: 'b', x1: 1620, x2: 1760, home: 'high', ...pair },
    { type: 'lift', id: 'loop', x1: 160, x2: 280, low: 470, high: 200, speed: 400, cycle: true, pause: .5 },
  ]);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest, L = q.thing('lift'), A = q.thing('a'), B = q.thing('b'), loop = q.thing('loop'), out = {}; T.freeze();
    const sec = n => T.step(Math.round(n * 60));
    /* 來回平台兩頭都停得到、也都會再出發 */
    const ends = []; for (let i = 0; i < 600; i++) { T.step(); const v = loop.ledge.top; if ((v === 200 || v === 470) && ends.at(-1) !== v) ends.push(v); } out.loop = ends.length >= 4;
    /* 一鍵狼衝 */
    S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'auto';
    T.put(1320); T.step(20); L.go(345); T.step(20); s.mana = 100; const boarded = q.rider === L; s.transform('狼'); let grabbed = 0, sunk = 0; for (let i = 0; i < 14; i++) { T.step(); if (!s.autoForm) continue; if (q.rider) grabbed++; if (s.hero.x >= 1200 && s.hero.x <= 1440) sunk = Math.max(sunk, s.hero.y - L.ledge.top); } out.wolf = [boarded, grabbed, sunk < 3];
    sec(2); if (s.form !== '人') s.revertForm('toggle'); S.transformMode = 'manual';
    /* 倒數：時間到自己回家；不倒數就一直停在另一頭 */
    L.reset(); sec(3); L.start(2); sec(1.5); const up = L.ledge.top < 360, left = L.left; sec(2.5); out.timer = [up, left > .3 && left < .7, L.ledge.top, L.left];
    L.start(null); sec(20); out.forever = [L.ledge.top, L.left]; L.reset(); sec(3); L.start(); out.secs = L.left; L.reset(); sec(3);
    /* 換乘：甲上乙下，中間停 1.5 秒走過去，再跟乙回到上層；反方向一樣 */
    for (const [name, from, to, startX, fromY, dir] of [['ab', A, B, 1560, 470, 1], ['ba', B, A, 1690, 345, -1]]) {
      A.reset(); B.reset(); sec(4); T.put(startX, fromY); T.step(20); const o = [q.rider === from];
      A.start(6); B.start(6); sec(.9); o.push(from.ledge.top, to.ledge.top); /* 兩台這時都停在中層 */
      BattleInput.axisX = dir; let dropped = 0; for (let i = 0; i < 90 && Math.abs(s.hero.x - (dir > 0 ? 1690 : 1550)) > 12; i++) { T.step(); if (Math.abs(s.hero.body.bottom - 407.5) > 3) dropped++; } BattleInput.axisX = 0; T.step(5);
      o.push(q.rider === to, dropped); sec(8.5); o.push(Math.round(s.hero.body.bottom), q.rider === to); out[name] = o;
    }
    T.wake(); return out;
  });
  assert.equal(r.loop, true); assert.deepEqual(r.wolf, [true, 0, true], '一鍵狼衝：不被平台吸住，也不陷進平台'); assert.deepEqual(r.timer, [true, true, 470, null]); assert.deepEqual(r.forever, [345, null]); assert.equal(r.secs, 12);
  assert.deepEqual(r.ab, [true, 407.5, 407.5, true, 0, 345, true], '甲→乙');
  assert.deepEqual(r.ba, [true, 407.5, 407.5, true, 0, 470, true], '乙→甲');
});

test('中台的門：進房站在台上，倒下也回到台上；小怪的預告和紅光清掉', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page); await lab(page, { ...BALCONY, mobs: [[1100, 'skeleton']] }, UPSTAIRS, 'attic');
  assert.deepEqual(await page.evaluate(() => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]), [1700, 345]);
  await page.evaluate(() => { const s = battleScene, m = s.mobs.getChildren()[0]; T.put(600); m.setData('telegraphUntil', s.time.now + 60000); m.setTint(0xff8088); s.invulnUntil = 0; s.hp = 3; s.hurtHero(20, 700); });
  await page.waitForFunction(() => !battleScene.dead && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => { const m = battleScene.mobs.getChildren()[0]; return [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), m.getData('telegraphUntil'), m.isTinted]; }), [1700, 345, 0, false]);
});

test('小地圖：同一區三個房間只佔一格，名字寫「城樓 2/3」', { timeout: 90000 }, async t => {
  const page = await open(t); await start(page);
  await jump(page, 'tower2', 'back');
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.mapTitle, battleScene.quest.mapT.text, battleScene.quest.nodeOf('tower3')]), ['城樓 2/3', '城樓 2/3', 'tower']);
  await jump(page, 'court', 'toBridge');
  assert.equal(await page.evaluate(() => battleScene.quest.mapTitle), '中央前庭');
});

test('講話先站定（蝙蝠也不能飄走）；坑壁夾制狼衝共用；中台落腳點記高度；牌子避開小地圖；門有自己的拒絕話', { timeout: 120000 }, async t => {
  const page = await open(t); await start(page);
  /* 右邊是走過邊緣的路口：橋沒放下，站到缺口另一側往右走也出不去 */
  await page.evaluate(() => T.put(1540)); await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => /橋還沒放下來/.test($('tutorialMsg').textContent)); await page.keyboard.up('ArrowRight');
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'bridge');
  assert.deepEqual(await page.evaluate(() => {
    const s = battleScene, q = s.quest; T.freeze(); T.put(950, 500); const x = q.clampX(950, 1350); T.put(100); return [x < 1230 && x > 930, x !== 1350];
  }), [true, true], '掉到地面以下時 clampX 就擋住');
  const bat = await page.evaluate(() => {
    const s = battleScene; T.wake(); S.relics = { bat: true }; S.transformMode = 'manual'; T.freeze(); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; T.put(200); s.transform('蝙蝠'); T.step(40);
    s.quest.say('守門人', 'assets/hd72/face-keeper.webp', ['……']); const y = s.hero.y, x = s.hero.x; BattleInput.axisY = -1; BattleInput.axisX = 1; T.step(90); const out = [Math.abs(s.hero.y - y) < 12, Math.abs(s.hero.x - x) < 3]; BattleInput.axisY = BattleInput.axisX = 0; QuestUi.close(); s.revertForm('toggle'); T.wake(); return out;
  });
  assert.deepEqual(bat, [true, true], '對話中飛行的上下左右都停住');
  await lab(page, { platforms: [{ x1: 1040, x2: 1160, top: 345 }], gaps: [{ from: 600, to: 700 }], width: 1170 }, [{ type: 'door', id: 'attic', x: 1100, base: 345, to: 'court', at: 'toBridge', label: '樓上的門' }], 'attic');
  assert.deepEqual(await page.evaluate(() => battleScene.quest.safe), [1100, 345], '從中台進房，掉坑回中台');
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => { const p = battleScene.quest.plates.find(p => p.t.text === '樓上的門'); return [p.t.alpha > .9, battleScene.quest.plates.find(p => p.t.text === '回前庭').t.alpha > .9]; }), [false, true], '中台那塊牌子在小地圖裡，淡掉；左邊的照常');
  assert.equal(await page.evaluate(async () => { const q = battleScene.quest, p = q.plate(1050, 150, '壓到地圖'); await new Promise(r => setTimeout(r, 900)); return p.alpha < .1; }), true);
});

test('隨時可中斷：重新整理、關掉分頁再繼續都回到停下的那一區；歇腳間出去回到城門', { timeout: 150000 }, async t => {
  let page = await open(t); const ctx = page.context(), errors = [];
  t.after(() => assert.deepEqual(errors, []));
  /* 正式開關還關著：測試裡重新載入也要是打開的 */
  const prepare = p => p.route('**/zones.js*', r => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(ROOT, 'js/rooms/zones.js'), 'utf8').replace('on:false,stage', 'on:true,stage') }));
  await prepare(page); await start(page); await jump(page, 'water1', 'back');
  await page.evaluate(() => battleScene.quest.solve('water1'));
  const auto = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem(AUTO_STORE)).data; return [d.resumeAt.id, d.quest['pro-01'].world.here, d.quest['pro-01'].world.solved]; });
  assert.deepEqual(await auto(), ['pro-01', 'water1', ['water1']], '解開的當下就寫進自動存檔');
  await page.reload(); await page.waitForFunction(() => preloadState.done); await inRoom(page, 'water1');
  /* 關掉分頁：只剩自動存檔 */
  await page.close({ runBeforeUnload: true });
  page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await prepare(page); await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  assert.equal(await page.textContent('#resumeLocation'), '上次停在城門・地下水道・引水口，鑰匙 0/3');
  await page.click('#btnContinue'); await inRoom(page, 'water1');
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.done('water1'), battleScene.quest.thing('grate').open]), [true, true]);
  await jump(page, 'court', 'rest');
  await page.evaluate(() => { window.T = { put(x) { const s = battleScene; s.hero.setPosition(x, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; } }; }); /* 重新載入後要再放一次 */
  await fallToRest(page);
  assert.equal(await page.evaluate(() => S.resumeAt.id), 'pro-01');
  await page.evaluate(() => sessionStorage.removeItem('wangcheng-autoreload-at'));
  /* v94 歇腳間是一間真的房：在裡面重新整理就回到裡面，出去還是回城門 */
  await page.reload(); await page.waitForFunction(() => preloadState.done); await inRest(page);
  await jump(page, 'court', 'rest'); /* 踩石台跳回去由 city-walk 走 */
});
