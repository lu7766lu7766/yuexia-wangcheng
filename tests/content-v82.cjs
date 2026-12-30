require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v82 整體打磨・內容包：教材退路、關卡開關六種情況、回信室 108 種填法、五關題庫、結算兩拍、複習題、
   學習紀錄與冒險證明、首通武器、招式提示字。 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄 ' + ROOT);

const HEAD = '"班級","城門","信使大廳","地圖室","分揀室","回信室","Boss"';
const row = (cls, on) => [cls, ...[0, 1, 2, 3, 4, 5].map(i => on.includes(i) ? 'TRUE' : 'FALSE')].map(v => `"${v}"`).join(',');
const sheet = (...rows) => [HEAD, ...rows].join('\n') + '\n';

/* page.sheet＝假試算表內容；null＝連不上 */
async function open(t, { w = 1280, h = 720, touch = false, job = 'builder', teacher = false, sheetText = null, play = true, block = [] } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.sheet = sheetText;
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  if (teacher) await page.addInitScript(() => sessionStorage.setItem('wangcheng-role', 'teacher'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'docs.google.com') return page.sheet === null ? route.abort() : route.fulfill({ contentType: 'text/csv; charset=utf-8', body: page.sheet, headers: { 'access-control-allow-origin': '*' } });
    if (url.origin !== 'http://localhost') return route.abort();
    if (block.includes(url.pathname.slice(1))) return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done && Gates.last && !Gates.busy);
  if (play) {
    await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = true; pickJob(job); startGame(); }, job);
    await corridor(page);
  }
  return page;
}
const corridor = page => page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
const enter = async (page, id) => {
  await page.evaluate(id => startQuest(id), id);
  await page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, id, { timeout: 30000 });
};
const say = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
const statue = async page => { await page.evaluate(() => { const q = battleScene.quest; q.q.talk = true; q.q.found = q.data.props.map(p => p.id); q.meetStatue(); }); await say(page); };
/* 把目前這一頁答對或答錯 */
const answer = (page, right = true) => page.evaluate(right => {
  const q = battleScene.quest, st = QuestUi.state, d = q.deal, type = QuestUi.quizDef.type || 'sort';
  if (type === 'sort') st.picks = d.map((it, i) => { const a = it.ans ?? Number(!!it.far); return right || i ? a : (a + 1) % QuestUi.quizDef.options.length; });
  else if (type === 'order') { st.order = d.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (!right) st.order.reverse(); }
  else if (type === 'pick') st.picks = d.map((it, i) => right || i ? it.ansIndex : (it.ansIndex + 1) % it.shownOptions.length);
  else st.picks = d.item.rows.map((r, i) => right || i ? r.ans : (r.ans + 1) % r.options.length);
  QuestUi.lock = 0; QuestUi.submit();
}, right);
const win = async page => {
  await page.evaluate(() => { const q = battleScene.quest; QuestUi.close(); q.q.pass = true; q.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
};
const fits = (page, what, sel = '#questUi .q-box') => page.evaluate(sel => {
  const box = document.querySelector(sel), out = [], r0 = box.getBoundingClientRect();
  if (box.scrollHeight > box.clientHeight + 1) out.push('要捲動 ' + box.scrollHeight + '/' + box.clientHeight);
  if (r0.top < -.5 || r0.bottom > innerHeight + .5) out.push('超出畫面');
  for (const e of box.querySelectorAll('button,p,h2,b,li,span,small,dd,dt')) {
    if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), n = e.textContent.trim().slice(0, 12);
    if (r.left < r0.left - .5 || r.right > r0.right + .5 || r.bottom > r0.bottom + .5) out.push('超出外框 ' + n);
    if (e.tagName === 'BUTTON' && r.height < 43.5) out.push('太矮 ' + n);
  }
  return out;
}, sel).then(errs => assert.deepEqual(errs, [], what));

test('進度 CSV 僅教師能匯入，驗證失敗不覆寫，舊格式及空白 BossHP 可還原', { timeout: 60000 }, async t => {
  const page = await open(t, { play: false });
  await page.evaluate(() => showSelect());
  const button = page.getByRole('button', { name: '匯入 CSV', exact: true });
  assert.equal(await button.isVisible(), false);
  const rooms = await page.evaluate(() => ROOMS.map(r => r.id).join('|'));
  const importText = (hp, stages, lit = rooms) => `班級,203\n已點亮房間,${lit}\nBossHP,${hp}\n${stages == null ? '' : `Boss互動階段,${stages}\n`}`;
  const snapshot = () => page.evaluate(() => [JSON.stringify(S), sessionStorage.getItem('wangcheng-live')]);
  const before = await snapshot();
  const noAccess = await page.evaluate(async text => {
    const input = $('csvFile'), click = input.click;
    let picked = false, read = false;
    input.click = () => { picked = true; }; importCSV(); input.click = click;
    await input.onchange({ target: { files: [{ text: async () => { read = true; return text; } }] } });
    return [picked, read];
  }, importText(0, '0|1|2'));
  assert.deepEqual(noAccess, [false, false]);
  assert.deepEqual(await snapshot(), before);
  await page.evaluate(() => Teacher.enter());
  assert.equal(await button.isVisible(), true);
  const load = text => page.evaluate(async text => {
    const original = window.alert;
    let message;
    window.alert = m => { message = m; };
    try { await $('csvFile').onchange({ target: { files: [new File([text], 'test.csv')] } }); }
    finally { window.alert = original; }
    return message;
  }, text);
  for (const [text, why] of [[importText(70, '0', 'pro-01'), /五間房間/], [importText(-1), /0 和 100/],
    [importText(101), /0 和 100/], [importText(100, '0'), /互動階段不符/], [importText(70, '3'), /只能填/],
    [importText(10, '0|1|2'), /互動階段不符/]]) {
    assert.match(await load(text), why);
    assert.deepEqual(await snapshot(), before);
  }
  for (const [hp, stages, expected] of [[' ', '', 100], ['不詳', '', 100], [70, null, 70], [0, null, 0], [70, '0', 70], [0, '0|1|2', 0]]) {
    assert.match(await load(importText(hp, stages)), /已還原 203 班/);
    assert.deepEqual(await page.evaluate(() => [S.cls, S.lit.length, S.boss, S.bossStages]), ['203', 5, expected, stages ? stages.split('|').map(Number) : []]);
  }
  assert.match(await load(importText(70)), /已還原 203 班/);
  await page.evaluate(() => completeBossStage(0, '測試'));
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportCSV())]);
  assert.match(await load(fs.readFileSync(await file.path(), 'utf8')), /已還原 203 班/);
  assert.deepEqual(await page.evaluate(() => [S.boss, S.bossStages]), [40, [0]], '舊檔還原後繼續闖關，匯出的進度仍可再匯入');
  const settlement = '"{""done"":true,""before"":70,""damage"":35,""stagesBefore"":[0]}"';
  assert.match(await load(importText(35, '0') + `Boss結算,${settlement}\n`), /已還原 203 班/);
  assert.deepEqual(await page.evaluate(() => [S.boss, S.bossStages]), [35, [0]]);
  const restored = await snapshot();
  await page.evaluate(async text => {
    let finishRead;
    const importPending = $('csvFile').onchange({ target: { files: [{ text: () => new Promise(resolve => { finishRead = resolve; }) }] } });
    Teacher.leave(); finishRead(text);
    await importPending;
  }, importText(100));
  assert.deepEqual(await snapshot(), restored, '讀檔期間離開教師版即取消');
});

