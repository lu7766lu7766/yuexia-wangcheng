/* 地圖編輯器瀏覽器測試共用的步驟：開一個存到暫存資料夾的編輯器、走路、拖拉 */
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createServer } = require('../../tools/map-edit/server.cjs');
const ROOT = path.join(__dirname, '..', '..');

function tempRepo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-repo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@localhost', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@localhost' };
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  fs.writeFileSync(path.join(dir, 'map-edits.js'), fs.readFileSync(path.join(ROOT, 'map-edits.js'), 'utf8').replace(/(MAP_EDITS:START \*\/\n)[\s\S]*?(\n\/\* MAP_EDITS:END)/, '$1const MAP_EDITS={};$2'));
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', '開頭');
  return { dir, git };
}

/* opts.repo＝「送出」要收進哪個（暫時的）git 專案；沒給就不能送出 */
async function editor(t, opts = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-editor-')), edits = path.join(tmp, 'map-edits.js');
  fs.writeFileSync(edits, fs.readFileSync(path.join(ROOT, 'map-edits.js'), 'utf8').replace(/(MAP_EDITS:START \*\/\n)[\s\S]*?(\n\/\* MAP_EDITS:END)/, '$1const MAP_EDITS={};$2'));
  const { server } = createServer({ root: ROOT, editsFile: edits, dataDir: tmp, repo: opts.repo });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(async () => { await browser.close(); server.closeAllConnections(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 720 } });
  /* 玩家平常的存檔放一個記號：編輯器跑完要原封不動 */
  await context.addInitScript(() => { window.__real = window.localStorage; window.__real.setItem('wangcheng-auto', 'sentinel'); });
  const page = await context.newPage(), errors = [], outside = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.asked = []; page.refuse = null; /* 對話框一律按確定，除非 page.refuse 對得上 */
  page.on('dialog', d => { page.asked.push(d.message()); return page.refuse?.test(d.message()) ? d.dismiss() : d.accept(); });
  page.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  t.after(() => { assert.deepEqual(errors, []); assert.deepEqual(outside, [], '編輯器不連外面'); });
  await page.goto(base);
  await ready(page);
  return { page, tmp, edits };
}
const ready = page => page.waitForFunction(() => /在這裡補牆|要再看/.test(document.getElementById('me-status')?.textContent || '') && battleScene?.quest?.key && !enteringExplore, null, { timeout: 90000 });
const frames = async (page, n) => { await page.evaluate(() => { window.__f = battleScene.game.loop.frame; }); await page.waitForFunction(n => battleScene.game.loop.frame - window.__f >= n, n); };
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body && !enteringExplore && !document.getElementById('me-again').disabled, key, { timeout: 40000 });
const state = page => page.evaluate(() => {
  const s = battleScene, q = s.quest, w = q.walls.filter(w => w.edit);
  return { key: q.key, x: s.hero.x, walls: w.map(w => ({ x: w.x, shown: !!(w.art.o.active && w.art.o.visible) })), data: JSON.parse(MapEdits.serialize(MAP_EDITS)), status: document.getElementById('me-status').textContent };
});
/* 把主角放到地面的 x，面向右，按住右鍵走；回傳停下來或走到 goal 的位置 */
async function walk(page, from, goal) {
  await page.evaluate(x => { document.activeElement?.blur(); battleScene.quest.place(x); battleScene.face = 1; battleScene.invulnUntil = 1e12; }, from);
  await frames(page, 4);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(goal => {
    const x = battleScene.hero.x, m = window.__walk ||= { x: -1, n: 0 };
    m.n = Math.abs(x - m.x) < .5 ? m.n + 1 : 0; m.x = x;
    return x >= goal || x > 0 && m.n > 30;
  }, goal, { polling: 'raf', timeout: 30000 });
  const x = await page.evaluate(() => { window.__walk = null; return battleScene.hero.x; });
  await page.keyboard.up('ArrowRight');
  return x;
}
const shot = async (page, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };
async function goRoom(page, key) {
  await page.fill('#me-search', key);
  await page.press('#me-search', 'Enter');
  await inRoom(page, key);
  await frames(page, 10);
}

