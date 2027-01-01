/* v96 地圖編輯器「送出這次修改」：只收進 map-edits 分支、不動工作目錄與 main、收不進程式碼（用暫時的 git 專案，不開瀏覽器） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { execFileSync } = require('node:child_process');
const { createServer } = require('../tools/map-edit/server.cjs');
const REPO = path.join(__dirname, '..');
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@localhost', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@localhost' };
const EMPTY = fs.readFileSync(path.join(REPO, 'map-edits.js'), 'utf8').replace(/(MAP_EDITS:START \*\/\n)[\s\S]*?(\n\/\* MAP_EDITS:END)/, '$1const MAP_EDITS={};$2');
const wall = x => ({ court: { base: '0123abcd', edits: [{ op: 'add', kind: 'wall', id: 'edit-wall-1', to: { x, top: 0, art: 'stone' } }] } });

async function open(t, { gitRepo = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'map-submit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'index.html'), '<!DOCTYPE html><html><head><meta charset="utf-8"></head></html>');
  fs.writeFileSync(path.join(root, 'map-edits.js'), EMPTY);
  fs.writeFileSync(path.join(root, 'game.js'), '// 原本');
  fs.writeFileSync(path.join(root, '.gitignore'), 'tools/\n');
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  if (gitRepo) { git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', '開頭'); }
  const { server, token } = createServer({ root, branch: 'test' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { server.closeAllConnections(); server.close(r); }));
  const port = server.address().port, origin = 'http://127.0.0.1:' + port;
  const ask = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, headers }, res => { let text = ''; res.on('data', c => text += c); res.on('end', () => done({ status: res.statusCode, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() })); });
    req.on('error', fail); req.end(body);
  });
  const post = (url, data, headers = {}) => ask(url, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Map-Token': token, ...headers }, body: JSON.stringify(data) });
  const rev = async () => JSON.parse((await ask('/')).text.match(/window\.MAPEDIT_BOOT=(\{.*?\})<\/script>/)[1]).rev;
  const save = async data => { const r = await post('/api/save', { base: await rev(), data }); assert.equal(r.status, 200, r.text); return r.json.rev; };
  const send = async (extra = {}) => post('/api/submit', { base: await rev(), ...extra });
  return { root, git, ask, post, rev, save, send };
}
/* 工作目錄、目前分支、main 都不可以被動到 */
const untouched = s => ({ head: s.git('symbolic-ref', 'HEAD'), main: s.git('rev-parse', 'main'), status: s.git('status', '--porcelain'), index: s.git('ls-files', '-s') });
const sent = s => s.git('show', 'map-edits:map-edits.js');

test('送出：收進 map-edits 分支，只動 map-edits.js 的資料段；不切分支、不碰 main 與工作目錄', async t => {
  const s = await open(t);
  await s.save(wall(500));
  const before = untouched(s);
  let r = await s.send({ branch: 'main', message: '; rm -rf /', args: ['push'] });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.rooms, ['court']);
  assert.deepEqual(untouched(s), before);
  assert.match(sent(s), /"court":\{"base":"0123abcd"[\s\S]*"x":500/);
  assert.equal(s.git('diff', '--name-only', 'main', 'map-edits'), 'map-edits.js');
  assert.equal(s.git('log', '-1', '--format=%an|%s', 'map-edits'), '地圖編輯器|地圖編輯器：送出修改（1 間房）');
  assert.equal(s.git('rev-parse', 'map-edits^'), before.main, '接在現在的版本後面');
  assert.equal(s.git('for-each-ref', '--format=%(refname:short)', 'refs/heads'), 'main\nmap-edits');
  /* 一樣的內容不重複送 */
  r = await s.send();
  assert.equal(r.status, 409); assert.match(r.json.error, /沒有新的修改/);
  assert.deepEqual((await s.ask('/api/submitted')).json.data, wall(500));
  /* 上一筆還沒併進去：接在它後面，不會弄丟 */
  const first = s.git('rev-parse', 'map-edits');
  await s.save(wall(600));
  assert.equal((await s.send()).status, 200);
  assert.equal(s.git('rev-parse', 'map-edits^'), first);
});

