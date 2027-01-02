/* v84 主幹、雲渡口、城門開口：每個開口雙向走一次、三職從渡口走遍再走回來、老師只開一區、變身與二段跳跳不過、舊存檔落點、捷徑與存讀檔 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { installBot, RAMPART, CATACOMB, ROOFTOPS, CLOCKHALL, SIDE } = require('./lib/run-city-bot.cjs');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
/* 城門整區解完、三把鑰匙、三條捷徑都開 */
const SOLVED = ['wall-winch', 'bridge', 'water1', 'water2', 'water2-fight', 'water3', 'tower1', 'tower2', 'tower2-fight', 'tower3', 'belfry1', 'belfry2', 'belfry2-fight', 'belfry3', 'gate',
  'engine1', 'engine2-chain', 'engine2', 'engine2-fight', 'engine3-lock', 'engine3', 'well-open', 'cut-water', 'cut-tower', 'cut-belfry'];

async function open(t, { job = 'builder', start = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  if (start) {
    await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(job); startGame(); }, job);
    await inRoom(page, 'trunk-hall');
    await page.evaluate(() => Gates.entered.add(S.cls + '/ch1-boss')); /* v90 第 1 章的小主幹：老師開了任一欄才進得去 */
  }
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => { const q = battleScene?.quest; return q && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !q.passage?.riding && !enteringExplore; }, key, { timeout: 30000 });
const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero; return { room: s.quest?.key || s.quest?.id, x: Math.round(h.x), y: Math.round(h.body.bottom), phase: s.quest?.phase }; });
const openAll = page => run(page, solved => {
  const w = zoneWorld('pro-01');
  w.solved = [...solved]; w.keys = ['drop', 'moon', 'bell']; w.short = ['water', 'tower', 'belfry']; save(true);
}, SOLVED);
async function jump(page, room, at = '') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await inRoom(page, room);
  await page.waitForFunction(() => !battleScene.quest.phase || ['explore', 'puzzle'].includes(battleScene.quest.phase), null, { timeout: 30000 }); /* 沒解開的房間是 puzzle */
}
const put = (page, x, y) => run(page, ([x, y]) => { const s = battleScene; s.invulnUntil = 1e12; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, [x, y]);
const press = async (page, key, ms = 90) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };

