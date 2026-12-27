require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function game(t, mobile = false, job = 'mechanic', mode = 'explore') {
  const browser = await chromium.launch(process.env.PW_CHROME ?
    { executablePath: process.env.PW_CHROME } : { channel: 'chrome' });
  t.after(() => browser.close());
  const p = await browser.newPage({
    serviceWorkers: 'block', hasTouch: mobile, isMobile: mobile, reducedMotion: 'no-preference',
    viewport: mobile ? {width: 844, height: 390} : {width: 1280, height: 720},
  });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const file = path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname);
    if (url.pathname.startsWith('/assets/hd41/') && !fs.existsSync(file)) return route.fulfill({ status: 404 });
    if (url.pathname === '/game.js') return route.fulfill({contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(__dirname, '../game.js'), 'utf8').replace('TRIAL={on:true}', 'TRIAL={on:false}')}); /* 驗正式版的解鎖規則 */
    return route.fulfill({path: file});
  });
  await p.goto('http://localhost/');
  await p.evaluate(async ({mobile,job,mode}) => {
    await showSelect();
    Intro.due = () => false; /* 開場三鏡頭另由 scene-v82 測 */
    pickJob(job);
    S.tutorialDone = !mobile;
    FOES.off = !mobile;
    startGame();
    await Promise.resolve(); // enterExplore 等待已載入的素材
    await new Promise(resolve => {
      function ready() {
        if (!battleScene?.hero?.body.blocked.down) return;
        phaserGame.events.off('postrender', ready);
        phaserGame.loop.sleep();
        resolve();
      }
      phaserGame.events.on('postrender', ready);
    });
    /* 變身圖改成解鎖（或第一次變身）時才抓：這些案例中途才開放變身，先把三種形態載好 */
    await Promise.all(Object.keys(FORM_ASSETS).map(k => battleScene.loadFormArt(k)));
    if (mode === 'battle') { /* Boss 圖只在戰鬥場面載入，長廊裡的信使本來就不出場 */
      const before = battleScene.hero;
      phaserGame.loop.wake(); startBattle();
      await new Promise(resolve => {
        function ready() {
          if (battleScene?.hero === before || battleScene?.mode !== 'battle' || !battleScene.hero?.body.blocked.down) return;
          phaserGame.events.off('postrender', ready); resolve();
        }
        phaserGame.events.on('postrender', ready);
      });
      await Promise.all(Object.keys(FORM_ASSETS).map(k => battleScene.loadFormArt(k)));
      phaserGame.loop.sleep();
    }

    // 真實輸入進入 Phaser 的事件佇列，之後由測試控制每次渲染間隔，直到觀察到指定狀態。
    const s = battleScene, h = s.hero, b = h.body;
    let time = s.time.now;
    const frame = (dt = 1000 / 60) => phaserGame.step(time += dt, dt);
    const until = (predicate, dt, label = '物理狀態') => {
      const limit = time + 2400;
      while (!predicate()) {
        if (time >= limit) throw Error(label + ' 逾時 ' + JSON.stringify([h.x, h.y, s.form, s.dash]));
        frame(dt);
      }
    };
    const place = (x = 300, y = GROUND_Y) => {
      resetBattleInput();
      resetSceneKeys();
      h.setPosition(x, y).setVelocity(0, 0);
      s.syncHeroBody();
      s.face = 1;
      frame();
      until(() => b.blocked.down && !s.dash, 100);
    };
    const tap = (dt) => {
      BattleInput.dashTap = s.dashDirection();
      frame(dt);
    };
    window.driver = {s, h, b, frame, until, place, tap};
  }, {mobile,job,mode});
  return p;
}

test('鍵盤短按、面向、鎖向、逐幀腳底與 30／60／120 Hz、長幀的固定距離', {timeout: 90000}, async t => {
  const p = await game(t);
  for (const hz of [30, 60, 120, 4]) {
    for (const side of [-1, 1]) {
      await p.evaluate(() => driver.place());
      if (side < 0) await p.keyboard.down('ArrowLeft');
      await p.keyboard.press(side < 0 ? 'k' : 'x');
      if (side < 0) await p.keyboard.up('ArrowLeft');
      const result = await p.evaluate(hz => {
        const {frame, s, h, b} = driver, v = s.heroVisual;
        const dt = 1000 / hz, start = h.x, samples = [];
        frame(dt);
        const face = s.face, mana = s.mana;
        BattleInput.axisX = -face; // 途中反推不可改向
        for (let i = 0; s.dash && i < hz; i++) {
          const pose = s.heroPoses[v.texture.key];
          samples.push([s.dash.phase, v.scaleY, h.y, b.bottom, b.width, b.height,
            v.displayOriginY === pose[1][2 * v.frame.name + 1], v.flipX, h.x]);
          frame(dt);
        }
        BattleInput.axisX = 0;
        return {face, samples, done: !s.dash, distance: h.x - start, mana: s.mana - mana};
      }, hz);
      const label = JSON.stringify({hz, side, result});
      assert.equal(result.face, side, label);
      assert.ok(result.done && result.samples.length, label);
      assert.ok(Math.abs(result.distance - side * 200) < .001, label);
      assert.equal(result.mana, 0);
      const samples = result.samples;
      if (hz >= 30) assert.deepEqual([...new Set(samples.map(row => row[0]))], [0,1,2,3]);
      assert.ok(Math.max(...samples.map(row => row[1])) / Math.min(...samples.map(row => row[1])) < 1.1);
      for (const row of samples) assert.deepEqual(row.slice(2, 8), [470,470,42,74,true,side < 0]);
    }
  }
});

test('觸控版面、搖桿指定方向、冷卻、按住與取消、減少動態及選用教學', {timeout: 90000}, async t => {
  const p = await game(t, true);
  assert.equal(await p.locator('#gameTimer').isVisible(), false, '學生版沒有計時器');
  await p.evaluate(() => { document.body.dataset.role = 'teacher'; document.getElementById('scr-game').classList.remove('lesson'); }); /* 教師版多了計時器、練習課收起的變身鍵也放出來，用東西最多的版面檢查 */
  for (const [width, height] of [[844,390],[740,360]]) {
    await p.setViewportSize({width, height});
    for (const unlockAll of [false, true]) {
    await p.evaluate(unlockAll => {
      S.relicOverride = unlockAll ? {wolf:true, bat:true, mist:true} : {wolf:false, bat:false, mist:false};
      updateSkillUI();
    }, unlockAll);
    await p.waitForTimeout(50);
    const layout = await p.evaluate(() => {
      /* 未解鎖的變身鍵不顯示也不佔位；教學中借用的狼會出現 */
      const buttons = [...document.querySelectorAll('.skill')].filter(b => b.getBoundingClientRect().width > 0);
      const bounds = buttons.map(b => b.getBoundingClientRect());
      const clear = bounds.every((r, i) => {
        const hit = document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
        return buttons[i].contains(hit) && r.left >= 0 && r.right <= innerWidth &&
          r.bottom < innerHeight && bounds.every((q, j) =>
            i === j || r.bottom <= q.top || q.bottom <= r.top || r.right <= q.left || q.right <= r.left);
      });
      const minWidth = Math.min(...bounds.map(r => r.width));
      const minHeight = Math.min(...bounds.map(r => r.height));
      const protectedAreas = ['#joyZone','#joyBase','.game-top','.game-top > span:last-child',
        '#gameTimer','#btnEquip','#btnMenu'];
      const obstacles = protectedAreas.filter(selector => {
        const q = document.querySelector(selector).getBoundingClientRect();
        return !q.width || !q.height ||
          bounds.some(r => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top);
      });
      return [clear, buttons.length, minWidth, minHeight, obstacles, bounds.map((r,i) => [
        buttons[i].id || buttons[i].dataset.form, r.x,r.y,r.width,r.height,
        document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.outerHTML.slice(0,150),
      ])];
    });
    assert.deepEqual(layout[4], [], width+'×'+height+' 職技鍵與常駐操作區');
    const expected = 4 + await p.evaluate(() => document.querySelectorAll('.skill-transform:not(.state-locked)').length);
    assert.deepEqual(layout.slice(0, 2), [true, expected],JSON.stringify(layout[5]));
    if (unlockAll) assert.equal(expected, 7);
    assert.ok(Math.min(layout[2], layout[3]) >= 44);
    }
  }
  await p.evaluate(() => { document.getElementById('scr-game').classList.add('lesson'); S.relicOverride = {wolf:null, mist:null, bat:null}; updateSkillUI(); });
  await p.locator('#tDash').tap();
  const first = await p.evaluate(() => {
    const {s, h, frame, until} = driver;
    frame();
    const started = s.dash?.startedAt === s.time.now;
    until(() => s.dash?.phase === 2);
    const ghosts = s.fxGhosts.filter(g => g.active).length;
    until(() => !s.dash);
    return [started, Math.round(h.x), ghosts, s.tutStep, tDash.classList.contains('cooling'), tDash.ariaLabel.startsWith('爆衝，可用')];
  });
  assert.deepEqual(first, [true,500,2,0,false,true]);
  await p.locator('#tDash').tap();
  assert.deepEqual(await p.evaluate(() => {
    const {s,h,frame,until} = driver;
    frame();
    const restarted = !!s.dash; // 沒有冷卻，上一段結束後可立刻再衝
    until(() => !s.dash);
    return [restarted,s.dash,Math.round(h.x),tDash.style.getPropertyValue('--cd-pct'),tDash.ariaLabel];
  }), [true,null,700,'0%','爆衝，可用']);
  await p.evaluate(() => {
    window.motionChanged = new Promise(resolve =>
      matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resolve, {once:true}));
  });
  await p.emulateMedia({reducedMotion:'reduce'});
  const result = await p.evaluate(async () => {
    const {s,h,frame,until} = driver;
    await window.motionChanged;
    const send = (el, type, pointerId, clientX = 0) => el.dispatchEvent(new PointerEvent(type,
      {pointerId, clientX, clientY:260, pointerType:'touch', bubbles:true, cancelable:true}));
    send(tDash, 'pointerdown', 1);
    send(tDash, 'pointercancel', 1);
    frame();
    const cancelled = !s.dash;
    send(joyZone, 'pointerdown', 2, 160);
    send(joyZone, 'pointermove', 2, 95);
    send(tDash, 'pointerdown', 3);
    send(joyZone, 'pointerup', 2, 95);
    frame();
    const face = s.face, end = s.time.now + 500;
    until(() => s.dash?.phase === 2);
    const ghost = s.fxGhosts.some(g => g.active);
    until(() => s.time.now > end);
    send(tDash, 'pointerup', 3);
    return [cancelled,face,Math.round(h.x),ghost,s.fxReduced,s.tutStep];
  });
  assert.deepEqual(result,[true,-1,500,false,true,0]);
});

