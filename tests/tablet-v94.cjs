/* v94 平板版面：畫面最多只拉伸 5%（顯示比例下限 2.06）、平板大按鍵、選角不用捲、自訂位置保留。 */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const PADS = [[1024, 768], [1180, 820], [1366, 1024], [820, 1180]];
const PHONES = [[844, 390], [667, 375]];
const DESKTOPS = [[1280, 720], [1366, 768], [1920, 1080]];
const FLOOR = 2.06;

let browser;
after(async () => { await browser?.close(); });
async function open(t, [width, height], touch) {
  browser ||= await chromium.launch(process.env.PW_CHROME ? {executablePath: process.env.PW_CHROME} : {channel: 'chrome'});
  const ctx = await browser.newContext({viewport: {width, height}, hasTouch: touch, isMobile: touch, serviceWorkers: 'block'});
  t.after(() => ctx.close());
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname))});
  });
  await p.goto('http://localhost/');
  return {p, ctx};
}
const select = p => p.evaluate(async () => { Intro.due = () => false; await showSelect(); pickJob('mechanic'); });
async function enter(p) {
  await select(p);
  await p.evaluate(async () => {
    S.tutorialDone = true; FOES.off = true; startGame();
    await new Promise(r => { const t = setInterval(() => { if (battleScene?.hero?.body?.blocked.down) { clearInterval(t); r(); } }, 50); });
  });
}
const unlock = p => p.evaluate(() => { S.relics = {wolf: true, bat: true, mist: true}; updateSkillUI(); });
/* 看得到的觸控鍵圓面＋搖桿底座：圓心與半徑 */
const discs = p => p.evaluate(() => {
  const out = [...document.querySelectorAll('.touch .skill')].filter(b => b.getBoundingClientRect().width > 0).map(b => {
    const r = b.getBoundingClientRect();
    return {id: b.id || b.dataset.form, x: r.left + r.width / 2, y: r.top + r.height / 2, d: parseFloat(getComputedStyle(b, '::before').width)};
  });
  const j = document.querySelector('#joyBase').getBoundingClientRect();
  out.push({id: 'joy', x: j.left + j.width / 2, y: j.top + j.height / 2, d: j.width});
  return out;
});
const by = list => Object.fromEntries(list.map(o => [o.id, o]));
const inScreen = (list, w, h) => list.filter(o => o.x - o.d / 2 < 0 || o.y - o.d / 2 < 0 || o.x + o.d / 2 > w || o.y + o.d / 2 > h).map(o => o.id);
const near = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol, `${msg}：${got.toFixed(1)}，應約 ${want.toFixed(1)}`);

test('畫面比例：各尺寸最多拉伸 5%，寬手機照舊滿版', {timeout: 240000}, async t => {
  for (const [size, touch] of [...PADS.map(s => [s, true]), ...PHONES.map(s => [s, true]), ...DESKTOPS.map(s => [s, false])]) {
    const tag = size.join('×'), {p} = await open(t, size, touch);
    await enter(p);
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom}; };
      return {canvas: box(document.querySelector('#phaser-wrap canvas')), wrap: box(document.querySelector('#phaser-wrap')), hud: box(document.querySelector('#domHud'))};
    });
    const c = m.canvas;
    assert.ok(c.w / c.h >= FLOOR - .005, `${tag} 畫布比例 ${(c.w / c.h).toFixed(3)}`);
    assert.ok(c.x >= -.5 && c.y >= -.5 && c.r <= size[0] + .5 && c.b <= size[1] + .5, `${tag} 畫布出界 ${JSON.stringify(c)}`);
    for (const k of ['x', 'y', 'w', 'h']) near(c[k], m.wrap[k], 1, `${tag} 畫布與外框的 ${k}`);
    near(c.w, size[0], 1, `${tag} 畫布寬`);
    if (size[0] / size[1] >= FLOOR) near(c.h, size[1], 1, `${tag} 寬螢幕滿版高`);
    else near(c.h, size[0] / FLOOR, 1.5, `${tag} 畫布高`);
    /* 上下留白夠的裝置（平板），HUD 整個在畫面外 */
    if (touch && size[1] >= 700) assert.ok(m.hud.b <= c.y + 14, `${tag} HUD 底 ${m.hud.b} 壓到畫面 ${c.y}`);
  }
});

