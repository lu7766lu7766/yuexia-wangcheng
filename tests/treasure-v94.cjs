/* v94 第 5 輪（treasure.js）：第一件保證、金色信鬼、掉寶率沒被灌水、小卡「換上」、連斬、三枚印記、「接下來」、倒下提示、版面。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, foes = false, job = 'builder' } = {}) {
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
  await page.evaluate(async ([off, j]) => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = off; pickJob(j); startGame();
  }, [!foes, job]);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { Castle.gateStatus = () => ({ open: true }); Castle.isOpen = () => true; });
  return page;
}
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down
    && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
}
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
const card = page => page.evaluate(() => $('treasureCard') && !$('treasureCard').hidden ? $('treasureCard').dataset.id : null);
const liveMobs = () => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead') && m.body?.enable);

test('200 趟：第一件在前 3 隻內、整體掉寶率差不到 2 個百分點、信鬼至少隔 8 間', { timeout: 120000 }, async t => {
  const page = await open(t);
  const out = await page.evaluate(() => {
    let seed = 12345; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const real = Math.random, keep = S.loot, keepSave = save; Math.random = rnd; save = () => {};
    const kinds = ['skeleton', 'grimoire', 'gargoyle', 'imp'], jobs = ['builder', 'mechanic', 'appraiser'];
    const RUNS = 200, KILLS = 150, ROOMS = 60;
    const scene = { tutorial: false, bossFight: null, spawnDrop() { this.n++; }, n: 0 };
    let base = 0, now = 0, latest = 0, bad = [], minGap = 1e9, imps = 0; const rar = [0, 0, 0, 0];
    for (let run = 0; run < RUNS; run++) {
      const job = jobs[run % 3], seq = Array.from({ length: KILLS }, () => kinds[Math.floor(rnd() * 4)]);
      S.job = job;
      S.loot = freshLoot();
      for (const kind of seq) { const g = rollLoot(S.loot, { kind, job }); if (g) { base++; gainLoot(S.loot, g); } }
      S.loot = freshLoot(); scene.n = 0; let first = 0;
      seq.forEach((kind, i) => {
        if (!Treasure.firstDrop(scene, 0, 0, { kind })) { const g = rollLoot(S.loot, { kind, job }); if (g) { gainLoot(S.loot, g); scene.n++; } }
        if (!first && scene.n) {
          first = i + 1; const got = gearById(S.loot.own[0]);
          if (got.job && got.job !== job) bad.push(got.id);
          if (i < 3 && got.rare !== 1) bad.push(got.id + ' rare ' + got.rare);
        }
      });
      latest = Math.max(latest, first); now += scene.n;
      let since = 0, seen = false; const state = { gap: 0 };
      for (let r = 0; r < ROOMS * 4; r++) {
        since++;
        if (Treasure.impRoll(state)) { if (seen) minGap = Math.min(minGap, since); seen = true; since = 0; imps++; rar[Treasure.impRarity()]++; }
      }
    }
    Math.random = real; S.loot = keep; save = keepSave; S.job = 'builder';
    return { latest, base: base / (RUNS * KILLS) * 100, now: now / (RUNS * KILLS) * 100, bad: bad.slice(0, 5), minGap,
      impPerRooms: imps / (RUNS * ROOMS * 4) * 100, rar: rar.slice(1).map(n => +(n / imps * 100).toFixed(1)) };
  });
  console.log('[treasure] 模擬', JSON.stringify(out));
  assert.ok(out.latest >= 1 && out.latest <= 3, '最晚第 ' + out.latest + ' 隻');
  assert.deepEqual(out.bad, []);
  assert.ok(Math.abs(out.now - out.base) < 2, `改前 ${out.base} 改後 ${out.now}`);
  assert.ok(out.minGap >= 8, '最小間隔 ' + out.minGap);
  assert.ok(out.rar[0] > 38 && out.rar[0] < 52 && out.rar[2] > 6 && out.rar[2] < 14, out.rar.join('/'));
});

test('新欄位讀得進來、舊存檔補 0；掉落率表沒有改', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => ({
    kept: (({ early, gap, kills }) => [early, gap, kills])(validLoot({ early: 2, gap: 5, kills: 41 })),
    old: (({ early, gap, kills }) => [early, gap, kills])(validLoot({ own: ['o1'], scraps: 3 })),
    loot: [LOOT.pity, LOOT.elite, LOOT.guard, LOOT.respawn]
  }));
  assert.deepEqual(r.kept, [2, 5, 41]);
  assert.deepEqual(r.old, [0, 0, 0]);
  assert.deepEqual(r.loot, [12, [0, 15, 30, 5], [0, 0, 65, 15], 60000]);
});

test('金色信鬼：沒有小鬼的房間也出得來、會逃、時間到就跑掉、打倒必掉一件稀有度正確', { timeout: 120000 }, async t => {
  const page = await open(t, { foes: true });
  await go(page, 'trunk-west'); /* 只有石像鬼和骷髏兵 */
  await page.waitForFunction(() => battleScene.mobs.getChildren().length);
  const born = await page.evaluate(async () => {
    const s = battleScene; s.invulnUntil = 1e12;
    Treasure.summon(s);
    for (let i = 0; i < 200 && !s.imp; i++) await new Promise(r => setTimeout(r, 50));
    const m = s.imp;
    return m && { key: m.texture.key, gap: Math.abs(m.x - s.hero.x), tag: m.goldTag.text, msg: $('tutorialMsg').textContent };
  });
  assert.ok(born, '有出現');
  assert.equal(born.key, 'foe-imp-s', '用小鬼圖');
  assert.equal(born.tag, '金色信鬼');
  await page.waitForTimeout(500);
  await shot(page, 'goldimp');
  const fled = await page.evaluate(async () => {
    const s = battleScene, m = s.imp, a = Math.abs(m.x - s.hero.x), x0 = m.x;
    await new Promise(r => setTimeout(r, 600));
    return { a, b: Math.abs(m.x - s.hero.x), moved: Math.abs(m.x - x0) };
  });
  assert.ok(fled.moved > 20, '會跑 ' + JSON.stringify(fled));
  await page.evaluate(() => battleScene.imp.setData('goldLeft', 100));
  await page.waitForFunction(() => !battleScene.imp);
  const own = await page.evaluate(() => S.loot.own.length);
  await page.evaluate(async () => {
    const s = battleScene; Treasure.summon(s);
    for (let i = 0; i < 100 && !s.imp; i++) await new Promise(r => setTimeout(r, 50));
    s.damageMob(s.imp, 99999, 1, false, 0);
  });
  const got = await page.evaluate(() => ({ own: S.loot.own.length, rare: gearById(S.loot.own.at(-1))?.rare, imp: !!battleScene.imp, kills: S.loot.kills }));
  assert.equal(got.own, own + 1, '一定掉一件');
  assert.ok([1, 2, 3].includes(got.rare));
  assert.equal(got.imp, false);
  assert.ok(got.kills >= 1);
});

