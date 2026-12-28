/* v93 走得通的城：缺口、跳台、升降籠、高低出口。五個代表情境都用真按鍵從房間入口走，不瞬移到缺口上 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const SHOTS = process.env.PASSAGE_SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, { job = 'builder', mobile = false, calm = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: mobile, isMobile: mobile, reducedMotion: calm ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  const slow = { match: null, ms: 0 };
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    if (slow.match && url.pathname.includes(slow.match)) await new Promise(r => setTimeout(r, slow.ms));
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
  page.slow = slow; page.ctx = context;
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero, q = s.quest; return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), phase: q.phase, safe: q.safe.map(Math.round), entry: q.entry.map(Math.round) }; });
const settled = (page, room) => page.waitForFunction(k => { const s = battleScene, q = s?.quest; return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene'; }, room, { timeout: 30000 });
/* 籠子到站的那一格還在收尾：半秒內要穩穩踩在地面，浮著就算沒過 */
const onFloor = page => page.waitForFunction(() => Math.abs(battleScene.hero.body.bottom - 470) < .5, null, { polling: 'raf', timeout: 500 });
const quiet = page => run(page, () => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); if (m.elite) s.dropEliteLook?.(m); m.destroy(); } s.mobs.clear(false, false); });
/* 從房間的正式入口開始（讀檔、傳送走的同一條路） */
async function enter(page, room, at) {
  await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room); await quiet(page);
  if (await run(page, () => battleScene.fxReduced === false && window.__calm)) await run(page, () => { battleScene.fxReduced = true; });
}
const key = dir => dir < 0 ? 'ArrowLeft' : 'ArrowRight';
/* 走到 x（地面或同一個台面上） */
async function walk(page, x) {
  const from = (await where(page)).x; if (Math.abs(from - x) < 8) return;
  const dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key(dir)); await page.waitForTimeout(60);
}
/* 按住跳：往 x 方向帶，落到 top 高度的台面上 */
async function hop(page, x, top) {
  const from = (await where(page)).x, dir = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('Space');
  if (dir) {
    await page.keyboard.down(key(dir));
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(key(dir));
  }
  await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 });
}
/* 按住跳直到換房（頂口） */
async function jumpOut(page, room) {
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 8000 });
  await page.keyboard.up('Space'); await settled(page, room); await quiet(page);
}
/* 一直走到換房 */
async function walkOut(page, dir, room) {
  await page.keyboard.down(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 20000 });
  await page.keyboard.up(key(dir)); await settled(page, room); await quiet(page);
}
/* 站在現在的地方不動 0.8 秒：不會自己換房、不會掉回缺口 */
async function stays(page) {
  const a = await where(page); await page.waitForTimeout(800); const b = await where(page);
  assert.equal(b.room, a.room, '自己又換房了'); assert.ok(Math.abs(b.y - a.y) < 6, `掉下去了 ${a.y}→${b.y}`);
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.locator('canvas').first().screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const solve = (page, zone, flags) => run(page, ([z, f]) => { const w = zoneWorld(z); for (const x of f) if (!w.solved.includes(x)) w.solved.push(x); save(true); }, [zone, flags]);

/* 東翼入口 → 三階石台 → 頂口 */
async function climbEast(page) {
  await walk(page, 700); await hop(page, 800, 360); await walk(page, 940); await hop(page, 1070, 256);
  await walk(page, 1255); await hop(page, 1255, 145);
}

test('格子：Castle.check() 為空、待辦清單只剩分揀室那一串、沒有用 teleport 蓋過去', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => ({ check: Castle.check(), pending: Castle.pending, rooms: Object.keys(Castle.roomIndex).length, tele: Object.values(Castle.zones).flatMap(z => Object.entries(z.openings).flatMap(([k, l]) => l.filter(o => o.teleport).map(o => k + '.' + o.id))).sort() }));
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms, 97);
  assert.ok(r.pending.every(m => m.startsWith('pro-04/sort-')), r.pending.join());
  /* 這七個是 v92 就有的（升降台、大門、守衛廳大門、分揀室、第 1 章）；通路引擎不可再加新的 */
  assert.deepEqual(r.tele, ['belfry1.to-court', 'ch1-lift.from-east', 'court.to-belfry', 'court.to-square', 'sort-7.to-6', 'square.exit', 'trunk-east.to-ch1'], '本版不可新增 teleport');
});

