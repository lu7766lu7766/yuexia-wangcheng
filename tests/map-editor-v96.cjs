/* v96 地圖編輯器的瀏覽器流程：開房→補牆→人真的走不過去→存檔→重開還在→刪除復原。
   存檔寫到暫存資料夾，不碰 repo 的 map-edits.js。設 SHOTS=資料夾 會存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('../tools/map-edit/server.cjs');
const ROOT = path.join(__dirname, '..');

async function editor(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-editor-')), edits = path.join(tmp, 'map-edits.js');
  fs.writeFileSync(edits, fs.readFileSync(path.join(ROOT, 'map-edits.js'), 'utf8').replace(/(MAP_EDITS:START \*\/\n)[\s\S]*?(\n\/\* MAP_EDITS:END)/, '$1const MAP_EDITS={};$2'));
  const { server } = createServer({ root: ROOT, editsFile: edits, dataDir: tmp });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(async () => { await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  /* 玩家平常的存檔放一個記號：編輯器跑完要原封不動 */
  await context.addInitScript(() => { window.__real = window.localStorage; window.__real.setItem('wangcheng-auto', 'sentinel'); });
  const page = await context.newPage(), errors = [], outside = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.asked = []; page.refuse = null; /* 對話框一律按確定，除非 page.refuse 對得上 */
  page.on('dialog', d => { page.asked.push(d.message()); return page.refuse?.test(d.message()) ? d.dismiss() : d.accept(); });
  page.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  t.after(() => { assert.deepEqual(errors, []); assert.deepEqual(outside, [], '編輯器不連外面'); });
  await page.goto(base);
  await ready(page);
  return { page, tmp, edits };
}
const ready = page => page.waitForFunction(() => /在這裡補牆|要再看/.test(document.getElementById('me-status')?.textContent || '') && battleScene?.quest?.key && !enteringExplore, null, { timeout: 90000 });
const frames = async (page, n) => { await page.evaluate(() => { window.__f = battleScene.game.loop.frame; }); await page.waitForFunction(n => battleScene.game.loop.frame - window.__f >= n, n); };
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body && !enteringExplore && !document.getElementById('me-again').disabled, key, { timeout: 40000 });
const state = page => page.evaluate(() => {
  const s = battleScene, q = s.quest, w = q.walls.filter(w => w.edit);
  return { key: q.key, x: s.hero.x, walls: w.map(w => ({ x: w.x, shown: !!(w.art.o.active && w.art.o.visible) })), data: JSON.parse(MapEdits.serialize(MAP_EDITS)), status: document.getElementById('me-status').textContent };
});
/* 把主角放到地面的 x，面向右，按住右鍵走；回傳停下來或走到 goal 的位置 */
async function walk(page, from, goal) {
  await page.evaluate(x => { document.activeElement?.blur(); battleScene.quest.place(x); battleScene.face = 1; battleScene.invulnUntil = 1e12; }, from);
  await frames(page, 4);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(goal => {
    const x = battleScene.hero.x, m = window.__walk ||= { x: -1, n: 0 };
    m.n = Math.abs(x - m.x) < .5 ? m.n + 1 : 0; m.x = x;
    return x >= goal || x > 0 && m.n > 30;
  }, goal, { polling: 'raf', timeout: 30000 });
  const x = await page.evaluate(() => { window.__walk = null; return battleScene.hero.x; });
  await page.keyboard.up('ArrowRight');
  return x;
}
const shot = async (page, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
async function goRoom(page, key) {
  await page.fill('#me-search', key);
  await page.press('#me-search', 'Enter');
  await inRoom(page, key);
  await frames(page, 10);
}

test('補牆 → 走不過去 → 微調 → 存檔 → 重開還在 → 刪除、復原、重做', { timeout: 240000 }, async t => {
  const { page, tmp, edits } = await editor(t);
  await goRoom(page, 'trunk-upper');
  assert.ok((await walk(page, 700, 1000)) >= 1000, '補牆前走得過');

  /* 打字時按鍵不能傳進遊戲 */
  await page.evaluate(() => { battleScene.quest.place(700); });
  await frames(page, 6);
  const still = await page.evaluate(() => [battleScene.hero.x, battleScene.form, battleScene.hero.body.velocity.y]);
  await page.click('#me-problem');
  for (const key of ['ArrowRight', 'Space', 'KeyZ', 'KeyA', 'KeyD', 'KeyQ']) await page.keyboard.down(key);
  await frames(page, 30);
  for (const key of ['ArrowRight', 'Space', 'KeyZ', 'KeyA', 'KeyD', 'KeyQ']) await page.keyboard.up(key);
  assert.deepEqual(await page.evaluate(() => [battleScene.hero.x, battleScene.form, battleScene.hero.body.velocity.y]), still);
  await page.fill('#me-problem', '這裡可以穿牆');
  await page.press('#me-problem', 'Enter');
  await page.waitForFunction(() => /記下了/.test(document.getElementById('me-status').textContent));
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'problems.jsonl'), 'utf8').trim()).room, 'trunk-upper');

  /* 在面前補一面牆：700 往右 70＝770 */
  await page.click('#me-add');
  let now = await state(page);
  assert.deepEqual(now.walls, [{ x: 770, shown: true }]);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'me-nudge');
  /* 左右鍵微調 10px，主角不動 */
  const x0 = now.x;
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
  await page.click('#me-right');
  await frames(page, 10);
  now = await state(page);
  assert.equal(now.data['trunk-upper'].edits[0].to.x, 800);
  assert.ok(Math.abs(now.x - x0) < 1, '搬牆時主角不動');
  await page.evaluate(() => document.activeElement.blur());
  let x = await walk(page, 700, 900);
  assert.ok(x > 720 && x <= 800 - 26 - 20, '被牆擋住 ' + x);

  /* 存檔 → 重開 */
  assert.ok((await page.textContent('#me-save')).includes('●'));
  await page.click('#me-save');
  await page.waitForFunction(() => /存好了/.test(document.getElementById('me-status').textContent));
  assert.ok(fs.readFileSync(edits, 'utf8').includes('"trunk-upper":{"base":"'));
  await page.reload(); await ready(page); await inRoom(page, 'trunk-upper'); await frames(page, 10);
  now = await state(page);
  assert.deepEqual(now.walls, [{ x: 800, shown: true }], '重開還在');
  assert.ok((await walk(page, 700, 900)) <= 800 - 26 - 20);
  await shot(page, 'editor-reopen');

  /* 刪除 → 走得過；復原 → 又擋住；重做 → 走得過（也用 Ctrl+Z） */
  await page.click('[data-wall="edit-wall-1"]');
  await page.click('#me-delete');
  now = await state(page);
  assert.deepEqual([now.walls, now.data], [[], {}]);
  assert.ok((await walk(page, 700, 900)) >= 900);
  await page.click('#me-undo');
  assert.equal((await state(page)).walls.length, 1);
  assert.ok((await walk(page, 700, 900)) <= 800 - 26 - 20);
  await page.click('#me-redo');
  assert.equal((await state(page)).walls.length, 0);
  await page.keyboard.press('Control+KeyZ');
  assert.equal((await state(page)).walls.length, 1);
  await page.keyboard.press('Control+Shift+KeyZ');
  assert.equal((await state(page)).walls.length, 0);
  await page.click('#me-save');
  await page.waitForFunction(() => /存好了/.test(document.getElementById('me-status').textContent));
  assert.ok(fs.readFileSync(edits, 'utf8').includes('const MAP_EDITS={};'));

  /* 只到某高度、三職業、已解開切換、收起面板 */
  await page.evaluate(() => { battleScene.quest.place(700); battleScene.face = 1; });
  await frames(page, 6);
  await page.click('#me-add'); await page.click('#me-part'); await page.click('#me-higher');
  assert.equal((await state(page)).data['trunk-upper'].edits[0].to.top, 470 - 220);
  await page.click('#me-full');
  assert.equal((await state(page)).data['trunk-upper'].edits[0].to.top, 0);
  for (const job of ['mechanic', 'appraiser', 'builder']) {
    await page.click('[data-job="' + job + '"]');
    await page.waitForFunction(job => battleScene?.cfg?.jobKey === job && battleScene.quest?.key === 'trunk-upper' && !enteringExplore && !document.getElementById('me-add').disabled, job, { timeout: 40000 });
    assert.equal((await state(page)).walls.length, 1, job);
  }
  await page.click('#me-solved');
  await page.waitForFunction(() => !document.getElementById('me-add').disabled && /沒解開/.test(document.getElementById('me-solved').textContent), null, { timeout: 40000 });
  assert.equal(await page.evaluate(() => zoneWorld(battleScene.quest.zoneId).solved.length), 0);
  /* 預設不出怪；打開才看得到，再關掉就收掉 */
  const shown = () => battleScene.mobs.getChildren().filter(m => m.active && m.visible).length;
  assert.equal(await page.evaluate(shown), 0);
  await page.click('#me-mobs');
  await page.waitForFunction(() => !document.getElementById('me-again').disabled && battleScene.mobs.getChildren().some(m => m.active && m.visible), null, { timeout: 40000 });
  await page.click('#me-mobs');
  await page.waitForFunction(() => !document.getElementById('me-again').disabled && !battleScene.mobs.getChildren().some(m => m.active && m.visible), null, { timeout: 40000 });
  await page.click('#me-close');
  await page.waitForFunction(() => document.getElementById('scr-game').clientWidth === 1280);
  await page.click('#mapedit-open');
  await page.waitForFunction(() => document.getElementById('scr-game').clientWidth === 960);

  /* 平常的存檔一個字都沒動 */
  const real = await page.evaluate(() => Object.fromEntries(Object.keys(window.__real).map(k => [k, window.__real.getItem(k)])));
  assert.deepEqual(Object.keys(real).filter(k => !k.startsWith('mapedit-')), ['wangcheng-auto']);
  assert.equal(real['wangcheng-auto'], 'sentinel');
});

