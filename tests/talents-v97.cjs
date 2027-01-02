require('./helpers/corridor.cjs'); /* 拿長廊當練功場量招式，見 helpers/corridor.cjs */
/* v97 升級強化（talents.js）：二選一、各選項的效果、不倒與鳳凰羽的順序、大絕仍勝過同時間的普攻 */
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm'), { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, job = 'builder', lv = 20, viewport = { width: 1280, height: 720 }) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async ([job, lv]) => { await showSelect(); S.tutorialDone = true; FOES.off = false; S.hero.lv = lv; pickJob(job); startGame(); }, [job, lv]);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore);
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); let now = s.time.now; s.fxHitstop = () => {}; Math.random = () => .5;
    const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.step(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); };
    const run = n => { for (let i = 0; i < n; i++) step(); };
    const mobs = s.mobs.getChildren(); mobs.forEach(m => { m.body.enable = false; m.setPosition(-900, 0); });
    const m = mobs[0], hits = [], old = s.damageMob;
    s.damageMob = function (t, dmg, face, crit, stage, knock, impact, hit) { hits.push({ t, dmg, stage }); return old.call(this, t, dmg, face, crit, stage, 0, impact, hit); }; /* hit 一定要傳：弱點看它 */
    const put = x => { m.body.enable = true; m.body.moves = false; m.setPosition(x, 416).setData({ hp: 1e6, maxhp: 1e6, home: x, dead: false, lockUntil: Infinity }); m.body.updateFromGameObject(); };
    const ready = () => {
      s.clearBoomerang?.(); s.clearAttacks(); s.clearClassActions(); s.cast = null; s.comboRestUntil = 0; s.atkPoseUntil = 0; s.comboStage = -1; s.lastAtk = -1e9;
      s.magicReadyAt = 0; s.mana = 100; s.empower = null; s.riposteUntil = 0; s.wardUntil = 0;
      s.hero.setPosition(1000, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1; run(60); hits.length = 0;
    };
    window.tv = { s, step, run, m, hits, put, ready };
  });
  return page;
}

const pure = expr => {
  const ctx = vm.createContext({ Math });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/hero/level.js'), 'utf8') + '\n;globalThis.out=(' + expr + ')', ctx);
  return JSON.parse(JSON.stringify(ctx.out));
};

test('v97 存檔欄位：舊存檔沒有就不帶，亂寫的丟掉', () => {
  assert.deepEqual(pure('validHero({lv:7,xp:1})'), { lv: 7, xp: 1 });
  assert.deepEqual(pure('validHero({lv:7,xp:1,picks:{5:"a",10:"c",15:"b",7:"a"},spent:"yes"})'), { lv: 7, xp: 1, picks: { 5: 'a', 15: 'b' } });
  assert.deepEqual(pure('validHero({lv:7,xp:1,picks:{},spent:true})'), { lv: 7, xp: 1, spent: true });
  assert.deepEqual(pure('validHero(validHero({lv:20,picks:{20:"b"}}))'), { lv: 20, xp: 0, picks: { 20: 'b' } });
});

test('v97 二選一：到級才能選、第一次隨時、改選只能在月光泉', { timeout: 60000 }, async t => {
  const page = await open(t, 'builder', 4);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {};
    out.early = Talents.choose(5, 'a');
    S.hero.lv = 5; out.pending = Talents.pending(); out.notice = !!Talents.notice(5);
    out.first = Talents.choose(5, 'a'); out.again = Talents.choose(5, 'b'); out.locked = Talents.picks()[5];
    const q = s.quest; s.quest = { id: 'rest' }; out.spring = Talents.choose(5, 'b'); s.quest = q;
    out.after = [S.hero.picks, Talents.pending(), Talents.has('wide'), Talents.has('heavy'), Talents.notice(5)];
    return out;
  });
  assert.deepEqual(r, { early: false, pending: [5], notice: true, first: true, again: false, locked: 'a', spring: true, after: [{ 5: 'b' }, [], true, false, ''] });
});

