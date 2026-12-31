const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { open, room, go } = require('./helpers/v91.cjs');

const routes = [
  { entry: 'bridge', at: 'back', first: 'bridge', npc: 232, wave: ['water1', 'engine1'], finishAt: [300, 840] },
  { entry: 'hall-1', at: 'to-trunk', first: 'hall-2', npc: 600, wave: ['hall-3', 'hall-5'], finishAt: [800, 1060] },
  { entry: 'map-1', at: 'to-trunk', first: 'map-2', fight: 'map-2', wave: ['map-2', 'map-4'], finishAt: [335, 470] },
  { entry: 'sort-1', at: 'to-trunk', first: 'sort-2', npc: 600, wave: ['sort-3', 'sort-5'], finishAt: [360, 1250] },
  { entry: 'reply-1', at: 'to-trunk', first: 'reply-2', npc: 620, wave: ['reply-3', 'reply-5'], finishAt: [940, 1380] },
  { entry: 'stack-1', at: 'to-fork', first: 'stack-2', npc: 1010, wave: ['stack-2', 'stack-4'], finishAt: [450, 180] },
  { entry: 'frames-1', at: 'to-fork', first: 'frames-2', npc: 560, wave: ['frames-3', 'frames-4'], finishAt: [1345, 1240] },
  { entry: 'giant-1', at: 'to-fork', first: 'giant-2', npc: 520, wave: ['giant-3', 'giant-5'], finishAt: [1130, 1230] },
];

async function next(page, key) {
  await page.evaluate(key => {
    const q = battleScene.quest, op = Castle.openings(q.key).find(o => o.to === key);
    if (!op || q.blockReason(op)) throw Error(`${q.key} → ${key} ${op && q.blockReason(op)}`);
    q.takeOpening(op);
  }, key);
  await room(page, key);
}
/* v94 怪數由 encounters.js 的表決定：照房間資料算（等主角走開才出來的另計） */
const roomCount = page => page.evaluate(() => battleScene.quest.data.mobs.length - (battleScene.quest.pendingEntryMobs?.length || 0));
async function fight(page, expected, t) {
  const out = await page.evaluate(() => {
    const s = battleScene, q = s.quest;
    const live = () => s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead'));
    const initial = live().map(m => [m.getData('spawnIdx'), m.getData('kind'), m.getData('hp')]);
    const weapon = s.arm.g.id;
    const start = s.time.now;
    let firstAttack = 0;
    let attempts = 0;
    v91.freeze();
    for (let i = 0; i < 2400 && live().length && !s.dead; i++) {
      if (i % 6 === 0) {
        const h = s.hero, near = live().sort((a, b) => Math.abs(h.x - a.x) - Math.abs(h.x - b.x))[0];
        const dx = near.x - h.x, face = Math.sign(dx) || 1, gap = Math.abs(dx), casting = s.cfg.jobKey === 'appraiser';
        const range = casting ? 335 : 115;
        BattleInput.axisX = gap > range ? face : gap < 40 && !casting ? -face : 0;
        if (gap <= range + 5) {
          firstAttack ||= s.time.now;
          if (!casting && near.getData('fly') && near.body.center.y < h.body.center.y - 38 &&
              i % 90 === 0 && h.body.blocked.down) BattleInput.jumpTap = true;
          if (i % 12 === 0) { s.attack(face); attempts++; }
          if (s.time.now - firstAttack > 5000 && s.mana >= s.spellCost() && i % 30 === 0 &&
              s.time.now >= s.atkPoseUntil) s.startMagic(face);
        }
      }
      v91.tick();
    }
    BattleInput.axisX = 0;
    const textureMB = Object.values(s.textures.list).reduce((sum, t) =>
      sum + t.source.reduce((n, img) => n + img.width * img.height * 4 / 1048576, 0), 0);
    const result = { room: q.key, startX: q.entry[0], initial, attempts, weapon, job: s.cfg.jobKey, textureMB,
      seconds: ((s.time.now - (firstAttack || start)) / 1000).toFixed(1), remaining: live().map(m => [m.x, m.y, m.getData('hp')]),
      end: [s.hero.x, s.hero.y], hp: s.hp, dead: s.dead, sameRoom: s.quest === q, form: s.form, air: s.airJumped };
    v91.wake();
    return result;
  });
  t.diagnostic(`${out.job} ${out.room} ${out.seconds} 秒（${out.initial.map(m => m[1]).join('、')}，剩 ${out.hp} 生命，貼圖 ${out.textureMB.toFixed(1)} MB）`);
  assert.equal(out.initial.length, expected, JSON.stringify(out));
  assert.equal(out.weapon, `w-${out.job}-0`);
  assert.ok(out.textureMB <= 210, `${out.room} 貼圖 ${out.textureMB.toFixed(1)} MB`);
  assert.deepEqual([out.sameRoom, out.form, out.air, out.dead, out.remaining.length],
    [true, '人', false, false, 0], JSON.stringify(out));
}

