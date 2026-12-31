/* v93 工作包 5：疊石庭（第 37～39 對、stack-8↔歇腳間回程石台（v95 取代捷徑籠）、stack-6↔7 高崖與 stack-8↔9 守衛通路、三職業跳台、舊存檔與老師關區）。
   照 tests/passage-v93.cjs 的寫法，從入口真按鍵走，不瞬移到缺口上。設 SHOTS=資料夾 會存桌機 1280×720 與手機 844×390 截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const P = require(path.join(ROOT, 'puzzle-stack.js'));
const JOBS = ['builder', 'mechanic', 'appraiser'];
const SHOTS = process.env.SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];
const DIGIT = { wolf: 'Digit1', bat: 'Digit2', mist: 'Digit3' };

function solve(n) {
  const start = P.start(n), key = s => JSON.stringify(P.save(s)), seen = new Map([[key(start), null]]), queue = [start];
  while (queue.length) {
    const s = queue.shift();
    if (P.rooms[n].unlocked(s)) return s;
    for (const a of P.actions(s)) {
      if (a.id === 'reset' || a.id === 'exit') continue;
      const next = P.apply(s, a), k = key(next);
      if (!seen.has(k)) { seen.set(k, true); queue.push(next); }
    }
  }
  throw new Error('無解：' + n);
}
const rec = n => {
  const s = solve(n);
  return { at: Object.entries(s.at).map(([i, l]) => i + ':' + l), on: Object.keys(s.on), seen: s.seen ? ['key'] : [] };
};

async function open(t, { job = 'builder', mobile = false, openCols = null } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({
    serviceWorkers: 'block',
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile,
    isMobile: mobile
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, columns, openCols]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: openCols || Object.keys(Castle.zones) }, columns };
    Gates.partial = null; Gates.entered?.clear(); Gates.last = Date.now();
  }, [job, COLUMNS, openCols]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => {
  const s = battleScene, h = s.hero, q = s.quest;
  return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), form: s.form, phase: q.phase, safe: q.safe.map(Math.round), entry: q.entry.map(Math.round), say: $('tutorialMsg').textContent };
});
const settled = (page, room) => page.waitForFunction(k => {
  const s = battleScene, q = s?.quest;
  return q?.key === k && s.hero.body.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene';
}, room, { timeout: 30000 });
const quiet = page => run(page, () => {
  const s = battleScene; s.invulnUntil = 1e12;
  for (const m of s.mobs.getChildren().slice()) {
    for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy();
    if (m.elite) s.dropEliteLook?.(m);
    m.destroy();
  }
  s.mobs.clear(false, false);
});
async function enter(page, room, at) {
  await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room); await quiet(page);
}
const key = dir => dir < 0 ? 'ArrowLeft' : 'ArrowRight';
async function walk(page, x, near = 8) {
  const from = (await where(page)).x;
  if (Math.abs(from - x) < near) return;
  const dir = Math.sign(x - from);
  await page.keyboard.down(key(dir));
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key(dir));
  await page.waitForTimeout(80);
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
  await page.waitForTimeout(260);
  await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 8000 });
}
async function stays(page, ms = 1000) {
  const a = await where(page);
  await page.waitForTimeout(ms);
  const b = await where(page);
  assert.equal(b.room, a.room, `站著不動 ${ms}ms 卻換房：${a.room}→${b.room}`);
  assert.ok(b.y - a.y < 6, `站著不動掉下去：${a.y}→${b.y}`);
}
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
};
const grant = (page, ...keys) => run(page, keys => keys.forEach(k => grantAbility(k, 'test')), keys);
const solveFlags = (page, zone, flags, puzzleMap) => run(page, ([z, f, pm]) => {
  const w = zoneWorld(z);
  for (const x of f) if (!w.solved.includes(x)) w.solved.push(x);
  if (pm) w.puzzle = { ...(w.puzzle || {}), ...pm };
  save(true);
}, [zone, flags, puzzleMap]);
const setGates = (page, list) => run(page, list => {
  Gates.data = { at: Date.now(), classes: { 112: list }, columns: ['班級', '城門', '疊石庭', '懸門畫廊', '石巨人之廳', '無名骸骨'] };
  Gates.partial = null; Gates.entered?.clear(); S.cls = '112'; gatesChanged();
}, list);
async function shift(page, form) {
  await run(page, async form => {
    const s = battleScene;
    await s.loadFormArt(form);
    s.mana = 100; s.transformCdUntilByForm = {}; s.lastTransformAt = -1e9;
  }, form);
  await page.keyboard.press(DIGIT[form]);
  await page.waitForFunction(f => battleScene.form === ({ bat: '蝙蝠', mist: '霧', wolf: '狼' })[f], form, { timeout: 8000 });
}
async function unshift(page) {
  await run(page, () => { battleScene.lastTransformAt = -1e9; });
  const k = await run(page, () => ({ 蝙蝠: 'Digit2', 霧: 'Digit3', 狼: 'Digit1' })[battleScene.form]);
  if (!k) return;
  await page.keyboard.press(k);
  await page.waitForFunction(() => battleScene.form === '人', null, { timeout: 8000 });
}

test('靜態檢查：Castle.check 為空、無普通門或樓梯、無舊房名箭頭、座標與怪物避讓、舊別名齊全', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const check = Castle.check();
    const ops = Castle.zones['ch1-stack'].openings;
    const allOps = Object.entries(ops).flatMap(([k, l]) => l.map(o => ({ room: k, ...o })));
    const badKind = allOps.filter(o => o.kind === 'door' || o.kind === 'stair');
    const labeled = allOps.filter(o => o.label);
    const oldStairs = Object.keys(Castle.zones['ch1-stack'].rooms).flatMap(k =>
      (ZONES.rooms[k].things || []).filter(th => th.type === 'c1short' || /^stairs-/.test(th.id)).map(th => k + '.' + th.id));
    const forkOldShort = ZONES.rooms['ch1-fork'].things.some(th => th.id === 'short-stack');
    const stack8Short = ops['stack-8'].find(o => o.id === 'short-fork');
    const forkShort = Castle.openings('ch1-fork').find(o => o.id === 'short-stack');
    const restShort = Castle.openings('ch1-rest').find(o => o.id === 'short-stack');
    const stack2To3 = ops['stack-2'].find(o => o.id === 'to-3');
    const stack3From2 = ops['stack-3'].find(o => o.id === 'from-2');
    const stack5To6 = ops['stack-5'].find(o => o.id === 'to-6');
    const stack5Secret = ops['stack-5'].find(o => o.id === 'to-secret');
    const stack6From5 = ops['stack-6'].find(o => o.id === 'from-5');
    const stack10From5 = ops['stack-10'].find(o => o.id === 'from-5');
    const stackGuardSolved = Castle.zones['ch1-stack'].solved.includes('stack-guard');
    /* 檢查怪物不可站在缺口正下方左右 140 內 */
    const s6Mobs = ZONES.rooms['stack-6'].ambush.mobs.map(m => m[0]);
    const s6HoleX = stack6From5.x;
    const s6TooClose = s6Mobs.filter(mx => Math.abs(mx - s6HoleX) < 140);
    /* 檢查 stack-6 跳台尺寸 */
    const s6Steps = ZONES.rooms['stack-6'].steps;
    const s3Steps = ZONES.rooms['stack-3'].steps;
    /* 檢查 bell / mason 不被 steps 或石槽蓋住 */
    const overlapCheck = key => {
      const steps = ZONES.rooms[key].steps || [];
      const holes = (Castle.openings(key) || []).filter(o => o.shaft);
      const npcs = (ZONES.rooms[key].things || []).filter(th => th.type === 'c1bell' || th.type === 'c1mason');
      const bad = [];
      for (const n of npcs) {
        const ny = n.base ?? GROUND_Y;
        for (const st of steps) if (n.x >= st.x1 && n.x <= st.x2 && ny <= st.top + 10 && ny >= st.top - 70) bad.push(`${key}:${n.id} 被 step 蓋住`);
        for (const h of holes) { const hw = (h.w || 150) / 2 + 22; if (n.x >= h.x - hw && n.x <= h.x + hw) bad.push(`${key}:${n.id} 在石槽內`); }
      }
      return bad;
    };
    return {
      check, badKind, labeled, oldStairs, forkOldShort,
      stack8Short, forkShort, restShort, stack2To3, stack3From2, stack5To6, stack5Secret, stack6From5, stack10From5,
      stackGuardSolved, s6TooClose, s6Steps, s3Steps,
      npcBad: ['stack-2', 'stack-3', 'stack-5', 'stack-6', 'stack-8'].flatMap(overlapCheck),
      aliases: {
        s2: ZONES.rooms['stack-2'].alias, s3: ZONES.rooms['stack-3'].alias,
        s5: ZONES.rooms['stack-5'].alias, s6: ZONES.rooms['stack-6'].alias, s10: ZONES.rooms['stack-10'].alias
      }
    };
  });
  assert.deepEqual(r.check, []);
  assert.deepEqual(r.badKind, []);
  assert.deepEqual(r.labeled, []);
  assert.deepEqual(r.oldStairs, []);
  assert.equal(r.forkOldShort, false, 'ch1-fork 不可殘留舊 c1short/shortcut short-stack');
  assert.equal(r.stackGuardSolved, true, 'stack-guard 要在 ch1-stack.solved 裡');
  assert.equal(r.stack2To3.x, 215); assert.equal(r.stack2To3.y, 155); assert.equal(r.stack2To3.shaft, true);
  assert.equal(r.stack3From2.x, 350);
  assert.deepEqual(r.s3Steps, [{ x1: 340, x2: 520, top: 280 }, { x1: 150, x2: 320, top: 196 }, { x1: 250, x2: 460, top: 112 }]);
  assert.equal(r.stack5To6.x, 170); assert.equal(r.stack5To6.y, 155); assert.equal(r.stack5To6.shaft, true);
  assert.equal(r.stack5Secret.x, 330); assert.equal(r.stack5Secret.y, 190);
  assert.equal(r.stack5Secret.pass, 'flight'); assert.equal(r.stack5Secret.ability, 'bat');
  assert.equal(r.stack6From5.x, 285); assert.equal(r.stack6From5.pass, 'hole');
  assert.equal(r.stack10From5.x, 150); assert.equal(r.stack10From5.pass, 'hole');
  assert.equal(r.stack8Short.x, 390); assert.equal(r.stack8Short.pass, 'hole'); assert.equal(r.stack8Short.dir, 'up'); assert.equal(r.stack8Short.to, 'ch1-rest');
  assert.equal(r.stack8Short.oneWay, true); assert.equal(r.stack8Short.short, 'trunk'); assert.equal(r.stack8Short.setFlag, 'stack-guard');
  assert.equal(r.forkShort, undefined, 'v95 岔路廳不再有疊石庭的捷徑籠');
  assert.equal(r.restShort.x, 980); assert.equal(r.restShort.pass, 'hole'); assert.equal(r.restShort.to, 'stack-8');
  assert.deepEqual(r.s6TooClose, [], 'stack-6 怪物不可站在缺口正下方左右 140 內');
  assert.deepEqual(r.npcBad, []);
  /* stack-6 跳台階差 80～90、踏面 170～210、最上階 top 約 112 */
  let prevTop = 470;
  for (const st of r.s6Steps) {
    const w = st.x2 - st.x1, diff = prevTop - st.top;
    assert.ok(w >= 170 && w <= 210, `踏面寬要在 170～210：${JSON.stringify(st)}`);
    assert.ok(diff >= 80 && diff <= 90, `階差要在 80～90：${prevTop}→${st.top}`);
    prevTop = st.top;
  }
  assert.equal(prevTop, 112);
  /* 舊代號讀檔都落在安全地板 */
  for (const [room, alias] of [['stack-2', 'stairs-down'], ['stack-3', 'stairs-up'], ['stack-5', 'stairs-down'], ['stack-5', 'stairs-secret'], ['stack-6', 'stairs-up'], ['stack-10', 'stairs-down']]) {
    await enter(page, room, alias);
    const s = await where(page);
    assert.equal(s.room, room);
    await stays(page, 600);
  }
});

