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
      artY: art.y - (art.flipX ? -1 : 1) * scene.heroVisualShift * art.scaleX * Math.sin(art.rotation),
      originY: art.displayOriginY, flip: art.flipX, rate: art.anims.timeScale,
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

function frameChanges(frames) {
  return frames.filter((frame, index) => index === 0 || frame !== frames[index - 1]);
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

async function checkWalkAndCombo(page, key) {
  // Drive whole Phaser frames at 60 Hz so browser load cannot skip a sampled pose.
  const trace = await page.evaluate(() => {
    const scene = battleScene;
    const game = phaserGame;
    const hero = scene.hero;
    const body = hero.body;
    const art = scene.heroVisual;
    const delta = 1000 / 60;
    const weapon = scene.weapon();
    const attackFx = scene.fxAttack;
    const strikes = [];
    const stages = [];
    let time = scene.time.now;
    const step = () => {
      time += delta;
      game.step(time, delta);
      const pose = scene.heroPoses[art.texture.key];
      const index = 2 * Number(art.frame.name);
      return {
        time, x: hero.x, y: hero.y, vx: body.velocity.x,
        width: body.width, height: body.height, centerX: body.center.x, bottom: body.bottom,
        grounded: body.blocked.down || body.touching.down,
        key: art.texture.key, frame: art.frame.name, originY: art.displayOriginY,
        artY: art.y - scene.heroVisualShift * art.scaleX * Math.sin(art.rotation), tilt: art.rotation,
        supportX: pose?.[1][index], supportY: pose?.[1][index + 1],
        artX: art.x, frameWidth: art.frame.width, scale: art.scaleX,
      };
    };
    game.loop.sleep();
    scene.fxAttack = function (hit, shape) {
      if (!hit.fx) strikes.push({ time: this.time.now, frame: art.frame.name });
      attackFx.call(this, hit, shape);
    };
    try {
      while (time - scene.lastAtk < weapon.cd) step();
      BattleInput.axisX = 1;
      const walking = Array.from({ length: 48 }, step);
      BattleInput.axisX = 0;
      const braking = Array.from({ length: 12 }, step);
      BattleInput.axisX = 1;
      BattleInput.attackTap = true;
      const firstSeq = scene.atkSeq + 1;
      let afterAttack;
      for (let i = 0; i < 160; i++) {
        const sample = step();
        const index = scene.atkSeq - firstSeq;
        if (index < 0) continue;
        if (!stages[index]) {
          const hit = scene.attacks.at(-1);
          stages[index] = {
            start: scene.comboStageStart, end: scene.comboStageEnd, cancel: scene.comboCancelAt,
            grace: scene.comboGraceUntil, lock: scene.lockUntil, lastAtk: scene.lastAtk,
            hitStart: hit.hitStart, hitEnd: hit.hitEnd, dmgMul: hit.dmgMul,
            frames: [],
          };
          // Queue both links before their cancel windows open.
          if (index < 2) BattleInput.attackTap = true;
        }
        if (index === 2 && sample.time >= stages[index].end) {
          afterAttack = sample;
          break;
        }
        stages[index].frames.push(sample);
      }
      return { walking, braking, stages, strikes, afterAttack };
    } finally {
      scene.fxAttack = attackFx;
      BattleInput.axisX = 0;
      BattleInput.attackTap = false;
      game.loop.wake();
    }
  });

  const walkKey = key + '-walk-sheet';
  const first = trace.walking.findIndex(frame => frame.key === walkKey);
  assert.ok(first >= 0 && first <= 2);
  assert.ok(trace.walking.slice(first).every(frame => frame.key === walkKey));
  assert.ok(trace.walking.slice(1).every((frame, index) => frame.x > trace.walking[index].x));
  const walking = trace.walking.slice(first);
  const seq = {
    'hero-builder-m': [0,1,2,5], 'hero-builder-f': [0,1,2,5],
    'hero-mechanic-m': [2,1,5,4], 'hero-mechanic-f': [0,1,2,3,4,5],
    'hero-appraiser-m': [0,1,2,5,3,4], 'hero-appraiser-f': [0,3,4,1,5,2],
  }[key];
  const walkFrames = frameChanges(walking.map(frame => frame.frame));
  assert.ok(walkFrames.length > 6);
  assert.ok(walkFrames.slice(1).every((frame, index) => frame === seq[(seq.indexOf(walkFrames[index])+1) % seq.length]));
  assert.equal(new Set(walking.map(frame => frame.scale)).size, 1);
  const decelerating = trace.braking.filter(frame => frame.vx > 12);
  assert.ok(decelerating.length > 0);
  assert.ok(decelerating.every(frame => frame.key === walkKey));
  assert.equal(trace.braking.at(-1).key, key);

  const job = key.split('-')[1];
  const { cooldown, stages } = {
    builder: {cooldown:780, stages:[[230,600,140,1.45],[250,640,150,1.6],[320,860,180,2.25]]},
    mechanic: {cooldown:220, stages:[[50,230,110,.95],[50,230,110,1],[70,300,130,1.5]]},
    appraiser: {cooldown:520, stages:[[165,590,360,1],[180,620,380,1.15],[220,690,400,1.6]]},
  }[job];
  assert.equal(trace.stages.length, 3);
  assert.equal(trace.strikes.length, 3);
  for (const [index, stage] of trace.stages.entries()) {
    const [startup, duration, span, damage] = stages[index];
    const cancel = Math.max(startup + 50, Math.round(duration * 0.62), Math.round(cooldown * 0.62));
    assert.equal(stage.end, stage.start + duration);
    assert.equal(stage.cancel, stage.start + cancel);
    assert.equal(stage.grace, stage.end + 350);
    assert.equal(stage.lock, stage.end + (job === 'builder' ? 260 : 0));
    assert.equal(stage.lastAtk, stage.start);
    assert.equal(stage.hitStart, stage.start + startup);
    assert.equal(stage.hitEnd, stage.hitStart + span);
    assert.equal(stage.dmgMul, damage);
    if (index > 0) {
      const previous = trace.stages[index - 1];
      assert.ok(stage.start >= previous.cancel && stage.start < previous.cancel + 17);
    }

    const first = index * 4;
    assert.ok(stage.frames.every(frame => frame.key === key + '-attack2-sheet'));
    assert.deepEqual(frameChanges(stage.frames.map(frame => frame.frame)), [first, first + 1, first + 2, first + 3]);
    const strike = trace.strikes[index];
    assert.ok(strike.time >= stage.hitStart && strike.time < stage.hitStart + 17);
    assert.equal(strike.frame, first + 2);
  }
  assert.equal(trace.afterAttack.key, walkKey);

  for (const frame of [...walking, ...trace.stages.flatMap(stage => stage.frames), trace.afterAttack]) {
    groundedAt(frame);
    assert.ok(Math.abs(frame.originY - frame.supportY) < .001);
    assert.ok(Math.abs(frame.artX + (frame.supportX - frame.frameWidth / 2) * frame.scale * Math.cos(frame.tilt) - frame.x) < 0.01);
  }
}

async function checkHuman(page, key) {
  const idle = await sample(page);
  groundedAt(idle);
  await page.keyboard.down('ArrowRight');
  const walk = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.heroVisual.frame.name === 2, key + '-walk-sheet');
  groundedAt(walk);
  assert.ok(walk.x > idle.x);
  if (key === 'hero-mechanic-m') assert.ok(Math.abs(walk.originY - 405) < .001);
  await page.keyboard.up('ArrowRight');

  await page.keyboard.down('ArrowLeft');
  const flipped = await until(page, () => battleScene.heroVisual.flipX);
  assert.ok(flipped.flip);
  await page.keyboard.up('ArrowLeft');
  await until(page, key => battleScene.heroVisual.texture.key === key, key);

  await checkWalkAndCombo(page, key);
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

  await until(page, () => battleScene.time.now - battleScene.lastAtk >= battleScene.weapon().cd);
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
    const human = await until(page, () => {
      const { hero, heroVisual, cfg, form } = battleScene;
      return form === '人' && hero.body.blocked.down && hero.body.velocity.x === 0 &&
        heroVisual.texture.key === cfg.sheet &&
        (heroVisual.frame.name === '__BASE' || heroVisual.anims.currentAnim?.key === cfg.sheet + '-idle');
    });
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
        console.log(`${key} idle / walk / jump / three attack stages / hurt passed`);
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
