/* v74 自動存檔（獨立一格）、盜賊連擊不抖、戰士擊退與距離配合 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { w = 1280, h = 720, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const errors = [];
  const tab = async () => {
    const page = await ctx.newPage();
    page.asked = []; page.answer = true;
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { page.asked.push([d.type(), d.message()]); return page.answer ? d.accept() : d.dismiss(); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    return page;
  };
  t.after(() => assert.deepEqual(errors, []));
  const page = await tab(); page.newTab = tab; return page;
}
/* v84 大地圖開著沒有信使長廊：開遊戲、讀回進度都落在主幹底層大廳；關著才是長廊 */
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && (CASTLE.on ? battleScene.quest?.key === 'trunk-hall' : battleScene.mode === 'explore') && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
async function play(page, job = 'builder', cls = '112', g = '男版') {
  await page.evaluate(async ([job, cls, g]) => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); pickGender(g); $('cls').value = cls; startGame(); }, [job, cls, g]);
  await ready(page);
}
const auto = page => page.evaluate(() => { const a = JSON.parse(localStorage.getItem('wangcheng-auto-v2') || 'null'); return a && [a.job, a.cls, a.lit, a.lv, a.kept]; });

test('v74 有進度就自動存；關掉分頁再開，主選單直接接著玩，10 格一格都沒用到', { timeout: 120000 }, async t => {
  const page = await open(t);
  assert.equal(await page.locator('#btnContinue').isVisible(), false);
  await play(page, 'mechanic', '203');
  await page.waitForTimeout(1700); assert.equal(await auto(page), null, '剛開局沒有進度，不寫');
  await page.evaluate(() => { S.lit.push('pro-01'); S.hero.lv = 4; S.loot.own.push('b-moon'); questState('pro-02').talk = true; save(); });
  await page.waitForFunction(() => localStorage.getItem('wangcheng-auto-v2'), null, { timeout: 5000 });
  assert.deepEqual(await auto(page), ['mechanic', '203', 1, 4, false]);
  /* 沒呼叫 save() 的小進度（經驗），關分頁前也要補上 */
  await page.evaluate(() => { S.hero.xp = 7; S.hero.lv = 5; });
  const b = await page.newTab(); await page.close({ runBeforeUnload: true }); await b.waitForTimeout(600);
  assert.deepEqual(page.asked, [], '不再跳離開提醒'); await b.reload(); await b.waitForFunction(() => preloadState.done);
  assert.equal(await b.textContent('#btnContinue'), '接著上次的冒險：架構師（男）・203 班・Lv 5・1/5 房');
  assert.equal(await b.evaluate(() => localStorage.getItem('wangcheng-slots')), null, '不佔 10 格');
  await b.click('#btnContinue'); await ready(b);
  assert.deepEqual(await b.evaluate(() => [S.job, S.gender, S.cls, S.lit, S.hero.lv, S.hero.xp, S.loot.own.includes('b-moon'), questState('pro-02').talk]), ['mechanic', '男版', '203', ['pro-01'], 5, 7, true, true]);
});

test('v74 讀取畫面最上面是自動存檔，下面照樣 10 格；存檔畫面不會讓人選到它', { timeout: 90000 }, async t => {
  const page = await open(t); await play(page);
  await page.evaluate(() => { S.lit.push('pro-01', 'pro-02'); save(); flushAuto(); backToTitle(); });
  const b = await page.newTab(); await b.click('#btnLoad');
  assert.equal(await b.locator('#slotList .slot').count(), 11); assert.match(await b.locator('#slotList .slot').first().textContent(), /自動.*112 班・Lv 1・2\/5 房.*不佔下面 10 格/);
  await b.locator('#slotList .is-auto').click(); await ready(b); assert.equal(await b.evaluate(() => S.lit.length), 2);
  await b.evaluate(() => openSlots('save')); assert.equal(await b.locator('#slotList .slot').count(), 10); assert.equal(await b.locator('#slotList .is-auto').count(), 0);
  await b.locator('#slotList .slot').first().click(); await b.evaluate(() => flushAuto()); assert.equal((await auto(b))[4], true, '也存進紀錄格了');
  assert.equal(await b.evaluate(() => { closeSlots(); return isCurrentSlot(readSlots()[0], 0); }), true);
  /* 遊戲中開讀取：自動那格就是目前這局，點了只是回去玩 */
  await b.evaluate(() => { S.lit.push('pro-03'); openSlots('load'); }); assert.match(await b.locator('#slotList .is-auto').textContent(), /3\/5 房.*目前這局/);
  await b.locator('#slotList .is-auto').click(); await ready(b); assert.equal(await b.evaluate(() => S.lit.length), 3); assert.deepEqual(b.asked, []);
});

