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
  const at = { engine1: { m1: 290, m2: 440, bell: 840, reset: 720 }, engine2: { m2: 230, reset: 360, m1: 347, crate: 615, valve: 820 }, engine3: { m2: 285, m1: 400, crate: 595, valve: 790, bell: 905, reset: 1015 } };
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
      const q = T.q(), o = id => q.thing(id), done = f => zoneWorld('pro-01').solved.includes(f), L = o('lift'), out = {};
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
/* 大地圖開啟後沒有信使長廊：新遊戲落在主幹的底層大廳 */
const inHall = page => page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !enteringExplore, null, { timeout: 30000 });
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
    await inHall(page);
    await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge');
    await run(page, () => { zoneWorld('pro-01').solved.push('bridge', 'gate'); zoneWorld('pro-01').keys.push('drop', 'moon', 'bell'); save(true); });
  }
  return page;
}
/* 重進同一間房時要等到新的那一份房間，舊的先做記號 */
async function go(page, key, at = 'back') { await run(page, ([k, at]) => { T.wake(); if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, at); }, [key, at]); await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old); await inRoom(page, key); await run(page, () => T.freeze()); }
const solved = page => run(page, () => zoneWorld('pro-01').solved.filter(f => f.startsWith('engine')));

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
      await run(page, () => { zoneWorld('pro-01').solved = zoneWorld('pro-01').solved.filter(f => !f.startsWith('engine')); });
      await go(page, key);
      await run(page, () => { battleScene.hurtHero = () => {}; });
      let s = room.init;
      for (const [i, act] of acts.entries()) {
        s = step(room, s, act);
        const got = await run(page, a => { T.play(a); return [T.state(), zoneWorld('pro-01').solved.includes(T.q().data.solve)]; }, act);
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
    out.up = [T.o('lift').ledge.top, T.o('eye').lit, zoneWorld('pro-01').solved.includes('engine3'), T.o('m2').index, T.o('light').path.length];
    T.o('lift').left = .01; T.step(280); out.after = [T.o('lift').ledge.top, T.o('lift').locked, zoneWorld('pro-01').solved.filter(f => f.startsWith('engine'))];
    return out;
  });
  assert.match(r.dark[0], /沒有光/); assert.equal(r.dark[1], null); assert.equal(r.index, 1);
  assert.deepEqual(r.up, [345, false, false, 2, 4]); assert.deepEqual(r.after, [470, null, []]);
  /* 早一點放水（升降台還沒到頂）也扣得住 */
  const early = await run(page, () => { T.ring(); T.play('valve'); T.play('right'); T.play('right'); T.act('m1'); T.act('bell', 20); T.act('valve', 200); return [T.o('lift').locked, zoneWorld('pro-01').solved.includes('engine3-lock')]; });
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
  const before = await run(page, () => { save(true); const w = zoneWorld('pro-01'); return { solved: [...w.solved].sort(), chests: [...w.chests], code: encodePass(JSON.parse(localStorage.getItem(AUTO_STORE)).data).code }; });
  assert.ok(before.solved.includes('engine2-chain') && before.chests.includes('engine-chest'), JSON.stringify(before));
  assert.equal(before.code.replace(/-/g, '').length, 60); /* 走過大地圖之後的密語帶城堡進度（v3，60 字） */
  await run(page, () => { T.wake(); sessionStorage.removeItem('wangcheng-autoreload-at'); });
  await page.waitForTimeout(400); await page.reload(); await page.waitForFunction(() => preloadState.done); await page.evaluate(HARNESS);
  await inRoom(page, 'engine2'); await run(page, () => T.freeze());
  assert.deepEqual(await run(page, () => [T.o('m1').mark(), [...zoneWorld('pro-01').solved].sort(), T.o('plate').pressed()]), ['new', before.solved, false]);
  const other = await open(t, { start: false });
  await other.click('#btnLoad'); await other.fill('#passInput', before.code); await other.press('#passInput', 'Enter'); await other.click('#passConfirm');
  await other.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !enteringExplore, null, { timeout: 30000 });
  const got = await run(other, () => { const w = S.quest['pro-01'].world; return [[...w.solved].sort(), w.chests]; });
  assert.deepEqual(got, [before.solved, before.chests]);
  await go(page, 'trunk-hall', ''); /* 走出城門到主幹：城門的分區圖要釋放（z-cv- 是通用替身圖） */
  /* 底層大廳自己有通往別區的路口，霧牆圖是它要用的（z-cm-fogblob 由那張畫出來） */
  assert.deepEqual(await run(page, () => { const mine = [...CastleMap.roomArt('trunk-hall').map(a => a[0]), 'z-cm-fogblob'];
    return battleScene.textures.getTextureKeys().filter(k => k.startsWith('z-') && !k.startsWith('z-cv-') && !mine.includes(k)); }), []);
});

