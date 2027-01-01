/* v95 跑圖房加怪（run-packs.js）：把 26 間（加修石工地）全部掃過，怪數、站位、怪種、菁英都對 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('每間跑圖房 10～20 隻、一組最多 7 隻、只有一隻菁英守路、都站得住、怪種都先載過', { timeout: 60000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  const rooms = await page.evaluate(() => Object.entries(ZONES.rooms).filter(([, r]) => r.things?.some(x => x.type === 'run-course')).map(([key, r]) => ({ key, packed: !!RUN_PACKS[key], width: r.width, foes: r.foes, gaps: r.gaps || [], steps: [...(r.platforms || []), ...(r.steps || [])], field: !!r.rise,
    flying: Object.keys(MORE_FOES).filter(k => MORE_FOES[k].fly).concat('grimoire', 'gargoyle', 'imp', 'portrait', 'merman', 'spider'), waves: r.things.find(x => x.type === 'run-course').waves })));
  assert.equal(rooms.length, 33); /* 27 間跑圖房＋探索場地六間 */
  const bad = [];
  let total = 0;
  for (const r of rooms) {
    r.waves = r.waves.map(w => ({ ...w, mobs: w.mobs.filter(m => !m[3]?.off) })); /* 地圖編輯器刪掉的不生成 */
    const mobs = r.waves.flatMap(w => w.mobs), elites = mobs.filter(m => m[2]);
    total += mobs.length;
    if (!r.packed && !r.field) bad.push([r.key, '沒加怪']);
    if (mobs.length < 10 || mobs.length > 20) bad.push([r.key, '總數', mobs.length]);
    if (elites.length !== 1) bad.push([r.key, '菁英', elites.length]);
    for (const w of r.waves) { /* 探索場地的窄井（不到 200 寬）只容得下一隻 */
      if (w.mobs.length < (r.field && w.zone[1] - w.zone[0] < 200 ? 1 : 2) || w.mobs.length > 7) bad.push([r.key, '一組', w.zone, w.mobs.length]);
      if (!(w.zone[0] < w.zone[1])) bad.push([r.key, '區段', w.zone]);
      const far = w.mobs.filter(m => Math.abs(m[0] - (w.zone[0] + w.zone[1]) / 2) > 200);
      if (far.length < Math.min(2, w.mobs.length)) bad.push([r.key, '站太近不會出來', w.zone]);
    }
    for (const [x, kind, , opt] of mobs) {
      if (!r.foes.includes(kind)) bad.push([r.key, '怪種沒載', kind]);
      if (x < 40 || x > r.width - 40) bad.push([r.key, '出界', kind, x]);
      if (opt?.top && !r.flying.includes(kind)) { if (!r.steps.some(s => s.top === opt.top && x >= s.x1 + 10 && x <= s.x2 - 10)) bad.push([r.key, '石台上站不住', kind, x, opt.top]); }
      else if (!r.flying.includes(kind) && r.gaps.some(g => x > g.from && x < g.to)) bad.push([r.key, '站在坑裡', kind, x]);
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(total >= 330, '全部 ' + total + ' 隻');
  assert.deepEqual(errors, []);
});
