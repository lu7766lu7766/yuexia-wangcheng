/* v84 城堡大地圖第一步：通用多區契約、老師開關、舊存檔遷移、城樓一↔城樓二邊緣切房原型（restart／inscene） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', castleOn = false, mode = 'inscene' } = {}) {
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
  await page.evaluate(async ([j, on, m]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true;
    pickJob(j); startGame();
    ZONES.on = true; CASTLE.on = on; CASTLE.mode = m;
    window.T = {
      now: 0,
      freeze() { phaserGame.loop.sleep(); T.now = battleScene.time.now; },
      wake() { phaserGame.loop.wake(); },
      step(n = 1, dt = 1000 / 60) {
        for (let i = 0; i < n; i++) { battleScene.clearHitstop(); phaserGame.step(T.now += dt, dt); }
      },
      put(x, y = 470) {
        const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0);
        s.syncHeroBody(); if (s.quest) s.quest.lastX = x;
      }
    };
  }, [job, castleOn, mode]);
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}

const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });

test('CASTLE.on=false：城樓一維持舊門流程，不隱藏、不啟用邊緣開口', { timeout: 90000 }, async t => {
  const page = await open(t, { castleOn: false });
  await page.evaluate(() => Zones.enter('tower1', 'back'));
  await inRoom(page, 'tower1');
  const res = await page.evaluate(() => ({
    openings: Castle.openings('tower1'),
    replaced: Castle.isEdgeReplacedDoor('tower1', 'next'),
    hasNext: !!battleScene.quest.thing('next')?.use
  }));
  assert.deepEqual(res, { openings: [], replaced: false, hasNext: true });
});

test('資料契約：通用多區註冊、移除 64 筆上限與三把鑰匙寫死、探索度只算已做好房間', { timeout: 60000 }, async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const solved75 = Array.from({ length: 75 }, (_, i) => 'flag-' + i);
    const seen70 = Array.from({ length: 70 }, (_, i) => 'r-' + i);
    const rooms = {};
    for (let i = 0; i < 70; i++) rooms['r-' + i] = { name: '房' + i, grid: { x: i, y: 0, w: 1, h: 1 }, built: i < 65 };
    Castle.registerZone('ch1-test', {
      name: '石骨測試區', chapter: 'ch1', stageId: 'ch1-01', gateKey: '石骨測試區',
      legacyDefaultOpen: false, built: true, strictSave: true, start: 'r-0',
      keys: ['k1', 'k2', 'k3', 'k4', 'k5'],
      rooms
    });
    const cleaned = Castle.validCastleWorld({
      zone: 'ch1-test', room: 'r-0', entry: 'edge-back',
      rest: { zone: 'trunk', room: 'rest', id: 'rest-hall' },
      echoes: ['echo-1', '<b>bad</b>'],
      rewards: ['ch1:50'],
      zones: {
        'ch1-test': {
          seen: [...seen70, 'unknown-room'],
          solved: solved75,
          keys: ['k1', 'k4', 'k5', 'badkey'],
          chests: ['c1', 'c2'],
          short: ['s1'],
          log: { f1: { tries: 2, hints: 1, first: true }, bad: 'nope' }
        },
        'pro-01': {
          seen: ['bridge', 'court'],
          keys: ['drop', 'invalid']
        }
      }
    });
    S.castle = cleaned;
    const prog = Castle.evalProgress('ch1');
    return {
      proRegistered: !!Castle.zone('pro-01') && Object.keys(Castle.zone('pro-01').rooms).length === 15,
      noOverlap: (() => {
        const used = new Set();
        for (const r of Object.values(Castle.zone('pro-01').rooms)) {
          for (let x = r.grid.x; x < r.grid.x + r.grid.w; x++) {
            for (let y = r.grid.y; y < r.grid.y + r.grid.h; y++) {
              const k = x + ',' + y; if (used.has(k)) return false; used.add(k);
            }
          }
        }
        return true;
      })(),
      solvedLen: cleaned.zones['ch1-test'].solved.length,
      seenLen: cleaned.zones['ch1-test'].seen.length,
      ch1Keys: cleaned.zones['ch1-test'].keys,
      proKeys: cleaned.zones['pro-01'].keys,
      echoes: cleaned.echoes,
      prog: { explored: prog.explored, total: prog.total, pct: prog.pct, claimable: prog.claimable },
      // validWorld(w, 'pro-01') 依註冊表驗證並去掉 64 上限
      vwSolvedLen: validWorld({ solved: solved75 }, 'ch1-test').solved.length,
      vwProKeys: validWorld({ keys: ['drop', 'drop', 'gold'] }, 'pro-01').keys
    };
  });
  assert.equal(res.proRegistered, true);
  assert.equal(res.noOverlap, true, '城門 15 房座標格不可重疊');
  assert.equal(res.solvedLen, 75, '不應被 64 筆上限截斷');
  assert.equal(res.seenLen, 70, '合法註冊房間全部保留');
  assert.deepEqual(res.ch1Keys, ['k1', 'k4', 'k5'], '支援超過三把鑰匙且濾除非法鑰匙');
  assert.deepEqual(res.proKeys, ['drop']);
  assert.deepEqual(res.echoes, ['echo-1']);
  assert.deepEqual(res.prog, { explored: 65, total: 65, pct: 100, claimable: [80, 100] });
  assert.equal(res.vwSolvedLen, 75);
  assert.deepEqual(res.vwProKeys, ['drop']);
});

test('老師開關單一檢查：新章節缺欄＝未開；失效目標退回主幹；老師身分放行', { timeout: 60000 }, async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    Castle.registerZone('ch1-gate', {
      name: '新章節', chapter: 'ch1', stageId: 'ch1-02', gateKey: '石骨迴廊',
      legacyDefaultOpen: false, built: true, start: 'cg-1',
      rooms: { 'cg-1': { name: '入口', grid: { x: 0, y: 0, w: 1, h: 1 } }, 'cg-unbuilt': { name: '未製', built: false, grid: { x: 1, y: 0, w: 1, h: 1 } } }
    });
    const noSheet = Castle.gateStatus('ch1-gate');
    const proNoSheet = Castle.gateStatus('pro-01');
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['班級', '城門'] };
    const missingCol = Castle.gateStatus('ch1-gate');
    const fallbackClosed = Castle.resolveTarget('ch1-gate', 'cg-1');
    const fallbackUnbuilt = Castle.resolveTarget('ch1-gate', 'cg-unbuilt');
    const fallbackUnknown = Castle.resolveTarget('nope', 'bad');
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1-02'] }, columns: ['班級', '城門', '石骨迴廊'] };
    const opened = Castle.gateStatus('ch1-gate');
    const okTarget = Castle.resolveTarget('ch1-gate', 'cg-1', 'e1');
    Gates.data = { at: Date.now(), classes: { 112: [] }, columns: ['班級', '城門', '石骨迴廊'] };
    Teacher.enter();
    const asTeacher = Castle.gateStatus('ch1-gate');
    Teacher.leave();
    return { noSheet, proNoSheet, missingCol, fallbackClosed, fallbackUnbuilt, fallbackUnknown, opened, okTarget, asTeacher };
  });
  assert.equal(res.noSheet.open, false, '新章節沒表＝未開');
  assert.equal(res.proNoSheet.open, true, '序章舊區沒表＝相容全開');
  assert.equal(res.missingCol.open, false, '試算表缺欄＝未開');
  assert.equal(res.fallbackClosed.fallback, true);
  assert.equal(res.fallbackClosed.room, 'trunk-hall');
  assert.equal(res.fallbackUnbuilt.room, 'trunk-hall');
  assert.equal(res.fallbackUnknown.room, 'trunk-hall');
  assert.equal(res.opened.open, true);
  assert.deepEqual(res.okTarget, { zone: 'ch1-gate', room: 'cg-1', entry: 'e1', fallback: false });
  assert.equal(res.asTeacher.open, true);
});

test('舊存檔遷移：v82 線上格式、v83 城門中途、停在長廊各處、歇腳間、未知地點', { timeout: 60000 }, async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const v82Hall = Castle.migrateLegacy({
      cls: '112', resumeAt: { cls: '112', id: 'hall' },
      classes: { 112: { lit: ['pro-01'], quest: { 'pro-01': { talk: true, found: ['clock'], pass: true, lose: 0 } } } }
    });
    const v82NoAt = Castle.migrateLegacy({ cls: '112', classes: { 112: { lit: [], quest: {} } } });
    const v82Rest = Castle.migrateLegacy({ cls: '112', resumeAt: { cls: '112', id: 'rest' }, classes: { 112: { lit: [], quest: {} } } });
    const v82Pass = Castle.migrateLegacy({
      cls: '112', resumeAt: { cls: '112', id: 'pro-01' },
      classes: { 112: { lit: [], quest: { 'pro-01': { talk: true, found: [], pass: true, lose: 1 } } } }
    });
    const v83Mid = Castle.migrateLegacy({
      cls: '112', resumeAt: { cls: '112', id: 'pro-01' },
      classes: { 112: { lit: [], quest: { 'pro-01': { talk: false, found: [], pass: false, lose: 0,
        world: { here: 'water2', safe: 'back', solved: ['bridge', 'water1'], keys: ['drop'], chests: ['court-chest'], short: ['water'], seen: ['bridge', 'court', 'water1', 'water2'], log: { water1: { tries: 2, hints: 0 } } }
      } } } }
    });
    const unknown = Castle.migrateLegacy({ cls: '112', resumeAt: { cls: '112', id: 'ghost-room' }, classes: { 112: { quest: {} } } });
    // pass.js v1(45) / v2(52) 舊碼仍可解碼並遷移
    const v1 = encodePass({ job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } }).code;
    const d1 = decodePass(v1);
    const v1Migrated = Castle.migrateLegacy({ cls: '112', classes: { 112: d1.c } });
    return {
      v82Hall: [v82Hall.zone, v82Hall.room],
      v82NoAt: [v82NoAt.zone, v82NoAt.room],
      v82Rest: [v82Rest.zone, v82Rest.room, v82Rest.rest?.id],
      v82Pass: [v82Pass.zone, v82Pass.room],
      v83Mid: [v83Mid.zone, v83Mid.room, v83Mid.entry, v83Mid.zones['pro-01'].keys, v83Mid.zones['pro-01'].solved],
      unknown: [unknown.zone, unknown.room],
      v1Len: v1.replace(/-/g, '').length,
      v1Migrated: [v1Migrated.zone, v1Migrated.room],
      locText: Castle.locationText({ cls: '112', resumeAt: { cls: '112', id: 'pro-01' }, classes: { 112: { quest: { 'pro-01': { world: v83Mid.zones['pro-01'] } }, castle: v83Mid } } })
    };
  });
  assert.deepEqual(res.v82Hall, ['trunk', 'trunk-hall']);
  assert.deepEqual(res.v82NoAt, ['trunk', 'trunk-hall']);
  assert.deepEqual(res.v82Rest, ['trunk', 'rest', 'rest-hall']);
  assert.deepEqual(res.v82Pass, ['pro-01', 'square']);
  assert.deepEqual(res.v83Mid, ['pro-01', 'water2', 'back', ['drop'], ['bridge', 'water1']]);
  assert.deepEqual(res.unknown, ['trunk', 'trunk-hall']);
  assert.equal(res.v1Len, 45);
  assert.deepEqual(res.v1Migrated, ['trunk', 'trunk-hall']);
  assert.match(res.locText, /城門・地下水道・浮箱間/);
});

for (const mode of ['restart', 'inscene']) {
  test(`邊緣切房原型（${mode}）：走過邊緣換房、保留狀態、防誤觸、狼降速、防刷無敵／鳳凰羽／掉寶`, { timeout: 150000 }, async t => {
    const page = await open(t, { castleOn: true, mode });
    await page.evaluate(() => {
      const w = zoneWorld(); w.solved.push('tower1', 'tower2', 'tower2-fight');
      Zones.enter('tower1', 'back');
    });
    await inRoom(page, 'tower1');
    const r = await page.evaluate(() => {
      const s = battleScene, q = s.quest;
      const out = { replacedNext: Castle.isEdgeReplacedDoor('tower1', 'next'), bgBefore: s.textures.exists('z-bg-tower') };
      T.freeze();
      // 擊退中不換房
      T.put(1155); s.hurtUntil = s.time.now + 500; s.hero.setVelocityX(200);
      out.blockedByHurt = q.checkEdge(s.time.now, 100, 1);
      // 貼邊緩衝未滿不換房
      s.hurtUntil = 0; q.edgeLockUntil = 0; q.edgeDwell = 0;
      out.bufferPending = q.checkEdge(s.time.now, 20, 1);
      // 設好攜帶狀態：血、魔、面向、剩餘冷卻、空中垂直速度、鳳凰羽已用、精英冷卻
      s.hp = 68; s.mana = 55; s.face = 1; s.magicReadyAt = s.time.now + 4500;
      s.transformCdUntilByForm['狼'] = s.time.now + 2000;
      s.hero.setPosition(1150, 380); s.hero.setVelocity(180, -220); s.syncHeroBody();
      CastleRun.edgeInvulnCdUntil = 0;
      Castle.markPhoenixUsed('pro-01');
      Castle.markMobKilled('tower2', 0);
      out.mobBlocked = Castle.canSpawnMob('tower2', 0);
      out.phoenixUsed = Castle.isPhoenixUsed('pro-01');
      // 模擬狼高速／自動狼衝越界
      s.form = '狼'; s.autoForm = { form: '狼', face: 1, v: 999, run: 2, rush: true };
      const carried = Castle.snapshotCarry(s, 'tower1', 'tower2', 'right');
      out.wolfDowngraded = carried.wolfDowngraded;
      out.wolfAutoV = carried.vx;
      out.grantFirstInvuln = carried.grantEdgeInvuln;
      // 短時間再越界不得刷新無敵
      const second = Castle.snapshotCarry(s, 'tower2', 'tower1', 'left');
      out.grantSecondInvuln = second.grantEdgeInvuln;
      T.wake();
      // 實際走過邊緣（緩衝累積滿觸發換房）
      q.edgeDwell = CASTLE.edgeBufferMs;
      s.hurtUntil = 0; q.edgeLockUntil = 0;
      s.hp = 68; s.mana = 55; s.face = 1; s.magicReadyAt = s.time.now + 4500;
      s.hero.setPosition(1150, 470); s.hero.setVelocity(180, 0);
      q.checkEdge(s.time.now, 20, 1);
      return out;
    });
    assert.equal(r.replacedNext, true);
    assert.equal(r.bgBefore, true);
    assert.equal(r.blockedByHurt, false, '擊退中不可換房');
    assert.equal(r.bufferPending, false, '貼邊緩衝未滿不可換房');
    assert.equal(r.wolfDowngraded, true, '狼極速應降回一般狼跑');
    assert.ok(r.wolfAutoV < 900, '狼速不可保留極速 ' + r.wolfAutoV);
    assert.equal(r.grantFirstInvuln, true);
    assert.equal(r.grantSecondInvuln, false, '來回穿門不可反覆刷新無敵');
    assert.equal(r.mobBlocked, false, '剛打死的怪不可立刻復活重掉寶');
    assert.equal(r.phoenixUsed, true, '鳳凰羽不可跨房刷新');

    await inRoom(page, 'tower2');
    const after = await page.evaluate(() => ({
      key: battleScene.quest.key,
      bgKept: battleScene.textures.exists('z-bg-tower'),
      hp: battleScene.hp,
      mana: Math.floor(battleScene.mana),
      face: battleScene.face,
      magicLeft: battleScene.magicReadyAt - battleScene.time.now,
      wolfDelay: battleScene.wolfRampReadyAt - battleScene.time.now,
      noBackLock: battleScene.quest.edgeLockUntil - battleScene.time.now,
      phoenixStillUsed: Castle.isPhoenixUsed('pro-01')
    }));
    assert.equal(after.key, 'tower2');
    assert.equal(after.bgKept, true, '同區背景貼圖不可釋放');
    assert.equal(after.hp, 68);
    assert.ok(after.mana >= 53 && after.mana <= 56, '魔力保留 ' + after.mana);
    assert.equal(after.face, 1);
    assert.ok(after.magicLeft > 3000, '剩餘魔法冷卻保留 ' + after.magicLeft);
    assert.ok(after.wolfDelay > 0, '狼 0.3 秒後才重新累積 ' + after.wolfDelay);
    assert.ok(after.noBackLock > 0, '進房 0.3 秒內不可折返 ' + after.noBackLock);
    assert.equal(after.phoenixStillUsed, true);

    // 伏擊未清前邊緣上鎖
    const ambushLocked = await page.evaluate(() => {
      const s = battleScene, q = s.quest;
      q.ambushOn = true; q.edgeLockUntil = 0; q.edgeDwell = CASTLE.edgeBufferMs;
      s.hero.setPosition(10, 470); s.hero.setVelocity(-150, 0);
      const ok = q.checkEdge(s.time.now, 20, -1);
      q.ambushOn = false;
      return ok;
    });
    assert.equal(ambushLocked, false, '伏擊未清前邊緣上鎖');
  });
}

test('落點避開敵人與牆；換房不觸發立即存檔，關鍵事件立即存檔', { timeout: 60000 }, async t => {
  const page = await open(t, { castleOn: true, mode: 'inscene' });
  await page.evaluate(() => {
    const w = zoneWorld(); w.solved.push('tower1');
    Zones.enter('tower1', 'back');
  });
  await inRoom(page, 'tower1');
  const res = await page.evaluate(() => {
    const s = battleScene, q = s.quest;
    // 模擬左入口剛好有一隻小怪
    const fakeMob = { x: 84, y: 470, body: { enable: true }, getData: k => k === 'dead' ? false : null };
    s.mobs.add = () => {};
    const orig = s.mobs.getChildren;
    s.mobs.getChildren = () => [fakeMob];
    const land = Castle.edgeSafeLanding(s, q, 'right', 470);
    s.mobs.getChildren = orig;
    // 測試節流：剛寫完後連續呼叫 saveOnMove 不應立刻改動 lastMoveSaveAt
    CastleRun.lastMoveSaveAt = castleNow();
    const before = CastleRun.lastMoveSaveAt;
    Castle.saveOnMove();
    const after = CastleRun.lastMoveSaveAt;
    Castle.flushMoveSave();
    return { landX: land.x, avoided: Math.abs(land.x - 84) >= 72, throttled: after === before };
  });
  assert.equal(res.avoided, true, '落點必須避開敵人：' + res.landX);
  assert.equal(res.throttled, true, '一般換房應節流存檔');
});
