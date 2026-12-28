'use strict';
/* 守衛題目與選項只用城裡的東西和生活例子；網頁名詞留到結算與課堂筆記（AGENTS.md）。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const BANNED = /<\/?[a-z]|&lt;|網頁|網址|標籤|瀏覽器|原始檔|標題|段落|清單|超連結|替代文字|表單|HTML|DOCTYPE/i;
test('守衛題目不出現網頁名詞', () => {
  const found = [];
  for (const file of fs.readdirSync(root).filter(f => /^(zone.*|boss-nameless)\.js$/.test(f))) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const blocks = src.match(/pickItem\((?:"[^"]*"|\[[^\]]*\]|[\s,])+\)/g) || [];
    if (file === 'boss-nameless.js') blocks.push(src.slice(src.indexOf('const NAMELESS_QUESTIONS'), src.indexOf('const NAMELESS_MOVES')));
    for (const block of blocks) { const bad = block.match(BANNED); found.push({ file, bad: bad && bad[0], block: block.slice(0, 90) }); }
  }
  assert.ok(found.filter(f => f.file === 'zone-stack.js').length === 6, '疊石庭六題都有檢查到');
  assert.ok(found.some(f => f.file === 'boss-nameless.js'));
  assert.deepEqual(found.filter(f => f.bad), []);
});