test('v97 沉重、接招、崩天和裝備攻擊加成同一池相加；護盾上限不變大', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, m, hits, put, ready, run } = tv;
    S.loot.own = ['o1']; S.loot.wear.outfit = 'o1'; s.applyGear();
    const st = s.cfg.stats; st.crit = 0;
    const third = (picks, arm) => { S.hero.picks = picks; ready(); put(s.hero.x + 85); if (arm) Talents.ready(s); s.comboStage = 1; s.startComboStage(2, 1); run(50); return hits[0]?.dmg; };
    const first = (picks, arm) => { S.hero.picks = picks; ready(); put(s.hero.x + 85); if (arm) Talents.ready(s); s.startComboStage(0, 1); run(40); return [hits[0]?.dmg, s.riposteUntil]; };
    const out = { third: [third({}), third({ 5: 'a' })], first: [first({})[0], ...first({ 10: 'a' }, true)], heavyFirst: first({ 5: 'a' })[0] };
    S.hero.picks = { 5: 'a', 10: 'a', 20: 'a' };
    const G = s.gear;
    out.pool = [G.atk, +(G.atk + Talents.atk(s, { stage: 2 })).toFixed(2), +(G.atk + Talents.atk(s, { stage: 2, riposte: true })).toFixed(2), +(G.atk + Talents.atk(s, { stage: 2, spell: true, riposte: true })).toFixed(2), +(G.atk + Talents.atk(s, { stage: 0 })).toFixed(2)];
    /* 護盾上限只看裝備 */
    const h = { stage: 2, spell: true, dmgMul: 1, knock: 0, hitSet: new Set(), face: 1 };
    ready(); put(s.hero.x + 80); s.hitAttackTargets(h, () => false); out.shield = s.gearShield;
    return out;
  });
  assert.ok(Math.abs(r.third[1] / r.third[0] - 1.43 / 1.18) < .02, JSON.stringify(r));
  assert.ok(Math.abs(r.first[1] / r.first[0] - 1.68 / 1.18) < .05, JSON.stringify(r));
  assert.equal(r.first[2], 0, '接招只用一次 ' + JSON.stringify(r));
  assert.equal(r.heavyFirst, r.first[0], '沉重只加第三下');
  assert.deepEqual(r.pool, [1.18, 1.43, 1.93, 1.43, 1.18]);
  assert.equal(r.shield, 1);
});

test('v97 開闊：第三下範圍大兩成，其他段、人物大小不變', { timeout: 90000 }, async t => {
  const pages = await Promise.all(JOBS.map(job => open(t, job)));
  for (const [i, job] of JOBS.entries()) {
    const r = await pages[i].evaluate(() => {
      const { s } = tv, snap = () => { const st = s.weapon().stages; return { front: st[2].ring?.front, ry: st[2].ring?.ry, reach: st[2].reach, blast: st[2].blast, others: JSON.stringify(st.slice(0, 2)), scale: [s.hero.scaleX, s.hero.scaleY] }; };
      S.hero.picks = {}; const a = snap(); S.hero.picks = { 5: 'b' }; return { a, b: snap() };
    });
    const key = { builder: 'front', mechanic: 'reach', appraiser: 'blast' }[job], m = job + JSON.stringify(r);
    assert.ok(Math.abs(r.b[key] / r.a[key] - 1.2) < .01, m);
    assert.equal(r.a.others, r.b.others, m);
    assert.deepEqual(r.a.scale, r.b.scale, m);
  }
});

test('v97 護身、餘韻、斬獲：受傷少、耗魔少、擊倒回血回魔', { timeout: 60000 }, async t => {
  const page = await open(t, 'mechanic');
  const r = await page.evaluate(() => {
    const { s, run, ready } = tv, out = {};
    const hurt = () => { s.hp = s.maxhp; s.invulnUntil = 0; s.hurtHero(100, s.hero.x + 60); return s.maxhp - s.hp; };
    S.hero.picks = {}; ready(); out.cost = [s.spellCost()]; out.plain = hurt(); run(60);
    S.hero.picks = { 10: 'b', 20: 'b', 15: 'b' }; ready(); out.cost.push(s.spellCost()); out.idle = hurt(); run(60); ready();
    s.wardUntil = s.time.now + 1000; out.ward = hurt(); run(120);
    ready(); s.startDash(1); run(1); out.dashing = !!s.dash; run(90); out.armed = s.wardUntil > s.time.now - 1500;
    ready(); s.hp = 10; s.mana = 0; const m = tv.m; m.setData({ pre: 'sk', elite: false }); s.killReward(m); out.reap = [s.hp - 10, Math.round(s.mana)];
    return out;
  });
  assert.deepEqual(r.cost, [40, 28]);
  assert.equal(r.idle, r.plain);
  assert.ok(Math.abs(r.ward / r.plain - .65) < .03, JSON.stringify(r));
  assert.ok(r.dashing && r.armed, JSON.stringify(r));
  assert.ok(r.reap[0] >= 7 && r.reap[1] >= 8, JSON.stringify(r));
});

