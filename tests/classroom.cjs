require('./helpers/corridor.cjs'); /* v84：這支測的是長廊（大地圖的備援），見 helpers/corridor.cjs */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function classroom(t, query = '', time) {
  const browser = await chromium.launch({channel: 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({timezoneId:'Asia/Taipei'});
  // Playwright 的 block 選項會在不透明來源的 sandbox iframe 讀取 serviceWorker 並拋錯。
  // 路由測試只需封鎖外層註冊，學生的預覽沙盒及頁面錯誤檢查照常執行。
  await page.addInitScript(() => {
    if (window.top !== window || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register = async () => {
      throw new DOMException('Service worker is disabled for routed classroom tests', 'NotAllowedError');
    };
  });
  await page.addInitScript(() => {try{sessionStorage.setItem('wangcheng-role','teacher')}catch(e){}}); // 課堂工具屬於教師版
  if(time)await page.clock.setFixedTime(new Date(time));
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
  await p.click('#btnNew');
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
  await p.evaluate(() => {localStorage.clear();sessionStorage.clear();localStorage.setItem('wangcheng-muted','1')});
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
      enterExplore=()=>{};Intro.due=()=>false;
      $('cls').value='甲';$('seatMin').value=3;$('seatMax').value=4;startGame();
    }
    openLesson('pro-01');rollDice();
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

const beforeMidnight='2026-12-17T23:59:59+08:00';
const afterMidnight='2026-12-18T00:00:01+08:00';

async function speak(p,seat=5){
  return p.evaluate(n=>{
    $('expSeat').value=n;addExp(2,'開口回答');
    return [S.exp[n],$('expFeedback').textContent];
  },seat);
}

test('v32 分班與更早單班存檔的 24 EXP 全留在歷史，同日舊紀錄不占首答',async t=>{
  const p=await classroom(t,'',beforeMidnight);
  const history=Array.from({length:12},(_,i)=>['2026-12-'+(14+Math.floor(i/3)),'203','5','城門','開口回答',2]);
  history.push(['2026-12-17','203','1','戰鬥獎勵','擊殺3',6]);
  const c={log:history,exp:{5:24,1:6},lit:['pro-01'],used:[5]};
  for(const data of [{classes:{203:c}},c]){
    await p.evaluate(data=>sessionStorage.setItem('wangcheng-live',JSON.stringify({cls:'203',...data})),data);
    await p.reload();
    assert.deepEqual(await p.evaluate(()=>[classState(S.cls).lessonFrom,S.used,S.log]),[13,[],history]);
    assert.deepEqual(await speak(p),[27,'5 號 +3 EXP（含首答 +1）']);
    await p.reload();
    assert.deepEqual(await speak(p),[29,'5 號 +2 EXP']);
    assert.deepEqual(await p.evaluate(()=>[S.exp[1],S.lit,S.log.slice(0,13)]),[6,['pro-01'],history]);
  }
});

test('損壞的分班欄位可重新開啟、抽籤計分及切班，保留其他進度',async t=>{
  const p=await classroom(t,'',afterMidnight);
  const valid=['2026-12-18','205','5','城門','開口回答',3];
  const classes={
    203:{log:null,used:null,exp:{5:7},lit:['pro-01'],seatMin:5,seatMax:5,lessonFrom:1,
      clues:{},skipped:'錯',equipment:false,relics:[],relicOverride:'錯',relicLevels:{wolf:'錯'},shardsCollected:1},
    204:{log:{},used:'5',exp:[],lit:null,seatMin:-1,seatMax:5000,boss:'錯',moonShards:null,bossSubmit:'錯'},
    205:{log:[null,valid,null],lessonFrom:1,used:[5],exp:{5:3},equipment:[null]},
    206:null
  };
  await p.evaluate(classes=>sessionStorage.setItem('wangcheng-live',JSON.stringify({cls:'203',started:true,classes})),classes);
  await p.reload();
  await p.click('#btnContinue');
  await p.waitForFunction(()=>battleScene?.hero?.body.blocked.down);
  assert.deepEqual(await p.evaluate(()=>{
    showMap();renderRelicPanel();rollDice();skipCard();
    return [S.log,S.used,S.lit,S.equipment,S.clues,S.shardsCollected,relicLevel('wolf'),classState('203').skipped];
  }),[[],[5],['pro-01'],[],[],[],1,[5]]);
  assert.deepEqual(await speak(p),[10,'5 號 +3 EXP（含首答 +1）']);
  assert.deepEqual(await p.evaluate(()=>{
    $('cls').value='206';$('cls').dispatchEvent(new Event('change'));
    applyClass('204');
    return [S.log,S.used,S.exp,S.lit,S.seatMin,S.seatMax,S.boss,S.moonShards,S.bossSubmit,S.classes[206].used];
  }),[[],[],{},[],1,40,100,0,null,[]]);
  assert.deepEqual(await p.evaluate(()=>{
    const c=applyClass('205');
    return [c.lessonFrom,S.log,S.used,S.equipment];
  }),[0,[valid],[5],[]]);
  assert.deepEqual(await speak(p),[5,'5 號 +2 EXP']);
  assert.deepEqual(await p.evaluate(()=>[S.classes[203].exp,S.classes[203].lit]),[{5:10},['pro-01']]);
});

test('無法解析的本機 JSON 仍可進入標題且不立即覆寫原始內容',async t=>{
  const p=await classroom(t);
  await p.evaluate(()=>localStorage.setItem('wangcheng','{'));
  const [dialog]=await Promise.all([p.waitForEvent('dialog'),p.reload()]);
  assert.match(dialog.message(),/無法讀取本機存檔/);
  await p.waitForFunction(()=>preloadState.done);
  assert.equal(await p.isVisible('#scr-title'),true);
  assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('wangcheng-broken'),localStorage.getItem('wangcheng'),readSlots().some(Boolean)]),['{',null,false]);
});

