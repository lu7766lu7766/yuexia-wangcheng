/* v93 工包 1「城門」：逐對用真按鍵從房間入口走。截圖目錄用 V93_SHOTS 指定 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const SHOTS = process.env.V93_SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, { job = 'builder', mobile = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: mobile, isMobile: mobile });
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
  page.ctx = context;
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero, q = s.quest; return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), phase: q.phase }; });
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
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 25000 })
    .catch(async () => { throw new Error(`走不到 ${x}：${JSON.stringify(await where(page))} ${await run(page, () => $('tutorialMsg').textContent)}`); });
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
async function jumpOut(page, room) {
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 8000 });
  await page.keyboard.up('Space'); await settled(page, room); await quiet(page);
}
async function walkOut(page, dir, room) {
  await page.keyboard.down(key(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, room, { timeout: 25000 });
  await page.keyboard.up(key(dir)); await settled(page, room); await quiet(page);
}
/* 按上（互動、走門） */
async function up(page) { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); }
/* 進房或到站後站 1 秒不動：不可自己換房、不可掉下去 */
async function stays(page, label = '') {
  const a = await where(page); await page.waitForTimeout(1000); const b = await where(page);
  assert.equal(b.room, a.room, label + ' 自己換房了'); assert.ok(Math.abs(b.y - a.y) < 6, `${label} 掉下去了 ${a.y}→${b.y}`);
}
/* 站上升降籠等它帶走：walk 到中心後什麼都不按 */
async function ride(page, x, to) {
  await walk(page, x);
  await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 12000 });
  await settled(page, to); await quiet(page);
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const solve = (page, flags) => run(page, f => { const w = zoneWorld('pro-01'); for (const x of f) if (!w.solved.includes(x)) w.solved.push(x); save(true); }, flags);
const world = page => run(page, () => { const w = zoneWorld('pro-01'); return { solved: [...w.solved], keys: [...w.keys], short: [...w.short] }; });
const tip = page => run(page, () => $('tutorialMsg').textContent);

test('格子與門：Castle.check() 為空；城門只剩大門、守衛大門這幾扇門；不新增 teleport', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const doors = [], things = [], zone = Castle.zone('pro-01');
    for (const [room, list] of Object.entries(zone.openings)) for (const o of list) if (o.kind === 'door') doors.push(room + '.' + o.id);
    for (const room of Object.keys(zone.openings)) for (const d of ZONES.rooms[room]?.things || []) if ((CITY_THINGS[room]?.[d.id]?.type || d.type) === 'door' && !Castle.isEdgeReplacedDoor(room, d.id)) things.push(room + '.' + d.id);
    return { check: Castle.check(), doors: doors.sort(), things: things.sort(), tele: Object.entries(zone.openings).flatMap(([k, l]) => l.filter(o => o.teleport).map(o => k + '.' + o.id)).sort() };
  });
  assert.deepEqual(r.check, []);
  assert.deepEqual(r.doors, ['court.gate', 'court.to-square', 'engine3.to-square', 'square.exit']);
  /* square.back 是守衛廳的進出位置；engine3.next 是守衛大門 */
  assert.deepEqual(r.things, ['engine3.next', 'square.back']);
  assert.deepEqual(r.tele, ['belfry1.to-court', 'court.to-belfry', 'court.to-square', 'square.exit']);
});

test('第 1 對 前庭↔鐘樓：走過籠子不會搭走，停在上面才上去；鐘樓停一停再走回籠子下來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enter(page, 'court', 'toBridge');
  await walk(page, 300); await walk(page, 100); assert.equal((await where(page)).room, 'court', '走過籠子就被帶走了');
  await ride(page, 190, 'belfry1');
  let at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 100) < 40, '' + at.x);
  await stays(page, 'belfry1');
  await walk(page, 260); await ride(page, 100, 'court');
  at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 190) < 40, '' + at.x);
  await stays(page, 'court');
});