test('v74 上一局只在自動存檔裡：開新局、讀別格前先問；新的一局還沒進度前，舊的都還在', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page, 'builder', '112');
  await page.evaluate(() => { S.lit.push('pro-01'); saveToSlot(2); S.lit.push('pro-02'); save(); flushAuto(); });
  const b = await page.newTab(); b.answer = false;
  await b.evaluate(() => newAdventure()); assert.match(b.asked[0][1], /還沒存進紀錄格.*開始新的冒險後/); assert.match(b.asked[0][1], /2\/5 房/);
  assert.equal(await b.locator('#scr-title').isVisible(), true);
  assert.equal(await b.evaluate(() => loadFromSlot(2)), false); assert.equal(b.asked.length, 2);
  b.answer = true; await b.evaluate(() => newAdventure()); await play(b, 'appraiser', '301');
  await b.evaluate(() => { save(); flushAuto(); }); assert.deepEqual((await auto(b)).slice(0, 3), ['builder', '112', 2], '新局還沒進度，不蓋');
  await b.evaluate(() => { S.lit.push('pro-01'); save(); flushAuto(); }); assert.deepEqual((await auto(b)).slice(0, 3), ['appraiser', '301', 1]);
  /* 存進紀錄格之後開新局就不用問 */
  await b.evaluate(() => { saveToSlot(5); }); b.asked.length = 0; await b.evaluate(() => newAdventure()); assert.deepEqual(b.asked, []);
});

test('v74 壞掉的自動存檔不會讓遊戲打不開；寫不進去才在離開前提醒；清除本機紀錄會一起清掉', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(() => localStorage.setItem('wangcheng-auto-v2', '{"at":1'));
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  assert.equal(await page.locator('#btnContinue').isVisible(), false); await play(page);
  const r = await page.evaluate(() => { S.lit.push('pro-01'); const old = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'wangcheng-auto-v2') throw new Error('Quota'); return old.call(this, k, v); };
    const ok = flushAuto(), e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); Storage.prototype.setItem = old; const f = new Event('beforeunload', { cancelable: true }); dispatchEvent(f); return [ok, e.defaultPrevented, f.defaultPrevented]; });
  assert.deepEqual(r, [false, true, false]); assert.equal((await auto(page))[2], 1);
  assert.match(await page.evaluate(() => String(clearDevice)), /AUTO_STORE/);
  assert.deepEqual(await page.evaluate(() => { deviceWiped = true; localStorage.removeItem('wangcheng-auto-v2'); S.lit.push('pro-02'); save(); return [flushAuto(), localStorage.getItem('wangcheng-auto-v2')]; }), [false, null], '清除後不寫回');
});

test('v74 遊戲中匯入 CSV：還沒存進紀錄格就先問，取消不開選檔；存過就不問', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page); let picked = 0; page.on('filechooser', () => picked++);
  await page.evaluate(() => { S.lit.push('pro-01'); save(); flushAuto(); });
  page.answer = false; await page.evaluate(() => { Teacher.enter(); importCSV(); }); await page.waitForTimeout(300);
  assert.match(page.asked[0][1], /還沒存進紀錄格，匯入 CSV後/); assert.equal(picked, 0);
  page.asked.length = 0; await page.evaluate(() => { saveToSlot(0); closeSlots(); importCSV(); }); await page.waitForTimeout(300);
  assert.deepEqual(page.asked, []); assert.equal(picked, 1);
});

