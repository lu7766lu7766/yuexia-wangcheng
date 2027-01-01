const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, mobile, {context} = {}) {
  const browser = context?.browser || await chromium.launch(process.env.PW_CHROME ?
    { executablePath: process.env.PW_CHROME } : { channel: 'chrome' });
  if (!context) t.after(() => browser.close());
  const ctx = context || await browser.newContext({
    serviceWorkers: 'block', hasTouch: mobile, isMobile: mobile, reducedMotion: 'no-preference',
    viewport: mobile ? {width: 844, height: 390} : {width: 1280, height: 720},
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
  await p.goto('http://localhost/');
  return {p, ctx, browser};
}
async function enterGame(p) {
  await p.evaluate(async () => {
    await showSelect(); pickJob('mechanic'); S.tutorialDone = true; FOES.off = true; startGame();
    await new Promise(r => { const t = setInterval(() => { if (battleScene?.hero?.body?.blocked.down) { clearInterval(t); r(); } }, 50); });
  });
}
const slot = (p, a, i) => p.locator(`#keyRows .key-slot[data-act="${a}"][data-slot="${i}"]`);
const rect = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height}; }, sel);
const map = p => p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-keymap-v1') || 'null'));

test('主選單右上角齒輪可改鍵：互換、清除、保留最後一鍵、還原與存檔', {timeout: 90000}, async t => {
  const {p} = await open(t, false);
  await p.click('#btnTitleSettings');
  assert.equal(await p.locator('#settingsPanel').isVisible(), true);
  assert.equal(await p.locator('#setKeys').getAttribute('open') !== null, true);
  // 攻擊主鍵 Z → F
  await slot(p, 'attack', 0).click();
  assert.match(await slot(p, 'attack', 0).textContent(), /請按鍵/);
  await p.keyboard.press('KeyF');
  assert.equal((await slot(p, 'attack', 0).textContent()).trim(), 'F');
  assert.deepEqual((await map(p)).attack, ['KeyF', 'KeyJ']);
  // 與職技互換：把攻擊主鍵設成 X → 職技主鍵變 F
  await slot(p, 'attack', 0).click(); await p.keyboard.press('KeyX');
  assert.deepEqual((await map(p)).attack, ['KeyX', 'KeyJ']);
  assert.deepEqual((await map(p)).skill, ['KeyF', 'KeyK']);
  assert.match(await p.locator('#keyStatus').textContent(), /互換/);
  // Esc 只取消綁定，不關設定
  await slot(p, 'magic', 0).click(); await p.keyboard.press('Escape');
  assert.equal(await p.locator('#settingsPanel').isVisible(), true);
  assert.deepEqual((await map(p)).magic, ['KeyC', 'KeyL']);
  // 不能綁定的按鍵（Tab／Enter／F 鍵）被拒絕，原設定不變
  await slot(p, 'magic', 0).click(); await p.keyboard.press('F5');
  assert.match(await p.locator('#keyStatus').textContent(), /不能使用/);
  assert.deepEqual((await map(p)).magic, ['KeyC', 'KeyL']);
  // 副鍵：Backspace 清除；唯一的鍵不能清除
  await slot(p, 'magic', 1).click(); await p.keyboard.press('Backspace');
  assert.deepEqual((await map(p)).magic, ['KeyC', '']);
  await slot(p, 'magic', 0).click(); await p.keyboard.press('Backspace');
  assert.match(await p.locator('#keyStatus').textContent(), /至少要保留/);
  assert.deepEqual((await map(p)).magic, ['KeyC', '']);
  // 搶走別人唯一的鍵會被拒絕：進門只有 ArrowUp，空的副格想綁 ArrowUp
  await slot(p, 'wolf', 1).click(); await p.keyboard.press('ArrowUp');
  assert.match(await p.locator('#keyStatus').textContent(), /至少要保留/);
  assert.deepEqual((await map(p)).door, ['ArrowUp', '']);
  // 提示文字跟著改
  const hints = await p.evaluate(() => ({foot: document.querySelector('.title-foot').textContent, row: document.querySelector('.hotkey-row').textContent, help: document.querySelector('#helpKeys').textContent}));
  assert.match(hints.foot, /X 攻擊/); assert.match(hints.foot, /F 職技/);
  assert.match(hints.row, /X攻擊/); assert.match(hints.help, /F.*職技/);
  // 重新整理後保留；還原預設
  await p.reload();
  assert.deepEqual((await map(p)).attack, ['KeyX', 'KeyJ']);
  await p.click('#btnTitleSettings');
  await p.click('#keyReset');
  assert.equal(await p.evaluate(() => KeyInput.isDefault()), true);
  assert.deepEqual((await map(p)).attack, ['KeyZ', 'KeyJ']);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#settingsPanel').isVisible(), false);
});

