require('./helpers/corridor.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.join(__dirname, '..');
const captures = process.env.COMBAT_SCREENSHOTS;
async function open(browser, job, gender, mobile, reduced = false, missing = false) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
    return (!missing || !url.pathname.startsWith('/assets/hd-air/')) && fs.existsSync(file)
      ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(() => showSelect());
  await page.evaluate(([job, gender]) => {
    pickJob(job);
    pickGender(gender);
  }, [job, gender]);
  if (job === 'builder' && !missing) {
    assert.match(await page.locator('#jobs .job').first().textContent(), /攻城師/);
    if (captures) await page.locator('#heroPreview img').evaluate(img => img.decode());
    await capture(page, 'builder-' + (mobile ? 'mobile' : 'desktop') + '-selection');
  }
  await page.evaluate(() => { S.tutorialDone = true; startGame(); });
  await page.waitForFunction(() => battleScene?.kbReady && battleScene.hero.body.blocked.down && !enteringExplore);
  if (!missing) await page.waitForFunction(() => !!battleScene?.airAttackArt);
  await page.evaluate(() => {
    const s = battleScene;
    phaserGame.loop.sleep();
    s.hero.setPosition(870, GROUND_Y).setVelocity(0, 0);
    s.syncHeroBody();
    s.cameras.main.resetFX();
    s.cameras.main.centerOn(s.hero.x + 130, 260);
    s.fxShake = () => {};
    const enemies = s.mobs.getChildren();
    for (const mob of enemies) mob.disableBody(true, true);
    s.invulnUntil = Infinity;
    s.mana = 100;
    let now = s.time.now;
    window.stepCombat = (ms = 1000 / 60) => {
      now += ms;
      s.clearHitstop();
      phaserGame.step(now, ms);
    };
    for (let i = 0; i < 20; i++) stepCombat();
  });
  return { page, context, errors };
}