test('檢查有紅色時：面板用白話列出、畫面上標出位置，守衛房不能補', { timeout: 180000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'court');
  await page.evaluate(() => { battleScene.quest.place(1700); battleScene.face = 1; });
  await frames(page, 30);
  await page.click('#me-add');
  await frames(page, 40);
  const reds = await page.locator('#me-issues li.red').allTextContents();
  assert.ok(reds.some(r => /把路切成兩半|蓋住/.test(r)), reds.join());
  assert.ok(await page.evaluate(() => battleScene.children.list.some(o => o.type === 'Graphics' && o.depth === 40)));
  await shot(page, 'editor-red');
  /* 點檢查裡的那一項會選到那面牆 */
  await page.evaluate(() => document.activeElement.blur());
  await page.locator('#me-issues li.red').first().click();
  assert.equal(await page.getAttribute('[data-wall="edit-wall-1"]', 'aria-pressed'), 'true');
  await page.click('#me-delete');
  assert.equal(await page.locator('#me-issues li.red').count(), 0);
  /* 一般畫面：放在不擋路的位置 */
  await goRoom(page, 'trunk-upper');
  await page.evaluate(() => { battleScene.quest.place(900); battleScene.face = 1; });
  await frames(page, 40);
  await shot(page, 'editor-main');
  await goRoom(page, 'square');
  assert.equal(await page.isDisabled('#me-add'), true);
});

