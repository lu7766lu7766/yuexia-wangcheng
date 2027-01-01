/* v82 隨時可中斷：關鍵步驟立即存、「已記入旅誌」、回來停在哪、答對不重答、戰鬥中離開不算敗北、重新載入不重複領獎 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄', ROOT);

async function open(t, { w = 844, h = 390, singleRoom = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const errors = [];
  t.after(() => assert.deepEqual(errors, []));
  const tab = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    await page.route('**/*', r => {
      const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort();
      /* v89 五關皆已分區化：此參數僅用於測試自備「單房關卡」樣本（略過分區註冊，保留原 QUEST_ROOMS['pro-05']） */
      if (singleRoom && /\/js\/zones\/zone-reply(-rooms|-view)?\.js$/.test(u.pathname)) return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: '' });
      const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
      return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 });
    });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    return page;
  };
  return { ctx, tab };
}
/* v84 大地圖開著沒有信使長廊：開遊戲、讀回進度都落在主幹底層大廳；關著才是長廊 */
const ready = (page, mode = 'explore') => page.waitForFunction(m => battleScene?.sys.isActive() && (m === 'explore' && typeof CASTLE !== 'undefined' && CASTLE.on ? battleScene.quest?.key === 'trunk-hall' : battleScene.mode === m) && battleScene.hero?.body.blocked.down && !enteringExplore, mode, { timeout: 30000 });
const inRoom = async (page, id) => { await page.waitForFunction(id => battleScene?.sys.isActive() && battleScene.quest?.id === id && battleScene.hero?.body.blocked.down && !enteringExplore, id, { timeout: 30000 }); };
async function game(t, opt) {
  const env = await open(t, opt), page = await env.tab();
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await ready(page);
  return { ...env, page };
}
/* 關掉分頁再開（sessionStorage 清掉，只剩自動存檔） */
async function reopen(env) {
  await env.page.close({ runBeforeUnload: true });
  env.page = await env.tab();
  return env.page;
}
const auto = page => page.evaluate(() => JSON.parse(localStorage.getItem('wangcheng-auto-v2'))?.data);
const said = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const enterRoom = async (page, id) => { await page.evaluate(id => startQuest(id), id); await inRoom(page, id); };
async function look(page, id) {
  await page.evaluate(id => battleScene.quest.look(id), id);
  await page.waitForFunction(() => QuestUi.mode === 'say'); await said(page);
}
/* 按畫面上正確的答案（排序題用出題資料排好） */
const answer = page => page.evaluate(() => {
  const q = battleScene.quest, pages = questPages(q.data), qdef = pages[q.page];
  q.judge({ ok: true }, qdef);
});

