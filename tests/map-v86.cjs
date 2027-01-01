/* v86 地圖室（全 10 房完整測試）：
   1. 註冊、Castle.check、離線清單、無網頁名詞、第 4 房中文鍵 ASCII 轉存
   2. 全 10 房進場／進行中／解開截圖＋每次發車亮線＝車走的路＝run 路徑＋第 4 房解完車停終點＋第 6 房真實伏擊戰＋第 1/7/8 房防跳關
   3. 三職業（builder/mechanic/appraiser）全解謎房（2/3/4/5/7/8）最短解通關、門鎖不可繞過、寫旗標
   4. 亂按不卡死、離房／重開存讀檔（含第 4 房中文城名）、半路離開回來補寫旗標
   5. 守衛房全流程（題目→必戰→點亮→結算四線索）
   6. 舊存檔已點亮 free() 全開
   7. 老師開關單開與密語 v3 往返
   8. 手機 667×375 與 844×390 全 6 解謎房所有可操作機關不被搖桿／按鍵／小地圖擋住 */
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
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true; Lantern.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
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
/* v95 地上多了往下的缺口：路上有開著的缺口就像玩家一樣助跑跳過去 */
async function clearHole(page, to) {
  const hole = await page.evaluate(x => {
    const s = battleScene, a = s.hero.x;
    if (!s.hero.body.blocked.down || Math.abs(s.hero.body.bottom - GROUND_Y) > 4) return null;
    const H = (s.quest.passage?.holes || []).find(h => !h.up && !h.cage && !Passage.why(s.quest, h.op) && h.y >= GROUND_Y - 1 && (h.op.x - a) * (x - h.op.x) > 0);
    return H ? H.op.x : null;
  }, to);
  if (hole === null) return;
  const d = Math.sign(to - hole), key = d > 0 ? 'ArrowRight' : 'ArrowLeft';
  await walk(page, hole - d * 170);
  const past = x => page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, d], { polling: 'raf', timeout: 8000 });
  await page.keyboard.down(key); await past(hole - d * 100);
  await page.keyboard.down('Space'); await past(hole + d * 100);
  await page.keyboard.up('Space'); await page.keyboard.up(key);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.x) < 5, null, { timeout: 8000 });
}
async function walk(page, x) {
  await clearHole(page, x);
  for (let i = 0; i < 12; i++) {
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
/* v93：按住跳、往 x 帶，落到 top 高度的台面上 */
async function hop(page, x, top) {
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  const dir = await page.evaluate(x => Math.sign(x - battleScene.hero.x), x), key = dir < 0 ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down('Space'); await page.keyboard.down(key);
  await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
  await page.keyboard.up(key); await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 });
}
/* v93 製圖前廳：地面 → 石階 → 上層棧道 */
async function climbWalk(page) { await walk(page, 380); await hop(page, 420, 355); await hop(page, 540, 235); }
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const idle = page => page.waitForFunction(() => { const q = battleScene.quest; return !q.puzzle.host.running && q.phase !== 'scene' && !q.locked; }, null, { timeout: 20000 });
async function use(page, id, { checkLaunch = false } = {}) {
  await idle(page);
  const act = id; id = await page.evaluate(a => { const p = battleScene.quest.puzzle; return p.view.thingFor?.(a, p.host.state) ?? a; }, act); /* 發車與叫車回來是同一支桿子 */
  const tx = await page.evaluate(i => battleScene.quest.thing(i)?.x, id);
  assert.ok(typeof tx === 'number', '找不到機關 ' + id);
  await walk(page, tx);
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
  if (act.startsWith('launch') && checkLaunch) {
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
    let s4 = MapRailsAdapter.start(4, { setIndex: 1 });
    s4 = MapRailsAdapter.apply(s4, 'launch1');
    const saved = MapRailsAdapter.save(s4);
    const filtered = Castle.validZoneSave({ puzzle: { 'map-4': saved } }, 'pro-03').puzzle['map-4'];
    const loaded = MapRailsAdapter.load(4, filtered, { setIndex: 1 });
    return {
      check: Castle.check(), rooms: Object.keys(z.rooms).filter(k => !MAP_RUN.includes(k) && k !== FIELD_MAP.room), built: Object.keys(z.rooms).filter(k => !MAP_RUN.includes(k) && k !== FIELD_MAP.room && z.rooms[k].built),
      run: MAP_RUN.filter(k => z.rooms[k]?.built).length,
      tex: Object.values(MAP_TEX), r4Saved: saved, r4AtCity: loaded.atCity, r4Player: loaded.player
    };
  });
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms.length, 10);
  assert.equal(r.built.length, 10);
  assert.equal(r.run, 4, 'v94 四間跑圖房');
  assert.equal(r.r4AtCity, '金獅港');
  assert.equal(r.r4Player, 'hub');
  assert.equal(r.r4Saved.ac, 'G');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...r.tex, 'js/puzzles/puzzle-rails.js', 'js/zones/zone-map.js']) {
    assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
    assert.ok(fs.existsSync(path.join(ROOT, f)), '沒有檔案 ' + f);
  }
  const src = require('../tools/code-files.cjs').readWithParts('js/zones/zone-map.js');
  const lits = src.match(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g) || [];
  for (const lit of lits) {
    assert.doesNotMatch(lit.replace(/\$\{[^}]*\}/g, ''), /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|HTML|HTTP|\b404\b|\b500\b|\b301\b/i, 'zone-map.js 字串不可含網頁名詞: ' + lit);
  }
});

