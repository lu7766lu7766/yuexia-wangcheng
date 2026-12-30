/* v94 開場：從主選單用真的按鍵一路往右走到吊橋外；船要按上才走；石碑不是白塊；房名橫幅不蓋石板。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS_DIR;
async function boot(t, viewport = [1280, 720], touch = false) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://localhost') return route.abort();
    const file = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}
/* 老師開了城門、其他關全開（班級的常見狀態） */
const openGates = page => page.evaluate(() => {
  Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) },
    columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] };
  Gates.last = Date.now();
});
const at = (page, key) => page.waitForFunction(key => battleScene?.quest?.key === key && battleScene.hero?.body?.blocked.down &&
  !battleScene.quest.busy && !enteringExplore, key, { timeout: 60000 });
/* 新遊戲：主選單→選職業→進入城堡→跳過開場，下船站在碼頭 */
async function newGame(page) {
  await openGates(page);
  await page.click('#btnNew');
  await page.waitForSelector('#scr-select:not(.hidden)');
  await page.locator('#jobs .job').first().click();
  await page.locator('button', { hasText: '進入城堡' }).click();
  await page.locator('#introLayer .intro-skip').click();
  await at(page, 'cloud-pier');
}
const state = page => page.evaluate(() => {
  const s = battleScene, q = s.quest;
  return { key: q.key, x: s.hero.x, sailing: q.passage?.sailing?.mode || '', mark: s.heroMark?.kind || '',
    stone: s.board?.root.list[0].texture.key || '', practicing: s.practicing, nudged: !!s.lessonNudged };
});
async function walkTo(page, x) {
  const dir = x > (await state(page)).x ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(dir);
  try {
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= 0, [x, dir === 'ArrowRight' ? 1 : -1], { polling: 'raf', timeout: 30000 });
  } finally { await page.keyboard.up(dir); }
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
async function talk(page) {
  const lines = [];
  while (await page.evaluate(() => QuestUi.open)) {
    lines.push(await page.locator('#questLine').textContent());
    await page.waitForFunction(() => performance.now() >= QuestUi.lock);
    await page.getByRole('button', { name: '繼續' }).click();
  }
  return lines.join('');
}

test('新遊戲一路往右：走過、站在船上都不會走；按上船夫叫你先往右；走得到吊橋外，石碑一路都在', { timeout: 120000 }, async t => {
  const page = await boot(t);
  await newGame(page);
  assert.equal((await state(page)).practicing, true);
  await walkTo(page, 1030);
  await page.waitForTimeout(700);
  let s = await state(page);
  assert.deepEqual([s.key, s.sailing, s.mark], ['cloud-pier', '', 'shut'], '站在船上不會自己開，符號是鎖頭');
  await shot(page, 'open-pier-on-deck');
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => QuestUi.open);
  assert.match(await talk(page), /先往右，城門在等你/);
  assert.equal((await state(page)).sailing, '');
  await walkTo(page, 1500);
  s = await state(page);
  assert.equal(s.nudged, true, '快走出右緣時提醒沒做完的練習');
  assert.match(await page.locator('#tutorialMsg').textContent(), /練習還剩 \d 步/);
  await shot(page, 'open-pier-nudge');
  await page.keyboard.down('ArrowRight');
  await at(page, 'bridge');
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => battleScene.board && battleScene.board.root.list[0].texture.key !== '__WHITE');
  s = await state(page);
  assert.equal(s.stone, 'lesson-stone');
  await page.waitForTimeout(1800);
  await shot(page, 'open-bridge-stone');
});

test('石碑圖載不到時畫深色石板，不是白方塊', { timeout: 120000 }, async t => {
  const page = await boot(t);
  await page.route('**/sign-stone.webp', route => route.fulfill({ status: 404 }));
  await newGame(page);
  await page.waitForFunction(() => !!battleScene.board);
  await page.evaluate(() => { for (const k of ['lesson-stone', 'sign-stone', 'p-sign-stone']) if (battleScene.textures.exists(k)) battleScene.textures.remove(k); battleScene.clearLesson(true); battleScene.tutMsg(); });
  assert.equal((await state(page)).stone, 'lesson-slab');
  await shot(page, 'open-stone-slab');
});