test('平板按鍵：依短邊放大、攻擊最大、間距 ≥12px、都在畫面內；手機尺寸不變', {timeout: 240000}, async t => {
  for (const size of [...PADS, ...PHONES]) {
    const tag = size.join('×'), short = Math.min(...size), pad = short >= 700, {p} = await open(t, size, true);
    await enter(p); await unlock(p);
    await p.waitForTimeout(300);
    const list = await discs(p), d = by(list);
    assert.equal(list.length, 8, tag + ' 七顆鍵＋搖桿');
    assert.deepEqual(inScreen(list, ...size), [], tag);
    if (!pad) {
      near(d.tAtk.d, 58, 1, tag + ' 攻擊'); near(d.tJump.d, 46, 1, tag + ' 跳'); near(d['狼'].d, 36, 1, tag + ' 變身');
      continue;
    }
    near(d.tAtk.d, Math.min(140, short * .15), 2, tag + ' 攻擊');
    for (const id of ['tJump', 'tDash', 'tMagic']) near(d[id].d, Math.min(98, short * .105), 2, tag + id);
    for (const id of ['狼', '蝙蝠', '霧']) near(d[id].d, Math.min(80, short * .085), 2, tag + id);
    near(d.joy.d, Math.min(230, short * .24), 3, tag + ' 搖桿');
    const tight = [];
    list.forEach((a, i) => list.slice(i + 1).forEach(b => {
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.d + b.d) / 2;
      if (gap < 11.5) tight.push([a.id, b.id, Math.round(gap)]);
    }));
    assert.deepEqual(tight, [], tag + ' 間距');
    assert.ok(d.tAtk.x > size[0] * .75 && d.tAtk.y > size[1] * .7 && d.joy.x < size[0] * .25 && d.joy.y > size[1] * .6, tag + ' 左下搖桿、右下攻擊');
    for (const id of ['tJump', 'tDash', 'tMagic']) assert.ok(d[id].x < d.tAtk.x + d.tAtk.d / 2, tag + id + ' 在攻擊鍵左側到上方');
    const icons = await p.evaluate(() => [...document.querySelectorAll('.game-top .hud-ico')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => Math.min(r.width, r.height)));
    assert.ok(icons.length >= 3 && Math.min(...icons) >= 52, tag + ' 上方圓鈕 ' + icons);
  }
});

test('平板實際觸控：按攻擊會出招、推搖桿會走', {timeout: 180000}, async t => {
  for (const size of [[1024, 768], [1366, 1024], [820, 1180]]) {
    const tag = size.join('×'), {p, ctx} = await open(t, size, true);
    if (await p.isVisible('#rotateOk')) await p.click('#rotateOk'); /* 直向先選「直著也能玩」 */
    await enter(p);
    await p.waitForTimeout(300);
    const cdp = await ctx.newCDPSession(p), touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points});
    const d = by(await discs(p));
    const seq = await p.evaluate(() => battleScene.atkSeq || 0);
    /* 按在圓面靠邊緣處：看得到的地方都要按得到 */
    await touch('touchStart', [{x: d.tAtk.x - d.tAtk.d * .4, y: d.tAtk.y, id: 1}]);
    assert.equal(await p.evaluate(() => BattleInput.attack), true, tag + ' 攻擊鍵沒收到');
    await p.waitForFunction(n => (battleScene.atkSeq || 0) > n, seq, {timeout: 8000});
    await touch('touchEnd', []);
    await p.waitForTimeout(900);
    const x0 = await p.evaluate(() => battleScene.hero.x);
    await touch('touchStart', [{x: d.joy.x, y: d.joy.y, id: 2}]);
    await touch('touchMove', [{x: d.joy.x + d.joy.d * .45, y: d.joy.y, id: 2}]);
    assert.ok(await p.evaluate(() => BattleInput.axisX) > .5, tag + ' 搖桿推到邊應接近全速');
    await p.waitForFunction(x => battleScene.hero.x > x + 40, x0, {timeout: 8000});
    await touch('touchEnd', []);
    assert.equal(await p.evaluate(() => BattleInput.axisX), 0, tag + ' 放開要停');
  }
});

