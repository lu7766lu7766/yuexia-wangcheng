/* 地圖編輯器：任何怪、自己放的寶箱與道具、機關的調整值（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { MapEdits } = require('../map-edits.js');
const { EditLoot } = require('../js/fields/edit-loot-rules.js');
const { GEAR } = require('../tools/map-edit/gear-list.cjs');
MapEdits.gear = GEAR;

const course = () => ({
  width: 3000, foes: ['skeleton'], gaps: [], steps: [],
  things: [
    { type: 'run-course', id: 'course', waves: [{ zone: [0, 400], mobs: [[600, 'skeleton', false]] }] },
    { type: 'run-cache', id: 'c', x: 600 }, { type: 'run-cache', id: 'flagged', x: 900, flag: 'gate' },
    { type: 'run-spikes', id: 's', x1: 1200, x2: 1280, top: 470 },
    { type: 'run-mover', id: 'm', x1: 1500, x2: 1600, top: 250, to: { x: 200 } },
    { type: 'run-blade', id: 'b', x: 2000 }],
});
const plain = v => JSON.parse(JSON.stringify(v)), thing = (room, id) => room.things.find(t => t.id === id);
const pack = (room, edits, key = 'r') => ({ [key]: { base: MapEdits.fingerprint(room), edits } });
const apply = (room, edits) => {
  const data = pack(room, edits);
  assert.deepEqual(MapEdits.validate(data), [], JSON.stringify(edits));
  MapEdits.apply({ r: room }, data);
  return MapEdits.report.filter(r => r.room === 'r').map(r => r.reason);
};
const chest = (more = {}) => ({ type: 'edit-chest', x: 700, y: 470, scraps: 5, moon: 1, gear: 'w-builder-5', heal: true, ...more });
const add = (id, to) => ({ op: 'add', kind: 'thing', id, to });

test('這間沒有的怪種也能放：補進 foes，還原就拿掉', () => {
  const room = course(), was = plain(room), foes = room.foes;
  assert.deepEqual(apply(room, [
    { op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind: 'merman', elite: false } },
    { op: 'move', kind: 'mob', at: { wave: 0, i: 0, x: 600, kind: 'skeleton' }, to: { x: 600, kind: 'portrait', elite: false } },
  ]), []);
  assert.deepEqual([...room.foes].sort(), ['merman', 'portrait', 'skeleton']);
  assert.deepEqual(foes, ['skeleton'], '原本那一份清單沒被改');
  assert.deepEqual(MapEdits.original(room).foes, ['skeleton']);
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
  assert.equal(room.foes, foes);
});

test('每一種怪都認得；亂寫的怪種整份不收', () => {
  for (const kind of MapEdits.MOBS) assert.deepEqual(MapEdits.validate(pack(course(), [{ op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind, elite: false } }])), [], kind);
  for (const kind of ['dragon', '__proto__', 'constructor'])
    assert.equal(MapEdits.validate(pack(course(), [{ op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind, elite: false } }])).length, 1, kind);
});

test('寶箱和道具：做出來的樣子、還原、存出來讀得回一樣', () => {
  const room = course(), was = plain(room);
  const edits = [add('edit-chest-abc123', chest()), add('edit-item-def456', { type: 'edit-item', x: 800, y: 360, item: 'scraps', n: 3 })];
  assert.deepEqual(apply(room, edits), []);
  assert.deepEqual(plain(thing(room, 'edit-chest-abc123')), { type: 'edit-chest', id: 'edit-chest-abc123', x: 700, base: 470, loot: { scraps: 5, moon: 1, gear: 'w-builder-5', heal: true } });
  assert.deepEqual(plain(thing(room, 'edit-item-def456')), { type: 'edit-item', id: 'edit-item-def456', x: 800, base: 360, item: 'scraps', n: 3 });
  const text = MapEdits.serialize(pack(room, edits));
  assert.deepEqual(JSON.parse(text).r.edits, edits);
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
});

test('寶箱和道具的壞資料一律不收', () => {
  const bad = (id, to) => MapEdits.validate(pack(course(), [add(id, to)]));
  const chests = [
    chest({ scraps: 0, moon: 0, gear: '', heal: false }), chest({ scraps: 41 }), chest({ scraps: -1 }), chest({ scraps: 1.5 }), chest({ scraps: '5' }),
    chest({ moon: 4 }), chest({ heal: 1 }), chest({ gear: 'nothing' }), chest({ gear: 'o11' }), chest({ gear: 'b-moon' }), chest({ gear: 'o3' }),
    chest({ gear: 'a-cairn' }), chest({ gear: 'o0' }), chest({ gear: 'any:0' }), chest({ gear: 'any:9' }), chest({ gear: '__proto__' }), chest({ gear: 5 }),
    chest({ extra: 1 }), (({ heal, ...rest }) => rest)(chest()), chest({ x: 1e9 }), chest({ flag: 'bridge' }),
    JSON.parse('{"type":"edit-chest","x":700,"y":470,"scraps":5,"moon":0,"gear":"","heal":true,"__proto__":{"a":1}}'),
  ];
  for (const to of chests) assert.equal(bad('edit-chest-abc', to).length, 1, JSON.stringify(to));
  const item = more => ({ type: 'edit-item', x: 700, y: 470, item: 'heal', n: 1, ...more });
  for (const to of [item({ item: 'key' }), item({ item: 'airJump' }), item({ item: '__proto__' }), item({ item: 'constructor' }), item({ n: 2 }),
    item({ item: 'scraps', n: 11 }), item({ item: 'scraps', n: 0 }), item({ item: 'moon', n: 3 }), item({ extra: 1 })])
    assert.equal(bad('edit-item-abc', to).length, 1, JSON.stringify(to));
  for (const id of ['edit-chest-', 'edit-1', 'edit-item-abc', 'edit-chest-' + 'a'.repeat(13), 'c', 'edit-chest-AB'])
    assert.equal(bad(id, chest()).length, 1, id);
  for (const type of ['__proto__', 'constructor', 'run-wall', 'pedestal']) assert.equal(bad('edit-x-1', { type, x: 1, y: 470 }).length, 1, type);
  /* 存檔只認代號：兩間房不可以用同一個 */
  const a = course(), b = course();
  const two = { ...pack(a, [add('edit-chest-same', chest())], 'a'), ...pack(b, [add('edit-chest-same', chest())], 'b') };
  assert.equal(MapEdits.validate(two).length, 1);
  /* 新寶箱不能用「搬」或「藏」改（新增的那一項直接改就好） */
  assert.ok(MapEdits.validate(pack(course(), [{ op: 'hide', kind: 'thing', id: 'edit-chest-abc', type: 'edit-chest', at: { x: 1, y: 470 } }])).length);
});