test('遊戲本身：鏡射房座標正確、空資料全城不變、repo 的修改沒有紅色問題', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.addScriptTag({ path: path.join(ROOT, 'tools', 'map-edit', 'check.js') });
  const out = await page.evaluate(() => {
    const dump = () => JSON.stringify(ZONES.rooms, (k, v) => typeof v === 'function' ? 'fn' : v);
    const issues = [...MapCheck.data(MAP_EDITS, { validate: d => MapEdits.validate(d), report: MapEdits.report, known: k => !!ZONES.rooms[k] })];
    for (const key of Object.keys(MAP_EDITS)) if (ZONES.rooms[key]) {
      const now = MapCheck.context(key);
      issues.push(...MapCheck.room(now), ...MapCheck.changed(now, MapCheck.context(key, MapEdits.original(ZONES.rooms[key]))));
    }
    MapEdits.apply(ZONES.rooms, {});
    const clean = dump(), mirrored = {};
    MapEdits.apply(ZONES.rooms, {});
    const empty = dump() === clean;
    for (const key of ['map-r3', 'sort-r3']) {
      const room = ZONES.rooms[key], step = room.steps[0], at = { x1: step.x1, x2: step.x2, top: step.top };
      const report = MapEdits.apply(ZONES.rooms, { [key]: { base: MapEdits.fingerprint(room), edits: [
        { op: 'move', kind: 'step', at, to: { x1: at.x1 + 10, x2: at.x2 + 10, top: at.top } },
        { op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 500, top: 0, art: 'stone' } }] } });
      const ctx = MapCheck.context(key);
      mirrored[key] = { report, moved: ZONES.rooms[key].steps.some(p => p.x1 === at.x1 + 10 && p.top === at.top), wall: ctx.walls.map(w => w.x), width: ctx.width };
      MapEdits.apply(ZONES.rooms, {});
      mirrored[key].restored = dump() === clean;
    }
    /* 新規則跑過全部跑圖房的原始資料：不可以有紅字 */
    const runs = Object.keys(ZONES.rooms).filter(k => !ZONES.rooms[k].arena && ZONES.rooms[k].things?.some(t => t.type === 'run-course'));
    const raw = runs.flatMap(k => MapCheck.terrain(MapCheck.context(k)).filter(i => i.level === 'red').map(i => k + ' ' + i.text));
    /* 高處出口那條規則不是空轉：每一間的每個高處出口，原始資料從地面都走得到 */
    const unseen = runs.flatMap(k => MapCheck.routes(MapCheck.context(k)).filter(r => r.from.id === 'ground' && !r.one).map(r => k + ' ' + r.to.id));
    return { runs: runs.length, scanned: runs, unseen, raw, red: issues.filter(i => i.level === 'red'), report: MapEdits.report, empty, mirrored, castle: Castle.check() };
  });
  assert.deepEqual(out.red, [], 'repo 的 map-edits.js 有紅色問題就不能上線');
  assert.equal(out.empty, true);
  assert.ok(out.runs >= 28 && out.scanned.includes('outerwall'), '跑圖房都掃到了 ' + out.runs);
  assert.deepEqual(out.unseen, [], '原本的高處出口，規則要認得出走得到');
  assert.deepEqual(out.raw, [], '原本的房間不可以被判成紅');
  assert.deepEqual(out.castle, []);
  for (const [key, m] of Object.entries(out.mirrored)) assert.deepEqual([m.report, m.moved, m.wall, m.restored], [[], true, [500], true], key);
});

test('牆一路推到房間邊也不會把主角擠出去；沒存的修改重開接得回來，按取消就丟掉', { timeout: 240000 }, async t => {
  const { page, edits } = await editor(t);
  const inside = async why => { const x = await page.evaluate(() => battleScene.hero.x); assert.ok(x >= 30 && x <= await page.evaluate(() => ZONES.rooms[battleScene.quest.key].width - 30), why + ' x=' + x); return x; };
  const clear = () => page.evaluate(() => battleScene.quest.walls.filter(w => w.edit).every(w => Math.abs(w.x - battleScene.hero.x) >= w.half + 20));
  for (const [key, from, press, face] of [['trunk-upper', 100, 'ArrowLeft', 1], ['trunk-upper', -100, 'ArrowRight', -1], ['cloud-pier', 200, 'ArrowLeft', 1]]) {
    await goRoom(page, key);
    await page.evaluate(([x, face]) => { battleScene.quest.place(x < 0 ? ZONES.rooms[battleScene.quest.key].width + x : x); battleScene.face = face; }, [from, face]);
    await frames(page, 6);
    await page.click('#me-add');
    for (let i = 0; i < 16; i++) { await page.keyboard.press(press); await frames(page, 2); }
    await frames(page, 20);
    await inside(key + ' ' + press); assert.ok(await clear(), key + ' 人不在牆裡');
    await page.click('#me-again'); await inRoom(page, key); await frames(page, 20);
    await inside(key + ' 重進'); assert.ok(await clear(), key + ' 重進後人不在牆裡');
  }
  /* 沒存檔就重新整理：問過之後接回來，還可以復原 */
  const before = (await state(page)).data, count = Object.values(before).flatMap(r => r.edits).length;
  assert.equal(count, 3);
  assert.ok(fs.readFileSync(edits, 'utf8').includes('const MAP_EDITS={};'), '還沒存檔');
  page.asked.length = 0;
  await page.reload();
  await page.waitForFunction(() => /接回上次沒存的修改了/.test(document.getElementById('me-status')?.textContent || ''), null, { timeout: 90000 });
  assert.ok(page.asked.some(m => /要接回上次沒存的修改嗎/.test(m)), page.asked.join());
  assert.deepEqual((await state(page)).data, before);
  assert.ok((await page.textContent('#me-save')).includes('●'));
  /* 存檔在別處改過：說出哪一間會被蓋掉 */
  const plain = fs.readFileSync(edits, 'utf8');
  fs.writeFileSync(edits, plain.replace('const MAP_EDITS={};', 'const MAP_EDITS={"court":{"base":"0123abcd","edits":[{"op":"add","kind":"wall","id":"edit-wall-9","to":{"x":900,"top":0,"art":"stone"}}]}};'));
  page.asked.length = 0;
  await page.reload(); await page.waitForFunction(() => /接回上次沒存的修改了/.test(document.getElementById('me-status')?.textContent || ''), null, { timeout: 90000 });
  const courtName = await page.evaluate(() => ZONES.rooms.court.name);
  assert.ok(page.asked.some(m => m.includes('會被蓋掉：' + courtName)), page.asked.join());
  fs.writeFileSync(edits, plain);
  /* 按取消：丟掉，下次不再問 */
  page.refuse = /要接回/;
  await page.reload(); await ready(page);
  assert.deepEqual((await state(page)).data, {});
  page.refuse = null; page.asked.length = 0;
  await page.reload(); await ready(page);
  assert.ok(!page.asked.some(m => /要接回/.test(m)));
});

