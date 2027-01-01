/* v41 手機觸控鍵：右下角弧形、未解鎖變身鍵不佔位、透明度相乘、按住滑出不算放開、舊存檔重置 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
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
    if (url.pathname === '/js/core/game.js') return route.fulfill({contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(__dirname, '../js/core/game.js'), 'utf8').replace('TRIAL={on:true}', 'TRIAL={on:false}')}); /* 驗正式版的解鎖規則 */
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  if (before) await p.addInitScript(before);
  await p.goto('http://localhost/');
  return {p, ctx};
}
async function enterGame(p, {tutorial = false} = {}) {
  await p.evaluate(async tutorial => {
    Intro.due = () => false; await showSelect(); pickJob('mechanic'); S.tutorialDone = !tutorial; FOES.off = !tutorial; startGame();
    await new Promise(r => { const t = setInterval(() => { if (battleScene?.hero?.body?.blocked.down) { clearInterval(t); r(); } }, 50); });
  }, tutorial);
}
/* 遊戲中重新整理會直接回到遊戲（清掉時間戳＝模擬隔超過 60 秒才重整，不觸發重載斷路器） */
async function reloadInGame(p) {
  await p.evaluate(() => sessionStorage.removeItem('wangcheng-autoreload-at'));
  await p.reload();
  await p.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !document.getElementById('scr-game').classList.contains('hidden'), null, {timeout: 30000});
}
const unlock = (p, on) => p.evaluate(on => {
  S.relics = on ? {wolf: true, bat: true, mist: true} : {wolf: false, mist: false, bat: false};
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
  const round = shown.map((b, i) => ({x: hit[i].left + hit[i].width / 2, y: hit[i].top + hit[i].height / 2, d: discs[i].d}));
  const tight = [];
  round.forEach((a, i) => round.forEach((c, j) => {
    if (i < j && Math.hypot(a.x - c.x, a.y - c.y) - (a.d + c.d) / 2 < 11.5) tight.push([name(shown[i]), name(shown[j])]);
  }));
  return {
    ids: shown.map(name), discs, overlaps, tight,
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
    /* v94：平板（短邊 ≥700）的鍵依短邊放大；斜向相鄰時方形外框的角會相碰，改看圓面間距（外角本來就不搶鍵，見下面命中區那條） */
    const pad = Math.min(width, height) >= 700;
    const clash = m => pad ? m.tight : m.overlaps;
    await unlock(p, false);
    const locked = await measure(p);
    assert.deepEqual(locked.ids.sort(), ['tAtk', 'tDash', 'tJump', 'tMagic'], tag + ' 只留四顆動作鍵');
    assert.deepEqual(clash(locked), [], tag);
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
    assert.deepEqual(clash(all), [], tag + ' 全部解鎖也不可重疊');
    assert.ok(all.inView && all.minHit >= 44, tag + JSON.stringify(all));
    const size = id => all.discs.find(x => x.id === id).d;
    const short = Math.min(width, height), u = height >= 600 ? 1.08 : 1;
    const want = pad ? [short * .15, short * .105, short * .085] : [58 * u, 46 * u, 36 * u]; /* 攻擊、動作、變身 */
    const is = (id, w) => assert.ok(Math.abs(size(id) - w) <= 1, tag + id + ' ' + size(id) + ' 應約 ' + w);
    is('tAtk', want[0]);
    for (const id of ['tJump', 'tDash', 'tMagic']) is(id, want[1]);
    for (const id of ['狼', '蝙蝠', '霧']) is(id, want[2]);
    for (const id of ['狼', '蝙蝠', '霧']) {
      const r = await rect(p, `.skill-transform[data-form="${id}"]`);
      assert.ok(r.w >= 44 && r.h >= 44, tag + id + JSON.stringify(r));
    }
    /* 貼近右下角（含安全區），不再佔滿右側 */
    assert.ok(all.rightGap >= 12 && all.bottomGap >= 12 && all.rightGap <= (pad ? 24 : 20) && all.bottomGap <= (pad ? 24 : 20), tag + JSON.stringify([all.rightGap, all.bottomGap]));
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
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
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

test('教學練習不再借用狼；舊版位置存檔重置（保留搖桿與透明度）、新版存檔照常', {timeout: 240000}, async t => {
  const {p} = await open(t);
  await enterGame(p, {tutorial: true});
  const wolf = () => p.evaluate(() => {
    const b = document.querySelector('.t-wolf');
    return [battleScene.practicing, getComputedStyle(b).display, b.getBoundingClientRect().width > 0, b.getAttribute('aria-disabled')];
  });
  assert.deepEqual(await wolf(), [true, 'none', false, 'true'], '第一堂課只教移動、跳、打、職技：沒解鎖的狼鍵不出現');
  assert.deepEqual((await measure(p)).ids.sort(), ['tAtk', 'tDash', 'tJump', 'tMagic'].sort());
  await p.evaluate(() => { S.relics.wolf = true; updateSkillUI(); });
  assert.deepEqual((await wolf()).slice(0, 3), [true, 'none', false], '就算已有變身，練習課也不出現，不壓到石碑');
  await p.evaluate(() => { S.relics.wolf = false; battleScene.finishPractice(true); updateSkillUI(); });
  assert.deepEqual(await wolf(), [false, 'none', false, 'true'], '練習結束，狼未解鎖就不顯示');
  /* 自訂位置的變身鍵：隱藏時存下位置，解鎖顯示時套回 */
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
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
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')).v), 3);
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
  assert.equal(data.v, 3); assert.equal(data.alpha, .7); assert.equal(data.joyMode, 'fixed'); assert.equal(data.joy.s, 1.2);
  const atk = await p.evaluate(() => { const b = document.querySelector('#tAtk'); return [b.classList.contains('ctl-custom'), b.style.left, b.style.getPropertyValue('--s'), b.style.getPropertyValue('--ctl-o')]; });
  assert.deepEqual(atk, [false, '', '', ''], '攻擊鍵回到預設位置與大小');
  const m = await measure(p);
  assert.ok(m.rightGap >= 12 && m.rightGap <= 20 && m.bottomGap >= 12 && m.bottomGap <= 20, JSON.stringify(m));
});

const centerOf = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height}; }, sel);
const dragIn = async (p, sel, dx, dy) => {
  const c = await centerOf(p, sel);
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + dx / 2, c.y + dy / 2, {steps: 3}); await p.mouse.move(c.x + dx, c.y + dy, {steps: 3}); await p.mouse.up();
};