test('原有的跑圖房寶箱：沒跟主線連動的可以改內容，扣著的不行', () => {
  const room = course();
  const move = (id, x) => ({ op: 'move', kind: 'thing', id, type: 'run-cache', at: { x, y: 470 }, to: { x, y: 470, scraps: 0, moon: 2, gear: 'any:2', heal: false } });
  const why = apply(room, [move('c', 600), move('flagged', 900)]);
  assert.equal(why.length, 1); assert.match(why[0], /主線/);
  assert.deepEqual(plain(thing(room, 'c').loot), { scraps: 0, moon: 2, gear: 'any:2', heal: false });
  assert.equal(thing(room, 'flagged').loot, undefined);
  const half = { op: 'move', kind: 'thing', id: 'c', type: 'run-cache', at: { x: 600, y: 470 }, to: { x: 600, y: 470, scraps: 3 } };
  assert.equal(MapEdits.validate(pack(course(), [half])).length, 1, '內容要四樣一起寫');
  /* 其他關卡寶箱不能改內容 */
  assert.equal(MapEdits.validate(pack(course(), [{ ...move('c', 600), type: 'run-reward' }])).length, 1);
});

test('機關調整值：新增的與原有的都能改，原本的物件不動，舊資料照樣收', () => {
  const room = course(), was = plain(room), mover = thing(room, 'm'), to = mover.to;
  assert.deepEqual(apply(room, [
    { op: 'move', kind: 'thing', id: 's', type: 'run-spikes', at: { x: 1200, y: 470 }, to: { x: 1200, y: 470, w: 140, off: 2, on: .6 } },
    { op: 'move', kind: 'thing', id: 'm', type: 'run-mover', at: { x: 1500, y: 250 }, to: { x: 1500, y: 250, dx: 0, dy: -100, period: 3.5, w: 120 } },
    { op: 'move', kind: 'thing', id: 'b', type: 'run-blade', at: { x: 2000, y: 470 }, to: { x: 2000, y: 470, arc: 28, period: 2 } },
    add('edit-run-spikes-1', { type: 'run-spikes', x: 300, y: 470, w: 60, off: 1.8 }),
    add('edit-run-mover-1', { type: 'run-mover', x: 2300, y: 300, w: 90, dx: 100, dy: 0 }),
  ]), []);
  assert.deepEqual(plain(thing(room, 's')), { type: 'run-spikes', id: 's', x1: 1200, x2: 1340, top: 470, off: 2, on: .6 });
  assert.deepEqual(plain(thing(room, 'm')), { type: 'run-mover', id: 'm', x1: 1500, x2: 1620, top: 250, to: { x: 0, top: 150 }, period: 3.5 });
  assert.deepEqual(plain(thing(room, 'b')), { type: 'run-blade', id: 'b', x: 2000, arc: 28, period: 2 });
  assert.equal(thing(room, 'edit-run-spikes-1').off, 1.8);
  assert.equal('period' in thing(room, 'edit-run-mover-1'), false, '沒寫的欄位照零件原本的值');
  assert.equal(mover.to, to); assert.deepEqual(to, { x: 200 });
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
  const bad = (type, id, more) => MapEdits.validate(pack(course(), [{ op: 'move', kind: 'thing', id, type, at: { x: 1, y: 470 }, to: { x: 1, y: 470, ...more } }])).length;
  for (const more of [{ off: .1 }, { off: 9 }, { off: 1.25 }, { off: '2' }, { on: 0 }, { w: 4000 }, { arc: 10 }, { period: 2 }, { flag: 'x' }, { off: NaN }])
    assert.equal(bad('run-spikes', 's', more), 1, JSON.stringify(more));
  assert.equal(bad('run-blade', 'b', { arc: 90 }), 1);
  assert.equal(bad('run-blade', 'b', { period: .2 }), 1);
  assert.equal(bad('run-lamp', 'l', { w: 100 }), 1);
  assert.equal(bad('candle', 'a', { off: 2 }), 1);
});

