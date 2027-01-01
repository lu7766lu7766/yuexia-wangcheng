require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v72 城門探索關卡：守門人給線索 → 沿路四樣東西 → 石像守衛出題 → 必須對戰 → 打贏才點亮與領獎 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { w = 1280, h = 720, touch = false, job = 'builder' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.missing = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    if (fs.existsSync(file)) return route.fulfill({ path: file });
    page.missing.push(url.pathname); return route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  await page.evaluate(() => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ openRoom('pro-01'); });
  await inQuest(page);
  return page;
}
const inQuest = page => page.waitForFunction(() => battleScene?.quest && battleScene.hero?.body?.blocked.down, null, { timeout: 30000 });
const next = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
async function lookAll(page) {
  for (const id of ['clock', 'mirror', 'lamp', 'dovecote']) {
    await page.evaluate(id => battleScene.quest.look(id), id); await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page);
  }
}
const ask = page => page.evaluate(() => { const q = battleScene.quest; q.meetStatue(); while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return q.deal.map(i => i.id); });
const answer = (page, right) => page.evaluate(right => { const q = battleScene.quest; q.deal.forEach((it, i) => QuestUi.choose(i, i || right ? it.far : !it.far)); QuestUi.submit(); }, right);
const primary = page => page.evaluate(() => { QuestUi.lock = 0; document.querySelector('#questUi .primary').click(); });
const fight = async page => { await page.waitForFunction(() => QuestUi.mode === 'say'); await next(page); await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 }); };
const toPass = async page => { await lookAll(page); await ask(page); await answer(page, true); };

test('v72 圖檔都在，進場不缺圖；離線清單列了全部城門圖', { timeout: 60000 }, async t => {
  const page = await open(t);
  assert.deepEqual(page.missing.filter(p => p.includes('hd72')), []);
  const files = await page.evaluate(() => [...Object.values(questTexMap('pro-01')), ...['face-keeper', 'face-statue'].map(f => questImg('pro-01', f)), ...QUEST_ROOMS['pro-01'].quiz[0].items.map(i => i.img)]);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of files) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  for (const f of files) assert.ok(sw.includes(f), '離線清單 ' + f);
});

test('v72 完整流程：看四樣→守衛出題→答對仍不算過關→一定要打贏→點亮、裝備、碎片、經驗只給一次', { timeout: 90000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { battleScene.hero.x = 285; }); await page.waitForFunction(() => battleScene.heroMark.kind === 'new' && battleScene.nearDoor.id === 'keeper'); await page.evaluate(() => tryEnterDoor());
  assert.equal(await page.evaluate(() => QuestUi.mode), 'say'); await next(page);
  await page.evaluate(() => battleScene.quest.meetStatue()); assert.match(await page.textContent('#questLine'), /還沒查完/); await next(page);
  assert.equal(await page.evaluate(() => QuestUi.open), false, '線索沒看完不出題');
  await lookAll(page); assert.deepEqual(await page.evaluate(() => [questState('pro-01').found.length, S.clues.length]), [4, 4]);
  const deal = await ask(page); assert.equal(deal.length, 4);
  assert.equal(await page.evaluate(() => battleScene.quest.deal.filter(i => i.far).length), 2, '兩類各兩件');
  assert.equal(await page.locator('.q-submit').isDisabled(), true, '沒選完不能送出');
  await answer(page, true); assert.deepEqual(await page.evaluate(() => [questState('pro-01').pass, S.lit.length, S.moonShards || 0]), [true, 0, 0], '答對只是取得挑戰資格');
  await fight(page);
  const before = await page.evaluate(() => ({ hp: battleScene.boss.getData('hp'), xp: S.hero.xp, lv: S.hero.lv, arena: battleScene.worldL }));
  assert.deepEqual([before.hp, before.arena], [2000, 1160]);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.damageBoss(1040, 1, true); }); assert.equal(await page.evaluate(() => battleScene.quest.shield), true, '半血怒吼時打不動');
  await page.waitForFunction(() => !battleScene.quest.shield); await page.evaluate(() => battleScene.damageBoss(9999, 1, true));
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 });
  const got = await page.evaluate(() => ({ lit: S.lit, quest: questState('pro-01'), gear: S.equipment.length, shards: S.moonShards, xp: S.hero.xp, lv: S.hero.lv, text: $('questUi').textContent }));
  assert.deepEqual([got.lit, got.quest.pass, got.quest.lose], [['pro-01'], false, 0]); assert.ok(got.gear > 0 && got.shards > 0 && (got.lv > before.lv || got.xp > before.xp));
  /* 第一拍只給戰利品；第二拍一句話＋生活例子，完整對照表收進線索頁 */
  assert.equal((got.text.match(/經驗/g) || []).length, 1);
  await primary(page); assert.match(await page.textContent('.q-core'), /手機[\s\S]*連線/);
  assert.match(await page.evaluate(() => questNotesHtml()), /本機[\s\S]*伺服器/);
  await primary(page); await primary(page); /* v94：今天記住 → 接下來 → 離開 */
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down);
  /* 點亮後還進得去，可是守衛倒下了，不能重複刷（使用者 2027-01-01） */
  await page.evaluate(() => openRoom('pro-01')); assert.equal(await page.locator('#roomPanel').isVisible(), true, '點亮後可以走進去看看或看教材');
  await page.evaluate(() => { closeRoomPanel(); startQuest(); }); await page.waitForFunction(() => battleScene?.quest?.phase === 'explore' && battleScene.hero?.body?.blocked.down);
  assert.ok(await page.evaluate(() => battleScene.quest.retired && !battleScene.quest.points().some(p => p.id === 'statue')));
  await page.evaluate(() => battleScene.quest.meetStatue());
  assert.deepEqual(await page.evaluate(() => [QuestUi.open, battleScene.quest.phase, S.lit.length, S.moonShards]), [false, 'explore', 1, got.shards]);
});

