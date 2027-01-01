/* v92 序章其他區的能力石座與能力障礙：信使大廳第 6 房（霧・破管）、分揀室第 6 房（蝠・高台的門）、回信室第 6 房（二段跳・落台）、
   回信室第 7 房上層封印、地圖室守衛房浮台，以及「四種能力全有也跳不過謎題」。
   能力一律從房裡的石座拿（要先給的地方才叫 grantAbility）。桌機真按鍵、手機 844×390 觸控都從房間入口實走。設 SHOTS=資料夾 會存截圖。 */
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

/* ---------- 桌機真按鍵：零能力從入口走完三個房 ---------- */
for (const job of JOBS) test(`桌機真按鍵：${job}（Lv1 裸裝）零能力走過信使大廳破管、分揀室高台、回信室落台`, { timeout: 280000 }, async t => {
  const page = await open(t, { job });
  assert.deepEqual(await run(page, () => [TRIAL.on, AIR_JUMP.trial, S.hero.lv, S.equipment.length, ABILITY_KEYS.filter(k => abilityAvailable(k))]), [false, false, 1, 0, []]);
  const snap = async name => { if (job === 'builder') await shot(page, 'desktop-' + name); };

  /* 信使大廳第 6 房 */
  await foesOn(page);
  await go(page, 'hall-6', 'to-hall5');
  assert.deepEqual(await pedestal(page, 'mist'), { usable: false, mark: 'seen' });
  await settle(page); await snap('hall6-1-before');
  await fight(page, 'hall-ambush', 'pro-02');
  assert.equal((await pedestal(page, 'mist')).usable, false, '還沒拿回管節，石座不出來');
  await hold(page, 'ArrowLeft', () => $('tutorialMsg').textContent.includes('破管')); await page.waitForTimeout(200);
  let now = await at(page);
  assert.ok(now.room === 'hall-6' && now.x > 220, '沒化霧過不了破管 ' + JSON.stringify(now));
  assert.match(now.say, /破管只剩一道裂口.*還沒有「透明薄紗」/);
  await walk(page, 860); await press(page, 'ArrowUp');
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-pipe'));
  await raised(page, 'mist'); await settle(page); await snap('hall6-2-rising');
  await walk(page, 440);
  await press(page, 'ArrowUp'); await taken(page, 'mist');
  assert.match((await at(page)).say, /按 3 化成霧/);
  assert.equal((await at(page)).goal, '目標：化霧飄過左邊的破管');
  await run(page, () => battleScene.loadFormArt('mist'));
  await walk(page, 270); await press(page, 'Digit3');
  await page.waitForFunction(() => battleScene.form === '霧');
  await hold(page, 'ArrowLeft', () => battleScene.quest.routeDone('hall-crack') && battleScene.hero.x < 105);
  await press(page, 'Digit3'); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down);
  await snap('hall6-3-passed');
  assert.equal((await at(page)).goal, '目標：往左走，去水車升降台');
  await hold(page, 'ArrowLeft', () => battleScene.quest.key === 'hall-7'); await inRoom(page, 'hall-7');

  /* 分揀室第 6 房 */
  await foesOn(page);
  await run(page, () => grantAbility('airJump', 'test')); /* v95 真的玩到這裡已經有二段跳；沒有的情形由 ability-order-v95 走 */
  await go(page, 'sort-6', 'to-5');
  assert.equal((await pedestal(page, 'bat')).usable, false);
  await settle(page); await snap('sort6-1-before');
  await fight(page, 'sort-ambush', 'pro-04');
  await raised(page, 'bat'); await settle(page); await snap('sort6-2-rising');
  await walk(page, 640);
  await press(page, 'ArrowUp'); await taken(page, 'bat');
  assert.match((await at(page)).say, /按 2 化成蝠/);
  await run(page, () => battleScene.loadFormArt('bat'));
  await walk(page, 600); await press(page, 'Digit2');
  await page.waitForFunction(() => battleScene.form === '蝙蝠');
  await hold(page, 'Space', () => battleScene.hero.body.bottom < 180); /* 先升過通風口的高度，往左才不會被吸進密室 */
  await hold(page, 'ArrowLeft', () => battleScene.hero.x < 340);
  assert.equal((await at(page)).done, true, '飛進羽翼記號就算');
  assert.equal((await at(page)).room, 'sort-6', '路上沒有誤入通風口');
  await press(page, 'Digit2'); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  assert.ok((await at(page)).y === 230, '落在高台上 ' + JSON.stringify(await at(page)));
  await page.waitForTimeout(300); await snap('sort6-3-passed');
  /* v93 往第 7 房改成上方缺口：記號亮了石台才伸出來，往上跳就進缺口 */
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
  await hold(page, 'Space', () => battleScene.quest.key === 'sort-7'); await inRoom(page, 'sort-7');

  /* 回信室第 6 房 */
  await foesOn(page);
  await run(page, () => returnAbility('airJump'));
  await go(page, 'reply-6', 'to-reply5');
  assert.equal((await pedestal(page, 'airJump')).usable, false);
  await settle(page); await snap('reply6-1-before');
  await walk(page, 700);
  await fight(page, 'reply-ambush', 'pro-05');
  await raised(page, 'airJump'); await settle(page); await snap('reply6-2-rising');
  await walk(page, 660);
  await press(page, 'ArrowUp'); await taken(page, 'airJump');
  assert.match((await at(page)).say, /二段跳/);
  await walk(page, 420);
  await page.keyboard.down('Space'); await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && battleScene.hero.body.bottom < 400, null, { polling: 'raf' });
  await page.keyboard.up('Space'); await page.waitForTimeout(30); await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene.hero.x < 280, null, { polling: 'raf' });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.airJumped && battleScene.hero.body.velocity.y >= 0 || battleScene.hero.body.blocked.down, null, { polling: 'raf' }); /* 跳鍵按到最高點才放，不然高度被截短 */
  await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.quest.routeDone('reply-boots') && battleScene.hero.body.blocked.down, null, { timeout: 10000 })
    .catch(async e => { throw new Error('二段跳沒落台 ' + JSON.stringify(await at(page)) + e.message); });
  assert.equal((await at(page)).y, 275);
  await page.waitForTimeout(300); await snap('reply6-3-passed');
  /* v93 往第 7 房改成上方缺口：踩上伸出的石台，再跳進缺口 */
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
  await walk(page, 240);
  await page.keyboard.down('Space'); await page.waitForTimeout(250); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 165) < 6, null, { timeout: 8000 });
  await page.waitForTimeout(150);
  await hold(page, 'Space', () => battleScene.quest.key === 'reply-7');
  await inRoom(page, 'reply-7');
});