async function controls(page, mobile) {
  const cdp = mobile ? await page.context().newCDPSession(page) : null;
  const selectors = { Space: '#tJump', z: '#tAtk', x: '#tDash', c: '#tMagic' };
  return {
    async down(key) {
      if (!cdp) return page.keyboard.down(key);
      const box = await page.locator(selectors[key]).boundingBox();
      assert.ok(box?.width > 0 && box?.height > 0, selectors[key]);
      const point = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
      return cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    },
    async up(key) {
      if (!cdp) return page.keyboard.up(key);
      return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
  };
}
const step = (page, frames = 1) => page.evaluate(frames => {
  for (let i = 0; i < frames; i++) stepCombat();
}, frames);
async function press(page, input, key) {
  await input.down(key);
  await step(page);
  await input.up(key);
}
async function capture(page, name) {
  if (!captures) return;
  fs.mkdirSync(captures, { recursive: true });
  await page.screenshot({ path: path.join(captures, name + '.png') });
}

test('三職男女跳攻逐幀：站攻分開、武器擲出與收回、落地回到正常姿勢', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic', 'appraiser']) for (const [gender, mobile] of [['男版', false], ['女版', true]]) {
    await t.test(job + ' ' + gender, async () => {
      const { page, context, errors } = await open(browser, job, gender, mobile);
      try {
        const input = await controls(page, mobile);
        const label = job + (mobile ? '-mobile' : '-desktop');
        await press(page, input, 'z');
        assert.equal(await page.evaluate(() => battleScene.comboMotion.key === battleScene.motion.atk1.key), true);
        await step(page, 64);
        await input.down('Space');
        await step(page, 7);
        assert.equal(await page.evaluate(() => !battleScene.hero.body.blocked.down && battleScene.hero.body.velocity.y < 0), true);
        await input.up('Space');
        await press(page, input, 'z');
        const attack = await page.evaluate(() => {
          const s = battleScene;
          const source = s.heroVisual.texture.source[0];
          return { key: s.comboMotion.key, sheet: s.cfg.sheet, weapon: s.weaponKey, y: s.hero.y,
            bytes: source.width * source.height * 4, raw: s.textures.exists(s.comboMotion.key + '-source') };
        });
        assert.equal(attack.key, attack.sheet + '-air-attack');
        assert.ok(attack.y < 440);
        assert.ok(!attack.raw && attack.bytes <= 1.5 * 1024 ** 2);
        await capture(page, label + '-jump-windup');

        // 逐幀取樣 Phaser 實際顯示格、武器位置、命中資料與落地。
        await page.evaluate(() => {
          const s = battleScene, b = s.hero.body, m = s.comboMotion;
          const h = s.attacks.find(h => h.motion === m);
          window.sampleAttack = () => {
            stepCombat();
            return {
              dt: s.time.now - s.comboStageStart, frame: s.heroVisual.frame.name,
              key: s.heroVisual.texture.key, weapon: s.heroWeapon.texture.key,
              held: s.heroWeapon.visible, grounded: b.blocked.down || b.touching.down,
              active: s.time.now >= h.hitStart, impact: h.gust?.at, gust: !!h.gust?.world,
              launched: !!h.launched,
            };
          };
        });
        const seen = await page.evaluate(job => {
          const frames = [];
          for (let i = 0; i < 20; i++) {
            const frame = sampleAttack();
            frames.push(frame);
            if (job === 'builder' ? frame.gust : frame.active) return frames;
          }
          return frames;
        }, job);
        await capture(page, label + '-jump-strike');
        seen.push(...await page.evaluate(() => Array.from({ length: 40 }, () => sampleAttack())));
        const inAir = seen.filter(f => f.key === attack.key && !f.grounded);
        assert.ok(new Set(inAir.map(f => f.frame)).size >= 3, JSON.stringify(seen));
        assert.ok(inAir.every(f => f.held && f.weapon.startsWith(attack.weapon)));
        assert.ok(seen.some(f => f.grounded && f.key !== attack.key));
        if (job === 'builder') {
          const first = seen.find(f => f.gust);
          assert.equal(first.frame, 2);
          assert.ok(first.dt - first.impact < 17);
        }
        if (job === 'appraiser') {
          const first = seen.find(f => f.launched);
          assert.equal(first.frame, 1);
        }
        for (const stage of [1, 2]) {
          await input.down('Space');
          await step(page, 7);
          const trace = await page.evaluate(stage => {
            const s = battleScene, b = s.hero.body, v = s.heroVisual;
            const ground = s.motion['atk' + (stage + 1)], st = s.weapon().stages[stage];
            const face = stage === 1 ? -1 : 1;
            s.startComboStage(stage, face);
            const m = s.comboMotion, bm = s.boomerang;
            const h = s.attacks.find(h => h.motion === m);
            const originalTime = name => s.motionStarts(ground)[ground.events[name]];
            const at = ms => {
              const end = s.comboStageStart + ms;
              while (end - s.time.now > .0001) stepCombat(Math.min(1000 / 120, end - s.time.now));
              return { frame: v.frame.name, held: s.heroWeapon.visible, flipped: v.flipX,
                weapon: s.heroWeapon.texture.key };
            };
            const info = { air: m.isAir, times: s.motionStarts(m), weapon: s.weaponKey };
            if (bm) {
              info.beforeThrow = at(bm.st.release - 1);
              info.throw = at(bm.st.release);
              info.launch = { drawn: !!bm.img?.visible, released: bm.released, key: bm.img?.texture.key };
              const hand = s.boomHand(bm, bm.st.release, { x: b.center.x, foot: b.bottom });
              info.handDistance = Math.hypot(hand.x - bm.start.x, hand.y - bm.start.y);
              window.finishThrow = () => {
                const beforeCatch = at(bm.st.catch - 1);
                const caught = at(bm.st.catch);
                return { beforeCatch, caught, returned: s.boomerang === null };
              };
              info.timing = [bm.st.release, bm.st.catch, originalTime('release'), originalTime('catch')];
            } else if (st.gust) {
              info.before = at(h.gust.at - 1);
              info.beforeContact = !!h.gust.world;
              info.strike = at(h.gust.at);
              info.impact = [h.gust.at, originalTime('impact')];
              info.contact = !!h.gust.world;
            } else if (st.proj) {
              info.before = at(st.startup - 1);
              info.beforeContact = !!h.launched;
              info.strike = at(st.startup);
              info.contact = h.launched;
              const orb = weaponAttackShape(h, h.hitStart);
              const tip = s.motionTip(m, s.motionFrameAt(m, st.startup), b.center.x, b.bottom, face);
              info.tipDistance = Math.hypot(orb.x - tip.x, orb.y - tip.y);
            } else {
              info.before = at(st.startup - 1);
              info.strike = at(st.startup);
            }
            return info;
          }, stage);
          if (trace.throw) {
            await step(page, 3);
            await capture(page, label + '-jump-throw');
            Object.assign(trace, await page.evaluate(() => finishThrow()));
          }
          await capture(page, label + '-jump-stage-' + (stage + 1));
          await input.up('Space');
          await step(page, 52);
          assert.equal(trace.air, true);
          assert.ok(trace.times.every((v, i, a) => !i || v > a[i - 1]));
          if (trace.throw) {
            assert.ok(trace.beforeThrow.held && !trace.throw.held && !trace.beforeCatch.held && trace.caught.held);
            assert.deepEqual([trace.throw.frame, trace.caught.frame], [4, 1]);
            assert.deepEqual(trace.launch, { drawn: true, released: true, key: trace.weapon });
            assert.equal(trace.returned, true);
            assert.ok(trace.handDistance < 2, JSON.stringify(trace));
            assert.deepEqual(trace.timing.slice(0, 2), trace.timing.slice(2));
          } else {
            assert.equal(trace.strike.flipped, stage === 1);
            assert.ok(trace.strike.held && trace.strike.weapon.startsWith(trace.weapon));
            if (job !== 'mechanic') assert.ok(!trace.beforeContact && trace.contact);
            if (job === 'builder') {
              assert.equal(trace.strike.frame, stage === 1 ? 1 : 2);
              assert.ok(Math.abs(trace.impact[0] - trace.impact[1]) < .01);
            }
            if (job === 'appraiser') {
              assert.equal(trace.strike.frame, 1);
              assert.ok(trace.tipDistance < 2, JSON.stringify(trace));
            }
          }
        }
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  }
});

test('瞬殺與爆衝的出招、命中和收勢分開，減少動態也保留交錯斬痕', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const mobile of [false, true]) {
    const { page, context, errors } = await open(browser, 'mechanic', mobile ? '女版' : '男版', mobile, mobile);
    try {
      const input = await controls(page, mobile);
      const label = mobile ? 'mobile-reduced' : 'desktop';
      const start = await page.evaluate(() => {
        const s = battleScene;
        s.face = 1;
        const enemy = s.mobs.getChildren()[0];
        enemy.enableBody(false, 0, 0, true, true);
        enemy.setPosition(s.hero.x + 150, GROUND_Y);
        enemy.body.updateFromGameObject();
        enemy.y += GROUND_Y - enemy.body.bottom;
        enemy.body.updateFromGameObject();
        for (const candle of s.candles) candle.setData('on', false);
        enemy.body.moves = false;
        enemy.setData({ hp: 1000, maxhp: 1000, lockUntil: Infinity });
        const events = [];
        const originalMark = s.fxSlashMark, originalCut = s.fxBlinkCut;
        s.fxSlashMark = function (...args) {
          events.push({ type: 'mark', time: this.time.now, hp: enemy.getData('hp') });
          return originalMark.apply(this, args);
        };
        s.fxBlinkCut = function (...args) {
          events.push({ type: 'cut', time: this.time.now });
          return originalCut.apply(this, args);
        };
        window.blinkTest = { enemy, events };
        return s.hero.x;
      });
      await press(page, input, 'x');
      await step(page, 7);
      const dash = await page.evaluate(() => {
        const s = battleScene;
        return { dash: !!s.dash, pose: s.heroVisual.texture.key, isRun: s.heroVisual.texture.key === s.motion.run.key,
          gfx: s.actionFx.commandBuffer.length, anchored: s.actionFx.x !== 0,
          x: s.hero.x, hp: blinkTest.enemy.getData('hp'), events: blinkTest.events };
      });
      await capture(page, 'assassin-' + label + '-dash');
      assert.ok(dash.dash && dash.isRun && dash.gfx > 0 && dash.anchored && dash.x > start);
      assert.equal(dash.hp, 1000);
      assert.deepEqual(dash.events, []);
      await step(page, 30);
      await page.evaluate(x => {
        battleScene.hero.setPosition(x, GROUND_Y).setVelocity(0, 0);
        battleScene.syncHeroBody();
      }, start);
      await step(page, 2);
      await press(page, input, 'c');
      const startup = await page.evaluate(() => {
        const s = battleScene;
        return { cast: s.cast?.spell.name, pose: s.heroVisual.texture.key,
          frame: s.heroVisual.frame.name, gfx: s.actionFx.commandBuffer.length,
          x: s.hero.x, gfxX: s.actionFx.x, hp: blinkTest.enemy.getData('hp'),
          events: blinkTest.events, reduced: s.fxReduced };
      });
      await capture(page, 'assassin-' + label + '-windup');
      assert.equal(startup.cast, '瞬殺');
      assert.equal(startup.reduced, mobile);
      assert.notEqual(startup.pose, dash.pose);
      assert.ok(startup.gfx > 0 && startup.gfxX === 0 && startup.x === start);
      assert.equal(startup.hp, 1000);
      assert.deepEqual(startup.events, []);
      const hit = await page.evaluate(() => {
        const s = battleScene, cast = s.cast;
        while (!cast.released) stepCombat();
        return { x: s.hero.x, events: blinkTest.events, pose: s.heroVisual.texture.key, frame: s.heroVisual.frame.name,
          hp: blinkTest.enemy.getData('hp'), release: cast.release, time: s.time.now };
      });
      await capture(page, 'assassin-' + label + '-hit');
      assert.ok(hit.x - start > 319 && hit.hp < 1000);
      assert.notEqual(hit.frame, startup.frame);
      assert.deepEqual(hit.events, [
        { type: 'mark', hp: hit.hp, time: hit.time }, { type: 'cut', time: hit.time },
      ]);
      assert.ok(hit.time - hit.release < 17);
      const finish = await page.evaluate(() => {
        const s = battleScene, cast = s.cast;
        while (s.time.now < cast.release + cast.recover * .46) stepCombat();
        return { pose: s.heroVisual.texture.key, frame: s.heroVisual.frame.name, gfx: s.actionFx.commandBuffer.length,
          alpha: s.actionFx.alpha, x: s.hero.x, time: s.time.now };
      });
      await capture(page, 'assassin-' + label + '-recovery');
      assert.notEqual(finish.pose + finish.frame, hit.pose + hit.frame); /* 三連斬拆成三張圖，格號會相同，連同圖名一起比 */
      assert.ok(finish.gfx > 0 && finish.alpha > 0 && finish.x === hit.x);
      await step(page, 30);
      assert.equal(await page.evaluate(() => battleScene.cast), null);
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  }
});

test('跳攻圖載不到時沿用該職的原攻擊圖，空中仍能出手', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await open(browser, 'builder', '女版', false, false, true);
  const input = await controls(page, false);
  await input.down('Space');
  await step(page, 7);
  await input.up('Space');
  await press(page, input, 'z');
  const result = await page.evaluate(() => {
    const s = battleScene;
    return { air: !s.hero.body.blocked.down, motion: s.comboMotion.key,
      groundMotion: s.motion.atk1.key, active: s.attacks.some(h => h.melee), art: s.airAttackArt };
  });
  assert.ok(result.air && result.active);
  assert.equal(result.motion, result.groundMotion);
  assert.equal(result.art, null);
  assert.deepEqual(errors, []);
});