/* ---------- 共識 1：沒打贏就沒有獎勵 ---------- */
test('學生：關卡載入失敗只給重新載入／回長廊；教材任何操作都不點亮、不發獎；點亮後只能看', { timeout: 90000 }, async t => {
  const page = await open(t);
  const state = () => page.evaluate(() => [S.lit.length, S.hero.lv, S.hero.xp, S.moonShards, S.equipment.length, S.loot.own.length]);
  const clean = await state();
  await page.evaluate(() => { window.saved = QUEST_ROOMS['pro-02']; delete QUEST_ROOMS['pro-02']; openRoom('pro-02'); });
  const panel = () => page.evaluate(() => [...document.querySelectorAll('#roomPanel button')].filter(b => b.getClientRects().length).map(b => b.textContent));
  assert.deepEqual(await panel(), ['重新載入', '回長廊']);
  assert.equal(await page.locator('#view-room').isVisible(), false);
  await page.evaluate(() => roomBack()); assert.equal(await page.locator('#roomPanel').isVisible(), false); assert.equal(await page.locator('#scr-game').isVisible(), true);
  await page.evaluate(() => { openTools('map'); startQuest('pro-02'); }); assert.deepEqual(await panel(), ['重新載入', '回長廊'], 'startQuest 的失敗出口');
  await page.evaluate(() => roomBack()); assert.equal(await page.locator('#scr-game').isVisible(), true, '從地圖頁失敗也能回長廊');
  await page.evaluate(() => { openLesson('pro-01'); finishRoom(false); }); assert.deepEqual(await state(), clean);
  await page.evaluate(() => { openLesson('pro-01'); finishRoom(true); }); assert.deepEqual(await state(), clean);
  assert.equal(await page.evaluate(() => battleScene.mode), 'explore', '也不開獎勵戰');
  await page.evaluate(() => { S.lit.push('pro-01'); openLesson('pro-01'); });
  await page.locator('[data-step="3"]').click();
  assert.equal(await page.textContent('.ls-nav-btn.primary'), '回長廊'); assert.equal(await page.locator('.ls-battle-btn').isVisible(), false);
  const before = await state(); await page.locator('.ls-nav-btn.primary').click();
  assert.deepEqual(await state(), before); assert.equal(await page.locator('#scr-game').isVisible(), true);
});

