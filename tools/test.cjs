/* 測試總入口：
     node tools/test.cjs                 全套
     node tools/test.cjs v93-trunk sfx   只跑檔名含這些字的測試
     node tools/test.cjs --quick         只跑不開瀏覽器的純邏輯測試（十幾秒）
   選項：--jobs=5 同時幾個、--real 全部原速、--log=資料夾 留紀錄、--save 更新 tests/timings.json
   快轉：測試在「等」的時候遊戲全速往前推（tools/test-turbo.cjs），載圖時自動降回原速。
   快轉沒過的一律用原速單獨重跑，以原速結果為準；兩次結果不同的會另外列出，要查原因。 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawn, spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), flag = n => args.find(a => a === '--' + n || a.startsWith('--' + n + '='));
/* 看說明或打錯選項都不可以變成「跑整套」：全套要好幾十分鐘，還會占掉別人的名額 */
if (flag('help') || args.includes('-h')) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*\s?/, '')); process.exit(0); }
{ const odd = args.filter(a => a.startsWith('-') && !/^--(quick|real|save|jobs=\d+|log=.+)$/.test(a)); if (odd.length) { console.error('看不懂的選項，一條都沒跑：' + odd.join(' ')); process.exit(2); } }
const val = (n, d) => flag(n)?.split('=')[1] ?? d, words = args.filter(a => !a.startsWith('--'));

/* 終端機可能跑在 Rosetta 底下：node 就算是原生的，它開出來的 Chrome 也會跟著變成轉譯版，慢好幾倍。
   所以在 Apple 晶片上一律用 arch -arm64 重開自己一次，整串子程序就都是原生的。 */
if (process.platform === 'darwin' && !process.env.TEST_ARCH && spawnSync('sysctl', ['-n', 'hw.optional.arm64']).stdout?.toString().trim() === '1') {
  const own = path.join(os.homedir(), '.nvm/versions/node'), list = fs.existsSync(own) ? fs.readdirSync(own).map(v => path.join(own, v, 'bin/node')) : [];
  for (const node of [process.execPath, ...list.reverse()]) {
    if (spawnSync('arch', ['-arm64', node, '-v']).status === 0)
      process.exit(spawnSync('arch', ['-arm64', node, __filename, ...args], { stdio: 'inherit', env: { ...process.env, TEST_ARCH: '1' } }).status ?? 1);
  }
}
if (!process.env.PLAYWRIGHT_MODULE) {
  const codex = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  if (fs.existsSync(codex)) process.env.PLAYWRIGHT_MODULE = codex;
}

