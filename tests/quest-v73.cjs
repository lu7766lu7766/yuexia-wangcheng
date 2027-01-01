require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v73 資料驅動探索關卡引擎測試：存檔遷移與壞資料、招式庫、多頁出題、四種題型/版面、四尺寸不溢出、缺資料退回教材頁 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { w = 1280, h = 720, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; pickJob('builder'); startGame(); });
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const inQuest = page => page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });

const FAKE_SORT_STEP = {
  type: 'sort', layout: 'step', rule: '逐封蓋上正確的印章',
  count: 4, reducedCount: 2, minCategories: 3, reduceAt: 3, hintAt: 2, submitLabel: '送出判定', noItemImg: true,
  options: [
    { key: 0, label: '綠印', icon: 'check', tone: 'green' },
    { key: 1, label: '藍印', icon: 'arrow', tone: 'blue' },
    { key: 2, label: '黃印', icon: 'search', tone: 'yellow' },
    { key: 3, label: '紅印', icon: 'gear', tone: 'red' }
  ],
  items: [
    { id: 'g1', name: '你要的菜單在這裡，請查收。', ans: 0, why: '已經附上東西，蓋綠印。' },
    { id: 'b1', name: '麵包坊搬到南街了，請改送南街。', ans: 1, why: '搬家了要改送新地址，蓋藍印。' },
    { id: 'y1', name: '查無此房，請看看是不是寫錯字。', ans: 2, why: '先檢查自己寫的信，蓋黃印。' },
    { id: 'r1', name: '信收到了，但印刷機卡住，做不出來。', ans: 3, why: '對方機器壞了，蓋紅印。' }
  ]
};
const FAKE_ORDER = {
  type: 'order', rule: '依先後順序點選四張卡片', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
  groups: [{
    id: 'chart',
    steps: ['寫下「我想借航海圖」', '信鴿飛往藏書塔', '館員在架上找到海圖', '信鴿帶著海圖飛回來'],
    whyByPos: ['還沒開口，對方怎麼知道你要什麼？', '信還沒送到，那邊怎麼會開始找？', '東西還沒找到，拿什麼回來？']
  }]
};
const FAKE_PICK = {
  type: 'pick', rule: '卡在哪裡？', count: 2, reducedCount: 1, reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
  items: [
    { id: 'p1', group: 'send', prompt: '信寫好了，送信筒卻卡住，信還躺在筒子裡。', options: ['信沒寄出去', '寄到了，對方沒回音', '回信順利送到'], ans: 0, why: '信還在送信筒裡，還沒寄出去。' },
    { id: 'p2', group: 'wait', prompt: '信送到了塔裡，可是守塔人睡著了。', options: ['信沒寄出去', '寄到了，對方沒回音', '回信順利送到'], ans: 1, why: '對方收到卻沒有回音。' },
    { id: 'p3', group: 'ok', prompt: '回信匣亮了，裡面正是你要的公告。', options: ['信沒寄出去', '寄到了，對方沒回音', '回信順利送到'], ans: 2, why: '東西順利回來了。' }
  ]
};
const FAKE_FILL_ALL = {
  type: 'fill', layout: 'all', previewMode: 'live', rule: '查名冊寫信封', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
  items: [{
    id: 'addr1',
    left: () => '<p><b>委託</b>把信送到白塔城的藏書閣，找航海圖。</p><div class="q-meta"><span>白塔城 17</span><span>白樺城 23</span><span>黑鴉鎮 31</span><span>金獅港 45</span></div>',
    rows: [
      { id: 'no', label: '查門牌', options: ['17 號', '23 號', '31 號'], ans: 0, why: '白塔城對應 17 號。' },
      { id: 'rm', label: '房間', options: ['藏書閣', '廚房', '馬廄'], ans: 0, why: '委託說的是藏書閣。' },
      { id: 'it', label: '要找什麼', options: ['航海圖', '麵包食譜', '馬鞍'], ans: 0, why: '委託要找航海圖。' }
    ],
    preview: (picks, it) => `送往 ${picks[0] === null ? '？' : it.rows[0].options[picks[0]]}｜房間：${picks[1] === null ? '？' : it.rows[1].options[picks[1]]}｜要找：${picks[2] === null ? '？' : it.rows[2].options[picks[2]]}`
  }]
};
const FAKE_FILL_STEP = {
  type: 'fill', layout: 'step', previewMode: 'submit', rule: '補好公告石板的符文', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
  items: [{
    id: 'rune1',
    left: (_it, picks) => {
      const slot = (i, r) => `<span data-fill-row="${i}">${picks[i] === null ? ['①', '②', '③'][i] : r.options[picks[i]]}</span>`;
      const rs = FAKE_FILL_STEP.items[0].rows;
      return `<p>${slot(0, rs[0])}今晚開城門${slot(1, rs[1])}</p><p>請大家準時到場。${slot(2, rs[2])}</p>`;
    },
    rows: [
      { id: 'r1', label: '標題開頭', options: ['【大】', '【／大】', '【段】'], ans: 0, why: '標題要用【大】開頭。' },
      { id: 'r2', label: '標題收尾', options: ['【大】', '【／大】', '【／段】'], ans: 1, why: '收尾要多一條斜線。' },
      { id: 'r3', label: '段落收尾', options: ['【段】', '【／段】', '【／大】'], ans: 1, why: '開頭是【段】，收尾要用【／段】。' }
    ],
    preview: (picks, it) => ({ html: `<b>石板結果</b>：${picks.map((p, i) => p === null ? '？' : it.rows[i].options[p]).join(' ')}` })
  }]
};

