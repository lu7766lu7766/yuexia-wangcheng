/* 地圖編輯器：解謎房、主幹房的怪（用 set 寫是哪一組）與東西的格式、套用、復原（不開瀏覽器）。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { MapEdits } = require('../map-edits.js');
require('../tools/map-edit/check.js');
const { describe } = require('../tools/map-edit/things.js');

const plain = v => JSON.parse(JSON.stringify(v));
const room = more => ({
  width: 2000, foes: ['skeleton'], gaps: [], steps: [{ x1: 400, x2: 600, top: 340 }],
  mobs: [[700, 'skeleton', false], [900, 'imp', true, { top: 200 }]],
  ambush: { title: '伏擊', mobs: [[1000, 'skeleton']], wave2: [[1100, 'imp', false]] },
  things: [
    { type: 'keeper', id: 'keeper', x: 1150, lines: ['a'] }, { type: 'prop', id: 'p', x: 500, base: 340, labelY: 200 }, { type: 'hallchest', id: 'h', x: 300, sign: 420 },
    { type: 'zone-sign', id: 's', x: 1500 }, { type: 'mirror', id: 'm', x: 800, y: 300 }, { type: 'map-ambush', id: 'am', x: 900, mobs: [[1300, 'imp']] }],
  ...more
});
const apply = (r, edits) => {
  const data = { r: { base: MapEdits.fingerprint(r), edits } };
  assert.deepEqual(MapEdits.validate(data), [], JSON.stringify(edits));
  return MapEdits.apply({ r }, data).map(x => x.reason);
};
const move = (set, i, x, kind, to) => ({ op: 'move', kind: 'mob', at: { set, i, x, kind }, to: { x: x + 40, kind, elite: false, ...to } });

test('每一組怪都搬得動；順序、標題和原本的資料都沒動到，復原一模一樣', () => {
  const r = room({ afterMobs: { when: 'x', mobs: [[1400, 'skeleton', false]] }, wave2: [[1200, 'imp']] }), was = plain(r), kept = [r.mobs, r.ambush, r.afterMobs, r.things, r.things[5]];
  assert.deepEqual(apply(r, [
    move('mobs', 1, 900, 'imp', { elite: true, top: 250 }), move('after', 0, 1400, 'skeleton'), move('ambush', 0, 1000, 'skeleton', { top: 340 }),
    move('ambush2', 0, 1100, 'imp'), move('wave2', 0, 1200, 'imp'), move('thing:am', 0, 1300, 'imp')]), []);
  assert.deepEqual(plain(r.mobs), [[700, 'skeleton', false], [940, 'imp', true, { top: 250 }]]);
  assert.deepEqual(plain(r.ambush), { title: '伏擊', mobs: [[1040, 'skeleton', false, { top: 340 }]], wave2: [[1140, 'imp', false]] });
  assert.deepEqual(plain([r.afterMobs, r.wave2, r.things[5].mobs]), [{ when: 'x', mobs: [[1440, 'skeleton', false]] }, [[1240, 'imp', false]], [[1340, 'imp', false]]]);
  assert.deepEqual(plain(kept), [was.mobs, was.ambush, was.afterMobs, was.things, was.things[5]], '原本的物件沒被改');
  MapEdits.revert({ r }, 'r');
  assert.deepEqual(plain(r), was);
  assert.equal(r.ambush, kept[1]);
});

test('進房就在的怪可以換種類、拿掉（只標記，編號不動）、加在最後', () => {
  const r = room(), was = plain(r);
  assert.deepEqual(apply(r, [
    move('mobs', 0, 700, 'skeleton', { kind: 'raven', elite: true }), { op: 'delete', kind: 'mob', at: { set: 'mobs', i: 1, x: 900, kind: 'imp' } },
    { op: 'add', kind: 'mob', set: 'mobs', to: { x: 1500, kind: 'imp', elite: false } }]), []);
  assert.deepEqual(plain(r.mobs), [[740, 'raven', true], [900, 'imp', true, { top: 200, off: true }], [1500, 'imp', false]]);
  assert.ok(r.foes.includes('raven'), '圖會先載好');
  MapEdits.revert({ r }, 'r'); assert.deepEqual(plain(r), was);
});

test('跟進度連動的怪：不能換種類、不能拿掉；有解完謎才出現的怪時不能再加（重生編號會錯位）', () => {
  const court = room({ mobWhen: () => true });
  assert.match(apply(court, [{ op: 'delete', kind: 'mob', at: { set: 'mobs', i: 0, x: 700, kind: 'skeleton' } }])[0], /只能搬位置/);
  assert.match(apply(court, [move('mobs', 0, 700, 'skeleton', { elite: true })])[0], /只能搬位置/);
  assert.deepEqual(apply(court, [move('mobs', 0, 700, 'skeleton')]), []);
  const after = room({ afterMobs: { mobs: [[1400, 'skeleton']] } });
  assert.match(apply(after, [{ op: 'add', kind: 'mob', set: 'mobs', to: { x: 1500, kind: 'imp', elite: false } }])[0], /不能再加怪/);
  const guard = room({ arena: [100, 900] });
  for (const e of [move('mobs', 0, 700, 'skeleton'), { op: 'move', kind: 'thing', id: 'keeper', type: 'keeper', at: { x: 1150, y: 470 }, to: { x: 1190, y: 470 } }])
    assert.match(apply(guard, [e])[0], /不能在這裡改/);
});

test('東西：高度寫進對的欄位、跟著走的欄位一起走、只立在地面的不能搬高', () => {
  const r = room(), was = plain(r), t = id => plain(r.things.find(o => o.id === id));
  const thing = (id, type, at, to) => ({ op: 'move', kind: 'thing', id, type, at, to });
  assert.deepEqual(apply(r, [
    thing('keeper', 'keeper', { x: 1150, y: 470 }, { x: 500, y: 340 }), thing('p', 'prop', { x: 500, y: 340 }, { x: 540, y: 470 }),
    thing('h', 'hallchest', { x: 300, y: 470 }, { x: 340, y: 470 }), thing('s', 'zone-sign', { x: 1500, y: 258 }, { x: 1500, y: 200 })]), []);
  assert.deepEqual(t('keeper'), { type: 'keeper', id: 'keeper', x: 500, lines: ['a'], base: 340 });
  assert.deepEqual(t('p'), { type: 'prop', id: 'p', x: 540, base: 470, labelY: 330 });
  assert.deepEqual(t('h'), { type: 'hallchest', id: 'h', x: 340, sign: 460 });
  assert.equal(t('s').y, 200);
  MapEdits.revert({ r }, 'r'); assert.deepEqual(plain(r), was);
  const bad = e => assert.notDeepEqual(MapEdits.validate({ r: { base: '0123abcd', edits: [e] } }), [], JSON.stringify(e));
  bad(thing('h', 'hallchest', { x: 300, y: 470 }, { x: 340, y: 300 }));
  bad(thing('m', 'mirror', { x: 800, y: 300 }, { x: 840, y: 300 }));
  bad({ op: 'add', kind: 'thing', id: 'edit-keeper-1', to: { type: 'keeper', x: 800, y: 470 } });
  bad({ op: 'hide', kind: 'thing', id: 'keeper', type: 'keeper', at: { x: 1150, y: 470 } });
});

test('格式：亂寫的組別、伏擊的怪換種類或刪除都不收；存出來讀得回一樣；清單上講得清楚', () => {
  const edits = [move('mobs', 0, 700, 'skeleton'), move('thing:am', 0, 1300, 'imp'), { op: 'add', kind: 'mob', set: 'mobs', to: { x: 1500, kind: 'imp', elite: false } }];
  const data = { r: { base: '0123abcd', edits } };
  assert.deepEqual(MapEdits.validate(data), []);
  assert.deepEqual(JSON.parse(MapEdits.serialize(data)), data);
  for (const e of [move('boss', 0, 700, 'skeleton'), move('thing:', 0, 700, 'skeleton'), move('ambush', 0, 700, 'skeleton', { kind: 'imp' }),
    { op: 'delete', kind: 'mob', at: { set: 'after', i: 0, x: 700, kind: 'skeleton' } }, { ...edits[2], set: 'ambush' }, { ...edits[0], at: { ...edits[0].at, wave: 0 } }])
    assert.notDeepEqual(MapEdits.validate({ r: { base: '0123abcd', edits: [e] } }), [], JSON.stringify(e));
  assert.match(describe(edits[0]), /進房就在/);
});
