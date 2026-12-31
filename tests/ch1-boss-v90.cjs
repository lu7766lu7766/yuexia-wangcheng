const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, job, { mobile = false, giant = false, throughDoor = false, hook = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block'
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => {
    if (/Service worker is disabled because the context is sandboxed/i.test(error.message || '')) return;
    errors.push(error.message);
  });
  page.on('dialog', dialog => dialog.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)));
    return fs.existsSync(file) && fs.statSync(file).isFile() ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; pickJob(job); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && !enteringExplore);
  await page.evaluate(({ giant, throughDoor, hook }) => {
    Gates.entered.add(S.cls + '/ch1-boss');
    if (giant) {
      if (!Castle.zone('ch1-giant')) Castle.registerZone('ch1-giant', { chapter: 'ch1', solved: ['giant-guard'] });
      zoneWorld('ch1-giant').solved.push('giant-guard');
    }
    if (hook) window.ch1NamelessWon = ({ room, letterLine }) => {
      window.chapterWin = { room: room.key, letterLine, cleared: room.cleared, calls: (window.chapterWin?.calls || 0) + 1 };
    };
    Zones.enter(throughDoor ? 'ch1-ante' : 'ch1-boss', throughDoor ? 'to-boss' : 'from-ante');
  }, { giant, throughDoor, hook });
  if (throughDoor) {
    await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-ante' && battleScene.hero.body.blocked.down);
    await page.evaluate(() => { const s = battleScene; s.hero.body.reset(940, GROUND_Y); s.syncHeroBody(); });
    await page.keyboard.press('ArrowUp');
  }
  await page.waitForFunction(() => battleScene?.quest instanceof NamelessBoss && battleScene.hero.body.blocked.down);
  return page;
}

async function challenge(page) {
  await page.evaluate(() => battleScene.hero.body.reset(battleScene.quest.center - 103, GROUND_Y));
  await page.keyboard.press('ArrowUp');
  await page.locator('.q-pick-opts button').first().waitFor();
}

async function answer(page, correct = true) {
  const index = await page.evaluate(correct => (QuestUi.quizDeal[0].ansIndex + Number(!correct)) % 3, correct);
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.locator('.q-pick-opts button').nth(index).click();
  await page.locator('.q-submit').click();
}

async function manualClock(page) {
  await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene;
    let time = s.time.now;
    const step = (frames, delta = 1000 / 60) => {
      for (let i = 0; i < frames; i++) {
        time = Math.max(time, s.time.now) + delta;
        s.tweens.getDelta = () => delta;
        phaserGame.headlessStep(time, delta);
      }
    };
    const put = (x, y = GROUND_Y) => {
      s.hero.body.reset(x, y);
      s.syncHeroBody(); s.hurtUntil = 0; s.lockUntil = 0;
      s.invulnUntil = 0; s.clearHitstop();
    };
    window.fightTest = { s, q: s.quest, step, put };
  });
}

for (const job of JOBS) {
  test(job + '：四招站著中，靠退開、一般跳或跳過門襲躲開', { timeout: 90000 }, async t => {
    const page = await open(t, job);
    await challenge(page); await answer(page); await manualClock(page);
    const outcome = await page.evaluate(() => {
      const { s, q, step, put } = fightTest;
      const keys = {};
      for (const [move, phase] of [['swipe', 1], ['slam', 1], ['tall-slam', 2], ['doors', 3]]) {
        keys[move] = [];
        for (const how of ['stand', 'dodge']) {
          q.stage = phase; q.hp = 16; q.phase = 'fight'; q.doorSide = 0;
          q.boss.setPosition(585, GROUND_Y + 2);
          put(phase === 3 ? 585 : 474);
          s.hp = s.maxhp; s.drawHud(); s.clearClassActions();
          q.startMove(move);
          const a = q.act, wind = a.wind;
          let jump = false, safeX = null;
          if (how === 'dodge' && move === 'swipe') {
            BattleInput.axisX = -1;
            step(54);
            BattleInput.axisX = 0;
            safeX = s.hero.x;
          }
          while (q.act === a && a.stage !== 'rest' && !s.dead) {
            if (how === 'dodge' && !jump && (move === 'doors' && a.stage === 'act' && a.age > 145 ||
              (move === 'slam' || move === 'tall-slam') && a.stage === 'wind' && a.age > wind - 285)) {
              jump = true; BattleInput.jump = true; BattleInput.jumpTap = true;
            }
            step(1);
            if (s.physics.world.isPaused) s.clearHitstop();
          }
          BattleInput.jump = false;
          keys[move].push({ took: s.maxhp - s.hp, jumped: jump, safeX });
        }
      }
      return keys;
    });
    for (const [move, [stand, dodge]] of Object.entries(outcome)) {
      assert.ok(stand.took > 0, move + ' 站著沒中');
      assert.equal(dodge.took, 0, move + ' 躲避仍受傷 ' + JSON.stringify(dodge));
      assert.ok(dodge.jumped || dodge.safeX < 300, move + ' 躲避時未成功輸入');
    }
    assert.equal(await page.evaluate(() => battleScene.form), '人');
    const attacks = await page.evaluate(() => {
      const { s, q, step, put } = fightTest;
      const strike = (target, phase) => {
        const before = q.hp, aim = target.body.center.x;
        put(aim - (S.job === 'appraiser' ? 105 : 56));
        s.invulnUntil = 1e12; s.face = 1; s.comboStage = -1;
        s.atkPoseUntil = 0; s.lastAtk = -1e12; s.comboRestUntil = 0;
        s.clearAttacks(); step(3);
        BattleInput.attackTap = 1; step(32); s.clearHitstop();
        return [phase, before - q.hp];
      };
      q.phase = 'fight'; q.stage = 1; q.hp = 18;
      q.boss.setPosition(585, GROUND_Y + 2); put(482);
      s.invulnUntil = 1e12; q.startMove('slam');
      q.act.age = q.act.wind - 10; step(2);
      const first = strike(s.boss, 1);
      q.stage = 2; q.startStage(); step(62);
      const second = strike(q.weakTarget, 2);
      q.stage = 3; q.startStage(); q.hang(q.act.to);
      const third = strike(s.boss, 3);
      return [first, second, third];
    });
    assert.deepEqual(attacks, [[1, 3], [2, 1], [3, 3]], '三個階段都可用一般站姿普攻打到');
  });
}