/* 機器忙時放鍵慢，人會滑過籠子：還在原房、沒被載走才點回來 */
async function settle(page, x) {
  const look = () => run(page, () => battleScene?.quest && battleScene.hero?.body && !battleScene.quest.busy && !battleScene.quest.passage?.riding ? [battleScene.quest.key || battleScene.quest.id, battleScene.hero.x] : null);
  const first = await look(); if (!first) return;
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(i ? 700 : 300);
    const now = await look();
    if (!now || now[0] !== first[0] || Math.abs(now[1] - x) <= 30) break;
    await press(page, now[1] < x ? 'ArrowRight' : 'ArrowLeft', 40);
  }
}
/* v93 通路：踩上升降籠或渡船；頂口往上跳；地板缺口走過去落下 */
async function passThrough(page, op) {
  const info = await run(page, id => {
    const q = battleScene.quest, o = Castle.openings(q.key).find(x => x.id === id), w = o.w || 150, x0 = o.x - w / 2, x1 = o.x + w / 2;
    const step = [...q.passage.steps, ...battleScene.ledges.filter(p => !p.lift).map(def => ({ def }))].filter(s => s.def.x2 > x0 && s.def.x1 < x1).sort((a, b) => a.def.top - b.def.top)[0]; /* 房間自己的石台也算（v96 城外棧道） */
    return { x: o.x, y: Number.isFinite(o.y) ? o.y : 470, x0, x1, land: o.land, width: q.data.width || 1170, step: step && { x1: step.def.x1, x2: step.def.x2, top: step.def.top } };
  }, op.id);
  if (op.pass === 'flight') {
    const up = op.dir === 'up', form = [].concat(await run(page, id => Castle.openings(battleScene.quest.key).find(x => x.id === id)?.ability, op.id))[0];
    const fName = { bat: '蝙蝠', mist: '霧' }[form] || '蝙蝠';
    await run(page, async ([k, fn]) => { grantAbility(k, 'test'); await battleScene.loadFormArt(k); const s = battleScene; s.mana = 200; s.transformCdUntilByForm = {}; }, [form, fName]);
    await put(page, info.x, 470); await page.waitForTimeout(200);
    await run(page, fn => { battleScene.transform(fn); }, fName);
    await page.waitForFunction(fn => battleScene.form === fn, fName, { timeout: 5000 });
    await page.keyboard.down(up ? 'Space' : 'ArrowDown');
    try { await inRoom(page, op.to); } finally { await page.keyboard.up(up ? 'Space' : 'ArrowDown'); }
    return;
  }
  if (op.pass === 'hole' && op.dir === 'down') { /* v95 有地板蓋的缺口：先扳旁邊的開關 */
    const hatch = await run(page, id => { const q = battleScene.quest, o = Castle.openings(q.key).find(x => x.id === id); return Passage.why(q, o) ? q.things.find(t => t.def.type === 'run-winch')?.x ?? null : null; }, op.id);
    if (hatch !== null) {
      await put(page, hatch, 470); await page.waitForTimeout(350); await press(page, 'ArrowUp');
      await page.waitForFunction(id => !Passage.why(battleScene.quest, Castle.openings(battleScene.quest.key).find(x => x.id === id)), op.id, { timeout: 8000 });
    }
  }
  const well = await openWell(page, op.id);
  if (well !== null) { await put(page, well - 110, 470); await page.waitForTimeout(350); await hopIn(page, well, op.to); return; }
  if (op.pass === 'hole' && op.dir === 'up') {
    assert.ok(info.step, '頂口下面要有台面');
    await page.waitForFunction(() => battleScene.quest.passage.steps.every(s => !s.on || s.zone.body.enable));
    await put(page, Math.max(info.step.x1 + 30, Math.min(info.step.x2 - 30, info.x)), info.step.top); await page.waitForTimeout(350);
    await page.keyboard.down('Space');
    try { await inRoom(page, op.to); } finally { await page.keyboard.up('Space'); }
    return;
  }
  if (op.id === 'water') { /* v93 井口：走過去不會掉，站到井上原地跳 */
    await put(page, info.x, info.y); await page.waitForTimeout(350);
    await press(page, 'Space', 200); await inRoom(page, op.to);
    return;
  }
  /* 從同一高度的安全落點走向開口，避免試裂口房缺口時先踩到東翼升降籠；高處的升降籠要從撐得住人的那一側走 */
  const fallbackX = info.x1 + 100 < info.width - 40 ? info.x1 + 80 : info.x0 - 80;
  const start = info.land?.[1] === info.y ? info.land[0]
    : info.y < 470 ? await run(page, ([x0, x1, y]) => Passage.supported(battleScene.quest, x0 - 30, y) ? x0 - 30 : x1 + 10, [info.x0, info.x1, info.y]) : fallbackX;
  const fromRight = start > info.x, way = fromRight ? 'ArrowLeft' : 'ArrowRight';
  await put(page, start, info.y); await page.waitForTimeout(350);
  await page.keyboard.down(way);
  try {
    if (op.pass === 'ride' || op.pass === 'boat') await page.waitForFunction(([x, d]) => battleScene.quest.passage?.riding || battleScene.quest.passage?.sailing || (battleScene.hero.x - x) * d >= -20, [info.x, fromRight ? -1 : 1], { polling: 'raf', timeout: 10000 });
    else await inRoom(page, op.to);
  } finally { await page.keyboard.up(way); }
  if (op.pass === 'boat') await press(page, 'ArrowUp'); /* v94 船按上才走 */
  if (op.pass === 'ride') await settle(page, info.x);
  await inRoom(page, op.to);
}
/* v97 常開的井（歇腳口、回信室捷徑）：走路經過不會掉，從旁邊起跳才落得進去。回傳井口 x；不是這種井回傳 null */
const openWell = (page, id) => run(page, id => { const t = battleScene.quest.things?.find(t => t.def.type === 'well' && t.def.op === id && t.def.open); return t ? t.def.x : null; }, id);
async function hopIn(page, x, to) {
  const d = Math.sign(x - (await where(page)).x) || 1, arrow = d > 0 ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(arrow); await page.keyboard.down('Space');
  try {
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -20, [x, d], { polling: 'raf', timeout: 5000 });
    await page.keyboard.up(arrow);
    await inRoom(page, to);
  } finally { await page.keyboard.up(arrow); await page.keyboard.up('Space'); }
}
/* 照遊戲裡的操作走一個開口：左右邊緣按方向鍵走出去；缺口跳上去或落下、升降籠踩上去；井口按上掀蓋再跳；門、梯子、舊升降台站到跟前按上 */
async function take(page, from, op) {
  await jump(page, from);
  const vertical = op.dir === 'up' || op.dir === 'down';
  /* v92 前庭大門還要點亮獸印：先明確給狼、真的鑽過矮拱 */
  if (from === 'court' && op.id === 'gate') {
    await run(page, async () => { S.relics = { ...S.relics, wolf: true }; await battleScene.loadFormArt('wolf'); });
    await put(page, 815, 470); await page.waitForTimeout(250);
    await run(page, () => { const s = battleScene; s.face = 1; s.mana = 100; s.transform('狼'); });
    await page.waitForFunction(() => battleScene.quest.routeDone('court-arch') && battleScene.form === '人', null, { timeout: 15000 });
  }
  /* v92 其他區的能力障礙：真的做動作由 ability-* 測試走，這裡只看開口通不通 */
  else if (!['sort-6', 'reply-6'].includes(from)) await run(page, id => { const q = battleScene.quest, op = Castle.openings(q.key || q.id).find(o => o.id === id); const need = q.needOf?.(op); if (need) q.completeRoute(need); }, op.id);
  /* v92 分揀室高台的缺口：先明確給蝠、真的飛到羽翼記號再變回人（v95 高台搬到左邊：先直直往上飛過通風口的高度，再放開往左，免得被吸進密室） */
  if (from === 'sort-6' && op.id === 'to-7') {
    await run(page, async () => { grantAbility('bat', 'test'); await battleScene.loadFormArt('bat'); });
    await put(page, 600, 470); await page.waitForTimeout(250);
    await run(page, () => { const s = battleScene; s.mana = 100; s.transform('蝙蝠'); });
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => battleScene.hero.body.bottom < 180, null, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowUp');
    await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.quest.routeDone('sort-flight') && battleScene.hero.x < 340, null, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowLeft');
    assert.equal((await where(page)).room, 'sort-6', '飛過去的路上沒有誤入通風口');
    await press(page, 'Digit2');
    await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  }
  /* v92 回信室落台的門：先明確給二段跳、真的二段跳踩上落台 */
  if (from === 'reply-6' && op.id === 'to-reply7') {
    await run(page, () => { grantAbility('airJump', 'test'); });
    await put(page, 420, 470); await page.waitForTimeout(350);
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && battleScene.hero.body.bottom < 400, null, { polling: 'raf' });
    await page.keyboard.up('Space'); await page.waitForTimeout(30); await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.hero.x < 280, null, { polling: 'raf' }); await page.keyboard.up('ArrowLeft');
    await page.waitForFunction(() => battleScene.airJumped && battleScene.hero.body.velocity.y >= 0 || battleScene.hero.body.blocked.down, null, { polling: 'raf' }); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.quest.routeDone('reply-boots') && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  }
  const pass = await run(page, id => { const q = battleScene.quest, o = q.key && Castle.openings(q.key).find(x => x.id === id); return Passage.isPass(o) ? { id, pass: o.pass, dir: o.dir, to: o.to } : null; }, op.id);
  if (pass) { await passThrough(page, pass); await page.waitForTimeout(350); return where(page); }
  const spot = await run(page, id => {
    const q = battleScene.quest, op = Castle.openings(q.key || q.id).find(o => o.id === id);
    /* 守衛房（守衛廳、大廳守衛房）沒有 things：門是出口，守衛廳另有一扇通大廳 */
    if (!q.thing) return op.kind === 'door' ? { x: op.id === 'to-hall' ? q.hallDoor.x : q.data.exit, y: GROUND_Y, type: 'door' } : null;
    if (op.kind !== 'door' && op.dir !== 'up' && op.dir !== 'down') return null;
    /* 開口代號跟機關名字不同的：主幹的大廳大門、大廳的捷徑信櫃、分揀室的大門與第 8 房廢信堆、主幹的回信室大門 */
    const named = { 'to-hall1': 'door-pro-02', 'short-hall': 'shelf', 'to-sort1': 'door-pro-04', 'short-sort': 'pile', 'to-reply1': 'door-pro-05' }[op.id];
    const t = named && q.thing(named)?.use ? q.thing(named) : q.thing(op.id)?.use ? q.thing(op.id) : q.things.find(t => t.use && (t.def.op?.id === op.id || (typeof t.def.to === 'function' ? t.def.to() : t.def.to) === op.to));
    return t ? { x: t.x, y: t.base, type: t.def.type, id: t.id } : { missing: true };
  }, op.id);
  assert.ok(!spot?.missing, from + '.' + op.id + '：畫面上沒有可以按的東西');
  if (!spot) {
    const right = op.dir === 'right', y = op.y ?? 470, width = await run(page, () => battleScene.quest.data.width || 1170);
    await put(page, from === 'reply-8' && op.id === 'to-reply7' ? 200 : right ? width - 90 : 90, y);
    await page.waitForTimeout(from === 'reply-8' && op.id === 'to-reply7' ? 40 : 250);
    const arrow = right ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(arrow);
    if (op.id === 'to-secret') { if (from === 'map-6') await page.keyboard.down('Digit1'); else await press(page, 'Digit3'); } /* 裂牆用狼撞、空管變霧 */
    try { await inRoom(page, op.to); } finally { if (op.id === 'to-secret' && from === 'map-6') await page.keyboard.up('Digit1'); await page.keyboard.up(arrow); }
  } else {
    assert.ok(vertical || op.kind === 'door', from + '.' + op.id);
    await put(page, spot.x, spot.y); await page.waitForTimeout(350);
    await press(page, op.id === 'to-f10' ? 'Digit3' : 'ArrowUp'); /* 懸門畫廊的細裂縫：變成霧就飄進去 */
    if (spot.type === 'sort-vent') { /* 通風口跳不上去：變蝠飛上去 */
      await press(page, 'Digit2');
      await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 5000 });
      await page.keyboard.down('ArrowUp');
      try { await page.waitForFunction(k => battleScene?.quest?.key === k, op.to, { timeout: 15000 }); } finally { await page.keyboard.up('ArrowUp'); }
      if (await run(page, () => battleScene.form === '蝙蝠')) await press(page, 'Digit2');
    }
    if (spot.type === 'well') {
      await page.waitForTimeout(500);
      if ((await where(page)).room === from) await press(page, 'Space', 200);
    }
    await inRoom(page, op.to);
  }
  await page.waitForTimeout(350);
  return where(page);
}