test('自訂過位置的變身鍵用圓心座標：不論其他變身鍵解鎖與否、練習中、改視窗尺寸都不跑位、不壓到其他鍵', {timeout: 240000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  await unlock(p, true);
  /* 編輯模式把狼鍵往左拖到職技鍵左邊的空地 */
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
  await p.waitForTimeout(200);
  await dragIn(p, '.t-wolf', -150, 20);
  const target = await centerOf(p, '.t-wolf');
  const saved = await p.evaluate(() => JSON.parse(JSON.stringify(TouchLayout.data.btn.wolf)));
  assert.ok(saved.x > 0 && saved.x < 1 && saved.y > 0 && saved.y < 1, '存的是比例圓心 ' + JSON.stringify(saved));
  /* 編輯中：另外兩顆未自訂的鍵照變身列排列，不受狼影響 */
  const rowInEdit = await Promise.all(['.t-bat', '.t-mist'].map(s => centerOf(p, s)));
  await p.click('#layoutDone');
  const combos = [[1, 0, 0], [1, 1, 0], [1, 0, 1], [1, 1, 1], [0, 1, 0], [0, 0, 1], [0, 1, 1], [0, 0, 0]];
  for (const [w, b, m] of combos) {
    await p.evaluate(([w, b, m]) => { S.relics = {wolf: !!w, bat: !!b, mist: !!m}; updateSkillUI(); }, [w, b, m]);
    const tag = '解鎖 ' + [w, b, m];
    const info = await measure(p);
    assert.deepEqual(info.overlaps, [], tag + ' 不可重疊 ' + JSON.stringify(info.ids));
    assert.equal(info.ids.length, 4 + w + b + m, tag);
    if (w) {
      const c = await centerOf(p, '.t-wolf');
      assert.ok(Math.abs(c.x - target.x) <= 1 && Math.abs(c.y - target.y) <= 1, tag + ' 狼鍵跑位 ' + JSON.stringify([target, c]));
    }
    /* 未自訂的鍵各有固定格位：不論解鎖組合都與編輯時相同 */
    for (const [on, sel, at] of [[b, '.t-bat', rowInEdit[0]], [m, '.t-mist', rowInEdit[1]]]) if (on) {
      const c = await centerOf(p, sel);
      assert.ok(Math.abs(c.x - at.x) <= 1 && Math.abs(c.y - at.y) <= 1, tag + sel + JSON.stringify([c, at]));
    }
  }
  /* 編輯中（全部顯示）與離開後、全部解鎖時，bat／mist 的位置一致 */
  await unlock(p, true);
  const rowAfter = await Promise.all(['.t-bat', '.t-mist'].map(s => centerOf(p, s)));
  rowInEdit.forEach((c, i) => assert.ok(Math.abs(c.x - rowAfter[i].x) <= 1 && Math.abs(c.y - rowAfter[i].y) <= 1, '編輯中與離開後一致 ' + JSON.stringify([rowInEdit, rowAfter])));
  /* 改視窗尺寸／旋轉：比例位置跟著走，仍在畫面內 */
  for (const [width, height] of [[667, 375], [932, 430], [390, 844], [1024, 768], [844, 390]]) {
    await p.setViewportSize({width, height});
    await p.waitForTimeout(200);
    const c = await centerOf(p, '.t-wolf');
    const exp = {x: saved.x * width, y: saved.y * height};
    assert.ok(c.x - c.w / 2 >= 11.5 && c.x + c.w / 2 <= width - 11.5 && c.y - c.h / 2 >= 0 && c.y + c.h / 2 <= height - 11.5, width + '×' + height + ' 在畫面內 ' + JSON.stringify(c));
    const free = exp.x - c.w / 2 >= 12 && exp.x + c.w / 2 <= width - 12 && exp.y - c.h / 2 >= 48 && exp.y + c.h / 2 <= height - 12;
    if (free) assert.ok(Math.abs(c.x - exp.x) <= 1.5 && Math.abs(c.y - exp.y) <= 1.5, width + '×' + height + ' 比例位置 ' + JSON.stringify([c, exp]));
  }
  await p.setViewportSize({width: 844, height: 390});
  await p.waitForTimeout(200);
  /* 練習中解鎖了狼：同一位置 */
  await p.evaluate(() => { S.relics = {wolf: true, bat: false, mist: false}; battleScene.tutorial = true; FOES.off = false; updateSkillUI(); });
  assert.equal(await p.evaluate(() => battleScene.practicing), true);
  const c = await centerOf(p, '.t-wolf');
  assert.ok(Math.abs(c.x - target.x) <= 1 && Math.abs(c.y - target.y) <= 1, '練習中的狼鍵 ' + JSON.stringify([target, c]));
  assert.deepEqual((await measure(p)).overlaps, []);
});