for (const job of JOBS) test(`第 2 對 前庭↔城樓（${job}，1 級沒裝備）：三階石台跳進頂口，回頭從地板缺口下來`, { timeout: 240000 }, async t => {
  const page = await open(t, { job });
  await enter(page, 'court', 'toBridge');
  await walk(page, 1150); await hop(page, 1240, 360); await walk(page, 1310); await hop(page, 1380, 250); await hop(page, 1325, 140);
  await shot(page, `p2-${job}-before`);
  await jumpOut(page, 'tower1');
  let at = await where(page); assert.equal(at.y, 470); assert.ok(at.x > 195 - 10, `落在缺口旁 ${at.x}`); await stays(page, 'tower1');
  await walkOut(page, -1, 'court');
  at = await where(page); assert.ok([140, 250, 360, 470].includes(at.y), '落點 ' + at.y); await stays(page, 'court');
});

test('第 3 對 前庭↔水道：蓋著跳不下去；掀開後走過和從高台走下都不會掉，從地面跳起才落井；水道三階跳回來', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, ['bridge']);
  await enter(page, 'court', 'toBridge');
  await walk(page, 545);
  await page.keyboard.down('Space'); await page.waitForTimeout(300); await page.keyboard.up('Space'); await page.waitForTimeout(900);
  let at = await where(page); assert.equal(at.room, 'court', '井蓋蓋著就掉下去了'); assert.equal(at.y, 470);
  await up(page); await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('well-open'));
  await shot(page, 'p3-well-open');
  await walk(page, 700); await walk(page, 400); await walk(page, 545); await page.waitForTimeout(700);
  at = await where(page); assert.equal(at.room, 'court', '走過井口就掉下去了'); assert.equal(at.y, 470);
  await walk(page, 545);
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.quest.key === 'water1', null, { timeout: 8000 }); await page.keyboard.up('Space');
  await settled(page, 'water1'); await quiet(page); await shot(page, 'p3-water-landed');
  await stays(page, 'water1');
  await walk(page, 400); await walk(page, 320); await hop(page, 200, 360); await hop(page, 170, 250); await hop(page, 270, 140);
  await shot(page, 'p3-water-before');
  await jumpOut(page, 'court');
  at = await where(page); assert.equal(at.y, 470); assert.ok(at.x < 470 || at.x > 620, `落在井旁 ${at.x}`); await stays(page, 'court');
  /* 鐘樓捷徑的石台伸出來以後：從石台往右走下來，落在井蓋上方也不掉 */
  await run(page, () => { zoneWorld('pro-01').short.push('belfry'); zoneWorld('pro-01').solved.push('cut-belfry'); save(true); });
  await enter(page, 'court', 'toBridge');
  await walk(page, 300); await hop(page, 440, 360);
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom > 460, null, { timeout: 8000 }); await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(700);
  at = await where(page); assert.equal(at.room, 'court', '從高台走下來掉進井裡了'); assert.equal(at.y, 470);
});

test('第 3 對回歸 水道一向上頂口：輕點跳錯開幀相位 3 次皆回前庭；第 2 階滿跳不誤觸', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solve(page, ['bridge', 'well-open']);
  for (const delay of [0, 7, 13]) {
    await enter(page, 'water1', 'to-court');
    await walk(page, 320); await hop(page, 200, 360); await hop(page, 170, 250); await hop(page, 270, 140);
    await walk(page, 285);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
    if (delay) await page.waitForTimeout(delay);
    await page.keyboard.down('Space'); await page.waitForTimeout(60); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene?.quest?.key === 'court', null, { timeout: 8000 })
      .catch(async () => { throw new Error(`delay=${delay}ms 輕點跳沒回前庭：${JSON.stringify(await where(page))}`); });
    await settled(page, 'court'); await quiet(page);
    const at = await where(page);
    assert.equal(at.y, 470, `delay=${delay}ms 沒落回前庭地面`);
    await stays(page, `water1-tap-${delay}`);
  }
  await enter(page, 'water1', 'to-court');
  await walk(page, 320); await hop(page, 200, 360); await hop(page, 170, 250); await walk(page, 225);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('Space'); await page.waitForTimeout(450); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
  await page.waitForTimeout(400);
  assert.equal((await where(page)).room, 'water1', '站在第 2 階滿跳不可誤觸頂口');
});