/* 量真實時間、下載量、記憶體或聲音的測試不快轉 */
const REAL = /^(load-|castle-memory|memory-switch|passage-v93|sfx|audio\.|music-v|offline|ch1-v94|boot-recovery|motion-regression|fx-pool)/;
const REAL_NAME = /^(遊戲時鐘：|瀏覽器真的卡住時)/; /* 測試自己用忙等製造卡頓：快轉的時鐘不會走，會等到逾時 */
const SPLIT = 45; /* 原速超過這麼多秒的檔拆成一條一條，免得最後等一個大檔 */
const TIMES = path.join(ROOT, 'tests/timings.json'), times = fs.existsSync(TIMES) ? JSON.parse(fs.readFileSync(TIMES, 'utf8')) : {};
const esc = s => '^' + s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '$';
let files = fs.readdirSync(path.join(ROOT, 'tests')).filter(f => /\.(cjs|js)$/.test(f));
if (words.length) files = files.filter(f => words.some(w => f.includes(w)));
if (flag('quick')) files = files.filter(f => !/playwright|require\('\.\/(helpers|v[0-9]|.*-v[0-9])/.test(fs.readFileSync(path.join(ROOT, 'tests', f), 'utf8'))); /* 不開瀏覽器的純邏輯測試 */

if (!files.length) { console.error('沒有符合的測試檔，一條都沒跑：' + args.join(' ')); process.exit(2); }
const units = [];
for (const file of files) {
  const t = times[file] || {}, names = Object.keys(t), sum = names.reduce((a, n) => a + t[n], 0), real = !!flag('real') || REAL.test(file);
  if (sum < SPLIT || names.length < 2) { units.push({ file, real, est: sum || 20 }); continue; }
  const big = names.filter(n => t[n] >= 12 || REAL_NAME.test(n));
  for (const n of big) units.push({ file, real: real || REAL_NAME.test(n), est: t[n], only: [n] });
  /* 剩下的一包用「排除」來選：之後新加、還沒有紀錄的測試一定跑得到 */
  units.push({ file, real, est: sum - big.reduce((a, n) => a + t[n], 0) + 1, skip: big });
}
units.sort((a, b) => b.est - a.est);

const LOG = path.resolve(val('log', path.join(os.tmpdir(), 'yunxia-test-' + process.pid))); fs.mkdirSync(LOG, { recursive: true });
for (const f of fs.readdirSync(LOG)) if (f.endsWith('.tap')) fs.unlinkSync(path.join(LOG, f));
const git = (...a) => spawnSync('git', ['-C', ROOT, ...a]).stdout?.toString().trim() || '';
const env = { ...process.env }; for (const k of Object.keys(env)) if (/SHOT/.test(k) || k === 'BROWSER') delete env[k];
const auto = Math.max(2, Math.min(6, Math.floor(os.cpus().length / 2))), jobs = Math.max(1, Math.floor(+val('jobs', auto)) || 1); /* 寫 0 或亂寫也至少跑一份，不可以一條都沒跑就回報成功 */
console.log(`受測 ${git('rev-parse', '--short', 'HEAD')}${git('status', '--porcelain', '-uno') ? '（有未提交修改）' : ''}　${files.length} 檔分成 ${units.length} 份，同時 ${jobs} 份　紀錄 ${LOG}`);

/* 全機共用名額：好幾個代理同時測試時，全部加起來最多 6 份，免得電腦過載讓大家一起變慢、誤判逾時。
   名額是一個檔，裡面寫程序編號；程序不在了就當作空位收回。 */
const SLOTS = path.join(os.tmpdir(), 'yunxia-test-slots'), MAX = 6; fs.mkdirSync(SLOTS, { recursive: true });
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const mine = new Set(); process.on('exit', () => { for (const f of mine) fs.rmSync(f, { force: true }); });
const kids = new Set(); /* 被中斷時先把正在跑的子程序收掉，才放掉名額 */
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { for (const k of kids) try { process.kill(-k.pid, 'SIGTERM'); } catch {} setTimeout(() => process.exit(130), 1500); });
/* 上一次被硬關掉時留下的測試瀏覽器會一直佔記憶體：開跑前收掉「從這個資料夾開的、主程式已經不在的」那些，別人的不碰 */
if (process.platform === 'darwin') for (const line of (spawnSync('ps', ['-axo', 'pid=,ppid=,command=']).stdout || '').toString().split('\n')) {
  const m = /^\s*(\d+)\s+1\s+.*Google Chrome .*--headless.*playwright_chromiumdev_profile/.exec(line); if (!m) continue;
  const cwd = /^n(.*)$/m.exec((spawnSync('lsof', ['-a', '-p', m[1], '-d', 'cwd', '-Fn']).stdout || '').toString())?.[1];
  if (cwd && fs.realpathSync(ROOT) === (fs.existsSync(cwd) ? fs.realpathSync(cwd) : cwd)) try { process.kill(+m[1], 'SIGTERM'); } catch {}
}
const slot = async () => {
  for (;;) {
    for (let i = 0; i < MAX; i++) {
      const f = path.join(SLOTS, String(i));
      try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); mine.add(f); return () => { mine.delete(f); fs.rmSync(f, { force: true }); }; } catch (e) { if (e.code !== 'EEXIST') throw e; }
      try { const pid = +fs.readFileSync(f, 'utf8'); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch {}
    }
    await new Promise(r => setTimeout(r, 200 + Math.random() * 400));
  }
};

