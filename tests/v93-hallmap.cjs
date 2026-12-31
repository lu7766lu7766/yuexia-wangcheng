/* v93 工包 3：信使大廳與地圖室（逐對表 15、20～28）。全部從房間入口用真按鍵走，不瞬移到出口旁 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const SHOTS = process.env.HALLMAP_SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, { job = 'builder', mobile = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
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
  page.ctx = context;
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero, q = s.quest; return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom) }; });
const settled = (page, room) => page.waitForFunction(k => { const s = battleScene, q = s?.quest; return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene'; }, room, { timeout: 30000 });
const quiet = page => run(page, () => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); if (m.elite) s.dropEliteLook?.(m); m.destroy(); } s.mobs.clear(false, false); });
async function enter(page, room, at) {
  await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room); await quiet(page);
}
const key = dir => dir < 0 ? 'ArrowLeft' : 'ArrowRight';
async function walk(page, x) {
  const from = (await where(page)).x; if (Math.abs(from - x) < 8) return;
  const dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key(dir)); await page.waitForTimeout(60);
}
/* 往一個方向按住 ms 毫秒（走不過去的地方） */
async function push(page, dir, ms = 1500) { await page.keyboard.down(key(dir)); await page.waitForTimeout(ms); await page.keyboard.up(key(dir)); await page.waitForTimeout(80); }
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
/* 走進缺口掉下去 */
async function dropIn(page, x, room) {
  const from = (await where(page)).x, dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([k, x, d]) => battleScene?.quest?.key === k || (battleScene?.hero.x - x) * d >= -4, [room, x, dir], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 10000 });
  await settled(page, room); await quiet(page);
}
/* 助跑跳過地上的缺口：人還在同一房、站在另一邊的地上 */
async function leapOver(page, hole, dir) {
  const room = (await where(page)).room;
  await walk(page, hole - dir * 170);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [hole - dir * 100, dir], { polling: 'raf', timeout: 8000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [hole + dir * 100, dir], { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('Space'); await page.keyboard.up(key(dir));
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
  const at = await where(page);
  assert.equal(at.room, room, `${room} 的缺口 ${hole} 跳不過去`);
  assert.equal(at.y, 470); assert.ok((at.x - hole) * dir > 75, `沒跳到另一邊 x=${at.x}`);
}
/* 缺口蓋著鐵柵：踩上去不會掉，原因講得出來 */
async function shutFloor(page, x, reason) {
  await walk(page, x); await page.waitForTimeout(1200);
  assert.equal((await where(page)).y, 470);
  const r = await run(page, x => { const q = battleScene.quest, H = q.passage.holes.find(h => !h.up && Math.abs(h.op.x - x) < 40); return H && { shut: H.shut, grate: H.grate.some(g => g.visible), why: Passage.why(q, H.op) }; }, x);
  assert.ok(r, `x=${x} 沒有缺口`); assert.equal(r.shut, true); assert.equal(r.grate, true); assert.match(r.why, reason);
}
/* 石台還沒伸出來：原地起跳還是落回地面 */
async function noStep(page, x) {
  await walk(page, x); await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).y, 470, '石台不該出現');
}
/* 站一秒不動：不會自己換房、不會掉下去 */
async function stays(page) {
  const a = await where(page); await page.waitForTimeout(1000); const b = await where(page);
  assert.equal(b.room, a.room, '自己又換房了'); assert.ok(Math.abs(b.y - a.y) < 6, `掉下去了 ${a.y}→${b.y}`);
}
const landed = async (page, x, y = 470) => { const a = await where(page); assert.equal(a.y, y, `高度 ${a.y}`); assert.ok(Math.abs(a.x - x) < 30, `落點 x=${a.x}，應在 ${x}`); await stays(page); };
/* 從下面跳上來：引擎把人往左帶到整個離開口子為止，停在口子旁的地面 */
const beside = async (page, hole) => { const a = await where(page), gap = hole - a.x; assert.equal(a.y, 470, `${a.room} 高度 ${a.y}`); assert.ok(gap > 75 && gap < 150, `${a.room} 落在口子旁 x=${a.x}，口子 ${hole}`); await stays(page); };
/* 從頂口落下：踩在口子下方的台階或地面上，站得住、不會自己又換房 */
const fellOnto = async (page, x, tops) => { const a = await where(page); assert.ok([...tops, 470].includes(a.y), `落在承接台 ${a.y}`); assert.ok(Math.abs(a.x - x) < 80, `落點 x=${a.x}`); await stays(page); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const solve = (page, zone, flags) => run(page, ([z, f]) => { const w = zoneWorld(z); for (const x of f) if (!w.solved.includes(x)) w.solved.push(x); save(true); }, [zone, flags]);
/* 老師把一區關掉（其他照開） */
const closeZone = (page, id) => run(page, ([id, columns]) => {
  Gates.partial = null; Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones).filter(z => z !== id) }, columns }; Gates.entered?.clear(); gatesChanged();
}, [id, COLUMNS]);
const openAll = page => run(page, columns => { Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns }; gatesChanged(); }, COLUMNS);

