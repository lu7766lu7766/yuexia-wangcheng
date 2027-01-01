/* v85 存檔與換房修正：兩個分頁玩同一局不掉進度、地圖進度會自動存、載圖時暫停不卡死、換房不留動畫、壞掉的地圖存檔開得起來 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  const tab = async () => {
    const page = await ctx.newPage(); page.asked = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { page.asked.push(d.message()); return d.accept(); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    await page.evaluate(() => { TRIAL.on = AIR_JUMP.trial = false; FOES.off = true; });
    return page;
  };
  t.after(() => assert.deepEqual(errors, []));
  const page = await tab(); page.newTab = tab; return page;
}
const ready = (page, key = 'trunk-hall') => page.waitForFunction(k => battleScene?.sys.isActive() && battleScene.quest?.key === k && !battleScene.quest.busy && !enteringExplore && battleScene.hero?.body.blocked.down, key, { timeout: 30000 });
async function play(page) {
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await ready(page);
}
const enter = async (page, key) => { await page.evaluate(k => Zones.enter(k), key); await ready(page, key); };
/* 無頭瀏覽器的每個分頁都說自己有焦點：這裡指定誰才是玩家正在看的 */
const look = (page, on) => page.evaluate(v => { document.hasFocus = () => v; dispatchEvent(new Event(v ? 'focus' : 'blur')); }, on);
const autoKeys = page => page.evaluate(() => readAuto().data.classes[S.cls].castle.zones['pro-01']?.keys || []);
const giveKey = page => page.evaluate(() => { const w = zoneWorld('pro-01'); w.solved.push('bridge'); w.seen.push('bridge', 'court'); w.keys.push('moon'); save(true); });

test('v94 兩個分頁各玩一局：這邊只是重走去過的房，不可以蓋掉另一局的自動存檔；真的有進度才寫', { timeout: 120000 }, async t => {
  const a = await open(t); await play(a);
  for (const room of ['trunk-east', 'trunk-upper', 'trunk-hall']) await enter(a, room); /* 第一次走到算探索進度，先走過 */
  await a.evaluate(() => {
    FOES.off = false; battleScene.invulnUntil = 1e12; flushAuto();
    localStorage.setItem(AUTO_STORE, JSON.stringify({ run: 'foreign', rev: 'a0', kept: true, data: { started: true, run: 'foreign', lit: ['pro-03'] } }));
    autoStolen = true; stolenBase = progressMark();
  });
  for (const room of ['trunk-east', 'trunk-hall', 'trunk-east']) {
    const gap = await a.evaluate(() => S.loot.gap);
    await enter(a, room); await a.waitForFunction(n => S.loot.gap !== n, gap, { timeout: 15000 }); /* 金色信鬼的計數動了才測得到東西 */
    assert.deepEqual(await a.evaluate(() => { save(true); return [flushAuto(), readAuto().run]; }), [false, 'foreign'], '走到 ' + room + ' 就蓋掉了另一局');
  }
  assert.deepEqual(await a.evaluate(() => { zoneWorld('pro-01').keys.push('moon'); return [flushAuto(), readAuto().run === S.run]; }), [true, true]);
});

test('v94 讀不懂的存檔空間不足、留不下備份時：寧可存檔失敗，也不蓋掉唯一的原文', { timeout: 60000 }, async t => {
  const a = await open(t); await play(a);
  const r = await a.evaluate(() => {
    const real = Storage.prototype.setItem, out = {};
    Storage.prototype.setItem = function (k, v) { if (String(k).endsWith('-broken')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); };
    localStorage.removeItem(AUTO_STORE + '-broken'); localStorage.removeItem(SLOT_STORE + '-broken');
    real.call(localStorage, AUTO_STORE, '{壞掉的自動存檔'); real.call(localStorage, SLOT_STORE, '{壞掉的紀錄格');
    zoneWorld('pro-01').keys.push('moon'); S.savedMark = null; window.alert = () => {};
    out.auto = [flushAuto(), localStorage.getItem(AUTO_STORE)]; out.slot = [saveToSlot(0), localStorage.getItem(SLOT_STORE)];
    Storage.prototype.setItem = real; /* 清出空間以後：先留備份，再照常存 */
    out.after = [flushAuto(), localStorage.getItem(AUTO_STORE + '-broken'), readAuto().run === S.run, saveToSlot(0), localStorage.getItem(SLOT_STORE + '-broken'), !!readSlots()[0]];
    return out;
  });
  assert.deepEqual(r, { auto: [false, '{壞掉的自動存檔'], slot: [false, '{壞掉的紀錄格'], after: [true, '{壞掉的自動存檔', true, true, '{壞掉的紀錄格', true] });
});