test('三段攻擊保留動作鎖和武器冷卻，職技期間不排隊跳躍、攻擊或變身', {timeout: 90000}, async t => {
  const p = await game(t);
  const trace = await p.evaluate(() => {
    const {s, frame, until, tap} = driver;
    until(() => s.time.now >= s.weapon().cd);
    const stages = [];
    for (let stage = 0; stage < 3; stage++) {
      s.attack();
      const seq = s.atkSeq;
      tap();
      until(() => s.time.now >= s.comboCancelAt);
      tap();
      stages.push([s.comboStage, s.atkSeq === seq, s.dash]);
    }
    until(() => s.time.now >= s.atkPoseUntil);
    const last = s.lastAtk, seq = s.atkSeq;
    tap();
    const active = !!s.dash;
    S.relicOverride.wolf = true;
    BattleInput.attackTap = BattleInput.jumpTap = true;
    s.attack();
    s.transform('狼');
    frame();
    until(() => !s.dash);
    frame();
    const end = [active, s.atkSeq === seq, s.comboStage, s.lastAtk === last, s.hero.y, s.hero.body.velocity.y, s.form];
    s.attack();
    return [stages, end, s.comboStage];
  });
  assert.deepEqual(trace, [[[0,true,null],[1,true,null],[2,true,null]],
    [true,true,-1,true,470,0,'人'],0]);
});

test('收招後連段寬限內職技會取消已排隊的下一擊', {timeout:90000}, async t => {
  const p = await game(t,false,'builder'); // 建城師收招後仍有 90 ms 武器冷卻
  const trace = await p.evaluate(() => {
    const {s,frame,until,tap} = driver;
    until(() => s.time.now >= s.weapon().cd);
    s.attack();
    frame(s.comboStageEnd-s.time.now+1);
    s.attack();
    const queued = [s.time.now<s.comboGraceUntil,s.comboQueued,s.atkBufferUntil>s.time.now];
    tap();
    const cancelled = [!!s.dash,s.comboQueued,s.atkBufferUntil];
    until(() => !s.dash && s.time.now>s.comboGraceUntil);
    const attacks = s.atkSeq;
    s.attack();
    return [queued,cancelled,attacks,s.comboStage];
  });
  assert.deepEqual(trace,[[true,true,true],[true,false,0],1,0]);
});

test('輸入重設、場景暫停、死亡與戰鬥結束會立即清除職技提示', {timeout:90000}, async t => {
  const p = await game(t);
  const result = await p.evaluate(() => {
    const {s} = driver;
    const check = action => {
      s.showDashHint('還不能用職技，等收招');
      if (!dashHint.textContent || !s.dashHintUntil) throw Error('缺少提示');
      action();
      return [dashHint.textContent,s.dashHintUntil];
    };
    const reset = check(resetBattleInput);
    const paused = check(() => phaserGame.scene.pause('Explore'));
    phaserGame.scene.resume('Explore');
    const dead = check(() => s.die());
    const ended = check(() => s.finish('測試結束'));
    return [reset,paused,dead,ended];
  });
  assert.deepEqual(result,Array(4).fill(['',0]));
});

test('起手即免傷，240 ms 可受傷，受傷硬直無法職技，原保護不縮短，無冷卻', {timeout: 90000}, async t => {
  const p = await game(t);
  const result = await p.evaluate(async () => {
    const {s,h,b,frame,until,tap} = driver;
    const startHp = s.hp;
    tap();
    const start = s.time.now, started = s.dash?.startedAt === start;
    const damage = () => { s.hurtHero(8, h.x + 60); return startHp - s.hp; };
    const hits = [damage()];
    frame(199);
    hits.push(damage());
    frame(start + 200 - s.time.now);
    hits.push(damage());
    frame(start + 239 - s.time.now);
    hits.push(damage());
    frame(start + 240 - s.time.now);
    hits.push(damage());
    const ended = !s.dash;
    const protection = s.invulnUntil;
    if (s.fxFrozen) await new Promise(resolve => s.physics.world.once('resume', resolve));
    // 先放回地面，以單獨檢查受傷硬直。
    h.setPosition(300, GROUND_Y).setVelocity(0,0);
    s.syncHeroBody();
    tap();
    const stunned = [b.blocked.down, s.time.now < s.hurtUntil, s.dash];
    until(() => s.time.now >= s.hurtUntil);
    tap();
    return [hits,started,ended,stunned,!!s.dash,protection === start + 240 + 900,s.invulnUntil === protection];
  });
  assert.deepEqual(result, [[0,0,0,0,8],true,true,[true,true,null],true,true,true]);
});

test('橋頭、跑跳、閃後全跳、空中與霧不能過橋，狼與蝠可通行', {timeout: 90000}, async t => {
  const p = await game(t);
  const result = await p.evaluate(() => {
    const {s,h,b,frame,until,place,tap} = driver;
    const hp = s.hp, trials = [];
    const locked = ['wolf','mist','bat'].every(key => !relicUnlocked(key));
    const run = (kind, dt) => {
      place(kind === '閃後跳' ? DEMO.bridgeCheckpoint - 200 : DEMO.bridgeCheckpoint);
      const previousRescue = s.suppressLandUntil;
      let max = h.x, low = h.y;
      const track = () => {max = Math.max(max,b.center.x); low = Math.max(low,b.bottom)};
      s.physics.world.on('worldstep',track);
      if (kind === '霧') { s.transform('霧'); s.mana = 27; BattleInput.axisX = 1; } // 飄到中線被擋，魔力用完變回人形掉下去
      else if (kind !== '跑跳') {
        tap(dt);
        if (!s.dash) throw Error('橋頭職技未起動');
        until(() => !s.dash,dt);
      }
      if (kind === '跑跳' || kind === '閃後跳') {
        BattleInput.axisX = 1;
        BattleInput.jump = true;
        until(() => h.y < GROUND_Y - 60, dt);
        tap(dt);
        if (s.dash) throw Error('空中職技');
      }
      if(kind==='短閃'){
        if(Math.abs(h.x-3592)>.001||h.y!==GROUND_Y)throw Error('職技應在橋緣剎停 '+JSON.stringify([h.x,h.y]));
        BattleInput.axisX=1; // 繼續走下斷橋，原路徑仍須救援。
      }
      until(() => s.suppressLandUntil !== previousRescue && h.x === DEMO.bridgeCheckpoint, dt, kind);
      s.physics.world.off('worldstep',track);
      trials.push([kind,dt,max,low,h.y,hp === s.hp]);
    };
    for (const dt of [1000/30,1000/60,1000/120,250]) run('短閃',dt);
    run('跑跳',1000/60);
    run('閃後跳',1000/30);
    S.relicOverride.mist = true;
    run('霧',100);
    const passed = [];
    for (const [key,form] of [['wolf','狼'],['bat','蝙蝠']]) {
      place(DEMO.bridgeCheckpoint);
      S.relicOverride[key] = true; s.mana = 100;
      s.transform(form);
      tap();
      if (s.dash || s.form !== form) throw Error('變身中誤啟動');
      BattleInput.axisX = 1;
      if (form === '蝙蝠') { until(() => h.x > DEMO.bridgeGap[1] + 40, 1000/30, form); s.transform(form); }
      until(() => !s.autoForm && s.form === '人' && b.blocked.down && h.x > DEMO.bridgeGap[1], 1000/30, form);
      passed.push(form);
    }
    return {locked,trials,passed};
  });
  assert.ok(result.locked);
  for (const row of result.trials) {
    assert.ok(row[2] > 3621 && row[2] <= 3690.001 && row[3] > 500, JSON.stringify(row));
    assert.deepEqual(row.slice(4), [470,true]);
  }
  assert.deepEqual(result.passed,['狼','蝙蝠']);
});

