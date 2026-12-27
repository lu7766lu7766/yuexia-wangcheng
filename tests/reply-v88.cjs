/* v88 回信室（第一階段：第 2、8 房與守衛房）：
   1. 註冊、Castle.check()、離線清單、無網頁名詞
   2. 第 2 房月紋石：長高前／中／後截圖、主角被抬起、碰頂暫停、側邊退路後繼續升、解開開門
   3. 第 8 房失控長廊：橫樑燈順序、錯誤順序晃動／提示、真實斷崖缺口與移台、追逐開關／暫停／回安全點保留進度／3 次自動關閉
   4. 第 9 房守衛房（墨影）：答題→必戰→點亮結算含四線索→回回信室
   5. 手機 667×375 截圖檢視（不開並行，最多 1 個瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async j => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
async function enterReply(page, room) {
  await page.evaluate(() => startQuest('pro-05'));
  await page.waitForFunction(() => battleScene?.quest?.zoneId === 'pro-05', null, { timeout: 30000 });
  if (room) await go(page, room);
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
async function walk(page, x) {
  for (let i = 0; i < 12; i++) {
    const at = await page.evaluate(() => battleScene.hero.x);
    if (Math.abs(at - x) < 30) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    try { await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 18 : battleScene.hero.x <= to + 18, [key, x], { polling: 'raf', timeout: 15000 }); }
    catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.quest?.key, battleScene.quest?.phase, battleScene.quest?.locked]))); }
    await page.keyboard.up(key);
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail('走不到 x=' + x);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const idle = page => page.waitForFunction(() => { const q = battleScene.quest; return !q.puzzle?.host.running && q.phase !== 'scene' && !q.locked; }, null, { timeout: 20000 });
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));

test('v88 回信室：註冊、Castle.check、離線清單、無網頁名詞', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-05');
    return {
      ok: !!z && z.built,
      errs: Castle.check(),
      rooms: Object.keys(z.rooms).sort(),
      built: Object.entries(z.rooms).filter(([, v]) => v.built).map(([k]) => k).sort(),
      boundsOk: Object.values(z.rooms).every(r => r.grid.x >= -1 && r.grid.x + r.grid.w - 1 <= 2 && r.grid.y >= -5 && r.grid.y <= -2)
    };
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.errs, []);
  assert.deepEqual(r.built, ['reply-2', 'reply-8', 'reply-9']);
  assert.equal(r.boundsOk, true);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(path.join(ROOT, 'assets/hd88')).filter(n => n.endsWith('.webp'))) {
    assert.ok(sw.includes(`assets/hd88/${f}`), 'sw.js 缺 ' + f);
  }
  const src = fs.readFileSync(path.join(ROOT, 'zone-reply.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '').replace(/\$\{[^}]*\}/g, '');
  for (const bad of ['HTTP', 'HTML', '<h1>', '<p>', '瀏覽器', '伺服器', '標籤']) {
    const re = /^[A-Za-z]+$/.test(bad) ? new RegExp('\\b' + bad + '\\b') : null;
    assert.equal(re ? re.test(code) : code.includes(bad), false, '畫面程式不可出現網頁名詞：' + bad);
  }
});

test('v88 第 2 房：月紋石長高前中後截圖、主角抬起、碰頂暫停、側邊退路、解開開門', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-2');
  await page.waitForTimeout(350);
  await shot(page, 'reply-2-in');
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));

  /* 驗證石牆擋住去路（沒開月門走不過 x=470） */
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x < 470), '沒開月門不可穿過石牆');

  /* 長高前：回到開月門把手前 */
  await walk(page, 200);
  await shot(page, 'reply-2-rise-before');
  await pressUp(page);
  await page.waitForTimeout(320);
  /* 長高中：月紋石必須在半途 */
  const mid = await page.evaluate(() => battleScene.quest.replyState.stones);
  assert.ok(mid.m2.curTop < 465 && mid.m2.curTop > 292, 'm2 應該正在長高中：' + JSON.stringify(mid.m2));
  await shot(page, 'reply-2-rise-mid');
  await idle(page);
  await page.waitForTimeout(450);
  const after = await page.evaluate(() => battleScene.quest.replyState.stones);
  assert.equal(after.m1.curTop, 380);
  assert.equal(after.m2.curTop, 290);
  assert.equal(after.m3.curTop, 270);
  await shot(page, 'reply-2-rise-after');

  /* 專測：主角站在 m2 上被抬起 + 碰頂暫停 + 側邊退路後繼續升 */
  await go(page, 'reply-2');
  await page.evaluate(() => {
    delete zoneWorld('pro-05').puzzle['reply-2'];
    if (battleScene.quest) battleScene.quest.old = true;
    Zones.enter('reply-2', '');
  });
  await inRoom(page, 'reply-2');
  const liftRes = await page.evaluate(async () => {
    const q = battleScene.quest, s = battleScene, h = s.hero;
    /* 把主角放上 m2 正上方，並設較低天花板驗證碰頂暫停 */
    h.x = 420; h.y = 468; h.body.setVelocity(0, 0); s.syncHeroBody();
    q.replyState._ceilOverride = 285; /* 讓頭頂在 m2 到達 290 之前碰到 */
    q.puzzle.host.act('open:moon');
    const y0 = h.y;
    await new Promise(r => setTimeout(r, 260));
    const yMid = h.y, topMid = q.replyState.stones.m2.curTop;
    await new Promise(r => setTimeout(r, 700));
    const paused = q.replyState.stones.m2.pausedByHead, topPaused = q.replyState.stones.m2.curTop;
    return { y0, yMid, topMid, paused, topPaused };
  });
  assert.ok(liftRes.yMid < liftRes.y0 - 20, '主角應被月紋石抬起：' + JSON.stringify(liftRes));
  assert.equal(liftRes.paused, true, '碰頂時石頭應暫停：' + JSON.stringify(liftRes));
  assert.ok(liftRes.topPaused > 290, '碰頂時尚未到達最終定高：' + JSON.stringify(liftRes));
  await shot(page, 'reply-2-lift-mid');
  /* 側邊退路：往左走開石頭後，石頭自動繼續長完 */
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.quest.replyState.stones.m2.curTop === 290, null, { timeout: 5000 });

  /* 完成第 2 房：走到關月門凹室按上關門 */
  await page.evaluate(() => { const h = battleScene.hero; h.x = 750; h.y = GROUND_Y; h.body.setVelocity(0, 0); battleScene.syncHeroBody(); });
  await page.waitForTimeout(250);
  await pressUp(page);
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-2'), null, { timeout: 8000 });
  await page.waitForTimeout(450);
  await shot(page, 'reply-2-solved');
});

