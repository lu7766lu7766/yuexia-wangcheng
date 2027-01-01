/* v94 信使大廳跑圖房與取消回音門、歇腳門：資料、走得通（三職、無道具）、掉坑回得來、裂牆密境、寶箱、舊存檔 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const RUN = ['hall-r1', 'hall-r2', 'hall-r3', 'hall-r4'];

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
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = !foes; Lantern.off = true; pickJob(job); startGame();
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
        if (st.blade) return x >= st.until;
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
          /* 刀迎面盪過來才跳；刀往遠處盪時在後面等。69＝刀刃半寬＋受擊箱半寬 */
          const p = q.thing(st.blade).tip, now = performance.now(), v = st.px === undefined ? 0 : (p.x - st.px) / Math.max(8, now - st.pt) * 1000; st.px = p.x; st.pt = now;
          const gap = p.x - h.x, coming = v < -80;
          if (!floor) bot.right = true;
          else bot.right = gap < -69 || coming || gap > 130;
          if (floor && coming && gap > 45 && gap - 69 < (260 - v) * .15) { bot.jump = true; BattleInput.jumpTap = true; }
          else if (b.velocity.y > 0) bot.jump = false;
          if (h.x >= st.until && floor) { stop(); next(); }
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
const solve = (page, flags) => run(page, list => { const w = zoneWorld('pro-02'); w.solved = [...list]; delete w.puzzle; }, flags);
async function route(page, room, steps, label) {
  const r = await run(page, ([s, k]) => runSteps(s, k), [steps, room]);
  assert.ok(r.ok, label + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
  return r;
}
/* 邊緣：走過去；升降籠：站上去；洞：按著方向掉下去 */
async function walkOut(page, dir, to) {
  await run(page, d => { bot[d] = true; }, dir);
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}
/* 走到本房右端、往右走出去 */
const exitRight = async (page, to) => { await put(page, (await run(page, () => battleScene.quest.data.width || 1170)) - 90); await walkOut(page, 'right', to); };

/* 第 6 房左邊是破管：拿石座上的透明薄紗（主線能力，同一房拿得到）化霧飄過 */
async function claimMist(page) {
  await put(page, await run(page, () => battleScene.quest.thing('ability-mist').x));
  await page.waitForFunction(() => battleScene.quest.near()?.id === 'ability-mist');
  await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 40 && !(await run(page, () => abilityOwned('mist') && battleScene.quest.phase !== 'scene' && !QuestUi.open)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
  await run(page, () => battleScene.loadFormArt('mist'));
  await page.waitForFunction(() => abilityOwned('mist') && battleScene.quest.phase !== 'scene' && !QuestUi.open && !battleScene.quest.busy);
}
const moverX = (id, op, v) => `q.thing('${id}').ledge.x1${op}${v}`;
const spikesDone = id => `(()=>{const o=q.thing('${id}').out,r=!o&&window.seenOut==='${id}';window.seenOut=o?'${id}':window.seenOut==='${id}'?null:window.seenOut;return r})()`;
const R1 = [{ jump: 545, until: 720 }, { jump: 890, until: 1010 }, { jump: 1045, until: 1180 }, { jump: 1225, until: 1340 }, { jump: 1385, until: 1500 }, { jump: 1535, until: 1650 }, { jump: 1672, until: 1740 },
  { to: 1760 }, { blade: 'blade1', until: 2240 }, { blade: 'blade2', until: 2750 }, { jump: 2775, until: 2870 }, { jump: 2915, until: 3040 }, { jump: 3095, until: 3200 }];
const R1_UP = [{ jump: 385, until: 460 }, { jump: 525, until: 640 }, { jump: 712, until: 840 }, { jump: 872, until: 1000 }, { jump: 1032, until: 1160 },
  { jump: 1188, until: 1350 }, { wait: "q.thing('ferry').ledge.x1<1462&&q.thing('ferry').ledge.top>245" }, { jump: 1405, until: 1500 },
  { wait: "q.thing('ferry').ledge.x1>1525" }, { jump: 1600, until: 1715 }];
const R2 = [{ to: 520 }, { wait: moverX('ferryA', '<', 602) }, { jump: 535, until: 660 }, { wait: moverX('ferryA', '>', 775) + '&&' + moverX('ferryB', '<', 935) }, { jump: 850, until: 990 },
  { wait: moverX('ferryB', '>', 1030) }, { jump: 1110, until: 1230 }, { to: 1270 }, { wait: spikesDone('sp1') }, { to: 1490 }, { wait: spikesDone('sp2') }, { to: 1860 },
  { wait: moverX('ferryC', '<', 1930) }, { jump: 1880, until: 1990 }, { wait: moverX('ferryC', '>', 2045) }, { jump: 2160, until: 2290 }, { to: 2520 }];
const R2_UP = [{ jump: 345, until: 440 }, { jump: 480, until: 640 }, { wait: "q.thing('lift').ledge.top>245" }, { jump: 680, until: 860 }, { wait: "q.thing('lift').ledge.top<171" }, { jump: 895, until: 1060 }];
const R3 = [{ jump: 2500, dir: 'left', until: 2310 }, { to: 1720 }, { jump: 1698, dir: 'left', until: 1610 }, { jump: 1560, dir: 'left', until: 1460 }, { to: 1010 },
  { jump: 985, dir: 'left', until: 870 }, { jump: 825, dir: 'left', until: 720 }, { to: 560 }];
const R3_UP = [{ jump: 2305, dir: 'left', until: 2200 }, { jump: 2165, dir: 'left', until: 2050 }, { jump: 1995, dir: 'left', until: 1860 }, { jump: 1812, dir: 'left', until: 1680 },
  { jump: 1632, dir: 'left', until: 1500 }, { jump: 1452, dir: 'left', until: 1300 }, { jump: 1232, dir: 'left', until: 1100 }];
const R4 = [{ to: 2115 }, { wait: spikesDone('s1') }, { to: 1920 }, { wait: spikesDone('s2') }, { to: 1690 }, { wait: spikesDone('s3') }, { to: 1420 }, { jump: 1345, dir: 'left', until: 1150 },
  { to: 1105 }, { wait: spikesDone('s4') }, { to: 915 }, { wait: spikesDone('s5') }, { to: 620 }, { wait: spikesDone('s6') }, { to: 160 }];

test('資料：Castle.check() 為空；沒有回音門、沒有按上的歇腳門；歇腳間走通路、每區都走得到', async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const rest = new Set(), bad = [], into = [];
    for (const z of Object.values(Castle.zones)) for (const room of Object.values(z.rooms)) { if (room.kind === 'rest') rest.add(room.id); if (room.echoId) bad.push('回音門 ' + room.id); }
    for (const [k, data] of Object.entries(ZONES.rooms)) for (const d of data.things || []) {
      if (d.type === 'echo') bad.push('回音門機關 ' + k);
      if (d.type === 'door' && rest.has(d.to)) bad.push('按上的歇腳門 ' + k + '.' + d.id);
    }
    for (const z of Object.values(Castle.zones)) for (const k of Object.keys(z.rooms)) for (const o of Castle.openings(k))
      if (rest.has(o.to)) { into.push(k + '→' + o.to); if (o.pass !== 'hole') bad.push('歇腳間入口的走法不對 ' + k + '.' + o.id); } /* v95 全部改成走得通的缺口 */
    return { check: Castle.check(), bad, into: into.sort(), echoPart: !!ZONE_PARTS.echo, run: ['hall-r1', 'hall-r2', 'hall-r3', 'hall-r4'].filter(k => Castle.roomDef(k)?.built) };
  });
  assert.deepEqual(r, { check: [], bad: [], into: ['ch1-fork→ch1-rest', 'court→court-rest', 'stack-8→ch1-rest', 'trunk-hall→rest', 'water3→court-rest'], echoPart: false, run: RUN });
});

