/* v82 城門解謎版 B 批：城樓、地下水道、鐘樓。每題正解走通、錯誤順序不會過、亂按不卡死、三職與三變身跳不過、上下層不誤觸、重進還原 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
async function open(t, { job = 'builder', mobs = false, phone = null } = {}) {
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
  await page.evaluate(async ([j, mobs]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; ZONES.on = true; await showSelect(); S.tutorialDone = true; FOES.off = !mobs; pickJob(j); startGame();
    /* 停掉時鐘自己一幀一幀走：結果不受機器快慢影響 */
    window.T = {
      now: 0, freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
      step(n = 1) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); phaserGame.step(T.now += 1000 / 60, 1000 / 60); } },
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; },
      q: () => battleScene.quest, o: id => battleScene.quest.thing(id),
      /* 走到東西前面按上：一定要是「按上選得到的那一個」 */
      press(id, wait = 40) { const q = T.q(), t = T.o(id); T.put(t.x, t.base); T.step(3); const n = q.near(); if (n !== t) return 'near=' + (n?.id ?? 'none'); q.use(n); T.step(wait); return 'ok'; },
      /* 敲到指定狀態（鏡子） */
      turn(id, want) { for (let i = 0; i < 5 && T.o(id).index !== want; i++) T.press(id); return T.o(id).index === want; },
      reset() { return T.press('bell', 60); },
      /* v95 回前庭改走地板口：從口子旁邊走上去（沒拿鑰匙鐵柵蓋著，站在上面不會掉） */
      drop(to = 'court') { const H = T.q().passage.holes.find(h => !h.up && h.op.to === to); T.put(H.op.x - 110, H.y); T.step(10); BattleInput.axisX = 1; for (let i = 0; i < 200 && battleScene.hero.x < H.op.x - 6; i++) T.step(); BattleInput.axisX = 0; T.step(90); return Math.abs(battleScene.hero.x - H.op.x) < 45 && Math.round(battleScene.hero.body.bottom) === H.y ? 'ok' : 'x=' + Math.round(battleScene.hero.x); },
      /* 真的跳一下（跳躍鍵＋方向鍵）：飛到 x 上方、落到石台 top */
      leap(x, top) { const h = battleScene.hero, dir = Math.abs(x - h.x) < 12 ? 0 : Math.sign(x - h.x); BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = dir; for (let i = 0; i < 60 && dir && (x - h.x) * dir > 0; i++) T.step(); BattleInput.axisX = 0; T.step(15); BattleInput.jump = false; T.step(60); return Math.abs(h.body.bottom - top) < 6 ? 'ok' : `(${Math.round(h.x)},${Math.round(h.body.bottom)})`; },
      /* 真的用走的（左右鍵），回傳腳的高度 */
      walk(x) { const h = battleScene.hero, dir = Math.sign(x - h.x); BattleInput.axisX = dir; for (let i = 0; i < 400 && (x - h.x) * dir > 0; i++) T.step(); BattleInput.axisX = 0; T.step(6); return Math.round(h.body.bottom); },
      until(cond, max = 900) { for (let i = 0; i < max; i++) { if (cond()) return true; T.step(); } return false; },
    };
  }, [job, mobs]);
  /* v84：開場在主幹底層大廳（沒有舊長廊） */
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
async function go(page, key, at = 'back') { await page.evaluate(([k, at]) => { window.T.wake(); Zones.enter(k, at); }, [key, at]); await inRoom(page, key); await page.evaluate(() => T.freeze()); }
const run = (page, fn, arg) => page.evaluate(fn, arg);
/* 用鍵盤的攻擊鍵敲（真的走武器判定） */
async function hit(page, id, dx = -60, dy, after = 70) {
  await page.evaluate(([id, dx, dy]) => { const t = T.o(id); T.put(t.x + dx, dy ?? t.base); battleScene.face = dx < 0 ? 1 : -1; T.step(20); }, [id, dx, dy]);
  await page.keyboard.down('z'); await page.evaluate(() => T.step(3)); await page.keyboard.up('z'); await page.evaluate(n => T.step(n), after);
}
/* 出口：回傳走過去之後停在哪一間（沒開就還在原地）。v84 房間之間走邊緣換房，門與梯子仍按上 */
async function exit(page, from, id = 'next') {
  const walk = await page.evaluate(id => Castle.isEdgeReplacedDoor(T.q().key, id), id);
  if (id === 'home' && from === 'water3') { /* v95 水道捷徑：踩三階石台往上跳進歇腳間 */
    assert.deepEqual(await page.evaluate(() => { T.walk(1150); return [T.leap(1200, 360), T.leap(1400, 250), T.leap(1280, 140)]; }), ['ok', 'ok', 'ok'], '石台跳得上去');
    await page.evaluate(() => T.wake());
    await page.keyboard.down('Space');
    await page.waitForFunction(k => battleScene?.quest?.key && battleScene.quest.key !== k, from, { timeout: 5000 }).catch(() => {});
    await page.keyboard.up('Space');
  } else if (id === 'home') { /* v95 望塔、回聲橋捷徑：走進地板口掉回前庭 */
    const x = await page.evaluate(() => { const H = T.q().passage.holes.find(h => !h.up && h.op.to === 'court'); T.put(H.op.x - 110, H.y); T.step(3); T.wake(); return H.op.x; });
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(k => battleScene?.quest?.key && battleScene.quest.key !== k, from, { timeout: 5000 }).catch(() => {});
    await page.keyboard.up('ArrowRight');
  } else if (walk) {
    await page.evaluate(id => { const t = T.o(id); T.put(t.x, t.def.base); T.step(3); T.wake(); }, id);
    const arrow = id === 'next' ? 'ArrowRight' : 'ArrowLeft'; await page.keyboard.down(arrow);
    await page.waitForFunction(k => battleScene?.quest?.key && battleScene.quest.key !== k, from, { timeout: 6000 }).catch(() => {}); /* v95 支線房出口在右邊加寬段的地板上，路比較長 */
    await page.keyboard.up(arrow);
  } else {
    const out = await page.evaluate(id => T.press(id, 0), id);
    if (out !== 'ok') return out;
    await page.evaluate(() => T.wake()); await page.waitForTimeout(700);
  }
  const key = await page.evaluate(() => battleScene.quest.key);
  if (key === from) await page.evaluate(() => T.freeze()); else await inRoom(page, key);
  return key;
}
const forms = page => page.evaluate(() => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f)))); /* v82 起變身圖用到才載 */
const solved = page => page.evaluate(() => zoneWorld('pro-01').solved.slice());

/* ===== 城樓 ===== */
const TOWER_SOLVE = {
  tower1: () => T.turn('m1', 2) && (T.step(30), true),
  tower2: () => { if (!T.o('boards').broken) T.press('boards'); return T.turn('m1', 1) && T.turn('m2', 2) && (T.step(150), true); },
  tower3: () => { if (T.o('lift').locked === null) { if (!T.turn('m1', 1)) return 'm1'; T.step(240); } if (!T.turn('m1', 0)) return 'm1b'; if (!T.turn('m2', 2)) return 'm2'; T.step(260); return true; },
};
const solveRoom = (page, map, key) => page.evaluate(src => eval('(' + src + ')')(), map[key].toString());