test('v86 全 10 房截圖（進場／進行中／解開）＋亮線一致＋防跳關＋第 6 房伏擊戰鬥', { timeout: 360000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-1');
  await page.waitForTimeout(2400);
  await shot(page, 'map-1-in');
  /* 斷橋未補好前不可走過第 1 房缺口，但從斷橋左側就能踩石階上棧道去名冊閣（v93 取代按上的門） */
  await climbWalk(page);
  assert.equal(await page.evaluate(() => Math.round(battleScene.hero.body.bottom)), 235, 'map-1 棧道要能從斷橋左側上去');
  await page.keyboard.down('ArrowLeft'); await page.waitForFunction(() => battleScene.hero.x < 320, null, { polling: 'raf' }); await page.keyboard.up('ArrowLeft'); /* 走回地面 */
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 470) < 1);
  await walk(page, 515);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(450); await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x) < 555, 'map-1 斷橋未補不可越過');
  await walk(page, 355); await pressUp(page);
  await page.waitForFunction(() => zoneWorld('pro-03').chests.includes('map-c1'));
  await shot(page, 'map-1-solved');

  /* 第 2 房：錯站 → 退回 → 改軌 → run → solved */
  await go(page, 'map-2');
  await page.waitForTimeout(2400);
  await shot(page, 'map-2-in');
  await use(page, 'launch', { checkLaunch: true });
  await shot(page, 'map-2-run');
  await use(page, 'recall');
  const p2 = await shortest(page);
  for (const a of p2.slice(0, -1)) await use(page, a);
  await use(page, p2.at(-1), { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
  const a2 = await page.evaluate(() => ({ lit: [...battleScene.quest.mapState.litSegments].sort(), run: [...battleScene.quest.mapState.lastRunSegments].sort() }));
  assert.deepEqual(a2.lit, a2.run, 'map-2 停站後亮線要等於車走的路');
  await page.waitForTimeout(900);
  await shot(page, 'map-2-solved');

  /* 第 3 房 */
  await go(page, 'map-3');
  await page.waitForTimeout(2400);
  await shot(page, 'map-3-in');
  const p3 = await shortest(page);
  for (const [i, a] of p3.entries()) {
    if (i === p3.length - 1) {
      await walk(page, await page.evaluate(x => battleScene.quest.thing(x).x, a));
      await pressUp(page);
      await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
      await page.waitForTimeout(280); await shot(page, 'map-3-run');
      await idle(page);
    } else await use(page, a, { checkLaunch: true });
  }
  await page.waitForTimeout(900); await shot(page, 'map-3-solved');

  /* 第 4 房：解開後車要停在終點，亮線維持終點路線 */
  await go(page, 'map-4');
  await page.waitForTimeout(2400);
  await shot(page, 'map-4-in');
  const p4 = await shortest(page);
  for (const [i, a] of p4.entries()) {
    await use(page, a, { checkLaunch: true });
    if (i === 1) await shot(page, 'map-4-run');
  }
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-4'), null, { timeout: 10000 });
  const r4End = await page.evaluate(() => {
    const cart = battleScene.children.list.find(o => o.texture?.key === 'm-cart');
    return { cx: cart?.x || 0, lit: [...battleScene.quest.mapState.litSegments].sort(), run: [...battleScene.quest.mapState.lastRunSegments].sort() };
  });
  assert.ok(r4End.cx > 900, 'map-4 解開後車要停在最後一站，實際 x=' + r4End.cx);
  assert.deepEqual(r4End.lit, r4End.run, 'map-4 解開後亮線要與最後一趟路線一致');
  await page.waitForTimeout(900); await shot(page, 'map-4-solved');

  /* 第 5 房 */
  await go(page, 'map-5');
  await page.waitForTimeout(2400);
  await shot(page, 'map-5-in');
  const p5 = await shortest(page);
  for (const [i, a] of p5.entries()) {
    await use(page, a, { checkLaunch: true });
    if (a === 'launch' && i < p5.length - 1) await shot(page, 'map-5-run');
  }
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-5'), null, { timeout: 10000 });
  await page.waitForTimeout(900); await shot(page, 'map-5-solved');

  /* 第 6 房：真的開怪拍伏擊進行中，清怪後開左門 */
  await page.evaluate(() => { FOES.off = false; });
  await go(page, 'map-6');
  await page.waitForTimeout(2400);
  await shot(page, 'map-6-in');
  await walk(page, 380);
  await page.waitForFunction(() => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length >= 2, null, { timeout: 10000 });
  await page.waitForTimeout(450);
  await shot(page, 'map-6-fight');
  const wipe = () => page.evaluate(() => { for (const m of battleScene.mobs.getChildren().slice()) { m.setData('dead', true); m.destroy(); } });
  await wipe();
  await page.waitForFunction(() => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length >= 2, null, { timeout: 10000 }); /* v94 第二波 */
  await wipe();
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-ambush'), null, { timeout: 10000 });
  await page.waitForTimeout(900); await shot(page, 'map-6-solved');
  await page.evaluate(() => { FOES.off = true; Lantern.off = true; });

  /* 第 7 房：深谷斷崖不可走過（右岸進場＝邏輯 west）；坐車時本尊在車內 */
  await go(page, 'map-7');
  await page.waitForTimeout(2400);
  await shot(page, 'map-7-in');
  await walk(page, 1030);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(450); await page.keyboard.up('ArrowLeft');
  assert.ok(await page.evaluate(() => battleScene.hero.x) > 995, 'map-7 不可直接越過深谷');
  const p7 = await shortest(page);
  for (const a of p7) {
    if (a === 'launchW') {
      await walk(page, await page.evaluate(x => battleScene.quest.thing(x).x, a));
      await pressUp(page);
      await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
      await page.waitForTimeout(500); await shot(page, 'map-7-ride');
      await idle(page);
    } else await use(page, a, { checkLaunch: true });
  }
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-7'), null, { timeout: 10000 });
  await page.waitForTimeout(900); await shot(page, 'map-7-solved');

  /* 第 8 房：真實缺口斷橋未補不可越過（右側進場、斷橋在左）；補好可過橋 */
  await go(page, 'map-8');
  await page.waitForTimeout(2400);
  await shot(page, 'map-8-in');
  await walk(page, 440);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(450); await page.keyboard.up('ArrowLeft');
  assert.ok(await page.evaluate(() => battleScene.hero.x) > 395, 'map-8 斷橋未補不可越過');
  await shot(page, 'map-8-right');
  await use(page, 'launch', { checkLaunch: true });
  await shot(page, 'map-8-fake');
  await use(page, 'recall');
  for (const a of await shortest(page)) await use(page, a, { checkLaunch: true });
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'), null, { timeout: 10000 });
  await page.waitForTimeout(900);
  await walk(page, 235);
  await shot(page, 'map-8-solved');

  /* 第 10 房 */
  await go(page, 'map-10');
  await page.waitForTimeout(2400);
  await shot(page, 'map-10-in');
  await walk(page, 900); await pressUp(page);
  await page.waitForFunction(() => zoneWorld('pro-03').chests.includes('map-c3'));
  await shot(page, 'map-10-solved');
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v86 三職全解謎房（${job}）：2/3/4/5/7/8 房未解不可過門，照最短解通關並寫旗標`, { timeout: 240000 }, async t => {
    const page = await open(t, { job });
    await enterMap(page, 'map-2');
    for (const key of ['map-2', 'map-3', 'map-4', 'map-5', 'map-7', 'map-8']) {
      if (key !== 'map-2') await go(page, key);
      const steps = await shortest(page);
      assert.ok(steps && steps.length >= 2, key + ' 最短解有效');
      for (const a of steps) await use(page, a);
      await page.waitForFunction(k => zoneWorld('pro-03').solved.includes(k), key, { timeout: 10000 });
    }
    const w = await world(page);
    for (const k of ['map-2', 'map-3', 'map-4', 'map-5', 'map-7', 'map-8']) assert.ok(w.solved.includes(k), '缺旗標 ' + k);
  });
}

test('v86 盤面存讀檔、亂按不卡死、半路離開回來補寫旗標（含第 4 房中文鍵）', { timeout: 240000 }, async t => {
  const page = await open(t);
  await enterMap(page, 'map-8');
  const saveStr = () => page.evaluate(() => JSON.stringify(MapRailsAdapter.save(battleScene.quest.puzzle.host.state)));
  let seed = 86;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 12; i++) {
    const list = await page.evaluate(() => PuzzleRails.actions(battleScene.quest.puzzle.host.state));
    if (!list.length) break;
    await use(page, list[rnd(list.length)]);
    if (!await page.evaluate(() => zoneWorld('pro-03').solved.includes('map-8'))) assert.ok((await shortest(page))?.length, '亂按第 ' + i + ' 下之後解不開');
  }
  await page.evaluate(() => { zoneWorld('pro-03').solved = []; zoneWorld('pro-03').puzzle = {}; save(true); });
  await go(page, 'map-4');
  const p4First = (await shortest(page))[0];
  await use(page, p4First);
  const mid4 = await saveStr();
  await go(page, 'map-2'); await go(page, 'map-4');
  assert.equal(await saveStr(), mid4, '離房再回 map-4 盤面不變');
  await page.evaluate(() => { save(true); setInGameFlag(false); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = true; ZONES.on = true; FOES.off = true; Lantern.off = true; continueGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-4' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await saveStr(), mid4, '重開遊戲 map-4 盤面不變');
  /* 最後一下車在路上就離開：回來補寫旗標 */
  await go(page, 'map-2');
  const steps = await shortest(page);
  for (const a of steps.slice(0, -1)) await use(page, a);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, steps.at(-1)));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await go(page, 'map-3');
  assert.equal((await world(page)).solved.includes('map-2'), false);
  await go(page, 'map-2');
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'), null, { timeout: 10000 });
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
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-03')));
  const cardText = await page.textContent('#questUi');
  for (const word of ['名冊：', '驛馬路標', '地址寫法', '冒牌招牌']) assert.ok(cardText.includes(word), '結算缺線索 ' + word);
  await shot(page, 'map-9-solved');
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.evaluate(b => { if (![...document.querySelectorAll('#questUi button')].some(x => x.textContent === b)) document.querySelector('#questUi .primary').click(); }, '回地圖室看看'); /* v94 結算多一頁「接下來」 */
  await page.waitForFunction(b => performance.now() >= QuestUi.lock && [...document.querySelectorAll('#questUi button')].some(x => x.textContent === b), '回地圖室看看', { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回地圖室看看').click(); });
  await inRoom(page, 'map-1');
});

test('v86 舊存檔已點亮地圖室：free() 全開、機關可自由玩、守衛房不自動開戰', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-03'); save(true); });
  await enterMap(page, 'map-2');
  assert.equal((await world(page)).solved.includes('map-2'), false);
  await use(page, (await shortest(page))[0]);
  await walk(page, 1040);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1120, null, { timeout: 10000 });
  await page.keyboard.up('ArrowRight');
  /* 舊存檔已點亮地圖室，先驗 free() 再做三職整區實走 */
  await go(page, 'map-9', 'back');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v86 整區真走一遍（${job}，無程式切房）：1→2→3→4→5→6→7→8→過橋→9→打贏→折返`, { timeout: 300000 }, async t => {
    const page = await open(t, { job });
    const crossEdge = async (dir, toKey) => {
      const k = dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
      await clearHole(page, dir === 'right' ? 1e5 : -1e5);
      await page.keyboard.down(k);
      try { await inRoom(page, toKey); }
      catch (e) { assert.fail(`走不到 ${toKey}：` + await page.evaluate(() => JSON.stringify([battleScene.quest?.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), battleScene.quest?.phase, QuestUi.open, zoneWorld('pro-03').solved]))); }
      finally { await page.keyboard.up(k); }
    };
    const enterDoor = async (id, toKey) => {
      const x = await page.evaluate(i => battleScene.quest.thing(i)?.x, id);
      assert.ok(typeof x === 'number', '找不到門 ' + id);
      await walk(page, x);
      await pressUp(page);
      await inRoom(page, toKey);
    };
    await enterMap(page, 'map-1');
    await climbWalk(page); await crossEdge('right', 'map-2');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-2'));
    await page.waitForTimeout(950);
    /* v94：2 和 3 之間多了水晶礦道。跑圖本身由 run-map-v94 走通，這裡直接放到右端走出去 */
    await crossEdge('right', 'map-r1');
    await page.evaluate(() => { const s = battleScene; s.hero.setPosition(s.quest.data.width - 90, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); });
    await crossEdge('right', 'map-3');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-3'));
    await page.waitForTimeout(950);
    await crossEdge('right', 'map-4');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-4'));
    await page.waitForTimeout(950);
    await crossEdge('right', 'map-5');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-5'));
    await page.waitForTimeout(950);
    /* v93：兩趟送達後礦車井打開，走過去掉下礦坑 */
    {
      const dir = await page.evaluate(() => battleScene.hero.x < 1740 ? 1 : -1), arrow = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(arrow);
      await page.waitForFunction(d => battleScene.quest.key === 'map-6' || (battleScene.hero.x - 1740) * d >= -20, dir, { polling: 'raf', timeout: 20000 });
      await page.keyboard.up(arrow);
      await inRoom(page, 'map-6');
    }
    /* v95 伏擊一清完，礦坑地上的缺口就打開：等旗標寫好再走，走路時才看得到缺口、跳得過去 */
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-ambush'));
    await page.evaluate(() => { grantAbility('airJump', 'test'); battleScene.quest.completeRoute('map-boots'); }); /* v95 二段跳踩高台由 ability-order-v95 真的走 */
    /* 掉下來先站在頂口下方的石台上：走到地面，再往左跳過缺口 */
    await walk(page, 690); /* 右邊石台只到 x740，再過去就回到地面 */
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - GROUND_Y) < 4);
    await walk(page, 380);
    await page.waitForTimeout(950);
    await crossEdge('left', 'map-7');
    assert.ok(await page.evaluate(() => battleScene.hero.x) > 995, '從 map-6 往左應進到 map-7 右岸');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-7'));
    await page.waitForTimeout(950);
    /* 解完後從右岸搭重複載人礦車到左岸，再往左進 map-8 */
    await walk(page, await page.evaluate(() => battleScene.quest.thing('launchW').x));
    await pressUp(page);
    await page.waitForFunction(() => battleScene.hero.x < 400 && battleScene.quest.phase === 'explore', null, { timeout: 10000 });
    await crossEdge('left', 'map-8');
    assert.ok(await page.evaluate(() => battleScene.hero.x) > 1600, '從 map-7 往左應進到 map-8 右側');
    for (const a of await shortest(page)) await use(page, a);
    await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-8'));
    await page.waitForTimeout(950);
    await enterDoor('to-guard', 'map-9');
    assert.ok(await page.evaluate(() => battleScene.hero.x) > 800, '從 map-8 往左應進到 map-9 右側');
    /* 守衛房答題並打贏（同 map-9 流程），結算後點回地圖室看看 → 折返走回 map-1（無程式切房） */
    await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
    await page.waitForFunction(() => document.querySelector('.q-page-no')?.textContent === '1 / 2');
    await page.waitForTimeout(300);
    for (const a of await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans + 1))) await page.keyboard.press('Digit' + a);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.q-page-no')?.textContent === '2 / 2');
    await page.waitForTimeout(300);
    for (const a of await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1))) await page.keyboard.press('Digit' + a);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => QuestUi.mode === 'say');
    await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
    await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
    await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 30000 });
    assert.ok(await page.evaluate(() => S.lit.includes('pro-03')));
    await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
    await page.waitForFunction(() => performance.now() >= QuestUi.lock);
    await page.evaluate(b => { if (![...document.querySelectorAll('#questUi button')].some(x => x.textContent === b)) document.querySelector('#questUi .primary').click(); }, '回地圖室看看'); /* v94 結算多一頁「接下來」 */
    await page.waitForFunction(b => performance.now() >= QuestUi.lock && [...document.querySelectorAll('#questUi button')].some(x => x.textContent === b), '回地圖室看看', { timeout: 8000 });
    await page.waitForTimeout(300);
    await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回地圖室看看').click(); });
    await inRoom(page, 'map-1');
    /* 再走一次原路折返確認不會被困（進 map-2 再回 map-1） */
    await climbWalk(page); await crossEdge('right', 'map-2');
    await crossEdge('left', 'map-1');
    assert.equal(await page.evaluate(() => battleScene.quest.key), 'map-1');
  });
}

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
    return { solved: back.solved, seen: back.seen, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
  });
  assert.deepEqual(r.solved, ['map-2']);
  assert.ok(r.seen.includes('map-2'));
  assert.equal(r.again, true);
  await page.evaluate(() => { delete zoneWorld('pro-03').puzzle; });
  await go(page, 'map-3'); await go(page, 'map-2');
  assert.equal(await page.evaluate(() => PuzzleRails.solved(battleScene.quest.puzzle.host.state)), true);
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