test('v83 城門接機房：開門後走進機房，三房解完機房裡多一扇通往守衛廳的門、右邊側廊也通；舊存檔照樣走得到', { timeout: 200000 }, async t => {
  const page = await open(t); await go(page, 'court', 'toBridge');
  const look = () => run(page, () => { const q = T.q(); T.step(10); return [q.goal(), q.words(q.thing('gate').def.to), !Passage.why(q, Castle.openings('court').find(o => o.id === 'side-engine'))]; }); /* v93：回機房的小門改成右邊側廊的鐵柵 */
  /* v92 大門還要點亮獸印：沒能力時按了進不去；先明確給狼、真的鑽過矮拱 */
  assert.deepEqual(await look(), ['目標：到大門旁的石座拿獸印', 'engine1', false]);
  assert.equal(await run(page, () => { T.wake(); T.put(965); T.q().use(T.o('gate')); return T.q().busy; }), false);
  await page.evaluate(async () => { for (const m of battleScene.mobs.getChildren()) m.disableBody(true, true); /* 矮拱旁的骷髏會打斷狼衝，這裡只驗門 */ S.relics = { ...S.relics, wolf: true }; await battleScene.loadFormArt('wolf'); T.put(815); battleScene.face = 1; battleScene.mana = 100; battleScene.transform('狼'); });
  await page.waitForFunction(() => battleScene.quest.routeDone('court-arch') && battleScene.form === '人');
  assert.deepEqual(await look(), ['目標：走進內門機房', 'engine1', false]);
  await run(page, () => { T.wake(); T.put(965); T.q().use(T.o('gate')); }); await inRoom(page, 'engine1');
  await run(page, () => { zoneWorld('pro-01').solved.push('engine1', 'engine2-chain', 'engine2', 'engine2-fight', 'engine3-lock', 'engine3'); save(true); });
  await go(page, 'court', 'toBridge');
  assert.deepEqual(await look(), ['目標：走進守衛廳', 'engine1', true]);
  await run(page, () => { T.wake(); T.put(2400); });
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'engine1'); await page.keyboard.up('ArrowRight');
  await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; S.lit = ['pro-01']; save(true); });
  await go(page, 'court', 'toBridge');
  assert.deepEqual((await look()).slice(1), ['engine1', true]);
});

/* ===== 終審補的回歸 ===== */
/* 解開後驚動怪物的四間房：怪物還在，石門不開、走不過去、目標叫人打怪；重進也一樣，清完才放行 */
test('v83 伏擊沒清完：石門不開、目標叫人打怪，重進照舊，清完才切換', { timeout: 250000 }, async t => {
  const page = await open(t);
  const look = () => run(page, () => {
    const q = T.q(), key = q.key, stone = q.things.find(o => o.type === 'stone'), s = battleScene, out = { goal: q.goal(), done: q.words(q.data.doneGoal), open: stone ? stone.open : null, max: null };
    if (stone && q.key !== 'water2') { s.hurtHero = () => {}; T.put(stone.def.x - 130); BattleInput.axisX = 1; for (let i = 0; i < 120; i++) T.step(); BattleInput.axisX = 0; out.max = s.quest.key === key ? Math.round(s.hero.x - stone.def.x) : 999; /* 走過邊緣換房＝走得過去 */ }
    return out;
  });
  for (const key of ['tower2', 'water2', 'belfry2', 'engine2']) {
    await go(page, key);
    const flag = await run(page, () => { const q = T.q(); zoneWorld('pro-01').solved.push(...(q.key === 'engine2' ? ['engine2-chain'] : [])); q.solve(q.data.solve); T.step(150); return q.data.ambush.flag; });
    for (const when of ['剛解開', '重進']) {
      if (when === '重進') { await go(page, 'court', 'toBridge'); await go(page, key); await run(page, () => T.step(30)); }
      const r = await look(), at = key + ' ' + when + ' ' + JSON.stringify(r);
      assert.match(r.goal, /打退/, at);
      if (r.open !== null) assert.equal(r.open, false, at);
      if (r.max !== null) assert.ok(r.max < -30, at);
      assert.ok(!/門(打)?開|升起來/.test(await run(page, () => T.q().words(T.q().data.doneText))), at);
    }
    await run(page, () => { for (let wave = 0; wave < 2; wave++) { for (const m of battleScene.mobs.getChildren()) m.body && (m.body.enable = false); T.step(120); } }); /* v94 兩波 */
    const r = await look(), at = key + ' 清完 ' + JSON.stringify(r);
    assert.ok(await run(page, f => zoneWorld('pro-01').solved.includes(f), flag), at);
    assert.equal(r.goal, r.done, at);
    if (r.open !== null) assert.equal(r.open, true, at);
    if (r.max !== null) assert.ok(r.max > 30, at);
  }
});

