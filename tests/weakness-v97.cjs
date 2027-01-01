/* v97 T-67：小怪弱點。每一種怪都要分得到類；三個職業不穿裝備、用真的出招打得出三類；×1.3 只乘一次、格擋時不算 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const pure = () => {
  const box = {}; vm.createContext(box);
  vm.runInContext(read('js/foes/weakness.js') + ';globalThis.out={WEAK_MUL,WEAK_TYPES,WEAK_GEAR,weakCategory,weakMatch}', box);
  return box.out;
};
/* 從原始碼抓出怪表的名字（新增怪忘了分類就會在這裡紅） */
const keys = (file, name, field) => {
  const src = file === 'js/core/game.js' ? require('../tools/game-source.cjs').gameSource() : read(file), from = src.indexOf('const ' + name + '={'), body = src.slice(from + name.length + 7, src.indexOf('};', from));
  assert.ok(from >= 0, name);
  return [...body.matchAll(new RegExp('(?:^|[{,])\\s*(\\w+):\\{\\s*' + field + ':', 'gm'))].map(m => m[1]);
};

test('弱點分類表', () => {
  const { WEAK_MUL, WEAK_TYPES, weakCategory, weakMatch } = pure();
  assert.equal(WEAK_MUL, 1.3);
  const basic = keys('js/core/game.js', 'MOB_KINDS', 'sheet');
  assert.deepEqual(basic.sort(), ['gargoyle', 'grimoire', 'imp', 'skeleton']);
  const all = Object.values(WEAK_TYPES).flatMap(t => t.kinds);
  assert.equal(new Set(all).size, all.length, '同一種怪不可以分兩類');
  for (const kind of basic) assert.ok(weakCategory(kind), kind + ' 沒有分類');
  /* 三類各自打得中、打不中的情形 */
  const ground = { basic: true, stage: 0 }, third = { basic: true, stage: 2 }, jump = { basic: true, stage: 0, air: true, falling: true }, rise = { basic: true, stage: 0, air: true, falling: false };
  assert.deepEqual([ground, third, jump, rise, { spell: true }].map(a => weakMatch('hard', a)), [false, true, true, false, false]);
  assert.deepEqual([ground, third, jump, rise, { spell: true }, { lightning: true }].map(a => weakMatch('fly', a)), [false, false, true, true, false, true]);
  assert.deepEqual([ground, third, jump, rise, { spell: true }, { lightning: true }].map(a => weakMatch('ink', a)), [false, false, false, false, true, false]);
  assert.ok(weakMatch('ink', { basic: true, stage: 2, fireThird: true })); assert.ok(!weakMatch('ink', { basic: true, stage: 1, fireThird: true }));
  assert.equal(weakCategory('不存在'), null);
});

