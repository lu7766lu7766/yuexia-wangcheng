/* v96 地圖編輯器的靜態檢查：每一條規則放一個故意做錯的例子（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { MapCheck } = require('../tools/map-edit/check.js');
const { MapEdits } = require('../map-edits.js');

/* 一間乾淨的房：左右各一個地面出口，什麼東西都沒有 */
const room = (walls, extra = {}) => ({ key: 'r', width: 2000, walls: walls.map((w, i) => ({ id: 'edit-wall-' + (i + 1), top: 0, ...w })), ...extra });
const exits = [{ dir: 'left', x: 0, y: 470, label: '往左的出口' }, { dir: 'right', x: 2000, y: 470, label: '往右的出口' }];
const codes = (ctx, level) => MapCheck.room(ctx).filter(i => !level || i.level === level).map(i => i.code);

test('乾淨的位置沒有問題', () => {
  assert.deepEqual(MapCheck.room(room([{ x: 1000 }])), []);
  assert.deepEqual(codes(room([{ x: 1000 }], { exits: [exits[0]] })), [], '只有一邊進得來、另一邊是空的');
});

test('守衛房、超出房間、太矮、很矮', () => {
  assert.deepEqual(codes(room([{ x: 1000 }], { guard: true }), 'red'), ['guard']);
  assert.deepEqual(codes(room([{ x: 10 }]), 'red'), ['outside']);
  assert.deepEqual(codes(room([{ x: 1990 }]), 'red'), ['outside']);
  assert.deepEqual(codes(room([{ x: 1000, top: 440 }]), 'red'), ['short']);
  assert.deepEqual(codes(room([{ x: 1000, top: 370 }]), 'yellow'), ['jumpable']);
});

test('盡頭已經有石牆：再放一道會疊兩道', () => {
  assert.ok(codes(room([{ x: 70 }], { edgeSides: [{ right: false, top: 0 }] }), 'red').includes('edge'));
  assert.ok(codes(room([{ x: 1930 }], { edgeSides: [{ right: true, top: 0 }] }), 'red').includes('edge'));
  assert.ok(!codes(room([{ x: 300 }], { edgeSides: [{ right: false, top: 0 }] })).includes('edge'));
});

test('壓在缺口、上下通路、左右出口、門、落點、存檔燈、寶箱、怪、機關上', () => {
  const at = extra => codes(room([{ x: 1000 }], extra));
  assert.deepEqual(at({ gaps: [{ from: 1010, to: 1200 }] }), ['gap']);
  assert.deepEqual(at({ holes: [{ from: 900, to: 980, label: '上面的通路' }] }), ['hole']);
  assert.deepEqual(codes(room([{ x: 100 }], { exits }), 'red').filter(c => c === 'exit'), ['exit']);
  assert.deepEqual(at({ doors: [{ x: 1040, y: 470, label: '門' }] }).slice(0, 1), ['door']);
  assert.ok(at({ landings: [{ x: 1030, y: 470, label: '隔壁' }] }).includes('landing'));
  assert.deepEqual(at({ lamp: 1050 }), ['lamp']);
  assert.deepEqual(at({ chests: [{ x: 960, y: 470 }] }), ['chest']);
  assert.deepEqual(at({ mobs: [{ x: 1020, kind: 'skeleton' }] }), ['mob']);
  assert.deepEqual(at({ targets: [{ type: 'lever', x: 1030, y: 470 }] }), ['thing']);
  /* 高台上的東西，只到一半的牆蓋不到 */
  assert.ok(!codes(room([{ x: 1000, top: 300 }], { chests: [{ x: 1000, y: 250 }] })).includes('chest'));
});

test('整面牆把路切成兩半、把東西關在進不去的那一邊', () => {
  assert.deepEqual(codes(room([{ x: 1000 }], { exits }), 'red'), ['split']);
  const locked = codes(room([{ x: 1000 }], { exits: [exits[0]], chests: [{ x: 1500, y: 470 }], targets: [{ type: 'chest', x: 1500, y: 470 }] }), 'red');
  assert.deepEqual(locked, ['unreachable']);
  assert.deepEqual(codes(room([{ x: 1000 }], { exits: [exits[0]], mobs: [{ x: 1600, kind: 'imp' }] }), 'red'), ['unreachable'], '打不到的怪');
  assert.deepEqual(codes(room([{ x: 1000 }], { exits: [exits[1]], lamp: 400 }), 'red'), ['unreachable']);
  const text = MapCheck.room(room([{ x: 1000 }], { exits }))[0].text;
  assert.match(text, /往左的出口.*往右的出口/);
});