test('跳躍上限：坑扣掉移動平台與崩落石台後最寬 ≤190；每一階比下面高 ≤118', async t => {
  const page = await open(t);
  const bad = await run(page, rooms => rooms.flatMap(key => {
    const d = ZONES.rooms[key], out = [];
    const spans = d.things.filter(t => t.type === 'run-crumble' || t.type === 'run-mover').map(t => ({ x1: Math.min(t.x1, t.x1 + (t.to?.x || 0)), x2: Math.max(t.x2, t.x2 + (t.to?.x || 0)), top: t.top ?? GROUND_Y, low: t.to?.top ?? t.top ?? GROUND_Y }));
    for (const g of d.gaps) {
      let at = g.from;
      for (const s of spans.filter(s => s.top >= GROUND_Y && s.x2 > g.from && s.x1 < g.to).sort((a, b) => a.x1 - b.x1)) { if (s.x1 - at > 190) out.push(key + ' 坑 ' + at + '→' + s.x1); at = Math.max(at, s.x2); }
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
      for (const p of [...left]) if (reach.some(q => hi(q) - lo(p) <= 118 && q.x1 <= p.x2 + 190 && q.x2 >= p.x1 - 190)) { reach.push(p); left.splice(left.indexOf(p), 1); grew = true; }
    }
    for (const p of left) out.push(key + ' 上不去的台 x' + p.x1 + ' y' + p.top);
    return out;
  }), RUN);
  assert.deepEqual(bad, []);
});

