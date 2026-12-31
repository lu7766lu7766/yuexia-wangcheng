const path = require('node:path');
// PLAYWRIGHT_MODULE can point to a cached playwright-core installation.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://localhost/';

const grab = () => {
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
};

const sample = page => page.evaluate(grab);
/* 等不到時把現場印出來，才分得出是遊戲停住、換房，還是姿勢閃過去沒看到 */
const scene = page => page.evaluate(() => { const s = battleScene, q = s.quest; return { room: q?.key, phase: q?.phase, busy: q?.busy, ui: QuestUi.open, near: s.nearDoor?.id || !!s.nearDoor, x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), form: s.form,
  sinceAtk: Math.round(s.time.now - s.lastAtk), cd: s.weapon().cd, stage: s.comboStage, key: s.heroVisual.texture.key, frame: s.heroVisual.frame.name, playing: s.heroVisual.anims.isPlaying, seen: window.seenPoses?.length, fps: Math.round(phaserGame.loop.actualFps), mobs: s.mobs.getChildren().filter(m => m.active).length, atk1: s.motion.atk1?.key }; });
const orScene = (page, wait) => wait.catch(async e => { throw new Error(e.message + ' ' + JSON.stringify(await scene(page))); });

async function until(page, predicate, value) {
  // 條件成立的同一個畫面就取樣。低幀率時多等一輪，短暫的姿勢可能已經結束。
  const found = await orScene(page, page.waitForFunction(
    `(${predicate})(${JSON.stringify(value)}) && (${grab})()`, undefined, { timeout: 30000 }));
  return found.jsonValue();
}

