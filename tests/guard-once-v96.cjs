/* v96.1 守衛與魔王只打得到一次（使用者 2027-01-01「魔王離開房間再回去就會復活，會重複刷怪」）：
   從城堡資料列出所有守衛房，每一間都打贏 → 離開 → 回來，確認不能再打、不再掉東西；舊存檔沒拿到的專屬裝備只補一次。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const GUARDS = ['square', 'hall-9', 'map-9', 'sort-9', 'reply-9', 'stack-9', 'frames-9', 'giant-9'];

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1170, height: 540 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; Lantern.off = true; Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; /* 第 1 章平常要老師開放 */ await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
async function go(page, key) {
  await page.evaluate(k => { QuestUi.close(); if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, 'back'); }, key);
  await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 30000 });
}
const state = page => page.evaluate(() => { const q = battleScene.quest; return { beaten: q.beaten, retired: q.retired, statue: q.points().some(p => p.id === 'statue'), phase: q.phase }; });
const bag = page => page.evaluate(() => JSON.stringify([S.loot.own, S.loot.scraps, S.lit, S.hero.xp, S.hero.lv]));

test('守衛房一間都沒漏：城堡資料裡的守衛房就是這八間', { timeout: 60000 }, async t => {
  const page = await open(t);
  const rooms = await page.evaluate(() => Object.values(Castle.zones).flatMap(z => Object.entries(z.rooms).filter(([, r]) => r.kind === 'guard').map(([k]) => k)));
  assert.deepEqual(rooms.sort(), [...GUARDS].sort(), '新增守衛房要加進這支測試');
});

for (let n = 0; n < GUARDS.length; n += 2) test(`打贏後離開再回來，守衛不會復活：${GUARDS.slice(n, n + 2).join('、')}`, { timeout: 150000 }, async t => {
  const page = await open(t);
  for (const key of GUARDS.slice(n, n + 2)) {
    await go(page, key);
    assert.deepEqual(await state(page), { beaten: false, retired: false, statue: true, phase: 'explore' }, key + ' 還沒打贏時照常');
    const relic = await page.evaluate(() => { const q = battleScene.quest, g = guardRelic(q.id) || guardRelic(q.zoneId); q.startFight(); return g?.id; });
    assert.ok(relic, key + ' 有專屬裝備');
    await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 9000 });
    await page.evaluate(() => battleScene.quest.won());
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
    assert.ok(await page.evaluate(id => S.loot.own.includes(id), relic), key + ' 第一次打贏就拿到專屬裝備');
    /* 打贏那一刻和回來時是同一個樣子：身體留在原地 */
    assert.deepEqual(await page.evaluate(() => { const b = battleScene.quest.boss; return [b.visible, b.alpha]; }), [true, 1], key + ' 打贏後身體留著');
    await go(page, 'court'); await go(page, key);
    const before = await bag(page);
    assert.deepEqual(await state(page), { beaten: true, retired: true, statue: false, phase: 'explore' }, key + ' 回來時倒著');
    /* 走到守衛旁邊按上、按攻擊都沒有反應 */
    await page.evaluate(() => { const s = battleScene, q = s.quest; s.hero.setPosition(q.data.bossX, s.hero.y); q.meetStatue(); });
    await page.keyboard.press('ArrowUp', { delay: 90 }); await page.keyboard.press('KeyZ', { delay: 90 });
    await page.waitForTimeout(1600);
    assert.deepEqual(await page.evaluate(() => [QuestUi.open, battleScene.quest.phase]), [false, 'explore'], key + ' 不會再考、再打');
    assert.equal(await bag(page), before, key + ' 不再掉東西、不再給經驗');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, key + '.png') });
  }
});

test('舊存檔：已經打贏、還沒拿到專屬裝備的，回到守衛房補給一次，只補一次', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-02'); save(true); });
  await go(page, 'hall-9');
  await page.waitForFunction(() => S.loot.own.includes('b-star'), null, { timeout: 8000 });
  assert.deepEqual(await page.evaluate(() => HALL_NOTES.filter(n => !S.clues.some(c => c.endsWith(n)))), [], '結算前就離開的，課堂線索也補回來');
  const once = await bag(page);
  await go(page, 'hall-9'); await page.waitForTimeout(1600);
  assert.equal(await bag(page), once);
});