test('v86 必修驗證：sw.js 無重複、回主幹、捷徑雙向、第 7 房重複渡河、名冊暫停與 Esc、把手間距', { timeout: 180000 }, async t => {
  /* D. sw.js OFFLINE_ASSETS 零重複 */
  const sw = fs.readFileSync(path.join(process.cwd(), 'sw.js'), 'utf8');
  const m = sw.match(/const OFFLINE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  const list = [...(m?.[1] || '').matchAll(/"([^"]+)"/g)].map(x => x[1]);
  assert.equal(list.length, new Set(list).size, 'sw.js OFFLINE_ASSETS 不可重複');

  const page = await open(t);
  /* B. 第 1 房往左走回主幹，落在 trunk-east 右邊那個口（v93 取代按上的門） */
  await enterMap(page, 'map-1');
  await page.keyboard.down('ArrowLeft');
  try { await inRoom(page, 'trunk-east'); } finally { await page.keyboard.up('ArrowLeft'); }
  const backX = await page.evaluate(() => battleScene.hero.x);
  assert.ok(backX > 1500, '回主幹應落在右邊入口旁，實際 x=' + backX);

  /* A. 第 8 房捷徑礦車雙向接通 trunk-east x320 的軌道，且把手相距 >=110 */
  await enterMap(page, 'map-8');
  const gapMin = await page.evaluate(() => {
    const xs = Object.values(MAP_LAYOUTS[8].controls).map(c => c.x).sort((a, b) => a - b);
    return Math.min(...xs.slice(1).map((v, i) => v - xs[i]));
  });
  assert.ok(gapMin >= 110, '第 8 房把手間距需 ≥110，實際 ' + gapMin);
  /* 補橋完成後啟用捷徑礦車 */
  await page.evaluate(() => { const w = zoneWorld('pro-03'); if (!w.solved.includes('map-8')) w.solved.push('map-8'); save(true); });
  /* v95 礦車拆掉：真按鍵踩石台跳回水晶礦道，再從缺口掉回來 */
  await go(page, 'map-8', 'short-map');
  assert.equal(await page.evaluate(() => Castle.openings('map-8').find(o => o.id === 'short-map')?.pass), 'hole', 'map-8 要有往上的缺口');
  const stepTo = async x => {
    const d = Math.sign(x - await page.evaluate(() => battleScene.hero.x)); if (!d) return;
    await page.keyboard.down(d < 0 ? 'ArrowLeft' : 'ArrowRight');
    await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -4, [x, d], { polling: 'raf', timeout: 20000 });
    await page.keyboard.up(d < 0 ? 'ArrowLeft' : 'ArrowRight'); await page.waitForTimeout(60);
  };
  const hop = async (x, top) => {
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf' });
    await page.keyboard.down('Space'); await stepTo(x); await page.waitForTimeout(250); await page.keyboard.up('Space');
    await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 6, top, { timeout: 8000 });
  };
  await stepTo(560); await hop(440, 360); await stepTo(360); await hop(300, 250); await stepTo(370); await hop(440, 140); await stepTo(420);
  await page.keyboard.down('Space');
  try { await inRoom(page, 'map-r1'); } finally { await page.keyboard.up('Space'); }
  assert.ok(await page.evaluate(() => zoneWorld('pro-03').short.includes('trunk') && zoneWorld('pro-03').solved.includes('trunk')), '走過一次要打通捷徑');
  const holeX = await page.evaluate(() => Castle.openings('map-r1').find(o => o.id === 'to-map8').x);
  assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x) - holeX) < 200, '捷徑應落在缺口旁');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && !battleScene.quest.passage?.drift);
  await page.keyboard.down('ArrowRight');
  try { await inRoom(page, 'map-8'); } finally { await page.keyboard.up('ArrowRight'); }

  /* C. 第 7 房解完後從 map-8 回來落在左岸，兩岸發車桿可重複往返不改已解狀態 */
  await page.evaluate(() => { const w = zoneWorld('pro-03'); if (!w.solved.includes('map-7')) w.solved.push('map-7'); save(true); });
  await go(page, 'map-7', 'to-map8');
  assert.ok(await page.evaluate(() => battleScene.hero.x) < 745, '從 map-8 回 map-7 應落在左岸');
  const savedBefore = await page.evaluate(() => JSON.stringify(zoneWorld('pro-03').solved));
  await walk(page, await page.evaluate(() => battleScene.quest.thing('launchE').x)); await pressUp(page);
  await page.waitForFunction(() => battleScene.hero.x > 1100 && battleScene.quest.phase === 'explore', null, { timeout: 10000 });
  await walk(page, await page.evaluate(() => battleScene.quest.thing('launchW').x)); await pressUp(page);
  await page.waitForFunction(() => battleScene.hero.x < 450 && battleScene.quest.phase === 'explore', null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => JSON.stringify(zoneWorld('pro-03').solved)), savedBefore, '重複搭車不改已解旗標');

  /* E. 翻開名冊暫停主角與怪物、Esc 只關名冊不開選單、關閉後恢復 */
  await go(page, 'map-8');
  const startX = await page.evaluate(() => battleScene.hero.x);
  const startHp = await page.evaluate(() => battleScene.hp);
  await page.evaluate(() => { FOES.off = false; battleScene.spawnMobs([[battleScene.hero.x + 12, 'skeleton']]); });
  await page.click('#mapRosterBtn');
  await page.waitForFunction(() => MapRosterUI.isOpen() && phaserGame.scene.isPaused('Explore'));
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(450); await page.keyboard.up('ArrowRight');
  assert.equal(await page.evaluate(() => battleScene.hero.x), startX, '名冊開著方向鍵不可移動');
  assert.equal(await page.evaluate(() => battleScene.hp), startHp, '名冊開著怪物不可扣血');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !MapRosterUI.isOpen() && !phaserGame.scene.isPaused('Explore'));
  assert.equal(await page.evaluate(() => document.getElementById('pausePanel').classList.contains('hidden')), true, 'Esc 只關名冊不可開選單');
  await page.evaluate(() => { FOES.off = true; Lantern.off = true; });
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.up('ArrowRight');
  assert.ok(await page.evaluate(() => battleScene.hero.x) > startX, '關閉名冊後恢復移動');
});