test('可調值：讀得到現在的值，只記調過的那幾個', () => {
  const mover = { type: 'run-mover', x1: 0, x2: 100, top: 300, to: { x: 50 } };
  assert.deepEqual(MapEdits.values(mover), { w: 100, dx: 50, dy: 0, period: 2.2 });
  assert.deepEqual(MapEdits.changes(mover, { ...mover, period: 3 }), { period: 3 });
  assert.deepEqual(MapEdits.changes(mover, mover), {});
  const cache = { type: 'run-cache', x: 1 };
  assert.deepEqual(MapEdits.values(cache), EditLoot.CACHE);
  assert.deepEqual(MapEdits.changes(cache, { ...cache, loot: { ...EditLoot.CACHE, moon: 1 } }), { ...EditLoot.CACHE, moon: 1 });
  const src = fs.readFileSync(path.join(__dirname, '..', 'js/fields/zone-city-run.js'), 'utf8');
  assert.equal(EditLoot.CACHE.scraps, +/CITY_CACHE_SCRAPS=(\d+)/.exec(src)[1], '原本寶箱的碎片數要跟零件一致');
});

test('可以放的裝備：怪身上會掉的才行；守衛專屬、章節、房間與里程碑獎勵都不行', () => {
  const ids = EditLoot.pool(GEAR).map(g => g.id);
  for (const id of ['o1', 'b-wind', 'c-fire', 'a-frost', 'w-builder-1', 'w-builder-5']) assert.ok(ids.includes(id), id);
  for (const g of GEAR) if (g.ch || g.base || g.room || g.how || !g.drop) assert.ok(!ids.includes(g.id), g.id);
  for (const id of ['o11', 'b-star', 'c-phoenix', 'a-crown', 'a-compass', 'o15']) assert.ok(!ids.includes(id), id);
  assert.deepEqual(EditLoot.rares(GEAR), [1, 2, 3]);
});