test('無本堂起點的舊 CSV 與純紀錄從末尾計分，新 CSV 還原同堂上限',async t=>{
  const p=await classroom(t,'',afterMidnight);
  const rows='日期,班級,座號,房間,事件,EXP\n'+'2026-12-18,203,5,城門,開口回答,2\n'.repeat(6);
  const meta='\n座號,總EXP\n5,12\n\n#雲城協奏曲存檔（匯入可還原）\n班級,203\n已點亮房間,pro-01\n已點座號,5\n';
  for(const text of [rows+meta,rows]){
    await p.setInputFiles('#csvFile',{name:'old.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
    await p.waitForFunction(()=>S.cls==='203'&&S.log.length===6);
    assert.deepEqual(await p.evaluate(()=>[classState(S.cls).lessonFrom,S.used]),[6,[]]);
    assert.deepEqual(await speak(p),[15,'5 號 +3 EXP（含首答 +1）']);
  }
  for(let i=0;i<4;i++)await speak(p);
  const [file]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>exportCSV())]);
  await p.evaluate(()=>newLesson());
  assert.equal((await speak(p))[0],25);
  await p.setInputFiles('#csvFile',await file.path());
  await p.waitForFunction(()=>S.exp[5]===22);
  assert.deepEqual(await speak(p),[22,'5 號 +0 EXP（本堂已滿 10）']);
});

test('CSV 正規化試算表日期與整數起點，同日保留首答、上限及已抽座號',async t=>{
  const p=await classroom(t,'','2026-02-08T09:00:00+08:00');
  const rows='日期,班級,座號,房間,事件,EXP\n2026/2/8,203,5,城門,開口回答,10\n2026-2-8,203,5,城門,開口回答,3\n';
  const meta='班級,203\n已點亮房間,pro-01\n已點座號,5\n本堂起點,1.00\n';
  for(const date of ['本堂日期, 2026/2/8 ','本堂日期,2026-2-8','']){
    const [dialog]=await Promise.all([p.waitForEvent('dialog'),p.setInputFiles('#csvFile',
      {name:'lesson.csv',mimeType:'text/csv',buffer:Buffer.from(rows+meta+date)})]);
    assert.match(dialog.message(),/已還原 203/);
    assert.deepEqual(await p.evaluate(()=>{
      const c=classState(S.cls);
      return [c.lessonDate,c.lessonFrom,S.log.map(r=>r[0]),S.used];
    }),['2026-02-08',1,['2026-02-08','2026-02-08'],[5]]);
    assert.deepEqual(await speak(p),[15,'5 號 +2 EXP']);
    for(let i=0;i<3;i++)await speak(p);
    assert.deepEqual(await speak(p),[20,'5 號 +0 EXP（本堂已滿 10）']);
  }
});

