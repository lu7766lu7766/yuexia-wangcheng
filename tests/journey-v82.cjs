/* v82 學生模式全程：測試開關關閉，從新局開場、五關真的答題與打贏、中途重新整理，到最終 Boss 三階段；三個職業各走一次 */
const { describe, test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
console.log('受測目錄', ROOT);
const ROOMS5 = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function open(t) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.route('**/*', async route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const name = decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)), file = path.join(ROOT, name);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404 });
    /* 上課的設定：測試開關全關 */
    if (name === 'js/core/game.js') return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(file, 'utf8').replace(/const TRIAL=\{on:\w+\}/, 'const TRIAL={on:false}').replace(/rooms:4,trial:\w+\}/, 'rooms:4,trial:false}') });
    return route.fulfill({ path: file });
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(+process.env.WAIT || 40000);
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  return page;
}
/* v84 大地圖：沒有信使長廊。「回到長廊」變成回到主幹（新手開局是雲渡口），各關的門分散在主幹各房，照學生的走法進出 */
const DOOR_ROOM = { 'pro-02': 'trunk-hall', 'pro-03': 'trunk-east', 'pro-05': 'trunk-upper', 'pro-04': 'trunk-west', boss: 'trunk-upper' };
const hall = (page, key) => page.waitForFunction(k => { const q = battleScene?.quest; return !!q && (k ? q.key === k : /^(trunk-|cloud-pier)/.test(q.key || '')) && !q.busy && !battleScene.stale && battleScene.hero?.body?.blocked.down && !enteringExplore; }, key || '')
  .catch(async e => { throw Error('回不到主幹 ' + key + '：' + JSON.stringify(await page.evaluate(() => [battleScene?.mode, battleScene?.quest?.key, battleScene?.quest?.id, battleScene?.quest?.phase, QuestUi.mode]))); });
const useDoor = async (page, id) => {
  await page.evaluate(k => { if (battleScene.quest.key !== k) Zones.enter(k, ''); }, DOOR_ROOM[id]); await hall(page, DOOR_ROOM[id]);
  /* v93 四區改成走邊緣、跳缺口、搭升降籠進去；只有最終考驗還是門 */
  const way = { 'pro-02': 'to-hall1', 'pro-03': 'to-map1', 'pro-04': 'to-sort1', 'pro-05': 'to-reply1' }[id];
  await page.evaluate(([id, way]) => { const q = battleScene.quest; if (way) q.takeOpening(Castle.openings(q.key).find(o => o.id === way)); else q.use(q.thing('door-' + id)); }, [id, way]);
};
const inRoom = (page, id) => page.waitForFunction(id => battleScene?.quest?.id === id && battleScene.hero?.body?.blocked.down, id)
  .catch(async e => { throw Error(id + ' 進不去：' + JSON.stringify(await page.evaluate(() => [battleScene?.mode, battleScene?.quest?.id, battleScene?.quest?.phase, battleScene?.scene.isPaused(), enteringExplore, overlayOpen(), document.querySelector('.screen:not(.hidden)')?.id, S.lit, battleScene?.hero?.body?.blocked.down, QuestUi.mode]))); });
