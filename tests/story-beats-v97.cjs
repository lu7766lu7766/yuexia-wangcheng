/* v97 劇情推進點（T-84）：資料表、五種演法、守衛倒下、第 1 章結尾、重看劇情與存檔。
   定稿：docs/story/設計稿_劇情推進點.md。SHOTS_DIR=資料夾 會順手拍圖。 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const trialMode = require('./lib/trial-mode.cjs');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS_DIR;
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const { STORY_BEATS, STORY_GOAL_AFTER_CH1 } = new Function(read('js/story/story-beats.js') + ';return {STORY_BEATS,STORY_GOAL_AFTER_CH1}')();
const textOf = l => typeof l === 'string' ? l : l.text;

/* 每一區的「進區」是提燈少女那一間，「守衛倒下」是守衛房（序章的句子在 STORY.lantern／STORY.guards） */
const PRO = { 'pro-01': ['bridge', 'square'], 'pro-02': ['hall-1', 'hall-9'], 'pro-03': ['map-1', 'map-9'], 'pro-04': ['sort-1', 'sort-9'], 'pro-05': ['reply-1', 'reply-9'] };
const words = s => s.split(' ');
/* 主線每一種走法（支線不算）。相鄰兩間要真的連得到，由下面的瀏覽器測試核對 */
const variants = (head, ...parts) => parts.reduce((list, part) => list.flatMap(route => (typeof part[0] === 'string' ? [part] : part).map(p => [...route, ...p])), [words(head)]);
const pick = (...options) => options.map(words);
const ROUTES = {
  'pro-02': variants('hall-1 hall-2 hall-r1', pick('hall-3 hall-4', 'hall-r2'), words('hall-5 hall-6 hall-7 hall-8 hall-9')),
  'pro-03': variants('map-1 map-2 map-r1', pick('map-3 map-4', 'map-r2'), words('map-5 map-6'), pick('map-7', 'map-r3'), words('map-8 map-9')),
  'pro-04': variants('sort-1 sort-2 sort-r1', pick('sort-3 sort-4', 'sort-r2'), words('sort-5 sort-6'), pick('sort-7', 'sort-r3'), words('sort-8 sort-9')),
  'pro-05': variants('reply-1 reply-2 reply-r1', pick('reply-3 reply-4', 'reply-r2'), words('reply-5 reply-6 reply-7 reply-8 reply-9')),
  'ch1-stack': variants('ch1-fork stack-1 stack-2', pick('stack-r1', 'stack-3 stack-4'), words('stack-5 stack-6'), pick('stack-7', 'stack-r2'), words('stack-8 stack-9')),
  'ch1-frames': variants('ch1-fork frames-1 frames-2', pick('frames-r1', 'frames-3 frames-4'), words('frames-5 frames-6'), pick('frames-7', 'frames-r2'), words('frames-8 frames-9')),
  'ch1-giant': [...variants('ch1-fork giant-1 giant-2 giant-3 giant-4 giant-5 giant-6', pick('giant-7', 'giant-r2'), words('giant-8 giant-9')), words('ch1-fork giant-1 giant-2 giant-r1 giant-7 giant-8 giant-9')]
};
/* 城門三條支路順序任選，每條走完回中央前庭 */
const CITY = { tower: words('tower1 rooftops tower3 court'), water: words('water1 catacomb water3 court-rest court'), belfry: words('belfry1 clockhall belfry3 court') };
const CITY_ROUTES = [['tower', 'water', 'belfry'], ['tower', 'belfry', 'water'], ['water', 'tower', 'belfry'], ['water', 'belfry', 'tower'], ['belfry', 'tower', 'water'], ['belfry', 'water', 'tower']]
  .map(order => [...words('bridge rampart court'), ...order.flatMap(k => CITY[k]), ...words('engine1 engine2 engine3 square')]);

