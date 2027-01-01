/* 使用者 2027-01-01：平板上人物一直朝同一個方向走、搖桿推不動。
   系統手勢（多指手勢、通知列）會把手指收走而不送「放開」，舊手指就一直占著搖桿。
   這裡把放開訊號吃掉來重現，按鍵也一起檢查。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('平板：放開訊號被系統吃掉時，搖桿與按鍵不會卡住', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  /* 比遊戲先掛上：eat 開著時，放開類的事件全部吃掉 */
  await page.addInitScript(() => {
    window.eat = false;
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel'])
      addEventListener(t, e => { if (window.eat) e.stopImmediatePropagation(); }, true);
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; FOES.off = true; Lantern.off = true; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  await page.evaluate(() => { battleScene.quest.old = true; Zones.enter('trunk-west', 'to-hall'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-west' && !battleScene.quest.old && battleScene.hero.body.blocked.down && !battleScene.quest.locked, null, { timeout: 20000 });
  const cdp = await page.context().newCDPSession(page), box = await page.locator('#joyZone').boundingBox(), x = box.x + 130, y = box.y + box.height - 130;
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const stick = () => page.evaluate(() => ({ on: BattleInput.joyActive, left: BattleInput.left, right: BattleInput.right, x: BattleInput.axisX }));
  const rest = { on: false, left: false, right: false, x: 0 };
  const place = () => page.evaluate(() => battleScene.quest.place(1000, 470));
  const lose = async id => { /* 往左推著，手指被系統收走 */
    await place(); await touch('touchStart', [{ x, y, id }]); await touch('touchMove', [{ x: x - 90, y, id }]);
    await page.waitForFunction(() => BattleInput.left);
    await page.evaluate(() => { window.eat = true; }); await touch('touchEnd', []); await page.evaluate(() => { window.eat = false; });
    assert.equal((await stick()).left, true, '（重現）訊號被吃掉，搖桿還以為按著');
  };
  /* 1. 再按搖桿：新的手指馬上接手，往右推就往右走 */
  await lose(1); await touch('touchStart', [{ x, y, id: 2 }]); await touch('touchMove', [{ x: x + 90, y, id: 2 }]);
  await page.waitForFunction(() => BattleInput.right && !BattleInput.left && battleScene.hero.body.velocity.x > 100, null, { timeout: 3000 });
  await touch('touchEnd', []); assert.deepEqual(await stick(), rest);
  /* 2. 點畫面別的地方也會停 */
  await lose(3); await touch('touchStart', [{ x: 590, y: 300, id: 4 }]); assert.deepEqual(await stick(), rest); await touch('touchEnd', []);
  /* 3. 連 touches 都還留著舊手指（系統沒清乾淨）：新手指一推就接手 */
  await place(); await touch('touchStart', [{ x, y, id: 5 }]); await touch('touchMove', [{ x: x - 90, y, id: 5 }]);
  await page.waitForFunction(() => BattleInput.left);
  await touch('touchStart', [{ x: x - 90, y, id: 5 }, { x: x + 60, y: y - 20, id: 6 }]);
  assert.equal((await stick()).left, true, '第二根手指只是碰到，不搶');
  await touch('touchMove', [{ x: x - 90, y, id: 5 }, { x: x + 150, y: y - 20, id: 6 }]);
  await page.waitForFunction(() => BattleInput.right && !BattleInput.left, null, { timeout: 3000 });
  await touch('touchEnd', []); assert.deepEqual(await stick(), rest);
  /* 4. 按鍵：攻擊的放開被吃掉，下一次碰畫面就放開；另一根手指還按著的搖桿不受影響 */
  const atk = await page.locator('#tAtk').boundingBox(), ax = atk.x + atk.width / 2, ay = atk.y + atk.height / 2;
  await touch('touchStart', [{ x: ax, y: ay, id: 7 }]); assert.equal(await page.evaluate(() => BattleInput.attack), true);
  await page.evaluate(() => { window.eat = true; }); await touch('touchEnd', []); await page.evaluate(() => { window.eat = false; });
  assert.equal(await page.evaluate(() => BattleInput.attack), true);
  await touch('touchStart', [{ x, y, id: 8 }]); assert.equal(await page.evaluate(() => BattleInput.attack || $('tAtk').classList.contains('pressed')), false);
  await touch('touchMove', [{ x: x + 90, y, id: 8 }]); await page.waitForFunction(() => BattleInput.right);
  await touch('touchStart', [{ x: x + 90, y, id: 8 }, { x: ax, y: ay, id: 9 }]);
  assert.deepEqual(await page.evaluate(() => [BattleInput.right, BattleInput.attack]), [true, true], '正常兩指：邊推邊打');
  await touch('touchEnd', [{ x: ax, y: ay, id: 9 }]); /* CDP 的 touchEnd 列的是放開的那根 */
  assert.deepEqual(await page.evaluate(() => [BattleInput.right, BattleInput.attack]), [true, false], '放開攻擊，搖桿還在');
  /* 5. 轉平板方向：放掉重來，不留著舊的圓心 */
  await page.evaluate(() => dispatchEvent(new Event('orientationchange'))); assert.deepEqual(await stick(), rest);
  await touch('touchEnd', []); assert.deepEqual(errors, []);
});
