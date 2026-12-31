/* v88 回信室（全 10 房完整測試）：
   1. 全 10 房註冊、Castle.check()、離線清單、無網頁名詞、主幹上層迴廊接通
   2. 全 10 房截圖（進場／進行中／解開）＋第 2 房月紋石長高前中後／抬人／碰頂暫停／側邊退路＋第 6 房伏擊＋第 8 房追逐
   3. 三職（builder/mechanic/appraiser）全 6 解謎房（2/3/4/5/7/8）最短解通關並寫旗標
   4. 亂按不卡死、存讀檔、半路離開回來補寫旗標
   5. 守衛房（墨影）答題→必戰→點亮結算含四線索→回前廳
   6. 舊存檔已點亮 free() 全開
   7. 老師單開與密語 v3 往返（pro-05）
   8. 整區真走一遍（三職、無程式切房）：trunk-upper→1→2→3→4→5→6→7→8→9→打贏→回前廳→回上層迴廊＋折返
   9. 手機 667×375 與 844×390：關鍵把手與追逐鈕不被擋住 */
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
    await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
/* 往一個方向按住，直到從缺口掉進下一房 */
async function dropTo(page, dir, toKey) {
  const k = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(k);
  try { await page.waitForFunction(r => battleScene?.quest?.key === r, toKey, { polling: 'raf', timeout: 30000 }); }
  finally { await page.keyboard.up(k); }
  await inRoom(page, toKey);
}
/* 起跳到指定高度的石台上（x 是落點） */
async function hop(page, x, top) {
  const from = await page.evaluate(() => battleScene.hero.x), d = Math.abs(from - x) < 12 ? 0 : Math.sign(x - from), k = d > 0 ? 'ArrowRight' : 'ArrowLeft';
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await page.keyboard.down('Space');
  if (d) {
    await page.keyboard.down(k);
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, d], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(k);
  }
  await page.waitForTimeout(260); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 8000 });
}
async function enterReply(page, room) {
  await page.evaluate(() => startQuest('pro-05'));
  await page.waitForFunction(() => battleScene?.quest?.zoneId === 'pro-05', null, { timeout: 30000 });
  if (room) await go(page, room, room === 'reply-8' ? 'to-reply7' : '');
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
async function walk(page, x) {
  for (let i = 0; i < 14; i++) {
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
const shortest = page => page.evaluate(() => { const h = battleScene.quest.puzzle.host; return ZonePuzzle.solve(h.logic, +battleScene.quest.key.slice(6), h.state); });
const world = page => page.evaluate(() => zoneWorld('pro-05'));
async function actHandle(page, action) {
  await idle(page);
  const info = await page.evaluate(a => {
    const def = PuzzleGates.ROOMS[+battleScene.quest.key.slice(6)];
    const h = def.handles.find(x => x.action === a);
    return h ? { x: h.x, y: h.floor === 0 ? GROUND_Y : def.zones[h.zone].y } : null;
  }, action);
  assert.ok(info, '找不到把手 ' + action);
  await page.evaluate(p => { battleScene.quest.place(p.x, p.y); }, info);
  await page.waitForTimeout(160);
  await pressUp(page);
  await idle(page);
}
async function beatGuard(page, snap) {
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => document.querySelector('#questUi')?.innerText.includes('請墨影判定'));
  await page.waitForTimeout(250);
  const ans = await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans + 1));
  for (let i = 0; i < ans.length; i++) {
    await page.locator('.q-step-tab').nth(i).click();
    await page.waitForTimeout(80);
    await page.locator('.q-fill-step-opts button[data-opt]').nth(ans[i] - 1).click();
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(120);
  await page.evaluate(() => [...document.querySelectorAll('#questUi button')].find(b => b.textContent.includes('請墨影判定'))?.click());
  await page.waitForFunction(() => questState('pro-05').pass, null, { timeout: 10000 });
  await page.waitForTimeout(220);
  if (await page.evaluate(() => QuestUi.mode !== 'say' && QuestUi.mode !== '')) {
    await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary')?.click(); });
  }
  await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 10000 });
  await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
  assert.ok(await textureMB(page) <= 210, '戰鬥貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-05')));
  const cardText = await page.textContent('#questUi');
  for (const word of ['符文信：', '羽毛筆：', '破石板：', '拓本：']) assert.ok(cardText.includes(word), '結算缺線索 ' + word);
  if (snap) await shot(page, snap);
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await page.waitForTimeout(300);
  await page.evaluate(b => { if (![...document.querySelectorAll('#questUi button')].some(x => x.textContent === b)) document.querySelector('#questUi .primary').click(); }, '回回信室看看'); /* v94 結算多一頁「接下來」 */
  await page.waitForFunction(b => performance.now() >= QuestUi.lock && [...document.querySelectorAll('#questUi button')].some(x => x.textContent === b), '回回信室看看', { timeout: 8000 });
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回回信室看看').click(); });
  await inRoom(page, 'reply-8');
}

