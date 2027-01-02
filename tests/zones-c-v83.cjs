/* v83 城門解謎版 C 批：三職從吊橋一路走到打贏領獎（自動求解，量最短時間）、廣場出題對戰、吊燈、舊存檔、密語、重整、教師開關 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];

/* 停掉時鐘自己一幀一幀走；所有走路、跳、揮武器都用遊戲自己的輸入 */
const HARNESS = () => {
  window.T = {
    now: 0, frames: 0,
    freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
    step(n = 1) { for (let i = 0; i < n; i++) { battleScene?.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(T.now += 1000 / 60, 1000 / 60); T.frames++; } return 'ok'; },
    put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); if (s.quest) s.quest.lastX = x; },
    q: () => battleScene.quest, o: id => battleScene.quest.thing(id),
    /* 水池升起來的擋水石牆：走到牆邊就像玩家一樣跳過去 */
    weir(dir) {
      const s = battleScene, h = s.hero, on = h.body.blocked.down; if (T.hopUntil > T.frames) { BattleInput.axisX = T.hopDir; return true; } BattleInput.jump = false;
      if (!on || !dir || !s.quest.walls?.length && !s.ledges.some(l => l.lift)) return false;
      if (!s.ledges.some(l => l.lift && l.top < h.body.bottom - 14 && l.top > h.body.bottom - 125 && Math.abs((l.x1 + l.x2) / 2 - h.x) < 48 && ((l.x1 + l.x2) / 2 - h.x) * dir > 0 && l.x2 - l.x1 < 40)) return false;
      BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = T.hopDir = dir; T.hopUntil = T.frames + 34; return true;
    },
    walk(x) { const q = T.q(), h = battleScene.hero, dir = Math.sign(x - h.x); BattleInput.axisX = dir; let i = 0; for (; i < 900 && (x - h.x) * dir > 0; i++) { T.weir(dir); T.step(); } BattleInput.axisX = 0; BattleInput.jump = false; if (T.hopUntil > 0) for (let k = 0; k < 90 && T.q() === q && !h.body.blocked.down; k++) T.step(); T.hopUntil = 0; T.step(4); return Math.abs(h.x - x) < 60 || T.q() !== q /* 走過邊緣，已經換到下一間 */ ? 'ok' : 'stuck at ' + Math.round(h.x) + ' ' + JSON.stringify([T.q()?.phase, T.q()?.busy, QuestUi.open, QuestUi.mode, battleScene.actionLock, battleScene.sys.isPaused(), h.body.moves, h.body.velocity.x, enteringExplore, battleScene.moveAxis?.()]); },
    hop(x) { const h = battleScene.hero, dir = Math.sign(x - h.x); BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = dir; for (let i = 0; i < 120 && (x - h.x) * dir > 0; i++) T.step(); BattleInput.axisX = 0; T.step(30); BattleInput.jump = false; T.step(20); return 'ok'; },
    /* 單跳並在空中往目標修方向（各職跑速不同，落點一致） */
    leap(x, top) {
      const h = battleScene.hero, b = h.body; BattleInput.jumpTap = true; BattleInput.jump = true;
      for (let i = 0; i < 70; i++) { BattleInput.axisX = Math.abs(x - h.x) > 10 ? Math.sign(x - h.x) : 0; T.step(); }
      BattleInput.axisX = 0; BattleInput.jump = false; T.step(30); return Math.abs(b.bottom - top) < 4 ? 'ok' : 'leap ' + Math.round(h.x) + ',' + b.bottom;
    },
    use(id) { const q = T.q(), n = q.near(); if (n?.id !== id) return 'near=' + (n?.id ?? 'none') + ' x=' + Math.round(battleScene.hero.x); q.use(n); T.step(2); return 'ok'; },
    until(src, max = 900) { for (let i = 0; i < max; i++) { if (eval(src)) return 'ok'; T.step(); } return 'timeout ' + src; },
    /* 走向目標連按攻擊，有魔力就放職技；無敵只為了量最短時間（不會重打） */
    strikeAt(x, i, low) { const h = battleScene.hero, dx = x - h.x, dir = Math.sign(dx) || 1; if (low && h.body.bottom < 455) BattleInput.axisX = h.body.blocked.down ? BattleInput.axisX || -dir : BattleInput.axisX; else if (Math.abs(dx) > 90) BattleInput.axisX = dir; else { BattleInput.axisX = 0; BattleInput.attackTap = dir; if (i % 90 === 45) BattleInput.magicTap = true; } },
    clear() {
      const s = battleScene, alive = () => s.mobs.getChildren().filter(m => !m.getData('dead') && m.body?.enable);
      /* v94 伏擊有第二波：伏擊旗標沒解就繼續等、繼續打 */
      let i = 0; for (; i < 7200 && (alive().length || T.q().ambushOn); i++) { s.invulnUntil = 1e12; if (!alive().length) { BattleInput.axisX = 0; T.step(); continue; } const m = alive().sort((a, b) => Math.abs(a.x - s.hero.x) - Math.abs(b.x - s.hero.x))[0]; if (!T.weir(Math.sign(m.x - s.hero.x))) T.strikeAt(m.x, i, true); T.step(); }
      BattleInput.axisX = 0; BattleInput.jump = false; T.hopUntil = 0; T.step(30); return alive().length ? 'mobs left ' + alive().length : 'ok';
    },
    fight() {
      const s = battleScene, q = T.q(); s.hurtHero = () => {};
      let i = 0; for (; i < 36000 && !QuestUi.open; i++) { if (q.phase === 'fight' && !s.boss.getData('dead')) T.strikeAt(s.boss.x, i); else BattleInput.axisX = 0; T.step(); }
      BattleInput.axisX = 0; delete s.hurtHero; if (QuestUi.mode === 'say') T.talkThrough(); /* v94 守衛倒下後先講一句，再結算 */ return QuestUi.mode === 'card' ? 'ok' : 'phase ' + q.phase + ' hp ' + s.boss.getData('hp');
    },
    talkThrough() { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return 'ok'; },
    answer(right) { const q = T.q(); q.deal.forEach((it, i) => QuestUi.choose(i, i || right ? it.far : !it.far)); QuestUi.submit(); return 'ok'; },
    primary() { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); return 'ok'; },
    button(text) { QuestUi.lock = 0; const b = [...document.querySelectorAll('#questUi button')].find(b => b.textContent === text); if (!b) return 'no button ' + text; b.click(); return 'ok'; },
  };
};