test('跳攻圖延遲抵達暫停中的場景，已開始的攻擊播完，下一次空中出招使用新圖', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page, errors } = await open(browser, 'builder', '女版', false, false, true);
  const input = await controls(page, false);
  let respond;
  const pending = new Promise(resolve => { respond = resolve; });
  t.after(() => respond());
  const asset = '**/assets/hd-air/hero-builder-f-attack.webp';
  await page.route(asset, async route => {
    await pending;
    await route.fulfill({ path: path.join(root, 'assets/hd-air/hero-builder-f-attack.webp') });
  });
  const gotRequest = page.waitForRequest(asset);
  await input.down('Space');
  await step(page, 7);
  await input.up('Space');
  await press(page, input, 'z');
  await gotRequest;
  const old = await page.evaluate(() => {
    const s = battleScene;
    s.sys.pause();
    return { paused: s.scene.isPaused(), art: s.airAttackArt, key: s.comboMotion.key };
  });
  assert.ok(old.paused && !old.art);
  respond();
  await page.waitForFunction(() => !!battleScene.airAttackArt);
  const during = await page.evaluate(() => {
    const s = battleScene;
    return { paused: s.scene.isPaused(), key: s.comboMotion.key,
      registered: s.weaponMap.has(s.airAttackArt.key) };
  });
  assert.deepEqual(during, { paused: true, key: old.key, registered: true });
  await page.evaluate(() => battleScene.sys.resume());
  await step(page, 65);
  await input.down('Space');
  await step(page, 7);
  await input.up('Space');
  await press(page, input, 'z');
  assert.equal(await page.evaluate(() => battleScene.comboMotion.isAir), true);
  assert.deepEqual(errors, []);
});