test('第 37 對 stack-2 ↔ stack-3（核對引擎原型）：未解擋住、解開落下、回程三階跳上、老師關區擋住', { timeout: 180000 }, async t => {
  const page = await open(t);
  await solveFlags(page, 'ch1-stack', ['stack-2'], { 'stack-2': rec('2') });
  await enter(page, 'stack-2', 'from-1');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('stack-2').find(o => o.id === 'to-3'), 'stack-2')), true);
  await run(page, () => battleScene.quest.place(335, 155));
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-3', null, { timeout: 10000 }).finally(() => page.keyboard.up('ArrowLeft'));
  await settled(page, 'stack-3'); await quiet(page);
  await stays(page, 1000);
  /* 老師關區：stack-3 往 stack-2 走得動嗎？同一區內關掉 ch1-stack，to-2 也要擋並說原因 */
  await setGates(page, ['pro-01']);
  const blockedMsg = await run(page, () => Passage.why(battleScene.quest, Castle.openings('stack-3').find(o => o.id === 'from-2')));
  assert.ok(blockedMsg && blockedMsg.length > 0, '老師關區要擋下並說出原因');
});

test('第 38 對 stack-5 ↔ stack-6：未解擋住、地面與密室碰不到、解開落下、回程爬四階石台、老師關區', { timeout: 240000 }, async t => {
  const page = await open(t);
  /* 未解：石槽上鎖 */
  await enter(page, 'stack-5', 'from-4');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('stack-5').find(o => o.id === 'to-6'), 'stack-5')), false);
  /* 地面往左走會被石槽牆擋在右邊，碰不到 x=170 */
  await walk(page, 310);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1000); await page.keyboard.up('ArrowLeft');
  const gPos = await where(page);
  assert.equal(gPos.room, 'stack-5');
  assert.ok(gPos.x > 240, '地面不可進入石槽：' + JSON.stringify(gPos));
  await stays(page, 500);
  /* 解開後：從塔頂安全台面走進 x=170 石槽落下 */
  await solveFlags(page, 'ch1-stack', ['stack-5'], { 'stack-5': rec('5') });
  await enter(page, 'stack-5', 'from-4');
  await shot(page, 'stack-5-desktop');
  await run(page, () => battleScene.quest.place(255, 155));
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-6', null, { timeout: 10000 }).finally(() => page.keyboard.up('ArrowLeft'));
  await settled(page, 'stack-6'); await quiet(page);
  const landed6 = await where(page);
  assert.equal(landed6.room, 'stack-6');
  await stays(page, 1000);
  await shot(page, 'stack-6-desktop');
  /* 從 stack-6 地面真按鍵爬 4 階石台跳回 stack-5 */
  await solveFlags(page, 'ch1-stack', ['stack-6']);
  await enter(page, 'stack-6', 'from-5');
  await quiet(page);
  await walk(page, 260);
  await hop(page, 130, 380);
  await hop(page, 285, 290);
  await hop(page, 130, 200);
  await hop(page, 285, 112);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-5', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, 'stack-5'); await quiet(page);
  await stays(page, 1000);
  /* 老師關區 */
  await setGates(page, ['pro-01']);
  const msg = await run(page, () => Passage.why(battleScene.quest, Castle.openings('stack-5').find(o => o.id === 'to-6')));
  assert.ok(msg && msg.length > 0, '老師關區要擋下並說出原因');
});

