/* v94 第 1 章跑圖房（裂谷石橋、肋骨長階、畫廊暗道、倒影展廳、巨人腳下、碎石工道）：資料、走得通（三職、無道具）、高處寶箱、掉坑、波次、存檔 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, { job = 'builder', foes = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = !foes; pickJob(job); startGame();
    /* 第 1 章三區由老師開門 */
    Gates.data = { at: Date.now(), classes: { [S.cls || '112']: ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] };
    Gates.partial = null; Gates.last = Date.now();
  }, [job, foes]);
  await inRoom(page, 'trunk-hall');
  await page.evaluate(() => {
    /* 自動玩家：照步驟按方向鍵與跳。{to} 走到 x；{jump,dir,until} 走到 jump 起跳、飛到 until 放開；{wait} 等條件；{blade,until} 邊躲擺錘邊前進 */
    const real = KeyInput.isDown, bot = window.bot = { right: false, left: false, jump: false };
    KeyInput.isDown = a => a in bot ? bot[a] || real(a) : real(a);
    window.stop = () => { bot.right = bot.left = bot.jump = false; };
    window.runSteps = (list, room, limit = 60000) => new Promise(done => {
      let i = 0, stage = 0, seen = null; const t0 = performance.now();
      /* 被機關打回去：從頭找第一個還沒走過的步驟（人也是回到那裡接著走） */
      const passed = (st, x) => {
        if (st.to !== undefined) return x >= st.to - 5 && x <= st.to + 5 ? true : null;
        if (st.jump !== undefined) return (st.dir === 'left' ? x < st.jump - 20 : x > st.jump + 20);
        if (st.blade) return st.dir === 'left' ? x <= st.until : x >= st.until;
        return null;
      };
      const rewind = x => { stop(); i = 0; stage = 0; while (list[i]) { const st = list[i]; delete st.px; let done = passed(st, x);
        if (done === null) { const next = list.slice(i + 1).find(n => n.jump !== undefined || n.blade), dir = next?.dir === 'left' || list.some(n => n.dir === 'left') ? -1 : 1;
          done = st.to !== undefined ? (x - st.to) * dir >= 0 : !!next && passed(next, x); }
        if (!done) break; i++; } };
      const tick = () => {
        const s = battleScene, q = s.quest, h = s.hero, b = h?.body, falls = q?.run?.falls || 0;
        seen ??= falls; if (falls !== seen) { seen = falls; rewind(h.x); }
        const st = list[i];
        if (!st || q?.key !== room || performance.now() - t0 > limit) { stop(); return done({ ok: !st, at: i, key: q?.key, x: Math.round(h.x), y: Math.round(b.bottom), falls: q?.run?.falls || 0, ms: Math.round(performance.now() - t0) }); }
        const floor = b.blocked.down, next = () => { i++; stage = 0; };
        if (st.to !== undefined) {
          stage ||= h.x < st.to ? 'right' : 'left'; bot.right = stage === 'right'; bot.left = stage === 'left';
          if (stage === 'right' ? h.x >= st.to : h.x <= st.to) { stop(); next(); }
        } else if (st.jump !== undefined) {
          const dir = st.dir || 'right', past = x => dir === 'right' ? h.x >= x : h.x <= x;
          if (stage === 0) { bot[dir] = true; if (past(st.jump) && floor) { bot.jump = true; BattleInput.jumpTap = true; stage = 1; } }
          else if (stage === 1) { if (!floor) stage = 2; }
          else { bot[dir] = st.until === undefined || !past(st.until); if (floor) { stop(); next(); } else if (b.velocity.y > 0) bot.jump = false; }
        } else if (st.blade) {
          /* 刀迎面盪過來才跳；刀往遠處盪時在後面等。69＝刀刃半寬＋受擊箱半寬。dir＝往哪邊過 */
          const dir = st.dir || 'right', sgn = dir === 'left' ? -1 : 1;
          const p = q.thing(st.blade).tip, now = performance.now(), v = st.px === undefined ? 0 : (p.x - st.px) / Math.max(8, now - st.pt) * 1000 * sgn; st.px = p.x; st.pt = now;
          const gap = (p.x - h.x) * sgn, coming = v < -80;
          if (!floor) bot[dir] = true;
          else bot[dir] = gap < -69 || coming || gap > 130;
          if (floor && coming && gap > 45 && gap - 69 < (260 - v) * .15) { bot.jump = true; BattleInput.jumpTap = true; }
          else if (b.velocity.y > 0) bot.jump = false;
          if ((h.x - st.until) * sgn >= 0 && floor) { stop(); next(); }
        } else {
          stop(); if (new Function('s', 'q', 'h', 'return ' + st.wait)(s, q, h)) next();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
  return page;
}
async function inRoom(page, key) {
  await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !q.passage?.riding && !enteringExplore; }, key, { timeout: 30000 });
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
async function jump(page, key, at = '') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
}
const put = (page, x, y = 470) => run(page, ([x, y]) => { const s = battleScene, q = s.quest; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); q.lastX = x; if (q.run) q.run.safe = [x, y]; }, [x, y]);
const solve = (page, zone, flags) => run(page, ([z, list]) => { const w = zoneWorld(z); w.solved = [...list]; delete w.puzzle; }, [zone, flags]);
async function route(page, room, steps, label) {
  const r = await run(page, ([s, k]) => runSteps(s, k), [steps, room]);
  assert.ok(r.ok, label + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
  return r;
}
/* 邊緣：走過去；缺口：按著方向掉下去，往上的踩石台跳進去 */
async function walkOut(page, dir, to) {
  await run(page, d => { bot[d] = true; }, dir);
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}
/* 往上的缺口：站到缺口正下方的台面起跳 */
async function jumpUp(page, x, to) {
  await run(page, x => runSteps([{ to: x }], battleScene.quest.key), x);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  await run(page, () => { bot.jump = true; BattleInput.jumpTap = true; });
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}

const ZONE = { stack: 'ch1-stack', frames: 'ch1-frames', giant: 'ch1-giant' };
const RUN = ['stack-r1', 'stack-r2', 'frames-r1', 'frames-r2', 'giant-r1', 'giant-r2'];
const spikesDone = id => `(()=>{const o=q.thing('${id}').out,r=!o&&window.seenOut==='${id}';window.seenOut=o?'${id}':window.seenOut==='${id}'?null:window.seenOut;return r})()`;
const L = (at, until) => ({ jump: at, dir: 'left', until }), R = (at, until) => ({ jump: at, until });
/* 每間的主線走法（三職業、沒有道具、沒有二段跳） */
const MAIN = {
  'stack-r1': [L(2262, 2135), L(2098, 1975), L(1938, 1825), L(1800, 1675), L(1640, 1530), L(1505, 1400), { to: 960 }, L(915, 805), L(772, 680), L(655, 560)],
  'stack-r2': [R(1280, 1360), { wait: "q.thing('r1').ledge.top>352" }, R(1385, 1495), { wait: "q.thing('r1').ledge.top<253" }, R(1526, 1640),
    { wait: "q.thing('r2').ledge.top<253" }, R(1672, 1745), R(1768, 1860), { wait: "q.thing('r3').ledge.x1<2244" }, R(2122, 2290), { wait: "q.thing('r3').ledge.x1>2322" }, R(2400, 2540), R(2668, 2780)],
  'frames-r1': [{ to: 640 }, R(1425, 1615), { to: 2150 }],
  /* 停下來等地刺的位置要離地刺 48 以上：受擊箱比人寬一點（機械戰士最寬） */
  'frames-r2': [{ to: 448 }, { wait: spikesDone('sp1') }, { to: 640 }, { to: 728 }, { wait: spikesDone('sp2') }, { to: 915 }, { to: 1128 }, { wait: spikesDone('sp3') }, { to: 1308 },
    { wait: spikesDone('sp4') }, { to: 1490 }, { to: 1678 }, { wait: spikesDone('sp5') }, { to: 1890 }, { to: 1958 }, { wait: spikesDone('sp6') }, { to: 2160 }],
  'giant-r1': [R(1076, 1265), R(1876, 2065), { to: 2520 }],
  /* 工架直接走下去就落在下一層，不用跳 */
  'giant-r2': [{ to: 2400 }, { wait: 'h.body.blocked.down' }, L(2345, 2185), { to: 2060 }, { blade: 'p1', dir: 'left', until: 1520 }, { to: 1250 }, { blade: 'p2', dir: 'left', until: 760 }, { blade: 'p3', dir: 'left', until: 300 }]
};
/* 高處寶箱的走法：[起點 x, 步驟, 起點 y（不給就是地面）] */
const HIGH = {
  'stack-r1': [2500, [L(2458, 2380), L(2335, 2230), L(2192, 2080), L(2048, 1925), L(1888, 1765), L(1728, 1590)]],
  'stack-r2': [1845, [R(1922, 2000), R(2025, 2140), R(2165, 2275), R(2305, 2420)], 250],
  'frames-r1': [1660, [R(1690, 1765), R(1795, 1890), R(1925, 2045)]],
  'frames-r2': [640, [R(628, 710), R(748, 880), R(918, 1070), R(1122, 1300), { to: 1295 }]],
  'giant-r1': [1280, [R(1300, 1380), R(1415, 1520), R(1555, 1665)]],
  'giant-r2': [1540, [L(1512, 1440), L(1415, 1310), L(1272, 1070)]]
};

test('資料：Castle.check() 為空；六間都登記、地圖不重疊；主線只要解每區三題', async t => {
  const page = await open(t);
  const r = await run(page, rooms => {
    /* 從前廳出發，只解 2、5、8（與第 6 房伏擊），能不能走到守衛房 */
    const walk = zone => {
      const short = zone.slice(4), mine = new Set([short + '-2', short + '-5', short + '-8', short === 'stack' ? 'stack-6' : short + '-ambush']);
      const seen = new Set([short + '-1']), todo = [short + '-1'];
      while (todo.length) { const k = todo.pop(); for (const o of Castle.openings(k)) {
        if (seen.has(o.to) || Castle.zoneOf(o.to) !== zone || o.ability || (o.need && !mine.has(o.need))) continue;
        seen.add(o.to); todo.push(o.to);
      } }
      return [...seen].sort();
    };
    return { check: Castle.check(), built: rooms.filter(k => Castle.roomDef(k)?.built), stack: walk('ch1-stack'), frames: walk('ch1-frames'), giant: walk('ch1-giant') };
  }, RUN);
  assert.deepEqual(r.check, []); assert.deepEqual(r.built, RUN);
  for (const z of ['stack', 'frames', 'giant']) {
    for (const k of [z + '-r1', z + '-r2', z + '-5', z + '-6', z + '-8', z + '-9']) assert.ok(r[z].includes(k), z + ' 主線走不到 ' + k + ' ' + r[z]);
  }
});

test('跳躍上限：坑扣掉移動平台與崩落石台後最寬 ≤190；每一階比下面高 ≤118', async t => {
  const page = await open(t);
  const bad = await run(page, rooms => rooms.flatMap(key => {
    const d = ZONES.rooms[key], out = [];
    const spans = d.things.filter(t => t.type === 'run-crumble' || t.type === 'run-mover').map(t => ({ x1: Math.min(t.x1, t.x1 + (t.to?.x || 0)), x2: Math.max(t.x2, t.x2 + (t.to?.x || 0)), top: t.top ?? GROUND_Y, low: t.to?.top ?? t.top ?? GROUND_Y }));
    for (const g of d.gaps) {
      let at = g.from;
      for (const s of [...spans, ...d.steps].filter(s => s.x2 > g.from && s.x1 < g.to) /* 高處的肋台也接得過坑 */.sort((a, b) => a.x1 - b.x1)) { if (s.x1 - at > 190) out.push(key + ' 坑 ' + at + '→' + s.x1); at = Math.max(at, s.x2); }
      if (g.to - at > 190) out.push(key + ' 坑 ' + at + '→' + g.to);
    }
    const ledges = [...d.steps.map(s => ({ ...s, low: s.top })), ...spans];
    let solid = [], last = 0;
    for (const g of [...d.gaps].sort((a, b) => a.from - b.from)) { solid.push({ x1: last, x2: g.from, top: GROUND_Y }); last = g.to; }
    solid.push({ x1: last, x2: d.width, top: GROUND_Y });
    /* 從地面一層一層往上長：踩得到的台才能當下一跳的起點（從高台往下跳也算） */
    const hi = p => Math.min(p.top, p.low ?? p.top), lo = p => Math.max(p.top, p.low ?? p.top);
    const reach = [...solid], left = ledges.filter(p => p.top < GROUND_Y);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of [...left]) /* 最高那一層（y≤170）跳起來會頂到畫面上緣，跳不遠：兩台都在上面時間距 ≤100 */
      if (reach.some(q => { const far = hi(p) <= 170 && lo(q) <= 170 ? 100 : 190; return hi(q) - lo(p) <= 118 && q.x1 <= p.x2 + far && q.x2 >= p.x1 - far; })) { reach.push(p); left.splice(left.indexOf(p), 1); grew = true; }
    }
    for (const p of left) out.push(key + ' 上不去的台 x' + p.x1 + ' y' + p.top);
    return out;
  }), RUN);
  assert.deepEqual(bad, []);
});

for (const job of JOBS) test('跑圖房走得通（' + job + '，無道具、無二段跳）：六間從入口走到出口', { timeout: 400000 }, async t => {
  const page = await open(t, { job });
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await solve(page, 'ch1-stack', ['stack-2', 'stack-5', 'stack-6', 'stack-8', 'stack-title']);
  await solve(page, 'ch1-frames', ['frames-2', 'frames-5', 'frames-ambush', 'frames-8']);
  await solve(page, 'ch1-giant', ['giant-2', 'giant-5', 'giant-ambush', 'giant-8']);

  /* 疊石庭：大中小出口台往左 → 斷橋 → 缺口落下雙塔；崖上缺口 → 肋骨長階 → 跳上倒塔 */
  await jump(page, 'stack-r1', 'to-stack2'); await route(page, 'stack-r1', MAIN['stack-r1'], '裂谷石橋'); await walkOut(page, 'left', 'stack-5');
  await jump(page, 'stack-r2', 'to-stack6'); await route(page, 'stack-r2', MAIN['stack-r2'], '肋骨長階'); await jumpUp(page, 2900, 'stack-8');
  await jump(page, 'frames-r1', 'to-frames2'); await route(page, 'frames-r1', MAIN['frames-r1'], '畫廊暗道'); await walkOut(page, 'right', 'frames-5');
  await jump(page, 'frames-r2', 'to-frames6'); await route(page, 'frames-r2', MAIN['frames-r2'], '倒影展廳');
  await route(page, 'frames-r2', [{ to: 2540 }, { jump: 2540, until: 2540 }, { jump: 2540, until: 2620 }, { jump: 2620, dir: 'left', until: 2560 }], '倒影展廳頂口石台'); await jumpUp(page, 2560, 'frames-8');
  await jump(page, 'giant-r1', 'to-giant2'); await route(page, 'giant-r1', MAIN['giant-r1'], '巨人腳下');
  await route(page, 'giant-r1', [{ to: 2470 }, { jump: 2470, until: 2470 }, { jump: 2470, until: 2600 }, { jump: 2600, dir: 'left', until: 2520 }], '巨人腳下頂口石台'); await jumpUp(page, 2505, 'giant-5');
  await jump(page, 'giant-r2', 'to-giant6'); await route(page, 'giant-r2', MAIN['giant-r2'], '碎石工道'); await walkOut(page, 'left', 'giant-8');
});

test('接線：舊房的新出入口走得過去，也回得來', { timeout: 300000 }, async t => {
  const page = await open(t);
  await solve(page, 'ch1-stack', ['stack-2', 'stack-5', 'stack-6', 'stack-8', 'stack-title']);
  await solve(page, 'ch1-frames', ['frames-2', 'frames-5', 'frames-ambush', 'frames-8']);
  await solve(page, 'ch1-giant', ['giant-2', 'giant-5', 'giant-ambush', 'giant-8']);
  const door = (room, id) => run(page, ([r, i]) => { const o = Castle.openings(r).find(o => o.id === i); return battleScene.quest.takeOpening(o); }, [room, id]);
  const LINKS = [['stack-2', 'to-r1', 'stack-r1'], ['stack-r1', 'to-stack2', 'stack-2'], ['stack-5', 'to-r1', 'stack-r1'], ['stack-r1', 'to-stack5', 'stack-5'],
    ['stack-6', 'to-r2', 'stack-r2'], ['stack-r2', 'to-stack6', 'stack-6'], ['stack-8', 'to-r2', 'stack-r2'], ['stack-r2', 'to-stack8', 'stack-8'],
    ['frames-2', 'to-r1', 'frames-r1'], ['frames-r1', 'to-frames2', 'frames-2'], ['frames-5', 'to-r1', 'frames-r1'], ['frames-r1', 'to-frames5', 'frames-5'],
    ['frames-6', 'to-r2', 'frames-r2'], ['frames-r2', 'to-frames6', 'frames-6'], ['frames-8', 'to-r2', 'frames-r2'], ['frames-r2', 'to-frames8', 'frames-8'],
    ['giant-2', 'to-r1', 'giant-r1'], ['giant-r1', 'to-giant2', 'giant-2'], ['giant-5', 'to-r1', 'giant-r1'], ['giant-r1', 'to-giant5', 'giant-5'],
    ['giant-6', 'to-r2', 'giant-r2'], ['giant-r2', 'to-giant6', 'giant-6'], ['giant-8', 'to-r2', 'giant-r2'], ['giant-r2', 'to-giant8', 'giant-8']];
  for (const [from, id, to] of LINKS) {
    await jump(page, from, id === 'to-r2' && from === 'frames-6' ? id : ''); /* 畫廊第 6 房要站在霧牆那一側 */
    const went = await door(from, id);
    await inRoom(page, to).catch(() => assert.fail(from + '.' + id + ' 走不到 ' + to + '（takeOpening=' + went + '）'));
    await page.waitForTimeout(700);
    assert.equal(await run(page, () => battleScene.quest.key), to, from + '.' + id + ' 抵達後不會自己又走掉');
  }
});

test('大中小出口台往左是裂谷石橋：跳過洞口走到左緣', { timeout: 120000 }, async t => {
  const page = await open(t);
  await solve(page, 'ch1-stack', ['stack-2']);
  await jump(page, 'stack-2');
  const y = 470 - 350 * .9;
  await put(page, 345, y);
  await route(page, 'stack-2', [L(285, 130)], '跳過洞口');
  await walkOut(page, 'left', 'stack-r1');
});

for (const job of JOBS) test('上路（' + job + '）：六間的高處寶箱不靠二段跳拿得到', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  for (const room of RUN) {
    const [x, steps, y] = HIGH[room];
    await jump(page, room); await put(page, x, y); await route(page, room, steps, room + ' 上路');
    const at = await run(page, id => { const c = battleScene.quest.things.find(t => t.def.id === id).def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; }, room + '-chest');
    assert.ok(at[0] < 70 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
});

test('掉坑：每個坑都回得到石台上、只扣一點血、不會扣死', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const key of RUN) {
    await jump(page, key);
    const gaps = await run(page, () => battleScene.quest.data.gaps);
    for (const g of gaps) {
      await page.waitForFunction(() => battleScene.time.now > (battleScene.quest.run?.at ?? -1e9) + 1000);
      const before = await run(page, () => { battleScene.hp = battleScene.maxhp; battleScene.invulnUntil = 0; return battleScene.maxhp; });
      /* 坑中央可能有石墩：取坑裡第一段什麼都沒有的地方 */
      const drop = await run(page, g => { const d = battleScene.quest.data, has = x => (d.steps || []).some(s => x > s.x1 - 20 && x < s.x2 + 20 && s.top >= GROUND_Y) || d.things.some(t => t.type === 'run-crumble' && x > t.x1 - 20 && x < t.x2 + 20);
        for (let x = g.from + 30; x < g.to - 20; x += 5) if (!has(x)) return x; return null; }, g);
      if (drop === null) continue;
      await run(page, x => { const s = battleScene; s.hero.setPosition(x, GROUND_Y + 60); s.hero.setVelocity(0, 200); s.syncHeroBody(); s.quest.lastX = x; }, drop);
      await page.waitForFunction(() => { const s = battleScene; return s.hero.body.blocked.down && s.hero.body.bottom <= GROUND_Y + 2; }, null, { timeout: 10000 });
      const r = await run(page, () => ({ key: battleScene.quest.key, x: battleScene.hero.x, hp: battleScene.hp }));
      assert.equal(r.key, key); assert.ok(r.x < g.from || r.x > g.to, key + ' 回到坑外 ' + JSON.stringify([g, r]));
      assert.ok(r.hp >= before - Math.ceil(before * .08) && r.hp < before, key + ' 扣血 ' + r.hp + '/' + before);
    }
  }
});