test('v74 兩個分頁：自動存檔被另一局換掉時，這邊讀取前先問、離開前提醒；讀進來不會馬上寫回去', { timeout: 120000 }, async t => {
  const a = await open(t); await play(a, 'builder', '112');
  await a.evaluate(() => { S.lit.push('pro-01', 'pro-02'); save(); flushAuto(); });
  const b = await a.newTab(); await b.evaluate(() => newAdventure()); await play(b, 'appraiser', '301');
  await b.evaluate(() => { S.lit.push('pro-01'); save(); flushAuto(); });
  await a.waitForFunction(() => autoStolen, null, { timeout: 5000 });
  const leave = () => a.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
  assert.equal(await leave(), true); assert.deepEqual((await auto(a)).slice(0, 2), ['appraiser', '301'], '沒有新進度就不搶回來');
  /* a 存進紀錄格、重新整理，都不可以蓋掉 b 唯一的那一份 */
  await a.evaluate(() => { saveToSlot(3); closeSlots(); flushAuto(); }); assert.equal(await leave(), false); await a.waitForTimeout(1700);
  assert.deepEqual((await auto(a)).slice(0, 2), ['appraiser', '301'], '手動存檔不蓋另一局的自動存檔');
  await a.evaluate(() => { S.hero.xp += 3; }); a.answer = true; await a.evaluate(() => { leaveQuietly = true; const legacy = JSON.parse(JSON.stringify(S)); delete legacy.classes[legacy.cls].abilityVersion; Storage.prototype.setItem.call(sessionStorage, LIVE_STORE, JSON.stringify(legacy)); autoMark = autoMarkNow(); });
  await a.reload(); await a.waitForFunction(() => preloadState.done);
  /* 重新整理後會自動回到房間：等進房的存檔都跑完再看（進房時補算狼、霧，曾經被當成新進度把另一局蓋掉） */
  await ready(a); await a.waitForTimeout(1700);
  assert.deepEqual((await auto(a)).slice(0, 2), ['appraiser', '301'], '重新整理回到房間後也不蓋');
  assert.deepEqual(await a.evaluate(() => [S.relics.wolf, autoStolen]), [true, true], '能力照樣補上');
  assert.deepEqual(await a.evaluate(() => { flushAuto(); return [S.job, autoStolen]; }), ['builder', true]); assert.deepEqual((await auto(a)).slice(0, 2), ['appraiser', '301'], '重新整理後也不蓋');
  a.answer = false; a.asked.length = 0; assert.equal(await a.evaluate(() => loadAuto()), false);
  assert.match(a.asked[0][1], /讀取自動存檔後[\s\S]*112 班/); assert.deepEqual(await a.evaluate(() => [S.job, S.lit.length]), ['builder', 2]);
  a.answer = true; assert.equal(await a.evaluate(() => loadAuto()), true); await ready(a);
  assert.deepEqual(await a.evaluate(() => [S.job, S.cls, S.lit.length]), ['appraiser', '301', 1]);
  /* b 繼續玩並寫入；a 剛讀進來、沒有新進度，不可以拿舊的蓋掉 */
  await b.evaluate(() => { S.lit.push('pro-02'); save(); flushAuto(); }); await a.evaluate(() => { save(); flushAuto(); }); await a.waitForTimeout(1700);
  assert.equal((await auto(a))[2], 2);
});

test('v74 空間不足：當下就在畫面上說，存檔畫面也看得到；恢復後照常自動存', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  const r = await page.evaluate(() => { const old = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'wangcheng-auto-v2') throw new Error('Quota'); return old.call(this, k, v); };
    S.lit.push('pro-01'); flushAuto(); const said = $('tutorialMsg').textContent; openSlots('save'); const status = $('slotStatus').textContent; closeSlots(); Storage.prototype.setItem = old; return [said, status, flushAuto(), autoFailed]; });
  assert.match(r[0], /自動存檔失敗/); assert.match(r[1], /自動存檔失敗/); assert.deepEqual(r.slice(2), [true, false]);
});

for (const [w, h, touch] of [[667, 375, true], [1024, 768, true], [1280, 720, false]]) test(`v74 ${w}×${h} 主選單的「接著上次的冒險」與自動存檔那一格不被切`, { timeout: 60000 }, async t => {
  const page = await open(t, { w, h, touch }); await play(page, 'appraiser', '112');
  await page.evaluate(() => { for (const r of ROOMS) S.lit.push(r.id); S.hero.lv = 20; save(); flushAuto(); });
  const b = await page.newTab();
  const cut = sel => b.evaluate(sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1; }, sel);
  for (const sel of ['#btnNew', '#btnLoad', '#btnContinue', '#btnTeacher']) assert.equal(await cut(sel), false, sel);
  await b.click('#btnLoad'); assert.equal(await cut('#slotList .is-auto'), false); assert.equal(await cut('#slotClose'), false, '關閉鈕在畫面內'); if (process.env.SHOT) await b.screenshot({ path: `${process.env.SHOT}-${w}-slots.png` });
  await b.keyboard.press('Escape'); if (process.env.SHOT) { await b.waitForTimeout(300); await b.screenshot({ path: `${process.env.SHOT}-${w}-title.png` }); }
});

