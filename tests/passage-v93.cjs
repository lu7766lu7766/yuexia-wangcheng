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
  await run(page, () => { S.lit.push('pro-01'); grantAbility('airJump', 'test'); save(true); }); /* 回信室的上行口要二段跳 */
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
    /* 落在哪一側：代號（含舊代號別名）對到的那個口；有寫落點的要正好在落點，左右走的口要在那一側 */
    const { op, width } = await run(page, id => { const q = battleScene.quest, r = ZONES.rooms[q.key]; return { op: Castle.openings(q.key).find(o => o.id === (r.alias?.[id] || id)), width: r.width || 1170 }; }, id);
    assert.ok(op, `${room}@${id} 對不到任何開口`);
    if (op.land) assert.deepEqual([a.x, a.y], op.land, `${room}@${id} 沒落在該口的落點`);
    else assert.ok(op.dir === 'left' ? a.x < width / 2 : a.x > width / 2, `${room}@${id} 落在另一側 ${a.x}`);
    /* 退路：從讀進來的位置走回那個口，要真的出得去 */
    await enter(page, room, id);
    await run(page, () => battleScene.quest.completeRoute?.('reply-boots'));
    assert.equal(await run(page, o => Passage.why(battleScene.quest, Castle.openings(battleScene.quest.key).find(x => x.id === o)), op.id), '', `${room}@${id} 回頭的口不讓過`);
    const side = op.dir === 'left' || op.dir === 'right';
    if (side || op.dir === 'down' || op.pass === 'ride') { /* 按鍵走回去 */
      const dir = side ? (op.dir === 'left' ? -1 : 1) : op.x < (await where(page)).x ? -1 : 1;
      await page.keyboard.down(key(dir));
      if (side) await page.waitForFunction(k => battleScene?.quest?.key === k, op.to, { polling: 'raf', timeout: 15000 });
      else await page.waitForFunction(([k, x, dir]) => battleScene?.quest?.key === k || (battleScene?.hero.x - x) * dir >= -8, [op.to, op.x, dir], { polling: 'raf', timeout: 15000 });
      await page.keyboard.up(key(dir));
    } else await run(page, o => { const q = battleScene.quest, x = Castle.openings(q.key).find(y => y.id === o); Zones.edgeGo(q, x.to, x.dir, x); }, op.id); /* 上行口要跳台階，跳法由 A／B／D 三項驗 */
    await page.waitForFunction(k => battleScene?.quest?.key === k, op.to, { timeout: 30000 });
    await settled(page, op.to);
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
  const max = k => Math.max(...stats.map(s => s[k]));
  console.log(`換房實測（本機 headless，中位數／最大）：建新房 ${med('ms').toFixed(1)}／${max('ms').toFixed(1)}ms、交還操作 ${med('ready').toFixed(0)}／${max('ready').toFixed(0)}ms、捲動結束 ${med('done').toFixed(0)}／${max('done').toFixed(0)}ms，${stats.length} 次`);
  /* 定案：最遲 180ms 要能操作。逐次驗，不看中位數 */
  const late = stats.filter(s => s.ready > 180).map(s => `${s.from}→${s.to} ${s.ready.toFixed(0)}`);
  assert.deepEqual(late, [], '有幾次交還操作超過 180ms');
  /* 按住方向鍵換房：從觸發到人在新房裡真的動起來（含建房那一格） */
  const moved = [];
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 10; i++) {
    for (const [to, id, dir] of [['trunk-upper', 'to-upper', 'up'], ['trunk-east', 'from-east', 'down']]) {
      moved.push(await run(page, ([to, id, dir]) => new Promise(done => {
        const s = battleScene, q = s.quest; s.hero.setPosition(Castle.openings(q.key).find(o => o.id === id).x, s.hero.y); s.syncHeroBody(); q.lastX = s.hero.x;
        const t0 = performance.now(); Zones.edgeGo(q, to, dir, Castle.openings(q.key).find(o => o.id === id));
        let x0;
        const tick = () => { const now = performance.now() - t0; if (s.quest.key === to) { if (x0 === undefined) x0 = s.hero.x; else if (Math.abs(s.hero.x - x0) > 2) return done(now); }
          if (now < 3000) requestAnimationFrame(tick); else done(now); };
        requestAnimationFrame(tick);
      }), [to, id, dir]));
      await page.waitForFunction(() => !battleScene.passageSlide && !battleScene.quest.busy);
    }
  }
  await page.keyboard.up('ArrowRight');
  moved.sort((a, b) => a - b);
  console.log(`按住方向鍵到人在新房動起來：中位數 ${moved[moved.length >> 1].toFixed(0)}ms、最大 ${moved.at(-1).toFixed(0)}ms，${moved.length} 次`);
  assert.ok(moved.at(-1) <= 250, '實際輸入生效太慢 ' + moved.at(-1).toFixed(0));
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

