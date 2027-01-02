/* v94 遭遇：每區怪數、站位、伏擊兩波、連續純解謎房不超過兩間、三職業初始武器打一組怪的秒數與扣血。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, go } = require('./helpers/v91.cjs');
const battle = require('./helpers/encounter-bot.cjs');

/* 各區本來就有的怪種：多的怪只能從這裡挑，貼圖不多載 */
const KINDS = {
  'pro-01': 'skeleton imp gargoyle grimoire', trunk: 'skeleton imp gargoyle grimoire', 'pro-02': 'imp gargoyle',
  'pro-03': 'skeleton grimoire', 'pro-04': 'imp skeleton', 'pro-05': 'grimoire gargoyle',
  'ch1-stack': 'skeleton imp', 'ch1-frames': 'skeleton grimoire', 'ch1-giant': 'boneguard rollbug', ch1: 'skeleton imp',
};
const PROLOGUE = ['pro-01', 'trunk', 'pro-02', 'pro-03', 'pro-04', 'pro-05'];
/* 主線順序（守衛房之前） */
const ROUTES = {
  'pro-01': ['bridge', 'court', 'engine1', 'engine2', 'engine3', 'belfry1', 'belfry2', 'belfry3', 'tower1', 'tower2', 'tower3', 'water1', 'water2', 'water3'],
  ...Object.fromEntries([['pro-02', 'hall'], ['pro-03', 'map'], ['pro-04', 'sort'], ['pro-05', 'reply'], ['ch1-stack', 'stack'], ['ch1-frames', 'frames'], ['ch1-giant', 'giant']]
    .map(([zone, name]) => [zone, Array.from({ length: 8 }, (_, i) => name + '-' + (i + 1))])),
};

test('每一房的怪：種類照舊、第一輪序章 100～115 隻、第 1 章約加倍、密室一隻菁英、不連過三間純解謎', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  const rooms = await page.evaluate(() => Object.keys(ENCOUNTERS).map(key => {
    const r = ZONES.rooms[key], thing = (r.things || []).find(x => x.mobs);
    const fixed = r.mobs || [], after = r.afterMobs && !r.afterMobs.patrol ? r.afterMobs.mobs : [];
    const ambush = r.ambush?.mobs || thing?.mobs || [];
    return { key, zone: Castle.zoneOf(key), first: fixed.length + after.length + ambush.length + (r.wave2?.length || 0),
      kinds: [...fixed, ...after, ...ambush, ...(r.wave2 || []), ...(r.afterMobs?.patrol ? r.afterMobs.mobs : [])].map(m => m[1]),
      foes: r.foes, elite: fixed.filter(m => m[2]).length, fixed: fixed.length, waves: [ambush.length, r.wave2?.length || 0] };
  }));
  const count = {};
  for (const r of rooms) {
    count[r.zone] = (count[r.zone] || 0) + r.first;
    for (const kind of r.kinds) {
      assert.ok(KINDS[r.zone].split(' ').includes(kind), r.key + ' 多載了 ' + kind);
      assert.ok(r.foes.includes(kind), r.key + ' 沒先載圖 ' + kind);
    }
    if (/-10$/.test(r.key)) assert.deepEqual([r.fixed, r.elite], [1, 1], r.key + ' 密室由一隻菁英看守');
    if (r.waves[1]) assert.deepEqual(r.waves, [3, 2], r.key + ' 伏擊 3＋2');
  }
  const prologue = PROLOGUE.reduce((n, z) => n + count[z], 0), chapter = ['ch1-stack', 'ch1-frames', 'ch1-giant', 'ch1'].reduce((n, z) => n + count[z], 0);
  console.log('每區第一輪怪數', JSON.stringify(count), '序章', prologue, '第 1 章', chapter);
  assert.ok(prologue >= 100 && prologue <= 115, '序章 ' + prologue);
  assert.ok(chapter >= 50, '第 1 章 ' + chapter);
  const by = Object.fromEntries(rooms.map(r => [r.key, r]));
  for (const [zone, keys] of Object.entries(ROUTES)) {
    let quiet = 0;
    for (const key of keys) {
      const solve = await page.evaluate(key => ZONES.rooms[key].solve || ZONES.rooms[key].ambush?.flag || '', key);
      quiet = by[key]?.first ? 0 : quiet + (solve ? 1 : 0);
      assert.ok(quiet <= 2, zone + ' 在 ' + key + ' 連過 ' + quiet + ' 間純解謎');
    }
  }
});

