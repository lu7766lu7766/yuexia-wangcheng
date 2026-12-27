/* v83 內門機房三房（光＋鐘、水＋光、水＋光＋鐘）：有解、最短步數、不會走進死路、狀態表和實機一致、跳不過、離房重進與存檔 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

/* ===== 純邏輯狀態表：每一房有哪些狀態、哪些動作、什麼時候算解開 ===== */
const turn = v => (v + 1) % 3, push = (s, d) => (!s.full && s.slot + d >= 0 && s.slot + d <= 2 ? { slot: s.slot + d } : {});
const ROOMS = {
  engine1: {
    init: { m1: 0, m2: 0, up: false },
    acts: {
      m1: s => ({ m1: turn(s.m1) }), m2: s => ({ m2: turn(s.m2) }),
      bell: () => ({ up: true }), wait: () => ({ up: false }), reset: () => ({ m1: 0, m2: 0, up: false }),
    },
    rule: () => ({}), solved: s => s.up && s.m1 === 2 && s.m2 === 2,
  },
  engine2: {
    init: { full: true, slot: 2, chain: false, m1: 0, m2: 0 },
    acts: {
      valve: s => ({ full: !s.full }), left: s => push(s, -1), right: s => push(s, 1),
      m1: s => (s.chain ? { m1: turn(s.m1) } : {}), m2: s => ({ m2: turn(s.m2) }),
      reset: () => ({ full: true, slot: 2, m1: 0, m2: 0 }),
    },
    rule: s => (s.full && s.slot === 0 ? { chain: true } : {}), solved: s => s.chain && s.m1 === 2 && s.m2 === 2 && !s.full,
  },
  engine3: {
    init: { full: true, slot: 0, m1: 0, m2: 0, up: false, locked: false },
    acts: {
      valve: s => ({ full: !s.full }), left: s => push(s, -1), right: s => push(s, 1),
      m1: s => ({ m1: turn(s.m1) }), m2: s => ({ m2: turn(s.m2) }),
      bell: s => (!s.locked && !s.full && s.m1 === 1 ? { up: true } : {}), wait: s => (s.locked ? {} : { up: false }),
      reset: s => ({ full: true, slot: 0, m1: 0, m2: 0, up: s.locked }),
    },
    rule: s => (s.up && s.full && s.slot === 2 ? { locked: true } : {}), solved: s => s.locked && s.m1 === 2 && s.m2 === 2,
  },
};
const step = (room, state, act) => { const next = { ...state, ...room.acts[act](state) }; return { ...next, ...room.rule(next) }; };
const id = s => JSON.stringify(s);
function explore(room) {
  const depth = new Map([[id(room.init), 0]]), back = new Map(), queue = [room.init], goals = [];
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i];
    if (room.solved(s)) { goals.push(id(s)); continue; }
    for (const act in room.acts) {
      const n = step(room, s, act), k = id(n);
      if (!back.has(k)) back.set(k, []); back.get(k).push(id(s));
      if (!depth.has(k)) { depth.set(k, depth.get(id(s)) + 1); queue.push(n); }
    }
  }
  const ok = new Set(goals), stack = [...goals];
  while (stack.length) for (const from of back.get(stack.pop()) || []) if (!ok.has(from)) { ok.add(from); stack.push(from); }
  return { states: depth.size, shortest: Math.min(...goals.map(k => depth.get(k))), stuck: [...depth.keys()].filter(k => !ok.has(k)) };
}

test('v83 機房狀態表：三房都有解、最短步數夠、任何走得到的狀態都還解得開', () => {
  const need = { engine1: 4, engine2: 8, engine3: 9 };
  for (const [key, room] of Object.entries(ROOMS)) {
    const r = explore(room);
    assert.ok(r.shortest >= need[key], key + ' 最短 ' + r.shortest);
    assert.deepEqual(r.stuck, [], key + ' 有死路');
  }
  assert.deepEqual(Object.values(ROOMS).map(r => explore(r).shortest), [5, 9, 9]);
});

