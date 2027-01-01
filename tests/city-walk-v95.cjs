/* v95 城門區拆掉電梯：每個新的上下口都用真按鍵跳上去、掉下來。截圖目錄用 V95_SHOTS 指定 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.V95_SHOTS || '';

async function open(t, job = 'builder') {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; Lantern.off = true; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['城門'] }; Gates.last = Date.now();
    const w = zoneWorld('pro-01'); w.solved.push('bridge'); save(true);
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero; return { room: s.quest.key, x: Math.round(h.x), y: Math.round(h.body.bottom) }; });
const settled = (page, room) => page.waitForFunction(k => { const s = battleScene, q = s?.quest; return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.drift && q.phase !== 'scene'; }, room, { timeout: 30000 });
const quiet = page => run(page, () => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.mobs.clear(false, false); });
const flags = (page, set) => run(page, set => { const w = zoneWorld('pro-01'); for (const [list, ids] of Object.entries(set)) for (const id of ids) if (!w[list].includes(id)) w[list].push(id); save(true); }, set);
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
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 25000 })
    .catch(async () => { throw new Error(`走不到 ${x}：${JSON.stringify(await where(page))}`); });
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
  await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 })
    .catch(async () => { throw new Error(`跳不上 (${x},${top})：${JSON.stringify(await where(page))}`); });
}
/* 站在頂口正下方跳上去 */
async function jumpOut(page, room) {
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 8000 })
    .catch(async () => { throw new Error(`跳不進 ${room}：${JSON.stringify(await where(page))}`); });
  await page.keyboard.up('Space'); await settled(page, room); await quiet(page);
}
/* 往 dir 一直走，直到換房（左右邊緣，或踩進地板缺口） */
async function goTo(page, dir, room) {
  await page.keyboard.down(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 30000 })
    .catch(async () => { throw new Error(`到不了 ${room}：${JSON.stringify(await where(page))}`); });
  await page.keyboard.up(key(dir)); await settled(page, room); await quiet(page);
}
/* 到站後站 1 秒不動：不可自己換房、不可掉下去 */
async function stays(page, label) {
  const a = await where(page); await page.waitForTimeout(1000); const b = await where(page);
  assert.equal(b.room, a.room, label + ' 自己換房了'); assert.ok(Math.abs(b.y - a.y) < 6, `${label} 掉下去了 ${a.y}→${b.y}`);
}
/* 在原地跳一下：不可以換房 */
async function cannotLeave(page, label) {
  const a = await where(page);
  await page.keyboard.down('Space'); await page.waitForTimeout(350); await page.keyboard.up('Space'); await page.waitForTimeout(900);
  assert.equal((await where(page)).room, a.room, label);
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

/* 跑圖房尾端的三階石台（360→250→140），站上最高階再跳進頂口 */
async function climbRun(page, [x1, x2, x3], hole) {
  await hop(page, x1, 360); await hop(page, x2, 250); await hop(page, x3, 140); await walk(page, hole);
}

test('資料：沒有任何升降籠；Castle.check() 為空；拿掉的代號仍進得到安全的地方', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const all = Object.entries(Castle.zone('pro-01').openings).flatMap(([room, l]) => l.map(o => ({ room, ...o })));
    return { check: Castle.check(), ride: all.filter(o => o.pass === 'ride').map(o => o.room + '.' + o.id), tele: all.filter(o => o.teleport).map(o => o.room + '.' + o.id).sort(),
      vertical: all.filter(o => o.pass === 'hole').map(o => `${o.room}.${o.id}>${o.to}${o.arriveOnly ? '(只能落下)' : ''}`).sort() };
  });
  assert.deepEqual(r.check, []);
  assert.deepEqual(r.ride, []);
  assert.deepEqual(r.tele, []);
  assert.deepEqual(r.vertical, [
    'belfry1.to-court>court', 'belfry2.to-belfry1>clockhall', 'belfry2.to-belfry3>belfry3', 'belfry3.short-belfry>court', 'belfry3.to-belfry2>belfry2(只能落下)',
    'catacomb.to-water2>water2', 'clockhall.to-belfry2>belfry2', 'court-rest.exit>court', 'court-rest.short-water>water3',
    'court.cut-belfry>belfry3(只能落下)', 'court.cut-tower>tower3(只能落下)', 'court.rest>court-rest', 'court.to-belfry>belfry1', 'court.to-tower>tower1', 'court.water>water1',
    'outerwall.to-rampart-west>rampart', 'outerwall.to-rampart>rampart', 'rampart.to-wall-west>outerwall', 'rampart.to-wall>outerwall', /* v96 城牆外壁 */
    'rooftops.to-tower2>tower2', 'tower1.to-court>court', 'tower2.edge-back>rooftops', 'tower2.to-tower3>tower3', 'tower3.short-tower>court', 'tower3.to-tower2>tower2(只能落下)',
    'water1.to-court>court', 'water2.to-water1>catacomb', 'water2.to-water3>water3', 'water3.short-water>court-rest', 'water3.to-water2>water2(只能落下)']);
  for (const [room, at] of [['court', 'cut-water'], ['court', 'belfry'], ['tower2', 'next']]) {
    await enter(page, room, at); await stays(page, `${room}@${at}`);
    assert.equal((await where(page)).y, 470, `${room}@${at} 沒落在地面`);
  }
});

