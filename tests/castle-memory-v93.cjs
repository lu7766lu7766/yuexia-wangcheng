/* v93.1 城堡大地圖走圖記憶體回歸測試（防止 iOS Safari 殺頁「重複發生問題」）。
   重點：跨區預抓只暖 HTTP 快取不進 GPU；換房清掉舊區／他房背景／動態畫布／不需要的小怪；
   loadSceneImage 不再永久塞進 dollImages；quest 模式不建 bg-far/bg-mid 畫布；回到有怪的房間不崩潰。 */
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

function startServer(t) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const f = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise(resolve => {
    srv.listen(0, '127.0.0.1', () => {
      t.after(() => srv.close());
      resolve(`http://127.0.0.1:${srv.address().port}/`);
    });
  });
}

async function measure(page) {
  return page.evaluate(() => {
    const s = battleScene, T = s.textures, keys = T.getTextureKeys();
    let totalMB = 0, canvasMB = 0;
    for (const k of keys) {
      for (const src of T.get(k).source) {
        const mb = src.width * src.height * 4 / 1048576;
        totalMB += mb;
        if (src.image instanceof HTMLCanvasElement) canvasMB += mb;
      }
    }
    const staleAnims = Object.values(s.anims.anims?.entries || {}).filter(a =>
      a.frames.some(f => !T.exists(f.textureKey) || f.frame.texture !== T.get(f.textureKey))).map(a => a.key);
    return {
      room: s.quest?.key || s.mode,
      zone: s.quest?.zoneId || null,
      texKeys: keys.length,
      totalMB: +totalMB.toFixed(1),
      canvasMB: +canvasMB.toFixed(1),
      hasBgFar: T.exists('bg-far') || T.exists('bg-mid'),
      hasSeamless: keys.some(k => /^raw-bg-.*-seamless$/.test(k)),
      hasFoeGargoyleBig: T.exists('foe-gargoyle'),
      staleKeysOther: keys.filter(k => /^(z-bg-|h-|m-|s-|r-|p-)/.test(k)),
      bgMix: keys.filter(k => k.startsWith('f-bgmix-')),
      dollCache: typeof dollImages !== 'undefined' ? dollImages.size : -1,
      staleAnims,
      prefetched: CastleRun.prefetched.size,
    };
  });
}