test('P1-3 撞頂同幀死亡：復活回入口後不可殘留 upHit 誤換至上房', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall');
  await run(page, () => {
    const s = battleScene, q = s.quest;
    const hole = q.passage.holes.find(h => h.up && !h.cage);
    q.place(1255, 145); s.invulnUntil = 0; s.hp = 1;
    window.__p13 = { sawLatch: false, sawDead: false, sawLost: false, edgeEvents: [] };
    const eg = Zones.edgeGo;
    Zones.edgeGo = function (r, k, ...rest) {
      window.__p13.edgeEvents.push([r.key, k, s.hero.x, s.hero.body.bottom, s.dead]);
      return eg.call(this, r, k, ...rest);
    };
    const lost = q.lost;
    q.lost = function (...a) {
      lost.call(this, ...a);
      window.__p13.sawLost = true;
    };
    const on = () => {
      if (!hole.upHit) return;
      s.physics.world.off('worldstep', on);
      window.__p13.sawLatch = true;
      window.__p13.latchFrame = s.game.loop.frame;
      const letter = s.makeBolt(s.hero.body.center.x, s.hero.body.center.y, false, -1);
      s.physics.add.existing(letter); s.letters.add(letter);
      letter.body.setAllowGravity(false); s.boltBody(letter, 48, 48);
      const col = s.physics.world.colliders.getActive().find(c => c.object1 === s.hero && c.object2 === s.letters);
      if (col) col.collideCallback(s.hero, letter);
      window.__p13.deadFrame = s.game.loop.frame;
      window.__p13.sawDead = !!s.dead;
    };
    s.physics.world.on('worldstep', on);
  });
  await page.waitForTimeout(200);
  await page.keyboard.down('Space'); await page.waitForTimeout(150); await page.keyboard.up('Space');
  await page.waitForFunction(() => window.__p13.sawLost && !battleScene.dead, null, { timeout: 10000 });
  await page.waitForTimeout(900);
  const res = await run(page, () => ({
    ...window.__p13,
    room: battleScene.quest.key,
    x: Math.round(battleScene.hero.x),
    y: Math.round(battleScene.hero.body.bottom),
    holeUpHit: battleScene.quest.passage.holes.find(h => h.up && !h.cage)?.upHit || 0,
  }));
  assert.equal(res.sawLatch, true, '應先觸發撞頂鎖存 upHit');
  assert.equal(res.sawDead, true, '應在鎖存後同幀觸發死亡');
  assert.equal(res.deadFrame, res.latchFrame, '死亡與撞頂鎖存須在同一畫面幀');
  assert.equal(res.room, 'trunk-east', '復活回入口後不可誤換房至 trunk-upper');
  assert.equal(res.y, 470, '復活後應站在入口地面');
  assert.equal(res.holeUpHit, 0, '復活後 upHit 必須為 0');
  assert.deepEqual(res.edgeEvents, [], '復活後不可呼叫 edgeGo');
});

test('第 4 對 前庭↔水道三捷徑：沒鑰匙鐵柵擋著；拿到鑰匙搭籠回前庭，回頭也通', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'court', 'short-belfry');
  await walk(page, 1760); await page.waitForTimeout(1200);
  assert.equal((await where(page)).room, 'court', '沒鑰匙就搭走了');
  assert.match(await tip(page), /水滴/);
  await shot(page, 'p4-shut');
  await solve(page, ['water3']);
  await enter(page, 'water3', 'to-water2');
  await walk(page, 1000); await up(page); await page.waitForFunction(() => zoneWorld('pro-01').short.includes('water'));
  assert.match(await tip(page), /前庭多了一條路/);
  await ride(page, 1110, 'court');
  let at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 1760) < 40, '' + at.x); await stays(page, 'court');
  assert.ok((await world(page)).solved.includes('cut-water'), '打通沒有記下來');
  await shot(page, 'p4-open');
  await walk(page, 1600); await ride(page, 1760, 'water3');
  at = await where(page); assert.equal(at.y, 470); await stays(page, 'water3');
});