test('小卡：戰鬥中按 E 換上，不中斷動作、不卡攻擊、數值正確；別的職業沒有換上鍵', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'hall-2');
  const id = await page.evaluate(() => {
    const g = GEAR.find(x => x.slot === 'weapon' && x.job === 'builder' && !x.base && x.drop && x.rare === 2);
    S.loot.own.push(g.id); Treasure.offer(g); return g.id;
  });
  await page.waitForSelector('#treasureCard:not([hidden])');
  assert.equal(await card(page), id);
  assert.match(await page.textContent('#treasureCard'), /稀有武器.*比「.*」.*→/);
  await shot(page, 'card-weapon');
  const before = await page.evaluate(() => battleScene.arm.g.id);
  await page.keyboard.down('KeyJ');
  await page.waitForFunction(() => battleScene.time.now < battleScene.atkPoseUntil);
  /* 出招中按換上：這一招收完才換，場上的武器不能當場被抽掉 */
  const mid = await page.evaluate(() => { const busy = battleScene.time.now < battleScene.atkPoseUntil; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); return { busy, arm: battleScene.arm.g.id, worn: S.loot.wear.weapon.builder }; });
  assert.deepEqual(mid, { busy: true, arm: before, worn: id });
  await page.waitForFunction(g => S.loot.wear.weapon.builder === g && battleScene.arm?.g.id === g, id, { timeout: 20000 });
  await page.keyboard.up('KeyJ');
  assert.equal(await card(page), null);
  await page.waitForFunction(() => battleScene.time.now >= battleScene.atkPoseUntil, null, { timeout: 10000 });
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => battleScene.time.now < battleScene.atkPoseUntil, null, { timeout: 10000 });
  const nums = await page.evaluate(() => ({ atk: battleScene.gear.atk, want: gearMods(wornGear()).atk, hp: battleScene.maxhp, wantHp: heroMaxHp(gearMods(wornGear()), S.job) }));
  assert.equal(nums.atk, nums.want);
  assert.equal(nums.hp, nums.wantHp);
  const other = await page.evaluate(() => {
    const g = GEAR.find(x => x.slot === 'weapon' && x.job === 'mechanic' && x.drop);
    S.loot.own.push(g.id); Treasure.offer(g);
    return { button: !!$('treasureCard').querySelector('button'), text: $('treasureCard').textContent, worn: Treasure.wear() };
  });
  assert.equal(other.button, false);
  assert.match(other.text, /換職業後/);
  assert.equal(other.worn, false);
  await page.waitForFunction(() => $('treasureCard').hidden, null, { timeout: 20000 });
});

