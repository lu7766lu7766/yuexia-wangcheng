require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v78 裝備總表、掉寶機率、復活、裝備頁只顯示打到的、新裝備效果 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..');
const box = { document: {}, window: {} }; vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/hero/gear.js'), 'utf8') + ';globalThis.G={GEAR,GEAR_SLOTS,WEAPON_TUNE,LOOT,LOOT_MOBS,GUARD_THEME,LEGEND_ARM,lootTable,rollLoot,gainLoot,freshLoot,forgePool,forgeCost,gearById,gearIcon,weaponFile}', box);
const { GEAR, WEAPON_TUNE, LOOT, LOOT_MOBS, GUARD_THEME, LEGEND_ARM, lootTable, rollLoot, gainLoot, freshLoot, forgePool, forgeCost, gearById, gearIcon } = box.G;
const JOBS = ['builder', 'mechanic', 'appraiser'], GUARDS = Object.keys(GUARD_THEME);
const seeded = (seed = 11) => () => (seed = (seed * 16807) % 2147483647) / 2147483647, sum = t => t.reduce((n, e) => n + e.pct, 0);

test('v78 裝備總表：每件都有來源、代號不重複、文件與程式一致；每種怪專屬掉落合理，菁英 50%，守衛剛好 100%', () => {
  assert.equal(new Set(GEAR.map(g => g.id)).size, GEAR.length); assert.ok(GEAR.length >= 62);
  for (const g of GEAR) {
    assert.ok(g.base || g.room || g.how || g.drop, g.id);
    if (g.drop) {
      for (const [k, p] of Object.entries(g.drop)) assert.ok([...LOOT_MOBS, ...GUARDS].includes(k) && p > 0, g.id);
      if (g.drop !== LEGEND_ARM) assert.ok(Object.keys(g.drop).filter(k => LOOT_MOBS.includes(k)).length <= 1, `非傳說武器不可跨一般怪掉落：${g.id}`);
    }
    if (g.job && !g.base) assert.ok(WEAPON_TUNE[g.id], g.id);
  }
  const eliteSum = LOOT.elite.reduce((a, b) => a + b, 0);
  assert.equal(eliteSum, 50);
  for (const job of JOBS) {
    assert.equal(GEAR.filter(g => g.job === job).length, 8);
    for (const k of LOOT_MOBS) { const p = sum(lootTable(k, { job })); assert.ok(p > 10 && p < 15, `${job} ${k} ${p}`); assert.ok(Math.abs(sum(lootTable(k, { job, elite: true })) - eliteSum) < 1e-6); }
    for (const k of GUARDS) { const t = lootTable(k, { job }); assert.ok(Math.abs(sum(t) - 100) < 1e-6, k + sum(t)); assert.ok(t.every(e => e.g.rare >= 2)); }
  }
  assert.equal(execFileSync(process.execPath, [path.join(ROOT, 'tools/gear-table.cjs'), '--check']).toString().trim(), '一致');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const g of GEAR) { const files = [gearIcon(g)]; if (g.dir && g.job) files.push(`assets/${g.dir}/${g.id}.webp`); for (const f of files) { assert.ok(fs.existsSync(path.join(ROOT, f)), f); assert.ok(sw.includes(`"${f}"`), '離線清單缺 ' + f); } }
});

