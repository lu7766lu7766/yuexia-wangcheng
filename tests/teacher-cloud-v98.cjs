/* T-95 從教師專區驗證投入狀況、權限、匯出與四種版面，所有網路要求由假雲端接住。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const C = require('./lib/fake-cloud-v98.cjs');
const { dayKey } = require('../js/cloud/teacher-cloud-plan.js');
const admin = { sub: 'role-fixture', email: 'role-fixture@example.test', name: '角色測試' };
const archiveKey = 'wangcheng-teacher-archive';
const offset = days => { const d = new Date(); d.setDate(d.getDate() + days); return d.valueOf(); };
const base = '#teacherCloudBody';
const visible = page => page.locator('#teacherCloudCard:not(.hidden)');
const listCount = world => world.reads.filter(r => r === 'list:players').length;
const adminCount = world => world.reads.filter(r => r === 'get:admins').length;
const click = (page, action) => visible(page).locator(`button[data-cloud-act="${action}"]`).click();
const text = page => page.locator(base).innerText();
const waitText = (page, value) => page.waitForFunction(value => document.getElementById('teacherCloudBody')?.innerText.includes(value), value);
const cells = page => page.locator('.tc-pin-name[data-row] button').allTextContents();

function seed(world) {
  world.docs['admins/' + admin.sub] = { data: {} };
  const add = (uid, cls, seat, name, sec, age, more = {}) => {
    const at = offset(age);
    world.docs['players/' + uid] = { data: { cls, seat, name, at, email: uid + '@example.test', ver: '98', stats: {
      sec, lv: 8, kills: 32, downs: 6, loot: 10, cards: 12, lit: 3, guards: 2, boss: false, right: 7, total: 9, seen: 31, job: 'builder', up: 'batch'
    }, days: { [dayKey(at)]: sec }, ...more } };
  };
  add('fake-07', '101', 7, '<img src=x onerror="window.teacherLeak=1">', 3600, -2);
  add('fake-07b', '101', 7, '=測試,"換帳"\n同學', 0, -14);
  add('fake-03', '101', 3, '小雨', 900, -1);
  add('fake-02', '102', 2, '小鈴', 1800, -10);
  add('bad-fixture', '101', '錯誤', '待補資料', 7200, -4, { at: '壞時間', stats: { sec: '壞資料', seen: [], right: -1 }, days: { '2026-02-30': 15 } });
}
async function browserFor(t) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  return browser;
}
async function openCloud(page) {
  await page.locator('#btnCloudIco').click();
  await page.locator('#cloudPanel:not(.hidden)').waitFor();
}
async function openPanel(page) {
  await openCloud(page);
  await page.locator('#btnTeacherCloud').click();
  await visible(page).waitFor();
}
async function loginCloud(page) {
  await openCloud(page);
  await Promise.all([page.waitForEvent('framenavigated', f => f === page.mainFrame() && f.url().startsWith(C.ORIGIN)),
    page.locator('#cloudBody button[data-act="login"]').click()]);
  await page.waitForURL(url => url.origin === C.ORIGIN && !url.hash.includes('id_token'));
  await C.settle(page);
}
async function login(page) {
  await Promise.all([page.waitForEvent('framenavigated', f => f === page.mainFrame() && f.url().startsWith(C.ORIGIN)), click(page, 'login')]);
  await page.waitForURL(url => url.origin === C.ORIGIN && !url.hash.includes('id_token'));
  await C.settle(page);
}
async function exported(page, action) {
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, action)]);
  return { name: download.suggestedFilename(), data: await fs.readFile(await download.path(), 'utf8') };
}
const report = page => page.locator('.tc-summary dd').allTextContents();

test('沒登入與學生帳號看不到投入狀況入口，也不載教師檔；普通學生重開免再查教師文件', { timeout: 120000 }, async t => {
  const browser = await browserFor(t), world = C.fakeCloud();
  seed(world);
  const dev = await C.device(browser, world), page = await dev.open();
  await openCloud(page);
  assert.equal(await page.locator('#btnTeacherCloud').count(), 0);
  assert.equal(dev.local.filter(url => url.includes('teacher-cloud')).length, 0);
  await page.locator('#cloudBody button[data-act="close"]').click();
  await loginCloud(page);
  assert.equal(dev.google_urls.length, 1);
  assert.equal(dev.ctx.pages().length, 1);
  await C.status(page, 'new');
  await C.fillProfile(page, '101', '8');
  await openCloud(page);
  assert.equal(await page.locator('#btnTeacherCloud').count(), 0);
  assert.equal(dev.local.filter(url => url.includes('teacher-cloud')).length, 0);
  await page.locator('#cloudBody button[data-act="close"]').click();
  assert.equal(adminCount(world), 1);
  await page.reload(); await C.settle(page); await C.status(page, 'new');
  assert.equal(adminCount(world), 1);
  assert.equal(listCount(world), 0);
  await C.clean(dev);
});

test('教師進到表格、排序、看同座號與壞資料、下載 CSV、封存雙檔；老師自己的進度也存線上、不算進學生名單', { timeout: 160000 }, async t => {
  const browser = await browserFor(t), world = C.fakeCloud();
  seed(world);
  const dev = await C.device(browser, world), page = await dev.open();
  dev.who = admin;
  await loginCloud(page); await C.teacher(page);
  assert.equal(adminCount(world), 1);
  assert.deepEqual(world.reads.sort(), ['get:admins', 'get:saves'], '教師登入只確認身分與自己存檔');
  assert.equal(listCount(world), 0);
  await openPanel(page); await page.locator('#tcClass').waitFor();
  assert.equal(dev.local.filter(url => url.includes('teacher-cloud')).length, 3);
  assert.equal(listCount(world), 1);
  assert.deepEqual(await page.locator('#tcClass option').allTextContents(), ['全部班級', '101', '102']);
  await page.selectOption('#tcClass', '101');
  assert.deepEqual(await report(page), ['4 人', '18 分', '2 人']);
  assert.equal((await cells(page))[0], '小雨');
  assert.equal((await cells(page)).at(-1), '待補資料');
  assert.equal(await page.locator('.tc-duplicate').count(), 2);
  assert.equal(await page.locator(`${base} img`).count(), 0);
  assert.equal(await page.evaluate(() => window.teacherLeak), undefined);
  await page.getByRole('button', { name: '遊戲時數', exact: true }).click();
  assert.match((await cells(page))[0], /^=測試/);
  await page.getByRole('button', { name: '遊戲時數 ↑', exact: true }).click();
  assert.match((await cells(page))[0], /^<img/);
  await page.locator('.tc-pin-name[data-row] button').first().click();
  await waitText(page, 'fake-07@example.test');
  assert.equal(await page.locator('.tc-bars li').count(), 1);
  assert.match(await text(page), /1 小時 0 分/);
  await click(page, 'table');
  const cls = await exported(page, 'csv-class');
  assert.equal(cls.data.charCodeAt(0), 0xfeff);
  assert.ok(cls.data.includes('\"\'=測試,\"\"換帳\"\"\n同學\"'));
  assert.ok(!cls.data.includes('fake-02@example.test'));
  assert.ok((await exported(page, 'csv-all')).data.includes('fake-02@example.test'));
  assert.equal(listCount(world), 1, '排序、切班、細看和匯出都只用快取');
  assert.equal(await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]).includes('fake-07@example.test')), false);

  await click(page, 'archive');
  await waitText(page, '雲端資料會保留');
  assert.equal(await page.locator('[data-cloud-act="archive-done"]').isEnabled(), false);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), archiveKey), null);
  const fullCSV = await exported(page, 'archive-csv');
  assert.ok(fullCSV.data.includes('fake-02@example.test'));
  assert.equal(await page.locator('[data-cloud-act="archive-done"]').isEnabled(), false);
  const fullJSON = JSON.parse((await exported(page, 'archive-json')).data);
  assert.equal(fullJSON.players.length, 5);
  assert.deepEqual(fullJSON.players.find(r => r.uid === 'fake-07').days, { [dayKey(offset(-2))]: 3600 });
  assert.equal(fullJSON.players.find(r => r.uid === 'fake-07').stats.up, 'batch');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), archiveKey), null);
  await click(page, 'archive-done');
  assert.equal(await page.evaluate(key => localStorage.getItem(key), archiveKey), dayKey(Date.now()));
  await waitText(page, '這段期間沒有學生資料');
  await page.check('#tcArchived');
  assert.equal((await cells(page)).length, 4);

  world.docs['players/fake-03'].data.days[dayKey(Date.now())] = 600;
  await click(page, 'back');
  await page.locator('#btnTeacherCloud').click();
  await page.locator('#tcClass').waitFor();
  assert.equal(listCount(world), 1, '關閉又打開，仍是原快取');
  await click(page, 'refresh'); await page.locator('#tcClass').waitFor();
  assert.equal(listCount(world), 2);
  await page.keyboard.press('Escape');
  await C.play(page); await C.earn(page, 'bridge');
  assert.deepEqual(world.writes, [], '看表格和封存不寫資料庫');
  await page.evaluate(() => { saveToSlot(0); Cloud.syncNow(); }); await C.view(page, 'claim'); await C.press(page, 'yes'); await C.status(page, 'ok');
  await page.evaluate(() => Cloud.editProfile());
  assert.equal(await page.isVisible('#cloudPanel'), false, '老師不用填班級座號');
  assert.deepEqual(C.keys(world.record(admin.sub).data), ['bridge'], '老師的進度也存線上');
  assert.equal(world.player(admin.sub), null, '不算進學生名單');
  await C.clean(dev);
});

test('權限確認暫時讀不到時不問班座，斷線、額度與登入過期有白話回饋', { timeout: 120000 }, async t => {
  const browser = await browserFor(t), world = C.fakeCloud();
  seed(world);
  world.adminError = 'unavailable';
  const dev = await C.device(browser, world), page = await dev.open();
  dev.who = admin;
  await loginCloud(page);
  await C.status(page, 'offline');
  assert.deepEqual(world.writes, []);
  world.adminError = '';
  await page.evaluate(() => Cloud.syncNow());
  await C.teacher(page);
  await openPanel(page); await page.locator('#tcClass').waitFor();
  assert.equal(await page.evaluate(() => Cloud.info().role), 'teacher');
  await dev.ctx.setOffline(true);
  await click(page, 'refresh'); await waitText(page, '請確認網路再試');
  assert.equal(listCount(world), 1);
  await dev.ctx.setOffline(false);
  world.listError = 'resource-exhausted';
  await click(page, 'retry'); await waitText(page, '讀取額度用完');
  assert.equal(listCount(world), 2);
  world.listError = 'unauthenticated';
  await click(page, 'retry'); await waitText(page, '登入過期了，請重新登入');
  assert.equal(await page.getByRole('button', { name: '用 Google 登入' }).isVisible(), true);
  assert.equal(await page.locator('.tc-scroll').count(), 0);
  assert.deepEqual(world.writes, []);
  await C.clean(dev);
});

test('四種畫面尺寸：安全區、固定座號名字欄、橫向捲動與工具列', { timeout: 120000 }, async t => {
  const browser = await browserFor(t), world = C.fakeCloud();
  seed(world);
  world.docs['players/fake-07'].data.name = '林小羽';
  world.docs['players/fake-07b'].data.name = '林小羽（新帳號）';
  const output = process.env.TEACHER_CAPTURES;
  if (output) await fs.mkdir(output, { recursive: true });
  const notch = { top: 0, left: 54, right: 54, bottom: 21 };
  for (const [width, height, touch, safe] of [[844, 390, true, notch], [667, 375, true, { ...notch, left: 38, right: 38 }],
    [1024, 768, true, null], [1280, 720, false, null]]) {
    const dev = await C.device(browser, world, { viewport: { width, height }, isMobile: touch, hasTouch: touch });
    await dev.ctx.addInitScript(({ sub, email, name }) => {
      localStorage.setItem('fake-auth', JSON.stringify({ uid: sub, email, displayName: name }));
      localStorage.setItem('wangcheng-cloud', JSON.stringify({ uid: sub, shared: false, cls: '102', seat: 2 }));
    }, admin);
    const page = await dev.open();
    if (safe) await (await dev.ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: safe });
    await C.teacher(page);
    assert.equal(await page.evaluate(() => Cloud.info().cls), undefined, '曾填過班座的舊帳號也認成老師');
    await openPanel(page); await page.locator('#tcClass').waitFor();
    await page.selectOption('#tcClass', '101');
    await page.locator('.tc-scroll').waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(safe => {
      const box = e => e.getBoundingClientRect();
      const p = box(document.getElementById('teacherCloudCard')), scroll = document.querySelector('.tc-scroll');
      const pinned = [...document.querySelectorAll('.tc-scroll thead th')].slice(0, 2).map(e => box(e).left);
      scroll.scrollLeft = 370;
      const moved = [...document.querySelectorAll('.tc-scroll thead th')].slice(0, 2).map(e => box(e).left);
      const tools = [...document.querySelectorAll('.tc-tools button')].every(e => { const b = box(e); return b.right <= p.right && b.bottom <= p.bottom; });
      const scrolled = scroll.scrollLeft > 0;
      scroll.scrollLeft = 0;
      return { inside: p.left >= safe.left && p.right <= innerWidth-safe.right && p.top >= safe.top && p.bottom <= innerHeight-safe.bottom,
        pinned: pinned.every((left, i) => Math.abs(left-moved[i]) < 1), scrolled, tools };
    }, safe || { top: 0, left: 0, right: 0, bottom: 0 });
    assert.equal(layout.inside && layout.pinned && layout.tools, true, JSON.stringify({ width, height, ...layout }));
    if (width < 1000) assert.equal(layout.scrolled, true, width + '×' + height);
    if (output) {
      await page.screenshot({ path: path.join(output, width + 'x' + height + '.png'), animations: 'disabled' });
      if (width === 844) {
        await page.locator('.tc-pin-name[data-row] button').first().click();
        await page.screenshot({ path: path.join(output, '844x390-daily.png'), animations: 'disabled' });
      }
    }
    await C.clean(dev); await dev.ctx.close();
  }
});

test('剛在主控台設好老師：重新登入就看得到學生投入狀況', { timeout: 120000 }, async t => {
  const browser = await browserFor(t), world = C.fakeCloud();
  seed(world); delete world.docs['admins/' + admin.sub];
  const dev = await C.device(browser, world); dev.who = admin;
  const page = await dev.open();
  await loginCloud(page); await C.status(page, 'new');
  await page.evaluate(() => CloudUI.dismiss());
  await openCloud(page);
  assert.equal(await page.locator('#btnTeacherCloud').count(), 0);
  world.docs['admins/' + admin.sub] = { data: {} };
  await page.evaluate(async () => { CloudUI.dismiss(); await Cloud.logout(true); });
  await loginCloud(page); await C.teacher(page);
  await openPanel(page);
  await page.locator('.tc-scroll').waitFor(); assert.ok((await cells(page)).includes('小雨'));
  await C.clean(dev);
});
