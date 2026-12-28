require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const baseline = process.env.V47_BASELINE;
const shots = process.env.V47_SHOTS;
async function game(t, mobile = false) {
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const p = await browser.newPage({
    serviceWorkers: 'block', hasTouch: mobile, isMobile: mobile, reducedMotion: 'no-preference',
    viewport: mobile ? {width: 844, height: 390} : {width: 1170, height: 540},
  });
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const original = baseline && path.join(baseline, name);
    return route.fulfill({path: original && fs.existsSync(original) ? original : path.join(__dirname, '..', name)});
  });
  await p.goto('http://localhost/');
  await p.evaluate(() => { FOES.off=true; S.tutorialDone=true; startGame(); });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down);
  await p.evaluate(() => {
    phaserGame.loop.sleep();
    const s = battleScene, h = s.hero, b = h.body;
    const dt = 1000/120;
    let now = s.time.now;
    const step = (frames = 1) => {
      for(let i=0;i<frames;i++)phaserGame.step(now += dt, dt);
    };
    const place = (x, y = GROUND_Y) => {
      h.setPosition(x,y).setVelocity(0,0);
      s.syncHeroBody();
      s.cameras.main.centerOnX(x);
      step(2);
    };
    step(60);
    window.feel = {s,h,b,dt,step,place};
  });
  return p;
}

test('v47 跳躍首幀離地、普通全跳不震；跑步反打當下方向、近戰限速與取消窗', {timeout: 90000}, async t => {
  const p = await game(t);
  await p.keyboard.down('Space');
  const jump = await p.evaluate(() => {
    const {s,b,dt,step} = feel;
    let launches = 0, height = 0, air = 0, shakes = 0;
    s.fxShake = () => { shakes++; };
    const ground = b.bottom;
    do { step(); launches++; } while (b.velocity.y >= 0 && launches < 15);
    const launchVelocity = b.velocity.y;
    do {
      step(); air++;
      height = Math.max(height, ground - b.bottom);
    } while (!b.blocked.down && air < 180);
    step(2);
    return {firstFrameLaunch: launches === 1, delayMs: Math.round((launches-1)*dt),
      launchVelocity, height: Math.round(height*10)/10, airMs: Math.round(air*dt), shakes};
  });
  await p.keyboard.up('Space');
  const fall = await p.evaluate(() => {
    const {s,b,h,step,place} = feel;
    place(4200, DEMO.platform.top);
    step(4);
    const onPlatform = b.blocked.down && Math.abs(b.bottom-DEMO.platform.top)<1;
    let shakes=0;
    s.fxShake=()=>{shakes++};
    // 從高台側緣走出，沿原本地面下落 260 px。
    h.setPosition(DEMO.platform.x1-27,DEMO.platform.top).setVelocity(0,0);
    s.syncHeroBody();
    step(112);
    const landed = Math.abs(b.bottom-GROUND_Y)<1;
    place(500);
    return {onPlatform,landed,shakes};
  });
  await p.keyboard.down('ArrowRight');
  await p.evaluate(() => feel.step(35));
  await p.keyboard.up('ArrowRight');
  await p.keyboard.down('ArrowLeft');
  await p.keyboard.press('z');
  const attack = await p.evaluate(() => {
    const {s,b,step} = feel;
    const face = s.attacks.at(-1)?.face;
    const before = {facing: s.face, velocity: b.velocity.x};
    step();
    return {face, before, vx: b.velocity.x, speed:s.cfg.stats.speed*80, lunge:!!s.lunge};
  });
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.down('ArrowRight');
  const combo = await p.evaluate(() => {
    const {s,step} = feel;
    step(2);
    const locked = s.face;
    const sample = () => [tAtk.classList.contains('cooling'),tAtk.classList.contains('combo-ready'),
      tAtk.getAttribute('aria-label'),tAtk.style.getPropertyValue('--cd-pct')];
    const initial = sample();
    for(let i=0;i<120&&s.time.now<s.comboCancelAt;i++)step();
    return {locked,initial,ready:sample()};
  });
  await p.keyboard.press('z');
  const nextFace = await p.evaluate(() => [feel.s.comboStage,feel.s.atkPoseFace]);
  await p.keyboard.up('ArrowRight');
  console.log(JSON.stringify({jump,fall,attack,combo,nextFace}));
  if(baseline)return;
  assert.equal(jump.firstFrameLaunch, true);
  assert.ok(jump.launchVelocity < 0);
  assert.ok(jump.height>=150 && jump.height<=185, JSON.stringify(jump));
  assert.ok(jump.airMs>=760 && jump.airMs<860, JSON.stringify(jump));
  assert.equal(jump.shakes,0);
  assert.deepEqual(fall,{onPlatform:true,landed:true,shakes:1});
  assert.equal(attack.face,-1);
  assert.equal(attack.before.facing,-1);
  assert.equal(attack.before.velocity, 0, 'v49 地面普攻起手瞬間速度歸零');
  assert.equal(attack.vx, 0, 'v49 地面普攻期間不可水平移動');
  assert.equal(attack.lunge,false);
  assert.equal(combo.locked,-1);
  assert.equal(combo.initial[0],true);
  assert.deepEqual(combo.ready,[false,true,'攻擊，可接下一段','0%']);
  assert.deepEqual(nextFace,[1,1]);

  // 暫停期間舊計時器不能恢復物理，重開場景也不能誤改新世界。
  const timers = await p.evaluate(async () => {
    const {s,step} = feel;
    s.fxHitstop(60);
    const froze = s.physics.world.isPaused && !!s.fxFreezeTimer;
    openTools('map');step();
    const frozenAfterPause=s.fxFrozen;
    let resumed=0;
    const resume=s.physics.world.resume.bind(s.physics.world);
    s.physics.world.resume=()=>{resumed++;return resume()};
    await new Promise(resolve=>setTimeout(resolve,100));
    return [froze,frozenAfterPause,s.fxFreezeTimer,resumed];
  });
  assert.deepEqual(timers,[true,false,null,0]);
  const shutdown = await p.evaluate(async () => {
    const {s,step} = feel;
    closeTools();step();
    s.fxHitstop(60);
    phaserGame.scene.stop('Explore');step();
    const clean = !s.fxFrozen && s.fxFreezeTimer===null;
    await new Promise(resolve=>setTimeout(resolve,100));
    return [clean,s.fxFreezeTimer];
  });
  assert.deepEqual(shutdown,[true,null]);
});

