/* v91 甲包：線索不帶錯路（金色只給有效的動作、零件可以拿）＋右上角的「重置這間的機關」（v95：場景裡的歸位鈴全部拿掉，重來只走這一顆鍵）。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const pilot = require('./helpers/pilot.js');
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
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; });
  await pilot(page);
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
const idle = page => page.waitForFunction(() => { const q = battleScene?.quest; return !!q && !q.puzzle?.host.running && q.phase !== 'scene' && !q.locked && !q.busy; }, null, { timeout: 20000 });
async function walk(page, x) {
  for (let i = 0; i < 6; i++) {
    if (Math.abs(await page.evaluate(() => battleScene.hero.x) - x) < 30) return;
    await page.evaluate(to => P.walk(to), x); /* 放鍵在頁面裡做：電腦忙時從 Node 放鍵會晚到，走過頭 */
  }
  assert.fail('走不到 x=' + x);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
/* 走到一個東西前，確認選到的就是它，再按上 */
async function press(page, id) {
  await idle(page);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
}
async function lever(page, id) {
  await idle(page);
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  await press(page, id);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state !== before, null, { timeout: 5000 });
  await idle(page);
}
async function climb(page) {
  await walk(page, await page.evaluate(() => PuzzleBelts.rooms[battleScene.quest.puzzle.host.state.room].parts.stair));
  await page.keyboard.down('Space'); await page.waitForTimeout(420); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom < 400
    && battleScene.quest.puzzle.host.state.position === 'upper', null, { timeout: 8000 });
}
async function drop(page) {
  const x1 = await page.evaluate(() => PuzzleBelts.rooms[battleScene.quest.puzzle.host.state.room].platforms[1].x1);
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(x => battleScene.hero.x < x - 40, x1, { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.quest.puzzle.host.state.position === 'floor', null, { timeout: 8000 });
}
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const mark = (page, id) => page.evaluate(i => battleScene.quest.thing(i).mark(), id);
const said = page => page.evaluate(() => document.getElementById('tutorialMsg').textContent);
const state = page => page.evaluate(() => battleScene.quest.puzzle.host.state);
/* 按右上角的重置，確認框按「重置」 */
async function reset(page) {
  await idle(page);
  await page.evaluate(() => { battleScene.quest.old = true; });
  await page.click('#btnReset');
  await page.waitForSelector('#questUi .is-reset');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock); /* 卡片剛跳出來的那一下不收按鍵 */
  await page.click('#questUi .q-foot button.primary');
  await page.waitForFunction(() => battleScene.quest && !battleScene.quest.old && !QuestUi.open, null, { timeout: 10000 });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && !battleScene.quest.busy, null, { timeout: 10000 });
}