test('損壞或重複的存檔會被修正，不會讓動作失去按鍵', {timeout: 60000}, async t => {
  const {p} = await open(t, false);
  await p.evaluate(() => localStorage.setItem('yuexia-keymap-v1', JSON.stringify({attack: ['KeyZ', 'KeyZ'], skill: ['KeyZ', 'Escape'], magic: [], jump: 5, left: ['KeyQ', 'F5']})));
  await p.reload();
  const m = await map(p).then(() => p.evaluate(() => Object.fromEntries(KEY_ACTIONS.map(a => [a.id, KeyInput.codes(a.id)]))));
  const all = Object.values(m).flat();
  assert.equal(new Set(all).size, all.length, '不應有重複按鍵');
  for (const [id, codes] of Object.entries(m)) assert.ok(codes.length >= 1, id + ' 至少一個按鍵');
  assert.deepEqual(m.left, ['KeyQ']);
  assert.deepEqual(m.attack, ['KeyZ']);
  // 兩個動作搶同一個唯一預設鍵、或存了不存在的鍵碼：整份退回預設，進門不會沒有鍵
  await p.evaluate(() => localStorage.setItem('yuexia-keymap-v1', JSON.stringify({left: ['ArrowUp', ''], door: ['ArrowUp', ''], attack: ['not-a-key-code', 'KeyJ']})));
  await p.reload();
  assert.equal(await p.evaluate(() => KeyInput.isDefault()), true);
  await p.evaluate(() => localStorage.setItem('yuexia-keymap-v1', '{壞掉'));
  await p.reload();
  assert.equal(await p.evaluate(() => KeyInput.isDefault()), true);
});

test('遊戲中齒輪暫停並可改鍵；新鍵生效、舊鍵失效、放開不卡鍵', {timeout: 90000}, async t => {
  const {p} = await open(t, false);
  await enterGame(p);
  await p.evaluate(() => { window.__atk = 0; const o = battleScene.attack; battleScene.attack = function () { window.__atk++; return o.apply(this, arguments); }; });
  // 預設鍵 Z 攻擊
  await p.keyboard.press('KeyZ');
  assert.equal(await p.evaluate(() => window.__atk), 1);
  // 遊戲中右上角齒輪開設定 → 遊戲暫停，按鍵不會驅動遊戲
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await slot(p, 'attack', 0).click(); await p.keyboard.press('KeyG');
  await slot(p, 'left', 0).click(); await p.keyboard.press('KeyQ');
  assert.equal(await p.evaluate(() => window.__atk), 1, '設定中按鍵不應觸發攻擊');
  await p.click('#settingsClose');
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), false);
  await p.keyboard.press('KeyZ');
  assert.equal(await p.evaluate(() => window.__atk), 1, '舊鍵失效');
  await p.keyboard.press('KeyG');
  assert.equal(await p.evaluate(() => window.__atk), 2, '新鍵生效');
  // 移動：Q 向左（舊 ArrowLeft 仍是副鍵之外？ArrowLeft 仍保留），放開後不卡
  await p.keyboard.down('KeyQ');
  assert.equal(await p.evaluate(() => battleScene.moveAxis()), -1);
  await p.keyboard.up('KeyQ');
  assert.equal(await p.evaluate(() => battleScene.moveAxis()), 0);
  // 按住期間開設定再放開，不會卡成持續移動
  await p.keyboard.down('KeyD');
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  await p.keyboard.up('KeyD');
  await p.click('#settingsClose');
  assert.equal(await p.evaluate(() => battleScene.moveAxis()), 0);
  // 在設定中改完提示文字也同步
  assert.match(await p.locator('.hotkey-row').textContent(), /G攻擊/);
});

