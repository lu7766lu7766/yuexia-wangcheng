const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const shotsDir = process.env.V48_SHOTS || '';
function saveShot(page, name) {
  if (!shotsDir) return Promise.resolve();
  fs.mkdirSync(shotsDir, { recursive: true });
  return page.screenshot({ path: path.join(shotsDir, name) });
}

async function openApp(t, query = '', viewport = { width: 1280, height: 720 }, mobile = false) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport, hasTouch: mobile, isMobile: mobile, timezoneId: 'Asia/Taipei'
  });
  await page.addInitScript(() => {
    if (window.top !== window || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register = async () => {
      throw new DOMException('disabled for routed test', 'NotAllowedError');
    };
  });
  const errors = [];
  const dialogs = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('dialog', d => { dialogs.push(d.message()); return d.dismiss(); });
  t.after(() => {
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    return route.fulfill({ path: path.join(__dirname, '..', file) });
  });
  await page.goto('http://localhost/' + query);
  await page.waitForFunction(() => preloadState.done);
  return page;
}

test('v48 五房完整互動流程（刻意答錯→具體回饋→連錯2次自動浮提示一→提示二/三→通關）', { timeout: 120000 }, async t => {
  const p = await openApp(t);
  await p.evaluate(() => { S.calmMode = true; S.tutorialDone = true; startGame(); });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down);

  // --- pro-01 城門 ---
  await p.evaluate(() => openRoom('pro-01'));
  await p.locator('.ls-choice-card').first().click();
  await p.locator('.ls-nav-btn.primary').click(); // Step 1 -> 2
  // 連錯 2 次自動浮出提示一並可解鎖提示二、三
  await p.locator('[data-item="calc"]').click();
  await p.locator('[data-bucket="remote"]').click();
  assert.match(await p.locator('.ls-feedback').textContent(), /不需要連網/);
  await p.locator('[data-item="calc"]').click();
  await p.locator('[data-bucket="remote"]').click();
  assert.equal(await p.locator('.ls-hint-out').isVisible(), true);
  assert.match(await p.locator('.ls-hint-out').textContent(), /提示一：看哪裡/);
  await p.locator('[data-hint-idx="1"]').click();
  assert.match(await p.locator('.ls-hint-out').textContent(), /提示二：怎麼想/);
  await p.locator('[data-hint-idx="2"]').click();
  assert.match(await p.locator('.ls-hint-out').textContent(), /提示三：看一次/);
  // 分類 6 張卡
  for (const [id, target] of [['video','remote'],['weather','remote'],['chat','remote'],['calc','local'],['torch','local'],['photo','local']]) {
    await p.locator(`[data-item="${id}"]`).click();
    await p.locator(`[data-bucket="${target}"]`).click();
  }
  assert.match(await p.locator('.ls-feedback').textContent(), /6 張卡片全部歸類正確/);
  await p.locator('.ls-nav-btn.primary').click(); // Step 2 -> 3
  // 點亮城門火炬
  for (const id of ['map', 'media', 'msg']) {
    await p.locator(`[data-app="${id}"]`).click();
    await p.locator(`[data-need="${id}"]`).click();
  }
  assert.equal(await p.locator('.ls-torch.is-lit').count(), 3);
  await saveShot(p, 'room-pro01.png');
  await p.locator('.ls-nav-btn.primary').click(); // Step 3 -> 4
  assert.match(await p.locator('.ls-reward-badge').textContent(), /見習建城師/);
  await p.locator('.ls-nav-btn.primary').click(); // 完成並點亮房間

  // --- pro-02 信使大廳 ---
  await p.evaluate(() => openRoom('pro-02'));
  const ch2 = p.locator('.ls-choice-card');
  await ch2.nth(0).click(); await ch2.nth(1).click();
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('[data-msg="req"]').click();
  await p.locator('[data-dir="to-client"]').click();
  assert.match(await p.locator('.ls-feedback').textContent(), /回程/);
  await p.locator('[data-msg="req"]').click();
  await p.locator('[data-dir="to-server"]').click();
  await p.locator('[data-msg="res"]').click();
  await p.locator('[data-dir="to-client"]').click();
  await saveShot(p, 'room-pro02.png');
  await p.locator('.ls-nav-btn.primary').click();
  for (const [id, val] of [['b1','req'],['b2','srv'],['b3','ok']]) {
    await p.locator(`[data-break="${id}"] [data-val="${val}"]`).click();
  }
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('.ls-nav-btn.primary').click(); // 2 房完成 -> 應提早解鎖狼遺物!
  assert.equal(await p.evaluate(() => relicUnlocked('wolf')), true, '完成 2 房應提早解鎖狼・疾行獸印');

  // --- pro-03 地圖室 ---
  await p.evaluate(() => openRoom('pro-03'));
  await p.locator('.ls-dns-btn').click();
  assert.match(await p.locator('.ls-dns-env').textContent(), /203\.0\.113\.10/);
  await p.locator('.ls-nav-btn.primary').click();
  for (const key of ['protocol', 'host', 'path', 'query']) {
    await p.locator(`[data-brush="${key}"]`).click();
    const toks = p.locator(`[data-part-key="${key}"]`);
    const n = await toks.count();
    for (let i = 0; i < n; i++) await toks.nth(i).click();
  }
  assert.match(await p.locator('.ls-feedback').textContent(), /3 個網址全部解剖完成/);
  await saveShot(p, 'room-pro03-url.png');
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('[data-fake-opt="real-prize"]').click();
  assert.match(await p.locator('.ls-feedback').textContent(), /prize\.example/);
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('.ls-nav-btn.primary').click();

  // --- pro-04 分揀室 ---
  await p.evaluate(() => openRoom('pro-04'));
  await p.locator('.ls-nav-btn.primary').click();
  // 先故意蓋錯一次檢查具體回饋
  await p.locator('[data-stamp="404"]').click();
  assert.match(await p.locator('.ls-feedback').textContent(), /404/);
  for (const code of ['200', '301', '403', '404', '500']) {
    await p.locator(`[data-stamp="${code}"]`).click();
  }
  assert.match(await p.locator('.ls-letter-text').textContent(), /全部 5 封狀況信/);
  await saveShot(p, 'room-pro04-sort.png');
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('[data-net="bad"]').click();
  await p.locator('[data-fix-path="/notice"]').click();
  assert.match(await p.locator('[data-net="bad"]').textContent(), /200/);
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('.ls-nav-btn.primary').click();

  // --- pro-05 回信室 ---
  await p.evaluate(() => openRoom('pro-05'));
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('[data-bug="closing"]').click();
  assert.match(await p.locator('.ls-feedback').textContent(), /<\/h1>/);
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('.ls-block-btn').nth(3).click(); // 範例一鍵填入
  assert.match(await p.locator('.ls-live-preview').textContent(), /星河見習生/);
  await saveShot(p, 'room-pro05-html.png');
  await p.locator('.ls-nav-btn.primary').click();
  assert.equal(await p.locator('.ls-bulletin-lit').textContent().then(t => /公告板重新亮起/.test(t)), true);
  // M3: 教師模式顯示「確認全班演練完成」與基本／挑戰任務（含 pro-02 / pro-03 / pro-05）
  assert.match(await p.locator('.ls-teacher-confirm-lbl').textContent(), /確認全班演練完成/);
  assert.match(await p.locator('.ls-teacher-tasks').textContent(), /基本任務/);
  assert.match(await p.locator('.ls-teacher-tasks').textContent(), /挑戰任務/);
  await p.locator('.ls-nav-btn.primary').click();

  assert.equal(await p.evaluate(() => S.lit.length), 5);
  // M3: 抽查 pro-02 與 pro-03 教師結尾頁亦顯示舊版基本／挑戰任務
  for (const rid of ['pro-02', 'pro-03']) {
    await p.evaluate(id => openRoom(id), rid);
    await p.locator('[data-step="3"]').click();
    assert.match(await p.locator('.ls-teacher-tasks').textContent(), /基本任務/, rid + ' 教師應可見基本任務');
    assert.match(await p.locator('.ls-teacher-tasks').textContent(), /挑戰任務/, rid + ' 教師應可見挑戰任務');
  }
});

