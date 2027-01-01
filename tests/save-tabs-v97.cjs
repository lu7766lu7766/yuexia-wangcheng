/* v97 兩個分頁在同一瞬間存檔不可以互蓋。兩條都刻意卡住先寫的那一頁，控制先後：
   自動存檔：讀完版次、還沒寫出去時，另一頁剛好也要寫。紀錄格：覆蓋的確認框還開著時，另一頁存了檔。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const errors = [];
  const tab = async () => {
    const page = await ctx.newPage(); page.asked = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => { page.asked.push(d.message()); return d.accept(); });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      if (url.pathname === '/hold') { await page.gate(); return route.fulfill({ body: 'ok' }); }
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    await page.evaluate(() => { TRIAL.on = AIR_JUMP.trial = false; FOES.off = true; });
    return page;
  };
  t.after(() => assert.deepEqual(errors, []));
  const page = await tab(); page.newTab = tab; return page;
}
const ready = (page, key = 'trunk-hall') => page.waitForFunction(k => battleScene?.sys.isActive() && battleScene.quest?.key === k && !battleScene.quest.busy && !enteringExplore && battleScene.hero?.body.blocked.down, key, { timeout: 30000 });
async function play(page) {
  await page.evaluate(async () => { await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await ready(page);
}
const enter = async (page, key) => { await page.evaluate(k => Zones.enter(k), key); await ready(page, key); };
/* 無頭瀏覽器的每個分頁都說自己有焦點：這裡指定誰才是玩家正在看的 */
const look = (page, on) => page.evaluate(v => { document.hasFocus = () => v; dispatchEvent(new Event(v ? 'focus' : 'blur')); }, on);
const autoKeys = page => page.evaluate(() => readAuto().data.classes[S.cls].castle.zones['pro-01']?.keys || []);
const giveKey = page => page.evaluate(() => { const w = zoneWorld('pro-01'); w.solved.push('bridge'); w.seen.push('bridge', 'court'); w.keys.push('moon'); save(true); });

test('自動存檔：一頁讀完版次還沒寫完時，另一頁的定時寫入要排在後面，不可以兩頁都寫、後寫的蓋掉先寫的', { timeout: 150000 }, async t => {
  const a = await open(t); await play(a); await enter(a, 'trunk-upper'); await a.evaluate(() => flushAuto()); await look(a, false);
  const b = await a.newTab(); await b.evaluate(() => loadAuto()); await ready(b, 'trunk-upper'); await b.waitForTimeout(2000);
  await b.evaluate(() => { save(); flushAuto(); }); await look(b, false);
  await look(a, true); await a.waitForTimeout(2000); await ready(a, 'trunk-upper'); await look(a, false);
  for (const p of [a, b]) await p.evaluate(() => {
    flushAuto(); window.__wrote = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === AUTO_STORE) window.__wrote++; return set.call(this, k, v); };
  });
  await b.waitForTimeout(1000);
  assert.deepEqual(await b.evaluate(() => [autoBehind(), S.run]), [false, await a.evaluate(() => S.run)], '兩頁玩的是同一局、都是最新的');
  let release, held; const holding = new Promise(r => held = r), gate = new Promise(r => release = r);
  a.gate = () => { held(); return gate; };
  await a.evaluate(() => {
    zoneWorld('pro-01').keys.push('moon');
    const real = slotOf; /* 版次已經讀完、還沒寫出去的那一刻停住 */
    slotOf = (...args) => { slotOf = real; const x = new XMLHttpRequest(); x.open('GET', '/hold', false); x.send(); return real(...args); };
    queueAuto();
  });
  await holding;
  await b.evaluate(() => { zoneWorld('pro-01').keys.push('bell'); queueAuto(); });
  await new Promise(r => setTimeout(r, 2500));
  release();
  await new Promise(r => setTimeout(r, 2500));
  assert.deepEqual([await a.evaluate(() => __wrote), await b.evaluate(() => __wrote)], [1, 0], '後到的那一頁看得到先寫的版次，就不寫');
  assert.deepEqual(await autoKeys(b), ['moon']);
  assert.equal(await b.evaluate(() => autoBehind()), true, '後到的那一頁知道自己比較舊，回到它時會接上');
});

test('紀錄格：覆蓋的確認框開著時另一頁存了別格，兩格都要在；那一格被換掉就再問一次', { timeout: 150000 }, async t => {
  const a = await open(t); await play(a);
  await a.evaluate(() => saveToSlot(0));
  await a.evaluate(() => { S.slot = -1; save(); }); /* 第 1 格當成別局的：再存要先問 */
  const b = await a.newTab(); await b.evaluate(() => newAdventure()); await play(b);
  const dialogs = []; a.removeAllListeners('dialog'); a.on('dialog', d => dialogs.push(d));
  const asked = async n => { for (let i = 0; i < 100 && dialogs.length < n; i++) await new Promise(r => setTimeout(r, 100)); assert.equal(dialogs.length, n, '第 ' + n + ' 次確認'); };
  const notes = () => b.evaluate(() => readSlots().map(s => s && s.data.run));
  const runA = await a.evaluate(() => S.run), runB = await b.evaluate(() => S.run);

  await a.evaluate(() => { S.hero.xp += 1; setTimeout(() => saveToSlot(0), 0); });
  await asked(1);
  await b.evaluate(() => saveToSlot(1));
  await dialogs[0].accept();
  await new Promise(r => setTimeout(r, 1500));
  assert.deepEqual((await notes()).slice(0, 2), [runA, runB], '另一頁剛存的第 2 格不可以不見');

  await a.evaluate(() => { S.slot = -1; setTimeout(() => saveToSlot(0), 0); });
  await asked(2);
  await b.evaluate(() => { S.slot = -1; setTimeout(() => saveToSlot(0), 0); });
  await new Promise(r => setTimeout(r, 1500)); /* 另一頁（確認框一律按確定）把第 1 格換掉 */
  assert.equal((await notes())[0], runB);
  await dialogs[1].accept();
  await asked(3); /* 看到的那一筆已經不是原本那一筆：要再問，不能直接蓋 */
  await dialogs[2].dismiss();
  await new Promise(r => setTimeout(r, 1000));
  assert.equal((await notes())[0], runB, '按取消就留著另一頁那一筆');
});