test('v97 不倒：先用它、下一次才輪到鳳凰羽；泉水和存檔燈恢復', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, run, ready } = tv, out = {};
    S.loot.own = ['c-phoenix']; S.loot.wear.charm = 'c-phoenix'; s.applyGear(); S.hero.picks = { 15: 'a' };
    const lethal = () => { ready(); s.hp = 5; s.invulnUntil = 0; s.hurtHero(9999, s.hero.x + 60); return [s.dead, s.hp, !!S.hero.spent, !!s.phoenixUsed]; };
    out.first = lethal();
    out.invuln = s.invulnUntil > s.time.now + 1000;
    run(90); out.second = lethal();
    Talents.refill(); out.refilled = !('spent' in S.hero); run(200); out.third = lethal();
    const lamp = { s, x: s.hero.x, base: s.hero.body.bottom, lastX: s.hero.x, inside: false, lit: false, shine() {}, touch() { out.saved = !S.hero.spent; } };
    SaveLampPost.prototype.update.call(lamp, s.time.now); out.lamp = !S.hero.spent;
    Teacher.trial = () => true; S.trialHeroLv = 20; S.trialPicks = { 15: 'a' }; run(200); ready(); s.hp = 5; s.invulnUntil = 0; s.hurtHero(9999, s.hero.x + 60); out.trial = [s.dead, s.hp, !!S.hero.spent];
    return out;
  });
  assert.deepEqual(r.first, [false, 1, true, false]);
  assert.ok(r.invuln);
  assert.equal(r.second[0], false); assert.equal(r.second[3], true);
  assert.ok(r.refilled); assert.deepEqual(r.third.slice(0, 3), [false, 1, true]);
  assert.ok(r.lamp); assert.ok(r.saved, '存下來的要是恢復後的'); assert.deepEqual(r.trial, [false, 1, false], '試用等級不弄髒真正的存檔');
});