test('站位：進房的怪在平地、離入口 300 以上、離 NPC 380 以上；沒解開不加怪；解開再進來才有巡邏怪，不堵出口', { timeout: 300000 }, async t => {
  const page = await open(t, 'builder');
  const keys = await page.evaluate(() => Object.keys(ENCOUNTERS));
  const look = () => page.evaluate(() => {
    const s = battleScene, q = s.quest;
    const npcs = q.things.filter(x => /npc|keeper|mason/.test(x.type)).map(x => x.x);
    const exits = Castle.openings(q.key).filter(o => o.dir === 'left' || o.dir === 'right').map(o => o.dir === 'left' ? 0 : (q.data.width || 1170));
    return { entry: q.entry[0], mobs: s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead') && !m.getData('practice')).map(m => {
      const x = m.getData('home'), [lo, hi] = q.groundSpan(x);
      return { x, kind: m.getData('kind'), hp: m.getData('maxhp'), elite: !!m.elite, flat: x >= lo + 40 && x <= hi - 40,
        fromEntry: Math.abs(x - q.entry[0]), fromNpc: Math.min(9999, ...npcs.map(n => Math.abs(x - n))), fromExit: Math.min(9999, ...exits.map(e => Math.abs(x - e))) };
    }) };
  });
  const bad = [];
  /* 有機關自己叫伏擊的房：從主線走進來的那一側量 */
  const AT = { 'sort-6': 'to-5', 'map-6': 'to-map5', 'reply-6': 'to-reply5' };
  const check = (key, got) => { for (const m of got.mobs) if (!m.flat || m.fromEntry < 300 || m.fromNpc < 380) bad.push([key, '站位', Math.round(got.entry), m]); };
  for (const key of keys) {
    await page.evaluate(() => { for (const z of Object.values(Castle.zones)) { const w = zoneWorld(z.id); w.solved = []; } });
    await go(page, key, AT[key] || '');
    const first = await look();
    const data = await page.evaluate(key => { const r = ZONES.rooms[key], thing = (r.things || []).find(x => x.mobs); return { solve: r.solve || '', ambush: !!(r.ambush || thing),
      auto: !!r.ambush && !r.ambush.manual, fixed: (r.mobs || []).length, waves: (r.ambush?.mobs || thing?.mobs || []).length, patrol: r.afterMobs?.patrol ? r.afterMobs.mobs.length : 0 }; }, key);
    /* earlyFight 的房：入口旁那幾隻等主角走開才出來，只會少不會多。伏擊房另計第一波 */
    if (first.mobs.length > data.fixed + (data.ambush ? data.waves : 0)) bad.push([key, '沒解開就多了怪', first.mobs.length, data.fixed]);
    check(key, first);
    if (data.auto && data.solve) { /* 解開機關才撲出來的伏擊 */
      await page.evaluate(([key, flag]) => { zoneWorld(Castle.zoneOf(key)).solved.push(flag); }, [key, data.solve]);
      await go(page, key);
      const ambush = await look();
      if (ambush.mobs.length !== data.waves) bad.push([key, '第一波怪數', ambush.mobs.length, data.waves]);
      check(key, ambush);
    }
    if (!data.patrol) continue;
    await page.evaluate(([key, flag]) => { zoneWorld(Castle.zoneOf(key)).solved.push(flag); Castle.clearMobRespawn?.(); }, [key, data.solve]);
    await go(page, key);
    const again = await look();
    if (again.mobs.length !== data.patrol) bad.push([key, '巡邏怪數', again.mobs.length, data.patrol, Math.round(again.entry)]);
    for (const m of again.mobs) if (!m.flat || m.fromEntry < 300 || m.fromNpc < 380 || m.fromExit < 120) bad.push([key, '巡邏站位', Math.round(again.entry), m]);
  }
  assert.deepEqual(bad, []);
});

/* 伏擊：清第一波 */
const clearMobs = page => page.evaluate(() => { const s = battleScene; for (const m of s.mobs.getChildren().slice()) if (!m.getData('dead')) s.damageMob(m, 99999, 1, false, 0); });
const liveMobs = page => page.evaluate(() => battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).map(m =>
  ({ x: Math.round(m.x), hero: Math.round(Math.abs(m.x - battleScene.hero.x)), elite: !!m.elite, idx: m.getData('spawnIdx') })));