async function prepare(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
}
/* v84 沒有舊長廊：開場在主幹大廳；讀檔、離開關卡都落在大地圖上的某一間房 */
const hallReady = page => page.waitForFunction(() => battleScene?.quest?.key && !battleScene.quest.busy && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
async function open(t, { job = 'builder', phone = null, start = true, sound = false, ignore = null } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: sound ? ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] : [] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: phone ? { width: phone[0], height: phone[1] } : { width: 1280, height: 720 }, hasTouch: !!phone, isMobile: !!phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors.filter(e => !ignore?.test(e)), []));
  await prepare(page);
  if (sound) await page.addInitScript(() => localStorage.setItem('wangcheng-bgm', '1'));
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  if (sound) await page.mouse.click(5, 5);
  await page.evaluate(HARNESS);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; });
  if (start) {
    await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
    await hallReady(page);
  }
  return page;
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
const T = async (page, op, arg) => {
  const [r, where] = await page.evaluate(([op, arg]) => {
    const r = Array.isArray(arg) ? T[op](...arg) : T[op](arg), s = battleScene, h = s?.hero;
    return [r, r === 'ok' ? '' : (s.quest?.key || s.mode) + ' 角色 ' + Math.round(h.x) + ',' + Math.round(h.body.bottom) + ' 怪 ' + JSON.stringify(s.mobs.getChildren().filter(m => !m.getData('dead') && m.body?.enable).map(m => [m.getData('kind'), Math.round(m.x), Math.round(m.y)]))];
  }, [op, arg]);
  assert.equal(r, 'ok', op + ' ' + (arg ?? '') + ' @ ' + where);
};
/* 換房：停格走到淡出結束，再讓時鐘跑起來等新房間載好 */
async function through(page, id, key) {
  /* v84：房間之間走邊緣換房；井口要先掀蓋、再跳進去；門、梯子、升降台仍按上 */
  const kind = await run(page, ([id, key]) => {
    if (T.q().key === key) return 'edge'; /* 剛才那段路已經走過邊緣 */
    const op = Castle.openings(T.q().key).find(o => o.to === key && o.pass);
    if (T.o(id)?.def.type === 'well') return 'well';
    if (op) return op.pass === 'ride' ? 'ride' : op.pass === 'hole' && op.dir === 'down' ? 'drop' : 'jump';
    return Castle.isEdgeReplacedDoor(T.q().key, id) ? 'edge' : T.o(id)?.def.type;
  }, [id, key]);
  if (kind === 'ride') { /* v93 人已經走到籠子上：停住就載走 */
    await run(page, () => T.wake()); await inRoom(page, key);
    /* 籠子到站才停時鐘；第三把鑰匙回來時，等開門演出接手 */
    await page.waitForFunction(() => { const q = battleScene.quest, gate = q.thing('gate'); return !q.passage.riding && (!gate || gate.opened() || zoneWorld('pro-01').keys.length < 3 || q.phase === 'scene'); });
  } else if (kind === 'drop') { /* v95 走進地板缺口掉下去 */
    const arrow = await run(page, key => { T.wake(); return Castle.openings(T.q().key).find(o => o.to === key && o.pass).x > battleScene.hero.x ? 'ArrowRight' : 'ArrowLeft'; }, key);
    await page.keyboard.down(arrow); await page.waitForFunction(k => battleScene?.quest?.key === k, key, { timeout: 15000 }); await page.keyboard.up(arrow); await inRoom(page, key);
    /* 第三把鑰匙回到前庭時，等開門演出接手再停時鐘 */
    await page.waitForFunction(() => { const q = battleScene.quest, gate = q.thing('gate'); return !gate || gate.opened() || zoneWorld('pro-01').keys.length < 3 || q.phase === 'scene'; });
  } else if (kind === 'jump') { /* v93 站在最高的石台，跳進頂口 */
    await run(page, () => T.wake()); await page.keyboard.down('Space'); await page.waitForFunction(k => battleScene?.quest?.key === k, key, { timeout: 15000 }); await page.keyboard.up('Space'); await inRoom(page, key);
  } else if (kind === 'edge') {
    await run(page, () => T.wake()); const arrow = id === 'toBridge' || id === 'back' ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(arrow); await inRoom(page, key); await page.keyboard.up(arrow);
  } else {
    await T(page, 'use', id);
    if (kind === 'well') { await run(page, () => T.step(30)); await page.evaluate(() => { BattleInput.jumpTap = true; BattleInput.jump = true; }); await run(page, () => T.step(8)); }
    await run(page, () => { T.step(20); T.wake(); });
    await inRoom(page, key); await run(page, () => { BattleInput.jump = false; });
  }
  await run(page, () => T.freeze());
}
/* 從歇腳間回前庭（踩石台跳上去那一段由 city-walk 走） */
async function restOut(page) { await enter(page, 'court', 'rest'); }
async function enter(page, key, at = 'back') { await run(page, ([k, at]) => { T.wake(); Zones.enter(k, at); }, [key, at]); await inRoom(page, key); await run(page, () => T.freeze()); }
const world = page => page.evaluate(() => zoneWorld('pro-01'));