for (const job of JOBS) test('城樓正解：' + job + ' 不變身、不二段跳，用武器敲鏡子一路走到月亮鑰匙回前庭', { timeout: 150000 }, async t => {
  const page = await open(t, { job });
  await go(page, 'tower1');
  assert.equal(await exit(page, 'tower1'), 'tower1', '就算站到門前，沒解開也不開');
  await hit(page, 'm1'); assert.equal(await run(page, () => T.o('m1').index), 1, '敲得到地面的鏡子');
  await hit(page, 'm1'); await run(page, () => T.step(90));
  assert.deepEqual(await solved(page), ['tower1']);
  assert.equal(await exit(page, 'tower1'), 'rooftops', '出口先通到跑圖房');
  await go(page, 'tower2');
  await hit(page, 'boards', -50); assert.equal(await run(page, () => T.o('boards').broken), true, '敲得碎木板');
  await hit(page, 'm1'); assert.equal(await run(page, () => T.o('m1').index), 1);
  await hit(page, 'm2', -60, 345); await hit(page, 'm2', -60, 345); await run(page, () => T.step(200));
  assert.deepEqual(await solved(page), ['tower1', 'tower2', 'tower2-fight']);
  assert.equal(await exit(page, 'tower2'), 'tower3');
  await run(page, () => T.freeze());
  await hit(page, 'm1'); await run(page, () => T.step(240));
  assert.deepEqual(await run(page, () => [T.o('lift').ledge.top, T.o('lift').locked, T.o('m2').base]), [345, 345, 345], '升降台載著鏡子升上去並鎖住');
  await hit(page, 'm1'); assert.equal(await run(page, () => T.o('m1').index), 0);
  await hit(page, 'm2', -60, 345); await hit(page, 'm2', -60, 345); await run(page, () => T.step(30));
  assert.equal(await run(page, () => T.q().phase), 'scene', '光射出窗外，看遠方哨塔亮起');
  await run(page, () => T.step(240));
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').solved.includes('tower3'), T.q().phase, T.o('stone').open]), [true, 'explore', true]);
  await run(page, () => T.step(80));
  assert.equal(await run(page, () => T.press('key')), 'ok');
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').keys, zoneWorld('pro-01').short]), [['moon'], ['tower']]);
  assert.equal(await exit(page, 'tower3', 'home'), 'court');
  const [dropX, gate] = await run(page, () => [Math.round(battleScene.hero.x), battleScene.quest.thing('gate').opened()]);
  assert.ok(Math.abs(dropX - 2300) < 110 && !gate, '從望塔的地板口掉回前庭 ' + dropX);
});

test('城樓錯誤順序不會過：木板沒敲、鏡二沒升上去、只轉鏡一都不算解開', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'tower2');
  assert.deepEqual(await run(page, () => [T.turn('m1', 1), T.turn('m2', 2), (T.step(60), zoneWorld('pro-01').solved.length)]), [true, true, 0], '木板擋著，光到不了上面');
  assert.equal(await exit(page, 'tower2'), 'tower2');
  await go(page, 'tower3');
  const r = await run(page, () => {
    const out = [];
    out.push(T.turn('m2', 2), (T.step(60), zoneWorld('pro-01').solved.length)); /* 鏡二還在地上就先轉好 */
    out.push(T.o('lift').ledge.top);
    T.turn('m1', 1); T.step(240); out.push(T.o('lift').locked, zoneWorld('pro-01').solved.length); /* 只轉鏡一 */
    T.turn('m2', 0); T.turn('m1', 0); T.step(60); out.push(zoneWorld('pro-01').solved.length); /* 鏡二背對著，光打回不去 */
    T.reset(); out.push(T.o('m1').index, T.o('m2').index, T.o('lift').ledge.top); /* 歸位鈴轉回鏡子；升降台已經扣住 */
    return out;
  });
  assert.deepEqual(r, [true, 0, 470, 345, 0, 0, 0, 0, 345]);
});

test('城樓上下層：地面敲不到、按不到上層的鏡子和寶箱', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'tower2');
  await hit(page, 'm2', -60, 470);
  assert.deepEqual(await run(page, () => [T.o('m2').index, (T.put(640, 470), T.step(3), T.q().near()?.id ?? null), (T.put(755, 470), T.step(3), T.q().near()?.id ?? null)]), [0, null, null]);
  await go(page, 'tower1');
  assert.equal(await run(page, () => (T.put(815, 470), T.step(3), T.q().near()?.id ?? null)), null, '高台寶箱地面按不到');
});

test('城樓跳不過：三變身、二段跳全開時石門仍擋住，出口、鑰匙都另外檢查進度', { timeout: 150000 }, async t => {
  const page = await open(t);
  for (const [room, wall] of [['tower1', 950], ['tower2', 985], ['tower3', 940]]) {
    await go(page, room);
    await forms(page);
    const far = await run(page, () => {
      const s = battleScene, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true;
      for (const form of ['蝙蝠', '霧', '狼', '人']) {
        T.put(600); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; if (form !== '人') { s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); }
        let max = 0; BattleInput.axisX = 1; if (form === '蝙蝠') BattleInput.axisY = -1;
        for (let i = 0; i < 200; i++) { s.mana = 100; if (form === '人' && i % 25 === 0) BattleInput.jumpTap = true; T.step(); max = Math.max(max, s.hero.x); }
        BattleInput.axisX = BattleInput.axisY = 0; out[form] = Math.round(max); if (s.form !== '人') s.revertForm('toggle'); T.step(90);
      }
      AIR_JUMP.trial = false; return out;
    });
    for (const [form, x] of Object.entries(far)) assert.ok(x < wall - 40, room + ' ' + form + ' 到了 ' + x);
    /* 就算硬放到門前，門和鑰匙也不理 */
    const msg = await run(page, () => {
      if (T.o('home')) { $('tutorialMsg').textContent = ''; const out = T.drop(); return [out, T.q().key, $('tutorialMsg').textContent]; }
      $('tutorialMsg').textContent = '';
      const forward = T.q().passage.holes.find(h => !h.up && h.op.id.startsWith('to-') && h.op.to !== 'court'); /* v95 支線房往下一間改走地板口 */
      if (forward) return [T.drop(forward.op.to), T.q().key, $('tutorialMsg').textContent];
      T.put(1060, T.o('next').def.base); BattleInput.axisX = 1; T.step(30); BattleInput.axisX = 0; return ['ok', T.q().key, $('tutorialMsg').textContent];
    });
    assert.equal(msg[0], 'ok'); assert.equal(msg[1], room); assert.match(msg[2], /不通|鑰匙/);
  }
  assert.deepEqual(await run(page, () => [T.press('key', 20), zoneWorld('pro-01').keys, zoneWorld('pro-01').solved]), ['ok', [], []]);
});

test('城樓亂按 300 步之後仍可解', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const room of ['tower1', 'tower2', 'tower3']) {
    await go(page, room);
    await mash(page, 11 + room.length + room.charCodeAt(5));
    if (await run(page, () => T.q().key) !== room) await go(page, room);
    await run(page, () => { T.step(200); if (T.o('bell') && !zoneWorld('pro-01').solved.includes(T.q().data.solve)) T.reset(); });
    const ok = await solveRoom(page, TOWER_SOLVE, room);
    await run(page, () => T.step(200));
    assert.ok((await solved(page)).includes(room), room + ' 亂按後解不開：' + ok);
  }
});

test('城樓離房重進與存檔：解過的維持解開、鏡子擺好；沒解的回到初始', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'tower1'); await run(page, () => T.turn('m1', 1));
  await go(page, 'tower1'); assert.equal(await run(page, () => T.o('m1').index), 0, '半途的角度不存');
  await solveRoom(page, TOWER_SOLVE, 'tower1'); await run(page, () => T.step(60));
  await go(page, 'tower1');
  assert.deepEqual(await run(page, () => [T.o('m1').index, T.q().phase, T.q().clampX(600, 1000), T.press('m1'), T.o('m1').index]), [2, 'explore', 1000, 'ok', 2]);
  await go(page, 'tower3'); await solveRoom(page, TOWER_SOLVE, 'tower3'); await run(page, () => T.step(100));
  await go(page, 'tower3');
  assert.deepEqual(await run(page, () => [T.o('lift').locked, T.o('lift').ledge.top, T.o('m2').base, T.o('m1').index, T.o('m2').index, T.q().phase]), [345, 345, 345, 0, 2, 'explore']);
  assert.match(await run(page, () => sessionStorage.getItem(LIVE_STORE)), /tower3/, '寫進存檔');
});

