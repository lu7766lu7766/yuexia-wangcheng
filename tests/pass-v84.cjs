/* v84 旅誌密語 v3（60 字）：大地圖進度往返、舊 45／52 字照讀、抄錯擋下、位元表放得下、手機與 QR。
   設 SHOTS=資料夾 會順便存截圖。 */
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), BASE = 'http://localhost/';
console.log('受測目錄', ROOT);

async function open(t, { viewport = { width: 844, height: 390 }, touch = false, castleOn = true } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort();
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname.slice(1));
    return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 });
  });
  await page.goto(BASE); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(on => { TRIAL.on = false; AIR_JUMP.trial = false; CASTLE.on = on; }, castleOn);
  await page.evaluate(HELPERS);
  return page;
}
/* v84 大地圖開著沒有信使長廊：開遊戲、讀回進度都落在主幹底層大廳；關著才是長廊 */
const ready = page => page.waitForFunction(() => battleScene?.sys.isActive() && (CASTLE.on ? battleScene.quest?.key === 'trunk-hall' : battleScene.mode === 'explore') && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });

const HELPERS = () => {
  /* 隨機但合理的大地圖進度（seed 固定，失敗可重現）；full＝每一格都塞滿 */
  window.makeCastle = (seed, full = false) => {
    let a = seed * 2654435761 >>> 0;
    const rnd = () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const some = list => full ? [...list] : list.filter(() => rnd() < .5), int = n => Math.floor(rnd() * n), c = blankClass();
    if (full || rnd() < .4) c.lit = ['pro-01'];
    c.hero = { lv: 1 + int(10), xp: 0 };
    const rewards = some(PASS_MILESTONES), rest = full ? PASS_RESTS[PASS_RESTS.length - 1] : PASS_RESTS[int(PASS_RESTS.length + 1)];
    const zones = {};
    const zone = id => zones[id] || (zones[id] = { here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {} });
    for (const [z, r] of some(PASS_HUB)) zone(z).seen.push(r);
    const city = zone('pro-01'), z = Castle.zone('pro-01');
    city.solved = some(z.solved); city.keys = some(PASS_KEYS); city.chests = some(z.chests); city.seen = some(PASS_CITY_ROOMS);
    city.short = city.keys.map(k => PASS_SHORT[k]);
    c.castle = { v: 1, zone: 'trunk', room: 'trunk-hall', entry: '', rest: rest ? { zone: rest[0], room: rest[1], id: rest[2] } : null, echoes: some(PASS_ECHOES), rewards, zones };
    for (const [slot, gear, at] of [['charm', 'c-scout', 'pro:50'], ['outfit', 'o12', 'pro:80'], ['aura', 'a-atlas', 'pro:100']])
      if (rewards.includes(at) && (full || rnd() < .7)) c.loot.wear[slot] = gear;
    return { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } };
  };
  /* 只比密語該帶走的大地圖欄位（空的區不算） */
  window.essence = c => {
    const w = c.castle || { zones: {}, echoes: [], rewards: [] }, sorted = a => [...(a || [])].sort();
    const hub = PASS_HUB.filter(([z, r]) => w.zones[z]?.seen?.includes(r)).map(([, r]) => r);
    const city = w.zones['pro-01'] || {};
    return { rewards: sorted(w.rewards), rest: w.rest ? w.rest.id : '', echoes: sorted(w.echoes), hub,
      city: [sorted(city.solved), sorted(city.keys), sorted(city.chests), sorted(city.seen)],
      wear: ['charm', 'outfit', 'aura'].map(s => c.loot.wear[s] ?? null).map(x => x === 'o0' ? null : x) };
  };
  window.back = code => { const p = decodePass(code); return { job: p.job, gender: p.gender, tutorialDone: p.tutorialDone, cls: '112', classes: { 112: p.c } }; };
  window.fails = code => { try { decodePass(code); return ''; } catch (e) { return e.message; } };
  window.flat = code => code.replace(/-/g, '');
  /* 直接改位元再補上正確的檢查碼：做「檢查碼對但內容認不得」的密語。at 是 v3 大地圖區段裡的位置 */
  window.tamperExt = (code, at, width, value) => {
    const bits = [...flat(code)].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, PASS_V3_BITS);
    let ext = PASS_SPARE.map(([p, w]) => bits.slice(p, p + w)).join('') + bits.slice(PASS_DATA_BITS);
    ext = ext.slice(0, at) + passBits(value, width) + ext.slice(at + width);
    const next = bits.slice(0, 198) + ext.slice(0, 4) + bits.slice(202, 203) + ext.slice(4, 10) + ext.slice(10);
    return passText(next + passBits(passCrc(next), 16));
  };
};