test('怪分波出現：每間 5～8 隻、2～3 波', { timeout: 240000 }, async t => {
  const page = await open(t, { foes: true });
  for (const key of RUN) {
    await jump(page, key);
    await run(page, () => { battleScene.invulnUntil = 1e12; });
    const waves = await run(page, () => battleScene.quest.data.things.find(t => t.type === 'run-course').waves);
    const total = waves.reduce((n, w) => n + w.mobs.length, 0);
    assert.ok(total >= 5 && total <= 8 && waves.length >= 2 && waves.length <= 3, key + ' ' + total + ' 隻 ' + waves.length + ' 波');
    const count = () => run(page, () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length);
    for (const w of waves) { await put(page, (w.zone[0] + w.zone[1]) / 2); await page.waitForTimeout(900); }
    assert.ok(await count() >= total - 2, key + ' 走過三段，怪都出來了 ' + await count() + '/' + total);
  }
});

test('記得住的瞬間：塌橋、骨火、空畫框、倒影、落石都會發生', { timeout: 240000 }, async t => {
  const page = await open(t);
  await jump(page, 'stack-r1'); await put(page, 1400);
  await page.waitForFunction(() => battleScene.quest.thing('collapse').fired && battleScene.quest.thing('b1').state !== 'idle');
  await jump(page, 'stack-r2'); await put(page, 3060, 160);
  await page.waitForFunction(() => battleScene.quest.thing('ribs').lit >= 3);
  await jump(page, 'frames-r1'); await put(page, 1200);
  await page.waitForFunction(() => battleScene.quest.thing('gallery').woke);
  await jump(page, 'frames-r2'); await put(page, 300);
  await page.waitForFunction(() => battleScene.quest.thing('mirror').spikes.some(o => o.out));
  await jump(page, 'giant-r1'); await put(page, 800);
  await run(page, () => { battleScene.hp = battleScene.maxhp; });
  await page.waitForFunction(() => battleScene.quest.thing('stomp').stage === 'warn');
  const warned = await run(page, () => battleScene.quest.thing('stomp').rocks.every(r => r.shadow.visible && !r.g.visible));
  assert.ok(warned, '石頭落下以前，地上先有黑影');
  await page.waitForFunction(() => battleScene.quest.thing('stomp').stage === 'fall');
  await page.waitForFunction(() => battleScene.hp < battleScene.maxhp, null, { timeout: 5000 });
});

