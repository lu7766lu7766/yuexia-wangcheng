/* 地圖編輯器：跟關卡連動、不能搬的怪要半透明站在原地，並寫出什麼時候才出現（使用者 2027-01-02：只看到一個框，看不出怪在哪）。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { tempRepo, editor, goRoom, stand, frames, screen, inRoom } = require('./helpers/map-editor.js');

const shot = async (page, name) => {
  const dir = process.env.MAP_EDITOR_CAPTURE; if (!dir) return;
  fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, name + '.png') });
};
/* 畫面上每一隻：說明、身高、腳底高度（遊戲座標） */
const ghosts = page => page.evaluate(() => {
  const when = [...document.querySelectorAll('#me-direct-layer text.when')];
  return [...document.querySelectorAll('#me-direct-layer .ghost-foe svg')].map((g, i) => ({
    x: Number(g.getAttribute('x')) + Number(g.getAttribute('width')) / 2, height: Number(g.getAttribute('height')),
    opacity: Number(getComputedStyle(g.parentNode).opacity), when: when[i].textContent }));
});

test('固定的怪看得到身體、半透明、寫明何時出現；試玩時收起來', { timeout: 120000 }, async t => {
  const repo = tempRepo(t), { page } = await editor(t, { repo: repo.dir, viewport: { width: 1280, height: 720 } });
  await goRoom(page, 'court'); await page.waitForSelector('#me-direct-layer', { state: 'visible' });
  await stand(page, 700); await frames(page, 4);
  const bonesX = await page.evaluate(() => battleScene.quest.data.mobs[0][0]);
  let list = await ghosts(page);
  const bones = list.find(g => Math.abs(g.x - bonesX) < 2);
  assert.ok(bones, '前庭門前的骷髏畫得出來：' + JSON.stringify(list));
  assert.ok(bones.opacity > .3 && bones.opacity < .7, '半透明');
  assert.ok(bones.height > 120, '照遊戲裡的大小，不是縮在小框裡');
  assert.equal(bones.when, '還沒拿到鑰匙時才出現', '鑰匙拿到了，門前的骷髏就不來');
  await page.mouse.move(...await screen(page, bonesX, 430)); await frames(page, 4);
  assert.ok((await page.locator('#me-direct-layer text.hint').allTextContents()).includes('骷髏'), '移上去寫名字');
  await page.mouse.down(); await page.mouse.up(); await frames(page, 4);
  const info = await page.evaluate(() => { const find = r => { for (const e of r.querySelectorAll('*')) { if (e.id === 'selection-info') return e.textContent; if (e.shadowRoot) { const t = find(e.shadowRoot); if (t) return t; } } return ''; }; return find(document); });
  assert.match(info, /骷髏.*跟關卡流程連動/, '點下去說明為什麼不能搬，也不可以出錯');
  await shot(page, 'fixed-court');

  await page.click('#me-play'); await inRoom(page, 'court'); await frames(page, 12);
  assert.equal(await page.isVisible('#me-direct-layer'), false, '試玩時不留影子');
  await page.click('#me-play'); await inRoom(page, 'court');

  for (const [room, text] of [['water1', '解完謎才出現'], ['hall-2', '解完謎、再進來才出現'], ['water2', '伏擊時才出現']]) {
    await goRoom(page, room); await frames(page, 6);
    const at = await page.evaluate(() => { const r = battleScene.quest.data; return (r.afterMobs || r.ambush).mobs[0][0]; });
    await stand(page, at); await frames(page, 6);
    list = await ghosts(page);
    assert.ok(list.some(g => g.when === text), room + '：' + JSON.stringify(list));
    await shot(page, 'fixed-' + room);
  }
});
