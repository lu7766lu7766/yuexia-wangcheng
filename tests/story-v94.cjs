/* v94 主線劇情：開場三張圖卡、船夫、守衛倒下那句、信使告別、信紙檢視、三個彩蛋。
   SHOTS_DIR=資料夾 會順手拍手機、平板、電腦三種畫面。 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS_DIR;

async function open(t, { w = 844, h = 390, touch = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done, null, { timeout: 60000 });
  return page;
}
const wait = (page, fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 60000 });
const ready = page => wait(page, () => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && !enteringExplore);
const fresh = page => page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); pickJob('mechanic'); pickGender('女版'); startGame(); });
const inPier = async page => { await fresh(page); await page.evaluate(() => Intro.skip()); await ready(page); await wait(page, () => battleScene.quest?.key === 'cloud-pier'); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
/* 把眼前的對話一句一句讀完，回傳每一句 */
const readTalk = page => page.evaluate(() => { const out = []; while (QuestUi.mode === 'say') { out.push($('questLine').textContent); QuestUi.lock = 0; QuestUi.next(); } return out; });

test('句子：九行信、三張圖卡、五個守衛；畫面上不放網頁名詞；第 1 章讀同一份', { timeout: 90000 }, async t => {
  const page = await open(t);
  const s = await page.evaluate(() => ({ cards: STORY.cards.length, letter: STORY.letter.length, guards: Object.keys(STORY.guards),
    all: JSON.stringify(STORY), ch1: Chapter1.LETTER, second: STORY.letter[1], nameless: NAMELESS_LETTER }));
  assert.deepEqual([s.cards, s.letter, s.guards], [3, 9, ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']]);
  assert.doesNotMatch(s.all.replace(/"pro-0\d":/g, ''), /HTML|CSS|JavaScript|Git\b|DNS|HTTP|伺服器|網站|網頁|網址|瀏覽器|AI/i);
  assert.deepEqual([s.ch1, s.nameless], [s.second, s.second]);
});

test('新冒險播三張圖卡：逐行浮出、20 秒內走完、一鍵跳過不卡輸入；讀檔不播；再開新冒險會再播', { timeout: 180000 }, async t => {
  const page = await open(t); await fresh(page);
  await wait(page, () => !!document.getElementById('introLayer'));
  await wait(page, () => document.querySelector('.intro-bg')?.naturalWidth > 0);
  assert.equal(await page.evaluate(() => document.querySelector('.intro-line').textContent), '雲城能浮在半空，全靠每晚一去一回的信。');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.intro-line span').length), 2);
  await page.mouse.click(400, 200); assert.equal(await page.evaluate(() => Intro.shot), 0, '第一下只讓字出全');
  await page.mouse.click(400, 200); assert.equal(await page.evaluate(() => Intro.shot), 1);
  await page.mouse.click(400, 200); await page.mouse.click(400, 200);
  assert.equal(await page.evaluate(() => Intro.shot), 2);
  await wait(page, () => [...document.querySelectorAll('.intro-stage img')].every(i => i.complete && i.naturalWidth));
  assert.equal(await page.evaluate(() => document.querySelectorAll('.intro-stage img').length), 3, '碼頭、船夫、自己');
  assert.ok(await page.evaluate(() => document.querySelector('.intro-hero').src.includes('assets/story/hero-mechanic-f')));
  assert.ok(await page.evaluate(() => document.querySelector('.intro-line').getBoundingClientRect().top >= document.querySelector('.intro-art').getBoundingClientRect().bottom - 1), '字不壓到畫');
  await page.locator('.intro-skip').click();
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
  await ready(page);
  const x0 = await page.evaluate(() => battleScene.hero.x);
  await page.keyboard.down('ArrowRight'); await wait(page, x => battleScene.hero.x > x + 40, x0); await page.keyboard.up('ArrowRight');
  assert.equal(await page.evaluate(() => battleScene.quest.key), 'cloud-pier');
  /* 全部不點：三張自己走完 */
  const secs = await page.evaluate(async () => { const t0 = performance.now(); Intro.play();
    while (document.getElementById('introLayer')) await new Promise(r => setTimeout(r, 100)); return (performance.now() - t0) / 1000; });
  assert.ok(secs > 12 && secs < 20, '三張合計 ' + secs);
  /* 讀檔不播；教室平板會換人用，新開冒險都要播 */
  await page.evaluate(() => { save(true); backToTitle(); continueGame(); }); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
  await page.evaluate(() => newAdventure()); await fresh(page); await wait(page, () => !!document.getElementById('introLayer'));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
});

test('減少動態：字直接出現、不推鏡', { timeout: 90000 }, async t => {
  const page = await open(t); await page.emulateMedia({ reducedMotion: 'reduce' }); await fresh(page);
  await wait(page, () => !!document.querySelector('.intro-line span'));
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.intro-line span')).opacity, getComputedStyle(document.querySelector('.intro-stage')).animationName]), ['1', 'none']);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
});

test('船夫：每次最多三句；暖完身送行；身子沒暖就想搭船會被吐槽', { timeout: 120000 }, async t => {
  const page = await open(t); await inPier(page);
  const gate = () => page.evaluate(() => { Gates.data = { at: Date.now(), classes: { 112: ['pro-01'] }, columns: ['城門'] }; Gates.last = Date.now(); Gates.closed = () => ''; });
  await gate();
  const talk = async () => { await page.evaluate(() => battleScene.quest.things.find(o => o.use && o.r === 80).use()); return readTalk(page); };
  const hello = await page.evaluate(() => STORY.boatman.hello), send = await page.evaluate(() => STORY.boatman.send);
  assert.deepEqual(await talk(), hello);
  assert.deepEqual(await talk(), ['先往右，城門在等你。']);
  await page.evaluate(() => { S.tutorialDone = true; });
  assert.deepEqual(await talk(), send);
  assert.deepEqual(await talk(), ['先往右，城門在等你。']);
  const refuse = () => page.evaluate(() => { const op = ZONES && Castle.zone('cloud-pier').openings['cloud-pier'].find(o => o.id === 'ferry'); op.refuse(battleScene.quest); });
  await refuse(); assert.deepEqual(await readTalk(page), ['先往右，城門在等你。']);
  await page.evaluate(() => { S.tutorialDone = false; }); await refuse();
  assert.deepEqual(await readTalk(page), [await page.evaluate(() => STORY.eggs.ferry)]);
});

for (const [w, h, touch] of [[844, 390, true], [1180, 820, true], [1280, 720, false]]) test(`信紙 ${w}×${h}：0、3、9 行一眼看完；信封有新行就亮，翻過就暗`, { timeout: 120000 }, async t => {
  const page = await open(t, { w, h, touch }); await inPier(page);
  for (const n of [0, 3, 9]) {
    await page.evaluate(n => { S.told = []; S.boss = 100; S.clues.length = 0; STORY.letter.slice(0, n).forEach(t => S.clues.push('信紙・' + t)); openTools('map'); }, n);
    const btn = () => page.evaluate(() => [$('letterOpen').classList.contains('is-new'), $('letterOpen').getAttribute('aria-label')]);
    assert.deepEqual(await btn(), n ? [true, '信紙（有新的一行）'] : [false, '信紙']);
    const box = await page.locator('#letterOpen').boundingBox(); assert.ok(box.height >= 32 && box.x >= 0 && box.x + box.width <= w, '信封鈕在畫面內');
    await shot(page, `map-${n}-${w}`);
    await page.locator('#letterOpen').click();
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => { const p = document.querySelector('#letterPanel .letter-paper'), b = document.querySelector('#letterPanel .story-box').getBoundingClientRect();
      return { rows: p.querySelectorAll('li').length, blank: p.querySelectorAll('li.is-blank').length, text: [...p.querySelectorAll('li:not(.is-blank)')].map(e => e.textContent),
        scroll: [p.scrollHeight - p.clientHeight, p.scrollWidth - p.clientWidth], inside: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth }; });
    assert.deepEqual([r.rows, r.blank, r.scroll, r.inside], [9, 9 - n, [0, 0], true]);
    assert.deepEqual(r.text, await page.evaluate(n => STORY.letter.slice(0, n), n));
    await shot(page, `letter-${n}-${w}`);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => !!$('letterPanel')), false);
    assert.deepEqual(await btn(), [false, '信紙']);
    await page.evaluate(() => closeTools());
  }
});

