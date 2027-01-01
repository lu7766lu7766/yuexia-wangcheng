/* v95 二段跳一定比蝙蝠先拿到（使用者 2026-12-31）：地圖室礦坑拿靴子、當場用來開門；
   跳著開區直接進分揀室或疊石庭的人，同一座石座先給靴子、跳過一次才給羽翼。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, { job = 'builder', phone = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.T = {
      now: 0, freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; }, wake() { phaserGame.loop.wake(); },
      step(n = 1) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(T.now += 1000 / 60, 1000 / 60); } },
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; s.quest.routeForget?.(); },
      go(axis, n) { BattleInput.axisX = axis; T.step(n); BattleInput.axisX = 0; },
      rest() { const s = battleScene; if (s.form !== '人') s.revertForm('toggle'); s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.lastTransformAt = -1e9; T.step(30); },
      form(f, mana = 100) { const s = battleScene; s.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; s.lastTransformAt = -1e9; s.mana = mana; s.transform(f); return s.form; },
      /* 起跳，升到一半再跳一次（沒有靴子時第二下沒作用）；一路往 axis 推 */
      leap(axis, double = true, n = 110) {
        const s = battleScene; BattleInput.jumpTap = true; BattleInput.jump = true; let used = false;
        for (let i = 0; i < n; i++) {
          const b = s.hero.body;
          if (double && !used && i > 6 && b.velocity.y > -60) { BattleInput.jumpTap = true; used = true; }
          BattleInput.axisX = axis(s.hero.x, b.bottom); T.step();
        }
        BattleInput.axisX = 0; BattleInput.jump = false; T.step(40);
      },
      at() { const s = battleScene, q = s.quest; return { room: q.key, x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), form: s.form, done: !!q.route?.done, mana: Math.round(s.mana), goal: q.goal(), say: $('tutorialMsg').textContent }; },
    };
  });
  page.cdp = phone ? await ctx.newCDPSession(page) : null;
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && ['explore', 'puzzle'].includes(battleScene.quest.phase), key, { timeout: 30000 });
const run = (page, fn, arg) => page.evaluate(fn, arg);
const at = page => run(page, () => T.at());
const settle = page => page.waitForTimeout(SHOTS ? 1400 : 0); /* 淡入、開門動畫演完再拍 */
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
async function go(page, key, entry = '') {
  await run(page, ([k, a]) => { T.wake(); if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, entry]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
/* 照走門的方式換房（回程落在門口原本的高度） */
async function doorGo(page, key, entry) {
  await run(page, ([k, a]) => { T.wake(); battleScene.quest.old = true; Zones.enter(k, a, { hp: battleScene.hp, mana: battleScene.mana, walked: true }); }, [key, entry]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
/* 走到別間再走回來＝重新進房 */
const reenter = async (page, key, entry, other) => { await go(page, other); await go(page, key, entry); };
const press = async (page, key, ms = 90) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
async function walk(page, x) {
  const key = (await at(page)).x < x ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(([x, right]) => right ? battleScene.hero.x >= x : battleScene.hero.x <= x, [x, key === 'ArrowRight'], { polling: 'raf', timeout: 20000 });
  await page.keyboard.up(key); await page.waitForTimeout(150);
}
/* 一直按著某個鍵直到條件成立 */
async function hold(page, key, fn, arg) {
  await page.keyboard.down(key);
  try { await page.waitForFunction(fn, arg, { polling: 'raf', timeout: 20000 }); } finally { await page.keyboard.up(key); }
}
/* 手機：搖桿按住往指定方向推，條件成立才放開 */
async function stick(page, dx, dy, fn, arg) {
  const box = await page.locator('#joyZone').boundingBox(), x = box.x + box.width * .4, y = box.y + box.height * .6;
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx / 2, y: y + dy / 2, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
  try { await page.waitForFunction(fn, arg, { polling: 'raf', timeout: 20000 }); }
  catch (e) { throw new Error('搖桿推了沒到 ' + fn + ' ' + JSON.stringify(await at(page)) + e.message); }
  finally { await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await page.waitForTimeout(150);
}
const walkTouch = async (page, x) => {
  let lead = 36; /* 放手後還會滑一小段：提早放手，依上一次滑多遠修正 */
  for (let i = 0; i < 16; i++) {
    const from = (await at(page)).x, dist = Math.abs(from - x); if (dist < 28) return;
    const right = from < x, near = dist < 90, stop = right ? x - Math.min(lead, dist - 4) : x + Math.min(lead, dist - 4);
    await stick(page, right ? (near ? 40 : 70) : (near ? -40 : -70), 0, ([x, right]) => right ? battleScene.hero.x >= x : battleScene.hero.x <= x, [stop, right]);
    lead = Math.max(12, Math.min(90, Math.abs((await at(page)).x - stop)));
  }
  assert.fail('觸控走不到 ' + x);
};
const pedestal = (page, key) => run(page, key => { const t = battleScene.quest.thing('ability-' + key); return { usable: !!t.use, mark: t.mark() }; }, key);
const owned = (page, key) => run(page, key => abilityOwned(key), key);
const raised = (page, key) => page.waitForFunction(k => !!battleScene.quest.thing('ability-' + k).use, key, { timeout: 15000 });
const taken = (page, key) => page.waitForFunction(k => battleScene.quest.phase === 'explore' && abilityOwned(k) && !battleScene.quest.thing('ability-' + k).use, key, { timeout: 15000 });
/* 打伏擊：讓怪出場後全部打倒（不讓主角受傷） */
async function fight(page, flag, zone) {
  await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.body?.enable && !m.getData('dead')), null, { timeout: 20000 });
  /* v94 伏擊有兩波：打完一波再來一波，直到算打完 */
  await page.waitForFunction(([z, f]) => { for (const m of battleScene.mobs.getChildren()) if (m.body?.enable) { m.setData('dead', true); m.body.enable = false; m.setVisible(false); } return zoneWorld(z).solved.includes(f); }, [zone, flag], { polling: 200, timeout: 20000 });
  await run(page, () => { FOES.off = true; });
}
const foesOn = page => run(page, () => { FOES.off = false; battleScene.hurtHero = () => {}; });


/* 空中再跳一次，往 to 推；落地才算完 */
async function doubleJump(page, to) {
  const from = (await at(page)).x, key = to === undefined ? '' : to < from ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down('Space'); if (key) await page.keyboard.down(key);
  await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && !battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('Space'); await page.waitForTimeout(30); await page.keyboard.down('Space');
  if (key) { await page.waitForFunction(([x, l]) => l ? battleScene.hero.x < x : battleScene.hero.x > x, [to, key === 'ArrowLeft'], { polling: 'raf', timeout: 8000 }); await page.keyboard.up(key); }
  await page.waitForFunction(() => battleScene.airJumped && battleScene.hero.body.velocity.y >= 0 || battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { timeout: 8000 });
}
const solve = (page, zone, ...flags) => run(page, ([z, f]) => { zoneWorld(z).solved.push(...f); }, [zone, flags]);

for (const job of JOBS) test(`地圖室礦坑：${job} 打退怪物拿到二段跳，踩上高台石門與坑口才開；去過後面就不用再做`, { timeout: 90000 }, async t => {
  const page = await open(t, { job });
  await foesOn(page); await go(page, 'map-6', 'to-map5');
  assert.equal((await pedestal(page, 'airJump')).usable, false);
  await walk(page, 420); await fight(page, 'map-ambush', 'pro-03');
  await raised(page, 'airJump'); await shot(page, 'map6-1-' + job);
  const why = () => run(page, () => ['to-map7', 'to-r3'].map(id => Passage.why(battleScene.quest, Castle.openings('map-6').find(o => o.id === id))));
  for (const w of await why()) assert.match(w, /二段跳.*月影之靴/);
  await hold(page, 'ArrowLeft', () => battleScene.hero.x < 130); await page.waitForTimeout(500);
  assert.equal((await at(page)).room, 'map-6', '石門還關著');
  await walk(page, 690); await press(page, 'ArrowUp'); await taken(page, 'airJump');
  assert.match((await at(page)).say, /二段跳/); assert.equal((await at(page)).goal, '目標：二段跳上左邊的高台');
  await walk(page, 425); await doubleJump(page, 265);
  const r = await at(page); assert.ok(r.done && r.y === 275, JSON.stringify(r));
  assert.deepEqual(await why(), ['', '']); await page.waitForTimeout(1000); await shot(page, 'map6-2-' + job);
  await hold(page, 'ArrowLeft', () => battleScene.quest.key === 'map-7'); await inRoom(page, 'map-7');
  await go(page, 'map-6', 'to-map5'); assert.deepEqual(await why(), ['', ''], '去過第 7 房，回來不用再做');
});

test('單跳踩不到礦坑的高台；老師收回靴子後門會關上、石座再升起', { timeout: 90000 }, async t => {
  const page = await open(t); await solve(page, 'pro-03', 'map-ambush'); await go(page, 'map-6', 'to-map5');
  await run(page, () => { grantAbility('airJump', 'test'); T.freeze(); T.step(30); });
  const leap = (x, y, double) => run(page, ([x, y, double]) => { T.rest(); T.put(x, y); T.step(20); T.leap(x => x > 260 ? -1 : 0, double); return T.at(); }, [x, y, double]);
  for (const [x, y] of [[425, 470], [760, 360]]) { const r = await leap(x, y, false); assert.ok(!r.done && r.y > 275, '單跳 ' + JSON.stringify(r)); }
  assert.ok((await leap(425, 470, true)).done);
  await run(page, () => { returnAbility('airJump'); battleScene.quest.onAbilityReturned('airJump'); T.step(60); });
  const r = await run(page, () => [battleScene.quest.routeDone('map-boots'), !!battleScene.quest.thing('ability-airJump').use, battleScene.quest.thing('exit') && battleScene.quest.walls.some(w => w.on?.())]);
  assert.deepEqual(r, [false, true, true]);
});

for (const [room, entry, zone, flag, x] of [['sort-6', 'to-5', 'pro-04', 'sort-ambush', 640], ['stack-6', 'from-5', 'ch1-stack', 'stack-6', 860]])
  test(`直接進 ${room}：先拿到二段跳、跳過一次，蝙蝠的石座才升起；已有二段跳的人直接拿蝙蝠`, { timeout: 90000 }, async t => {
    const page = await open(t);
    await run(page, () => { S.cls = '112'; Gates.data = { at: Date.now(), classes: { 112: ['分揀室', '疊石庭', 'pro-04', 'ch1-stack'] }, columns: ['班級', '分揀室', '疊石庭'] }; Gates.partial = null; Gates.last = Date.now(); });
    await solve(page, zone, flag); await go(page, room, entry);
    await raised(page, 'airJump'); assert.equal((await pedestal(page, 'bat')).usable, false);
    assert.equal((await at(page)).goal, '目標：到石座拿月影之靴');
    await walk(page, x - 20); await press(page, 'ArrowUp'); await taken(page, 'airJump');
    assert.match((await at(page)).say, /二段跳.*試一次/); await shot(page, room + '-1-boots');
    await press(page, 'Space', 200); await page.waitForFunction(() => battleScene.hero.body.blocked.down); await page.waitForTimeout(400);
    assert.equal(await run(page, () => !!battleScene.quest.thing('ability-bat').use), false, '只跳一次不算');
    assert.equal((await at(page)).goal, '目標：跳到空中，再跳一次');
    await doubleJump(page); await raised(page, 'bat'); await shot(page, room + '-2-wings');
    await walk(page, x - 20); await press(page, 'ArrowUp'); await taken(page, 'bat');
    assert.deepEqual(await run(page, () => ABILITY_KEYS.filter(k => abilityOwned(k)).sort()), ['airJump', 'bat']);
    /* 已有二段跳：只有蝙蝠一座 */
    await run(page, () => { returnAbility('bat'); }); await go(page, room, entry); await raised(page, 'bat');
    assert.equal(await run(page, () => !!battleScene.quest.thing('ability-airJump')), false);
  });

test('全城：給蝙蝠的石座都要求先有二段跳', { timeout: 60000 }, async t => {
  const page = await open(t);
  assert.deepEqual(await run(page, () => Object.entries(ZONES.rooms).filter(([, r]) => r.abilityPickup?.key === 'bat').map(([k, r]) => [k, r.abilityPickup.first])), [['sort-6', 'airJump'], ['stack-6', 'airJump']]);
});
