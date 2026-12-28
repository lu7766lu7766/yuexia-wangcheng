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
      trialSteps: ZONES.rooms['trial-field'].steps.every(p => p.x1 >= 60 && p.x2 <= 350 && p.x2 - p.x1 >= 160)
    };
  });
  assert.deepEqual(result, { errors: [], trial: [['hole', 1470, 'fromHall'], ['hole', 165, 'to-trial']], trialSteps: true });
});

test('11 主幹歇腳間從 x540 進去、從泉水回程口回主幹', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'from-west');
  await walk(page, 540); await page.walkInput.use(); await settled(page, 'rest'); await still(page);
  await walk(page, await run(page, () => REST_ROOM.exit));
  await page.walkInput.use(); await settled(page, 'trunk-hall'); await still(page);
  assert.ok(Math.abs((await where(page)).x - 540) < 10);
});

test('13 既有渡船在老師只開信使大廳時仍可來回', { timeout: 90000 }, async t => {
  const page = await open(t);
  await gates(page, ['pro-02']);
  await enter(page, 'cloud-pier', 'to-bridge');
  assert.equal(await run(page, () => Castle.gateStatus('pro-01').open), false);
  await walk(page, 820); await page.walkInput.use();
  const board = page.getByRole('button', { name: '上船，去主幹大廳' });
  while (!await board.isVisible()) await page.getByRole('button', { name: '繼續' }).click();
  await until(page, () => performance.now() >= QuestUi.lock);
  await board.click(); await settled(page, 'trunk-hall'); await still(page);
  await walk(page, 230); await page.walkInput.use(); await settled(page, 'cloud-pier'); await still(page);
});

for (const job of JOBS) {
  const mobile = job === 'mechanic';
  test('12 大廳與試煉場來回，回程石台不能繞過斷橋 ' + job, { timeout: 120000 }, async t => {
    const page = await open(t, { job, mobile }), size = mobile ? 'mobile' : 'desktop';
    await enter(page, 'trunk-hall', 'from-west');
    await walk(page, 1335);
    if (job !== 'appraiser') await shot(page, '12-hall-' + size);
    await walkOut(page, 1, 'trial-field'); await still(page);
    assert.equal((await where(page)).y, 140, '從大廳落在試煉場的承接台');
    await walk(page, 240); await hop(page, 380, 470);
    await page.walkInput.jump(true); await page.walkInput.direction(1);
    try { await until(page, () => battleScene.hero.x >= 465); } finally { await page.walkInput.direction(0); await page.walkInput.jump(false); }
    await settled(page, 'trial-field');
    assert.ok((await where(page)).x < 430, '普通跳穿過斷橋');
    assert.deepEqual(await run(page, () => [airJumpUnlocked(), Object.values(S.relics || {}).some(Boolean)]), [false, false]);
    await walk(page, 272); await hop(page, 205, 360); await hop(page, 260, 250); await hop(page, 165, 140);
    if (job !== 'appraiser') await shot(page, '12-trial-' + size);
    await jumpOut(page, 'trunk-hall'); await still(page);
    assert.ok((await where(page)).x < 1395, '回到缺口西邊');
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

test('16 東翼與上層迴廊三階來回，舊樓梯入口落地安全', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-east', 'from-hall');
  await walk(page, 700); await hop(page, 820, 360); await walk(page, 938); await hop(page, 1070, 256);
  await walk(page, 1255); await hop(page, 1255, 145); await shot(page, '16-east-desktop');
  await jumpOut(page, 'trunk-upper'); await still(page); await shot(page, '16-upper-desktop');
  await walkOut(page, 1, 'trunk-east'); await still(page);
  await verifyEntries(page, [['trunk-east', 'stairs-up', 1100, 470], ['trunk-upper', 'stairs-down', 1420, 470]]);
});

test('12 試煉場缺口兩側保留通往東翼的普通跳躍路線', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'trunk-hall', 'from-west');
  await walk(page, 1375); await hop(page, 1570, 470); await walkOut(page, 1, 'trunk-east'); await still(page);
  await walkOut(page, -1, 'trunk-hall');
  await walk(page, 1565); await hop(page, 1365, 470);
  assert.ok((await where(page)).x < 1395);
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
    await walkOut(page, 1, 'ch1-fork'); await still(page);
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
    await walk(page, 170); await jumpOut(page, 'ch1-fork'); await still(page);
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
