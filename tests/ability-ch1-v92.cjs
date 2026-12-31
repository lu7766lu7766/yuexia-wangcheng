/* v92 第 1 章三區的能力石座與能力障礙（stack-6 蝠崖、frames-6 霧缺口、giant-6 狼樑）。
   每區從該房入口用真按鍵（桌機）或搖桿與按鈕（手機 844×390）實走；伏擊真的放怪、打倒。
   測試開關全關、Lv1、沒裝備。設 SHOTS=資料夾 會存「取得前／石座升起／通過後」截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;

const ZONE = {
  stack: { zone: 'ch1-stack', room: 'stack-6', from: 'from-5', next: 'stack-7', back: ['stack-7', 'from-6'], key: 'bat', flag: 'stack-6', form: '蝙蝠', digit: 'Digit2', button: '.t-bat', wall: 1044, spot: 860, name: '天空羽翼' },
  frames: { zone: 'ch1-frames', room: 'frames-6', from: 'to-f5', next: 'frames-7', back: ['frames-7', 'to-f6'], key: 'mist', flag: 'frames-ambush', form: '霧', digit: 'Digit3', button: '.t-mist', wall: 780, spot: 690, name: '透明薄紗' },
  giant: { zone: 'ch1-giant', room: 'giant-6', from: 'to-5', next: 'giant-7', back: ['giant-7', 'to-6'], key: 'wolf', flag: 'giant-ambush', form: '狼', digit: 'Digit1', button: '.t-wolf', wall: 840, spot: 720, name: '疾行獸印' },
};
const OTHERS = key => ['wolf', 'mist', 'bat', 'airJump'].filter(k => k !== key);

/* 上課的狀態：測試開關全關，老師開了第 1 章 */
const classroom = () => {
  TRIAL.on = false; AIR_JUMP.trial = false;
  S.cls = '112'; Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] };
  Gates.partial = null; Gates.last = Date.now();
};
async function open(t, { job = 'builder', phone = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(`(${classroom})()`);
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  page.cdp = phone ? await ctx.newCDPSession(page) : null;
  return page;
}
const run = (page, fn, arg) => page.evaluate(fn, arg);
const inRoom = (page, key) => page.waitForFunction(k => {
  const q = battleScene?.quest; return q?.key === k && !q.old && battleScene.hero?.body?.blocked.down && !q.busy && q.phase !== 'scene' && !enteringExplore;
}, key, { timeout: 30000 });
async function go(page, key, at = '') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key); await page.waitForTimeout(300);
}
const at = page => run(page, () => { const s = battleScene, q = s.quest; return { room: q.key, x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), form: s.form, done: !!q.route?.done, goal: q.goal(), say: $('tutorialMsg').textContent, mana: Math.round(s.mana) }; });
const has = (page, key) => run(page, k => abilityOwned(k), key);
const give = (page, ...keys) => run(page, keys => keys.forEach(k => grantAbility(k, 'test')), keys);
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const press = async (page, key, ms = 90) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
const put = (page, x, y = 470) => run(page, ([x, y]) => { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; s.quest.routeForget(); }, [x, y]);
const landed = page => page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.x) < 5, null, { timeout: 8000 });
const rest = page => run(page, () => { battleScene.transformCdUntilByForm = { 狼: 0, 蝙蝠: 0, 霧: 0 }; battleScene.lastTransformAt = -1e9; battleScene.mana = 100; });
/* 按著方向鍵走到 x（跟玩家一樣；若中途換房立即停止） */
async function walk(page, x, near = 18) {
  const sr = (await at(page)).room;
  for (let i = 0; i < 10; i++) {
    const cur = await at(page);
    if (cur.room !== sr || Math.abs(cur.x - x) <= near) return;
    const key = cur.x < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    if (Math.abs(cur.x - x) > 60) await page.waitForFunction(([sr, k, to]) => battleScene?.quest?.key !== sr || (k === 'ArrowRight' ? battleScene.hero.x >= to - 30 : battleScene.hero.x <= to + 30), [sr, key, x], { polling: 'raf', timeout: 15000 }).catch(() => {});
    else await page.waitForTimeout(Math.max(16, Math.abs(cur.x - x) * 2));
    await page.keyboard.up(key); await page.waitForTimeout(120);
  }
  assert.fail(`走不到 x=${x}：${JSON.stringify(await at(page))}`);
}
/* 手機：在搖桿區按住往指定方向推，條件成立才放開 */
async function stick(page, dx, dy, fn, arg) {
  const box = await page.locator('#joyZone').boundingBox(), x = box.x + box.width * .4, y = box.y + box.height * .6;
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx / 2, y: y + dy / 2, id: 1 }] });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] });
  await page.waitForFunction(fn, arg, { polling: 'raf', timeout: 20000 });
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
}
const walkTouch = async (page, x, near = 24) => {
  for (let i = 0; i < 10; i++) {
    const now = (await at(page)).x;
    if (Math.abs(now - x) <= near) return;
    const right = now < x, far = Math.abs(now - x) > 70;
    await stick(page, (right ? 1 : -1) * (far ? 70 : 30), 0, ([x, right]) => right ? battleScene.hero.x >= x - 20 : battleScene.hero.x <= x + 20, [x, right]);
    await page.waitForTimeout(150);
  }
  assert.fail(`手機走不到 x=${x}：${JSON.stringify(await at(page))}`);
};