test('位元表放得下：註冊表的每個房間、歇腳點、回音門、機關、鑰匙、寶箱都在表裡', async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const out = [], hub = new Set(PASS_HUB.map(([z, r]) => z + '/' + r));
    for (const z of Object.values(Castle.zones)) {
      const detail = PASS_ZONES.find(x => x.id === z.id);
      for (const room of Object.values(z.rooms)) {
        if (!room.built) continue;
        if (detail ? !detail.rooms.includes(room.id) : !hub.has(z.id + '/' + room.id)) out.push('房間沒進表 ' + z.id + '/' + room.id);
        if (room.restId && !PASS_RESTS.some(([a, b, c]) => a === z.id && b === room.id && c === room.restId)) out.push('歇腳點沒進 PASS_RESTS ' + z.id + '/' + room.id);
        if (room.echoId && !PASS_ECHOES.includes(room.echoId)) out.push('回音門沒進 PASS_ECHOES ' + room.echoId);
      }
      for (const [key, table] of [['solved', 'flags'], ['keys', 'keys'], ['chests', 'chests']])
        for (const id of z[key] || []) if (!detail?.[table].includes(id)) out.push(z.id + ' 的 ' + key + ' 沒進表 ' + id);
    }
    const size = [['milestones', PASS_MILESTONES], ['rests', PASS_RESTS], ['echoes', PASS_ECHOES], ['hub', PASS_HUB], ['zones', PASS_ZONES]];
    for (const z of PASS_ZONES) size.push(['flags', z.flags], ['keys', z.keys], ['chests', z.chests], ['rooms', z.rooms]);
    for (const [name, list] of size) if (list.length > PASS_SLOTS[name]) out.push(name + ' 超過 ' + PASS_SLOTS[name] + ' 格：' + list.length);
    const s = PASS_SLOTS;
    return { out, bits: s.milestones + 4 + s.echoes + s.hub + 4 + s.flags + s.keys + s.chests + s.rooms, data: PASS_V3_BITS, lengths: PASS_LENGTHS,
      gear: Object.entries(PASS_MILESTONE_GEAR).map(([g, m]) => CastleMap.MILESTONE.pro[m.split(':')[1]] === g) };
  });
  assert.deepEqual(r.out, []);
  assert.equal(r.bits, 85); assert.equal(r.data, 284); assert.deepEqual(r.lengths, [45, 52, 60, 80]);
  assert.deepEqual(r.gear, [true, true, true]);
});

test('v3 往返：60 字、300 組隨機與塞滿的進度都一樣，再編一次同一組', { timeout: 120000 }, async t => {
  const page = await open(t);
  const bad = await page.evaluate(() => {
    const out = [], states = Array.from({ length: 300 }, (_, i) => makeCastle(i + 1));
    states.push(makeCastle(999, true));
    states.forEach((s, i) => {
      const { code, report } = encodePass(s), r = back(code), c = s.classes[112];
      if (!/^([0-9A-HJKMNP-TV-Z]{5}-){11}[0-9A-HJKMNP-TV-Z]{5}$/.test(code) || report.length) out.push([i, code, report]);
      else if (JSON.stringify(essence(c)) !== JSON.stringify(essence(r.classes[112]))) out.push([i, essence(c), essence(r.classes[112])]);
      else if (encodePass(r).code !== code) out.push([i, '再編一次不同']);
      else if (r.classes[112].hero.lv !== c.hero.lv || r.classes[112].lit.join() !== c.lit.join()) out.push([i, '角色欄位跑掉']);
    });
    return out.slice(0, 3);
  });
  assert.deepEqual(bad, []);
});

