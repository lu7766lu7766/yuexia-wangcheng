/* v95 T-56：小怪在預備、出手中被打到，要中斷、露出受傷的樣子、停一下再繼續；菁英照原規則；不會被一路連到不能還手 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('小怪出招中被打到會受傷', { timeout: 240000 }, async t => {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  for (const job of ['builder', 'mechanic', 'appraiser']) await t.test(job, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { if (typeof CASTLE !== 'undefined') CASTLE.on = false; }));
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url()); if (url.origin !== 'http://localhost') return route.abort();
      const file = path.join(ROOT, decodeURIComponent(url.pathname === '/' ? 'index.html' : url.pathname.slice(1)));
      return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
    });
    await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
    await page.evaluate(async job => { TRIAL.on = false; AIR_JUMP.trial = false; FOES.off = false; await showSelect(); S.tutorialDone = true; pickJob(job); startGame(); }, job);
    await page.waitForFunction(() => battleScene?.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
    await page.evaluate(() => {
      ZONES.rooms.court = { name: '試打場', width: 1500, bg: 'z-bg-square', safe: true, gaps: [], platforms: [], things: [], foes: ['skeleton', 'grimoire', 'gargoyle', 'imp', 'boneguard', 'rollbug', ...Object.keys(MORE_FOES)] };
      phaserGame.scene.start('Explore', Zones.data('court', '', { startX: 500 }));
    });
    await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.hero.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
    const out = await page.evaluate(() => {
      phaserGame.loop.sleep(); const s = battleScene; let now = s.time.now;
      const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; s.invulnUntil = 1e15; s.hp = s.maxhp; phaserGame.headlessStep(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); };
      const clear = () => { for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.mobs.clear(false, false); s.respawns = []; s.clearFoeShots?.(); s.clearAttacks(); s.clearClassActions(); resetBattleInput(); s.warnStartAt = -1e9; };
      const spawn = (kind, elite, gap = 150) => {
        clear(); s.hero.body.reset(700, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.face = 1; for (let i = 0; i < 6; i++) step();
        const opt = kind === 'spider' ? { top: 132 } : undefined;
        s.spawnMobs([[s.hero.x + gap, kind, elite, opt]]);
        const m = s.mobs.getChildren().at(-1); m.setData({ hp: 1e6, maxhp: 1e6, lastAtk: 0, appearUntil: 0 }); return m;
      };
      const stageOf = m => (m.more?.a || m.stoneAct || m.elite?.act)?.stage || (s.time.now < (m.getData('telegraphUntil') || 0) ? 'wind' : '');
      const until = (m, want, max = 700) => { for (let i = 0; i < max; i++) { if (stageOf(m) === want && !m.getData('untouchable')) return true; step(); } return false; };
      const hurtShown = m => m.more ? m.frame.name === 'p' + m.more.def.names.indexOf('hurt') : /hurt$/.test(m.anims.currentAnim?.key || '');
      const front = m => m.flipX ? -1 : 1;
      /* 從背後打，正面有盾的也打得進去 */
      const hit = m => s.damageMob(m, 1, front(m), false, 0, 150, s.cfg.jobKey === 'appraiser' ? undefined : 'wrench', { originX: m.x - front(m) * 40 });
      const kinds = ['skeleton', 'grimoire', 'gargoyle', 'imp', 'boneguard', 'rollbug', ...Object.keys(MORE_FOES)], rows = [];
      for (const kind of kinds) for (const stage of ['wind', 'go']) {
        const near = { skeleton: 60, grimoire: 60, gargoyle: 60, imp: 60, spider: 40, mimic: 90, portrait: 100, clockwork: 110, snakehead: 90 }[kind] || 150;
        const m = spawn(kind, false, near); if (!until(m, stage)) { if (stage === 'wind' || m.more || kind === 'boneguard') rows.push([kind, stage, '沒有出這一招']); continue; }
        if (kind === 'rollbug' && stage === 'go') continue; /* 滾動中本來就打不動 */
        const hp = m.getData('hp'), air = m.more?.arc ? m.y : null, x0 = m.x;
        for (let i = 0; i < 2; i++) step();
        if (stageOf(m) !== stage) { rows.push([kind, stage, '太快結束']); continue; }
        if (m.getData('untouchable')) continue;
        const y0 = m.y; hit(m);
        const r = { lost: hp - m.getData('hp'), stage: stageOf(m), hurt: hurtShown(m), jump: 0, still: 0 };
        let last = m.y, acted = -1;
        for (let i = 0; i < 60; i++) { step(); r.jump = Math.max(r.jump, Math.abs(m.y - last)); last = m.y; if (hurtShown(m)) r.still++; if (acted < 0 && stageOf(m)) acted = i; }
        r.acted = acted; if (!until(m, 'wind', 600)) r.never = true;
        r.ok = r.lost > 0 && !r.stage && r.hurt && r.still >= 10 && r.jump < 26 && !(acted >= 0 && acted < 11) && !r.never && m.y < GROUND_Y + 20;
        if (!r.ok) rows.push([kind, stage, JSON.stringify(r), Math.round(m.y)]);
      }
      /* 菁英：出招中照樣打不斷 */
      const elite = spawn('hound', true); const eWind = until(elite, 'wind'); hit(elite); const eliteStage = stageOf(elite);
      /* 一直打：最後還是有一招打得出來 */
      const locked = [];
      for (const kind of ['skeleton', 'hound', 'quill', 'boneguard']) {
        const m = spawn(kind, false, 90); let go = 0, t0 = s.time.now, first = null, last = '';
        for (let i = 0; i < 60 * 12 && first === null; i++) { step(); const gap = m.x - s.hero.x; if (i % 22 === 0 && Math.abs(gap) < 140) s.damageMob(m, 1, Math.sign(gap) || 1, false, 0, 150, 'wrench', { originX: s.hero.x }); /* 人站著一直揮，打得到就打 */ const st = stageOf(m); if (st === 'go' || kind === 'skeleton' && last === 'wind' && !st && m.flinch?.steel > s.time.now && m.anims.currentAnim.key.endsWith('attack')) first = s.time.now - t0; last = st; }
        locked.push([kind, first === null ? null : Math.round(first)]);
      }
      return { rows, eWind, eliteStage, locked };
    });
    if (process.env.SHOW) console.log(job, JSON.stringify(out, null, 1));
    assert.deepEqual(errors, []);
    assert.deepEqual(out.rows, [], job);
    assert.ok(out.eWind); assert.equal(out.eliteStage, 'wind', '菁英出招中不該被普攻打斷');
    assert.ok(out.locked.every(([, t]) => t !== null), '一直打牠就永遠不能還手：' + JSON.stringify(out.locked));
  });
});