for (const job of JOBS) test('走跑圖路線到守衛（' + job + '，無道具、不解 3／4／7）', { timeout: 300000 }, async t => {
  const page = await open(t, { job });
  await solve(page, ['hall-2', 'hall-5', 'hall-pipe', 'hall-ambush', 'hall-8', 'hall-bird', 'hall-r3']); /* 信鳥的兩道石門另外測（bird-post-v96） */
  assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
  await jump(page, 'hall-1'); await exitRight(page, 'hall-2'); await exitRight(page, 'hall-r1');
  await put(page, 120); await route(page, 'hall-r1', R1, '甲地面');
  await run(page, () => { bot.jump = true; BattleInput.jumpTap = true; bot.right = true; });
  try { await inRoom(page, 'hall-r2'); } finally { await run(page, () => stop()); }
  await route(page, 'hall-r2', R2, '乙地面'); await run(page, () => { bot.right = true; });
  /* v95 升降籠拆掉：走到橋盡頭掉下缺口 */
  await page.waitForFunction(() => battleScene.quest.key !== 'hall-r2' || battleScene.passageSlide, null, { polling: 'raf' }); await run(page, () => stop());
  await inRoom(page, 'hall-5');
  await put(page, 1270, 440); await inRoom(page, 'hall-6');
  await claimMist(page);
  await put(page, 270); await page.keyboard.press('Digit3'); await page.waitForFunction(() => battleScene.form === '霧');
  await run(page, () => { bot.left = true; }); await page.waitForFunction(() => battleScene.hero.x < 110, null, { polling: 'raf' }); await run(page, () => stop());
  await page.keyboard.press('Digit3'); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down);
  await walkOut(page, 'left', 'hall-7');
  await put(page, 1420); await inRoom(page, 'hall-r3'); /* v95 站到缺口上掉下去 */
  await put(page, 2620); await route(page, 'hall-r3', R3, '丙地面'); await run(page, () => { bot.left = true; });
  /* v95 左端三階石台跳回總收發間 */
  await run(page, () => stop());
  /* 路上會被吊燈砸回低一層：自動玩家只看左右位置，沒站上最高那階就跟人一樣再爬一次 */
  for (let i = 0; i < 3; i++) {
    await route(page, 'hall-r3', [{ to: 690 }, { jump: 660, dir: 'left', until: 580 }, { jump: 495, dir: 'left', until: 400 }, { jump: 405, until: 440 }, { to: 420 }], '丙左端石台');
    if (await run(page, () => battleScene.hero.body.bottom < 150)) break;
  }
  assert.ok(await run(page, () => battleScene.hero.body.bottom < 150), '爬到最高那階石台');
  await run(page, () => { bot.jump = true; BattleInput.jumpTap = true; });
  try { await inRoom(page, 'hall-8'); } finally { await run(page, () => stop()); }
  await put(page, 90); await walkOut(page, 'left', 'hall-9');
  assert.equal(await run(page, () => zoneWorld('pro-02').solved.some(f => ['hall-3', 'hall-4', 'hall-7'].includes(f))), false);
});