test('未自訂的變身鍵：部分解鎖時，編輯前、編輯中、離開後位置相同，狼在最右', {timeout: 120000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  for (const [form, sel] of [['wolf', '.t-wolf'], ['bat', '.t-bat'], ['mist', '.t-mist']]) {
    await p.evaluate(form => { S.relics = {wolf: false, bat: false, mist: false, [form]: true}; updateSkillUI(); }, form);
    const before = await centerOf(p, sel);
    await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
    await p.waitForFunction(() => document.querySelector('#scr-game').classList.contains('layout-edit'));
    const editing = await centerOf(p, sel);
    const row = await Promise.all(['.t-mist', '.t-bat', '.t-wolf'].map(s => centerOf(p, s)));
    assert.ok(row[0].x < row[1].x && row[1].x < row[2].x, JSON.stringify(row));
    await p.click('#layoutDone');
    await p.waitForFunction(() => !document.querySelector('#scr-game').classList.contains('layout-edit'));
    const after = await centerOf(p, sel);
    for (const c of [editing, after]) assert.ok(Math.abs(c.x - before.x) <= 1 && Math.abs(c.y - before.y) <= 1, form + JSON.stringify([before, editing, after]));
  }
});

test('命中區任何時候至少 44px：縮到 60%、按下只縮圓面；放大重疊時由圓心較近的鍵接收，不會兩顆同時觸發', {timeout: 150000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  await unlock(p, true);
  await p.evaluate(() => { for (const id of ['atk', 'jump', 'dash', 'magic', 'wolf', 'bat', 'mist']) TouchLayout.setScale(id, .6); });
  await p.addStyleTag({content: '.touch .skill,.touch .skill::before{transition:none!important}'});
  const small = await p.evaluate(() => [...document.querySelectorAll('.touch .skill')].map(b => {
    const r = b.getBoundingClientRect(), cs = getComputedStyle(b, '::before');
    return [b.id || b.dataset.form, Math.round(r.width), Math.round(r.height), Math.round(parseFloat(cs.width))];
  }));
  for (const [id, w, h, disc] of small) {
    assert.ok(w >= 44 && h >= 44, id + ' 命中框 ' + w + '×' + h);
    const full = {tAtk: 58, tJump: 46, tDash: 46, tMagic: 46}[id] ?? 36;
    assert.equal(disc, Math.round(full * .6), id + ' 只縮圓面');
  }
  assert.deepEqual((await measure(p)).overlaps, []);
  /* 按下：命中框不變，圓面縮 */
  const before = await p.evaluate(() => { const b = document.querySelector('#tAtk'); b.classList.add('pressed'); const r = b.getBoundingClientRect(); return [r.width, r.height, getComputedStyle(b, '::before').scale]; });
  assert.ok(before[0] >= 44 && before[1] >= 44 && before[2] === '0.92', JSON.stringify(before));
  await p.evaluate(() => document.querySelector('#tAtk').classList.remove('pressed'));
  await p.evaluate(() => TouchLayout.reset());
  /* 玩家把跳躍鍵拖到攻擊鍵旁邊，兩顆外框重疊 12px：重疊處由圓心較近的鍵接收（DOM 上較後面的攻擊鍵不會搶走） */
  const a = await centerOf(p, '#tAtk');
  await p.evaluate(([x, y]) => TouchLayout.move('jump', x - 40, y), [a.x, a.y]);
  const j = await centerOf(p, '#tJump');
  assert.ok(Math.abs(j.x - (a.x - 40)) <= .5 && Math.abs(j.y - a.y) <= .5, JSON.stringify([a, j]));
  const overlapW = await p.evaluate(() => {
    const A = document.querySelector('#tAtk').getBoundingClientRect(), J = document.querySelector('#tJump').getBoundingClientRect();
    return Math.min(A.right, J.right) - Math.max(A.left, J.left);
  });
  assert.ok(overlapW >= 10, '外框重疊 ' + overlapW);
  const inputs = () => p.evaluate(() => [BattleInput.attack, BattleInput.jump]);
  const press = async x => { await p.mouse.move(x, a.y); await p.mouse.down(); const r = await inputs(); await p.mouse.up(); return r; };
  assert.deepEqual(await press(a.x - 26), [false, true], '靠近跳躍圓心');
  assert.deepEqual(await press(a.x - 18), [true, false], '靠近攻擊圓心');
  assert.deepEqual(await press(a.x - 10), [true, false], '攻擊鍵獨有的區域');
  assert.deepEqual(await press(a.x - 45), [false, true], '跳躍鍵獨有的區域');
  /* 斜放：落點在跳躍鍵的方形外角（圓外）、攻擊鍵圓內，雖然離跳躍圓心較近，仍是攻擊 */
  const px = Math.floor(a.x - 17.5), py = Math.floor(a.y - 17.5);
  await p.evaluate(([x, y]) => TouchLayout.move('jump', x, y), [px - 17, py - 17]);
  const k = await centerOf(p, '#tJump'), dj = Math.hypot(px - k.x, py - k.y), da = Math.hypot(px - a.x, py - a.y);
  assert.ok(dj > 23 && dj < da && da < 29, JSON.stringify([dj, da]));
  await p.mouse.move(px, py); await p.mouse.down();
  const corner = await inputs(); await p.mouse.up();
  assert.deepEqual(corner, [true, false], '方形外角不搶別顆鍵');
});

