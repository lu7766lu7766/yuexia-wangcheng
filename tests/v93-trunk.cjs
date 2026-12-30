const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];
const SHOTS = process.env.TRUNK_SHOTS;

async function open(t, { job = 'builder', mobile = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block'
  });
  const page = await context.newPage(), errors = [];
  t.after(() => assert.deepEqual(errors, []));
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = true;
    await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob(job); startGame();
  }, job);
  await settled(page, 'trunk-hall');
  await gates(page, []);
  page.walkInput = mobile ? await touchInput(page, context) : keyboardInput(page);
  return page;
}

function keyboardInput(page) {
  return {
    direction: async dir => {
      await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight');
      if (dir) await page.keyboard.down(dir < 0 ? 'ArrowLeft' : 'ArrowRight');
    },
    jump: on => on ? page.keyboard.down('Space') : page.keyboard.up('Space'),
    use: () => page.keyboard.press('ArrowUp')
  };
}

async function touchInput(page, context) {
  const cdp = await context.newCDPSession(page);
  const origin = { x: 110, y: 290 };
  const centre = async selector => {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box, selector);
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };
  const jump = await centre('#tJump');
  let fingers = [];
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers });
  const release = async id => {
    if (fingers.some(f => f.id === id)) {
      fingers = fingers.filter(f => f.id !== id);
      await send('touchEnd');
    }
  };
  return {
    direction: async dir => {
      if (!dir) {
        if (fingers.some(f => f.id === 1)) {
          const base = await centre('#joyBase');
          fingers = fingers.map(p => p.id === 1 ? { ...base, id: 1 } : p);
          await send('touchMove');
          await release(1);
        }
        return;
      }
      if (!fingers.some(f => f.id === 1)) {
        fingers.push({ ...origin, id: 1 });
        await send('touchStart');
      }
      fingers = fingers.map(p => p.id === 1 ? { ...p, x: origin.x + dir * 60, y: origin.y } : p);
      await send('touchMove');
    },
    jump: async on => {
      if (!on) return release(2);
      fingers.push({ ...jump, id: 2 });
      await send('touchStart');
    },
    use: async () => {
      fingers.push({ ...origin, id: 1 });
      await send('touchStart');
      fingers = [{ ...origin, y: origin.y - 60, id: 1 }];
      await send('touchMove');
      await page.waitForTimeout(100);
      await release(1);
    }
  };
}

const run = (page, fn, arg) => page.evaluate(fn, arg);
const where = page => run(page, () => {
  const s = battleScene, q = s.quest;
  return { room: q.key || q.id, x: Math.round(s.hero.x), y: Math.round(s.hero.body.bottom), safe: q.safe };
});
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf', timeout: 12000 });
const reached = (page, room) => until(page, k => {
  const q = battleScene?.quest;
  return (q?.key || q?.id) === k;
}, room);
const settled = (page, room) => page.waitForFunction(k => {
  const s = battleScene, q = s?.quest;
  return (q?.key || q?.id) === k && s.hero?.body?.blocked.down && !q.busy &&
    !s.passageSlide && !q.passage?.riding && !q.passage?.drift && q.phase !== 'scene' && !enteringExplore;
}, room, { polling: 'raf', timeout: 30000 });
const gates = (page, list) => run(page, columns => {
  Gates.data = { at: Date.now(), classes: { 112: columns }, columns: ['城門', '信使大廳', '疊石庭', '懸門畫廊', '石巨人之廳', '無名骸骨'] };
  Gates.last = Date.now(); Gates.partial = null; Gates.entered.clear();
}, list);

async function enter(page, room, at) {
  await run(page, ([key, entry]) => { battleScene.quest.old = true; Zones.enter(key, entry); }, [room, at]);
  await until(page, () => battleScene?.quest && !battleScene.quest.old);
  await settled(page, room);
}

async function waitX(page, x, dir) {
  try {
    await until(page, ([x, dir]) => (battleScene.hero.x - x) * dir >= -5, [x, dir]);
  } catch (err) {
    throw new Error('走不到 x=' + x + ' ' + JSON.stringify(await where(page)), { cause: err });
  }
}