test('解謎回報、連斬、倒下提示', { timeout: 120000 }, async t => {
  const page = await open(t, { foes: true });
  await go(page, 'hall-2');
  const solved = await page.evaluate(() => {
    const s = battleScene, a = [S.loot.scraps, s.heartsGroup.getLength()];
    s.quest.solve('hall-2');
    return { scraps: S.loot.scraps - a[0], hearts: s.heartsGroup.getLength() - a[1] };
  });
  assert.equal(solved.hearts, 2);
  assert.ok(solved.scraps >= 1);
  const combo = await page.evaluate(() => {
    const s = battleScene, fake = { getData: () => false }; s.invulnUntil = 1e12; s.mana = 20;
    for (let i = 0; i < 5; i++) Treasure.kill(s, fake);
    return { text: $('comboChip').textContent, mana: s.mana };
  });
  assert.match(combo.text, /連斬 ×5/);
  assert.ok(combo.mana > 20, '回魔');
  await page.waitForFunction(() => $('comboChip').hidden, null, { timeout: 20000 });
  const t0 = await page.evaluate(() => {
    const s = battleScene; s.invulnUntil = 0; s.gear.revive = false;
    s.spawnMobs([[s.hero.x + 60, 'skeleton']]);
    const m = s.mobs.getChildren().at(-1); window.fell = performance.now();
    s.hurtHero(99999, m.x);
    return s.dead;
  });
  assert.equal(t0, true);
  await page.waitForSelector('#treasureFall:not([hidden])');
  assert.equal(await page.textContent('#treasureFall'), '還有人在等回信', '固定一句標語，不說明怎麼死的');
  await shot(page, 'fall');
  await page.waitForFunction(() => battleScene && !battleScene.dead, null, { timeout: 20000 });
  await page.waitForFunction(() => !document.body.classList.contains('hero-fallen'), null, { timeout: 8000 });
  assert.equal(await page.isVisible('#treasureFall'), false, '起身後不留小卡片');
});

