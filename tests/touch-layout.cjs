/* v41 手機觸控鍵：右下角弧形、未解鎖變身鍵不佔位、透明度相乘、按住滑出不算放開、舊存檔重置 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, {viewport = {width: 844, height: 390}, before} = {}) {
  const browser = await chromium.launch(process.env.PW_CHROME ?
    { executablePath: process.env.PW_CHROME } : { channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({
    serviceWorkers: 'block', hasTouch: true, isMobile: true, reducedMotion: 'no-preference', viewport,
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  if (before) await p.addInitScript(before);
  await p.goto('http://localhost/');
  return {p, ctx};
}
async function enterGame(p, {tutorial = false} = {}) {
  await p.evaluate(async tutorial => {
    await showSelect(); pickJob('mechanic'); S.tutorialDone = !tutorial; S.calmMode = !tutorial; startGame();
    await new Promise(r => { const t = setInterval(() => { if (battleScene?.hero?.body?.blocked.down) { clearInterval(t); r(); } }, 50); });
  }, tutorial);
}
/* 遊戲中重新整理會直接回到遊戲 */
async function reloadInGame(p) {
  await p.reload();
  await p.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !document.getElementById('scr-game').classList.contains('hidden'), null, {timeout: 30000});
}
const unlock = (p, on) => p.evaluate(on => {
  S.relicOverride = on ? {wolf: true, bat: true, mist: true} : {wolf: null, mist: null, bat: null};
  updateSkillUI();
}, on);
const rect = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height}; }, sel);
/* 目前看得到的觸控鍵：外框（觸控命中區）與可見圓面。 */
const measure = p => p.evaluate(() => {
  const shown = [...document.querySelectorAll('.touch .skill')].filter(b => b.getBoundingClientRect().width > 0);
  const hit = shown.map(b => b.getBoundingClientRect());
  const name = b => b.id || b.dataset.form;
  const discs = shown.map(b => {
    const cs = getComputedStyle(b, '::before');
    return {id: name(b), d: Math.min(parseFloat(cs.width), parseFloat(cs.height))};
  });
  const L = Math.min(...hit.map(r => r.left)), R = Math.max(...hit.map(r => r.right));
  const T = Math.min(...hit.map(r => r.top)), B = Math.max(...hit.map(r => r.bottom));
  const overlaps = [];
  hit.forEach((a, i) => hit.forEach((c, j) => {
    if (i < j && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) overlaps.push([name(shown[i]), name(shown[j])]);
  }));
  return {
    ids: shown.map(name), discs, overlaps,
    area: Math.round(discs.reduce((n, x) => n + Math.PI * x.d * x.d / 4, 0)),
    bbox: Math.round((R - L) * (B - T)),
    minHit: Math.min(...hit.map(r => Math.min(r.width, r.height))),
    inView: hit.every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight),
    rightGap: innerWidth - R, bottomGap: innerHeight - B,
  };
});

/* v40（舊版）在 844×390 的實測：七顆鍵＋文字膠囊的可見面積約 26950 px²、外框約 265×187。 */
const V40 = {area: 26950, bbox: 265 * 187};

