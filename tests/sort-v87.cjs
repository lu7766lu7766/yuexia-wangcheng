/* v87 分揀室（輸送帶）：整區用方向鍵和跳走一遍再原路折返（三職、不變身不二段跳）、亂按、存讀檔、舊存檔、老師開關、密語、手機不被擋、守衛戰。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const FLAGS = ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-ambush', 'sort-7', 'sort-8', 'sort-short'];
const BOARDS = ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-7', 'sort-8'];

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
/* 只給不是在考「走不走得到」的測試用：直接換房 */
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
const idle = page => page.waitForFunction(() => { const q = battleScene?.quest; return !!q && !q.puzzle?.host.running && q.phase !== 'scene' && !q.locked && !q.busy; }, null, { timeout: 20000 });
/* 用方向鍵走到 x（跟玩家一樣） */
async function walk(page, x) {
  for (let i = 0; i < 6; i++) {
    const at = await page.evaluate(() => battleScene.hero.x);
    if (Math.abs(at - x) < 30) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    try { await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 18 : battleScene.hero.x <= to + 18, [key, x], { polling: 'raf', timeout: 15000 }); }
    catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.quest?.key, battleScene.quest?.phase, battleScene.quest?.locked, QuestUi.open]))); }
    finally { await page.keyboard.up(key); }
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail('走不到 x=' + x);
}
/* 一直按著走到下一房（走邊緣換房） */
async function edge(page, key, dir) {
  await idle(page);
  const arrow = dir === 'left' ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down(arrow);
  try { await page.waitForFunction(k => battleScene?.quest?.key === k, key, { timeout: 30000 }); }
  catch (e) { assert.fail(`走不到 ${key}：` + await page.evaluate(() => JSON.stringify([battleScene.quest?.key, battleScene.hero.x, battleScene.quest?.phase]))); }
  finally { await page.keyboard.up(arrow); }
  await inRoom(page, key);
}
/* v94：第 2、3 房中間多了齒輪大廳（跳法在 run-sort-v94 走過），這裡進房後直接站到另一頭 */
async function acrossR1(page, dir) {
  await edge(page, 'sort-r1', dir);
  await page.evaluate(d => { const s = battleScene; s.hero.setPosition(d === 'left' ? 110 : s.quest.data.width - 110, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = s.hero.x; }, dir);
}
/* 撞一下出口，確定還過不去（下排 sort-2~5 向西走，其餘向右走） */
async function shut(page, key, why) {
  const west = ['sort-2', 'sort-3', 'sort-4', 'sort-5'].includes(key);
  await walk(page, await page.evaluate(w => w ? 150 : battleScene.quest.data.width - 150, west));
  await page.keyboard.down(west ? 'ArrowLeft' : 'ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up(west ? 'ArrowLeft' : 'ArrowRight');
  assert.equal(await page.evaluate(() => battleScene.quest.key), key, why);
}
/* 爬上西翼左上兩階高台，往左走進 sort-1（取代原本的 door-pro-04） */
async function enterSort1FromWest(page) {
  await walk(page, 420);
  await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 360) < 8, null, { timeout: 8000 });
  await walk(page, 370);
  await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.x < 240, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(160); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 256) < 8, null, { timeout: 8000 });
  await edge(page, 'sort-1', 'left');
}
/* 踩上升降籠並等抵達（若已在籠上先走開再踩） */
/* 往右走到地板口掉下去 */
async function dropTo(page, key) {
  await page.keyboard.down('ArrowRight');
  try { await page.waitForFunction(k => battleScene?.quest?.key === k, key, { polling: 'raf', timeout: 20000 }); }
  finally { await page.keyboard.up('ArrowRight'); }
  await inRoom(page, key);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
/* 走到一個東西前按上 */
async function press(page, id) {
  await idle(page);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
}
/* 走到一支拉桿前按上，確認盤面真的動了 */
async function use(page, id) {
  await idle(page);
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  await press(page, id);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state !== before, null, { timeout: 5000 });
  await idle(page);
}
/* v92：能力要從房裡的石座拿（進來時身上沒有） */
async function claim(page, key) {
  assert.equal(await page.evaluate(k => abilityOwned(k), key), false, '走到這裡以前還沒有這個能力');
  /* v95 還沒有二段跳的人，同一座石座先給靴子、跳過一次才升起羽翼 */
  if (key === 'bat' && await page.evaluate(() => !abilityOwned('airJump'))) {
    await page.waitForFunction(() => battleScene.quest.thing('ability-airJump').use, null, { timeout: 15000 });
    await page.evaluate(() => battleScene.quest.thing('ability-airJump').use());
    await page.waitForFunction(() => abilityOwned('airJump') && ['explore', 'puzzle'].includes(battleScene.quest.phase), null, { timeout: 15000 });
    await page.evaluate(() => battleScene.quest.onAirJump());
  }
  await page.waitForFunction(k => !!battleScene.quest.thing('ability-' + k)?.use, key, { timeout: 15000 });
  await press(page, 'ability-' + key);
  await page.waitForFunction(k => abilityOwned(k) && battleScene.quest.phase !== 'scene' && !battleScene.quest.thing('ability-' + k).use, key, { timeout: 15000 });
  await idle(page);
}
const feet = page => page.evaluate(() => Math.round(battleScene.hero.body.bottom));
/* 上樓下樓都用真的跳和走 */
async function climb(page) {
  const stair = await page.evaluate(() => PuzzleBelts.rooms[battleScene.quest.puzzle.host.state.room].parts.stair);
  await walk(page, stair);
  await page.keyboard.down('Space'); await page.waitForTimeout(420); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom < 400, null, { timeout: 8000 });
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state.position === 'upper', null, { timeout: 5000 });
}
async function drop(page) {
  const x1 = await page.evaluate(() => PuzzleBelts.rooms[battleScene.quest.puzzle.host.state.room].platforms[1].x1);
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(x => battleScene.hero.x < x - 40, x1, { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.quest.puzzle.host.state.position === 'floor', null, { timeout: 8000 });
}
async function step(page) {
  await idle(page);
  const { a, id } = await page.evaluate(() => { const q = battleScene.quest, a = q.puzzle.host.next(); return { a, id: a && q.puzzle.view.thingFor(a) }; });
  if (!a) return;
  if (id === 'parts-pile') { /* v91 隔牆口要帶著零件上去：先在樓下拿一個 */
    await press(page, id);
    await page.waitForFunction(() => battleScene.quest.puzzle.view.holding(), null, { timeout: 5000 });
    return;
  }
  if (a === 'walk:upper') return climb(page);
  if (a === 'walk:floor') return drop(page);
  return use(page, id);
}
const world = page => page.evaluate(() => zoneWorld('pro-04'));
const solved = async (page, key) => (await world(page)).solved.includes(key);
async function solveRoom(page, key) {
  for (let i = 0; i < 40; i++) {
    if (await solved(page, key)) return;
    await step(page);
    await page.waitForTimeout(60);
  }
  assert.fail(key + ' 走了 40 步還沒解開：' + await page.evaluate(() => JSON.stringify(battleScene.quest.puzzle.host.state)));
}
const shortest = page => page.evaluate(() => { const h = battleScene.quest.puzzle.host; return ZonePuzzle.solve(PuzzleBelts, h.state.room, h.state, {}); });
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));
const small = async (page, where) => { const mb = await textureMB(page); assert.ok(mb <= 210, where + ' 貼圖 ' + mb.toFixed(1)); };

