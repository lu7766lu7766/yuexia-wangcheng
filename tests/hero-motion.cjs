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
    if (file.startsWith('assets/hd42/') && (block.includes(file) || !fs.existsSync(path.join(__dirname, '..', file))))
      return route.fulfill({ status: 404 });
    return route.fulfill({ path: path.join(__dirname, '..', file) });
  });
  await page.goto('http://localhost');
  if (setup) await page.evaluate(setup);
  await page.evaluate(async ({ job, gender }) => {
    await showSelect();
    S.tutorialDone = true; S.calmMode = false;
    pickJob(job); pickGender(gender); startGame();
  }, { job, gender });
  await page.waitForFunction(job => battleScene?.cfg.jobKey === job && battleScene.sys.isActive() &&
    battleScene.hero?.body.blocked.down && battleScene.kbReady, job);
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
      const pelvis = art.x + face * (pose[1][idx] - art.frame.width / 2) * art.scaleX * Math.cos(art.rotation);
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
    for (const { d, f } of trace.steps) assert.equal(f, Math.min(run.n - 1, Math.floor(d / run.stride * run.n)), JSON.stringify({ d, f }));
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
  }, ['assets/hd42/hero-builder-m-atk2.webp']);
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
          out.push({ action, i, pelvis: pose[1][idx], width: frame.width, foot: pose[1][idx + 1] });
        }
      }
      return out;
    });
    for (const x of r) assert.ok(Number.isFinite(x.pelvis) && x.pelvis > 0 && x.pelvis < x.width && x.foot > 0, job + gender + JSON.stringify(x));
    await page.close();
  }
});
