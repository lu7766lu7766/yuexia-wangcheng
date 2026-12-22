/* v50 正式 Boss 戰（第一階段原型）與探索介面迴歸。
   角色的每一次選答都走 BattleScene.attack／真實按鍵，不直接呼叫 commit。
   戰場內先讓 Phaser 迴圈休眠、由測試直接推進（headlessStep），不靠真實時間等待，也不受機器快慢影響；
   換場景（開戰、離場、重整）時才叫醒迴圈讓素材載入。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROSTER = ['builder', 'appraiser', 'mechanic'].flatMap(job => ['男版', '女版'].map(gender => [job, gender]));

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, block = [] } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !block.length) errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (block.includes(file)) return route.abort();
    const name = path.join(__dirname, '..', file);
    return fs.existsSync(name) ? route.fulfill({ path: name }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost');
  return { page, errors, context };
}

/* 頁面內的小工具：推進遊戲、等條件、站位、按一次普攻並等它結算。 */
const installHelpers = page => page.evaluate(() => {
  window.T = {
    dt: 1000 / 60, now: 0,
    get paused() { return !phaserGame.loop.running; },
    pause() {
      if (!this.paused) phaserGame.loop.sleep();
      /* 打擊停頓靠真實時間的 setTimeout 解除，手動推進時會一直停著：推進期間關掉。 */
      battleScene.clearHitstop();
      battleScene.fxHitstop = () => {};
      this.now = Math.max(this.now, battleScene.time.now);
    },
    wake() {
      delete battleScene.tweens.getDelta;
      delete battleScene.fxHitstop;
      if (this.paused) phaserGame.loop.wake();
    },
    step(dt = this.dt) {
      const s = battleScene;
      this.now = Math.max(this.now, s.time.now) + dt;
      s.tweens.getDelta = () => dt; /* 補間跟著場景時間走 */
      phaserGame.headlessStep(this.now, dt);
    },
    frame() {
      if (this.paused) { this.step(); return Promise.resolve(); }
      return new Promise(r => requestAnimationFrame(r));
    },
    /* ms 一律是遊戲時間 */
    async until(fn, ms = 20000) {
      const start = this.paused ? this.now : performance.now();
      for (let n = 1; !fn(); n++) {
        if ((this.paused ? this.now : performance.now()) - start > ms) {
          const s = battleScene, b = s.hero.body;
          throw new Error('等待逾時：' + fn + ' ' + JSON.stringify({ phase: s.bossFight?.phase, form: s.form, x: Math.round(s.hero.x),
            bottom: Math.round(b.bottom), dash: !!s.dash, cast: !!s.cast, shield: s.bossFight?.shield, boss: Math.round(s.boss.x),
            seen: s.bossFight && [...s.bossFight.seen], lock: Math.round((s.lockUntil || 0) - s.time.now) }));
        }
        await this.frame();
        if (this.paused && n % 240 === 0) await new Promise(r => setTimeout(r));
      }
    },
    async sleep(ms) {
      if (!this.paused) return new Promise(r => setTimeout(r, ms));
      for (const end = this.now + ms; this.now < end;) this.step();
    },
    get f() { return battleScene.bossFight; },
    stand(x, face = 1) {
      const s = battleScene;
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0);
      s.face = face;
      s.syncHeroBody();
    },
    async idle(card) {
      const s = battleScene;
      await this.frame();
      await this.until(() => s.bossFight.grounded() && !s.dash && !s.cast && !s.dead &&
        s.time.now >= Math.max(s.atkPoseUntil, s.hurtUntil, s.lockUntil || 0) &&
        s.time.now - s.bossFight.lastPickAt > BOSS_RULE.pickGap + 20 && (!card || s.time.now >= card.armedAt));
    },
    /* 站在卡片旁（offset 為相對理想距離的偏差）按一次普攻 */
    async hit(find, face = 1, offset = 0) {
      const s = battleScene, f = s.bossFight, card = f.cards.find(find);
      if (!card) throw new Error('找不到卡片');
      this.stand(card.x - face * (BOSS_RULE.aim + offset), face);
      await this.idle(card);
      s.attack(face);
      if (f.pending !== card) throw new Error('沒有鎖定目標：' + card.label + ' face=' + face + ' offset=' + offset);
      await this.until(() => f.pending !== card);
    },
    /* 只測護盾命中用：讓信使站定不出招（兩招視為已出過） */
    hold() {
      const f = this.f;
      f.clearLetters(); f.clearAttack(); f.attack = { type: 'rest', until: Infinity };
    },
    async breakShield() {
      const s = battleScene, f = s.bossFight;
      let presses = 0;
      s.invulnUntil = Infinity;
      this.hold(); f.seen.add('letter').add('charge');
      await this.until(() => Math.abs(s.boss.x - BOSS_ARENA.bossX) < 3);
      while (f.phase === 'break') {
        this.stand(s.boss.x - 105, 1);
        await this.until(() => f.phase !== 'break' || f.grounded() && s.time.now >= s.atkPoseUntil);
        if (f.phase !== 'break') break;
        const before = f.shield;
        s.attack(1); presses++;
        await this.until(() => f.shield < before || s.time.now >= s.comboStageEnd + 500);
        if (presses > 60) throw new Error('打不動護盾，剩 ' + f.shield);
      }
      await this.until(() => f.phase === 'answer');
      return presses;
    },
    shatter() {
      const f = this.f;
      f.seen.add('letter').add('charge');
      f.lastShieldHit = -Infinity; f.shield = 1; battleScene.damageBoss(50, 1, false);
    },
    /* 跳過破盾，只給需要直接進答題的案例用 */
    async toAnswer() {
      battleScene.invulnUntil = Infinity;
      this.shatter();
      await this.until(() => this.f.phase === 'answer');
    },
    async fill(labels) {
      for (const label of labels) await this.hit(c => c.label === label);
    },
    async confirm() {
      const f = this.f;
      await this.until(() => battleScene.time.now >= f.lockUntil);
      f.confirm();
    }
  };
});

async function start(page, job = 'builder', gender = '男版', { tutorialDone = true, calm = false } = {}) {
  await page.waitForFunction(() => preloadState.done && !enteringExplore);
  await page.evaluate(() => window.T && battleScene && T.wake());
  await page.evaluate(async ([job, gender, tutorialDone, calm]) => {
    if (battleScene) backToTitle();
    window.lastHero = battleScene?.hero;
    await showSelect();
    S.tutorialDone = tutorialDone; S.calmMode = calm;
    pickJob(job); pickGender(gender); startGame();
    S.lit = ROOMS.map(r => r.id); save();
  }, [job, gender, tutorialDone, calm]);
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero &&
    battleScene.sys.isActive() && battleScene.hero.body.blocked.down && battleScene.kbReady);
  await installHelpers(page);
}

