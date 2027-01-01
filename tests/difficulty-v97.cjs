/* v97 T-67：三種難度＋越後面越兇。每一條打人的路都要跟著倍率走、陷阱不可以跟著走；換難度下一間房才生效 */
/* 測試裡把各區的門禁放行（第 1 章要老師開放才進得去） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

const pure = () => {
  const box = {}; vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/foes/difficulty.js'), 'utf8') + ';globalThis.out={DIFFICULTY,roomTune,difficultyId}', box);
  return box.out;
};

test('難度與區域的倍率表', () => {
  const { DIFFICULTY, roomTune, difficultyId } = pure();
  assert.equal(difficultyId(undefined), 'normal', '舊存檔沒有這一欄＝中間');
  assert.equal(difficultyId('亂填'), 'normal');
  /* 哪一種難度、哪一區，血都不可以比中間多 */
  for (const id of Object.keys(DIFFICULTY)) assert.ok(DIFFICULTY[id].hp <= 1, id);
  assert.deepEqual([DIFFICULTY.easy.warn, DIFFICULTY.normal.warn, DIFFICULTY.hard.warn], [1, 2, 3]);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);
  for (const zone of ['pro-01', 'trunk', 'pro-02', 'cloud-pier', null]) near(roomTune('normal', zone).dmg, 1);
  for (const zone of ['pro-03', 'pro-04', 'pro-05']) { near(roomTune('normal', zone).dmg, 1.15); near(roomTune('normal', zone).gap, .94); near(roomTune('normal', zone).guard, 1); }
  for (const zone of ['ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant']) { near(roomTune('hard', zone).dmg, 1.3 * 1.35); near(roomTune('easy', zone).gap, 1.25 * .88); near(roomTune('hard', zone).guard, 1.35); }
  near(roomTune('easy', 'pro-01').dmg, .7); near(roomTune('easy', 'pro-01').hp, .8); near(roomTune('hard', 'pro-01').hp, 1);
});

async function open(browser, viewport = { width: 1280, height: 720 }, touch = false) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch, acceptDownloads: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return { page, errors, ctx };
}
async function start(page, job = 'builder') {
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = false; await showSelect(); S.tutorialDone = true; pickJob(job); Castle.gateStatus = () => ({ open: true, reason: '' }); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 60000 });
}
async function enter(page, room) {
  await page.evaluate(room => Zones.enter(room, ''), room);
  await page.waitForFunction(room => battleScene?.quest?.key === room && battleScene.hero?.body?.blocked.down && !enteringExplore, room, { timeout: 90000 });
}

