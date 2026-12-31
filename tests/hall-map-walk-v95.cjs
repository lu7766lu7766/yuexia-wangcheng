/* v95 拆掉電梯：信使大廳、地圖室的每一個上下口都用真按鍵跳得上去、掉得下去。
   職業新開局（1 級、沒裝備、沒二段跳與變身）；沒解謎掉進下面的房間也走得出來、不會替人解題。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.HALLMAP_SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, job = 'builder') {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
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
  return page;
}

const where = page => page.evaluate(() => { const s = battleScene, h = s.hero; return { room: s.quest.key, x: Math.round(h.x), y: Math.round(h.body.bottom) }; });
const settled = (page, room) => page.waitForFunction(k => { const s = battleScene, q = s?.quest; return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene'; }, room, { timeout: 30000 });
const quiet = page => page.evaluate(() => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); if (m.elite) s.dropEliteLook?.(m); m.destroy(); } s.mobs.clear(false, false); });
async function enter(page, room, at) {
  await page.evaluate(([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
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
  /* 剛進房有一小段防折返時間，這段時間跳進口子不會換房；等它過了再跳 */
  await page.waitForFunction(() => battleScene.time.now >= (battleScene.quest.edgeLockUntil || 0));
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 8000 });
  await page.keyboard.up('Space'); await settled(page, room); await quiet(page);
}
async function walkOut(page, dir, room) {
  await page.keyboard.down(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 30000 });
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
async function stays(page) {
  const a = await where(page); await page.waitForTimeout(900); const b = await where(page);
  assert.equal(b.room, a.room, '自己又換房了'); assert.ok(Math.abs(b.y - a.y) < 6, `掉下去了 ${a.y}→${b.y}`);
}
const landed = async (page, x, y = 470) => { const a = await where(page); assert.equal(a.y, y, `${a.room} 高度 ${a.y}`); assert.ok(Math.abs(a.x - x) < 30, `${a.room} 落點 x=${a.x}，應在 ${x}`); await stays(page); };
/* 從下面跳上來：引擎把人往左帶到整個離開口子為止，停在口子旁的地面 */
const beside = async (page, hole) => { const a = await where(page), gap = hole - a.x; assert.equal(a.y, 470, `${a.room} 高度 ${a.y}`); assert.ok(gap > 75 && gap < 150, `${a.room} 落在口子旁 x=${a.x}，口子 ${hole}`); await stays(page); };
/* 從頂口落下：踩在口子下方的石台或地面上 */
const fellOnto = async (page, x, tops) => { const a = await where(page); assert.ok(tops.includes(a.y), `${a.room} 落在 y=${a.y}`); assert.ok(Math.abs(a.x - x) < 80, `${a.room} 落點 x=${a.x}，口子在 ${x}`); await stays(page); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const solve = (page, zone, flags) => page.evaluate(([z, f]) => { const w = zoneWorld(z); for (const x of f) if (!w.solved.includes(x)) w.solved.push(x); save(true); }, [zone, flags]);
const progress = (page, zone) => page.evaluate(z => { const w = zoneWorld(z); return { solved: [...w.solved], short: [...w.short] }; }, zone);
/* 地上的缺口蓋著鐵柵：踩上去不會掉，原因講得出來 */
async function shutFloor(page, x, reason, walkOn = true) {
  if (walkOn) { await walk(page, x); await stays(page); assert.equal((await where(page)).y, 470); }
  const r = await page.evaluate(x => { const q = battleScene.quest, H = q.passage.holes.find(h => !h.up && Math.abs(h.op.x - x) < 40); return H && { shut: H.shut, grate: H.grate.some(g => g.visible), why: Passage.why(q, H.op) }; }, x);
  assert.ok(r, `x=${x} 沒有缺口`); assert.equal(r.shut, true); assert.equal(r.grate, true); assert.match(r.why, reason);
}

/* 三道石階的走法（起點都在地面） */
const climbHallFront = async page => { await walk(page, 880); await hop(page, 760, 360); await walk(page, 700); await hop(page, 620, 250); await walk(page, 660); await hop(page, 730, 140); await walk(page, 740); };
const climbWallRight = async page => { await walk(page, 2590); await hop(page, 2690, 360); await walk(page, 2750); await hop(page, 2800, 250); await walk(page, 2770); await hop(page, 2750, 140); await walk(page, 2760); };
const climbWallLeft = async page => { await walk(page, 690); await hop(page, 580, 360); await walk(page, 500); await hop(page, 390, 250); await walk(page, 410); await hop(page, 440, 140); await walk(page, 420); };
const climbHallShort = async page => { await walk(page, 750); await hop(page, 640, 360); await walk(page, 570); await hop(page, 480, 250); await walk(page, 430); await hop(page, 390, 140); };
/* v95 蛛網豎坑左右翻面後，回補橋總站的石台在最左邊 */
const climbPitLeft = async page => { await walk(page, 260); await hop(page, 330, 360); await walk(page, 300); await hop(page, 190, 250); await walk(page, 140); await hop(page, 90, 140); await walk(page, 100); };
const climbStation = async page => { await walk(page, 560); await hop(page, 440, 360); await walk(page, 360); await hop(page, 300, 250); await walk(page, 370); await hop(page, 440, 140); await walk(page, 420); };

test('兩區沒有任何升降籠', { timeout: 60000 }, async t => {
  const page = await open(t);
  assert.deepEqual(await page.evaluate(() => ['pro-02', 'pro-03'].flatMap(z => Object.entries(Castle.zones[z].openings).flatMap(([k, l]) => l.filter(o => o.pass === 'ride').map(o => k + '.' + o.id)))), []);
});

test('收發前廳：石台跳回中央主幹，缺口掉回前廳', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'hall-1', 'to-hall2');
  await climbHallFront(page); await shot(page, 'hall1-steps');
  await jumpOut(page, 'trunk-hall'); await landed(page, 375);
  await dropIn(page, 500, 'hall-1'); await fellOnto(page, 740, [140]);
});

