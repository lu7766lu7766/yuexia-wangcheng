/* v93 終審必修的回歸：搭籠到站人不浮不沉、看不見的籠子不能踩、看別區捷徑不寫存檔、頂口不被血條蓋住。
   照 tests/passage-v93.cjs 的寫法，從入口真按鍵走，不瞬移到缺口上。設 SHOTS=資料夾 會存桌機 1280×720 與手機 844×390 截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];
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
const solveFlags = (page, zone, flags, puzzleMap) => run(page, ([z, f, pm]) => {
  const w = zoneWorld(z);
  for (const x of f) if (!w.solved.includes(x)) w.solved.push(x);
  if (pm) w.puzzle = { ...(w.puzzle || {}), ...pm };
  save(true);
}, [zone, flags, puzzleMap]);

test('往上的頂口都不在左上角的血條底下', async t => {
  const page = await open(t);
  const bad = await run(page, () => Object.keys(ZONES.rooms).flatMap(k => Castle.openings(k)
    .filter(o => o.dir === 'up' && o.pass === 'hole' && o.x - (o.w || PASSAGE.width) / 2 < 160)
    .map(o => `${k}.${o.id} x${o.x} w${o.w || PASSAGE.width}`)));
  assert.deepEqual(bad, []);
});

test('問別區的捷徑通了沒，不會生出空的分區紀錄、也不會被當成有沒存檔的進度', async t => {
  const page = await open(t);
  const r = await run(page, () => {
    progressMark(); /* 先讓班級資料對齊一次 */
    const before = [Object.keys(S.castle.zones).sort().join(), Object.keys(S.quest || {}).sort().join(), progressMark()], asked = [];
    for (const k of Object.keys(ZONES.rooms)) for (const o of Castle.openings(k)) if (typeof o.ready === 'function') { o.ready(); asked.push(o.id); }
    zoneEngineDone();
    return { before, after: [Object.keys(S.castle.zones).sort().join(), Object.keys(S.quest || {}).sort().join(), progressMark()], asked: asked.length };
  });
  assert.ok(r.asked >= 8, '沒問到幾個開口：' + r.asked);
  assert.deepEqual(r.after, r.before);
});

test('迴廊總圖：出口台還沒升起時，看不見的籠子踩不到，進房第一格就藏好', { timeout: 60000 }, async t => {
  const page = await open(t);
  await run(page, () => {
    window.firstLook = null;
    const build = Passage.buildCage;
    Passage.buildCage = function (room, H) { const c = build.call(this, room, H); if (H.op.id === 'short-fork') queueMicrotask(() => window.firstLook = [H.cage.box.visible, H.lid.body.enable]); return c; };
  });
  await enter(page, 'frames-8', 'to-f7');
  assert.deepEqual(await run(page, () => window.firstLook), [false, false]);
  const look = () => run(page, () => { const H = battleScene.quest.passage.holes.find(h => h.op.id === 'short-fork'); return [H.cage.box.visible, H.lid.body.enable]; });
  assert.deepEqual(await look(), [false, false]);
  await run(page, () => { battleScene.quest.exitUp = true; }); await page.waitForTimeout(120);
  assert.deepEqual(await look(), [true, true]);
});

const RIDES = [
  ['pro-04', ['sort-8', 'sort-short'], 'sort-8', 'short-sort', 'trunk-west'],
  ['pro-05', ['reply-3', 'reply-4'], 'reply-4', 'to-reply3', 'reply-3'],
  ['pro-05', ['reply-8', 'reply-short'], 'reply-8', 'short-reply', 'trunk-upper'],
  ['ch1-stack', ['stack-8', 'stack-guard'], 'stack-8', 'short-fork', 'ch1-fork'],
  ['ch1-giant', ['giant-8'], 'giant-8', 'short-fork', 'ch1-fork']
];
for (const [zone, flags, room, id, to] of RIDES) test(`${room} 的籠子來回一趟：人一直踩在籠底，到站不浮不沉`, { timeout: 90000 }, async t => {
  const page = await open(t);
  await solveFlags(page, zone, flags); await enter(page, room, id);
  await run(page, () => {
    window.off = [];
    const watch = s => s.events.on('postupdate', () => {
      const q = s.quest, b = s.hero?.body, st = q?.passage; if (!b || !st) return;
      const gap = Math.abs(s.hero.y - b.bottom); if (gap > 2) window.off.push(['框和人差', q.key, Math.round(gap)]);
      if (st.riding) { const c = st.riding.C, d = Math.abs(b.bottom - c.box.y); if (d > 2) window.off.push(['離籠底', q.key, Math.round(d)]); }
    });
    watch(battleScene);
  });
  for (const [from, dest] of [[room, to], [to, room]]) {
    const op = await run(page, ([f, d]) => { const o = Castle.openings(f).find(o => o.pass === 'ride' && o.to === d); return [o.x, o.y ?? GROUND_Y]; }, [from, dest]);
    await run(page, ([x, y]) => { battleScene.quest.place(x - 110, y); battleScene.quest.place(x, y); }, op);
    await page.waitForFunction(k => battleScene?.quest?.key === k, dest, { timeout: 15000 });
    await settled(page, dest); await quiet(page);
    const land = await run(page, ([f, d]) => { const o = Castle.openings(d).find(o => o.pass === 'ride' && o.to === f); return [battleScene.hero.x - o.x, battleScene.hero.body.bottom - (o.y ?? GROUND_Y)]; }, [from, dest]);
    assert.ok(Math.abs(land[0]) < 6 && Math.abs(land[1]) < 3, `${from}→${dest} 到站位置差 ${land}`);
    await stays(page, 500);
    const here = (await where(page)).x; await walk(page, here + (here > 700 ? -140 : 140)); /* 往房間中間走開，免得走出左右出口 */
  }
  assert.deepEqual(await run(page, () => window.off.slice(0, 5)), []);
});

test('雙層交錯往下落：直直掉進墨水庫，不會被別間的拉回規則搬走', { timeout: 60000 }, async t => {
  const page = await open(t);
  await solveFlags(page, 'pro-05', ['reply-ambush']); await enter(page, 'reply-7', 'to-reply6');
  await walk(page, 60, 4);
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-6', null, { timeout: 10000 });
  await settled(page, 'reply-6');
  const at = await where(page); assert.ok(Math.abs(at.x - 240) < 90, `落點 ${at.x}`);
});
