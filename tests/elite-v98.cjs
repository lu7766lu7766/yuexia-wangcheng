/* v98.4 菁英要像菁英、等級上限會跟著探索提高。使用者 2027-01-02：「精英怪一擊就死，也沒有特別精英啊」「卡 lv5，說多探索就開放，實際也沒有開」
   設 SHOTS=資料夾 會順便存截圖。 */
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.join(__dirname, '..');
async function open(t, mobs = false) {
  const browser = await chromium.launch({ channel: 'chrome' }); t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== 'http://localhost') return r.abort(); const f = path.join(ROOT, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1))); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await page.goto('http://localhost'); await page.waitForFunction(() => preloadState.done);
  await page.evaluate(async mobs => {
    TRIAL.on = false; AIR_JUMP.trial = false; await showSelect(); S.tutorialDone = true; FOES.off = false; pickJob('builder'); startGame();
    window.T = {
      step(n = 1) { for (let i = 0; i < n; i++) { battleScene.clearHitstop(); phaserGame.step(T.now += 1000 / 60, 1000 / 60); } },
      put(x, y = 470) { const s = battleScene; s.hero.setPosition(x, y); s.hero.setVelocity(0, 0); s.syncHeroBody(); s.quest.lastX = x; T.step(5); },
      go(dir, n, jump) { BattleInput.axisX = dir; if (jump) BattleInput.jump = BattleInput.jumpTap = true; T.step(n); BattleInput.axisX = 0; BattleInput.jump = false; T.step(40); return T.at(); },
      at: () => [Math.round(battleScene.hero.x), Math.round(battleScene.hero.body.bottom)],
      pools: () => battleScene.quest.things.filter(o => o.type === 'pool'),
      fill(full) { for (const p of T.pools()) p.set(full); T.step(140); } };
  }, mobs);
  await page.waitForFunction(() => battleScene?.quest?.key && battleScene.hero?.body?.blocked.down && !enteringExplore, null, { timeout: 30000 });
  return page;
}

async function arena(page, room = 'court') {
  await page.evaluate(k => { Castle.gateStatus = () => ({ open: true, reason: '' }); phaserGame.loop.wake(); Zones.enter(k, ''); }, room);
  await page.waitForFunction(k => battleScene?.quest?.key === k && battleScene.hero?.body?.blocked.down && !battleScene.quest.busy, room, { timeout: 60000 });
  await page.evaluate(() => {
    phaserGame.loop.sleep(); T.now = battleScene.time.now;
    T.clear = () => { const s = battleScene; s.clearElites(); for (const m of s.mobs.getChildren().slice()) { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); } };
    T.elite = (kind, gap = 200) => { T.clear(); const s = battleScene; s.hp = s.maxhp; s.invulnUntil = 0; s.spawnMobs([[s.hero.x + gap, kind, true]]); const m = s.mobs.getChildren().at(-1); m.setData({ untouchable: false }); return m; };
    T.hitWith = o => ({ hitSet: new Set(), ...o });
  });
}
const shot = async (page, name) => { if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); } };

test('每種菁英：再強的一下也打不死，大絕也不行；有自己的名字、大血條；倒下一定有獎勵', { timeout: 150000 }, async t => {
  const page = await open(t); await arena(page);
  const rows = await page.evaluate(() => Object.keys(ELITES).map(kind => {
    const s = battleScene; let m = T.elite(kind), n = 0; const max = m.getData('maxhp'), row = { kind, name: m.elite.name, max };
    while (!m.getData('dead') && n < 50) { s.damageMob(m, 9999, 1, true, 2, 0, undefined, T.hitWith({})); m.setData('untouchable', false); n++; }
    row.hits = n; m = T.elite(kind); s.damageMob(m, 9999, 1, true, 2, 0, undefined, T.hitWith({ spell: true })); s.damageMob(m, 9999, 1, true, 0, 0, undefined, T.hitWith({ spell: true })); row.ult = m.getData('hp') / max;
    T.step(3); row.bar = !!m.elite.bar?.active; row.label = m.elite.label.text; const scraps = S.loot.scraps, drops = s.drops.length, hearts = s.heartsGroup.getChildren().length;
    s.dropLoot(m.x, m.y, { kind, elite: true }); row.reward = S.loot.scraps > scraps || s.drops.length > drops; row.heart = s.heartsGroup.getChildren().length > hearts;
    return row;
  }));
  assert.ok(rows.length >= 19);
  for (const r of rows) {
    assert.ok(r.hits >= 5, JSON.stringify(r)); assert.ok(r.ult >= .45, JSON.stringify(r)); assert.ok(r.max >= 220, JSON.stringify(r));
    assert.ok(r.bar && r.reward && r.heart && r.label === r.name, JSON.stringify(r)); assert.ok(!/強壯的/.test(r.name), r.name);
  }
  assert.equal(new Set(rows.map(r => r.name)).size, rows.length, '名字不重複');
});

