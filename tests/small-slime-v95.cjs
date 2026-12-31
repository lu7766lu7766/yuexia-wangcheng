/* v95 分裂後的小墨水怪很矮：三職業三段普攻，在打得到大墨水怪的距離都要打得到牠（以前盜賊第二斬、法師貼身會從頭上揮過去） */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');

test('小墨水怪：每一段普攻打得到大隻的距離，也打得到小隻', { timeout: 180000 }, async t => {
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
      ZONES.rooms.court = { name: '試打場', width: 1170, bg: 'z-bg-square', safe: true, gaps: [], platforms: [], things: [], foes: ['inkslime'] };
      phaserGame.scene.start('Explore', Zones.data('court', '', { startX: 500 }));
    });
    await page.waitForFunction(() => battleScene?.quest?.key === 'court' && battleScene.hero.body.blocked.down && !enteringExplore, null, { timeout: 30000 });
    const rows = await page.evaluate(() => {
      phaserGame.loop.sleep(); const s = battleScene; let now = s.time.now;
      const step = () => { now = Math.max(now, s.time.now) + 1000 / 60; phaserGame.headlessStep(now, 1000 / 60); if (s.physics.world.isPaused) s.clearHitstop(); };
      const clear = () => { for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } s.mobs.clear(false, false); s.respawns = []; s.clearAttacks(); s.clearClassActions(); s.cast = s.quake = s.dash = null; resetBattleInput(); };
      const hitAt = (stage, dx, small) => {
        clear(); s.hero.body.reset(420, GROUND_Y); s.hero.setVelocity(0, 0); s.syncHeroBody(); for (let i = 0; i < 6; i++) step();
        s.spawnMobs([[s.hero.x + dx, 'inkslime', false, small ? { small: true } : undefined]]);
        const m = s.mobs.getChildren().at(-1); m.more.born = 0; m.setData('untouchable', false); m.setAlpha(1); m.setData('hp', 1e6); m.setData('maxHp', 1e6); m.setData('lockUntil', 1e15);
        s.hp = s.maxhp; s.invulnUntil = 1e15; s.hurtUntil = s.lockUntil = s.atkPoseUntil = s.comboRestUntil = s.lastAtk = 0; s.face = 1;
        for (let i = 0; i < 4; i++) step();
        const gx = m.x, hp = m.getData('hp');  s.startComboStage(stage, 1);
        for (let i = 0; i < 45; i++) { m.setVelocity(0, 0); if (m.getData('hp') === hp) m.x = gx; step(); if (m.getData('hp') < hp) return true; }
        return false;
      };
      const out = [];
      for (let stage = 0; stage < 3; stage++) for (let dx = 24; dx <= 184; dx += 20) out.push([stage + 1, dx, hitAt(stage, dx, false), hitAt(stage, dx, true)]);
      return out;
    });
    if (process.env.SHOW) for (const st of [1, 2, 3]) console.log(job, st, rows.filter(r => r[0] === st).map(r => `${r[1]}:${+r[2]}${+r[3]}`).join(' '));
    assert.deepEqual(errors, []);
    /* 小隻窄一半，最遠那一格容許差一點點 */
    const bad = rows.filter(([st, dx, big, small], i) => big && !small && rows[i + 1]?.[0] === st && rows[i + 1][2]);
    assert.ok(rows.filter(r => r[2]).length > 6, job + ' 大隻都打不到，測試沒擺對');
    assert.deepEqual(bad, [], job + ' 打得到大隻卻打不到小隻');
  });
});
