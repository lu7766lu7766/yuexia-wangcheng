/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：戰鬥場景的開關：建立、重建、暫停時鐘、練習與黑板 Boss 的進出場。 */
"use strict";
function sceneData(mode,questId){
  const j=JOBS[S.job];
  const qid=mode==="quest"?(questId||(typeof activeQuestId!=="undefined"&&activeQuestId)||"pro-01"):null;
  const qroom=qid&&typeof questRoomData==="function"?questRoomData(qid):null;
  return {jobKey:S.job,sheet:heroSheetKey(),mode:mode||"explore",questId:qid,
    startX:mode==="boss"?BOSS_ARENA.heroX:qroom?qroom.startX:Math.min(4300,Math.max(80,S.posX||120)),
    stats:{hp:j.hp,atk:j.atk,speed:j.speed,crit:j.crit,critMul:j.critMul||2,weapon:WEAPONS[S.job],color:j.color,cape:j.cape,name:j.name}};
}
/* ===== v56 進場與畫面自救 =====
   iPhone 會在記憶體吃緊或切到背景時收回繪圖環境，也會有圖片下載／解碼一直不回應的情況；
   以前這兩種都會停在空畫面，而且 Phaser 對「載入中」的場景會忽略 scene.start，回主選單再進來也救不回。
   現在：畫面被收回、進場停住、或載入中又重新進場，都把 Phaser 整個拆掉重建。 */
const BOOT_STALL=15,LOAD_STALL=10,LOAD_RETRY=2,REBUILD_MAX=2; /* 秒、秒、每張圖重試次數、一分鐘內自動重建次數 */
let bootTimer=0,bootIdle=0,rebuildAt=[];
/* 繪圖環境在別的畫面時被收走、又自己還回來：gl 說正常，裡面的圖卻都沒了，要看引擎自己的記號 */
function gameLost(){const r=phaserGame?.renderer;return !!r?.gl&&(!!r.contextLost||!!r.gl.isContextLost?.())}
/* 場景還沒跑起來（引擎沒開好、載入中、建立中）；5＝Phaser 的 RUNNING */
function exploreBooting(){return !!phaserGame&&!(phaserGame.scene.getScene("Explore")?.sys.settings.status>=5)}
function gameOnScreen(){return !document.hidden&&!$("scr-game").classList.contains("hidden")}
/* 以「前景中連續幾秒沒有進展」計算：主執行緒忙著編譯時計時器只會補一次，不會誤判 */
function watchBoot(){
  clearInterval(bootTimer);bootIdle=0;
  bootTimer=setInterval(()=>{if(gameOnScreen()&&document.readyState!=="loading"&&++bootIdle>=BOOT_STALL)recoverGame()},1000);
}
function bootDone(){clearInterval(bootTimer);bootTimer=0}
function bootFailed(){
  bootDone();setMsg("畫面啟動失敗，進度都有保留。請重新整理，或先按上方「地圖」進房間上課。");
  const b=document.createElement("button");
  b.type="button";b.id="bootReload";b.textContent="重新整理";b.style.cssText="margin-left:8px;pointer-events:auto";
  b.onclick=()=>{leaveQuietly=true;location.reload()};$("tutorialMsg").append(b);
}
/* 拆掉整個 Phaser。迴圈可能已經停了，所以不等下一幀，直接執行它的銷毀流程 */
function destroyGame(){
  const old=phaserGame,s=battleScene;if(!old)return;
  if(s?.mode==="explore"&&s.hero?.active){S.posX=Math.round(s.hero.x);save()}
  /* v84 大地圖的房間：重建後站回原地（站在地面或台子上才記高度） */
  if(castleOn()&&s?.quest?.zoneId&&s.hero?.active&&s.hero.body.blocked.down)Castle.spot={room:s.quest.key,x:Math.round(s.hero.x),y:Math.round(s.hero.y)};
  resetBattleInput();
  if(!old.isBooted)old.dropped=true; /* 網頁還沒讀完、畫布還沒建：建好的那一刻自己收掉，才不會多一張畫布 */
  const canvases=[];
  try{for(const k of old.textures.getTextureKeys())for(const src of old.textures.get(k).source)if(src.image instanceof HTMLCanvasElement&&src.image!==old.canvas)canvases.push(src.image)}catch(e){}
  for(const step of [()=>old.scene.stop("Explore"),()=>{old.removeCanvas=true;old.runDestroy()},()=>old.loop.stop()])
    try{step()}catch(e){console.warn("拆除舊畫面",e)}
  for(const c of canvases)try{c.width=c.height=0}catch(e){}
  old.canvas?.remove();
  phaserGame=null;battleScene=null;
  if(bossArenaOn){bossArenaOn=false;BossUi.hide()}
  const bc=$("battleCountdown");if(bc)bc.textContent="";
}
function recoverGame(){
  const now=Date.now();rebuildAt=rebuildAt.filter(t=>now-t<60000);
  if(rebuildAt.length>=REBUILD_MAX){LoopGuard.gaveUp=true;bootFailed();return}
  rebuildAt.push(now);
  rebuilding=true;
  try{destroyGame();startExplore(true)}catch(e){console.error(e);bootFailed()}finally{rebuilding=false}
}
/* 看不到遊戲時先不重建（iOS 在背景拿不到新的繪圖環境），回到遊戲畫面再做 */
let rebuilding=false; /* 拆舊畫面時會順手關面板，面板關閉又會來問一次：正在重建就不要再重建，否則會留下兩張畫布 */
function recoverIfLost(){if(rebuilding)return true;if(!gameLost()||!gameOnScreen())return false;recoverGame();return true}
function watchContextLoss(game){
  const watch=()=>game.canvas?.addEventListener("webglcontextlost",()=>setTimeout(()=>{if(game===phaserGame)recoverIfLost()},0));
  if(game.canvas)watch();else game.events.once("boot",watch); /* 網頁還沒讀完就續玩（重新整理、慢裝置）：引擎會晚一點才建畫布 */
}
/* 遊戲時間與物理走同一個時鐘。Phaser 把瀏覽器時間直接交給場景，物理用的卻是平滑過、卡頓時會截短的間隔：
   瀏覽器卡住 0.4 秒時，攻擊動作會跳過 0.4 秒而人物只走一格，前踏與揮擊就對不上。改成場景時間＋物理間隔，
   卡頓等於整個遊戲停一下再接著走。載入與重選角色時也延續同一個時鐘，不跳回瀏覽器時間。
   panicMax:0 與不理會失焦＝不把間隔硬壓在 1/60 秒（否則 30 fps 裝置切回遊戲後或失焦時會變半速）。 */