test('城樓怪物：解開才出現、離每扇門 250 以上、打退才開門，之後不再出現', { timeout: 150000 }, async t => {
  const page = await open(t, { mobs: true });
  await go(page, 'tower2'); assert.equal(await run(page, () => battleScene.mobs.getChildren().length), 0);
  await solveRoom(page, TOWER_SOLVE, 'tower2'); await run(page, () => { battleScene.invulnUntil = 1e12; T.step(100); });
  const mobs = await run(page, () => { const doors = T.q().passage.holes.map(h => h.op); /* v95 出入口是地板口，舊門零件已不畫 */ return battleScene.mobs.getChildren().map(m => [m.getData('kind'), Math.min(...doors.map(d => Math.abs(d.x - m.getData('home'))))]); });
  assert.equal(mobs.length, 3); for (const [kind, gap] of mobs) assert.ok(gap >= 250, kind + ' 離門 ' + gap);
  assert.deepEqual(await run(page, () => { $('tutorialMsg').textContent = ''; return [T.drop('tower3'), T.q().key]; }), ['ok', 'tower2'], '打鬥中地板口蓋著');
  assert.match(await run(page, () => $('tutorialMsg').textContent), /怪物守著門/);
  await run(page, () => { for (let wave = 0; wave < 2; wave++) { for (const m of battleScene.mobs.getChildren()) battleScene.damageMob(m, 999, 1, false); T.step(90); } }); /* v94 兩波 */
  assert.ok((await solved(page)).includes('tower2-fight'));
  await go(page, 'tower2'); await run(page, () => T.step(60));
  assert.equal(await run(page, () => battleScene.mobs.getChildren().length), 0);
});

/* 亂按：隨便走到某個東西旁邊，按上、揮武器、跳，順序打亂 */
async function mash(page, seed) {
  await page.evaluate(seed => {
    let r = seed; const rnd = n => { r = (r * 48271) % 2147483647; return r % n; };
    const room = T.q().key;
    for (let i = 0; i < 300; i++) {
      const q = T.q(); if (!q || q.key !== room || q.busy) break;
      const out = ['door', 'passage', 'liftpad', 'well', 'cut'], list = q.things.filter(t => !out.includes(t.type) && Number.isFinite(t.x)), t = list[rnd(list.length)], act = rnd(6); /* 出口類不算亂按的對象 */
      T.put(t.x + rnd(101) - 50, rnd(3) ? t.base : 470);
      battleScene.face = t.x >= battleScene.hero.x ? 1 : -1;
      if (act < 2) { T.step(2); const n = q.near(); if (n && !out.includes(n.type)) q.use(n); }
      else if (act < 4) BattleInput.attackTap = battleScene.face;
      else if (act === 4) BattleInput.jumpTap = true;
      else T.step(rnd(40));
      T.step(6 + rnd(20)); if (QuestUi.open) QuestUi.close(); BattleInput.axisX = 0;
    }
    T.wake();
  }, seed);
  /* v95 亂按可能掉進地板口：等換房做完、站穩了再看人在哪一間 */
  await page.waitForFunction(() => !battleScene.quest.busy && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => T.freeze());
}

/* ===== 地下水道 ===== */
/* 站在箱子的另一邊按上，往 dir 推一格 */
const pushTo = (page, slot) => page.evaluate(slot => {
  for (let i = 0; i < 6 && T.o('crate').slot !== slot; i++) { const c = T.o('crate'); T.put(c.x - Math.sign(slot - c.slot) * 30); T.step(3); if (T.q().near() === c) T.q().use(c); T.step(40); }
  return T.o('crate').slot;
}, slot);
const press = (page, id, wait = 40) => page.evaluate(([id, wait]) => T.press(id, wait), [id, wait]);
const WATER = {
  water1: async page => { if (await run(page, () => T.o('pool').full)) await press(page, 'valve', 150); },
  water2: async page => { if (await run(page, () => T.o('pool').full)) await press(page, 'valve', 90); await pushTo(page, 2); await press(page, 'valve', 200); },
  water3: async page => { for (const [v, p] of [['gold', 'left'], ['blue', 'right']]) if (await page.evaluate(p => T.o(p).full, p)) await press(page, v, 90); await pushTo(page, 2); await press(page, 'blue', 200); },
};
const jumpFrom = (page, x, frames = 70) => page.evaluate(([x, frames]) => {
  T.put(x); T.step(10); let high = 999; BattleInput.jumpTap = true; BattleInput.jump = true;
  for (let i = 0; i < frames; i++) { T.step(); high = Math.min(high, battleScene.hero.body.bottom); } BattleInput.jump = false; T.step(60); return Math.round(high);
}, [x, frames]);

for (const job of JOBS) test('水道正解：' + job + ' 不變身、不二段跳，用武器敲閥門和箱子走到水滴鑰匙', { timeout: 180000 }, async t => {
  const page = await open(t, { job });
  await go(page, 'water1');
  assert.equal(await run(page, () => (T.put(700), BattleInput.axisX = 1, T.step(90), BattleInput.axisX = 0, battleScene.hero.x < 730)), true, '鐵閘關著走不過去');
  await hit(page, 'valve'); await run(page, () => T.step(150));
  assert.deepEqual(await run(page, () => [T.o('pool').full, T.o('grate').open, zoneWorld('pro-01').solved]), [false, true, ['water1']]);
  assert.equal(await exit(page, 'water1'), 'catacomb', '出口先通到跑圖房');
  await go(page, 'water2');
  await hit(page, 'crate', -50); await hit(page, 'crate', -50);
  assert.equal(await run(page, () => T.o('crate').slot), 2, '敲兩下推到卡槽');
  await hit(page, 'valve'); await run(page, () => T.step(200));
  assert.deepEqual(await solved(page), ['water1', 'water2', 'water2-fight']);
  /* 真的踩著箱子跳上高台 */
  const climb = await run(page, () => {
    const s = battleScene, out = [];
    T.put(600); T.step(5); BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = 1; for (let i = 0; i < 18; i++) T.step(); BattleInput.axisX = 0; for (let i = 0; i < 50; i++) T.step(); BattleInput.jump = false; T.step(30);
    out.push(Math.round(s.hero.body.bottom));
    BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = 1; for (let i = 0; i < 30; i++) T.step(); BattleInput.axisX = 0; BattleInput.jump = false; T.step(60);
    out.push(Math.round(s.hero.body.bottom)); return out;
  });
  assert.deepEqual(climb, [375, 285], '先上箱子，再上高台');
  assert.equal(await exit(page, 'water2'), 'water3');
  await run(page, () => T.freeze());
  await hit(page, 'gold', 50); await run(page, () => T.step(90));
  await hit(page, 'crate', -50); await hit(page, 'crate', -50);
  assert.deepEqual(await run(page, () => [T.o('left').full, T.o('crate').slot]), [false, 2]);
  await hit(page, 'blue', -50); await run(page, () => T.step(220));
  assert.ok((await solved(page)).includes('water3'));
  await run(page, () => T.step(80));
  assert.equal(await press(page, 'key'), 'ok');
  await run(page, () => T.step(150));
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').keys, zoneWorld('pro-01').short, T.o('left').full, T.o('right').full, Math.round(T.o('right').level) > 470]), [['drop'], ['water'], false, false, true], '拿到鑰匙後水全退掉');
  assert.equal(await exit(page, 'water3', 'home'), 'court-rest', '水道捷徑先上歇腳間');
  /* 歇腳間還是舊的月光泉畫面時（由主控改成普通房間），走它原本的出口回前庭 */
  if (await run(page, () => !!ZONES.rooms['court-rest'].restBack)) {
    await run(page, () => T.wake());
    const cage = await run(page, () => REST_ROOM.exit), from = await run(page, () => battleScene.hero.x);
    await page.keyboard.down(from < cage ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [cage, Math.sign(cage - from)], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(from < cage ? 'ArrowRight' : 'ArrowLeft');
    await inRoom(page, 'court');
    const x = await run(page, () => Math.round(battleScene.hero.x));
    assert.ok(Math.abs(x - 1640) < 60, '回到前庭的歇腳間缺口旁 ' + x);
  }
});

test('水道錯誤順序不會過、有水推不動、亂倒也能倒回來', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'water2');
  await press(page, 'valve', 90);
  assert.deepEqual([await pushTo(page, 2), await solved(page)], [0, []], '先注水，箱子敲不動');
  await press(page, 'valve', 90); await pushTo(page, 1); await press(page, 'valve', 200);
  assert.deepEqual(await solved(page), [], '箱子停在中間那一格不算');
  assert.equal(await run(page, () => (T.put(990), T.step(10), T.q().near()?.id ?? null)), null, '高台的寶箱地面按不到');
  await go(page, 'water3');
  await press(page, 'blue', 90); /* 兩池都滿 */
  assert.equal(await pushTo(page, 2), 0);
  await press(page, 'gold', 90); /* 左空右滿 */
  assert.equal(await pushTo(page, 2), 0, '右池有水，水閘還是關著');
  await press(page, 'blue', 90);
  assert.equal(await pushTo(page, 1), 1);
  await press(page, 'gold', 90);
  assert.deepEqual([await pushTo(page, 2), await run(page, () => T.o('crate').box.bottom), await solved(page)], [1, 470, []], '停在水閘下，灌左池它不浮');
  await press(page, 'gold', 90); await pushTo(page, 0); await press(page, 'blue', 120);
  assert.deepEqual(await solved(page), [], '右池注滿但箱子在左邊');
  assert.equal(await run(page, () => (T.put(880), BattleInput.axisX = 1, T.step(90), BattleInput.axisX = 0, battleScene.hero.x < 900)), true, '石門還在');
});

