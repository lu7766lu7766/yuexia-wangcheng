/* v96 地圖編輯器「搬石台・缺口」的純邏輯：合併修改、拖曳算座標、翻面房、每條檢查規則（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { MapEdits } = require('../map-edits.js');
const { MapCheck } = require('../tools/map-edit/check.js');
const { dragged, snapTop, describeEdit, labelAt } = require('../tools/map-edit/drag.js');

const step = (x1, x2, top) => ({ x1, x2, top });
const gap = (from, to) => ({ from, to });

test('合併：連搬幾次只留一項、at 不變；搬回原位就消失', () => {
  const edits = [], a = step(560, 700, 360);
  MapEdits.reshape(edits, 'step', a, step(600, 740, 360));
  MapEdits.reshape(edits, 'step', step(600, 740, 360), step(640, 780, 250));
  assert.deepEqual(edits, [{ op: 'move', kind: 'step', at: a, to: step(640, 780, 250) }]);
  MapEdits.reshape(edits, 'step', step(640, 780, 250), a);
  assert.deepEqual(edits, []);
  MapEdits.reshape(edits, 'step', a, a);
  assert.deepEqual(edits, [], '沒動就不記');
});

test('合併：新增的直接改它、刪掉就整項拿掉；搬過的再刪，記原本那一座', () => {
  const edits = [{ op: 'add', kind: 'gap', to: gap(900, 1040) }];
  MapEdits.reshape(edits, 'gap', gap(900, 1040), gap(900, 1100));
  assert.deepEqual(edits, [{ op: 'add', kind: 'gap', to: gap(900, 1100) }]);
  MapEdits.reshape(edits, 'gap', gap(900, 1100), null);
  assert.deepEqual(edits, []);
  MapEdits.reshape(edits, 'gap', gap(300, 440), gap(320, 460));
  MapEdits.reshape(edits, 'gap', gap(320, 460), null);
  assert.deepEqual(edits, [{ op: 'delete', kind: 'gap', at: gap(300, 440) }]);
  /* 資料裡多帶的欄位（mat、when）不寫進檔案 */
  const clean = [];
  MapEdits.reshape(clean, 'step', { x1: 1, x2: 99, top: 360, mat: 'brass' }, { x1: 11, x2: 109, top: 360, mat: 'brass' });
  assert.deepEqual(MapEdits.validate({ r: { base: '0123abcd', edits: clean } }), []);
});

test('A 搬到 B 原本的位置，再搬 B：各找各的；新石台跟房間同一種石材；改之前的樣子拿得回來', () => {
  const rooms = { r: { width: 2000, steps: [{ x1: 100, x2: 220, top: 360, mat: 'iron' }, { x1: 400, x2: 520, top: 360, mat: 'iron' }] } };
  const edits = [];
  MapEdits.reshape(edits, 'step', step(100, 220, 360), step(400, 520, 360));
  edits.push({ op: 'move', kind: 'step', at: step(400, 520, 360), to: step(700, 820, 360) }, { op: 'add', kind: 'step', to: step(900, 1040, 250) });
  const data = { r: { base: MapEdits.fingerprint(rooms.r), edits } };
  assert.deepEqual(MapEdits.apply(rooms, data), []);
  assert.deepEqual(rooms.r.steps.map(p => [p.x1, p.mat]), [[400, 'iron'], [700, 'iron'], [900, 'iron']]);
  assert.deepEqual(MapEdits.original(rooms.r).steps.map(p => p.x1), [100, 400]);
  MapEdits.revert(rooms);
  assert.deepEqual(rooms.r.steps.map(p => p.x1), [100, 400]);
});

test('翻面房（map-r3、sort-r3 的做法）：畫面上的座標寫進修改，套得到翻面後那一座', () => {
  const mirrorRoom = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js/fields/run-parts.js'), 'utf8') + ';mirrorRoom', {});
  const made = mirrorRoom({ width: 2800, gaps: [gap(360, 1280)], steps: [{ ...step(2100, 2380, 160), mat: 'iron' }], things: [] });
  const room = JSON.parse(JSON.stringify(made)), rooms = { 'map-r3': room };
  assert.deepEqual([room.gaps[0], step(room.steps[0].x1, room.steps[0].x2, room.steps[0].top)], [gap(1520, 2440), step(420, 700, 160)]);
  const edits = [];
  MapEdits.reshape(edits, 'gap', room.gaps[0], gap(1500, 2440));
  MapEdits.reshape(edits, 'step', room.steps[0], step(440, 720, 160));
  assert.deepEqual(MapEdits.apply(rooms, { 'map-r3': { base: MapEdits.fingerprint(room), edits } }), []);
  assert.deepEqual(room.gaps, [gap(1500, 2440)]);
  assert.equal(room.steps[0].x1, 440);
});

