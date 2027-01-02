/* v90 第 1 章 關 1 疊石庭：三職用按鍵從主幹走完整關、每個開口雙向走、無入口進房、亂按、重置、讀檔、蝙蝠密室、老師單開。
   解謎房的搬石頭用真的按鍵（按上抱起／放下、走路與一般跳上石塔）；房內走到按得到的位置用直接擺放代替。
   盤面解法由 puzzle-stack.js 在 node 裡搜出來。設 SHOTS=資料夾 會順便存截圖（含手機尺寸）。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..');
const P = require(path.join(ROOT, 'js/puzzles/puzzle-stack.js'));
const ROOMS = ['2', '3', '4', '5', '7', '8'];
const PHONE = { width: 844, height: 390 };

/* 從起手盤面搜最短解（不含重置、走出門） */
function solve(n) {
  const start = P.start(n), key = s => JSON.stringify(P.save(s)), seen = new Map([[key(start), null]]), queue = [start];
  while (queue.length) {
    const s = queue.shift();
    if (P.rooms[n].unlocked(s)) {
      const steps = [];
      for (let k = key(s); seen.get(k); k = seen.get(k).from) steps.unshift(seen.get(k));
      return { steps, end: s };
    }
    for (const a of P.actions(s)) {
      if (a.id === 'reset' || a.id === 'exit') continue;
      const next = P.apply(s, a), k = key(next);
      if (!seen.has(k)) { seen.set(k, { from: key(s), a, before: s, after: next }); queue.push(next); }
    }
  }
  throw new Error('無解：' + n);
}
const solutions = Object.fromEntries(ROOMS.map(n => [n, solve(n)]));
/* 解完以後存檔裡的樣子 */
const record = n => {
  const s = solutions[n].end;
  return { at: Object.entries(s.at).map(([i, l]) => i + ':' + l), on: Object.keys(s.on), seen: s.seen ? ['key'] : [] };
};
const startRecord = n => Object.entries(P.start(n).at).map(([i, l]) => i + ':' + l).sort();

async function open(t, { job = 'builder', viewport = { width: 1280, height: 720 }, touch = false, trial = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => {
    if (/Service worker is disabled because the context is sandboxed/i.test(e.message || '')) return;
    errors.push(e.message);
  });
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
  await page.evaluate(async j => {
    await showSelect(); S.tutorialDone = true; FOES.off = true;
    pickJob(j); startGame();
  }, job);
  await inRoom(page, 'trunk-hall');
  if (trial) await trialMode.set(page, true);
  return page;
}

const inRoom = (page, key) => page.waitForFunction(k => {
  const q = battleScene?.quest;
  return q?.key === k && battleScene.hero?.body?.blocked.down && !q.busy && q.phase !== 'scene' && !enteringExplore;
}, key, { timeout: 30000 });
/* 測試用的直接換房（只用在開口、亂按、讀檔那幾項；整關走一遍不用） */
const enter = async (page, key, at = '') => {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old);
  await inRoom(page, key);
  await page.waitForTimeout(400);
};
const put = (page, x, y) => page.evaluate(([x, y]) => { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; }, [x, y]);
const hero = page => page.evaluate(() => ({ x: battleScene.hero.x, y: battleScene.hero.body.bottom, form: battleScene.form, room: battleScene.quest.key }));
const landed = async page => {
  await page.waitForTimeout(120);
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.velocity.y) < 2, null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(60);
};
const press = async (page, key = 'ArrowUp', ms = 70) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
const closeTalk = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};

/* 島的左右界與踏面高度（畫面座標） */
const island = (page, id) => page.evaluate(id => {
  const b = battleScene.quest.stack, r = b.room.sites[id], [x1, x2] = b.g.span(r.left, r.right);
  return { x1, x2, y: b.siteY(id) ?? 470 };
}, id);