test('v84 地圖資料：Castle.check() 為空、CASTLE 與分區房預設開啟、舊長廊不再進入', async t => {
  const page = await open(t);
  assert.deepEqual(await run(page, () => [Castle.check(), CASTLE.on, ZONES.on, battleScene.quest.key]), [[], true, true, 'trunk-hall']);
  await run(page, () => leaveQuest()); await inRoom(page, 'trunk-hall');
  assert.equal(await run(page, () => !!battleScene.quest), true, '離開關卡回到大地圖上的房間');
});

test('v84 每個開口都走得過去、回得來：邊緣用方向鍵、缺口與升降籠用走跳、其餘站到跟前按上', { timeout: 600000 }, async t => {
  const page = await open(t); await openAll(page);
  /* 第 1 章各關（ch1-*）的開口要解開機關、老師開欄才走得過去，由各關自己的測試雙向走（疊石庭：ch1-stack-v90） */
  const list = await run(page, () => Object.values(Castle.zones).filter(z => !/^ch1-/.test(z.id)).flatMap(z => Object.keys(z.rooms).flatMap(k => Castle.openings(k).filter(o => o.to && !o.arriveOnly && Castle.roomDef(o.to)?.built !== false && !/^ch1-/.test(Castle.zoneOf(o.to))).map(o => ({ from: k, id: o.id, dir: o.dir, to: o.to, kind: o.kind || '', y: o.y, toY: o.toY, oneWay: !!o.oneWay })))));
  const bad = [];
  for (const op of list) {
    const gate = op.from === 'court' && op.id === 'gate';
    if (!gate) await openAll(page);
    /* v85 信使大廳、v86 地圖室、v88 分揀室、v89 回信室：機關全開、城門點亮；密室要有霧穿／狼衝／變蝠 */
    await run(page, secret => {
      const w = zoneWorld('pro-02'); w.solved = ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8', 'hall-short', 'hall-tower']; w.short = ['trunk']; delete w.puzzle;
      const m = zoneWorld('pro-03'); if (m) { m.solved = ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8', 'trunk']; m.short = ['trunk']; delete m.puzzle; }
      const sort = zoneWorld('pro-04'); sort.solved = ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-ambush', 'sort-7', 'sort-8', 'sort-short']; sort.short = ['trunk']; delete sort.puzzle;
      const r = zoneWorld('pro-05'); if (r) { r.solved = ['reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-ambush', 'reply-7', 'reply-8', 'reply-short', 'reply-wall']; r.short = ['trunk']; delete r.puzzle; }
      S.lit = ['pro-01']; S.relics = { ...S.relics, mist: secret, wolf: secret, bat: secret, airJump: false }; save(true); /* 密室才明確給能力 */
    }, op.id === 'to-secret');
    /* 機房解完以後前庭的大門直通守衛廳、engine1 走旁邊的小門（toEngine）；要放在大廳那段之後，城門才是沒點亮的 */
    if (gate) await run(page, () => { zoneWorld('pro-01').solved = zoneWorld('pro-01').solved.filter(f => !f.startsWith('engine')); S.lit = []; });
    try {
      const at = await take(page, op.from, op);
      if (op.toY && Math.abs(at.y - op.toY) > 6) bad.push(op.from + '.' + op.id + ' 落點高度 ' + at.y + '≠' + op.toY);
      await page.waitForTimeout(250);
      if ((await where(page)).room !== at.room) bad.push(op.from + '.' + op.id + ' 一進房又彈出去');
    } catch (e) { bad.push(op.from + '.' + op.id + ' → ' + op.to + '：' + e.message.split('\n')[0] + ' ' + JSON.stringify(await where(page))); }
  }
  t.diagnostic('走過 ' + list.length + ' 個開口');
  assert.deepEqual(bad, []);
});

/* 三職實際走一圈：只用走、跳、按上 */
const walker = page => ({
  async walk(x) {
    const at = await where(page), arrow = x > at.x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(arrow);
    try {
      for (let hops = 0; ; hops++) { /* 水池升起來的擋水石牆：走到牆邊就像玩家一樣跳過去 */
        const got = await (await page.waitForFunction(([x, d]) => {
          const h = battleScene.hero; if ((h.x - x) * d >= 0) return 'there';
          return h.body.blocked.down && battleScene.ledges.some(l => { const m = (l.x1 + l.x2) / 2; return l.lift && l.x2 - l.x1 < 40 && l.top < h.body.bottom - 14 && l.top > h.body.bottom - 125 && (m - h.x) * d > 0 && Math.abs(m - h.x) < 34; }) && 'weir';
        }, [x, x > at.x ? 1 : -1], { timeout: 20000, polling: 'raf' })).jsonValue();
        if (got === 'there') break;
        if (hops > 4) throw new Error('weir');
        await press(page, 'Space', 260); await page.waitForTimeout(250);
      }
    }
    catch (e) { throw new Error('走不到 x=' + x + ' ' + JSON.stringify(await where(page))); }
    finally { await page.keyboard.up(arrow); }
    await page.waitForTimeout(150);
    /* 機器忙的時候放開鍵會慢，人會多滑幾十 px：像玩家一樣往回點幾下 */
    for (let i = 0; i < 8; i++) { const d = x - (await where(page)).x; if (Math.abs(d) <= 30) break; await press(page, d > 0 ? 'ArrowRight' : 'ArrowLeft', 40); await page.waitForTimeout(150); }
  },
  /* 走出邊緣／走到換房為止 */
  async exit(arrow, to) {
    await page.keyboard.down(arrow);
    try { await inRoom(page, to); }
    catch (e) { throw new Error('走不到 ' + to + ' ' + JSON.stringify(await where(page))); }
    finally { await page.keyboard.up(arrow); }
    await page.waitForTimeout(300);
  },
  /* 按上進門／樓梯／升降台 */
  async up(to) { await page.waitForTimeout(200); await press(page, 'ArrowUp'); try { await inRoom(page, to); } catch (e) { throw new Error('按上沒到 ' + to + ' ' + JSON.stringify(await where(page))); } await page.waitForTimeout(350); },
  async well(to) { await press(page, 'ArrowUp'); await page.waitForTimeout(500); if ((await where(page)).room === 'court') await press(page, 'Space', 200); await inRoom(page, to); await page.waitForTimeout(350); },
  /* v93 升降籠：走到籠子中間停住就載走（不做放鍵後的往回修正，那會按到下一房） */
  async board(x, to) {
    const at = await where(page), arrow = x > at.x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(arrow);
    try { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, x > at.x ? 1 : -1], { timeout: 20000, polling: 'raf' }); }
    finally { await page.keyboard.up(arrow); }
    await settle(page, x);
    try { await inRoom(page, to); }
    catch (e) { throw new Error('籠子沒載走 ' + to + ' ' + JSON.stringify([await where(page), await run(page, () => { const s = battleScene, q = s.quest; return { form: s.form, pose: Passage.boardingPose(s, s.time.now), lock: s.time.now < q.edgeLockUntil, hurt: s.time.now < s.hurtUntil, busy: q.busy, riding: !!q.passage?.riding, ui: QuestUi.open, axis: s.moveAxis(), entering: enteringExplore, cages: Object.values(q.passage || {}).filter(Array.isArray).flat().filter(h => h?.cage).map(h => [h.op.id, h.cage.armed, Math.round(h.cage.stand), h.why]) }; })])); } await page.waitForTimeout(350);
  },
  /* v94 渡船：走到甲板中間，按上才開 */
  async sail(x, to) {
    const at = await where(page), arrow = x > at.x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(arrow);
    try { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, x > at.x ? 1 : -1], { timeout: 20000, polling: 'raf' }); }
    finally { await page.keyboard.up(arrow); }
    await page.waitForTimeout(200); await press(page, 'ArrowUp');
    await inRoom(page, to); await page.waitForTimeout(350);
  },
  /* v93 頂口：站在最高的石台往上跳 */
  async jumpUp(to) {
    await page.waitForTimeout(150); await page.keyboard.down('Space');
    try { await inRoom(page, to); } catch (e) { throw new Error('跳不上 ' + to + ' ' + JSON.stringify(await where(page))); }
    finally { await page.keyboard.up('Space'); }
    await page.waitForTimeout(350);
  },
  /* v95 地板缺口：朝它走過去就掉下去 */
  async drop(to) {
    const op = await run(page, to => { const o = Castle.openings(battleScene.quest.key).find(o => o.to === to && o.pass === 'hole'); return { id: o.id, x: o.x }; }, to);
    if (await openWell(page, op.id) !== null) { await this.walk(op.x + ((await where(page)).x < op.x ? -110 : 110)); await hopIn(page, op.x, to); await page.waitForTimeout(300); return; }
    await this.exit(op.x > (await where(page)).x ? 'ArrowRight' : 'ArrowLeft', to);
  },
  /* v95 歇腳間、試煉場的三階石台：跳回上面那間 */
  async climb(to) { await this.walk(400); await this.height(470); /* 掉下來會先落在最高一階：走下石台、踩到地面再起跳 */ await this.leap(300, 360); await this.leap(170, 250); await this.leap(285, 140); await this.jumpUp(to); },
  /* 助跑跳過地板缺口：按住方向走到起跳點才按跳，落地到 past 那一邊才放開 */
  async vault(edge, past) {
    const at = await where(page), d = past > at.x ? 1 : -1, arrow = d > 0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(arrow);
    try {
      await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= 0, [edge, d], { polling: 'raf', timeout: 8000 });
      await page.keyboard.down('Space');
      await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= 0, [past, d], { polling: 'raf', timeout: 8000 });
    } catch (e) { throw new Error('跳不過缺口 ' + JSON.stringify(await where(page))); }
    finally { await page.keyboard.up(arrow); await page.keyboard.up('Space'); }
    await this.height(470);
    assert.equal((await where(page)).room, at.room, '掉進缺口了');
  },
  /* 按住跳，空中往目標修方向 */
  async leap(x, top, again = true) {
    const from = await where(page);
    await page.waitForTimeout(150);
    await page.keyboard.down('Space');
    let held = '';
    for (let i = 0; i < 60; i++) {
      const at = await where(page), want = Math.abs(x - at.x) <= 12 ? '' : x > at.x ? 'ArrowRight' : 'ArrowLeft';
      if (want !== held) { if (held) await page.keyboard.up(held); if (want) await page.keyboard.down(want); held = want; }
      await page.waitForTimeout(16);
      if (i > 25 && Math.abs((await where(page)).y - top) < 4) break;
    }
    if (held) await page.keyboard.up(held);
    await page.keyboard.up('Space'); await page.waitForTimeout(400);
    const at = await where(page);
    if (again && Math.abs(at.y - from.y) < 6 && at.room === from.room && at.y !== top) return this.leap(x, top, false); /* 機器忙時按鍵會漏：還在原地就再跳一次 */
    assert.ok(Math.abs(at.y - top) < 6, '跳不上 ' + top + '：' + JSON.stringify(at));
  },
  /* v93 升降籠在石台上：跳上去就被載走 */
  async hopOn(x, to) {
    await page.waitForTimeout(150);
    const dir = x > (await where(page)).x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down('Space'); await page.keyboard.down(dir);
    try { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, dir === 'ArrowRight' ? 1 : -1], { polling: 'raf', timeout: 8000 }); }
    finally { await page.keyboard.up(dir); }
    await page.waitForTimeout(250); await page.keyboard.up('Space');
    await inRoom(page, to); await page.waitForTimeout(350);
  },
  async height(y) { try { await page.waitForFunction(y => Math.abs(battleScene.hero.body.bottom - y) < 3 && battleScene.hero.body.blocked.down, y, { timeout: 20000, polling: 'raf' }); } catch (e) { throw new Error('等不到高度 ' + y + ' ' + JSON.stringify(await where(page))); } },
});