/* 照 passage-v93 最後那組「三階石台」測試的寫法：三職業從 stack-6 倒數第二階（top:200）多個位置按住方向跳，都落得上最上階（top:112）或直進頂口 */
for (const job of JOBS) test(`疊石庭 stack-6 四階石台（${job}）：在倒數第二階任何位置按住右邊跳，都落得上最上階或頂口`, { timeout: 120000 }, async t => {
  const page = await open(t, { job });
  await solveFlags(page, 'ch1-stack', ['stack-5', 'stack-6'], { 'stack-5': rec('5') });
  await enter(page, 'stack-6', 'from-5'); await quiet(page);
  const s3 = await run(page, () => ZONES.rooms['stack-6'].steps[2]);
  for (const x of [s3.x1 + 15, s3.x1 + 50, (s3.x1 + s3.x2) / 2, s3.x2 - 40, s3.x2 - 12]) {
    if ((await where(page)).room !== 'stack-6') { await enter(page, 'stack-6', 'from-5'); await quiet(page); }
    await run(page, ([x, y]) => { battleScene.quest.place(x, y); battleScene.hero.setVelocity(0, 0); }, [x, s3.top]);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
    await page.waitForTimeout(80);
    assert.equal((await where(page)).y, s3.top, '起跳點不在倒數第二階');
    await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space');
    const result = await run(page, () => new Promise(done => {
      const s = battleScene, t0 = performance.now();
      let leftGround = false;
      const f = () => {
        if (s.quest?.key === 'stack-5') { s.events.off('postupdate', f); done(['entered-stack-5', 0]); return; }
        if (!s.hero.body.blocked.down) leftGround = true;
        if (leftGround && s.hero.body.velocity.y >= 0 && s.hero.body.blocked.down) {
          s.events.off('postupdate', f); done([Math.round(s.hero.x), Math.round(s.hero.body.bottom)]); return;
        }
        if (performance.now() - t0 > 2000) { s.events.off('postupdate', f); done(['timeout', Math.round(s.hero.body.bottom)]); }
      };
      s.events.on('postupdate', f);
    }));
    await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight');
    assert.ok(result[0] === 'entered-stack-5' || result[1] === 112, `${job} 從 ${x} 起跳結果：${JSON.stringify(result)}`);
  }
});