test('v3 抄寫容錯；改一字、少字、多字、版本不符都擋下；認不得的編號退回預設', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const s = makeCastle(999, true), { code } = encodePass(s), f = flat(code), want = JSON.stringify(decodePass(code).c);
    const loose = ['  ' + code.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace(/-/g, ' - ') + '\n', code.replace(/1/g, 'I').replace(/0/g, 'O'), f.toLowerCase().replace(/1/g, 'i')];
    let missed = 0;
    for (let i = 0; i < 60; i++) for (const ch of PASS_ALPHABET) if (ch !== f[i] && !fails(f.slice(0, i) + ch + f.slice(i + 1))) missed++;
    const zoneAt = 6 + 4 + 6 + 9;
    const odd = c => { const w = decodePass(c).c.castle; return { rest: w.rest, seen: w.zones['pro-01']?.seen?.length || 0 }; };
    return {
      same: loose.map(x => JSON.stringify(decodePass(x).c) === want), missed,
      short: fails(f.slice(1)), long: fails(f + '0'), junk: fails('U'.repeat(60)), cut: fails(f.slice(0, 52)),
      rest: odd(tamperExt(code, 6, 4, 15)), zone: odd(tamperExt(code, zoneAt, 4, 9)),
      /* 沒領過卻穿著：矛盾 */
      cheat: fails(tamperExt(code, 0, 6, 0))
    };
  });
  assert.deepEqual(r.same, [true, true, true]); assert.equal(r.missed, 0, '任何一字抄錯都要擋下');
  for (const k of ['short', 'long', 'junk']) assert.match(r[k], /字/, k);
  assert.match(r.cut, /版本/, '剛好截成舊版長度也擋下');
  assert.equal(r.rest.rest, null, '認不得的歇腳點＝沒有');
  /* 認不得的區號：細節不採用；城門已通關 → 當作主線走過 */
  assert.equal(r.zone.seen, 15);
  assert.match(r.cheat, /矛盾/);
});

test('舊 45／52 字照讀：通關的城門算走過主線、不倒退、不送 100%；讀回來再匯出仍是原本的長度', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const blank = () => ({ job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } });
    const pct = c => {
      const keep = S.castle; S.castle = Castle.validCastleWorld(c.castle || {});
      const p = Castle.evalProgress('pro'); S.castle = keep;
      return { explored: p.explored, total: p.total, claimable: p.claimable };
    };
    const info = code => { const p = decodePass(code), w = p.c.castle; return { len: flat(code).length, rewards: w?.rewards || [], seen: w?.zones['pro-01']?.seen.length || 0, solved: w?.zones['pro-01']?.solved.length || 0, ...pct(p.c), again: flat(encodePass(back(code)).code).length }; };
    const fresh = encodePass(blank()).code;
    const lit = blank(); lit.classes[112].lit = ['pro-01']; const v1 = encodePass(lit).code;
    const mapped = blank(), c = mapped.classes[112]; c.lit = ['pro-01'];
    c.quest['pro-01'] = { talk: true, found: [], pass: true, lose: 0, answered: 0, world: validWorld({ solved: ['bridge', 'gate', 'engine3'], keys: ['moon'], chests: ['court-chest'] }) };
    const v2 = encodePass(mapped).code;
    return { fresh: info(fresh), v1: info(v1), v2: info(v2) };
  });
  assert.equal(r.fresh.len, 45); assert.equal(r.fresh.seen, 0); assert.deepEqual(r.fresh.claimable, []);
  assert.deepEqual([r.v1.len, r.v1.seen, r.v1.again], [45, 15, 45]);
  assert.deepEqual([r.v2.len, r.v2.seen, r.v2.solved, r.v2.again], [52, 15, 3, 52]);
  for (const k of ['v1', 'v2']) {
    assert.equal(r[k].explored, 15); assert.ok(r[k].explored < r[k].total, '不可白送 100%');
    assert.ok(!r[k].claimable.includes(100) && !r[k].claimable.includes(80)); assert.deepEqual(r[k].rewards, []);
  }
});

test('大地圖沒開時照舊；試穿狀態不寫進密語；帶不走的東西用一句話列出', { timeout: 60000 }, async t => {
  const page = await open(t, { castleOn: false });
  const r = await page.evaluate(() => {
    const s = makeCastle(3); s.classes[112].castle = { v: 1, zone: '', room: '', entry: '', rest: { zone: 'trunk', room: 'rest', id: 'rest-hall' }, echoes: [], rewards: [], zones: { trunk: { seen: ['trunk-hall'], solved: [], keys: [], chests: [], short: [], log: {} } } };
    const off = flat(encodePass(s).code).length;
    CASTLE.on = true;
    const on = flat(encodePass(s).code).length;
    const TRIAL0 = TRIAL.on, is = Teacher.is; TRIAL.on = true; Teacher.is = () => true;
    s.classes[112].loot.wear = { weapon: {}, outfit: 'o12', boots: 'b0', charm: 'c-scout', aura: 'a-atlas' };
    const t = decodePass(encodePass(s).code).c; TRIAL.on = TRIAL0; Teacher.is = is;
    s.classes[112].castle.zones['zz-new'] = { seen: ['zz-1'], solved: [], keys: [], chests: [], short: [], log: {} };
    const lost = encodePass(s).report;
    return { off, on, trial: [t.loot.wear.outfit, t.loot.wear.charm, t.loot.wear.aura, t.castle.rewards], lost };
  });
  assert.equal(r.off, 45, '大地圖沒開、沒領過獎勵：照舊 45 字');
  assert.equal(r.on, 60);
  assert.deepEqual(r.trial, ['o0', null, null, []]);
  assert.equal(r.lost.length, 1); assert.match(r.lost[0], /^帶不走：「zz-new」走過的房間$/);
});