test('水道跳不過：單跳上不了高台；變身、二段跳過不了鐵閘與石門；飛上高台門也不開', { timeout: 180000 }, async t => {
  const page = await open(t);
  await go(page, 'water2');
  assert.ok(await jumpFrom(page, 800) > 300, '一般跳搆不到高台');
  await pushTo(page, 2);
  assert.deepEqual(await run(page, () => { T.put(670); T.step(10); const out = []; for (const dir of [0, 1]) { BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = dir; for (let i = 0; i < 40; i++) T.step(); BattleInput.axisX = 0; BattleInput.jump = false; T.step(60); out.push(Math.round(battleScene.hero.body.bottom)); } return out; }), [470, 470], '沒水時箱子不能踩，從旁邊也跳不上高台');
  await run(page, () => { T.put(850, 285); T.step(10); }); /* v95 高台的門改成右邊的地板口：就算上過高台，鐵柵照樣蓋著 */
  assert.deepEqual(await run(page, () => { $('tutorialMsg').textContent = ''; return [T.drop('water3'), T.q().key]; }), ['ok', 'water2']);
  assert.match(await run(page, () => $('tutorialMsg').textContent), /箱子/);
  for (const [room, wall] of [['water1', 760], ['water3', 940]]) {
    await go(page, room);
    await forms(page);
    const far = await run(page, () => {
      const s = battleScene, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true;
      for (const form of ['蝙蝠', '霧', '狼', '人']) {
        T.put(600); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; if (form !== '人') { s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); }
        let max = 0; BattleInput.axisX = 1; if (form === '蝙蝠') BattleInput.axisY = -1;
        for (let i = 0; i < 200; i++) { s.mana = 100; if (form === '人' && i % 25 === 0) BattleInput.jumpTap = true; T.step(); max = Math.max(max, s.hero.x); }
        BattleInput.axisX = BattleInput.axisY = 0; out[form] = Math.round(max); if (s.form !== '人') s.revertForm('toggle'); T.step(90);
      }
      AIR_JUMP.trial = false; return out;
    });
    for (const [form, x] of Object.entries(far)) assert.ok(x < wall - 30, room + ' ' + form + ' 到了 ' + x);
  }
});

test('水道亂按 300 步之後仍可解', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const [i, room] of ['water1', 'water2', 'water3'].entries()) {
    await go(page, room);
    await mash(page, 101 + i * 37);
    await go(page, room, 'back');
    if (i) await mash(page, 7 + i);
    if (await run(page, () => T.q().key) !== room) await go(page, room);
    await run(page, () => { T.step(120); if (T.o('bell') && T.q().puzzleOpen) { T.reset(); T.step(90); } });
    await WATER[room](page);
    assert.ok((await solved(page)).includes(room), room + ' 亂按後解不開');
  }
});

test('水道離房重進：沒解的回到初始，解過的水位、箱子、鐵閘照解好的樣子', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'water2'); await pushTo(page, 1); await press(page, 'valve', 90);
  await go(page, 'water2');
  assert.deepEqual(await run(page, () => [T.o('pool').full, T.o('crate').slot, zoneWorld('pro-01').solved]), [false, 0, []], '半途的水位、箱子不存');
  for (const room of ['water1', 'water2', 'water3']) { await go(page, room); await WATER[room](page); await run(page, () => T.step(90)); }
  await go(page, 'water1'); assert.deepEqual(await run(page, () => [T.o('pool').full, T.o('grate').open, T.q().clampX(600, 900)]), [false, true, 900]);
  await go(page, 'water2'); await run(page, () => T.step(30));
  assert.deepEqual(await run(page, () => [T.o('pool').full, T.o('crate').slot, T.q().lifts[0].ledge.top, T.press('valve'), T.o('pool').full]), [true, 2, 375, 'ok', true]);
  await go(page, 'water3'); await run(page, () => T.step(30));
  assert.deepEqual(await run(page, () => [T.o('crate').slot, T.o('left').full, T.o('right').full, T.o('stone').open]), [2, false, true, true]);
});

/* ===== 鐘樓 ===== */
const feet = () => Math.round(battleScene.hero.body.bottom);
const BELFRY = {
  belfry1: () => { if (T.o('lift').locked === null) { T.press('reset', 200); T.press('bell', 6); T.walk(585); return T.until(() => zoneWorld('pro-01').solved.includes('belfry1')); } return true; },
  belfry2: () => {
    const A = T.o('liftA'), B = T.o('liftB'); if (A.locked !== null) return true;
    T.press('reset', 300); T.press('bell', 6); T.walk(384);
    if (!T.until(() => A.ledge.top === 295 && B.ledge.top === 295)) return 'meet';
    T.walk(528); return T.until(() => zoneWorld('pro-01').solved.includes('belfry2'));
  },
  belfry3: () => {
    const L = T.o('lift'), P = T.o('span');
    if (L.locked === null) { T.press('reset', 300); T.press('bellA', 6); T.walk(362); if (!T.until(() => L.ledge.top === 295)) return 'lift'; T.walk(500); }
    else T.put(500, 295);
    T.step(10); if (T.press('bellB', 6) !== 'ok') return 'bellB';
    if (!T.until(() => P.ledge.x2 === 778)) return 'span';
    T.walk(810); return T.until(() => zoneWorld('pro-01').solved.includes('belfry3'), 120);
  },
};

for (const job of JOBS) test('鐘樓正解：' + job + ' 不變身、不二段跳，敲鐘搭升降台走到鐘的鑰匙', { timeout: 180000 }, async t => {
  const page = await open(t, { job });
  await go(page, 'belfry1');
  assert.equal(await exit(page, 'belfry1'), 'belfry1');
  await hit(page, 'bell', -60, undefined, 20); /* 用武器敲：敲完升降台還停一下，走得上去 */
  assert.equal(await run(page, () => T.o('lift').ledge.top), 470);
  await run(page, () => { T.walk(585); T.step(240); });
  assert.deepEqual([await solved(page), await run(page, feet)], [['belfry1'], 285]);
  assert.equal(await run(page, () => T.walk(700)), 285, '從升降台走上高台');
  assert.equal(await exit(page, 'belfry1'), 'clockhall', '出口先通到跑圖房');
  await go(page, 'belfry2');
  await hit(page, 'bell', 50, undefined, 20);
  await run(page, () => { T.walk(384); T.until(() => T.o('liftA').ledge.top === 295 && T.o('liftB').ledge.top === 295, 400); });
  assert.equal(await run(page, () => T.walk(528)), 295, '碰頭時走得過去');
  await run(page, () => T.step(400));
  assert.deepEqual([await solved(page), await run(page, feet)], [['belfry1', 'belfry2', 'belfry2-fight'], 212]);
  assert.equal(await run(page, () => T.walk(700)), 212);
  assert.equal(await exit(page, 'belfry2'), 'belfry3');
  await run(page, () => T.freeze());
  await hit(page, 'bellA', 55, undefined, 20);
  await run(page, () => { T.walk(362); T.step(200); });
  assert.equal(await run(page, () => T.walk(490)), 295);
  await hit(page, 'bellB', 50, 295);
  assert.equal(await run(page, () => T.until(() => T.o('span').ledge.x2 === 778, 200)), true, '遠方回敲後橋伸出來');
  assert.equal(await run(page, () => T.walk(810)), 295);
  assert.ok((await solved(page)).includes('belfry3'));
  assert.equal(await press(page, 'key'), 'ok');
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').keys, zoneWorld('pro-01').short]), [['bell'], ['belfry']]);
  assert.equal(await exit(page, 'belfry3', 'home'), 'court');
  const dropX = await run(page, () => Math.round(battleScene.hero.x));
  assert.ok(Math.abs(dropX - 1980) < 110, '從回聲橋的地板口掉回前庭 ' + dropX);
});

