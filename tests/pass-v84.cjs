/* v84 旅誌密語 v3（60 字）＋v86 的 v4（60＋12N 字）：大地圖進度往返、舊 45／52 字照讀、抄錯擋下、位元表放得下、手機與 QR。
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
    city.solved = some(z.solved.filter(id => id !== FIELD_WALL.flag)); city.keys = some(PASS_KEYS); city.chests = some(z.chests.filter(id => ![...CITY_CHESTS, ...FIELD_WALL.chests].includes(id))); /* v94 城門跑圖房的寶箱與紀錄不進密語（16 格已滿），另有 run-city-v94 把關 */ city.seen = some(PASS_CITY_ROOMS);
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
  window.tamperExt = (code, at, width, value, legacy = false) => {
    const bits = [...flat(code)].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, PASS_V3_BITS);
    let ext = PASS_SPARE.map(([p, w]) => bits.slice(p, p + w)).join('') + bits.slice(PASS_DATA_BITS);
    ext = ext.slice(0, at) + passBits(value, width) + ext.slice(at + width);
    const next = (legacy ? passBits(3, 4) + bits.slice(4, 198) : bits.slice(0, 198)) + ext.slice(0, 4) + bits.slice(202, 203) + ext.slice(4, 10) + ext.slice(10);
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
        if (!room.built || [...CITY_RUN, FIELD_WALL.room, FIELD_HALL.room, FIELD_MAP.room].includes(room.id)) continue; /* v94 城門跑圖房、v96 起的探索場地不進密語（匯出時會寫「帶不走」） */
        if (detail ? !detail.rooms.includes(room.id) : !hub.has(z.id + '/' + room.id)) out.push('房間沒進表 ' + z.id + '/' + room.id);
        if (room.restId && !PASS_RESTS.some(([a, b, c]) => a === z.id && b === room.id && c === room.restId)) out.push('歇腳點沒進 PASS_RESTS ' + z.id + '/' + room.id);
        if (room.echoId && !PASS_ECHOES.includes(room.echoId)) out.push('回音門沒進 PASS_ECHOES ' + room.echoId);
      }
      for (const [key, table] of [['solved', 'flags'], ['keys', 'keys'], ['chests', 'chests']])
        for (const id of z[key] || []) if (id !== 'ch1-crack' /* 讀密語時由第 1 章房間紀錄推回 */ && !detail?.[table].includes(id) && !(z.id === 'trunk' && key === 'chests' && PASS_TRUNK_CHESTS.includes(id)) && !(key === 'chests' && [...CITY_CHESTS, ...FIELD_WALL.chests, ...FIELD_HALL.chests, ...FIELD_MAP.chests].includes(id)) && id !== FIELD_WALL.flag && id !== FIELD_HALL.flag && id !== FIELD_MAP.flag) out.push(z.id + ' 的 ' + key + ' 沒進表 ' + id);
    }
    const size = [['milestones', PASS_MILESTONES], ['rests', PASS_RESTS], ['echoes', PASS_ECHOES], ['hub', PASS_HUB], ['zones', PASS_ZONES]];
    for (const z of PASS_ZONES) size.push(['flags', z.flags], ['keys', z.keys], ['chests', z.chests], ['rooms', z.rooms]);
    for (const [name, list] of size) if (list.length > PASS_SLOTS[name]) out.push(name + ' 超過 ' + PASS_SLOTS[name] + ' 格：' + list.length);
    const s = PASS_SLOTS;
    return { out, bits: s.milestones + 4 + s.echoes + s.hub + 4 + s.flags + s.keys + s.chests + s.rooms, data: PASS_V3_BITS, lengths: PASS_LENGTHS,
      gear: Object.entries(PASS_MILESTONE_GEAR).map(([g, m]) => CastleMap.MILESTONE[m.split(':')[0]][m.split(':')[1]] === g) };
  });
  assert.deepEqual(r.out, []);
  assert.equal(r.bits, 85); assert.equal(r.data, 284); assert.deepEqual(r.lengths, [45, 52, 60]);
  assert.deepEqual(r.gear, [true, true, true, true, true, true]);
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