/* 用按鍵從一座島走或跳到另一座 */
async function hop(page, from, to) {
  const a = await island(page, from), b = await island(page, to);
  const overlap = [Math.max(a.x1, b.x1), Math.min(a.x2, b.x2)], dir = b.x1 + b.x2 > a.x1 + a.x2 ? 1 : -1;
  const arrow = dir > 0 ? 'ArrowRight' : 'ArrowLeft', cx = (b.x1 + b.x2) / 2;
  const startRoom = (await hero(page)).room;
  const fellInChute = async () => startRoom === 'stack-5' && to === 'door' && (await hero(page)).room === 'stack-6';
  const there = h => Math.abs(h.y - b.y) < 5 && h.x >= b.x1 - 24 && h.x <= b.x2 + 24;
  const jump = async () => { await page.keyboard.down('Space'); await page.waitForTimeout(420); await page.keyboard.up('Space'); await landed(page); };
  const holdUntil = async (key, ms, done) => {
    await page.keyboard.down(key);
    for (const t = Date.now(); Date.now() - t < ms;) { if (done(await hero(page))) break; await page.waitForTimeout(16); }
    await page.keyboard.up(key);
    await landed(page);
  };
  const wide = overlap[1] - overlap[0] > 16;
  if (b.y > a.y + 2 && wide) { /* 往下：走出石頭邊緣 */
    const d = b.x2 >= a.x2 - 24 ? 1 : b.x1 <= a.x1 + 24 ? -1 : dir;
    await put(page, d > 0 ? a.x2 - 14 : a.x1 + 14, a.y);
    await landed(page);
    /* 過了邊緣就放手（多走會越過下面那塊）；還站在上面就再點一下 */
    for (let k = 0; k < 8 && Math.abs((await hero(page)).y - a.y) < 5; k++) {
      await holdUntil(d > 0 ? 'ArrowRight' : 'ArrowLeft', k ? 40 : 700, h => h.y > a.y + 2 || (d > 0 ? h.x >= a.x2 + 12 : h.x <= a.x1 - 12));
    }
    if ((await hero(page)).y > b.y + 4) { await put(page, cx, (await hero(page)).y); await landed(page); await jump(); }
    const h = await hero(page);
    assert.ok(Math.abs(h.y - b.y) < 5 && (b.y >= 468 || h.x >= b.x1 - 24 && h.x <= b.x2 + 24), `往下 ${from}→${to} 落在 (${h.x | 0},${h.y | 0})`);
    return;
  }
  if (b.y < a.y - 2 && wide) { /* 正上方：原地往上跳 */
    await put(page, (overlap[0] + overlap[1]) / 2, a.y);
    await landed(page);
    await jump();
  } else {
    const gap = Math.max(0, b.x1 - a.x2, a.x1 - b.x2), leap = b.y < a.y - 2 || gap > 0;
    await put(page, dir > 0 ? a.x2 - 14 : a.x1 + 14, a.y);
    await landed(page);
    await page.keyboard.down(arrow);
    if (leap) await page.keyboard.down('Space');
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      const h = await hero(page);
      if ((dir > 0 ? h.x >= Math.min(cx, b.x1 + 40) : h.x <= Math.max(cx, b.x2 - 40)) && (!leap || Date.now() - t0 > 200)) break;
      await page.waitForTimeout(16);
    }
    await page.keyboard.up(arrow);
    if (leap) { await page.waitForTimeout(Math.max(0, 420 - (Date.now() - t0))); await page.keyboard.up('Space'); }
    await landed(page);
    if (b.y > a.y + 2 && Math.abs((await hero(page)).y - b.y) >= 5) { /* 往下的石頭被橋面蓋住：走到橋頭掉到地面再跳上去 */
      await holdUntil(arrow, 3000, h => h.y >= 466);
      if (b.y < 466) { await put(page, cx, 470); await landed(page); await jump(); }
    }
  }
  if (await fellInChute()) return;
  if (!there(await hero(page))) { /* 跳過頭或差一點：跟玩家一樣走兩步修正（各職業走速不同） */
    const back = (await hero(page)).x > cx; /* 走到目標中央就放手，多走會掉出石台 */
    await holdUntil(back ? 'ArrowLeft' : 'ArrowRight', 1500, q => back ? q.x <= cx + 6 : q.x >= cx - 6);
  }
  if (await fellInChute()) return;
  const h = await hero(page);
  assert.ok(there(h), `${from}→${to} 落在 (${h.x | 0},${h.y | 0})，要 x ${b.x1 | 0}～${b.x2 | 0} y ${b.y | 0}`);
}

/* 照解法一步步做：抱、放、拉桿 */
async function act(page, step) {
  const { a, before } = step;
  if (a.type === 'go') return hop(page, before.island, a.id);
  const spot = await page.evaluate(([type, id, isl]) => {
    const b = battleScene.quest.stack;
    if (type === 'pick') return { x: b.state.at[id].startsWith('home:') ? b.sprites[id].sprite.x : b.reachX(b.state.at[id]), island: isl };
    if (type === 'put') return { x: b.reachX(id), island: b.room.slots[id].island };
    if (type === 'drop') return { x: b.g.X(b.room.homes[id]?.[b.heldId()] ?? b.room.sites[id].x), island: id };
    return { x: b.g.X(b.room.controls[id].x), island: b.room.controls[id].island };
  }, [a.type, a.id, before.island]);
  const at = await island(page, spot.island);
  const x = a.type === 'use' ? spot.x : Math.max(at.x1 + 4, Math.min(at.x2 - 4, spot.x));
  await put(page, x, at.y);
  await landed(page);
  await page.waitForTimeout(150);
  assert.ok(Math.abs((await hero(page)).y - at.y) <= 5, `${a.type} ${a.id}：站不住`);
  await press(page);
  await page.waitForTimeout(450);
  const got = await page.evaluate(() => { const b = battleScene.quest.stack; return { at: b.state.at, on: b.state.on, held: b.heldId() }; });
  if (a.type === 'pick') assert.equal(got.held, a.id, `抱起 ${a.id}`);
  if (a.type === 'put') assert.equal(got.at[before.hold], a.id, `${before.hold} 放進 ${a.id}`);
  if (a.type === 'drop') assert.equal(got.at[before.hold], 'home:' + a.id, `${before.hold} 放回石堆`);
  if (a.type === 'use' && a.id !== 'key') assert.equal(got.on[a.id], true, `拉 ${a.id}`);
}

