/* v94 衣裝的帽子：六個角色每一格都有頭部位置；穿上黃小鴨雨衣後，帽子每格跟著頭（站、跑、跳、攻擊、受傷、倒下）；
   變身收起、脫掉放掉貼圖、裝備畫面的人偶也戴、缺圖不當機。
   兔子拖鞋穿在腳上跟著每一格走；每一件裝備穿上，場景裡和人偶上都看得出變化（新增裝備漏做會在這裡沒過）。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const ROSTER = ['builder', 'mechanic', 'appraiser'].flatMap(job => ['男版', '女版'].map(gender => [job, gender]));

async function open(t, { block = () => false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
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
async function start(page, job = 'builder', gender = '男版', { duck = true, hat = true } = {}) {
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(async ([job, gender, duck]) => {
    if (battleScene) backToTitle();
    window.lastHero = battleScene?.hero;
    TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true;
    await showSelect(); S.tutorialDone = true; pickJob(job); pickGender(gender);
    if (duck) { if (!S.loot.own.includes('o10')) S.loot.own.push('o10'); wearGear('o10', 'outfit'); }
    startGame();
  }, [job, gender, duck]);
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero && battleScene.hero.body.blocked.down && battleScene.kbReady && !enteringExplore, null, { timeout: 30000 });
  if (duck && hat) await page.waitForFunction(() => battleScene.heroHat.visible, null, { timeout: 30000 });
  await page.evaluate(() => { for (const m of battleScene.mobs?.getChildren() || []) m.destroy(); });
}
/* 主角現在這一格，帽子該在畫面哪裡（自己算一次，不借用 hats.js 的換算） */
const installProbe = page => page.evaluate(() => {
  window.probe = () => {
    const s = battleScene, v = s.heroVisual, h = s.heroHat, art = s.cfg.sheet.slice(5), k = v.texture.key;
    const action = k === s.cfg.sheet ? 'idle' : k === s.cfg.sheet + '-hurt-sheet' ? 'hurt' : k === s.heroJumpSheet ? 'jump' : k === s.airAttackArt?.key ? 'air'
      : k === s.heroGuard ? 'guard' : k === s.heroCharge ? 'charge' : k.endsWith('-down') ? 'down' : k.startsWith('hero42-') ? k.slice(('hero42-' + art + '-').length) : k;
    const a = HEAD_ANCHORS[art][action]?.[Number(v.frame.name) || 0];
    if (!a) return { action, frame: v.frame.name, missing: true, visible: h.visible };
    const z = action === 'air' ? .5 : 1, f = v.flipX ? -1 : 1;
    const dx = (a[0] * z - v.displayOriginX) * v.scaleX * f, dy = (a[1] * z - v.displayOriginY) * v.scaleY, c = Math.cos(v.rotation), n = Math.sin(v.rotation);
    const x = v.x + dx * c - dy * n, y = v.y + dx * n + dy * c, zoom = s.cameras.main.zoom;
    return {
      action, frame: Number(v.frame.name) || 0, visible: h.visible, key: h.texture.key,
      off: Math.hypot(h.x - x, h.y - y) * zoom, flip: h.flipX === (f * (a[4] || 1) < 0), size: h.scaleX / v.scaleX * HAT_ART.r / (a[3] * z),
      alpha: Math.abs(h.alpha - v.alpha) < .001, tint: h.isTinted === v.isTinted && (!v.isTinted || h.tintTopLeft === v.tintTopLeft),
      above: h.depth > v.depth && h.depth < v.depth + .1,
    };
  };
  /* 每一格畫面畫出去之前量一次（排在 syncHeroVisual 後面）：晚一格就會量到偏掉 */
  window.watch = () => {
    window.seen = [];
    const s = battleScene, take = () => window.seen.push(window.probe());
    s.events.on('prerender', take);
    window.unwatch = () => { s.events.off('prerender', take); return window.seen; };
  };
});
function good(r, who) {
  assert.ok(!r.missing, who + ' 這一格沒有頭部資料 ' + JSON.stringify(r));
  assert.ok(r.visible && r.key === 'hat-duck', who + ' 帽子看得見 ' + JSON.stringify(r));
  assert.ok(r.off <= 3, `${who} 帽子離頭 ${r.off.toFixed(1)} 像素 ${JSON.stringify(r)}`);
  assert.ok(r.flip && Math.abs(r.size - 1) < .02 && r.alpha && r.tint && r.above, who + ' ' + JSON.stringify(r));
}