/* 固定亂數，結果每次一樣 */
const random = seed => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

test('v83 機房亂操作：隨便走、隨便按 60 秒，二、三房幾乎過不了', t => {
  const at = { engine1: { m1: 290, m2: 440, bell: 840, reset: 720 }, engine2: { m2: 230, reset: 360, m1: 347, crate: 615, valve: 810 }, engine3: { m2: 285, m1: 400, crate: 595, valve: 790, bell: 905, reset: 1015 } };
  const rate = {};
  for (const [key, room] of Object.entries(ROOMS)) {
    let passed = 0;
    for (let run = 0; run < 20; run++) {
      const rnd = random(run * 977 + key.charCodeAt(6)), spots = Object.entries(at[key]);
      let s = room.init, x = 60, clock = 0, until = 0;
      while (clock < 60) {
        const [name, to] = spots[Math.floor(rnd() * spots.length)];
        clock += Math.abs(to - x) / 280 + (name === 'valve' ? 1.5 : .6); x = to; /* 走過去＋按一下（放水要等水到位） */
        if (s.up && !s.locked && clock > until) s = { ...s, up: false };
        const act = name === 'crate' ? (rnd() < .5 ? 'left' : 'right') : name, was = s.up;
        s = step(room, s, act);
        if (act === 'bell' && s.up && !was) until = clock + (key === 'engine1' ? 3.6 + 6 : 2.4 + 12);
        if (room.solved(s)) { passed++; break; }
      }
    }
    rate[key] = passed;
  }
  t.diagnostic('亂操作 60 秒 × 20 次的通過次數：' + JSON.stringify(rate));
  assert.ok(rate.engine2 <= 1 && rate.engine3 <= 1, JSON.stringify(rate));
});

/* ===== 實機 ===== */
const HARNESS = () => {
  window.T = {
    now: 0,
    freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
    step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) { battleScene?.clearHitstop(); phaserGame.step(T.now += ms, ms); } return 'ok'; },
    put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); if (s.quest) s.quest.lastX = x; },
    q: () => battleScene.quest, o: id => battleScene.quest.thing(id),
    act(id, frames = 3) { const o = T.o(id); o.readyAt = 0; o.act(); T.step(frames); },
    shove(dir) { const c = T.o('crate'); T.put(c.x - dir * 50); c.readyAt = 0; c.act(); T.step(40); },
    ring() { const o = T.o('reset'); o.readyAt = 0; o.use(); T.step(60); },
    /* 照狀態表的一個動作做一次 */
    play(name) {
      const L = T.o('lift'); if (L && L.left !== null) L.left = 500; /* 比對時不讓倒數自己走完，只有 wait 會 */
      if (name === 'm1' || name === 'm2') T.act(name);
      else if (name === 'valve') T.act(name, 170);
      else if (name === 'left' || name === 'right') T.shove(name === 'left' ? -1 : 1);
      else if (name === 'bell') T.act(name, 280);
      else if (name === 'wait') { if (L.left !== null) L.left = .01; T.step(280); }
      else T.ring();
      T.step(10);
    },
    state() {
      const q = T.q(), o = id => q.thing(id), done = f => zoneWorld().solved.includes(f), L = o('lift'), out = {};
      if (o('pool')) { out.full = o('pool').full; out.slot = o('crate').slot; }
      if (q.key === 'engine2') out.chain = done('engine2-chain');
      out.m1 = o('m1').index; out.m2 = o('m2').index;
      if (L) out.up = L.target === L.high;
      if (q.key === 'engine3') out.locked = done('engine3-lock');
      return out;
    },
  };
};
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
const run = (page, fn, arg) => page.evaluate(fn, arg);
async function open(t, { job = 'builder', start = true, phone = null } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: phone ? { width: phone[0], height: phone[1] } : { width: 1280, height: 720 }, hasTouch: !!phone, isMobile: !!phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(HARNESS);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; });
  if (start) {
    await run(page, async job => { await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
    await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
    await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge');
    await run(page, () => { zoneWorld().solved.push('bridge', 'gate'); zoneWorld().keys.push('drop', 'moon', 'bell'); save(true); });
  }
  return page;
}
/* 重進同一間房時要等到新的那一份房間，舊的先做記號 */
async function go(page, key, at = 'back') { await run(page, ([k, at]) => { T.wake(); if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, at); }, [key, at]); await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old); await inRoom(page, key); await run(page, () => T.freeze()); }
const solved = page => run(page, () => zoneWorld().solved.filter(f => f.startsWith('engine')));

