/* v85 信使大廳（送信管）：十房實機照最短解走完（三職、不變身不二段跳）、接主幹與城門、守衛戰、存檔與重開、舊存檔、老師開關、密語、手機不被擋。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async j => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
/* 從地圖卡／主幹大門進大廳（真的走一次 startQuest → 分區 enter）：從主幹來的一律是第 1 房 */
async function enterHall(page, room) {
  await page.evaluate(() => startQuest('pro-02'));
  await inRoom(page, 'hall-1');
  if (room) await go(page, room);
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
/* 用方向鍵走到 x（跟玩家一樣） */
/* v95 地上多了往下的缺口：路上有開著的缺口就像玩家一樣助跑跳過去 */
async function clearHole(page, to) {
  const hole = await page.evaluate(x => {
    const s = battleScene, a = s.hero.x;
    if (!s.hero.body.blocked.down || Math.abs(s.hero.body.bottom - GROUND_Y) > 4) return null;
    const H = (s.quest.passage?.holes || []).find(h => !h.up && !h.cage && !Passage.why(s.quest, h.op) && h.y >= GROUND_Y - 1 && (h.op.x - a) * (x - h.op.x) > 0);
    return H ? H.op.x : null;
  }, to);
  if (hole === null) return;
  const d = Math.sign(to - hole), key = d > 0 ? 'ArrowRight' : 'ArrowLeft';
  await walk(page, hole - d * 170);
  const past = x => page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, d], { polling: 'raf', timeout: 8000 });
  await page.keyboard.down(key); await past(hole - d * 100);
  await page.keyboard.down('Space'); await past(hole + d * 100);
  await page.keyboard.up('Space'); await page.keyboard.up(key);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.x) < 5, null, { timeout: 8000 });
}
async function walk(page, x) {
  await clearHole(page, x);
  for (let i = 0; i < 6; i++) {
    const at = await page.evaluate(() => battleScene.hero.x);
    if (Math.abs(at - x) < 30) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    try { await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 18 : battleScene.hero.x <= to + 18, [key, x], { polling: 'raf', timeout: 15000 }); }
    catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.quest?.key, battleScene.quest?.phase, battleScene.quest?.locked, QuestUi.open, QuestUi.mode, battleScene.mode]))); }
    await page.keyboard.up(key);
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail('走不到 x=' + x);
}
/* 一直按著走到下一房（走邊緣換房） */
async function edge(page, key, dir) {
  const arrow = dir === 'left' ? 'ArrowLeft' : 'ArrowRight';
  await clearHole(page, dir === 'left' ? -1e5 : 1e5);
  await page.keyboard.down(arrow);
  try { await page.waitForFunction(k => battleScene?.quest?.key === k, key, { timeout: 30000 }); }
  catch (e) { assert.fail(`走不到 ${key}：` + await page.evaluate(() => JSON.stringify([battleScene.quest?.key, battleScene.hero.x, battleScene.quest?.phase]))); }
  finally { await page.keyboard.up(arrow); }
  await inRoom(page, key);
}
/* v95 上下房改用缺口與石台：精準走到 x、按住跳到台面、跳進頂口 */
async function stepTo(page, x) {
  const d = Math.sign(x - await page.evaluate(() => battleScene.hero.x)); if (!d) return;
  const key = d < 0 ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down(key);
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, d], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key); await page.waitForTimeout(60);
}
async function climb(page, steps, holeX, room) {
  for (const [from, to, top] of steps) {
    await stepTo(page, from);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
    await page.keyboard.down('Space'); await stepTo(page, to); await page.waitForTimeout(250); await page.keyboard.up('Space');
    await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 });
  }
  await stepTo(page, holeX);
  await page.waitForFunction(() => battleScene.time.now >= (battleScene.quest.edgeLockUntil || 0));
  await page.keyboard.down('Space');
  try { await inRoom(page, room); } finally { await page.keyboard.up('Space'); }
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const idle = page => page.waitForFunction(() => { const q = battleScene.quest; return !q.puzzle?.host.running && q.phase !== 'scene' && !q.locked && !q.busy; }, null, { timeout: 20000 });
/* v92：能力要從房裡的石座拿（進來時身上沒有） */
async function claim(page, key) {
  assert.equal(await page.evaluate(k => abilityOwned(k), key), false, '走到這裡以前還沒有這個能力');
  await page.waitForFunction(k => !!battleScene.quest.thing('ability-' + k)?.use, key, { timeout: 15000 });
  await press(page, 'ability-' + key);
  await page.waitForFunction(k => abilityOwned(k) && battleScene.quest.phase !== 'scene' && !battleScene.quest.thing('ability-' + k).use, key, { timeout: 15000 });
  await idle(page);
}
const thingX = (page, id) => page.evaluate(i => battleScene.quest.thing(i).x, id);
/* 走到一個東西前按上 */
async function press(page, id) {
  await idle(page);
  await walk(page, await thingX(page, id));
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
}
/* 走到一個機關前按上，確認盤面真的動了 */
async function use(page, id) {
  await idle(page);
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  await press(page, id);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state !== before, null, { timeout: 5000 }); /* 掉球那一趟盤面沒變，看狀態物件換了沒 */
  await idle(page);
}
/* 搭第 7 房的升降台換一層（或在樓上把它叫回來） */
async function ride(page) {
  await idle(page);
  await page.evaluate(() => { window.before = [battleScene.quest.up, battleScene.quest.puzzle.host.state]; });
  await press(page, 'lift');
  await page.waitForFunction(() => battleScene.quest.up !== before[0] || battleScene.quest.puzzle.host.state !== before[1], null, { timeout: 8000 });
  await idle(page);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
}
/* 照盤面給的下一步做：機關就按、要換層就搭升降台、要過管閘就走過去 */
async function step(page) {
  await idle(page);
  const { a, id, floor, up } = await page.evaluate(() => {
    const q = battleScene.quest, h = q.puzzle.host, a = h.next(), id = q.puzzle.view.thingFor(a, h.state), t = q.thing(id);
    return { a, id, floor: h.state.position, up: !!q.up, base: t?.base };
  });
  if (a.startsWith('walk:')) {
    if (a === 'walk:upper' || (a === 'walk:floor' && up)) return ride(page);
    await walk(page, a === 'walk:annex' ? 560 : 760); /* 管閘 x=660 兩邊 */
    await page.waitForFunction(f => battleScene.quest.puzzle.host.state.position !== f, floor, { timeout: 5000 });
    return;
  }
  if (id === 'lift') return ride(page);
  return use(page, id);
}
async function solveRoom(page, key) {
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate(k => zoneWorld('pro-02').solved.includes(k), key)) return i;
    await step(page);
    await page.waitForTimeout(60);
  }
  assert.fail(key + ' 走了 40 步還沒解開：' + await page.evaluate(() => JSON.stringify(battleScene.quest.puzzle.host.state)));
}
const shortest = page => page.evaluate(() => { const h = battleScene.quest.puzzle.host; return ZonePuzzle.solve(h.logic, +battleScene.quest.key.slice(5), h.state, {}); });
const world = page => page.evaluate(() => zoneWorld('pro-02'));
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));