test('六位：每個動作每一格都有頭部位置，落在圖裡的人身上；逐格擺上去帽子都跟著', { timeout: 420000 }, async t => {
  const page = await open(t);
  await installProbe(page);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    const who = job + ' ' + gender;
    await page.evaluate(() => { battleScene.warmAirAttack(); HeroDown.warm(battleScene); });
    await page.waitForFunction(() => battleScene.airAttackArt && HeroDown.ready(battleScene), null, { timeout: 30000 });
    const r = await page.evaluate(() => {
      const s = battleScene, art = s.cfg.sheet.slice(5), job = art.split('-')[0], sheet = s.cfg.sheet, out = [], bad = [];
      const list = [['idle', sheet, 1], ['hurt', sheet + '-hurt-sheet', HERO_ANIM_FRAMES[job].hurt], ['jump', s.heroJumpSheet, job === 'appraiser' ? 10 : 6],
        ['air', s.airAttackArt.key, HERO_AIR_ATTACK[art].length], ['down', sheet + '-down', 1],
        ...(job === 'builder' ? [['guard', s.heroGuard, 1]] : []), ...(job === 'appraiser' ? [['charge', s.heroCharge, 1]] : []),
        ...['run', 'atk1', 'atk2', 'atk3', ...(job === 'builder' ? ['quake'] : [])].map(a => [a, 'hero42-' + art + '-' + a, HERO_NEW_MOTION[art][a].n])];
      for (const [action, key, n] of list) {
        const rows = HEAD_ANCHORS[art][action];
        if (rows?.length !== n || !s.textures.exists(key)) { bad.push([action, 'rows', rows?.length, n, key]); continue; }
        const z = action === 'air' ? .5 : 1;
        for (let i = 0; i < n; i++) {
          const fr = s.textures.getFrame(key, n > 1 ? i : undefined), [x, y, deg, rad] = rows[i].map((v, k) => k === 2 ? v : v * z);
          const inside = x > 0 && y > 0 && x < fr.realWidth && y < fr.realHeight;
          /* 頭顱中心那一點一定是人（不是空白），半徑跟圖的比例合理 */
          const a = inside ? s.textures.getPixelAlpha(Math.round(x), Math.round(y), key, fr.name) : 0;
          if (!inside || a < 100 || !(rad >= 7 && rad <= 35) || !(deg >= -100 && deg <= 100)) bad.push([action, i, x, y, deg, rad, a]);
        }
        /* 逐格擺上去量（倒地圖走 HeroDown 那條路，下一個測試量） */
        if (action === 'down') continue;
        for (let i = 0; i < n; i++) {
          if (n > 1) s.setHeroFrame(key, i); else s.setHeroFrame(key, '__BASE');
          s.heroVisualFrame = null;
          for (const face of [1, -1]) { s.face = face; s.atkPoseUntil = 0; s.syncHeroVisual(); out.push({ face, ...window.probe() }); }
        }
      }
      s.face = 1; s.restoreHeroIdle();
      return { out, bad };
    });
    assert.deepEqual(r.bad, [], who + ' 頭部表');
    for (const p of r.out) good(p, `${who} ${p.action} ${p.frame} face=${p.face}`);
    assert.ok(r.out.length > 100, who);
    t.diagnostic(`${who} 逐格量了 ${r.out.length} 次`);
  }
});

