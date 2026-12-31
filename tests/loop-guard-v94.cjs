/* v94.2 倒下死當：起身發生在「這一格算到一半」時，場景被當場拆掉，同一格後面的程式出錯，整個遊戲就停住。
   這裡真的在空中倒下、倒下時按鍵跳過，再看遊戲是不是還在走；另外驗單格出錯與一直沒起來的保險。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, job, { viewport = { width: 1280, height: 720 }, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await (await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.waitForFunction(() => battleScene.textures.exists(battleScene.cfg.sheet + '-down'), null, { timeout: 30000 });
  return { page, errors };
}
const enter = async (page, key) => {
  await page.evaluate(k => Zones.enter(k, ''), key);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.dead && !enteringExplore, key, { timeout: 30000 });
};
const lampAt = (page, key) => page.evaluate(k => { Castle.world().savepoint = { kind: 'lamp', zone: Castle.zoneOf(k), room: k }; }, key);
/* 遊戲還在走：畫面格數一直增加、人動得了 */
const alive = async (page, key, label) => {
  await page.waitForFunction(k => { const s = battleScene; return s?.quest?.key === k && !s.dead && s.hero?.body && s.sys.isActive(); }, key, { timeout: 12000 })
    .catch(async () => assert.fail(label + ' 沒有回到存檔點：' + JSON.stringify(await page.evaluate(() => ({ dead: battleScene?.dead, room: battleScene?.quest?.key, frame: phaserGame.loop.frame })))));
  const from = await page.evaluate(() => phaserGame.loop.frame);
  await page.waitForFunction(f => phaserGame.loop.frame > f + 10, from, { timeout: 5000 }).catch(() => assert.fail(label + ' 遊戲停住了'));
};

for (const [job, opt] of [['builder', {}], ['mechanic', { viewport: { width: 844, height: 390 }, touch: true }], ['appraiser', {}]])
  test(job + '：在空中倒下、倒下馬上按鍵跳過，都回得到存檔點，遊戲不會停住', { timeout: 180000 }, async t => {
    const { page, errors } = await open(t, job);
    /* 按鍵跳過的三條：三個條件要同時湊齊才會停住（起身在一格裡、存檔點那間還有圖要載、同一格剛好畫飛彈尾焰），所以每條的存檔點都沒去過 */
    for (const [room, lamp, rise, skip] of [['sort-1', 'reply-5', 0, true], ['map-1', 'giant-1', -520, true], ['square', 'frames-1', 0, true], ['hall-1', 'hall-r1', -520, false], ['ch1-boss', 'stack-1', -520, false]]) {
      const label = `${room}→${lamp}${rise ? ' 空中' : ''}${skip ? ' 按鍵跳過' : ''}`;
      await page.evaluate(k => { Zones.enter(k, ''); }, room);
      await page.waitForFunction(k => battleScene?.quest && (battleScene.quest.key === k || battleScene.quest.id === k) && battleScene.hero?.body?.blocked.down && !battleScene.dead && !enteringExplore, room, { timeout: 30000 });
      await lampAt(page, lamp);
      /* 條件有沒有湊齊要記下來，沒湊齊就代表這條測試沒測到 */
      await page.evaluate(v => {
        const s = battleScene, step = HeroDown.step, load = s.load.start; window.__inStep = window.__loading = false;
        s.load.start = function (...a) { if (s.sys.settings.status === Phaser.Scenes.LOADING) window.__loading = true; return load.apply(this, a); };
        HeroDown.step = function (scene, time) { const had = !!scene.downed?.then; if (had) scene.fxLastTrail = -1e9; step.call(this, scene, time); if (had && !scene.downed?.then) window.__inStep = true; };
        window.__undo = () => { HeroDown.step = step; s.load.start = load; };
        if (v) { s.hero.setPosition(s.hero.x, s.hero.y - 6); s.hero.setVelocityY(v); }
        s.invulnUntil = 0; s.die();
      }, rise);
      /* 一直按到遊戲收下為止：收下的那一刻人還沒躺好，起身就一定排到之後某一格裡面 */
      if (skip) await page.evaluate(() => new Promise(done => {
        const s = battleScene, tap = () => { if (battleScene !== s || !s.downed || s.downed.then) return done(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z' })); requestAnimationFrame(tap); }; tap();
      }));
      await alive(page, lamp, label);
      const inStep = await page.evaluate(() => { window.__undo(); return [window.__inStep, window.__loading]; });
      if (skip) assert.deepEqual(inStep, [true, true], label + '：起身要在一格裡面發生，而且新房間還有圖要載');
    }
    assert.deepEqual(errors, []);
  });

test('單獨一格出錯只丟掉那一格；連續出錯會自己重建畫面，不會停住', { timeout: 120000 }, async t => {
  const { page, errors } = await open(t, 'builder');
  await enter(page, 'hall-r1');
  await page.evaluate(() => { const s = battleScene, old = s.fxUpdate; s.fxUpdate = function () { s.fxUpdate = old; throw new Error('試壞一格'); }; });
  const from = await page.evaluate(() => phaserGame.loop.frame);
  await page.waitForFunction(f => phaserGame.loop.frame > f + 20, from, { timeout: 5000 });
  assert.deepEqual(errors, ['試壞一格'], '錯誤要報得出來');
  const same = await page.evaluate(() => { window.__game = phaserGame; const s = battleScene; s.fxUpdate = () => { throw new Error('一直壞'); }; return s.quest.key; });
  await page.waitForFunction(k => phaserGame && phaserGame !== window.__game && battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down, same, { timeout: 30000 });
  assert.deepEqual(errors, ['試壞一格', '一直壞'], '同一句不可以洗版');
});

test('倒下後沒有人叫他起來：七秒後自己起來；開著選單的時間不算', { timeout: 90000 }, async t => {
  const { page, errors } = await open(t, 'appraiser');
  await enter(page, 'hall-1'); await lampAt(page, 'hall-r1');
  await page.evaluate(() => { const fall = SaveLamp.fall; SaveLamp.fall = () => { SaveLamp.fall = fall; }; battleScene.invulnUntil = 0; battleScene.die(); });
  await page.waitForFunction(() => LoopGuard.downFor > 3000, null, { timeout: 15000 });
  await page.evaluate(() => pauseExplore());
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => [battleScene.dead, LoopGuard.downFor]), [true, 0], '開著選單時不計時');
  await page.evaluate(() => resumeExplore());
  await alive(page, 'hall-r1', '沒有人叫他起來');
  assert.deepEqual(errors, []);
});