test('沒解謎從長橋、暗橋掉進解謎房：走得出去，不會替人解題', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const [zone, from, near, x, fx, room, a, b] of [
    ['pro-02', 'hall-r2', 'to-hall5', 2620, 1500, 'hall-5', 'hall-4', 'hall-3'],
    ['pro-03', 'map-r2', 'to-map5', 3050, 1340, 'map-5', 'map-4', 'map-3']]) {
    await enter(page, from, near); /* 站在橋的盡頭、缺口前 */
    const before = await progress(page, zone);
    await dropIn(page, x, room); await landed(page, fx);
    await shot(page, room + '-arrive-unsolved');
    await walkOut(page, -1, a); await walkOut(page, -1, b);
    assert.deepEqual(await progress(page, zone), before, `${room} 掉下來就多了進度`);
    /* 單向：下面跳不回去 */
    await enter(page, room, 'to-r2'); await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).room, room);
  }
});

test('水車、總收發間 ↔ 信塔外牆：掉下去、石台跳回，缺口也跳得過去', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-02', ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe']);
  await enter(page, 'hall-7', 'to-hall6');
  await leapOver(page, 1420, -1); await leapOver(page, 1420, 1);
  await dropIn(page, 1420, 'hall-r3'); await fellOnto(page, 2760, [140]);
  await walk(page, 2500); await page.waitForFunction(() => battleScene.hero.body.blocked.down); await quiet(page);
  await climbWallRight(page); await shot(page, 'r3-right');
  await jumpOut(page, 'hall-7'); await beside(page, 1420);
  await enter(page, 'hall-8', 'to-hall7');
  await leapOver(page, 1650, -1); await leapOver(page, 1650, 1);
  await dropIn(page, 1650, 'hall-r3'); await fellOnto(page, 420, [140]);
  await walk(page, 710); await page.waitForFunction(() => battleScene.hero.body.blocked.down); await quiet(page);
  await climbWallLeft(page); await shot(page, 'r3-left');
  await jumpOut(page, 'hall-8'); await beside(page, 1650);
});