/* QR 用系統的辨識器讀回來，不靠自己寫的解碼 */
async function scan(t, page) {
  const native = await page.evaluate(async () => 'BarcodeDetector' in window ? (await new BarcodeDetector({ formats: ['qr_code'] }).detect($('passQr'))).map(f => f.rawValue) : null).catch(() => null);
  if (native?.length) return native;
  if (process.platform !== 'darwin') return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qr3-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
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

test('實機流程：走房間、領獎、啟用回音門 → 手機上的 60 字看得清楚、QR 掃得到 → 另一台讀回來，不能重領', { timeout: 240000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true });
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await ready(page);
  const before = await page.evaluate(() => {
    const all = Object.values(Castle.zones).flatMap(z => Object.values(z.rooms).filter(r => r.built).map(r => r.id));
    const seeded = all.slice(0, Math.ceil(all.length * .6));
    for (const k of seeded) { const seen = zoneWorld(Castle.zoneOf(k)).seen; if (!seen.includes(k)) seen.push(k); }
    showMap(); CastleMap.claim(50); wearGear('c-scout', 'charm');
    Castle.world().echoes.push('echo-court'); Castle.world().rest = { zone: 'trunk', room: 'rest', id: 'rest-hall' };
    save(true); closeTools();
    return { rewards: S.castle.rewards, wear: S.loot.wear.charm, explored: Castle.evalProgress('pro').explored, seeded };
  });
  assert.deepEqual([before.rewards, before.wear], [['pro:50'], 'c-scout']);
  await page.evaluate(() => openSlots('save'));
  await page.click('#passReveal');
  const code = await page.textContent('#passCode');
  assert.equal(code.replace(/-/g, '').length, 60);
  /* 密語只帶得走一個有機關的區（契約第 11 節）。分揀室十房蓋好後，上面那 60% 會跨到第二區：
     匯出畫面要寫出哪一區帶不走，讀回來只少那一區走過的房間。 */
  const note = await page.textContent('#passLimit');
  const left = await page.evaluate(([note, seeded]) => seeded.filter(k => note.includes('「' + Castle.zone(Castle.zoneOf(k)).name + '」')).length, [note, before.seeded]);
  assert.ok(left < before.seeded.length, note);
  for (const [name, viewport] of [['landscape', { width: 844, height: 390 }], ['small', { width: 667, height: 375 }]]) {
    await page.setViewportSize(viewport);
    const fit = await page.evaluate(() => {
      const el = $('passCode'); el.scrollIntoView({ block: 'center' });
      const b = el.getBoundingClientRect(), css = getComputedStyle(el);
      return { font: parseFloat(css.fontSize), inside: b.left >= 0 && b.right <= innerWidth + 1 && b.height <= innerHeight, clip: el.scrollWidth <= el.clientWidth + 1 };
    });
    assert.ok(fit.font >= 16 && fit.inside && fit.clip, name + ' ' + JSON.stringify(fit));
    if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, 'pass-' + name + '.png') }); }
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.click('text=顯示／收起 QR 碼');
  const seen = await scan(t, page);
  assert.deepEqual(seen, [BASE + '#code=' + code]);

  const other = await open(t);
  await other.click('#btnLoad'); await other.fill('#passInput', code.toLowerCase().replace(/-/g, ' ')); await other.press('#passInput', 'Enter');
  assert.match(await other.textContent('#passSummary'), /Lv 1/);
  await other.click('#passConfirm'); await ready(other);
  const after = await other.evaluate(() => ({ rewards: S.castle.rewards, echoes: S.castle.echoes, rest: S.castle.rest?.id, wear: S.loot.wear.charm, owned: gearById('c-scout').owned(), again: CastleMap.claim(50), explored: Castle.evalProgress('pro').explored }));
  assert.deepEqual(after, { rewards: ['pro:50'], echoes: ['echo-court'], rest: 'rest-hall', wear: 'c-scout', owned: true, again: false, explored: before.explored - left });
});

