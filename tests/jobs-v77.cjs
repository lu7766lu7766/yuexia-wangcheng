require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v77 換職業：換之前比較三職裝備；三把惡搞武器。v94 起在歇腳間隨時可以換，S.jobPass 只為舊存檔與密語保留 */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

async function open(t, { width = 1280, height = 720 } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width, height }, hasTouch: width < 1200 }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); return page;
}
const play = async (page, job = 'builder', calm = true) => {
  await page.evaluate(async ([job, calm]) => { TRIAL.on = false; await showSelect(); S.tutorialDone = true; FOES.off = calm; pickJob(job); pickGender('男版'); startGame(); }, [job, calm]);
  await ready(page, job);
};
const ready = (page, job) => page.waitForFunction(j => battleScene?.sys.isActive() && battleScene.cfg?.jobKey === j && battleScene.hero?.body.blocked.down, job, { timeout: 60000 });
/* 學生只能在歇腳間換職業 */
const rest = async page => { await page.evaluate(() => enterRest()); await page.waitForFunction(() => battleScene?.quest?.id === 'rest' && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 60000 }); };
const blocked = page => page.evaluate(() => { openJobPanel(); return $('jobPanel').classList.contains('hidden'); });

test('v94 新遊戲第一次進歇腳間就能換職業；離開歇腳間就不能換；舊的 jobPass 紀錄照樣讀寫', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page);
  const r = await page.evaluate(() => {
    const out = {}, shown = () => { openMenu(); const v = $('menuJob').offsetParent !== null; closeMenu(); return v; } /* v80 學生選單不再有換職業，改在歇腳間 */;
    out.before = [S.jobPass, shown()]; openJobPanel(); out.blocked = $('jobPanel').classList.contains('hidden');
    enterRest(); return out;
  });
  assert.deepEqual(r, { before: [false, false], blocked: true });
  await page.waitForFunction(() => battleScene?.quest?.id === 'rest' && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 60000 });
  assert.equal(await blocked(page), false, '什麼守衛都還沒打，也能換');
  await page.evaluate(() => closeJobPanel());
  const old = await page.evaluate(() => {
    const out = {}, shown = () => { openMenu(); const v = $('menuJob').offsetParent !== null; closeMenu(); return v; };
    S.lit = ROOMS.map(r => r.id); S.loot.own.push('w-mechanic-5', 'w-builder-4', 'o1'); S.loot.wear.outfit = 'o1'; S.hero.lv = 9;
    bossHit(60, 't', true); out.half = S.jobPass; bossHit(60, 't', true); out.won = [S.jobPass, shown()];
    const c = JSON.parse(JSON.stringify(S)); out.saved = c.classes[S.cls].jobPass;
    const old = { boss: 0 }, young = { boss: 40 }; S.classes.x1 = old; S.classes.x2 = young; out.old = [classState('x1').jobPass, classState('x2').jobPass]; delete S.classes.x1; delete S.classes.x2;
    openJobPanel(); return out;
  });
  assert.deepEqual(old, { half: false, won: [true, false], saved: true, old: [true, false] });
  const view = await page.evaluate(() => ({
    best: [...document.querySelectorAll('.job-card')].filter(c => c.querySelector('.best')).map(c => c.dataset.job), now: document.querySelector('.job-card.pick').dataset.job,
    arms: [...document.querySelectorAll('.job-card')].map(c => c.querySelectorAll('.job-arms img').length),
    go: $('jobGo').disabled, text: $('jobNow').textContent, s: S.job }));
  assert.deepEqual([view.best, view.now, view.arms, view.go], [['mechanic'], 'builder', [2, 2, 1], true]); assert.match(view.text, /攻城師・Lv 9.*緋紅戰袍/s);
  await page.click('#jobStay'); assert.deepEqual(await page.evaluate(() => [S.job, $('jobPanel').classList.contains('hidden')]), ['builder', true], '先不換就維持原本的職業');
  await page.evaluate(() => openJobPanel()); await page.click('[data-job=mechanic]'); await page.click('#jobFemale'); await page.evaluate(() => { battleScene.maxhp -= 40; battleScene.hp = battleScene.maxhp; }); await page.click('#jobGo'); await ready(page, 'mechanic');
  assert.deepEqual(await page.evaluate(() => { openMenu(); const v = $('menuJob').offsetParent !== null; closeMenu(); return [S.job, S.gender, S.jobPass, v, wornId('weapon'), wornId('outfit'), S.lit.length, S.hero.lv, S.boss]; }),
    ['mechanic', '女版', true, false, 'w-mechanic-5', 'o1', 5, 9, 0], '進度、共用裝備都帶著走，拿那一職最好的武器');
  assert.ok(await page.evaluate(() => battleScene.hp === battleScene.maxhp), '滿血換職業，換完也是滿的');
  assert.equal(await blocked(page), false, '還在歇腳間就能再換回來');
  await page.evaluate(() => { closeJobPanel(); leaveQuest(); });
  await page.waitForFunction(() => battleScene?.mode === 'explore' && !battleScene.quest && battleScene.hero?.body.blocked.down && !enteringExplore, null, { timeout: 60000 });
  assert.equal(await blocked(page), true, '離開歇腳間就不能換');
  assert.equal(await page.evaluate(() => { jobPick = 'builder'; swapJob(); return S.job; }), 'mechanic');
});