async function walk(page, x) {
  const dx = x - (await where(page)).x;
  if (Math.abs(dx) < 9) return;
  const dir = Math.sign(dx);
  await page.walkInput.direction(dir);
  try { await waitX(page, x, dir); } finally { await page.walkInput.direction(0); }
  await page.waitForTimeout(100);
}

async function walkOut(page, dir, room) {
  await page.walkInput.direction(dir);
  try { await reached(page, room); } finally { await page.walkInput.direction(0); }
  await settled(page, room);
}

async function hop(page, x, y) {
  const dx = x - (await where(page)).x, dir = Math.sign(dx);
  await page.walkInput.jump(true);
  try {
    if (Math.abs(dx) >= 12) {
      await page.walkInput.direction(dir);
      try { await waitX(page, x, dir); } finally { await page.walkInput.direction(0); }
    }
    await page.waitForTimeout(250);
  } finally { await page.walkInput.jump(false); }
  try {
    await until(page, y => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - y) < 5, y);
  } catch (err) {
    throw new Error('沒有踩到 y=' + y + ' 的台面 ' + JSON.stringify(await where(page)), { cause: err });
  }
}

async function jumpOut(page, room) {
  await page.walkInput.jump(true);
  try {
    await reached(page, room);
  } catch (err) {
    const input = await run(page, () => ({ jump: BattleInput.jump, axis: BattleInput.axisX }));
    throw new Error('沒有跳進 ' + room + ' ' + JSON.stringify({ ...await where(page), input }), { cause: err });
  } finally { await page.walkInput.jump(false); }
  await settled(page, room);
}

async function still(page) {
  const before = await where(page);
  await page.waitForTimeout(1050);
  const after = await where(page);
  assert.equal(after.room, before.room, '進房站著不動又換房');
  assert.equal(after.y, before.y);
}

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(330);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

async function verifyEntries(page, cases) {
  for (const [room, at, x, y] of cases) {
    await enter(page, room, at);
    const now = await where(page);
    assert.ok(Math.abs(now.x - x) < 3 && now.y === y, room + '.' + at + ' 落點 ' + JSON.stringify(now));
    assert.equal(await run(page, () => Passage.safeAt(battleScene.quest.key, battleScene.hero.x, battleScene.hero.body.bottom)), true);
    await still(page);
  }
}

test('主幹正反向開口與舊入口屬於原分區，Castle.check() 無錯', { timeout: 90000 }, async t => {
  const page = await open(t);
  const result = await run(page, () => {
    const find = (room, id) => Castle.openings(room).find(op => op.id === id);
    return {
      errors: Castle.check(),
      trial: [find('trunk-hall', 'to-trial'), find('trial-field', 'fromHall')].map(op => [op.pass, op.x, op.at]),
      boats: [find('trunk-hall', 'to-pier'), find('cloud-pier', 'ferry')].map(op => [op.pass, op.x, op.dir]),
      trialSteps: ZONES.rooms['trial-field'].steps || []
    };
  });
  assert.deepEqual(result, {
    errors: [], trial: [['ride', 1470, 'fromHall'], ['ride', 165, 'to-trial']],
    boats: [['boat', 230, 'left'], ['boat', 1030, 'right']], trialSteps: []
  });
});

test('11 主幹歇腳間從 x540 進去、從泉水回程口回主幹', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'from-west');
  await walk(page, 540); await page.walkInput.use(); await settled(page, 'rest'); await still(page);
  await walk(page, await run(page, () => REST_ROOM.exit));
  await page.walkInput.use(); await settled(page, 'trunk-hall'); await still(page);
  assert.ok(Math.abs((await where(page)).x - 540) < 10);
});