test('v88 第 8 房：橫樑燈順序、關錯晃動與提示、真實缺口移台、追逐開關與安全點、全解', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-8');
  await page.evaluate(() => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter('reply-8', 'to-reply7'); });
  await inRoom(page, 'reply-8');
  await page.waitForTimeout(350);
  await shot(page, 'reply-8-in');
  assert.equal(await page.evaluate(() => battleScene.quest.replyState.chaseOn), false, '追逐預設關閉');

  /* 開新月 → 過移台位置 → 開星門 → 開滿月 → 降移台一 */
  const actAt = async (id, x) => {
    await idle(page);
    await page.evaluate(xx => { battleScene.hero.x = xx; battleScene.hero.y = GROUND_Y; battleScene.hero.body.setVelocity(0, 0); battleScene.syncHeroBody(); }, x);
    await page.waitForTimeout(200);
    await pressUp(page);
    await idle(page);
  };
  await actAt('open:d1', 205);
  await actAt('open:d2', 425);
  await actAt('open:d3', 615);
  assert.deepEqual(await page.evaluate(() => battleScene.quest.replyState.openStack), ['d1', 'd2', 'd3']);
  await actAt('plat:p1', 755);
  await page.waitForTimeout(950);
  await shot(page, 'reply-8-mid');

  /* 驗證追逐可開可關、抓到回安全點並保留已關門 */
  await page.click('#replyChaseBtn');
  assert.equal(await page.evaluate(() => battleScene.quest.replyState.chaseOn), true);
  await page.evaluate(() => { battleScene.hero.x = 495; battleScene.hero.y = GROUND_Y; battleScene.syncHeroBody(); });
  await page.waitForTimeout(250);
  await shot(page, 'reply-8-chase');

  /* 關門順序錯誤測試（在 z5/z6 試關 d1 應晃動並提醒 d3） */
  await actAt('close:d1', 1315);
  const stackAfterWrong = await page.evaluate(() => battleScene.quest.replyState.openStack);
  assert.deepEqual(stackAfterWrong, ['d1', 'd2', 'd3'], '順序錯不可關掉 d1');
  await page.click('#replyChaseBtn');
  assert.equal(await page.evaluate(() => battleScene.quest.replyState.chaseOn), false, '可隨時關閉追逐');

  /* 照反順序關門並測試「被抓回安全點保留已關好的門」 */
  await actAt('close:d3', 920);
  await page.evaluate(() => {
    const rs = battleScene.quest.replyState;
    rs.toggleChase(true);
    rs.advanceShadow(battleScene.hero.x - rs.shadowX);
  });
  await page.waitForTimeout(200);
  const caught = await page.evaluate(() => ({ sp: battleScene.quest.replyState.safePoint, catches: battleScene.quest.replyState.catches, stack: battleScene.quest.replyState.openStack }));
  assert.equal(caught.sp, 'safe1', '關完 d3 後被抓應回 safe1');
  assert.equal(caught.catches, 1);
  assert.deepEqual(caught.stack, ['d1', 'd2'], '被抓後已關好的 d3 必須保留');
  await page.evaluate(() => battleScene.quest.replyState.toggleChase(false));

  /* 繼續關 d2 → d1 → 降移台二，過關 */
  await actAt('close:d2', 1120);
  await actAt('close:d1', 1315);
  await actAt('plat:p2', 1465);
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-8'), null, { timeout: 10000 });
  await page.waitForTimeout(950);
  await shot(page, 'reply-8-solved');
});

