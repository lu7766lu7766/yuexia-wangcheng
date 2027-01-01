/* v96 地圖編輯器：怪・寶箱・陷阱。一律用真滑鼠拖，再看遊戲裡實際生出來的東西。設 SHOTS=資料夾 會存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { editor, frames, shot, goRoom, screen, settled, stand, drag, moves, status } = require('./helpers/map-editor.js');

const open = async page => { await page.click('#me-thingtoggle'); await page.waitForSelector('#me-thing-layer', { state: 'visible' }); await frames(page, 4); };
const click = async (page, x, y) => { await page.mouse.move(...await screen(page, x, y)); await page.mouse.down(); await page.mouse.up(); await frames(page, 3); };
const press = async (page, id) => { await page.click(id); await settled(page); };
/* 放開點靠近畫面右緣時鏡頭會自己捲（捲多少看時間），停的位置差幾像素還會拖到右邊面板上：
   先拖空白處把畫面往右推（推完鏡頭不動），起訖點都落在畫面中段 */
const aside = async (page, far) => {
  await page.mouse.move(600, 200); await page.mouse.down(); await page.mouse.move(450, 200, { steps: 4 }); await page.mouse.up(); await frames(page, 4);
  const [x] = await screen(page, ...far); assert.ok(x > 40 && x < 860, '拖曳的點要在畫面中段：' + x);
};
const reds = page => page.locator('#me-issues li.red').allTextContents();
const sum = async page => (await page.textContent('#me-mobsum')).match(/這間 (\d+) 隻怪.*菁英 (\d+) 隻/).slice(1).map(Number);
/* 第 n 波（從 0 算）資料裡的怪，和這一波會生出來的編號 */
const wave = (page, n) => page.evaluate(n => {
  const q = battleScene.quest, w = ZONES.rooms[q.key].things.find(t => t.type === 'run-course').waves[n];
  return { mobs: w.mobs.map(m => [m[0], m[1], !!m[2], m[3]?.off ? 'off' : m[3]?.top ?? null]), idx: q.availableMobs(w.mobs, 100 * (n + 1)).map(e => e.idx) };
}, n);
/* 站到 x 之後，遊戲真的生出來的怪（編號） */
const spawned = async (page, x, base) => {
  await page.evaluate(x => { battleScene.invulnUntil = 1e12; battleScene.quest.place(x); }, x);
  await page.waitForFunction(base => battleScene.mobs.getChildren().some(m => { const i = m.getData('spawnIdx'); return i >= base && i < base + 100; }), base, { timeout: 30000 });
  return page.evaluate(base => battleScene.mobs.getChildren().map(m => m.getData('spawnIdx')).filter(i => i >= base && i < base + 100).sort((a, b) => a - b), base);
};

