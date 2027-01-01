/* v95 序章主線「師父與提燈少女」：開場五張圖卡、提燈少女、主線目標、最終 Boss 開場與結尾六步、重看劇情。
   定稿：docs/story/設計稿_序章主線_師父與提燈少女.md。SHOTS_DIR=資料夾 會順手拍電腦、手機、平板三種畫面。 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..'), SHOTS = process.env.SHOTS_DIR;
const SIZES = { pc: { w: 1280, h: 720 }, phone: { w: 844, h: 390, touch: true }, pad: { w: 1180, h: 820, touch: true } };
const NEW_ART = ['city-falling', 'master-leaves', 'blank-letter', 'lantern-girl', 'lantern-girl-face'].map(n => 'assets/hd94/story/' + n + '.webp');

async function open(t, { w = 844, h = 390, touch = false, art = null } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const name = decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    /* art：新圖的替代品（null＝照 repo 現況） */
    if (art?.[name]) return route.fulfill({ path: path.join(ROOT, art[name]) });
    const file = path.join(ROOT, name);
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done, null, { timeout: 60000 });
  return page;
}
const wait = (page, fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 60000 });
const ready = page => wait(page, () => battleScene?.sys.isActive() && battleScene.hero?.body?.blocked.down && !enteringExplore);
const fresh = page => page.evaluate(async () => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); pickJob('mechanic'); pickGender('女版'); startGame(); });
const inGame = async page => { await fresh(page); await page.evaluate(() => Intro.skip()); await ready(page); await wait(page, () => battleScene.quest?.key === 'cloud-pier'); };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const enterZone = async (page, id, room) => {
  await page.evaluate(id => { Gates.closed = () => ''; startQuest(id); }, id);
  await wait(page, k => battleScene?.sys.isActive() && battleScene.quest?.key === k && battleScene.hero?.body.blocked.down, room);
};
const speaking = page => wait(page, () => QuestUi.mode === 'say' && !!document.querySelector('.q-skip'));
const readGirl = page => page.evaluate(() => { const out = []; while (QuestUi.mode === 'say') { out.push([document.querySelector('.q-line b').textContent, $('questLine').textContent]); QuestUi.lock = 0; QuestUi.next(); } return out; });
const ZONE_ROOMS = [['pro-01', 'bridge'], ['pro-02', 'hall-1'], ['pro-03', 'map-1'], ['pro-04', 'sort-1'], ['pro-05', 'reply-1']];

test('句子與定稿一字不差；畫面上不放網頁名詞', { timeout: 90000 }, async t => {
  const page = await open(t);
  const doc = fs.readFileSync(path.join(ROOT, 'docs/story/設計稿_序章主線_師父與提燈少女.md'), 'utf8');
  const s = await page.evaluate(() => { const { eggs, letter, ...rest } = STORY; const out = []; const walk = v => typeof v === 'string' ? out.push(v) : Object.values(v).forEach(walk); walk(rest); return { out, cards: STORY.cards.length, all: JSON.stringify(STORY) }; });
  assert.equal(s.cards, 5);
  assert.deepEqual(s.out.filter(line => !doc.includes(line)), []);
  assert.doesNotMatch(s.all.replace(/"pro-0\d":/g, ''), /HTML|CSS|JavaScript|Git\b|DNS|HTTP|伺服器|網站|網頁|網址|瀏覽器|AI/i);
});

