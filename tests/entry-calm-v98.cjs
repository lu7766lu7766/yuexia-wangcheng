/* 出入口淨空（使用者 2027-01-01：「每個地圖出入口不要有怪」，js/foes/entry-calm.js）：
   固定怪與跑圖波次用資料表掃全城每一房×每一個出入口；固定怪與巡邏怪再逐一實際進房量；代表出入口站著不動 1.5 秒不受傷。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, go } = require('./helpers/v91.cjs');

/* 房間窄（寬 1580 以下）、或巡邏範圍小，怪退不到 420 的房（仍要 300 以上）。新房間不要往這裡加，先挪怪 */
const NARROW = 'engine3 map-2 reply-2 reply-3 reply-4 reply-5 stack-1 stack-field water1'.split(' ');
/* 出入口太密、整間沒有「離每一個口都 260」的位置：只保證走進來的這一邊夠遠 */
const CROWDED = 'ch1-ante court frames-1 giant-1 hall-1 sort-1 stack-1 trunk-east trunk-hall trunk-upper'.split(' ');

test('資料表：固定怪與一進房就叫出來的波次，離走進來的口 420（最少 300）；固定站位離任何口 260；怪幾乎沒少', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  const out = await page.evaluate(() => {
    const bad = [], short = new Set(), close = new Set();
    let total = 0, lost = 0;
    for (const [key, room] of Object.entries(ZONES.rooms)) {
      if (!Castle.roomDef(key) || room.arena) continue;
      const groups = [];
      if (room.mobs?.length) groups.push({ name: '固定', mobs: room.mobs });
      for (const thing of room.things || []) if (thing.type === 'run-course') thing.waves.forEach((wave, i) => groups.push({ name: '波次' + i, mobs: wave.mobs, wave }));
      const points = EntryCalm.points(key), ids = [...new Set(points.map(p => p.id))];
      const npcs = (room.things || []).filter(x => /npc|keeper|mason/.test(x.type)).map(x => x.x);
      for (const { name, mobs, wave } of groups) {
        const list = mobs.map((m, idx) => ({ m, idx }));
        total += list.length;
        let worst = 0;
        for (const id of ids) {
          const focus = EntryCalm.focus(points, { wave, at: id });
          const got = EntryCalm.plan(key, list, { wave, at: id, npcs });
          if (wave && !focus.length) { if (got !== list) bad.push([key, name, id, '房間中段的波次不該被挪']); continue; }
          worst = Math.max(worst, list.length - got.length);
          for (const e of list) if (e.m[2] && !got.some(g => g.idx === e.idx)) bad.push([key, name, id, '菁英不見了']);
          for (const g of got) {
            const was = list.find(e => e.idx === g.idx);
            if (!was || was.m[1] !== g.m[1] || was.m[2] !== g.m[2]) bad.push([key, name, id, '重生編號或怪種變了', g.idx]);
            const x = g.m[0], { near, other } = EntryCalm.reach(points, focus, x, EntryCalm.level(room, g.m));
            if (near < ENTRY_CALM.min) bad.push([key, name, id, '貼著入口', x, near]);
            else if (near < ENTRY_CALM.near) short.add(key);
            if (!wave && other < ENTRY_CALM.home) close.add(key);
            const pit = EntryCalm.pits(key).find(p => x > p.from && x < p.to);
            if (pit && !EntryCalm.flies(g.m[1]) && g.m[1] !== 'merman' && x !== was.m[0]) bad.push([key, name, id, '挪進坑裡', x]);
          }
        }
        lost += worst;
      }
    }
    return { bad, total, lost, short: [...short].sort(), close: [...close].sort() };
  });
  console.log(`固定怪＋波次 ${out.total} 隻，最壞的入口少 ${out.lost} 隻；退不到 420：${out.short.join(' ')}；出入口太密：${out.close.join(' ')}`);
  assert.deepEqual(out.bad, []);
  assert.ok(out.lost <= out.total * .03, '少太多 ' + out.lost + '/' + out.total);
  assert.deepEqual(out.short.filter(k => !NARROW.includes(k)), [], '退不到 420 的房多了');
  assert.deepEqual(out.close.filter(k => !CROWDED.includes(k)), [], '固定站位貼著出入口的房多了');
});

/* 房裡現在站著的怪，離走進來的落點多遠（只算同一層） */
const near = page => page.evaluate(() => {
  const s = battleScene, q = s.quest, [ex, ey] = q.entry;
  return s.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead') && !m.getData('practice'))
    .map(m => ({ x: Math.round(m.getData('home')), kind: m.getData('kind'), d: Math.abs(m.getData('home') - ex), level: Math.abs((m.getData('fly') ? m.y : m.body.bottom) - ey) }))
    .filter(m => m.level <= ENTRY_CALM.level).map(m => ({ ...m, entry: Math.round(ex) }));
});