test('v78 實際擲出來的機率等於表上寫的；連十二隻沒掉下一隻必掉；尋寶裝備放大一般怪機率；菁英怪 50% 掉落不影響保底；守衛必掉', () => {
  const rnd = seeded(), N = 60000;
  for (const kind of LOOT_MOBS) {
    const st = freshLoot(), n = {}; for (let i = 0; i < N; i++) { st.dry = 0; const g = rollLoot(st, { kind, job: 'builder', rnd }); if (g) n[g.id] = (n[g.id] || 0) + 1; }
    const table = lootTable(kind, { job: 'builder' }); assert.deepEqual(Object.keys(n).filter(id => !table.some(e => e.g.id === id)), []);
    for (const { g, pct } of table) { const got = (n[g.id] || 0) / N * 100; assert.ok(Math.abs(got - pct) < Math.max(.12, pct * .12), `${kind} ${g.name} 表 ${pct} 實際 ${got.toFixed(2)}`); }
  }
  let dry = 0, max = 0; const st = freshLoot(); for (let i = 0; i < 20000; i++) { if (rollLoot(st, { kind: 'gargoyle', job: 'mechanic', rnd })) dry = 0; else max = Math.max(max, ++dry); } assert.equal(LOOT.pity, 12); assert.equal(max, 12); assert.equal(max, LOOT.pity);
  let a = 0, b = 0; const s2 = freshLoot(); for (let i = 0; i < N; i++) { s2.dry = 0; if (rollLoot(s2, { kind: 'imp', job: 'builder', rnd })) a++; s2.dry = 0; if (rollLoot(s2, { kind: 'imp', job: 'builder', luck: .5, rnd })) b++; } assert.ok(Math.abs(b / a - 1.5) < .06, b / a);
  for (const kind of GUARDS) for (let i = 0; i < 300; i++) assert.ok(rollLoot(st, { kind, job: 'appraiser', rnd }), kind);
  // P2：菁英 50% 整數門檻邊界（無浮點漂移）＋守衛優先於菁英
  for (const job of JOBS) for (const kind of LOOT_MOBS) {
    const es = freshLoot();
    assert.equal(rollLoot(es, { kind, job, elite: true, rnd: () => 0.5 }), null, `${job} ${kind} rnd=0.5 應不掉`);
    assert.ok(rollLoot(es, { kind, job, elite: true, rnd: () => 0.499999 }), `${job} ${kind} rnd=0.499999 應掉落`);
  }
  assert.ok(rollLoot(freshLoot(), { kind: 'pro-01', job: 'builder', elite: true, rnd: () => 0.999 }), '守衛優先於菁英必須必掉');
  const M = 6000;
  for (const kind of LOOT_MOBS) {
    const es = freshLoot(), allowed = new Set(lootTable(kind, { job: 'appraiser', elite: true }).map(e => e.g.id));
    let hits = 0, luckHits = 0;
    for (let i = 0; i < M; i++) {
      es.dry = 5;
      const g = rollLoot(es, { kind, job: 'appraiser', elite: true, rnd });
      assert.equal(es.dry, 5, `${kind} 菁英不可改變保底計數`);
      if (g) { assert.ok(allowed.has(g.id), `${kind} 菁英掉出非專屬裝備 ${g.id}`); hits++; }
      es.dry = 5;
      if (rollLoot(es, { kind, job: 'appraiser', elite: true, luck: .5, rnd })) luckHits++;
    }
    assert.ok(hits / M >= 0.46 && hits / M <= 0.54, `${kind} 菁英掉率異常：${(hits / M).toFixed(4)}`);
    assert.ok(luckHits / M >= 0.46 && luckHits / M <= 0.54, `${kind} 菁英 luck 不應放大掉率：${(luckHits / M).toFixed(4)}`);
  }
});

test('v78 收得齊：一般玩法（每輪五隻小怪一隻菁英、每十輪打一次五位守衛）在合理擊倒數內收齊自己用得到的；重複變碎片可鍛造', () => {
  for (const job of JOBS) {
    const need = g => g.drop && !g.ch && (!g.job || g.job === job), kills = []; /* 第 1 章的傳說要重打第 1 章守衛 */
    for (let run = 0; run < 12; run++) {
      const rnd = seeded(100 + run), st = freshLoot(); let k = 0, half = 0; const want = GEAR.filter(need).length;
      while (GEAR.some(g => need(g) && !st.own.includes(g.id)) && k < 6000) {
        for (const kind of [...LOOT_MOBS, 'skeleton']) { k++; const g = rollLoot(st, { kind, job, elite: rnd() < .2, rnd }); if (g) gainLoot(st, g); }
        if (k % 50 === 0) for (const kind of GUARDS.slice(0, 5)) { const g = rollLoot(st, { kind, job, rnd }); if (g) gainLoot(st, g); }
        if (!half && GEAR.filter(g => need(g) && st.own.includes(g.id)).length >= want / 2) half = k;
      }
      kills.push([half, k]);
    }
    kills.sort((x, y) => x[1] - y[1]); const mid = kills[6]; assert.ok(mid[0] < 130 && mid[1] < 900, job + JSON.stringify(kills));
  }
  const st = freshLoot(), o1 = gearById('o1'), af = gearById('a-frost'); assert.deepEqual([gainLoot(st, o1).scraps, gainLoot(st, o1).scraps, gainLoot(st, af).scraps, gainLoot(st, af).scraps, st.scraps], [0, 1, 0, 3, 4]);
  assert.ok(forgePool(st, 'outfit', 'builder').every(g => g.rare < 3 && g.id !== 'o1' && g.drop)); assert.equal(forgeCost(forgePool(st, 'outfit', 'builder')), 8);
  st.own = GEAR.filter(g => g.rare < 3).map(g => g.id); assert.deepEqual([...forgePool(st, 'outfit', 'builder')].map(g => g.id), ['o11']); assert.equal(forgeCost(forgePool(st, 'outfit', 'builder')), 15);
  st.own = GEAR.map(g => g.id); assert.equal(forgePool(st, 'aura', 'builder').length, 0);
});