async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (typeof CASTLE !== 'undefined') CASTLE.on = false; }));
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return { page, errors, ctx };
}
async function court(page, job) {
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = false; await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 60000 });
  await page.evaluate(() => {
    ZONES.rooms.court = { name: '試打場', width: 1500, bg: 'z-bg-square', safe: true, gaps: [], platforms: [], things: [], foes: ['skeleton', 'grimoire', 'imp', 'boneguard', 'raven'] };
    phaserGame.scene.start('Explore', Zones.data('court', '', { startX: 500 }));
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.hero.body.blocked.down && !enteringExplore, null, { timeout: 90000 });
  /* 之後的時間由測試自己一格一格推 */
  await page.evaluate(() => {
    phaserGame.loop.sleep(); const s = battleScene; let now = s.time.now;
    const T = window.T = { words: [], tips: [], hits: [] };
    T.step = () => { now = Math.max(now, s.time.now) + 1000 / 60; s.invulnUntil = 1e15; s.hp = s.maxhp; phaserGame.headlessStep(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); };
    const show = s.weakShow; s.weakShow = function (m, cat) { const w = show.call(this, m, cat); T.words.push(w); return w; };
    const msg = window.setMsg; window.setMsg = (text, ...a) => { T.tips.push(text); return msg(text, ...a); };
    const find = s.weakFoeHit; s.weakFoeHit = function (m, hit, impact) { const cat = find.call(this, m, hit, impact); T.hits.push({ cat, stage: hit?.stage, spell: !!hit?.spell }); return cat; };
    T.clear = () => { for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.mobs.clear(false, false); s.respawns = []; s.clearFoeShots?.(); s.clearAttacks(); s.clearClassActions(); resetBattleInput(); };
    T.spawn = (kind, gap) => {
      T.clear(); s.hero.body.reset(600, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.face = 1; for (let i = 0; i < 20; i++) T.step();
      s.spawnMobs([[s.hero.x + gap, kind]]); const m = s.mobs.getChildren().at(-1); m.setData({ hp: 1e6, maxhp: 1e6, appearUntil: 0 }); return m;
    };
    /* 把怪留在主角面前、不讓牠出手（只固定左右；高度照牠平常那樣飄或站），跑一段時間 */
    T.run = (m, frames, each, gap = 90) => {
      T.hits = [];
      for (let i = 0; i < frames; i++) {
        m.setData({ lastAtk: 1e15, telegraphUntil: 0, stunUntil: 0 }); if (!s.quakeAir.has(m)) { m.x = s.hero.x + gap; m.setVelocityX(0); }
        each?.(i); T.step();
      }
      return T.hits;
    };
  });
}

test('三個職業不靠裝備都打得出三類弱點', { timeout: 420000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async () => {
    const { page, errors, ctx } = await open(browser);
    await court(page, job);
    const out = await page.evaluate(() => {
      const s = battleScene, out = {};
      const combo = i => { if (i % 10 === 0) BattleInput.attackTap = 1; };
      const jumpHit = i => {
        if (i === 0) { BattleInput.jump = BattleInput.jumpTap = true; }
        if (!s.hero.body.blocked.down && s.hero.body.velocity.y > T.strikeAt && !T.struck) { T.struck = true; BattleInput.attackTap = 1; }
        if (i === 40) BattleInput.jump = false;
      };
      const magic = i => { if (i === 0) { s.mana = 100; s.magicReadyAt = 0; BattleInput.magicTap = 1; } };
      for (const kind of ['skeleton', 'imp', 'grimoire']) {
        out[kind] = {};
        const go = (each, frames) => {
          const m = T.spawn(kind, 90); T.struck = false; T.words = [];
          for (let i = 0; i < 90; i++) { m.setData({ lastAtk: 1e15 }); T.step(); } /* 清掉上一招的冷卻與連段 */
          return T.run(m, frames, each).map(h => [h.stage, h.cat]);
        };
        out[kind].combo = go(combo, 130);
        /* 跳擊要抓時機：從剛起跳到快落地各試一次，做得到就算 */
        out[kind].jump = [-500, -250, -80, 100, 300, 450].flatMap(at => { T.strikeAt = at; return go(jumpHit, 90); });
        out[kind].magic = go(magic, 150);
      }
      out.tips = T.tips.filter(x => /有硬殼|會飛的怪|怕魔法/.test(x)); out.told = S.told.filter(k => k.startsWith('weak:'));
      return out;
    });
    if (process.env.SHOW) console.log(job, JSON.stringify(out));
    const cats = list => list.map(h => h[1]).filter(Boolean);
    for (const kind of ['skeleton', 'imp', 'grimoire']) for (const how of ['combo', 'jump', 'magic']) assert.ok(out[kind][how].length, `${job} ${kind} ${how}：沒打到`);
    /* 硬殼：第三下、跳起往下打才算 */
    assert.ok(out.skeleton.combo.some(h => h[0] === 2 && h[1] === 'hard'), '第三下');
    assert.ok(out.skeleton.combo.every(h => (h[0] === 2) === (h[1] === 'hard')), JSON.stringify(out.skeleton.combo));
    assert.ok(cats(out.skeleton.jump).includes('hard'), '跳擊');
    assert.deepEqual(cats(out.skeleton.magic), []);
    /* 會飛：空中打 */
    assert.deepEqual(cats(out.imp.combo), []); assert.ok(cats(out.imp.jump).includes('fly')); assert.deepEqual(cats(out.imp.magic), []);
    /* 紙墨：職業魔法 */
    assert.deepEqual(cats(out.grimoire.combo), []); assert.deepEqual(cats(out.grimoire.jump), []); assert.ok(cats(out.grimoire.magic).includes('ink'), '魔法');
    assert.equal(out.tips.length, 3, '每一類只說明一次：' + JSON.stringify(out.tips)); assert.equal(out.told.length, 3);
    assert.deepEqual(errors, []); await ctx.close();
  });
});

