'use strict';
/* 序章守衛的題目與選項只用城裡的東西和生活例子；第 1 章起守衛直接考標籤（使用者 2026-12-28 同意，AGENTS.md）。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const BANNED = /<\/?[a-z]|&lt;|網頁|網址|標籤|瀏覽器|原始檔|標題|段落|清單|超連結|替代文字|表單|HTML|DOCTYPE/i;
/* 序章「公告標題」是生活用語，不是在問網頁標題，題幹裡允許 */
const DAILY = /公告/;
const CH1 = ['js/zones/zone-stack.js', 'js/zones/zone-frames.js', 'js/zones/zone-giant.js', 'js/foes/boss-nameless.js'];
test('序章守衛的題目不出現網頁名詞；第 1 章的守衛有考到標籤', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const rooms = read('js/foes/quest-rooms.js').match(/(?:prompt|ask):\s*"[^"]*"/g) || [];
  assert.ok(rooms.length >= 9, '序章題目有檢查到：' + rooms.length);
  assert.deepEqual(rooms.filter(q => BANNED.test(DAILY.test(q) ? q.replace(/標題/g, '') : q)), []);
  for (const f of require('../tools/code-files.cjs').codeFiles(/^zone.*\.js$/).filter(f => !CH1.includes(f)))
    assert.deepEqual((read(f).match(/pickItem\((?:"[^"]*"|\[[^\]]*\]|[\s,])+\)/g) || []).filter(q => BANNED.test(q)), [], f);
  for (const f of ['js/zones/zone-stack.js', 'js/zones/zone-frames.js']) {
    const asks = read(f).match(/pickItem\("[^\n]*/g) || [];
    assert.ok(asks.length >= 6 && asks.some(q => /<[a-z]/.test(q)), f + ' 守衛題數與標籤：' + asks.length);
  }
});