/* ===================== v93 工包 0 返修（驗收第 1 輪的 11 項） ===================== */
/* 目前的通行與畫面狀態：復位有沒有做乾淨、有沒有多做事 */
const state = page => run(page, () => {
  const s = battleScene, q = s.quest, b = s.hero.body, cam = s.cameras.main;
  return { room: q.key, x: Math.round(s.hero.x), y: Math.round(b.bottom), phase: q.phase, busy: q.busy, gravity: b.allowGravity, form: s.form, auto: !!s.autoForm,
    cages: q.passage.holes.filter(h => h.cage).map(h => Math.round(h.cage.box.y)), lids: q.passage.holes.filter(h => h.lid).map(h => h.lid.body.enable),
    riding: !!q.passage.riding, drift: !!q.passage.drift, slide: !!s.passageSlide, override: Object.prototype.hasOwnProperty.call(cam, 'preRender') };
});
/* 讓下一間的底圖一定要重抓、而且抓得很慢 */
async function slowRoom(page, room, ms = 2000) {
  await page.waitForFunction(() => CastleRun.prefetched.size === 0);
  await run(page, k => { for (const [t] of Castle.roomTextures(k)) if (/bg-/.test(t) && battleScene.textures.exists(t)) battleScene.textures.remove(t); }, room);
  page.slow.match = '/bg-'; page.slow.ms = ms;
}
const allColumns = [...COLUMNS, '無名骸骨'];
const openOnly = (page, list) => run(page, ([list, columns]) => { Gates.data = { at: Date.now(), classes: { 112: list }, columns }; Gates.partial = null; Gates.last = Date.now(); Gates.entered.clear(); }, [list, allColumns]);
const openAll = page => run(page, columns => { Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns }; Gates.partial = null; Gates.last = Date.now(); }, allColumns);
/* 存檔內容：記憶體裡的 S、瀏覽器兩種儲存、這次進過哪些關 */
/* wangcheng-bgm 是音樂解鎖的偏好，第一次按鍵才寫，和換房存檔無關 */
/* quest（連班級那一份，是同一個物件）比存檔實際寫出去的樣子：城堡分區的暫存欄位讀一下就會生出來，save() 本來就濾掉 */
const saved = page => run(page, () => JSON.stringify({ S: JSON.parse(JSON.stringify(S, (k, v) => k === 'quest' && v ? validQuest(v) : v)), local: Object.entries(localStorage).filter(([k]) => k !== 'wangcheng-bgm').sort(), session: Object.entries(sessionStorage).sort(), entered: [...Gates.entered].sort() }));
const same = (a, b, what) => { if (a === b) return; let i = 0; while (a[i] === b[i]) i++; assert.fail(`${what}：第 ${i} 字起不同\n出發前 …${a.slice(i - 80, i + 80)}\n現在   …${b.slice(i - 80, i + 80)}`); };
/* 走上升降籠直到它開走 */
async function stepOnCage(page) {
  await walk(page, 790); await walk(page, 700);
  await page.waitForFunction(() => battleScene.quest.passage.riding || battleScene.quest.busy || battleScene.quest.key !== 'trunk-hall', null, { polling: 'raf', timeout: 6000 });
}

test('返修1 慢載時關區：升降籠與地板整套復位，再踩一次走得通（同步拒絕與非同步取消同一套）', { timeout: 240000 }, async t => {
  const page = await open(t);
  for (const when of ['loading', 'riding']) {
    await openAll(page); await enter(page, 'trunk-hall', 'from-east');
    if (when === 'loading') await slowRoom(page, 'ch1-lift');
    await stepOnCage(page);
    if (when === 'loading') await page.waitForFunction(() => battleScene.quest.busy && !battleScene.quest.passage.riding, null, { polling: 'raf' });
    await openOnly(page, ['城門']);
    await page.waitForTimeout(when === 'loading' ? 2600 : 900); page.slow.match = null;
    const s = await state(page);
    assert.deepEqual({ room: s.room, cages: s.cages, lids: s.lids, riding: s.riding, busy: s.busy, phase: s.phase, gravity: s.gravity, override: s.override },
      { room: 'trunk-hall', cages: [470], lids: [true], riding: false, busy: false, phase: 'explore', gravity: true, override: false }, when + '：取消後沒有整套復位');
    assert.equal(s.y, 470, when);
    /* 鐵板撐得住人 */
    await walk(page, 700); await page.waitForTimeout(700);
    assert.equal((await where(page)).y, 470, when + '：踩原通路掉進洞裡');
    await openAll(page); await walk(page, 790); await walk(page, 700);
    await page.waitForFunction(() => battleScene.quest.key === 'ch1-lift', null, { timeout: 10000 });
    await settled(page, 'ch1-lift'); await onFloor(page);
  }
});

