/* 地圖編輯器 T-98 驗收退回的幾條（不開瀏覽器）：浮空分紅黃、蒸汽口與輸送帶看整段、過關必需的搬不過門、垂掛的框、壞掉的修改不會停住遊戲。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
globalThis.window = globalThis; /* locked.js 只掛在 window 上 */
const { MapEdits } = globalThis.MapEdits ? globalThis : Object.assign(globalThis, require('../map-edits.js'));
const { EDIT_MOVABLE } = Object.assign(globalThis, require('../js/fields/edit-movable.js'));
require('../tools/map-edit/locked.js');
const { MapCheck } = require('../tools/map-edit/check.js');
const { describe } = require('../tools/map-edit/things.js');

/* 假的一間房：只給檢查會問到的東西 */
const ROOM = { width: 2400, gaps: [], steps: [], things: [] };
Object.assign(globalThis, {
  ZONES: { rooms: {} }, Passage: { isPass: () => false }, FIELD_LADDER: { width: 96 },
  Castle: { openings: () => [], zoneOf: () => 'z', zone: () => ({ rooms: {}, start: '' }) },
});
const context = (room, more) => { ZONES.rooms.r = { ...ROOM, ...room }; return { ...MapCheck.context('r'), ...more }; };
const red = list => list.filter(i => i.level === 'red').map(i => i.code), yellow = list => list.filter(i => i.level === 'yellow').map(i => i.code);

const step = { x1: 500, x2: 700, top: 360 };
/* 腳下的石台搬走之後，這個東西冒出什麼 */
const lifted = (thing, room = {}) => {
  const things = thing ? [{ id: 't', x: 600, base: 360, ...thing }] : [];
  const before = context({ steps: [step], things, ...room }), now = context({ steps: [{ x1: 1200, x2: 1400, top: 360 }], things, ...room });
  return MapCheck.changed(now, before).filter(i => i.code === 'float');
};

test('腳下的石台搬走：門、鈴、撐柱、書梯、人、把手、獸印石座都是紅的；純擺飾才是黃的；掛著的牌子不算', () => {
  for (const type of ['door', 'zonedoor', 'bird-bell', 'keeper', 'c1mason', 'bell', 'ctl', 'giant-spot', 'giant-call', 'fr-guard-door', 'field-winch', 'chest', 'edit-item', 'lever', 'lamp', 'c1control', 'c1tablet'])
    assert.deepEqual(lifted({ type }).map(i => i.level), ['red'], type);
  assert.deepEqual(lifted({ type: 'field-prop', rock: { x1: 1500, x2: 1600, top: 200 } }).map(i => i.level), ['red'], '撐柱');
  assert.deepEqual(lifted({ type: 'field-ladder', to: 900, h: 220, steps: 2 }).map(i => i.level), ['red'], '書梯');
  assert.deepEqual(lifted(null, { abilityPickup: { x: 600, base: 360 } }).map(i => i.level), ['red'], '獸印石座');
  for (const type of ['prop', 'c1ruin']) assert.deepEqual(lifted({ type }).map(i => i.level), ['yellow'], type);
  assert.deepEqual(lifted({ type: 'candle', base: undefined, y: 360 }).map(i => i.level), ['yellow']);
  assert.deepEqual(lifted({ type: 'c1ruin', say: '倒下的石塔' }).map(i => i.level), ['red'], '按了會說話的不算擺飾');
  for (const more of [{ type: 'zone-sign', y: 200 }, { type: 'c1-sign', base: undefined, floor: 360, y: 210 }]) assert.deepEqual(lifted(more), [], more.type + ' 是掛著的');
});

test('搬到缺口上：人離地 10 也是紅的，貼著地也是紅的；框指向那個東西，不是指向缺口', () => {
  const gaps = [{ from: 800, to: 1000 }], room = base => context({ gaps, things: [{ type: 'keeper', id: 'k', x: base === undefined ? 600 : 900, base: base ?? 470 }] });
  for (const base of [460, 470]) {
    const found = MapCheck.changed(room(base), room()).filter(i => /float|gap-thing/.test(i.code));
    assert.deepEqual(found.map(i => i.level), ['red'], '高度 ' + base);
    assert.match(found[0].text, /老守門人/); assert.equal(found[0].x, 900); assert.equal(found[0].item, undefined);
  }
  const chain = x => context({ gaps, things: [{ type: 'b-scrap', id: 'c', kind: 'chain', x, len: 150 }] });
  assert.deepEqual(MapCheck.changed(chain(900), chain(600)), [], '斷鍊從天花板垂下來，底下是缺口沒關係');
  const gears = x => context({ gaps, things: [{ type: 'b-scrap', id: 'c', x }] });
  assert.deepEqual(yellow(MapCheck.changed(gears(900), gears(600))), ['gap-thing'], '地上的廢齒輪照樣提醒');
});

