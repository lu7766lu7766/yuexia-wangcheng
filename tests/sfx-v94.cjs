'use strict';
/* v94 環境聲、腳步、怪的聲音、掉寶音效 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SFX_FILES = JSON.parse(require('../tools/game-source.cjs').gameSource().match(/\/\*SFX\*\/([\s\S]*?)\/\*SFX\*\//)[1]);
const sfxRel = (name, i) => `assets/sfx${SFX_FILES[name].v}/${name}-${i}.${SFX_FILES[name].x || 'wav'}`;
const sfxFile = (name, i) => path.join(root, sfxRel(name, i));
/* 之後由別人加的 13 種怪 */
const NEW_FOES = ['hound', 'archer', 'merman', 'raven', 'ghost', 'spider', 'clockwork', 'mimic', 'inkslime', 'quill', 'snakehead', 'rubble', 'portrait'];

/* 不開瀏覽器直接載 sfx-world.js，playSfx 換成記錄器 */
function loadWorld() {
  const played = [];
  const box = { setInterval: () => 0, playSfx: (key, opts) => (played.push({ key, ...opts }), true) };
  vm.createContext(box);
  vm.runInContext(read('js/audio/sfx-world.js') + '\nthis.W=SfxWorld;', box);
  return { W: box.W, played };
}