for (const mobile of [false, true]) {
  const size = mobile ? 'mobile' : 'desktop';
  test('13 只開信使大廳也能站上船雙向航行 ' + size, { timeout: 90000 }, async t => {
    const page = await open(t, { mobile });
    await gates(page, ['pro-02']);
    await enter(page, 'cloud-pier', 'ferry');
    await run(page, () => { CastleRun.stats = []; });
    assert.equal(await run(page, () => Castle.gateStatus('pro-01').open), false);
    await shot(page, '13-pier-docked-' + size);
    await walk(page, 820); await page.walkInput.use();
    const line = page.locator('#questLine');
    await line.waitFor();
    const next = page.getByRole('button', { name: '繼續' });
    await until(page, () => performance.now() >= QuestUi.lock);
    await next.click();
    assert.match(await line.textContent(), /站到右邊的船上.*就開船/);
    await until(page, () => performance.now() >= QuestUi.lock);
    await next.click();
    assert.equal(await run(page, () => QuestUi.open), false);
    await walk(page, 1030);
    await page.waitForTimeout(600);
    assert.equal(await run(page, () => battleScene.quest.passage.sailing), null, 'v94 站上去不會自己開船'); await page.walkInput.use();
    await until(page, () => battleScene.quest.passage.sailing?.mode === 'depart');
    await shot(page, '13-pier-sailing-' + size);
    await settled(page, 'trunk-hall'); await still(page);
    await shot(page, '13-hall-arrived-' + size);
    const info = await run(page, () => CastleRun.stats.at(-1));
    assert.deepEqual([info.from, info.to], ['cloud-pier', 'trunk-hall']);
    assert.ok(info.ready <= 180, '靠岸後交還操作超過 180 毫秒');
    t.diagnostic(size + ' 進房交還操作 ' + Math.round(info.ready) + 'ms');
    await walk(page, 375); await shot(page, '13-hall-docked-' + size);
    await walk(page, 230); await page.walkInput.use();
    await until(page, () => battleScene.quest.passage.sailing?.mode === 'depart');
    await shot(page, '13-hall-sailing-' + size);
    await settled(page, 'cloud-pier'); await still(page);
    await shot(page, '13-pier-arrived-' + size);
    await verifyEntries(page, [['cloud-pier', 'ferry', 880, 470], ['trunk-hall', 'to-pier', 375, 470]]);
  });
}

test('13 前往城門時跑過渡船，跳躍與點畫面可略過平靜航程', { timeout: 90000 }, async t => {
  const page = await open(t);
  await gates(page, ['pro-01']);
  await enter(page, 'cloud-pier', 'ferry');
  await walkOut(page, 1, 'bridge');
  await walkOut(page, -1, 'cloud-pier');
  await run(page, () => { battleScene.fxReduced = true; });
  await walk(page, 1030); await page.walkInput.use();
  assert.equal(await run(page, () => battleScene.quest.passage.sailing), null, 'v94 城門開著、還沒打贏：船不開');
  await page.getByRole('button', { name: '繼續' }).waitFor();
  assert.match(await page.locator('#questLine').textContent(), /城門在等你/);
  await until(page, () => performance.now() >= QuestUi.lock);
  await page.getByRole('button', { name: '繼續' }).click();
  await run(page, () => { S.lit.push('pro-01'); });
  await page.walkInput.use();
  await until(page, () => battleScene.quest.passage.sailing?.mode === 'depart');
  assert.equal(await run(page, () => battleScene.quest.passage.sailing.dur), 480);
  const departed = () => run(page, () => {
    const trip = battleScene.quest.passage.sailing;
    return trip?.mode !== 'depart' || trip.t >= trip.dur;
  });
  await page.keyboard.press('Space');
  assert.equal(await departed(), true, '跳躍沒有略過正在播放的航程');
  await settled(page, 'trunk-hall');
  await walk(page, 375); await walk(page, 230); await page.walkInput.use();
  await until(page, () => battleScene.quest.passage.sailing?.mode === 'depart');
  await page.mouse.click(540, 230);
  assert.equal(await departed(), true, '點畫面沒有略過正在播放的航程');
  await settled(page, 'cloud-pier');
});

