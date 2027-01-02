/* 地圖編輯器搬存檔燈（使用者 2027-01-02：「那個燈為什麼沒辦法移動」），以及畫面上沒有看不懂的「出入口」虛線框。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { editor, ready, goRoom, stand, frames, screen, settled, drag, press, to, moves } = require('./helpers/map-editor.js');
const shot = async (page, name) => { const dir = process.env.MAP_EDITOR_CAPTURE; if (dir) { fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, name + '.png') }); } };
const lamp = page => page.evaluate(() => ({ data: [saveLampX('court'), saveLampBase('court')], shown: [battleScene.quest.saveLamp.x, battleScene.quest.saveLamp.base] }));

test('前庭的存檔燈：滑鼠拖得動、存檔重載一致、倒下後站在新位置、復原回原位；壓到出口會擋', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'court'); await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  const was = await lamp(page), [x] = was.data;
  await stand(page, 300);
  await page.mouse.move(...await screen(page, x, 420)); await frames(page, 3);
  assert.equal(await page.evaluate(() => document.getElementById('me-direct-layer').style.cursor), 'grab');
  await shot(page, 'lamp-可以搬');
  await drag(page, [x, 420], [x + 285, 420]);
  let now = await lamp(page);
  assert.deepEqual(now.data, [670, 470], await page.textContent('#me-edit-alert')); assert.deepEqual(now.shown, now.data, '畫面上的燈也在新位置');
  assert.deepEqual((await moves(page)).length, 1); assert.match(await page.textContent('#me-changes'), /搬動存檔燈/);
  await shot(page, 'lamp-搬完');
  await page.keyboard.press('Escape'); await stand(page, 300); /* 站遠一點：560 就在洞口上，會掉到水道 */
  await press(page, [670, 420]); await to(page, [545, 420]);
  await page.locator('#me-edit-alert', { hasText: /存檔燈.*(蓋住|沒有東西可以站|擠)/ }).waitFor({ state: 'attached', timeout: 8000 }); /* 壓在往下的洞口上 */ await page.mouse.up(); await settled(page);
  assert.deepEqual((await lamp(page)).data, now.data, '擋下就留在原地');
  await page.click('#me-save'); await page.waitForFunction(() => !document.getElementById('me-save').textContent.includes('●'));
  await page.reload(); await ready(page); await goRoom(page, 'court');
  assert.deepEqual(await lamp(page), now, '存檔重載一致'); assert.deepEqual(await page.evaluate(() => MapEdits.report), []);
  page.refuse = null; await page.click('#me-reset'); await settled(page);
  assert.deepEqual(await lamp(page), was);
});

test('全城的燈：原位不誤報、都搬得動；沒有「出入口」虛線框，出口都寫通往哪裡', { timeout: 120000 }, async t => {
  const { page } = await editor(t);
  const r = await page.evaluate(() => {
    const out = { lamps: 0, bad: [], ghost: [], exits: 0 };
    for (const [key, room] of Object.entries(ZONES.rooms)) {
      if (room.arena) continue;
      const list = MapObjects.items({ room, key, live: { things: [], s: {} }, edits: [], pits: EntryCalm.pits(key) }), item = list.find(i => i.kind === 'lamp');
      for (const i of list) { if (i.name === '出入口' || i.key.startsWith('entry')) out.ghost.push(key); if (i.key.startsWith('pass:')) { out.exits++; if (!/^往「.+」的出口$/.test(i.name)) out.ghost.push(key + i.name); } }
      if (SAVE_LAMPS[key] === undefined) continue;
      out.lamps++;
      if (!item) { out.bad.push(key + ' 搬不動'); continue; }
      const flood = MapCheck.flood.bind(MapCheck), spans = MapCheck.spans.bind(MapCheck);
      for (const i of MapThingRules.lamp(MapCheck.context(key), { flood, spans })) out.bad.push(key + ' ' + i.code + ' ' + i.text);
      /* 搬一格再搬回來：修改要清掉 */
      const edits = [], T = MapObjects.types.lamp; T.edit({}, edits, item, { x: item.geo.x + 10, y: item.geo.y });
      if (MapEdits.validate({ [key]: { base: MapEdits.fingerprint(room), edits } }, ZONES.rooms).length) out.bad.push(key + ' 格式不對');
      T.edit({}, edits, item, item.geo); if (edits.length) out.bad.push(key + ' 搬回原位還留著修改');
    }
    return out;
  });
  t.diagnostic(`燈 ${r.lamps} 盞、出口 ${r.exits} 個`);
  assert.deepEqual(r.ghost, []); assert.deepEqual(r.bad, []); assert.ok(r.lamps > 40);
});
