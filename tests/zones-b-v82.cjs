/* v82 城門解謎版 B 批：城樓、地下水道、鐘樓。每題正解走通、錯誤順序不會過、亂按不卡死、三職與三變身跳不過、上下層不誤觸、重進還原 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
async function open(t, { job = 'builder', mobs = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([j, mobs]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = !mobs; pickJob(j); startGame(); ZONES.on = true;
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
    };
  }, [job, mobs]);
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
async function go(page, key, at = 'back') { await page.evaluate(([k, at]) => { window.T.wake(); Zones.enter(k, at); }, [key, at]); await inRoom(page, key); await page.evaluate(() => T.freeze()); }
const run = (page, fn, arg) => page.evaluate(fn, arg);
/* 用鍵盤的攻擊鍵敲（真的走武器判定） */
async function hit(page, id, dx = -60, dy) {
  await page.evaluate(([id, dx, dy]) => { const t = T.o(id); T.put(t.x + dx, dy ?? t.base); battleScene.face = dx < 0 ? 1 : -1; T.step(20); }, [id, dx, dy]);
  await page.keyboard.down('z'); await page.evaluate(() => T.step(3)); await page.keyboard.up('z'); await page.evaluate(() => T.step(70));
}
/* 出口門：回傳按下去之後停在哪一間（沒開就還在原地） */
async function exit(page, from, id = 'next') {
  const out = await page.evaluate(id => T.press(id, 0), id);
  if (out !== 'ok') return out;
  await page.evaluate(() => T.wake()); await page.waitForTimeout(700);
  const key = await page.evaluate(() => battleScene.quest.key);
  if (key === from) await page.evaluate(() => T.freeze()); else await inRoom(page, key);
  return key;
}
const solved = page => page.evaluate(() => zoneWorld().solved.slice());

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
  assert.equal(await exit(page, 'tower1'), 'tower2');
  await run(page, () => T.freeze());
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
  assert.deepEqual(await run(page, () => [zoneWorld().solved.includes('tower3'), T.q().phase, T.o('stone').open]), [true, 'explore', true]);
  await run(page, () => T.step(80));
  assert.equal(await run(page, () => T.press('key')), 'ok');
  assert.deepEqual(await run(page, () => [zoneWorld().keys, zoneWorld().short]), [['moon'], ['tower']]);
  assert.equal(await exit(page, 'tower3', 'home'), 'court');
  assert.deepEqual(await run(page, () => [Math.round(battleScene.hero.x), battleScene.quest.thing('gate').opened()]), [1325, false]);
});

test('城樓錯誤順序不會過：木板沒敲、鏡二沒升上去、只轉鏡一都不算解開', { timeout: 150000 }, async t => {
  const page = await open(t);
  await go(page, 'tower2');
  assert.deepEqual(await run(page, () => [T.turn('m1', 1), T.turn('m2', 2), (T.step(60), zoneWorld().solved.length)]), [true, true, 0], '木板擋著，光到不了上面');
  assert.equal(await exit(page, 'tower2'), 'tower2');
  await go(page, 'tower3');
  const r = await run(page, () => {
    const out = [];
    out.push(T.turn('m2', 2), (T.step(60), zoneWorld().solved.length)); /* 鏡二還在地上就先轉好 */
    out.push(T.o('lift').ledge.top);
    T.turn('m1', 1); T.step(240); out.push(T.o('lift').locked, zoneWorld().solved.length); /* 只轉鏡一 */
    T.turn('m2', 0); T.turn('m1', 0); T.step(60); out.push(zoneWorld().solved.length); /* 鏡二背對著，光打回不去 */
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
    const far = await run(page, () => {
      const s = battleScene, out = {}; S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; AIR_JUMP.trial = true;
      for (const form of ['蝙蝠', '霧', '狼', '人']) {
        T.put(600); s.mana = 100; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; if (form !== '人') s.transform(form);
        let max = 0; BattleInput.axisX = 1; if (form === '蝙蝠') BattleInput.axisY = -1;
        for (let i = 0; i < 200; i++) { s.mana = 100; if (form === '人' && i % 25 === 0) BattleInput.jumpTap = true; T.step(); max = Math.max(max, s.hero.x); }
        BattleInput.axisX = BattleInput.axisY = 0; out[form] = Math.round(max); if (s.form !== '人') s.revertForm('toggle'); T.step(90);
      }
      AIR_JUMP.trial = false; return out;
    });
    for (const [form, x] of Object.entries(far)) assert.ok(x < wall - 40, room + ' ' + form + ' 到了 ' + x);
    /* 就算硬放到門前，門和鑰匙也不理 */
    const msg = await run(page, () => { const out = T.press(T.o('next') ? 'next' : 'home', 20); return [out, T.q().key, $('tutorialMsg').textContent]; });
    assert.equal(msg[0], 'ok'); assert.equal(msg[1], room); assert.match(msg[2], /不通|鑰匙/);
  }
  assert.deepEqual(await run(page, () => [T.press('key', 20), zoneWorld().keys, zoneWorld().solved]), ['ok', [], []]);
});

test('城樓亂按 300 步之後仍可解', { timeout: 200000 }, async t => {
  const page = await open(t);
  for (const room of ['tower1', 'tower2', 'tower3']) {
    await go(page, room);
    await mash(page, 11 + room.length + room.charCodeAt(5));
    if (await run(page, () => T.q().key) !== room) await go(page, room);
    await run(page, () => { T.step(200); if (T.o('bell') && !zoneWorld().solved.includes(T.q().data.solve)) T.reset(); });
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
  const mobs = await run(page, () => { const doors = T.q().things.filter(t => t.type === 'door'); return battleScene.mobs.getChildren().map(m => [m.getData('kind'), Math.min(...doors.map(d => Math.abs(d.x - m.getData('home'))))]); });
  assert.equal(mobs.length, 3); for (const [kind, gap] of mobs) assert.ok(gap >= 250, kind + ' 離門 ' + gap);
  assert.equal(await run(page, () => (T.press('next', 20), T.q().key)), 'tower2');
  assert.match(await run(page, () => $('tutorialMsg').textContent), /怪物守著門/);
  await run(page, () => { for (const m of battleScene.mobs.getChildren()) battleScene.damageMob(m, 999, 1, false); T.step(90); });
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
      const list = q.things.filter(t => t.type !== 'door'), t = list[rnd(list.length)], act = rnd(6);
      T.put(t.x + rnd(101) - 50, rnd(3) ? t.base : 470);
      battleScene.face = t.x >= battleScene.hero.x ? 1 : -1;
      if (act < 2) { T.step(2); const n = q.near(); if (n && n.type !== 'door') q.use(n); }
      else if (act < 4) BattleInput.attackTap = battleScene.face;
      else if (act === 4) BattleInput.jumpTap = true;
      else T.step(rnd(40));
      T.step(6 + rnd(20)); if (QuestUi.open) QuestUi.close(); BattleInput.axisX = 0;
    }
  }, seed);
}