for (const job of JOBS)
  test('v97 滿級選齊、淬鍊到頂，大絕仍勝過同時間的普攻：' + job, { timeout: 180000 }, async t => {
    const page = await open(t, job);
    const r = await page.evaluate(() => {
      const { s, step, m, put, ready, run } = tv, job = S.job, dist = job === 'appraiser' ? 210 : 80;
      S.loot.own = GEAR.map(g => g.id);
      /* kind：三類弱點各量一種；會飛的用跳擊打（弱點），其餘站著連打 */
      const measure = (low, kind = 'skeleton') => {
        const jump = kind === 'imp';
        const target = () => { ready(); s.hp = low ? s.maxhp * .3 : s.maxhp; s.invulnUntil = 1e15; put(s.hero.x + dist); m.setData('kind', kind); if (jump) { m.setPosition(m.x, GROUND_Y - 118); m.body.updateFromGameObject(); } };
        target(); s.startMagic(1); const from = s.time.now; let spent = 0; step();
        while (s.time.now - from < 3000) { if (!spent && !s.cast && s.time.now >= s.atkPoseUntil && s.time.now >= (s.lockUntil || 0)) spent = s.time.now - from; step(); }
        const ult = 1e6 - m.getData('hp');
        target(); const start = s.time.now; if (Talents.has('riposte')) s.riposteUntil = start + 1500;
        while (s.time.now - start < spent + 400) { if (s.time.now - start < spent) { if (jump && s.hero.body.blocked.down) BattleInput.jump = BattleInput.jumpTap = true; else s.attack(1); } step(); }
        BattleInput.jump = false;
        return +(ult / (1e6 - m.getData('hp'))).toFixed(2);
      };
      const rows = [];
      /* 基本裝備、偏普攻的整套（喘息最短）、各職業普攻最猛的幾把武器；四組強化取對大絕最不利的兩組 */
      for (const [w, o, b, c, a] of [[0, 'o0', 'b0'], [0, 'o4', 'b-star', 'c-rage', 'a-wind'], [3, 'o4', 'b-star', 'c-fire', 'a-forge'], [4, 'o0', 'b0'], [6, 'o0', 'b0']])
        for (const picks of [{ 5: 'a', 10: 'a', 15: 'b', 20: 'b' }, { 5: 'a', 10: 'a', 15: 'b', 20: 'a' }]) {
          S.loot.wear.weapon[job] = 'w-' + job + '-' + w; Object.assign(S.loot.wear, { outfit: o, boots: b, charm: c || null, aura: a || null });
          S.loot.temper = Object.fromEntries([S.loot.wear.weapon[job], o, b, c, a].filter(id => id && Temper.can(gearById(id))).map(id => [id, 2]));
          S.hero.picks = picks; s.applyGear(); rows.push([w, o, picks[20], measure()]);
          if (c === 'c-rage') rows.push([w, o + '血少', picks[20], measure(true)]);
          if (picks[20] === 'b' && (w === 0 || c === 'c-fire')) for (const kind of ['imp', 'grimoire']) rows.push([w, o + kind, 'b', measure(false, kind)]);
        }
      return rows;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.every(x => x[3] > 1), JSON.stringify(r));
  });

test('v97 裝備畫面的等級分頁：亮點、按兩下選定、小螢幕放得下', { timeout: 120000 }, async t => {
  for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }, { width: 1280, height: 720 }]) {
    const page = await open(t, 'builder', 20, viewport);
    await page.evaluate(() => { phaserGame.loop.wake(); openTools('equip'); gearTabSet('level'); });
    await page.waitForFunction(() => document.querySelectorAll('.talent-opt').length === 8);
    assert.ok(await page.locator('[data-gear-tab="level"].talent-dot').count(), '還沒選要有亮點');
    /* 只看有沒有 class 不夠：樣式分層曾經把亮點蓋掉 */
    assert.deepEqual(await page.evaluate(() => ['[data-gear-tab="level"]', '[data-main-tab="equip"]'].map(q => getComputedStyle(document.querySelector(q), '::after').content)), ['""', '""'], '亮點要真的畫得出來');
    /* 暫停選單的「裝備」旁邊也要看得到（以前被遊標的樣式蓋成透明） */
    assert.deepEqual(await page.evaluate(() => { closeTools(); openMenu(); const i = document.querySelector('.ui-char-nav [data-ico="equip"] .talent-mark'), r = i.getBoundingClientRect(), c = getComputedStyle(i), top = document.elementFromPoint(r.x + 5, r.y + 5); closeMenu();
      return [c.opacity, c.visibility, r.width >= 10, !!top.closest('[data-ico="equip"]')]; }), ['1', 'visible', true, true]);
    await page.evaluate(() => { openTools('equip'); gearTabSet('level'); });
    const opt = page.locator('[data-talent="5a"]');
    await opt.scrollIntoViewIfNeeded(); await opt.click();
    await page.evaluate(() => { closeTools(); openTools('equip'); gearTabSet('level'); });
    assert.equal(await page.locator('.talent-opt.armed').count(), 0, '沒確定就離開，下次要重新按兩下');
    await opt.scrollIntoViewIfNeeded(); await opt.click();
    assert.equal(await page.evaluate(() => S.hero.picks?.[5]), undefined, '第一下只是標起來');
    await page.locator('[data-talent="5a"]').click();
    assert.equal(await page.evaluate(() => S.hero.picks?.[5]), 'a');
    assert.ok(await page.locator('[data-talent="5b"]').isDisabled(), '不在月光泉不能改');
    const box = await page.evaluate(() => {
      const pane = document.querySelector('.level-pane'), p = pane.getBoundingClientRect();
      return { over: pane.scrollWidth - pane.clientWidth, w: innerWidth, right: p.right,
        opts: [...document.querySelectorAll('.talent-opt')].map(b => { const r = b.getBoundingClientRect(); return [r.left >= p.left - 1, r.right <= p.right + 1, r.height >= 40, b.scrollWidth <= b.clientWidth + 1, b.scrollHeight <= b.clientHeight + 1]; }),
        small: Math.min(...[...document.querySelectorAll('.talent-rows :is(b,small,em,span,i),.talent-note')].map(e => parseFloat(getComputedStyle(e).fontSize))) };
    });
    const m = JSON.stringify(viewport) + JSON.stringify(box);
    assert.ok(box.over <= 1 && box.right <= box.w + 1, m);
    assert.ok(box.opts.every(o => o.every(Boolean)), m); assert.ok(box.small >= 12, '字至少 12px：' + m);
    await page.close();
  }
});