test('v3 抄寫容錯；改一字、少字、多字、版本不符都擋下；認不得的編號請玩家更新', { timeout: 120000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    const s = makeCastle(999, true), { code } = encodePass(s), f = flat(code), want = JSON.stringify(decodePass(code).c);
    const loose = ['  ' + code.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace(/-/g, ' - ') + '\n', code.replace(/1/g, 'I').replace(/0/g, 'O'), f.toLowerCase().replace(/1/g, 'i')];
    let missed = 0;
    for (let i = 0; i < 60; i++) for (const ch of PASS_ALPHABET) if (ch !== f[i] && !fails(f.slice(0, i) + ch + f.slice(i + 1))) missed++;
    const zoneAt = 6 + 4 + 6 + 9;
    return {
      same: loose.map(x => JSON.stringify(decodePass(x).c) === want), missed,
      short: fails(f.slice(1)), long: fails(f + '0'), junk: fails('U'.repeat(60)), cut: fails(f.slice(0, 52)),
      rest: fails(tamperExt(code, 6, 4, 15)), zone: fails(tamperExt(code, zoneAt, 4, PASS_ZONES.length + 1)),
      /* 每張表：表尾之後那一格亮起來＝新版多出來的東西 */
      tails: [[0, PASS_MILESTONES, 'milestones'], [10, PASS_ECHOES, 'echoes'], [16, PASS_HUB, 'hub'], [29, PASS_FLAGS, 'flags'], [57, PASS_KEYS, 'keys'], [61, PASS_CHESTS, 'chests'], [69, PASS_CITY_ROOMS, 'rooms']]
        .filter(([, list, slot]) => list.length < PASS_SLOTS[slot]).map(([at, list, slot]) => [slot, fails(tamperExt(code, at + list.length + Number(slot === "hub"), 1, 1, slot === "echoes"))]),
      /* 沒領過卻穿著：矛盾 */
      cheat: fails(tamperExt(code, 0, 6, 0))
    };
  });
  assert.deepEqual(r.same, [true, true, true]); assert.equal(r.missed, 0, '任何一字抄錯都要擋下');
  for (const k of ['short', 'long', 'junk']) assert.match(r[k], /字/, k);
  assert.match(r.cut, /版本/, '剛好截成舊版長度也擋下');
  assert.match(r.rest, /新版/, '認不得的歇腳點'); assert.match(r.zone, /新版/, '認不得的區號');
  /* v94 加了歇腳間這一房，城門的房間表正好 16 間用滿，少一張可試的表 */
  assert.ok(r.tails.length >= 5); for (const [slot, why] of r.tails) assert.match(why, /新版/, slot + ' 表尾之後');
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
    const all = Object.values(Castle.zones).flatMap(z => Object.values(z.rooms).filter(r => r.built && ![...CITY_RUN, FIELD_WALL.room, FIELD_HALL.room, FIELD_MAP.room].includes(r.id)).map(r => r.id));
    for (const k of all.slice(0, Math.ceil(all.length * .6))) { const seen = zoneWorld(Castle.zoneOf(k)).seen; if (!seen.includes(k)) seen.push(k); }
    showMap(); CastleMap.claim(50); wearGear('c-scout', 'charm');
    Castle.world().echoes.push('echo-court'); Castle.world().rest = { zone: 'trunk', room: 'rest', id: 'rest-hall' };
    save(true); closeTools();
    return { rewards: S.castle.rewards, wear: S.loot.wear.charm, explored: Castle.evalProgress('pro').explored };
  });
  assert.deepEqual([before.rewards, before.wear], [['pro:50'], 'c-scout']);
  await page.evaluate(() => openSlots('save'));
  await page.click('#passReveal');
  const code = await page.textContent('#passCode');
  assert.equal(code.replace(/-/g, '').length, 108); /* v90 加了第 1 章，前 60% 的房間跨五個未亮區 → v4 自動 108 字 */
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
  assert.deepEqual(seen, [BASE + '#code=' + code.replace(/-/g, '')]); /* v4 QR 省略連字號省空間 */

  const other = await open(t);
  await other.click('#btnLoad'); await other.fill('#passInput', code.toLowerCase().replace(/-/g, ' ')); await other.press('#passInput', 'Enter');
  assert.match(await other.textContent('#passSummary'), /Lv 1/);
  await other.click('#passConfirm'); await ready(other);
  const after = await other.evaluate(() => ({ rewards: S.castle.rewards, echoes: S.castle.echoes, rest: S.castle.rest?.id, wear: S.loot.wear.charm, owned: gearById('c-scout').owned(), again: CastleMap.claim(50), explored: Castle.evalProgress('pro').explored }));
  assert.deepEqual(after, { rewards: ['pro:50'], echoes: ['echo-court'], rest: 'rest-hall', wear: 'c-scout', owned: true, again: false, explored: before.explored });
});

