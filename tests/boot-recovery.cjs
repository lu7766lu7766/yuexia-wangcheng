/* v56 進場自救：圖片不回應、解碼卡住、載入中重進或換角、繪圖環境被系統收回，都要能回到遊戲。
   BROWSER=webkit 可改用 Safari 核心跑。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.BROWSER || 'chromium';

async function open(t, { stall = () => false, init } = {}) {
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, serviceWorkers: 'block' });
  const seen = [], state = { armed: false };
  if (init) await page.addInitScript(init);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.fulfill({ status: 204 });
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1), file = path.join(__dirname, '..', name);
    seen.push(name + url.search);
    if (state.armed && stall(name, url.search)) return; /* 永遠不回應 */
    return fs.existsSync(file) ? route.fulfill({ path: file }).catch(() => {}) : route.fulfill({ status: 404 }).catch(() => {});
  });
  await page.goto('http://localhost');
  await page.evaluate(async () => {
    window.lose = () => { const gl = phaserGame.renderer.gl; (gl.getExtension('WEBGL_lose_context')).loseContext(); };
    window.hide = on => {
      if (on) Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    await showSelect(); S.tutorialDone = true; FOES.off = false;
  });
  state.armed = true;
  return { page, seen };
}
const enter = (page, job = 'mechanic', gender = '男版') => page.evaluate(([job, gender]) => { pickJob(job); pickGender(gender); startGame(); }, [job, gender]);
const ready = (page, job = 'mechanic', timeout = 15000) => page.waitForFunction(job => battleScene?.cfg.jobKey === job && battleScene.sys.isActive() &&
  battleScene.hero?.body.blocked.down && battleScene.kbReady && !gameLost() && !bootTimer, job, { timeout });
const look = page => page.evaluate(() => {
  const f = battleScene.game.loop.frame;
  return new Promise(done => setTimeout(() => done({ canvases: document.querySelectorAll('#phaser-wrap canvas').length, runs: battleScene.game.loop.frame > f,
    hp: document.getElementById('hudHpText').textContent, booting: sessionStorage.getItem('wangcheng-booting'), x: Math.round(battleScene.hero.x) }), 300));
});
const fine = (r, info = JSON.stringify(r)) => { assert.equal(r.canvases, 1, info); assert.ok(r.runs, info); assert.match(r.hp, /^HP \d+ \/ \d+$/, info); assert.equal(r.booting, null, info); };

test('圖片下載沒有回應：十秒後重抓並進得了遊戲；一直不回應就用替代圖進場', { timeout: 90000 }, async t => {
  await Promise.all([['第一次不回應', (n, q) => /atk2/.test(n) && !/retry/.test(q), 25000, []], ['一直不回應', n => /atk2/.test(n), 50000, ['hero42-mechanic-m-atk2']]].map(async ([label, stall, limit, missing]) => {
    const { page, seen } = await open(t, { stall });
    await enter(page); await ready(page, 'mechanic', limit); fine(await look(page));
    assert.ok(seen.some(s => /atk2\.webp\?retry=1$/.test(s)), label);
    assert.deepEqual(await page.evaluate(() => battleScene.missing), missing, label);
  }));
});

test('圖片解碼卡住（下載完但永遠不觸發完成）：重抓後照常進場', { timeout: 60000 }, async t => {
  const { page } = await open(t, { init: () => {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); let n = 0;
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) { if (/^blob:/.test(v) && n++ < 3) return; d.set.call(this, v); } });
  } });
  await enter(page); await ready(page, 'mechanic', 30000); fine(await look(page));
  assert.deepEqual(await page.evaluate(() => battleScene.missing), []);
});

test('載入卡住時回主選單再進一次，或改選別的角色：馬上重新載入，進到選的那個角色', { timeout: 60000 }, async t => {
  await Promise.all([['繼續', 'mechanic'], ['換角', 'builder']].map(async ([label, job]) => {
    let block = true;
    const { page } = await open(t, { stall: n => block && /mechanic-m-atk2/.test(n) });
    await enter(page); await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => !!battleScene?.hero), false, label);
    block = false;
    await page.evaluate(async label => { backToTitle(); if (label === '繼續') return continueGame(); await showSelect(); pickJob('builder'); pickGender('女版'); startGame(); }, label);
    await ready(page, job, 8000); fine(await look(page));
  }));
});

