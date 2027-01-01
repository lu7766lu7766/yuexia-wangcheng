/* 使用者 2027-01-01：「回車鈴是否改成讓車子原路跑回來，而非瞬移回來」。
   每一間礦車房、每一次回車（搖鈴、送達後自動回車、鎖台回西岸）：車子一格一格沿著軌道回去，中途不跳；
   還在回來時不能發車；半路走出房間再回來，車在發車台。SHOTS=資料夾 會存圖 */
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; });
  return page;
}
async function go(page, key) {
  await page.evaluate(k => { battleScene.quest.old = true; Zones.enter(k, ''); }, key);
  await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && battleScene.quest.puzzle, key, { timeout: 30000 });
  /* 每一格記下礦車在哪；車頭那張是載人時的前擋板，不算 */
  await page.evaluate(() => {
    const s = battleScene; window.cartNow = () => s.children.list.find(o => o.active && o.depth === 7.2 && /^m-cart/.test(o.texture?.key || ''));
    window.track = []; if (window.trackStep) s.events.off('postupdate', window.trackStep); window.trackStep = () => { const c = cartNow(); if (c) track.push([c.x, c.y]); }; s.events.on('postupdate', trackStep);
  });
}
const calm = page => page.waitForFunction(() => !battleScene.quest.puzzle.host.running && battleScene.quest.phase !== 'scene', null, { timeout: 15000 });
/* 等車停住：連續 12 格沒動 */
const parked = page => page.waitForFunction(() => { const t = track.slice(-12); return t.length === 12 && t.every(p => p[0] === t[0][0] && p[1] === t[0][1]); }, null, { timeout: 15000 });

for (const key of ['map-2', 'map-3', 'map-4', 'map-5', 'map-7', 'map-8']) test(`${key}：每次回車都沿著軌道跑回來`, { timeout: 120000 }, async t => {
  const page = await open(t); await go(page, key);
  const acts = [];
  for (let step = 0; step < 24; step++) {
    const act = await page.evaluate(first => {
      const q = battleScene.quest, h = q.puzzle.host, a = first && h.can('launch') ? 'launch' : q.done(q.data.solve) ? null : h.next();
      if (!a || a === 'reset') return null;
      track.length = 0; h.act(a); return a;
    }, step === 0);
    if (!act) break;
    acts.push(act);
    if (/^(recall|returnDockE)$/.test(act)) {
      if (process.env.SHOTS) { await page.waitForTimeout(330); await page.screenshot({ path: path.join(process.env.SHOTS, `${key}-${step}-${act}.png`) }); }
    }
    await calm(page);
    await page.waitForTimeout(700); /* 送達後停半秒才回頭 */
    await parked(page);
    const r = await page.evaluate(() => { let jump = 0, moved = 0; for (let i = 1; i < track.length; i++) { const d = Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]); if (d > jump) jump = d; if (d > .5) moved++; } return { jump, moved, frames: track.length }; });
    if (/^(recall|returnDockE)$/.test(act)) assert.ok(r.moved > 8, `${key} ${act} 要看得到車子在跑：${JSON.stringify(r)}`);
    assert.ok(r.jump < 130, `${key} 第 ${step} 步 ${act} 車子跳了 ${JSON.stringify(r)}`);
  }
  assert.ok(await page.evaluate(() => battleScene.quest.done(battleScene.quest.data.solve)), key + ' 照最短解要解得開：' + acts);
});

