require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v50/v82 正式 Boss 戰與探索介面迴歸。
   v82 改由 #bossUi 點選面板作答、暫停與離場收進右上選單、學生直進戰場（黑板僅限教師版）。
   戰場內先讓 Phaser 迴圈休眠、由測試直接推進（headlessStep），不靠真實時間等待。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const PW = 'Test-pass 99', SALT = '00112233445566778899aabbccddeeff';
const TEACHER_KEY = JSON.stringify({ salt: SALT, rounds: 1000, hash: crypto.pbkdf2Sync('testpass99', Buffer.from(SALT, 'hex'), 1000, 32, 'sha256').toString('hex') });
const teacherSource = fs.readFileSync(path.join(__dirname, '..', 'js/story/teacher.js'), 'utf8');

const ROSTER = ['builder', 'appraiser', 'mechanic'].flatMap(job => ['男版', '女版'].map(gender => [job, gender]));
const browsers = new WeakMap();

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, block = [], rewrite = {} } = {}) {
  if (!browsers.has(t)) {
    const launch = chromium.launch({ channel: 'chrome' });
    browsers.set(t, launch);
    t.after(async () => (await launch).close());
  }
  const browser = await browsers.get(t);
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !block.length) errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') return route.fulfill({ contentType: 'text/csv', body: '' }); /* 關卡開關：沒有設定 */
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (block.includes(file)) return route.abort();
    if (file === 'js/story/teacher.js' && !rewrite[file]) {
      return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: teacherSource.replace(/\/\*KEY\*\/.*?\/\*KEY\*\//, TEACHER_KEY) });
    }
    const name = path.join(__dirname, '..', file);
    if (rewrite[file]) return route.fulfill({ contentType: (file.endsWith('.css') ? 'text/css' : 'text/javascript') + '; charset=utf-8', body: rewrite[file](fs.readFileSync(name, 'utf8')) });
    return fs.existsSync(name) ? route.fulfill({ path: name }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost');
  return { page, errors, context };
}

async function asTeacher(page) {
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async pw => {
    openTeacher();
    document.getElementById('teacherPw').value = pw;
    await teacherLogin({ preventDefault() {} });
    closeTeacher();
  }, PW);
}

/* 頁面內的小工具：推進遊戲、等條件、站位、按一次普攻並等它結算。 */
const installHelpers = page => page.evaluate(() => {
  Story.farewell = (scene, done) => done(); /* 信使倒下的過場與開戰前那句由 story-v95 驗；這裡逐格推進，不等人按 */
  Story.bossIntro = () => {}; if (window.battleScene?.bossFight) battleScene.bossFight.talking = false;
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
    /* 破盾後先出現重點頁：等閱讀鎖定過了按「開始作答」 */
    async begin() {
      const f = this.f;
      await this.until(() => f.phase === 'brief' || f.phase === 'answer');
      if (f.phase === 'brief') { await this.until(() => battleScene.time.now >= f.lockUntil); f.confirm(); }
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
    /* v82：點選 #bossUi 的真實 DOM 按鈕（卡片、選項、送出、重排） */
    async hit(find) {
      const f = battleScene.bossFight, card = f.cards.find(find);
      if (!card) throw new Error('找不到卡片');
      await this.frame();
      if (card.kind === 'submit') {
        const btn = $('bfSubmit');
        if (!btn || btn.hidden) throw new Error('找不到送出鈕');
        btn.click();
      } else if (card.kind === 'reset') {
        const btn = $('bfReset');
        if (!btn || btn.hidden) throw new Error('找不到重排鈕');
        btn.click();
      } else {
        const live = f.cards.filter(c => c.kind === 'option' ? true : c.kind === 'pick' ? true : (c.kind === 'step' && !c.placed)).sort((a, b) => a.x - b.x);
        const idx = live.indexOf(card);
        const btn = $('bfChoices')?.querySelectorAll('button')[idx];
        if (!btn) throw new Error('找不到選項鈕：' + (card.label || card.option?.text));
        btn.click();
      }
      await this.frame();
    },
    /* 會打會閃的玩家（不變身、不二段跳、不用職技與魔法）：咒卷雨走到空隙、赤焰與突進跳開、咒卷照打，其餘靠近揮擊。
       回傳 step()：每一格呼叫一次，按一下該按的鍵。 */
    player() {
      const s = battleScene, f = () => s.bossFight, reach = { appraiser: 260, builder: 150, mechanic: 110 }[s.cfg.jobKey];
      let lastPress = 0, jumpAt = 0;
      const jump = () => { if (f().grounded() && s.time.now - jumpAt > 250) { jumpAt = s.time.now; BattleInput.jumpTap = true; BattleInput.jump = true; } };
      const go = x => { const d = x - s.hero.x; BattleInput.axisX = Math.abs(d) > 8 ? Math.sign(d) : 0; return Math.abs(d) <= 14; };
      const strike = () => {
        const dx = s.boss.x - s.hero.x, face = Math.sign(dx) || 1;
        if (s.time.now - lastPress > 200 && Math.abs(dx) <= reach + 40) { s.face = face; s.attack(face); lastPress = s.time.now; }
      };
      return () => {
        /* 只理會正朝自己飛過來的信；飛走的舊信不擋事 */
        const a = f().attack || {}, dx = s.boss.x - s.hero.x, letter = f().letters().find(l =>
          Math.abs(l.x - s.hero.x) < 240 && Math.sign(s.hero.x - l.x) === Math.sign(l.body.velocity.x));
        const age = s.time.now - a.start;
        if (BattleInput.jump && s.time.now - jumpAt > 220) BattleInput.jump = false;
        BattleInput.axisX = 0;
        if (letter) {
          const ahead = Math.abs(letter.x - s.hero.x);
          if (letter.urgent) { if (ahead <= 130) jump(); return; }
          if (ahead <= 190) { s.face = Math.sign(letter.x - s.hero.x) || 1; if (s.time.now - lastPress > 200) { s.attack(s.face); lastPress = s.time.now; } }
          return;
        }
        if (a.type === 'rain' && a.stage !== 'breath') {
          const half = BOSS_RULE.rainHalf + 23 + 10;
          const safe = f().rainColumns(1 - (a.wave ? 1 - a.parity : a.parity)).filter(x => a.cols.every(c => Math.abs(c - x) >= half));
          const spot = safe.sort((x, y) => Math.abs(x - s.hero.x) - Math.abs(y - s.hero.x))[0];
          if (a.cols.every(c => Math.abs(c - s.hero.x) >= half) || go(spot)) { BattleInput.axisX = 0; strike(); }
          return;
        }
        if ((a.type === 'charge' || a.type === 'rebound') && a.stage !== 'stun') {
          if (a.stage === 'dash') { if (Math.abs(dx) < 250 && Math.sign(-dx) === a.dir) jump(); }
          else if (Math.abs(dx) < 200 && age >= (a.stage === 'turn' ? BOSS_RULE.turnWind : BOSS_RULE.chargeWind) - 170) jump(); /* 貼身：看準蓄力尾聲先跳 */
          return; /* 衝撞預告中不揮擊：收招時間會害自己跳不起來 */
        }
        if (Math.abs(dx) > reach) BattleInput.axisX = Math.sign(dx);
        if (!(a.type === 'letter' && a.stage === 'wind' && age > 350 && Math.abs(dx) < 260)) strike(); /* 快出手了先收手，留著擋或跳 */
      };
    },
    /* 只測護盾命中用：讓信使站定不出招（該看的招式視為已看過） */
    hold() {
      const f = this.f;
      f.clearLetters(); f.clearAttack(); f.attack = { type: 'rest', until: Infinity };
    },
    async breakShield() {
      const s = battleScene, f = s.bossFight;
      let presses = 0;
      s.invulnUntil = Infinity;
      this.hold(); this.sawAll();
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
      await this.begin();
      return presses;
    },
    sawAll() { this.f.seen.add('letter').add('charge').add('rain').add('rebound'); },
    shatter() {
      const f = this.f;
      this.sawAll();
      f.lastShieldHit = -Infinity; f.shield = 1; battleScene.damageBoss(50, 1, false);
    },
    /* 跳過破盾，只給需要直接進答題的案例用 */
    async toAnswer() {
      battleScene.invulnUntil = Infinity;
      this.shatter();
      await this.begin();
    },
    async fill(labels) {
      for (const label of labels) await this.hit(c => c.label === label);
    },
    async confirm() {
      const f = this.f;
      await this.until(() => battleScene.time.now >= f.lockUntil);
      f.confirm();
    },
    /* 第二階段：打目前題目的答案卡、原因卡（預設打對的），再打送出 */
    async diag(answerOk = true, reasonOk = true) {
      await this.hit(c => c.kind === 'pick' && !!c.option.ok === answerOk);
      await this.hit(c => c.kind === 'pick' && !!c.option.ok === reasonOk);
      await this.hit(c => c.kind === 'submit');
    },
    async answer(ok = true) { await this.hit(c => c.kind === 'option' && !!c.option.ok === ok); },
    /* 從目前的作答狀態把這一階段答完，停在階段完成畫面 */
    async solve() {
      const f = this.f, bank = window.LessonEngine.BOSS_BANK;
      if (f.stage === 1) for (let i = 0; i < bank.diagnosis.questions.length; i++) await this.diag();
      else {
        await this.fill(f.stage === 2 ? bank.html.answer : bank.order.steps);
        await this.hit(c => c.kind === 'submit');
      }
      await this.answer();
      await this.until(() => f.phase === 'done');
    }
  };
});

async function start(page, job = 'builder', gender = '男版', { tutorialDone = true } = {}) {
  await page.waitForFunction(() => preloadState.done && !enteringExplore);
  await page.evaluate(() => window.T && battleScene && T.wake());
  await page.evaluate(async ([job, gender, tutorialDone]) => {
    if (battleScene) backToTitle();
    window.lastHero = battleScene?.hero;
    await showSelect();
    S.tutorialDone = tutorialDone; Intro.due = () => false; /* 開場三鏡頭另由 scene-v82 測 */
    pickJob(job); pickGender(gender); startGame();
    S.lit = ROOMS.map(r => r.id); save();
  }, [job, gender, tutorialDone]);
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero &&
    battleScene.sys.isActive() && battleScene.hero.body.blocked.down && battleScene.kbReady);
  await installHelpers(page);
}

async function enterBoss(page) {
  await page.evaluate(() => { T.wake(); showBoss(); });
  const isTeacher = await page.evaluate(() => Teacher.is());
  if (isTeacher && await page.locator('#btnBossBattle').isVisible().catch(() => false)) {
    await page.locator('#btnBossBattle').click();
  }
  await bossReady(page);
}

async function bossReady(page) {
  /* 戰場要載自己的圖：載入中場景還沒建立；破盾期改看 #bossTop */
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight &&
    battleScene.hero.body.blocked.down && battleScene.kbReady && !document.querySelector('#bossTop').hidden);
  await page.evaluate(() => T.pause());
}

/* 離開戰場：叫醒迴圈、執行動作、等長廊站定 */
async function leave(page, action = () => quitBossArena()) {
  await page.evaluate(() => T.wake());
  await page.evaluate(action);
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.sys.isActive() &&
    battleScene.hero.body.blocked.down && battleScene.kbReady);
}

const advance = (page, ms) => page.evaluate(ms => T.sleep(ms), ms);
const phase = (page, name) => page.evaluate(name => name === 'answer' ? T.begin() : T.until(() => T.f.phase === name), name);

const steps = page => page.evaluate(() => window.LessonEngine.BOSS_BANK.order.steps);
const formal = page => page.evaluate(() => ({ boss: S.boss, stages: [...S.bossStages] }));
const untouched = { boss: 100, stages: [] };

test('六角色破盾並點選 #bossUi 各卡／選項／送出／重排／追問按鈕，掉幀亦一次只選一個', { timeout: 900000 }, async t => {
  const { page, errors } = await open(t);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    await enterBoss(page);
    const result = await page.evaluate(async () => {
      const f = T.f, log = [];
      const presses = await T.breakShield();
      const labels = window.LessonEngine.BOSS_BANK.order.steps;
      for (const label of labels) {
        f.picked = []; f.syncSteps(); f.shown = null; f.render();
        await T.hit(c => c.label === label);
        log.push(f.picked.join() === label);
      }
      /* 六格排滿後送出／重排鈕存在且可點；追問選項皆可點 */
      f.picked = [...labels]; f.syncSteps(); f.shown = null; f.render();
      const extra = [!$('bfReset').hidden, !$('bfSubmit').hidden];
      await T.hit(c => c.kind === 'reset');
      extra.push(f.picked.length === 0);
      f.enterFollowup();
      extra.push($('bfChoices').querySelectorAll('button').length === 3);
      return { presses, log, extra };
    });
    assert.ok(result.presses >= 7, `${job}${gender} 至少七次有效命中才破盾（第三下重擊扣得多）`);
    assert.ok(result.log.length === 6 && result.log.every(Boolean), `${job}${gender} 每張卡點選`);
    assert.ok(result.extra.every(Boolean), `${job}${gender} 送出／重排／追問鈕`);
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
      T.f.picked = []; T.f.syncSteps(); T.f.shown = null; T.f.render();
      await T.hit(c => c.label === label);
      out.push(T.f.picked.join() === label);
    }
    return out;
  });
  assert.deepEqual(slow, Array(6).fill(true));
  assert.deepEqual(errors, []);
});

test('真實按鍵與點選完整通關第一階段：過追問才扣 30，不動座號 EXP、碎片與長廊座標', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await asTeacher(page);
  await page.evaluate(() => { T.stand(1500); });
  await enterBoss(page);
  const before = await page.evaluate(() => ({ posX: S.posX, exp: JSON.stringify(S.exp), shards: S.moonShards }));
  assert.equal(before.posX, 1500);
  await page.evaluate(() => T.breakShield());
  const press = async label => {
    const idx = await page.evaluate(label => {
      const f = T.f;
      const live = f.cards.filter(c => c.kind === 'option' ? true : c.kind === 'pick' ? true : (c.kind === 'step' && !c.placed)).sort((a, b) => a.x - b.x);
      return live.findIndex(c => c.label === label);
    }, label);
    if (label === '送出') { await page.locator('#bfSubmit').click(); return; }
    assert.ok(idx >= 0, '找不到選項 ' + label);
    await page.locator('#bfChoices button').nth(idx).click();
  };
  for (const label of await steps(page)) await press(label);
  await press('送出');
  await phase(page, 'followup');
  assert.deepEqual(await formal(page), untouched, '排序正確但追問未過，不可扣血');
  const good = await page.evaluate(() => battleScene.bossFight.cards.find(c => c.option.ok).label);
  await press(good);
  await phase(page, 'done');
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.equal(await page.evaluate(() => completeBossStage(0, '重複')), false);
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.match(await page.locator('#bfText').textContent(), /挑戰第二階段/);
  assert.match(await page.locator('#bfConfirm').textContent(), /迎戰第二階段/);
  assert.deepEqual(await page.evaluate(() => ({ posX: S.posX, exp: JSON.stringify(S.exp), shards: S.moonShards })), before);

  /* 暫停／返回黑板／離場改收進右上選單（教師版見返回黑板） */
  await page.evaluate(() => T.wake());
  await page.locator('#btnMenu').click();
  assert.ok(await page.locator('#menuBossBoard').isVisible() && await page.locator('#menuBossLeave').isVisible());
  await page.locator('#menuBossBoard').click();
  await page.waitForFunction(() => !$('view-boss').classList.contains('hidden'));
  assert.ok(await page.locator('#bossUi').isHidden());
  /* 再開戰：第一階段已封印，從第二階段破盾打起，不再扣血 */
  await page.locator('#btnBossBattle').click();
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight?.phase === 'break' &&
    !$('bossTop').hidden);
  assert.equal(await page.evaluate(() => battleScene.bossFight.stage), 1);
  assert.match(await page.locator('#bossToast').textContent(), /第二階段/);
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  await page.locator('#btnMenu').click();
  await page.locator('#menuBossLeave').click();
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero.body.blocked.down);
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