test('謎題盤面自己畫的石台（supports）也算腳下有東西', () => {
  const room = x => context({ supports: [{ x1: 1223, x2: 1460, top: 168.5 }], things: [{ type: 'run-reward', id: 'c', x, base: x === 1330 ? 168.5 : 169 }] });
  assert.deepEqual(MapCheck.terrain(room(1330)).filter(i => i.code === 'float'), []);
  assert.deepEqual(red(MapCheck.changed(room(1290), room(1330))), []);
  assert.deepEqual(red(MapCheck.changed(room(1100), room(1330))), ['float'], '拖出台子外就擋');
});

const landings = [{ x: 2300, y: 470, label: '「分揀台」' }], exits = [{ dir: 'right', x: 2400, y: 470, label: '往右的出口' }], holes = [{ from: 900, to: 1040, dir: 'down', label: '下面的通路' }];
const long = (type, x1, x2, more) => context({ things: [{ type, id: 's', x1, x2, ...more }], ...more?.room }, { landings, exits, holes, lamp: 1500, lampY: undefined });

test('蒸汽口看整段：蓋住落點、出口、通路、存檔燈都擋；懸空、底下是缺口也擋（跟地刺一樣）', () => {
  const was = long('b-steam', 400, 470), run = (x1, x2, more) => red(MapCheck.changed(long('b-steam', x1, x2, more), was));
  assert.deepEqual(run(2240, 2310), ['trap-landing', 'trap-exit'], '退回時的重現：左端離落點 60，右端蓋在上面');
  assert.deepEqual(run(2200, 2270), []); assert.deepEqual(run(860, 930), ['trap-hole']); assert.deepEqual(run(1450, 1520), ['trap-lamp']);
  assert.deepEqual(run(600, 670, { top: 360 }), ['spikes-float']);
  assert.deepEqual(run(600, 670, { top: 360, room: { steps: [step] } }), []);
  assert.ok(run(600, 670, { room: { gaps: [{ from: 640, to: 760 }] } }).includes('spikes-pit'));
  assert.match(MapCheck.changed(long('b-steam', 2240, 2310), was)[0].text, /^蒸汽口壓在/);
});

test('輸送帶看整段：右端蓋住落點、出口、通路、燈、缺口都擋；沒碰到就不說', () => {
  const was = long('b-belt', 300, 660), run = (x1, x2, more) => red(MapCheck.changed(long('b-belt', x1, x2, more), was));
  assert.deepEqual(run(1900, 2290), ['thing-landing'], '只有右端蓋到落點');
  assert.deepEqual(run(2000, 2360), ['thing-landing', 'thing-exit']); assert.deepEqual(run(560, 920), ['thing-hole']); assert.deepEqual(run(1160, 1520), ['thing-lamp']);
  assert.deepEqual(run(400, 760), []);
  assert.deepEqual(run(400, 760, { room: { gaps: [{ from: 700, to: 780 }] } }), ['gap-thing']);
});

test('缺角的門是過關要用的：門或它的觸發線被搬到石樑另一邊就擋', () => {
  assert.equal(EDIT_MOVABLE['fr-chip'].need, true);
  const wall = { type: 'c1-barrier', id: 'gapwall', x: 820 }, room = x => context({ things: [{ type: 'fr-chip', id: 'chip', x, base: 470, trigger: x + 120 }, wall] });
  const run = x => red(MapCheck.changed(room(x), room(560)));
  assert.deepEqual(run(900), ['thing-crossed'], '整個搬過去'); assert.deepEqual(run(720), ['thing-crossed'], '門還在左邊，觸發線已經過去了'); assert.deepEqual(run(640), []);
});

test('斷鍊、垂掛的擺設：名字和框照真正畫的位置；同一種零件立在地上的不變', () => {
  const look = t => { const l = MapEdits.look(t); return [l.name, !!l.hang, l.box]; };
  assert.deepEqual(look({ type: 'b-scrap', kind: 'chain', x: 1, len: 170 }), ['斷鍊', true, [-20, 0, 20, 194]]);
  assert.deepEqual(look({ type: 'b-scrap', kind: 'chain', x: 1 })[2], [-20, 0, 20, 214]);
  assert.deepEqual(look({ type: 'b-scrap', x: 1 }), ['廢齒輪', false, undefined]);
  assert.deepEqual(['steles', 'nest', 'frames', 'parts'].map(set => look({ type: 'c1-theme', set, x: 1 }).slice(0, 2)), [['刻字碑', false], ['木框石堆', false], ['成排的畫框', true], ['吊著的巨人零件', true]]);
  ZONES.rooms.r = { ...ROOM, things: [{ type: 'b-scrap', id: 'c', kind: 'chain', x: 320, len: 170 }] };
  assert.equal(describe({ op: 'move', kind: 'thing', id: 'c', type: 'b-scrap', at: { x: 320, y: 470 }, to: { x: 400, y: 470 } }, 'r'), '搬動斷鍊　x=320 → x=400');
});

