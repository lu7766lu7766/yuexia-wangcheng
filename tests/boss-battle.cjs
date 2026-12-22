/* v50 正式 Boss 戰（第一階段原型）與探索介面迴歸。
   角色的每一次選答都走 BattleScene.attack／真實按鍵，不直接呼叫 commit。 */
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

/* 頁面內的小工具：等條件、站位、按一次普攻並等它結算。 */
const installHelpers = page => page.evaluate(() => {
  const frame = () => new Promise(r => requestAnimationFrame(r));
  window.T = {
    frame,
    async until(fn, ms = 20000) {
      const end = performance.now() + ms;
      while (!fn()) {
        if (performance.now() > end) throw new Error('等待逾時：' + fn);
        await frame();
      }
    },
    sleep: ms => new Promise(r => setTimeout(r, ms)),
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
    async breakShield() {
      const s = battleScene, f = s.bossFight;
      let presses = 0;
      s.invulnUntil = Infinity;
      f.clearAttack(); f.attack = { type: 'rest', until: Infinity };
      await this.until(() => Math.abs(s.boss.x - BOSS_ARENA.bossX) < 3);
      while (f.phase === 'break') {
        this.stand(s.boss.x - 105, 1);
        await this.until(() => f.phase !== 'break' || f.grounded() && s.time.now >= s.atkPoseUntil);
        if (f.phase !== 'break') break;
        const before = f.shield;
        s.attack(1); presses++;
        await this.until(() => f.shield < before || s.time.now >= s.comboStageEnd + 500);
        if (presses > 30) throw new Error('打不動護盾，剩 ' + f.shield);
      }
      await this.until(() => f.phase === 'answer');
      return presses;
    },
    /* 跳過破盾，只給需要直接進答題的案例用 */
    async toAnswer() {
      const f = battleScene.bossFight;
      battleScene.invulnUntil = Infinity;
      f.shield = 1; battleScene.damageBoss(50, 1, false);
      await this.until(() => f.phase === 'answer');
    },
    async fill(labels) {
      for (const label of labels) await this.hit(c => c.label === label);
    },
    async confirm() {
      const f = battleScene.bossFight;
      await this.until(() => battleScene.time.now >= f.lockUntil);
      f.confirm();
    }
  };
});