test('實際進房：固定怪與巡邏怪，從每一個出入口進來都離落點 300 以上', { timeout: 600000 }, async t => {
  const page = await open(t, 'builder');
  const jobs = await page.evaluate(() => Object.entries(ZONES.rooms)
    .filter(([key, r]) => Castle.roomDef(key) && !r.arena && (r.mobs?.length || r.afterMobs))
    .map(([key, r]) => ({ key, flag: r.afterMobs ? r.solve || '' : '', ids: [...new Set(EntryCalm.points(key).map(p => p.id))] })));
  const bad = [], short = new Set();
  let visits = 0;
  for (const { key, flag, ids } of jobs) {
    await page.evaluate(([key, flag]) => { const w = zoneWorld(Castle.zoneOf(key)); if (flag && !w.solved.includes(flag)) w.solved.push(flag); }, [key, flag]);
    for (const id of ids) {
      await page.evaluate(() => { Castle.clearMobRespawn?.(); battleScene.invulnUntil = 1e12; });
      await go(page, key, id);
      visits++;
      for (const m of await near(page)) {
        if (m.d < 300) bad.push([key, id, m]);
        else if (m.d < 420) short.add(key);
      }
    }
  }
  console.log(`進房 ${visits} 次；退不到 420：${[...short].sort().join(' ')}`);
  assert.deepEqual(bad, []);
  assert.deepEqual([...short].filter(k => !NARROW.includes(k)), [], '退不到 420 的房多了');
});

/* 代表出入口：[房, 入口, 要先記的旗標, 說明] */
const SAMPLES = [
  ['trunk-hall', 'restDoor', '', '歇腳間上來（起因）'], ['trunk-hall', 'to-hall1', '', '信使大廳跳上來'], ['trunk-hall', 'from-west', '', '左緣走進'],
  ['trunk-hall', 'to-east', '', '右緣走進'], ['trunk-hall', 'lamp', '', '讀檔／重生'],
  ['trunk-east', 'from-hall', '', '大廳走進東翼'], ['trunk-east', 'to-upper', '', '上層掉下來'], ['trunk-east', 'to-trial', '', '試煉場跳上來'],
  ['court', 'rest', '', '中庭樞紐'], ['water1', 'to-court', 'water1', '窄房、巡邏怪'], ['hall-1', 'to-guard', '', '守衛房走回來'],
  ['sort-r3', 'to-sort6', '', '跑圖房波次'], ['rampart', 'to-wall-west', '', '探索場地'], ['stack-field', 'lamp', '', '直向探索場地'],
];

test('代表出入口：站著不動 1.5 秒，一滴血都不掉', { timeout: 200000 }, async t => {
  const page = await open(t, 'builder'), rows = [];
  for (const [key, id, flag, why] of SAMPLES) {
    await page.evaluate(([key, flag]) => { const w = zoneWorld(Castle.zoneOf(key)); if (flag && !w.solved.includes(flag)) w.solved.push(flag); Castle.clearMobRespawn?.(); }, [key, flag]);
    await go(page, key, id);
    const from = await page.evaluate(() => { const s = battleScene; s.invulnUntil = 0; s.maxhp = heroMaxHp(s.gear); s.hp = s.maxhp; return s.time.now; });
    await page.waitForFunction(from => battleScene.time.now >= from + 1500, from, { timeout: 30000 });
    const got = await page.evaluate(() => ({ lost: battleScene.maxhp - battleScene.hp, mobs: battleScene.mobs.getChildren().filter(m => m.body?.enable && !m.getData('dead')).length }));
    rows.push({ key, id, why, ...got });
  }
  console.log(rows.map(r => `${r.why} ${r.key}/${r.id} 怪 ${r.mobs} 掉血 ${r.lost}`).join('／'));
  assert.deepEqual(rows.filter(r => r.lost), []);
});

test('開場保護：剛進房的怪站著不起手；被主角打到的那一隻立刻解除', { timeout: 120000 }, async t => {
  const page = await open(t, 'builder');
  await go(page, 'trunk-hall');
  const out = await page.evaluate(() => {
    const s = battleScene;
    s.invulnUntil = 0; s.maxhp = heroMaxHp(s.gear); s.hp = s.maxhp;
    v91.freeze(); v91.put(1430); /* 大廳右段是整片平地 */
    s.quest.calmUntil = s.time.now + ENTRY_CALM.ms;
    /* 兩隻貼身的怪：保護期間不會打人、也不會追 */
    s.quest.spawnRoomMobs([{ m: [1500, 'skeleton'], idx: 900 }, { m: [1360, 'skeleton'], idx: 901 }], false, false);
    const mobs = s.mobs.getChildren().filter(m => m.getData('spawnIdx') >= 900), at = mobs.map(m => m.x);
    for (let i = 0; i < 75; i++) { v91.tick(); v91.put(1430); }
    const moved = mobs.map((m, i) => Math.round(Math.abs(m.x - at[i]))), lost = s.maxhp - s.hp;
    s.damageMob(mobs[0], 1, 1, false, 0);
    const released = [mobs[0].getData('calmUntil'), !!mobs[1].getData('calmUntil')];
    for (let i = 0; i < 240; i++) { v91.tick(); v91.put(1430); }
    const after = s.maxhp - s.hp;
    v91.wake();
    return { count: mobs.length, moved, lost, released, after };
  });
  assert.equal(out.count, 2);
  assert.equal(out.lost, 0, JSON.stringify(out));
  assert.ok(out.moved.every(d => d < 12), '保護期間在追人 ' + JSON.stringify(out));
  assert.deepEqual(out.released, [0, true]);
  assert.ok(out.after > 0, '保護過了怪要照常打人 ' + JSON.stringify(out));
});