test('指定別職業的武器：換成同一階、自己能用的；不會拿到空的', () => {
  for (const g of EditLoot.pool(GEAR)) for (const job of ['builder', 'mechanic', 'appraiser']) {
    const got = EditLoot.pickGear(g.id, GEAR, job, []);
    assert.ok(got && (!got.job || got.job === job), g.id + ' ' + job);
    assert.equal(got.rare, g.rare);
    assert.equal(got.slot, g.slot);
    if (!g.job || g.job === job) assert.equal(got.id, g.id);
    /* 全部都有了也照樣給得出一件（重複的由 gainLoot 折成碎片） */
    assert.ok(EditLoot.pickGear(g.id, GEAR, job, GEAR.map(x => x.id)));
  }
  assert.equal(EditLoot.pickGear('w-builder-2', GEAR, 'mechanic', []).id, 'w-mechanic-2', '同款編號優先');
  for (const rare of [1, 2, 3]) for (const job of ['builder', 'mechanic', 'appraiser']) for (const r of [0, .5, .999]) {
    const got = EditLoot.pickGear('any:' + rare, GEAR, job, [], () => r);
    assert.equal(got.rare, rare); assert.ok(!got.job || got.job === job); assert.ok(EditLoot.eligible(got));
  }
  const all = EditLoot.pool(GEAR, 1).filter(g => !g.job || g.job === 'builder'), keep = all.at(-1);
  assert.equal(EditLoot.pickGear('any:1', GEAR, 'builder', all.filter(g => g !== keep).map(g => g.id)).id, keep.id, '還沒有的優先');
  assert.equal(EditLoot.pickGear('', GEAR, 'builder'), null);
  assert.ok(EditLoot.pickGear('o11', GEAR, 'builder'), '後來改成不能放的那件：換同階隨機一件');
});

test('編輯器加的寶箱和道具紀錄：存檔清理、合併都留著，舊資料照舊', () => {
  const box = { console }, vm = require('node:vm');
  vm.createContext(box);
  const src = fs.readFileSync(path.join(__dirname, '..', 'js/rooms/castle.js'), 'utf8');
  const head = ['const castleOkId', 'const castleNow', 'const castleList', 'const castleChests', 'const castleCount']
    .map(n => src.indexOf(n));
  assert.ok(head.every(i => i > 0));
  vm.runInContext(src.slice(head[0], head[4]) + ';globalThis.out={castleChests,castleList}', box);
  const { castleChests } = box.out, own = ['rampart-cache'];
  assert.deepEqual([...castleChests(['rampart-cache', 'edit-chest-ab12', 'edit-item-cd34', 'made-up', 'edit-chest-' + 'a'.repeat(20), 'edit-wall-1', 'edit-chest-ab12', 7], own)],
    ['rampart-cache', 'edit-chest-ab12', 'edit-item-cd34']);
  for (const id of ['edit-chest-abcdefghijkl', 'edit-item-abcdefghijkl']) assert.match(id, /^[\w-]{1,24}$/, '讀存檔比大地圖早的那條路也要收得下');
});