test('築城師：屋脊↔雙鏡間（沒解謎走得回去）→解開掉進望塔→地板口掉回前庭', { timeout: 420000 }, async t => {
  const page = await open(t, 'builder');
  await enter(page, 'rooftops', 'to-tower2');
  await climbRun(page, [2560, 2760, 2660], 2660); await shot(page, 'rooftops-up');
  await jumpOut(page, 'tower2'); await stays(page, 'tower2');
  /* 還沒解謎：石門擋在出口前面，原路掉回屋脊 */
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(4000); await page.keyboard.up('ArrowRight');
  let at = await where(page); assert.equal(at.room, 'tower2'); assert.ok(at.x < 1320, `沒解謎就走到出口了 ${at.x}`);
  await goTo(page, -1, 'rooftops'); await stays(page, 'rooftops');
  at = await where(page); assert.ok([140, 250, 360, 470].includes(at.y), '原路掉回屋脊落在石台或地面 ' + at.y);
  /* 解開以後：往右的地板口掉進望塔 */
  await flags(page, { solved: ['tower2', 'tower2-fight'] });
  await enter(page, 'tower2', 'edge-back');
  await goTo(page, 1, 'tower3'); await stays(page, 'tower3'); await shot(page, 'tower3-landed');
  at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 150) < 110, `落在左邊缺口下 ${at.x}`);
  await walk(page, 150); await cannotLeave(page, '望塔左邊的頂口只能從上面下來');
  /* 拿到月亮鑰匙：地板口打開，掉回前庭 */
  await flags(page, { solved: ['tower3'], keys: ['moon'], short: ['tower'] });
  await enter(page, 'tower3', 'to-roofs');
  await goTo(page, 1, 'court'); await stays(page, 'court'); await shot(page, 'court-from-tower');
  at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 2300) < 110, `落點 ${at.x}`);
  await walk(page, 2300); await cannotLeave(page, '前庭的望塔口只能從上面下來');
});

