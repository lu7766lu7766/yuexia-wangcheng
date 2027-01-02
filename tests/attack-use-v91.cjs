const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open, room, go, touch } = require('./helpers/v91.cjs');

for (const [job, mobile] of [['builder', false], ['mechanic', true], ['appraiser', false]]) {
  test(`攻擊互動 ${job} ${mobile ? '真觸控' : '真鍵盤'}`, { timeout: 90000 }, async t => {
    const page = await open(t, job, mobile);
    await go(page, 'ch1-lift');
    const step = (n = 1) => page.evaluate(n => v91.step(n), n);
    await page.evaluate(() => {
      const s = battleScene, q = s.quest;
      const item = { id: 'v91-item', sprite: s.add.image(600, 470, '__WHITE').setOrigin(.5, 1).setDisplaySize(24, 30) };
      const gem = { id: 'v91-target', x: 600, r: 70, base: GROUND_Y, mark: () => window.v91.kind,
        use: () => { window.v91.uses++; } };
      q.things.push(gem);
      Object.assign(v91, { uses: 0, drops: 0, kind: 'new', gem, item });
      v91.freeze(); v91.put(600); v91.step(6);
    });
    const pointer = mobile ? await touch(page, '#tAtk') : null;
    const down = () => pointer ? pointer.down() : page.keyboard.down('z');
    const up = () => pointer ? pointer.up() : page.keyboard.up('z');
    const attack = async () => { await down(); await up(); await step(); };
    const state = () => page.evaluate(() => ({ uses: v91.uses, seq: battleScene.atkSeq, mark: battleScene.heroMark.kind,
      held: !!Carry.holding(), drops: v91.drops, buffered: battleScene.atkBufferUntil, queued: battleScene.comboQueued }));

    assert.equal((await state()).mark, 'new');
    await down(); await step(75);
    if (!pointer) { await down(); await step(2); } // 瀏覽器送出 repeat
    await up();
    assert.equal((await state()).uses, 1);
    assert.equal((await state()).seq, 0);
    await page.evaluate(() => { v91.kind = 'seen'; v91.step(2); });
    await attack();
    const dark = await state();
    assert.deepEqual([dark.uses, dark.seq, dark.mark], [2, 0, 'seen']);
    await page.keyboard.down('ArrowUp'); await down(); await up(); await page.keyboard.up('ArrowUp'); await step();
    assert.equal((await state()).uses, 3, '同幀按上＋攻擊只觸發一次');
    await down(); await page.keyboard.press('ArrowUp'); await up(); await step();
    assert.equal((await state()).uses, 4, '倒序同幀按下也只觸發一次');

    /* 每項情形在全新的可互動站位測一次。一般攻擊原本也可能排隊或拒收，互動必須零次。 */
    for (const guard of ['shut', 'box', 'upOnly', 'enemy', 'letter', 'ambush', 'guard', 'boss', 'chase',
      'combo', 'recovery', 'ultimate', 'hurt', 'hold', 'lastSwing', 'lastKill', 'form', 'air', 'practice', 'buffer', 'newTarget']) {
      const out = await page.evaluate(guard => {
        const s = battleScene, q = s.quest, g = v91.gem, now = s.time.now;
        s.clearClassActions(); s.clearAttacks(); s.clearBoomerang();
        s.comboStage = -1; s.comboQueued = false; s.atkBufferUntil = s.atkPoseUntil = s.comboRestUntil = s.hurtUntil = 0;
        s.lastAtk = s.lastMobDownAt = -Infinity; s.invulnUntil = Infinity;
        s.tutorial = false; s.form = '人'; q.ambushOn = false; q.phase = 'explore'; q.puzzle = undefined;
        s.mode = 'quest';
        v91.kind = 'seen'; delete g.box; delete g.upOnly; delete g.chasing;
        s.mobs.clear(true, true); s.letters.clear(true, true);
        q.things = q.things.filter(t => t.id !== 'other-new-target');
        v91.put(600); v91.step(3);
        switch (guard) {
          case 'shut': v91.kind = 'shut'; v91.step(2); break;
          case 'box': g.box = { left: 620, right: 670, top: 370, bottom: 460 }; break;
          case 'upOnly': g.upOnly = true; break;
          case 'enemy': s.spawnMobs([[1015, 'skeleton']]); break;
          case 'letter': s.letters.create(1015, 370, '__WHITE').body.setAllowGravity(false); break;
          case 'ambush': q.ambushOn = true; s.spawnMobs([[1400, 'skeleton']]); break;
          case 'guard': q.phase = 'fight'; break;
          case 'boss': s.mode = 'boss'; break;
          case 'chase': g.chasing = () => true; break;
          case 'combo':
            s.comboStage = 0; s.comboStageEnd = now + 500; s.comboCancelAt = now + 280; s.comboGraceUntil = now + 700;
            s.atkPoseUntil = now + 500;
            break;
          case 'recovery': s.comboRestUntil = now + 500; break;
          case 'ultimate': s.mana = 100; s.magicReadyAt = 0; s.startMagic(1); break;
          case 'hurt': s.hurtUntil = now + 500; break;
          case 'hold': s.startDash(1, true); break;
          case 'lastSwing': s.atkSeq ||= 1; s.lastAtk = now - 700; break;
          case 'lastKill':
            s.spawnMobs([[720, 'skeleton']]);
            s.damageMob(s.mobs.getChildren()[0], 100, 1, false, 0);
            break;
          case 'form': s.form = '狼'; break;
          case 'air': v91.put(600, GROUND_Y - 42); s.hero.body.blocked.down = false; s.hero.body.touching.down = false; break;
          case 'practice': s.tutorial = true; s.tutStep = 0; break;
          case 'buffer': s.atkBufferUntil = now + 300; s.bufferedAttackFace = 1; break;
          case 'newTarget':
            q.things.unshift({ ...g, id: 'other-new-target', use: () => { v91.uses += 100; } });
            break;
        }
        return { uses: v91.uses, seq: s.atkSeq };
      }, guard);
      if (guard === 'buffer') await step();
      else await attack();
      const after = await state();
      assert.equal(after.uses, out.uses, guard);
      if (['shut', 'box', 'upOnly', 'enemy', 'letter', 'guard', 'chase', 'lastKill', 'form', 'air', 'practice', 'buffer', 'newTarget'].includes(guard))
        assert.ok(after.seq > out.seq, `原來的普攻仍有出手 ${guard}`);
    }
    await page.evaluate(() => {
      const s = battleScene, q = s.quest, g = v91.gem;
      s.clearClassActions(); s.clearAttacks();
      s.lastAtk = s.lastMobDownAt = -Infinity;
      s.atkPoseUntil = s.comboRestUntil = 0; s.comboStage = -1;
      q.things = q.things.filter(t => t.id !== 'other-new-target');
      g.use = () => { v91.uses++; Carry.pick(q, v91.item); };
      g.putHeld = () => Carry.drop(q, { x: 600, y: GROUND_Y }, () => v91.drops++);
      v91.put(600); v91.step(2);
    });
    await attack();
    assert.equal((await state()).held, true);
    await attack(); await step(15); await attack();
    assert.equal((await state()).held, true, '拿起後 0.4 秒內連按仍抱著');
    await step(28);
    await page.evaluate(() => { v91.gem.upOnly = true; });
    await attack();
    assert.equal((await state()).held, true, '只能按上的機關仍需按上');
    await page.evaluate(() => { delete v91.gem.upOnly; v91.savedPut = v91.gem.putHeld; delete v91.gem.putHeld; });
    await attack();
    assert.equal((await state()).held, true, '抱著時不觸發一般門和機關');
    await page.evaluate(() => { v91.gem.putHeld = v91.savedPut; });
    await attack(); await step(16);
    assert.deepEqual([(await state()).held, (await state()).drops], [false, 1]);
  });
}

