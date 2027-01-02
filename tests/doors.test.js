require('./helpers/corridor.cjs'); /* 這支測舊長廊的門（缺分區程式時的退路） */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function enterCastle(t, mobile = false) {
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({
    serviceWorkers: 'block', hasTouch: mobile, isMobile: mobile,
    viewport: mobile ? {width: 844, height: 390} : {width: 1280, height: 720},
  });
  const errors = [];
  const dialogs = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); return dialog.dismiss(); });
  t.after(() => {
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  await page.goto('http://localhost/');
  await page.locator('#btnNew').click();
  await page.evaluate(() => { FOES.off = true; Intro.due = () => false; }); /* 開場三鏡頭另由 scene-v82 測 */
  await page.locator('[onclick="startGame()"]').click();
  await page.waitForFunction(() => battleScene?.hero?.body.blocked.down && !document.body.classList.contains('game-booting'));
  await page.evaluate(() => battleScene.hallLate()); /* 新手要走出第一步才抓主題門；這裡直接抓完 */
  return page;
}

/* v79 進門鈕改成角色頭上的符號：回傳種類（沒有符號是 null） */
const mark = p => p.evaluate(() => battleScene.heroMark.im.visible ? battleScene.heroMark.kind : null);
const waitMark = (p, kind) => p.waitForFunction(k => (battleScene.heroMark.im.visible ? battleScene.heroMark.kind : null) === k, kind);
const snap = p => p.evaluate(() => battleScene.doorSprites.map(d => ({
  id: d.id, texture: d.dm.texture.key, label: d.label.text, color: d.label.style.color,
  sub: d.sub.text, glow: !!d.glow, halo: !!d.halo, state: d.state,
})));
const place = (p, x) => p.evaluate(x => {
  battleScene.hero.setPosition(x, GROUND_Y).setVelocity(0, 0);
  battleScene.syncHeroBody();
}, x);

test('844×390：從城門一路走過第一間房，練習中仍能觸控進信使大廳', {timeout: 90000}, async t => {
  const p = await enterCastle(t, true);
  assert.equal(await mark(p), null);
  await p.evaluate(() => { delete QUEST_ROOMS['pro-02']; }); /* 關卡資料載不到：上推門要說明原因，不可以沒反應 */
  assert.ok(await p.evaluate(() => battleScene.hero.x < 350));
  await p.locator('#btnMenu').tap(); await p.evaluate(() => { FOES.off = false; battleScene.syncFoes(); }); await p.locator('#menuResume').tap();
  assert.ok(await p.evaluate(() => battleScene.practicing));

  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{x, y, id: 1}],
  });
  await touch('touchStart', 145, 270);
  await touch('touchMove', 220, 270);
  await p.waitForFunction(() => battleScene.hero.x >= 1120);
  await touch('touchEnd');
  await p.waitForFunction(() => battleScene.nearDoor?.id === 'pro-02');
  await waitMark(p, 'new');
  assert.equal(await p.locator('#doorEntry').count(), 0, '畫面中間不再有大按鈕');
  if(process.env.V47_SHOTS)await p.screenshot({path: path.join(process.env.V47_SHOTS, 'mobile-door-844x390.png')});
  const pushUp = async () => { await touch('touchStart', 145, 270); await touch('touchMove', 145, 215); await touch('touchEnd'); };
  await pushUp();
  const panel = p.locator('#roomPanel');
  await panel.waitFor();
  assert.deepEqual(await p.evaluate(() => [roomPanelId, S.lit, S.tutorialDone]), ['pro-02', [], false]);
  assert.match(await p.locator('#roomNote').textContent(), /沒有載入完整/);
  await p.locator('#roomBack').tap();
  await panel.waitFor({ state: 'hidden' });

  await p.evaluate(() => { grantAbility('bat','test'); S.transformMode='manual'; transform('蝙蝠'); });
  await waitMark(p, null);
  await p.evaluate(() => tryEnterDoor());
  assert.equal(await panel.isVisible(), false);
  assert.equal(await p.locator('#tutorialMsg').textContent(), '變回人形才能進門');
  await p.evaluate(() => battleScene.revertForm('toggle'));
  await waitMark(p, 'new');
  await pushUp();
  await panel.waitFor(); await p.locator('#roomBack').tap(); await panel.waitFor({ state: 'hidden' });
  /* 打贏守衛才點亮，走同一支發獎程式 */
  assert.match(await p.evaluate(() => awardRoom(ROOMS.find(r => r.id === 'pro-02')).message), /信使大廳點亮.*翠金學者袍.*碎片 \+1.*下一站：城門/);
  assert.deepEqual(await p.evaluate(() => [S.lit, S.moonShards, S.tutorialDone]), [['pro-02'], 1, false]);

  await p.getByRole('button', {name: '略過練習'}).tap();
  assert.deepEqual(await p.evaluate(() => [
    S.tutorialDone, S.lit, battleScene.mobs.getChildren().filter(m => m.body.enable).map(m => m.getData('home')),
  ]), [true, ['pro-02'], [950, 1450, 1950, 2450, 2800]]);
});

