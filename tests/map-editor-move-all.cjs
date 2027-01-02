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

test('驗收退回的重現（真的房間資料）：高台搬開門浮空、守門人離地 10、蒸汽口蓋落點、缺角的門過石樑，全是紅的；懸掛的牌子不誤報', { timeout: 120000 }, async t => {
  const { page } = await editor(t);
  const r = await page.evaluate(() => {
    /* 照編輯器的做法套到暫時的房間，回傳改了才冒出來的問題 */
    const run = (key, edits) => {
      const real = ZONES.rooms[key], room = { ...real }; MapEdits.fingerprint(room);
      const skipped = MapEdits._applyRoom(room, edits).map(s => s.reason);
      return skipped.length ? skipped : MapCheck.changed(MapCheck.context(key, room), MapCheck.context(key)).map(i => i.level + ':' + i.code + ':' + i.text);
    };
    const thing = (key, type) => ZONES.rooms[key].things.find(d => d.type === type && (d.base ?? 470) < 470) || ZONES.rooms[key].things.find(d => d.type === type);
    const under = (key, d) => { const p = MapObjects.steps(ZONES.rooms[key]).find(p => Math.abs(p.top - d.base) < 4 && d.x >= p.x1 - 20 && d.x <= p.x2 + 20); return p && { op: 'delete', kind: 'step', at: { x1: p.x1, x2: p.x2, top: p.top } }; };
    const move = (d, to) => { const a = MapEdits.anchor(d); return { op: 'move', kind: 'thing', id: d.id, type: d.type, at: { x: Math.round(a.x), y: Math.round(a.y) }, to: { x: Math.round(to.x ?? a.x), y: to.y ?? Math.round(a.y) } }; };
    const float = (key, type) => { const d = thing(key, type), e = under(key, d); return e ? run(key, [e]).filter(x => /:float:/.test(x)) : ['沒找到 ' + type + ' 腳下的石台']; };
    const gap = ZONES.rooms.bridge.things.find(d => d.type === 'bridge'), pit = ZONES.rooms.bridge.gaps[0] || gap, mid = (pit.from + pit.to) / 2;
    const steam = thing('sort-r2', 'b-steam'), ground = ZONES.rooms['sort-r2'].things.find(d => d.type === 'b-steam' && (d.top ?? 470) === 470 && d.x2 - d.x1 === 70) || steam, chip = thing('frames-6', 'fr-chip');
    const signs = [];
    for (const [key, room] of Object.entries(ZONES.rooms)) if (!room.arena) for (const i of MapCheck.terrain(MapCheck.context(key))) if (i.code === 'float' && i.level === 'red') signs.push(key + ' ' + i.text);
    return { door: float('belfry1', 'door'), bell: float('mailtower', 'bird-bell'), keeper: run('bridge', [move(thing('bridge', 'keeper'), { x: mid, y: 460 })]),
      steam: run('sort-r2', [move(ground, { x: 2240, y: 470 })]), chip: run('frames-6', [move(chip, { x: 900 })]), line: run('frames-6', [move(chip, { x: 720 })]), signs };
  });
  const has = (list, re) => assert.ok(list.some(x => re.test(x)), re + '｜' + list.join('｜'));
  has(r.door, /^red:float:.*門/); has(r.bell, /^red:float:喚鳥鈴/); has(r.keeper, /^red:(float|gap-thing):.*老守門人/);
  has(r.steam, /^red:trap-landing:蒸汽口/); has(r.chip, /^red:thing-crossed:缺角的門/); has(r.line, /^red:thing-crossed:缺角的門/);
  t.diagnostic('全城本來就有的浮空紅字：' + (r.signs.join('、') || '沒有'));
  assert.ok(!r.signs.some(x => /牌/.test(x)), '牌子是掛著的');
});