/* 夾層郵道：地面 → 三階銅台 → 頂口 */
async function climbPost(page) {
  await walk(page, 350); await hop(page, 350, 360); await walk(page, 395); await hop(page, 395, 255); await walk(page, 360); await hop(page, 360, 145);
}
/* 礦坑：右邊石台 → 兩階鐵台 → 頂口 */
async function climbMine(page) {
  await walk(page, 700); await hop(page, 820, 360); await walk(page, 870); await hop(page, 950, 255); await walk(page, 990); await hop(page, 990, 145);
}
/* 總收發間的捷徑石台、補橋總站的捷徑石台 */
async function climbHallShort(page) {
  await walk(page, 750); await hop(page, 640, 360); await walk(page, 570); await hop(page, 480, 250); await walk(page, 430); await hop(page, 390, 140);
}
async function climbStation(page) {
  await walk(page, 560); await hop(page, 440, 360); await walk(page, 360); await hop(page, 300, 250); await walk(page, 370); await hop(page, 440, 140); await walk(page, 420);
}
/* 收發前廳中間三階（v95 缺口搬到 x740） */
async function climbFront(page) {
  await walk(page, 880); await hop(page, 760, 360); await walk(page, 700); await hop(page, 620, 250); await walk(page, 660); await hop(page, 730, 140); await walk(page, 740);
}

test('格子與門：Castle.check() 為空；這兩區只剩守衛與密室的門', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => ({
    check: Castle.check(),
    doors: ['pro-02', 'pro-03'].flatMap(z => Object.entries(Castle.zones[z].openings).flatMap(([k, l]) => l.filter(o => o.kind === 'door').map(o => k + '→' + o.to))).sort(),
    things: ['pro-02', 'pro-03'].flatMap(z => Object.keys(Castle.zones[z].rooms).flatMap(k => (ZONES.rooms[k].things || []).filter(t => t.type === 'door' || t.type === 'zonedoor').map(t => k + '.' + t.id))).sort(),
  }));
  assert.deepEqual(r.check, []);
  /* 主幹那一側只讀大廳和地圖室的旗標，不可生出空紀錄讓剛開局就「有沒存檔的進度」 */
  await page.waitForTimeout(300);
  assert.equal(await run(page, () => unsaved()), false, '剛開局');
  await enter(page, 'trunk-east', 'from-hall'); await enter(page, 'trunk-hall', 'from-east'); await page.waitForTimeout(300);
  assert.deepEqual(await run(page, () => ['pro-02', 'pro-03'].filter(z => Castle.world().zones[z])), [], '主幹生出了空的分區紀錄');
  assert.deepEqual(r.doors, ['hall-1→hall-9', 'hall-9→hall-1', 'map-1→map-9', 'map-8→map-9', 'map-9→map-1']);
  assert.deepEqual(r.things, ['hall-1.to-guard', 'hall-9.back', 'map-1.to-guard', 'map-8.to-guard', 'map-9.back']);
});

test('15 大廳 ↔ 收發前廳：缺口掉下去、石台跳回，缺口跳得過去；老師沒開就蓋著鐵柵並有原因', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'to-hall1'); await landed(page, 375);
  /* 主要動線：不想下去的人跳得過缺口（v95 大廳缺口在 x500） */
  await leapOver(page, 500, 1); await stays(page); await leapOver(page, 500, -1); await stays(page); await leapOver(page, 500, 1);
  await dropIn(page, 500, 'hall-1'); await fellOnto(page, 740, [140]);
  await enter(page, 'hall-1', 'to-hall2'); await climbFront(page); await jumpOut(page, 'trunk-hall'); await landed(page, 375);
  await enter(page, 'hall-1', 'to-trunk'); await landed(page, 880); /* 開口代號照舊 */
  await enter(page, 'trunk-hall', 'door-pro-02'); await landed(page, 375);
  await closeZone(page, 'pro-02');
  await enter(page, 'trunk-hall', 'to-hall1');
  await shutFloor(page, 500, /開放/);
  await openAll(page);
  await enter(page, 'trunk-hall', 'to-hall1'); await dropIn(page, 500, 'hall-1'); await fellOnto(page, 740, [140]);
});

