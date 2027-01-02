/* v94 倒下：受傷姿勢後仰 → 落地換躺平的圖、手上的武器放在手邊；四條復活路徑回到站姿；圖沒載到照舊轉倒。
   設 SHOTS=資料夾 會存手機、平板、電腦三種畫面的倒下截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const ROSTER = ['builder', 'mechanic', 'appraiser'].flatMap(job => ['男版', '女版'].map(gender => [job, gender]));

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, block = () => false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return !block(url.pathname) && fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return page;
}
/* castle＝false 走長廊（大地圖的備援）：沒有存檔點，倒下走「一般」那條 */
async function start(page, job = 'builder', gender = '男版', { castle = true, art = true } = {}) {
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(async ([job, gender, castle]) => {
    if (battleScene) backToTitle();
    window.lastHero = battleScene?.hero;
    TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = castle; FOES.off = true;
    await showSelect(); S.tutorialDone = true; pickJob(job); pickGender(gender); startGame();
  }, [job, gender, castle]);
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero && battleScene.hero.body.blocked.down && battleScene.kbReady && !enteringExplore, null, { timeout: 30000 });
  if (art) await page.waitForFunction(() => battleScene.textures.exists(battleScene.cfg.sheet + '-down'), null, { timeout: 30000 });
}
const quest = async (page, id, key) => {
  await page.evaluate(i => startQuest(i), id);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down, key, { timeout: 30000 });
};
const die = (page, face = 1) => page.evaluate(face => {
  const s = battleScene; for (const m of s.mobs?.getChildren() || []) m.destroy();
  s.face = face; s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(99999, s.hero.x + face * 40);
  if (!s.dead) throw new Error('沒有倒下');
}, face);
/* 按住起身，量完再放行 */
const holdRise = page => page.evaluate(() => {
  window.__fall ||= SaveLamp.fall; window.__rise = null;
  SaveLamp.fall = (s, quick, done) => { window.__rise = done; };
});
const rise = page => page.evaluate(() => { SaveLamp.fall = window.__fall; window.__rise(); });
const lying = page => page.waitForFunction(() => battleScene.downed?.lying, null, { timeout: 8000 });
const look = page => page.evaluate(() => {
  const s = battleScene, v = s.heroVisual, h = s.hero, d = s.downed;
  const arm = s.children.list.find(o => o.texture?.key === 'down-arm');
  const src = v.texture.getSourceImage();
  return {
    key: v.texture.key, want: s.cfg.sheet + '-down', flip: v.flipX, rotation: v.rotation, alpha: v.alpha, form: s.form,
    bottom: v.y + (1 - v.originY) * v.displayHeight, floor: h.body.bottom, ground: GROUND_Y, x: v.x, heroX: h.x,
    left: v.x - v.displayWidth / 2, right: v.x + v.displayWidth / 2, width: v.displayWidth,
    stand: FORM_BODY['人'].display, weapon: s.heroWeapon.visible, orb: s.dress.orb.visible || s.dress.core.visible, aura: !!s.knowledgeAura?.visible,
    arm: arm && { x: arm.x, bottom: arm.y, flip: arm.flipX, w: arm.displayWidth, scale: arm.scaleX }, weaponKey: s.weaponKey, src: [src.width, src.height], lying: !!d?.lying
  };
});
/* 復活後：站姿、沒有地上的武器、沒有殘影和染色 */
async function standing(page) {
  await page.waitForFunction(() => battleScene && !battleScene.dead && !battleScene.downed && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const s = battleScene, v = s.heroVisual;
    return {
      down: v.texture.key.endsWith('-down'), rotation: Math.abs(v.rotation) < .05, lean: Math.abs(s.heroLean) < .05, alpha: v.alpha, tinted: v.isTinted && v.tintTopLeft !== s.quest?.roomLight?.tint, /* 光影替人上的光不算殘留 */
      arms: s.children.list.filter(o => o.texture?.key === 'down-arm').length, armTexture: s.textures.exists('down-arm'),
      dark: document.body.classList.contains('hero-fallen') || !!s.fallFx || s.children.list.some(o => o.name === 'fall-veil'), depth: v.depth,
      shadow: s.heroShadow.y, gravity: s.hero.body.allowGravity, form: s.form, weapon: s.heroWeapon.visible, upright: v.y - v.displayOriginY * v.scaleY < s.hero.body.bottom - 110
    };
  });
  assert.deepEqual(r, { down: false, rotation: true, lean: true, alpha: 1, tinted: false, dark: false, depth: 10, arms: 0, armTexture: false, shadow: 476, gravity: true, form: '人', weapon: true, upright: true });
}