/* 解謎房：照解法解完，再走到出口那座島 */
async function play(page, n) {
  await inRoom(page, 'stack-' + n);
  await page.waitForTimeout(600);
  for (const step of solutions[n].steps) await act(page, step);
  await page.waitForFunction(() => typeof Ch1BoardView === 'undefined' || !Ch1BoardView.isOpen(), null, { timeout: 6000 });
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(k => zoneWorld('ch1-stack').solved.includes(k), 'stack-' + n), true, n + ' 房解開');
  assert.equal(await page.evaluate(() => battleScene.quest.stack.gateShown()), false, n + ' 房解開後石閘的圖收起來');
  const queue = [[solutions[n].end, []]], seen = new Set([solutions[n].end.island]);
  while (queue.length) {
    const [s, route] = queue.shift();
    if (s.island === P.rooms[n].door) { for (const [from, to] of route) await hop(page, from, to); return; }
    for (const a of P.actions(s)) {
      if (a.type !== 'go' || a.id === 'exit' || seen.has(a.id)) continue;
      seen.add(a.id);
      queue.push([P.apply(s, a), [...route, [s.island, a.id]]]);
    }
  }
  assert.fail(n + ' 房解完走不到出口');
}

/* 第 9 房守衛：走到石匠像前按上 → 對話 → 答三題 → 必須對戰（這裡直接判勝）→ 倒下疊回 → 結算 → 回倒塔 */
async function guard(page, tag) {
  await put(page, await page.evaluate(() => battleScene.quest.data.bossX - 110), 470);
  await landed(page);
  await press(page);
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await closeTalk(page);
  await page.waitForFunction(() => QuestUi.mode === 'quiz');
  await shot(page, tag('stack-9-quiz'));
  assert.equal(await page.evaluate(() => battleScene.quest.deal.length), 3);
  await page.evaluate(() => { QuestUi.state.picks = battleScene.quest.deal.map(i => i.ansIndex); QuestUi.lock = 0; QuestUi.submit(); });
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await closeTalk(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 20000 });
  await page.waitForTimeout(2500);
  await shot(page, tag('stack-9-fight'));
  await page.evaluate(() => battleScene.quest.won());
  await page.waitForFunction(() => QuestUi.mode === 'say', null, { timeout: 30000 }); /* v97 倒下先說一句，說完才結算 */
  assert.equal(await page.evaluate(() => $('questLine').textContent === StoryBeats.byId('guard-stack').lines[0]), true);
  await closeTalk(page);
  await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 30000 });
  await shot(page, tag('stack-9-result'));
  const got = await page.evaluate(() => { const w = zoneWorld('ch1-stack'); return { solved: w.solved, short: w.short }; });
  assert.ok(got.solved.includes('stack-guard') && got.short.includes('trunk'), JSON.stringify(got));
  await page.waitForFunction(() => performance.now() >= QuestUi.lock); /* 照玩家的節奏：演出鎖住的 1.2 秒過了再點 */
  /* 快轉時點擊偶爾落在防誤觸鎖裡而漏掉一下：鎖過了就點「繼續」，點到「接下來」那張真的出來為止（v94） */
  await page.waitForFunction(() => {
    if (document.querySelector('#questUi .tm-next')) return true;
    if (performance.now() >= QuestUi.lock) [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '繼續')?.click();
    return false;
  });
  await page.waitForFunction(() => document.querySelector('#questUi .tm-next') && performance.now() >= QuestUi.lock);
  await page.getByRole('button', { name: '回倒塔看看' }).click();
  await inRoom(page, 'stack-8');
}

const atRest = () => battleScene?.quest?.constructor?.name === 'RestRoom' || battleScene?.quest?.key === 'ch1-rest';
/* 第 8 房的回程石台：從地板用跳躍鍵一階一階上去，最後跳進頂口（石台只在打贏守衛後出現） */
async function climbToRest(page) {
  await put(page, 230, 470); await landed(page);
  for (const [x, top] of [[240, 380], [390, 290], [310, 200], [390, 110]]) {
    const h = await hero(page), dir = x > h.x ? 1 : -1, arrow = Math.abs(x - h.x) > 10 ? (dir > 0 ? 'ArrowRight' : 'ArrowLeft') : null;
    await page.keyboard.down('Space'); if (arrow) await page.keyboard.down(arrow);
    try {
      await page.waitForFunction(() => battleScene.hero.body.velocity.y < -20, null, { polling: 'raf', timeout: 4000 });
      if (arrow) { await page.waitForFunction(([x, d]) => (battleScene.hero.x - x) * d >= -6, [x, dir], { polling: 'raf', timeout: 4000 }); await page.keyboard.up(arrow); }
      await page.waitForFunction(() => battleScene.hero.body.velocity.y >= 0, null, { polling: 'raf', timeout: 4000 });
    } finally { await page.keyboard.up('Space'); if (arrow) await page.keyboard.up(arrow); }
    await landed(page);
    assert.ok(Math.abs((await hero(page)).y - top) <= 6, '回程石台跳不上 y' + top + ' ' + JSON.stringify(await hero(page)));
  }
  await page.keyboard.down('Space');
  try { await page.waitForFunction(atRest, null, { timeout: 15000 }); } finally { await page.keyboard.up('Space'); }
  await page.waitForTimeout(600);
}
/* 歇腳間回岔路廳：月光泉畫面走它的出口；改成一般房間之後走它通到岔路廳的開口 */
async function restToFork(page) {
  if (await page.evaluate(() => battleScene.quest.constructor.name === 'RestRoom')) {
    const x = await page.evaluate(() => REST_ROOM.exit);
    await put(page, x - 200, 470); await landed(page); await page.waitForTimeout(400);
    await put(page, x, 470);
    await page.waitForFunction(() => battleScene?.quest?.key === 'ch1-fork', null, { timeout: 10000 });
    await inRoom(page, 'ch1-fork');
  } else await leave(page, 'ch1-fork');
}