test('v94 紀錄第二次壞掉、內容不同：另外再留一份，第一份不動，清除裝置時一起清', { timeout: 60000 }, async t => {
  const a = await open(t); await play(a);
  const r = await a.evaluate(() => {
    window.alert = () => {}; const at = k => localStorage.getItem(k), out = [];
    for (const [store, save] of [[SLOT_STORE, () => saveToSlot(0)], [AUTO_STORE, () => flushAuto()]]) {
      zoneWorld('pro-01').keys.push('moon');
      for (const raw of ['{第一次壞', '{第二次壞', '{第二次壞']) { S.savedMark = Math.random(); localStorage.setItem(store, raw); out.push(save()); }
      out.push(at(store + '-broken'), at(store + '-broken-2'), at(store + '-broken-3'));
    }
    return out;
  });
  assert.deepEqual(r, [true, true, true, '{第一次壞', '{第二次壞', null, true, true, true, '{第一次壞', '{第二次壞', null]);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'js/story/teacher.js'), 'utf8'), /-broken-\\d\+\$\/\.test\(key\)/);
});

test('v85 兩個分頁玩同一局：舊的那頁換房不會蓋掉新鑰匙；回到舊分頁就接上最新進度', { timeout: 120000 }, async t => {
  const a = await open(t); await play(a); await enter(a, 'trunk-upper'); await a.evaluate(() => flushAuto());
  await look(a, false);
  const b = await a.newTab(); await b.evaluate(() => loadAuto()); await ready(b, 'trunk-upper');
  await b.evaluate(() => flushAuto()); await look(b, false);
  await look(a, true); await ready(a, 'trunk-upper'); await giveKey(a); assert.deepEqual(await autoKeys(a), ['moon']);
  /* b 還是舊的：背景裡換房、按存檔都不可以寫回去 */
  await b.evaluate(() => Zones.enter('trunk-east')); await ready(b, 'trunk-east');
  await b.evaluate(() => { save(true); flushAuto(); });
  assert.deepEqual(await autoKeys(b), ['moon'], '舊分頁蓋掉了新鑰匙');
  /* 玩家點回 b：換成最新進度，鑰匙在，之後照常寫得進去 */
  await look(a, false); await look(b, true); await ready(b, 'trunk-upper');
  assert.deepEqual(await b.evaluate(() => zoneWorld('pro-01').keys), ['moon']);
  await b.waitForFunction(() => $('tutorialMsg').textContent === '已接上另一個分頁的最新進度。', null, { timeout: 5000 });
  await b.evaluate(() => { zoneWorld('pro-01').keys.push('drop'); save(true); });
  assert.deepEqual((await autoKeys(b)).sort(), ['drop', 'moon']);
  /* a 沒切回去就重新整理：不可以用自己記的舊進度 */
  await a.reload(); await a.waitForFunction(() => preloadState.done);
  assert.deepEqual((await a.evaluate(() => zoneWorld('pro-01').keys)).sort(), ['drop', 'moon']);
  assert.deepEqual([...a.asked, ...b.asked], [], '同一局不必問');
});

test('v85 停在主選單、開著選單的舊分頁也接得上；自己讀舊紀錄格是玩家的決定，照讀', { timeout: 120000 }, async t => {
  const a = await open(t); await play(a); await enter(a, 'trunk-upper'); await a.evaluate(() => { flushAuto(); saveToSlot(0); closeSlots(); });
  await look(a, false);
  const b = await a.newTab(); await b.evaluate(() => loadAuto()); await ready(b, 'trunk-upper'); await b.evaluate(() => { flushAuto(); });
  await look(b, false); await look(a, true); await a.evaluate(() => backToTitle()); await look(a, false);
  await look(b, true); await b.waitForFunction(() => battleScene?.sys.isActive() && !enteringExplore && !battleScene.stale); await giveKey(b); await look(b, false);
  await look(a, true);
  assert.deepEqual(await a.evaluate(() => [$('scr-title').classList.contains('hidden'), zoneWorld('pro-01').keys]), [false, ['moon']]);
  await a.evaluate(() => continueGame()); await a.waitForFunction(() => battleScene?.sys.isActive() && !enteringExplore && !battleScene.stale);
  await a.evaluate(() => openMenu()); await look(a, false);
  await look(b, true); await b.waitForFunction(() => !enteringExplore); await b.evaluate(() => { zoneWorld('pro-01').keys.push('drop'); save(true); }); await look(b, false);
  await look(a, true); await a.waitForFunction(() => battleScene?.sys.isActive() && !enteringExplore);
  assert.deepEqual(await a.evaluate(() => [overlayOpen(), zoneWorld('pro-01').keys.length]), [false, 2]);
  /* 讀紀錄格：回到沒有鑰匙的時候，而且寫得進自動存檔 */
  await a.evaluate(() => loadFromSlot(0)); await a.waitForFunction(() => !enteringExplore);
  await a.evaluate(() => { S.hero.xp += 1; save(true); });
  assert.deepEqual(await autoKeys(a), []);
});