test('舊存檔打贏過的自動補行：信使、第 1 章；翻看過的記得住', { timeout: 120000 }, async t => {
  const page = await open(t); await inPier(page);
  assert.deepEqual(await page.evaluate(() => Story.got()), []);
  await page.evaluate(() => { S.boss = 0; S.castle.zones.ch1 ||= { solved: [] }; (S.castle.zones.ch1.solved ||= []).push('nameless'); save(true); });
  assert.deepEqual(await page.evaluate(() => Story.got()), [0, 1]);
  await page.evaluate(() => { openTools('map'); Story.open(); Story.close(); closeTools(); save(true); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => continueGame()); await ready(page);
  assert.deepEqual(await page.evaluate(() => [Story.got(), Story.fresh()]), [[0, 1], []]);
});

test('守衛倒下：第一次打贏先講一句，按攻擊就進結算；重打不講', { timeout: 180000 }, async t => {
  const page = await open(t); await inPier(page);
  await page.evaluate(() => { FOES.off = true; startQuest('pro-01'); }); await wait(page, () => battleScene?.quest?.id === 'pro-01');
  const square = async () => { await page.evaluate(() => Zones.enter('square', 'back')); await wait(page, () => battleScene?.sys.isActive() && battleScene.quest?.key === 'square' && battleScene.hero?.body.blocked.down); };
  const fight = async () => { await page.evaluate(() => battleScene.quest.startFight()); await wait(page, () => battleScene.quest.phase === 'fight'); await page.evaluate(() => battleScene.quest.won()); };
  await square(); await fight();
  await wait(page, () => QuestUi.mode === 'say');
  assert.deepEqual(await page.evaluate(() => [$('questLine').textContent, document.querySelector('.q-line b').textContent]), [await page.evaluate(() => STORY.guards['pro-01']), '石像守衛']);
  await shot(page, 'guard-line');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock); await page.keyboard.press('KeyZ');
  await wait(page, () => QuestUi.mode === 'card');
  await page.evaluate(() => QuestUi.close()); await square(); await fight();
  await wait(page, () => QuestUi.mode !== '');
  assert.equal(await page.evaluate(() => QuestUi.mode), 'card', '重打直接結算');
});

