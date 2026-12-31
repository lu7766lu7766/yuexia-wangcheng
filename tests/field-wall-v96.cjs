/* v96 探索場地樣板「城牆外壁」：真按鍵、一級、沒裝備、沒有能力，從棧道跳上來繞一圈打開捷徑，再從左邊掉回棧道起點。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, phone) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: phone ? { width: 844, height: 390 } : { width: 1170, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['班級'] }; Gates.partial = null; Gates.last = Date.now(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore && battleScene.kbReady, null, { timeout: 40000 });
  return page;
}
async function enter(page, room, at) {
  await page.evaluate(([room, at]) => { Lantern.off = true; battleScene.quest.old = true; Zones.enter(room, at); }, [room, at]);
  await inRoom(page, room);
}
const inRoom = (page, room) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && !battleScene.passageSlide && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 20000 }).catch(async e => { throw new Error('沒到 ' + room + '：' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.key, battleScene?.hero?.x | 0, battleScene?.hero?.body?.bottom | 0, battleScene?.quest?.busy, !!battleScene?.passageSlide, battleScene?.kbReady, battleScene?.dead, zoneWorld('pro-01').solved])) + e.message); });
const pos = page => page.evaluate(() => [battleScene.quest.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
/* 走到 x */
async function walk(page, x) {
  const [, from] = await pos(page), right = from < x, key = right ? 'ArrowRight' : 'ArrowLeft';
  if (Math.abs(from - x) < 12) return;
  await page.keyboard.down(key);
  await page.waitForFunction(([x, r]) => r ? battleScene.hero.x >= x : battleScene.hero.x <= x, [x, right], { polling: 'raf', timeout: 15000 }).finally(() => page.keyboard.up(key));
  await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5, null, { polling: 'raf', timeout: 3000 });
}
/* 跳到 [x1,x2] 這塊台子上：起跳後往台子中間靠 */
async function hop(page, x1, x2, top) {
  const mid = (x1 + x2) / 2;
  for (let i = 0; i < 4; i++) {
    const [room, x, y] = await pos(page); if (y === top && x > x1 - 25 && x < x2 + 25) return;
    /* 台子不相連時先走到自己這塊的邊上再跳，跟真人一樣 */
    const mine = await page.evaluate(([x, y]) => { const p = battleScene.ledges.find(p => p.top === y && x > p.x1 - 22 && x < p.x2 + 22); return p && [p.x1, p.x2]; }, [x, y]);
    if (mine && mine[1] < x1 && mine[1] - x > 40) { await walk(page, mine[1] - 26); i--; continue; }
    if (mine && mine[0] > x2 && x - mine[0] > 40) { await walk(page, mine[0] + 26); i--; continue; }
    const near = Math.max(x1 + 20, Math.min(x2 - 20, x)), key = near > x ? 'ArrowRight' : near < x ? 'ArrowLeft' : null;
    if (key) await page.keyboard.down(key);
    await page.keyboard.down('Space');
    await page.waitForFunction(([a, b, r]) => r === null || (r ? battleScene.hero.x >= a : battleScene.hero.x <= b), [x1 + 15, x2 - 15, key && key === 'ArrowRight'], { polling: 'raf', timeout: 1500 }).catch(() => {});
    if (key) await page.keyboard.up(key);
    await page.waitForTimeout(250); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.velocity.y >= 0, null, { polling: 'raf', timeout: 4000 });
  }
  assert.fail(`跳不上 ${x1}-${x2}@${top}（中間 ${mid}），停在 ${JSON.stringify(await pos(page))}`);
}
const act = page => page.keyboard.press('ArrowUp', { delay: 60 });

for (const [job, phone] of [['builder', false], ['mechanic', true], ['appraiser', false]]) test(`${job}：棧道跳上外壁 → 繞三層 → 轉絞盤 → 從左邊掉回棧道起點，再跳得回來`, { timeout: 150000 }, async t => {
  const page = await open(t, job, phone);
  await page.evaluate(() => zoneWorld('pro-01').solved.push('bridge'));
  await enter(page, 'rampart', 'to-court');
  assert.equal(await page.evaluate(() => { const s = battleScene; return Object.values(['airJump', 'wolf', 'bat', 'mist']).filter(k => abilityOwned(k)).length; }), 0, '不靠能力');
  await walk(page, 2820);
  await hop(page, 2440, 2580, 360); await hop(page, 2640, 2800, 250); await hop(page, 2520, 2680, 140);
  await page.keyboard.down('Space'); await inRoom(page, 'outerwall').finally(() => page.keyboard.up('Space'));
  /* 進門看得到寶箱，但從地面跳不上去 */
  assert.equal(await page.evaluate(() => battleScene.ledges.find(p => p.top === 240 && p.x1 === 2350) && GROUND_Y - 240 > 200), true);
  await walk(page, 820); await hop(page, 640, 780, 355); await hop(page, 440, 580, 240); await hop(page, 300, 430, 120);
  await walk(page, 1500); assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進暗道看得到裡面');
  await walk(page, 1600); await act(page);
  await page.waitForFunction(() => zoneWorld('pro-01').chests.includes('wall-tunnel'), null, { timeout: 4000 });
  /* 右端的缺口：先掉到寶箱 A，拿完從底層再繞上來太遠，所以寶箱台要跳得回中層 */
  await walk(page, 2410); await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await pos(page))[2], 240, '缺口底下就是寶箱台');
  await walk(page, 2420); await act(page); await page.waitForFunction(() => zoneWorld('pro-01').chests.includes('wall-ledge'), null, { timeout: 4000 });
  await hop(page, 2230, 2330, 120); await walk(page, 2322);
  await hop(page, 2480, 2620, 10); await hop(page, 2680, 2820, -100); await hop(page, 2440, 2600, -230); await walk(page, 2455); await hop(page, 2200, 2300, -230);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -300), '鏡頭跟到最上層');
  await walk(page, 1690);
  /* 吊台靠過來再上去 */
  await page.waitForFunction(() => battleScene.ledges.find(p => p.lift)?.x2 > 1630, null, { polling: 'raf', timeout: 9000 }); await walk(page, 1560);
  await page.waitForFunction(() => battleScene.ledges.find(p => p.lift)?.x1 < 1425, null, { polling: 'raf', timeout: 9000 }); await walk(page, 1300);
  assert.equal((await pos(page))[2], -230, '走過吊台還在最上層');
  await walk(page, 420); await act(page); await page.waitForFunction(() => zoneWorld('pro-01').chests.includes('wall-top'), null, { timeout: 4000 });
  await walk(page, 340); await act(page); await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('wall-winch'), null, { timeout: 4000 });
  await walk(page, 180); await inRoom(page, 'rampart');
  assert.ok((await pos(page))[1] < 760, '掉回棧道起點');
  /* 捷徑兩頭都通：跳得回去 */
  await walk(page, 280); await hop(page, 300, 440, 360); await hop(page, 500, 640, 250); await hop(page, 360, 520, 140);
  await page.keyboard.down('Space'); await inRoom(page, 'outerwall').finally(() => page.keyboard.up('Space'));
});