test('手機版：遊戲中可拖曳每顆觸控鍵、調大小與透明度，位置存檔且不會跑出畫面', {timeout: 120000}, async t => {
  const {p, ctx, browser} = await open(t, true);
  await enterGame(p);
  const before = {atk: await rect(p, '#tAtk'), jump: await rect(p, '#tJump'), mist: await rect(p, '.t-mist')};
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  assert.equal(await p.locator('#setTouch').getAttribute('open') !== null, true);
  await p.click('#layoutEditBtn');
  assert.equal(await p.locator('#layoutBar').isVisible(), true);
  assert.equal(await p.evaluate(() => document.body.classList.contains('layout-editing')), true);
  assert.equal(await p.locator('#settingsPanel').isVisible(), false);
  // 編輯中按技能鍵不會觸發遊戲動作
  const c = {x: before.atk.x + before.atk.w / 2, y: before.atk.y + before.atk.h / 2};
  // 拖曳攻擊鍵往左上
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x - 70, c.y - 40, {steps: 4}); await p.mouse.move(c.x - 140, c.y - 60, {steps: 4}); await p.mouse.up();
  assert.equal(await p.evaluate(() => BattleInput.attack || BattleInput.attackTap), false);
  const moved = await rect(p, '#tAtk');
  assert.ok(Math.abs(moved.x - (before.atk.x - 140)) <= 1.5 && Math.abs(moved.y - (before.atk.y - 60)) <= 1.5, JSON.stringify([before.atk, moved]));
  assert.equal(await p.evaluate(() => document.querySelector('#tAtk').classList.contains('ctl-selected')), true);
  // 其他鍵沒被牽動
  const jumpNow = await rect(p, '#tJump');
  assert.ok(Math.abs(jumpNow.x - before.jump.x) < 1 && Math.abs(jumpNow.y - before.jump.y) < 1);
  // 縮放選取的鍵：中心不動、尺寸變 150%
  await p.locator('#layoutSize').fill('150');
  const big = await rect(p, '#tAtk');
  assert.ok(Math.abs(big.w - moved.w * 1.5) <= 1.5, JSON.stringify([moved, big]));
  assert.ok(Math.abs((big.x + big.w / 2) - (moved.x + moved.w / 2)) <= 1.5);
  // 往畫面外狂拖也會被夾回可視範圍
  const bc = {x: big.x + big.w / 2, y: big.y + big.h / 2};
  await p.mouse.move(bc.x, bc.y); await p.mouse.down(); await p.mouse.move(2000, -500, {steps: 6}); await p.mouse.up();
  const edge = await rect(p, '#tAtk'), vp = p.viewportSize();
  assert.ok(edge.x >= 0 && edge.y >= 0 && edge.x + edge.w <= vp.width && edge.y + edge.h <= vp.height, JSON.stringify(edge));
  // 透明度
  await p.locator('#layoutAlpha').fill('60');
  assert.equal(await p.evaluate(() => document.querySelector('#tAtk').style.getPropertyValue('--ctl-o')), '0.6');
  assert.equal(await p.evaluate(() => document.querySelector('#tJump').style.getPropertyValue('--ctl-o')), '', '其他鍵不受影響');
  // 方向鍵微調
  await p.evaluate(() => document.activeElement.blur());
  const k0 = await rect(p, '#tAtk');
  await p.keyboard.press('ArrowLeft');
  const k1 = await rect(p, '#tAtk');
  assert.ok(Math.abs((k0.x - k1.x) - 4) <= .5, JSON.stringify([k0, k1]));
  await p.click('#layoutDone');
  assert.equal(await p.locator('#layoutBar').isVisible(), false);
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), false);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')));
  assert.ok(saved.btn.atk && saved.btn.atk.s === 1.5 && saved.btn.atk.o === 0.6 && saved.alpha === 1, JSON.stringify(saved));
  // 完成後鍵依然能正常按
  const fin = await rect(p, '#tAtk');
  await p.mouse.move(fin.x + fin.w / 2, fin.y + fin.h / 2); await p.mouse.down();
  assert.equal(await p.evaluate(() => BattleInput.attack), true);
  await p.mouse.up();
  assert.equal(await p.evaluate(() => BattleInput.attack), false);
  // 重新整理後位置保留
  await p.reload(); /* 遊戲中重新整理會直接回到遊戲 */
  await p.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !document.getElementById('scr-game').classList.contains('hidden'));
  const again = await rect(p, '#tAtk');
  assert.ok(Math.abs(again.x - fin.x) <= 1.5 && Math.abs(again.y - fin.y) <= 1.5 && Math.abs(again.w - fin.w) <= 1.5, JSON.stringify([fin, again]));
  // 還原預設位置
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutResetBtn'); await p.click('#settingsClose');
  const back = await rect(p, '#tAtk');
  assert.ok(Math.abs(back.x - before.atk.x) <= 1 && Math.abs(back.y - before.atk.y) <= 1 && Math.abs(back.w - before.atk.w) <= 1, JSON.stringify([before.atk, back]));
  assert.equal(await p.evaluate(() => localStorage.getItem('yuexia-touch-layout-v1') !== null && JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')).joy), null);
});