/* 每一區的正解（跟前面兩批的測試同一套走法），回傳花掉的秒數 */
async function puzzles(page, ops) {
  for (const [op, arg] of ops) {
    if (op === 'through') await through(page, ...arg);
    else if (op === 'restOut') await restOut(page);
    else if (op === 'go') await enter(page, ...arg); /* v94 中間隔了一間跑圖房，走法在 run-city-v94 */
    else await T(page, op, arg);
  }
}
const solved = k => `zoneWorld('pro-01').solved.includes('${k}')`;
const ROUTES = {
  吊橋: [['walk', 842], ['use', 'barrel'], ['until', solved('bridge')], ['step', 60], ['walk', 1526], ['through', ['toCourt', 'rampart']], ['go', ['court', 'toBridge']]],
  地下水道: [['walk', 545], ['through', ['water', 'water1']],
    ['walk', 395], ['step', 60], ['walk', 300], ['step', 10], ['use', 'valve'], ['until', "T.o('grate').open"], ['walk', 1090], ['through', ['next', 'catacomb']], ['go', ['water2']],
    ['walk', 400], ['use', 'crate'], ['step', 40], ['walk', 520], ['use', 'crate'], ['step', 40], ['walk', 270], ['use', 'valve'], ['until', solved('water2')], ['step', 90], ['clear'], ['walk', 590], ['leap', [670, 375]], ['leap', [780, 285]], ['through', ['next', 'water3']],
    ['walk', 240], ['use', 'gold'], ['step', 90], ['walk', 400], ['use', 'crate'], ['step', 40], ['walk', 568], ['use', 'crate'], ['step', 40], ['walk', 858], ['use', 'blue'], ['until', solved('water3')], ['step', 80], ['walk', 1018], ['use', 'key'], ['step', 60], ['walk', 1150], ['leap', [1200, 360]], ['leap', [1400, 250]], ['leap', [1280, 140]], ['through', ['up', 'court-rest']], ['restOut']],
  城樓: [['walk', 1150], ['leap', [1240, 360]], ['leap', [1380, 250]], ['leap', [1325, 140]], ['through', ['tower', 'tower1']],
    ['walk', 430], ['use', 'm1'], ['step', 45], ['use', 'm1'], ['until', solved('tower1')], ['step', 30], ['walk', 1095], ['through', ['next', 'rooftops']], ['go', ['tower2']],
    ['walk', 300], ['use', 'm1'], ['step', 45], ['walk', 470], ['use', 'boards'], ['step', 30], ['walk', 520], ['hop', 640], ['use', 'm2'], ['step', 45], ['use', 'm2'], ['until', solved('tower2')], ['step', 70], ['clear'], ['walk', 1110], ['through', ['next', 'tower3']],
    ['walk', 342], ['use', 'm2'], ['step', 45], ['use', 'm2'], ['step', 45], ['walk', 620], ['use', 'm1'], ['step', 240], ['use', 'm1'], ['step', 60], ['until', "T.o('stone').open&&T.q().phase==='explore'"], ['walk', 1018], ['use', 'key'], ['through', ['home', 'court']]],
  鐘樓: [['walk', 1860], ['hop', 1640], /* 跳過歇腳間缺口 */ ['walk', 420], ['leap', [330, 360]], ['leap', [200, 250]], ['leap', [190, 140]], ['through', ['belfry', 'belfry1']],
    ['walk', 420], ['use', 'bell'], ['walk', 585], ['until', solved('belfry1')], ['walk', 862], ['through', ['next', 'clockhall']], ['go', ['belfry2']],
    ['walk', 235], ['use', 'bell'], ['walk', 384], ['until', "T.o('liftA').ledge.top===295&&T.o('liftB').ledge.top===295"], ['walk', 528], ['until', solved('belfry2')], ['step', 90],
    /* 怪物在地面：下去打退，再讓左邊的升降台接回高台 */
    ['walk', 300], ['clear'], ['walk', 384], ['until', 'Math.abs(battleScene.hero.body.bottom-295)<2'], ['walk', 425], ['hop', 528], ['walk', 830], ['through', ['next', 'belfry3']],
    ['walk', 205], ['use', 'bellA'], ['walk', 362], ['until', "T.o('lift').ledge.top===295"], ['walk', 545], ['use', 'bellB'], ['until', "T.o('span').ledge.x2===778"], ['walk', 835], ['use', 'key'], ['step', 30], ['through', ['home', 'court']]],
};
/* 內門機房三房：敲鐘、轉鏡、推箱全部用遊戲自己的走路、跳與按上 */
const ENGINE = [
  ['walk', 290], ['use', 'm1'], ['step', 45], ['use', 'm1'], ['step', 45], ['walk', 440], ['use', 'm2'], ['step', 45], ['use', 'm2'], ['step', 45], ['walk', 840], ['use', 'bell'], ['until', solved('engine1')], ['step', 90], ['walk', 1130], ['through', ['next', 'engine2']],
  ['walk', 810], ['use', 'valve'], ['step', 150], ['walk', 740], ['use', 'crate'], ['step', 45], ['walk', 645], ['use', 'crate'], ['step', 45], ['walk', 810], ['use', 'valve'], ['until', solved('engine2-chain')], ['step', 120],
  ['walk', 560], ['leap', [520, 340]], ['leap', [430, 285]], ['walk', 347], ['use', 'm1'], ['step', 45], ['use', 'm1'], ['step', 45], ['walk', 230], ['step', 30], ['use', 'm2'], ['step', 45], ['use', 'm2'], ['step', 45], ['walk', 810], ['use', 'valve'], ['until', solved('engine2')], ['step', 120], ['clear'], ['walk', 1130], ['through', ['next', 'engine3']],
  ['walk', 790], ['use', 'valve'], ['step', 150], ['walk', 480], ['use', 'crate'], ['step', 45], ['walk', 565], ['use', 'crate'], ['step', 45], ['walk', 400], ['use', 'm1'], ['step', 45], ['walk', 905], ['use', 'bell'], ['walk', 790], ['use', 'valve'], ['until', solved('engine3-lock')], ['step', 150],
  ['walk', 400], ['use', 'm1'], ['step', 45], ['walk', 380], ['leap', [285, 345]], ['use', 'm2'], ['step', 45], ['use', 'm2'], ['until', solved('engine3')], ['step', 120], ['walk', 420], ['step', 30], ['walk', 1130], ['through', ['next', 'square']],
];
/* v92 城門矮拱：大門旁的石座拿獸印（用遊戲自己的走路與按上），化成狼從石座這一頭鑽過去 */
async function arch(page) {
  await T(page, 'walk', 815); await T(page, 'step', 30); await T(page, 'use', 'ability-wolf'); /* 不清怪：右半邊的怪隔著歇腳間缺口，追過去會掉下去 */
  await run(page, () => T.wake());
  await page.waitForFunction(() => battleScene.quest.phase === 'explore', null, { timeout: 15000 });
  await run(page, () => battleScene.loadFormArt('wolf'));
  await run(page, () => T.freeze());
  await T(page, 'walk', 815);
  await run(page, () => { const s = battleScene; s.face = 1; s.transform('狼'); });
  await T(page, 'until', ["T.q().routeDone('court-arch')&&battleScene.form==='人'", 300]);
  await T(page, 'step', 30);
}
/* 前庭 → 內門機房 → 廣場 → 出題 → 對戰 → 結算 */
async function square(page, lap) {
  await T(page, 'until', ["T.q().phase==='explore'&&T.q().gateOpen", 1200]);
  await T(page, 'step', 60);
  if (await run(page, () => battleScene.hero.x > 1830)) { await T(page, 'walk', 1860); await T(page, 'hop', 1640); } /* 從回聲橋掉下來的位置往大門走，跳過歇腳間缺口 */
  await arch(page); await T(page, 'walk', 965); await through(page, 'gate', 'engine1');
  await puzzles(page, ENGINE); await lap?.('內門機房');
  await T(page, 'walk', await run(page, () => T.q().data.bossX));
  await T(page, 'use', 'statue'); await T(page, 'talkThrough'); await T(page, 'answer', true);
  await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough');
  await T(page, 'until', ["T.q().phase==='fight'", 900]);
  await T(page, 'fight');
}

