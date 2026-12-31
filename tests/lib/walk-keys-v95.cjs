/* v95 真按鍵走路、跳石台、掉缺口：上下口測試共用。子資料夾裡的檔不會被當成一支測試。 */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { run, inRoom, jump, put } = require('./run-bot-v94.cjs');
const SHOTS = process.env.SR_SHOTS || '';

/* 換房的瞬間場景可能正在重開：讀不到就當成還沒到 */
const where = page => run(page, () => ({ room: battleScene?.quest?.key, x: Math.round(battleScene?.hero?.x), y: Math.round(battleScene?.hero?.body?.bottom) }));
const arrow = d => d < 0 ? 'ArrowLeft' : 'ArrowRight';
const floor = page => page.waitForFunction(() => battleScene?.quest?.key && !battleScene.quest.busy && battleScene.hero?.body?.blocked.down, null, { polling: 'raf', timeout: 10000 });

/* 走到 x（換房就停） */
async function walk(page, x, tol = 12) {
  const start = (await where(page)).room;
  for (let i = 0; i < 8; i++) {
    const cur = await where(page); if (cur.room !== start || Math.abs(cur.x - x) <= tol) return;
    const d = Math.sign(x - cur.x);
    await page.keyboard.down(arrow(d));
    await page.waitForFunction(([r, tx, td]) => battleScene?.quest?.key !== r || (battleScene.hero.x - tx) * td >= -6, [start, x, d], { polling: 'raf', timeout: 30000 }).catch(() => {});
    await page.keyboard.up(arrow(d)); await page.waitForTimeout(60);
  }
}
/* 跳上一階石台 */
async function hop(page, [x, top]) {
  await floor(page);
  const from = (await where(page)).x, d = Math.abs(from - x) < 14 ? 0 : Math.sign(x - from);
  await page.keyboard.down('Space');
  if (d) {
    await page.keyboard.down(arrow(d));
    await page.waitForFunction(([tx, td]) => (battleScene.hero.x - tx) * td >= -6, [x, d], { polling: 'raf', timeout: 8000 });
    await page.keyboard.up(arrow(d));
  }
  await page.waitForTimeout(300); await page.keyboard.up('Space');
  await page.waitForFunction(t => battleScene.hero.body.blocked.down && Math.abs(battleScene.hero.body.bottom - t) < 10, top, { polling: 'raf', timeout: 8000 })
    .catch(async () => assert.fail(`跳不上 ${x},${top}：${JSON.stringify(await where(page))}`));
}
/* 抵達後停一下：人要還在那一房、站得住 */
async function stays(page, key, label) {
  await inRoom(page, key); await page.waitForTimeout(900);
  const at = await where(page);
  assert.equal(at.room, key, label + '：抵達後又換房了');
  await floor(page);
}
async function climb(page, { steps, hole, to }, label) {
  for (const s of steps) await hop(page, s);
  await walk(page, hole);
  await floor(page);
  await page.keyboard.down('Space');
  try { await page.waitForFunction(k => battleScene?.quest?.key === k, to, { polling: 'raf', timeout: 8000 }) }
  catch (e) { assert.fail(`${label}：跳不進天花板缺口 ${JSON.stringify(await where(page))}`) }
  finally { await page.keyboard.up('Space') }
  await stays(page, to, label);
}
async function drop(page, x, to, label) {
  const start = (await where(page)).room;
  await walk(page, x, 8);
  await page.waitForFunction(k => battleScene?.quest?.key === k, to, { polling: 'raf', timeout: 8000 })
    .catch(async () => assert.fail(`${label}：掉不下去（從 ${start}）${JSON.stringify(await where(page))}`));
  await stays(page, to, label);
}
async function press(page) {
  await floor(page);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(120); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(250);
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
/* 站在某房某處（先換房，再把人放好） */
async function at(page, room, x, y = 470, entry = '') {
  await jump(page, room, entry); await put(page, x, y); await page.waitForTimeout(150); await floor(page);
}
module.exports = { where, arrow, floor, walk, hop, stays, climb, drop, press, shot, at };