/* ---------- 手機觸控 ---------- */
test('手機 844×390 觸控：零能力從入口走過三個房（搖桿、霧鈕、蝠鈕、跳躍鈕）', { timeout: 280000 }, async t => {
  const page = await open(t, { job: 'mechanic', phone: true });
  const take = async (key, x) => {
    await raised(page, key); await walkTouch(page, x);
    await stick(page, 0, -75, k => battleScene.quest.phase === 'scene' || abilityOwned(k), key);
    await taken(page, key);
  };

  /* 按住跳鍵到條件成立 */
  const tapJump = async fn => {
    const b = await page.locator('#tJump').boundingBox(), send = (type, touchPoints) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 3 }]);
    try { await page.waitForFunction(fn, null, { polling: 'raf', timeout: 8000 }); } finally { await send('touchEnd', []); }
  };
  await foesOn(page);
  await go(page, 'hall-6', 'to-hall5');
  await settle(page); await shot(page, 'mobile-hall6-1-before');
  await fight(page, 'hall-ambush', 'pro-02');
  await walkTouch(page, 840); await stick(page, 0, -75, () => zoneWorld('pro-02').solved.includes('hall-pipe'));
  await raised(page, 'mist'); await settle(page); await shot(page, 'mobile-hall6-2-rising');
  await take('mist', 440);
  assert.match((await at(page)).say, /按「霧」鈕化成霧/);
  await run(page, () => battleScene.loadFormArt('mist'));
  await walkTouch(page, 275);
  await page.locator('.t-mist').tap(); await page.waitForFunction(() => battleScene.form === '霧');
  await stick(page, -70, 0, () => battleScene.quest.routeDone('hall-crack') && battleScene.hero.x < 105);
  await run(page, () => { battleScene.transformCdUntilByForm = {}; });
  await page.locator('.t-mist').tap(); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down);
  await shot(page, 'mobile-hall6-3-passed');
  await stick(page, -70, 0, () => battleScene.quest.key === 'hall-7'); await inRoom(page, 'hall-7');

  await foesOn(page);
  await run(page, () => grantAbility('airJump', 'test')); /* v95 真的玩到這裡已經有二段跳；沒有的情形由 ability-order-v95 走 */
  await go(page, 'sort-6', 'to-5');
  await settle(page); await shot(page, 'mobile-sort6-1-before');
  await fight(page, 'sort-ambush', 'pro-04');
  await raised(page, 'bat'); await settle(page); await shot(page, 'mobile-sort6-2-rising');
  await take('bat', 640);
  await run(page, () => battleScene.loadFormArt('bat'));
  await walkTouch(page, 600);
  await page.locator('.t-bat').tap(); await page.waitForFunction(() => battleScene.form === '蝙蝠');
  await stick(page, 0, -75, () => battleScene.hero.body.bottom < 180);
  await stick(page, -70, 0, () => battleScene.hero.x < 340);
  assert.deepEqual([(await at(page)).done, (await at(page)).room], [true, 'sort-6']);
  await run(page, () => { battleScene.transformCdUntilByForm = {}; });
  await page.locator('.t-bat').tap(); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
  await page.waitForTimeout(300); await shot(page, 'mobile-sort6-3-passed');
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
  await tapJump( () => battleScene.quest.key === 'sort-7'); await inRoom(page, 'sort-7');

  await foesOn(page);
  await run(page, () => returnAbility('airJump'));
  await go(page, 'reply-6', 'to-reply5');
  await settle(page); await shot(page, 'mobile-reply6-1-before');
  await walkTouch(page, 700);
  await fight(page, 'reply-ambush', 'pro-05');
  await raised(page, 'airJump'); await settle(page); await shot(page, 'mobile-reply6-2-rising');
  await take('airJump', 660);
  await walkTouch(page, 420);
  const jump = await page.locator('#tJump').boundingBox(), point = { x: jump.x + jump.width / 2, y: jump.y + jump.height / 2, id: 2 };
  const joy = await page.locator('#joyZone').boundingBox(), from = { x: joy.x + joy.width * .4, y: joy.y + joy.height * .6, id: 1 }, left = { ...from, x: from.x - 70 };
  const send = (type, touchPoints) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [from]); await send('touchMove', [left]);
  await send('touchStart', [left, point]);
  await page.waitForFunction(() => battleScene.hero.body.velocity.y > -60 && battleScene.hero.body.bottom < 400, null, { polling: 'raf' });
  await send('touchEnd', []); await send('touchStart', [from]); await send('touchMove', [left]); await send('touchStart', [left, point]); /* 合成觸控只能一次全放，放了馬上再按回去 */
  await page.waitForFunction(() => battleScene.hero.x < 280, null, { polling: 'raf' });
  await send('touchMove', [from, point]); /* 搖桿回中、跳鍵繼續按 */
  await page.waitForFunction(() => battleScene.airJumped && battleScene.hero.body.velocity.y >= 0 || battleScene.hero.body.blocked.down, null, { polling: 'raf' });
  await send('touchEnd', []);
  await page.waitForFunction(() => battleScene.quest.routeDone('reply-boots') && battleScene.hero.body.blocked.down, null, { timeout: 10000 })
    .catch(async e => { throw new Error('觸控二段跳沒落台 ' + JSON.stringify(await at(page)) + e.message); });
  await page.waitForTimeout(300); await shot(page, 'mobile-reply6-3-passed');
  await page.waitForFunction(() => battleScene.quest.passage.steps[0].zone.body.enable);
  await walkTouch(page, 240);
  const button = { ...point, id: 2 };
  await send('touchStart', [button]); await page.waitForTimeout(250); await send('touchEnd', []);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - 165) < 6, null, { timeout: 8000 });
  await page.waitForTimeout(150);
  await send('touchStart', [button]);
  try { await page.waitForFunction(() => battleScene.quest.key === 'reply-7', null, { timeout: 8000 }); } finally { await send('touchEnd', []); }
  await inRoom(page, 'reply-7');
});