for (const job of JOBS) test('v84 走遍一圈：' + job + ' 不變身、不二段跳、沒有裝備，從雲渡口走遍城門與主幹再走回來', { timeout: 600000 }, async t => {
  const page = await open(t, { job }); await openAll(page);
  await jump(page, 'cloud-pier');
  assert.deepEqual(await run(page, () => [TRIAL.on, AIR_JUMP.trial, airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false, false, false]);
  await run(page, () => { battleScene.invulnUntil = 1e12; });
  const w = walker(page), seen = new Set(['cloud-pier']), mark = async () => seen.add((await where(page)).room);
  await installBot(page);
  /* v94 跑圖房：照走法跑過去，最後一步是升降籠或往右走出去 */
  w.course = async (steps, to, right) => {
    const at = (await where(page)).room, r = await run(page, ([s, k]) => runSteps(s, k), [steps, at]);
    assert.ok(r.ok, at + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
    if (right) await w.exit('ArrowRight', to); else await inRoom(page, to);
    await page.waitForTimeout(300);
  };
  const go = async (fn, ...a) => { await w[fn](...a); await run(page, () => { battleScene.invulnUntil = 1e12; }); await mark(); };
  /* 雲渡口 → 吊橋 → 前庭 → 歇腳間來回 */
  await go('exit', 'ArrowRight', 'bridge'); await go('exit', 'ArrowRight', 'rampart'); await go('course', RAMPART, 'court', true);
  /* v97 前庭的歇腳口是井：走路經過不會掉，起跳才落進歇腳間 */
  await go('drop', 'court-rest'); await go('climb', 'court');
  /* 跑圖房尾端跳上支線房 */
  const climb = async (room, to) => { /* 剛掉下來可能停在最高石台上：先往右走下石台到地面，再回到最低一階左邊 */
    await go('walk', SIDE[room][1][0] + 140); await go('height', 470); await go('walk', SIDE[room][0][0] - 60); for (const [x, y] of SIDE[room]) await go('leap', x, y); await go('jumpUp', to); };
  const waterTop = async () => { await go('walk', 590); await go('leap', 670, 375); await go('leap', 780, 285); };
  /* 地下水道：井口下去 → 墓道 → 支線浮箱間（走回頭掉回墓道、再跳上去） → 解開的那頭掉進雙水池 → 石台上歇腳間 */
  await go('walk', 545); await go('well', 'water1'); await go('exit', 'ArrowRight', 'catacomb');
  await go('course', CATACOMB, 'water3', true); await go('exit', 'ArrowLeft', 'catacomb');
  await climb('catacomb', 'water2'); await go('exit', 'ArrowLeft', 'catacomb');
  await climb('catacomb', 'water2'); await waterTop(); await go('exit', 'ArrowRight', 'water3');
  await go('walk', 1150); await go('leap', 1200, 360); await go('leap', 1400, 250); await go('leap', 1280, 140); await go('jumpUp', 'court-rest'); await go('climb', 'court');
  await go('walk', 545); await go('well', 'water1');
  await go('walk', 700); await go('height', 470); await go('walk', 320); await go('leap', 200, 360); await go('leap', 170, 250); await go('leap', 270, 140); await go('jumpUp', 'court');
  /* 城樓：三階石台跳進頂口 → 屋脊 → 雙鏡間兩頭 → 望塔地板口掉回前庭 */
  const toTower = async () => { await go('walk', 1150); await go('leap', 1240, 360); await go('leap', 1380, 250); await go('leap', 1325, 140); await go('jumpUp', 'tower1'); };
  await toTower();
  await go('exit', 'ArrowRight', 'rooftops'); await go('course', ROOFTOPS, 'tower3', true); await go('exit', 'ArrowLeft', 'rooftops');
  await climb('rooftops', 'tower2'); await go('exit', 'ArrowLeft', 'rooftops');
  await climb('rooftops', 'tower2'); await go('exit', 'ArrowRight', 'tower3'); await go('exit', 'ArrowRight', 'court');
  await go('walk', 1640); /* v97 走過歇腳口的井不會掉 */
  await toTower(); await go('exit', 'ArrowLeft', 'court'); /* 地板缺口落回前庭 */
  /* 鐘樓：左邊石台跳上去 → 大鐘機房 → 回聲橋 → 支線雙升降台兩頭 → 回聲橋地板口掉回前庭 */
  const toBelfry = async () => { await go('walk', 420); await go('leap', 330, 360); await go('leap', 200, 250); await go('leap', 190, 140); await go('jumpUp', 'belfry1'); };
  const liftUp = async () => { await go('walk', 384); await go('height', 295); await go('walk', 425); await go('leap', 660, 212); };
  await toBelfry();
  await go('walk', 588); await go('height', 285); await go('exit', 'ArrowRight', 'clockhall'); await go('course', CLOCKHALL, 'belfry3', true);
  await go('exit', 'ArrowLeft', 'clockhall');
  await climb('clockhall', 'belfry2'); await go('exit', 'ArrowLeft', 'clockhall');
  await climb('clockhall', 'belfry2'); await liftUp(); await go('exit', 'ArrowRight', 'belfry3');
  await go('exit', 'ArrowRight', 'court'); await go('walk', 640); await go('leap', 420, 470); /* 貼著井口起跳，跳過井口 */
  await toBelfry(); await go('exit', 'ArrowLeft', 'court');
  await go('walk', 1880); /* 往側廊前經過歇腳口 */
  /* 內門機房 → 守衛廳 → 主幹 */
  await go('exit', 'ArrowRight', 'engine1'); /* v93 機房解完：前庭右邊的側廊 */ await go('exit', 'ArrowRight', 'engine2'); await go('exit', 'ArrowRight', 'engine3');
  await go('walk', 1100); await go('up', 'square');
  /* v93 守衛廳往主幹的出口在高台：右邊石台 → 第三階 → 走出去 */
  await go('walk', 800); await go('leap', 900, 355); await go('walk', 960); await go('leap', 1085, 245); await go('exit', 'ArrowRight', 'trunk-west');
  await go('walk', 560); await go('leap', 700, 362); await go('walk', 790); await go('leap', 960, 256); await go('exit', 'ArrowRight', 'trunk-upper');
  await go('exit', 'ArrowRight', 'trunk-east'); /* v93 上層迴廊右邊的地板缺口 */
  await go('vault', 420, 225); await go('exit', 'ArrowLeft', 'trunk-hall'); /* 左半邊有試煉場缺口 */
  await go('drop', 'rest'); await go('climb', 'trunk-hall');
  await go('vault', 1090, 1290); await go('exit', 'ArrowRight', 'trunk-east'); /* 跳過歇腳間缺口 */
  await go('drop', 'trial-field'); await go('climb', 'trunk-east');
  await go('vault', 420, 225); await go('exit', 'ArrowLeft', 'trunk-hall'); /* 跳過試煉場缺口 */
  await go('walk', 1330); await go('vault', 1270, 1070); await go('walk', 660); await go('vault', 590, 395); /* 大廳兩個地板缺口都用跳的過去 */
  await go('sail', 230, 'cloud-pier');
  const all = await run(page, () => Object.values(Castle.zones).filter(z => ['pro-01', 'trunk', 'cloud-pier'].includes(z.id)).flatMap(z => Object.values(z.rooms).filter(r => r.built !== false).map(r => r.id)));
  /* 城牆外壁（v96）要在棧道上往上爬進去，進得去、走得完、出得來由 field-wall-v96 驗 */
  assert.deepEqual(all.filter(k => !seen.has(k) && k !== 'outerwall'), [], '每一房都走到了');
});

test('v84 老師只開單一區：沒開城門時進不去、其他地方照走；只開城門時兩邊都進得去出得來', { timeout: 300000 }, async t => {
  const page = await open(t); await openAll(page);
  const gates = list => run(page, list => { Gates.data = { at: Date.now(), classes: { 112: list }, columns: ['班級', '城門'] }; Gates.partial = null; Gates.entered?.clear(); S.cls = '112'; S.lit = []; }, list);
  const tryWalk = async (from, x, arrow, y = 470) => { await jump(page, from); await put(page, x, y); await page.keyboard.down(arrow); await page.waitForTimeout(900); await page.keyboard.up(arrow); return (await where(page)).room; };
  await gates([]);
  assert.equal(await tryWalk('cloud-pier', 1620, 'ArrowRight'), 'cloud-pier', '城門沒開：吊橋走不過去');
  assert.equal(await tryWalk('trunk-west', 90, 'ArrowLeft'), 'trunk-west', '城門沒開：主幹這邊也進不去');
  await jump(page, 'cloud-pier'); await put(page, 820, 470); await page.waitForTimeout(350);
  assert.equal(await run(page, () => Castle.gateStatus('pro-01').open), false);
  await jump(page, 'trunk-hall');
  for (const [from, to] of [['trunk-hall', 'rest'], ['trunk-hall', 'cloud-pier'], ['trunk-east', 'trial-field']]) await take(page, from, await run(page, ([from, to]) => Castle.openings(from).find(o => o.to === to), [from, to]));
  await gates(['pro-01']);
  assert.equal(await tryWalk('cloud-pier', 1620, 'ArrowRight'), 'bridge', '開了城門：從渡口走進去');
  assert.equal(await tryWalk('bridge', 90, 'ArrowLeft'), 'cloud-pier', '走得出來');
  assert.equal(await tryWalk('trunk-west', 90, 'ArrowLeft'), 'square', '主幹這邊走進守衛廳');
  assert.equal(await tryWalk('square', 1090, 'ArrowRight', 245), 'trunk-west', '走得回主幹'); /* v93 高台出口 */
});

test('v84 機關沒解開：三變身、二段跳全開也過不了任何城門路口', { timeout: 400000 }, async t => {
  const page = await open(t);
  await run(page, async () => { S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; });
  /* [房間, 起點 x, 起點高度, 方向] */
  const spots = [['bridge', 1510, 470, 'ArrowRight'], ['water1', 1060, 470, 'ArrowRight'], ['water2', 1310, 470, 'ArrowRight'], ['tower1', 1060, 470, 'ArrowRight'], ['tower2', 1230, 470, 'ArrowRight'],
    ['belfry1', 1060, 285, 'ArrowRight'], ['belfry2', 1330, 470, 'ArrowRight'], ['water3', 1280, 470, 'ArrowRight'], ['tower3', 1320, 470, 'ArrowRight'], ['belfry3', 1320, 470, 'ArrowRight'], ['engine1', 1060, 470, 'ArrowRight'], ['engine2', 1060, 470, 'ArrowRight'],
    ['trunk-west', 90, 470, 'ArrowLeft']]; /* 主幹通守衛廳：城門沒走完不能抄近路 */
  const bad = [];
  for (const [room, x, y, arrow] of spots) for (const form of ['二段跳', '狼', '蝙蝠', '霧']) {
    await run(page, () => { zoneWorld('pro-01').solved = []; zoneWorld('pro-01').keys = []; zoneWorld('pro-01').short = []; });
    await jump(page, room).catch(async e => { throw new Error('進不了 ' + room + ' ' + form + ' ' + JSON.stringify(await run(page, () => [battleScene?.quest?.key, battleScene?.quest?.phase, battleScene?.quest?.busy, battleScene?.hero?.body?.blocked.down, battleScene?.form, Math.round(battleScene?.hero?.x), Math.round(battleScene?.hero?.y), QuestUi.open, QuestUi.mode])) + ' ' + e.message.split('\n')[0]); });
    await run(page, async () => { S.relics.airJump = true; await Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))); });
    await put(page, x, y); await page.waitForTimeout(150);
    if (form !== '二段跳') await run(page, form => { const s = battleScene; s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); }, form);
    await page.keyboard.down(arrow);
    for (let i = 0; i < 3; i++) { await press(page, 'Space', 120); await page.waitForTimeout(160); }
    await page.waitForTimeout(500); await page.keyboard.up(arrow);
    const at = await where(page); if (at.room !== room && !(room === 'trunk-west' && at.room === 'sort-1')) bad.push(room + ' ' + form + ' → ' + at.room); /* 西翼左上高台本來就通分揀室，不是守衛廳的近路 */
    await run(page, () => { if (battleScene.form !== '人') battleScene.revertForm('toggle'); }); await page.waitForTimeout(600); /* 變回人形再換房 */
    await run(page, () => { S.relics.airJump = false; });
  }
  /* 前庭的門：大門沒解開、三條捷徑沒打開，按上都不換房 */
  await run(page, () => { zoneWorld('pro-01').solved = ['bridge']; zoneWorld('pro-01').keys = []; zoneWorld('pro-01').short = []; });
  for (const x of [965, 820, 2300]) { await jump(page, 'court', 'toBridge'); await put(page, x - 110, 470); await page.waitForTimeout(200); await put(page, x, 470); await page.waitForTimeout(900); await press(page, 'ArrowUp'); await press(page, 'Space', 250); await page.waitForTimeout(700); const at = await where(page); if (at.room !== 'court') bad.push('court x=' + x + ' → ' + at.room); }
  assert.deepEqual(bad, []);
});

