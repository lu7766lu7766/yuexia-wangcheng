/* v93 工作包 4：sortreply 分揀室與回信室。
   每對都用真按鍵從房間入口走，不瞬移到缺口上。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.V93_SHOTS || '/tmp/v93-sortreply-shots';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, { job = 'builder', mobile = false, calm = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({
    serviceWorkers: 'block',
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, reducedMotion: calm ? 'reduce' : 'no-preference'
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, columns]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns }; Gates.last = Date.now();
  }, [job, COLUMNS]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  if (calm) await page.evaluate(() => { battleScene.fxReduced = true; });
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => {
  const s = battleScene, h = s.hero, q = s.quest;
  return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), phase: q.phase, safe: q.safe.map(Math.round), entry: q.entry.map(Math.round), form: s.form };
});
const settled = (page, room) => page.waitForFunction(k => {
  const s = battleScene, q = s?.quest;
  return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene';
}, room, { timeout: 30000 });
const quiet = page => run(page, () => {
  const s = battleScene; s.invulnUntil = 1e12;
  for (const m of s.mobs.getChildren().slice()) {
    for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy();
    if (m.elite) s.dropEliteLook?.(m);
    m.destroy();
  }
  s.mobs.clear(false, false);
});
async function enter(page, room, at) {
  await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room); await quiet(page);
}
const key = dir => dir < 0 ? 'ArrowLeft' : 'ArrowRight';
async function walk(page, x, timeout = 20000) {
  const from = (await where(page)).x; if (Math.abs(from - x) < 8) return;
  const dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout });
  await page.keyboard.up(key(dir)); await page.waitForTimeout(60);
}
async function hop(page, x, top) {
  const from = (await where(page)).x, dir = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('Space');
  if (dir) {
    await page.keyboard.down(key(dir));
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(key(dir));
  }
  await page.waitForTimeout(260); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 8000 });
}
async function jumpOut(page, room) {
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 8000 });
  await page.keyboard.up('Space'); await settled(page, room); await quiet(page);
}
async function walkOut(page, dir, room) {
  await page.keyboard.down(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 20000 });
  await page.keyboard.up(key(dir)); await settled(page, room); await quiet(page);
}
async function stays(page) {
  const a = await where(page); await page.waitForTimeout(1000); const b = await where(page);
  assert.equal(b.room, a.room, `站著不動 1 秒自己換房了：${a.room}→${b.room}`);
  assert.ok(Math.abs(b.y - a.y) < 8, `站著不動 1 秒掉下去了：${a.y}→${b.y}`);
}
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator('canvas').first().screenshot({ path: path.join(SHOTS, name + '.png') });
};
const solve = (page, zone, flags) => run(page, ([z, f]) => {
  const w = zoneWorld(z); for (const x of f) if (!w.solved.includes(x)) w.solved.push(x); save(true);
}, [zone, flags]);
const setGates = (page, ids) => run(page, ids => {
  Gates.data = { at: Date.now(), classes: { 112: ids }, columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] };
  Gates.last = Date.now();
  battleScene.quest?.syncFogWalls?.();
}, ids);
const tipText = page => run(page, () => document.getElementById('tutorialMsg')?.textContent || '');

/* 爬西翼左緣兩階到 y256 分揀室入口 */
async function climbWestLeft(page) {
  await walk(page, 420);
  await hop(page, 420, 360);
  await walk(page, 370);
  await hop(page, 220, 256);
}

/* 化蝠飛上 sort-6 的某一點（x, y），回傳目前房間 */
async function flyAsBat(page, tx, ty, ms = 4000) {
  await run(page, () => {
    const s = battleScene;
    s.mana = s.maxMana || 200;
    s.transformCdUntilByForm = {};
    if (s.form !== '蝙蝠') s.transform('蝙蝠');
  });
  await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 5000 });
  const start = Date.now();
  while (Date.now() - start < ms) {
    const st = await where(page);
    if (st.room !== 'sort-6') {
      await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space');
      return st.room;
    }
    const dx = tx - st.x, dy = ty - st.y;
    await page.keyboard[dx < -8 ? 'down' : 'up']('ArrowLeft');
    await page.keyboard[dx > 8 ? 'down' : 'up']('ArrowRight');
    await page.keyboard[dy < 8 ? 'down' : 'up']('Space');
    if (Math.abs(dx) < 16 && dy >= 0 && st.y <= ty + 8) break;
    await page.waitForTimeout(30);
  }
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space');
  return (await where(page)).room;
}