test('亂打都不能完成封印：按住攻擊鍵、連放魔法、職技、固定按同一格、掃場排法與攻擊鍵過鎖定', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  await start(page, 'mechanic', '女版');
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

  /* 按住攻擊鍵不能選答 */
  await fresh();
  for (let i = 0; i < 20; i++) { await page.keyboard.down('KeyZ'); await advance(page, 60); }
  await page.keyboard.up('KeyZ');
  assert.equal(await page.evaluate(() => T.f.picked.length), 0, '按住攻擊鍵不能選答');
  await assertStuck('按住攻擊');

  /* 魔法與職技不能選答 */
  for (const [job, gender] of [['mechanic', '女版'], ['builder', '女版'], ['appraiser', '男版']]) {
    await start(page, job, gender);
    await fresh();
    for (const key of ['KeyC', 'KeyX']) {
      await page.evaluate(() => { battleScene.mana = 100; battleScene.magicReadyAt = 0; battleScene.dashReadyAt = 0; });
      await page.keyboard.down(key); await advance(page, 120); await page.keyboard.up(key); await advance(page, 200);
    }
    assert.deepEqual(await page.evaluate(() => T.f.picked), [], `${job} 魔法與職技不能選答`);
    await assertStuck(`${job} 魔法／職技`);
  }

  /* 固定狂點第一顆選項不能通關 */
  await fresh();
  for (let r = 0; r < 6; r++) {
    for (let i = await page.locator('#bfChoices button').count(); i > 0; i--) await page.locator('#bfChoices button').first().click();
    await page.locator('#bfSubmit').click();
    assert.equal(await page.evaluate(() => T.f.phase), 'wrong', '固定點第一顆無法通關');
    await page.evaluate(() => T.confirm());
  }
  await assertStuck('固定點第一顆');

  /* 攻擊類按鍵不能跳過閱讀鎖定 */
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
    /* 打碎信件（一般信件；站著打不掉的急件另有測試） */
    f.letterCount = 1;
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
  assert.deepEqual(moves.rightLedge, { lost: 0, stop: 880 });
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

test('離場、返回黑板、回主選單、重整都清掉舊事件；與黑板和教師結算互通', { timeout: 420000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await asTeacher(page);
  const corridor = async (x = 1500) => {
    /* 長廊本來就有怪：場景一就緒、人還沒落地就開無敵，忙碌時才不會先被怪推走 */
    await page.waitForFunction(() => {
      if (battleScene?.mode !== 'explore' || !battleScene.sys.isActive() || !battleScene.hero?.body) return false;
      battleScene.invulnUntil = Infinity;
      return battleScene.hero.body.blocked.down && battleScene.kbReady;
    });
    await page.evaluate(() => window.T && T.wake());
    await page.waitForTimeout(2600); /* 超過所有 Boss 延遲事件 */
    const state = await page.evaluate(() => ({ x: Math.round(battleScene.hero.x), posX: S.posX, fight: battleScene.bossFight,
      letters: battleScene.letters.getChildren().length, mode: battleScene.mode,
      ui: $('bossUi').hidden, top: $('bossTop').hidden, css: $('scr-game').className.includes('boss-') }));
    assert.deepEqual(state, { x, posX: x, fight: null, letters: 0, mode: 'explore', ui: true, top: true, css: false });
    await installHelpers(page);
  };
  await page.evaluate(() => T.stand(1500));

  /* 信件飛行中從選單離場 */
  await enterBoss(page);
  await page.evaluate(async () => { T.f.nextAttack = 'letter'; T.f.attack.until = 0; await T.until(() => T.f.letters().length > 0); });
  await page.evaluate(() => T.wake());
  await page.locator('#btnMenu').click();
  await page.locator('#menuBossLeave').click();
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

  /* 暫停與繼續（收在右上選單） */
  await page.evaluate(() => { S.boss = 100; S.bossStages = []; save(); });
  await enterBoss(page);
  await page.evaluate(() => T.wake());
  await page.locator('#btnMenu').click();
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.evaluate(() => resumeExplore()); /* 例如切回分頁：使用者暫停不可被自動解除 */
  assert.ok(await page.evaluate(() => battleScene.scene.isPaused()));
  await page.locator('#menuBossResume').click();
  await page.waitForFunction(() => !battleScene.scene.isPaused());

  /* 暫停過再返回黑板 */
  await page.evaluate(() => { T.wake(); returnBossToBoard(); });
  await page.waitForFunction(() => !$('view-boss').classList.contains('hidden') && battleScene.mode === 'explore');
  await page.evaluate(() => closeTools());
  await corridor();

  /* 重整 */
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { if (!battleScene) continueGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body.blocked.down && battleScene.kbReady);
  await installHelpers(page);
  await asTeacher(page);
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
  await page.evaluate(() => { const real = setMsg; window.said = []; window.setMsg = text => { window.said.push(text); real(text); }; });
  assert.deepEqual(await page.evaluate(() => [completeBossStage(0, '重複'), completeBossStage(1, '黑板二'),
    completeBossStage(2, '黑板三'), S.boss, S.bossShardGranted, S.moonShards]), [false, true, true, 0, true, 3]);
  assert.equal(await page.evaluate(() => window.said.filter(x => x.includes('取得月光碎片 ×3（擊退序章 Boss）')).length), 1,
    '黑板完成的碎片提示維持原樣');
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

test('獎勵戰不影響正式血量；無 Phaser 教師版保留黑板、學生版顯示重載／回長廊', { timeout: 240000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.evaluate(() => startBattle('', ''));
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.boss && battleScene.hero.body.blocked.down);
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
  assert.deepEqual(errors, []);

  const bare = await open(t, { block: ['assets/phaser.min.js'] });
  await bare.page.evaluate(() => { S.lit = ROOMS.map(r => r.id); save(); showScreen('scr-game'); showBoss(); });
  assert.ok(await bare.page.locator('#bossMissingPanel').isVisible(), '學生端無 Phaser 不退回黑板');
  await bare.page.evaluate(() => closeBossMissing());
  await asTeacher(bare.page);
  await bare.page.evaluate(() => showBoss());
  assert.ok(await bare.page.locator('#btnBossBattle').isHidden());
  assert.ok(await bare.page.locator('#bossInteractiveHost').isVisible());
});

for (const [width, height, touch] of [[1280, 720, false], [740, 360, true]]) {
  test(`${width}×${height}：進門鈕不蓋門牌；Boss 頂條與 HUD／選單留間距；答題面板字級 ≥14px 且按鈕 ≥44px`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page, 'appraiser', '男版');
    for (const x of [1200, 3150]) {
      await page.evaluate(x => T.stand(x), x);
      await page.waitForFunction(x => battleScene.nearDoor?.x === x && battleScene.heroMark.im.visible &&
        Math.abs(battleScene.cameras.main.midPoint.x - x) < 200, x);
      await page.waitForTimeout(700);
      const hits = await page.evaluate(() => {
        const s = battleScene, cam = s.cameras.main, c = s.game.canvas.getBoundingClientRect();
        const kx = c.width / s.scale.width, ky = c.height / s.scale.height, m = s.heroMark.im.getBounds();
        const b = { left: c.left + (m.x - cam.worldView.x) * kx, right: c.left + (m.right - cam.worldView.x) * kx,
          top: c.top + (m.y - cam.worldView.y) * ky, bottom: c.top + (m.bottom - cam.worldView.y) * ky };
        return s.children.list.filter(o => o.type === 'Text' && o.visible && o.text && Math.abs(o.x - s.nearDoor.x) < 160)
          .map(o => { const r = o.getBounds(); return { text: o.text, left: c.left + (r.x - cam.worldView.x) * kx,
            top: c.top + (r.y - cam.worldView.y) * ky, right: c.left + (r.right - cam.worldView.x) * kx,
            bottom: c.top + (r.bottom - cam.worldView.y) * ky }; })
          .map(r => ({ text: r.text, overlap: r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top }));
      });
      assert.ok(hits.length >= 1, '找得到門牌文字');
      assert.deepEqual(hits.filter(h => h.overlap), [], `門 ${x}`);
      assert.ok(await page.evaluate(() => {
        const el = $('tutorialMsg'), line = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.5;
        const cs = getComputedStyle(el);
        return el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) < line * 1.6;
      }), '提示折行');
    }
    await enterBoss(page);
    /* Boss 頂條與 HUD／右上選單皆留 ≥12px 間距 */
    const gap = await page.evaluate(() => {
      const h = $('domHud').getBoundingClientRect(), t = $('bossTop').getBoundingClientRect(), m = $('btnMenu').getBoundingClientRect();
      return { leftGap: t.left - h.right, rightGap: m.left - t.right, inside: t.top >= 0 && t.bottom <= innerHeight };
    });
    assert.ok(gap.leftGap >= 12 && gap.rightGap >= 12 && gap.inside, JSON.stringify(gap));
    /* 衝撞停點上的信使身體不被觸控鍵蓋住，看得到反打時機 */
    for (const x of [250, 880]) {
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
        const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
        const ui = $('bossUi'), out = [];
        for (const el of ui.querySelectorAll('*')) {
          if (!visible(el) || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          if (parseFloat(getComputedStyle(el).fontSize) < 14) out.push('字級 <14：' + el.id + el.textContent);
        }
        for (const btn of ui.querySelectorAll('button')) {
          if (!visible(btn)) continue;
          if (btn.getBoundingClientRect().height < 43.5) out.push('按鈕 <44：' + btn.textContent);
        }
        if (ui.scrollHeight > ui.clientHeight + 2) out.push('面板需要捲動 ' + ui.scrollHeight + '>' + ui.clientHeight);
        return out;
      });
      assert.deepEqual(bad, [], name);
    };
    const labels = await steps(page);
    await page.evaluate(() => { setMsg('魔力不足：變身蝙蝠需要 10 魔力（目前 0）。'); return T.toAnswer(); });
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
  await explore();
  await practice();
});

/* 手動變身、解鎖全部獸印，供破盾瞬間的各種狀態使用 */
const unlockForms = page => page.evaluate(() => {
  for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test'); S.transformMode = 'manual'; save();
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
      await T.begin();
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
    await T.begin();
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
    await T.begin();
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
  /* v82 答題期間 Digit1–6 會點對應選項鈕；測完鍵盤職技無效後清空再排錯序驗證錯因 */
  await page.evaluate(() => { T.f.picked = []; T.f.syncSteps(); T.f.shown = null; T.f.render(); });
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
    ['shield', 'hitCap', 'stunHitCap', 'heavyCap', 'shieldIcd', 'opening', 'rest', 'stun'].map(k => [k, BOSS_RULE[k]]))),
    { shield: [60, 80, 100], hitCap: 6, stunHitCap: 10, heavyCap: 5, shieldIcd: 380, opening: 800, rest: 900, stun: 700 });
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
  }), [54, 54, 48, 38, 1, 1, 'break', 0, 'shatter']);
  await leave(page);

  /* 一直貼著打、不閃（第一階段護盾 60）：破盾前投信與衝撞都出現過 */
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
    t.diagnostic(`${job} 破盾 ${run.sec.toFixed(1)} 秒`);
    assert.ok(run.sec >= 6 && run.sec <= 15, `${job} 破盾 ${run.sec.toFixed(1)} 秒`);
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

test('碎盾清信件、答題站位、重排一定換排法、重創浮字位置與大小、答題面板不蓋左上血條', { timeout: 300000 }, async t => {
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

  const hudClear = await page.evaluate(() => {
    const h = $('domHud').getBoundingClientRect(), u = $('bossUi').getBoundingClientRect();
    return u.top >= h.bottom || u.left >= h.right;
  });
  assert.equal(hudClear, true, '答題面板不蓋左上血條');
  assert.equal(await page.evaluate(() => !T.f.capsule), true, 'v82 已移除場景膠囊');

  const labels = await steps(page);
  await page.evaluate(async order => { await T.fill(order); await T.hit(c => c.kind === 'submit'); await T.frame(); },
    [...labels].reverse());
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
  assert.equal(await page.evaluate(() => $('bfChoices').hidden), true, '答錯時收起選項');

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
  assert.match(await tip('none'), /沿長廊往右走.*「！」.*進房間/);
  const open5 = await tip('open');
  assert.match(open5, /Boss 門口/);
  assert.doesNotMatch(open5, /沿長廊|進房間/);
  const sealed = await tip('sealed');
  assert.match(sealed, /封印完成/);
  assert.doesNotMatch(sealed, /沿長廊|進房間/);
  assert.deepEqual(errors, []);
});

test('Boss 已見題隨班級存檔與 CSV 往返；舊 CSV 可匯入、未知 id 濾掉', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t);
  await asTeacher(page);
  await start(page);
  const seen = () => page.evaluate(() => [...classState(S.cls).bossSeen]);
  assert.deepEqual(await seen(), []);
  assert.deepEqual(await page.evaluate(() => blankClass().bossSeen), []);
  assert.deepEqual(await page.evaluate(() => {
    classState(S.cls).bossSeen = ['p1-dns-fail', 'bogus', 'p1-offline', 'p1-dns-fail'];
    return classState(S.cls).bossSeen;
  }), ['p1-dns-fail', 'p1-offline']);
  await page.evaluate(() => { classState(S.cls).bossSeen = ['p1-dns-fail', 'p1-offline']; S.lit = ROOMS.map(r => r.id); S.boss = 70; save(); });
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

/* 固定亂數種子：版面抽樣可重現 */
const seedRandom = (page, seed) => page.evaluate(seed => {
  let a = seed >>> 0;
  Math.random = () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}, seed);

test('多輪掃場＋每次確認（左→右、右→左、來回交替，實際出手，多組種子）：12 輪內過不了排序', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  await start(page, 'mechanic', '女版');
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  for (const seed of [11, 2026, 77]) for (const mode of ['ltr', 'rtl', 'alt']) {
    await seedRandom(page, seed);
    const run = await page.evaluate(async mode => {
      const f = T.f, rounds = [];
      f.enterAnswer();
      for (let r = 0; r < 12 && f.phase === 'answer'; r++) {
        const dir = mode === 'ltr' ? 1 : mode === 'rtl' ? -1 : r % 2 ? -1 : 1;
        const xs = f.cards.filter(c => c.kind === 'step' && !c.placed).map(c => c.x).sort((a, b) => dir * (a - b));
        for (const x of xs) await T.hit(c => c.kind === 'step' && c.x === x, dir);
        await T.hit(c => c.kind === 'submit', dir);
        rounds.push(f.phase + ':' + f.picked.length);
        if (f.phase === 'wrong') await T.confirm();
      }
      return rounds;
    }, mode);
    assert.equal(run.length, 12, `${mode} 種子 ${seed}：${run}`);
    assert.ok(run.every(x => x.startsWith('wrong')), `${mode} 種子 ${seed}：${run}`);
  }
  assert.deepEqual(await formal(page), untouched);
  assert.deepEqual(errors, []);
});

test('固定按法大量種子與追問固定位置：不能靠位置規律通關；讀懂的人一次就過', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  await seedRandom(page, 4242);
  /* 直接呼叫正式的送出與確認，只省掉走位與揮擊 */
  const result = await page.evaluate(() => {
    const f = T.f, order = window.LessonEngine.BOSS_BANK.order.steps, X = BOSS_RULE.stepX;
    const left = () => f.cards.filter(c => c.kind === 'step' && !c.placed).sort((a, b) => a.x - b.x);
    const submit = cards => { f.picked = f.picked.concat(cards.map(c => c.label)); f.syncSteps(); f.submitOrder(); };
    const next = () => { const after = f.after; f.after = f.feedback = null; after(); };
    const run = pick => {
      f.enterAnswer();
      for (let r = 0; r < 12; r++) {
        submit(pick(left(), r));
        if (f.phase === 'followup') return true;
        next();
      }
      return false;
    };
    const by = p => cards => p.map(i => cards.find(c => c.x === X[i])).filter(Boolean);
    const middle = by([2, 3, 1, 4, 0, 5]);
    const turn = (s, d) => {
      const k = s.length >> 1, o = [];
      for (let i = k; i >= 0 && i < s.length; i += d) o.push(s[i]);
      for (let i = k - d; i >= 0 && i < s.length; i -= d) o.push(s[i]);
      return o;
    };
    const strategies = {
      '左→右': s => s, '右→左': s => [...s].reverse(), '交替先左': (s, r) => r % 2 ? [...s].reverse() : s,
      '交替先右': (s, r) => r % 2 ? s : [...s].reverse(), '中間折返掃': (s, r) => turn(s, r % 2 ? 1 : -1),
      '固定中間往外': middle
    };
    const passes = {};
    for (const [name, pick] of Object.entries(strategies)) {
      passes[name] = 0;
      for (let n = 0; n < 400; n++) if (run(pick)) passes[name]++;
    }
    /* 只剩兩張：上一輪的方向不會直接變正解 */
    let sameDirection = 0;
    for (let n = 0; n < 300; n++) {
      f.enterAnswer();
      const byLabel = label => f.cards.find(c => c.label === label);
      const cards = [...order.slice(0, 4), order[5], order[4]].map(byLabel);
      const dir = Math.sign(cards[5].x - cards[4].x);
      submit(cards); next();
      if (f.picked.length !== 4) return { error: '沒有保留前四格' };
      const rest = left().sort((a, b) => dir * (a.x - b.x));
      if (rest[0].label === order[4]) sameDirection++;
    }
    /* 追問一直打同一格：只有第一題剛好放在那格才會中 */
    const firstTry = [0, 0, 0];
    let later = 0;
    for (let spot = 0; spot < 3; spot++) for (let n = 0; n < 200; n++) {
      f.question = null; f.enterFollowup();
      for (let r = 0; r < 12; r++) {
        const card = f.cards.find(c => c.x === BOSS_RULE.optionX[spot]);
        if (card.option.ok) { r ? later++ : firstTry[spot]++; break; }
        f.submitOption(card); next();
      }
    }
    /* 讀懂的人：第一次就過；錯一次則保留前段、照剩下的排完就過 */
    let reader = 0, fixed = 0;
    for (let n = 0; n < 100; n++) {
      f.enterAnswer();
      submit(order.map(label => f.cards.find(c => c.label === label)));
      if (f.phase === 'followup') reader++;
      f.enterAnswer();
      submit([0, 1, 3, 2, 4, 5].map(i => f.cards.find(c => c.label === order[i])));
      next();
      const kept = f.picked.join() === order.slice(0, 2).join();
      submit(order.slice(2).map(label => f.cards.find(c => c.label === label)));
      if (kept && f.phase === 'followup') fixed++;
    }
    return { passes, sameDirection, firstTry, later, reader, fixed };
  });
  assert.equal(result.passes['左→右'], 0, JSON.stringify(result.passes));
  assert.equal(result.passes['右→左'], 0, JSON.stringify(result.passes));
  for (const [name, count] of Object.entries(result.passes)) {
    assert.ok(count <= 12, `${name} 12 輪內通過 ${count}/400（上限 3%）`);
  }
  assert.equal(result.sameDirection, 0);
  assert.equal(result.later, 0, '答錯後正解不回到剛選錯的位置');
  assert.ok(result.firstTry.every(n => n > 40 && n < 95), '第一題各位置約三分之一：' + result.firstTry);
  assert.deepEqual([result.reader, result.fixed], [100, 100]);
  assert.deepEqual(errors, []);
});

