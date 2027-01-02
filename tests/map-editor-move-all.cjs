/* 地圖編輯器：守衛房以外，看得到的東西都搬得動（使用者 2027-01-02：「很多東西我滑鼠移上去沒辦法移動」）。
   掃全城數量與鎖住的原因；表裡每一種都真的搬一次、看畫面跟著走；前庭用真滑鼠拖；搬到過不了關的地方會擋。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { editor, ready, goRoom, stand, frames, screen, settled, drag, press, to, moves, inRoom } = require('./helpers/map-editor.js');

const shot = async (page, name) => {
  const dir = process.env.MAP_EDITOR_CAPTURE; if (!dir) return;
  fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, name + '.png') });
};
const alertText = page => page.textContent('#me-edit-alert');
const cursor = page => page.evaluate(() => document.getElementById('me-direct-layer').style.cursor);
const go = async (page, x) => { if (await page.isVisible('#me-selection')) await page.keyboard.press('Escape'); await stand(page, x); }; /* 選著東西時方向鍵是搬它，先取消選取再走 */
const hover = async (page, x, y) => { await page.mouse.move(...await screen(page, x, y)); await frames(page, 3); return [await cursor(page), (await page.locator('#me-direct-layer text.hint').allTextContents()).join('｜'), (await page.locator('#me-direct-layer text.why').allTextContents()).join('')]; };

test('掃全城：每一種零件都有說法；鎖住的每一個都有原因；沒有修改時房間一個字都沒變', { timeout: 120000 }, async t => {
  const { page } = await editor(t);
  const r = await page.evaluate(() => {
    const dump = () => JSON.stringify(Object.entries(ZONES.rooms), (k, v) => typeof v === 'function' ? String(v) : v), before = dump();
    MapEdits.apply(ZONES.rooms, {});
    const out = { same: dump() === before, rooms: 0, types: [], dull: [], mov: {}, lock: {}, reason: {} };
    for (const [key, room] of Object.entries(ZONES.rooms)) {
      const list = MapObjects.items({ room, key, live: { things: [], s: {} }, edits: [], pits: EntryCalm.pits(key) });
      if (room.arena) { if (list.some(i => i.lock === undefined)) out.dull.push(key + ' 守衛房有東西能搬'); continue; }
      out.rooms++;
      for (const t of room.things) {
        const open = !!MapEdits.spec(t.type), why = MapLocked.WHY[t.type];
        if (open === !!why && !/^edit-/.test(t.type)) out.types.push(key + ' ' + t.type + (open ? ' 兩張表都有' : ' 兩張表都沒有'));
      }
      for (const i of list) {
        const locked = i.lock !== undefined, name = i.type || i.kind || i.name;
        if (locked && !/不能|不用/.test(i.lock)) out.dull.push(key + ' ' + name);
        (locked ? out.lock : out.mov)[name] = ((locked ? out.lock : out.mov)[name] || 0) + 1;
        if (locked) out.reason[i.name] = i.lock;
      }
    }
    return out;
  });
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '×' + n).join('、');
  t.diagnostic(`${r.rooms} 間　可搬 ${sum(r.mov)}：${top(r.mov)}`);
  t.diagnostic(`鎖住 ${sum(r.lock)}：${Object.entries(r.lock).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + '×' + n + '（' + r.reason[k] + '）').join(' ')}`);
  assert.equal(r.same, true);
  assert.deepEqual(r.types, []); assert.deepEqual(r.dull, []);
  assert.ok(sum(r.mov) > sum(r.lock) * 1.8, '能搬的要明顯比鎖住的多');
});

