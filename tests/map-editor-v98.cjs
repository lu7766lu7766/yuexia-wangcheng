/* 驗證物件選單、直接拖放、出怪區、捷徑、試玩及送出的瀏覽器流程。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { tempRepo, editor, ready, frames, inRoom, goRoom, settled, stand, moves, state } = require('./helpers/map-editor.js');
const { readBlock } = require('../tools/map-edit/submit.cjs');
const { MapEdits } = require('../map-edits.js');

const viewport = process.env.MAP_EDITOR_SIZE === '1440' ? { width: 1440, height: 900 } : { width: 1280, height: 720 };
const screen = (page, x, y) => page.evaluate(([x, y]) => {
  const r = battleScene.game.canvas.getBoundingClientRect(), c = battleScene.cameras.main, s = battleScene.scale;
  return [r.left + ((x - c.scrollX) * c.zoom - c.width * (c.zoom - 1) / 2) * r.width / s.width,
    r.top + ((y - c.scrollY) * c.zoom - c.height * (c.zoom - 1) / 2) * r.height / s.height];
}, [x, y]);
const alertText = page => page.textContent('#me-edit-alert');
const pauseFor = (page, str) => page.waitForFunction(str => document.querySelector('#me-edit-alert').textContent.includes(str), str);
async function shot(page, name) {
  const dir = process.env.MAP_EDITOR_CAPTURE;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, viewport.width + '-' + name + '.png') });
}
async function menu(page, category) {
  await page.locator(`#me-tabs [data-category="${category}"]`).click();
}
async function aim(page, id, x, y) {
  const card = page.locator(`#me-catalog [data-entry="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  const r = await card.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(...await screen(page, x, y), { steps: 9 });
  await frames(page, 3);
}
async function place(page, id, x, y) {
  await aim(page, id, x, y);
  const hint = await alertText(page);
  await page.mouse.up(); await settled(page);
  return hint;
}
async function mapDrag(page, points) {
  await page.mouse.move(...await screen(page, ...points[0]));
  await page.mouse.down();
  await page.mouse.move(...await screen(page, ...points[1]), { steps: 8 });
  await page.mouse.up();
  await settled(page);
}
const camera = page => page.evaluate(() => {
  const c = battleScene.cameras.main;
  return [c.scrollX, c.scrollY, c.zoom].map(n => Math.round(n * 100) / 100);
});

test('預設畫布直接新增與選取、淨空挪位、調整出現區、試玩回來、送出重載一致', { timeout: 300000 }, async t => {
  const repo = tempRepo(t);
  const { page, edits } = await editor(t, { repo: repo.dir, viewport });
  await goRoom(page, 'hall-r4');
  await stand(page, 700);
  await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  await shot(page, '01-物件選單');

  await aim(page, 'step', 870, 340);
  await page.waitForSelector('#me-direct-layer .drop');
  await shot(page, '02-石台拖放');
  await page.mouse.up(); await settled(page);
  assert.deepEqual((await moves(page))[0].to, { x1: 800, x2: 940, top: 340 }, await alertText(page));

  await page.fill('#me-object-search', '書堆');
  assert.equal(await page.locator('#me-catalog button').count(), 1);
  assert.match(await place(page, 'books', 850, 340), /放開滑鼠/);
  let books = (await moves(page)).find(e => e.to.name === 'books');
  assert.deepEqual([books.to.x, books.to.y], [850, 340], '會吸到石台');
  await mapDrag(page, [[850, 296], [910, 296]]);
  assert.equal((await moves(page)).find(e => e.id === books.id).to.x, 910);
  await page.keyboard.press('ArrowLeft'); await settled(page);
  assert.equal((await moves(page)).find(e => e.id === books.id).to.x, 900);
  await page.keyboard.press('Meta+z'); await settled(page);
  assert.equal((await moves(page)).find(e => e.id === books.id).to.x, 910);
  await page.keyboard.press('Meta+Shift+z'); await settled(page);
  assert.equal((await moves(page)).find(e => e.id === books.id).to.x, 900);
  await page.keyboard.press('Meta+c');
  await page.keyboard.press('Meta+v'); await settled(page);
  assert.equal((await moves(page)).filter(e => e.to.name === 'books').length, 2);
  await page.keyboard.press('Delete'); await settled(page);
  assert.equal((await moves(page)).filter(e => e.to.name === 'books').length, 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#me-selection').isVisible(), false);

  await menu(page, '地形');
  await aim(page, 'step', 590, 50);
  await page.waitForSelector('#me-direct-layer .invalid');
  assert.match(await alertText(page), /房頂/);
  await shot(page, '03-不能放');
  await page.mouse.up(); await settled(page);
  assert.equal((await moves(page)).filter(e => e.kind === 'step').length, 1);

  await menu(page, '陷阱');
  await stand(page, 1500);
  assert.match(await place(page, 'run-spikes', 1410, 469), /放開滑鼠/);
  assert.equal((await moves(page)).filter(e => e.to.type === 'run-spikes').length, 1);

  await menu(page, '怪');
  await page.keyboard.press('Escape'); /* 先取消選取：換位置會按方向鍵，選著東西時是搬動它 */
  await stand(page, 1850);
  assert.match(await place(page, 'wave', 2300, 472), /放開滑鼠/);
  let wave = (await moves(page)).find(e => e.kind === 'wave');
  assert.deepEqual(wave.to, { x1: 2210, x2: 2390 });
  await mapDrag(page, [[2214, 488], [2194, 488]]);
  wave = (await moves(page)).find(e => e.kind === 'wave');
  assert.deepEqual(wave.to, { x1: 2190, x2: 2390 });

  await page.locator('[data-entry="skeleton"]').click();
  await page.waitForSelector('#me-guide:not([hidden])');
  const frame = await page.locator('#me-guide canvas').getAttribute('data-frame');
  await page.waitForFunction(frame => document.querySelector('#me-guide canvas').dataset.frame && document.querySelector('#me-guide canvas').dataset.frame !== frame, frame);
  assert.match(await page.textContent('#me-guide-stats'), /血量.*傷害.*揮砍/);
  await page.fill('#me-count', '3');
  assert.equal(await page.inputValue('#me-wave-choice'), String(wave.wave));
  await shot(page, '04-怪物圖鑑');

  await aim(page, 'skeleton', 1780, 450);
  await page.waitForSelector('#me-direct-layer rect.goto');
  assert.match(await alertText(page), /遊戲裡會被挪到/);
  assert.equal(await page.locator('#me-direct-layer .drop').count(), 3);
  await shot(page, '05-出入口淨空');
  await page.mouse.up(); await settled(page);

  const mobs = (await moves(page)).filter(e => e.kind === 'mob');
  assert.equal(mobs.length, 3, await alertText(page));
  assert.ok(mobs.every(m => m.wave === wave.wave && m.to.kind === 'skeleton'));
  assert.ok(mobs[1].to.x - mobs[0].to.x >= 70 && mobs[2].to.x - mobs[1].to.x >= 70);

  const before = await state(page);
  await page.click('#me-plus'); await frames(page, 3);
  const zoomed = await camera(page);
  await page.mouse.move(...await screen(page, 1850, 200));
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(x => battleScene.cameras.main.scrollX < x - 100, zoomed[0]);
  const view = await camera(page);
  await page.click('#me-play'); await inRoom(page, 'hall-r4');
  await page.waitForSelector('#me-direct-layer', { state: 'hidden' });
  assert.equal(await page.evaluate(() => FOES.off), false);
  await page.evaluate(() => battleScene.quest.place(2250, 470));
  await page.waitForFunction(index => battleScene.mobs.getChildren().filter(m => m.getData('spawnIdx') >= index && m.getData('spawnIdx') < index + 3 && m.visible).length === 3, 100 * (wave.wave + 1));
  await page.click('#me-play'); await inRoom(page, 'hall-r4'); await frames(page, 8);
  assert.deepEqual(await camera(page), view);
  assert.deepEqual((await state(page)).data, before.data);

  assert.deepEqual(await page.locator('#me-issues li.red').allTextContents(), []);
  await page.click('#me-send'); await page.waitForSelector('#me-yes', { state: 'visible' });
  await page.click('#me-yes');
  await page.waitForFunction(() => document.querySelector('#me-box').textContent.includes('已送出'));
  assert.deepEqual(readBlock(repo.git('show', 'map-edits:map-edits.js'), MapEdits), before.data);
  assert.deepEqual(readBlock(fs.readFileSync(edits, 'utf8'), MapEdits), before.data);
  await page.click('#me-no');
  await page.reload(); await ready(page); await inRoom(page, 'hall-r4');
  assert.deepEqual((await state(page)).data, before.data);
  assert.equal(await page.evaluate(() => battleScene.ledges.some(p => p.x1 === 800 && p.x2 === 940 && p.top === 340)), true);
  assert.equal(await page.evaluate(() => battleScene.quest.things.some(t => t.type === 'run-decor' && t.x === 900 && t.id.startsWith('edit-'))), true);
  /* 真正的遊戲從右口進來時，這一波出怪位置要跟淨空預覽算的一樣。 */
  const forecast = await page.evaluate(index => {
    const room = battleScene.quest, w = room.data.things.find(t => t.type === 'run-course').waves[index];
    const p = EntryCalm.points(room.key).find(p => p.id === 'to-r3');
    return { start: p, points: EntryCalm.plan(room.key, w.mobs.map((m,i)=>({m,idx:i})),
      EntryCalm.ctx(room,{ wave:w, at:p.id, entry:[p.x,p.y] })).map(e=>e.m[0]) };
  }, wave.wave);
  assert.notDeepEqual(forecast.points, mobs.map(m => m.to.x));
  await page.click('#me-mobs'); await inRoom(page, 'hall-r4');
  await page.evaluate(p => {
    Zones.enter('hall-r4', p.id, { startX: p.x, startY: p.y, walked: true });
  }, forecast.start);
  const offset = 100 * (wave.wave + 1);
  await page.waitForFunction(offset => battleScene?.mobs?.getChildren().filter(m => m.getData('spawnIdx') >= offset && m.visible).length === 3, offset);
  assert.deepEqual(await page.evaluate(offset => battleScene.mobs.getChildren()
    .filter(m => m.getData('spawnIdx') >= offset && m.visible).map(m => Math.round(m.getData('home'))), offset), forecast.points);

});
