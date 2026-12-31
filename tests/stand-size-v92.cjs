/* v92.2 站著、攻擊、受傷站起來要是同一個大小：戰士與盜賊的站立圖必須和攻擊圖條的站姿同比例，武器握在同一處；
   還沒上完第一堂操作課的人，關卡沒開放時退回雲渡口，不會被丟進大廳。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost');
  await page.waitForFunction(() => preloadState.done);
  return page;
}


for (const [job, gender, stance] of [['builder', '女版', 6], ['builder', '男版', 6], ['mechanic', '女版', null], ['mechanic', '男版', null]])
  test(`${job} ${gender}：${stance === null ? '站立與受傷站起' : '站立與攻擊站姿'}的頭寬、身寬、握點一致`, { timeout: 60000 }, async t => {
    const page = await open(t);
    await page.evaluate(async ([job, gender]) => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); pickedGender = gender; startGame(); }, [job, gender]);
    await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
    const m = await page.evaluate(stance => {
      const s = battleScene, art = s.cfg.sheet.slice(5), A = WEAPON_ANCHORS[art];
      /* 依遊戲的比例與腳底畫出來，量離地 130～150 px（頭，肩甲以上）與整個人的寬度 */
      const look = (key, frame, anchor) => {
        const f = s.textures.get(key).get(frame), pose = s.heroPoses[key], i = Number(frame) || 0, x = pose[1][2 * i], y = pose[1][2 * i + 1], k = 150 / (Array.isArray(pose[0]) ? pose[0][i] : pose[0]);
        const c = document.createElement('canvas'); c.width = 400; c.height = 240; const q = c.getContext('2d', { willReadFrequently: true });
        q.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 200 - x * k, 200 - y * k, f.cutWidth * k, f.cutHeight * k);
        const d = q.getImageData(0, 0, 400, 240).data, wide = (a, b) => { let lo = 999, hi = -1; for (let r = a; r < b; r++) for (let n = 0; n < 400; n++) if (d[(r * 400 + n) * 4 + 3] > 128) { lo = Math.min(lo, n); hi = Math.max(hi, n); } return hi - lo + 1; };
        return { head: wide(50, 70), body: wide(50, 200), hand: [(anchor[0] - x) * k, (anchor[1] - y) * k, anchor[2]] };
      };
      const hurt = i => s.cfg.jobKey === 'mechanic' ? look(s.cfg.sheet + '-hurt-sheet', i, A.hurt[i]) : null;
      return { idle: look(s.cfg.sheet, '__BASE', A.idle[0]), /* 盜賊的三連斬（v94）每一格都是蹲低出刀，沒有站姿可比：拿站立圖當基準，出刀格的大小與腳底由 thief-slash-v94 驗 */
        atk: stance === null ? look(s.cfg.sheet, '__BASE', A.idle[0]) : look('hero42-' + art + '-atk1', stance, A.atk1[stance]), hurt4: hurt(4), hurt5: hurt(5), missing: s.missing };
    }, stance);
    assert.deepEqual(m.missing, []);
    for (const [name, p] of Object.entries({ 站立: m.idle, 受傷站起4: m.hurt4, 受傷站起5: m.hurt5 })) if (p) {
      assert.ok(Math.abs(p.head - m.atk.head) <= 2, name + ' 頭寬 ' + p.head + '／' + m.atk.head);
      assert.ok(Math.abs(p.body - m.atk.body) <= 2, name + ' 身寬 ' + p.body + '／' + m.atk.body);
      p.hand.forEach((v, i) => assert.ok(Math.abs(v - m.atk.hand[i]) < 1, name + ' 握點 ' + p.hand + '／' + m.atk.hand));
    }
    /* 裝備頁的人物用同一張站立圖 */
    await page.evaluate(() => openTools('equip'));
    await page.waitForFunction(() => [...dollImages.keys()].includes('assets/hd922/' + heroSheetKey() + '-idle.webp'), null, { timeout: 8000 });
  });

test('關卡沒開放時：第一堂課沒上完退回雲渡口，上完的退回大廳', { timeout: 60000 }, async t => {
  const page = await open(t);
  await page.evaluate(async () => { TRIAL.on = false; await showSelect(); FOES.off = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'cloud-pier' && battleScene.hero?.body && !enteringExplore, null, { timeout: 30000 });
  const at = await page.evaluate(() => {
    Gates.data = { at: Date.now(), classes: { [S.cls]: [] }, columns: ['班級', '城門'] };
    const go = done => { S.tutorialDone = done; return Castle.resolveTarget('pro-01', 'court').room; };
    const none = done => { S.tutorialDone = done; return Castle.resolveTarget('nowhere', 'nowhere').room; };
    const old = done => Castle.migrateLegacy({ cls: S.cls, tutorialDone: done, lit: [], resumeAt: { cls: S.cls, id: 'hall' } }).room;
    return [Castle.isOpen('pro-01'), go(false), go(true), none(false), none(true), old(false), old(true)];
  });
  assert.deepEqual(at, [false, 'cloud-pier', 'trunk-hall', 'cloud-pier', 'trunk-hall', 'cloud-pier', 'trunk-hall']);
});