test('v80 Boss 戰打完先演完再出結算', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page, 'builder', false);
  await page.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.bossStages = [0, 1]; S.boss = 40; save(); startBossBattle(); });
  await page.waitForFunction(() => battleScene?.mode === 'boss' && battleScene.bossFight && battleScene.hero?.body.blocked.down, null, { timeout: 60000 });
  await page.evaluate(() => { const f = battleScene.bossFight; f.stage = 2; f.question = { options: [{ ok: true, why: '測試' }] }; f.complete(); });
  const t0 = Date.now(); await page.waitForFunction(() => { if (QuestUi.mode === 'say') { QuestUi.lock = 0; QuestUi.next(); } document.getElementById('storyReveal')?.click(); return battleScene.bossFight.phase === 'done'; }, null, { timeout: 25000 }); assert.ok(Date.now() - t0 > 6000, '演出沒演完就跳結算');
  const text = await page.textContent('#bfText'); assert.match(text, /這場學到三件事/); assert.doesNotMatch(text, /轉職/, '換職業不再是打贏的獎勵');
  assert.deepEqual(await page.evaluate(() => [$('bfConfirm').hidden, S.jobPass, battleScene.boss.visible, battleScene.cameras.main.zoom]), [true, true, true, 1]);
});

for (const [width, height] of [[667, 375], [844, 390], [1024, 768]]) test(`v77 ${width}×${height} 換職業面板不溢出、不切字，按鈕夠大`, { timeout: 90000 }, async t => {
  const page = await open(t, { width, height }); await play(page); await rest(page);
  await page.evaluate(() => { grantAbility('airJump', 'test'); S.loot.own = GEAR.map(g => g.id); Object.assign(S.loot.wear, { outfit: 'o5', boots: 'b-moon', charm: 'c-lens', aura: 'a-frost' }); openJobPanel(); pickSwap('appraiser'); });
  await page.waitForFunction(() => [...document.querySelectorAll('#jobPanel img')].every(i => i.complete));
  const r = await page.evaluate(() => { const c = document.querySelector('.job-swap'), b = c.getBoundingClientRect();
    return { over: c.scrollHeight - c.clientHeight, box: [b.left >= 0, b.right <= innerWidth, b.bottom <= innerHeight], cut: [...c.querySelectorAll('b,small,button,p,.job-best')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent),
      broken: [...c.querySelectorAll('img')].filter(i => !i.naturalWidth).map(i => i.src), tap: ['jobMale', 'jobFemale', 'jobStay', 'jobGo'].map(i => Math.round(Math.min($(i).offsetWidth, $(i).offsetHeight))) }; });
  assert.ok(r.over <= 1, JSON.stringify(r)); assert.deepEqual([r.box, r.cut, r.broken], [[true, true, true], [], []]); assert.ok(r.tap.every(n => n >= 44), JSON.stringify(r));
});

test('v77 每職一把惡搞武器：圖在、重擊時有字也有自己的聲音，打法跟原本那把一樣', { timeout: 120000 }, async t => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  await Promise.all([['builder', 'w-builder-4', '喵！', 'gag-meow', 'swift'], ['mechanic', 'w-mechanic-2', '好臭！', 'gag-slap', 'poison'], ['appraiser', 'w-appraiser-3', '啵！', 'gag-pop', 'leech']].map(async ([job, id, say, cue, fx]) => {
    for (const f of [id, 'i-' + id]) { assert.ok(fs.existsSync(path.join(ROOT, `assets/hd77/${f}.webp`)), f); assert.ok(sw.includes(`"assets/hd77/${f}.webp"`), f); }
    const page = await open(t); await play(page, job, false);
    await page.evaluate(id => battleScene.prepareWeapon(id), id); /* 武器貼圖改成換上時才抓（裝備頁會等它）：這裡直接 wearGear，先載好 */
    const r = await page.evaluate(id => {
      const s = battleScene, step = (d = 1000 / 60) => { now += d; phaserGame.step(now, d); }; let now = s.time.now; phaserGame.loop.sleep(); s.fxHitstop = () => {};
      S.loot.own.push(id); wearGear(id, 'weapon'); s.applyGear(); const out = { fx: s.arm.fx, tex: s.heroWeapon.texture.key.includes(id), say: [], cue: [], heavy: 0 };
      const f = s.floatText, p = window.playSfx; s.floatText = function (x, y, t, ...a) { out.say.push(t); return f.call(this, x, y, t, ...a); }; window.playSfx = (k, o) => { out.cue.push(k); return p(k, o); };
      const m = s.mobs.getChildren()[0]; for (const o of s.mobs.getChildren()) o.body.enable = false; s.hero.setPosition(900, GROUND_Y).setVelocity(0, 0); s.syncHeroBody(); s.face = 1;
      const place = () => { m.body.enable = true; m.setPosition(980, m.getData('baseY')).setVelocity(0, 0); m.body.updateFromGameObject(); m.setData({ hp: 9999, maxhp: 9999, home: m.x, dead: false, lockUntil: Infinity }); };
      place(); s.comboRestUntil = 0; s.comboStage = 1; s.startComboStage(2, 1); for (let i = 0; i < 110; i++) { place(); step(); } return out;
    }, id);
    assert.ok(r.fx === fx && r.tex, JSON.stringify(r)); assert.ok(r.say.includes(say) && r.cue.includes(cue), JSON.stringify(r));
  }));
});