test('第 5 對 前庭↔城樓三捷徑：配重台收在上面；回前庭演一次放下來，搭上去、回得來', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'court', 'toBridge');
  await walk(page, 1970); await page.waitForTimeout(1200);
  assert.equal((await where(page)).room, 'court'); assert.match(await tip(page), /月亮/);
  await shot(page, 'p5-shut');
  await run(page, () => { const w = zoneWorld('pro-01'); w.keys.push('moon'); w.short.push('tower'); w.solved.push('tower3'); save(true); });
  await enter(page, 'court', 'toBridge');
  await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('cut-tower'), null, { timeout: 8000 });
  await page.waitForFunction(() => /配重台/.test($('tutorialMsg').textContent), null, { timeout: 8000 });
  await page.waitForTimeout(1400);
  await ride(page, 1970, 'tower3');
  let at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 1110) < 40, '' + at.x); await stays(page, 'tower3');
  await walk(page, 940 + 40); await ride(page, 1110, 'court');
  at = await where(page); assert.equal(at.y, 470); assert.ok(Math.abs(at.x - 1970) < 40, '' + at.x); await stays(page, 'court');
  await shot(page, 'p5-open');
  /* 第二次進前庭不再演 */
  await enter(page, 'court', 'toBridge'); await page.waitForTimeout(1500);
  assert.doesNotMatch(await tip(page), /配重台/);
});

test('第 6 對 前庭↔鐘樓三捷徑：沒鑰匙沒有石台；放下後兩階跳上鐘索台，回得來', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'court', 'toBridge');
  assert.deepEqual(await run(page, () => battleScene.quest.passage.steps.filter(s => s.def.x1 < 700).map(s => s.zone.body.enable)), [false, false], '沒鑰匙就有石台');
  await walk(page, 630); await page.keyboard.down('Space'); await page.waitForTimeout(300); await page.keyboard.up('Space'); await page.waitForTimeout(900);
  assert.equal((await where(page)).room, 'court');
  await shot(page, 'p6-shut');
  await run(page, () => { const w = zoneWorld('pro-01'); w.keys.push('bell'); w.short.push('belfry'); save(true); });
  await enter(page, 'court', 'toBridge');
  await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('cut-belfry'), null, { timeout: 8000 });
  await page.waitForTimeout(1600);
  await walk(page, 300); await hop(page, 430, 360); await walk(page, 455);
  await shot(page, 'p6-open');
  await page.keyboard.down('Space'); await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x >= 626, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.quest.key === 'belfry3', null, { timeout: 12000 });
  await settled(page, 'belfry3'); await quiet(page);
  let at = await where(page); assert.equal(at.y, 295); await stays(page, 'belfry3');
  await walk(page, 860); await walk(page, 960);
  await page.waitForFunction(() => battleScene?.quest?.key === 'court', null, { timeout: 12000 });
  await settled(page, 'court'); await quiet(page);
  at = await where(page); assert.equal(at.y, 255); assert.ok(Math.abs(at.x - 630) < 40, '' + at.x); await stays(page, 'court');
});

