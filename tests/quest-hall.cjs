/* v73 pro-02 信使大廳：資料完整、無網頁名詞、兩頁出題（order→pick）、完整流程、三招命中與躲法、投射物清除、四尺寸 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const FORBID = /瀏覽器|伺服器|請求|回應|網址|網域|DNS|狀態碼|404|500|301|200|HTML|標籤|HTTP|IP/i;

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
  await page.evaluate(async j => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; S.calmMode = false; pickJob(j); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => openRoom('pro-02'));
  await page.waitForFunction(() => battleScene?.quest?.id === 'pro-02' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const next = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
async function lookAll(page) {
  for (const id of ['hall-desk', 'hall-tube', 'hall-counter', 'hall-box']) {
    await page.evaluate(id => battleScene.quest.look(id), id);
    await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page);
  }
}
const checkBox = (page, what, touch) => page.evaluate(([touch]) => {
  const out = [], box = document.querySelector('#questUi');
  for (const e of box.querySelectorAll('button,p,h2,h3,h4,b,li')) {
    if (!e.getClientRects().length) continue;
    const r = e.getBoundingClientRect(), n = (e.textContent.trim() || e.tagName).slice(0, 14);
    if (r.left < -.5 || r.right > innerWidth + .5 || r.top < -.5 || r.bottom > innerHeight + .5) out.push('超出 ' + e.tagName + ':' + n);
    if (e.tagName !== 'B' && e.scrollWidth > e.clientWidth + 1) out.push('字被切 ' + e.tagName + ':' + n);
    if (touch && e.tagName === 'BUTTON' && r.height < 43.5) out.push('太矮 ' + n + '=' + Math.round(r.height));
  }
  return out;
}, [touch]).then(errs => assert.deepEqual(errs, [], what));

test('pro-02 資料完整、招式齊全、預快取列齊、關卡文字不含網頁名詞', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => {
    const r = QUEST_ROOMS['pro-02'];
    const talkTexts = Object.values(r.talk).map(v => typeof v === 'function' ? v(2, 'X') : (typeof v === 'object' ? JSON.stringify(v) : String(v)));
    const propTexts = r.props.flatMap(p => [p.name, p.say, p.note]);
    const quizTexts = r.quiz.flatMap(pg => [pg.rule, ...(pg.groups || []).flatMap(g => [...g.steps, ...(g.whyByPos || [])]), ...(pg.items || []).flatMap(it => [it.prompt, ...it.options, it.why])]);
    return {
      props: r.props.map(p => p.id),
      movesOk: r.boss.moves.every(m => !!QUEST_MOVES[m] && !!r.boss.moveParams[m]),
      tex: Object.values(questTexMap(r)),
      scan: [...talkTexts, ...propTexts, ...quizTexts].join('\n'),
      resultHas: r.result.rows.map(x => x.title).join(' '),
      hp: r.boss.hp
    };
  });
  assert.equal(info.props.length, 4);
  assert.equal(info.movesOk, true);
  assert.doesNotMatch(info.scan, FORBID, '關卡文字不可含網頁名詞');
  assert.match(info.resultHas, /請求/); assert.match(info.resultHas, /回應/);
  assert.deepEqual(info.hp, { builder: 2200, mechanic: 1815, appraiser: 880 });
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of ['hall-npc', 'hall-face', 'hall-desk', 'hall-tube', 'hall-counter', 'hall-box', 'hall-gate', 'hall-foe-face']) {
    assert.ok(sw.includes(`assets/hd73/${f}.webp`), 'sw 缺 ' + f);
  }
});

test('pro-02 完整流程：看四樣→兩頁答錯不扣血且只重出該頁→鍵盤過關→擊敗偷信鬼→點亮與結算', { timeout: 90000 }, async t => {
  const page = await open(t);
  await lookAll(page);
  assert.equal(await page.evaluate(() => questState('pro-02').found.length), 4);
  const hp0 = await page.evaluate(() => battleScene.hp);
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  /* 第 1 頁答錯不扣血並有說明 */
  await page.evaluate(() => {
    const q = battleScene.quest;
    const bad = q.deal.cards.map((_, i) => i);
    if (q.deal.cards[bad[0]].orig === 0) [bad[0], bad[1]] = [bad[1], bad[0]];
    QuestUi.state.order = bad; QuestUi.lock = 0; QuestUi.submit();
  });
  assert.match(await page.textContent('#questUi'), /還沒開口/);
  await primary(page);
  assert.equal(await page.evaluate(() => battleScene.hp), hp0);
  /* 鍵盤完成第 1 頁 → 自動翻第 2 頁 */
  await page.waitForTimeout(300);
  const seq = await page.evaluate(() => battleScene.quest.deal.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1] + 1));
  for (const d of seq) await page.keyboard.press('Digit' + d);
  await page.keyboard.press('Enter');
  assert.equal(await page.textContent('.q-page-no'), '2 / 2');
  /* 第 2 頁答錯不退回第 1 頁 */
  await page.evaluate(() => { QuestUi.state.picks = battleScene.quest.deal.map(i => (i.ansIndex + 1) % 3); QuestUi.lock = 0; QuestUi.submit(); });
  await primary(page);
  assert.equal(await page.textContent('.q-page-no'), '2 / 2');
  /* 第 2 頁鍵盤答對 → 通過 → 開戰 */
  await page.waitForTimeout(300);
  const picks = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
  await page.keyboard.press('Digit' + picks[0]);
  await page.keyboard.press('Digit' + picks[1]);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-02').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => QuestUi.mode === 'card', null, { timeout: 8000 });
  const got = await page.evaluate(() => ({ lit: S.lit, text: $('questUi').textContent, waves: battleScene.quest.waves.length }));
  assert.ok(got.lit.includes('pro-02'));
  assert.match(got.text, /請求/); assert.match(got.text, /回應/); assert.equal(got.waves, 0);
});

