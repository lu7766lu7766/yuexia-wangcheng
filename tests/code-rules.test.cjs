/* 開發守則（AGENTS.md「程式怎麼寫」）的自動檢查：檔案不要變大、每個檔說清楚自己管什麼、程式地圖查得到。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const LIMIT = 800;
const files = require('../tools/code-files.cjs').codeFiles();

test('程式檔不超過 800 行', () => {
  const lines = f => read(f).split('\n').length - 1;
  assert.deepEqual(files.map(f => [f, lines(f)]).filter(([f, n]) => n > LIMIT), [], '太長了：照用途拆成新檔');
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
