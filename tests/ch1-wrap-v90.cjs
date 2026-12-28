/* v90 第 1 章共用收尾：裝備與掉落、守衛獎勵、章末收尾、刻名骨牌、探索獎勵、課堂筆記、旅誌密語。
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS;
const PHONE = { viewport: { width: 844, height: 390 }, touch: true };
const EXTRA = ['a-cairn', 'o13', 'b-cobble', 'c-nameplate', 'o14', 'a-gild', 'o15', 'b-colossus', 'c-core', 'c-tally', 'b-cloister', 'a-ossuary'];
/* 合併 v89 那一版（沒有第 1 章裝備與區表）匯出的密語：現在要照樣讀得進來 */
const OLD_CODES = require('./helpers/pass-v89-codes.json');

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false, gates = ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] } = {}) {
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
  page.tag = touch ? 'm' : 'pc';
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async list => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    S.cls = '112'; Gates.data = { at: Date.now(), classes: { 112: list }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] }; Gates.partial = null; Gates.last = Date.now();
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame();
  }, gates);
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && battleScene.hero?.body?.blocked.down
  && !battleScene.quest.busy && battleScene.quest.phase !== 'scene', key, { timeout: 30000 });
async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await inRoom(page, key);
}
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, `${name}-${page.tag}.png`) }); } };
const openMap = async page => { await page.evaluate(() => openTools('map')); await page.waitForSelector('#cmSide .cm-total', { state: 'visible' }); await page.waitForTimeout(200); };
const warps = page => page.evaluate(() => [...document.querySelectorAll('#cmSide [data-warp]')].map(b => b.dataset.warp));
const plateText = page => page.evaluate(() => document.querySelector('#cmSide .cm-plate')?.textContent || '');

test('裝備：三關各一件守衛傳說＋兩件稀有、探索三件；舊掉落不受影響，迷途信使不送、沒打贏鍛造不出來', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const ch1 = GEAR.filter(g => g.ch === 'ch1');
    const byStage = Object.fromEntries(Object.entries(Chapter1.STAGES).map(([id, s]) => [id, {
      rares: s.rares.map(x => gearById(x)?.rare), legend: ch1.filter(g => g.drop?.[id]).map(g => [g.rare, g.drop[id]]) }]));
    const sword = Object.values(LOOT_MOBS).flatMap(k => lootTable(k, { job: 'builder' })).filter(e => e.g.ch).length;
    const pro = ['pro-01', 'pro-05', 'boss'].flatMap(k => lootTable(k, { job: 'builder' })).filter(e => e.g.ch).length;
    const forged = () => ['outfit', 'boots', 'charm', 'aura'].flatMap(s => forgePool(low(), s, 'builder')).filter(g => g.ch).map(g => g.id).sort();
    const low = () => ({ ...freshLoot(), own: GEAR.filter(g => g.drop && g.rare < 3).map(g => g.id) }); /* 傳說要等同部位低階的收齊才鍛造得出 */
    const before = forged(); zoneWorld('ch1-frames').solved.push('frames-guard'); const after = forged();
    const boss = []; for (let i = 0; i < 40; i++) { S.loot = validLoot({}); const got = GEAR.filter(g => g.from && !g.ch && g.rare === 3); S.loot.own = got.map(g => g.id); boss.push(battleScene && BossFight.prototype.giveLoot.call({ nextStage: () => -1 })); }
    return { ids: ch1.map(g => g.id), byStage, sword, pro, before, after, boss: [...new Set(boss)], files: ch1.map(g => gearIcon(g)) };
  });
  assert.deepEqual(r.ids, EXTRA);
  for (const [id, s] of Object.entries(r.byStage)) { assert.deepEqual(s.rares, [2, 2], id); assert.deepEqual(s.legend, [[3, 20]], id); }
  assert.equal(r.sword, 0); assert.equal(r.pro, 0);
  assert.deepEqual(r.before, []); assert.deepEqual(r.after, ['c-nameplate']);
  assert.ok(r.boss.every(x => /碎片/.test(x)), '信使傳說都有了只給碎片，不送第 1 章：' + r.boss);
  for (const f of r.files) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('守衛獎勵：首次固定送兩件稀有，重打掉一件（含守衛專屬傳說）；課堂筆記打贏才出現', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const before = questNotesHtml();
    zoneWorld('ch1-frames').solved.push('frames-guard');
    const first = Chapter1.guardReward('ch1-frames', true), own = [...S.loot.own];
    const seen = new Set(); for (let i = 0; i < 300; i++) { const again = Chapter1.guardReward('ch1-frames', false); seen.add(again.drop.g.id); }
    const after = questNotesHtml();
    zoneWorld('ch1-stack').solved.push('stack-guard'); zoneWorld('ch1-giant').solved.push('giant-guard');
    return { before, after, stacked: questNotesHtml(), first: first.list, own, legend: seen.has('c-nameplate'), others: [...seen].filter(id => gearById(id).ch && id !== 'c-nameplate') };
  });
  assert.doesNotMatch(r.before, /懸門畫廊/); assert.match(r.after, /懸門畫廊/); assert.doesNotMatch(r.after, /疊石庭|石巨人之廳/);
  assert.match(r.stacked, /疊石庭[\s\S]*懸門畫廊[\s\S]*石巨人之廳/, '三關的筆記都在，順序照關卡');
  assert.equal(r.first.length, 2); assert.ok(r.own.includes('o14') && r.own.includes('a-gild'), r.own.join());
  assert.ok(r.legend, '重打掉得到守衛專屬傳說'); assert.deepEqual(r.others, []);
});