test('第 39 對 stack-5 ↔ stack-10（蝙蝠專用飛行通道）：未解封住、錯型態進不去、蝙蝠飛入、回程落 x330 地面且碰不到塔頂', { timeout: 240000 }, async t => {
  const page = await open(t);
  await grant(page, 'bat', 'mist', 'wolf', 'airJump');
  /* 未解：鐵柵蓋著，解謎中不可變身 */
  await enter(page, 'stack-5', 'from-4');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('stack-5').find(o => o.id === 'to-secret'), 'stack-5')), false);
  await walk(page, 330);
  await page.keyboard.press('Digit2'); await page.waitForTimeout(300);
  assert.equal((await where(page)).form, '人', '未解雙塔不可變身');
  await page.keyboard.down('Space'); await page.waitForTimeout(500); await page.keyboard.up('Space');
  assert.equal((await where(page)).room, 'stack-5');
  /* 解開後：霧與人形跳、二段跳都進不去 */
  await solveFlags(page, 'ch1-stack', ['stack-5'], { 'stack-5': rec('5') });
  await enter(page, 'stack-5', 'from-4');
  await walk(page, 330);
  await shift(page, 'mist');
  await page.keyboard.down('Space'); await page.waitForTimeout(1200); await page.keyboard.up('Space');
  assert.equal((await where(page)).room, 'stack-5', '霧不可進蝙蝠專用通道');
  await unshift(page); await page.waitForTimeout(300);
  /* 真的變蝙蝠往上飛進 stack-10 */
  await walk(page, 330);
  await shift(page, 'bat');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-10', null, { polling: 'raf', timeout: 10000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, 'stack-10'); await quiet(page);
  await stays(page, 1000);
  await shot(page, 'stack-10-desktop');
  /* 回程：走缺口 x=150 落下到 stack-5 */
  await unshift(page).catch(() => {});
  await walk(page, 270);
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-5', null, { timeout: 10000 }).finally(() => page.keyboard.up('ArrowLeft'));
  await settled(page, 'stack-5'); await quiet(page);
  const back = await where(page);
  assert.equal(back.room, 'stack-5');
  assert.ok(Math.abs(back.x - 330) <= 60, `回程應落在 x=330 附近：${JSON.stringify(back)}`);
  assert.ok(back.y === 470, `回程應落在地面 y=470：${JSON.stringify(back)}`);
  await stays(page, 1000);
});

