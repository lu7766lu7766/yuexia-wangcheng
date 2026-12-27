/* v86 地圖室（礦車、道岔、轉盤）：第 2 房（名冊閣）、第 8 房（補橋總站）、第 9 房（守衛房）。
   實機驗證：分區註冊與離線清單、三職最短解、門鎖與冒牌站、橋段 0→3、離房／重開／中斷補寫、
   守衛戰全流程、舊存檔放行、老師開關與密語往返、貼圖 ≤210MB、手機 667×375 與 844×390 遮擋檢查。
   設 SHOTS=資料夾 會順便存截圖。 */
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
  for (let i = 0; i < 8; i++) {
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
async function use(page, id) {
  await idle(page);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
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

test('v86 地圖室：分區資料檢查通過、素材與程式列進離線清單、無網頁名詞', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-03');
    return { check: Castle.check(), rooms: Object.keys(z.rooms), built: Object.keys(z.rooms).filter(k => z.rooms[k].built), tex: Object.values(MAP_TEX) };
  });
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms.length, 10);
  assert.deepEqual(r.built, ['map-2', 'map-8', 'map-9']);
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

test('v86 畫面截圖與冒牌站／錯站／斷橋 0→3 流程（builder）', { timeout: 180000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-2');
  await page.waitForTimeout(2600);
  await shot(page, 'map-2-1170-in');
  /* 名冊彈窗 */
  await page.click('#mapRosterBtn');
  await page.waitForFunction(() => MapRosterUI.isOpen());
  await shot(page, 'map-2-1170-roster');
  await page.click('#mapRosterModal .mr-close');
  await page.waitForFunction(() => !MapRosterUI.isOpen());
  /* 故意錯站發車一次：確認車會停並顯示錯站原因 */
  await use(page, 'launch');
  await shot(page, 'map-2-1170-wrong');
  assert.equal(await page.evaluate(() => zoneWorld('pro-03').solved.includes('map-2')), false);
  await use(page, 'recall');
  /* 最短解走到一半拍車跑中截圖 */
  const p2 = await shortest(page);
  for (const a of p2.slice(0, -1)) await use(page, a);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, p2.at(-1)));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await page.waitForTimeout(380);
  await shot(page, 'map-2-1170-run');
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
  await page.waitForTimeout(1100);
  await shot(page, 'map-2-1170-solved');

  /* 第 8 房：補橋總站 */
  await go(page, 'map-8');
  await page.waitForTimeout(2600);
  await shot(page, 'map-8-1170-in');
  await page.click('#mapRosterBtn');
  await page.waitForFunction(() => MapRosterUI.isOpen());
  await shot(page, 'map-8-1170-roster');
  await page.click('#mapRosterModal .mr-close');
  /* 走右看全線七站牌與斷橋 0/3 */
  await walk(page, 1480);
  await page.waitForTimeout(400);
  await shot(page, 'map-8-1170-right');
  /* 故意開進冒牌站（初始 tt=2, swC1=0 → fake-tail-2），驗證不補橋且觸發 fake 事件 */
  await use(page, 'launch');
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.host.state.bridge), 0);
  assert.ok(await page.evaluate(() => battleScene.quest.puzzle.host.state.fakeHits >= 1));
  await walk(page, 1420);
  await page.waitForTimeout(300);
  await shot(page, 'map-8-1170-fake');
  await use(page, 'recall');
  /* 照最短解送三趟石料補橋 0→1→2→3 */
  const p8 = await shortest(page);
  assert.ok(p8.length >= 8, '第 8 房最短 ' + p8.length);
  for (const [idx, a] of p8.entries()) {
    if (idx === p8.length - 1) {
      await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, a));
      await pressUp(page);
      await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
      await page.waitForTimeout(520);
      await shot(page, 'map-8-1170-run');
      await idle(page);
    } else {
      await use(page, a);
    }
  }
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'), null, { timeout: 10000 });
  await walk(page, 1480);
  await page.waitForTimeout(900);
  await shot(page, 'map-8-1170-solved');
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v86 第 2、8 房（${job}）：沒解開不能過門，照最短解通關並寫旗標`, { timeout: 180000 }, async t => {
    const page = await open(t, { job });
    await enterMap(page, 'map-2');
    /* 第 2 房沒解開不能過右門 */
    await walk(page, 1040);
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight');
    assert.ok(await page.evaluate(() => battleScene.hero.x) < 1105, 'map-2 沒解開不能過門');
    const p2 = await shortest(page);
    assert.ok(p2.length >= 2);
    for (const a of p2) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
    await page.waitForTimeout(1100);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => battleScene.hero.x > 1120, null, { timeout: 10000 });
    await page.keyboard.up('ArrowRight');

    /* 第 8 房沒解開不能過左門 */
    await go(page, 'map-8');
    await walk(page, 140);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(700); await page.keyboard.up('ArrowLeft');
    assert.ok(await page.evaluate(() => battleScene.hero.x) > 75, 'map-8 沒解開不能過左門');
    const p8 = await shortest(page);
    assert.ok(p8.length >= 8);
    for (const a of p8) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'), null, { timeout: 10000 });
    await page.waitForTimeout(1100);
    await page.keyboard.down('ArrowLeft');
    await page.waitForFunction(() => battleScene.hero.x < 60, null, { timeout: 10000 });
    await page.keyboard.up('ArrowLeft');
    const w = await world(page);
    assert.deepEqual(w.solved.sort(), ['map-2', 'map-8']);
    assert.ok(w.puzzle['map-2'] && w.puzzle['map-8']);
  });
}

test('v86 盤面存讀檔、亂按不卡死、半路離開回來補寫旗標', { timeout: 200000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-8');
  const save = () => page.evaluate(() => JSON.stringify(PuzzleRails.save(battleScene.quest.puzzle.host.state)));
  let seed = 86;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 12; i++) {
    const list = await page.evaluate(() => PuzzleRails.actions(battleScene.quest.puzzle.host.state));
    if (!list.length) break;
    await use(page, list[rnd(list.length)]);
    if (!await page.evaluate(() => zoneWorld('pro-03').solved.includes('map-8'))) assert.ok((await shortest(page))?.length, '亂按第 ' + i + ' 下之後解不開');
  }
  await page.evaluate(() => { zoneWorld('pro-03').solved = []; zoneWorld('pro-03').puzzle = {}; save(true); });
  await go(page, 'map-2'); await go(page, 'map-8');
  const set0 = await page.evaluate(() => battleScene.quest.puzzle.host.state.setIndex);
  await use(page, (await shortest(page))[0]);
  const mid = await save();
  await go(page, 'map-2'); await go(page, 'map-8');
  assert.equal(await save(), mid, '離房再回來盤面與題組不變');
  await page.evaluate(() => { save(true); setInGameFlag(false); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = true; ZONES.on = true; FOES.off = true; continueGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-8' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await save(), mid, '重開遊戲盤面與題組不變');
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.host.state.setIndex), set0);
  /* 最後一下車在路上就離開：回來補寫旗標 */
  const steps = await shortest(page);
  for (const a of steps.slice(0, -1)) await use(page, a);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, steps.at(-1)));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await go(page, 'map-2');
  assert.equal((await world(page)).solved.includes('map-8'), false);
  await go(page, 'map-8');
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'), null, { timeout: 10000 });
});

test('v86 守衛房：沿用失序的地圖冊題目→必戰→點亮結算含四線索與網址→回地圖室', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-9');
  await page.waitForTimeout(400);
  await shot(page, 'map-9-1170-in');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  await shot(page, 'map-9-1170-quiz');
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
  await shot(page, 'map-9-1170-fight');
  assert.ok(await textureMB(page) <= 210, '戰鬥中貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-03')));
  await shot(page, 'map-9-1170-card');
  const cardText = await page.textContent('#questUi');
  for (const word of ['名冊：', '驛馬路標', '地址寫法', '冒牌招牌']) assert.ok(cardText.includes(word), '結算缺線索 ' + word);
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await shot(page, 'map-9-1170-result');
  await page.waitForTimeout(500);
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回地圖室看看').click(); });
  await inRoom(page, 'map-2');
});

test('v86 舊存檔已點亮地圖室：free() 全開、機關可自由玩、守衛房不自動開戰', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-03'); save(true); });
  await enterMap(page);
  await inRoom(page, 'map-2');
  assert.equal((await world(page)).solved.includes('map-2'), false);
  await use(page, (await shortest(page))[0]);
  await walk(page, 1040);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1120, null, { timeout: 10000 });
  await page.keyboard.up('ArrowRight');
  await go(page, 'map-9', 'back');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

test('v86 老師開關與密語 v3 往返：單開地圖室進得去、進度寫得進密語且補回盤面', { timeout: 120000 }, async t => {
  const page = await open(t);
  const gate = list => page.evaluate(l => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: l }, columns: ['班級', '城門', '信使大廳', '地圖室'] }; gatesChanged(); }, list);
  await gate(['pro-01']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-03'), Castle.resolveTarget('pro-03', 'map-2').fallback, !!Gates.closed('pro-03')]), [false, true, true]);
  await gate(['pro-03']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-03'), Castle.isOpen('pro-01')]), [true, false]);
  await enterMap(page, 'map-2');
  for (const a of await shortest(page)) await use(page, a);
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
  const r = await page.evaluate(() => {
    syncClass();
    const { code } = encodePass(S), back = decodePass(code).c.castle.zones['pro-03'];
    return { solved: back.solved, seen: back.seen, len: code.replace(/-/g, '').length, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
  });
  assert.deepEqual(r.solved, ['map-2']);
  assert.ok(r.seen.includes('map-2'));
  assert.equal(r.again, true);
  await page.evaluate(() => { delete zoneWorld('pro-03').puzzle; });
  await go(page, 'map-8'); await go(page, 'map-2');
  assert.equal(await page.evaluate(() => PuzzleRails.solved(battleScene.quest.puzzle.host.state)), true);
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v86 手機 ${w}×${h}：控制把手、發車桿、回車鈴與名冊鈕不被搖桿／按鍵／小地圖擋住`, { timeout: 150000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterMap(page);
    for (const key of ['map-2', 'map-8']) {
      await go(page, key);
      await page.waitForTimeout(2600);
      await shot(page, `${key}-${w}-in`);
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
        await page.waitForTimeout(450);
        const got = await page.evaluate(i => hidden(battleScene.quest.thing(i).x, GROUND_Y - 46, 12), id);
        assert.equal(got, '', `${key} ${id} 被擋：${got}`);
      }
      if (key === 'map-8') {
        await walk(page, 1280);
        await page.waitForTimeout(400);
        await shot(page, `${key}-${w}-right`);
      }
      const rosterBtn = await page.evaluate(() => {
        const b = document.getElementById('mapRosterBtn').getBoundingClientRect();
        return blocked().find(o => b.right > o.left && b.left < o.right && b.bottom > o.top && b.top < o.bottom)?.name || '';
      });
      assert.equal(rosterBtn, '', `${key} 名冊按鈕被擋：${rosterBtn}`);
      /* 拍一張車在跑中 */
      if (key === 'map-2') {
        const steps = await shortest(page);
        for (const a of steps.slice(0, -1)) await use(page, a);
        await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, steps.at(-1)));
        await pressUp(page);
        await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
        await page.waitForTimeout(380);
        await shot(page, `${key}-${w}-run`);
        await idle(page);
      }
    }
    await go(page, 'map-9', 'back');
    await page.waitForTimeout(400);
    await shot(page, `map-9-${w}-in`);
  });
}
