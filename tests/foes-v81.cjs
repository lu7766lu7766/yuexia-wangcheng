require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
/* v81 怪物真動作：每隻怪一張姿勢圖集，每招每段換身體姿勢；守衛多一招走近連擊 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, { noArt = false, foes = false } = {}) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept()); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => {
    const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
    if (noArt && url.pathname.includes('/hd81/')) return route.fulfill({ status: 404 });
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async foes => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = !foes; pickJob('builder'); startGame(); }, foes);
  await ready(page, () => battleScene?.mode === 'explore'); return page;
}
const ready = async (page, fn, arg = null) => { await page.waitForFunction(fn, arg, { timeout: 30000 }); await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 }); };
async function guard(page, id) {
  await page.evaluate(id => { ZONES.on = false; /* v83：這裡測的是守衛房的共用機制，城門解謎版的開關關掉再測（廣場新流程在 zones-c-v83） */ startQuest(id); }, id); await ready(page, id => battleScene?.quest?.id === id && battleScene.quest.phase === 'explore', id);
  await page.evaluate(() => { battleScene.quest.q.pass = true; battleScene.quest.startFight(); battleScene.invulnUntil = 1e12; });
  await page.waitForFunction(() => battleScene.quest.phase === 'fight', null, { timeout: 20000 });
}

test('圖集資料：每個姿勢都有圖、格子裝得下、離線清單齊全；每位守衛每招都有姿勢', { timeout: 60000 }, async t => {
  const page = await open(t);
  const info = await page.evaluate(async () => {
    const bad = [], names = s => !s ? [] : typeof s === 'string' ? [s] : Array.isArray(s) ? s.slice(0, -1) : s.seq.map(x => x[0]);
    for (const [k, acts] of Object.entries(FOE_ACTS)) for (const [m, v] of Object.entries(acts)) {
      const list = typeof v === 'string' || Array.isArray(v) || v.seq ? [v] : Object.values(v);
      for (const s of list) for (const n of names(s)) if (!FOE_ART[k].names.includes(n)) bad.push(k + '.' + m + '.' + n);
    }
    for (const [k, m] of Object.entries(FOE_MOBS)) for (const a of ['walk', 'attack', 'hurt', 'die', 'wind', 'go', 'rest']) for (const n of m[a][0]) if (!FOE_ART[m.art].names.includes(n)) bad.push('小怪 ' + k + '.' + a + '.' + n);
    for (const [id, r] of Object.entries(QUEST_ROOMS)) { const B = r.boss; if (!B?.pose) { bad.push(id + ' 沒有 pose'); continue } for (const m of B.moves) if (!FOE_ACTS[B.pose][m] || !QUEST_MOVES[m] || !B.moveParams[m]) bad.push(id + '.' + m); if (!B.moves.includes('strike')) bad.push(id + ' 沒有近身連擊'); }
    const cells = [];
    for (const [k, A] of Object.entries(FOE_ART)) for (const c of [A, A.s].filter(Boolean)) {
      const file = foeFile(k, c === A.s); if (!file) continue;
      const im = new Image(); im.src = file; await im.decode(); const rows = Math.ceil(A.names.length / A.cols);
      if (im.width !== c.w * A.cols || im.height !== c.h * rows) bad.push(c.file + ' 尺寸不符');
      const cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h; const x = cv.getContext('2d', { willReadFrequently: true });
      A.names.forEach((n, i) => {
        x.clearRect(0, 0, c.w, c.h); x.drawImage(im, -(i % A.cols) * c.w, -Math.floor(i / A.cols) * c.h); const d = x.getImageData(0, 0, c.w, c.h).data;
        let on = 0, edge = 0, pink = 0; for (let y = 0; y < c.h; y++) for (let q = 0; q < c.w; q++) { const p = (y * c.w + q) * 4; if (d[p + 3] < 40) continue; on++; if (q < 1 || y < 1 || q > c.w - 2 || y > c.h - 2) edge++; if (d[p] > d[p + 1] + 70 && d[p + 2] > d[p + 1] + 70) pink++; }
        if (on < c.stature * c.stature * .08) bad.push(k + '.' + n + ' 幾乎空白'); if (edge) bad.push(c.file + '.' + n + ' 被切到'); if (pink > on * .004) bad.push(c.file + '.' + n + ' 殘留底色 ' + pink);
      });
      cells.push(file);
    }
    return { bad, cells };
  });
  assert.deepEqual(info.bad, []); assert.equal(info.cells.length, 11);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const f of info.cells) assert.ok(sw.includes(f), 'sw.js 缺 ' + f);
  assert.ok(sw.includes('"foes.js?v=') && html.indexOf('"foes.js?v=') > html.indexOf('id="gameScript"'));
});