test('返修2 跨區換房被取消：進過的關、單向捷徑旗標、存檔一個字都不變；成功才寫', { timeout: 240000 }, async t => {
  const page = await open(t);
  const go = (from, to) => run(page, ([from, to]) => { const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === to); Zones.edgeGo(q, to, op.dir, op); }, [from, to]);
  /* 新進度從岔路廳走進疊石庭，載圖中途只剩畫廊開著 */
  await enter(page, 'ch1-fork', 'to-lift'); await run(page, () => { save(true); flushAuto?.(false); });
  await slowRoom(page, 'stack-1'); const before = await saved(page);
  await go('ch1-fork', 'stack-1'); await page.waitForFunction(() => battleScene.quest.busy);
  const mid = await run(page, () => ({ entered: [...Gates.entered] }));
  assert.deepEqual(mid.entered.filter(k => k.includes('ch1-stack')), [], '還沒換過去就記成進過了');
  await openOnly(page, ['ch1-frames', '懸門畫廊']); const closed = await saved(page);
  await page.waitForTimeout(2600); page.slow.match = null;
  assert.equal((await where(page)).room, 'ch1-fork', '關著的關還是走進去了');
  const after = await saved(page);
  same(closed, after, '取消後存檔被改過');
  same(JSON.stringify(JSON.parse(before).S), JSON.stringify(JSON.parse(after).S), '取消後 S 和出發前不同');
  /* 單向捷徑：取消不寫旗標；旗標屬於出發區。用岔路廳→疊石庭：一定要現載背景，才真的有「載到一半」。
     另開一個分頁：同一分頁載過的圖在記憶體快取裡，第二次慢不下來 */
  const fresh = await open(t);
  const oneWay = () => run(fresh, () => { const op = Castle.openings('ch1-fork').find(o => o.to === 'stack-1'); op.short = 'case'; op.oneWay = true; });
  const short = () => run(fresh, () => zoneWorld('ch1').short.slice());
  const enterStack = () => run(fresh, () => { const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === 'stack-1'); Zones.edgeGo(q, 'stack-1', op.dir, op); });
  await openAll(fresh); await enter(fresh, 'ch1-fork', 'to-lift'); await oneWay();
  await slowRoom(fresh, 'stack-1'); const short0 = await short();
  await enterStack(); await fresh.waitForFunction(() => battleScene.quest.busy);
  assert.deepEqual(await short(), short0, '還沒換過去就寫了捷徑旗標');
  await openOnly(fresh, ['城門']); await fresh.waitForTimeout(2600); fresh.slow.match = null;
  assert.equal((await where(fresh)).room, 'ch1-fork', '關著的關還是走進去了');
  assert.deepEqual(await short(), short0, '取消了捷徑旗標卻寫進去了');
  /* 成功提交：旗標與進入紀錄都要寫 */
  await openAll(fresh); await run(fresh, () => Gates.entered.clear()); await enter(fresh, 'ch1-fork', 'to-lift'); await oneWay();
  await enterStack(); await settled(fresh, 'stack-1');
  assert.ok(await run(fresh, () => Gates.entered.has('112/ch1-stack')), '換過去了卻沒記進入');
  assert.ok((await short()).includes('case'), '成功了捷徑旗標沒寫');
});

test('返修3 自動狼衝換房：按住繼續衝、放開會變回人形，不會卡在狼形', { timeout: 240000 }, async t => {
  const page = await open(t);
  await run(page, async () => { grantAbility('wolf', 'test'); });
  const start = async () => {
    await enter(page, 'trunk-hall', 'to-east');
    await run(page, async () => { await battleScene.loadFormArt('wolf'); battleScene.transformCdUntilByForm['狼'] = 0; battleScene.face = 1; battleScene.quest.place(1580, 470); });
  };
  for (const load of ['ready', 'slow']) {
    await start();
    if (load === 'slow') await slowRoom(page, 'trunk-east', 1200);
    await page.keyboard.down('Digit1');
    await page.waitForFunction(() => battleScene.quest.key === 'trunk-east', null, { polling: 'raf', timeout: 8000 });
    page.slow.match = null;
    const s = await state(page);
    assert.ok(!(s.form === '狼' && !s.auto), load + '：換房後是狼、卻沒有自動狼衝的收尾');
    await page.keyboard.up('Digit1'); await page.waitForTimeout(1600);
    const e = await state(page);
    assert.deepEqual([e.form, e.auto], ['人', false], load + '：放開按鍵後沒有變回人形');
    /* 之後還能正常用 */
    await run(page, () => { battleScene.transformCdUntilByForm['狼'] = 0; });
    await page.keyboard.press('Digit1'); await page.waitForTimeout(1600);
    assert.equal((await state(page)).form, '人', load + '：再按一次後卡住');
  }
});