test('13 航行時關碼頭、載圖失敗與倒下皆可重搭，取消前沒有提交', { timeout: 120000 }, async t => {
  const page = await open(t);
  await gates(page, ['pro-02']);
  await enter(page, 'cloud-pier', 'ferry');
  await run(page, () => {
    const gateStatus = Castle.gateStatus, commit = Castle.commitCarry;
    window.boatCommits = 0;
    Castle.gateStatus = function (zone) {
      return zone === 'trunk' && window.dockClosed ? { open: false, reason: '老師關閉了碼頭' } : gateStatus.call(this, zone);
    };
    Castle.commitCarry = function (carry) { window.boatCommits++; return commit.call(this, carry); };
  });
  const departures = () => until(page, () => battleScene.quest.passage.sailing?.mode === 'depart');
  const checkRestored = async () => {
    await settled(page, 'cloud-pier');
    assert.deepEqual(await run(page, () => {
      const q = battleScene.quest, boat = q.passage.boats[0], b = battleScene.hero.body;
      return [boat.box.x, boat.box.y, q.passage.sailing, b.moves, b.allowGravity, window.boatCommits];
    }), [1030, 470, null, true, true, 0]);
  };
  await walk(page, 1030); await page.walkInput.use(); await departures();
  await run(page, () => { window.dockClosed = true; });
  await checkRestored();
  assert.match(await run(page, () => document.querySelector('#tutorialMsg').textContent), /老師關閉了碼頭/);
  await run(page, () => { window.dockClosed = false; });

  const bg = '**/bg-hall-low.webp';
  const dropTexture = async () => {
    await until(page, () => CastleRun.prefetched.size === 0);
    await run(page, () => { if (battleScene.textures.exists('t-bg-hall-low')) battleScene.textures.remove('t-bg-hall-low'); });
  };
  /* Force the load error first. A successful request also caches the decoded image outside Phaser. */
  await dropTexture();
  await page.route(bg, async route => {
    await new Promise(resolve => setTimeout(resolve, 650));
    await route.fulfill({ status: 404 });
  });
  await walk(page, 1030); await page.walkInput.use(); await until(page, () => battleScene.quest.passage.sailing?.mode === 'load');
  await checkRestored();
  assert.match(await run(page, () => document.querySelector('#tutorialMsg').textContent), /沒載好/);
  await page.unroute(bg);

  await dropTexture();
  await page.route(bg, async route => {
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.fallback();
  });
  await walk(page, 1030); await page.walkInput.use(); await until(page, () => battleScene.quest.passage.sailing?.mode === 'load');
  await run(page, () => { window.dockClosed = true; });
  await checkRestored();
  await run(page, () => { window.dockClosed = false; });
  await page.waitForTimeout(1300);
  await checkRestored(); /* 舊載圖請求晚回來也不能提交。 */
  await page.unroute(bg);

  await walk(page, 1030); await page.walkInput.use(); await departures();
  await run(page, () => battleScene.die());
  await until(page, () => !battleScene.dead);
  await checkRestored();
  await walk(page, 1030); await page.walkInput.use(); await settled(page, 'trunk-hall'); await still(page);
  assert.equal(await run(page, () => window.boatCommits), 1);
});

test('13 Castle.check 抓得到船的單端、同向與不安全落點', { timeout: 90000 }, async t => {
  const page = await open(t);
  const result = await run(page, () => {
    const a = Castle.openings('cloud-pier').find(o => o.id === 'ferry');
    const b = Castle.openings('trunk-hall').find(o => o.id === 'to-pier');
    const cases = {};
    delete b.pass; cases.unpaired = Castle.check().join('｜'); b.pass = 'boat';
    b.dir = a.dir; cases.direction = Castle.check().join('｜'); b.dir = 'left';
    b.land = [230, 470]; cases.onDeck = Castle.check().join('｜');
    b.land = [355, 470]; cases.nearDeck = Castle.check().join('｜');
    b.land = [360, 470]; cases.safe = Castle.check();
    return cases;
  });
  assert.match(result.unpaired, /兩邊都是 boat/);
  assert.match(result.direction, /方向不成對/);
  assert.match(result.onDeck, /離船邊不到 30/);
  assert.match(result.nearDeck, /離船邊不到 30/);
  assert.deepEqual(result.safe, []);
});

for (const job of JOBS) {
  const mobile = job === 'mechanic';
  test('12 大廳與試煉場的升降籠來回，普通跳躍不能繞過斷橋 ' + job, { timeout: 120000 }, async t => {
    const page = await open(t, { job, mobile }), size = mobile ? 'mobile' : 'desktop';
    await enter(page, 'trunk-hall', 'from-west');
    await walk(page, 1335);
    if (job !== 'appraiser') await shot(page, '12-hall-' + size);
    await walk(page, 1470); await settled(page, 'trial-field'); await still(page);
    assert.equal((await where(page)).y, 470, '升降籠在試煉場平層停穩');
    await walk(page, 380);
    await page.walkInput.jump(true); await page.walkInput.direction(1);
    try { await until(page, () => battleScene.hero.x >= 465); } finally { await page.walkInput.direction(0); await page.walkInput.jump(false); }
    await settled(page, 'trial-field');
    assert.ok((await where(page)).x < 430, '普通跳穿過斷橋');
    assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
    await walk(page, 300);
    if (job !== 'appraiser') await shot(page, '12-trial-' + size);
    await walk(page, 165); await settled(page, 'trunk-hall'); await still(page);
    const landing = await where(page);
    assert.ok(Math.abs(landing.x - 1470) < 20, '回到大廳的升降籠上 ' + JSON.stringify(landing));
    if (!mobile) await verifyEntries(page, [['trunk-hall', 'trialDoor', 1335, 470], ['trial-field', 'fromHall', 290, 470]]);
  });
}