test('每種怪受傷有材質聲、倒下有自己的聲音，守衛版另一個', () => {
  const { W, played } = loadWorld();
  const art = read('js/foes/foes.js').match(/const FOE_ART=\{([\s\S]*?)\n\};/)[1];
  const drawn = [...art.matchAll(/^ {2}"?([a-z][a-z-]*)"?:\{/gm)].map(m => m[1]);
  assert.ok(drawn.length >= 10, drawn.join());
  const has = key => {
    assert.ok(SFX_FILES[key], key + ' 沒登記');
    assert.equal(SFX_FILES[key].n, 2, key + ' 版本不夠');
    for (let i = 1; i <= 2; i++) assert.ok(fs.existsSync(sfxFile(key, i)), sfxFile(key, i));
  };
  const kinds = [...drawn, ...NEW_FOES, 'messenger', 'nameless'], dies = new Set();
  for (const kind of kinds) {
    const mat = W.materialOf(kind);
    assert.ok(W.MATERIALS.includes(mat), kind + ' 沒有材質');
    has(W.foeKey(mat));
    has(W.dieKey(kind));
    dies.add(W.dieKey(kind));
    has(W.dieKey(kind, true));
  }
  assert.equal(dies.size, kinds.length, '每種怪的倒下聲要不一樣');
  /* 小怪兼守衛的四種：守衛版是另一個檔；只當守衛的就用同一個 */
  for (const kind of ['skeleton', 'gargoyle', 'imp', 'grimoire']) assert.equal(W.dieKey(kind, true), 'die-boss-' + kind);
  assert.equal(W.dieKey('ink', true), 'die-ink');
  /* 房間資料裡會出場的每一種怪都要在名單裡 */
  const rooms = require('../tools/code-files.cjs').codeFiles(/^(zone|zones|quest|run|encounters).*\.js$/).map(read).join('');
  for (const [, kind] of rooms.matchAll(/\[\s*-?\d+\s*,\s*['"]([a-z][a-z-]*)['"]/g))
    if (drawn.includes(kind) || NEW_FOES.includes(kind)) assert.ok(W.DIES.includes(kind), kind);
  /* 還沒有這種怪：不出聲、不報錯 */
  assert.equal(W.foe('nobody', true, 0), false);
  assert.equal(W.foe(undefined, false, 0), false);
  assert.equal(played.length, 0);
});

test('不同種的怪一起倒越後面越小聲；守衛版不降音量、不升調、晚一點出', () => {
  const { W, played } = loadWorld();
  for (const [i, kind] of ['skeleton', 'hound', 'raven', 'spider', 'mimic', 'ghost'].entries()) W.foe(kind, true, 1000 + i * 60);
  assert.deepEqual(played.map(p => p.gain), [1, 1, 1, .85, .75, .75]);
  assert.ok(played.every(p => p.low && p.delay === .035 && Math.abs(p.rate - 1) < .05), 'v95 連續擊倒不再一路升調');
  W.foe('skeleton', true, 9000, true);
  const boss = played.at(-1);
  assert.deepEqual([boss.key, boss.low, boss.rate, boss.gain, boss.delay], ['die-boss-skeleton', false, 1, 1, .2]);
});

test('新增聲音都有登記、總量 3 MB 內、有列進離線清單、不算第一次載入', () => {
  const { W } = loadWorld();
  const keys = W.allKeys();
  let bytes = 0;
  const sw = read('sw.js');
  for (const key of keys) {
    assert.ok([94, 96, 97].includes(SFX_FILES[key]?.v), key);
    assert.equal(SFX_FILES[key].g, 1, key + ' 要在進場後背景抓');
    for (let i = 1; i <= SFX_FILES[key].n; i++) {
      bytes += fs.statSync(sfxFile(key, i)).size;
      assert.ok(sw.includes(`"${sfxRel(key, i)}"`), key + ' 不在 sw.js');
    }
  }
  assert.equal(fs.readdirSync(path.join(root, 'assets/sfx94')).filter(f => !/^foe-(?!stone)\w+-hurt/.test(f)).length, /* 受傷聲 v95 換成 sfx97，舊檔留給還沒更新的人 */
     keys.filter(k => SFX_FILES[k].v === 94).reduce((n, k) => n + SFX_FILES[k].n, 0));
  assert.ok(bytes <= 3 * 1024 * 1024, bytes + ' bytes');
});

test('連打輪流換版本、第 4 聲起小聲', () => {
  const { W, played } = loadWorld();
  for (let i = 0; i < 6; i++) W.foe('skeleton', false, 1000 + i * 200);
  assert.deepEqual(played.map(p => p.index), [0, 1, 0, 1, 0, 1]);
  assert.ok(played[0].rate !== played[1].rate, '音高要微變');
  assert.deepEqual(played.map(p => p.gain), [1, 1, 1, .85, .75, .75]);
  W.foe('skeleton', false, 9000);
  assert.equal(played.at(-1).gain, 1, '隔超過 1 秒重新算');
  assert.ok(played.every(p => p.delay >= .02 && p.delay <= .04 && p.low), '接在命中聲後 20～40 毫秒');
});

test('落地格判斷：踩到才算一次，跳太多格當重新起步', () => {
  const { W } = loadWorld();
  assert.equal(W.crossed(1, 2, 24, [2, 14]), 0);
  assert.equal(W.crossed(13, 15, 24, [2, 14]), 1);
  assert.equal(W.crossed(2, 2, 24, [2, 14]), -1);
  assert.equal(W.crossed(3, 4, 24, [2, 14]), -1);
  assert.equal(W.crossed(23, 1, 24, [0, 12]), 0, '繞回開頭');
  assert.equal(W.crossed(0, 20, 24, [2, 14]), -1);
  assert.equal(W.floorOf('沒列到的房'), 'stone');
});

/* ---------- 以下開瀏覽器 ---------- */
async function open(t, browser, job, gender = '男版', block = null) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://localhost') return route.abort();
    const file = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1)));
    return !block?.test(u.pathname) && fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.mouse.click(5, 5); /* 解鎖聲音 */
  await page.evaluate(async ([job, gender]) => {
    await showSelect();
    S.tutorialDone = true; S.cls = '112'; FOES.off = true; AIR_JUMP.trial = false;
    pickJob(job); pickGender(gender); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) },
      columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] };
    Gates.last = Date.now();
    /* 記下每一聲，順便抓當下主角的畫面 */
    window.heard = [];
    const play = AudioSfx.play;
    AudioSfx.play = (key, opts) => {
      const ok = play(key, opts), s = battleScene, run = s?.motion?.run;
      const frame = s?.heroVisual?.frame?.name, anim = s?.heroVisual?.anims?.currentFrame;
      heard.push({ key, ok, opts: opts ? { ...opts } : {}, at: s?.time.now,
        grounded: s?.hero?.body ? s.heroOnFloor() : null, attacking: s ? s.atkPoseUntil > s.time.now : null, dash: !!s?.dash,
        rush: !!s?.autoForm?.rush, form: s?.form,
        run: run && s.heroVisual.texture.key === run.key ? Array.from({ length: run.n }, (_, i) => run.frame(i)).indexOf(frame) : -1,
        paw: anim ? anim.index - 1 : -1, n: run?.n });
      return ok;
    };
  }, [job, gender]);
  await page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body.blocked.down && !battleScene.quest.busy && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const steps = page => page.evaluate(() => heard.filter(h => h.key.startsWith('step-')));