test('提示不帶進答題、題幹註明前提、剩餘步驟在 #bfChoices 依序顯示', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t, { viewport: { width: 740, height: 360 }, touch: true });
  await start(page);
  await unlockForms(page);
  await asTeacher(page);
  await enterBoss(page);
  const tip = () => page.evaluate(() => [$('tutorialMsg').textContent, getComputedStyle($('tutorialMsg')).display]);
  await page.evaluate(async () => {
    battleScene.invulnUntil = Infinity; T.hold(); T.stand(420); await T.idle();
    battleScene.mana = 0; transform('蝙蝠');
  });
  await page.evaluate(() => T.toAnswer());
  assert.equal((await tip())[1], 'none', 'Boss 戰隱藏長廊提示條');

  const premise = await page.evaluate(() => window.LessonEngine.BOSS_BANK.premise);
  assert.match(premise, /第一次.*沒快取.*簡化流程/);
  const text = () => page.locator('#bfText').textContent();
  const choices = () => page.evaluate(() => ({
    shown: !$('bfChoices').hidden,
    labels: [...$('bfChoices').querySelectorAll('button')].map(b => b.textContent.replace(/^\d+\.\s*/, '')),
    field: T.f.cards.filter(c => c.kind === 'step' && !c.placed).sort((a, b) => a.x - b.x).map(c => c.label),
    size: parseFloat(getComputedStyle($('bfChoices').querySelector('button') || $('bfText')).fontSize),
  }));
  assert.ok((await text()).startsWith(premise));
  const all = await choices();
  assert.ok(all.shown && all.size >= 14);
  assert.equal(all.field.length, 6);
  assert.deepEqual(all.labels, all.field);
  const labels = await steps(page);
  await page.evaluate(async label => { await T.hit(c => c.label === label); }, labels[0]);
  const five = await choices();
  assert.deepEqual(five.labels, five.field);
  assert.ok(five.field.length === 5 && !five.field.includes(labels[0]));
  await page.evaluate(async rest => { await T.fill(rest); }, labels.slice(1));
  assert.equal((await choices()).shown, false, '六格滿了收起選卡');
  await page.evaluate(async () => { await T.hit(c => c.kind === 'submit'); });
  assert.equal(await page.evaluate(() => T.f.phase), 'followup');
  assert.ok((await text()).startsWith(premise));
  await page.evaluate(() => { T.wake(); returnBossToBoard(); });
  await page.waitForFunction(() => !$('view-boss').classList.contains('hidden'));
  assert.ok((await page.locator('#bossInteractiveHost .ls-q').first().textContent()).startsWith(premise), '黑板題幹也註明');
  assert.deepEqual(errors, []);
});

test('投信一低一高：站著猛按擋不掉貼地急件；跳起來躲或跳起來打；一般信件照舊打得碎', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    await enterBoss(page);
    const run = await page.evaluate(async () => {
      const s = battleScene, f = T.f;
      const throwOne = async (x, urgent, act) => {
        f.clearLetters(); f.clearAttack(); f.nextAttack = 'letter'; f.letterCount = urgent ? 0 : 1; f.attack.until = 0;
        f.warnCounts = { low: 0, letter: 0, charge: 0, stun: 0 }; /* v82 每場只提示前 2 次；測試每球重置以測預警時機 */
        s.invulnUntil = 0; s.hp = s.maxhp; s.hurtUntil = 0; f.shield = f.shieldMax;
        s.boss.x = f.home.x = BOSS_ARENA.bossX;
        T.stand(x);
        await T.until(() => !!f.warn.visible);
        const warn = f.warn.text;
        await T.until(() => f.letters().length > 0);
        f.clearAttack(); f.attack.until = Infinity; /* 只量這一封信，不讓下一招混進傷害 */
        let broke = false;
        const original = f.breakLetter.bind(f);
        f.breakLetter = l => { original(l); if (!l.active) broke = true; };
        const state = {};
        await T.until(() => { const l = f.letters()[0]; if (l) act(l, state); return !l; });
        f.breakLetter = original;
        BattleInput.jump = false;
        const out = { hit: s.hp < s.maxhp, broke, warn };
        await T.until(() => f.grounded() && s.time.now >= Math.max(s.hurtUntil, s.atkPoseUntil) + 400);
        return out;
      };
      const spam = () => { let last = 0; return () => { if (s.time.now - last > 200) { s.attack(1); last = s.time.now; } }; };
      const jump = (l, st) => { if (!st.j && l.x - s.hero.x <= 130) { st.j = s.time.now; BattleInput.jumpTap = true; BattleInput.jump = true; } };
      const out = { stand: [], jump: null, slam: null, plain: null };
      for (const x of [60, 85, 105]) out.stand.push(await throwOne(x, true, spam()));
      out.jump = await throwOne(300, true, jump);
      out.slam = await throwOne(300, true, (l, st) => {
        jump(l, st);
        if (st.j && !st.a && s.time.now - st.j >= 120) { st.a = 1; s.attack(1); }
      });
      /* 第三下之後要喘息，所以看準了再連按，不是從頭亂按 */
      const mash = spam(); out.plain = await throwOne(300, false, l => { if (l.x - s.hero.x <= 190) mash(); });
      return out;
    });
    const name = job + gender;
    for (const r of run.stand) assert.deepEqual([r.hit, r.broke], [true, false], name + ' 站著按擋不掉急件');
    assert.deepEqual([run.jump.hit, run.jump.broke], [false, false], name + ' 跳過急件');
    assert.deepEqual([run.slam.hit, run.slam.broke], [false, true], name + ' 跳起來打碎急件');
    assert.deepEqual([run.plain.hit, run.plain.broke], [false, true], name + ' 一般信件打得碎');
    assert.match(run.jump.warn, /赤焰.*跳起來/);
    assert.match(run.plain.warn, /咒卷/);
    await leave(page);
  }
  /* 角落站樁打到破盾：不再無傷；第一封就是急件，之後一低一高輪流 */
  for (const job of ['builder', 'appraiser', 'mechanic']) {
    await start(page, job, '男版');
    await enterBoss(page);
    const run = await page.evaluate(async () => {
      const s = battleScene, f = T.f, kinds = [], throwLetter = f.throwLetter.bind(f);
      f.throwLetter = (from, ang, urgent) => { kinds.push(!!urgent); throwLetter(from, ang, urgent); };
      let damage = 0, hp = s.hp, last = 0;
      await T.until(() => {
        if (s.hp < hp) damage += hp - s.hp;
        hp = s.hp;
        if (f.phase !== 'break') return true;
        if (Math.abs(s.hero.x - 85) > 20 && s.time.now >= s.hurtUntil && f.grounded()) T.stand(85);
        if (s.time.now - last > 200) { s.face = 1; s.attack(1); last = s.time.now; }
        return false;
      }, 60000);
      return { damage, kinds };
    });
    assert.ok(run.damage > 0, job + ' 角落站樁會受傷');
    assert.deepEqual(run.kinds, run.kinds.map((_, i) => i % 2 === 0), job + ' 一低一高');
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

test('信件銷毀後不留循環 Tween：撞到主角、倒下復活、答題、離場、獎勵戰', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  const tweens = () => page.evaluate(() => battleScene.tweens.getTweens()
    .filter(t => t.targets?.some(x => /^fx-boss-/.test(x?.texture?.key))).length);
  await start(page);
  await enterBoss(page);
  await page.evaluate(async () => {
    const s = battleScene, f = T.f;
    for (let i = 0; i < 4; i++) {
      f.clearLetters(); f.clearAttack(); f.nextAttack = 'letter'; f.attack.until = 0;
      s.invulnUntil = 0; s.hp = i === 3 ? 1 : s.maxhp; s.boss.x = f.home.x = BOSS_ARENA.bossX;
      T.stand(300);
      await T.until(() => f.letters().length > 0);
      await T.until(() => !f.letters().length);
      if (i === 3 && !s.dead) throw new Error('沒有倒下');
      await T.until(() => !s.dead && s.time.now >= s.hurtUntil);
    }
    await T.sleep(100);
  });
  assert.equal(await tweens(), 0, '復活後');
  await page.evaluate(async () => { await T.toAnswer(); await T.sleep(100); });
  assert.equal(await tweens(), 0, '答題中');
  await leave(page);
  assert.equal(await tweens(), 0, '離場後');

  await page.evaluate(() => startBattle('', ''));
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.boss && battleScene.hero.body.blocked.down && battleScene.kbReady);
  await page.evaluate(() => {
    const s = battleScene;
    s.invulnUntil = 0; s.hp = s.maxhp = 9999;
    s.hero.setPosition(s.boss.x - 300, GROUND_Y); s.syncHeroBody();
    s.bossThrow();
  });
  await page.waitForFunction(() => battleScene.letters.getChildren().length > 0);
  await page.evaluate(() => { window.firstLetter = battleScene.letters.getChildren()[0]; });
  await page.waitForFunction(() => !window.firstLetter.active);
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => [battleScene.hp < 9999, battleScene.tweens.getTweensOf(window.firstLetter).length]),
    [true, 0], '獎勵戰');
  assert.deepEqual(errors, []);
});

test('拆出去的分檔少載一支：打開就跳「重新整理」提示；都載到就不跳', { timeout: 120000 }, async t => {
  const all = [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/src="([^"?]+)[^>]*data-part>/g)].map(m => m[1]);
  assert.ok(all.length > 30 && all.includes('js/foes/boss-answer.js'));
  for (const file of ['js/foes/boss-answer.js', 'js/rooms/castle-save.js', null]) {
    const { page } = await open(t, { block: file ? [file] : [] });
    await page.waitForFunction(() => document.readyState === 'complete');
    assert.equal(await page.evaluate(() => !!document.getElementById('updateNotice').open), !!file, String(file));
    await page.close();
  }
});

test('boss.js 或 lesson.js 單檔載入失敗：長廊正常、學生端不退回黑板、教師版黑板照常可用', { timeout: 240000 }, async t => {
  for (const file of ['js/foes/boss.js', 'js/story/lesson.js']) {
    const { page, errors } = await open(t, { block: [file] });
    await page.waitForFunction(() => preloadState.done);
    await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; S.lit = ROOMS.map(r => r.id); save(); startGame(); });
    await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 20000 });
    await page.evaluate(() => { const n = $('updateNotice'); if (n.open) n.close(); battleScene.invulnUntil = Infinity; });
    const x = await page.evaluate(() => battleScene.hero.x);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(x => battleScene.hero.x > x + 60, x);
    await page.keyboard.up('ArrowRight');
    /* 學生端：絕不退回黑板 */
    await page.evaluate(() => showBoss());
    assert.ok(await page.locator('#bossMissingPanel').isVisible(), file + ' 學生端顯示重載／回長廊');
    assert.ok(await page.locator('#view-boss').isHidden(), file + ' 學生端不開黑板');
    await page.evaluate(() => closeBossMissing());
    /* 教師端：黑板照常 */
    await asTeacher(page);
    await page.evaluate(() => showBoss());
    assert.ok(await page.locator('#view-boss').isVisible(), file + ' 黑板開得了');
    assert.ok(await page.locator('#btnBossBattle').isHidden(), file + ' 沒有開戰鈕');
    assert.equal(await page.evaluate(() => { startBossBattle(); return bossArenaOn; }), false);
    if (file === 'js/foes/boss.js') assert.ok(await page.locator('#bossInteractiveHost button').first().isVisible(), '黑板互動照常');
    /* 直接呼叫開戰也只會跳出缺檔提示；從提示回長廊就能繼續走 */
    assert.ok(await page.locator('#bossMissingPanel').isVisible());
    await page.evaluate(() => closeBossMissing());
    await page.waitForFunction(() => !battleScene.scene.isPaused());
    assert.deepEqual(errors, [], file);
  }
});

test('獎勵戰的信朝主角飛過去：左右兩側都追得到，且不受重力下墜', { timeout: 180000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.evaluate(() => startBattle('', ''));
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.boss && battleScene.hero.body.blocked.down && battleScene.kbReady);
  for (const offset of [-320, 160]) {
    await page.evaluate(offset => {
      const s = battleScene;
      s.letters.clear(true, true);
      s.invulnUntil = Infinity;
      s.hero.setPosition(s.boss.x + offset, GROUND_Y); s.syncHeroBody();
      s.bossThrow();
    }, offset);
    await page.waitForFunction(() => battleScene.letters.getChildren().length > 0);
    const run = await page.evaluate(() => {
      const s = battleScene, l = s.letters.getChildren()[0];
      return { vx: l.body.velocity.x, vy: l.body.velocity.y, gravity: l.body.allowGravity,
        dx: s.hero.body.center.x - l.x, dy: s.hero.body.center.y - l.y };
    });
    assert.equal(run.gravity, false);
    assert.ok(Math.abs(Math.hypot(run.vx, run.vy) - 270) < 1, `速度 ${run.vx},${run.vy}`);
    assert.ok(Math.sign(run.vx) === Math.sign(run.dx) && Math.abs(run.vx * run.dy - run.vy * run.dx) < 270 * 40,
      `方向要朝主角 ${JSON.stringify(run)}`);
  }
  assert.deepEqual(errors, []);
});

test('急件前搖 750ms、一般信 650ms；手機點一下跳躍的躲避窗約 0.4 秒', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t, { viewport: { width: 740, height: 360 }, touch: true });
  await start(page);
  await enterBoss(page);
  const run = await page.evaluate(async () => {
    const s = battleScene, f = T.f;
    const reset = async urgent => {
      f.clearLetters(); f.clearAttack(); f.nextAttack = 'letter'; f.letterCount = urgent ? 0 : 1; f.attack.until = 0;
      f.warnCounts = { low: 0, letter: 0, charge: 0, stun: 0 }; /* v82 每場只提示前 2 次；測試每球重置以量前搖 */
      s.invulnUntil = 0; s.hp = s.maxhp; f.shield = f.shieldMax;
      s.boss.x = f.home.x = BOSS_ARENA.bossX;
      T.stand(300);
      await T.until(() => f.grounded() && s.time.now >= Math.max(s.hurtUntil, s.atkPoseUntil) && !BattleInput.jump);
      await T.until(() => !!f.warn.visible);
    };
    const wind = {};
    for (const urgent of [true, false]) {
      await reset(urgent);
      const from = s.time.now;
      await T.until(() => f.letters().length > 0);
      wind[urgent ? 'urgent' : 'plain'] = s.time.now - from;
    }
    /* 逐格改變「信離主角多遠時點一下跳」，量出沒被打中的時間範圍 */
    const safe = [];
    for (let lead = 16; lead <= 340; lead += 6) {
      await reset(true);
      let tapped = false;
      await T.until(() => f.letters().length > 0);
      f.clearAttack(); f.attack.until = Infinity; /* 只量這一封信 */
      await T.until(() => {
        const l = f.letters()[0];
        if (l && !tapped && l.x - s.hero.x <= lead) { tapped = true; BattleInput.jumpTap = true; BattleInput.jump = true; return false; }
        if (tapped) BattleInput.jump = false; /* 只點一下，不長按 */
        return !l;
      });
      BattleInput.jump = false;
      if (s.hp === s.maxhp) safe.push(lead);
      await T.until(() => !s.dead && s.time.now >= s.hurtUntil);
    }
    return { wind, safe, speed: BOSS_RULE.lowSpeed };
  });
  /* 從看到預警那一格起算，比設定值少一格（16.7ms） */
  assert.ok(Math.abs(run.wind.urgent - 750) <= 20, JSON.stringify(run.wind));
  assert.ok(Math.abs(run.wind.plain - 650) <= 20, JSON.stringify(run.wind));
  const window_ = run.safe.length * 6 / run.speed;
  t.diagnostic(`躲避窗 ${(window_ * 1000).toFixed(0)}ms（距離 ${run.safe[0]}–${run.safe.at(-1)}）`);
  assert.ok(window_ >= .37 && window_ <= .55, `躲避窗 ${window_}s ${run.safe}`);
  assert.deepEqual(errors, []);
});

test('新版 game.js 配舊版 lesson.js（沒有 Boss 題庫）：學生不退黑板、教師黑板照常可用', { timeout: 180000 }, async t => {
  const { page, errors } = await open(t, { rewrite: { 'js/story/lesson.js': code => code.replace(/\n\s*BOSS_BANK,(?=\r?\n)/, '') } });
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; S.lit = ROOMS.map(r => r.id); save(); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => !!window.LessonEngine && !window.LessonEngine.BOSS_BANK), true);
  assert.deepEqual(await page.evaluate(() => {
    classState(S.cls).bossSeen = ['p1-dns-fail', 'bogus'];
    save();
    return classState(S.cls).bossSeen;
  }), ['p1-dns-fail', 'bogus'], '沒有題庫時原樣保留，不丟紀錄');
  await page.evaluate(() => { const n = $('updateNotice'); if (n.open) n.close(); battleScene.invulnUntil = Infinity; showBoss(); });
  assert.ok(await page.locator('#bossMissingPanel').isVisible(), '學生不退回黑板');
  await page.evaluate(() => closeBossMissing());
  await asTeacher(page);
  await page.evaluate(() => showBoss());
  assert.ok(await page.locator('#view-boss').isVisible());
  assert.ok(await page.locator('#bossInteractiveHost button').first().isVisible(), '黑板互動照常');
  assert.ok(await page.locator('#btnBossBattle').isHidden(), '沒有題庫就沒有開戰鈕');
  assert.deepEqual(errors, []);
});

for (const [width, height, touch] of [[1280, 720, false], [1024, 560, false], [900, 600, false], [1280, 800, true], [740, 360, true], [844, 390, true]]) {
  test(`${width}×${height}${touch ? ' 觸控' : ''}：Boss 頂條與左上角血條／右上選單留 ≥12px 間距`, { timeout: 180000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page);
    await enterBoss(page);
    const boxes = await page.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
      const hud = box($('domHud')), top = box($('bossTop')), menu = box($('btnMenu'));
      return { top, hudRight: hud.right, menuLeft: menu.left, gapLeft: top.left - hud.right, gapRight: menu.left - top.right, view: innerWidth };
    });
    assert.ok(boxes.gapLeft >= 12 && boxes.gapRight >= 12, JSON.stringify(boxes));
    assert.ok(boxes.top.right <= boxes.view + .5, JSON.stringify(boxes));
    assert.deepEqual(errors, []);
  });
}