/* 用目前這一房的開口走到下一房：左右走出邊緣，缺口跳上去或落下，其餘上下站到樓梯前按上 */
async function leave(page, to) {
  if ((await hero(page)).room === to) { await inRoom(page, to); return; }
  const op = await page.evaluate(to => {
    const o = Castle.openings(battleScene.quest.key).find(o => o.to === to);
    const step = o?.pass === 'hole' && o.dir === 'up' && battleScene.quest.passage.steps.map(s => s.def).filter(d => d.x2 > o.x - (o.w || 150) / 2 && d.x1 < o.x + (o.w || 150) / 2).sort((m, n) => m.top - n.top)[0];
    return o && { dir: o.dir, x: o.x ?? null, y: o.y ?? 470, pass: o.pass || '', w: o.w || 150, top: step ? step.top : null };
  }, to);
  assert.ok(op, '有通到 ' + to + ' 的開口');
  if (op.pass === 'ride') { /* v93 升降籠：站到籠子中心等它開 */
    await put(page, op.x, op.y);
    await landed(page);
    await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 10000 });
  } else if (op.pass === 'hole' && op.dir === 'up') { /* v93 石台跳進天花板缺口 */
    await put(page, op.x, op.top);
    await landed(page);
    await page.keyboard.down('Space');
    await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 8000 }).finally(() => page.keyboard.up('Space'));
  } else if (op.pass === 'hole') { /* v93 走進地板缺口落下（石槽從右側安全台面走入） */
    const startX = await page.evaluate(to => {
      const o = Castle.openings(battleScene.quest.key).find(o => o.to === to);
      const right = o.x + (o.w || 150) / 2 + 70;
      /* 缺口貼著房間右端（右邊沒有站的地方）就從左邊走過去 */
      return o.shaft && o.land ? o.land[0] : right > battleScene.worldW - 60 ? o.x - (o.w || 150) / 2 - 70 : right;
    }, to);
    await put(page, startX, op.y);
    await landed(page);
    /* v95 安全台面有的在缺口左邊（崖頂缺口），往缺口那一側走 */
    const arrow = startX > op.x ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(arrow);
    await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 8000 }).finally(() => page.keyboard.up(arrow));
  } else if (op.dir === 'up' || op.dir === 'down') {
    await put(page, op.x, op.y);
    await landed(page);
    await press(page);
  } else {
    const key = op.dir === 'right' ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    await page.waitForFunction(k => battleScene?.quest?.key === k, to, { timeout: 20000 })
      .catch(async e => { throw new Error('走不到 ' + to + ' ' + JSON.stringify(await page.evaluate(() => [battleScene.quest.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]))); })
      .finally(() => page.keyboard.up(key));
  }
  await inRoom(page, to);
}

/* v92 第 6 房：石座拿天空羽翼 → 化蝠往上、再往右飛出崖口 */
async function takeWingAndFly(page) {
  assert.equal(await page.evaluate(() => abilityOwned('bat')), false);
  /* v95 還沒有二段跳的人，同一座石座先給靴子、跳過一次才升起羽翼 */
  if (await page.evaluate(() => !abilityOwned('airJump'))) {
    await page.waitForFunction(() => battleScene.quest.thing('ability-airJump').use, null, { timeout: 15000 });
    await page.evaluate(() => battleScene.quest.thing('ability-airJump').use());
    await page.waitForFunction(() => abilityOwned('airJump') && ['explore', 'puzzle'].includes(battleScene.quest.phase), null, { timeout: 15000 });
    await page.evaluate(() => battleScene.quest.onAirJump());
  }
  await page.waitForFunction(() => battleScene.quest.thing('ability-bat').use, null, { timeout: 8000 });
  await put(page, 860, 470); await landed(page); await press(page);
  await page.waitForFunction(() => abilityOwned('bat') && battleScene.quest.phase === 'explore', null, { timeout: 15000 });
  await page.evaluate(() => battleScene.loadFormArt('bat'));
  await put(page, 990, 470); await landed(page);
  await press(page, 'Digit2', 90);
  await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 8000 });
  await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.body.bottom < 205, null, { polling: 'raf', timeout: 8000 });
  await page.keyboard.down('ArrowRight');
  try { await page.waitForFunction(() => battleScene?.quest?.key === 'stack-7', null, { polling: 'raf', timeout: 10000 }); }
  finally { await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space'); }
  await inRoom(page, 'stack-7');
}

for (const job of ['builder', 'mechanic', 'appraiser']) {
  const phone = job === 'mechanic';
  test(`疊石庭整關走一遍（${job}${phone ? '，手機尺寸' : ''}）：從主幹走進去，解六間房走到守衛房`, { timeout: 600000 }, async t => {
    const page = await open(t, phone ? { job, viewport: PHONE, touch: true } : { job });
    const tag = name => name + '-' + job + (phone ? '-m' : '');
    /* 主幹底層大廳 → 升降台（按上）→ 岔路廳 → 疊石庭 */
    await put(page, 700, 470); await landed(page); await press(page);
    await inRoom(page, 'ch1-lift');
    await leave(page, 'ch1-fork');
    await put(page, 90, 470); await landed(page);
    await leave(page, 'stack-1');
    await shot(page, tag('stack-1'));
    await leave(page, 'stack-2');
    for (const [n, next] of [['2', 'stack-3'], ['3', 'stack-4'], ['4', 'stack-5'], ['5', 'stack-6'], ['7', 'stack-8'], ['8', 'stack-9']]) {
      if (n === '7') {
        await inRoom(page, 'stack-6');
        await page.waitForFunction(() => zoneWorld('ch1-stack').solved.includes('stack-6'), null, { timeout: 30000 });
        await shot(page, tag('stack-6'));
        await takeWingAndFly(page);
      }
      await shot(page, tag('stack-' + n));
      await play(page, n);
      await shot(page, tag('stack-' + n + '-solved'));
      await leave(page, next);
    }
    await shot(page, tag('stack-9'));
    await guard(page, tag);
    /* v95 打贏後第 8 房伸出石台：一階一階跳進頂口回歇腳間，再從歇腳間回岔路廳 */
    await shot(page, tag('stack-8-steps'));
    await climbToRest(page);
    await shot(page, tag('stack-8-rest'));
    await restToFork(page);
  });
}