test('分揀室資料：Castle.check() 空、Castle.pending 空、下排無 teleport、舊代號安全點', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => ({
    check: Castle.check(),
    pending: Castle.pending,
    tele: Object.keys(Castle.zones['pro-04'].openings).flatMap(k => Castle.openings(k).filter(o => o.teleport).map(o => k + '.' + o.id)),
    sortDoorX: [2, 3, 4, 5, 7, 8].map(n => [n, ZONES.rooms['sort-' + n].things.find(t => t.type === 'sort-door')?.x]),
    sortDoorsLeft: ['sort-1', 'sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-6', 'sort-7', 'sort-8', 'sort-10'].flatMap(k => Castle.openings(k).filter(o => o.kind === 'door' && o.id !== 'to-guard' && o.id !== 'short-sort').map(o => k + '.' + o.id)),
    safeSort1: Passage.safeSpot({ key: 'sort-1', s: battleScene }, 100, 470),
    dirs: [1, 2, 3, 4, 5].map(n => Castle.openings('sort-' + n).find(o => o.id === 'to-' + (n + 1)).dir),
    backDirs: [2, 3, 4, 5, 6].map(n => Castle.openings('sort-' + n).find(o => o.id === 'to-' + (n - 1)).dir),
    oldAliasWest: ZONES.rooms['trunk-west'].alias['door-pro-04'],
    oldAliasSort1: ZONES.rooms['sort-1'].alias['door-pro-04'],
  }));
  assert.deepEqual(r.check, [], 'Castle.check() 應為空');
  assert.deepEqual(r.pending, [], 'Castle.pending 應清空');
  assert.deepEqual(r.tele, [], '分揀室不可有 teleport');
  assert.deepEqual(r.sortDoorX, [[2, 34], [3, 34], [4, 34], [5, 34], [7, 1666], [8, 1666]], 'sort-2~5 擋板在 x34，sort-7/8 在右側');
  assert.deepEqual(r.dirs, ['left', 'left', 'left', 'left', 'left'], '下排前進方向為 left');
  assert.deepEqual(r.backDirs, ['right', 'right', 'right', 'right', 'right'], '下排回程方向為 right');
  assert.deepEqual(r.sortDoorsLeft, [], '除守衛門與暫未改的 short-sort 外不應有普通 door');
  assert.equal(r.oldAliasWest, 'to-sort1');
  assert.equal(r.oldAliasSort1, 'to-trunk');
  // 舊代號進房檢查
  await enter(page, 'trunk-west', 'door-pro-04');
  await stays(page);
  await enter(page, 'sort-1', 'door-pro-04');
  await stays(page);
  await enter(page, 'sort-6', 'to-7');
  await stays(page);
  await enter(page, 'sort-10', 'to-6');
  await stays(page);
});

test('第 19 對 trunk-west ↔ sort-1：高台走過去、反向回來、老師關區只封左上不封左下', { timeout: 150000 }, async t => {
  const page = await open(t);
  // 城門已完成（避免包 1 的 to-square 無 band 霧牆整面蓋住左上出口）
  await run(page, () => { if (!S.lit.includes('pro-01')) S.lit.push('pro-01'); const w = zoneWorld('pro-01'); if (!w.solved.includes('engine3')) w.solved.push('engine3'); save(true); });
  // 1. 老師關分揀室：左下往 square 通行，左上 to-sort1 擋住且說原因
  await setGates(page, ['trunk', 'pro-01']);
  await enter(page, 'trunk-west', 'to-hall');
  await stays(page);
  const blockReason = await run(page, () => Passage.why(battleScene.quest, Castle.openings('trunk-west').find(o => o.id === 'to-sort1')));
  assert.ok(blockReason && blockReason.includes('還沒開放'), '老師關區應擋住並說原因：' + blockReason);
  const sqReason = await run(page, () => {
    const w = Castle.openings('trunk-west').find(o => o.id === 'to-square');
    return { band: Castle.openings('trunk-west').find(o => o.id === 'to-sort1').band, y: w.y };
  });
  assert.deepEqual(sqReason.band, [0, 285]);
  assert.equal(sqReason.y, 470);
  await climbWestLeft(page);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(700); await page.keyboard.up('ArrowLeft');
  assert.equal((await where(page)).room, 'trunk-west', '老師關區時不可進分揀室');
  await shot(page, 'p19-west-locked-desktop');

  // 2. 老師開分揀室：爬上兩階高台從左緣走進 sort-1
  await setGates(page, Object.keys(await run(page, () => Castle.zones)));
  await enter(page, 'trunk-west', 'to-hall');
  await climbWestLeft(page);
  await shot(page, 'p19-west-desktop');
  await walkOut(page, -1, 'sort-1');
  await stays(page);
  const st1 = await where(page);
  assert.ok(st1.x > 1300, '應落在 sort-1 右緣地面：' + st1.x);
  await shot(page, 'p19-sort1-landed-desktop');

  // 3. 反向走回 trunk-west 高台
  await walkOut(page, 1, 'trunk-west');
  await stays(page);
  const stW = await where(page);
  assert.ok(stW.x < 180 && Math.abs(stW.y - 256) < 8, `應回到西翼左上高台：(${stW.x}, ${stW.y})`);
});

