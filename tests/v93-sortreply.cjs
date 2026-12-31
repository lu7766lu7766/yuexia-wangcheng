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
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; Lantern.off = true; pickJob(job); startGame();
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
    sortDoorsLeft: ['sort-1', 'sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-6', 'sort-7', 'sort-8', 'sort-10'].flatMap(k => Castle.openings(k).filter(o => o.kind === 'door' && o.id !== 'to-guard').map(o => k + '.' + o.id)),
    replyDoorsLeft: ['reply-1', 'reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-6', 'reply-7', 'reply-8', 'reply-10'].flatMap(k => Castle.openings(k).filter(o => o.kind === 'door' && o.id !== 'to-guard').map(o => k + '.' + o.id)),
    safeSort1: Passage.safeSpot({ key: 'sort-1', s: battleScene }, 100, 470),
    dirs: [1, 2, 3, 4, 5].map(n => Castle.openings('sort-' + n).find(o => o.id === 'to-' + (n + 1)).dir),
    backDirs: [2, 3, 4, 5, 6].map(n => Castle.openings('sort-' + n).find(o => o.id === 'to-' + (n - 1)).dir),
    oldAliasWest: ZONES.rooms['trunk-west'].alias['door-pro-04'],
    oldAliasSort1: ZONES.rooms['sort-1'].alias['door-pro-04'],
  }));
  /* v95：主幹兩台捷徑籠（trunk-west.short-sort、trunk-upper.short-reply）由主控在 trunk.js 拿掉；只略過這兩個開口的訊息 */
  assert.deepEqual(r.check.filter(m => !/trunk\/trunk-(west\.short-sort|upper\.short-reply)/.test(m)), [], 'Castle.check() 應為空');
  assert.deepEqual(r.pending, [], 'Castle.pending 應清空');
  assert.deepEqual(r.tele, [], '分揀室不可有 teleport');
  assert.deepEqual(r.sortDoorX, [[2, 34], [3, 34], [4, 34], [5, 34], [7, 1666], [8, 1666]], 'sort-2~5 擋板在 x34，sort-7/8 在右側');
  assert.deepEqual(r.dirs, ['left', 'left', 'left', 'left', 'left'], '下排前進方向為 left');
  assert.deepEqual(r.backDirs, ['right', 'right', 'right', 'right', 'right'], '下排回程方向為 right');
  assert.deepEqual(r.sortDoorsLeft, [], '分揀室除守衛門外不應有普通 door');
  assert.deepEqual(r.replyDoorsLeft, [], '回信室除守衛門外不應有普通 door');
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
  /* v94：第 2、3 房中間多了齒輪大廳（跳法在 run-sort-v94 走過），這裡進房後直接站到另一頭 */
  const acrossR1 = async dir => {
    await walkOut(page, dir, 'sort-r1');
    await run(page, d => { const s = battleScene; s.hero.setPosition(d < 0 ? 110 : s.quest.data.width - 110, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = s.hero.x; }, dir);
  };
  for (const next of ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-6']) {
    if (next === 'sort-3') await acrossR1(-1);
    await walkOut(page, -1, next);
    await stays(page);
  }
  for (const back of ['sort-5', 'sort-4', 'sort-3', 'sort-2', 'sort-1']) {
    if (back === 'sort-2') await acrossR1(1);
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
  await solve(page, 'pro-04', ['sort-8']);
  await enter(page, 'sort-8', 'to-7');
  await shot(page, 'p32-sort8-mobile');
  await enter(page, 'trunk-upper', 'from-west');
  await walk(page, 890);
  await shot(page, 'p18-36-upper-mobile');
  await solve(page, 'pro-05', ['reply-ambush', 'reply-8']);
  // reply-3 鎖著手機截圖（未解時 m3 月石擋在 x720，停在 x640）
  await run(page, () => { const w = zoneWorld('pro-05'); w.solved = w.solved.filter(x => x !== 'reply-3'); save(true); });
  await enter(page, 'reply-3', 'to-reply2');
  await walk(page, 640);
  await shot(page, 'p33-reply3-locked-mobile');
  // reply-3 可搭手機截圖
  await solve(page, 'pro-05', ['reply-3']);
  await enter(page, 'reply-3', 'to-reply2');
  await walk(page, 940);
  await shot(page, 'p33-reply3-open-mobile');
  // reply-4 人站在吊橋上（解完顯示吊橋 b1）手機截圖
  await solve(page, 'pro-05', ['reply-4']);
  await enter(page, 'reply-4', 'to-reply3');
  await shot(page, 'p33-reply4-mobile');
  await run(page, () => { const s = battleScene; s.hero.setPosition(915, 290); s.hero.body.setVelocity(0, 0); s.syncHeroBody(); });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 290) < 6, null, { timeout: 5000 });
  await shot(page, 'p33-reply4-bridge-mobile');
  await enter(page, 'reply-8', 'to-reply7');
  await shot(page, 'p36-reply8-mobile');
});