/* 短暫姿勢要先架好監看再操作：逐幀依序比對，回傳的函式等到第 index 項並取得當下取樣。 */
async function watch(page, ...steps) {
  await page.evaluate(`(() => {
    const steps = [${steps.map(([predicate, value]) => `() => (${predicate})(${JSON.stringify(value)})`)}];
    const seen = window.seenPoses = [];
    const tick = () => {
      if (window.seenPoses !== seen) return;
      while (seen.length < steps.length && steps[seen.length]()) seen.push((${grab})());
      if (seen.length < steps.length) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })()`);
  return async index => (await orScene(page, page.waitForFunction(
    index => window.seenPoses[index], index, { timeout: 30000 }))).jsonValue();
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
    /* v91 起站在門前按攻擊會進門，大廳的地上還有升降籠：量動作時移到雲渡口中間，那裡兩邊都空 */
    window.clearOfDoors = () => { const s = battleScene; s.hero.setPosition(520, s.hero.y); s.syncHeroBody(); };
    S.tutorialDone = true;
    Lantern.off = true; /* 提燈少女出來講話會收走輸入，量動作時不讓她出場 */
    FOES.off = true; /* 怪會重新出現，打到主角就會換成受擊姿勢、把人推走 */
    pickJob(job);
    pickGender(gender);
    startGame();
  }, [job, gender]);
  await until(page, key => battleScene?.sys.isActive() &&
    battleScene.heroVisual?.texture.key === key && battleScene.hero.body.blocked.down, key);
  await page.evaluate(() => Zones.enter('cloud-pier', ''));
  await until(page, key => battleScene?.quest?.key === 'cloud-pier' && !enteringExplore && battleScene.hero?.body?.blocked.down && battleScene.heroVisual?.texture.key === key, key);
  await page.evaluate(() => { battleScene.mobs.clear(true, true); clearOfDoors(); });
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
    const { fxAttack, drawMeleeEdge, drawBoomerang } = scene;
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
        artX: art.x, frameWidth: art.frame.realWidth, scale: art.scaleX,
      };
    };
    game.loop.sleep();
    // 法師出手走法球特效，戰士與盜賊走氣壓環／風壓鞭，盜賊第三段是擲出的扳手；都在第一次畫出時記錄。
    const strike = draw => function (hit, ...args) {
      if (!(hit.fx)) strikes.push({ time: this.time.now, frame: art.frame.name });
      return draw.call(this, hit, ...args);
    };
    scene.fxAttack = strike(fxAttack);
    scene.drawMeleeEdge = strike(drawMeleeEdge);
    scene.drawBoomerang = function (bm, ...args) {
      if (!bm.fx) strikes.push({ time: this.time.now, frame: art.frame.name });
      return drawBoomerang.call(this, bm, ...args);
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
          const hit = scene.attacks.at(-1) || { hitStart: scene.comboStageStart + scene.weapon().stages[index].release,
            hitEnd: scene.comboStageStart + scene.weapon().stages[index].catch, dmgMul: scene.weapon().stages[index].dmg };
          stages[index] = {
            start: scene.comboStageStart, end: scene.comboStageEnd, cancel: scene.comboCancelAt,
            grace: scene.comboGraceUntil, lock: scene.lockUntil, lastAtk: scene.lastAtk,
            hitStart: hit.hitStart, hitEnd: hit.hitEnd, dmgMul: hit.dmgMul,
            frames: [], isNew: !!scene.motion['atk' + (index + 1)]?.isNew, order: scene.motion['atk' + (index + 1)]?.order, n: scene.motion['atk' + (index + 1)]?.n,
            map: scene.motion['atk' + (index + 1)]?.map,
          };
          // Queue both links before their cancel windows open.
          if (index < 2) BattleInput.attackTap = true;
        }
        if (index === 2 && sample.time >= stages[index].end) {
          // v49 地面普攻期間完全原地（速度 0），收招完成後下一幀才開始加速進入跑步姿勢。
          afterAttack = step();
          break;
        }
        stages[index].frames.push(sample);
      }
      return { walking, braking, stages, strikes, afterAttack, motion: {
        run: scene.motion.run.key, runNew: scene.motion.run.isNew, runN: scene.motion.run.n,
        atk: [1, 2, 3].map(n => scene.motion['atk' + n]?.key) } };
    } finally {
      Object.assign(scene, { fxAttack, drawMeleeEdge, drawBoomerang });
      BattleInput.axisX = 0;
      BattleInput.attackTap = false;
      game.loop.wake();
    }
  });

  const walkKey = trace.motion.run;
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
  /* 新圖：格序 0..n-1 依位移循環；舊圖：沿用原步態順序 */
  const order = trace.motion.runNew ? Array.from({ length: trace.motion.runN }, (_, i) => i) : seq;
  assert.ok(walkFrames.slice(1).every((frame, index) => frame === order[(order.indexOf(walkFrames[index])+1) % order.length]));
  assert.equal(new Set(walking.map(frame => frame.scale)).size, 1);
  const decelerating = trace.braking.filter(frame => frame.vx > 12);
  assert.ok(decelerating.length > 0);
  assert.ok(decelerating.every(frame => frame.key === walkKey));
  assert.equal(trace.braking.at(-1).key, key);

  const job = key.split('-')[1];
  const { cooldown, stages } = {
    builder: {cooldown:360, stages:[[85,290,105,1.4],[95,310,100,1.55],[105,430,130,2.9]]},
    mechanic: {cooldown:220, stages:[[66,240,64,.95],[68,250,67,1],[90,480,320,2.3]]},
    appraiser: {cooldown:400, stages:[[155,460,360,1.7],[175,500,370,1.9],[255,680,388,3.6]]},
  }[job];
  assert.equal(trace.stages.length, 3);
  assert.equal(trace.strikes.length, 3);
  const stageCancel = { builder: [225, 240], mechanic: [130, 135], appraiser: [310, 340] }[job] || [];
  /* v57：連按時前兩下播到可接段為止（310／340ms 前的 7 格），重擊出招 13 格，後 7 格是喘息 */
  const casterStages = [{ count: 10, shown: 7, release: 4 }, { count: 10, shown: 7, release: 4 }, { count: 20, shown: 13, release: 6 }];
  for (const [index, stage] of trace.stages.entries()) {
    const [startup, duration, span, damage] = stages[index];
    const cancel = stageCancel[index] ?? Math.max(startup + 50, Math.round(duration * 0.62), Math.round(cooldown * 0.62));
    assert.equal(stage.end, stage.start + duration);
    assert.equal(stage.cancel, stage.start + cancel);
    assert.equal(stage.grace, stage.end + 350);
    assert.equal(stage.lock, stage.end + (job === 'builder' ? 50 : 0));
    assert.equal(stage.lastAtk, stage.start);
    assert.equal(stage.hitStart, stage.start + startup);
    assert.equal(stage.hitEnd, job === 'mechanic' && index === 2 ? stage.start + 410 : stage.hitStart + span);
    assert.equal(stage.dmgMul, damage);
    if (index > 0) {
      const previous = trace.stages[index - 1];
      assert.ok(stage.start >= previous.cancel && stage.start < previous.cancel + 17);
    }

    assert.ok(stage.frames.every(frame => frame.key === (trace.motion.atk[index] || key + '-attack2-sheet')), JSON.stringify([trace.motion, stage.frames.map(f => f.key)]));
    const shown = frameChanges(stage.frames.map(frame => Number(frame.frame)));
    if (job === 'appraiser') {
      assert.equal(stage.isNew, true);
      const expected = casterStages[index];
      assert.equal(stage.n, expected.count);
      assert.deepEqual(shown, Array.from({ length: expected.shown }, (_, frame) => frame));
    } else if (job === 'builder' && stage.isNew) {
      const expected = [6, 7, 8][index];
      assert.equal(stage.n, [7, 7, 8][index]);
      // 排隊接段時只覆蓋單獨出招才播放的起身格。
      assert.deepEqual(shown, Array.from({ length: expected }, (_, frame) => frame));
    } else {
      // 盜賊依動作資料逐格走過，取消窗允許提早接續下一段。
      if (stage.isNew && stage.order) {
        /* v74 盜賊：播放順序重排過（身體不忽高忽低），畫面要照這份順序走，取樣漏掉快格可以，倒退或跳出順序不行 */
        const plan = frameChanges(stage.order); let at = -1;
        assert.ok(shown[0] === plan[0] && shown.every(frame => (at = plan.indexOf(frame, at + 1)) >= 0) && (index < 2 || at >= plan.length - 2), JSON.stringify([shown, plan]));
      } else if (stage.isNew) {
        /* 新圖：格序依時間單調前進（60Hz 取樣可能跳過 25ms 的快格），從第 0 格開始、走到最後兩格內 */
        assert.ok(shown[0] === 0 && shown.every((frame, i) => i === 0 || frame > shown[i - 1]) && (job === 'mechanic' && index < 2 || shown.at(-1) >= stage.n - 2), JSON.stringify(shown)); /* 盜賊前兩段 140／145ms 就可接下一段 */
      } else {
        const map = stage.map;
        assert.ok(shown.length >= map.length - 1 && shown.every((frame, i) => frame === map[i]), JSON.stringify([shown, map]));
        assert.ok(!shown.includes(5) || key.includes('mechanic'), '戰士攻擊不得出現雙錘壞格');
      }
    }
    const strike = trace.strikes[index];
    assert.ok(strike.time >= stage.hitStart && strike.time < stage.hitStart + 17 + (job === 'mechanic' && index === 2 ? 0 : 0), JSON.stringify([strike, stage.hitStart]));
    if (job === 'appraiser') assert.equal(Number(strike.frame), casterStages[index].release);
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
    battleScene.heroVisual.frame.name === 2, await page.evaluate(() => battleScene.motion.run.key));
  groundedAt(walk);
  assert.ok(walk.x > idle.x);
  if (key === 'hero-mechanic-m' && !(await page.evaluate(() => battleScene.motion.run.isNew))) assert.ok(Math.abs(walk.originY - 405) < .001);
  await page.keyboard.up('ArrowRight');

  await page.keyboard.down('ArrowLeft');
  const flipped = await until(page, () => battleScene.heroVisual.flipX);
  assert.ok(flipped.flip);
  await page.keyboard.up('ArrowLeft');
  await until(page, key => battleScene.heroVisual.texture.key === key, key);

  await checkWalkAndCombo(page, key);
  await until(page, key => battleScene.heroVisual.texture.key === key, key);
  /* v60 鑑定師用新的 10 格跳躍圖：頂點是第 3／4 格、蹲落是第 9 格，以腰為軸抬升 85 */
  const mage = key.includes('appraiser');
  const jumpPose = await watch(page,
    [([key, frames]) => battleScene.heroVisual.texture.key === key && frames.includes(battleScene.heroVisual.frame.name), [key + '-jump-sheet', mage ? [3, 4] : [3]]],
    [([key, frame]) => battleScene.heroVisual.texture.key === key && battleScene.heroVisual.frame.name === frame, [key + '-jump-sheet', mage ? 9 : 5]]);
  await page.keyboard.down('Space');
  const jumping = await jumpPose(0);
  bodyIs(jumping);
  assert.ok(jumping.y < 410);
  assert.ok(Math.abs(jumping.y - jumping.artY - (mage ? 85 : 9)) < 0.1, `${jumping.y - jumping.artY}`);
  await page.keyboard.up('Space');
  const land = await jumpPose(1);
  groundedAt(land);
  await until(page, key => battleScene.heroVisual.texture.key === key, key);

  await page.evaluate(() => clearOfDoors());
  await until(page, () => !battleScene.nearDoor && battleScene.time.now - battleScene.lastAtk >= battleScene.weapon().cd);
  const attackPose = await watch(page, [key => battleScene.heroVisual.texture.key === key &&
    !battleScene.heroVisual.anims.isPlaying, await page.evaluate(() => battleScene.motion.atk1?.key || battleScene.heroAttack2Sheet)]);
  await page.keyboard.press('z');
  const attack = await attackPose(0);
  groundedAt(attack);
  const hurtPose = await watch(page, [key => battleScene.heroVisual.texture.key === key, key + '-hurt-sheet']);
  await page.evaluate(() => battleScene.hurtHero(5, battleScene.hero.x + 28));
  const injured = await hurtPose(0);
  bodyIs(injured);
  const recovered = await until(page, key => battleScene.heroVisual.texture.key === key &&
    battleScene.hero.body.blocked.down, key);
  groundedAt(recovered);
  assert.equal(recovered.rate, 1);
}

