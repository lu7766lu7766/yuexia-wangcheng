/* v95 走不過去的盡頭一定看得到牆（使用者 2026-12-31：鐘樓 3/3、下水道 3/3）。
   全城每間房的左右兩側、每一層站得住的地方，真的按住方向走過去：出得去就算過；出不去，人面前要有看得到的東西。 */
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

/* 站到盡頭旁邊往外走 40 格，回報：出去了、或停在哪裡、面前有沒有看得到的東西 */
const probe = () => {
  phaserGame.loop.sleep();
  const s = battleScene, q = s.quest, h = s.hero, W = s.worldW, out = []; let t = s.time.now, went = '';
  const real = Zones.edgeGo, go = q.go; Zones.edgeGo = (room, to) => { went = to || 'x'; return true; }; q.go = to => { went = to || 'x'; };
  q.busy = false; if (q.phase === 'scene') q.phase = 'play';
  const shown = o => { for (let p = o; p; p = p.parentContainer) if (!p.active || !p.visible || p.alpha <= .5) return false; return true; };
  const box = a => { const o = a?.o || a; if (!o || !shown(o)) return null; if (a.o) return [o.y + a.top, o.y + a.bottom]; if (o.gateH) return [o.y - o.gateH, o.y]; const r = o.getBounds?.(); return r && [r.y, r.bottom]; };
  for (const right of [false, true]) {
    const edge = right ? W : 0, near = x => Math.abs(x - edge) < 130;
    const tops = [GROUND_Y, ...(s.ledges || []).filter(p => near(right ? p.x2 : p.x1)).map(p => p.top)];
    for (const top of new Set(tops)) {
      if (q.key === 'stack-6' && right && top === GROUND_Y) continue; /* 崖壁裡面，走不到 */
      if (top === GROUND_Y && q.overGap?.(right ? W - 70 : 70)) continue;
      went = ''; const x0 = right ? W - 120 : 120;
      h.setPosition(x0, top - (h.body.bottom - h.y)); h.body.reset(x0, h.y); h.setVelocity(0, 0); s.syncHeroBody(); q.lastX = x0; s.hurtUntil = s.lockUntil = 0; s.invulnUntil = 1e15;
      let bottom = top;
      for (let i = 0, still = 0, x = h.x; i < 400 && still < 25 && !went; i++) { /* 演出、打鬥開場時不能動：等演完再算 */
        BattleInput.axisX = right ? 1 : -1; /* 對話一打開會清掉方向 */
        t += 1000 / 60; phaserGame.step(t, 1000 / 60); if (battleScene !== s || s.quest !== q) { went = 'x'; break; }
        if (s.physics.world.isPaused) s.clearHitstop(); if (QuestUi.open) QuestUi.close?.();
        if (QuestUi.open || q.busy || q.phase === 'scene' || s.handsOff || i < 20) { if (i === 200) { q.busy = false; if (q.phase === 'scene') q.phase = 'explore'; } continue; }
        still = Math.abs(h.x - x) < .5 ? still + 1 : 0; x = h.x;
      }
      BattleInput.axisX = 0; if (went) continue;
      bottom = h.body.bottom; if (bottom > GROUND_Y + 10) continue; /* 掉進缺口＝有路 */
      const gap = Math.abs(h.x - edge);
      if (gap > 140) continue; /* 路上就被別的東西擋住：那是 visible-walls 的事 */
      const walls = (q.walls || []).filter(w => w.on() && Math.abs(w.x - h.x) < w.half + 60);
      const seen = walls.some(w => w.isFog ? shown(w.fog.sprite) : [].concat(w.art || []).map(box).some(b => b && Math.min(b[1], bottom) - Math.max(b[0], bottom - 110) >= 30));
      if (!seen) out.push(`${right ? '右' : '左'} 高度${Math.round(bottom)} 停在離邊 ${Math.round(gap)}（${[q.phase, q.busy, QuestUi.open, s.physics.world.isPaused, s.dead, s.dash ? 'dash' : '', Math.round(h.body.velocity.x), s.lockUntil > t, s.hurtUntil > t]}）`);
    }
  }
  Zones.edgeGo = real; q.go = go; phaserGame.loop.wake();
  return out;
};

for (const mobile of [false, true]) test('每間房左右盡頭：走不出去的地方都看得到牆 ' + (mobile ? '手機' : '桌機'), { timeout: 400000 }, async t => {
  const page = await open(t, mobile), rooms = await page.evaluate(() => Object.keys(ZONES.rooms)), bad = []; let n = 0;
  assert.ok(rooms.length > 80);
  for (const key of rooms) {
    await page.evaluate(k => { battleScene.quest.old = true; Zones.enter(k, ''); }, key);
    const kind = await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body && !enteringExplore && (q.walls ? 'room' : 'boss'); }, key, { timeout: 30000 }).then(h => h.jsonValue(), async e => { throw new Error(key + ' 進不去：' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.key, battleScene?.quest?.phase, battleScene?.sys?.isActive(), typeof enteringExplore !== 'undefined' && enteringExplore, phaserGame.loop.running])) + e.message); });
    if (kind === 'boss') continue; /* Boss 戰場有自己的場景 */
    n++; for (const x of await page.evaluate(probe)) bad.push(key + '：' + x);
  }
  assert.ok(n > 80, '掃到的房間數 ' + n); assert.deepEqual(bad, []);
});