test('CSV 錯誤日期或起點提示欄位並保留原存檔',async t=>{
  const p=await classroom(t,'',afterMidnight);
  await speak(p);
  const snapshot=()=>p.evaluate(()=>[JSON.stringify(S),sessionStorage.getItem('wangcheng-live')]);
  const before=await snapshot();
  const valid='日期,班級,座號,房間,事件,EXP\n2026/12/18,112,5,城門,開口回答,10\n班級,112\n已點亮房間,pro-01\n本堂日期,2026-12-18\n本堂起點,0';
  for(const [text,label] of [
    [valid.replace('2026/12/18','2026/2/29'),'第 2 列的日期'],
    [valid.replace('2026/12/18',''),'第 2 列的日期'],
    [valid.replace('2026-12-18','46374'),'本堂日期'],
    [valid.replace('2026-12-18',''),'本堂日期'],
    [valid.split('本堂起點')[0],'本堂起點'],
    ...['','-1','2','0.5','2026/12/18'].map(from=>[valid.slice(0,-1)+from,'本堂起點'])
  ]){
    const [dialog]=await Promise.all([p.waitForEvent('dialog'),p.setInputFiles('#csvFile',
      {name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from(text)})]);
    assert.ok(dialog.message().startsWith('CSV 還原失敗：'+label),dialog.message());
    assert.deepEqual(await snapshot(),before);
  }
});

test('同日滿 10 擋下第六次，換堂恢復首答，午夜不重整也會換日並重抽',async t=>{
  const p=await classroom(t,'',beforeMidnight);
  for(const exp of [3,5,7,9,10])assert.equal((await speak(p))[0],exp);
  assert.deepEqual(await speak(p),[10,'5 號 +0 EXP（本堂已滿 10）']);
  assert.equal(await p.evaluate(()=>S.log.length),5);
  await p.evaluate(()=>{rollDice();skipCard();newLesson()});
  assert.deepEqual(await speak(p),[13,'5 號 +3 EXP（含首答 +1）']);
  await p.evaluate(()=>{S.seatMin=5;S.seatMax=5;rollDice()});
  await p.clock.setFixedTime(new Date(afterMidnight));
  // 台北已跨午夜，此時 UTC 仍在同一天。
  assert.deepEqual(await speak(p),[16,'5 號 +3 EXP（含首答 +1）']);
  assert.deepEqual(await p.evaluate(()=>{
    const c=classState(S.cls);
    return [c.lessonFrom,c.lessonDate,S.log.at(-1)[0],S.used,rolledSeat,c.skipped.length];
  }),[6,'2026-12-18','2026-12-18',[],null,1]);
  assert.equal(await p.evaluate(()=>{rollDice();return rolledSeat}),5);
  await p.clock.setFixedTime(new Date('2026-12-18T08:00:01+08:00'));
  assert.deepEqual(await speak(p),[18,'5 號 +2 EXP']);
  await p.evaluate(()=>{newLesson();rollDice()});
  await p.clock.setFixedTime(new Date('2026-12-19T09:00:00+08:00'));
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[S.used,classState(S.cls).skipped.length]),[[],1]);
});

test('只有本堂起點的存檔只計入今天的紀錄，保留早期版本的合法起點 0',async t=>{
  const p=await classroom(t,'',afterMidnight);
  await p.evaluate(()=>{
    const log=[['2026-12-17','203','5','城門','開口回答',10],['2026-12-18','203','5','城門','挑戰完成',2]];
    sessionStorage.setItem('wangcheng-live',JSON.stringify({cls:'203',classes:{203:{log,exp:{5:12},lessonFrom:0}}}));
  });
  await p.reload();
  assert.deepEqual(await speak(p),[15,'5 號 +3 EXP（含首答 +1）']);
  assert.deepEqual(await p.evaluate(()=>[classState(S.cls).lessonFrom,participation().points.get(5)]),[0,5]);
});