test('車子還在回來就按發車：記著，一到站就出發；半路走掉再回來，車在發車台', { timeout: 90000 }, async t => {
  const page = await open(t); await go(page, 'map-2');
  await page.evaluate(() => battleScene.quest.puzzle.host.act('launch')); await calm(page);
  const out = await page.evaluate(() => { const q = battleScene.quest, h = q.puzzle.host; h.act('recall'); q.thing('launch').use(); return { running: h.running, cart: h.state.cart }; });
  assert.deepEqual(out, { running: false, cart: 'start' }, '車還沒到，不會從半路出發');
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running, null, { timeout: 5000 }); await calm(page);
  assert.notEqual(await page.evaluate(() => battleScene.quest.puzzle.host.state.cart), 'start');
  await page.evaluate(() => { track.length = 0; battleScene.quest.puzzle.host.act('recall'); }); await page.waitForTimeout(500); await parked(page);
  const dock = await page.evaluate(() => [cartNow().x, cartNow().y]);
  await page.evaluate(() => battleScene.quest.puzzle.host.act('launch')); await calm(page);
  await page.evaluate(() => battleScene.quest.puzzle.host.act('recall')); await page.waitForTimeout(150);
  await go(page, 'map-3'); await go(page, 'map-2');
  assert.deepEqual(await page.evaluate(() => [cartNow().x, cartNow().y]), dock);
});

/* 驗收 2027-01-01：走錯房間要叫兩次車，第二次叫的時候車還在路上，不可以跳到中轉站；車停在外面時離房再進，車要還在那一站 */
test('第 4 房連叫兩次、車在外面時離房再進：車子都接著跑，不跳', { timeout: 120000 }, async t => {
  const page = await open(t); await go(page, 'map-4');
  const act = a => page.evaluate(a => battleScene.quest.puzzle.host.act(a), a), seat = () => page.evaluate(() => [Math.round(cartNow().x), Math.round(cartNow().y)]);
  const dock = await seat();
  await act('launch1'); await calm(page); await act('launch2'); await calm(page); await parked(page);
  assert.equal(await page.evaluate(() => battleScene.quest.puzzle.host.state.cart), 'room', '要先走錯房間');
  const out = await seat();
  await go(page, 'map-3'); await go(page, 'map-4');
  assert.deepEqual(await seat(), out, '再進來車還停在那一站');
  await page.evaluate(() => { track.length = 0; }); await act('recall'); await page.waitForTimeout(250); await act('recall');
  await page.waitForTimeout(300); await parked(page);
  const jump = await page.evaluate(() => Math.max(...track.slice(1).map((p, i) => Math.hypot(p[0] - track[i][0], p[1] - track[i][1]))));
  assert.ok(jump < 130, '車子跳了 ' + jump); assert.deepEqual(await seat(), dock);
});

/* 使用者 2027-01-01：「回車鈴跟發車通常都很近，畫面已經很擠」→ 合成一支桿子 */
test('一支桿子管來回：車在外面時桿子寫「叫車回來」，扳下去車回來，再變回「發車」；地上沒有回車鈴', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const [key, id] of [['map-2', 'launch'], ['map-4', 'launch1'], ['map-8', 'launch']]) {
    await go(page, key);
    const plate = () => page.evaluate(() => battleScene.children.list.filter(o => o.type === 'Text' && o.active).map(o => o.text));
    assert.ok(!(await plate()).some(x => /鈴/.test(x)), key + ' 地上不該再有鈴');
    const label = await page.evaluate(() => battleScene.quest.puzzle.host.state.room === 4 ? '出發' : '發車');
    assert.ok((await plate()).includes(label), key);
    await page.evaluate(i => battleScene.quest.thing(i).use(), id); await calm(page); await page.waitForTimeout(120);
    assert.ok((await plate()).includes('叫車回來'), key + ' 車在外面');
    await page.evaluate(() => { for (const m of battleScene.mobs.getChildren()) m.setData('dead', true); });
    await page.evaluate(i => battleScene.quest.thing(i).use(), id);
    assert.equal(await page.evaluate(() => battleScene.quest.puzzle.host.state.cart), 'start', key + ' 要叫得回來');
    await page.waitForTimeout(300); await parked(page); await page.waitForTimeout(120);
    const now = await plate();
    assert.ok(now.includes(label) && !now.includes('叫車回來'), key + ' 車回到站裡，桿子變回發車');
  }
});