const times = {};
for (const job of JOBS) test('v83 全程：' + job + ' 除了城門矮拱化一次狼，不變身、不二段跳，從吊橋走到打贏領獎', { timeout: 420000 }, async t => {
  const page = await open(t, { job });
  await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge'); await run(page, () => T.freeze());
  assert.deepEqual(await run(page, () => [TRIAL.on, AIR_JUMP.trial, ZONES.on, S.relics && Object.values(S.relics).some(Boolean)]), [false, false, true, false]);
  const part = {}; let mark = 0;
  const lap = async name => { const f = await run(page, () => T.frames); part[name] = +((f - mark) / 60).toFixed(1); mark = f; };
  await run(page, () => { T.frames = 0; });
  for (const [name, ops] of Object.entries(ROUTES)) { await puzzles(page, ops); await lap(name); }
  assert.deepEqual([(await world(page)).keys.sort(), await run(page, () => T.q().phase)], [['bell', 'drop', 'moon'], 'scene'], '第三把鑰匙回到前庭：先看開門');
  /* 鏡頭帶到城門，演完回到主角身上 */
  const cam = await run(page, () => {
    const c = battleScene.cameras.main, gate = 965, seen = []; let i = 0;
    for (; i < 900 && T.q().phase !== 'explore'; i++) { T.step(); seen.push(Math.abs(c.midPoint.x - gate)); }
    T.step(90); return { closest: Math.min(...seen), hero: Math.abs(c.midPoint.x - battleScene.hero.x), phase: T.q().phase };
  });
  assert.ok(cam.closest < 120 && cam.hero < 500 && cam.phase === 'explore', JSON.stringify(cam)); /* 主角在房間最右邊時鏡頭頂到邊，人仍在畫面裡 */
  await square(page, lap); await lap('廣場與對戰');
  const got = await run(page, () => ({ lit: S.lit.slice(), xp: S.hero.xp, lv: S.hero.lv, shards: S.moonShards, gear: S.equipment.length, job: S.jobPass }));
  assert.deepEqual([got.lit, got.gear >= 1, got.job], [['pro-01'], true, true]);
  await T(page, 'primary'); await T(page, 'primary'); await T(page, 'button', '往前庭走'); await run(page, () => { T.step(20); T.wake(); }); await inRoom(page, 'engine1'); await run(page, () => T.freeze()); await enter(page, 'court', 'side-engine'); await T(page, 'walk', 1860); await T(page, 'hop', 1640);
  const total = +Object.values(part).reduce((a, b) => a + b, 0).toFixed(1);
  times[job] = { total, ...part }; t.diagnostic(job + ' 最短通關（秒，不含讀對話）：' + JSON.stringify(times[job]));
  assert.ok(total > 90 && total < 900, String(total)); /* 只是防呆；實際秒數看 diagnostic */
});

/* 直接站到廣場（前面的路在全程測試走過了） */
async function toSquare(page) {
  await run(page, () => { startQuest('pro-01'); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, null, { timeout: 30000 });
  if (await run(page, () => battleScene.quest.key === 'square')) { await run(page, () => T.freeze()); return; } /* 來過了：直接回到廣場 */
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved.push('bridge', 'gate'); w.keys.push('drop', 'moon', 'bell'); });
  await enter(page, 'square', 'back');
}
const toFight = async page => {
  await run(page, () => T.q().meetStatue()); await T(page, 'talkThrough'); await T(page, 'answer', true);
  await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
};
const BOSS = () => [battleScene.quest.phase, battleScene.boss.getData('hp'), battleScene.quest.maxhp, battleScene.quest.lampReady];