test('送出過的併進去之後：下一次接在新的版本後面', async t => {
  const s = await open(t);
  await s.save(wall(500));
  assert.equal((await s.send()).status, 200);
  s.git('checkout', '-q', '--', 'map-edits.js');
  s.git('merge', '-q', '--ff-only', 'map-edits');
  fs.writeFileSync(path.join(s.root, 'game.js'), '// 新版');
  s.git('commit', '-qam', '改遊戲');
  await s.save(wall(700));
  assert.equal((await s.send()).status, 200);
  assert.equal(s.git('rev-parse', 'map-edits^'), s.git('rev-parse', 'main'));
  assert.equal(s.git('show', 'map-edits:game.js'), '// 新版', '不會把別的檔退回舊版');
});

test('資料夾本身停在 map-edits：送出後暫存區跟得上，看起來是乾淨的', async t => {
  const s = await open(t);
  s.git('checkout', '-q', '-b', 'map-edits');
  await s.save(wall(500));
  assert.equal((await s.send()).status, 200);
  assert.equal(s.git('status', '--porcelain'), '');
  assert.match(sent(s), /"x":500/);
});

test('map-edits 正被別的資料夾打開：不送，說明原因', async t => {
  const s = await open(t), other = s.root + '-other';
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  s.git('worktree', 'add', '-q', '-b', 'map-edits', other);
  await s.save(wall(500));
  const r = await s.send();
  assert.equal(r.status, 409); assert.match(r.json.error, /別的資料夾打開著/);
});

test('安全：來源、隨機碼、版本不符都不送；檔案被塞了程式碼不送；手加的程式不會跟著送', async t => {
  const s = await open(t), rev = await s.save(wall(500));
  for (const headers of [{ Origin: 'http://evil.example' }, { 'X-Map-Token': '' }, { 'Content-Type': 'text/plain' }, { Host: 'evil.example' }])
    assert.ok((await s.post('/api/submit', { base: rev }, headers)).status >= 400, JSON.stringify(headers));
  assert.equal((await s.post('/api/submit', { base: 'old' })).status, 409);
  assert.equal((await s.post('/api/submit', {})).status, 409);
  assert.equal((await s.ask('/api/submit')).status, 404, '只收 POST');
  const file = path.join(s.root, 'map-edits.js'), good = fs.readFileSync(file, 'utf8');
  for (const bad of [good.replace(/const MAP_EDITS=[\s\S]*?;\n\/\* MAP_EDITS:END/, 'const MAP_EDITS={};alert(1);\n/* MAP_EDITS:END'),
    good.replace('"x":500', '"x":alert(1)'), good.replace('"x":500,"top":0,"art":"stone"', '"x":500,"top":0,"art":"stone","code":1')]) {
    fs.writeFileSync(file, bad);
    const r = await s.send(); assert.equal(r.status, 409, r.text); assert.match(r.json.error, /讀不懂/);
  }
  assert.equal(s.git('for-each-ref', '--format=%(refname:short)', 'refs/heads'), 'main', '一次都沒送成');
  /* 記號外面手加的程式留在自己電腦，不會跟著送出去 */
  fs.writeFileSync(file, good + '\nalert("local");\n');
  assert.equal((await s.send()).status, 200);
  assert.doesNotMatch(sent(s), /alert/);
});

test('不是 git 專案、或只換了存檔位置沒指定專案：不能送出，什麼都不動', async t => {
  const s = await open(t, { gitRepo: false });
  await s.save(wall(500));
  const r = await s.send();
  assert.equal(r.status, 409); assert.match(r.json.error, /找不到 git/);
  assert.equal((await s.ask('/api/submitted')).status, 409);
  const { server, token } = createServer({ root: REPO, editsFile: path.join(s.root, 'map-edits.js'), dataDir: path.join(s.root, 'tools') });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise(done => { server.closeAllConnections(); server.close(done); }));
  const port = server.address().port;
  const out = await (await fetch('http://127.0.0.1:' + port + '/api/submitted')).json();
  assert.equal(out.ok, false); assert.match(out.error, /不能送出/);
  assert.ok(token);
});

test('送出用的指令寫死、不經 shell、沒有推上網', () => {
  const code = fs.readFileSync(path.join(REPO, 'tools', 'map-edit', 'submit.cjs'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(code, /execFileSync\("git"/);
  assert.doesNotMatch(code, /shell\s*:|(?<![.\w])exec\(|execSync|["']push["']|["']checkout["']|["']reset["']|["']switch["']|refs\/heads\/main/);
});
