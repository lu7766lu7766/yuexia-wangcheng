const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

test('平靜模式略過練習，各房可自由進入並保留戰鬥進度', { timeout: 180000 }, async () => {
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
    await page.locator('#btnNew').click();
    await page.locator('#btnCalmSelect').click();
    await page.locator('[onclick="startGame()"]').click();
    await page.waitForFunction(() => battleScene?.hero?.body.blocked.down);
    const mobStates = () => page.evaluate(() => battleScene.mobs.getChildren().map(m => ({
      visible: m.visible, shadow: m.getData('shadow').visible, enabled: m.body.enable
    })));
    const hidden = { visible: false, shadow: false, enabled: false };
    const shown = { visible: true, shadow: true, enabled: true };
    assert.deepEqual(await mobStates(), [hidden]);
    assert.match(await page.locator('#hudGoal').textContent(), /平靜探索/);

    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => battleScene.hero.x >= 700);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down); /* v72 城門是探索關卡 */
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('wangcheng-live')).tutorialDone), false);

    const leave = async () => { await page.evaluate(() => battleScene.quest.use({ id: 'exit' })); await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && battleScene.mobs?.getLength()); };
    await leave();
    const moveTo = async x => {
      await page.evaluate(x => {
        battleScene.hero.setPosition(x, GROUND_Y).setVelocity(0, 0);
        battleScene.syncHeroBody();
      }, x);
      await page.waitForFunction(x => battleScene.nearDoor?.x === x, x);
    };
    await moveTo(1200);
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => currentRoom?.id === 'pro-02' && !$('view-room').classList.contains('hidden'));
    await page.evaluate(() => closeTools());

    await moveTo(700);
    await page.locator('#btnMenu').click(); await page.locator('#btnCalm').click(); await page.locator('#menuResume').click();
    assert.deepEqual(await mobStates(), [shown]);
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down);
    await leave();

    assert.deepEqual(await page.evaluate(() => {
      const s = battleScene;
      const mob = s.mobs.getChildren()[0];
      s.damageMob(mob, 4, 1, false, 0);
      const before = [s.hero.x, s.hero.y, s.hp, s.tutStep, mob.getData('hp'), s.kills, S.tutorialDone];
      toggleCalm();
      toggleCalm();
      return [
        s.mobs.getChildren()[0] === mob && s.mobs.getLength() === 1,
        JSON.stringify(before) === JSON.stringify([s.hero.x, s.hero.y, s.hp, s.tutStep, mob.getData('hp'), s.kills, S.tutorialDone])
      ];
    }), [true, true]);

    await page.evaluate(() => {
      const s = battleScene;
      s.damageMob(s.mobs.getChildren()[0], 100, 1, false, 0);
      toggleCalm();
      toggleCalm();
    });
    await page.waitForFunction(() => battleScene.mobs.getLength() === 5);
    assert.equal(await page.evaluate(() => S.tutorialDone && battleScene.kills === 1), true);
    assert.deepEqual(await mobStates(), Array(5).fill(shown));

    // 已完成教學的探索場景與戰鬥獎勵各有自己的怪物配置。
    await page.evaluate(() => { toggleCalm(); startExplore(true); });
    await page.waitForFunction(() => battleScene?.mobs.getLength() === 5);
    assert.deepEqual(await mobStates(), Array(5).fill(hidden));
    await page.locator('#btnMenu').click(); await page.locator('#btnCalm').click(); await page.locator('#menuResume').click();
    assert.deepEqual(await mobStates(), Array(5).fill(shown));

    await page.evaluate(() => { toggleCalm(); startBattle(); });
    await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.letters);
    assert.deepEqual(await mobStates(), Array(5).fill(hidden));
    assert.equal(await page.evaluate(() => battleScene.boss.body.enable || battleScene.bossShadow.visible), false);
    await page.locator('#btnMenu').click(); await page.locator('#btnCalm').click(); await page.locator('#menuResume').click();
    assert.deepEqual(await mobStates(), Array(5).fill(shown));

    await page.evaluate(() => {
      const s = battleScene;
      s.hero.setX(s.boss.x - 460);
      s.syncHeroBody();
      s.bossThrow();
    });
    await page.waitForFunction(() => battleScene.letters.getLength() > 0);
    await page.evaluate(() => {
      const s = battleScene;
      s.bossThrow();
      toggleCalm(); // 清除飛行中的信，也取消尚未投出的信
      toggleCalm();
      s.hero.setX(300);
      s.syncHeroBody();
    });
    const start = await page.evaluate(() => battleScene.time.now);
    await page.waitForFunction(start => battleScene.time.now > start + 450, start);
    assert.equal(await page.evaluate(() => battleScene.letters.getLength()), 0);

    const attack = await page.evaluate(() => {
      const s = battleScene;
      const mob = s.mobs.getChildren()[0];
      s.hero.setX(mob.x - 35);
      s.syncHeroBody();
      mob.body.updateFromGameObject();
      mob.setData({ lastAtk: -1000, lockUntil: 0 });
      s.update(s.time.now, 16);
      toggleCalm();
      toggleCalm();
      return { queued: mob.getData('lastAtk') !== -1000, hp: s.hp, start: s.time.now };
    });
    assert.equal(attack.queued, true);
    await page.waitForFunction(start => battleScene.time.now > start + 250, attack.start);
    assert.equal(await page.evaluate(() => battleScene.hp), attack.hp);

    assert.deepEqual(await page.evaluate(() => {
      const s = battleScene;
      const [dead, injured] = s.mobs.getChildren();
      s.damageMob(dead, 100, 1, false, 0);
      s.damageMob(injured, 5, 1, false, 0);
      s.damageBoss(9, 1, false);
      const timeLeft = s.timeLeft;
      toggleCalm();
      toggleCalm();
      return [s.kills, dead.body.enable, injured.getData('hp'), s.boss.getData('hp'), s.boss.body.enable, s.timeLeft === timeLeft];
    }), [1, false, 29, 111, true, true]);
    await page.waitForFunction(() => battleScene.mobs.getLength() === 4);

    assert.deepEqual(await page.evaluate(() => {
      const s = battleScene;
      s.damageBoss(200, 1, false);
      toggleCalm();
      toggleCalm();
      s.damageBoss(200, 1, false);
      return [s.bossDown, s.boss.body.enable, s.kills];
    }), [true, false, 2]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