test('分揀室下排向西走（sort-1↔2…5↔6）：未解擋住、解開走過、反向回來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'sort-1', 'to-trunk');
  await walkOut(page, -1, 'sort-2');
  await stays(page);
  // 未解 sort-2：左邊擋板擋住，不可過到 sort-3
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(2600); await page.keyboard.up('ArrowLeft');
  assert.equal((await where(page)).room, 'sort-2', '未解 sort-2 不可進 sort-3');
  // 反向可回 sort-1
  await walkOut(page, 1, 'sort-1');
  await stays(page);
  // 全部解開後一路向西從 sort-1 走到 sort-6，再反向走回 sort-1
  await solve(page, 'pro-04', ['sort-2', 'sort-3', 'sort-4', 'sort-5']);
  await enter(page, 'sort-1', 'to-trunk');
  for (const next of ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-6']) {
    await walkOut(page, -1, next);
    await stays(page);
  }
  for (const back of ['sort-5', 'sort-4', 'sort-3', 'sort-2', 'sort-1']) {
    await walkOut(page, 1, back);
    await stays(page);
  }
});

test('第 29 對 sort-1 ↔ sort-9：守衛門未解擋住、解開進入、返回 sort-1', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'sort-1', 'to-trunk');
  const blocked = await run(page, () => Passage.why(battleScene.quest, Castle.openings('sort-1').find(o => o.id === 'to-guard')));
  assert.ok(blocked, '未解 sort-8 應擋住守衛門');
  await solve(page, 'pro-04', ['sort-8']);
  await enter(page, 'sort-1', 'to-trunk');
  const openWhy = await run(page, () => Passage.why(battleScene.quest, Castle.openings('sort-1').find(o => o.id === 'to-guard')));
  assert.equal(openWhy, '', '解開 sort-8 後守衛門應可進');
  await walk(page, 900);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-9', null, { timeout: 15000 });
  await settled(page, 'sort-9');
  await stays(page);
  await walk(page, 90);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-1', null, { timeout: 15000 });
  await settled(page, 'sort-1');
  await stays(page);
});