test('v87 分揀室：分區資料檢查通過、素材、音效與程式列進離線清單', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-04');
    return { check: Castle.check(), rooms: Object.keys(z.rooms), built: Object.keys(z.rooms).filter(k => z.rooms[k].built && ZONES.rooms[k]),
      tex: Object.values(SORT_TEX), sfx: ['belt-run', 'belt-flap', 'seal-stamp', 'patch-in', 'repair-done'].map(n => [n, SFX_FILES[n]?.v]) };
  });
  /* v95：主幹兩台捷徑籠（trunk-west.short-sort、trunk-upper.short-reply）由主控在 trunk.js 拿掉；只略過這兩個開口的訊息 */
  assert.deepEqual(r.check.filter(m => !/trunk\/trunk-(west\.short-sort|upper\.short-reply)/.test(m)), []);
  assert.equal(r.rooms.length, 14); /* v94 ＋四間跑圖房 */
  assert.equal(r.built.length, 14); /* v94 ＋四間跑圖房 */
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  /* v88 音效改用 Neon 試聽過的檔（新資料夾），沒有連字號的名稱改名讓 sfx 測試認得到 */
  for (const [n, v] of r.sfx) { assert.equal(v, 88, n + ' 要登記在 SFX_FILES'); r.tex.push(`assets/sfx88/${n}-1.wav`); }
  for (const f of [...r.tex, 'puzzle-belts.js', 'zone-sort-view.js', 'zone-sort.js']) {
    assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
    assert.ok(fs.existsSync(path.join(ROOT, f)), '沒有檔案 ' + f);
  }
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v87 整區走一遍（${job}，不二段跳；高台的門化蝠飛上去）：主幹大門→十房解謎→守衛房→原路折返→捷徑來回`, { timeout: 600000 }, async t => {
    const page = await open(t, { job });
    /* v93：先標記城門已完成（避免包 1 的 to-square 無 band 霧牆整面蓋住左上出口），底層大廳往左走到西翼豎井，爬左上高台進 sort-1 */
    await page.evaluate(() => { if (!S.lit.includes('pro-01')) S.lit.push('pro-01'); const w = zoneWorld('pro-01'); if (!w.solved.includes('engine3')) w.solved.push('engine3'); save(true); });
    await edge(page, 'trunk-west', 'left');
    await enterSort1FromWest(page);
    await shot(page, `sort-1-${job}`);
    await small(page, 'sort-1');
    await edge(page, 'sort-2', 'left');
    for (const [key, next, least] of [['sort-2', 'sort-3', 4], ['sort-3', 'sort-4', 3], ['sort-4', 'sort-5', 9], ['sort-5', 'sort-6', 10]]) {
      await shut(page, key, key + ' 沒解開不能過門');
      assert.ok((await shortest(page)).length >= least, key + ' 最短步數');
      await solveRoom(page, key);
      await shot(page, `${key}-${job}-solved`);
      await small(page, key);
      await page.waitForTimeout(1100);
      if (next === 'sort-6') await page.evaluate(() => { FOES.off = false; battleScene.hurtHero = () => {}; });
      if (key === 'sort-2') await acrossR1(page, 'left');
      await edge(page, next, 'left');
    }
    /* 廢信坑：打退以前門打不開、也退不回去 */
    await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 15000 });
    await page.evaluate(() => { battleScene.hurtHero = () => {}; });
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.body?.enable && !m.getData('dead')), null, { timeout: 5000 });
    await shot(page, `sort-6-${job}-ambush`);
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1000); await page.keyboard.up('ArrowRight');
    assert.equal(await page.evaluate(() => battleScene.quest.key), 'sort-6', '伏擊沒清完不能走');
    await page.evaluate(() => { for (const m of battleScene.mobs.getChildren()) { m.setData('dead', true); m.body.enable = false; m.setVisible(false); } FOES.off = true; Lantern.off = true; });
    await page.waitForFunction(() => zoneWorld('pro-04').solved.includes('sort-ambush'), null, { timeout: 5000 });
    await page.waitForTimeout(1200);
    /* v93：往共用帶的頂口在高台上方：石座拿羽翼 → 化蝠飛到記號 → 落台變回人 → 等 y130 石台伸出 → 跳進頂口 */
    await claim(page, 'bat');
    await page.evaluate(() => battleScene.loadFormArt('bat'));
    await walk(page, 800);
    await page.keyboard.press('Digit2');
    await page.waitForFunction(() => battleScene.form === '蝙蝠');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.hero.body.bottom < 215, null, { polling: 'raf', timeout: 10000 });
    await page.keyboard.up('Space');
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => battleScene.hero.x > 885, null, { polling: 'raf', timeout: 10000 });
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Digit2');
    await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
    assert.equal(await feet(page), 230, '落在高台上');
    await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable, null, { timeout: 5000 });
    await walk(page, 920);
    await page.keyboard.down('Space');
    try { await inRoom(page, 'sort-7'); } finally { await page.keyboard.up('Space'); }
    await solveRoom(page, 'sort-7');
    await shot(page, `sort-7-${job}-solved`);
    await small(page, 'sort-7');
    await page.waitForTimeout(1100);
    await edge(page, 'sort-8', 'right');
    await shut(page, 'sort-8', 'sort-8 沒解開不能過門');
    await solveRoom(page, 'sort-8');
    await shot(page, `sort-8-${job}-solved`);
    await small(page, 'sort-8');
    await page.waitForTimeout(1200);
    await edge(page, 'sort-9', 'right');
    await small(page, 'sort-9');
    await shot(page, `sort-9-${job}`);
    /* 原路折返：一間一間走回前廳（sort-9 守衛房先回 sort-8，sort-7 走 x130 地板缺口落下回 sort-6，下排向右折返） */
    await edge(page, 'sort-8', 'left');
    await edge(page, 'sort-7', 'left');
    await walk(page, 130);
    await inRoom(page, 'sort-6');
    for (const key of ['sort-5', 'sort-4', 'sort-3', 'sort-2', 'sort-1']) {
      if (key === 'sort-2') await acrossR1(page, 'right');
      await edge(page, key, 'right');
    }
    /* 前廳的守衛門現在開了，守衛房的出口回到同一扇門 */
    await press(page, 'to-guard');
    await inRoom(page, 'sort-9');
    /* 守衛房版面照大廳改過，回程門從 x=270 移到左邊（站台才不會蓋住門）：改讀房間的出口座標 */
    await walk(page, await page.evaluate(() => battleScene.quest.data.exit)); await pressUp(page);
    await inRoom(page, 'sort-1');
    assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x - battleScene.quest.thing('to-guard').x)) < 130, '回到守衛門前');
    await edge(page, 'trunk-west', 'right');
    assert.ok(await page.evaluate(() => battleScene.hero.x < 180 && Math.abs(battleScene.hero.body.bottom - 256) < 8), '回到西翼左上高台');
    /* v95 拆掉電梯：打贏後守衛房地板口掉進蒸汽長廊（寫 short.trunk + sort-short），只下不上；走到長廊盡頭的缺口回升降分揀塔的路照舊用走的。
       守衛戰另有測試，這裡直接記成已點亮 */
    await page.evaluate(() => { if (!S.lit.includes('pro-04')) S.lit.push('pro-04'); save(true); });
    await go(page, 'sort-9', 'back');
    await walk(page, 800);
    await dropTo(page, 'sort-r2');
    await page.waitForFunction(() => zoneWorld('pro-04').short.includes('trunk') && zoneWorld('pro-04').solved.includes('sort-short'), null, { timeout: 8000 });
    assert.equal(await feet(page), 360, '落在缺口正下方的石台上');
    assert.ok(await page.evaluate(() => Passage.why(battleScene.quest, Castle.openings('sort-r2').find(o => o.id === 'short-sort'))), '抵達口只下不上');
    await shot(page, `short-drop-${job}`);
    const w = await world(page);
    for (const f of FLAGS) assert.ok(w.solved.includes(f), '缺旗標 ' + f);
    /* 從石台走下來回到地面 */
    await walk(page, 2330);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
    assert.equal(await feet(page), 470);
  });
}

test('v87 密室：通風口跳不上去，變蝠才飛得進去，拿得到寶箱也回得來', { timeout: 150000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { const w = zoneWorld('pro-04'); w.solved.push('sort-ambush'); grantAbility('bat', 'test'); });
  await go(page, 'sort-6', 'to-5');
  await walk(page, 707);
  await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(500); await page.keyboard.up('ArrowUp');
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'sort-6', '人跳不上通風口');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  await page.keyboard.press('Digit2');
  await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 5000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.quest.key === 'sort-10', null, { timeout: 15000 });
  await page.keyboard.up('Space');
  if (await page.evaluate(() => battleScene.form === '蝙蝠')) await page.keyboard.press('Digit2');
  await inRoom(page, 'sort-10');
  await shot(page, 'sort-10-bat');
  await press(page, 'sort-vent-chest');
  assert.ok((await world(page)).chests.includes('sort-vent-chest'));
  await page.waitForTimeout(500);
  await walk(page, 300);
  await inRoom(page, 'sort-6');
});

test('v87 亂按不卡死：六間盤面房亂拉之後都還解得開', { timeout: 200000 }, async t => {
  const page = await open(t);
  let seed = 87;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (const key of BOARDS) {
    await go(page, key);
    for (let i = 0; i < 16; i++) {
      const list = await page.evaluate(() => PuzzleBelts.actions(battleScene.quest.puzzle.host.state));
      if (!list.length) break;
      await page.evaluate(a => battleScene.quest.puzzle.host.act(a), list[rnd(list.length)]);
      await idle(page);
      if (!await solved(page, key)) assert.ok((await shortest(page))?.length, `${key} 亂按第 ${i + 1} 下之後解不開了`);
    }
  }
});

test('v87 盤面跟著存檔走：離房再回來、重開遊戲都在；信在路上就離開也算數', { timeout: 200000 }, async t => {
  const page = await open(t);
  await go(page, 'sort-4');
  const state = () => page.evaluate(() => JSON.stringify(PuzzleBelts.save(battleScene.quest.puzzle.host.state)));
  for (const a of (await shortest(page)).slice(0, 3)) await step(page);
  const mid = await state();
  assert.notEqual(mid, await page.evaluate(() => JSON.stringify(PuzzleBelts.save(PuzzleBelts.start(4)))));
  await go(page, 'sort-2'); await go(page, 'sort-4');
  assert.equal(await state(), mid, '離房再回來盤面不變');
  await page.evaluate(() => { save(true); setInGameFlag(false); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; Lantern.off = true; continueGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-4' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await state(), mid, '重開遊戲盤面不變');
  /* 最後一下拉下去、信還在帶子上就離開：回來要補上旗標 */
  await go(page, 'sort-2');
  const steps = await shortest(page);
  for (let i = 0; i < steps.length - 1; i++) await step(page);
  const last = await page.evaluate(() => battleScene.quest.puzzle.host.next());
  await walk(page, await page.evaluate(a => battleScene.quest.thing(battleScene.quest.puzzle.view.thingFor(a)).x, last));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await go(page, 'sort-3');
  assert.equal(await solved(page, 'sort-2'), false);
  await go(page, 'sort-2');
  await page.waitForFunction(() => zoneWorld('pro-04').solved.includes('sort-2'), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => PuzzleBelts.solved(battleScene.quest.puzzle.host.state)), true);
});

test('v87 守衛房：原本的題目→必戰→打贏點亮結算→回分揀前廳', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'sort-9', 'back');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.locator('.q-step-opt svg').count(), 4);
  await shot(page, 'sort-9-quiz');
  await page.evaluate(() => { battleScene.quest.deal.forEach((it, i) => QuestUi.choose(i, it.ans)); QuestUi.lock = 0; QuestUi.submit(); });
  assert.equal(await page.evaluate(() => questState('pro-04').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
  await page.waitForTimeout(1200);
  await shot(page, 'sort-9-fight');
  await small(page, '戰鬥中');
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-04')));
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await page.waitForTimeout(600);
  await page.evaluate(b => { if (![...document.querySelectorAll('#questUi button')].some(x => x.textContent === b)) document.querySelector('#questUi .primary').click(); }, '回分揀廳看看'); /* v94 結算多一頁「接下來」 */
  await page.waitForFunction(b => performance.now() >= QuestUi.lock && [...document.querySelectorAll('#questUi button')].some(x => x.textContent === b), '回分揀廳看看', { timeout: 8000 });
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回分揀廳看看').click(); });
  await inRoom(page, 'sort-1');
});

test('v87 舊存檔已點亮分揀室：不被丟進守衛房、門都開著、機關照樣能玩', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-01', 'pro-04'); const w = zoneWorld('pro-01'); if (!w.solved.includes('engine3')) w.solved.push('engine3'); save(true); });
  await edge(page, 'trunk-west', 'left');
  await enterSort1FromWest(page);
  await edge(page, 'sort-2', 'left');
  assert.equal(await solved(page, 'sort-2'), false);
  await step(page); /* 機關可自由玩 */
  await acrossR1(page, 'left'); await edge(page, 'sort-3', 'left'); /* 沒解開也走得過去 */
  await go(page, 'sort-1');
  await press(page, 'to-guard');
  await inRoom(page, 'sort-9');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

test('v87 老師開關與密語：只開分揀室進得去、沒開進不去；分揀室密語接上前列在帶不走、接上後寫得進去', { timeout: 150000 }, async t => {
  const page = await open(t);
  const gate = list => page.evaluate(l => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: l }, columns: ['班級', '城門', '分揀室'] }; gatesChanged(); }, list);
  await gate(['pro-01']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-04'), Castle.resolveTarget('pro-04', 'sort-2').fallback, !!Gates.closed('pro-04')]), [false, true, true]);
  await gate(['pro-04']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-04'), Castle.isOpen('pro-01')]), [true, false]);
  await go(page, 'sort-2');
  await solveRoom(page, 'sort-2');
  /* 改舊斷言的原因：密語 v4 的區號固定照 pro-01～05 排，地圖室（pro-03）上線前分揀室（pro-04）先不接。
     接上以後原本的斷言照跑；接上以前要照實列進「帶不走」、密語仍讀得回來 */
  if (await page.evaluate(() => PASS_ZONES.some(z => z.id === 'pro-04'))) {
    const r = await page.evaluate(() => {
      syncClass();
      const { code } = encodePass(S), back = decodePass(code).c.castle.zones['pro-04'];
      return { solved: back.solved, seen: back.seen, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
    });
    assert.deepEqual(r.solved, ['sort-2']);
    assert.ok(r.seen.includes('sort-2'));
    assert.equal(r.again, true);
    const full = await page.evaluate(flags => {
      const w = zoneWorld('pro-04');
      w.solved = [...flags]; w.chests = ['sort-vent-chest']; w.short = ['trunk'];
      syncClass();
      const back = decodePass(encodePass(S).code).c.castle.zones['pro-04'];
      w.solved = ['sort-2']; w.chests = []; w.short = []; syncClass();
      return { solved: back.solved.length, chests: back.chests.length, short: back.short };
    }, FLAGS);
    assert.deepEqual(full, { solved: 8, chests: 1, short: ['trunk'] });
  } else {
    const r = await page.evaluate(() => { syncClass(); const out = encodePass(S), back = decodePass(out.code); return { report: out.report.join('；'), carried: !!back.c.castle.zones['pro-04']?.solved.length }; });
    assert.match(r.report, /帶不走：.*「分揀室」走過的房間/);
    assert.equal(r.carried, false);
  }
  /* 密語不帶盤面：照旗標把盤面補成解開的樣子 */
  await page.evaluate(() => { delete zoneWorld('pro-04').puzzle; });
  await go(page, 'sort-3'); await go(page, 'sort-2');
  assert.equal(await page.evaluate(() => PuzzleBelts.solved(battleScene.quest.puzzle.host.state)), true);
  await small(page, '密語讀回');
});

/* 各區共同標準：上方目標與進房說明只寫要到哪裡、要讓什麼發生，做法留給分段提示 */
test('v87 目標與進房說明不寫步驟', () => {
  const src = fs.readFileSync(path.join(ROOT, 'zone-sort.js'), 'utf8');
  const texts = [...src.matchAll(/目標：[^"`]+/g)].map(m => m[0]).concat([...src.matchAll(/intro:"([^"]+)"/g)].map(m => m[1]));
  assert.ok(texts.length >= 20, '抓到 ' + texts.length);
  for (const text of texts) assert.doesNotMatch(text, /先|再|拉|撥|切|推|然後|之前|以後/, text);
});