test('×1.3 只乘一次、格擋不算、落雷算毒不算、圖示跟血條走', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const { page, errors } = await open(browser);
  await court(page, 'builder');
  const out = await page.evaluate(() => {
    const s = battleScene, out = {};
    const hurt = (m, hit, impact, face = 1) => { const hp = m.getData('hp'); s.damageMob(m, 100, face, false, hit?.stage || 0, 0, impact, hit); return hp - m.getData('hp'); };
    const spell = { spell: true, hitSet: new Set() };
    let m = T.spawn('grimoire', 200); T.words = []; out.ink = [hurt(m, spell), hurt(m, spell)]; out.words = T.words.slice();
    m = T.spawn('imp', 200); T.words = []; out.impSpell = hurt(m, spell); out.impWords = T.words.slice();
    m = T.spawn('raven', 200); s.lightning = true; out.bolt = hurt(m, undefined, 'proc'); s.lightning = false; out.poison = hurt(m, undefined, 'proc');
    /* 石骨兵：正面盾擋住時第三下不算弱點；背後打算 */
    const third = { stage: 2, hitSet: new Set() };
    m = T.spawn('boneguard', 200); m.stoneAct = null; const front = m.flipX ? -1 : 1;
    out.blocked = hurt(m, { ...third, originX: m.x + front * 80 }, 'hammer', -front); out.behind = hurt(m, { ...third, originX: m.x - front * 80 }, 'hammer', front);
    /* 血條出現就有圖示；怪死掉一起消失 */
    m = T.spawn('skeleton', 200); hurt(m, spell); for (let i = 0; i < 6; i++) T.step();
    const icon = m.weakMark; out.icon = !!icon && icon.visible && icon.texture.key; out.beside = !!icon && Math.abs(icon.y - m.getData('hpBg').y) < 2 && icon.x < m.getData('hpBg').x;
    m.setData('hp', 1); hurt(m, spell); for (let i = 0; i < 90; i++) T.step(); out.gone = !icon.active || !icon.visible;
    out.gear = ['w-builder-1', 'w-appraiser-4', 'c-fire'].map(id => GEAR.find(g => g.id === id).good);
    out.missingGear = Object.keys(WEAK_GEAR).filter(id => !GEAR.some(g => g.id === id));
    /* 全城房間裡擺的怪、兩張怪表，都要有分類 */
    const kinds = new Set([...Object.keys(STONE_FOES), ...Object.keys(MORE_FOES)]);
    for (const room of Object.values(ZONES.rooms)) for (const f of room.foes || []) kinds.add(Array.isArray(f) ? f[1] : typeof f === 'string' ? f : f.kind);
    out.unsorted = [...kinds].filter(k => !weakCategory(k)); out.count = kinds.size;
    return out;
  });
  assert.deepEqual(out.ink, [130, 130]); assert.deepEqual(out.words, ['弱點 ', ''], '同一隻短時間內只跳一次');
  assert.equal(out.impSpell, 130, '大絕打哪一類都吃同一份加成，才不會輸給一直打弱點的普攻'); assert.deepEqual(out.impWords.filter(w => /弱點/.test(w)), [], '但不算打中弱點，不跳字');
  assert.equal(out.bolt, 130); assert.equal(out.poison, 100);
  assert.ok(out.blocked < 100, '盾要擋得住'); assert.equal(out.behind, 130);
  assert.equal(out.icon, 'weak-hard'); assert.ok(out.beside); assert.ok(out.gone);
  assert.match(out.gear[0], /對會飛的怪/); assert.match(out.gear[1], /對會飛的怪/); assert.match(out.gear[2], /紙墨幽魂/);
  assert.deepEqual(out.missingGear, []);
  assert.deepEqual(out.unsorted, [], '有怪沒分類'); assert.ok(out.count >= 13);
  assert.deepEqual(errors, []);
});
