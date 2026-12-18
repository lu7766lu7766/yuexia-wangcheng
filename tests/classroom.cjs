const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function classroom(t, query = '') {
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({serviceWorkers: 'block'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost') return route.abort();
    return route.fulfill({path: path.join(__dirname, '..', url.pathname === '/' ? 'index.html' : url.pathname)});
  });
  await page.goto('http://localhost/' + query);
  await page.waitForFunction(() => preloadState.done);
  t.after(() => assert.deepEqual(errors, []));
  return page;
}

test('選角切換六款外觀時，首幀使用已預載立繪', async t => {
  const p = await classroom(t);
  const refetches = [];
  p.on('request', req => {if(req.url().includes('/portrait-'))refetches.push(req.url())});
  await p.click('[onclick="showSelect()"]');
  for(const [width,height] of [[740,360],[1280,720]]){
    await p.setViewportSize({width,height});
    for(const gender of ['男版','女版']){
      for(const job of ['builder','mechanic','appraiser']){
        const view = await p.evaluate(async ({gender,job}) => {
          pickGender(gender);pickJob(job);
          await new Promise(requestAnimationFrame);
          const portraits = Array.from(document.querySelectorAll('.portrait-art'));
          const visible = portraits.filter(el=>el.getBoundingClientRect().height>0);
          return [portraits.length,visible.length>0,portraits.every(el=>el.complete&&el.naturalWidth>0),
            document.querySelector('#heroPreview img').dataset.art];
        },{gender,job});
        assert.deepEqual(view,[4,true,true,job+(gender==='男版'?'-m':'-f')]);
      }
    }
  }
  assert.deepEqual(refetches,[]);
});

test('課堂封印不可繞過五房，獎勵不記到學生，匯入後不重領', async t => {
  const p = await classroom(t);
  assert.deepEqual(await p.evaluate(() => {
    showMap();showBoss();bossHit(10,'測試');bossSubmit();
    return [$('bossTab').disabled, $('view-boss').classList.contains('hidden'), S.boss, S.bossSubmit];
  }), [true,true,100,null]);
  assert.deepEqual(await p.evaluate(() => {
    endBattle({kills:2, bossDown:true, hearts:0, reason:'測試'});
    return [S.log, S.exp, S.moonShards];
  }), [[],{},2]);
  await p.evaluate(() => {
    for (const room of ROOMS) {openRoom(room.id);finishRoom(false)}
    showBoss();bossHit(10,'全班');bossSubmit();
    $('clueIn').value = '<b>猜測</b> | "甲,乙"';addClue();
  });
  const state = () => p.evaluate(() => [S.boss,hasSeal(),S.moonShards,S.lit.length,S.equipment.length,S.clues,$('clues').childElementCount]);
  const expected = [0,true,10,5,5,['<b>猜測</b> | "甲,乙"'],0];
  assert.deepEqual(await state(),expected);
  const [file] = await Promise.all([p.waitForEvent('download'),p.evaluate(() => exportCSV())]);
  await p.evaluate(() => {localStorage.clear();localStorage.setItem('wangcheng-muted','1')});
  await p.reload();
  await p.setInputFiles('#csvFile',await file.path());
  await p.waitForFunction(() => S.bossSubmit?.done);
  assert.deepEqual(await state(),expected);
  await p.evaluate(() => {bossUndoSubmit();bossSubmit()});
  assert.deepEqual(await state(),expected);
  assert.equal(await p.evaluate(() => muted),true);
});

test('分班、首次開口、上限、援軍、跳過卡和本堂抽籤', async t => {
  const p = await classroom(t);
  const result=await p.evaluate(() => {
    startGameWithoutScene();
    function startGameWithoutScene(){
      enterExplore=()=>{};
      $('cls').value='甲';$('seatMin').value=3;$('seatMax').value=4;startGame();
    }
    openRoom('pro-01');rollDice();
    const n=rolledSeat,other=7-n;
    summon();$('allySeat').value=n;confirmAlly();
    const invalid=S.log.length;
    $('allySeat').value=other;confirmAlly();confirmAlly();
    const granted=[S.exp[n],S.exp[other],S.log.length];
    rollDice();skipCard();rollDice();
    const exhausted=[S.used.length,rolledSeat];
    newLesson();$('expSeat').value=n;addExp(2,'開口回答');
    const first=S.exp[n];
    for(let i=0;i<6;i++)addExp(2,'開口回答');
    $('expSeat').value=99;addExp(1,'表態');
    const total=S.exp[n];
    $('cls').value='乙';$('seatMin').value=11;$('seatMax').value=20;startGame();
    return {invalid,granted,exhausted,first,total,
      logs:S.classes['甲'].log.map(row=>row[5]),skipped:S.classes['甲'].skipped.length,
      classA:[S.classes['甲'].seatMin,S.classes['甲'].seatMax],classB:[S.seatMin,S.seatMax,S.exp,S.used,currentRoom]};
  });
  assert.deepEqual(result,{invalid:0,granted:[2,2,2],exhausted:[2,null],first:5,total:12,
    logs:[2,2,3,2,2,2,1],skipped:1,classA:[3,4],classB:[11,20,{},[],null]});
});