/* 進房前開怪：伏擊一進房就放，先關怪的話會自動算打退 */
const arm = page => run(page, () => { FOES.off = false; battleScene.hurtHero = () => {}; });
/* 伏擊：真的放怪、打倒（傷害不算，戰鬥本身不在這裡測） */
async function fight(page, Z, phone = false) {
  if (Z === ZONE.frames) { /* 走過缺角牌的門，怪物才醒來 */
    if (phone) await stick(page, 70, 0, () => battleScene.quest.ambushOn);
    else { await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.quest.ambushOn, null, { polling: 'raf', timeout: 15000 }); await page.keyboard.up('ArrowRight'); }
  }
  await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 15000 });
  await page.waitForTimeout(900);
  const seen = await run(page, () => ({ mobs: battleScene.mobs.getChildren().filter(m => !m.getData('dead') && m.body?.enable).map(m => Math.round(m.x)), lock: battleScene.quest.ambushOn }));
  assert.ok(seen.lock && seen.mobs.length >= 2 && seen.mobs.every(x => x < Z.wall), '怪站在打得到的這一側：' + JSON.stringify(seen));
  for (let i = 0; i < 40 && !await run(page, f => battleScene.quest.done(f), Z.flag); i++) {
    await run(page, () => { for (const m of battleScene.mobs.getChildren()) if (m.active && !m.getData('dead') && m.body?.enable) battleScene.damageMob(m, 99999, 1, false, 0); });
    await page.waitForTimeout(400);
  }
  assert.ok(await run(page, f => battleScene.quest.done(f), Z.flag), '伏擊打退');
  await run(page, () => { FOES.off = true; });
}
const pedestal = (page, key) => run(page, k => { const t = battleScene.quest.thing('ability-' + k); return t && { usable: !!t.use, mark: t.mark() }; }, key);
const raised = (page, key) => page.waitForFunction(k => !!battleScene.quest.thing('ability-' + k).use, key, { timeout: 15000 });
const taken = (page, key) => page.waitForFunction(k => battleScene.quest.phase === 'explore' && !battleScene.quest.thing('ability-' + k).use && abilityOwned(k), key, { timeout: 15000 });