test('v85 大廳：分區資料檢查通過、素材、音效與程式列進離線清單', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-02');
    const sfx = ['pipe-turn', 'ball-send', 'ball-roll', 'ball-drop', 'desk-bell', 'reply-in', 'gate-valve', 'puzzle-solved', 'chest-open', 'room-reset'];
    return { check: Castle.check(), rooms: Object.keys(z.rooms), built: Object.keys(z.rooms).filter(k => z.rooms[k].built && ZONES.rooms[k]), tex: Object.values(HALL_TEX),
      sfx: sfx.map(n => SFX_FILES[n] && sfxPath(n, 1)) };
  });
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms.length, 14); /* v94 加了四間跑圖房 */
  assert.equal(r.built.length, 14);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(r.sfx.every(Boolean), '大廳音效都要登記在 SFX_FILES');
  r.tex.push(...r.sfx);
  for (const f of [...r.tex, 'puzzle-pipes.js', 'zone-puzzle.js', 'zone-guard.js', 'zone-hall-pipes.js', 'zone-hall.js']) {
    assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
    assert.ok(fs.existsSync(path.join(ROOT, f)), '沒有檔案 ' + f);
  }
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v85 十房走完（${job}，不二段跳；破管化霧飄過）：解謎、伏擊、管節、升降台、兩座櫃台、捷徑、守衛房`, { timeout: 300000 }, async t => {
    const page = await open(t, { job });
    const textures = async where => { const mb = await textureMB(page); assert.ok(mb <= 210, where + ' 貼圖 ' + mb.toFixed(1)); };
    await enterHall(page);
    await shot(page, `hall-1-${job}`);
    await edge(page, 'hall-2', 'right');
    for (const [key, next, least] of [['hall-2', 'hall-3', 3], ['hall-3', 'hall-4', 2], ['hall-4', 'hall-5', 7]]) {
      /* 還沒解：右邊走不過去 */
      await walk(page, await page.evaluate(() => battleScene.quest.data.width - 130));
      await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
      assert.equal(await page.evaluate(() => battleScene.quest.key), key, key + ' 沒解開不能過門');
      assert.ok((await shortest(page)).length >= least, key + ' 最短步數');
      await solveRoom(page, key);
      await shot(page, `${key}-${job}-solved`);
      await textures(key);
      await page.waitForTimeout(1100);
      if (key === 'hall-2') { /* v94 第 2 房出去是郵道長橋（跑圖走法在 run-v94），走到橋的盡頭接第 3 房 */
        await edge(page, 'hall-r1', 'right');
        await page.evaluate(() => { const s = battleScene; s.hero.setPosition(3400, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 3400; });
      }
      await edge(page, next, 'right');
    }
    await solveRoom(page, 'hall-5');
    await shot(page, `hall-5-${job}-solved`);
    await textures('hall-5');
    await page.waitForTimeout(1100);
    /* 進夾層郵道：偷信鬼叼走管節、叫同伴；打退以前左邊的門走不過去 */
    await page.evaluate(() => { FOES.off = false; battleScene.hurtHero = () => {}; });
    /* v93：回信送達後郵道地板縮回去，走到缺口上掉下去 */
    {
      const dir = await page.evaluate(() => battleScene.hero.x < 1270 ? 1 : -1), arrow = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(arrow);
      await page.waitForFunction(d => battleScene.quest.key === 'hall-6' || (battleScene.hero.x - 1270) * d >= -20, dir, { polling: 'raf', timeout: 20000 });
      await page.keyboard.up(arrow);
    }
    await inRoom(page, 'hall-6');
    await page.evaluate(() => { battleScene.hurtHero = () => {}; });
    await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 15000 });
    await shot(page, `hall-6-${job}-ambush`);
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.body?.enable && !m.getData('dead')), null, { timeout: 5000 });
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowLeft');
    assert.equal(await page.evaluate(() => battleScene.quest.key), 'hall-6', '伏擊沒清完不能走');
    await page.evaluate(() => { for (const m of battleScene.mobs.getChildren()) { m.setData('dead', true); m.body.enable = false; m.setVisible(false); } FOES.off = true; Lantern.off = true; });
    await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-ambush'), null, { timeout: 5000 });
    await press(page, 'nest');
    await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-pipe'), null, { timeout: 5000 });
    await page.waitForTimeout(400);
    await idle(page);
    /* v92：左邊的破管要化霧：石座拿薄紗 → 沒化霧過不去 → 化霧飄過 → 變回人 */
    await claim(page, 'mist');
    await walk(page, 270);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('ArrowLeft');
    assert.ok(await page.evaluate(() => battleScene.quest.key === 'hall-6' && battleScene.hero.x > 220), '人過不了破管');
    await page.evaluate(() => battleScene.loadFormArt('mist'));
    await page.keyboard.press('Digit3');
    await page.waitForFunction(() => battleScene.form === '霧');
    await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.quest.routeDone('hall-crack') && battleScene.hero.x < 110, null, { polling: 'raf', timeout: 15000 });
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.press('Digit3');
    await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
    await edge(page, 'hall-7', 'left');
    await solveRoom(page, 'hall-7');
    await shot(page, `hall-7-${job}-solved`);
    await textures('hall-7');
    /* 樓上的寶箱 */
    await idle(page);
    if (!await page.evaluate(() => battleScene.quest.up)) await ride(page);
    await press(page, 'hall-lift-chest');
    assert.ok((await world(page)).chests.includes('hall-lift-chest'));
    await page.waitForTimeout(400);
    await ride(page);
    await edge(page, 'hall-8', 'left');
    await press(page, 'install');
    await page.waitForFunction(() => battleScene.quest.puzzle.host.state.installed, null, { timeout: 5000 });
    await solveRoom(page, 'hall-8');
    await shot(page, `hall-8-${job}-solved`);
    await textures('hall-8');
    await page.waitForTimeout(1200);
    /* v95：推倒信櫃 → 踩露出的石台跳回郵道長橋 → 從缺口掉回來 */
    await press(page, 'shelf');
    await page.waitForFunction(() => zoneWorld('pro-02').short.includes('trunk'), null, { timeout: 8000 });
    await idle(page);
    await walk(page, 750);
    await climb(page, [[750, 640, 360], [570, 480, 250], [430, 390, 140]], 390, 'hall-r1');
    await shot(page, `shortcut-r1-${job}`);
    await page.keyboard.down('ArrowRight');
    try { await inRoom(page, 'hall-8'); } finally { await page.keyboard.up('ArrowRight'); }
    await edge(page, 'hall-9', 'left');
    await textures('hall-9');
    const w = await world(page);
    for (const f of ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8', 'hall-short']) assert.ok(w.solved.includes(f), '缺旗標 ' + f);
    assert.equal(await page.evaluate(() => S.clues.filter(c => c.startsWith('信使大廳・')).length), 4);
  });
}

test('v85 接線：主幹大門→第 1 房↔主幹；城門守衛廳↔第 1 房；守衛門鎖著；密室要變霧', { timeout: 150000 }, async t => {
  const page = await open(t);
  /* v95：底層大廳地上的缺口掉下去就是第 1 房（不是開課程面板） */
  await walk(page, 1300);
  await walk(page, 640); /* 缺口在 x500，歇腳間的缺口（x1180）照樣跳過 */
  await page.keyboard.down('ArrowLeft');
  try { await inRoom(page, 'hall-1'); } finally { await page.keyboard.up('ArrowLeft'); }
  await walk(page, 900); /* 掉下來先落在最高一階：往右走下石台、踩到地面 */
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 470) < 3);
  await press(page, 'to-guard');
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'hall-1', '守衛門鎖著');
  await page.waitForTimeout(300);
  await walk(page, 880);
  await climb(page, [[880, 760, 360], [700, 620, 250], [660, 730, 140]], 740, 'trunk-hall');
  assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x) - 500) < 150, '回到大廳缺口旁');
  /* 城門考驗過了才通 */
  await go(page, 'hall-1');
  /* v93 守衛廳的門改成左右邊緣出口：走到畫面左緣 */
  await walk(page, 90);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('ArrowLeft');
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'hall-1');
  await page.evaluate(() => { S.lit.push('pro-01'); save(true); });
  await page.keyboard.down('ArrowLeft');
  try { await inRoom(page, 'square'); } finally { await page.keyboard.up('ArrowLeft'); }
  await shot(page, 'square-hall-door');
  await page.waitForTimeout(400);
  await page.keyboard.down('ArrowRight');
  try { await inRoom(page, 'hall-1'); } finally { await page.keyboard.up('ArrowRight'); }
  /* 密室：人鑽不進去，變霧才過得了 */
  await go(page, 'hall-6');
  await page.evaluate(() => { const w = zoneWorld('pro-02'); w.solved.push('hall-ambush', 'hall-pipe'); });
  await go(page, 'hall-10'); await go(page, 'hall-6');
  await page.evaluate(() => { grantAbility('mist', 'test'); }); /* 霧穿是打贏兩關的獎勵：密室是回頭才進得去的 */
  await walk(page, 1000);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x < 1110 && battleScene.quest.key === 'hall-6'), '沒變霧穿不過空管');
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => battleScene.quest.key === 'hall-10', null, { timeout: 15000 });
  await page.keyboard.up('ArrowRight');
  await inRoom(page, 'hall-10');
  await shot(page, 'hall-10-mist');
  await press(page, 'hall-mist-chest');
  assert.ok((await world(page)).chests.includes('hall-mist-chest'));
});

test('v85 盤面跟著存檔走：離房再回來、重開遊戲都在；亂按不卡死；球在路上就離開也算數', { timeout: 200000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-4');
  const save = () => page.evaluate(() => JSON.stringify(PuzzlePipes.save(battleScene.quest.puzzle.host.state)));
  /* 固定亂數亂按 12 下，任何盤面都還解得開 */
  let seed = 85;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 12; i++) {
    const list = await page.evaluate(() => PuzzlePipes.actions(battleScene.quest.puzzle.host.state));
    if (!list.length) break;
    await use(page, list[rnd(list.length)]);
    if (!await page.evaluate(() => zoneWorld('pro-02').solved.includes('hall-4'))) assert.ok((await shortest(page))?.length, '亂按第 ' + i + ' 下之後解不開了');
  }
  await page.evaluate(() => { zoneWorld('pro-02').solved = []; zoneWorld('pro-02').puzzle = {}; save(true); });
  await go(page, 'hall-2'); await go(page, 'hall-4');
  await use(page, (await shortest(page))[0]);
  const mid = await save();
  await go(page, 'hall-2'); await go(page, 'hall-4');
  assert.equal(await save(), mid, '離房再回來盤面不變');
  await page.evaluate(() => { save(true); setInGameFlag(false); }); /* 回到主選單再讀：測試開關要在讀檔前設好 */
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; Lantern.off = true; continueGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-4' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await save(), mid, '重開遊戲盤面不變');
  /* 最後一下按下去、球還在管子裡就離開：回來要補上旗標 */
  const steps = await shortest(page);
  for (const a of steps.slice(0, -1)) await use(page, a);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, steps.at(-1)));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await go(page, 'hall-2');
  assert.equal((await world(page)).solved.includes('hall-4'), false);
  await go(page, 'hall-4');
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-4'), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => PuzzlePipes.solved(battleScene.quest.puzzle.host.state)), true);
});

test('v85 守衛房：原本的題目→必戰→打贏點亮並結算四條線索→回大廳', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-9');
  await shot(page, 'hall-9-in');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  await shot(page, 'hall-9-quiz');
  await page.waitForTimeout(300);
  const seq = await page.evaluate(() => battleScene.quest.deal.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1] + 1));
  for (const d of seq) await page.keyboard.press('Digit' + d);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.q-page-no')?.textContent === '2 / 2');
  await page.waitForTimeout(300);
  const picks = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
  for (const d of picks) await page.keyboard.press('Digit' + d);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-02').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
  await shot(page, 'hall-9-fight');
  assert.ok(await textureMB(page) <= 210, '戰鬥中貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-02')));
  await shot(page, 'hall-9-card');
  const text = await page.textContent('#questUi');
  for (const word of ['寫信台', '送信筒', '遠方櫃台', '回信匣']) assert.ok(text.includes(word), '結算缺線索 ' + word);
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.evaluate(b => { if (![...document.querySelectorAll('#questUi button')].some(x => x.textContent === b)) document.querySelector('#questUi .primary').click(); }, '回大廳看看'); /* v94 結算多一頁「接下來」 */
  await page.waitForFunction(b => performance.now() >= QuestUi.lock && [...document.querySelectorAll('#questUi button')].some(x => x.textContent === b), '回大廳看看', { timeout: 8000 });
  await shot(page, 'hall-9-result');
  await page.waitForTimeout(600);
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回大廳看看').click(); });
  await inRoom(page, 'hall-1');
});

test('v85 舊存檔已點亮信使大廳：進大廳不被丟進守衛房、門都開著、機關照樣能玩', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-02'); save(true); });
  await enterHall(page, 'hall-2');
  assert.equal((await world(page)).solved.includes('hall-2'), false);
  await use(page, (await shortest(page))[0]); /* 機關可自由玩 */
  await edge(page, 'hall-r1', 'right'); /* 沒解開也走得過去：出去是郵道長橋 */
  await go(page, 'hall-1');
  await press(page, 'to-guard');
  await inRoom(page, 'hall-9');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

test('v85 老師開關與密語：只開大廳進得去、只開城門進不去；大廳進度寫得進密語', { timeout: 120000 }, async t => {
  const page = await open(t);
  const gate = list => page.evaluate(l => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: l }, columns: ['班級', '城門', '信使大廳'] }; gatesChanged(); }, list);
  await gate(['pro-01']);
  const shut = await page.evaluate(() => [Castle.isOpen('pro-02'), Castle.resolveTarget('pro-02', 'hall-2').fallback, !!Gates.closed('pro-02')]);
  assert.deepEqual(shut, [false, true, true]);
  await gate(['pro-02']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-02'), Castle.isOpen('pro-01')]), [true, false]);
  await enterHall(page, 'hall-2');
  await solveRoom(page, 'hall-2');
  const r = await page.evaluate(() => {
    syncClass();
    const { code } = encodePass(S), back = decodePass(code).c.castle.zones['pro-02'];
    return { solved: back.solved, seen: back.seen, len: code.replace(/-/g, '').length, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
  });
  assert.deepEqual(r.solved, ['hall-2']);
  assert.ok(r.seen.includes('hall-2'));
  assert.equal(r.again, true);
  const full = await page.evaluate(() => {
    const w = zoneWorld('pro-02');
    w.solved = ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8', 'hall-short'];
    w.chests = ['hall-post-chest', 'hall-lift-chest', 'hall-mist-chest']; w.short = ['trunk'];
    syncClass();
    const back = decodePass(encodePass(S).code).c.castle.zones['pro-02'];
    w.solved = ['hall-2']; w.chests = []; w.short = []; syncClass();
    return { solved: back.solved.length, chests: back.chests.length, short: back.short };
  });
  assert.deepEqual(full, { solved: 9, chests: 3, short: ['trunk'] });
  /* 密語不帶盤面：照旗標把盤面補成解開的樣子 */
  await page.evaluate(() => { delete zoneWorld('pro-02').puzzle; });
  await go(page, 'hall-4'); await go(page, 'hall-2');
  assert.equal(await page.evaluate(() => PuzzlePipes.solved(battleScene.quest.puzzle.host.state)), true);
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

test('v85 探索度下降不影響領過的獎勵，也不能重領', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const world = Castle.world();
    for (const z of Object.values(Castle.zones).filter(z => z.chapter === 'pro' && z.built)) {
      const seen = Castle.zoneSave(z.id).seen;
      for (const k of Object.keys(z.rooms)) if (!seen.includes(k)) seen.push(k);
    }
    const first = CastleMap.claim(50), again = CastleMap.claim(50);
    Castle.zoneSave('pro-02').seen.length = 0; /* 舊玩家：新房間加進分母，百分比掉下去 */
    const low = CastleMap.claim(50);
    for (const k of Object.keys(Castle.zone('pro-02').rooms)) Castle.zoneSave('pro-02').seen.push(k);
    return [first, again, low, CastleMap.claim(50), world.rewards.filter(x => x === 'pro:50').length];
  });
  assert.deepEqual(r, [true, false, false, false, 1]);
});

/* 手機：按鍵、搖桿、小地圖底下不放要按的東西與球的出口；上方的房名、提示、目標不壓到盤面 */
for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v85 手機 ${w}×${h}：十房的機關與球不被擋，上方文字不壓盤面`, { timeout: 240000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterHall(page);
    for (const key of ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-7', 'hall-8']) {
      await go(page, key);
      /* 房名橫幅出現時提示框先讓位，不疊在一起 */
      const banner = await page.evaluate(() => [document.body.classList.contains('banner-on'), getComputedStyle(document.querySelector('.tip-row')).visibility]);
      if (banner[0]) assert.equal(banner[1], 'hidden', key + ' 房名和提示框疊在一起');
      await page.waitForTimeout(2200);
      await page.evaluate(() => {
        window.blocked = () => {
          const out = [];
          for (const e of document.querySelectorAll('#joyBase,.skill-cluster .skill,#btnMap,#btnEquip,#btnMenu')) {
            const b = e.getBoundingClientRect();
            if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') out.push({ name: e.id || e.className, left: b.left, right: b.right, top: b.top, bottom: b.bottom });
          }
          const c = phaserGame.canvas.getBoundingClientRect(), k = c.width / 1170, m = c.height / 540, g = battleScene.quest.mapG;
          out.push({ name: '小地圖', left: c.left + (g.x + 962 * g.scaleX) * k, right: c.left + (g.x + 1150 * g.scaleX) * k,
            top: c.top + (g.y + 96 * g.scaleY) * m, bottom: c.top + (g.y + 206 * g.scaleY) * m });
          return out;
        };
        window.hidden = (x, y, r) => {
          const c = phaserGame.canvas.getBoundingClientRect(), view = battleScene.cameras.main.worldView, k = c.width / 1170, m = c.height / 540;
          const sx = c.left + (x - view.x) * k, sy = c.top + y * m, rr = r * k;
          if (sx - rr < 0 || sx + rr > innerWidth) return '跑出畫面';
          return blocked().find(b => sx + rr > b.left && sx - rr < b.right && sy + rr > b.top && sy - rr < b.bottom)?.name || '';
        };
      });
      /* 盤面最高點（管節、轉輪、管口）在 y≥95；提示框連目標在它上面 */
      const top = await page.evaluate(() => {
        const q = battleScene.quest, data = PuzzlePipes.rooms[+q.key.slice(5)];
        const y = Math.min(...Object.entries(data.tiles).map(([id, t]) => t.displayY - (data.wheels.includes(id) ? 40 : 20)));
        const tip = document.getElementById('tutorialMsg'), c = phaserGame.canvas.getBoundingClientRect(), texts = [q.words(q.data.intro), q.data.doneText, ...q.data.hints.map(x => x.text)];
        let bottom = 0;
        for (const text of texts) {
          tip.classList.remove('hint-faded'); tip.textContent = text; tip.dataset.goal = '目標：推倒信櫃走捷徑，或往左找偷信鬼'; /* 各房目標裡最長的一句 */
          bottom = Math.max(bottom, (tip.getBoundingClientRect().bottom - c.top) * 540 / c.height);
        }
        return { y, bottom };
      });
      assert.ok(top.y >= 95, key + ' 盤面最高點 ' + top.y);
      assert.ok(top.bottom <= top.y, `${key} 提示框底 ${top.bottom.toFixed(0)} 壓到盤面 ${top.y}`);
      /* 每個要按上的東西：人站過去時看得到 */
      const spots = await page.evaluate(() => battleScene.quest.things.filter(o => o.use && ['ctl', 'hall-lift', 'hall-shelf'].includes(o.type)).map(o => ({ id: o.id, x: o.x, base: o.base })));
      for (const o of spots) {
        await page.evaluate(o => {
          const q = battleScene.quest, up = o.base < GROUND_Y - 20;
          if ('up' in q) q.up = up;
          q.lastX = o.x; battleScene.hero.setPosition(o.x, up ? o.base : GROUND_Y); battleScene.hero.setVelocity(0, 0); battleScene.syncHeroBody();
        }, o);
        await page.waitForTimeout(650);
        const got = await page.evaluate(o => hidden(o.x, (o.base < GROUND_Y - 20 ? o.base : GROUND_Y) - 48, 14), o);
        assert.equal(got, '', `${key} ${o.id} 被擋：${got}`);
      }
      /* 球掉出來、停下來的每個管口：鏡頭停在那裡附近時不在按鍵與小地圖底下（固定鏡頭的房直接量） */
      const fixed = await page.evaluate(() => battleScene.quest.data.width <= 1170);
      if (fixed) {
        const bad = await page.evaluate(() => Object.values(PuzzlePipes.rooms[+battleScene.quest.key.slice(5)].tiles)
          .map(t => [t.displayX, t.displayY, hidden(t.displayX, t.displayY, 12)]).filter(x => x[2]));
        assert.deepEqual(bad, [], key + ' 管口被擋');
      }
      await shot(page, `${key}-${w}`);
    }
  });
}

