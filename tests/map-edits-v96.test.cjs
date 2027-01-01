/* v96 地圖編輯器：map-edits.js 的套用、復原、指紋、格式檢查（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { MapEdits, MAP_EDITS } = require('../map-edits.js');

const rooms = () => {
  const when = () => true;
  return {
    a: { width: 2000, gaps: [{ from: 900, to: 1100 }], platforms: [{ x1: 100, x2: 260, top: 345 }], steps: [{ x1: 640, x2: 800, top: 360, when, mat: 'brass' }],
      things: [{ type: 'door', id: 'back', x: 90 }] },
    b: { gaps: [], things: [] }
  };
};
const wall = (id, x, top = 0) => ({ op: 'add', kind: 'wall', id, to: { x, top, art: 'stone' } });
const entry = (room, edits) => ({ base: MapEdits.fingerprint(room), edits });
const shape = r => JSON.stringify(r, (k, v) => typeof v === 'function' ? 'fn' : v);

test('空資料時房間完全不變，連陣列都是原本那一個', () => {
  const r = rooms(), before = shape(r), things = r.a.things;
  assert.deepEqual(MapEdits.apply(r, {}), []);
  assert.equal(shape(r), before);
  assert.equal(r.a.things, things);
  assert.equal('pier' in r.a, false);
});

test('補牆：就地加進房間，復原後一模一樣（原陣列沒被改到），重套不會疊兩份', () => {
  const r = rooms(), before = shape(r), things = r.a.things, room = r.a;
  const data = { a: entry(r.a, [wall('edit-wall-1', 500)]) };
  assert.deepEqual(MapEdits.apply(r, data), []);
  assert.equal(r.a, room, '房間物件沒有換掉');
  assert.deepEqual(r.a.things.at(-1), { type: 'edit-wall', id: 'edit-wall-1', x: 500, top: 0, art: 'stone' });
  assert.equal(r.a.pier, true);
  assert.equal(things.length, 1, '原本的陣列不動');
  MapEdits.apply(r, data);
  assert.equal(r.a.things.filter(t => t.type === 'edit-wall').length, 1);
  MapEdits.revert(r);
  assert.equal(shape(r), before);
  assert.equal(r.a.things, things);
});

test('指紋只看可編輯的數字：函式、文字不算，石台位置一改就不同', () => {
  const a = rooms().a, b = rooms().a, c = rooms().a;
  b.name = '別的名字'; b.steps[0].when = () => false; b.things[0].label = '別的';
  c.steps[0].x1 += 1;
  assert.equal(MapEdits.fingerprint(a), MapEdits.fingerprint(b));
  assert.notEqual(MapEdits.fingerprint(a), MapEdits.fingerprint(c));
  assert.match(MapEdits.fingerprint(a), /^[0-9a-f]{8}$/);
});

test('指紋不同：找得到剛好一個就套，零個或兩個都跳過並回報', () => {
  const r = rooms(), at = { x1: 640, x2: 800, top: 360 }, to = { x1: 600, x2: 760, top: 360 };
  const data = { a: { base: '00000000', edits: [{ op: 'move', kind: 'step', at, to }] } };
  r.a.steps[0].x1 += 20; r.a.steps[0].x2 += 20; /* 程式後來挪了 20 */
  let report = MapEdits.apply(r, data);
  assert.deepEqual(r.a.steps.map(p => [p.x1, p.mat, typeof p.when]), [[600, 'brass', 'function']], '附帶的東西原封帶著');
  assert.deepEqual(report.map(x => x.kind), ['stale']);

  const none = rooms(); none.a.steps[0].x1 += 90; none.a.steps[0].x2 += 90;
  report = MapEdits.apply(none, data);
  assert.equal(none.a.steps[0].x1, 730);
  assert.deepEqual(report.map(x => [x.kind, x.index]), [['skipped', 0]]);
  assert.match(report[0].reason, /找不到/);

  const two = rooms(); two.a.steps = [{ x1: 630, x2: 790, top: 360 }, { x1: 650, x2: 810, top: 360 }];
  report = MapEdits.apply(two, data);
  assert.deepEqual(two.a.steps.map(p => p.x1), [630, 650], '不知道是哪一個就不猜');
  assert.match(report[0].reason, /2 個/);
});