/* 走這條路時，兩個新劇情點之間最多隔幾間 */
function widest(zone, route) {
  const done = new Set(), ends = PRO[zone] || [route[0], route.at(-1)];
  let since = 0, worst = 0;
  for (const room of route) {
    const fresh = STORY_BEATS.filter(b => b.rooms.includes(room) && !done.has(b.id));
    const end = ends.includes(room) && !done.has('end:' + room);
    if (fresh.length || end) { for (const b of fresh) done.add(b.id); done.add('end:' + room); worst = Math.max(worst, since); since = 0; } else since++;
  }
  return worst;
}

test('資料：每區至少四點、每次最多三句、每句短、沒有網頁名詞、台詞照定稿', () => {
  const doc = read('docs/story/設計稿_劇情推進點.md');
  const lines = STORY_BEATS.flatMap(b => b.lines.map(textOf));
  for (const b of STORY_BEATS) {
    assert.ok(b.lines.length >= 1 && b.lines.length <= 3, b.id + ' 句數');
    for (const l of b.lines.map(textOf)) assert.ok([...l].length <= 32, `${b.id} 太長：${l}`);
  }
  assert.deepEqual([...lines, STORY_GOAL_AFTER_CH1].filter(l => !doc.includes(l)), []);
  assert.doesNotMatch(lines.join(''), /HTML|CSS|JavaScript|Git\b|DNS|HTTP|伺服器|網站|網頁|網址|瀏覽器|標籤|<|AI/i);
  assert.equal(new Set(STORY_BEATS.map(b => b.id)).size, STORY_BEATS.length);
  for (const area of new Set(STORY_BEATS.map(b => b.area))) assert.ok(STORY_BEATS.filter(b => b.area === area && b.kind === 'note').length <= 1, area + ' 字條一區最多一張');
  /* 序章五區：進區＋守衛兩點是原本就有的 */
  for (const area of Object.keys(PRO)) assert.ok(STORY_BEATS.filter(b => b.area === area).length + 2 >= 4, area);
  assert.deepEqual(STORY_BEATS.filter(b => b.lamp).map(b => b.lamp), [1, 2, 3, 4]);
  assert.ok(STORY_BEATS.filter(b => b.area === 'ch1').length >= 4);
  for (const zone of ['ch1-stack', 'ch1-frames', 'ch1-giant']) {
    assert.equal(STORY_BEATS.filter(b => b.zone === zone && b.kind === 'guard').length, 1, zone);
    assert.ok(STORY_BEATS.some(b => b.zone === zone && b.kind !== 'guard'), zone);
  }
});

test('資料：走主線兩個劇情點之間不超過四間', () => {
  for (const [zone, routes] of Object.entries(ROUTES)) for (const route of routes) assert.ok(widest(zone, route) <= 4, `${zone} ${widest(zone, route)}：${route.join(' ')}`);
});

/* 城門三條支路順序任選：六種順序都要守住 */
test('資料：城門三條支路不管先走哪條，兩個劇情點之間都不超過四間', () => {
  for (const r of CITY_ROUTES) assert.ok(widest('pro-01', r) <= 4, `${widest('pro-01', r)}：${r.join(' ')}`);
});

/* ---------- 瀏覽器 ---------- */
async function open(t, { w = 844, h = 390, touch = true, notch = null } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  if (notch) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: notch });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done, null, { timeout: 60000 });
  await page.evaluate(async () => { await showSelect(); pickJob('mechanic'); pickGender('女版'); startGame(); Intro.skip(); });
  await page.waitForFunction(() => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 60000 });
  await trialMode.set(page, true);
  await page.evaluate(() => { Gates.closed = () => ''; FOES.off = true; }); /* TRIAL：第 1 章直接進得去 */
  return page;
}
const wait = (page, fn, arg = null, timeout = 30000) => page.waitForFunction(fn, arg, { timeout });
const enter = async (page, room) => {
  await page.evaluate(room => { QuestUi.close(); Zones.enter(room, ''); }, room);
  await wait(page, k => battleScene?.sys.isActive() && battleScene.quest?.key === k && battleScene.hero?.body.blocked.down, room);
};
const caption = page => wait(page, () => { const e = document.querySelector('#storyCaption'); return e && !e.hidden; });
const captionText = page => page.evaluate(() => document.querySelector('#storyCaption .sc-text')?.textContent || '');
const told = (page, key) => page.evaluate(key => !!S.told?.includes(key), key);
/* 超過自動播的等候時間（遊戲時鐘），確定沒有字幕冒出來 */
const staysQuiet = async page => {
  const from = await page.evaluate(() => battleScene.time.now);
  await wait(page, t => battleScene.time.now - t > 2600, from);
  assert.equal(await page.evaluate(() => !!document.getElementById('storyCaption')), false);
};
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const beat = id => STORY_BEATS.find(b => b.id === id);

