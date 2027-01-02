/* 更新日誌（使用者 2027-01-02）：每一版有時間與內容；沒寫日誌就不能出版 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
global.htmlText = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const { parse, html } = require('../js/ui/update-log.js');

test('最上面那一版就是現在的版號；時間由新到舊，每一版都有內容', () => {
  const text = read('update_log.md'), list = parse(text), now = read('js/core/game.js').match(/GAME_VERSION="([\d.]+)"/)[1];
  assert.equal(list[0].ver, 'v' + now, '出版前先在 update_log.md 最上面補這一版');
  assert.equal(list.length, text.replace(/<!--[\s\S]*?-->/g, '').match(/^## /gm).length, '有一段標題格式不對，要寫成「## v版號｜年-月-日 時:分」');
  assert.equal(new Set(list.map(v => v.ver)).size, list.length);
  list.forEach((v, i) => { assert.ok(v.items.length, v.ver + ' 沒寫內容'); if (i) assert.ok(v.date + v.time <= list[i - 1].date + list[i - 1].time, v.ver + ' 的時間比上一版還新'); });
  assert.ok(list.length > 80 && list.at(-1).ver === 'v1');
});
test('內容是寫給玩家看的：沒有檔名、信箱；README 不再放版本清單', () => {
  assert.doesNotMatch(read('update_log.md').replace(/<!--[\s\S]*?-->/g, ''), /\.(js|cjs|css|html|webp)\b|@|密碼|https?:/);
  assert.doesNotMatch(read('README.md'), /^- v\d/m); assert.match(read('sw.js'), /NICE_TO_HAVE = \["update_log\.md\?v=/, '日誌抓不到時不可以擋住離線版安裝');
});
test('粗體會變粗，其他符號照字面顯示，不會變成網頁內容', () => {
  const out = html(parse('## v2｜2027-01-02 10:00\n- **新**的 <img src=x>\n\n## v1｜2027-01-01 09:00\n- 舊'));
  assert.match(out, /<b>新<\/b>的 &lt;img src=x&gt;/); assert.equal(out.match(/現在的版本/g).length, 1); assert.match(out, /2027\/01\/02　10:00/);
});