test('自訂按鍵：手機存的位置在平板不出界、不被新預設蓋掉；還原預設回到平板大按鍵', {timeout: 180000}, async t => {
  const {p} = await open(t, [844, 390], true);
  await enter(p); await unlock(p);
  await p.evaluate(() => {
    const g = document.querySelector('#scr-game').getBoundingClientRect();
    TouchLayout.move('atk', g.width - 1, g.height - 1); TouchLayout.move('jump', g.width * .5, g.height * .6); TouchLayout.move('joy', 0, g.height); TouchLayout.save();
  });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')));
  for (const size of [[1024, 768], [1366, 1024], [820, 1180]]) {
    const tag = size.join('×');
    await p.setViewportSize({width: size[0], height: size[1]});
    /* 換尺寸後等版面重排完（快轉模式下固定毫秒數不保證重排過） */
    await p.waitForFunction(([w, h]) => { const j = document.querySelector('#joyBase').getBoundingClientRect(); return innerWidth === w && j.left >= 0 && j.right <= w && j.bottom <= h; }, size, {timeout: 8000});
    await p.waitForTimeout(400);
    const list = await discs(p), d = by(list);
    assert.deepEqual(inScreen(list, ...size), [], tag);
    near(d.tJump.x, saved.btn.jump.x * size[0], 2, tag + ' 自訂跳躍鍵 x'); near(d.tJump.y, saved.btn.jump.y * size[1], 2, tag + ' 自訂跳躍鍵 y');
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1'))), saved, tag + ' 改尺寸不改存檔');
  }
  await p.setViewportSize({width: 1024, height: 768});
  await p.evaluate(() => TouchLayout.reset());
  await p.waitForTimeout(400);
  const d = by(await discs(p));
  near(d.tAtk.d, 115.2, 2, '還原後攻擊鍵'); near(d.joy.d, 184, 3, '還原後搖桿');
  assert.ok(d.tAtk.x > 900 && d.tAtk.y > 650, '還原後攻擊鍵回右下');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.touch .ctl-custom').length), 0);
});

test('平板選角：不用捲、標題不被蓋、卡片與按鈕列都在畫面內', {timeout: 180000}, async t => {
  for (const size of [...PADS, [768, 1024], [1024, 690]]) {
    const tag = size.join('×'), {p} = await open(t, size, true);
    await select(p);
    await p.waitForTimeout(400);
    const m = await p.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return {x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height}; };
      const s = document.querySelector('#scr-select');
      return {scroll: s.scrollHeight - s.clientHeight, title: box(s.querySelector('h2')), preview: box(s.querySelector('.preview-card')),
        jobs: [...s.querySelectorAll('#jobs .job')].map(box), actions: [...s.querySelectorAll('.select-actions > *')].map(box).filter(r => r.w)};
    });
    assert.ok(m.scroll <= 1, `${tag} 要捲 ${m.scroll}px`);
    const parts = [m.title, m.preview, ...m.jobs, ...m.actions];
    for (const r of parts) assert.ok(r.x >= -.5 && r.y >= -.5 && r.r <= size[0] + .5 && r.b <= size[1] + .5, `${tag} 出界 ${JSON.stringify(r)}`);
    const hit = (a, b) => a.x < b.r - 1 && a.r > b.x + 1 && a.y < b.b - 1 && a.b > b.y + 1;
    parts.forEach((a, i) => parts.slice(i + 1).forEach((b, j) => assert.ok(!hit(a, b), `${tag} 重疊 ${i} ${i + 1 + j} ${JSON.stringify([a, b])}`)));
    assert.equal(m.jobs.length, 3, tag);
    assert.ok(Math.max(...m.actions.map(r => r.b)) > size[1] * .8, tag + ' 下方不可大片空白');
  }
});

test('平板直向提示可以選擇直著玩；手機直向仍要求轉向', {timeout: 120000}, async t => {
  const {p} = await open(t, [820, 1180], true);
  assert.equal(await p.isVisible('#rotateOk'), true);
  await p.click('#rotateOk');
  assert.equal(await p.isVisible('#rotateHint'), false);
  const phone = await open(t, [390, 844], true);
  assert.equal(await phone.p.isVisible('#rotateHint'), true);
  assert.equal(await phone.p.isVisible('#rotateOk'), false);
});