test('每個開口雙向走一次：落在踏得住的地方，不掉進坑；樓梯和高台出口都通', { timeout: 400000 }, async t => {
  const page = await open(t);
  await enter(page, 'stack-1');
  await page.evaluate(([records, rooms]) => {
    const w = zoneWorld('ch1-stack');
    w.puzzle = Object.fromEntries(rooms.map((n, i) => ['stack-' + n, records[i]]));
    w.solved = ['stack-2', 'stack-3', 'stack-4', 'stack-5', 'stack-6', 'stack-7', 'stack-8', 'stack-guard'];
    w.short = ['trunk'];
  }, [ROOMS.map(record), ROOMS]);
  const pairs = await page.evaluate(() => ['ch1-fork', ...Array.from({ length: 10 }, (_, i) => 'stack-' + (i + 1))]
    .flatMap(k => Castle.openings(k).filter(o => o.to && (k.startsWith('stack') || o.to.startsWith('stack')))
      .map(o => ({ from: k, to: o.to, at: o.at, dir: o.dir, secret: !!o.ability }))));
  assert.ok(pairs.length >= 20, '開口數 ' + pairs.length);
  for (const p of pairs.filter(p => !p.secret)) {
    t.diagnostic(`開口 ${p.from}→${p.to}`);
    /* 從對面那一側進來，人就站在這個開口邊上 */
    await enter(page, p.from, await page.evaluate(([from, to]) => Castle.openings(from).find(o => o.to === to).id, [p.from, p.to]));
    const before = await hero(page);
    assert.ok(before.y <= 476, `${p.from} 進房後站得住（y=${before.y | 0}）`);
    if (p.from === 'ch1-fork' && p.to === 'stack-1') { await put(page, 90, 470); await landed(page); }
    /* v92 直接傳送進房會落在崖下（不落在高台出口）；這裡只看開口，當作已經飛上崖頂（能力通行在 ability-ch1-v92） */
    if (p.from === 'stack-6' && p.to === 'stack-7') { await page.evaluate(() => { battleScene.quest.route.done = true; }); await put(page, 1110, 220); await landed(page); }
    if (p.from === 'stack-6' && p.to === 'stack-7') {
      /* v95 崖頂中間是往肋骨長階的缺口：一般跳過去才到第 7 房 */
      await page.keyboard.down('ArrowRight');
      try {
        await page.waitForFunction(() => battleScene.hero.x >= 1225, null, { polling: 'raf', timeout: 8000 });
        await page.keyboard.down('Space');
        await inRoom(page, 'stack-7');
      } finally { await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight'); }
    } else if (p.dir === 'left' || p.dir === 'right') {
      /* 進房落點可能離邊緣有一段，但同一個高度直接走得到 */
      await leave(page, p.to);
    } else if (p.to === 'ch1-rest') { /* v95 回程石台通歇腳間：用真按鍵爬上去、再回得到岔路廳 */
      await climbToRest(page); await restToFork(page); continue;
    } else await leave(page, p.to);
    const h = await hero(page);
    assert.ok(h.y <= 476, `${p.from}→${p.to} 落地 y=${h.y | 0}`);
    await page.waitForTimeout(500);
    assert.equal((await hero(page)).room, p.to, `${p.from}→${p.to} 走過去不會馬上彈回`);
  }
});

test('每房不帶入口進房：站在地上、走得動、不掉坑', { timeout: 300000 }, async t => {
  const page = await open(t, { viewport: PHONE, touch: true });
  for (let i = 1; i <= 10; i++) {
    const key = 'stack-' + i;
    await enter(page, key);
    const a = await hero(page);
    assert.ok(a.y <= 476 && a.x > 0, `${key} 落點 (${a.x | 0},${a.y | 0})`);
    await shot(page, key + '-entry-m');
    const dir = a.x > 500 ? 'ArrowLeft' : 'ArrowRight';
    await press(page, dir, 250);
    await landed(page);
    const b = await hero(page);
    assert.equal(b.room, key);
    assert.ok(Math.abs(b.x - a.x) > 20, key + ' 走得動');
  }
});

test('守衛房：攻擊鍵可叫守衛出題；沒答題不能打，打贏前後都可走回倒塔', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'stack-9', 'from-8');
  const x = await page.evaluate(() => battleScene.quest.data.bossX - 120);
  await put(page, x, 470); await landed(page);
  const hp = await page.evaluate(() => battleScene.boss.getData('hp'));
  await press(page, 'z');
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await closeTalk(page);
  await page.waitForFunction(() => QuestUi.mode === 'quiz');
  for (let i = 0; i < 6; i++) await press(page, 'z', 120);
  assert.deepEqual(await page.evaluate(() => [QuestUi.mode, battleScene.quest.phase, battleScene.boss.getData('hp')]),
    ['quiz', 'explore', hp], '沒答題不能開戰或打傷守衛');
  await page.getByRole('button', { name: '先離開' }).click();
  await leave(page, 'stack-8');
  await page.evaluate(() => { zoneWorld('ch1-stack').solved.push('stack-guard'); });
  await enter(page, 'stack-9', 'from-8');
  await leave(page, 'stack-8');
});

