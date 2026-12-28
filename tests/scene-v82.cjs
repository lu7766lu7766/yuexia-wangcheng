require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v82 關卡背景、長廊三態門與進度變化、開場與第一堂課、尾端寶箱、歇腳間第二扇門、天降大印 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄', ROOT);

async function open(t, { w = 1280, h = 720, touch = false, block = [] } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost' || block.some(b => url.pathname.includes(b))) return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return page;
}
const wait = (page, fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 40000 });
const ready = async (page, fn, arg) => { await wait(page, fn, arg); await wait(page, () => battleScene?.hero?.body?.blocked.down && !enteringExplore); };
/* 直接進長廊（不上課、沒有怪） */
async function play(page, { lit = [], job = 'builder' } = {}) {
  await page.evaluate(async ([job, lit]) => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; S.lit = lit; pickJob(job); startGame(); }, [job, lit]);
  await ready(page, () => battleScene?.mode === 'explore' && battleScene.hallReady);
}
/* 全新的一局：會播開場、上第一堂課 */
const fresh = page => page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); pickJob('builder'); startGame(); });
const corridor = async (page, lit) => {
  await page.evaluate(lit => { if (lit) S.lit = lit; battleScene.stale = true; leaveQuest(); }, lit);
  await ready(page, () => battleScene?.mode === 'explore' && !battleScene.quest && !battleScene.stale && battleScene.hallReady);
};
const goto = (page, x) => page.evaluate(x => { battleScene.invulnUntil = 1e12; battleScene.hero.body.reset(x, battleScene.hero.y); }, x);
const ALL = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'];

test('五關各有自己的背景和平台，離開就釋放；分揀室印台換新圖', { timeout: 180000 }, async t => {
  const page = await open(t); await play(page);
  await page.evaluate(() => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ });
  const seen = [];
  for (const id of ALL) {
    await page.evaluate(id => startQuest(id), id); await ready(page, id => battleScene?.quest?.id === id, id);
    const r = await page.evaluate(id => {
      const s = battleScene, room = s.quest.data, key = 'quest-bg-' + room.bg;
      return { key, loaded: s.textures.exists(key), tiles: s.roomBg.length, cover: s.roomBg.at(-1).x + s.roomBg.at(-1).displayWidth, need: 1170 + (s.worldW - 1170) * .3,
        flips: s.roomBg.slice(0, 2).map(im => im.flipX), old: [s.bgFar.visible, s.bgMid.visible, s.bgFore.visible],
        ledges: s.children.list.filter(o => o.texture?.key === 'quest-ledge-' + room.ledge).length, platforms: room.platforms.length,
        zones: s.arenaPlatforms.map(z => [z.body.left, z.body.right, z.body.top]), want: room.platforms.map(p => [p.x1, p.x2, p.top]),
        sorts: Object.values(questTexMap(id)).filter(f => /sort-/.test(f) && /sort-(green|blue|yellow|red)/.test(f)) };
    }, id);
    assert.ok(r.loaded, r.key); assert.ok(r.tiles >= 2 && r.cover >= r.need, id + ' 背景鋪滿'); assert.deepEqual(r.flips, [false, true], '左右鏡像接');
    assert.deepEqual(r.old, [false, false, false], '舊教堂背景收起來');
    assert.equal(r.ledges, r.platforms, id + ' 平台換圖'); assert.deepEqual(r.zones, r.want, '碰撞範圍不變');
    if (id === 'pro-04') assert.deepEqual(r.sorts.map(f => f.startsWith('assets/hd82/')), [true, true, true, true]);
    seen.push(r.key);
    await corridor(page);
    assert.equal(await page.evaluate(key => battleScene.textures.exists(key), r.key), false, r.key + ' 離場釋放');
  }
  assert.equal(new Set(seen).size, 5, '五關背景都不同');
});