for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`八區首戰 ${job}，沿入口動線用初始武器`, { timeout: 180000 }, async t => {
    const page = await open(t, job);
    for (const route of routes) {
      await go(page, route.entry, route.at);
      if (route.fight) await next(page, route.fight);
      const data = await page.evaluate(({ npc, fight, first }) => {
        const s = battleScene, q = s.quest, defs = q.data.mobs;
        const early = s.mobs.getChildren().map(m => {
          const x = m.getData('home'), [lo, hi] = q.groundSpan(x);
          return Math.abs(x - q.entry[0]) >= 300 && (npc == null || Math.abs(x - npc) >= 380) &&
            x > lo + 40 && x < hi - 40 && !!m.texture.key.startsWith('foe-');
        });
        const openings = Castle.openings(q.key);
        return { early, types: defs.map(m => m[1]), phase: q.phase,
          next: openings.some(o => o.to === first), same: q.key === first, fight };
      }, route);
      assert.ok(data.early.length >= 1 && data.early.every(Boolean), `${route.entry} ${JSON.stringify(data)}`);
      assert.ok(data.same || data.next, route.entry);
      if (data.same) assert.equal(data.phase, 'puzzle');
      await fight(page, await roomCount(page), t);
      if (!data.same) await next(page, route.first);
    }
  });

  test(`解謎後的十六場 ${job}，平地現身且用初始武器清完`, { timeout: 180000 }, async t => {
    const page = await open(t, job);
    for (const route of routes) for (const [index, key] of route.wave.entries()) {
      await go(page, key);
      if (key === 'map-2') await fight(page, await roomCount(page), t);
      const wave = await page.evaluate(() => battleScene.quest.data.afterMobs.mobs.length);
      const spawn = await page.evaluate(x => {
        const s = battleScene, q = s.quest;
        v91.freeze(); v91.put(x); v91.step(4);
        const firstId = q.data.mobs?.length || 0;
        const occupants = () => s.mobs.getChildren().filter(m => m.body?.enable && m.getData('spawnIdx') >= firstId);
        const before = occupants().length;
        /* 這裡單獨量解謎完成事件的效果，各機關的實際解法由既有的分區回歸走完。 */
        if (q.key === 'water1') q.use(q.thing('valve')); // 水退了，鐵閘才會真的升起
        else q.solve(q.data.solve);
        /* 第 1 章解開後會自動放大石板並暫停遊戲：玩家關掉石板，怪物才現身 */
        const board = document.querySelector('#ch1BoardModal:not(.hidden)');
        if (board) Ch1BoardView.closeModal();
        for (let i = 0; i < 150 && !occupants().length; i++) v91.tick();
        const at = occupants().map(m => {
          const x = m.getData('home'), [lo, hi] = q.groundSpan(x);
          return { x, safe: x >= lo + 48 && x <= hi - 48 && hi - lo >= 450,
            dx: Math.abs(x - s.hero.x), entry: Math.abs(x - q.entry[0]), appear: m.getData('appearUntil') - s.time.now };
        });
        const result = { before, at, entry: q.entry, hero: s.hero.x, locked: q.locked, timer: q.afterMobsAt };
        v91.wake();
        return result;
      }, route.finishAt[index]);
      assert.equal(spawn.before, 0, key);
      assert.equal(spawn.at.length, wave, `${key} ${JSON.stringify(spawn)}`);
      assert.ok(spawn.at.every(m => m.safe && m.dx >= 280 && m.entry >= 160 && m.appear >= 483 && m.appear <= 501),
        `${key} ${JSON.stringify(spawn)}`);
      await fight(page, wave, t);
    }
  });
}

test('八區都有兩個解謎後遭遇，沿主線至伏擊前不連過三個純解謎房', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  for (const route of routes) {
    const pacing = await page.evaluate(route => {
      const city = route.entry === 'bridge';
      const count = city ? ['bridge', 'court', ...route.wave] : Array.from({ length: 6 }, (_, i) => route.entry.replace(/1$/, String(i + 1)));
      let quiet = 0, longest = 0;
      for (const key of count) {
        const d = ZONES.rooms[key];
        quiet = d.mobs?.length || d.afterMobs || d.ambush ? 0 : quiet + (d.solve ? 1 : 0);
        longest = Math.max(longest, quiet);
      }
      return { longest, waves: route.wave.map(key => ZONES.rooms[key].afterMobs?.mobs.length) };
    }, route);
    assert.ok(pacing.longest <= 2, route.entry);
    assert.ok(pacing.waves.every(n => n === 2 || n === 3), route.entry + " " + pacing.waves);
  }
});