test('v48 三階段互動 Boss（六步排序 -30 → 故障診斷 -30 → HTML 修復 -40）', { timeout: 120000 }, async t => {
  const p = await openApp(t);
  await p.evaluate(() => {
    S.calmMode = true; S.tutorialDone = true;
    S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'];
    S.boss = 100; S.bossSubmit = null;
    startGame();
  });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down);
  await p.evaluate(() => showBoss());

  // 階段 ①：六步排序 -30
  for (const s of ['輸入網址', '查 DNS', '送出請求', '伺服器處理', '回傳 HTML', '畫出畫面']) {
    await p.locator(`[data-seq="${s}"]`).click();
  }
  assert.equal(await p.evaluate(() => S.boss), 70);

  // 階段 ②：故障診斷 -30
  await p.locator('[data-boss-phase="1"]').click();
  await p.locator('[data-boss-diag="q1:ok"]').click();
  await p.locator('[data-boss-diag="q2:ok"]').click();
  assert.equal(await p.evaluate(() => S.boss), 40);

  // 階段 ③：HTML 修復封印 -40
  await p.locator('[data-boss-phase="2"]').click();
  await p.locator('[data-boss-html="ok"]').click();
  assert.equal(await p.evaluate(() => S.boss), 0);
  assert.equal(await p.evaluate(() => hasSeal()), true);
  assert.equal(await p.locator('.ls-boss-board.is-lit').isVisible(), true);
  await saveShot(p, 'room-boss.png');

  // M1: 重整後 Boss 互動階段與 HP 仍保留，不可重複扣血
  await p.evaluate(() => {
    S.boss = 70; S.bossStages = [0]; S.bossSubmit = null; save();
  });
  await p.reload();
  await p.waitForFunction(() => preloadState.done);
  await p.evaluate(() => { startGame(); showBoss(); });
  assert.equal(await p.evaluate(() => S.boss), 70);
  assert.deepEqual(await p.evaluate(() => S.bossStages), [0]);
  assert.match(await p.locator('[data-boss-phase="0"]').textContent(), /✓/);
  // 再點階段一也不會重複扣血
  for (const s of ['輸入網址', '查 DNS', '送出請求', '伺服器處理', '回傳 HTML', '畫出畫面']) {
    await p.locator(`[data-seq="${s}"]`).click();
  }
  assert.equal(await p.evaluate(() => S.boss), 70, '重整後不可重複扣除已完成的 Boss 階段一');

  // M1: CSV 匯出/匯入保留 Boss互動階段
  const [csvFile] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportCSV())]);
  const csvText = fs.readFileSync(await csvFile.path(), 'utf8');
  assert.match(csvText, /Boss互動階段,0/);

  // M1: 結算後若又完成互動階段，復原結算必須保留該互動扣血
  await p.evaluate(() => {
    S.boss = 100; S.bossStages = []; S.bossSubmit = null;
    $('submitRate').value = '50'; $('bossThreshold').value = '80';
    bossSubmit(); // 100 -> 50 (扣 50)
    showBoss();
  });
  assert.equal(await p.evaluate(() => S.boss), 50);
  for (const s of ['輸入網址', '查 DNS', '送出請求', '伺服器處理', '回傳 HTML', '畫出畫面']) {
    await p.locator(`[data-seq="${s}"]`).click();
  }
  assert.equal(await p.evaluate(() => S.boss), 20);
  await p.evaluate(() => bossUndoSubmit());
  assert.equal(await p.evaluate(() => S.boss), 70, '復原結算後應保留互動階段一扣除的 30 HP');
});