const { MapCheck } = require('../tools/map-edit/check.js');
const blank = more => ({ key: 'r', width: 3000, steps: [], gaps: [], exits: [], holes: [], landings: [], lamp: null, loot: [], presses: [], walls: [], traps: [], ...more });

test('挑地方的怪只提醒：魚人要水、畫中人要牆、蜘蛛要石台', () => {
  const why = (kind, more, m = {}) => MapCheck.habitat(blank(more), { x: 1000, kind, ...m });
  assert.match(why('merman'), /水/); assert.equal(why('merman', { gaps: [{ from: 1100, to: 1250 }] }), '');
  assert.equal(why('merman', { homes: new Set(['merman']) }), '');
  assert.match(why('portrait'), /牆/); assert.equal(why('portrait', { walls: [{ x: 1080 }] }), '');
  assert.match(why('spider', {}, { top: 300 }), /石台/); assert.equal(why('spider', { steps: [{ x1: 900, x2: 1100, top: 250 }] }, { top: 300 }), '');
  assert.equal(why('skeleton'), '');
  const out = MapCheck.mobs(blank({ waves: [{ zone: [0, 100], mobs: [{ x: 1000, kind: 'merman', elite: false, i: 0 }] }] }));
  assert.deepEqual(out.filter(i => i.code === 'mob-habitat').map(i => i.level), ['yellow']);
});

test('寶箱道具不壓出入口、不跟要按上的擠在一起', () => {
  const codes = more => MapCheck.loot(blank(more)).map(i => i.code);
  const box = x => ({ type: 'edit-chest', id: 'edit-chest-a', x, y: 470 });
  assert.deepEqual(codes({ loot: [box(1500)] }), []);
  assert.deepEqual(codes({ loot: [box(100)], landings: [{ x: 80, y: 470, label: '甲' }], exits: [{ dir: 'left', y: 470, label: '往左的出口' }] }), ['loot-landing', 'loot-exit']);
  assert.deepEqual(codes({ loot: [box(500)], lamp: 540 }), ['loot-lamp']);
  assert.deepEqual(codes({ loot: [box(600)], presses: [{ id: 'c', x: 660, y: 470 }, { id: 'edit-chest-a', x: 600, y: 470 }] }), ['loot-crowd']);
  assert.deepEqual(codes({ loot: [box(600)], presses: [{ id: 'c', x: 660, y: 250 }] }), []);
});

test('地刺太寬又縮得太短是紅的', () => {
  const codes = (w, off) => MapCheck.traps(blank({ traps: [{ type: 'run-spikes', id: 's', x1: 1000, x2: 1000 + w, off }] })).map(i => i.code);
  assert.deepEqual(codes(80, .8), []); assert.deepEqual(codes(300, 2), []);
  assert.deepEqual(codes(300, 1), ['spikes-slow']); assert.deepEqual(codes(400, 1.4), ['spikes-slow']);
});

test('畫中人掛在牆上、蜘蛛倒掛：不算浮在半空', () => {
  const ctx = kind => ({ ...blank({ mobs: [{ x: 1000, kind, top: 300, i: 0 }] }), rise: 0, posts: [], beds: [], floats: [], bridges: [], frames: [] });
  for (const kind of ['portrait', 'spider']) assert.deepEqual(MapCheck.terrain(ctx(kind)).filter(i => i.code === 'float-mob'), [], kind);
  assert.equal(MapCheck.terrain(ctx('skeleton')).filter(i => i.code === 'float-mob').length, 1);
});

test('寶箱道具疊在陷阱上要提醒', () => {
  const out = MapCheck.loot(blank({ loot: [{ type: 'edit-item', id: 'edit-item-a', x: 1040, y: 470 }], traps: [{ type: 'run-spikes', id: 's', x1: 1000, x2: 1080 }] }));
  assert.deepEqual(out.map(i => i.level + ':' + i.code), ['yellow:loot-trap']);
});