async function enterBoss(page) {
  await page.evaluate(() => { T.wake(); showBoss(); });
  await page.locator('#btnBossBattle').click();
  await bossReady(page);
}

async function bossReady(page) {
  await page.waitForFunction(() => battleScene.mode === 'boss' && battleScene.bossFight &&
    battleScene.hero.body.blocked.down && battleScene.kbReady && !document.querySelector('#bossUi').hidden);
  await page.evaluate(() => T.pause());
}

/* 離開戰場：叫醒迴圈、執行動作、等長廊站定 */
async function leave(page, action = () => quitBossArena()) {
  await page.evaluate(() => T.wake());
  await page.evaluate(action);
  await page.waitForFunction(() => battleScene.mode === 'explore' && battleScene.sys.isActive() &&
    battleScene.hero.body.blocked.down && battleScene.kbReady);
}

const advance = (page, ms) => page.evaluate(ms => T.sleep(ms), ms);
const phase = (page, name) => page.evaluate(name => T.until(() => T.f.phase === name), name);

const steps = page => page.evaluate(() => window.LessonEngine.BOSS_BANK.order.steps);
const formal = page => page.evaluate(() => ({ boss: S.boss, stages: [...S.bossStages] }));
const untouched = { boss: 100, stages: [] };

test('六角色左右向地面第一段普攻都能選到每張卡，近距與掉幀也一次只選一個', { timeout: 900000 }, async t => {
  const { page, errors } = await open(t);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    await enterBoss(page);
    const result = await page.evaluate(async offsets => {
      const f = T.f, s = battleScene, log = [];
      const presses = await T.breakShield();
      const labels = window.LessonEngine.BOSS_BANK.order.steps;
      for (const offset of offsets) for (const face of [1, -1]) for (const label of labels) {
        f.picked = []; f.syncSteps();
        await T.hit(c => c.label === label, face, offset);
        log.push(f.picked.join() === label && s.comboStage === 0);
      }
      /* 送出／重排／追問卡也要左右向都能鎖定 */
      f.picked = [...labels]; f.syncSteps();
      const extra = [];
      const targets = async () => {
        for (const card of f.cards.filter(c => c.kind !== 'step')) for (const face of [1, -1]) {
          T.stand(card.x - face * BOSS_RULE.aim, face);
          await T.idle(card);
          extra.push(f.targetCard(face) === card);
        }
      };
      await targets();
      f.enterFollowup();
      await targets();
      return { presses, log, extra };
    }, job === 'builder' && gender === '男版' ? [0, -45, 45] : [0]);
    assert.ok(result.presses >= 9, `${job}${gender} 至少九次有效命中才破盾`);
    assert.ok(result.log.length >= 12 && result.log.every(Boolean), `${job}${gender} 每張卡左右向`);
    assert.equal(result.extra.length, 10);
    assert.ok(result.extra.every(Boolean), `${job}${gender} 送出／重排／追問卡`);
    assert.deepEqual(await formal(page), untouched);
    await leave(page);
  }
  /* 掉幀：每步 100ms（10fps），六張卡仍各選一次 */
  await start(page, 'mechanic', '男版');
  await enterBoss(page);
  const slow = await page.evaluate(async () => {
    await T.toAnswer();
    T.dt = 100;
    const out = [];
    for (const label of window.LessonEngine.BOSS_BANK.order.steps) {
      T.f.picked = []; T.f.syncSteps();
      await T.hit(c => c.label === label, -1);
      out.push(T.f.picked.join() === label);
    }
    return out;
  });
  assert.deepEqual(slow, Array(6).fill(true));
  assert.deepEqual(errors, []);
});

test('真實按鍵完整通關第一階段：過追問才扣 30，不動座號 EXP、碎片與長廊座標', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.evaluate(() => { T.stand(1500); });
  await enterBoss(page);
  const before = await page.evaluate(() => ({ posX: S.posX, exp: JSON.stringify(S.exp), shards: S.moonShards }));
  assert.equal(before.posX, 1500);
  await page.evaluate(() => T.breakShield());
  const press = async (find, face = 1) => {
    await page.evaluate(async ([find, face]) => {
      const card = T.f.cards.find(c => c.label === find);
      T.stand(card.x - face * BOSS_RULE.aim, face);
      await T.idle(card);
    }, [find, face]);
    await page.keyboard.press('KeyZ');
    await page.evaluate(() => T.until(() => !T.f.pending));
  };
  for (const label of await steps(page)) await press(label);
  await press('送出');
  await phase(page, 'followup');
  assert.deepEqual(await formal(page), untouched, '排序正確但追問未過，不可扣血');
  const good = await page.evaluate(() => battleScene.bossFight.cards.find(c => c.option.ok).label);
  await press(good, -1);
  await phase(page, 'done');
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.equal(await page.evaluate(() => completeBossStage(0, '重複')), false);
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.match(await page.locator('#bfText').textContent(), /第二、三階段請用黑板完成/);
  assert.ok(await page.locator('#bfBoard').isVisible() && await page.locator('#bfLeave').isVisible());
  assert.deepEqual(await page.evaluate(() => ({ posX: S.posX, exp: JSON.stringify(S.exp), shards: S.moonShards })), before);

  await page.evaluate(() => T.wake());
  await page.locator('#bfBoard').click();
  await page.waitForFunction(() => !$('view-boss').classList.contains('hidden'));
  assert.ok(await page.locator('#bossUi').isHidden());
  /* 再開戰：第一階段已封印，只顯示請用黑板，不再扣血 */
  await page.locator('#btnBossBattle').click();
  await page.waitForFunction(() => battleScene.mode === 'boss' && battleScene.bossFight?.phase === 'board' &&
    !$('bossUi').hidden);
  assert.match(await page.locator('#bfText').textContent(), /請用黑板完成/);
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  await page.locator('#bfLeave').click();
  await page.waitForFunction(() => battleScene.mode === 'explore' && battleScene.hero.body.blocked.down);
  await page.evaluate(() => T.wake());
  assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x) - 1500) < 2);
  assert.deepEqual(errors, []);
});