const clear = page => page.evaluate(() => { heard.length = 0; });
/* v95 底層大廳 x=500、1180 是往下的缺口：站到兩個缺口中間才不會走著走著掉到別間 */
const mid = page => page.evaluate(() => { const s = battleScene; s.hero.setPosition(610, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 610; });
async function walk(page, ms) {
  for (const key of ['ArrowRight', 'ArrowLeft']) {
    await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key);
  }
}
const near = (a, b, n) => Math.min((a - b + n) % n, (b - a + n) % n);

test('腳步：三職男女都對準落地格，左右腳交替；空中、攻擊、職技衝刺不出聲', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { W } = loadWorld();
  for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版']) {
    const art = `${job}-${gender === '男版' ? 'm' : 'f'}`, contacts = W.CONTACT[art];
    const page = await open(t, browser, job, gender);
    await page.evaluate(() => battleScene.mobs.clear(true, true));
    await page.waitForFunction(() => battleScene.motion?.run?.isNew);
    await mid(page); await clear(page);
    await walk(page, 1200);
    const heard = await steps(page);
    assert.ok(heard.length >= 4, `${art} 腳步太少：${heard.length}`);
    for (const h of heard) {
      assert.match(h.key, new RegExp(`^step-(stone|wood|metal|earth)-${job}$`), art);
      assert.ok(h.run >= 0 && contacts.some(c => near(h.run, c, h.n) <= 1), `${art} 第 ${h.run} 格不是落地格`);
      assert.ok(h.grounded && !h.attacking && h.opts.low, art);
    }
    assert.ok(heard.some(h => h.opts.index === 0) && heard.some(h => h.opts.index === 1), art + ' 要分左右腳');
    /* 落地格真的是腳在最低處（照圖集像素量，不是只跟自己的表比） */
    const feet = await page.evaluate(() => {
      const s = battleScene, run = s.motion.run, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
      return Array.from({ length: run.n }, (_, i) => {
        const f = s.textures.getFrame(run.key, run.frame(i));
        canvas.width = f.cutWidth; canvas.height = f.cutHeight;
        g.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
        const px = g.getImageData(0, 0, f.cutWidth, f.cutHeight).data;
        for (let y = f.cutHeight - 1; y >= 0; y--) for (let x = 0; x < f.cutWidth; x++)
          if (px[(y * f.cutWidth + x) * 4 + 3] > 128) return { low: f.y + y, h: f.realHeight };
        return { low: 0, h: f.realHeight };
      });
    });
    const floor = Math.max(...feet.map(f => f.low));
    for (const c of contacts) assert.ok(floor - feet[c].low <= feet[c].h * .04, `${art} 第 ${c} 格腳離地 ${floor - feet[c].low}px`);

    /* 跳起來在空中 */
    await clear(page);
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => { BattleInput.jumpTap = true; BattleInput.jump = true; });
    await page.waitForFunction(() => !battleScene.heroOnFloor());
    await page.waitForFunction(() => battleScene.heroOnFloor());
    await page.keyboard.up('ArrowRight');
    await page.evaluate(() => { BattleInput.jump = false; });
    assert.deepEqual((await steps(page)).filter(h => !h.grounded), [], art + ' 空中有腳步');

    /* 跑到一半出招、放職技（方向鍵一直按著） */
    await page.waitForTimeout(300); await mid(page);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(350);
    const struck = await page.evaluate(async () => {
      const s = battleScene, t0 = performance.now();
      while (performance.now() - t0 < 4000) {
        heard.length = 0; s.attack();
        if (s.atkPoseUntil > s.time.now) return true;
        await new Promise(requestAnimationFrame);
      }
      return { dash: !!s.dash, cast: !!s.cast, hurt: s.hurtUntil > s.time.now, dead: s.dead, locked: !!s.quest?.locked, carrying: !!s.carrying, x: s.hero.x, form: s.form };
    });
    assert.equal(struck, true, art + ' 沒有真的出招 ' + JSON.stringify(struck));
    await page.waitForFunction(() => battleScene.atkPoseUntil <= battleScene.time.now);
    assert.deepEqual((await steps(page)).filter(h => h.attacking), [], art + ' 出招中有腳步');
    await page.evaluate(() => { heard.length = 0; BattleInput.dashTap = true; });
    await page.waitForTimeout(700);
    assert.deepEqual((await steps(page)).filter(h => h.dash), [], art + ' 職技衝刺中有腳步');
    await page.keyboard.up('ArrowRight');
    await page.context().close();
  }
});