test('v86 十房無入口／空 safe／重生／舊點亮存檔障礙一致＋名冊鈕不壓站牌', { timeout: 180000 }, async t => {
  const page = await open(t);
  /* 1. 未解開時，十房不帶入口（entry="" / safe=""）進場，皆須落在可操作範圍（不被斷橋／深谷關在對側） */
  await enterMap(page, 'map-1');
  for (const key of ['map-1', 'map-2', 'map-3', 'map-4', 'map-5', 'map-6', 'map-7', 'map-8', 'map-9', 'map-10']) {
    await page.evaluate(() => { const w = zoneWorld('pro-03'); w.safe = ''; Castle.world().entry = ''; });
    await go(page, key, '');
    await page.waitForTimeout(220);
    const info = await page.evaluate(k => {
      const q = battleScene.quest, hx = battleScene.hero.x, hy = battleScene.hero.y;
      if (k === 'map-1') return { ok: hx < 550, hx };
      if (k === 'map-7') return { ok: hx > 995, hx };
      if (k === 'map-8') return { ok: hx > 410, hx };
      return { ok: hx > 20 && hx < (q.data.width || 1170) - 20 && hy <= GROUND_Y + 20, hx };
    }, key);
    assert.ok(info.ok, `${key} 沒帶入口進場落在困住區 x=${info.hx}`);
    if (['map-2', 'map-3', 'map-4', 'map-5', 'map-8'].includes(key)) {
      const hit = await page.evaluate(k => {
        const el = document.getElementById('mapRosterBtn'), b = el.getBoundingClientRect();
        const bef = getComputedStyle(el, '::before'), num = v => parseFloat(v) || 0;
        const hitW = (b.right - num(bef.right)) - (b.left + num(bef.left));
        const hitH = (b.bottom - num(bef.bottom)) - (b.top + num(bef.top));
        if (hitW < 44 || hitH < 44) return `觸控範圍太小 ${hitW.toFixed(0)}x${hitH.toFixed(0)}`;
        const c = phaserGame.canvas.getBoundingClientRect(), vw = battleScene.cameras.main.worldView;
        const sx = c.width / 1170, sy = c.height / 540, board = +k.slice(4), L = MAP_LAYOUTS[board], G = PuzzleRails.ROOM_GRAPHS[board];
        return Object.values(G.nodes).filter(n => n.kind === 'station').find(n => {
          const [nx, ny] = L.nodes[n.id];
          const l = c.left + (nx - L.signW / 2 - vw.x) * sx, r = c.left + (nx + L.signW / 2 - vw.x) * sx;
          const tp = c.top + (ny - L.signH / 2) * sy, bt = c.top + (ny + L.signH / 2) * sy;
          return b.right > l && b.left < r && b.bottom > tp && b.top < bt;
        })?.id || '';
      }, key);
      assert.equal(hit, '', `${key} 桌面名冊鈕蓋到站牌 ${hit}`);
    }
  }
  /* 2. 舊存檔已點亮 pro-03：map-1 目標動態切換、map-8 斷橋顯示 3/3 且過得去 */
  await page.evaluate(() => { const w = zoneWorld('pro-03'); w.solved = []; w.puzzle = {}; S.lit.push('pro-03'); save(true); });
  await go(page, 'map-1', '');
  const g1 = await page.evaluate(() => battleScene.quest.goal());
  assert.ok(g1.includes('已點亮'), 'map-1 已點亮目標要更新：' + g1);
  await go(page, 'map-8', '');
  const b8 = await page.evaluate(() => {
    const texts = battleScene.children.list.filter(o => o.type === 'Text').map(o => o.text);
    const hasRepaired = battleScene.children.list.some(o => o.texture?.key === 'm-bridge-3');
    return { hasRepaired, texts };
  });
  assert.ok(b8.hasRepaired, '舊存檔已點亮時 map-8 必須畫補好的橋 m-bridge-3');
  assert.ok(b8.texts.some(x => x.includes('3/3')), '舊存檔已點亮時 map-8 文字不可還寫 0/3');
});

