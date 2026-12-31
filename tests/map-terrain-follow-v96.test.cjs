/* v96 地圖編輯器驗收後補的檢查規則（不開瀏覽器）：矮牆只看同一層、絞盤浮空是紅的、鷹架直柱、搬石台認得出誰是誰、原因用白話 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { MapEdits } = require('../map-edits.js');
const { MapCheck } = require('../tools/map-edit/check.js');

const step = (x1, x2, top) => ({ x1, x2, top });
const ctx = extra => ({ key: 'r', width: 2000, gaps: [], steps: [], exits: [], holes: [], landings: [], lamp: null, chests: [], mobs: [], posts: [], beds: [], floats: [], bridges: [], frames: [], ...extra });
const codes = (list, want) => list.filter(i => i.code === want);

test('矮牆：站在上層的弓手不算被壓到；站在地上的照樣紅', () => {
  const at = mob => MapCheck.room(ctx({ walls: [{ id: 'edit-wall-1', x: 1000, top: 360 }], mobs: [mob] }));
  assert.equal(codes(at({ x: 1000, kind: 'archer', top: 250 }), 'mob').length, 0);
  assert.equal(codes(at({ x: 1000, kind: 'archer' }), 'mob').length, 1);
  assert.equal(codes(at({ x: 1000, kind: 'archer', top: 400 }), 'mob').length, 1, '牆頂比牠高就壓到');
  /* 整面牆：哪一層都壓到 */
  assert.equal(codes(MapCheck.room(ctx({ walls: [{ id: 'edit-wall-1', x: 1000, top: 0 }], mobs: [{ x: 1000, kind: 'archer', top: 250 }] })), 'mob').length, 1);
});

test('絞盤腳下沒有石台是紅的；擺設、蠟燭仍只是黃的', () => {
  const found = soft => MapCheck.terrain(ctx({ floats: [{ x: 500, y: 250, label: '絞盤', soft }] }))[0].level;
  assert.equal(found(false), 'red'); assert.equal(found(true), 'yellow');
});

test('鷹架直柱：靠著它的石台搬走了就標黃；沒搬走、搬到別根柱子無關的不標', () => {
  const frames = [{ x: 980, top: -230 }];
  const run = steps => MapCheck.posts(ctx({ frames, steps }), ctx({ frames, steps: [step(900, 1100, 120), step(1500, 1700, 120)] }));
  const lost = run([step(1200, 1400, 120), step(1500, 1700, 120)]);
  assert.deepEqual([lost.length, lost[0].level, lost[0].code, lost[0].x], [1, 'yellow', 'post', 980]);
  assert.match(lost[0].text, /直柱會留在原地（x=980）/);
  assert.deepEqual(run([step(900, 1100, 120), step(1600, 1800, 120)]), []);
  assert.deepEqual(run([step(940, 1140, 130), step(1500, 1700, 120)]), [], '只挪一點點、柱子還靠著');
});

test('認得出腳下那座石台搬到哪了；刪掉就找不到', () => {
  const rooms = { r: { width: 2000, steps: [step(100, 220, 360), step(400, 520, 360)] } };
  const first = rooms.r.steps[0], data = edits => ({ r: { base: MapEdits.fingerprint(rooms.r), edits } });
  MapEdits.apply(rooms, data([{ op: 'move', kind: 'step', at: step(100, 220, 360), to: step(700, 820, 250) }]));
  const moved = rooms.r.steps[0];
  assert.equal(MapEdits.originOf(moved), first);
  MapEdits.apply(rooms, data([{ op: 'move', kind: 'step', at: step(100, 220, 360), to: step(900, 1020, 250) }]));
  assert.equal(MapEdits.originOf(rooms.r.steps[0]), MapEdits.originOf(moved), '再搬一次還是同一座');
  MapEdits.apply(rooms, data([{ op: 'add', kind: 'step', to: step(900, 1020, 250) }]));
  const added = rooms.r.steps.at(-1);
  MapEdits.apply(rooms, data([{ op: 'add', kind: 'step', to: step(960, 1080, 250) }]));
  assert.equal(MapEdits.originOf(rooms.r.steps.at(-1)), MapEdits.originOf(added), '新增的那一座搬了也認得');
  MapEdits.apply(rooms, data([{ op: 'delete', kind: 'step', at: step(100, 220, 360) }]));
  assert.ok(!rooms.r.steps.some(p => MapEdits.originOf(p) === first));
  MapEdits.revert(rooms);
});

test('資料讀不懂時的原因是白話：講房名、第幾項、哪裡不對，沒有欄位名', () => {
  const rooms = { 'hall-r4': { name: '管線深處' } };
  const why = edit => MapEdits.validate({ 'hall-r4': { base: '00000000', edits: [edit] } }, rooms);
  const cases = [
    [{ op: 'add', kind: 'step', to: step(1, 2, -9999) }, /「管線深處」第 1 項（新增石台）：改後的位置或大小不合理/],
    [{ op: 'move', kind: 'gap', at: { from: 1, to: 1 }, to: { from: 1, to: 9 } }, /（搬動缺口）：原本的位置或大小不合理/],
    [{ op: 'add', kind: 'wall', id: 'wall', to: { x: 1, top: 0, art: 'stone' } }, /牆的編號不對/],
    [{ op: 'delete', kind: 'step', at: step(1, 9, 360), extra: 1 }, /資料多了或少了東西/],
    [{ op: 'fly', kind: 'step' }, /認不得這種修改/]];
  for (const [edit, want] of cases) {
    const got = why(edit);
    assert.match(got.join('；'), want);
    assert.doesNotMatch(got.join('；'), /\b(to|at|id|base|edits|x1|x2|top)\b/);
  }
  assert.match(MapCheck.data({ 'hall-r4': 5 }, { validate: d => MapEdits.validate(d, rooms) })[0].text, /有一段修改讀不懂：「管線深處」那一段缺了資料。/);
});
