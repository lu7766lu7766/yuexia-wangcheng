/* 疊石庭：存檔寫著「已經解開」、盤面卻不見或沒解（T-119）。石頭扣住不能搬，所以進房就要是解開的樣子，不然出口永遠鎖著。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 60000 });
  return page;
}

test('六間解謎房：旗標解開、盤面不見或沒解，進房都直接是解開的，走得過去', { timeout: 200000 }, async t => {
  const page = await open(t), rooms = ['2', '3', '4', '5', '7', '8'];
  for (const puzzle of ['none', 'start']) for (const n of rooms) {
    await page.evaluate(([n, puzzle, rooms]) => {
      const z = zoneWorld('ch1-stack'), key = 'stack-' + n, at = PuzzleStack.start(n).at;
      z.solved = rooms.map(r => 'stack-' + r); z.seen = [...z.solved];
      z.puzzle = puzzle === 'none' ? {} : { [key]: { at: Object.entries(at).map(([i, l]) => i + ':' + l), on: [], seen: [] } };
      battleScene.quest.old = true; Zones.enter(key, '');
    }, [n, puzzle, rooms]);
    await page.waitForFunction(n => { const q = battleScene?.quest; return q && !q.old && q.key === 'stack-' + n && !enteringExplore && battleScene.hero?.body?.blocked.down; }, n, { timeout: 30000 });
    const r = await page.evaluate(() => { const q = battleScene.quest; return { shut: q.walls.filter(w => w.solid && !w.edge && w.on()).map(w => Math.round(w.x) + ' ' + w.msg?.()), gaps: q.data.gaps || [], done: q.done(q.key) }; });
    assert.equal(r.done, true); assert.deepEqual(r.shut.filter(m => !/石槽的牆/.test(m)), [], /* 石槽是地形，從上面落下去 */ `第 ${n} 房（${puzzle}）還有東西擋著`);
    if (n === '4') assert.deepEqual(r.gaps, [], '坑要鋪滿');
  }
});
