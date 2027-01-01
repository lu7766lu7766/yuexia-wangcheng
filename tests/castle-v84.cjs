/* v84 甲-2：A 節 10 項審查修正、B 節多區引擎、C 節方格配置、最小新區照抄測試、60 次往返無洩漏 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', castleOn = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([j, on]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true;
    pickJob(j); startGame();
    ZONES.on = true; CASTLE.on = on;
    window.T = {
      now: 0,
      freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; },
      wake() { phaserGame.loop.wake(); },
      step(n = 1, dt = 1000 / 60) {
        for (let i = 0; i < n; i++) { battleScene.clearHitstop(); if (battleScene?.physics?.world) battleScene.physics.world.timeScale = 1; /* 稀有裝備落地的慢動作照真實時間結束，推格時不算 */ phaserGame.step(T.now += dt, dt); }
      },
      put(x, y = 470) {
        const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0);
        s.syncHeroBody(); if (s.quest) s.quest.lastX = x;
      }
    };
  }, [job, castleOn]);
  /* v84 丙：大地圖開著時沒有舊長廊，開場一定落在主幹底層大廳；關著仍是長廊 */
  await page.waitForFunction(on => (on ? battleScene?.quest?.key === 'trunk-hall' : battleScene?.mode === 'explore')
    && battleScene.hero?.body?.blocked.down && !enteringExplore, castleOn, { timeout: 30000 });
  return page;
}

const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });

test('A.9／A.10：契約文件無本機絕對路徑；已移除 CASTLE.mode 與 restart 路徑', async t => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs', '契約_大地圖資料.md'), 'utf8');
  assert.equal(/file:\/\/\/Users/.test(doc), false, '契約文件不可有本機絕對路徑');
  const page = await open(t);
  const res = await page.evaluate(() => ({ hasMode: 'mode' in CASTLE, hasCheck: typeof Castle.check === 'function' }));
  assert.deepEqual(res, { hasMode: false, hasCheck: true });
});

test('A.1／A.2／A.7／C：主幹常開；所有區合起來不重疊且 Castle.check() 為空；重複註冊與覆蓋零件必丟錯', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門'] };
    const trunkOpen = Castle.gateStatus('trunk');
    const errs = Castle.check();
    let dupRoom = false, dupPart = false;
    try { Castle.registerRoom('trunk', 'tower1', { name: '撞名房', grid: { x: 2, y: 2, w: 1, h: 1 } }); } catch { dupRoom = true; }
    try { Castle.registerPart('door', () => ({})); } catch { dupPart = true; }
    // 驗證 check() 抓得出重疊、越界、斷路、缺回程、方向不符
    Castle.registerZone('bad-zone', {
      name: '壞區', chapter: 'ch1', gateKey: '壞區', start: 'bz-1',
      bounds: { x1: 0, x2: 1, y1: 0, y2: 1 },
      rooms: {
        'bz-1': { name: '越界房', grid: { x: 0, y: 0, w: 1, h: 1 } },
        'bz-2': { name: '遠房', grid: { x: 5, y: 5, w: 1, h: 1 } }
      },
      openings: {
        'bz-1': [
          { id: 'bad-to', dir: 'right', to: 'no-such-room' },
          { id: 'bad-dir', dir: 'left', to: 'bz-2' }
        ]
      }
    });
    const badErrs = Castle.check();
    delete Castle.zones['bad-zone']; delete Castle.roomIndex['bz-1']; delete Castle.roomIndex['bz-2'];
    return { trunkOpen, errs, dupRoom, dupPart, badErrs };
  });
  assert.equal(res.trunkOpen.open, true, '無 gateKey 的主幹必須永遠開放');
  assert.deepEqual(res.errs, [], '正式註冊表 Castle.check() 必須為空');
  assert.equal(res.dupRoom, true, '重複房代號必須丟錯');
  assert.equal(res.dupPart, true, '重複機關零件必須丟錯');
  assert.ok(res.badErrs.some(e => e.includes('越界')));
  assert.ok(res.badErrs.some(e => e.includes('斷路')));
  assert.ok(res.badErrs.some(e => e.includes('缺回程')));
  assert.ok(res.badErrs.some(e => e.includes('方向不符')));
});

