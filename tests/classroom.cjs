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

test('無法解析的本機 JSON 仍可進入標題且不立即覆寫原始內容',async t=>{
  const p=await classroom(t);
  await p.evaluate(()=>localStorage.setItem('wangcheng','{'));
  const [dialog]=await Promise.all([p.waitForEvent('dialog'),p.reload()]);
  assert.match(dialog.message(),/無法讀取本機存檔/);
  await p.waitForFunction(()=>preloadState.done);
  assert.equal(await p.isVisible('#scr-title'),true);
  assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('wangcheng-broken'),localStorage.getItem('wangcheng'),readSlots().some(Boolean)]),['{',null,false]);
});

test('一鍵狼低幀也掃得到怪物（還沒到急速：受傷並中斷）、撞柵停下，接霧與蝠可抵達高台', async t => {
  const p = await classroom(t);
  await p.evaluate(() => { S.tutorialDone=true;startGame() });
  await p.waitForFunction(() => battleScene?.hero?.body.blocked.down);
  const ram = await p.evaluate(async () => {
    const s=battleScene;
    window.goTo=x=>{const h=s.hero;h.setPosition(x,GROUND_Y-h.body.height/2-2);h.setVelocity(0,0);s.syncHeroBody()};
    for(const key of ['wolf','bat','mist']){grantAbility(key,'test');await s.loadFormArt(key)} /* 變身圖拿到能力後才載：先等它到 */
    const m=s.mobs.getChildren()[0];
    m.setPosition(s.hero.x+140,GROUND_Y-64);m.body.updateFromGameObject();
    const before=m.getData('hp');
    s.transform('狼');
    s.update(s.autoForm.until+1,500);
    const delta=[before-m.getData('hp'),s.maxhp-s.hp,s.form];
    s.transformCdUntilByForm['狼']=0;
    goTo(3850);s.transform('狼');s.update(s.autoForm.until+1,500);
    return [...delta,s.hero.x<DEMO.fenceX-38];
  });
  assert.deepEqual(ram,[0,8,'人',true]);
  await p.evaluate(() => {
    goTo(DEMO.bridgeCheckpoint);battleScene.transformCdUntilByForm['狼']=0;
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

test('學生單頁教材（?mode=student）三題網址只在本機回饋，HTML 練習區可下載與上傳', async t => {
  const p=await classroom(t);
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

test('分班存檔只計入有效且不重複的房間，練習與班級進度獨立', async t => {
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
});
