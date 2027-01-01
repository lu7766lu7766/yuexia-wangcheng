const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.join(__dirname, '..', '..');
async function room(page, key) {
  await page.waitForFunction(key => battleScene?.quest?.key === key && battleScene.hero.body.blocked.down &&
    !battleScene.quest.busy && !enteringExplore, key, { timeout: 30000 });
}
async function open(t, job, mobile = false) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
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
  await page.evaluate(async job => {
    await showSelect();
    S.tutorialDone = true;
    S.cls = '112';
    AIR_JUMP.trial = false;
    Lantern.off = true; /* 走路、打怪的量測不考提燈少女（story-v95 考） */
    pickJob(job);
    startGame();
    /* 讓測試進可選區，仍經過房間的正常開口、機關、傷害與換房程式。 */
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) },
      columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] };
    Gates.last = Date.now();
    window.v91 = {
      freeze() { phaserGame.loop.sleep(); this.now = battleScene.time.now; },
      step(n = 1) {
        const dt = 1000 / 60;
        for (let i = 0; i < n; i++) { battleScene.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(this.now += dt, dt); }
      },
      tick() {
        const dt = 1000 / 60;
        battleScene.clearHitstop();
        phaserGame.headlessStep(this.now += dt, dt);
      },
      wake() { phaserGame.loop.wake(); },
      put(x, y = GROUND_Y) {
        const s = battleScene;
        s.hero.setPosition(x, y).setVelocity(0, 0);
        s.syncHeroBody();
        s.quest.lastX = x;
      },
    };
  }, job);
  await room(page, 'trunk-hall');
  return page;
}
async function go(page, key, at = '') {
  await page.evaluate(([key, at]) => Zones.enter(key, at), [key, at]);
  await room(page, key);
}
async function touch(page, selector) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box?.width > 0 && box?.height > 0, selector);
  const session = await page.context().newCDPSession(page);
  const send = (type, points) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const point = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id: 0 };
  return { down: () => send('touchStart', [point]), up: () => send('touchEnd', []), move: (dx, dy) =>
    send('touchMove', [{ ...point, x: point.x + dx, y: point.y + dy }]), close: () => session.detach() };
}
module.exports = { open, room, go, touch };