test('v83 出題：答錯補一句扣回機關；答對記錄次數；戰敗立刻再戰或回入口都不必重答', { timeout: 200000 }, async t => {
  const page = await open(t); await toSquare(page);
  await run(page, () => T.q().meetStatue()); await T(page, 'talkThrough');
  assert.equal(await run(page, () => T.q().deal.length), 4);
  await T(page, 'answer', false);
  const wrong = await run(page, () => [document.querySelector('#questUi .q-tie')?.textContent || '', T.q().q.pass, Object.values(SQUARE_TIES).length, document.querySelector('#questUi').textContent.includes('先去看看那四樣東西')]);
  assert.ok(wrong[0].length > 10); assert.deepEqual(wrong.slice(1), [false, 14, false]);
  await T(page, 'primary'); await T(page, 'answer', true);
  await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
  const study = await run(page, () => S.study['pro-01']);
  assert.deepEqual([study.first[0], study.miss], [false, 1], '首次答錯、錯一次');
  const lose = async () => { await run(page, () => { delete Castle.world().savepoint; /* v96 解謎房一進門就記住復活點；這裡驗的是還沒有存檔點時的敗北卡 */ battleScene.invulnUntil = 0; battleScene.hp = 1; battleScene.hurtHero(999, -1); }); await T(page, 'until', ["QuestUi.mode==='card'", 1200]); };
  await lose(); await T(page, 'button', '立刻再戰');
  await T(page, 'until', ["T.q().phase==='fight'", 900]); assert.equal(await run(page, () => battleScene.hp === battleScene.maxhp), true);
  await lose(); await T(page, 'button', '回守衛廳入口'); await run(page, () => { T.wake(); }); await inRoom(page, 'square'); await run(page, () => T.freeze());
  assert.deepEqual(await run(page, () => [T.q().phase, T.q().q.pass, battleScene.hero.x < 320, S.study['pro-01'].lose]), ['explore', true, true, 2]);
  await run(page, () => T.q().meetStatue()); await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
  assert.equal(await run(page, () => QuestUi.open), false, '不必重答');
});

test('v83 吊燈：守衛蓄力時敲拉桿打斷並砸暈；平常敲沒用；冷卻約 18 秒；不用也打得過', { timeout: 200000 }, async t => {
  const page = await open(t); await toSquare(page); await toFight(page);
  await run(page, () => { battleScene.hurtHero = () => {}; });
  assert.equal(await run(page, () => { const q = T.q(); for (let i = 0; i < 900 && q.lampWindow; i++) T.step(); T.put(q.lever.x); q.use(q.lever); T.step(5); return q.lampReady && !q.act?.lamp; }), true, '沒在蓄力時拉不動');
  const hit = await run(page, () => {
    const q = T.q(); let i = 0; for (; i < 1800 && !q.lampWindow; i++) { T.put(360); T.step(); }
    if (!q.lampWindow) return 'no window';
    const name = q.act.name, glow = (T.step(2), q.lampGlow.alpha), tip = document.getElementById('tutorialMsg').textContent;
    T.put(q.lever.x); T.step(30); if (!q.lampWindow) return 'window gone ' + name;
    const before = battleScene.boss.getData('hp'); q.use(q.near()); T.step(40);
    return { name, glow: glow > .5, tip, stage: q.act?.stage, lamp: q.act?.lamp, ready: q.lampReady, hpSame: battleScene.boss.getData('hp') === before };
  });
  assert.ok(['charge', 'slam'].includes(hit.name), JSON.stringify(hit));
  assert.deepEqual([hit.glow, hit.stage, hit.lamp, hit.ready, /吊燈/.test(hit.tip)], [true, 'open', 'stun', false, true], JSON.stringify(hit));
  /* 砸暈時打得到 */
  assert.equal(await run(page, () => { const hp = battleScene.boss.getData('hp'); for (let i = 0; i < 40; i++) { T.strikeAt(battleScene.boss.x, i); T.step(); } BattleInput.axisX = 0; return battleScene.boss.getData('hp') < hp; }), true);
  assert.equal(await run(page, () => { const q = T.q(); let n = 0; while (!q.lampReady && n < 1500) { T.step(); n++; } return n > 600 && n < 1100; }), true, '約 18 秒後吊好');
  /* 普通攻擊敲拉桿也算 */
  const swung = await run(page, () => {
    const q = T.q(); let i = 0; for (; i < 1800 && !q.lampWindow; i++) { T.put(360); T.step(); }
    T.put(q.lever.x - 60); battleScene.face = 1; BattleInput.attackTap = 1; for (let j = 0; j < 30 && !q.act?.lamp; j++) T.step(); return q.act?.lamp || 'none';
  });
  assert.ok(['fall', 'stun'].includes(swung), swung);
  await run(page, () => { delete battleScene.hurtHero; });
});

for (const [name, setup, expect] of [
  ['已點亮', () => { S.quest = validQuest({ 'pro-01': { talk: true, found: ['clock', 'mirror', 'lamp', 'dovecote'], pass: false, lose: 0 } }); S.lit = ['pro-01']; }, 'bridge'],
  ['答對待戰', () => { S.quest = validQuest({ 'pro-01': { talk: true, found: ['clock', 'mirror', 'lamp', 'dovecote'], pass: true, lose: 1 } }); }, 'square'],
  ['只查了一部分線索', () => { S.quest = validQuest({ 'pro-01': { talk: true, found: ['clock', 'mirror'], pass: false, lose: 0 } }); S.clues = []; }, 'bridge'],
]) test('v83 舊存檔（' + name + '）', { timeout: 150000 }, async t => {
  const page = await open(t);
  await run(page, `(${setup.toString()})(); save(true); startQuest('pro-01')`);
  await inRoom(page, expect); await run(page, () => T.freeze());
  const w = await world(page);
  assert.deepEqual(w.keys, [], '舊線索不換成鑰匙');
  if (expect === 'square') {
    assert.equal(await run(page, () => T.q().q.pass), true);
    await run(page, () => T.q().meetStatue()); await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
    return;
  }
  if (name === '已點亮') {
    assert.ok(w.solved.includes('bridge'), '吊橋是放下的');
    await enter(page, 'court', 'toBridge'); assert.equal(await run(page, () => T.q().gateOpen), true);
    await T(page, 'walk', 965); await through(page, 'gate', 'engine1'); await enter(page, 'engine1', 'to-square'); await through(page, 'to-square', 'square');
    assert.ok(await run(page, () => T.q().retired && !T.q().points().some(p => p.id === 'statue')), '打贏過的守衛倒在原地，不能重複刷（使用者 2027-01-01）');
  } else {
    assert.ok(!w.solved.includes('bridge')); assert.equal(await run(page, () => S.quest['pro-01'].found.length), 2);
  }
});