/* 走到地板缺口掉下去，停穩 */
async function dropTo(page, x, room) {
  const from = (await where(page)).x, dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([k, x, d]) => battleScene?.quest?.key === k || (battleScene.hero.x - x) * d >= -4, [room, x, dir], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 12000 });
  await settled(page, room); await quiet(page);
}
/* 從主幹某一房通往某一區的每一個口，老師關區時都要擋住並說原因 */
const closedMouths = (page, room, zone) => run(page, ([r, z]) => Castle.openings(r).filter(o => o.to && Castle.zoneOf(o.to) === z).map(o => Passage.why(battleScene.quest, o)), [room, zone]);

test('第 32 對 sort-9 → sort-r2：守衛房地板口打贏前蓋著、打贏後掉下去寫 sort-short、舊旗標相容', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'sort-9', 'back');
  await stays(page);
  // 未打贏：地板蓋扣著，走過去不會掉
  assert.ok(await run(page, () => Passage.why(battleScene.quest, Castle.openings('sort-9').find(o => o.id === 'short-sort'))));
  await walk(page, 1090); /* 走過整塊地板蓋 */
  await page.waitForTimeout(700);
  assert.equal((await where(page)).room, 'sort-9', '未打贏不可掉進蒸汽長廊');
  // 打贏後掉下去，自動寫入 short:["trunk"] 與 sort-short
  await run(page, () => { S.lit.push('pro-04'); });
  await enter(page, 'sort-9', 'back');
  await walk(page, 800);
  await shot(page, 'p32-sort9-open-desktop');
  await dropTo(page, 940, 'sort-r2');
  await stays(page);
  const f = await run(page, () => [zoneWorld('pro-04').short.includes('trunk'), zoneWorld('pro-04').solved.includes('sort-short')]);
  assert.deepEqual(f, [true, true], '地板口換房成功後應寫入 short.trunk 與 sort-short');
  await shot(page, 'p32-sortr2-landed-desktop');
  // 抵達口只下不上
  assert.ok(await run(page, () => Passage.why(battleScene.quest, Castle.openings('sort-r2').find(o => o.id === 'short-sort'))));
  // 舊存檔只有 sort-short 沒點亮、沒寫 short.trunk，地板口一樣是開的
  await run(page, () => { S.lit = S.lit.filter(k => k !== 'pro-04'); const w = zoneWorld('pro-04'); w.short = []; save(true); });
  await enter(page, 'sort-9', 'back');
  await walk(page, 800);
  await dropTo(page, 940, 'sort-r2');
  await stays(page);
  // 老師關分揀室：主幹西翼通往分揀室的每一個口都擋住且說原因
  await setGates(page, ['trunk', 'pro-01']);
  await enter(page, 'trunk-west', 'to-hall');
  const whyOff = await closedMouths(page, 'trunk-west', 'pro-04');
  assert.ok(whyOff.length && whyOff.every(w => w.includes('還沒開放')), '老師關區應擋住並說原因：' + whyOff);
  // 舊代號安全點
  await setGates(page, Object.keys(await run(page, () => Castle.zones)));
  await enter(page, 'trunk-west', 'sort-wall');
  await stays(page);
  for (const at of ['pile', 'short-sort']) {
    await enter(page, 'sort-8', at);
    await stays(page);
  }
});