test('發怒：每種菁英掉到門檻都會震地，站著被打到、跳起來躲得過、重擊打得斷', { timeout: 200000 }, async t => {
  const page = await open(t); await arena(page);
  const rows = await page.evaluate(() => Object.keys(ELITES).map(kind => {
    const s = battleScene, row = { kind }, rage = () => { const m = T.elite(kind, 130); if (m.more) { m.more.hang = false; m.more.pit = false; } m.setData({ hp: Math.floor(m.getData('maxhp') * .45), appearUntil: 0, lastAtk: s.time.now + 1e6 }); if (m.elite.wait !== undefined) m.elite.wait = 1e6; s.warnStartAt = -1e9; return m; };
    const until = (f, n = 240) => { for (let i = 0; i < n; i++) { if (f()) return true; T.step(1); } return false; };
    const real = s.hurtHero; let hurt = 0; s.hurtHero = () => { hurt++; };
    try {
      let m = rage(); row.told = until(() => m.elite.act?.quake); row.rage = !!m.elite.rage; const x = m.x;
      until(() => { s.hero.x = m.x - 100; s.hero.setVelocity(0, 0); s.syncHeroBody(); return m.elite.act?.stage === 'rest'; }); row.stand = hurt;
      hurt = 0; m = rage(); until(() => m.elite.act?.quake); until(() => { s.hero.setPosition(m.x - 100, 300); s.syncHeroBody(); return m.elite.act?.stage === 'rest'; }); row.jump = hurt;
      hurt = 0; s.hero.setPosition(600, 430); s.syncHeroBody(); T.step(10); m = rage(); until(() => m.elite.act?.quake); s.damageMob(m, 1, 1, false, 2, 0, undefined, T.hitWith({})); row.cut = !m.elite.act;
    } finally { s.hurtHero = real; }
    return row;
  }));
  for (const r of rows) assert.deepEqual([r.told, r.rage, r.stand, r.jump], [true, true, 1, 0], JSON.stringify(r));
  assert.ok(rows.filter(r => r.cut).length >= rows.length - 2, JSON.stringify(rows.filter(r => !r.cut)));
  await page.evaluate(() => { const s = battleScene; s.hero.setPosition(600, 430); s.syncHeroBody(); T.step(20); const m = T.elite('skeleton', 170); window.m = m; T.step(6); });
  await shot(page, 'elite-calm');
  await page.evaluate(() => { m.setData('hp', m.getData('maxhp') * .45); for (let i = 0; i < 200 && !(m.elite.act?.quake && m.elite.act.age > 500); i++) { battleScene.warnStartAt = -1e9; T.step(1); } });
  await shot(page, 'elite-rage');
});

test('等級上限：解開機關就提高，說得出還差幾間；打贏守衛總共還是 +3；舊存檔不倒扣', { timeout: 120000 }, async t => {
  const page = await open(t); await arena(page);
  const r = await page.evaluate(() => {
    const s = battleScene, q = s.quest, w = zoneWorld('pro-01'), out = { steps: [] }; S.lit = []; w.solved = []; S.trialHeroLv = 0; S.hero.lv = 5; S.hero.xp = heroNeed(5) - 1;
    const flags = [...new Set(Object.keys(Castle.zone('pro-01').rooms).map(k => ZONES.rooms[k]?.solve).filter(Boolean))]; out.total = flags.length;
    out.first = [heroCapNow(), capHint()]; const need = +/解開 (\d+) 間/.exec(capHint())[1];
    flags.slice(0, need - 1).forEach(f => q.solve(f)); out.before = [heroCapNow(), S.hero.lv, capHint()];
    q.solve(flags[need - 1]); out.after = [heroCapNow(), S.hero.lv];
    flags.forEach(f => q.solve(f)); out.all = [heroCapNow(), capHint()];
    S.lit = ['pro-01']; out.lit = heroCapNow(); S.lit = ROOMS.map(r => r.id); out.end = heroCapNow(); S.lit = []; w.solved = []; S.hero.lv = 12; out.keep = heroCapNow(); return out;
  });
  assert.equal(r.first[0], 5); assert.match(r.first[1], /在「城門」再解開 \d+ 間機關/); assert.equal(r.before[0], 5); assert.match(r.before[2], /再解開 1 間/);
  assert.deepEqual(r.after, [6, 6], '提高的那一刻，存滿的經驗當場升級'); assert.equal(r.all[0], 7); assert.match(r.all[1], /打贏「城門」的守衛/);
  assert.equal(r.lit, 8); assert.equal(r.end, 20); assert.equal(r.keep, 12);
});
