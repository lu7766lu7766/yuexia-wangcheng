require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v46 換角貼圖記憶體與自動續玩斷路器（iOS 殺頁重載迴歸）。
   設 MEMORY_JSON=<路徑> 會把每站的量測值寫成 JSON。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(t, { hold = () => false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    requests.push(file);
    if (hold(file)) return; /* 不回應：停在載入中 */
    const name = path.join(__dirname, '..', file);
    if (!fs.existsSync(name)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: name });
  });
  await page.goto('http://localhost');
  return { page, errors, requests };
}

const inGame = () => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady &&
  !document.getElementById('scr-game').classList.contains('hidden');

/* 回主選單 → 選角 → 開始，等新場景站定 */
async function switchTo(page, job, gender) {
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(async ([job, gender]) => {
    if (battleScene) backToTitle();
    window.lastHero = battleScene?.hero;
    await showSelect();
    for (const key of ['wolf', 'mist', 'bat']) grantAbility(key, 'test');
    S.tutorialDone = true; FOES.off = false; pickJob(job); pickGender(gender); startGame();
  }, [job, gender]);
  await page.waitForFunction(() => battleScene?.hero && battleScene.hero !== window.lastHero &&
    battleScene.sys.isActive() && battleScene.hero.body.blocked.down && battleScene.kbReady);
}

const measure = page => page.evaluate(() => {
  const s = battleScene, T = s.textures, mb = i => i.width * i.height * 4 / 1048576;
  const keys = T.getTextureKeys(), sheet = s.cfg.sheet, art = sheet.slice(5);
  let total = 0;
  const unique = new Set();
  for (const k of keys) for (const src of T.get(k).source) { total += mb(src); unique.add(src.image); }
  const staleAnims = Object.values(s.anims.anims.entries).filter(a => a.frames.some(f =>
    !T.exists(f.textureKey) || f.frame.texture !== T.get(f.textureKey))).map(a => a.key);
  return {
    hero: art, count: keys.length, totalMB: +total.toFixed(1),
    uniqueSourceMB: +[...unique].reduce((a, i) => a + mb(i), 0).toFixed(1), staleAnims,
    oldHeroKeys: keys.filter(k => /^hero(42)?-/.test(k) && k !== sheet && !k.startsWith(sheet + '-') && !k.startsWith('hero42-' + art + '-')),
    middleKeys: keys.filter(k => /-strip$/.test(k) || (/^raw-/.test(k) && k !== 'raw-floor' && !k.endsWith('-seamless'))),
  };
});

/* 職技、魔法、三種變身都實際跑一輪，回傳過程中用過的主角貼圖；任何一格指向已銷毀貼圖就記下來 */
const exercise = page => page.evaluate(() => {
  const s = battleScene, used = new Set(), broken = [];
  phaserGame.loop.sleep();
  let now = s.time.now;
  const step = (frames = 1) => {
    for (let i = 0; i < frames; i++) {
      phaserGame.step(now += 16, 16);
      const v = s.heroVisual;
      used.add(v.texture.key);
      if (v.frame.texture !== s.textures.get(v.texture.key) || !v.frame.source?.image?.width) broken.push(v.texture.key);
    }
  };
  s.mobs.clear(true, true);
  s.fxHitstop = () => {};
  const magicUsed = new Set();
  const reset = () => {
    s.hurtUntil = 0; s.atkPoseUntil = 0; s.lockUntil = 0; s.magicReadyAt = 0; s.mana = 100;
    s.cast = null; s.dash = null; s.comboStage = -1;
  };
  for (let stage = 0; stage < 3; stage++) { reset(); s.lastAtk = -Infinity; s.startComboStage(stage); step(40); }
  reset(); step(5);
  let blinked = 0;
  const from = s.hero.x;
  s.startMagic(1);
  for (let i = 0; i < 100; i++) {
    step();
    if (s.cast) magicUsed.add(s.heroVisual.texture.key);
  }
  if (s.cfg.jobKey === 'mechanic') blinked = s.hero.x - from;
  reset(); step(30);
  if (s.cfg.jobKey === 'appraiser') {
    BattleInput.dash = true; BattleInput.dashTap = 1; step(40);
    BattleInput.dash = false; step(20);
  }
  for (const form of ['狼', '蝙蝠', '霧']) {
    reset(); s.transformCdUntilByForm = {}; s.lastTransformAt = 0;
    s.transform(form); step(30);
    s.revertForm('toggle'); step(30);
  }
  phaserGame.loop.wake();
  return { used: [...used], magicUsed: [...magicUsed], broken, blinked };
});