test('v84 舊存檔：停在長廊、城門、歇腳間的都回到對的房間；新冒險從雲渡口下船', { timeout: 300000 }, async t => {
  const page = await open(t, { start: false });
  const land = state => run(page, state => { const c = Castle.migrateLegacy(state); return [c.zone, c.room]; }, state);
  const old = (resumeAt, extra = {}) => ({ cls: '112', tutorialDone: true, lit: [], resumeAt: resumeAt && { cls: '112', id: resumeAt }, classes: { 112: { quest: {} } }, ...extra });
  assert.deepEqual(await land(old('hall')), ['trunk', 'trunk-hall']);
  assert.deepEqual(await land(old('boss')), ['trunk', 'trunk-hall']);
  assert.deepEqual(await land(old('')), ['trunk', 'trunk-hall']);
  assert.deepEqual(await land(old('rest')), ['trunk', 'rest']);
  assert.deepEqual(await land(old('pro-01', { classes: { 112: { quest: { 'pro-01': { world: { here: 'water2', safe: 'back', solved: ['bridge', 'water1'], keys: [], chests: [], short: [], seen: ['bridge', 'court', 'water1', 'water2'] } } } } } })), ['pro-01', 'water2']);
  assert.deepEqual(await land({ cls: '112', tutorialDone: false, lit: [], classes: {} }), ['cloud-pier', 'cloud-pier']);
});

