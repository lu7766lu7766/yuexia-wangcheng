/* v73 回信室（pro-05）探索關卡測試：四樣東西、一次一格補石板（送出才畫且真實推算）、墨影缺圖退回與三招、四尺寸版面、無網頁名詞 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOT_DIR = process.env.SHOT_DIR || '';

async function open(t, { w = 1280, h = 720, touch = false, job = 'builder' } = {}) {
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
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => startQuest('pro-05'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-1' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { zoneWorld('pro-05').solved.push('reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-ambush', 'reply-7', 'reply-8', 'reply-short'); save(true); Zones.enter('reply-9', 'back'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'reply-9' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const inQuest = page => page.waitForFunction(() => battleScene?.quest?.id === 'pro-05' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
const next = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
const shot = async (page, name) => { if (SHOT_DIR) { fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(SHOT_DIR, name) }); } };
async function lookAll(page) {
  /* v88 起 pro-05 為分區房間，守衛房無四樣獨立道具 */
  return page;
}
const ask = page => page.evaluate(() => { const q = battleScene.quest; q.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return q.deal; });
const answerAll = (page, right) => page.evaluate(right => {
  const it = battleScene.quest.deal.item;
  QuestUi.state.picks = it.rows.map((r, i) => (i === 1 && !right) ? 0 : r.ans);
  QuestUi.lock = 0; QuestUi.submit();
}, right);
const fight = async page => { await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page); await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 }); };

async function checkBox(page, what, { touch = false, minBtnH = 44, sel = '' } = {}) {
  const errs = await page.evaluate(([touch, minBtnH, sel]) => {
    const out = [], box = document.querySelector('#questUi');
    for (const e of box.querySelectorAll('button,p,h2,h3,h4,b,li,img')) {
      if (!e.getClientRects().length) continue;
      const r = e.getBoundingClientRect(), n = (e.textContent.trim() || e.tagName).slice(0, 14);
      if (r.left < -.5 || r.right > innerWidth + .5 || r.top < -.5 || r.bottom > innerHeight + .5) out.push('超出 ' + e.tagName + ':' + n);
      if (e.tagName !== 'B' && e.scrollWidth > e.clientWidth + 1) out.push('字被切 ' + e.tagName + ':' + n);
      if (touch && e.tagName === 'BUTTON' && r.height < 43.5) out.push('太矮 ' + n + '=' + Math.round(r.height));
    }
    if (sel) for (const b of box.querySelectorAll(sel)) {
      const r = b.getBoundingClientRect();
      if (r.height < minBtnH - .5) out.push(`按鈕過矮 ${b.textContent.trim()}=${Math.round(r.height)}`);
    }
    return out;
  }, [touch, minBtnH, sel]);
  assert.deepEqual(errs, [], what);
}

test('pro-05 資料完整、正式寫 reply-foe 且缺圖退回 enemy-grimoire、符文只用四種、關卡無網頁名詞', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => {
    const r = QUEST_ROOMS['pro-05'], q = r.quiz[0];
    const allowed = new Set(['【大】', '【／大】', '【段】', '【／段】']);
    const badRunes = [];
    for (const it of q.items) for (const row of it.rows) for (const opt of row.options) if (!allowed.has(opt)) badRunes.push(opt);
    const bad = [];
    const scan = (val, path) => {
      if (typeof val === 'string') {
        const text = path.endsWith('.passCard.body') ? val.replace(/^<p>|<\/p>$/g, '') : val;
        if (text.match(/瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|403|500|301|200|HTML|標籤|連線|本機|協定|HTTP|<h1>|<p>/i)) bad.push(path + ':' + val);
      }
      else if (typeof val === 'function') { try { const out = val(1, '按 E'); if (typeof out === 'string') scan(out, path + '()'); } catch {} }
      else if (Array.isArray(val)) val.forEach((v, i) => scan(v, path + '[' + i + ']'));
      else if (val && typeof val === 'object') for (const [k, v] of Object.entries(val)) if (k !== 'result') scan(v, path + '.' + k);
    };
    scan(r, 'pro-05');
    return {
      props: r.props.map(p => [p.id, p.fx]),
      itemCount: q.items.length,
      badRunes,
      bossFile: r.boss.file,
      bossTex: battleScene.quest.bossTex,
      fly: r.boss.fly,
      moves: r.boss.moves.map(m => [m, !!QUEST_MOVES[m], !!r.boss.moveParams[m]]),
      texMap: Object.values(questTexMap('pro-05')),
      bad
    };
  });
  assert.equal(info.props.length, 4);
  assert.equal(new Set(info.props.map(p => p[1])).size, 4, '四樣東西各用獨立 fx');
  assert.equal(info.itemCount, 4);
  assert.deepEqual(info.badRunes, [], '符文只用四種');
  assert.equal(info.bossFile, 'reply-foe');
  assert.equal(info.bossTex, 'foe-ink');
  assert.equal(info.fly, false);
  assert.ok(info.moves.every(m => m[1] && m[2]));
  assert.deepEqual(info.bad, [], '關卡文字不可出現網頁名詞');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...info.texMap, 'assets/hd73/reply-face.webp', 'assets/hd73/reply-foe-face.webp']) {
    assert.ok(sw.includes(f), 'sw.js 缺少 ' + f);
  }
});

