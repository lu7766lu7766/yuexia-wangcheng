/* v87 起 pro-04 是分區房間：出題與對戰在分揀室深處的守衛房（機關解謎見 sort-v87）。
   舊房間的四座印泥台不在了，所以「看四樣」那一步拿掉，其餘檢查照舊。 */
/* v73 分揀室（pro-04）探索關卡測試：四座印泥台、逐封四色印章、骨頭總管三招、四尺寸版面、無網頁名詞 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const SHOT_DIR = process.env.SHOT_DIR || '';
const WEB_WORDS = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|403|500|301|200|HTML|標籤|連線|本機|協定|HTTP/i;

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
  await page.evaluate(() => startQuest('pro-04'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'sort-1' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { zoneWorld('pro-04').solved.push('sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-ambush', 'sort-7', 'sort-8'); save(true); Zones.enter('sort-9', 'back'); });
  await inQuest(page);
  return page;
}
const inQuest = page => page.waitForFunction(() => battleScene?.quest?.id === 'pro-04' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
const next = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
const shot = async (page, name) => { if (SHOT_DIR) { fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(SHOT_DIR, name) }); } };
const ask = page => page.evaluate(() => { const q = battleScene.quest; q.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return q.deal; });
const answerAll = (page, right) => page.evaluate(right => {
  const q = battleScene.quest;
  q.deal.forEach((it, i) => QuestUi.choose(i, i || right ? it.ans : (it.ans + 1) % 4));
  QuestUi.lock = 0; QuestUi.submit();
}, right);
const fight = async page => { await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page); await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 }); };
const stepFrames = (page, fn) => page.evaluate(fn);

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
    if (sel) for (const b of box.querySelectorAll(sel)) {
      const r = b.getBoundingClientRect();
      if (r.width < minBtnW - .5 || r.height < minBtnH - .5) out.push(`按鈕過小 ${b.textContent.trim()}=${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }, [touch, minBtnW, minBtnH, sel]);
  assert.deepEqual(errs, [], what);
}

test('pro-04 資料完整、招式齊全、圖檔列入 sw.js、關卡文字不含網頁名詞', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => {
    const r = QUEST_ROOMS['pro-04'], q = r.quiz[0];
    const samples = Array.from({ length: 40 }, () => new Set(QUEST_QUIZ.sort.deal(q, 0, []).map(i => i.ans)).size);
    const bad = [];
    const scan = (val, path) => {
      if (typeof val === 'string') {
        const text = path.endsWith('.passCard.body') ? val.replace(/^<p>|<\/p>$/g, '') : val;
        if (text.match(/瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|403|500|301|200|HTML|標籤|連線|本機|協定|HTTP/i)) bad.push(path + ':' + val);
      }
      else if (typeof val === 'function') { try { const out = val(1, '按 E'); if (typeof out === 'string') scan(out, path + '()'); } catch {} }
      else if (Array.isArray(val)) val.forEach((v, i) => scan(v, path + '[' + i + ']'));
      else if (val && typeof val === 'object') for (const [k, v] of Object.entries(val)) if (k !== 'result') scan(v, path + '.' + k);
    };
    scan(r, 'pro-04');
    return {
      props: r.props.map(p => [p.id, p.fx]),
      itemCount: q.items.length,
      opts: q.options.map(o => [o.label, o.icon, o.tone]),
      minCats: Math.min(...samples),
      hasThreeOnly: samples.includes(3),
      bossTex: battleScene.quest.bossTex,
      fly: r.boss.fly,
      moves: r.boss.moves.map(m => [m, !!QUEST_MOVES[m], !!r.boss.moveParams[m]]),
      texMap: Object.values(questTexMap('pro-04')),
      bad
    };
  });
  assert.equal(info.props.length, 4);
  assert.equal(new Set(info.props.map(p => p[1])).size, 4, '四座印泥台各用獨立 fx');
  assert.equal(info.itemCount, 12);
  assert.deepEqual(info.opts, [['收到了', 'check', 'green'], ['改送', 'arrow', 'blue'], ['查地址或資格', 'search', 'yellow'], ['等修復', 'gear', 'red']]);
  assert.ok(info.minCats >= 3, '抽題至少三色');
  assert.ok(info.hasThreeOnly, '抽題不一定四色各一');
  assert.equal(info.bossTex, 'foe-skeleton');
  assert.equal(info.fly, false);
  assert.ok(info.moves.every(m => m[1] && m[2]));
  assert.deepEqual(info.bad, [], '關卡文字不可出現網頁名詞');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of [...info.texMap, 'assets/hd73/sort-face.webp', 'assets/hd73/sort-foe-face.webp']) {
    assert.ok(sw.includes(f), 'sw.js 缺少 ' + f);
  }
});

test('pro-04 完整流程：逐封蓋章（答錯說明不扣血＋提示＋減量）→打贏點亮領獎', { timeout: 90000 }, async t => {
  const page = await open(t);
  await shot(page, 'pro04-1280-enter.png');
  const hp0 = await page.evaluate(() => battleScene.hp);
  await ask(page);
  assert.equal(await page.locator('.q-step-tab').count(), 4);
  assert.equal(await page.locator('.q-step-opt svg').count(), 4, '四色印章皆附圖案');
  assert.equal(await page.locator('.q-submit').isDisabled(), true);
  await shot(page, 'pro04-1280-quiz.png');

  /* 答錯 3 次驗證說明、提示、減量且不扣血 */
  for (let n = 1; n <= 3; n++) {
    const bad = await page.evaluate(() => battleScene.quest.deal[0]);
    await answerAll(page, false);
    const txt = await page.textContent('#questUi');
    assert.ok(txt.includes(bad.why), '顯示答錯原因');
    assert.equal(/分揀長/.test(txt), n >= 1, '第 1 次起給提示');
    if (n === 1) await shot(page, 'pro04-1280-wrong.png');
    await primary(page);
    const nowLen = await page.evaluate(() => battleScene.quest.deal.length);
    assert.equal(nowLen, n < 3 ? 4 : 2, '連錯 3 次減量');
  }
  assert.equal(await page.evaluate(() => battleScene.hp), hp0, '答錯不扣血');

  /* 過關開打→擊敗點亮 */
  await answerAll(page, true);
  assert.deepEqual(await page.evaluate(() => [questState('pro-04').pass, S.lit.includes('pro-04')]), [true, false]);
  await fight(page);
  assert.equal(await page.evaluate(() => battleScene.quest.maxhp), 2600);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  /* 四色卡在結算第二拍 */
  await primary(page);
  const text = await page.textContent('#questUi');
  assert.match(text, /200/); assert.match(text, /301/); assert.match(text, /404/); assert.match(text, /500/);
  assert.equal(await page.evaluate(() => S.lit.includes('pro-04')), true);
  await shot(page, 'pro04-1280-result.png');
});