test('變身冷卻顯示與攻擊鍵相同的扇形遮罩，和缺魔（變灰＋紅框）分得開；魔法冷卻時 MP 數字在遮罩上層', {timeout: 120000}, async t => {
  const {p} = await open(t);
  await enterGame(p);
  await unlock(p, true);
  await p.addStyleTag({content: '.touch .skill,.touch .skill::before{transition:none!important}'});
  await p.evaluate(() => { battleScene.transformCdUntilByForm['狼'] = battleScene.time.now + 60000; updateSkillUI(); });
  await p.waitForFunction(() => document.querySelector('.t-wolf').classList.contains('state-cooldown'), null, {timeout: 5000});
  const cd = await p.evaluate(() => {
    const b = document.querySelector('.t-wolf'), m = b.querySelector('.cd-mask');
    return {pct: parseFloat(b.style.getPropertyValue('--cd-pct')), bg: getComputedStyle(m).backgroundImage, z: +getComputedStyle(m).zIndex,
      ring: getComputedStyle(b, '::before').borderTopColor, filter: getComputedStyle(b).filter};
  });
  assert.ok(cd.pct > 50 && cd.pct <= 100, JSON.stringify(cd));
  assert.match(cd.bg, /conic-gradient/);
  /* 缺魔（狼進場不耗魔，改用霧）：變灰＋紅框，沒有遮罩比例 */
  await p.evaluate(() => { battleScene.transformCdUntilByForm['狼'] = 0; battleScene.mana = 0; updateSkillUI(); });
  await p.waitForFunction(() => document.querySelector('.t-mist').classList.contains('state-nomana'), null, {timeout: 5000});
  const nm = await p.evaluate(() => {
    const b = document.querySelector('.t-mist');
    return {pct: b.style.getPropertyValue('--cd-pct'), ring: getComputedStyle(b, '::before').borderTopColor, filter: getComputedStyle(b).filter};
  });
  assert.equal(nm.pct, '0%');
  assert.match(nm.filter, /saturate/);
  assert.notEqual(nm.ring, cd.ring, '缺魔與冷卻的外圈顏色不同');
  const [rr, gg] = nm.ring.match(/\d+/g).map(Number);
  assert.ok(rr > 200 && gg < 200, '缺魔紅框 ' + nm.ring);
  /* 魔法鍵：MP 數字 z-index 高於冷卻遮罩 */
  const z = await p.evaluate(() => {
    const m = document.querySelector('#tMagic');
    return [+getComputedStyle(m.querySelector('.skill-state')).zIndex, +getComputedStyle(m.querySelector('.cd-mask')).zIndex];
  });
  assert.ok(z[0] > z[1], JSON.stringify(z));
});