test('長廊門三態：鎖著壓暗掛鎖、可進、點亮換圖加光；大小底線一致；名牌只有名字，走近才出現副標', { timeout: 90000 }, async t => {
  const page = await open(t); await play(page, { lit: ['pro-01'] });
  const snap = () => page.evaluate(() => battleScene.doorSprites.map(d => ({ id: d.id, state: d.state, key: d.dm.texture.key, lock: !!d.lock, dim: d.dm.isTinted, halo: !!d.halo,
    h: Math.round(d.dm.displayHeight), base: Math.round(d.dm.y), name: d.label.text })));
  await page.evaluate(() => { Gates.closed = id => id === 'pro-03' ? '老師還沒開放這一關' : ''; battleScene.syncDoors(); });
  const doors = await snap(), by = id => doors.find(d => d.id === id);
  assert.deepEqual([by('pro-01').state, by('pro-01').key, by('pro-01').halo], ['lit', 'door-gate-on', true]);
  assert.deepEqual([by('pro-02').state, by('pro-02').key, by('pro-02').lock], ['open', 'door-hall', false]);
  assert.deepEqual([by('pro-03').state, by('pro-03').key, by('pro-03').lock, by('pro-03').dim], ['locked', 'door-map', true, true]);
  assert.deepEqual([by('boss').state, by('boss').key, by('boss').lock], ['locked', 'door-boss', true]);
  assert.deepEqual([by('rest').state, by('rest').key], ['open', 'door-rest']);
  assert.equal(new Set(doors.map(d => d.h + '/' + d.base)).size, 1, '大小與底線一致');
  assert.deepEqual(doors.map(d => d.name), ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '迷途信使', '歇腳間', '歇腳間']);
  const sub = () => page.evaluate(() => battleScene.doorSprites.map(d => d.sub.alpha));
  await goto(page, 2000); await page.waitForTimeout(600);
  assert.ok((await sub()).every(a => a === 0), '走遠了副標收起');
  await goto(page, 1700); await wait(page, () => battleScene.doorSprites[2].sub.alpha === 1);
  assert.equal((await sub()).filter(a => a > 0).length, 1);
  assert.match(await page.evaluate(() => battleScene.doorSprites[2].sub.text), /老師還沒開放/);
  await page.evaluate(() => { Gates.closed = () => ''; S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']; battleScene.syncDoors(); });
  const lit = await snap();
  assert.deepEqual(lit.slice(0, 5).map(d => d.key), ['door-gate-on', 'door-hall-on', 'door-map-on', 'door-sort-on', 'door-reply-on']);
  assert.ok(lit.slice(0, 5).every(d => d.state === 'lit' && !d.lock && !d.dim));
  assert.deepEqual([lit[5].state, lit[5].key, lit[5].lock], ['open', 'door-lit', false]);
});

test('開場三鏡頭：點一下看完這句、再點換鏡、可跳過；缺插畫照常播完；有存檔不重播', { timeout: 150000 }, async t => {
  const page = await open(t); await fresh(page);
  await wait(page, () => !!document.getElementById('introLayer'));
  const line = () => page.evaluate(() => document.querySelector('.intro-line')?.textContent ?? null);
  const shot = () => page.evaluate(() => Intro.shot);
  await page.waitForTimeout(250); assert.ok((await line()).length < 17, '逐字出現');
  await page.mouse.click(600, 300); await page.waitForTimeout(150);
  assert.equal(await line(), '昨夜，雲城所有的鐘同時停了一拍。'); assert.equal(await shot(), 0);
  /* 插畫接上了，文字在畫框下方的黑邊裡，不壓到畫 */
  await wait(page, () => document.querySelector('.intro-art img')?.naturalWidth === 960);
  assert.ok(await page.evaluate(() => document.querySelector('.intro-line').getBoundingClientRect().top >= document.querySelector('.intro-art').getBoundingClientRect().bottom - 1));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.intro-art img')).animationName.split(',')[0]), 'introPan');
  await page.mouse.click(600, 300); assert.equal(await shot(), 1, '再點一下換下一鏡');
  await wait(page, () => battleScene?.hero);
  assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true, '開場時遊戲不動');
  const skip = await page.locator('.intro-skip').boundingBox(); assert.ok(skip.width >= 44 && skip.height >= 44);
  await page.locator('.intro-skip').click();
  assert.deepEqual(await page.evaluate(() => [!!document.getElementById('introLayer'), Intro.arts]), [false, null], '播完插畫釋放');
  await wait(page, () => !phaserGame.scene.isPaused('Explore'));
  assert.equal(await page.evaluate(() => battleScene.practicing), true, '接著上第一堂課');
  /* 有存檔之後開新的一局：不重播 */
  await page.evaluate(() => { saveToSlot(0); newAdventure(); }); await page.waitForTimeout(300);
  await page.evaluate(() => { pickJob('builder'); startGame(); }); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
  /* 全部不點：插畫缺檔也會自己走完三鏡 */
  await page.route('**/assets/hd82/intro-*.webp', r => r.fulfill({ status: 404 }));
  await page.reload(); await page.waitForFunction(() => preloadState.done); /* 換一頁，免得拿到記憶體裡已載過的插畫 */
  await page.evaluate(() => { localStorage.clear(); Intro.play(); });
  await wait(page, () => !document.querySelector('.intro-art img'));
  assert.equal(await page.evaluate(() => document.querySelector('.intro-art').className), 'intro-art intro-s1');
  const t0 = Date.now(); await wait(page, () => !document.getElementById('introLayer'));
  const secs = (Date.now() - t0) / 1000; assert.ok(secs > 14 && secs < 24, '三鏡合計約 15～20 秒：' + secs);
  await page.unroute('**/assets/hd82/intro-*.webp'); await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => Intro.play());
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.intro-art img')).animationName), 'none', '減少動態時不推鏡');
  await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
});