test('手機版：搖桿位置可搬、浮動／固定兩種模式、放開回到設定的位置', {timeout: 120000}, async t => {
  const {p} = await open(t, true);
  await enterGame(p);
  const home0 = await rect(p, '#joyBase');
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
  const c = {x: home0.x + home0.w / 2, y: home0.y + home0.h / 2};
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 120, c.y - 50, {steps: 6}); await p.mouse.up();
  const home1 = await rect(p, '#joyBase');
  assert.ok(Math.abs(home1.x - (home0.x + 120)) <= 2 && Math.abs(home1.y - (home0.y - 50)) <= 2, JSON.stringify([home0, home1]));
  // 搖桿感應區跟著搬，仍涵蓋底座且不超出畫面
  const zone = await rect(p, '#joyZone'), vp = p.viewportSize();
  assert.ok(zone.x <= home1.x && zone.x + zone.w >= home1.x + home1.w && zone.y <= home1.y && zone.y + zone.h >= home1.y + home1.h, JSON.stringify([zone, home1]));
  assert.ok(zone.x >= -1 && zone.y >= 0 && zone.x + zone.w <= vp.width + 1 && zone.y + zone.h <= vp.height + 1, JSON.stringify([zone, vp]));
  await p.click('#layoutDone');
  const hc = {x: home1.x + home1.w / 2, y: home1.y + home1.h / 2};
  // 浮動：在感應區內另一處按下，底座移到手指，放開後回到設定位置
  await p.evaluate(() => TouchLayout.setJoyMode('float'));
  const tap = {x: Math.min(hc.x + 40, zone.x + zone.w - 90), y: hc.y};
  await p.mouse.move(tap.x, tap.y); await p.mouse.down(); await p.mouse.move(tap.x + 40, tap.y, {steps: 3});
  assert.ok(await p.evaluate(() => BattleInput.axisX) > 0.3);
  const during = await rect(p, '#joyBase');
  assert.ok(Math.abs(during.x + during.w / 2 - tap.x) <= 3, '浮動底座以落點為中心');
  await p.mouse.up();
  const rel = await rect(p, '#joyBase');
  assert.ok(Math.abs(rel.x - home1.x) <= 2 && Math.abs(rel.y - home1.y) <= 2, '放開後回到設定位置 ' + JSON.stringify([home1, rel]));
  assert.equal(await p.evaluate(() => BattleInput.axisX), 0);
  // 固定：遠離底座按下無效；在底座上推有效，底座不動
  await p.evaluate(() => TouchLayout.setJoyMode('fixed'));
  await p.mouse.move(hc.x + 110, hc.y); await p.mouse.down(); await p.mouse.move(hc.x + 150, hc.y, {steps: 3});
  assert.equal(await p.evaluate(() => BattleInput.axisX), 0);
  await p.mouse.up();
  await p.mouse.move(hc.x, hc.y); await p.mouse.down(); await p.mouse.move(hc.x + 45, hc.y, {steps: 3});
  assert.ok(await p.evaluate(() => BattleInput.axisX) > 0.3);
  const fixed = await rect(p, '#joyBase');
  assert.ok(Math.abs(fixed.x - home1.x) <= 1 && Math.abs(fixed.y - home1.y) <= 1);
  await p.mouse.up();
  assert.equal(await p.evaluate(() => BattleInput.axisX), 0);
  // 設定頁的模式選項會存下來
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  await p.locator('input[name="joyMode"][value="float"]').check();
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-touch-layout-v1')).joyMode), 'float');
});

