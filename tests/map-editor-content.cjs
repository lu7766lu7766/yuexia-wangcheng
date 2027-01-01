/* 地圖編輯器的內容類功能走一條：別區的怪、指定內容的寶箱（試玩打開拿到）、道具、機關調整值、鐵柵拉桿壓板、送出後重載一致。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { tempRepo, editor, ready, frames, inRoom, goRoom, settled, stand, moves, state, screen } = require('./helpers/map-editor.js');
const { readBlock } = require('../tools/map-edit/submit.cjs');
const { MapEdits } = require('../map-edits.js');

const viewport = process.env.MAP_EDITOR_SIZE === '1440' ? { width: 1440, height: 900 } : { width: 1280, height: 720 };
const ROOM = 'hall-r4';
async function shot(page, name) {
  const dir = process.env.MAP_EDITOR_CAPTURE;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, viewport.width + '-' + name + '.png') });
}
const alertText = page => page.textContent('#me-edit-alert');
const menu = (page, category) => page.locator(`#me-tabs [data-category="${category}"]`).click();
/* 從選單拖一個到地圖上放開，回傳放開前的提示 */
async function place(page, id, x, y, name) {
  await page.keyboard.press('Escape'); /* 有選到東西時，走路鍵會搬到它 */
  await stand(page, x);
  const card = page.locator(`#me-catalog [data-entry="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  const r = await card.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(...await screen(page, x, y), { steps: 8 });
  await frames(page, 3);
  const hint = await alertText(page);
  if (name) await shot(page, name);
  await page.mouse.up(); await settled(page);
  return hint;
}
async function field(page, name, value) {
  const el = page.locator(`#me-selection-form [data-field="${name}"]`);
  await el.fill(String(value)); await el.dispatchEvent('change'); await settled(page);
}
const added = async (page, type) => (await moves(page)).filter(e => e.kind === 'thing' && e.op === 'add' && e.to.type === type);
const put = async (page, x) => { await page.evaluate(x => { document.activeElement?.blur(); battleScene.invulnUntil = 1e12; battleScene.quest.place(x, 470); battleScene.hero.setVelocity(0, 0); }, x); await frames(page, 20); };
const play = async page => { await page.click('#me-play'); await inRoom(page, ROOM); await frames(page, 12); };

test('別區的怪、寶箱內容、道具、機關調整、鐵柵拉桿壓板：放好、試玩、送出重載一致', { timeout: 400000 }, async t => {
  const repo = tempRepo(t);
  const { page, edits } = await editor(t, { repo: repo.dir, viewport });
  await goRoom(page, ROOM);
  await page.waitForSelector('#me-direct-layer', { state: 'visible' });

  /* 別區的怪：選單分開標示，放下去就載得到圖 */
  await menu(page, '怪');
  assert.deepEqual(await page.locator('#me-catalog .me-group').allTextContents(), ['這一區本來就有的', '別區的怪']);
  await stand(page, 600);
  await page.locator('[data-entry="hound"]').click();
  assert.match(await page.textContent('#me-guide-stats'), /血量.*傷害/);
  await page.selectOption('#me-wave-choice', '2');
  await place(page, 'hound', 600, 450, '01-別區的怪');
  assert.equal((await moves(page)).find(e => e.kind === 'mob').to.kind, 'hound', await alertText(page));
  assert.equal(await page.evaluate(() => battleScene.quest.data.things.length > 0 && ZONES.rooms['hall-r4'].foes.includes('hound') && battleScene.textures.exists('foe-hound-s')), true);

  /* 寶箱：放之前與選到以後都看得到裡面是什麼 */
  await menu(page, '寶箱');
  await page.locator('[data-entry="edit-chest"]').click();
  await page.selectOption('#me-guide-form [data-field="gear"]', 'w-builder-5');
  assert.match(await page.textContent('#me-guide-form .me-gear'), /傳說/);
  await shot(page, '02-寶箱選單');
  await place(page, 'edit-chest', 2100, 469);
  const chest = (await added(page, 'edit-chest'))[0];
  assert.ok(chest, await alertText(page));
  assert.equal(chest.to.gear, 'w-builder-5');
  await page.waitForSelector('#me-selection-form .me-gear');
  await shot(page, '03-寶箱內容');

  /* 道具 */
  await menu(page, '道具');
  for (const [id, x] of [['item-heal', 2200], ['item-moon', 1900], ['item-scraps', 1620]]) await place(page, id, x, 469);
  assert.deepEqual((await added(page, 'edit-item')).map(e => e.to.item), ['heal', 'moon', 'scraps'], await alertText(page));
  await shot(page, '04-道具');

  /* 機關調整值：原本的地刺改寬度 */
  await menu(page, '陷阱');
  await page.keyboard.press('Escape');
  await stand(page, 1500);
  await page.mouse.click(...await screen(page, 1530, 455));
  await field(page, 'w', 160);
  await shot(page, '05-機關參數');
  const spikes = (await moves(page)).find(e => e.type === 'run-spikes' || e.to?.type === 'run-spikes');
  assert.equal(spikes?.to.w, 160, await alertText(page));

  /* 鐵柵：沒接拉桿前送不出去；先放鐵柵再放拉桿、壓板 */
  await menu(page, '機關');
  await page.keyboard.press('Escape');
  await stand(page, 900);
  await page.locator('[data-entry="edit-lever"]').click();
  assert.match(await page.textContent('#me-guide-form'), /先放一扇鐵柵/);
  await place(page, 'edit-lever', 880, 469);
  assert.equal((await added(page, 'edit-lever')).length, 0, '沒有鐵柵放不了拉桿');
  assert.match(await place(page, 'edit-gate', 690, 469, '06-放鐵柵'), /沒有接拉桿或壓板/);
  const gate = (await added(page, 'edit-gate'))[0];
  assert.ok(gate, await alertText(page));
  assert.match((await page.locator('#me-issues li.red').allTextContents()).join(), /沒有接拉桿或壓板/);
  await place(page, 'edit-lever', 880, 469);
  await place(page, 'edit-plate', 1450, 469);
  const lever = (await added(page, 'edit-lever'))[0], plate = (await added(page, 'edit-plate'))[0];
  assert.equal(lever?.to.gate, gate.id, await alertText(page));
  assert.equal(plate?.to.gate, gate.id, await alertText(page));
  await page.mouse.click(...await screen(page, 880, 420));
  await page.waitForSelector('#me-selection-form [data-field="gate"]');
  await shot(page, '07-拉桿選哪一扇');
  assert.deepEqual(await page.locator('#me-issues li.red').allTextContents(), []);
  const before = await state(page);

  /* 擺東西時站上去不撿 */
  const takenEdits = () => page.evaluate(() => zoneWorld(battleScene.quest.zoneId).chests.filter(id => id.startsWith('edit-')));
  await put(page, 1620); await put(page, 1900);
  assert.deepEqual(await takenEdits(), [], '編輯中不可以撿走道具');

  /* 試玩：打開寶箱、撿道具、扳拉桿 */
  const numbers = () => page.evaluate(() => battleScene.children.list.filter(o => o.depth === 41 && o.type === 'Text' && /^\d+$/.test(o.text)).map(o => o.text));
  await play(page);
  assert.deepEqual(await numbers(), [], '試玩時不留編號框');
  const blocked = () => page.evaluate(() => battleScene.quest.blocked(760, 600));
  assert.equal(await blocked(), true, '鐵柵關著');
  await put(page, 780); await shot(page, '08-鐵柵關著');
  await put(page, 2100); await page.keyboard.press('ArrowUp'); await frames(page, 30);
  await shot(page, '08-寶箱打開');
  const got = () => page.evaluate(() => ({ chests: zoneWorld(battleScene.quest.zoneId).chests.filter(id => id.startsWith('edit-')), own: S.loot.own, scraps: S.loot.scraps, moon: S.moonShards }));
  const opened = await got();
  assert.deepEqual(opened.chests, [chest.id]);
  assert.ok(opened.own.includes('w-builder-5'), JSON.stringify(opened));
  await put(page, 1900); await put(page, 1620);
  const picked = await got();
  assert.equal(picked.chests.length, 3, JSON.stringify(picked));
  assert.ok(picked.scraps > opened.scraps && picked.moon > opened.moon, JSON.stringify([opened, picked]));
  await put(page, 880); await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => !battleScene.quest.blocked(760, 600));
  await frames(page, 90);
  await shot(page, '09-鐵柵開了');
  await play(page); /* 結束試玩 */
  assert.deepEqual((await state(page)).data, before.data);
  await play(page); /* 再試一次：寶箱和道具要回到沒拿過 */
  assert.deepEqual(await takenEdits(), []);
  await put(page, 1620);
  assert.equal((await takenEdits()).length, 1, '再試玩時道具還撿得到');
  await play(page);

  /* 送出、重載 */
  await page.click('#me-send'); await page.waitForSelector('#me-yes', { state: 'visible' });
  await page.click('#me-yes');
  await page.waitForFunction(() => document.querySelector('#me-box').textContent.includes('已送出'));
  assert.deepEqual(readBlock(repo.git('show', 'map-edits:map-edits.js'), MapEdits), before.data);
  assert.deepEqual(readBlock(fs.readFileSync(edits, 'utf8'), MapEdits), before.data);
  await page.click('#me-no');
  await page.reload(); await ready(page); await inRoom(page, ROOM);
  assert.deepEqual((await state(page)).data, before.data);
  assert.equal(await page.evaluate(() => battleScene.quest.blocked(760, 600)), true, '重新進房又關著');
  await play(page);
  await put(page, 1370); await shot(page, '10-壓板');
  await put(page, 1450);
  await page.waitForFunction(() => !battleScene.quest.blocked(760, 600));
  await shot(page, '11-踩下壓板');
});
