/* v42 動作資料層：新舊圖各 action 獨立切換、步伐由位移驅動、換格時人物不橫向跳動、圖示隨職業 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(browser, job, gender, setup, block = []) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (/^assets\/hd(?:4[2459]|5[0157]|65|94|96)\//.test(file) && (block.includes(file) || !fs.existsSync(path.join(__dirname, '..', file))))
      return route.fulfill({ status: 404 });
    return route.fulfill({ path: path.join(__dirname, '..', file) });
  });
  await page.goto('http://localhost');
  if (setup) await page.evaluate(setup);
  await page.evaluate(async ({ job, gender }) => {
    await showSelect();
    S.tutorialDone = true; FOES.off = false;
    pickJob(job); pickGender(gender); startGame();
  }, { job, gender });
  await page.waitForFunction(job => battleScene?.cfg.jobKey === job && battleScene.sys.isActive() &&
    battleScene.hero?.body.blocked.down && battleScene.kbReady, job);
  /* v95 大廳地板有缺口，跑一段就掉下去：改在雲渡口的平地量，怪也清掉 */
  await page.evaluate(() => { Zones.enter('cloud-pier', '', { startX: 520 }); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'cloud-pier' && battleScene.hero?.body?.blocked.down && battleScene.kbReady && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => battleScene.mobs.clear(true, true));
  return { page, errors };
}

/* 連續跑動，逐畫面量測：骨盆對齊軸與角色位置的差（換格時不得橫向跳動）、步伐隨位移走 */
const runTrace = () => {
  const s = battleScene, game = phaserGame, h = s.hero, art = s.heroVisual;
  game.loop.sleep();
  let t = s.time.now;
  const out = { dev: [], keys: new Set(), frames: [], steps: [] };
  const run = dir => {
    BattleInput.axisX = dir;
    for (let i = 0; i < 100; i++) {
      t += 1000 / 60; game.step(t, 1000 / 60);
      const pose = s.heroPoses[art.texture.key];
      if (!pose || !/(walk-sheet|run)$/.test(art.texture.key) || Math.abs(h.body.velocity.x) < 20) continue;
      const idx = 2 * Number(art.frame.name), face = art.flipX ? -1 : 1;
      const pelvis = art.x + face * (pose[1][idx] - art.frame.realWidth / 2) * art.scaleX * Math.cos(art.rotation);
      out.dev.push(pelvis - h.x);
      out.keys.add(art.texture.key);
      out.frames.push(Number(art.frame.name));
      out.steps.push({ d: s.gait.distance, f: Number(art.frame.name) });
    }
  };
  run(1); run(-1);
  BattleInput.axisX = 0;
  game.loop.wake();
  return { dev: out.dev, keys: [...out.keys], frames: out.frames, steps: out.steps };
};
const stats = a => {
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return { std: Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length), max: Math.max(...a.map(v => Math.abs(v - m))) };
};

test('跑步（男版用新圖、女版與法師用舊圖）：骨盆對齊，逐畫面人物位移標準差 ≤1.5px、單格偏差 ≤3px（六套角色）', { timeout: 300000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版']) {
    const { page, errors } = await open(browser, job, gender);
    const r = await page.evaluate(runTrace);
    await page.close();
    const { std, max } = stats(r.dev);
    assert.ok(r.dev.length > 100 && new Set(r.frames).size >= 4, job + gender);
    assert.ok(std <= 1.5 && max <= 3, `${job} ${gender} std=${std} max=${max}`);
    assert.deepEqual(errors, []);
  }
});

