/* v97 探索場地「星圖穹頂」：真按鍵、一級、沒裝備、沒有能力，從斷軌懸橋走進來，轉動星圖環爬到穹頂，轉開絞盤放下星梯，從地面爬回去。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, phone, foes) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: phone ? { width: 844, height: 390 } : { width: 1170, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async ([job, foes]) => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = !foes; await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['班級'] }; Gates.partial = null; Gates.last = Date.now(); }, [job, !!foes]);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore && battleScene.kbReady, null, { timeout: 40000 });
  return page;
}
async function enter(page, room, at) {
  await page.evaluate(([room, at]) => { Lantern.off = true; battleScene.quest.old = true; Zones.enter(room, at); }, [room, at]);
  await inRoom(page, room);
}
const inRoom = (page, room) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && !battleScene.passageSlide && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 20000 }).catch(async e => { throw new Error('沒到 ' + room + '：' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.key, battleScene?.hero?.x | 0, battleScene?.hero?.body?.bottom | 0, battleScene?.quest?.busy, !!battleScene?.passageSlide, battleScene?.kbReady, battleScene?.dead, zoneWorld('pro-01').solved])) + e.message); });
const pos = page => page.evaluate(() => [battleScene.quest.key, Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)]);
/* 走位與起跳都在頁面裡按鍵放鍵（送的是鍵盤事件）：機器忙的時候從外面送會晚到幾百毫秒，窄台子上就走過頭掉下去 */
const drive = (page, opt) => page.evaluate(({ key, x, jump }) => new Promise(done => {
  const codes = { ArrowLeft: 37, ArrowRight: 39, Space: 32 }, send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, keyCode: codes[code], which: codes[code], bubbles: true }));
  const s = battleScene, h = s.hero, t0 = performance.now(); let walking = !!key, air = false, frames = 0;
  if (key) send('keydown', key);
  if (jump) send('keydown', 'Space');
  const end = () => { if (walking) send('keyup', key); if (jump) send('keyup', 'Space'); done(); };
  const tick = () => {
    frames++;
    if (walking && x !== null && (key === 'ArrowRight' ? h.x >= x : h.x <= x)) { walking = false; send('keyup', key); }
    if (!h.body.blocked.down) air = true;
    if (performance.now() - t0 > (jump ? 5000 : 15000)) return end();
    if (jump ? air && h.body.blocked.down && h.body.velocity.y >= 0 : !walking) return end();
    if (jump && !air && frames > 30) return end();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), opt);