for (const [name, size] of Object.entries(SIZES)) test(`開場五張圖卡 ${name}：每張用對的圖；字在圖下方、跳過一直看得到`, { timeout: 150000 }, async t => {
  const asked = [], page = await open(t, size); page.on('request', r => { if (NEW_ART.some(n => r.url().includes(n))) asked.push(r.url()); }); await fresh(page);
  await wait(page, () => !!document.getElementById('introLayer'));
  const want = [['hd82/intro-1'], ['story/city-falling'], ['story/master-leaves'], ['story/blank-letter'], ['hd84/bg-ferry', 'npc-boatman', 'portrait-mechanic-f']];
  for (let i = 0; i < 5; i++) {
    await wait(page, i => Intro.shot === i && [...document.querySelectorAll('.intro-stage img')].every(x => x.complete && x.naturalWidth), i);
    await page.evaluate(() => { clearTimeout(Intro.timer); Intro.full = true; document.querySelector('.intro-line').classList.add('is-full'); });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const line = document.querySelector('.intro-line'), rows = [...line.children].map(e => e.getBoundingClientRect()), art = document.querySelector('.intro-art').getBoundingClientRect(), skip = document.querySelector('.intro-skip').getBoundingClientRect();
      return { text: line.textContent, imgs: [...document.querySelectorAll('.intro-stage img')].map(x => x.getAttribute('src')),
        below: rows.every(b => b.top >= art.bottom - 1 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth),
        skip: skip.width >= 44 && skip.height >= 44 && skip.right <= innerWidth && skip.top >= 0 }; });
    assert.equal(r.text, await page.evaluate(i => STORY.cards[i], i));
    assert.equal(r.imgs.length, want[i].length); want[i].forEach((w, n) => assert.ok(r.imgs[n].includes(w), `第 ${i + 1} 張 ${r.imgs[n]}`));
    assert.deepEqual([r.below, r.skip], [true, true], `第 ${i + 1} 張版面`);
    await shot(page, `intro-${i + 1}-${name}`);
    await page.evaluate(() => Intro.next());
  }
  await wait(page, () => !document.getElementById('introLayer'));
  assert.deepEqual(asked.filter(u => !NEW_ART.some(n => u.includes(n) && fs.existsSync(path.join(ROOT, n)))), [], '沒放進來的圖不去抓');
});

test('圖卡：新圖到了就用新圖；手機 667×375 三行內；點一下出全文、再點換張；自己換每張 5～6 秒；減少動態不推鏡', { timeout: 180000 }, async t => {
  const art = { [NEW_ART[0]]: 'assets/hd82/intro-2.webp', [NEW_ART[1]]: 'assets/hd82/intro-2.webp', [NEW_ART[2]]: 'assets/hd82/intro-2.webp' };
  const page = await open(t, { w: 667, h: 375, touch: true, art }); await fresh(page);
  await wait(page, () => !!document.getElementById('introLayer'));
  for (let i = 0; i < 5; i++) {
    await page.evaluate(i => { Intro.show(i); clearTimeout(Intro.timer); document.querySelector('.intro-line').classList.add('is-full'); }, i);
    const tops = await page.evaluate(() => [...new Set([...document.querySelectorAll('.intro-line span')].map(e => Math.round(e.getBoundingClientRect().top)))]);
    assert.ok(tops.length <= 3, `第 ${i + 1} 張 ${tops.length} 行`);
    if (SHOTS) await page.waitForTimeout(1200); /* 換卡淡入完再拍 */
    await shot(page, `intro-${i + 1}-667`);
    if (i >= 1 && i <= 3) {
      await wait(page, () => document.querySelector('.intro-bg')?.naturalWidth > 0);
      assert.deepEqual(await page.evaluate(() => [document.querySelector('.intro-bg').getAttribute('src'), !!document.querySelector('.intro-stage.is-fallback')]), [NEW_ART[i - 1], false]);
    }
  }
  await page.evaluate(() => Intro.show(0));
  await page.mouse.click(300, 150); assert.equal(await page.evaluate(() => Intro.shot), 0, '第一下只讓字出全');
  await page.mouse.click(300, 150); assert.equal(await page.evaluate(() => Intro.shot), 1);
  const secs = await page.evaluate(async () => { Intro.show(0); const t0 = performance.now(); while (Intro.shot === 0) await new Promise(r => setTimeout(r, 50)); return (performance.now() - t0) / 1000; });
  assert.ok(secs >= 5 && secs <= 6.5, '一張 ' + secs);
  await page.locator('.intro-skip').click();
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => Intro.play());
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.intro-line span')).opacity, getComputedStyle(document.querySelector('.intro-stage')).animationName]), ['1', 'none']);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => !!document.getElementById('introLayer')), false);
});