test('總收發間捷徑：信櫃沒推倒兩邊都不通；推倒後石台往上、缺口往下', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'hall-r1', 'to-hall8');
  await shutFloor(page, 2890, /鐵柵/);
  await solve(page, 'pro-02', ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8']);
  await enter(page, 'hall-8', 'to-hall7'); await walk(page, 1750); await leapOver(page, 1650, -1);
  await walk(page, 750); await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).y, 470, '信櫃沒推石台就出現了');
  await walk(page, 590); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-short') && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', null, { timeout: 15000 });
  await page.evaluate(() => { while (QuestUi.open) QuestUi.next(); });
  await page.waitForTimeout(900); assert.equal((await where(page)).room, 'hall-8', '推完不可以直接被帶走');
  await climbHallShort(page); await shot(page, 'hall8-short');
  await jumpOut(page, 'hall-r1'); await beside(page, 2890);
  assert.ok((await progress(page, 'pro-02')).short.includes('trunk'), '捷徑旗標照舊寫入');
  await dropIn(page, 2890, 'hall-8'); await fellOnto(page, 390, [140]);
});

test('礦坑、補橋總站 ↔ 蛛網豎坑：掉下去、石台跳回，缺口也跳得過去', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5']);
  await page.evaluate(() => { FOES.off = false; battleScene.invulnUntil = 1e12; battleScene.quest.old = true; Zones.enter('map-6', 'to-map5'); });
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old && battleScene.quest.key === 'map-6' && !battleScene.passageSlide);
  await shutFloor(page, 560, /怪物|鐵柵/, false); /* 伏擊沒打退，坑口關著 */
  await page.evaluate(() => { FOES.off = true; });
  await solve(page, 'pro-03', ['map-ambush']);
  await enter(page, 'map-6', 'to-map5');
  await leapOver(page, 560, -1); await leapOver(page, 560, 1);
  /* 掉下去前要先做過靴子的動作（那一段由 ability-* 測試真的做），這裡只量缺口與石台 */
  await page.evaluate(() => { const q = battleScene.quest, op = Castle.openings('map-6').find(o => o.id === 'to-r3'), need = q.needOf?.(op); if (need) q.completeRoute(need); });
  await dropIn(page, 560, 'map-r3'); await fellOnto(page, 2300, [160]);
  await walk(page, 2300); await jumpOut(page, 'map-6'); await beside(page, 560);
  await solve(page, 'pro-03', ['map-7']);
  await enter(page, 'map-8', 'to-map7');
  await leapOver(page, 2100, -1); await leapOver(page, 2100, 1);
  await dropIn(page, 2100, 'map-r3'); await fellOnto(page, 100, [140]);
  await walk(page, 320); await page.waitForFunction(() => battleScene.hero.body.blocked.down); /* 往右走下最高階會落在最低那一階 */
  await walk(page, 240); await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 470) < 3); await quiet(page);
  await climbPitLeft(page); await shot(page, 'r3-map-left');
  await jumpOut(page, 'map-8'); await beside(page, 2100);
});

test('補橋總站捷徑：橋沒補兩邊都不通；補好後石台往上、缺口往下', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'map-r1', 'to-map8');
  await shutFloor(page, 3100, /鐵柵/);
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7']);
  await enter(page, 'map-8', 'short-map'); await walk(page, 560);
  await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await where(page)).y, 470, '橋沒補石台就出現了');
  await solve(page, 'pro-03', ['map-8']);
  await enter(page, 'map-8', 'to-map7');
  await leapOver(page, 2100, -1);
  await climbStation(page); await shot(page, 'map8-short');
  await jumpOut(page, 'map-r1'); await beside(page, 3100);
  assert.ok((await progress(page, 'pro-03')).short.includes('trunk'), '捷徑旗標照舊寫入');
  await dropIn(page, 3100, 'map-8'); await fellOnto(page, 420, [140]);
});

for (const job of ['mechanic', 'appraiser']) test(`${job}：1 級沒裝備也爬得上前廳、外牆與總站的石台`, { timeout: 300000 }, async t => {
  const page = await open(t, job);
  await enter(page, 'hall-1', 'to-hall2'); await climbHallFront(page); await jumpOut(page, 'trunk-hall'); await landed(page, 375);
  await enter(page, 'hall-r3', 'to-hall8'); await climbWallLeft(page); await jumpOut(page, 'hall-8');
  await solve(page, 'pro-03', ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8']);
  await enter(page, 'map-8', 'short-map'); await climbStation(page); await jumpOut(page, 'map-r1'); await beside(page, 3100);
});