for (const job of JOBS) test('走支線路線（' + job + '）：甲→3→4→5、7→8，照樣走得到', { timeout: 180000 }, async t => {
  const page = await open(t, { job });
  await solve(page, ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-pipe', 'hall-ambush', 'hall-7', 'hall-8']);
  await jump(page, 'hall-r1'); await put(page, 3410); await walkOut(page, 'right', 'hall-3');
  await exitRight(page, 'hall-4'); await exitRight(page, 'hall-5');
  await jump(page, 'hall-7'); await put(page, 90); await walkOut(page, 'left', 'hall-8');
});

for (const job of JOBS) test('上路（' + job + '）：三間的高處寶箱不靠二段跳拿得到', { timeout: 240000 }, async t => {
  const page = await open(t, { job });
  await solve(page, ['hall-bird', 'hall-r3']);
  for (const [room, x, steps, chest] of [['hall-r1', 300, R1_UP, 'hall-r1-chest'], ['hall-r2', 330, R2_UP, 'hall-r2-chest'], ['hall-r3', 2320, R3_UP, 'hall-r3-chest']]) {
    await jump(page, room); await put(page, x); await route(page, room, steps, room + ' 上路');
    const at = await run(page, id => { const c = battleScene.quest.things.find(t => t.def.id === id).def; return [Math.abs(battleScene.hero.x - c.x), Math.abs(battleScene.hero.body.bottom - (c.base ?? GROUND_Y))]; }, chest);
    assert.ok(at[0] < 110 && at[1] < 20, room + ' 站得到寶箱前 ' + at);
  }
});

test('丁密境：裂牆打三下進得去、地刺走到底、原路出得來', { timeout: 180000 }, async t => {
  const page = await open(t);
  await jump(page, 'hall-r3', 'to-hall7'); await put(page, 270);
  await run(page, () => { bot.left = true; }); await page.waitForTimeout(400); await run(page, () => stop());
  assert.equal(await run(page, () => battleScene.quest.key), 'hall-r3', '牆沒打破過不去');
  for (let i = 0; i < 8 && !(await run(page, () => battleScene.quest.done('hall-wall'))); i++) { await page.keyboard.press('KeyZ'); await page.waitForTimeout(450); }
  assert.equal(await run(page, () => battleScene.quest.done('hall-wall')), true);
  await walkOut(page, 'left', 'hall-r4');
  await put(page, 2300); await route(page, 'hall-r4', R4, '丁地刺');
  await put(page, 2300); await walkOut(page, 'right', 'hall-r3');
  assert.equal(await run(page, () => battleScene.quest.walls.some(w => w.on && w.x === 200)), false, '回來時牆已經開著');
});

test('掉坑與陷阱：每個坑都回得到石台上、只扣一點血、不會扣死', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const key of RUN) {
    await jump(page, key);
    const gaps = await run(page, () => battleScene.quest.data.gaps);
    for (const g of gaps) {
      const before = await run(page, () => { battleScene.hp = battleScene.maxhp; battleScene.invulnUntil = 0; return battleScene.maxhp; });
      await page.waitForTimeout(1000);
      await run(page, x => { const s = battleScene; s.hero.setPosition(x, GROUND_Y + 60); s.hero.setVelocity(0, 200); s.syncHeroBody(); s.quest.lastX = x; }, (g.from + g.to) / 2);
      await page.waitForFunction(() => { const s = battleScene; return s.hero.body.blocked.down && s.hero.body.bottom <= GROUND_Y + 2; }, null, { timeout: 10000 });
      const r = await run(page, () => ({ key: battleScene.quest.key, x: battleScene.hero.x, hp: battleScene.hp }));
      assert.equal(r.key, key); assert.ok(r.x < g.from || r.x > g.to, key + ' 回到坑外 ' + JSON.stringify([g, r]));
      assert.ok(r.hp >= before - Math.ceil(before * .08) && r.hp < before, key + ' 扣血 ' + r.hp + '/' + before);
    }
    await page.waitForTimeout(1000);
    await run(page, x => { const s = battleScene; s.hp = 1; s.invulnUntil = 0; s.hero.setPosition(x, GROUND_Y + 60); s.syncHeroBody(); }, (gaps[0].from + gaps[0].to) / 2);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom <= GROUND_Y + 2, null, { timeout: 10000 });
    assert.deepEqual(await run(page, () => [battleScene.hp, battleScene.dead]), [1, false], key);
  }
});