test('第一堂課：移動、跳、打、職技一次一件，做到就過；石碑與頭上符號；可略過', { timeout: 120000 }, async t => {
  const page = await open(t); await fresh(page); await page.evaluate(() => Intro.skip());
  await ready(page, () => battleScene?.mode === 'explore' && battleScene.board);
  const at = () => page.evaluate(() => ({ step: battleScene.tutStep, text: battleScene.board?.body.text, glyph: battleScene.board?.glyph.text,
    flash: [...document.querySelectorAll('.hint-flash')].map(e => e.id || e.classList[0]) }));
  const box = await page.locator('#skipPractice').boundingBox(); assert.ok(box.height >= 32 && box.width >= 44) /* 尺寸由包三的提示列決定 */;
  assert.equal(await page.evaluate(() => getComputedStyle($('tutorialMsg')).width), '1px', '畫面上不放黑框字');
  let s = await at(); assert.equal(s.step, 0); assert.match(s.text, /走兩步/);
  await page.keyboard.down('ArrowRight'); await wait(page, () => battleScene.tutStep === 1); await page.keyboard.up('ArrowRight');
  s = await at(); assert.match(s.text, /跳起來/); assert.ok(s.flash.includes('tJump'), String(s.flash));
  /* 先把陪練的骷髏打掉也不會跳過後面的課 */
  await page.evaluate(() => { const m = battleScene.mobs.getChildren()[0]; battleScene.damageMob(m, 9999); });
  assert.deepEqual(await page.evaluate(() => [battleScene.practicing, battleScene.tutStep]), [true, 1]);
  await wait(page, () => battleScene.hero.body.blocked.down); await page.keyboard.down('Space'); await wait(page, () => battleScene.tutStep === 2); await page.keyboard.up('Space');
  assert.ok((await at()).flash.includes('tAtk'));
  await wait(page, () => battleScene.hero.body.blocked.down); await page.keyboard.press('KeyZ'); await wait(page, () => battleScene.tutStep === 3);
  s = await at(); assert.match(s.text, /鐵壁/); assert.ok(s.flash.includes('tDash'));
  await page.waitForTimeout(600); await page.keyboard.down('KeyX'); await wait(page, () => !battleScene.tutorial); await page.keyboard.up('KeyX');
  assert.deepEqual(await page.evaluate(() => [S.tutorialDone, !!battleScene.board, document.querySelectorAll('.hint-flash').length, $('scr-game').classList.contains('lesson'),
    battleScene.mobs.getChildren().filter(m => m.getData('practice') && !m.getData('dead')).length]), [true, false, 0, false, 0]);
  await wait(page, () => battleScene.mobs.getChildren().filter(m => !m.getData('dead')).length === 5);
  /* 略過 */
  await page.evaluate(async () => { localStorage.clear(); newAdventure(); }); await fresh(page); await page.evaluate(() => Intro.skip());
  await ready(page, () => battleScene?.practicing && battleScene.board);
  await page.locator('#skipPractice').click();
  assert.deepEqual(await page.evaluate(() => [S.tutorialDone, !!battleScene.board, $('skipPractice').hidden]), [true, false, true]);
});

test('點亮一間多一項變化、主線一句只講一次；拿到變身提示一次', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page);
  const state = () => page.evaluate(() => ({ fx: ['bells', 'tubes', 'line', 'gears', 'letters'].filter(k => battleScene.hallFx[k]),
    story: S.told.filter(k => k.startsWith('story')), form: S.told.filter(k => !k.startsWith('story')), clues: S.clues.length, unsaved: unsaved() }));
  assert.deepEqual(await state(), { fx: [], story: [], form: [], clues: 0, unsaved: false });
  const keys = ['bells', 'tubes', 'line', 'gears', 'letters'];
  for (let n = 1; n <= 5; n++) {
    if (n <= 3) await page.evaluate(k => grantAbility(k, 'test'), ['wolf', 'mist', 'bat'][n - 1]); /* v92 變身從石座拿 */
    await corridor(page, ALL.slice(0, n));
    const s = await state();
    assert.deepEqual(s.fx, keys.slice(0, n)); assert.equal(s.story.length, n, '每次回來多一句');
  }
  const { story, form, clues } = await state();
  assert.deepEqual(form, ['wolf', 'mist', 'bat'], '三種變身各提示一次'); assert.equal(clues, 0, '不往線索本塞東西');
  const lines = await page.evaluate(() => HALL_STORY);
  assert.equal(lines.length, 5);
  for (const line of lines) { assert.ok([...line].length <= 24, line); assert.doesNotMatch(line, /API|HTTP|伺服器|網頁|請求|回應碼/); }
  assert.match(lines.at(-1), /盡頭/, '最後一句指向最終 Boss');
  await wait(page, () => !!battleScene.saying);
  await corridor(page);
  const again = await state();
  assert.deepEqual([again.fx, again.story, again.form], [keys, story, form], '再回來不重講');
  assert.equal(await page.evaluate(() => !!battleScene.saying), false);
  assert.equal(await page.evaluate(() => battleScene.doorSprites.length), 8, '裝飾不增加可互動的東西');
});

