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
module.exports = { codeFiles };
