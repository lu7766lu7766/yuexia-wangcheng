require('./helpers/corridor.cjs'); /* 拿長廊當練功場，見 helpers/corridor.cjs */
/* v97 淬鍊（temper.js）與強化、淬鍊在存檔／旅誌密語裡帶得走 */
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job = 'builder', viewport = { width: 1280, height: 720 }) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport, serviceWorkers: 'block' }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body.blocked.down && battleScene.kbReady && !enteringExplore);
  return page;
}

test('v97 淬鍊：好處每階加一成五、壞處不變；護盾上限與掉寶機率不動', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const m = (id, lv) => Temper.mod(gearById(id), lv);
    const weapon = Temper.tune('w-builder-3', 2), base = WEAPON_TUNE['w-builder-3'];
    return {
      o1: m('o1', 2), o4: m('o4', 1), forge: m('a-forge', 2), comp: m('a-compass', 2), slip: m('b-slip', 1),
      untouched: m('o1', 0) === gearById('o1').mod,
      cant: ['o0', 'b0', 'c-gold', 'w-builder-0'].map(id => Temper.can(gearById(id))),
      weapon: [weapon.dmg[0] > base.dmg[0], JSON.stringify(weapon.pace) === JSON.stringify(base.pace), weapon.rest, base.rest, weapon.size === base.size, weapon.cap === base.cap, String(weapon.capAdd) === String(base.capAdd), weapon.quake > base.quake, weapon.reach > base.reach],
      missing: GEAR.filter(g => Temper.can(g) && !PASS_TEMPER.includes(g.id)).map(g => g.id)
    };
  });
  assert.deepEqual(r.o1, { atk: 1.234, taken: 1.1 });
  assert.deepEqual(r.o4, { rest: .425 });
  assert.deepEqual(r.forge, { atk: 1.39, shield: 1.35 });
  assert.deepEqual(r.comp, { luck: .5, regen: 2.6 });
  assert.deepEqual(r.slip, { speed: 1.138, killHp: 5 });
  assert.ok(r.untouched);
  assert.deepEqual(r.cant, [false, false, false, false]);
  assert.deepEqual(r.weapon, [true, true, 580, 580, true, true, true, true, true], JSON.stringify(r.weapon)); /* 又重又慢是壞處：節奏與喘息不變 */
  assert.deepEqual(r.missing, [], '新裝備要補進 pass.js 的 PASS_TEMPER（只能往後接）');
});

test('v97 花碎片淬鍊：序章最多 +1，打贏第 1 章守衛後 +2；第 1 章的怪碎片加倍', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const s = battleScene, out = {};
    S.loot.own = ['o1']; S.loot.wear.outfit = 'o1'; S.loot.scraps = 7; s.applyGear();
    out.poor = Temper.upgrade('o1');
    S.loot.scraps = 40; out.first = [Temper.upgrade('o1'), S.loot.scraps, S.loot.temper.o1, +s.gear.atk.toFixed(3)];
    out.capped = [Temper.cap(), Temper.upgrade('o1'), Temper.button(gearById('o1')).includes('第 1 章守衛打贏後可再淬鍊')];
    S.castle = S.castle || { v: 1, zones: {} };
    (S.castle.zones['ch1-stack'] || (S.castle.zones['ch1-stack'] = { solved: [], keys: [], chests: [], short: [], seen: [] })).solved.push('stack-guard');
    out.second = [Temper.cap(), Temper.upgrade('o1'), S.loot.scraps, S.loot.temper.o1, Temper.upgrade('o1'), Temper.badge('o1')];
    out.notOwned = Temper.upgrade('o2');
    const q = s.quest, dup = () => { const before = S.loot.scraps; gainLoot(S.loot, gearById('o1')); return (S.loot.scraps - before) / LOOT.scrap[gearById('o1').rare]; };
    s.quest = { key: 'hall-2' }; const pro = dup(); s.quest = { key: 'stack-2' }; const ch1 = dup(); s.quest = q;
    out.scraps = [pro, ch1];
    out.valid = validLoot({ ...S.loot, temper: { o1: 2, o2: 3, nope: 1, 'w-builder-3': 1 } }).temper;
    out.none = 'temper' in validLoot({ ...S.loot, temper: { o2: 0 } });
    return out;
  });
  assert.equal(r.poor, false);
  assert.deepEqual(r.first, [true, 32, 1, 1.207]);
  assert.deepEqual(r.capped, [1, false, true]);
  assert.deepEqual(r.second.slice(0, 5), [2, true, 12, 2, false]);
  assert.match(r.second[5], /\+2/);
  assert.equal(r.notOwned, false);
  assert.deepEqual(r.scraps, [1, 2]);
  assert.deepEqual(r.valid, { o1: 2, 'w-builder-3': 1 });
  assert.equal(r.none, false);
});