test('v77 舊的換職業紀錄照樣跟著匯出匯入，舊備份依 Boss 是否打贏補', { timeout: 120000 }, async t => {
  const page = await open(t); await play(page);
  const got = await page.evaluate(async () => {
    Teacher.enter(); S.lit = ROOMS.map(r => r.id);
    window.confirm = () => true;
    let text = ''; const blob = window.Blob; window.Blob = function (parts, o) { text = parts.join(''); return new blob(parts, o); };
    const out = [], round = async (pass, strip) => {
      S.boss = 0; S.jobPass = pass; save(); text = ''; exportCSV(); const csv = strip ? text.replace(strip, '') : text;
      S.jobPass = !pass; save(); const d = new DataTransfer(); d.items.add(new File([csv], 'a.csv', { type: 'text/csv' }));
      $('csvFile').files = d.files; $('csvFile').dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 400)); out.push(S.jobPass, csv.includes('換職業機會'));
    };
    await round(false); await round(true); await round(false, /^換職業機會.*\n/m); await round(true, /^(換職業機會|BossHP|已點亮房間).*\n/gm); return out;
  });
  assert.deepEqual(got, [false, true, true, true, true, false, false, false], '只有課堂紀錄的檔不動換職業機會');
});

test('v77 教師在長廊換完站在原地；教師復原 Boss 結算照樣寫回舊紀錄；直式手機面板改成一欄、不出界', { timeout: 120000 }, async t => {
  const [page, tall] = await Promise.all([open(t), open(t, { width: 375, height: 667 })]);
  const shot = p => p.evaluate(() => { S.lit = ROOMS.map(r => r.id); S.loot.own.push('w-mechanic-5'); });
  await play(page); await shot(page);
  assert.deepEqual(await page.evaluate(() => {
    S.boss = 40; S.jobPass = false; S.bossSubmit = null; $('submitRate').value = 100; bossSubmit(); const won = [S.boss, S.jobPass]; bossUndoSubmit(); const back = [S.boss, S.jobPass];
    S.boss = 40; S.jobPass = true; bossSubmit(); bossUndoSubmit(); return [won, back, S.jobPass];
  }), [[0, true], [40, false], true]);
  await page.evaluate(() => { Teacher.is = () => true; S.boss = 0; battleScene.hero.x = 1500; battleScene.syncHeroBody(); openJobPanel(); pickSwap('mechanic'); swapJob(); });
  await ready(page, 'mechanic'); assert.ok(Math.abs(await page.evaluate(() => battleScene.hero.x) - 1500) < 60, '位置');
  await tall.evaluate(() => { Teacher.is = () => true; S.job = 'builder'; S.gender = '男版'; S.boss = 0; $('scr-title').classList.add('hidden'); }); await shot(tall); await tall.evaluate(() => openJobPanel());
  const v = await tall.evaluate(() => { const box = $('jobPanel').querySelector('.job-swap').getBoundingClientRect(), c = [...document.querySelectorAll('.job-card')].map(e => e.getBoundingClientRect());
    return { cols: new Set(c.map(r => Math.round(r.left))).size, w: c[0].width, in: [...document.querySelectorAll('#jobPanel .job-card, #jobPanel button')].every(e => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right + .5; }), cut: [...document.querySelectorAll('.job-card')].some(e => e.scrollWidth > e.clientWidth + 1) }; });
  if (process.env.SHOT) await tall.screenshot({ path: process.env.SHOT });
  assert.deepEqual([v.cols, v.w > 280, v.in, v.cut], [1, true, true, false], JSON.stringify(v));
});