test('三枚印記：由旗標推算、缺的寫明在哪間、第一次湊齊給碎片 8、讀進來已齊不補發', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const z = 'pro-02', w = zoneWorld(z);
    Treasure.marks = null; Treasure.watchMarks();
    const before = Treasure.mark(z), chests = Castle.zone(z).chests.length;
    const scraps = S.loot.scraps;
    S.lit.push(z);
    w.chests.push(...Castle.zone(z).chests);
    const rooms = LORE_CARDS.filter(c => c.zone === z).map(c => c.room);
    w.solved.push(...rooms.slice(0, -1));
    const almost = Treasure.mark(z);
    Treasure.watchMarks(); const none = S.loot.scraps - scraps;
    w.solved.push(rooms.at(-1));
    Treasure.watchMarks(); const once = S.loot.scraps - scraps;
    Treasure.watchMarks(); const twice = S.loot.scraps - scraps;
    Treasure.marks = null; Treasure.watchMarks(); const reload = S.loot.scraps - scraps;
    return { chests, before, almost, none, once, twice, reload, title: Treasure.title(), count: Treasure.markCount(), html: Treasure.markHtml(z, '信使大廳') };
  });
  assert.equal(r.before.guard.miss, '還沒打贏守衛');
  assert.ok(r.before.chests.miss.startsWith(`還有 ${r.chests} 個寶箱：`) && r.chests >= 12, r.before.chests.miss);
  assert.match(r.before.cards.miss, /還差 6 張卡：.+/);
  assert.match(r.almost.cards.miss, /還差 1 張卡：.+/);
  assert.equal(r.almost.guard.done && r.almost.chests.done, true);
  assert.deepEqual([r.none, r.once, r.twice, r.reload], [0, 8, 8, 8]);
  assert.equal(r.title, '大廳總信使');
  assert.equal(r.count, 3);
  assert.match(r.html, /稱號：大廳總信使/);
});

test('「接下來」接在結算第二拍後面；地圖頁與暫停選單有印記和這趟冒險', { timeout: 120000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => {
    S.lit.push('pro-01'); window.done = 0;
    QuestRoom.prototype.lesson.call({ id: 'pro-01', data: QUEST_ROOMS['pro-01'] }, [['回到大廳', () => { window.done = 1; QuestUi.close(); }]]);
    QuestUi.lock = 0;
  });
  await page.click('#questUi .q-foot button');
  await page.waitForSelector('#questUi .tm-next');
  assert.match(await page.textContent('#questUi'), /接下來.*信使大廳.*回信匣卻是空的.*別處拿不到/);
  assert.equal(await page.evaluate(() => done), 0);
  await page.waitForTimeout(700);
  await shot(page, 'next');
  await page.click('#questUi .q-foot button');
  assert.equal(await page.evaluate(() => done), 1);
  await page.evaluate(() => {
    const room = { s: battleScene, id: 'pro-01', data: QUEST_ROOMS['pro-01'] };
    const quest = battleScene.quest; battleScene.quest = { id: 'pro-01', data: room.data, update() {} };
    QuestUi.card('點亮了', '<ul class="q-got"><li>測試</li></ul>', [['好', () => QuestUi.close()]], 'is-result');
    battleScene.quest = quest;
  });
  assert.match(await page.textContent('#questUi'), /城門印記.*打贏守衛.*寶箱全開.*知識卡全收.*寶箱：/);
  await shot(page, 'result-marks');
  await page.evaluate(() => { QuestUi.close(); openMenu(); });
  await page.waitForFunction(() => /這趟冒險|印記/.test($('pausePanel').textContent));
  { const text = await page.textContent('#pausePanel'); for (const k of ['擊倒', '寶物', '知識卡', '印記']) assert.ok(text.includes(k), '選單看得到 ' + k); }
  await shot(page, 'pause');
  await page.evaluate(() => { closeMenu(); saveToSlot(0); openSlots('load'); });
  await page.waitForSelector('#slotList .tm-slot');
  assert.match(await page.textContent('#slotList button[data-slot="0"]'), /擊倒 0・寶物 0・知識卡 0・印記 1/);
  await shot(page, 'slots');
  await page.evaluate(() => { closeSlots(); openTools('map'); });
  await page.waitForFunction(() => document.querySelector('#view-map .tm-map'), null, { timeout: 20000 });
  await shot(page, 'map');
  assert.match(await page.textContent('#view-map .tm-map'), /三枚印記 1／15/);
});