/* 按上只會作用在最近的那一樣：同一層的兩個目標至少隔 70px；會推著走的箱子，每一格都要離別的目標 110px */
test('v83 按上的目標分得開：每一房兩兩至少 70px、箱位 110px；站在箱子旁按上推的是箱子', { timeout: 200000 }, async t => {
  const page = await open(t), close = [];
  for (const key of await run(page, () => ZONE_ROOM_IDS.filter(k => k !== 'square'))) {
    await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; });
    await go(page, key, '');
    close.push(...await run(page, () => {
      const q = T.q(), list = [], out = []; q.fails = 3; /* 沙漏要連敗三次才出現 */
      for (const o of q.things) { o.update?.(battleScene.time.now, 16); if (!o.use) continue; for (const x of o.type === 'crate' ? o.def.slots : [o.x]) list.push([o.id, x, o.base, o.type === 'crate']); }
      for (const [i, a] of list.entries()) for (const b of list.slice(i + 1))
        if (a[0] !== b[0] && Math.abs(a[2] - b[2]) < 90 && Math.abs(a[1] - b[1]) < (a[3] || b[3] ? 110 : 70)) out.push(q.key + ' ' + a[0] + '@' + a[1] + ' ' + b[0] + '@' + b[1]);
      return out;
    }));
  }
  assert.deepEqual(close, []);
  await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; });
  await go(page, 'engine3');
  const r = await run(page, () => { const q = T.q(); q.fails = 3; T.play('valve'); T.play('right'); T.put(579); T.step(10); const n = q.near(); q.use(n); T.step(40); return [n.id, T.o('crate').slot, q.free]; });
  assert.deepEqual(r, ['crate', 2, false]);
});