test('v83 機房狀態表和實機一致：每房十條隨機動作序列', { timeout: 400000 }, async t => {
  const page = await open(t);
  await run(page, () => { for (const k of ['engine1', 'engine2', 'engine3']) if (ZONES.rooms[k].secs) ZONES.rooms[k].secs = [600, 600]; });
  let solvedRuns = 0;
  for (const [key, room] of Object.entries(ROOMS)) {
    for (let n = 0; n < 10; n++) {
      const rnd = random(31 * n + 7 + key.charCodeAt(6)), names = Object.keys(room.acts), acts = [];
      /* 前兩條照最短解走到底，其餘亂走 */
      const best = { engine1: ['m1', 'm1', 'm2', 'm2', 'bell'], engine2: ['valve', 'left', 'left', 'valve', 'm1', 'm1', 'valve', 'm2', 'm2'], engine3: ['valve', 'right', 'right', 'm1', 'bell', 'valve', 'm1', 'm2', 'm2'] }[key];
      if (n < 2) acts.push(...best); else { if (n < 6) acts.push(...best.slice(0, 2 + n)); for (let i = 0; i < 12; i++) acts.push(names[Math.floor(rnd() * names.length)]); }
      await go(page, 'court', 'toBridge'); /* 先離開：舊房間的光還照著，清掉旗標會立刻又解一次 */
      await run(page, () => { zoneWorld().solved = zoneWorld().solved.filter(f => !f.startsWith('engine')); });
      await go(page, key);
      await run(page, () => { battleScene.hurtHero = () => {}; });
      let s = room.init;
      for (const [i, act] of acts.entries()) {
        s = step(room, s, act);
        const got = await run(page, a => { T.play(a); return [T.state(), zoneWorld().solved.includes(T.q().data.solve)]; }, act);
        assert.deepEqual(got, [s, room.solved(s)], key + ' 第 ' + n + ' 條第 ' + i + ' 步 ' + acts.slice(0, i + 1).join(' '));
        if (room.solved(s)) { solvedRuns++; break; }
      }
    }
  }
  assert.ok(solvedRuns >= 6, '走到解開的序列 ' + solvedRuns);
});

test('v83 機房三防跳過：先調好鏡子再敲鐘、直接轉斜上都不算；沒光鐘敲不響；沒扣住前石罩擋著', { timeout: 150000 }, async t => {
  const page = await open(t); await go(page, 'engine3');
  const r = await run(page, () => {
    const out = {};
    T.act('m1'); T.act('m1'); /* 直接轉斜上 */
    T.act('m2'); T.act('m2'); T.act('bell', 5); out.dark = [$('tutorialMsg').textContent, T.o('lift').left];
    T.play('valve'); T.act('m1'); T.act('m1'); out.index = T.o('m1').index; /* 回到照小光石 */
    T.act('bell', 200); T.act('m1'); T.step(20); /* 升降台上來了，馬上把地上鏡子轉斜上 */
    out.up = [T.o('lift').ledge.top, T.o('eye').lit, zoneWorld().solved.includes('engine3'), T.o('m2').index, T.o('light').path.length];
    T.o('lift').left = .01; T.step(280); out.after = [T.o('lift').ledge.top, T.o('lift').locked, zoneWorld().solved.filter(f => f.startsWith('engine'))];
    return out;
  });
  assert.match(r.dark[0], /沒有光/); assert.equal(r.dark[1], null); assert.equal(r.index, 1);
  assert.deepEqual(r.up, [345, false, false, 2, 4]); assert.deepEqual(r.after, [470, null, []]);
  /* 早一點放水（升降台還沒到頂）也扣得住 */
  const early = await run(page, () => { T.ring(); T.play('valve'); T.play('right'); T.play('right'); T.act('m1'); T.act('bell', 20); T.act('valve', 200); return [T.o('lift').locked, zoneWorld().solved.includes('engine3-lock')]; });
  assert.deepEqual(early, [345, true]);
});