const say = page => page.evaluate(() => { while (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } });
const press = (page, sel = '#questUi .primary') => page.evaluate(sel => { QuestUi.lock = 0; document.querySelector(sel).click(); }, sel);
const answer = page => page.evaluate(() => {
  const st = QuestUi.state, d = battleScene.quest.deal, type = QuestUi.quizDef.type || 'sort';
  if (type === 'sort') st.picks = d.map(it => it.ans ?? Number(!!it.far));
  else if (type === 'order') st.order = d.cards.map((c, i) => [c.orig, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  else if (type === 'pick') st.picks = d.map(it => it.ansIndex);
  else st.picks = d.item.rows.map(r => r.ans);
  QuestUi.lock = 0; QuestUi.submit();
});

const ZONE_ROOMS = {
  'pro-02': { start: 'hall-1', guard: 'hall-9', flags: ['hall-2', 'hall-3', 'hall-4', 'hall-5', 'hall-ambush', 'hall-pipe', 'hall-7', 'hall-8'] },
  'pro-03': { start: 'map-1', guard: 'map-9', flags: ['map-2', 'map-3', 'map-4', 'map-5', 'map-ambush', 'map-7', 'map-8', 'trunk'] },
  'pro-04': { start: 'sort-1', guard: 'sort-9', flags: ['sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-ambush', 'sort-7', 'sort-8'] },
  'pro-05': { start: 'reply-1', guard: 'reply-9', flags: ['reply-2', 'reply-3', 'reply-4', 'reply-5', 'reply-ambush', 'reply-7', 'reply-8', 'reply-short'] },
};
async function clearRoom(page, id, reload) {
  if (process.env.LOG) console.log(Math.round(process.uptime()), id);
  await useDoor(page, id); await inRoom(page, id);
  const zone = ZONE_ROOMS[id]; /* v85 信使大廳、v87 地圖室、v88 分揀室、v89 回信室：大門走進第 1 房，守衛在深處，沒有要查的四樣東西 */
  if (zone) {
    await hall(page, zone.start);
    /* 還沒解謎：守衛門鎖著（回信室守衛門在 reply-8，不在 reply-1） */
    if (id !== 'pro-05') {
      await page.evaluate(() => { const q = battleScene.quest; q.use(q.thing('to-guard')); });
      await page.waitForTimeout(600);
      assert.equal(await page.evaluate(() => battleScene.quest.key), zone.start, id + ' 沒解謎進不了守衛房');
    }
    /* 各房解謎在 hall-v85、map-v86、sort-v87、reply-v88 走過，這裡把機關旗標補上，直接去守衛房 */
    await page.evaluate(([id, flags, guard]) => { zoneWorld(id).solved.push(...flags); save(true); Zones.enter(guard, 'back'); }, [id, zone.flags, zone.guard]);
    await hall(page, zone.guard);
    if (reload) { await page.reload(); await page.waitForFunction(() => preloadState.done); if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue'); await hall(page, zone.guard); }
  } else {
  /* 沒看線索、沒答題：守衛不開打 */
  await page.evaluate(() => battleScene.quest.meetStatue()); await say(page);
  assert.deepEqual(await page.evaluate(() => [QuestUi.open, battleScene.quest.phase]), [false, 'explore'], id + ' 沒查線索不出題');
  for (const prop of await page.evaluate(() => battleScene.quest.data.props.map(p => p.id))) {
    await page.evaluate(p => battleScene.quest.look(p), prop); await page.waitForFunction(() => QuestUi.mode === 'say'); await say(page);
  }
  }
  if (reload && !zone) { /* 查完線索重新整理：回到同一間，線索還在 */
    await page.reload(); await page.waitForFunction(() => preloadState.done);
    if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
    await inRoom(page, id);
    assert.equal(await page.evaluate(id => questState(id).found.length, id), 4, id + ' 重新整理後線索還在');
  }
  await page.evaluate(() => battleScene.quest.meetStatue()); await say(page);
  if (await page.evaluate(() => QuestUi.mode === 'card')) { await press(page, '#questUi .q-box button'); await press(page); } /* 開打前複習一題 */
  for (let i = 0; i < 4 && !await page.evaluate(id => questState(id).pass, id); i++) await answer(page);
  if (await page.evaluate(() => QuestUi.mode === 'card')) await press(page); /* 回信室：先看畫出來的公告 */
  assert.deepEqual(await page.evaluate(id => [questState(id).pass, S.lit.includes(id)], id), [true, false], id + ' 答對還不算過關');
  await page.waitForFunction(() => QuestUi.mode === 'say'); await say(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight').catch(async e => { throw Error(id + ' 沒開打 ' + JSON.stringify(await page.evaluate(() => [battleScene?.quest?.phase, battleScene?.quest?.busy, QuestUi.mode, QuestUi.open, battleScene?.scene.isPaused(), document.querySelector('#questUi')?.textContent.slice(0, 80)]))); });
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(99999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; });
  if (zone) { /* 分區守衛房的結算第一顆是「回去看看」：這裡選回主幹 */
    await press(page); await press(page); /* v94：結算 → 今天記住 → 接下來（原本的按鈕在這張） */
    await page.waitForFunction(() => [...document.querySelectorAll('#questUi button')].some(b => b.textContent === '回到主幹'));
    await page.evaluate(() => { QuestUi.lock = 0; [...document.querySelectorAll('#questUi button')].find(b => b.textContent === '回到主幹').click(); });
  } else for (let i = 0; i < 4 && await page.evaluate(() => QuestUi.open); i++) { await press(page); await page.waitForTimeout(120); }
  await hall(page, zone ? 'trunk-hall' : DOOR_ROOM[id]); /* 守衛房「回到主幹」統一回 trunk-hall */
}

/* v83 城門解謎版：吊橋 → 前庭 → 內門機房 → 廣場出題對戰 → 回前庭收回信 → 回長廊。
   各房解謎的逐步走法在 zones-c-v83（三職全程）走過，這裡把鑰匙和機房的機關補上。 */
async function clearCity(page) {
  const zone = key => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, key, { timeout: 40000 });
  await page.evaluate(() => { const q = battleScene.quest; q.takeOpening(Castle.openings(q.key).find(o => o.id === 'to-bridge')); }); await zone('bridge'); /* 雲渡口往右走到吊橋 */
  await page.evaluate(() => { zoneWorld().solved.push('bridge'); Zones.enter('court', 'toBridge'); }); await zone('court');
  assert.equal(await page.evaluate(() => battleScene.quest.gateOpen), false, '沒有鑰匙城門不開');
  await page.evaluate(() => { for (const k of ['drop', 'moon', 'bell']) battleScene.quest.giveKey(k); Zones.enter('court', 'toBridge'); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.quest.done('gate') && battleScene.quest.phase === 'explore', null, { timeout: 40000 });
  /* v92 大門還要點亮獸印：大門旁的石座拿獸印，化成狼鑽過矮拱 */
  await page.evaluate(() => battleScene.hero.setPosition(815, 470));
  await page.waitForFunction(() => battleScene.quest.thing('ability-wolf').use, null, { timeout: 40000 });
  await page.evaluate(() => battleScene.quest.use(battleScene.quest.thing('ability-wolf')));
  await page.waitForFunction(() => battleScene.quest.phase === 'explore' && relicUnlocked('wolf'), null, { timeout: 40000 });
  await page.evaluate(async () => { const s = battleScene; for (const m of s.mobs.getChildren()) m.disableBody(true, true); /* 矮拱旁的骷髏會打斷狼衝，這裡只驗流程 */ await s.loadFormArt('wolf'); s.hero.setPosition(815, 470); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = 815; s.face = 1; s.mana = 100; s.transform('狼'); });
  await page.waitForFunction(() => battleScene.quest.routeDone('court-arch') && battleScene.form === '人', null, { timeout: 40000 });
  await page.evaluate(() => battleScene.quest.use(battleScene.quest.thing('gate'))); await zone('engine1');
  await page.evaluate(() => { zoneWorld().solved.push('engine1', 'engine2-chain', 'engine2', 'engine2-fight', 'engine3-lock', 'engine3'); save(true); Zones.enter('court', 'gate'); }); await zone('court');
  await page.evaluate(() => battleScene.quest.use(battleScene.quest.thing('gate'))); await zone('engine1');
  await page.evaluate(() => battleScene.quest.use(battleScene.quest.thing('to-square'))); await zone('square');
  await page.evaluate(() => battleScene.quest.meetStatue()); await say(page);
  for (let i = 0; i < 4 && !await page.evaluate(() => questState('pro-01').pass); i++) await answer(page);
  assert.deepEqual(await page.evaluate(() => [questState('pro-01').pass, S.lit.includes('pro-01')]), [true, false], '答對還不算過關');
  await page.waitForFunction(() => QuestUi.mode === 'say'); await say(page);
  await page.waitForFunction(() => battleScene.quest.phase === 'fight');
  await page.evaluate(() => { battleScene.hurtHero = () => {}; battleScene.quest.second = true; battleScene.damageBoss(99999, 1, true); });
  await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } return QuestUi.mode === 'card'; });
  await press(page); await press(page); await press(page); await zone('engine1'); /* 繼續 → 繼續 → 接下來的「往前庭走」 */
  await page.evaluate(() => Zones.enter('court', 'side-engine')); await zone('court');
  await page.evaluate(() => battleScene.quest.use(battleScene.quest.thing('telegraph'))); await say(page);
  assert.ok(await page.evaluate(() => zoneWorld().solved.includes('reply')), '收到第一封回信');
  await page.evaluate(() => Zones.enter('square', 'back')); await zone('square');
  await page.evaluate(() => { const s = battleScene; s.hero.setPosition((ZONES.rooms.square.width || 1170) - 90, 245); s.hero.setVelocity(0, 0); s.syncHeroBody(); }); await page.waitForTimeout(400);
  await page.keyboard.down('ArrowRight'); await hall(page, 'trunk-west'); await page.keyboard.up('ArrowRight'); /* v93 守衛廳右邊高台走回主幹 */
}