/* ===== v86 終審回歸 ===== */
const HALL_ROOMS = ['hall-1', 'hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-6', 'hall-7', 'hall-8', 'hall-9', 'hall-10'];
/* 不帶入口進房之後，用方向鍵與「上」真的走出去：左右走到換房，或走到一扇開著的門按上 */
async function walkOut(page, key) {
  for (const arrow of ['ArrowLeft', 'ArrowRight']) {
    await page.keyboard.down(arrow);
    const moved = await page.waitForFunction(k => battleScene?.quest?.key !== k, key, { timeout: 7000 }).then(() => true, () => false);
    await page.keyboard.up(arrow);
    if (moved) return arrow;
  }
  const doors = await page.evaluate(() => battleScene.quest.things.filter(t => t.type === 'door' && t.use && t.mark?.() !== 'shut').map(t => t.id));
  for (const id of doors) {
    await press(page, id);
    if (await page.waitForFunction(k => battleScene?.quest?.key !== k, key, { timeout: 7000 }).then(() => true, () => false)) return id;
  }
  return '';
}
test('v86 十房「沒帶入口進房」都走得出去（什麼都還沒解開）', { timeout: 280000 }, async t => {
  const page = await open(t);
  await enterHall(page);
  for (const key of HALL_ROOMS) {
    await page.evaluate(() => { const w = zoneWorld('pro-02'); w.solved = []; w.puzzle = {}; w.short = []; });
    if (key === 'hall-6') await page.evaluate(() => { zoneWorld('pro-02').solved.push('hall-ambush', 'hall-pipe'); }); /* 打怪房：打退以後才看得出路通不通 */
    await go(page, key);
    if (key === 'hall-9') { await press(page, 'exit').catch(async () => { await walk(page, await page.evaluate(() => battleScene.quest.data.exit)); await pressUp(page); }); await inRoom(page, 'hall-1'); continue; }
    assert.ok(await walkOut(page, key), key + ' 不帶入口進房後走不出去');
    await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', null, { timeout: 30000 });
  }
});

