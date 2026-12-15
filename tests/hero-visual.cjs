const path = require('node:path');
// PLAYWRIGHT_MODULE can point to a cached playwright-core installation.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://localhost/';

async function sample(page) {
  return page.evaluate(() => {
    const scene = battleScene;
    const h = scene.hero;
    const body = h.body;
    const art = scene.heroVisual;
    return {
      x: h.x, y: h.y, width: body.width, height: body.height,
      centerX: body.center.x, bottom: body.bottom, grounded: body.blocked.down || body.touching.down,
      form: scene.form, key: art.texture.key, frame: art.frame.name,
      artY: art.y, originY: art.displayOriginY, flip: art.flipX, rate: art.anims.timeScale,
    };
  });
}

async function until(page, predicate, value) {
  await page.waitForFunction(predicate, value, { timeout: 12000 });
  // The scene renders after updating animation and physics in the same tick.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  return sample(page);
}

function bodyIs(sample, width = 42, height = 74) {
  assert.equal(sample.width, width);
  assert.equal(sample.height, height);
  assert.ok(Math.abs(sample.centerX - sample.x) < 0.001);
  assert.ok(Math.abs(sample.bottom - sample.y) < 0.001);
}

function groundedAt(sample, y = 470) {
  bodyIs(sample);
  assert.ok(sample.grounded);
  assert.ok(Math.abs(sample.artY - y) < 0.01);
}

async function select(page, job, gender) {
  const key = `hero-${job}-${gender === '男版' ? 'm' : 'f'}`;
  await page.evaluate(([job, gender]) => {
    S.tutorialDone = true;
    pickJob(job);
    pickGender(gender);
    startGame();
  }, [job, gender]);
  await until(page, key => battleScene?.sys.isActive() &&
    battleScene.heroVisual?.texture.key === key && battleScene.hero.body.blocked.down, key);
  await page.evaluate(() => battleScene.mobs.clear(true, true));
  return key;
}

async function checkHuman(page, key) {
  const idle = await sample(page);
  groundedAt(idle);
  await page.keyboard.down('ArrowRight');
  const walk = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.heroVisual.frame.name === 2, key + '-walk-sheet');
  groundedAt(walk);
  assert.ok(walk.x > idle.x);
  if (key === 'hero-mechanic-m') assert.equal(walk.originY, 368);
  await page.keyboard.up('ArrowRight');

  await page.keyboard.down('ArrowLeft');
  const flipped = await until(page, () => battleScene.heroVisual.flipX);
  assert.ok(flipped.flip);
  await page.keyboard.up('ArrowLeft');
  await until(page, key => battleScene.heroVisual.texture.key === key, key);

  await page.keyboard.down('Space');
  const jumping = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.heroVisual.frame.name === 3, key + '-jump-sheet');
  bodyIs(jumping);
  assert.ok(jumping.y < 410);
  assert.ok(Math.abs(jumping.y - jumping.artY - 9) < 0.1);
  await page.keyboard.up('Space');
  const land = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.heroVisual.frame.name === 5, key + '-jump-sheet');
  groundedAt(land);
  await until(page, key => battleScene.heroVisual.texture.key === key, key);

  await page.keyboard.press('z');
  const attack = await until(page, key => battleScene.heroVisual.texture.key === key &&
    !battleScene.heroVisual.anims.isPlaying, key + '-attack2-sheet');
  groundedAt(attack);
  await page.evaluate(() => battleScene.hurtHero(5, battleScene.hero.x + 28));
  const injured = await until(page, key => battleScene.heroVisual.texture.key === key, key + '-hurt-sheet');
  bodyIs(injured);
  const recovered = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.hero.body.blocked.down, key);
  groundedAt(recovered);
  assert.equal(recovered.rate, 1);
}