for (const [id, kind] of [['pro-01', 'gargoyle'], ['pro-02', 'imp'], ['pro-03', 'grimoire'], ['pro-04', 'skeleton'], ['pro-05', 'ink']])
  test(id + '：守衛每一招都換身體姿勢，站姿踩在地上；離開後釋放大張圖集', { timeout: 120000 }, async t => {
    const page = await open(t); await guard(page, id);
    assert.equal(await page.evaluate(() => battleScene.boss.texture.key), 'foe-' + kind);
    const seen = {};
    for (const mv of await page.evaluate(() => battleScene.quest.data.boss.moves)) {
      await page.waitForFunction(() => battleScene.quest.act?.name === 'rest', null, { timeout: 20000 });
      seen[mv] = await page.evaluate(mv => new Promise(done => {
        const s = battleScene, q = s.quest, set = []; q.pick = () => mv; q.begin(); s.hero.body.reset(Phaser.Math.Clamp(s.boss.x - 240, 1300, 2100), s.hero.y); const t0 = performance.now();
        const id = setInterval(() => { s.invulnUntil = 1e12; if (q.act.name === mv) { if (set.at(-1) !== q.pose) set.push(q.pose); const n = FOE_ART[q.data.boss.pose].names[+s.boss.frame.name.slice(1)]; if (n !== q.pose) set.push('格子不符' + n); } if (set.length > 1 && q.act.name === 'rest' || performance.now() - t0 > 15000) { clearInterval(id); done(set); } }, 16);
      }), mv);
      assert.ok(new Set(seen[mv]).size >= (mv === 'stampDrop' ? 2 : 3), mv + ' 姿勢太少：' + seen[mv]); assert.ok(!seen[mv].some(x => /不符/.test(x)), String(seen[mv]));
    }
    const foot = await page.evaluate(() => { const q = battleScene.quest, b = battleScene.boss, A = FOE_ART[q.data.boss.pose]; return q.floorY + (A.foot - b.originY * A.h) * q.k; });
    assert.ok(Math.abs(foot - await page.evaluate(() => GROUND_Y + 4)) < 3, '腳底線 ' + foot);
    await page.evaluate(() => leaveQuest?.()); await ready(page, () => battleScene?.mode === 'explore');
    assert.equal(await page.evaluate(k => battleScene.textures.exists('foe-' + k), kind), false);
  });

test('走近連擊：站在面前會中、跳過或退開不會中；破綻被打會縮身', { timeout: 90000 }, async t => {
  const page = await open(t); await guard(page, 'pro-01');
  const run = how => page.evaluate(how => new Promise(done => {
    const s = battleScene, q = s.quest, h = s.hero; let hits = 0; const old = q.hurt; q.hurt = d => { hits++; }; q.pick = () => 'strike'; q.waves = []; s.boss.setPosition(1800, q.floorY); h.body.reset(1650, h.y); q.begin(); s.invulnUntil = 1e12; let n = 0;
    const id = setInterval(() => { const a = q.act; s.invulnUntil = 1e12; if (a.name === 'strike' && a.sub === 'raise') { if (how === 'jump') h.body.reset(h.x, 300); if (how === 'away') h.body.reset(a.dir > 0 ? s.boss.x - 260 : s.boss.x + 260, h.y); } if (a.name === 'strike' && a.stage === 'open') { clearInterval(id); q.hurt = old; done({ hits, n: a.n }); } if (++n > 700) { clearInterval(id); done('逾時'); } }, 12);
  }), how);
  assert.deepEqual(await run('stand'), { hits: 2, n: 2 });
  assert.equal(await page.evaluate(() => { const q = battleScene.quest, hp = battleScene.boss.getData('hp'); battleScene.boss.setData('hp', hp - 1); q.struck(); q.stepPose(battleScene.time.now); return q.pose; }), 'hurt');
  await page.waitForFunction(() => battleScene.quest.act.name === 'rest', null, { timeout: 9000 }); assert.equal((await run('jump')).hits, 0);
  await page.waitForFunction(() => battleScene.quest.act.name === 'rest', null, { timeout: 9000 }); assert.equal((await run('away')).hits, 0);
});

test('長廊小怪用小張圖集且不留大張；圖載不到時整隻退回原圖，照樣能打', { timeout: 120000 }, async t => {
  const a = await open(t, { foes: true });
  const r = await a.evaluate(() => ({ mobs: battleScene.mobs.getChildren().map(m => [m.getData('pre'), m.texture.key, (m.body.updateFromGameObject(), Math.round(FOE_ART[FOE_MOBS[m.getData('pre')].art].s.stature * m.scaleY)), Math.round(m.y + (FOE_ART[FOE_MOBS[m.getData('pre')].art].s.foot - m.originY * m.frame.realHeight) * m.scaleY - m.body.bottom), Math.round(m.body.width), Math.round(m.body.height)]), big: Object.keys(FOE_ART).filter(k => battleScene.textures.exists('foe-' + k)) }));
  assert.ok(r.mobs.length > 3); for (const [pre, key, high, foot, w, h] of r.mobs) assert.deepEqual([key, high, foot, w, h], [ 'foe-' + { sk: 'skeleton', gargoyle: 'gargoyle', imp: 'imp', grimoire: 'grimoire' }[pre] + '-s', { sk: 128, gargoyle: 124, imp: 96, grimoire: 112 }[pre], 0, 46, 80]); assert.deepEqual(r.big, []);
  await a.context().browser().close();
  const b = await open(t, { foes: true, noArt: true });
  assert.ok(await b.evaluate(() => battleScene.mobs.getChildren().every(m => !m.texture.key.startsWith('foe-')))); await guard(b, 'pro-01');
  assert.equal(await b.evaluate(() => battleScene.boss.texture.key), 'enemy-gargoyle');
  for (const mv of ['strike', 'charge']) { await b.waitForFunction(() => battleScene.quest.act?.name === 'rest', null, { timeout: 20000 }); await b.evaluate(mv => { const q = battleScene.quest; q.pick = () => mv; q.begin(); }, mv); await b.waitForFunction(() => battleScene.quest.act?.stage === 'open', null, { timeout: 12000 }); }
});
