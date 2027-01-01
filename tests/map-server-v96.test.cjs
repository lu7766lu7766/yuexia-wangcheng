/* v96 地圖編輯器的本機伺服器：安全檢查（不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { createServer, LIMIT } = require('../tools/map-edit/server.cjs');
const REPO = path.join(__dirname, '..');

/* 假的小專案：只放伺服器會碰到的檔 */
async function open(t) {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'map-server-')), root = path.join(top, 'game');
  t.after(() => fs.rmSync(top, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'tools', 'map-edit'), { recursive: true });
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.git', 'config'), 'secret');
  fs.writeFileSync(path.join(root, 'index.html'), '<!DOCTYPE html><html><head><meta charset="utf-8"><title>x</title></head><body></body></html>');
  fs.writeFileSync(path.join(root, 'sw.js'), '// sw');
  fs.writeFileSync(path.join(root, 'game.js'), '// game');
  fs.copyFileSync(path.join(REPO, 'map-edits.js'), path.join(root, 'map-edits.js'));
  fs.writeFileSync(path.join(top, 'outside.txt'), 'outside');
  fs.symlinkSync(path.join(top, 'outside.txt'), path.join(root, 'leak.txt'));
  fs.symlinkSync(path.join(root, '.git', 'config'), path.join(root, 'leak2.txt'));
  const { server, token } = createServer({ root, branch: 'test' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { server.closeAllConnections(); server.close(r); }));
  const port = server.address().port, host = '127.0.0.1:' + port, origin = 'http://' + host;
  const ask = (url, { method = 'GET', headers = {}, body, chunked } = {}) => new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, headers: { ...headers, ...(body && !chunked ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, res => {
      let text = ''; res.on('data', c => text += c); res.on('end', () => done({ status: res.statusCode, headers: res.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() }));
    });
    req.on('error', fail); if (chunked) { req.write(body); req.end(); } else req.end(body);
  });
  const good = { Origin: origin, 'Content-Type': 'application/json', 'X-Map-Token': token };
  const post = (url, data, headers = {}, more = {}) => ask(url, { method: 'POST', headers: { ...good, ...headers }, body: typeof data === 'string' ? data : JSON.stringify(data), ...more });
  const rev = async () => JSON.parse((await ask('/')).text.match(/window\.MAPEDIT_BOOT=(\{.*?\})<\/script>/)[1]).rev;
  const file = () => fs.readFileSync(path.join(root, 'map-edits.js'), 'utf8');
  return { root, top, port, origin, token, ask, post, rev, file };
}
const wall = x => ({ court: { base: '0123abcd', edits: [{ op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x, top: 0, art: 'stone' } }] } });

test('首頁由伺服器插進編輯器程式與隨機碼，磁碟上的首頁不變', async t => {
  const s = await open(t), before = fs.readFileSync(path.join(s.root, 'index.html'), 'utf8');
  const page = await s.ask('/');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(s.token) && page.text.includes('tools/map-edit/panel.js') && page.text.includes('tools/map-edit/check.js') && page.text.includes('tools/map-edit/things.js'));
  assert.ok(page.text.indexOf('panel.js') < page.text.indexOf('<title>'), '要排在遊戲程式前面');
  assert.match(page.headers['content-security-policy'], /connect-src 'self'/);
  assert.equal(page.headers['cache-control'], 'no-store');
  assert.equal(page.headers['access-control-allow-origin'], undefined);
  assert.equal(fs.readFileSync(path.join(s.root, 'index.html'), 'utf8'), before);
  assert.equal((await s.ask('/game.js')).text, '// game');
});

test('Host 不符一律拒絕（別的網域偽裝成本機）', async t => {
  const s = await open(t);
  for (const host of ['evil.example', 'localhost:' + s.port, '127.0.0.1', '127.0.0.1:1']) {
    assert.equal((await s.ask('/', { headers: { Host: host } })).status, 403, host);
    assert.equal((await s.post('/api/save', { base: 'x', data: {} }, { Host: host })).status, 403, host);
  }
});