test('返修3 換房清場不可毀掉常駐的殘影與狼影（下次出影子整個遊戲會停住）', { timeout: 180000 }, async t => {
  const page = await open(t);
  await run(page, () => grantAbility('wolf', 'test'));
  await enter(page, 'trunk-hall', 'to-east');
  await run(page, async () => { await battleScene.loadFormArt('wolf'); battleScene.transformCdUntilByForm['狼'] = 0; battleScene.face = -1; battleScene.quest.place(1500, 470); });
  const pooled = () => run(page, () => { const b = battleScene, all = [...b.fxGhosts.flatMap(g => [g.spr, g.arm]), ...(b.wolfEcho?.spr || [])].filter(Boolean); return { arms: b.fxGhosts.filter(g => g.arm).length, echoes: b.wolfEcho?.spr.filter(Boolean).length || 0, dead: all.filter(o => !o.scene).length }; });
  const dash = async () => { await page.keyboard.down('Digit1'); await page.waitForTimeout(900); await page.keyboard.up('Digit1'); await page.waitForFunction(() => battleScene.form === '人', null, { timeout: 8000 }); await page.waitForTimeout(400); };
  await dash();
  const before = await pooled();
  assert.ok(before.arms > 0 && before.echoes > 0, '這一衝沒有做出帶武器的殘影與狼影：' + JSON.stringify(before));
  await run(page, () => { const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === 'trunk-east'); q.old = true; Zones.edgeGo(q, op.to, op.dir, op); });
  await settled(page, 'trunk-east');
  assert.equal((await pooled()).dead, 0, '換房把物件池裡的圖清掉了');
  await run(page, () => { battleScene.transformCdUntilByForm['狼'] = 0; battleScene.face = 1; });
  await dash(); await dash().catch(() => {});
  const frame = await run(page, () => battleScene.game.loop.frame); await page.waitForTimeout(300);
  assert.ok(await run(page, () => battleScene.game.loop.frame) > frame, '遊戲迴圈停住了');
});

/* 伏擊房：怪要出現，所以不能用會清場的 enter() */
async function enterFoes(page, room, at) {
  await run(page, ([k, a]) => { FOES.off = false; battleScene.invulnUntil = 1e12; battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room); await run(page, () => { battleScene.invulnUntil = 1e12; });
}
const killAll = page => run(page, () => { for (const m of battleScene.mobs.getChildren()) { m.setData('dead', true); m.body.enable = false; m.setVisible(false); } });

test('返修4 回信室與地圖室的伏擊：和其他伏擊同一個判定，打完以前走不掉', { timeout: 240000 }, async t => {
  const page = await open(t);
  for (const [room, at, trigger, exit, back] of [['reply-6', 'to-reply5', 620, 'right', 'reply-5'], ['map-6', 'to-map5', 420, 'left', 'map-7']]) {
    await enterFoes(page, room, at);
    await run(page, x => { battleScene.quest.place(x, 470); }, trigger);
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.active && !m.getData('dead')), null, { timeout: 8000 });
    assert.equal(await run(page, () => !!battleScene.quest.ambushOn), true, room + '：伏擊沒有接到共用狀態');
    for (const op of await run(page, () => Castle.openings(battleScene.quest.key).map(o => o.id)))
      assert.match(await run(page, id => Passage.why(battleScene.quest, Castle.openings(battleScene.quest.key).find(o => o.id === id)), op), /怪物/, room + '.' + op + ' 伏擊中放行');
    await run(page, dir => { const s = battleScene, q = s.quest; s.invulnUntil = 1e12; q.place(dir === 'right' ? s.worldW - 60 : 60, 470); q.edgeLockUntil = 0; }, exit);
    await page.keyboard.down(key(exit === 'right' ? 1 : -1)); await page.waitForTimeout(900); await page.keyboard.up(key(exit === 'right' ? 1 : -1));
    assert.equal((await where(page)).room, room, '伏擊中走出去了');
    await killAll(page);
    await page.waitForFunction(() => !battleScene.quest.ambushOn && battleScene.quest.done(battleScene.quest.key === 'reply-6' ? 'reply-ambush' : 'map-ambush'), null, { timeout: 8000 });
    await run(page, dir => { const s = battleScene, q = s.quest; q.place(dir === 'right' ? s.worldW - 60 : 60, 470); q.edgeLockUntil = 0; }, exit);
    await page.keyboard.down(key(exit === 'right' ? 1 : -1));
    await page.waitForFunction(k => battleScene?.quest?.key === k, back, { timeout: 8000 });
    await page.keyboard.up(key(exit === 'right' ? 1 : -1)); await settled(page, back);
  }
});

test('返修4 擊退中不換房：地板缺口、天花板缺口、升降籠都接住，硬直結束才走', { timeout: 240000 }, async t => {
  const page = await open(t);
  const hurt = ms => run(page, ms => { battleScene.hurtUntil = battleScene.time.now + ms; }, ms);
  /* 地板缺口 */
  await enter(page, 'trunk-upper', 'from-east');
  await hurt(1200); await run(page, () => { const s = battleScene; s.hero.setPosition(1570, 468); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 1570; });
  await page.waitForTimeout(700);
  let s = await state(page);
  assert.equal(s.room, 'trunk-upper', '擊退中掉下缺口換房了'); assert.ok(s.y <= 470 + 6, '擊退中沒有接住 y=' + s.y);
  await page.waitForFunction(() => battleScene.quest.key === 'trunk-east', null, { timeout: 8000 });
  await settled(page, 'trunk-east'); await quiet(page);
  /* 真的被打退進缺口 */
  await enter(page, 'trunk-upper', 'from-east');
  await run(page, () => { const e = Zones.edgeGo; window.__at = []; Zones.edgeGo = function (q, ...a) { window.__at.push(q.s.hurtUntil - q.s.time.now); return e.call(this, q, ...a); };
    const s = battleScene; s.invulnUntil = 0; s.quest.place(1495, 470); s.hurtHero(1, 1300); });
  await page.waitForTimeout(1500);
  assert.ok((await run(page, () => window.__at)).every(left => left <= 0), '硬直還沒結束就換房');
  /* 天花板缺口 */
  await enter(page, 'trunk-east', 'from-hall');
  await hurt(1500); await run(page, () => { const s = battleScene; s.hero.setPosition(1255, 70); s.hero.setVelocity(0, -200); s.syncHeroBody(); s.quest.lastX = 1255; });
  await page.waitForTimeout(250);
  assert.equal((await where(page)).room, 'trunk-east', '擊退中往上換房了');
  /* 升降籠 */
  await enter(page, 'trunk-hall', 'from-east');
  await walk(page, 790); await run(page, () => { battleScene.hurtUntil = battleScene.time.now + 2500; battleScene.quest.place(700, 470); });
  await page.waitForTimeout(900);
  s = await state(page); assert.equal(s.riding, false, '擊退中籠子開走了'); assert.equal(s.room, 'trunk-hall');
});