/* 右上角重置鍵（確認之後那一步） */
const resetRoom = async page => {
  await page.waitForFunction(() => { const q = battleScene?.quest; return !!q && !q.busy && q.phase !== 'scene' && !q.resetBlock(); }, null, { timeout: 10000 });
  assert.ok(await page.evaluate(() => { const q = battleScene.quest; q.doReset(); return battleScene.quest !== q; }), '重置沒作用');
  await page.waitForFunction(() => battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, null, { timeout: 10000 });
};

test('亂按不會過；重置把盤面復位；手上有東西時重置不弄丟', { timeout: 500000 }, async t => {
  const page = await open(t);
  let seed = 7;
  const rand = n => (seed = (seed * 48271) % 2147483647) % n;
  for (const n of ROOMS) {
    await enter(page, 'stack-' + n);
    /* 只用按鍵亂走、亂跳、亂按上（不把人擺到機關旁邊） */
    for (let i = 0; i < 70; i++) {
      const key = ['ArrowLeft', 'ArrowRight', 'Space', 'ArrowUp', 'ArrowUp'][rand(5)];
      if (key === 'Space') await page.keyboard.down(rand(2) ? 'ArrowLeft' : 'ArrowRight');
      await press(page, key, key === 'ArrowUp' ? 70 : 80 + rand(380));
      await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight');
      await page.waitForTimeout(60);
      await closeTalk(page);
      if ((await hero(page)).room !== 'stack-' + n) await enter(page, 'stack-' + n); /* 走出這一房了就回來 */
    }
    assert.equal(await page.evaluate(k => zoneWorld('ch1-stack').solved.includes(k), 'stack-' + n), false, n + ' 房亂按不會解開');
    /* 從任何盤面都回得到起點：重進一次房（手上的放回原位），再按重置 */
    await enter(page, 'stack-' + (n === '2' ? '3' : '2'));
    await enter(page, 'stack-' + n);
    await resetRoom(page);
    const at = await page.evaluate(() => Object.entries(battleScene.quest.stack.state.at).map(([i, l]) => i + ':' + l).sort());
    assert.deepEqual(at, startRecord(n), n + ' 房重置');
    assert.equal(await page.evaluate(() => battleScene.quest.resetDirty()), false, n + ' 房重置後不算動過');
  }
  /* 抱著石頭按重置：手上清空、石頭回原位、之後照樣抱得起放得回 */
  await enter(page, 'stack-2');
  const pickUp = async () => {
    const stone = await page.evaluate(() => ({ x: battleScene.quest.stack.sprites.small.sprite.x }));
    await put(page, stone.x, 470); await landed(page); await press(page); await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => battleScene.quest.stack.heldId()), '抱起來了');
    return stone;
  };
  await pickUp();
  await resetRoom(page);
  assert.deepEqual(await page.evaluate(() => [battleScene.quest.stack.heldId() || '', !!Carry.holding()]), ['', false]);
  assert.deepEqual(await page.evaluate(() => Object.entries(battleScene.quest.stack.state.at).map(([i, l]) => i + ':' + l).sort()), startRecord('2'), '抱著重置沒弄丟石頭');
  const stone = await pickUp();
  await put(page, stone.x, 470); await landed(page);
  await press(page, 'z');
  await page.waitForFunction(() => !Carry.holding() && !Carry.busy());
  const at = await page.evaluate(() => Object.entries(battleScene.quest.stack.state.at).map(([i, l]) => i + ':' + l).sort());
  assert.deepEqual(at, startRecord('2'), '石堆顯示驚嘆號時，攻擊鍵會放回石頭');
});

test('讀檔：放好的石頭和拉過的桿都在，手上的東西回到上次放下的地方', { timeout: 300000 }, async t => {
  const page = await open(t);
  await enter(page, 'stack-4');
  const steps = solutions['4'].steps;
  let i = 0;
  while (i < steps.length && steps[i].a.type !== 'put') await act(page, steps[i++]);
  await act(page, steps[i++]);
  const placed = steps[i - 1];
  while (i < steps.length && steps[i].a.type !== 'pick') await act(page, steps[i++]);
  await act(page, steps[i++]); /* 第二塊抱在手上 */
  assert.ok(await page.evaluate(() => battleScene.quest.stack.heldId()));
  await page.evaluate(() => { save(true); flushAuto(); });
  await page.reload();
  await page.waitForFunction(() => preloadState.done);
  await trialMode.set(page, true);
  await page.evaluate(() => { FOES.off = true; continueGame(); });
  await inRoom(page, 'stack-4');
  const got = await page.evaluate(() => ({ at: battleScene.quest.stack.state.at, held: battleScene.quest.stack.heldId() }));
  assert.equal(got.held, null);
  assert.equal(got.at[placed.before.hold], placed.a.id, '放好的石頭還在架子上');
  const other = steps[i - 1].a.id;
  assert.ok(got.at[other].startsWith('home:'), other + ' 回到石堆');
  /* 壞掉的紀錄不會卡死：整房回起手盤面 */
  await page.evaluate(() => { zoneWorld('ch1-stack').puzzle['stack-4'] = { at: ['one:nowhere'], on: ['exit', 'x'], seen: [] }; });
  await enter(page, 'stack-3');
  await enter(page, 'stack-4');
  assert.deepEqual(await page.evaluate(() => Object.entries(battleScene.quest.stack.state.at).map(([i, l]) => i + ':' + l).sort()), startRecord('4'));
});