test('手機版：主選單齒輪就能進入調整，完成後回主選單並保留位置', {timeout: 90000}, async t => {
  const {p} = await open(t, true);
  await p.click('#btnTitleSettings');
  assert.equal(await p.evaluate(() => document.querySelector('#setTouch').open), true);
  await p.evaluate(() => { S.job = 'appraiser'; });
  await p.click('#layoutEditBtn');
  assert.equal(await p.locator('#scr-game').isVisible(), true);
  assert.deepEqual(await p.evaluate(() => ['tDash', 'tMagic'].map(id => document.querySelector('#' + id + ' .skill-ico').dataset.icon)),
    ['appraiser-skill', 'appraiser-magic'], '還沒進城堡也顯示目前職業的圖示');
  assert.equal(await p.locator('#tAtk').isVisible(), true);
  assert.equal(await p.locator('#layoutBar').isVisible(), true);
  const a = await rect(p, '#tAtk'), c = {x: a.x + a.w / 2, y: a.y + a.h / 2};
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x - 100, c.y, {steps: 5}); await p.mouse.up();
  const b = await rect(p, '#tAtk');
  assert.ok(Math.abs(b.x - (a.x - 100)) <= 2, JSON.stringify([a, b]));
  await p.click('#layoutDone');
  assert.equal(await p.locator('#scr-title').isVisible(), true);
  assert.equal(await p.locator('#scr-game').isVisible(), false);
  assert.equal(await p.evaluate(() => document.body.classList.contains('layout-editing')), false);
  await p.reload();
  /* 存的是相對遊戲區的圓心比例：攻擊鍵被往左拖了 100px，圓心比例對得上 */
  const saved = await p.evaluate(() => TouchLayout.data.btn.atk);
  const vp = p.viewportSize();
  assert.ok(Math.abs(saved.x * vp.width - (b.x + b.w / 2)) <= 2 && Math.abs(saved.y * vp.height - (b.y + b.h / 2)) <= 2, JSON.stringify([saved, b]));
});

test('電腦版沒有觸控鍵：設定裡的觸控版面按鈕停用', {timeout: 60000}, async t => {
  const {p} = await open(t, false);
  await p.click('#btnTitleSettings');
  assert.equal(await p.locator('#layoutEditBtn').isDisabled(), true);
});

test('設定開著時按住的鍵、長按攻擊與 Ctrl 組合鍵不會漏進遊戲', {timeout: 90000}, async t => {
  const {p} = await open(t, false);
  await enterGame(p);
  await p.evaluate(() => { window.__atk = 0; const o = battleScene.attack; battleScene.attack = function () { window.__atk++; return o.apply(this, arguments); }; });
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  await p.keyboard.down('KeyD');          // 設定中按下，關閉後不應變成持續移動
  await p.click('#settingsClose');
  assert.equal(await p.evaluate(() => KeyInput.isDown('right')), false);
  await p.keyboard.up('KeyD');
  await p.keyboard.down('Control'); await p.keyboard.down('KeyD');
  assert.equal(await p.evaluate(() => KeyInput.isDown('right')), false, 'Ctrl+D 不算移動');
  await p.keyboard.up('KeyD'); await p.keyboard.up('Control');
  // 長按攻擊鍵（系統自動重複）只出一次招
  await p.keyboard.down('KeyZ'); await p.keyboard.down('KeyZ'); await p.keyboard.down('KeyZ');
  assert.equal(await p.evaluate(() => window.__atk), 1);
  await p.keyboard.up('KeyZ');
  // 進門提示跟著鍵位
  await p.evaluate(() => { KeyInput.set('door', 0, 'KeyE'); });
  assert.equal(await p.evaluate(() => KeyInput.first('door')), 'E');
});

