/* 地圖編輯器：新增的鐵柵、拉桿、壓板（資料格式與走不走得通，不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { MapEdits } = require('../map-edits.js');
const { MapCheck } = require('../tools/map-edit/check.js');

const course = () => ({
  width: 3000, foes: ['skeleton'], gaps: [], steps: [],
  things: [{ type: 'run-course', id: 'course', waves: [{ zone: [0, 400], mobs: [[600, 'skeleton', false]] }] }],
});
const plain = v => JSON.parse(JSON.stringify(v));
const pack = (room, edits) => ({ r: { base: MapEdits.fingerprint(room), edits } });
const add = (id, to) => ({ op: 'add', kind: 'thing', id, to });
const gate = (id = 'edit-gate-1', x = 1500) => add(id, { type: 'edit-gate', x, y: 470 });
const lever = (x = 900, to = 'edit-gate-1', id = 'edit-lever-1', y = 470) => add(id, { type: 'edit-lever', x, y, gate: to });
const plate = (x = 900, to = 'edit-gate-1') => add('edit-plate-1', { type: 'edit-plate', x, y: 470, gate: to });

test('鐵柵、拉桿、壓板：套用、還原、存出來讀得回一樣', () => {
  const room = course(), was = plain(room), edits = [gate(), lever(), plate(2100)];
  assert.deepEqual(MapEdits.validate(pack(room, edits)), []);
  MapEdits.apply({ r: room }, pack(room, edits));
  assert.deepEqual(MapEdits.report, []);
  assert.deepEqual(plain(room.things.slice(1)), [
    { type: 'edit-gate', id: 'edit-gate-1', x: 1500 },
    { type: 'edit-lever', id: 'edit-lever-1', x: 900, base: 470, gate: 'edit-gate-1' },
    { type: 'edit-plate', id: 'edit-plate-1', x: 2100, base: 470, gate: 'edit-gate-1' },
  ]);
  assert.deepEqual(JSON.parse(MapEdits.serialize(pack(room, edits))).r.edits, edits);
  assert.deepEqual(MapEdits.values(room.things[2]), { gate: 'edit-gate-1' });
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
});

test('鐵柵拿掉，接在上面的拉桿、壓板跟著拿掉；別的不動', () => {
  const other = add('edit-candle-1', { type: 'candle', x: 100, y: 470 });
  assert.deepEqual(MapEdits.dropOrphans([lever(), other, plate(2100)]), [other]);
  assert.equal(MapEdits.dropOrphans([gate(), lever(), other]).length, 3);
});

test('壞資料不收：接到別間或亂寫的鐵柵、浮在半空的鐵柵、多出來的欄位', () => {
  const bad = (...edits) => MapEdits.validate(pack(course(), edits)).length;
  assert.equal(bad(gate(), lever()), 0);
  assert.equal(bad(lever()), 1, '鐵柵不在這間');
  for (const to of ['gate', 'edit-wall-1', '__proto__', 'constructor', 'edit-gate-' + 'a'.repeat(30), 7, null])
    assert.ok(bad(gate(), lever(900, to)) >= 1, String(to));
  assert.ok(bad(add('edit-gate-1', { type: 'edit-gate', x: 1500, y: 300 })) >= 1, '鐵柵只立在地面');
  assert.ok(bad(add('edit-gate-1', { type: 'edit-gate', x: 1500, y: 470, flag: 'gate' })) >= 1);
  assert.ok(bad(gate(), add('edit-lever-1', { type: 'edit-lever', x: 900, y: 470 })) >= 1, '沒寫開哪一扇');
  assert.ok(bad(gate(), add('edit-lever-1', { type: 'edit-lever', x: 900, y: 470, gate: 'edit-gate-1', solve: 'x' })) >= 1);
  assert.ok(bad({ op: 'move', kind: 'thing', id: 'edit-gate-1', type: 'edit-gate', at: { x: 1, y: 470 }, to: { x: 2, y: 470 } }) >= 1);
});

const blank = more => ({ key: 'r', width: 3000, rise: 0, steps: [], gaps: [], exits: [], holes: [], landings: [], doors: [], lamp: null, chests: [], mobs: [], presses: [], walls: [], gates: [], triggers: [], ...more });
const both = [{ dir: 'left', x: 0, y: 470, label: '往左的出口' }, { dir: 'right', x: 3000, y: 470, label: '往右的出口' }];
const G = (x = 1500, n = 1) => ({ id: 'edit-gate-' + n, x });
const T = (x, n = 1, more = {}) => ({ id: 'edit-lever-' + x, type: 'edit-lever', x, y: 470, gate: 'edit-gate-' + n, ...more });
const codes = more => MapCheck.gates(blank(more)).map(i => i.code);

test('沒接拉桿或壓板的鐵柵要擋', () => {
  assert.deepEqual(codes({ exits: both, gates: [G()] }), ['gate-unlinked']);
  assert.deepEqual(codes({ exits: both, gates: [G()], triggers: [T(900, 2)] }), ['gate-unlinked', 'gate-missing']);
});

test('兩頭都進得來：兩邊都要打得開', () => {
  assert.deepEqual(codes({ exits: both, gates: [G()], triggers: [T(900)] }), ['gate-stuck']);
  assert.deepEqual(codes({ exits: both, gates: [G()], triggers: [T(900), T(2100)] }), []);
  /* 只有一頭進得來：拉桿要在那一頭 */
  assert.deepEqual(codes({ exits: [both[0]], gates: [G()], triggers: [T(900)] }), []);
  assert.deepEqual(codes({ exits: [both[0]], gates: [G()], triggers: [T(2100)] }), ['gate-stuck']);
  /* 掉下來的落點也是入口 */
  assert.deepEqual(codes({ exits: [both[0]], landings: [{ x: 2400, y: 470, label: '甲' }], gates: [G()], triggers: [T(900)] }), ['gate-stuck']);
});