test('v85 只在大地圖探索也算有進度；剛開局站在大廳不算', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  assert.equal(await page.evaluate(() => { flushAuto(); return readAuto(); }), null);
  await enter(page, 'trunk-upper');
  assert.equal(await page.evaluate(() => { flushAuto(); return readAuto().data.castle.room; }), 'trunk-upper');
});

test('v85 換房還在載圖時按暫停：恢復後照常走進新房間，不會卡住', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  await page.evaluate(() => {
    battleScene.dropTexture('t-bg-hall-east');
    const load = Castle.ensureRoomTextures.bind(Castle);
    Castle.ensureRoomTextures = async (...a) => { const r = await load(...a); await new Promise(r => setTimeout(r, 500)); return r; };
    const op = Castle.openings('trunk-hall').find(o => o.to === 'trunk-east'); Zones.edgeGo(battleScene.quest, 'trunk-east', op.dir, op);
    openMenu();
  });
  await page.waitForTimeout(1000);
  assert.deepEqual(await page.evaluate(() => [phaserGame.scene.isPaused('Explore'), battleScene.quest.key]), [true, 'trunk-hall']);
  await page.evaluate(() => closeMenu()); await ready(page, 'trunk-east');
  /* 冷載換房多次，關場監聽器不可以越積越多 */
  const n = await page.evaluate(async () => {
    const s = battleScene, frame = () => new Promise(requestAnimationFrame), out = [];
    Castle.ensureRoomTextures = async () => true;
    for (let i = 0; i < 8; i++) { const to = i % 2 ? 'trunk-east' : 'trunk-hall', key = Castle.roomDef(to).bg; if (s.textures.exists(key)) s.dropTexture(key); const op = Castle.openings(s.quest.key).find(o => o.to === to); Zones.edgeGo(s.quest, to, op.dir, op); while (s.quest.key !== to) await frame(); out.push(s.events.listenerCount('shutdown')); }
    return out;
  });
  assert.equal(n.at(-1), n[1], n.join());
  const x = await page.evaluate(() => battleScene.hero.x);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(500); await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x) > x + 40, '換房後走得動');
});

test('v85 來回換房 12 趟：沒有動畫留在已經拆掉的東西上', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page);
  const r = await page.evaluate(async () => {
    const s = battleScene, frame = () => new Promise(requestAnimationFrame);
    const dead = () => s.tweens.tweens.filter(t => t.targets?.some(o => o && 'scene' in o && !o.scene)).length;
    const go = async k => { const op = Castle.openings(s.quest.key).find(o => o.to === k); Zones.edgeGo(s.quest, k, op.dir, op); while (s.quest.busy || CastleRun.prefetched.size) await frame(); await frame(); };
    await go('trunk-east'); await go('trunk-upper'); await new Promise(r => setTimeout(r, 100));
    const loops = () => s.tweens.tweens.filter(t => t.data?.[0]?.repeat === -1).length, first = loops(); /* 只數一直循環的；短動畫會自己結束 */
    for (let i = 0; i < 12; i++) { await go('trunk-east'); await go('trunk-upper'); }
    await new Promise(r => setTimeout(r, 100));
    return { first, last: loops(), dead: dead() };
  });
  assert.equal(r.dead, 0, JSON.stringify(r)); assert.equal(r.last, r.first, JSON.stringify(r)); assert.ok(r.first > 0);
});