async function sortFive(t, options, tag) {
  const page = await open(t, options);
  await go(page, 'sort-5');
  assert.equal(await mark(page, 'parts-pile'), 'new', '機器壞著，零件堆是金色');
  /* 紅信放出去：對方的機器壞了，信停住 */
  await lever(page, 'release:feed');
  assert.equal((await state(page)).letter.at, 'red');
  assert.equal((await state(page)).settings.machine, false);
  await lever(page, 'flip:B');
  assert.equal(await mark(page, 'release:red'), 'seen', '缺零件的放行把手是暗的');
  assert.equal(await mark(page, 'parts-pile'), 'new');
  await press(page, 'release:red');
  await page.waitForFunction(() => /少一個零件/.test(document.getElementById('tutorialMsg').textContent), null, { timeout: 5000 });
  await idle(page);
  await shot(page, tag + '-sort5-紅信停住');
  /* 空手上樓按隔牆口：會說缺零件 */
  await climb(page);
  assert.equal(await mark(page, 'sendParts'), 'seen', '空手時隔牆口是暗的');
  await press(page, 'sendParts');
  await page.waitForFunction(() => /缺一個零件/.test(document.getElementById('tutorialMsg').textContent), null, { timeout: 5000 });
  assert.equal((await state(page)).settings.machine, false, '空手按不出零件');
  await drop(page);
  /* 拿零件 → 上樓 → 送出去 */
  await press(page, 'parts-pile');
  await page.waitForFunction(() => battleScene.quest.puzzle.view.holding(), null, { timeout: 5000 });
  await shot(page, tag + '-sort5-拿著零件');
  await climb(page);
  assert.equal(await mark(page, 'sendParts'), 'new', '拿著零件，隔牆口是金色');
  await lever(page, 'sendParts');
  assert.equal((await state(page)).settings.machine, true);
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.view.holding()), false);
  assert.match(await said(page), /機器修好了/);
  await shot(page, tag + '-sort5-零件送出');
  await drop(page);
  assert.equal(await mark(page, 'parts-pile'), 'seen');
  assert.equal(await mark(page, 'release:red'), 'new', '修好了，可以放行');
  await lever(page, 'release:red');
  assert.equal((await state(page)).delivered, 2);
  assert.match(await said(page), /已送達/);
  return page;
}
test('v91 sort-5：紅信停住→零件堆亮金→拿零件→上樓送→放行（桌機）', { timeout: 600000 }, async t => { await sortFive(t, {}, 'desk'); });
test('v91 sort-5：同一段在手機橫放也走得完', { timeout: 600000 }, async t => { await sortFive(t, { viewport: { width: 844, height: 390 }, touch: true }, 'phone'); });

test('v91 拿著零件時重置、離房：零件放回原位；重複拉沒用的把手不讓提示計時歸零', { timeout: 600000 }, async t => {
  const page = await open(t);
  await go(page, 'sort-5');
  await press(page, 'parts-pile');
  await page.waitForFunction(() => battleScene.quest.puzzle.view.holding(), null, { timeout: 5000 });
  await reset(page);
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.view.holding()), false);
  await press(page, 'parts-pile');
  await go(page, 'sort-4'); await go(page, 'sort-5');
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.view.holding()), false, '離房就放回去');
  /* 同一支轉向把手來回扳：看過的盤面不歸零 */
  for (let i = 0; i < 6; i++) await lever(page, 'flip:A');
  await page.evaluate(() => { battleScene.quest.idle = 40000; });
  for (let i = 0; i < 3; i++) await lever(page, 'flip:A');
  assert.ok(await page.evaluate(() => battleScene.quest.idle) >= 40000, '提示計時不能歸零');
});

test('v91 sort-7、sort-8：零件堆和待修架各自按得到', { timeout: 600000 }, async t => {
  const page = await open(t);
  for (const key of ['sort-7', 'sort-8']) {
    await go(page, key);
    const things = await page.evaluate(() => battleScene.quest.things.filter(o => o.type === 'sort-parts' || o.type === 'sort-fit').map(o => ({ id: o.id, x: o.x })));
    assert.equal(things.length, 2);
    assert.ok(Math.abs(things[0].x - things[1].x) >= 110, key + ' 兩個站位要分得開 ' + JSON.stringify(things));
    for (const o of things) {
      assert.ok(o.x >= 250, key + ' 手機站位');
      await walk(page, o.x);
      assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), o.id, key + ' ' + o.id);
    }
    await walk(page, things.find(o => o.id === 'parts-pile').x);
    await shot(page, 'desk-' + key + '-零件堆');
  }
});