/* 換房會整個重開場景：互動若放在 update 途中處理，新場景還沒長好就被讀，整個遊戲停住 */
for (const mobile of [false, true]) test(`按攻擊或按上走進門：換到新房後遊戲照常在動（${mobile ? '手機' : '桌機'}）`, { timeout: 90000 }, async t => {
  const page = await open(t, 'builder', mobile);
  const pointer = mobile ? await touch(page, '#tAtk') : null;
  for (const use of ['attack', 'up']) {
    await go(page, 'hall-9', 'back');
    /* 剛進房站在門邊：攻擊不會馬上被送回去；走開再回來就可以 */
    if (use === 'attack' && !mobile) {
      await page.evaluate(() => v91.put(battleScene.quest.data.exit)); await page.waitForTimeout(200);
      await page.keyboard.press('z', { delay: 60 }); await page.waitForTimeout(900);
      assert.equal(await page.evaluate(() => battleScene.quest.key), 'hall-9', '剛進門按攻擊不會被送回去');
    }
    await page.evaluate(() => v91.put(450)); await page.waitForFunction(() => battleScene.nearDoor?.id !== 'exit'); await page.waitForTimeout(900);
    await page.evaluate(() => v91.put(battleScene.quest.data.exit));
    await page.waitForFunction(() => battleScene.heroMark?.kind === 'seen' && battleScene.nearDoor?.id === 'exit');
    if (use === 'up') await page.keyboard.press('ArrowUp', { delay: 60 });
    else if (pointer) { await pointer.down(); await page.waitForTimeout(60); await pointer.up(); }
    else await page.keyboard.press('z', { delay: 60 });
    await room(page, 'hall-1');
    const from = await page.evaluate(() => battleScene.hero.x);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(500); await page.keyboard.up('ArrowLeft');
    assert.ok(await page.evaluate(() => battleScene.hero.x) < from - 40, use + '：進門後走得動');
  }
});

