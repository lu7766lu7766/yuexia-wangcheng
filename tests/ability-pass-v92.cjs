/* v92 密語的能力位元與舊版相容。 */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { open } = require('./helpers/v91.cjs');
const trialMode = require('./lib/trial-mode.cjs');
const oldCodes = require('./helpers/pass-v89-codes.json');

test('四種長度逐一往返 16 種持有組合，保留回音門、主幹與裝備資料', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(() => {
    const out = [];
    for (let layout = 0; layout < 4; layout++) {
      for (let n = 0; n < 16; n++) {
        const c = blankClass();
        const expected = ABILITY_KEYS.map((key, i) => c.relics[key] = !!(n & (1 << (3 - i))));
        if (layout === 1) c.quest['pro-01'] = { world: { solved: ['bridge'] } };
        if (layout >= 2) c.castle = { echoes: [...PASS_ECHOES], zones: { trunk: { seen: ['trunk-east'] } } };
        if (layout === 3) c.loot.own.push('b-cobble');
        const state = { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } };
        const encoded = encodePass(state);
        const { code } = encoded, decoded = decodePass(code), bits = [...code.replaceAll('-', '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('');
        const ext = PASS_SPARE.map(([at, width]) => bits.slice(at, at + width)).join('') + bits.slice(PASS_DATA_BITS, PASS_V3_BITS);
        const again = encodePass({ ...state, classes: { 112: decoded.c } });
        out.push({ expected, read: ABILITY_KEYS.map(key => abilityOwned(key, decoded.c)), layout,
          bits: layout < 2 ? bits.slice(198, 202) : ext.slice(13, 16) + ext[23],
          version: parseInt(bits.slice(0, 4), 2), length: bits.length / 5, same: code === again.code,
          echoes: decoded.c.castle?.echoes || [], hub: decoded.c.castle?.zones?.trunk?.seen || [],
          gear: decoded.c.loot.own });
      }
    }
    return out;
  });
  for (const row of result) {
    assert.deepEqual(row.read, row.expected);
    assert.equal(row.bits, row.expected.map(Number).join(''));
    assert.equal(row.version, row.layout + 5);
    assert.equal(row.length, [45, 52, 60, 72][row.layout]);
    assert.equal(row.same, true);
    assert.deepEqual(row.echoes, row.layout < 2 ? [] : ['echo-court', 'echo-trunk', 'echo-ch1']);
    assert.deepEqual(row.hub, row.layout < 2 ? [] : ['trunk-east']);
    assert.deepEqual(row.gear, row.layout === 3 ? ['b-cobble'] : []);
  }
});

test('v89 四種舊密語照讀，舊進度補發一次，新密語保留已放回的結果', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(fixtures => {
    const old = fixtures.map(({ code }) => {
      const { c, legacyAbilities } = decodePass(code);
      return [c.loot.wear.outfit, c.loot.own.length, c.lit, legacyAbilities, c.abilityVersion];
    });
    const c = blankClass();
    c.lit = ROOMS.map(room => room.id);
    c.boss = 0;
    c.quest['pro-01'] = { pass: true };
    const state = { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } };
    const { code } = encodePass(state);
    const bits = [...code.replaceAll('-', '')].map(ch => passBits(PASS_ALPHABET.indexOf(ch), 5)).join('').slice(0, -16);
    const legacy = passBits(1, 4) + bits.slice(4);
    const restored = decodePass(passText(legacy + passBits(passCrc(legacy), 16))).c;
    restored.relics.wolf = false;
    const next = decodePass(encodePass({ ...state, classes: { 112: restored } }).code).c;
    const legacyAuto = { ...state, classes: { 112: { lit: ['pro-01', 'pro-02'], relicOverride: { mist: false, bat: true } } } };
    const fromAuto = decodePass(encodePass(legacyAuto).code).c;
    return { old, fromAuto: ABILITY_KEYS.map(key => abilityOwned(key, fromAuto)), restored: ABILITY_KEYS.map(key => abilityOwned(key, restored)), next: ABILITY_KEYS.map(key => abilityOwned(key, next)) };
  }, oldCodes);
  assert.deepEqual(result.old, oldCodes.map(({ wear, own, lit }) => [wear, own, lit, true, 1]));
  assert.deepEqual(result.fromAuto, [true, false, true, false]);
  assert.deepEqual(result.restored, [false, true, true, true]);
  assert.deepEqual(result.next, result.restored);
});

test('靴子穿戴是能力相依，與點亮房間和測試模式試用無關', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  await trialMode.install(page);
  const result = await page.evaluate(() => {
    const c = blankClass();
    c.loot.wear.boots = 'b-moon';
    c.loot.own.push('b-moon');
    const state = { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } };
    const boot = () => decodePass(encodePass(state).code).c.loot.wear.boots;
    const denied = [passCanWear('b-moon', c), boot()];
    c.lit = ROOMS.map(room => room.id);
    const withLit = [passCanWear('b-moon', c), boot()];
    c.lit = [];
    c.relics.airJump = true;
    const earned = [passCanWear('b-moon', c), boot()];
    window.__testTrial(true);
    wearGear('b-moon', 'boots');
    const trial = decodePass(encodePass(S).code).c;
    window.__testTrial(false);
    return [denied, withLit, earned, [trial.relics.airJump, trial.loot.wear.boots]];
  });
  assert.deepEqual(result, [[false, 'b0'], [false, 'b0'], [true, 'b-moon'], [false, 'b0']]);
});

test('主幹兩個壁龕的寶箱：密語帶得走，讀回來不能再開；沒開過的不加長', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const result = await page.evaluate(() => {
    const out = [];
    for (let n = 0; n < 4; n++) for (const gear of [false, true]) {
      const c = blankClass(), chests = PASS_TRUNK_CHESTS.filter((id, i) => n & (1 << i));
      c.castle = { echoes: [...PASS_ECHOES], zones: { trunk: { seen: ['trunk-east'], chests } } };
      if (gear) c.loot.own.push('b-cobble');
      const state = { job: 'builder', gender: '女版', cls: '112', classes: { 112: c } }, { code } = encodePass(state), back = decodePass(code).c;
      out.push({ want: chests, got: back.castle.zones.trunk.chests, own: back.loot.own, gear, length: code.replaceAll('-', '').length,
        same: encodePass({ ...state, classes: { 112: back } }).code === code });
    }
    return out;
  });
  for (const r of result) {
    assert.deepEqual(r.got, r.want); assert.deepEqual(r.own, r.gear ? ['b-cobble'] : []); assert.equal(r.same, true);
    assert.equal(r.length, r.want.length || r.gear ? 72 : 60);
  }
});