test('拖曳：吸附 10、常用高度 12 內吸住、沒往那個方向拖的數字不變、缺口只左右', () => {
  assert.deepEqual([snapTop(371), snapTop(349), snapTop(373), snapTop(238), snapTop(151), snapTop(154), snapTop(203), snapTop(999)], [360, 360, 370, 250, 140, 150, 200, 470]);
  const o = step(955, 1075, 352);
  assert.deepEqual(dragged('step', o, 'body', 63, 2, 3000), step(1020, 1140, 352), '只往右拖，高度不跳');
  assert.deepEqual(dragged('step', o, 'body', 0, -101, 3000), step(955, 1075, 250), '只往上拖，左右不跳');
  assert.deepEqual(dragged('step', o, 'body', -2000, 0, 3000), step(0, 120, 352), '拖不出房間');
  assert.deepEqual(dragged('step', o, 'r', 87, 50, 3000), step(955, 1160, 352));
  assert.deepEqual(dragged('step', o, 'l', 500, 0, 3000), step(1055, 1075, 352), '兩端不會交叉');
  assert.deepEqual(dragged('gap', gap(600, 700), 'body', 50, -200, 3000), gap(650, 750));
  assert.deepEqual(dragged('gap', gap(600, 700), 'r', 5000, 0, 3000), gap(600, 3000));
});

/* ---------- 檢查規則：每條一個做錯的例子＋一個正確的例子 ---------- */
const exits = [{ dir: 'left', x: 0, y: 470, label: '往左的出口' }, { dir: 'right', x: 2000, y: 470, label: '往右的出口' }];
const ctx = extra => ({ key: 'r', width: 2000, gaps: [], steps: [], exits, holes: [], landings: [], lamp: null, chests: [], mobs: [], posts: [], beds: [], floats: [], bridges: [], ...extra });
const found = extra => MapCheck.terrain(ctx(extra)).map(i => i.level + ':' + i.code);
const has = (extra, want) => assert.ok(found(extra).includes(want), want + ' 不在 ' + found(extra).join());
const clean = extra => assert.deepEqual(found(extra), [], JSON.stringify(extra));

test('石台：超出房間、太窄、離頂太近、疊在一起', () => {
  has({ steps: [step(1900, 2040, 360)] }, 'red:step-outside'); clean({ steps: [step(1860, 2000, 360)] });
  has({ steps: [step(500, 550, 360)] }, 'red:step-narrow'); clean({ steps: [step(500, 560, 360)] });
  has({ steps: [step(500, 640, 360), step(660, 800, 250), step(500, 640, 90)] }, 'red:step-ceiling');
  clean({ steps: [step(500, 640, 360), step(660, 800, 250), step(500, 640, 140)] });
  has({ steps: [step(500, 640, 360), step(600, 740, 340)] }, 'red:step-overlap'); clean({ steps: [step(500, 640, 360), step(600, 740, 250)] });
});

test('石台壓在存檔燈、寶箱、落點、要站地上的怪頭上：差不到 100 是紅的，原本的 110 沒事', () => {
  const low = [step(960, 1100, 380)], usual = [step(960, 1100, 360)];
  for (const over of [{ lamp: 1000 }, { chests: [{ x: 1000, y: 470 }] }, { landings: [{ x: 1000, y: 470, label: '隔壁' }] }, { mobs: [{ x: 1000, kind: 'skeleton' }] }]) {
    has({ ...over, steps: low }, 'red:step-head'); clean({ ...over, steps: usual });
  }
  clean({ mobs: [{ x: 1000, kind: 'raven' }], steps: low });
  /* 站在石台上的怪：看的是牠腳下那一階，不是地面 */
  clean({ mobs: [{ x: 1000, kind: 'skeleton', top: 360 }], steps: [step(960, 1100, 360)] });
  has({ mobs: [{ x: 1000, kind: 'skeleton', top: 360 }], steps: [step(960, 1100, 360), step(960, 1100, 290)] }, 'red:step-head');
});

