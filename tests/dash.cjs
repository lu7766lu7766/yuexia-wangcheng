const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function game(t, mobile = false) {
  const browser = await chromium.launch(process.env.PW_CHROME ?
    { executablePath: process.env.PW_CHROME } : { channel: 'chrome' });
  t.after(() => browser.close());
  const p = await browser.newPage({
    serviceWorkers: 'block', hasTouch: mobile, isMobile: mobile,
    viewport: mobile ? {width: 844, height: 390} : {width: 1280, height: 720},
  });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  await p.goto('http://localhost/');
  await p.evaluate(async mobile => {
    await showSelect();
    pickJob('mechanic'); // 移速最高，原版可直接跳過斷橋
    S.tutorialDone = !mobile;
    S.calmMode = !mobile;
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
      until(() => b.blocked.down && !s.dash && s.time.now >= s.dashReadyAt, 100);
    };
    const tap = (dt) => {
      BattleInput.dashTap = s.dashDirection();
      frame(dt);
    };
    window.driver = {s, h, b, frame, until, place, tap};
  }, mobile);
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
          samples.push([s.dash.phase, v.scaleY, v.y, b.bottom, b.width, b.height,
            v.displayOriginY === pose[1][2 * v.frame.name + 1], v.flipX, h.x]);
          frame(dt);
        }
        BattleInput.axisX = 0;
        return {face, samples, done: !s.dash, distance: h.x - start, mana: s.mana - mana};
      }, hz);
      const label = JSON.stringify({hz, side, result});
      assert.equal(result.face, side, label);
      assert.ok(result.done && result.samples.length, label);
      assert.ok(Math.abs(result.distance - side * 96) < .001, label);
      assert.equal(result.mana, 0);
      const samples = result.samples;
      if (hz >= 30) assert.deepEqual([...new Set(samples.map(row => row[0]))], [0,1,2,3,4]);
      assert.equal(new Set(samples.map(row => row[1])).size, 1);
      for (const row of samples) assert.deepEqual(row.slice(2, 8), [470,470,42,74,true,side < 0]);
    }
  }
});

test('觸控版面、搖桿指定方向、冷卻、按住與取消、減少動態及選用教學', {timeout: 90000}, async t => {
  const p = await game(t, true);
  for (const [width, height] of [[844,390],[740,360]]) {
    await p.setViewportSize({width, height});
    const layout = await p.evaluate(() => {
      const buttons = [...document.querySelectorAll('.skill')];
      const bounds = buttons.map(b => b.getBoundingClientRect());
      const clear = bounds.every((r, i) => {
        const hit = document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
        return buttons[i].contains(hit) && r.left >= 0 && r.right <= innerWidth &&
          r.bottom < innerHeight && bounds.every((q, j) =>
            i === j || r.bottom <= q.top || q.bottom <= r.top || r.right <= q.left || q.right <= r.left);
      });
      const dash = document.querySelector('#tDash').getBoundingClientRect();
      return [clear, buttons.length, dash.width, dash.height];
    });
    assert.deepEqual(layout.slice(0, 2), [true, 6]);
    assert.ok(Math.min(...layout.slice(2)) >= 48);
  }
  await p.locator('#tDash').tap();
  const first = await p.evaluate(() => {
    const {s, h, frame, until} = driver;
    frame();
    const cd = s.dashReadyAt, start = s.time.now;
    until(() => s.dash?.phase === 2);
    const ghosts = s.fxGhosts.filter(g => g.active).length;
    until(() => !s.dash);
    return [cd === start + 900, h.x, ghosts, s.tutStep, tDash.classList.contains('cooling'), tDash.ariaLabel];
  });
  assert.deepEqual(first, [true,396,2,0,true,'閃避冷卻中']);
  await p.locator('#tDash').tap();
  assert.deepEqual(await p.evaluate(() => {
    const {s,h,frame,until} = driver;
    frame();
    until(() => s.time.now >= s.dashReadyAt);
    return [s.dash,h.x,tDash.style.getPropertyValue('--cd-pct'),tDash.ariaLabel];
  }), [null,396,'0%','閃避']);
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
    const face = s.face, end = s.dashReadyAt + 100;
    until(() => s.dash?.phase === 2);
    const ghost = s.fxGhosts.some(g => g.active);
    until(() => s.time.now > end);
    send(tDash, 'pointerup', 3);
    return [cancelled,face,h.x,ghost,s.fxReduced,s.tutStep];
  });
  assert.deepEqual(result,[true,-1,300,false,true,0]);
});

