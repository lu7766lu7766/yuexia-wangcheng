/* v94 分揀室、回信室跑圖房測試共用：開遊戲、換房、擺主角、自動走路的玩家。
   放在子資料夾，tools/test.cjs 不會把它當成一支測試。 */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..', '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, { job = 'builder', foes = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.lit = ['pro-01']; FOES.off = !foes; pickJob(job); startGame();
  }, [job, foes]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => {
    /* 自動玩家：照步驟按方向鍵與跳。{to} 走到 x；{jump,dir,until} 走到 jump 起跳、飛到 until 放開；
       {wait} 等條件；{blade,dir,until} 邊躲擺錘邊前進 */
    const real = KeyInput.isDown, bot = window.bot = { right: false, left: false, jump: false };
    KeyInput.isDown = a => a in bot ? bot[a] || real(a) : real(a);
    window.stop = () => { bot.right = bot.left = bot.jump = false; };
    window.seen = {};
    window.runSteps = (list, room, limit = 60000) => new Promise(done => {
      let i = 0, stage = 0; const t0 = performance.now(), falls0 = battleScene.quest.run?.falls || 0;
      window.seen = {};
      const tick = () => {
        const s = battleScene, q = s.quest, h = s.hero, b = h?.body, falls = (q?.run?.falls || 0) - falls0;
        const st = list[i];
        /* 走跑圖路線不該被機關打到：掉一次就停下來回報 */
        if (!st || q?.key !== room || falls > 0 || performance.now() - t0 > limit) {
          stop(); return done({ ok: !st && falls <= 0, at: i, key: q?.key, x: Math.round(h.x), y: Math.round(b.bottom), falls, ms: Math.round(performance.now() - t0) });
        }
        const floor = b.blocked.down, next = () => { i++; stage = 0; };
        if (st.to !== undefined) {
          stage ||= h.x < st.to ? 'right' : 'left'; bot.right = stage === 'right'; bot.left = stage === 'left';
          if (stage === 'right' ? h.x >= st.to : h.x <= st.to) { stop(); next(); }
        } else if (st.jump !== undefined) {
          const dir = st.dir || 'right', past = x => dir === 'right' ? h.x >= x : h.x <= x;
          if (stage === 0) { bot[dir] = true; if (past(st.jump) && floor) { bot.jump = true; BattleInput.jumpTap = true; stage = 1; } }
          else if (stage === 1) { if (!floor) stage = 2; }
          else { bot[dir] = st.until === undefined || !past(st.until); if (floor) { stop(); next(); } else if (b.velocity.y > 0) bot.jump = false; }
        } else if (st.blade) {
          /* 刀迎面盪過來才跳；刀往遠處盪時在後面等。69＝刀刃半寬＋受擊箱半寬 */
          const dir = st.dir || 'right', k = dir === 'right' ? 1 : -1;
          const p = q.thing(st.blade).tip, now = performance.now(), v = st.px === undefined ? 0 : (p.x - st.px) / Math.max(8, now - st.pt) * 1000 * k; st.px = p.x; st.pt = now;
          const gap = (p.x - h.x) * k, coming = v < -80;
          if (!floor) bot[dir] = true;
          else bot[dir] = gap < -69 || coming || gap > 180;
          if (floor && coming && gap > 45 && gap - 69 < (260 - v) * .2) { bot.jump = true; BattleInput.jumpTap = true; }
          else if (b.velocity.y > 0) bot.jump = false;
          if ((h.x - st.until) * k >= 0 && floor) { stop(); next(); }
        } else {
          stop(); if (new Function('s', 'q', 'h', 'return ' + st.wait)(s, q, h)) next();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  });
  return page;
}

/* 條件從「不成立」變成「成立」的那一刻（剛停的蒸汽、剛降下來的吊台）：之後有一整段時間可以走 */
const fresh = (key, expr) => `(()=>{const o=!!(${expr}),r=o&&window.seen['${key}']===false;window.seen['${key}']=o;return r})()`;

const run = (page, fn, arg) => page.evaluate(fn, arg);
async function inRoom(page, key) {
  await page.waitForFunction(k => { const q = battleScene?.quest; return q && !q.old && q.key === k && battleScene.hero?.body?.blocked.down && !q.busy && !q.passage?.riding && !enteringExplore; }, key, { timeout: 30000 });
}
async function jump(page, key, at = '') {
  await run(page, ([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
}
const put = (page, x, y = 470) => run(page, ([x, y]) => { const s = battleScene, q = s.quest; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); q.lastX = x; if (q.run) q.run.safe = [x, y]; }, [x, y]);
const solve = (page, zone, flags) => run(page, ([z, list]) => { const w = zoneWorld(z); w.solved = [...list]; delete w.puzzle; }, [zone, flags]);
async function route(page, room, steps, label) {
  const r = await run(page, ([s, k]) => runSteps(s, k), [steps, room]);
  assert.ok(r.ok, label + ' 卡在第 ' + r.at + ' 步 ' + JSON.stringify(r));
  return r;
}
/* 按著方向走到換房 */
async function walkOut(page, dir, to) {
  await run(page, d => { bot[d] = true; }, dir);
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}
/* 站上升降籠等它開（主走道上的籠子附近有怪時要站比較久，所以等的是換房，不是固定時間） */
const rideOn = async (page, x, to, y = 470) => { await page.waitForTimeout(400); await put(page, x, y); await inRoom(page, to); }; /* 剛進房先等一下：人要先「在籠子外面」過，籠子才會認得是走上去的 */
/* 在頂口正下方起跳，跳進上面的房間 */
async function jumpUp(page, to) {
  await run(page, () => { bot.jump = true; BattleInput.jumpTap = true; });
  try { await inRoom(page, to); } finally { await run(page, () => stop()); }
}

/* 跳得到嗎：從房間兩端的地面一層一層往外長，每一步水平 ≤190、往上 ≤118；回傳踩不到的地面段與石台 */
const unreachable = (page, rooms) => run(page, rooms => rooms.flatMap(key => {
  const d = ZONES.rooms[key], out = [];
  const spans = d.things.filter(t => t.type === 'run-crumble' || t.type === 'run-mover').map(t => ({ x1: Math.min(t.x1, t.x1 + (t.to?.x || 0)), x2: Math.max(t.x2, t.x2 + (t.to?.x || 0)), top: t.top ?? GROUND_Y, low: t.to?.top ?? t.top ?? GROUND_Y }));
  const ground = []; let last = 0;
  for (const g of [...d.gaps].sort((a, b) => a.from - b.from)) { ground.push({ x1: last, x2: g.from, top: GROUND_Y }); last = g.to; }
  ground.push({ x1: last, x2: d.width, top: GROUND_Y });
  const hi = p => Math.min(p.top, p.low ?? p.top), lo = p => Math.max(p.top, p.low ?? p.top);
  const all = [...ground, ...d.steps.map(s => ({ ...s })), ...spans];
  for (const start of [ground[0], ground.at(-1)]) {
    const reach = [start], left = all.filter(p => p !== start);
    for (let grew = true; grew;) {
      grew = false;
      for (const p of [...left]) if (reach.some(q => hi(q) - lo(p) <= 118 && q.x1 <= p.x2 + 190 && q.x2 >= p.x1 - 190)) { reach.push(p); left.splice(left.indexOf(p), 1); grew = true; }
    }
    for (const p of left) out.push(key + ' 從 x' + start.x1 + ' 到不了 x' + p.x1 + ' y' + p.top);
  }
  return out;
}), rooms);

/* 掉坑：每個坑都回得到坑外、只扣一點血；剩 1 滴血掉下去也不會死 */
async function pits(page, rooms) {
  for (const key of rooms) {
    await jump(page, key);
    const gaps = await run(page, () => battleScene.quest.data.gaps);
    for (const g of gaps) {
      await page.waitForTimeout(1000);
      const before = await run(page, x => { const s = battleScene; s.hp = s.maxhp; s.invulnUntil = 0; s.hero.setPosition(x, GROUND_Y + 60); s.hero.setVelocity(0, 200); s.syncHeroBody(); s.quest.lastX = x; return s.maxhp; }, (g.from + g.to) / 2);
      await page.waitForFunction(() => { const s = battleScene; return s.hero.body.blocked.down && s.hero.body.bottom <= GROUND_Y + 2; }, null, { timeout: 10000 });
      const r = await run(page, () => ({ key: battleScene.quest.key, x: battleScene.hero.x, hp: battleScene.hp }));
      assert.equal(r.key, key); assert.ok(r.x < g.from || r.x > g.to, key + ' 回到坑外 ' + JSON.stringify([g, r]));
      assert.ok(r.hp >= before - Math.ceil(before * .08) && r.hp < before, key + ' 扣血 ' + r.hp + '/' + before);
    }
    if (!gaps.length) continue;
    await page.waitForTimeout(1000);
    await run(page, x => { const s = battleScene; s.hp = 1; s.invulnUntil = 0; s.hero.setPosition(x, GROUND_Y + 60); s.syncHeroBody(); }, (gaps[0].from + gaps[0].to) / 2);
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom <= GROUND_Y + 2, null, { timeout: 10000 });
    assert.deepEqual(await run(page, () => [battleScene.hp, battleScene.dead]), [1, false], key);
  }
}

/* v95 每間 10～20 隻、分 3～4 波，走過每一段怪才出來 */
async function waves(page, rooms) {
  const out = {};
  for (const key of rooms) {
    await jump(page, key);
    await run(page, () => { battleScene.invulnUntil = 1e12; });
    const list = await run(page, () => battleScene.quest.data.things.find(t => t.type === 'run-course').waves);
    const total = list.reduce((n, w) => n + w.mobs.length, 0);
    assert.ok(total >= 10 && total <= 20 && list.length >= 3 && list.length <= 4, key + ' ' + total + ' 隻 ' + list.length + ' 波');
    assert.equal(list[0].mobs.filter(m => m[1] === list[0].mobs[0][1]).length, 1, key + ' 第一波的主角怪先只出一隻，旁邊陪的是看過的');
    const count = () => run(page, () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead')).length);
    for (const w of list) { await put(page, (w.zone[0] + w.zone[1]) / 2); await page.waitForTimeout(900); }
    assert.ok(await count() >= total - 2, key + ' 走過三段，怪都出來了 ' + await count() + '/' + total);
    out[key] = total;
  }
  return out;
}

module.exports = { open, fresh, run, inRoom, jump, put, solve, route, walkOut, rideOn, jumpUp, unreachable, pits, waves, JOBS };