test('房間代號對得到真的房間、擺的位置在房裡；主線每一步真的走得到', { timeout: 90000 }, async t => {
  const page = await open(t);
  const bad = await page.evaluate(({ beats, routes }) => {
    const out = [];
    for (const b of beats) for (const k of b.rooms) {
      const r = ZONES.rooms[k];
      if (!r) out.push(b.id + ' 沒有房間 ' + k); else if (b.x !== undefined && (b.x < 0 || b.x > r.width)) out.push(b.id + ' 超出房間');
    }
    for (const route of routes) for (let i = 1; i < route.length; i++) if (!Castle.openings(route[i - 1]).some(o => o.to === route[i])) out.push(route[i - 1] + ' 走不到 ' + route[i]);
    return [...new Set(out)];
  }, { beats: STORY_BEATS, routes: [...Object.values(ROUTES).flat(), ...CITY_ROUTES] });
  assert.deepEqual(bad, []);
});

test('自動旁白：白影、城晃、聲音、道具、亮燈都播得出來；播的時候能走能打；看過不重播；略過有效', { timeout: 220000 }, async t => {
  const page = await open(t);
  /* 白影 */
  await enter(page, 'engine1'); await caption(page);
  assert.equal(await captionText(page), beat('gate-shadow').lines[0]);
  assert.ok(await told(page, 'beat:gate-shadow'));
  const x0 = await page.evaluate(() => battleScene.hero.x);
  await page.keyboard.down('ArrowRight'); await wait(page, x => battleScene.hero.x > x + 30, x0); await page.keyboard.up('ArrowRight');
  assert.deepEqual(await page.evaluate(() => [QuestUi.mode, battleScene.scene.isPaused(), overlayOpen()]), ['', false, false]);
  await shot(page, 'shadow');
  /* 攻擊照打，同一下把字幕換到下一句（剛換上來的 350ms 內不算，所以先等過） */
  await page.evaluate(() => { window.swings = 0; const f = playSfx; playSfx = (...a) => { window.swings++; return f(...a); }; });
  await page.waitForTimeout(450); assert.equal(await captionText(page), beat('gate-shadow').lines[0], '走路不會翻字幕');
  await page.keyboard.press('z');
  await wait(page, s => window.swings > 0 && document.querySelector('#storyCaption .sc-text')?.textContent === s, beat('gate-shadow').lines[1]);
  /* 略過 */
  await page.locator('#storyCaption .sc-skip').tap();
  assert.equal(await page.evaluate(() => !!document.getElementById('storyCaption')), false);
  /* 看過不重播 */
  await enter(page, 'engine2'); await enter(page, 'engine1'); await staysQuiet(page);
  for (const [room, id] of [['sort-5', 'sort-quake'], ['hall-7', 'hall-knock'], ['ch1-lift', 'ch1-lift']]) {
    await enter(page, room); await caption(page);
    assert.equal(await captionText(page), textOf(beat(id).lines[0]), room);
    assert.ok(await told(page, 'beat:' + id)); await shot(page, room);
    await page.locator('#storyCaption .sc-skip').tap();
  }
  /* 熄掉的提燈：走近才講 */
  await enter(page, 'ch1-fork');
  await page.evaluate(x => { const h = battleScene.hero; h.setPosition(x - 120, h.y); }, beat('ch1-lantern').x);
  await caption(page); assert.equal(await captionText(page), beat('ch1-lantern').lines[0]);
  await page.locator('#storyCaption .sc-skip').tap();
  /* 亮燈：守衛打贏記一筆，走回大廳才講 */
  await enter(page, 'trunk-hall'); await staysQuiet(page);
  await page.evaluate(() => { S.lit = ['pro-01']; StoryBeats.lampLit(); });
  await enter(page, 'rest'); await enter(page, 'trunk-hall'); await caption(page);
  assert.equal(await captionText(page), beat('lamp-1').lines[0]);
});