/* v93 跳上 frames-6 霧牆後的三階石台並跳進頂口 */
async function climbFrames6(page) {
  await page.waitForFunction(() => battleScene.ledges.filter(l => l.passage).length === 3, null, { timeout: 8000 });
  const curY = (await at(page)).y;
  const hopTo = async (x, top) => {
    const now = (await at(page)).x, dir = Math.abs(now - x) < 10 ? 0 : Math.sign(x - now);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down, null, { polling: 'raf', timeout: 8000 });
    await page.keyboard.down('Space');
    if (dir) {
      const k = dir < 0 ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.down(k);
      await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -4, [x, dir], { polling: 'raf', timeout: 8000 });
      await page.keyboard.up(k);
    }
    await page.waitForTimeout(260); await page.keyboard.up('Space');
    await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 8, top, { timeout: 8000 });
  };
  if (curY > 370) { await walk(page, 940); await hopTo(980, 360); }
  if (curY > 260) { await walk(page, 1020); await hopTo(1070, 250); }
  if (curY > 150) { await walk(page, 1020); await hopTo(990, 140); }
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'frames-7', null, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
}
/* 做出能力動作並走到下一房（桌機真按鍵）。manual＝手動形態（狼要自己按回人形） */
async function act(page, Z, manual = false) {
  await rest(page);
  await run(page, k => battleScene.loadFormArt(k), Z.key);
  if (Z === ZONE.stack) {
    await walk(page, 990);
    await press(page, Z.digit);
    await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 205, null, { polling: 'raf', timeout: 8000 }); /* 先往上 */
    await page.keyboard.down('ArrowRight'); /* 再往右飛出崖口 */
    try { await page.waitForFunction(() => battleScene?.quest?.key === 'stack-7', null, { polling: 'raf', timeout: 10000 }); }
    finally { await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space'); }
  } else if (Z === ZONE.frames) {
    await walk(page, 730);
    await press(page, Z.digit);
    await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 8000 });
    await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('Space'); /* 稍微升起 */
    await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 900, null, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowRight');
    assert.equal((await at(page)).done, true, '飄過缺口才算');
    await press(page, Z.digit); await page.waitForFunction(() => battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 8000 });
    await climbFrames6(page);
  } else {
    await walk(page, 795);
    if ((await at(page)).x > 830) await walk(page, 800);
    await press(page, 'ArrowRight', 30);
    await press(page, Z.digit);
    if (manual) {
      await page.waitForFunction(() => battleScene.form === '狼', null, { timeout: 8000 });
      await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1020, null, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowRight');
      await page.waitForFunction(() => battleScene.time.now >= (battleScene.lastTransformAt || 0) + 500, null, { timeout: 4000 });
      await press(page, Z.digit);
    }
    await page.waitForFunction(() => battleScene.quest.routeDone('giant-beam') && battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
    const stop = await at(page);
    assert.equal(stop.room, 'giant-6', '一鍵狼衝停在煞車台，不會衝進密室');
    assert.ok(stop.x < (manual ? 1100 : 1090), '煞車台停在落井 1090 之前：' + JSON.stringify(stop));
    await walk(page, 1150, 14);
  }
  await inRoom(page, Z.next);
  const next = await at(page);
  assert.equal(next.form, '人', '下一房以人形落地');
  assert.equal(await run(page, () => battleScene.flying || !!battleScene.autoForm || !battleScene.hero.body.allowGravity), false, '不帶飛行、狼衝');
}
/* 還沒有能力（或沒做動作）：往前走會被擋、也換不了房 */
async function blocked(page, Z) {
  await rest(page);
  /* 撿到裝備的訊息可能剛好蓋過提示：把過程中出現過的都記下來 */
  await run(page, () => { const el = $('tutorialMsg'), said = window.__said = [el.textContent]; window.__saidOb?.disconnect(); (window.__saidOb = new MutationObserver(() => said.push(el.textContent))).observe(el, { childList: true, characterData: true, subtree: true }); });
  if (Z === ZONE.stack) {
    await put(page, 940); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500);
    await page.keyboard.down('Space'); await page.waitForTimeout(600); await page.keyboard.up('Space'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight');
  } else {
    await put(page, Z.wall - 110); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowRight');
  }
  const now = await at(page); now.say = await run(page, () => window.__said.join('｜'));
  assert.equal(now.room, Z.room);
  assert.equal(now.done, false);
  if (Z !== ZONE.stack) assert.ok(now.x < Z.wall, '擋在前面：' + JSON.stringify(now));
  assert.equal(await run(page, k => battleScene.quest.go(k, ''), Z.next), false, '直接叫換房也過不去');
  return now;
}