test('高度帶小數的東西左右搬：高度一點都不變', () => {
  const room = { ...ROOM, things: [{ type: 'run-reward', id: 'c', x: 1330, base: 168.5 }] };
  const data = { r: { base: MapEdits.fingerprint(room), edits: [{ op: 'move', kind: 'thing', id: 'c', type: 'run-reward', at: { x: 1330, y: 169 }, to: { x: 1290, y: 169 } }] } };
  assert.deepEqual(MapEdits.validate(data, { r: room }), []);
  assert.deepEqual(MapEdits.apply({ r: room }, data), []);
  assert.deepEqual([room.things[0].x, room.things[0].base], [1290, 168.5]);
});

test('壞掉的修改：缺欄位、空的、型別不對都只略過那一項並記下來，其他項照套、不拋錯、房間不會改一半', () => {
  const fresh = () => ({
    width: 2000, foes: ['skeleton'], gaps: [{ from: 800, to: 900 }], steps: [{ x1: 400, x2: 600, top: 340 }], mobs: [[700, 'skeleton', false]], ambush: { mobs: [[1000, 'skeleton']] },
    things: [{ type: 'run-course', id: 'course', waves: [{ zone: [0, 400], mobs: [[600, 'skeleton', false]] }] }, { type: 'keeper', id: 'k', x: 1150 }, { type: 'run-mover', id: 'm', x1: 1000, x2: 1100, top: 250, to: { x: 50, top: 200 } }] });
  const whole = [
    { op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 1500, top: 0, art: 'stone' } },
    { op: 'move', kind: 'step', at: { x1: 400, x2: 600, top: 340 }, to: { x1: 420, x2: 620, top: 340 } }, { op: 'delete', kind: 'gap', at: { from: 800, to: 900 } },
    { op: 'move', kind: 'mob', at: { set: 'mobs', i: 0, x: 700, kind: 'skeleton' }, to: { x: 720, kind: 'skeleton', elite: false } }, { op: 'delete', kind: 'mob', at: { wave: 0, i: 0, x: 600, kind: 'skeleton' } },
    { op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind: 'skeleton', elite: false } }, { op: 'move', kind: 'wave', wave: 0, at: { x1: 0, x2: 400 }, to: { x1: 20, x2: 420 } },
    { op: 'move', kind: 'thing', id: 'k', type: 'keeper', at: { x: 1150, y: 470 }, to: { x: 1180, y: 470 } },
    { op: 'add', kind: 'thing', id: 'edit-run-mover-1', to: { type: 'run-mover', x: 300, y: 250, w: 100, dx: 50, dy: 0 } },
    { op: 'add', kind: 'thing', id: 'edit-chest-a', to: { type: 'edit-chest', x: 300, y: 470, scraps: 1, moon: 0, gear: [], heal: false } }];
  const good = { op: 'move', kind: 'thing', id: 'm', type: 'run-mover', at: { x: 1000, y: 250 }, to: { x: 1040, y: 250 } };
  const text = r => JSON.stringify(r), run = edits => { const r = fresh(), report = MapEdits.apply({ r }, { r: { base: MapEdits.fingerprint(r), edits } }); return { r, report: report.filter(i => i.index === 0) }; };
  for (const e of whole) assert.deepEqual(run([e]).report, [], '完整的都套得上 ' + text(e));
  const only = text(run([good]).r);
  let n = 0;
  const broken = (e, must) => {
    const { r, report } = run([e, good]); n++;
    if (must) assert.equal(report.length, 1, '要記成略過 ' + text(e));
    if (report.length) { assert.equal(report[0].kind, 'skipped'); assert.ok(report[0].reason); assert.equal(text(r), only, '只有好的那一項套上 ' + text(e)); }
  };
  for (const e of [null, 3, 'x', [], {}, { op: 'move' }, { op: 'move', kind: 'thing' }]) broken(e, true);
  for (const e of whole) for (const k of Object.keys(e)) {
    for (const v of [undefined, null, [], 'x', -1]) broken({ ...e, [k]: v });
    if (k === 'at' || k === 'to') {
      for (const v of [undefined, null, 3, []]) broken({ ...e, [k]: v }, true);
      for (const f of Object.keys(e[k])) for (const v of [undefined, null, 'x', {}]) broken({ ...e, [k]: { ...e[k], [f]: v } });
    }
  }
  assert.ok(n > 300, '試了 ' + n + ' 種');
  for (const entry of [null, {}, 3, { base: 'x' }, { base: 'x', edits: null }, { base: 'x', edits: {} }]) {
    const r = fresh(), was = text(r);
    assert.deepEqual(MapEdits.apply({ r }, { r: entry }).map(i => [i.room, i.kind]), [['r', 'skipped']]); assert.equal(text(r), was);
  }
});