/* 每一間解謎房：換個混亂的盤面，按重置要回到最初；旗標、寶箱、鑰匙、血魔不動 */
const rooms = page => page.evaluate(() => Object.entries(ZONES.rooms).filter(([, d]) => d.solve && !d.arena && !d.noReset).map(([k]) => k));
/* 在頁面裡把目前這一房弄亂：有存檔的盤面照規則走幾步寫回紀錄，回傳 true 代表要重進房（等於讀檔） */
function scramble() {
  const q = battleScene.quest, key = q.key, w = zoneWorld(q.zoneId);
  if (q.puzzle) {
    const d = q.data.things.find(o => o.type === 'puzzle'), logic = d.logic(), flags = d.flags?.(q) || {};
    const start = logic.start(d.board, flags);
    /* 找一個「人在哪裡」以外真的變了的盤面 */
    const look = s => { const o = { ...logic.save(s) }; for (const k of ['ws', 'fh', 'position', 'p', 'z']) delete o[k]; return JSON.stringify(o); };
    const queue = [start], seen = new Set([JSON.stringify(logic.save(start))]);
    let found = null;
    for (let i = 0; i < queue.length && !found && i < 3000; i++) {
      for (const a of logic.actions(queue[i])) {
        const n = logic.apply(queue[i], a), k = JSON.stringify(logic.save(n));
        if (seen.has(k) || logic.solved(n)) continue;
        seen.add(k); queue.push(n);
        if (look(n) !== look(start) && i >= 3) { found = n; break; }
      }
    }
    found ||= queue.find(s => look(s) !== look(start));
    if (!found) return 'none';
    q.puzzle.host.place = () => {}; /* 這間還開著：站位同步會把剛改的盤面蓋回去 */
    w.puzzle = { ...w.puzzle, [key]: logic.save(found) }; save();
    return 'reload';
  }
  /* 第 1 章三區：照規則走到「手上沒東西、擺法不一樣」的盤面，照各區的存檔格式寫回去 */
  const area = /^(stack|frames|giant)-/.exec(key)?.[1];
  if (area) {
    const part = q.things.find(o => o.type === (area === 'frames' ? 'fr-board' : 'giant-core'));
    const logic = { stack: PuzzleStack, frames: PuzzleFrames, giant: PuzzleGiant }[area];
    const id = area === 'stack' ? key.slice(6) : area === 'frames' ? part.board.room : part.L.board;
    const layout = s => JSON.stringify([Object.entries(s.at).sort(), Object.keys(s.on).filter(k => s.on[k]).sort()]);
    const start = logic.start(id), queue = [start], seen = new Set([layout(start) + '|']);
    let st = null;
    for (let i = 0; i < queue.length && !st && i < 4000; i++) {
      for (const a of logic.actions(queue[i])) {
        const n = logic.apply(queue[i], a), k = layout(n) + '|' + (n.hold || '') + '|' + n.island;
        if (n === queue[i] || seen.has(k) || logic.solved?.(n)) continue;
        seen.add(k); queue.push(n);
        if (!n.hold && layout(n) !== layout(start)) { st = n; break; }
      }
    }
    if (!st) return 'none';
    const at = Object.entries(st.at).map(([i, l]) => i + ':' + l), on = Object.keys(st.on).filter(k => st.on[k]);
    w.puzzle = { ...w.puzzle, [key]: area === 'stack' ? { at, on, seen: [] }
      : area === 'frames' ? { v: st.v, island: st.island, at, on, hung: Object.keys(st.seen.hung) }
      : { v: 1, room: st.room, island: st.island, at, on } };
    save();
    return 'reload';
  }
  /* 城門區：直接動機關 */
  let moved = 0;
  for (const o of q.things) {
    if (o.type === 'mirror') { o.index = (o.index + 1) % o.def.states.length; o.show(); moved++; }
    else if (o.type === 'pool') { o.set(!o.full, true); moved++; }
    else if (o.type === 'crate') { o.slot = (o.slot + 1) % o.def.slots.length; moved++; }
    else if (o.type === 'boards') { o.broken = true; moved++; }
    else if (o.type === 'lift' && o.locked === null && !o.def.cycle) { o.start(30); moved++; }
    else if (o.type === 'span') { o.extend(30); moved++; }
    else if (o.type === 'bird-mail') { const posts = q.things.filter(p => p.type === 'bird-post'); if (posts.length > 1) { o.receive(posts[0].id, posts[0].def.x, 300, 'white'); moved++; } } /* 收到一封、還差一封；只有一座鳥架的收到就解開了，沒有半途 */
  }
  return moved ? 'live' : 'none';
}
const snapshot = () => {
  const q = battleScene.quest, w = zoneWorld(q.zoneId), s = battleScene;
  return JSON.stringify({ solved: w.solved, chests: w.chests, keys: w.keys, short: w.short, hp: s.hp, mana: s.mana });
};
const layoutNow = () => {
  const q = battleScene.quest;
  const boardPart = q.things.find(o => o.type === 'fr-board' || o.type === 'giant-core');
  if (q.puzzle) { const o = { ...q.puzzle.host.logic.save(q.puzzle.host.state) }; for (const k of ['ws', 'fh', 'position', 'p', 'z']) delete o[k]; return JSON.stringify(o); }
  if (boardPart) { const st = (boardPart.board || boardPart).state; return JSON.stringify([Object.entries(st.at).sort(), Object.keys(st.on).filter(k => st.on[k]).sort()]); }
  if (q.stack) return JSON.stringify([Object.entries(q.stack.state.at).sort(), Object.keys(q.stack.state.on).sort()]);
  return JSON.stringify(q.things.map(o => [o.id, o.index, o.full, o.slot, o.broken, o.on, o.target, o.type === 'bird-mail' && q.things.filter(p => p.type === 'bird-post').map(p => [o.slotLit(p.id), o.stepOut(p.id)])]));
};