test('老師：關卡載入失敗改用教材帶課，照舊能點亮', { timeout: 60000 }, async t => {
  const page = await open(t, { teacher: true });
  await page.evaluate(() => { delete QUEST_ROOMS['pro-02']; openRoom('pro-02'); });
  assert.equal(await page.locator('#view-room').isVisible(), true);
  await page.locator('.ls-quick-btn').click();
  assert.equal(await page.evaluate(() => S.lit.includes('pro-02')), true);
});

for (const missing of ['quest-rooms.js', 'boss.js']) test(`實際缺少 ${missing}，探索門顯示重載提示且不記通行`, { timeout: 60000 }, async t => {
  const page = await open(t, { block: [missing] });
  const update = page.locator('#updateNotice[open] button');
  if (await update.isVisible()) await update.click();
  await page.evaluate(() => { S.lit.push('pro-01'); openTools('map'); });
  await page.locator('#map button.room').nth(1).click();
  assert.deepEqual(await page.evaluate(() => [$('roomPanel').dataset.failed, $('view-room').classList.contains('hidden'), Gates.entered.size, battleScene.mode]), ['1', true, 0, 'explore']);
  await page.locator('#roomBack').click();
  assert.equal(await page.locator('#scr-game').isVisible(), true);
});

test('探索與 Boss 的空題庫擋在進場前，修復題庫後可以進場', { timeout: 90000 }, async t => {
  const page = await open(t);
  const blocked = await page.evaluate(() => {
    const data = QUEST_ROOMS['pro-03'];
    const room = [[data.quiz[1], 'items', () => []], [data, 'quiz', data.quiz.slice(0, 1)], [QUEST_MOVES, data.boss.moves[0], undefined]].map(([parent, key, empty]) => {
      const saved = parent[key]; parent[key] = empty;
      openRoom('pro-03');
      const state = [$('roomPanel').dataset.failed, Gates.entered.size];
      parent[key] = saved; roomBack();
      return state;
    });
    S.lit = ROOMS.map(r => r.id);
    const bank = LessonEngine.BOSS_BANK;
    const misses = [[bank, 'lessons', []], [bank.order, 'steps', []], [bank, 'followups', []],
      [bank.diagnosis, 'questions', []], [bank.diagnosis.questions[0], 'variants', []], [bank.diagnosis, 'followups', []],
      [bank.html, 'bricks', undefined], [bank.html, 'answer', []], [bank.html, 'followups', []]];
    const boss = misses.map(([parent, key, empty]) => {
      const saved = parent[key]; parent[key] = empty;
      showBoss();
      const state = [BossFight.ready(bank), !$('bossMissingPanel').classList.contains('hidden'), bossArenaOn, Gates.entered.size];
      parent[key] = saved; closeBossMissing();
      return state;
    });
    showBoss();
    return { room, boss };
  });
  assert.deepEqual(blocked.room, [['1', 0], ['1', 0], ['1', 0]]);
  assert.deepEqual(blocked.boss, Array.from({ length: 9 }, () => [false, true, false, 0]));
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && Gates.entered.has('112/boss'));
});