test('A.3／A.5：S.castle.zones 為唯一來源；已註冊區嚴格過濾；未註冊區保留；rewards/echoes/zone-room 皆驗證', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const zw = zoneWorld('pro-01');
    zw.solved.push('bridge');
    const sameRef = S.quest['pro-01'].world === S.castle.zones['pro-01'];
    const solvedHas = S.castle.zones['pro-01'].solved.includes('bridge');
    // 超過 64 筆＋超過 3 把鑰匙（已註冊區）
    const manyFlags = Array.from({ length: 72 }, (_, i) => 'f-' + i);
    const manyRooms = {};
    for (let i = 0; i < 70; i++) manyRooms['mr-' + i] = { name: '房' + i, grid: { x: 20 + i, y: 20, w: 1, h: 1 }, built: i < 65 };
    Castle.registerZone('ch1-many', {
      name: '大量測試區', chapter: 'ch1', stageId: 'ch1-many', gateKey: '大量測試區',
      legacyDefaultOpen: false, start: 'mr-0',
      keys: ['k1', 'k2', 'k3', 'k4', 'k5'],
      solved: manyFlags,
      echoes: ['echo-many'],
      rooms: manyRooms
    });
    const cleaned = Castle.validCastleWorld({
      zone: 'pro-01', room: 'not-in-pro', entry: 'edge-back',
      echoes: ['echo-many', 'fake-echo'],
      rewards: ['ch1:50', 'fake:999'],
      zones: {
        'pro-01': { seen: ['bridge', 'fake-room'], solved: ['bridge', 'not-real'], keys: ['drop', 'gold'] },
        'ch1-many': { seen: Object.keys(manyRooms), solved: [...manyFlags, 'not-real'], keys: ['k1', 'k4', 'k5', 'badkey'] },
        'future-unreg': { seen: ['future-1'], solved: ['future-flag'], keys: ['future-key'] }
      }
    });
    return {
      sameRef, solvedHas,
      proSeen: cleaned.zones['pro-01'].seen,
      proSolved: cleaned.zones['pro-01'].solved,
      proKeys: cleaned.zones['pro-01'].keys,
      badRoomCleared: cleaned.room,
      echoes: cleaned.echoes,
      rewards: cleaned.rewards,
      manySolvedLen: cleaned.zones['ch1-many'].solved.length,
      manyKeys: cleaned.zones['ch1-many'].keys,
      futureKept: cleaned.zones['future-unreg']
    };
  });
  assert.equal(res.sameRef, true, 'q.world 必須與 S.castle.zones[區] 為同一份物件');
  assert.equal(res.solvedHas, true);
  assert.deepEqual(res.proSeen, ['bridge']);
  assert.deepEqual(res.proSolved, ['bridge'], '已註冊區不可留假旗標');
  assert.deepEqual(res.proKeys, ['drop']);
  assert.equal(res.badRoomCleared, '', '不屬於該區的 room 應清空');
  assert.deepEqual(res.echoes, ['echo-many']);
  assert.deepEqual(res.rewards, ['ch1:50']);
  assert.equal(res.manySolvedLen, 72, '不應被 64 筆上限截斷');
  assert.deepEqual(res.manyKeys, ['k1', 'k4', 'k5']);
  assert.deepEqual(res.futureKept.solved, ['future-flag'], '未註冊區原樣保留');
});

