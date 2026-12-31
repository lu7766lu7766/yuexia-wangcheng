/* v93.1 城堡大地圖走圖記憶體回歸測試（防止 iOS Safari 殺頁「重複發生問題」）。
   涵蓋：主幹／信使大廳（真按鍵走籠）／地圖室／畫廊 1..8／巨人 1..6 與換裝連星雙晶杖折返／
   城門前庭／守衛廳 square（本身峰值）／水道一／城樓一；
   全程監聽 webglcontextlost 與 addtexture 瞬態峰值（原始浮點數 <= 170 MiB）；
   載圖逾時防回填；以及抱姿圖延遲載入三情境（離房／連續搬運房／換角）。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
const MIME = {
  '.html': 'text/html;charset=utf-8', '.js': 'application/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

function startServer(t, delayMatch = null, delayMs = 0, blockMatch = null) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const f = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
    if (blockMatch && f.includes(blockMatch)) { res.writeHead(404); res.end(); return; }
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    if (delayMatch && f.includes(delayMatch)) setTimeout(() => fs.createReadStream(p).pipe(res), delayMs);
    else fs.createReadStream(p).pipe(res);
  });
  return new Promise(resolve => {
    srv.listen(0, '127.0.0.1', () => {
      t.after(() => srv.close());
      resolve(`http://127.0.0.1:${srv.address().port}/`);
    });
  });
}

async function waitPrefetch(page) {
  await page.waitForFunction(() => CastleRun.prefetched.size === 0, null, { timeout: 10000 });
}

async function hookProbes(page) {
  await page.evaluate(() => {
    window.__allTexPeak ??= { mb: 0, room: '', key: '', keys: 0 };
    window.__contextLost ??= 0;
    const cv = document.querySelector('canvas');
    if (cv && !cv.__lossHooked) {
      cv.__lossHooked = true;
      cv.addEventListener('webglcontextlost', () => { window.__contextLost++; });
    }
    const T = phaserGame?.textures || battleScene?.textures;
    if (T && !T.__addHooked) {
      T.__addHooked = true;
      const sample = key => {
        const keys = T.getTextureKeys();
        let bytes = 0;
        for (const k of keys) for (const src of T.get(k).source) bytes += src.width * src.height * 4;
        const mb = bytes / 1048576;
        if (mb > window.__allTexPeak.mb) {
          window.__allTexPeak = { mb, room: battleScene?.quest?.key || battleScene?.mode || 'boot', key: String(key || ''), keys: keys.length };
        }
      };
      T.on('addtexture', sample);
      sample('__init__');
    }
  });
}

async function measure(page) {
  await hookProbes(page);
  return page.evaluate(() => {
    const s = battleScene, T = s.textures, keys = T.getTextureKeys();
    let totalBytes = 0, canvasBytes = 0;
    for (const k of keys) {
      for (const src of T.get(k).source) {
        const bytes = src.width * src.height * 4;
        totalBytes += bytes;
        if (src.image instanceof HTMLCanvasElement) canvasBytes += bytes;
      }
    }
    const staleAnims = Object.values(s.anims.anims?.entries || {}).filter(a =>
      a.frames.some(f => !T.exists(f.textureKey) || f.frame.texture !== T.get(f.textureKey))).map(a => a.key);
    return {
      room: s.quest?.key || s.mode,
      zone: s.quest?.zoneId || null,
      texKeys: keys.length,
      totalMB: totalBytes / 1048576,
      canvasMB: canvasBytes / 1048576,
      hasBgFar: T.exists('bg-far') || T.exists('bg-mid'),
      hasSeamless: keys.some(k => /^raw-bg-.*-seamless$/.test(k)),
      hasFoeGargoyleBig: T.exists('foe-gargoyle'),
      staleKeysOther: keys.filter(k => /^(z-bg-|h-|m-|s-|r-|p-)/.test(k)),
      bgMix: keys.filter(k => k.startsWith('f-bgmix-')),
      giantBgs: keys.filter(k => k.startsWith('c1g-bg-')),
      dollCache: typeof dollImages !== 'undefined' ? dollImages.size : -1,
      staleAnims,
      prefetched: CastleRun.prefetched.size,
      magicSkin: s.magicSkin || '',
    };
  });
}

test('v93.1 城堡走圖：全線跨區、守衛廳 square、城樓一與換杖巨人折返 <=170 MiB', { timeout: 240000 }, async t => {
  const url = await startServer(t);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));

  await page.goto(url);
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect();
    pickJob('appraiser'); pickGender('女版');
    S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true;
    startGame();
  });
  await page.waitForFunction(() => !!phaserGame?.textures && !!document.querySelector('canvas'), null, { timeout: 15000 });
  await hookProbes(page);
  await page.waitForFunction(() => battleScene?.sys?.isActive() && battleScene?.quest?.key === 'trunk-hall' && battleScene?.kbReady, null, { timeout: 30000 });
  await page.waitForTimeout(2600);
  await waitPrefetch(page);
  await hookProbes(page);
  await page.evaluate(() => {
    window.__loadPeaks = [];
    const orig = Castle.ensureRoomTextures;
    Castle.ensureRoomTextures = async function (sc, rk) {
      const res = await orig.call(this, sc, rk);
      let totalBytes = 0;
      const keys = sc.textures.getTextureKeys();
      for (const k of keys) for (const src of sc.textures.get(k).source) totalBytes += src.width * src.height * 4;
      window.__loadPeaks.push({ room: rk, totalMB: totalBytes / 1048576, texKeys: keys.length });
      return res;
    };
  });
  const start = await measure(page);
  assert.ok(start.totalMB <= 170, `起始記憶體過高: ${start.totalMB.toFixed(3)} MiB`);
  assert.equal(start.hasBgFar, false, 'quest 模式不可建立 bg-far / bg-mid');
  assert.ok(start.dollCache <= 2, `loadSceneImage 不可洩漏到 dollImages: ${start.dollCache}`);
  const baseDollCache = start.dollCache;

  // 從底層大廳真實按方向鍵走到左側升降籠，進入信使大廳 hall-1（免受骷髏擊退干擾）
  await page.evaluate(() => { battleScene.invulnUntil = Infinity; });
  const hallCageX = await page.evaluate(() => Castle.openings('trunk-hall').find(o => o.to === 'hall-1').x);
  const startX = await page.evaluate(() => battleScene.hero.x);
  const moveKey = hallCageX < startX ? 'ArrowLeft' : 'ArrowRight';
  const dirSign = Math.sign(hallCageX - startX);
  await page.keyboard.down(moveKey);
  await page.waitForFunction(([tx, d]) => battleScene.quest.key === 'hall-1' || (battleScene.hero.x - tx) * d >= -25, [hallCageX, dirSign], { polling: 'raf', timeout: 15000 });
  await page.keyboard.up(moveKey);
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-1' && battleScene.kbReady && !battleScene.quest.busy, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await waitPrefetch(page);
  const hall1 = await measure(page);
  assert.ok(hall1.totalMB <= 170, `hall-1 穩態過高: ${hall1.totalMB.toFixed(3)} MiB`);

  const route = [
    ['trunk-hall', 'up'], ['trunk-west', 'left'], ['trunk-hall', 'right'], ['trunk-east', 'right'],
    ['map-1', 'right'], ['trunk-east', 'left'], ['trunk-upper', 'up'], ['trunk-east', 'down'],
    ['trunk-hall', 'left'], ['ch1-lift', 'down'], /* v95 深井的籠子只剩大廳這一台 */
    ['ch1-fork', 'down'],
    ['frames-1', 'right'], ['frames-2', 'right'], ['frames-3', 'right'], ['frames-4', 'right'],
    ['frames-5', 'right'], ['frames-6', 'right'], ['frames-7', 'up'], ['frames-8', 'right'],
    /* v95 拆掉畫廊的籠子：下到倒影展廳再上來，走環狀捷徑回前廳，才回得到岔路廳 */
    ['frames-r2', 'down'], ['frames-8', 'up'], ['frames-7', 'left'], ['frames-r1', 'left'], ['frames-2', 'down'], ['frames-1', 'left'],
    ['ch1-fork', 'left'],
    ['giant-1', 'left'], ['giant-2', 'right'], ['giant-3', 'right'], ['giant-4', 'right'],
    ['giant-5', 'right'], ['giant-6', 'right'], ['giant-5', 'left'], ['giant-4', 'left'],
  ];
  const seen = [hall1];
  for (const [to, dir] of route) {
    const moved = await page.evaluate(([to, dir]) => {
      const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
      if (!op) return 'NO_OP:' + r.key + '->' + to;
      if (op.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
      if (op.needRoute) r.routeBlock = () => '';
      if (r.ambushOn) { r.ambushOn = false; r.phase = 'explore'; }
      return Zones.edgeGo(r, to, op.dir || dir, op);
    }, [to, dir]);
    assert.equal(moved, true, `edgeGo ${to} 失敗: ${moved}`);
    await page.waitForFunction(to => battleScene?.quest?.key === to && !battleScene.quest.busy, to, { timeout: 15000 });
    await page.waitForTimeout(300);
    await waitPrefetch(page);
    const m = await measure(page);
    seen.push(m);
    assert.ok(m.totalMB <= 170, `${to} 記憶體過高: ${m.totalMB.toFixed(3)} MiB (keys=${m.texKeys}, giantBgs=${m.giantBgs.join(',')})`);
    assert.deepEqual(m.staleAnims, [], `${to} 有指向已銷毀貼圖的動畫`);
    assert.equal(m.dollCache, baseDollCache, `${to} dollImages 異常成長: ${baseDollCache} -> ${m.dollCache}`);
    assert.ok(m.bgMix.length <= 1, `${to} f-bgmix 累積: ${m.bgMix.join(',')}`);
    if (to.startsWith('frames-')) {
      assert.deepEqual(m.staleKeysOther, [], `${to} 殘留他區貼圖: ${m.staleKeysOther.slice(0, 10).join(',')}`);
    }
    if (to === 'giant-5') {
      assert.ok(m.giantBgs.length <= 2, `giant-5 同時保留太多巨人背景: ${m.giantBgs.join(',')}`);
    }
  }
  const giant = seen.find(x => x.room === 'giant-1');
  assert.deepEqual(giant.bgMix, [], '離開畫廊後 f-bgmix 必須清掉');
  assert.deepEqual(giant.staleKeysOther, [], '進入石巨人後不可殘留他區貼圖');

  // MF-1：換裝「連星雙晶杖」（w-appraiser-1）後於 giant-4 -> giant-5 -> giant-4 折返
  await page.evaluate(() => {
    if (!S.loot.own.includes('w-appraiser-1')) S.loot.own.push('w-appraiser-1');
    wearGear('w-appraiser-1', 'weapon');
    battleScene.applyGear();
  });
  await page.waitForTimeout(300);
  const staffG4 = await measure(page);
  assert.equal(staffG4.magicSkin, '-w-appraiser-1', '換連星雙晶杖後應生成染色法術 skin');
  assert.ok(staffG4.totalMB <= 170, `換杖後 giant-4 過高: ${staffG4.totalMB.toFixed(3)} MiB`);
  for (const to of ['giant-5', 'giant-4']) {
    const ok = await page.evaluate(to => {
      const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
      if (op.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
      return Zones.edgeGo(r, to, op.dir, op);
    }, to);
    assert.equal(ok, true, `換杖後往 ${to} 失敗`);
    await page.waitForFunction(to => battleScene?.quest?.key === to && !battleScene.quest.busy, to, { timeout: 15000 });
    await page.waitForTimeout(300);
    await waitPrefetch(page);
    const ms = await measure(page);
    seen.push(ms);
    assert.ok(ms.totalMB <= 170, `換杖後 ${to} 過高: ${ms.totalMB.toFixed(3)} MiB`);
  }

  // MF-1：城門前庭 -> 守衛廳 square（量測 square 本身！）-> 前庭 -> 水道一 -> 前庭 -> 城樓一
  await page.evaluate(() => {
    const w = zoneWorld('pro-01');
    for (const f of ['bridge', 'well-open', 'gate', 'engine3']) if (!w.solved.includes(f)) w.solved.push(f);
    return Zones.enter('court');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const court1 = await measure(page);
  assert.ok(court1.totalMB <= 170, `court 過高: ${court1.totalMB.toFixed(3)} MiB`);

  await page.evaluate(() => Zones.enter('square'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.kbReady, null, { timeout: 20000 })
    .catch(async e => {
      const st = await page.evaluate(() => ({ key: battleScene?.quest?.key, kb: battleScene?.kbReady, mode: battleScene?.mode, missing: battleScene?.missing, active: battleScene?.sys?.isActive() }));
      throw new Error(`${e.message} state=${JSON.stringify(st)} errs=${JSON.stringify(errors)}`);
    });
  await page.waitForTimeout(450);
  await waitPrefetch(page);
  const inSquare = await measure(page);
  assert.ok(inSquare.totalMB <= 170, `square 守衛廳本身過高: ${inSquare.totalMB.toFixed(3)} MiB`);

  await page.evaluate(() => Zones.enter('court'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  for (const to of ['water1', 'court', 'tower1']) {
    const ok = await page.evaluate(to => {
      const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
      if (op.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
      return Zones.edgeGo(r, to, op.dir, op);
    }, to);
    assert.equal(ok, true, `城門路線往 ${to} 失敗`);
    await page.waitForFunction(to => battleScene?.quest?.key === to && !battleScene.quest.busy, to, { timeout: 15000 });
    await page.waitForTimeout(300);
    await waitPrefetch(page);
    const mc = await measure(page);
    seen.push(mc);
    assert.ok(mc.totalMB <= 170, `${to} 記憶體過高: ${mc.totalMB.toFixed(3)} MiB`);
  }

  // 回 trunk-hall 確認 foe-gargoyle 大圖釋放
  await page.evaluate(() => Zones.enter('trunk-hall'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const afterGuard = await measure(page);
  assert.equal(afterGuard.hasFoeGargoyleBig, false, '離開 square 後 foe-gargoyle 大圖必須釋放');

  // 進 Boss 戰場再回 trunk-hall：raw-bg-*-seamless 須釋放
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.boss = 100; startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.kbReady, null, { timeout: 20000 });
  await page.evaluate(() => Zones.enter('trunk-hall'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const afterBoss = await measure(page);
  assert.equal(afterBoss.hasSeamless, false, '離開 Boss 回城堡後 raw-bg-*-seamless 必須釋放');
  assert.equal(afterBoss.hasBgFar, false, '離開 Boss 回城堡後 bg-far/bg-mid 不可殘留');

  // 回到有小怪的房間確認重建怪動畫正常
  await page.evaluate(() => { FOES.off = false; return Zones.enter('trunk-west'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-west' && battleScene.kbReady, null, { timeout: 20000 });
  await page.waitForTimeout(300);
  const back = await measure(page);
  assert.deepEqual(back.staleAnims, [], '回到 trunk-west 後不可有壞動畫');

  const loadPeaks = await page.evaluate(() => window.__loadPeaks);
  for (const reqRoom of ['hall-1', 'map-1', 'ch1-lift', 'frames-1', 'ch1-fork', 'giant-1']) {
    assert.ok(loadPeaks.some(p => p.room === reqRoom), `window.__loadPeaks 缺少預期跨區目的房: ${reqRoom}`);
  }
  const worstLoad = loadPeaks.reduce((a, b) => !a || b.totalMB > a.totalMB ? b : a, null);
  for (const p of loadPeaks) {
    assert.ok(p.totalMB <= 170, `${p.room} 載圖當下記憶體過高: ${p.totalMB.toFixed(3)} MiB (keys=${p.texKeys})`);
  }
  const allPeak = await page.evaluate(() => window.__allTexPeak);
  const ctxLost = await page.evaluate(() => window.__contextLost);
  assert.equal(ctxLost, 0, '不可發生 webglcontextlost');
  assert.ok(allPeak.mb <= 170, `addtexture 全程峰值過高: ${allPeak.mb.toFixed(3)} MiB (${allPeak.room}/${allPeak.key})`);
  const steadyMax = Math.max(start.totalMB, ...seen.map(x => x.totalMB), inSquare.totalMB, court1.totalMB, staffG4.totalMB, afterGuard.totalMB, afterBoss.totalMB);
  console.log(`castle-memory-v93 max MiB: ${steadyMax.toFixed(3)} square: ${inSquare.totalMB.toFixed(3)} allTexPeak: ${allPeak.mb.toFixed(3)} (${allPeak.room}/${allPeak.key}) transient max MiB: ${worstLoad.totalMB.toFixed(3)} (${worstLoad.room})`);
});

test('v93.1 載圖逾時後返回前房：延遲抵達的舊房貼圖不可回填', { timeout: 60000 }, async t => {
  const url = await startServer(t, 'bg-rift', 6800);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));

  await page.goto(url);
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect();
    pickJob('appraiser'); pickGender('女版');
    S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true;
    startGame();
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === 'ch1-lift');
    return Zones.edgeGo(r, 'ch1-lift', op.dir, op);
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-lift' && !battleScene.quest.busy, null, { timeout: 15000 });
  await page.evaluate(() => {
    const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === 'trunk-hall');
    return Zones.edgeGo(r, 'trunk-hall', op.dir, op);
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && !battleScene.quest.busy, null, { timeout: 15000 });
  await page.waitForTimeout(2600);
  const state = await page.evaluate(() => ({
    hasRift: battleScene.textures.exists('c1-bg-rift'),
    pending: typeof pendingSceneImages !== 'undefined' ? pendingSceneImages.size : -1,
  }));
  assert.equal(state.hasRift, false, '逾時並離開裂口後，c1-bg-rift 不可回填進貼圖庫');
  assert.equal(state.pending, 0, '延遲圖片完成後 pendingSceneImages 應清空');
});

test('v93.1 MF-2 抱姿延遲載入：離房不回填、連續搬運房正常載入、換角不回填', { timeout: 120000 }, async t => {
  const url = await startServer(t, 'hero-carry-appraiser-f.webp', 6800);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const boot = async () => {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => preloadState.done);
    await page.evaluate(async () => {
      await showSelect(); pickJob('appraiser'); pickGender('女版'); S.tutorialDone = true;
      for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
      for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
      S.teacher = true; startGame();
    });
    await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 30000 });
    return { page, errs };
  };

  // 1) giant-3 -> giant-2 -> giant-1（離開搬運房後延遲抵達不可回填）
  {
    const { page, errs } = await boot();
    await page.evaluate(() => Zones.enter('giant-3'));
    await page.waitForFunction(() => battleScene?.quest?.key === 'giant-3' && battleScene.kbReady, null, { timeout: 20000 });
    for (const to of ['giant-2', 'giant-1']) {
      await page.evaluate(to => {
        const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
        return Zones.edgeGo(r, to, op.dir, op);
      }, to);
      await page.waitForFunction(to => battleScene?.quest?.key === to && !battleScene.quest.busy, to, { timeout: 15000 });
    }
    await page.waitForTimeout(7400);
    assert.equal(await page.evaluate(() => battleScene.textures.exists('c1-carry-appraiser-f')), false, '離至非搬運房 giant-1 後不可回填抱姿圖');
    assert.deepEqual(errs, []);
    await page.close();
  }

  // 2) giant-3 -> giant-2（連續搬運房，仍須合法載入並切格）
  {
    const { page, errs } = await boot();
    await page.evaluate(() => Zones.enter('giant-3'));
    await page.waitForFunction(() => battleScene?.quest?.key === 'giant-3' && battleScene.kbReady, null, { timeout: 20000 });
    await page.evaluate(() => {
      const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === 'giant-2');
      return Zones.edgeGo(r, 'giant-2', op.dir, op);
    });
    await page.waitForFunction(() => battleScene?.quest?.key === 'giant-2' && !battleScene.quest.busy, null, { timeout: 15000 });
    await page.waitForFunction(() => battleScene.textures.exists('c1-carry-appraiser-f') && battleScene.textures.get('c1-carry-appraiser-f').has(4), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => battleScene.textures.exists('c1-carry-appraiser-f') && battleScene.textures.get('c1-carry-appraiser-f').has(4)), true, '連續搬運房 giant-3->giant-2 應合法完成載入');
    assert.deepEqual(errs, []);
    await page.close();
  }

  // 3) 載圖中途換角為 builder-m 進 trunk-hall（舊角抱姿不可回填）
  {
    const { page, errs } = await boot();
    await page.evaluate(() => Zones.enter('giant-3'));
    await page.waitForFunction(() => battleScene?.quest?.key === 'giant-3' && battleScene.kbReady, null, { timeout: 20000 });
    await page.evaluate(async () => {
      await showSelect(); pickJob('builder'); pickGender('男版'); S.tutorialDone = true;
      if (S.castle) { S.castle.zone = 'trunk'; S.castle.room = 'trunk-hall'; S.castle.entry = ''; }
      startGame();
    });
    await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.cfg?.sheet === 'hero-builder-m' && battleScene.kbReady, null, { timeout: 30000 });
    await page.waitForTimeout(7400);
    assert.equal(await page.evaluate(() => battleScene.textures.exists('c1-carry-appraiser-f')), false, '換角後舊角色抱姿圖不可回填');
    assert.deepEqual(errs, []);
    await page.close();
  }
});

test('v93.1 MF-4 Boss 缺圖備援：戰場釋放 v50、離場釋放舊動作與來源圖，進 square <=170 MiB', { timeout: 120000 }, async t => {
  const url = await startServer(t, null, 0, 'boss-messenger-charge.webp');
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));

  await page.goto(url);
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect(); pickJob('appraiser'); pickGender('女版'); S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true;
    startGame();
  });
  await page.waitForFunction(() => !!phaserGame?.textures && !!document.querySelector('canvas'), null, { timeout: 15000 });
  await hookProbes(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 30000 });
  await page.evaluate(() => {
    if (!S.loot.own.includes('w-appraiser-1')) S.loot.own.push('w-appraiser-1');
    wearGear('w-appraiser-1', 'weapon');
    battleScene.applyGear();
    S.lit = ROOMS.map(r => r.id); S.boss = 100; startBossBattle();
  });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.kbReady, null, { timeout: 20000 });
  const inBoss = await measure(page);
  assert.equal(inBoss.magicSkin, '-w-appraiser-1', 'MF-4 須真實換裝連星雙晶杖並生成染色 skin');
  const bossFlags = await page.evaluate(() => {
    const T = battleScene.textures;
    return {
      hasMotion: T.exists('boss-idle-motion'),
      hasV50: ['idle', 'throw', 'charge', 'kneel'].filter(n => T.exists(`boss-${n}-v50`)),
      hasSrc: T.exists('boss-messenger'),
    };
  });
  assert.equal(bossFlags.hasMotion, true, '缺圖備援應建立 boss-idle-motion');
  assert.deepEqual(bossFlags.hasV50, [], '缺圖備援應立即釋放所有 v50 貼圖');
  assert.equal(bossFlags.hasSrc, false, '建完 motion sheet 後應釋放 boss-messenger');
  assert.ok(inBoss.totalMB <= 170, `缺圖 Boss 戰場過高: ${inBoss.totalMB.toFixed(3)} MiB`);

  await page.evaluate(() => Zones.enter('trunk-hall'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const inHall = await measure(page);
  const hallLeft = await page.evaluate(() => ['boss-messenger', ...['idle', 'attack', 'hurt', 'die'].map(a => `boss-${a}-motion`)].filter(k => battleScene.textures.exists(k)));
  assert.deepEqual(hallLeft, [], `離開缺圖 Boss 後不可殘留舊圖: ${hallLeft.join(',')}`);
  assert.deepEqual(inHall.staleAnims, [], '離開缺圖 Boss 後不可有壞動畫');

  await page.evaluate(() => Zones.enter('square'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.kbReady, null, { timeout: 20000 });
  await page.waitForTimeout(450);
  await waitPrefetch(page);
  const inSq = await measure(page);
  const allPeak = await page.evaluate(() => window.__allTexPeak);
  const ctxLost = await page.evaluate(() => window.__contextLost);
  assert.ok(inSq.totalMB <= 170, `缺圖 Boss 後 square 過高: ${inSq.totalMB.toFixed(3)} MiB`);
  assert.equal(ctxLost, 0, '不可發生 webglcontextlost');
  assert.ok(allPeak.mb <= 170, `MF-4 addtexture 峰值過高: ${allPeak.mb.toFixed(3)} MiB (${allPeak.room}/${allPeak.key})`);
  console.log(`MF-4 bossFallback=${inBoss.totalMB.toFixed(3)} square=${inSq.totalMB.toFixed(3)} allTexPeak=${allPeak.mb.toFixed(3)} (${allPeak.room}/${allPeak.key})`);
});

test('v93.1 MF-5 獎勵戰 battle：finishBonus 回大地圖清舊動作與長廊素材，進 square <=170 MiB', { timeout: 120000 }, async t => {
  const url = await startServer(t);
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));

  await page.goto(url);
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect(); pickJob('appraiser'); pickGender('女版'); S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true;
    startGame();
  });
  await page.waitForFunction(() => !!phaserGame?.textures && !!document.querySelector('canvas'), null, { timeout: 15000 });
  await hookProbes(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 30000 });
  await page.evaluate(() => {
    if (!S.loot.own.includes('w-appraiser-1')) S.loot.own.push('w-appraiser-1');
    wearGear('w-appraiser-1', 'weapon');
    battleScene.applyGear();
    startBattle();
  });
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.kbReady, null, { timeout: 20000 });
  const inBattle = await measure(page);
  assert.equal(inBattle.magicSkin, '-w-appraiser-1', 'MF-5 須真實換裝連星雙晶杖並生成染色 skin');
  const battleFlags = await page.evaluate(() => ({
    hasSrc: battleScene.textures.exists('boss-messenger'),
    doors: ['door-lit', 'door-boss', 'sign-stone'].filter(k => battleScene.textures.exists(k)),
  }));
  assert.equal(battleFlags.hasSrc, false, '獎勵戰建完 motion sheet 後應釋放 boss-messenger');
  assert.deepEqual(battleFlags.doors, [], `大地圖獎勵戰不可載入長廊門與告示牌: ${battleFlags.doors.join(',')}`);
  assert.ok(inBattle.totalMB <= 170, `獎勵戰過高: ${inBattle.totalMB.toFixed(3)} MiB`);

  await page.evaluate(() => { battleScene.dead = false; finishBonus(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const inHall = await measure(page);
  const hallLeft = await page.evaluate(() => ['boss-messenger', 'door-lit', 'door-boss', 'sign-stone', 'raw-bg-far-seamless', 'raw-bg-mid-seamless', 'raw-bg-fore-seamless', ...['idle', 'attack', 'hurt', 'die'].map(a => `boss-${a}-motion`)].filter(k => battleScene.textures.exists(k)));
  assert.deepEqual(hallLeft, [], `獎勵戰回大地圖不可殘留舊素材: ${hallLeft.join(',')}`);
  assert.deepEqual(inHall.staleAnims, [], '獎勵戰回大地圖不可有壞動畫');

  await page.evaluate(() => Zones.enter('square'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.kbReady, null, { timeout: 20000 });
  await page.waitForTimeout(450);
  await waitPrefetch(page);
  const inSq = await measure(page);
  assert.ok(inSq.totalMB <= 170, `獎勵戰後 square 過高: ${inSq.totalMB.toFixed(3)} MiB`);

  // square -> startBattle() -> finishBonus()（須釋放大張守衛圖 foe-gargoyle）
  await page.evaluate(() => startBattle());
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.kbReady, null, { timeout: 20000 });
  const sqBattle = await measure(page);
  assert.equal(await page.evaluate(() => battleScene.textures.exists('foe-gargoyle')), false, 'square 進獎勵戰須釋放 foe-gargoyle 大圖');
  assert.ok(sqBattle.totalMB <= 170, `square 進獎勵戰過高: ${sqBattle.totalMB.toFixed(3)} MiB`);
  await page.evaluate(() => { battleScene.dead = false; finishBonus(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);

  // giant-1 -> startBattle() -> finishBonus() -> giant-1（須釋放第 1 章小怪 foe-boneguard-s / foe-rollbug-s）
  await page.evaluate(() => Zones.enter('giant-1'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-1' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  assert.equal(await page.evaluate(() => battleScene.textures.exists('foe-boneguard-s') && battleScene.textures.exists('foe-rollbug-s')), true, 'giant-1 須先載入兩隻第 1 章小怪');
  await page.evaluate(() => startBattle());
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.kbReady, null, { timeout: 20000 });
  const g1Battle = await measure(page);
  const g1Left = await page.evaluate(() => ['foe-boneguard-s', 'foe-rollbug-s', 'foe-gargoyle'].filter(k => battleScene.textures.exists(k)));
  assert.deepEqual(g1Left, [], `giant-1 進獎勵戰須釋放非獎勵戰小怪: ${g1Left.join(',')}`);
  assert.ok(g1Battle.totalMB <= 170, `giant-1 進獎勵戰過高: ${g1Battle.totalMB.toFixed(3)} MiB`);
  await page.evaluate(() => { battleScene.dead = false; finishBonus(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-1' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const g1Back = await measure(page);
  assert.deepEqual(g1Back.staleAnims, [], 'giant-1 回房後不可有壞動畫');
  const allPeak = await page.evaluate(() => window.__allTexPeak);
  const ctxLost = await page.evaluate(() => window.__contextLost);
  assert.equal(ctxLost, 0, '不可發生 webglcontextlost');
  assert.ok(allPeak.mb <= 170, `MF-5 addtexture 峰值過高: ${allPeak.mb.toFixed(3)} MiB (${allPeak.room}/${allPeak.key})`);
  console.log(`MF-5 battle=${inBattle.totalMB.toFixed(3)} square=${inSq.totalMB.toFixed(3)} sqBattle=${sqBattle.totalMB.toFixed(3)} g1Battle=${g1Battle.totalMB.toFixed(3)} allTexPeak=${allPeak.mb.toFixed(3)} (${allPeak.room}/${allPeak.key})`);
});

test('v93.1 P1-01 跨場景預抓延遲回填：battle 載入期抵達之 z-bg-rampart 不可回填，返城後正常載入', { timeout: 120000 }, async t => {
  const gates = {};
  const makeGate = key => {
    let release, hit;
    const reached = new Promise(r => { hit = r; });
    const wait = new Promise(r => { release = r; });
    gates[key] = { reached, wait, release, hit, count: 0 };
  };
  makeGate('bg/rampart.webp');
  makeGate('boss-messenger.webp');
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const f = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const gKey = Object.keys(gates).find(k => f.includes(k));
    if (gKey && gates[gKey].count === 0) {
      const g = gates[gKey];
      g.count++;
      g.hit();
      g.wait.then(() => {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
        fs.createReadStream(p).pipe(res);
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  const url = await new Promise(resolve => {
    srv.listen(0, '127.0.0.1', () => { t.after(() => srv.close()); resolve(`http://127.0.0.1:${srv.address().port}/`); });
  });

  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));

  await page.goto(url);
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => {
    await showSelect(); pickJob('appraiser'); pickGender('女版'); S.tutorialDone = true;
    for (const k of ['wolf', 'mist', 'bat', 'airJump']) grantAbility(k, 'test');
    for (const z of Object.values(Castle.zones)) z.legacyDefaultOpen = true;
    S.teacher = true;
    startGame();
  });
  await page.waitForFunction(() => !!phaserGame?.textures && !!document.querySelector('canvas'), null, { timeout: 15000 });
  await hookProbes(page);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 30000 });
  await page.evaluate(() => {
    if (!S.loot.own.includes('w-appraiser-1')) S.loot.own.push('w-appraiser-1');
    wearGear('w-appraiser-1', 'weapon');
    battleScene.applyGear();
    return Zones.enter('bridge');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'bridge' && battleScene.kbReady, null, { timeout: 20000 });
  await gates['bg/rampart.webp'].reached;

  await page.evaluate(() => {
    window.__oldBridge = battleScene.quest;
    startBattle();
  });
  await gates['boss-messenger.webp'].reached;
  const mid = await page.evaluate(() => ({
    oldDisposed: !!window.__oldBridge?._disposed,
    cfgMode: phaserGame.scene.getScene('Explore')?.cfg?.mode || '',
  }));
  assert.equal(mid.oldDisposed, true, '切入 battle 載入期後原 bridge 房間須已 disposed');
  assert.equal(mid.cfgMode, 'battle', '新場景須已進入 battle 載入階段');

  gates['bg/rampart.webp'].release();
  await page.waitForTimeout(300);
  gates['boss-messenger.webp'].release();

  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.kbReady, null, { timeout: 20000 });
  const inBattle = await measure(page);
  assert.equal(inBattle.magicSkin, '-w-appraiser-1', 'P1-01 須真實換裝連星雙晶杖');
  assert.equal(await page.evaluate(() => battleScene.textures.exists('z-bg-rampart')), false, '載入期抵達之 z-bg-rampart 不可回填進 battle');
  assert.ok(inBattle.totalMB <= 170, `battle 過高: ${inBattle.totalMB.toFixed(3)} MiB`);

  await page.evaluate(() => { battleScene.dead = false; finishBonus(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'bridge' && battleScene.kbReady, null, { timeout: 20000 });
  await page.evaluate(() => Zones.enter('rampart'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'rampart' && battleScene.kbReady, null, { timeout: 20000 });
  await waitPrefetch(page);
  const inNext = await measure(page);
  assert.equal(await page.evaluate(() => battleScene.textures.exists('z-bg-rampart')), true, '返回後進入 rampart 須正常載入 z-bg-rampart');
  assert.deepEqual(inNext.staleAnims, [], '進入 rampart 後不可有壞動畫');
  const allPeak = await page.evaluate(() => window.__allTexPeak);
  const ctxLost = await page.evaluate(() => window.__contextLost);
  assert.equal(ctxLost, 0, '不可發生 webglcontextlost');
  assert.ok(allPeak.mb <= 170, `P1-01 addtexture 峰值過高: ${allPeak.mb.toFixed(3)} MiB (${allPeak.room}/${allPeak.key})`);
  console.log(`P1-01 battle=${inBattle.totalMB.toFixed(3)} court=${inNext.totalMB.toFixed(3)} allTexPeak=${allPeak.mb.toFixed(3)} (${allPeak.room}/${allPeak.key})`);
});