test('蝙蝠密室：解開第 5 房以前不能變身，解開後變蝙蝠從樓梯上去拿寶箱', { timeout: 200000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.relics = { wolf: true, bat: true, mist: true }; S.transformMode = 'manual'; });
  await enter(page, 'stack-5');
  await press(page, '2', 100);
  await page.waitForTimeout(500);
  assert.equal((await hero(page)).form, '人', '解謎中不能變身');
  const op = await page.evaluate(() => { const o = Castle.openings('stack-5').find(o => o.to === 'stack-10'); return { x: o.x, y: o.y ?? 470 }; });
  await put(page, op.x, op.y); await landed(page); await press(page); await page.waitForTimeout(1200);
  assert.equal((await hero(page)).room, 'stack-5', '沒變蝙蝠上不去');
  await page.evaluate(r => { const w = zoneWorld('ch1-stack'); w.puzzle = { 'stack-5': r }; w.solved = ['stack-5']; }, record('5'));
  await enter(page, 'stack-4');
  await enter(page, 'stack-5');
  await press(page, '2', 100);
  await page.waitForFunction(() => battleScene.form === '蝙蝠', null, { timeout: 8000 });
  await page.evaluate(([x, y]) => { const s = battleScene; s.hero.setPosition(x, y - 4); s.hero.setVelocity(0, 0); s.syncHeroBody(); }, [op.x, 470]);
  await page.waitForTimeout(300);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => battleScene?.quest?.key === 'stack-10', null, { timeout: 15000 }).finally(() => page.keyboard.up('Space'));
  await inRoom(page, 'stack-10');
  const chest = await page.evaluate(() => { const t = battleScene.quest.things.find(t => t.type === 'c1chest'); return { x: t.x, y: t.base, scraps: S.loot.scraps }; });
  await put(page, chest.x, chest.y); await landed(page); await press(page); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => S.loot.scraps), chest.scraps + 12);
  await press(page); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => S.loot.scraps), chest.scraps + 12, '寶箱只開一次');
  await shot(page, 'stack-10-chest');
});

test('老師只開「疊石庭」：岔路廳只有這一條路走得過去；沒開就有霧牆', { timeout: 200000 }, async t => {
  const page = await open(t, { trial: false });
  const gates = list => page.evaluate(list => {
    Gates.data = { at: Date.now(), classes: { 112: list }, columns: ['班級', '城門', '疊石庭', '懸門畫廊', '石巨人之廳', '無名骸骨'] };
    Gates.partial = null; Gates.entered?.clear(); S.cls = '112'; S.lit = []; gatesChanged();
  }, list);
  const tryLeft = async () => {
    await enter(page, 'ch1-fork');
    await put(page, 90, 470); await landed(page);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(900);
    return (await hero(page)).room;
  };
  await gates([]);
  assert.equal(await page.evaluate(() => Castle.isOpen('ch1-stack')), false);
  await gates(['ch1-boss']);
  assert.equal(await tryLeft(), 'ch1-fork', '沒開疊石庭：過不去');
  await gates(['ch1-stack']);
  assert.equal(await page.evaluate(() => Castle.isOpen('ch1-frames')), false);
  assert.equal(await tryLeft(), 'stack-1', '開了疊石庭：走得進去');
});

/* 螢幕座標（畫布 1170×540）上的 HUD：左上頭像與血條、右上三顆鈕 */
const hudRects = () => {
  const c = battleScene.game.canvas.getBoundingClientRect(), k = 1170 / c.width, m = 540 / c.height;
  return ['.hud-avatar', '#hudHpBarWrap', '.mp-bar', '#hudLvBar', '#btnMap', '#btnEquip', '#btnMenu'].map(q => {
    const b = document.querySelector(q).getBoundingClientRect();
    return { q, l: (b.left - c.left) * k, t: (b.top - c.top) * m, r: (b.right - c.left) * k, b: (b.bottom - c.top) * m };
  }).filter(r => r.r > r.l && r.b > r.t);
};