test('實際操作：站、跑、跳、三連擊、受傷、倒下，每一格畫面帽子都在頭上', { timeout: 420000 }, async t => {
  const page = await open(t);
  await installProbe(page);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender);
    const who = job + ' ' + gender;
    await page.waitForFunction(() => HeroDown.ready(battleScene), null, { timeout: 30000 });
    const collect = async (label, act, ms) => {
      await page.evaluate(() => window.watch());
      await act(); await page.waitForTimeout(ms);
      const seen = await page.evaluate(() => window.unwatch());
      assert.ok(seen.length > 3, who + ' ' + label);
      for (const p of seen) good(p, `${who} ${label} ${p.action} ${p.frame}`);
      t.diagnostic(`${who} ${label}：${seen.length} 格畫面（${[...new Set(seen.map(p => p.action))]}）`);
      return seen;
    };
    await collect('站', async () => {}, 300);
    let seen = await collect('往右跑', () => page.keyboard.down('ArrowRight'), 600);
    await page.keyboard.up('ArrowRight');
    assert.ok(seen.some(p => p.action === 'run'), who + ' 有量到跑步格');
    seen = await collect('往左跑', () => page.keyboard.down('ArrowLeft'), 500);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(300);
    seen = await collect('跳', () => page.keyboard.press('Space', { delay: 120 }), 800);
    assert.ok(seen.some(p => p.action === 'jump'), who + ' 有量到跳躍格');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down);
    seen = await collect('三連擊', async () => {
      for (let i = 0; i < 3; i++) { await page.keyboard.press('z', { delay: 40 }); await page.waitForTimeout(330); }
    }, 600);
    assert.ok(new Set(seen.map(p => p.action).filter(a => a.startsWith('atk'))).size >= 2, who + ' 有量到攻擊格');
    await page.waitForTimeout(800);
    seen = await collect('受傷', () => page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(1, s.hero.x + 40); }), 500);
    assert.ok(seen.some(p => p.action === 'hurt'), who + ' 有量到受傷格');
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.time.now > battleScene.invulnUntil);
    /* 倒下：後仰 → 躺平，帽子跟著暗幕上面的人 */
    await page.evaluate(() => { window.__fall ||= SaveLamp.fall; SaveLamp.fall = (s, quick, done) => { window.__rise = done; }; });
    seen = await collect('倒下', () => page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(99999, s.hero.x + 40); }), 900);
    assert.ok(seen.some(p => p.action === 'down'), who + ' 有量到躺平格');
    assert.ok(await page.evaluate(() => battleScene.downed.lying && battleScene.heroHat.visible && battleScene.heroHat.depth > battleScene.fallFx.veil.depth), who + ' 躺平戴著、在暗幕上面');
    await page.evaluate(() => { SaveLamp.fall = window.__fall; window.__rise(); });
    await page.waitForFunction(() => !battleScene.dead && !battleScene.downed && battleScene.heroHat.visible && battleScene.heroHat.depth < 11, null, { timeout: 30000 });
    good(await page.evaluate(() => window.probe()), who + ' 起身');
  }
});