test('垂掛的東西：框跟真正畫出來的位置一樣，名字寫對；盤面石台上的寶箱左右搬不會掉到地面', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  const bad = [];
  for (const key of ['sort-r3', 'frames-1', 'giant-1', 'stack-1', 'stack-10']) {
    await page.evaluate(k => {
      window.__was = battleScene.quest; window.__drawn = {};
      for (const type of ['b-scrap', 'c1-theme']) {
        const part = ZONE_PARTS[type].plain || ZONE_PARTS[type];
        (ZONE_PARTS[type] = function (room, d) { const kids = room.s.children.list, had = new Set(kids), made = part.apply(this, arguments); window.__drawn[d.id] = kids.filter(o => !had.has(o) && o.type !== 'Graphics').map(o => o.getBounds()); return made; }).plain = part;
      }
      Zones.enter(k, '', {});
    }, key);
    await page.waitForFunction(k => battleScene?.quest !== window.__was && battleScene?.quest?.key === k && battleScene.hero?.body && !enteringExplore, key, { timeout: 40000 });
    bad.push(...await page.evaluate(key => ZONES.rooms[key].things.filter(d => MapEdits.look(d)?.box && window.__drawn[d.id]?.length).flatMap(d => {
      const list = window.__drawn[d.id], b = MapThings.geometry.thingBox(d), real = { x1: Math.min(...list.map(r => r.left)), x2: Math.max(...list.map(r => r.right)), y1: Math.min(...list.map(r => r.top)), y2: Math.max(...list.map(r => r.bottom)) };
      if (d.type === 'c1-theme' && d.set === 'parts') real.y1 = 0; /* 吊鍊是線條，從天花板畫下來 */
      return Object.keys(real).filter(k => Math.abs(real[k] - b[k]) > 14).map(k => key + ' ' + d.id + ' ' + k + ' 框 ' + b[k] + ' 畫 ' + Math.round(real[k]));
    }), key));
  }
  assert.deepEqual(bad, []);
  await goRoom(page, 'sort-r3'); await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  const chain = await page.evaluate(() => { const d = ZONES.rooms['sort-r3'].things.find(d => d.id === 'chain2150'); return d.x; });
  await go(page, chain - 60);
  assert.match((await hover(page, chain, 150))[1], /斷鍊/); await shot(page, '斷鍊');
  assert.doesNotMatch((await hover(page, chain, 440))[1], /斷鍊/, '地面上沒有它的框');
  await page.keyboard.press('Escape');

  const kept = await page.evaluate(() => {
    const key = 'stack-7', room = ZONES.rooms[key], t = room.things.find(d => d.id === 'stack-7-chest'), env = { room, key, live: { things: [], s: {} }, edits: [], pits: EntryCalm.pits(key) };
    const item = MapObjects.items(env).find(i => i.id === t.id), T = MapObjects.types.thing, next = T.move(item, -40, 3, 'body', env), tried = MapObjects.trial(env, list => T.edit(env, list, item, next), 'thing', next);
    const back = [...tried.edits], placed = { ...item, geo: next, edit: back[0], origin: t }; T.edit(env, back, placed, T.move(placed, 40, 0, 'body', env));
    return { base: [t.base, next.base], to: tried.edits[0]?.to, error: tried.error || '', back: back.length, far: MapObjects.trial(env, list => T.edit(env, list, item, T.move(item, -300, 0, 'body', env)), 'thing', T.move(item, -300, 0, 'body', env)).error,
      low: T.move(item, 0, 300, 'body', env).base };
  });
  assert.equal(kept.base[1], kept.base[0]); assert.deepEqual(kept.to, { x: 1290, y: 169 }); assert.equal(kept.error, '');
  assert.equal(kept.back, 0, '搬回原位就沒有修改'); assert.match(kept.far, /浮在半空/); assert.equal(kept.low, 470, '往下拖照樣放得到地面');
});

test('一般房：點「檢查」的項目，畫面捲到出問題的位置並選到那個東西', { timeout: 120000 }, async t => {
  const { page, edits } = await editor(t);
  /* 直接寫進一條會出問題的修改（畫面上放不下去的，舊檔案裡可能有） */
  const [x, text] = await page.evaluate(() => {
    const room = ZONES.rooms.bridge, d = room.things.find(d => d.type === 'keeper'), g = room.gaps[0] || room.things.find(d => d.type === 'bridge'), x = Math.round((g.from + g.to) / 20) * 10;
    return [x, MapEdits.serialize({ bridge: { base: MapEdits.fingerprint(room), edits: [{ op: 'move', kind: 'thing', id: d.id, type: d.type, at: { x: d.x, y: d.base ?? 470 }, to: { x, y: 460 } }] } })];
  });
  fs.writeFileSync(edits, fs.readFileSync(edits, 'utf8').replace('const MAP_EDITS={};', 'const MAP_EDITS=' + text + ';'));
  await page.reload(); await ready(page); await goRoom(page, 'bridge'); await page.waitForSelector('#me-direct-layer', { state: 'visible' }); await stand(page, 120);
  const row = page.locator('#me-issues li.red', { hasText: '老守門人' }).first();
  await row.click({ timeout: 5000 }); await frames(page, 6);
  assert.match(await page.textContent('#me-selection-info'), new RegExp('老守門人.*x ' + x));
  const seen = await page.evaluate(() => { const c = battleScene.cameras.main; return [c.scrollX, c.scrollX + c.width, c.clampX(-1e5), c.clampX(1e5)]; });
  assert.ok(x > seen[0] && x < seen[1], '看得到：' + x + ' 在 ' + seen);
  const want = await page.evaluate(x => { const c = battleScene.cameras.main; return c.clampX(x - c.width / 2); }, x);
  assert.ok(Math.abs(seen[0] - want) < 3, '捲到正中間（房間邊緣除外）');
  await shot(page, '點檢查項目');
});