/* 圖沒載到（舊快取、網路斷一半）：要操作、有碰撞的東西要看得見，不能剩一道隱形的牆 */
test('v83 機關圖讀不到：箱子、門、拉桿、鏡子、鐘、閥門都還看得見', { timeout: 250000 }, async t => {
  const page = await open(t, { start: false }), blocked = [];
  const art = await run(page, () => Object.entries(ZONE_TEX).filter(([k]) => !k.startsWith('z-bg-')).map(e => e[1]));
  await page.route(url => art.some(f => url.pathname === '/' + f), route => { blocked.push(route.request().url()); route.fulfill({ status: 404, body: '' }); });
  await run(page, async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await inHall(page);
  await run(page, () => startQuest('pro-01')); await inRoom(page, 'bridge');
  await run(page, () => { zoneWorld('pro-01').solved.push('bridge', 'gate'); zoneWorld('pro-01').keys.push('drop'); save(true); });
  const missing = [];
  for (const key of await run(page, () => ZONE_ROOM_IDS.filter(k => k !== 'square'))) {
    await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; });
    await go(page, key, ''); await run(page, () => T.step(5));
    missing.push(...await run(page, () => {
      const q = T.q(), s = battleScene, need = ['passage', 'liftpad', 'well', 'cut', 'door', 'keeper', 'barrel', 'lever', 'chest', 'telegraph', 'gate', 'boards', 'mirror', 'lightstone', 'key', 'valve', 'crate', 'plate', 'bell'];
      const seen = s.children.list.filter(o => o.texture && o.visible && o.alpha > .3 && o.displayWidth >= 20 && o.displayHeight >= 14 && (/^(door$|z-cv-miss-)/.test(o.texture.key) && o.displayHeight >= 20 || String(o.texture.key).startsWith('z-cv-liftpad'))); /* 升降台沒圖時畫石板（扁的） */
      /* v95 地板口的鐵柵是通路自己畫的（cut 零件只管開合），看的是口子上那兩片柵；側廊鐵柵的牆看的是那扇鐵柵 */
      const hung = o => o.type === 'cut' && q.passage.holes.some(h => h.op.id === o.def.op && h.grate.some(g => g.visible && g.alpha > .3 && g.displayWidth >= 20));
      const barred = w => (q.passage?.sides || []).some(p => p.shut && Math.abs(p.img.x - w.x) < 2 && p.img.visible && p.img.getBounds().height >= 40);
      const out = q.things.filter(o => need.includes(o.type) && !hung(o) && !(o.type === 'key' && zoneWorld('pro-01').keys.includes(o.def.key)) && !(o.type === 'door' && o.def.when && !o.def.when()) && !(o.type === 'door' && Castle.isEdgeReplacedDoor(q.key, o.id))) /* 改走邊緣的門沒有門框，路口是文字指路牌 */
        .filter(o => !seen.some(i => Math.abs(i.getBounds().centerX - (o.type === 'crate' ? o.def.slots[o.slot] : o.x)) <= 45)).map(o => q.key + ' ' + o.id);
      for (const w of q.walls) if (w.show?.() && !(w.sprite?.visible && w.sprite.displayHeight >= 40) && !barred(w)) out.push(q.key + ' 看不見的牆 x=' + w.x);
      return out.concat(s.children.list.filter(o => o.visible && o.texture?.key === '__MISSING').map(o => q.key + ' 缺圖方塊 ' + Math.round(o.x)));
    }));
  }
  assert.ok(blocked.some(u => u.endsWith('crate.webp')), '有擋到木箱圖');
  assert.deepEqual(missing, []);
});

test('v83 續玩時 quest.js 沒載到：跳「重新載入」，不當掉也不默默留在長廊', { timeout: 150000 }, async t => {
  const first = await open(t); await go(first, 'engine1');
  await run(first, () => { T.wake(); save(true); flushAuto(); });
  /* 重開分頁（同一台、同一份存檔）：這次 quest.js 讀不到 */
  const page = await first.context().newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); await first.close();
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return url.pathname !== '/quest.js' && fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.click('#updateNotice button'); await page.click('#btnContinue');
  await page.waitForFunction(() => !document.getElementById('roomPanel').classList.contains('hidden'), null, { timeout: 30000 });
  assert.deepEqual(await run(page, () => [typeof startQuest, $('roomPanel').dataset.failed, $('roomQuest').textContent, readAuto().data.resumeAt.id]), ['undefined', '1', '重新載入', 'pro-01']);
  assert.deepEqual(errors.filter(e => !/^QuestRoom is not defined$/.test(e)), []); /* quest.js 沒到，world.js 的歇腳間類別載入時本來就會報這一句 */
});

test('v83 提示分階段：解完的那一段不再重播，守門人也只講眼前這一段', { timeout: 250000 }, async t => {
  const page = await open(t);
  /* [房間, 把那一段做完, 不該再聽到的話] */
  for (const [key, finish, stale] of [
    ['engine2', 'q.solve("engine2-chain")', /順著鐵鍊|感應板下面/],
    ['engine3', 'q.solve("engine3-lock")', /月鐘有時|頂到感應板|照亮小光石/],
    ['tower2', 'T.o("boards").broken=true', /破木板/],
    ['tower3', 'T.o("lift").lock(345)', /先照右邊那顆光石/],
    ['water2', 'T.o("crate").slot=2', /浮起來就能踩|敲到發亮的卡槽/],
    ['water3', 'T.o("crate").slot=2', /水閘關著|兩個水池都排空/],
    ['belfry3', 'T.o("lift").lock(295)', /上到中層|搭上升降台以後/],
  ]) {
    await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; });
    await go(page, key);
    const r = await run(page, src => {
      const q = T.q(); q.say = (name, face, lines, done) => { q.told = lines[0]; done(); };
      new Function('q', 'T', src)(q, T);
      const heard = [], glows = [];
      /* 時間到自己冒出來的 */
      for (const sec of [40, 80, 120]) { q.idle = sec * 1000; T.step(3); heard.push($('tutorialMsg').textContent); if (q.hint) glows.push(q.liveHint(q.hint)); }
      /* 一直問守門人 */
      for (let i = 0; i < 5; i++) { q.askKeeper(); heard.push(q.told); }
      return { heard, glows, puzzle: q.puzzleOpen };
    }, finish);
    assert.ok(r.puzzle, key);
    assert.deepEqual(r.heard.filter(x => stale.test(x)), [], key);
    assert.ok(r.heard.some(x => x.startsWith('守門人：')) && r.glows.every(Boolean), key + ' ' + JSON.stringify(r));
  }
});