test('設定卡片內 Tab 不會跑到背後；手機放大搖桿時搖桿頭位移與感應半徑一致；編輯時按鍵不會被夾到工具列下', {timeout: 120000}, async t => {
  const {p} = await open(t, true);
  await enterGame(p);
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press(i % 2 ? 'Tab' : 'Shift+Tab');
    assert.equal(await p.evaluate(() => !!document.activeElement.closest('#settingsPanel')), true, '第 ' + i + ' 次 Tab 焦點離開設定');
  }
  await p.click('#layoutEditBtn');
  // 搖桿放大到 160% 後推到底，搖桿頭畫面位移 = 輸入半徑
  await p.evaluate(() => TouchLayout.setScale('joy', 1.6));
  await p.click('#layoutDone');
  const base = await rect(p, '#joyBase'), c = {x: base.x + base.w / 2, y: base.y + base.h / 2};
  await p.evaluate(() => TouchLayout.setJoyMode('fixed'));
  await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x + 200, c.y, {steps: 4});
  const knob = await rect(p, '#joyKnob');
  const shift = knob.x + knob.w / 2 - c.x;
  assert.ok(shift > 0 && shift <= base.w / 2 + 1, '搖桿頭不超出底座 ' + shift + ' / ' + base.w / 2);
  assert.ok(Math.abs(shift - Math.max(34, Math.min(52, 132 / 2)) * 1.6) <= Math.max(34, Math.min(52, 66)) * 1.6 * 0.3 + 6, '位移約等於縮放後半徑 ' + shift);
  await p.mouse.up();
  // 把攻擊鍵拖到最上方中間：不會被夾到工具列底下
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
  const a = await rect(p, '#tAtk');
  await p.mouse.move(a.x + a.w / 2, a.y + a.h / 2); await p.mouse.down(); await p.mouse.move(420, 0, {steps: 8}); await p.mouse.up();
  const top = await rect(p, '#tAtk'), bar = await rect(p, '#layoutBar');
  assert.ok(top.y >= bar.y + bar.h, JSON.stringify([top, bar]));
});

test('手機版：搖桿縮放以中心為準；縮放後重拖不瞬移；浮動模式底座與觸點重合；離開編輯器回到存檔位置', {timeout: 120000}, async t => {
  const {p} = await open(t, true);
  await enterGame(p);
  const center = async () => { const r = await rect(p, '#joyBase'); return {x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w}; };
  await p.evaluate(() => TouchLayout.move('joy', 220, 250)); // 離邊緣夠遠，放大不會被夾制
  const c0 = await center();
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
  await p.evaluate(() => { LayoutEditor.select('joy'); });
  await p.locator('#layoutSize').fill('160');
  const c1 = await center();
  assert.ok(Math.abs(c1.w - c0.w * 1.6) <= 2);
  assert.ok(Math.abs(c1.x - c0.x) <= 1.5 && Math.abs(c1.y - c0.y) <= 1.5, '放大中心不偏移 ' + JSON.stringify([c0, c1]));
  // 縮放後再拖曳：位移量與滑鼠一致
  await p.mouse.move(c1.x, c1.y); await p.mouse.down(); await p.mouse.move(c1.x + 40, c1.y - 20, {steps: 4}); await p.mouse.up();
  const c2 = await center();
  assert.ok(Math.abs(c2.x - (c1.x + 40)) <= 2 && Math.abs(c2.y - (c1.y - 20)) <= 2, '重拖不瞬移 ' + JSON.stringify([c1, c2]));
  await p.click('#layoutDone');
  // 浮動模式：底座中心 = 手指落點
  await p.evaluate(() => TouchLayout.setJoyMode('float'));
  const z = await rect(p, '#joyZone'), tap = {x: z.x + z.w / 2, y: z.y + z.h / 2 + 20};
  await p.mouse.move(tap.x, tap.y); await p.mouse.down();
  const during = await center();
  assert.ok(Math.abs(during.x - tap.x) <= 3 && Math.abs(during.y - tap.y) <= 3, '浮動底座與觸點重合 ' + JSON.stringify([tap, during]));
  await p.mouse.up();
  const rel = await center();
  assert.ok(Math.abs(rel.x - c2.x) <= 2 && Math.abs(rel.y - c2.y) <= 2);
  // 進出編輯器不改位置（頂端按鍵被工具列暫時推開後會回原位）
  await p.evaluate(() => TouchLayout.move('jump', 0, -2000));
  const jumpSaved = await rect(p, '#tJump');
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn'); await p.click('#layoutDone');
  const jumpAfter = await rect(p, '#tJump');
  assert.ok(Math.abs(jumpAfter.y - jumpSaved.y) <= 1, JSON.stringify([jumpSaved, jumpAfter]));
});