for (const [device, opts] of [['桌機', {}], ['手機', { viewport: PHONE, touch: true }]]) {
  test(`${device}：站在最高的台子上，主角的頭和頭上符號都在畫面裡、不被血條和按鈕蓋住，地面也還看得到`, { timeout: 500000 }, async t => {
    const page = await open(t, opts);
    for (const n of ROOMS) {
      await page.evaluate(([k, r]) => { const w = zoneWorld('ch1-stack'); (w.puzzle || (w.puzzle = {}))[k] = r; if (!w.solved.includes(k)) w.solved.push(k); }, ['stack-' + n, record(n)]);
      await enter(page, 'stack-' + n);
      const spots = await page.evaluate(() => {
        const b = battleScene.quest.stack;
        return Object.keys(b.room.sites).map(id => { const r = b.room.sites[id], [x1, x2] = b.g.span(r.left, r.right); return { id, x1, x2, y: b.siteY(id) ?? 470 }; });
      });
      const top = Math.min(...spots.map(s => s.y));
      let measured = 0;
      for (const spot of spots.filter(s => s.y <= top + 6)) {
        await put(page, (spot.x1 + spot.x2) / 2, spot.y - 2);
        await landed(page);
        if (Math.abs((await hero(page)).y - spot.y) > 6) continue;
        measured++;
        for (const carrying of [false, true]) {
          await page.evaluate(c => { const s = battleScene; s.markKind = () => 'new'; Object.defineProperty(s, 'carrying', { get: () => c, configurable: true }); }, carrying);
          await page.waitForTimeout(1200);
          const m = await page.evaluate(`(() => { const s = battleScene, cam = s.cameras.main, h = s.hero.body;
            const box = b => ({ l: b.left - cam.scrollX, t: b.top - cam.scrollY, r: b.right - cam.scrollX, b: b.bottom - cam.scrollY });
            const v = box(s.heroVisual.getBounds());
            /* 圖的上緣有留白（每張不一樣多），頭頂要從真的有顏色的那一列算起 */
            const f = s.heroVisual.frame, cv = document.createElement('canvas'), c2 = cv.getContext('2d');
            cv.width = f.realWidth; cv.height = f.realHeight;
            HeroPack.draw(c2, f);
            const px = c2.getImageData(0, 0, cv.width, cv.height).data; let blank = 0;
            for (let i = 3; i < px.length; i += 4) if (px[i] > 40) { blank = Math.floor((i >> 2) / cv.width); break; }
            const crown = v.t + blank * Math.abs(s.heroVisual.scaleY) + 3;
            const q = s.quest, hud = (${hudRects})(), a = q.mapArea;
            if (q.mapG.alpha > .4) hud.push({ q: '小地圖', l: a.x, t: a.top, r: 1150, b: a.bottom });
            return { hud, mark: box(s.heroMark.im.getBounds()), markOn: s.heroMark.im.visible,
              head: { l: s.hero.x - cam.scrollX - 24, r: s.hero.x - cam.scrollX + 24, t: crown, b: crown + 44 },
              feet: h.bottom - cam.scrollY, ground: 470 - cam.scrollY }; })()`);
          const where = `${device} 第 ${n} 房 ${spot.id}${carrying ? '（抱著東西）' : ''}`;
          assert.ok(m.markOn, where + ' 沒有符號');
          assert.ok(m.ground <= 541, where + ' 地面被推出畫面：' + m.ground);
          for (const [name, box] of [['頭', m.head], ['符號', m.mark]]) {
            assert.ok(box.t >= -1 && box.l >= -1 && box.r <= 1171, `${where} ${name}超出畫面 ${JSON.stringify(box)}`);
            const hit = m.hud.filter(r => box.l < r.r && box.r > r.l && box.t < r.b - 2 && box.b > r.t);
            assert.deepEqual(hit.map(r => r.q), [], `${where} ${name}被蓋住 ${JSON.stringify(box)}`);
          }
        }
        await shot(page, `high-${n}-${spot.id}${device === '手機' ? '-m' : ''}`);
        await page.evaluate(() => { delete battleScene.markKind; delete battleScene.carrying; });
      }
      assert.ok(measured, `第 ${n} 房沒有量到最高的台子`);
    }
  });

  test(`${device}：走到每樣東西旁邊，名牌彼此不疊在一起`, { timeout: 500000 }, async t => {
    const page = await open(t, opts);
    for (const [n, solved] of [...ROOMS.map(n => [n, false]), ...ROOMS.map(n => [n, true])]) {
      await page.evaluate(([k, r, done]) => {
        const w = zoneWorld('ch1-stack'); (w.puzzle || (w.puzzle = {}))[k] = r;
        w.solved = w.solved.filter(x => x !== k); if (done) w.solved.push(k);
      }, ['stack-' + n, solved ? record(n) : { at: startRecord(n), on: [], seen: [] }, solved]);
      await enter(page, 'stack-' + n);
      const spots = await page.evaluate(() => battleScene.quest.things.filter(t => t.use && t.r > 0).map(t => ({ id: t.id || t.type, x: t.x, y: t.base ?? 470 })));
      for (const spot of [{ id: '進房', x: null }, ...spots]) {
        if (spot.x !== null) { await put(page, spot.x, spot.y - 2); await landed(page); }
        await page.waitForTimeout(700);
        const clash = await page.evaluate(() => {
          const list = battleScene.quest.plates.filter(p => p.t.visible && p.t.alpha > .5).map(p => ({ text: p.t.text, b: p.t.getBounds() }));
          const out = [], mark = battleScene.heroMark;
          if (mark.im.visible) list.push({ text: '頭上符號', b: mark.im.getBounds() });
          list.forEach((a, i) => list.slice(i + 1).forEach(c => {
            if (a.b.left < c.b.right - 3 && a.b.right > c.b.left + 3 && a.b.top < c.b.bottom - 4 && a.b.bottom > c.b.top + 4) out.push(a.text + '／' + c.text);
          }));
          return out;
        });
        assert.deepEqual(clash, [], `${device} 第 ${n} 房${solved ? '（解開後）' : ''} 走到 ${spot.id}`);
      }
    }
  });
}
