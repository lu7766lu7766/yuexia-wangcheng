/* 讀遊戲原始碼裡的房間真資料（不開瀏覽器）：ZONES.rooms 的實寬、rise、石台、坑，和 Castle 登記的出口。
   管：把 index.html 列的程式照順序載進沙盒、交出房間表。不管：檢查規則（check.cjs）與畫圖（draw.cjs）。 */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '../..');

/* 假的網頁環境：什麼都點得到、什麼都不做。房間表是純資料，不會真的用到畫面 */
function stub() {
  const fn = function () {}, self = new Proxy(fn, {
    get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k === 'length' ? 0 : k === 'prototype' ? t.prototype : Object.hasOwn(t, k) ? t[k] : self,
    set: () => true, apply: () => self, construct: () => self, has: () => true, deleteProperty: () => true
  });
  return self;
}

function loadGame() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const files = [...html.matchAll(/<script[^>]*src="((?:js\/|map-edits)[^"?]+)/g)].map(m => m[1]);
  const any = stub(), store = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
  const box = { console: { log() {}, warn() {}, error() {}, info() {} }, document: any, navigator: any, Phaser: any, Image: any, Audio: any, MutationObserver: any, ResizeObserver: any, IntersectionObserver: any, AudioContext: any, matchMedia: () => any, getComputedStyle: () => any,
    localStorage: store, sessionStorage: store, location: { href: 'http://localhost/', search: '', hash: '', hostname: 'localhost', origin: 'http://localhost', pathname: '/' }, history: any, performance, URL, URLSearchParams, TextEncoder, TextDecoder, structuredClone, crypto: globalThis.crypto, btoa, atob,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, queueMicrotask() {}, fetch: () => new Promise(() => {}), addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, screen: any, alert() {}, confirm: () => false };
  box.window = box.self = box.globalThis = box; vm.createContext(box);
  const failed = [];
  for (const f of files) try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), box, { filename: f }); } catch (e) { failed.push(f + '：' + e.message + ' @' + String(e.stack).split('\n').find(l => /js\/|map-edits/.test(l))); }
  return { run: code => vm.runInContext(code, box), failed };
}
module.exports = { loadGame, ROOT };