test('錯答不扣血、指出因果錯誤、閱讀鎖定、換變體與提示；答題期間零傷害', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page, 'appraiser', '女版');
  await enterBoss(page);
  const labels = await steps(page);
  await page.evaluate(() => T.toAnswer());
  const hp = await page.evaluate(() => ({ hp: battleScene.hp, max: battleScene.maxhp, exp: JSON.stringify(S.exp) }));

  /* 零傷害：直接扣、貼著信使站都沒用，場上也沒有彈體 */
  assert.deepEqual(await page.evaluate(async () => {
    const s = battleScene;
    s.invulnUntil = 0;
    s.hurtHero(50, s.hero.x + 1);
    T.stand(s.boss.x);
    await T.sleep(2500);
    return { hp: s.hp, letters: T.f.letters().length, body: s.boss.body.enable };
  }), { hp: hp.hp, letters: 0, body: false });

  const wrongOrder = [labels[0], labels[1], labels[2], labels[4], labels[3], labels[5]];
  await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); }, wrongOrder);
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
  assert.match(await page.locator('#bfFeedback').textContent(), /第 4 格「回傳 HTML」太早了/);
  assert.ok(await page.locator('#bfConfirm').isDisabled(), '1.5 秒閱讀鎖定');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => { T.f.confirm(); return T.f.phase; }), 'wrong');
  assert.deepEqual(await page.evaluate(() => T.f.picked), labels.slice(0, 3), '保留正確前段');
  await page.evaluate(() => T.until(() => !$('bfConfirm').disabled));
  /* 鎖定結束後，攻擊鍵仍不能當確認 */
  for (const key of ['KeyZ', 'KeyJ', 'KeyZ']) await page.keyboard.press(key);
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
  await page.locator('#bfConfirm').click();
  assert.equal(await page.evaluate(() => T.f.phase), 'answer');

  /* 排序連錯兩次：洗牌並展開提示 */
  const layout = () => page.evaluate(() => T.f.cards.filter(c => c.kind === 'step').map(c => c.x).join());
  const firstLayout = await layout();
  await page.evaluate(async rest => { await T.fill(rest); await T.hit(c => c.kind === 'submit'); },
    [labels[4], labels[3], labels[5]]);
  assert.match(await page.locator('#bfHintOut').textContent(), /提示：/);
  await page.evaluate(() => T.confirm());
  assert.notEqual(await layout(), firstLayout);

  await page.evaluate(async rest => { await T.fill(rest); await T.hit(c => c.kind === 'submit'); }, labels.slice(3));
  assert.equal(await page.evaluate(() => T.f.phase), 'followup');
  const seen = [await page.evaluate(() => T.f.question.id)];
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => T.hit(c => c.option && !c.option.ok));
    assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
    if (i >= 1) assert.ok(await page.locator('#bfHintOut').isVisible(), '連錯兩次自動提示');
    await page.evaluate(() => T.confirm());
    seen.push(await page.evaluate(() => T.f.question.id));
  }
  assert.equal(new Set(seen).size, 6, '六組變體都看過才會重複');
  assert.deepEqual(await page.evaluate(() => [...classState(S.cls).bossSeen].sort()), [...seen].sort());
  assert.deepEqual(await formal(page), untouched);
  assert.deepEqual(await page.evaluate(() => ({ hp: battleScene.hp, max: battleScene.maxhp, exp: JSON.stringify(S.exp) })), hp);
  assert.deepEqual(errors, []);
});

test('亂打都不能完成封印：按住、固定打中間、左右掃場、連放魔法、職技回程、攻擊鍵過鎖定', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  await start(page, 'mechanic', '女版');
  /* 任何「站定左右掃場」能打出的順序都不是正解排法 */
  assert.equal(await page.evaluate(() => {
    const banned = new Set(bossSweepOrders(6));
    let bad = 0;
    for (let i = 0; i < 5000; i++) if (banned.has(bossStepLayout(6).join())) bad++;
    return bad;
  }), 0);
  const fresh = async () => {
    await enterBoss(page);
    await page.evaluate(() => T.toAnswer());
  };
  const assertStuck = async name => {
    assert.deepEqual(await formal(page), untouched, name);
    assert.ok(await page.evaluate(() => ['answer', 'wrong'].includes(T.f.phase)), name);
    await leave(page);
  };

  await fresh();
  for (let i = 0; i < 60; i++) { await page.keyboard.down('KeyZ'); await advance(page, 80); }
  await page.keyboard.up('KeyZ');
  assert.ok(await page.evaluate(() => T.f.picked.length) <= 1, '按住只算一次');
  await assertStuck('按住攻擊');

  await fresh();
  for (const face of [1, -1]) {
    await page.evaluate(face => T.stand(585, face), face);
    for (let i = 0; i < 25; i++) { await page.keyboard.press('KeyZ'); await advance(page, 150); }
  }
  assert.ok(await page.evaluate(() => T.f.picked.length) <= 2, '固定打中間');
  await assertStuck('固定打中間');

  for (const [from, to] of [[200, 960], [960, 200], [520, 960]]) {
    await fresh();
    await page.evaluate(async ([from, to]) => {
      const sweep = async (a, b) => {
        const face = Math.sign(b - a);
        for (let x = a; (b - x) * face >= 0 && T.f.phase === 'answer'; x += face * 38) {
          T.stand(x, face);
          await T.idle();
          battleScene.attack(face);
          await T.until(() => !T.f.pending);
        }
      };
      await sweep(from, to);
      await sweep(to, from);
    }, [from, to]);
    await assertStuck(`左右掃場 ${from}→${to}`);
  }

  for (const [job, gender] of [['mechanic', '女版'], ['builder', '女版'], ['appraiser', '男版']]) {
    await start(page, job, gender);
    await fresh();
    for (const x of [230, 420, 640, 830]) for (const key of ['KeyC', 'KeyX']) {
      await page.evaluate(async x => {
        T.stand(x, x > 600 ? -1 : 1);
        await T.idle();
        battleScene.mana = 100; battleScene.magicReadyAt = 0; battleScene.dashReadyAt = 0;
      }, x);
      await page.keyboard.down(key);
      await advance(page, 120);
      await page.keyboard.up(key);
      await advance(page, 900);
    }
    assert.deepEqual(await page.evaluate(() => T.f.picked), [], `${job} 魔法與職技不能選答`);
    await assertStuck(`${job} 魔法／職技`);
  }

  await fresh();
  const labels = await steps(page);
  await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); },
    [...labels].reverse());
  for (let i = 0; i < 30; i++) {
    for (const key of ['KeyZ', 'KeyJ', 'KeyX', 'KeyC', 'Space']) await page.keyboard.press(key);
    await advance(page, 90);
  }
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong', '攻擊類按鍵不能確認');
  await assertStuck('連按過閱讀鎖定');
  assert.deepEqual(errors, []);
});