/* ===== 第二、三階段 ===== */
const bankOf = page => page.evaluate(() => window.LessonEngine.BOSS_BANK);
/* 開戰前先把指定階段記成已完成（等同黑板做過），戰鬥應從第一個未完成的階段開始 */
const startAt = (page, stages) => page.evaluate(stages => {
  S.bossStages = stages; S.boss = 100 - stages.reduce((sum, id) => sum + [30, 30, 40][id], 0); save();
}, stages);

test('六角色依序打完三階段：100→70→40→0，階段間由按鈕或 Enter 接續，重複領獎為 0', { timeout: 900000 }, async t => {
  const { page, errors } = await open(t);
  for (const [index, [job, gender]] of ROSTER.entries()) {
    await start(page, job, gender);
    await page.evaluate(() => { S.boss = 100; S.bossStages = []; S.moonShards = 0; S.bossShardGranted = false; save();
      if (!window.said) { const real = setMsg; window.said = []; window.setMsg = text => { window.said.push(text); real(text); }; }
      window.said.length = 0; });
    await enterBoss(page);
    for (const [stage, hp] of [[0, 70], [1, 40], [2, 0]]) {
      const state = await page.evaluate(async real => {
        const f = T.f, before = { stage: f.stage, phase: f.phase, shield: f.shield, lamps: f.stage };
        if (real) await T.breakShield(); else await T.toAnswer();
        await T.solve();
        await T.sleep(900);
        return before;
      }, index === 0);
      assert.deepEqual([state.stage, state.phase, state.shield], [stage, 'break', [60, 80, 100][stage]], `${job}${gender} 第 ${stage + 1} 階段開打`);
      assert.deepEqual(await formal(page), { boss: hp, stages: [0, 1, 2].slice(0, stage + 1) });
      if (stage === 2) break;
      assert.match(await page.locator('#bfConfirm').textContent(), new RegExp('迎戰第' + '二三'[stage] + '階段'));
      const after = await page.evaluate(async viaKey => {
        const f = T.f;
        if (viaKey) {
          dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', bubbles: true }));
          dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', key: 'z', bubbles: true }));
          battleScene.attack(1); await T.sleep(600);
          if (f.phase !== 'done') return 'attack';
          dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }));
        } else f.confirm();
        return f.phase + ':' + f.stage + ':' + f.boss.body.enable;
      }, index % 2 === 0);
      assert.equal(after, `break:${stage + 1}:true`, '攻擊鍵不會跳過；按鈕或 Enter 才接下一階段');
    }
    const end = await page.evaluate(() => ({ text: $('bfText').textContent, confirm: [$('bfConfirm').hidden, $('bfConfirm').textContent.replace('（Enter）', ''), S.jobPass],
      board: T.f.boardTitle.text, lamps: T.f.lamps.map(l => l.t.style.color),
      again: [0, 1, 2].map(i => completeBossStage(i, '重複')), shards: S.moonShards,
      toasts: window.said.filter(x => x.includes('取得月光碎片')) }));
    assert.match(end.text, /取得月光碎片 ×3，目前 3 枚/, '碎片寫在結算面板');
    assert.deepEqual(end.toasts, [], '戰鬥中不另外跳出');
    for (const lesson of (await bankOf(page)).lessons) assert.ok(end.text.includes(lesson), '收尾列出學到的三件事');
    assert.deepEqual([end.confirm, end.board, end.again, end.shards], [[true, end.confirm[1], true], '雲城重光', [false, false, false], 3]);
    assert.deepEqual(end.lamps, ['#ffe8a3', '#ffe8a3', '#ffe8a3'], '三燈全亮');
    await leave(page);
    /* 全部完成後學生端不再開戰；教師版開戰鈕停用 */
    await page.evaluate(() => showBoss());
    assert.equal(await page.evaluate(() => bossArenaOn), false);
    await asTeacher(page);
    await page.evaluate(() => showBoss());
    assert.ok(await page.locator('#btnBossBattle').isDisabled());
    await page.evaluate(() => { closeTools(); teacherLeave(); });
    await page.waitForFunction(() => !battleScene.scene.isPaused());
  }
  assert.deepEqual(errors, []);
});

test('跨模式接續：教師結算 50% → 實戰第一階段 → 黑板第三階段 → 復原得 30 → 實戰接第二階段', { timeout: 420000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await asTeacher(page);
  await page.evaluate(() => { showBoss(); $('submitRate').value = 50; bossSubmit(); });
  assert.equal((await formal(page)).boss, 50);
  await enterBoss(page);
  await page.evaluate(async () => { await T.toAnswer(); await T.solve(); });
  assert.deepEqual(await formal(page), { boss: 20, stages: [0] });
  await page.evaluate(() => { T.wake(); returnBossToBoard(); });
  await page.locator('#bossInteractiveHost [data-boss-phase="2"]').click();
  await page.locator('#bossInteractiveHost [data-boss-html="ok"]').click();
  assert.deepEqual(await formal(page), { boss: 0, stages: [0, 2] });
  await page.evaluate(() => bossUndoSubmit());
  assert.deepEqual(await formal(page), { boss: 30, stages: [0, 2] });
  await enterBoss(page);
  assert.equal(await page.evaluate(() => T.f.stage), 1, '跳過黑板做過的階段');
  await page.evaluate(async () => { await T.toAnswer(); await T.solve(); });
  assert.deepEqual(await formal(page), { boss: 0, stages: [0, 1, 2] });
  assert.equal(await page.evaluate(() => S.moonShards), 3, '獎勵只領一次');
  await leave(page);
  assert.deepEqual(errors, []);
});

test('診斷題整組送出才判定：任一樣錯就換變體重洗、連錯跨變體累計、兩次出提示；情境題換著出', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await startAt(page, [0]);
  await enterBoss(page);
  const bank = await bankOf(page);
  assert.ok(bank.diagnosis.questions.every(q => q.variants.length >= 3));
  await page.evaluate(() => T.toAnswer());
  const run = await page.evaluate(async () => {
    const f = T.f, log = [];
    for (const [answerOk, reasonOk] of [[true, false], [false, true], [false, false], [true, false]]) {
      const variant = f.diag.variant.id;
      await T.hit(c => c.kind === 'pick' && !!c.option.ok === answerOk);
      const midway = [f.phase, $('bfFeedback').hidden, f.cards.length];
      await T.hit(c => c.kind === 'pick' && !!c.option.ok === reasonOk);
      const ready = [f.phase, $('bfFeedback').hidden, f.cards.map(c => c.kind).sort().join()];
      const x = [f.diag.answer.x, f.diag.reason.x];
      await T.hit(c => c.kind === 'submit');
      const wrong = { phase: f.phase, streak: f.streak, hint: f.hintLevel, feedback: f.feedback };
      f.confirm();
      const early = f.phase;
      await T.confirm();
      log.push({ variant, midway, ready, wrong, early, next: f.diag.variant.id, index: f.diag.index, x,
        okAt: [f.diag.answers.find(o => o.ok), f.diag.reasons.find(o => o.ok)].map((o, i) => BOSS_RULE.optionX[[f.diag.answers, f.diag.reasons][i].indexOf(o)]) });
    }
    return log;
  });
  for (const [i, r] of run.entries()) {
    assert.deepEqual(r.midway, ['answer', true, 3], '只選答案不判定');
    assert.deepEqual(r.ready, ['answer', true, 'reset,submit'], '選完原因也不判定');
    assert.deepEqual([r.wrong.phase, r.wrong.streak, r.early, r.index], ['wrong', i + 1, 'wrong', 0]);
    assert.match(r.wrong.feedback, /^答案「.+」(可以。|不對：.+)\n原因「.+」(可以。|不對：)/);
    assert.notEqual(r.next, r.variant, '換變體');
  }
  assert.deepEqual(run.map(r => r.wrong.hint > 0), [false, true, true, true]);
  assert.deepEqual(run.map(r => r.wrong.hint), [0, 2, 3, 3], '第二次錯開兩句，第三次全開');
  assert.equal(new Set(run.map(r => r.variant)).size, 4, '四個變體出完才重複');
  /* 送出前重選：回到答案卡，同一題 */
  const reset = await page.evaluate(async () => {
    const f = T.f, variant = f.diag.variant.id;
    await T.hit(c => c.kind === 'pick'); await T.hit(c => c.kind === 'pick');
    await T.hit(c => c.kind === 'reset');
    return [f.phase, f.diag.variant.id === variant, f.diag.answer, f.diag.reason, f.cards.length];
  });
  assert.deepEqual(reset, ['answer', true, null, null, 3]);
  /* 兩題都對才到情境題；情境題答錯換一題，全看過才重複 */
  const scenes = await page.evaluate(async () => {
    const f = T.f, ids = [];
    await T.diag(); await T.diag();
    for (let i = 0; i < 6; i++) { ids.push(f.question.id); await T.answer(false); await T.confirm(); }
    ids.push(f.question.id);
    return { phase: f.phase, ids, seen: classState(S.cls).bossSeen.length };
  });
  assert.equal(scenes.phase, 'followup');
  assert.equal(new Set(scenes.ids.slice(0, 6)).size, 6);
  assert.notEqual(scenes.ids[6], scenes.ids[5]);
  assert.ok(scenes.seen >= 4 + 1 + 6, '變體與情境題都記進已見題');
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  assert.deepEqual(errors, []);
});

test('第二、三階段固定按法反例：打中間連按不送出；固定位置與來回按不比亂按好過', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await startAt(page, [0]);
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  /* 真實出手：作答面板打開時按攻擊不會選答也不會送出 */
  const mash = () => page.evaluate(async () => {
    const s = battleScene, f = T.f;
    for (let i = 0; i < 12; i++) { s.attack(1); await T.sleep(100); }
    return { phase: f.phase, chosen: !!(f.diag?.answer || f.diag?.reason), picked: f.picked.length };
  });
  const diag = await mash();
  assert.deepEqual([diag.phase, diag.chosen], ['answer', false], '作答期間按攻擊不選答也不送出');
  assert.deepEqual(await formal(page), { boss: 70, stages: [0] });
  /* 大量重複：直接呼叫正式的送出與確認 */
  await seedRandom(page, 99);
  const rates = await page.evaluate(() => {
    const f = T.f, X = BOSS_RULE.optionX;
    const next = () => { const after = f.after; f.after = f.feedback = null; after(); };
    const strategies = {
      亂按: () => Math.floor(Math.random() * 3), 固定中間: () => 1, 固定左: () => 0,
      兩格來回: r => r % 2, 三格輪流: r => r % 3
    };
    const out = {};
    for (const [name, pick] of Object.entries(strategies)) {
      let passed = 0, late = 0;
      for (let n = 0; n < 600; n++) {
        f.resetStage(1); f.after = null; f.diag = null; f.phase = 'answer'; f.enterDiag(0);
        for (let r = 0; r < 12; r++) {
          const i = pick(r), [a, b] = [f.diag.answers[i], f.diag.reasons[i]];
          f.diag.answer = { o: a, x: X[i] }; f.diag.reason = { o: b, x: X[i] };
          if (a.ok && b.ok) { passed++; if (r >= 2) late++; break; }
          f.submitDiag(); next();
        }
      }
      out[name] = { rate: passed / 600, late };
    }
    return out;
  });
  t.diagnostic(JSON.stringify(rates));
  assert.equal(rates['固定中間'].late + rates['固定左'].late, 0, '同一格第三次起一定中不了');
  for (const [name, r] of Object.entries(rates)) assert.ok(r.rate <= rates['亂按'].rate + .06, name + ' 不比亂按好過 ' + JSON.stringify(rates));
  /* 第三階段 */
  await leave(page);
  await startAt(page, [0, 1]);
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  const bricks = await mash();
  assert.deepEqual([bricks.phase, bricks.picked <= 1], ['answer', true], '同一點一直按只放得進一塊');
  for (const seed of [11, 2026, 77]) for (const dir of [1, -1]) {
    await seedRandom(page, seed);
    const first = await page.evaluate(async dir => {
      const f = T.f;
      f.enterAnswer();
      const xs = f.cards.filter(c => c.kind === 'step').map(c => c.x).sort((a, b) => dir * (a - b));
      for (const x of xs.slice(0, 4)) await T.hit(c => c.kind === 'step' && c.x === x, dir);
      await T.hit(c => c.kind === 'submit', dir);
      return f.phase;
    }, dir);
    assert.equal(first, 'wrong', `種子 ${seed} 方向 ${dir}：第一次掃場打不出正解`);
  }
  await seedRandom(page, 4242);
  const build = await page.evaluate(() => {
    const f = T.f;
    const next = () => { const after = f.after; f.after = f.feedback = null; after(); };
    const free = () => f.cards.filter(c => c.kind === 'step' && !c.placed).sort((a, b) => a.x - b.x);
    const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    const strategies = {
      亂按: s => shuffle(s), 左到右: s => s, 右到左: s => [...s].reverse(), 來回: (s, r) => r % 2 ? [...s].reverse() : s,
      換起點繞場: (s, r) => [...s.slice(r % s.length), ...s.slice(0, r % s.length)]
    };
    const out = {};
    for (const [name, pick] of Object.entries(strategies)) {
      let passed = 0;
      for (let n = 0; n < 500; n++) {
        f.resetStage(2); f.after = null; f.phase = 'answer'; f.dealSteps();
        for (let r = 0; r < 12; r++) {
          f.picked = f.picked.concat(pick(free(), r).slice(0, 4 - f.picked.length).map(c => c.label));
          f.syncSteps(); f.submitOrder();
          if (f.phase === 'followup') { passed++; break; }
          next();
        }
      }
      out[name] = passed / 500;
    }
    return out;
  });
  t.diagnostic(JSON.stringify(build));
  for (const [name, rate] of Object.entries(build)) assert.ok(rate <= build['亂按'] + .06, name + ' 不比亂按好過 ' + JSON.stringify(build));
  assert.deepEqual(await formal(page), { boss: 40, stages: [0, 1] });
  assert.deepEqual(errors, []);
});

test('HTML 預覽用瀏覽器解析：組錯看得出錯在哪；修復題壞版有缺陷、修好版沒有', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await startAt(page, [0, 1]);
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  const tree = () => page.evaluate(() => {
    const walk = node => [...node.children].map(e => e.tagName.toLowerCase() + (e.children.length ? '(' + walk(e) + ')' : e.textContent ? '' : '!')).join(' ');
    return walk($('bfPage'));
  });
  const bank = await bankOf(page);
  const [h1, h1c, p, pc, badH1, badP] = bank.html.bricks;
  const shots = [];
  await page.evaluate(async labels => { await T.fill(labels); }, [h1, badH1, p]);
  shots.push(await tree());
  await page.evaluate(async labels => { await T.fill(labels); }, [pc]);
  await page.evaluate(async () => { await T.hit(c => c.kind === 'submit'); });
  assert.equal(await page.evaluate(() => T.f.phase), 'wrong');
  shots.push(await tree());
  assert.deepEqual(shots, ['h1 h1(p)', 'h1 h1(p)'], '漏斜線：段落被包進大標題，讀錯因時仍看得到');
  const big = await page.evaluate(() => [...$('bfPage').querySelectorAll('h1, p')].map(e => parseFloat(getComputedStyle(e).fontSize)));
  assert.ok(big.at(-1) > 16, '包進大標題的段落字也變大：' + big);
  assert.match(await page.locator('#bfFeedback').textContent(), /少了斜線.*前 1 塊正確/s);
  await page.evaluate(async answer => { await T.confirm(); await T.fill(answer.filter(x => !T.f.picked.includes(x))); }, bank.html.answer);
  assert.equal(await tree(), 'h1 p');
  /* 多出的空段落看得到 */
  await page.evaluate(async labels => { T.f.enterAnswer(); await T.fill(labels); }, [h1, h1c, p, badP]);
  assert.equal(await tree(), 'h1 p p!');
  const fixes = await page.evaluate(() => window.LessonEngine.BOSS_BANK.html.followups.map(q => {
    const shape = code => {
      const box = document.createElement('div');
      window.LessonEngine.renderSafeDom(code, box);
      const walk = node => [...node.children].map(e => e.tagName.toLowerCase() + (e.children.length ? '(' + walk(e) + ')' : e.textContent ? '' : '!')).join(' ');
      return walk(box);
    };
    return [q.id, shape(q.code), shape(q.fixed)];
  }));
  assert.deepEqual(fixes, [
    ['p3-fix-h1', 'h1(p)', 'h1 p'],
    ['p3-fix-bold', 'p(b) p(b)', 'p(b) p'],
    ['p3-fix-slash', 'h2 h2(p)', 'h2 p'],
    ['p3-fix-p', 'h1 p p!', 'h1 p']
  ]);
  assert.deepEqual(errors, []);
});

test('題庫：單一正解、錯項都有原因、卡片 2–10 字、變體足夠、情境題不與黑板重複', { timeout: 180000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const bank = await bankOf(page);
  const sets = [...bank.followups, ...bank.diagnosis.followups, ...bank.html.followups].map(q => [q.id, q.options])
    .concat(bank.diagnosis.questions.flatMap(q => q.variants.flatMap(v => [[v.id, v.answers], [v.id, v.reasons]])));
  for (const [id, options] of sets) {
    assert.equal(options.filter(o => o.ok).length, 1, id);
    assert.equal(options.length, 3, id);
    for (const o of options) {
      assert.ok(o.why && o.text, id);
      assert.ok([...o.card].length >= 2 && [...o.card].length <= 10, id + ' ' + o.card);
    }
    assert.equal(new Set(options.map(o => o.card)).size, 3, id);
  }
  assert.ok(bank.diagnosis.followups.length >= 3 && bank.html.followups.length >= 3);
  assert.equal(new Set(await page.evaluate(() => window.LessonEngine.BOSS_BANK.ids)).size, sets.length - bank.diagnosis.questions.flatMap(q => q.variants).length);
  /* 黑板三階段看得到的題目與選項（教師版） */
  await asTeacher(page);
  await page.evaluate(() => showBoss());
  const board = [];
  for (const phase of [0, 1, 2]) {
    await page.locator(`#bossInteractiveHost [data-boss-phase="${phase}"]`).click();
    board.push(await page.locator('#bossInteractiveHost').innerText());
  }
  const text = board.join('\n');
  assert.match(text, /prize\.example/);
  const battle = [...bank.diagnosis.followups, ...bank.html.followups, ...bank.diagnosis.questions.flatMap(q => q.variants)];
  for (const q of battle) {
    assert.ok(!text.includes(q.text), q.id);
    for (const piece of [q.code, ...(q.text.match(/https:\/\/[\w./-]+|\/\w+/g) || [])].filter(s => s && s.length > 3))
      assert.ok(!text.includes(piece), q.id + ' ' + piece);
  }
  assert.deepEqual(errors, []);
});