test('v83 密語往返：解到一半的鑰匙、機關、寶箱換一台還在，接著從前庭走', { timeout: 200000 }, async t => {
  const page = await open(t);
  await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge'); await run(page, () => T.freeze());
  for (const name of ['吊橋', '地下水道']) await puzzles(page, ROUTES[name]);
  await T(page, 'until', ["T.q().phase==='explore'", 900]);
  const before = await run(page, () => { save(true); const w = zoneWorld('pro-01'); return { code: encodePass(JSON.parse(localStorage.getItem(AUTO_STORE)).data).code, solved: [...w.solved].sort(), keys: w.keys, short: w.short }; });
  assert.equal(before.code.replace(/-/g, '').length, 60); /* 走過大地圖之後的密語帶城堡進度（v3，60 字） */
  const other = await open(t, { start: false });
  await other.click('#btnLoad'); await other.fill('#passInput', before.code); await other.press('#passInput', 'Enter'); await other.click('#passConfirm');
  await hallReady(other);
  await run(other, () => startQuest('pro-01')); await inRoom(other, 'court');
  const w = await world(other);
  assert.deepEqual([[...w.solved].sort(), w.keys, w.short], [before.solved, before.keys, before.short]);
  assert.match(await run(other, () => T.q().goal()), /1\/3/);
});

test('v83 對戰中重新整理：回到廣場，不必重答就能再戰', { timeout: 150000 }, async t => {
  const page = await open(t); await toSquare(page); await toFight(page);
  await run(page, () => T.wake()); await page.waitForTimeout(500);
  await run(page, () => sessionStorage.removeItem('wangcheng-autoreload-at'));
  await page.reload(); await page.waitForFunction(() => preloadState.done); await page.evaluate(HARNESS);
  await inRoom(page, 'square'); await run(page, () => T.freeze());
  assert.deepEqual(await run(page, () => [T.q().phase, T.q().q.pass, S.lit.length]), ['explore', true, 0]);
  await run(page, () => T.q().meetStatue()); await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
});

test('v83 教師關閉城門：還沒點亮的進不去（按繼續也一樣），已點亮的照常', { timeout: 150000 }, async t => {
  const page = await open(t);
  await run(page, () => { Gates.data = { at: Date.now(), classes: { [S.cls]: [] } }; Gates.partial = null; Gates.entered.clear(); gatesChanged(); startQuest('pro-01'); });
  await page.waitForTimeout(500);
  assert.deepEqual(await run(page, () => [battleScene.quest.key, /老師還沒開放/.test(document.getElementById('tutorialMsg').textContent)]), ['trunk-hall', true]); /* 沒有長廊：被擋下就留在主幹 */
  await run(page, () => { S.lit = ['pro-01']; save(true); startQuest('pro-01'); });
  await inRoom(page, 'bridge');
});

/* ===== 舊城門流程（quest-v72）的檢查，在廣場新流程各驗一次 ===== */
const win = async page => {
  await run(page, () => { battleScene.hurtHero = () => {}; });
  await run(page, () => T.wake());
  await run(page, () => battleScene.damageBoss(1040, 1, true));
  assert.equal(await run(page, () => battleScene.quest.shield), true, '半血怒吼時打不動');
  await page.waitForFunction(() => !battleScene.quest.shield); await run(page, () => battleScene.damageBoss(9999, 1, true));
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 }); await run(page, () => T.freeze());
};

test('v83 廣場：四件兩類各兩件、沒選完不能送出；一定要打贏；獎勵只給一次、第二拍有生活例子與對照表；回來守衛不再出現', { timeout: 200000 }, async t => {
  const page = await open(t); await toSquare(page);
  await run(page, () => T.q().meetStatue()); await T(page, 'talkThrough');
  assert.deepEqual(await run(page, () => [T.q().deal.length, T.q().deal.filter(i => i.far).length, document.querySelector('.q-submit').disabled]), [4, 2, true]);
  await T(page, 'answer', true);
  assert.deepEqual(await run(page, () => [questState('pro-01').pass, S.lit.length, S.moonShards || 0]), [true, 0, 0], '答對只是取得挑戰資格');
  await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
  const before = await run(page, () => ({ hp: battleScene.boss.getData('hp'), xp: S.hero.xp, lv: S.hero.lv }));
  assert.equal(before.hp, 2000);
  await win(page);
  const got = await run(page, () => ({ lit: [...S.lit], pass: questState('pro-01').pass, gear: S.equipment.length, shards: S.moonShards, xp: S.hero.xp, lv: S.hero.lv, text: document.getElementById('questUi').textContent }));
  assert.deepEqual([got.lit, got.pass, (got.text.match(/經驗/g) || []).length], [['pro-01'], false, 1]);
  assert.ok(got.gear > 0 && got.shards > 0 && (got.lv > before.lv || got.xp > before.xp));
  await T(page, 'primary'); assert.match(await run(page, () => document.querySelector('.q-core').textContent), /手機[\s\S]*連線/);
  const notes = await run(page, () => questNotesHtml()), OLD = ['自鳴鐘', '石油燈', '傳訊水鏡', '信鴿架'], NEW = ['閥門', '鏡子', '城裡的鐘', '望塔回光', '遠方的鐘'];
  assert.match(notes, /本機[\s\S]*伺服器/);
  assert.deepEqual([NEW.filter(w => !notes.includes(w)), OLD.filter(w => notes.includes(w))], [[], []], '課堂筆記寫的是守衛廳這一版');
  const off = await run(page, () => { ZONES.on = false; const html = questNotesHtml(); ZONES.on = true; return html; });
  assert.deepEqual([OLD.filter(w => !off.includes(w)), off.includes('望塔回光')], [[], false], '關掉開關才用舊表');
  await T(page, 'primary'); await T(page, 'button', '回到主幹'); await run(page, () => T.wake()); await inRoom(page, 'trunk-hall'); /* v94：今天記住→接下來→按鈕 */
  await toSquare(page);
  assert.ok(await run(page, () => T.q().retired && !T.q().points().some(p => p.id === 'statue')));
  assert.deepEqual(await run(page, () => [S.lit.length, S.moonShards]), [1, got.shards]);
});