test('觸控鍵：未解鎖的變身鍵不顯示不佔位，面積與外框比 v40 減半以上，各尺寸都不重疊、命中區 ≥ 44px', {timeout: 150000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  for (const [width, height] of [[844, 390], [667, 375], [740, 360], [932, 430], [1024, 768]]) {
    await p.setViewportSize({width, height});
    await p.waitForTimeout(150);
    const tag = width + '×' + height;
    await unlock(p, false);
    const locked = await measure(p);
    assert.deepEqual(locked.ids.sort(), ['tAtk', 'tDash', 'tJump', 'tMagic'], tag + ' 只留四顆動作鍵');
    assert.deepEqual(locked.overlaps, [], tag);
    assert.ok(locked.inView && locked.minHit >= 44, tag + JSON.stringify(locked));
    /* 未解鎖的變身鍵完全不可見、不可按、不佔位 */
    const hidden = await p.evaluate(() => [...document.querySelectorAll('.skill-transform')].map(b => {
      const r = b.getBoundingClientRect();
      return [getComputedStyle(b).display, r.width, b.getAttribute('aria-disabled'), b.offsetParent === null];
    }));
    assert.deepEqual(hidden, [['none', 0, 'true', true], ['none', 0, 'true', true], ['none', 0, 'true', true]], tag);
    await unlock(p, true);
    const all = await measure(p);
    assert.equal(all.ids.length, 7, tag);
    assert.deepEqual(all.overlaps, [], tag + ' 全部解鎖也不可重疊');
    assert.ok(all.inView && all.minHit >= 44, tag + JSON.stringify(all));
    const size = id => all.discs.find(x => x.id === id).d;
    const u = height >= 600 ? 1.3 : 1;
    assert.equal(Math.round(size('tAtk') / u), 58, tag);
    for (const id of ['tJump', 'tDash', 'tMagic']) assert.equal(Math.round(size(id) / u), 46, tag + id);
    for (const id of ['狼', '蝙蝠', '霧']) assert.equal(Math.round(size(id) / u), 36, tag + id);
    for (const id of ['狼', '蝙蝠', '霧']) {
      const r = await rect(p, `.skill-transform[data-form="${id}"]`);
      assert.ok(r.w >= 44 * u - .5 && r.h >= 44 * u - .5, tag + id + JSON.stringify(r));
    }
    /* 貼近右下角（含安全區），不再佔滿右側 */
    assert.ok(all.rightGap <= 16 * u && all.bottomGap <= 16 * u, tag + JSON.stringify([all.rightGap, all.bottomGap]));
    if (width === 844) {
      assert.ok(locked.area <= V40.area / 2 && locked.bbox <= V40.bbox / 2, JSON.stringify([locked, V40]));
      assert.ok(all.area <= V40.area / 2 && all.bbox <= V40.bbox / 2, JSON.stringify([all, V40]));
    }
    /* 弧形：職技、魔法、跳躍在攻擊鍵左側與上方，攻擊鍵在最右下 */
    const [atk, jump, dash, magic] = await Promise.all(['#tAtk', '#tJump', '#tDash', '#tMagic'].map(s => rect(p, s)));
    assert.ok(atk.x > jump.x && atk.x > dash.x && magic.x + magic.w <= atk.x + atk.w && jump.y + jump.h / 2 > atk.y && atk.y > dash.y && atk.y > magic.y, tag);
  }
  await unlock(p, false);
});

test('文字膠囊預設隱藏（名稱仍在 aria-label），魔法鍵只留 MP 數字；編輯模式全部顯示含未解鎖變身鍵，離開恢復', {timeout: 120000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  const quiet = () => p.evaluate(() => ({
    labels: [...document.querySelectorAll('.skill .skill-label')].filter(e => e.getBoundingClientRect().width > 0).length,
    hint: getComputedStyle(document.querySelector('.joy-hint')).display,
    states: [...document.querySelectorAll('.skill .skill-state')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.parentElement.id + ':' + e.textContent),
    aria: ['#tDash', '#tMagic'].map(s => document.querySelector(s).getAttribute('aria-label')),
  }));
  const a = await quiet();
  assert.equal(a.labels, 0);
  assert.equal(a.hint, 'none');
  assert.deepEqual(a.states, ['tMagic:40'], '只有魔法鍵留 MP 數字');
  assert.match(a.aria[0], /^爆衝，/);
  assert.match(a.aria[1], /^瞬殺，.*消耗 40 MP/);
  await p.click('.game-top .btn-gear');
  await p.click('#layoutEditBtn');
  await p.waitForTimeout(200);
  const e = await measure(p);
  assert.equal(e.ids.length, 7, '編輯模式含未解鎖的變身鍵');
  assert.deepEqual(e.overlaps, []);
  const names = await p.evaluate(() => [...document.querySelectorAll('.skill .skill-label b')].map(b => b.textContent).sort());
  assert.deepEqual(names, ['爆衝', '狼', '瞬殺', '蝠', '跳躍', '攻擊', '霧'].sort());
  const shown = await p.evaluate(() => ({
    labels: [...document.querySelectorAll('.skill .skill-label')].filter(x => x.getBoundingClientRect().width > 0).length,
    hint: getComputedStyle(document.querySelector('.joy-hint')).display,
  }));
  assert.deepEqual(shown, {labels: 7, hint: 'block'});
  await p.click('#layoutDone');
  assert.deepEqual(await quiet(), a);
  assert.equal((await measure(p)).ids.length, 4, '離開編輯後未解鎖的變身鍵再度隱藏');
});