test('回信室追逐中：攻擊鍵照常揮武器，不會拉到機關；關掉追逐就能用', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  await go(page, 'reply-8');
  const stand = () => page.evaluate(() => {
    const s = battleScene, q = s.quest, lever = q.things.find(t => t.id && t.use && t.r > 0 && !t.upOnly && !t.box && q.puzzle.host.can(t.id));
    window.v91.lever = lever; v91.freeze(); s.invulnUntil = Infinity; v91.uses = 0;
    if (!lever.counted) { const use = lever.use; lever.counted = true; lever.use = () => { v91.uses++; return use(); }; }
    v91.put(lever.x, lever.base ?? GROUND_Y); v91.step(4);
    return { mark: s.heroMark.kind, seq: s.atkSeq };
  });
  const press = async () => { await page.keyboard.down('z'); await page.keyboard.up('z'); return page.evaluate(() => { v91.step(2); return { uses: v91.uses, seq: battleScene.atkSeq }; }); };
  await page.evaluate(() => battleScene.quest.replyState.toggleChase(true));
  const on = await stand(); assert.ok(['new', 'seen'].includes(on.mark), '頭上有驚嘆號');
  const swung = await press();
  assert.equal(swung.uses, 0, '追逐中不觸發'); assert.ok(swung.seq > on.seq, '照常揮武器');
  await page.evaluate(() => { battleScene.quest.replyState.toggleChase(false); v91.put(v91.lever.x + 130); v91.step(90); }); /* v93 進房就落在這根把手旁邊：先走開再回來，才不算「剛進房」 */
  await stand(); assert.equal((await press()).uses, 1, '關掉追逐就能用');
});

test('互動點與可敲的機關相鄰：站在誰旁邊就動誰，背對互動點時敲面前的機關；倒下送回門口也重新保護', { timeout: 90000 }, async t => {
  const page = await open(t, 'builder');
  const aim = (x, face, base) => page.evaluate(([x, face, base]) => {
    const s = battleScene; v91.put(x, base ?? GROUND_Y); s.face = face; v91.step(3); s.face = face;
    return s.attackUseTarget()?.id ?? null;
  }, [x, face, base]);
  const enter = async key => {
    await go(page, key);
    await page.evaluate(() => { v91.freeze(); battleScene.mobs.clear(true, true); battleScene.invulnUntil = Infinity; v91.put(600); v91.step(60); });
  };
  await enter('water3');
  assert.deepEqual([await aim(165, 1), await aim(165, -1)], ['lamp', 'lamp'], '提燈左右都點得到');
  /* 提燈 v98.4 為了讓開水池石牆移到 165；這裡搬回閥門旁邊，專門考「互動點緊貼機關」 */
  await page.evaluate(() => { battleScene.quest.things.find(t => t.id === 'lamp').x = 320; });
  assert.equal(await aim(310, 1), 'lamp', '緊貼閥門的提燈照樣點得到');
  assert.equal(await aim(290, -1), null, '面向閥門、提燈在背後：敲閥門');
  await page.evaluate(() => v91.wake());
  await enter('engine2');
  assert.equal(await aim(457, -1, 285), 'engine-chest', '寶箱開得到');
  await page.evaluate(() => v91.wake());
  await enter('engine1');
  assert.equal(await aim(172, 1), 'lamp', '提燈點得到');
  await page.evaluate(() => v91.wake());
  await enter('tower2');
  assert.equal(await aim(755, -1, 345), 'tower-chest', '寶箱開得到');
  await page.evaluate(() => { const s = battleScene, d = s.quest.things.find(t => t.id === 'lamp') || s.quest.things.find(t => t.use); s.arrivalDoor = null; s.quest.entry = [d.x, d.base]; Castle.world().rest = null; s.quest.lost(); v91.step(4); });
  assert.deepEqual(await page.evaluate(() => [!!battleScene.nearDoor, battleScene.arrivalDoor === battleScene.nearDoor, battleScene.attackUseTarget()]), [true, true, null], '送回門口後重新保護');
  await page.evaluate(() => v91.wake());
});