test('pro-05 石板推算：少收尾一路變大撐裂、標題沒開大不會變大、全對亮金', { timeout: 60000 }, async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const it = QUEST_ROOMS['pro-05'].quiz[0].items[0]; // 開城門
    const unclosed = questRenderRuneSlab([{ t: 'rune', v: '【大】' }, { t: 'text', v: '今晚開城門', role: 'title' }, { t: 'rune', v: '【大】' }, { t: 'br' }, { t: 'rune', v: '【段】' }, { t: 'text', v: '說明' }, { t: 'rune', v: '【／段】' }], { titleMustBig: true });
    const noTitleBig = questRenderRuneSlab([{ t: 'rune', v: '【段】' }, { t: 'text', v: '今晚開城門', role: 'title' }, { t: 'rune', v: '【／段】' }], { titleMustBig: true });
    const ok = questRenderRuneSlab([{ t: 'rune', v: '【大】' }, { t: 'text', v: '今晚開城門', role: 'title' }, { t: 'rune', v: '【／大】' }, { t: 'br' }, { t: 'rune', v: '【段】' }, { t: 'text', v: '說明' }, { t: 'rune', v: '【／段】' }], { titleMustBig: true });
    return { unclosed, noTitleBig, ok, hasEscaped: QUEST_ROOMS['pro-05'].result.rows[0].title };
  });
  assert.equal(res.unclosed.cracked, true);
  assert.match(res.unclosed.html, /is-big.*說明/, '少了收尾，後面說明也一路變大');
  assert.equal(res.noTitleBig.ok, false);
  assert.match(res.noTitleBig.html, /沒有變大/);
  assert.equal(res.ok.ok, true);
  assert.equal(res.ok.cracked, false);
});

test('pro-05 完整流程：作答時無預覽、送出後才畫石板、答錯不扣血、打贏結算正確跳脫 <h1>/<p>', { timeout: 90000 }, async t => {
  const page = await open(t);
  await shot(page, 'pro05-1280-enter.png');
  await lookAll(page);
  const hp0 = await page.evaluate(() => battleScene.hp);
  await ask(page);
  assert.equal(await page.locator('.q-preview').count(), 0, '選的時候不預覽');
  assert.equal(await page.locator('.q-fill-step-opts button').count(), 3);
  await shot(page, 'pro05-1280-quiz.png');

  /* 答錯時顯示撐裂石板與精準說明 */
  await page.evaluate(() => {
    const it = battleScene.quest.deal.item;
    QuestUi.state.picks = it.rows.map(r => (r.label.includes('標題收尾') ? r.options.indexOf('【大】') : r.ans)); /* 選項有洗牌，按符文找 */
    QuestUi.lock = 0; QuestUi.submit();
  });
  assert.equal(await page.locator('.q-preview.is-bad .q-slab.is-cracked').count(), 1, '少收尾石板裂開');
  assert.match(await page.textContent('#questUi'), /停不下來/);
  await shot(page, 'pro05-1280-wrong.png');
  await primary(page);
  assert.equal(await page.evaluate(() => battleScene.hp), hp0, '答錯不扣血');

  /* 全對後先顯示亮金石板再進對戰 */
  await answerAll(page, true);
  assert.equal(await page.locator('.q-preview.is-ok .q-slab').count(), 1);
  await primary(page);
  assert.deepEqual(await page.evaluate(() => [questState('pro-05').pass, S.lit.includes('pro-05')]), [true, false]);
  await fight(page);
  assert.equal(await page.evaluate(() => battleScene.quest.maxhp), 2800);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  /* 第二拍只留一句話；完整對照表收在線索頁 */
  await primary(page);
  assert.match(await page.textContent('.q-core'), /HTML/);
  const notes = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = questNotesHtml(); return [d.textContent, d.querySelectorAll('h1').length]; });
  assert.match(notes[0], /<h1>…<\/h1>/, '線索頁顯示跳脫後的 <h1>…</h1>');
  assert.match(notes[0], /<p>…<\/p>/, '線索頁顯示跳脫後的 <p>…</p>');
  assert.equal(notes[1], 0, '不可真的解析成 h1 標籤');
  assert.equal(await page.evaluate(() => S.lit.includes('pro-05')), true);
  await shot(page, 'pro05-1280-result.png');
});

