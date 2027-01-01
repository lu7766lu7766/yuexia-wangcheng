/* 線上存檔接進遊戲（T-93、T-95）：假的 Google 與假的雲端（tests/lib/fake-cloud-v98.cjs），不連任何真正的服務。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const C = require('./lib/fake-cloud-v98.cjs');
const { play, view, press, status, closed, signIn, fillProfile, earn, keys, autoKeys, slotKeys } = C;

async function setup(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const world = C.fakeCloud(), devices = [];
  return { world, devices, device: async options => { const d = await C.device(browser, world, options); devices.push(d); return d; },
    clean: async () => { for (const d of devices) await C.clean(d); assert.deepEqual(world.refused, [], '不可以有被規則擋下的寫入'); } };
}
async function until(check, what) {
  for (let i = 0; i < 200; i++) { if (check()) return; await new Promise(r => setTimeout(r, 100)); }
  assert.fail('等不到：' + what);
}
const n = (world, uid = 'stu-a') => world.save(uid)?.n || 0;
const cloudKeys = (world, uid = 'stu-a') => keys(world.record(uid).data);
/* 一台已經登入、線上有第 1 版（城門解開一個機關）的裝置 */
async function started(world, device, options) {
  const dev = await device(), page = await dev.open();
  await play(page); await earn(page, 'bridge');
  await signIn(page, options);
  await view(page, 'claim'); await press(page, 'yes');
  await fillProfile(page);
  await C.ready(page); await status(page, 'ok');
  return { dev, page };
}
/* 另一台全新的裝置登入同一個帳號：直接接上線上的進度 */
async function second(device) {
  const dev = await device(), page = await dev.open();
  await signIn(page); await status(page, 'ok'); await closed(page);
  await page.click('#btnContinue'); await C.ready(page);
  return { dev, page };
}
const push = page => page.evaluate(() => Cloud.saved());

const later = dev => dev.local.filter(p => /\/(cloud-config|cloud-plan|cloud|cloud-ui)\.js$/.test(p)); /* 用到才載的那四支 */
test('沒登入的人：一個外部網路要求都沒有、線上存檔那幾支也不載，畫面和存檔照舊', { timeout: 150000 }, async t => {
  const { device, clean } = await setup(t), dev = await device(), page = await dev.open();
  await page.click('#btnLoad');
  assert.equal(await page.textContent('#slotCloudNote'), '還沒登入');
  assert.deepEqual(later(dev), []);
  await page.click('#slotCloud'); await view(page, 'login'); await press(page, 'close'); await closed(page);
  assert.equal(later(dev).length, 4, '按下去才載');
  await play(page); await earn(page, 'bridge');
  await page.evaluate(() => { saveToSlot(0); openSlots('save'); });
  assert.equal(await page.isVisible('#slotCloud'), false, '存檔那一頁不放');
  await page.evaluate(() => { closeSlots(); openMenu(); menuPage('sys'); });
  await page.click('#menuCloud'); await view(page, 'login');
  await page.keyboard.press('Escape'); await closed(page);
  await page.waitForFunction(() => phaserGame.scene.isActive('Explore'));
  await page.waitForTimeout(6000); /* 定時檢查跑過一輪 */
  assert.deepEqual(dev.outside, []);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('wangcheng-cloud'), S.cloud, S.playSec]), [null, undefined, undefined]);
  await clean();
});

test('跳走與跳回：整頁跳轉、原本的網址參數留著、憑證清掉、第一次填班級座號', { timeout: 150000 }, async t => {
  const { world, device, clean } = await setup(t), dev = await device(), page = await dev.open('/?x=1');
  await signIn(page);
  await view(page, 'profile');
  assert.equal(new URL(page.url()).search, '?x=1'); assert.equal(new URL(page.url()).hash, '');
  const q = dev.google_urls[0].searchParams;
  assert.deepEqual([q.get('response_type'), q.get('redirect_uri'), q.get('prompt'), dev.google_urls.length], ['id_token', C.ORIGIN + '/', 'select_account', 1]);
  assert.match(q.get('nonce'), /^[0-9a-f]{64}$/); assert.ok(q.get('state').length >= 20);
  await page.fill('#cloudCls', '一年一班'); await page.fill('#cloudSeat', '0'); await press(page, 'ok');
  assert.match(await page.textContent('#cloudFormNote'), /座號/); assert.equal(world.player('stu-a'), null);
  await fillProfile(page, '101', '7');
  await until(() => world.player('stu-a'), '班級座號傳上去');
  const p = world.player('stu-a');
  assert.deepEqual([p.cls, p.seat, p.email, p.name], ['101', 7, 'student-a@example.test', 'Student A']);
  assert.equal(world.save('stu-a'), null, '沒有進度就不傳');
  assert.equal(await page.evaluate(() => localStorage.getItem('wangcheng-login')), null);
  await clean();
});