/* ---------- 障礙矩陣 ---------- */
const clear = (page, zone, ...flags) => run(page, ([z, f]) => { for (const x of f) if (!zoneWorld(z).solved.includes(x)) zoneWorld(z).solved.push(x); }, [zone, flags]);
const give = (page, ...keys) => run(page, keys => { for (const k of keys) grantAbility(k, 'test'); }, keys);
const back = (page, key) => run(page, key => { returnAbility(key); T.step(10); }, key);
const arts = page => run(page, () => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))));
async function die(page) {
  await run(page, () => { T.wake(); battleScene.hurtHero = Object.getPrototypeOf(battleScene).hurtHero; battleScene.invulnUntil = 0; battleScene.hp = 1; battleScene.hurtHero(4, battleScene.hero.x + 60); });
  /* v94 有存檔點時倒下會換房：場景重開的那一瞬間 battleScene 是空的 */
  await page.waitForFunction(() => battleScene?.hero?.body && !battleScene.dead && battleScene.hp > 1 && battleScene.hero.body.blocked.down, null, { timeout: 15000 });
}

test('破管出口：先在別區拿到霧，沒拿回管節也走不掉；過了破管能力被老師放回，要退回來重拿；從第 7 房回來不必再做', { timeout: 200000 }, async t => {
  const page = await open(t); await arts(page);
  await clear(page, 'pro-02', 'hall-5', 'hall-ambush'); await give(page, 'mist');
  await go(page, 'hall-6', 'to-hall5'); await run(page, () => { T.freeze(); T.step(30); });
  const drift = () => run(page, () => { T.rest(); T.put(290); T.form('霧'); for (let i = 0; i < 400 && battleScene.quest.key === 'hall-6' && !battleScene.quest.busy && battleScene.hero.x > 12; i++) T.go(-1, 1); T.go(-1, 40); return { ...T.at(), busy: !!battleScene.quest.busy }; });
  let r = await drift();
  assert.ok(r.room === 'hall-6' && !r.busy, '沒管節：' + JSON.stringify(r));
  r = await run(page, () => { T.rest(); if (battleScene.form !== '人') battleScene.revertForm('toggle'); T.step(120); T.go(1, 10); T.go(-1, 90); return T.at(); }); assert.match(r.say || (await at(page)).say, /管節/, JSON.stringify(r));
  await run(page, () => T.wake()); await clear(page, 'pro-02', 'hall-pipe'); await go(page, 'hall-6', 'to-hall5'); await run(page, () => { T.freeze(); T.step(30); });
  /* 飄過去、還沒出去，老師把薄紗放回石座：出口擋住，人往右走得回石座 */
  await run(page, () => { T.rest(); T.put(290); T.form('霧'); for (let i = 0; i < 200 && battleScene.hero.x > 105; i++) T.go(-1, 1); });
  assert.equal((await at(page)).done, true);
  await back(page, 'mist'); r = await run(page, () => { T.step(30); T.go(-1, 90); return { ...T.at(), busy: !!battleScene.quest.busy }; });
  assert.ok(r.room === 'hall-6' && !r.busy && !r.done, '放回以後：' + JSON.stringify(r));
  r = await run(page, () => { T.go(1, 220); return T.at(); }); assert.ok(r.x > 300, '走得回石座：' + JSON.stringify(r));
  /* 從第 7 房走回來：落在破管左邊，沒有能力也能原路回去 */
  await run(page, () => T.wake()); await go(page, 'hall-7', 'to-hall6');
  assert.equal(await run(page, () => battleScene.quest.go('hall-6', 'to-hall7')), true); await inRoom(page, 'hall-6'); await page.waitForTimeout(700);
  const now = await at(page); assert.ok(now.x <= 120, JSON.stringify(now));
  await hold(page, 'ArrowLeft', () => battleScene.quest.key === 'hall-7'); await inRoom(page, 'hall-7');
});