test('兩招可受傷、信件可打碎回 MP；倒下原地復活且保留進度', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.evaluate(() => completeBossStage(1, '黑板先完成第二階段'));
  await enterBoss(page);

  const moves = await page.evaluate(async () => {
    const s = battleScene, f = T.f, out = {};
    const cast = async type => {
      f.clearLetters(); f.clearAttack(); f.nextAttack = type; f.attack.until = 0;
      s.invulnUntil = 0; s.hp = s.maxhp;
      await T.until(() => f.attack?.type === type);
    };
    await cast('letter');
    T.stand(300);
    await T.until(() => s.hp < s.maxhp);
    out.letter = s.maxhp - s.hp;
    await T.until(() => s.time.now >= s.hurtUntil && f.grounded());
    await cast('charge');
    T.stand(300);
    await T.until(() => s.hp < s.maxhp);
    out.charge = s.maxhp - s.hp;
    /* 左右浮台、角落安全區、輕點小跳都躲得過衝撞 */
    const dodge = async (bossX, heroX, heroY = GROUND_Y) => {
      await T.until(() => f.attack.type === 'rest' && s.time.now >= s.hurtUntil);
      s.boss.x = f.home.x = bossX;
      await cast('charge');
      s.hero.setPosition(heroX, heroY).setVelocity(0, 0); s.syncHeroBody();
      await T.until(() => f.attack?.stage === 'stun');
      const lost = s.maxhp - s.hp;
      return { lost, stop: Math.round(s.boss.x) };
    };
    out.leftLedge = await dodge(880, 220, 348);
    out.rightLedge = await dodge(250, 950, 348);
    out.corner = await dodge(880, 100);
    await T.until(() => f.attack.type === 'rest' && s.time.now >= s.hurtUntil && f.grounded());
    s.boss.x = f.home.x = 880;
    await cast('charge');
    T.stand(520);
    let jumped = false;
    await T.until(() => {
      if (!jumped && f.attack?.stage === 'dash' && s.boss.x - s.hero.x < 250) { jumped = true; BattleInput.jumpTap = true; }
      return f.attack?.stage === 'stun';
    });
    out.tapJump = s.maxhp - s.hp;
    /* 主角那側沒有衝刺距離時改衝另一側 */
    await T.until(() => f.attack.type === 'rest' && s.time.now >= s.hurtUntil && f.grounded());
    s.boss.x = f.home.x = BOSS_ARENA.stopLeft;
    T.stand(150);
    await cast('charge');
    out.flipped = f.attack.dir;
    await T.until(() => f.attack.type === 'rest');
    /* 信件傷害讀 BOSS_RULE */
    BOSS_RULE.letterDamage = 13;
    await cast('letter');
    T.stand(300);
    await T.until(() => s.hp < s.maxhp);
    out.ruleDamage = s.maxhp - s.hp;
    BOSS_RULE.letterDamage = 10;
    await T.until(() => f.attack.type === 'rest' && s.time.now >= s.hurtUntil && f.grounded());
    /* 打碎信件 */
    await cast('letter');
    s.invulnUntil = Infinity; s.mana = 20; T.stand(300);
    await T.until(() => f.letters().length > 0);
    s.damageBoss(1, 1, false);
    f.breakLetter(f.letters()[0]);
    out.mana = Math.floor(s.mana);
    return out;
  });
  assert.equal(moves.letter, 10);
  assert.equal(moves.charge, 18);
  assert.deepEqual(moves.leftLedge, { lost: 0, stop: 250 });
  assert.deepEqual(moves.rightLedge, { lost: 0, stop: 920 });
  assert.deepEqual(moves.corner, { lost: 0, stop: 250 });
  assert.equal(moves.tapJump, 0);
  assert.equal(moves.flipped, 1);
  assert.equal(moves.ruleDamage, 13);
  assert.ok(moves.mana >= 26, '打碎回 6 MP');

  const down = await page.evaluate(async () => {
    const s = battleScene, f = T.f;
    f.clearLetters(); f.clearAttack(); f.attack.until = Infinity;
    await T.until(() => s.time.now >= Math.max(s.hurtUntil, s.atkPoseUntil) && f.grounded());
    T.stand(520);
    const shield = f.shield;
    s.invulnUntil = 0; s.hp = 1;
    s.hurtHero(10, s.hero.x + 10);
    if (!s.dead) throw new Error('沒有倒下');
    await T.until(() => !s.dead);
    return { x: s.hero.x, hp: s.hp === s.maxhp, shield: f.shield === shield, phase: f.phase, mode: s.mode };
  });
  assert.ok(down.x > 380 && down.x < 540, '原地附近復活，不回城門：' + down.x);
  assert.deepEqual({ hp: down.hp, shield: down.shield, phase: down.phase, mode: down.mode },
    { hp: true, shield: true, phase: 'break', mode: 'boss' });
  assert.deepEqual(await formal(page), { boss: 70, stages: [1] });
  assert.deepEqual(errors, []);
});