test('解完、演出結束、放置落地後才計時，半秒內無傷，出口照開，回走共用冷卻', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  await go(page, 'hall-3', 'to-hall2');
  const after = await page.evaluate(() => {
    const s = battleScene, q = s.quest, active = () => s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead'));
    v91.freeze(); v91.put(340); v91.step(4);
    const initial = active().length;
    const op = Castle.openings(q.key).find(o => o.to === 'hall-4');
    const blocked = !!q.blockReason(op);
    const item = { id: 'wave-item', sprite: s.add.image(340, GROUND_Y, '__WHITE').setDisplaySize(30, 30) };
    Carry.pick(q, item); q.cutscene(400, () => {});
    q.solve(q.data.solve); v91.step(44);
    const stillHolding = active().length;
    Carry.drop(q, { x: 340, y: GROUND_Y });
    v91.step(12);
    const landing = Carry.busy();
    v91.step(30);
    const tooSoon = active().length;
    for (let i = 0; i < 20 && !active().length; i++) v91.step();
    const spawned = active().map(m => {
      const x = m.getData('home'), span = q.groundSpan(x);
      return { idx: m.getData('spawnIdx'), x, span: span[1] - span[0], delta: m.getData('appearUntil') - s.time.now };
    });
    const startHp = s.hp;
    if (spawned.length) { const m = active()[0]; v91.put(m.x); v91.step(26); }
    const hp = s.hp;
    return { initial, blocked, stillHolding, landing, tooSoon, spawned, hp, startHp,
      passage: q.blockReason(op), ambush: q.ambushOn, heroX: 340 };
  });
  assert.deepEqual([after.initial, after.blocked, after.stillHolding, after.landing, after.tooSoon], [0, true, 0, false, 0]);
  assert.equal(after.spawned.length, 3, JSON.stringify(after));
  assert.ok(after.spawned.every(m => m.span >= 450 && Math.abs(m.x - after.heroX) >= 280 && m.delta >= 483 && m.delta <= 500));
  assert.equal(after.hp, after.startHp);
  assert.equal(after.passage, '');
  assert.equal(after.ambush, false);
  await page.evaluate(() => {
    const s = battleScene;
    for (const m of s.mobs.getChildren().slice()) if (!m.getData('dead')) s.damageMob(m, 1000, 1, false, 0);
    v91.wake();
  });
  await next(page, 'hall-4');
  await next(page, 'hall-3');
  assert.equal(await page.evaluate(() => battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).length), 0);
  assert.deepEqual(await page.evaluate(() => [0, 1, 2].map(i => Castle.canSpawnMob('hall-3', i))), [false, false, false]);
});

test('加寬前廳的回程落點與讀檔位置正確，近落點的怪等玩家走開', { timeout: 60000 }, async t => {
  const page = await open(t, 'builder');
  await go(page, 'hall-2', 'to-hall1');
  await next(page, 'hall-1');
  const entry = await page.evaluate(() => {
    const s = battleScene, q = s.quest;
    return { actual: q.entry[0], read: Zones.data(q.key, q.s.cfg.at).startX, width: s.worldW,
      mapped: Castle.roomDef(q.key).width, mobs: s.mobs.getChildren().map(m => m.getData('home')) };
  });
  assert.equal(entry.width, 1580);
  assert.equal(entry.mapped, entry.width);
  assert.equal(entry.actual, entry.width - 84);
  assert.equal(entry.read, entry.width - 120);
  assert.deepEqual(entry.mobs, [1140, 990]); /* 1295 那隻貼著落點，等主角走開 */
  await page.evaluate(() => v91.put(900));
  await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.getData('home') === 1295));
});

for (const mobile of [false, true]) {
  test(`截圖 ${mobile ? '844×390' : '1280×720'}`, { timeout: 120000, skip: !process.env.V91_SCREENSHOTS }, async t => {
    const page = await open(t, 'builder', mobile);
    const shot = async (key, x, label = key) => {
      await page.evaluate(([key, x]) => { v91.put(x); if (key === 'stack-1') battleScene.face = -1; }, [key, x]);
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(process.env.V91_SCREENSHOTS, `${mobile ? '844x390' : '1280x720'}-${label}.png`) });
    };
    for (const route of routes) {
      await go(page, route.entry, route.at);
      if (route.fight) await next(page, route.fight);
      const home = await page.evaluate(() => battleScene.quest.data.mobs[0][0]);
      await shot(route.fight || route.entry, route.entry === 'stack-1' ? home + 270 : Math.max(110, home - 150));
    }
    await go(page, 'trunk-hall', 'restDoor'); await shot('trunk-hall', 630);
    await go(page, 'court', 'toBridge'); await shot('court', 575);
    await shot('court', 1470, 'court-east');
    await go(page, 'bridge', 'back');
    await fight(page, await roomCount(page), t);
    await page.evaluate(() => { v91.put(900); battleScene.quest.solve('bridge'); });
    await page.waitForFunction(() => battleScene.quest.thing('deck').down);
    await page.evaluate(() => v91.put(1030));
    await page.waitForFunction(() => battleScene.mobs.getChildren().some(m => m.getData('spawnIdx') === 2));
    await shot('bridge', 1130, 'bridge-east');
    await go(page, 'hall-3', 'to-hall2');
    await page.evaluate(() => { v91.put(325); battleScene.quest.solve('hall-3'); });
    await page.waitForFunction(() => battleScene.mobs.getChildren().length === 3);
    await shot('hall-3', 395, 'hall-3-cleared');
  });
}