let simDelta=0; /* 這一幀的遊戲時間間隔；補間動畫也用它（Phaser 預設用系統時間，卡頓後會比角色動作先走完） */
function syncGameClock(game){
  const loop=game.loop,start=loop.start;
  let now=0;
  game.events.on("prestep",(_,delta)=>{simDelta=delta});
  loop.blur=()=>{};
  loop.start=function(step){
    return start.call(loop,(time,raw)=>{
      const delta=Power.tick(game,time,raw);if(!delta&&raw)return; /* 省電：停住時不重畫、高更新率螢幕隔格畫（power.js） */
      const base=battleScene?.sys.isActive()?battleScene.time.now:now;
      now=base>0?base+delta:time;
      LoopGuard.run(game,()=>step(now,delta),delta);
    });
  };
}
function startExplore(force){
  if(bossArenaOn){bossArenaOn=false;force=true} /* 戰場不沿用：重開長廊 */
  AudioSfx.prepare(S.job,["ui-click","door",...sfxCues("attack",{job:S.job}).map(c=>c[0])]);
  const j=JOBS[S.job]; setBg("battle");
  setMsg(j.name+" Lv "+heroLv()+"　HP "+heroMaxHp(gearMods())+" 攻擊 "+Math.round(j.atk*levelMul(heroLv()))+" 暴擊 "+Math.round(j.crit*100)+
    "%。"+(castleOn()?"頭上出現「！」就"+useHint()+"。":"沿長廊往右探索，在門口看到「！」就"+useHint()+"，進房間闖關。")+"載入素材中…");
  if(typeof Phaser==="undefined"){
    setMsg("Phaser 載入失敗。可用上方「地圖」按鈕進房間上課，不扣分。");
    showTip($("tutorialMsg"),""); return;
  }
  battleActive=true;
  if(gameLost()||exploreBooting()&&phaserGame.isBooted)destroyGame(); /* 沿用不了：重新開一個 */
  watchBoot();
  const data=sceneData("explore");
  if(!phaserGame){
    phaserGame=new Phaser.Game({type:Phaser.AUTO,parent:"phaser-wrap",width:1170,height:540,
      audio:{noAudio:true},fps:{panicMax:0},callbacks:{postBoot:game=>{if(game.dropped){game.destroy(true);return}LoopGuard.attach(game);syncGameClock(game);Sharp.attach(game)}},
      render:{antialias:true,antialiasGL:true,roundPixels:false},backgroundColor:"#0a0d2b",
      physics:{default:"arcade",arcade:{gravity:{y:WORLD_GRAVITY},debug:false,
        fps:240}}, /* 手感優化：固定步進 60→240Hz：60Hz 步進在 90/120/144Hz 螢幕上約 4~6 成的畫面幀人物位置不動（忽停忽走）；
                      240Hz 步進每幀至少一步、位移均勻，縮短步長以降低穿地風險 */
      scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.NO_CENTER} /* 置中交給樣式表；引擎每次重算都改邊距，轉向時畫面會抖 */,scene:[BattleScene]});
    phaserGame.registry.set("battleData",data); /* 先給進場資料：下面任何一步出錯都不能讓場景拿到空資料 */
    watchContextLoss(phaserGame); /* 建好就開始看：啟動途中也可能被收回 */
    requestAnimationFrame(()=>refreshScale());
  }else if(!phaserGame.isBooted)phaserGame.registry.set("battleData",data); /* 網頁還沒讀完，引擎在等：沿用同一個，換成最新的進場資料 */
  else{
    phaserGame.scale.refresh();
    requestAnimationFrame(()=>refreshScale());
    if(!force&&!heroChanged()&&phaserGame.scene.isPaused("Explore")){setBooting(false);bootDone();resumeExplore();
      if(battleScene?.mode==="explore")battleScene.tutMsg()} /* 沿用現有場景，沒有載入 */
    else{const c=$("battleCountdown");if(c)c.textContent=""; /* 從獎勵戰直接換角色回長廊，倒數不殘留 */
      phaserGame.scene.start("Explore",data)}
  }
}
/* 戰鬥獎勵：同一探索場景切換成限時戰鬥（多石像鬼＋Boss 守衛），結束回探索 */
function startBattle(entryMessage,buffTopic=""){
  $("battleResult").textContent="";
  showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");
  if(typeof Phaser==="undefined"||!phaserGame){startExplore();return}
  battleActive=true;bossArenaOn=false;const bc=$("battleCountdown");if(bc)bc.textContent="戰鬥 03:00";
  phaserGame.scene.start("Explore",{...sceneData("battle"),entryMessage,buffTopic});
}
function transform(f){if(battleScene&&battleActive)battleScene.transform(f)}
function tryEnterDoor(){if(keyGameActive())battleScene.pressUp()}
function skipPractice(){if(keyGameActive()&&battleScene.practicing)battleScene.finishPractice(true)}
function finishBonus(){
 if(battleScene?.mode==="battle"&&!battleScene.dead&&canResumeExplore())battleScene.finish("提前返回");
}
/* ===== 正式 Boss 戰入口與離場：不寫 posX、不發碎片，HP 只由 completeBossStage 改變 ===== */
/* 戰場需要 boss.js 與 lesson.js 的題庫。 */
function canStartBossBattle(){return !!phaserGame&&typeof BossFight!=="undefined"&&!!BossFight.ready?.(window.LessonEngine?.BOSS_BANK)&&
  /* 舊版樣式沒有戰場橫幅 */getComputedStyle(document.documentElement).getPropertyValue("--boss-css").trim()==="50"&&roomUnlock("boss").open}