test('v93.1 城堡走圖：最重角色跨區走 14 房、貼圖不累積、無洩漏與壞動畫', { timeout: 180000 }, async t => {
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
  await page.waitForFunction(() => battleScene?.sys?.isActive() && battleScene?.quest?.key === 'trunk-hall' && battleScene?.kbReady, null, { timeout: 30000 });
  // 等待 loadWhenIdle 與背景預熱完成
  await page.waitForTimeout(2600);
  await page.evaluate(() => {
    window.__loadPeaks = [];
    const orig = Castle.ensureRoomTextures;
    Castle.ensureRoomTextures = async function (sc, rk) {
      const res = await orig.call(this, sc, rk);
      let totalMB = 0;
      const keys = sc.textures.getTextureKeys();
      for (const k of keys) {
        for (const src of sc.textures.get(k).source) totalMB += src.width * src.height * 4 / 1048576;
      }
      window.__loadPeaks.push({ room: rk, totalMB: +totalMB.toFixed(1), texKeys: keys.length });
      return res;
    };
  });
  const start = await measure(page);
  assert.ok(start.totalMB <= 170, `起始記憶體過高: ${start.totalMB} MB`);
  assert.equal(start.hasBgFar, false, 'quest 模式不可建立 bg-far / bg-mid');
  assert.ok(start.dollCache <= 2, `loadSceneImage 不可洩漏到 dollImages: ${start.dollCache}`);
  const baseDollCache = start.dollCache;

  // 經由真實 Zones.edgeGo 走訪主幹 → 畫廊 1..8（含 carry 房與 f-bgmix 動態畫布）
  const route = [
    ['trunk-west', 'left'], ['trunk-hall', 'right'], ['trunk-east', 'right'], ['trunk-upper', 'up'],
    ['trunk-east', 'down'], ['ch1-lift', 'down'], ['ch1-fork', 'down'],
    ['frames-1', 'right'], ['frames-2', 'right'], ['frames-3', 'right'], ['frames-4', 'right'],
    ['frames-5', 'right'], ['frames-6', 'right'], ['frames-7', 'up'], ['frames-8', 'right'],
  ];
  const seen = [];
  for (const [to, dir] of route) {
    const moved = await page.evaluate(([to, dir]) => {
      const r = battleScene.quest, op = Castle.openings(r.key).find(o => o.to === to);
      if (!op) return 'NO_OP:' + r.key + '->' + to;
      // 測試路線跳過解謎鎖與能力障礙，只驗證多房貼圖切換與記憶體清理
      if (op.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
      if (op.needRoute) r.routeBlock = () => '';
      return Zones.edgeGo(r, to, dir, op);
    }, [to, dir]);
    assert.equal(moved, true, `edgeGo ${to} 失敗: ${moved}`);
    await page.waitForFunction(to => battleScene?.quest?.key === to && !battleScene.quest.busy, to, { timeout: 15000 });
    await page.waitForTimeout(450);
    const m = await measure(page);
    seen.push(m);
    assert.ok(m.totalMB <= 170, `${to} 記憶體過高: ${m.totalMB} MB (keys=${m.texKeys})`);
    assert.ok(m.texKeys <= 130, `${to} 貼圖數量過高: ${m.texKeys}`);
    assert.deepEqual(m.staleAnims, [], `${to} 有指向已銷毀貼圖的動畫`);
    assert.equal(m.dollCache, baseDollCache, `${to} dollImages 異常成長: ${baseDollCache} -> ${m.dollCache}`);
    assert.ok(m.bgMix.length <= 1, `${to} f-bgmix 累積: ${m.bgMix.join(',')}`);
    if (to.startsWith('frames-')) {
      assert.deepEqual(m.staleKeysOther, [], `${to} 殘留他區貼圖: ${m.staleKeysOther.slice(0, 10).join(',')}`);
    }
  }
  // 回到岔路廳再走進石巨人（解開測試捷徑鎖，實測 frames-8 -> ch1-fork -> giant-1 跨區 edgeGo 釋放）
  await page.evaluate(() => {
    const r = battleScene.quest;
    const op = Castle.openings(r.key).find(o => o.to === 'ch1-fork');
    if (op?.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
    if (op) return Zones.edgeGo(r, 'ch1-fork', op.dir, op);
    return Zones.enter('ch1-fork');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-fork', null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const r = battleScene.quest;
    const op = Castle.openings(r.key).find(o => o.to === 'giant-1');
    if (op?.need && !zoneWorld(r.zoneId).solved.includes(op.need)) zoneWorld(r.zoneId).solved.push(op.need);
    if (op) return Zones.edgeGo(r, 'giant-1', op.dir, op);
    return Zones.enter('giant-1');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'giant-1', null, { timeout: 15000 });
  await page.waitForTimeout(450);
  const giant = await measure(page);
  assert.deepEqual(giant.bgMix, [], '離開畫廊後 f-bgmix 必須清掉');
  assert.deepEqual(giant.staleKeysOther, [], '進入石巨人後不可殘留他區貼圖');
  assert.ok(giant.totalMB <= 170, `giant-1 記憶體過高: ${giant.totalMB} MB`);

  // 進守衛房 square 再回 trunk-hall：foe-gargoyle 大圖須釋放
  await page.evaluate(() => Zones.enter('square'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'square' && battleScene.kbReady, null, { timeout: 20000 });
  await page.evaluate(() => Zones.enter('trunk-hall'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
  const afterGuard = await measure(page);
  assert.equal(afterGuard.hasFoeGargoyleBig, false, '離開 square 後 foe-gargoyle 大圖必須釋放');

  // 進 Boss 戰場再回 trunk-hall：raw-bg-*-seamless 須釋放
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.boss = 100; startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.kbReady, null, { timeout: 20000 });
  await page.evaluate(() => Zones.enter('trunk-hall'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.kbReady, null, { timeout: 20000 });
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
  const worstLoad = loadPeaks.reduce((a, b) => !a || b.totalMB > a.totalMB ? b : a, null);
  for (const p of loadPeaks) {
    assert.ok(p.totalMB <= 170, `${p.room} 載圖當下記憶體過高: ${p.totalMB} MB (keys=${p.texKeys})`);
  }
  console.log('castle-memory-v93 max MB:', Math.max(start.totalMB, ...seen.map(x => x.totalMB), giant.totalMB, afterGuard.totalMB, afterBoss.totalMB),
    'max keys:', Math.max(start.texKeys, ...seen.map(x => x.texKeys), giant.texKeys),
    'transient max MB:', worstLoad ? `${worstLoad.totalMB} (${worstLoad.room}, keys=${worstLoad.texKeys})` : 'none');
});