test('跳回來的不是同一次、或沒有同意：不登入、講清楚，連登入元件都不載', { timeout: 150000 }, async t => {
  const { world, device, clean } = await setup(t);
  for (const [google, word] of [['badstate', /不是剛才那一次/], ['deny', /個人的 Google 帳號/]]) {
    const dev = await device(), page = await dev.open();
    dev.google = google;
    await signIn(page);
    await view(page, 'notice'); assert.match(await page.textContent('#cloudBody'), word);
    await press(page, 'ok'); await closed(page);
    assert.equal(await page.evaluate(() => Cloud.status()), 'out');
    assert.ok(!dev.outside.some(u => u.includes('gstatic')));
    assert.equal(new URL(page.url()).hash, '');
  }
  assert.deepEqual(world.writes, []);
  await clean();
});

test('兩台裝置接續：第二台直接接上、不用再填班級座號；回到第一台拿到新的', { timeout: 240000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  assert.equal(n(world), 1); assert.deepEqual(cloudKeys(world), ['bridge']);
  assert.equal(await a.page.evaluate(() => S.cloud.uid), 'stu-a');
  assert.equal(await a.page.locator('#scr-game').isVisible(), true, '跳走前在遊戲裡，回來接著玩');
  await until(() => world.player('stu-a'), '投入狀況傳上去'); /* 存檔那筆先到，這筆隨後 */
  assert.ok(world.player('stu-a').stats.lv >= 1);
  const b = await second(device);
  assert.deepEqual(await autoKeys(b.page), ['bridge']);
  assert.equal(await b.page.evaluate(() => Cloud.info().cls), '101');
  await earn(b.page, 'tower1'); await b.page.evaluate(() => saveToSlot(0));
  await until(() => n(world) === 2, '第二台的新進度');
  await a.page.reload(); await C.settle(a.page); await status(a.page, 'ok');
  await a.page.waitForFunction(() => readAuto().data.classes[readAuto().data.cls].castle.zones['pro-01'].solved.includes('tower1'));
  assert.equal(n(world), 2, '只是接上，不用再傳');
  await clean();
});

test('兩邊都變了：讓玩家選，沒選的那份在紀錄格找得到；先不選就誰都不動', { timeout: 300000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device), b = await second(device);
  const split = async (mine, theirs) => {
    await a.dev.ctx.setOffline(true);
    await earn(a.page, mine); await push(a.page); await status(a.page, 'offline');
    const before = n(world);
    await earn(b.page, theirs); await push(b.page);
    await until(() => n(world) === before + 1, '另一台傳上去');
    await a.dev.ctx.setOffline(false);
    await view(a.page, 'choose');
    return before + 1;
  };
  let at = await split('gate', 'tower1');
  assert.equal(await a.page.locator('.cloud-save').count(), 2);
  assert.equal(await a.page.locator('.cloud-new').count(), 1);
  await press(a.page, 'later'); await closed(a.page); await status(a.page, 'held');
  await earn(a.page, 'tower2'); await push(a.page); await a.page.waitForTimeout(6000);
  assert.equal(n(world), at, '還沒選之前不可以傳');
  assert.deepEqual(await slotKeys(a.page), []);

  world.docs['saves/stu-a'].data.sum.place = '<img src=x onerror="window.__xss=1">';
  await a.page.evaluate(() => { Cloud.syncNow(); }); await view(a.page, 'choose');
  assert.match(await a.page.textContent('.cloud-saves'), /<img src=x/);
  assert.equal(await a.page.evaluate(() => [window.__xss, document.querySelectorAll('.cloud-saves img').length].join()), ',0');
  await press(a.page, 'cloud'); await status(a.page, 'ok'); await closed(a.page);
  assert.deepEqual(await autoKeys(a.page), ['bridge', 'tower1']);
  assert.deepEqual(await slotKeys(a.page), [{ note: '這台原本的進度', keys: ['bridge', 'gate', 'tower2'] }]);
  assert.equal(n(world), at);

  await C.ready(a.page);
  at = await split('tower3', 'water1');
  await press(a.page, 'local');
  await until(() => n(world) === at + 1, '選這台的就傳上去');
  assert.deepEqual(cloudKeys(world), ['bridge', 'tower1', 'tower3']);
  assert.deepEqual((await slotKeys(a.page)).find(s => s.note === '線上那份進度').keys, ['bridge', 'tower1', 'water1']);
  await clean();
});