for (const [name, viewport, touch] of [['phone', { width: 844, height: 390 }, true], ['ipad', { width: 1180, height: 820 }, true], ['desktop', { width: 1280, height: 720 }, false]]) {
  test(`版面 ${name}：小卡、連斬、知識卡、房名、血條同時出現互不蓋住`, { timeout: 120000 }, async t => {
    const page = await open(t, { viewport, touch, foes: false });
    await go(page, 'hall-2');
    await page.evaluate(() => battleScene.quest.solve('hall-2'));
    await page.waitForSelector('#loreCard:not([hidden])', { timeout: 20000 });
    await page.evaluate(() => {
      $('roomBanner').hidden = false; $('roomBanner').textContent = '信使大廳・送信櫃台';
      const g = gearById('o3'); S.loot.own.push(g.id); Treasure.offer(g);
      battleScene.invulnUntil = 1e12;
      for (let i = 0; i < 6; i++) Treasure.kill(battleScene, { getData: () => false });
    });
    await page.waitForTimeout(500);
    /* 快轉時 3 秒連斬窗口、4 秒小卡倒數很快就到：一出現就停住 */
    await page.evaluate(() => { Treasure.closeCard(); Treasure.kill(battleScene, { getData: () => false }); Treasure.offer(gearById('o3')); Treasure.cardLeft = 1e9; Treasure.comboLeft = 1e9; });
    await page.waitForTimeout(300);
    /* 量位置前：滑入動畫播完（快轉只快轉遊戲計時，CSS 動畫照原速） */
    await page.evaluate(async () => {
      await Promise.all(['treasureCard', 'comboChip', 'loreCard'].flatMap(id => $(id)?.getAnimations() || []).map(a => a.finished.catch(() => {})));
    });
    const boxes = await page.evaluate(() => Object.fromEntries(['treasureCard', 'comboChip', 'loreCard', 'domHud', 'roomBanner', 'btnMenu', 'questBar', 'joyBase', 'tutorialMsg']
      .map(id => [id, $(id)]).filter(([, n]) => n && !n.hidden && getComputedStyle(n).display !== 'none' && getComputedStyle(n).visibility !== 'hidden' && +getComputedStyle(n).opacity > .05)
      .map(([id, n]) => { const r = n.getBoundingClientRect(); return [id, [r.left, r.top, r.right, r.bottom].map(Math.round)]; }).filter(([, r]) => r[2] > r[0])));
    await shot(page, 'layout-' + name);
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const overlaps = [];
    for (const mine of ['treasureCard', 'comboChip', 'loreCard']) for (const [id, r] of Object.entries(boxes))
      if (id !== mine && boxes[mine] && hit(boxes[mine], r)) overlaps.push(mine + '×' + id);
    assert.ok(boxes.treasureCard && boxes.comboChip && boxes.loreCard, JSON.stringify(boxes));
    assert.deepEqual([...new Set(overlaps)], [], JSON.stringify(boxes));
    const [l, top, r, b] = boxes.treasureCard;
    assert.ok(l >= 0 && top >= 0 && r <= viewport.width && b <= viewport.height);
    if (touch) {
      await page.tap('#treasureCard button');
      await page.waitForFunction(() => S.loot.wear.outfit === 'o3' && $('treasureCard').hidden);
    }
  });
}