/* ---------- 共識 2：關卡開關 ---------- */
test('關卡開關：有效／格式錯／無關分頁／連不上；填壞或讀不到沿用上次，沒有上次就全開並在教師專區寫原因', { timeout: 90000 }, async t => {
  const page = await open(t, { play: false, teacher: true, sheetText: sheet(row('112', [0])) });
  const read = text => { page.sheet = text; return page.evaluate(async () => {
    await Gates.refresh(0); openTeacher(); renderGates(); const i = $('gateInfo');
    const out = { open: Gates.data?.classes['112'] ?? null, cached: JSON.parse(localStorage.getItem('wangcheng-gates') || 'null')?.classes['112'] ?? null, info: i.textContent, red: i.classList.contains('is-error') };
    closeTeacher(); return out; }); };
  const only = ['pro-01'];
  let r = await read(sheet(row('112', [0])));
  assert.deepEqual([r.open, r.cached, r.red], [only, only, false]); assert.match(r.info, /亮起來的是已開放/);
  for (const [bad, why] of [
    ['"班級","城門","信使大廳","地圖室","分揀室","Boss"\n"112","TRUE","TRUE","TRUE","TRUE","TRUE"\n', /少了「回信室」欄/],
    ['"城門","信使大廳"\n"TRUE","TRUE"\n', /少了「班級」/],
    [HEAD + ',"城門"\n' + row('112', [1]) + ',"TRUE"\n', /「城門」欄重複了/],
    ['"姓名","分數"\n"甲","90"\n', /少了「班級」/],
    ['', /少了「班級」/],
    [sheet(), /沒有班級資料/],
    [sheet('112'), /112.*資料不完整/],
    [sheet(row('112', [1]), row('１１２班', [2])), /112.*重複/],
  ]) {
    r = await read(bad);
    assert.deepEqual([r.open, r.cached, r.red], [only, only, true], bad); assert.match(r.info, why); assert.match(r.info, /沿用上次/);
  }
  r = await read(null); assert.deepEqual([r.open, r.cached, r.red], [only, only, true]); assert.match(r.info, /連不上.*沿用上次/);
  const fresh = await open(t, { play: false, teacher: true });
  for (const [text, why] of [[null, /連不上.*先全部開放/], ['"班級","座號"\n"112","5"\n', /少了.*先全部開放/], [sheet(), /沒有班級資料.*先全部開放/]]) {
    fresh.sheet = text;
    r = await fresh.evaluate(async () => {
      await Gates.refresh(0); openTeacher(); const i = $('gateInfo');
      return { open: Gates.data, cached: localStorage.getItem('wangcheng-gates'), info: i.textContent, red: i.classList.contains('is-error') };
    });
    assert.deepEqual([r.open, r.cached, r.red], [null, null, true]); assert.match(r.info, why);
    assert.equal(await fresh.evaluate(() => { Teacher.leave(); const all = ROOMS.every(x => roomUnlock(x.id).open); Teacher.enter(); return all; }), true);
  }
  r = await read(sheet(row('301', [0]))); assert.equal(r.red, false);
  assert.match(await page.evaluate(() => { Teacher.leave(); applyClass('112'); return roomUnlock('pro-01').reason; }), /「112」班，班級選對了嗎/);
});

/* ---------- 共識 3、4、5：題庫 ---------- */
test('地圖以任務說明未點亮的關卡，點亮才揭示名詞；生活例子與關內規則用語一致', { timeout: 60000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => openTools('map'));
  const cards = page.locator('#map button.room');
  assert.deepEqual(await cards.locator('.small').allTextContents(), ['接受石像守衛的考驗', '把失落的回信找回來', '找出正確的城名招牌', '把蓋了郵戳的信分好', '修好符文公告石板']);
  assert.doesNotMatch((await cards.allTextContents()).join(), /用戶端|伺服器|DNS|HTTP|HTML/);
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); renderMap(); });
  assert.deepEqual(await cards.locator('.small').allTextContents(), await page.evaluate(() => ROOMS.map(r => r.topic)));
  assert.equal(await cards.getByText('✓ 完成', { exact: true }).count(), 5);
  const copy = await page.evaluate(() => {
    const r = QUEST_ROOMS;
    return { hall: r['pro-02'].result.life.map(x => x.t), map: r['pro-03'].result.life.map(x => x.t),
      sign: r['pro-03'].quiz[1].rule, sort: JSON.stringify(r['pro-04'].result), reply: JSON.stringify(r['pro-05'].review), html: r['pro-05'].result.html };
  });
  assert.deepEqual(copy.hall, ['搜尋球員名字', '查公車到站']);
  assert.deepEqual(copy.map, ['開學校網站', '認校務系統連結']);
  assert.match(copy.sign, /左邊可以多一個分館名/);
  assert.match(copy.sort, /這關的 301 表示永久搬家/); assert.doesNotMatch(copy.sort, /3 開頭|3 搬家/);
  assert.match(copy.reply, /本關石板依【／大】/); assert.match(copy.html, /成對書寫是好習慣/);
});

test('回信室 4 題 × 27 種填法：石板預覽與判定矛盾 0；選項洗牌後答案仍對', { timeout: 60000 }, async t => {
  const page = await open(t, { play: false });
  const r = await page.evaluate(() => {
    const quiz = QUEST_ROOMS['pro-05'].quiz[0], bad = [], oks = {}, orders = new Set();
    let total = 0;
    for (const it of quiz.items) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
      const picks = [a, b, c], right = it.rows.every((row, i) => picks[i] === row.ans); total++;
      const pv = questRunePreview(picks, it);
      if (pv.ok !== right) bad.push(it.id + picks.join(''));
      if (right) oks[it.id] = pv.html.includes('is-ok');
    }
    let wrongAns = 0;
    for (let n = 0; n < 200; n++) {
      const { item } = QUEST_QUIZ.fill.deal(quiz, 0, []), src = quiz.items.find(i => i.id === item.id);
      item.rows.forEach((row, i) => { if (row.options[row.ans] !== src.rows[i].options[src.rows[i].ans] || [...row.options].sort().join() !== [...src.rows[i].options].sort().join()) wrongAns++; });
      if (!questRunePreview(item.rows.map(row => row.ans), item).ok) wrongAns++;
      orders.add(item.id + item.rows.map(row => row.ans).join(''));
    }
    return { total, bad, oks, wrongAns, orders: orders.size };
  });
  assert.deepEqual([r.total, r.bad, r.wrongAns], [108, [], 0]);
  assert.deepEqual(r.oks, { gate: true, market: true, cat: true, bridge: true });
  assert.ok(r.orders > 20, '正解位置不固定 ' + r.orders);
});