for (const [name, size] of Object.entries(SIZES)) test(`提燈少女 ${name}：五區第一間各一次，最多三句、可略過；說完燈光淡去；換房不重播`, { timeout: 280000 }, async t => {
  const page = await open(t, size); await inGame(page);
  await page.evaluate(() => { FOES.off = true; });
  for (const [id, room] of ZONE_ROOMS) {
    await enterZone(page, id, room); await speaking(page);
    await wait(page, () => Lantern.actorNow?.root.alpha > .99);
    const r = await page.evaluate(() => { const b = document.querySelector('.q-skip').getBoundingClientRect(), n = document.querySelector('.q-next').getBoundingClientRect(), box = document.querySelector('.q-box').getBoundingClientRect(), a = Lantern.actorNow, h = battleScene.hero;
      return { apart: b.bottom <= n.top + 1 || b.top >= n.bottom - 1 || b.right <= n.left + 1 || b.left >= n.right - 1, inside: b.right <= box.right && n.bottom <= box.bottom + 1, size: [b.height >= 44, n.height >= 32],
        gap: Math.abs(a.x - h.x), mob: battleScene.mobs.getChildren().includes(a.root), safe: battleScene.invulnUntil > battleScene.time.now }; });
    assert.deepEqual([r.apart, r.inside, r.size, r.mob, r.safe], [true, true, [true, true], false, true], id);
    assert.ok(r.gap >= 80, '不貼在主角身上 ' + r.gap);
    await shot(page, `girl-${id}-${name}`);
    assert.deepEqual(await readGirl(page), await page.evaluate(id => STORY.lantern[id].map(l => ['提燈少女', l]), id));
    assert.ok(await page.evaluate(id => S.told.includes('girl:' + id), id));
    await wait(page, () => !Lantern.actorNow);
  }
  /* 回頭再進城門：不再出現 */
  await enterZone(page, 'pro-01', 'bridge'); await page.waitForTimeout(1600);
  assert.deepEqual(await page.evaluate(() => [QuestUi.mode, !!Lantern.actorNow]), ['', false]);
});

test('提燈少女：有醒著的怪時不打斷；略過鈕與 Esc；講到一半換房就收掉', { timeout: 180000 }, async t => {
  const page = await open(t); await inGame(page);
  await enterZone(page, 'pro-01', 'bridge');
  /* 橋上本來就有怪；v98 出入口淨空（entry-calm.js）之後牠們離入口超過 500，主角走近了才算「附近有怪」 */
  await page.evaluate(() => { const s = battleScene, m = s.mobs.getChildren().find(m => m.body?.enable && !m.getData('dead')); s.invulnUntil = 1e9; s.hero.setPosition(m.x - 250, s.hero.y); s.syncHeroBody(); });
  await wait(page, () => battleScene.mobs.getChildren().some(m => m.body?.enable && !m.getData('dead') && Math.abs(m.x - battleScene.hero.x) < Lantern.CLEAR));
  await page.waitForTimeout(2000);
  assert.deepEqual(await page.evaluate(() => [QuestUi.mode, !!Lantern.actorNow]), ['', false]);
  await page.evaluate(() => battleScene.mobs.getChildren().forEach(m => { m.body.enable = false; m.setVisible(false); }));
  await speaking(page);
  const unlocked = () => wait(page, () => performance.now() >= QuestUi.lock); /* 打開的那一下不算按 */
  await unlocked(); await page.locator('.q-skip').click();
  assert.equal(await page.evaluate(() => QuestUi.mode), '');
  await wait(page, () => !Lantern.actorNow);
  await page.evaluate(() => { FOES.off = true; }); await enterZone(page, 'pro-02', 'hall-1'); await speaking(page);
  await unlocked(); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => QuestUi.mode), '');
  await enterZone(page, 'pro-03', 'map-1'); await speaking(page);
  await page.evaluate(() => { QuestUi.close(); startQuest('pro-04'); });
  await wait(page, () => battleScene?.quest?.key === 'sort-1' && battleScene.hero?.body?.blocked.down);
  assert.ok(await page.evaluate(() => !Lantern.actorNow || Lantern.actorNow.scene.sys.isActive()));
});