test('第二、三階段中斷：倒下、離場、返回黑板後接回同一階段，無殘留事件、補間與貼圖', { timeout: 420000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await asTeacher(page);
  await startAt(page, [0]);
  const textures = () => page.evaluate(() => Object.keys(phaserGame.textures.list).length);
  const quiet = async () => {
    await page.evaluate(() => { T.wake(); battleScene.invulnUntil = Infinity; });
    await page.waitForTimeout(2600);
    assert.deepEqual(await page.evaluate(() => [battleScene.mode, battleScene.bossFight, battleScene.letters.getChildren().length,
      $('bossUi').hidden, $('scr-game').className.includes('boss-')]), ['explore', null, 0, true, false]);
    await installHelpers(page);
  };
  await enterBoss(page);
  const revived = await page.evaluate(async () => {
    const s = battleScene, f = T.f;
    s.invulnUntil = 0; s.hp = 1; s.hurtHero(10, s.hero.x + 40);
    const dead = s.dead;
    await T.until(() => !s.dead);
    return [dead, f.stage, f.phase, S.bossStages.join()];
  });
  assert.deepEqual(revived, [true, 1, 'break', '0']);
  await leave(page);
  await page.waitForFunction(() => battleScene?.airAttackArt); /* 跳斬圖是進場後才補載的：量基準前要等它，不然快轉時會多算一張 */
  const before = await textures();
  /* 診斷答錯讀原因時離場 */
  await enterBoss(page);
  await page.evaluate(async () => { await T.toAnswer(); await T.diag(false, false); T.wake(); quitBossArena(); });
  await quiet();
  /* 重創演出中返回黑板：第二階段已記錄，下次從第三階段開始 */
  await enterBoss(page);
  await page.evaluate(async () => {
    await T.toAnswer(); await T.diag(); await T.diag(); await T.answer();
    T.wake(); returnBossToBoard(); closeTools();
  });
  await quiet();
  assert.deepEqual(await formal(page), { boss: 40, stages: [0, 1] });
  await enterBoss(page);
  assert.equal(await page.evaluate(() => T.f.stage), 2);
  /* HTML 組到一半返回黑板 */
  await page.evaluate(async () => { await T.toAnswer(); await T.fill(['<h1>雲城公告']); T.wake(); returnBossToBoard(); });
  await page.waitForFunction(() => battleScene?.mode === 'explore');
  await page.evaluate(() => closeTools());
  await quiet();
  /* 封印收尾演出中離場（燈與公告板的延遲事件） */
  await enterBoss(page);
  await page.evaluate(async () => {
    await T.toAnswer(); await T.fill(window.LessonEngine.BOSS_BANK.html.answer); await T.hit(c => c.kind === 'submit');
    await T.answer();
    await T.sleep(400);
    T.wake(); quitBossArena();
  });
  await quiet();
  assert.deepEqual(await formal(page), { boss: 0, stages: [0, 1, 2] });
  assert.equal(await textures(), before, '貼圖不因進出 Boss 戰累積');
  assert.deepEqual(errors, []);
});

test('出招順序：第一階段一信一衝、第二階段加咒卷雨、第三階段四招混合且同一招最多連兩次', { timeout: 180000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  const run = await page.evaluate(() => {
    const f = T.f, take = (stage, n = 200) => { f.resetStage(stage); return Array.from({ length: n }, () => f.pickAttack()); };
    return { first: take(0, 6), second: take(1, 6), third: take(2), openings: Array.from({ length: 60 }, () => take(2, 2)) };
  });
  assert.deepEqual(run.first, ['letter', 'charge', 'letter', 'charge', 'letter', 'charge']);
  assert.deepEqual(run.second, ['letter', 'rain', 'charge', 'letter', 'rain', 'charge']);
  assert.deepEqual([...new Set(run.third)].sort(), ['charge', 'letter', 'rain', 'rebound']);
  assert.ok(run.third.every((x, i, a) => i < 2 || !(x === a[i - 1] && x === a[i - 2])), '同一招最多連兩次');
  assert.ok(run.openings.every(o => o.includes('rebound')), '第三階段前兩招一定看得到折返突進');
  assert.deepEqual(errors, []);
});

for (const [width, height, touch] of [[740, 360, true], [667, 375, true], [1280, 720, false]]) {
  test(`${width}×${height}：每一題每種答錯、有沒有提示，「繼續」鈕都完整可點，橫幅裝得下且不蓋卡片`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page);
    await enterBoss(page);
    await page.evaluate(() => T.toAnswer());
    const run = await page.evaluate(levels => {
  const f = T.f, B = window.LessonEngine.BOSS_BANK, el = document.querySelector('#bossUi'), worst = {}, bad = [];
  let count = 0;
  /* 「繼續」鈕整顆落在橫幅可視範圍與畫面內、點得到它，橫幅不必捲動，也不壓到卡片 */
  const measure = tag => {
    for (const level of levels) {
      f.hintLevel = level; f.shown = null; f.render();
      el.scrollTop = 0;
      count++;
      const over = el.scrollHeight - el.clientHeight;
      const key = tag.split(' ')[0] + ' ' + level;
      if (!worst[key] || over > worst[key].over) worst[key] = { over, h: el.clientHeight, tag };
      const btn = $('bfConfirm'), r = btn.getBoundingClientRect(), u = el.getBoundingClientRect();
      const why = [];
      if (btn.hidden || r.height < 30) why.push('沒有按鈕 ' + r.height);
      if (r.top < u.top || r.bottom > u.top + el.clientTop + el.clientHeight + .5 || r.bottom > innerHeight
        || r.left < u.left || r.right > u.right) why.push('按鈕超出橫幅 ' + Math.round(r.bottom - u.bottom));
      for (const [x, y] of [[.5, .5], [.1, .15], [.9, .85]]) {
        if (document.elementFromPoint(r.left + r.width * x, r.top + r.height * y) !== btn) { why.push('按鈕被擋 ' + x); break; }
      }
      if (u.bottom > innerHeight + .5) why.push('面板超出底部');
      if (!$('bfChoices').hidden) why.push('答錯時選項全文沒收起');
      if (!$('bfText').getClientRects().length || !$('bfText').textContent.trim()) why.push('題目不見了');
      if (level && $('bfHintOut').textContent.split('　／　').length !== level) why.push('提示句數不對');
      if (why.length) bad.push(tag + ' 提示' + level + '：' + why.join('、'));
    }
  };
  const reset = stage => { f.resetStage(stage); f.after = null; f.removeCards(); };
  for (const [index, q] of B.diagnosis.questions.entries()) for (const v of q.variants)
    for (const a of v.answers) for (const r of v.reasons) {
      if (a.ok && r.ok) continue;
      reset(1);
      f.diag = { index, variant: v, answers: v.answers, reasons: v.reasons, answer: { o: a, x: 353 }, reason: { o: r, x: 581 } };
      f.phase = 'answer'; f.dealPicks(); f.submitDiag(); measure('diag ' + v.id);
    }
  [B.followups, B.diagnosis.followups, B.html.followups].forEach((pool, stage) => {
    for (const q of pool) for (const o of q.options) {
      if (o.ok) continue;
      reset(stage);
      if (stage === 1) f.diag = { index: 0, variant: B.diagnosis.questions[0].variants[0] };
      f.question = q; f.phase = 'followup'; f.submitOption({ option: o, x: 353 }); measure('follow' + stage + ' ' + q.id);
    }
  });
  for (const [stage, q, labels] of [[0, B.order, B.order.steps], [2, B.html, B.html.bricks]]) {
    const answer = stage ? q.answer : q.steps;
    for (let i = 0; i < answer.length; i++) for (const wrong of labels) {
      const prefix = answer.slice(0, i);
      if (prefix.includes(wrong) || wrong === answer[i]) continue;
      reset(stage); f.phase = 'answer'; f.dealSteps();
      f.picked = [...prefix, wrong];
      for (const l of labels) if (f.picked.length < answer.length && !f.picked.includes(l)) f.picked.push(l);
      f.syncSteps(); f.submitOrder(); measure('seq' + stage + ' ' + i + wrong);
    }
  }
  return { count, worst, bad };
}, [0, 1, 2, 3]);
    assert.ok(run.count > 300, String(run.count));
    for (const [key, v] of Object.entries(run.worst)) assert.ok(v.over <= 0, key + ' ' + JSON.stringify(v));
    assert.deepEqual(run.bad.slice(0, 8), [], '共 ' + run.bad.length);
    if (width < 900) {
      const gap = await page.evaluate(() => {
        const u = $('bossUi').getBoundingClientRect(), h = $('domHud').getBoundingClientRect();
        return u.top - h.bottom;
      });
      assert.ok(gap >= 0, '面板不壓到左上血條 ' + gap);
    }
    assert.deepEqual(errors, []);
  });
}

test('連錯兩次開兩句、第三次全開：第一階段排序與第三階段組磚一致', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  await page.evaluate(() => T.toAnswer());
  const levels = await page.evaluate(() => {
    const f = T.f, B = window.LessonEngine.BOSS_BANK;
    return [[0, B.order.steps], [2, B.html.bricks]].map(([stage, labels]) => {
      f.resetStage(stage); f.after = null; f.removeCards(); f.phase = 'answer'; f.dealSteps();
      return [0, 1, 2].map(() => {
        const answer = stage ? B.html.answer : B.order.steps;
        const rest = labels.filter(x => !f.picked.includes(x));
        const next = rest.find(x => x !== answer[f.picked.length]);
        f.picked = [...f.picked, next, ...rest.filter(x => x !== next)].slice(0, answer.length);
        f.syncSteps(); f.submitOrder();
        const shown = f.hintLevel ? f.hintText().split('　／　').length : 0;
        f.lockUntil = 0; f.confirm();
        return shown;
      });
    });
  });
  assert.deepEqual(levels, [[0, 2, 3], [0, 2, 3]]);
  assert.deepEqual(errors, []);
});

for (const [width, height, touch] of [[740, 360, true], [667, 375, true], [1280, 720, false]]) {
  test(`${width}×${height}：破盾說明只在標點後換行；預覽裡的粗體筆畫明顯較粗並掛標籤`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page);
    await enterBoss(page);
    for (const stage of [0, 1, 2]) {
      const info = await page.evaluate(stage => {
        const f = T.f; f.resetStage(stage); f.phase = 'break'; f.shown = null; f.render();
        const el = $('bossToast');
        return { text: el.textContent, hidden: el.hidden, wrapped: el.scrollWidth > el.clientWidth + 1 };
      }, stage);
      assert.equal(info.hidden, false, `階段 ${stage + 1} 顯示破盾提示`);
      assert.equal(info.wrapped, false, `階段 ${stage + 1} 單行不截斷：${info.text}`);
      assert.match(info.text, stage === 2 ? /招式混著來/ : /跳開赤焰/, info.text);
    }
    await page.evaluate(() => T.toAnswer());
    /* 取某段文字的實際像素，數深色筆畫點（避開外框上下緣） */
    const ink = async (code, word) => {
      const clip = await page.evaluate(async ([code, word]) => {
        const f = T.f; f.resetStage(2); f.after = null; f.removeCards();
        f.question = Object.assign({}, window.LessonEngine.BOSS_BANK.html.followups.find(q => q.id === 'p3-fix-bold'), { code });
        f.phase = 'followup'; f.shown = null; f.render();
        await document.fonts.ready;
        const walker = document.createTreeWalker($('bfPage'), NodeFilter.SHOW_TEXT);
        for (let n; (n = walker.nextNode());) {
          const i = n.data.indexOf(word);
          if (i < 0) continue;
          const range = document.createRange(); range.setStart(n, i); range.setEnd(n, i + word.length);
          const r = range.getBoundingClientRect();
          return { x: r.left + 1, y: r.top + 3, width: r.width - 2, height: r.height - 6 };
        }
      }, [code, word]);
      const data = 'data:image/png;base64,' + (await page.screenshot({ clip })).toString('base64');
      return page.evaluate(async src => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let dark = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 < 140) dark++;
        return dark / (d.length / 4);
      }, data);
    };
    const q = await page.evaluate(() => window.LessonEngine.BOSS_BANK.html.followups.find(q => q.id === 'p3-fix-bold'));
    for (const word of ['停課', '請留在家']) {
      const bold = await ink(q.code, word), plain = await ink('<p>明天停課</p><p>請留在家</p>', word);
      assert.ok(plain > .05 && bold >= plain * 1.4, `${word} 粗 ${bold.toFixed(3)}／一般 ${plain.toFixed(3)}`);
    }
    /* 修好前後看得出差別：第二行不再是粗體、也沒有「粗體」標籤 */
    assert.ok(await ink(q.code, '請留在家') >= await ink(q.fixed, '請留在家') * 1.4);
    const tags = code => page.evaluate(code => {
      const box = $('bfPage'); window.LessonEngine.renderSafeDom(code, box);
      return [...box.querySelectorAll('b')].map(b => [b.textContent, getComputedStyle(b, '::before').content,
        parseFloat(getComputedStyle(b, '::before').fontSize)]);
    }, code);
    assert.deepEqual(await tags(q.code), [['停課', '"粗體"', 14], ['請留在家', '"粗體"', 14]]);
    assert.deepEqual(await tags(q.fixed), [['停課', '"粗體"', 14]]);
    assert.deepEqual(errors, []);
  });
}

/* ===== v50 長廊石陽台、示範區與 Boss 浮台石作、擊倒印章 ===== */
const stepUntil = (page, condition, ms = 4000) => page.evaluate(([condition, ms]) =>
  T.until(new Function('return ' + condition), ms), [condition, ms]);
const stillMobs = page => page.evaluate(() => {
  T.pause();
  battleScene.invulnUntil = Infinity;
  battleScene.mobs.getChildren().forEach(m => { if (m.body) m.body.enable = false; });
});

test('長廊石陽台：避開門、門牌與示範區；示範區與 Boss 浮台碰撞範圍不變', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const layout = await page.evaluate(() => {
    const s = battleScene;
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const rects = BALCONIES.map(p => ({ left: p.x1, right: p.x2, top: p.top - 22, bottom: GROUND_Y }));
    const blockers = s.doorSprites.flatMap(d => [d.dm, d.label, d.sub]).filter(o => o && o.width)
      .map(o => o.getBounds()).map(b => ({ left: b.x, right: b.right, top: b.y, bottom: b.bottom }));
    const box = z => [z.body.x, z.body.y, z.body.width, z.body.height];
    return { count: BALCONIES.length, gaps: BALCONIES.slice(1).map((p, i) => p.x1 - BALCONIES[i].x1),
      overlaps: rects.filter(r => blockers.some(b => hit(r, b))).length, blockers: blockers.length,
      beforeDemo: BALCONIES.every(p => p.x2 < DEMO.bridgeGap[0] - 100),
      zones: s.balconyZones.map(box), demo: [box(s.platformZone), box(s.fenceZone)],
      grounds: s.grounds.map(box).map(([x, , w]) => [x, x + w]),
      mobBlocked: s.physics.world.colliders.getActive().some(c => [c.object1, c.object2].includes(s.mobs) &&
        [c.object1, c.object2].some(o => s.balconyZones.includes(o) || Array.isArray(o) && o.some(z => s.balconyZones.includes(z)))),
      candles: s.candles.length, high: s.candles.filter(c => c.y < GROUND_Y - 60).length };
  });
  assert.ok(layout.count >= 2 && layout.count <= 3);
  assert.deepEqual(layout.gaps, [500, 500], '對齊門柱的節奏');
  assert.ok(layout.blockers >= 11);
  assert.equal(layout.overlaps, 0, '不擋門與門牌');
  assert.ok(layout.beforeDemo);
  assert.deepEqual(layout.zones, [[1370, 348, 160, 20], [1870, 348, 160, 20], [2370, 348, 160, 20]]);
  assert.deepEqual(layout.demo, [[4150, 210, 210, 26], [3932, 214, 36, 256]], '高台不變；v60 鐵柵加高，二段跳翻不過去');
  assert.deepEqual(layout.grounds, [[0, 3600], [3780, 4400]], '斷橋缺口不變');
  assert.equal(layout.mobBlocked, false, '怪物照走地面');
  assert.deepEqual([layout.candles, layout.high], [7, 0], '可打的燭台仍是地面那七盞');
  await enterBoss(page);
  assert.deepEqual(await page.evaluate(() => battleScene.arenaPlatforms.map(z => [z.body.x, z.body.y, z.body.width, z.body.height])),
    [[40, 348, 192, 22], [938, 348, 192, 22]]);
  assert.deepEqual(errors, []);
});