test('表裡每一種都真的搬一次：畫面上的圖跟著走同樣的距離，沒有錯誤', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  /* 記下每個零件造出來的畫面物件；挑最少的房間涵蓋每一種 */
  const plan = await page.evaluate(() => {
    const need = new Set(Object.keys(EDIT_MOVABLE)), has = {};
    for (const [key, room] of Object.entries(ZONES.rooms)) if (!room.arena) has[key] = new Set(room.things.filter(d => need.has(d.type) && !MapLocked.thing(d, room) && Number.isFinite(d.x ?? d.x1)).map(d => d.type));
    for (const type of need) {
      const part = ZONE_PARTS[type];
      ZONE_PARTS[type] = function (room, d) {
        const kids = room.s.children.list, had = new Set(kids), made = part.apply(this, arguments);
        (window.__made ||= {})[d.id] = kids.filter(o => !had.has(o)).map(o => [o.type, o.x, o.y]);
        return made;
      };
    }
    const out = [];
    while (need.size) {
      const [key, types] = Object.entries(has).map(([k, s]) => [k, [...s].filter(x => need.has(x))]).sort((a, b) => b[1].length - a[1].length)[0];
      if (!types.length) break;
      out.push([key, types]); types.forEach(x => need.delete(x));
    }
    return { out, left: [...need] };
  });
  assert.deepEqual(plan.left, [], '表裡有、但全城沒有這種東西');
  const enter = async key => {
    await page.evaluate(k => { window.__made = {}; window.__was = battleScene.quest; Zones.enter(k, '', {}); }, key);
    await page.waitForFunction(k => battleScene?.quest !== window.__was && battleScene?.quest?.key === k && battleScene.hero?.body && !enteringExplore, key, { timeout: 40000 });
    return page.evaluate(() => window.__made);
  };
  const bad = [];
  for (const [key, types] of plan.out) {
    const before = await enter(key);
    const ids = await page.evaluate(([key, types]) => {
      const room = ZONES.rooms[key], picked = types.map(type => room.things.find(d => d.type === type && !MapLocked.thing(d, room) && Number.isFinite(d.x ?? d.x1)));
      const edits = picked.map(d => { const a = MapEdits.anchor(d), x = Math.round(a.x), y = Math.round(a.y); return { op: 'move', kind: 'thing', id: d.id, type: d.type, at: { x, y }, to: { x: x + 40, y: MapEdits.spec(d.type).y ? y - 60 : y } }; });
      const data = { [key]: { base: MapEdits.fingerprint(room), edits } };
      const wrong = MapEdits.validate(data, ZONES.rooms).concat(MapEdits.apply(ZONES.rooms, data).map(r => r.reason));
      return { wrong, list: picked.map(d => ({ id: d.id, type: d.type, dy: MapEdits.spec(d.type).y ? -60 : 0 })) };
    }, [key, types]);
    assert.deepEqual(ids.wrong, [], key);
    const after = await enter(key);
    for (const { id, type, dy } of ids.list) {
      const a = before[id] || [], b = after[id] || [];
      /* 線條類的圖原點在 (0,0)，座標畫在裡面，看不出位移；但同一個零件一定有別的圖跟著走 */
      const seen = a.map((o, i) => [o, b[i]]).filter(([o]) => !(o[0] === 'Graphics' && !o[1] && !o[2]));
      const off = seen.filter(([o, n]) => !n || Math.abs(n[1] - o[1] - 40) > 2 || Math.abs(n[2] - o[2] - dy) > 2);
      if (a.length !== b.length || !seen.length || off.length) bad.push(`${key} ${type} ${id}：${seen.length} 個圖，沒跟上 ${JSON.stringify(off.slice(0, 3))}`);
    }
    await page.evaluate(() => MapEdits.apply(ZONES.rooms, {}));
  }
  assert.deepEqual(bad, []);
});