test('每一條打人的路都跟著難度與區域，陷阱不受影響', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const { page, errors } = await open(browser);
  await start(page);
  await enter(page, 'court');
  const probe = () => page.evaluate(() => {
    const s = battleScene, hits = [], real = s.hurtHero;
    s.hurtHero = function (d) { hits.push(d) };
    try {
      for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); }
      s.mobs.clear(false, false);
      const spawn = (kind, elite) => { s.spawnMobs([[s.hero.x + 300, kind, elite]]); return s.mobs.getChildren().at(-1); };
      const plain = spawn('skeleton'), elite = spawn('skeleton', true), stone = spawn('boneguard'), more = spawn('hound'), eliteMore = spawn('hound', true), caster = spawn('grimoire');
      const out = { hp: [plain.getData('maxhp'), elite.getData('maxhp'), stone.getData('maxhp'), more.getData('maxhp')], full: plain.getData('hp') === plain.getData('maxhp') };
      out.swipe = s.foeDmg(MOB_TUNE.dmg); out.moreDmg = s.moreDmg(more); out.eliteMoreDmg = s.moreDmg(eliteMore);
      s.eliteHit(elite); out.eliteHit = hits.at(-1);
      s.throwCasterBolt(caster); const bolt = s.letters.getChildren().at(-1); out.caster = bolt.dmg; s.destroyLetter(bolt);
      s.hero.body.reset(s.hero.x, GROUND_Y);
      /* 信使的信（走廊用，不是菁英也不是守衛信） */
      const fake = { x: s.hero.x, isBossLetter: false }; s.destroyLetter = () => {}; s.letterHit(fake); out.letter = hits.at(-1); delete s.destroyLetter;
      /* 守衛：只跟難度，不跟區域 */
      s.guardDmg && (out.guard = s.guardDmg(10));
      out.warn = s.warnMost(); out.gap = s.foeGap();
      /* 同時預警：讓其他怪都在預備中，看第幾隻起不給起手 */
      let n = 0; const list = [plain, elite, stone, more];
      for (let i = 0; i < list.length; i++) { s.warnStartAt = -1e9; if (s.canWarn(caster, s.time.now)) n++; list[i].setData('telegraphUntil', s.time.now + 5000); }
      out.warned = n;
      return out;
    } finally { s.hurtHero = real; }
  });

  const base = await probe();
  assert.equal(base.swipe, 11); assert.equal(base.moreDmg, 9); assert.equal(base.guard, 10); assert.equal(base.letter, 10);
  assert.equal(base.caster, 7); assert.equal(base.warned, 2); assert.equal(base.gap, 1);
  assert.equal(base.eliteHit, 12);

  /* 換難度：這間房照舊，下一間房才生效 */
  await page.evaluate(() => Difficulty.set('easy'));
  const still = await probe();
  assert.deepEqual([still.swipe, still.guard, still.warned, still.hp[0]], [base.swipe, base.guard, base.warned, base.hp[0]], '同一間房不可以突然變');
  await enter(page, 'engine1'); await enter(page, 'court');
  const easy = await probe();
  assert.deepEqual([easy.swipe, easy.moreDmg, easy.caster, easy.letter, easy.guard, easy.eliteHit], [8, 6, 5, 7, 7, 8]);
  assert.equal(easy.warn, 1); assert.equal(easy.warned, 1); assert.equal(easy.gap, 1.25); assert.ok(easy.full);
  easy.hp.forEach((hp, i) => assert.ok(Math.abs(hp - base.hp[i] * .8) <= 1, `簡單的血 ${hp}／中間 ${base.hp[i]}`));

  await page.evaluate(() => Difficulty.set('hard'));
  await enter(page, 'engine1'); await enter(page, 'court');
  const hard = await probe();
  assert.deepEqual(hard.hp, base.hp, '困難不加血');
  assert.deepEqual([hard.swipe, hard.moreDmg, hard.caster, hard.guard, hard.warned], [15, 12, 9, 14, 3]);

  /* 陷阱、掉洞走 hurtHero 本身：給多少扣多少（裝備沒有減傷） */
  const trap = await page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.hp = s.maxhp; const hp = s.hp; s.hurtHero(10, s.hero.x - 40); return hp - s.hp; });
  assert.equal(trap, 10);

  /* 越後面越兇：分揀室、第 1 章 */
  await page.evaluate(() => Difficulty.set('normal'));
  await enter(page, 'sort-1');
  const sort = await probe();
  assert.equal(sort.swipe, Math.round(11 * 1.15)); assert.equal(sort.guard, 10); assert.equal(sort.gap, .94);
  await enter(page, 'stack-1');
  const ch1 = await probe();
  assert.equal(ch1.swipe, Math.round(11 * 1.3)); assert.equal(ch1.gap, .88); assert.equal(ch1.guard, 10);
  assert.deepEqual(errors, []);
});