test('三階段答題、固定扣血、疊石、掛名牌、莊重勝利，沒有石巨人也能完成', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', { throughDoor: true, hook: true });
  await challenge(page); await answer(page, false);
  await page.waitForFunction(() => QuestUi.mode === 'card' && performance.now() >= QuestUi.lock);
  const failed = await page.evaluate(() => battleScene.quest.failed[0]);
  await page.getByRole('button', { name: '再試一題' }).click();
  assert.notEqual(await page.evaluate(() => QuestUi.quizDeal[0].id), failed);
  await answer(page); await manualClock(page);
  const stageOne = await page.evaluate(() => {
    const { s, q, step, put } = fightTest;
    const q0 = q.hp; put(q.center - 95);
    q.boss.setPosition(q.center, GROUND_Y + 2); q.startMove('slam');
    const hit = (target = s.boss, opts = {}) => {
      s.hitAttackTargets({ hitSet: new Set(), face: 1, stage: 0, dmgMul: 1, ...opts }, m => m === target);
      s.clearHitstop();
    };
    q.act.age = q.act.wind - 20; step(3);
    s.invulnUntil = 1e9;
    put(q.center - 53); s.invulnUntil = 1e9; s.face = 1; step(3);
    BattleInput.attackTap = 1; step(35); s.clearHitstop();
    const normalAttack = q0 - q.hp;
    const before = q.hp; s.lvMul = 17; s.gear.atk = 13;
    hit(); const gearedAttack = before - q.hp;
    while (q.fighting) hit();
    window.fightTest.hit = hit;
    return { normalAttack, gearedAttack, stage: q.stage, phase: q.phase, helper: q.giantReady };
  });
  assert.deepEqual(stageOne, { normalAttack: 3, gearedAttack: 3, stage: 2, phase: 'quiz', helper: false });
  await answer(page);
  const stageTwo = await page.evaluate(() => {
    const { s, q, step, put, hit } = fightTest;
    step(105);
    const start = q.hp, mark = q.stones.map(o => [o.size, !!o.falling]);
    s.lvMul = 1; s.gear.atk = 1;
    hit(q.weakTarget);
    const legs = start - q.hp;
    for (const item of q.stones) {
      put(item.x, item.y); s.tryEnterDoor();
      if (q.held !== item) return { error: '抱不起石頭', id: item.id };
      const at = q.stackTop;
      put(q.stackX - 60, Math.max(GROUND_Y - 165, at));
      s.attack(1); s.startMagic(1); s.startDash(1); s.transform('狼');
      if (s.cast || s.dash || s.form !== '人' || s.attacks.length) return { error: '抱著石頭還能出招' };
      s.tryEnterDoor();
      if (q.held) return { error: '放不下石頭', id: item.id };
      step(13);
    }
    put(q.stackX, GROUND_Y); step(3);
    BattleInput.jump = true; BattleInput.jumpTap = true; step(47);
    BattleInput.jump = false;
    const reachedStack = Math.abs(s.hero.body.bottom - q.stackTop) < 3 && s.hero.body.blocked.down;
    const first = q.hp; hit(s.boss, { ultimate: true }); const head = first - q.hp;
    while (q.fighting) hit(q.weakTarget);
    return { legs, head, mark, stack: q.stack.length, reachedStack, stage: q.stage };
  });
  assert.deepEqual(stageTwo, { legs: 1, head: 6, mark: [['lg', false], ['md', false], ['sm', false]], stack: 3, reachedStack: true, stage: 3 });
  await answer(page);
  const stageThree = await page.evaluate(() => {
    const { s, q, step, put, hit } = fightTest;
    const first = q.act, correct = q.doors[first.to], incorrect = q.doors[first.from], start = q.hp;
    put(incorrect); s.tryEnterDoor();
    const wrong = q.act.stage;
    BattleInput.axisX = Math.sign(correct - incorrect);
    let walked = 0;
    while (Math.abs(s.hero.x - correct) >= 55 && q.act.stage === 'wind') { step(1); walked++; }
    BattleInput.axisX = 0;
    s.tryEnterDoor();
    const hanging = q.act.stage;
    hit(); hit(); hit();
    step(179); const still = q.act.stage;
    step(3); const returned = q.act.kind;
    while (q.act?.stage !== 'wind') step(1);
    put(q.doors[q.act.to]); s.tryEnterDoor();
    while (q.fighting) hit();
    const result = { wrong, hanging, still, returned, walked, dmg: start - q.hp, saved: q.cleared, won: chapterWin, fall: q.pose };
    step(47);
    return { ...result, pose: q.pose, line: $('questLine')?.textContent, letter: NamelessBoss.letterLine };
  });
  assert.equal(stageThree.wrong, 'wind');
  assert.equal(stageThree.hanging, 'open');
  assert.equal(stageThree.still, 'open');
  assert.equal(stageThree.returned, 'rest');
  assert.ok(stageThree.walked > 100 && stageThree.walked < 225);
  assert.equal(stageThree.dmg, await page.evaluate(() => NAMELESS_HP[2])); assert.deepEqual(stageThree.won, {
    room: 'ch1-boss', letterLine: '我不知道該從哪裡寫起，', cleared: true, calls: 1
  }); assert.equal(stageThree.saved, true);
  assert.equal(stageThree.fall, 'fall'); assert.equal(stageThree.pose, 'name-found');
  assert.equal(stageThree.line, '原來我一直少了開頭。');
  assert.equal(stageThree.letter, '我不知道該從哪裡寫起，');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.getByRole('button', { name: '繼續' }).click();
  await page.getByRole('heading', { name: '拾骨找回了名字' }).waitFor();
});