test('v83 機房跳不過：人＋二段跳、狼、霧、蝠都過不了石門；鎖住的鏡子跳上去也敲不動', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const [room, wall] of [['engine1', 1065], ['engine2', 1065], ['engine3', 1075]]) {
    await go(page, room);
    await run(page, () => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))));
    const far = await run(page, () => {
      const s = battleScene, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true;
      for (const form of ['蝙蝠', '霧', '狼', '人']) {
        T.put(900); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; if (form !== '人') { s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); }
        let max = 0; BattleInput.axisX = 1; if (form === '蝙蝠') BattleInput.axisY = -1;
        for (let i = 0; i < 200; i++) { s.mana = 100; if (form === '人' && i % 25 === 0) BattleInput.jumpTap = true; T.step(); max = Math.max(max, s.hero.x); }
        BattleInput.axisX = BattleInput.axisY = 0; out[form] = Math.round(max); if (s.form !== '人') s.revertForm('toggle'); T.step(90);
      }
      AIR_JUMP.trial = false; return out;
    });
    for (const [form, x] of Object.entries(far)) assert.ok(x < wall - 30, room + ' ' + form + ' 到了 ' + x);
    assert.equal(await run(page, () => T.q().key), room);
    assert.deepEqual(await solved(page), [], room);
  }
  await go(page, 'engine2');
  const lock = await run(page, () => { T.put(347, 285); T.step(10); T.act('m1'); return [T.o('m1').index, T.o('m1').mark(), $('tutorialMsg').textContent]; });
  assert.deepEqual(lock.slice(0, 2), [0, 'shut']); assert.match(lock[2], /鐵鍊/);
});

test('v83 機房離房重進、歸位、降幀、切分頁：沒解的回到初始，扣住和解開的照樣子擺', { timeout: 250000 }, async t => {
  const page = await open(t); await go(page, 'engine3');
  await run(page, () => { T.play('valve'); T.play('right'); T.act('m1'); });
  await go(page, 'engine2', 'next'); await go(page, 'engine3');
  assert.deepEqual(await run(page, () => T.state()), ROOMS.engine3.init);
  await run(page, () => { T.play('valve'); T.play('right'); T.play('right'); T.act('m1'); T.ring(); T.step(90); });
  assert.deepEqual(await run(page, () => T.state()), ROOMS.engine3.init, '歸位鈴');
  /* 切分頁：時間跳很久，倒數不會一下子用完 */
  const away = await run(page, () => {
    T.play('valve'); T.play('right'); T.play('right'); T.act('m1'); T.act('bell', 30);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
    T.now += 60000;
    delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); T.step(2);
    return T.o('lift').left;
  });
  assert.ok(away > 11, '切回來倒數還有 ' + away);
  /* 一秒只有十二幀也扣得住、照得到 */
  const slow = await run(page, () => {
    T.act('valve', 1); T.step(60, 1000 / 12);
    const locked = [T.o('lift').locked, T.o('plate').pressed()];
    T.act('m1'); T.put(285, 345); T.act('m2'); T.act('m2'); T.step(40, 1000 / 12); return locked;
  });
  assert.deepEqual(slow, [345, true]);
  assert.deepEqual(await solved(page), ['engine3-lock', 'engine3']);
  await go(page, 'engine2', 'next'); await go(page, 'engine3'); await run(page, () => T.step(60));
  assert.deepEqual(await run(page, () => [T.o('lift').ledge.top, T.o('lift').locked, T.o('m1').index, T.o('m2').index, T.o('crate').slot, T.o('stone').open, T.o('claws').shut]), [345, 345, 2, 2, 2, true, true]);
});