test('v85 分頁裡的大地圖存檔缺欄位或型別錯：重新整理照樣進得去', { timeout: 90000 }, async t => {
  const page = await open(t); await play(page); await enter(page, 'trunk-upper');
  for (const bad of [{ zone: 'trunk', room: 'trunk-hall' }, { zone: 'trunk', room: 'trunk-hall', zones: { trunk: null, 'pro-01': 'x' }, echoes: 5 }, { zone: 'trunk', room: 'trunk-hall', zones: { trunk: { seen: 42, solved: 7, log: 'x' } } }]) {
    /* 自動存檔同時是另一局的、而且也壞在同一欄：開機比對兩份時不可以報錯 */
    await page.evaluate(c => { deviceWiped = true; const a = { at: 1, run: 'other', rev: 'r', kept: false, job: 'builder', cls: '112', lit: 0, lv: 1, boss: 100, data: { ...JSON.parse(JSON.stringify(S)), castle: c, classes: { 112: { ...JSON.parse(JSON.stringify(S.classes['112'])), castle: c } } } }; localStorage.setItem(AUTO_STORE, JSON.stringify(a)); const v = JSON.parse(sessionStorage.getItem(LIVE_STORE)); v.classes[v.cls].castle = c; v.castle = c; sessionStorage.setItem(LIVE_STORE, JSON.stringify(v)); sessionStorage.removeItem('wangcheng-autoreload-at'); }, bad);
    await page.reload(); await page.waitForFunction(() => preloadState.done);
    assert.equal(await page.evaluate(() => typeof S.castle.zones), 'object');
    await page.evaluate(() => { if (!$('scr-title').classList.contains('hidden')) continueGame(); }); await ready(page);
  }
});

test('v85 分頁暫存寫不進去（空間滿）：重新整理後用自動存檔裡比較新的那份，不會少拿到的鑰匙', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page); await giveKey(page);
  await page.evaluate(() => { const old = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === LIVE_STORE) throw new Error('Quota'); return old.call(this, k, v); }; zoneWorld('pro-01').keys.push('drop'); save(true); });
  assert.deepEqual((await autoKeys(page)).sort(), ['drop', 'moon']);
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  assert.deepEqual((await page.evaluate(() => { flushAuto(); return zoneWorld('pro-01').keys; })).sort(), ['drop', 'moon']);
  assert.deepEqual((await autoKeys(page)).sort(), ['drop', 'moon']);
});

test('v85 v84 的舊分頁還開著：它寫自己的那一格，蓋不到新進度；只有舊存檔時照樣接得上', { timeout: 60000 }, async t => {
  const page = await open(t); await play(page); await enter(page, 'trunk-upper'); await page.evaluate(() => flushAuto());
  const old = await page.evaluate(() => { const a = readAuto(); delete a.rev; delete a.data.autoRev; return JSON.stringify(a); });
  await giveKey(page);
  await page.evaluate(v => localStorage.setItem('wangcheng-auto', v), old); await look(page, true); await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => zoneWorld('pro-01').keys), ['moon']); assert.deepEqual(await autoKeys(page), ['moon']);
  await page.evaluate(() => { deviceWiped = true; localStorage.removeItem(AUTO_STORE); sessionStorage.clear(); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => loadAuto()); await ready(page, 'trunk-upper');
});

test('v85 另一個分頁只是重新整理、沒有新進度：這邊答題不被打斷；真的有新進度才先說一聲再換', { timeout: 90000 }, async t => {
  const a = await open(t); await play(a); await enter(a, 'trunk-upper'); await a.evaluate(() => flushAuto()); await look(a, false);
  const b = await a.newTab(); await b.evaluate(() => loadAuto()); await ready(b, 'trunk-upper');
  await b.evaluate(() => { S.resumeAt = { cls: S.cls, id: 'hall2' }; autoMark = null; flushAuto(); });
  const scene = await a.evaluateHandle(() => battleScene.quest);
  await a.evaluate(() => Teacher.enter?.()); await a.evaluate(() => $('teacherPanel').classList.remove('hidden'));
  await look(b, false); await look(a, true);
  assert.deepEqual(await a.evaluate(q => [battleScene.quest === q, S.autoRev === readAuto().rev], scene), [true, true]); assert.deepEqual(a.asked, []);
  await look(a, false); await look(b, true); await giveKey(b); await look(b, false); await look(a, true);
  assert.match(a.asked[0], /另一個分頁玩得比較新/); assert.deepEqual(await a.evaluate(() => zoneWorld('pro-01').keys), ['moon']);
});
