/* v97 地圖室發車桿：車在外面也能用攻擊叫回來，但剛停好 0.4 秒內、車還在滑的時候不算（免得連打誤發車）；
   回程按「上」記著的發車，人走開幾步就取消。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('地圖室發車桿：攻擊叫車的保護、走開取消記著的發車', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; battleScene.quest.old = true; Zones.enter('map-2', ''); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-2' && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && battleScene.quest.puzzle, null, { timeout: 30000 });
  const state = () => page.evaluate(() => battleScene.quest.puzzle.host.state.cart);
  const lever = await page.evaluate(() => battleScene.quest.things.find(o => o.id === 'launch').x);
  const stand = x => page.evaluate(x => { const s = battleScene; s.hero.body.reset(x, s.hero.y); s.hero.setVelocity(0, 0); }, x);
  const attack = () => page.keyboard.press('KeyZ');
  const launch = async () => { await stand(lever); await page.waitForTimeout(900); await attack(); await page.waitForFunction(() => battleScene.quest.puzzle.host.running, null, { polling: 'raf', timeout: 5000 }); };
  const stopped = () => page.waitForFunction(() => !battleScene.quest.puzzle.host.running && !battleScene.quest.puzzle.view.moving(), null, { polling: 'raf', timeout: 20000 });

  /* 停好的那一格就打（測試快轉時遊戲時間走得快，不能隔著固定毫秒） */
  await launch();
  await page.waitForFunction(() => {
    const q = battleScene.quest; if (q.puzzle.host.running || q.puzzle.view.moving()) return false;
    BattleInput.used = false; battleScene.keyAttack(); window.afterEarly = q.puzzle.host.state.cart; return true;
  }, null, { polling: 'raf', timeout: 20000 });
  assert.equal(await page.evaluate(() => afterEarly), await state(), '剛停好就打到：不可以叫車');
  const out = await state(); assert.notEqual(out, 'start', '第一趟要停在外面');
  await page.waitForTimeout(900); await attack();
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state.cart === 'start', null, { timeout: 5000 });
  /* 車還在滑回來時的攻擊不記發車 */
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => battleScene.quest.puzzle.view.moving()), '要真的在滑');
  await page.waitForTimeout(800); await attack(); await stopped(); await page.waitForTimeout(300);
  assert.equal(await state(), 'start', '滑行中的攻擊不可以害車到站就開走');

  /* 往上記著發車，人走開就取消 */
  const recall = async () => { await launch(); await stopped(); await page.waitForTimeout(900); await attack();
    await page.waitForFunction(() => battleScene.quest.puzzle.view.moving() && !BattleInput.used, null, { polling: 'raf', timeout: 5000 }); };
  await recall();
  /* 盯著「發車」有沒有真的送出去（快轉時一趟車很快跑完，看車停在哪裡不準） */
  await page.evaluate(() => { const h = battleScene.quest.puzzle.host, raw = h.act; window.acts = []; h.act = a => { acts.push(a); return raw.call(h, a); }; });
  await page.keyboard.press('ArrowUp');
  /* 真的按住方向鍵走開，不是瞬移：回程只有半秒多，走幾步就要算 */
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(x => battleScene.hero.x > x + 120, lever, { polling: 'raf', timeout: 5000 }).finally(() => page.keyboard.up('ArrowRight'));
  await stopped(); await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => acts), [], '走開了，記著的發車要取消'); assert.equal(await state(), 'start');
  await recall(); await page.evaluate(() => { acts.length = 0; });
  await page.keyboard.press('ArrowUp'); await stopped();
  await page.waitForFunction(() => acts.includes('launch'), null, { timeout: 5000 });
  assert.deepEqual(errors, []);
});