test('城門打贏過（或老師沒開城門）：按上才開船，攻擊鍵也可以；主幹那頭一樣', { timeout: 150000 }, async t => {
  const page = await boot(t);
  await newGame(page);
  await page.evaluate(() => { battleScene.finishPractice(true); S.lit.push('pro-01'); });
  await walkTo(page, 1030);
  await page.waitForTimeout(600);
  let s = await state(page);
  assert.deepEqual([s.key, s.sailing, s.mark], ['cloud-pier', '', 'seen']);
  await page.keyboard.press('KeyZ');
  await page.waitForFunction(() => battleScene.quest.passage.sailing?.mode === 'depart' || battleScene.quest.key === 'trunk-hall', null, { polling: 'raf' });
  await at(page, 'trunk-hall');
  await page.waitForTimeout(500);
  await walkTo(page, 230);
  await page.waitForTimeout(600);
  s = await state(page);
  assert.deepEqual([s.key, s.sailing], ['trunk-hall', ''], '主幹那頭站上去也不會自己開');
  await page.keyboard.press('ArrowUp');
  await at(page, 'cloud-pier');
});

test('老師沒開城門：碼頭的船照舊可以搭', { timeout: 120000 }, async t => {
  const page = await boot(t);
  await newGame(page);
  await page.evaluate(() => { battleScene.finishPractice(true); Gates.data.classes[112] = Object.keys(Castle.zones).filter(z => z !== 'pro-01'); Gates.data.columns = Gates.data.columns.slice(1); });
  assert.equal(await page.evaluate(() => Castle.gateStatus('pro-01').open), false);
  await walkTo(page, 1030);
  await page.waitForFunction(() => battleScene.heroMark.kind === 'new');
  await page.keyboard.press('ArrowUp');
  await at(page, 'trunk-hall');
});

for (const [w, h, touch] of [[1280, 720, false], [844, 390, true], [667, 375, true]]) {
  test(`房名橫幅 ${w}×${h}：不蓋第 1 章石板、名牌和目標文字，1.6 秒收掉`, { timeout: 150000 }, async t => {
    const page = await boot(t, [w, h], touch);
    await openGates(page);
    await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; pickJob('builder'); startGame(); });
    await at(page, 'trunk-hall');
    for (const key of ['stack-2', 'stack-8', 'giant-2', 'giant-4', 'hall-4']) {
      await page.evaluate(key => Zones.enter(key, ''), key);
      await at(page, key);
      const r = await page.evaluate(() => {
        const s = battleScene, q = s.quest, c = s.game.canvas.getBoundingClientRect(), cam = s.cameras.main, v = cam.worldView;
        const box = o => { const b = o.getBounds(), fixed = o.scrollFactorX === 0, x = fixed ? 0 : v.x, y = fixed ? 0 : v.y, k = c.width / v.width;
          return { l: c.left + (b.x - x) * k, r: c.left + (b.right - x) * k, t: c.top + (b.y - y) * k, b: c.top + (b.bottom - y) * k }; };
        const el = document.getElementById('roomBanner'), rb = el.getBoundingClientRect();
        const things = [...s.children.list.filter(o => o.type === 'Container' && Math.abs(o.depth - 3.18) < .001 && o.visible),
          ...(q.plates || []).map(p => p.t).filter(o => o?.visible), ...(q.goalT?.visible && q.goalT.text ? [q.goalT] : [])].map(box);
        const hit = things.filter(o => o.l < rb.right && o.r > rb.left && o.t < rb.bottom && o.b > rb.top);
        return { shown: !el.hidden && el.classList.contains('is-show'), hit, count: things.length,
          tip: getComputedStyle(document.querySelector('.tip-row')).visibility };
      });
      assert.equal(r.shown, true, key);
      assert.ok(r.count > 0, key + ' 沒有量到東西');
      assert.deepEqual(r.hit, [], key + ' 房名橫幅蓋到東西');
      assert.equal(r.tip, 'hidden', key + ' 提示框和房名疊在一起');
      if (key === 'stack-2') await shot(page, `open-banner-${w}x${h}`);
      await page.waitForFunction(() => document.getElementById('roomBanner').hidden, null, { timeout: 4000 });
    }
  });
}