test('v47 50%／70% 手機輸入與浮動底座、觸控出招鎖向、鏡頭前視', {timeout: 90000}, async t => {
  const p = await game(t, true);
  const joy = await p.evaluate(() => {
    const {s,b,step} = feel;
    const zone = $('joyZone'), base = $('joyBase');
    const center = () => { const r=base.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]; };
    const [homeX,homeY] = center();
    function send(type,x,y){
      zone.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:y}));
    }
    send('pointerdown',145,270);
    const [x,y]=center(), r=Math.max(34,Math.min(52,base.offsetWidth/2))*TouchLayout.scaleOf('joy');
    const sample = fraction => {
      send('pointermove',x+fraction*r,y);
      step(22);
      return Math.round(b.velocity.x/(s.cfg.stats.speed*80)*1000)/1000;
    };
    const half=sample(.5), full=sample(.7);
    send('pointermove',x+2*r,y);
    const shifted=Math.round(center()[0]-x);
    send('pointermove',x+r,y);
    const returnedAxis=BattleInput.axisX;
    send('pointerup',x+r,y);
    const restored=Math.hypot(center()[0]-homeX,center()[1]-homeY)<1;
    return {half,full,shifted,returnedAxis,restored};
  });
  const touchFace = await p.evaluate(() => {
    const {s,b,step,place} = feel;
    place(870); /* 避開門：v91 起站在門前按攻擊會進門 */
    s.face=1;b.setVelocityX(100);
    BattleInput.axisX=-1;
    const attack=$('tAtk');
    for(const type of ['pointerdown','pointerup']){
      attack.dispatchEvent(new PointerEvent(type,{pointerId:2,pointerType:'touch',bubbles:true,cancelable:true}));
    }
    BattleInput.axisX=0;step();
    return s.atkPoseFace;
  });
  await p.evaluate(() => {
    const {s,place,step}=feel;
    step(100);
    place(1320);
    s.face=1;
    step(165);
  });
  const vision = side => p.evaluate(side => {
    const {s,h}=feel, c=s.cameras.main;
    const left=h.x-c.worldView.left, right=c.worldView.right-h.x;
    return {front:Math.round(side>0?right:left), back:Math.round(side>0?left:right), offset:Math.round(c.followOffset.x)};
  },side);
  const right = await vision(1);
  if(shots && !baseline)await p.screenshot({path:path.join(shots,'lookahead-right.png')});
  await p.evaluate(() => { feel.s.face=-1; feel.step(165); });
  const left = await vision(-1);
  if(shots && !baseline)await p.screenshot({path:path.join(shots,'lookahead-left.png')});
  await p.evaluate(() => { feel.place(590); feel.s.face=1; feel.step(165); });
  if(shots && !baseline)await p.screenshot({path:path.join(shots,'recommended-door.png')});
  const edges = await p.evaluate(() => {
    const {s,place,step}=feel, c=s.cameras.main;
    place(36);s.face=-1;step(165);
    const left=c.worldView.left;
    place(WORLD_W-36);s.face=1;step(165);
    return [left,c.worldView.right,WORLD_W];
  });
  console.log(JSON.stringify({joy,touchFace,right,left,edges}));
  if(baseline)return;
  assert.ok(joy.half>=.55 && joy.half<1,JSON.stringify(joy));
  assert.equal(joy.full,1);
  assert.ok(joy.shifted>=45);
  assert.equal(joy.returnedAxis,0);
  assert.equal(joy.restored,true);
  assert.equal(touchFace,-1);
  for(const view of [right,left]){
    assert.ok(view.front>view.back+120,JSON.stringify(view));
    assert.ok(Math.abs(view.offset)>=100 && Math.abs(view.offset)<=120);
  }
  assert.ok(edges[0]>=0 && edges[1]<=edges[2], JSON.stringify(edges));
});