const heroSide = page => page.evaluate(() => ({ x: battleScene.hero.x, key: battleScene.quest.key, at: zoneWorld('pro-02').safe }));
test('v86 第 8 房鐵柵沒開：地圖重進、重新整理、壞存檔都站在右邊走得出去', { timeout: 250000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-8');
  const ok = async label => {
    const s = await heroSide(page);
    assert.ok(s.key === 'hall-8' && s.x > 690 && s.at === 'to-hall7', `${label}：要站在鐵柵右邊 ${JSON.stringify(s)}`);
  };
  await ok('不帶入口');
  /* 從地圖重進（走分區 enter，回上次的房間） */
  await page.evaluate(() => { battleScene.quest.old = true; startQuest('pro-02'); });
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, 'hall-8'); await ok('地圖重進');
  const reload = async () => {
    await page.reload(); await page.waitForFunction(() => preloadState.done);
    await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; Lantern.off = true; });
    await page.waitForTimeout(500); /* 剛重整的同一分頁會自己接回去；沒接就按「回到剛才的冒險」 */
    await page.evaluate(() => { if (!$('scr-title').classList.contains('hidden') && !battleScene?.quest) continueGame(); });
    await inRoom(page, 'hall-8');
  };
  await page.evaluate(() => { save(true); flushAuto(); });
  await reload(); await ok('重新整理');
  /* 修正前寫壞的存檔：入口代號是空字串 */
  await page.evaluate(() => { zoneWorld('pro-02').safe = ''; const cw = Castle.world(); cw.entry = ''; save(true); flushAuto(); });
  assert.deepEqual(await page.evaluate(() => [readAuto().data.castle.entry, readAuto().data.castle.room]), ['', 'hall-8']);
  await reload(); await ok('壞存檔');
  await edge(page, 'hall-7', 'right');
});