test('斷網後恢復：本機照存，回來自己補傳', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  await a.dev.ctx.setOffline(true);
  await earn(a.page, 'gate'); await push(a.page); await status(a.page, 'offline');
  assert.equal(n(world), 1); assert.deepEqual(await autoKeys(a.page), ['bridge', 'gate']);
  await a.dev.ctx.setOffline(false);
  await until(() => n(world) === 2, '補傳');
  assert.deepEqual(cloudKeys(world), ['bridge', 'gate']);
  await status(a.page, 'ok');
  await clean();
});

test('額度用完：提示一次、停下來不再打，本機照存', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  let calls = 0; const handle = world.handle;
  world.handle = body => { if (body.op === 'commit') calls++; return handle(body); };
  world.quota = true;
  await earn(a.page, 'gate'); await push(a.page); await status(a.page, 'quota');
  await a.page.waitForFunction(() => document.body.textContent.includes('今天的線上存檔額度用完'));
  const used = calls;
  await earn(a.page, 'tower1'); await push(a.page); await a.page.waitForTimeout(6000);
  assert.equal(calls, used);
  assert.deepEqual(await autoKeys(a.page), ['bridge', 'gate', 'tower1']); assert.equal(n(world), 1);
  await clean();
});

test('線上那份讀不出來：本機不動，也不蓋掉線上的', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t); await started(world, device);
  world.docs['saves/stu-a'].data.data = '{"data":5';
  const dev = await device(), page = await dev.open();
  await play(page); await earn(page, 'water1');
  await signIn(page); await status(page, 'broken');
  assert.deepEqual(await autoKeys(page), ['water1']);
  await earn(page, 'tower3'); await push(page); await page.waitForTimeout(6000);
  assert.equal(world.save('stu-a').data, '{"data":5');
  await clean();
});

test('共用平板：上一個人沒登出，下一個人登入後絕不把那份傳上去；換掉之前先放進紀錄格', { timeout: 240000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device, { shared: true });
  assert.equal(await a.page.evaluate(() => localStorage.getItem('wangcheng-cloud') || localStorage.getItem('fake-auth')), null, '共用裝置只在這個分頁記得');
  const first = JSON.stringify(world.save('stu-a'));
  await a.page.close();
  a.dev.who = { sub: 'stu-b', email: 'student-b@example.test', name: 'Student B' };
  const page = await a.dev.open();
  await signIn(page, { shared: true });
  await view(page, 'foreign'); await press(page, 'later');
  await fillProfile(page, '101', '8');
  await status(page, 'foreign');
  await page.click('#btnContinue'); await C.ready(page);
  await earn(page, 'gate'); await page.evaluate(() => saveToSlot(0));
  await page.waitForTimeout(6000);
  assert.equal(world.save('stu-b'), null);
  assert.equal(JSON.stringify(world.save('stu-a')), first);
  await until(() => world.player('stu-b'), '第二個人的班級座號');
  assert.equal(world.player('stu-b').stats.lv, undefined, '別人的等級、進度不算給自己');

  await earn(page, 'tower1'); /* 紀錄格那份之後又玩了一點 */
  await page.evaluate(() => { Cloud.syncNow(); }); await view(page, 'foreign'); await press(page, 'new');
  await page.waitForSelector('#scr-select', { state: 'visible' });
  assert.deepEqual((await slotKeys(page)).find(s => s.note === '別的帳號的進度')?.keys, ['bridge', 'gate', 'tower1']);
  assert.equal(world.save('stu-b'), null);
  await page.evaluate(() => { S.tutorialDone = true; pickJob('builder'); startGame(); }); await C.ready(page);
  await earn(page, 'water1'); await push(page);
  await until(() => world.save('stu-b'), '自己的新局直接傳');
  assert.deepEqual(cloudKeys(world, 'stu-b'), ['water1'], '不含上一個人的任何進度');
  assert.equal(await page.isVisible('#cloudPanel'), false);
  assert.equal(JSON.stringify(world.save('stu-a')), first);
  await clean();
});

async function logout(page, how) {
  await page.evaluate(() => CloudUI.open()); await view(page, 'home');
  await press(page, 'logout'); await view(page, 'logout');
  if (how) await press(page, how);
}
test('登出：共用裝置清乾淨、線上的還在', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device, { shared: true });
  await earn(a.page, 'gate');
  await logout(a.page);
  assert.equal(await a.page.locator('#cloudBody [data-act="keep"]').count(), 0, '共用裝置不給留著');
  await press(a.page, 'clear'); await view(a.page, 'notice'); await press(a.page, 'ok'); await closed(a.page);
  assert.deepEqual(cloudKeys(world), ['bridge', 'gate'], '登出前先補傳');
  assert.deepEqual(await a.page.evaluate(() => [readAuto(), sessionStorage.getItem('wangcheng-live'), localStorage.getItem('wangcheng-cloud'), sessionStorage.getItem('wangcheng-cloud'),
    sessionStorage.getItem('fake-auth'), !!S.cloud, !!S.started, Cloud.status()]), [null, null, null, null, null, false, false, 'out']);
  assert.equal(await a.page.isVisible('#btnContinue'), false);
  await a.page.reload(); await C.settle(a.page);
  assert.equal(await a.page.isVisible('#btnContinue'), false);
  await clean();
});