/* 三個守衛房都走真正的「打贏」：第一次拿到固定兩件，重打一定再掉一件 */
for (const [zone, key, hub] of [['ch1-stack', 'stack-9', 'to-stack'], ['ch1-frames', 'frames-9', 'to-frames'], ['ch1-giant', 'giant-9', 'to-giant']]) {
  test(`打贏守衛（${zone}）：首次結算列出兩件稀有、重打掉一件，結算後回得去岔路廳`, { timeout: 120000 }, async t => {
    const page = await open(t);
    const card = () => page.waitForFunction(() => document.querySelector('.q-got')?.textContent, null, { timeout: 30000 }).then(h => h.jsonValue());
    await go(page, key, 'back');
    await page.evaluate(() => battleScene.quest.won());
    const text = await card(), first = await page.evaluate(z => ({ own: S.loot.own, names: Chapter1.STAGES[z].rares.map(id => gearById(id).name), rares: Chapter1.STAGES[z].rares, cleared: Chapter1.cleared(z) }), zone);
    assert.ok(first.cleared);
    for (const [i, id] of first.rares.entries()) { assert.ok(first.own.includes(id), id); assert.ok(text.includes(first.names[i]), text); }
    await shot(page, 'win-' + zone);
    await page.evaluate(() => QuestUi.close?.());
    await go(page, key, 'back');
    await page.evaluate(() => { battleScene.quest.won(); });
    const again = await card();
    assert.match(again, /裝備「|武器「|鍛造碎片/, '重打要掉東西：' + again);
    await page.evaluate(() => { QuestUi.lock = 0; });
    await page.getByRole('button', { name: '回石骨岔路廳' }).click();
    await inRoom(page, 'ch1-fork');
    assert.equal(await page.evaluate(() => Castle.world().entry), hub, '回到這一關自己的入口');
  });
}