test('清除主鍵後重新整理，副鍵留在原格；設定中的整體透明度與還原按鈕即時連動', {timeout: 90000}, async t => {
  const {p} = await open(t, true);
  await p.evaluate(() => { KeyInput.clearSlot('attack', 0); });
  await p.reload();
  assert.deepEqual((await map(p)).attack, ['', 'KeyJ']);
  assert.deepEqual(await p.evaluate(() => KeyInput.codes('attack')), ['KeyJ']);
  await p.click('#btnTitleSettings');
  assert.equal(await p.locator('#layoutResetBtn').isDisabled(), true);
  await p.locator('input[name="joyMode"][value="fixed"]').check();
  assert.equal(await p.locator('#layoutResetBtn').isDisabled(), false);
  await p.locator('#setAlpha').fill('50');
  /* 整體透明度不再套在父層 .touch 的 opacity，而是變數，由每顆鍵自己乘上去 */
  assert.equal(await p.evaluate(() => document.querySelector('.touch').style.getPropertyValue('--all-o')), '0.5');
  assert.equal(await p.evaluate(() => document.querySelector('.touch').style.opacity), '');
  await p.click('#layoutResetBtn');
  assert.equal(await p.evaluate(() => document.querySelector('.touch').style.getPropertyValue('--all-o')), '');
  assert.equal(await p.locator('#layoutResetBtn').isDisabled(), true);
});

test('設定中按住的鍵關閉後靠系統自動重複也不會自己動起來', {timeout: 90000}, async t => {
  const {p} = await open(t, false);
  await enterGame(p);
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings');
  await p.keyboard.down('KeyD');
  await p.click('#settingsClose');
  await p.keyboard.down('KeyD'); // 同鍵再次 keydown（repeat:true）
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyD', key: 'd', repeat: true})));
  assert.equal(await p.evaluate(() => KeyInput.isDown('right')), false);
  await p.keyboard.up('KeyD');
  await p.keyboard.press('KeyD');
  await p.keyboard.down('KeyD');
  assert.equal(await p.evaluate(() => KeyInput.isDown('right')), true, '重新按下才算');
  await p.keyboard.up('KeyD');
});

test('場景載入期間開設定或切去地圖：載入完成後維持暫停，關閉後會恢復', {timeout: 120000}, async t => {
  const {p} = await open(t, false);
  await p.evaluate(async () => {
    await showSelect(); pickJob('mechanic'); S.tutorialDone = true; FOES.off = true;
    startGame(); openSettings(); // 場景還在載入
  });
  await p.waitForFunction(() => battleScene?.hero?.body && phaserGame.scene.isPaused('Explore'), null, {timeout: 30000});
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await p.click('#settingsClose');
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), false);
  // 場景運行中切去地圖再回來
  await p.evaluate(() => { showMap(); });
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), true);
  await p.evaluate(() => { closeTools(); });
  assert.equal(await p.evaluate(() => phaserGame.scene.isPaused('Explore')), false);
});

test('只調整透明度不會改掉按鍵位置（編輯工具列暫時推開的位置不寫回存檔）', {timeout: 90000}, async t => {
  const {p} = await open(t, true);
  await enterGame(p);
  await p.evaluate(() => { TouchLayout.move('jump', 0, -2000); TouchLayout.save(); });
  const saved = await p.evaluate(() => TouchLayout.data.btn.jump.y);
  await p.click('#btnMenu'); await p.click('#menuSystem'); await p.click('#menuSettings'); await p.click('#layoutEditBtn');
  await p.evaluate(() => LayoutEditor.select('jump'));
  await p.locator('#layoutAlpha').fill('50');
  await p.click('#layoutDone');
  const after = await p.evaluate(() => ({y: TouchLayout.data.btn.jump.y, o: TouchLayout.data.btn.jump.o}));
  assert.equal(after.y, saved);
  assert.equal(after.o, 0.5);
});