test('透明度只套在各按鍵自己身上：平時 .5、按下 .95，與整體透明度、單鍵透明度相乘；魔力不足看得出來', {timeout: 120000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  await unlock(p, true);
  await p.addStyleTag({content: '.touch .skill{transition:none!important}'}); /* 本機 headless 畫格很慢，關掉過渡才量得到最終值 */
  const op = sel => p.evaluate(s => +getComputedStyle(document.querySelector(s)).opacity, sel);
  const near = (v, w, msg) => assert.ok(Math.abs(v - w) < .012, msg + ' ' + v + ' ≠ ' + w);
  for (const s of ['#tAtk', '#tJump', '#tDash', '#tMagic', '.t-wolf', '.t-bat', '.t-mist']) near(await op(s), .5, s);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.touch')).opacity), '1', '父層不套透明度');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.skill-cluster')).opacity), '1');
  const press = (sel, on) => p.evaluate(([s, on]) => document.querySelector(s).classList.toggle('pressed', on), [sel, on]);
  await press('#tAtk', true); await press('.t-wolf', true);
  await p.waitForTimeout(250);
  near(await op('#tAtk'), .95, '按下'); near(await op('.t-wolf'), .95, '變身鍵按下'); near(await op('#tJump'), .5, '其他鍵不受影響');
  await press('#tAtk', false); await press('.t-wolf', false);
  /* 整體 50%、跳躍單鍵 60% */
  await p.evaluate(() => { TouchLayout.setAlpha(.5); TouchLayout.setOpacity('jump', .6); });
  await p.waitForTimeout(250);
  near(await op('#tAtk'), .25, '整體 50% × 平時 .5');
  near(await op('#tJump'), .5 * .5 * .6, '整體 × 單鍵 × 平時');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.touch')).opacity), '1');
  await press('#tJump', true); await press('#tAtk', true);
  await p.waitForTimeout(250);
  near(await op('#tJump'), .95 * .5 * .6, '按下：整體 × 單鍵 × .95');
  near(await op('#tAtk'), .95 * .5, '按下：整體 × .95');
  await press('#tJump', false); await press('#tAtk', false);
  await p.evaluate(() => TouchLayout.reset());
  await p.waitForTimeout(250);
  near(await op('#tJump'), .5, '還原後');
  /* 魔力不足：魔法鍵變灰、數字轉紅（職技無消耗不受影響） */
  const before = await p.evaluate(() => {
    const m = document.querySelector('#tMagic');
    return [m.classList.contains('state-nomana'), getComputedStyle(m).filter, getComputedStyle(m.querySelector('.skill-state')).color];
  });
  assert.equal(before[0], false);
  await p.evaluate(() => { battleScene.mana = 0; });
  await p.waitForFunction(() => document.querySelector('#tMagic').classList.contains('state-nomana'), null, {timeout: 5000});
  const low = await p.evaluate(() => {
    const m = document.querySelector('#tMagic');
    const [r, g] = getComputedStyle(m.querySelector('.skill-state')).color.match(/\d+/g).map(Number);
    return {filter: getComputedStyle(m).filter, reddish: r > g + 60, text: m.querySelector('.skill-state').textContent, aria: m.getAttribute('aria-label'),
      dash: document.querySelector('#tDash').classList.contains('state-nomana')};
  });
  assert.match(low.filter, /grayscale/);
  assert.equal(low.reddish, true);
  assert.equal(low.text, '40');
  assert.match(low.aria, /魔力不足/);
  assert.equal(low.dash, false);
  assert.notEqual(before[1], low.filter);
});

test('按住職技鍵後手指滑出鍵外不算放開（保持 pointer capture），另一指可同時操作搖桿', {timeout: 120000}, async t => {
  const {p, ctx} = await open(t);
  await enterGame(p);
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points});
  const c = async sel => { const r = await rect(p, sel); return {x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2)}; };
  await p.evaluate(() => {
    window.__down = {};
    addEventListener('pointerdown', e => { window.__down[e.target.id || e.target.className] = e.pointerId; }, true);
  });
  const dash = await c('#tDash'), atk = await c('#tAtk');
  await touch('touchStart', [{...dash, id: 1}]);
  const state = () => p.evaluate(() => ({
    dash: BattleInput.dash, attack: BattleInput.attack, jump: BattleInput.jump, magic: BattleInput.magic,
    joy: BattleInput.joyActive, axis: BattleInput.axisX,
    pressed: document.querySelector('#tDash').classList.contains('pressed'),
    captured: document.querySelector('#tDash').hasPointerCapture(window.__down.tDash),
  }));
  assert.deepEqual(await state(), {dash: true, attack: false, jump: false, magic: false, joy: false, axis: 0, pressed: true, captured: true});
  /* 滑到攻擊鍵上、再滑到畫面空白處：職技仍按著，攻擊鍵不會被碰到 */
  await touch('touchMove', [{...atk, id: 1}]);
  let s = await state();
  assert.equal(s.dash, true); assert.equal(s.attack, false); assert.equal(s.captured, true);
  await touch('touchMove', [{x: 300, y: 80, id: 1}]);
  s = await state();
  assert.equal(s.dash, true); assert.equal(s.pressed, true); assert.equal(s.captured, true); assert.equal(s.joy, false);
  /* 第二指按搖桿並往右推，職技仍按著 */
  await touch('touchStart', [{x: 300, y: 80, id: 1}, {x: 90, y: 300, id: 2}]);
  await touch('touchMove', [{x: 300, y: 80, id: 1}, {x: 150, y: 300, id: 2}]);
  s = await state();
  assert.equal(s.dash, true); assert.equal(s.joy, true); assert.ok(s.axis > .3, JSON.stringify(s));
  /* 放開搖桿那指：職技仍按著，移動歸零 */
  await touch('touchEnd', [{x: 150, y: 300, id: 2}]);
  s = await state();
  assert.equal(s.dash, true); assert.equal(s.joy, false); assert.equal(s.axis, 0);
  /* 手指離開螢幕才算放開 */
  await touch('touchEnd', [{x: 300, y: 80, id: 1}]);
  s = await state();
  assert.equal(s.dash, false); assert.equal(s.pressed, false); assert.equal(s.captured, false);
  /* pointercancel 同樣放開 */
  await touch('touchStart', [{...dash, id: 3}]);
  assert.equal((await state()).dash, true);
  await touch('touchCancel', []);
  assert.equal((await state()).dash, false);
  /* 魔法鍵同樣：滑出不放開 */
  const magic = await c('#tMagic');
  await touch('touchStart', [{...magic, id: 4}]);
  await touch('touchMove', [{x: 420, y: 200, id: 4}]);
  assert.equal((await state()).magic, true);
  await touch('touchEnd', [{x: 420, y: 200, id: 4}]);
  assert.equal((await state()).magic, false);
});

