/* v85 信使大廳（送信管）：第 2、4 房實機照最短解走、不解不能過、離房與重開、守衛戰、舊存檔、老師開關、密語、手機不被擋。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { job = 'builder', viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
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
  await boot(page, job);
  return page;
}
async function boot(page, job) {
  await page.evaluate(async j => {
    TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = true; ZONES.on = true;
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(j); startGame();
  }, job);
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
/* 從地圖卡進大廳（真的走一次 startQuest → 分區 enter） */
async function enterHall(page, room) {
  await page.evaluate(() => startQuest('pro-02'));
  await page.waitForFunction(() => battleScene?.quest?.zoneId === 'pro-02', null, { timeout: 30000 });
  if (room) await go(page, room);
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(() => battleScene?.quest && !battleScene.quest.old, null, { timeout: 30000 });
  await inRoom(page, key);
}
/* 用方向鍵走到 x（跟玩家一樣） */
async function walk(page, x) {
  for (let i = 0; i < 6; i++) {
    const at = await page.evaluate(() => battleScene.hero.x);
    if (Math.abs(at - x) < 30) return;
    const key = at < x ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    try { await page.waitForFunction(([k, to]) => k === 'ArrowRight' ? battleScene.hero.x >= to - 18 : battleScene.hero.x <= to + 18, [key, x], { polling: 'raf', timeout: 15000 }); }
    catch (e) { assert.fail(`走到 x=${x} 卡住：` + await page.evaluate(() => JSON.stringify([battleScene.hero.x, battleScene.quest?.key, battleScene.quest?.phase, battleScene.quest?.locked, QuestUi.open, QuestUi.mode, battleScene.mode]))); }
    await page.keyboard.up(key);
    await page.waitForFunction(() => Math.abs(battleScene.hero.body.velocity.x) < 5);
  }
  assert.fail('走不到 x=' + x);
}
const pressUp = async page => { await page.keyboard.down('ArrowUp'); await page.waitForTimeout(90); await page.keyboard.up('ArrowUp'); };
const idle = page => page.waitForFunction(() => { const q = battleScene.quest; return !q.puzzle.host.running && q.phase !== 'scene' && !q.locked; }, null, { timeout: 20000 });
/* 走到一個機關前按上，確認盤面真的動了 */
async function use(page, id) {
  await idle(page);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
  await page.evaluate(() => { window.before = battleScene.quest.puzzle.host.state; });
  assert.equal(await page.evaluate(() => battleScene.quest.near()?.id), id, '站在 ' + id + ' 前要選到它');
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.state !== before, null, { timeout: 5000 }); /* 掉球那一趟盤面沒變，看狀態物件換了沒 */
  await idle(page);
}
const shortest = page => page.evaluate(() => { const h = battleScene.quest.puzzle.host; return ZonePuzzle.solve(h.logic, +battleScene.quest.key.slice(5), h.state, {}); });
const world = page => page.evaluate(() => zoneWorld('pro-02'));
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  fs.mkdirSync(process.env.SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const textureMB = page => page.evaluate(() => Object.values(phaserGame.textures.list)
  .reduce((sum, t) => sum + t.source.reduce((a, s) => a + s.width * s.height * 4 / 1048576, 0), 0));

test('v85 大廳：分區資料檢查通過、素材與程式列進離線清單', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = Castle.zone('pro-02');
    return { check: Castle.check(), rooms: Object.keys(z.rooms), built: Object.keys(z.rooms).filter(k => z.rooms[k].built), tex: Object.values(HALL_TEX) };
  });
  assert.deepEqual(r.check, []);
  assert.equal(r.rooms.length, 10);
  assert.deepEqual(r.built, ['hall-2', 'hall-4', 'hall-9']);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...r.tex, 'puzzle-pipes.js', 'zone-puzzle.js', 'zone-guard.js', 'zone-hall.js']) {
    assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
    assert.ok(fs.existsSync(path.join(ROOT, f)), '沒有檔案 ' + f);
  }
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`v85 第 2、4 房（${job}）：走路按上照最短解解開，門開、旗標與線索寫進存檔`, { timeout: 180000 }, async t => {
    const page = await open(t, { job });
    await enterHall(page);
    await inRoom(page, 'hall-2');
    for (const key of ['hall-2', 'hall-4']) {
      if (key === 'hall-4') await go(page, key);
      /* 還沒解：右邊的門走不過去 */
      await walk(page, 1040);
      await page.keyboard.down('ArrowRight'); await page.waitForTimeout(900); await page.keyboard.up('ArrowRight');
      assert.ok(await page.evaluate(() => battleScene.hero.x) < 1100, key + ' 沒解開不能過門');
      const path_ = await shortest(page);
      assert.ok(path_.length >= (key === 'hall-2' ? 3 : 7), key + ' 最短 ' + path_.length);
      for (const [i, a] of path_.entries()) {
        assert.equal((await world(page)).solved.includes(key), false, key + ' 第 ' + i + ' 步前就解開了');
        await use(page, a);
      }
      await page.waitForFunction(k => zoneWorld('pro-02').solved.includes(k), key, { timeout: 10000 });
      await shot(page, `${key}-${job}-solved`);
      await page.waitForTimeout(1200);
      await page.keyboard.down('ArrowRight');
      await page.waitForFunction(() => battleScene.hero.x > 1120, null, { timeout: 10000 });
      await page.keyboard.up('ArrowRight');
    }
    const w = await world(page);
    assert.deepEqual(w.solved, ['hall-2', 'hall-4']);
    assert.ok(w.puzzle['hall-2'] && w.puzzle['hall-4']);
    const clues = await page.evaluate(() => S.clues.filter(c => c.startsWith('信使大廳・')));
    assert.equal(clues.length, 4);
  });
}