for (const job of ['builder', 'mechanic', 'appraiser']) for (const id of ['stack', 'frames', 'giant']) {
  const Z = ZONE[id], manual = job === 'appraiser';
  test(`桌機真按鍵 ${Z.room}（${job}${manual ? '・手動形態' : ''}）：零能力從入口打怪 → 拿石座 → 做動作過關；之後已有能力再走一次`, { timeout: 240000 }, async t => {
    const page = await open(t, { job }), tag = `${Z.room}-desktop`;
    if (manual) await run(page, () => { S.transformMode = 'manual'; });
    assert.deepEqual(await run(page, () => [TRIAL.on, AIR_JUMP.trial, S.hero.lv, S.equipment.length]), [false, false, 1, 0]);
    await arm(page);
    if (id === 'stack') await run(page, () => grantAbility('airJump', 'test')); /* v95 二段跳一定先拿到；沒有的人由 ability-order-v95 走 */
    await go(page, Z.room, Z.from);
    assert.deepEqual(await run(page, () => ['wolf', 'mist', 'bat', 'airJump'].filter(k => abilityOwned(k))), id === 'stack' ? ['airJump'] : [], '身上沒有這一房要拿的能力');
    assert.deepEqual(await pedestal(page, Z.key), { usable: false, mark: 'seen' });
    if (job === 'builder') { await page.waitForTimeout(600); await shot(page, tag + '-1-before'); }
    await fight(page, Z);
    if (job === 'builder') { await page.waitForTimeout(250); await shot(page, tag + '-2-rising'); }
    await raised(page, Z.key);
    assert.equal((await at(page)).goal.includes(Z.name), true, '目標指向石座：' + (await at(page)).goal);
    /* 打完沒拿：照樣擋著 */
    const b = await blocked(page, Z);
    assert.match(b.say, new RegExp(`還沒有「${Z.name}」`), JSON.stringify(b));
    await walk(page, Z.spot);
    await press(page, 'ArrowUp');
    await taken(page, Z.key);
    assert.match((await at(page)).say, /化成/, '教按鍵');
    await act(page, Z, manual);
    if (job === 'builder') await shot(page, tag + '-3-next');
    /* 已有能力再進來：不出石座與教學，走到石座位置只看到一句場景提示，動作照做 */
    await go(page, Z.room, Z.from);
    assert.deepEqual(await pedestal(page, Z.key), { usable: false, mark: 'seen' });
    await walk(page, Z.spot); await page.waitForTimeout(300);
    assert.match((await at(page)).say, { stack: /翅膀/, frames: /白霧/, giant: /抓痕/ }[id]);
    await blocked(page, Z);
    await act(page, Z, manual);
    if (job === 'builder') { await go(page, Z.room, Z.from); await give(page, Z.key); await put(page, Z.spot - 200); await page.waitForTimeout(300); }
  });
}

test('飛著過出口：採石坑飛出崖口進下一房第一刻就是人形；斷頭路化霧停在樓梯前按上不會上樓，變回人形才上得去', { timeout: 180000 }, async t => {
  const page = await open(t);
  await run(page, () => { zoneWorld('ch1-stack').solved.push('stack-6', 'stack-7'); zoneWorld('ch1-frames').solved.push('frames-ambush'); });
  await give(page, 'bat', 'mist'); await run(page, () => Promise.all(['bat', 'mist'].map(f => battleScene.loadFormArt(f))));
  await go(page, 'stack-6', 'from-5'); await rest(page); await put(page, 990); await press(page, 'Digit2');
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 200, null, { polling: 'raf' }); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowRight');
  const first = await (await page.waitForFunction(() => { const s = battleScene; return s?.quest?.key === 'stack-7' && s.hero?.body && [s.form, s.hero.body.allowGravity]; }, null, { polling: 'raf', timeout: 15000 })).jsonValue();
  await page.keyboard.up('ArrowRight');
  assert.deepEqual(first, ['人', true], '進架中架第一刻');

  await go(page, 'frames-6', 'to-f5'); await rest(page); await put(page, 730); await press(page, 'Digit3');
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf' }); await page.keyboard.up('Space');
  await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 935, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown'); await page.waitForFunction(() => battleScene.hero.body.bottom > 455, null, { polling: 'raf', timeout: 8000 }); await page.keyboard.up('ArrowDown');
  await run(page, () => { battleScene.mana = 100; }); await press(page, 'ArrowUp', 120); await page.waitForTimeout(500);
  let now = await at(page);
  assert.ok(now.room === 'frames-6' && now.form === '霧' && now.done, '飛著按上不上樓：' + JSON.stringify(now));
  await press(page, 'Digit3'); await landed(page); await climbFrames6(page); await inRoom(page, 'frames-7');
  assert.equal((await at(page)).form, '人');
});

test('採石坑崖頂：人站在小地圖後面時小地圖淡掉，下崖就恢復', { timeout: 120000 }, async t => {
  const Z = ZONE.stack, page = await open(t);
  await run(page, ([z, f]) => { zoneWorld(z).solved.push(f); }, [Z.zone, Z.flag]);
  await go(page, 'stack-7');
  assert.equal(await run(page, () => battleScene.quest.go('stack-6', 'to-7')), true);
  await inRoom(page, 'stack-6'); await page.waitForTimeout(900);
  const now = await at(page); assert.ok(now.y < 260, '站在崖頂：' + JSON.stringify(now));
  await page.waitForFunction(() => battleScene.quest.mapG.alpha < .3 && battleScene.quest.mapT.alpha < .3, null, { timeout: 5000 });
  await shot(page, 'stack-6-desktop-4-back');
  await page.keyboard.down('ArrowLeft'); await page.waitForFunction(() => battleScene.hero.x < 900 && battleScene.hero.body.bottom > 440, null, { timeout: 8000 }); await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => battleScene.quest.mapG.alpha === 1 && battleScene.quest.mapT.alpha === 1, null, { timeout: 5000 });
});