test('密室回程：在密室裡能力被老師放回，走回來落在障礙這一側，人形走得回石座', { timeout: 120000 }, async t => {
  const page = await open(t);
  await clear(page, 'pro-02', 'hall-5', 'hall-ambush', 'hall-pipe'); await clear(page, 'pro-05', 'reply-ambush');
  for (const [secret, room, at0, dir, far] of [['hall-10', 'hall-6', 'to-secret', 'ArrowLeft', x => x < 800], ['reply-10', 'reply-6', 'to-secret', 'ArrowRight', x => x > 400]]) {
    await give(page, 'mist'); await go(page, secret, 'to-' + room.replace('-', '')); await run(page, () => returnAbility('mist'));
    assert.equal(await run(page, ([k]) => { const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === k); return Zones.edgeGo(q, op.to, op.dir, op) !== false; }, [room]), true);
    await inRoom(page, room); await page.waitForTimeout(500);
    await page.keyboard.down(dir); await page.waitForTimeout(1300); await page.keyboard.up(dir);
    const now = await at(page); assert.ok(now.room === room && far(now.x), at0 + ' 卡住：' + JSON.stringify(now));
  }
});

test('破管（霧）：沒能力、錯能力、沒魔、中途沒魔都過不去；沒拿石座、離房、倒下、放回、讀檔都要重做', { timeout: 250000 }, async t => {
  const page = await open(t); await arts(page);
  await clear(page, 'pro-02', 'hall-ambush', 'hall-pipe'); await go(page, 'hall-6', 'to-hall5');
  await run(page, () => { T.freeze(); T.step(60); });
  assert.deepEqual(await pedestal(page, 'mist'), { usable: true, mark: 'new' });
  /* 沒能力（打完沒拿）：走、衝都停在管前 */
  let r = await run(page, () => { T.put(300); T.go(-1, 120); return { ...T.at(), form: T.form('霧') }; });
  assert.ok(r.x > 220 && !r.done && r.form === '人', JSON.stringify(r));
  /* 錯能力 */
  await give(page, 'wolf', 'bat', 'airJump');
  for (const f of ['狼', '蝙蝠']) {
    r = await run(page, f => { T.rest(); T.put(300); battleScene.face = -1; if (T.form(f) !== f) return { form: 'x' }; T.go(-1, 90); const at = T.at(); T.rest(); return at; }, f);
    assert.ok(r.x > 220 && !r.done, f + JSON.stringify(r));
  }
  r = await run(page, () => { T.put(300); T.leap(() => -1); return T.at(); });
  assert.ok(r.x > 220 && !r.done, '二段跳也越不過 ' + JSON.stringify(r));
  await give(page, 'mist');
  /* 沒魔：變不了；管前的回魔光補到 60 */
  r = await run(page, () => { T.rest(); T.put(600); const f = T.form('霧', 0), mana = battleScene.mana; T.put(290); T.step(5); return { f, mana, after: battleScene.mana }; });
  assert.ok(r.f === '人' && r.mana < 15 && r.after >= 60, JSON.stringify(r));
  /* 中途沒魔：退回管前 */
  r = await run(page, () => { T.put(232); T.form('霧', 16); for (let i = 0; i < 200 && battleScene.hero.x > 190; i++) T.go(-1, 1); const mid = T.at(); T.step(200); return { mid, ...T.at() }; });
  assert.ok(r.x > 220 && r.form === '人' && !r.done, JSON.stringify(r));
  /* 飄過才算；回程（往右）不用能力 */
  const pass = () => run(page, () => { T.rest(); T.put(290); T.form('霧'); for (let i = 0; i < 200 && battleScene.hero.x > 105; i++) T.go(-1, 1); T.rest(); return T.at(); });
  r = await pass(); assert.ok(r.done && r.x < 120, JSON.stringify(r));
  r = await run(page, () => { T.go(1, 200); return T.at(); });
  assert.ok(r.x > 220, JSON.stringify(r));
  /* 重置（完成紀錄只算這次進房） */
  assert.equal(await run(page, () => { battleScene.quest.resetRoute(); return T.at().done; }), false);
  /* 離房再回 */
  await pass(); await reenter(page, 'hall-6', 'to-hall5', 'hall-5'); await run(page, () => T.freeze());
  r = await run(page, () => { T.put(300); T.go(-1, 120); return T.at(); });
  assert.ok(!r.done && r.x > 220, JSON.stringify(r));
  /* 倒下 */
  await run(page, () => T.step(60)); r = await pass(); assert.equal(r.done, true);
  await die(page);
  r = await at(page); assert.equal(r.done, false, JSON.stringify(r));
  /* 能力放回石座：紀錄清掉、石座重新出現 */
  await go(page, 'hall-6', 'to-hall5'); await run(page, () => T.freeze());
  r = await pass(); assert.equal(r.done, true);
  await back(page, 'mist'); await run(page, () => T.step(60));
  assert.equal((await at(page)).done, false);
  assert.equal((await pedestal(page, 'mist')).usable, true);
  /* 重新整理：從第 7 房那側進來讀檔，人在管子左邊走得回去；從右側進來讀檔，仍要重做 */
  await run(page, () => T.wake()); await go(page, 'hall-6', 'to-hall5');
  await run(page, () => { save(true); flushAuto(); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await run(page, () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; if (!$('scr-title').classList.contains('hidden') && !battleScene?.quest) continueGame(); });
  await inRoom(page, 'hall-6'); await raised(page, 'mist');
  assert.deepEqual(await run(page, () => [battleScene.quest.route.done, abilityOwned('mist'), !!battleScene.quest.thing('ability-mist').use]), [false, false, true]);
});

test('高台的缺口（蝠）：沒能力、二段跳、霧、沒魔、中途沒魔都不開門；飛到記號才開；讀檔落回地面', { timeout: 250000 }, async t => {
  const page = await open(t); await arts(page);
  await go(page, 'sort-6', 'to-5');
  assert.equal((await pedestal(page, 'bat')).usable, false, '伏擊沒清不升起');
  await clear(page, 'pro-04', 'sort-ambush'); await reenter(page, 'sort-6', 'to-5', 'sort-5');
  await run(page, () => { T.freeze(); T.step(60); });
  const door = () => run(page, () => { T.rest(); T.put(300, 230); T.step(10); const q = battleScene.quest; const op = Castle.openings('sort-6').find(o => o.id === 'to-7'), why = q.blockReason(op), step = q.passage.steps[0].zone.body.enable; T.leap(() => 0); return { mark: why || step ? 'shut' : 'open', ...T.at(), say: why }; });
  let r = await door();
  assert.deepEqual([r.mark, r.room, r.done], ['shut', 'sort-6', false], JSON.stringify(r));
  assert.ok(r.say, '擋住要說原因');
  assert.equal(await run(page, () => battleScene.quest.takeOpening(Castle.openings('sort-6').find(o => o.id === 'to-7')) === false && battleScene.quest.key === 'sort-6'), true, '直接叫換房也過不去');
  await give(page, 'airJump', 'mist', 'wolf');
  /* 單跳、二段跳、霧都可能站上高台，但門不認 */
  r = await run(page, () => { T.put(520); T.step(20); T.leap(x => x > 320 ? -1 : 0); return T.at(); });
  assert.ok(!r.done && r.room === 'sort-6', '二段跳 ' + JSON.stringify(r));
  r = await run(page, () => { T.put(430); T.form('霧'); BattleInput.axisY = -1; for (let i = 0; i < 120; i++) T.go(battleScene.hero.x > 320 ? -1 : 0, 1); BattleInput.axisY = 0; const at = T.at(); T.rest(); return at; });
  assert.ok(!r.done, '霧 ' + JSON.stringify(r));
  r = await door(); assert.deepEqual([r.room, r.done], ['sort-6', false]);
  await give(page, 'bat');
  /* 沒魔／中途沒魔 */
  assert.equal(await run(page, () => { T.put(600); return T.form('蝙蝠', 0); }), '人');
  assert.ok(await run(page, () => { T.put(560); T.step(5); return battleScene.mana; }) >= 60, '回魔光');
  r = await run(page, () => { T.put(428); T.form('蝙蝠', 11); BattleInput.axisY = -1; T.go(-1, 30); /* 從通風口左邊起飛 */ T.step(90); BattleInput.axisY = 0; T.step(90); return T.at(); });
  assert.ok(!r.done && r.form === '人', '中途沒魔 ' + JSON.stringify(r));
  /* 飛到記號；飛行中按上不進門 */
  const fly = () => run(page, () => { T.rest(); T.put(600); T.form('蝙蝠'); BattleInput.axisY = -1; T.step(70); BattleInput.axisY = 0; for (let i = 0; i < 120 && battleScene.hero.x > 330; i++) T.go(-1, 1); return T.at(); });
  r = await fly(); assert.ok(r.done && r.room === 'sort-6', JSON.stringify(r));
  assert.equal(await run(page, () => { battleScene.quest.resetRoute(); return T.at().done; }), false);
  r = await fly(); assert.equal(r.done, true);
  await reenter(page, 'sort-6', 'to-5', 'sort-5'); await run(page, () => T.freeze());
  r = await door(); assert.deepEqual([r.room, r.done], ['sort-6', false], '離房再回要重飛');
  r = await fly(); assert.equal(r.done, true);
  await die(page); assert.equal((await at(page)).done, false, '倒下清掉');
  await go(page, 'sort-6', 'to-5'); await run(page, () => T.freeze());
  r = await fly(); assert.equal(r.done, true);
  await back(page, 'bat'); await give(page, 'airJump'); await run(page, () => { battleScene.quest.onAirJump(); T.step(60); });
  assert.equal((await at(page)).done, false, '能力放回清掉');
  assert.equal((await pedestal(page, 'bat')).usable, true);
  /* 從第 7 房回來：出現在高台上；這時讀檔改落地面 */
  await doorGo(page, 'sort-6', 'to-7');
  assert.equal((await at(page)).y, 230, '回程落在高台，走下來就能回去');
  await run(page, () => { save(true); flushAuto(); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await run(page, () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; if (!$('scr-title').classList.contains('hidden') && !battleScene?.quest) continueGame(); });
  await inRoom(page, 'sort-6');
  r = await run(page, () => [Math.round(battleScene.hero.body.bottom), Math.round(battleScene.hero.x)]);
  assert.ok(r[0] === 470 && r[1] > 415, '讀檔落在高台外面的地板 ' + r);
});

test('落台的門（二段跳）：單跳、右台起跳、蝠都不算；沒靴子上不去；石門沒開以前走不到左邊', { timeout: 250000 }, async t => {
  for (const job of JOBS) await t.test(job, async t => {
    const page = await open(t, { job }); await arts(page);
    await foesOn(page); /* 怪開著，伏擊才不會自動算清掉 */
    await go(page, 'reply-6', 'to-reply5'); await run(page, () => T.freeze());
    let r = await run(page, () => { T.put(520); T.go(-1, 120); return T.at(); });
    assert.ok(r.x > 420, '伏擊沒清：石門擋著 ' + JSON.stringify(r));
    assert.equal((await pedestal(page, 'airJump')).usable, false);
    await run(page, () => { T.wake(); FOES.off = true; }); await clear(page, 'pro-05', 'reply-ambush'); await reenter(page, 'reply-6', 'to-reply5', 'reply-5');
    await run(page, () => { T.freeze(); T.step(60); });
    const leap = (from, double) => run(page, ([from, double]) => { T.rest(); T.put(from[0], from[1]); T.step(30); T.leap(x => x > 270 ? -1 : 0, double); return T.at(); }, [from, double]);
    r = await leap([430, 470], true); assert.ok(!r.done && r.y > 275, '沒靴子：' + JSON.stringify(r));
    r = await leap([770, 360], true); assert.ok(!r.done && r.y > 275, '右台單跳：' + JSON.stringify(r));
    await give(page, 'airJump');
    r = await leap([430, 470], false); assert.ok(!r.done && r.y > 275, '只跳一次：' + JSON.stringify(r));
    r = await leap([770, 360], false); assert.ok(!r.done && r.y > 275, '右台單跳過不去：' + JSON.stringify(r));
    r = await leap([430, 470], true); assert.ok(r.done && r.y === 275, '二段跳落台：' + JSON.stringify(r));
    assert.equal(await run(page, () => { battleScene.quest.resetRoute(); return T.at().done; }), false);
    r = await leap([430, 470], true); assert.equal(r.done, true);
    await reenter(page, 'reply-6', 'to-reply5', 'reply-5'); await run(page, () => T.freeze());
    /* v93 往第 7 房改成上方缺口：離房再回來石台收著，直接站上落台往上跳也進不去 */
    r = await run(page, () => { T.put(240, 275); T.step(10); T.leap(() => 0, false); return T.at(); });
    assert.ok(r.room === 'reply-6' && !r.done, '離房再回、直接站上去都不算 ' + JSON.stringify(r));
    assert.equal(await run(page, () => battleScene.quest.passage.steps[0].on), false, '石台要收著');
    r = await leap([430, 470], true); assert.equal(r.done, true);
    await die(page); assert.equal((await at(page)).done, false);
    await go(page, 'reply-6', 'to-reply5'); await run(page, () => T.freeze());
    /* 蝠飛上台、霧飄上台都不算 */
    await give(page, 'bat', 'mist');
    for (const f of ['蝙蝠', '霧']) {
      r = await run(page, f => { T.rest(); T.put(420); T.form(f); BattleInput.axisY = -1; T.step(50); BattleInput.axisY = 0; T.go(-1, 30); T.rest(); T.step(60); return T.at(); }, f);
      assert.ok(!r.done, f + JSON.stringify(r));
    }
    r = await leap([430, 470], true); assert.equal(r.done, true);
    await back(page, 'airJump');
    r = await at(page); assert.ok(!r.done && r.y === 470, '能力放回：退回地面 ' + JSON.stringify(r));
    await run(page, () => T.step(60));
    assert.equal((await pedestal(page, 'airJump')).usable, true);
    /* 左邊的霧縫照舊 */
    r = await run(page, () => { T.rest(); T.put(200); T.go(-1, 90); return T.at(); });
    assert.ok(r.x > 86, '人穿不過石縫 ' + JSON.stringify(r));
    /* 從第 7 房回來出現在落台上；讀檔改落地面 */
    await doorGo(page, 'reply-6', 'to-reply7');
    await run(page, () => { save(true); flushAuto(); });
    await page.reload(); await page.waitForFunction(() => preloadState.done);
    await run(page, () => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true; if (!$('scr-title').classList.contains('hidden') && !battleScene?.quest) continueGame(); });
    await inRoom(page, 'reply-6');
    assert.equal(await run(page, () => Math.round(battleScene.hero.body.bottom)), 470);
  });
});

test('已經有能力的人：三個石座都不出現、只有一句場景提示，動作照樣要做', { timeout: 200000 }, async t => {
  const page = await open(t); await give(page, 'mist', 'bat', 'airJump');
  await clear(page, 'pro-02', 'hall-ambush', 'hall-pipe'); await clear(page, 'pro-04', 'sort-ambush'); await clear(page, 'pro-05', 'reply-ambush');
  for (const [room, entry, key, x, hint] of [['hall-6', 'to-hall5', 'mist', 440, /化成霧/], ['sort-6', 'to-5', 'bat', 640, /化成蝠/], ['reply-6', 'to-reply5', 'airJump', 660, /再跳一次/]]) {
    await go(page, room, entry); await page.waitForTimeout(700);
    assert.equal((await pedestal(page, key)).usable, false, room);
    await walk(page, x); await page.waitForTimeout(300);
    const r = await at(page);
    assert.match(r.say, hint, room); assert.equal(r.done, false, room);
  }
});

test('回信室第 7 房上層封印：四種能力全有也站不上去；照謎題接通才散開，把手與封印同一份判斷', { timeout: 250000 }, async t => {
  const page = await open(t); await arts(page); await give(page, 'wolf', 'mist', 'bat', 'airJump');
  await go(page, 'reply-7', 'to-reply6'); await run(page, () => T.freeze());
  const onTop = r => r.y <= 292 && ((r.x > 560 && r.x < 960) || (r.x > 1120 && r.x < 1340));
  const tries = () => run(page, () => {
    const out = {};
    for (const [name, x] of [['pad', 596], ['mid', 800], ['east', 1230]]) {
      T.rest(); T.put(x); T.step(20); T.leap(() => 0); out[name + '-jump'] = T.at();
      for (const f of ['蝙蝠', '霧']) { T.rest(); T.put(x); T.form(f); BattleInput.axisY = -1; T.step(80); BattleInput.axisY = 0; out[name + f] = T.at(); T.rest(); T.step(60); out[name + f + '-down'] = T.at(); }
      T.put(x, 290); T.step(40); out[name + '-teleport'] = T.at();
    }
    /* 從旁邊飛過去 */
    for (const [name, from, axis] of [['side-west', 480, 1], ['side-mid', 1040, -1], ['side-east', 1420, -1]]) {
      T.rest(); T.put(from); T.form('蝙蝠'); BattleInput.axisY = -1; T.step(45); BattleInput.axisY = 0; T.go(axis, 60); out[name] = T.at(); T.rest(); T.step(60); out[name + '-down'] = T.at();
    }
    return out;
  });
  for (const [name, r] of Object.entries(await tries())) assert.ok(!onTop(r), '封著時 ' + name + ' ' + JSON.stringify(r));
  await shot(page, 'reply7-sealed');
  /* 封著時按不到上層把手；地面的橫越不受影響 */
  assert.deepEqual(await run(page, () => PuzzleGates.sealedAreas(battleScene.quest.puzzle.host.state).map(s => s.id)), ['pad', 'mid', 'east']);
  assert.equal(await run(page, () => battleScene.quest.puzzle.host.can('bridge:b1') || battleScene.quest.puzzle.host.can('close:star')), false);
  /* 照最短解一步一步做，每一步：站得上去 ⇔ 邏輯上接得到 */
  await run(page, () => T.wake());
  const zones = { pad: [590, 'platHigh'], mid: [870, 'bridgeCtl'], east: [1180, 'upEast'] };
  let opened = new Set();
  for (let step = 0; step < 12; step++) {
    const next = await run(page, () => battleScene.quest.puzzle.host.next());
    if (!next) break;
    assert.equal(await run(page, a => { const h = battleScene.quest.puzzle.host, def = PuzzleGates.ROOMS[7], k = def.handles.find(x => x.action === a); T.put(k.x, k.floor === 0 ? 470 : def.zones[k.zone].y); return h.act(a); }, next), true, next);
    await page.waitForFunction(() => !battleScene.quest.puzzle.host.running && battleScene.quest.phase !== 'scene', null, { timeout: 20000 });
    await page.waitForTimeout(120);
    for (const [id, [x, zone]] of Object.entries(zones)) {
      const r = await run(page, ([x, zone]) => { const h = battleScene.quest.puzzle.host; return { reach: PuzzleGates.reachableZones(h.state).has(zone), done: PuzzleGates.solved(h.state), x }; }, [x, zone]);
      const open = r.reach || r.done;
      await run(page, x => T.put(x, 290), x); await page.waitForTimeout(260);
      assert.equal((await run(page, () => Math.round(battleScene.hero.body.bottom))) <= 292, open, `${next} 之後 ${id}`);
      if (open) opened.add(id);
      await run(page, x => T.put(x), 480); await page.waitForTimeout(100);
    }
  }
  assert.deepEqual([...opened].sort(), ['east', 'mid', 'pad']);
  assert.equal(await run(page, () => zoneWorld('pro-05').solved.includes('reply-7')), true);
});

test('四種能力全有：序章其他區的解謎房，飛、飄、二段跳都走不過沒解開的出口', { timeout: 280000 }, async t => {
  const page = await open(t); await arts(page); await give(page, 'wolf', 'mist', 'bat', 'airJump');
  const rooms = ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-7', 'hall-8', 'map-2', 'map-3', 'map-4', 'map-5', 'map-7', 'map-8', 'sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-7', 'sort-8', 'reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-7', 'reply-8'];
  for (const key of rooms) {
    await go(page, key);
    const r = await run(page, () => {
      T.freeze(); T.step(30); const q = battleScene.quest, W = q.data.width || 1170, out = [];
      /* 沒解開時擋著的每一個開口（能力條件不算）：飛、霧、二段跳都往裡面推 */
      for (const op of Castle.openings(q.key).filter(o => o.to && Passage.barred(q, o))) for (const how of ['蝙蝠', '霧', 'jump']) {
        const side = op.dir === 'left' ? -1 : op.dir === 'right' ? 1 : 0, y = op.y ?? 470, door = op.kind === 'door';
        T.rest(); T.put(side ? (side < 0 ? 130 : W - 130) : (q.thing(op.id)?.x ?? op.x), door || side ? y : op.dir === 'up' && op.pass !== 'ride' ? 470 : y - 6); T.step(20);
        if (how === 'jump') T.leap(() => side, true, 160);
        else { T.form(how); BattleInput.axisY = op.dir === 'down' ? 1 : -1; T.step(70); BattleInput.axisY = 0; T.go(side || 1, side ? 100 : 1); }
        if (door && battleScene.quest === q) { T.rest(); T.put(q.thing(op.id).x, y); T.step(10); q.thing(op.id).use(); T.step(30); }
        out.push({ op: op.id, how, room: battleScene.quest.key, x: Math.round(battleScene.hero.x), solved: q.done(q.data.solve) });
        if (battleScene.quest !== q) break;
      }
      return out;
    });
    assert.ok(r.length, key + ' 沒有擋著的出口');
    for (const o of r) assert.ok(o.room === key && !o.solved, key + ' ' + JSON.stringify(o));
  }
});

test('地圖室守衛房：兩台降到離地 120，裸裝單跳上得去', { timeout: 100000 }, async t => {
  const page = await open(t); await go(page, 'map-9', 'back'); await run(page, () => T.freeze());
  for (const x of [300, 870]) {
    const r = await run(page, x => { T.put(x); T.step(20); T.leap(() => 0, false); return T.at(); }, x);
    assert.equal(r.y, 350, JSON.stringify(r));
  }
});