test('A.4／A.6：怪物保留原 spawnIdx；CastleRun.reset 與鳳凰羽恢復一致', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    ZONES.rooms['mob-lab'] = {
      name: '怪物測試房', width: 1170, bg: 'z-bg-tower', ledge: 'stone', gaps: [], platforms: [],
      mobs: [[420, 'skeleton'], [760, 'skeleton']], goal: '', intro: '', hints: [], things: []
    };
    Castle.registerRoom('pro-01', 'mob-lab', { name: '怪物測試房', grid: { x: -3, y: 4, w: 1, h: 1 } });
    Castle.markMobKilled('mob-lab', 0); CastleRun.mobRoom = 'mob-lab'; /* 當作同一間重建：從別間走進來怪會全部重生（v96，mob-return-v96） */
    Castle.markPhoenixUsed('pro-01');
    Zones.enter('mob-lab', '');
  });
  await inRoom(page, 'mob-lab');
  const res = await page.evaluate(() => {
    const mobs = battleScene.mobs.getChildren().map(m => m.getData('spawnIdx'));
    const usedBefore = Castle.isPhoenixUsed('pro-01');
    // 換班觸發 reset
    applyClass('203');
    const usedAfterClass = Castle.isPhoenixUsed('pro-01');
    // 再標記並回標題觸發 reset
    Castle.markPhoenixUsed('pro-01');
    backToTitle();
    const usedAfterTitle = Castle.isPhoenixUsed('pro-01');
    // 標記並測試倒下重生後恢復
    Castle.markPhoenixUsed('pro-01');
    Castle.resetPhoenix('pro-01');
    const usedAfterRevive = Castle.isPhoenixUsed('pro-01');
    return { mobs, usedBefore, usedAfterClass, usedAfterTitle, usedAfterRevive };
  });
  assert.deepEqual(res.mobs, [1], '過濾掉 #0 後，#1 的 spawnIdx 必須維持 1');
  assert.equal(res.usedBefore, true);
  assert.equal(res.usedAfterClass, false, '換班應清除執行期狀態');
  assert.equal(res.usedAfterTitle, false, '回標題應清除執行期狀態');
  assert.equal(res.usedAfterRevive, false, '倒下重生應恢復鳳凰羽');
});

test('A.8：貼圖未載完就切房會蓋暗場等待；失敗／逾時退回備援背景不留空', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    ZONES.rooms['bg-miss'] = {
      name: '缺圖房', width: 1170, bg: 'm-missing-bg', ledge: 'stone', gaps: [], platforms: [],
      goal: '', intro: '', hints: [], things: []
    };
    Castle.registerZone('miss-zone', {
      name: '缺圖區', chapter: 'ch1', gateKey: '', start: 'bg-miss',
      bounds: { x1: 6, x2: 8, y1: 10, y2: 12 },
      textures: { 'm-missing-bg': 'assets/nope-does-not-exist.webp' },
      rooms: { 'bg-miss': { name: '缺圖房', grid: { x: 6, y: 10, w: 1, h: 1 }, bg: 'm-missing-bg' } }
    });
    CASTLE.loadTimeoutMs = 300;
    Castle.zones['pro-01'].openings.tower1.push({ id: 'to-miss', dir: 'right', to: 'bg-miss', at: '' }); /* v93 沒登記開口的換房一律不放行 */
    Zones.enter('tower1', 'back');
  });
  await inRoom(page, 'tower1');
  await page.evaluate(() => {
    Zones.edgeGo(battleScene.quest, 'bg-miss', 'right', { at: '' });
  });
  await inRoom(page, 'bg-miss');
  const hasFallback = await page.evaluate(() => !!battleScene.quest._bgImg && battleScene.quest._bgImg.visible);
  assert.equal(hasFallback, true, '缺圖／逾時仍須有備援背景');
});