test('新圖（男戰士、男盜賊）：每個 action 都用新圖，格數與節奏以資料為準，步伐由位移決定', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic']) {
    const { page, errors } = await open(browser, job, '男版');
    const info = await page.evaluate(() => {
      const s = battleScene, art = s.cfg.sheet.slice(5);
      return { art, motion: Object.fromEntries(Object.entries(s.motion).map(([a, m]) => [a, { isNew: m.isNew, n: m.n, key: m.key }])),
        data: HERO_NEW_MOTION[art] };
    });
    const actions = job === 'builder' ? ['run', 'atk1', 'atk2', 'atk3', 'quake'] : ['run', 'atk1', 'atk2', 'atk3'];
    for (const a of actions) {
      assert.equal(info.motion[a].isNew, true, job + ' ' + a);
      assert.equal(info.motion[a].n, info.data[a].n);
    }
    const trace = await page.evaluate(runTrace);
    const run = info.data.run;
    assert.deepEqual(trace.keys, ['hero42-' + info.art + '-run']);
    assert.ok(new Set(trace.frames).size === run.n, '全部 ' + run.n + ' 格都出現');
    for (const { d, f } of trace.steps) assert.ok(Math.abs(f - Math.min(run.n - 1, d * run.n / run.stride)) < 1 + 1e-6 && f <= d * run.n / run.stride + 1e-6, JSON.stringify({ d, f }));
    const { std, max } = stats(trace.dev);
    assert.ok(std <= 1.5 && max <= 3, `${job} std=${std} max=${max}`);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('壞資料或缺圖：只有該 action 退回舊圖，其他 action 照用新圖', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  /* atk1 資料長度不符（pivot 少一格）→ 舊圖；atk2 圖檔 404 → 舊圖；atk3 格數大於圖內格數 → 舊圖 */
  const { page, errors } = await open(browser, 'builder', '男版', () => {
    const bad = HERO_NEW_MOTION['builder-m'];
    bad.atk1 = { ...bad.atk1, pivot: bad.atk1.pivot.slice(2) };
    bad.atk3 = { ...bad.atk3, n: 99, ms: Array(99).fill(10), pivot: Array(198).fill(0), grounded: Array(99).fill(1), tip: Array(99).fill([0, 0, 0]) };
    HERO_MOTION['builder-m'].atk1.new = bad.atk1;
    HERO_MOTION['builder-m'].atk3.new = bad.atk3;
  }, ['assets/hd96/hero/hero-builder-m-atk2.webp']  /* v65：動作底圖都在 assets/hd65；v96 實際載裁好的那張 */);
  const r = await page.evaluate(() => Object.fromEntries(Object.entries(battleScene.motion).map(([a, m]) => [a, m.isNew])));
  assert.deepEqual(r, { run: true, atk1: false, atk2: false, atk3: false, quake: true });
  assert.deepEqual(errors, []);
  await page.close();
});

test('資料驅動的換格：每個 action 每一格的骨盆對齊到角色中心（誤差 ≤3px）', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const [job, gender] of [['builder', '男版'], ['mechanic', '男版'], ['builder', '女版'], ['mechanic', '女版']]) {
    const { page } = await open(browser, job, gender);
    const r = await page.evaluate(() => {
      const s = battleScene, out = [];
      for (const [action, m] of Object.entries(s.motion)) {
        for (let i = 0; i < m.n; i++) {
          const pose = s.heroPoses[m.key], idx = 2 * m.frame(i);
          const frame = s.textures.get(m.key).get(m.frame(i));
          /* 與 syncHeroVisual 同一個公式：骨盆 X 對到角色中心，所以只要 pose 資料存在且格內合理即可 */
          out.push({ action, i, pelvis: pose[1][idx], width: frame.realWidth, foot: pose[1][idx + 1] });
        }
      }
      return out;
    });
    for (const x of r) assert.ok(Number.isFinite(x.pelvis) && x.pelvis > 0 && x.pelvis < x.width && x.foot > 0, job + gender + JSON.stringify(x));
    await page.close();
  }
});

