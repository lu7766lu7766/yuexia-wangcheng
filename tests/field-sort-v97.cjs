/* v97 探索場地「輸送塔」：真按鍵、一級、沒裝備、沒有能力，從廢信坑走進去繞一圈、拉下總閘、回入口。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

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
/* 往左跳過地上的缺口 */
const leap = (page, from, land) => bot(page, `
  const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0;
  keys.left = true;
  if (!memo.up) { if (h.x <= arg[0] && on) { memo.up = performance.now(); keys.jump = true; BattleInput.jumpTap = true; } return false; }
  if (b.velocity.y > 0) keys.jump = false;
  if (on && performance.now() - memo.up > 250) { keys.left = false; return h.x < arg[1]; }
  return false;`, [from, land]);
/* 站到從滑槽掉下來的包裹上 */
const board = (page, id) => bot(page, `
  const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0, pool = s.quest.thing(arg).pool;
  const p = memo.p && memo.p.state === 'ride' ? memo.p : (memo.p = pool.find(p => p.state === 'ride' && p.x > 2240));
  if (on && p && s.quest.rider === p) { keys.left = keys.right = keys.jump = false; return true; }
  const goal = p ? p.x : 2200;
  keys.right = h.x < goal - 10; keys.left = h.x > goal + 10;
  if (p && on && Math.abs(goal - h.x) < 110 && !keys.jump) { keys.jump = true; BattleInput.jumpTap = true; }
  else if (b.velocity.y > 0 || on) keys.jump = false;
  return false;`, id);
const act = page => page.keyboard.press('ArrowUp', { delay: 60 });
const got = (page, id) => page.waitForFunction(id => zoneWorld('pro-04').chests.includes(id), id, { timeout: 4000 });
const has = (page, top, x) => page.evaluate(([top, x]) => battleScene.ledges.some(p => p.top === top && p.x1 < x && p.x2 > x), [top, x]);