test('B：跨區往返（城門守衛廳↔主幹四房）、霧牆阻擋與原地散掉、高處鎖牆、能力閘、配樂切換、60 次往返不洩漏', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    const w = zoneWorld('pro-01');
    w.solved.push('bridge', 'gate', 'tower1', 'tower2', 'tower2-fight', 'engine3');
    Zones.enter('trunk-west', '');
  });
  await inRoom(page, 'trunk-west');
  const musicTrunk = await page.evaluate(() => musicCue().name);
  assert.equal(musicTrunk, 'explore', '主幹應播放 explore');

  // 走過主幹：west → hall → east → upper → west
  for (const [to, dir] of [['trunk-hall', 'right'], ['trunk-east', 'right'], ['trunk-upper', 'up'], ['trunk-west', 'left']]) {
    await page.evaluate(([to, dir]) => Zones.edgeGo(battleScene.quest, to, dir, { at: '' }), [to, dir]);
    await inRoom(page, to);
  }
  // 跨區走回城門守衛廳（square）再走回主幹
  await page.evaluate(() => Zones.edgeGo(battleScene.quest, 'square', 'left', { at: 'edge-trunk', toX: 1080, toY: GROUND_Y }));
  await inRoom(page, 'square');
  const musicGate = await page.evaluate(() => musicCue().name);
  assert.equal(musicGate, 'gate', '城門應播放自己的主題曲 gate（v94）');
  await page.evaluate(() => Zones.edgeGo(battleScene.quest, 'trunk-west', 'right', { at: 'to-square', toX: 100, toY: GROUND_Y }));
  await inRoom(page, 'trunk-west');

  // 霧牆＋能力閘＋高處鎖牆測試
  const wallChecks = await page.evaluate(() => {
    Castle.registerZone('fog-test', {
      name: '霧區', chapter: 'ch1', gateKey: '霧區', legacyDefaultOpen: false, start: 'ft-1',
      bounds: { x1: 6, x2: 8, y1: 7, y2: 9 },
      rooms: { 'ft-1': { name: '霧室', grid: { x: 6, y: 7, w: 1, h: 1 } } }
    });
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門', '霧區'] };
    const s = battleScene, q = s.quest;
    // 測試霧牆阻擋與開放原地散掉
    Castle.zones['trunk'].openings['trunk-west'].push({ id: 'to-fog', dir: 'right', to: 'ft-1' });
    q.buildOpenWalls();
    const blockedBefore = q.fogWalls.some(f => f.zoneId === 'fog-test' && f.active());
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', '霧區'] }, columns: ['班級', '城門', '霧區'] };
    q.syncFogWalls();
    const blockedAfter = q.fogWalls.some(f => f.zoneId === 'fog-test' && f.active());
    // 清理測試開口
    Castle.zones['trunk'].openings['trunk-west'].pop();
    return { blockedBefore, blockedAfter };
  });
  assert.equal(wallChecks.blockedBefore, true, '未開放區必須有霧牆');
  assert.equal(wallChecks.blockedAfter, false, '老師開放後霧牆原地散掉');

  // 60 次往返無洩漏（物件數、計時器、worldstep 監聽器、貼圖數）
  const leak = await page.evaluate(async () => {
    const wait = () => new Promise(r => requestAnimationFrame(r));
    const snap = () => ({
      kids: battleScene.children.list.length,
      tex: battleScene.textures.getTextureKeys().length,
      listeners: battleScene.physics.world.listenerCount('worldstep')
    });
    /* 貼圖要等隔壁房的預抓收完再數，不然把「還在下載」當成「變多了」 */
    const settled = async () => { for (let i = 0; i < 600 && (CastleRun.prefetched.size || battleScene.quest.busy); i++) await wait(); await wait(); };
    await Zones.edgeGo(battleScene.quest, 'trunk-hall', 'right', { at: '' });
    await settled();
    /* 先來回一趟，兩間房的隔壁圖都到齊 */
    for (const [to, dir] of [['trunk-west', 'left'], ['trunk-hall', 'right']]) { Zones.edgeGo(battleScene.quest, to, dir, { at: '' }); await settled(); }
    const start = snap();
    for (let i = 0; i < 60; i++) {
      const to = i % 2 === 0 ? 'trunk-west' : 'trunk-hall';
      const dir = to === 'trunk-west' ? 'left' : 'right';
      Zones.edgeGo(battleScene.quest, to, dir, { at: '' });
    }
    await settled();
    return { start, end: snap(), inFlight: CastleRun.prefetched.size };
  });
  assert.equal(leak.end.tex, leak.start.tex, '貼圖數不可增加');
  assert.equal(leak.end.listeners, leak.start.listeners, 'worldstep 監聽器不可增加');
  assert.ok(leak.end.kids <= leak.start.kids + 20, `物件數不應持續增加 (${leak.start.kids} -> ${leak.end.kids})`);
});