/* ===== v4（60＋12N 字）：不只一區的細節 ===== */
const V4 = () => {
  window.blankZone = o => ({ here: '', safe: '', solved: [], keys: [], chests: [], short: [], seen: [], log: {}, ...o });
  window.stateOf = (zones, lit = [], at = 'trunk') => { const c = blankClass(); c.lit = lit; c.castle = { v: 1, zone: at, room: at === 'trunk' ? 'trunk-hall' : 'hall-2', entry: '', rest: null, echoes: [], rewards: [], zones }; return { job: 'builder', gender: '女版', cls: '112', tutorialDone: true, classes: { 112: c } }; };
  /* 還沒併進來的區：照 PASS_ZONES 的格式補假區（地圖室的旗標叫 trunk） */
  window.fakeZones = total => {
    for (let n = PASS_ZONES.length + 1; n <= total; n++) {
      const id = 'fake-' + n, rooms = Array.from({ length: 10 }, (_, i) => id + '-r' + i);
      PASS_ZONES.push({ id, name: '假區' + n, stage: n === 3 ? 'pro-03' : id, flags: ['a', 'b', 'c', 'trunk'], keys: ['k1', 'k2'], chests: ['c1', 'c2', 'c3'], short: { k1: 's1', k2: 's2' }, flagShort: { trunk: 'trunk' }, rooms, main: rooms.slice(0, 8) });
    }
  };
  /* 解一半 */
  /* 舊版密語是照當時的表產生的：有 implied 的區，當時只有 implied 列的那些 */
  window.oldTable = z => z.implied ? { ...z, flags: z.implied.solved, chests: z.implied.chests } : z;
  window.half = z => blankZone({ solved: z.flags.slice(0, Math.ceil(z.flags.length / 2)), keys: z.keys.slice(0, 1), chests: z.chests.slice(0, 1), seen: z.rooms.slice(0, 3),
    short: [...z.keys.slice(0, 1).map(k => z.short[k]), ...Object.entries(z.flagShort || {}).filter(([f]) => z.flags.slice(0, Math.ceil(z.flags.length / 2)).includes(f)).map(([, v]) => v)] });
  window.zonesOf = c => Object.fromEntries(PASS_ZONES.map(z => { const w = c.castle.zones[z.id] || blankZone(); return [z.id, ['solved', 'keys', 'chests', 'seen', 'short'].map(k => [...new Set(w[k])].sort())]; }));
  window.pct = c => { const keep = S.castle; S.castle = Castle.validCastleWorld(c.castle); const p = Castle.evalProgress('pro'); S.castle = keep; return [p.explored, p.total]; };
  window.trip = s => {
    const { code, report } = encodePass(s), r = back(code);
    return { len: flat(code).length, report, same: JSON.stringify(zonesOf(s.classes[112])) === JSON.stringify(zonesOf(r.classes[112])), want: zonesOf(s.classes[112]), got: zonesOf(r.classes[112]),
      pct: [pct(s.classes[112]), pct(r.classes[112])], again: encodePass(r).code === code };
  };
  window.missedIn = code => { const f = flat(code); let missed = 0; for (let i = 0; i < f.length; i++) for (const ch of PASS_ALPHABET) if (ch !== f[i] && !fails(f.slice(0, i) + ch + f.slice(i + 1))) missed++; return missed; };
};
const good = (r, len, label) => { assert.equal(r.len, len, label); assert.deepEqual(r.got, r.want, label); assert.deepEqual(r.pct[1], r.pct[0], label + ' 探索度'); assert.ok(r.again, label + ' 再編一次要同一組'); assert.ok(r.report.every(x => !x.includes('帶不走')), label + ' ' + r.report); };