test('v87 沒帶入口：各房站在什麼都沒解時走得出去的那一側；守衛房的回程門沒被站台蓋住、人不落在守衛身上', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const key of [...BOARDS, 'sort-6']) {
    await go(page, key);
    const [x, w] = await page.evaluate(() => [battleScene.hero.x, battleScene.quest.data.width || 1170]);
    if (['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-6'].includes(key)) assert.ok(x > w - 300, `${key} 要站右邊的來路：${x}`);
    else assert.ok(x < 300, `${key} 要站左邊的來路：${x}`);
  }
  await page.evaluate(() => { zoneWorld('pro-04').solved.push('sort-8'); });
  await go(page, 'sort-1');
  await press(page, 'to-guard');
  await inRoom(page, 'sort-9');
  const [x, door, ledge] = await page.evaluate(() => [battleScene.hero.x, battleScene.quest.data.exit, Math.min(...battleScene.quest.data.platforms.map(p => p.x1))]);
  assert.ok(x < 250, '從守衛門進來要站在門前：' + x);
  assert.ok(door + 60 < ledge, `回程門 ${door} 不可被站台 ${ledge} 蓋住`);
  await shot(page, 'guard-entry');
});

test('v87 目標跟著進度走：前廳、密室、已點亮的舊存檔', { timeout: 200000 }, async t => {
  const page = await open(t);
  const goal = async (key, want) => {
    await go(page, key);
    const text = await page.evaluate(() => battleScene.quest.goal());
    assert.match(text, want, key);
    assert.doesNotMatch(text, /先|再|拉|撥|切|推|然後|之前|以後/, text);
  };
  await goal('sort-1', /開始分信/);
  await goal('sort-10', /通風口後面/);
  await page.evaluate(() => { zoneWorld('pro-04').solved.push('sort-2'); zoneWorld('pro-04').chests.push('sort-vent-chest'); });
  await goal('sort-1', /把信分完/);
  await goal('sort-10', /跳回廢信坑/);
  await page.evaluate(() => { zoneWorld('pro-04').solved.push('sort-8'); });
  await goal('sort-1', /守衛房/);
  await page.evaluate(() => { const w = zoneWorld('pro-04'); w.solved.length = 0; S.lit.push('pro-04'); });
  await goal('sort-1', /印章拿回來/);
  for (const key of BOARDS) await goal(key, /或留下來分信/);
});