test('第 18 對 trunk-upper ↔ reply-1：三階墨石浮台跳進頂口、反向落下、老師關區擋住', { timeout: 150000 }, async t => {
  const page = await open(t);
  // 老師關回信室：頂口擋住且說原因
  await setGates(page, ['trunk', 'pro-01']);
  await enter(page, 'trunk-upper', 'from-west');
  const whyOff = await run(page, () => Passage.why(battleScene.quest, Castle.openings('trunk-upper').find(o => o.id === 'to-reply1')));
  assert.ok(whyOff.includes('還沒開放'), '老師關區應擋住：' + whyOff);
  await setGates(page, Object.keys(await run(page, () => Castle.zones)));
  await enter(page, 'trunk-upper', 'from-west');
  await walk(page, 850);
  await hop(page, 850, 360);
  await hop(page, 1000, 250);
  await hop(page, 890, 140);
  await shot(page, 'p18-upper-desktop');
  await jumpOut(page, 'reply-1');
  await stays(page);
  await shot(page, 'p18-reply1-landed-desktop');
  // 反向從 reply-1 x310 缺口落下回 trunk-upper
  await walk(page, 310);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-upper', null, { timeout: 10000 });
  await settled(page, 'trunk-upper'); await quiet(page);
  await stays(page);
  // 舊代號進房
  await enter(page, 'trunk-upper', 'door-pro-05');
  await stays(page);
});