test('石台上不上得去：單跳、要跳滿、要二段跳、怎樣都上不去', () => {
  clean({ steps: [step(500, 640, 350)] });
  has({ steps: [step(500, 640, 320)] }, 'yellow:step-high');
  has({ steps: [step(500, 640, 250)] }, 'yellow:step-double');
  has({ steps: [step(500, 640, 200)] }, 'red:step-unreachable');
  clean({ steps: [step(500, 640, 250), step(660, 800, 360)] });
  has({ steps: [step(400, 500, 360), step(900, 1040, 250)] }, 'yellow:step-double'); /* 旁邊那階離太遠，幫不上忙 */
});

test('缺口：超出房間、疊在一起、壓到落點・出口・存檔燈・寶箱・怪', () => {
  has({ gaps: [gap(-20, 100)] }, 'red:gap-outside'); clean({ gaps: [gap(600, 740)] });
  has({ gaps: [gap(600, 740), gap(700, 800)] }, 'red:gap-overlap'); clean({ gaps: [gap(600, 740), gap(900, 1040)] });
  has({ gaps: [gap(30, 170)] }, 'red:gap-exit'); has({ gaps: [gap(1850, 1960)] }, 'red:gap-exit'); clean({ gaps: [gap(80, 200)] });
  const cases = [['gap-landing', { landings: [{ x: 580, y: 470, label: '隔壁' }] }], ['gap-lamp', { lamp: 590 }], ['gap-chest', { chests: [{ x: 580, y: 470 }] }], ['gap-mob', { mobs: [{ x: 700, kind: 'skeleton' }] }]];
  for (const [code, over] of cases) { has({ ...over, gaps: [gap(600, 740)] }, 'red:' + code); clean({ ...over, gaps: [gap(800, 940)] }); }
  clean({ mobs: [{ x: 700, kind: 'merman' }, { x: 700, kind: 'raven' }], gaps: [gap(600, 740)] });
  clean({ mobs: [{ x: 700, kind: 'skeleton', top: 360 }], gaps: [gap(600, 740)], steps: [step(640, 760, 360)] }); /* 站在石台上的怪，缺口挖在下面不關牠的事 */
});

test('缺口挖在地上的機關、鳥架、地刺底下；跟往下的通路疊在一起', () => {
  has({ posts: [{ x: 700, half: 24, label: '鳥架' }], gaps: [gap(600, 740)] }, 'red:gap-thing');
  has({ posts: [{ x: 700, half: 24, label: '擺設', soft: true }], gaps: [gap(600, 740)] }, 'yellow:gap-thing');
  clean({ posts: [{ x: 800, half: 24, label: '鳥架' }], gaps: [gap(600, 740)] });
  has({ beds: [{ from: 700, to: 800, label: '地刺' }], gaps: [gap(600, 740)] }, 'red:gap-thing');
  clean({ beds: [{ from: 760, to: 860, label: '地刺' }], gaps: [gap(600, 740)] });
  has({ holes: [{ from: 700, to: 850, dir: 'down', pass: 'hole', label: '下面的通路' }], gaps: [gap(600, 740)] }, 'red:gap-hole');
  clean({ holes: [{ from: 900, to: 1050, dir: 'down', pass: 'hole', label: '下面的通路' }], gaps: [gap(600, 740)] });
});

test('缺口太寬：中間有石台、崩落台、移動台就過得去', () => {
  clean({ gaps: [gap(500, 720)] });
  has({ gaps: [gap(500, 790)] }, 'yellow:gap-double');
  has({ gaps: [gap(500, 900)] }, 'red:gap-wide');
  clean({ gaps: [gap(500, 900)], steps: [step(640, 760, 360)] });
  clean({ gaps: [gap(500, 900)], bridges: [{ x1: 650, x2: 750, top: 470 }] });
  clean({ gaps: [gap(500, 1300)], bridges: [{ x1: 500, x2: 620, top: 470, group: 1 }, { x1: 1180, x2: 1300, top: 470, group: 1 }] });
  /* 先在自己這一邊爬高再跳過去也算過得去；只有一邊爬得上去，回程就要二段跳 */
  const climb = [step(600, 720, 360), step(760, 880, 250), step(960, 1120, 250)];
  clean({ gaps: [gap(900, 1250)], steps: [...climb, step(1260, 1380, 360)] });
  has({ gaps: [gap(900, 1250)], steps: climb }, 'yellow:gap-double');
});