test('怪：看得到每一波和出現區；拖、換種類、菁英、拿掉再放回來、加一隻；編號不錯位、遊戲裡真的照著生', { timeout: 400000 }, async t => {
  const { page, edits } = await editor(t);
  await goRoom(page, 'hall-r1');
  await open(page);
  await stand(page, 300);
  assert.deepEqual(await sum(page), [18, 1]);
  const zones = await page.locator('#me-thing-layer text.zonename').allTextContents();
  assert.deepEqual(zones, [1, 2, 3, 4].map(n => '第 ' + n + ' 波出現區'));
  await shot(page, 'things-hall');

  /* 拖第 1 波的骷髏 */
  await drag(page, [760, 436], [800, 436]);
  assert.deepEqual(await moves(page), [{ op: 'move', kind: 'mob', at: { wave: 0, i: 2, x: 760, kind: 'skeleton' }, to: { x: 800, kind: 'skeleton', elite: false } }]);
  assert.deepEqual((await wave(page, 0)).mobs[2], [800, 'skeleton', false, null]);
  assert.match(await page.textContent('#me-oinfo'), /第 1 波・骷髏\s*x=800/);
  assert.deepEqual(await page.locator('#me-okinds button').allTextContents(), ['魚人', '烏鴉', '骷髏', '小鬼'], '只能換成這間載入的');
  await shot(page, 'things-mob-selected');

  /* 換種類、換回來；併在同一項 */
  await press(page, '#me-okinds button[data-kind="imp"]');
  assert.equal((await moves(page))[0].to.kind, 'imp');
  assert.equal((await moves(page)).length, 1);
  await press(page, '#me-okinds button[data-kind="skeleton"]');

  /* 多一隻菁英：紅字，點得到，復原就沒了 */
  await press(page, '#me-oelite');
  assert.ok((await reds(page)).some(r => /剛好一隻菁英（現在 2 隻）/.test(r)), (await reds(page)).join('｜'));
  await press(page, '#me-undo');
  assert.deepEqual(await reds(page), []);

  /* 拖進坑裡：紅字 */
  await click(page, 800, 436);
  await drag(page, [800, 436], [1000, 436]);
  assert.ok((await reds(page)).some(r => /第 1 波的骷髏站在坑裡，請搬到地面上（x=1000）/.test(r)), (await reds(page)).join('｜'));
  assert.ok(!(await reds(page)).some(r => /缺口壓到/.test(r)), '搬的是怪，不說缺口');
  await press(page, '#me-undo');

  /* 讓牠不出現：標記、不抽掉，後面的編號不變 */
  await click(page, 800, 436);
  await press(page, '#me-odelete');
  assert.deepEqual(await moves(page), [{ op: 'delete', kind: 'mob', at: { wave: 0, i: 2, x: 760, kind: 'skeleton' } }]);
  assert.deepEqual((await wave(page, 0)).idx, [100, 101, 103]);
  assert.deepEqual(await sum(page), [17, 1]);
  assert.equal(await page.textContent('#me-odelete'), '放回來');
  assert.match(await page.textContent('#me-changes'), /第 1 波的骷髏（原本 x=760）不出現/);
  await shot(page, 'things-mob-off');
  await press(page, '#me-odelete');
  assert.deepEqual(await moves(page), []);
  assert.deepEqual((await wave(page, 0)).idx, [100, 101, 102, 103]);

  /* 加一隻到第 2 波：排在最後，原本的編號不變 */
  await stand(page, 300);
  const before = await wave(page, 1);
  await page.click('#me-newmob');
  await press(page, '#me-choose button[data-wave="1"]');
  const added = (await moves(page))[0];
  assert.equal(added.op, 'add'); assert.equal(added.wave, 1); assert.equal(added.to.kind, 'skeleton');
  /* 放在走進來一定會出現的地方，畫面也帶過去 */
  const zone = await page.evaluate(() => battleScene.quest.data.things.find(t => t.type === 'run-course').waves[1].zone);
  assert.ok(added.to.x < zone[0] - 200 || added.to.x > zone[1] + 200, added.to.x + ' 出現區 ' + zone);
  assert.ok(await page.evaluate(x => { const v = battleScene.cameras.main.worldView; return x > v.x && x < v.right; }, added.to.x), '看得到新的怪');
  assert.deepEqual(await page.locator('#me-issues li.red, #me-issues li.yellow').allTextContents(), [], '加一隻不會冒出提醒');
  const after = await wave(page, 1);
  assert.deepEqual(after.idx, [...before.idx, 205]);
  assert.deepEqual(after.mobs.slice(0, 5), before.mobs);
  assert.deepEqual(await sum(page), [19, 1]);
  assert.equal(await page.textContent('#me-odelete'), '拿掉');
  await shot(page, 'things-mob-added');
  /* 用按鈕搬它：還是同一項新增 */
  await press(page, '#me-oright');
  assert.deepEqual((await moves(page)).map(e => [e.op, e.to.x]), [['add', added.to.x + 10]]);

  /* 遊戲裡真的生出來：第 1 波少了拿掉的那一隻，第 2 波多了新的那一隻 */
  await stand(page, 300);
  await click(page, 760, 436);
  await press(page, '#me-odelete');
  await press(page, '#me-mobs');
  assert.deepEqual(await spawned(page, 300, 100), [100, 101, 103]);
  assert.deepEqual(await spawned(page, 1350, 200), [200, 201, 202, 203, 204, 205]);
  await press(page, '#me-mobs');

  await page.click('#me-save');
  await page.waitForFunction(() => /存好了/.test(document.getElementById('me-status').textContent));
  const saved = fs.readFileSync(edits, 'utf8');
  assert.match(saved, /"op":"add","kind":"mob","wave":1/);
  assert.match(saved, /"op":"delete","kind":"mob"/);
});

