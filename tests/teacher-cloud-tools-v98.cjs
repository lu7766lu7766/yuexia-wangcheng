/* Google 老師帳號面板（T-93／T-95 改版）：
   沒登入與學生帳號看不到三樣工具；老師帳號看得到，測試模式預設關、打開生效、登出或換帳號即失效。
   全部使用假雲端（tests/lib/fake-cloud-v98.cjs），不連真正的 Firebase。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const C = require('./lib/fake-cloud-v98.cjs');
const teacher = { sub: 'teacher-fixture', email: 'teacher-fixture@example.test', name: 'Teacher Fixture' };
const teacher2 = { sub: 'teacher-fixture-2', email: 'teacher-fixture-2@example.test', name: 'Teacher Two' };
const student = { sub: 'student-fixture', email: 'student-fixture@example.test', name: 'Student Fixture' };

async function setup(t) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const world = C.fakeCloud();
  world.docs['admins/' + teacher.sub] = { data: {} };
  world.docs['admins/' + teacher2.sub] = { data: {} };
  const dev = await C.device(browser, world, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  return { world, dev, clean: () => C.clean(dev) };
}
async function openCloud(page) {
  await page.locator('#btnCloudIco').click();
  await page.locator('#cloudPanel:not(.hidden)').waitFor();
}
async function loginViaGoogle(page) {
  await openCloud(page);
  await Promise.all([
    page.waitForEvent('framenavigated', f => f === page.mainFrame() && f.url().startsWith(C.ORIGIN)),
    page.locator('#cloudBody button[data-act="login"]').click()
  ]);
  await page.waitForURL(url => url.origin === C.ORIGIN && !url.hash.includes('id_token'));
  await C.settle(page);
}

test('沒登入與學生帳號看不到三樣工具；老師帳號看得到；測試模式預設關、登出與換帳號後失效', { timeout: 150000 }, async t => {
  const { dev, clean } = await setup(t);
  const page = await dev.open();
  await page.route('https://docs.google.com/**', route =>
    route.fulfill({ contentType: 'text/csv; charset=utf-8', body: '"班級","城門","信使大廳","地圖室","分揀室","回信室","Boss"\n"112","FALSE","FALSE","FALSE","FALSE","FALSE","FALSE"\n' })
  );
  await page.evaluate(() => Gates.refresh(0));

  // 1. 沒登入：看不到三樣工具，測試模式關
  await openCloud(page);
  assert.equal(await page.locator('#btnTeacherCloud,#btnTrial,#btnClearDevice').count(), 0);
  assert.deepEqual(await page.evaluate(() => [Teacher.is(), Teacher.trial(), TRIAL.on, AIR_JUMP.trial, roomUnlock('pro-01').open]),
    [false, false, false, false, false]);
  await page.locator('#cloudBody button[data-act="close"]').click();

  // 2. 學生帳號：看不到三樣工具，就算本機硬寫 wangcheng-trial 也無效
  await page.evaluate(() => localStorage.setItem('wangcheng-trial', JSON.stringify({ uid: 'student-fixture', on: true })));
  dev.who = student;
  await loginViaGoogle(page);
  await C.status(page, 'new');
  await page.evaluate(() => CloudUI.dismiss()); /* 首次登入會自動跳出填班座 */
  await openCloud(page);
  assert.equal(await page.locator('#btnTeacherCloud,#btnTrial,#btnClearDevice').count(), 0);
  assert.deepEqual(await page.evaluate(() => [Teacher.is(), Teacher.trial(), TRIAL.on, AIR_JUMP.trial, localStorage.getItem('wangcheng-trial')]),
    [false, false, false, false, null]);
  await page.locator('#cloudBody button[data-act="logout"]').click();
  await page.locator('#cloudBody button[data-act="clear"]').click();
  await page.locator('#cloudBody button[data-act="ok"]').click();

  // 3. 老師帳號：三樣工具＋關卡開關都在；測試模式預設關
  dev.who = teacher;
  await loginViaGoogle(page);
  await C.teacher(page);
  await openCloud(page);
  for (const sel of ['#btnTeacherCloud', '#btnTrial', '#btnClearDevice', '.gate-box a[href*="docs.google.com"]', '#btnGates']) {
    assert.equal(await page.locator(sel).isVisible(), true, sel + ' 要顯示');
  }
  assert.equal(await page.locator('#btnTrial').textContent(), '測試模式：關');
  assert.equal(await page.locator('#btnTrial').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await page.evaluate(() => [
    Teacher.is(), Teacher.trial(), TRIAL.on, AIR_JUMP.trial,
    gearOwned(gearById('w-builder-5')), abilityAvailable('bat'), abilityAvailable('airJump'),
    roomUnlock('pro-01').open, canSwapJob()
  ]), [true, false, false, false, false, false, false, false, false]);

  // 打開測試模式：裝備、變身、二段跳、試等級、關卡開關、換職業全部放行
  await page.locator('#btnTrial').click();
  assert.equal(await page.locator('#btnTrial').textContent(), '測試模式：開');
  assert.equal(await page.locator('#btnTrial').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.evaluate(() => [
    Teacher.trial(), TRIAL.on, AIR_JUMP.trial,
    gearOwned(gearById('w-builder-5')), abilityAvailable('bat'), abilityAvailable('airJump'),
    roomUnlock('pro-01').open, canSwapJob()
  ]), [true, true, true, true, true, true, true, true]);
  assert.equal(await page.evaluate(() => { setTrialHeroLv(20); return heroLv(); }), 20);

  // 同一個老師帳號重整頁面後仍保留測試模式
  await page.reload();
  await C.settle(page);
  await C.teacher(page);
  assert.equal(await page.evaluate(() => Teacher.trial()), true);

  // 登出後失效（清掉 wangcheng-trial）
  await openCloud(page);
  await page.locator('#cloudBody button[data-act="logout"]').click();
  await page.locator('#cloudBody button[data-act="clear"]').click();
  await page.locator('#cloudBody button[data-act="ok"]').click();
  await C.status(page, 'out');
  assert.deepEqual(await page.evaluate(() => [
    Teacher.is(), Teacher.trial(), TRIAL.on, AIR_JUMP.trial,
    localStorage.getItem('wangcheng-trial'), gearOwned(gearById('w-builder-5')),
    abilityAvailable('bat'), heroLv(), roomUnlock('pro-01').open, canSwapJob()
  ]), [false, false, false, false, null, false, false, 1, false, false]);

  // 換另一個老師帳號登入，之前留著的測試模式標記也必須失效
  await page.evaluate(() => localStorage.setItem('wangcheng-trial', JSON.stringify({ uid: 'teacher-fixture', on: true })));
  dev.who = teacher2;
  await loginViaGoogle(page);
  await C.teacher(page);
  assert.deepEqual(await page.evaluate(() => [Teacher.is(), Teacher.trial(), localStorage.getItem('wangcheng-trial')]),
    [true, false, null]);

  // 清除本機紀錄保留二次確認：按取消不會清掉存檔
  await page.evaluate(() => { S.started = true; S.lit.push('pro-01'); saveToSlot(0); });
  await openCloud(page);
  const asked = await page.evaluate(() => {
    let msg = ''; const orig = window.confirm;
    window.confirm = m => { msg = m; return false; };
    document.getElementById('btnClearDevice').click();
    window.confirm = orig;
    return msg;
  });
  assert.match(asked, /清除這台裝置上的全部紀錄/);
  assert.equal(await page.evaluate(() => readSlots().filter(Boolean).length), 1);

  // 拍老師面板截圖（844×390）供驗收查看
  if (process.env.TEACHER_UI_SHOT) {
    await page.screenshot({ path: process.env.TEACHER_UI_SHOT });
  }
  await clean();
});