test('檢查說跳得過的高度，三個職業真的跳得過；再高一格就過不去', { timeout: 240000 }, async t => {
  const { page } = await editor(t);
  const limit = await page.evaluate(() => MapCheck.JUMP);
  await goRoom(page, 'trunk-upper');
  await page.evaluate(() => { battleScene.quest.place(700); battleScene.face = 1; });
  await frames(page, 6);
  await page.click('#me-add'); await page.click('#me-part');
  const wallX = (await state(page)).walls[0].x;
  const height = async () => 470 - (await state(page)).data['trunk-upper'].edits[0].to.top;
  /* 往右跑、在不同的距離起跳，回傳有沒有翻過去 */
  const jumps = async () => {
    for (const lead of [60, 80, 100, 120, 140]) {
      await page.evaluate(x => { document.activeElement?.blur(); battleScene.quest.place(x); battleScene.face = 1; battleScene.invulnUntil = 1e12; }, wallX - 280);
      await frames(page, 6);
      /* 起跳點在遊戲的那一格判斷：從外面下指令會晚幾格，跳得過的高度就量不準 */
      await page.evaluate(([x, wall]) => {
        const s = battleScene, key = type => document.body.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
        window.__jump = { up: false, done: false, over: false };
        const each = () => {
          const j = window.__jump, b = s.hero.body;
          if (!j.up) { if (s.hero.x >= x) { j.up = true; j.n = 0; key('keydown'); } return; }
          if (++j.n > 5 && b.blocked.down) { s.events.off('postupdate', each); key('keyup'); j.over = s.hero.x > wall; j.top = j.min; j.done = true; }
          j.min = Math.min(j.min ?? 999, b.bottom);
        };
        s.events.on('postupdate', each);
      }, [wallX - lead, wallX]);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => window.__jump.done, null, { polling: 'raf', timeout: 20000 });
      await page.keyboard.up('ArrowRight');
      const { over, top } = await page.evaluate(() => window.__jump);
      assert.ok(top < 420, '真的有跳起來 ' + top);
      if (over) return true;
    }
    return false;
  };
  for (const job of ['mechanic', 'appraiser', 'builder']) {
    await page.click('[data-job="' + job + '"]');
    await page.waitForFunction(job => battleScene?.cfg?.jobKey === job && battleScene.quest?.key === 'trunk-upper' && !enteringExplore && !document.getElementById('me-add').disabled, job, { timeout: 40000 });
    await page.click('[data-wall="edit-wall-1"]');
    while (await height() > limit) await page.click('#me-lower');
    while (await height() < limit) await page.click('#me-higher');
    assert.equal(await height(), limit);
    assert.equal(await jumps(), true, job + ' ' + limit);
    await page.click('[data-wall="edit-wall-1"]'); await page.click('#me-higher');
    assert.equal(await jumps(), false, job + ' ' + await height());
  }
});