test('v85 盤面跟著存檔走：離房再回來、重開遊戲都在；亂按不卡死；球在路上就離開也算數', { timeout: 200000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-4');
  const save = () => page.evaluate(() => JSON.stringify(PuzzlePipes.save(battleScene.quest.puzzle.host.state)));
  /* 固定亂數亂按 12 下，任何盤面都還解得開 */
  let seed = 85;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 12; i++) {
    const list = await page.evaluate(() => PuzzlePipes.actions(battleScene.quest.puzzle.host.state));
    if (!list.length) break;
    await use(page, list[rnd(list.length)]);
    if (!await page.evaluate(() => zoneWorld('pro-02').solved.includes('hall-4'))) assert.ok((await shortest(page))?.length, '亂按第 ' + i + ' 下之後解不開了');
  }
  await page.evaluate(() => { zoneWorld('pro-02').solved = []; zoneWorld('pro-02').puzzle = {}; save(true); });
  await go(page, 'hall-2'); await go(page, 'hall-4');
  await use(page, (await shortest(page))[0]);
  const mid = await save();
  await go(page, 'hall-2'); await go(page, 'hall-4');
  assert.equal(await save(), mid, '離房再回來盤面不變');
  await page.evaluate(() => { save(true); setInGameFlag(false); }); /* 回到主選單再讀：測試開關要在讀檔前設好 */
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = true; ZONES.on = true; FOES.off = true; continueGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'hall-4' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  assert.equal(await save(), mid, '重開遊戲盤面不變');
  /* 最後一下按下去、球還在管子裡就離開：回來要補上旗標 */
  const steps = await shortest(page);
  for (const a of steps.slice(0, -1)) await use(page, a);
  await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, steps.at(-1)));
  await pressUp(page);
  await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
  await go(page, 'hall-2');
  assert.equal((await world(page)).solved.includes('hall-4'), false);
  await go(page, 'hall-4');
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-4'), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => PuzzlePipes.solved(battleScene.quest.puzzle.host.state)), true);
});