test('六角色單段跳上得去石陽台、走得下來；地面路線直接穿過；台上衝刺不掉出去', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  const feet = () => page.evaluate(() => Math.round(battleScene.hero.body.bottom));
  for (const [index, [job, gender]] of ROSTER.entries()) {
    await start(page, job, gender);
    await stillMobs(page);
    for (const [n, x] of [1450, 1950, 2450].entries()) {
      const who = `${job}${gender} ${x}`;
      await page.evaluate(x => T.stand(x), x);
      await page.evaluate(() => T.sleep(300));
      await page.keyboard.down('Space');
      await page.evaluate(() => T.sleep(520));
      await page.keyboard.up('Space');
      await stepUntil(page, 'battleScene.hero.body.blocked.down');
      await page.evaluate(() => T.sleep(200));
      assert.ok(Math.abs(await feet() - 348) <= 2, who + ' 跳上陽台 ' + await feet());
      assert.ok(await page.evaluate(() => {
        const x = battleScene.hero.body.center.x, stop = x + battleScene.limitDash(400), back = x + battleScene.limitDash(-400);
        return stop <= x + 72.5 && back >= x - 72.5;
      }), who + ' 台上衝刺停在邊內');
      const key = (index + n) % 2 ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.down(key);
      await stepUntil(page, 'battleScene.hero.body.bottom > 468 && battleScene.hero.body.blocked.down');
      await page.keyboard.up(key);
      assert.ok(Math.abs(await feet() - 470) <= 2, who + ' 走下來');
    }
    await page.evaluate(() => T.stand(1330));
    await page.keyboard.down('ArrowRight');
    const lowest = await page.evaluate(async () => {
      let min = Infinity;
      for (let i = 0; i < 600 && battleScene.hero.x < 1580; i++) { T.step(); min = Math.min(min, battleScene.hero.body.bottom); }
      return [Math.round(min), battleScene.hero.x >= 1580];
    });
    await page.keyboard.up('ArrowRight');
    assert.ok(lowest[0] >= 468 && lowest[1], `${job}${gender} 地面路線穿過陽台下方 ${lowest}`);
    await page.evaluate(() => T.wake());
  }
  assert.deepEqual(errors, []);
});

/* v62 遊戲專心遊戲：戰鬥畫面不出現網頁名詞（題目與重點頁才會提到） */
const TECH = /404|500|200|301|403|HTTP|HTML|CSS|JS|DNS|IP|伺服器|請求|回應|網址|網域|狀態碼|瀏覽器|連線|公告板|用戶端|急件|投信|信件|彩蛋/;
test('戰鬥中沒有網頁名詞：打倒怪物、長廊門牌、獎勵戰、信使兩招與破盾、封印收尾', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const said = await page.evaluate(async () => {
    T.pause(); battleScene.invulnUntil = Infinity;
    const words = window.words = new Set(), s = battleScene;
    const look = () => { battleScene.children.list.forEach(function see(o) { if (o.type === 'Text' && o.visible && o.text) words.add(o.text); o.list?.forEach(see); });
      for (const id of ['hudRoom', 'hudGoal', 'tutorialMsg', 'dashHint']) words.add($(id).textContent); };
    window.look = look;
    s.activateKnowledgeBuff(ROOMS[3].topic); look();
    const clues = S.clues.length, seen = [];
    for (const pre of ['imp', 'grimoire', 'gargoyle', 'sk']) {
      const m = s.mobs.getChildren().find(m => !m.getData('dead'));
      m.setData('pre', pre); m.setData('hp', 1); s.damageMob(m, 5, 1, false, 0);
      for (let i = 0; i < 12; i++) { await T.sleep(100); look(); }
      seen.push(m.active);
    }
    return { clues: S.clues.length - clues, seen, words: [...words] };
  });
  assert.equal(said.clues, 0, '打怪不會往線索本塞課程內容');
  assert.deepEqual(said.seen, [false, false, false, false], '倒下後照常消失');
  for (const w of said.words) assert.doesNotMatch(w, TECH);
  await page.evaluate(() => T.wake());
  await enterBoss(page);
  const boss = await page.evaluate(async () => {
    const s = battleScene, f = T.f, words = new Set(), art = new Set(); s.invulnUntil = Infinity;
    const look = () => { s.children.list.forEach(o => { if (o.type === 'Text' && o.visible && o.text) words.add(o.text); });
      f.letters().forEach(l => art.add(l.texture.key + l.flipX)); for (const id of ['bfTitle', 'bfText']) words.add($(id).textContent); };
    for (const type of ['rain', 'rebound']) {
      f.clearLetters(); f.clearAttack(); f.warnCounts[type] = 0; f.nextAttack = type; if (type === 'rebound') { f.stage = 2; f.bag = [type]; } else f.stage = 1;
      s.boss.x = f.home.x = 640; T.stand(300); f.attack.until = 0;
      for (let i = 0; i < 60; i++) { await T.sleep(60); look(); }
      f.stage = 0;
    }
    for (const x of [300, 1000]) for (const [type, n] of [['letter', 0], ['letter', 1], ['charge', 0]]) {
      f.clearLetters(); f.clearAttack(); f.nextAttack = type; f.letterCount = n; s.boss.x = f.home.x = 640; T.stand(x); f.attack.until = 0;
      for (let i = 0; i < 24; i++) { await T.sleep(60); look(); }
    }
    f.breakLetter(f.letters()[0] || (f.throwLetter({ x: 600, y: 300 }, 0), f.letters()[0])); look();
    T.shatter(); look(); await T.sleep(300); look();
    return { words: [...words], art: [...art].sort() };
  });
  for (const w of boss.words) assert.doesNotMatch(w, TECH);
  assert.deepEqual(boss.art, ['fx-boss-flamefalse', 'fx-boss-flametrue', 'fx-boss-scrollfalse', 'fx-boss-scrolltrue'], '兩種飛彈、朝飛行方向');
  assert.ok(boss.words.some(w => /咒卷/.test(w)) && boss.words.some(w => /赤焰/.test(w)));
  assert.ok(boss.words.includes('咒卷雨！站到光柱中間的空隙') && boss.words.includes('還會衝回來，再跳一次'), '新招第一次出現有白話提示');
  assert.deepEqual(errors, []);
});

test('破盾後先看重點再答題：三段都有、讀 0.6 秒才能按、攻擊鍵不會誤按、按了才發卡', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await enterBoss(page);
  for (const stage of [0, 1, 2]) {
    const r = await page.evaluate(async stage => {
      const f = T.f; f.clearLetters(); f.startStage(stage); battleScene.invulnUntil = Infinity; T.shatter();
      await T.until(() => f.phase === 'brief');
      const first = { off: $('bfConfirm').disabled, hint: $('bfHint').hidden, cards: f.cards.length, text: $('bfText').textContent, body: battleScene.boss.body.enable, tf: getComputedStyle(document.querySelector('.tf-row')).visibility };
      f.confirm(); first.still = f.phase; battleScene.attack(1); first.attack = [f.phase, f.pending];
      await T.until(() => !$('bfConfirm').disabled);
      return first;
    }, stage);
    const [brief] = await page.evaluate(stage => [window.LessonEngine.BOSS_BANK.briefs[stage]], stage);
    assert.deepEqual([r.off, r.hint, r.cards, r.body, r.still, r.attack], [true, true, 0, false, 'brief', ['brief', null]], '第' + stage + JSON.stringify(r));
    assert.equal(r.text, brief.join('\n'));
    assert.ok(r.text.length < 130, '重點要短');
    await page.keyboard.press('KeyZ');
    assert.equal(await page.evaluate(() => T.f.phase), 'brief');
    await page.locator('#bfConfirm').click();
    assert.deepEqual(await page.evaluate(() => [T.f.phase, T.f.cards.length > 0]), ['answer', true]);
  }
  assert.deepEqual(errors, []);
});

for (const [width, height, touch] of [[1280, 720, false], [740, 360, true], [667, 375, true], [568, 320, true]]) {
  test(`${width}×${height}：答題、答錯、階段完成、結算的每顆 #bossUi 按鈕都完整落在畫面內且點得到`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page);
    await enterBoss(page);
    const run = await page.evaluate(async () => {
      const f = T.f, B = window.LessonEngine.BOSS_BANK, el = $('bossUi'), bad = [], seen = new Set();
      T.pause();
      const measure = async tag => {
        f.shown = null; f.render(); el.scrollTop = 0;
        if (el.hidden) return;
        const u = el.getBoundingClientRect();
        if (u.left < 0 || u.right > innerWidth + .5 || u.top < 0 || u.bottom > innerHeight + .5) bad.push(tag + '：面板超出畫面');
        for (const btn of el.querySelectorAll('button')) {
          if (!btn.getClientRects().length) continue;
          if (btn.id) seen.add(btn.id);
          const r = btn.getBoundingClientRect(), why = [];
          if (r.left < u.left - .5 || r.right > u.right + .5 || r.top < u.top - .5 || r.bottom > u.bottom + .5)
            why.push('超出面板 ' + Math.round(r.right - u.right) + '/' + Math.round(r.bottom - u.bottom));
          if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
            why.push('超出畫面 ' + Math.round(r.right - innerWidth) + '/' + Math.round(r.bottom - innerHeight));
          for (const [x, y] of [[.5, .5], [.08, .2], [.92, .8]]) {
            const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
            if (hit !== btn && !btn.contains(hit)) { why.push('被擋 ' + (hit?.id || hit?.className || hit?.tagName)); break; }
          }
          if (parseFloat(getComputedStyle(btn).fontSize) < 15) why.push('字小於 15px');
          if (btn.scrollWidth > btn.clientWidth + 1 || r.height < 43.5) why.push('按鈕被壓扁或橫向溢出 ' + Math.round(r.height));
          if (why.length) bad.push(tag + ' ' + (btn.id || btn.textContent.slice(0, 6)) + '：' + why.join('、'));
        }
      };
      const reset = stage => { f.resetStage(stage); f.after = null; f.removeCards(); f.userPaused = false; };
      for (let stage = 0; stage < 3; stage++) {
        reset(stage); f.phase = 'brief'; f.lockUntil = 0; await measure('重點' + stage);
        reset(stage); f.phase = 'answer'; stage === 1 ? (f.diag = null, f.enterDiag(0)) : f.dealSteps(); f.hintLevel = 0; await measure('答題' + stage);
        f.hintLevel = 3; await measure('答題提示' + stage);
        f.feedback = B.diagnosis.questions[1].variants[1].answers.find(a => !a.ok).why + '\n' + B.diagnosis.questions[1].variants[1].reasons.find(a => !a.ok).why;
        f.submitted = []; f.phase = 'wrong'; f.lockUntil = 0; await measure('答錯' + stage);
        reset(stage); f.phase = 'done'; f.lockUntil = 0; await measure('階段完成' + stage);
      }
      reset(2); f.phase = 'board'; f.reward = '獲得碎月 3'; await measure('結算');
      return { bad, seen: [...seen].sort() };
    });
    assert.deepEqual(run.bad.slice(0, 10), [], '共 ' + run.bad.length);
    assert.ok(run.seen.includes('bfConfirm') && run.seen.includes('bfHint') && run.seen.includes('bfOverLeave'), JSON.stringify(run.seen));
    assert.deepEqual(errors, []);
  });
}

/* 反例：只靠長短猜。用正式的出題、換題、送出流程，看通關率有沒有比亂猜高。 */
test('固定選最長、最短、中間長度：第一到三階段的通關率都不明顯高於亂猜', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  const run = await page.evaluate(() => {
    const B = window.LessonEngine.BOSS_BANK, ruler = document.createElement('ul'), host = document.createElement('div');
    /* 用橫幅實際的選項樣式量寬度 */
    host.id = 'bossUi'; const real = $('bossUi'); real.id = 'bossUiAway'; ruler.id = 'bfOptions'; host.append(ruler); document.body.append(host);
    const cache = new Map();
    const width = o => {
      const key = o.card + o.text;
      if (!cache.has(key)) {
        const li = document.createElement('li'), b = document.createElement('b');
        li.style.cssText = 'display:inline-block;white-space:nowrap';
        b.textContent = o.card; li.append(b, '：' + o.text); ruler.append(li);
        cache.set(key, li.getBoundingClientRect().width); li.remove();
      }
      return cache.get(key);
    };
    const chars = o => [...(o.card + '：' + o.text)].length, card = o => [...o.card].length;
    let seed = 1;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    /* 同長時看哪張先出現（位置本來就洗牌過） */
    const by = (measure, kind) => list => {
      const v = list.map(measure), order = v.map((x, i) => i).sort((a, b) => v[a] - v[b]);
      const want = v[order[kind === 'long' ? 2 : kind === 'short' ? 0 : 1]];
      const tied = order.filter(i => v[i] === want);
      return tied[Math.floor(random() * tied.length)];
    };
    const strategies = { 亂猜: () => Math.floor(random() * 3) };
    for (const [m, measure] of [['寬度', width], ['字數', chars], ['卡片字數', card]])
      for (const [k, kind] of [['最長', 'long'], ['最短', 'short'], ['中間', 'middle']]) strategies[m + k] = by(measure, kind);
    const record = classState(S.cls), keep = { random: Math.random, save: window.save, seen: record.bossSeen };
    const fake = Object.assign(Object.create(BossFight.prototype), { bank: B, s: { time: { now: 0 } },
      dealPicks() {}, removeCards() {}, optionCards() {}, render() {}, drawCapsule() {}, complete() { this.phase = 'done'; } });
    const X = BOSS_RULE.optionX, bins = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20], N = 2000, out = {};
    window.save = () => {};
    Math.random = random;
    try {
      for (const [name, pick] of Object.entries(strategies)) {
        out[name] = {};
        for (const stage of [0, 1, 2]) {
          seed = 73519;
          const counts = bins.map(() => 0);
          for (let n = 0; n < N; n++) {
            record.bossSeen = []; fake.resetStage(stage); fake.after = null; fake.diag = fake.question = null;
            if (stage === 1) { fake.phase = 'answer'; fake.enterDiag(0); } else fake.enterFollowup();
            for (let i = 0; i < 20; i++) {
              if (fake.phase === 'answer') {
                for (const part of ['answer', 'reason']) {
                  const list = fake.diag[part + 's'], r = pick(list);
                  fake.diag[part] = { o: list[r], x: X[r] };
                }
                fake.submitDiag();
              } else {
                const list = fake.question.options, r = pick(list);
                fake.submitOption({ option: list[r], x: X[r] });
              }
              if (fake.phase === 'done') { bins.forEach((b, j) => { if (i < b) counts[j]++; }); break; }
              if (fake.phase === 'wrong') { const after = fake.after; fake.after = null; after(); }
            }
          }
          out[name]['階段' + (stage + 1)] = counts.map(c => c / N);
        }
      }
    } finally {
      Math.random = keep.random; window.save = keep.save; record.bossSeen = keep.seen; host.remove(); real.id = 'bossUi';
    }
    return { out, bins };
  });
  const base = run.out['亂猜'], over = [];
  for (const [name, stages] of Object.entries(run.out))
    for (const [stage, rates] of Object.entries(stages))
      rates.forEach((r, i) => { if (r > base[stage][i] + .05) over.push(`${name} ${stage} ${run.bins[i]} 次內 ${r}（亂猜 ${base[stage][i]}）`); });
  t.diagnostic(JSON.stringify({ bins: run.bins, guess: base, 寬度最長: run.out['寬度最長'] }));
  assert.ok(base['階段2'][9] > .2 && base['階段1'][2] > .6, JSON.stringify(base));
  assert.deepEqual(over.slice(0, 8), [], '共 ' + over.length);
  assert.deepEqual(errors, []);
});

/* v97 game.js 拆成多檔：只有 game.js 還是整包舊版時新檔會重複宣告，遊戲開不起來。一定要跳更新提示，重新整理就好、進度還在 */
test('新首頁配到 v96.1 的整包 game.js：跳出更新提示，按重新整理就恢復、進度不見不了', { timeout: 60000 }, async t => {
  const old = require('node:child_process').execFileSync('git', ['show', '3cfb1bd:game.js'], { cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20 }).toString();
  let stale = true;
  const { page, errors } = await open(t, { rewrite: { 'js/core/game.js': now => stale ? old : now } });
  await page.waitForFunction(() => document.getElementById('updateNotice').open);
  await page.evaluate(() => localStorage.setItem('mixed-update', 'kept'));
  stale = false; await page.click('#updateReload');
  await page.waitForFunction(() => typeof preloadState !== 'undefined' && preloadState.done && !document.getElementById('updateNotice').open);
  assert.equal(await page.evaluate(() => localStorage.getItem('mixed-update')), 'kept'); assert.equal(await page.isVisible('#btnNew'), true);
  errors.length = 0;
});

/* 上線版 v49 的真正檔案混搭（service worker 更新到一半時會發生）：黑板答對照樣扣血，一次只扣一條路、獎勵只領一次。 */
const v49 = file => require('node:child_process').execFileSync('git', ['show', 'cdffc6d:' + path.basename(file)] /* 那時候檔案都在根目錄 */, { cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20 }).toString().replaceAll('url("assets/', 'url("../assets/'); /* 樣式表搬進 css/ 以後相對位置多一層 */
for (const file of ['js/story/lesson.js', 'css/style.css']) {
  test(`新舊檔混用：只有 ${file} 還是 v49，教師黑板三階段照樣扣血、不重複、不顯示開戰鈕`, { timeout: 240000 }, async t => {
    const { page, errors } = await open(t, { rewrite: { [file]: () => v49(file) } });
    await page.waitForFunction(() => preloadState.done);
    await asTeacher(page);
    await page.evaluate(() => {
      $('updateNotice').close();
      S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; save(); showScreen('scr-game'); showBoss();
    });
    const state = () => page.evaluate(() => ({ boss: S.boss, stages: [...S.bossStages].sort(), shards: S.moonShards || 0,
      start: !!$('btnBossBattle') && $('btnBossBattle').getClientRects().length > 0 }));
    const tab = n => page.locator(`[data-boss-phase="${n}"]`).click();
    const solve = [
      async () => { for (const s of ['輸入網址', '查 DNS', '送出請求', '伺服器處理', '回傳 HTML', '畫出畫面']) await page.locator(`[data-seq="${s}"]`).click(); },
      async () => { for (const q of ['q1', 'q2']) await page.locator(`[data-boss-diag="${q}:ok"]`).click(); },
      () => page.locator('[data-boss-html="ok"]').click()
    ];
    assert.deepEqual(await state(), { boss: 100, stages: [], shards: 0, start: false });
    await tab(2); await solve[2]();
    assert.deepEqual(await state(), { boss: 60, stages: [2], shards: 0, start: false });
    await tab(0); await solve[0]();
    assert.deepEqual(await state(), { boss: 30, stages: [0, 2], shards: 0, start: false });
    await tab(1); await solve[1]();
    assert.deepEqual(await state(), { boss: 0, stages: [0, 1, 2], shards: 3, start: false });
    /* 重開黑板再點一輪：已完成的不再扣、不再給 */
    await page.evaluate(() => showBoss());
    for (const n of [0, 1, 2]) { await tab(n); assert.match(await page.locator(`[data-boss-phase="${n}"]`).textContent(), /✓/); }
    assert.deepEqual(await state(), { boss: 0, stages: [0, 1, 2], shards: 3, start: false });
    /* 新 boss.js 的鍵盤監聽遇到舊 game.js 也不可以報錯 */
    for (const key of ['ArrowRight', 'Space', 'z', 'Enter']) await page.keyboard.press(key);
    assert.deepEqual(errors, []);
  });
}