test('全城每個機關、每個起點：用整面牆跟入口隔開，一定標紅；看不到零件的機關房至少提醒', { timeout: 120000 }, async t => {
  const { page } = await editor(t);
  const out = await page.evaluate(() => {
    const G = 470, bad = [], silent = [], n = { things: 0, spawns: 0, rooms: 0 }, room = (ctx, x) => MapCheck.room({ ...ctx, walls: [{ id: 'edit-wall-1', x, top: 0 }] });
    const between = (ctx, x, list) => { /* 最近的入口跟它中間放得下一道牆的位置 */
      const near = list.map(e => e.x).filter(e => Math.abs(e - x) > 2 * (MapCheck.HALF + MapCheck.HERO)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
      return near === undefined ? null : Math.round((near + x) / 2);
    };
    for (const key of Object.keys(ZONES.rooms)) {
      const d = ZONES.rooms[key]; if (d.arena || !Castle.zoneOf(key)) continue;
      const ctx = MapCheck.context(key), entries = [...ctx.exits, ...ctx.doors, ...ctx.landings]; n.rooms++;
      for (const th of d.things || []) {
        const x = Number.isFinite(th.x) ? th.x : th.x1;
        if (!Number.isFinite(x) || x < 0 || x > ctx.width || MapCheck.DECOR.test(th.type) || (th.base ?? G) < 0) continue;
        const at = between(ctx, x, entries); if (at === null) continue;
        n.things++;
        if (!room(ctx, at).some(i => i.level === 'red')) bad.push(key + ' ' + th.type + ' x=' + x + ' 牆=' + at);
      }
      for (const x of MapCheck.spawns(key)) {
        const at = between(ctx, x, entries.filter(e => e.x !== x)); if (at === null) continue;
        n.spawns++;
        if (!room(ctx, at).some(i => i.level === 'red')) bad.push(key + ' 起點 x=' + x + ' 牆=' + at);
      }
      if (d.solve) for (let x = 60; x < ctx.width - 60; x += 90) if (!room(ctx, x).length) silent.push(key + ' ' + x);
    }
    const levels = Object.fromEntries([['cloud-pier', 400], ['frames-8', 1000], ['reply-4', 1100], ['reply-4', 1350], ['reply-7', 140], ['reply-7', 230]].map(([key, x]) => [key + ' ' + x, room(MapCheck.context(key), x).map(i => i.level + ':' + i.code)]));
    const decor = ['ctl', 'c1stone', 'cut', 'telegraph', 'run-tablet', 'run-note', 'c1-title', 'c1-title-block'].filter(type => MapCheck.DECOR.test(type));
    return { bad, silent, n, levels, decor, pier: MapCheck.spawns('cloud-pier') };
  });
  t.diagnostic(JSON.stringify([out.n, out.levels]));
  assert.deepEqual(out.bad, []); assert.deepEqual(out.silent, []); assert.deepEqual(out.decor, []);
  assert.deepEqual(out.pier, [120, 260], '電腦、手機開始時站的位置');
  assert.ok(out.n.things > 300 && out.n.spawns > 3, JSON.stringify(out.n));
  for (const [where, list] of Object.entries(out.levels)) assert.ok(where.startsWith('frames-8') ? list.length : list.some(l => l.startsWith('red')), where + ' ' + list);
});

/* ---------- 搬石台・缺口：一律用真滑鼠 ---------- */
const screen = (page, x, y) => page.evaluate(([x, y]) => {
  const r = battleScene.game.canvas.getBoundingClientRect(), c = battleScene.cameras.main, s = battleScene.scale;
  return [r.left + (x - c.scrollX) * r.width / s.width, r.top + (y - c.scrollY) * r.height / s.height];
}, [x, y]);
/* 放開滑鼠後面板會自己重進房間：等它進完 */
const settled = async page => {
  await page.waitForFunction(() => !document.getElementById('mapedit').dataset.pending && !document.getElementById('me-again').disabled && battleScene.quest && battleScene.hero?.body && !enteringExplore, null, { timeout: 40000 });
  await frames(page, 8);
};
/* 人站到 x，等鏡頭停下來（拖曳的座標要照停好的鏡頭算） */
async function stand(page, x) {
  await page.evaluate(() => { document.activeElement?.blur(); });
  await page.keyboard.press('ArrowLeft'); /* 看過別處的話，按一下走路鍵，鏡頭才回到人身上 */
  await page.evaluate(x => { battleScene.quest.place(x); }, x);
  await page.waitForFunction(() => {
    const c = battleScene.cameras.main, m = window.__cam ||= { x: -1, y: 0, n: 0 };
    m.n = Math.abs(c.scrollX - m.x) < .25 && Math.abs(c.scrollY - m.y) < .25 ? m.n + 1 : 0; m.x = c.scrollX; m.y = c.scrollY; /* 往上長的房間上下也要停 */
    if (m.n < 8) return false;
    window.__cam = null; return true;
  }, null, { polling: 'raf', timeout: 30000 });
}
async function press(page, from) { await page.mouse.move(...await screen(page, ...from)); await page.mouse.down(); }
const to = async (page, at) => { await page.mouse.move(...await screen(page, ...at), { steps: 6 }); await frames(page, 2); };
async function drag(page, from, end) { await press(page, from); await to(page, end); await page.mouse.up(); await settled(page); }
const geometry = page => page.evaluate(() => {
  const d = ZONES.rooms[battleScene.quest.key];
  return { gaps: (d.gaps || []).map(g => [g.from, g.to]), steps: (d.steps || []).map(p => [p.x1, p.x2, p.top]), live: battleScene.ledges.map(p => [p.x1, p.x2, p.top]), grounds: battleScene.grounds.map(g => [Math.round(g.body.x), Math.round(g.body.right)]) };
});
const hasRow = (rows, row) => rows.some(r => r.join() === row.join());
/* 放到空中讓他掉下來，回傳腳停在哪個高度 */
async function land(page, x, y) {
  await page.evaluate(([x, y]) => { battleScene.invulnUntil = 1e12; battleScene.quest.place(x, y); battleScene.hero.setVelocity(0, 0); }, [x, y]);
  await frames(page, 45);
  return page.evaluate(() => Math.round(battleScene.hero.body.bottom));
}
const moves = async page => (await state(page)).data[await page.evaluate(() => battleScene.quest.key)]?.edits || [];
const status = page => page.textContent('#me-status');

test('搬石台・拉缺口：重進後位置和碰撞一致、捲動後照樣拖得準、方向鍵・刪除・復原・存檔重開', { timeout: 300000 }, async t => {
  const { page, edits } = await editor(t);
  await goRoom(page, 'hall-r4');
  await page.click('#me-dragtoggle');
  await page.waitForSelector('#me-drag-layer', { state: 'visible' });
  await stand(page, 700);

  /* 拖石台：跟著滑鼠即時動、放開才算一步；拖的時候主角不動、不出招 */
  assert.equal(await land(page, 780, 300), 470, '原本 x=780 上面沒有石台');
  await stand(page, 700);
  await press(page, [630, 370]);
  const hero = () => page.evaluate(() => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), battleScene.atkPoseUntil || 0, !!battleScene.cast, battleScene.form]);
  const before = await hero();
  await to(page, [731, 372]);
  for (const key of ['ArrowRight', 'KeyZ', 'Space', 'KeyA']) await page.keyboard.down(key);
  await frames(page, 20);
  for (const key of ['ArrowRight', 'KeyZ', 'Space', 'KeyA']) await page.keyboard.up(key);
  assert.deepEqual(await hero(), before, '拖的時候主角不動不出招');
  assert.deepEqual(await moves(page), [], '還沒放開不算一步');
  assert.match(await page.textContent('#me-drag-layer svg'), /x 660～800/);
  await page.mouse.up(); await settled(page);
  assert.deepEqual(await moves(page), [{ op: 'move', kind: 'step', at: { x1: 560, x2: 700, top: 360 }, to: { x1: 660, x2: 800, top: 360 } }]);
  let g = await geometry(page);
  assert.ok(hasRow(g.steps, [660, 800, 360]) && hasRow(g.live, [660, 800, 360]) && !hasRow(g.live, [560, 700, 360]), JSON.stringify(g));
  assert.match(await page.textContent('#me-tinfo'), /x 660～800　寬 140　高 110/);
  await shot(page, 'drag-selected');
  assert.equal(await land(page, 780, 300), 360, '人站得上搬過去的石台');
  assert.equal(await land(page, 580, 300), 470, '原本的位置空了');

  /* 往上拖：吸到常用高度 250；再拖一次仍只有一項 */
  await stand(page, 700);
  await drag(page, [730, 370], [730, 266]);
  assert.deepEqual((await moves(page)).map(e => [e.at.x1, e.to.x1, e.to.top]), [[560, 660, 250]]);
  assert.equal(await land(page, 780, 180), 250);

  /* 方向鍵 10px（連按只重進一次）、復原、重做 */
  await page.click('#me-tnudge');
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
  await settled(page);
  assert.deepEqual((await moves(page))[0].to, { x1: 680, x2: 820, top: 260 });
  assert.ok(hasRow((await geometry(page)).live, [680, 820, 260]));
  await page.click('#me-undo'); await settled(page);
  assert.deepEqual((await moves(page))[0].to, { x1: 680, x2: 820, top: 250 }, '退掉最後那一下（往下）');
  await page.click('#me-redo'); await settled(page);
  assert.ok(hasRow((await geometry(page)).live, [680, 820, 260]));

  /* 拉寬缺口：地板真的讓開、人掉得下去 */
  await stand(page, 1080);
  await page.evaluate(() => { battleScene.quest.place(1360); });
  await frames(page, 6);
  assert.ok((await geometry(page)).grounds.some(([a, b]) => a <= 1360 && b >= 1360), '原本是地面');
  await stand(page, 1080);
  await press(page, [1318, 500]);
  await to(page, [1402, 500]);
  await shot(page, 'drag-gap');
  await page.mouse.up(); await settled(page);
  assert.deepEqual((await moves(page)).find(e => e.kind === 'gap'), { op: 'move', kind: 'gap', at: { from: 1180, to: 1320 }, to: { from: 1180, to: 1400 } });
  g = await geometry(page);
  assert.ok(hasRow(g.gaps, [1180, 1400]) && !g.grounds.some(([a, b]) => a < 1360 && b > 1360), JSON.stringify(g));
  await page.evaluate(() => { battleScene.quest.run.falls = 0; battleScene.invulnUntil = 1e12; battleScene.quest.place(1360); });
  await page.waitForFunction(() => battleScene.quest.run.falls > 0, null, { timeout: 15000 });

  /* 人站在會變成缺口的地方：重進後站在實地上 */
  await page.evaluate(() => battleScene.quest.place(1440));
  await frames(page, 10);
  await page.click('#me-newstep'); await settled(page); /* 順便測新增石台 */
  await page.click('#me-tdelete'); await settled(page);
  await stand(page, 1440);
  await drag(page, [1398, 500], [1470, 500]);
  const x = await page.evaluate(() => battleScene.hero.x), now = (await geometry(page)).gaps[0];
  assert.ok(now[1] === 1470 && (x < now[0] - 20 || x > now[1] + 20), '人不在缺口上 ' + x + ' ' + now);
  assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.body.bottom) - 470) < 3);
  await page.click('#me-undo'); await settled(page);

  /* 拖空白處移動畫面；捲過去之後拖得一樣準 */
  await stand(page, 700);
  const scroll = () => page.evaluate(() => battleScene.cameras.main.scrollX);
  const s0 = await scroll();
  await press(page, [s0 + 900, 120]); await to(page, [s0 + 200, 120]);
  await frames(page, 3); await page.mouse.up();
  const s1 = await scroll();
  assert.ok(s1 > s0 + 500, '畫面移過去了 ' + [s0, s1]);
  await frames(page, 40);
  assert.ok(Math.abs(await scroll() - s1) < 1, '鏡頭不會自己跳回人身上');
  await drag(page, [1620, 260], [1690, 260]);
  assert.ok((await moves(page)).some(e => e.kind === 'step' && e.at.x1 === 1560 && e.to.x1 === 1630 && e.to.top === 250), JSON.stringify(await moves(page)));
  assert.ok(Math.abs(await scroll() - s1) < 2, '重進後畫面停在原地');

  /* 拖到畫面邊緣：鏡頭跟著捲，搬得到很遠 */
  await stand(page, 700);
  const right = await page.evaluate(() => battleScene.game.canvas.getBoundingClientRect().right);
  await press(page, [420, 260]);
  const [, y] = await screen(page, 420, 260);
  await page.mouse.move(right - 12, y, { steps: 8 });
  const s2 = await scroll();
  await page.waitForFunction(s => battleScene.cameras.main.scrollX > s + 450, s2, { timeout: 20000 });
  await page.mouse.up(); await settled(page);
  const far = (await moves(page)).find(e => e.kind === 'step' && e.at.x1 === 360);
  assert.ok(far.to.x1 > 360 + 850 && far.to.x2 - far.to.x1 === 120 && far.to.top === 250, JSON.stringify(far));
  await page.click('#me-undo'); await settled(page);

  /* 新增缺口：在主角面前 200 以外；Delete 刪掉 */
  await stand(page, 300);
  await page.evaluate(() => { battleScene.face = 1; });
  const count = (await geometry(page)).gaps.length;
  await page.click('#me-newgap'); await settled(page);
  g = await geometry(page);
  assert.equal(g.gaps.length, count + 1);
  const made = g.gaps.at(-1);
  assert.ok(made[0] >= 500 && made[1] - made[0] === 140, made.join());
  await page.click('#me-tnudge'); await page.keyboard.press('Delete'); await settled(page);
  assert.equal((await geometry(page)).gaps.length, count);

  /* 存檔 → 重開還在 */
  const kept = await moves(page);
  await page.click('#me-save');
  await page.waitForFunction(() => /存好了|沒有存成功/.test(document.getElementById('me-status').textContent));
  assert.ok(fs.readFileSync(edits, 'utf8').includes('"hall-r4":{"base":"'));
  await page.reload(); await ready(page); await inRoom(page, 'hall-r4'); await frames(page, 10);
  assert.deepEqual(await moves(page), kept);
  g = await geometry(page);
  assert.ok(hasRow(g.live, [680, 820, 260]) && hasRow(g.gaps, [1180, 1400]), JSON.stringify(g));
  assert.equal(await page.getAttribute('#me-dragtoggle', 'aria-pressed'), 'true', '開關記得上次');
});