test('六位都換到倒地圖：貼地、左右翻面正確、武器放在手邊地上、身上的東西收起來', { timeout: 300000 }, async t => {
  const page = await open(t);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    await quest(page, 'pro-02', 'hall-1');
    for (const face of [1, -1]) {
      await holdRise(page);
      await die(page, face);
      const first = await look(page);
      assert.equal(first.lying, false, '先往後仰，不是一倒下就躺平');
      assert.match(first.key, /-hurt-sheet$/);
      await lying(page); await page.waitForTimeout(150);
      const fall = await page.evaluate(() => { const s = battleScene, b = document.querySelector('#treasureFall b'); return { body: document.body.classList.contains('hero-fallen'), veil: s.fallFx?.veil.depth, hero: s.heroVisual.depth, title: b?.textContent, size: b && parseFloat(getComputedStyle(b).fontSize) }; });
      assert.ok(fall.body && fall.hero > fall.veil && fall.veil > 49, '四周暗下來，人在暗幕上面 ' + JSON.stringify(fall));
      assert.ok(fall.title === '還有人在等回信' && fall.size >= 25, '標題看得清楚 ' + JSON.stringify(fall));
      const r = await look(page), who = `${job} ${gender} face=${face}`;
      assert.equal(r.key, r.want, who);
      assert.ok(Math.abs(r.bottom - r.ground) <= 3, `${who} 底部 ${r.bottom} 要貼地 ${r.ground}`);
      assert.equal(r.flip, face < 0, who + ' 翻面');
      assert.equal(r.rotation, 0, who);
      assert.equal(r.alpha, 1, who + ' 受傷閃爍不能留著');
      assert.ok(r.width > r.stand * .9 && r.width < r.stand * 1.3, `${who} 躺下長度 ${r.width} 跟站高 ${r.stand} 對得上`);
      assert.deepEqual([r.weapon, r.orb, r.aura], [false, false, false], who + ' 沒有飄在半空的東西');
      assert.ok(r.arm, who + ' 地上有武器');
      assert.ok(r.arm.bottom - r.floor >= 0 && r.arm.bottom - r.floor <= 14, `${who} 武器在地上 ${r.arm.bottom - r.floor}`);
      assert.equal(r.arm.flip, face < 0, who);
      assert.ok(Math.abs(r.arm.x - r.x) < 50, who + ' 武器在手邊');
      assert.equal(r.arm.scale, .5);
      await rise(page); await standing(page);
    }
  }
});

test('空中倒下先落地；起身時間到了人還在半空也等落地；高台上躺在高台上；掉進缺口放回站穩的地方', { timeout: 150000 }, async t => {
  const page = await open(t);
  await start(page, 'builder', '男版', { castle: false });
  await page.evaluate(() => { const s = battleScene; s.hero.setPosition(600, GROUND_Y - 260); s.syncHeroBody(); });
  await die(page);
  await lying(page);
  let r = await look(page);
  assert.ok(Math.abs(r.floor - r.ground) <= 3 && Math.abs(r.bottom - r.ground) <= 3, '落到地面才躺 ' + r.bottom);
  await standing(page);

  /* 起身的時刻早到（按鍵跳過或減少動態）：人還在半空，要先落地躺過才起來 */
  const order = await page.evaluate(() => new Promise(done => {
    const s = battleScene; s.hero.setPosition(600, GROUND_Y - 300); s.syncHeroBody();
    s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(99999, s.hero.x + 40);
    const seen = { early: null };
    HeroDown.whenLying(s, () => done({ lying: !!s.downed?.lying, floor: s.hero.body.bottom, ground: GROUND_Y, held: s.time.now - s.downed.lyAt, early: seen.early }));
    seen.early = !!s.downed.lying;
  }));
  assert.equal(order.early, false);
  assert.ok(order.lying && Math.abs(order.floor - order.ground) <= 3 && order.held >= 300, JSON.stringify(order));
  await standing(page);

  const pf = await page.evaluate(() => { const p = DEMO.platform, s = battleScene; s.hero.setPosition(p.x2 - 20, p.top - 4); s.syncHeroBody(); s.hero.setVelocity(0, 0); return p; });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down);
  await holdRise(page); await die(page, 1); await lying(page);
  r = await look(page);
  assert.ok(Math.abs(r.bottom - pf.top) <= 3, `高台上貼著台面 ${r.bottom} / ${pf.top}`);
  if (pf.x2 - pf.x1 >= r.width) assert.ok(r.left >= pf.x1 - 9 && r.right <= pf.x2 + 9, `不懸出高台 ${r.left}~${r.right} / ${pf.x1}~${pf.x2}`);
  await rise(page); await standing(page);

  await page.evaluate(() => { const s = battleScene; s.hero.setPosition(560, GROUND_Y); s.syncHeroBody(); });
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.floorSpot?.x === 560);
  await holdRise(page);
  await page.evaluate(() => { const s = battleScene; s.hero.setPosition((DEMO.bridgeGap[0] + DEMO.bridgeGap[1]) / 2, GROUND_Y - 30); s.syncHeroBody(); });
  await die(page); await lying(page);
  r = await look(page);
  assert.ok(Math.abs(r.bottom - r.ground) <= 3 && r.heroX === 560, '掉進缺口：躺回最後站穩的地方 ' + JSON.stringify([r.bottom, r.heroX]));
  await rise(page); await standing(page);
});