test('20 收發前廳 ↔ 守衛房：守衛門照舊，兩個櫃台沒回信打不開', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'hall-1', 'to-trunk');
  await walk(page, 900); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900);
  assert.equal((await where(page)).room, 'hall-1');
  await solve(page, 'pro-02', ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-8']);
  await enter(page, 'hall-1', 'to-trunk');
  await walk(page, 900); await page.waitForTimeout(300); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp');
  await settled(page, 'hall-9');
});

test('21 暗管 ↔ 夾層郵道：回信沒到地板不縮；縮回後落下，三階銅台跳回', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-02', ['hall-2', 'hall-3', 'hall-4']);
  await enter(page, 'hall-5', 'to-hall4');
  await walk(page, 1270); await page.waitForTimeout(900);
  let at = await where(page); assert.equal(at.room, 'hall-5'); assert.equal(at.y, 470, '沒解開不可以掉下去');
  await solve(page, 'pro-02', ['hall-5']);
  await enter(page, 'hall-5', 'to-hall4');
  await walk(page, 1080); await page.waitForTimeout(400); await shot(page, '21-hall5-open');
  await dropIn(page, 1270, 'hall-6'); await fellOnto(page, 320, [145, 255, 360]);
  await walk(page, 600); await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).y, 470);
  await climbPost(page); await shot(page, '21-hall6-top');
  await jumpOut(page, 'hall-5'); await landed(page, 1150);
  /* 舊代號讀得進、站得住 */
  await enter(page, 'hall-5', 'to-hall6'); await landed(page, 1150);
  await enter(page, 'hall-6', 'to-hall5'); await landed(page, 320);
});

test('21 三職業：1 級沒裝備走得下去也跳得回來', { timeout: 300000 }, async t => {
  for (const job of JOBS.slice(1)) {
    const page = await open(t, { job });
    await solve(page, 'pro-02', ['hall-5', 'hall-ambush']); /* 這裡只量石台；伏擊中本來就出不去 */
    await enter(page, 'hall-6', 'to-hall5'); await climbPost(page); await jumpOut(page, 'hall-5');
    assert.equal((await where(page)).y, 470, job);
  }
});

test('22 總收發間 ↔ 郵道長橋：信櫃沒推倒兩邊都走不了；推倒後石台往上、缺口往下', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'to-hall1');
  /* 大廳不再有這條捷徑：地板是完整的 */
  assert.equal(await run(page, () => battleScene.quest.passage.holes.some(h => h.op.id === 'short-hall')), false, '大廳還留著捷徑口');
  await leapOver(page, 500, 1); await walk(page, 900); await stays(page); assert.equal((await where(page)).room, 'trunk-hall');
  await enter(page, 'hall-r1', 'to-hall8');
  await shutFloor(page, 2890, /鐵柵/);
  await solve(page, 'pro-02', ['hall-2', 'hall-3', 'hall-4', 'hall-5']);
  await enter(page, 'hall-8', 'to-hall7'); await leapOver(page, 1650, -1);
  await push(page, -1, 2500);
  assert.equal((await where(page)).room, 'hall-8'); assert.ok((await where(page)).x > 600, '鐵柵沒開就走過去');
  await solve(page, 'pro-02', ['hall-8']);
  await enter(page, 'hall-8', 'to-hall7'); await leapOver(page, 1650, -1);
  await noStep(page, 750);
  await walk(page, 590); await page.waitForTimeout(1200);
  assert.equal((await where(page)).room, 'hall-8', '信櫃還沒推不會走');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-short') && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', null, { timeout: 15000 });
  await run(page, () => { while (QuestUi.open) QuestUi.next(); });
  await page.waitForTimeout(500); assert.equal((await where(page)).room, 'hall-8', '推完不可以直接被帶走');
  await shot(page, '22-hall8-open');
  await climbHallShort(page); await jumpOut(page, 'hall-r1'); await beside(page, 2890);
  await shot(page, '22-r1-open');
  await dropIn(page, 2890, 'hall-8'); await fellOnto(page, 390, [140]);
  await enter(page, 'hall-8', 'short-hall'); await landed(page, 470);
  await enter(page, 'trunk-hall', 'hall-ladder'); assert.equal((await where(page)).y, 470); await stays(page); /* 舊代號 */
});