test('v87 石門升到人走得過去才拆牆', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'sort-2');
  const [before, just] = await page.evaluate(() => {
    const q = battleScene.quest; window.stone = q.walls.find(w => w.x === 34);
    const before = stone.on(); q.solve('sort-2'); return [before, stone.on()];
  });
  assert.deepEqual([before, just], [true, true], '門圖還在地上時不能穿過去');
  await page.waitForFunction(() => !stone.on(), null, { timeout: 5000 });
});

test('v87 手機房尾：拉桿轉到左下搖桿底下時，沒按住的搖桿淡下去', { timeout: 150000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true });
  const stick = () => page.evaluate(() => +getComputedStyle(document.getElementById('joyBase')).opacity);
  await go(page, 'sort-1');
  await page.waitForTimeout(600);
  const normal = await stick();
  for (const key of ['sort-4', 'sort-5', 'sort-7', 'sort-8']) {
    await go(page, key);
    await page.evaluate(() => { const q = battleScene.quest, x = q.data.width - 300; q.lastX = x; battleScene.hero.setPosition(x, 470); battleScene.hero.setVelocity(0, 0); battleScene.syncHeroBody(); });
    await page.waitForFunction(() => document.body.classList.contains('stick-yield'), null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const faded = await stick();
    assert.ok(faded < normal / 2, `${key} 搖桿沒有淡下去：${faded}／${normal}`);
    await shot(page, `${key}-end`);
  }
  await go(page, 'sort-1');
  await page.waitForTimeout(600);
  assert.equal(await stick(), normal, '搖桿底下沒東西時要回到平常的深淺');
});