test('v88 回信室：全 10 房註冊、Castle.check、離線清單、無網頁名詞', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-05');
    return {
      ok: !!z && z.built,
      errs: Castle.check(),
      built: Object.entries(z.rooms).filter(([, v]) => v.built).map(([k]) => k).sort(),
      boundsOk: Object.values(z.rooms).every(r => r.grid.x >= -1 && r.grid.x + r.grid.w - 1 <= 5 && r.grid.y >= -5 && r.grid.y <= -2),
      r9Grid: z.rooms['reply-9'].grid,
      r8GuardDir: Castle.openings('reply-8').find(o => o.id === 'to-guard')?.dir,
      r9Openings: Castle.openings('reply-9').map(o => [o.id, o.dir, o.to]),
      r1HasGuard: ZONES.rooms['reply-1'].things.some(t => t.id === 'to-guard') || Castle.openings('reply-1').some(o => o.id === 'to-guard')
    };
  });
  assert.equal(r.ok, true);
  /* v95：主幹兩台捷徑籠（trunk-west.short-sort、trunk-upper.short-reply）由主控在 trunk.js 拿掉；只略過這兩個開口的訊息 */
  assert.deepEqual(r.errs.filter(m => !/trunk\/trunk-(west\.short-sort|upper\.short-reply)/.test(m)), []);
  assert.deepEqual(r.built, ['reply-1', 'reply-10', 'reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-6', 'reply-7', 'reply-8', 'reply-9', 'reply-r1', 'reply-r2', 'reply-r3', 'reply-r4']); /* v94 ＋四間跑圖房 */
  assert.equal(r.boundsOk, true);
  assert.deepEqual(r.r9Grid, { x: 5, y: -5, w: 1, h: 1 }); /* v95 守衛房排到失控長廊右邊 */
  assert.equal(r.r8GuardDir, 'up');
  assert.deepEqual(r.r9Openings, [['to-reply8', 'down', 'reply-8']]);
  assert.equal(r.r1HasGuard, false);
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