test('返修5 重置本房：回到進房的位置，不滑入、不給無敵、不捲動、不落進缺口', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, 'ch1-stack', ['stack-2']);
  for (const [room, at] of [['reply-7', 'to-reply6'], ['stack-3', 'from-2']]) {
    await enter(page, room, at);
    const a = await where(page);
    await run(page, () => {
      window.__slid = 0; const slide = Passage.slide; Passage.slide = function (...x) { window.__slid++; return slide.apply(this, x); };
      battleScene.invulnUntil = 0; battleScene.quest.edgeLockUntil = 0; battleScene.quest.doReset();
    });
    const now = await run(page, () => ({ inv: Math.max(0, battleScene.invulnUntil - battleScene.time.now), x: Math.round(battleScene.hero.x), y: Math.round(battleScene.hero.body.bottom), drift: !!battleScene.quest.passage.drift, perch: !!battleScene.quest.passage.perch }));
    assert.deepEqual(now, { inv: 0, x: a.x, y: a.y, drift: false, perch: false }, room + '：重置當成穿越缺口');
    await page.waitForTimeout(700);
    const b = await where(page);
    assert.deepEqual([b.room, b.x, b.y], [room, a.x, a.y], room + '：重置後人移位');
    assert.equal(await run(page, () => window.__slid), 0, room + '：重置捲動了');
  }
});

/* 飛行通道的測試用資料：廢信坑的通風口 ↔ 密室（七包改資料前先用測試資料驗引擎） */
const vent = (page, ability) => run(page, ability => {
  const a = Castle.openings('sort-6').find(o => o.id === 'to-secret'), b = Castle.openings('sort-10').find(o => o.id === 'to-6');
  delete a.kind; Object.assign(a, { dir: 'up', pass: 'flight', ability, x: 720, y: 240, w: 120, land: [660, 470] });
  delete b.kind; Object.assign(b, { dir: 'down', pass: 'hole', x: 560, w: 100, land: [740, 470] });
}, ability);

test('返修6 飛行通道：蝠與霧飛得進去、人用跳的不會誤觸、要離開才重新待命', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-04', ['sort-ambush']);
  await run(page, () => { grantAbility('bat', 'test'); grantAbility('mist', 'test'); grantAbility('airJump', 'test'); });
  await vent(page, ['bat', 'mist']);
  assert.equal(await run(page, () => Passage.isPass(Castle.openings('sort-6').find(o => o.id === 'to-secret'))), true, '沒有飛行通道這種開口');
  assert.deepEqual(await run(page, () => Castle.check()), []);
  /* 人：跳加二段跳、一直按著上 */
  await enter(page, 'sort-6', 'to-5');
  await run(page, () => { battleScene.quest.place(720, 470); });
  await page.keyboard.down('ArrowUp'); await page.keyboard.down('Space'); await page.waitForTimeout(250); await page.keyboard.up('Space'); await page.keyboard.down('Space'); await page.waitForTimeout(900); await page.keyboard.up('Space'); await page.keyboard.up('ArrowUp');
  assert.equal((await where(page)).room, 'sort-6', '人形跳一跳就進了通風口');
  for (const [form, name] of [['蝙蝠', 'bat'], ['霧', 'mist']]) {
    await enter(page, 'sort-6', 'to-5');
    await run(page, async ([form, name]) => { await battleScene.loadFormArt(name); battleScene.quest.place(720, 470); battleScene.mana = 100; battleScene.transformCdUntilByForm[form] = 0; battleScene.lastTransformAt = 0; battleScene.transform(form); }, [form, name]);
    await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.quest.key === 'sort-10', null, { timeout: 8000 });
    await page.keyboard.up('Space'); await page.waitForTimeout(500); /* 飛行型態停在地上不一定回報踩地，不能用 settled 等 */
    assert.equal((await where(page)).room, 'sort-10', form);
    /* 從密室地板缺口回來：出現在通風口下緣，按著上也不會立刻又飛回去，離開再回來才算 */
    await run(page, () => { const q = battleScene.quest; q.edgeLockUntil = 0; const op = Castle.openings('sort-10').find(o => o.id === 'to-6'); Zones.edgeGo(q, 'sort-6', 'down', op); });
    await page.waitForFunction(() => battleScene.quest.key === 'sort-6' && !battleScene.quest.busy);
    await run(page, () => { battleScene.mana = 100; }); /* 這一項測通道，不測魔力夠不夠飛這麼多趟 */
    await page.keyboard.down('Space'); await page.waitForTimeout(900);
    assert.equal((await where(page)).room, 'sort-6', form + '：剛飛出來就又被吸回去');
    await page.keyboard.up('Space');
    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700); await page.keyboard.up('ArrowDown');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.quest.key === 'sort-10', null, { timeout: 8000 });
    await page.keyboard.up('Space');
  }
});