test('狼的爪聲對準落地格；急速衝刺中不出聲', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { W } = loadWorld();
  const page = await open(t, browser, 'builder');
  await page.evaluate(() => {
    battleScene.mobs.clear(true, true);
    grantAbility('wolf', 'test'); S.transformMode = 'manual'; battleScene.mana = 100; battleScene.transform('狼');
  });
  await page.waitForFunction(() => { const s = battleScene; if (s.form !== '狼') s.transform('狼'); return s.form === '狼' && s.heroOnFloor(); });
  await mid(page); await clear(page);
  await walk(page, 1200);
  const heard = await steps(page);
  assert.ok(heard.length >= 3, '爪聲太少：' + heard.length);
  for (const h of heard) {
    assert.match(h.key, /^step-(stone|wood|metal|earth)-wolf$/);
    assert.ok(W.CONTACT.wolf.some(c => near(h.paw, c, 6) <= 1), '第 ' + h.paw + ' 格不是落地格');
    assert.ok(h.grounded);
  }
  const rushed = await page.evaluate(async () => {
    const s = battleScene;
    s.revertForm('teacher'); S.transformMode = 'auto'; heard.length = 0;
    s.mana = 100; s.transformCdUntilByForm['狼'] = 0; s.lastTransformAt = -1e9;
    /* 從房間左端往右衝，才有助跑到急速的距離 */
    s.hero.setPosition((s.worldL || 0) + 110, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
    heard.length = 0;
    BattleInput.wolf = true; s.transform('狼');
    let rush = 0, ran = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 5000 && s.form === '狼' && rush < 5) {
      await new Promise(requestAnimationFrame);
      ran = Math.max(ran, s.autoForm?.ran || 0); if (s.autoForm?.rush) rush++;
    }
    BattleInput.wolf = false;
    return { rush, ran, width: s.worldW, steps: heard.filter(h => h.rush && h.key.startsWith('step-')).length };
  });
  assert.ok(rushed.rush > 0, '沒有進入急速 ' + JSON.stringify(rushed));
  assert.equal(rushed.steps, 0);
});