test('伏擊兩波：清完第一波出第二波（Lv 3 起一隻菁英），清完才解旗標；離開再回來、倒下都整場重來', { timeout: 200000 }, async t => {
  const page = await open(t, 'builder');
  const done = () => page.evaluate(() => zoneWorld('pro-01').solved.includes('engine2-fight'));
  const wave = n => page.waitForFunction(n => battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).length === n, n, { timeout: 15000 });
  await page.evaluate(() => { S.hero.lv = 5; zoneWorld('pro-01').solved.push('engine2'); }); /* 機關解開才撲出來 */
  await go(page, 'engine2');
  await wave(3);
  await clearMobs(page);
  await page.waitForFunction(() => /第二波/.test(document.getElementById('tutorialMsg').textContent) || battleScene.mobs.getChildren().filter(m => !m.getData('dead')).length === 2, null, { timeout: 8000 });
  await wave(2);
  let live = await liveMobs(page);
  assert.equal(live.filter(m => m.elite).length, 1, JSON.stringify(live));
  assert.ok(live.every(m => m.hero >= 200), '第二波出在主角臉上 ' + JSON.stringify(live));
  const doors = await page.evaluate(() => battleScene.quest.things.filter(t => t.type === 'door').map(t => t.x));
  assert.ok(live.every(m => doors.every(d => Math.abs(m.x - d) >= 200)), '第二波堵在門口 ' + JSON.stringify([live, doors]));
  assert.equal(await done(), false);
  assert.equal(await page.evaluate(() => Castle.canSpawnMob('engine2', 0)), true, '伏擊的怪不佔房裡固定怪的編號');
  /* 第二波沒打完就離開（老師傳回大廳、讀檔都走換房）：回來從第一波開始 */
  await go(page, 'trunk-hall');
  await go(page, 'engine2');
  await wave(3);
  assert.equal(await done(), false);
  /* 沒有歇腳點時在原地倒下再起：也從第一波開始 */
  await clearMobs(page);
  await wave(2);
  await page.evaluate(() => { Castle.world().rest = null; battleScene.quest.lost(); });
  await wave(3);
  live = await liveMobs(page);
  assert.equal(live.filter(m => m.elite).length, 0);
  await clearMobs(page);
  await wave(2);
  await clearMobs(page);
  await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('engine2-fight'), null, { timeout: 8000 });
});

test('第二波搬上石台（地圖編輯器）：在那座台上出生、走不出台子、打得到台上的人；沒寫高度的照舊在地面', { timeout: 100000 }, async t => {
  const page = await open(t, 'builder');
  const wave = n => page.waitForFunction(n => battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).length === n, n, { timeout: 15000 });
  const ledge = await page.evaluate(() => {
    S.hero.lv = 5; zoneWorld('pro-01').solved.push('engine2');
    const r = ZONES.rooms.engine2, p = [...(r.platforms || []), ...(r.steps || [])].find(p => p.top === 285), x = Math.round((p.x1 + p.x2) / 20) * 10, [imp, sk] = r.wave2;
    const skipped = MapEdits.apply(ZONES.rooms, { engine2: { base: MapEdits.fingerprint(r), edits: [{ op: 'move', kind: 'mob', at: { set: 'wave2', i: 1, x: sk[0], kind: sk[1] }, to: { x, kind: sk[1], elite: false, top: p.top } }] } });
    return { x1: p.x1, x2: p.x2, top: p.top, skipped, imp: imp[0] };
  });
  assert.deepEqual(ledge.skipped, []);
  await go(page, 'engine2'); await wave(3); await clearMobs(page); await wave(2);
  const look = () => page.evaluate(() => battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).map(m => ({ kind: m.getData('kind'), x: m.x, home: m.getData('home'), foot: m.body.bottom, shadow: m.getData('shadow').y, elite: !!m.elite, base: m.getData('baseY') })));
  const on = m => m.x >= ledge.x1 && m.x <= ledge.x2 && Math.abs(m.foot - ledge.top) < 5;
  const born = (await look()).find(m => m.kind === 'skeleton');
  assert.ok(on(born) && born.home >= ledge.x1 && born.home <= ledge.x2, '生在台上 ' + JSON.stringify([born, ledge]));
  assert.equal(born.shadow, ledge.top + 6); assert.equal(born.elite, true, '最後一隻照樣是菁英');
  /* 一格一格推：主角在台下引牠、再站上台，牠始終在台上；菁英揮砍只打得到台上的人 */
  const r = await page.evaluate(ledge => {
    const s = battleScene, q = s.quest, m = s.mobs.getChildren().find(m => !m.getData('dead') && m.getData('kind') === 'skeleton'), off = [], hits = { low: 0, high: 0 };
    for (const o of s.mobs.getChildren()) if (o !== m && !o.getData('dead')) s.damageMob(o, 99999, 1, false, 0);
    const mid = (ledge.x1 + ledge.x2) / 2, real = s.hurtHero; let part = 'low';
    s.hurtHero = () => { hits[part]++; };
    v91.freeze();
    for (const [name, x, y, n] of [['low', ledge.x2 + 120, GROUND_Y, 240], ['low', mid, GROUND_Y, 300], ['high', mid, ledge.top, 600]]) {
      part = name;
      for (let i = 0; i < n; i++) { v91.put(x, y); v91.tick(); if (m.x < ledge.x1 || m.x > ledge.x2 || Math.abs(m.body.bottom - ledge.top) > 5) off.push([name, i, Math.round(m.x), Math.round(m.body.bottom)]); }
    }
    /* 發怒後的震地、腳下光圈也在台上那一層：台上的人會中，底下的人不會 */
    const quake = (x, y) => { let hurt = 0; s.hurtHero = () => { hurt++; }; const e = m.elite; e.act = { quake: true, stage: 'wind', age: 0, dir: 1 }; for (let i = 0; i < 90 && e.act?.quake && e.act.stage === 'wind'; i++) { v91.put(x, y); v91.tick(); } e.act = null; return hurt; };
    const ring = Math.round(m.elite.ring.y), shake = [quake(mid, GROUND_Y), quake(mid, ledge.top)];
    s.hurtHero = real; v91.wake();
    return { off: off.slice(0, 4), hits, ring, shake };
  }, ledge);
  assert.equal(r.ring, ledge.top + 3, '光圈在腳下'); assert.ok(r.shake[0] === 0 && r.shake[1] > 0, '震地只打台上的人 ' + r.shake);
  assert.deepEqual(r.off, [], '不掉下去、不走出台子'); assert.equal(r.hits.low, 0, '台上的揮砍打不到底下的人'); assert.ok(r.hits.high > 0, '台上的人會被打到 ' + JSON.stringify(r.hits));
  await clearMobs(page);
  await page.waitForFunction(() => zoneWorld('pro-01').solved.includes('engine2-fight'), null, { timeout: 8000 });
  /* 沒有修改：第二波跟以前一樣都在地面，不走石台那一套 */
  await page.evaluate(() => { MapEdits.apply(ZONES.rooms, {}); const w = zoneWorld('pro-01'); w.solved = w.solved.filter(f => f !== 'engine2-fight'); });
  await go(page, 'trunk-hall'); await go(page, 'engine2'); await wave(3); await clearMobs(page); await wave(2);
  const plain = (await look()).find(m => m.kind === 'skeleton');
  assert.ok(Math.abs(plain.foot - 470) < 6, '站地面 ' + JSON.stringify(plain));
  assert.equal(await page.evaluate(() => battleScene.mobs.getChildren().some(m => m.getData('ledge'))), false);
});

