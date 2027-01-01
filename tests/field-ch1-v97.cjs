/* v97 探索場地「石骨豎井」：真按鍵、一級、沒裝備、沒有能力。從肋骨長階右邊走進井口，敲碎骨板往下，
   敲斷撐柱爬回來，轉絞盤、開井口的寶箱，再走一次井口到井底的骨階。 */
const { test } = require('node:test'), assert = require('node:assert/strict');
const { open, inRoom, pos, floor, walk, hop, leap, act, got, has, checkWaves } = require('./helpers/field.cjs');

const flags = page => page.evaluate(() => zoneWorld('ch1-stack').solved.filter(f => f.startsWith('ch1-field')).sort());
async function enterAt(page, room, x, y) {
  await page.evaluate(([room, x, y]) => { Lantern.off = true; S.lit = ['pro-01', 'ch1', 'ch1-stack']; /* 第 1 章要前面的關亮了才進得去 */
    battleScene.quest.old = true; Zones.enter(room, '', { startX: x, startY: y }); }, [room, x, y]);
  await inRoom(page, room);
}
/* 走到 x、面向 dir，敲到 done() 成立 */
async function smash(page, x, dir, done, arg) {
  await walk(page, x);
  await page.keyboard.press(dir > 0 ? 'ArrowRight' : 'ArrowLeft', { delay: 40 });
  await floor(page);
  for (let i = 0; i < 6 && !await page.evaluate(done, arg); i++) { await page.keyboard.press('KeyZ', { delay: 90 }); await page.waitForTimeout(700); }
  assert.ok(await page.evaluate(done, arg), arg + ' 敲得掉；人在 ' + JSON.stringify(await pos(page)));
}
const slab = (page, x, dir, id) => smash(page, x, dir, id => battleScene.quest.thing(id).broken, id);
const prop = (page, x, dir, flag) => smash(page, x, dir, flag => zoneWorld('ch1-stack').solved.includes(flag), flag);
/* 掉到下一層站穩 */
async function fell(page, y, what) {
  await page.waitForFunction(y => battleScene.hero.body.blocked.down && Math.round(battleScene.hero.body.bottom) === y, y, { timeout: 5000 }).catch(() => {});
  assert.equal((await pos(page))[2], y, what + ' ' + JSON.stringify(await pos(page)));
}

for (const [job, phone] of [['builder', false], ['mechanic', true], ['appraiser', false]]) test(`${job}：肋骨長階走進石骨豎井 → 敲骨板往下 → 敲撐柱爬回來 → 轉絞盤 → 井口寶箱打開`, { timeout: 240000 }, async t => {
  const page = await open(t, job, phone);
  await enterAt(page, 'stack-r2', 3000, 470);
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'stack-field').finally(() => page.keyboard.up('ArrowRight'));
  assert.equal(await page.evaluate(() => ['airJump', 'wolf', 'bat', 'mist'].filter(k => abilityOwned(k)).length), 0, '不靠能力');
  assert.equal((await pos(page))[2], -210, '站在井口那一層');
  assert.equal(await has(page, 390, 100), false, '骨階還沒伸出來');
  await walk(page, 230); await act(page); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => zoneWorld('ch1-stack').chests.includes('ch1-field-mouth')), false, '井口的寶箱扣著');
  /* 往下：井口 → 第二層（快路）→ 第三層 → 第四層 → 井底 */
  await slab(page, 750, 1, 's0'); await fell(page, -40, '掉到第二層');
  await slab(page, 235, -1, 's1-in'); await fell(page, 130, '從暗的那一側掉到第三層');
  await walk(page, 440);
  assert.ok(await page.evaluate(() => battleScene.quest.things.find(t => t.def.id === 'shade').shade.alpha < .3), '走進暗道看得到裡面');
  await act(page); await got(page, 'ch1-stack', 'ch1-field-niche');
  await slab(page, 750, 1, 's2'); await fell(page, 300, '掉到第四層');
  await slab(page, 310, -1, 's3'); await fell(page, 470, '掉到井底');
  await leap(page, 460, 620); await walk(page, 700); await act(page); await got(page, 'ch1-stack', 'ch1-field-deep');
  /* 往上：右邊爬升道，敲斷撐柱讓大石掉下來墊腳 */
  await hop(page, 1250, 1390, 360); await hop(page, 980, 1140, 250);
  await prop(page, 1090, -1, 'ch1-field-rock1'); await page.waitForTimeout(700);
  await hop(page, 1260, 1390, 140); await hop(page, 1000, 1140, 30);
  await prop(page, 1095, -1, 'ch1-field-rock2'); await page.waitForTimeout(700);
  await hop(page, 1260, 1390, -80); await hop(page, 1120, 1280, -170);
  await walk(page, 1200); await act(page); await page.waitForFunction(() => zoneWorld('ch1-stack').solved.includes('ch1-field-winch'), null, { timeout: 4000 });
  await page.waitForFunction(() => battleScene.ledges.some(p => p.top === 390 && p.x1 === 40), null, { timeout: 4000 });
  /* 回井口：骨閘倒了，跳過自己敲出來的洞，開寶箱 */
  await hop(page, 860, 1100, -210); await leap(page, 868, 716);
  await walk(page, 230); await act(page); await got(page, 'ch1-stack', 'ch1-field-mouth');
  assert.deepEqual(await page.evaluate(() => Castle.validZoneSave(zoneWorld('ch1-stack'), 'ch1-stack').solved.filter(f => f.startsWith('ch1-field')).sort()), await flags(page), '重讀存檔都還在');
  assert.equal((await flags(page)).length, 3);
  /* 走出去再進來：骨板長回來，骨階留著，井底一路爬得回井口 */
  await page.keyboard.down('ArrowLeft'); await inRoom(page, 'stack-r2').finally(() => page.keyboard.up('ArrowLeft'));
  await page.keyboard.down('ArrowRight'); await inRoom(page, 'stack-field').finally(() => page.keyboard.up('ArrowRight'));
  assert.equal(await page.evaluate(() => battleScene.quest.thing('s0').broken), false, '骨板長回來了');
  await enterAt(page, 'stack-field', 250, 470);
  for (const [x1, x2, top] of [[40, 180, 390], [0, 200, 300], [40, 180, 215], [0, 720, 130], [40, 180, 45], [0, 120, -40], [40, 180, -125], [0, 720, -210]]) await hop(page, x1, x2, top);
});

test('每一波怪出在自己那一層', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder', false, true);
  await enterAt(page, 'stack-field', 70, -210);
  const waves = await checkWaves(page, 'stack-field', [[450, -210], [700, -40], [700, 130], [700, 300], [300, 470], [1040, 250]]);
  assert.ok(waves.some(w => w.mobs.some(m => m[2] && m[1] === 'boneguard')), '井底有菁英守寶箱');
});