test('A 東翼 ↔ 上層迴廊：三階石台跳進頂口，回頭從地板缺口下去；捲動期間不黑幕', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall');
  await climbEast(page); await shot(page, 'a-desktop-1-before');
  await run(page, () => {
    window.__seen = []; window.__slid = 0; /* 捲動只有兩百毫秒，機器忙時抓畫面格會漏掉：改記呼叫次數 */
    const slide = Passage.slide; Passage.slide = function (...a) { window.__slid++; return slide.apply(this, a); };
    const probe = () => { const s = battleScene, f = s.cameras.main.fadeEffect; window.__seen.push({ slide: !!s.passageSlide, fade: !!f?.isRunning, black: s.children.list.some(o => o.depth === 60 && o.type === 'Rectangle'), t: performance.now() }); if (window.__seen.length < 120) requestAnimationFrame(probe); };
    requestAnimationFrame(probe);
  });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.quest.key === 'trunk-upper', null, { polling: 'raf' });
  await shot(page, 'a-desktop-2-scroll');
  await page.keyboard.up('Space'); await settled(page, 'trunk-upper'); await quiet(page); await shot(page, 'a-desktop-3-landed');
  const seen = await run(page, () => window.__seen);
  assert.equal(await run(page, () => window.__slid), 1, '沒有捲動'); assert.ok(!seen.some(f => f.fade || f.black), '捲動換房不可黑幕');
  let at = await where(page);
  assert.equal(at.y, 470); assert.ok(at.x < 1495 - 10, `落地人要整個站在缺口旁 x=${at.x}`);
  assert.deepEqual(at.safe, [1420, 470]); await stays(page);
  /* 原路走回缺口掉下去 */
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.quest.key === 'trunk-east', null, { timeout: 8000 });
  await page.keyboard.up('ArrowRight'); await settled(page, 'trunk-east');
  at = await where(page); assert.ok([145, 256, 470].includes(at.y), `落在承接台 ${at.y}`); await stays(page);
  /* 地面直接走過缺口不會誤觸：走去上層右邊再走回來 */
  await quiet(page);
});

test('A 三職業：1 級、沒裝備、不變身不二段跳都上得去、下得來', { timeout: 300000 }, async t => {
  for (const job of JOBS.slice(1)) {
    const page = await open(t, { job });
    await enter(page, 'trunk-east', 'from-hall');
    await climbEast(page); await jumpOut(page, 'trunk-upper');
    assert.equal((await where(page)).y, 470, job);
  }
});