test('讀檔限專案內：..、.git、點開頭、連到外面的捷徑、sw.js 都不給', async t => {
  const s = await open(t);
  for (const url of ['/../outside.txt', '/%2e%2e/outside.txt', '/%2e%2e%2foutside.txt', '/assets/..%2f..%2foutside.txt', '/..%5coutside.txt', '/.git/config', '/%2egit/config', '/leak.txt', '/leak2.txt', '/%00', '/%']) {
    const r = await s.ask(url);
    assert.ok([400, 403, 404].includes(r.status), url + ' ' + r.status);
    assert.ok(!/secret|outside/.test(r.text), url);
  }
  assert.equal((await s.ask('/sw.js')).status, 404);
  assert.equal((await s.ask('/SW.js')).status >= 400, true);
  assert.equal((await s.ask('/nothing.js')).status, 404);
  assert.equal((await s.ask('/', { method: 'OPTIONS' })).status, 405);
  assert.equal((await s.ask('/game.js', { method: 'PUT', body: 'x' })).status, 405);
  assert.equal((await s.ask('/api/save')).status, 404);
});

test('寫入要同 Origin、JSON、隨機碼；太大、不是 JSON、欄位不對都拒絕，檔案不動', async t => {
  const s = await open(t), before = s.file(), body = { base: await s.rev(), data: wall(500) };
  const refused = async (status, ...args) => { const r = await s.post(...args); assert.equal(r.status, status, JSON.stringify(args).slice(0, 120) + ' → ' + r.status); };
  await refused(403, '/api/save', body, { Origin: 'http://evil.example' });
  await refused(403, '/api/save', body, { Origin: 'null' });
  await refused(403, '/api/save', body, { Origin: '' });
  await refused(403, '/api/save', body, { 'X-Map-Token': 'a'.repeat(s.token.length) });
  await refused(403, '/api/save', body, { 'X-Map-Token': '' });
  await refused(415, '/api/save', body, { 'Content-Type': 'text/plain' });
  await refused(415, '/api/save', body, { 'Content-Type': 'application/x-www-form-urlencoded' });
  const huge = JSON.stringify({ base: body.base, data: {}, pad: 'x'.repeat(LIMIT) });
  await refused(413, '/api/save', huge);
  await refused(413, '/api/save', huge, {}, { chunked: true });
  await refused(400, '/api/save', 'not json{');
  await refused(400, '/api/save', '[1]');
  await refused(400, '/api/save', 'null');
  await refused(400, '/api/save', { base: body.base });
  await refused(400, '/api/save', { base: body.base, data: 'const x=1' });
  await refused(400, '/api/save', { base: body.base, data: { court: { base: '0123abcd', edits: [{ op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x: 1, top: 0, art: 'stone' }, code: 'alert(1)' }] } } });
  const art = wall(500); art.court.edits[0].to.art = '"};alert(1);//';
  await refused(400, '/api/save', { base: body.base, data: art });
  await refused(400, '/api/save', { base: body.base, data: { '../x': wall(1).court } });
  assert.equal(s.file(), before);
  assert.equal(fs.existsSync(path.join(s.root, 'tools', 'map-edit', 'backups')), false);
});

test('存檔只改 map-edits.js 的資料段，客戶端給的檔名不理；舊版本不能蓋掉別處的修改；備份留 10 份', async t => {
  const s = await open(t), before = s.file();
  const listed = () => fs.readdirSync(s.root).sort().join();
  const names = listed();
  let base = await s.rev();
  let r = await s.post('/api/save', { base, data: wall(500), file: '../evil.js', path: '/tmp/evil.js' });
  assert.equal(r.status, 200, r.text);
  assert.equal(listed(), names);
  assert.equal(fs.existsSync(path.join(s.top, 'evil.js')), false);
  const after = s.file();
  assert.ok(after.includes('"x":500'));
  assert.equal(after.split('/* MAP_EDITS:START */')[0], before.split('/* MAP_EDITS:START */')[0], '前面的程式原封不動');
  assert.equal(after.split('/* MAP_EDITS:END */')[1], before.split('/* MAP_EDITS:END */')[1], '後面的程式原封不動');
  delete require.cache[require.resolve(path.join(s.root, 'map-edits.js'))];
  assert.deepEqual(require(path.join(s.root, 'map-edits.js')).MAP_EDITS, wall(500), '存出來的檔讀得回來');
  assert.equal(await s.rev(), r.json.rev);
  assert.equal((await s.post('/api/save', { base, data: wall(600) })).status, 409, '舊的版本');
  assert.equal(s.file(), after);
  base = r.json.rev;
  for (let i = 0; i < 13; i++) { r = await s.post('/api/save', { base, data: wall(700 + i) }); base = r.json.rev; }
  assert.equal(fs.readdirSync(path.join(s.root, 'tools', 'map-edit', 'backups')).length, 10);
  assert.ok(!fs.readdirSync(s.root).some(f => f.endsWith('.tmp')));
});