test('前庭：滑鼠拖石台、怪、守門人、寶箱；存檔重載一致、復原回原樣；移上去就看得懂能不能搬', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'court'); await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  const spots = () => page.evaluate(() => {
    const d = ZONES.rooms.court, at = id => d.things.find(t => t.id === id), live = id => battleScene.quest.things.find(t => t.id === id);
    return { mobs: d.mobs.map(m => m[0]), step: d.platforms.concat(d.steps || []).filter(p => p.top === 360).map(p => [p.x1, p.x2]), ledge: battleScene.ledges.filter(p => p.top === 360).map(p => [p.x1, p.x2]),
      keeper: at('keeper').x, chest: at('court-chest').x, shown: [live('keeper').x, live('court-chest').x] };
  });
  const was = await spots();
  const text = await page.evaluate(() => JSON.stringify(ZONES.rooms.court, (k, v) => typeof v === 'function' ? String(v) : v));

  await stand(page, 1150);
  assert.deepEqual(await hover(page, 1150, 400), ['grab', '老守門人　x 1150', ''], '能搬＝抓手');
  await shot(page, 'court-可以搬');
  const [cant, , why] = await hover(page, 965, 440);
  assert.equal(cant, 'not-allowed'); assert.match(why, /出口.*不能搬/, '不用點就看得到原因');
  await shot(page, 'court-不能搬');

  await drag(page, [1150, 400], [1060, 400]);
  await go(page, 1150); /* 等鏡頭停好，座標才準 */
  await drag(page, [1260, 368], [1290, 368]);
  await go(page, 760);
  await drag(page, [760, 440], [700, 440]);
  assert.match(await page.textContent('#me-selection-info'), /只能搬位置/);
  await go(page, 1500);
  await drag(page, [1525, 320], [1482, 320]);
  const now = await spots();
  assert.deepEqual([now.keeper, now.chest, now.mobs[0]], [1060, 1480, 700], await alertText(page));
  const plank = now.step.find(s => s[0] > 1000); /* 拖 30；會吸到格子上，容許差一格 */
  assert.ok(Math.abs(plank[0] - 1210) <= 10 && plank[1] - plank[0] === 160, JSON.stringify(now));
  assert.deepEqual(now.ledge, now.step, '踩得到的地方跟著石台走');
  assert.deepEqual(now.shown, [1060, 1480], '遊戲裡的人和箱子也在新位置');
  assert.equal((await moves(page)).length, 4);
  await shot(page, 'court-搬完');

  await page.click('#me-save'); await page.waitForFunction(() => !document.getElementById('me-save').textContent.includes('●'));
  await page.reload(); await ready(page); await goRoom(page, 'court');
  assert.deepEqual(await spots(), now, '存檔重載後一致');
  assert.deepEqual(await page.evaluate(() => MapEdits.report), []);

  page.refuse = null; await page.click('#me-reset'); await settled(page);
  assert.deepEqual(await spots(), was);
  assert.equal(await page.evaluate(() => JSON.stringify(ZONES.rooms.court, (k, v) => typeof v === 'function' ? String(v) : v)), text, '復原後跟原本一字不差');
});

test('搬到過不了關的地方會擋下並說原因；有機關的房間提醒試玩', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'court'); await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  /* 拖到那裡、先看說明再放開 */
  const attempt = async (from, end) => { await press(page, from); await to(page, end); const said = await alertText(page), bad = await page.evaluate(() => document.getElementById('me-edit-alert').classList.contains('bad')); await page.mouse.up(); await settled(page); return [bad, said]; };
  const count = async () => (await moves(page)).length;
  await stand(page, 1260);
  let [bad, said] = await attempt([1370, 258], [1370, 448]);
  assert.ok(bad, said); assert.match(said, /二段跳|跳不/, '石台放太低，上面那座就跳不上去'); await shot(page, '擋-石台');
  [bad, said] = await attempt([1525, 353], [1725, 353]);
  assert.ok(bad, said); assert.match(said, /寶箱.*浮/, '上面還有寶箱的石台'); 
  await go(page, 1150);
  [bad, said] = await attempt([1150, 400], [820, 400]);
  assert.ok(bad, said); await shot(page, '擋-守門人');
  assert.equal(await count(), 0, '擋下的都沒有寫進修改');

  /* 解謎房：能搬、但老實說要試玩 */
  for (const [key, type] of [['stack-2', 'c1mason'], ['belfry1', 'lamp']]) {
    await goRoom(page, key);
    const at = await page.evaluate(type => { const d = ZONES.rooms[battleScene.quest.key].things.find(d => d.type === type); return [d.x, (d.base ?? 470) - 40]; }, type);
    await go(page, at[0]); await shot(page, key);
    [bad, said] = await attempt(at, [at[0] + 30, at[1]]);
    assert.equal(bad, false, key + '：' + said); assert.match(said, /試玩一次/, key);
    assert.equal(await count(), 1, key);
    await shot(page, key + '-搬完');
  }
  await inRoom(page, 'belfry1');
});