/* 重置之後盤面照邏輯模組還解得出來；城門那幾房沒有邏輯模組，靠「跟剛進房一樣」把關（各區自己的正解走法另有測試） */
const solvable = () => {
  const q = battleScene.quest, area = /^(stack|frames|giant)-/.exec(q.key)?.[1];
  let logic, from, goal;
  if (q.puzzle) {
    const d = q.data.things.find(o => o.type === 'puzzle');
    return !!ZonePuzzle.solve(q.puzzle.host.logic, d.board, q.puzzle.host.state, d.flags?.(q) || {});
  }
  if (!area) return null;
  if (area === 'stack') { logic = PuzzleStack; from = q.stack.state; const room = PuzzleStack.rooms[q.key.slice(6)]; goal = s => room.unlocked(s); }
  else { const part = q.things.find(o => o.type === (area === 'frames' ? 'fr-board' : 'giant-core')); logic = area === 'frames' ? PuzzleFrames : PuzzleGiant; from = (part.board || part).state; goal = s => logic.solved(s); }
  const key = s => JSON.stringify([Object.entries(s.at).sort(), Object.keys(s.on).filter(k => s.on[k]).sort(), s.hold, s.island, s.seen]);
  const queue = [from], seen = new Set([key(from)]);
  for (let i = 0; i < queue.length && i < 60000; i++) {
    if (goal(queue[i])) return true;
    for (const a of logic.actions(queue[i])) {
      const n = logic.apply(queue[i], a), k = key(n);
      if (!seen.has(k)) { seen.add(k); queue.push(n); }
    }
  }
  return false;
};

test('v91 每一間解謎房都有重置：弄亂（含讀檔）後按下去回到最初，其他進度不動', { timeout: 1200000 }, async t => {
  const page = await open(t), list = await rooms(page), untouched = [], done = [];
  assert.ok(list.length >= 50, '解謎房數 ' + list.length);
  for (const key of list) {
    await go(page, key);
    await idle(page);
    assert.equal(await page.isVisible('#btnReset'), true, key + ' 要有重置鍵');
    assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), false, key + ' 剛進房不算動過');
    const before = await page.evaluate(snapshot), initial = await page.evaluate(layoutNow);
    const how = await page.evaluate(scramble);
    if (how === 'none') { untouched.push(key); continue; }
    if (how === 'reload') { await go(page, key); await idle(page); }
    assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), true, key + ' 弄亂了要看得出來');
    await reset(page);
    assert.equal(await page.evaluate(layoutNow), initial, key + ' 沒回到最初');
    assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), false, key);
    assert.equal(await page.evaluate(snapshot), before, key + ' 其他進度被動到');
    assert.notEqual(await page.evaluate(solvable), false, key + ' 重置後解不開');
    done.push(key);
  }
  console.log('重置過 ' + done.length + ' 房；本身沒有可弄亂盤面的：' + untouched.join('、'));
  assert.ok(untouched.length <= 3, untouched.join());
});