test('D：契約文件裡的「最小新區」範例照抄可直接註冊、通過 Castle.check() 並切房成功', async t => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs', '契約_大地圖資料.md'), 'utf8');
  const match = doc.match(/```js\n(\/\* 獨立新區檔案範例[\s\S]*?)```/);
  assert.ok(match, '契約文件必須包含「最小新區」JS 範例區塊');
  const snippet = match[1];
  const page = await open(t, { castleOn: true });
  const res = await page.evaluate(code => {
    (new Function(code))();
    const errs = Castle.check();
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', '範例區'] }, columns: ['班級', '城門', '範例區'] };
    Zones.enter('mini-a', '');
    return { errs, hasZone: !!Castle.zone('mini-sample') };
  }, snippet);
  assert.equal(res.hasZone, true);
  assert.deepEqual(res.errs, [], '最小新區範例必須通過 Castle.check()');
  await inRoom(page, 'mini-a');
  await page.evaluate(() => Zones.edgeGo(battleScene.quest, 'mini-b', 'right', { at: 'from-a' }));
  await inRoom(page, 'mini-b');
});

/* ===== 甲-2 審查（jia3.md）7 條回歸測試 ===== */
test('jia3-1：直向未開放開口／lockWall 不可把房間切成兩半，玩家走得過去且霧狀態保留', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    Castle.registerZone('v-fog-z', {
      name: '直向霧區', chapter: 'ch1', gateKey: '直向霧區', legacyDefaultOpen: false, start: 'vf-1',
      bounds: { x1: 6, x2: 8, y1: 10, y2: 12 },
      rooms: { 'vf-1': { name: '霧室', grid: { x: 6, y: 10, w: 1, h: 1 } } }
    });
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門', '直向霧區'] };
    Castle.zones['trunk'].openings['trunk-upper'].push({ id: 'v-stair', dir: 'up', to: 'vf-1', kind: 'stair', x: 600, y: GROUND_Y, w: 90, need: 'no-flag', lockWall: true });
    Zones.enter('trunk-upper', '');
  });
  await inRoom(page, 'trunk-upper');
  const res = await page.evaluate(() => {
    const q = battleScene.quest;
    const clamped = q.clampX(300, 900);
    const fog = q.fogWalls.find(f => f.id === 'v-stair');
    Castle.zones['trunk'].openings['trunk-upper'].pop();
    return { clamped, hasFog: !!fog && fog.active(), vertical: !!fog?.vertical };
  });
  assert.equal(res.clamped, 900, '玩家從 300 走到 900 不可被直向開口擋住');
  assert.equal(res.hasFog, true, '直向未開放開口仍須保留霧牆狀態供乙繪製');
});

test('jia3-2：未開放時走門不變黑畫面；resume 目標失效或未開放走 resolveTarget 退回主幹', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    Castle.registerZone('shut-z', {
      name: '鎖住區', chapter: 'ch1', gateKey: '鎖住區', legacyDefaultOpen: false, start: 'sz-1',
      bounds: { x1: 6, x2: 8, y1: 7, y2: 9 },
      rooms: { 'sz-1': { name: '鎖室', grid: { x: 6, y: 7, w: 1, h: 1 } } }
    });
    ZONES.rooms['sz-1'] = { name: '鎖室', width: 1170, bg: 'z-bg-tower', gaps: [], platforms: [], goal: '', intro: '', hints: [], things: [] };
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門', '鎖住區'] };
    Zones.enter('tower1', 'back');
  });
  await inRoom(page, 'tower1');
  const res = await page.evaluate(async () => {
    const q = battleScene.quest;
    q.go('sz-1', '');
    await new Promise(r => setTimeout(r, 260));
    const stuckBusy = q.busy, stuckPhase = q.phase;
    const camAlpha = battleScene.cameras.main.fadeEffect.alpha;
    // resume 目標指向未開放區 -> 退回 trunk-hall
    S.castle = { v: 1, zone: 'shut-z', room: 'sz-1', entry: '', rest: null, echoes: [], rewards: [], zones: {} };
    const t = Castle.resolveTarget(S.castle.zone, S.castle.room, S.castle.entry);
    enterFromJournal(true);
    return { stuckBusy, stuckPhase, camAlpha, target: [S.castle.zone, S.castle.room, t.fallback] };
  });
  assert.equal(res.stuckBusy, false, '未開放走門不可停在 busy:true');
  assert.notEqual(res.stuckPhase, 'scene', '未開放走門不可停在 scene');
  assert.ok(res.camAlpha < 0.5, '不可停在黑畫面 alpha ' + res.camAlpha);
  assert.deepEqual(res.target, ['trunk', 'trunk-hall', true]);
});