test('五關題庫：每個選項、正解與解釋一致；城門 14 題每次兩類各抽 2；房間與物品成對；冒牌招牌三組輪替', { timeout: 60000 }, async t => {
  const page = await open(t, { play: false });
  const r = await page.evaluate(() => {
    const R = QUEST_ROOMS, bad = [], check = (ok, what) => { if (!ok) bad.push(what); };
    const gate = R['pro-01'].quiz[0];
    check(gate.items.length === 14 && gate.items.filter(i => !i.far).length === 7, '城門 7+7');
    check(new Set(gate.items.map(i => i.id)).size === 14, '城門 id 重複');
    for (const i of gate.items) check(i.ans === Number(i.far) && i.why && i.img, '城門 ' + i.id);
    for (let n = 0; n < 60; n++) { const d = QUEST_QUIZ.sort.deal(gate, 0, []); check(d.length === 4 && d.filter(i => i.far).length === 2, '城門抽題'); }
    for (const g of R['pro-02'].quiz[0].groups) check(g.steps.length === 4 && g.whyByPos.length === 3, 'order ' + g.id);
    for (const i of R['pro-02'].quiz[1].items) check(i.options.join() === '尚未寄出,已送達，還沒收到回信,已收到回信' && i.ans === { send: 0, wait: 1, ok: 2 }[i.group] && i.why, '信使 ' + i.id);
    const pairs = { '藏書閣': '航海圖', '廚房': '麵包食譜', '馬廄': '馬鞍', '鐘樓': '敲鐘時刻表', '藥房': '藥草圖鑑' };
    for (let n = 0; n < 80; n++) {
      const it = R['pro-03'].quiz[0].items()[0], left = it.left(), m = left.match(/送到<b>(.+?)<\/b>的<b>(.+?)<\/b>，找<b>(.+?)<\/b>/);
      const [no, rm, th] = it.rows.map(x => x.options[x.ans]);
      check(m && m[2] === rm && m[3] === th && pairs[rm] === th, '委託配對 ' + rm + th);
      check(left.includes(`${m[1]}：<b>${no}</b>`) && left.includes('今天的名冊'), '名冊與門牌 ' + m[1] + no);
      check(it.rows[1].options.every(x => pairs[x]) && it.rows[2].options.every(x => Object.values(pairs).includes(x)), '選項');
    }
    const cities = new Set();
    for (let n = 0; n < 40; n++) for (const s of QUEST_QUIZ.pick.deal(R['pro-03'].quiz[1], 0, [])) {
      const name = s.prompt.match(/『(.+?)』/)[1], [city, region] = name.split('．'), right = s.shownOptions[s.ansIndex].label;
      cities.add(city);
      check(right.endsWith(name) && right.split('．').length === 3, '招牌正解 ' + right);
      check(s.shownOptions.filter(o => o.label.endsWith(name)).length === 1, '只有一塊對');
      check(s.why.includes(city) && s.why.includes(region), '招牌解釋 ' + name);
    }
    for (const i of R['pro-04'].quiz[0].items) check(i.ans === 'gbyr'.indexOf(i.id[0]) && i.why.includes(['綠印', '藍印', '黃印', '紅印'][i.ans]), '分揀 ' + i.id);
    for (const [id, room] of Object.entries(R).filter(([id]) => id.startsWith('pro-'))) { /* 第 1 章的守衛不問複習題 */
      check(room.review.length === 2 && room.review.every(q => q.options.length === 2 && q.options[0] !== q.options[1] && q.why), 'review ' + id);
      check(room.result.core && (room.result.cards?.length === 4 || room.result.life?.length === 2), 'result ' + id);
    }
    return { bad: [...new Set(bad)], cities: cities.size };
  });
  assert.deepEqual(r, { bad: [], cities: 3 });
  for (const f of await page.evaluate(() => QUEST_ROOMS['pro-01'].quiz[0].items.map(i => i.img))) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('序章關卡裡（含複習題）沒有網頁名詞；第 1 章起守衛可以直接考標籤', { timeout: 60000 }, async t => {
  const page = await open(t, { play: false });
  const hits = await page.evaluate(() => {
    const words = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|403|500|301|200|HTML|標籤|連線|本機|協定|HTTP/i, out = [];
    const scan = (v, p) => {
      if (typeof v === 'string') { const s = v.replace(/<\/?[a-z][^>]*>/g, ''); if (words.test(s)) out.push(p + ':' + v); }
      else if (typeof v === 'function') { try { scan(v(1, '按上'), p + '()'); } catch (e) {} }
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'result') scan(x, p + '.' + k);
    };
    for (const [id, room] of Object.entries(QUEST_ROOMS).filter(([id]) => id.startsWith('pro-'))) { scan(room, id); for (const pg of room.quiz) if (typeof pg.items === 'function') scan(pg.items(), id + '.items'); }
    return out;
  });
  assert.deepEqual(hits, []);
});

/* ---------- 共識 6：結算兩拍 ---------- */
for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1280, 720, false]]) test(`${w}×${h} 五關結算兩拍：一頁放得下、第一下有防連點、重打只有一拍、分揀室四色卡`, { timeout: 180000 }, async t => {
  const page = await open(t, { w, h, touch });
  await page.evaluate(() => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ });
  for (const [n, id] of ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'].entries()) {
    await enter(page, id); await win(page);
    await fits(page, id + ' 第一拍');
    const one = await page.evaluate(() => ({ text: $('questUi').textContent, buttons: [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent), loot: document.querySelector('.q-loot b')?.textContent ?? null, core: !!document.querySelector('.q-core') }));
    assert.deepEqual([one.buttons, one.core], [['繼續'], false]);
    assert.equal((one.text.match(/經驗/g) || []).length, 1);
    assert.equal(!!one.loot, n === 1 || n === 3, id + ' 送武器的關在第一拍秀出來 ' + one.loot);
    await page.evaluate(() => document.querySelector('#questUi .primary').click());
    assert.equal(await page.evaluate(() => !!document.querySelector('.q-core')), false, '1.2 秒內連點不翻頁');
    await page.waitForTimeout(1250); await page.locator('#questUi .primary').click();
    await fits(page, id + ' 第二拍');
    const two = await page.evaluate(id => ({ core: document.querySelector('.q-core').textContent, want: QUEST_ROOMS[id].result.core, life: document.querySelectorAll('.q-life p').length,
      font: Math.min(...[...document.querySelectorAll('.q-core,.q-life b,.q-life span')].map(e => parseFloat(getComputedStyle(e).fontSize))), buttons: [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent) }), id);
    assert.deepEqual([two.core, two.life, two.buttons], [two.want, id === 'pro-04' ? 4 : 2, ['繼續']]);
    assert.ok(two.font >= 15, '字級 ' + two.font);
    await page.waitForTimeout(100); await primary(page); /* v94：第三張「接下來」，原本的兩顆鈕在這張 */
    await fits(page, id + ' 接下來');
    assert.deepEqual(await page.evaluate(() => [!!document.querySelector('.tm-next'), [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent)]), [true, ['回到長廊', '查看裝備']]);
    await primary(page); await corridor(page);
  }
  assert.deepEqual(await page.evaluate(() => {
    const { lv, xp } = S.hero;
    return [lv, xp + Array.from({ length: lv - 1 }, (_, n) => heroNeed(n + 1)).reduce((a, b) => a + b, 0)];
  }), [8, 490], '五關首通精確累積 490 EXP、到 Lv 8');
  await enter(page, 'pro-04'); await win(page); await fits(page, '重打');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#questUi .q-foot button')].map(b => b.textContent)), ['回到長廊', '查看裝備']);
  /* 線索頁可回看完整對照表 */
  await primary(page); await corridor(page);
  await page.evaluate(() => { openTools('tools'); toolsTab('clues'); });
  assert.equal(await page.locator('.q-note-room').count(), 5);
  await page.locator('.q-note-room summary').first().click();
  assert.match(await page.textContent('.q-note-room[open]'), /本機[\s\S]*伺服器/);
});