for (const phone of [false, true]) {
  test(`刻名骨牌（${phone ? '手機' : '桌機'}）：打贏章末 Boss 才有；解謎、伏擊、守衛房不能用；老師沒開的區不列；從歇腳間也傳得走`, { timeout: 240000 }, async t => {
    const page = await open(t, phone ? PHONE : {});
    await page.evaluate(() => Castle.world().echoes.push('echo-court', 'echo-ch1', 'echo-trunk'));
    await openMap(page);
    assert.equal(await plateText(page), '', '還沒打贏 Boss 沒有骨牌');
    await page.evaluate(() => closeTools());
    const clue = await page.evaluate(() => { const a = Chapter1.bossFinish(), b = Chapter1.bossFinish(); return { a: a.first, b: b.first, n: S.clues.filter(c => c === Chapter1.CLUE).length, line: a.lines.join() }; });
    assert.deepEqual([clue.a, clue.b, clue.n], [true, false, 1]); assert.match(clue.line, /我不知道該從哪裡寫起，/);

    await go(page, 'frames-2');
    await openMap(page);
    assert.match(await plateText(page), /機關還沒解開/); assert.deepEqual(await warps(page), []);
    await page.evaluate(() => closeTools());
    await go(page, 'frames-9', 'back');
    await openMap(page);
    assert.match(await plateText(page), /守衛房裡不能用/);
    await page.evaluate(() => closeTools());
    await page.evaluate(() => { FOES.off = false; });
    await go(page, 'frames-6');
    await page.evaluate(() => battleScene.quest.place(720, GROUND_Y)); /* 走到缺角牌後面，伏擊才會醒 */
    await page.waitForFunction(() => battleScene.quest.ambushOn, null, { timeout: 20000 });
    assert.equal(await page.evaluate(() => Chapter1.warpBlock()), '先打退怪物。');
    await page.evaluate(() => { FOES.off = true; });

    /* 歇腳間出發 → 前庭的回音門 */
    await page.evaluate(() => { battleScene.quest.old = true; Zones.enter('ch1-rest', 'exit'); });
    await inRoom(page, 'ch1-rest');
    await openMap(page);
    const list = await warps(page);
    assert.ok(list.includes('court') && list.includes('ch1-fork') && list.includes('trunk-upper'), list.join());
    await shot(page, 'plate-map');
    await page.click('#cmSide [data-warp="ch1-fork"]');
    await inRoom(page, 'ch1-fork');
    await shot(page, 'plate-arrive');
    /* 老師把城門關掉：還沒通關的城門不列；已打贏章末 Boss 的石骨迴廊照列（已通關者放行） */
    await page.evaluate(() => { Gates.data.classes['112'] = []; Gates.entered?.clear(); });
    await openMap(page);
    const shut = await warps(page);
    assert.ok(!shut.includes('court') && shut.includes('trunk-upper'), shut.join());
    assert.equal(await page.evaluate(() => Castle.isOpen('ch1')), true);
    await page.evaluate(() => { closeTools(); Gates.data.classes['112'] = ['pro-01']; });
    /* 岔路廳出發，跨章傳到前庭 */
    await openMap(page);
    await page.click('#cmSide [data-warp="court"]');
    await inRoom(page, 'court');
  });
}

test('地圖：第 1 章守衛打贏後換圖示；探索 50／80／100% 在第 1 章的房間領', async t => {
  const page = await open(t);
  await go(page, 'ch1-fork');
  const r = await page.evaluate(() => {
    const room = () => CastleMap.model().rooms['frames-9'], boss = () => CastleMap.model().rooms['ch1-boss'];
    S.boss = 0; const a = [room().beaten, boss().beaten]; S.boss = 100;
    zoneWorld('ch1-frames').solved.push('frames-guard'); zoneWorld('ch1').solved.push('nameless');
    const b = [room().beaten, boss().beaten];
    for (const z of Object.values(Castle.zones).filter(z => z.chapter === 'ch1')) zoneWorld(z.id).seen.push(...Object.keys(z.rooms));
    return { a, b, pct: CastleMap.model().progress };
  });
  assert.deepEqual(r.a, [false, false], '序章的迷途信使打贏了，第 1 章的守衛與 Boss 還是沒打');
  assert.deepEqual(r.b, [true, true]); assert.equal(r.pct.chapter, 'ch1'); assert.equal(r.pct.pct, 100);
  await openMap(page);
  for (const at of [50, 80, 100]) await page.click(`#cmSide [data-claim="${at}"]`);
  const got = await page.evaluate(() => ({ rewards: Castle.world().rewards, own: ['c-tally', 'b-cloister', 'a-ossuary'].map(id => gearOwned(gearById(id))) }));
  assert.deepEqual(got.rewards, ['ch1:50', 'ch1:80', 'ch1:100']); assert.deepEqual(got.own, [true, true, true]);
  await shot(page, 'map-ch1-rewards');
});