test('連續換角：舊角色貼圖與動畫釋放、每站 ≤210 MB、換回同角不成長、技能與變身正常', { timeout: 300000 }, async t => {
  const { page, errors, requests } = await open(t);
  const rows = [];
  for (const [job, gender] of [['appraiser', '男版'], ['mechanic', '男版'], ['builder', '男版'], ['mechanic', '女版'], ['appraiser', '女版'], ['appraiser', '男版']]) {
    requests.length = 0;
    await switchTo(page, job, gender);
    const row = await measure(page);
    rows.push(row);
    if (gender === '女版') {
      const run = await page.evaluate(() => {
        const s = battleScene, m = s.motion.run;
        return { key: m.key, file: m.file, n: m.n, stride: m.stride };
      });
      const isMechanic = job === 'mechanic';
      assert.deepEqual(run, {
        key: 'hero42-' + row.hero + '-run',
        file: `assets/hd65/hero-${job}-f-run.webp`,
        n: isMechanic ? 30 : 32, stride: isMechanic ? 304 : 185,
      });
      assert.deepEqual(requests.filter(f => /^assets\/hd(?:42|49|50|51|65|96\/hero)\/hero-.*-run(?:-v2)?\.webp$/.test(f)), [run.file.replace('hd65', 'hd96/hero')]);
    }
    assert.deepEqual(row.oldHeroKeys, [], row.hero);
    assert.deepEqual(row.staleAnims, [], row.hero);
    assert.deepEqual(row.middleKeys, [], row.hero + ' 中繼原圖要移除');
    assert.ok(row.totalMB <= 210, row.hero + ' ' + row.totalMB + ' MB');
    const old = requests.filter(f => /^assets\/hd(20|23)\/hero-/.test(f)).map(f => f.replace(/^.*hero-[a-z]+-[mf]-|\.webp$/g, ''));
    assert.deepEqual(old.sort(), [], row.hero + ' 只載需要的舊圖');

    const r = await exercise(page);
    const sheet = 'hero-' + row.hero;
    assert.deepEqual(r.broken, [], row.hero);
    for (const key of ['form-wolf-sheet', 'form-bat-sheet', 'form-mist-sheet']) assert.ok(r.used.includes(key), row.hero + ' ' + key);
    if (job === 'appraiser') {
      assert.deepEqual(r.magicUsed, ['hero42-' + row.hero + '-atk3'], row.hero + ' 星落全程用同一套法杖與袍裝');
      assert.ok(r.used.includes(sheet + '-charge'), row.hero + ' 聚氣 ' + r.used);
    }
    if (job === 'mechanic') {
      assert.ok(r.magicUsed.length && r.magicUsed.every(k => /^-atk[23]$/.test(k.replace('hero42-' + row.hero, ''))), row.hero + ' 瞬殺全程用同一套角色圖 ' + r.magicUsed); /* v94 橫掃接上挑 */
      assert.ok(r.blinked > 100, row.hero + ' 瞬殺 ' + r.blinked);
    }
  }
  assert.ok(Math.abs(rows.at(-1).totalMB - rows[0].totalMB) <= 5, rows[0].totalMB + ' → ' + rows.at(-1).totalMB);
  if (process.env.MEMORY_JSON) fs.writeFileSync(process.env.MEMORY_JSON, JSON.stringify(rows, null, 1));

  /* 探索 ↔ 戰鬥來回 5 次：不重載中繼圖、貼圖不成長 */
  const go = async mode => {
    await page.evaluate(mode => {
      window.lastHero = battleScene.hero;
      mode === 'battle' ? startBattle() : endBattle();
    }, mode);
    await page.waitForFunction(mode => battleScene?.hero && battleScene.hero !== window.lastHero &&
      battleScene.mode === mode && battleScene.kbReady && battleScene.hero.body.blocked.down, mode);
  };
  /* 戰鬥才用得到的信使 Boss 圖改成第一次進戰鬥才抓：先走一趟熱身，只准多抓這一張，之後 5 趟完全不成長、不再下載 */
  requests.length = 0;
  await go('battle'); await go('explore');
  /* 跳攻圖是起跳或進戰鬥時才抓、倒地圖在場面出來 1.2 秒後背景抓（v94），環境與怪物音效也在背景慢慢補，可能在這之前就抓過，所以有沒有都對；抓過以後不能再抓 */
  assert.deepEqual(requests.filter(f => f.startsWith('assets/') && !/^assets\/(bgm|sfx)\d+\//.test(f) && !/^assets\/hd-air\/hero-appraiser-m-attack\.webp$/.test(f) && f !== 'assets/hd94/hero-appraiser-m-down.webp'), ['assets/hd12/boss-messenger.webp']);
  const base = await measure(page);
  assert.ok(base.totalMB <= 210, '熱身後 ' + base.totalMB + ' MB');
  requests.splice(0, requests.length, ...requests.filter(f => /^assets\/(bgm|sfx)\d+\//.test(f)));
  for (let i = 0; i < 5; i++) for (const mode of ['battle', 'explore']) {
    await go(mode);
    const row = await measure(page);
    assert.ok(row.totalMB <= base.totalMB && row.count <= base.count, mode + i + ' ' + JSON.stringify([base.totalMB, row.totalMB, base.count, row.count]));
    assert.ok(await page.evaluate(() => battleScene.bgFar.displayTexture.key === 'raw-bg-far-seamless' &&
      battleScene.bgFore.displayTexture.key === 'raw-bg-fore-seamless'), '背景沿用拼好的圖，不退回色塊');
  }
  const songs = requests.filter(f => /^assets\/(bgm|sfx)\d+\//.test(f));
  assert.deepEqual(requests.filter(f => f.startsWith('assets/') && !songs.includes(f)), []);
  assert.equal(new Set(songs).size, songs.length, '每個聲音檔最多下載一次：' + songs);
  assert.deepEqual(errors, []);
});

const state = page => page.evaluate(() => ({
  title: !document.getElementById('scr-title').classList.contains('hidden'),
  ingame: sessionStorage.getItem('wangcheng-ingame'), booting: sessionStorage.getItem('wangcheng-booting'),
  save: !!sessionStorage.getItem('wangcheng-live'), continueOk: !document.getElementById('btnContinue').hidden,
}));
const stopped = { title: true, ingame: null, booting: null, save: true, continueOk: true };

test('重載斷路器：載入途中被重載、或 60 秒內第 2 次自動續玩，都停在主選單且保留存檔', { timeout: 180000 }, async t => {
  let stall = true;
  const { page, errors } = await open(t, { hold: file => stall && file === 'assets/hd922/hero-mechanic-m-hurt.webp' });
  /* 進場途中（素材還沒載完）就被重載 */
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('mechanic'); pickGender('男版'); startGame(); });
  await page.waitForFunction(() => phaserGame?.scene.getScene('Explore')?.load.isLoading());
  assert.equal(await page.evaluate(() => sessionStorage.getItem('wangcheng-booting')), '1');
  stall = false;
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  assert.deepEqual(await state(page), stopped);

  /* 使用者自己按「繼續」可以進場，進場成功後清掉旗標 */
  await page.click('#btnContinue');
  await page.waitForFunction(inGame);
  await page.waitForFunction(() => !sessionStorage.getItem('wangcheng-booting'));
  /* 一般重新整理：第一次自動續玩 */
  await page.reload();
  await page.waitForFunction(inGame);
  await page.waitForFunction(() => !sessionStorage.getItem('wangcheng-booting'));
  /* 緊接著第二次：停在主選單 */
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  assert.deepEqual(await state(page), stopped);

  /* 超過 60 秒就照常續玩 */
  await page.click('#btnContinue');
  await page.waitForFunction(inGame);
  await page.waitForFunction(() => !sessionStorage.getItem('wangcheng-booting'));
  await page.evaluate(() => sessionStorage.setItem('wangcheng-autoreload-at', String(Date.now() - 61000)));
  await page.reload();
  await page.waitForFunction(inGame);

  /* 沿用暫停中的場景（沒有載入）不可留下 booting */
  await page.waitForFunction(() => !enteringExplore);
  await page.evaluate(() => { backToTitle(); continueGame(); });
  await page.waitForFunction(() => battleActive && !phaserGame.scene.isPaused('Explore') && !sessionStorage.getItem('wangcheng-booting'));

  /* v56 繪圖環境遺失時自動重建並回到遊戲，不留下 booting */
  await page.evaluate(() => { window.lostGame = phaserGame; phaserGame.renderer.gl.getExtension('WEBGL_lose_context').loseContext(); });
  await page.waitForFunction(() => phaserGame && phaserGame !== window.lostGame && !gameLost());
  await page.waitForFunction(inGame);
  await page.waitForFunction(() => !sessionStorage.getItem('wangcheng-booting'));
  assert.deepEqual(errors, []);
});

test('HTTP 200 損毀 WebP 解碼失敗時仍補載舊圖並建立第二段動作', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    reqs.push(rel);
    if (rel === 'assets/hd96/hero/hero-builder-m-atk2.webp') {
      return route.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from('not-a-real-webp-12345') });
    }
    const file = path.join(__dirname, '..', rel);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ path: file });
  });
  await page.goto('http://localhost');
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); pickGender('男版'); startGame(); });
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down);
  const res = await page.evaluate(() => ({
    atk2IsNew: !!battleScene.motion.atk2?.isNew,
    atk2Key: battleScene.motion.atk2?.key,
    hasAttack2Sheet: !!battleScene.heroAttack2Sheet,
  }));
  await page.close();
  assert.deepEqual(errors, []);
  assert.equal(res.atk2IsNew, false);
  assert.equal(res.atk2Key, 'hero-builder-m-attack2-sheet');
  assert.equal(res.hasAttack2Sheet, true);
  assert.ok(reqs.includes('assets/hd23/hero-builder-m-attack2.webp'), '應補載舊 attack2 圖');
  assert.ok(reqs.includes('assets/hd20/hero-builder-m-attack.webp'), '應補載舊 attack 圖');
});
