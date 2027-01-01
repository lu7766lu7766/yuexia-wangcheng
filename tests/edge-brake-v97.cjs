/* v97 按住方向鍵走邊緣換房：門邊就有洞的房間，先在洞口站住半秒多（edge-brake.js），不會還沒看清楚就掉下去。
   全城掃一遍哪些房間的洞離落點不到 180px，每一間都真的按著鍵走過去。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, mobile) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob('builder'); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] }; Gates.last = Date.now(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  return page;
}


const close = () => {
  const out = [];
  for (const z of Object.values(Castle.zones)) for (const [k, list] of Object.entries(z.openings)) for (const o of list) {
    if (!o.to || !['left', 'right'].includes(o.dir) || o.pass || o.kind === 'door') continue;
    const room = ZONES.rooms[o.to]; if (!room) continue;
    const back = Castle.openings(o.to).find(b => b.id === o.at), y = o.toY ?? back?.y ?? GROUND_Y; if (Math.abs(y - GROUND_Y) > 4) continue;
    const w = room.width || 1170, go = o.dir === 'right' ? 1 : -1, x = o.toX ?? (go > 0 ? 84 : w - 84);
    const pits = [...(room.gaps || []).map(g => [g.from, g.to]), ...Castle.openings(o.to).filter(b => b.pass === 'hole' && b.dir === 'down' && Math.abs(Passage.y(b) - GROUND_Y) < 4).map(b => Passage.range(b))];
    if (pits.some(([a, b]) => (go > 0 ? a - x : x - b) < 180 && (go > 0 ? b > x : a < x))) out.push({ from: k, id: o.id, to: o.to, go });
  }
  return out;
};
/* 換過去（方向鍵一直按著）、逐格看：洞口站住多久、有沒有掉下去 */
const cross = async ({ from, id, to, go }) => {
  const op = Object.values(Castle.zones).flatMap(z => z.openings[from] || []).find(o => o.id === id);
  delete op.need; delete op.needRoute; delete op.ready;
  const wait = f => new Promise((ok, no) => { const t0 = performance.now(), tick = () => f() ? ok() : performance.now() - t0 > 15000 ? no(new Error(from + '→' + to + ' 等不到 ' + f)) : requestAnimationFrame(tick); tick(); });
  battleScene.quest.old = true; Zones.enter(from, id);
  await wait(() => battleScene?.quest?.key === from && !battleScene.quest.old && !battleScene.quest.busy && battleScene.kbReady && battleScene.hero.body);
  QuestUi.close?.(); BattleInput.axisX = go; battleScene.quest.edgeLockUntil = 0; if (!Zones.edgeGo(battleScene.quest, op.to, op.dir, op)) throw new Error('走不出去 ' + from + '.' + id);
  await wait(() => { BattleInput.axisX = go; return battleScene?.quest?.key === to && !battleScene.quest.old && battleScene.hero?.body && !battleScene.passageSlide; });
  const s = battleScene, h = s.hero; let held = 0, first = 0, fell = 0; const t0 = s.time.now;
  await wait(() => { BattleInput.axisX = go; const now = s.time.now; if (battleScene !== s) { fell ||= now; return true; }
    if (s.quest.edgeBrake?.until) { first ||= now; held = now - first; } if (h.body.bottom > GROUND_Y + 12) fell ||= now; return fell || now - t0 > 2600; });
  BattleInput.axisX = 0;
  return { room: to, held: Math.round(held), fell: fell ? Math.round(fell - t0) : 0, first: first ? Math.round(first - t0) : 0, x: Math.round(h.x) };
};

/* 分三批、各開一個頁面同時走 */
for (const part of [0, 1, 2]) test('門邊就有洞的房間：按著走進去會先在洞口站住，不會直接掉下去 ' + (part + 1) + '/3', { timeout: 120000 }, async t => {
  const page = await open(t), list = await page.evaluate(close);
  assert.ok(list.length >= 4, JSON.stringify(list));
  const out = []; for (const o of list.filter((_, i) => i % 3 === part)) out.push(await page.evaluate(cross, o));
  t.diagnostic(JSON.stringify(out));
  assert.deepEqual(out.filter(o => o.fell && o.held < 480), [], '沒站住就掉下去');
});