test('旅誌密語：第 1 章進度、裝備、穿著、骨牌往返一致；舊版 45／52／60 字與 v4 照讀；認不得的要請更新', { timeout: 180000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(old => {
    const c = blankClass(), blank = o => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {}, ...o });
    c.loot.own = ['o1', 'o13', 'o15', 'a-gild', 'c-nameplate', 'b-colossus'];
    c.loot.wear = { weapon: { builder: 'w-builder-0', mechanic: 'w-mechanic-0', appraiser: 'w-appraiser-0' }, outfit: 'o15', boots: 'b-colossus', charm: 'c-tally', aura: 'a-gild' };
    c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: { zone: 'ch1', room: 'ch1-rest', id: 'ch1-rest-spring' }, echoes: ['echo-ch1'], rewards: ['ch1:50'], zones: {
      ch1: blank({ solved: ['nameless'], seen: ['ch1-lift', 'ch1-fork', 'ch1-rest'] }),
      'ch1-frames': blank({ solved: ['frames-2', 'frames-8', 'frames-guard'], short: ['trunk'], chests: ['frames-c1'], seen: ['frames-1', 'frames-9'] }),
      'ch1-stack': blank({ solved: ['stack-2'], seen: ['stack-1'] }),
      'ch1-giant': blank({ solved: ['giant-2'], seen: ['giant-1'], chests: ['giant-chest'] }) } };
    const s = { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } };
    const { code, report } = encodePass(s), p = decodePass(code);
    const pick = x => ({ own: [...x.loot.own].sort(), wear: x.loot.wear, rewards: x.castle.rewards, echoes: x.castle.echoes, rest: x.castle.rest.id,
      zones: Object.fromEntries(['ch1', 'ch1-frames', 'ch1-stack', 'ch1-giant'].map(id => [id, ['solved', 'chests', 'seen', 'short'].map(k => [...x.castle.zones[id][k]].sort())])) });
    const again = encodePass({ ...s, classes: { 112: p.c } }).code;
    const bits = [...code.replace(/-/g, '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, -16);
    const tamper = (at, v) => { const b = bits.slice(0, at) + v + bits.slice(at + v.length); try { decodePass(passText(b + passBits(passCrc(b), 16))); return ''; } catch (e) { return e.message; } };
    const tail = bits.length - 60;
    return { report, crack: p.c.castle.zones.trunk?.solved, same: [pick(c), pick(p.c)], again: again === code, clue: p.c.clues.includes(Chapter1.CLUE),
      newerOwn: tamper(tail + 4 + 23, '1'), newerPad: tamper(tail + 59, '1'),
      old: old.map(o => { const d = decodePass(o.code); return { len: o.code.replace(/-/g, '').length, lit: d.c.lit, wear: d.c.loot.wear.outfit, own: d.c.loot.own.length }; }),
      want: old.map(o => ({ len: o.len, lit: o.lit, wear: o.wear, own: o.own })) };
  }, OLD_CODES);
  assert.deepEqual(r.report, []); assert.deepEqual(r.crack, ['ch1-crack'], '下過第 1 章：地板裂口不重演'); assert.deepEqual(r.same[1], r.same[0]); assert.ok(r.again); assert.ok(r.clue);
  assert.match(r.newerOwn, /請重新整理更新/); assert.match(r.newerPad, /請重新整理更新/);
  assert.deepEqual(r.old, r.want);
  assert.deepEqual(r.old.map(o => o.len).slice(0, 3), [45, 52, 60]); assert.ok(r.old[3].len > 60);
});