test('v4 各區寶箱：城門與大廳都沒通關各拿一箱，匯出再匯入兩邊都不能重領；用不到時照舊 45／52／60 字', { timeout: 90000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const state = (zones, lit = [], at = 'trunk') => { const c = blankClass(); c.lit = lit; c.castle = { v: 1, zone: at, room: at === 'trunk' ? 'trunk-hall' : 'hall-2', entry: '', rest: null, echoes: [], rewards: [], zones }; return { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } }; };
    const save = o => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {}, ...o });
    const both = () => ({ 'pro-01': save({ solved: ['bridge'], chests: ['court-chest'], seen: ['bridge', 'court'] }), 'pro-02': save({ solved: ['hall-2'], chests: ['hall-post-chest'], seen: ['hall-1', 'hall-2'] }) });
    const chests = code => { const z = decodePass(code).c.castle.zones; return [z['pro-01']?.chests || [], z['pro-02']?.chests || []]; };
    const out = {};
    for (const at of ['trunk', 'pro-02']) {
      const { code, report } = encodePass(state(both(), [], at)), again = encodePass(back(code)).code;
      out[at] = { len: flat(code).length, chests: chests(code), twice: chests(again), report };
    }
    /* 通關的區還有沒拿的寶箱：讀回來照樣拿得到，拿過的不能重領 */
    const litHall = state({ ...both(), 'pro-01': save({ solved: ['bridge'], seen: ['bridge'] }) }, ['pro-02'], 'trunk');
    out.lit = chests(encodePass(litHall).code);
    /* 只有一區有紀錄、或別區寶箱跟推得出來的一樣：不加長 */
    out.one = flat(encodePass(state({ 'pro-02': save({ solved: ['hall-2'], chests: ['hall-post-chest'], seen: ['hall-1'] }) })).code).length;
    out.same = flat(encodePass(state({ 'pro-01': save({ solved: ['bridge'], seen: ['bridge'] }), 'pro-02': save({ solved: ['hall-2'], seen: ['hall-1'] }) })).code).length;
    /* 80 字抄錯一字、少一字都擋下 */
    const { code } = encodePass(state(both())), f = flat(code); let missed = 0;
    for (let i = 0; i < f.length; i++) for (const ch of PASS_ALPHABET) if (ch !== f[i] && !fails(f.slice(0, i) + ch + f.slice(i + 1))) missed++;
    out.missed = missed; out.cut = [fails(f.slice(1)), fails(f.slice(0, 60))];
    out.url = new TextEncoder().encode(passUrl(code)).length; out.zones = [PASS_ZONES.length, PASS_CHEST_ZONES, PASS_ZONES.every(z => z.chests.length <= PASS_SLOTS.chests)];
    /* 45／52／60 字往返不變 */
    const blank = () => ({ job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } });
    const v2 = blank(); v2.classes[112].quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge'], chests: ['court-chest'] }) };
    CASTLE.on = false; const olds = [encodePass(blank()).code, encodePass(v2).code]; CASTLE.on = true;
    olds.push(encodePass(makeCastle(5, true)).code);
    out.old = olds.map(x => { CASTLE.on = flat(x).length === 60; const y = encodePass(back(x)).code; return [flat(x).length, flat(y).length]; }); CASTLE.on = true;
    return out;
  });
  for (const at of ['trunk', 'pro-02']) {
    assert.equal(r[at].len, 80, at); assert.deepEqual(r[at].chests, [['court-chest'], ['hall-post-chest']], at); assert.deepEqual(r[at].twice, r[at].chests, at);
    assert.ok(r[at].report.every(x => !x.includes('寶箱')), at + ' ' + r[at].report);
  }
  assert.deepEqual(r.lit, [[], ['hall-post-chest']]);
  assert.deepEqual([r.one, r.same], [60, 60]);
  assert.equal(r.missed, 0); assert.match(r.cut[0], /字/); assert.match(r.cut[1], /版本/);
  assert.ok(r.url <= 192, 'QR 放得下 ' + r.url);
  assert.ok(r.zones[0] <= r.zones[1] && r.zones[2], JSON.stringify(r.zones));
  assert.deepEqual(r.old.map(x => x[0]), [45, 52, 60]); for (const [a, b] of r.old) assert.equal(a, b);
});