test('v86 第 7 房解開瞬間：升降台停在樓上，走下樓全程腳下有東西；重進一樣', { timeout: 200000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-7');
  await page.evaluate(() => zoneWorld('pro-02').solved = []);
  await solveRoom(page, 'hall-7');
  const deck = () => page.evaluate(() => ({ y: battleScene.quest.puzzle.view.lift.deck.y, up: battleScene.quest.up }));
  await page.waitForFunction(() => Math.abs(battleScene.quest.puzzle.view.lift.deck.y - 345) < 1, null, { timeout: 5000 });
  assert.equal((await deck()).up, true, '解開時人在樓上');
  assert.ok(await page.evaluate(() => battleScene.quest.goal()).then(g => g.includes('下樓')));
  /* 走到升降台上、按上爬下去：逐格看腳下 */
  await page.evaluate(() => { window.air = []; const h = battleScene.hero; window.probe = () => {
    const q = battleScene.quest, d = q.puzzle.view.lift.deck;
    if (q.phase !== 'scene' && !h.body.blocked.down) air.push([Math.round(h.x), Math.round(h.y)]);
    if (Math.abs(d.y - 345) > 1) air.push(['deck', Math.round(d.y)]);
  }; battleScene.events.on('postupdate', probe); });
  await ride(page);
  assert.equal((await deck()).up, false);
  assert.deepEqual(await page.evaluate(() => { battleScene.events.off('postupdate', probe); return air.slice(0, 8); }), [], '下樓途中腳下空了或升降台動了');
  assert.equal(await page.evaluate(() => battleScene.quest.goal()), '目標：往左走');
  await go(page, 'hall-6'); await go(page, 'hall-7');
  assert.ok(Math.abs((await deck()).y - 345) < 1, '重進房升降台仍在樓上');
  await ride(page); await ride(page);
  assert.equal((await deck()).up, false);
});

