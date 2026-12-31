/* 換房清場不可毀掉常駐的殘影與狼影：池子還指著被清掉的圖，下一次狼衝就會丟例外、衝不出去 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job) {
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
  return { page, errors };
}

for (const job of ['builder', 'mechanic', 'appraiser']) test(`${job}：狼衝後走去隔壁房再狼衝，衝得出去也不出錯`, { timeout: 120000 }, async t => {
  const { page, errors } = await open(t, job);
  await page.evaluate(async () => { grantAbility('wolf', 'test'); battleScene.quest.old = true; Zones.enter('trunk-hall', 'to-east'); await 0;
    /* v95 大廳地板有兩個缺口，狼衝會掉下去：這條只看影子，先把缺口蓋起來 */
    for (const o of Castle.openings('trunk-hall')) if (o.pass === 'hole') o.need = 'nobody'; });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && !battleScene.quest.old && battleScene.hero.body.blocked.down, null, { timeout: 30000 });
  const wolf = async (face, x) => {
    await page.evaluate(async ([face, x]) => { const s = battleScene; await s.loadFormArt('wolf'); s.invulnUntil = 1e12; s.transformCdUntilByForm['狼'] = 0; s.mp = 100; s.face = face; if (x) s.quest.place(x, 470); }, [face, x]);
    const [from, room] = await page.evaluate(() => [battleScene.hero.x, battleScene.quest.key]);
    await page.keyboard.down('Digit1'); await page.waitForTimeout(900); await page.keyboard.up('Digit1');
    await page.waitForFunction(() => battleScene.form === '人' && !battleScene.autoForm, null, { timeout: 8000 });
    return page.evaluate(([from, room]) => {
      const s = battleScene, pool = [...s.fxGhosts.flatMap(g => [g.spr, g.arm]), ...(s.wolfEcho?.spr || [])].filter(Boolean);
      return { moved: s.quest.key === room ? Math.abs(s.hero.x - from) : s.worldW, /* v93 右邊直接通下一間：衝過去也算衝得出去 */ arms: s.fxGhosts.filter(g => g.arm).length, echoes: s.wolfEcho?.spr.length || 0, dead: pool.filter(o => !o.scene).length };
    }, [from, room]);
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

test('怪物蓄力時換房：遊戲繼續跑，之後的房間仍看得到紅色蓄力警示', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t, 'builder');
  const enter = async (room, at) => {
    await page.evaluate(([r, a]) => { FOES.off = false; battleScene.quest.old = true; Zones.enter(r, a); }, [room, at]);
    await page.waitForFunction(r => battleScene?.quest?.key === r && !battleScene.quest.old && battleScene.hero.body.blocked.down, room, { timeout: 30000 });
  };
  await enter('giant-1', 'to-fork');
  await page.evaluate(async () => { const s = battleScene; s.invulnUntil = 1e12; await Castle.ensureRoomTextures(s, 'giant-2'); s.quest.place(1430, 470); s.spawnMobs([[1295, 'rollbug', true]]); }); /* v95 起只有菁英會畫蓄力圈 */
  await page.waitForFunction(() => battleScene.eliteDrawn, null, { polling: 'raf', timeout: 20000 });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => battleScene.quest.key === 'giant-2', null, { timeout: 8000 });
  await page.keyboard.up('ArrowRight');
  const frame = await page.evaluate(() => battleScene.game.loop.frame); await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => battleScene.game.loop.frame) > frame + 5, '換房後遊戲停住了');
  assert.ok(await page.evaluate(() => !battleScene.eliteG || !!battleScene.eliteG.scene), '還留著已經被清掉的警示圈');
  /* 在同一個場景走回去，怪物再蓄力一次：警示要真的畫在畫面上 */
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; });
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => battleScene.quest.key === 'giant-1', null, { timeout: 15000 });
  await page.keyboard.up('ArrowLeft');
  await page.evaluate(() => { battleScene.invulnUntil = 1e12; battleScene.spawnMobs([[1295, 'rollbug', true]]); });
  await page.waitForFunction(() => battleScene.eliteDrawn, null, { polling: 'raf', timeout: 30000 });
  assert.ok(await page.evaluate(() => battleScene.children.list.includes(battleScene.eliteG)), '蓄力警示沒有畫在畫面上');
  assert.deepEqual(errors, []);
});