test('v84 三條捷徑：沒開時看得到、過不去；開了直接通；存檔讀回來照舊', { timeout: 300000 }, async t => {
  const page = await open(t);
  /* v95：[鑰匙, 哪一房打通, 口子 x, 通到哪, 鐵柵收在哪一房] */
  const cuts = [['water', 'water3', 1280, 'court-rest', 'water3'], ['tower', 'tower3', 1320, 'court', 'court'], ['belfry', 'belfry3', 1320, 'court', 'court']];
  const w = walker(page);
  for (const [short, from, x, to, seen] of cuts) {
    await run(page, from => { const w = zoneWorld('pro-01'); w.solved = ['bridge', 'well-open', from]; w.keys = []; w.short = []; save(true); }, from);
    await jump(page, seen);
    assert.equal(await run(page, id => !!battleScene.quest.thing(id), 'art-cut-' + short), true, short + ' 沒開時看得到');
    await jump(page, from); await put(page, x, 470); await page.waitForTimeout(350); await press(page, 'Space', 250); await page.waitForTimeout(900);
    assert.equal((await where(page)).room, from, short + ' 沒開時過不去');
    await run(page, ([short]) => { const w = zoneWorld('pro-01'); w.short = [short]; w.solved.push('cut-' + short); save(true); }, [short]);
    /* 存進紀錄格、清掉、讀回來 */
    await run(page, () => { saveToSlot(0); zoneWorld('pro-01').short = []; });
    await run(page, () => { battleScene.quest.old = true; loadFromSlot(0); });
    await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old && !enteringExplore && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
    assert.deepEqual(await run(page, () => zoneWorld('pro-01').short), [short], '讀檔後捷徑還在');
    await jump(page, from);
    if (short === 'water') { /* 三階石台伸出來，跳進歇腳間 */
      await page.waitForTimeout(1200); await put(page, 1150, 470); await page.waitForTimeout(250);
      await w.leap(1200, 360); await w.leap(1400, 250); await w.leap(1280, 140); await w.jumpUp(to);
    } else { await put(page, x - 120, 470); await page.waitForTimeout(250); await w.exit('ArrowRight', to); } /* 地板口掉下去 */
  }
});