test('14 裂口升降籠：只開疊石庭可進、沒開則鐵板接住並說明原因', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'restDoor');
  await walk(page, 700); await still(page);
  assert.equal((await where(page)).room, 'trunk-hall');
  assert.match(await run(page, () => document.querySelector('#tutorialMsg').textContent), /老師/);
  assert.equal(await run(page, () => battleScene.quest.passage.holes.find(h => h.op.id === 'to-lift').cage.plate.visible), true);
  await shot(page, '14-hall-desktop');
  await gates(page, ['ch1-stack']);
  await walk(page, 820); await walk(page, 700); await settled(page, 'ch1-lift'); await still(page);
  await shot(page, '14-lift-desktop');
  assert.equal(await run(page, () => S.boss > 0), true);
  await walk(page, 540); await walk(page, 390); await settled(page, 'trunk-hall'); await still(page);
  await verifyEntries(page, [['trunk-hall', 'to-lift', 805, 470], ['ch1-lift', 'up', 540, 470]]);
});

test('14 裂口升降籠可用手機搖桿雙向搭乘', { timeout: 90000 }, async t => {
  const page = await open(t, { mobile: true });
  await gates(page, ['ch1-stack']);
  await enter(page, 'trunk-hall', 'restDoor');
  await shot(page, '14-hall-mobile');
  await walk(page, 700); await settled(page, 'ch1-lift'); await still(page);
  await shot(page, '14-lift-mobile');
  await walk(page, 540); await walk(page, 390); await settled(page, 'trunk-hall'); await still(page);
});