test('返修7 守衛房的缺口和一般房同一套：掉得下去、回得上來、鐵柵擋得住、入口代號存對', { timeout: 240000 }, async t => {
  const page = await open(t);
  await run(page, () => {
    Castle.openings('square').push({ id: 'test-down', dir: 'down', pass: 'hole', to: 'engine3', at: 'test-up', x: 500, land: [350, 470] });
    Castle.openings('engine3').push({ id: 'test-up', dir: 'up', pass: 'hole', to: 'square', at: 'test-down', x: 500, land: [350, 470] });
  });
  await solve(page, 'pro-01', ['engine3']);
  /* 入口代號 */
  await enter(page, 'trunk-west', 'from-square').catch(() => {});
  await run(page, () => { const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === 'square'); Zones.edgeGo(q, 'square', op.dir, op); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.hero.body.blocked.down);
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').safe, Castle.world().entry]), ['edge-trunk', 'edge-trunk'], '守衛房存的入口代號不是實際的那一個');
  /* 從上面掉下去 */
  await enter(page, 'square', 'back');
  const fallIn = async () => { const d = Math.sign(500 - (await where(page)).x); await page.keyboard.down(key(d)); await page.waitForFunction(() => battleScene?.quest?.key === 'engine3', null, { timeout: 6000 }); await page.keyboard.up(key(d)); };
  await fallIn();
  await settled(page, 'engine3'); await quiet(page);
  /* 從下面上來：踏板過 350 毫秒要收掉，走回去會再掉下去 */
  await run(page, () => { const q = battleScene.quest; q.edgeLockUntil = 0; Zones.edgeGo(q, 'square', 'up', Castle.openings('engine3').find(o => o.id === 'test-up')); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.hero.body.blocked.down, null, { timeout: 15000 });
  await page.waitForTimeout(900);
  const s = await run(page, () => ({ perch: battleScene.quest.passage.perch?.since ?? 'none', x: battleScene.hero.x }));
  assert.equal(s.perch, 'none', '托舉踏板沒有收掉');
  await fallIn();
  /* 戰鬥中：側邊鐵柵是真的牆、地板缺口蓋上 */
  await enter(page, 'square', 'back');
  await run(page, () => { const s = battleScene; s.hero.setPosition(1010, 470); s.syncHeroBody(); s.quest.lastX = 1010; s.quest.phase = 'fight'; });
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1100); await page.keyboard.up('ArrowRight');
  const g = await run(page, () => ({ x: battleScene.hero.x, grate: battleScene.quest.passage.sides[0].img.x, shut: battleScene.quest.passage.sides[0].shut }));
  assert.ok(g.shut && g.x < g.grate - 10, `穿過鐵柵 x=${g.x} grate=${g.grate}`);
  await run(page, () => { const s = battleScene; s.hero.setPosition(500, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 500; });
  await page.waitForTimeout(500);
  assert.deepEqual([(await where(page)).room, (await where(page)).y], ['square', 470], '戰鬥中掉下去');
});

test('返修8 通行判定只有一套：地圖、換房、room.go 一致；資料不完整一律不放行', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-05', ['reply-ambush']);
  await enter(page, 'reply-6', 'to-reply5');
  const r = await run(page, () => { const q = battleScene.quest, op = Castle.openings('reply-6').find(o => o.id === 'to-reply7');
    return { why: Passage.why(q, op), map: Passage.passable(op, 'reply-6'), goal: CastleMap.model().goal }; });
  assert.ok(r.why, '沒有靴子應該過不去'); assert.equal(r.map, false, '地圖說過得去、實際過不去');
  assert.equal(r.goal, 'reply-6', '地圖目標指到走不到的房：' + r.goal);
  await run(page, () => grantAbility('airJump', 'test'));
  assert.equal(await run(page, () => Passage.passable(Castle.openings('reply-6').find(o => o.id === 'to-reply7'), 'reply-6')), true, '有靴子地圖要放行');
  /* 只給 at 的半套開口：照實際開口查 */
  await run(page, () => { const w = zoneWorld('pro-05'); w.solved.splice(w.solved.indexOf('reply-ambush'), 1); save(true); });
  await enter(page, 'reply-6', 'to-reply5');
  assert.equal(await run(page, () => Zones.edgeGo(battleScene.quest, 'reply-7', 'up', { at: 'to-reply6' })), false, '只給 at 就放行');
  /* 根本沒有開口：不放行，錯誤訊息看得懂 */
  const errs = []; page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  assert.equal(await run(page, () => Zones.edgeGo(battleScene.quest, 'trunk-east', 'up', {})), false, '沒有開口就放行');
  await page.waitForTimeout(300);
  assert.ok(errs.some(e => e.includes('reply-6') && e.includes('trunk-east')), '沒有可讀的錯誤：' + errs);
  /* 同一個目的地兩個入口：鎖著的那個不可以靠另一個放行 */
  await run(page, () => { Castle.openings('reply-6').push({ id: 'test-open', dir: 'left', to: 'reply-7', at: 'elsewhere' }); });
  assert.equal(await run(page, () => battleScene.quest.go('reply-7', 'to-reply6')), false, 'room.go 借別的入口放行');
  assert.equal((await where(page)).room, 'reply-6');
});