test('v84 歇腳間（大地圖）：帶傷進出不會自己補滿、喝月光泉補滿並自動存檔、換職業留在泉水旁、踩石台跳回原來那個缺口旁', { timeout: 200000 }, async t => {
  const page = await open(t);
  const doorX = () => run(page, () => Castle.openings(battleScene.quest.key).find(o => /rest$/.test(o.to)).x);
  const choose = name => run(page, n => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === n).click(); }, name);
  const w = walker(page), REST = { 'trunk-hall': 'rest', court: 'court-rest' };
  const enterRestRoom = async home => { await put(page, await doorX() - 130, 470); await page.waitForTimeout(200); await w.drop(REST[home]); };
  const leave = to => w.climb(to);
  for (const home of ['trunk-hall', 'court']) {
    if (home === 'court') await jump(page, 'court', 'toBridge');
    const x = await doorX();
    await run(page, () => { battleScene.hp = 30; battleScene.mana = 5; });
    await enterRestRoom(home);
    assert.equal(await run(page, () => battleScene.hp), 30, home + '：走進來不會自己補滿');
    await leave(home);
    assert.equal(await run(page, () => battleScene.hp), 30, home + '：沒喝泉水就離開也不會補');
    assert.ok(Math.abs((await where(page)).x - x) < 200, home + '：回到原來那個缺口旁');
  }
  await jump(page, 'trunk-hall'); await enterRestRoom('trunk-hall');
  await run(page, () => { battleScene.hp = 30; S.moonShards = 2; localStorage.removeItem('wangcheng-auto-v2'); });
  await put(page, 585, 470); await page.waitForTimeout(350); await press(page, 'ArrowUp');
  await page.waitForFunction(() => QuestUi.open, null, { timeout: 15000 });
  assert.deepEqual(await run(page, () => [battleScene.hp === battleScene.maxhp, JSON.parse(localStorage.getItem('wangcheng-auto-v2') || 'null')?.data?.classes?.['112']?.moonShards]), [true, 2]);
  await choose('換職業'); await run(page, () => { pickSwap('mechanic'); swapJob(); });
  await page.waitForFunction(() => atSpring() && battleScene.cfg.jobKey === 'mechanic' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  assert.deepEqual(await run(page, () => [S.job, S.jobPass, Math.abs(battleScene.hero.x - 585) < 40]), ['mechanic', false, true], '沒打過守衛也能換，換完留在泉水旁');
  await page.waitForTimeout(500);
  await leave('trunk-hall');
  assert.equal(await run(page, () => S.job), 'mechanic');
  assert.equal(await run(page, () => { openJobPanel(); return $('jobPanel').classList.contains('hidden'); }), true, '離開歇腳間就不能換');
});