/* 走到 x */
async function walk(page, x) {
  for (let i = 0; i < 4; i++) {
    const [, from] = await pos(page);
    if (Math.abs(from - x) < 30) return; /* 掉幀時一格就走二十幾 px */
    /* 放開鍵之後還會滑一小段：提早放 */
    await drive(page, { key: from < x ? 'ArrowRight' : 'ArrowLeft', x: from < x ? x - 22 : x + 22, jump: false });
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5, null, { polling: 'raf', timeout: 3000 });
  }
}
/* 跳到 [x1,x2] 這塊台子上：起跳後往台子中間靠 */
async function hop(page, x1, x2, top) {
  const mid = (x1 + x2) / 2; let moves = 0;
  for (let i = 0; i < 4; i++) {
    const [room, x, y] = await pos(page); if (y === top && x > x1 - 25 && x < x2 + 25) return;
    /* 台子不相連時先走到自己這塊的邊上再跳，跟真人一樣 */
    const mine = await page.evaluate(([x, y]) => { const p = battleScene.ledges.find(p => p.top === y && x > p.x1 - 22 && x < p.x2 + 22); return p && [p.x1, p.x2]; }, [x, y]);
    if (mine && (mine[1] < x1 || mine[0] > x2)) {
      /* 離目標邊約 100px 起跳：貼著邊跳，跑得快的職業會在升到台面之前就鑽過台子底下 */
      const from = Math.max(mine[0] + 26, Math.min(mine[1] - 26, mine[1] < x1 ? x1 - 100 : x2 + 100));
      if (Math.abs(x - from) > 32 && moves++ < 3) { await walk(page, from); i--; continue; }
    }
    const near = Math.max(x1 + 20, Math.min(x2 - 20, x)), key = near > x ? 'ArrowRight' : near < x ? 'ArrowLeft' : null;
    await drive(page, { key, x: key === 'ArrowRight' ? x1 + 15 : x2 - 15, jump: true });
    await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.velocity.y >= 0, null, { polling: 'raf', timeout: 4000 });
  }
  assert.fail(`跳不上 ${x1}-${x2}@${top}（中間 ${mid}），停在 ${JSON.stringify(await pos(page))}`);
}
/* 等地刺縮回去再一口氣走過去 */
async function past(page, id, x) {
  await page.waitForFunction(id => battleScene.quest.things.find(t => t.def.id === id).out, id, { polling: 'raf', timeout: 5000 });
  await page.waitForFunction(id => !battleScene.quest.things.find(t => t.def.id === id).out, id, { polling: 'raf', timeout: 5000 });
  await walk(page, x);
}
const act = page => page.keyboard.press('ArrowUp', { delay: 60 });
const chest = (page, id) => page.waitForFunction(id => zoneWorld('pro-03').chests.includes(id), id, { timeout: 4000 });
/* 站在星台上（或星軸前）按上，等整圈轉完 */
async function turn(page, id, angle) {
  await page.waitForFunction(id => !battleScene.quest.things.find(t => t.def.id === id).turning, id, { polling: 'raf', timeout: 5000 });
  await page.waitForTimeout(500); await act(page);
  await page.waitForFunction(([id, angle]) => { const t = battleScene.quest.things.find(t => t.def.id === id); return !t.turning && Math.round(t.angle) === angle; }, [id, angle], { polling: 'raf', timeout: 8000 });
}
/* 擺錘：刀迎面盪過來才跳、盪遠時在後面等（跟城牆外壁的測試同一套，這裡往右走） */
const blade = (page, id, until) => page.evaluate(([id, until]) => new Promise((done, fail) => {
  const real = KeyInput.isDown, bot = { right: false, jump: false }, t0 = performance.now(); let px, pt;
  KeyInput.isDown = a => a in bot ? bot[a] || real(a) : real(a);
  const tick = () => {
    const h = battleScene.hero, b = h.body, p = battleScene.quest.things.find(t => t.def.id === id).tip, now = performance.now();
    const v = px === undefined ? 0 : (p.x - px) / Math.max(8, now - pt) * 1000, gap = p.x - h.x, coming = v < -80, floor = b.blocked.down; px = p.x; pt = now;
    bot.right = !floor || gap < -69 || coming || gap > 130;
    if (floor && coming && gap > 45 && gap - 69 < (260 + v) * .15) { bot.jump = true; BattleInput.jumpTap = true; } else if (b.velocity.y > 0) bot.jump = false;
    if ((h.x >= until && floor) || now - t0 > 15000) { KeyInput.isDown = real; return h.x >= until ? done() : fail(new Error('過不了擺錘，停在 ' + h.x)); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), [id, until]);
/* 按著走到換房就放開：一直按到房間載完，機器一慢就多走幾步（沉水迴廊入口左邊 70px 就是缺口） */
const opened = async (page, to, key) => {
  await page.keyboard.down(key);
  await page.waitForFunction(k => battleScene?.quest?.key === k, to, { polling: 'raf', timeout: 20000 }).finally(() => page.keyboard.up(key));
  await inRoom(page, to);
};

const LADDER = [[1740, 1860, 360], [1720, 1840, 245], [1760, 1880, 130], [1720, 1840, 15], [1760, 1880, -100], [1720, 1840, -215], [1760, 1880, -330], [1720, 1840, -450], [1760, 1880, -570]];

for (const [job, phone, route] of [['builder', false, 'inner'], ['mechanic', true, 'outer'], ['appraiser', false, 'inner']]) test(`${job}：斷軌懸橋進穹頂 → 轉三座星圖環爬上去（${route === 'inner' ? '夾層' : '外廊'}）→ 絞盤放星梯 → 從地面爬回穹頂`, { timeout: 300000 }, async t => {
  const page = await open(t, job, phone);
  await enter(page, 'map-r2', 'to-dome');
  assert.equal(await page.evaluate(() => Object.values(['airJump', 'wolf', 'bat', 'mist']).filter(k => abilityOwned(k)).length), 0, '不靠能力');
  await opened(page, 'stardome', 'ArrowRight');
  const v = await page.evaluate(() => { const v = battleScene.cameras.main.worldView; return [v.x, v.right, v.y]; });
  assert.ok(v[0] < 230 && v[1] > 350 && v[2] <= 10, '星匣台在畫面裡 ' + v);
  /* 星梯還沒放下來：右邊只有地面 */
  await walk(page, 1800); await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await pos(page))[2], 470);
  /* 第一座環：坐到最上面，跳到星匣台 */
  await walk(page, 700); await hop(page, 505, 615, 420);
  for (const angle of [45, 90, 135, 180]) await turn(page, 'ring-a', angle);
  assert.equal((await pos(page))[2], 60, '星台帶著人走到最上面');
  await hop(page, 230, 350, 40);
  await walk(page, 290); await act(page); await chest(page, 'dome-ledge');
  /* 掉回地面只是再搭一次 */
  await walk(page, 450); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom === 470, null, { timeout: 5000 });
  await walk(page, 760); await hop(page, 505, 615, 420);
  /* 轉了四格，環回到原來的樣子 */
  for (const angle of [225, 270, 315]) await turn(page, 'ring-a', angle);
  await hop(page, 820, 1250, 80);
  /* 迴廊：看準擺錘跳過去，上第二座環（順時針） */
  await walk(page, 870); await page.waitForFunction(() => battleScene.quest.things.find(t => t.def.id === 'swing').tip.x > 1100, null, { polling: 'raf', timeout: 8000 });
  await blade(page, 'swing', 1190);
  await hop(page, 1245, 1345, 35);
  await turn(page, 'ring-b', 300); await turn(page, 'ring-b', 240);
  assert.equal((await pos(page))[2], -250);
  await hop(page, 480, 1300, -330);
  if (route === 'outer') {
    await hop(page, 1140, 1240, -420); await hop(page, 900, 1080, -512);
    await walk(page, 1040); await past(page, 'spike', 915);
    const drift = "battleScene.quest.things.find(t => t.def.id === 'drift').ledge.x1";
    /* 星板剛靠過來就走上去（跟外廊齊高），讓它帶到另一頭再走下來 */
    await page.waitForFunction(drift + ' < 760', null, { polling: 'raf', timeout: 9000 }); await page.waitForFunction(drift + ' > 788', null, { polling: 'raf', timeout: 9000 });
    await walk(page, 860);
    await page.waitForFunction(drift + ' < 702', null, { polling: 'raf', timeout: 9000 });
    assert.equal((await pos(page))[2], -512, '星板載著人走');
    await walk(page, 660); assert.equal((await pos(page))[2], -512);
    await walk(page, 520); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom === -330, null, { timeout: 5000 });
  }
  /* 夾層：走進去看得到裡面，頂是實心的 */
  await walk(page, 900); assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進夾層看得到裡面');
  await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await pos(page))[2], -330, '夾層裡跳還是落在夾層裡');
  await walk(page, 730); await act(page); await chest(page, 'dome-chart');
  /* 第三座環：日月兩座星台 */
  await walk(page, 520); await hop(page, 270, 390, -300);
  await turn(page, 'ring-c', 90); await turn(page, 'ring-c', 180);
  assert.equal((await pos(page))[2], -640);
  await hop(page, 420, 1700, -690);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -600), '鏡頭跟到穹頂');
  await walk(page, 1640); await act(page); await chest(page, 'dome-top');
  await walk(page, 1540); await act(page);
  await page.waitForFunction(() => zoneWorld('pro-03').solved.includes('map-dome'), null, { timeout: 4000 });
  assert.ok(await page.evaluate(() => Castle.validZoneSave(zoneWorld('pro-03'), 'pro-03').solved.includes('map-dome')), '絞盤轉過，重讀存檔還在');
  await page.waitForTimeout(900);
  /* 從穹頂左端走下去，一路落回地面，再走到右邊沿著星梯爬回去 */
  const down = async () => { await walk(page, 70); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom === 470, null, { timeout: 12000 }); };
  await down(); await walk(page, 1700);
  for (const [x1, x2, top] of LADDER) await hop(page, x1, x2, top);
  await hop(page, 420, 1700, -690);
  /* 走回斷軌懸橋，再走進來 */
  await down(); await opened(page, 'map-r2', 'ArrowLeft');
  const at = await pos(page); assert.equal(at[2], 470); assert.ok(at[1] > 3125, '落在缺口右邊 ' + at);
  await opened(page, 'stardome', 'ArrowRight');
  assert.equal((await pos(page))[2], 470);
});

