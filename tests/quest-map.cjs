/* v73 pro-03 地圖室：資料完整、動態題目、無網頁名詞、低空懸浮三職可打、三招命中與躲法、四尺寸 */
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
  await page.evaluate(async j => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob(j); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => startQuest('pro-03'));
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-1' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  await page.evaluate(() => { zoneWorld('pro-03').solved.push('map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8', 'trunk'); save(true); Zones.enter('map-9', 'back'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'map-9' && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
  return page;
}
const next = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
async function lookAll(page) {
  /* v87 起 pro-03 為分區房間，守衛房無四樣獨立道具 */
  return page;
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

test('pro-03 資料完整、動態題庫必含相似名與門牌、無網頁名詞、結算含網址範例', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(() => {
    const r = QUEST_ROOMS['pro-03'];
    const talkTexts = Object.values(r.talk).map(v => typeof v === 'function' ? v(2, 'X') : (typeof v === 'object' ? JSON.stringify(v) : String(v)));
    const propTexts = r.props.flatMap(p => [p.name, p.say, p.note]);
    const p1 = r.quiz[0].items(), p2 = r.quiz[1].items();
    const quizTexts = [r.quiz[0].rule, r.quiz[1].rule, p1[0].left(), ...p1[0].rows.flatMap(x => [x.label, ...x.options, x.why]), ...p2.flatMap(x => [x.prompt, ...x.options, x.why])];
    /* 確認第一頁名冊含 4 行、相似名存在於選項 */
    const rosterCount = (p1[0].left().match(/<span>/g) || []).length;
    const twinOk = p1[0].rows[0].options.length === 3 && p1[0].rows[0].why.includes('是 ');
    return {
      movesOk: r.boss.moves.every(m => !!QUEST_MOVES[m] && !!r.boss.moveParams[m]),
      rosterCount, twinOk,
      p2Count: p2.length,
      p2Ends: p2.map(x => x.options[x.ans]),
      scan: [...talkTexts, ...propTexts, ...quizTexts].join('\n'),
      resHtml: r.result.html,
      hp: r.boss.hp
    };
  });
  assert.equal(info.movesOk, true);
  assert.equal(info.rosterCount, 4);
  assert.equal(info.twinOk, true);
  assert.equal(info.p2Count, 3); /* 冒牌招牌三組地名輪替 */
  assert.doesNotMatch(info.scan, FORBID, '關卡文字不可含網頁名詞');
  assert.match(info.resHtml, /library\.example\.org/);
  assert.match(info.resHtml, /fake\.example/);
  assert.deepEqual(info.hp, { builder: 2400, mechanic: 1980, appraiser: 960 });
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of ['map-npc', 'map-face', 'map-book', 'map-post', 'map-envelope', 'map-sign', 'map-gate', 'map-foe-face']) {
    assert.ok(sw.includes(`assets/hd73/${f}.webp`), 'sw 缺 ' + f);
  }
});

test('pro-03 完整流程：看四樣→即時預覽填地址→辨真偽招牌→擊敗地圖冊→點亮與結算', { timeout: 90000 }, async t => {
  const page = await open(t);
  await lookAll(page);
  const hp0 = await page.evaluate(() => battleScene.hp);
  await page.evaluate(() => { battleScene.quest.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
  assert.equal(await page.textContent('.q-page-no'), '1 / 2');
  /* 第 1 頁答錯不扣血，並驗證即時預覽會變動 */
  const pv0 = await page.textContent('.q-preview');
  await page.keyboard.press('Digit1');
  assert.notEqual(await page.textContent('.q-preview'), pv0, '即時預覽隨點選更新');
  await page.evaluate(() => {
    const it = battleScene.quest.deal.item;
    QuestUi.state.picks = it.rows.map((r, i) => i ? r.ans : (r.ans + 1) % 3);
    QuestUi.lock = 0; QuestUi.submit();
  });
  assert.equal(await page.evaluate(() => battleScene.hp), hp0);
  await primary(page);
  await page.waitForTimeout(300);
  /* 鍵盤完成第 1 頁 */
  const rowAns = await page.evaluate(() => battleScene.quest.deal.item.rows.map(r => r.ans + 1));
  for (const a of rowAns) await page.keyboard.press('Digit' + a);
  await page.keyboard.press('Enter');
  assert.equal(await page.textContent('.q-page-no'), '2 / 2');
  /* 鍵盤完成第 2 頁 */
  await page.waitForTimeout(300);
  const p2Ans = await page.evaluate(() => battleScene.quest.deal.map(i => i.ansIndex + 1));
  await page.keyboard.press('Digit' + p2Ans[0]);
  await page.keyboard.press('Digit' + p2Ans[1]);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => questState('pro-03').pass), true);
  await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
  /* 驗證低空懸浮底部離地 ≤ 50 */
  const gap = await page.evaluate(() => GROUND_Y - (battleScene.quest.boss.y + battleScene.quest.data.boss.height / 2));
  assert.ok(gap <= 50, '地圖冊底部離地應 ≤50，實際 ' + gap);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  const got = await page.evaluate(() => ({ lit: S.lit, text: $('questUi').textContent, waves: battleScene.quest.waves.length }));
  assert.ok(got.lit.includes('pro-03'));
  assert.equal(got.waves, 0);
  await primary(page);
  assert.match(await page.textContent('.q-core'), /DNS[\s\S]*網域/);
  assert.match(await page.evaluate(() => questNotesHtml()), /fake\.example/);
});

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`pro-03 ${job} 地面普攻打得到低空懸浮地圖冊`, { timeout: 60000 }, async t => {
    const page = await open(t, { job });
    const hit = await page.evaluate(() => {
      const s = battleScene, q = s.quest; q.q.pass = true;
      phaserGame.loop.sleep(); s.fxReduced = true; s.fxHitstop = () => {};
      let now = s.time.now;
      const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
      q.startFight(); for (let i = 0; i < 120 && q.phase !== 'fight'; i++) step();
      q.act = { name: 'rest', t: 0, len: 9999 }; q.home = 585;
      q.boss.setPosition(585, q.data.boss.restY);
      s.hero.setPosition(S.job === 'appraiser' ? 320 : 490, GROUND_Y); s.syncHeroBody();
      const hp0 = q.boss.getData('hp');
      for (let i = 0; i < 60 && q.boss.getData('hp') === hp0; i++) { s.attack(1); step(); }
      return hp0 - q.boss.getData('hp');
    });
    assert.ok(hit > 0, job + ' 應打得到低空懸浮地圖冊');
  });
}