/* ---------- 搬石台・缺口：一律用真滑鼠 ---------- */
const screen = (page, x, y) => page.evaluate(([x, y]) => {
  const r = battleScene.game.canvas.getBoundingClientRect(), c = battleScene.cameras.main, s = battleScene.scale;
  return [r.left + (x - c.scrollX) * r.width / s.width, r.top + (y - c.scrollY) * r.height / s.height];
}, [x, y]);
/* 放開滑鼠後面板會自己重進房間：等它進完 */
const settled = async page => {
  await page.waitForFunction(() => !document.getElementById('mapedit').dataset.pending && !document.getElementById('me-again').disabled && battleScene.quest && battleScene.hero?.body && !enteringExplore, null, { timeout: 40000 });
  await frames(page, 8);
};
/* 人站到 x，等鏡頭停下來（拖曳的座標要照停好的鏡頭算） */
async function stand(page, x) {
  await page.evaluate(() => { document.activeElement?.blur(); });
  await page.keyboard.press('ArrowLeft'); /* 看過別處的話，按一下走路鍵，鏡頭才回到人身上 */
  await page.evaluate(x => { battleScene.quest.place(x); }, x);
  await page.waitForFunction(() => {
    const c = battleScene.cameras.main, m = window.__cam ||= { x: -1, y: 0, n: 0 };
    m.n = Math.abs(c.scrollX - m.x) < .25 && Math.abs(c.scrollY - m.y) < .25 ? m.n + 1 : 0; m.x = c.scrollX; m.y = c.scrollY; /* 往上長的房間上下也要停 */
    /* 還要真的在主角該在的位置：電腦忙的時候連續幾格沒動不代表停好了 */
    const want = c.clampX(battleScene.hero.x - c.followOffset.x - c.width / 2), dead = (c.deadzone?.width || 0) / 2 + 3;
    if (m.n < 8 || Math.abs(c.scrollX - want) > dead) return false;
    window.__cam = null; return true;
  }, null, { polling: 'raf', timeout: 30000 });
}
async function press(page, from) { await page.mouse.move(...await screen(page, ...from)); await page.mouse.down(); }
const to = async (page, at) => { await page.mouse.move(...await screen(page, ...at), { steps: 6 }); await frames(page, 2); };
async function drag(page, from, end) { await press(page, from); await to(page, end); await page.mouse.up(); await settled(page); }
const geometry = page => page.evaluate(() => {
  const d = ZONES.rooms[battleScene.quest.key];
  return { gaps: (d.gaps || []).map(g => [g.from, g.to]), steps: (d.steps || []).map(p => [p.x1, p.x2, p.top]), live: battleScene.ledges.map(p => [p.x1, p.x2, p.top]), grounds: battleScene.grounds.map(g => [Math.round(g.body.x), Math.round(g.body.right)]) };
});
const hasRow = (rows, row) => rows.some(r => r.join() === row.join());
/* 放到空中讓他掉下來，回傳腳停在哪個高度 */
async function land(page, x, y) {
  await page.evaluate(([x, y]) => { battleScene.invulnUntil = 1e12; battleScene.quest.place(x, y); battleScene.hero.setVelocity(0, 0); }, [x, y]);
  await frames(page, 45);
  return page.evaluate(() => Math.round(battleScene.hero.body.bottom));
}
const moves = async page => (await state(page)).data[await page.evaluate(() => battleScene.quest.key)]?.edits || [];
const status = page => page.textContent('#me-status');

/* 不要匯出 chromium：快轉工具看到有 chromium.launch 的模組會當成 Playwright 本體 */
module.exports = { ROOT, tempRepo, editor, ready, frames, inRoom, state, walk, shot, goRoom, screen, settled, stand, press, to, drag, geometry, hasRow, land, moves, status };