test('第 7 對 前庭↔機房：大門時期左出口回大門前；解完後側廊鐵柵打開、左右互通', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, ['bridge', 'gate']);
  /* 大門（獸印已亮）按上走進機房：前庭現在有兩個通往機房的開口，大門要走自己那一個 */
  await enter(page, 'court', 'toBridge');
  await run(page, () => battleScene.quest.completeRoute('court-arch'));
  await walk(page, 965); await up(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'engine1', null, { timeout: 15000 });
  await settled(page, 'engine1'); await quiet(page);
  await walkOut(page, -1, 'court');
  let at = await where(page); assert.ok(Math.abs(at.x - 965) < 110, `回到大門前 ${at.x}`); await stays(page, 'court');
  await enter(page, 'court', 'cut-tower');
  await walk(page, 2440);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight');
  assert.equal((await where(page)).room, 'court', '沒解完就走進側廊了'); assert.match(await tip(page), /鐵柵/);
  await shot(page, 'p7-shut');
  await solve(page, ['engine3']);
  await enter(page, 'court', 'cut-tower');
  await walk(page, 2420); await shot(page, 'p7-open');
  await walkOut(page, 1, 'engine1');
  at = await where(page); assert.equal(at.y, 470); assert.ok(at.x < 200, '' + at.x); await stays(page, 'engine1');
  await walkOut(page, -1, 'court');
  at = await where(page); assert.equal(at.y, 470); assert.ok(at.x > 2300, `從側廊出來 ${at.x}`); await stays(page, 'court');
});

test('第 8、9 對：總樞間的守衛大門要解完才開；前庭大門直通守衛廳並回得來', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, ['bridge', 'gate']);
  await enter(page, 'engine3', 'to-engine2');
  await walk(page, 980); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.equal((await where(page)).room, 'engine3', '石門沒開就過去了');
  await solve(page, ['engine3']);
  await enter(page, 'engine3', 'to-engine2');
  await walk(page, 1130); await up(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'square', null, { timeout: 15000 });
  await settled(page, 'square'); await stays(page, 'square');
  await enter(page, 'court', 'toBridge');
  await walk(page, 965); await up(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'square', null, { timeout: 15000 });
  await settled(page, 'square'); await stays(page, 'square');
  await walk(page, 90); await up(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'court', null, { timeout: 15000 });
  await settled(page, 'court'); await quiet(page);
  const at = await where(page); assert.ok(Math.abs(at.x - 965) < 110, '' + at.x); await stays(page, 'court');
});

test('第 10 對 守衛廳↔信使大廳：沒點亮走不過；點亮後互通；大廳沒開放時擋住並說原因', { timeout: 240000 }, async t => {
  const page = await open(t);
  await solve(page, ['engine3']);
  await enter(page, 'square', 'back');
  await walk(page, 1080); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.equal((await where(page)).room, 'square');
  await run(page, () => { S.lit.push('pro-01'); save(true); });
  await enter(page, 'square', 'back'); await walk(page, 1080); await walkOut(page, 1, 'hall-1'); await stays(page, 'hall-1');
  await walkOut(page, -1, 'square'); await stays(page, 'square');
  const zone = await run(page, () => Castle.zoneOf('hall-1'));
  await run(page, z => { Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones).filter(k => k !== z) }, columns: Gates.data.columns }; Gates.partial = null; Gates.entered?.clear(); Gates.last = Date.now(); }, zone);
  const why = await run(page, z => Castle.gateStatus(z), zone);
  if (!why.open) {
    await enter(page, 'square', 'back'); await walk(page, 1080);
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowRight');
    assert.equal((await where(page)).room, 'square', '沒開放還走得過去'); assert.ok((await tip(page)).includes(why.reason.slice(0, 4)), await tip(page));
  } else t.diagnostic(zone + ' 這一區關不掉（預設開放）');
});