test('少女的圖到了：場上換立繪（高約 180、比主角略矮、臉朝左）、對話用頭像', { timeout: 150000 }, async t => {
  const art = { [NEW_ART[3]]: 'assets/hd85/npc-boatman.webp', [NEW_ART[4]]: 'assets/hd85/npc-boatman.webp' };
  const page = await open(t, { art }); await inGame(page);
  await page.evaluate(() => { FOES.off = true; STORY_ART.push('lantern-girl', 'lantern-girl-face'); });
  await enterZone(page, 'pro-01', 'bridge'); await speaking(page);
  await wait(page, () => Lantern.actorNow?.root.alpha > .99);
  const r = await page.evaluate(() => { const a = Lantern.actorNow, body = a.root.list[1]; return { art: a.art, key: body.texture.key, h: body.displayHeight, flip: body.flipX, right: a.x > battleScene.hero.x, face: document.querySelector('.q-face').getAttribute('src') }; });
  assert.deepEqual([r.art, r.key, Math.round(r.h), r.flip, r.face], [true, 'lantern-girl', 180, !r.right, NEW_ART[4]]);
});

test('舊存檔與旅誌密語：打贏過的區不補播、讀檔不出錯；鐘樓門前等五盞燈亮了才來', { timeout: 200000 }, async t => {
  const page = await open(t); await inGame(page);
  const code = await page.evaluate(() => { FOES.off = true; S.lit = ['pro-01']; delete S.told; save(true); return encodePass(S).code; });
  await page.reload(); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(() => { FOES.off = true; continueGame(); }); await ready(page);
  await enterZone(page, 'pro-01', 'bridge'); await page.waitForTimeout(1600);
  assert.equal(await page.evaluate(() => QuestUi.mode), '');
  assert.equal(await page.evaluate(code => !!decodePass(code), code), true);
  await page.evaluate(code => { backToTitle(); $('passInput').value = code; previewPass(); importPass(); }, code);
  await ready(page); await enterZone(page, 'pro-01', 'bridge'); await page.waitForTimeout(1600);
  assert.deepEqual(await page.evaluate(() => [S.lit, QuestUi.mode]), [['pro-01'], '']);
  await page.evaluate(() => { S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']; S.told = []; Zones.enter('trunk-upper', 'back'); });
  await wait(page, () => battleScene?.quest?.key === 'trunk-upper' && battleScene.hero?.body.blocked.down);
  await page.evaluate(() => { const s = battleScene; s.hero.setPosition(Lantern.CLOCK.x - 120, s.hero.y); s.syncHeroBody(); s.mobs.getChildren().forEach(m => { m.body.enable = false; }); });
  await speaking(page); await wait(page, () => Lantern.actorNow?.root.alpha > .99);
  await shot(page, 'girl-clock-pc');
  assert.deepEqual(await readGirl(page), await page.evaluate(() => STORY.lantern.boss.map(l => ['提燈少女', l])));
});

test('主線目標：暫停選單與地圖頁最上面一行跟著進度換', { timeout: 150000 }, async t => {
  for (const [name, size] of Object.entries(SIZES)) {
    const page = await open(t, size); await inGame(page);
    for (const [lit, boss, want] of [[[], 100, '進城門找師父'], [['pro-02'], 100, '跟著燈走，還有 4 盞'], [['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'], 100, '鐘樓的門開了'], [['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05'], 0, '追進地底，找回提燈的女孩']]) {
      const text = await page.evaluate(([lit, boss]) => { S.lit = lit; S.boss = boss; openMenu(); const a = $('menuStory').textContent; closeMenu(); openTools('map'); return [a, $('mapStory').textContent]; }, [lit, boss]);
      assert.deepEqual(text, ['主線：' + want, '主線：' + want]);
      if (boss === 100 && lit.length === 1) {
        const inside = () => page.evaluate(id => { const b = $(id).getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; }, 'mapStory');
        assert.ok(await inside()); await page.waitForTimeout(400); await shot(page, `goal-map-${name}`);
        await page.evaluate(() => { closeTools(); }); await ready(page); await page.evaluate(() => openMenu()); await page.waitForTimeout(400);
        const m = await page.evaluate(() => { const b = $('menuStory').getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.top >= 0 && b.bottom <= innerHeight; });
        assert.ok(m, name + ' 選單看得到主線'); await shot(page, `goal-menu-${name}`);
        await page.evaluate(() => closeMenu());
      } else await page.evaluate(() => closeTools());
    }
    await page.context().close();
  }
});

const toBoss = async page => {
  await page.evaluate(() => { S.lit = ['pro-01', 'pro-02', 'pro-03', 'pro-04', 'pro-05']; S.told ||= []; if (!S.told.includes('girl:boss')) S.told.push('girl:boss'); S.boss = 40; S.bossStages = [0, 1]; Gates.closed = () => ''; showBoss(); });
  await wait(page, () => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body.blocked.down);
};
const win = page => page.evaluate(() => { const f = battleScene.bossFight; f.stage = 2; f.question = { options: [{ ok: true, why: '' }] }; f.complete(); });
const scene = page => page.evaluate(() => { const el = $('storyScene'); if (!el) return null; const paper = el.querySelector('.ss-paper');
  const box = (paper.hidden ? el.querySelector('.ss-box') : paper).getBoundingClientRect(), skip = el.querySelector('.ss-skip').getBoundingClientRect();
  return { step: +el.dataset.step, who: paper.hidden ? el.querySelector('.ss-who').textContent : '信紙', text: paper.hidden ? el.querySelector('.ss-text').textContent : [...paper.querySelectorAll('.letter-reveal span')].map(s => s.textContent).join(''),
    inside: box.top >= 0 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight * .62, skip: skip.width >= 44 && skip.height >= 44 && skip.bottom <= innerHeight && skip.right <= innerWidth }; });

for (const [name, size] of Object.entries(SIZES)) test(`最終 Boss ${name}：開戰前一句與旁白；結尾照定稿六步、40 秒內；重打只留一句`, { timeout: 280000 }, async t => {
  const page = await open(t, size); await inGame(page);
  await toBoss(page);
  await wait(page, () => !!$('storyScene'));
  assert.equal(await page.evaluate(() => battleScene.bossFight.talking), true);
  await wait(page, () => $('storyScene').querySelector('.ss-face')?.naturalWidth > 0);
  let s = await scene(page);
  assert.deepEqual([s.who, s.text, s.inside, s.skip], ['迷途信使', await page.evaluate(() => STORY.bossIntro.line), true, true]);
  await page.waitForTimeout(400); await shot(page, `boss-intro-1-${name}`);
  await page.evaluate(() => Cutscene.next());
  s = await scene(page); assert.deepEqual([s.who, s.text], ['', '你認得那頂帽子。']);
  await page.waitForTimeout(400); await shot(page, `boss-intro-2-${name}`);
  await page.evaluate(() => Cutscene.next());
  assert.deepEqual(await page.evaluate(() => [!!$('storyScene'), battleScene.bossFight.talking]), [false, false]);

  const plan = await page.evaluate(() => Story.ending().map(st => ({ ms: st.ms, text: st.letter !== undefined ? STORY.letter[st.letter] : st.text })));
  assert.ok(plan.reduce((a, b) => a + b.ms, 0) <= 40000, '整段 40 秒內');
  await win(page);
  await wait(page, () => !!$('storyScene'));
  for (let i = 0; i < plan.length; i++) {
    await wait(page, i => $('storyScene')?.dataset.step === String(i), i);
    await page.evaluate(() => { clearTimeout(Cutscene.timer); Cutscene.el.classList.add('is-full'); });
    await page.waitForTimeout(i === 6 ? 2600 : 900); /* 燈火一盞一盞亮、少女浮現、地板裂開都演完再看 */
    s = await scene(page);
    assert.deepEqual([s.text, s.inside, s.skip], [plan[i].text, true, true], `第 ${i + 1} 步`);
    await shot(page, `ending-${String(i + 1).padStart(2, '0')}-${name}`);
    await page.evaluate(() => Cutscene.next());
  }
  await wait(page, () => !$('storyScene') && battleScene.bossFight.phase === 'done');
  await page.waitForTimeout(500); await shot(page, `ending-after-${name}`);
  assert.deepEqual(await page.evaluate(() => [S.boss, Story.got(), Story.goal()]), [0, [0], '追進地底，找回提燈的女孩']);

  /* 重打：開場不再講，結尾只一句 */
  await page.evaluate(() => { QuestUi.close(); closeTools(); });
  await toBoss(page); await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => !!$('storyScene')), false);
  await win(page); await wait(page, () => !!$('storyScene'));
  assert.equal(await page.evaluate(() => Cutscene.steps.length), 1);
  await page.keyboard.press('Escape');
  await wait(page, () => !$('storyScene') && battleScene.bossFight.phase === 'done');
});