/* v42 職技／魔法鍵圖示依職業換：六個圖互不相同，換角色即時更新，點陣內容不是空的 */
test('職技與魔法鍵圖示隨職業切換', async t => {
  const {p} = await open(t);
  await enterGame(p);
  const ids = ['builder-skill', 'builder-magic', 'mechanic-skill', 'mechanic-magic', 'appraiser-skill', 'appraiser-magic'];
  const seen = new Map();
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    await p.waitForFunction(() => !enteringExplore, null, {timeout: 5000});
    await p.evaluate(async job => {
      backToTitle();
      await showSelect(); pickJob(job); pickGender('男版'); S.tutorialDone = true; FOES.off = true; startGame();
      await new Promise(r => { const t = setInterval(() => { if (battleScene?.hero?.body?.blocked.down && battleScene.cfg.jobKey === job) { clearInterval(t); r(); } }, 50); });
    }, job);
    const got = await p.evaluate(() => ['tDash', 'tMagic'].map(id => {
      const svg = document.querySelector('#' + id + ' .skill-ico');
      return {icon: svg.dataset.icon, html: getComputedStyle(svg).backgroundImage, box: svg.getBoundingClientRect().width};
    }));
    assert.equal(got[0].icon, job + '-skill');
    assert.equal(got[1].icon, job + '-magic');
    for (const g of got) {
      assert.ok(g.html.includes('/' + g.icon + '.webp') && fs.existsSync(path.join(__dirname, '../assets/hd97/skill', g.icon + '.webp')) && g.box > 10, g.icon);
      assert.ok(!seen.has(g.html), g.icon + ' 與 ' + seen.get(g.html) + ' 相同');
      seen.set(g.html, g.icon);
    }
  }
  assert.deepEqual([...seen.values()].sort(), ids.sort());
});