test('機關師：墓道↔浮箱間（沒解謎走得回去）→解開掉進雙水池→石台上歇腳間→掉回雙水池', { timeout: 420000 }, async t => {
  const page = await open(t, 'mechanic');
  await enter(page, 'catacomb', 'to-water2');
  await climbRun(page, [2710, 2860, 2760], 2760); await shot(page, 'catacomb-up');
  await jumpOut(page, 'water2'); await stays(page, 'water2');
  /* 還沒解謎：出口蓋著鐵柵，站上去、跳一下都不會掉；原路掉回墓道 */
  await walk(page, 1420); await cannotLeave(page, '沒解謎就掉下去了');
  assert.equal((await where(page)).y, 470);
  await goTo(page, -1, 'catacomb'); await stays(page, 'catacomb');
  await flags(page, { solved: ['water2', 'water2-fight'] });
  await enter(page, 'water2', 'to-water1');
  await goTo(page, 1, 'water3'); await stays(page, 'water3');
  let at = await where(page); assert.equal(at.y, 470);
  await walk(page, 95); await cannotLeave(page, '雙水池左邊的頂口只能從上面下來');
  /* 鑰匙前：石台沒伸出來，上面是鐵柵 */
  await flags(page, { solved: ['water3'] });
  await enter(page, 'water3', 'to-water2');
  await walk(page, 1280); await cannotLeave(page, '沒鑰匙就上得去');
  await flags(page, { keys: ['drop'], short: ['water'] });
  await enter(page, 'water3', 'to-water2');
  await walk(page, 1150); await hop(page, 1200, 360); await hop(page, 1400, 250); await hop(page, 1280, 140); await shot(page, 'water3-steps');
  await jumpOut(page, 'court-rest'); await stays(page, 'court-rest');
  assert.equal((await where(page)).y, 470);
  /* 歇腳間還是舊的月光泉畫面時（restBack，由主控改成普通房間）沒有往下的缺口；改好以後這一段自動跟著測 */
  if (await run(page, () => !!ZONES.rooms['court-rest'].spring)) {
    await walk(page, 1120); await goTo(page, -1, 'water3'); await stays(page, 'water3'); await shot(page, 'water3-from-rest');
  }
});

test('鑑定師：前庭石台↔鐘樓；大鐘機房↔雙升降台（沒解謎走得回去）→回聲橋→掉回前庭→歇腳間缺口', { timeout: 420000 }, async t => {
  const page = await open(t, 'appraiser');
  await enter(page, 'court', 'toBridge');
  await walk(page, 300); await walk(page, 100); assert.equal((await where(page)).room, 'court', '走過頂口下方就上去了');
  await walk(page, 420); await hop(page, 330, 360); await hop(page, 200, 250); await hop(page, 190, 140); await shot(page, 'court-belfry-steps');
  await jumpOut(page, 'belfry1'); await stays(page, 'belfry1');
  assert.equal((await where(page)).y, 470);
  await goTo(page, -1, 'court'); await stays(page, 'court');

  await enter(page, 'clockhall', 'to-belfry2');
  await climbRun(page, [2560, 2760, 2660], 2660); await shot(page, 'clockhall-up');
  await jumpOut(page, 'belfry2'); await stays(page, 'belfry2');
  await walk(page, 1440); await cannotLeave(page, '沒解謎就掉下去了');
  assert.equal((await where(page)).y, 470);
  await goTo(page, -1, 'clockhall'); await stays(page, 'clockhall');
  await flags(page, { solved: ['belfry2', 'belfry2-fight'] });
  await enter(page, 'belfry2', 'to-belfry1');
  await goTo(page, 1, 'belfry3'); await stays(page, 'belfry3');
  let at = await where(page); assert.equal(at.y, 470);
  await flags(page, { solved: ['belfry3'], keys: ['bell'], short: ['belfry'] });
  await enter(page, 'belfry3', 'to-clock');
  await goTo(page, 1, 'court'); await stays(page, 'court'); await shot(page, 'court-from-belfry');
  at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 820) < 110, `落點 ${at.x}`);
  await walk(page, 820); await cannotLeave(page, '前庭的回聲橋口只能從上面下來');
  /* 歇腳口是跟引水口一樣的井：走過去、走回來都不會掉，跳起來才落進去 */
  await walk(page, 1900); await walk(page, 1620);
  assert.deepEqual([(await where(page)).room, (await where(page)).y], ['court', 470], '走路經過歇腳口不會掉下去');
  await walk(page, 1685);
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.hero.x > 1745, null, { polling: 'raf', timeout: 5000 });
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => battleScene?.quest?.key === 'court-rest', null, { timeout: 8000 });
  await page.keyboard.up('Space'); await settled(page, 'court-rest'); await stays(page, 'court-rest'); await shot(page, 'court-rest-jumped');
});