async function start(page, job = 'builder', gender = '男版', { tutorialDone = true, calm = false } = {}) {
  await page.waitForFunction(() => preloadState.done && !enteringExplore);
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
  await page.evaluate(() => showBoss());
  await page.locator('#btnBossBattle').click();
  await page.waitForFunction(() => battleScene.mode === 'boss' && battleScene.bossFight &&
    battleScene.hero.body.blocked.down && battleScene.kbReady && !document.querySelector('#bossUi').hidden);
}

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
    assert.ok(result.presses >= 3, `${job}${gender} 至少三次命中才破盾`);
    assert.ok(result.log.length >= 12 && result.log.every(Boolean), `${job}${gender} 每張卡左右向`);
    assert.equal(result.extra.length, 10);
    assert.ok(result.extra.every(Boolean), `${job}${gender} 送出／重排／追問卡`);
    assert.deepEqual(await formal(page), untouched);
    await page.evaluate(() => quitBossArena());
    await page.waitForFunction(() => battleScene.mode === 'explore' && battleScene.hero.body.blocked.down);
  }
  /* 掉幀：每幀多卡 90ms（約 10fps），六張卡仍各選一次 */
  await start(page, 'mechanic', '男版');
  await enterBoss(page);
  const slow = await page.evaluate(async () => {
    await T.toAnswer();
    battleScene.events.on('update', () => { const end = performance.now() + 90; while (performance.now() < end); });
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
  await page.waitForFunction(() => battleScene.bossFight.phase === 'followup');
  assert.deepEqual(await formal(page), untouched, '排序正確但追問未過，不可扣血');
  const good = await page.evaluate(() => battleScene.bossFight.cards.find(c => c.option.ok).label);
  await press(good, -1);
  await page.waitForFunction(() => battleScene.bossFight.phase === 'done');
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.equal(await page.evaluate(() => completeBossStage(0, '重複')), false);
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.match(await page.locator('#bfText').textContent(), /第二、三階段請用黑板完成/);
  assert.ok(await page.locator('#bfBoard').isVisible() && await page.locator('#bfLeave').isVisible());
  assert.deepEqual(await page.evaluate(() => ({ posX: S.posX, exp: JSON.stringify(S.exp), shards: S.moonShards })), before);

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
  await page.waitForFunction(() => !$('bfConfirm').disabled);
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
    await page.evaluate(() => quitBossArena());
    await page.waitForFunction(() => battleScene.mode === 'explore' && battleScene.hero.body.blocked.down);
  };

  await fresh();
  for (let i = 0; i < 60; i++) { await page.keyboard.down('KeyZ'); await page.waitForTimeout(80); }
  await page.keyboard.up('KeyZ');
  assert.ok(await page.evaluate(() => T.f.picked.length) <= 1, '按住只算一次');
  await assertStuck('按住攻擊');

  await fresh();
  for (const face of [1, -1]) {
    await page.evaluate(face => T.stand(585, face), face);
    for (let i = 0; i < 25; i++) { await page.keyboard.press('KeyZ'); await page.waitForTimeout(150); }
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
      await page.waitForTimeout(120);
      await page.keyboard.up(key);
      await page.waitForTimeout(900);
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
    await page.waitForTimeout(90);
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
    /* 站上浮台就不會被衝撞 */
    await T.until(() => f.attack.type === 'rest');
    await cast('charge');
    s.hero.setPosition(136, 348).setVelocity(0, 0); s.syncHeroBody();
    await T.until(() => f.attack?.stage === 'stun');
    out.platform = s.maxhp - s.hp;
    await T.until(() => f.attack.type === 'rest');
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
  assert.equal(moves.platform, 0);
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
  await page.locator('#bfLeave').click();
  await corridor();
  /* 破盾演出中（700ms 延遲事件）返回黑板 */
  await enterBoss(page);
  await page.evaluate(() => { T.f.shield = 1; battleScene.damageBoss(50, 1, false); returnBossToBoard(); });
  await page.evaluate(() => closeTools());
  await corridor();
  /* 答題中回主選單再繼續 */
  await enterBoss(page);
  await page.evaluate(async () => { await T.toAnswer(); backToTitle(); });
  await page.evaluate(() => continueGame());
  await corridor();
  /* 重創演出中離場（2000ms 延遲事件）：階段已寫入，不重複扣 */
  await enterBoss(page);
  await page.evaluate(async () => {
    await T.toAnswer();
    T.f.enterFollowup();
    await T.hit(c => c.option?.ok);
    quitBossArena();
  });
  await corridor();
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });

  /* 暫停與繼續 */
  await page.evaluate(() => { S.boss = 100; S.bossStages = []; save(); });
  await enterBoss(page);
  await page.locator('#bfPause').click();
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.evaluate(() => resumeExplore()); /* 例如切回分頁：使用者暫停不可被自動解除 */
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.locator('#bfPause').click();
  await page.waitForFunction(() => !battleScene.scene.isPaused());

  /* 戰中切平靜模式：只留黑板，沒有開戰鈕 */
  await page.evaluate(() => toggleCalm());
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
  await page.evaluate(() => { returnBossToBoard(); bossUndoSubmit(); });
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
    }
    await enterBoss(page);
    const check = async name => {
      await page.waitForTimeout(250);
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
  const { page, errors } = await open(t);
  await start(page);
  const faded = () => page.evaluate(() => $('tutorialMsg').classList.contains('hint-faded'));
  assert.equal(await faded(), false);
  await page.waitForTimeout(7000);
  assert.equal(await faded(), true);
  await page.evaluate(() => setMsg('讀題提示'));
  await page.waitForTimeout(7000);
  assert.equal(await faded(), false, '錯誤／教師訊息持續');
  await start(page, 'builder', '男版', { tutorialDone: false });
  await page.waitForTimeout(7000);
  assert.equal(await page.evaluate(() => battleScene.practicing), true);
  assert.equal(await faded(), false);
  assert.deepEqual(errors, []);
});