test('v91 畫廊：要取下門上的牌或畫時，提示指向旁邊的取物鉤', { timeout: 600000 }, async t => {
  const page = await open(t);
  let checked = 0;
  for (const key of ['frames-2', 'frames-3', 'frames-4', 'frames-5', 'frames-7', 'frames-8']) {
    await go(page, key);
    /* 照最短解走到第一個「從門上取下」之前，寫成存檔再進房 */
    const found = await page.evaluate(() => {
      const q = battleScene.quest, id = q.things.find(o => o.type === 'fr-board').board.room, def = PuzzleFrames.rooms[id];
      let st = PuzzleFrames.start(id);
      for (const a of ZonePuzzle.solve(PuzzleFrames, id, st) || []) {
        const h = a.type === 'pick' && def.slotById[st.at[a.id]];
        if (h && (h.kind === 'door' || h.doorTo) && !st.hold) {
          const w = zoneWorld(q.zoneId);
          w.puzzle = { ...w.puzzle, [q.key]: { v: st.v, island: st.island, at: Object.entries(st.at).map(([i, l]) => i + ':' + l), on: Object.keys(st.on), hung: Object.keys(st.seen.hung) } }; save();
          return { slot: h.x, item: a.id };
        }
        st = PuzzleFrames.apply(st, a);
      }
      return null;
    });
    if (!found) continue;
    await go(page, key);
    const got = await page.evaluate(() => { const b = battleScene.quest.things.find(o => o.type === 'fr-board').board; return { next: b.next(), x: b.point()[0], ox: b.ox }; });
    assert.equal(got.next.id, found.item, key);
    assert.equal(got.x, found.slot + got.ox + 64, key + ' 要指向取物鉤');
    checked++;
  }
  assert.ok(checked > 0, '至少一間有「從門上取下」的步驟');
  console.log('取物鉤指向檢查 ' + checked + ' 房');
});

test('v91 重置鍵：沒動過只說一句；鍵盤 Tab／Enter／Esc 可用；戰鬥中不能按；解開後收起', { timeout: 600000 }, async t => {
  const page = await open(t);
  assert.equal(await page.isVisible('#btnReset'), false, '沒有機關的房不出現');
  await go(page, 'sort-2');
  await page.click('#btnReset');
  assert.match(await said(page), /機關還在一開始的位置/);
  assert.equal(await page.evaluate(() => QuestUi.open), false);
  await idle(page);
  await lever(page, await page.evaluate(() => battleScene.quest.things.find(o => /^flip:/.test(o.id)).id));
  const moved = await state(page);
  await page.focus('#btnReset'); await page.keyboard.press('Enter');
  await page.waitForSelector('#questUi .is-reset');
  assert.match(await page.textContent('#questUi .is-reset'), /重置這間的機關？/);
  await shot(page, 'desk-重置確認框');
  await page.waitForTimeout(450);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !QuestUi.open);
  assert.equal(await page.evaluate(() => document.getElementById('pausePanel').classList.contains('hidden')), true, 'Esc 只收掉確認框');
  assert.deepEqual(await state(page), moved, '取消不動盤面');
  /* 戰鬥中：怪還在就按不了 */
  await page.evaluate(() => { FOES.off = false; battleScene.spawnMobs([[900, 'skeleton']]); FOES.off = true; });
  await page.waitForFunction(() => document.getElementById('btnReset').classList.contains('is-off'));
  await page.click('#btnReset', { force: true }); /* 暗著還是按得到，會說原因 */
  assert.match(await said(page), /先打退怪物/);
  assert.equal(await page.evaluate(() => QuestUi.open), false);
  await page.evaluate(() => { for (const m of battleScene.mobs.getChildren().slice()) m.destroy(); });
  await page.waitForFunction(() => !document.getElementById('btnReset').classList.contains('is-off'));
  /* 鍵盤走完整套 */
  await page.evaluate(() => { battleScene.quest.old = true; });
  await page.focus('#btnReset'); await page.keyboard.press('Enter');
  await page.waitForSelector('#questUi .is-reset');
  await page.waitForTimeout(450);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !battleScene.quest.old && !QuestUi.open, null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), false);
  await page.evaluate(() => battleScene.quest.solve('sort-2'));
  await page.waitForFunction(() => document.getElementById('btnReset').hidden);
});