async function open(t, { job = 'builder', trial = false, width = 1280, height = 720 } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width, height }, hasTouch: width < 1200 }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => { const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1)); return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 }); });
  await page.goto('http://localhost');
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob(job); pickGender('男版'); startGame(); }, job);
  await page.waitForFunction(j => battleScene?.sys.isActive() && battleScene.cfg?.jobKey === j && battleScene.hero?.body.blocked.down && battleScene.kbReady, job);
  if (trial) await trialMode.set(page, true);
  /* 武器貼圖改成換上時才抓（裝備頁會等它）：這裡直接 wearGear，所以先把本職武器載好 */
  await page.evaluate(() => Promise.all(GEAR.filter(g => g.slot === 'weapon' && g.job === S.job).map(g => battleScene.prepareWeapon(g.id))));
  await page.evaluate(() => {
    const s = battleScene; phaserGame.loop.sleep(); s.fxHitstop = () => {}; let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); }, mob = i => s.mobs.getChildren()[i];
    const wear = (...ids) => { S.loot.wear = freshLoot().wear; for (const id of ids) { if (!S.loot.own.includes(id)) S.loot.own.push(id); wearGear(id, gearById(id).slot); } s.applyGear(); s.hp = s.maxhp; s.mana = 100; s.invulnUntil = 0; };
    const ready = (m, x = 400) => { m.body.enable = true; m.setPosition(x, m.getData('baseY')); m.setData({ hp: 9999, maxhp: 9999, dead: false }); m.body.updateFromGameObject(); return m; };
    const strike = (m, extra) => { ready(m); s.hitAttackTargets({ hitSet: new Set(), face: 1, stage: 0, knock: 0, dmgMul: 1, ...extra }, x => x === m); return 9999 - m.getData('hp'); };
    window.w = { s, step, mob, wear, ready, strike };
  });
  return page;
}

test('v78 裝備頁只顯示打到的：學生一開始只有基本件、撿到才出現；鍛造做出沒有的那件；教師測試模式才全部顯示', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const out = {}, cards = () => [...document.querySelectorAll('.gear-card')].map(c => c.dataset.gear), foot = () => document.querySelector('.gear-foot').textContent; openTools('equip');
    out.start = GEAR_SLOTS.map(([k]) => { gearTabSet(k); return cards(); }); out.none = document.querySelector('.gear-detail').textContent; out.foot = foot(); out.all = $('equip').textContent.includes('雲王之冠');
    pickGear('a-crown'); out.locked = wornId('aura'); gainLoot(S.loot, gearById('a-crown')); S.loot.fresh = []; gearTabSet('aura'); out.got = [cards(), foot()]; pickGear('a-crown'); out.wear = wornId('aura');
    gearTabSet('outfit'); out.poor = document.querySelector('.gear-forge').disabled; S.loot.scraps = 9; renderEquip(); document.querySelector('.gear-forge').click(); const made = S.loot.own.at(-1); out.forge = [S.loot.scraps, gearById(made).slot, gearById(made).rare < 3, cards().includes(made), document.querySelector('.gear-forge').disabled];
    craftGear(); out.twice = S.loot.own.length; renderEquip(); out.off = cards().length; return out;
  });
  const m = JSON.stringify(r);
  assert.deepEqual(r.start, [['w-builder-0'], ['o0'], ['b0'], ['c-ask'], []], m); assert.match(r.none, /還沒有打到/); assert.match(r.foot, /已收集 0／\d+ 件/); assert.equal(r.all, false);
  assert.equal(r.locked, null); assert.deepEqual(r.got[0], ['a-crown']); assert.match(r.got[1], /已收集 1／/); assert.equal(r.wear, 'a-crown'); assert.equal(r.poor, true); assert.deepEqual(r.forge, [1, 'outfit', true, true, true], m); assert.deepEqual([r.twice, r.off], [2, 2], m);
  const tp = await open(t, { trial: true }); const n = await tp.evaluate(() => { openTools('equip'); gearTabSet('outfit'); return [document.querySelectorAll('.gear-card').length, !!document.querySelector('.gear-forge')]; });
  assert.deepEqual(n, [GEAR.filter(g => g.slot === 'outfit').length, false]);
});

