/* v96 地圖編輯器：怪、寶箱、擺設、陷阱的資料格式、套用／復原、檢查規則（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { MapEdits } = require('../map-edits.js');
const { MapCheck } = require('../tools/map-edit/check.js');
const { describe } = require('../tools/map-edit/things.js');

const course = () => ({
  width: 3000, foes: ['skeleton', 'imp', 'raven'], gaps: [], steps: [{ x1: 500, x2: 700, top: 360 }],
  things: [
    { type: 'run-course', id: 'course', waves: [
      { zone: [0, 400], mobs: [[600, 'skeleton', false], [700, 'imp', true]] },
      { zone: [1000, 1400], mobs: [[1700, 'raven', false, { top: 200 }], [1800, 'skeleton', false]] }] },
    { type: 'candle', id: 'a', x: 300 }, { type: 'run-cache', id: 'c', x: 600, base: 360 },
    { type: 'run-mover', id: 'm', x1: 1000, x2: 1100, top: 250, to: { x: 200, top: 150 } },
    { type: 'run-blade', id: 'b', x: 2000 }],
});
const apply = (room, edits) => {
  const data = { r: { base: MapEdits.fingerprint(room), edits } };
  assert.deepEqual(MapEdits.validate(data), [], JSON.stringify(edits));
  MapEdits.apply({ r: room }, data);
  return MapEdits.report.filter(r => r.room === 'r').map(r => r.reason);
};
const thing = (room, id) => room.things.find(t => t.id === id);
const waves = room => thing(room, 'course').waves.map(w => w.mobs);
const plain = v => JSON.parse(JSON.stringify(v));

test('怪：搬、刪（只標記）、新增排最後；原本的資料一個都沒動到，復原一模一樣', () => {
  const room = course(), was = plain(room), original = thing(room, 'course');
  assert.deepEqual(apply(room, [
    { op: 'move', kind: 'mob', at: { wave: 0, i: 0, x: 600, kind: 'skeleton' }, to: { x: 650, kind: 'raven', elite: true, top: 200 } },
    { op: 'delete', kind: 'mob', at: { wave: 1, i: 0, x: 1700, kind: 'raven' } },
    { op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind: 'imp', elite: false } },
  ]), []);
  assert.deepEqual(plain(waves(room)), [
    [[650, 'raven', true, { top: 200 }], [700, 'imp', true], [900, 'imp', false]],
    [[1700, 'raven', false, { top: 200, off: true }], [1800, 'skeleton', false]]]);
  assert.deepEqual(plain({ ...room, things: [original] }).things[0], was.things[0], '原本的波次沒被改');
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
  assert.equal(thing(room, 'course'), original);
});

test('怪：認不出原本那一隻、沒載入的怪種、不是跑圖房，都跳過並回報', () => {
  const room = course(), was = plain(room);
  const why = apply(room, [
    { op: 'move', kind: 'mob', at: { wave: 0, i: 0, x: 1234, kind: 'skeleton' }, to: { x: 650, kind: 'skeleton', elite: false } },
    { op: 'add', kind: 'mob', wave: 0, to: { x: 900, kind: 'merman', elite: false } },
    { op: 'add', kind: 'mob', wave: 7, to: { x: 900, kind: 'imp', elite: false } },
  ]);
  assert.equal(why.length, 3, why.join());
  assert.deepEqual(plain(waves(room)), plain(was.things[0].waves.map(w => w.mobs)));
  /* 守衛戰與城門前庭的怪（有門前那隻骷髏）不是波次房：不能改 */
  const court = { width: 2000, foes: ['skeleton'], data: {}, mobs: [[500, 'skeleton']], things: [], steps: [], gaps: [] };
  assert.match(apply(court, [{ op: 'delete', kind: 'mob', at: { wave: 0, i: 0, x: 500, kind: 'skeleton' } }])[0], /不能在這裡改/);
  assert.deepEqual(court.mobs, [[500, 'skeleton']]);
});

