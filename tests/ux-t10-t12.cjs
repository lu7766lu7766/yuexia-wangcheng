/* T-10 / T-11 / T-12 回歸測試：
   - T-12：#mapRosterBtn 與 #replyChaseBtn 在開啟地圖／裝備／選單／對話時完全隱藏，名冊彈窗附用途說明
   - T-11：map-1 說明名冊用途、map-2 移除「左上角」、金色脈動提醒、伏擊清完與送錯站提醒、map-3 提示查名冊
   - T-10：sort-9 骨頭總管恢復「看線索」鈕、四色選項附副標、首錯即給分揀長口訣＋分揀帶機關對照、零網頁名詞 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOT_DIR = process.env.UX_SHOT_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
const shot = (page, name) => SHOT_DIR ? page.screenshot({ path: path.join(SHOT_DIR, name) }) : Promise.resolve();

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
  await page.evaluate(async () => {
    TRIAL.on = false; AIR_JUMP.trial = false;
    await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob('builder'); startGame();
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'trunk-hall' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}

async function go(page, key, at = '') {
  await page.evaluate(([k, a]) => { if (battleScene.quest) battleScene.quest.old = true; Zones.enter(k, a); }, [key, at]);
  await page.waitForFunction(k => battleScene?.quest && !battleScene.quest.old && battleScene.quest.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy && !enteringExplore, key, { timeout: 30000 });
}

test('T-12：名冊鈕與追逐鈕掛在 #scr-game，開地圖／裝備／選單時隱藏且零重疊，彈窗附用途說明', { timeout: 120000 }, async t => {
  for (const [w, h, touch] of [[1280, 720, false], [844, 390, true], [667, 375, true]]) {
    const page = await open(t, { viewport: { width: w, height: h }, touch });
    await go(page, 'map-2');
    await page.waitForTimeout(250);
    const mount = await page.evaluate(() => {
      const btn = document.getElementById('mapRosterBtn');
      return { inGame: btn?.parentElement?.id === 'scr-game', z: btn ? getComputedStyle(btn).zIndex : '' };
    });
    assert.equal(mount.inGame, true, `${w}×${h} 名冊鈕應掛於 #scr-game`);
    assert.equal(mount.z, '9', `${w}×${h} 名冊鈕 z-index 應為 9`);
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), true);

    await page.click('#btnMap');
    await page.waitForFunction(() => document.getElementById('scr-game').classList.contains('hidden'));
    await page.waitForTimeout(200);
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), false, `${w}×${h} 開啟地圖時名冊鈕必須隱藏`);
    const openBlocked = await page.evaluate(() => { MapRosterUI.open(); return MapRosterUI.isOpen(); });
    assert.equal(openBlocked, false, `${w}×${h} 非探索畫面不可開名冊彈窗`);
    if (w === 844) await shot(page, 'map-castle-844x390.png');
    await page.evaluate(() => closeTools());
    await page.waitForFunction(() => !document.getElementById('scr-game').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), true, `${w}×${h} 關回探索後名冊鈕須恢復`);

    await page.click('#btnEquip');
    await page.waitForFunction(() => document.getElementById('scr-game').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), false, `${w}×${h} 開啟裝備時名冊鈕必須隱藏`);
    await page.evaluate(() => closeTools());
    await page.waitForFunction(() => !document.getElementById('scr-game').classList.contains('hidden'));

    await page.click('#btnMenu');
    await page.waitForFunction(() => !document.getElementById('pausePanel').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), false, `${w}×${h} 開啟選單時名冊鈕必須完全隱藏`);
    const blockedMenu = await page.evaluate(() => { MapRosterUI.open(); return MapRosterUI.isOpen(); });
    assert.equal(blockedMenu, false, `${w}×${h} 開啟選單時不可開名冊彈窗`);
    await page.evaluate(() => closeMenu());
    await page.waitForFunction(() => document.getElementById('pausePanel').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), true, `${w}×${h} 關回選單後名冊鈕須恢復`);

    /* 開啟設定與說明覆蓋視窗時也必須完全隱藏 */
    await page.evaluate(() => openSettings());
    await page.waitForFunction(() => !document.getElementById('settingsPanel').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), false, `${w}×${h} 開啟設定時名冊鈕必須完全隱藏`);
    await page.evaluate(() => closeSettings());
    await page.evaluate(() => toggleHelp(true));
    await page.waitForFunction(() => !document.getElementById('helpPanel').classList.contains('hidden'));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), false, `${w}×${h} 開啟說明時名冊鈕必須完全隱藏`);
    await page.evaluate(() => toggleHelp(false));
    assert.equal(await page.locator('#mapRosterBtn').isVisible(), true, `${w}×${h} 關回說明後名冊鈕須恢復`);

    /* 各板名冊彈窗皆須含「對照表」說明 */
    if (w === 844) {
      await page.click('#mapRosterBtn');
      await page.waitForFunction(() => MapRosterUI.isOpen());
      const what2 = await page.textContent('#mapRosterModal .mr-what');
      assert.ok(what2 && what2.includes('對照表'), 'map-2 名冊彈窗缺用途說明');
      await shot(page, 'map-2-roster-844x390.png');
      await page.click('#mapRosterModal .mr-close');
      await page.waitForFunction(() => !MapRosterUI.isOpen());

      for (const rm of ['map-4', 'map-5', 'map-8']) {
        await go(page, rm);
        await page.click('#mapRosterBtn');
        await page.waitForFunction(() => MapRosterUI.isOpen());
        const txt = await page.textContent('#mapRosterModal .mr-what');
        assert.ok(txt && txt.includes('對照表'), `${rm} 名冊彈窗缺用途說明`);
        await page.click('#mapRosterModal .mr-close');
      }

      /* reply-8 追逐鈕開地圖時也要隱藏 */
      await go(page, 'reply-8');
      await page.waitForTimeout(200);
      const rcMount = await page.evaluate(() => {
        const el = document.getElementById('replyChaseBtn');
        return { inGame: el?.parentElement?.id === 'scr-game', z: el ? getComputedStyle(el).zIndex : '' };
      });
      assert.equal(rcMount.inGame, true, '追逐鈕應掛於 #scr-game');
      assert.equal(rcMount.z, '9', '追逐鈕 z-index 應為 9');
      assert.equal(await page.locator('#replyChaseBtn').isVisible(), true);
      await page.click('#btnMap');
      await page.waitForFunction(() => document.getElementById('scr-game').classList.contains('hidden'));
      assert.equal(await page.locator('#replyChaseBtn').isVisible(), false, '開啟地圖時追逐鈕必須隱藏');
      await page.evaluate(() => closeTools());
      await page.waitForFunction(() => !document.getElementById('scr-game').classList.contains('hidden'));
      await page.click('#btnMenu');
      await page.waitForFunction(() => !document.getElementById('pausePanel').classList.contains('hidden'));
      assert.equal(await page.locator('#replyChaseBtn').isVisible(), false, '開啟選單時追逐鈕必須完全隱藏');
      await page.evaluate(() => closeMenu());
      await page.waitForFunction(() => document.getElementById('pausePanel').classList.contains('hidden'));
      assert.equal(await page.locator('#replyChaseBtn').isVisible(), true, '關回選單後追逐鈕須恢復');
    }
  }

  /* P1-01：手機名冊觸控未被全域 touchmove 攔截，且固定關閉鈕、最後一列與 map-4 房間代碼完整可見／可捲動 */
  for (const [w, h, rm] of [[844, 390, 'map-2'], [667, 375, 'map-2'], [568, 320, 'map-4']]) {
    const page = await open(t, { viewport: { width: w, height: h }, touch: true });
    await go(page, rm);
    await page.click('#mapRosterBtn');
    await page.waitForFunction(() => MapRosterUI.isOpen());
    const chk = await page.evaluate(() => {
      const body = document.querySelector('#mapRosterModal .mr-body');
      const closeBtn = document.querySelector('#mapRosterModal .mr-close');
      const touchEvt = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
      body.dispatchEvent(touchEvt);
      const prev = body.scrollTop;
      body.scrollTop = body.scrollHeight;
      const bodyRect = body.getBoundingClientRect();
      const closeRect = closeBtn.getBoundingClientRect();
      const rows = [...document.querySelectorAll('#mapRosterModal .mr-row')];
      const lastRect = rows.at(-1)?.getBoundingClientRect();
      const subRect = document.querySelector('#mapRosterModal .mr-sub')?.getBoundingClientRect();
      return {
        prevented: touchEvt.defaultPrevented,
        maxScroll: body.scrollHeight - body.clientHeight,
        scrolled: body.scrollTop >= prev,
        closeVisible: closeRect.top >= 0 && closeRect.bottom <= innerHeight,
        lastVisibleAfterScroll: !!lastRect && lastRect.bottom <= bodyRect.bottom + 2,
        subVisibleAfterScroll: !subRect || subRect.bottom <= bodyRect.bottom + 2
      };
    });
    assert.equal(chk.prevented, false, `${w}×${h} ${rm} 名冊內容 touchmove 不可被全域攔截`);
    assert.equal(chk.closeVisible, true, `${w}×${h} ${rm} 關閉鈕須固定在可視範圍內`);
    assert.equal(chk.lastVisibleAfterScroll, true, `${w}×${h} ${rm} 捲到底後最後一列須完整可見`);
    assert.equal(chk.subVisibleAfterScroll, true, `${w}×${h} ${rm} 房間代碼須完整可見`);
    if (w === 844 || w === 568) await shot(page, `roster-${rm}-${w}x${h}.png`);
    await page.click('#mapRosterModal .mr-close');
  }
});