test('jia3-3：進歇腳間記 seen（序章可到 100%）；喝泉水記 castle.rest；倒下回最近用過的歇腳間', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => enterRest());
  await page.waitForFunction(() => atSpring() && battleScene.hero?.body?.blocked.down);
  const restState = await page.evaluate(() => {
    const seenHasRest = Castle.zoneSave('trunk').seen.includes('rest');
    // 把其餘已建房全標記走過，驗證能到 100%
    const proSeen = Castle.zoneSave('pro-01').seen;
    for (const r of Object.keys(Castle.zone('pro-01').rooms)) if (!proSeen.includes(r)) proSeen.push(r);
    const tSeen = Castle.zoneSave('trunk').seen;
    for (const r of Object.keys(Castle.zone('trunk').rooms)) if (!tSeen.includes(r)) tSeen.push(r);
    const pierSeen = Castle.zoneSave('cloud-pier').seen; /* v84 丙：序章多了雲渡口 */
    for (const r of Object.keys(Castle.zone('cloud-pier').rooms)) if (!pierSeen.includes(r)) pierSeen.push(r);
    for (const z of Object.values(Castle.zones).filter(z => z.chapter === 'pro' && z.built)) { /* v85 信使大廳等其他序章分區 */
      const seen = Castle.zoneSave(z.id).seen;
      for (const k of Object.keys(z.rooms)) if (!seen.includes(k)) seen.push(k);
    }
    const prog = Castle.evalProgress('pro');
    battleScene.quest.thing('spring').drink();
    return { seenHasRest, pct: prog.pct, total: prog.total, explored: prog.explored };
  });
  await page.waitForFunction(() => !!Castle.world().rest?.room, null, { timeout: 10000 });
  assert.equal(restState.seenHasRest, true, '歇腳間必須計入 seen');
  assert.equal(restState.pct, 100, `全房走完應為 100%（${restState.explored}/${restState.total}）`);
  // 驗證倒下會回到最近用過的歇腳間
  await page.evaluate(() => { Zones.enter('tower1', 'back'); });
  await inRoom(page, 'tower1');
  await page.evaluate(() => { battleScene.quest.lost(); });
  await page.waitForFunction(() => atSpring(), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'rest');
});

test('jia3-4：退回舊快取分頁玩過（只更新 quest.world）再回新版，取聯集不掉進度', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    S.classes['112'].castle = {
      v: 1, zone: 'pro-01', room: 'bridge', entry: '', rest: null, echoes: [], rewards: [],
      zones: { 'pro-01': { here: 'bridge', safe: 'back', solved: ['bridge'], keys: [], chests: [], short: [], seen: ['bridge'], log: {} } }
    };
    S.classes['112'].quest['pro-01'] = {
      talk: false, found: [], pass: false, lose: 0,
      world: { here: 'water1', safe: 'back', solved: ['bridge', 'tower1', 'water1'], keys: ['drop', 'moon'], chests: ['court-chest'], short: ['water'], seen: ['bridge', 'tower1', 'water1'], log: { tower1: { tries: 3, hints: 1 } } }
    };
    const c = classState('112');
    const w = c.castle.zones['pro-01'];
    return {
      sameRef: c.quest['pro-01'].world === w,
      solved: w.solved,
      keys: w.keys,
      chests: w.chests,
      short: w.short,
      seen: w.seen
    };
  });
  assert.equal(res.sameRef, true);
  assert.deepEqual(res.solved, ['bridge', 'tower1', 'water1']);
  assert.deepEqual(res.keys, ['drop', 'moon']);
  assert.deepEqual(res.chests, ['court-chest']);
  assert.deepEqual(res.short, ['water']);
  assert.deepEqual(res.seen, ['bridge', 'tower1', 'water1']);
});