test('怪在旁邊時不播，打掉了才播', { timeout: 100000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { FOES.off = false; });
  await page.evaluate(() => { Zones.enter('ch1-ante', ''); });
  await wait(page, () => battleScene?.quest?.key === 'ch1-ante' && battleScene.hero?.body.blocked.down && battleScene.mobs.getChildren().some(m => m.body?.enable));
  /* 讓怪一直貼在主角旁邊，主角不會被打 */
  await page.evaluate(() => {
    const s = battleScene; s.invulnUntil = Infinity;
    window.hug = () => { const m = s.mobs.getChildren().find(m => m.body?.enable && !m.getData('dead')); if (m) m.setPosition(s.hero.x + 120, m.y); };
    s.events.on('update', window.hug);
  });
  await staysQuiet(page); assert.equal(await told(page, 'beat:ch1-voice'), false);
  await page.evaluate(() => { const s = battleScene; s.events.off('update', window.hug); for (const m of s.mobs.getChildren()) { m.setData('dead', true); if (m.body) m.body.enable = false; m.setVisible(false); } });
  await caption(page); assert.equal(await captionText(page), beat('ch1-voice').lines[0]);
});

test('字條與牆上的字：沒讀不擋路；按上讀得到；字條撿了就收走，牆上的字讀過變暗還能再讀', { timeout: 150000 }, async t => {
  const page = await open(t);
  for (const [room, id, name] of [['hall-5', 'hall-note', '師父的字條'], ['stack-5', 'stack-writing', '牆上的字'], ['sort-8', 'sort-note', '師父的字條']]) {
    const b = beat(id);
    await enter(page, room);
    await page.evaluate(x => { const h = battleScene.hero; h.setPosition(x, h.y); }, b.x);
    await wait(page, id => battleScene.quest.near?.()?.id === id, 'beat-' + id).catch(() => {});
    const mark = () => page.evaluate(id => battleScene.quest.things.find(t => t.id === id).mark(), 'beat-' + id);
    assert.equal(await mark(), 'new'); assert.equal(await page.evaluate(() => QuestUi.mode), '', '走到旁邊不自己跳出來');
    await shot(page, 'object-' + room);
    await page.keyboard.press('ArrowUp'); await wait(page, () => QuestUi.mode === 'say');
    const rows = await page.evaluate(() => { const out = []; while (QuestUi.mode === 'say') { out.push([document.querySelector('.q-line b').textContent, $('questLine').textContent]); QuestUi.lock = 0; QuestUi.next(); } return out; });
    assert.deepEqual(rows, b.lines.map(l => [typeof l === 'string' ? name : '', textOf(l)]), room);
    assert.ok(await told(page, 'beat:' + id));
    if (b.kind === 'note') {
      await page.waitForTimeout(100); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200);
      assert.notEqual(await page.evaluate(() => QuestUi.mode), 'say', '撿走了，原地按不出東西');
      await enter(page, 'rest'); await enter(page, room);
      assert.equal(await page.evaluate(id => battleScene.quest.things.some(t => t.id === id), 'beat-' + id), false, '回來不會再出現');
      continue;
    }
    assert.equal(await mark(), 'seen');
    await page.waitForTimeout(100); /* 同一格裡的第二次「上」不算，讓遊戲走過一格 */
    await page.keyboard.press('ArrowUp'); await wait(page, () => QuestUi.mode === 'say');
    await page.evaluate(() => { QuestUi.lock = 0; }); await page.locator('.q-skip').tap(); assert.equal(await page.evaluate(() => QuestUi.mode), '');
  }
});