async function clearBoss(page) {
  await useDoor(page, 'boss');
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body?.blocked.down);
  const choose = async (text, numbered) => {
    const i = await page.evaluate(src => [...document.querySelectorAll('#bfChoices button')].findIndex(b => new RegExp(src).test(b.textContent)), numbered ? '^\\d+\\.\\s*' + esc(text) + '$' : esc(text));
    assert.ok(i >= 0, '找得到選項 ' + text); await page.locator('#bfChoices button').nth(i).click();
  };
  for (let stage = 0; stage < 3; stage++) {
    await page.evaluate(() => { battleScene.invulnUntil = Infinity; battleScene.bossFight.enterAnswer(); });
    await page.waitForFunction(() => battleScene.bossFight.phase === 'answer' && !document.getElementById('bossUi').hidden);
    if (stage === 1) {
      const n = await page.evaluate(() => battleScene.bossFight.bank.diagnosis.questions.length);
      for (let q = 0; q < n; q++) {
        await choose(await page.evaluate(() => battleScene.bossFight.diag.answers.find(o => o.ok).text));
        await choose(await page.evaluate(() => battleScene.bossFight.diag.reasons.find(o => o.ok).text));
        await page.click('#bfSubmit');
      }
    } else {
      for (const s of await page.evaluate(stage => stage ? battleScene.bossFight.bank.html.answer : battleScene.bossFight.bank.order.steps, stage)) await choose(s, true);
      await page.click('#bfSubmit');
    }
    await page.waitForFunction(() => battleScene.bossFight.phase === 'followup');
    await choose(await page.evaluate(() => battleScene.bossFight.question.options.find(o => o.ok).text));
    await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } if (Cutscene.el) Cutscene.finish(); return battleScene.bossFight.phase === 'done'; });
    if (stage < 2) {
      await page.waitForFunction(() => !document.getElementById('bfConfirm').disabled); await page.click('#bfConfirm');
      await page.waitForFunction(s => battleScene.bossFight.stage === s && battleScene.bossFight.phase === 'break', stage + 1);
    }
  }
}

