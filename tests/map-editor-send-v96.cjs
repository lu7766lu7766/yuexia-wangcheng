/* v96 地圖編輯器：送出這次修改（收進暫時的 git 專案）、搬腳下的石台人跟著走、多份壞草稿都講原因。設 SHOTS=資料夾 會存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ROOT, editor, ready, frames, inRoom, shot, goRoom, screen, settled, stand, drag, moves, status } = require('./helpers/map-editor.js');

function tempRepo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-repo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@localhost', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@localhost' };
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
  fs.writeFileSync(path.join(dir, 'map-edits.js'), fs.readFileSync(path.join(ROOT, 'map-edits.js'), 'utf8').replace(/(MAP_EDITS:START \*\/\n)[\s\S]*?(\n\/\* MAP_EDITS:END)/, '$1const MAP_EDITS={};$2'));
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', '開頭');
  return { dir, git };
}
const box = page => page.textContent('#me-box');
const hero = page => page.evaluate(() => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom), Math.round(battleScene.cameras.main.scrollY)]);
const send = async page => { await page.click('#me-send'); await page.waitForSelector('#me-dialog', { state: 'visible' }); };

test('送出這次修改：有紅字擋下；列出改了哪些房；先不要＝沒事；確認＝存檔並收進 map-edits 分支', { timeout: 300000 }, async t => {
  const repo = tempRepo(t), main = repo.git('rev-parse', 'main');
  const { page, edits } = await editor(t, { repo: repo.dir });
  await goRoom(page, 'trunk-upper');
  await page.click('#me-send');
  await page.waitForFunction(() => /沒有新的修改要送出/.test(document.getElementById('me-status').textContent));

  /* 紅字：把牆砌到存檔燈那種會壞掉的位置 */
  await goRoom(page, 'court');
  await page.evaluate(() => { battleScene.quest.place(1700); battleScene.face = 1; });
  await frames(page, 30);
  await page.click('#me-add'); await frames(page, 10);
  await send(page);
  assert.match(await box(page), /還不能送出.*紅色問題/s);
  assert.equal(await page.isVisible('#me-yes'), false, '紅字時沒有「確認送出」');
  await shot(page, 'send-blocked');
  await page.click('#me-no');
  assert.equal(await page.isVisible('#me-dialog'), false);
  await page.click('#me-undo'); await frames(page, 6);

  await goRoom(page, 'trunk-upper');
  /* 找一個砌了矮牆不會壓到任何東西的位置（牆砌在面前 70） */
  const clear = await page.evaluate(() => { const ctx = MapCheck.context('trunk-upper'); for (let x = 300; x < ctx.width - 200; x += 40) if (!MapCheck.room({ ...ctx, walls: [{ id: 'edit-wall-1', x: x + 70, top: 330 }] }).some(i => i.level === 'red')) return x; });
  await page.evaluate(x => { battleScene.quest.place(x); battleScene.face = 1; }, clear);
  await frames(page, 6);
  await page.click('#me-add'); await page.click('#me-part');
  for (let i = 0; i < 3; i++) await page.click('#me-lower');
  await frames(page, 6);
  assert.equal(await page.locator('#me-issues li.red').count(), 0);
  await send(page);
  const name = await page.evaluate(() => ZONES.rooms['trunk-upper'].name);
  assert.match(await box(page), new RegExp('要送出這些修改嗎？.*改了 1 間房.*' + name + '.*補牆.*跟 Claude 說一聲', 's'));
  await shot(page, 'send-confirm');
  /* 小視窗開著時按鍵不傳進遊戲，Esc＝先不要 */
  const still = await hero(page);
  await page.keyboard.down('ArrowRight'); await frames(page, 20); await page.keyboard.up('ArrowRight');
  assert.deepEqual(await hero(page), still);
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#me-dialog'), false);
  assert.match(await status(page), /還沒送出/);
  assert.ok(fs.readFileSync(edits, 'utf8').includes('const MAP_EDITS={};'), '沒按確認就不存');
  assert.equal(repo.git('for-each-ref', '--format=%(refname:short)', 'refs/heads'), 'main');

  await send(page);
  await page.click('#me-yes');
  await page.waitForFunction(() => /已送出，跟 Claude 說一聲就會測試並上線/.test(document.getElementById('me-box').textContent));
  await shot(page, 'send-done');
  await page.click('#me-no');
  assert.ok(fs.readFileSync(edits, 'utf8').includes('"trunk-upper"'), '送出前先存檔');
  assert.match(repo.git('show', 'map-edits:map-edits.js'), /"trunk-upper"/);
  assert.equal(repo.git('rev-parse', 'main'), main);
  assert.equal(repo.git('symbolic-ref', '--short', 'HEAD'), 'main');
  await page.click('#me-send');
  await page.waitForFunction(() => /沒有新的修改要送出/.test(document.getElementById('me-status').textContent));
  /* 送出過的拿掉：清單講得出「回到原本的樣子」 */
  await page.click('#me-reset'); await frames(page, 6);
  await send(page);
  assert.match(await box(page), /回到原本的樣子/);
  await page.click('#me-no');
});