test('pro-05 鍵盤與觸控都能完成一次一格補石板', { timeout: 60000 }, async t => {
  const page = await open(t, { touch: true });
  await lookAll(page);
  await ask(page);
  await page.waitForTimeout(300);
  await page.locator('[data-fill-row="2"]').click();
  assert.equal(await page.evaluate(() => QuestUi.state.at), 2);
  const ans = await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans));
  for (let i = 0; i < ans.length; i++) {
    await page.locator('[data-fill-row="' + i + '"]').click();
    await page.keyboard.press('Digit' + (ans[i] + 1));
  }
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.q-preview.is-ok').count(), 1);
});

test('pro-05 三招：站著不動會中、照正確躲法不中；浮台也躲不掉失控符文；無殘留投射物', { timeout: 90000 }, async t => {
  const page = await open(t);
  await lookAll(page); await ask(page); await answerAll(page, true); await primary(page); await fight(page);
  const res = await page.evaluate(() => {
    const s = battleScene, q = s.quest; phaserGame.loop.sleep(); s.fxReduced = true; s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const runMove = (name, dodgeFn, startY = GROUND_Y) => {
      let took = 0;
      s.hero.setPosition(440, startY); s.hero.setVelocity(0, 0); s.syncHeroBody();
      q.boss.setPosition(690, q.floorY);
      s.hp = s.maxhp; s.invulnUntil = 0; s.dead = false;
      const origHurt = s.hurtHero;
      s.hurtHero = function (d, x) { took += d; };
      q.waves = []; q.act = { name, stage: 'wind', t: 0, dir: -1, x: s.hero.x };
      for (let i = 0; i < 420; i++) {
        BattleInput.axisX = 0; BattleInput.jumpTap = false;
        dodgeFn(s, q);
        step();
        if (q.act?.stage === 'open' && q.waves.length === 0) break;
      }
      s.hurtHero = origHurt;
      return { took };
    };
    const out = {
      quillStand: runMove('quillRain', () => {}),
      quillDodge: runMove('quillRain', (s, q) => { if (q.act?.stage === 'act' || q.waves.length) BattleInput.axisX = 1; }),
      waveStand: runMove('inkWave', () => {}),
      waveDodge: runMove('inkWave', (s, q) => { for (const w of q.waves) if (Math.abs(s.hero.x - w.x) < 100 && s.hero.body.blocked.down) BattleInput.jumpTap = true; }),
      runeStand: runMove('rogueRune', () => {}),
      runePlatform: runMove('rogueRune', (s, q) => { const x = q.act?.safeX > 540 ? 150 : 1010; s.hero.setPosition(x, GROUND_Y - 125); s.syncHeroBody(); }, GROUND_Y - 125),
      runeDodge: runMove('rogueRune', (s, q) => { if (q.act?.safeX !== undefined && Math.abs(s.hero.x - q.act.safeX) > 20) BattleInput.axisX = Math.sign(q.act.safeX - s.hero.x); })
    };
    q.waves = [{ move: 'inkWave', x: 1600, d: -1, v: 300 }]; q.onDown(); out.afterDown = q.waves.length;
    q.waves = [{ move: 'inkWave', x: 1600, d: -1, v: 300 }]; q.unlock(); out.afterUnlock = q.waves.length;
    return out;
  });
  assert.ok(res.quillStand.took > 0, '筆槍雨站著必中');
  assert.equal(res.quillDodge.took, 0, '筆槍雨一直走不中');
  assert.ok(res.waveStand.took > 0, '大字墨浪站著必中');
  assert.equal(res.waveDodge.took, 0, '大字墨浪跳起不中');
  assert.ok(res.runeStand.took > 0, '失控符文站著必中');
  assert.ok(res.runePlatform.took > 0, '失控符文在浮台上也算危險');
  assert.equal(res.runeDodge.took, 0, '失控符文走進光圈不中');
  assert.deepEqual([res.afterDown, res.afterUnlock], [0, 0]);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) {
  test(`pro-05 ${w}×${h} 題目、石板結果與結算不溢出、不切字`, { timeout: 90000 }, async t => {
    const page = await open(t, { w, h, touch });
    await lookAll(page);
    await ask(page);
    await checkBox(page, 'pro-05 quiz', { touch, minBtnH: 46, sel: '.q-fill-step-opts button' });
    if (w === 667) await shot(page, 'pro05-667-quiz.png');
    await answerAll(page, true);
    await checkBox(page, 'pro-05 slab ok', { touch, minBtnH: 44 });
    await primary(page);
    await fight(page);
    await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
    await checkBox(page, 'pro-05 result', { touch, minBtnH: 44 });
    await primary(page);
    await checkBox(page, 'pro-05 result 2', { touch, minBtnH: 44 });
    if (w === 667) await shot(page, 'pro05-667-result.png');
  });
}