test('四條復活路徑都回到站姿：一般、Boss 原地復活、城區、回存檔點；變身中倒下先回人形', { timeout: 240000 }, async t => {
  const page = await open(t);
  /* 一般（長廊，沒有存檔點） */
  await start(page, 'mechanic', '女版', { castle: false });
  await die(page); await lying(page); await standing(page);
  assert.ok(await page.evaluate(() => Math.abs(battleScene.hero.x - 120) < 2), '在城門口重生');
  /* Boss 原地復活 */
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); save(); startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body?.blocked.down && battleScene.kbReady, null, { timeout: 60000 });
  await page.waitForFunction(() => battleScene.textures.exists(battleScene.cfg.sheet + '-down'), null, { timeout: 30000 });
  await page.evaluate(() => { battleScene.bossFight.phase = 'break'; });
  await die(page); await lying(page);
  let r = await look(page);
  assert.equal(r.key, r.want);
  await standing(page);
  assert.equal(await page.evaluate(() => battleScene.mode), 'boss');
  /* 城區（沒有存檔點）＋變身中倒下 */
  await start(page, 'builder', '女版');
  await quest(page, 'pro-02', 'hall-1');
  await page.evaluate(() => { grantAbility('wolf', 'test'); const s = battleScene; Castle.world().savepoint = undefined; s.mana = 100; s.transformCdUntil = 0; s.transformCdUntilByForm = {}; s.transform('狼'); });
  await page.waitForFunction(() => battleScene.form === '狼', null, { timeout: 20000 });
  await holdRise(page); await die(page); await lying(page);
  r = await look(page);
  assert.deepEqual([r.form, r.key], ['人', r.want]);
  await rise(page); await standing(page);
  /* 回存檔點 */
  await page.evaluate(() => { Zones.enter('hall-5', '', { startX: 150 }); });
  await page.waitForFunction(() => Castle.world().savepoint?.room === 'hall-5' && battleScene?.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Zones.enter('hall-3', '', { startX: 140 }); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-3' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await die(page); await lying(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-5' && !battleScene.dead, null, { timeout: 30000 });
  await standing(page);
});

test('倒地圖沒載到：照舊整張轉倒，不當機，照樣復活', { timeout: 90000 }, async t => {
  const page = await open(t, { block: p => /-down\.webp$/.test(p) });
  await start(page, 'appraiser', '男版', { art: false });
  await quest(page, 'pro-02', 'hall-1');
  await holdRise(page); await die(page);
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ downed: !!battleScene.downed, key: battleScene.heroVisual.texture.key, lean: battleScene.heroLean }));
  assert.equal(r.downed, false);
  assert.ok(!r.key.endsWith('-down') && r.lean > 1.3, JSON.stringify(r));
  await rise(page);
  await page.waitForFunction(() => !battleScene.dead && Math.abs(battleScene.heroVisual.rotation) < .05 && battleScene.hero.body.blocked.down, null, { timeout: 30000 });
});

test('手機、平板、電腦：倒下畫面', { timeout: 150000 }, async t => {
  for (const [name, viewport, touch, job, gender] of [['phone', { width: 844, height: 390 }, true, 'builder', '男版'], ['ipad', { width: 1180, height: 820 }, true, 'mechanic', '女版'], ['desktop', { width: 1280, height: 720 }, false, 'appraiser', '女版']]) {
    const page = await open(t, { viewport, touch });
    await start(page, job, gender);
    await quest(page, 'pro-02', 'hall-1');
    await holdRise(page); await die(page); await lying(page);
    await page.waitForTimeout(700);
    const r = await look(page);
    assert.equal(r.key, r.want);
    /* 使用者 2027-01-02「有點花」：倒下時只留人和一句標語；字是單色，沒有漸層、框線、光暈 */
    const quiet = () => page.evaluate(() => [...document.querySelector('#scr-game').children].filter(e => !['phaser-wrap', 'treasureFall'].includes(e.id) && e.getClientRects().length && +getComputedStyle(e).opacity > .01).map(e => e.id || e.className));
    for (let i = 0; i < 40 && (await quiet()).length; i++) await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); /* 淡出是樣式表的動畫，快轉時不會跟著變快：等它淡完 */
    assert.deepEqual(await quiet(), [], name + ' 倒下時還有別的介面');
    assert.deepEqual(await page.evaluate(() => { const el = document.querySelector('#treasureFall'), b = getComputedStyle(el.querySelector('b')), box = getComputedStyle(el), r = el.getBoundingClientRect();
      return [b.backgroundImage, b.textShadow, b.filter, box.backgroundImage, box.boxShadow, getComputedStyle(el, '::before').content, r.left >= 0 && r.right <= innerWidth]; }), ['none', 'none', 'none', 'none', 'none', 'none', true], name);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
    await rise(page); await standing(page);
    assert.ok((await quiet()).length > 0, name + ' 起身後介面要回來');
  }
});