for (const mobile of [false, true]) {
  test('T-18 上層迴廊與回信室升降籠雙向接續畫面及碰撞 ' + (mobile ? '手機' : '桌機'), { timeout: 90000 }, async t => {
    const page = await open(t, { mobile });
    await gates(page, ['pro-05']);
    await run(page, () => {
      const w = zoneWorld('pro-05');
      w.solved.push('reply-8', 'reply-short');
      w.short.push('trunk');
    });
    await enter(page, 'trunk-upper', 'from-west');
    for (const [to, x, dockX] of [['reply-8', 640, 82], ['trunk-upper', 82, 640]]) {
      await run(page, to => {
        const s = battleScene, cam = s.cameras.main, start = s.quest;
        const source = start.passage.holes.find(h => h.op.to === to).cage.box;
        const frames = [];
        let snapshot, auraY;
        const rt = Phaser.GameObjects.RenderTexture.prototype, draw = rt.draw;
        rt.draw = function (list, ...args) {
          if (this === s.passageRT) snapshot = { cageBaked: list.includes(source), feet: source.y - cam.scrollY };
          return draw.call(this, list, ...args);
        };
        const beforeDraw = () => {
          if (!s.passageSlide?.moving || s.quest.key !== to) return;
          const cage = s.quest.passage.holes.find(h => h.op.to === start.key).cage.box;
          frames.push({
            feet: cage.y - cam.scrollY, riderGap: Math.abs(cage.y - s.heroVisual.y),
            overSnapshot: cage.depth > s.passageRT.depth, seam: s.passageRT.y + (to === 'reply-8' ? 0 : 540)
          });
        };
        const beforeCamera = () => { auraY = s.knowledgeAura.y; };
        const afterDraw = () => {
          if (!s.passageSlide?.moving || s.quest.key !== to) return;
          const frame = frames.at(-1), gl = s.renderer.gl;
          if (!frame) return;
          frame.auraRestored = s.knowledgeAura.y === auraY;
          /* 下行時鏡頭暫對齊左側井口，取剛捲入的背景右緣像素。 */
          if (to !== 'trunk-upper' || frame.seam < 80 || frame.seam > 425) return;
          const pixel = new Uint8Array(4);
          gl.readPixels(1165, 539 - Math.ceil(frame.seam + 40), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          frame.background = [...pixel];
        };
        s.events.on('prerender', beforeCamera);
        cam.on('prerender', beforeDraw);
        s.game.events.on('postrender', afterDraw);
        window.cageProbe = () => {
          rt.draw = draw;
          s.events.off('prerender', beforeCamera);
          cam.off('prerender', beforeDraw);
          s.game.events.off('postrender', afterDraw);
          delete window.cageProbe;
          const cage = s.quest.passage.holes.find(h => h.op.to === start.key);
          const support = cage.lid || s.grounds.find(g => g.body.left <= s.hero.x && g.body.right >= s.hero.x);
          return {
            snapshot, frames, dock: [s.hero.x, s.hero.body.bottom, cage.cage.box.y],
            floor: [s.hero.body.blocked.down, support?.body.enable, s.hero.body.allowGravity],
            restoredDepth: cage.cage.box.depth
          };
        };
      }, to);
      await walk(page, x);
      await settled(page, to);
      const { snapshot, frames, dock, floor, restoredDepth } = await run(page, () => window.cageProbe());
      assert.equal(snapshot?.cageBaked, false, '快照留下空籠');
      assert.ok(frames.length >= 3, '未取到跨房捲動畫格');
      assert.ok(Math.abs(frames[0].feet - snapshot.feet) < 65, '鏡頭切換時籠底跳離發車位置');
      assert.ok(frames.every(f => f.riderGap < 4 && f.overSnapshot), '乘客與籠底分離或籠子被舊畫面遮住');
      assert.ok(frames.every(f => f.auraRestored), '繪圖位移殘留到角色特效座標');
      if (to === 'trunk-upper') {
        const pixels = frames.flatMap(f => f.background ? [f.background] : []);
        assert.ok(pixels.length, '未取到上層迴廊捲入時的背景右緣');
        for (const pixel of pixels) assert.notDeepEqual(pixel, [10, 13, 43, 255], '背景右緣露出畫布底色');
      }
      assert.deepEqual(dock, [dockX, 470, 470]);
      assert.deepEqual(floor, [true, true, true]);
      assert.equal(restoredDepth, 3.4, '停靠後還留在換房畫面圖層');
      await still(page);
      if (to === 'reply-8') await walk(page, 220); /* 走下籠再返回，照遊戲規則重新搭乘 */
    }
  });
}

test('14 狼衝煞停在裂口籠上時留在大廳，重新走入才搭乘', { timeout: 60000 }, async t => {
  const page = await open(t);
  await gates(page, ['ch1-stack']);
  await enter(page, 'trunk-hall', 'to-east');
  await walk(page, 1590);
  await run(page, async () => {
    const s = battleScene;
    grantAbility('wolf', 'test'); await s.loadFormArt('wolf');
    S.transformMode = 'auto'; s.face = -1; s.mana = 100;
  });
  /* 放開鍵要在遊戲跑到 805 的同一幀：從外面放會慢幾十毫秒，電腦忙的時候狼就多衝出去 */
  await run(page, () => {
    const s = battleScene, up = () => {
      if (!(s.autoForm?.rush && s.hero.x <= 805)) return;
      s.events.off('postupdate', up);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit1', key: '1', bubbles: true }));
    };
    s.events.on('postupdate', up);
  });
  await page.keyboard.down('Digit1');
  try { await until(page, () => battleScene.autoForm?.rush && battleScene.hero.x <= 805); }
  finally { await page.keyboard.up('Digit1'); }
  await until(page, () => battleScene.form === '人');
  const pos = await where(page);
  assert.equal(pos.room, 'trunk-hall');
  assert.ok(Math.abs(pos.x - 700) < 63, '狼衝沒有停在裂口籠的踩踏區 x=' + pos.x);
  await still(page);
  await walk(page, 820); await walk(page, 700);
  await settled(page, 'ch1-lift'); await still(page);
});

test('16 東翼與上層迴廊三階來回，舊樓梯入口落地安全', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall');
  await walk(page, 700); await hop(page, 820, 360); await walk(page, 938); await hop(page, 1070, 256);
  await walk(page, 1255); await hop(page, 1255, 145); await shot(page, '16-east-desktop');
  await jumpOut(page, 'trunk-upper'); await still(page); await shot(page, '16-upper-desktop');
  await walkOut(page, 1, 'trunk-east'); await still(page);
  await verifyEntries(page, [['trunk-east', 'stairs-up', 1100, 470], ['trunk-upper', 'stairs-down', 1420, 470]]);
});