test('不能搬的東西點了說原因；檢查紅字點得到那一座；非跑圖房只能補牆', { timeout: 240000 }, async t => {
  const { page } = await editor(t);
  /* 跑圖房原始資料沒有「解開才伸出來」的石台：自己放一座來試（只在這個分頁裡） */
  await page.evaluate(() => { ZONES.rooms['reply-r4'].steps.push({ x1: 700, x2: 860, top: 360, when: 'never-solved' }); });
  await goRoom(page, 'reply-r4');
  await page.click('#me-dragtoggle');
  await stand(page, 700);
  assert.equal(await page.locator('#me-drag-layer rect.locked').count(), 1);
  await press(page, [780, 370]); await to(page, [900, 300]); await page.mouse.up();
  assert.match(await status(page), /這座石台跟機關連在一起，請用「這裡有問題」回報/);
  assert.deepEqual(await moves(page), []);
  await press(page, [810, 448]); await page.mouse.up(); /* 擺錘刀 */
  assert.match(await status(page), /擺錘刀不能在這裡搬/);
  assert.equal(await page.locator('#me-pick').isVisible(), false);
  await goRoom(page, 'hall-r3'); /* 崩落台在缺口裡 */
  await stand(page, 850);
  await press(page, [855, 476]); await page.mouse.up();
  assert.match(await status(page), /崩落石台不能在這裡搬/);
  assert.deepEqual(await moves(page), []);

  /* 紅字：把石台拖到跳不上去的高度 */
  await goRoom(page, 'hall-r4');
  await stand(page, 700);
  assert.equal(await page.locator('#me-issues li.red').count(), 0);
  /* 搬到中間：旁邊沒有石台可以墊腳 */
  await drag(page, [630, 370], [970, 180]);
  const reds = await page.locator('#me-issues li.red').allTextContents();
  assert.ok(reds.some(r => /跳不上去.*x=970/.test(r)), reds.join('｜'));
  await press(page, [1000, 80]); await page.mouse.up(); /* 先點空白取消選取 */
  assert.equal(await page.locator('#me-pick').isVisible(), false);
  await page.locator('#me-issues li.red').first().click();
  assert.match(await page.textContent('#me-tinfo'), /x 900～1040　寬 140　高 300/);
  await frames(page, 10);
  await shot(page, 'drag-red');
  await page.click('#me-undo'); await settled(page);
  assert.equal(await page.locator('#me-issues li.red').count(), 0);

  /* 解謎房：沒有搬石台的開關，寫一句這間只能補牆；遊戲照常點得到 */
  await goRoom(page, 'court');
  assert.equal(await page.locator('#me-dragtoggle').isVisible(), false);
  assert.match(await page.textContent('#me-dragnote'), /這間只能補牆/);
  assert.equal(await page.locator('#me-drag-layer').isVisible(), false);
});