test('v83 機房存檔、寶箱、密語與貼圖：重新整理回到原房，換一台用密語還在，離開城門就放掉貼圖', { timeout: 250000 }, async t => {
  const page = await open(t); await go(page, 'engine2');
  await run(page, () => { T.play('valve'); T.play('left'); T.play('left'); T.play('valve'); T.put(457, 285); T.step(10); const c = T.o('engine-chest'); c.use(); T.step(60); });
  const before = await run(page, () => { save(true); const w = zoneWorld(); return { solved: [...w.solved].sort(), chests: [...w.chests], code: encodePass(JSON.parse(localStorage.getItem(AUTO_STORE)).data).code }; });
  assert.ok(before.solved.includes('engine2-chain') && before.chests.includes('engine-chest'), JSON.stringify(before));
  assert.equal(before.code.replace(/-/g, '').length, 52);
  await run(page, () => { T.wake(); sessionStorage.removeItem('wangcheng-autoreload-at'); });
  await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => preloadState.done); await page.evaluate(HARNESS);
  await inRoom(page, 'engine2'); await run(page, () => T.freeze());
  assert.deepEqual(await run(page, () => [T.o('m1').mark(), [...zoneWorld().solved].sort(), T.o('plate').pressed()]), ['new', before.solved, false]);
  const other = await open(t, { start: false });
  await other.click('#btnLoad'); await other.fill('#passInput', before.code); await other.press('#passInput', 'Enter'); await other.click('#passConfirm');
  await other.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && !enteringExplore, null, { timeout: 30000 });
  const got = await run(other, () => { const w = S.quest['pro-01'].world; return [[...w.solved].sort(), w.chests]; });
  assert.deepEqual(got, [before.solved, before.chests]);
  await run(page, () => { T.wake(); leaveQuest(); });
  await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && !enteringExplore, null, { timeout: 30000 });
  assert.deepEqual(await run(page, () => battleScene.textures.getTextureKeys().filter(k => k.startsWith('z-'))), []);
});

test('v83 城門接機房：開門後走進機房，三房解完大門直通守衛廳、旁邊留一扇回機房的門；舊存檔直接進守衛廳', { timeout: 200000 }, async t => {
  const page = await open(t); await go(page, 'court', 'toBridge');
  const look = () => run(page, () => { const q = T.q(); T.step(10); return [q.goal(), q.words(q.thing('gate').def.to), !!q.thing('toEngine').use]; });
  assert.deepEqual(await look(), ['目標：走進內門機房', 'engine1', false]);
  await run(page, () => { T.wake(); T.put(965); T.q().use(T.o('gate')); }); await inRoom(page, 'engine1');
  await run(page, () => { zoneWorld().solved.push('engine1', 'engine2-chain', 'engine2', 'engine2-fight', 'engine3-lock', 'engine3'); save(true); });
  await go(page, 'court', 'toBridge');
  assert.deepEqual(await look(), ['目標：走進守衛廳', 'square', true]);
  await run(page, () => { T.wake(); T.put(T.o('toEngine').x); T.q().use(T.o('toEngine')); }); await inRoom(page, 'engine1');
  await run(page, () => { zoneWorld().solved = ['bridge', 'gate']; S.lit = ['pro-01']; save(true); });
  await go(page, 'court', 'toBridge');
  assert.deepEqual((await look()).slice(1), ['square', true]);
});