test('T-11：map-1 說明名冊用途，map-2 去除左上角誤導、金色脈動、伏擊後與送錯站提醒，map-3 提示查名冊', { timeout: 120000 }, async t => {
  const page = await open(t, { viewport: { width: 844, height: 390 }, touch: true });
  const copy = await page.evaluate(() => {
    const npc = ZONES.rooms['map-1'].things.find(x => x.id === 'npc');
    const m2 = ZONES.rooms['map-2'], m3 = ZONES.rooms['map-3'];
    return {
      npcLines: npc.lines.join(' '),
      m2Intro: typeof m2.intro === 'function' ? m2.intro() : m2.intro,
      m2Hints: m2.hints.map(h => h.text).join(' '),
      m3Intro: m3.intro,
      m3Hint0: m3.hints[0].text
    };
  });
  assert.ok(copy.npcLines.includes('名冊') && copy.npcLines.includes('只寫號碼'), 'map-1 NPC 應說明名冊用途');
  assert.ok(!copy.m2Intro.includes('左上角') && !copy.m2Hints.includes('左上角'), 'map-2 不可出現「左上角」');
  assert.ok(copy.m2Intro.includes('名冊') && copy.m2Hints.includes('名冊'), 'map-2 應指引點名冊');
  assert.ok(copy.m3Intro.includes('名冊') && copy.m3Hint0.includes('名冊'), 'map-3 應提示查名冊');

  await go(page, 'map-2');
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => document.getElementById('mapRosterBtn').classList.contains('mr-pulse')), true, '未開過名冊進 map-2 須有脈動提醒');
  assert.ok(!(await page.textContent('#tutorialMsg')).includes('左上角'), '畫面提示不可出現「左上角」');
  await shot(page, 'map-2-mobile-844x390.png');

  /* 送錯站提醒包含「點「名冊」核對號碼」 */
  const wrongMsg = await page.evaluate(() => {
    const q = battleScene.quest, st = q.puzzle.host.state;
    const targetNo = PuzzleRails.NUMBER_SETS[st.setIndex || 0].cities['白塔城'];
    const graph = PuzzleRails.ROOM_GRAPHS[2];
    const wrongSt = Object.values(graph.nodes).find(n => n.kind === 'station' && PuzzleRails.NUMBER_SETS[st.setIndex || 0].cities[n.city] !== targetNo);
    q.puzzle.view.done({ outcome: 'wrong', stop: wrongSt.id, stationNo: PuzzleRails.NUMBER_SETS[st.setIndex || 0].cities[wrongSt.city], message: 'old' }, st);
    return document.getElementById('tutorialMsg').textContent;
  });
  assert.ok(wrongMsg.includes('點「名冊」核對號碼'), '送錯站應提醒查名冊：' + wrongMsg);

  /* 清完 map-2 進場伏擊後補提醒名冊 */
  await page.evaluate(() => {
    FOES.off = false;
    battleScene.quest.dispose();
    Zones.enter('map-2', '');
  });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-2' && !battleScene.quest.old && battleScene.mobs.getChildren().some(m => m.active && !m.getData('dead')), null, { timeout: 30000 });
  await page.evaluate(() => {
    for (const m of battleScene.mobs.getChildren()) m.setData('dead', true).setActive(false).setVisible(false);
    battleScene.quest.pendingEntryMobs = [];
  });
  await page.waitForFunction(() => document.getElementById('tutorialMsg').textContent.includes('打退怪物了！'), null, { timeout: 10000 });
  assert.ok((await page.textContent('#tutorialMsg')).includes('名冊'), '清完伏擊須提醒名冊');
  await page.evaluate(() => { FOES.off = true; });

  /* 點開名冊後脈動移除且 hasOpened 為真 */
  await page.click('#mapRosterBtn');
  await page.waitForFunction(() => MapRosterUI.isOpen());
  assert.equal(await page.evaluate(() => MapRosterUI.hasOpened()), true);
  assert.equal(await page.evaluate(() => document.getElementById('mapRosterBtn').classList.contains('mr-pulse')), false);
  await page.click('#mapRosterModal .mr-close');

  /* 已開過名冊後再進房與 hint 文案不再說「發亮的」 */
  const afterCopy = await page.evaluate(() => ({
    intro: ZONES.rooms['map-2'].intro(),
    hint0: battleScene.quest.hintText(ZONES.rooms['map-2'].hints[0])
  }));
  assert.ok(!afterCopy.intro.includes('發亮') && afterCopy.intro.includes('核對'), '開過名冊後 intro 應改為核對號碼：' + afterCopy.intro);
  assert.ok(!afterCopy.hint0.includes('發亮') && afterCopy.hint0.includes('核對'), '開過名冊後 hint 應改為核對號碼：' + afterCopy.hint0);
});