test('支線門口的寶箱要解開那一間才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'stack-4');
  const got = () => run(page, () => zoneWorld('ch1-stack').chests.includes('stack-4-chest'));
  await put(page, 150); await page.waitForTimeout(400); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900);
  assert.equal(await got(), false);
  await solve(page, 'ch1-stack', ['stack-2', 'stack-3', 'stack-4']); await jump(page, 'stack-4', 'to-5');
  await put(page, 150); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('ch1-stack').chests.includes('stack-4-chest'), null, { timeout: 10000 });
});

test('舊存檔與密語：新房、新寶箱往返一致；舊的短資料不會把新寶箱算成拿過', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const c = blankClass(), zone = () => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {} });
    const out = {};
    for (const [z, s] of [['ch1-stack', 'stack'], ['ch1-frames', 'frames'], ['ch1-giant', 'giant']]) {
      const data = zone(); data.solved = [s + '-2']; data.chests = [s + '-r1-chest', s + '-7-chest']; data.seen = [s + '-1', s + '-r2'];
      S.cls = '112';
      const state = { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: { ...c, castle: { v: 1, zone: z, room: s + '-r1', entry: '', rest: { zone: 'pro-01', room: 'court', id: 'court-rest' }, echoes: [], rewards: [], zones: { [z]: data } } } } };
      const castle = decodePass(encodePass(state).code).c.castle, back = castle.zones[z];
      out[s] = { solved: back.solved, chests: [...back.chests].sort(), seen: [...back.seen].sort() };
      const stale = passImplied(PASS_ZONES.find(x => x.id === z), true);
      out[s].stale = stale.chests.filter(id => /-r\d|-[47]-chest/.test(id));
    }
    return out;
  });
  for (const s of ['stack', 'frames', 'giant'])
    assert.deepEqual(r[s], { solved: [s + '-2'], chests: [s + '-7-chest', s + '-r1-chest'], seen: [s + '-1', s + '-r2'], stale: [] });
});