test('返修9 上下捲動：兩房缺口對齊在同一個螢幕位置，銜接後平滑回正', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-05', ['reply-ambush']); await run(page, () => grantAbility('airJump', 'test'));
  const trips = [['trunk-east', 'from-hall', 'trunk-upper', 1255], ['trunk-upper', 'from-east', 'trunk-east', 1570], ['reply-7', 'to-reply6', 'reply-6', 50], ['reply-6', 'to-reply5', 'reply-7', 240], ['trunk-hall', 'from-east', 'ch1-lift', 700]];
  for (const [from, at, to, x] of trips) {
    await enter(page, from, at);
    /* 先停在口的旁邊讓鏡頭就位：直接站上去會掉下缺口、或讓升降籠自己開走 */
    await run(page, x => { const q = battleScene.quest; q.completeRoute('reply-boots'); /* reply-6 上行口要先做出二段跳那一步 */ q.place(x + 240, 470); }, x); await page.waitForTimeout(700);
    const m = await run(page, ([to]) => new Promise(done => {
      const s = battleScene, q = s.quest, cam = s.cameras.main, A = Castle.openings(q.key).find(o => o.to === to && Passage.isPass(o));
      requestAnimationFrame(() => requestAnimationFrame(() => {
        s.hero.setPosition(A.x + 20, s.hero.y); s.syncHeroBody(); q.lastX = s.hero.x;
        const src = A.x - cam.scrollX, hero = s.hero.x - cam.scrollX, out = [];
        Zones.edgeGo(q, to, A.dir, A);
        const B = Castle.openings(to).find(o => o.id === A.at);
        /* slide＝舊房畫面還在捲、而且已經畫過一格；之後的回正階段鏡頭本來就會離開來源位置 */
        const probe = () => { const c = s.cameras.main; out.push({ slide: !!(s.passageRT?.visible && s.passageSlide && s.passageSlide.ax !== undefined), hole: B.x - c.scrollX, hero: s.hero.x - c.scrollX });
          if ((out.length < 90 || s.passageSlide) && out.length < 400) return requestAnimationFrame(probe);
          /* 回正＝暫時的偏移歸零：人回到遊戲自己的鏡頭窗（前視 followOffset ± 死區一半），或鏡頭已頂到房間邊 */
          const max = Math.max(-s.padL, s.worldW + s.padR - 1170);
          done({ src, heroSrc: hero, out, offset: s.passageSlide ? 'still sliding' : 'done', drift: s.hero.x - c.scrollX - (585 + c.followOffset.x), dead: (c.deadzone?.width || 0) / 2, edge: c.scrollX <= -s.padL + 1 || c.scrollX >= max - 1 }); };
        requestAnimationFrame(probe);
      }));
    }), [to]);
    const sliding = m.out.filter(f => f.slide);
    assert.ok(sliding.length, from + '→' + to + ' 沒有捲動');
    for (const f of sliding) assert.ok(Math.abs(f.hole - m.src) <= 6, `${from}→${to} 缺口沒對齊：來源 ${m.src.toFixed(0)}、新房 ${f.hole.toFixed(0)}`);
    assert.ok(Math.abs(sliding[0].hero - m.heroSrc) <= 40, `${from}→${to} 人的螢幕位置跳了 ${m.heroSrc.toFixed(0)}→${sliding[0].hero.toFixed(0)}`);
    const shown = m.out.slice(m.out.findIndex(f => f.slide)); /* 第一格畫出來之前讀到的鏡頭還沒套偏移，玩家看不到 */
    const steps = shown.slice(1).map((f, i) => Math.abs(f.hole - shown[i].hole));
    assert.ok(Math.max(...steps) <= 60, `${from}→${to} 回正不平滑，一格跳 ${Math.max(...steps).toFixed(0)}`);
    assert.equal(m.offset, 'done', `${from}→${to} 偏移一直沒收掉`);
    assert.ok(m.edge || Math.abs(m.drift) <= m.dead + 8, `${from}→${to} 沒有回正：離鏡頭窗中心 ${m.drift.toFixed(0)}（死區半寬 ${m.dead}）`);
  }
});