/* 起身或換場做到一半出錯：下一格也不會好，要馬上重建，不能讓人一直躺著或房間沒建完 */
const rebuilt = async (page, label) => {
  await page.waitForFunction(() => phaserGame && phaserGame !== window.__game && battleScene?.quest && !battleScene.dead && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 })
    .catch(() => assert.fail(label + '：沒有重建'));
  const from = await page.evaluate(() => phaserGame.loop.frame);
  await page.waitForFunction(f => phaserGame.loop.frame > f + 10, from, { timeout: 5000 }).catch(() => assert.fail(label + '：遊戲停住了'));
};
const BREAK = {
  '起身時出錯': () => { SaveLamp.respawn = window.__once(SaveLamp, 'respawn'); battleScene.invulnUntil = 0; battleScene.die(); },
  '七秒保險去起身時出錯': () => { SaveLamp.respawn = window.__once(SaveLamp, 'respawn'); SaveLamp.fall = window.__once(SaveLamp, 'fall', true); battleScene.invulnUntil = 0; battleScene.die(); },
  '換場時新房間建到一半出錯': () => { const s = battleScene; s.create = window.__once(s, 'create'); Zones.enter('sort-1', ''); },
  '一格裡換場、舊房間收到一半出錯': () => { const s = battleScene; s.events.once('shutdown', () => { throw new Error('試壞'); }); const f = s.fxUpdate; s.fxUpdate = function () { s.fxUpdate = f; phaserGame.scene.start(s.sys.settings.key, s.cfg); }; }
};
for (const [label, breakIt] of Object.entries(BREAK))
  test(label + '：馬上重建畫面，不會停住也不會一直躺著', { timeout: 90000 }, async t => {
    const { page, errors } = await open(t, 'builder');
    await enter(page, 'hall-1'); await lampAt(page, 'hall-r1');
    await page.evaluate(() => {
      window.__game = phaserGame;
      /* 只壞一次；quiet＝什麼都不做，不丟例外 */
      window.__once = (o, k, quiet) => { const old = o[k]; return function () { o[k] = old; if (!quiet) throw new Error('試壞'); }; };
    });
    await page.evaluate(breakIt);
    await rebuilt(page, label);
    assert.deepEqual(errors, ['試壞'], '錯誤要報得出來，而且只報一次');
  });

test('重建兩次還是每格都壞：停下來留「重新整理」按鈕，不再洗版', { timeout: 90000 }, async t => {
  const { page, errors } = await open(t, 'builder');
  await page.evaluate(() => { BattleScene.prototype.fxUpdate = () => { throw new Error('怎樣都壞'); }; });
  await page.waitForFunction(() => LoopGuard.gaveUp, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  assert.ok(await page.locator('#bootReload').count(), '「重新整理」按鈕要留著');
  assert.ok(errors.length <= 4, '報了 ' + errors.length + ' 次');
});

/* 兩層修法各自都要擋得住：只靠其中一層也不能停住 */
test('一格算到一半換場：排到這一格算完才換，同一格後面的程式還碰得到舊房間', { timeout: 60000 }, async t => {
  const { page, errors } = await open(t, 'builder');
  await enter(page, 'hall-1');
  await page.evaluate(() => {
    const s = battleScene, old = s.fxUpdate;
    s.fxUpdate = function (...a) {
      s.fxUpdate = old; phaserGame.scene.start(s.sys.settings.key, s.cfg);
      window.__mid = [!!phaserGame.guardNext, !!s.hero?.body, s.sys.isActive()]; /* 還沒拆 */
      return old.apply(this, a);
    };
  });
  await page.waitForFunction(() => window.__mid && !phaserGame.guardNext && battleScene?.hero?.body?.blocked.down, null, { timeout: 15000 });
  assert.deepEqual(await page.evaluate(() => window.__mid), [true, true, true]);
  assert.deepEqual(errors, []);
});