test('高速職技仍受柵欄、地板、高台、世界邊界、房門與封印限制', {timeout: 90000}, async t => {
  const p = await game(t);
  const trace = await p.evaluate(() => {
    const {s,h,b,place,frame,until,tap} = driver;
    const trials = [];
    for (const [x,dir,y] of [[3850,1,470],[4050,-1,470],[80,-1,470],[4320,1,470],[4190,1,210]]) {
      place(x,y);
      s.face = dir;
      tap();
      if (!s.dash) throw Error('職技未起動 '+x);
      let through = false;
      const check = () => {
        if (b.bottom > y+.001 || b.left < 0 || b.right > WORLD_W ||
            (b.left < s.fenceZone.body.right-.001 && b.right > s.fenceZone.body.left+.001)) through = true;
      };
      s.physics.world.on('worldstep',check);
      until(() => !s.dash, 300);
      s.physics.world.off('worldstep',check);
      frame();
      trials.push([through,Math.round(h.x),h.y]);
    }
    const doors = [];
    delete QUEST_ROOMS['pro-02']; /* 這裡只看職技不會衝進門；關卡沒資料時按上只開「重新載入／回長廊」 */
    for (const id of ['pro-02','boss']) {
      const door = s.doorSprites.find(d => d.id === id);
      place(door.x-150);
      tap();
      until(() => !s.dash);
      s.tryEnterDoor();
      doors.push([s.nearDoor?.id,roomUnlock(id).open,canResumeExplore(),hasSeal(),tutorialMsg.textContent.includes('🔒')]);
      if(id==='pro-02'){
        if($('roomPanel').classList.contains('hidden')||roomPanelId!==id)throw Error('房間面板未開啟');
        roomBack();frame();
      }
    }
    return [trials,doors];
  });
  assert.deepEqual(trace, [[[false,3911,470],[false,3989,470],[false,36,470],[false,4364,470],[false,4352,210]],
    [['pro-02',true,false,false,false],['boss',false,true,false,true]]]);
});

for (const job of ['builder','mechanic','appraiser']) {
  test(job + ' 收招預輸入、無冷卻免傷上限及 30 Hz 助跑跳橋', {timeout:120000}, async t => {
    const p = await game(t, false, job);
    const queue = await p.evaluate(() => {
      const {s,h,frame,until,tap} = driver;
      until(() => s.time.now >= s.weapon().cd);
      frame(Math.ceil(s.time.now) + 16 - s.time.now);
      s.attack();
      const end = s.atkPoseUntil, seq = s.atkSeq, last = s.lastAtk;
      tap(end - 121 - s.time.now);
      const early = [dashHint.textContent, s.queuedDash, s.dash, s.invulnUntil];
      BattleInput.axisX = -1;
      tap(1);
      BattleInput.axisX = 1;
      frame(119);
      const before = [dashHint.textContent, s.queuedDash, s.dash, s.atkSeq === seq,
        s.atkPoseUntil === end, s.invulnUntil];
      frame(1);
      const after = [s.time.now === end, s.dash?.phase, s.face, s.lastAtk === last,
        s.comboStage, s.queuedDash, s.invulnUntil === end + 240, s.dash?.startedAt === end];
      BattleInput.axisX = 0;
      until(() => !s.dash);
      tap(end + 800 - s.time.now);
      const restarted = !!s.dash && s.dash?.startedAt === end + 800;
      tap(100);
      const ready = !!s.dash;
      until(() => !s.dash);
      s.attack();
      tap(s.atkPoseUntil - 80 - s.time.now);
      const buffered = !!s.queuedDash;
      window.dispatchEvent(new Event('blur'));
      frame(100);
      return {early,before,after,restarted,ready,buffered,cleared:!s.dash && !s.queuedDash,feet:h.y};
    });
    assert.match(queue.early[0], /還不能用職技/);
    assert.deepEqual(queue.early.slice(1), [0,null,0]);
    assert.deepEqual(queue.before, ['',-1,null,true,true,0]);
    assert.deepEqual(queue.after, [true,0,-1,true,-1,0,job === 'mechanic',true]);
    assert.ok(queue.restarted && queue.ready && queue.buffered && queue.cleared);
    assert.equal(queue.feet,470);

    if (job === 'mechanic') {
    const spam = await p.evaluate(() => {
      const {s,frame,place,until} = driver;
      s.candles.forEach(c => c.setData('on',false));
      return ['alternating','both','dash'].map(kind => {
        until(() => s.time.now >= s.lastAtk + 1000 && !s.dash && !s.queuedDash);
        place(500);
        const seq = s.atkSeq, first = Math.ceil(s.time.now) + 17, windows = [];
        for (let i = 0; i < 360; i++) {
          if (kind !== 'alternating' || i % 6 === 0) BattleInput.dashTap = s.dashDirection();
          if (kind === 'both' || (kind === 'alternating' && i % 6 === 3)) BattleInput.attackTap = true;
          const previous = s.invulnUntil;
          frame(first + i * 1000 / 60 - s.time.now);
          if (s.invulnUntil !== previous) windows.push([s.time.now-first,s.invulnUntil-first]);
        }
        return {kind,attacks:s.atkSeq-seq,windows};
      });
    });
    for (const {kind,attacks,windows} of spam) {
      assert.ok(windows.length);
      if (kind === 'dash') assert.ok(windows.length >= 15, '無冷卻時連續衝刺：' + windows.length);
      else assert.ok(attacks > 0);
      for (const [i,[start,end]] of windows.entries()) {
        assert.ok(Math.abs(end-start-240) < .001);
        // 上一段 76 格（約 317 ms）結束後才能再衝，免傷窗不重疊。
        if (i) assert.ok(start >= windows[i-1][1] - .001);
      }
      const protectedMs = windows.reduce((sum,[start,end]) => sum + Math.min(6000,end)-start,0);
      assert.ok(protectedMs <= 6000 * .8, job+' '+kind+' '+protectedMs);
      t.diagnostic(job+' '+kind+' '+windows.length+' 次，免傷 '+(protectedMs/60).toFixed(2)+'%');
    }
    }

    const crossings = await p.evaluate(() => {
      const {s,h,b,frame,until,place} = driver;
      if (['wolf','bat','mist'].some(relicUnlocked)) throw Error('測試需無遺物');
      const dt = 1000/30;
      const results = [];
      for (let target = 3560; target <= 3630; target += 10) {
        place(3300);
        BattleInput.axisX = 1;
        until(() => h.x >= target,dt,'助跑');
        const x = h.x, speed = b.velocity.x, previous = s.suppressLandUntil;
        let minY = h.y, maxX = h.x, contacts = 0;
        const track = () => {
          minY = Math.min(minY,b.bottom);
          maxX = Math.max(maxX,b.center.x);
          if (b.center.x === BRIDGE_MID) contacts++;
        };
        s.physics.world.on('worldstep', track);
        BattleInput.jump = true;
        until(() => s.suppressLandUntil !== previous,dt,'助跑後回橋頭 '+target);
        s.physics.world.off('worldstep', track);
        results.push({target,x,speed,minY,maxX,contacts,back:h.x,hp:s.hp===s.maxhp,
          collected:S.shardsCollected.includes('demo-bridge')});
      }
      return results;
    });
    for (const r of crossings) {
      assert.ok(r.x >= r.target && r.x < r.target+11 && r.speed >= 240, JSON.stringify(r));
      assert.ok(r.minY < 350 && r.maxX === 3690 && r.contacts > 1, JSON.stringify(r));
      assert.ok(r.back === 3540 && r.hp && !r.collected);
    }
  });
}

test('Boss 信件碰撞當幀可閃，命中後才按仍扣血，無技冷卻且連續傷害依序判定', {timeout:90000}, async t => {
  const p = await game(t);
  const trials = await p.evaluate(async () => {
    const {s,h,b,frame,place} = driver;
    const hurt = s.hurtHero, results = [];
    let hits;
    s.hurtHero = function(damage, x) {
      const before = this.hp;
      hurt.call(this,damage,x);
      hits.push([damage,before-this.hp]);
    };
    for (const hz of [30,60,120]) {
      const dt = 1000/hz;
      for (const when of ['before','impact','after']) {
        if (s.fxFrozen) await new Promise(resolve => s.physics.world.once('resume',resolve));
        s.dash = null;
        s.hurtUntil = s.invulnUntil = 0;
        s.hp = s.maxhp;
        place();
        hits = [];
        if (when === 'before') BattleInput.dashTap = 1;
        frame(dt);
        // 信件放在角色碰撞框內，走正式的 Arcade overlap，兩封同幀接觸。
        const letters = [1,2].map(() => {
          const letter = s.letters.create(h.x,b.center.y,'__WHITE');
          letter.body.setAllowGravity(false).setSize(30,24);
          return letter;
        });
        if (when === 'impact') s.kbDashTap = s.dashDirection();
        frame(dt);
        if (letters.some(letter => letter.active)) throw Error('信件未碰撞');
        s.hurtHero(8,h.x+20); // 接著的近戰沿用職技或第一封信的受傷保護
        if (when === 'after') {
          BattleInput.dashTap = 1;
          frame(dt);
        }
        results.push({hz,when,hits,dashed:!!s.dash});
      }
    }
    return results;
  });
  for (const r of trials) {
    const evaded = ['before','impact'].includes(r.when);
    assert.deepEqual(r.hits,[[10,evaded?0:10],[10,0],[8,0]],JSON.stringify(r));
    assert.equal(r.dashed,evaded,JSON.stringify(r));
  }
});

