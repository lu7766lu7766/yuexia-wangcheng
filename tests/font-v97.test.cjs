/* 介面的粗明體只含遊戲用到的字（手機沒有明體，缺的字會變成系統黑體，一句話裡忽粗忽細）。
   缺字時：python3 tools/font-make.py 下載來的NotoSerifTC.ttf */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const body = t => t.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');

test('粗明體涵蓋畫面上所有的中文字', () => {
  const css = read('css/ui-v97.css'), file = css.match(/url\("\.\.\/(assets\/[^"]+\.woff2)"\)/)[1], have = new Set(read(file.replace('.woff2', '.txt')));
  assert.ok(fs.statSync(path.join(ROOT, file)).size > 100e3);
  const html = read('index.html'), files = [...html.matchAll(/<script\b[^>]*?\ssrc="([^"?]+)/g)].map(m => m[1]).filter(f => !/phaser/.test(f));
  files.push(...require('../tools/sw-list.cjs').lazyFiles()); /* 用到才載的那幾支，字一樣要有 */
  assert.ok(files.length > 50);
  const lost = {};
  for (const f of ['index.html', ...files]) for (const c of body(read(f))) if (/[\u3400-\u9fff\u3001-\u301f\uff01-\uff5e]/.test(c) && !have.has(c)) (lost[c] ||= new Set()).add(f);
  assert.deepEqual(Object.entries(lost).map(([c, s]) => c + '：' + [...s].join('、')), [], '字型缺字，請照 tools/font-make.py 重做');
});