for (const [width, height] of [[667, 375], [844, 390], [1024, 768], [1280, 720]]) test(`v78 ${width}×${height} 裝備再多也放得下：清單自己捲、整頁不溢出、最後一件點得到、點了不跳回頂端、圖都在`, { timeout: 90000 }, async t => {
  const page = await open(t, { width, height });
  const r = await page.evaluate(async () => {
    S.loot.own = GEAR.map(g => g.id); S.loot.scraps = 30; openTools('equip'); const out = [];
    for (const [slot] of GEAR_SLOTS) { gearTabSet(slot); await new Promise(f => requestAnimationFrame(f)); await Promise.all([...document.querySelectorAll('#equip img')].map(i => i.decode().catch(() => {}))); const e = $('equip'), box = e.querySelector('.gear-cards'); box.scrollTop = 1e4; const top = box.scrollTop, last = [...box.querySelectorAll('.gear-card')].at(-1); last.click(); /* v94 清單最後面是還沒拿到的剪影卡 */ await new Promise(f => requestAnimationFrame(f));
      const box2 = e.querySelector('.gear-cards'), b = box2.getBoundingClientRect(), l = box2.lastElementChild.getBoundingClientRect(), foot = e.querySelector('.gear-foot').getBoundingClientRect();
      out.push({ slot, over: e.scrollHeight - e.clientHeight, keep: Math.abs(box2.scrollTop - top) <= 2, seen: l.bottom <= b.bottom + 3 && l.top >= b.top - 3, foot: foot.bottom <= innerHeight, squash: [...box2.children].some(c => c.scrollHeight > c.clientHeight + 1 || c.getBoundingClientRect().height < 44), worn: wornId(slot) === [...box2.querySelectorAll('.gear-card')].at(-1).dataset.gear, rows: b.height >= l.height, broken: [...e.querySelectorAll('img')].filter(i => !i.naturalWidth).map(i => i.src),
        cut: [...e.querySelectorAll('.gear-card b,.gear-detail p,.gear-tab')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map(x => x.textContent) }); }
    return out;
  });
  for (const x of r) assert.deepEqual({ ...x, over: x.over <= 1 }, { slot: x.slot, over: true, keep: true, seen: true, foot: true, squash: false, worn: true, rows: true, broken: [], cut: [] }, JSON.stringify(x));
});

test('v78 新裝備的效果都會發生：低血加攻、跳擊、滑開、反彈、擊倒回血回魔、愛心加倍、經驗、變身省魔、鳳凰重生一張地圖一次', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step, mob, wear, ready, strike } = w, out = {}, rnd = Math.random, m = mob(0); s.hero.setPosition(300, GROUND_Y); s.syncHeroBody(); Math.random = () => .5; for (let i = 0; i < 20; i++) step();
    wear(); out.base = strike(m, {}); wear('o9'); out.full = strike(m, {}); s.hp = Math.floor(s.maxhp * .39); out.rage = strike(m, {}); wear('c-rage'); s.hp = 10; out.rage2 = strike(m, {});
    wear('b-spike'); out.ground = strike(m, {}); s.hero.body.blocked.down = s.hero.body.touching.down = false; out.air = strike(m, {}); out.airSpell = strike(m, { spell: true }); wear('o9', 'b-spike'); s.hp = 10; out.both = strike(m, {}); out.rageSpell = strike(m, { spell: true }); s.hero.body.blocked.down = true; m.body.enable = false;
    const said = (lv, ...ids) => { wear(...ids); S.hero.lv = lv; S.hero.xp = 0; let got = null; const f = s.gearText; s.gearText = v => { got = v; }; s.hp = 50; s.mana = 20; s.killReward(m); s.gearText = f; S.hero.lv = 1; S.hero.xp = 0; return got; };
    out.text = [said(1), said(1, 'o6'), said(1, 'b-slip', 'a-blood'), said(5, 'o6')];
    const hurt = (roll, dmg = 20) => { s.invulnUntil = 0; const hp = s.hp; Math.random = () => roll; s.hurtHero(dmg, 0); Math.random = () => .5; const d = hp - s.hp; for (let i = 0; i < 70; i++) step(); return d; };
    wear('o10'); out.dodge = [hurt(.1), hurt(.6)];
    wear('c-thorn'); s.hero.setPosition(300, GROUND_Y); s.syncHeroBody(); ready(m, 380); m.setData('dead', false); const far = ready(mob(2), 1200); s.invulnUntil = 0; s.hurtHero(5, 0); out.thorn = [9999 - m.getData('hp') > 10, 9999 - far.getData('hp')]; for (let i = 0; i < 70; i++) step();
    const reward = (...ids) => { wear(...ids); S.hero.xp = 0; s.hp = 50; s.mana = 20; s.killReward(m); return [s.hp - 50, s.mana - 20]; }; S.hero.lv = 1; S.hero.xp = 0; out.kill = [reward(), reward('o6'), reward('b-slip', 'a-blood'), reward('o11')];
    const xp = (...ids) => { wear(...ids); const got = []; const e = s.earnXp; s.earnXp = n => got.push(n); s.killReward(m); s.earnXp = e; return got[0]; }; out.xp = [xp(), xp('c-book')];
    const heart = (...ids) => { wear(...ids); s.hp = 40; const h = s.heartsGroup.create(s.hero.x, s.hero.y - 20, 'heart', 0); for (let i = 0; i < 5 && s.hp === 40; i++) step(); if (h.active) h.destroy(); return s.hp - 40; }; out.heart = [heart(), heart('c-heart')];
    wear(); const a = relicStats('bat'), b = relicStats('mist'); wear('c-moon'); const c = relicStats('bat'), d = relicStats('mist'); out.form = [c.entry / a.entry, c.riseDrain / a.riseDrain, d.drain / b.drain, c.speedMul === a.speedMul].map(v => typeof v === 'number' ? +v.toFixed(2) : v);
    wear('c-phoenix'); s.hp = 5; s.invulnUntil = 0; s.hurtHero(50, 0); out.phoenix = [s.dead, s.hp === Math.round(s.maxhp * .4), s.phoenixUsed]; for (let i = 0; i < 150; i++) step(); s.hp = 5; s.invulnUntil = 0; s.hurtHero(50, 0); out.down = s.dead; Math.random = rnd; return out;
  });
  const m = JSON.stringify(r), near = (a, b, e = .06) => assert.ok(Math.abs(a - b) <= e, a + ' ' + b + ' ' + m);
  near(r.full / r.base, 1); near(r.rage / r.base, 1.45); near(r.rage2 / r.base, 1.3); near(r.ground / r.base, 1); near(r.air / r.base, 1.3); near(r.airSpell / r.base, 1.3); /* v97 魔法打中弱點 ×1.3，跳擊加成不算在魔法上 */ near(r.both / r.base, 1.75); near(r.rageSpell / r.base, 1.45 * 1.3); /* v97 攻城師血少時大絕跟普攻一起加，才不會輸給普攻（Talents.ultMul） */ assert.deepEqual(r.text, [null, '+4 MP', '+9 HP', '+4 HP　+4 MP'], m);
  assert.deepEqual([r.dodge, r.thorn, r.kill, r.phoenix, r.down], [[0, 20], [true, 0], [[0, 0], [0, 4], [9, 0], [6, 0]], [false, true, true], true], m);
  near(r.xp[1] / r.xp[0], 1.2, .1); assert.equal(r.heart[1], r.heart[0] * 2, m); assert.deepEqual(r.form, [.7, .7, .7, true], m);
});