test('v85 守衛房：原本的題目→必戰→打贏點亮並結算四條線索→回大廳', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enterHall(page, 'hall-9');
  await shot(page, 'hall-9-in');
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  await shot(page, 'hall-9-quiz');
  await page.waitForTimeout(300);
  const seq = await page.evaluate(() => battleScene.quest.deal.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1] + 1));
  for (const d of seq) await page.keyboard.press('Digit' + d);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.q-page-no')?.textContent === '2 / 2');
  await page.waitForTimeout(300);
  const picks = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
  for (const d of picks) await page.keyboard.press('Digit' + d);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-02').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say');
  await page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 10000 });
  await shot(page, 'hall-9-fight');
  assert.ok(await textureMB(page) <= 210, '戰鬥中貼圖 ' + await textureMB(page));
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 30000 });
  assert.ok(await page.evaluate(() => S.lit.includes('pro-02')));
  await shot(page, 'hall-9-card');
  const text = await page.textContent('#questUi');
  for (const word of ['寫信台', '送信筒', '遠方櫃台', '回信匣']) assert.ok(text.includes(word), '結算缺線索 ' + word);
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
  await shot(page, 'hall-9-result');
  await page.waitForTimeout(600);
  await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回大廳看看').click(); });
  await inRoom(page, 'hall-2');
});

test('v85 舊存檔已點亮信使大廳：進大廳不被丟進守衛房、門都開著、機關照樣能玩', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { S.lit.push('pro-02'); save(true); });
  await enterHall(page);
  await inRoom(page, 'hall-2');
  assert.equal((await world(page)).solved.includes('hall-2'), false);
  await use(page, (await shortest(page))[0]); /* 機關可自由玩 */
  await walk(page, 1040);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.x > 1120, null, { timeout: 10000 });
  await page.keyboard.up('ArrowRight');
  await go(page, 'hall-9', 'back');
  assert.equal(await page.evaluate(() => battleScene.quest.phase !== 'fight'), true);
});

test('v85 老師開關與密語：只開大廳進得去、只開城門進不去；大廳進度寫得進密語', { timeout: 120000 }, async t => {
  const page = await open(t);
  const gate = list => page.evaluate(l => { Gates.partial = null; Gates.data = { at: Date.now(), classes: { [S.cls]: l }, columns: ['班級', '城門', '信使大廳'] }; gatesChanged(); }, list);
  await gate(['pro-01']);
  const shut = await page.evaluate(() => [Castle.isOpen('pro-02'), Castle.resolveTarget('pro-02', 'hall-2').fallback, !!Gates.closed('pro-02')]);
  assert.deepEqual(shut, [false, true, true]);
  await gate(['pro-02']);
  assert.deepEqual(await page.evaluate(() => [Castle.isOpen('pro-02'), Castle.isOpen('pro-01')]), [true, false]);
  await enterHall(page);
  await inRoom(page, 'hall-2');
  for (const a of await shortest(page)) await use(page, a);
  await page.waitForFunction(() => zoneWorld('pro-02').solved.includes('hall-2'), null, { timeout: 10000 });
  const r = await page.evaluate(() => {
    syncClass();
    const { code } = encodePass(S), back = decodePass(code).c.castle.zones['pro-02'];
    return { solved: back.solved, seen: back.seen, len: code.replace(/-/g, '').length, again: encodePass({ ...S, classes: { [S.cls]: decodePass(code).c } }).code === code };
  });
  assert.deepEqual(r.solved, ['hall-2']);
  assert.ok(r.seen.includes('hall-2'));
  assert.equal(r.again, true);
  /* 密語不帶盤面：照旗標把盤面補成解開的樣子 */
  await page.evaluate(() => { delete zoneWorld('pro-02').puzzle; });
  await go(page, 'hall-4'); await go(page, 'hall-2');
  assert.equal(await page.evaluate(() => PuzzlePipes.solved(battleScene.quest.puzzle.host.state)), true);
  assert.ok(await textureMB(page) <= 210, '貼圖 ' + await textureMB(page));
});

