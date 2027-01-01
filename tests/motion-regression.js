#!/usr/bin/env node
/* 雲城協奏曲 手感／流暢度迴歸測試（真遊戲 + 真瀏覽器，無套件建置）
   用法：node tests/motion-regression.js
   環境變數：
     PW_MODULE  playwright / playwright-core 模組路徑（預設自動尋找 ~/.npm/_npx、全域、本地）
     PW_CHROME  Chromium 可執行檔（預設自動尋找 ~/Library/Caches/ms-playwright）
     HEADED=1   用有頭瀏覽器（實測 GPU / 高更新率螢幕）
   檢查項（全過 exit 0，任一失敗 exit 1）：
     1 物理步進粒度：高更新率(144Hz)下人物每幀位移不得停格（修前 60Hz 固定步進造成 ~58% 幀不動）
     2 鏡頭跟隨與幀率無關：lerp 隨 delta 換算，不再 per-frame 固定
     3 空閒/移動時每幀無效 DOM 重寫（aria-label／HUD textContent）
     4 極短按（keydown+keyup 同一幀內）跳躍／攻擊（鍵盤＋觸控）不會被吞
     5 焦點在按鈕時按空白不會誤觸按鈕（靜音／地圖）
     6 暫停面板期間放開方向鍵、恢復後不卡鍵滑行
     7 視窗失焦／分頁隱藏重置輸入；說明面板開著時回到分頁不偷偷恢復遊戲
*/
"use strict";
const fs=require("fs"),path=require("path"),http=require("http"),os=require("os");
const ROOT=path.resolve(__dirname,"..");

function findPlaywright(){
  const tries=[];
  if(process.env.PLAYWRIGHT_MODULE)tries.push(process.env.PLAYWRIGHT_MODULE);
  if(process.env.PW_MODULE)tries.push(process.env.PW_MODULE);
  tries.push("playwright","playwright-core");
  const npx=path.join(os.homedir(),".npm","_npx");
  try{for(const d of fs.readdirSync(npx)){
    for(const m of ["playwright","playwright-core"])tries.push(path.join(npx,d,"node_modules",m))}}catch(e){}
  for(const t of tries){try{return require(t)}catch(e){}}
  throw new Error("找不到 playwright（試過："+tries.join(", ")+"）。可設 PW_MODULE=<路徑>");
}
function findChrome(){
  if(process.env.PW_CHROME)return process.env.PW_CHROME;
  const base=path.join(os.homedir(),"Library","Caches","ms-playwright");
  try{
    const dirs=fs.readdirSync(base).filter(d=>/^chromium-\d+$/.test(d)).sort().reverse();
    for(const d of dirs){
      const c=[
        path.join(base,d,"chrome-mac-arm64","Google Chrome for Testing.app","Contents","MacOS","Google Chrome for Testing"),
        path.join(base,d,"chrome-mac","Chromium.app","Contents","MacOS","Chromium"),
        path.join(base,d,"chrome-linux","chrome")];
      for(const p of c)if(fs.existsSync(p))return p}
  }catch(e){}
  return undefined; /* 讓 playwright 用自己的預設 */
}
function serve(){
  const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",
    ".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml"};
  const srv=http.createServer((req,res)=>{
    let u=decodeURIComponent(req.url.split("?")[0]);if(u.endsWith("/"))u+="index.html";
    const f=path.join(ROOT,u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;return res.end("404")}
    res.setHeader("Content-Type",mime[path.extname(f)]||"application/octet-stream");fs.createReadStream(f).pipe(res)});
  return new Promise(r=>srv.listen(0,"127.0.0.1",()=>r(srv)));
}

const results=[];
function check(name,ok,detail){results.push({name,ok,detail});
  console.log((ok?"PASS ":"FAIL ")+name+(detail?"  — "+detail:""))}