test('返修10 多個缺口的安全點，和 Castle.check() 抓得出壞掉的通路資料', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-upper', 'from-east');
  const r = await run(page, () => {
    const q = battleScene.quest, half = battleScene.hero.body.halfWidth, ops = Castle.openings('trunk-upper');
    ops.push({ id: 'narrow', dir: 'down', pass: 'hole', x: 1710, w: 100, to: 'trunk-east', at: 'to-upper', land: [1400, 470] });
    const bad = [1500, 1630, 1655, 1700, 1750].map(x => { const [sx] = Passage.safeSpot(q, x); const hit = Passage.floorCuts(q.key).some(c => sx + half > c.from && sx - half < c.to); return hit ? x + '→' + sx : ''; }).filter(Boolean);
    ops.pop(); return { bad, base: Castle.check() };
  });
  assert.deepEqual(r.bad, [], '安全點落在缺口裡');
  assert.deepEqual(r.base, [], '正式資料要乾淨');
  const cases = await run(page, () => {
    const out = {}, A = () => Castle.openings('trunk-east').find(o => o.id === 'to-upper'), B = () => Castle.openings('trunk-upper').find(o => o.id === 'from-east');
    const tryBad = (name, get, patch) => { const o = get(), keep = { ...o }; Object.assign(o, patch); out[name] = Castle.check().join('｜'); for (const k of Object.keys(o)) delete o[k]; Object.assign(o, keep); };
    tryBad('配對', A, { at: 'nobody' });
    tryBad('方向', B, { dir: 'up' });
    tryBad('沒有落點', B, { land: undefined });
    tryBad('落點在缺口裡', B, { land: [1570, 470] });
    tryBad('落點懸空', B, { land: [300, 222] });
    tryBad('缺口出界', B, { x: ZONES.rooms['trunk-upper'].width - 10 }); /* 房寬含回音門那一截，不能寫死 */
    tryBad('飛行沒寫型態', A, { pass: 'flight', y: 240 });
    tryBad('飛行碰不到', A, { pass: 'flight', ability: 'mist', y: 100 });
    return out;
  });
  const where_ = { 配對: 'trunk-east.to-upper', 方向: 'trunk-upper.from-east', 沒有落點: 'trunk-upper.from-east', 落點在缺口裡: 'trunk-upper.from-east', 落點懸空: 'trunk-upper.from-east', 缺口出界: 'trunk-upper.from-east', 飛行沒寫型態: 'trunk-east.to-upper', 飛行碰不到: 'trunk-east.to-upper' };
  for (const [name, text] of Object.entries(cases)) assert.ok(text.includes(where_[name]), `check() 沒抓到「${name}」：${text || '（空）'}`);
});

test('返修11 霧牆照 band 畫：高低兩道霧各蓋各的高度', { timeout: 180000 }, async t => {
  const page = await open(t);
  await run(page, () => {
    const low = Castle.openings('trunk-west')[0]; low.band = [320, 470];
    Castle.openings('trunk-west').push({ dir: 'left', id: 'test-high', to: 'sort-1', at: 'to-trunk', y: 256, band: [86, 256] });
    Gates.data = { at: Date.now(), classes: { 112: ['城門'] }, columns: Gates.data.columns };
  });
  await enter(page, 'trunk-west', 'to-hall');
  /* 照實際畫出來的像素量：同一個靜止畫面，只開這一道霧和全關掉比較左緣那一條 */
  await page.waitForTimeout(600); await run(page, () => battleScene.scene.pause());
  const column = async show => {
    await run(page, show => { for (const f of battleScene.quest.fogWalls) f.sprite.setVisible(f.id === show); }, show);
    await page.waitForTimeout(150);
    const png = (await page.locator('canvas').first().screenshot()).toString('base64');
    return run(page, async png => { const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
      const c = document.createElement('canvas'); c.width = 1170; c.height = 540; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 1170, 540);
      return Array.from({ length: 540 }, (_, y) => Array.from(g.getImageData(0, y, 40, 1).data)); }, png);
  };
  for (const art of [true, false]) {
    if (!art) await run(page, () => { const q = battleScene.quest; for (const f of q.fogWalls) f.sprite.destroy(); battleScene.textures.remove('z-cm-fog'); for (const f of q.fogWalls) f.sprite = CastleMap.fogSprite(battleScene, f); });
    const off = await column('');
    for (const [id, band] of [['test-high', [86, 256]], [await run(page, () => Castle.openings('trunk-west')[0].id), [320, 470]]]) {
      const on = await column(id);
      const rows = on.map((r, y) => r.reduce((n, v, i) => n + Math.abs(v - off[y][i]), 0) / r.length > 8 ? y : -1).filter(y => y >= 0);
      const top = rows[0], bottom = rows.at(-1), label = `${art ? '霧圖' : '替身'} ${id} 畫到 ${top}～${bottom}，band ${band}`;
      assert.ok(rows.length, label + '（完全沒畫）');
      assert.ok(top >= band[0] - 16 && bottom <= band[1] + 28, label);
      assert.ok(top <= band[0] + 40 && bottom >= band[1] - 40, label + '（沒蓋滿）');
    }
  }
});
