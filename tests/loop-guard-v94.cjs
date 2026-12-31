/* v94.2 倒下死當：起身發生在「這一格算到一半」時，場景被當場拆掉，同一格後面的程式出錯，整個遊戲就停住。
   這裡真的在空中倒下、倒下時按鍵跳過，再看遊戲是不是還在走；另外驗單格出錯與一直沒起來的保險。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.waitForFunction(() => battleScene.textures.exists(battleScene.cfg.sheet + '-down'), null, { timeout: 30000 });
  return { page, errors };
}
const enter = async (page, key) => {
  await page.evaluate(k => Zones.enter(k, ''), key);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.dead && !enteringExplore, key, { timeout: 30000 });
};
const lampAt = (page, key) => page.evaluate(k => { Castle.world().savepoint = { kind: 'lamp', zone: Castle.zoneOf(k), room: k }; }, key);
/* 遊戲還在走：畫面格數一直增加、人動得了 */
const alive = async (page, key, label) => {
  await page.waitForFunction(k => { const s = battleScene; return s?.quest?.key === k && !s.dead && s.hero?.body && s.sys.isActive(); }, key, { timeout: 12000 })
    .catch(async () => assert.fail(label + ' 沒有回到存檔點：' + JSON.stringify(await page.evaluate(() => ({ dead: battleScene?.dead, room: battleScene?.quest?.key, frame: phaserGame.loop.frame })))));
  const from = await page.evaluate(() => phaserGame.loop.frame);
  await page.waitForFunction(f => phaserGame.loop.frame > f + 10, from, { timeout: 5000 }).catch(() => assert.fail(label + ' 遊戲停住了'));
};

for (const [job, opt] of [['builder', {}], ['mechanic', { viewport: { width: 844, height: 390 }, touch: true }], ['appraiser', {}]])
  test(job + '：在空中倒下、倒下馬上按鍵跳過，都回得到存檔點，遊戲不會停住', { timeout: 180000 }, async t => {
    const { page, errors } = await open(t, job);
    for (const [room, lamp, rise, skip] of [['hall-1', 'hall-r1', -520, 0], ['sort-1', 'reply-5', 0, 300], ['map-1', 'sort-5', -520, 300], ['square', 'hall-r1', 0, 300], ['ch1-boss', 'stack-1', -520, 0]]) {
      const label = `${room}→${lamp}${rise ? ' 空中' : ''}${skip ? ' 按鍵跳過' : ''}`;
      await page.evaluate(k => { Zones.enter(k, ''); }, room);
      await page.waitForFunction(k => battleScene?.quest && (battleScene.quest.key === k || battleScene.quest.id === k) && battleScene.hero?.body?.blocked.down && !battleScene.dead && !enteringExplore, room, { timeout: 30000 });
      await lampAt(page, lamp);
      /* 起身會在這一格裡發生，是這個錯的必要條件：先記下來，沒發生就代表這條測試沒測到 */
      await page.evaluate(v => {
        const s = battleScene, step = HeroDown.step; window.__inStep = false;
        HeroDown.step = function (scene, time) { const had = !!scene.downed?.then; step.call(this, scene, time); if (had && !scene.downed?.then) window.__inStep = true; };
        window.__undo = () => { HeroDown.step = step; };
        if (v) { s.hero.setPosition(s.hero.x, s.hero.y - 6); s.hero.setVelocityY(v); }
        s.invulnUntil = 0; s.die();
      }, rise);
      if (skip) { await page.waitForTimeout(skip); await page.keyboard.press('KeyZ'); }
      await alive(page, lamp, label);
      const inStep = await page.evaluate(() => { window.__undo(); return window.__inStep; });
      if (skip) assert.equal(inStep, true, label + '：起身應該是在一格裡面發生的');
    }
    assert.deepEqual(errors, []);
  });

test('單獨一格出錯只丟掉那一格；連續出錯會自己重建畫面，不會停住', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t, 'builder');
  await enter(page, 'hall-r1');
  await page.evaluate(() => { const s = battleScene, old = s.fxUpdate; s.fxUpdate = function () { s.fxUpdate = old; throw new Error('試壞一格'); }; });
  const from = await page.evaluate(() => phaserGame.loop.frame);
  await page.waitForFunction(f => phaserGame.loop.frame > f + 20, from, { timeout: 5000 });
  assert.deepEqual(errors, ['試壞一格'], '錯誤要報得出來');
  const same = await page.evaluate(() => { window.__game = phaserGame; const s = battleScene; s.fxUpdate = () => { throw new Error('一直壞'); }; return s.quest.key; });
  await page.waitForFunction(k => phaserGame && phaserGame !== window.__game && battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down, same, { timeout: 30000 });
  assert.deepEqual(errors, ['試壞一格', '一直壞'], '同一句不可以洗版');
});

test('倒下後沒有人叫他起來：七秒後自己起來；開著選單的時間不算', { timeout: 90000 }, async t => {
  const { page, errors } = await open(t, 'appraiser');
  await enter(page, 'hall-1'); await lampAt(page, 'hall-r1');
  await page.evaluate(() => { const fall = SaveLamp.fall; SaveLamp.fall = () => { SaveLamp.fall = fall; }; battleScene.invulnUntil = 0; battleScene.die(); });
  await page.waitForFunction(() => LoopGuard.downFor > 3000, null, { timeout: 15000 });
  await page.evaluate(() => pauseExplore());
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => [battleScene.dead, LoopGuard.downFor]), [true, 0], '開著選單時不計時');
  await page.evaluate(() => resumeExplore());
  await alive(page, 'hall-r1', '沒有人叫他起來');
  assert.deepEqual(errors, []);
});