test('v86 守衛房的門、寶箱與回信匣、信櫃與歸位鈴不互相蓋住；第 1 房目標跟著進度；舊存檔鐵柵看得到就擋得住', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterHall(page);
  const goal = () => page.evaluate(() => battleScene.quest.goal());
  const set = fn => page.evaluate(fn);
  assert.equal(await goal(), '目標：往右走，進直管間');
  await set(() => zoneWorld('pro-02').solved.push('hall-2')); assert.match(await goal(), /接完/);
  await set(() => zoneWorld('pro-02').solved.push('hall-8')); assert.match(await goal(), /偷信鬼/);
  await set(() => S.lit.push('pro-02')); assert.match(await goal(), /公告信通了/);
  await set(() => { S.lit = S.lit.filter(x => x !== 'pro-02'); zoneWorld('pro-02').solved = []; });
  await go(page, 'hall-9');
  const g = await page.evaluate(() => { const q = battleScene.quest; return { door: q.data.exit, hero: battleScene.hero.x, plats: q.data.platforms.map(p => [p.x1, p.x2]) }; });
  for (const [x1, x2] of g.plats) for (const x of [g.door, g.hero]) assert.ok(x + 55 < x1 || x - 55 > x2, `浮台 ${x1}-${x2} 橫切門或主角 ${x}`);
  await go(page, 'hall-7');
  const box = await page.evaluate(() => {
    const q = battleScene.quest, c = q.thing('hall-lift-chest').x;
    return { c, reply: q.s.children.list.filter(o => o.texture?.key?.startsWith('h-reply-box')).map(o => [o.x, o.displayWidth]),
      plates: q.plates.filter(p => p.t.text === '回信匣').map(p => [p.t.x, p.t.width]) };
  });
  for (const [x, w] of [...box.reply, ...box.plates]) assert.ok(Math.abs(x - box.c) >= w / 2 + 40, `寶箱 ${box.c} 被 ${x} 蓋住`);
  await go(page, 'hall-8');
  const eight = await page.evaluate(() => { const q = battleScene.quest; return { shelf: q.thing('shelf').x, bell: q.puzzle.view.resets.annex.x }; });
  assert.ok(Math.abs(eight.shelf - eight.bell) >= 70, JSON.stringify(eight));
  /* 舊存檔整區放行：鐵柵不畫、走得過去；乙區歸位鈴還在 */
  await set(() => { S.lit.push('pro-02'); zoneWorld('pro-02').solved = []; zoneWorld('pro-02').puzzle = {}; });
  await go(page, 'hall-1'); await go(page, 'hall-8');
  const shown = await page.evaluate(() => {
    const q = battleScene.quest, grate = q.s.children.list.find(o => o.type === 'Container' && o.list.some(k => k.texture?.key === 'h-fence'));
    return { grate: grate.visible, wall: q.walls.some(w => w.x === 660 && w.on()), bell: !!q.thing('reset-b').use };
  });
  assert.deepEqual(shown, { grate: false, wall: false, bell: true });
});