/* ---------- 往上長的房間（城牆外壁）與「回到原樣」 ---------- */
const scrolls = page => page.evaluate(() => [Math.round(battleScene.cameras.main.scrollX), Math.round(battleScene.cameras.main.scrollY)]);
/* 按住空白處往下（dy>0）或往上拖：畫面跟著移。先找一個游標是「抓空白」的點，免得抓到石台變成搬石台 */
async function pan(page, dy) {
  const r = await page.evaluate(() => { const r = battleScene.game.canvas.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const y = r[1] + r[3] * (dy > 0 ? .12 : .8);
  let x;
  for (const f of [.42, .3, .55, .2, .68, .1, .8]) {
    await page.mouse.move(r[0] + r[2] * f, y);
    if (await page.evaluate(() => document.getElementById('me-drag-layer').style.cursor === 'grab')) { x = r[0] + r[2] * f; break; }
  }
  assert.ok(x, '找不到可以拖的空白處');
  await page.mouse.down();
  await page.mouse.move(x, y + r[3] * dy, { steps: 8 });
  await frames(page, 3); await page.mouse.up(); await frames(page, 3);
}
/* 畫面上的標示文字整個在遊戲畫面裡 */
const labelInside = page => page.evaluate(() => {
  const c = battleScene.game.canvas.getBoundingClientRect(), t = [...document.querySelectorAll('#me-drag-layer text')];
  return t.length > 0 && t.every(e => { const r = e.getBoundingClientRect(); return r.top >= c.top - 2 && r.bottom <= c.bottom + 2 && r.left >= c.left - 2 && r.right <= c.right + 2; });
});
const sees = (page, x, y) => page.evaluate(([x, y]) => { const v = battleScene.cameras.main.worldView; return x > v.x && x < v.right && y > v.y && y < v.bottom; }, [x, y]);
const redTexts = page => page.locator('#me-issues li.red').allTextContents();

test('城牆外壁：畫面上下移得到、頂層石台拖・上移・存檔重開還在、點檢查帶過去、新石台看得到', { timeout: 400000 }, async t => {
  const { page, edits } = await editor(t);
  await goRoom(page, 'outerwall');
  await page.click('#me-dragtoggle');
  await page.waitForSelector('#me-drag-layer', { state: 'visible' });
  await stand(page, 2700);
  assert.equal((await scrolls(page))[1], 0, '在地面');

  /* 拖空白處往上看，最多到房頂 */
  for (let i = 0; i < 3; i++) await pan(page, .75);
  assert.equal((await scrolls(page))[1], -560, '鏡頭上界是 −rise');
  await shot(page, 'wall-top-before');

  /* 頂層石台往上拖 40：不會掉回 10，畫面停在原地 */
  const view = await scrolls(page);
  await drag(page, [2520, -222], [2520, -262]);
  assert.deepEqual((await moves(page))[0], { op: 'move', kind: 'step', at: { x1: 2440, x2: 2600, top: -230 }, to: { x1: 2440, x2: 2600, top: -270 } });
  let g = await geometry(page);
  assert.ok(hasRow(g.live, [2440, 2600, -270]) && !hasRow(g.live, [2440, 2600, -230]), JSON.stringify(g));
  const after = await scrolls(page);
  assert.ok(Math.abs(after[0] - view[0]) < 3 && Math.abs(after[1] - view[1]) < 3, '重進後畫面停在原地 ' + [view, after]);
  assert.ok(await labelInside(page), '標示文字在畫面裡');

  /* ▲ 上移兩下、方向鍵一下 */
  await page.click('#me-tup'); await page.click('#me-tup'); await settled(page);
  await page.click('#me-tnudge'); await page.keyboard.press('ArrowUp'); await settled(page);
  assert.equal((await moves(page))[0].to.top, -300);
  assert.match(await page.textContent('#me-tinfo'), /高 770/);
  assert.equal(await land(page, 2520, -380), -300, '人站得上搬高的石台');
  /* 抬高 70 之後從下面那一階要二段跳：城門還拿不到，標紅 */
  const lifted = await redTexts(page);
  assert.ok(lifted.some(r => /要有二段跳.*還拿不到二段跳.*x=2520/.test(r)), lifted.join('｜'));
  await stand(page, 2700);
  for (let i = 0; i < 3; i++) await pan(page, .75);
  await press(page, [2520, -292]); await page.mouse.up(); await frames(page, 4);
  await shot(page, 'wall-top-moved');

  /* 存檔 → 重開還在 */
  await page.click('#me-save');
  await page.waitForFunction(() => /存好了|沒有存成功/.test(document.getElementById('me-status').textContent));
  assert.match(await status(page), /存好了/);
  assert.ok(fs.readFileSync(edits, 'utf8').includes('"top":-300'));
  await page.reload(); await ready(page); await inRoom(page, 'outerwall'); await frames(page, 10);
  g = await geometry(page);
  assert.ok(hasRow(g.live, [2440, 2600, -300]), JSON.stringify(g));
  await stand(page, 2700);
  for (let i = 0; i < 3; i++) await pan(page, .75);
  await shot(page, 'wall-top-reloaded');

  /* 拖到畫面上緣：鏡頭跟著往上捲 */
  await stand(page, 700);
  assert.equal((await scrolls(page))[1], 0);
  await press(page, [700, 362]);
  const c = await page.evaluate(() => { const r = battleScene.game.canvas.getBoundingClientRect(); return [r.left, r.top]; });
  const [px] = await screen(page, 700, 362);
  await page.mouse.move(px, c[1] + 12, { steps: 8 });
  await page.waitForFunction(() => battleScene.cameras.main.scrollY < -250, null, { timeout: 30000 });
  await page.mouse.up(); await settled(page);
  const far = (await moves(page)).find(e => e.at?.x1 === 640);
  assert.ok(far && far.to.top < -100 && far.to.x1 === 640, JSON.stringify(far));
  await page.click('#me-undo'); await settled(page);

  /* 刪掉最上層左邊那一整條：上面的怪浮在半空是紅的；從地面點那一行，畫面帶過去 */
  await stand(page, 2700);
  for (let i = 0; i < 3; i++) await pan(page, .75);
  await stand(page, 900);
  for (let i = 0; i < 3; i++) await pan(page, .75);
  await press(page, [700, -222]); await page.mouse.up(); await settled(page);
  await page.click('#me-tdelete'); await settled(page);
  const reds = await redTexts(page);
  assert.ok(reds.some(r => /腳下沒有石台.*x=900/.test(r)), reds.join('｜'));
  await stand(page, 2700);
  assert.equal((await scrolls(page))[1], 0);
  await page.locator('#me-issues li.red', { hasText: 'x=900' }).first().click();
  await frames(page, 6);
  assert.ok(await sees(page, 900, -250), '畫面帶到那裡 ' + await scrolls(page));
  await shot(page, 'wall-float-red');
  await page.click('#me-undo'); await settled(page);
  assert.deepEqual(await redTexts(page), lifted);

  /* 站在頂層按「＋石台」：出現在人附近、看得到，不會跑到下面 */
  await stand(page, 2700);
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.quest.place(2000, -230); battleScene.face = -1; });
  await page.waitForFunction(() => battleScene.cameras.main.scrollY < -300 && battleScene.hero.body.blocked.down, null, { timeout: 30000 });
  const count = (await geometry(page)).steps.length;
  await page.click('#me-newstep'); await settled(page);
  const made = (await geometry(page)).steps.at(-1);
  assert.equal((await geometry(page)).steps.length, count + 1);
  assert.equal(made[2], -340, made.join());
  await frames(page, 20);
  assert.ok(await sees(page, (made[0] + made[1]) / 2, made[2]) && await labelInside(page), '新石台看得到 ' + [made, await scrolls(page)]);
  await shot(page, 'wall-new-step');
  await page.click('#me-undo'); await settled(page);

  /* 整面牆砌到房頂：上面不是空氣牆，搬兩下不會當掉 */
  await stand(page, 2000);
  await page.click('#me-add');
  await frames(page, 4);
  await page.click('#me-right'); await page.click('#me-right'); await frames(page, 4);
  assert.equal(await page.evaluate(() => battleScene.quest.walls.filter(w => w.edit).map(w => Math.round(-w.art.top))).then(a => a.join()), String(474 + 560));
  for (let i = 0; i < 3; i++) await pan(page, .75);
  await shot(page, 'wall-full');
  await page.click('#me-undo'); await page.click('#me-undo'); await page.click('#me-undo'); await frames(page, 4);

  /* 其他房間照舊只左右 */
  await goRoom(page, 'hall-r4');
  await stand(page, 700);
  const flat = await scrolls(page);
  await pan(page, .6);
  assert.equal((await scrolls(page))[1], flat[1]);
});

