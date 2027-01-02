/* 兩份進度合在一起（T-114）：用遊戲真正的房間表與存檔檢查，在沙盒裡跑，不開瀏覽器。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { loadGame } = require('../tools/space/rooms.cjs');
const game = loadGame();
game.run(fs.readFileSync(path.join(__dirname, '../js/cloud/save-merge.js'), 'utf8') + ';globalThis.SaveMerge=SaveMerge');
/* 在沙盒裡造一份進度：blankClass 起頭，照 edit 改，再走一次讀檔檢查 */
game.run(`globalThis.make=(edit,top={})=>{const c=blankClass();c.castle=Castle.validCastleWorld({zone:"pro-01",room:"court",entry:""});edit(c);
  const keep=S;normalizeState(JSON.parse(JSON.stringify({...blankState(),tutorialDone:true,started:true,...top,classes:{[top.cls||"112"]:c}})));const out=JSON.parse(JSON.stringify(S));S=keep;return out};
 globalThis.readBack=s=>{const keep=S;normalizeState(JSON.parse(JSON.stringify(s)));const out=JSON.parse(JSON.stringify(S));S=keep;return out};
 globalThis.zone=(c,id,w)=>{c.castle.zones[id]=Castle.validZoneSave(w,id)};`);
const both = (a, b, more = '') => JSON.parse(game.run(`(()=>{const a=${a},b=${b},m=readBack(SaveMerge.merge(a,b,{Castle${more}}));return JSON.stringify({a,b,m,c:m.classes[m.cls]})})()`));

const A = `make(c=>{c.lit=["pro-01"];c.hero={lv:6,xp:20,picks:{5:"a"}};c.loot.own=["o1","b-moon"];c.loot.wear.outfit="o1";c.loot.scraps=4;c.loot.kills=30;c.loot.temper={o1:1};c.relics.airJump=true;c.moonShards=2;
 c.quest["pro-01"]={talk:true,found:[],pass:true,lose:1};c.study["pro-01"]={first:[false],miss:1,lose:1,tries:2,hints:1};c.clues=["甲"];c.boss=100;
 zone(c,"pro-01",{here:"court",safe:"",solved:["bridge","gate"],keys:["moon"],chests:[],short:[],seen:["court","water1"],log:{bridge:{tries:3,hints:0}}});c.castle.echoes=[];c.castle.lamps=["lamp-a"]},{job:"mechanic",playSec:100})`;
const B = `make(c=>{c.lit=["pro-01","pro-02"];c.hero={lv:4,xp:90,picks:{}};c.loot.own=["b-moon","o2"];c.loot.wear.outfit="o2";c.loot.scraps=9;c.loot.kills=12;c.loot.temper={o1:2,"b-moon":1};c.relics.wolf=true;c.relicLevels.wolf=2;c.moonShards=1;
 c.quest["pro-01"]={talk:true,found:[],pass:true,lose:0};c.quest["pro-02"]={talk:true,found:[],pass:true,lose:2};c.study["pro-02"]={first:[true,false],miss:1,lose:0,tries:3,hints:0};c.clues=["甲","乙"];c.boss=40;c.bossStages=[0];
 zone(c,"pro-01",{here:"gate",safe:"",solved:["bridge","tower1"],keys:["drop"],chests:[],short:[],seen:["court","tower1"],log:{bridge:{tries:1,hints:2}}});c.castle.lamps=["lamp-b"]},{job:"appraiser",playSec:50})`;

test('沙盒載得起遊戲，合併檔也在', () => assert.equal(game.run('typeof SaveMerge.merge+typeof Castle.mergeZoneSave+typeof normalizeState'), 'functionfunctionfunction'));

test('兩邊打到的都留著；人在哪、穿什麼、職業照 lead 那份', () => {
  const { m, c } = both(A, B);
  assert.deepEqual([m.job, c.castle.room, c.loot.wear.outfit, m.playSec], ['mechanic', 'court', 'o1', 150]);
  assert.deepEqual(c.lit.sort(), ['pro-01', 'pro-02']);
  assert.deepEqual([c.hero.lv, c.hero.xp, c.hero.picks], [6, 20, { 5: 'a' }]);
  assert.deepEqual([c.loot.own.slice().sort(), c.loot.scraps, c.loot.kills, c.loot.temper], [['b-moon', 'o1', 'o2'], 9, 30, { o1: 2, 'b-moon': 1 }]);
  assert.deepEqual([c.relics.airJump, c.relics.wolf, c.relicLevels.wolf, c.moonShards], [true, true, 2, 2]);
  assert.deepEqual([c.boss, c.bossStages, c.clues], [40, [0], ['甲', '乙']]);
  const z = c.castle.zones['pro-01'];
  assert.deepEqual([z.solved.slice().sort(), z.keys.slice().sort(), z.seen.slice().sort(), z.log.bridge], [['bridge', 'gate', 'tower1'], ['drop', 'moon'], ['court', 'tower1', 'water1'], { tries: 3, hints: 2 }]);
  assert.deepEqual(c.castle.lamps.slice().sort(), ['lamp-a', 'lamp-b']);
  assert.deepEqual([c.quest['pro-01'].pass, c.quest['pro-01'].lose, c.quest['pro-02'].pass, c.quest['pro-02'].lose], [true, 1, true, 2]);
  assert.deepEqual([c.study['pro-01'], c.study['pro-02']], [{ first: [false], miss: 1, lose: 1, tries: 2, hints: 1 }, { first: [true, false], miss: 1, lose: 0, tries: 3, hints: 0 }]);
});