test('尾端寶箱：三間前有鐵柵；開一次給沒有的稀有裝備加 8 碎片，先存檔；全有了給 16；重新載入不重領', { timeout: 150000 }, async t => {
  const page = await open(t); await play(page, { lit: ['pro-01', 'pro-02'] });
  const chest = () => page.evaluate(() => ({ raised: battleScene.hallChest.raised, fence: battleScene.hallChest.fence.filter(f => f.visible).length, got: S.hallChest,
    own: S.loot.own.length, scraps: S.loot.scraps, sign: battleScene.hallChest.text.text }));
  await goto(page, 3312); await wait(page, () => battleScene.heroMark.kind === 'shut');
  let c = await chest(); assert.ok(c.fence > 0 && !c.raised); assert.match(c.sign, /點亮三間/);
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300);
  c = await chest(); assert.deepEqual([c.got, c.own, c.scraps], [false, 0, 0], '沒開放前打不開');
  await corridor(page, ['pro-01', 'pro-02', 'pro-03']);
  await wait(page, () => battleScene.hallChest.fence.every(f => !f.visible));
  const sign = await page.evaluate(() => { const t = battleScene.hallChest.text; return [t.width, t.height]; });
  assert.ok(sign[0] <= 96 && sign[1] <= 110, '字不超出石面 ' + sign);
  await goto(page, 3312); await wait(page, () => battleScene.heroMark.kind === 'new');
  await page.keyboard.press('ArrowUp');
  const now = await page.evaluate(() => { const live = JSON.parse(sessionStorage.getItem('wangcheng-live')).classes['112'], auto = JSON.parse(localStorage.getItem('wangcheng-auto-v2'))?.data.classes['112'];
    const g = gearById(S.loot.own[0]); return [live.hallChest, auto?.hallChest, live.loot.scraps, S.loot.own.length, g.rare, g.slot !== 'weapon', !!battleScene.hallChest.busy]; });
  assert.deepEqual(now, [true, true, 8, 1, 2, true, true], '演出前就存好了');
  await wait(page, () => battleScene.hallChest.prize);
  assert.match((await page.evaluate(() => battleScene.hallChest.prize.sub)), /稀有・鍛造碎片 \+8/);
  await wait(page, () => !battleScene.hallChest.busy);
  await page.reload(); await wait(page, () => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; if (!battleScene) continueGame(); }); await ready(page, () => battleScene?.mode === 'explore' && battleScene.hallChest);
  await goto(page, 3312); await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => [S.hallChest, S.loot.own.length, S.loot.scraps, battleScene.chestSpot(), battleScene.hallChest.box.texture.key]), [true, 1, 8, null, 'chest-open']);
  /* 稀有衣靴光靈光環全有了 */
  await page.evaluate(() => { S.hallChest = false; S.loot.own.push(...hallChestPool().map(g => g.id)); });
  await corridor(page); await goto(page, 3312); await wait(page, () => battleScene.nearDoor?.id === 'chest');
  const before = await page.evaluate(() => [S.loot.own.length, S.loot.scraps]);
  await page.keyboard.press('ArrowUp');
  assert.deepEqual(await page.evaluate(() => [S.loot.own.length, S.loot.scraps, S.hallChest]), [before[0], before[1] + 16, true]);
});