test('v4 兩區、三區各解一半：機關、房間、寶箱、鑰匙、捷徑、探索度往返完全一致；站在哪一區都是同一組', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    const two = () => Object.fromEntries(PASS_ZONES.slice(0, 2).map(z => [z.id, half(z)]));
    const out = { two: trip(stateOf(two(), [], 'trunk')), here: encodePass(stateOf(two(), [], 'pro-02')).code, there: encodePass(stateOf(two(), [], 'trunk')).code };
    /* 大廳倒下信櫃（旗標 hall-short → 捷徑 trunk） */
    const short = two(); short['pro-02'].solved = [...PASS_ZONES[1].flags]; short['pro-02'].short = ['trunk'];
    out.short = trip(stateOf(short, []));
    fakeZones(3);
    /* v89 表裡有五區了：「三區」「四區」固定取前幾區，另外多量一組五區 */
    const three = Object.fromEntries(PASS_ZONES.slice(0, 3).map(z => [z.id, half(z)])); const z3 = PASS_ZONES[2].id; three[z3].solved.push('trunk'); three[z3].short.push('trunk');
    out.three = trip(stateOf(three, []));
    out.four = trip(stateOf(Object.fromEntries(PASS_ZONES.slice(0, 4).map(z => [z.id, half(z)])), []));
    out.five = trip(stateOf(Object.fromEntries(PASS_ZONES.slice(0, 5).map(z => [z.id, half(z)])), []));
    return out;
  });
  good(r.two, 72, '兩區'); good(r.short, 72, '捷徑'); good(r.three, 84, '三區'); good(r.four, 96, '四區'); good(r.five, 108, '五區');
  assert.equal(r.here, r.there, '同一份進度只有一種密語');
});

test('v4 全區通關但寶箱各缺一個；通關又拿齊、或只有一區有紀錄時維持 60 字', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    fakeZones(3);
    const done = (z, drop) => blankZone({ solved: [...z.flags], keys: [...z.keys], chests: z.chests.slice(drop), seen: [...z.main], short: [...Object.values(z.short), ...Object.values(z.flagShort || {})] });
    const five = PASS_ZONES.slice(0, 5), lit = five.map(z => z.id); /* v89 加了回信室：每一區都點亮，每一區各缺一個寶箱 */
    const out = { missing: trip(stateOf(Object.fromEntries(five.map(z => [z.id, done(z, 1)])), lit)) };
    out.full = flat(encodePass(stateOf(Object.fromEntries(five.map(z => [z.id, done(z, 0)])), lit)).code).length;
    out.one = flat(encodePass(stateOf({ 'pro-02': half(PASS_ZONES[1]) })).code).length;
    /* 走過都沒走過的區不寫 */
    out.idle = flat(encodePass(stateOf({ 'pro-01': half(PASS_ZONES[0]), 'pro-02': blankZone({ here: 'hall-1' }) })).code).length;
    return out;
  });
  good(r.missing, 108, '缺寶箱');
  /* v94：有新旗標、新寶箱的區（implied）全部拿齊就跟舊密語推得的不一樣；第一區用密語本身的欄位，其餘每區多接一段 12 字 */
  const added = await page.evaluate(() => PASS_ZONES.slice(0, 5).filter(z => z.implied).length);
  assert.deepEqual([r.full, r.one, r.idle], [60 + 12 * Math.max(0, added - 1), 60, 60]);
});