test('12 從 x1335 直接跑或狼衝都能抵達東翼', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'trialDoor');
  assert.equal((await where(page)).x, 1335);
  await walkOut(page, 1, 'trunk-east'); await still(page);
  await enter(page, 'trunk-hall', 'trialDoor');
  await walk(page, 675); /* 先拉開 560px 以上的助跑距離，在 x1335 前進入急速 */
  await run(page, async () => {
    const s = battleScene;
    grantAbility('wolf', 'test'); await s.loadFormArt('wolf');
    S.transformMode = 'auto'; s.face = 1; s.mana = 100;
    window.wolfProof = { rush: false, bounce: false };
    s.events.on('postupdate', () => {
      if (s.quest.key === 'trunk-hall' && s.hero.x >= 1335 && s.hero.x <= 1545 && s.autoForm?.rush) window.wolfProof.rush = true;
      if (s.autoForm?.bounce) window.wolfProof.bounce = true;
    });
  });
  await page.keyboard.down('Digit1');
  try { await reached(page, 'trunk-east'); } finally { await page.keyboard.up('Digit1'); }
  await settled(page, 'trunk-east');
  assert.deepEqual(await run(page, () => window.wolfProof), { rush: true, bounce: false });
});

for (const job of JOBS) {
  const mobile = job === 'mechanic', size = mobile ? 'mobile' : 'desktop';
  const show = async (page, name) => { if (job !== 'appraiser') await shot(page, name + '-' + size); };

  test('17 西翼高口雙向走通，狼壁龕仍封住 ' + job, { timeout: 90000 }, async t => {
    const page = await open(t, { job, mobile });
    await enter(page, 'trunk-west', 'to-square');
    await walk(page, 595); await hop(page, 700, 362); await walk(page, 825); await hop(page, 945, 256);
    assert.equal(await run(page, () => battleScene.quest.routeDone('niche-wolf')), false);
    await show(page, '17-west'); await walkOut(page, 1, 'trunk-upper'); await still(page);
    await show(page, '17-upper'); await walkOut(page, -1, 'trunk-west'); await still(page);
    assert.equal((await where(page)).y, 256);
    assert.equal(await run(page, () => zoneWorld('trunk').chests.includes('trunk-wolf')), false);
  });

  test('48 裂口房缺口與岔路廳骨石台雙向走通 ' + job, { timeout: 90000 }, async t => {
    const page = await open(t, { job, mobile });
    await gates(page, ['ch1-stack']);
    await enter(page, 'ch1-lift', 'up');
    await walk(page, 735); await show(page, '48-lift');
    /* 踏空就放開方向。持續右推會在岔路廳繼續前進，落到第二階。 */
    await page.walkInput.direction(1);
    try {
      await until(page, () => battleScene.quest.key === 'ch1-lift' && battleScene.hero.body.bottom > 474);
    } finally { await page.walkInput.direction(0); }
    await settled(page, 'ch1-fork'); await still(page);
    assert.equal((await where(page)).y, 140);
    await walk(page, 770); await show(page, '48-fork'); await jumpOut(page, 'ch1-lift'); await still(page);
    if (job === 'builder') await verifyEntries(page, [['ch1-lift', 'stairs', 715, 470], ['ch1-fork', 'stairs-up', 680, 470]]);
  });

  test('50 岔路廳直走不誤落，從架高井口可下骸骨前廳 ' + job, { timeout: 120000 }, async t => {
    const page = await open(t, { job, mobile });
    await gates(page, ['ch1-stack']);
    await enter(page, 'ch1-fork', 'to-lift');
    await page.walkInput.direction(1);
    try { await page.waitForTimeout(1800); } finally { await page.walkInput.direction(0); }
    assert.equal((await where(page)).room, 'ch1-fork');
    assert.equal((await where(page)).y, 470);
    await hop(page, 880, 360); await walk(page, 917);
    await show(page, '50-fork');
    await hop(page, 1110, 360); /* 井口對面還有石台，想去東邊可以跳過 */
    await walkOut(page, -1, 'ch1-ante'); await still(page);
    assert.equal((await where(page)).y, 140);
    await show(page, '50-ante');
    await walk(page, 285); await jumpOut(page, 'ch1-fork'); await still(page);
    assert.equal((await where(page)).y, 360);
    if (job === 'builder') await verifyEntries(page, [['ch1-fork', 'stairs-ante', 885, 360], ['ch1-ante', 'stairs', 290, 470]]);
  });
}