test('離場、返回黑板、回主選單、平靜模式、重整都清掉舊事件；與黑板和教師結算互通', { timeout: 420000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const corridor = async (x = 1500) => {
    await page.waitForFunction(() => battleScene.mode === 'explore' && battleScene.sys.isActive() &&
      battleScene.hero.body.blocked.down && battleScene.kbReady);
    await page.evaluate(() => window.T && T.wake());
    /* 長廊本來就有怪，先開無敵才不會被怪推走 */
    await page.evaluate(() => { battleScene.invulnUntil = Infinity; });
    await page.waitForTimeout(2600); /* 超過所有 Boss 延遲事件 */
    const state = await page.evaluate(() => ({ x: Math.round(battleScene.hero.x), posX: S.posX, fight: battleScene.bossFight,
      letters: battleScene.letters.getChildren().length, mode: battleScene.mode,
      ui: $('bossUi').hidden, css: $('scr-game').className.includes('boss-') }));
    assert.deepEqual(state, { x, posX: x, fight: null, letters: 0, mode: 'explore', ui: true, css: false });
    await installHelpers(page);
  };
  await page.evaluate(() => T.stand(1500));

  /* 信件飛行中離場 */
  await enterBoss(page);
  await page.evaluate(async () => { T.f.nextAttack = 'letter'; T.f.attack.until = 0; await T.until(() => T.f.letters().length > 0); });
  await page.evaluate(() => T.wake());
  await page.locator('#bfLeave').click();
  await corridor();
  /* 破盾演出中（700ms 延遲事件）返回黑板 */
  await enterBoss(page);
  await page.evaluate(() => { T.shatter(); T.wake(); returnBossToBoard(); });
  await page.evaluate(() => closeTools());
  await corridor();
  /* 答題中回主選單再繼續 */
  await enterBoss(page);
  await page.evaluate(async () => { await T.toAnswer(); T.wake(); backToTitle(); });
  await page.evaluate(() => continueGame());
  await corridor();
  /* 重創演出中離場（2000ms 延遲事件）：階段已寫入，不重複扣 */
  await enterBoss(page);
  await page.evaluate(async () => {
    await T.toAnswer();
    T.f.enterFollowup();
    await T.hit(c => c.option?.ok);
    T.wake();
    quitBossArena();
  });
  await corridor();
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });

  /* 暫停與繼續 */
  await page.evaluate(() => { S.boss = 100; S.bossStages = []; save(); });
  await enterBoss(page);
  await page.evaluate(() => T.wake());
  await page.locator('#bfPause').click();
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.evaluate(() => resumeExplore()); /* 例如切回分頁：使用者暫停不可被自動解除 */
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.locator('#bfPause').click();
  await page.waitForFunction(() => !battleScene.scene.isPaused());

  /* 戰中切平靜模式：只留黑板，沒有開戰鈕 */
  await page.evaluate(() => { T.wake(); toggleCalm(); });
  await page.waitForFunction(() => !$('view-boss').classList.contains('hidden') && battleScene.mode === 'explore');
  assert.ok(await page.locator('#btnBossBattle').isHidden());
  assert.equal(await page.evaluate(() => { startBossBattle(); return bossArenaOn; }), false);
  await page.evaluate(() => { toggleCalm(); closeTools(); });
  await corridor();

  /* 重整 */
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { if (!battleScene) continueGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body.blocked.down && battleScene.kbReady);
  await installHelpers(page);
  await corridor();
  assert.deepEqual(await formal(page), untouched);

  /* 跨模式：教師結算 50% → 實戰第一階段 → 復原結算 → 黑板第二、三階段 */
  await page.evaluate(() => { showBoss(); $('submitRate').value = 50; bossSubmit(); });
  assert.equal((await formal(page)).boss, 50);
  await enterBoss(page);
  await page.evaluate(async () => { await T.toAnswer(); T.f.enterFollowup(); await T.hit(c => c.option?.ok); });
  assert.deepEqual(await formal(page), { boss: 20, stages: [0] });
  await page.evaluate(() => { T.wake(); returnBossToBoard(); bossUndoSubmit(); });
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.deepEqual(await page.evaluate(() => [completeBossStage(0, '重複'), completeBossStage(1, '黑板二'),
    completeBossStage(2, '黑板三'), S.boss, S.bossShardGranted, S.moonShards]), [false, true, true, 0, true, 3]);
  assert.ok(await page.locator('#btnBossBattle').isDisabled());
  await page.evaluate(() => closeTools());

  /* 切班：各班進度與已見題分開 */
  const other = await page.evaluate(() => {
    const mine = { boss: S.boss, seen: classState(S.cls).bossSeen.length };
    const cls = S.cls === '101' ? '102' : '101';
    return { mine, other: classState(cls).boss, seen: (classState(cls).bossSeen || []).length };
  });
  assert.deepEqual([other.mine.boss, other.other, other.seen], [0, 100, 0]);
  assert.deepEqual(errors, []);
});

test('獎勵戰不影響正式血量；平靜模式與無 Phaser 只有黑板', { timeout: 240000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.evaluate(() => startBattle('', ''));
  await page.waitForFunction(() => battleScene.mode === 'battle' && battleScene.boss && battleScene.hero.body.blocked.down);
  const bonus = await page.evaluate(async () => {
    const s = battleScene;
    s.invulnUntil = Infinity;
    for (let i = 0; i < 40 && !s.boss.getData('dead'); i++) s.damageBoss(100, 1, false);
    const bossDown = s.bossDown, fight = s.bossFight;
    s.finish('提前返回');
    return { bossDown, fight };
  });
  assert.deepEqual(bonus, { bossDown: true, fight: null });
  assert.deepEqual(await formal(page), untouched);

  await start(page, 'builder', '男版', { calm: true });
  await page.evaluate(() => showBoss());
  assert.ok(await page.locator('#btnBossBattle').isHidden());
  assert.ok(await page.locator('#bossInteractiveHost').isVisible());
  assert.deepEqual(errors, []);

  const bare = await open(t, { block: ['assets/phaser.min.js'] });
  await bare.page.evaluate(() => { S.lit = ROOMS.map(r => r.id); save(); showScreen('scr-game'); showBoss(); });
  assert.ok(await bare.page.locator('#btnBossBattle').isHidden());
  assert.ok(await bare.page.locator('#bossInteractiveHost').isVisible());
});

