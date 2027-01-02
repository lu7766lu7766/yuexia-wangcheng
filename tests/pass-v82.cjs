/* v82 旅誌密語：往返一致、抄錯與相依錯誤擋下、匯入成新的一局且不動手動紀錄、網址帶入、QR 可解碼 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const trialMode = require('./lib/trial-mode.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄', ROOT);
const BASE = 'http://localhost/';

async function open(t, { w = 844, h = 390, url = BASE } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.asked = []; page.answer = true;
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => { page.asked.push(d.message()); return page.answer ? d.accept() : d.dismiss(); });
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort();
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
    return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 });
  });
  await page.goto(url); await page.waitForFunction(() => preloadState.done);
  return page;
}
/* v84 大地圖開著沒有信使長廊：開遊戲、讀回進度都落在主幹底層大廳；關著才是長廊 */
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && (CASTLE.on ? battleScene.quest?.key === 'trunk-hall' : battleScene.mode === 'explore') && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });

/* 在頁面裡做一份隨機但合理的進度（seed 固定，失敗可重現） */
const HELPERS = () => {
  window.makeState = seed => {
    let a = seed * 2654435761 >>> 0;
    const rnd = () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const int = n => Math.floor(rnd() * n), some = list => list.filter(() => rnd() < .5), c = blankClass();
    c.lit = rnd() < .35 ? PASS_ROOMS.map(r => r[0]) : some(PASS_ROOMS.map(r => r[0]));
    if (c.lit.length === 5) { c.bossStages = some([0, 1, 2]); c.boss = 100 - c.bossStages.reduce((n, k) => n + BOSS_PHASE_DMG[k], 0); c.bossShardGranted = rnd() < .5; }
    c.equipment = some(c.lit).map(id => { const g = gearById(PASS_FIXED[PASS_ROOMS.findIndex(r => r[0] === id)]); return { slot: g.slot, name: g.name, room: id }; });
    c.jobPass = rnd() < .5;
    const lv = 1 + int(20); c.hero = { lv, xp: lv === 20 ? 0 : int(heroNeed(lv)) };
    for (const [id, props] of PASS_ROOMS) if (rnd() < .7) c.quest[id] = { talk: rnd() < .7, found: some(props), pass: rnd() < .3, lose: int(4) };
    for (const k of PASS_FORMS) c.relicLevels[k] = 1 + int(3);
    c.moonShards = int(4096); c.shardsCollected = some(PASS_SHARDS);
    c.loot.own = some(PASS_DROPS); c.loot.scraps = int(4096); c.loot.dry = int(8);
    const pick = ids => { const ok = ids.filter(id => passCanWear(id, c)); return ok[int(ok.length)]; };
    PASS_JOBS.forEach((job, i) => c.loot.wear.weapon[job] = pick(PASS_WEAPONS[i]));
    for (const [slot, , ids] of PASS_WEAR) c.loot.wear[slot] = pick(ids);
    for (const [id, , pages] of PASS_ROOMS) c.study[id].first = Array.from({ length: pages }, () => [null, true, false][int(3)]);
    c.hallChest = rnd() < .5;
    return { job: PASS_JOBS[int(3)], gender: rnd() < .5 ? '男版' : '女版', cls: '112', tutorialDone: rnd() < .5, classes: { 112: c } };
  };
  /* 只比密語該帶走的欄位 */
  window.essence = (s, c = s.classes[s.cls]) => ({
    who: [s.job, s.gender, !!s.tutorialDone], lit: [...c.lit].sort(), stages: c.bossStages, shard: !!c.bossShardGranted,
    fixed: c.equipment.map(e => e.room).sort(), jobPass: !!c.jobPass, hero: [c.hero.lv, c.hero.xp],
    quest: PASS_ROOMS.map(([id, props]) => { const q = c.quest[id] || {}; return [!!q.talk, props.filter(p => q.found?.includes(p)), !!q.pass, q.lose || 0]; }),
    forms: PASS_FORMS.map(k => c.relicLevels[k]), moon: c.moonShards, shards: [...c.shardsCollected].sort(),
    own: [...c.loot.own].sort(), wear: [PASS_JOBS.map(j => c.loot.wear.weapon[j] || 'w-' + j + '-0'), PASS_WEAR.map(([slot]) => c.loot.wear[slot])],
    scraps: c.loot.scraps, dry: c.loot.dry, study: PASS_ROOMS.map(([id]) => c.study[id].first), chest: !!c.hallChest
  });
  window.restore = code => { const p = decodePass(code); return { job: p.job, gender: p.gender, tutorialDone: p.tutorialDone, cls: '112', classes: { 112: p.c } }; };
  /* 直接改位元再補上正確的檢查碼，用來做「檢查碼對但內容不合理」的密語 */
  window.tamper = (code, at, width, value) => {
    let bits = [...code.replace(/-/g, '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, PASS_DATA_BITS);
    bits = bits.slice(0, at) + passBits(value, width) + bits.slice(at + width);
    return passText(bits + passBits(passCrc(bits), 16));
  };
  window.fails = code => { try { decodePass(code); return ''; } catch (e) { return e.message; } };
};
const boot = async (t, opt) => { const page = await open(t, opt); await page.evaluate(HELPERS); return page; };

test('v82 密語 45 字；400 組隨機與邊界往返一致', { timeout: 90000 }, async t => {
  const page = await boot(t);
  const bad = await page.evaluate(() => {
    const out = [], states = Array.from({ length: 400 }, (_, i) => makeState(i + 1));
    const blank = { job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } };
    const full = makeState(9), c = full.classes[112];
    Object.assign(c, { lit: PASS_ROOMS.map(r => r[0]), bossStages: [0, 1, 2], boss: 0, bossShardGranted: true, jobPass: true, hero: { lv: 20, xp: 0 }, moonShards: 4095, shardsCollected: [...PASS_SHARDS], hallChest: true });
    c.equipment = PASS_ROOMS.map(([id], i) => ({ slot: gearById(PASS_FIXED[i]).slot, name: gearById(PASS_FIXED[i]).name, room: id }));
    for (const [id, props] of PASS_ROOMS) { c.quest[id] = { talk: true, found: [...props], pass: true, lose: 3 }; c.study[id].first.fill(false); }
    Object.assign(c.loot, { own: [...PASS_DROPS], scraps: 4095, dry: 7, wear: { weapon: { builder: 'w-builder-7', mechanic: 'w-mechanic-7', appraiser: 'w-appraiser-7' }, outfit: 'o11', boots: 'b-star', charm: 'c-phoenix', aura: 'a-compass' } });
    states.push(blank, full);
    states.forEach((s, i) => {
      const { code, report } = encodePass(s), back = restore(code);
      if (!/^([0-9A-HJKMNP-TV-Z]{5}-){8}[0-9A-HJKMNP-TV-Z]{5}$/.test(code) || report.length) out.push([i, code, report]);
      else if (JSON.stringify(essence(s)) !== JSON.stringify(essence(back))) out.push([i, essence(s), essence(back)]);
      else if (encodePass(back).code !== code) out.push([i, '再編一次不同']);
    });
    return out.slice(0, 3);
  });
  assert.deepEqual(bad, []);
});

test('v82 抄寫容錯、錯一字、版本、範圍與相依錯誤', { timeout: 60000 }, async t => {
  const page = await boot(t);
  const r = await page.evaluate(() => {
    const s = makeState(7), { code } = encodePass(s), flat = code.replace(/-/g, '');
    const loose = ' ' + code.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace(/-/g, ' - ') + '\n';
    const loose2 = code.replace(/1/g, 'I').replace(/0/g, 'O');
    let missed = 0;
    for (let i = 0; i < 45; i++) for (const ch of PASS_ALPHABET) if (ch !== flat[i] && !fails(flat.slice(0, i) + ch + flat.slice(i + 1))) missed++;
    const base = { job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } }, b = encodePass(base).code;
    const highState = { job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } }; highState.classes[112].loot.dry = 12;
    const highBits = [...encodePass(highState).code.replace(/-/g, '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, -16);
    const tamperFull = (raw, at, width, value) => { const next = raw.slice(0, at) + passBits(value, width) + raw.slice(at + width); return passText(next + passBits(passCrc(next), 16)); };
    /* 位元位置：版本0 職業4 性別6 練習7 轉職8 點亮9 階段14 碎片獎17 固定裝18 經驗23 …穿戴武器145 衣154 …保留 */
    return {
      same: [loose, loose2].map(x => JSON.stringify(decodePass(x).c) === JSON.stringify(decodePass(code).c)), missed,
      short: fails(flat.slice(1)), junk: fails('U'.repeat(45)), old: fails(tamper(b, 0, 4, 0)), next: fails(tamper(b, 0, 4, 2)),
      job: fails(tamper(b, 4, 2, 3)), stage: fails(tamper(b, 14, 1, 1)), shard: fails(tamper(b, 17, 1, 1)), fixed: fails(tamper(b, 18, 1, 1)),
      xp: fails(tamper(b, 23, 12, 3041)), weapon: fails(tamper(b, 145, 3, 3)), outfit: fails(tamper(b, 154, 4, 1)), outfitOut: fails(tamper(b, 154, 4, 13)),
      dry13: fails(tamperFull(highBits, 181, 3, 5)), dry15: fails(tamperFull(highBits, 181, 3, 7)), emptyGear: fails(tamperFull(highBits, PASS_V3_BITS + PASS_DRY_HI_AT, 1, 0)),
      study: fails(tamper(b, 185, 1, 1)), city: fails(tamper(tamper(b, 0, 4, 1), 198, 4, 1)), spare: fails(tamper(b, 203, 6, 1))
    };
  });
  assert.deepEqual(r.same, [true, true]); assert.equal(r.missed, 0, '任何一字抄錯都要擋下');
  assert.match(r.short, /字數不對/); assert.match(r.junk, /認不得的字/); assert.match(r.old, /版本/); assert.match(r.next, /版本/);
  for (const k of ['job', 'stage', 'shard', 'fixed', 'xp', 'weapon', 'outfit', 'outfitOut', 'dry13', 'dry15', 'emptyGear', 'study', 'city', 'spare']) assert.match(r[k], /矛盾/, k);
});

test('T-13 保底計數 0～12 密語往返（45／52／60／72 字）、舊密語相容與匯入後第 13 隻必掉', { timeout: 60000 }, async t => {
  const page = await boot(t);
  const r = await page.evaluate(() => {
    const scenarios = [
      ['v1', dry => { const c = blankClass(); c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, 45],
      ['v1-lit', dry => { const c = blankClass(); c.lit = ['pro-01']; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, 45],
      ['v2', dry => { const c = blankClass(); c.quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge'] }) }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, 52],
      ['v3', dry => { const c = blankClass(); c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: null, echoes: [], rewards: ['pro:50'], zones: {} }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, 60],
      ['v4-gear', dry => { const c = blankClass(); c.loot.own = ['o13']; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, 72],
    ];
    const failures = [], lengths = {};
    for (const [name, make, baseLen] of scenarios) {
      lengths[name] = [];
      for (let dry = 0; dry <= 12; dry++) {
        const s = make(dry), { code, report } = encodePass(s), flat = code.replace(/-/g, ''), p = decodePass(code);
        lengths[name].push(flat.length);
        const wantLen = name === 'v4-gear' || dry >= 8 ? 72 : baseLen;
        if (report.length || flat.length !== wantLen || p.c.loot.dry !== dry) failures.push({ name, dry, len: flat.length, wantLen, gotDry: p.c.loot.dry, report });
        const again = encodePass(restore(code)).code;
        if (again !== code) failures.push({ name, dry, againDiff: true });
      }
    }
    // T-13 R2 P1 回歸：舊存檔（castle=null）因 dry>=8 升版為 v4 時，pro-01 進度欄位必須與 dry=7 完全一致，且再編碼冪等
    const normCity = w => w ? Object.fromEntries(['solved', 'keys', 'chests', 'short', 'seen'].map(k => [k, [...new Set(w[k] || [])].sort()])) : { solved: [], keys: [], chests: [], short: [], seen: [] };
    const legacyCases = [
      ['lit-no-world', dry => { const c = blankClass(); c.lit = ['pro-01']; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, { solved: [], keys: [], chests: [], short: [], seen: [...PASS_CITY_MAIN].sort() }],
      ['bridge-unlit', dry => { const c = blankClass(); c.quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge'] }) }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, { solved: ['bridge'], keys: [], chests: [], short: [], seen: ['bridge', 'court'] }],
      ['bridge-lit', dry => { const c = blankClass(); c.lit = ['pro-01']; c.quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge'] }) }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, { solved: ['bridge'], keys: [], chests: [], short: [], seen: [...PASS_CITY_MAIN].sort() }],
      ['lit-empty-world', dry => { const c = blankClass(); c.lit = ['pro-01']; c.quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({}) }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, { solved: [], keys: [], chests: [], short: [], seen: [...PASS_CITY_MAIN].sort() }],
      ['mixed-unlit', dry => { const c = blankClass(); c.quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge', 'tower1', 'water2-fight'], keys: ['moon'], chests: ['court-chest'] }) }; c.loot.dry = dry; return { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }; }, { solved: ['bridge', 'tower1', 'water2-fight'].sort(), keys: ['moon'], chests: ['court-chest'], short: ['tower'], seen: ['bridge', 'court', 'tower1'] }],
    ];
    const legacyFailures = [];
    for (const [name, make, expected] of legacyCases) {
      const snaps = {};
      for (const dry of [7, 8, 12]) {
        const s = make(dry), { code, report } = encodePass(s), p = decodePass(code);
        const cz = p.c.castle?.zones?.['pro-01'], qw = p.c.quest['pro-01']?.world;
        const city = normCity(cz || qw);
        const again = encodePass(restore(code)).code;
        snaps[dry] = city;
        if (report.length || p.c.loot.dry !== dry || again !== code) legacyFailures.push({ name, dry, report, gotDry: p.c.loot.dry, againDiff: again !== code });
        if (JSON.stringify(city) !== JSON.stringify(expected)) legacyFailures.push({ name, dry, expected, city });
        if (dry >= 8 && (!cz || !qw || JSON.stringify(normCity(cz)) !== JSON.stringify(normCity(qw)))) legacyFailures.push({ name, dry, cz: normCity(cz), qw: normCity(qw) });
      }
      if (JSON.stringify(snaps[7]) !== JSON.stringify(snaps[8]) || JSON.stringify(snaps[7]) !== JSON.stringify(snaps[12])) legacyFailures.push({ name, mismatch: snaps });
    }
    // 匯入 dry=12 下一隻必掉並歸零；dry=11 先沒掉再下一隻必掉
    const s12 = scenarios[0][1](12), d12 = decodePass(encodePass(s12).code).c.loot;
    const hit13 = !!rollLoot(d12, { kind: 'skeleton', job: 'builder', rnd: () => 0.999 });
    const after13 = d12.dry;
    const s11 = scenarios[0][1](11), d11 = decodePass(encodePass(s11).code).c.loot;
    const miss12 = rollLoot(d11, { kind: 'skeleton', job: 'builder', rnd: () => 0.999 });
    const dryMid = d11.dry;
    const hitAfter11 = !!rollLoot(d11, { kind: 'skeleton', job: 'builder', rnd: () => 0.999 });
    const afterReset = d11.dry;
    // dry=15 安全夾限為 12；bit 181..183=6（14）也拒絕
    const s15 = scenarios[0][1](15), p15 = decodePass(encodePass(s15).code);
    const bits12 = [...encodePass(s12).code.replace(/-/g, '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, -16);
    const bad14 = fails(passText((bits12.slice(0, 181) + passBits(6, 3) + bits12.slice(184)) + passBits(passCrc(bits12.slice(0, 181) + passBits(6, 3) + bits12.slice(184)), 16)));
    return { failures, legacyFailures, lengths, pityCheck: [hit13, after13, miss12, dryMid, hitAfter11, afterReset], clamped15: p15.c.loot.dry, bad14 };
  });
  assert.deepEqual(r.failures, []);
  assert.deepEqual(r.legacyFailures, []);
  assert.deepEqual(r.pityCheck, [true, 0, null, 12, true, 0]);
  assert.equal(r.clamped15, 12);
  assert.match(r.bad14, /矛盾/);
});

test('v82 固定編號表涵蓋全部裝備；超過上限要說明；測試模式的裝備與舊存檔缺欄位', { timeout: 60000 }, async t => {
  const page = await boot(t);
  await trialMode.install(page);
  const r = await page.evaluate(() => {
    const listed = new Set([...PASS_DROPS, ...PASS_EXTRA, ...PASS_FIXED, ...PASS_WEAR.flatMap(w => w[2]), ...PASS_WEAPONS.flat()]);
    const missing = GEAR.filter(g => !listed.has(g.id) || g.drop && !PASS_DROPS.includes(g.id) && !PASS_EXTRA.includes(g.id) || g.room && PASS_FIXED[PASS_ROOMS.findIndex(x => x[0] === g.room)] !== g.id
      || !PASS_EXTRA.includes(g.id) && !(g.slot === 'weapon' ? PASS_WEAPONS[PASS_JOBS.indexOf(g.job)].includes(g.id) : PASS_WEAR.find(w => w[0] === g.slot)[2].includes(g.id))).map(g => g.id);
    const over = makeState(3); over.classes[112].moonShards = 9000; over.classes[112].loot.scraps = 5000;
    const o = encodePass(over), p = decodePass(o.code);
    /* 老師測試模式：身上穿著沒打到的裝備 */
    window.__testTrial(true);
    const trial = { job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } };
    trial.classes[112].loot.wear = { weapon: { builder: 'w-builder-5' }, outfit: 'o11', boots: 'b-star', charm: 'c-phoenix', aura: 'a-crown' };
    const tp = decodePass(encodePass(trial).code); window.__testTrial(false);
    /* v74 寫的自動存檔沒有 study／hallChest／hero／quest */
    const oldSave = { job: 'mechanic', gender: '男版', cls: '203', classes: { 203: { lit: ['pro-01'], boss: 100, equipment: [{ slot: 'aura', name: '塔樓光環', room: 'pro-01' }] } } };
    const op = decodePass(encodePass(oldSave).code);
    return { missing, report: o.report, preview: [p.c.moonShards, p.c.loot.scraps, p.limits], trial: [tp.c.loot.own, tp.c.loot.wear], old: [op.job, op.c.lit, op.c.equipment.length, op.c.study['pro-02'].first, op.c.hero] };
  });
  assert.deepEqual(r.missing, []);
  assert.equal(r.report.length, 2); assert.deepEqual(r.preview, [4095, 4095, ['月光碎片', '鍛造碎片']]);
  assert.deepEqual(r.trial, [[], { weapon: { builder: 'w-builder-0', mechanic: 'w-mechanic-0', appraiser: 'w-appraiser-0' }, outfit: 'o0', boots: 'b0', charm: null, aura: null }]);
  assert.deepEqual(r.old, ['mechanic', ['pro-01'], 1, [null, null], { lv: 1, xp: 0 }]);
});

/* 做一段進度、拿到密語 */
async function sourceCode(t) {
  const page = await boot(t);
  return page.evaluate(() => {
    const s = makeState(11); s.job = 'appraiser'; s.gender = '男版'; s.tutorialDone = true;
    const c = s.classes[112]; c.lit = ['pro-01', 'pro-02']; c.bossStages = []; c.boss = 100; c.bossShardGranted = false; c.hero = { lv: 6, xp: 3 };
    c.equipment = [{ slot: 'aura', name: '塔樓光環', room: 'pro-01' }]; c.loot.own = ['o1', 'w-appraiser-4']; c.loot.wear = { weapon: { appraiser: 'w-appraiser-4' }, outfit: 'o1', boots: 'b0', charm: null, aura: 'a-tower' };
    return encodePass(s).code;
  });
}

test('v82 沒有本機存檔也能翻開旅誌輸入密語，匯入成新的一局', { timeout: 90000 }, async t => {
  const code = await sourceCode(t), page = await open(t);
  assert.equal(await page.locator('#btnLoad').isEnabled(), true);
  await page.click('#btnLoad');
  assert.equal(await page.locator('#passReveal').isVisible(), false, '沒有進度可以顯示');
  await page.fill('#passInput', code.slice(0, -1) + (code.at(-1) === '0' ? '2' : '0')); await page.press('#passInput', 'Enter');
  assert.match(await page.textContent('#passStatus'), /檢查未通過/); assert.equal(await page.locator('#passPreview').isVisible(), false);
  await page.fill('#passInput', code.toLowerCase().replace(/-/g, ' ')); await page.press('#passInput', 'Enter');
  assert.equal(await page.textContent('#passSummary'), '鑑定師（男版）・Lv 6・點亮 2／5 間・裝備 3 件');
  await page.click('#passConfirm'); await ready(page);
  assert.deepEqual(page.asked, [], '沒有東西會被蓋掉就不問');
  assert.deepEqual(await page.evaluate(() => [S.job, S.gender, S.cls, S.lit, S.hero, S.fromPass, S.loot.wear.weapon.appraiser, JSON.parse(localStorage.getItem('wangcheng-auto-v2')).note]),
    ['appraiser', '男版', '112', ['pro-01', 'pro-02'], { lv: 6, xp: 3 }, true, 'w-appraiser-4', '由密語恢復']);
  await page.reload(); await page.waitForFunction(() => preloadState.done); await ready(page);
  await page.evaluate(() => backToTitle());
  assert.match(await page.textContent('#resumeLocation'), /由密語恢復/);
  await page.click('#btnLoad'); assert.match(await page.textContent('#slotList .slot.is-auto'), /由密語恢復/);
  await page.click('#passReveal');
  const shown = await page.textContent('#passCode'); assert.match(shown, /^(\w{5}-){11}\w{5}$/, '進過主幹就有大地圖進度，匯出是 60 字');
  assert.equal(await page.evaluate(c => decodePass(c).c.hero.lv, shown), 6);
});

test('v82 十格已滿、目前這局沒存：先問；取消不動任何資料，確認也不動手動紀錄', { timeout: 90000 }, async t => {
  const code = await sourceCode(t), page = await open(t);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); pickGender('女版'); startGame(); });
  await ready(page);
  const before = await page.evaluate(() => { S.lit.push('pro-03'); for (let i = 0; i < 10; i++) saveToSlot(i); S.hero.lv = 3; save(true); backToTitle(); return localStorage.getItem('wangcheng-slots'); });
  await page.click('#btnLoad'); await page.fill('#passInput', code); await page.press('#passInput', 'Enter');
  const snap = () => page.evaluate(() => [S.job, S.lit, localStorage.getItem('wangcheng-auto-v2')]), was = await snap();
  page.answer = false; await page.click('#passConfirm');
  assert.equal(page.asked.length, 1); assert.match(page.asked[0], /用密語恢復/); assert.deepEqual(await snap(), was);
  page.answer = true; await page.click('#passConfirm'); await ready(page);
  assert.equal(await page.evaluate(() => S.job), 'appraiser');
  assert.equal(await page.evaluate(() => localStorage.getItem('wangcheng-slots')), before);
});

test('v82 網址帶密語：先預覽、網址立刻清掉、關掉不匯入；頁面開著換網址也行', { timeout: 90000 }, async t => {
  const code = await sourceCode(t), page = await open(t, { url: BASE + '#code=' + code });
  await page.waitForSelector('#passPreview', { state: 'visible' });
  assert.equal(page.url(), BASE);
  assert.equal(await page.evaluate(() => [hasLive(), localStorage.getItem('wangcheng-auto-v2')].join()), 'false,');
  await page.click('#slotClose');
  assert.equal(await page.evaluate(() => hasLive()), false);
  await page.evaluate(c => { location.hash = 'code=' + c.replace(/-/g, ''); }, code);
  await page.waitForSelector('#passPreview', { state: 'visible' });
  assert.equal(page.url(), BASE);
  await page.click('#passConfirm'); await ready(page);
  assert.equal(await page.evaluate(() => S.job), 'appraiser');
});

/* QR 用系統的辨識器讀回來，不靠自己寫的解碼 */
async function scan(t, page) {
  const native = await page.evaluate(async () => {
    if (!('BarcodeDetector' in window)) return null;
    const found = await new BarcodeDetector({ formats: ['qr_code'] }).detect($('passQr'));
    return found.map(f => f.rawValue);
  }).catch(() => null);
  if (native?.length) return native;
  if (process.platform !== 'darwin') return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const png = path.join(dir, 'qr.png'), swift = path.join(dir, 'read.swift');
  fs.writeFileSync(png, Buffer.from((await page.evaluate(() => $('passQr').toDataURL())).split(',')[1], 'base64'));
  fs.writeFileSync(swift, `import Foundation
import CoreImage
let image = CIImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))!
let detector = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
for f in detector.features(in: image) { print((f as! CIQRCodeFeature).messageString!) }
`);
  return execFileSync('/usr/bin/swift', [swift, png], { encoding: 'utf8' }).split('\n').filter(Boolean);
}

test('v82 QR 碼掃出來就是「遊戲網址＋#code=密語」；太長的網址只給文字密語', { timeout: 180000 }, async t => {
  const page = await open(t, { url: BASE + '?from=share' });
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; startGame(); }); await ready(page);
  await page.evaluate(() => openSlots('save'));
  await page.click('#passReveal'); await page.click('text=顯示／收起 QR 碼');
  const code = await page.textContent('#passCode'), seen = await scan(t, page);
  assert.ok(seen, '這台機器沒有可用的 QR 辨識器');
  assert.deepEqual(seen, [BASE + '#code=' + code]);
  /* 實際部署網址、各種長度都讀得回來 */
  for (const url of ['https://lu7766.github.io/yuexia-wangcheng/#code=' + code, 'http://x.tw/' + 'a'.repeat(170)]) {
    await page.evaluate(u => drawPassQr($('passQr'), u), url);
    assert.deepEqual(await scan(t, page), [url]);
  }
  assert.match(await page.evaluate(() => { try { passQrMatrix('x'.repeat(368)); return ''; } catch (e) { return e.message; } }), /文字密語/);
});

test('v83 密語帶城門地圖進度：52 字往返、舊 45 字照讀、長度與版本要對得上', { timeout: 60000 }, async t => {
  const page = await boot(t);
  const r = await page.evaluate(() => {
    const s = makeState(5), old = encodePass(s).code, c = s.classes[112];
    const q = c.quest['pro-01'] || (c.quest['pro-01'] = { talk: false, found: [], pass: false, lose: 0, answered: 0 });
    q.pass = false;
    q.world = validWorld({ here: 'water2', solved: ['bridge', 'tower1', 'tower2-fight', 'water1', 'reply', 'gate'], keys: ['moon'], chests: ['court-chest', 'belfry-sky'] });
    const code = encodePass(s).code, w = decodePass(code).c.quest['pro-01'].world;
    const all = validWorld({ solved: [...PASS_FLAGS], keys: [...PASS_KEYS], chests: [...PASS_CHESTS] });
    q.world = all; const full = encodePass(s).code, f = decodePass(full).c.quest['pro-01'].world;
    q.world = validWorld({}); const none = encodePass(s).code;
    const flat = code.replace(/-/g, ''); let missed = 0;
    for (let i = 0; i < 52; i++) for (const ch of PASS_ALPHABET) if (ch !== flat[i] && !fails(flat.slice(0, i) + ch + flat.slice(i + 1))) missed++;
    return { len: [old, code, full, none].map(x => x.replace(/-/g, '').length), shape: /^([0-9A-HJKMNP-TV-Z]{5}-){10}[0-9A-HJKMNP-TV-Z]{2}$/.test(code), missed,
      w: [w.here, [...w.solved].sort(), w.keys, w.short, w.chests, w.seen], all: [f.solved.length, f.keys, f.short, f.chests.length],
      again: (() => { q.world = validWorld(w); return encodePass(s).code === code })(), old: !!decodePass(old).c.quest['pro-01']?.world?.solved?.length };
  });
  assert.deepEqual(r.len, [45, 52, 52, 45]); assert.ok(r.shape); assert.equal(r.missed, 0); assert.ok(r.again); assert.equal(r.old, false);
  assert.deepEqual(r.w, ['court', ['bridge', 'gate', 'reply', 'tower1', 'tower2-fight', 'water1'], ['moon'], ['tower'], ['court-chest', 'belfry-sky'], ['bridge', 'court', 'tower1', 'water1']]);
  assert.deepEqual(r.all, [25, ['drop', 'moon', 'bell'], ['water', 'tower', 'belfry'], 7]);
});