test('一鍵狼低幀掃過怪物、撞柵停下，接霧與蝠可抵達高台', async t => {
  const p = await classroom(t);
  await p.evaluate(() => { S.tutorialDone=true;startGame() });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down);
  const ram = await p.evaluate(() => {
    const s=battleScene;
    for(const key of ['wolf','bat','mist'])teacherRelic(key,'grant');
    const m=s.mobs.getChildren()[0];
    m.setPosition(s.hero.x+140,GROUND_Y-64);m.body.updateFromGameObject();
    const before=m.getData('hp');
    s.transform('狼');
    s.update(s.autoForm.until+1,500);
    const delta=before-m.getData('hp');
    s.transformCdUntilByForm['狼']=0;
    teleportHero(3850,'');s.transform('狼');s.update(s.autoForm.until+1,500);
    return [delta,s.hero.x<DEMO.fenceX-38];
  });
  assert.deepEqual(ram,[8,true]);
  await p.evaluate(() => {
    toggleCalm();teleportDemo();battleScene.transformCdUntilByForm['狼']=0;
  });
  await p.keyboard.press('1');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.x>3780);
  await p.keyboard.press('3');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.x>3990);
  await p.keyboard.press('2');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.body.blocked.down&&
    Math.abs(battleScene.hero.body.bottom-DEMO.platform.top)<1);
  assert.equal(await p.evaluate(() => S.shardsCollected.includes('demo-platform') || battleScene.hero.x>=4150), true);
});

test('預先合成三段攻擊和命中，播放不再建立振盪器，靜音仍立即停止', async t => {
  const p = await classroom(t);
  await p.click('[onclick="showSelect()"]');
  await p.evaluate(() => {
    window.prepared=0;
    const render=OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering=async function(){
      const result=await render.call(this);
      if(result.getChannelData(0).some(x=>Math.abs(x)>.005))window.prepared++;
      return result;
    };
    AudioSfx.prepare(S.job);
  });
  await p.waitForFunction(()=>window.prepared===6&&audioCtx.state==='running');
  assert.deepEqual(await p.evaluate(()=>{
    let created=0;
    const osc=audioCtx.createOscillator.bind(audioCtx);
    audioCtx.createOscillator=()=>{created++;return osc()};
    playSfx("attack",{job:S.job,stage:2});playSfx("hit",{crit:true});
    const live=AudioSfx.activeCount();
    toggleMute();
    return [created, live,AudioSfx.activeCount(),muted];
  }),[0,2,0,true]);
});

test('投影切工具保留揭曉與線索，學生三題網址只在本機回饋', async t => {
  const p=await classroom(t);
  await p.evaluate(()=>openRoom('pro-01'));
  await p.click('[onclick="revealAnswer(this)"]');
  await p.click('#lessonClue');
  await p.fill('#clueIn','DNS 像什麼？');
  await p.click('[onclick="addClue()"]');
  await p.click('#returnRoom');
  assert.equal(await p.isVisible('.reveal'),true);
  assert.match(await p.textContent('#lessonClue'),/DNS/);
  for(let i=1;i<=5;i++){
    await p.goto('http://localhost/?mode=student&room=pro-0'+i);
    assert.equal(await p.isVisible('#scr-student'),true);
    assert.equal(await p.isVisible('#topbar'),false);
    assert.equal(await p.isVisible('#scr-main'),false);
    if(i!==3)continue;
    await p.setViewportSize({width:740,height:360});
    const rows=p.locator('.url-row');
    assert.equal(await rows.count(),3);
    for(let j=0;j<3;j++){
      const row=rows.nth(j),target=new URL(await row.locator('code').textContent());
      await row.locator('button').click();
      assert.match(await row.locator('output').textContent(),/協定/);
      const answers=[target.protocol.slice(0,-1),target.hostname,target.pathname];
      for(let k=0;k<3;k++)await row.locator('input').nth(k).fill(answers[k]);
      await row.locator('button').click();
      assert.match(await row.locator('output').textContent(),/✓/);
      assert.equal(await row.locator('output').evaluate(el=>{
        const bounds=el.getBoundingClientRect(),pane=el.closest('.student-pane').getBoundingClientRect();
        return bounds.top>=pane.top-1 && bounds.bottom<=pane.bottom+1;
      }),true);
    }
  }
  await p.click('[data-student-tab=sandbox]');
  await p.fill('#code','<h1>測試回信</h1>');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('[onclick="dl()"]')]);
  await p.fill('#code','');
  await p.setInputFiles('#htmlFile',await file.path());
  await p.frameLocator('#prev').getByText('測試回信').waitFor();
  assert.equal(await p.inputValue('#code'),'<h1>測試回信</h1>');
  assert.equal(await p.getAttribute('#prev','sandbox'),'');
});