for (const g of ['男版', '女版']) test(`v74 盜賊${g}連打不抖：每一下身體只朝一個方向走，連擊空檔不併腳站直，停手才站直`, { timeout: 90000 }, async t => {
  const page = await open(t); await play(page, 'mechanic', '112', g);
  const r = await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.clearAttacks(); let now = s.time.now; const step = () => phaserGame.step(now += 1000 / 60, 1000 / 60);
    for (let i = 0; i < 40; i++) step();
    const tops = {}, top = () => { const v = s.heroVisual, f = v.frame, k = v.texture.key + f.name; if (tops[k] === undefined) { const c = document.createElement('canvas'); c.width = f.cutWidth; c.height = f.cutHeight; const x = c.getContext('2d'); x.drawImage(f.source.image, f.cutX, f.cutY, c.width, c.height, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data; let y = 0; for (; y < c.height; y++) { let n = 0; for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 120) n++; if (n > 14) break; } tops[k] = y; }
      return (v.displayOriginY - tops[k]) * v.scaleY; };
    const swings = {}, stands = []; let id = 0, last = -1;
    for (let i = 0; i < 130; i++) { if (i % 3 === 0) s.attack(1); step(); if (s.atkSeq !== last) { last = s.atkSeq; id++; }
      if (id < 1) continue; (swings[id] ??= { stage: s.comboStage, y: [] }).y.push(top()); if (s.heroVisual.texture.key === s.cfg.sheet) stands.push(i); }
    const turns = y => { let n = 0, dir = 0, ref = y[0]; for (const v of y) { if (Math.abs(v - ref) < 3) continue; const e = Math.sign(v - ref); if (dir && e !== dir) n++; dir = e; ref = v; } return n; };
    const out = { turns: Object.values(swings).filter(x => x.stage < 2).map(x => turns(x.y)), stands, stages: s.weapon().stages.map(x => [x.dur, x.cancel]) };
    for (let i = 0; i < 90; i++) step(); out.rest = s.heroVisual.texture.key === s.cfg.sheet; return out; });
  assert.ok(r.turns.length >= 4 && r.turns.every(n => n === 0), '一下之內不可以高→低→高 ' + JSON.stringify(r));
  assert.deepEqual(r.stands, [], '連打時不站直'); assert.equal(r.rest, true, '停手後站直');
  assert.deepEqual(r.stages.slice(0, 2), [[240, 130], [250, 135]], '攻速不變');
});

test('v74 戰士：鎚頭構得到的怪三下都中，遠一點就打不到（不再隔空打人）', { timeout: 90000 }, async t => {
  for (const g of ['男版', '女版']) {
    const page = await open(t); await play(page, 'builder', '112', g);
    const r = await page.evaluate(() => {
      const s = battleScene; FOES.off = false; phaserGame.loop.sleep(); let now = s.time.now; const step = () => phaserGame.step(now += 1000 / 60, 1000 / 60), out = {};
      for (const m of s.mobs.getChildren().slice()) { m.getData('shadow').destroy(); m.destroy(); } s.respawns.length = 0; s.hurtHero = () => {};
      for (const d of [50, 90, 115, 160]) {
        s.clearAttacks(); s.comboStage = -1; s.comboRestUntil = 0; s.lastAtk = -1e9; s.hero.setPosition(800, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
        s.spawnMobs([[1000, 'skeleton']]); const m = s.mobs.getChildren().at(-1); m.setData({ hp: 1e6, maxhp: 1e6, home: 840 + d });
        for (let i = 0; i < 20; i++) { m.x += 800 + d - m.body.left; m.body.updateFromGameObject(); m.setVelocity(0, 0); m.setData('lockUntil', 1e12); step(); }
        const seen = [], real = s.damageMob; s.damageMob = function (x, dm, f, c, stage, ...a) { if (x === m) seen.push(stage + 1); real.call(this, x, dm, f, c, stage, ...a); m.setData('lockUntil', 1e12); };
        for (let i = 0; i < 75; i++) { if (i % 3 === 0 && s.comboStage < 2) s.attack(1); step(); }
        delete s.damageMob; out[d] = seen.join(''); m.getData('shadow').destroy(); m.destroy(); s.respawns.length = 0; }
      return out; });
    assert.equal(r[50], '123', g + JSON.stringify(r)); assert.equal(r[90], '123', g + JSON.stringify(r)); assert.match(r[115], /^1/); assert.equal(r[160], '', '鎚頭外 40px 打不到 ' + g + JSON.stringify(r));
    await page.close();
  }
});