test('v95 全城沒有歸位鈴；有盤面的解謎房右上角都有重置鍵', { timeout: 900000 }, async t => {
  const page = await open(t);
  /* 資料表：沒有任何鈴型的重置零件，寫給玩家看的字也不再提歸位鈴／重置鈴 */
  const data = await page.evaluate(() => {
    const bad = [], seen = new Set();
    const read = (v, where) => {
      if (typeof v === 'string') { if (/歸位鈴|重置鈴/.test(v)) bad.push(where + '：' + v); }
      else if (v && typeof v === 'object' && !seen.has(v) && !(v instanceof Node) && !v.scene) { seen.add(v); for (const k in v) read(v[k], where + '.' + k); }
    };
    for (const [key, d] of Object.entries(ZONES.rooms)) {
      read(d, key);
      for (const o of d.things || []) if (['reset', 'c1bell', 'giant-reset'].includes(o.type) || o.act === 'reset') bad.push(key + ' 還放著 ' + o.type + ' ' + o.id);
    }
    return { bad, rooms: Object.keys(ZONES.rooms).filter(k => !ZONES.rooms[k].arena) };
  });
  assert.deepEqual(data.bad, []);
  assert.ok(data.rooms.length >= 100, '房間數 ' + data.rooms.length);
  /* 實際進每一間房看畫面：沒有名牌、沒有鈴圖、沒有只能按上的重置機關 */
  const bad = [], puzzles = [];
  for (const key of data.rooms) {
    await go(page, key);
    const r = await page.evaluate(() => {
      const q = battleScene.quest, out = [];
      const walk = list => { for (const o of list) {
        if (o.type === 'Container') walk(o.list);
        else if (o.type === 'Text' && /歸位鈴|重置鈴/.test(o.text)) out.push('文字 ' + o.text);
        else if (/reset-bell/.test(o.texture?.key || '')) out.push('鈴圖 ' + o.texture.key);
      } };
      walk(battleScene.children.list);
      for (const o of q.things) {
        if (/^(reset|c1bell|giant-reset)$/.test(o.type) || /^reset/.test(o.id || '') || o.def?.act === 'reset') out.push('零件 ' + o.type + ' ' + o.id);
        const text = o.type === 'fr-board' ? null : o.def?.label;
        if (/歸位鈴|重置鈴/.test(text || '')) out.push('名牌 ' + text);
      }
      for (const h of q.data.hints || []) if (/歸位鈴|重置鈴/.test(q.hintText(h) || '')) out.push('提示 ' + q.hintText(h));
      const open = !!q.data.solve && !q.data.arena && !q.data.noReset && q.puzzleOpen;
      return { out, open, can: q.resettable(), shown: !document.getElementById('btnReset').hidden };
    });
    for (const x of r.out) bad.push(key + ' ' + x);
    if (r.open) { puzzles.push(key); await page.waitForFunction(() => !document.getElementById('btnReset').hidden, null, { timeout: 5000 }).catch(() => bad.push(key + ' 重置鍵沒出現')); assert.equal(r.can, true, key); }
  }
  assert.deepEqual(bad, []);
  assert.ok(puzzles.length >= 50, '解謎房數 ' + puzzles.length);
});