for (const [width, height, touch] of [[1280, 720, false], [740, 360, true]]) {
  test(`${width}×${height}：進門鈕不蓋門牌；橫幅字級 ≥14px，橫幅與觸控鍵不蓋卡片文字`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page, 'appraiser', '男版');
    for (const x of [1200, 3150]) {
      await page.evaluate(x => T.stand(x), x);
      await page.waitForFunction(x => battleScene.nearDoor?.x === x && !$('doorEntry').hidden &&
        Math.abs(battleScene.cameras.main.midPoint.x - x) < 200, x);
      await page.waitForTimeout(700);
      const hits = await page.evaluate(() => {
        const s = battleScene, cam = s.cameras.main, c = s.game.canvas.getBoundingClientRect();
        const b = $('doorEntry').getBoundingClientRect(), kx = c.width / s.scale.width, ky = c.height / s.scale.height;
        return s.children.list.filter(o => o.type === 'Text' && o.visible && o.text && Math.abs(o.x - s.nearDoor.x) < 160)
          .map(o => { const r = o.getBounds(); return { text: o.text, left: c.left + (r.x - cam.worldView.x) * kx,
            top: c.top + (r.y - cam.worldView.y) * ky, right: c.left + (r.right - cam.worldView.x) * kx,
            bottom: c.top + (r.bottom - cam.worldView.y) * ky }; })
          .map(r => ({ text: r.text, overlap: r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top }));
      });
      assert.ok(hits.length >= 1, '找得到門牌文字');
      assert.deepEqual(hits.filter(h => h.overlap), [], `門 ${x}`);
      /* 長廊提示保持一行，不壓到門牌 */
      assert.ok(await page.evaluate(() => {
        const el = $('tutorialMsg'), line = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.5;
        const cs = getComputedStyle(el);
        return el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) < line * 1.6;
      }), '提示折行');
    }
    await enterBoss(page);
    /* 破盾橫幅：標題、血量、按鈕同一行 */
    assert.ok(await page.evaluate(() => {
      const t = $('bfTitle').getBoundingClientRect(), mid = (t.top + t.bottom) / 2;
      return ['bfPause', 'bfBoard', 'bfLeave'].every(id => {
        const r = $(id).getBoundingClientRect();
        return r.top <= mid && r.bottom >= mid && r.left > $('bfStatus').getBoundingClientRect().right - 1;
      });
    }), '破盾橫幅併成一行');
    assert.ok(await page.evaluate(() => {
      const s = battleScene, k = s.game.canvas.getBoundingClientRect().height / s.scale.height;
      return parseFloat(T.f.capsule.style.fontSize) * k >= 14;
    }), '目標膠囊換算後 ≥14px');
    /* 衝撞停點上的信使身體不被觸控鍵蓋住，看得到反打時機 */
    for (const x of [250, 920]) {
      assert.deepEqual(await page.evaluate(async x => {
        const s = battleScene, f = T.f;
        s.invulnUntil = Infinity;
        f.clearAttack(); f.attack.until = Infinity; s.boss.x = f.home.x = x;
        await T.frame();
        const c = s.game.canvas.getBoundingClientRect(), kx = c.width / s.scale.width, ky = c.height / s.scale.height;
        const b = { left: c.left + (s.boss.x - 30) * kx, right: c.left + (s.boss.x + 30) * kx,
          top: c.top + (s.boss.y - 60) * ky, bottom: c.top + (s.boss.y + 60) * ky };
        return [...document.querySelectorAll('#scr-game .skill, #scr-game .joystick, #joyBase')]
          .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
          .filter(el => { const r = el.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; })
          .map(el => el.id || el.getAttribute('aria-label'));
      }, x), [], '停點 ' + x);
    }
    const check = async name => {
      await advance(page, 250);
      const bad = await page.evaluate(() => {
        const s = battleScene, c = s.game.canvas.getBoundingClientRect();
        const kx = c.width / s.scale.width, ky = c.height / s.scale.height;
        const cross = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
        const texts = T.f.cards.filter(card => card.t.visible).map(card => {
          const r = card.t.getBounds();
          return { label: card.label, left: c.left + r.x * kx, right: c.left + r.right * kx,
            top: c.top + r.y * ky, bottom: c.top + r.bottom * ky, size: parseFloat(card.t.style.fontSize) };
        });
        const controls = [...document.querySelectorAll('#scr-game .skill, #scr-game .joystick, #tJoy, #bossUi, #domHud')].filter(visible);
        const out = [];
        for (const text of texts) {
          if (text.size < 24) out.push(text.label + ' 字太小');
          for (const el of controls) if (cross(text, el.getBoundingClientRect())) out.push(text.label + ' 被 ' + (el.id || el.className) + ' 蓋住');
        }
        for (const el of $('bossUi').querySelectorAll('*')) {
          if (!visible(el) || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          if (parseFloat(getComputedStyle(el).fontSize) < 14) out.push('字級 <14：' + el.id + el.textContent);
        }
        const ui = $('bossUi');
        if (ui.scrollHeight > ui.clientHeight + 1) out.push('橫幅需要捲動');
        return out;
      });
      assert.deepEqual(bad, [], name);
    };
    await check('破盾');
    const labels = await steps(page);
    await page.evaluate(() => T.toAnswer());
    await check('排序');
    await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); }, [...labels].reverse());
    await page.evaluate(() => { T.f.hintLevel = 3; T.f.render(); });
    await check('錯因＋三層提示');
    await page.evaluate(() => T.confirm());
    await page.evaluate(async rest => { await T.fill(rest); }, await page.evaluate(() =>
      window.LessonEngine.BOSS_BANK.order.steps.filter(x => !T.f.picked.includes(x))));
    await check('六格滿');
    await page.evaluate(() => T.hit(c => c.kind === 'submit'));
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => { T.f.hintLevel = 3; T.f.render(); });
      await check('追問 ' + i);
      await page.evaluate(() => T.hit(c => c.option && !c.option.ok));
      await check('追問錯因 ' + i);
      await page.evaluate(() => T.confirm());
    }
    assert.deepEqual(errors, []);
  });
}

test('一般探索提示約 6 秒淡出，練習提示持續', { timeout: 180000 }, async t => {
  const faded = page => page.evaluate(() => $('tutorialMsg').classList.contains('hint-faded'));
  const explore = async () => {
    const { page, errors } = await open(t);
    await start(page);
    assert.equal(await faded(page), false);
    await page.waitForTimeout(7000);
    assert.equal(await faded(page), true);
    await page.evaluate(() => setMsg('讀題提示'));
    await page.waitForTimeout(7000);
    assert.equal(await faded(page), false, '錯誤／教師訊息持續');
    assert.deepEqual(errors, []);
  };
  const practice = async () => {
    const { page, errors } = await open(t);
    await start(page, 'builder', '男版', { tutorialDone: false });
    await page.waitForTimeout(7000);
    assert.equal(await page.evaluate(() => battleScene.practicing), true);
    assert.equal(await faded(page), false);
    assert.deepEqual(errors, []);
  };
  await Promise.all([explore(), practice()]);
});

/* 手動變身、解鎖全部獸印，供破盾瞬間的各種狀態使用 */
const unlockForms = page => page.evaluate(() => {
  S.relicOverride = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; save();
});