for (const [name, size] of Object.entries({
  '667×320': { w: 667, h: 320 },
  '844×390 瀏海': { w: 844, h: 390, notch: { top: 0, left: 47, right: 47, bottom: 21 } }
})) test(`字幕版面 ${name}：在安全範圍裡，沒被搖桿、按鍵、血條蓋住`, { timeout: 100000 }, async t => {
  const page = await open(t, size);
  await enter(page, 'engine1'); await caption(page); await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const box = e => e.getBoundingClientRect(), c = box(document.querySelector('#storyCaption'));
    const hit = [...document.querySelectorAll('#scr-game .touch #joyBase, #scr-game .touch .skill, #domHud')].map(n => ({ n, b: box(n) }))
      .filter(({ b }) => b.width && !(b.right <= c.left || b.left >= c.right || b.bottom <= c.top || b.top >= c.bottom)).map(({ n }) => n.id || n.className);
    const skip = box(document.querySelector('.sc-skip'));
    return { left: c.left, right: c.right, top: c.top, bottom: c.bottom, w: innerWidth, h: innerHeight, hit, skip: skip.height };
  });
  await shot(page, 'caption-' + size.w);
  const safe = size.notch || { left: 0, right: 0, bottom: 0 };
  assert.deepEqual(r.hit, []);
  assert.ok(r.left >= safe.left && r.right <= r.w - safe.right && r.bottom <= r.h - safe.bottom && r.top > 0, JSON.stringify(r));
  assert.ok(r.skip >= 40, '略過鈕要按得到');
});

test('守衛倒下那一句：第一次才講，講完接結算；名字掛守衛', { timeout: 120000 }, async t => {
  const page = await open(t);
  for (const [room, zone] of [['stack-9', 'ch1-stack'], ['frames-9', 'ch1-frames'], ['giant-9', 'ch1-giant']]) {
    const b = STORY_BEATS.find(b => b.kind === 'guard' && b.zone === zone);
    await enter(page, room);
    assert.equal(await page.evaluate(() => { window.result = 0; const q = battleScene.quest; return StoryBeats.guard(q.data && Castle.zoneOf(q.key), false, q.data, () => result++); }), false, '重打不講');
    assert.equal(await page.evaluate(zone => StoryBeats.guard(zone, true, battleScene.quest.data, () => result++), zone), true);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('.q-line b').textContent, $('questLine').textContent, result]), [b.name, b.lines[0], 0]);
    await page.evaluate(() => { QuestUi.lock = 0; QuestUi.next(); });
    assert.equal(await page.evaluate(() => result), 1);
    assert.equal(await page.evaluate(zone => StoryBeats.guard(zone, true, battleScene.quest.data, () => result++), zone), false);
  }
});

test('第 1 章結尾：信紙第二行→提燈少女三句→結算；略過照樣結算；重打不重演；目標換一行', { timeout: 150000 }, async t => {
  const page = await open(t);
  await enter(page, 'ch1-ante'); await caption(page); await page.locator('#storyCaption .sc-skip').tap();
  const play = () => page.evaluate(() => { window.done = 0; StoryBeats.prepareEpilogue(battleScene); StoryBeats.epilogue(battleScene, true, () => done++); });
  await play(); await wait(page, () => !!$('storyScene'));
  const rows = [];
  for (let i = 0; i < 4; i++) {
    await wait(page, i => Cutscene.i === i, i);
    rows.push(await page.evaluate(() => Cutscene.steps[Cutscene.i].letter !== undefined ? ['信紙', STORY.letter[Cutscene.steps[Cutscene.i].letter]] : [Cutscene.steps[Cutscene.i].who, document.querySelector('.ss-text').textContent]));
    assert.equal(await page.evaluate(() => done), 0);
    await page.evaluate(() => Cutscene.i + 1 < Cutscene.steps.length ? Cutscene.show(Cutscene.i + 1) : Cutscene.finish());
  }
  const epi = beat('ch1-boss-end');
  assert.deepEqual(rows, [['信紙', await page.evaluate(() => STORY.letter[1])], ...epi.lines.map(l => ['girl', l])]);
  await wait(page, () => done === 1 && !$('storyScene'));
  await play(); assert.deepEqual(await page.evaluate(() => [done, !!$('storyScene')]), [1, false], '看過直接結算');
  await page.evaluate(() => { S.told = S.told.filter(k => k !== 'beat:ch1-boss-end'); });
  await play(); await page.locator('.ss-skip').tap(); await wait(page, () => done === 1 && !$('storyScene'));
  /* 目標那一行 */
  assert.notEqual(await page.evaluate(() => Story.goal()), STORY_GOAL_AFTER_CH1);
  assert.equal(await page.evaluate(() => { Chapter1.beaten = () => true; return Story.goal(); }), STORY_GOAL_AFTER_CH1);
});