test('v95 第 1 章三區：抱著石頭或畫按重置，東西放回原位、手上清空', { timeout: 600000 }, async t => {
  const page = await open(t), list = (await rooms(page)).filter(k => /^(stack|frames|giant)-/.test(k)), held = [];
  for (const key of list) {
    await go(page, key);
    await idle(page);
    const initial = await page.evaluate(layoutNow);
    const picked = await page.evaluate(() => {
      const q = battleScene.quest, area = q.key.split('-')[0];
      const part = q.things.find(o => o.type === (area === 'frames' ? 'fr-board' : 'giant-core'));
      const logic = { stack: PuzzleStack, frames: PuzzleFrames, giant: PuzzleGiant }[area];
      const state = area === 'stack' ? q.stack.state : (part.board || part).state;
      for (const a of logic.actions(state)) {
        if (a.type !== 'pick') continue;
        if (area === 'stack') q.stack.pick(a.id); else if (area === 'frames') part.board.act('pick', a.id); else q.giant.pick(a.id);
        if (Carry.holding()) return a.id;
      }
      return '';
    });
    if (!picked) continue;
    held.push(key);
    await idle(page);
    await reset(page);
    assert.equal(await page.evaluate(() => !!Carry.holding()), false, key + ' 手上要清空');
    assert.equal(await page.evaluate(layoutNow), initial, key + ' 抱著重置後沒回到最初');
    assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), false, key);
  }
  console.log('抱著東西重置 ' + held.length + ' 房：' + held.join('、'));
  assert.ok(held.length >= 10, held.join());
});

test('v91 手機橫放：重置鍵不壓到其他介面', { timeout: 600000 }, async t => {
  for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    const page = await open(t, { viewport, touch: true });
    for (const key of ['sort-8', 'map-2', 'reply-8', 'hall-8', 'stack-8', 'giant-8', 'engine3']) {
      await go(page, key);
      await idle(page);
      await page.waitForTimeout(250);
      if (process.env.SHOTS && key === 'stack-8') await shot(page, 'phone' + viewport.width + '-' + key + '-重置鍵');
      const hits = await page.evaluate(() => {
        const box = el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return r.width && r.height && c.visibility !== 'hidden' && c.display !== 'none' ? r : null; };
        const mine = box(document.querySelector('#btnReset .hud-gem')), label = box(document.querySelector('#btnReset small'));
        const others = [...document.querySelectorAll('#scr-game button, #tutorialMsg, #hudGoal, #replyChaseBtn, .persistent-hud, #domHud .hud-card')]
          .filter(el => el.id !== 'btnReset' && !el.closest('#btnReset'));
        const out = [];
        for (const el of others) {
          const r = box(el); if (!r) continue;
          for (const m of [mine, label]) if (m && m.left < r.right - 1 && m.right > r.left + 1 && m.top < r.bottom - 1 && m.bottom > r.top + 1) out.push(el.id || el.className);
        }
        return { shown: !!mine, out: [...new Set(out)], inside: !!mine && mine.left >= 0 && mine.right <= innerWidth };
      });
      assert.ok(hits.shown && hits.inside, key + ' 重置鍵要看得到');
      assert.deepEqual(hits.out, [], viewport.width + ' ' + key + ' 重置鍵重疊');
      if (key === 'sort-8' || key === 'map-2') await shot(page, 'phone' + viewport.width + '-' + key + '-重置鍵');
    }
  }
});

test('v97 描述對不上：確認框開著時，守衛的開場演出要等框關掉', { timeout: 300000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { Zones.enter('frames-5', ''); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-5' && !battleScene.quest.busy);
  await page.evaluate(() => QuestUi.card('重置這間的機關？', '', [['取消']], 'is-reset'));
  await page.waitForTimeout(2000);
  assert.equal(await page.evaluate(() => battleScene.quest.phase), 'puzzle', '框開著就開演，「重置」會按了沒反應');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  await page.evaluate(() => QuestUi.close());
  await page.waitForFunction(() => battleScene.quest.phase === 'scene', null, { timeout: 5000 });
  await page.waitForFunction(() => battleScene.quest.phase === 'puzzle', null, { timeout: 10000 });
});