for (const [w, h] of [[667, 375], [844, 390]]) {
  test(`v85 手機 ${w}×${h}：把手、櫃台、鈴和滾動中的球不被按鍵與小地圖擋住`, { timeout: 150000 }, async t => {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await enterHall(page);
    for (const key of ['hall-2', 'hall-4']) {
      await go(page, key);
      await page.waitForTimeout(2500); /* 房名橫幅收掉 */
      /* 畫面上的固定遮擋：按鍵、搖桿、右上小地圖 */
      await page.evaluate(() => {
        window.blocked = () => {
          const c = phaserGame.canvas.getBoundingClientRect(), k = c.width / 1170, m = c.height / 540;
          const out = [{ name: '小地圖', left: c.left + 962 * k, right: c.left + 1150 * k, top: c.top + 96 * m, bottom: c.top + 206 * m }];
          for (const e of document.querySelectorAll('#joyBase,.skill-cluster .skill,#btnMap,#btnEquip,#btnMenu')) {
            const b = e.getBoundingClientRect();
            if (b.width && b.height && getComputedStyle(e).visibility !== 'hidden') out.push({ name: e.id || e.className, left: b.left, right: b.right, top: b.top, bottom: b.bottom });
          }
          return out;
        };
        /* 世界座標的一個圓有沒有跑出畫面或被壓住 */
        window.hidden = (x, y, r) => {
          const c = phaserGame.canvas.getBoundingClientRect(), view = battleScene.cameras.main.worldView, k = c.width / 1170, m = c.height / 540;
          const sx = c.left + (x - view.x) * k, sy = c.top + y * m, rr = r * k;
          if (sx - rr < 0 || sx + rr > innerWidth) return '跑出畫面';
          return blocked().find(b => sx + rr > b.left && sx - rr < b.right && sy + rr > b.top && sy - rr < b.bottom)?.name || '';
        };
      });
      const ids = await page.evaluate(() => battleScene.quest.things.filter(o => o.type === 'ctl').map(o => o.id));
      for (const id of ids) {
        /* 人走到機關前時，那個機關（把手中段）要看得到 */
        await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, id));
        await page.waitForTimeout(500);
        const got = await page.evaluate(i => hidden(battleScene.quest.thing(i).x, GROUND_Y - 48, 14), id);
        assert.equal(got, '', `${key} ${id} 被擋：${got}`);
        await shot(page, `${key}-${w}-${id.replace(':', '-')}`);
      }
      const steps = await shortest(page);
      for (const a of steps) {
        const trip = a === 'send' || a === 'ring';
        if (!trip) { await use(page, a); continue; }
        await idle(page);
        await walk(page, await page.evaluate(i => battleScene.quest.thing(i).x, a));
        await page.evaluate(() => {
          window.seen = [];
          const tick = () => {
            const s = battleScene, ball = s.children.list.find(o => o.texture?.key?.startsWith('h-ball') && o.active && o.alpha === 1);
            if (ball && s.quest.puzzle.host.running) seen.push(hidden(ball.x, ball.y, 10));
            if (seen.length < 2000 && (s.quest.puzzle.host.running || !seen.length)) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await pressUp(page);
        await page.waitForFunction(() => battleScene.quest.puzzle.host.running);
        await page.waitForTimeout(700); await shot(page, `${key}-${w}-ball-${a}`);
        await idle(page);
        const bad = await page.evaluate(() => { const list = seen.filter(Boolean); return { frames: seen.length, hidden: list.length, by: [...new Set(list)] }; });
        assert.ok(bad.frames > 10, '有看到球');
        assert.ok(bad.hidden <= bad.frames * .1, `${key} ${a} 球被擋 ${bad.hidden}/${bad.frames} 格：${bad.by}`);
      }
    }
  });
}
