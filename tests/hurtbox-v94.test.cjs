/* v94 受擊箱（T-07）：胸口、頭部高度的飛行物打得到，頭頂上方 10px 以上打不到；地形用的碰撞箱不變；
   石台上下不隔著地板打到；原本靠跳躲的招三職業仍跳得過。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
const JOBS = ['builder', 'mechanic', 'appraiser'];

async function open(t, job = 'builder') {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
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
  await page.evaluate(async j => { TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; pickJob(j); startGame(); }, job);
  await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}
const inRoom = (page, key) => page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down, key, { timeout: 30000 });
const enter = async (page, id, first, key) => {
  await page.evaluate(i => startQuest(i), id); await inRoom(page, first);
  if (key) { await page.evaluate(k => Zones.enter(k, ''), key); await inRoom(page, key); }
};
/* 場景內用：停下自走的時鐘，一格一格推 */
const manual = page => page.evaluate(() => {
  const s = battleScene; phaserGame.loop.sleep(); s.fxHitstop = () => {}; s.fxReduced = true;
  let now = s.time.now;
  window.step = (n = 1) => { for (let i = 0; i < n; i++) { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.headlessStep(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); } };
  window.reset = (x, y = GROUND_Y) => { s.invulnUntil = 0; s.hurtUntil = 0; s.lockUntil = 0; s.hp = s.maxhp; s.dead = false; s.hero.body.reset(x, y); s.syncHeroBody(); step(8); };
});

test('受擊箱照畫面上的人：人形 46×122 腳底對齊，蹲、擋跟著矮，各型態比例合理；地形碰撞箱一個數字都沒變', { timeout: 90000 }, async t => {
  const page = await open(t);
  await enter(page, 'pro-02', 'hall-1', 'hall-2'); await manual(page);
  const r = await page.evaluate(() => {
    const s = battleScene, out = { forms: {} };
    reset(700);
    const size = () => { const h = s.heroHurtBox(), b = s.hero.body; return { w: h.width, h: Math.round(h.height), feet: Math.abs(h.bottom - b.bottom) < .01, center: Math.abs(h.x - b.center.x) < .01, body: [b.width, b.height] }; };
    out.stand = size();
    const dash = s.dash; s.dash = { hold: 'guard' }; out.guard = size(); s.dash = dash;
    const key = s.heroVisual.texture.key, frame = s.heroVisual.frame.name;
    s.setHeroFrame(s.heroJumpSheet, s.jumpTilts ? HERO_JUMP_ART.crouch : 0); out.crouch = size(); s.setHeroFrame(key, frame);
    for (const form of ['狼', '蝙蝠', '霧']) {
      s.form = form; s.applyFormBody?.(form);
      const b = s.hero.body, h = s.heroHurtBox();
      out.forms[form] = { w: h.width, h: Math.round(h.height), body: FORM_BODY[form] };
    }
    s.form = '人'; s.applyFormBody?.('人');
    out.man = FORM_BODY['人'];
    return out;
  });
  assert.deepEqual(r.stand, { w: 46, h: 122, feet: true, center: true, body: [42, 74] });
  assert.equal(r.guard.h, 114); assert.equal(r.crouch.h, 92);
  assert.deepEqual([r.forms['狼'].w, r.forms['狼'].h, r.forms['蝙蝠'].w, r.forms['蝙蝠'].h, r.forms['霧'].w, r.forms['霧'].h], [84, 54, 46, 44, 50, 80]);
});