test('v4 抄錯一字、多字少字、區塊重複／順序不對／不認得／跟推得的一樣都擋下；舊 45／52／60 字照讀', { timeout: 200000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    fakeZones(3);
    const s = stateOf(Object.fromEntries(PASS_ZONES.slice(0, 5).map(z => [z.id, half(z)]))), { code } = encodePass(s), f = flat(code);
    const bits = [...f].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, -16);
    const forge = b => passText(b + passBits(passCrc(b), 16));
    const head = bits.slice(0, PASS_V3_BITS), x = bits.slice(PASS_V3_BITS, PASS_V3_BITS + 60), y = bits.slice(PASS_V3_BITS + 60);
    const out = { len: f.length, missed: missedIn(code), cut: [fails(f.slice(1)), fails(f + '0'), fails(f.slice(0, 60)), fails(f.slice(0, 72))],
      same: fails(forge(head + x + x)), order: fails(forge(head + y + x)), unknown: fails(forge(head + x + '1111' + y.slice(4))), zero: fails(forge(head + '0000' + x.slice(4))),
      empty: fails(forge(head + x.slice(0, 4) + '0'.repeat(56))), extra: fails(forge(head + x.slice(0, 31) + '1' + x.slice(32))), ok: fails(forge(head + x + y)) };
    const blank = () => ({ job: 'builder', gender: '女版', cls: '112', classes: { 112: blankClass() } });
    const v2 = blank(); v2.classes[112].quest['pro-01'] = { talk: true, found: [], pass: false, lose: 0, answered: 0, world: validWorld({ solved: ['bridge'], chests: ['court-chest'] }) };
    CASTLE.on = false; const olds = [encodePass(blank()).code, encodePass(v2).code]; CASTLE.on = true;
    olds.push(encodePass(makeCastle(5, true)).code);
    out.old = olds.map(o => { CASTLE.on = flat(o).length === 60; return [flat(o).length, flat(encodePass(back(o)).code).length]; }); CASTLE.on = true;
    return out;
  });
  assert.equal(r.len, 108); /* v89 五區都有紀錄 */ assert.equal(r.missed, 0, '任何一字抄錯都要擋下'); assert.equal(r.ok, '', '對照組：原樣讀得進來');
  assert.match(r.cut[0], /字/); assert.match(r.cut[1], /字/); assert.match(r.cut[2], /版本/); assert.ok(r.cut[3], '少一整段也擋下');
  for (const k of ['same', 'order', 'zero', 'empty']) assert.match(r[k], /矛盾/, k);
  for (const k of ['unknown', 'extra']) assert.match(r[k], /新版/, k);
  assert.deepEqual(r.old, [[45, 45], [52, 52], [60, 60]]);
});

/* v88：分揀室接在 PASS_ZONES 尾端（區號 4）。下面是 v87（main 548f631）實際匯出的密語，固定存成樣本：之後改表不可讀歪 */
const V87_CODES = [
  [['pro-01'], '64000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-01S9V'],
  [['pro-01', 'pro-02'], '84000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-00BW0-0000G-3G005-N3'],
  [['pro-01', 'pro-02', 'pro-03'], '84000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-00BW0-0000G-3G00F-R0000-0G3G0-1S0E'],
  [['pro-03'], '64000-00000-00000-00000-00000-00000-00000-00000-00000-FR000-00G3G-01YA9'],
];
test('v87 的舊密語照樣讀得回來，再匯出使用新版本與相同長度', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(codes => codes.map(([ids, code]) => {
    const want = stateOf(Object.fromEntries(PASS_ZONES.filter(z => ids.includes(z.id)).map(z => [z.id, half(oldTable(z))]))).classes[112], got = decodePass(code).c;
    return [ids.join(), JSON.stringify(zonesOf(want)) === JSON.stringify(zonesOf(got)), got.castle.zones['pro-04']?.solved.length || 0, (() => {
      const next = encodePass(back(code)).code, decoded = decodePass(next);
      return [next !== code && flat(next).length === flat(code).length && !decoded.legacyAbilities, decoded.c, got];
    })()];
  }), V87_CODES);
  assert.deepEqual(r.map(([ids, zones, n, [ok]]) => [ids, zones, n, ok]), V87_CODES.map(([ids]) => [ids.join(), true, 0, true]));
  for (const [, , , [, next, old]] of r) assert.deepEqual(next, old);
});