test('舊代號：拿掉的門與捷徑代號讀進來都站在地上，1 秒內不換房', { timeout: 420000 }, async t => {
  const page = await open(t);
  const cases = { court: ['toBridge', 'tower', 'belfry', 'water', 'toEngine', 'cut-water', 'cut-tower', 'cut-belfry', 'to-belfry', 'to-tower', 'gate', 'side-engine'], tower1: ['back', 'to-court'], tower3: ['home', 'short-tower'], water1: ['back', 'to-court'], water3: ['home', 'short-water'], belfry1: ['back', 'to-court'], belfry3: ['home', 'short-belfry'], engine1: ['back', 'to-court'] };
  for (const unlocked of [false, true]) {
    if (unlocked) await run(page, () => { const w = zoneWorld('pro-01'); w.solved.push('bridge', 'gate', 'well-open', 'engine3', 'cut-water', 'cut-tower', 'cut-belfry'); w.keys.push('drop', 'moon', 'bell'); w.short.push('water', 'tower', 'belfry'); save(true); });
    for (const [room, ids] of Object.entries(cases)) for (const id of ids) {
      await enter(page, room, id);
      await stays(page, `${room}@${id}${unlocked ? '（全開）' : ''}`);
      const at = await where(page);
      const holes = await run(page, () => battleScene.quest.passage.holes.filter(h => h.op.pass === 'hole' && h.op.dir === 'down').map(h => [h.x0, h.x1, h.y]));
      for (const [x0, x1, y] of holes) assert.ok(!(at.x > x0 && at.x < x1 && Math.abs(at.y - y) < 8), `${room}@${id} 站在缺口上 ${at.x},${at.y}`);
    }
  }
});

test('手機 844×390 觸控：前庭三階石台上城樓、走回缺口下來；水道三階回得去', { timeout: 240000 }, async t => {
  const page = await open(t, { mobile: true });
  await solve(page, ['bridge']);
  await enter(page, 'court', 'toBridge');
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
  const go = async x => { const from = (await where(page)).x, d = Math.sign(x - from); if (Math.abs(x - from) < 14) return; await stick(d); await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -8, [x, d], { polling: 'raf', timeout: 25000 }); await stick(0); await page.waitForTimeout(80); };
  const leap = async (x, top) => {
    const from = (await where(page)).x, d = Math.abs(from - x) < 20 ? 0 : Math.sign(x - from);
    await hold(true); if (d) { await stick(d); await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -8, [x, d], { polling: 'raf' }); await stick(0); }
    await page.waitForTimeout(250); await hold(false);
    await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 })
      .catch(async () => { throw new Error(`手機跳不上 (${x},${top})：${JSON.stringify(await where(page))}`); });
  };
  const out = async room => { await hold(true); await page.waitForFunction(k => battleScene.quest.key === k, room, { polling: 'raf', timeout: 8000 })
    .catch(async () => { throw new Error(`手機跳不出去（→${room}）：${JSON.stringify(await where(page))}`); }); await hold(false); await settled(page, room); await quiet(page); };
  await go(1150); await leap(1240, 360); await go(1310); await leap(1380, 250); await leap(1325, 140);
  await go(1325); await shot(page, 'p2-mobile-before');
  await out('tower1'); await shot(page, 'p2-mobile-landed');
  await stick(-1); await page.waitForFunction(() => battleScene?.quest?.key === 'court', null, { timeout: 10000 }); await stick(0);
  await settled(page, 'court'); await quiet(page);
  await enter(page, 'water1', 'to-court');
  await go(320); await leap(200, 360); await leap(170, 250); await leap(270, 140);
  await shot(page, 'p3-mobile-before');
  await out('court'); await shot(page, 'p3-mobile-landed');
  assert.equal((await where(page)).y, 470);
});

test('西翼豎井：城門沒打通時，左上高台照樣走得進分揀室；地面出口擋住並說原因', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-west', 'to-hall');
  assert.equal(await run(page, () => zoneEngineDone()), false);
  await walk(page, 60); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowLeft');
  assert.equal((await where(page)).room, 'trunk-west', '城門沒打通就走進守衛廳了');
  const why = await run(page, () => Passage.why(battleScene.quest, Castle.openings('trunk-west').find(o => o.id === 'to-square')));
  assert.match(why, /城門那邊打通/);
  await page.waitForFunction(() => /城門那邊打通/.test($('tutorialMsg').textContent), null, { timeout: 5000 });
  await shot(page, 'west-ground-shut');
  await walk(page, 420); await hop(page, 420, 360); await walk(page, 370); await hop(page, 220, 256);
  await shot(page, 'west-upper-open');
  await walkOut(page, -1, 'sort-1'); await stays(page, 'sort-1');
});