test('胸口、頭部高度飛來的咒彈打得到；離頭頂 10px 以上飛過打不到；石台上下互不打到', { timeout: 120000 }, async t => {
  const page = await open(t);
  await enter(page, 'pro-02', 'hall-1', 'hall-2'); await manual(page);
  /* 一顆從右邊水平飛來的菁英咒彈（判定 30×24），高度＝彈心離腳底多高；回傳扣掉的血 */
  await page.evaluate(() => {
    window.fire = (x, height, feet = GROUND_Y) => {
      const s = battleScene; reset(x, feet);
      const l = s.makeBolt(x + 130, feet - height, false, -1); l.isBossLetter = true; l.eliteBolt = true; l.dmg = 9;
      s.physics.add.existing(l); s.letters.add(l); l.body.setAllowGravity(false); s.boltBody(l, 30, 24); l.body.setVelocity(-420, 0);
      const hp = s.hp; step(36); if (l.active) s.destroyLetter(l); return hp - s.hp;
    };
  });
  const r = await page.evaluate(() => ({ shin: fire(700, 30), chest: fire(700, 90), head: fire(700, 118), graze: fire(700, 130), over: fire(700, 122 + 10 + 12), high: fire(700, 180) }));
  assert.deepEqual([r.shin > 0, r.chest > 0, r.head > 0, r.graze > 0], [true, true, true, true], JSON.stringify(r));
  assert.deepEqual([r.over, r.high], [0, 0], JSON.stringify(r));
  /* 中央前庭的石台（踏面 GROUND_Y-125）：站台下，台面上飛過的打不到；站台上，台下飛過的打不到 */
  await page.evaluate(() => { phaserGame.loop.wake(); Zones.enter('court', ''); });
  await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.mobs, null, { timeout: 30000 });
  await manual(page);
  await page.evaluate(() => { const s = battleScene; for (const m of s.mobs.getChildren().slice()) m.destroy(); s.mobs.clear(false, false); });
  const p = await page.evaluate(() => {
    reset(1500);
    const top = battleScene.heroHurtBox().top;
    return { top, under: fire(1500, 134), chestUnder: fire(1500, 80), onTopLow: fire(1500, -60, GROUND_Y - 125), onTopHead: fire(1500, 100, GROUND_Y - 125) };
  });
  assert.ok(p.top >= 470 - 125 + 18 - .5, '受擊箱不穿過石台：' + p.top);
  assert.equal(p.under, 0, '台面上飛過');
  assert.ok(p.chestUnder > 0); assert.equal(p.onTopLow, 0, '台下飛過'); assert.ok(p.onTopHead > 0);
});

test('飛骨「先站著、再跳」：三職業高的站著不中、低的跳得過', { timeout: 200000 }, async t => {
  for (const job of JOBS) {
    const page = await open(t, job);
    await enter(page, 'pro-04', 'sort-1');
    await page.evaluate(() => { zoneWorld('pro-04').solved.push('sort-2', 'sort-3', 'sort-4', 'sort-5', 'sort-ambush', 'sort-7', 'sort-8'); save(true); Zones.enter('sort-9', 'back'); });
    await inRoom(page, 'sort-9');
    await manual(page);
    const r = await page.evaluate(() => {
      const s = battleScene, q = s.quest;
      q.startFight(); for (let i = 0; i < 200 && q.phase !== 'fight'; i++) step();
      const run = jumpAt => {
        q.waves = []; q.fx.clear(); const x = q.data.bossX - 265;
        reset(x); q.boss.setPosition(q.data.bossX, q.floorY);
        q.act = { name: 'boneThrow', stage: 'wind', t: 0, dir: -1, x };
        /* 只算這一輪兩根骨頭造成的傷害，分高低；兩根都飛過主角就停 */
        const hit = { high: 0, low: 0 }, hurt = s.hurtHero, seen = new Set();
        s.hurtHero = function (d, fx) { for (const w of q.waves) if (w.hit && !seen.has(w)) { seen.add(w); hit[w.kind]++; } };
        let jumped = false, low = null;
        for (let i = 0; i < 300; i++) {
          low ||= q.waves.find(w => w.kind === 'low');
          if (jumpAt !== null && !jumped && low && low.x - s.hero.x < jumpAt && s.hero.body.blocked.down) { BattleInput.jump = true; BattleInput.jumpTap = true; jumped = true; }
          step();
          if (low && low.x < s.hero.x - 80) break;
        }
        s.hurtHero = hurt; BattleInput.jump = false; step(60);
        return { ...hit, sent: !!low };
      };
      const stand = run(null), jumps = [70, 90, 110, 130, 150].map(run);
      return { stand, safe: jumps.filter(j => j.sent && !j.high && !j.low).length };
    });
    assert.equal(r.stand.high, 0, job + ' 站著不該被高的打到：' + JSON.stringify(r));
    assert.ok(r.stand.low > 0, job + ' 低的不跳要打得到');
    assert.ok(r.safe > 0, job + ' 要找得到跳得過的時機：' + JSON.stringify(r));
    await page.context().browser().close();
  }
});