test('第 33 對 reply-3 ↔ reply-4：石台缺口（未解蓋著說原因、跳上掉下、地板蓋、站在吊橋不誤掉、直走與狼衝都不掉回 reply-3）', { timeout: 180000 }, async t => {
  const page = await open(t);
  const checkGeom = await run(page, () => {
    const r3Op = Castle.openings('reply-3').find(o => o.id === 'to-reply4');
    const r4Op = Castle.openings('reply-4').find(o => o.id === 'to-reply3');
    const steps = ZONES.rooms['reply-3'].steps || [];
    const oldParts = [typeof sortPilePart, typeof replyShortcutPart, !!SORT_TEX['s-chute'], !!REPLY_TEX['r-ladder']];
    return { r3Op, r4Op, r3Range: Passage.range(r3Op), steps: steps.map(p => [p.x1, p.x2, p.top]), oldParts };
  });
  assert.equal(checkGeom.r3Op.pass, 'hole');
  assert.equal(checkGeom.r4Op.pass, 'hole');
  assert.deepEqual(checkGeom.steps.map(p => p[2]), [360, 250, 140], 'reply-3 往上三階石台');
  const top = checkGeom.steps[2];
  assert.ok(top[0] >= checkGeom.r3Range[0] && top[1] <= checkGeom.r3Range[1] + 30, `最高石台 ${top} 要在缺口 ${checkGeom.r3Range} 正下方`);
  assert.deepEqual(checkGeom.oldParts, ['undefined', 'undefined', false, false], '舊零件與專用貼圖應已清除');

  // 1. 未解 reply-3：鐵柵蓋著、石台沒伸出、說得出原因
  await enter(page, 'reply-3', 'to-reply2');
  await stays(page);
  const lockedInfo = await run(page, () => {
    const op = Castle.openings('reply-3').find(o => o.id === 'to-reply4');
    const st = battleScene.quest.passage, H = st.holes.find(h => h.op.id === 'to-reply4');
    return { why: Passage.why(battleScene.quest, op), shut: H.shut && H.grate.some(g => g.visible), steps: st.steps.map(p => p.on) };
  });
  assert.ok(lockedInfo.why && lockedInfo.why.includes('閘門'), '未解應擋住並說原因：' + lockedInfo.why);
  assert.equal(lockedInfo.shut, true, '未解時缺口應蓋著鐵柵');
  assert.deepEqual(lockedInfo.steps, [false, false, false]);
  await walk(page, 640);
  await shot(page, 'p33-reply3-locked-desktop');

  // 2. 解開 reply-3：石台伸出、跳上 reply-4
  await solve(page, 'pro-05', ['reply-3']);
  await enter(page, 'reply-3', 'to-reply2');
  await walk(page, 1050);
  await shot(page, 'p33-reply3-open-desktop');
  await hop(page, 1050, 360);
  await hop(page, 1020, 250);
  await hop(page, 890, 140);
  await walk(page, 830);
  await jumpOut(page, 'reply-4');
  await stays(page);
  await shot(page, 'p33-reply4-landed-desktop');
  // 地板蓋蓋著：走過缺口不會掉
  await walk(page, 1000); await walk(page, 860);
  assert.equal((await where(page)).room, 'reply-4');
  // 拉開地板蓋，掉回 reply-3
  await walk(page, 1080);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => !battleScene.quest.passage.holes.find(h => h.op.id === 'to-reply3').shut, null, { timeout: 5000 });
  await dropTo(page, 915, 'reply-3');
  await stays(page);

  // 3. reply-4 解開後：站在吊橋 b1 (y290) 上 1 秒不會掉下去
  await solve(page, 'pro-05', ['reply-4']);
  await enter(page, 'reply-4', 'to-reply3');
  await run(page, () => { const s = battleScene; s.hero.setPosition(915, 290); s.hero.body.setVelocity(0, 0); s.syncHeroBody(); });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 290) < 6, null, { timeout: 5000 });
  await shot(page, 'p33-reply4-bridge-desktop');
  await stays(page);

  // 4. 主線直走：從 x1360 一路往左直走到左邊出口進 reply-5，不會掉回 reply-3
  await enter(page, 'reply-4', 'to-reply3');
  await walk(page, 1360);
  await walkOut(page, -1, 'reply-5');
  await stays(page);

  // 5. 全速狼衝：從 x1360 往左全速狼衝到左邊出口進 reply-5，不會掉回 reply-3
  await run(page, async () => { grantAbility('wolf', 'test'); await battleScene.loadFormArt('wolf'); });
  await enter(page, 'reply-4', 'to-reply3');
  await walk(page, 1360);
  await run(page, () => { const s = battleScene; s.mana = 200; s.transformCdUntilByForm = {}; s.face = -1; s.transform('狼'); });
  await page.waitForFunction(() => battleScene.form === '狼', null, { timeout: 5000 });
  await page.keyboard.down('ArrowLeft');
  try {
    await page.waitForFunction(() => battleScene.quest.key === 'reply-5' || battleScene.quest.key === 'reply-3', null, { timeout: 15000 });
  } finally {
    await page.keyboard.up('ArrowLeft');
  }
  assert.equal((await where(page)).room, 'reply-5', '全速狼衝經過 x915 地板蓋不可被送回 reply-3');
  await settled(page, 'reply-5'); await quiet(page);
  await stays(page);
});

