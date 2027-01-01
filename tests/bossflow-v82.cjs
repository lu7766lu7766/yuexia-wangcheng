/* v82 最終 Boss 流程：學生直進戰場無黑板捷徑、三階段點選作答打通、缺資源不退回黑板、教師版黑板保留、撞暈提醒限前兩次 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
console.log('受測目錄：', ROOT);

const PW = 'Test-pass 99', SALT = '00112233445566778899aabbccddeeff';
const KEY = JSON.stringify({ salt: SALT, rounds: 1000, hash: crypto.pbkdf2Sync('testpass99', Buffer.from(SALT, 'hex'), 1000, 32, 'sha256').toString('hex') });
const teacherSource = fs.readFileSync(path.join(ROOT, 'js/story/teacher.js'), 'utf8');

async function open(t, { w = 1280, h = 720, touch = false, block = [] } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !block.length) errors.push(m.text()); });
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') return route.fulfill({ contentType: 'text/csv', body: '' });
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (block.includes(file)) return route.abort();
    if (file === 'js/story/teacher.js') return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: teacherSource.replace(/\/\*KEY\*\/.*?\/\*KEY\*\//, KEY) });
    const full = path.join(ROOT, file);
    return fs.existsSync(full) ? route.fulfill({ path: full }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(() => typeof preloadState !== 'undefined' && preloadState.done, null, { timeout: 30000 });
  return page;
}

async function enterReady(page) {
  await page.evaluate(async () => {
    await showSelect(); pickJob('builder'); pickGender('女版');
    S.tutorialDone = true; FOES.off = true; S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; save();
    startGame();
  });
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 30000 });
}

test('v82 學生端沒有黑板捷徑：呼叫 showBoss 直進戰場；缺資源時顯示重載/回長廊而不退回黑板', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enterReady(page);
  await page.evaluate(() => showBoss());
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && bossArenaOn, null, { timeout: 30000 });
  const r = await page.evaluate(() => ({
    viewBossHidden: document.getElementById('view-boss').classList.contains('hidden'),
    boardButtons: document.querySelectorAll('#bossInteractiveHost button').length,
    topVis: !document.getElementById('bossTop').hidden,
    menuBtnVis: getComputedStyle(document.getElementById('btnMenu')).display !== 'none',
    oldBtnsGone: !document.getElementById('bfPause') && !document.getElementById('bfBoard') && !document.getElementById('bfLeave'),
  }));
  assert.deepEqual(r, { viewBossHidden: true, boardButtons: 0, topVis: true, menuBtnVis: true, oldBtnsGone: true });

  // 缺題庫資源（攔截 boss.js）→ 絕不退回黑板，顯示 #bossMissingPanel
  const bare = await open(t, { block: ['js/foes/boss.js'] });
  await bare.evaluate(async () => {
    await showSelect(); pickJob('builder'); pickGender('男版');
    S.tutorialDone = true; FOES.off = true; S.lit = ROOMS.map(r => r.id); S.boss = 100; S.bossStages = []; save();
    startGame();
  });
  await bare.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await bare.evaluate(() => showBoss());
  const miss = await bare.evaluate(() => ({
    modalOpen: !document.getElementById('bossMissingPanel').classList.contains('hidden'),
    viewBossHidden: document.getElementById('view-boss').classList.contains('hidden'),
    boardButtons: document.querySelectorAll('#bossInteractiveHost button').length,
    bossHp: S.boss,
  }));
  assert.deepEqual(miss, { modalOpen: true, viewBossHidden: true, boardButtons: 0, bossHp: 100 });
  await bare.evaluate(() => closeBossMissing());
  assert.equal(await bare.evaluate(() => document.getElementById('bossMissingPanel').classList.contains('hidden')), true);
});

test('v82 學生三階段實戰點選作答打通 Boss（含鍵盤 Digit 選擇、暫停選單、撞暈提醒限前兩次）', { timeout: 120000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  await enterReady(page);
  await page.evaluate(() => showBoss());
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });

  // 暫停與離場進右上選單，學生版看不到返回黑板
  await page.click('#btnMenu');
  const menuState = await page.evaluate(() => ({
    open: !document.getElementById('pausePanel').classList.contains('hidden'),
    isBoss: document.getElementById('pausePanel').classList.contains('is-boss'),
    boardVis: !!document.getElementById('menuBossBoard').getClientRects().length,
    paused: battleScene.bossFight.userPaused,
  }));
  assert.deepEqual(menuState, { open: true, isBoss: true, boardVis: false, paused: true });
  await page.click('#menuBossResume');
  assert.equal(await page.evaluate(() => battleScene.bossFight.userPaused), false);
  // 戰鬥中也能調音量與按鍵；關掉設定後要能接著打，不能停在暫停
  await page.click('#btnMenu');
  const items = () => page.evaluate(() => [...document.querySelectorAll('#menuNav button')].filter(b => b.getClientRects().length).map(b => b.id || b.textContent));
  assert.deepEqual(await items(), ['menuBossResume', 'menuBossLeave', 'menuSystem']);
  await page.click('#menuSystem');
  assert.deepEqual(await items(), ['menuSettings', '操作說明', 'btnMute', '返回']);
  await page.click('#menuSettings');
  assert.deepEqual(await page.evaluate(() => [$('settingsPanel').classList.contains('hidden'), battleScene.scene.isPaused()]), [false, true]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/boss-settings.png' });
  await page.click('#settingsClose');
  await page.waitForFunction(() => !battleScene.scene.isPaused() && !battleScene.bossFight.userPaused);

  // 撞暈提醒只在前兩次顯示
  const stunCheck = await page.evaluate(() => {
    const f = battleScene.bossFight;
    f.warnCounts.stun = 0; f.hitStreak = { low: 0, letter: 0, charge: 0 };
    const shown = [];
    for (let i = 0; i < 3; i++) {
      f.attack = { type: 'charge', stage: 'stun', start: 1000 + i * 100 };
      f.triggerWarn('stun', '✶ 撞暈了 ✶', 500, 200);
      shown.push(f.warn.visible);
    }
    return shown;
  });
  assert.deepEqual(stunCheck, [true, true, false]);

  // 推進三階段完整答題（用實際點擊按鈕完成）
  const clickChoice = async matcher => {
    const idx = await page.evaluate(src => {
      const re = new RegExp(src);
      const btns = [...document.querySelectorAll('#bfChoices button')];
      return btns.findIndex(b => re.test(b.textContent));
    }, matcher);
    assert.ok(idx >= 0, `找不到符合 ${matcher} 的選項`);
    await page.locator('#bfChoices button').nth(idx).click();
  };

  for (let stage = 0; stage < 3; stage++) {
    await page.evaluate(() => {
      const f = battleScene.bossFight;
      battleScene.invulnUntil = Infinity;
      f.enterAnswer();
    });
    await page.waitForFunction(() => !document.getElementById('bossUi').hidden && battleScene.bossFight.phase === 'answer');

    if (stage === 0) {
      const steps = await page.evaluate(() => battleScene.bossFight.bank.order.steps);
      for (const s of steps) {
        await clickChoice('^\\d+\\.\\s*' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
      }
      await page.locator('#bfSubmit').click();
    } else if (stage === 1) {
      const nq = await page.evaluate(() => battleScene.bossFight.bank.diagnosis.questions.length);
      for (let q = 0; q < nq; q++) {
        const ans = await page.evaluate(() => battleScene.bossFight.diag.answers.find(o => o.ok).text);
        await clickChoice(ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const why = await page.evaluate(() => battleScene.bossFight.diag.reasons.find(o => o.ok).text);
        await clickChoice(why.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        await page.locator('#bfSubmit').click();
      }
    } else {
      const ans = await page.evaluate(() => battleScene.bossFight.bank.html.answer);
      for (const brick of ans) {
        await clickChoice('^\\d+\\.\\s*' + brick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$');
      }
      await page.locator('#bfSubmit').click();
    }

    // 情境追問
    await page.waitForFunction(() => battleScene.bossFight.phase === 'followup', null, { timeout: 10000 });
    const okText = await page.evaluate(() => battleScene.bossFight.question.options.find(o => o.ok).text);
    await clickChoice(okText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } if (Cutscene.el) Cutscene.finish(); return battleScene.bossFight.phase === 'done'; }, null, { timeout: 30000 });
    if (stage < 2) {
      await page.waitForFunction(() => !document.getElementById('bfConfirm').disabled, null, { timeout: 5000 });
      await page.locator('#bfConfirm').click();
      await page.waitForFunction(s => battleScene.bossFight.stage === s && battleScene.bossFight.phase === 'break', stage + 1);
    }
  }

  const finalState = await page.evaluate(() => ({ hp: S.boss, stages: S.bossStages, seal: hasSeal(), pips: [...document.querySelectorAll('#btPips i.is-done')].length }));
  assert.deepEqual(finalState, { hp: 0, stages: [0, 1, 2], seal: true, pips: 3 });
});

test('v82 教師版保留黑板與返回黑板按鈕', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.click('#btnTeacher');
  await page.fill('#teacherPw', PW);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.getElementById('teacherEnter').disabled);
  await page.evaluate(() => closeTeacher());
  await enterReady(page);
  await page.evaluate(() => showBoss());
  const board = await page.evaluate(() => ({
    viewBossVisible: !document.getElementById('view-boss').classList.contains('hidden'),
    hasBtns: document.querySelectorAll('#bossInteractiveHost button').length > 0,
    hasTools: !!document.querySelector('.boss-teacher-tools')?.getClientRects().length,
  }));
  assert.deepEqual(board, { viewBossVisible: true, hasBtns: true, hasTools: true });
});
