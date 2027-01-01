/* v97 探索場地走一圈的共用按鍵幫手（field-sort-v97、field-reply-v97、field-ch1-v97） */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..', '..');

async function open(t, job, phone, foes) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: phone ? { width: 844, height: 390 } : { width: 1170, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = !foes; await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['班級'] }; Gates.partial = null; Gates.last = Date.now(); }, [job, !!foes]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore && battleScene.kbReady, null, { timeout: 40000 });
  return page;
}
const inRoom = (page, room) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && !battleScene.passageSlide && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 20000 }).catch(async e => { throw new Error('沒到 ' + room + '：' + JSON.stringify(await pos(page)) + e.message); });
async function enter(page, room, at) {
  await page.evaluate(([room, at]) => { Lantern.off = true; battleScene.quest.old = true; Zones.enter(room, at); }, [room, at]);
  await inRoom(page, room);
}
const pos = page => page.evaluate(() => [battleScene.quest.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
/* 輕點方向鍵轉身：按到真的轉過去才放，滿載時按 40 毫秒可能一格都沒算到 */
async function turn(page, dir) {
  const key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(d => battleScene.face === d, dir, { polling: 'raf', timeout: 5000 }).finally(() => page.keyboard.up(key));
}
const floor = page => page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.velocity.y >= 0, null, { polling: 'raf', timeout: 5000 });
async function walk(page, x) {
  const [, from] = await pos(page), right = from < x, key = right ? 'ArrowRight' : 'ArrowLeft';
  if (Math.abs(from - x) < 12) return;
  await page.keyboard.down(key);
  await page.waitForFunction(([x, r]) => r ? battleScene.hero.x >= x : battleScene.hero.x <= x, [x, right], { polling: 'raf', timeout: 20000 }).finally(() => page.keyboard.up(key));
  await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5, null, { polling: 'raf', timeout: 3000 });
}
/* 自動按鍵：在頁面裡每一格看情況按左右與跳（帶子、包裹都在動，從外面按太慢） */
const bot = (page, body, arg) => page.evaluate(([body, arg]) => new Promise((done, fail) => {
  const real = KeyInput.isDown, keys = { left: false, right: false, jump: false }, t0 = performance.now(), step = new Function('s', 'keys', 'arg', 'memo', body), memo = {};
  KeyInput.isDown = a => a in keys ? keys[a] || real(a) : real(a);
  const end = (f, v) => { KeyInput.isDown = real; f(v); };
  const tick = () => {
    const s = battleScene;
    if (step(s, keys, arg, memo)) return end(done);
    if (performance.now() - t0 > 20000) return end(fail, new Error('自動按鍵逾時，停在 ' + [s.hero.x | 0, s.hero.body.bottom | 0] + ' ' + JSON.stringify(arg)));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), [body, arg]);
/* 跳到 [x1,x2] 這塊台子上：先走到自己這塊靠它的邊上，起跳後往裡面靠 */
async function hop(page, x1, x2, top) {
  for (let i = 0; i < 4; i++) {
    const [, x, y] = await pos(page); if (y === top && x > x1 - 25 && x < x2 + 25) return;
    await bot(page, `
      const h = s.hero, b = h.body, [x1, x2, top] = arg, on = b.blocked.down && b.velocity.y >= 0;
      if (!memo.up) {
        const mine = s.ledges.find(p => Math.abs(p.top - b.bottom) < 3 && h.x > p.x1 - 22 && h.x < p.x2 + 22);
        const edge = !mine ? null : mine.x2 < x1 ? mine.x2 - 18 : mine.x1 > x2 ? mine.x1 + 18 : null;
        const goal = edge === null ? Math.max(x1 + 30, Math.min(x2 - 30, h.x)) : edge;
        const far = edge === null ? Math.abs(goal - h.x) > 130 : (mine.x2 < x1 ? h.x < edge : h.x > edge);
        keys.right = far && goal > h.x; keys.left = far && goal < h.x;
        if (!far && on) { memo.up = performance.now(); keys.jump = true; BattleInput.jumpTap = true; }
        return false;
      }
      const t = Math.max(x1 + 30, Math.min(x2 - 30, h.x));
      keys.right = h.x < x1 + 30; keys.left = h.x > x2 - 30;
      if (b.velocity.y > 0) keys.jump = false;
      return performance.now() - memo.up > 250 && on;`, [x1, x2, top]);
    await floor(page);
  }
  const [, x, y] = await pos(page); if (y === top && x > x1 - 25 && x < x2 + 25) return;
  assert.fail(`跳不上 ${x1}-${x2}@${top}，停在 ${JSON.stringify(await pos(page))}`);
}
/* 跳過地上的缺口：走到 from 起跳，落在 land 另一邊 */
const leap = (page, from, land) => bot(page, `
  const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0, right = arg[1] > arg[0];
  keys.right = right; keys.left = !right;
  if (!memo.up) { if ((right ? h.x >= arg[0] : h.x <= arg[0]) && on) { memo.up = performance.now(); keys.jump = true; BattleInput.jumpTap = true; } return false; }
  if (b.velocity.y > 0) keys.jump = false;
  if (on && performance.now() - memo.up > 250) { keys.left = keys.right = false; return right ? h.x > arg[1] : h.x < arg[1]; }
  return false;`, [from, land]);
const act = page => page.keyboard.press('ArrowUp', { delay: 60 });
const got = (page, zone, id) => page.waitForFunction(([zone, id]) => zoneWorld(zone).chests.includes(id), [zone, id], { timeout: 4000 });
const has = (page, top, x) => page.evaluate(([top, x]) => battleScene.ledges.some(p => p.top === top && p.x1 < x && p.x2 > x), [top, x]);
/* 每一波怪出在自己那一層：spots＝依波次順序要站的位置 */
async function checkWaves(page, room, spots) {
  const waves = await page.evaluate(room => ZONES.rooms[room].things.find(t => t.id === 'course').waves, room);
  assert.ok(waves.length >= 4, '至少四波');
  assert.equal(spots.length, waves.length);
  for (const [i, [x, y]] of spots.entries()) {
    await page.evaluate(([x, y]) => { const s = battleScene; s.invulnUntil = s.time.now + 60000; s.quest.place(x, y); }, [x, y]);
    await page.waitForFunction(i => battleScene.quest.things.find(t => t.def.id === 'course').sent.has(i), i, { timeout: 5000 });
    await page.waitForTimeout(900);
    const out = await page.evaluate(([i, n, low]) => { const s = battleScene, w = s.quest.things.find(t => t.def.id === 'course').waves[i], list = s.mobs.getChildren().slice(-n);
      return { count: list.length, wrong: list.map(m => ({ kind: m.getData('kind'), tops: w.mobs.filter(d => d[1] === m.getData('kind')).map(d => d[3]?.top ?? low), bottom: Math.round(m.body.bottom), x: m.x | 0, under: m.more?.def.fly ? 128 : 12, land: m.more?.hang ? s.moreFloorUnder(m.x, m.y) : null })) /* 石蛇首這類飛怪的 top 是盤旋高度（腳下那層往上 116），會往主角飄：不掉到那層地板以下就算 */
         /* 蜘蛛先倒掛著：看牠會落在哪一層 */
        .filter(m => m.land !== null ? w.y && (m.land < w.y[0] || m.land > w.y[1]) : !m.tops.some(top => m.bottom <= top + m.under && m.bottom >= top - 200)) }; }, [i, waves[i].mobs.length, 470]);
    assert.deepEqual(out, { count: waves[i].mobs.length, wrong: [] }, `第 ${i + 1} 波`);
    await page.evaluate(() => battleScene.mobs.getChildren().forEach(m => { m.body.enable = false; m.setVisible(false); m.setData('dead', true); }));
  }
  return waves;
}
module.exports = { open, enter, inRoom, pos, floor, walk, bot, hop, leap, act, got, has, checkWaves, turn };