for (const [job, phone] of [['builder', false], ['mechanic', true], ['appraiser', false]]) test(`${job}：廢信坑走進輸送塔 → 繞三層 → 拉總閘 → 入口的貨架伸出來`, { timeout: 200000 }, async t => {
  const page = await open(t, job, phone);
  await enter(page, 'sort-6', 'to-5');
  await walk(page, 40).catch(() => {}); await page.keyboard.down('ArrowLeft'); await inRoom(page, 'sort-field').finally(() => page.keyboard.up('ArrowLeft'));
  assert.equal(await page.evaluate(() => ['airJump', 'wolf', 'bat', 'mist'].filter(k => abilityOwned(k)).length), 0, '不靠能力');
  assert.equal(await has(page, 360, 2345), false, '貨架還沒伸出來');
  /* 一進門看得到高處的寶箱 */
  await walk(page, 2240);
  assert.ok(await page.evaluate(() => { const v = battleScene.cameras.main.worldView; return 2025 > v.left && 2025 < v.right && 200 > v.top; }), '入口看得到寶箱台');
  /* 地面往左：逆著帶子走、跳過缺口 */
  await leap(page, 1305, 1150);
  await walk(page, 620);
  await hop(page, 420, 560, 360); await hop(page, 230, 370, 250); await hop(page, 430, 820, 130);
  /* 中層：往下走暗道（逆著帶子），拿暗道裡的寶箱 */
  await hop(page, 890, 960, 130);
  await walk(page, 1500); assert.equal((await pos(page))[2], 130);
  assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進暗道看得到裡面');
  await act(page); await got(page, 'sort-field-tunnel');
  /* 缺口底下就是進門看到的寶箱 */
  await walk(page, 2020); await floor(page); assert.equal((await pos(page))[2], 240, '缺口底下是寶箱台');
  await walk(page, 2025); await act(page); await got(page, 'sort-field-ledge');
  await hop(page, 2070, 2390, 130);
  /* 沒有包裹上不去：在帶子左端對著高台全力跳一次 */
  assert.equal(await page.evaluate(() => battleScene.quest.rider === battleScene.quest.thing('dock')), true, '站在卸貨帶上');
  const best = await bot(page, `
    const h = s.hero, b = h.body;
    if (!memo.up) { keys.left = h.x > 2085; if (h.x <= 2085 && b.blocked.down) { memo.up = performance.now(); memo.min = b.bottom; keys.jump = true; BattleInput.jumpTap = true; } return false; }
    memo.min = Math.min(memo.min, b.bottom); keys.left = h.x > 1990;
    if (performance.now() - memo.up > 250 && b.blocked.down) { s.quest.jumpBest = memo.min; return true; }
    return false;`, 0).then(() => page.evaluate(() => [battleScene.quest.jumpBest, Math.round(battleScene.hero.body.bottom)]));
  assert.ok(best[0] > -50 && best[1] !== -50, '只靠跳躍上不了高台：' + best);
  await hop(page, 2070, 2390, 130); await walk(page, 2230);
  /* 踩包裹上去 */
  await board(page, 'chute-dock');
  assert.equal((await pos(page))[2], 66, '站在包裹上');
  await bot(page, `
    const h = s.hero, b = h.body, on = b.blocked.down && b.velocity.y >= 0;
    if (!memo.up) { if (h.x <= 2110) { memo.up = performance.now(); keys.jump = true; BattleInput.jumpTap = true; keys.left = true; } return false; }
    if (b.velocity.y > 0) keys.jump = false;
    keys.left = h.x > 1990;
    return on && performance.now() - memo.up > 250;`, 0);
  assert.equal((await pos(page))[2], -50, '從包裹跳上高台');
  await hop(page, 2120, 2240, -160); await hop(page, 1760, 2060, -260);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -300), '鏡頭跟到最上層');
  await hop(page, 1300, 1690, -260); await hop(page, 900, 1220, -260);
  await walk(page, 960); await act(page); await got(page, 'sort-field-top');
  await hop(page, 620, 820, -260); await hop(page, 180, 540, -260);
  await walk(page, 270); await act(page); await page.waitForFunction(() => zoneWorld('pro-04').solved.includes('sort-switch'), null, { timeout: 4000 });
  assert.ok(await page.evaluate(() => Castle.validZoneSave(zoneWorld('pro-04'), 'pro-04').solved.includes('sort-switch')), '總閘拉過，重讀存檔還在');
  /* 回入口：從最上層往下掉就行 */
  await walk(page, 580); await floor(page);
  assert.ok((await pos(page))[2] > -260, '掉到下層');
  await enter(page, 'sort-field', 'to-sort6');
  await page.waitForFunction(() => battleScene.ledges.some(p => p.top === 360) && battleScene.ledges.some(p => p.top === 250 && p.x1 === 2170));
  /* 地面的帶子倒轉了：站著不動會被往裡面送 */
  await walk(page, 1800); const x0 = (await pos(page))[1]; await page.waitForFunction(x => battleScene.hero.x < x - 40, x0, { timeout: 4000 });
  await walk(page, 2340); await hop(page, 2300, 2390, 360); await hop(page, 2170, 2270, 250); await hop(page, 2070, 2390, 130);
  /* 走得回廢信坑 */
  await enter(page, 'sort-field', 'to-sort6');
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'sort-6').finally(() => page.keyboard.up('ArrowRight'));
});

test('每一波怪出在自己那一層，帶子不會把怪送走', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enter(page, 'sort-field', 'to-sort6');
  const waves = await page.evaluate(() => ZONES.rooms['sort-field'].things.find(t => t.id === 'course').waves);
  assert.ok(waves.length >= 4, '至少四波');
  assert.ok(waves.some(w => w.mobs.some(m => m[2] && m[3]?.top === -260)), '最上層有菁英');
  const spots = [[2050, 470], [960, 470], [500, 130], [1000, -60], [1800, 130], [1900, -260], [1000, -260]];
  for (const [i, [x, y]] of spots.entries()) {
    await page.evaluate(([x, y]) => { const s = battleScene; s.invulnUntil = s.time.now + 60000; s.quest.place(x, y); }, [x, y]);
    await page.waitForFunction(i => battleScene.quest.things.find(t => t.def.id === 'course').sent.has(i), i, { timeout: 5000 });
    await page.waitForTimeout(900);
    const wrong = await page.evaluate(([i, n]) => { const s = battleScene, w = s.quest.things.find(t => t.def.id === 'course').waves[i];
      return s.mobs.getChildren().slice(-n).map(m => ({ kind: m.getData('kind'), want: w.mobs.find(d => d[1] === m.getData('kind')), bottom: Math.round(m.body.bottom), x: m.x | 0 }))
        .filter(m => { const top = m.want?.[3]?.top ?? 470; return m.bottom > top + 12 || m.bottom < top - 200; }); }, [i, waves[i].mobs.length]);
    assert.deepEqual(wrong, [], `第 ${i + 1} 波`);
    await page.evaluate(() => battleScene.mobs.getChildren().forEach(m => { m.body.enable = false; m.setVisible(false); m.setData('dead', true); }));
  }
});