for (const [width, height, touch] of [[1280, 720, false], [740, 360, true], [667, 375, true], [568, 320, true]]) {
  test(`${width}×${height}：答題面板不壓左上血條，提示全開仍看得到題目與選項按鈕`, { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch });
    await start(page);
    await enterBoss(page);
    await page.evaluate(() => T.toAnswer());
    const run = await page.evaluate(async () => {
      const f = T.f, bad = [];
      T.pause();
      const check = async tag => {
        f.shown = null; f.render();
        const u = $('bossUi').getBoundingClientRect(), h = $('domHud').getBoundingClientRect();
        if (u.top < h.bottom && u.left < h.right) bad.push(tag + '：面板壓到左上血條');
        if (u.right > innerWidth + .5 || u.left < -.5) bad.push(tag + '：面板超出左右邊界');
        const btns = [...$('bfChoices').querySelectorAll('button')];
        if (!btns.length) bad.push(tag + '：沒有選項按鈕');
        for (const b of btns) if (b.getBoundingClientRect().height < 43.5) bad.push(tag + '：按鈕小於 44px');
      };
      const reset = stage => { f.resetStage(stage); f.after = null; f.removeCards(); };
      reset(0); f.phase = 'answer'; f.dealSteps(); await check('排序');
      reset(0); f.enterFollowup(); await check('追問');
      reset(1); f.phase = 'answer'; f.diag = null; f.enterDiag(0); await check('診斷');
      reset(2); f.phase = 'answer'; f.dealSteps(); await check('組磚');
      reset(2); f.enterFollowup(); await check('修復');
      for (const [stage, startFn, name] of [[0, () => f.enterFollowup(), '追問'], [1, () => { f.phase = 'answer'; f.diag = null; f.enterDiag(0); }, '診斷'],
        [2, () => f.enterFollowup(), '修復']]) {
        reset(stage); startFn(); f.hintLevel = 3; await check(name + '提示');
      }
      return { bad, places: ['panel'] };
    });
    assert.deepEqual(run.bad.slice(0, 8), [], '共 ' + run.bad.length);
    assert.deepEqual(errors, []);
  });
}

/* ---------- v50 信使四姿勢與骷髏兵 ---------- */
/* 碰撞框相對信使的位置大小（和舊圖相同：-38,-26,76,150），以及新圖的腳底與站高。 */
const geometry = page => page.evaluate(() => {
  const b = battleScene.boss;
  b.body.updateFromGameObject();
  return { body: [b.body.x - b.x, b.body.y - b.y, b.body.width, b.body.height].map(v => Math.round(v * 10) / 10),
    feet: Math.round((b.y + (488 - b.originY * 512) * b.scaleY) * 10) / 10,
    stature: Math.round(442 * b.scaleY * 10) / 10, angle: b.angle };
});
/* 推進到 done 為止，逐格記下貼圖與畫格、碰撞框、腳底。 */
const film = (page, begin, done) => page.evaluate(([begin, done]) => {
  const f = T.f, b = battleScene.boss, shots = [];
  eval(begin);
  for (let i = 0; i < 900 && !eval(done); i++) {
    T.step();
    b.body.updateFromGameObject();
    shots.push({ key: b.texture.key, frame: +b.frame.name, letters: f.letters().length, flip: b.flipX, stage: f.attack?.stage || f.phase,
      body: [b.body.x - b.x, b.body.y - b.y, b.body.width, b.body.height].map(v => Math.round(v)).join(),
      feet: Math.round(b.y + (488 - b.originY * 512) * b.scaleY), angle: b.angle });
  }
  return shots;
}, [begin, done]);
const cuts = shots => shots.map(s => s.key.replace(/^boss-|-v50$/g, '') + s.frame).filter((x, i, a) => x !== a[i - 1]);
const artKeys = ['idle', 'throw', 'charge', 'kneel'].map(n => 'boss-' + n + '-v50');
const loadedArt = page => page.evaluate(keys => ({ textures: keys.filter(k => phaserGame.textures.exists(k)),
  anims: keys.filter(k => phaserGame.anims.exists(k)) }), artKeys);
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));

test('信使四姿勢：出手格對齊信件、衝鋒四格、跪地停末格；腳底貼地、碰撞框與舊圖相同；只在戰場載入、離場釋放', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  assert.deepEqual(await loadedArt(page), { textures: [], anims: [] }, '長廊不載');
  await enterBoss(page);
  assert.deepEqual(await loadedArt(page), { textures: artKeys, anims: artKeys });
  assert.ok(await textureMB(page) < 210, '貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.invulnUntil = Infinity; T.stand(150); });
  const check = (shots, label) => {
    assert.deepEqual([...new Set(shots.map(s => s.body))], ['-38,-26,76,150'], label + ' 碰撞框');
    assert.ok(shots.every(s => Math.abs(s.feet - 470) <= 1), label + ' 腳底 ' + [...new Set(shots.map(s => s.feet))]);
    assert.ok(shots.every(s => s.angle === 0), label + ' 不傾斜');
  };
  const g = await geometry(page);
  assert.deepEqual([g.body, g.feet, g.stature], [[-38, -26, 76, 150], 470, 248]);
  const idle = await film(page, 'f.clearAttack(); f.attack.until = Infinity', 'shots.length >= 90');
  assert.deepEqual([...new Set(cuts(idle))].sort(), ['idle0', 'idle1', 'idle2', 'idle3'], '待機循環');
  check(idle, '待機');
  for (const x of [150, 1100]) { /* 兩個方向 */
    await page.evaluate(x => { T.stand(x); T.f.clearLetters(); T.f.boss.x = 585; T.f.home.x = 585; }, x);
    const letter = await film(page, "f.clearAttack(); f.nextAttack = 'letter'; f.attack.until = 0", "shots.length > 5 && f.attack.type === 'rest'");
    assert.deepEqual(cuts(letter).slice(0, 4), ['throw0', 'throw1', 'throw2', 'throw3'], '投信 ' + cuts(letter));
    const first = letter.find(s => s.letters > 0);
    assert.equal(first.key + first.frame, 'boss-throw-v502', '信件出手那一格是甩出格');
    assert.ok(letter.slice(0, letter.indexOf(first)).every(s => s.key !== 'boss-throw-v50' || s.frame < 2), '出手前只抽信與蓄力');
    assert.ok(letter.filter(s => s.stage === 'wind').every(s => s.flip === x > 585), '面向主角');
    check(letter, '投信');
    await page.evaluate(x => { T.stand(x); T.f.clearLetters(); T.f.boss.x = 585; T.f.home.x = 585; }, x);
    const charge = await film(page, "f.clearAttack(); f.nextAttack = 'charge'; f.attack.until = 0", "shots.length > 5 && f.attack.type === 'rest'");
    assert.deepEqual(cuts(charge).slice(0, 4), ['charge0', 'charge1', 'charge2', 'charge3'], '衝鋒 ' + cuts(charge));
    for (const [stage, frames] of [['wind', [0, 1]], ['dash', [2]], ['stun', [3]]])
      assert.deepEqual([...new Set(charge.filter(s => s.stage === stage && s.key === 'boss-charge-v50').map(s => s.frame))], frames, stage);
    assert.equal(charge.at(-1).key, 'boss-idle-v50');
    check(charge, '衝鋒');
  }
  /* 出招被打斷回待機 */
  await film(page, "f.clearAttack(); f.nextAttack = 'charge'; f.attack.until = 0", 'shots.length >= 10');
  assert.equal(await page.evaluate(() => { T.f.clearAttack(); return battleScene.boss.texture.key; }), 'boss-idle-v50');
  /* 破盾：跪下後整段答題停在末格 */
  const kneel = await film(page, 'T.shatter()', 'shots.length >= 200');
  assert.deepEqual(cuts(kneel), ['kneel0', 'kneel1', 'kneel2', 'kneel3'], '破盾跪地不重播');
  assert.equal(kneel.at(-1).stage, 'brief');
  check(kneel, '破盾');
  /* 重創從後仰重演一次，最後停在低頭 */
  const heavy = await film(page, "f.stage = 2; S.bossStages = [0, 1]; S.boss = 40; f.enterFollowup(); f.submitOption({ option: f.question.options.find(o => o.ok), x: 353 })", "f.phase === 'done'"); /* 光球落下、接住之後才算結束 */
  assert.deepEqual(cuts(heavy), ['kneel0', 'kneel1', 'kneel2', 'kneel3'], '重創');
  assert.equal(heavy.at(-1).stage, 'done');
  check(heavy, '重創與封印');
  await leave(page);
  assert.deepEqual(await loadedArt(page), { textures: [], anims: [] }, '離場釋放');
  /* 再開一局：重新載入、再次釋放 */
  await page.evaluate(() => { S.boss = 100; S.bossStages = []; });
  await enterBoss(page);
  assert.deepEqual(await loadedArt(page), { textures: artKeys, anims: artKeys });
  assert.equal((await geometry(page)).feet, 470);
  await leave(page);
  assert.deepEqual(errors, []);
});

test('信使新圖缺一張：整組退回舊圖，招式照打、碰撞框相同', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t, { block: ['assets/hd50/boss-messenger-charge.webp'] });
  await start(page);
  await enterBoss(page);
  await page.evaluate(() => { battleScene.invulnUntil = Infinity; T.stand(150); });
  const body = () => page.evaluate(() => { const b = battleScene.boss; b.body.updateFromGameObject();
    return [b.body.x - b.x, b.body.y - b.y, b.body.width, b.body.height].map(v => Math.round(v)); });
  assert.deepEqual(await body(), [-38, -26, 76, 150]);
  for (const type of ['letter', 'charge']) {
    const shots = await film(page, `f.clearAttack(); f.nextAttack = '${type}'; f.attack.until = 0`, "shots.length > 5 && f.attack.type === 'rest'");
    assert.ok(shots.every(s => /^boss-\w+-motion$/.test(s.key)), type + ' ' + [...new Set(shots.map(s => s.key))]);
  }
  const shots = await film(page, 'T.shatter()', 'shots.length >= 100');
  assert.equal(shots.at(-1).stage, 'brief');
  assert.ok(shots.every(s => /^boss-\w+-motion$/.test(s.key)));
  await leave(page);
  assert.deepEqual(errors, []);
});

/* 每張骷髏動作圖逐格量最低與左右邊的不透明像素 */
const skeletonCells = page => page.evaluate(() => {
  const out = {};
  for (const act of ['walk', 'attack', 'hurt']) {
    const tex = battleScene.textures.get(battleScene.mobSheets.sk[act]), c = tex.getSourceImage(), g = c.getContext('2d');
    out[act] = Object.values(tex.frames).filter(f => f.name !== '__BASE').map(f => {
      const d = g.getImageData(f.cutX, f.cutY, f.cutWidth, f.cutHeight).data;
      let low = 0, edge = 0;
      for (let y = 0; y < f.cutHeight; y++) for (let x = 0; x < f.cutWidth; x++) if (d[(y * f.cutWidth + x) * 4 + 3] > 128) {
        low = Math.max(low, y); if (x === 0 || x === f.cutWidth - 1) edge++;
      }
      return { gap: f.cutHeight - 1 - low, edge };
    });
  }
  return out;
});

for (const missing of [false, true]) {
  test(missing ? '骷髏新圖缺檔：借用石像鬼舊圖，照常走動' : '骷髏兵用新圖：高度 128、腳底貼地、走路與攻擊不切邊；石像鬼不變', { timeout: 300000 }, async t => {
    const { page, errors } = await open(t, { block: ['assets/hd97/foes/foe-skeleton-s.webp', 'assets/hd81/foe-gargoyle-s.webp', ...(missing ? ['assets/hd50/enemy-skeleton.webp'] : [])] /* v81 動作圖集載不到時的退路；圖集本身在 foes-v81 驗 */ });
    await start(page);
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.getData('pre') === 'sk' && m.body.blocked.down || m.getData('pre') === 'sk'));
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const s = battleScene, mobs = s.mobs.getChildren();
      const src = k => s.textures.get(k).getSourceImage();
      const sk = mobs.find(m => m.getData('pre') === 'sk'), gargoyle = mobs.find(m => m.getData('pre') === 'gargoyle');
      sk.body.updateFromGameObject();
      return { size: [src('skeleton').width, src('skeleton').height], shared: src('skeleton') === src('enemy-gargoyle'),
        same: s.mobSheets.sk.walk === s.mobSheets.gargoyle.walk, height: sk.displayHeight,
        body: [sk.body.width, sk.body.height, sk.body.center.x - sk.x, sk.body.bottom - (sk.y + sk.displayHeight / 2)].map(v => Math.round(v)),
        floor: Math.round(sk.y + sk.displayHeight / 2 - GROUND_Y), gargoyle: gargoyle && [gargoyle.displayHeight, gargoyle.frame.width] };
    });
    assert.equal(info.height, 128);
    assert.deepEqual(info.body, [46, 80, 0, 0]);
    assert.ok(Math.abs(info.floor) <= 2, '腳底 ' + info.floor);
    if (missing) assert.ok(info.shared);
    else {
      assert.deepEqual([info.size, info.shared, info.same], [[410, 700], false, false]);
      for (const [act, frames] of Object.entries(await skeletonCells(page))) {
        assert.equal(frames.length, 6, act);
        assert.ok(frames.every(f => f.gap <= 3), act + ' 腳底 ' + JSON.stringify(frames));
        assert.ok(frames.every(f => !f.edge), act + ' 切邊 ' + JSON.stringify(frames));
      }
    }
    assert.ok(await textureMB(page) < 210);
    assert.deepEqual(errors, []);
  });
}

test('戰場新圖還沒載完就離場或回黑板：不會跳回戰場，圖不留下', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await page.route('**/assets/hd50/boss-*', async route => { await new Promise(r => setTimeout(r, 600)); await route.fallback(); });
  for (const action of ['quitBossArena()', 'returnBossToBoard()']) {
    if (action === 'returnBossToBoard()') {
      await asTeacher(page); /* v82 僅教師可回黑板，學生一律進戰場 */
      await page.evaluate(() => { T.wake(); showBoss(); startBossBattle(); });
    } else {
      await page.evaluate(() => { T.wake(); showBoss(); });
    }
    assert.ok(await page.evaluate(action => { const loading = phaserGame.scene.getScene('Explore').load.isLoading(); eval(action); return loading; }, action), '趁載入中離開');
    await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body);
    assert.deepEqual(await page.evaluate(() => [bossArenaOn, $('bossUi').hidden, $('scr-game').classList.contains('boss-mode')]), [false, true, false], action);
    assert.deepEqual(await loadedArt(page), { textures: [], anims: [] });
  }
  assert.deepEqual(errors, []);
});

test('v63 急速狼衝在 Boss 場衝得到：起點按住就能撞傷信使並彈回；咒卷、赤焰、突進都傷不到', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t);
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    await start(page, job);
    await page.evaluate(() => grantAbility('wolf', 'test'));
    await enterBoss(page);
    const r = await page.evaluate(async () => {
      const s = battleScene, f = T.f, out = {};
      const wolf = () => { s.hp = s.maxhp; s.invulnUntil = 0; s.mana = 100; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
        BattleInput.wolf = true; s.transform('狼'); };
      const end = async () => { BattleInput.wolf = false; await T.until(() => s.form === '人' && f.grounded()); await T.sleep(500); };
      /* 從開場位置直接衝向信使 */
      T.hold(); await T.until(() => Math.abs(s.boss.x - BOSS_ARENA.bossX) < 3);
      T.stand(BOSS_ARENA.heroX, 1); wolf(); const shield = f.shield;
      await T.until(() => s.autoForm?.bounce || s.form !== '狼', 3000);
      out.ram = [s.form, s.maxhp - s.hp, f.shield < shield, s.hero.x < s.boss.x]; await end();
      /* 急速途中迎面來襲：從右側牆邊往左衝，信使移開 */
      for (const kind of ['scroll', 'flame', 'charge']) {
        T.hold(); s.boss.body.enable = false; s.boss.setPosition(300, 340); T.stand(1120, -1); wolf();
        await T.until(() => s.autoForm?.rush, 3000);
        const x = s.hero.x;
        if (kind === 'charge') { s.boss.setPosition(x - 60, GROUND_Y - 100); f.attack = { type: 'charge', stage: 'dash', start: T.now, dir: 1, hit: false }; T.step(); out.charged = f.attack?.hit; }
        else f.throwLetter({ x: x - 120, y: kind === 'flame' ? GROUND_Y - BOSS_RULE.lowHeight : s.hero.body.center.y }, 0, kind === 'flame');
        const thrown = f.letters().length;
        for (let i = 0; i < 8; i++) T.step();
        out[kind] = [s.form, s.maxhp - s.hp]; out[kind + 'Hit'] = thrown - f.letters().length; await end(); f.clearLetters();
        s.boss.body.enable = true;
      }
      return out;
    });
    const m = job + JSON.stringify(r);
    assert.deepEqual(r.ram, ['狼', 0, true, true], m);
    assert.equal(r.charged, true, m);
    assert.equal(r.scrollHit, 1, m); /* 赤焰判定很窄，急速有時整個跑過去 */
    assert.deepEqual([r.scroll, r.flame, r.charge], [['狼', 0], ['狼', 0], ['狼', 0]], m);
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