test('v83 打贏之前，吊橋到廣場的畫面上沒有課本名詞；解謎進度跟著紀錄格與班級', { timeout: 150000 }, async t => {
  const page = await open(t); await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge');
  const words = /本機|伺服器|網域|協定|瀏覽器|網址|HTTP/i;
  const text = () => run(page, () => document.getElementById('scr-game').innerText + battleScene.children.list.filter(o => o.type === 'Text' && o.visible).map(o => o.text).join());
  assert.doesNotMatch(await text(), words);
  await run(page, () => { T.freeze(); });
  for (const key of ['court', 'tower1', 'tower2', 'tower3', 'water1', 'water2', 'water3', 'belfry1', 'belfry2', 'belfry3', 'engine1', 'engine2', 'engine3', 'square']) {
    await enter(page, key); await run(page, () => T.step(30)); assert.doesNotMatch(await text(), words, key);
  }
  await run(page, () => T.q().meetStatue()); assert.doesNotMatch(await text(), words, '石像開場');
  await T(page, 'talkThrough'); await run(page, () => QuestUi.close());
  await run(page, () => { zoneWorld('pro-01').solved.push('tower1'); save(true); saveToSlot(0); applyClass('203'); });
  assert.deepEqual(await run(page, () => zoneWorld('pro-01').solved), []);
  await run(page, () => applyClass('112')); assert.deepEqual(await run(page, () => zoneWorld('pro-01').solved), ['tower1']);
  await run(page, () => { zoneWorld('pro-01').solved = []; loadFromSlot(0); }); assert.deepEqual(await run(page, () => zoneWorld('pro-01').solved), ['tower1']);
});

for (const [w, h] of [[667, 375], [844, 390]]) test(`v83 手機 ${w}×${h}：廣場的對話、出題、答錯、結算三顆鈕都在畫面內；作答時看得到血條、戰鬥鍵讓開`, { timeout: 150000 }, async t => {
  const page = await open(t, { phone: [w, h] }); await toSquare(page);
  const check = async what => assert.deepEqual(await run(page, () => {
    const out = [];
    for (const e of document.querySelectorAll('#questUi button,#questUi p,#questUi h2,#questUi h3,#questUi li,#questUi img')) {
      if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), n = (e.textContent.trim() || e.src || '').slice(0, 14);
      if (r.left < -.5 || r.right > innerWidth + .5 || r.top < -.5 || r.bottom > innerHeight + .5) out.push('超出 ' + e.tagName + n);
      if (e.scrollWidth > e.clientWidth + 1) out.push('字被切 ' + e.tagName + n);
      if (e.tagName === 'BUTTON' && r.height < 43.5) out.push('太小 ' + n + r.height);
    }
    return out;
  }), [], what);
  await run(page, () => T.q().meetStatue()); await check('對話'); await T(page, 'talkThrough'); await check('出題');
  assert.deepEqual(await run(page, () => [getComputedStyle(document.getElementById('domHud')).visibility, getComputedStyle(document.getElementById('tAtk')).visibility]), ['visible', 'hidden']);
  await T(page, 'answer', false); await check('答錯'); await T(page, 'primary'); await T(page, 'answer', true);
  await T(page, 'until', ["QuestUi.mode==='say'||T.q().phase==='fight'", 900]); await T(page, 'talkThrough'); await T(page, 'until', ["T.q().phase==='fight'", 900]);
  await win(page); await check('結算'); await T(page, 'primary'); await check('結算第二拍'); await T(page, 'primary'); await check('接下來');
  assert.deepEqual(await run(page, () => [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent)), ['往前庭走', '回到主幹', '查看裝備']);
});

test('v83 配樂跟著新流程走：解謎區 gate（v94 城門專屬曲）；出題變小聲又變悶、對話退一步；開打 battle、打贏 win；回前庭 gate', { timeout: 150000 }, async t => {
  const page = await open(t, { sound: true });
  const playing = name => page.waitForFunction(n => Music.playing === n, name, { timeout: 20000 });
  /* 藍牙耳機的通話模式只有 16 kHz，濾波器最高只能開到 8000，所以「全開」要看輸出裝置 */
  const lv = () => run(page, async () => { await new Promise(r => setTimeout(r, 1200)); return { g: Music.voice.gain.gain.value, f: Music.voice.filter.frequency.value, open: Math.min(9000, Music.voice.filter.context.sampleRate / 2 - 1), n: Music.playing }; });
  const at = async key => { await run(page, k => Zones.enter(k, 'back'), key); await inRoom(page, key); };
  await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge'); await playing('gate');
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved.push('bridge', 'gate'); w.keys.push('drop', 'moon', 'bell'); });
  for (const key of ['tower1', 'water1', 'belfry1', 'court']) { await at(key); await playing('gate'); }
  await at('square'); await playing('gate'); const walk = await lv();
  await run(page, () => T.q().meetStatue()); await page.waitForFunction(() => QuestUi.mode === 'say'); const talk = await lv();
  await run(page, () => T.talkThrough()); await page.waitForFunction(() => QuestUi.open && QuestUi.mode !== 'say'); const quiz = await lv();
  assert.ok(quiz.g < walk.g * .5 && quiz.f < 2000 && walk.f > walk.open && quiz.n === 'gate', JSON.stringify([walk, quiz]));
  assert.ok(talk.g < walk.g * .8 && talk.g > quiz.g * 1.3 && talk.f > talk.open && talk.n === 'gate', JSON.stringify([walk, talk, quiz]));
  await run(page, () => { T.answer(true); }); await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 20000 }); await run(page, () => T.talkThrough());
  await page.waitForFunction(() => T.q().phase === 'fight', null, { timeout: 20000 }); await playing('battle');
  await run(page, () => { battleScene.hurtHero = () => {}; battleScene.damageBoss(1040, 1, true); });
  await page.waitForFunction(() => !battleScene.quest.shield); await run(page, () => battleScene.damageBoss(9999, 1, true));
  await playing('win');
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  await T(page, 'primary'); await T(page, 'primary'); await T(page, 'button', '往前庭走'); await inRoom(page, 'engine1'); await playing('gate');
});