test('鐘樓錯誤順序不會過：直接上右邊升降台、升降台沒升上去就敲中層鐘、橋收回去退回中層', { timeout: 180000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry2');
  await run(page, () => { T.put(528, 212); T.step(90); });
  assert.deepEqual([await solved(page), await run(page, () => { T.put(1060, 212); BattleInput.axisX = 1; T.step(30); BattleInput.axisX = 0; return T.q().key; })], [[], 'belfry2']);
  await go(page, 'belfry3');
  await run(page, () => { T.put(545, 295); T.step(10); T.press('bellB', 200); });
  assert.deepEqual(await run(page, () => [T.o('lift').locked, T.o('span').on]), [null, false]);
  assert.match(await run(page, () => $('tutorialMsg').textContent), /月鐘還沒接上/);
  /* 正確敲一次，在橋上發呆到收回 */
  await run(page, () => { T.press('bellA', 6); T.walk(362); T.until(() => T.o('lift').ledge.top === 295); T.walk(500); T.press('bellB', 6); T.until(() => T.o('span').ledge.x2 === 778, 300); T.walk(700); T.step(800); });
  assert.deepEqual(await run(page, () => [zoneWorld('pro-01').solved, T.o('span').on, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]), [[], false, 560, 295]);
  assert.equal(await run(page, () => T.press('key', 20)), 'ok');
  assert.deepEqual(await run(page, () => zoneWorld('pro-01').keys), []);
});

test('鐘樓趕不上：第二次起時間變長，第三次出現沙漏，翻過來就不倒數', { timeout: 180000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry1');
  const r = await run(page, () => {
    const out = [], L = T.o('lift');
    for (let i = 0; i < 3; i++) { T.press('bell', 6); out.push(L.total); T.put(235); T.step(1200); /* v95 150 那裡現在是回前庭的地板口 */ }
    out.push(T.q().fails, L.ledge.top);
    T.press('glass'); T.press('bell', 6); T.step(1800); out.push(L.total, L.ledge.top); /* 沙漏：停在上面不下來 */
    T.press('bell', 6); T.step(400); out.push(L.ledge.top); /* 再敲一次叫它下來 */
    T.press('bell', 6); T.walk(585); T.step(300); out.push(zoneWorld('pro-01').solved.includes('belfry1'));
    return out;
  });
  assert.deepEqual(r, [12, 12, 16, 3, 470, null, 285, 470, true]);
});

test('鐘樓跳不過：變身、二段跳全開也拿不到進度與鑰匙', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const room of ['belfry1', 'belfry2', 'belfry3']) {
    await go(page, room); await forms(page);
    await run(page, () => {
      const s = battleScene; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true;
      for (const form of ['蝙蝠', '霧', '狼', '人']) {
        T.put(500); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; if (form !== '人') { s.transform(form); if (s.form !== form) throw new Error('沒變成' + form); }
        BattleInput.axisX = 1; if (form === '蝙蝠') BattleInput.axisY = -1;
        for (let i = 0; i < 200; i++) { s.mana = 100; if (form === '人' && i % 20 === 0) BattleInput.jumpTap = true; T.step(); }
        BattleInput.axisX = BattleInput.axisY = 0; if (s.form !== '人') s.revertForm('toggle'); T.step(90);
      }
      AIR_JUMP.trial = false;
    });
    const out = await run(page, () => {
      if (T.o('home')) return [T.drop(), T.q().key];
      T.put(1060, T.o('next').def.base); T.step(10); BattleInput.axisX = 1; T.step(30); BattleInput.axisX = 0; return ['ok', T.q().key];
    });
    assert.deepEqual(out, ['ok', room], room);
  }
  assert.deepEqual(await run(page, () => [T.press('key', 20), zoneWorld('pro-01').keys, zoneWorld('pro-01').solved]), ['ok', [], []]);
});

test('鐘樓上下層：地面敲不到中層的鐘、按不到高台的門和鑰匙', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry3');
  await run(page, () => { T.press('bellA', 6); T.walk(362); T.until(() => T.o('lift').ledge.top === 295); T.press('reset', 0); });
  await hit(page, 'bellB', -60, 470);
  assert.deepEqual(await run(page, () => [T.o('lift').locked, T.o('span').on]), [null, false]);
  for (const x of [545, 835, 920]) assert.ok(!['bellB', 'key', 'home'].includes(await page.evaluate(x => (T.put(x), T.step(3), T.q().near()?.id ?? null), x)), '地面按到了上層 ' + x);
});

test('鐘樓亂按 300 步之後仍可解', { timeout: 250000 }, async t => {
  const page = await open(t);
  for (const [i, room] of ['belfry1', 'belfry2', 'belfry3'].entries()) {
    await go(page, room);
    await mash(page, 211 + i * 53);
    if (await run(page, () => T.q().key) !== room) await go(page, room);
    await run(page, () => T.step(300));
    const ok = await solveRoom(page, BELFRY, room);
    assert.ok((await solved(page)).includes(room), room + ' 亂按後解不開：' + ok);
  }
});

test('鐘樓離房重進與存檔：沒解的回到初始；解過的升降台當電梯，走到下面就載上去', { timeout: 180000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry3');
  await run(page, () => { T.press('bellA', 6); T.walk(362); T.until(() => T.o('lift').ledge.top === 295); T.walk(500); T.press('bellB', 6); });
  await go(page, 'belfry3');
  assert.deepEqual(await run(page, () => [T.o('lift').locked, T.o('lift').ledge.top, T.o('span').on, zoneWorld('pro-01').solved]), [null, 470, false, []], '半途的升降台與橋不存');
  for (const room of ['belfry1', 'belfry2', 'belfry3']) { await go(page, room); assert.equal(await solveRoom(page, BELFRY, room), true); }
  await go(page, 'belfry1');
  assert.equal(await run(page, () => (T.put(585), T.step(360), Math.round(battleScene.hero.body.bottom))), 285);
  await go(page, 'belfry2');
  assert.deepEqual(await run(page, () => { T.put(384); T.step(420); const out = [Math.round(battleScene.hero.body.bottom), T.o('liftB').ledge.top]; BattleInput.jumpTap = true; BattleInput.jump = true; T.walk(540); BattleInput.jump = false; T.step(60); out.push(Math.round(battleScene.hero.body.bottom)); return out; }), [295, 212, 212]);
  await go(page, 'belfry3');
  assert.deepEqual(await run(page, () => (T.put(362), T.step(360), [Math.round(battleScene.hero.body.bottom), T.walk(500)])), [295, 295]);
  assert.match(await run(page, () => sessionStorage.getItem(LIVE_STORE)), /belfry3/);
});

test('鐘樓怪物：解開雙升降台才出現、離門 250 以上、打退才開門', { timeout: 150000 }, async t => {
  const page = await open(t, { mobs: true });
  await go(page, 'belfry2'); assert.equal(await run(page, () => battleScene.mobs.getChildren().length), 0);
  await run(page, () => { battleScene.invulnUntil = 1e12; });
  await solveRoom(page, BELFRY, 'belfry2'); await run(page, () => T.step(100));
  const mobs = await run(page, () => { const doors = T.q().passage.holes.map(h => h.op); /* v95 出入口是地板口，舊門零件已不畫 */ return battleScene.mobs.getChildren().map(m => [m.getData('kind'), Math.min(...doors.map(d => Math.abs(d.x - m.getData('home'))))]); });
  assert.equal(mobs.length, 3); for (const [kind, gap] of mobs) assert.ok(gap >= 250, kind + ' 離門 ' + gap);
  assert.deepEqual(await run(page, () => { T.step(6); $('tutorialMsg').textContent = ''; return [T.drop('belfry3'), T.q().key]; }), ['ok', 'belfry2'], '打鬥中地板口蓋著');
  assert.match(await run(page, () => $('tutorialMsg').textContent), /怪物守著門/);
  await run(page, () => { for (let wave = 0; wave < 2; wave++) { for (const m of battleScene.mobs.getChildren()) battleScene.damageMob(m, 999, 1, false); T.step(90); } }); /* v94 兩波 */
  assert.ok((await solved(page)).includes('belfry2-fight'));
});

