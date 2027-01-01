/* 開發守則（AGENTS.md「程式怎麼寫」）的自動檢查：檔案不要變大、每個檔說清楚自己管什麼、程式地圖查得到。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIMIT = 800;
/* 守則定下來之前就超過 800 行的檔：只准變小。拆小了就把數字改小，低於 800 就刪掉那一行；不可以加新的、也不可以調大 */
const OLD_BIG = {
  'boss.js': 1220,
  'castle-map.js': 1160,
  'castle.js': 1020,
  'ch1-board.js': 1420,
  'foes-more.js': 1000,
  'game-scene-combat.js': 920,
  'game-scene.js': 1440,
  'lesson.js': 1960,
  'passage.js': 960,
  'puzzle-frames.js': 860,
  'puzzle-gates.js': 1220,
  'puzzle-giant.js': 1400,
  'puzzle-rails.js': 1180,
  'quest-foes.js': 840,
  'quest.js': 1420,
  'style.css': 3740,
  'zone-frames.js': 1040,
  'zone-map.js': 1580,
  'zone-reply.js': 1160,
  'zones-rooms.js': 1120,
  'zones.js': 2060
};
const files = fs.readdirSync(ROOT).filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js'); /* sw.js 大半是工具產生的清單 */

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