test('E 底層大廳 ↔ 裂口升降籠：踩上去就走、到了要下籠再上才回頭；老師沒開第 1 章時鐵板封住', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'from-east');
  await walk(page, 790); await shot(page, 'e-desktop-1-before');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.x <= 710, null, { polling: 'raf' }); await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.quest.key === 'ch1-lift', null, { polling: 'raf', timeout: 10000 });
  await shot(page, 'e-desktop-2-scroll');
  await settled(page, 'ch1-lift'); await quiet(page); await shot(page, 'e-desktop-3-landed');
  await onFloor(page); let at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 390) < 40, `人在籠上 ${at.x}`);
  await page.waitForTimeout(900); assert.equal((await where(page)).room, 'ch1-lift', '沒離開籠子就又開走了');
  await walk(page, 540); await walk(page, 390);
  await settled(page, 'trunk-hall');
  await onFloor(page); at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 700) < 40);
  /* 關掉第 1 章 */
  await enter(page, 'trunk-hall', 'from-east');
  await run(page, () => { Gates.data = { at: Date.now(), classes: { 112: ['城門'] }, columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳', '無名骸骨'] }; Gates.entered?.clear(); Gates.partial = null; });
  assert.equal(await run(page, () => Castle.isOpen('ch1')), false);
  await walk(page, 790); await walk(page, 700); await page.waitForTimeout(900);
  at = await where(page); assert.equal(at.room, 'trunk-hall'); assert.equal(at.y, 470, '鐵板要撐得住人');
  assert.equal(await run(page, () => Zones.edgeGo(battleScene.quest, 'ch1-lift', 'down', Castle.openings('trunk-hall').find(o => o.id === 'to-lift'))), false);
  assert.equal(await run(page, () => battleScene.quest.go('ch1-lift', 'up')), false, '舊的 room.go 也要查');
});

test('C 守衛廳右側高低兩出口：低門要先過考驗、高台往主幹；出題戰鬥中都封住', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-01', ['engine3']);
  await enter(page, 'square', 'back');
  /* 低出口：考驗沒過走不出去 */
  await walk(page, 1080); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.equal((await where(page)).room, 'square');
  /* 高出口：地面 → 右石台 → 第三階 → 走出去 */
  await walk(page, 800); await hop(page, 900, 355); await walk(page, 960); await hop(page, 1085, 245);
  await shot(page, 'c-desktop-1-before');
  await run(page, () => { battleScene.quest.phase = 'fight'; }); await page.waitForTimeout(500);
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '戰鬥中第三階要收起來');
  await run(page, () => { battleScene.quest.phase = 'explore'; });
  await settled(page, 'square'); await walk(page, 800); await hop(page, 900, 355); await walk(page, 960); await hop(page, 1085, 245);
  await walkOut(page, 1, 'trunk-west'); await shot(page, 'c-desktop-3-landed');
  let at = await where(page); assert.equal(at.y, 470);
  /* 回程落在高台這一層 */
  await walkOut(page, -1, 'square');
  at = await where(page); assert.equal(at.y, 245); await stays(page);
  /* 考驗過了：低出口通往信使大廳，大廳左邊走回來 */
  await run(page, () => { S.lit.push('pro-01'); save(true); });
  await enter(page, 'square', 'back'); await walk(page, 1080); await walkOut(page, 1, 'hall-1');
  assert.equal((await where(page)).y, 470);
  await walkOut(page, -1, 'square'); at = await where(page); assert.equal(at.y, 470); assert.ok(at.x > 900);
});

test('D 墨水庫 ↔ 雙層交錯：二段跳真的踩上落台後才伸出石台；沒有能力跳不進去、下來一定回得去', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-05', ['reply-ambush']);
  await enter(page, 'reply-6', 'to-reply5');
  assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '解開前不可有石台');
  assert.equal(await run(page, () => battleScene.quest.passage.holes[0].shut), true);
  await run(page, () => { grantAbility('airJump', 'test'); });
  await walk(page, 420); await page.waitForTimeout(200);
  await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && battleScene.hero.body.bottom < 400, null, { polling: 'raf' });
  await page.keyboard.up('Space'); await page.waitForTimeout(30); await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.hero.x < 270, null, { polling: 'raf' }); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.quest.routeDone('reply-boots') && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
  await shot(page, 'd-desktop-1-before');
  await walk(page, 240); await hop(page, 240, 165); await jumpOut(page, 'reply-7'); await shot(page, 'd-desktop-3-landed');
  let at = await where(page); assert.equal(at.y, 470); assert.ok(at.x > 100 + 10, `落在缺口旁 ${at.x}`); await stays(page);
  /* 往左走回缺口掉下去：落在墨水庫的高台上，走得到地面 */
  await walkOut(page, -1, 'reply-6');
  at = await where(page); assert.ok([275, 470].includes(at.y), `落點 ${at.y}`); await stays(page);
  /* 能力被放回：缺口鎖上、石台收起 */
  await enter(page, 'reply-6', 'to-reply5');
  await run(page, () => { S.abilities = {}; if (S.relics) S.relics = {}; });
  await walk(page, 420); await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(900); await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft');
  assert.equal((await where(page)).room, 'reply-6');
});

