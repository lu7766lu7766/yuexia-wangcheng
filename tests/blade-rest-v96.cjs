/* v96 擺錘不可以打到剛進房、剛從存檔燈回來、站著不動的人（驗收時三處每 2.6 秒挨一下，送回去的位置還是會再挨打） */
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
    Gates.data = { at: Date.now(), classes: { 112: ['pro-01', 'ch1', 'ch1-stack', 'ch1-frames', 'ch1-giant'] }, columns: ['班級', '城門', '石骨迴廊', '疊石庭', '懸門畫廊', '石巨人之廳'] }; Gates.partial = null; Gates.last = Date.now(); }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore && battleScene.kbReady, null, { timeout: 40000 });
  return page;
}
async function enter(page, room, at) {
  await page.evaluate(([room, at]) => { Lantern.off = true; battleScene.quest.old = true; Zones.enter(room, at); }, [room, at]);
  await inRoom(page, room);
}
const inRoom = (page, room) => page.waitForFunction(k => battleScene?.quest?.key === k && !battleScene.quest.old && !battleScene.quest.busy && !battleScene.passageSlide && battleScene.kbReady && battleScene.hero.body.blocked.down, room, { timeout: 20000 }).catch(async e => { throw new Error('沒到 ' + room + '：' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.key, battleScene?.hero?.x | 0, battleScene?.hero?.body?.bottom | 0, battleScene?.quest?.busy, !!battleScene?.passageSlide, battleScene?.kbReady, battleScene?.dead, zoneWorld('pro-01').solved])) + e.message); });

test('進房落點、存檔燈旁站著不動四個來回，一下都不會挨', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  await page.evaluate(() => { FOES.off = true; });
  const spots = await page.evaluate(() => [...Object.keys(ZONES.rooms).filter(k => ZONES.rooms[k].things?.some(t => t.type === 'run-blade' && (t.floor ?? 470) === 470)).flatMap(k => [
    ...Castle.openings(k).filter(o => o.land?.[1] === 470).map(o => [k, o.land[0], '從 ' + o.to]), ...(SAVE_LAMPS[k] ? [[k, SAVE_LAMPS[k] + 40, '存檔燈'], [k, SAVE_LAMPS[k], '存檔燈前']] : [])])
    .filter(([k, x]) => ZONES.rooms[k].things.some(t => t.type === 'run-blade' && Math.abs(t.x - x) < 330))]);
  assert.ok(spots.length >= 4, '找得到要量的位置 ' + spots.length);
  const bad = []; let at = '';
  for (const [room, x, name] of spots) {
    if (room !== at) { await page.evaluate(() => { for (const z of Object.values(Castle.zones)) Gates.entered.add(S.cls + '/' + z.id); }); await enter(page, room, ''); at = room; }
    /* 不等真的時間：把擺錘的時鐘一格一格往前撥，每一格都檢查 */
    const hits = await page.evaluate(x => { const s = battleScene, q = s.quest, run = q.run, blades = q.things.filter(t => t.def.type === 'run-blade'); let n = 0; const real = run.trap; run.trap = () => { n++; return false; };
      q.place(x, 470); s.invulnUntil = 0; for (let i = 0; i < 620; i++) for (const b of blades) b.update(i * 17, 17); run.trap = real; return n; }, x);
    if (hits) bad.push(room + ' ' + name + ' x=' + x + ' 被掃到 ' + hits + ' 格');
  }
  t.diagnostic(spots.map(s => s.join(' ')).join('、'));
  assert.deepEqual(bad, []);
});