test('v78 六把新武器：回血有上限、中毒、落雷、凍慢都會發生，手上的圖換對', { timeout: 120000 }, async t => {
  const want = { 'w-builder-6': 'vamp', 'w-builder-7': 'poison', 'w-mechanic-6': 'bolt', 'w-mechanic-7': 'frost', 'w-appraiser-6': 'frost', 'w-appraiser-7': 'vamp' };
  await Promise.all(JOBS.map(async job => {
    const page = await open(t, { job });
    for (const [id, fx] of Object.entries(want).filter(([id]) => id.includes(job))) {
      const r = await page.evaluate(id => { const { s, mob, wear, ready } = w; wear(id); s.hp = 50; const list = [0, 1, 2].map(i => ready(mob(i), 400 + i * 30)); let bolts = 0; const f = s.fxBolt; s.fxBolt = function (...a) { bolts++; return f.apply(this, a); };
        const hit = stage => { const h = { hitSet: new Set(), face: 1, stage, knock: 0, dmgMul: 1 }; s.hitAttackTargets(h, x => list.includes(x)); s.hitAttackTargets(h, x => list.includes(x)); }; hit(0); const light = s.hp - 50; s.hp = 50; hit(2); s.fxBolt = f;
        const out = { fx: s.arm.fx, tex: s.heroWeapon.texture.key.includes(id), light, heavy: s.hp - 50, bolts, poison: list[0].getData('poison')?.n || 0, slow: (list[0].getData('slowUntil') || 0) > s.time.now }; for (const m of list) { m.setData({ poison: null, slowUntil: 0 }); m.body.enable = false; } return out; }, id);
      const m = id + JSON.stringify(r); assert.ok(r.fx === fx && r.tex, m); assert.deepEqual([r.light, r.heavy], fx === 'vamp' ? [2, 4] : [0, 0], m); assert.equal(r.poison > 0, fx === 'poison', m); assert.equal(r.slow, fx === 'frost', m); assert.equal(r.bolts > 0, fx === 'bolt', m);
    }
  }));
});

