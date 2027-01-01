/* 原本的 game.js 拆成 game.js 與 game-*.js。要讀整套原始碼的測試與工具用這支，照 index.html 的載入順序接起來。
     const { gameSource, gameFiles } = require('../tools/game-source.cjs');
   tools/head-anchors.py 用同一條規則（game 或 game-*.js）自己接。 */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { codeFiles } = require('./code-files.cjs');
const ROOT = path.join(__dirname, '..');
const TAG = /<script\b[^>]*?\ssrc="(js\/[\w/-]+\/game(?:-[a-z0-9]+)*\.js)(?:\?[^"]*)?"/g;
function gameFiles(root = ROOT) {
  const files = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(TAG)].map(m => m[1]);
  /* 抓不到就大聲失敗：靜靜回傳半套，靠內容比對的測試會以為什麼都沒問題 */
  const onDisk = codeFiles(/^game(?:-[a-z0-9]+)*\.js$/, root);
  const lost = onDisk.filter(f => !files.includes(f));
  if (files[0] !== 'js/core/game.js' || lost.length) throw new Error('index.html 掛的 game 檔對不上：' + (lost.join('、') || files.join('、')));
  return files;
}
const gameSource = (root = ROOT) => gameFiles(root).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('');
module.exports = { gameFiles, gameSource };