function startBossBattle(){
  if(bossArenaOn||S.boss<=0||!roomUnlock("boss").open)return;
  if(!canStartBossBattle()){openBossMissing("Boss 戰場的題庫或畫面資源尚未載入完成。請重新載入後再試一次，或先回到"+(castleOn()?"主幹":"信使長廊")+"。");return}
  Gates.enter("boss");
  if(battleScene?.mode==="explore"&&battleScene.hero?.active){S.posX=Math.round(battleScene.hero.x)} /* 離場回到原地 */
  journalLocation("boss");save(true);
  resetBattleInput();
  bossArenaOn=true;battleActive=true;currentRoom=null;
  $("battleResult").textContent="";setMsg("");showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");
  $("scr-game").classList.add("boss-mode");
  phaserGame.scene.start("Explore",sceneData("boss"));
  if(typeof flashHotkeyHint==="function")flashHotkeyHint("boss");
  requestAnimationFrame(()=>refreshScale());
}
function leaveBossArena(){
  if(!bossArenaOn)return false;
  bossArenaOn=false;resetBattleInput();if(typeof BossUi!=="undefined")BossUi.hide();
  phaserGame.scene.start("Explore",sceneData("explore"));
  return true;
}
function returnBossToBoard(){if(bossArenaOn)showBoss()}
function quitBossArena(){if(leaveBossArena()){journalLocation("hall");save(true);refreshChar();requestAnimationFrame(()=>refreshScale())}}
function endBattle(result){
  resetBattleInput();bossArenaOn=false;
  if(result){
   // 戰鬥是自選加值活動，掉落只供班級升級遺物，不代替任何座號發言。
   const shards=Number(result.kills>0)+Number(result.bossDown);
   if(shards)grantMoonShards(shards,"戰鬥獎勵");
   $("battleResult").textContent="戰鬥結算："+result.reason+"｜擊殺 "+result.kills+
    "｜愛心 "+result.hearts+(result.bossDown?"｜擊退守衛！":"")+"｜月光碎片 +"+shards;
  }
  const bc=$("battleCountdown");if(bc)bc.textContent="";
  /* 回到探索模式（同場景重啟、保留位置） */
  if(phaserGame&&typeof Phaser!=="undefined")phaserGame.scene.start("Explore",sceneData("explore"));
}
