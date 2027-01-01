/* 開發守則（AGENTS.md「程式怎麼寫」）的自動檢查：檔案不要變大、每個檔說清楚自己管什麼、程式地圖查得到。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIMIT = 800;
/* 守則定下來之前就超過 800 行的檔：只准變小。拆小了就把數字改小，低於 800 就刪掉那一行；不可以加新的、也不可以調大 */
const OLD_BIG = {
  'js/foes/boss.js': 1220,
  'js/rooms/castle-map.js': 1160,
  'js/rooms/castle.js': 1020,
  'js/puzzles/ch1-board.js': 1420,
  'js/foes/foes-more.js': 1000,
  'js/hero/game-scene-combat.js': 920,
  'js/core/game-scene.js': 1440,
  'js/story/lesson.js': 1960,
  'js/rooms/passage.js': 960,
  'js/puzzles/puzzle-frames.js': 860,
  'js/puzzles/puzzle-gates.js': 1220,
  'js/puzzles/puzzle-giant.js': 1400,
  'js/puzzles/puzzle-rails.js': 1180,
  'js/foes/quest-foes.js': 840,
  'js/foes/quest.js': 1420,
  'css/style.css': 3740,
  'js/zones/zone-frames.js': 1040,
  'js/zones/zone-map.js': 1580,
  'js/zones/zone-reply.js': 1160,
  'js/zones/zones-rooms.js': 1120,
  'js/rooms/zones.js': 2060
};
const files = require('../tools/code-files.cjs').codeFiles();

test('程式檔不超過 800 行；以前就太大的只准變小', () => {
  const lines = f => read(f).split('\n').length - 1;
  assert.deepEqual(files.map(f => [f, lines(f)]).filter(([f, n]) => n > (OLD_BIG[f] || LIMIT)), [], '太長了：照用途拆成新檔');
  assert.deepEqual(Object.keys(OLD_BIG).filter(f => !files.includes(f) || lines(f) <= LIMIT), [], '已經拆小或搬走：從 OLD_BIG 刪掉');
});

test('每個程式檔開頭都寫明管什麼', () => {
  assert.deepEqual(files.filter(f => f.endsWith('.js') && !read(f).split('\n').slice(0, 4).some(l => /^\s*(\/\*|\/\/)/.test(l))), []);
});

test('每個程式檔在程式地圖都查得到', () => {
  const map = read('docs/程式地圖.md');
  assert.deepEqual(files.filter(f => f.endsWith('.js') && !map.includes(f)), []);
});

test('程式檔都放在 js/、css/ 的資料夾裡，一個資料夾不超過 25 個', () => {
  assert.deepEqual(files.filter(f => !f.includes('/')), ['map-edits.js', 'pwa.js'], '新檔照 AGENTS.md「資料夾」那張表放');
  const count = {};
  for (const f of files) count[path.dirname(f)] = (count[path.dirname(f)] || 0) + 1;
  assert.deepEqual(Object.entries(count).filter(([, n]) => n > 25), [], '太多了：照功能再分一層');
});
