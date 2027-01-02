/* sw.js 的程式檔清單照首頁產生（tools/sw-list.cjs）：漏登記就失敗並說出檔名（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { codeFiles, lazyFiles, build, problems, staleVersions } = require('../tools/sw-list.cjs');
const ROOT = path.join(__dirname, '..'), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

test('sw.js 的兩份程式檔清單跟首頁一致（不一致就跑 node tools/sw-list.cjs）', () => {
  assert.deepEqual(problems(sw, codeFiles()), []);
});

test('首頁多掛一支沒登記的檔：兩份清單都說出檔名；重新產生後就一致', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-list-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.writeFileSync(path.join(tmp, 'index.html'), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + '<script src="brand-new.js?v=98.4"></script>');
  const files = codeFiles(tmp);
  assert.ok(files.includes('brand-new.js') && files.includes('js/core/game.js') && files.includes('manifest.webmanifest'));
  assert.ok(!files.some(f => f.startsWith('assets/')), 'assets/ 底下的手動列');
  assert.deepEqual(problems(sw, files.filter(f => codeFiles().includes(f) || f === 'brand-new.js')), ['PRECACHE 缺 brand-new.js', '網路優先缺 brand-new.js']);
  assert.deepEqual(problems(build(sw, files), files), []);
});

test('data-lazy 的檔（用到才載）：走網路優先、不放必載清單', () => {
  const lazy = lazyFiles(), pre = sw.slice(sw.indexOf('const PRECACHE'), sw.indexOf('sw-list:PRECACHE 結束'));
  assert.ok(lazy.length > 0);
  for (const f of lazy) {
    assert.ok(fs.existsSync(path.join(ROOT, f)) && codeFiles().includes(f), f);
    assert.ok(!pre.includes(f), f + ' 不該必載');
    assert.ok(sw.includes(f.replace(/[./]/g, '\\$&')), f + ' 要在網路優先清單');
  }
  assert.deepEqual(problems(sw, codeFiles(), []).sort(), lazy.map(f => 'PRECACHE 缺 ' + f).sort(), '少掉的只有這幾支');
});

test('升版號漏改手動列的檔（首頁、Phaser）：說出是哪一個，重新產生就對齊', () => {
  const now = sw.match(/CACHE_PREFIX \+ "([\d.]+)"/)[1], stale = sw.replaceAll('index.html?v=' + now, 'index.html?v=1').replace('phaser.min.js?v=' + now, 'phaser.min.js?v=1');
  assert.deepEqual([...new Set(problems(stale, codeFiles()))].sort(), ['assets/phaser.min.js 還是舊版號 1', 'index.html 還是舊版號 1']);
  assert.equal(build(stale, codeFiles()), sw);
});

test('首頁與遊戲裡的版號跟 sw.js 同一版；漏改會說出來', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), game = fs.readFileSync(path.join(ROOT, 'js/core/game.js'), 'utf8');
  assert.deepEqual(staleVersions(sw, html, game), []);
  assert.deepEqual(staleVersions(sw, html.replace(/\?v=[\d.]+/, '?v=1'), game), ['index.html 還有舊版號 1']);
  assert.match(staleVersions(sw, html, game.replace(/GAME_VERSION="[\d.]+"/, 'GAME_VERSION="1"'))[0], /GAME_VERSION 是 1/);
});