test('第 30 對 sort-6 ↔ sort-7 & 第 31 對 sort-6 ↔ sort-10：口子分離、能力門禁、蝠飛上台、密室來回', { timeout: 240000 }, async t => {
  const page = await open(t);
  // 驗證兩個口子範圍完全不重疊
  const ranges = await run(page, () => {
    const ops = Castle.openings('sort-6');
    const sec = ops.find(o => o.id === 'to-secret');
    const main = ops.find(o => o.id === 'to-7');
    return {
      sec: Passage.range(sec), secAbility: sec.ability, secPass: sec.pass,
      main: Passage.range(main), mainNeed: main.need, mainRoute: main.needRoute,
      step: ZONES.rooms['sort-6'].steps[0],
      s7Hole: Passage.range(Castle.openings('sort-7').find(o => o.id === 'to-6')),
      s7FeedX: PuzzleBelts.rooms[7].controls['release:feed'].x,
    };
  });
  assert.deepEqual(ranges.sec, [660, 755]);
  assert.equal(ranges.secAbility, 'bat');
  assert.equal(ranges.secPass, 'flight');
  assert.deepEqual(ranges.main, [850, 990]);
  assert.ok(ranges.s7Hole[1] + 40 <= ranges.s7FeedX, `sort-7 缺口(${ranges.s7Hole})不可壓到 release:feed(${ranges.s7FeedX})`);

  // 1. 未解 sort-ambush、無能力時：to-7 擋住、y130 石台未伸出、往右可回 sort-5
  await enter(page, 'sort-6', 'to-5');
  await stays(page);
  const preCheck = await run(page, () => ({
    why7: Passage.why(battleScene.quest, Castle.openings('sort-6').find(o => o.id === 'to-7')),
    stepOn: battleScene.quest.passage.steps[0].on,
    whySec: Passage.why(battleScene.quest, Castle.openings('sort-6').find(o => o.id === 'to-secret')),
  }));
  assert.ok(preCheck.why7, '未解 sort-ambush 不可進 sort-7');
  assert.equal(preCheck.stepOn, false, '未飛過羽翼記號前 y130 石台不可伸出');
  assert.ok(preCheck.whySec.includes('蝙蝠'), '非蝙蝠不可進密室');
  await walkOut(page, 1, 'sort-5'); // 退得回來
  await stays(page);

  // 2. 解開伏擊後，測試霧與二段跳不可觸發 sort-flight 或伸出 y130 石台
  await solve(page, 'pro-04', ['sort-ambush']);
  await run(page, async () => {
    for (const k of ['wolf', 'bat', 'mist', 'airJump']) grantAbility(k, 'test');
    await battleScene.loadFormArt?.('bat');
    await battleScene.loadFormArt?.('mist');
  });
  await enter(page, 'sort-6', 'to-5');
  await shot(page, 'p30-31-sort6-before-desktop');
  await run(page, () => {
    const s = battleScene; s.mana = 200; s.transformCdUntilByForm = {};
    s.transform('霧');
    s.hero.setPosition(830, 210); s.syncHeroBody();
  });
  await page.waitForTimeout(250);
  assert.equal(await run(page, () => battleScene.quest.routeDone('sort-flight')), false, '化霧不可完成 sort-flight');
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '化霧不可讓 y130 石台伸出');
  // 確認人形二段跳也不可完成
  await run(page, () => { const s = battleScene; s.revertForm?.('death'); s.hero.setPosition(830, 230); s.hero.body.setVelocity(0, 0); s.syncHeroBody(); });
  await page.waitForTimeout(250);
  assert.equal(await run(page, () => battleScene.quest.routeDone('sort-flight')), false, '人形/二段跳不可完成 sort-flight');
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '人形/二段跳不可讓 y130 石台伸出');

  // 3. 密室（第 31 對）：先用蝙蝠從 x707.5 飛進 sort-10，再從缺口掉回 sort-6，不會完成主線蝠飛
  await enter(page, 'sort-6', 'to-5');
  await walk(page, 707);
  const enteredSecret = await flyAsBat(page, 707, 195, 5000);
  assert.equal(enteredSecret, 'sort-10', '化蝠從通風口 x660~755 應進入 sort-10');
  await settled(page, 'sort-10'); await quiet(page);
  await stays(page);
  await shot(page, 'p31-sort10-desktop');
  // 從 sort-10 地板缺口 x300 掉回 sort-6
  await walk(page, 300);
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-6', null, { timeout: 10000 });
  await settled(page, 'sort-6'); await quiet(page);
  assert.equal(await run(page, () => battleScene.quest.routeDone('sort-flight')), false, '從密室掉回 sort-6 不可順便完成 sort-flight');

  // 4. 主線（第 30 對）：真的化蝠飛過 y230 羽翼記號，落台後 y130 石台伸出，跳上頂口進 sort-7，再從 sort-7 缺口掉回 sort-6
  await walk(page, 700);
  const stayedSort6 = await flyAsBat(page, 850, 200, 4000);
  assert.equal(stayedSort6, 'sort-6');
  await page.waitForFunction(() => battleScene.quest.routeDone('sort-flight'), null, { timeout: 5000 });
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].on && battleScene.quest.passage.steps[0].zone.body.enable, null, { timeout: 5000 });
  await run(page, () => { if (battleScene.form !== '人') battleScene.revertForm?.('death'); });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 230) < 8, null, { timeout: 5000 });
  await shot(page, 'p30-sort6-step-out-desktop');
  await walk(page, 920);
  // 短跳站上 y130 石台（若跳太高直接過頂口 y82 進 sort-7 也可，先驗能從石台進 sort-7）
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.quest.key === 'sort-7' || battleScene.hero.body.bottom < 120, null, { polling: 'raf', timeout: 5000 });
  await page.keyboard.up('Space');
  if ((await where(page)).room === 'sort-6') {
    await page.waitForFunction(() => battleScene.quest.key === 'sort-7' || (battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 130) < 8), null, { timeout: 5000 });
    if ((await where(page)).room === 'sort-6') await jumpOut(page, 'sort-7');
  }
  await settled(page, 'sort-7'); await quiet(page);
  await stays(page);
  await shot(page, 'p30-sort7-landed-desktop');
  // 反向從 sort-7 左側缺口 x130 掉回 sort-6
  await walk(page, 130);
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-6', null, { timeout: 10000 });
  await settled(page, 'sort-6'); await quiet(page);
  await stays(page);
});

test('手機 844×390 截圖：第 19、30、31 對（西翼左上高台、廢信坑、共用帶、密室）', { timeout: 180000 }, async t => {
  const page = await open(t, { mobile: true });
  await solve(page, 'pro-04', ['sort-ambush']);
  await enter(page, 'trunk-west', 'to-hall');
  await climbWestLeft(page);
  await shot(page, 'p19-west-mobile');
  await enter(page, 'sort-6', 'to-5');
  await shot(page, 'p30-31-sort6-mobile');
  await enter(page, 'sort-7', 'to-6');
  await shot(page, 'p30-sort7-mobile');
  await enter(page, 'sort-10', 'to-6');
  await shot(page, 'p31-sort10-mobile');
});
