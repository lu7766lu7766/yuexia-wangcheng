/* 全部程式檔在哪裡：js/、css/ 各資料夾加上留在根目錄的幾支（sw.js 大半是產生的，不算）。
     const { codeFiles } = require('../tools/code-files.cjs');
     codeFiles()                → ['js/core/game.js', 'css/style.css', 'pwa.js', …]
     codeFiles(/^zone-.*\.js$/)  → 只看檔名（不含資料夾）符合的
   要掃程式檔的測試與工具一律用這支，不要自己讀根目錄：檔案搬家時只改這裡。 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), CODE = /\.(?:js|css)$/;
function codeFiles(name = CODE, root = ROOT) {
  const walk = dir => fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name]) : [];
  return [...walk('js'), ...walk('css'), ...fs.readdirSync(root)]
    .filter(f => CODE.test(f) && f !== 'sw.js' && name.test(path.basename(f))).sort();
}
/* 主檔加上從它拆出去的分檔（index.html 裡標 data-part、檔名是「主檔名-…」），照載入順序接起來：
     readWithParts('js/foes/quest.js') */
function withParts(file, root = ROOT) {
  const stem = path.basename(file, '.js') + '-';
  return [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"?]+)[^>]*?"( data-part)?>/g)]
    .filter(([, src, part]) => src === file || part && path.basename(src).startsWith(stem)).map(m => m[1]);
}
const readWithParts = (file, root = ROOT) => withParts(file, root).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
module.exports = { codeFiles, withParts, readWithParts };