test('v72 答錯會說原因並換題；第二次起守門人提示；連錯三次剩兩件；答錯不扣血也不加強守衛', { timeout: 60000 }, async t => {
  const page = await open(t); await lookAll(page);
  let last = await ask(page); const hp = await page.evaluate(() => battleScene.hp);
  for (let n = 1; n <= 3; n++) {
    const bad = await page.evaluate(() => battleScene.quest.deal[0]); await answer(page, false);
    const text = await page.textContent('#questUi'); assert.ok(text.includes(bad.name) && text.includes(bad.why)); assert.equal(/老守門人/.test(text), n >= 2);
    await primary(page); const now = await page.evaluate(() => battleScene.quest.deal.map(i => i.id)); assert.equal(now.length, n < 3 ? 4 : 2);
    assert.notDeepEqual([...now].sort(), [...last].sort(), '換一批'); last = now;
  }
  assert.deepEqual(await page.evaluate(() => [battleScene.hp, questBossHp(questState('pro-01').lose), questState('pro-01').pass]), [hp, 2000, false]);
});

test('v72 倒下可以立刻再戰，不必重答；守衛越打越弱但有下限；三次後守門人幫忙', { timeout: 90000 }, async t => {
  const page = await open(t); await toPass(page); await fight(page);
  const seen = [];
  for (let n = 0; n < 3; n++) {
    seen.push(await page.evaluate(() => battleScene.quest.maxhp));
    await page.evaluate(() => { battleScene.invulnUntil = 0; battleScene.hp = 1; battleScene.hurtHero(99, battleScene.hero.x + 40); if (!battleScene.dead) { battleScene.time.now += 5000; battleScene.hurtHero(99, battleScene.hero.x + 40); } });
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 9000 }); assert.equal(await page.evaluate(() => questState('pro-01').pass), true);
    await primary(page); await page.waitForFunction(() => battleScene.quest.phase === 'fight' && !battleScene.dead && battleScene.hp === battleScene.maxhp, null, { timeout: 8000 });
  }
  seen.push(await page.evaluate(() => battleScene.quest.maxhp));
  assert.ok(seen.every((h, i) => !i || h < seen[i - 1] || h === seen.at(-1)), seen.join()); assert.equal(await page.evaluate(() => questBossHp(99) >= questBossHp(0) / 2 && questBossHp(99) === questBossHp(50)), true);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.damageBoss(battleScene.quest.maxhp * .55, 1, true); }); assert.ok(await page.evaluate(() => battleScene.heartsGroup.countActive() > 0), '丟補血');
});