async function checkForms(page, fallback) {
  await page.evaluate(() => {
    for (const key of ['wolf', 'bat', 'mist']) grantAbility(key, 'test');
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
  /* 用東翼真的石台（x1040～1345）。以前借用舊長廊的高台座標，早就在房間外面，主角會被送到隔壁房，時過時不過 */
  const top = 256;
  await page.evaluate(() => Zones.enter('trunk-east', 'from-hall'));
  await until(page, () => battleScene?.quest?.key === 'trunk-east' && battleScene.hero?.body?.blocked.down && battleScene.heroVisual?.texture.key === battleScene.cfg.sheet);
  await page.evaluate(top => {
    S.transformMode = 'auto';
    const s = battleScene;
    s.hero.setPosition(1225, top);
    s.hero.setVelocity(0, 0);
    s.face = -1;
    s.syncHeroBody();
  }, top);
  await until(page, () => battleScene.hero.body.blocked.down && battleScene.hero.y < 300 &&
    battleScene.time.now > battleScene.transformCdUntilByForm['狼'] &&
    battleScene.time.now - battleScene.lastTransformAt >= 180);
  const autoPose = await watch(page, [() => battleScene.form === '狼'],
    [() => battleScene.form === '人' && battleScene.heroVisual.texture.key === battleScene.heroJumpSheet]);
  await page.keyboard.press('1');
  const wolf = await autoPose(0);
  bodyIs(wolf, 64, 44);
  assert.equal(wolf.y, top, JSON.stringify([wolf, await scene(page)]));
  const landing = await autoPose(1);
  bodyIs(landing);
  assert.ok(landing.y < top + 30, JSON.stringify(landing));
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
        /\/assets\/(?:hd(?:12|20|23|42|44|45|49|50|51|55|65|922)\/hero-|hd9[46]\/hero\/hero-|hd(?:12|23|53|96\/hero)\/(?:form-)?(?:wolf|bat|mist))[^?]*\.webp$/,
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
    const attackPose = await watch(fallback, [key => battleScene.heroVisual.anims.currentAnim?.key === key, key + '-attack']);
    await fallback.keyboard.press('z');
    const attack = await attackPose(0);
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