test('三段攻擊保留動作鎖和武器冷卻，閃避期間不排隊跳躍、攻擊或變身', {timeout: 90000}, async t => {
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
      stages.push([s.comboStage, s.atkSeq === seq, s.dash, s.dashReadyAt]);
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
    const end = [active, s.atkSeq === seq, s.comboStage, s.lastAtk === last, s.hero.y, s.jumpLaunchAt, s.form];
    s.attack();
    return [stages, end, s.comboStage];
  });
  assert.deepEqual(trace, [[[0,true,null,0],[1,true,null,0],[2,true,null,0]],
    [true,true,-1,true,470,0,'人'],0]);
});

test('起手即免傷，240 ms 可受傷，受傷硬直無法閃避，原保護不縮短', {timeout: 90000}, async t => {
  const p = await game(t);
  const result = await p.evaluate(async () => {
    const {s,h,b,frame,until,tap} = driver;
    const startHp = s.hp;
    tap();
    const start = s.time.now, cd = s.dashReadyAt;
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
    // 隔離硬直條件，排除尚未著地與冷卻造成的假陽性。
    s.dashReadyAt = 0;
    h.setPosition(300, GROUND_Y).setVelocity(0,0);
    s.syncHeroBody();
    tap();
    const stunned = [b.blocked.down, s.time.now < s.hurtUntil, s.dash];
    until(() => s.time.now >= s.hurtUntil);
    tap();
    return [hits,cd === start + 900,ended,stunned,!!s.dash,protection === start + 240 + 900,s.invulnUntil === protection];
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
      place(kind === '閃後跳' ? DEMO.bridgeCheckpoint - 96 : DEMO.bridgeCheckpoint);
      const previousRescue = s.suppressLandUntil;
      let max = h.x, low = h.y;
      const track = () => {max = Math.max(max,b.center.x); low = Math.max(low,b.bottom)};
      s.physics.world.on('worldstep',track);
      if (kind === '霧') s.transform('霧');
      else if (kind !== '跑跳') {
        tap(dt);
        if (!s.dash) throw Error('橋頭閃避未起動');
        until(() => !s.dash,dt);
      }
      if (kind === '跑跳' || kind === '閃後跳') {
        BattleInput.axisX = 1;
        BattleInput.jump = true;
        until(() => h.y < GROUND_Y - 60, dt);
        const previous = s.dashReadyAt;
        tap(dt);
        if (s.dash || s.dashReadyAt !== previous) throw Error('空中閃避');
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
      S.relicOverride[key] = true;
      s.transform(form);
      const cd = s.dashReadyAt;
      tap();
      if (s.dash || s.dashReadyAt !== cd || s.form !== form) throw Error('變身中誤啟動');
      BattleInput.axisX = 1;
      until(() => !s.autoForm && b.blocked.down && h.x > DEMO.bridgeGap[1], 1000/30, form);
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

test('高速閃避仍受柵欄、地板、高台、世界邊界、房門與封印限制', {timeout: 90000}, async t => {
  const p = await game(t);
  const trace = await p.evaluate(() => {
    const {s,h,b,place,frame,until,tap} = driver;
    const trials = [];
    for (const [x,dir,y] of [[3850,1,470],[4050,-1,470],[80,-1,470],[4320,1,470],[4190,1,210]]) {
      place(x,y);
      s.face = dir;
      tap();
      if (!s.dash) throw Error('閃避未起動 '+x);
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
    for (const id of ['pro-02','boss']) {
      const door = s.doorSprites.find(d => d.id === id);
      place(door.x-96);
      tap();
      until(() => !s.dash);
      s.tryEnterDoor();
      doors.push([s.nearDoor?.id,roomUnlock(id).open,canResumeExplore(),hasSeal(),tutorialMsg.textContent.includes('🔒')]);
    }
    return [trials,doors];
  });
  assert.deepEqual(trace, [[[false,3911,470],[false,3989,470],[false,36,470],[false,4364,470],[false,4286,210]],
    [['pro-02',false,true,false,true],['boss',false,true,false,true]]]);
});