test('v78 怪物復活：同一張地圖 60 秒才補、不補菁英；換地圖回來全部復活', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const { s, step } = w, out = {}, live = () => s.mobs.getChildren().filter(m => !m.getData('dead')).length; S.hero.lv = 10; out.all = live(); s.hero.setPosition(200, GROUND_Y); s.syncHeroBody();
    const list = s.mobs.getChildren().slice(), kill = m => s.damageMob(m, 99999, 1, false, 0); if (!list[3].elite) { s.spawnMobs([[2450, 'gargoyle', true]]); out.all++; } const elite = s.mobs.getChildren().find(m => m.elite);
    kill(list[4]); kill(elite); out.after = live(); const run = ms => { for (let i = 0; i < ms / 50; i++) { s.invulnUntil = 1e12; step(50); } }; run(50000); out.early = live(); run(12000); out.late = live(); out.elite = !!s.mobs.getChildren().find(m => m.elite && !m.getData('dead'));
    for (const m of s.mobs.getChildren().slice()) if (!m.getData('dead')) kill(m); out.none = live(); phaserGame.loop.wake(); startBattle(); return out;
  });
  const m = JSON.stringify(r); assert.deepEqual([r.after, r.early, r.late, r.elite, r.none], [r.all - 2, r.all - 2, r.all - 1, false, 0], m);
  await page.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.kbReady); await page.evaluate(() => endBattle()); await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.kbReady);
  assert.equal(await page.evaluate(() => battleScene.mobs.getChildren().filter(m => !m.getData('dead')).length), 5);
});

test('v78 終審修正：雷光扳丟一次只落一次雷；進出門不能一直重抽菁英；關閉測試模式脫下試穿的裝備', { timeout: 120000 }, async t => {
  const page = await open(t, { job: 'mechanic' });
  await trialMode.install(page);
  const r = await page.evaluate(() => {
    const { s, step, mob, wear, ready } = w, out = {}; wear('w-mechanic-6'); const m = ready(mob(0), 420); let bolts = 0; const f = s.fxBolt; s.fxBolt = function (...a) { bolts++; return f.apply(this, a); };
    s.hero.setPosition(300, GROUND_Y); s.syncHeroBody(); s.face = 1; s.startComboStage(2, 1); let hits = 0; const hp = () => m.getData('hp'); let last = hp();
    for (let i = 0; i < 90; i++) { s.invulnUntil = 1e12; m.setVelocityX(0); m.x = 420; step(); if (hp() < last) hits++; last = hp(); } s.fxBolt = f; out.throw = [bolts, hits >= 2]; m.body.enable = false;
    S.hero.lv = 20; const rnd = Math.random; Math.random = () => 0; const elites = () => { for (const x of s.mobs.getChildren().slice()) { x.getData('shadow')?.destroy(); x.destroy(); } s.spawnCorridorMobs(); return s.mobs.getChildren().filter(x => x.elite).length; };
    eliteAgainAt = 0; out.elite = [elites(), elites()]; eliteAgainAt = performance.now() - 1; out.elite.push(elites()); Math.random = rnd; S.hero.lv = 1;
    S.loot.own.length = 0; pruneGear(); s.applyGear(); const plain = s.maxhp; window.__testTrial(true); wearGear('o11', 'outfit'); wearGear('a-crown', 'aura'); s.applyGear(); out.try = [S.loot.wear.outfit, s.maxhp > plain]; window.__testTrial(false); out.leave = [S.loot.wear.outfit, S.loot.wear.aura, s.maxhp === plain]; return out;
  });
  assert.deepEqual(r, { throw: [1, true], elite: [1, 0, 1], try: ['o11', true], leave: ['o0', null, true] }, JSON.stringify(r));
});