test('v82 看完線索、答對一頁、通過考驗當下就寫進自動存檔，角落顯示「已記入旅誌」', { timeout: 90000 }, async t => { /* v85/v87/v88/v89 五關皆已分區化，改用測試自備單房樣本（略過 zone-reply.js）保留全部斷言 */
  const env = await game(t, { singleRoom: true }), { page } = env;
  await enterRoom(page, 'pro-05');
  await page.evaluate(() => { battleScene.quest.q.talk = true; });
  await page.waitForTimeout(3200);
  await look(page, 'reply-letter');
  assert.deepEqual((await auto(page)).classes['112'].quest['pro-05'].found, ['reply-letter'], '不等 1.5 秒');
  await look(page, 'reply-quill');
  assert.equal((await auto(page)).classes['112'].quest['pro-05'].found.length, 2);
  await page.waitForFunction(() => $('journalSaved').hidden, null, { timeout: 4000 });
  /* 打怪撿東西這種背景寫入不跳提示 */
  await page.evaluate(() => { S.hero.xp += 1; flushAuto(); });
  assert.equal(await page.evaluate(() => $('journalSaved').hidden), true);
  await page.waitForTimeout(3100);
  await look(page, 'reply-slab');
  assert.equal(await page.textContent('#journalSaved'), '已記入旅誌');
  assert.equal(await page.locator('#journalSaved').isVisible(), true);
  await look(page, 'reply-rubbing');
  /* v87：回信室只有 1 頁，兩頁中途續答改進地圖室守衛房（map-9）驗 answered=1 與 2 / 2 */
  await page.evaluate(() => { zoneWorld('pro-03').solved.push('map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8', 'trunk'); save(true); startQuest('pro-03'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-1' && battleScene.hero?.body.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => Zones.enter('map-9', 'back'));
  await inRoom(page, 'pro-03');
  await page.evaluate(() => battleScene.quest.ask());
  await answer(page);
  assert.equal((await auto(page)).classes['112'].quest['pro-03'].answered, 1);
  /* 第二頁之前整個關掉：回來在同一間房，從第二頁接著答 */
  const b = await reopen(env);
  assert.match(await b.textContent('#resumeLocation'), /上次停在地圖室/);
  await b.click('#btnContinue'); await inRoom(b, 'pro-03');
  await b.evaluate(() => battleScene.quest.ask());
  assert.equal(await b.textContent('.q-page-no'), '2 / 2');
  await answer(b);
  assert.equal((await auto(b)).classes['112'].quest['pro-03'].pass, true);
});

test('v82 守衛戰中途關掉不算敗北，回來直接再戰；打贏領獎後重新載入不會再領一次', { timeout: 120000 }, async t => {
  const env = await game(t);
  await enterRoom(env.page, 'pro-01');
  const square = p => p.waitForFunction(() => battleScene?.sys.isActive() && battleScene.quest?.key === 'square' && battleScene.hero?.body.blocked.down, null, { timeout: 30000 });
  await env.page.evaluate(() => Zones.enter('square', 'back')); await square(env.page); /* v83：守衛在城門廣場 */
  await env.page.evaluate(() => { Object.assign(battleScene.quest.q, { talk: true, found: ['clock', 'mirror'], pass: true }); save(true); battleScene.quest.startFight(); });
  await env.page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 30000 });
  let b = await reopen(env);
  assert.equal(await b.textContent('#resumeLocation'), '上次停在城門・守衛廳，已通過考驗，可直接再戰');
  await b.click('#btnContinue'); await inRoom(b, 'pro-01'); await square(b);
  assert.deepEqual(await b.evaluate(() => [battleScene.quest.phase, S.quest['pro-01'].lose, S.quest['pro-01'].pass]), ['explore', 0, true]);
  await b.evaluate(() => battleScene.quest.startFight());
  await b.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 30000 });
  await b.evaluate(() => battleScene.quest.won());
  const reward = () => b.evaluate(() => JSON.stringify([S.lit, S.hero, S.moonShards, S.equipment, S.loot.own, S.loot.scraps, S.quest['pro-01']?.pass]));
  const got = await reward(), stored = await auto(b);
  assert.deepEqual(stored.lit, ['pro-01'], '領獎當下就寫入');
  /* 演出還沒完就重新整理 */
  await b.reload(); await b.waitForFunction(() => preloadState.done); await square(b); /* v84 打完守衛人還在城裡 */
  assert.equal(await reward(), got);
  b = await reopen(env);
  assert.equal(await b.textContent('#resumeLocation'), '上次停在城門・守衛廳，鑰匙 0/3'); /* v84 沒有長廊：寫目前所在的房間，繼續也回到那一間 */
  await b.click('#btnContinue'); await square(b);
  assert.equal(await reward(), got);
});

test('v82 同一分頁重新載入回到原本的房間；回主選單再繼續是原地接著玩', { timeout: 90000 }, async t => {
  const { page } = await game(t, { singleRoom: true });
  await enterRoom(page, 'pro-05');
  await look(page, 'reply-letter');
  await page.evaluate(() => { battleScene.hero.x += 137; window.mark = battleScene; backToTitle(); });
  assert.equal(await page.textContent('#resumeLocation'), '上次停在回信室，線索 1／4');
  await page.click('#btnContinue'); await inRoom(page, 'pro-05');
  assert.equal(await page.evaluate(() => battleScene === window.mark), true, '場面還在就不重開');
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await inRoom(page, 'pro-05');
  assert.deepEqual(await page.evaluate(() => S.quest['pro-05'].found), ['reply-letter']);
});

test('v82 最終 Boss 戰中途離開：回長廊，不直接開打；老師關掉的房間也不硬進', { timeout: 120000 }, async t => {
  const env = await game(t, { singleRoom: true });
  await env.page.evaluate(() => { S.lit = ROOMS.map(r => r.id); save(true); startBossBattle(); });
  await ready(env.page, 'boss');
  let b = await reopen(env);
  assert.equal(await b.textContent('#resumeLocation'), '上次停在迷途信使戰前');
  await b.click('#btnContinue'); await ready(b);
  await b.waitForTimeout(600);
  assert.deepEqual(await b.evaluate(() => [battleScene.quest?.key, S.boss]), ['trunk-hall', 100]); /* v84 回主幹底層大廳，不直接開打 */
  await enterRoom(b, 'pro-05'); await b.evaluate(() => save(true));
  b = await reopen(env);
  await b.evaluate(() => { Gates.closed = id => id === 'pro-05' ? '老師還沒開放' : ''; });
  await b.click('#btnContinue'); await ready(b);
  await b.waitForTimeout(600);
  assert.equal(await b.evaluate(() => battleScene.quest?.key), 'trunk-hall');
});