test('任何狀態破盾都能答題：狼、蝙蝠、霧、聚氣、舉盾、空中；答題期間不收職技、魔法、變身', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  const clean = () => page.evaluate(() => {
    const s = battleScene;
    return { form: s.form, auto: !!s.autoForm, dash: s.dash, cast: s.cast, attacks: s.attacks.length, phase: T.f.phase };
  });
  const ready = { form: '人', auto: false, dash: null, cast: null, attacks: 0, phase: 'answer' };
  const canPick = async name => {
    assert.deepEqual(await clean(), ready, name);
    const picked = await page.evaluate(async () => {
      const label = window.LessonEngine.BOSS_BANK.order.steps[0];
      await T.hit(c => c.label === label);
      return T.f.picked.join() === label;
    });
    assert.ok(picked, name + ' 能選卡');
    await leave(page);
  };
  const enter = async (job = 'builder') => {
    await start(page, job, '男版');
    await unlockForms(page);
    await enterBoss(page);
    await page.evaluate(() => { battleScene.invulnUntil = Infinity; battleScene.mana = 100; T.hold(); });
  };

  for (const form of ['狼', '蝙蝠', '霧']) {
    await enter();
    await page.evaluate(async form => {
      T.stand(420);
      await T.idle();
      transform(form);
      if (battleScene.form !== form) throw new Error('沒有變身：' + form);
      await T.sleep(200);
      T.shatter();
      await T.until(() => T.f.phase === 'answer');
    }, form);
    await canPick('手動' + form);
  }

  /* 以狼的普攻打掉最後一點護盾 */
  await enter();
  await page.evaluate(async () => {
    const s = battleScene, f = T.f;
    f.seen.add('letter').add('charge'); f.shield = 1;
    await T.until(() => Math.abs(s.boss.x - BOSS_ARENA.bossX) < 3);
    T.stand(s.boss.x - 90);
    await T.idle();
    transform('狼');
    s.attack(1);
    await T.until(() => f.phase === 'answer');
  });
  await canPick('狼攻擊破盾');

  /* 破盾演出 700ms 內才按變身 */
  await enter();
  await page.evaluate(() => { T.stand(420); T.shatter(); });
  for (const key of ['Digit1', 'Digit2', 'Digit3']) await page.keyboard.press(key);
  assert.equal(await page.evaluate(() => T.f.phase + battleScene.form), 'shatter人');
  await phase(page, 'answer');
  await canPick('演出中按變身');

  for (const [job, hold] of [['appraiser', 'charge'], ['builder', 'guard']]) {
    await enter(job);
    await page.evaluate(async () => { T.stand(420); await T.idle(); });
    await page.keyboard.down('KeyX');
    await advance(page, 250);
    assert.equal(await page.evaluate(() => battleScene.dash?.hold), hold);
    await page.evaluate(() => T.shatter());
    await phase(page, 'answer');
    await advance(page, 300);
    assert.deepEqual(await clean(), ready, hold + '：按鍵仍按著也不會再啟動');
    await page.keyboard.up('KeyX');
    await canPick('按住' + hold);
  }

  await enter();
  await page.evaluate(async () => {
    T.stand(420);
    await T.idle();
    BattleInput.jumpTap = true; BattleInput.jump = true;
    await T.sleep(250);
    if (T.f.grounded()) throw new Error('沒有跳起來');
    T.shatter();
    await T.until(() => T.f.phase === 'answer');
    BattleInput.jump = false;
  });
  await canPick('空中');

  /* 答題、錯因、追問期間，鍵盤的職技／魔法／變身全部無效 */
  await enter('appraiser');
  const spam = async name => {
    await page.evaluate(async () => { T.stand(600); await T.idle(); battleScene.mana = 60; });
    const before = await page.evaluate(() => battleScene.mana);
    for (const key of ['Digit1', 'Digit2', 'Digit3', 'KeyX', 'KeyK', 'KeyC', 'KeyL']) {
      await page.keyboard.down(key);
      await advance(page, 60);
      assert.deepEqual(await page.evaluate(() => [battleScene.form, battleScene.dash, battleScene.cast]), ['人', null, null], name + key);
      await page.keyboard.up(key);
    }
    assert.ok(await page.evaluate(() => battleScene.mana) >= before, name + ' 不耗魔');
  };
  await page.evaluate(() => T.toAnswer());
  await spam('答題');
  const labels = await steps(page);
  await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); }, [...labels].reverse());
  await spam('錯因');
  await page.evaluate(() => T.confirm());
  await page.evaluate(() => T.f.enterFollowup());
  await spam('追問');
  assert.deepEqual(errors, []);
});