test('變身收起、回人形回來；脫掉就消失、貼圖放掉；換房、讀檔、換角色後都對；人偶有畫', { timeout: 240000 }, async t => {
  const page = await open(t);
  await installProbe(page);
  await start(page, 'mechanic', '女版');
  await page.evaluate(() => { grantAbility('wolf', 'test'); const s = battleScene; s.mana = 100; s.transformCdUntil = 0; s.transformCdUntilByForm = {}; s.transform('狼'); });
  await page.waitForFunction(() => battleScene.form === '狼', null, { timeout: 20000 });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => battleScene.heroHat.visible), false, '狼不戴帽子');
  await page.evaluate(() => battleScene.revertForm('key'));
  assert.equal(await page.evaluate(() => battleScene.heroHat.visible), true, '回人形立刻回來');
  /* 過場把主角藏起來 */
  assert.deepEqual(await page.evaluate(() => {
    const s = battleScene, v = s.heroVisual; v.setVisible(false); s.syncHeroVisual(); const hidden = s.heroHat.visible; v.setVisible(true); s.syncHeroVisual();
    return [hidden, s.heroHat.visible];
  }), [false, true]);
  /* 脫掉、再穿上 */
  const off = await page.evaluate(() => { wearGear('o0', 'outfit'); battleScene.applyGear(); return { visible: battleScene.heroHat.visible, texture: battleScene.textures.exists('hat-duck') }; });
  assert.deepEqual(off, { visible: false, texture: false });
  await page.evaluate(() => { wearGear('o10', 'outfit'); battleScene.applyGear(); });
  await page.waitForFunction(() => battleScene.heroHat.visible, null, { timeout: 30000 });
  good(await page.evaluate(() => window.probe()), '重新穿上');
  /* 人偶：戴帽子和不戴，頭頂那一塊畫得不一樣 */
  const doll = await page.evaluate(async () => {
    const shot = async () => {
      renderEquip(); await new Promise(done => setTimeout(done, 900));
      const c = document.getElementById('gearDoll'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    };
    const with_ = await shot(), g = gearById('o10'); g.hat = ''; const without = await shot(); g.hat = 'duck';
    let n = 0, top = 1e9;
    for (let i = 0; i < with_.length; i += 4) if (Math.abs(with_[i] - without[i]) + Math.abs(with_[i + 1] - without[i + 1]) + Math.abs(with_[i + 3] - without[i + 3]) > 60) { n++; top = Math.min(top, (i / 4 / 300) | 0); }
    const art = 'mechanic-f', [hx, hy] = HEAD_ANCHORS[art].idle[0], [fx, fy] = HERO_POSES[art].idle[1];
    return { n, top, head: 304 + (hy - fy) * .86 };
  });
  assert.ok(doll.n > 150, '人偶有畫帽子 ' + JSON.stringify(doll));
  assert.ok(doll.top < doll.head && doll.head - doll.top < 70, '畫在頭上 ' + JSON.stringify(doll));
  /* 換房 */
  await page.evaluate(() => startQuest('pro-02'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-1' && battleScene.hero?.body?.blocked.down && battleScene.heroHat.visible, null, { timeout: 30000 });
  good(await page.evaluate(() => window.probe()), '換房');
  /* 存檔後重開頁面讀回來 */
  await page.evaluate(() => save());
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await installProbe(page);
  await page.evaluate(() => { TRIAL.on = false; FOES.off = true; startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && battleScene.heroHat?.visible && !enteringExplore, null, { timeout: 30000 });
  good(await page.evaluate(() => window.probe()), '讀檔');
  /* 換男女、換職業 */
  for (const [job, gender] of [['mechanic', '男版'], ['builder', '女版']]) {
    await start(page, job, gender);
    good(await page.evaluate(() => window.probe()), '換成 ' + job + ' ' + gender);
    assert.equal(await page.evaluate(() => battleScene.children.list.filter(o => o === battleScene.heroHat || o.texture?.key === 'hat-duck').length), 1, '只有一頂');
  }
});

test('帽子圖沒載到：不顯示、不當機，裝備畫面照常', { timeout: 90000 }, async t => {
  const page = await open(t, { block: p => /\/hats\//.test(p) });
  await start(page, 'appraiser', '女版', { hat: false });
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(500); await page.keyboard.up('ArrowRight');
  await page.keyboard.press('z', { delay: 40 }); await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(async () => {
    renderEquip(); await new Promise(done => setTimeout(done, 900));
    const c = document.getElementById('gearDoll'), px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 200) n++;
    return [battleScene.heroHat.visible, battleScene.textures.exists('hat-duck'), n > 2000];
  }), [false, false, true]);
});

test('兔子拖鞋：六位每一格都穿在腳上；躺平也穿著；脫掉放掉貼圖', { timeout: 420000 }, async t => {
  const page = await open(t);
  for (const [job, gender] of ROSTER) {
    await start(page, job, gender, { duck: false });
    const who = job + ' ' + gender;
    await page.evaluate(() => { S.loot.own.push('b-slip'); wearGear('b-slip', 'boots'); battleScene.applyGear(); battleScene.warmAirAttack(); HeroDown.warm(battleScene); });
    await page.waitForFunction(() => battleScene.airAttackArt && HeroDown.ready(battleScene) && battleScene.textures.exists('shoe-slipper'), null, { timeout: 30000 });
    const r = await page.evaluate(() => {
      const s = battleScene, v = s.heroVisual, art = s.cfg.sheet.slice(5), sheet = s.cfg.sheet, bad = [];
      const keys = { idle: sheet, hurt: sheet + '-hurt-sheet', jump: s.heroJumpSheet, air: s.airAttackArt.key, down: sheet + '-down', guard: s.heroGuard, charge: s.heroCharge };
      let feet = 0, hidden = 0;
      for (const [action, rows] of Object.entries(FOOT_ANCHORS[art])) {
        const key = keys[action] ?? 'hero42-' + art + '-' + action, z = action === 'air' ? .5 : 1;
        if (rows.length !== HEAD_ANCHORS[art][action].length) bad.push([action, '格數不對', rows.length]);
        rows.forEach((row, i) => {
          const fr = s.textures.getFrame(key, rows.length > 1 ? i : undefined);
          for (const a of row) {
            if (!a) continue;
            const x = a[0] * z, y = a[1] * z, reach = Math.abs(a[3]) * z * .4;
            let on = false; /* 腳踝附近一定有人（不是標到空白處） */
            for (let dx = -reach; dx <= reach && !on; dx += 3) for (let dy = -reach; dy <= reach && !on; dy += 3) on = s.textures.getPixelAlpha(Math.round(x + dx), Math.round(y + dy), key, fr.name) > 100;
            if (!on || !(Math.abs(a[3]) >= 20 && Math.abs(a[3]) <= 70)) bad.push([action, i, a]);
          }
          if (action === 'down') return; /* 躺平走 HeroDown，下面量 */
          s.setHeroFrame(key, rows.length > 1 ? i : '__BASE');
          for (const face of [1, -1]) {
            s.face = face; s.heroVisualFrame = null; s.atkPoseUntil = 0; s.syncHeroVisual();
            const f = v.flipX ? -1 : 1, c = Math.cos(v.rotation), n = Math.sin(v.rotation);
            row.forEach((a, k) => {
              const im = s.heroShoes[k];
              if (!a) { hidden++; if (im.visible) bad.push([action, i, k, '看不到的腳不該有鞋']); return; }
              const dx = (a[0] * z - v.displayOriginX) * v.scaleX * f, dy = (a[1] * z - v.displayOriginY) * v.scaleY;
              const off = Math.hypot(im.x - (v.x + dx * c - dy * n), im.y - (v.y + dx * n + dy * c)) * s.cameras.main.zoom;
              feet++;
              if (!im.visible || im.texture.key !== 'shoe-slipper' || off > 3 || Math.sign(im.scaleX) !== f * Math.sign(a[3])) bad.push([action, i, k, face, im.visible, off, im.scaleX]);
            });
          }
        });
      }
      s.face = 1; s.restoreHeroIdle();
      return { bad: bad.slice(0, 8), feet, hidden };
    });
    assert.deepEqual(r.bad, [], who);
    assert.ok(r.feet > 150, who + ' ' + JSON.stringify(r));
    /* 倒下 */
    await page.evaluate(() => { window.__fall ||= SaveLamp.fall; SaveLamp.fall = (s, quick, done) => { window.__rise = done; }; const s = battleScene; s.invulnUntil = 0; s.gear.dodge = 0; s.hurtHero(99999, s.hero.x + 40); });
    await page.waitForFunction(() => battleScene.downed?.lying && battleScene.heroShoes.some(im => im.visible && im.depth > battleScene.fallFx.veil.depth), null, { timeout: 30000 });
    await page.evaluate(() => { SaveLamp.fall = window.__fall; window.__rise(); });
    await page.waitForFunction(() => !battleScene.dead && !battleScene.downed, null, { timeout: 30000 });
    assert.deepEqual(await page.evaluate(() => { wearGear('b0', 'boots'); battleScene.applyGear(); return [battleScene.heroShoes.some(im => im.visible), battleScene.textures.exists('shoe-slipper')]; }), [false, false], who + ' 脫掉');
    t.diagnostic(`${who} 量了 ${r.feet} 隻腳`);
  }
});

test('其他靴子：站著時腳尖亮同色的邊，跑起來和跳起來收起', { timeout: 120000 }, async t => {
  const page = await open(t);
  await start(page, 'mechanic', '男版', { duck: false });
  await page.evaluate(() => { S.loot.own.push('b-wind'); wearGear('b-wind', 'boots'); battleScene.applyGear(); });
  const shoes = () => page.evaluate(() => battleScene.heroShoes.filter(im => im.visible).map(im => [im.texture.key, im.tintTopLeft]));
  await page.waitForFunction(() => battleScene.heroShoes[0].visible, null, { timeout: 10000 });
  assert.deepEqual(await shoes(), Array(2).fill(['toe-glint', await page.evaluate(() => gearById('b-wind').tone)]));
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400);
  assert.deepEqual(await shoes(), [], '跑動時只留腳邊光點');
  await page.keyboard.up('ArrowRight'); await page.waitForTimeout(500);
  await page.keyboard.press('Space', { delay: 120 }); await page.waitForTimeout(200);
  assert.deepEqual(await shoes(), [], '空中不亮');
});

test('每一件裝備穿上，場景裡和裝備畫面的人偶都看得出變化', { timeout: 600000 }, async t => {
  const page = await open(t);
  const items = await page.evaluate(() => GEAR.filter(g => !g.base).map(g => ({ id: g.id, slot: g.slot, job: g.job || '' })));
  assert.ok(items.length > 40);
  const failed = [];
  for (const job of ['builder', 'mechanic', 'appraiser']) {
    /* 衣裝的換色跟職業有關，三個職業都量；其他不分職業的量一次就夠 */
    const mine = items.filter(g => g.job === job || g.slot === 'outfit' || (!g.job && job === 'mechanic'));
    await start(page, job, '女版', { duck: false });
    await page.evaluate(() => grantAbility('airJump', 'test')); /* 月影之靴要先拿到能力才穿得上 */
    /* 換成只穿基本裝備再穿上指定那一件 */
    const wear = id => page.evaluate(id => {
      Object.assign(S.loot.wear, { outfit: 'o0', boots: 'b0', charm: null, aura: null }); S.loot.wear.weapon[S.job] = 'w-' + S.job + '-0';
      if (id) { const g = gearById(id); if (!S.loot.own.includes(id)) S.loot.own.push(id); if (g.slot === 'weapon') S.loot.wear.weapon[S.job] = id; else S.loot.wear[g.slot] = id; }
      battleScene.applyGear();
    }, id);
    /* 場景裡看得見的東西：手上的武器、衣服顏色、帽子、靴子、光靈、頭環 */
    await page.evaluate(() => {
      window.look = () => {
        const s = battleScene, cloth = s.heroVisual.pipeline?.name === 'HeroCloth' ? s.renderer.pipelines.get('HeroCloth').cloth : null;
        const layer = im => im?.visible ? [im.texture.key, im.tintTopLeft] : null;
        return JSON.stringify([s.weaponKey, s.heroWeapon.visible, cloth, layer(s.heroHat), ...s.heroShoes.map(layer), layer(s.heroSpirit), s.heroHalo.visible ? s.heroHalo.tintTopLeft : null]);
      };
    });
    const doll = () => page.evaluate(async () => {
      renderEquip(); await drawDoll();
      const c = document.getElementById('gearDoll'); return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
    }).then(a => Uint8Array.from(a));
    await wear(null);
    await page.waitForFunction(() => battleScene.heroWeapon.visible, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const plain = await page.evaluate(() => look()), bare = await doll();
    for (const g of mine) {
      await wear(g.id);
      const ready = await page.waitForFunction(([g, plain]) => {
        const s = battleScene;
        if (g.slot === 'weapon' && s.weaponKey !== weaponTexture(g.id, s.cfg.sheet)) return false;
        if (g.slot === 'charm' && !(s.heroSpirit.visible && s.heroSpirit.texture.key === 'spirit-' + g.id)) return false;
        return look() !== plain;
      }, [g, plain], { timeout: 8000 }).then(() => true, () => false);
      if (!ready) failed.push(g.id + ' 場景沒變化');
      const now = await doll();
      let n = 0;
      for (let i = 0; i < now.length; i += 4) if (Math.abs(now[i] - bare[i]) + Math.abs(now[i + 1] - bare[i + 1]) + Math.abs(now[i + 2] - bare[i + 2]) + Math.abs(now[i + 3] - bare[i + 3]) > 36) n++; /* 墨黑夜衣是藍披風變黑，差距不大但看得出來 */
      if (n < 40) failed.push(`${g.id} 人偶沒變化（${n}）`);
    }
    t.diagnostic(`${job}：量了 ${mine.length} 件`);
  }
  assert.deepEqual(failed, []);
});
