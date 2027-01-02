/* 同一個帳號有兩局冒險、讀回紀錄格、共用裝置（T-118）：照驗收時弄丟進度的步驟走一遍。不連任何真正的服務。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const C = require('./lib/fake-cloud-v98.cjs');
const { play, view, press, status, closed, signIn, fillProfile, earn, keys, autoKeys, slotKeys } = C;

async function until(check, what) {
  for (let i = 0; i < 200; i++) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
  assert.fail('等不到：' + what);
}
const cloud = world => keys(world.record('stu-a').data).sort();
const online = (world, want) => until(() => cloud(world).join() === want.join(), '線上變成 ' + want);
const push = page => page.evaluate(() => Cloud.saved());
const load = async (page, i) => { await page.evaluate(i => loadFromSlot(i), i); await C.ready(page); };
const notes = async page => (await slotKeys(page)).filter(s => s.note).map(s => s.note + '：' + s.keys.slice().sort());
async function setup(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const world = C.fakeCloud(), dev = await C.device(browser, world), page = await dev.open();
  await play(page); await earn(page, 'bridge'); await signIn(page);
  await view(page, 'claim'); await press(page, 'yes'); await fillProfile(page); await C.ready(page); await status(page, 'ok');
  return { browser, world, dev, page };
}
/* 登入著、從頭開一局 */
async function fresh(page, name) {
  await page.evaluate(() => newAdventure()); await page.waitForSelector('#scr-select', { state: 'visible' });
  await page.evaluate(() => { S.tutorialDone = true; pickJob('mechanic'); startGame(); }); await C.ready(page); await earn(page, name);
}

test('讀回同一局的舊紀錄：每次都照讀的那份，線上較新的先留一格；那一格讀回來也有效', { timeout: 240000 }, async t => {
  const { world, dev, page } = await setup(t); await page.evaluate(() => saveToSlot(0));
  for (const k of ['tower1', 'gate']) { await earn(page, k); await push(page); await until(() => cloud(world).includes(k), k); await status(page, 'ok'); }
  await load(page, 0); await online(world, ['bridge']);
  assert.deepEqual(await notes(page), ['讀回紀錄之前，線上的進度：bridge,gate,tower1']);
  await earn(page, 'tower3'); await push(page); await online(world, ['bridge', 'tower3']); await status(page, 'ok');
  assert.deepEqual((await autoKeys(page)).sort(), ['bridge', 'tower3'], '舊的不會自己跑回來');
  const at = (await page.evaluate(() => readSlots().map(s => s?.note || ''))).indexOf('讀回紀錄之前，線上的進度');
  await load(page, at); await online(world, ['bridge', 'gate', 'tower1']);
  assert.equal(await page.isVisible('#cloudPanel'), false); await C.clean(dev); assert.deepEqual(world.refused, []);
});

/* 上傳已經寫到線上、這台還沒收到回應的那一刻讀回紀錄格：回應在讀完當下就到（自動存檔還沒補寫），或 2 秒後才到 */
for (const late of [0, 2000]) for (const same of [false, true])
  test(`上傳還沒收尾就讀回紀錄格（回應${late ? '兩秒後' : '馬上'}到、${same ? '那一格和上次上傳同一版' : '那一格比較舊'}）`, { timeout: 120000 }, async t => {
    const { world, dev, page } = await setup(t), old = same ? ['bridge', 'tower1'] : ['bridge'];
    if (!same) await page.evaluate(() => saveToSlot(0));
    await earn(page, 'tower1'); await push(page); await online(world, ['bridge', 'tower1']); await status(page, 'ok');
    if (same) { await page.waitForFunction(() => S.cloud.mark === progressMark()); await page.evaluate(() => writeSlot(0)); await page.waitForTimeout(600); }
    let answer; dev.hold = new Promise(r => { answer = r; }); await earn(page, 'gate'); await push(page); await online(world, ['bridge', 'gate', 'tower1']);
    await page.evaluate(() => { loadFromSlot(0); }); await page.waitForTimeout(late); answer(); await C.ready(page); await online(world, old); await status(page, 'ok');
    assert.deepEqual(await notes(page), ['讀回紀錄之前，線上的進度：bridge,gate,tower1'], '線上較新的那份要留一格');
    assert.deepEqual((await autoKeys(page)).sort(), old, '自動存檔就是讀的那份');
    const now = [...old, 'tower3'].sort();
    await earn(page, 'tower3'); assert.deepEqual((await autoKeys(page)).sort(), now, '之後玩的存得進去');
    await push(page); await online(world, now); await status(page, 'ok');
    await page.evaluate(() => dispatchEvent(new Event('focus'))); await page.waitForTimeout(1500);
    assert.deepEqual((await page.evaluate(() => zoneWorld('pro-01').solved)).sort(), now, '切走再回來不會被換掉');
    await C.clean(dev); assert.deepEqual(world.refused, []);
  });

test('同一個帳號兩局不同的冒險：一定問，不會自己合；合了也能靠紀錄格退回去', { timeout: 300000 }, async t => {
  const { browser, world, dev, page } = await setup(t);
  const other = await C.device(browser, world), b = await other.open(); await signIn(b); await status(b, 'ok'); await closed(b);
  await b.click('#btnContinue'); await C.ready(b);
  await fresh(page, 'water1'); await view(page, 'choose');
  assert.match(await page.textContent('#cloudBody'), /兩局不同的冒險/); assert.equal(await page.textContent('#cloudBody .primary'), '只用這台這份');
  await press(page, 'local'); await online(world, ['water1']); await closed(page);
  /* 另一台還在玩舊的那一局 */
  await earn(b, 'gate'); await push(b); await view(b, 'choose'); assert.deepEqual(cloud(world), ['water1'], '沒回答之前線上不動');
  await press(b, 'both'); await online(world, ['bridge', 'gate', 'water1']); await closed(b); await status(b, 'ok');
  const list = await b.evaluate(() => readSlots().map(s => s?.note || ''));
  await load(b, list.indexOf('合在一起之前，線上的進度')); await online(world, ['water1']);
  await earn(b, 'tower3'); await push(b); await online(world, ['tower3', 'water1']);
  assert.deepEqual((await autoKeys(b)).sort(), ['tower3', 'water1'], '退回去以後不會又被合起來');
  await C.clean(dev); await C.clean(other); assert.deepEqual(world.refused, []);
});

test('大家共用的裝置：主按鈕是只用線上那份；要把這台的存進自己帳號得再確認一次', { timeout: 200000 }, async t => {
  const { browser, world, dev } = await setup(t); await dev.ctx.close();
  const pad = await C.device(browser, world), p = await pad.open(); await play(p); await earn(p, 'water1'); /* 上一個人沒登入玩的 */
  await signIn(p, { shared: true }); await view(p, 'choose');
  assert.equal(await p.textContent('#cloudBody .primary'), '只用線上那份'); assert.match(await p.textContent('#cloudBody'), /可能是別人的/);
  for (const act of ['both', 'local']) { await press(p, act); await view(p, 'sure'); assert.deepEqual(cloud(world), ['bridge']); await press(p, 'back'); await view(p, 'choose'); }
  await press(p, 'cloud'); await closed(p); await status(p, 'ok');
  assert.deepEqual(await autoKeys(p), ['bridge']); assert.deepEqual(cloud(world), ['bridge']); assert.deepEqual(await notes(p), ['這台原本的進度：water1']);
  await C.clean(pad); assert.deepEqual(world.refused, []);
});