test('原本站在石台上的寶箱、落點：腳下的石台搬走就紅；蠟燭只提醒', () => {
  const chest = { floats: [{ x: 1000, y: 360, label: '寶箱' }], chests: [{ x: 1000, y: 360 }] };
  clean({ ...chest, steps: [step(940, 1060, 360)] }); has({ ...chest, steps: [step(1100, 1220, 360)] }, 'red:float');
  has({ floats: [{ x: 1000, y: 360, label: '蠟燭', soft: true }] }, 'yellow:float');
  const land = { landings: [{ x: 1000, y: 360, label: '樓上' }] };
  clean({ ...land, steps: [step(940, 1060, 360)] }); has({ ...land, steps: [step(1100, 1220, 360)] }, 'red:float-landing');
});

test('往上的通路：下面要有夠高的石台', () => {
  const holes = [{ from: 925, to: 1075, dir: 'up', pass: 'hole', label: '上面的通路' }];
  clean({ holes, steps: [step(600, 720, 360), step(760, 880, 250), step(920, 1080, 140)] });
  has({ holes }, 'red:up');
  has({ holes, steps: [step(760, 880, 360), step(920, 1080, 250)] }, 'yellow:up-double');
});

test('帶 when 的石台不拿來墊腳；改之前就有的問題不算；每條都有位置、點得到那一個', () => {
  has({ steps: [{ ...step(660, 800, 360), locked: true }, step(500, 640, 200)] }, 'red:step-unreachable');
  const before = ctx({ steps: [step(500, 640, 200), step(1000, 1140, 360)] });
  assert.deepEqual(MapCheck.changed(before, before), []);
  const issues = MapCheck.changed(ctx({ steps: [step(500, 640, 200), step(1000, 1040, 360)] }), before);
  assert.deepEqual(issues.map(i => i.code), ['step-narrow'], '原本就跳不上去的那一座不重提');
  for (const i of issues) {
    assert.match(i.text, /x=\d+/);
    assert.ok(Number.isFinite(i.x) && i.box && i.item.kind === 'step');
    assert.doesNotMatch(i.text, /[a-wyz]{2}/);
  }
});

test('跳躍數字：最慢的職業跳得到的距離', () => {
  assert.ok(Math.abs(MapCheck.reach(0, 0) - 226) < 4 && Math.abs(MapCheck.reach(0, 1) - 319) < 4);
  assert.ok(MapCheck.reach(110, 0) < MapCheck.reach(0, 0) && MapCheck.reach(-200, 0) > MapCheck.reach(0, 0));
});

test('往上長的房間（rise）：高處的石台不算離房頂太近，真的到頂才算', () => {
  const up = top => MapCheck.terrain(ctx({ rise: 560, steps: [step(200, 400, top)] })).some(i => i.code === 'step-ceiling');
  assert.equal(up(-230), false); assert.equal(up(-500), true);
});

/* ---------- 驗收退回後補的 ---------- */
test('往上長的房間：拖曳、方向鍵吸得到高處，一般房間照舊', () => {
  assert.deepEqual([snapTop(-232, 560), snapTop(-600, 560), snapTop(-232), snapTop(4)], [-230, -550, 10, 10]);
  const o = step(2440, 2600, -230);
  assert.deepEqual(dragged('step', o, 'body', 0, -100, 3200, 560), step(2440, 2600, -330), '往上一格不會掉回 10');
  assert.deepEqual(dragged('step', o, 'body', 60, 0, 3200, 560), step(2500, 2660, -230), '只左右搬，高度不動');
});

test('往上長的房間：高處的石台、整面牆與半面牆都存得了；不知道房間時下限 −2000', () => {
  const data = (top, kind = 'step') => ({ outerwall: { base: '0123abcd', edits: [kind === 'step'
    ? { op: 'move', kind, at: step(2440, 2600, -230), to: step(2440, 2600, top) }
    : { op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 500, top, art: 'stone' } }] } });
  const rooms = { outerwall: { rise: 560 } }, ok = (d, r) => assert.deepEqual(MapEdits.validate(d, r), []), no = (d, r) => assert.ok(MapEdits.validate(d, r).length >= 1, JSON.stringify(d));
  for (const kind of ['step', 'wall']) {
    ok(data(-550, kind), rooms); ok(data(-560, kind), rooms); no(data(-570, kind), rooms);
    ok(data(-2000, kind), null); no(data(-2010, kind), null); no(data(480, kind), null);
    no(data(-10, kind), { outerwall: {} }); /* 一般房間還是不收負的 */
  }
  ok(data(-500), undefined); /* 伺服器端：沒有房間資料 */
  assert.equal(MapCheck.room(ctx({ rise: 560, exits: [], walls: [{ id: 'edit-wall-1', x: 1000, top: -100 }] })).filter(i => i.level === 'red').length, 0);
});