test('最多兩隻同時預警，也不在同一瞬間起手', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  await go(page, 'trunk-hall');
  const out = await page.evaluate(async () => {
    const s = battleScene;
    s.mobs.getChildren().slice().forEach(m => { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); });
    v91.freeze(); v91.put(700); s.invulnUntil = 1e12;
    s.spawnMobs([[650, 'skeleton'], [700, 'skeleton'], [750, 'skeleton'], [720, 'imp'], [1000, 'grimoire']]);
    let most = 0, warns = 0, together = 0; const last = new Map();
    for (let i = 0; i < 900; i++) {
      v91.tick(); v91.put(700);
      const now = s.time.now, busy = s.mobs.getChildren().filter(m => now < m.getData('telegraphUntil'));
      most = Math.max(most, busy.length);
      let fresh = 0;
      for (const m of busy) if (last.get(m) !== m.getData('telegraphUntil')) { last.set(m, m.getData('telegraphUntil')); fresh++; warns++; }
      together = Math.max(together, fresh);
    }
    v91.wake();
    return { most, warns, together };
  });
  assert.ok(out.most <= 2 && out.together <= 1 && out.warns >= 8, JSON.stringify(out));
});

/* 各區一組三隻：[區, 房, 出怪前要先記的旗標, 從哪個口進]。
   大廳指定從城門側的左緣走進來：預設落點是守衛門口、正在這組怪中間，v98 起怪不准貼著落點（entry-calm.js），
   三隻只能擠到另一端，量到的就不是原本那組隊形了 */