/* ---------- 共識 7：複習題 ---------- */
test('複習題：第 2～5 關首次挑戰才問、優先抽首答答錯的關、只問一次、不擋關', { timeout: 90000 }, async t => {
  const page = await open(t);
  const card = () => page.evaluate(() => [QuestUi.mode, document.querySelector('.q-review-q')?.textContent ?? null]);
  await enter(page, 'pro-02'); await statue(page);
  assert.deepEqual(await card(), ['quiz', null], '沒有點亮的關就略過');
  await page.evaluate(() => { QuestUi.close(); S.lit.push('pro-01', 'pro-02', 'pro-04'); S.study['pro-02'].first[0] = false; leaveQuest(); }); await corridor(page);
  await enter(page, 'pro-03'); await statue(page);
  const [mode, q] = await card();
  assert.equal(mode, 'card');
  assert.ok(await page.evaluate(q => QUEST_ROOMS['pro-02'].review.some(r => r.q === q), q), '抽答錯過的那一關：' + q);
  await fits(page, '複習題');
  assert.equal(await page.locator('#questUi .q-foot .primary').count(), 0, '兩個選項一樣醒目');
  const hp = await page.evaluate(() => [battleScene.hp, questBossHp(0)]);
  await page.waitForTimeout(300); await page.keyboard.press('Enter'); assert.equal((await card())[1], q, 'Enter 不會亂選');
  await page.keyboard.press('Digit1');
  assert.equal(await page.evaluate(() => typeof S.study.review['pro-03']), 'boolean');
  await primary(page);
  assert.deepEqual(await card(), ['quiz', null]);
  assert.deepEqual(await page.evaluate(() => [battleScene.hp, questBossHp(0)]), hp, '不給戰鬥增益也不扣');
  await page.evaluate(() => { QuestUi.close(); battleScene.quest.meetStatue(); }); await say(page);
  assert.deepEqual(await card(), ['quiz', null], '不重問');
  await page.evaluate(() => { QuestUi.close(); leaveQuest(); }); await corridor(page);
  await enter(page, 'pro-04'); await statue(page); assert.deepEqual(await card(), ['quiz', null], '已點亮的關不問');
});