test('打贏無名骸骨：結算卡列出信紙那一行和刻名骨牌，之後地圖有骨牌', { timeout: 120000 }, async t => {
  const page = await open(t, PHONE);
  await page.evaluate(() => Castle.world().echoes.push('echo-court'));
  await go(page, 'ch1-boss', 'from-ante');
  await page.evaluate(() => { battleScene.quest.win(); });
  await page.waitForFunction(() => performance.now() >= QuestUi.lock && QuestUi.open, null, { timeout: 15000 });
  await page.getByRole('button', { name: '繼續' }).click();
  await page.getByRole('heading', { name: '拾骨找回了名字' }).waitFor();
  const text = await page.evaluate(() => document.querySelector('.q-got')?.textContent || '');
  assert.match(text, /我不知道該從哪裡寫起，/); assert.match(text, /刻名骨牌/);
  await shot(page, 'boss-result');
  assert.ok(await page.evaluate(() => Chapter1.beaten() && S.clues.includes(Chapter1.CLUE)));
});


test('老師中途關掉第 1 章：人在關內照走、守衛打贏的關照進；沒去過的關擋住', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'stack-2');
  await page.evaluate(() => { zoneWorld('ch1-giant').solved.push('giant-guard'); Gates.data.classes['112'] = ['pro-01']; });
  const r = await page.evaluate(() => ({ inside: Castle.gateStatus('ch1-stack').open, cleared: Castle.gateStatus('ch1-giant').open, never: Castle.gateStatus('ch1-frames').open, hub: Castle.gateStatus('ch1').open }));
  assert.deepEqual(r, { inside: true, cleared: true, never: false, hub: true });
  await go(page, 'stack-1'); /* 換房不會被擋 */
  assert.equal(await page.evaluate(() => Castle.resolveTarget('ch1-stack', 'stack-2', '').room), 'stack-2');
});

test('倒塔重建：抱起整塊框時，手上看得到框、地上剩碎石；敲鈴歸位後恢復整塊', { timeout: 120000 }, async t => {
  const page = await open(t);
  await go(page, 'stack-8');
  const look = () => page.evaluate(() => {
    const b = battleScene.quest.stack, img = k => battleScene.children.list.filter(o => o.texture?.key === k && o.visible).length;
    return { alpha: b.sprites.wide.sprite.alpha, block: img('c1s-framed-block'), rubble: img('c1s-rubble'), held: b.heldId() };
  });
  assert.deepEqual(await look(), { alpha: 0, block: 1, rubble: 1, held: null });
  const island = await page.evaluate(() => { const b = battleScene.quest.stack; battleScene.quest.place(b.reachX('whole'), b.siteY(b.islandOf('wide')) ?? GROUND_Y); b.pick('wide'); return b.islandOf('wide'); });
  assert.deepEqual(await look(), { alpha: 1, block: 0, rubble: 2, held: 'wide' }, '在 ' + island);
  await page.evaluate(() => battleScene.quest.stack.reset?.());
  await page.waitForFunction(() => battleScene.quest.stack.sprites.wide.sprite.alpha === 0 && !battleScene.quest.stack.heldId(), null, { timeout: 8000 });
  assert.equal((await look()).block, 1);
});

test('學習紀錄的頁數跟守衛題目頁數一致', async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => Object.entries(STUDY_PAGES).filter(([id, n]) => questPages(QUEST_ROOMS[id]).length !== n).map(([id, n]) => id + n));
  assert.deepEqual(bad, []);
});