describe('v82 學生全程', { concurrency: 3 }, () => {
  for (const [job, reloadAt] of [['builder', 1], ['mechanic', 2], ['appraiser', 4]]) test(job + '：新局 → 開場 → 練習 → 五關 → 最終 Boss', { timeout: 300000 }, async t => {
    const page = await open(t);
    await page.tap('#btnNew'); await page.waitForSelector('#scr-select:not(.hidden)');
    await page.evaluate(job => { pickJob(job); pickGender('女版'); startGame(); }, job);
    await page.waitForFunction(() => battleScene?.practicing || document.getElementById('introLayer'));
    await page.evaluate(() => { if (typeof Intro !== 'undefined') Intro.skip?.(); });
    await hall(page);
    assert.deepEqual(await page.evaluate(() => [TRIAL.on, S.lit.length, roomUnlock('boss').open, ['wolf', 'mist', 'bat'].filter(relicUnlocked)]), [false, 0, false, []], '從零開始');
    if (await page.locator('#skipPractice').isVisible()) await page.tap('#skipPractice');
    await page.evaluate(() => { FOES.off = true; });
    for (const [i, id] of ROOMS5.entries()) {
      if (id === 'pro-01') await clearCity(page); else await clearRoom(page, id, i === reloadAt);
      await page.evaluate(() => { FOES.off = true; });
      const s = await page.evaluate(() => ({ lit: [...S.lit], gear: S.equipment.length, first: Object.values(S.study).filter(x => x?.first?.[0] === true).length, forms: ['wolf', 'mist', 'bat'].filter(relicUnlocked), boss: roomUnlock('boss').open }));
      assert.deepEqual(s, { lit: ROOMS5.slice(0, i + 1), gear: i + 1, first: i + 1, forms: ['wolf'], boss: i === 4 }, id);
    }
    const grown = await page.evaluate(() => [S.hero.lv, S.moonShards, S.loot.own.length]);
    assert.equal(grown[0], 8, '五關首通剛好 Lv8');
    await clearBoss(page);
    assert.deepEqual(await page.evaluate(() => [S.boss, S.bossStages, hasSeal(), S.lit.length]), [0, [0, 1, 2], true, 5]);
    /* 打完重新整理：獎勵不重複、不倒退 */
    const kept = () => page.evaluate(() => JSON.stringify([S.boss, S.lit, S.moonShards, S.loot.own, S.equipment.length, S.hero.lv, S.hero.xp]));
    const before = await kept();
    await page.reload(); await page.waitForFunction(() => preloadState.done);
    if (await page.locator('#scr-title').isVisible()) await page.click('#btnContinue');
    await hall(page);
    assert.equal(await kept(), before);
  });
});