for (const id of ['stack', 'frames', 'giant']) {
  const Z = ZONE[id];
  test(`${Z.room} 通過後的樣子（桌機截圖）`, { timeout: 120000, skip: !SHOTS }, async t => {
    const page = await open(t);
    await run(page, ([z, f]) => { zoneWorld(z).solved.push(f); }, [Z.zone, Z.flag]);
    await give(page, Z.key); await go(page, Z.room, Z.from);
    await rest(page); await run(page, k => battleScene.loadFormArt(k), Z.key);
    if (id === 'stack') {
      await put(page, 990); await press(page, Z.digit);
      await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 200, null, { polling: 'raf' });
      await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1085, null, { polling: 'raf' });
      await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space'); await press(page, Z.digit);
    } else if (id === 'frames') {
      await put(page, 730); await press(page, Z.digit);
      await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf' }); await page.keyboard.up('Space');
      await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 930, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight'); await press(page, Z.digit);
    } else { await put(page, 800); await press(page, 'ArrowRight', 30); await press(page, Z.digit); await page.waitForTimeout(700); }
    await landed(page); await page.waitForTimeout(600);
    assert.equal((await at(page)).done, true);
    await shot(page, `${Z.room}-desktop-3-after`);
  });

  test(`${Z.room}：錯能力、沒魔、中途沒魔、倒下、重置、能力放回、離房再回、讀檔`, { timeout: 300000 }, async t => {
    const page = await open(t);
    await run(page, ([z, f]) => { zoneWorld(z).solved.push(f); save(true); }, [Z.zone, Z.flag]);
    if (id === 'stack') await run(page, () => grantAbility('airJump', 'test')); /* v95 二段跳一定先拿到，蝙蝠石座才升得起來 */
    await go(page, Z.room, Z.from);
    await raised(page, Z.key);
    /* 別的能力都有，偏偏沒有這一個 */
    await give(page, ...OTHERS(Z.key));
    await run(page, () => Promise.all(['wolf', 'bat', 'mist'].map(f => battleScene.loadFormArt(f))));
    for (const [form, digit] of [['狼', 'Digit1'], ['蝙蝠', 'Digit2'], ['霧', 'Digit3']]) {
      if (form === Z.form) { await rest(page); await put(page, Z.wall - 150); await press(page, digit); await page.waitForTimeout(300); assert.equal((await at(page)).form, '人', '沒拿到不能變'); continue; }
      await rest(page); await put(page, Z.wall - 130); await press(page, digit);
      await page.waitForTimeout(250);
      await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space'); await page.waitForTimeout(1600); await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight');
      const now = await at(page);
      assert.equal(now.room, Z.room, form); assert.equal(now.done, false, form);
      if (id !== 'stack') assert.ok(now.x < Z.wall, form + ' 過得去了：' + JSON.stringify(now));
      await run(page, () => { if (battleScene.form !== '人') battleScene.revertForm('toggle'); });
      await page.waitForTimeout(700);
    }
    /* 二段跳也跳不過 */
    await rest(page); await put(page, Z.wall - 100); await page.keyboard.down('ArrowRight');
    await press(page, 'Space', 300); await page.waitForTimeout(80); await press(page, 'Space', 300);
    await page.waitForTimeout(1200); await page.keyboard.up('ArrowRight');
    let now = await at(page);
    assert.equal(now.room, Z.room, '二段跳過不了'); assert.equal(now.done, false);
    await give(page, Z.key); await go(page, Z.room, Z.from);

    /* 沒魔：變不了（狼衝起步不耗魔）；走到回魔光就補到至少 60 */
    if (id !== 'giant') {
      await put(page, Z.wall - 250); await run(page, () => { battleScene.mana = 0; battleScene.transformCdUntilByForm = {}; battleScene.lastTransformAt = -1e9; });
      await press(page, Z.digit); await page.waitForTimeout(300);
      assert.equal((await at(page)).form, '人', '沒魔變不了');
      const orb = await run(page, () => battleScene.quest.route.def.safeBefore);
      await walk(page, orb); await page.waitForTimeout(300);
      assert.ok((await at(page)).mana >= 60, '回魔光補魔：' + (await at(page)).mana);
    }
    /* 中途沒魔（狼樑：衝到一半停住）：退回前面，再做一次就過 */
    await rest(page); await run(page, k => battleScene.loadFormArt(k), Z.key);
    if (id === 'giant') { await put(page, 640); await press(page, 'ArrowRight', 30); await press(page, Z.digit); await page.waitForTimeout(1200); }
    else if (id === 'frames') {
      await put(page, 740); await press(page, Z.digit);
      await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf' }); await page.keyboard.up('Space');
      await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 800, null, { polling: 'raf' });
      await run(page, () => { battleScene.mana = 0; }); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(700);
    } else {
      await put(page, 990); await press(page, Z.digit);
      await page.keyboard.down('Space'); await page.waitForTimeout(500); await run(page, () => { battleScene.mana = 0; }); await page.waitForTimeout(1500); await page.keyboard.up('Space');
    }
    await landed(page); now = await at(page);
    assert.ok(now.form === '人' && now.x < Z.wall && !now.done && now.y === 470, '中途失敗退回前面：' + JSON.stringify(now));

    const finish = async () => {
      await rest(page);
      if (id === 'giant') { await put(page, 800); await press(page, 'ArrowRight', 30); await press(page, Z.digit); }
      else if (id === 'frames') {
        await put(page, 730); await press(page, Z.digit);
        await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 400, null, { polling: 'raf' }); await page.keyboard.up('Space');
        await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 890, null, { polling: 'raf' }); await page.keyboard.up('ArrowRight'); await press(page, Z.digit);
      } else {
        await put(page, 990); await press(page, Z.digit);
        await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 200, null, { polling: 'raf' });
        await page.keyboard.down('ArrowRight'); await page.waitForFunction(() => battleScene.hero.x > 1070, null, { polling: 'raf' });
        await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space'); await press(page, Z.digit);
      }
      await page.waitForFunction(() => battleScene.quest.route.done, null, { timeout: 8000 });
      await page.waitForTimeout(400); await landed(page);
    };
    /* 倒下：回進房處、完成紀錄清掉 */
    await finish();
    await run(page, () => battleScene.quest.lost()); await page.waitForTimeout(500);
    now = await at(page);
    assert.ok(!now.done && now.x < Z.wall && now.y === 470, '倒下：' + JSON.stringify(now));
    /* 重置 */
    await finish();
    assert.equal(await run(page, () => { battleScene.quest.resetRoute(); return battleScene.quest.route.done; }), false);
    /* 離房再回 */
    await go(page, Z.room, Z.from); await finish();
    await go(page, Z.room, Z.from);
    assert.equal((await at(page)).done, false, '離房再回要重做');
    assert.deepEqual(await pedestal(page, Z.key), { usable: false, mark: 'seen' });
    /* 能力放回石座：人退回前面、紀錄清掉、石座重新升起可以重拿 */
    await finish();
    await run(page, k => returnAbility(k), Z.key); await page.waitForTimeout(900);
    now = await at(page);
    assert.ok(!now.done && now.form === '人', '放回：' + JSON.stringify(now));
    /* 站在崖上會退回前面；地面上已經過去的人原地不動：出口要重做，往回走不擋 */
    if (id === 'stack') assert.ok(now.x < Z.wall && now.y === 470, JSON.stringify(now));
    else assert.equal(await run(page, k => battleScene.quest.go(k, ''), Z.next), false);
    await raised(page, Z.key); await walk(page, Z.spot); await press(page, 'ArrowUp'); await taken(page, Z.key);
    /* 打完沒拿就讀檔：石座還在、能力仍沒有 */
    await run(page, k => { returnAbility(k); save(true); setInGameFlag(false); }, Z.key);
    const reload = async () => {
      await page.reload(); await page.waitForFunction(() => preloadState.done);
      await page.evaluate(`(${classroom})()`);
      await run(page, () => { FOES.off = true; continueGame(); });
      await inRoom(page, Z.room); await page.waitForTimeout(400);
    };
    await reload();
    assert.equal(await has(page, Z.key), false);
    await raised(page, Z.key);
    now = await at(page); assert.ok(now.x < Z.wall && !now.done, '讀檔落點在前面：' + JSON.stringify(now));
    await walk(page, Z.spot); await press(page, 'ArrowUp'); await taken(page, Z.key);
    /* 拿了能力、做完，手動存檔後重開：能力保留，動作要重做 */
    await finish();
    await run(page, () => { save(true); setInGameFlag(false); });
    await reload();
    assert.equal(await has(page, Z.key), true);
    now = await at(page); assert.ok(now.x < Z.wall && !now.done, '讀檔落在安全處：' + JSON.stringify(now));
  });

  test(`${Z.room}：從後面走回來免能力，原路折返也不用`, { timeout: 180000 }, async t => {
    const page = await open(t);
    await run(page, ([z, f]) => { zoneWorld(z).solved.push(f); }, [Z.zone, Z.flag]);
    await give(page, Z.key);
    await go(page, Z.room, Z.from);
    await act(page, Z);
    await run(page, k => returnAbility(k), Z.key);
    /* 從下一房按原路走回來 */
    await page.waitForTimeout(700);
    if (id === 'stack') {
      await page.keyboard.down('ArrowLeft');
      try { await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 }); }
      finally { await page.keyboard.up('ArrowLeft'); }
    } else if (id === 'frames') {
      const o = await run(page, to => Castle.openings(battleScene.quest.key).find(o => o.to === to), Z.room);
      await walk(page, o.x, 14);
      await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 });
    } else {
      const curY = (await at(page)).y;
      const steps = (await run(page, () => (ZONES.rooms['giant-7'].steps || []).map(p => [Math.round((p.x1 + p.x2) / 2), p.top]))).filter(([, stop]) => stop < curY - 10);
      for (const [sx, stop] of steps) {
        await walk(page, sx, 20);
        const nowX = (await at(page)).x, dir = Math.abs(nowX - sx) < 10 ? 0 : Math.sign(sx - nowX);
        await page.keyboard.down('Space');
        if (dir) { const k = dir < 0 ? 'ArrowLeft' : 'ArrowRight'; await page.keyboard.down(k); await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -4, [sx, dir], { polling: 'raf', timeout: 8000 }); await page.keyboard.up(k); }
        await page.waitForTimeout(260); await page.keyboard.up('Space');
        await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 10, stop, { timeout: 8000 });
      }
      await page.keyboard.down('Space'); await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 }).finally(() => page.keyboard.up('Space'));
    }
    await inRoom(page, Z.room); await page.waitForTimeout(700);
    let now = await at(page);
    assert.equal(now.room, Z.room, '不會一進房就彈回去');
    assert.ok(now.x > Z.wall, '落在障礙另一邊：' + JSON.stringify(now));
    assert.equal(await has(page, Z.key), false);
    /* 原路回下一房：不用能力 */
    if (id === 'stack') { /* v95 崖頂中間是往肋骨長階的缺口：一般跳過去（不用能力）才到第 7 房 */
      await page.keyboard.down('ArrowRight');
      try {
        await page.waitForFunction(() => battleScene.hero.x >= 1225, null, { polling: 'raf', timeout: 8000 });
        await page.keyboard.down('Space');
        await page.waitForFunction(() => battleScene?.quest?.key === 'stack-7', null, { polling: 'raf', timeout: 10000 });
      } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight'); }
    }
    else if (id === 'frames') await climbFrames6(page);
    else await walk(page, 1150, 14);
    await inRoom(page, Z.next);
    /* 再回來一次，這次往前面走：回程不擋 */
    await page.waitForTimeout(700);
    if (id === 'stack') {
      await page.keyboard.down('ArrowLeft');
      try { await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 }); }
      finally { await page.keyboard.up('ArrowLeft'); }
    } else if (id === 'frames') {
      const o = await run(page, to => Castle.openings(battleScene.quest.key).find(o => o.to === to), Z.room);
      await walk(page, o.x, 14);
      await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 });
    } else {
      const curY = (await at(page)).y;
      const steps = (await run(page, () => (ZONES.rooms['giant-7'].steps || []).map(p => [Math.round((p.x1 + p.x2) / 2), p.top]))).filter(([, stop]) => stop < curY - 10);
      for (const [sx, stop] of steps) {
        await walk(page, sx, 20);
        const nowX = (await at(page)).x, dir = Math.abs(nowX - sx) < 10 ? 0 : Math.sign(sx - nowX);
        await page.keyboard.down('Space');
        if (dir) { const k = dir < 0 ? 'ArrowLeft' : 'ArrowRight'; await page.keyboard.down(k); await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -4, [sx, dir], { polling: 'raf', timeout: 8000 }); await page.keyboard.up(k); }
        await page.waitForTimeout(260); await page.keyboard.up('Space');
        await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 10, stop, { timeout: 8000 });
      }
      await page.keyboard.down('Space'); await page.waitForFunction(k => battleScene?.quest?.key === k, Z.room, { polling: 'raf', timeout: 15000 }).finally(() => page.keyboard.up('Space'));
    }
    await inRoom(page, Z.room); await page.waitForTimeout(500);
    await page.keyboard.down('ArrowLeft'); await page.waitForFunction(x => battleScene.hero.x < x - 120, Z.wall, { polling: 'raf', timeout: 10000 }); await page.keyboard.up('ArrowLeft');
    await landed(page);
    now = await at(page); assert.ok(now.x < Z.wall && now.y === 470, '退得回去：' + JSON.stringify(now));
  });

  test(`手機 844×390 觸控 ${Z.room}：搖桿從入口走、打怪、上推拿石座、按「${Z.form}」鈕做動作過關`, { timeout: 240000 }, async t => {
    const page = await open(t, { job: 'mechanic', phone: true }), tag = `${Z.room}-phone`;
    await arm(page);
    if (id === 'stack') await run(page, () => grantAbility('airJump', 'test')); /* v95 二段跳一定先拿到；沒有的人由 ability-order-v95 走 */
    await go(page, Z.room, Z.from);
    assert.deepEqual(await pedestal(page, Z.key), { usable: false, mark: 'seen' });
    await page.waitForTimeout(150); await shot(page, tag + '-1-before');
    await fight(page, Z, true);
    await page.waitForTimeout(250); await shot(page, tag + '-2-rising');
    await raised(page, Z.key);
    await walkTouch(page, Z.spot);
    await stick(page, 0, -75, () => battleScene.quest.phase === 'scene' || !battleScene.quest.thing(battleScene.quest.route.def.key === 'bat' ? 'ability-bat' : battleScene.quest.route.def.key === 'mist' ? 'ability-mist' : 'ability-wolf').use);
    await taken(page, Z.key);
    assert.match((await at(page)).say, new RegExp(`按「${{ wolf: '狼', mist: '霧', bat: '蝠' }[Z.key]}」鈕`));
    await run(page, k => battleScene.loadFormArt(k), Z.key); await rest(page);
    if (id === 'stack') {
      await walkTouch(page, 980);
      await page.locator(Z.button).tap();
      await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 8000 });
      await stick(page, 0, -75, () => battleScene.hero.body.bottom < 195);
      await stick(page, 70, -45, () => battleScene.quest.key === 'stack-7' || battleScene.hero.x > 1100);
      await shot(page, tag + '-3-after');
      if ((await at(page)).room !== 'stack-7') await stick(page, 75, -20, () => battleScene.quest.key === 'stack-7' || battleScene.quest.busy);
    } else if (id === 'frames') {
      await walkTouch(page, 730);
      await page.locator(Z.button).tap();
      await page.waitForFunction(() => battleScene.form === '霧', null, { timeout: 8000 });
      await stick(page, 0, -75, () => battleScene.hero.body.bottom < 395);
      await stick(page, 70, 0, () => battleScene.hero.x > 920);
      assert.equal((await at(page)).done, true);
      await page.locator(Z.button).tap(); await landed(page); await page.waitForTimeout(400);
      await shot(page, tag + '-3-after');
      await climbFrames6(page);
    } else {
      await walkTouch(page, 760); await walkTouch(page, 800);
      await page.locator(Z.button).tap();
      await page.waitForFunction(() => battleScene.quest.routeDone('giant-beam') && battleScene.form === '人' && battleScene.hero.body.blocked.down, null, { timeout: 10000 });
      await page.waitForTimeout(500); await shot(page, tag + '-3-after');
      assert.ok((await at(page)).x < 1100, '煞車台停在落井 1090 之前');
      await walkTouch(page, 1150, 18);
    }
    await inRoom(page, Z.next);
    assert.equal((await at(page)).form, '人');
  });
}

test('石巨人的捷徑要先解開起身廳：有全部能力也穿不過沒升起的鐵柵', { timeout: 150000 }, async t => {
  const page = await open(t);
  await give(page, 'wolf', 'mist', 'bat', 'airJump');
  const right = async () => { await put(page, 2700, 470); await landed(page); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight'); };
  await go(page, 'giant-r1', 'to-giant5');
  await right();
  assert.deepEqual(await run(page, () => [battleScene.quest.key, zoneWorld('ch1-giant').short.includes('trunk')]), ['giant-r1', false]);
  assert.match((await at(page)).say, /鐵柵還沒升起/);
  await run(page, () => zoneWorld('ch1-giant').solved.push('giant-8'));
  await go(page, 'giant-r1', 'to-giant5');
  await put(page, 2700, 470); await landed(page);
  await page.keyboard.down('ArrowRight');
  try { await page.waitForFunction(() => battleScene.quest.key === 'giant-7', null, { timeout: 10000 }); } finally { await page.keyboard.up('ArrowRight'); }
  await inRoom(page, 'giant-7');
  assert.equal(await run(page, () => zoneWorld('ch1-giant').short.includes('trunk')), true);
});