test('記號不見、map-edits.js 是捷徑檔：不寫', async t => {
  const s = await open(t), file = path.join(s.root, 'map-edits.js'), base = await s.rev();
  fs.writeFileSync(file, '// 被手改壞了\n');
  assert.equal((await s.post('/api/save', { base, data: {} })).status, 409);
  assert.equal(s.file(), '// 被手改壞了\n');
  const target = path.join(s.top, 'target.js');
  fs.copyFileSync(path.join(REPO, 'map-edits.js'), target);
  fs.rmSync(file); fs.symlinkSync(target, file);
  assert.equal((await s.post('/api/save', { base: await s.rev(), data: wall(1) })).status, 409);
  assert.equal(fs.readFileSync(target, 'utf8'), fs.readFileSync(path.join(REPO, 'map-edits.js'), 'utf8'));
});

test('「這裡有問題」只寫固定的回報檔，內容要合格', async t => {
  const s = await open(t), log = path.join(s.root, 'tools', 'map-edit', 'problems.jsonl');
  const ok = { room: 'court', x: 120, y: 470, text: '這裡\n可以穿牆' };
  assert.equal((await s.post('/api/report', ok)).status, 200);
  assert.equal((await s.post('/api/report', ok)).status, 200);
  const lines = fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(lines.length, 2);
  assert.deepEqual([lines[0].room, lines[0].x, lines[0].y, lines[0].text], ['court', 120, 470, '這裡 可以穿牆']);
  for (const bad of [{ ...ok, room: '../x' }, { ...ok, x: 'a' }, { ...ok, text: '' }, { ...ok, text: 'x'.repeat(301) }, {}])
    assert.equal((await s.post('/api/report', bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.equal((await s.post('/api/report', ok, { 'X-Map-Token': '' })).status, 403);
  assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 2);
  fs.rmSync(log); fs.symlinkSync(path.join(s.top, 'outside.txt'), log);
  assert.equal((await s.post('/api/report', ok)).status, 409);
  assert.equal(fs.readFileSync(path.join(s.top, 'outside.txt'), 'utf8'), 'outside');
});

test('雙擊檔：可執行、原生 arm64、找不到 Node 有白話說明；本機資料不進版控', () => {
  const file = path.join(REPO, 'tools', '編輯地圖.command'), text = fs.readFileSync(file, 'utf8');
  assert.ok(fs.statSync(file).mode & 0o100, '要有執行權限');
  assert.match(text, /^#!\/bin\/bash/);
  assert.match(text, /arch -arm64/);
  assert.match(text, /找不到 Node\.js/);
  const ignored = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8');
  assert.match(ignored, /^tools\/map-edit\/problems\.jsonl$/m);
  assert.match(ignored, /^tools\/map-edit\/backups\/$/m);
});

test('備份資料夾經由捷徑指到專案外時拒絕存檔', async t => {
  const s = await open(t), before = s.file(), outside = path.join(s.top, 'backup-outside');
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(s.root, 'tools', 'map-edit', 'backups'));
  const r = await s.post('/api/save', { base: await s.rev(), data: wall(500) });
  assert.equal(r.status, 409);
  assert.equal(s.file(), before);
  assert.deepEqual(fs.readdirSync(outside), []);
});