test('v83 城門三支程式缺任何一支：首頁提示更新、進場與讀檔續玩都跳重新載入、存檔原封不動；補齊就回到原處', { timeout: 300000 }, async t => {
  const page = await open(t);
  await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge'); await run(page, () => T.freeze());
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved.push('bridge'); w.keys.push('moon'); });
  await enter(page, 'water2', 'back');
  await run(page, () => { save(true); saveToSlot(0); flushAuto(); });
  const kept = p => run(p, () => { const a = JSON.parse(localStorage.getItem(AUTO_STORE)).data, s = readSlots()[0].data; return JSON.stringify([a.resumeAt, a.classes[a.cls].quest['pro-01'], s.classes[s.cls].quest['pro-01']]); });
  const before = await kept(page), ctx = page.context();
  assert.match(before, /water2/);
  await page.close({ runBeforeUnload: true });
  const errors = [];
  const reopen = async missing => {
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await prepare(p);
    if (missing) await p.route('**/' + missing + '*', r => r.fulfill({ status: 404, body: '' }));
    await p.goto('http://localhost'); await p.waitForFunction(() => preloadState.done);
    return p;
  };
  const reload = async p => {
    await p.waitForFunction(() => !document.getElementById('roomPanel').classList.contains('hidden'), null, { timeout: 30000 });
    assert.deepEqual(await run(p, () => [$('roomPanel').dataset.failed, $('roomQuest').textContent, $('roomNote').textContent.includes('沒有載入完整'), !!battleScene.quest]), ['1', '重新載入', true, false]);
    await p.click('#roomBack');
  };
  for (const file of ['js/rooms/zones.js', 'js/zones/zones-rooms.js', 'js/zones/zones-square.js', 'js/rooms/zone-guard.js']) {
    const p = await reopen(file);
    assert.deepEqual(await run(p, () => [document.getElementById('updateNotice').open, canStartQuest('pro-01')]), [true, false], file);
    await p.click('#updateNotice button[type=submit]');
    await p.click('#btnContinue'); await reload(p); /* 接著上次 */
    await run(p, () => loadFromSlot(0)); await p.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && !enteringExplore && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 }); /* 翻開旅誌讀第 1 格，再走進城門；缺分區程式時退回舊長廊 */
    assert.equal(await run(p, () => CASTLE.on), false, '缺分區程式：整套退回長廊');
    assert.equal(await run(p, () => canStartQuest('pro-02')), true, '缺分區程式只擋城門');
    await run(p, () => startQuest('pro-01')); await reload(p);
    assert.equal(await kept(p), before, file);
    await p.close({ runBeforeUnload: true });
  }
  /* 缺 zones.js 或 zone-guard.js 時，接在後面的城門程式會因為找不到它而出錯，其他錯誤不可以有 */
  assert.deepEqual(errors.filter(e => !/^(ZONES|ZONE_[A-Z]+|zone[A-Z]\w*|ZoneRoom|GuardRoom) is not defined$/.test(e)), []);
  const p = await reopen(null);
  assert.equal(await run(p, () => document.getElementById('updateNotice').open), false);
  await p.click('#btnContinue'); await inRoom(p, 'water2');
  assert.deepEqual(await run(p, () => [zoneWorld('pro-01').keys, zoneWorld('pro-01').solved.includes('bridge')]), [['moon'], true]);
});

test('v83 守衛作答與提示次數：連錯三次第四次對＝首次錯、作答 4、提示 2；重整、紀錄格、切班、冒險證明都在；舊紀錄顯示未知', { timeout: 250000 }, async t => {
  const page = await open(t); await toSquare(page);
  await run(page, () => T.q().meetStatue()); await T(page, 'talkThrough');
  const hints = [];
  for (let i = 0; i < 3; i++) {
    await T(page, 'answer', false);
    hints.push(await run(page, () => !!document.querySelector('#questUi .q-hint'))); await T(page, 'primary');
  }
  assert.deepEqual(hints, [false, true, true]);
  await T(page, 'answer', true);
  const WANT = { first: [false], miss: 3, lose: 0, tries: 4, hints: 2 };
  const study = p => run(p, () => S.study['pro-01']);
  assert.deepEqual(await study(page), WANT);
  const proof = p => run(p, () => { openProof(); const text = document.querySelector('#proofLamps li').textContent; closeProof(); return text; });
  assert.match(await proof(page), /^城門未點亮作答 4・提示 2$/);
  await run(page, () => { save(true); saveToSlot(0); T.wake(); }); await page.waitForTimeout(500);
  await run(page, () => sessionStorage.removeItem('wangcheng-autoreload-at'));
  await page.reload(); await page.waitForFunction(() => preloadState.done); await page.evaluate(HARNESS); await inRoom(page, 'square');
  assert.deepEqual(await study(page), WANT, '重新整理後還在');
  const other = await run(page, () => { applyClass('203'); const there = JSON.stringify(S.study['pro-01']); applyClass('112'); return [there, S.study['pro-01'].tries]; });
  assert.deepEqual(other, [JSON.stringify({ first: [null], miss: 0, lose: 0 }), 4], '切班各記各的');
  assert.deepEqual(await run(page, () => { const s = readSlots()[0].data; return s.classes[s.cls].study['pro-01']; }), WANT, '紀錄格');
  await run(page, () => { S.study['pro-01'] = validStudy()['pro-01']; loadFromSlot(0); }); await hallReady(page);
  assert.deepEqual(await study(page), WANT, '讀回紀錄格');
  /* 舊紀錄：以前答過但沒記次數。不可顯示 0，之後再答也不從半路開始數 */
  await run(page, () => { S.study['pro-01'] = { first: [false], miss: 2, lose: 0 }; });
  assert.match(await proof(page), /次數未知$/);
  await run(page, () => { S.quest['pro-01'].pass = false; }); await toSquare(page);
  await run(page, () => T.q().meetStatue()); await T(page, 'talkThrough'); await T(page, 'answer', true);
  assert.deepEqual(await study(page), { first: [false], miss: 2, lose: 0 });
  await run(page, () => { S.lit = ['pro-01']; S.study['pro-01'] = validStudy()['pro-01']; });
  assert.match(await proof(page), /已點亮次數未知$/, '舊檔已點亮、沒有紀錄');
});