test('石像鬼近戰從看見出招到命中前一幀逐點按職技，命中後才按仍受傷', {timeout:90000}, async t => {
  const p = await game(t);
  const trials = await p.evaluate(async () => {
    const {s,h,frame} = driver;
    const m = s.mobs.getChildren().find(m => m.getData('pre') === 'gargoyle');
    FOES.off = false;
    m.body.enable = true;
    m.setVisible(true);
    const hurt = s.hurtHero, results = [];
    let calls = 0, impact;
    // 用世界邊界截短爆衝，怪物同時在起手和命中所需的距離內。
    const worldStop=WORLD_W-36, nearEdge=worldStop-150;
    s.hurtHero = function(...args) {
      calls++;
      impact = this.time.now;
      return hurt.apply(this,args);
    };
    for (const hz of [30,60,120]) {
      const dt = 1000/hz, n = Math.ceil(210/dt);
      // -1 代表敵我同幀起動，0 是第一張出招畫面顯示後，n 是已命中才按。
      for (let i = -1; i <= n; i++) {
        if (s.fxFrozen) await new Promise(resolve => s.physics.world.once('resume', resolve));
        s.dash = null;
        s.hurtUntil = s.invulnUntil = 0;
        s.hp = s.maxhp;
        h.setPosition(nearEdge,GROUND_Y).setVelocity(0,0);
        s.face=1;
        s.syncHeroBody();
        m.body.reset(nearEdge+74,425);
        m.setData({lastAtk:-1000,lockUntil:0});
        if (i === -1) BattleInput.dashTap = 1;
        frame(Math.ceil(s.time.now)+Math.round(dt)-s.time.now);
        const start = m.getData('lastAtk'), previous = calls;
        if (start !== s.time.now) throw Error('未觸發石像鬼攻擊');
        for (let f = 0; f <= n; f++) {
          if (f === i) BattleInput.dashTap = s.dashDirection();
          frame(start+(f+1)*dt-s.time.now);
        }
        results.push({hz,i,n,delay:impact-start,calls:calls-previous,damage:s.maxhp-s.hp});
      }
    }
    return results;
  });
  for (const r of trials) {
    assert.equal(r.calls,1);
    assert.ok(Math.abs(r.delay - r.n*1000/r.hz) < .001, JSON.stringify(r));
    assert.equal(r.damage,r.i === r.n ? 8 : 0,JSON.stringify(r));
  }
});