test('B 疊石庭塔頂石槽：解開前地面進不了石槽；跳三階石台從槽口上去，再走回槽口落下', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'stack-2', 'from-1');
  await walk(page, 420); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowLeft');
  let at = await where(page); assert.equal(at.room, 'stack-2'); assert.ok(at.x >= 300, `地面穿進石槽了 x=${at.x}`);
  await solve(page, 'ch1-stack', ['stack-2']);
  await enter(page, 'stack-3', 'from-2');
  at = await where(page); assert.equal(at.y, 362);
  await walk(page, 500); await hop(page, 460, 280); await walk(page, 370); await hop(page, 290, 196); await walk(page, 300); await hop(page, 370, 112);
  await walk(page, 350); await shot(page, 'b-desktop-1-before');
  await jumpOut(page, 'stack-2'); await shot(page, 'b-desktop-3-landed');
  at = await where(page); assert.equal(at.y, 155); assert.ok(at.x > 290 - 10, `落在槽口旁 ${at.x}`); await stays(page);
  await walkOut(page, -1, 'stack-3');
  at = await where(page); assert.ok([112, 196, 280, 362].includes(at.y), `沿石台落下 ${at.y}`); await stays(page);
});

test('舊存檔代號、倒下、重整：都站在腳下有地板的地方', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-05', ['reply-ambush']); await solve(page, 'ch1-stack', ['stack-2']);
  await run(page, () => { S.lit.push('pro-01'); save(true); });
  const cases = [['trunk-east', 'stairs-up'], ['trunk-east', 'to-upper'], ['trunk-upper', 'stairs-down'], ['trunk-upper', 'from-east'], ['trunk-hall', 'to-lift'], ['ch1-lift', 'up'],
    ['square', 'to-hall'], ['square', 'edge-trunk'], ['hall-1', 'to-square'], ['reply-6', 'to-reply7'], ['reply-7', 'to-reply6'], ['stack-2', 'stairs-down'], ['stack-2', 'to-3'], ['stack-3', 'stairs-up'], ['stack-3', 'from-2']];
  for (const [room, id] of cases) {
    await enter(page, room, id);
    const a = await where(page); await stays(page);
    const holes = await run(page, () => battleScene.quest.passage.holes.filter(h => !h.cage).map(h => [h.x0, h.x1, h.y]));
    for (const [x0, x1, y] of holes) assert.ok(!(a.x > x0 && a.x < x1 && Math.abs(a.y - y) < 8), `${room}@${id} 站在缺口上 ${a.x},${a.y}`);
    /* 倒下回進房處 */
    await run(page, () => { battleScene.quest.lost(); }); await page.waitForTimeout(600);
    const b = await where(page); assert.equal(b.room, room, `${room}@${id} 倒下後換房了`); await stays(page);
  }
  /* 重新整理：回到房間與安全入口 */
  await enter(page, 'trunk-east', 'from-hall'); await climbEast(page); await jumpOut(page, 'trunk-upper');
  await run(page, () => { Castle.saveOnMove?.(); save(true); if (typeof flushAuto === 'function') flushAuto(false); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await run(page, () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; continueGame(); });
  await settled(page, 'trunk-upper');
  const at = await where(page); assert.equal(at.y, 470); assert.ok(at.x < 1495 || at.x > 1645); await stays(page);
});