test('近門遲滯、搖桿斜向不誤觸、推薦與 Boss 5/5 都同步', {timeout: 90000}, async t => {
  const p = await enterCastle(t, true);
  await p.evaluate(() => { window.went = []; window.startQuest = id => went.push(id); }); /* 只看有沒有進對門，不真的換房 */
  const countTweens = () => p.evaluate(() => battleScene.tweens.getTweens().length);
  let doors = await snap(p);
  assert.ok(doors[0].glow && doors[0].sub === '★ 推薦下一站・探索關卡');
  assert.deepEqual(doors.slice(0,5).map(d => [d.state, d.texture]), ['gate', 'hall', 'map', 'sort', 'reply'].map(k => ['open', 'door-' + k]));
  assert.equal(doors[5].state, 'locked');
  await place(p, 600);
  await p.waitForFunction(() => battleScene.hero.x === 600);
  assert.equal(await mark(p), null);
  await place(p, 610);
  await waitMark(p, 'new');
  await place(p, 585);
  await p.waitForFunction(() => battleScene.hero.x === 585 && battleScene.nearDoor?.id === 'pro-01');
  assert.equal(await mark(p), 'new');
  await place(p, 584);
  await waitMark(p, null);

  const gesture = (p, type, x, y) => p.dispatchEvent('#joyZone', type, {
    pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true,
  });
  await gesture(p, 'pointerdown', 150, 270);
  await gesture(p, 'pointermove', 150, 218); // 有上推但當下沒有房門
  await place(p, 700);
  await waitMark(p, 'new');
  await gesture(p, 'pointermove', 185, 231); // 在門口斜推，方向比例仍不足
  await p.waitForTimeout(120);
  assert.deepEqual(await p.evaluate(() => went), []);
  await gesture(p, 'pointermove', 150, 218);
  await p.waitForFunction(() => went.length);
  assert.deepEqual(await p.evaluate(() => went), ['pro-01']);
  await gesture(p, 'pointerup', 150, 218);

  const light = id => p.evaluate(id => { awardRoom(ROOMS.find(r => r.id === id)); }, id);
  await light('pro-01');
  doors = await snap(p);
  assert.deepEqual([doors[0].texture, doors[0].color, doors[0].halo], ['door-gate-on', '#f6d98a', true]);
  assert.deepEqual([doors[0].label, doors[0].sub], ['城門', '✓ 已點亮']);
  assert.deepEqual([doors[1].texture, doors[1].sub, doors[1].glow], ['door-hall', '★ 推薦下一站・探索關卡', true]);
  const tweens = await countTweens();
  await p.keyboard.press('ArrowUp');
  await p.locator('#roomPanel').waitFor(); /* 點亮過的門：可以走進去看看，也可以返回 */
  await p.locator('#roomBack').click();
  assert.equal(await countTweens(), tweens);

  /* 點亮過的門換成暗底符號；還沒開放的門是鎖頭，上推搖桿會說明原因 */
  await waitMark(p, 'seen');
  await place(p, 3150);
  await waitMark(p, 'shut');
  await gesture(p, 'pointerdown', 150, 270);
  await gesture(p, 'pointermove', 150, 218);
  await p.waitForFunction(() => /🔒/.test($('tutorialMsg').textContent), null, { timeout: 5000 });
  await gesture(p, 'pointerup', 150, 218);

  await p.evaluate(() => showMap());
  assert.match(await p.locator('.room.recommended').textContent(), /信使大廳.*★ 推薦下一站/);
  assert.match(await p.locator('#bossMapStatus').textContent(), /等 4 間/);
  assert.equal(await p.locator('#bossTab').isDisabled(), true);
  for (const id of ['pro-05', 'pro-04', 'pro-03', 'pro-02']) {
    await p.locator(`#map button[onclick="openRoom('${id}')"]`).click();
    assert.equal(await p.evaluate(() => went.at(-1)), id);
    await light(id);
    await p.evaluate(() => showMap());
    assert.equal(await p.locator('#bossTab').isEnabled(), id === 'pro-02');
  }
  doors = await snap(p);
  assert.ok(doors.slice(0,5).every(d => d.halo && d.state === 'lit' && d.texture.endsWith('-on') && d.sub === '✓ 已點亮'));
  assert.deepEqual([doors[5].texture, doors[5].sub, doors[5].glow], ['door-lit', '封印戰', true]);
  await p.getByRole('button', {name: 'Boss', exact: true}).click();
  await p.waitForFunction(() => bossArenaOn && $('scr-game').classList.contains('boss-mode'));
});