test('v88 全 10 房截圖（進場／進行中／解開）＋房 2 抬人碰頂＋房 6 伏擊＋房 8 追逐', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-1');
  await page.waitForTimeout(300);
  await shot(page, 'reply-1-in');
  await walk(page, 920); await pressUp(page); await page.waitForTimeout(250);
  await shot(page, 'reply-1-solved');

  /* 房 2：長高前／中／後＋主角抬起碰頂＋解開 */
  await go(page, 'reply-2');
  await page.waitForTimeout(300);
  await shot(page, 'reply-2-in');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x < 500), '石牆不可穿過');
  await walk(page, 260);
  await shot(page, 'reply-2-rise-before');
  await pressUp(page);
  await page.waitForTimeout(300);
  await shot(page, 'reply-2-rise-mid');
  await idle(page); await page.waitForTimeout(450);
  await shot(page, 'reply-2-rise-after');
  await go(page, 'reply-2');
  await page.evaluate(() => { delete zoneWorld('pro-05').puzzle['reply-2']; battleScene.quest.old = true; Zones.enter('reply-2', ''); });
  await inRoom(page, 'reply-2');
  const lift = await page.evaluate(async () => {
    const q = battleScene.quest, s = battleScene, h = s.hero;
    h.x = 450; h.y = 468; h.body.setVelocity(0, 0); s.syncHeroBody();
    q.replyState._ceilOverride = 285; q.puzzle.host.act('open:moon');
    const y0 = h.y; await new Promise(r => setTimeout(r, 260));
    const yMid = h.y; await new Promise(r => setTimeout(r, 700));
    return { y0, yMid, paused: q.replyState.stones.m2.pausedByHead, top: q.replyState.stones.m2.curTop };
  });
  assert.ok(lift.yMid < lift.y0 - 20 && lift.paused && lift.top > 290, JSON.stringify(lift));
  await shot(page, 'reply-2-lift-mid');
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(450); await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.quest.replyState.stones.m2.curTop === 290, null, { timeout: 5000 });
  await actHandle(page, 'close:moon');
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-2'));
  await page.waitForTimeout(400);
  await shot(page, 'reply-2-solved');

  /* 房 3、4、5、7：進場、中段、解開 */
  for (const b of [3, 4, 5, 7]) {
    const key = 'reply-' + b;
    await go(page, key); await page.waitForTimeout(300);
    await shot(page, key + '-in');
    const steps = await shortest(page);
    const mid = Math.max(1, Math.floor(steps.length / 2));
    for (let i = 0; i < steps.length; i++) {
      await actHandle(page, steps[i]);
      if (i + 1 === mid) { await page.waitForTimeout(450); await shot(page, key + '-mid'); }
    }
    await page.waitForFunction(k => zoneWorld('pro-05').solved.includes(k), key, { timeout: 8000 });
    await page.waitForTimeout(450);
    await shot(page, key + '-solved');
  }

  /* 房 6 墨水庫真實伏擊 */
  await page.evaluate(() => { FOES.off = false; });
  await go(page, 'reply-6'); await page.waitForTimeout(300);
  await shot(page, 'reply-6-in');
  await walk(page, 460); await page.waitForTimeout(550);
  await shot(page, 'reply-6-fight');
  await page.evaluate(() => { battleScene.mobs.getChildren().slice().forEach(m => { if (m.active) { m.setData('dead', true); m.destroy(); } }); FOES.off = true; Lantern.off = true; });
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-ambush'), null, { timeout: 10000 });
  await page.waitForTimeout(450);
  await shot(page, 'reply-6-solved');

  /* 房 8 失控長廊 + 追逐 + 錯序 + 捷徑 */
  await go(page, 'reply-8', 'to-reply7'); await page.waitForTimeout(300);
  await shot(page, 'reply-8-in');
  await actHandle(page, 'open:d1'); await actHandle(page, 'open:d2'); await actHandle(page, 'open:d3'); await actHandle(page, 'plat:p1');
  await page.waitForTimeout(600);
  await shot(page, 'reply-8-mid');
  await page.click('#replyChaseBtn');
  assert.equal(await page.evaluate(() => battleScene.quest.replyState.chaseOn), true);
  await page.waitForTimeout(200);
  await shot(page, 'reply-8-chase');
  await actHandle(page, 'close:d1');
  assert.deepEqual(await page.evaluate(() => battleScene.quest.replyState.openStack), ['d1', 'd2', 'd3']);
  await actHandle(page, 'close:d3');
  await page.evaluate(() => { const rs = battleScene.quest.replyState; rs.advanceShadow(battleScene.hero.x - rs.shadowX); });
  await page.waitForTimeout(200);
  const c = await page.evaluate(() => ({ sp: battleScene.quest.replyState.safePoint, catches: battleScene.quest.replyState.catches, stack: battleScene.quest.replyState.openStack }));
  assert.equal(c.sp, 'safe1'); assert.equal(c.catches, 1); assert.deepEqual(c.stack, ['d1', 'd2']);
  await page.click('#replyChaseBtn');
  await actHandle(page, 'close:d2'); await actHandle(page, 'close:d1'); await actHandle(page, 'plat:p2');
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-8'), null, { timeout: 10000 });
  await page.waitForTimeout(500);
  await shot(page, 'reply-8-solved');
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));

  /* 房 10 石縫密室 */
  await go(page, 'reply-10'); await page.waitForTimeout(300);
  await shot(page, 'reply-10-in');
  await walk(page, 860); await pressUp(page); await page.waitForTimeout(250);
  await shot(page, 'reply-10-solved');

  /* 大地圖全覽 pro-05 形狀（含 reply-9 在 reply-8 右上方） */
  await page.evaluate(() => {
    const seen = zoneWorld('pro-05').seen;
    for (const k of ['reply-1', 'reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-6', 'reply-7', 'reply-8', 'reply-9', 'reply-10']) {
      if (!seen.includes(k)) seen.push(k);
    }
    const ts = zoneWorld('trunk').seen;
    if (!ts.includes('trunk-upper')) ts.push('trunk-upper');
    showMap();
  });
  await page.waitForTimeout(450);
  await shot(page, 'castle-map-pro05');
  await page.evaluate(() => { document.getElementById('cmClose')?.click?.(); if (document.getElementById('scr-map') && !document.getElementById('scr-map').classList.contains('hidden')) closeMap?.(); });
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v88 三職全解謎房（${job}）：2/3/4/5/7/8 最短解通關並寫旗標`, { timeout: 180000 }, async t => {
    const page = await open(t, { job });
    await enterReply(page, 'reply-2');
    for (const b of [2, 3, 4, 5, 7, 8]) {
      const key = 'reply-' + b;
      await go(page, key, b === 8 ? 'to-reply7' : '');
      for (const a of await shortest(page)) await actHandle(page, a);
      await page.waitForFunction(k => zoneWorld('pro-05').solved.includes(k), key, { timeout: 10000 });
    }
  });
}

test('v88 盤面存讀檔、亂按不卡死、半路離開回來補寫旗標', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-4');
  await actHandle(page, 'open:moon');
  await page.evaluate(() => save(true));
  await go(page, 'reply-2'); await go(page, 'reply-4');
  assert.deepEqual(await page.evaluate(() => battleScene.quest.replyState.openStack), ['moon']);
  const rest = await shortest(page);
  assert.ok(rest && rest.length > 0, '存讀檔後仍解得開');
  for (const a of rest) await actHandle(page, a);
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-4'), null, { timeout: 10000 });
});

test('v88 守衛房（墨影）：答題→必戰→點亮結算含四線索→回前廳', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enterReply(page, 'reply-9');
  await page.waitForTimeout(300);
  await shot(page, 'reply-9-in');
  await beatGuard(page, 'reply-9-solved');
});

test('v88 舊存檔已點亮回信室：free() 全開、守衛房不自動開戰', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-05'); save(true); });
  await enterReply(page, 'reply-2');
  assert.equal((await world(page)).solved.includes('reply-2'), false);
  await go(page, 'reply-9', 'back');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

test('v88 老師單開與盤面還原（pro-05 密語待分揀室 pro-04 併入後再接 pass.js）', { timeout: 90000 }, async t => {
  const page = await open(t);
  const gate = list => page.evaluate(l => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: l }, columns: ['班級', '城門', '信使大廳', '地圖室', '回信室'] }; gatesChanged(); }, list);
  await gate(['pro-01']);
  assert.equal(await page.evaluate(() => Castle.isOpen('pro-05')), false);
  await gate(['pro-05']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-05'), Castle.isOpen('pro-01')]), [true, false]);
  await enterReply(page, 'reply-2');
  for (const a of await shortest(page)) await actHandle(page, a);
  await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-2'), null, { timeout: 10000 });
  const hasInPass = await page.evaluate(() => PASS_ZONES.some(z => z.id === 'pro-05'));
  if (hasInPass) {
    const r = await page.evaluate(() => {
      syncClass();
      const { code } = encodePass(S), back = decodePass(code).c.castle.zones['pro-05'];
      return { solved: back.solved, seen: back.seen, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
    });
    assert.deepEqual(r.solved, ['reply-2']);
    assert.ok(r.seen.includes('reply-2'));
    assert.equal(r.again, true);
  } else {
    t.diagnostic('pro-05 尚未加入 PASS_ZONES（等待 pro-04 分揀室併入），暫略密語編解碼斷言');
  }
  await page.evaluate(() => { delete zoneWorld('pro-05').puzzle; });
  await go(page, 'reply-1'); await go(page, 'reply-2');
  assert.equal(await page.evaluate(() => PuzzleGates.solved(battleScene.quest.puzzle.host.state)), true);
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v88 整區真走一遍（${job}，無程式切房）：trunk-upper→1→2→3→4→5→6→7→8→9→打贏→折返`, { timeout: 300000 }, async t => {
    const page = await open(t, { job });
    const crossEdge = async (dir, toKey) => {
      const k = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(k);
      try { await inRoom(page, toKey); }
      finally { await page.keyboard.up(k); }
    };
    const enterDoor = async (id, toKey) => {
      const x = await page.evaluate(i => battleScene.quest.thing(i)?.x, id);
      assert.ok(typeof x === 'number', '找不到門 ' + id);
      await walk(page, x);
      await pressUp(page);
      await inRoom(page, toKey);
    };
    /* v93：從主幹上層迴廊爬三階墨石浮台跳進 reply-1 頂口（原本是按 door-pro-05） */
    await go(page, 'trunk-upper', 'from-west');
    await walk(page, 850);
    await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 360) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => battleScene.hero.x >= 990, null, { polling: 'raf', timeout: 8000 });
    await page.keyboard.up('ArrowRight'); await page.waitForTimeout(160); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 250) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.hero.x <= 900, null, { polling: 'raf', timeout: 8000 });
    await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(160); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 140) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space');
    try { await inRoom(page, 'reply-1'); } finally { await page.keyboard.up('Space'); }
    await crossEdge('right', 'reply-2');
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-2'));
    await page.waitForTimeout(900);
    /* v94：第 2、3 房中間多了藏書高塔（跳法在 run-reply-v94 走過），這裡進房後直接站到另一頭 */
    await crossEdge('right', 'reply-r1');
    await page.evaluate(() => { const s = battleScene; s.hero.setPosition(s.quest.data.width - 110, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = s.hero.x; });
    await crossEdge('right', 'reply-3');
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-3'));
    /* v95：閘門升起後石台伸出，三段跳上去再跳進天花板缺口到 reply-4 */
    await page.waitForFunction(() => battleScene.quest.passage.steps.every(s => s.zone.body.enable));
    await walk(page, 960);
    await hop(page, 1050, 360); await hop(page, 1020, 250); await hop(page, 890, 140);
    await walk(page, 830);
    await page.keyboard.down('Space');
    try { await inRoom(page, 'reply-4'); } finally { await page.keyboard.up('Space'); }
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-4'));
    await page.waitForTimeout(900);
    /* v95：reply-4 的地板口平常蓋著，往左走過去不會誤掉回 reply-3 */
    await crossEdge('left', 'reply-5');
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-5'));
    await page.waitForTimeout(900);
    await crossEdge('left', 'reply-6');
    await walk(page, 480);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-ambush'));
    /* v92：往第 7 房的門在落台上：石座拿靴子 → 二段跳上去 → 按上 */
    assert.equal(await page.evaluate(() => abilityOwned('airJump')), false, '走到這裡以前還沒有二段跳');
    await page.waitForFunction(() => !!battleScene.quest.thing('ability-airJump').use, null, { timeout: 15000 });
    await walk(page, 660);
    await pressUp(page);
    await page.waitForFunction(() => abilityOwned('airJump') && battleScene.quest.phase !== 'scene' && !battleScene.quest.thing('ability-airJump').use, null, { timeout: 15000 });
    await idle(page);
    await walk(page, 420);
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && battleScene.hero.body.bottom < 400, null, { polling: 'raf' });
    await page.keyboard.up('Space'); await page.waitForTimeout(30); await page.keyboard.down('Space');
    await page.waitForFunction(() => battleScene.hero.x < 280, null, { polling: 'raf' });
    await page.keyboard.up('ArrowLeft');
    await page.waitForFunction(() => battleScene.airJumped && battleScene.hero.body.velocity.y >= 0 || battleScene.hero.body.blocked.down, null, { polling: 'raf' }); /* 跳鍵按到最高點才放 */
    await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.quest.routeDone('reply-boots') && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
    /* v93：落台上方伸出石台，再跳進天花板缺口（原本是按上進門） */
    await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
    await walk(page, 240);
    await page.keyboard.down('Space'); await page.waitForTimeout(250); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 165) < 6, null, { timeout: 8000 });
    await page.waitForTimeout(150);
    await page.keyboard.down('Space');
    try { await inRoom(page, 'reply-7'); } finally { await page.keyboard.up('Space'); }
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-7'));
    await page.waitForTimeout(900);
    await crossEdge('right', 'reply-8');
    for (const a of await shortest(page)) await actHandle(page, a);
    await page.waitForFunction(() => zoneWorld('pro-05').solved.includes('reply-8'));
    await enterDoor('to-guard', 'reply-9');
    await beatGuard(page);
    /* v95：守衛房出來回到 reply-8 → 往右掉進地板口回兩扇月門（寫 short.trunk + reply-short）
       → 回升降信匣扳開地板口掉回「忘了關」→ 左邊高塔（直接站到另一頭，跳法在 run-reply-v94）→ 前廳 → x310 缺口落到上層迴廊 → 爬回 reply-1 → 房 2 → 前廳 → 再落下 */
    await dropTo(page, 'right', 'reply-5');
    await page.waitForFunction(() => zoneWorld('pro-05').short.includes('trunk') && zoneWorld('pro-05').solved.includes('reply-short'), null, { timeout: 10000 });
    await crossEdge('right', 'reply-4');
    await walk(page, 1080);
    await pressUp(page);
    await page.waitForFunction(() => !Passage.why(battleScene.quest, Castle.openings('reply-4').find(o => o.id === 'to-reply3')), null, { timeout: 8000 });
    await dropTo(page, 'left', 'reply-3');
    await crossEdge('left', 'reply-r1');
    await page.evaluate(() => { const s = battleScene; s.hero.setPosition(110, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = s.hero.x; });
    await crossEdge('left', 'reply-2');
    /* 第 2 房從右側回前廳：踏石→石牆頂→左側地面 */
    await walk(page, 712);
    await hop(page, 710, 380); await hop(page, 620, 290);
    await crossEdge('left', 'reply-1');
    await walk(page, 310);
    await inRoom(page, 'trunk-upper');
    await walk(page, 850);
    await page.keyboard.down('Space'); await page.waitForTimeout(260); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 360) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => battleScene.hero.x >= 990, null, { polling: 'raf', timeout: 8000 });
    await page.keyboard.up('ArrowRight'); await page.waitForTimeout(160); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 250) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.hero.x <= 900, null, { polling: 'raf', timeout: 8000 });
    await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(160); await page.keyboard.up('Space');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 140) < 8, null, { timeout: 8000 });
    await page.keyboard.down('Space');
    try { await inRoom(page, 'reply-1'); } finally { await page.keyboard.up('Space'); }
    await crossEdge('right', 'reply-2');
    await crossEdge('left', 'reply-1');
    await walk(page, 310);
    await inRoom(page, 'trunk-upper');
    assert.equal(await page.evaluate(() => battleScene.quest.key), 'trunk-upper');
  });
}