test('v97 旅誌密語帶得走強化與淬鍊；沒用到的密語跟以前一樣長', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const make = (hero, temper, extra = {}) => {
      const c = blankClass(); c.hero = hero; c.loot.own = ['o1', 'a-ossuary']; Object.assign(c.loot, extra); if (temper) c.loot.temper = temper;
      return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } };
    };
    const back = code => { const p = decodePass(code); return { job: p.job, gender: p.gender, tutorialDone: p.tutorialDone, cls: '112', classes: { 112: p.c } }; };
    const len = code => code.replace(/-/g, '').length;
    const out = {};
    const plain = make({ lv: 20, xp: 0 }), base = encodePass(plain).code;
    out.plain = [len(base), len(encodePass(make({ lv: 20, xp: 0, picks: {} }, {})).code), back(base).classes[112].hero.picks, back(base).classes[112].loot.temper];
    const cases = [
      [{ lv: 20, xp: 0, picks: { 5: 'a' } }, null],
      [{ lv: 20, xp: 0, picks: { 5: 'b', 10: 'a', 15: 'b', 20: 'a' } }, { o1: 2 }],
      [{ lv: 9, xp: 3 }, { 'a-ossuary': 1 }],
      [{ lv: 20, xp: 0, picks: { 20: 'b' } }, Object.fromEntries(PASS_TEMPER.map((id, i) => [id, i % 2 + 1]))]
    ];
    out.cases = cases.map(([hero, temper]) => {
      const s = make(hero, temper), { code, report } = encodePass(s), got = back(code).classes[112];
      return [report.length, JSON.stringify(got.hero.picks) === JSON.stringify(hero.picks), JSON.stringify(Object.entries(got.loot.temper || {}).sort()) === JSON.stringify(Object.entries(temper || {}).sort()), encodePass(back(code)).code === code, len(code) - len(base)];
    });
    /* 成長區塊要跟大地圖的區域區塊、裝備區塊一起放得下 */
    const full = make({ lv: 20, xp: 0, picks: { 5: 'a', 20: 'b' } }, { o1: 1 });
    const c = full.classes[112]; c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: null, echoes: [], rewards: [], zones: {} };
    for (const z of PASS_ZONES.slice(1, 4)) c.castle.zones[z.id] = { here: '', safe: '', solved: z.flags.slice(0, 3), keys: [], chests: [], short: [], seen: z.main.slice(0, 2), log: {} };
    const code = encodePass(full).code, got = back(code).classes[112];
    out.full = [JSON.stringify(got.hero.picks), JSON.stringify(got.loot.temper), PASS_ZONES.slice(1, 4).every(z => got.castle.zones[z.id].seen.length > 0), encodePass(back(code)).code === code];
    return out;
  });
  assert.equal(r.plain[0], r.plain[1]);
  assert.deepEqual(r.plain.slice(2), [undefined, undefined]);
  for (const c of r.cases) assert.deepEqual(c.slice(0, 4), [0, true, true, true], JSON.stringify(r.cases));
  assert.ok(r.cases.every(c => c[4] > 0));
  assert.deepEqual(r.full, ['{"5":"a","20":"b"}', '{"o1":1}', true, true]);
});

test('v97 裝備畫面：淬鍊鈕與角標，小螢幕放得下', { timeout: 120000 }, async t => {
  for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
    const page = await open(t, 'builder', viewport);
    await page.evaluate(() => { S.loot.own = ['o1', 'o3', 'o4']; S.loot.wear.outfit = 'o1'; S.loot.scraps = 30; battleScene.applyGear(); phaserGame.loop.wake(); openTools('equip'); gearTabSet('outfit'); });
    await page.locator('.temper-btn').waitFor();
    await page.locator('.temper-btn').click();
    await page.waitForFunction(() => S.loot.temper?.o1 === 1);
    assert.equal(await page.locator('[data-gear="o1"] .temper-plus').textContent(), '+1');
    assert.match(await page.locator('.temper-btn').textContent(), /第 1 章守衛打贏後可再淬鍊/);
    assert.match(await page.locator('.temper-note').first().textContent(), /淬鍊 \+1：攻擊 \+20\.7%/, '說明要寫實際數字');
    assert.ok(await page.locator('.temper-note').first().isVisible());
    const box = await page.evaluate(() => {
      const d = document.querySelector('.gear-detail').getBoundingClientRect(), b = document.querySelector('.temper-btn').getBoundingClientRect();
      return { w: innerWidth, inside: b.left >= d.left - 1 && b.right <= d.right + 1 && b.bottom <= d.bottom + 1, right: d.right };
    });
    assert.ok(box.inside && box.right <= box.w + 1, JSON.stringify(viewport) + JSON.stringify(box));
    await page.close();
  }
});