test('v48 學生模式獨立進度（不污染班級存檔/EXP/Boss HP）、XSS 零執行與手機橫式截圖', { timeout: 120000 }, async t => {
  const p = await openApp(t, '?mode=student&room=pro-03', { width: 844, height: 390 }, true);
  // 先預埋一份教師班級存檔，驗證學生模式絕不改動它
  const seed = { cls: '301', classes: { '301': { lit: ['pro-01'], exp: { 1: 5 }, boss: 85, log: [], clues: ['老師線索'], used: [], seatMin: 1, seatMax: 30, equipment: [], bossSubmit: null, relics: { wolf: false, mist: false, bat: false }, relicOverride: { wolf: null, mist: null, bat: null }, relicLevels: { wolf: 1, mist: 1, bat: 1 }, moonShards: 2, shardsCollected: [], bossShardGranted: false } } };
  await p.evaluate(data => localStorage.setItem('wangcheng', JSON.stringify(data)), seed);
  await saveShot(p, 'mobile-room-844x390.png');
  // 驗證學生模式完成 pro-03 不影響 wangcheng
  await p.locator('.ls-dns-btn').click();
  await p.locator('.ls-nav-btn.primary').click();
  for (const key of ['protocol', 'host', 'path', 'query']) {
    await p.locator(`[data-brush="${key}"]`).click();
    const toks = p.locator(`[data-part-key="${key}"]`);
    const n = await toks.count();
    for (let i = 0; i < n; i++) await toks.nth(i).click();
  }
  await p.locator('.ls-nav-btn.primary').click();
  await p.locator('[data-fake-opt="real-prize"]').click();
  await p.locator('.ls-nav-btn.primary').click();
  const afterTeacher = await p.evaluate(() => JSON.parse(localStorage.getItem('wangcheng')));
  const studentSave = await p.evaluate(() => JSON.parse(localStorage.getItem('yuexia-student-v1')));
  assert.deepEqual(afterTeacher, seed, '學生模式絕不能改動教師存檔 wangcheng');
  assert.ok(studentSave.completed.includes('pro-03'), '學生模式應寫入獨立 yuexia-student-v1');

  // M2: 學生模式 pro-01 跳點「通關領獎」必須被擋且不寫入完成；暖身連錯 2 次自動開提示一
  await p.goto('http://localhost/?mode=student&room=pro-01');
  await p.waitForFunction(() => !!window.LessonEngine);
  await p.evaluate(() => localStorage.removeItem('yuexia-student-v1'));
  await p.locator('[data-step="3"]').click();
  assert.equal(await p.locator('[data-step="0"].is-active').count(), 1, '不可直接跳到通關領獎');
  assert.equal(await p.evaluate(() => localStorage.getItem('yuexia-student-v1')), null, '未完成前不可寫入完成紀錄');
  await p.locator('.ls-choice-card').nth(1).click();
  await p.locator('.ls-choice-card').nth(1).click();
  assert.equal(await p.locator('.ls-hint-out').isVisible(), true, 'pro-01 暖身連錯 2 次應自動開啟提示一');
  assert.match(await p.locator('.ls-hint-out').textContent(), /提示一：看哪裡/);

  // pro-05 XSS 攔截驗證（沙盒 iframe 與羊皮紙 DOM 雙重零執行）＋ M2 刪除必填內容阻擋前進
  await p.goto('http://localhost/?mode=student&room=pro-05');
  await p.waitForFunction(() => !!window.LessonEngine);
  await p.locator('[data-step="1"]').click();
  await p.locator('[data-bug="closing"]').click();
  await p.locator('.ls-nav-btn.primary').click(); // -> step 2 HTML 工坊
  await p.locator('.ls-block-btn').nth(3).click();
  assert.equal(await p.locator('.ls-nav-btn.primary').isDisabled(), false, '填完必填 HTML 應可前進');
  await p.fill('#lessonCode', '');
  assert.equal(await p.locator('.ls-nav-btn.primary').isDisabled(), true, '清空必填 HTML 後應再次阻擋前進');
  await p.locator('[data-student-tab="sandbox"]').click();
  const payload = '<h1>安全測試</h1><script>window.__xss=1;alert(1)</script><img src=x onerror="window.__xss=2"><p>內文</p>';
  await p.fill('#code', payload);
  const srcdoc = await p.getAttribute('#prev', 'srcdoc');
  assert.equal(/<script|onerror|alert\(/i.test(srcdoc), false, 'iframe srcdoc 必須過濾 script/onerror');
  const domCheck = await p.evaluate(raw => {
    const box = document.createElement('div');
    const info = window.LessonEngine.renderSafeDom(raw, box);
    return { html: box.innerHTML, stripped: info.strippedDanger, xss: window.__xss || 0 };
  }, payload);
  assert.equal(domCheck.stripped, true);
  assert.equal(domCheck.xss, 0);
  assert.equal(/<script|onerror|<img/i.test(domCheck.html), false);
});

test('v48 長廊知識光環 Buff、怪物頭頂血條淡出、狼衝撞加成與戰鬥獎勵接續 Buff', { timeout: 120000 }, async t => {
  const p = await openApp(t, '', { width: 1280, height: 720 }, false);
  await p.evaluate(() => {
    S.calmMode = false; S.tutorialDone = true;
    S.lit = [];
    startGame();
  });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down && battleScene.mobs.getLength() >= 5);
  // M4: 經由真實 pro-01 通關流程觸發金色知識光環（確保門牌與光環主題一致）
  await p.evaluate(() => {
    const s = battleScene, mob = s.mobs.getChildren()[0];
    s.hero.setPosition(mob.x - 110, GROUND_Y).setVelocity(0, 0);
    s.syncHeroBody();
    s.cameras.main.centerOn(mob.x - 40, GROUND_Y - 120);
    openRoom('pro-01');
  });
  await p.locator('.ls-quick-btn').click();
  await p.waitForFunction(() => battleScene && battleScene.time.now < battleScene.knowledgeBuffUntil);
  const state = await p.evaluate(() => {
    const s = battleScene;
    const mob = s.mobs.getChildren()[0];
    s.cameras.main.centerOn(mob.x - 40, GROUND_Y - 120);
    s.damageMob(mob, 8, 1, false, 0);
    mob.setData('telegraphUntil', s.time.now + 320);
    mob.setTint(0xff8088);
    s.update(s.time.now, 16);
    const hb = mob.getData('hpBg'), wt = mob.getData('warnTxt');
    const topic = s.knowledgeBuffTopic;
    // 測試血條最後 500ms 淡出（模擬剩餘 200ms）
    const origUntil = mob.getData('hpUntil');
    mob.setData('hpUntil', s.time.now + 200);
    s.update(s.time.now, 16);
    const fadeAlpha = mob.getData('hpFill').alpha;
    mob.setData('hpUntil', origUntil);
    s.update(s.time.now, 16);
    // 測試狼 Lv1 衝撞受知識光環 +25% 加成（8 -> 10）
    s.form = '狼'; s.autoForm = { face: 1 };
    const beforeHp = mob.getData('hp');
    mob.setData('ramUntil', 0);
    s.hero.setPosition(mob.x - 10, mob.body.center.y);
    s.wolfRamCheck(s.time.now, mob.x - 30);
    const ramDealt = beforeHp - mob.getData('hp');
    s.form = '人'; s.autoForm = null;
    s.hero.setPosition(mob.x - 110, GROUND_Y).setVelocity(0, 0);
    s.syncHeroBody();
    return {
      auraVis: s.knowledgeAura.visible,
      buffActive: s.time.now < s.knowledgeBuffUntil,
      hpBarVis: hb.visible,
      hpBarWidth: hb.width,
      warnVis: wt.visible,
      goalText: $('hudGoal').textContent,
      topic,
      fadeAlpha,
      ramDealt
    };
  });
  assert.equal(state.auraVis, true);
  assert.equal(state.buffActive, true);
  assert.equal(state.hpBarVis, true);
  assert.equal(state.hpBarWidth, 46);
  assert.equal(state.warnVis, true);
  assert.match(state.goalText, /知識之力/);
  assert.equal(state.topic, '誰在向遠方要東西', '知識光環主題應與實際通關房間 pro-01 相符');
  assert.ok(state.fadeAlpha > 0 && state.fadeAlpha < 0.6, '血條在最後 500ms 應平滑淡出，目前 alpha=' + state.fadeAlpha);
  assert.equal(state.ramDealt, 10, '狼 Lv1 衝撞在知識光環期間應造成 8×1.25=10 傷害');
  await saveShot(p, 'corridor-buff-and-hp.png');

  // M4: 首次完成房間選擇「進戰鬥獎勵」仍須啟動 20s 知識光環
  await p.evaluate(() => openRoom('pro-02'));
  await p.locator('.ls-quick-sub').click();
  await p.waitForFunction(() => battleScene?.mode === 'battle' && battleScene.knowledgeBuffUntil > battleScene.time.now);
  assert.equal(await p.evaluate(() => battleScene.knowledgeAura.visible), true, '進戰鬥獎勵時仍應啟動金色知識光環');
});