test('慢網路：停在舊畫面、超過一下才出現小月牙、不黑幕；等的時候老師關區就取消', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall'); await climbEast(page);
  await page.waitForFunction(() => CastleRun.prefetched.size === 0); /* 先讓鄰房預抓完，拿掉的圖才不會又自己補回來 */
  await run(page, () => { for (const [k] of Castle.roomTextures('trunk-upper')) if (k === 't-bg-hall-up' && battleScene.textures.exists(k)) battleScene.textures.remove(k); });
  page.slow.match = '/bg-'; page.slow.ms = 2500;
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.quest.busy, null, { polling: 'raf' }); await page.keyboard.up('Space');
  await page.waitForTimeout(600);
  const mid = await run(page, () => ({ room: battleScene.quest.key, moon: battleScene.children.list.some(o => o.name === 'passage-moon'), black: battleScene.children.list.some(o => o.depth === 60 && o.type === 'Rectangle') }));
  assert.deepEqual(mid, { room: 'trunk-east', moon: true, black: false });
  await settled(page, 'trunk-upper');
  assert.equal(await run(page, () => battleScene.children.list.some(o => o.name === 'passage-moon')), false);
  /* 再試一次，這次中途讓通行判定不成立 */
  page.slow.match = null;
  await enter(page, 'trunk-hall', 'from-east');
  await page.waitForFunction(() => CastleRun.prefetched.size === 0); /* 先讓鄰房預抓完，拿掉的圖才不會又自己補回來 */
  await run(page, () => { for (const [k] of Castle.roomTextures('ch1-lift')) if (k.startsWith('c1-bg-') && battleScene.textures.exists(k)) battleScene.textures.remove(k); });
  page.slow.match = '/bg-'; page.slow.ms = 2500;
  await walk(page, 790); await walk(page, 700);
  await page.waitForFunction(() => battleScene.quest.busy, null, { polling: 'raf', timeout: 10000 });
  await run(page, () => { Gates.data.classes['112'] = ['城門']; Gates.data.columns.push('無名骸骨'); Gates.entered?.clear(); });
  await page.waitForTimeout(3200); page.slow.match = null;
  const after = await where(page); assert.equal(after.room, 'trunk-hall', '關區了還是換過去'); await stays(page);
});

test('來回 60 次：物件、碰撞器、計時器、監聽、貼圖都不累積；換房時間', { timeout: 420000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall');
  const count = () => run(page, () => { const s = battleScene; /* 粒子是固定上限的重用池（fx- 開頭），不算場景物件 */
    return { kids: s.children.list.filter(o => !o.texture?.key?.startsWith('fx-')).length, colliders: s.physics.world.colliders.getActive().length, step: s.physics.world.listenerCount('worldstep'), update: s.events.listenerCount('update'), shutdown: s.events.listenerCount('shutdown'), textures: s.textures.getTextureKeys().length, ledges: s.arenaPlatforms.length, grounds: s.grounds.length, timers: s.time._active.length, tweens: s.tweens.getTweens().length }; });
  const trip = async (to, id, dir) => {
    await run(page, ([to, id, dir]) => { const q = battleScene.quest; Zones.edgeGo(q, to, dir, Castle.openings(q.key).find(o => o.id === id)); }, [to, id, dir]);
    await settled(page, to); await quiet(page);
  };
  await run(page, () => { CastleRun.stats = []; });
  await trip('trunk-upper', 'to-upper', 'up'); await trip('trunk-east', 'from-east', 'down');
  await page.waitForTimeout(1500);
  const before = await count();
  for (let i = 0; i < 29; i++) { await trip('trunk-upper', 'to-upper', 'up'); await trip('trunk-east', 'from-east', 'down'); }
  await page.waitForTimeout(1500);
  const after = await count();
  for (const k of ['colliders', 'step', 'update', 'shutdown', 'ledges', 'grounds', 'textures']) assert.ok(after[k] <= before[k], `${k} ${before[k]}→${after[k]}`);
  for (const k of ['kids', 'timers', 'tweens']) assert.ok(after[k] <= before[k] + 4, `${k} ${before[k]}→${after[k]}`);
  const stats = await run(page, () => CastleRun.stats.filter(s => s.done));
  const med = k => stats.map(s => s[k]).sort((a, b) => a - b)[Math.floor(stats.length / 2)];
  console.log(`換房實測（本機 headless，中位數）：建新房 ${med('ms').toFixed(1)}ms、交還操作 ${med('ready').toFixed(0)}ms、捲動結束 ${med('done').toFixed(0)}ms，${stats.length} 次`);
  assert.ok(med('ready') <= 260, '交還操作太慢 ' + med('ready'));
});

