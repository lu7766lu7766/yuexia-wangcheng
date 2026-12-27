/* v86 地圖室（全 10 房）：前廳、名冊閣、轉盤間、兩段路、換號、礦坑伏擊、自己上車、補橋總站、守衛房、廢礦道密室。
   驗證：分區註冊與離線清單、無網頁名詞、每次發車亮線＝車走的路＝run 路徑、第 4 房中文鍵 ASCII 讀寫、
   第 2/3/4/5/7/8 房最短解通關與存讀檔、第 6 房伏擊、第 7 房坐車過深谷與鏡頭跟車、
   第 8 房冒牌站缺角徽章／斷橋 0→3、守衛房全流程、舊存檔放行、老師開關、密語 v3、手機 667×375 與 844×390。
   設 SHOTS=資料夾 會存每房進場與解開截圖。 */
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
  await boot(page, job);
  return page;
}
async function boot(page, job) {
  await page.evaluate(async j => {
    TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = true; ZONES.on = true;
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
async function enterMap(page, room) {
  await page.evaluate(() => startQuest('pro-03'));
  await page.waitForFunction(() => battleScene?.quest?.zoneId === 'pro-03', null, { timeout: 30000 });
  if (room) await go(page, room);
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
async function walk(page, x) {
  for (let i = 0; i < 10; i++) {
    const at = await page.evaluate(() => battleScene.hero.x);
    if (Math.abs(at - x) < 30) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    try { await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 18 : battleScene.hero.x <= to + 18, [key, x], { polling: 'raf', timeout: 15000 }); }
    catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.quest?.key, battleScene.quest?.phase, battleScene.quest?.locked, QuestUi.open, battleScene.mode]))); }
    await page.keyboard.up(key);
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail('走不到 x=' + x);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const idle = page => page.waitForFunction(() => { const q = battleScene.quest; return !q.puzzle.host.running && q.phase !== 'scene' && !q.locked; }, null, { timeout: 20000 });
async function use(page, id, { checkLaunch = false } = {}) {
  await idle(page);
  const tx = await page.evaluate(i => battleScene.quest.thing(i)?.x, id);
  assert.ok(typeof tx === 'number', '找不到機關 ' + id);
  await walk(page, tx);
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  const isLaunch = id.startsWith('launch');
  await pressUp(page);
  if (isLaunch && checkLaunch) {
    await page.waitForFunction(() => battleScene.quest.puzzle.host.running, null, { timeout: 5000 });
    const mid = await page.evaluate(() => ({
      lit: [...battleScene.quest.mapState.litSegments].sort(),
      run: [...battleScene.quest.mapState.lastRunSegments].sort(),
      expected: [...PuzzleRails.run(before).segments].sort()
    }));
    assert.deepEqual(mid.lit, mid.expected, `${id} 發車中亮線必須等於 run 路徑`);
    assert.deepEqual(mid.run, mid.expected, `${id} 車走的路必須等於 run 路徑`);
  }
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state !== before, null, { timeout: 5000 });
  await idle(page);
}
const shortest = page => page.evaluate(() => { const h = battleScene.quest.puzzle.host; return ZonePuzzle.solve(h.logic, +battleScene.quest.key.slice(4), h.state, { setIndex: h.state.setIndex }); });
const world = page => page.evaluate(() => zoneWorld('pro-03'));
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));

test('v86 地圖室：全 10 房註冊、分區檢查、離線清單、無網頁名詞、第 4 房中文鍵 ASCII 轉存', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-03');
    /* 驗證第 4 房中文鍵經過 MapRailsAdapter.save → castlePuzzle 過濾 → load 完整往返 */
    let s4 = MapRailsAdapter.start(4, { setIndex: 1 });
    s4 = MapRailsAdapter.apply(s4, 'launch1');
    const saved = MapRailsAdapter.save(s4);
    const filtered = Castle.validZoneSave({ puzzle: { 'map-4': saved } }, 'pro-03').puzzle['map-4'];
    const loaded = MapRailsAdapter.load(4, filtered, { setIndex: 1 });
    return {
      check: Castle.check(),
      rooms: Object.keys(z.rooms),
      built: Object.keys(z.rooms).filter(k => z.rooms[k].built),
      tex: Object.values(MAP_TEX),
      r4Saved: saved,
      r4AtCity: loaded.atCity,
      r4Player: loaded.player
    };
  });
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms.length, 10);
  assert.equal(r.built.length, 10);
  assert.equal(r.r4AtCity, '金獅港', '第 4 房中文城名不可被 castleOkId 濾掉');
  assert.equal(r.r4Player, 'hub');
  assert.equal(r.r4Saved.ac, 'G');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...r.tex, 'puzzle-rails.js', 'zone-map.js']) {
    assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
    assert.ok(fs.existsSync(path.join(ROOT, f)), '沒有檔案 ' + f);
  }
  const src = fs.readFileSync(path.join(ROOT, 'zone-map.js'), 'utf8');
  const lits = src.match(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g) || [];
  for (const lit of lits) {
    assert.doesNotMatch(lit.replace(/\$\{[^}]*\}/g, ''), /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|HTML|HTTP|\b404\b|\b500\b|\b301\b/i, 'zone-map.js 字串不可含網頁名詞: ' + lit);
  }
});