test('星圖穹頂：每一波怪出在自己那一層，穹頂那一波有菁英，近戰配遠程', { timeout: 150000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enter(page, 'stardome', 'to-r2');
  const waves = await require('./helpers/field.cjs').checkWaves(page, 'stardome', [[550, 470], [700, 80], [1260, -330], [1160, -420], [500, -690]]);
  assert.ok(waves.at(-1).mobs.some(m => m[2]), '穹頂那一波有菁英');
  for (const w of waves) assert.ok(w.mobs.some(m => /skeleton|spider/.test(m[1])) && w.mobs.some(m => /grimoire|ghost/.test(m[1])), '近戰配遠程');
});

test('星台上敲一下也會轉；旁邊有怪時不會被打轉', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', false, false);
  await enter(page, 'stardome', 'to-r2');
  const r = await page.evaluate(async () => {
    const s = battleScene, q = s.quest, ring = q.things.find(t => t.def.id === 'ring-a'), wait = ms => new Promise(f => s.time.delayedCall(ms, f)), low = ring.plats.find(p => p.ledge.top > 400) || ring.plats.reduce((a, b) => a.ledge.top > b.ledge.top ? a : b);
    q.place((low.ledge.x1 + low.ledge.x2) / 2, low.ledge.top); await wait(300);
    const ride = ring.plats.includes(q.rider), a0 = ring.angle; s.attack(1); await wait(1800); const a1 = ring.angle;
    s.invulnUntil = 1e12; const near = ring.plats.reduce((a, b) => a.ledge.top > b.ledge.top ? a : b); q.place((near.ledge.x1 + near.ledge.x2) / 2, near.ledge.top); await wait(300);
    const free = [ring.plats.includes(q.rider), !!ring.box]; FOES.off = false; s.spawnMobs([[s.hero.x + 150, 'imp']]); await wait(250);
    return { ride, a0, a1, free, rider: ring.plats.includes(q.rider), boxed: !!ring.box };
  });
  assert.equal(r.ride, true, JSON.stringify(r)); assert.notEqual(r.a1, r.a0, JSON.stringify(r)); assert.deepEqual([r.free, r.rider, r.boxed], [[true, true], true, false], JSON.stringify(r));
});