/* ---------- 共識 8：學習紀錄與冒險證明 ---------- */
test('學習紀錄：首次只記一次、錯誤與敗北累計、重打不覆蓋、CSV 往返；冒險證明一頁看完', { timeout: 120000 }, async t => {
  const page = await open(t, { w: 667, h: 375, touch: true });
  const study = () => page.evaluate(() => [S.study['pro-02'], S.study['pro-01']]);
  await page.evaluate(() => { openTools('map'); }); await page.locator('#proofOpen').click();
  assert.deepEqual(await page.evaluate(() => [$('proofRate').textContent, $('proofWrong').textContent, document.querySelectorAll('#proofLamps .is-lit').length]), ['無紀錄', '無紀錄', 0]);
  await page.locator('#proofClose').click(); await page.evaluate(() => closeTools());
  await enter(page, 'pro-02'); await statue(page);
  await answer(page, false); await primary(page); await answer(page, true); await answer(page, true);
  assert.deepEqual((await study())[0], { first: [false, true], miss: 1, lose: 0, tries: 3, hints: 0 });
  await page.evaluate(() => { const q = battleScene.quest; QuestUi.close(); q.lost(); });
  assert.equal((await study())[0].lose, 1);
  await page.evaluate(() => { QuestUi.close(); leaveQuest(); }); await corridor(page);
  await enter(page, 'pro-02'); await win(page);
  await page.evaluate(() => { QuestUi.close(); leaveQuest(); }); await corridor(page);
  await enter(page, 'pro-02'); await page.evaluate(() => { battleScene.quest.q.pass = false; }); await statue(page);
  await answer(page, true); await answer(page, false); await primary(page);
  assert.deepEqual((await study())[0], { first: [false, true], miss: 2, lose: 1, tries: 5, hints: 0 }, '重打不覆蓋第一次，次數照累計');
  await page.evaluate(() => { QuestUi.close(); leaveQuest(); }); await corridor(page);
  await page.evaluate(() => { openTools('map'); }); await page.locator('#proofOpen').click();
  await page.locator('#proofSeat').fill('1a7');
  assert.deepEqual(await page.evaluate(() => [$('proofCls').textContent, $('proofSeat').value, $('proofRate').textContent, $('proofWrong').textContent, document.querySelectorAll('#proofLamps li').length, document.querySelectorAll('#proofLamps .is-lit').length]),
    ['112 班', '17', '50%（2 頁裡一次答對 1 頁）', '信使大廳', 5, 1]);
  assert.match(await page.textContent('#proofTime'), /^\d{4}\/\d+\/\d+ \d\d:\d\d$/);
  await fits(page, '冒險證明', '.proof-card');
  await page.locator('#proofClose').click(); await page.locator('#proofOpen').click();
  assert.equal(await page.inputValue('#proofSeat'), '17', '座號只存本機');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('#proofPanel').isVisible(), false);
  const before = await page.evaluate(() => JSON.stringify(S.study));
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportCSV())]);
  await page.evaluate(() => { Teacher.enter(); S.study = validStudy(); syncClass(); S.classes[S.cls].study = S.study; });
  await page.setInputFiles('#csvFile', await file.path());
  await page.waitForFunction(() => S.study['pro-02'].miss === 2);
  assert.equal(await page.evaluate(() => JSON.stringify(S.study)), before);
  assert.doesNotMatch(fs.readFileSync(await file.path(), 'utf8'), /proof-seat|座號,17/);
});