test('繞得過去的牆不算切斷：很矮、或附近有高石台', () => {
  assert.ok(!codes(room([{ x: 1000, top: 360 }], { exits })).includes('split'));
  const high = { exits, ledges: [{ x1: 800, x2: 940, top: 250 }] };
  assert.deepEqual(codes(room([{ x: 1000, top: 260 }], high)), ['climb']);
  assert.ok(codes(room([{ x: 1000, top: 260 }], { exits }), 'red').includes('split'), '沒有石台就跳不過');
  assert.ok(codes(room([{ x: 1000 }], high), 'red').includes('split'), '整面牆有石台也過不去');
});

test('兩道牆疊在一起', () => {
  assert.deepEqual(codes(room([{ x: 1000 }, { x: 1020 }])), ['stack']);
});

test('整份資料：格式、找不到的房、沒套上與指紋不同、Castle.check', () => {
  const data = { nowhere: { base: '00000000', edits: [{ op: 'add', kind: 'wall', id: 'x', to: { x: 1, top: 0, art: 'stone' } }] } };
  const out = MapCheck.data(data, {
    validate: d => MapEdits.validate(d), known: () => false,
    report: [{ room: 'a', kind: 'skipped', reason: '找不到原本那一座石台' }, { room: 'b', kind: 'stale', reason: '這間後來有變，請再看一次' }]
  });
  assert.deepEqual(out.map(i => [i.level, i.code]), [['red', 'format'], ['red', 'room'], ['yellow', 'skipped'], ['yellow', 'stale']]);
  assert.match(out[2].text, /要再看一次/);
  const castle = MapCheck.castle(['斷路：pro-01/court.x → 不存在的房 zz', '待辦清單過期']);
  assert.deepEqual(castle.map(i => [i.level, i.code, i.room]), [['red', 'castle', 'court'], ['red', 'castle', undefined]]);
});

test('盡頭石牆旁邊只剩一條縫、機關位置看不到：提醒', () => {
  assert.deepEqual(codes(room([{ x: 130 }], { edgeSides: [{ right: false, top: 0 }] })), ['edge-near']);
  assert.deepEqual(codes(room([{ x: 1000 }], { hidden: true })), ['unchecked']);
  assert.deepEqual(codes(room([{ x: 1000 }], { hidden: true, exits })), ['split'], '已經有紅色就不重複提醒');
  assert.deepEqual(codes(room([{ x: 1000, top: 370 }], { hidden: true })), ['jumpable'], '跳得過的不提醒');
});

test('跳得過的高度：160 過、180 不過；提示不露出英文代號', () => {
  assert.ok(!codes(room([{ x: 1000, top: 310 }], { exits })).includes('split'));
  assert.ok(codes(room([{ x: 1000, top: 290 }], { exits }), 'red').includes('split'));
  const say = top => MapCheck.room(room([{ x: 1000, top }]))[0].text;
  assert.match(say(310), /很難跳/); assert.match(say(330), /跳得過去/);
  for (const type of ['hourglass', 'ctl', 'c1stone', 'hall-nest', 'giant-spot', 'fr-guard-door'])
    for (const i of MapCheck.room(room([{ x: 1000 }], { exits: [exits[0]], targets: [{ type, x: 1010, y: 470 }, { type, x: 1500, y: 470 }] }))) assert.doesNotMatch(i.text, /[a-wyz]{2}/, i.text);
});

test('格式：指紋一定要是文字；重套之前會先復原，牆不會越疊越多', () => {
  const edit = { op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 500, top: 0, art: 'stone' } };
  assert.equal(MapEdits.validate({ r: { base: ['0123abcd'], edits: [edit] } }).length, 1);
  const rooms = { r: { width: 1000, things: [{ type: 'lamp', id: 'a', x: 1 }] } }, data = { r: { base: MapEdits.fingerprint(rooms.r), edits: [edit] } };
  MapEdits.apply(rooms, data); MapEdits.apply(rooms, data);
  assert.equal(rooms.r.things.length, 2);
  MapEdits.apply(rooms, {});
  assert.deepEqual(rooms.r, { width: 1000, things: [{ type: 'lamp', id: 'a', x: 1 }] });
});