test('pro-03 三招站著不動會中、照躲法不會中；倒下清乾淨投射物', { timeout: 90000 }, async t => {
  const page = await open(t);
  await lookAll(page);
  const res = await page.evaluate(() => {
    const s = battleScene, q = s.quest; q.q.pass = true;
    phaserGame.loop.sleep(); s.fxReduced = true; s.fxHitstop = () => {};
    let now = s.time.now;
    const step = (d = 1000 / 60) => { now = Math.max(now, s.time.now) + d; phaserGame.step(now, d); };
    q.startFight(); for (let i = 0; i < 120 && q.phase !== 'fight'; i++) step();
    const runMove = (moveName, tick) => {
      q.waves = []; q.fx.clear(); s.invulnUntil = 0; s.hp = s.maxhp; s.dead = false;
      const hurt = s.hurtHero; let hits = 0; s.hurtHero = function (d, x) { hits++; return hurt.call(this, d, x); };
      q.boss.setPosition(585, q.floorY); s.hero.setPosition(340, GROUND_Y); s.syncHeroBody();
      const dir = QUEST_MOVES[moveName].pickDir ? QUEST_MOVES[moveName].pickDir(q.moveCtx(moveName), q.boss, s.hero) : -1;
      q.act = { name: moveName, stage: 'wind', t: 0, dir, x: s.hero.x };
      for (let i = 0; i < 320 && !(q.act?.name === 'rest' && i > 10); i++) { tick?.(q, s); step(); }
      s.hurtHero = hurt;
      return hits;
    };
    const out = {};
    out.inkStand = runMove('inkPillars');
    out.inkDodge = runMove('inkPillars', (q, s) => {
      if (q.act?.spots && q.act.stage === 'wind') {
        const safe = (q.act.spots[0] + q.act.spots[1]) / 2;
        BattleInput.axisX = Math.abs(s.hero.x - safe) > 10 ? Math.sign(safe - s.hero.x) : 0;
      } else BattleInput.axisX = 0;
    });
    out.boomStand = runMove('pageBoomerang');
    out.boomJump = runMove('pageBoomerang', (q, s) => {
      for (const w of q.waves) if (w.phase !== 'pause' && Math.abs(s.hero.x - w.x) < 85 && s.hero.body.blocked.down) BattleInput.jumpTap = true;
    });
    out.rushStand = runMove('pageRush');
    out.rushJump = runMove('pageRush', (q, s) => {
      const a = q.act;
      if (a?.name === 'pageRush' && a.stage === 'act') {
        const ahead = (s.hero.x - q.boss.x) * a.dir;
        if (ahead > 0 && ahead < 240 && s.hero.body.blocked.down) BattleInput.jumpTap = true;
      }
    });
    q.waves.push({ move: 'pageBoomerang', x0: 540, x: 340, endX: 40, d: -1, v: 500, pauseMs: 250, high: 42, dmg: 16, phase: 'out', pauseT: 0 });
    q.phase = 'fight';
    q.waves.push({ move: 'pageBoomerang', x0: 540, x: 340, endX: 40, d: -1, v: 500, pauseMs: 250, high: 42, dmg: 16, phase: 'out', pauseT: 0 });
    q.onDown(); const downWaves = q.waves.length;
    return { out, downWaves };
  });
  assert.ok(res.out.inkStand > 0, '墨柱站著不動會中');
  assert.equal(res.out.inkDodge, 0, '墨柱站空隙不會中');
  assert.ok(res.out.boomStand > 0, '迴旋書頁站著不動會中');
  assert.equal(res.out.boomJump, 0, '迴旋書頁跳兩次不會中');
  assert.ok(res.out.rushStand > 0, '翻頁衝站著不動會中');
  assert.equal(res.out.rushJump, 0, '翻頁衝跳過不會中');
  assert.equal(res.downWaves, 0);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) {
  test(`pro-03 ${w}×${h} 兩頁題目與結算不溢出、觸控按鈕夠大`, { timeout: 90000 }, async t => {
    const page = await open(t, { w, h, touch });
    await lookAll(page);
    await page.evaluate(() => { battleScene.quest.page = 0; battleScene.quest.ask(); });
    await checkBox(page, 'pro-03 page1 fill', touch);
    await page.evaluate(() => { battleScene.quest.page = 1; battleScene.quest.ask(); });
    await checkBox(page, 'pro-03 page2 pick', touch);
    await page.evaluate(() => { QuestUi.close(); battleScene.quest.result(true, ['獲得「地圖徽記」', '戰鬥經驗 +95'], { short: '' }); });
    await checkBox(page, 'pro-03 result', touch);
  });
}