test('49 岔路廳歇腳間從 x310 進去，從月光泉回岔路廳', { timeout: 90000 }, async t => {
  const page = await open(t);
  await gates(page, ['ch1-stack']);
  await enter(page, 'ch1-fork', 'to-lift');
  await walk(page, 310); await page.walkInput.use(); await settled(page, 'ch1-rest'); await still(page);
  await walk(page, await run(page, () => REST_ROOM.exit));
  await page.walkInput.use(); await settled(page, 'ch1-fork'); await still(page);
  assert.ok(Math.abs((await where(page)).x - 310) < 10);
});

test('51 骸骨前廳可進，Boss 門等老師開無名骸骨才雙向通行', { timeout: 90000 }, async t => {
  const page = await open(t);
  await gates(page, ['ch1-stack']);
  await enter(page, 'ch1-ante', 'to-fork');
  await walk(page, 940); await page.walkInput.use(); await still(page);
  assert.equal((await where(page)).room, 'ch1-ante');
  assert.match(await run(page, () => document.querySelector('#tutorialMsg').textContent), /老師/);
  assert.equal(await run(page, () => Passage.passable(Castle.openings('ch1-ante').find(o => o.id === 'to-boss'), 'ch1-ante')), false);
  await gates(page, ['ch1-stack', 'ch1-boss']);
  await page.walkInput.use(); await settled(page, 'ch1-boss'); await still(page);
  assert.equal(await run(page, () => battleScene.quest instanceof NamelessBoss), true);
  await walk(page, 150); await page.walkInput.use(); await settled(page, 'ch1-ante'); await still(page);
});

for (const mobile of [false, true]) {
  const size = mobile ? 'mobile' : 'desktop';
  test('東翼側井與裂口房 x1010 升降籠來回，老師關區時停在鐵板 ' + size, { timeout: 120000 }, async t => {
    const page = await open(t, { mobile });
    await enter(page, 'trunk-east', 'from-hall');
    await walk(page, 1540); await still(page);
    assert.equal((await where(page)).room, 'trunk-east');
    assert.match(await run(page, () => document.querySelector('#tutorialMsg').textContent), /老師/);
    await shot(page, 'east-cage-shut-' + size);
    await gates(page, ['ch1-stack']);
    await walk(page, 1425); await shot(page, 'east-cage-open-' + size);
    await walk(page, 1540); await settled(page, 'ch1-lift'); await still(page);
    await shot(page, 'east-cage-lift-' + size);
    await walk(page, 1125); await walk(page, 1010); await settled(page, 'trunk-east'); await still(page);
    if (!mobile) await verifyEntries(page, [['trunk-east', 'to-ch1', 1425, 470], ['ch1-lift', 'from-east', 1125, 470]]);
  });
}

for (const job of JOBS) {
  test('東翼狼衝撞牆後不會誤搭側井 ' + job, { timeout: 45000 }, async t => {
    const page = await open(t, { job });
    await gates(page, ['ch1-stack']);
    await enter(page, 'trunk-east', 'from-hall');
    await run(page, async () => {
      const s = battleScene;
      grantAbility('wolf', 'test'); await s.loadFormArt('wolf');
      S.transformMode = 'auto'; s.face = 1; s.mana = 100;
    });
    await page.keyboard.down('Digit1');
    try { await until(page, () => battleScene.autoForm?.bounce); }
    finally { await page.keyboard.up('Digit1'); }
    await until(page, () => battleScene.form === '人');
    await page.waitForTimeout(1150);
    assert.equal((await where(page)).room, 'trunk-east');
    await walk(page, 1425); await walk(page, 1540);
    await settled(page, 'ch1-lift'); await still(page);
  });
}