test('v72 進度跟著紀錄格與班級；揮武器也敲得到機關；打贏之前場景裡沒有課本名詞', { timeout: 90000 }, async t => {
  const page = await open(t); const words = /本機|伺服器|網域|協定|瀏覽器|網址|HTTP/i;
  const text = () => page.evaluate(() => $('scr-game').innerText + battleScene.children.list.filter(o => o.type === 'Text' && o.visible).map(o => o.text).join());
  assert.doesNotMatch(await text(), words);
  await page.evaluate(() => { const h = battleScene.hero; h.setPosition(400, h.y); battleScene.facing = 1; h.setFlipX(false); }); await page.waitForTimeout(200);
  await page.evaluate(() => battleScene.attack()); await page.waitForFunction(() => questState('pro-01').found.includes('clock'), null, { timeout: 5000 });
  await page.waitForFunction(() => QuestUi.mode === 'say'); assert.doesNotMatch(await text(), words); await next(page);
  await page.evaluate(() => saveToSlot(0)); await page.evaluate(() => { applyClass('203'); }); assert.deepEqual(await page.evaluate(() => questState('pro-01').found), []);
  await page.evaluate(() => { applyClass('112'); }); assert.deepEqual(await page.evaluate(() => questState('pro-01').found), ['clock']);
  await page.evaluate(() => { questState('pro-01').found = []; loadFromSlot(0); }); assert.deepEqual(await page.evaluate(() => questState('pro-01').found), ['clock']);
  assert.deepEqual(await page.evaluate(() => validQuest({ talk: 1, found: ['clock', 'x', 'clock'], pass: 'y', lose: -3 })['pro-01'].found), ['clock'], '壞資料會整理');
});

test('v72 倒下後可以先回長廊：考驗進度還在，回來直接迎戰守衛', { timeout: 90000 }, async t => {
  const page = await open(t); await toPass(page); await fight(page);
  await page.evaluate(() => { battleScene.invulnUntil = 0; battleScene.hp = 1; battleScene.hurtHero(99, battleScene.hero.x + 40); }); await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 9000 });
  await page.evaluate(() => { QuestUi.lock = 0; document.querySelectorAll('#questUi .q-foot button')[1].click(); });
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down); assert.deepEqual(await page.evaluate(() => [S.lit.length, questState('pro-01').pass, questState('pro-01').found.length]), [0, true, 4]);
  await page.evaluate(() => openRoom('pro-01')); await inQuest(page); await page.evaluate(() => battleScene.quest.meetStatue()); await next(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 8000 });
});

test('v72 在城門裡匯入別的進度：回遊戲從長廊重新開始，不能接著打殘血的守衛', { timeout: 60000 }, async t => {
  const page = await open(t); await toPass(page); await fight(page);
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.damageBoss(500, 1, true); openTools('map'); S.classes = S.classes || {}; applyClass('301'); afterStateChange(); closeTools(); });
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => [S.cls, S.lit.length, questState('pro-01').found.length, questState('pro-01').pass, battleScene.stale]), ['301', 0, 0, false, false]);
  await page.evaluate(() => openRoom('pro-01')); await inQuest(page); assert.equal(await page.evaluate(() => battleScene.quest.phase), 'explore');
});

for (const lost of [false, true]) test(`v72 ${lost ? '倒下後' : '開戰中'}換職業頁匯入別班進度、回主選單再按「回到剛才的冒險」，也從長廊重新開始`, { timeout: 60000 }, async t => {
  const page = await open(t); await toPass(page); await fight(page);
  if (lost) { await page.evaluate(() => { battleScene.invulnUntil = 0; battleScene.hp = 1; battleScene.hurtHero(99, battleScene.hero.x + 40); }); await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 9000 }); }
  await page.evaluate(() => { openMenu(); }); await page.evaluate(async () => { closeMenu(false); await showSelect(); applyClass('301'); afterStateChange(); backToTitle(); });
  await page.evaluate(() => continueGame());
  await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => [S.cls, S.lit.length, QuestUi.open, battleScene.stale]), ['301', 0, false, false]);
});

test('v72 前搖中很快地停手又開戰，不會提早開打', { timeout: 60000 }, async t => {
  const page = await open(t); await toPass(page); await page.waitForFunction(() => QuestUi.mode === 'say');
  await page.evaluate(() => { QuestUi.close(); battleScene.quest.startFight(); }); await page.waitForTimeout(900);
  assert.equal(await page.evaluate(async () => { const q = battleScene.quest, t0 = battleScene.time.now; q.phase = 'explore'; q.unlock(); q.perch(); q.startFight(); while (q.phase === 'intro') await new Promise(r => setTimeout(r, 20)); return q.phase === 'fight' && battleScene.time.now - t0 >= 1450; }), true);
});