test('v88 自查：sw.js 無重複、十房無入口不困、捷徑雙向、舊點亮存檔障礙一致、房 4 目標方位與房 6 旗標', { timeout: 150000 }, async t => {
  const sw = fs.readFileSync(path.join(process.cwd(), 'sw.js'), 'utf8');
  const m = sw.match(/const OFFLINE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  const list = [...(m?.[1] || '').matchAll(/"([^"]+)"/g)].map(x => x[1]);
  assert.equal(list.length, new Set(list).size, 'sw.js OFFLINE_ASSETS 不可重複');

  const page = await open(t);
  await enterReply(page, 'reply-1');
  /* 1. 檢查房 4 目標方位、房 6 to-reply7 need 旗標 */
  const meta = await page.evaluate(() => ({
    r4Goal: ZONES.rooms['reply-4'].goal,
    r6Need: Castle.openings('reply-6').find(o => o.id === 'to-reply7')?.need
  }));
  assert.ok(meta.r4Goal.includes('左'), 'reply-4 目標應指左邊閘門：' + meta.r4Goal);
  assert.equal(meta.r6Need, 'reply-ambush', 'reply-6 to-reply7 必須等 reply-ambush');

  /* 2. 十房不帶入口（entry="" / safe=""）進場不可困在閘門後，並記錄 2/5/7/10 落點 */
  const spawns = {};
  for (const key of ['reply-1', 'reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-6', 'reply-7', 'reply-8', 'reply-9', 'reply-10']) {
    await page.evaluate(() => { const w = zoneWorld('pro-05'); w.safe = ''; Castle.world().entry = ''; });
    await go(page, key, '');
    await page.waitForTimeout(220);
    const info = await page.evaluate(k => {
      const hx = battleScene.hero.x, w = battleScene.quest.data.width || 1170;
      if (k === 'reply-8') return { ok: hx < 1500, hx };
      if (k === 'reply-5') return { ok: hx === 420, hx };
      return { ok: hx > 20 && hx < w - 20, hx };
    }, key);
    assert.ok(info.ok, `${key} 無入口落點不安全 x=${info.hx}`);
    if (['reply-2', 'reply-5', 'reply-7', 'reply-10'].includes(key)) spawns[key] = Math.round(info.hx);
  }
  t.diagnostic('無入口桌面落點：' + JSON.stringify(spawns));

  /* 3. reply-8 已解時（含舊存檔未設 short）掉進房尾地板口自動寫 short.trunk + reply-short；抵達口只下不上，但回信室裡一定走得出去 */
  await page.evaluate(() => { const w = zoneWorld('pro-05'); if (!w.solved.includes('reply-8')) w.solved.push('reply-8'); w.short = []; w.solved = w.solved.filter(x => x !== 'reply-short'); save(true); });
  await go(page, 'reply-8', 'to-reply7');
  await walk(page, 1630);
  await dropTo(page, 'right', 'reply-5');
  await page.waitForFunction(() => zoneWorld('pro-05').short.includes('trunk') && zoneWorld('pro-05').solved.includes('reply-short'), null, { timeout: 10000 });
  assert.ok(await page.evaluate(() => Passage.why(battleScene.quest, Castle.openings('reply-5').find(o => o.id === 'short-reply'))), '抵達口只下不上');
  /* 第 5 房沒解、什麼都沒做的人：扳開旁邊的地板口就能往下走 */
  await walk(page, 520);
  await pressUp(page);
  await page.waitForFunction(() => !Passage.why(battleScene.quest, Castle.openings('reply-5').find(o => o.id === 'to-r2')), null, { timeout: 8000 });
  await dropTo(page, 'right', 'reply-r2');

  /* 4. 舊存檔已點亮 pro-05：reply-1 目標切換、reply-6 不伏擊、reply-8 閘門皆開 */
  await page.evaluate(() => { const w = zoneWorld('pro-05'); w.solved = []; w.puzzle = {}; S.lit.push('pro-05'); save(true); });
  await go(page, 'reply-1', '');
  assert.ok((await page.evaluate(() => battleScene.quest.goal())).includes('已點亮'));
  await go(page, 'reply-6', '');
  assert.equal(await page.evaluate(() => battleScene.quest.ambushOn), false, '舊點亮存檔 reply-6 不可再觸發伏擊');
  await go(page, 'reply-8', 'to-reply7');
  await page.waitForTimeout(200);
  const gOpen = await page.evaluate(() => battleScene.quest.walls.filter(w => w.solid && w.on()).length);
  assert.equal(gOpen, 0, '舊點亮存檔 reply-8 所有閘門應為開啟狀態');
});

for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v88 手機 ${w}×${h}：房 2 open:moon 與房 8 追逐鈕不被搖桿／按鍵擋住`, { timeout: 150000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterReply(page, 'reply-2');
    await page.waitForTimeout(400);
    await shot(page, `reply-2-${w}`);
    const r2Blocked = await page.evaluate(() => {
      const c = phaserGame.canvas.getBoundingClientRect(), v = battleScene.cameras.main.worldView, k = c.width / 1170, m = c.height / 540;
      const sx = c.left + (260 - v.x) * k, sy = c.top + 430 * m;
      const j = document.querySelector('#joyBase')?.getBoundingClientRect();
      return !!(j && j.width && sx > j.left && sx < j.right && sy > j.top && sy < j.bottom);
    });
    assert.equal(r2Blocked, false, `手機 ${w}×${h} open:moon 不可被搖桿蓋住`);
    await go(page, 'reply-8', 'to-reply7');
    await page.waitForTimeout(400);
    await shot(page, `reply-8-${w}`);
    if (w === 844) {
      /* 房 4 手機橫樑燈圖徽截圖 */
      await go(page, 'reply-4');
      await actHandle(page, 'open:moon');
      await actHandle(page, 'open:star');
      await page.waitForTimeout(300);
      await shot(page, 'reply-4-mid-844');
      /* 房 7 手機截圖 */
      await go(page, 'reply-7');
      await page.waitForTimeout(350);
      await shot(page, 'reply-7-844');
      /* v89 截圖：第 3、5、7、8 房解開後 844×390（檢核 exitGlow 柔光與縮小後小地圖名牌讓位） */
      await page.evaluate(() => {
        const solved = zoneWorld('pro-05').solved;
        for (const f of ['reply-3', 'reply-5', 'reply-7', 'reply-8']) if (!solved.includes(f)) solved.push(f);
        save(true);
      });
      for (const [key, x] of [['reply-3', 980], ['reply-5', 1420], ['reply-7', 1490], ['reply-8', 1520]]) {
        await go(page, key, key === 'reply-8' ? 'to-reply7' : '');
        await page.evaluate(px => { battleScene.quest.place(px, GROUND_Y); }, x);
        await page.waitForTimeout(450);
        await shot(page, `${key}-solved-844`);
      }
    }
  });
}

test('v88 手機 844×390 padL：edgeGo、守衛房門、重新整理三種進 reply-8 左界與背景一致，離開重設 0', { timeout: 150000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true });
  await enterReply(page, 'reply-1');
  await page.evaluate(() => {
    const w = zoneWorld('pro-05');
    if (!w.solved.includes('reply-7')) w.solved.push('reply-7');
    if (!w.solved.includes('reply-8')) w.solved.push('reply-8');
    if (!w.short.includes('trunk')) w.short.push('trunk');
    save(true);
  });
  const checkPadL = async label => {
    const r = await page.evaluate(() => {
      const s = battleScene, cam = s.cameras.main, bg = s.quest._bgImg;
      const b = cam.getBounds();
      cam.scrollX = -180;
      const bgScreenLeft = bg ? bg.x - cam.scrollX * bg.scrollFactorX : null;
      return { padL: s.padL, boundX: b.x, boundW: b.width, worldX: cam.worldView.x, bgScreenLeft };
    });
    assert.equal(r.padL, 180, `${label} padL`);
    assert.equal(r.boundX, -180, `${label} boundX`);
    assert.ok(r.bgScreenLeft !== null && r.bgScreenLeft <= 1, `${label} 背景未蓋到左緣：${r.bgScreenLeft}`);
    return r;
  };
  /* 1. edgeGo：從 reply-7 往右走過邊緣進 reply-8 */
  await go(page, 'reply-7', '');
  await page.evaluate(() => { const q = battleScene.quest; q.place(1630, GROUND_Y); });
  await page.keyboard.down('ArrowRight');
  try { await inRoom(page, 'reply-8'); } finally { await page.keyboard.up('ArrowRight'); }
  await page.waitForTimeout(250);
  await checkPadL('edgeGo');
  await shot(page, 'reply-8-padl-edge-844');

  /* 離開進守衛房，padL 應歸零 */
  const door = await page.evaluate(() => battleScene.quest.thing('to-guard').x);
  await walk(page, door);
  await pressUp(page);
  await inRoom(page, 'reply-9');
  assert.equal(await page.evaluate(() => battleScene.padL), 0, '離開 reply-8 後 padL 應重設為 0');

  /* 2. 門：從守衛房的出口回 reply-8，等捲動回正結束再量背景 */
  await walk(page, 90);
  await pressUp(page);
  await inRoom(page, 'reply-8');
  await page.waitForFunction(() => !battleScene.passageSlide, null, { timeout: 5000 });
  await page.waitForTimeout(250);
  await checkPadL('door');

  /* 3. 整頁重新整理：回到 reply-8 後 padL 與背景左緣一致 */
  await page.evaluate(() => { save(true); });
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
  await inRoom(page, 'reply-8');
  await page.waitForTimeout(250);
  await checkPadL('reload');
  await shot(page, 'reply-8-padl-reload-844');
});

test('v89 站到門前：頭上的符號不壓住「開／關 ○門」的門牌', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const key of ['reply-2', 'reply-7', 'reply-8']) {
    await page.evaluate(k => { battleScene.quest.old = true; Zones.enter(k, ''); }, key);
    await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && battleScene.hero?.body?.blocked.down, key, { timeout: 30000 });
    const doors = await page.evaluate(() => battleScene.quest.plates.filter(p => /^[開關] .*門$/.test(p.t.text) && p.y0 > 170).map(p => ({ x: p.x, text: p.t.text })));
    assert.ok(doors.length, key + ' 有門牌');
    for (const d of doors) {
      await page.evaluate(x => { const s = battleScene; s.quest.lastX = x; s.hero.setPosition(x, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); }, d.x);
      await page.waitForTimeout(900);
      const r = await page.evaluate(d => {
        const s = battleScene, p = s.quest.plates.find(p => p.x === d.x && p.t.text === d.text), m = s.heroMark;
        const a = p.t.getBounds(), b = m?.kind ? m.im.getBounds() : null;
        return { marked: !!b, hit: !!b && p.t.alpha > .1 && a.x < b.right && a.right > b.x && a.y < b.bottom - 4 && a.bottom > b.y + 4 };
      }, d);
      assert.equal(r.marked, true, `${key} ${d.text} 沒有符號`); assert.equal(r.hit, false, `${key} ${d.text} 被符號壓住`);
    }
    if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, `badge-${key}.png`) }); }
  }
});
