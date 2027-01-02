/* sw.js 裡「程式檔」的兩份清單照 index.html 產生：PRECACHE 的程式檔那一段、fetch「網路優先」的檔名正則。
     node tools/sw-list.cjs           重寫 sw.js 那兩段，並把 sw.js 與首頁所有 ?v= 對齊 CACHE_PREFIX 那一行的版號
     node tools/sw-list.cjs --check   只比對，不一樣就列出檔名、回傳失敗
   新增 js／css：寫進 index.html（帶 ?v=；用到才載的寫在 data-lazy）後跑一次。圖、音效、assets/ 底下的檔照舊手動列在 sw.js。 */
"use strict";
const fs = require("node:fs"), path = require("node:path");
const { codeFiles: allCode } = require("./code-files.cjs");
const ROOT = path.join(__dirname, "..");
const START = "  /* sw-list:PRECACHE 開始（tools/sw-list.cjs 產生，不要手改） */", END = "  /* sw-list:PRECACHE 結束 */";
const MARK = "  /* sw-list:網路優先（tools/sw-list.cjs 產生，不要手改） */";
const CODE = /^(?:(?:js|css)\/[\w./-]+\.(?:js|css)|[\w.-]+\.(?:js|webmanifest))$/; /* js/、css/ 與根目錄的程式檔，不含 assets/ */

/* 首頁寫在 data-lazy="檔 檔" 的：用到的人才載，不放必載清單（仍然網路優先，更新後不會新舊混用） */
function lazyFiles(root = ROOT) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  return [...html.matchAll(/\sdata-lazy="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)).filter(f => CODE.test(f));
}
/* 首頁掛的、data-lazy 的，加上程式裡用「檔名?v=版號」載入的 */
function codeFiles(root = ROOT) {
  const read = f => fs.readFileSync(path.join(root, f), "utf8"), out = new Set();
  for (const m of read("index.html").matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"?#]+)(?:\?[^"]*)?"/g)) if (CODE.test(m[1])) out.add(m[1]);
  for (const f of allCode(/\.js$/, root))
    for (const m of read(f).matchAll(/["'`]([\w./-]+\.(?:js|css))\?v=/g)) if (CODE.test(m[1]) && fs.existsSync(path.join(root, m[1]))) out.add(m[1]);
  for (const f of lazyFiles(root)) out.add(f);
  return [...out];
}
function parts(sw) {
  const version = sw.match(/CACHE_PREFIX \+ "([\d.]+)"/)?.[1], a = sw.indexOf(START), b = sw.indexOf(END), mark = sw.indexOf(MARK);
  const line = mark < 0 ? null : sw.slice(mark + MARK.length + 1).split("\n")[0];
  if (!version || a < 0 || b < a || !/^ {2}if \(\/.*\/\.test\(url\.pathname\)\) \{$/.test(line || "")) throw new Error("sw.js 的 sw-list 記號不見了或格式不對");
  return { version, a, b, line };
}
/* 手動列的檔（首頁、Phaser…）也帶版號：全部跟 CACHE_PREFIX 那一行走。漏改會抓兩次、離線找不到首頁 */
const sameVersion = (sw, version) => sw.replace(/\?v=[\d.]+/g, "?v=" + version);
function build(sw, files, lazy = lazyFiles()) {
  const { version, line } = parts(sw);
  const list = files.filter(f => !lazy.includes(f)).map(f => '  "' + f + "?v=" + version + '",').join("\n");
  const next = "  if (/\\/(" + files.map(f => f.replace(/[./]/g, "\\$&")).join("|") + ")$/.test(url.pathname)) {";
  const out = sameVersion(sw.replace(line, () => next), version), now = parts(out);
  return out.slice(0, now.a) + START + "\n" + list + "\n" + out.slice(now.b);
}
/* 哪些檔沒登記、哪些多登記：回傳白話清單，空的＝一致 */
function problems(sw, files, lazy = lazyFiles()) {
  const { version, a, b, line } = parts(sw), out = [];
  const pre = [...sw.slice(a + START.length, b).matchAll(/"([^"]+)"/g)].map(m => m[1]);
  const fresh = line.slice(line.indexOf("(/\\/(") + 5, line.lastIndexOf(")$/")).split("|").map(s => s.replace(/\\/g, ""));
  const want = files.filter(f => !lazy.includes(f)).map(f => f + "?v=" + version);
  for (const m of sw.matchAll(/"([^"?\n]+)\?v=([\d.]+)"/g)) if (m[2] !== version) out.push(m[1] + " 還是舊版號 " + m[2]);
  for (const f of files) {
    if (!lazy.includes(f) && !pre.includes(f + "?v=" + version)) out.push("PRECACHE 缺 " + f);
    if (!fresh.includes(f)) out.push("網路優先缺 " + f);
  }
  for (const f of pre) if (!want.includes(f)) out.push("PRECACHE 多了 " + f);
  for (const f of fresh) if (!files.includes(f)) out.push("網路優先多了 " + f);
  if (!out.length && build(sw, files, lazy) !== sw) out.push("順序或格式跟產生的不一樣");
  return out;
}

/* 首頁與遊戲裡顯示的版號也要跟著走：漏改的話，玩家離線會找不到檔、或讀到上一版 */
function staleVersions(sw, html, game) {
  const { version } = parts(sw), old = [...new Set([...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]))].filter(v => v !== version);
  const shown = game.match(/GAME_VERSION="([\d.]+)"/)?.[1], out = old.map(v => "index.html 還有舊版號 " + v);
  if (shown !== version) out.push("js/core/game.js 的 GAME_VERSION 是 " + shown + "，sw.js 是 " + version);
  return out;
}

module.exports = { codeFiles, lazyFiles, build, problems, staleVersions };

if (require.main === module) {
  const home = path.join(ROOT, "index.html"), html = fs.readFileSync(home, "utf8"), game = fs.readFileSync(path.join(ROOT, "js/core/game.js"), "utf8");
  const file = path.join(ROOT, "sw.js"), sw = fs.readFileSync(file, "utf8"), files = codeFiles();
  if (process.argv.includes("--check")) {
    const bad = [...problems(sw, files), ...staleVersions(sw, html, game)];
    if (bad.length) { console.error("sw.js 清單跟首頁對不上（跑 node tools/sw-list.cjs）：\n  " + bad.join("\n  ")); process.exit(1); }
    console.log("sw.js 清單一致（" + files.length + " 支程式檔）");
  } else {
    const next = build(sw, files);
    if (next !== sw) fs.writeFileSync(file, next);
    const home2 = sameVersion(html, parts(next).version);
    if (home2 !== html) { fs.writeFileSync(home, home2); console.log("首頁的版號已對齊"); }
    for (const s of staleVersions(next, home2, game)) { console.error("要手改：" + s); process.exitCode = 1; }
    console.log((next !== sw ? "已更新 sw.js（" : "sw.js 不用改（") + files.length + " 支程式檔）");
  }
}