test('第 34 對 reply-6 ↔ reply-7 核對：二段跳落台後才伸 y165 石台、霧縫保留、無能力退得回來', { timeout: 150000 }, async t => {
  const page = await open(t);
  // 1. 核對資料與伏擊共用 lockAmbush、霧縫 x86 保留
  const info = await run(page, () => ({
    crack: ZONES.rooms['reply-6'].things.find(x => x.id === 'crack'),
    step: ZONES.rooms['reply-6'].steps[0],
    r6Op: Castle.openings('reply-6').find(o => o.id === 'to-reply7'),
    r7Op: Castle.openings('reply-7').find(o => o.id === 'to-reply6'),
  }));
  assert.equal(info.crack.x, 86);
  assert.equal(info.step.top, 165);
  assert.equal(info.r6Op.x, 240);
  assert.equal(info.r7Op.x, 50);

  // 2. 無能力：未解伏擊不可進 reply-7、石台未伸出、從右緣退得回 reply-5
  await enter(page, 'reply-6', 'to-reply5');
  await stays(page);
  assert.ok(await run(page, () => Passage.why(battleScene.quest, Castle.openings('reply-6').find(o => o.id === 'to-reply7'))));
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false);
  await walkOut(page, 1, 'reply-5');
  await stays(page);

  // 3. 解開伏擊但無二段跳：仍過不去也退得回來
  await solve(page, 'pro-05', ['reply-ambush']);
  await enter(page, 'reply-6', 'to-reply5');
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '未完成二段跳落台前不可伸出 y165');
  await walkOut(page, 1, 'reply-5');
  await stays(page);
});

test('第 35 對 reply-8 ↔ reply-9 & 第 36 對 reply-8 → reply-5：守衛門與捷徑地板口（追逐中不可提前掉下去）', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'reply-8', 'to-reply7');
  await stays(page);
  // 未解 reply-8：守衛門與捷徑口都擋住
  const pre = await run(page, () => ({
    whyGuard: Passage.why(battleScene.quest, Castle.openings('reply-8').find(o => o.id === 'to-guard')),
    whyShort: Passage.why(battleScene.quest, Castle.openings('reply-8').find(o => o.id === 'short-reply')),
    door: ZONES.rooms['reply-8'].things.find(x => x.id === 'exit').x, range: Passage.range(Castle.openings('reply-8').find(o => o.id === 'short-reply'))
  }));
  assert.ok(pre.whyGuard, '未解 reply-8 不可進守衛房');
  assert.ok(pre.whyShort, '未解 reply-8 不可提前掉進捷徑口');
  assert.ok(pre.range[0] > pre.door + 40, `地板口 ${pre.range} 要在出口門 ${pre.door} 後面`);
  await walk(page, 82);
  await page.waitForTimeout(700);
  assert.equal((await where(page)).room, 'reply-8', '追逐起點不可掉下去');
  // 解開 reply-8：守衛門來回
  await solve(page, 'pro-05', ['reply-8']);
  await enter(page, 'reply-8', 'to-reply7');
  await walk(page, 1590);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-9', null, { timeout: 15000 });
  await settled(page, 'reply-9');
  await stays(page);
  await walk(page, 90);
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-8', null, { timeout: 15000 });
  await settled(page, 'reply-8');
  await stays(page);
  // 捷徑口：reply-8 → reply-5 寫入 short.trunk 與 reply-short
  await solve(page, 'pro-05', ['reply-5']);
  await walk(page, 1700);
  await shot(page, 'p36-reply8-open-desktop');
  await dropTo(page, 1800, 'reply-5');
  await stays(page);
  const f = await run(page, () => [zoneWorld('pro-05').short.includes('trunk'), zoneWorld('pro-05').solved.includes('reply-short')]);
  assert.deepEqual(f, [true, true], '捷徑口換房成功應寫入 short.trunk 與 reply-short');
  // 抵達口只下不上
  assert.ok(await run(page, () => Passage.why(battleScene.quest, Castle.openings('reply-5').find(o => o.id === 'short-reply'))));
  // 舊代號進房
  await enter(page, 'trunk-upper', 'reply-ladder');
  await stays(page);
  // 老師關回信室：主幹上層通往回信室的每一個口都擋住
  await setGates(page, ['trunk', 'pro-01']);
  await enter(page, 'trunk-upper', 'from-west');
  const whyOff = await closedMouths(page, 'trunk-upper', 'pro-05');
  assert.ok(whyOff.length && whyOff.every(w => w.includes('還沒開放')), '老師關區應擋住並說原因：' + whyOff);
});