test('23 東翼 ↔ 製圖前廳：走過右邊；地圖室沒開只封地面右口，石台照樣上得去', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'to-trial'); /* 站在試煉場缺口（x330）右邊，往右走不會掉下去 */
  await walk(page, 1600); await walkOut(page, 1, 'map-1'); await stays(page);
  await walkOut(page, -1, 'trunk-east'); assert.equal((await where(page)).y, 470); await stays(page);
  await enter(page, 'trunk-east', 'door-pro-03'); assert.ok((await where(page)).x > 1500); await stays(page);
  await closeZone(page, 'pro-03');
  await enter(page, 'trunk-east', 'to-trial');
  await run(page, () => { $('tutorialMsg').textContent = ''; });
  await walk(page, 1600); await push(page, 1);
  assert.equal((await where(page)).room, 'trunk-east');
  assert.match(await run(page, () => $('tutorialMsg').textContent), /開放/);
  await walk(page, 1440); await page.waitForTimeout(400); await shot(page, '23-trunk-east-shut');
  /* 石台路不受影響 */
  await walk(page, 700); await hop(page, 800, 360); await walk(page, 940); await hop(page, 1070, 256); await walk(page, 1255); await hop(page, 1255, 145);
  await jumpOut(page, 'trunk-upper');
});

test('24 製圖前廳 ↔ 名冊閣：上棧道走過去；斷橋沒補時下層過不去、棧道下不到守衛那邊', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'map-1', 'to-trunk');
  /* 下層：鐵柵擋住斷橋 */
  await walk(page, 480); await push(page, 1);
  let at = await where(page); assert.equal(at.y, 470); assert.ok(at.x < 546, `穿過鐵柵 x=${at.x}`);
  await page.keyboard.down('Space'); await push(page, 1, 900); await page.keyboard.up('Space'); await page.waitForTimeout(700);
  at = await where(page); assert.ok(at.y === 235 || at.x < 546, `地面起跳穿過鐵柵 ${at.x},${at.y}`);
  /* 上層：石階 → 棧道 */
  await enter(page, 'map-1', 'to-trunk');
  await walk(page, 380); await hop(page, 420, 355); await hop(page, 540, 235);
  await shot(page, '24-map1-walkway');
  await page.keyboard.down('ArrowDown'); await page.keyboard.press('Space'); await page.waitForTimeout(800); await page.keyboard.up('ArrowDown');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  assert.equal((await where(page)).y, 235, '不可從棧道穿下去');
  await walkOut(page, 1, 'map-2'); await stays(page);
  await walkOut(page, -1, 'map-1'); await landed(page, 1080, 235);
  /* 走回左端下來 */
  await walk(page, 530); await push(page, -1, 1200);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  assert.equal((await where(page)).room, 'map-1');
  await enter(page, 'map-1', 'to-map1'); await landed(page, 1080, 235); /* 舊代號 */
});

test('25 補橋後下層通守衛房，走不到右邊出口', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8']);
  await enter(page, 'map-1', 'to-trunk');
  await walk(page, 980); await push(page, 1);
  let at = await where(page); assert.equal(at.room, 'map-1'); assert.ok(at.x < 1150, `下層走進上層出口 x=${at.x}`);
  await walk(page, 980); await page.waitForTimeout(300); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp');
  await settled(page, 'map-9'); await stays(page);
});

test('26 換號 ↔ 礦坑：兩趟沒送完井蓋關著；送完落下，石台跳回', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4']);
  await enter(page, 'map-5', 'to-map4');
  await walk(page, 1740); await page.waitForTimeout(900);
  let at = await where(page); assert.equal(at.room, 'map-5'); assert.equal(at.y, 470);
  await solve(page, 'pro-03', ['map-5']);
  await enter(page, 'map-5', 'to-map4');
  await walk(page, 1600); await shot(page, '26-map5-open');
  await dropIn(page, 1740, 'map-6'); await fellOnto(page, 1000, [145, 255, 360]);
  await walk(page, 700); await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).y, 470);
  await climbMine(page); await shot(page, '26-map6-top');
  await jumpOut(page, 'map-5'); at = await where(page); /* 往旁邊帶開到整個人離開口子為止 */
  assert.equal(at.y, 470); assert.ok(at.x < 1665 - 10, `落地人要整個站在缺口旁 x=${at.x}`); await stays(page);
  await enter(page, 'map-5', 'to-map6'); await landed(page, 1560);
  await enter(page, 'map-6', 'to-map5'); await landed(page, 1000);
});