test('水道怪物離每扇門 250 以上', { timeout: 150000 }, async t => {
  const page = await open(t, { mobs: true });
  await go(page, 'water2'); await run(page, () => { battleScene.invulnUntil = 1e12; });
  await WATER.water2(page); await run(page, () => T.step(100));
  const mobs = await run(page, () => { const doors = T.q().passage.holes.map(h => h.op); /* v95 出入口是地板口，舊門零件已不畫 */ return battleScene.mobs.getChildren().map(m => [m.getData('kind'), Math.min(...doors.map(d => Math.abs(d.x - m.getData('home'))))]); });
  assert.ok(mobs.length > 0); for (const [kind, gap] of mobs) assert.ok(gap >= 250, kind + ' 離門 ' + gap);
});

/* 二段跳：第一段之後隔 gap 幀再按一次，邊跳邊往 dir 移動 */
const doubleJump = (page, x, y, dir, gap) => page.evaluate(([x, y, dir, gap]) => {
  const b = battleScene.hero.body; T.put(x, y); T.step(20); let high = 999;
  BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = dir; T.step(gap); BattleInput.jump = false; T.step(1); BattleInput.jumpTap = true; BattleInput.jump = true;
  for (let i = 0; i < 90; i++) { T.step(); high = Math.min(high, b.bottom); if (dir > 0 && battleScene.hero.x > 540) BattleInput.axisX = 0; if (b.blocked.down && i > 10) break; }
  BattleInput.axisX = 0; BattleInput.jump = false; T.step(90); return [Math.round(high), Math.round(b.bottom)];
}, [x, y, dir, gap]);

for (const job of JOBS) test('鐘樓二不敲鐘過不去：' + job + ' 二段跳、狼、霧、蝠都不能記成解開', { timeout: 200000 }, async t => {
  const page = await open(t, { job });
  await go(page, 'belfry2'); await forms(page);
  await run(page, () => { S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true; });
  /* 驗收重現的走法：從地面左台二段跳上右台；換起跳點、換第二段時機都上不去（出口高台也是） */
  for (const [x, dir] of [[330, 1], [400, 1], [440, 1], [528, 0], [700, 0]]) for (const gap of [10, 18, 26]) {
    const [high] = await doubleJump(page, x, 470, dir, gap);
    assert.ok(high > 212, '從地面 x=' + x + ' 跳到了 ' + high);
  }
  assert.deepEqual(await solved(page), []);
  /* 三種變身：每一種都從左台出發往右台、出口衝；蝙蝠飛得上去，可是沒敲鐘不算 */
  for (const form of ['狼', '霧', '蝠']) {
    const stood = await page.evaluate(form => {
      const s = battleScene, name = form === '蝠' ? '蝙蝠' : form; T.put(384); T.step(30);
      s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.transform(name); if (s.form !== name) throw new Error('沒變成' + name);
      if (name === '蝙蝠') { BattleInput.axisY = -1; T.step(70); BattleInput.axisY = 0; T.walk(528); s.revertForm('toggle'); T.step(120); }
      else { BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = 1; for (let i = 0; i < 60; i++) { s.mana = 100; T.step(); if (s.hero.x > 520) break; } BattleInput.axisX = 0; BattleInput.jump = false; T.step(90); if (s.form !== '人') s.revertForm('toggle'); T.step(60); }
      return [Math.round(s.hero.x), Math.round(s.hero.body.bottom)];
    }, form);
    if (form === '蝠') assert.equal(stood[1], 212, '蝙蝠確實站上了右台');
    await run(page, () => T.step(90));
    assert.deepEqual(await solved(page), [], form + ' 不敲鐘不能算解開');
  }
  assert.equal(await run(page, () => { T.put(1060, 212); T.step(10); BattleInput.axisX = 1; T.step(30); BattleInput.axisX = 0; return T.q().key; }), 'belfry2');
  /* 敲了鐘但沒搭左台升上去，直接飛上右台也不算 */
  await run(page, () => { T.press('reset', 300); T.press('bell', 6); T.put(528, 212); T.step(300); });
  assert.deepEqual(await solved(page), []);
  /* 照正解還是走得通 */
  await run(page, () => { AIR_JUMP.trial = false; });
  assert.equal(await solveRoom(page, BELFRY, 'belfry2'), true);
});

/* 箱子畫面位置、碰撞框一定要跟程式記的格子一致 */
const crateAt = page => page.evaluate(() => { const c = T.o('crate'); return [c.slot, Math.round(c.x), Math.round((c.box.left + c.box.right) / 2), c.moving]; });
const agree = async (page, slots, why) => { const [slot, x, box, moving] = await crateAt(page); assert.deepEqual([x, box, moving], [slots[slot], slots[slot], false], why); return slot; };

test('水道箱子：推完連按上、推到一半歸位、切頁、掉幀，畫面位置都和格號一致', { timeout: 180000 }, async t => {
  const page = await open(t);
  for (const [room, slots] of [['water2', [430, 550, 670]], ['water3', [430, 598, 737]]]) {
    await go(page, room);
    if (room === 'water3') await press(page, 'gold', 90);
    /* 站在左邊推完一下，人不動一直按上：不能按到歸位鈴，也不能把格號弄亂 */
    await run(page, x => { T.put(x); T.step(10); for (let i = 0; i < 25; i++) { const n = T.q().near(); if (n) T.q().use(n); T.step(3); } T.step(90); }, slots[0] - 30);
    assert.equal(await agree(page, slots, room + ' 連按'), 1, room + ' 站在原地只推得動一格（箱子走遠就按不到了）');
    /* 水道三歸位會把左池注滿：先排掉才推得動。kick＝站到左邊推一下，回傳有沒有真的動起來 */
    await run(page, () => {
      T.drain = () => { if (T.o('gold') && T.o('left').full) T.o('gold').act(); };
      T.kick = () => { T.drain(); const c = T.o('crate'); T.put(c.x - 30); T.step(30); c.act(); const moving = c.moving; return moving; };
      T.home = () => { T.o('bell').use(); T.step(90); T.drain(); T.step(30); };
    });
    /* 推到一半歸位、歸位完馬上再推 */
    for (const gap of [1, 5, 12]) {
      assert.equal(await run(page, gap => { T.home(); const moving = T.kick(); T.step(gap); T.o('bell').use(); T.step(90); return moving; }, gap), true);
      assert.equal(await agree(page, slots, room + ' 第 ' + gap + ' 幀歸位'), 0);
    }
    assert.equal(await run(page, () => { T.home(); T.kick(); T.step(3); T.o('bell').use(); const moving = T.kick(); T.step(90); return moving; }), true);
    assert.equal(await agree(page, slots, room + ' 歸位後立刻再推'), 1, room + ' 歸位後立刻再推');
    /* 推到一半切走分頁（場景暫停）再回來 */
    await run(page, () => { T.home(); T.kick(); T.step(4); battleScene.scene.pause(); T.step(120); battleScene.scene.resume(); T.step(90); });
    assert.equal(await agree(page, slots, room + ' 切頁'), 1, room + ' 切頁');
    /* 掉幀：一幀就跳很久 */
    await run(page, () => { T.home(); T.kick(); for (const dt of [250, 400, 16]) { battleScene.clearHitstop(); phaserGame.step(T.now += dt, dt); } T.step(90); });
    assert.equal(await agree(page, slots, room + ' 掉幀'), 1, room + ' 掉幀');
    /* 推到一半離開房間再回來：回到起點 */
    assert.equal(await run(page, () => { T.home(); const moving = T.kick(); T.step(3); return moving; }), true);
    await go(page, room);
    assert.equal(await agree(page, slots, room + ' 重進'), 0);
  }
});

