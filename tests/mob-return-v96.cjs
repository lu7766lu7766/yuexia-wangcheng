/* v96 使用者：「離開地圖再回來，怪要重生」。真的把一間打光、走到隔壁、再走回來。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, phone) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: phone ? { width: 844, height: 390 } : { width: 1170, height: 540 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.cls = '112'; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['班級'] }; Gates.partial = null; Gates.last = Date.now(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore && battleScene.kbReady, null, { timeout: 40000 });
  return page;
}
async function enter(page, room, at) {
  await page.evaluate(([room, at]) => { Lantern.off = true; battleScene.quest.old = true; Zones.enter(room, at); }, [room, at]);
  await inRoom(page, room);
}
const inRoom = (page, room) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && !battleScene.passageSlide && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 20000 }).catch(async e => { throw new Error('沒到 ' + room + '：' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.key, battleScene?.hero?.x | 0, battleScene?.hero?.body?.bottom | 0, battleScene?.quest?.busy, !!battleScene?.passageSlide, battleScene?.kbReady, battleScene?.dead, zoneWorld('pro-01').solved])) + e.message); });
const alive = page => page.evaluate(() => battleScene.mobs.getChildren().filter(m => m.active && !m.getData('dead') && m.getData('spawnIdx') !== undefined).map(m => [m.getData('spawnIdx'), !!m.elite]).sort((a, b) => a[0] - b[0]));
/* 把每一波都叫出來 */
const wake = page => page.evaluate(async () => { battleScene.invulnUntil = 1e12; S.xp = 999999; const q = battleScene.quest;
  for (const w of q.data.things.find(t => t.type === 'run-course').waves) { q.place((w.zone[0] + w.zone[1]) / 2, 470); await new Promise(r => setTimeout(r, 500)); } });
const clear = page => page.evaluate(() => { for (const m of battleScene.mobs.getChildren().slice()) if (!m.getData('dead')) battleScene.damageMob(m, 1e6, 1, false, 0); });

test('打光、走到隔壁再走回來：怪全部重生；同一間重建不會補；菁英 60 秒內先是普通的', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  await page.evaluate(() => { S.level = 10; window.heroLv = () => 10; zoneWorld('pro-01').solved.push('bridge'); });
  await enter(page, 'rampart', 'to-court'); await wake(page);
  const first = await alive(page); assert.ok(first.length >= 10, '怪都叫出來了 ' + first.length);
  const elites = first.filter(m => m[1]).length; assert.ok(elites >= 1, '這一間有菁英');
  await clear(page); await page.waitForTimeout(300); assert.equal((await alive(page)).length, 0);
  /* 同一間重建（重置）：不補 */
  await enter(page, 'rampart', 'to-court'); await wake(page); assert.equal((await alive(page)).length, 0, '沒有離開就不會一直補');
  /* 用走的到隔壁，再走回來 */
  const out = await page.evaluate(() => { const o = Castle.openings('rampart').find(o => o.dir === 'right'); return { to: o.to, w: battleScene.quest.data.width }; });
  await page.evaluate(x => battleScene.quest.place(x, 470), out.w - 90);
  await page.keyboard.down('ArrowRight'); await inRoom(page, out.to).finally(() => page.keyboard.up('ArrowRight'));
  await page.waitForTimeout(500); await page.evaluate(() => battleScene.quest.place(90, 470));
  await page.keyboard.down('ArrowLeft'); await inRoom(page, 'rampart').finally(() => page.keyboard.up('ArrowLeft'));
  await wake(page); const back = await alive(page);
  assert.ok(back.length >= first.length - 1, '回來怪都在 ' + back.length + '/' + first.length);
  assert.equal(back.filter(m => m[1]).length, 0, '剛打倒的菁英先以普通的出現');
  /* 過了 60 秒再回來才是菁英 */
  await page.evaluate(() => { for (const map of CastleRun.mobRespawn.values()) for (const k of map.keys()) map.set(k, 0); CastleRun.mobRoom = ''; });
  await enter(page, 'rampart', 'to-court'); await wake(page); assert.equal((await alive(page)).filter(m => m[1]).length, elites);
});

test('去歇腳間、守衛廳再回來也算離開；燭台照舊等 60 秒', { timeout: 60000 }, async t => {
  const page = await open(t, 'builder');
  assert.deepEqual(await page.evaluate(() => {
    const out = [], hit = () => { Castle.markMobKilled('rampart', 3); Castle.markMobKilled('rampart', 'c:a'); };
    CastleRun.mobRoom = 'rampart'; hit(); Castle.enterMobRoom('rampart'); out.push(Castle.canSpawnMob('rampart', 3));
    CastleRun.mobRoom = ''; Castle.enterMobRoom('rampart'); out.push(Castle.canSpawnMob('rampart', 3), Castle.canSpawnMob('rampart', 'c:a'), Castle.eliteBack('rampart', 3));
    return out;
  }), [false, true, false, false]);
  await page.evaluate(() => { CastleRun.mobRoom = 'rampart'; enterRest(); });
  await page.waitForFunction(() => atSpring() && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
  assert.notEqual(await page.evaluate(() => CastleRun.mobRoom), 'rampart', '進歇腳間就算離開');
});
