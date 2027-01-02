/* v93 工作包 6「framesgiant 畫廊與巨人」專屬驗收測試
   涵蓋第 40～47 對、畫廊與巨人的環狀捷徑（v95 取代回岔路廳的捷徑籠）、畫廊與岔路廳出入口。
   用真按鍵從房間入口走，不瞬移到出口旁；設 SHOTS=資料夾 會另存桌機 1280×720、手機 844×390 截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const COLUMNS = ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'];

async function open(t, { job = 'builder', mobile = false, columns = COLUMNS } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({
    serviceWorkers: 'block',
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, cols]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: cols }; Gates.last = Date.now();
  }, [job, columns]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  page.tag = mobile ? 'phone' : 'desk';
  return page;
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => { const s = battleScene, h = s.hero, q = s.quest; return { room: q.key, x: Math.round(h.x), y: Math.round(h.body.bottom), form: s.form, safe: q.safe.map(Math.round), say: $('tutorialMsg').textContent }; });
const settled = (page, room) => page.waitForFunction(k => { const s = battleScene, q = s?.quest; return q?.key === k && !q.old && s.hero?.body?.blocked.down && !q.busy && !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene'; }, room, { timeout: 30000 });
const quiet = page => run(page, () => { const s = battleScene; s.invulnUntil = 1e12; for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); if (m.elite) s.dropEliteLook?.(m); m.destroy(); } s.mobs.clear(false, false); });
async function enter(page, room, at = '') {
  await run(page, ([k, a]) => { battleScene.quest.old = true; Zones.enter(k, a); }, [room, at]);
  await settled(page, room); await quiet(page);
}
async function stays(page, ms = 1000) {
  const a = await where(page); await page.waitForTimeout(ms); const b = await where(page);
  assert.equal(b.room, a.room, `站著不動 ${ms}ms 卻自己換房：${a.room}→${b.room}`);
  assert.ok(Math.abs(b.y - a.y) < 8, `站著不動掉下去了：${a.y}→${b.y}`);
}
const arrow = dir => dir < 0 ? 'ArrowLeft' : 'ArrowRight';
async function walk(page, x, tol = 10) {
  const startRoom = (await where(page)).room;
  for (let i = 0; i < 8; i++) {
    const cur = await where(page); if (cur.room !== startRoom || Math.abs(cur.x - x) <= tol) return;
    const dir = Math.sign(x - cur.x);
    await page.keyboard.down(arrow(dir));
    await page.waitForFunction(([sr, tx, td]) => battleScene?.quest?.key !== sr || (battleScene.hero.x - tx) * td >= -4, [startRoom, x, dir], { polling: 'raf', timeout: 20000 }).catch(() => {});
    await page.keyboard.up(arrow(dir)); await page.waitForTimeout(80);
  }
}
async function hopTo(page, x, top) {
  const from = (await where(page)).x, dir = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.down('Space');
  if (dir) {
    await page.keyboard.down(arrow(dir));
    await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(arrow(dir));
  }
  await page.waitForTimeout(260); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 10, top, { timeout: 8000 });
}
async function climbAndExit(page, toRoom) {
  const curY = (await where(page)).y;
  const steps = (await run(page, () => (ZONES.rooms[battleScene.quest.key].steps || []).map(p => [Math.round((p.x1 + p.x2) / 2), p.top])))
    .filter(([, top]) => top < curY - 10);
  for (const [x, top] of steps) await hopTo(page, x, top);
  await page.keyboard.down('Space');
  await page.waitForFunction(k => battleScene?.quest?.key === k, toRoom, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, toRoom); await quiet(page);
}
async function walkOut(page, dir, toRoom) {
  await page.keyboard.down(arrow(dir));
  await page.waitForFunction(k => battleScene?.quest?.key === k, toRoom, { timeout: 20000 }).finally(() => page.keyboard.up(arrow(dir)));
  await settled(page, toRoom); await quiet(page);
}
/* 岔路廳：踩石台跳過 x1010 的高井，站到右半邊地面 */
async function pastWell(page) {
  await walk(page, 840, 14); await hopTo(page, 890, 360);
  await walk(page, 912, 8); await hopTo(page, 1120, 360);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1275 && battleScene.hero.body.blocked.down && battleScene.hero.body.bottom > 460, null, { timeout: 8000 }).finally(() => page.keyboard.up('ArrowRight'));
}
/* v95 岔路廳地板中間有往石巨人之廳的缺口：往那邊走到缺口前起跳跳過去 */
async function overHole(page, dir, from, past) {
  await page.keyboard.down(arrow(dir));
  try {
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= 0, [from, dir], { polling: 'raf', timeout: 8000 });
    await page.keyboard.down('Space');
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= 0 && battleScene.hero.body.blocked.down, [past, dir], { polling: 'raf', timeout: 8000 });
  } finally { await page.keyboard.up('Space'); await page.keyboard.up(arrow(dir)); }
}
/* 畫廊／巨人的左緣前面是往下的缺口：走到缺口右邊起跳，跳過去走出左緣 */
async function jumpOutLeft(page, from, toRoom) {
  await page.keyboard.down('ArrowLeft');
  try {
    await page.waitForFunction(x => battleScene.hero.x <= x, from, { polling: 'raf', timeout: 8000 });
    await page.keyboard.down('Space');
    await page.waitForFunction(k => battleScene?.quest?.key === k, toRoom, { timeout: 10000 });
  } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowLeft'); }
  await settled(page, toRoom); await quiet(page);
}
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, `${name}-${page.tag}.png`) });
};
const setGates = (page, zoneIds, cols) => run(page, ([z, c]) => {
  Gates.data = { at: Date.now(), classes: { 112: z }, columns: c }; Gates.last = Date.now();
}, [zoneIds, cols]);