test('v83 被擋住的門不掛門牌：機關沒解開、石門沒升起來之前都收著', { timeout: 200000 }, async t => {
  const page = await open(t);
  const plate = text => run(page, text => { T.step(3); return battleScene.children.list.some(o => o.type === 'Text' && o.text === text && o.visible); }, text);
  for (const [key, flags, text] of [['engine1', ['engine1'], '下一間 ▶'], ['engine2', ['engine2-chain', 'engine2', 'engine2-fight'], '下一間 ▶'], ['engine3', ['engine3-lock', 'engine3'], '往守衛廳'], ['tower2', ['tower2', 'tower2-fight'], '下一間 ▶']]) {
    await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; });
    await go(page, key);
    /* v93 拿掉普通出口的房名箭頭牌：任何狀態都不掛；路通不通改看通行判定 */
    const forward = () => run(page, () => { const q = battleScene.quest; return Castle.openings(q.key).filter(o => o.dir === 'right' || o.dir === 'down' && o.id.startsWith('to-') /* v95 支線往下一間走地板口 */ || o.id === 'to-square' || o.to === 'square').map(o => Passage.why(q, o) === ''); });
    assert.equal(await plate(text), false, key + ' 沒解開');
    assert.equal(await plate(key === 'engine1' ? '◀ 回前庭' : '◀ 上一間'), false, key + ' 來的那條路也不掛牌');
    assert.ok((await forward()).length && (await forward()).every(open => !open), key + ' 沒解開走不過去');
    if (flags.length > 1 && flags.at(-1).endsWith('-fight')) {
      await run(page, f => zoneWorld('pro-01').solved.push(...f), flags.slice(0, -1)); await go(page, key);
      assert.equal(await plate(text), false, key + ' 怪物還在');
      assert.ok((await forward()).every(open => !open), key + ' 怪物還在走不過去');
    }
    await run(page, f => { for (const x of f) if (!zoneWorld('pro-01').solved.includes(x)) zoneWorld('pro-01').solved.push(x); }, flags); await go(page, key);
    /* 守衛廳那扇大門還是「門」（城門區改造前），門牌照舊；普通出口的箭頭牌已拿掉 */
    assert.equal(await plate(text), key === 'engine3', key + ' 解開後');
    assert.ok((await forward()).some(open => open), key + ' 解開後走得過去');
  }
});