test('缺口與石台的新增、刪除、搬移；找不到的房間回報', () => {
  const r = rooms(), before = shape(r);
  const data = {
    a: entry(r.a, [{ op: 'move', kind: 'gap', at: { from: 900, to: 1100 }, to: { from: 950, to: 1100 } },
      { op: 'delete', kind: 'step', at: { x1: 100, x2: 260, top: 345 } }, { op: 'add', kind: 'step', to: { x1: 1, x2: 99, top: 300 } }]),
    ghost: { base: '00000000', edits: [wall('edit-wall-1', 100)] }
  };
  const report = MapEdits.apply(r, data);
  assert.deepEqual(r.a.gaps, [{ from: 950, to: 1100 }]);
  assert.deepEqual(r.a.platforms, []);
  assert.equal(r.a.steps.length, 2);
  assert.deepEqual(report.map(x => [x.room, x.kind]), [['ghost', 'skipped']]);
  MapEdits.revert(r);
  assert.equal(shape(r), before);
});

test('格式檢查：好的過，多欄位、程式碼字串、壞房號、壞數字都擋', () => {
  const ok = { a: { base: '0123abcd', edits: [wall('edit-wall-1', 500, 270), { op: 'move', kind: 'step', at: { x1: 1, x2: 2, top: 3 }, to: { x1: 4, x2: 5, top: 6 } }] } };
  assert.deepEqual(MapEdits.validate(ok), []);
  assert.deepEqual(MapEdits.validate({}), []);
  const bad = fn => { const d = JSON.parse(JSON.stringify(ok)); fn(d); return MapEdits.validate(d).length; };
  assert.ok(bad(d => d.a.edits[0].run = 'alert(1)'), '多的欄位');
  assert.ok(bad(d => d.a.edits[0].to.art = 'alert(1)'), '不認得的牆樣子');
  assert.ok(bad(d => d.a.edits[0].to.x = '500'), 'x 要是數字');
  assert.ok(bad(d => d.a.edits[0].to.x = 500.5), 'x 要是整數');
  assert.ok(bad(d => d.a.edits[0].to.x = 1e9), 'x 超出範圍');
  assert.ok(bad(d => d.a.edits[0].to.top = 471), '牆頂在地面下');
  assert.ok(bad(d => d.a.edits[0].id = 'gate'), '代號要用 edit- 開頭');
  assert.ok(bad(d => d.a.edits.push(d.a.edits[0])), '代號重複');
  assert.ok(bad(d => d.a.edits[0].op = 'eval'), '不認得的動作');
  assert.ok(bad(d => d.a.edits[0].kind = 'constructor'), '原型上的名字');
  assert.ok(bad(d => d.a.base = 'xyz'), '指紋');
  assert.ok(bad(d => d['A B'] = d.a), '房號');
  assert.ok(MapEdits.validate([]).length && MapEdits.validate(null).length && MapEdits.validate('x').length);
  assert.ok(MapEdits.validate(JSON.parse('{"__proto__":{"base":"0123abcd","edits":[]}}')).length, '__proto__ 當房號');
});

test('固定排法：欄位順序、房號順序不影響輸出；讀回來是同一份；沒有修改的房不寫', () => {
  const a = { z: { base: '00000001', edits: [wall('edit-wall-1', 10)] }, b: { base: '00000002', edits: [{ to: { art: 'stone', top: 0, x: 5 }, id: 'edit-wall-1', kind: 'wall', op: 'add' }] }, empty: { base: '00000003', edits: [] } };
  const b = { b: a.b, empty: a.empty, z: a.z };
  assert.equal(MapEdits.serialize(a), MapEdits.serialize(b));
  const text = MapEdits.serialize(a);
  assert.ok(text.indexOf('"b"') < text.indexOf('"z"'));
  assert.ok(!text.includes('empty'));
  assert.deepEqual(Object.keys(JSON.parse(text)), ['b', 'z']);
  assert.equal(MapEdits.serialize(JSON.parse(text)), text);
  assert.equal(MapEdits.serialize({}), '{}');
});

test('repo 裡的 map-edits.js：格式合格、排法固定，可以放心上線', () => {
  assert.deepEqual(MapEdits.validate(MAP_EDITS), []);
  const source = fs.readFileSync(path.join(__dirname, '..', 'map-edits.js'), 'utf8');
  assert.ok(source.includes('/* MAP_EDITS:START */\nconst MAP_EDITS=' + MapEdits.serialize(MAP_EDITS) + ';\n/* MAP_EDITS:END */'));
});

test('線上版只多載 map-edits.js：首頁與離線清單沒有任何編輯器檔案', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('index.html'), sw = read('sw.js');
  assert.ok(!html.includes('map-edit/') && !sw.includes('map-edit/'));
  const order = [...html.matchAll(/<script src="([\w/-]+\.js)\?v=/g)].map(m => m[1]);
  assert.equal(order.indexOf('map-edits.js'), order.indexOf('js/foes/run-packs.js') + 1);
  assert.equal(order.indexOf('js/foes/flinch.js'), order.indexOf('map-edits.js') + 1);
});
