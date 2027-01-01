/* 使用者 2027-01-01：「手機版在移動常常會不小心觸發機關（按到上）」。
   走路時拇指往上飄、左右換向從上面滑過去：不可以觸發；直直往上推住：一定要觸發，而且人站在原地 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('手機搖桿：走路不會誤觸機關，停住往上推才觸發', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block', hasTouch: true, isMobile: true })).newPage(), errors = [];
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
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-2' && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, null, { timeout: 30000 });
  /* 手指照角度推：0＝右、90＝正上。每一步 [角度, 停幾毫秒] */
  const stick = (from, steps) => page.evaluate(async ([from, steps]) => {
    const s = battleScene, zone = $('joyZone'), box = zone.getBoundingClientRect(), x = box.left + 110, y = box.top + box.height * .55;
    s.hero.x = from; s.hero.body.reset(from, s.hero.y); s.hero.setVelocity(0, 0);
    await new Promise(r => setTimeout(r, 120));
    window.ups = 0; const raw = s.pressUp; s.pressUp = () => { ups++; };
    const send = (type, px, py) => zone.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: px, clientY: py }));
    const x0 = s.hero.x; let passed = false;
    send('pointerdown', x, y);
    for (const [deg, ms] of steps) {
      const a = deg * Math.PI / 180, till = performance.now() + ms;
      do { const b = $('joyBase').getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2; send('pointermove', cx + Math.cos(a) * 50, cy - Math.sin(a) * 50 - Math.random() * .5); if (s.doorInRange()) passed = true; await new Promise(r => requestAnimationFrame(r)); } while (performance.now() < till);
    }
    send('pointerup', x, y); s.pressUp = raw;
    return { ups, passed, moved: Math.round(s.hero.x - x0) };
  }, [from, steps]);
  const lever = await page.evaluate(() => battleScene.quest.things.find(o => /^flip/.test(o.id)).x);

  for (const deg of [0, 30, 50, 62]) {
    const r = await stick(lever - 150, [[deg, 900]]);
    assert.ok(r.passed && r.moved > 100, `往右走（拇指上飄 ${deg} 度）要真的經過機關 ` + JSON.stringify(r));
    assert.equal(r.ups, 0, `往右走（拇指上飄 ${deg} 度）誤觸`);
  }
  /* v97：68° 以上的斜走（還在正上方 22° 裡）走過機關不可以觸發 */
  const first = await page.evaluate(() => Math.min(...battleScene.quest.things.filter(o => o.type !== 'puzzle' && Number.isFinite(o.x)).map(o => o.x))); /* 最左邊的機關，左邊 110 像素什麼都沒有 */
  for (const deg of [69, 72, 75]) {
    const r = await stick(first - 110, [[deg, 1400]]);
    assert.ok(r.passed && r.moved > 100, `斜走（${deg} 度）要真的經過機關 ` + JSON.stringify(r));
    assert.equal(r.ups, 0, `斜走（${deg} 度）誤觸`);
  }
  const drift = await stick(first - 110, [[0, 300], [72, 900]]);
  assert.equal(drift.ups, 0, '走到一半拇指翹到 72 度走過機關誤觸 ' + JSON.stringify(drift));
  const straighten = await stick(lever - 60, [[0, 200], [72, 120], [90, 480]]);
  assert.equal(straighten.ups, 1, '走過來扶正往上推住要觸發 ' + JSON.stringify(straighten));
  const swing = await stick(lever, [[180, 160], [150, 16], [120, 16], [90, 30], [60, 16], [30, 16], [0, 200], [60, 16], [90, 40], [120, 16], [180, 160]]);
  assert.equal(swing.ups, 0, '左右換向從上面滑過去誤觸');
  const push = await stick(lever, [[90, 260]]);
  assert.equal(push.ups, 1, '直接往上推要觸發');
  for (const ms of [20, 60]) assert.equal((await stick(lever, [[90, ms]])).ups, 1, `輕撥一下就放開（${ms} 毫秒）也要觸發`);
  assert.equal((await stick(lever - 60, [[0, 200], [90, 60]])).ups, 0, '走路中往上飄一下就放開不算');
  const lean = await stick(lever, [[72, 260]]);
  assert.deepEqual([lean.ups, Math.abs(lean.moved) < 8], [1, true], '推得有點歪也要觸發，而且人不滑走 ' + JSON.stringify(lean));
  const stop = await stick(lever - 60, [[0, 200], [90, 480]]);
  assert.equal(stop.ups, 1, '走過來再往上推住要觸發 ' + JSON.stringify(stop));
  assert.equal((await stick(lever, [[90, 900]])).ups, 1, '一直推著只算一次');
  assert.deepEqual(errors, []);
});