test('一鍵狼低幀也掃得到怪物（還沒到急速：受傷並中斷）、撞柵停下，接霧與蝠可抵達高台', async t => {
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
    const delta=[before-m.getData('hp'),s.maxhp-s.hp,s.form];
    s.transformCdUntilByForm['狼']=0;
    teleportHero(3850,'');s.transform('狼');s.update(s.autoForm.until+1,500);
    return [...delta,s.hero.x<DEMO.fenceX-38];
  });
  assert.deepEqual(ram,[0,8,'人',true]);
  await p.evaluate(() => {
    teleportDemo();battleScene.transformCdUntilByForm['狼']=0;
  });
  await p.keyboard.press('1');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.x>3780);
  /* v61 霧與蝠：按一下持續變身，方向鍵控制，再按一次變回 */
  await p.keyboard.press('3');await p.keyboard.down('ArrowRight');
  await p.waitForFunction(() => battleScene.form==='霧'&&battleScene.hero.x>4010);
  await p.keyboard.up('ArrowRight');await p.keyboard.press('3');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.x>3990);
  await p.keyboard.press('2');await p.keyboard.down('ArrowUp');
  await p.waitForFunction(() => GROUND_Y-battleScene.hero.body.bottom>280);
  await p.keyboard.up('ArrowUp');await p.keyboard.down('ArrowRight');
  await p.waitForFunction(() => battleScene.hero.x>4200);
  await p.keyboard.up('ArrowRight');await p.keyboard.press('2');
  await p.waitForFunction(() => battleScene.form==='人'&&battleScene.hero.body.blocked.down&&
    Math.abs(battleScene.hero.body.bottom-DEMO.platform.top)<1);
  assert.equal(await p.evaluate(() => S.shardsCollected.includes('demo-platform') || battleScene.hero.x>=4150), true);
});

test('進場先載好音效檔，攻擊、命中和閃避直接播檔案，不再即時合成；靜音仍立即停止', async t => {
  const p = await classroom(t);
  await p.click('#btnNew');
  await p.evaluate(() => AudioSfx.prepare(S.job));
  await p.waitForFunction(()=>Object.entries(SFX_FILES).every(([name,f])=>f.z||f.g||f.job&&f.job!==S.job||AudioSfx.loaded(name)===f.n)&&audioCtx.state==='running');
  assert.deepEqual(await p.evaluate(()=>{
    let created=0;const made=[];
    const osc=audioCtx.createOscillator.bind(audioCtx);
    const filter=audioCtx.createBiquadFilter.bind(audioCtx);
    audioCtx.createOscillator=()=>{created++;return osc()};
    audioCtx.createBiquadFilter=()=>{const f=filter();made.push(f);return f}; /* v95：檔案的高音會隨機調一點（highshelf），那不是合成 */
    playSfx("attack",{job:S.job,stage:2});playSfx("hit",{crit:true,src:"hammer"});playSfx("dash");
    const live=AudioSfx.activeCount();
    toggleMute();
    created+=made.filter(f=>f.type!=="highshelf").length;
    return [created, live,AudioSfx.activeCount(),muted];
  }),[0,4,0,true]);
});

test('投影切工具保留揭曉與線索，學生三題網址只在本機回饋', async t => {
  const p=await classroom(t);
  await p.evaluate(()=>openLesson('pro-01'));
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

test('分班存檔與 CSV 只計入有效且不重複的房間，練習與班級進度獨立', async t => {
  const p = await classroom(t);
  const badLit = ['pro-05','pro-05','pro-05','pro-05','pro-05','boss','無效房間'];
  const state = () => p.evaluate(() => {
    renderMap();refreshChar();
    return [S.lit, roomUnlock('boss').open, S.relics.wolf, $('bossTab').textContent, S.tutorialDone,
      ROOMS.every(r => roomUnlock(r.id).open), $('gameHud').textContent.includes(`已點亮 ${S.lit.length}/5`)];
  });
  for(const data of [{lit:badLit}, {classes:{112:{lit:badLit}}}]){
    await p.evaluate(data => sessionStorage.setItem('wangcheng-live',JSON.stringify({cls:'112',tutorialDone:true,...data})),data);
    await p.reload();
    assert.deepEqual(await state(),[['pro-05'],false,true,'Boss · 1/5',true,true,true]);
  }
  const importLit = async lit => {
    await p.setInputFiles('#csvFile', {
      name:'rooms.csv',mimeType:'text/csv',
      buffer:Buffer.from('#雲城協奏曲存檔（匯入可還原）\n班級,205\n已點亮房間,'+lit.join('|')+'\nBossHP,100\n'),
    });
    await p.waitForFunction(expected => S.cls==='205' && S.lit.length===expected,
      new Set(lit.filter(id => /^pro-0[1-5]$/.test(id))).size);
  };
  await importLit(badLit);
  assert.deepEqual(await state(),[['pro-05'],false,true,'Boss · 1/5',true,true,true]);
  await importLit([...badLit,'pro-02','pro-01','pro-03','pro-04','pro-03']);
  assert.deepEqual(await state(),[['pro-05','pro-02','pro-01','pro-03','pro-04'],true,true,'Boss',true,true,true]);
});