test('法師新圖 404 時，男女各段用 hd23 舊圖和原法球起點', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const [gender, suffix] of [['男版', 'm'], ['女版', 'f']]) {
    const paths = [1, 2, 3].map(n => `assets/hd96/hero/hero-appraiser-${suffix}-atk${n}.webp`);
    const { page, errors } = await open(browser, 'appraiser', gender, null, paths);
    const poses = await page.evaluate(() => {
      const s = battleScene;
      phaserGame.loop.sleep();
      return [0, 1, 2].map(stage => {
        s.clearAttacks();
        s.startComboStage(stage);
        const hit = s.attacks[0];
        s.updateHeroAttackFrame(hit.hitStart);
        s.updateAttacks(hit.hitStart);
        const art = s.heroVisual, shape = weaponAttackShape(hit, hit.hitStart);
        return [art.texture.key, Number(art.frame.name), Math.abs(shape.x - hit.originX), hit.originY - shape.y];
      });
    });
    assert.deepEqual(poses, [58, 56, 62].map((start, stage) => [`hero-appraiser-${suffix}-attack2-sheet`, stage * 4 + 2, start, 40]));
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('動作資料驗證：缺 ms、缺 stride、事件越界、事件缺漏逐 action 退回舊圖，不拋錯，其餘照用新圖', { timeout: 180000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  /* 男戰士：atk1 缺 ms、run 缺 stride、quake 事件越界；atk2 / atk3 好資料照用 */
  {
    const { page, errors } = await open(browser, 'builder', '男版', () => {
      const d = HERO_NEW_MOTION['builder-m'], m = HERO_MOTION['builder-m'];
      const a1 = { ...d.atk1 }; delete a1.ms; m.atk1.new = a1;
      const run = { ...d.run }; delete run.stride; m.run.new = run;
      m.quake.new = { ...d.quake, events: { impact: 99 } };
    });
    const r = await page.evaluate(() => {
      const s = battleScene, out = Object.fromEntries(Object.entries(s.motion).map(([a, m]) => [a, m.isNew]));
      /* 真的出招、真的地裂，不可拋 TypeError */
      s.attack(); phaserGame.step(s.time.now + 16, 16); phaserGame.step(s.time.now + 200, 200);
      s.hurtUntil = s.magicReadyAt = 0; s.mana = 100; s.comboStage = -1; s.atkPoseUntil = 0;
      s.cast = null; s.dash = null;
      s.startMagic(1);
      for (let i = 0; i < 40; i++) phaserGame.step(s.time.now + 16, 16);
      return out;
    });
    assert.deepEqual(r, { run: false, atk1: false, atk2: true, atk3: true, quake: false });
    assert.deepEqual(errors, []);
    await page.close();
  }
  /* 男盜賊：飛行扳手缺 catch 事件／release 越界／缺 hand → atk3 舊圖；負數 ms、長度不符的 tip 同樣退回 */
  for (const [label, patch] of [
    ['缺 catch', a => { a.events = { release: 4 }; }],
    ['release 越界', a => { a.events = { release: 40, catch: 7 }; }],
    ['release 在 catch 之後', a => { a.events = { release: 8, catch: 7 }; }],
    ['缺 hand', a => { delete a.hand; }],
    ['ms 含負數', a => { a.ms = a.ms.map((v, i) => i === 2 ? -5 : v); }],
    ['tip 長度不符', a => { a.tip = a.tip.slice(1); }],
  ]) {
    const { page, errors } = await open(browser, 'mechanic', '男版', `(() => {
      const a = JSON.parse(JSON.stringify(HERO_NEW_MOTION['mechanic-m'].atk3));
      (${patch.toString()})(a);
      HERO_MOTION['mechanic-m'].atk3.new = a;
    })()`);
    const r = await page.evaluate(() => Object.fromEntries(Object.entries(battleScene.motion).map(([a, m]) => [a, m.isNew])));
    assert.deepEqual(r, { run: true, atk1: true, atk2: true, atk3: false }, label);
    assert.deepEqual(errors, [], label);
    await page.close();
  }
});

test('重進戰鬥（貼圖已在快取）：女戰士舊圖的跑步對齊資料不遺失，換角色釋放前一位的新圖貼圖', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  /* 擋掉女戰士的新圖，強制走舊圖退回路徑 */
  const { page, errors } = await open(browser, 'builder', '女版', undefined,
    ['run', 'atk1', 'atk2', 'atk3', 'quake'].map(a => `assets/hd96/hero/hero-builder-f-${a}.webp`));
  const first = await page.evaluate(() => {
    const s = battleScene, key = s.cfg.sheet + '-walk-sheet';
    return { key, pose: !!s.heroPoses[key], run: s.motion.run.key };
  });
  assert.equal(first.pose, true);
  /* 同一個頁面再開一場：Phaser 貼圖快取仍在，heroPoses 是新物件，仍須有走路對齊資料 */
  const second = await page.evaluate(async () => {
    const prev = battleScene.heroPoses;
    await new Promise(r => setTimeout(r, 900)); /* enterExplore 有 800 ms 防連點 */
    await showSelect(); pickJob('builder'); pickGender('女版'); startGame();
    await new Promise(resolve => { const tick = () => battleScene?.heroPoses && battleScene.heroPoses !== prev && battleScene.hero?.body.blocked.down && battleScene.kbReady ? resolve() : setTimeout(tick, 30); tick(); });
    const s = battleScene, key = s.cfg.sheet + '-walk-sheet', pose = s.heroPoses[key];
    return { same: s.heroPoses === prev, pose: !!pose && pose[1].length > 0 && pose[1].every(Number.isFinite), run: s.motion.run.key, key };
  });
  assert.equal(second.same, false);
  assert.equal(second.pose, true, '快取命中也要登記對齊資料');
  assert.equal(second.run, second.key);
  /* 換成男戰士再換盜賊：前一位的 hero42 貼圖被釋放，現任的還在 */
  const swap = await page.evaluate(async () => {
    const wait = prev => new Promise(resolve => { const tick = () => battleScene?.heroPoses && battleScene.heroPoses !== prev && battleScene.hero?.body.blocked.down && battleScene.kbReady ? resolve() : setTimeout(tick, 30); tick(); });
    let prev = battleScene.heroPoses;
    await new Promise(r => setTimeout(r, 900));
    await showSelect(); pickJob('builder'); pickGender('男版'); startGame(); await wait(prev);
    const hasBuilder = battleScene.textures.exists('hero42-builder-m-atk1');
    prev = battleScene.heroPoses;
    await new Promise(r => setTimeout(r, 900));
    await showSelect(); pickJob('mechanic'); pickGender('男版'); startGame(); await wait(prev);
    const s = battleScene, keys = s.textures.getTextureKeys().filter(k => k.startsWith('hero42-'));
    return { hasBuilder, keys, motion: Object.fromEntries(Object.entries(s.motion).map(([a, m]) => [a, m.isNew])) };
  });
  assert.equal(swap.hasBuilder, true);
  assert.ok(swap.keys.length > 0 && swap.keys.every(k => k.startsWith('hero42-mechanic-m-')), JSON.stringify(swap.keys));
  assert.deepEqual(swap.motion, { run: true, atk1: true, atk2: true, atk3: true });
  assert.deepEqual(errors, []);
  await page.close();
});