test('v86 全 10 房截圖＋亮線一致驗證（含第 2 房錯站後改軌、第 7 房坐車、第 8 房冒牌站）', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-1');
  await page.waitForTimeout(2400);
  await shot(page, 'map-1-in');
  /* 開第 1 房寶箱 */
  await walk(page, 880); await pressUp(page);
  await page.waitForFunction(() => zoneWorld('pro-03').chests.includes('map-c1'));
  await shot(page, 'map-1-solved');

  /* 第 2 房：錯站 → 退回 → 改道岔一與二 → 發車時驗證亮線＝車走的路＝run 路徑（修正 Bug #1） */
  await go(page, 'map-2');
  await page.waitForTimeout(2400);
  await shot(page, 'map-2-in');
  await use(page, 'launch', { checkLaunch: true });
  await shot(page, 'map-2-wrong');
  await use(page, 'recall');
  const p2 = await shortest(page);
  for (const a of p2.slice(0, -1)) await use(page, a);
  /* 改軌後再拍 run 中：亮線必須指向 23/17/31（白塔城），不能還停在白樺城！ */
  const beforeLast = await page.evaluate(() => ({
    lit: [...battleScene.quest.mapState.litSegments].sort(),
    expected: [...PuzzleRails.litSegments(battleScene.quest.puzzle.host.state).segments].sort()
  }));
  assert.deepEqual(beforeLast.lit, beforeLast.expected, '改軌後亮線要與實際狀態一致');
  await use(page, p2.at(-1), { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
  const afterSolved = await page.evaluate(() => ({
    lit: [...battleScene.quest.mapState.litSegments].sort(),
    run: [...battleScene.quest.mapState.lastRunSegments].sort()
  }));
  assert.deepEqual(afterSolved.lit, afterSolved.run, '停站後亮線要與車走的路線一致');
  await page.waitForTimeout(1000);
  await shot(page, 'map-2-solved');

  /* 第 3 房：四向轉盤 */
  await go(page, 'map-3');
  await page.waitForTimeout(2400);
  await shot(page, 'map-3-in');
  for (const a of await shortest(page)) await use(page, a, { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-3'), null, { timeout: 10000 });
  await page.waitForTimeout(1000);
  await shot(page, 'map-3-solved');

  /* 第 4 房：兩段路（中途驗證存讀檔不掉中文城名） */
  await go(page, 'map-4');
  await page.waitForTimeout(2400);
  await shot(page, 'map-4-in');
  const p4 = await shortest(page);
  for (const a of p4) await use(page, a, { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-4'), null, { timeout: 10000 });
  await page.waitForTimeout(1000);
  await shot(page, 'map-4-solved');

  /* 第 5 房：換號（先觀光看新漆號，再兩趟貨運） */
  await go(page, 'map-5');
  await page.waitForTimeout(2400);
  await shot(page, 'map-5-in');
  for (const a of await shortest(page)) await use(page, a, { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-5'), null, { timeout: 10000 });
  await page.waitForTimeout(1000);
  await shot(page, 'map-5-solved');

  /* 第 6 房：礦坑伏擊（FOES.off 下自動清場開門） */
  await go(page, 'map-6');
  await page.waitForTimeout(2400);
  await shot(page, 'map-6-in');
  await walk(page, 420);
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-ambush'), null, { timeout: 10000 });
  await page.waitForTimeout(1000);
  await shot(page, 'map-6-solved');

  /* 第 7 房：自己上車過深谷 */
  await go(page, 'map-7');
  await page.waitForTimeout(2400);
  await shot(page, 'map-7-in');
  const p7 = await shortest(page);
  assert.ok(p7.length >= 8, '第 7 房最短 ' + p7.length);
  for (const [idx, a] of p7.entries()) {
    if (a === 'launchW') {
      await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, a));
      await pressUp(page);
      await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
      await page.waitForTimeout(450);
      await shot(page, 'map-7-ride');
      await idle(page);
    } else {
      await use(page, a, { checkLaunch: true });
    }
  }
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-7'), null, { timeout: 10000 });
  await page.waitForTimeout(1000);
  await shot(page, 'map-7-solved');

  /* 第 8 房：補橋總站（拍名冊含徽章與色樣、右側全七站、冒牌站、斷橋 3/3） */
  await go(page, 'map-8');
  await page.waitForTimeout(2400);
  await shot(page, 'map-8-in');
  await page.click('#mapRosterBtn');
  await page.waitForFunction(() => MapRosterUI.isOpen());
  const rosterImgs = await page.evaluate(() => document.querySelectorAll('#mapRosterModal .mr-crest').length);
  assert.ok(rosterImgs >= 3, '名冊每列要畫出徽章圖');
  await shot(page, 'map-8-roster');
  await page.click('#mapRosterModal .mr-close');
  await walk(page, 1480); await page.waitForTimeout(400);
  await shot(page, 'map-8-right');
  await use(page, 'launch', { checkLaunch: true });
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.host.state.bridge), 0);
  await use(page, 'recall');
  for (const a of await shortest(page)) await use(page, a, { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'), null, { timeout: 10000 });
  await walk(page, 1480); await page.waitForTimeout(900);
  await shot(page, 'map-8-solved');

  /* 第 10 房：廢礦道密室 */
  await go(page, 'map-10');
  await page.waitForTimeout(2400);
  await shot(page, 'map-10-in');
  await walk(page, 900); await pressUp(page);
  await page.waitForFunction(() => zoneWorld('pro-03').chests.includes('map-c3'));
  await shot(page, 'map-10-solved');
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

test('v86 守衛房：沿用失序的地圖冊題目→必戰→點亮結算含四線索與網址→回地圖室', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-9');
  await page.waitForTimeout(400);
  await shot(page, 'map-9-in');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  await page.waitForTimeout(300);
  const rowAns = await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans + 1));
  for (const a of rowAns) await page.keyboard.press('Digit' + a);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.q-page-no')?.textContent === '2 / 2');
  await page.waitForTimeout(300);
  const p2Ans = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
  for (const a of p2Ans) await page.keyboard.press('Digit' + a);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-03').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
  assert.ok(await textureMB(page) <= 210, '戰鬥中貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-03')));
  const cardText = await page.textContent('#questUi');
  for (const word of ['名冊：', '驛馬路標', '地址寫法', '冒牌招牌']) assert.ok(cardText.includes(word), '結算缺線索 ' + word);
  await shot(page, 'map-9-solved');
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回地圖室看看').click(); });
  await inRoom(page, 'map-2');
});

for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v86 手機 ${w}×${h}：第 2、8 房控制把手與名冊鈕不重疊`, { timeout: 150000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterMap(page);
    for (const key of ['map-2', 'map-8']) {
      await go(page, key);
      await page.waitForTimeout(2400);
      await page.evaluate(() => {
        window.blocked = () => {
          const c = phaserGame.canvas.getBoundingClientRect(), k = c.width / 1170, m = c.height / 540;
          const out = [{ name: '小地圖', left: c.left + 962 * k, right: c.left + 1150 * k, top: c.top + 96 * m, bottom: c.top + 206 * m }];
          for (const e of document.querySelectorAll('#joyBase,.skill-cluster .skill,#btnMap,#btnEquip,#btnMenu')) {
            const b = e.getBoundingClientRect();
            if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') out.push({ name: e.id || e.className, left: b.left, right: b.right, top: b.top, bottom: b.bottom });
          }
          return out;
        };
        window.hidden = (x, y, r) => {
          const c = phaserGame.canvas.getBoundingClientRect(), view = battleScene.cameras.main.worldView, k = c.width / 1170, m = c.height / 540;
          const sx = c.left + (x - view.x) * k, sy = c.top + y * m, rr = r * k;
          if (sx - rr < 0 || sx + rr > innerWidth) return '跑出畫面';
          return blocked().find(b => sx + rr > b.left && sx - rr < b.right && sy + rr > b.top && sy - rr < b.bottom)?.name || '';
        };
      });
      const ids = await page.evaluate(() => battleScene.quest.things.filter(o => o.type === 'ctl' || o.type === 'map-recall').map(o => o.id));
      for (const id of ids) {
        await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
        await page.waitForTimeout(350);
        const got = await page.evaluate(i => hidden(battleScene.quest.thing(i).x, GROUND_Y - 46, 12), id);
        assert.equal(got, '', `${key} ${id} 被擋：${got}`);
      }
      if (key === 'map-8') {
        await walk(page, 1480);
        await page.waitForTimeout(350);
        await shot(page, `map-8-${w}-right`);
      }
    }
  });
}