test('教學練習借用狼時狼鍵才出現；舊版位置存檔重置（保留搖桿與透明度）、新版存檔照常', {timeout: 240000}, async t => {
  const {p} = await open(t);
  await enterGame(p, {tutorial: true});
  const wolf = () => p.evaluate(() => {
    const b = document.querySelector('.t-wolf');
    return [battleScene.practicing, getComputedStyle(b).display, b.getBoundingClientRect().width > 0, b.getAttribute('aria-disabled')];
  });
  assert.deepEqual(await wolf(), [true, 'flex', true, 'false'], '練習戰鬥借用狼：狼鍵出現');
  assert.deepEqual((await measure(p)).ids.sort(), ['tAtk', 'tDash', 'tJump', 'tMagic', '狼'].sort());
  await p.evaluate(() => { battleScene.tutorial = false; updateSkillUI(); });
  assert.deepEqual(await wolf(), [false, 'none', false, 'true'], '練習結束，狼未解鎖就不顯示');
  /* 自訂位置的變身鍵：隱藏時存下位置，解鎖顯示時套回 */
  await p.click('.game-top .btn-gear'); await p.click('#layoutEditBtn');
  await p.waitForTimeout(200);
  const w0 = await rect(p, '.t-wolf');
  const c = {x: w0.x + w0.w / 2, y: w0.y + w0.h / 2};
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x - 30, c.y + 30, {steps: 4}); await p.mouse.up();
  const w1 = await rect(p, '.t-wolf');
  assert.ok(Math.abs(w1.x - (w0.x - 30)) <= 1.5 && Math.abs(w1.y - (w0.y + 30)) <= 1.5, JSON.stringify([w0, w1]));
  await p.click('#layoutDone');
  assert.deepEqual(await wolf(), [false, 'none', false, 'true']);
  await unlock(p, true);
  const w2 = await rect(p, '.t-wolf');
  assert.ok(Math.abs(w2.x - w1.x) <= 1.5 && Math.abs(w2.y - w1.y) <= 1.5, '解鎖後套回自訂位置 ' + JSON.stringify([w1, w2]));
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')).v), 2);
  await reloadInGame(p);
  await unlock(p, true);
  const w3 = await rect(p, '.t-wolf');
  assert.ok(Math.abs(w3.x - w1.x) <= 1.5 && Math.abs(w3.y - w1.y) <= 1.5, '新版存檔重新整理後保留');
  /* 舊版（沒有 v）存檔：按鍵位移作廢，搖桿與透明度保留 */
  await p.evaluate(() => localStorage.setItem('yuexia-touch-layout-v1', JSON.stringify({
    alpha: .7, joyMode: 'fixed', joy: {x: .2, y: .7, s: 1.2, o: .8},
    btn: {atk: {x: -.3, y: -.2, s: 1.4, o: .5}, jump: {x: .1, y: .1, s: 1, o: 1}},
  })));
  await reloadInGame(p);
  const data = await p.evaluate(() => JSON.parse(JSON.stringify(TouchLayout.data)));
  assert.deepEqual(data.btn, {});
  assert.equal(data.v, 2); assert.equal(data.alpha, .7); assert.equal(data.joyMode, 'fixed'); assert.equal(data.joy.s, 1.2);
  const atk = await p.evaluate(() => { const b = document.querySelector('#tAtk'); return [b.style.translate, b.style.scale, b.style.getPropertyValue('--ctl-o')]; });
  assert.deepEqual(atk, ['', '', ''], '攻擊鍵回到預設位置與大小');
  const m = await measure(p);
  assert.ok(m.rightGap <= 16 && m.bottomGap <= 16, JSON.stringify(m));
});