test('手機提早按有提示，預輸入被受傷取消，減少動態時中線只提示一次且蝠須向右', {timeout:90000}, async t => {
  const p = await game(t,true);
  await p.evaluate(() => {
    const {s,frame,until} = driver;
    FOES.off = true;
    s.syncFoes();
    until(() => s.time.now >= s.weapon().cd);
    s.attack();
    frame();
  });
  await p.locator('#tDash').tap();
  const hint = await p.evaluate(() => {
    const {s,frame} = driver;
    frame();
    const result = [dashHint.textContent,getComputedStyle(tDash).outlineStyle,s.queuedDash];
    frame(s.atkPoseUntil - 100 - s.time.now);
    return result;
  });
  assert.deepEqual(hint,['還不能用職技，等收招','solid',0]);
  await p.locator('#tDash').tap();
  const cancelled = await p.evaluate(async () => {
    const {s,frame,until} = driver;
    frame();
    const queued = s.queuedDash;
    s.hurtHero(5,s.hero.x + 20);
    if (s.fxFrozen) await new Promise(resolve => s.physics.world.once('resume',resolve));
    until(() => s.time.now >= s.hurtUntil && s.hero.body.blocked.down);
    window.reduced = new Promise(resolve =>
      matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',resolve,{once:true}));
    return [queued,s.queuedDash,s.dash];
  });
  assert.deepEqual(cancelled,[1,0,null]);
  await p.emulateMedia({reducedMotion:'reduce'});
  const result = await p.evaluate(async () => {
    await window.reduced;
    const {s,h,b,frame,until,place} = driver;
    place(DEMO.bridgeCheckpoint);
    const observer = new MutationObserver(()=>{});
    observer.observe(tutorialMsg,{childList:true});
    BattleInput.axisX = 1;
    BattleInput.jump = true;
    until(() => s.bridgeBarrier.visible);
    const contact = [s.fxReduced,Math.round(h.x),tutorialMsg.textContent,!s.tweens.isTweening(s.bridgeBarrier)];
    frame(100);
    const repeated = [s.bridgeBarrier.alpha,observer.takeRecords().length];
    observer.disconnect();
    until(() => h.x === DEMO.bridgeCheckpoint);
    const rescue = tutorialMsg.textContent;
    place(DEMO.bridgeCheckpoint);
    until(() => !s.bridgeBarrier.visible);
    S.relicOverride.bat = true;
    s.transform('蝙蝠');
    const flight = tutorialMsg.textContent;
    BattleInput.axisX = 1; until(() => h.x > DEMO.bridgeGap[0] + 60); BattleInput.axisX = 0;
    BattleInput.axisY = 1; for (let i = 0; i < 90; i++) frame(); BattleInput.axisY = 0;
    const over = [s.form, b.bottom <= GROUND_Y, h.x > DEMO.bridgeGap[0]]; // 斷橋上方往下推也不會沉下去
    s.transform('蝙蝠');
    until(() => h.x === DEMO.bridgeCheckpoint);
    return {contact,repeated,rescue,flight,over};
  });
  assert.deepEqual(result.contact,[true,3690,'人形跳不過，請用狼或蝠',true]);
  assert.deepEqual(result.repeated,[1,1]);
  assert.match(result.rescue,/推搖桿往右/);
  assert.match(result.flight,/推搖桿往右/);
  assert.deepEqual(result.over,['蝙蝠',true,true]);
});

for (const [job, cost, cooldown, hits, kind, distance, protects] of [
  ['builder',50,2200,0,null,0,true],
  ['mechanic',40,1800,0,null,200,true],
  ['appraiser',65,2300,5,'star',0,false],
]) {
  test(job + ' 職技定向、魔法共用 MP、動作互斥及掉幀傷害', {timeout:90000}, async t => {
    const p = await game(t,false,job);
    const skill = await p.evaluate(({protects,job}) => {
      const {s,h,b,place,until} = driver;
      place();
      s.mana = 88;
      s.startDash(-1);
      const [spent,face] = [s.mana,s.face];
      const hp = s.hp;
      if (protects) {
        s.hurtHero(8,h.x-50);
        s.hurtHero(8,h.x+50);
      }
      const protectedBoth = s.hp === hp;
      const feedback = s.dash.guardAt === s.time.now;
      s.startMagic(1);
      // 按住型職技可直接接魔法；爆衝動作中仍不能施法。
      const blocked = job === 'mechanic' ? !s.cast : !!s.cast && !s.dash;
      until(() => !s.dash);
      return {spent,face,protectedBoth,feedback,blocked,offset:h.x-300,feet:b.bottom};
    }, {protects,job});
    assert.equal(skill.spent, 88);
    assert.equal(skill.face, -1);
    assert.ok(skill.protectedBoth && skill.blocked);
    assert.equal(skill.feedback, job === 'builder');
    assert.ok(Math.abs(skill.offset + distance) < .001);
    assert.equal(skill.feet, 470);

    const spell = await p.evaluate(({cost,kind}) => {
      const {s,h,b,frame,place,until} = driver;
      place();
      s.hurtUntil=0;
      s.invulnUntil=0;
      s.magicReadyAt=0;
      const target=s.mobs.getChildren()[0];
      target.setPosition(438,416).setData({hp:1000,lockUntil:Infinity});
      target.body.updateFromGameObject();
      target.body.moves=false;
      target.body.enable=true;
      s.fxHitstop=()=>{};
      S.relicOverride.wolf=true;
      s.mana=cost-1;
      s.startMagic(1);
      s.updateCooldownUI();
      const low=[!s.cast,dashHint.textContent,tMagic.ariaLabel];
      s.mana=100;
      s.startMagic(1);
      const cast=s.cast, spent=s.mana, start=s.time.now, seq=s.atkSeq;
      const charge=[target.getData('hp'),s.attacks.length];
      BattleInput.jumpTap=true;
      s.attack();
      s.startDash(-1);
      s.transform('狼');
      frame();
      const blocks=[s.atkSeq===seq,!s.dash,s.form,b.velocity.y,b.bottom];
      frame(cast.release-s.time.now);
      const active=s.attacks.filter(hit=>hit.profile?.kind===kind);
      const landed = kind===null && cost===50 ? !!s.quake : true;
      frame(kind==='star'?950:750); // 星落要等巨星砸完
      const count=active.filter(hit=>hit.hitSet.has(target)).map(hit=>hit.hitSet);
      const result={low,spent,charge,blocks,count:new Set(count).size,active:active.length,
        hp:target.getData('hp'),landed,finished:!s.cast&&!s.attacks.length,
        cd:s.magicReadyAt-start,refill:s.mana>spent};
      s.startMagic(1);
      result.cooling=!s.cast&&dashHint.textContent.includes('冷卻');
      until(()=>s.time.now>=s.magicReadyAt);
      s.mana=100;
      s.startMagic(-1);
      const second=s.cast;
      s.hurtHero(1,h.x+70);
      /* v60 施放中挨打照樣扣血，招式不中斷、人不被打退 */
      result.kept=!!second&&s.cast===second&&s.hp<s.maxhp&&b.velocity.x===0&&b.velocity.y===0;
      return result;
    }, {cost,kind});
    assert.ok(spell.low[0]);
    assert.match(spell.low[1], /魔力不足/);
    assert.match(spell.low[2], /魔力不足/);
    assert.deepEqual(spell.charge, [1000,0]);
    assert.equal(spell.spent, 100-cost);
    assert.deepEqual(spell.blocks,[true,true,'人',0,470]);
    assert.equal(spell.active,{builder:0,mechanic:0,appraiser:5}[job]);
    assert.equal(spell.count,hits);
    assert.ok(spell.hp < 1000 && spell.landed && spell.finished && spell.refill);
    assert.ok(Math.abs(spell.cd-cooldown)<.001);
    assert.ok(spell.cooling && spell.kept);
  });
}

test('魔法觸控、C／L、打字、失焦', {timeout:90000}, async t => {
  const p = await game(t,true);
  await p.locator('#tMagic').tap();
  assert.ok(await p.evaluate(() => {
    const {s,frame,until}=driver;
    frame();
    const started=!!s.cast;
    frame(s.cast.release-s.time.now);
    const effects=s.attacks.filter(hit=>hit.magic);
    dispatchEvent(new Event('blur'));
    const cleaned=!s.cast&&!s.attacks.some(hit=>hit.magic)&&effects.every(hit=>!hit.fx?.active);
    until(()=>s.time.now>=s.magicReadyAt);
    return started&&cleaned;
  }));
  await p.evaluate(() => {
    const input=document.createElement('input');
    input.id='magicTyping';
    document.body.append(input);
    input.focus();
  });
  await p.keyboard.press('c');
  assert.equal(await p.evaluate(() => {driver.frame();return battleScene.cast}),null);
  await p.evaluate(() => magicTyping.remove());
  await p.keyboard.down('l');
  assert.ok(await p.evaluate(() => {driver.frame();return !!battleScene.cast}));
  await p.evaluate(() => {
    const {s,frame,until}=driver;
    dispatchEvent(new Event('blur'));
    if(s.cast||s.attacks.some(hit=>hit.magic))throw Error('失焦未清除魔法');
    until(()=>s.time.now>=s.magicReadyAt);
    frame();
  });
  await p.keyboard.down('l'); // auto-repeat
  assert.equal(await p.evaluate(() => {driver.frame();return battleScene.cast}),null);
  await p.keyboard.up('l');
  await p.keyboard.press('c');
  assert.ok(await p.evaluate(() => {driver.frame();return !!battleScene.cast}));
});

test('法球與星落受橋中線和柵欄限制，掉幀掃掠仍保護牆後目標', {timeout:90000}, async t => {
  const p = await game(t,false,'appraiser');
  const blocked=await p.evaluate(() => {
    const {s,h,place,frame}=driver;
    const [near,far]=s.mobs.getChildren();
    const placeTarget=(m,x,y)=>{
      m.setPosition(x,y).setData({hp:1000,lockUntil:Infinity});
      m.body.updateFromGameObject();m.body.moves=false;m.body.enable=true;
    };
    s.fxHitstop=()=>{};
    const checks=[];
    for(const [x,nearX,farX] of [[3520,3650,3775],[3870,3890,4000],[4060,4008,3890]]){
      place(x);
      s.clearAttacks();s.atkPoseUntil=0;s.comboStage=-1;s.lastAtk=-Infinity;
      const face=Math.sign(farX-x);
      placeTarget(near,nearX,390);placeTarget(far,farX,390);
      s.face=face;
      s.startComboStage(0);
      const hit=s.attacks[0];
      frame(hit.hitEnd+25-s.time.now);
      const farHp=far.getData('hp');
      const shape=weaponAttackShape(hit,hit.hitEnd);
      const edge=shape.x+face*shape.rx;
      const stop=x<3600?3690:x<3950?s.fenceZone.body.left:s.fenceZone.body.right;
      checks.push([near.getData('hp')<1000,farHp===1000,Math.abs(edge-stop)<.001]);
      place(x);
      placeTarget(far,farX,416);
      s.atkPoseUntil=0;s.magicReadyAt=0;s.mana=100;
      s.startMagic(face);
      const cast=s.cast;
      frame(cast.release+900-s.time.now);
      checks.push([far.getData('hp')===1000,!s.attacks.length]);
    }
    return checks;
  });
  assert.deepEqual(blocked,Array.from({length:3},()=>[[true,true,true],[true,true]]).flat());
});

test('鐵壁按住持續格擋，放開才解除，無冷卻，攻擊與跳躍可取消', {timeout:90000}, async t => {
  const p = await game(t,false,'builder');
  await p.evaluate(() => driver.place());
  await p.keyboard.down('x');
  const held = await p.evaluate(() => {
    const {s,h,frame} = driver;
    frame();
    const hold = s.dash?.hold, x = h.x, hp = s.hp;
    let blocked = true;
    for (let i = 0; i < 30; i++) { // 3 秒內每 0.1 秒被打一次
      frame(100);
      s.hurtHero(8,h.x + 40);
      if (s.hp !== hp || !s.dash || s.dash.hold !== 'guard') blocked = false;
    }
    return {hold,blocked,still:h.x === x && h.body.velocity.x === 0,ready:!tDash.classList.contains('cooling'),
      guardAt:s.dash?.guardAt === s.time.now,label:tDash.ariaLabel};
  });
  assert.deepEqual(held,{hold:'guard',blocked:true,still:true,ready:true,guardAt:true,label:'鐵壁，可用，按住使用'});
  await p.keyboard.up('x');
  const released = await p.evaluate(() => {
    const {s,frame,until} = driver;
    frame(); // 已按超過最短時間，放開當幀即不再擋傷
    if (s.dash) throw Error('放開後仍在格擋');
    until(() => !s.dash);
    const hp = s.hp;
    s.hurtHero(8,s.hero.x + 40);
    return [hp-s.hp,!tDash.classList.contains('cooling')];
  });
  assert.deepEqual(released,[8,true]);

  await p.evaluate(() => {driver.place();driver.s.hurtUntil = driver.s.invulnUntil = 0;});
  await p.keyboard.down('x');
  await p.evaluate(() => {driver.frame();if (driver.s.dash?.hold !== 'guard') throw Error('再次格擋');});
  const cancelled = await p.evaluate(() => {
    const {s,frame} = driver;
    s.attack();
    const attacked = [!s.dash,s.comboStage];
    return attacked;
  });
  assert.deepEqual(cancelled,[true,0]);
  await p.keyboard.up('x');
  await p.evaluate(() => {
    driver.place();
    Object.assign(driver.s,{atkPoseUntil:0,comboStage:-1,hurtUntil:0,invulnUntil:0,jumpPhase:null,jumpBufferUntil:0});
  });
  await p.keyboard.down('x');
  const jumped = await p.evaluate(() => {
    const {s,frame} = driver;
    frame();
    const was = s.dash?.hold;
    BattleInput.jumpTap = true;
    frame();
    return [was,!s.dash];
  });
  assert.deepEqual(jumped,['guard',true]);
  await p.keyboard.up('x');
  // 極短按仍有最短格擋時間，之後自動結束。
  const tapped = await p.evaluate(() => {
    const {s,frame,until,place} = driver;
    place();
    Object.assign(s,{atkPoseUntil:0,comboStage:-1,hurtUntil:0,invulnUntil:0,jumpPhase:null,jumpBufferUntil:0});
    BattleInput.dashTap = s.dashDirection();
    frame();
    const started = s.dash?.hold;
    frame(100);
    const stillHeld = !!s.dash;
    until(() => !s.dash);
    return [started,stillHeld];
  });
  assert.deepEqual(tapped,['guard',true]);
});

test('聚氣按住持續回魔，放開恢復基礎回魔，受傷與離地會中斷', {timeout:90000}, async t => {
  const p = await game(t,false,'appraiser');
  await p.evaluate(() => {driver.place();driver.s.mana = 5;});
  await p.keyboard.down('x');
  const charged = await p.evaluate(() => {
    const {s,frame} = driver;
    frame();
    const hold = s.dash?.hold, start = s.mana;
    const text = s.chargeText;
    for (let i = 0; i < 120; i++) frame();
    return {hold,gain:s.mana-start,ready:!tDash.classList.contains('cooling'),same:text===s.chargeText,label:text.text,
      aligned:s.chargeFx.x===s.actionFx.x&&s.chargeFx.x===text.x,
      layers:s.chargeFx.depth<s.heroVisual.depth&&s.heroVisual.depth<s.actionFx.depth,
      font:text.style.fontFamily,stroke:text.style.strokeThickness};
  });
  assert.equal(charged.hold,'charge');
  assert.ok(Math.abs(charged.gain - 84) < 1,'聚氣 2 秒回 84：' + charged.gain);
  assert.ok(charged.same && charged.aligned && charged.layers);
  assert.match(charged.font,/Noto Serif TC/);
  assert.equal(charged.stroke,5);
  assert.match(charged.label,/^\+3[34] MP$/);
  assert.equal(charged.ready,true);
  await p.keyboard.up('x');
  const idle = await p.evaluate(() => {
    const {s,frame,until} = driver;
    frame();
    until(() => !s.dash);
    const start = s.mana, at = s.time.now;
    while (s.time.now - at < 1000) frame();
    return s.mana - start;
  });
  assert.ok(Math.abs(idle - 8) < 1,'基礎回魔每秒約 8：' + idle);
  const capped = await p.evaluate(() => {
    const {s,frame,place} = driver;
    place();
    s.mana = 95;
    BattleInput.dash = true;
    BattleInput.dashTap = s.dashDirection();
    frame();
    for (let i = 0; i < 60; i++) frame();
    const mana = s.mana;
    BattleInput.dash = false;
    return [mana,!!s.dash];
  });
  assert.deepEqual(capped,[100,true]);
  const hurt = await p.evaluate(async () => {
    const {s,frame,until,place} = driver;
    until(() => !s.dash);
    place();
    s.invulnUntil = 0;
    BattleInput.dash = true;
    BattleInput.dashTap = s.dashDirection();
    frame();
    const was = s.dash?.hold, hp = s.hp;
    s.hurtHero(5,s.hero.x + 30);
    if (s.fxFrozen) await new Promise(resolve => s.physics.world.once('resume',resolve));
    const result = [was,hp - s.hp,!s.dash];
    BattleInput.dash = false;
    return result;
  });
  assert.deepEqual(hurt,['charge',5,true]);
});

test('瞬殺穿過路徑上所有敵人，受橋與柵欄限制並短暫無敵', {timeout:90000}, async t => {
  const p = await game(t,false,'mechanic');
  const result = await p.evaluate(() => {
    const {s,h,place,frame} = driver;
    s.fxHitstop = () => {};
    const mobs = s.mobs.getChildren();
    const put = (m,x) => {
      m.setPosition(x,416).setData({hp:1000,lockUntil:Infinity});
      m.body.updateFromGameObject();m.body.moves=false;m.body.enable=true;
    };
    place(300);
    mobs.forEach((m,i) => put(m,[420,560,700,2400,2500][i]));
    s.mana = 100;s.magicReadyAt = 0;
    s.startMagic(1);
    const cast = s.cast;
    frame(cast.release - s.time.now + 1);
    const hits = mobs.map(m => m.getData('hp') < 1000);
    const lands = h.x - 300, invuln = s.invulnUntil - cast.release, mana = s.mana;
    frame(900);
    const open = [hits,Math.round(lands),invuln >= 319,mana >= 60 && mana < 62];
    const stops = [];
    for (const x of [3500,3601,3800]) {
      place(x);
      s.magicReadyAt = 0;s.mana = 100;s.clearAttacks();
      s.startMagic(1);
      frame(s.cast.release - s.time.now + 1);
      stops.push(Math.round(h.x));
      frame(900);
    }
    return {open,stops,left:s.fenceZone.body.left};
  });
  assert.deepEqual(result.open,[[true,true,false,false,false],320,true,true]);
  assert.ok(result.stops[0] <= 3600 - 8 + 1,'斷橋缺口前停下：' + result.stops[0]);
  assert.ok(result.stops[1] <= 3600 - 8 + 1 || result.stops[1] <= 3601,'橋緣仍不可跨越：' + result.stops[1]);
  assert.ok(result.stops[2] < result.left,'柵欄前停下：' + result.stops[2]);
});


test('地裂逐幀落錘、前後貼地震起一次、橋緣柵欄與高台裁切，並清除裂縫', {timeout:90000}, async t => {
  const p = await game(t,false,'builder');
  const result = await p.evaluate(() => {
    const {s,place,frame} = driver;
    const impacts = [];
    const realHitstop=s.fxHitstop;
    const mobs = s.mobs.getChildren();
    const hits = new Map(), original = s.damageMob;
    s.damageMob = function(target,...args) {
      hits.set(target,(hits.get(target)||0)+1);
      return original.call(this,target,...args);
    };
    const put = (m,x,y) => {
      m.setPosition(x,y).setData({hp:1000,lockUntil:Infinity});
      m.body.updateFromGameObject();
      m.body.moves=false;
      m.body.enable=true;
    };
    const landscape = [
      {x:1000,edge:[920,1300],targets:[[1260,416],[952,416],[1340,416],[1010,300],[980,416]], hits:[1,1,0,0,1]},
      {x:3530,edge:[3450,3600],targets:[[3560,416],[3650,416]], hits:[1,0,0,0,0]},
      {x:3820,face:-1,edge:[3780,3900],targets:[[3803,416],[3745,416]], hits:[1,0,0,0,0]},
      {x:3880,edge:[3800,3932],targets:[[3907,416],[3985,416]], hits:[1,0,0,0,0]},
      // 同一座高台下方的地面是連續的。前方仍可延伸至世界邊界。
      {x:4140,edge:[4060,WORLD_W],targets:[[4280,416],[4080,416],[4375,416],[4280,155]], hits:[1,1,1,0,0]},
      {x:4250,edge:[4170,WORLD_W],targets:[[4390,416],[4200,416],[4100,416],[4360,155]], hits:[1,1,0,0,0]},
      {x:4300,y:DEMO.platform.top,edge:[4220,4360],targets:[[4340,155],[4390,155],[4320,416]], hits:[1,0,0,0,0]},
    ];
    return landscape.map(({x,y=GROUND_Y,face=1,edge,targets,hits:expected},i)=>{
      place(x,y);
      s.hurtUntil=s.magicReadyAt=0;s.invulnUntil=Infinity;s.mana=100;
      hits.clear();
      mobs.forEach((m,j)=>put(m,...(targets[j]||[600,416])));
      s.startMagic(face);
      const cast=s.cast,spent=s.mana;
      if(!cast)throw Error('地裂未開始：'+x);
      frame(100);
      const windup=s.heroVisual.frame.name;
      frame(cast.release-s.time.now-1);
      const swing=s.heroVisual.frame.name,early=mobs.map(m=>m.getData('hp'));
      frame(2);
      const crack=s.quake, strike=s.heroVisual.frame.name;
      if(!crack)throw Error('落錘未生成裂縫：'+x);
      /* 觸地先凍結 60ms：姿勢停在著地格，傷害與裂痕都還沒開始 */
      const frozenHp=mobs.map(m=>m.getData('hp')),frozenPaths=crack.fx.commandBuffer.length;
      const worldPaused=s.physics.world.isPaused;
      frame(30);
      const stillFrozen=[s.heroVisual.frame.name,mobs.map(m=>m.getData('hp')).every((hp,j)=>hp===frozenHp[j]),crack.fx.commandBuffer.length===frozenPaths];
      frame(cast.freezeEnd-s.time.now+1);
      const resumed=!s.physics.world.isPaused;
      const pop=mobs[0].body.velocity.y;
      frame(150);
      const dark=crack.fx.commandBuffer.length>0;
      const within=p=>p.x>=edge[0]&&p.x<=edge[1];
      const clipped=crack.paths.every(({points,start})=>points.every(within)&&start>=0)&&crack.pit.every(within);
      const pitWidth=Math.max(...crack.pit.map(p=>p.x))-Math.min(...crack.pit.map(p=>p.x));
      const pathX=crack.paths.flatMap(({points})=>points.map(p=>p.x));
      const extent=[Math.min(...pathX),Math.max(...pathX)];
      const hold=s.heroVisual.frame.name;
      frame(170);
      const recover=s.heroVisual.frame.name;
      frame(60);
      const counts=mobs.map(m=>hits.get(m)||0);
      let rendering=null;
      if(i===0){
        let groundClears=0,debrisClears=0;
        const clearGround=crack.fx.clear,clearDebris=crack.debris.clear;
        crack.fx.clear=function(){groundClears++;return clearGround.call(this)};
        crack.debris.clear=function(){debrisClears++;return clearDebris.call(this)};
        frame(350);
        frame(450);
        frame(110);
        rendering=[groundClears,debrisClears,crack.fx.alpha<1];
        frame(300);
      }else if(i===1)dispatchEvent(new Event('blur'));
      else if(i===landscape.length-1)s.die();
      else resetBattleInput();
      return {spent,impact:s.motion.quake?.isNew?s.motion.quake.events.impact:null,frames:[windup,swing,strike,hold,recover],early,pop,stillFrozen,dark,clipped,pitWidth,
        edges:crack.edges,extent,edge,counts,expected,rendering,worldPaused,resumed,
        disposed:!crack.fx.active&&!crack.debris.active&&s.quake===null};
    });
  });
  assert.ok(result[0].pitWidth>=90&&result[0].pitWidth<=110);
  assert.deepEqual(result[0].rendering,[0,1,true]);
  for(const scenario of result){
    assert.equal(scenario.spent,50);
    /* 落錘格從動作資料讀：舊圖固定第 6 格，新圖為 events.impact */
    const impact=scenario.impact??6,f=scenario.frames;
    if(scenario.impact===null)assert.deepEqual(f,[4,4,6,6,7]);
    else assert.ok(f[0]<f[1]&&f[1]<impact&&f[2]===impact&&f[3]>=impact&&f[4]>=f[3],JSON.stringify([impact,f]));
    assert.deepEqual(scenario.stillFrozen,[impact,true,true],'觸地凍結期間姿勢、傷害、裂痕都不前進');
    assert.deepEqual(scenario.early,Array(5).fill(1000));
    assert.deepEqual(scenario.edges,scenario.edge);
    assert.deepEqual(scenario.extent,scenario.edge);
    assert.deepEqual(scenario.counts,scenario.expected,JSON.stringify(scenario));
    assert.ok(scenario.pop<=-300,'解凍後才震起 '+scenario.pop);
    assert.ok(scenario.worldPaused&&scenario.resumed,'60 ms 停格由場景時鐘管理：物理暫停後恢復');
    assert.ok(scenario.dark&&scenario.clipped&&scenario.disposed);
  }
});

test('飛行怪的地裂震起由物理步進計時，hitstop 後回到原高度', {timeout:90000}, async t=>{
  const p=await game(t,false,'builder');
  const trace=await p.evaluate(async()=>{
    const {s,place,frame,until}=driver;
    place(600);
    const target=s.mobs.getChildren().find(m=>m.getData('fly'));
    target.setPosition(780,420).setVelocity(0,0).setData({hp:1000,lockUntil:Infinity});
    target.body.enable=true;
    target.body.updateFromGameObject();
    const initialY=target.y,passes=[];
    for(let i=0;i<3;i++){
      target.setX(780).setVelocityX(0);
      target.body.updateFromGameObject();
      const y=target.y;
      s.launchQuake(1,s.hero.body);
      frame(1);
      const frozen0=s.physics.world.isPaused&&!s.quakeAir.has(target)&&target.y===y;
      frame(70); /* 60 ms 停格結束才結算震起 */
      const launched=s.quakeAir.has(target)&&target.body.velocity.y<=-300;
      frame(370);
      const frozen=frozen0;
      if(s.fxFrozen)await new Promise(resolve=>s.physics.world.once('resume',resolve));
      until(()=>!s.quakeAir.has(target));
      passes.push({launched,frozen,drift:target.y-initialY,gravity:target.body.allowGravity});
    }
    return passes;
  });
  for(const sample of trace){
    assert.ok(sample.launched&&sample.frozen&&!sample.gravity,JSON.stringify(sample));
    assert.ok(Math.abs(sample.drift)<1,JSON.stringify(sample));
  }
});

test('地裂命中 Boss 懸停高低兩端各一次，懸停持續且不擊退', {timeout:90000}, async t=>{
  const p=await game(t,false,'builder','battle');
  const result=await p.evaluate(()=>{
    const {s,place,frame}=driver;
    const boss=s.boss,body=boss.body;
    const dt=1000/60;
    s.tweens.getDelta=()=>dt;
    s.fxHitstop=()=>{};
    boss.setVisible(true).setData('hp',1000);
    body.enable=true;
    const hover=s.tweens.getTweensOf(boss)[0],damageBoss=s.damageBoss;
    let hits=0;
    s.damageBoss=(...args)=>{hits++;return damageBoss.apply(s,args)};
    const x=boss.x;
    place(x-200);
    const baseline=Array.from({length:180},()=>{
      frame(dt);
      return body.bottom;
    });
    const top=Math.min(...baseline),bottom=Math.max(...baseline);
    const hit=(holdAt)=>{
      s.mana=100;s.magicReadyAt=0;
      s.startMagic(1);
      const cast=s.cast;
      if(!cast)throw Error('地裂未開始');
      const hp=boss.getData('hp'),hitsBefore=hits,positions=[boss.y];
      frame(cast.freezeEnd-s.time.now+1);
      const first=boss.getData('hp'),at=body.bottom;
      const hurt=boss.anims.currentAnim.key==='boss-hurt';
      positions.push(boss.y);
      for(let i=0;i<42;i++){
        frame(dt);
        positions.push(boss.y);
      }
      return {hp,first,after:boss.getData('hp'),hits:hits-hitsBefore,at,holdAt,hurt,hovering:hover.isPlaying(),
        movedX:boss.x-x,vx:body.velocity.x,vy:body.velocity.y,gravity:body.allowGravity,
        travel:Math.max(...positions)-Math.min(...positions),
        maxStep:Math.max(...positions.slice(1).map((y,i)=>Math.abs(y-positions[i])))};
    };
    const ends=[top,bottom].map(edge=>{
      for(let i=0;i<180&&Math.abs(body.bottom-edge)>.025;i++)frame(dt);
      return hit(edge);
    });
    // 懸停資產或高度可變，另外覆蓋高於普通敵人 95px 判定的 Boss。
    hover.pause();
    const hoverHeight=119;
    boss.setY(boss.y+GROUND_Y-hoverHeight-body.bottom);
    body.updateFromGameObject();
    const higher=hit(GROUND_Y-hoverHeight);
    return {top,bottom,ground:GROUND_Y,ends,higher};
  });
  assert.ok(result.bottom-result.top>=10,JSON.stringify(result));
  assert.ok(result.ground-result.top<=130,JSON.stringify(result));
  for(const phase of [...result.ends,result.higher]){
    assert.ok(Math.abs(phase.at-phase.holdAt)<.25,JSON.stringify(phase));
    assert.ok(phase.first<phase.hp && phase.hurt,JSON.stringify(phase));
    assert.equal(phase.hits,1);
    assert.equal(phase.after,phase.first);
    assert.deepEqual([phase.movedX,phase.vx,phase.vy,phase.gravity],[0,0,0,false]);
  }
  for(const phase of result.ends){
    assert.ok(phase.hovering&&phase.travel>3&&phase.maxStep<.3,JSON.stringify(phase));
  }
});

for(const [job,hold] of [['builder','guard'],['appraiser','charge']]){
  test(job+' 職技電位觸發、恢復後持續、放開與失焦清除', {timeout:90000}, async t=>{
    const p=await game(t,false,job);
    await p.evaluate(()=>{
      const {s,frame,place,until}=driver;
      place(600);
      until(()=>s.time.now>s.weapon().cd);
      window.dashSounds=0;
      const sfx=playSfx;
      playSfx=(kind,...args)=>{if(kind==='dash')throw Error('按住型職技不該有衝刺聲');if(!s.cast&&kind===(S.job==='builder'?'gear-equip':'magicStart'))dashSounds++;return sfx(kind,...args)};
      s.fxHitstop=()=>{};
      s.attack();
      if(!s.atkPoseUntil)throw Error('普攻未開始');
    });
    await p.keyboard.down('x');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,frame,until}=driver;
      frame();
      const blocked=[!s.dash,dashHint.textContent];
      until(()=>s.dash?.hold);
      for(let i=0;i<31;i++)frame(100);
      return [...blocked,s.dash?.hold,dashSounds,tDash.classList.contains('cooling')];
    }),[true,'',hold,1,false]);

    await p.keyboard.press('Space');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,frame,until}=driver;
      frame();
      const jumping=!s.dash && s.hero.body.velocity.y<0;
      until(()=>s.dash?.hold);
      return [jumping,s.dash?.hold,dashSounds];
    }),[true,hold,1]);

    await p.keyboard.down('ArrowLeft');
    await p.keyboard.press('z');
    await p.keyboard.up('ArrowLeft');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,until}=driver;
      const attacking=!s.dash&&s.time.now<s.atkPoseUntil;
      const attackFace=s.atkPoseFace;
      until(()=>s.dash?.hold);
      return [attacking,attackFace,s.dash?.hold,s.face,dashSounds];
    }),[true,-1,hold,-1,1]);

    await p.keyboard.press('c');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,frame,until}=driver;
      frame();
      const casting=!!s.cast&&!s.dash;
      until(()=>s.dash?.hold);
      frame(200);
      return [casting,s.dash?.hold,dashSounds];
    }),[true,hold,1]);

    await p.keyboard.up('x');
    assert.equal(await p.evaluate(()=>!driver.s.dash),true);
    await p.keyboard.press('Space');
    await p.evaluate(()=>{const {s,until}=driver;until(()=>s.hero.body.velocity.y<0)});
    await p.keyboard.down('x');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,frame,until}=driver;
      frame();
      const airborne=!s.dash&&s.hero.body.velocity.y<0;
      until(()=>s.dash?.hold);
      return [airborne,s.dash?.hold,dashSounds];
    }),[true,hold,2]);
    await p.evaluate(()=>dispatchEvent(new Event('blur')));
    await p.keyboard.down('x'); // 瀏覽器自動重複，仍需放開才算新按下。
    assert.equal(await p.evaluate(()=>{driver.frame(500);return driver.s.dash}),null);
    await p.keyboard.up('x');

    await p.evaluate(()=>{
      const {s,place}=driver;
      place(700);
      s.invulnUntil=0;
      s.hurtHero(5,s.hero.x+12);
    });
    await p.keyboard.down('x');
    assert.deepEqual(await p.evaluate(()=>{
      const {s,frame,until}=driver;
      frame();
      const hurt=!s.dash&&s.time.now<s.hurtUntil;
      until(()=>s.dash?.hold);
      return [hurt,s.dash?.hold,dashSounds];
    }),[true,hold,3]);
    await p.evaluate(()=>{openSettings();closeSettings();driver.frame(200)});
    assert.equal(await p.evaluate(()=>driver.s.dash),null);
    await p.keyboard.up('x');
  });
}