let serial = 0;
const run = async (u, real) => { const free = await slot(); try { return await runNow(u, real); } finally { free(); } };
const runNow = (u, real) => new Promise(done => {
  const out = path.join(LOG, String(++serial).padStart(4, '0') + '-' + u.file + (real && !u.real ? '-原速' : '') + '.tap'), fd = fs.openSync(out, 'w');
  const a = real ? [] : ['--require', path.join(__dirname, 'test-turbo.cjs')];
  a.push('--test', '--test-concurrency=1', '--test-reporter=tap');
  if (u.only) a.push('--test-name-pattern=' + u.only.map(esc).join('|'));
  if (u.skip?.length) a.push('--test-skip-pattern=' + u.skip.map(esc).join('|'));
  const kid = spawn(process.execPath, [...a, 'tests/' + u.file], { cwd: ROOT, env: { ...env, TURBO: real ? '' : '1' }, stdio: ['ignore', fd, fd], detached: true }); kids.add(kid); /* 自成一組：被中斷時連同裡面的測試與瀏覽器一起收掉 */
  kid.on('close', (code, signal) => {
    kids.delete(kid); fs.closeSync(fd);
    const s = fs.readFileSync(out, 'utf8'), res = [];
    for (const m of s.matchAll(/^(not )?ok \d+ - (.*?)( # (?:SKIP|TODO).*)?\n  ---\n  duration_ms: ([\d.]+)/gm)) res.push({ name: m[2].replace(/\\(.)/g, '$1'), ok: !m[1], skip: !!m[3], s: +m[4] / 1000 });
    /* 整個檔當掉時，node 會用檔名回報一條；檔名不是測試，成功時不算數、失敗時整份重跑 */
    const whole = res.findIndex(r => r.name === 'tests/' + u.file);
    /* 例外：整份就是一支腳本、沒有分條的檔（hero-visual.cjs），整份跑完又成功就算一條過 */
    const script = whole >= 0 && res.length === 1 && res[0].ok && !u.only && !code && !signal;
    if (whole >= 0 && !script) res.splice(whole, 1);
    /* 照紀錄裡的名字去挑、檔好好跑完卻一條都沒對到：那條改名或刪了（新名字在剩下那一份會跑到），最後列在「紀錄裡有、這次沒跑到」 */
    const gone = u.only && u.est && !res.length && !code && !signal;
    if (!gone && (code || signal || !res.length && !u.skip?.length) && !res.some(r => !r.ok)) res.push({ name: '(整份沒跑完)', ok: false, s: 0 }); /* 被中斷、或一條都沒跑到，都算沒過；大測試都拆出去的檔，剩下那份本來就可能是空的 */
    done({ res, out });
  });
});

(async () => {
  const t0 = Date.now(), total = { pass: 0, skip: 0 }, retry = [], failed = [], odd = [], seen = {}; let ended = 0, next = 0;
  const note = (u, r) => { (seen[u.file] ||= {})[r.name] = r.s; };
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < units.length) {
      const u = units[next++], { res, out } = await run(u, u.real);
      for (const r of res) {
        note(u, r);
        if (r.ok) total[r.skip ? 'skip' : 'pass']++;
        else { (u.real ? failed : retry).push({ u, name: r.name, out }); console.log(`${u.real ? '✗ 沒過' : '… 快轉沒過，等一下原速重跑'}　${u.file}　${r.name}`); }
      }
      if (++ended % 25 === 0) console.log(`　${ended}/${units.length} 份　${Math.round((Date.now() - t0) / 1000)} 秒`);
    }
  }));
  /* 原速重跑：同時最多 3 條，讓時間敏感的測試有足夠的資源 */
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(3, jobs) }, async () => {
    while (k < retry.length) {
      const f = retry[k++], whole = f.name.startsWith('('), { res, out } = await run(whole ? f.u : { file: f.u.file, only: [f.name] }, true);
      const bad = res.filter(r => !r.ok);
      if (!res.some(r => r.ok && !r.skip) || bad.length) { failed.push({ ...f, out }); console.log(`✗ 沒過　${f.u.file}　${f.name}`); }
      else { odd.push(f); total.pass += whole ? res.length : 1; }
    }
  }));
  if (odd.length) { console.log(`\n快轉沒過、原速有過 ${odd.length} 條（以原速為準；常常出現的要查原因）：`); for (const f of odd) console.log(`　${f.u.file}　${f.name}`); }
  if (failed.length) { console.log(`\n沒過 ${failed.length} 條：`); for (const f of failed) console.log(`　${f.u.file}　${f.name}\n　　${f.out}`); }
  /* 有紀錄卻沒跑到的測試：名字改了或被刪了，列出來免得漏測 */
  const lost = files.flatMap(f => Object.keys(times[f] || {}).filter(n => !(n in (seen[f] || {}))).map(n => f + '　' + n));
  if (lost.length) { console.log(`\n紀錄裡有、這次沒跑到 ${lost.length} 條（改名或刪除就用 --save 更新紀錄）：`); for (const n of lost) console.log('　' + n); }
  if (flag('save') && !failed.length) {
    for (const f of files) times[f] = Object.fromEntries(Object.entries(seen[f] || {}).map(([n, s]) => [n, Math.round(s * 10) / 10]));
    fs.writeFileSync(TIMES, JSON.stringify(Object.fromEntries(Object.entries(times).filter(([f]) => fs.existsSync(path.join(ROOT, 'tests', f))).sort()), null, 1) + '\n');
  }
  console.log(`\n通過 ${total.pass}　略過 ${total.skip}　沒過 ${failed.length}　共 ${total.pass + total.skip + failed.length} 條　${((Date.now() - t0) / 60000).toFixed(1)} 分鐘`);
  process.exit(failed.length ? 1 : 0);
})();