test('包6 靜態契約：Castle.check 為空、無普通 door、stack-8 捷徑保留、setFlag 合法', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await run(page, () => {
    const plainDoors = [];
    for (const zid of ['ch1-frames', 'ch1-giant']) {
      for (const [rk, ops] of Object.entries(Castle.zones[zid].openings)) {
        for (const op of ops) if (op.kind === 'door' && !['to-guard', 'back', 'to-9'].includes(op.id)) plainDoors.push(`${zid}/${rk}.${op.id}`);
      }
    }
    const forkOps = Castle.openings('ch1-fork');
    const forkPlain = forkOps.filter(o => o.kind === 'door' && ['to-frames', 'to-giant', 'short-frames', 'short-giant'].includes(o.id)).map(o => o.id);
    const hasShortStack = ZONES.rooms['ch1-fork'].things.some(t => t.id === 'short-stack'); /* 舊梯子道具已改成升降籠 */
    const tele = ['ch1-frames', 'ch1-giant'].flatMap(zid => Object.entries(Castle.zones[zid].openings).flatMap(([rk, ops]) => ops.filter(o => o.teleport).map(o => `${rk}.${o.id}`)));
    return { check: Castle.check(), plainDoors, forkPlain, hasShortStack, tele };
  });
  assert.deepEqual(r.check, [], 'Castle.check() 應為空');
  assert.deepEqual(r.plainDoors, [], '畫廊與巨人不可留普通門');
  assert.deepEqual(r.forkPlain, [], '岔路廳往畫廊、巨人與捷徑不可為普通門');
  assert.equal(r.hasShortStack, false, '疊石庭捷徑已改成升降籠，不可殘留舊梯子');
  assert.deepEqual(r.tele, [], '不可新增 teleport');
});