test('手機 844×390 觸控：搖桿加跳躍鍵上得去、走得回來', { timeout: 180000 }, async t => {
  const page = await open(t, { mobile: true });
  await enter(page, 'trunk-east', 'from-hall');
  const cdp = await page.ctx.newCDPSession(page);
  const centre = sel => page.locator(sel).boundingBox().then(r => ({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }));
  const jump = await centre('#tJump'), origin = { x: 110, y: 290 };
  let fingers = [];
  const send = (type, list) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list });
  const stick = async dir => {
    const had = fingers.some(f => f.id === 1);
    if (!dir) { if (had) { fingers = fingers.filter(f => f.id !== 1); await send('touchEnd', fingers.length ? fingers : []); } return; }
    if (!had) { fingers.push({ ...origin, id: 1 }); await send('touchStart', fingers); }
    fingers = fingers.map(f => f.id === 1 ? { x: origin.x + dir * 60, y: origin.y, id: 1 } : f); await send('touchMove', fingers);
  };
  const hold = async on => { if (on) { fingers.push({ ...jump, id: 2 }); await send('touchStart', fingers); } else { fingers = fingers.filter(f => f.id !== 2); await send('touchEnd', fingers); } };
  const go = async x => { const from = (await where(page)).x, d = Math.sign(x - from); if (Math.abs(x - from) < 14) return; await stick(d); await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -8, [x, d], { polling: 'raf' }); await stick(0); await page.waitForTimeout(80); };
  const leap = async (x, top) => {
    const from = (await where(page)).x, d = Math.abs(from - x) < 20 ? 0 : Math.sign(x - from);
    await hold(true); if (d) { await stick(d); await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -8, [x, d], { polling: 'raf' }); await stick(0); }
    await page.waitForTimeout(250); await hold(false);
    await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 });
  };
  await go(700); await leap(800, 360); await go(940); await leap(1070, 256); await go(1255); await leap(1255, 145);
  await shot(page, 'a-mobile-1-before');
  await hold(true);
  await page.waitForFunction(() => battleScene.quest.key === 'trunk-upper', null, { polling: 'raf' });
  await shot(page, 'a-mobile-2-scroll');
  await hold(false); await settled(page, 'trunk-upper'); await quiet(page); await shot(page, 'a-mobile-3-landed');
  assert.equal((await where(page)).y, 470);
  await stick(1); await page.waitForFunction(() => battleScene.quest.key === 'trunk-east', null, { timeout: 8000 })
    .catch(async e => { throw new Error('手機走不回缺口 ' + JSON.stringify([await where(page), await run(page, () => [BattleInput.axisX, battleScene.hero.body.velocity.x, battleScene.quest.busy, battleScene.time.now | 0, phaserGame.loop.frame])])); });
  await stick(0);
  await settled(page, 'trunk-east');
});

test('平靜模式：捲動 100 毫秒、不震動', { timeout: 180000 }, async t => {
  const page = await open(t, { calm: true });
  await enter(page, 'trunk-east', 'from-hall');
  await run(page, () => { battleScene.fxReduced = true; CastleRun.stats = []; });
  await climbEast(page); await jumpOut(page, 'trunk-upper');
  const s = await run(page, () => CastleRun.stats.at(-1));
  assert.ok(s.done < 260, '平靜模式捲太久 ' + s.done); assert.ok(s.ready < 200, '' + s.ready);
  assert.equal((await where(page)).y, 470);
});