test('怪的聲音接在命中聲後面；稀有與傳說掉寶有自己的聲音', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await open(t, browser, 'builder');
  await page.evaluate(() => { const s = battleScene; FOES.off = false; s.mobs.clear(true, true); s.spawnMobs([[s.hero.x + 300, 'skeleton']]); });
  await page.waitForFunction(() => battleScene.mobs.getChildren()[0]?.body.enable);
  const out = await page.evaluate(() => {
    const s = battleScene, m = s.mobs.getChildren()[0];
    heard.length = 0;
    s.damageMob(m, 1, 1, false, 0, 0);
    const hurt = heard.map(h => ({ key: h.key, delay: h.opts.delay, low: h.opts.low }));
    heard.length = 0;
    s.damageMob(m, 99999, 1, false, 0, 0);
    const die = heard.map(h => h.key);
    heard.length = 0;
    const gear = [1, 2, 3].map(rare => GEAR.find(g => g.rare === rare)).filter(Boolean);
    for (const g of gear) s.spawnDrop({ g }, s.hero.x, s.hero.y - 60);
    return { kind: m.getData('kind'), hurt, die, loot: heard.map(h => h.key).filter(k => k.startsWith('loot')), rares: gear.map(g => g.rare) };
  });
  assert.equal(out.kind, 'skeleton');
  assert.deepEqual(out.hurt.map(h => h.key), ['hit', 'foe-bone-hurt']);
  assert.ok(out.hurt[1].delay >= .02 && out.hurt[1].delay <= .04 && out.hurt[1].low && !out.hurt[0].delay);
  assert.deepEqual(out.die.filter(k => k === 'hit' || /^(foe|die)-/.test(k)), ['hit', 'die-skeleton']);
  assert.deepEqual(out.loot, out.rares.map(r => ['loot-get', 'loot-rare', 'loot-legend'][r - 1]));
});

test('缺音檔時照樣能玩、不報錯', { timeout: 90000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await open(t, browser, 'builder', '男版', /sfx94/);
  await walk(page, 900);
  await page.evaluate(() => { SfxWorld.foe('skeleton', false, battleScene.time.now); SfxWorld.foe('ghost', true, battleScene.time.now, 1); playCue('loot-rare'); playCue('loot-legend'); });
  await page.waitForTimeout(600);
  assert.ok((await steps(page)).length > 0);
});