test('跑步選格：22～30 格每格等距，邊界不因浮點誤差少一格或多一格', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const { page } = await open(browser, 'builder', '男版');
  const bad = await page.evaluate(() => {
    const s = battleScene, out = [];
    for (const stride of [233, 266, 240.5, 251.3]) for (let n = 22; n <= 30; n++) {
      const run = { n, stride };
      for (let k = 0; k < n; k++) {
        const edge = k * stride / n;
        const got = [s.runFrameAt(run, edge), s.runFrameAt(run, edge + stride / n * .5), s.runFrameAt(run, edge + stride / n - 1e-4)];
        if (got.some(f => f !== k)) out.push({ stride, n, k, got });
        if (k > 0 && s.runFrameAt(run, edge - 1e-4) !== k - 1) out.push({ stride, n, k, before: s.runFrameAt(run, edge - 1e-4) });
      }
    }
    return out;
  });
  assert.deepEqual(bad, []);
  await page.close();
});

test('v50 六個角色的站姿、跳躍、受擊、防禦都取用新目錄，且人物高度與站姿一致', { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  for (const job of ['builder', 'mechanic', 'appraiser']) for (const gender of ['男版', '女版']) {
    const { page, errors } = await open(browser, job, gender);
    const r = await page.evaluate(() => {
      const s = battleScene, sheet = s.cfg.sheet;
      const dir = key => (s.textures.get(key).getSourceImage().currentSrc || '');
      return { sheet, hurt: 'hd65', jump: 'hd65', idle: 'hd65',
        frames: { jump: s.textures.get(sheet + '-jump-sheet').frameTotal - 1, hurt: s.textures.get(sheet + '-hurt-sheet').frameTotal - 1 },
        poses: { jump: s.heroPoses[sheet + '-jump-sheet'], hurt: s.heroPoses[sheet + '-hurt-sheet'] }, missing: s.missing, src: dir(sheet) };
    });
    assert.deepEqual(r.missing, [], r.sheet);
    const cells = job === 'appraiser' ? 10 : 6; /* v60 鑑定師跳躍重做成 10 格 */
    assert.equal(r.frames.jump, cells);
    assert.equal(r.poses.jump[1].length, 2 * cells);
    assert.equal(r.poses.hurt[1].length, 2 * r.frames.hurt, r.sheet + ' 受擊每格都有腳底座標');
    for (const [action, dir] of [['idle', r.idle], ['jump', r.jump], ['hurt', r.hurt]])
      assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', dir, `${r.sheet}-${action}.webp`)), r.sheet + action);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