test('寶箱、陷阱、擺設：搬（移動台兩頭一起、擺錘刀的軸跟著地面）、新增、隱藏，復原一模一樣', () => {
  const room = course(), was = plain(room);
  assert.deepEqual(apply(room, [
    { op: 'move', kind: 'thing', id: 'c', type: 'run-cache', at: { x: 600, y: 360 }, to: { x: 640, y: 360 } },
    { op: 'move', kind: 'thing', id: 'm', type: 'run-mover', at: { x: 1000, y: 250 }, to: { x: 1100, y: 200 } },
    { op: 'move', kind: 'thing', id: 'b', type: 'run-blade', at: { x: 2000, y: 470 }, to: { x: 2000, y: 360 } },
    { op: 'add', kind: 'thing', id: 'edit-decor-1', to: { type: 'run-decor', x: 800, y: 470, name: 'books' } },
    { op: 'hide', kind: 'thing', id: 'a', type: 'candle', at: { x: 300, y: 470 } },
  ]), []);
  assert.deepEqual(plain(thing(room, 'c')), { type: 'run-cache', id: 'c', x: 640, base: 360 });
  assert.deepEqual(plain(thing(room, 'm')), { type: 'run-mover', id: 'm', x1: 1100, x2: 1200, top: 200, to: { x: 200, top: 100 } });
  assert.deepEqual(plain(thing(room, 'b')), { type: 'run-blade', id: 'b', x: 2000, floor: 360, y: -86 });
  assert.deepEqual(plain(thing(room, 'edit-decor-1')), { type: 'run-decor', id: 'edit-decor-1', x: 800, name: 'books' });
  assert.equal(thing(room, 'a'), undefined);
  MapEdits.revert({ r: room }, 'r');
  assert.deepEqual(plain(room), was);
});

test('格式：不認得的欄位、寶箱隱藏、亂取的代號、不合理的值都不收；存出來讀得回一樣', () => {
  const ok = [
    { op: 'add', kind: 'mob', wave: 1, to: { x: 900, kind: 'imp', elite: false, top: 200 } },
    { op: 'delete', kind: 'mob', at: { wave: 0, i: 0, x: 600, kind: 'skeleton' } },
    { op: 'add', kind: 'thing', id: 'edit-candle-1', to: { type: 'candle', x: 800, y: 470 } },
    { op: 'hide', kind: 'thing', id: 'a', type: 'candle', at: { x: 300, y: 470 } },
  ];
  const data = { r: { base: '0123abcd', edits: ok } };
  assert.deepEqual(MapEdits.validate(data), []);
  const text = MapEdits.serialize(data);
  assert.deepEqual(JSON.parse(text), data);
  for (const e of [
    { ...ok[0], code: 'x' }, { ...ok[0], to: { ...ok[0].to, kind: 'dragon' } }, { ...ok[0], to: { ...ok[0].to, off: true } }, { ...ok[0], wave: -1 },
    { op: 'add', kind: 'thing', id: 'candle-9', to: ok[2].to }, { op: 'add', kind: 'thing', id: 'edit-x', to: { type: 'run-cache', x: 800, y: 470 } },
    { op: 'add', kind: 'thing', id: 'edit-x', to: { type: 'run-decor', x: 800, y: 470, name: '../x' } },
    { op: 'hide', kind: 'thing', id: 'c', type: 'run-cache', at: { x: 600, y: 360 } },
    { op: 'move', kind: 'thing', id: 'c', type: 'run-wall', at: { x: 600, y: 360 }, to: { x: 700, y: 360 } },
    { op: 'move', kind: 'thing', id: 'c', type: 'run-cache', at: { x: 600, y: 360 }, to: { x: 700, y: 360, id: 'z' } },
    { op: 'delete', kind: 'thing', id: 'c', type: 'run-cache', at: { x: 600, y: 360 } },
  ]) assert.notEqual(MapEdits.validate({ r: { base: '0123abcd', edits: [e] } }).length, 0, JSON.stringify(e));
});