test('重看劇情只列看過的；存檔不洗掉紀錄；打贏過的區不補播', { timeout: 150000 }, async t => {
  const page = await open(t);
  const titles = () => page.evaluate(() => Story.scenes().map(s => s.title));
  assert.deepEqual((await titles()).filter(x => /字條|牆上|白影|聲音|提燈少女/.test(x)), []);
  await page.evaluate(() => { for (const id of ['gate-note', 'hall-knock', 'stack-writing', 'guard-giant']) { const b = StoryBeats.byId(id); Story.mark(StoryBeats.key(b)); } });
  assert.deepEqual(await titles(), ['城門・師父的字條', '信使大廳・聲音', '第 1 章・牆上的字', '第 1 章・守衛倒下']);
  await page.evaluate(() => { openTools('map'); Story.open(); Story.replay(); });
  assert.equal(await page.locator('#storyReplay section').count(), 4); await shot(page, 'replay');
  await page.evaluate(() => { Story.closeReplay(); document.getElementById('letterPanel')?.remove(); closeMenu(false); });
  /* 重新整理、繼續遊戲 */
  const keys = ['beat:gate-note', 'beat:hall-knock', 'beat:stack-writing', 'guard:ch1-giant'];
  await page.evaluate(() => { S.lit = ['pro-01']; S.told = S.told.filter(k => k !== 'beat:gate-shadow'); save(true); });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { FOES.off = true; Gates.closed = () => ''; continueGame(); });
  await wait(page, () => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && !enteringExplore, null, 60000);
  assert.deepEqual(await page.evaluate(keys => keys.filter(k => !S.told.includes(k)), keys), []);
  /* 城門已經點亮：白影不補播；撿過的字條不再出現，沒撿的還在 */
  await enter(page, 'engine1'); await staysQuiet(page);
  await enter(page, 'court'); 
  const hasNote = () => page.evaluate(() => battleScene.quest.things.some(t => t.id === 'beat-gate-note'));
  assert.equal(await hasNote(), false);
  /* 「信紙」裡：撿到的看得到全文，沒撿到的只有地名 */
  await page.evaluate(() => Story.open());
  await page.locator('#letterPanel [data-act="notes"]').tap();
  const list = await page.evaluate(() => [...document.querySelectorAll('#notesPanel section')].map(x => [x.querySelector('h3').textContent, x.querySelectorAll('p').length, x.classList.contains('is-missing')]));
  assert.deepEqual(list, [['城門', 3, false], ['信使大廳', 1, true], ['地圖室', 1, true], ['分揀室', 1, true], ['回信室', 1, true]]);
  assert.equal(await page.evaluate(() => overlayOpen()), true, '字條面板開著要算有面板開著'); await shot(page, 'notes');
  await page.locator('#notesPanel button').tap(); assert.equal(await page.locator('#letterPanel').count(), 1);
  await page.evaluate(() => { Story.close(); S.told = S.told.filter(k => k !== 'beat:gate-note'); });
  await enter(page, 'engine1'); await enter(page, 'court'); assert.equal(await hasNote(), true);
});

test('字幕：按攻擊不會被刷掉；一開打就讓開', { timeout: 120000 }, async t => {
  const page = await open(t); await enter(page, 'engine1'); await caption(page);
  const first = await captionText(page);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyZ'); await page.locator('#tAtk').dispatchEvent('pointerdown'); }
  assert.equal(await captionText(page), first);
  await page.evaluate(() => { FOES.off = false; battleScene.quest.lockAmbush({ flag: 'test-ambush', lead: 5000, mobs: [[700, 'skeleton']] }); });
  await wait(page, () => !document.querySelector('#storyCaption') && !StoryBeats.cap, null, 5000);
});