test('v88 分揀室密語往返：單區 60 字；解到一半、整區解完含滑道和密室寶箱，讀回來一樣', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    const z = PASS_ZONES.find(x => x.id === 'pro-04'), one = w => stateOf({ 'pro-04': w });
    const done = () => blankZone({ solved: [...z.flags], chests: [...z.chests], seen: [...z.rooms], short: ['trunk'] });
    return { index: PASS_ZONES.indexOf(z) + 1, half: trip(one(half(z))), all: trip(one(done())), lit: trip(stateOf({ 'pro-04': done() }, ['pro-04'])) };
  });
  assert.equal(r.index, 4, '區號固定是第 4 個');
  good(r.half, 60, '解一半'); good(r.all, 60, '整區解完'); good(r.lit, 60, '點亮後');
  assert.deepEqual(r.all.got['pro-04'][4], ['trunk'], '滑道捷徑由 sort-short 推回');
});

/* v89：回信室接在 PASS_ZONES 尾端（區號 5）。下面是 v88（release-v88 bb90463）實際匯出的密語，固定存成樣本：之後改表不可讀歪 */
const V88_CODES = [
  [['pro-04'], '64000-00000-00000-00000-00000-00000-00000-00000-00000-KR000-00G3G-00FJH'],
  [['pro-01', 'pro-04'], '84000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-00KR0-0000G-3G001-E5'],
  [['pro-01', 'pro-02', 'pro-03', 'pro-04'], '84000-00000-00000-00000-00000-00000-00000-00000-00000-7ZZG0-08G3G-00BW0-0000G-3G00F-R0000-0G3G0-0KR00-000G3-G01GY-R'],
  [['pro-02', 'pro-04'], '84000-00000-00000-00000-00000-00000-00000-00000-00000-BW000-00G3G-00KR0-0000G-3G000-DV'],
];
test('v88 的舊密語照樣讀得回來，再匯出使用新版本與相同長度', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(codes => codes.map(([ids, code]) => {
    const want = stateOf(Object.fromEntries(PASS_ZONES.filter(z => ids.includes(z.id)).map(z => [z.id, half(oldTable(z))]))).classes[112], got = decodePass(code).c;
    return [ids.join(), JSON.stringify(zonesOf(want)) === JSON.stringify(zonesOf(got)), got.castle.zones['pro-05']?.solved.length || 0, (() => {
      const next = encodePass(back(code)).code, decoded = decodePass(next);
      return [next !== code && flat(next).length === flat(code).length && !decoded.legacyAbilities, decoded.c, got];
    })()];
  }), V88_CODES);
  assert.deepEqual(r.map(([ids, zones, n, [ok]]) => [ids, zones, n, ok]), V88_CODES.map(([ids]) => [ids.join(), true, 0, true]));
  for (const [, , , [, next, old]] of r) assert.deepEqual(next, old);
});

test('v89 回信室密語往返：單區 60 字；解到一半、整區解完含捷徑梯與三個寶箱，讀回來一樣', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    const z = PASS_ZONES.find(x => x.id === 'pro-05'), one = w => stateOf({ 'pro-05': w });
    const done = () => blankZone({ solved: [...z.flags], chests: [...z.chests], seen: [...z.rooms], short: ['trunk'] });
    return { index: PASS_ZONES.indexOf(z) + 1, half: trip(one(half(z))), all: trip(one(done())), lit: trip(stateOf({ 'pro-05': done() }, ['pro-05'])) };
  });
  assert.equal(r.index, 5, '區號固定是第 5 個');
  good(r.half, 60, '解一半'); good(r.all, 60, '整區解完'); good(r.lit, 60, '點亮後');
  assert.deepEqual(r.all.got['pro-05'][4], ['trunk'], '捷徑梯由 reply-short 推回');
});

