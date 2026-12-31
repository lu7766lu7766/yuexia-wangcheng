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
    for (const key of Object.keys(MAP_EDITS)) if (ZONES.rooms[key]) issues.push(...MapCheck.room(MapCheck.context(key)));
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
    return { red: issues.filter(i => i.level === 'red'), report: MapEdits.report, empty, mirrored, castle: Castle.check() };
  });
  assert.deepEqual(out.red, [], 'repo 的 map-edits.js 有紅色問題就不能上線');
  assert.equal(out.empty, true);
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