test('搬動、上移主角腳下的石台：人跟著走、鏡頭不往下掉；復原也跟著回去', { timeout: 300000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'hall-r4');
  await page.click('#me-dragtoggle');
  await stand(page, 700);
  const put = async (x, y) => { await page.evaluate(([x, y]) => { battleScene.invulnUntil = 1e12; battleScene.quest.place(x, y); }, [x, y]); await page.waitForFunction(() => battleScene.hero.body.blocked.down); await frames(page, 6); };
  await put(630, 360);
  /* 用滑鼠拖腳下那一座（從邊上抓，避開主角） */
  await page.evaluate(() => document.activeElement?.blur());
  await frames(page, 30);
  await drag(page, [590, 372], [690, 372]);
  assert.deepEqual((await moves(page))[0].to, { x1: 660, x2: 800, top: 360 });
  let [x, y] = await hero(page);
  assert.ok(Math.abs(x - 730) <= 2 && y === 360, '跟著往右 100 ' + [x, y]);
  /* 按鈕上移、方向鍵：連按也只重進一次，人一路跟著 */
  await page.click('#me-tup'); await page.click('#me-tup');
  await page.click('#me-tright'); await settled(page);
  [x, y] = await hero(page);
  assert.ok(Math.abs(x - 740) <= 2 && y === 340, '跟著上移 ' + [x, y]);
  await shot(page, 'ride-moved');
  await page.click('#me-undo'); await settled(page);
  [x, y] = await hero(page);
  assert.ok(Math.abs(x - 730) <= 2 && y === 340, '退一步＝退回往右那一下 ' + [x, y]);
  /* 站在地上時搬別的石台：人不動 */
  await put(200, 470);
  await stand(page, 200);
  await drag(page, [380, 262], [420, 262]);
  assert.ok((await moves(page)).some(e => e.at.x1 === 360 && e.to.x1 === 400));
  assert.deepEqual((await hero(page)).slice(0, 2), [200, 470]);

  /* 往上長的房間：人在頂層，拖高腳下那一座，鏡頭跟著上去、不掉回地面 */
  await goRoom(page, 'outerwall');
  await stand(page, 2700);
  await put(2580, -260);
  await page.waitForFunction(() => battleScene.cameras.main.scrollY < -300);
  await page.evaluate(() => document.activeElement?.blur());
  await frames(page, 40);
  await drag(page, [2460, -252], [2460, -292]);
  const [hx, hy, camY] = await hero(page);
  assert.ok(Math.abs(hx - 2580) <= 2 && hy === -300 && camY < -300, '人和鏡頭都在上面 ' + [hx, hy, camY]);
  await shot(page, 'ride-wall-top');
});