/* 手機右側的按鍵：走到門口、鑰匙台、機關前面時，它要露在按鍵左邊；剛進房時鏡頭不偏，整間看得到 */
for (const [w, h] of [[667, 375], [844, 390]]) test('手機 ' + w + '×' + h + '：B 批九區走到每樣東西前面，都不被右側按鍵蓋住', { timeout: 240000 }, async t => {
  const page = await open(t, { phone: [w, h] });
  const bad = [];
  for (const room of ['tower1', 'tower2', 'tower3', 'water1', 'water2', 'water3', 'belfry1', 'belfry2', 'belfry3']) {
    await go(page, room);
    await run(page, () => T.step(60));
    assert.equal(await run(page, () => Math.round(battleScene.cameras.main.scrollX)), 0, room + ' 剛進房鏡頭不偏');
    bad.push(...await run(page, room => {
      const c = battleScene.game.canvas.getBoundingClientRect(), k = c.width / 1170; /* 畫布左右壓扁鋪滿，要用橫向比例換算 */
      const right = Math.min(...['tDash', 'tMagic', 'tJump', 'tAtk'].map(i => document.getElementById(i).getBoundingClientRect().left)) / k, out = [];
      for (const d of T.q().data.things) {
        if (d.x === undefined || !T.o(d.id)?.use) continue;
        T.q().phase = 'explore'; T.put(Math.min(Math.max(d.x, 36), 1134)); T.step(90);
        const x = d.x - battleScene.cameras.main.scrollX;
        if (x + 45 > right || x < 0) out.push(room + '/' + d.id + ' 畫面 x=' + Math.round(x));
      }
      return out;
    }, room));
  }
  assert.deepEqual(bad, []);
});

test('手機 667×375：提示折成兩三行時，目標文字排在提示框下面', { timeout: 120000 }, async t => {
  const page = await open(t, { phone: [667, 375] });
  for (const room of ['tower3', 'water3', 'belfry3']) {
    await go(page, room);
    for (const text of [null, '守門人：箱子要到右邊去，可是中間的水閘關著。什麼時候它才會開？先想一想兩邊的水。']) {
      const r = await run(page, text => {
        if (text) T.q().say0(text); T.step(2);
        const c = battleScene.game.canvas.getBoundingClientRect(), tip = document.getElementById('tutorialMsg').getBoundingClientRect();
        return { tip: (tip.bottom - c.top) * 540 / c.height, goal: T.q().goalT.y, shown: T.q().goalT.text };
      }, text);
      assert.ok(r.shown.startsWith('目標：'), room);
      assert.ok(r.goal >= r.tip, room + ' 目標 ' + r.goal + ' 提示框下緣 ' + Math.round(r.tip));
    }
  }
});

/* ===== v83 驗收回修 ===== */
const zoneTex = () => battleScene.textures.getTextureKeys().filter(k => k.startsWith('z-') || k.startsWith('quest-ledge-'));

test('v83 走過九房再離場：分區貼圖（含房裡畫的）一張不留，再進房、別的關卡照樣載得回來', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const room of ['tower1', 'tower2', 'tower3', 'water1', 'water2', 'water3', 'belfry1', 'belfry2', 'belfry3']) { await go(page, room); await run(page, () => T.step(5)); }
  assert.ok((await run(page, zoneTex)).length > 20);
  /* v84：離開城門＝走到主幹 */
  const mine = await run(page, () => [...CastleMap.roomArt('trunk-hall').map(a => a[0]), 'z-cm-fogblob']); /* 大廳通往別區的路口要用的霧牆圖 */
  const left = async () => (await run(page, zoneTex)).filter(k => k !== 'quest-ledge-stone' && !k.startsWith('z-cv-miss') && !mine.includes(k)); /* 主幹自己用的石台圖、門的暫代圖不算城門的 */
  const hall = async () => { await run(page, () => { T.wake(); Zones.enter('trunk-hall', ''); }); await inRoom(page, 'trunk-hall'); };
  await hall(); assert.deepEqual(await left(), []);
  await go(page, 'water3'); assert.equal(await run(page, () => ['z-bg-water', 'z-crate', 'z-cv-water-sun', 'quest-ledge-iron'].every(k => battleScene.textures.exists(k))), true);
  await hall(); assert.deepEqual(await left(), []);
  const ledge = await page.evaluate(() => { T.wake(); ZONES.on = false; openRoom('pro-01'); return QUEST_ROOMS['pro-01'].ledge; });
  await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await page.evaluate(l => battleScene.textures.exists('quest-ledge-' + l), ledge), true);
});

/* 敲鐘、左台剛起飛就想換到右台：各種走法都不算；回傳有沒有解開 */
for (const [name, form] of [['二段跳', ''], ['狼', '狼'], ['霧', '霧'], ['蝙蝠', '蝙蝠']]) test('v83 鐘樓二剛起飛就用' + name + '換到右台不算解開', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry2'); await forms(page);
  for (const rise of [42, 80]) {
    const r = await page.evaluate(([form, rise]) => {
      const s = battleScene, A = T.o('liftA'), B = T.o('liftB'), q = T.q();
      zoneWorld('pro-01').solved = []; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = !form;
      T.press('reset', 400); T.press('bell', 6); T.walk(384); T.until(() => A.ledge.top < A.low - rise, 500);
      if (form) { s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.transform(form); if (s.form !== form) return '沒變成' + form; }
      if (form === '蝙蝠') { BattleInput.axisY = -1; T.step(45); BattleInput.axisY = 0; T.walk(528); }
      else { BattleInput.jumpTap = true; BattleInput.jump = true; BattleInput.axisX = 1;
        for (let i = 0; i < 90 && s.hero.x < 520; i++) { if (!form && i === 18) { BattleInput.jumpTap = true; } s.mana = 100; T.step(); }
        BattleInput.axisX = 0; BattleInput.jump = false; }
      if (s.form !== '人') s.revertForm('toggle');
      T.step(400); AIR_JUMP.trial = false;
      return { solved: zoneWorld('pro-01').solved.slice(), chain: q.memo.chain };
    }, [form, rise]);
    assert.deepEqual(r, { solved: [], chain: '' }, '左台升了 ' + rise);
  }
});

test('v83 鐘樓二正常換乘：早一點、晚一點走過去都算；歸位鈴清掉換乘紀錄；月鐘只在最後一下變紅', { timeout: 150000 }, async t => {
  const page = await open(t);
  for (const [name, when] of [['早', 'A.ledge.top <= A.high + 14'], ['晚', 'A.ledge.top <= A.high && B.ledge.top >= B.low && ++held > 55']]) {
    await go(page, 'belfry1'); await run(page, () => { zoneWorld('pro-01').solved = []; }); await go(page, 'belfry2');
    const ok = await page.evaluate(when => {
      const A = T.o('liftA'), B = T.o('liftB'); let held = 0;
      T.press('bell', 6); T.walk(384); if (!T.until(() => eval(when), 600)) return 'no';
      T.walk(528); return T.until(() => zoneWorld('pro-01').solved.includes('belfry2'), 600);
    }, when);
    assert.equal(ok, true, name + '一點走過去');
  }
  await go(page, 'belfry1'); await run(page, () => { zoneWorld('pro-01').solved = []; }); await go(page, 'belfry2');
  assert.deepEqual(await run(page, () => (T.press('bell', 10), [T.q().memo.rung, (T.press('reset', 30), T.q().memo.rung), T.q().memo.chain || ''])), [true, false, '']);
  assert.equal(await run(page, () => T.o('bell').def.urgent < 1), true);
});

test('v83 鐘樓三：敲完月鐘馬上按歸位鈴，橋不會再伸出來；再敲一次照樣伸', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'belfry3');
  const r = await run(page, () => {
    const L = T.o('lift'), P = T.o('span');
    T.press('bellA', 6); T.walk(362); T.until(() => L.ledge.top <= 295.5, 500); T.walk(500);
    T.press('bellB', 6); T.o('reset').use(); T.step(120); const after = P.on;
    T.put(500, 295); T.step(40); T.press('bellB', 6); T.step(90);
    return [after, P.on];
  });
  assert.deepEqual(r, [false, true]);
});