async function checkForms(page, fallback) {
  await page.evaluate(() => {
    for (const key of ['wolf', 'bat', 'mist']) teacherRelic(key, 'grant');
    S.transformMode = 'manual';
  });
  for (const [key, form, width, height] of [
    ['wolf','狼',64,44], ['bat','蝙蝠',40,32], ['mist','霧',40,56],
  ]) {
    await until(page, () => battleScene.time.now - battleScene.lastTransformAt >= 180);
    const [before, after] = await page.evaluate(form => {
      const s = battleScene;
      const h = s.hero;
      const before = [h.x,h.y,h.body.bottom];
      s.transform(form);
      return [before,[h.x,h.y,h.body.bottom]];
    }, form);
    assert.deepEqual(after, before);
    const transformed = await until(page, form => battleScene.form === form &&
      Number(battleScene.heroVisual.frame.name) > 0, form);
    bodyIs(transformed, width, height);
    assert.equal(transformed.key, fallback ? key : `form-${key}-sheet`);
    assert.equal(transformed.rate, 1);
    const [feet, reverted, position] = await page.evaluate(() => {
      const s = battleScene;
      const y=s.hero.body.bottom;
      s.revertForm('toggle');
      return [y,s.hero.body.bottom,s.hero.y];
    });
    assert.equal(reverted, feet);
    assert.equal(position, feet);
    const human = await until(page, () => battleScene.form === '人' && battleScene.hero.body.blocked.down);
    groundedAt(human);
    assert.equal(human.rate, 1);
  }
}

async function checkAutoFormOnPlatform(page) {
  await page.evaluate(() => {
    S.transformMode = 'auto';
    const s = battleScene;
    s.hero.setPosition(DEMO.platform.x2 - 25, DEMO.platform.top);
    s.hero.setVelocity(0, 0);
    s.face = -1;
    s.syncHeroBody();
  });
  await until(page, () => battleScene.hero.body.blocked.down &&
    battleScene.time.now > battleScene.transformCdUntilByForm['狼'] &&
    battleScene.time.now - battleScene.lastTransformAt >= 180);
  await page.keyboard.press('1');
  const wolf = await until(page, () => battleScene.form === '狼');
  bodyIs(wolf, 64, 44);
  assert.equal(wolf.y, 210);
  const landing = await until(page, () => battleScene.form === '人' &&
    battleScene.heroVisual.texture.key === battleScene.heroJumpSheet);
  bodyIs(landing);
  assert.ok(landing.y < 240);
}

async function main() {
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  const pageErrors = [];
  try {
    const options = { serviceWorkers: 'block', viewport: { width: 1170, height: 720 } };
    const open = async blockHeroAssets => {
      const page = await browser.newPage(options);
      page.on('pageerror', error => pageErrors.push(error.message));
      if (!process.env.GAME_URL) await page.route('**/*', route => {
        const req = new URL(route.request().url());
        if (req.origin !== 'http://localhost') return route.abort();
        return route.fulfill({ path: path.join(__dirname, '..', req.pathname === '/' ? 'index.html' : req.pathname) });
      });
      // Block Phaser's plain requests after the boot screen's versioned preload.
      if (blockHeroAssets) await page.route(
        /\/assets\/(?:hd(?:12|20|23)\/hero-|hd(?:12|23)\/(?:form-)?(?:wolf|bat|mist))[^?]*\.webp$/,
        route => route.abort(),
      );
      await page.goto(url);
      return page;
    };
    const page = await open(false);
    for (const job of ['builder','mechanic','appraiser']) {
      for (const gender of ['男版','女版']) {
        const key = await select(page, job, gender);
        await checkHuman(page, key);
        console.log(`${key} idle / walk / jump / attack / hurt passed`);
      }
    }
    await checkForms(page, false);
    await checkAutoFormOnPlatform(page);
    await page.close();

    const fallback = await open(true);
    const key = await select(fallback, 'mechanic', '男版');
    await fallback.keyboard.down('ArrowRight');
    const walk = await until(fallback, key => battleScene.heroVisual.anims.currentAnim?.key === key &&
      Number(battleScene.heroVisual.frame.name) > 4, key + '-walk');
    groundedAt(walk);
    await fallback.keyboard.up('ArrowRight');
    await until(fallback, key => battleScene.heroVisual.anims.currentAnim?.key === key, key + '-idle');
    await fallback.keyboard.press('z');
    const attack = await until(fallback, key => battleScene.heroVisual.anims.currentAnim?.key === key, key + '-attack');
    bodyIs(attack);
    await until(fallback, key => battleScene.heroVisual.anims.currentAnim?.key === key, key + '-idle');
    await checkForms(fallback, true);
    assert.deepEqual(pageErrors, []);
    console.log('HD and generated fallback forms passed');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