test('多份接不回來的草稿：每一份都講原因，講的是白話', { timeout: 200000 }, async t => {
  const { page } = await editor(t);
  await goRoom(page, 'hall-r4');
  const plant = data => page.evaluate(data => { window.__real.setItem('mapedit-draft:' + MAPEDIT_BOOT.id, JSON.stringify({ saved: MapEdits.serialize(MAP_EDITS), data })); }, data);
  const reopen = async () => { await page.reload(); await page.waitForFunction(() => /再看|補牆/.test(document.getElementById('me-status')?.textContent || '') && battleScene?.quest?.key && !enteringExplore, null, { timeout: 90000 }); await inRoom(page, 'hall-r4'); await frames(page, 6); };
  await plant('{"hall-r4":{"base":"00000000","edits":[{"op":"add","kind":"step","to":{"x1":1,"x2":2,"top":-9999}}]}}');
  await reopen();
  await plant('不是資料');
  await reopen();
  const items = await page.locator('#me-kept li').allTextContents();
  assert.equal(items.length, 2, items.join('｜'));
  const name = await page.evaluate(() => ZONES.rooms['hall-r4'].name);
  assert.ok(items[0].includes('「' + name + '」第 1 項（新增石台）：改後的位置或大小不合理'), items[0]);
  assert.match(items[1], /整個讀不出來/);
  assert.doesNotMatch(items.join(), /\b(to|at|x1|top|JSON)\b/);
  await shot(page, 'drafts-two');
  await page.click('#me-drop-kept');
  assert.ok(page.asked.at(-1).includes('2 份草稿'));
  assert.equal(await page.locator('#me-kept').isVisible(), false);
});

test('換資料夾或檔案被還原：開啟時提醒上次送出的修改，可以載回', { timeout: 300000 }, async t => {
  const repo = tempRepo(t);
  const { page, edits } = await editor(t, { repo: repo.dir });
  await goRoom(page, 'trunk-upper');
  assert.equal(await page.isVisible('#me-dialog'), false, '沒送出過就不問');
  const clear = await page.evaluate(() => { const ctx = MapCheck.context('trunk-upper'); for (let x = 300; x < ctx.width - 200; x += 40) if (!MapCheck.room({ ...ctx, walls: [{ id: 'edit-wall-1', x: x + 70, top: 330 }] }).some(i => i.level === 'red')) return x; });
  await page.evaluate(x => { battleScene.quest.place(x); battleScene.face = 1; }, clear);
  await frames(page, 6);
  await page.click('#me-add'); await page.click('#me-part');
  for (let i = 0; i < 3; i++) await page.click('#me-lower');
  await frames(page, 6);
  await send(page); await page.click('#me-yes');
  await page.waitForFunction(() => /已送出/.test(document.getElementById('me-box').textContent));
  await page.click('#me-no');
  const sent = fs.readFileSync(edits, 'utf8');
  fs.writeFileSync(edits, sent.replace(/const MAP_EDITS=[\s\S]*?;\n(\/\* MAP_EDITS:END)/, 'const MAP_EDITS={};\n$1'));
  const reopen = async () => { await page.reload(); await ready(page); await page.waitForSelector('#me-dialog', { state: 'visible', timeout: 40000 }); };
  await reopen();
  const name = await page.evaluate(() => ZONES.rooms['trunk-upper'].name);
  assert.match(await box(page), new RegExp('上次送出的修改不在這裡.*變回原本的樣子.*' + name, 's'));
  await shot(page, 'restore-ask');
  await page.click('#me-no');
  assert.equal(await page.evaluate(() => Object.keys(MAP_EDITS).length), 0);
  await reopen();
  await page.click('#me-yes'); await frames(page, 6);
  assert.deepEqual(await page.evaluate(() => Object.keys(MAP_EDITS)), ['trunk-upper']);
  await page.click('#me-save');
  await page.waitForFunction(() => /存好了/.test(document.getElementById('me-status').textContent));
  await page.click('#me-send');
  await page.waitForFunction(() => /沒有新的修改要送出/.test(document.getElementById('me-status').textContent));
});