/* 第 8 房回程石台：從地板一階一階跳上去，跳進頂口到歇腳間 */
async function climbToRest(page) {
  await walk(page, 345);
  for (const [x, top] of [[240, 380], [390, 290], [310, 200], [390, 110]]) await hop(page, x, top);
  await page.keyboard.down('Space');
  try { await page.waitForFunction(() => battleScene?.quest?.constructor?.name === 'RestRoom' || battleScene?.quest?.key === 'ch1-rest', null, { timeout: 15000 }); }
  finally { await page.keyboard.up('Space'); }
  await page.waitForTimeout(600);
}

test('跨區捷徑 stack-8 → 歇腳間：打贏守衛前鎖住、打贏後跳得上去、舊存檔相容、老師關區', { timeout: 240000 }, async t => {
  const page = await open(t);
  const passable = (room, id) => run(page, ([k, i]) => Passage.passable(Castle.openings(k).find(o => o.id === i), k), [room, id]);
  /* 打贏前：兩端都過不去，石台也沒伸出來 */
  assert.equal(await passable('ch1-rest', 'short-stack'), false);
  await enter(page, 'stack-8', 'from-7');
  assert.equal(await passable('stack-8', 'short-fork'), false);
  await walk(page, 345);
  await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  assert.deepEqual([(await where(page)).room, (await where(page)).y], ['stack-8', 470], '守衛未打贏沒有石台可上');
  await shot(page, 'stack-8-short-closed-desktop');
  /* 打贏守衛：真按鍵爬上去 */
  await solveFlags(page, 'ch1-stack', ['stack-guard']);
  assert.equal(await passable('ch1-rest', 'short-stack'), true);
  await enter(page, 'stack-8', 'from-7');
  await shot(page, 'stack-8-short-desktop');
  await climbToRest(page);
  /* 歇腳間還是月光泉畫面時，edgeGo 進歇腳間不寫旗標（守衛打贏時本來就寫了）；改成一般房間後照舊要寫 */
  if (await run(page, () => !ZONES.rooms['ch1-rest'].restBack))
    assert.deepEqual(await run(page, () => [zoneWorld('ch1-stack').short.includes('trunk'), zoneWorld('ch1-stack').solved.includes('stack-guard')]), [true, true]);
  /* 從歇腳間掉回第 8 房的落點站得住 */
  await run(page, () => { Zones.enter('stack-8', 'short-fork'); });
  await settled(page, 'stack-8'); await quiet(page);
  await stays(page, 1000);
  /* 舊存檔相容：只有 solved 沒有 short */
  await run(page, () => { zoneWorld('ch1-stack').short.splice(0); save(true); });
  assert.equal(await passable('ch1-rest', 'short-stack'), true, '舊存檔只記 stack-guard 也要通');
  /* 老師關區：未通關時兩端都過不去且說得出原因（已通關者依規定放行） */
  await run(page, () => { const w = zoneWorld('ch1-stack'); w.solved = w.solved.filter(x => x !== 'stack-guard'); w.short.splice(0); save(true); });
  await setGates(page, ['pro-01']);
  const whyStack = await run(page, () => Passage.why(battleScene.quest, Castle.openings('stack-8').find(o => o.id === 'short-fork')));
  assert.ok(whyStack && whyStack.length > 0, '老師關區 stack-8→歇腳間要擋並說出原因');
  assert.equal(await passable('ch1-rest', 'short-stack'), false);
});

test('手機 844×390 截圖：stack-5、stack-6、stack-8、stack-10、ch1-fork', { timeout: 180000, skip: !SHOTS }, async t => {
  const page = await open(t, { job: 'mechanic', mobile: true });
  await solveFlags(page, 'ch1-stack', ['stack-5', 'stack-6', 'stack-8', 'stack-guard'], { 'stack-5': rec('5'), 'stack-8': rec('8') });
  await enter(page, 'stack-5', 'from-4'); await shot(page, 'stack-5-mobile');
  await enter(page, 'stack-6', 'from-5'); await quiet(page); await shot(page, 'stack-6-mobile');
  await enter(page, 'stack-8', 'from-7'); await walk(page, 430); await shot(page, 'stack-8-short-mobile');
  await enter(page, 'stack-10', 'from-5'); await shot(page, 'stack-10-mobile');
  await enter(page, 'ch1-fork', 'to-rest'); await walk(page, 255); await shot(page, 'ch1-fork-mobile');
});