test('v88 帶子聲：信停下的同一刻收掉，不接下一段；走到一半離開房間也收掉', { timeout: 120000 }, async t => {
  const page = await open(t);
  const spy = () => page.evaluate(() => {
    window.belt = [];
    const play = playSfx, stop = AudioSfx.stop;
    window.playSfx = (kind, opts) => { if (kind === 'belt-run') belt.push(['run', !!battleScene.quest.puzzle?.host.running]); return play(kind, opts); };
    AudioSfx.stop = kind => { if (kind === 'belt-run') belt.push(['stop', !!battleScene.quest?.puzzle?.host.running]); return stop(kind); };
  });
  const rolling = async () => {
    for (let i = 0; i < 12; i++) {
      await step(page);
      if (await page.evaluate(() => belt.some(e => e[0] === 'run'))) return;
    }
    assert.fail('走了 12 步帶子都沒出聲');
  };
  await go(page, 'sort-2'); await spy();
  await rolling();
  await idle(page);
  const log = await page.evaluate(() => belt.slice());
  assert.ok(log.some(([what, moving], i) => what === 'stop' && moving && i > log.findIndex(e => e[0] === 'run')), '信停下時（盤面還在收尾）就要收掉聲音：' + JSON.stringify(log));
  const count = await page.evaluate(() => belt.length);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => belt.length), count, '停了以後不可再接下一段');
  /* 走到一半被換房（老師關區、讀檔）：聲音跟著收 */
  await page.evaluate(() => { delete zoneWorld('pro-04').puzzle; });
  await go(page, 'sort-3'); await page.evaluate(() => { belt.length = 0; });
  for (let i = 0; i < 12 && !await page.evaluate(() => belt.some(e => e[0] === 'run')); i++) {
    await idle(page);
    await page.evaluate(() => { const h = battleScene.quest.puzzle.host; h.act(h.next()); });
    await page.waitForTimeout(60);
  }
  assert.ok(await page.evaluate(() => belt.some(e => e[0] === 'run')), '第 3 房要有帶子聲');
  await page.evaluate(() => { Zones.enter('sort-1', ''); });
  await inRoom(page, 'sort-1');
  assert.equal(await page.evaluate(() => belt.at(-1)[0]), 'stop', '離房後最後一個動作是收聲');
  const after = await page.evaluate(() => belt.length);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => belt.length), after, '離房後不可再響');
});