/* 在頁面內檢驗尺寸、溢出、切字與觸控按鈕最小尺寸 */
async function checkBox(page, what, { touch = false, minBtnW = 0, minBtnH = 44, sel = '' } = {}) {
  const errs = await page.evaluate(([touch, minBtnW, minBtnH, sel]) => {
    const out = [], box = document.querySelector('#questUi');
    for (const e of box.querySelectorAll('button,p,h2,h3,h4,b,li,img')) {
      if (!e.getClientRects().length) continue;
      const r = e.getBoundingClientRect(), n = (e.textContent.trim() || e.tagName).slice(0, 14);
      if (r.left < -.5 || r.right > innerWidth + .5 || r.top < -.5 || r.bottom > innerHeight + .5) out.push('超出 ' + e.tagName + ':' + n);
      if (e.tagName !== 'B' && e.scrollWidth > e.clientWidth + 1) out.push('字被切 ' + e.tagName + ':' + n);
      if (touch && e.tagName === 'BUTTON' && r.height < 43.5) out.push('太矮 ' + n + '=' + Math.round(r.height));
    }
    if (sel) {
      for (const b of box.querySelectorAll(sel)) {
        const r = b.getBoundingClientRect();
        if (r.width < minBtnW - .5 || r.height < minBtnH - .5) out.push(`按鈕過小 ${b.textContent.trim()}=${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    return out;
  }, [touch, minBtnW, minBtnH, sel]);
  assert.deepEqual(errs, [], what);
}

const VER = fs.readFileSync(path.join(ROOT, 'js/core/game.js'), 'utf8').match(/const GAME_VERSION="([\d.]+)"/)[1]; /* 三處版號一起升，測試跟著走 */
test('v73 版本與快取清單一致；正式 QUEST_ROOMS 含 pro-01～pro-05；招式庫介面齊全', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => ({
    ver: GAME_VERSION,
    css: getComputedStyle(document.documentElement).getPropertyValue('--quest-css').trim(),
    rooms: Object.keys(QUEST_ROOMS),
    allMovesOk: Object.values(QUEST_ROOMS).every(r => r.boss.moves.every(m => !!QUEST_MOVES[m] && !!r.boss.moveParams[m])),
    moves: Object.fromEntries(Object.entries(QUEST_MOVES).map(([k, m]) => [k, ['wind', 'act', 'open'].every(fn => typeof m[fn] === 'function')])),
    can01: canStartQuest('pro-01'),
    can02: canStartQuest('pro-02'),
    can03: canStartQuest('pro-03'),
    can04: canStartQuest('pro-04'),
    can05: canStartQuest('pro-05'),
    canBad: canStartQuest('nope')
  }));
  assert.equal(info.ver, VER);
  assert.equal(info.css, '73');
  for (const id of ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']) assert.ok(info.rooms.includes(id), '缺少 ' + id);
  assert.equal(info.allMovesOk, true, '所有關卡招式與參數皆齊全');
  for (const [k, ok] of Object.entries(info.moves)) assert.equal(ok, true, '招式介面齊全 ' + k);
  assert.deepEqual([info.can01, info.can02, info.can03, info.can04, info.can05, info.canBad], [true, true, true, true, true, false]);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const s of ['CACHE_PREFIX + "' + VER + '"', 'js/foes/quest-rooms.js?v=' + VER, 'js/foes/quest-foes.js?v=' + VER, 'js/foes/quest.js?v=' + VER, 'index.html?v=' + VER]) {
    assert.ok(sw.includes(s), 'sw.js 缺少 ' + s);
  }
  const fresh = sw.split('\n').find(l => l.startsWith('  if (/') && l.includes('manifest\\.webmanifest')); /* 先問網路再用快取的那一串（由 tools/sw-list.cjs 產生） */
  for (const f of ['quest-rooms', 'quest-foes', 'quest']) assert.ok(fresh?.includes('|js\\/foes\\/' + f + '\\.js'), '更新清單缺少 ' + f);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/foes/quest-rooms.js?v=' + VER) < html.indexOf('js/core/game.js?v=' + VER), 'quest-rooms.js 必須在 game.js 前面載入');
  assert.ok(html.includes('js/foes/quest-foes.js?v=' + VER));
});

test('v73 validQuest 在 QUEST_ROOMS 未載到時原樣保留各關進度，不洗掉其他關', () => {
  const vm = require('node:vm');
  const src = fs.readFileSync(path.join(ROOT, 'js/core/game.js'), 'utf8');
  const m = src.match(/function validQuestEntry[\s\S]*?\n\}\nfunction validQuest[\s\S]*?\n\}/);
  assert.ok(m, '找到 validQuest 定義');
  const ctx = { isRecord: v => !!v && typeof v === 'object' && !Array.isArray(v) };
  vm.runInNewContext(m[0], ctx);
  const kept = ctx.validQuest({
    'pro-01': { talk: true, found: ['clock'], pass: false, lose: 1 },
    'pro-02': { talk: true, found: ['desk', 'tube'], pass: true, lose: 2 },
    bad: 'oops'
  });
  assert.deepEqual(JSON.parse(JSON.stringify(kept)), {
    'pro-01': { talk: true, found: ['clock'], pass: false, lose: 1 },
    'pro-02': { talk: true, found: ['desk', 'tube'], pass: true, lose: 2 }
  });
  const flat = ctx.validQuest({ talk: true, found: ['clock'], pass: false, lose: 3 });
  assert.deepEqual(JSON.parse(JSON.stringify(flat)), { 'pro-01': { talk: true, found: ['clock'], pass: false, lose: 3 } });
});

test('v73 存檔遷移：v72 平面格式轉入 pro-01、濾掉未知關卡/線索、壞資料與 10 格/CSV/換班不遺失', { timeout: 60000 }, async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const out = {};
    out.legacy = validQuest({ talk: true, found: ['clock', 'lamp', 'bogus', 'clock'], pass: true, lose: 4 });
    out.badTypes = [validQuest(null), validQuest([]), validQuest('oops'), validQuest(123), validQuest({ talk: 1, found: 'bad', pass: 'yes', lose: -5 })];
    out.unknown = validQuest({ 'pro-01': { talk: true, found: ['mirror', 'ghost'], pass: false, lose: 999 }, 'pro-99': { talk: true, found: ['x'] }, foo: 1 });
    out.mixedCorrupt = validQuest({ 'pro-01': 'broken', talk: true, found: ['clock'] });
    out.classCheck = (() => {
      S.classes = {}; S.cls = '112';
      applyClass('112'); S.quest = validQuest({ talk: true, found: ['clock'], pass: false, lose: 1 }); syncClass();
      applyClass('203'); const c203 = JSON.stringify(S.quest);
      applyClass('112'); const c112 = JSON.stringify(S.quest);
      return { c203, c112 };
    })();
    /* 10 格存檔相容舊格式 */
    const oldSave = { job: 'builder', gender: '女版', cls: '112', started: true, classes: { '112': { ...blankClass(), quest: { talk: true, found: ['mirror'], pass: true, lose: 2 } } } };
    writeSlots(Array.from({ length: 10 }, (_, i) => i === 9 ? { at: Date.now(), v: '72', note: '', job: 'builder', gender: '女版', cls: '112', lit: 0, lv: 1, boss: 100, data: oldSave } : null));
    loadFromSlot(9);
    out.slot9 = JSON.stringify(S.quest);
    /* normalizeState 搬移舊單班頂層 quest */
    normalizeState({ job: 'builder', gender: '女版', cls: '112', quest: { talk: true, found: ['dovecote'], pass: false, lose: 1 } });
    applyClass('112');
    out.normLegacy = JSON.stringify(S.quest);
    return out;
  });
  assert.deepEqual(res.legacy, { 'pro-01': { talk: true, found: ['clock', 'lamp'], pass: true, lose: 4 } });
  assert.deepEqual(res.badTypes.slice(0, 4), [{}, {}, {}, {}]);
  assert.deepEqual(res.badTypes[4], { 'pro-01': { talk: false, found: [], pass: false, lose: 0 } });
  assert.deepEqual(res.unknown, { 'pro-01': { talk: true, found: ['mirror'], pass: false, lose: 99 } });
  assert.deepEqual(res.mixedCorrupt, { 'pro-01': { talk: false, found: [], pass: false, lose: 0 } });
  assert.equal(res.classCheck.c203, '{}');
  assert.deepEqual(JSON.parse(res.classCheck.c112), { 'pro-01': { talk: true, found: ['clock'], pass: false, lose: 1 } });
  assert.deepEqual(JSON.parse(res.slot9), { 'pro-01': { talk: true, found: ['mirror'], pass: true, lose: 2 } });
  assert.deepEqual(JSON.parse(res.normLegacy), { 'pro-01': { talk: true, found: ['dovecote'], pass: false, lose: 1 } });

  /* CSV 匯出/匯入：包含探索關卡、壞 JSON、舊平面格式 JSON、無此欄位的舊 CSV */
  const csvRoundtrip = await page.evaluate(async () => {
    Teacher.enter();
    const feed = async text => {
      const input = $('csvFile');
      const dt = new DataTransfer();
      dt.items.add(new File([text], 'save.csv', { type: 'text/csv' }));
      Object.defineProperty(input, 'files', { value: dt.files, configurable: true });
      await input.onchange({ target: input });
      return JSON.stringify(S.quest);
    };
    const q1 = await feed('#雲城協奏曲存檔（匯入可還原）\n班級,112\n已點亮房間,\n探索關卡,"{""talk"":true,""found"":[""clock"",""bad""],""pass"":true,""lose"":2}"\n');
    const q2 = await feed('#雲城協奏曲存檔（匯入可還原）\n班級,112\n已點亮房間,\n探索關卡,"{not-json"\n');
    const q3 = await feed('#雲城協奏曲存檔（匯入可還原）\n班級,112\n已點亮房間,\n');
    return { q1: JSON.parse(q1), q2: JSON.parse(q2), q3: JSON.parse(q3) };
  });
  assert.deepEqual(csvRoundtrip.q1, { 'pro-01': { talk: true, found: ['clock'], pass: true, lose: 2 } });
  assert.deepEqual(csvRoundtrip.q2, {});
  assert.deepEqual(csvRoundtrip.q3, {});
});

test('v73 沒有資料或版本檢查不符的關卡：學生只能重新載入或回長廊；離場釋放 quest-* 貼圖', { timeout: 60000 }, async t => {
  const page = await open(t);
  const failed = async what => {
    assert.equal(await page.locator('#roomPanel').isVisible(), true, what);
    assert.equal(await page.textContent('#roomQuest'), '重新載入', what);
    assert.equal(await page.locator('#view-room').isVisible(), false, what + '：不退回教材頁');
  };
  await page.evaluate(() => { delete QUEST_ROOMS['pro-04']; openRoom('pro-04'); });
  await failed('pro-04 沒資料');
  assert.equal(await page.evaluate(() => battleScene?.quest || null), null);
  await page.evaluate(() => { roomBack(); document.documentElement.style.setProperty('--quest-css', '72'); openRoom('pro-01'); });
  await failed('CSS 版本不符');
  await page.evaluate(() => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ roomBack(); document.documentElement.style.setProperty('--quest-css', '73'); openRoom('pro-01'); });
  await inQuest(page);
  assert.ok(await page.evaluate(() => battleScene.textures.exists('quest-keeper')));
  await page.evaluate(() => leaveQuest());
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down);
  assert.equal(await page.evaluate(() => battleScene.textures.exists('quest-keeper')), false, '離場釋放關卡貼圖');
});

test('v73 多頁出題：答錯只重做該頁，過第 1 頁自動翻第 2 頁，全部通過才 pass', { timeout: 60000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ openRoom('pro-01'); }); await inQuest(page);
  const res = await page.evaluate(([p1, p2]) => {
    const q = battleScene.quest, orig = q.data.quiz, log = [];
    q.data.quiz = [p1, p2]; q.page = 0; q.pageFails = []; q.pageLast = []; q.q.found = q.data.props.map(p => p.id);
    q.ask();
    log.push(['start', q.page, document.querySelector('.q-page-no')?.textContent]);
    /* 第 1 頁故意排錯 */
    const wrong = q.deal.cards.map((_, i) => i);
    if (q.deal.cards[wrong[0]].orig === 0) [wrong[0], wrong[1]] = [wrong[1], wrong[0]];
    QuestUi.state.order = wrong; QuestUi.lock = 0; QuestUi.submit();
    log.push(['p1wrong', q.page, document.querySelector('#questUi h2')?.textContent]);
    /* 重試第 1 頁並答對 → 自動翻第 2 頁 */
    document.querySelector('#questUi .primary').click();
    QuestUi.state.order = q.deal.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    QuestUi.lock = 0; QuestUi.submit();
    log.push(['afterP1', q.page, document.querySelector('.q-page-no')?.textContent]);
    /* 第 2 頁故意答錯 → 只重做第 2 頁，不回第 1 頁 */
    QuestUi.state.picks = q.deal.map(it => (it.ansIndex + 1) % it.shownOptions.length);
    QuestUi.lock = 0; QuestUi.submit();
    log.push(['p2wrong', q.page, document.querySelector('#questUi h2')?.textContent]);
    document.querySelector('#questUi .primary').click();
    log.push(['retryP2', q.page, document.querySelector('.q-page-no')?.textContent]);
    /* 第 2 頁答對 → 通過 */
    QuestUi.state.picks = q.deal.map(it => it.ansIndex);
    QuestUi.lock = 0; QuestUi.submit();
    const done = q.q.pass;
    q.data.quiz = orig;
    return { log, done };
  }, [FAKE_ORDER, FAKE_PICK]);
  assert.deepEqual(res.log.map(r => [r[0], r[1]]), [['start', 0], ['p1wrong', 0], ['afterP1', 1], ['p2wrong', 1], ['retryP2', 1]]);
  assert.equal(res.log[0][2], '1 / 2');
  assert.equal(res.log[2][2], '2 / 2');
  assert.equal(res.done, true);
});

test('v73 題型操作：sort-step / order / pick / fill-all / fill-step 觸控與鍵盤完整流程（含提示與減量）', { timeout: 60000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => openRoom('pro-01')); await inQuest(page);

  /* sort step：分頁切換、回頭改、鍵盤 1..4 + Enter、連錯 3 次減量 */
  await page.evaluate(def => {
    const deal = QUEST_QUIZ.sort.deal(def, 0, []);
    window._last = null;
    QuestUi.quiz(deal, { quiz: def, submit: (_s, r) => window._last = r, leave: () => {} });
  }, FAKE_SORT_STEP);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.q-step-tab').count(), 4);
  await page.keyboard.press('Digit1'); // 第 1 封選綠印，自動跳第 2 封
  assert.match(await page.locator('.q-step-tab').nth(0).textContent(), /✓/);
  await page.locator('.q-step-tab').nth(0).click(); // 回頭改第 1 封
  await page.keyboard.press('Digit2');
  assert.equal(await page.evaluate(() => QuestUi.state.picks[0]), 1);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Digit1');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => typeof window._last?.ok === 'boolean'), true);
  assert.equal(await page.evaluate(def => QUEST_QUIZ.sort.deal(def, 3, []).length, FAKE_SORT_STEP), 2, '連錯 3 次減量');

  /* order：點選標 ①②③④、再點取消重編、鍵盤 Backspace 取消、連錯 3 次鎖定 ① */
  await page.evaluate(def => {
    const deal = QUEST_QUIZ.order.deal(def, 0, []);
    window._ord = null;
    QuestUi.quiz(deal, { quiz: def, submit: (_s, r) => window._ord = r, leave: () => {} });
  }, FAKE_ORDER);
  await page.waitForTimeout(300);
  await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2');
  assert.deepEqual(await page.evaluate(() => [
    document.querySelectorAll('.q-ord-num')[0].textContent,
    document.querySelectorAll('.q-ord-num')[1].textContent
  ]), ['①', '②']);
  await page.keyboard.press('Digit1'); // 再點取消，第二張自動變 ①
  assert.deepEqual(await page.evaluate(() => [
    document.querySelectorAll('.q-ord-num')[0].textContent,
    document.querySelectorAll('.q-ord-num')[1].textContent
  ]), ['', '①']);
  await page.keyboard.press('Backspace');
  assert.deepEqual(await page.evaluate(() => QuestUi.state.order), []);
  assert.equal(await page.evaluate(def => QUEST_QUIZ.order.deal(def, 3, []).locked.length, FAKE_ORDER), 1, 'order 連錯 3 次鎖定第 1 步');

  /* pick：兩題不同階段，鍵盤上下換題左右選、Enter 送出、連錯 3 次減為 1 題 */
  await page.evaluate(def => {
    const deal = QUEST_QUIZ.pick.deal(def, 0, []);
    window._pk = null;
    QuestUi.quiz(deal, { quiz: def, submit: (_s, r) => window._pk = r, leave: () => {} });
  }, FAKE_PICK);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.q-picks li').count(), 2);
  await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => typeof window._pk?.ok === 'boolean'), true);
  assert.equal(await page.evaluate(def => QUEST_QUIZ.pick.deal(def, 3, []).length, FAKE_PICK), 1, 'pick 連錯 3 次減為 1 題');

  /* fill all + live preview：點選項立即更新預覽 */
  await page.evaluate(() => {
    const def = {
      type: 'fill', layout: 'all', previewMode: 'live', rule: '查名冊寫信封', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
      items: [{
        id: 'addr1',
        left: () => '<p>把信送到白塔城藏書閣，找航海圖。</p>',
        rows: [
          { id: 'no', label: '查門牌', options: ['17 號', '23 號', '31 號'], ans: 0, why: '17 號。' },
          { id: 'rm', label: '房間', options: ['藏書閣', '廚房', '馬廄'], ans: 0, why: '藏書閣。' }
        ],
        preview: (p, it) => `去:${p[0] === null ? '？' : it.rows[0].options[p[0]]}/${p[1] === null ? '？' : it.rows[1].options[p[1]]}`
      }]
    };
    QuestUi.quiz(QUEST_QUIZ.fill.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
  });
  await page.waitForTimeout(300);
  assert.equal(await page.textContent('.q-preview'), '去:？/？');
  await page.keyboard.press('Digit1');
  assert.equal(await page.textContent('.q-preview'), '去:17 號/？', '即時預覽隨點選更新');

  /* fill step + submit preview：作答時沒有預覽，送出才畫；點左欄空格可切列 */
  await page.evaluate(() => {
    const def = {
      type: 'fill', layout: 'step', previewMode: 'submit', rule: '補石板', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
      items: [{
        id: 'r1',
        left: (_it, p) => {
          const rs = ['①', '②', '③'];
          return `<p><span data-fill-row="0">${p[0] === null ? rs[0] : '選'}</span>標題<span data-fill-row="1">${p[1] === null ? rs[1] : '選'}</span></p><p>內容<span data-fill-row="2">${p[2] === null ? rs[2] : '選'}</span></p>`;
        },
        rows: [
          { id: 'a', label: '標題開頭', options: ['【大】', '【／大】', '【段】'], ans: 0, why: '開頭用【大】。' },
          { id: 'b', label: '標題收尾', options: ['【大】', '【／大】', '【／段】'], ans: 1, why: '收尾用【／大】。' },
          { id: 'c', label: '段落收尾', options: ['【段】', '【／段】', '【／大】'], ans: 1, why: '收尾用【／段】。' }
        ],
        preview: (p, it) => ({ html: `石板：${p.map((v, i) => it.rows[i].options[v]).join('')}` })
      }]
    };
    window._fs = null;
    window._fsDef = def;
    QuestUi.quiz(QUEST_QUIZ.fill.deal(def, 0, []), { quiz: def, submit: (_s, r) => window._fs = r, leave: () => {} });
  });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.q-preview').count(), 0, 'submit 模式作答時不顯示即時預覽');
  await page.locator('[data-fill-row="2"]').click();
  assert.equal(await page.evaluate(() => QuestUi.state.at), 2, '點左欄空格切換目前列');
  await page.evaluate(() => { QuestUi.state.picks = [0, 0, 1]; QuestUi.lock = 0; QuestUi.submit(); });
  assert.match(await page.evaluate(() => window._fs.body), /石板：/);
  assert.match(await page.evaluate(() => window._fs.body), /收尾用【／大】/);
  await page.evaluate(() => { QuestUi.state.picks = [0, 1, 1]; QuestUi.lock = 0; QuestUi.submit(); });
  assert.match(await page.evaluate(() => window._fs.resultBody), /石板：/);
  assert.equal(await page.evaluate(() => QUEST_QUIZ.fill.deal(window._fsDef, 3, []).locked.length), 1, 'fill 連錯 3 次減量');
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) {
  test(`v73 ${w}×${h} 四種新題型/版面都不溢出、不切字、觸控按鈕夠大`, { timeout: 90000 }, async t => {
    const page = await open(t, { w, h, touch });
    await page.evaluate(() => openRoom('pro-01')); await inQuest(page);

    /* sort step (4 buttons >= 130x46) */
    await page.evaluate(def => {
      QuestUi.quiz(QUEST_QUIZ.sort.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
    }, FAKE_SORT_STEP);
    await checkBox(page, 'sort-step', { touch, minBtnW: 130, minBtnH: 46, sel: '.q-step-opt' });

    /* order 2x2 */
    await page.evaluate(def => {
      QuestUi.quiz(QUEST_QUIZ.order.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
    }, FAKE_ORDER);
    await checkBox(page, 'order', { touch, minBtnH: 44 });

    /* pick (2 items x 3 choices) */
    await page.evaluate(def => {
      QuestUi.quiz(QUEST_QUIZ.pick.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
    }, FAKE_PICK);
    await checkBox(page, 'pick', { touch, minBtnH: 44 });

    /* fill all + live preview */
    await page.evaluate(() => {
      const def = {
        type: 'fill', layout: 'all', previewMode: 'live', rule: '查名冊寫信封', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
        items: [{
          id: 'addr1',
          left: () => '<p><b>委託</b>把信送到白塔城的藏書閣，找航海圖。</p><div class="q-meta"><span>白塔城 17</span><span>白樺城 23</span><span>黑鴉鎮 31</span><span>金獅港 45</span></div>',
          rows: [
            { id: 'no', label: '查門牌', options: ['17 號', '23 號', '31 號'], ans: 0, why: '' },
            { id: 'rm', label: '房間', options: ['藏書閣', '廚房', '馬廄'], ans: 0, why: '' },
            { id: 'it', label: '要找什麼', options: ['航海圖', '麵包食譜', '馬鞍'], ans: 0, why: '' }
          ],
          preview: () => '送往 17 號｜房間：藏書閣｜要找：航海圖'
        }]
      };
      QuestUi.quiz(QUEST_QUIZ.fill.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
    });
    await checkBox(page, 'fill-all', { touch, minBtnH: 44 });

    /* fill step + submit preview */
    await page.evaluate(() => {
      const def = {
        type: 'fill', layout: 'step', previewMode: 'submit', rule: '補好公告石板的符文', reduceAt: 3, hintAt: 2, submitLabel: '請守衛判定',
        items: [{
          id: 'r1',
          left: () => '<p><span data-fill-row="0">①</span>今晚開城門<span data-fill-row="1">②</span></p><p>請大家準時到場。<span data-fill-row="2">③</span></p>',
          rows: [
            { id: 'a', label: '標題開頭', options: ['【大】', '【／大】', '【段】'], ans: 0, why: '' },
            { id: 'b', label: '標題收尾', options: ['【大】', '【／大】', '【／段】'], ans: 1, why: '' },
            { id: 'c', label: '段落收尾', options: ['【段】', '【／段】', '【／大】'], ans: 1, why: '' }
          ],
          preview: () => ({ html: 'ok' })
        }]
      };
      QuestUi.quiz(QUEST_QUIZ.fill.deal(def, 0, []), { quiz: def, submit: () => {}, leave: () => {} });
    });
    await checkBox(page, 'fill-step', { touch, minBtnH: 46, sel: '.q-fill-step-opts button' });
  });
}

test('v73 老師在教材頁切換「教師帶領／學生自己闖關」留在教材頁，不會跳出選關視窗', { timeout: 60000 }, async t => {
  const page = await open(t);
  const r = await page.evaluate(() => {
    Teacher.enter(); openLesson('pro-03'); const out = [];
    for (const m of ['student', 'teacher']) { roomModeSet(m); out.push([$('roomPanel').classList.contains('hidden'), $('view-room').classList.contains('hidden'), currentRoom.id, battleScene.quest || null]); }
    return out;
  });
  assert.deepEqual(r, [[true, false, 'pro-03', null], [true, false, 'pro-03', null]]);
});

test('v73 從天而降的招式：站在浮台上一樣會中，離開落點就不會；招式畫的實體疊在主角前面', { timeout: 90000 }, async t => {
  const page = await open(t);
  for (const [room, moves] of [['pro-02', ['letterRain', 'pounce']], ['pro-04', ['stampDrop']], ['pro-05', ['quillRain']]]) {
    await page.evaluate(id => { S.quest = { [id]: { talk: true, found: QUEST_ROOMS[id].props.map(p => p.id), pass: true, lose: 0 } }; openRoom(id); }, room);
    await page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, room);
    await page.evaluate(() => { battleScene.hero.setPosition(1500, GROUND_Y); battleScene.syncHeroBody(); battleScene.quest.startFight(); });
    await page.waitForFunction(() => battleScene.quest.phase === 'fight');
    const r = await page.evaluate(moves => {
      const s = battleScene, q = s.quest, out = {}, keep = s.hurtHero; phaserGame.loop.sleep(); let now = s.time.now, hits = 0;
      s.hurtHero = () => { hits++; };
      const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.step(now, 1000 / 60); };
      const run = (move, leave) => {
        hits = 0; q.waves = []; s.hero.setPosition(1315, GROUND_Y - 115).setVelocity(0, 0); s.syncHeroBody(); q.boss.setPosition(1950, q.floorY);
        q.act = { name: move, stage: 'wind', t: 0, dir: -1, x: 1315 };
        for (let i = 0; i < 260 && !(q.act?.stage === 'open' && !q.waves.length); i++) {
          if (leave && (move === 'quillRain' || q.act?.stage === 'act' || (q.act?.t || 0) > 720)) { s.hero.setPosition(move === 'letterRain' ? 1315 + 132 : move === 'quillRain' ? 1450 + i * 3 : 1600, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); }
          step(); if (!leave && s.hero.y > GROUND_Y - 110) { s.hero.setPosition(1315, GROUND_Y - 115).setVelocity(0, 0); s.syncHeroBody(); }
        }
        return hits;
      };
      for (const m of moves) out[m] = [run(m, false) > 0, run(m, true)];
      out.front = q.shots.depth > s.heroVisual.depth && q.fx.depth < s.heroVisual.depth;
      s.hurtHero = keep; phaserGame.loop.wake(); return out;
    }, moves);
    for (const m of moves) assert.deepEqual(r[m], [true, 0], room + ' ' + m);
    assert.equal(r.front, true);
    await page.evaluate(() => leaveQuest()); await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body?.blocked.down);
  }
});

test('v73 信雨不論主角站哪裡：四柱等距、都在場內、至少一柱罩住主角；拖劍貼身時不往後滑；失控符文爆光會停留且只傷一次', { timeout: 60000 }, async t => {
  const page = await open(t);
  const start = async id => {
    await page.evaluate(id => { S.quest = { [id]: { talk: true, found: QUEST_ROOMS[id].props.map(p => p.id), pass: true, lose: 0 } }; openRoom(id); }, id);
    await page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, id);
    await page.evaluate(() => { battleScene.hero.setPosition(1500, GROUND_Y); battleScene.syncHeroBody(); battleScene.quest.startFight(); });
    await page.waitForFunction(() => battleScene.quest.phase === 'fight');
    await page.evaluate(() => { phaserGame.loop.sleep(); window.__now = battleScene.time.now; window.__step = () => { __now = Math.max(__now, battleScene.time.now) + 1000 / 60; phaserGame.step(__now, 1000 / 60); }; window.__hits = 0; battleScene.hurtHero = () => { __hits++; }; });
  };
  await start('pro-02');
  const bad = await page.evaluate(() => {
    const s = battleScene, q = s.quest, C = q.data.boss.moveParams.letterRain, out = [];
    for (let x = 1210; x <= 2290; x += 15) {
      s.hero.setPosition(x, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); q.waves = []; q.act = { name: 'letterRain', stage: 'wind', t: 0, dir: -1 }; __step();
      const p = q.act.spots, near = Math.min(...p.map(v => Math.abs(v - s.hero.x)));
      if (p.length !== C.count || p.some((v, i) => i && Math.abs(v - p[i - 1] - C.spacing) > 1) || p[0] < q.data.gate + 100 || p.at(-1) > q.data.width - 100 || (x >= 1270 && x <= 2220 && near >= C.half)) out.push([x, p]);
    }
    phaserGame.loop.wake(); delete s.hurtHero; return out;
  });
  assert.deepEqual(bad, []);
  await page.evaluate(() => leaveQuest()); await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body?.blocked.down);
  await start('pro-04');
  const slide = await page.evaluate(() => {
    const s = battleScene, q = s.quest; s.hero.setPosition(1700, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); q.boss.setPosition(1790, q.floorY); q.act = { name: 'swordDash', stage: 'wind', t: 0, dir: -1 };
    let max = 0; for (let i = 0; i < 200 && q.act?.stage !== 'open'; i++) { __step(); max = Math.max(max, Math.abs(q.boss.x - 1790)); }
    phaserGame.loop.wake(); delete s.hurtHero; return [q.act.stage, max < 6];
  });
  assert.deepEqual(slide, ['open', true]);
  await page.evaluate(() => leaveQuest()); await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body?.blocked.down);
  await start('pro-05');
  const burst = await page.evaluate(() => {
    const s = battleScene, q = s.quest; s.hero.setPosition(1300, GROUND_Y); s.syncHeroBody(); q.act = { name: 'rogueRune', stage: 'wind', t: 0, dir: -1, safeX: 1900 }; __hits = 0;
    let frames = 0; for (let i = 0; i < 260 && q.act?.stage !== 'open'; i++) { __step(); if (q.act?.stage === 'act') frames++; }
    phaserGame.loop.wake(); delete s.hurtHero; return [q.act.stage, __hits, frames >= 10];
  });
  assert.deepEqual(burst, ['open', 1, true]);
});
