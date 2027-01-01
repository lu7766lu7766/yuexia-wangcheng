/* v97 探索場地「信塔」：真按鍵、一級、沒裝備、沒有能力，從暗管走進來，敲鈴喚信鳥爬到塔頂，轉開絞盤，繞沉水迴廊回到起點。 */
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
/* 從下層往左爬到第三層台子；掉到地面了就先回第一階 */
async function climb(page) {
  if ((await pos(page))[2] === 140) return;
  if ((await pos(page))[2] === 470) { await walk(page, 900); await hop(page, 1080, 1220, 360); }
  await hop(page, 800, 980, 250); await hop(page, 260, 720, 140);
}
const act = page => page.keyboard.press('ArrowUp', { delay: 60 });
const chest = (page, id) => page.waitForFunction(id => zoneWorld('pro-02').chests.includes(id), id, { timeout: 4000 });
const bell = (page, id, state = 'here') => page.waitForFunction(([id, state]) => battleScene.quest.things.find(t => t.def.id === id).state === state, [id, state], { polling: 'raf', timeout: 12000 })
  .catch(async e => { throw new Error(id + ' 沒到 ' + state + '：' + JSON.stringify(await page.evaluate(id => { const s = battleScene, p = s.quest.things.find(t => t.def.id === id); return [p.state, s.hero.x | 0, s.hero.body.bottom | 0, s.face, p.box, s.mp, QuestUi.open, s.quest.phase, s.hero.anims.currentAnim?.key]; }, id)) + e.message); });
/* 按著走到換房就放開：一直按到房間載完，機器一慢就多走幾步（沉水迴廊入口左邊 70px 就是缺口） */
const opened = async (page, to, key) => {
  await page.keyboard.down(key);
  await page.waitForFunction(k => battleScene?.quest?.key === k, to, { polling: 'raf', timeout: 20000 }).finally(() => page.keyboard.up(key));
  await inRoom(page, to);
};