const GROUPS = [['城門', 'engine1', 'engine1'], ['大廳', 'hall-1', '', 'to-square'], ['地圖室', 'map-4', 'map-4'], ['分揀室', 'sort-1'], ['回信室', 'reply-1'], ['疊石庭', 'stack-1'], ['畫廊', 'frames-1'], ['巨人廳', 'giant-1']];
const table = [];
for (const job of ['builder', 'mechanic', 'appraiser']) {
  test(`${job} 初始武器打各區一組：不會倒，6～12 秒上下、掉 10～25% 血上下`, { timeout: 400000 }, async t => {
    const page = await open(t, job);
    const rows = [];
    /* 每組量三次取平均：單次起伏有 ±0.4 秒、扣血差一下就是 12%，貼著門檻時會時過時不過 */
    for (let round = 0; round < 3; round++) for (const [zone, key, flag, at] of GROUPS) {
      await page.evaluate(([key, flag]) => {
        S.hero.lv = 1; S.hero.xp = 0;
        const w = zoneWorld(Castle.zoneOf(key)); if (flag && !w.solved.includes(flag)) w.solved.push(flag);
      }, [key, flag || '']);
      await go(page, 'trunk-hall');
      await go(page, key, at);
      await page.evaluate(() => { const s = battleScene; s.maxhp = heroMaxHp(s.gear); s.hp = s.maxhp; s.mana = 100; });
      /* 剛進房的怪先站著不動（entry-calm.js）：這條量的是打起來的平衡，等牠們會動了再開打 */
      await page.waitForFunction(() => battleScene.time.now >= (battleScene.quest.calmUntil || 0) && !battleScene.mobs.getChildren().some(m => battleScene.time.now < m.getData('appearUntil')), null, { timeout: 20000 });
      const out = await battle(page);
      rows.push({ zone, key, job, ...out });
    }
    for (const r of rows) console.log(`${r.job}\t${r.zone}\t${r.key}\t${r.count} 隻\t${r.seconds} 秒\t掉 ${r.lost}/${r.hp}（${r.pct}%）`);
    table.push(...rows);
    assert.deepEqual(rows.filter(r => r.dead || r.left), [], '有人倒下或打不完');
    const avg = k => rows.reduce((n, r) => n + r[k], 0) / rows.length;
    console.log(`${job} 平均 ${avg('seconds').toFixed(1)} 秒、掉 ${avg('pct').toFixed(0)}%`);
    /* 下限原本 4.8；v97 打中弱點 ×1.3 之後，盜賊實測 4.5～5.0、戰士 5.3～6.2 */
    assert.ok(avg('seconds') >= 4.3 && avg('seconds') <= 13, '平均秒數 ' + avg('seconds'));
    assert.ok((job === 'appraiser' || avg('pct') >= 8) && avg('pct') <= 28, '平均扣血 ' + avg('pct'));
    assert.ok(rows.every(r => r.seconds <= 18 && r.pct <= 50), JSON.stringify(rows.filter(r => r.seconds > 18 || r.pct > 50)));
  });
}

/* 鑑定師在上面那八場幾乎不掉血（2～4%）：那些怪都在同一側，遠程本來就佔便宜。會不會太安全，要看被前後夾住的時候 */
test('appraiser 被前後夾住：會痛但撐得過', { timeout: 120000 }, async t => {
  const page = await open(t, 'appraiser'), rows = [];
  for (const kinds of [['skeleton', 'skeleton', 'imp'], ['skeleton', 'grimoire', 'skeleton'], ['boneguard', 'rollbug', 'skeleton'], ['skeleton', 'gargoyle', 'imp'], ['imp', 'skeleton', 'skeleton'], ['gargoyle', 'skeleton', 'skeleton']]) {
    await go(page, 'trunk-hall');
    await page.evaluate(kinds => {
      const s = battleScene; S.hero.lv = 1; s.mobs.getChildren().slice().forEach(m => { for (const k of ['shadow', 'hpBg', 'hpFill', 'warnTxt']) m.getData(k)?.destroy(); m.destroy(); });
      s.maxhp = heroMaxHp(s.gear); s.hp = s.maxhp; s.mana = 100; const x = s.hero.x; s.spawnMobs(kinds.map((kind, i) => [x + [-420, 420, -520][i], kind]));
    }, kinds);
    await page.waitForFunction(() => !battleScene.mobs.getChildren().some(m => battleScene.time.now < m.getData('appearUntil')), null, { timeout: 20000 });
    rows.push({ kinds: kinds.join('+'), ...await battle(page) });
  }
  console.log(rows.map(r => `${r.kinds} ${r.seconds} 秒 ${r.pct}%`).join('／'));
  assert.deepEqual(rows.filter(r => r.dead || r.left), []);
  assert.ok(rows.filter(r => r.pct >= 100).length <= 1, '完全不閃躲也該撐得過五組'); /* 大廳裡不會真的倒下，所以看扣血有沒有滿 */
  const avg = rows.reduce((n, r) => n + r.pct, 0) / rows.length; assert.ok(avg >= 8 && avg <= 65, '平均扣血 ' + avg);
});