test('護盾規則與破盾節奏：單次上限、暈眩加成、受擊間隔、兩招出完前不破盾', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(
    ['shield', 'hitCap', 'stunHitCap', 'shieldIcd', 'opening', 'rest', 'stun'].map(k => [k, BOSS_RULE[k]]))),
    { shield: 50, hitCap: 6, stunHitCap: 10, shieldIcd: 380, opening: 800, rest: 900, stun: 700 });
  assert.deepEqual(await page.evaluate(async () => {
    const s = battleScene, f = T.f, out = [];
    s.invulnUntil = Infinity; T.hold();
    const hit = () => { s.damageBoss(50, 1, false); out.push(f.shield); };
    hit(); hit();                                 /* 間隔內第二下不算 */
    await T.sleep(400); hit();
    await T.sleep(400);
    f.attack = { type: 'charge', stage: 'stun', start: s.time.now, dir: -1 }; hit();
    T.hold();
    f.shield = 6;
    await T.sleep(400); hit();                    /* 兩招都沒出過：停在 1 */
    f.seen.add('letter');
    await T.sleep(400); hit();
    out.push(f.phase);
    f.seen.add('charge');
    await T.sleep(400); hit();
    out.push(f.phase);
    return out;
  }), [44, 44, 38, 28, 1, 1, 'break', 0, 'shatter']);
  await leave(page);

  /* 一直貼著打：三職業約 6～8 秒，破盾前投信與衝撞都出現過 */
  for (const job of ['builder', 'appraiser', 'mechanic']) {
    await start(page, job, '女版');
    await enterBoss(page);
    const run = await page.evaluate(async () => {
      const s = battleScene, f = T.f, t0 = s.time.now;
      const reach = { appraiser: 260, builder: 150, mechanic: 110 }[s.cfg.jobKey];
      let lastPress = 0;
      await T.until(() => {
        if (f.phase !== 'break') return true;
        s.hp = s.maxhp;
        const dx = s.boss.x - s.hero.x, face = Math.sign(dx) || 1;
        BattleInput.axisX = Math.abs(dx) > reach ? face : 0;
        if (s.time.now - lastPress > 200 && Math.abs(dx) <= reach + 40) { s.face = face; s.attack(face); lastPress = s.time.now; }
        return false;
      }, 30000);
      BattleInput.axisX = 0;
      return { sec: (s.time.now - t0) / 1000, seen: [...f.seen].sort() };
    });
    assert.deepEqual(run.seen, ['charge', 'letter'], job);
    assert.ok(run.sec >= 5.5 && run.sec <= 9.5, `${job} 破盾 ${run.sec.toFixed(1)} 秒`);
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

test('卡片在主角身後、頭上膠囊標示目標；碎盾清信件、重排換排法、重創浮字、答題站位', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  assert.equal(await page.evaluate(async () => {
    const f = T.f;
    battleScene.invulnUntil = Infinity; f.nextAttack = 'letter'; f.attack.until = 0;
    await T.until(() => f.letters().length > 0);
    T.shatter();
    return f.letters().length;
  }), 0, '碎盾當下信件清掉');
  await phase(page, 'answer');
  await advance(page, 1500);
  assert.ok(Math.abs(await page.evaluate(() => battleScene.boss.x) - 960) < 4);

  const look = () => page.evaluate(() => {
    const f = T.f, s = battleScene;
    return { visible: f.capsule.visible, text: f.capsule.text, x: f.capsule.x, y: f.capsule.y, heroX: s.hero.x,
      cards: f.cards.every(c => c.g.depth < s.heroVisual.depth && c.t.depth < s.heroVisual.depth && c.mark.depth > s.heroVisual.depth),
      boss: f.cards.every(c => s.boss.depth < c.g.depth), top: f.capsule.depth };
  });
  const label = (await steps(page))[1];
  await page.evaluate(async label => {
    const card = T.f.cards.find(c => c.label === label);
    T.stand(card.x - BOSS_RULE.aim);
    await T.idle(card); await T.frame();
  }, label);
  const aimed = await look();
  assert.deepEqual([aimed.visible, aimed.text, aimed.cards, aimed.boss, aimed.top], [true, '打：' + label, true, true, 12.6]);
  assert.ok(await page.evaluate(() => {
    const f = T.f, cap = f.capsule.getBounds();
    return f.cards.every(c => !c.t.visible || !Phaser.Geom.Rectangle.Overlaps(cap, c.t.getBounds())) &&
      f.cards.every(c => !c.mark.visible || !Phaser.Geom.Rectangle.Overlaps(cap, c.mark.getBounds()));
  }), '膠囊不蓋卡片文字與箭頭');
  assert.ok(aimed.y >= 245 && aimed.x >= 120 && aimed.x <= 1050 && Math.abs(aimed.x - aimed.heroX) < 1);
  await page.evaluate(async () => { battleScene.attack(1); await T.frame(); });
  assert.equal((await look()).visible, false, '出手中不顯示');
  await page.evaluate(async () => { await T.until(() => !T.f.pending); T.stand(60, -1); await T.idle(); await T.frame(); });
  assert.equal((await look()).visible, false, '沒有目標不顯示');

  const labels = await steps(page);
  await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); await T.frame(); },
    [...labels].reverse().filter(x => x !== label));
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
  assert.equal((await look()).visible, false, '錯因期間隱藏');

  assert.equal(await page.evaluate(() => {
    const f = T.f, layout = () => f.cards.filter(c => c.kind === 'step').map(c => c.x).join();
    let same = 0;
    for (let i = 0; i < 2000; i++) { const before = layout(); f.reshuffleSteps(); if (layout() === before) same++; }
    return same;
  }), 0, '重排一定和前次不同');

  const heavy = await page.evaluate(async () => {
    await T.confirm();
    T.f.enterFollowup();
    await T.hit(c => c.option?.ok);
    const hit = battleScene.children.list.find(o => o.type === 'Text' && o.text.startsWith('重創'));
    return { x: hit.x, color: hit.style.color, size: parseInt(hit.style.fontSize) };
  });
  assert.ok(heavy.x > 585 && heavy.x < 850, '重創浮字往中間靠：' + heavy.x);
  assert.deepEqual([heavy.color, heavy.size], ['#fff06a', 48]);
  assert.deepEqual(errors, []);
});

test('長廊提示跟著目標換句子', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const tip = setup => page.evaluate(setup => {
    if (setup === 'none') S.lit = [];
    if (setup === 'open') { S.lit = ROOMS.map(r => r.id); S.boss = 100; }
    if (setup === 'sealed') S.boss = 0;
    battleScene.tutMsg();
    return $('tutorialMsg').textContent;
  }, setup);
  assert.match(await tip('none'), /沿長廊往右探索.*進房間答題/);
  const open5 = await tip('open');
  assert.match(open5, /Boss 門口/);
  assert.doesNotMatch(open5, /沿長廊|進房間答題/);
  const sealed = await tip('sealed');
  assert.match(sealed, /封印完成/);
  assert.doesNotMatch(sealed, /沿長廊|進房間答題/);
  assert.deepEqual(errors, []);
});

test('Boss 已見題隨班級存檔與 CSV 往返；舊 CSV 可匯入、未知 id 濾掉', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const seen = () => page.evaluate(() => [...classState(S.cls).bossSeen]);
  assert.deepEqual(await seen(), []);
  assert.deepEqual(await page.evaluate(() => blankClass().bossSeen), []);
  assert.deepEqual(await page.evaluate(() => {
    classState(S.cls).bossSeen = ['p1-dns-fail', 'bogus', 'p1-offline', 'p1-dns-fail'];
    return classState(S.cls).bossSeen;
  }), ['p1-dns-fail', 'p1-offline']);
  await page.evaluate(() => { classState(S.cls).bossSeen = ['p1-dns-fail', 'p1-offline']; S.boss = 70; save(); });
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportCSV())]);
  const csv = fs.readFileSync(await file.path(), 'utf8');
  assert.match(csv, /^Boss已見題,p1-dns-fail\|p1-offline$/m);
  const load = async text => {
    await page.evaluate(() => { classState(S.cls).bossSeen = ['p1-got-html']; S.boss = 100; save(); });
    const [dialog] = await Promise.all([page.waitForEvent('dialog'),
      page.setInputFiles('#csvFile', { name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })]);
    const message = dialog.message();
    await dialog.accept();
    assert.match(message, /已還原/);
    assert.equal(await page.evaluate(() => S.boss), 70);
  };
  await load(csv);
  assert.deepEqual(await seen(), ['p1-dns-fail', 'p1-offline']);
  await load(csv.replace(/^Boss已見題,.*\n/m, ''));
  assert.deepEqual(await seen(), [], '舊 CSV 沒有這列也能匯入');
  await load(csv.replace('p1-dns-fail|p1-offline', 'nope|p1-offline|<b>'));
  assert.deepEqual(await seen(), ['p1-offline']);
  assert.deepEqual(errors, []);
});
