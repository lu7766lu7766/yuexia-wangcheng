/* 換房清場不可毀掉常駐的殘影與狼影：池子還指著被清掉的圖，下一次狼衝就會丟例外、衝不出去 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

for (const job of ['builder', 'mechanic', 'appraiser']) test(`${job}：狼衝後走去隔壁房再狼衝，衝得出去也不出錯`, { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => {
    TRIAL.on = false; await showSelect(); S.tutorialDone = true; S.cls = '112'; FOES.off = true; pickJob(job); startGame();
    Gates.data = { at: Date.now(), classes: { 112: Object.keys(Castle.zones) }, columns: ['城門', '信使大廳', '地圖室', '分揀室', '回信室', '疊石庭', '懸門畫廊', '石巨人之廳'] }; Gates.last = Date.now();
  }, job);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(async () => { grantAbility('wolf', 'test'); battleScene.quest.old = true; Zones.enter('trunk-hall', 'to-east'); await 0; });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && !battleScene.quest.old && battleScene.hero.body.blocked.down, null, { timeout: 30000 });
  const wolf = async (face, x) => {
    await page.evaluate(async ([face, x]) => { const s = battleScene; await s.loadFormArt('wolf'); s.invulnUntil = 1e12; s.transformCdUntilByForm['狼'] = 0; s.mp = 100; s.face = face; if (x) s.quest.place(x, 470); }, [face, x]);
    const from = await page.evaluate(() => battleScene.hero.x);
    await page.keyboard.down('Digit1'); await page.waitForTimeout(900); await page.keyboard.up('Digit1');
    await page.waitForFunction(() => battleScene.form === '人' && !battleScene.autoForm, null, { timeout: 8000 });
    return page.evaluate(from => {
      const s = battleScene, pool = [...s.fxGhosts.flatMap(g => [g.spr, g.arm]), ...(s.wolfEcho?.spr || [])].filter(Boolean);
      return { moved: Math.abs(s.hero.x - from), arms: s.fxGhosts.filter(g => g.arm).length, echoes: s.wolfEcho?.spr.length || 0, dead: pool.filter(o => !o.scene).length };
    }, from);
  };
  const first = await wolf(-1, 1300);
  assert.ok(first.arms && first.echoes, '第一次狼衝沒有做出殘影與狼影：' + JSON.stringify(first));
  await page.evaluate(() => battleScene.quest.place(1500, 470));
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.quest.key === 'trunk-east', null, { timeout: 15000 });
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(() => battleScene.hero.body.blocked.down && !battleScene.quest.busy);
  await page.waitForTimeout(300);
  const second = await wolf(1);
  assert.deepEqual(errors, []);
  assert.equal(second.dead, 0, '換房把共用的影子圖清掉了');
  assert.ok(second.moved > 200, '換房後狼衝衝不出去：' + JSON.stringify(second));
});
