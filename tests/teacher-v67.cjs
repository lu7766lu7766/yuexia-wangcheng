/* 移除密碼登入與全班課堂工具後的驗證：舊入口已刪、舊存檔讀得進來、學生功能完整 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { seed } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  if (seed) await page.addInitScript(s => {
    for (const [k, v] of Object.entries(s.local || {})) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(s.session || {})) sessionStorage.setItem(k, v);
  }, seed);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}

test('舊的密碼登入、課堂工具與主選單？圖示都已移除；操作說明整頁移除（使用者 2027-01-02）', { timeout: 60000 }, async t => {
  const page = await open(t);
  const removed = await page.evaluate(() => ({
    selectors: ['#btnTeacher', '#teacherBadge', '#teacherPanel', '#menuTeach', '#menuBossBoard', '.menu-class',
      '.boss-teacher-tools', '#diceOut', '#expSeat', '#relicPanel', '#seatMin', '#seatMax', '#mobileTimer', '#gameTimer', '#csvFile']
      .filter(s => document.querySelector(s)),
    globals: ['openTeacher', 'closeTeacher', 'renderTeacher', 'teacherLogin', 'teacherLeave', 'rollDice', 'addExp', 'newLesson',
      'bossSubmit', 'bossUndoSubmit', 'timerStart', 'timerStop', 'exportCSV', 'importCSV', 'teacherRelic', 'teacherShards',
      'renderRelicPanel', 'toggleTransformMode', 'teleportDemo', 'teleportGate', 'returnBossToBoard']
      .filter(n => typeof window[n] !== 'undefined'),
    helpIconInTitle: !!document.querySelector('.title-tools button[aria-label="操作說明"]'),
    role: document.body.dataset.role,
    isTeacher: Teacher.is(),
    isTrial: Teacher.trial(),
  }));
  assert.deepEqual(removed, { selectors: [], globals: [], helpIconInTitle: false, role: 'student', isTeacher: false, isTrial: false });
  assert.equal(fs.existsSync(path.join(ROOT, 'tools/teacher-password.cjs')), false);

  await page.click('#btnTitleSettings');
  assert.equal(await page.locator('#settingsPanel').isVisible(), true);
  assert.equal(await page.locator('#keyReset').isVisible(), true, '鍵位設定照常在');
  assert.equal(await page.evaluate(() => !!document.querySelector('#helpPanel, #btnSettingsHelp') || typeof toggleHelp !== 'undefined' || document.body.textContent.includes('操作說明')), false);
});

test('舊的教師存檔讀進來當成一般存檔，EXP/座號等舊欄位不遺失；學生線索與月光碎片升級正常', { timeout: 60000 }, async t => {
  const oldSave = {
    job: 'mechanic', gender: '女版', cls: '301', started: true,
    classes: {
      '301': {
        lit: ['pro-01'], exp: { '7': 8 }, log: [['2026-12-20', '301', '7', '城門', '開口回答', 2]],
        clues: ['舊線索'], boss: 100, bossStages: [], used: [7], skipped: [], seatMin: 1, seatMax: 35,
        bossSubmit: { done: true, rate: 50, threshold: 80, before: 100, damage: 50 },
        relics: { wolf: true, mist: false, bat: false, airJump: false }, relicLevels: { wolf: 1, mist: 1, bat: 1 }, moonShards: 3
      }
    }
  };
  const page = await open(t, { seed: { session: { 'wangcheng-role': 'teacher', 'wangcheng-live': JSON.stringify(oldSave) } } });
  const r = await page.evaluate(() => {
    const out = {
      isTeacher: Teacher.is(),
      isTrial: Teacher.trial(),
      exp: S.exp,
      clues: S.clues,
      seatMax: S.seatMax,
      lit: S.lit,
      shardsBefore: S.moonShards,
      wolfBefore: savedRelicLevel('wolf'),
    };
    upgradeRelic('wolf');
    out.shardsAfter = S.moonShards;
    out.wolfAfter = savedRelicLevel('wolf');
    openTools('tools');
    out.cluesVisible = !document.querySelector('[data-tools-pane="clues"]').classList.contains('hidden');
    out.cluesText = document.getElementById('clues').textContent;
    return out;
  });
  assert.deepEqual(r, {
    isTeacher: false, isTrial: false,
    exp: { '7': 8 }, clues: ['舊線索'], seatMax: 35, lit: ['pro-01'],
    shardsBefore: 3, wolfBefore: 1, shardsAfter: 0, wolfAfter: 2,
    cluesVisible: true, cluesText: '• 舊線索'
  });
});