test('守衛打人跟難度走、存檔與設定頁、倒下三次提示一次', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const { page, errors } = await open(browser, { width: 844, height: 390 }, true);
  /* 主選單：這一局還沒開始，不給難度分頁 */
  await page.evaluate(() => openSettings());
  assert.equal(await page.locator('#setTabDiff').isVisible(), false);
  await page.evaluate(() => closeSettings());
  await start(page, 'mechanic');
  assert.equal(await page.evaluate(() => Difficulty.get()), 'normal');
  await page.evaluate(() => openSettings());
  await page.click('#setTabDiff');
  assert.equal(await page.getAttribute('[data-diff="normal"]', 'aria-pressed'), 'true');
  await page.click('[data-diff="hard"]');
  assert.equal(await page.getAttribute('[data-diff="hard"]', 'aria-pressed'), 'true');
  assert.match(await page.textContent('#setDiff'), /下一間房開始生效/);
  assert.equal(await page.evaluate(() => S.classes[S.cls].difficulty), 'hard');
  for (const size of [{ width: 844, height: 390 }, { width: 667, height: 320 }]) {
    await page.setViewportSize(size);
    const fit = await page.evaluate(() => [...document.querySelectorAll('#settingsPanel [data-diff],#settingsPanel .ui-tabs button,#settingsClose')].map(b => {
      const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { id: b.id || b.textContent, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.height >= 44, top: top === b || b.contains(top) };
    }));
    assert.deepEqual(fit.filter(f => !f.in || !f.top), [], JSON.stringify(size));
    /* 兩行說明（含「下一間房開始生效」）不可以被裁掉 */
    const cut = await page.evaluate(() => [...document.querySelectorAll('#setDiff p')].filter(p => {
      const r = p.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.bottom - 3);
      return !(r.height > 0 && (top === p || p.contains(top)));
    }).map(p => p.textContent));
    assert.deepEqual(cut, [], '說明被裁掉 ' + JSON.stringify(size));
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => closeSettings());

  /* 守衛房：quest.hurt 吃難度倍率（大廳守衛房） */
  await enter(page, 'court');
  const guard = await page.evaluate(() => {
    const s = battleScene, q = s.quest, got = [], real = s.hurtHero; s.hurtHero = d => got.push(d);
    const room = ZONES.rooms.square;
    const fake = { s, data: { boss: {} } };
    QuestRoom.prototype.hurt.call(fake, 10, 0);
    s.hurtHero = real; return { got, want: Math.round(10 * QUEST_HARD.dmg * 1.35), tune: s.diffRoom().guard };
  });
  assert.equal(guard.tune, 1.35); assert.deepEqual(guard.got, [guard.want]);

  /* CSV：匯出帶難度，舊檔沒有＝中間 */
  const csv = await page.evaluate(async () => {
    let blob; const make = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return make(b) };
    exportCSV(); URL.createObjectURL = make; return blob.text();
  });
  assert.match(csv, /^難度,hard$/m);
  const restore = async text => {
    await page.evaluate(() => { Teacher.is = () => true; window.askLose = () => true; });
    await page.setInputFiles('#csvFile', { name: 'save.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  };
  await page.evaluate(() => Difficulty.set('easy'));
  await restore(csv);
  await page.waitForFunction(() => Difficulty.get() === 'hard');
  await restore(csv.replace(/^難度,.*\n/m, ''));
  await page.waitForFunction(() => Difficulty.get() === 'normal');

  /* 舊存檔（班級裡沒有 difficulty）與旅誌密語 */
  const old = await page.evaluate(() => {
    delete S.classes[S.cls].difficulty; const a = Difficulty.get();
    Difficulty.set('easy'); const code = encodePass(S).code; const p = decodePass(code);
    return { a, has: 'difficulty' in p.c, code: code.length > 0 };
  });
  assert.equal(old.a, 'normal'); assert.equal(old.has, false);

  /* 同一間房倒下第 3 次：站起來以後提示一次 */
  await page.evaluate(() => { Difficulty.set('normal'); window.said = []; const real = setMsg; setMsg = (t, f) => { said.push(t); return real(t, f) }; });
  await enter(page, 'court');
  for (let i = 0; i < 4; i++) {
    await page.waitForFunction(() => !battleScene.dead && battleScene.hero?.body && !enteringExplore, null, { timeout: 60000 });
    await page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.hp = 1; s.hurtHero(500, s.hero.x - 40); });
    await page.waitForFunction(() => !battleScene.dead, null, { timeout: 60000 });
    if (await page.evaluate(() => battleScene.quest?.key !== 'court')) await enter(page, 'court');
  }
  await page.waitForFunction(() => said.some(t => /改成簡單/.test(t)), null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => said.filter(t => /改成簡單/.test(t)).length), 1);
  assert.equal(await page.evaluate(() => Difficulty.get()), 'normal', '只提示，不自動改');
  assert.deepEqual(errors, []);
});