/* 375 高的手機：光石不能被右上的地圖鈕、小地圖和右下的按鍵蓋到 */
test('v83 手機上兩顆高處光石不被按鍵和小地圖擋住', { timeout: 250000 }, async t => {
  for (const phone of [[667, 375], [812, 375], [844, 390]]) {
    const page = await open(t, { phone });
    for (const key of ['engine1', 'engine3']) {
      await go(page, key);
      const hit = await run(page, () => {
        const q = T.q(), cv = battleScene.game.canvas.getBoundingClientRect(), k = cv.width / 1170, eye = q.thing('eye').def, half = (eye.size || 64) / 2;
        const E = { left: cv.left + (eye.x - half) * k, right: cv.left + (eye.x + half) * k, top: cv.top + (eye.y - half) * k, bottom: cv.top + (eye.y + half) * k };
        const boxes = [...document.querySelectorAll('button')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(e => [e.id, e.getBoundingClientRect()]).filter(([, b]) => b.width);
        boxes.push(['小地圖', { left: cv.left + 962 * k, right: cv.left + 1150 * k, top: cv.top + 96 * k, bottom: cv.top + 212 * k }]);
        return boxes.filter(([, b]) => Math.min(E.right, b.right) - Math.max(E.left, b.left) > 0 && Math.min(E.bottom, b.bottom) - Math.max(E.top, b.top) > 0).map(b => b[0]);
      });
      assert.deepEqual(hit, [], phone.join('x') + ' ' + key);
    }
    await page.context().browser().close();
  }
});

test('v83 鏡子沒照到光時有朝向箭頭；升降台上的鏡子畫在主角前面；浮箱加寬；大光石升走後光束淡掉', { timeout: 200000 }, async t => {
  const page = await open(t);
  await go(page, 'engine1');
  const arrow = await run(page, () => {
    const out = [T.o('m2').arrow, T.o('m1').arrow]; /* m2 朝牆；m1 被月光照著：都不畫 */
    T.act('m2'); T.act('m2'); T.step(3); out.push(T.o('m2').arrow !== null && Math.cos(T.o('m2').arrow) > .9); /* 沒光：箭頭指向右邊 */
    const s = battleScene, mirrors = s.children.list.filter(o => o.texture?.key?.startsWith('z-mirror') && Math.abs(o.x - 440) < 2);
    out.push(mirrors.length === 1 && mirrors[0].depth > s.hero.depth && mirrors[0].depth > s.heroWeapon.depth);
    return out;
  });
  assert.deepEqual(arrow, [null, null, true, true]);
  await go(page, 'engine2');
  assert.deepEqual(await run(page, () => { const c = T.o('crate'); T.play('valve'); T.play('left'); return [Math.round(c.box.right - c.box.left) - 8]; }), [92]);
  await run(page, () => { zoneWorld('pro-01').solved = ['bridge', 'gate']; }); await go(page, 'engine3');
  const fade = await run(page, () => { const q = T.q(); q.solve('engine3-lock'); T.step(200); q.solve('engine3'); T.step(5); const a = T.o('eye').beam(); T.step(120); return [a, T.o('eye').beam(), T.o('eye').gone]; });
  assert.deepEqual(fade, [1, 0, true]);
  await go(page, 'engine2', 'next'); await go(page, 'engine3');
  assert.equal(await run(page, () => T.o('eye').beam()), 0);
});

test('v84 重進還沒清怪的房間：打怪提示不被房間說明蓋掉', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const key of ['tower2', 'water2', 'belfry2', 'engine2']) {
    await go(page, 'court', 'toBridge');
    await run(page, k => { zoneWorld('pro-01').solved = ['bridge', 'gate', 'engine2-chain', k]; }, key);
    await go(page, key); await run(page, () => T.step(30));
    assert.match(await run(page, () => $('tutorialMsg').textContent), /打退牠們，門才會開/, key);
  }
});

for (const [w, h] of [[667, 375], [812, 375], [844, 390]]) test(`v84 手機 ${w}×${h}：機房三的歸位鈴鈴身不被右下虛擬按鍵壓到`, { timeout: 150000 }, async t => {
  const page = await open(t, { phone: [w, h] }); await go(page, 'engine3');
  for (const x of [300, 640, 1015]) { /* 鏡頭在最左、中段、最右 */
    const hit = await run(page, x => {
      T.q().phase = 'explore'; T.put(x); T.step(120);
      const s = battleScene, c = s.game.canvas.getBoundingClientRect(), kx = c.width / s.scale.width, ky = c.height / 540, b = T.o('reset').art.getBounds();
      const bell = { left: c.left + (b.x - s.cameras.main.scrollX) * kx, right: c.left + (b.right - s.cameras.main.scrollX) * kx, top: c.top + b.y * ky, bottom: c.top + b.bottom * ky };
      const keys = ['tDash', 'tMagic', 'tJump', 'tAtk'].map(id => [id, $(id).getBoundingClientRect()]);
      return { shown: keys.filter(([, r]) => r.width > 0).length, over: keys.filter(([, r]) => Math.min(r.right, bell.right) > Math.max(r.left, bell.left) && Math.min(r.bottom, bell.bottom) > Math.max(r.top, bell.top)).map(([id]) => id) };
    }, x);
    assert.equal(hit.shown, 4, '四顆動作鍵都在');
    assert.deepEqual(hit.over, [], 'x=' + x);
  }
});