test('T-10：骨頭總管恢復看線索、四選項附顏色副標、首錯即給口訣與機關對照、零網頁名詞', { timeout: 120000 }, async t => {
  for (const [w, h, touch] of [[1280, 720, false], [844, 390, true]]) {
    const page = await open(t, { viewport: { width: w, height: h }, touch });
    await go(page, 'sort-9', 'back');
    await page.evaluate(() => {
      battleScene.quest.meetStatue();
      while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); }
    });
    await page.waitForFunction(() => QuestUi.mode === 'quiz');
    await page.waitForTimeout(200);

    const info = await page.evaluate(() => {
      const noteBtn = document.querySelector('#questUi .q-note');
      const subs = [...document.querySelectorAll('#questUi .q-step-opt .q-step-sub')].map(el => el.textContent);
      const box = document.querySelector('#questUi');
      const issues = [];
      for (const e of box.querySelectorAll('.q-step-opt, .q-note, .q-submit, .q-back')) {
        const r = e.getBoundingClientRect();
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) issues.push('overflow:' + e.textContent);
        if (e.scrollWidth > e.clientWidth + 1) issues.push('clipped:' + e.textContent);
      }
      return { hasNote: !!noteBtn && noteBtn.getClientRects().length > 0, subs, issues };
    });
    assert.equal(info.hasNote, true, `${w}×${h} 骨頭總管須有「看線索」鈕`);
    assert.equal(info.subs.length, 4, `${w}×${h} 四個選項皆須有副標`);
    for (const color of ['綠印', '藍印', '黃印', '紅印']) assert.ok(info.subs.some(s => s.includes(color)), '缺色標 ' + color);
    assert.deepEqual(info.issues, [], `${w}×${h} 考驗按鈕版面異常`);
    await shot(page, `sort-9-quiz-${w}x${h}.png`);

    if (w === 844) {
      await page.click('#questUi .q-note');
      const notesText = await page.textContent('#questUi .q-notes');
      for (const k of ['綠印（收到了）', '藍印（改送）', '黃印（查地址或資格）', '紅印（等修復）']) {
        assert.ok(notesText.includes(k), '線索缺 ' + k);
      }
      await shot(page, 'sort-9-notes-844x390.png');
      await page.click('#questUi .q-note');

      /* 第 1 次故意答錯並送出：須立即出現分揀長 .q-hint 與 .q-tie */
      await page.evaluate(() => {
        battleScene.quest.deal.forEach((it, i) => QuestUi.choose(i, (it.ans + 1) % 4));
        QuestUi.lock = 0; QuestUi.submit();
      });
      await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; });
      const wrong = await page.evaluate(() => ({
        hint: document.querySelector('#questUi .q-hint')?.textContent || '',
        tie: document.querySelector('#questUi .q-tie')?.textContent || ''
      }));
      assert.ok(wrong.hint.includes('分揀長') && wrong.hint.includes('口訣'), '首錯須立即顯示分揀長口訣提示：' + wrong.hint);
      assert.ok(wrong.tie.includes('對應剛才分揀帶上的'), '首錯須顯示分揀機關對照：' + wrong.tie);
      await shot(page, 'sort-9-wrong-hint-844x390.png');

      /* 零網頁名詞掃描 */
      const badWords = await page.evaluate(() => {
        const re = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|403|500|301|200|HTML|標籤|連線|本機|協定|HTTP/i;
        const found = [];
        const scan = (val, p) => {
          if (typeof val === 'string') { if (re.test(val)) found.push(p + ':' + val); }
          else if (typeof val === 'function') { try { const o = val(1, '按上'); if (typeof o === 'string') scan(o, p + '()'); } catch {} }
          else if (Array.isArray(val)) val.forEach((v, i) => scan(v, `${p}[${i}]`));
          else if (val && typeof val === 'object') for (const [k, v] of Object.entries(val)) if (k !== 'result') scan(v, `${p}.${k}`);
        };
        scan(QUEST_ROOMS['pro-04'], 'pro-04');
        scan(sortGuardData().guard.ties, 'sort.ties');
        for (const rk of ['map-1', 'map-2', 'map-3']) {
          const rm = ZONES.rooms[rk];
          scan(rm.intro, rk + '.intro'); scan(rm.hints, rk + '.hints');
          if (rm.things) rm.things.forEach((th, i) => { if (th.lines) scan(th.lines, `${rk}.things[${i}].lines`); });
        }
        return found;
      });
      assert.deepEqual(badWords, [], '關卡文案不可出現網頁名詞');
    }
  }
});