test('往上長的房間的整面牆：盡頭本來就有整面石牆時照樣說會疊兩道', () => {
  const at = rise => MapCheck.room(ctx({ rise, exits: [], edgeSides: [{ right: false, top: -rise }], walls: [{ id: 'edit-wall-1', x: 70, top: 0 }] })).map(i => i.code);
  assert.ok(at(560).includes('edge'), at(560).join());
  assert.ok(at(0).includes('edge'));
});

/* 照鐘擺天井：唯一出口在左邊高處，從地面要踩 360 → 250 → 140 爬回去 */
const leftHigh = { exits: [{ dir: 'left', x: 0, y: 140, label: '往左的出口' }], landings: [{ x: 110, y: 140, label: '樓上' }] };
const tower = [step(0, 340, 140), step(460, 600, 250), step(740, 880, 360)];
/* 照塔頂簷道：出口在右邊高處 */
const rightHigh = { exits: [{ dir: 'right', x: 2000, y: 140, label: '往右的出口' }], landings: [{ x: 1890, y: 140, label: '樓上' }] };
const eaves = [step(1660, 2000, 140), step(1360, 1560, 250), step(1040, 1240, 250), step(740, 920, 360)];
const lostCodes = (base, steps, now) => MapCheck.changed(ctx({ ...base, steps: now }), ctx({ ...base, steps })).map(i => i.level + ':' + i.code);

test('高處出口：原本從地面走得到，刪掉中間那一階就紅（左右兩邊）', () => {
  assert.ok(MapCheck.routes(ctx({ ...leftHigh, steps: tower })).some(r => r.from.id === 'ground' && r.one), '原本走得到');
  assert.deepEqual(lostCodes(leftHigh, tower, tower), []);
  assert.deepEqual(lostCodes(leftHigh, tower, [tower[0], tower[2]]), ['red:exit-lost']);
  assert.deepEqual(lostCodes(rightHigh, eaves, [eaves[0], eaves[2], eaves[3]]), ['red:exit-lost']);
  const issue = MapCheck.changed(ctx({ ...leftHigh, steps: [tower[0], tower[2]] }), ctx({ ...leftHigh, steps: tower }))[0];
  assert.match(issue.text, /從地面走不到往左的出口/);
  assert.ok(Number.isFinite(issue.x) && issue.top === 140 && issue.box, '點得到那裡');
  /* 原本就走不到的不算在這次修改頭上 */
  assert.deepEqual(lostCodes(leftHigh, [tower[0], tower[2]], [tower[0]]).filter(c => c.includes('exit')), []);
});

test('二段跳：信使大廳、城門、地圖室 map-6 之前標紅，之後的區標黃', () => {
  const harder = [tower[0], step(460, 600, 250), step(700, 840, 360)], far = [step(0, 340, 140), step(560, 700, 250), step(740, 880, 360)];
  const level = (key, zone) => MapCheck.changed(ctx({ ...leftHigh, key, zone, steps: far }), ctx({ ...leftHigh, key, zone, steps: tower }))
    .filter(i => i.code === 'exit-double').map(i => i.level);
  assert.deepEqual(lostCodes(leftHigh, tower, harder), []);
  for (const [key, zone] of [['hall-r1', 'pro-02'], ['rampart', 'pro-01'], ['map-r2', 'pro-03'], ['map-6', 'pro-03']]) assert.deepEqual(level(key, zone), ['red'], key);
  for (const [key, zone] of [['map-r3', 'pro-03'], ['sort-r4', 'pro-04'], ['reply-r4', 'pro-05'], ['stack-r2', 'ch1-stack']]) assert.deepEqual(level(key, zone), ['yellow'], key);
  /* 石台、缺口「要二段跳」也照同一套 */
  const of = (zone, extra, code) => MapCheck.terrain(ctx({ zone, ...extra })).find(i => i.code === code)?.level;
  for (const [code, extra] of [['step-double', { steps: [step(500, 640, 250)] }], ['gap-double', { gaps: [gap(500, 790)] }],
    ['up-double', { holes: [{ from: 925, to: 1075, dir: 'up', pass: 'hole', label: '上面的通路' }], steps: [step(760, 880, 360), step(920, 1080, 250)] }]]) {
    assert.equal(of('pro-01', extra, code), 'red', code); assert.equal(of('pro-04', extra, code), 'yellow', code);
  }
});