test('寶箱、擺設、陷阱：拖得動、加得了、藏得起來；浮在半空、壓在落點上是紅的', { timeout: 400000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'rampart');
  await open(page);
  await stand(page, 1280);
  await aside(page, [1760, 130]); /* 站在這裡寶箱剛好壓在畫布右緣（右邊是缺口，沒辦法再站過去） */

  /* 寶箱：沿著石台搬；代號不變 */
  await drag(page, [1740, 130], [1760, 130]);
  assert.deepEqual(await moves(page), [{ op: 'move', kind: 'thing', id: 'rampart-cache', type: 'run-cache', at: { x: 1740, y: 160 }, to: { x: 1760, y: 160 } }]);
  assert.equal(await page.evaluate(() => battleScene.quest.things.find(t => t.id === 'rampart-cache').x), 1760);
  assert.equal(await page.locator('#me-odelete').isVisible(), false, '寶箱不能拿掉');
  assert.deepEqual(await reds(page), []);
  await drag(page, [1760, 130], [1760, 60]);
  assert.ok((await reds(page)).some(r => /寶箱腳下沒有石台/.test(r)), (await reds(page)).join('｜'));
  assert.deepEqual((await moves(page))[0].to, { x: 1760, y: 90 });
  await shot(page, 'things-cache-float');
  await press(page, '#me-undo');

  /* 加蠟燭、加擺設、拿掉自己加的 */
  await stand(page, 500);
  await press(page, '#me-newcandle');
  assert.equal((await moves(page)).at(-1).id, 'edit-candle-1');
  assert.ok(await page.evaluate(() => battleScene.quest.things.some(t => t.id === 'edit-candle-1')));
  await page.click('#me-newdecor');
  await press(page, '#me-choose button[data-decor="candelabra"]');
  assert.deepEqual((await moves(page)).at(-1).to.name, 'candelabra');
  assert.equal(await page.textContent('#me-odelete'), '拿掉');
  await shot(page, 'things-added');
  await press(page, '#me-odelete');
  assert.deepEqual((await moves(page)).map(e => e.id), ['rampart-cache', 'edit-candle-1']);

  /* 原本的擺設只能隱藏，清單裡「還原」拿得回來 */
  await click(page, 170, 420);
  assert.equal(await page.textContent('#me-odelete'), '隱藏');
  await press(page, '#me-odelete');
  assert.deepEqual((await moves(page)).at(-1), { op: 'hide', kind: 'thing', id: 'decor-brazier170', type: 'run-decor', at: { x: 170, y: 470 } });
  assert.equal(await page.evaluate(() => battleScene.quest.things.some(t => t.id === 'decor-brazier170')), false);
  assert.match(await page.textContent('#me-changes'), /隱藏火盆\s*x=170/);
  await page.locator('#me-changes .me-row', { hasText: '隱藏火盆' }).locator('button').click(); await settled(page);
  assert.ok(await page.evaluate(() => battleScene.quest.things.some(t => t.id === 'decor-brazier170')));

  /* 陷阱：擺錘刀搬到落點上是紅的；點那一行選得到它 */
  await goRoom(page, 'hall-r1');
  await stand(page, 2250);
  await aside(page, [2620, 422]);
  assert.deepEqual(await reds(page), []);
  await drag(page, [1990, 422], [2620, 422]);
  assert.deepEqual((await moves(page))[0].to, { x: 2620, y: 470 });
  assert.ok((await reds(page)).some(r => /擺錘刀壓在從「總收發間」進來的落點上/.test(r)), (await reds(page)).join('｜'));
  await click(page, 2100, 100);
  assert.equal(await page.locator('#me-opick').isVisible(), false);
  await page.locator('#me-issues li.red').first().click(); await frames(page, 6);
  assert.match(await page.textContent('#me-oinfo'), /擺錘刀\s*x=2620/);
  await shot(page, 'things-trap-red');
  await press(page, '#me-undo');
  assert.deepEqual(await reds(page), []);

  /* 移動台拖到沒有石台的高度：黃色提醒；方向鍵也搬得動 */
  await stand(page, 1350);
  await drag(page, [1500, 262], [1500, 92]);
  assert.ok((await page.locator('#me-issues li.yellow').allTextContents()).some(r => /移動台.*接不到石台/.test(r)));
  await press(page, '#me-undo');
  await click(page, 1500, 262);
  await page.click('#me-onudge');
  await page.keyboard.press('ArrowLeft'); await settled(page);
  assert.deepEqual((await moves(page))[0].to, { x: 1445, y: 250 });
  assert.equal(await status(page), '改好了，還沒存檔。');

  /* 兩個工具一次只開一個 */
  await press(page, '#me-dragtoggle');
  assert.equal(await page.locator('#me-thing-layer').isVisible(), false);
  assert.equal(await page.locator('#me-drag-layer').isVisible(), true);
});

test('探索場地（城牆外壁）：高處平台上的怪拖得動、上下移會換到上一層或地面', { timeout: 300000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'outerwall');
  await open(page);
  await stand(page, 1450);
  const hound = async () => (await wave(page, 2)).mobs[2];
  assert.deepEqual(await hound(), [1450, 'hound', false, 120]);
  await drag(page, [1450, 86], [1550, 86]);
  assert.deepEqual(await hound(), [1550, 'hound', false, 120]);
  assert.deepEqual(await reds(page), []);
  await shot(page, 'things-outerwall');
  await press(page, '#me-odown');
  assert.deepEqual(await hound(), [1550, 'hound', false, null]);
  await press(page, '#me-oup');
  assert.deepEqual(await hound(), [1550, 'hound', false, 120]);
  assert.deepEqual((await moves(page)).map(e => [e.op, e.at.x, e.to.x, e.to.top]), [['move', 1450, 1550, 120]]);
});