test('日後版本多了新區、主幹新房：舊快取讀到要請玩家更新，不可默默掉進度；現在產生的密語日後照樣讀得回來', { timeout: 90000 }, async t => {
  const page = await open(t); await page.evaluate(V4);
  const r = await page.evaluate(() => {
    const now = PASS_ZONES.length, old = Object.fromEntries(PASS_ZONES.map(z => [z.id, half(z)])), codeNow = encodePass(stateOf(old)).code, want = JSON.stringify(zonesOf(decodePass(codeNow).c));
    const extra = n => { fakeZones(now + n); const code = encodePass(stateOf(Object.fromEntries(PASS_ZONES.slice(now).map(z => [z.id, half(z)])))).code; return code; };
    const one = extra(1), two = extra(2);
    const later = zonesOf(decodePass(codeNow).c), kept = JSON.stringify(Object.fromEntries(Object.entries(later).slice(0, now))) === want, again = encodePass(back(codeNow)).code === codeNow;
    const roundTrip = [one, two].map(c => fails(c));
    PASS_ZONES.length = now;
    PASS_HUB.push(['trunk', 'later-room']);
    const hub = stateOf({ trunk: blankZone({ seen: ['trunk-hall', 'later-room'] }) }), hubCode = encodePass(hub).code; PASS_HUB.pop();
    return { len: [one, two].map(c => flat(c).length), roundTrip, kept, again, old: [one, two, hubCode].map(fails) };
  });
  assert.deepEqual(r.len, [60, 72]); assert.deepEqual(r.roundTrip, ['', ''], '新版自己讀得回來');
  assert.ok(r.kept && r.again, '現在的密語在日後版本不掉東西、再編一次也一樣');
  for (const why of r.old) assert.match(why, /新版/);
});

test('v4 最長情況（204 字、表上限 228 字）：667×375 看得清楚不溢出、QR 掃得到、輸入框讀得回來', { timeout: 240000 }, async t => {
  for (const [total, len, gear] of [[13, 204], [14, 228, ['o13']]]) { /* 區號 15 保留給裝備段：最多 14 區，加裝備段一樣是 228 字 */
    const page = await open(t, { viewport: { width: 667, height: 375 }, touch: true }); await page.evaluate(V4);
    const code = await page.evaluate(([total, gear]) => {
      fakeZones(total);
      const state = stateOf(Object.fromEntries(PASS_ZONES.map(z => [z.id, half(z)])));
      if (gear) state.classes['112'].loot.own.push(...gear);
      const { code } = encodePass(state);
      window.encodePass = () => ({ code, report: [] }); openSlots('save'); S.started = true; save(true); showPass(); return code;
    }, [total, gear]);
    assert.equal(code.replace(/-/g, '').length, len);
    assert.equal(await page.textContent('#passCode'), code);
    const fit = await page.evaluate(() => {
      const el = $('passCode'); el.scrollIntoView({ block: 'start' });
      const b = el.getBoundingClientRect();
      return { font: parseFloat(getComputedStyle(el).fontSize), w: b.width, h: b.height, inside: b.left >= 0 && b.right <= innerWidth + 1, clip: el.scrollWidth <= el.clientWidth + 1 };
    });
    assert.ok(fit.font >= 16 && fit.inside && fit.clip && fit.h <= 375, len + ' ' + JSON.stringify(fit));
    if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, `pass-${len}-667.png`) }); }
    await page.click('text=顯示／收起 QR 碼');
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `pass-${len}-qr-667.png`) });
    assert.deepEqual(await scan(t, page), [BASE + '#code=' + code.replace(/-/g, '')]);
    /* 玩家照著抄：小寫、用空格分組 */
    await page.fill('#passInput', code.toLowerCase().replace(/-/g, ' ')); await page.press('#passInput', 'Enter');
    assert.match(await page.textContent('#passSummary'), /Lv 1/);
  }
});