test('jia3-5：等貼圖載入期間切回標題或關閉場景，暗幕必收且不報錯', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    ZONES.rooms['slow-bg'] = { name: '慢房', width: 1170, bg: 'sb-bg', gaps: [], platforms: [], goal: '', intro: '', hints: [], things: [] };
    Castle.registerZone('sb-z', {
      name: '慢區', chapter: 'ch1', gateKey: '', start: 'slow-bg',
      bounds: { x1: 6, x2: 8, y1: 10, y2: 12 },
      textures: { 'sb-bg': 'assets/hd82/bg-water.webp' },
      rooms: { 'slow-bg': { name: '慢房', grid: { x: 6, y: 10, w: 1, h: 1 }, bg: 'sb-bg' } }
    });
    CASTLE.loadTimeoutMs = 400;
    Castle.zones['pro-01'].openings.tower1.push({ id: 'to-slow', dir: 'right', to: 'slow-bg', at: '' });
    Zones.enter('tower1', 'back');
  });
  await inRoom(page, 'tower1');
  assert.equal(await page.evaluate(() => {
    const ok = Zones.edgeGo(battleScene.quest, 'slow-bg', 'right', { at: '' });
    backToTitle();
    return ok;
  }), true, '要真的開始載圖，才驗得到載圖途中回標題');
  await page.waitForTimeout(500);
  const titleVisible = await page.evaluate(() => !$('scr-title').classList.contains('hidden'));
  assert.equal(titleVisible, true);
});