test('手機：暫停不走秒、低更新率仍躲得過，石巨人每戰擋一次與倒下重來', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', { mobile: true, giant: true });
  await challenge(page); await answer(page); await manualClock(page);
  const detail = await page.evaluate(() => {
    const { s, q, step, put } = fightTest;
    put(q.center - 100);
    q.startMove('slam');
    const a = q.act;
    step(6, 75);
    const before = a.age;
    pauseExplore();
    step(15, 75);
    const paused = a.age;
    resumeExplore();
    step(24, 75);
    const protectedHp = s.hp, giantUsed = !q.giantReady;
    put(q.center - 95);
    q.startMove('slam');
    while (q.act.age < q.act.wind - 270) step(1, 75);
    BattleInput.jump = true; BattleInput.jumpTap = true;
    for (let i = 0; i < 8; i++) step(1, 75);
    BattleInput.jump = false;
    const jumpedHp = s.hp;
    put(q.center - 95); s.hp = 1;
    q.startMove('slam'); step(92);
    const down = s.dead;
    s.clearHitstop(); step(104);
    const lost = q.phase;
    return { before, paused, protectedHp, giantUsed, jumpedHp, down, lost };
  });
  assert.equal(detail.paused, detail.before);
  assert.ok(detail.giantUsed);
  assert.equal(detail.jumpedHp, detail.protectedHp);
  assert.ok(detail.down); assert.equal(detail.lost, 'lost');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.getByRole('button', { name: '重新挑戰' }).click();
  /* 倒下從同一階段重來：不再答題、血回滿、石巨人重新待命 */
  const again = () => page.evaluate(() => { const q = battleScene.quest; return [q.stage, q.phase, q.giantReady, q.hp === NAMELESS_HP[q.stage - 1], battleScene.hp === battleScene.maxhp, !!QuestUi.open]; });
  assert.deepEqual(await again(), [1, 'fight', true, true, true, false]);
  for (const stage of [2, 3]) {
    await page.evaluate(stage => { const q = battleScene.quest; q.stage = stage; q.startStage(); fightTest.step(4, 75); battleScene.hp = 0; q.lost(); }, stage);
    await page.waitForFunction(() => performance.now() >= QuestUi.lock);
    await page.getByRole('button', { name: '重新挑戰' }).click();
    assert.deepEqual(await again(), [stage, 'fight', true, true, true, false], '第 ' + stage + ' 階段');
  }
});