async function boot(pw,url,opts){
  const headed=!!process.env.HEADED;
  const exe=findChrome();
  const browser=await pw.chromium.launch({headless:!headed,executablePath:exe,
    args:headed?["--disable-background-timer-throttling","--disable-renderer-backgrounding"]
      :["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]});
  const ctx=await browser.newContext({viewport:{width:1170,height:540},hasTouch:true}); await ctx.route('https://docs.google.com/**',r=>r.fulfill({contentType:'text/csv',body:''})); /* 測試不連真的試算表 */
  const page=await ctx.newPage();
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const save=Object.assign({job:"mechanic",gender:"女版",cls:"112",started:true,tutorialDone:true,posX:400,
    lit:[],exp:{},log:[],clues:[],boss:100,used:[]},opts&&opts.save||{});
  await page.addInitScript(s=>{sessionStorage.setItem("wangcheng-live",JSON.stringify(s));localStorage.setItem("wangcheng-muted","1")},save);
  await page.goto(url);await page.waitForTimeout(400);
  await page.evaluate(()=>{continueGame()});
  await page.waitForFunction(()=>typeof battleScene!=="undefined"&&battleScene&&battleScene.hero&&battleScene.hero.body,null,{timeout:60000});
  await page.waitForTimeout(1200);
  return{browser,ctx,page,errors};
}

(async()=>{
  const pw=findPlaywright(),srv=await serve(),url="http://127.0.0.1:"+srv.address().port+"/index.html";
  const {browser,page,errors}=await boot(pw,url);
  try{
    /* 讓測試可重現：關掉怪物（跑步時撞怪受擊會取消起跳，造成假失敗） */
    await page.evaluate(()=>{FOES.off=true;Lantern.off=true;battleScene.syncFoes()}); /* 怪會重生、引路提燈會開對話，兩種都會讓按鍵當下沒有反應 */
    await page.evaluate(()=>{battleScene.mobs.getChildren().forEach(m=>{m.setData("dead",true);m.body.enable=false;m.setVisible(false);
      const sh=m.getData("shadow");if(sh)sh.setVisible(false)})});
    /* ---------- 1 物理步進粒度（模擬 144Hz：每幀 6.94ms 呼叫 world.update） ---------- */
    const step=await page.evaluate(()=>{
      const sc=battleScene,w=sc.physics.world,h=sc.hero;
      const fps=w.fps,fixed=w.fixedStep;
      phaserGame.loop.sleep(); /* 暫停主迴圈，改手動餵幀 */
      h.setPosition(300,GROUND_Y);sc.syncHeroBody();
      let changed=0,frames=60,lastX=h.body.position.x;
      for(let i=0;i<frames;i++){
        h.body.setVelocityX(280);w.update(i*6.94,6.94);w.postUpdate();
        if(Math.abs(h.body.position.x-lastX)>0.01)changed++;lastX=h.body.position.x}
      /* 120Hz 與 90Hz 也驗 */
      let changed90=0;for(let i=0;i<60;i++){const b=h.body.position.x;h.body.setVelocityX(280);w.update(i*11.1,11.1);w.postUpdate();
        if(Math.abs(h.body.position.x-b)>0.01)changed90++}
      h.setPosition(400,GROUND_Y);sc.syncHeroBody();h.body.setVelocity(0,0);
      phaserGame.loop.wake();
      return{fps,fixed,pct144:changed/frames*100,pct90:changed90/60*100}});
    check("1 物理步進：144Hz 每幀都有位移",step.pct144>=95,`fps=${step.fps} fixed=${step.fixed} 144Hz有位移幀=${step.pct144.toFixed(0)}% 90Hz=${step.pct90.toFixed(0)}%`);

    /* ---------- 2 鏡頭跟隨與幀率無關 ---------- */
    const cam=await page.evaluate(()=>{
      const sc=battleScene,c=sc.cameras.main;const r={};
      phaserGame.loop.sleep();
      for(const d of [6.94,16.67,33.3]){sc.update(sc.time.now+1,d);r[d]=c.lerp.x}
      phaserGame.loop.wake();
      return r});
    const l60=cam[16.67],l144=cam[6.94],l30=cam[33.3];
    const exp=d=>1-Math.pow(1-.08,d/16.667);
    check("2 鏡頭 lerp 隨 delta 換算（幀率無關）",
      Math.abs(l60-.08)<.004&&Math.abs(l144-exp(6.94))<.004&&Math.abs(l30-exp(33.3))<.006&&l144<l60&&l60<l30,
      `lerp@144=${l144.toFixed(3)} @60=${l60.toFixed(3)} @30=${l30.toFixed(3)}`);

    /* ---------- 3 DOM 無效重寫 ---------- */
    await page.evaluate(()=>{window.__mut=0;window.__mo=new MutationObserver(r=>{
        window.__mut+=r.length});
      window.__mo.observe(document.getElementById("scr-game"),{subtree:true,childList:true,characterData:true,attributes:true})});
    await page.waitForTimeout(2000);
    const idleMut=await page.evaluate(()=>{const n=window.__mut;window.__mut=0;return n});
    /* 來回各跑一秒：一直往右會換到隔壁房，站在櫃台長面前按攻擊會變成對話 */
    for(const k of ["ArrowRight","ArrowLeft"]){await page.keyboard.down(k);await page.waitForTimeout(1000);await page.keyboard.up(k)}
    const runMut=await page.evaluate(()=>{const n=window.__mut;window.__mut=0;window.__mo.disconnect();return n});
    check("3 每幀 DOM 無效重寫（含 HUD，閒置 2s ≤12、跑步 2s ≤20）",idleMut<=12&&runMut<=20,`idle=${idleMut} run=${runMut}`);
    await page.waitForTimeout(400);

    /* ---------- 4 極短按不被吞 ---------- */
    await page.evaluate(()=>{battleScene.hero.setPosition(620,GROUND_Y);battleScene.syncHeroBody();battleScene.hero.setVelocity(0,0)}); /* 旁邊沒有人和信匣：在那裡按攻擊是對話 */
    const tap=await page.evaluate(async()=>{
      const sc=battleScene,r={};const sleep=ms=>new Promise(x=>setTimeout(x,ms));
      const grounded=()=>sc.hero.body.blocked.down||sc.hero.body.touching.down;
      /* 一律用遊戲算過幾格當尺：電腦滿載時兩秒可能只算了幾格，人還在半空中，按跳當然跳不起來 */
      const steps=n=>new Promise(ok=>{let k=0;const t=()=>{if(++k>=n){sc.events.off("postupdate",t);ok()}};sc.events.on("postupdate",t)});
      const wait=async()=>{for(let still=0,i=0;still<6&&i<600;i++){await steps(1);still=grounded()?still+1:0}};
      const peak=async()=>{for(let i=0;i<30;i++){await steps(1);minY=Math.min(minY,sc.hero.body.bottom)}};
      await wait();
      /* 鍵盤 SPACE：同一個 task 內 down+up */
      let y0=sc.hero.body.bottom,minY=y0;
      window.dispatchEvent(new KeyboardEvent("keydown",{key:" ",code:"Space",keyCode:32,which:32}));
      window.dispatchEvent(new KeyboardEvent("keyup",{key:" ",code:"Space",keyCode:32,which:32}));
      await peak();
      r.kbJump=y0-minY;await wait();
      /* 觸控跳躍鍵：pointerdown+pointerup 同一個 task */
      y0=sc.hero.body.bottom;minY=y0;const tj=document.getElementById("tJump");
      tj.dispatchEvent(new PointerEvent("pointerdown",{pointerId:7,bubbles:true,cancelable:true,pointerType:"touch"}));
      tj.dispatchEvent(new PointerEvent("pointerup",{pointerId:7,bubbles:true,cancelable:true,pointerType:"touch"}));
      await peak();
      r.touchJump=y0-minY;await wait();
      /* 觸控攻擊鍵 */
      const a0=sc.atkSeq,ta=document.getElementById("tAtk");
      let frames=0;const tick=()=>frames++;sc.events.on("postupdate",tick); /* 用遊戲算過幾格當尺：電腦滿載時 0.3 秒可能一格都沒算到 */
      ta.dispatchEvent(new PointerEvent("pointerdown",{pointerId:8,bubbles:true,cancelable:true,pointerType:"touch"}));
      ta.dispatchEvent(new PointerEvent("pointerup",{pointerId:8,bubbles:true,cancelable:true,pointerType:"touch"}));
      for(let i=0;i<300&&frames<5&&sc.atkSeq===a0;i++)await sleep(10);
      sc.events.off("postupdate",tick);r.touchAtk=sc.atkSeq-a0;r.atkFrames=frames;
      return r});
    check("4a 鍵盤極短按空白仍會跳",tap.kbJump>25,`跳高=${tap.kbJump.toFixed(0)}px`);
    check("4b 觸控極短按跳躍鍵仍會跳",tap.touchJump>25,`跳高=${tap.touchJump.toFixed(0)}px`);
    check("4c 觸控極短按攻擊鍵仍會出招",tap.touchAtk>=1,`atkSeq增加=${tap.touchAtk}（第 ${tap.atkFrames} 格）`);
    await page.waitForTimeout(600);

    /* ---------- 5 焦點在按鈕時按空白不誤觸 ---------- */
    await page.evaluate(()=>{window.__before=muted;document.getElementById("btnMap").focus()});
    await page.keyboard.press("Space");
    await page.waitForFunction(()=>battleScene.hero.body.bottom<GROUND_Y-25,null,{timeout:3000});
    const sp2=await page.evaluate(()=>({muted:muted===window.__before?"unchanged":"toggled",
      screen:!document.getElementById("scr-game").classList.contains("hidden"),jump:GROUND_Y-battleScene.hero.body.bottom}));
    check("5a 按鈕聚焦後空白鍵仍能跳躍且不會打開地圖",sp2.muted==="unchanged"&&sp2.screen&&sp2.jump>0,JSON.stringify(sp2));
    await page.waitForFunction(()=>battleScene.hero.body.blocked.down);
    await page.keyboard.down("Space");
    await page.waitForFunction(()=>KeyInput.isDown("jump"));
    await page.locator("#btnMap").focus();
    await page.keyboard.up("Space");
    await page.waitForFunction(()=>!KeyInput.isDown("jump"),null,{timeout:3000});
    check("5b 按住空白鍵移焦至地圖鈕後放開不會卡鍵",await page.evaluate(()=>!KeyInput.isDown("jump")&&muted===window.__before));
    await page.waitForFunction(()=>battleScene.hero.body.blocked.down);

    /* ---------- 6 暫停期間放開方向鍵，恢復後不卡鍵 ---------- */
    await page.evaluate(()=>{battleScene.mobs.clear(true,true);battleScene.hero.setPosition(300,GROUND_Y);battleScene.syncHeroBody();battleScene.hero.setVelocity(0,0)}); /* 300：跑完停在井口與升降籠前面，也不讓怪撞人 */
    await page.waitForTimeout(300);
    await page.keyboard.down("ArrowRight");
    await page.waitForFunction(()=>battleScene.hero.x>340,null,{timeout:10000}); /* 看走了多遠，不看過了幾秒：電腦忙的時候等 0.5 秒會多跑一段，掉進井裡 */
    await page.evaluate(()=>openTools("map"));await page.waitForTimeout(200);
    const atPause=await page.evaluate(()=>({right:KeyInput.isDown("right"),axis:BattleInput.axisX}));
    check("6a 進入選單即清空方向鍵／搖桿狀態",!atPause.right&&atPause.axis===0,JSON.stringify(atPause));
    await page.keyboard.up("ArrowRight");await page.waitForTimeout(200);
    await page.evaluate(()=>closeTools());
    /* 無頭軟體渲染可能一秒不到一格：照遊戲跑過的格數算，恢復後 12 格內要停下 */
    let rest=null;const from=await page.evaluate(()=>battleScene.game.loop.frame);
    for(let i=0;i<300;i++){await page.waitForTimeout(100);
      const st=await page.evaluate(()=>({vx:battleScene.hero.body.velocity.x,x:battleScene.hero.x,right:KeyInput.isDown("right"),frame:battleScene.game.loop.frame}));
      if(Math.abs(st.vx)<5){rest=st;break}if(st.frame-from>12)break}
    await page.waitForTimeout(600);
    const xEnd=await page.evaluate(()=>battleScene.hero.x);
    check("6b 暫停面板中放開方向鍵：恢復後停得下來、不持續滑行",!!rest&&!rest.right&&Math.abs(xEnd-rest.x)<4,
      rest?`停下後再位移=${(xEnd-rest.x).toFixed(1)}px`:"恢復後 12 格仍在移動");

    /* ---------- 7 失焦/隱藏重置輸入；說明面板期間不偷偷恢復 ---------- */
    await page.evaluate(()=>{BattleInput.right=true;BattleInput.attack=true;window.dispatchEvent(new Event("blur"))});
    const blurred=await page.evaluate(()=>({r:BattleInput.right,a:BattleInput.attack}));
    check("7a 視窗失焦重置觸控輸入",!blurred.r&&!blurred.a,JSON.stringify(blurred));
    await page.evaluate(()=>toggleHelp(true));await page.waitForTimeout(200);
    const paused1=await page.evaluate(()=>phaserGame.scene.isPaused("Explore"));
    await page.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"))});
    await page.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>false});document.dispatchEvent(new Event("visibilitychange"))});
    await page.waitForTimeout(200);
    const paused2=await page.evaluate(()=>phaserGame.scene.isPaused("Explore"));
    check("7b 說明面板開著時回到分頁，遊戲仍維持暫停",paused1&&paused2,`開面板後暫停=${paused1} 回到分頁後暫停=${paused2}`);
    await page.evaluate(()=>toggleHelp(false));await page.waitForTimeout(200);
    const resumed=await page.evaluate(()=>!phaserGame.scene.isPaused("Explore"));
    check("7c 關閉說明面板後恢復遊戲",resumed,"");

    check("無頁面例外",errors.length===0,errors.slice(0,3).join(" | "));
  }catch(e){check("測試執行未例外",false,e&&e.stack||String(e))}
  await browser.close();srv.close();
  const failed=results.filter(r=>!r.ok);
  console.log("\n"+(failed.length?`失敗 ${failed.length}/${results.length}`:`全數通過 ${results.length}/${results.length}`));
  process.exit(failed.length?1:0);
})();