test('怪的規矩：一間 10～20 隻、一波 2～7 隻、一隻菁英、站得住、不在坑裡、要有載入', () => {
  const mob = (x, extra) => ({ x, kind: 'skeleton', elite: false, i: 0, ...extra });
  const ctx = waveList => ({ key: 'r', width: 3000, foes: ['skeleton', 'imp'], steps: [{ x1: 500, x2: 700, top: 360 }], gaps: [{ from: 1000, to: 1200 }],
    waves: waveList.map(mobs => ({ zone: [0, 100], mobs })) });
  const good = () => [[mob(600), mob(700, { elite: true }), mob(800), mob(900), mob(1400)], [mob(1500), mob(1600), mob(1700), mob(1800), mob(1900)]];
  const codes = w => MapCheck.mobs(ctx(w)).map(i => i.code);
  assert.deepEqual(codes(good()), []);
  assert.deepEqual(codes([good()[0], good()[1].slice(0, 4)]), ['mob-total']);
  const two = good(); two[1][0].elite = true; assert.deepEqual(codes(two), ['mob-elite']);
  assert.deepEqual(codes([...good(), [mob(2000)]]), ['mob-wave']);
  const bad = good();
  Object.assign(bad[0][0], { top: 360 });                 /* 站在石台上：可以 */
  Object.assign(bad[0][2], { top: 250 });                 /* 沒有石台 */
  Object.assign(bad[0][3], { x: 1100 });                  /* 坑裡 */
  Object.assign(bad[0][4], { kind: 'raven', top: 200 });  /* 會飛的不用站，但這間沒載入 */
  assert.deepEqual(codes(bad), ['mob-float', 'mob-pit', 'mob-kind']);
  assert.match(MapCheck.mobs(ctx(bad))[0].text, /第 1 波的骷髏腳下沒有石台.*x=800/);
  /* 改之前就這樣的不算；改了才冒出來的才說 */
  const full = w => ({ ...ctx(w), exits: [], holes: [], landings: [], lamp: null, chests: [], mobs: [], posts: [], beds: [], floats: [], bridges: [], frames: [], traps: [] });
  assert.deepEqual(MapCheck.changed(full(bad), full(bad)), []);
  assert.ok(MapCheck.changed(full(bad), full(good())).some(i => i.code === 'mob-float'));
});

test('陷阱：壓在落點、出口、存檔燈上是紅的；移動台接不到石台是黃的', () => {
  const ctx = extra => ({ key: 'r', width: 3000, gaps: [], steps: [], exits: [], holes: [], landings: [], lamp: null, traps: [], ...extra });
  const blade = x => ({ type: 'run-blade', id: 'b', x });
  const codes = c => MapCheck.traps(ctx(c)).map(i => i.level + ':' + i.code);
  assert.deepEqual(codes({ traps: [blade(1500)], lamp: 500, landings: [{ x: 500, y: 470, label: 'a' }] }), []);
  assert.deepEqual(codes({ traps: [blade(600)], lamp: 500 }), ['red:trap-lamp']);
  assert.deepEqual(codes({ traps: [blade(600)], landings: [{ x: 500, y: 470, label: 'a' }] }), ['red:trap-landing']);
  assert.deepEqual(codes({ traps: [blade(100)], exits: [{ dir: 'left', y: 470, label: '往左的出口' }] }), ['red:trap-exit']);
  assert.deepEqual(codes({ traps: [{ type: 'run-spikes', id: 's', x1: 900, x2: 1000, top: 250 }] }), ['red:spikes-float']);
  assert.deepEqual(codes({ traps: [{ type: 'run-mover', id: 'm', x1: 900, x2: 1000, top: 100 }] }), ['yellow:mover-end', 'yellow:mover-end']);
});

test('清單上的字是白話的', () => {
  assert.equal(describe({ op: 'delete', kind: 'mob', at: { wave: 0, i: 2, x: 760, kind: 'skeleton' } }), '第 1 波的骷髏（原本 x=760）不出現');
  assert.equal(describe({ op: 'add', kind: 'mob', wave: 1, to: { x: 900, kind: 'imp', elite: true, top: 250 } }), '第 2 波加一隻 小鬼（菁英） x=900 高 220');
  assert.equal(describe({ op: 'add', kind: 'thing', id: 'edit-candle-1', to: { type: 'candle', x: 800, y: 470 } }), '新增蠟燭　x=800');
  assert.equal(describe({ kind: 'step' }), undefined);
  assert.equal(describe({ kind: 'mob', op: 'add' }), '認不得的修改');
});