test('pro-02 三招站著不動會中、照躲法不會中；倒下／平靜模式／離場清乾淨投射物', { timeout: 90000 }, async t => {
  const page = await open(t);
  await lookAll(page);
  const res = await page.evaluate(() => {
    const s = battleScene, q = s.quest; q.q.pass = true;
    phaserGame.loop.sleep(); s.fxReduced = true; s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    q.startFight(); for (let i = 0; i < 120 && q.phase !== 'fight'; i++) step();
    const runMove = (moveName, setup, tick) => {
      q.waves = []; q.fx.clear(); s.invulnUntil = 0; s.hp = s.maxhp; s.dead = false;
      const hurt = s.hurtHero; let hits = 0; s.hurtHero = function (d, x) { hits++; return hurt.call(this, d, x); };
      q.boss.setPosition(1745, q.floorY); s.hero.setPosition(1480, GROUND_Y); s.syncHeroBody();
      q.act = { name: moveName, stage: 'wind', t: 0, dir: -1, x: s.hero.x };
      setup?.(q, s);
      for (let i = 0; i < 280 && !(q.act?.name === 'rest' && i > 10); i++) {
        tick?.(q, s, i); step();
      }
      s.hurtHero = hurt;
      return hits;
    };
    const out = {};
    out.lettersStand = runMove('letters');
    out.lettersJump = runMove('letters', () => {}, (q, s) => {
      for (const w of q.waves) if (Math.abs(s.hero.x - w.x) < 75 && s.hero.body.blocked.down) BattleInput.jumpTap = true;
    });
    out.rainStand = runMove('letterRain');
    out.rainDodge = runMove('letterRain', () => {}, (q, s) => {
      if (q.act?.spots && q.act.stage === 'wind' && q.act.t > 100) {
        const safe = (q.act.spots[0] + q.act.spots[1]) / 2;
        BattleInput.axisX = Math.abs(s.hero.x - safe) > 10 ? Math.sign(safe - s.hero.x) : 0;
      } else BattleInput.axisX = 0;
    });
    out.pounceStand = runMove('pounce');
    out.pounceDodge = runMove('pounce', () => {}, (q, s) => {
      if (q.act?.name === 'pounce' && q.act.stage === 'wind' && q.act.t > 200) BattleInput.axisX = -q.act.slideDir;
      else BattleInput.axisX = 0;
    });
    /* 投射物殘留清除：平靜模式與 onDown */
    q.waves.push({ move: 'letters', x: 1600, d: -1, v: 440, high: 44, dmg: 15 });
    toggleCalm(); const calmWaves = q.waves.length;
    toggleCalm(); q.phase = 'fight';
    q.waves.push({ move: 'letters', x: 1600, d: -1, v: 440, high: 44, dmg: 15 });
    q.onDown(); const downWaves = q.waves.length;
    return { out, calmWaves, downWaves };
  });
  assert.ok(res.out.lettersStand > 0, '連環飛信站著不動會中');
  assert.equal(res.out.lettersJump, 0, '連環飛信跳過不會中');
  assert.ok(res.out.rainStand > 0, '信雨站著不動會中');
  assert.equal(res.out.rainDodge, 0, '信雨站空隙不會中');
  assert.ok(res.out.pounceStand > 0, '撲搶站著不動會中');
  assert.equal(res.out.pounceDodge, 0, '撲搶閃開不會中');
  assert.deepEqual([res.calmWaves, res.downWaves], [0, 0]);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) {
  test(`pro-02 ${w}×${h} 兩頁題目與結算不溢出、觸控按鈕夠大`, { timeout: 90000 }, async t => {
    const page = await open(t, { w, h, touch });
    await lookAll(page);
    await page.evaluate(() => { battleScene.quest.page = 0; battleScene.quest.ask(); });
    await checkBox(page, 'pro-02 page1 order', touch);
    await page.evaluate(() => { battleScene.quest.page = 1; battleScene.quest.ask(); });
    await checkBox(page, 'pro-02 page2 pick', touch);
    await page.evaluate(() => { QuestUi.close(); battleScene.quest.result(true, ['獲得「信使徽記」', '戰鬥經驗 +95'], { short: '' }); });
    await checkBox(page, 'pro-02 result', touch);
  });
}