test('包6 畫廊（40～44、出入口與捷徑）：未解、已解、反向、關區、能力負向、舊代號、不折返', { timeout: 300000 }, async t => {
  const page = await open(t);

  /* 老師關畫廊時（還沒進去過）擋住並說得出原因 */
  await setGates(page, ['pro-01', 'ch1', 'ch1-giant'], ['城門', '石骨迴廊', '懸門畫廊', '石巨人之廳']); /* 有這一欄、沒打勾才算關 */
  await enter(page, 'ch1-fork', 'to-lift');
  await pastWell(page); await overHole(page, 1, 1440, 1660);
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1950, null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight');
  assert.equal((await where(page)).room, 'ch1-fork', '關區進不去 frames-1');
  assert.ok(await run(page, () => !Castle.openings('ch1-fork').some(o => o.id === 'short-frames') && !Passage.passable(Castle.openings('frames-7').find(o => o.id === 'to-r1'), 'frames-7')), '岔路廳不再有捷徑籠，畫廊裡的捷徑沒解開也關著');
  assert.ok(await run(page, () => Passage.blocker('ch1-fork', Castle.openings('ch1-fork').find(o => o.id === 'to-frames')).length > 0), '說得出原因');
  await setGates(page, Object.keys(await run(page, () => Castle.zones)), COLUMNS);

  /* ch1-fork ↔ frames-1 出入口：過了高井、跳過往石巨人之廳的缺口，再一路往右走 */
  await enter(page, 'ch1-fork', 'to-lift');
  await pastWell(page); await overHole(page, 1, 1440, 1660);
  await walkOut(page, 1, 'frames-1');
  await stays(page);
  await walkOut(page, -1, 'ch1-fork');
  await stays(page);

  /* 40: frames-1 ↔ frames-10（霧道密室） */
  await enter(page, 'frames-1', 'to-fork');
  await walk(page, 930, 10);
  await page.keyboard.down('Space'); await page.waitForTimeout(420); await page.keyboard.up('Space');
  await page.waitForTimeout(350);
  assert.equal((await where(page)).room, 'frames-1', '人形跳不進霧道');
  await run(page, () => { grantAbility('mist', 'test'); battleScene.mana = 100; });
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 5000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-10', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, 'frames-10'); await stays(page);
  await shot(page, 'v93-frames10-hole');
  await walk(page, 200, 12);
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-1', null, { timeout: 8000 });
  await settled(page, 'frames-1'); await stays(page);
  await enter(page, 'frames-1', 'crack'); await stays(page);
  await enter(page, 'frames-10', 'stair'); await stays(page);

  /* 41: frames-4 ↔ frames-5（未解擋住；解開後橋升起往右走通） */
  await enter(page, 'frames-4', 'to-f3');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('frames-4').find(o => o.id === 'to-f5'), 'frames-4')), false);
  await run(page, () => { zoneWorld('ch1-frames').solved.push('frames-4'); });
  await enter(page, 'frames-4', 'to-f3');
  await walkOut(page, 1, 'frames-5'); await stays(page);
  await walkOut(page, -1, 'frames-4'); await stays(page);

  /* 42: frames-6 ↔ frames-7（霧牆後 x860 右側三階，未解無踏面） */
  await enter(page, 'frames-6', 'to-f5');
  assert.equal(await run(page, () => battleScene.ledges.filter(l => l.passage).length), 0, '未打伏擊無石台');
  assert.ok(await run(page, () => ZONES.rooms['frames-6'].steps.every(s => s.x1 > 860)), '所有上行石台在 x860 右側');
  await run(page, () => { zoneWorld('ch1-frames').solved.push('frames-ambush'); returnAbility('mist'); });
  await enter(page, 'frames-6', 'to-f5');
  assert.equal(await run(page, () => battleScene.ledges.filter(l => l.passage).length), 0, '未穿霧牆無石台');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.ok((await where(page)).x < 780, '無霧能力過不去');
  await run(page, () => { grantAbility('mist', 'test'); battleScene.mana = 100; });
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 5000 });
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 900, null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => battleScene.form === '人' && battleScene.ledges.filter(l => l.passage).length === 3, null, { timeout: 8000 });
  await shot(page, 'v93-frames6-steps');
  await climbAndExit(page, 'frames-7'); await stays(page);
  await shot(page, 'v93-frames7-hole');
  await walk(page, 200, 12);
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-6', null, { timeout: 8000 });
  await settled(page, 'frames-6'); await stays(page);
  await enter(page, 'frames-6', 'stair'); await stays(page);
  await enter(page, 'frames-7', 'stair'); await stays(page);

  /* 43: frames-7 ↔ frames-8（往右走） */
  await enter(page, 'frames-7', 'to-f6');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('frames-7').find(o => o.id === 'to-f8'), 'frames-7')), false);
  await run(page, () => { zoneWorld('ch1-frames').solved.push('frames-7'); });
  await enter(page, 'frames-7', 'to-f6');
  await walkOut(page, 1, 'frames-8'); await stays(page);
  await jumpOutLeft(page, 280, 'frames-7'); await stays(page);
  await enter(page, 'frames-8', 'back-7'); await stays(page);

  /* 44 & 捷徑: frames-7 ↔ frames-r1（frames-8 解開後打通）、frames-8 地板口 → frames-r2 */
  await enter(page, 'frames-8', 'to-f7');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('frames-7').find(o => o.id === 'to-r1'), 'frames-7')), false);
  assert.equal(await run(page, () => Passage.passable(Castle.openings('frames-r1').find(o => o.id === 'to-f7'), 'frames-r1')), false);
  await run(page, () => { zoneWorld('ch1-frames').solved.push('frames-8'); });
  await enter(page, 'frames-8', 'to-guard');
  await shot(page, 'v93-frames8-hole');
  await enter(page, 'frames-r1', 'to-frames5');
  await walkOut(page, 1, 'frames-7'); await stays(page);
  assert.ok(await run(page, () => zoneWorld('ch1-frames').short.includes('trunk') && zoneWorld('ch1-frames').solved.includes('trunk')), '寫入 short 與舊旗標');
  await jumpOutLeft(page, 305, 'frames-r1'); await stays(page);
  await enter(page, 'frames-8', 'short-fork'); await stays(page);
});