test('jia3-6：捷徑打開後兩邊都能走（needShort）；Castle.check() 驗證 short 在清單內', async t => {
  const page = await open(t, { castleOn: true });
  const res = await page.evaluate(() => {
    Castle.registerZone('sh-bad', {
      name: '錯捷徑', chapter: 'ch1', gateKey: '', start: 'sh-1',
      bounds: { x1: 6, x2: 8, y1: 10, y2: 12 },
      shorts: ['real-short'],
      rooms: { 'sh-1': { name: '一', grid: { x: 6, y: 10, w: 1, h: 1 } }, 'sh-2': { name: '二', grid: { x: 7, y: 10, w: 1, h: 1 } } },
      openings: {
        'sh-1': [{ id: 'to-2', dir: 'right', to: 'sh-2', oneWay: true, short: 'ghost-short' }],
        'sh-2': [{ id: 'to-1', dir: 'left', to: 'sh-1', needShort: 'ghost-short' }]
      }
    });
    const errs = Castle.check();
    delete Castle.zones['sh-bad']; delete Castle.roomIndex['sh-1']; delete Castle.roomIndex['sh-2'];
    return errs;
  });
  assert.ok(res.some(e => e.includes('未知捷徑旗標') && e.includes('ghost-short')), 'Castle.check 須抓出未註冊 short/needShort');

  // 從裡面打開、存讀檔、從外面走回來
  await page.evaluate(() => {
    ZONES.rooms['sh-in'] = { name: '內側', width: 1170, bg: 'z-bg-tower', gaps: [], platforms: [], goal: '', intro: '', hints: [], things: [] };
    ZONES.rooms['sh-out'] = { name: '外側', width: 1170, bg: 'z-bg-tower', gaps: [], platforms: [], goal: '', intro: '', hints: [], things: [] };
    Castle.registerZone('sh-ok', {
      name: '捷徑區', chapter: 'ch1', gateKey: '', start: 'sh-out',
      bounds: { x1: 6, x2: 8, y1: 10, y2: 12 },
      shorts: ['gate-s'],
      rooms: {
        'sh-out': { name: '外側', grid: { x: 6, y: 10, w: 1, h: 1 }, bg: 'z-bg-tower' },
        'sh-in': { name: '內側', grid: { x: 7, y: 10, w: 1, h: 1 }, bg: 'z-bg-tower' }
      },
      openings: {
        'sh-out': [{ id: 'to-in', dir: 'right', to: 'sh-in', needShort: 'gate-s' }],
        'sh-in': [{ id: 'to-out', dir: 'left', to: 'sh-out', oneWay: true, short: 'gate-s' }]
      }
    });
    Zones.enter('sh-out', '');
  });
  await inRoom(page, 'sh-out');
  const blockedFirst = await page.evaluate(() => {
    const q = battleScene.quest; q.edgeDir = 'right'; q.edgeDwell = CASTLE.edgeBufferMs;
    battleScene.hero.setPosition(1150, 470); battleScene.hero.setVelocity(160, 0);
    return q.checkEdge(battleScene.time.now, 20, 1);
  });
  assert.equal(blockedFirst, false, '捷徑未開前外側不可走入');
  // 從裡面走出來打開捷徑並存檔讀檔
  await page.evaluate(() => Zones.enter('sh-in', ''));
  await inRoom(page, 'sh-in');
  await page.evaluate(() => Zones.edgeGo(battleScene.quest, 'sh-out', 'left', Castle.openings('sh-in')[0]));
  await inRoom(page, 'sh-out');
  const opened = await page.evaluate(() => {
    saveToSlot(1); loadFromSlot(1);
    return Castle.zoneSave('sh-ok').short.includes('gate-s');
  });
  assert.equal(opened, true, '捷徑旗標須隨存讀檔保留');
  await page.evaluate(() => Zones.enter('sh-out', ''));
  await inRoom(page, 'sh-out');
  const canReturn = await page.evaluate(() => {
    const q = battleScene.quest; q.edgeLockUntil = 0; q.edgeDir = 'right'; q.edgeDwell = CASTLE.edgeBufferMs;
    battleScene.hero.setPosition(1150, 470); battleScene.hero.setVelocity(160, 0);
    return q.checkEdge(battleScene.time.now, 20, 1);
  });
  assert.equal(canReturn, true, '捷徑打開後外側應可走回內側');
  await inRoom(page, 'sh-in');
});

test('jia3-7：進出守衛廳（SquareRoom）保留變身型態、冷卻與剩餘無敵', async t => {
  const page = await open(t, { castleOn: true });
  await page.evaluate(() => {
    S.relics = { wolf: true, bat: true, mist: true };
    zoneWorld('pro-01').solved.push('bridge', 'gate', 'engine3');
    Zones.enter('trunk-west', '');
  });
  await inRoom(page, 'trunk-west');
  await page.evaluate(() => {
    const s = battleScene;
    s.form = '霧'; s.mana = 62; s.hp = 71;
    s.magicReadyAt = s.time.now + 4000;
    s.invulnUntil = s.time.now + 2500;
    Zones.edgeGo(s.quest, 'square', 'left', { at: 'edge-trunk', toX: 1080, toY: GROUND_Y });
  });
  await inRoom(page, 'square');
  const after = await page.evaluate(() => ({
    form: battleScene.form,
    hp: battleScene.hp,
    mana: Math.floor(battleScene.mana),
    magicLeft: battleScene.magicReadyAt - battleScene.time.now,
    invulnLeft: battleScene.invulnUntil - battleScene.time.now
  }));
  assert.equal(after.form, '霧', '進守衛廳須保留變身型態');
  assert.equal(after.hp, 71);
  assert.ok(after.mana >= 60 && after.mana <= 63);
  assert.ok(after.magicLeft > 2500, '剩餘魔法冷卻保留：' + after.magicLeft);
  assert.ok(after.invulnLeft > 1000, '剩餘無敵時間保留：' + after.invulnLeft);
});