test('v83 水道：拿到水滴鑰匙後重進，右池一開始就是乾的；單池房提示不提水閘', { timeout: 120000 }, async t => {
  const page = await open(t);
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved = ['water1', 'water3']; w.keys = ['drop']; });
  await go(page, 'water3');
  assert.deepEqual(await run(page, () => [T.o('left').full, T.o('right').full, T.o('right').level > 470]), [false, false, true]);
  await run(page, () => { zoneWorld('pro-01').solved = []; zoneWorld('pro-01').keys = []; });
  await go(page, 'water2');
  const said = await run(page, () => { T.press('valve', 90); const c = T.o('crate'); T.put(c.x - 30); T.step(3); T.q().use(c); T.step(5); return document.getElementById('tutorialMsg').textContent; });
  assert.equal(said, '箱子浮在水上推不動，先把水排掉。');
});

for (const [w, h] of [[667, 375], [844, 390]]) test('v83 手機 ' + w + '×' + h + '：站上高台看得到人、頭上符號和門名牌；房名橫幅不蓋目標', { timeout: 150000 }, async t => {
  const page = await open(t, { phone: [w, h] });
  await run(page, () => zoneWorld('pro-01').solved.push('belfry2', 'belfry2-fight')); /* v95 高台右邊的門拿掉了：解開後台上是寶箱，量它頭上的符號 */
  await go(page, 'belfry2');
  const banner = await run(page, () => {
    T.step(2); const b = document.getElementById('roomBanner').getBoundingClientRect(), c = battleScene.game.canvas.getBoundingClientRect(), g = T.q().goalT;
    return { top: b.top, bottom: b.bottom, goalTop: c.top + g.getBounds().y * c.height / 540, goalBottom: c.top + g.getBounds().bottom * c.height / 540 };
  });
  assert.ok(banner.bottom <= banner.goalTop + 1 || banner.top >= banner.goalBottom - 1, JSON.stringify(banner)); /* v94 橫幅在最上面一格 */
  const r = await run(page, () => {
    T.q().phase = 'explore'; T.put(1000, 212); T.step(90);
    const s = battleScene, q = T.q(), c = s.game.canvas.getBoundingClientRect(), tip = document.querySelector('.tip-row').getBoundingClientRect(), mark = s.heroMark.im.getBounds();
    return { tipTop: (tip.top - c.top) * 540 / c.height, markTop: mark.y, shown: s.heroMark.im.visible, names: q.plates.filter(p => ['下一間 ▶', '守門人提燈'].includes(p.t.text)).map(p => Math.round(p.t.y)) };
  });
  assert.ok(r.tipTop > 440, '提示框在地板帶：' + r.tipTop); assert.ok(r.shown && r.markTop >= -4, '高台上的符號 ' + JSON.stringify(r)); /* 符號會上下浮 3px，212 高台剛好貼著畫面上緣 */
  assert.ok(r.names.every(y => y > 212 && y < 540), String(r.names));
  await go(page, 'belfry3');
  /* v95 回聲橋的捷徑是地面的缺口：提燈的名牌要留在高台下面，也不蓋在缺口上 */
  const gap = await run(page, () => { T.q().phase = 'explore'; T.put(835, 295); T.step(90);
    const lamp = T.q().plates.find(p => p.t.text === '守門人提燈').t.getBounds(), hole = T.q().passage.holes.find(h => h.op.id === 'short-belfry');
    return { lamp: lamp.y, hole: hole.y, apart: lamp.x + lamp.width < hole.x0 || lamp.x > hole.x1, body: document.body.classList.contains('hero-high') }; });
  assert.ok(gap.hole === 470 && gap.lamp > 315 && gap.apart && !gap.body, JSON.stringify(gap));
});

test('v83 卡住時看得懂：浮箱推到底說繞哪邊、望塔兩個落點、鐘梯站到頂、雙台齊平喊往右、月鐘沒接上會講', { timeout: 200000 }, async t => {
  const page = await open(t);
  const tip = () => run(page, () => $('tutorialMsg').textContent), floats = () => run(page, () => battleScene.children.list.filter(o => o.type === 'Text' && o.visible).map(o => o.text));
  await go(page, 'water2');
  /* 站右邊敲到最左格，再敲一次：要繞到左邊往右推；另一頭反過來 */
  const push = side => run(page, side => { const c = T.o('crate'); T.put(c.x + side); T.step(3); T.q().use(c); T.step(40); return document.getElementById('tutorialMsg').textContent; }, side);
  await push(40); assert.match(await push(40), /最左邊.*繞到箱子左邊，往右推/);
  for (let i = 0; i < 2; i++) await push(-40);
  assert.match(await push(-40), /最右邊.*繞到箱子右邊，往左推/);
  await go(page, 'tower3');
  assert.deepEqual(await run(page, () => T.q().things.filter(o => o.type === 'spot').map(o => [o.def.x, o.def.y])), [[342, 269], [830, 394]]);
  assert.deepEqual(await run(page, () => T.q().thing('m1').def.states.map(s => [s.to.x, s.to.y])), [[342, 269], [830, 394]], '落點就是鏡子照得到的那兩處');
  await go(page, 'belfry1');
  await run(page, () => { T.press('bell', 6); const L = T.o('lift'); T.put((L.ledge.x1 + L.ledge.x2) / 2, L.ledge.top); T.step(130); });
  assert.match(await tip(), /站到頂再離開/);
  await go(page, 'belfry2');
  await run(page, () => { T.press('bell', 6); const A = T.o('liftA'), B = T.o('liftB'); T.put(384, A.ledge.top); T.until(() => A.ledge.top < 400 && Math.abs(A.ledge.top - B.ledge.top) < 4); T.step(2); });
  assert.match(await tip(), /現在往右走/); assert.ok((await floats()).includes('現在往右走！'));
  await go(page, 'belfry3');
  await run(page, () => { T.put(545, 295); T.step(10); T.press('bellB', 20); });
  assert.match(await tip(), /月鐘還沒接上/); assert.ok((await floats()).includes('月鐘還沒接上'));
});

test('v83 開城門的演出中一直按著方向鍵：演完不會自己走，放開再按才走', { timeout: 120000 }, async t => {
  const page = await open(t);
  await run(page, () => { const w = zoneWorld('pro-01'); w.solved = ['bridge']; w.keys = ['drop', 'moon', 'bell']; });
  await page.evaluate(() => { window.T.wake(); Zones.enter('court', 'water'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.quest.phase === 'scene', null, { timeout: 30000 });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.quest.phase === 'explore', null, { timeout: 30000 });
  const from = await run(page, () => battleScene.hero.x);
  await page.waitForTimeout(700);
  assert.ok(await run(page, from => Math.abs(battleScene.hero.x - from) < 8, from), '按住的鍵作廢');
  await page.keyboard.up('ArrowRight'); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400);
  assert.ok(await run(page, from => battleScene.hero.x > from + 40, from), '重新按就會走');
  await page.keyboard.up('ArrowRight');
});

test('v83 手機高台：頭上符號壓到目標字時先收起來，走開就回來', { timeout: 90000 }, async t => {
  const page = await open(t, { phone: [667, 375] });
  await run(page, () => { zoneWorld('pro-01').solved = ['belfry1', 'belfry2', 'belfry2-fight']; });
  await go(page, 'belfry3');
  const at = x => run(page, x => { T.q().phase = 'explore'; T.put(x, 295); T.step(40); const s = battleScene, g = T.q().goalT, m = s.heroMark.im;
    const over = m.visible && m.getBounds().y < g.y + g.height && Math.abs(s.hero.x - s.cameras.main.scrollX - 585) < g.width / 2 + 30;
    return [g.text.length > 0, m.visible, over, g.alpha]; }, x);
  const door = await run(page, () => T.o('key').x); /* v93 高台上的出口改成升降籠，改用同一座高台上還沒拿的鑰匙（頭上一樣有符號） */
  const near = await at(door);
  assert.deepEqual([near[0], near[1], near[2], near[3]], [true, true, true, 0], '站在高台的鑰匙前：頭上符號壓到字，字收起來：' + JSON.stringify(near));
  const away = await run(page, () => { T.q().phase = 'explore'; T.put(300, 470); T.step(40); return T.q().goalT.alpha; });
  assert.equal(away, 1, '下到地面、離開那行字，字就回來');
});