test('遊玩中繪圖環境被收回：自動重建並留在原地；在背景時等回到前景才重建；Boss 戰場回到長廊', { timeout: 60000 }, async t => {
  await Promise.all(['遊玩', '背景', '設定面板', 'Boss'].map(async mode => {
    const { page } = await open(t); await enter(page); await ready(page);
    if (mode === 'Boss') {
      await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); startBossBattle(); });
      await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.hero);
    } else await page.evaluate(() => { battleScene.hero.setPosition(900, GROUND_Y); /* v93 大廳 x1500 是升降籠，重建時會改放在旁邊的實地 */ battleScene.syncHeroBody(); battleScene.mobs.getChildren().forEach(m => { m.body.enable = false; }); });
    await page.evaluate(mode => { window.old = phaserGame; if (mode === '背景') hide(true); if (mode === '設定面板') openSettings(); lose(); }, mode);
    await page.waitForTimeout(1200);
    if (mode === '背景') { assert.equal(await page.evaluate(() => phaserGame === old), true, mode); await page.evaluate(() => hide(false)); }
    if (mode === '設定面板') { await page.waitForFunction(() => battleScene?.hero && phaserGame !== old); assert.equal(await page.evaluate(() => phaserGame.scene.isPaused('Explore')), true, mode); await page.evaluate(() => closeSettings()); }
    await page.waitForFunction(() => phaserGame && phaserGame !== old); await ready(page);
    const r = await look(page); fine(r);
    assert.equal(await page.evaluate(() => battleScene.mode + bossArenaOn + document.getElementById('scr-game').classList.contains('boss-mode')), 'questfalsefalse', mode); /* v84 大地圖：回到的是主幹的房間，不是長廊 */
    if (mode !== 'Boss') assert.ok(Math.abs(r.x - 900) < 30, mode + r.x);
  }));
});

test('啟動途中繪圖環境就被收回也能救回；每次都被收回時停手並給重新整理鈕，不會無限重建', { timeout: 60000 }, async t => {
  const init = limit => `{const g=HTMLCanvasElement.prototype.getContext;window.made=0;
    HTMLCanvasElement.prototype.getContext=function(...a){const c=g.apply(this,a);
      if(/webgl/.test(a[0])&&c&&this.parentNode===null&&a[1]&&'powerPreference' in a[1]&&!c.seen){c.seen=1;if(made++<${limit}){const x=c.getExtension('WEBGL_lose_context');setTimeout(()=>x.loseContext(),0)}}
      return c}}`;
  await Promise.all([1, 99].map(async limit => {
    const { page } = await open(t, { init: init(limit) });
    await enter(page);
    if (limit === 1) { await ready(page, 'mechanic', 40000); assert.ok(await page.evaluate(() => made) >= 2); fine(await look(page)); return; }
    await page.waitForSelector('#bootReload', { timeout: 50000 });
    const made = await page.evaluate(() => window.made); await page.waitForTimeout(2500);
    assert.equal(await page.evaluate(() => window.made), made); assert.ok(made <= 3, String(made));
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.getElementById('bootReload').click())]);
    await page.waitForFunction(() => !document.getElementById('scr-title').classList.contains('hidden'));
  }));
});

test('重新整理時網頁還沒讀完就先接回上一局：不出錯，照樣站回遊戲裡', { timeout: 60000 }, async t => {
  const { page } = await open(t), errors = [];
  await enter(page); await ready(page);
  page.on('pageerror', e => errors.push(e.message));
  /* 最後一支程式慢 6 秒才到：引擎要等網頁讀完才建畫布，續玩卻已經開始 */
  await page.route('**/pwa.js*', async route => { await new Promise(done => setTimeout(done, 6000)); await route.fallback(); });
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => typeof phaserGame !== 'undefined' && !!phaserGame && !phaserGame.canvas && document.readyState === 'loading', null, { timeout: 20000 });
  await ready(page, 'mechanic', 30000); fine(await look(page));
  assert.deepEqual(errors, []);
});

test('網頁讀很久（超過卡住的判定時間）也只有一張畫布，換過角色再進也一樣', { timeout: 90000 }, async t => {
  const { page } = await open(t), errors = [];
  await enter(page); await ready(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/pwa.js*', async route => { await new Promise(done => setTimeout(done, 16000)); await route.fallback(); });
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => typeof phaserGame !== 'undefined' && !!phaserGame && !phaserGame.isBooted && document.readyState === 'loading', null, { timeout: 20000 });
  await page.evaluate(() => startExplore(true)); /* 等不及又按一次 */
  await ready(page, 'mechanic', 45000); await page.waitForTimeout(1500); fine(await look(page));
  assert.deepEqual(errors, []);
});
