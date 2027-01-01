/* v94.1 瞬殺、爆衝不可以穿過回信室的石牆和擋路的石頭：那幾間的牆由零件自己擋人，不在 room.walls 裡，以前算不到 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('回信室 2～8：不管站在哪裡往哪邊放，瞬殺都停在石牆前面', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04']; pickJob('mechanic'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 40000 });
  let walls = 0;
  const boards = await page.evaluate(() => [2, 3, 4, 5, 6, 7, 8].filter(n => PuzzleGates.ROOMS[n]));
  assert.ok(boards.length >= 4, '盤面數 ' + boards);
  for (const n of boards) {
    await page.evaluate(n => { Zones.enter('reply-' + n, ''); }, n);
    await page.waitForFunction(n => battleScene?.quest?.key === 'reply-' + n && battleScene.hero?.body?.blocked.down, n, { timeout: 30000 });
    const r = await page.evaluate(n => {
      const s = battleScene, room = s.quest, half = s.hero.body.halfWidth, bad = [];
      /* 對照組直接看關卡資料和畫面上的石頭，不用 dashLimit 自己的算法 */
      const solid = PuzzleGates.ROOMS[n].platforms.filter(p => p.kind === 'wall').map(p => [p.x1, p.x2]);
      const stones = room.replyState?.stones || {}, defs = Object.values(PuzzleGates.ROOMS[n].doors || {}).flatMap(d => d.stones || []);
      for (const d of defs) { const o = Object.entries(stones).find(([k]) => k === d.id || k.endsWith(d.id))?.[1]; if (o?.blocks && GROUND_Y - o.curTop > 100) solid.push([d.x - d.w / 2, d.x + d.w / 2]); }
      const h = s.hero, keep = [h.x, h.y];
      for (let x = s.worldL + 40; x < s.worldW - 40; x += 15) {
        if (solid.some(([a, b]) => x > a - half && x < b + half)) continue;
        h.setPosition(x, keep[1]); s.syncHeroBody();
        for (const dir of [1, -1]) {
          const to = x + room.dashLimit(x, dir, BLINK_DISTANCE);
          for (const [a, b] of solid) if ((x - a) * (to - a) < 0 || to > a - half + 1 && to < b + half - 1) bad.push(`x${x} 往${dir > 0 ? '右' : '左'}落在 ${Math.round(to)}，牆 ${a}～${b}`);
        }
      }
      h.setPosition(...keep); s.syncHeroBody();
      return { bad, walls: solid.length };
    }, n);
    walls += r.walls;
    assert.deepEqual(r.bad, [], 'reply-' + n);
  }
  assert.ok(walls >= 1, '至少要驗到一道牆');
  /* 開門後石頭又升起：門開著時衝得過去，關回去、石頭長回原位以後又要停在前面 */
  let risen = 0;
  for (const n of boards) {
    await page.evaluate(n => { Zones.enter('reply-' + n, ''); }, n);
    await page.waitForFunction(n => battleScene?.quest?.key === 'reply-' + n && battleScene.hero?.body?.blocked.down, n, { timeout: 30000 });
    const doors = await page.evaluate(n => Object.entries(PuzzleGates.ROOMS[n].doors || {}).filter(([, d]) => (d.stones || []).some(x => x.blocksWhenClosed !== false && GROUND_Y - x.closedY > 100)).map(([k]) => k), n);
    for (const door of doors) {
      const set = open => page.evaluate(([door, open]) => {
        const room = battleScene.quest, p = room.puzzle;
        window.closedState ||= p.host.state;
        if (window.closedRoom !== room) { window.closedRoom = room; window.closedState = p.host.state; }
        p.view.change(null, window.closedState, open ? { ...window.closedState, openStack: [door] } : window.closedState);
      }, [door, open]);
      const settle = () => page.waitForFunction(() => Object.values(battleScene.quest.replyState.stones).every(o => o.curTop === o.targetTop), null, { timeout: 20000 });
      const probe = () => page.evaluate(([n, door]) => {
        const s = battleScene, room = s.quest, half = s.hero.body.halfWidth, h = s.hero, keep = [h.x, h.y], out = [];
        const now = room.replyState.stones;
        for (const d of PuzzleGates.ROOMS[n].doors[door].stones) {
          if (!now[d.id]?.blocks || GROUND_Y - now[d.id].curTop <= 100) continue;
          const a = d.x - d.w / 2, x = a - half - 30;
          h.setPosition(x, keep[1]); s.syncHeroBody();
          out.push({ id: d.id, over: Math.round(x + room.dashLimit(x, 1, BLINK_DISTANCE) - (a - half)) });
        }
        h.setPosition(...keep); s.syncHeroBody();
        return out;
      }, [n, door]);
      await settle();
      const closed = await probe();
      if (!closed.length) continue;
      await set(true); await settle();
      await set(false); await settle();
      const again = await probe();
      assert.deepEqual(again.map(o => o.id), closed.map(o => o.id), `reply-${n} ${door} 關回去後石頭沒長回來`);
      for (const o of again) assert.ok(o.over <= 1, `reply-${n} ${door} 石頭 ${o.id} 升起後瞬殺穿過去 ${o.over}px`);
      risen += again.length;
    }
  }
  assert.ok(risen >= 1, '至少要驗到一塊升回來的石頭');
  /* 真的放一次：以前從 x200 往右會落在牆的另一邊 */
  await page.evaluate(() => { Zones.enter('reply-2', ''); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-2' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { const s = battleScene; s.quest.place(200); s.face = 1; s.mana = 100; s.magicReadyAt = 0; window.blinkFrom = s.hero.x; });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  await page.evaluate(() => battleScene.startMagic(1));
  await page.waitForFunction(() => Math.abs(battleScene.hero.x - 200) > 60, null, { timeout: 8000 });
  await page.waitForTimeout(700);
  const x = await page.evaluate(() => battleScene.hero.x);
  assert.ok(x > 300 && x < 500, '瞬殺後停在石牆左邊，實際 x=' + Math.round(x));
  /* 揮擊與迴旋扳手也停在石牆前：以前隔著牆打得到後面的怪。站在牆頂往外打則不擋 */
  const reach = await page.evaluate(() => {
    const s = battleScene, w = PuzzleGates.ROOMS[2].platforms.find(p => p.kind === 'wall'), low = GROUND_Y - 60, high = w.y - 80;
    return { w: [w.x1, w.x2], right: s.attackBarrier(w.x1 - 21, low, 1, 40), left: s.attackBarrier(w.x2 + 21, low, -1, 40), over: s.attackBarrier(w.x1 - 21, high, 1, 40) };
  });
  assert.deepEqual([reach.right, reach.left], reach.w, '貼牆時攻擊停在牆面');
  assert.ok(reach.over > reach.w[1], '從牆頂上方打過去不擋 ' + JSON.stringify(reach));
  assert.deepEqual(errors, []);
});