test('登出把進度留在這台：拿掉主人，下一個帳號照樣先問', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  await logout(a.page, 'keep'); await view(a.page, 'notice'); await press(a.page, 'ok'); await closed(a.page);
  assert.deepEqual(await a.page.evaluate(() => [!!readAuto().data.cloud, !!S.cloud, Cloud.status()]), [false, false, 'out']);
  assert.deepEqual(await autoKeys(a.page), ['bridge']);
  a.dev.who = { sub: 'stu-b', email: 'student-b@example.test', name: 'Student B' };
  await signIn(a.page);
  await view(a.page, 'claim'); await press(a.page, 'no');
  await fillProfile(a.page, '102', '3'); await status(a.page, 'mine-no');
  await a.page.waitForTimeout(6000);
  assert.equal(world.save('stu-b'), null);
  await clean();
});

test('沒網路時登出：先講明白，還是要登出就把沒傳的放進紀錄格', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  await a.dev.ctx.setOffline(true);
  await earn(a.page, 'gate');
  await logout(a.page, 'clear');
  await view(a.page, 'unsent'); await press(a.page, 'stay'); await closed(a.page);
  assert.deepEqual(await autoKeys(a.page), ['bridge', 'gate']);
  assert.equal(await a.page.evaluate(() => Cloud.info().uid), 'stu-a');
  await logout(a.page, 'clear'); await view(a.page, 'unsent'); await press(a.page, 'go');
  await view(a.page, 'notice'); await press(a.page, 'ok');
  assert.equal(await autoKeys(a.page), null);
  assert.deepEqual(await slotKeys(a.page), [{ note: '還沒傳上線的進度', keys: ['bridge', 'gate'] }]);
  assert.deepEqual(cloudKeys(world), ['bridge']);
  await clean();
});

test('刪掉線上資料：要再確認；兩份都刪、登出，這台的進度留著', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  await a.page.evaluate(() => CloudUI.open()); await view(a.page, 'home');
  await press(a.page, 'erase'); await view(a.page, 'erase'); await press(a.page, 'later'); await closed(a.page);
  assert.ok(world.save('stu-a') && world.player('stu-a'));
  await a.page.evaluate(() => CloudUI.open()); await press(a.page, 'erase'); await view(a.page, 'erase'); await press(a.page, 'yes');
  await view(a.page, 'notice'); assert.match(await a.page.textContent('#cloudBody'), /刪掉了/); await press(a.page, 'ok'); await closed(a.page);
  assert.deepEqual([world.save('stu-a'), world.player('stu-a')], [null, null]);
  assert.deepEqual(await autoKeys(a.page), ['bridge']);
  assert.deepEqual(await a.page.evaluate(() => [localStorage.getItem('wangcheng-cloud'), !!readAuto().data.cloud, Cloud.status()]), [null, false, 'out']);
  await a.page.waitForTimeout(6000);
  assert.deepEqual([world.save('stu-a'), world.player('stu-a')], [null, null]);
  await clean();
});

test('打開遊戲時剛好連不上：有網路後自己接上，不用重開', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  a.dev.noSdk = true; await a.page.close();
  const page = await a.dev.open(); await status(page, 'load');
  await page.click('#btnContinue'); await C.ready(page); await earn(page, 'gate');
  a.dev.noSdk = false; await page.evaluate(() => dispatchEvent(new Event('online')));
  await until(() => n(world) === 2, '接上後補傳');
  assert.deepEqual(cloudKeys(world), ['bridge', 'gate']); await status(page, 'ok');
  await clean();
});

test('戰鬥中自己打開面板按登出：馬上問，不會按了沒反應', { timeout: 200000 }, async t => {
  const { world, device, clean } = await setup(t), a = await started(world, device);
  await a.page.evaluate(() => { const q = battleScene.quest; q.ambushOn = true; q.waveTimer = true; CloudEntry.open(); }); /* 假裝伏擊的下一波還沒到：沒有怪也不會當成打完 */
  await view(a.page, 'home'); await press(a.page, 'logout'); await view(a.page, 'logout'); await press(a.page, 'later'); await closed(a.page);
  await a.page.evaluate(() => { const q = battleScene.quest; q.ambushOn = false; q.waveTimer = null; });
  await clean();
});