test('信使倒下：兩句話 → 第一行一個字一個字浮出 → 回到結算；按一下寫完、再按一下收起', { timeout: 180000 }, async t => {
  const page = await open(t); await inPier(page);
  await page.evaluate(() => { S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']; S.boss = 40; S.bossStages = [0, 1]; Gates.closed = () => ''; showBoss(); });
  await wait(page, () => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body.blocked.down);
  await page.evaluate(() => { const f = battleScene.bossFight; f.stage = 2; f.question = { options: [{ ok: true, why: '' }] }; f.complete(); });
  await wait(page, () => QuestUi.mode === 'say');
  await page.waitForFunction(() => performance.now() >= QuestUi.lock);
  assert.equal(await page.evaluate(() => $('questLine').textContent), await page.evaluate(() => STORY.messenger[0]));
  await shot(page, 'boss-say');
  await page.evaluate(() => { QuestUi.next(); }); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => $('questLine').textContent), await page.evaluate(() => STORY.messenger[1]));
  await page.evaluate(() => { QuestUi.lock = 0; QuestUi.next(); });
  await wait(page, () => !!$('storyReveal'));
  const reveal = () => page.evaluate(() => { const spans = [...document.querySelectorAll('.letter-reveal span')];
    return { text: spans.map(s => s.textContent).join(''), seen: spans.filter(s => +getComputedStyle(s).opacity > .95).length, n: spans.length,
      last: Math.max(...spans.map(s => parseFloat(s.style.animationDelay))) }; });
  const r = await reveal();
  assert.equal(r.text, '你好，有人在嗎？'); assert.ok(r.seen < r.n, '逐字浮出'); assert.ok(r.last <= 1500, '1.5 秒內寫完 ' + r.last);
  await page.waitForTimeout(500); await page.keyboard.press('KeyZ');
  assert.deepEqual(await reveal().then(x => [x.seen, !!x.n]), [r.n, true], '按一下直接寫完');
  await shot(page, 'boss-reveal');
  await page.waitForTimeout(400); await page.keyboard.press('KeyZ');
  await wait(page, () => !$('storyReveal') && battleScene.bossFight.phase === 'done');
  assert.deepEqual(await page.evaluate(() => [S.boss, Story.got(), Story.fresh()]), [0, [0], [0]]);
});

test('彩蛋：變狼找守門人、解完了還在敲鐘', { timeout: 150000 }, async t => {
  const page = await open(t); await inPier(page);
  await page.evaluate(() => { FOES.off = true; startQuest('pro-01'); }); await wait(page, () => battleScene?.quest?.id === 'pro-01');
  const go = async room => { await page.evaluate(k => Zones.enter(k, 'back'), room); await wait(page, k => battleScene?.sys.isActive() && battleScene.quest?.key === k && battleScene.hero?.body.blocked.down, room); };
  await go('court');
  const keeper = () => page.evaluate(() => { const q = battleScene.quest; battleScene.form = '狼'; q.things.find(o => o.r === 66 && o.im).use(); battleScene.form = '人'; });
  await keeper(); assert.deepEqual(await readTalk(page), [await page.evaluate(() => STORY.eggs.wolf)]);
  await keeper(); assert.notDeepEqual(await readTalk(page), [await page.evaluate(() => STORY.eggs.wolf)], '一次就好，之後照常給提示');
  await go('belfry1');
  const ring = () => page.evaluate(() => { $('tutorialMsg').textContent = ''; battleScene.quest.thing('bell').act(); return $('tutorialMsg').textContent; });
  assert.doesNotMatch(await ring(), /別再幫它上發條/);
  await page.evaluate(() => { battleScene.quest.solve('belfry1'); });
  await page.waitForTimeout(300);
  assert.match(await ring(), /守門人：它自己就會響，別再幫它上發條了。/);
});