test('回到原樣：逐項還原、整間還原（先問、可復原）、沒套上的清得掉；讀不懂的草稿留著並講清楚', { timeout: 300000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'hall-r4');
  await page.click('#me-dragtoggle');
  assert.equal(await page.locator('#me-changed').isVisible(), false);
  const original = await geometry(page);
  await stand(page, 700);
  await drag(page, [630, 370], [730, 370]);
  await page.click('#me-add'); await frames(page, 4);
  assert.match(await page.textContent('#me-changed-title'), /改了 2 項/);
  assert.match(await page.textContent('#me-changes'), /搬動石台　x 560～700 高 110 → x 660～800 高 110/);
  assert.match(await page.textContent('#me-changes'), /補牆　x=/);
  await shot(page, 'revert-list');

  /* 一項一項 */
  await page.click('[data-revert="0"]'); await settled(page);
  assert.deepEqual((await moves(page)).map(e => e.kind), ['wall']);
  assert.ok(hasRow((await geometry(page)).live, [560, 700, 360]));
  await page.click('#me-undo'); await settled(page);
  assert.equal((await moves(page)).length, 2);

  /* 整間：按取消不動，按確定才拿掉，可以復原 */
  page.refuse = /回到原本的樣子/;
  await page.click('#me-reset'); await frames(page, 4);
  assert.equal((await moves(page)).length, 2);
  page.refuse = null;
  await page.click('#me-reset'); await settled(page);
  assert.ok(page.asked.some(m => /2 項修改全部拿掉/.test(m)), page.asked.join());
  assert.deepEqual(await moves(page), []);
  assert.deepEqual((await geometry(page)).live, original.live);
  await page.click('#me-undo'); await settled(page);
  assert.equal((await moves(page)).length, 2);
  await page.click('#me-reset'); await settled(page);

  /* 有一項沒套上（原本那座石台已經不在）：清單講得出來、清得掉 */
  const plant = draft => page.evaluate(draft => {
    const saved = MapEdits.serialize(MAP_EDITS), data = typeof draft === 'string' ? draft : JSON.stringify({ 'hall-r4': { base: '00000000', edits: draft } });
    window.__real.setItem('mapedit-draft:' + MAPEDIT_BOOT.id, JSON.stringify({ saved, data }));
  }, draft);
  const reopen = async () => { await page.reload(); await page.waitForFunction(() => /接回|再看|補牆/.test(document.getElementById('me-status')?.textContent || '') && battleScene?.quest?.key && !enteringExplore, null, { timeout: 90000 }); await inRoom(page, 'hall-r4'); await frames(page, 10); };
  await plant([{ op: 'delete', kind: 'step', at: { x1: 10, x2: 90, top: 100 } }]);
  await reopen();
  assert.match(await page.textContent('#me-changes'), /沒套上/);
  await page.locator('#me-issues button', { hasText: '清掉這項' }).click(); await frames(page, 6);
  assert.deepEqual(await moves(page), []);
  assert.ok(!(await page.textContent('#me-issues')).includes('沒套上'));
  await page.evaluate(() => window.__real.removeItem('mapedit-draft:' + MAPEDIT_BOOT.id));

  /* 讀不懂的草稿：不默默不見，之後再改東西也蓋不掉；按取消不丟 */
  assert.equal(await page.locator('#me-kept').isVisible(), false);
  await plant('{"hall-r4":{"base":"00000000","edits":[{"op":"add","kind":"step","to":{"x1":1,"x2":2,"top":-9999}}]}}');
  await reopen();
  assert.match(await page.textContent('#me-kept'), /接不回來.*數值不對.*沒有刪掉/);
  await shot(page, 'draft-kept');
  await page.click('#me-add'); await frames(page, 4);
  await page.click('#me-undo'); await frames(page, 4);
  const kept = () => page.evaluate(() => window.__real.getItem('mapedit-draft:' + MAPEDIT_BOOT.id + ':kept'));
  assert.ok((await kept())?.includes('-9999'));
  page.refuse = /丟掉/;
  await page.click('#me-drop-kept');
  assert.ok((await kept())?.includes('-9999'));
  page.refuse = null;
  await page.click('#me-drop-kept');
  assert.equal(await kept(), null);
  assert.equal(await page.locator('#me-kept').isVisible(), false);
});
