/* v90 搬東西：落地動畫 180ms 內再按「上」、或立刻重置，東西的位置、大小、done 次數都要對 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  const ready = key => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !enteringExplore, key, { timeout: 30000 });
  await ready('trunk-hall');
  await trialMode.set(page, true);
  await page.evaluate(() => Zones.enter('ch1-lift', ''));
  await ready('ch1-lift');
  /* 房裡擺一塊試搬的石頭和一個凹槽 */
  await page.evaluate(async () => {
    const s = battleScene, q = s.quest;
    await Carry.load(s);
    const g = s.make.graphics({ add: false }); g.fillStyle(0x8890b0, 1).fillRect(0, 0, 88, 110); g.generateTexture('t-stone', 88, 110); g.destroy();
    const sprite = s.add.image(470, GROUND_Y, 't-stone').setOrigin(.5, 1).setDisplaySize(80, 100).setDepth(6);
    const item = { id: 'stone', sprite, size: 'md' };
    const log = window.__carry = { item, done: 0, uses: 0, sx: sprite.scaleX, sy: sprite.scaleY, slot: { x: 620, y: GROUND_Y } };
    const stone = { id: 't-stone', r: 60, base: GROUND_Y, x: 470, use: () => { log.uses++; Carry.pick(q, item); }, update: () => { stone.x = sprite.x; stone.r = Carry.holding() ? -1 : 60; } };
    const slot = { id: 't-slot', r: -1, base: GROUND_Y, x: 620, use: () => { log.uses++; Carry.drop(q, log.slot, () => log.done++); }, update: () => { slot.r = Carry.holding() ? 70 : -1; } };
    q.things.push(stone, slot);
  });
  return page;
}
const put = (page, x) => page.evaluate(x => { const s = battleScene; s.hero.setPosition(x, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, x);
const press = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(30); await page.keyboard.up('ArrowUp'); };
const state = page => page.evaluate(() => { const { item, done, uses, sx, sy } = window.__carry, p = item.sprite; return { x: Math.round(p.x), y: Math.round(p.y), sx: +(p.scaleX / sx).toFixed(3), sy: +(p.scaleY / sy).toFixed(3), done, uses, held: !!Carry.holding(), landing: !!item.landing }; });

async function carryToSlot(page) {
  await put(page, 470); await page.waitForTimeout(250); await press(page);
  await page.waitForFunction(() => !!Carry.holding()); await page.waitForTimeout(250);
  await put(page, 620); await page.waitForTimeout(250);
}

test('v90 搬東西：放下後 60ms 內再按一次，不會抱到半空中的石頭，大小、位置、done 次數都正確', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (let round = 1; round <= 3; round++) {
    await carryToSlot(page);
    await press(page); await page.waitForTimeout(30); await press(page);
    await page.waitForTimeout(600);
    /* uses＝抱、放、落地中那一下（按到了但抱不起來） */
    assert.deepEqual(await state(page), { x: 620, y: 470, sx: 1, sy: 1, done: round, uses: round * 3, held: false, landing: false });
    /* 落完地之後照常抱得起來；擺回去下一輪再來 */
    await page.evaluate(() => { const { item } = window.__carry; item.sprite.setPosition(470, GROUND_Y); });
  }
  const got = await page.evaluate(() => {
    /* 直接呼叫：落地中 pick 一定回 false */
    const { item } = window.__carry, q = battleScene.quest;
    const first = Carry.pick(q, item), dropped = Carry.drop(q, window.__carry.slot, () => window.__carry.done++), again = Carry.pick(q, item);
    return { first, dropped, again };
  });
  assert.deepEqual(got, { first: true, dropped: true, again: false });
});

test('v90 搬東西：落地中重置（cancel 後復位），東西停在復位點、大小不變、done 只叫一次', { timeout: 120000 }, async t => {
  const page = await open(t);
  await carryToSlot(page);
  await press(page);
  await page.waitForFunction(() => window.__carry.item.landing || window.__carry.done);
  const mid = await page.evaluate(() => {
    const { item } = window.__carry, landing = !!item.landing;
    Carry.cancel();                                   /* 重置的第一步 */
    item.sprite.setPosition(470, GROUND_Y);           /* 然後復位 */
    return { landing, done: window.__carry.done };
  });
  assert.equal(mid.done, 1);
  await page.waitForTimeout(600);
  const after = await state(page);
  assert.deepEqual([after.x, after.y, after.sx, after.sy, after.done, after.held, after.landing], [470, 470, 1, 1, 1, false, false]);
});