test('鐵壁按住時若被打斷連段，受傷後直接恢復且不補揮', {timeout:90000}, async t=>{
  const p=await game(t,false,'builder');
  await p.evaluate(()=>{
    const {s,place,until}=driver;
    place(600);
    until(()=>s.time.now>s.weapon().cd);
    s.fxHitstop=()=>{};
  });
  await p.keyboard.down('x');
  assert.deepEqual(await p.evaluate(()=>{
    const {s,h,frame,until}=driver;
    until(()=>s.dash?.hold==='guard');
    s.attack();
    s.attack();
    until(()=>s.comboStage===1);
    s.attack(); /* 第三下已排隊時挨打（v58 起重擊揮出中多按的本來就不記） */
    const seq=s.atkSeq,buffered=s.comboQueued&&s.comboStage===1;
    const hp=s.hp;
    s.hurtHero(5,h.x+50);
    const cleared=s.atkBufferUntil===0&&!s.comboQueued;
    until(()=>s.time.now>=s.hurtUntil&&h.body.blocked.down);
    frame();
    const resumed=s.dash?.hold==='guard';
    frame(900);
    return [buffered,hp-s.hp,cleared,resumed,s.dash?.hold,seq===s.atkSeq];
  }),[true,5,true,true,'guard',true]);
  await p.keyboard.up('x');
});

