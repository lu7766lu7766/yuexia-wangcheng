const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

test('練習途中各房可自由進入；沒有平靜模式，舊存檔開著的也恢復有怪；飛行中的信與守衛不殘留', { timeout: 180000 }, async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

    const origin = 'http://localhost';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'docs.google.com') return route.fulfill({ contentType: 'text/csv', body: '' });
      if (url.origin !== origin) return route.abort();
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      return route.fulfill({ path: path.join(__dirname, '..', file) });
    });
    await page.goto(origin);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('wangcheng-live')), null);
    await page.evaluate(() => { Intro.due = () => false; }); /* 開場三鏡頭另由 scene-v82 測 */
    await page.locator('#btnNew').click();
    await page.locator('[onclick="startGame()"]').click();
    await page.waitForFunction(() => battleScene?.hero?.body.blocked.down);
    const mobStates = () => page.evaluate(() => battleScene.mobs.getChildren().map(m => ({
      visible: m.visible, shadow: m.getData('shadow').visible, enabled: m.body.enable
    })));
    const shown = { visible: true, shadow: true, enabled: true };
    assert.deepEqual(await mobStates(), [shown], '練習時只有一隻');

    const leave = async () => { await page.evaluate(() => battleScene.quest.use({ id: 'exit' })); await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && battleScene.mobs?.getLength()); };
    const moveTo = async x => {
      await page.evaluate(x => {
        battleScene.invulnUntil = Infinity;
        battleScene.hero.setPosition(x, GROUND_Y).setVelocity(0, 0);
        battleScene.syncHeroBody();
      }, x);
      await page.waitForFunction(x => battleScene.nearDoor?.x === x, x);
    };
    for (const [x, id] of [[700, 'pro-01'], [1200, 'pro-02']]) {
      await moveTo(x);
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, id);
      assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('wangcheng-live')).tutorialDone), false);
      await leave();
    }

    /* 存檔裡留著舊設定：重新開啟後照樣有怪，畫面上也沒有這個開關 */
    await page.evaluate(() => { S.tutorialDone = true; S.calmMode = true; save(); });
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('wangcheng-live')).calmMode), true);
    await page.reload();
    await page.waitForFunction(() => preloadState.done);
    await page.evaluate(() => { if (!battleScene) continueGame(); });
    await page.waitForFunction(() => battleScene?.mobs?.getLength() === 5 && battleScene.hero?.body.blocked.down);
    assert.deepEqual(await mobStates(), Array(5).fill(shown));
    assert.deepEqual(await page.evaluate(() => ['calmMode' in S, document.documentElement.innerHTML.includes('平靜模式'), battleScene.boss.visible]), [false, false, false]);

    /* 獎勵戰才有守衛；守衛倒下後，還沒投出的信要取消 */
    await page.evaluate(() => startBattle());
    await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.letters && battleScene.boss.body.enable);
    assert.deepEqual(await mobStates(), Array(5).fill(shown));
    assert.equal(await page.evaluate(() => battleScene.bossShadow.visible), true);
    await page.evaluate(() => {
      const s = battleScene;
      s.invulnUntil = Infinity;
      s.hero.setX(s.boss.x - 460);
      s.syncHeroBody();
      s.bossThrow();
    });
    await page.waitForFunction(() => battleScene.letters.getLength() > 0);
    const start = await page.evaluate(() => {
      const s = battleScene;
      for (const letter of [...s.letters.getChildren()]) s.destroyLetter(letter);
      s.bossThrow();
      s.damageBoss(9999, 1, false);
      return s.time.now;
    });
    await page.waitForFunction(start => battleScene.time.now > start + 450, start);
    assert.deepEqual(await page.evaluate(() => [battleScene.bossDown, battleScene.boss.body.enable, battleScene.letters.getLength()]), [true, false, 0]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