test('結尾整段略過：鍵盤與觸控都能按；減少動態時不震不閃', { timeout: 200000 }, async t => {
  const page = await open(t, SIZES.phone); await page.emulateMedia({ reducedMotion: 'reduce' }); await inGame(page);
  await toBoss(page); await wait(page, () => !!$('storyScene'));
  await page.locator('.ss-skip').tap();
  assert.deepEqual(await page.evaluate(() => [!!$('storyScene'), battleScene.bossFight.talking]), [false, false]);
  await page.evaluate(() => { window.shakes = 0; const f = battleScene.fxShake.bind(battleScene); battleScene.fxShake = (...a) => { window.shakes++; return f(...a); }; });
  await win(page); await wait(page, () => !!$('storyScene'));
  await page.evaluate(() => { window.shakes = 0; Cutscene.show(3); }); /* 打倒當下的震動是戰鬥的，這裡只量過場 */
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.letter-reveal span')).opacity), '1');
  for (const i of [6, 7, 9]) await page.evaluate(i => Cutscene.show(i), i);
  assert.equal(await page.evaluate(() => window.shakes), 0);
  await page.locator('.ss-skip').tap();
  await wait(page, () => !$('storyScene') && battleScene.bossFight.phase === 'done');
});

for (const [name, size] of Object.entries(SIZES)) test(`信紙面板 ${name}：重看劇情列出看過的對話、可重看開場`, { timeout: 150000 }, async t => {
  const page = await open(t, size); await inGame(page);
  await page.evaluate(() => { openTools('map'); Story.open(); });
  await page.waitForTimeout(500); await shot(page, `letter-${name}`);
  await page.locator('#letterPanel [data-act="replay"]').click();
  assert.equal(await page.locator('.replay-empty').count(), 1);
  await page.locator('#storyReplay [data-act="back"]').click();
  await page.evaluate(() => { S.told = ['boat:hello', 'girl:pro-01', 'guard:pro-01', 'girl:boss', 'boss:intro', 'boss:end']; });
  await page.locator('#letterPanel [data-act="replay"]').click();
  const r = await page.evaluate(() => { const b = document.querySelector('#storyReplay .story-box').getBoundingClientRect(), list = document.querySelector('.replay-list');
    list.scrollTop = 0; return { titles: [...list.querySelectorAll('h3')].map(e => e.textContent), inside: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, wide: list.scrollWidth - list.clientWidth, tall: list.scrollHeight > list.clientHeight }; });
  assert.deepEqual(r.titles, ['雲渡口・靠岸', '城門・提燈少女', '城門・守衛倒下', '鐘樓門前', '鐘樓', '序章結尾']);
  assert.deepEqual([r.inside, r.wide, r.tall], [true, 0, true]);
  await page.waitForTimeout(300); await shot(page, `replay-${name}`);
  await page.locator('#storyReplay [data-act="intro"]').click();
  await wait(page, () => !!document.getElementById('introLayer'));
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => [!!$('introLayer'), !!$('storyReplay')]), [false, false]);
});

test('離線清單：程式檔都登記；新圖放進 repo 就要同時登記在 STORY_ART 與離線清單', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), list = sw.slice(sw.indexOf('const OFFLINE_ASSETS = [\n'));
  assert.ok(sw.includes('"js/story/lantern.js?v=') && sw.includes('lantern\\.js'));
  const listed = JSON.parse(/const STORY_ART=(\[[^\]]*\]);/.exec(fs.readFileSync(path.join(ROOT, 'js/story/story.js'), 'utf8'))[1].replace(/'/g, '"'));
  for (const file of NEW_ART) {
    const there = fs.existsSync(path.join(ROOT, file)), name = path.basename(file, '.webp');
    assert.equal(listed.includes(name), there, name + '：檔案和 story.js 的 STORY_ART 要一致');
    assert.equal(list.includes('"' + file + '"'), there, name + '：檔案和 sw.js 的 OFFLINE_ASSETS 要一致');
  }
});