test('觸控拖出按鍵範圍仍持續鐵壁，pointercancel 清除短按保留', {timeout:90000}, async t=>{
  const p=await game(t,true,'builder');
  const touch=await p.context().newCDPSession(p);
  const point=await p.locator('#tDash').boundingBox();
  const x=Math.round(point.x+point.width/2),y=Math.round(point.y+point.height/2);
  const send=(type,touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[{x,y,id:1}]);
  assert.ok(await p.evaluate(()=>{driver.frame();return driver.s.dash?.hold==='guard'}));
  await send('touchMove',[{x:x-95,y:y-75,id:1}]);
  assert.ok(await p.evaluate(()=>{driver.frame(400);return driver.s.dash?.hold==='guard'&&BattleInput.dash}));
  await send('touchEnd',[]);
  assert.ok(await p.evaluate(()=>!driver.s.dash&&!BattleInput.dash));
  await send('touchStart',[{x,y,id:1}]);
  assert.ok(await p.evaluate(()=>{driver.frame();return driver.s.dash?.hold==='guard'}));
  await send('touchCancel',[]);
  await p.waitForFunction(()=>!BattleInput.dash);
  assert.ok(await p.evaluate(()=>{driver.frame();return !driver.s.dash&&!BattleInput.dash}));
});