test('已點亮的舊 CSV 沒有首答紀錄，重打的實際作答可補進冒險證明', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(async () => {
    Teacher.enter();
    await $('csvFile').onchange({ target: { files: [new File(['班級,112\n已點亮房間,pro-02\n'], 'old.csv')] } });
  });
  await page.waitForFunction(() => S.lit.includes('pro-02'));
  await page.evaluate(() => Teacher.leave());
  await enter(page, 'pro-02'); await statue(page);
  await answer(page, false); await primary(page); await answer(page, true); await answer(page, true);
  assert.deepEqual(await page.evaluate(() => S.study['pro-02']), { first: [false, true], miss: 1, lose: 0 });
  await page.evaluate(() => { QuestUi.close(); leaveQuest(); }); await corridor(page);
  await page.evaluate(() => openTools('map')); await page.locator('#proofOpen').click();
  assert.match(await page.textContent('#proofRate'), /^50%/);
  assert.equal(await page.textContent('#proofWrong'), '信使大廳');
});

/* ---------- 共識 20：首通武器與經驗 ---------- */
test('首通經驗 38；第 2、4 關送自己職業的精良／稀有武器，已持有改送沒有的稀有，都有了給碎片，不送傳說', { timeout: 60000 }, async t => {
  const page = await open(t, { play: false });
  const r = await page.evaluate(() => {
    const bad = [], mine = (job, rare) => GEAR.filter(g => g.job === job && g.rare === rare && !g.base).map(g => g.id);
    for (const job of ['builder', 'mechanic', 'appraiser']) for (let n = 0; n < 30; n++) {
      const give = (id, own) => { const loot = freshLoot(); loot.own.push(...own); const got = roomGift(loot, job, id); return { got, loot }; };
      for (const [id, rare] of [['pro-02', 1], ['pro-04', 2]]) {
        const a = give(id, []);
        if (!(a.got.g.job === job && a.got.g.rare === rare && a.loot.own.includes(a.got.g.id) && a.loot.fresh.includes(a.got.g.id))) bad.push(job + id + '新');
      }
      const b = give('pro-02', mine(job, 1)); if (!(b.got.g?.rare === 2 && !mine(job, 1).includes(b.got.g.id))) bad.push(job + '精良已有');
      const c = give('pro-04', mine(job, 2)); if (!(c.got.g === null && c.got.scraps === LOOT.scrap[2] && c.loot.scraps === LOOT.scrap[2])) bad.push(job + '稀有都有');
      const d = give('pro-02', [...mine(job, 1), ...mine(job, 2)]); if (!(d.got.g === null && d.loot.scraps === LOOT.scrap[1])) bad.push(job + '都有了');
      for (const id of ['pro-01', 'pro-03', 'pro-05']) if (give(id, []).got) bad.push(id + ' 不送');
    }
    return { bad: [...new Set(bad)], xp: HERO_LEVEL.room };
  });
  assert.deepEqual(r, { bad: [], xp: 38 });
});

/* ---------- 共識 19：招式大字 ---------- */
test('招式大字：每招前兩次、半血後補一次、連兩次打中再提醒（多段只算一次）、重打恢復；破綻提示照常', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'pro-03');
  await page.evaluate(() => { const q = battleScene.quest; q.q.pass = true; q.startFight(); });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  const r = await page.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, q = s.quest, out = {};
    s.hurtHero = d => { s.hp -= d; };
    const use = (name, hits = 0, stage) => {
      q.pick = () => name; q.warn.setVisible(false); q.begin(); if (stage) q.act.stage = stage;
      const ctx = q.moveCtx(name); ctx.say('字'); const seen = q.warn.visible;
      for (let i = 0; i < hits; i++) { s.hp = s.maxhp; ctx.hurt(10, 0); }
      return +seen;
    };
    out.first = [use('inkPillars'), use('inkPillars'), use('inkPillars'), use('pageRush'), use('pageRush'), use('pageRush')];
    q.second = true;
    out.half = [use('inkPillars'), use('inkPillars'), use('pageRush'), use('pageRush')];
    out.hitOnce = [use('inkPillars', 3), use('inkPillars'), use('inkPillars')];
    out.hitTwice = [use('inkPillars', 1), use('inkPillars', 2), use('inkPillars'), use('inkPillars')];
    q.warn.setVisible(false); q.begin(); q.act.stage = 'open'; q.moveCtx(q.act.name).say('快攻擊'); out.open = q.warn.visible;
    q.startFight(); out.again = [q.used && Object.keys(q.used).length];
    return out;
  });
  assert.deepEqual(r.first, [1, 1, 0, 1, 1, 0]);
  assert.deepEqual(r.half, [1, 0, 1, 0]);
  assert.deepEqual(r.hitOnce, [0, 0, 0], '多段傷害只算一次');
  assert.deepEqual(r.hitTwice, [0, 0, 1, 0]);
  assert.deepEqual([r.open, r.again], [true, [0]]);
});