test('合幾次、誰當 lead 都一樣多：數量取較大不相加，刷不出東西', () => {
  const what = c => [c.lit, c.loot.own, c.castle.zones['pro-01'].solved, c.castle.lamps].map(v => v.slice().sort()).concat([[c.loot.scraps, c.loot.kills, c.moonShards, c.hero.lv, c.boss]]);
  const ab = both(A, B), ba = both(B, A);
  assert.deepEqual(what(ab.c), what(ba.c));
  const again = JSON.parse(game.run(`(()=>{const a=${A},b=${B},one=readBack(SaveMerge.merge(a,b,{Castle})),two=readBack(SaveMerge.merge(one,b,{Castle,sameRun:true}));return JSON.stringify([one.classes[one.cls],two.classes[two.cls],one.playSec,two.playSec])})()`));
  assert.deepEqual(again[0], again[1]);
  assert.equal(again[3], again[2], '同一局分岔出去的，時數不重複加');
});

test('原本的兩份不會被改到', () => assert.equal(game.run(`(()=>{const a=${A},b=${B},t=JSON.stringify([a,b]);SaveMerge.merge(a,b,{Castle});return t===JSON.stringify([a,b])})()`), true));

test('盤面：只有一邊解開（或打贏守衛）就用解開的那份', () => {
  const side = (solved, puzzle) => `make(c=>zone(c,"ch1-frames",{solved:${JSON.stringify(solved)},puzzle:${JSON.stringify(puzzle)}}))`;
  const { c } = both(side([], { 'frames-3': { v: 1 }, 'frames-9': { pass: false, lose: 2 }, 'frames-4': { v: 1 } }), side(['frames-3'], { 'frames-3': { v: 9 }, 'frames-9': { pass: true, lose: 0 } }));
  const z = c.castle.zones['ch1-frames'];
  assert.deepEqual([z.solved, z.puzzle], [['frames-3'], { 'frames-3': { v: 9 }, 'frames-9': { pass: true, lose: 0 }, 'frames-4': { v: 1 } }]);
  assert.equal(both(side([], { 'frames-3': { v: 1 } }), side(['frames-3'], {})).c.castle.zones['ch1-frames'].puzzle, undefined, '解開的那份沒有盤面：沒解的盤面不留');
});

test('第一次作答：兩份都答過時，不讓後來重答的蓋掉先存的那份', () => {
  const s = (first, tries) => `make(c=>{c.study["pro-01"]={first:[${first}],miss:0,lose:0${tries ? ',tries:' + tries + ',hints:0' : ''}}})`;
  assert.deepEqual(both(s(true, 1), s(false, 3)).c.study['pro-01'], { first: [false], miss: 0, lose: 0, tries: 3, hints: 0 });
  assert.equal(both(s(true, 1), s(false)).c.study['pro-01'].tries, undefined, '有一份沒記次數就當不知道，不可以當 0');
});

test('兩台目前的班級不一樣：兩邊玩的那一份都合進現在這班；別班的也留著', () => {
  const { m, c } = both(A, B.replace('{job:"appraiser"', '{cls:"101",job:"appraiser"'));
  assert.equal(m.cls, '112');
  assert.deepEqual([c.lit.slice().sort(), c.loot.scraps], [['pro-01', 'pro-02'], 9]);
  assert.ok(m.classes['101']);
});

test('課堂明細：多出來的排前面，這堂的起點跟著移；很舊、沒有大地圖的進度也合得起來', () => {
  const row = n => JSON.stringify(['2026-12-0' + n, '112', 1, '甲', '題', 1]);
  const { c } = both(`make(c=>{c.log=[${row(3)}];c.lessonFrom=0;c.lessonDate="2026-12-03"})`, `make(c=>{c.log=[${row(1)},${row(3)}];c.lessonFrom=1;c.lessonDate="2026-12-03"})`);
  assert.deepEqual([c.log.length, c.lessonFrom, c.log[0][0]], [2, 1, '2026-12-01']);
  const old = both(A, `make(c=>{delete c.castle;c.quest["pro-01"]={talk:true,found:[],pass:false,lose:0,world:{here:"gate",solved:["tower2"]}}})`);
  assert.ok(old.c.castle.zones['pro-01'].solved.includes('tower2'));
});