test('往上的通路：只剩從高處下來的那一邊走得到，也抓得到；兩個同名通路分開算', () => {
  const holes = [{ from: 925, to: 1075, dir: 'up', pass: 'hole', label: '上面的通路' }, { from: 1625, to: 1775, dir: 'up', pass: 'hole', label: '上面的通路' }];
  const base = { holes, landings: [{ x: 2050, y: 140, label: '樓上' }] };
  const left = [step(600, 720, 360), step(760, 880, 250), step(920, 1080, 140)];
  const right = [step(1300, 1420, 360), step(1460, 1580, 250), step(1620, 1780, 140), step(1980, 2120, 140)];
  const before = ctx({ ...base, width: 2200, steps: [...left, ...right] }), now = ctx({ ...base, width: 2200, steps: [...left, right[2], right[3]] });
  assert.ok(!MapCheck.terrain(now).some(i => i.code === 'up'), '舊規則把高處落點也當起點，看不出來');
  assert.deepEqual(MapCheck.changed(now, before).map(i => i.level + ':' + i.code + '@' + i.x), ['red:exit-lost@1700']);
  /* 左邊那個壞掉（同一個名字）：另外算一條 */
  const both = MapCheck.changed(ctx({ ...base, width: 2200, steps: [right[2], right[3]] }), before).filter(i => i.level === 'red' && /up|exit-lost/.test(i.code));
  assert.deepEqual(both.map(i => i.x).sort(), [1000, 1700]);
});

test('站在高處的怪：腳下的石台搬走就紅；會飛的不算', () => {
  const mob = kind => ({ mobs: [{ x: 1000, kind, top: 250 }] });
  for (const kind of ['skeleton', 'archer', 'hound', 'mimic', 'clockwork', 'quill', 'inkslime']) {
    clean({ ...mob(kind), steps: [step(940, 1060, 250), step(1100, 1220, 360)] });
    has({ ...mob(kind), steps: [step(1100, 1220, 360)] }, 'red:float-mob');
  }
  for (const kind of ['imp', 'grimoire', 'gargoyle', 'raven', 'ghost', 'snakehead', 'spider']) clean(mob(kind)); /* 蜘蛛的 top 是倒掛的高度，不踩石台 */
  clean({ mobs: [{ x: 1000, kind: 'skeleton' }] });
  assert.ok(!found({ rise: 560, mobs: [{ x: 1000, kind: 'archer', top: 0 }], steps: [step(900, 1100, 0)] }).includes('red:float-mob'));
  assert.ok(found({ rise: 560, mobs: [{ x: 1000, kind: 'archer', top: -230 }] }).includes('red:float-mob'));
});

test('這間改了什麼：每一種修改都寫得出一行白話；看不懂的不會讓面板當掉', () => {
  assert.equal(describeEdit({ op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 770, top: 0 } }), '補牆　x=770　整面');
  assert.equal(describeEdit({ op: 'move', kind: 'step', at: step(1, 99, 360), to: step(11, 109, -230) }), '搬動石台　x 1～99 高 110 → x 11～109 高 700');
  assert.equal(describeEdit({ op: 'delete', kind: 'gap', at: gap(5, 9) }), '刪掉缺口　x 5～9');
  assert.equal(describeEdit({ op: 'add', kind: 'step', to: step(1, 99, 470) }), '新增石台　x 1～99 高 0');
  for (const junk of [null, {}, { kind: 'mob', op: 'add' }, { kind: 'step', op: 'move' }]) assert.equal(describeEdit(junk), '認不得的修改');
});

test('石台標示文字：平常在上面，頂到畫面上緣就放下面，左右不出畫面', () => {
  const view = { x: 1000, y: -560, w: 1170, h: 540 }, words = '石台　x 2040～2170　寬 130　高 700';
  const at = g => labelAt(g, words, view);
  assert.deepEqual(at({ x1: 1500, x2: 1640, y1: -230, y2: -208 }), { x: 1570, y: -242 });
  assert.ok(at({ x1: 1500, x2: 1640, y1: -550, y2: -528 }).y > -528, '上面沒位置放下面');
  assert.ok(at({ x1: 960, x2: 1020, y1: -230, y2: -208 }).x - 150 >= 1000 && at({ x1: 2150, x2: 2290, y1: -230, y2: -208 }).x + 150 <= 2170);
  for (const top of [-560, -230, 0, 250]) { const p = at({ x1: 1500, x2: 1640, y1: top, y2: top + 22 }); assert.ok(p.y >= view.y + 19 && p.y <= view.y + view.h, p.y + ' @ ' + top); }
});