test('v72 只用鍵盤就能答題', { timeout: 60000 }, async t => {
  const page = await open(t); await lookAll(page); await ask(page); await page.waitForTimeout(300);
  await page.evaluate(() => QuestUi.notes()); await page.keyboard.press('ArrowLeft'); assert.equal(await page.evaluate(() => QuestUi.state.picks.every(p => p === null)), true, '看線索時不會動到答案');
  await page.keyboard.press('Enter'); assert.equal(await page.locator('.q-items').isVisible(), true);
  for (const far of await page.evaluate(() => battleScene.quest.deal.map(i => i.far))) await page.keyboard.press(far ? 'ArrowRight' : 'ArrowLeft');
  await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => questState('pro-01').pass), true);
});

for (const [w, h, touch] of [[667, 375, true], [844, 390, true], [1024, 768, false], [1280, 720, false]]) test(`v72 ${w}×${h} 對話、試煉盤、答錯、結算、房間選擇都在畫面內、字不被切、按鈕夠大`, { timeout: 90000 }, async t => {
  const page = await open(t, { w, h, touch });
  const check = async (what, root = '#questUi') => assert.deepEqual(await page.evaluate(([root, touch]) => {
    const out = [], box = document.querySelector(root);
    for (const e of box.querySelectorAll('button,p,h2,h3,h4,b,li,img')) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), n = (e.textContent.trim() || e.src || '').slice(0, 14);
      if (r.left < -.5 || r.right > innerWidth + .5 || r.top < -.5 || r.bottom > innerHeight + .5) out.push('超出 ' + e.tagName + n);
      /* v97 首字花牌的藤蔓本來就伸到字外面，標題不裁切，不算字被切 */
      if (e.tagName !== 'B' && e.scrollWidth > e.clientWidth + 1 && !(e.querySelector('.cap') && getComputedStyle(e).overflowX === 'visible')) out.push('字被切 ' + e.tagName + n);
      if (touch && e.tagName === 'BUTTON' && r.height < 43.5) out.push('太小 ' + n + r.height); }
    return out; }, [root, touch]), [], what);
  await page.evaluate(() => battleScene.quest.use({ id: 'keeper' })); await check('對話'); await next(page);
  await lookAll(page); await ask(page); await check('試煉盤'); await page.evaluate(() => QuestUi.notes()); await check('線索'); await page.evaluate(() => { QuestUi.notes(); battleScene.quest.fails = 1; });
  await answer(page, false); await check('答錯'); await primary(page); await answer(page, true); await fight(page);
  assert.deepEqual(await page.evaluate(() => { const b = $('questBar').getBoundingClientRect(); return [...document.querySelectorAll('#domHud, .hud-ico')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map(e => e.id || e.textContent); }), [], '守衛血條不壓到角色狀態與按鈕');
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(9999, 1, true); }); await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; }, null, { timeout: 20000 }); await check('結算');
  await primary(page); await check('結算第二拍');
  await primary(page); await check('接下來'); await primary(page); await page.waitForFunction(() => battleScene?.mode === 'explore' && battleScene.hero?.body?.blocked.down); await page.evaluate(() => openRoom('pro-01')); await check('房間選擇', '#roomPanel');
});

test('手機出題保留左上血條並隱藏戰鬥鍵，按「先離開」恢復戰鬥鍵', { timeout: 60000 }, async t => {
  const page = await open(t, { w: 844, h: 390, touch: true });
  const hud = () => page.evaluate(() => {
    const hero = $('domHud'), question = document.querySelector('#questUi .q-box')?.getBoundingClientRect();
    const a = hero.getBoundingClientRect();
    const overlap = !!question && a.left < question.right && a.right > question.left && a.top < question.bottom && a.bottom > question.top;
    return [getComputedStyle(hero).visibility, getComputedStyle($('tAtk')).visibility, overlap];
  });
  await lookAll(page); await ask(page); await page.waitForFunction(() => QuestUi.mode === 'quiz');
  assert.deepEqual(await hud(), ['visible', 'hidden', false], '作答時血條可見、沒有遮住試煉盤，戰鬥鍵讓開');
  await page.waitForFunction(() => performance.now() > QuestUi.lock);
  await page.locator('#questUi button', { hasText: '先離開' }).click();
  await page.waitForFunction(() => !QuestUi.open);
  assert.deepEqual(await hud(), ['visible', 'visible', false], '離開試煉盤後戰鬥鍵復原');
});