test('搬怪到缺口上講「站在坑裡」，挖缺口挖到怪才講「缺口壓到」', () => {
  const ctx = (x, gaps) => ({ key: 'r', width: 3000, foes: ['skeleton'], gaps, steps: [], waves: [{ zone: [0, 400], mobs: [{ x, kind: 'skeleton', i: 0, elite: true }] }], mobs: [{ x, kind: 'skeleton' }] });
  const pit = [{ from: 900, to: 1000 }];
  const moved = MapCheck.changed(ctx(950, pit), ctx(600, pit)).map(i => i.code);
  assert.ok(moved.includes('mob-pit') && !moved.includes('gap-mob'), moved.join());
  const dug = MapCheck.changed(ctx(950, pit), ctx(950, [])).map(i => i.code);
  assert.ok(dug.includes('gap-mob') && !dug.includes('mob-pit'), dug.join());
});

test('上層才出現的那一波，怪放在地面要提醒（黃色）', () => {
  const ctx = (top, y) => ({ key: 'r', width: 3000, rise: 560, foes: ['skeleton'], gaps: [], steps: [{ x1: 500, x2: 900, top: -260 }],
    waves: [{ zone: [1300, 1760], y, mobs: [{ x: 600, kind: 'skeleton', i: 0, ...(top !== undefined && { top }) }] }] });
  const hit = c => MapCheck.mobs(c).filter(i => i.code === 'mob-floor');
  assert.equal(hit(ctx(undefined, [-460, -160]))[0].level, 'yellow');
  assert.deepEqual(hit(ctx(-260, [-460, -160])), []);
  assert.deepEqual(hit(ctx(undefined, [380, 600])), [], '地面那一波放地面是對的');
});

test('新增出現區與地刺可存取，拿掉新增怪時保留後面的重生編號', () => {
  const room = course(), base = [
    { op: 'add', kind: 'wave', wave: 2, to: { x1: 800, x2: 1000, y1: 360, y2: 470 } },
    { op: 'add', kind: 'mob', wave: 2, to: { x: 1400, kind: 'skeleton', elite: false } },
    { op: 'add', kind: 'mob', wave: 2, to: { x: 1500, kind: 'skeleton', elite: true } },
    { op: 'add', kind: 'thing', id: 'edit-run-spikes-1', to: { type: 'run-spikes', x: 1200, y: 470, w: 80 } }
  ];
  assert.deepEqual(apply(room, base), []);
  const first = thing(room, 'course').waves[2].mobs[0];
  MapEdits.retouch(base, { kind: 'mob', edit: MapEdits.source(first).edit }, null);
  const data = { r: { base: MapEdits.fingerprint(room), edits: base } };
  const saved = JSON.parse(MapEdits.serialize(data));
  assert.deepEqual(saved, data);
  assert.deepEqual(apply(room, saved.r.edits), []);
  assert.deepEqual(thing(room, 'course').waves[2], {
    zone: [800, 1000], y: [360, 470], mobs: [[1400, 'skeleton', false, { off: true }], [1500, 'skeleton', true]]
  });
  assert.deepEqual(thing(room, 'edit-run-spikes-1'), { type: 'run-spikes', id: 'edit-run-spikes-1', x1: 1200, x2: 1280, top: 470 });
});

test('原本的關卡增加了波次時，不把舊編輯的怪併進另一波', () => {
  const room = course();
  const e = [
    { kind: 'wave', op: 'add', wave: 1, to: { x1: 200, x2: 500 } },
    { kind: 'mob', op: 'add', wave: 1, to: { x: 900, kind: 'imp', elite: false } }
  ];
  const why = apply(room, e);
  assert.equal(why.length, 2);
  assert.equal(waves(room)[1].length, 2);
});