test('環境聲：每區一種底、換區淡接、作答與靜音會停、10 分鐘節點不增加', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await open(t, browser, 'builder');
  await page.evaluate(() => battleScene.mobs.clear(true, true));

  /* 全部房間都分得到一套，序章五區各不相同 */
  const map = await page.evaluate(() => Object.entries(ZONES.rooms).map(([room, r]) => [room, Ambience.bedFor(undefined, r.bg, room)])
    .filter(([, bed]) => !Ambience.BEDS[bed]));
  assert.deepEqual(map, []);
  const beds = await page.evaluate(() => ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05', 'trunk', 'cloud-pier', 'ch1-01'].map(z => Ambience.bedFor(z, '', 'x')));
  assert.deepEqual(beds, ['gate', 'hall', 'map', 'sort', 'reply', 'trunk', 'pier', 'crypt']);

  const state = () => page.evaluate(() => ({ bed: Ambience.bed, level: Ambience.level, nodes: Ambience.stats().nodes, far: Ambience.stats().far }));
  const settled = async bed => {
    await page.waitForFunction(bed => Ambience.bed === bed && Ambience.level === 1, bed, { timeout: 15000 });
    await page.waitForTimeout(2200); /* 淡接完 */
    return state();
  };
  const enter = async id => {
    await page.evaluate(id => startQuest(id), id);
    await page.waitForFunction(id => battleScene?.quest?.zoneId === id && battleScene.hero?.body.blocked.down && !battleScene.quest.busy, id, { timeout: 30000 });
    await page.evaluate(() => { QuestUi.close(); battleScene.mobs?.clear(true, true); });
  };
  await enter('pro-01');
  const first = await settled('gate');
  assert.ok(first.nodes > 0 && first.nodes < 40, 'nodes ' + first.nodes);
  const seen = ['gate'];
  for (const [id, bed] of [['pro-02', 'hall'], ['pro-03', 'map'], ['pro-04', 'sort'], ['pro-05', 'reply']]) {
    await page.evaluate(id => startQuest(id), id);
    await page.waitForFunction(bed => Ambience.bed === bed, bed, { timeout: 30000, polling: 40 });
    const during = await state();
    assert.ok(during.nodes > first.nodes, `${id} 換區時新舊兩套要同時在：${during.nodes}`);
    await page.waitForFunction(id => battleScene?.quest?.zoneId === id && battleScene.hero?.body.blocked.down && !battleScene.quest.busy, id, { timeout: 30000 });
    await page.evaluate(() => { QuestUi.close(); battleScene.mobs?.clear(true, true); });
    const after = await settled(bed);
    assert.ok(after.nodes - after.far * 3 <= first.nodes + 1, `${id} 舊的一套沒拆乾淨：${after.nodes}`);
    seen.push(bed);
  }
  assert.equal(new Set(seen).size, 5);

  /* 作答停、對話與選單退後 */
  const level = async (fn, want) => {
    await page.evaluate(fn);
    await page.waitForFunction(want => Ambience.level === want, want, { timeout: 5000 });
  };
  await level(() => QuestUi.show('quiz', '<div></div>'), 0);
  await level(() => QuestUi.close(), 1);
  await level(() => QuestUi.show('say', '<div></div>'), .55);
  await level(() => QuestUi.close(), 1);
  await level(() => document.getElementById('settingsPanel').classList.remove('hidden'), .4);
  await level(() => document.getElementById('settingsPanel').classList.add('hidden'), 1);

  /* 靜音、切到背景、音量 0 都停掉並拆光節點；回來會接上 */
  const off = async (go, back) => {
    await page.evaluate(go);
    await page.waitForFunction(() => Ambience.bed === null && Ambience.stats().nodes === 0, null, { timeout: 8000 });
    await page.evaluate(back);
    await page.waitForFunction(() => Ambience.level === 1, null, { timeout: 15000 });
  };
  await off(() => AudioSfx.setMuted(true), () => AudioSfx.setMuted(false));
  await off(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); },
    () => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); AudioSfx.resume(); });
  await off(() => Ambience.setVolume(0), () => Ambience.setVolume(60));

  /* 10 分鐘（用假時鐘推）：遠處聲音一直排，節點數不累積 */
  const long = await page.evaluate(async () => {
    let now = Ambience.clock(), peak = 0, fired = 0;
    const real = Ambience.clock;
    Ambience.clock = () => now;
    const base = Ambience.stats().nodes - Ambience.stats().far * 3;
    for (let s = 0; s < 600; s++) {
      now += 1000; const before = Ambience.stats().far; Ambience.tick();
      if (Ambience.stats().far > before) fired++;
      peak = Math.max(peak, Ambience.stats().nodes);
      if (s % 5 === 4) await new Promise(r => setTimeout(r, 80));
    }
    Ambience.clock = real;
    await new Promise(r => setTimeout(r, 4500));
    return { base, peak, fired, end: Ambience.stats() };
  });
  assert.ok(long.fired >= 3, '遠處聲音沒有排出來 ' + long.fired);
  assert.ok(long.peak <= long.base + 2 * 3, `節點增加：${long.base} → ${long.peak}`);
  assert.ok(long.end.nodes <= long.base + long.end.far * 3, JSON.stringify(long));

  /* 設定頁的「環境」音量：預設 60，存在瀏覽器、不進存檔 */
  const pref = await page.evaluate(() => {
    const r = document.getElementById('vol-amb'), before = r.value;
    r.value = 30; r.dispatchEvent(new Event('input'));
    return { before, stored: localStorage.getItem('wangcheng-vol-amb'), shown: document.getElementById('vol-amb-val').textContent,
      inSave: JSON.stringify(S).includes('vol-amb') };
  });
  assert.deepEqual(pref, { before: '60', stored: '30', shown: '30%', inSave: false });
});