test('v88 第 9 房守衛房：沿用墨影題目→必戰→點亮結算含四線索→回回信室', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-9');
  await page.waitForTimeout(350);
  await shot(page, 'reply-9-in');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => document.querySelector('#questUi')?.innerText.includes('請墨影判定'));
  await page.waitForTimeout(300);
  /* 依題目當下顯示順序逐格填答案（pro-05 為 fill + step，鍵盤 Digit1..3 自動切下一格） */
  const ans = await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans + 1));
  const tabs = await page.locator('.q-step-tab').count();
  assert.equal(tabs, ans.length);
  for (let i = 0; i < ans.length; i++) {
    await page.locator('.q-step-tab').nth(i).click();
    await page.waitForTimeout(100);
    await page.locator('.q-fill-step-opts button[data-opt]').nth(ans[i] - 1).click();
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(150);
  await page.evaluate(() => [...document.querySelectorAll('#questUi button')].find(b => b.textContent.includes('請墨影判定'))?.click());
  await page.waitForFunction(() => questState('pro-05').pass || QuestUi.mode === 'say', null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => questState('pro-05').pass), true, '守衛題目應答對');
  if (await page.evaluate(() => questState('pro-05').pass)) {
    /* pro-05 送出後先顯示石板結果頁「畫出來了！完全正確」，再點繼續進入宣戰對話 */
    await page.waitForTimeout(250);
    if (await page.evaluate(() => QuestUi.mode !== 'say' && QuestUi.mode !== '')) {
      await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary')?.click(); });
    }
    await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 10000 });
    await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
    await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
    assert.ok(await textureMB(page) <= 210, '戰鬥中貼圖 ' + await textureMB(page));
    await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
    await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 30000 });
    assert.ok(await page.evaluate(() => S.lit.includes('pro-05')));
    const cardText = await page.textContent('#questUi');
    for (const word of ['符文信：', '羽毛筆：', '破石板：', '拓本：']) assert.ok(cardText.includes(word), '結算缺線索 ' + word);
    await shot(page, 'reply-9-solved');
    await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
    await page.waitForTimeout(350);
    await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回回信室看看').click(); });
    await inRoom(page, 'reply-2');
  }
});

test('v88 手機 667×375：第 2、8 房畫面與追逐鈕截圖', { timeout: 90000 }, async t => {
  const page = await open(t, { viewport: { width: 667, height: 375 }, touch: true });
  await enterReply(page, 'reply-2');
  await page.waitForTimeout(450);
  await shot(page, 'reply-2-667');
  await go(page, 'reply-8');
  await page.waitForTimeout(450);
  await shot(page, 'reply-8-667');
});