test('pro-04 鍵盤與觸控都能完成逐封蓋章', { timeout: 60000 }, async t => {
  const page = await open(t, { touch: true });
  await ask(page);
  await page.waitForTimeout(300);
  /* 觸控切換分頁與回頭改 */
  await page.locator('.q-step-tab').nth(1).click();
  await page.locator('.q-step-opt').nth(2).click();
  assert.equal(await page.evaluate(() => QuestUi.state.picks[1]), 2);
  /* 鍵盤補齊並回頭用 Digit1..4 改回正解後 Enter 送出 */
  const ans = await page.evaluate(() => battleScene.quest.deal.map(i => i.ans));
  for (let i = 0; i < ans.length; i++) {
    await page.locator('.q-step-tab').nth(i).click();
    await page.keyboard.press('Digit' + (ans[i] + 1));
  }
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-04').pass), true);
});

test('pro-04 三招：站著不動會中、照正確躲法不中；倒下/離場無殘留投射物', { timeout: 90000 }, async t => {
  const page = await open(t);
  await ask(page); await answerAll(page, true); await fight(page);
  const res = await page.evaluate(() => {
    const s = battleScene, q = s.quest; phaserGame.loop.sleep(); s.fxReduced = true; s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    const runMove = (name, dodgeFn) => {
      let took = 0;
      s.hero.setPosition(q.data.bossX - 250, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody();
      q.boss.setPosition(q.data.bossX, q.floorY);
      s.hp = s.maxhp; s.invulnUntil = 0; s.dead = false;
      const origHurt = s.hurtHero;
      s.hurtHero = function (d, x) { took += d; };
      q.waves = []; q.act = { name, stage: 'wind', t: 0, dir: -1, x: s.hero.x };
      for (let i = 0; i < 360; i++) {
        BattleInput.axisX = 0; BattleInput.jumpTap = false;
        dodgeFn(s, q);
        step();
        if (q.act?.stage === 'open' && q.waves.length === 0) break;
      }
      s.hurtHero = origHurt;
      const openReached = q.act?.stage === 'open' || q.act?.name === 'rest';
      return { took, openReached };
    };
    const out = {
      stampStand: runMove('stampDrop', () => {}),
      stampDodge: runMove('stampDrop', (s, q) => { if (q.act?.stage === 'wind' && Math.abs(s.hero.x - q.act.x) < 120) BattleInput.axisX = -1; }),
      boneStand: runMove('boneThrow', () => {}),
      boneDodge: runMove('boneThrow', (s, q) => { for (const w of q.waves) if (w.kind === 'low' && Math.abs(s.hero.x - w.x) < 80 && s.hero.body.blocked.down) BattleInput.jumpTap = true; }),
      swordStand: runMove('swordDash', () => {}),
      swordDodge: runMove('swordDash', (s, q) => { if (q.act?.stage === 'act' && q.act.sub === 'raise' && q.act.t >= 260 && s.hero.body.blocked.down) BattleInput.jumpTap = true; })
    };
    /* 殘留檢查：倒下、離場 */
    q.waves = [{ move: 'boneThrow', x: 800, y: GROUND_Y - 22, d: -1, v: 400, rot: 0, kind: 'low' }];
    q.onDown(); out.afterDown = q.waves.length;
    q.waves = [{ move: 'boneThrow', x: 800, y: GROUND_Y - 22, d: -1, v: 400, rot: 0, kind: 'low' }];
    q.waves = [{ move: 'boneThrow', x: 800, y: GROUND_Y - 22, d: -1, v: 400, rot: 0, kind: 'low' }];
    q.unlock(); out.afterUnlock = q.waves.length;
    return out;
  });
  assert.ok(res.stampStand.took > 0, '天降大印站著必中');
  assert.equal(res.stampDodge.took, 0, '天降大印走開不中');
  assert.ok(res.boneStand.took > 0, '飛骨站著必中低骨');
  assert.equal(res.boneDodge.took, 0, '飛骨高骨站地、低骨跳起不中');
  assert.ok(res.swordStand.took > 0, '拖劍突進站著必中');
  assert.equal(res.swordDodge.took, 0, '拖劍突進跳起不中');
  assert.deepEqual([res.afterDown, res.afterUnlock], [0, 0]);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) {
  test(`pro-04 ${w}×${h} 題目與結算不溢出、不切字、印章鈕 ≥130×46`, { timeout: 90000 }, async t => {
    const page = await open(t, { w, h, touch });
      await ask(page);
    await checkBox(page, 'pro-04 quiz', { touch, minBtnW: 130, minBtnH: 46, sel: '.q-step-opt' });
    if (w === 667) await shot(page, 'pro04-667-quiz.png');
    await answerAll(page, true);
    await fight(page);
    await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
    await checkBox(page, 'pro-04 result', { touch, minBtnH: 44 });
    await primary(page);
    await checkBox(page, 'pro-04 result 2', { touch, minBtnH: 44 });
    if (w === 667) await shot(page, 'pro04-667-result.png');
  });
}