test('包6 巨人（45～47 與捷徑）：未解、已解、反向、關區、煞車與落井、舊代號、不折返', { timeout: 300000 }, async t => {
  const page = await open(t);

  /* 老師關巨人區時 ch1-fork 的缺口封住且說得出原因 */
  await setGates(page, ['pro-01', 'ch1', 'ch1-frames'], ['城門', '石骨迴廊', '懸門畫廊', '石巨人之廳']); /* 有這一欄、沒打勾才算關 */
  await enter(page, 'ch1-fork', 'to-lift');
  await pastWell(page); await walk(page, 1560, 14);
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-1' || battleScene?.quest?.key === 'ch1-fork', null, { timeout: 2000 }).catch(() => {});
  assert.equal((await where(page)).room, 'ch1-fork', '關區掉不進 giant-1');
  assert.ok(await run(page, () => Passage.blocker('ch1-fork', Castle.openings('ch1-fork').find(o => o.id === 'to-giant')).length > 0));
  await setGates(page, Object.keys(await run(page, () => Castle.zones)), COLUMNS);

  /* 45: ch1-fork ↔ giant-1 */
  await enter(page, 'ch1-fork', 'to-lift');
  await pastWell(page); await walk(page, 1440, 14); await shot(page, 'v93-fork-giant-hole');
  await walk(page, 1560, 14);
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-1', null, { timeout: 8000 });
  await settled(page, 'giant-1'); await stays(page);
  assert.ok((await where(page)).x < 520, '落在工頭左側');
  await shot(page, 'v93-giant1-steps');
  /* 從上面掉下來可能落在最高的石台上：先往右走下石台到地板，再從地板一階一階跳回去 */
  await walk(page, 540, 12); await settled(page, 'giant-1');
  assert.equal((await where(page)).y, 470, '走得下石台：' + JSON.stringify(await where(page)));
  await walk(page, 400, 10); await hopTo(page, 400, 360); await hopTo(page, 290, 230); await walk(page, 300, 10);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-fork', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, 'ch1-fork'); await stays(page);
  await enter(page, 'giant-1', 'stairs'); await stays(page);
  await enter(page, 'ch1-fork', 'stairs-giant'); await stays(page);

  /* 46: giant-6 ↔ giant-7（煞車地板 1000～1090、落井 1090～1210、密室地面 1210+） */
  await enter(page, 'giant-6', 'to-5');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('giant-6').find(o => o.id === 'to-7'), 'giant-6')), false);
  await run(page, () => { zoneWorld('ch1-giant').solved.push('giant-ambush'); });
  await enter(page, 'giant-6', 'to-5');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('giant-6').find(o => o.id === 'to-7'), 'giant-6')), false, '未完成狼樑過不去');
  await enter(page, 'giant-6', 'to-7');
  await shot(page, 'v93-giant6-well');
  const pos6 = await where(page);
  assert.ok(pos6.x >= 1000 && pos6.x <= 1090, `落在實心煞車地板：${JSON.stringify(pos6)}`);
  await walk(page, 1150, 14);
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-7', null, { timeout: 8000 });
  await settled(page, 'giant-7'); await stays(page);
  await shot(page, 'v93-giant7-steps');
  assert.ok((await where(page)).x >= 220 && (await where(page)).y === 140, '落在左擴回程台，避開血條與門閂');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-6', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  await settled(page, 'giant-6'); await stays(page);
  await enter(page, 'giant-6', 'stairs-down'); await stays(page);

  /* 47 & 捷徑: giant-7 ↔ giant-r1（giant-8 解開後打通）；舊的第 8 房捷徑代號落在左邊入口 */
  await enter(page, 'giant-8', 'to-7');
  assert.equal(await run(page, () => Passage.passable(Castle.openings('giant-7').find(o => o.id === 'to-r1'), 'giant-7')), false);
  assert.equal(await run(page, () => Passage.passable(Castle.openings('giant-r1').find(o => o.id === 'to-g7'), 'giant-r1')), false);
  await run(page, () => { zoneWorld('ch1-giant').solved.push('giant-8'); });
  await enter(page, 'giant-r1', 'to-giant5');
  await walkOut(page, 1, 'giant-7'); await stays(page);
  assert.ok(await run(page, () => zoneWorld('ch1-giant').short.includes('trunk') && zoneWorld('ch1-giant').solved.includes('giant-8')), '寫入 short 與 setFlag');
  await walkOut(page, -1, 'giant-r1'); await stays(page);
  await enter(page, 'giant-8', 'short-fork'); await stays(page);
});

test('包6 手機 844×390 截圖：關鍵缺口與跳台', { timeout: 180000 }, async t => {
  if (!SHOTS) return t.skip('未指定 SHOTS');
  const page = await open(t, { job: 'mechanic', mobile: true });
  await run(page, () => {
    zoneWorld('ch1-frames').solved.push('frames-ambush', 'frames-8');
    zoneWorld('ch1-giant').solved.push('giant-ambush', 'giant-8');
    grantAbility('mist', 'test');
  });
  for (const [room, at, name] of [
    ['frames-1', 'to-fork', 'v93-frames1-mist'],
    ['frames-7', 'to-f6', 'v93-frames7-hole'],
    ['frames-8', 'to-guard', 'v93-frames8-hole'],
    ['frames-10', 'to-f1', 'v93-frames10-hole'],
    ['ch1-fork', 'to-lift', 'v93-fork-holes'],
    ['giant-1', 'to-fork', 'v93-giant1-steps'],
    ['giant-6', 'to-7', 'v93-giant6-well'],
    ['giant-7', 'to-6', 'v93-giant7-steps'],
    ['giant-8', 'to-9', 'v93-giant8']
  ]) {
    await enter(page, room, at);
    await shot(page, name);
  }
});