for (const [job, phone, route] of [['builder', false, 'inner'], ['mechanic', true, 'outer'], ['appraiser', false, 'inner']]) test(`${job}：暗管進信塔 → 敲鈴喚鳥爬上去（${route === 'inner' ? '夾層' : '外廊'}）→ 轉絞盤 → 繞沉水迴廊回到起點`, { timeout: 240000 }, async t => {
  const page = await open(t, job, phone);
  await page.evaluate(() => zoneWorld('pro-02').solved.push('hall-2', 'hall-3', 'hall-4'));
  await enter(page, 'hall-5', 'to-tower');
  assert.equal(await page.evaluate(() => Object.values(['airJump', 'wolf', 'bat', 'mist']).filter(k => abilityOwned(k)).length), 0, '不靠能力');
  await opened(page, 'mailtower', 'ArrowRight');
  /* 進門就看得到信匣台上的寶箱 */
  const v = await page.evaluate(() => { const v = battleScene.cameras.main.worldView; return [v.x, v.right, v.y]; });
  assert.ok(v[0] < 1040 && v[1] > 1160 && v[2] <= 0, '寶箱台在畫面裡 ' + v);
  await climb(page);
  /* 沒敲鈴跳不過去 */
  /* 跑出台緣才按跳（最遠的跳法），一樣上不去 */
  await walk(page, 620); await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x >= 748, null, { polling: 'raf', timeout: 3000 });
  await page.keyboard.down('Space'); await page.waitForTimeout(800); await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.notEqual((await pos(page))[2], 60, '沒有信鳥搭橋，上不了寶箱台');
  await climb(page);
  await walk(page, 650); await act(page); await bell(page, 'bell-a');
  await hop(page, 850, 930, 100); await hop(page, 1040, 1160, 60);
  await walk(page, 1100); await act(page); await chest(page, 'tower-perch');
  /* 走下來（掉下去只是回下層），過地刺往左爬 */
  await walk(page, 1200); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom > 100);
  await climb(page);
  await walk(page, 600); await past(page, 'spike', 420);
  await hop(page, 60, 180, 30); await hop(page, 250, 620, -80);
  /* 第二座鈴用武器敲 */
  await walk(page, 440); await walk(page, 525); /* 從左邊走近，面向鈴 */ await page.keyboard.press('KeyZ', { delay: 60 }); await bell(page, 'bell-b');
  await hop(page, 700, 800, -150); await hop(page, 870, 970, -240); await hop(page, 380, 1340, -330);
  /* 夾層：走進去看得到裡面，頂是實心的 */
  await walk(page, 600); assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進夾層看得到裡面');
  await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down); assert.equal((await pos(page))[2], -330, '夾層裡跳還是落在夾層裡');
  await walk(page, 470); await act(page); await chest(page, 'tower-chute');
  if (route === 'inner') { await walk(page, 400); await hop(page, 170, 290, -430); await hop(page, 250, 760, -530); }
  else {
    await walk(page, 1280); await hop(page, 1220, 1340, -430);
    await walk(page, 1235);
    const gantry = "battleScene.quest.things.find(t => t.def.id === 'gantry').ledge.x1";
    await page.waitForFunction(gantry + ' < 900', null, { polling: 'raf', timeout: 9000 }); await page.waitForFunction(gantry + ' > 1035', null, { polling: 'raf', timeout: 9000 });
    await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Space'); await page.waitForFunction(() => battleScene.hero.x < 1135, null, { polling: 'raf', timeout: 3000 });
    await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Space'); await page.waitForFunction(() => battleScene.hero.body.blocked.down && battleScene.hero.body.bottom === -440, null, { polling: 'raf', timeout: 4000 });
    await page.waitForFunction(gantry + ' < 880', null, { polling: 'raf', timeout: 9000 });
    await hop(page, 250, 760, -530);
  }
  /* 第三座鈴：上塔頂 */
  await walk(page, 250); await walk(page, 335); await act(page); await bell(page, 'bell-c');
  await hop(page, 840, 940, -580); await hop(page, 1010, 1110, -670); await hop(page, 0, 900, -760);
  assert.ok(await page.evaluate(() => battleScene.cameras.main.scrollY < -660), '鏡頭跟到塔頂');
  await walk(page, 480); await act(page); await chest(page, 'tower-top');
  /* 鐵柵還關著：走不出去 */
  await walk(page, 220); assert.equal((await pos(page))[0], 'mailtower');
  await act(page); await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-tower'), null, { timeout: 4000 });
  assert.ok(await page.evaluate(() => Castle.validZoneSave(zoneWorld('pro-02'), 'pro-02').solved.includes('hall-tower')), '絞盤轉過，重讀存檔還在');
  await page.waitForTimeout(900);
  await opened(page, 'hall-r2', 'ArrowLeft');
  let at = await pos(page); assert.equal(at[2], 470); assert.ok(at[1] > 2690, '落在缺口右邊 ' + at);
  /* 往左掉進缺口＝回暗管，往右走回信塔 */
  await opened(page, 'hall-5', 'ArrowLeft');
  await opened(page, 'mailtower', 'ArrowRight');
  assert.equal((await pos(page))[2], 470);
  /* 打開以後，從沉水迴廊也走得回塔頂 */
  await enter(page, 'hall-r2', 'to-tower'); await opened(page, 'mailtower', 'ArrowRight');
  assert.equal((await pos(page))[2], -760);
});

test('信塔：每一層走到就出怪（至少四波），塔頂那一波有石像鬼菁英', { timeout: 150000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enter(page, 'mailtower', 'to-hall5');
  const r = await page.evaluate(async () => {
    const s = battleScene, q = s.quest, course = q.things.find(t => t.def.id === 'course'), out = [];
    for (const [x, y] of [[700, 470], [780, 140], [1100, -330], [700, -530], [250, -530], [880, -760]]) {
      s.invulnUntil = 1e12; q.place(x, y); const n = course.sent.size;
      await new Promise(done => { const t0 = performance.now(), wait = () => course.sent.size > n || performance.now() - t0 > 3000 ? done() : requestAnimationFrame(wait); wait(); });
      out.push([course.sent.size, s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).length]);
    }
    return { out, top: course.waves.at(-1).mobs.find(m => m[2])?.[1], kinds: [...new Set(course.waves.flatMap(w => w.mobs.map(m => m[1])))].sort() };
  });
  assert.deepEqual(r.out.map(o => o[0]), [1, 2, 3, 4, 5, 6], JSON.stringify(r.out));
  assert.ok(r.out.at(-1)[1] >= 8, '怪有出來 ' + JSON.stringify(r.out));
  assert.equal(r.top, 'gargoyle');
  assert.deepEqual(r.kinds, ['gargoyle', 'imp', 'merman', 'skeleton']);
});