test('v84 打贏守衛後按「回到主幹」：走到主幹底層大廳，知識之力與獎勵提示帶得過去', { timeout: 120000 }, async t => {
  const page = await open(t);
  await openAll(page); await jump(page, 'square', 'back');
  await run(page, () => { const q = battleScene.quest; QuestUi.close(); q.q.pass = true; q.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  await run(page, () => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
  for (let i = 0; i < 2; i++) await run(page, () => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); }); /* 獎勵卡 → v94 今天記住這一句 → 去向 */
  await run(page, () => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回到主幹').click(); });
  await inRoom(page, 'trunk-hall');
  assert.deepEqual(await run(page, () => [S.lit.includes('pro-01'), battleScene.time.now < battleScene.knowledgeBuffUntil, !!battleScene.cfg.entryMessage]), [true, true, true]);
});

test('v84 主幹打怪後停下來：放行配樂；打完守衛回主幹、兩個分頁、畫面重建都不把人或紀錄弄丟', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.waitForFunction(() => localStorage.getItem('wangcheng-bgm') === '1', null, { timeout: 30000 });
  assert.equal(await run(page, () => unsaved()), false, '剛開局不必提醒存檔');
  await jump(page, 'trunk-east'); await put(page, 700, 470);
  await run(page, () => { window.old = phaserGame; recoverGame(); });
  await page.waitForFunction(() => phaserGame !== old && battleScene?.quest?.key === 'trunk-east' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  assert.ok(Math.abs((await where(page)).x - 700) < 30, '重建後站回原地');
});

test('v84 倒下回歇腳間：喝過泉水＝存檔點（v94 血魔補滿），出門回到當初喝水的那一邊；那一區關了就照舊規則退回主幹、血補一半，都不卡黑幕', { timeout: 300000 }, async t => {
  const page = await open(t); await openAll(page);
  const upAt = async x => { await put(page, x, 470); await page.waitForTimeout(350); await press(page, 'ArrowUp'); };
  const w = walker(page), REST = { 'trunk-hall': 'rest', court: 'court-rest' };
  const enterRestRoom = async home => { await put(page, await run(page, to => Castle.openings(battleScene.quest.key).find(o => o.to === to).x, REST[home]) - 130, 470); await page.waitForTimeout(200); await w.drop(REST[home]); };
  const leave = to => w.climb(to);
  const drinkFrom = async home => {
    await jump(page, home, home === 'court' ? 'toBridge' : ''); await enterRestRoom(home); await upAt(585);
    await page.waitForFunction(() => QuestUi.open, null, { timeout: 15000 });
    await run(page, () => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '繼續冒險').click(); });
    await leave(home);
  };
  const die = async to => { await run(page, () => battleScene.die()); await inRoom(page, to); await page.waitForTimeout(500); };
  /* v94：回得到存檔點＝補滿；回不去（那一區關了）照舊規則補一半。畫面沒有黑幕蓋著、角色走得動 */
  const alive = async (label, full = true) => {
    assert.deepEqual(await run(page, full => [battleScene.hp === (full ? battleScene.maxhp : Math.ceil(battleScene.maxhp / 2)), battleScene.dead, battleScene.cameras.main.fadeEffect.isRunning,
      battleScene.children.list.some(o => o.type === 'Rectangle' && o.depth === 60 && o.alpha > 0)], full), [true, false, false, false], label);
    const x = (await where(page)).x; await press(page, 'ArrowRight', 300);
    assert.ok((await where(page)).x > x + 20, label + '：走得動');
  };
  for (const [home, rest] of [['trunk-hall', ['trunk', 'rest', 'rest-hall']], ['court', ['pro-01', 'court-rest', 'court-rest']]]) {
    await drinkFrom(home);
    assert.deepEqual(await run(page, () => { const r = S.castle.rest; return [r.zone, r.room, r.id]; }), rest, home + '：記下從哪邊進去喝的');
    await jump(page, 'water2'); await die(REST[home]); await alive(home + '來源倒下');
    await leave(home);
    assert.equal(await run(page, () => battleScene.hp === battleScene.maxhp), true, home + '：走出去還是滿的');
  }
  /* 在前庭喝過，之後老師把城門關了：倒下退回主幹 */
  const shut = () => run(page, () => { S.cls = '112'; S.lit = []; Gates.data = { at: Date.now(), classes: { 112: [] }, columns: ['班級', '城門'] }; Gates.partial = null; Gates.entered?.clear(); });
  const reopen = () => run(page, () => { Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門'] }; });
  await jump(page, 'water2'); await shut(); await die('trunk-hall'); await alive('關區後倒下', false);
  /* 人在泉前時城門被關：出口改走主幹，不能關在裡面 */
  await reopen(); await jump(page, 'court', 'toBridge'); await enterRestRoom('court'); await shut(); await leave('trunk-hall'); /* 頂口那一區關了：跳到頂口改送回主幹 */
  /* 舊密語帶來的歇腳點（上層迴廊沒有歇腳間了）：照樣回得到歇腳間 */
  assert.equal(await run(page, () => Castle.roomDef('trunk-upper').restId), null, '地圖不再標上層迴廊有歇腳間');
  await run(page, () => { Castle.world().rest = { zone: 'trunk', room: 'trunk-upper', id: 'trunk-rest' }; delete Castle.world().savepoint; }); /* 密語讀回來的沒有存檔點 */
  await jump(page, 'trunk-west'); await die('rest'); await alive('舊歇腳點倒下', false);
  await leave('trunk-hall');
});

test('v84 預抓過的分區圖被釋放以後，下次靠近還會再抓', { timeout: 120000 }, async t => {
  const page = await open(t);
  const fetchAll = () => run(page, () => Castle.prefetchNeighbors(battleScene, 'trunk-west'));
  const has = () => run(page, () => Castle.roomTextures('square').every(([k]) => battleScene.textures.exists(k)));
  await fetchAll();
  await page.waitForFunction(() => Castle.roomTextures('square').every(([k]) => battleScene.textures.exists(k)), null, { timeout: 30000 });
  await run(page, () => Zones.release(battleScene, Zones.textures('trunk-hall').map(e => e[0])));
  assert.equal(await has(), false, '城門的圖已經丟掉');
  await fetchAll();
  await page.waitForFunction(() => Castle.roomTextures('square').every(([k]) => battleScene.textures.exists(k)), null, { timeout: 30000 });
});

test('v84 井口：井口範圍內原地跳就落得進去；中間幾幀沒跑到也算；走過去不會掉', { timeout: 120000 }, async t => {
  const page = await open(t); await openAll(page);
  const x = await (async () => { await jump(page, 'court', 'toBridge'); return run(page, () => battleScene.quest.things.find(t => t.def?.type === 'well').x); })();
  for (const off of [-50, 50]) { /* v93 落井看的是井口本身（寬 150），整個人要在井口上方 */
    await jump(page, 'court', 'toBridge'); await put(page, x + off, 470); await page.waitForTimeout(300);
    assert.notEqual(await run(page, () => battleScene.quest.near()?.def?.type), 'well', off + '：蓋子開了就沒有可以按的東西');
    await press(page, 'Space', 200); await inRoom(page, 'water1');
  }
  /* 走過去不會掉 */
  await jump(page, 'court', 'toBridge'); await put(page, x - 100, 470);
  await press(page, 'ArrowRight', 900);
  assert.equal((await where(page)).room, 'court');
  /* 畫面卡頓：只看到「在空中」和「已經落地」兩幀 */
  await put(page, x, 470); await page.waitForTimeout(300);
  await run(page, () => {
    const s = battleScene, well = s.quest.things.find(t => t.def?.type === 'well'), b = s.hero.body, real = { bottom: b.bottom };
    s.scene.pause();
    b.blocked.down = false; b.y -= 90; b.velocity.y = -200; well.update();
    b.y += 90; b.blocked.down = true; b.velocity.y = 0; well.update();
    s.scene.resume();
    return real;
  });
  await inRoom(page, 'water1');
});