test('爆衝按住只衝一次，動作尾端再按可接下一次', {timeout:90000}, async t=>{
  const p=await game(t);
  await p.keyboard.down('x');
  assert.deepEqual(await p.evaluate(()=>{
    const {s,frame,h}=driver;
    const start=h.x;
    for(let i=0;i<24;i++)frame(100);
    return [Math.round(h.x-start),s.dash,tDash.style.getPropertyValue('--cd-pct')];
  }),[200,null,'0%']);
  await p.keyboard.up('x');
  await p.keyboard.press('x');
  const startAt=await p.evaluate(()=>{driver.frame();return driver.s.dash.startedAt});
  await p.keyboard.press('x');
  assert.ok(await p.evaluate(start=>{
    const {s,frame,until}=driver;
    until(()=>s.dash?.startedAt>start);
    return s.dash.startedAt-start<=1000/240*76+1000/60;
  },startAt));
});

test('地裂時鐘：長幀跨過落地與停格、停格中輸入排隊、受擊不中斷', {timeout:90000}, async t=>{
  const p=await game(t,false,'builder');
  const r=await p.evaluate(()=>{
    const {s,place,frame}=driver;
    const mobs=s.mobs.getChildren();
    const arm=(front=60)=>{
      s.cast=null;s.hero.body.setVelocity(0,0);
      place(1000);
      s.hurtUntil=s.magicReadyAt=s.atkPoseUntil=0;s.invulnUntil=0;s.mana=100;s.hp=s.maxHp||s.hp;
      s.clearAttacks();s.comboStage=-1;s.comboQueued=false;s.atkBufferUntil=s.jumpBufferUntil=0;s.jumpPhase=null;s.cast=null;
      mobs.forEach((m,i)=>{
        m.setPosition(i===0?1000+front:600,416).setData({hp:1000,lockUntil:Infinity});
        m.body.updateFromGameObject();m.body.moves=false;m.body.enable=true;
      });
    };
    const out={};
    /* 1. 390 ms → 500 ms 一個長幀：落地、60 ms 停格、傷害都在同一個時鐘結算，物理不能還卡在停格 */
    arm();
    s.startMagic(1);
    const cast=s.cast,startup=cast.startup;
    frame(startup-10);
    out.before=mobs[0].getData('hp');
    frame(110);
    out.long={hp:mobs[0].getData('hp'),paused:s.physics.world.isPaused,freeze:!!s.quakeFreeze,
      quake:!!s.quake,started:s.quake?.start!=null,t:s.cast?.t};
    /* 2. 停格中的攻擊／跳躍排隊（怪放遠，避免被碰撞受傷干擾） */
    arm(900);
    s.startMagic(1);
    frame(s.cast.startup+5);
    out.frozen={freeze:!!s.quakeFreeze,paused:s.physics.world.isPaused};
    BattleInput.attackTap=true;frame(10);
    BattleInput.jumpTap=true;frame(10);
    out.queued={atk:s.atkBufferUntil>s.time.now,jump:s.jumpBufferUntil>s.time.now};
    const end=s.cast.end;
    while(s.cast&&s.time.now<end+400)frame(16);
    for(let i=0;i<20&&!(s.comboStage>=0||s.attacks.some(a=>a.melee));i++)frame(16);
    out.after={atk:s.comboStage>=0||s.attacks.length>0,castDone:!s.cast};
    /* 3. v60 落地前受擊：扣血但招式照樣砸下去、照常結算 */
    arm();
    s.startMagic(1);
    frame(s.cast.startup-80);
    s.hurtHero(8,s.hero.x+40);
    const hp0=mobs[0].getData('hp'),kept=!!s.cast;
    frame(300);frame(300);
    out.armored={kept,hp:hp0===1000&&mobs[0].getData('hp')<1000,paused:!!s.quakeFreeze};
    /* 4. 錘頭已落地再受擊：照常結算 */
    arm();
    s.startMagic(1);
    frame(s.cast.startup+5);
    s.hurtHero(8,s.hero.x+40);
    frame(200);frame(200);
    out.settle={hp:mobs[0].getData('hp')<1000,paused:!!s.quakeFreeze,freeze:!!s.quakeFreeze};
    return out;
  });
  assert.equal(r.before,1000);
  assert.ok(r.long.hp<1000,'長幀後傷害已結算 '+JSON.stringify(r.long));
  assert.ok(!r.long.paused&&!r.long.freeze&&r.long.started,'停格已在同一幀走完，物理不可仍卡在停格 '+JSON.stringify(r.long));
  assert.ok(r.frozen.freeze&&r.frozen.paused);
  assert.ok(r.queued.atk&&r.queued.jump,'停格中輸入排隊 '+JSON.stringify(r.queued));
  assert.ok(r.after.atk&&r.after.castDone,'收招後接上排隊的攻擊 '+JSON.stringify(r.after));
  assert.ok(r.armored.kept&&r.armored.hp&&!r.armored.paused,'落地前受擊不中斷 '+JSON.stringify(r.armored));
  assert.ok(r.settle.hp&&!r.settle.paused&&!r.settle.freeze,'落地後受擊仍結算 '+JSON.stringify(r.settle));
});

test('地裂停格到最後一刻的鍵盤與觸控輸入都排隊，暫停後不自動補打', {timeout:90000}, async t=>{
  const p=await game(t,false,'builder');
  const r=await p.evaluate(()=>{
    const {s,place,frame}=driver;
    s.mobs.getChildren().forEach(m=>{m.body.enable=false});
    const arm=phase=>{
      resetBattleInput();resetSceneKeys();place(600);
      s.hurtUntil=s.magicReadyAt=s.atkPoseUntil=0;s.invulnUntil=Infinity;s.mana=100;s.lastAtk=-Infinity;
      s.clearAttacks();s.comboStage=-1;s.cast=null;
      s.startMagic(1);frame(s.cast.startup+phase);
      return !!s.quakeFreeze;
    };
    const press={
      鍵盤攻擊:()=>s.attack(),觸控攻擊:()=>{BattleInput.attackTap=true},
      鍵盤跳躍:()=>{s.kbJumpTap=true},觸控跳躍:()=>{BattleInput.jumpTap=true}};
    const rows=[];
    for(const [name,fn] of Object.entries(press))for(const [phase,dt] of [[5,10],[55,16]]){
      const frozen=arm(phase),seq=s.atkSeq;
      fn();frame(dt);
      let vy=0;
      for(let i=0;i<60;i++){frame(16);vy=Math.min(vy,s.hero.body.velocity.y)}
      rows.push({name,phase,frozen,ok:name.includes('攻擊')?s.atkSeq===seq+1:vy<-100});
    }
    arm(5);const seq=s.atkSeq;
    BattleInput.attackTap=true;frame(10);
    const queued=s.atkBufferUntil>s.time.now;
    resetBattleInput();resetSceneKeys(); /* 暫停、失焦走的清理 */
    for(let i=0;i<60;i++)frame(16);
    const after=s.atkSeq-seq;
    /* v60 停格最後一刻按跳、接著受擊：招式不中斷，收招後照樣起跳 */
    arm(55);BattleInput.jumpTap=true;frame(16);
    const jumpQueued=s.jumpBufferUntil>s.time.now;
    s.invulnUntil=0;s.hurtHero(1,s.hero.x+20);
    let kept=!!s.cast,jumped=false;
    for(let i=0;i<60;i++){frame(16);jumped||=s.hero.body.velocity.y < -400}
    kept&&=jumped;
    /* 沒在施法時排隊的跳躍遇到受擊就作廢，受擊後不會自己起跳 */
    arm(55);for(let i=0;i<60;i++)frame(16);
    s.jumpBufferUntil=s.time.now+600;
    s.invulnUntil=0;s.hurtHero(1,s.hero.x+20);
    let launched=false;
    // 受擊彈起只有 -240 px/s，這裡檢查是否誤發人形起跳。
    for(let i=0;i<60;i++){frame(16);launched||=s.hero.body.velocity.y < -400}
    return {rows,queued,after,jumpQueued,kept,launched};
  });
  for(const row of r.rows)assert.ok(row.frozen&&row.ok,JSON.stringify(row));
  assert.ok(r.queued);
  assert.equal(r.after,0,'暫停清理後不可自動打出排隊的攻擊');
  assert.ok(r.jumpQueued&&r.kept,'施放中受擊不影響排隊的跳躍 '+JSON.stringify([r.jumpQueued,r.kept]));
  assert.ok(!r.launched,'受擊後不可用先前排隊的輸入起跳');
});