test('怪分波出現：每間 10～20 隻、進房時不會一次全出來', { timeout: 180000 }, async t => {
  const page = await open(t, { foes: true });
  for (const key of RUN) {
    await jump(page, key);
    await run(page, () => { battleScene.invulnUntil = 1e12; });
    const waves = await run(page, () => battleScene.quest.data.things.find(t => t.type === 'run-course').waves);
    const total = waves.reduce((n, w) => n + w.mobs.length, 0);
    assert.ok(total >= 10 && total <= 20 && waves.length >= 3 && waves.length <= 4, key + ' ' + total + ' 隻 ' + waves.length + ' 波');
    const count = () => run(page, () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length);
    /* 站的地方 200 以內的不會生在臉上，不算進來 */
    const due = waves.reduce((n, w) => n + w.mobs.filter(m => Math.abs(m[0] - (w.zone[0] + w.zone[1]) / 2) > 200).length, 0);
    for (const w of waves) { await put(page, (w.zone[0] + w.zone[1]) / 2); await page.waitForTimeout(900); }
    assert.ok(await count() >= due - 2, key + ' 走過三段，怪都出來了 ' + await count() + '/' + due + '（共 ' + total + '）' + ' ' + await run(page, () => battleScene.mobs.getChildren().map(m => m.getData('kind') + '@' + (m.x | 0) + (m.active && !m.getData('dead') ? '' : '死')).join(' ')));
  }
});

test('支線門口的寶箱要解開第 4 房才打得開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await jump(page, 'hall-4');
  const open4 = () => run(page, () => zoneWorld('pro-02').chests.includes('hall-4-chest'));
  await put(page, 330); await page.waitForTimeout(400); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(900);
  assert.equal(await open4(), false);
  await solve(page, ['hall-2', 'hall-3', 'hall-4']); await jump(page, 'hall-4', 'to-hall3');
  await put(page, 330); await page.waitForTimeout(500); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-02').chests.includes('hall-4-chest'), null, { timeout: 10000 });
});

test('舊存檔與密語：舊的歇腳門代號、舊歇腳點讀得進來；新房、裂牆、新寶箱往返一致', { timeout: 180000 }, async t => {
  const page = await open(t);
  for (const [room, at] of [['court', 'rest'], ['trunk-hall', 'restDoor'], ['trunk-hall', 'to-rest'], ['ch1-fork', 'to-rest']]) {
    if (room === 'ch1-fork') await run(page, () => Gates.entered.add(S.cls + '/ch1-boss'));
    await jump(page, room, at); await page.waitForTimeout(600);
    assert.equal(await run(page, () => battleScene.quest.key), room, room + '@' + at + ' 不會一進房又搭籠子走掉');
  }
  const r = await run(page, () => {
    const old = Castle.validCastleWorld({ v: 1, zone: 'pro-01', room: 'court', entry: 'rest', rest: { zone: 'pro-01', room: 'court', id: 'court-rest' }, echoes: ['echo-court'], rewards: [], zones: {} });
    const c = blankClass(), zone = id => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {} });
    const hall = zone(), city = zone();
    hall.solved = ['hall-2', 'hall-wall']; hall.chests = ['hall-r1-chest', 'hall-r3-chest', 'hall-4-chest']; hall.seen = ['hall-r1', 'hall-r4'];
    city.solved = ['bridge']; city.seen = ['bridge', 'court', 'court-rest'];
    c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: { zone: 'pro-01', room: 'court-rest', id: 'court-rest' }, echoes: ['echo-trunk'], rewards: [], zones: { 'pro-01': city, 'pro-02': hall } };
    const out = [];
    for (const id of ['pro-02', 'pro-01']) {
      S.cls = '112'; const state = { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: { ...c, castle: { ...c.castle, zone: id === 'pro-02' ? 'pro-02' : 'trunk', room: id === 'pro-02' ? 'hall-2' : 'trunk-hall' } } } };
      const back = decodePass(encodePass(state).code).c.castle;
      out.push({ rest: back.rest.room, echoes: back.echoes, solved: [...back.zones[id].solved].sort(), chests: [...(back.zones[id].chests || [])].sort(), seen: [...back.zones[id].seen].sort() });
    }
    return { old: old.rest.room, out };
  });
  assert.equal(r.old, 'court-rest');
  assert.deepEqual(r.out[0], { rest: 'court-rest', echoes: ['echo-trunk'], solved: ['hall-2', 'hall-wall'], chests: ['hall-4-chest', 'hall-r1-chest', 'hall-r3-chest'], seen: ['hall-r1', 'hall-r4'] });
  assert.deepEqual([r.out[1].seen, r.out[1].rest], [['bridge', 'court', 'court-rest'], 'court-rest']);
});