for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v86 手機 ${w}×${h}：全 6 解謎房所有控制把手、發車桿與名冊鈕不被擋住`, { timeout: 240000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterMap(page);
    for (const key of ['map-1', 'map-2', 'map-3', 'map-4', 'map-5', 'map-7', 'map-8']) {
      await go(page, key);
      await page.waitForTimeout(2200);
      if (['map-1', 'map-4', 'map-5', 'map-7', 'map-8'].includes(key)) await shot(page, `${key}-${w}-in`);
      if (key === 'map-5') {
        await walk(page, 825); await page.waitForTimeout(300);
        await shot(page, `map-5-${w}-mid`);
      }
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
      /* 第 7 房兩岸分開檢查，右岸可走到的機關全數檢查 */
      const ids = await page.evaluate(() => battleScene.quest.things.filter(o => (o.type === 'ctl' || o.type === 'map-lever' || o.type === 'map-ferry') && (battleScene.quest.key !== 'map-7' || o.x > 995)).map(o => o.id));
      for (const id of ids) {
        await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
        await page.waitForTimeout(300);
        const got = await page.evaluate(i => hidden(battleScene.quest.thing(i).x, GROUND_Y - 46, 12), id);
        assert.equal(got, '', `${key} ${id} 被擋：${got}`);
      }
      if (key === 'map-7') {
        await walk(page, 1155); await page.waitForTimeout(300);
        await shot(page, `map-7-${w}-left`);
      }
      if (key === 'map-8') {
        await walk(page, 1055); await page.waitForTimeout(300);
        const rHit = await page.evaluate(() => {
          const el = document.getElementById('mapRosterBtn'), b = el.getBoundingClientRect();
          const bef = getComputedStyle(el, '::before');
          const num = v => parseFloat(v) || 0;
          const hb = {
            left: b.left + num(bef.left), right: b.right - num(bef.right),
            top: b.top + num(bef.top), bottom: b.bottom - num(bef.bottom)
          };
          const hitW = hb.right - hb.left, hitH = hb.bottom - hb.top;
          if (hitW < 44 || hitH < 44) return `觸控範圍太小 ${hitW.toFixed(0)}x${hitH.toFixed(0)}`;
          for (const ui of document.querySelectorAll('#joyBase,.skill-cluster .skill')) {
            const u = ui.getBoundingClientRect();
            if (u.width && u.height && getComputedStyle(ui).visibility !== 'hidden' && hb.right > u.left && hb.left < u.right && hb.bottom > u.top && hb.top < u.bottom) return '名冊觸控框碰到 ' + (ui.id || ui.className);
          }
          const c = phaserGame.canvas.getBoundingClientRect(), vw = battleScene.cameras.main.worldView;
          const sx = c.width / 1170, sy = c.height / 540, L = MAP_LAYOUTS[8], G = PuzzleRails.ROOM_GRAPHS[8];
          return Object.values(G.nodes).filter(n => n.kind === 'station').find(n => {
            const [nx, ny] = L.nodes[n.id];
            const l = c.left + (nx - L.signW / 2 - vw.x) * sx, r = c.left + (nx + L.signW / 2 - vw.x) * sx;
            const tp = c.top + (ny - L.signH / 2) * sy, bt = c.top + (ny + L.signH / 2) * sy;
            return b.right > l && b.left < r && b.bottom > tp && b.top < bt;
          })?.id || '';
        });
        assert.equal(rHit, '', `map-8 ${w}×${h} 王都二處名冊鈕問題：${rHit}`);
        await shot(page, `map-8-${w}-mid`);
        await walk(page, 440); await page.waitForTimeout(300);
        await shot(page, `map-8-${w}-right`);
      }
    }
  });
}

test('v97 名冊鈕：手機有瀏海時整顆在安全區內，不蓋地上把手的名稱', { timeout: 90000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true }), safe = { top: 0, left: 59, right: 59, bottom: 21 };
  await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: safe });
  await page.evaluate(() => { SafeArea.v = null; });
  await enterMap(page);
  for (const key of ['map-2', 'map-3', 'map-4', 'map-5', 'map-8']) {
    await go(page, key); await page.waitForTimeout(400);
    const bad = await page.evaluate(safe => { const b = document.getElementById('mapRosterBtn').getBoundingClientRect(), c = phaserGame.canvas.getBoundingClientRect(), v = battleScene.cameras.main.worldView, k = c.width / v.width;
      if (!b.width) return ['看不到'];
      const out = b.left < safe.left || b.right > innerWidth - safe.right || b.bottom > innerHeight - safe.bottom ? ['出安全區'] : [];
      if (b.bottom > c.top + (GROUND_Y - v.y) * k) out.push('壓在地面那排名稱上');
      return out; }, safe);
    assert.deepEqual(bad, [], key);
    /* 走到每一支把手前，鏡頭停好時都不可以蓋到站牌 */
    const hit = await page.evaluate(() => { const board = +battleScene.quest.key.slice(4), L = MAP_LAYOUTS[board], G = PuzzleRails.ROOM_GRAPHS[board], out = [];
      const b = document.getElementById('mapRosterBtn').getBoundingClientRect(), c = phaserGame.canvas.getBoundingClientRect(), k = c.width / 1170, max = Math.max(0, (L.width || 1170) - 1170);
      for (const [id, o] of Object.entries(L.controls)) { const cam = Math.max(0, Math.min(max, o.x - 585));
        for (const n of Object.values(G.nodes)) { if (n.kind !== 'station') continue; const [x, y] = L.nodes[n.id], l = c.left + (x - L.signW / 2 - cam) * k, r = l + L.signW * k, t = c.top + (y - L.signH / 2) * k;
          if (b.right > l && b.left < r && b.bottom > t && b.top < t + L.signH * k) out.push(id + ' 蓋到 ' + n.id); } }
      return out; });
    assert.deepEqual(hit, [], key);
  }
});
