/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：房名橫幅、併入裝備與等級方法、錯誤攔截、全螢幕與縮放、切到背景時暫停。 */
"use strict";
let roomBannerTimer=null;
function showRoomBanner(name){
 const el=$("roomBanner");if(!el||!name)return;
 clearTimeout(roomBannerTimer);document.body.classList.add("banner-on"); /* 盤面房：房名出現時提示框先讓位（style.css） */
 el.textContent=name;el.hidden=false;el.classList.remove("is-faded");
 void el.offsetWidth;
 el.classList.add("is-show");
 roomBannerTimer=setTimeout(()=>{
  el.classList.remove("is-show");el.classList.add("is-faded");
  roomBannerTimer=setTimeout(()=>{el.hidden=true;document.body.classList.remove("banner-on")},450); /* 淡完才放提示框出來，兩段字不疊 */
 },1150); /* v94 連淡出剛好 1.6 秒收完 */
}
if(BattleScene)Object.assign(BattleScene.prototype,GEAR_SCENE,LEVEL_SCENE); /* 裝備效果與打寶在 gear.js、升級與菁英怪在 level.js */

/* v30 錯誤防護：遊戲中任何未捕捉錯誤只提示，不跳回主選單 */
addEventListener("error",e=>{if(!$("scr-game").classList.contains("hidden")){console.error(e.error||e.message);
 setMsg("畫面小狀況已攔截，繼續探索即可；若卡住請按上方「地圖」。")}});
addEventListener("unhandledrejection",e=>{if(!$("scr-game").classList.contains("hidden"))console.error(e.reason)});
/* ===== v4 手機全螢幕：防捲動/下拉刷新/雙指縮放、虛擬鍵盤按壓回饋 ===== */
function goFullscreen(){
  const el=document.documentElement;
  const req=el.requestFullscreen||el.webkitRequestFullscreen;
  if(req){const p=req.call(el);if(p&&p.catch)p.catch(()=>{});
    if(screen.orientation&&screen.orientation.lock)screen.orientation.lock("landscape").catch(()=>{});
  }
}
document.addEventListener("touchmove",e=>{
  if(e.target.closest&&e.target.closest("textarea,input,#scr-main,#scr-student,#scr-select,.settings-card,.help-card,.tools-pane,.room-pane,.student-pane,.mr-card"))return;
  e.preventDefault();
},{passive:false});
document.addEventListener("gesturestart",e=>e.preventDefault());
document.addEventListener("dblclick",e=>e.preventDefault());
/* 引擎還沒建好畫布就別算，建好時它自己會量一次。
   手機轉向、從別的 app 跳回來時，「大小變了」會連續報好多次：併成一格只算一次，等它停下來再算最後一次。
   手機有時會把整頁捲開幾格，引擎量到的位置對不上就會每半秒重算、停不下來：順手捲回原位（正在打字時不動，鍵盤要推畫面） */
let scaleFrame=0,scaleTimer=0;
function fitScale(){
  if(!phaserGame?.canvas)return;
  if((window.scrollX||window.scrollY)&&!isTyping())window.scrollTo(0,0);
  phaserGame.scale?.refresh();
}
function refreshScale(){
  if(!scaleFrame)scaleFrame=requestAnimationFrame(()=>{scaleFrame=0;fitScale()});
  clearTimeout(scaleTimer);scaleTimer=setTimeout(fitScale,320);
}
/* 直拿平板按過「直著也能玩」：這次開著的期間不再擋畫面（手機沒有這顆鈕） */
(function initRotateOk(){
  const key="wangcheng-portrait-ok",on=()=>document.body.classList.add("rotate-ok");
  try{if(sessionStorage.getItem(key))on()}catch(_){}
  $("rotateOk")?.addEventListener("click",()=>{on();try{sessionStorage.setItem(key,"1")}catch(_){}});
})();
addEventListener("resize",refreshScale);
addEventListener("orientationchange",()=>setTimeout(refreshScale,120));
if(window.visualViewport)visualViewport.addEventListener("resize",refreshScale);
addEventListener("blur",()=>{resetBattleInput();resetSceneKeys()});
addEventListener("focus",()=>AudioSfx.resume());
addEventListener("pagehide",()=>{pauseExplore();AudioSfx.suspend()});
addEventListener("pageshow",()=>AudioSfx.resume());
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){pauseExplore();AudioSfx.suspend()}
  else{AudioSfx.resume();resumeExplore()}
});
/* 手感優化：遊戲中焦點若停在按鈕（點過靜音/地圖/技能鍵），按空白跳躍會同時「按下」那顆按鈕（靜音被切、跳到地圖）。
   移開遊戲按鈕的焦點，讓 Phaser 收到未被 preventDefault 攔截的按下和放開事件。 */
(function initSpaceGuard(){
  const guard=e=>{
    if(e.code!=="Space"&&e.key!==" ")return;
    if(!canResumeExplore())return;
    const g=$("scr-game");
    const t=e.target;if(!t||t.tagName!=="BUTTON"||!g.contains(t))return;
    t.blur()};
  document.addEventListener("keydown",guard,true);
  document.addEventListener("keyup",guard,true);
})();
document.querySelectorAll(".touch button").forEach(b=>{
  const on=e=>{b.classList.add("pressed")};
  const off=e=>{
    /* 手指仍被按鍵捕捉（長按職技滑出邊界）時維持按下外觀。 */
    if(e?.type==="pointerleave"&&b.hasPointerCapture?.(e.pointerId))return;
    b.classList.remove("pressed");
  };
  b.addEventListener("pointerdown",on);
  ["pointerup","pointerleave","pointercancel","lostpointercapture"].forEach(t=>b.addEventListener(t,off));
  b.addEventListener("contextmenu",e=>e.preventDefault());
});