test('v88 第 3 房手機：站在放行桿前，「出信口」和「托盤落點」兩個名牌不貼在一起', { timeout: 100000 }, async t => {
  const page = await open(t, { viewport: { width: 667, height: 375 }, touch: true });
  await go(page, 'sort-3');
  await page.evaluate(() => { const q = battleScene.quest, lever = q.thing('release:feed'); q.lastX = lever.x; battleScene.hero.setPosition(lever.x, lever.base); battleScene.syncHeroBody(); });
  await page.waitForTimeout(1500);
  const gap = await page.evaluate(() => {
    const box = text => battleScene.children.list.find(c => c.text === text).getBounds(), a = box('出信口'), b = box('托盤落點');
    return Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
  });
  assert.ok(gap >= 12, '兩個名牌只隔 ' + gap);
});

/* 手機：按鍵、搖桿、小地圖底下不放要按的東西；上方的提示與目標不壓到盤面 */
for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v87 手機 ${w}×${h}：每房要按的東西不被擋，上方文字不壓盤面`, { timeout: 300000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    for (const key of ['sort-1', ...BOARDS, 'sort-6', 'sort-10']) {
      await go(page, key);
      await page.waitForTimeout(2200);
      await page.evaluate(() => {
        window.hidden = (x, y, r) => {
          const c = phaserGame.canvas.getBoundingClientRect(), view = battleScene.cameras.main.worldView, k = c.width / 1170, m = c.height / 540;
          const sx = c.left + (x - view.x) * k, sy = c.top + y * m, rr = r * k;
          if (sx - rr < 0 || sx + rr > innerWidth) return '跑出畫面';
          const out = [];
          for (const e of document.querySelectorAll('#joyBase,.skill-cluster .skill,#btnMap,#btnEquip,#btnMenu')) {
            const b = e.getBoundingClientRect();
            if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') out.push({ name: e.id || e.className, left: b.left, right: b.right, top: b.top, bottom: b.bottom });
          }
          const g = battleScene.quest.mapG;
          out.push({ name: '小地圖', left: c.left + (g.x + 962 * g.scaleX) * k, right: c.left + (g.x + 1150 * g.scaleX) * k,
            top: c.top + (g.y + 96 * g.scaleY) * m, bottom: c.top + (g.y + 206 * g.scaleY) * m });
          return out.find(b => sx + rr > b.left && sx - rr < b.right && sy + rr > b.top && sy - rr < b.bottom)?.name || '';
        };
      });
      if (BOARDS.includes(key)) {
        /* 盤面最高點在提示框下面 */
        const top = await page.evaluate(() => {
          const q = battleScene.quest, data = PuzzleBelts.rooms[+q.key.slice(5)];
          const y = Math.min(...Object.values(data.nodes).map(n => n.y)) - 55;
          const tip = document.getElementById('tutorialMsg'), c = phaserGame.canvas.getBoundingClientRect();
          let bottom = 0;
          for (const text of [q.data.intro, q.data.doneText, ...q.data.hints.map(x => x.text)]) {
            tip.classList.remove('hint-faded'); tip.textContent = text; tip.dataset.goal = '目標：四封信都換成綠印，送進收件口';
            bottom = Math.max(bottom, (tip.getBoundingClientRect().bottom - c.top) * 540 / c.height);
          }
          return { y, bottom };
        });
        assert.ok(top.y >= 95, key + ' 盤面最高點 ' + top.y);
        assert.ok(top.bottom <= top.y, `${key} 提示框底 ${top.bottom.toFixed(0)} 壓到盤面 ${top.y}`);
      }
      const spots = await page.evaluate(() => battleScene.quest.things.filter(o => o.use).map(o => ({ id: o.id, x: o.x, base: o.base })));
      for (const o of spots) {
        await page.evaluate(o => {
          const q = battleScene.quest;
          q.lastX = o.x; battleScene.hero.setPosition(o.x, o.base); battleScene.hero.setVelocity(0, 0); battleScene.syncHeroBody();
        }, o);
        await page.waitForTimeout(550);
        assert.equal(await page.evaluate(o => hidden(o.x, o.base - 48, 14), o), '', `${key} ${o.id} 被擋`);
        if (o.id === 'pile') assert.equal(await page.evaluate(() => {
          const b = battleScene.children.list.find(c => c.text === '廢信堆').getBounds();
          return hidden(b.left, b.centerY, 1) || hidden(b.right, b.centerY, 1);
        }), '', key + ' 廢信堆的字被擋');
      }
      await shot(page, `${key}-${w}`);
    }
  });
}

test('v88 盤面房的名牌：只讓開縮小後的小地圖，走到兩端都看得到', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const key of ['sort-5', 'sort-7', 'sort-8']) {
    await go(page, key); await inRoom(page, key);
    for (const end of ['left', 'right']) {
      await page.evaluate(end => { const s = battleScene, x = end === 'left' ? 150 : s.worldW - 150; s.quest.lastX = x; s.hero.setPosition(x, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); }, end);
      await page.waitForTimeout(1600);
      const got = await page.evaluate(() => {
        const q = battleScene.quest, cam = battleScene.cameras.main, g = q.mapG, k = g.scaleX;
        const map = { left: g.x + 962 * k, right: g.x + 1150 * k, top: g.y + 96 * k, bottom: g.y + 206 * k };
        return q.plates.filter(p => p.t.visible).map(p => {
          const x = p.t.x - cam.scrollX, w = p.t.width / 2, h = p.t.height / 2;
          return { text: p.t.text, y: p.t.y, alpha: p.t.alpha, inside: x - w >= 6 && x + w <= 1164,
            clear: x + w < map.left - 8 || p.t.y - h > map.bottom + 8, over: x + w > map.left && x - w < map.right && p.t.y > map.top && p.t.y < map.bottom };
        });
      });
      for (const p of got) {
        if (p.inside && p.clear && p.y >= 100) assert.ok(p.alpha > .9, `${key} ${end}「${p.text}」不見了 ${p.alpha}`);
        if (p.over) assert.ok(p.alpha < .1, `${key} ${end}「${p.text}」壓在小地圖上`);
      }
      const want = { 'sort-8 left': '寫信桌' }[key + ' ' + end];
      if (want) assert.ok(got.some(p => p.text === want && p.alpha > .9), key + ' 看不到' + want);
      await shot(page, `plates-${key}-${end}`);
    }
  }
});