test('兩扇柵門：打開第一扇才走得到第二扇的拉桿也算通', () => {
  const gates = [G(1000), G(2000, 2)];
  assert.deepEqual(codes({ exits: [both[0]], gates, triggers: [T(600), T(1500, 2)] }), []);
  assert.deepEqual(codes({ exits: [both[0]], gates, triggers: [T(1500), T(600, 2)] }), ['gate-stuck'], '第一扇的拉桿在它自己後面');
});

test('鐵柵不可以蓋住出口、落點、寶箱、怪、缺口；拉桿要按得到', () => {
  const one = (more, x = 1500) => codes({ exits: [both[0]], gates: [G(x)], triggers: [T(700)], ...more });
  assert.deepEqual(one({}), []);
  assert.deepEqual(one({}, 100), ['gate-exit', 'gate-stuck']);
  assert.deepEqual(one({ chests: [{ x: 1520, y: 470 }] }), ['gate-chest']);
  assert.deepEqual(one({ mobs: [{ x: 1510 }] }), ['gate-mob']);
  assert.deepEqual(one({ traps: [{ type: 'run-spikes', x1: 1460, x2: 1540 }] }), ['gate-trap']);
  assert.deepEqual(one({ gaps: [{ from: 1490, to: 1600 }] }), ['gate-gap']);
  assert.ok(one({ landings: [{ x: 1500, y: 470, label: '甲' }] }).includes('gate-landing'));
  assert.deepEqual(codes({ exits: [both[0]], gates: [G()], triggers: [T(1510)] }).filter(c => c === 'trigger-gate'), ['trigger-gate']);
  assert.deepEqual(codes({ exits: [both[0]], gates: [G()], triggers: [T(700), T(740)] }), ['trigger-crowd']);
  assert.deepEqual(one({ presses: [{ id: 'c', x: 730, y: 470 }] }), ['trigger-crowd']);
  /* 高處：有跳得上去的石台才行 */
  const high = (y, steps) => codes({ exits: [both[0]], gates: [G()], steps, triggers: [T(700, 1, { y })] });
  assert.deepEqual(high(360, [{ x1: 600, x2: 800, top: 360 }]), []);
  assert.deepEqual(high(150, [{ x1: 600, x2: 800, top: 150 }]), ['trigger-high']);
});

test('擺的時候放不齊的不擋，送出前的檢查是紅的', () => {
  for (const code of ['gate-unlinked', 'gate-stuck']) assert.ok(MapCheck.PENDING.includes(code), code);
  assert.deepEqual(MapCheck.gates(blank({ exits: both, gates: [G()] })).map(i => [i.level, i.thing]), [['red', 'edit-gate-1']]);
});