test('v82 B3 連中兩次才再提醒：突進／咒卷／赤焰皆以實際扣血為準、每次最多算一次、閃避與無敵歸零、復活重置', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t);
  await start(page); await enterBoss(page);
  const res = await page.evaluate(() => {
    const s = battleScene, f = T.f, out = {};
    f.warnCounts = { low: 2, letter: 2, charge: 2, stun: 2 };
    f.hitStreak = { low: 0, letter: 0, charge: 0 };
    // 1) 咒卷與赤焰：無敵撞到不累計，實際扣血連中兩次才提醒，閃避／擊碎歸零，單發不重算
    const fakeLetter = (urgent, took) => {
      const l = { isBossLetter: true, urgent, resolved: false };
      f.resolveLetter(l, took);
      f.resolveLetter(l, true); // 重複呼叫不得再加
      return f.hitStreak[urgent ? 'low' : 'letter'];
    };
    out.lowInvuln = fakeLetter(true, false);
    out.lowHit1 = fakeLetter(true, true);
    out.lowDodge = fakeLetter(true, false);
    out.lowHitA = fakeLetter(true, true);
    out.lowHitB = fakeLetter(true, true);
    out.lowShouldWarn = f.shouldWarn('low');
    f.warnShownKey = ''; f.attack = { start: 991 }; f.triggerWarn('low', '貼地赤焰！跳起來', 500, 300);
    out.lowAfterWarn = f.hitStreak.low;

    out.letHit1 = fakeLetter(false, true);
    out.letHit2 = fakeLetter(false, true);
    out.letShouldWarn = f.shouldWarn('letter');
    out.letBreak = fakeLetter(false, false);

    // 2) 突進：無敵撞到不累計且歸零；實際扣血單次衝刺只算 1；連中兩次才提醒；閃過歸零
    const runDash = (hit, invuln) => {
      s.hp = s.maxhp; s.invulnUntil = invuln ? s.time.now + 5000 : 0; s.hurtUntil = 0;
      const wall = f.wall(1);
      f.boss.setPosition(hit ? s.hero.x : wall - 10, GROUND_Y - 100);
      if (!hit) f.boss.x = wall - 5;
      f.attack = { type: 'charge', stage: 'dash', start: s.time.now + Math.random(), dir: 1, hit: false };
      if (hit) f.updateAttack(s.time.now, 16);
      f.boss.x = wall + 5;
      f.updateAttack(s.time.now + 16, 16);
      return f.hitStreak.charge;
    };
    out.chargeInvuln = runDash(true, true);
    out.chargeHit1 = runDash(true, false);
    out.chargeMiss = runDash(false, false);
    out.chargeHitA = runDash(true, false);
    out.chargeHitB = runDash(true, false);
    out.chargeShouldWarn = f.shouldWarn('charge');

    // 3) 復活重置 warnCounts 與 hitStreak
    f.onHeroRevive();
    out.revive = { warn: { ...f.warnCounts }, streak: { ...f.hitStreak } };
    return out;
  });
  assert.deepEqual(res, {
    lowInvuln: 0, lowHit1: 1, lowDodge: 0, lowHitA: 1, lowHitB: 2, lowShouldWarn: true, lowAfterWarn: 0,
    letHit1: 1, letHit2: 2, letShouldWarn: true, letBreak: 0,
    chargeInvuln: 0, chargeHit1: 1, chargeMiss: 0, chargeHitA: 1, chargeHitB: 2, chargeShouldWarn: true,
    revive: { warn: { low: 0, letter: 0, charge: 0, rain: 0, rebound: 0, stun: 0 }, streak: { low: 0, letter: 0, charge: 0, rain: 0, rebound: 0, stun: 0 } }
  });
  assert.deepEqual(errors, []);
});

/* ===== v94 壓軸招式：咒卷雨（第二階段起）、折返突進（第三階段） ===== */
/* 直接叫出指定招式；第三階段走抽牌袋，前兩階段走固定順序 */
const installCast = page => page.evaluate(() => {
  T.cast = async type => {
    const f = T.f;
    f.clearLetters(); f.clearAttack(); if (f.stage === 2) f.bag = [type]; else f.nextAttack = type;
    f.attack.until = 0;
    await T.until(() => f.attack?.type === type);
  };
  T.ready = async () => {
    const s = battleScene;
    await T.until(() => !s.dead && s.time.now >= Math.max(s.hurtUntil, s.atkPoseUntil) && T.f.grounded());
  };
});

test('不指定出招、不動手：第二階段一定下咒卷雨、第三階段一定折返突進，看過之前護盾打不穿', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  for (const [stages, move] of [[[0], 'rain'], [[0, 1], 'rebound']]) {
    await startAt(page, stages);
    await enterBoss(page);
    const run = await page.evaluate(async move => {
      const s = battleScene, f = T.f; s.invulnUntil = Infinity; T.stand(300);
      f.seen.add('letter').add('charge'); f.shield = 1;
      f.lastShieldHit = -Infinity; s.damageBoss(50, 1, false);
      const held = [f.shield, f.phase], t0 = s.time.now;
      await T.until(() => f.seen.has(move), 30000);
      const sec = (s.time.now - t0) / 1000;
      f.lastShieldHit = -Infinity; s.damageBoss(50, 1, false);
      return { held, sec, shield: f.shield, max: f.shieldMax };
    }, move);
    assert.deepEqual(run.held, [1, 'break'], move + ' 還沒看過：停在 1');
    assert.equal(run.shield, 0, move + ' 看過之後打得破');
    assert.equal(run.max, move === 'rain' ? 80 : 100);
    assert.ok(run.sec < 16, `${move} 開打 ${run.sec.toFixed(1)} 秒內出現`);
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

test('咒卷雨與折返突進：三職業站著不動會中、照提示躲完全不中', { timeout: 600000 }, async t => {
  const { page, errors } = await open(t);
  for (const [job, gender] of [['builder', '男版'], ['appraiser', '女版'], ['mechanic', '男版']]) {
    await start(page, job, gender);
    await startAt(page, [0]);
    await enterBoss(page);
    await installCast(page);
    const rain = await page.evaluate(async () => {
      const s = battleScene, f = T.f, R = BOSS_RULE, out = { stand: [], dodge: [] };
      for (const x of [200, 290, 430, 585, 760, 905, 970]) {
        /* 站著不動 */
        await T.ready(); T.stand(x); s.invulnUntil = 0; s.hp = s.maxhp;
        await T.cast('rain');
        await T.until(() => f.attack.wave === 1);
        out.stand.push(s.maxhp - s.hp);
        /* 照提示：走到光柱中間的空隙，第二波換到剛才的光柱位置 */
        await T.ready(); T.stand(x); s.invulnUntil = 0; s.hp = s.maxhp;
        await T.cast('rain');
        const a = f.attack;
        await T.until(() => {
          if (f.attack !== a || a.stage === 'breath') { BattleInput.axisX = 0; return true; }
          const half = R.rainHalf + 23 + 8;
          if (a.cols.every(c => Math.abs(c - s.hero.x) >= half)) { BattleInput.axisX = 0; return false; }
          const spot = f.rainColumns(1 - (a.wave ? 1 - a.parity : a.parity))
            .sort((p, q) => Math.abs(p - s.hero.x) - Math.abs(q - s.hero.x))[0];
          BattleInput.axisX = Math.sign(spot - s.hero.x);
          return false;
        });
        out.dodge.push(s.maxhp - s.hp);
        await T.until(() => f.attack.type === 'rest');
      }
      return out;
    });
    assert.deepEqual(rain.stand, Array(7).fill(12), job + ' 站著會中');
    assert.deepEqual(rain.dodge, Array(7).fill(0), job + ' 躲得掉');
    await leave(page);

    await startAt(page, [0, 1]);
    await enterBoss(page);
    await installCast(page);
    const rebound = await page.evaluate(async () => {
      const s = battleScene, f = T.f, out = { stand: [], jump: [] };
      for (const [bossX, x] of [[880, 340], [880, 560], [880, 760], [250, 420], [250, 700]]) {
        await T.ready(); T.stand(x); s.invulnUntil = 0; s.hp = s.maxhp; s.boss.x = f.home.x = bossX;
        await T.cast('rebound');
        await T.until(() => f.attack.stage === 'turn');
        await T.ready(); T.stand(x); s.invulnUntil = 0; s.hp = s.maxhp; /* 只量折返那一下 */
        await T.until(() => f.attack.stage === 'stun');
        out.stand.push(s.maxhp - s.hp);
        await T.until(() => f.attack.type === 'rest');

        await T.ready(); T.stand(x); s.invulnUntil = 0; s.hp = s.maxhp; s.boss.x = f.home.x = bossX;
        await T.cast('rebound');
        const a = f.attack, step = T.player(); /* 照提示跳：遠的看衝過來才跳，貼身的看蓄力尾聲先跳 */
        await T.until(() => { if (a.stage === 'stun') return true; step(); return false; });
        BattleInput.jump = false;
        out.jump.push(s.maxhp - s.hp);
        await T.until(() => f.attack.type === 'rest');
      }
      return out;
    });
    assert.deepEqual(rebound.stand, Array(5).fill(18), job + ' 折返站著會中');
    assert.deepEqual(rebound.jump, Array(5).fill(0), job + ' 跳兩次躲得掉');
    await leave(page);
  }
  assert.deepEqual(errors, []);
});

for (const [width, height] of [[844, 390], [740, 360], [667, 375]]) {
  test(`${width}×${height} 觸控：咒卷雨空隙至少 140、第二波落在剛才的空隙、落點不被觸控鍵蓋住`, { timeout: 180000 }, async t => {
    const { page, errors } = await open(t, { viewport: { width, height }, touch: true });
    await start(page);
    await enterBoss(page);
    const run = await page.evaluate(() => {
      const s = battleScene, f = T.f, R = BOSS_RULE, waves = [0, 1].map(p => f.rainColumns(p));
      const c = s.game.canvas.getBoundingClientRect(), kx = c.width / s.scale.width, ky = c.height / s.scale.height;
      const keys = [...document.querySelectorAll('#scr-game .skill, #joyBase')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const covered = waves.flat().filter(x => keys.some(el => {
        /* 觸控鍵是圓的：量落點圈到鍵心的距離 */
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const px = Math.min(Math.max(cx, c.left + (x - R.rainHalf) * kx), c.left + (x + R.rainHalf) * kx);
        const py = Math.min(Math.max(cy, c.top + (GROUND_Y - 8) * ky), c.top + (GROUND_Y + 14) * ky);
        return Math.hypot(px - cx, py - cy) < r.width / 2;
      }));
      return { waves, half: R.rainHalf, keys: keys.length, covered };
    });
    for (const cols of run.waves) {
      assert.equal(cols.length, 4);
      for (let i = 1; i < 4; i++) assert.ok(cols[i] - cols[i - 1] - 2 * run.half >= 140, '空隙 ' + cols);
    }
    const [a, b] = run.waves;
    assert.deepEqual(b.slice(0, 3), [0, 1, 2].map(i => (a[i] + a[i + 1]) / 2), '第二波落在第一波的空隙中央');
    assert.ok(run.keys >= 4, '量得到觸控鍵');
    assert.deepEqual(run.covered, [], '落點不被蓋住');
    assert.deepEqual(errors, []);
  });
}

test('折返突進第二下才撞暈；撞暈較久；唸咒中護盾變硬、喘氣時是破綻；減少動態照常', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await startAt(page, [0, 1]);
  await enterBoss(page);
  await installCast(page);
  for (const reduced of [false, true]) {
    const run = await page.evaluate(async reduced => {
      const s = battleScene, f = T.f; s.fxReduced = reduced; s.invulnUntil = Infinity; T.stand(520);
      s.boss.x = f.home.x = 880;
      await T.cast('rebound');
      const a = f.attack, stages = [], at = [];
      await T.until(() => {
        if (stages.at(-1) !== a.stage) { stages.push(a.stage); at.push([s.time.now, Math.round(s.boss.x), a.dir, f.seen.has('rebound')]); }
        return f.attack !== a;
      });
      const hit = () => { f.lastShieldHit = -Infinity; const before = f.shield; s.damageBoss(50, 1, false); return before - f.shield; };
      T.sawAll(); f.shield = f.shieldMax;
      f.clearAttack(); f.attack.until = Infinity;
      const caps = { normal: hit() };
      await T.cast('rain'); caps.casting = hit();
      await T.until(() => f.attack.stage === 'breath'); caps.breath = hit();
      await T.until(() => f.attack.type === 'rest');
      return { stages, at, caps, rain: f.rain.length, end: s.time.now };
    }, reduced);
    assert.deepEqual(run.stages.slice(0, 5), ['wind', 'dash', 'turn', 'dash', 'stun'], '第一次到牆不撞暈');
    const [wind, dash, turn, back, stun] = run.at;
    assert.deepEqual([turn[1], turn[2], turn[3]], [250, 1, false], '在左牆轉身、折返衝刺起步前還不算看過');
    assert.ok(back[3] && stun[1] === 880, '衝回右牆才撞暈');
    assert.ok(Math.abs(back[0] - turn[0] - 560) <= 20, '短預告 ' + (back[0] - turn[0]));
    const stunned = await page.evaluate(() => BOSS_RULE.reboundStun);
    assert.equal(stunned, 1100);
    assert.deepEqual(run.caps, { normal: 6, casting: 3, breath: 10 });
    assert.equal(run.rain, 0);
    await page.evaluate(() => T.f.startStage(2)); /* 下一輪重來 */
  }
  assert.deepEqual(errors, []);
});

test('咒卷雨與折返途中倒下、暫停、離場：不留圖、紅光與提示，暫停回來不會瞬間砸下', { timeout: 300000 }, async t => {
  const { page, errors } = await open(t);
  await start(page);
  await startAt(page, [0, 1]);
  const scrolls = () => page.evaluate(() => battleScene.children.list.filter(o => /^fx-boss-/.test(o.texture?.key)).length);
  await enterBoss(page);
  await installCast(page);
  for (const [type, stage] of [['rain', 'wind'], ['rain', 'fall'], ['rebound', 'turn']]) {
    const run = await page.evaluate(async ([type, stage]) => {
      const s = battleScene, f = T.f;
      await T.ready(); s.invulnUntil = Infinity; T.stand(430); s.boss.x = f.home.x = 880;
      await T.cast(type);
      await T.until(() => f.attack.stage === stage);
      s.invulnUntil = 0; s.hp = 1; s.hurtHero(10, s.hero.x + 40);
      const out = [s.dead, f.attack.type, f.rain.length, f.warn.visible, f.fx.commandBuffer.length];
      await T.until(() => !s.dead);
      return out;
    }, [type, stage]);
    assert.deepEqual(run, [true, 'rest', 0, false, 0], type + '/' + stage);
    assert.equal(await scrolls(), 0, type + '/' + stage + ' 不留咒卷圖');
  }
  /* 唸咒中暫停 2 秒：回來仍在預告，沒有直接砸下 */
  await page.evaluate(async () => {
    const s = battleScene; T.wake(); s.invulnUntil = Infinity; T.stand(430);
    await T.cast('rain');
    await T.until(() => s.time.now - T.f.attack.start > 300);
    T.f.togglePause();
  });
  await page.waitForTimeout(2000);
  await page.evaluate(() => T.f.togglePause());
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => [T.f.attack.type, T.f.attack.stage, battleScene.time.now - T.f.attack.start < 800]);
  assert.deepEqual(after, ['rain', 'wind', true]);
  /* 落下途中離場，再進來是乾淨的 */
  await page.evaluate(async () => { await T.until(() => T.f.rain.length === 4); });
  await leave(page);
  await enterBoss(page);
  assert.deepEqual(await page.evaluate(() => [T.f.rain.length, T.f.warn.visible, T.f.attack.type]), [0, false, 'rest']);
  assert.equal(await scrolls(), 0);
  await leave(page);
  assert.deepEqual(errors, []);
});

test('三職業一般打法（不變身、不二段跳、沒有特殊裝備）：三階段都打得贏，新招不會中', { timeout: 900000 }, async t => {
  const { page, errors } = await open(t);
  for (const [job, gender] of [['builder', '女版'], ['appraiser', '男版'], ['mechanic', '女版']]) {
    await start(page, job, gender);
    for (const stages of [[], [0], [0, 1]]) {
      await startAt(page, stages);
      await enterBoss(page);
      const run = await page.evaluate(async () => {
        const s = battleScene, f = T.f, t0 = s.time.now, step = T.player(); let hp = s.hp, died = false; const hurt = [];
        await T.until(() => {
          if (s.hp < hp) hurt.push(f.attack?.type);
          hp = s.hp; died ||= s.dead;
          if (f.phase !== 'break') return true;
          step(); return false;
        }, 90000);
        BattleInput.axisX = 0; BattleInput.jump = false;
        return { sec: (s.time.now - t0) / 1000, died, hurt, seen: [...f.seen], stage: f.stage };
      });
      t.diagnostic(`${job} 第${run.stage + 1}階段 ${run.sec.toFixed(1)} 秒，挨打 ${run.hurt}`);
      assert.equal(run.died, false, job + ' 打得贏');
      assert.ok(!run.hurt.includes('rain') && !run.hurt.includes('rebound'), job + ' 新招躲得掉 ' + run.hurt);
      assert.ok(run.stage === 0 || run.seen.includes(run.stage === 1 ? 'rain' : 'rebound'));
      await leave(page);
    }
  }
  assert.deepEqual(errors, []);
});