test('歇腳間第二扇門：點亮兩間才有，通到長廊深處、落點不壓任何門', { timeout: 90000 }, async t => {
  const page = await open(t); await play(page, { lit: ['pro-01'] });
  await page.evaluate(() => enterRest()); await ready(page, () => battleScene?.quest?.id === 'rest');
  await goto(page, 890); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => battleScene.quest.near()), null, '只點亮一間沒有第二扇門');
  await corridor(page, ['pro-01', 'pro-02']);
  await page.evaluate(() => enterRest()); await ready(page, () => battleScene?.quest?.id === 'rest');
  await goto(page, 120); assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), 'exit', '原本的返回長廊還在');
  await goto(page, 890); await wait(page, () => battleScene.nearDoor?.id === 'far');
  await page.keyboard.press('ArrowUp'); await ready(page, () => battleScene?.mode === 'explore' && !battleScene.quest);
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [Math.round(battleScene.hero.x), battleScene.nearDoor, battleScene.invulnUntil > battleScene.time.now,
    DOORS.every(d => Math.abs(d.x - 2340) > 115)]), [2340, null, true, true]);
});

test('天降大印用銅印圖：跟著那層畫面一起清掉，預警時間與判定不變；貼圖用量在上限內', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page, { lit: ALL });
  const mb = () => page.evaluate(() => Math.round(Object.values(battleScene.textures.list).reduce((n, tex) => n + tex.source.reduce((m, s) => m + s.width * s.height * 4, 0), 0) / 1048576));
  assert.ok(await mb() < 210, '長廊 ' + await mb());
  await page.evaluate(() => startQuest('pro-04')); await ready(page, () => battleScene?.quest?.id === 'pro-04');
  assert.ok(await mb() < 210, '分揀室 ' + await mb());
  const r = await page.evaluate(() => {
    const s = battleScene, layer = s.add.graphics(); sceneSeal(s, layer, 1500, GROUND_Y, 72, 1);
    const shown = [layer.seal.visible, layer.seal.texture.key]; layer.clear();
    const m = QUEST_ROOMS['pro-04'].boss.moveParams.stampDrop;
    return { shown, after: layer.seal.visible, m: [m.wind, m.lock, m.fall, m.hold, m.half, m.dmg] };
  });
  assert.deepEqual(r, { shown: [true, 'quest-stamp-press'], after: false, m: [[1100, 1000], 400, 150, 600, 72, 16] });
});

test('缺圖備援：寶箱、大印、深處的門沒抓到圖也看得到、用得了；老師關掉關卡時門口的光收起', { timeout: 120000 }, async t => {
  const page = await open(t, { block: ['chest-shut', 'chest-open', 'stamp-press', 'door-rest'] }); await play(page, { lit: ALL.slice(0, 3) });
  assert.equal(await page.evaluate(() => battleScene.hallChest.box.texture.key), 'chest-fb-shut');
  await wait(page, () => battleScene.hallChest.raised); await goto(page, 3312);
  await page.evaluate(() => battleScene.openHallChest());
  await wait(page, () => S.hallChest && battleScene.hallChest.box.texture.key === 'chest-fb-open');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/fb-chest.png' });
  await wait(page, () => !battleScene.hallChest.busy);
  assert.deepEqual(await page.evaluate(() => { Gates.closed = id => id === 'pro-01' ? '老師還沒開放這一關' : ''; const d = battleScene.doorSprites.find(d => d.id === 'pro-01'), had = !!d.halo; battleScene.syncDoors(); return [had, d.state, d.halo]; }), [true, 'locked', null]);
  await page.evaluate(() => { Gates.closed = () => ''; enterRest(); }); await wait(page, () => battleScene?.quest?.id === 'rest' && battleScene.hero?.body?.blocked.down);
  assert.equal(await page.evaluate(() => battleScene.quest.farOpen), true, '缺門圖也走得通');
  await corridor(page);
  await page.evaluate(() => startQuest('pro-04')); await ready(page, () => battleScene?.quest?.id === 'pro-04');
  assert.ok(await page.evaluate(() => { const g = battleScene.add.graphics().setDepth(20); sceneSeal(battleScene, g, battleScene.hero.x + 150, GROUND_Y - 60, 80, 1); return g.commandBuffer.length; }) > 20, '看得到大印');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/fb-seal.png' });
});

test('練習還沒做完就進關卡：按鍵不會一直閃', { timeout: 90000 }, async t => {
  const page = await open(t); await fresh(page); await page.evaluate(() => Intro.skip()); await ready(page, () => battleScene?.practicing);
  const flashing = () => page.evaluate(() => document.querySelectorAll('.hint-flash').length);
  await page.evaluate(() => { battleScene.tutStep = 1; battleScene.lessonStep(); }); assert.ok(await flashing() > 0);
  await page.evaluate(() => startQuest('pro-01')); await ready(page, () => battleScene?.quest?.id === 'pro-01');
  assert.equal(await flashing(), 0);
});