test('26 三職業：礦坑石台跳得回去', { timeout: 300000 }, async t => {
  for (const job of JOBS.slice(1)) {
    const page = await open(t, { job });
    await solve(page, 'pro-03', ['map-5']);
    await enter(page, 'map-6', 'to-map5'); await climbMine(page); await jumpOut(page, 'map-5');
    assert.equal((await where(page)).y, 470, job);
  }
});

test('28 總站 ↔ 水晶礦道：橋沒補兩邊都走不了；補好後石台往上、缺口往下', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'to-trial');
  assert.equal(await run(page, () => battleScene.quest.passage.holes.some(h => h.op.id === 'short-map')), false, '東翼還留著捷徑口');
  await walk(page, 660); await stays(page); assert.equal((await where(page)).room, 'trunk-east');
  await enter(page, 'map-r1', 'to-map8');
  await shutFloor(page, 3100, /補橋總站/);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7']);
  await enter(page, 'map-8', 'to-map7'); await leapOver(page, 2100, -1);
  await noStep(page, 560);
  await solve(page, 'pro-03', ['map-8']);
  await enter(page, 'map-8', 'to-map7'); await leapOver(page, 2100, -1);
  await walk(page, 600); await shot(page, '28-map8-steps');
  await climbStation(page); await jumpOut(page, 'map-r1'); await beside(page, 3100);
  await shot(page, '28-r1-open');
  await dropIn(page, 3100, 'map-8'); await fellOnto(page, 420, [140]);
  await enter(page, 'map-8', 'short-map'); await landed(page, 660);
  await enter(page, 'trunk-east', 'map-shutter'); assert.equal((await where(page)).y, 470); await stays(page); /* 舊代號 */
});

test('手機 844×390 觸控：郵道銅台與棧道石階上得去，每個新缺口與台子拍圖', { timeout: 420000 }, async t => {
  const page = await open(t, { mobile: true });
  const cdp = await page.ctx.newCDPSession(page);
  const centre = sel => page.locator(sel).boundingBox().then(r => ({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }));
  await solve(page, 'pro-02', ['hall-5']);
  await enter(page, 'hall-6', 'to-hall5');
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
  await go(350); await leap(350, 360); await go(390); await leap(390, 255); await go(360); await leap(360, 145);
  await shot(page, 'm-21-hall6-steps');
  /* 郵道裡的伏擊還沒收掉時缺口不放行（跳上去只會提示先打退）；等它結束再起跳，不然按著跳也不會跳第二次 */
  await page.waitForFunction(() => !battleScene.quest.ambushOn);
  await hold(true);
  try { await page.waitForFunction(() => battleScene.quest.key === 'hall-5', null, { polling: 'raf', timeout: 10000 }); }
  catch (e) { assert.fail('跳不回暗管間：' + await run(page, () => { const s = battleScene, h = s.hero, q = s.quest; return JSON.stringify([q.key, Math.round(h.x), Math.round(h.body.bottom), h.body.blocked.down, BattleInput.jump, q.busy, QuestUi.open, Math.round(s.time.now - (q.edgeLockUntil || 0)), zoneWorld('pro-02').solved]); })); }
  await hold(false); await settled(page, 'hall-5'); await quiet(page);
  await shot(page, 'm-21-hall5-open');
  await enter(page, 'map-1', 'to-trunk');
  await go(380); await leap(420, 355); await leap(545, 235);
  await shot(page, 'm-24-map1-walkway');
  /* 其他新缺口、石台的手機畫面 */
  await solve(page, 'pro-02', ['hall-short', 'hall-8']);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8', 'trunk']);
  for (const [room, at, x, name] of [['trunk-hall', 'door-pro-02', 390, 'm-15-trunk-hole'], ['hall-1', 'to-hall2', 900, 'm-15-hall1-steps'], ['hall-8', 'to-guard', 750, 'm-22-hall8-steps'],
    ['hall-r1', 'to-hall8', 2750, 'm-22-r1-hole'], ['map-r1', 'to-map8', 2960, 'm-28-r1-hole'], ['trunk-east', 'to-map1', 1600, 'm-23-trunk-east-right'],
    ['map-5', 'to-map4', 1600, 'm-26-map5-hole'], ['map-6', 'to-map5', 850, 'm-26-map6-steps'], ['map-8', 'short-map', 600, 'm-28-map8-steps'], ['map-8', 'short-map', 120, 'm-27-map8-guard']]) {
    await enter(page, room, at);
    await go(x); await page.waitForTimeout(900); await shot(page, name);
    assert.equal((await where(page)).room, room, name);
  }
});
