/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：操作：觸控鍵、搖桿、鍵盤派送、按鍵提示、版面編輯、設定面板。 */
"use strict";
/* v21 鍵盤全交 Phaser（disableGlobalCapture），不再 window preventDefault 擋方向鍵/輸入欄 */
/* DOM 觸控按鈕 → BattleInput（鍵盤在 Phaser 場景內讀取，雙輸入並行） */
/* 觸控鍵的按下統一由 .skill-cluster 派送：外框（尤其玩家放大後）重疊時，由圓心離手指最近的鍵接收，不會兩顆同時觸發 */
const skillDown=new Map();
const touchOf=e=>e.pointerType==="mouse"?null:e.target;
document.querySelector(".skill-cluster")?.addEventListener("pointerdown",e=>{
  const own=e.target.closest?.(".skill");if(!own)return;
  let best=own,bd=Infinity;
  for(const el of skillDown.keys()){
    const r=el.getBoundingClientRect();
    if(!r.width||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)continue;
    const d=Math.hypot(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2));
    if(d>Math.min(r.width,r.height)/2)continue; /* 圓鍵的方形外角不搶別顆鍵 */
    if(d<bd){bd=d;best=el}}
  e.stopPropagation();skillDown.get(best)?.(e)});
function bindTouch(id, prop) {
  const el = $(id); if (!el) return;
  const pointers=new Map(); /* v23 多指：同鍵多指按住，放開一指不誤放。值＝手指一開始碰到的東西（滑鼠是 null） */
  resetTouchControls.push(()=>{
    for(const id of pointers.keys()){try{if(el.hasPointerCapture(id))el.releasePointerCapture(id)}catch(_){}}
    pointers.clear();el.classList.remove("pressed");
  });
  const on = e => { e.preventDefault(); if(!keyGameActive())return; pointers.set(e.pointerId,touchOf(e));
    try{el.setPointerCapture(e.pointerId)}catch(_){}
    if((prop==="dash"||prop==="magic")&&!BattleInput[prop])BattleInput[prop+"Tap"]=battleScene?.dashDirection(prop==="dash")||false;
    if(prop==="attack"){
      if(pointers.size===1&&battleScene.useByAttack()){el.classList.add("pressed");return} /* 這一下用在互動：不揮武器 */
      BattleInput.attackTap=battleScene.attackDirection();
    }
    BattleInput[prop] = true; if(prop==="jump")BattleInput.jumpTap=true;
    el.classList.add("pressed"); };
  const off = e => { e.preventDefault(); if(!pointers.delete(e.pointerId))return;
    if(!pointers.size){
      BattleInput[prop]=false;el.classList.remove("pressed");
      const cancelled=e.type!=="pointerup";
      if(cancelled)BattleInput[prop+"Tap"]=false;
      if(prop==="dash")battleScene?.releaseHoldInput(cancelled);
    }
    if(el.blur)el.blur(); /* 手感優化：放開即失焦：焦點留在按鈕上，之後按空白鍵會誤按它 */ };
  lostTouchChecks.push(on=>{for(const [id,from] of pointers)if(from&&!on.includes(from))off({type:"pointercancel",pointerId:id,preventDefault(){}})});
  skillDown.set(el,on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointercancel", off);
  el.addEventListener("lostpointercapture", off);
  el.addEventListener("contextmenu", e => e.preventDefault());
}
bindTouch("tJump", "jump"); bindTouch("tAtk", "attack"); bindTouch("tDash", "dash"); bindTouch("tMagic", "magic");
for(const [id,prop] of [["tDash","dashTap"],["tMagic","magicTap"]]){
  $(id).addEventListener("click",e=>{if(e.detail===0)BattleInput[prop]=battleScene?.dashDirection(prop==="dashTap")||false});
}
/* v23 變身鍵 pointerdown 觸發（不等 click）：搖桿＋攻擊＋變身可同時多指；同鍵再按切回人形。
   click 只處理鍵盤 Enter/Space（detail=0），避免 pointerdown 後 click 二次切換。 */
document.querySelectorAll(".skill-transform[data-form]").forEach(btn=>{
  const pointers=new Map();
  resetTouchControls.push(()=>{
    for(const id of pointers.keys()){try{if(btn.hasPointerCapture(id))btn.releasePointerCapture(id)}catch(_){}}
    pointers.clear();btn.classList.remove("pressed")});
  skillDown.set(btn,e=>{
    e.preventDefault();if(!keyGameActive())return;
    pointers.set(e.pointerId,touchOf(e));
    try{btn.setPointerCapture(e.pointerId)}catch(_){}
    btn.classList.add("pressed");if(btn.dataset.form==="狼")BattleInput.wolf=true;transform(btn.dataset.form);});
  const off=e=>{
    e.preventDefault();if(!pointers.delete(e.pointerId))return;
    if(!pointers.size){btn.classList.remove("pressed");if(btn.dataset.form==="狼")BattleInput.wolf=false}
    if(btn.blur)btn.blur()};
  ["pointerup","pointercancel","lostpointercapture"].forEach(t=>btn.addEventListener(t,off));
  lostTouchChecks.push(on=>{for(const [id,from] of pointers)if(from&&!on.includes(from))off({pointerId:id,preventDefault(){}})});
  btn.addEventListener("click",e=>{if(e.detail===0)transform(btn.dataset.form)});
  btn.addEventListener("contextmenu",e=>e.preventDefault());
});
updateSkillUI();

/* v23 鎖右鍵選單/長按選單/選取/圖片拖曳：遊戲畫面（主選單/選角/探索）一律擋，
   輸入欄位（input/textarea/select/contenteditable）保留正常右鍵與選取；課程面板文字可選取。 */
(function initContextLock(){
 const editable=t=>t&&t.closest&&t.closest("input,textarea,select,[contenteditable='true']");
 const gameScreen=t=>t&&t.closest&&t.closest("#scr-game,#scr-title,#scr-select");
 const guard=e=>{if(editable(e.target))return;if(gameScreen(e.target))e.preventDefault()};
 document.addEventListener("contextmenu",guard);
 document.addEventListener("dragstart",guard);
 document.addEventListener("selectstart",guard);
 document.querySelectorAll("img").forEach(im=>{im.draggable=false});
})();
/* v21 教學提示步驟未完成不淡出；只有戰鬥結算淡出 */
(function initHintFade(){
  ["battleResult"].forEach(id=>{
    const el=$(id);if(!el)return;let timer=null;
    const arm=()=>{el.classList.remove("hint-dim");clearTimeout(timer);
      if(el.textContent.trim())timer=setTimeout(()=>el.classList.add("hint-dim"),3000)};
    new MutationObserver(arm).observe(el,{childList:true,characterData:true,subtree:true});
    arm();
  });
})();
/* 浮動底座在拇指出圈時跟上，固定底座保留原位置。上推可輔助進門。 */
(function initJoystick(){
  const zone=$("joyZone"),base=$("joyBase"),knob=$("joyKnob");
  if(!zone||!base||!knob)return;
  let pid=null,cx=0,cy=0,doorArmed=true;
  let byTouch=false,movedAt=0,lastX=0,lastY=0,rival=null; /* rival＝搖桿已經有手指時，又按下來的那一根 */
  const scaleOf=()=>TouchLayout.scaleOf("joy");
  const R=()=>Math.max(34,Math.min(Math.max(52,base.offsetWidth*.36),base.offsetWidth/2))*scaleOf(); /* 平板的大搖桿行程跟著放大；手機仍是 52px */
  function setKnob(dx,dy){const k=scaleOf();dx/=k;dy/=k;knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`}
  function placeBase(x,y){
    const zr=zone.getBoundingClientRect(),bd=TouchLayout.bounds(),br=base.offsetWidth*scaleOf()/2;
    cx=Math.min(Math.max(x,Math.max(zr.left+4,bd.L)+br),Math.min(zr.right-4,bd.R)-br);
    cy=Math.min(Math.max(y,zr.top+br+4),Math.min(zr.bottom-4,bd.B+22)-br);
    base.style.left=(cx-zr.left)+"px";base.style.top=(cy-zr.top)+"px";
  }
  /* 上推＝互動。使用者 2027-01-01：手機移動時常常不小心觸發機關。
     走路時拇指會往上飄、左右換向會從上面滑過去，所以要「推得正、推得深、停一下」才算：
     正上方左右 22° 以內；從中間直接推上去停 0.11 秒（輕撥一下就放開也算），剛才還在走路就要停 0.3 秒。移動本身不受影響。
     斜著往上走（68～75°，還在範圍裡）不算：走路中、或推上去時還沒走到機關前，要扶正到 76° 以上或放開再推。 */
  const UP={deep:.7,lean:Math.tan(22*Math.PI/180),straight:.25,calm:110,walked:300,recent:320};
  let upTimer=0,walkAt=-1e9,flick=false,inUp=false,passing=false;
  const upOff=()=>{clearTimeout(upTimer);upTimer=0;flick=false};
  function fireUp(){
    upOff();
    if(pid===null||!doorArmed||!keyGameActive()||battleScene.flying||!battleScene.doorInRange())return;
    doorArmed=false;battleScene.pressUp(); /* 還沒開放的門也要回話，說明為什麼進不去 */
  }
  function aim(x,y){
    const now=performance.now(),up=-y>UP.deep&&Math.abs(x)<UP.lean*-y;
    if(!up){upOff();inUp=passing=false;if(Math.abs(x)>.35)walkAt=now;if(y>-.45)doorArmed=true;return}
    if(battleScene?.flying){upOff();doorArmed=false;return} /* 往上飛時變回人形，要先放開再上推才進門 */
    const slant=Math.abs(x)>=UP.straight*-y;
    if(!inUp){inUp=true;passing=slant&&(now-walkAt<UP.recent||!battleScene?.doorInRange?.())}
    else if(passing&&!slant)passing=false;
    if(passing){upOff();walkAt=now;return} /* 斜著走過機關：照常走，不停也不觸發 */
    if(battleScene?.hero?.body?.blocked.down&&keyGameActive()&&battleScene.doorInRange()){BattleInput.axisX=0;BattleInput.left=BattleInput.right=false} /* 正在推上：站定，不要滑出機關 */
    if(upTimer||!doorArmed||!battleScene?.doorInRange?.())return;
    flick=now-walkAt>=UP.recent;
    upTimer=setTimeout(fireUp,flick?UP.calm:UP.walked);
  }
  function release(){upOff();walkAt=-1e9;inUp=passing=false;pid=null;rival=null;BattleInput.axisX=0;BattleInput.axisY=0;BattleInput.joyActive=false;
    BattleInput.left=BattleInput.right=false;base.classList.remove("active");setKnob(0,0);TouchLayout.homeJoy()}
  resetTouchControls.push(()=>{if(!keepStick)release()});
  /* 固定搖桿：只在底座附近按下才算；手掌碰到遠處不可以搶，也不可以害原本那根放掉 */
  const reach=e=>{if(TouchLayout.data.joyMode!=="fixed")return true;const home=TouchLayout.joyCenter();return Math.hypot(e.clientX-home.x,e.clientY-home.y)<=base.offsetWidth*scaleOf()/2*1.6};
  function grab(e){
    pid=e.pointerId;byTouch=e.pointerType!=="mouse";movedAt=performance.now();lastX=e.clientX;lastY=e.clientY;rival=null;
    try{zone.setPointerCapture(pid)}catch(_){}
    if(TouchLayout.data.joyMode==="fixed"){const home=TouchLayout.joyCenter();cx=home.x;cy=home.y} /* 圓心固定在底座中心 */
    else placeBase(e.clientX,e.clientY);
    base.classList.add("active");BattleInput.joyActive=true;doorArmed=true;setKnob(0,0);
  }
  zone.addEventListener("pointerdown",e=>{
    e.preventDefault();
    if(!reach(e))return;
    if(pid===null||e.pointerId===pid)grab(e);
    else rival={pointerId:e.pointerId,pointerType:e.pointerType,clientX:e.clientX,clientY:e.clientY,x:e.clientX,y:e.clientY,at:performance.now()}});
  /* 原本那根手指已經不在：放掉；搖桿上剛好又按下一根，就換它 */
  const swap=()=>{const next={...rival,clientX:rival.x,clientY:rival.y};release();grab(next)}; /* 圓心放在它按下的地方，才知道往哪邊推 */
  lostTouchChecks.push((on,fingers)=>{
    if(pid===null||!byTouch)return;
    const here=fingers.filter(f=>zone.contains(f.target));
    if(!here.length)release();
    else if(here.length===1&&rival){ /* 剩一根：離誰最後的位置近就是誰 */
      const f=here[0],far=(x,y)=>Math.hypot(f.clientX-x,f.clientY-y);
      if(far(rival.clientX,rival.clientY)<far(lastX,lastY))swap();else rival=null}});
  zone.addEventListener("pointermove",e=>{
    /* 新的手指在推、舊的從那之後動都沒動：多半是系統沒清掉的舊手指，換新的接手 */
    if(rival&&e.pointerId===rival.pointerId){
      rival.clientX=e.clientX;rival.clientY=e.clientY;
      if(movedAt<rival.at&&Math.hypot(e.clientX-rival.x,e.clientY-rival.y)>24)swap()}
    if(e.pointerId!==pid)return;e.preventDefault();movedAt=performance.now();lastX=e.clientX;lastY=e.clientY;
    const r=R();
    let dx=e.clientX-cx,dy=e.clientY-cy,len=Math.hypot(dx,dy);
    if(len>r&&TouchLayout.data.joyMode!=="fixed"){
      placeBase(e.clientX-dx*r/len,e.clientY-dy*r/len);
      dx=e.clientX-cx;dy=e.clientY-cy;len=Math.hypot(dx,dy);
    }
    if(len>r){dx*=r/len;dy*=r/len}
    setKnob(dx,dy);
    const rawX=dx/r,rawY=dy/r,magnitude=Math.abs(rawX);
    const ax=magnitude<=.09?0:Math.sign(rawX)*(.38+.62*Math.min(1,(magnitude-.09)/.56));
    const ay=Math.abs(rawY)<.18?0:rawY;
    BattleInput.axisX=ax;BattleInput.axisY=ay;
    BattleInput.left=ax<-.05;BattleInput.right=ax>.05;
    aim(rawX,rawY);
  });
  ["pointerup","pointercancel","lostpointercapture"].forEach(t=>zone.addEventListener(t,e=>{
    if(t==="lostpointercapture"&&e.target!==zone)return; /* 按在底座上的手指換成由搖桿區接手，不是放開 */
    if(rival?.pointerId===e.pointerId)rival=null;
    if(e.pointerId===pid){e.preventDefault();if(t==="pointerup"&&upTimer&&flick)fireUp();release()}}));
  zone.addEventListener("contextmenu",e=>e.preventDefault());
})();
/* 雙指按住搖桿時，第二指點擊 DOM 按鈕只會發 pointerup 而不會發 click，這裡補觸發避免靜默失效。 */
$("skipPractice")?.addEventListener("pointerup",e=>{if(!e.isPrimary){e.preventDefault();skipPractice()}});

/* ===== v40 鍵盤事件派發：全域 keydown/keyup → KeyInput 狀態＋場景動作（鍵位來自設定） ===== */
const KeyCapture={slot:null};
/* v79 靠近可互動的東西：角色頭上出現符號，按「上」就觸發；提示文字統一用這一句 */
function useHint(){return isDesktop()?"按 "+KeyInput.first("door"):"往上推搖桿"}
function bridgeSignText(){return "斷橋 · 狼衝或蝠飛\n蝠飛時"+(isDesktop()?"按住 "+KeyInput.first("right"):"推搖桿往右")+"到對岸"}
function kbHint(a){const k=KeyInput.first(a);return /^[A-Za-z0-9]$/.test(k)?k+" ":k}
function kbSummary(){
 return KeyInput.first("left")+KeyInput.first("right")+" 移動・"+kbHint("jump")+"跳・"+kbHint("attack")+"攻擊・"+kbHint("skill")+"職技・"+kbHint("magic")+"魔法・"+
  KeyInput.first("door")+" 互動・"+KeyInput.first("wolf")+"/"+KeyInput.first("bat")+"/"+KeyInput.first("mist")+" 變身"}
function keyGameActive(){
 const sc=battleScene;
 return !!sc&&!!sc.kbReady&&!(typeof QuestUi!=="undefined"&&QuestUi.open)&&!sc.dead&&!sc.ended&&!KeyCapture.slot&&canResumeExplore()&&sc.scene.isActive()&&!sc.scene.isPaused()}
(function initKeyDispatch(){
 addEventListener("keydown",e=>{
  if(!e.code)return;
  const acts=KeyInput.actionsFor(e.code);
  /* 只在遊戲實際進行、焦點不在輸入欄、沒按 Ctrl／Alt／⌘ 時登記按下；暫停、設定、說明開著時一律忽略 */
  if(!acts.length||!keyGameActive())return;
  const sc=battleScene,typing=isTyping(),mod=e.ctrlKey||e.metaKey||e.altKey,plain=!typing&&!mod&&!e.repeat;
  if(!typing&&!mod&&(!e.repeat||KeyInput.down.has(e.code)))KeyInput.down.add(e.code); /* 暫停期間按住的鍵，恢復後的自動重複不算按下 */
  for(const a of acts){
   if(a==="attack"){if(plain)sc.keyAttack()}
   else if(a==="skill"){if(plain)sc.kbDashTap=sc.dashDirection(true)}
   else if(a==="magic"){if(plain)sc.kbMagicTap=sc.dashDirection()}
   else if(a==="wolf"){if(plain)sc.transform("狼")}
   else if(a==="bat"){if(plain)sc.transform("蝙蝠")}
   else if(a==="mist"){if(plain)sc.transform("霧")}
   else if(a==="door"){if(plain&&!(sc.flying&&e.code==="ArrowUp"))sc.pressUp()} /* 飛行中 ↑ 是往上飛 */
   else if(a==="jump"){if(plain)sc.kbJumpTap=true}}
  /* 空白鍵交給既有的 initSpaceGuard（避免按鈕被誤按）；其餘綁定鍵不讓瀏覽器做預設動作（捲動、快速尋找） */
  if(!typing&&!mod&&e.code!=="Space")e.preventDefault()});
 addEventListener("keyup",e=>{
  if(!e.code)return;
  KeyInput.down.delete(e.code);
  if(KeyInput.actionsFor(e.code).includes("skill"))battleScene?.releaseHoldInput(false);
 });
})();
/* ===== v40 提示文字隨按鍵設定更新（熱鍵列／操作說明／主選單底部）；v82 練習完成後 3 秒淡出，新變身或首進 Boss 短暫再現 ===== */
let hotkeyFadeTimer=null,hotkeyFlashSeen={boss:false,transform:new Set()};
function scheduleHotkeyFade(ms=3000){
 const row=document.querySelector(".hotkey-row");if(!row)return;
 clearTimeout(hotkeyFadeTimer);
 row.classList.remove("is-flash");delete row.dataset.flash;
 if(!S.tutorialDone||battleScene?.practicing){row.classList.remove("is-faded");return}
 hotkeyFadeTimer=setTimeout(()=>{if(S.tutorialDone&&!battleScene?.practicing)row.classList.add("is-faded")},ms);
}
function flashHotkeyHint(kind,keys){
 const row=document.querySelector(".hotkey-row");if(!row)return;
 if(kind==="boss"){
  if(hotkeyFlashSeen.boss)return;
  hotkeyFlashSeen.boss=true;
 }else if(kind==="transform"){
  const fresh=(keys||[]).filter(k=>!hotkeyFlashSeen.transform.has(k));
  if(!fresh.length)return;
  for(const key of fresh){
   hotkeyFlashSeen.transform.add(key);
   if(!isDesktop()&&typeof flashKey==="function")flashKey("t-"+key,4500);
  }
  row.dataset.flash=fresh.join(",");
 }
 row.classList.remove("is-faded");
 row.classList.add("is-flash");
 clearTimeout(hotkeyFadeTimer);
 hotkeyFadeTimer=setTimeout(()=>{
  row.classList.remove("is-flash");delete row.dataset.flash;
  if(S.tutorialDone&&!battleScene?.practicing)row.classList.add("is-faded");
 },4500);
}
function renderKeyHints(){
 const kbd=a=>KeyInput.codes(a).map(c=>'<span class="kbd">'+htmlText(keyName(c))+'</span>').join("／")||'<span class="kbd">未設定</span>';
 const row=document.querySelector(".hotkey-row");
 if(row){
  const i=(k,t,tag)=>'<span'+(tag?' data-hk="'+tag+'"':'')+'><i>'+htmlText(k)+'</i>'+t+'</span>';
  const form=(key,name)=>relicUnlocked(key)?i(KeyInput.first(key),name,key):"";
  row.innerHTML=i(KeyInput.first("left")+KeyInput.first("right"),"移動")+i(KeyInput.first("jump"),"跳")+i(KeyInput.first("attack"),"攻擊")+
   i(KeyInput.label("skill"),"職技")+i(KeyInput.label("magic"),"魔法")+i(KeyInput.first("door"),"互動")+
   form("wolf","狼衝")+form("bat","蝠飛")+form("mist","霧穿");
  scheduleHotkeyFade(3000)}
 const help=$("helpKeys"),status=key=>abilityAvailable(key)?"":"（還沒拿到，"+ABILITY_SEARCH+"）";
 if(help)help.innerHTML='<b>電腦</b><br>左 '+kbd("left")+'　右 '+kbd("right")+' 移動<br>'+
  kbd("jump")+' 跳躍・二段跳是空中再按一次'+status("airJump")+'；蝠、霧：上升（↑ 也可以）、'+kbd("down")+' 下降<br>'+
  kbd("attack")+' 攻擊（連按三連段，取消窗接續）<br>'+
  kbd("skill")+' 職技（人形著地，無冷卻。按住鐵壁／聚氣，跳躍或攻擊後會自動恢復；爆衝每按一次衝一次）<br>'+
  kbd("magic")+' 魔法（人形著地，與變身共用 MP）<br>'+
  kbd("door")+' 互動：對話、調查、搭升降籠、進守衛的門（角色頭上出現「！」時）　'+kbd("wolf")+' 狼衝'+status("wolf")+'　'+kbd("bat")+' 蝠飛'+status("bat")+'　'+kbd("mist")+' 霧穿'+status("mist")+'<br>狼按住越衝越快；蝠、霧點一下變身，上下左右飛，再點一次變回。<br>'+
  '<span class="small">按鍵可在「選單 → 設定」自行更換。</span>';
 const touchHelp=help?.nextElementSibling;
 if(touchHelp)touchHelp.innerHTML='<b>手機</b><br>左手推搖桿移動。角色頭上出現「！」時，往上推就能互動。<br>'+
  '右手操作攻擊、職技、魔法和跳躍。推搖桿可指定職技方向。二段跳'+status("airJump")+'是空中再按一次跳。<br>'+
  '狼衝'+status("wolf")+'・蝠飛'+status("bat")+'・霧穿'+status("mist")+'。狼點一下短衝，按住加速；蝠和霧用搖桿飛行，再點一次或魔力用完就變回。<br>'+
  '扇形遮罩表示冷卻，紅框表示缺魔，變身中亮金色。<br>'+
  '在「選單 → 設定」可調整按鍵位置、大小和透明度，或切換浮動與固定搖桿。';
 /* 首頁保留較舊的備援文案，遊戲載入後讓說明跟目前版本一致。 */
 for(const line of touchHelp?.nextElementSibling?.childNodes||[]){
  if(line.nodeType===3&&line.nodeValue.includes("變身完成房間"))line.nodeValue="變身和二段跳的道具可以在城裡找到。";
 }
 const foot=document.querySelector(".title-foot");
 if(foot){const door=KeyInput.first("door");
  foot.textContent="答錯不扣血，開口有經驗。左右移動・"+(door==="↑"?"上方向":door)+"互動・"+kbHint("jump")+"跳・"+kbHint("attack")+"攻擊・"+
   kbHint("skill")+"職技・"+kbHint("magic")+"魔法，手機左手搖桿、右手技能鍵。"}
 if(battleScene&&battleScene.kbReady){try{battleScene.tutMsg()}catch(_){}try{battleScene.bridgeSign?.setText(bridgeSignText())}catch(_){}}}

/* ===== v40 手機觸控鍵位置：每顆鍵／搖桿可拖曳、縮放、調透明度，存 localStorage；設定畫面與遊戲中都可進入調整 =====
   v41 右下弧形新版面：按鍵位置一律存「相對遊戲區的圓心座標（比例）」，不受其他鍵是否顯示、變身列怎麼排影響；
   存檔 v:3，舊版（無 v 或舊座標意義）的按鍵位置作廢，載入時只丟掉按鍵位置，搖桿與透明度設定保留。 */
const TouchLayout=(()=>{
 const STORE="yuexia-touch-layout-v1";
 const SEL={joy:"#joyBase",jump:"#tJump",atk:"#tAtk",dash:"#tDash",magic:"#tMagic",wolf:".skill-transform.t-wolf",bat:".skill-transform.t-bat",mist:".skill-transform.t-mist"};
 const NAMES={joy:"搖桿",jump:"跳躍",atk:"攻擊",dash:"職技",magic:"魔法",wolf:"狼",bat:"蝠",mist:"霧"};
 const BTN=["jump","atk","dash","magic","wolf","bat","mist"];
 const VERSION=3;
 const fresh=()=>({v:VERSION,alpha:1,joyMode:"float",joy:null,btn:{}});
 const lim=(v,lo,hi,d)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d;
 function sanitize(raw){
  const d=fresh();
  if(!raw||typeof raw!=="object")return d;
  d.alpha=lim(raw.alpha,.35,1,1);
  d.joyMode=raw.joyMode==="fixed"?"fixed":"float";
  if(raw.joy&&typeof raw.joy==="object")d.joy={x:lim(raw.joy.x,0,1,.1),y:lim(raw.joy.y,0,1,.8),s:lim(raw.joy.s,.6,1.6,1),o:lim(raw.joy.o,.35,1,1)};
  if(raw.v!==VERSION)return d; /* 舊版位置資料：按鍵位移作廢，直接重置 */
  for(const id of BTN){const b=raw.btn?.[id];
   if(b&&typeof b==="object"){
    const at=Number.isFinite(b.x)&&Number.isFinite(b.y); /* 只調大小或透明度的鍵沒有位置（x、y 為 null），照變身列排列 */
    d.btn[id]={x:at?lim(b.x,0,1,.5):null,y:at?lim(b.y,0,1,.5):null,s:lim(b.s,.6,1.6,1),o:lim(b.o,.35,1,1)}}}
  return d}
 let data=fresh();
 try{const raw=localStorage.getItem(STORE);if(raw)data=sanitize(JSON.parse(raw))}catch(_){data=fresh()}
 const el=id=>document.querySelector?.(SEL[id]);
 const game=()=>$("scr-game");
 let joyPos=null;
 const supported=!!(window.CSS&&CSS.supports&&CSS.supports("translate","1px 1px")&&CSS.supports("scale","1.5")&&CSS.supports("width","max(1px,2px)"));
 function save(){try{localStorage.setItem(STORE,JSON.stringify(data))}catch(_){}}
 let insetCache=null;
 function insets(){
  if(insetCache)return insetCache;
  const p=document.createElement("div");
  p.style.cssText="position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(p);const c=getComputedStyle(p);
  const r={t:parseFloat(c.paddingTop)||0,r:parseFloat(c.paddingRight)||0,b:parseFloat(c.paddingBottom)||0,l:parseFloat(c.paddingLeft)||0};
  p.remove();return insetCache=r}
 function bounds(){
  const g=game().getBoundingClientRect(),i=insets();
  let T=g.top+i.t+48;
  const bar=$("layoutBar");
  if(bar&&!bar.classList.contains("hidden"))T=Math.max(T,bar.getBoundingClientRect().bottom+6); /* 編輯中別讓按鍵跑到工具列底下 */
  /* L／R／B：搖桿用；L2／R2／BB：觸控鍵，離邊與安全區至少 12px（預設位置也是這個距離） */
  return{X:g.left,Y:g.top,W:g.width,H:g.height,L:g.left+i.l+4,R:g.right-i.r-4,T,B:g.bottom-i.b-22,L2:g.left+i.l+12,R2:g.right-i.r-12,BB:g.bottom-i.b-12}}
 const clamp=(v,lo,hi)=>hi<lo?(lo+hi)/2:Math.min(hi,Math.max(lo,v));
 /* 按鍵：沒自訂位置就照 CSS（弧形／變身列）；自訂過的用 fixed 的圓心座標（left/top＋translate -50%），脫離變身列 */
 function placeBtn(id,b){
  const e=el(id);if(!e)return null;
  const d=data.btn[id];
  if(d&&d.o<1)e.style.setProperty("--ctl-o",String(d.o));else e.style.removeProperty("--ctl-o"); /* 單鍵透明度用變數，與整體透明度、平時／按下的透明度相乘 */
  if(d&&d.s!==1)e.style.setProperty("--s",String(d.s));else e.style.removeProperty("--s"); /* 只縮放圓面，觸控外框仍 ≥44px */
  if(!d||d.x==null||d.y==null){e.classList.remove("ctl-custom");e.style.left=e.style.top="";return null}
  e.classList.add("ctl-custom");
  const hw=e.offsetWidth/2,hh=e.offsetHeight/2; /* 顯示變身鍵時重新量尺寸，套用已儲存的位置。 */
  const cx=clamp(b.X+d.x*b.W,b.L2+hw,b.R2-hw),cy=clamp(b.Y+d.y*b.H,b.T+hh,b.BB-hh);
  e.style.left=cx+"px";e.style.top=cy+"px";
  return{cx,cy}}
 function placeJoy(b){
  const zone=$("joyZone"),base=$("joyBase"),d=data.joy;if(!zone||!base)return null;
  if(!d){
   for(const k of["left","top","width","height","bottom"])zone.style[k]="";
   base.style.left=base.style.top="";base.style.removeProperty("--joy-scale");base.style.removeProperty("--ctl-o");joyPos=null;return null}
  if(d.s!==1)base.style.setProperty("--joy-scale",String(d.s));else base.style.removeProperty("--joy-scale");
  if(d.o<1)base.style.setProperty("--ctl-o",String(d.o));else base.style.removeProperty("--ctl-o");
  const half=base.offsetWidth*d.s/2;
  const cx=clamp(d.x*b.W,b.L+half,b.R-half),cy=clamp(d.y*b.H,b.T+half,b.B+22-half);
  const zw=Math.max(b.W*.44,half*3),zh=b.H*.72;
  const zl=clamp(cx-zw/2,0,b.W-zw),zt=Math.min(Math.max(cy-zh/2,48),b.H-zh);
  Object.assign(zone.style,{left:zl+"px",top:zt+"px",width:zw+"px",height:zh+"px",bottom:"auto"});
  joyPos={l:cx-zl,t:cy-zt};
  base.style.left=joyPos.l+"px";base.style.top=joyPos.t+"px";
  return{cx,cy}}
 function apply(){
  insetCache=null; /* 版面變動（縮放、旋轉）才重量安全區，遊玩中的按下／拖曳直接用快取 */
  const t=document.querySelector(".touch");if(t){if(data.alpha<1)t.style.setProperty("--all-o",String(data.alpha));else t.style.removeProperty("--all-o")} /* 整體透明度不套父層，由每顆鍵自己乘上去 */
  const g=game();if(!g||!supported)return;
  if(g.classList.contains("hidden")||!g.getBoundingClientRect().width)return;
  const b=bounds();for(const id of BTN)placeBtn(id,b);placeJoy(b)}
 function joyCenter(){const r=$("joyBase").getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}
 function homeJoy(){
  const base=$("joyBase");if(!base)return;
  if(joyPos){base.style.left=joyPos.l+"px";base.style.top=joyPos.t+"px"}else{base.style.left=base.style.top=""}}
 for(const id of Object.keys(SEL)){const e=el(id);if(e)e.dataset.ctl=id}
 addEventListener("touch-layout-refresh",()=>apply());
 return{
  get data(){return data},supported,NAMES,BTN,SEL,el,apply,save,joyCenter,homeJoy,bounds,
  isCustom:()=>!!data.joy||Object.keys(data.btn).length>0||data.alpha<1||data.joyMode!=="float",
  scaleOf:id=>(id==="joy"?data.joy?.s:data.btn[id]?.s)||1,
  opacityOf:id=>(id==="joy"?data.joy?.o:data.btn[id]?.o)??1,
  /* 單一按鍵／搖桿的透明度（與設定裡的整體透明度相乘） */
  setOpacity(id,v){
   v=lim(v,.35,1,1);const b=bounds();
   /* 只改透明度：保留存檔座標（畫面上的位置可能被編輯工具列暫時推開），不把夾制後的位置寫回去 */
   if(id==="joy"){const c=data.joy?{...data.joy}:(()=>{const j=joyCenter();return{x:j.x/b.W,y:j.y/b.H,s:1,o:1}})();c.o=v;data.joy=c;placeJoy(b);return}
   const c=data.btn[id]||{x:null,y:null,s:1,o:1};c.o=v;data.btn[id]=c;placeBtn(id,b)},
  setAlpha(v){data.alpha=lim(v,.35,1,1);apply();save()},
  setJoyMode(m){data.joyMode=m==="fixed"?"fixed":"float";save()},
  reset(){data=fresh();apply();save()},
  /* 把控制項放到指定圓心（視窗像素），回傳實際落點並記錄成相對遊戲區的比例 */
  move(id,x,y,s){
   const b=bounds();
   if(id==="joy"){
    const cur=data.joy||{x:0,y:0,s:1,o:1};data.joy={x:x/b.W,y:y/b.H,s:s??cur.s,o:cur.o??1};
    const r=placeJoy(b);if(r){data.joy.x=r.cx/b.W;data.joy.y=r.cy/b.H}return}
   const cur=data.btn[id]||{x:null,y:null,s:1,o:1};data.btn[id]={x:(x-b.X)/b.W,y:(y-b.Y)/b.H,s:s??cur.s,o:cur.o??1};
   const r=placeBtn(id,b);if(r){data.btn[id].x=(r.cx-b.X)/b.W;data.btn[id].y=(r.cy-b.Y)/b.H}},
  setScale(id,s){
   s=lim(s,.6,1.6,1);const b=bounds();
   if(id==="joy"){const c=data.joy?{...data.joy}:(()=>{const j=joyCenter();return{x:j.x/b.W,y:j.y/b.H,s:1,o:1}})();
    c.s=s;data.joy=c;const r=placeJoy(b);if(r){data.joy.x=r.cx/b.W;data.joy.y=r.cy/b.H}return}
   const c=data.btn[id]||{x:null,y:null,s:1,o:1};c.s=s;data.btn[id]=c;
   const r=placeBtn(id,b);if(r){c.x=(r.cx-b.X)/b.W;c.y=(r.cy-b.Y)/b.H}},
  /* 目前圓心（視窗像素）：不論有沒有自訂位置，量實際畫面 */
  centerOf(id){const e=el(id);if(!e)return{x:0,y:0};const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}}})();

/* ===== v40 觸控版面編輯器（拖曳＋大小＋透明度，方向鍵可微調） ===== */
const LayoutEditor=(()=>{
 let editing=false,sel="atk",drag=null,fromTitle=false;
 const bar=()=>$("layoutBar"),touch=()=>document.querySelector(".touch");
 function hit(x,y){
  /* 鍵很貼近：落在多顆鍵的範圍內時，選圓心最近的那顆；看不到（寬度 0）的鍵不算 */
  let best=null,bd=Infinity;
  for(const id of [...TouchLayout.BTN,"joy"]){
   const e=TouchLayout.el(id);if(!e)continue;const r=e.getBoundingClientRect(),p=4;
   if(!r.width||!(x>=r.left-p&&x<=r.right+p&&y>=r.top-p&&y<=r.bottom+p))continue;
   const d=Math.hypot(x-(r.left+r.width/2),y-(r.top+r.height/2));
   if(d<bd){bd=d;best=id}}
  return best}
 function select(id){
  sel=id;
  for(const k of Object.keys(TouchLayout.SEL)){const e=TouchLayout.el(k);if(e)e.classList.toggle("ctl-selected",k===id)}
  const name=$("layoutSelName"),size=$("layoutSize");
  if(name)name.textContent=id?TouchLayout.NAMES[id]:"（未選）";
  if(size){size.disabled=!id;size.value=Math.round((id?TouchLayout.scaleOf(id):1)*100);$("layoutSizeVal").textContent=size.value+"%"}
  const al=$("layoutAlpha");if(al){al.disabled=!id;al.value=Math.round((id?TouchLayout.opacityOf(id):1)*100);$("layoutAlphaVal").textContent=al.value+"%"}}
 function current(id){
  if(id==="joy"){const c=TouchLayout.joyCenter();return{x:c.x,y:c.y}}
  return TouchLayout.centerOf(id)}
 function onDown(e){
  if(!editing)return;
  e.preventDefault();e.stopPropagation();
  if(drag)return;
  const id=hit(e.clientX,e.clientY);select(id);
  if(!id)return;
  drag={pid:e.pointerId,id,sx:e.clientX,sy:e.clientY,o:current(id)}}
 function onMove(e){
  if(!drag||e.pointerId!==drag.pid)return;e.preventDefault();
  TouchLayout.move(drag.id,drag.o.x+e.clientX-drag.sx,drag.o.y+e.clientY-drag.sy)}
 function onUp(e){
  if(!drag||e.pointerId!==drag.pid)return;
  drag=null;TouchLayout.save()}
 function onKey(e){
  if(!editing)return;
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();finish();return}
  const step=e.shiftKey?16:4,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
  if(!d||!sel||isTyping())return;
  e.preventDefault();e.stopPropagation();
  const c=current(sel);TouchLayout.move(sel,c.x+d[0],c.y+d[1]);TouchLayout.save()}
 function start(){
  if(editing)return;
  const g=$("scr-game");
  fromTitle=g.classList.contains("hidden");
  document.body.classList.add("layout-editing");
  $("settingsPanel").classList.add("hidden");
  if(fromTitle){applySkillIcons(S.job||"builder");showScreen("scr-game");g.classList.add("layout-preview")}
  g.classList.add("layout-edit");
  editing=true;bar().classList.remove("hidden");
  requestAnimationFrame(()=>{TouchLayout.apply();select(sel||"atk")});
  setTimeout(()=>{$("layoutDone")?.focus?.({preventScroll:true})},30)}
 function finish(){
  if(!editing)return;
  editing=false;drag=null;TouchLayout.save();
  const g=$("scr-game");
  bar().classList.add("hidden");g.classList.remove("layout-edit","layout-preview");
  document.body.classList.remove("layout-editing");
  TouchLayout.apply(); /* 編輯中被工具列暫時推開的按鍵，離開後回到存檔位置 */
  for(const k of Object.keys(TouchLayout.SEL)){const e=TouchLayout.el(k);if(e)e.classList.remove("ctl-selected")}
  if(fromTitle){showTitle()}else resumeExplore();
  refreshTouchSettings()}
 const t=touch();
 if(t){
  t.addEventListener("pointerdown",onDown,true);
  addEventListener("pointermove",onMove,{passive:false});
  addEventListener("pointerup",onUp);addEventListener("pointercancel",onUp);
  t.addEventListener("click",e=>{if(editing){e.preventDefault();e.stopPropagation()}},true)}
 addEventListener("keydown",onKey,true);
 $("layoutSize")?.addEventListener("input",e=>{
  if(!sel)return;TouchLayout.setScale(sel,e.target.value/100);$("layoutSizeVal").textContent=e.target.value+"%"});
 $("layoutSize")?.addEventListener("change",()=>TouchLayout.save());
 $("layoutAlpha")?.addEventListener("input",e=>{
  if(!sel)return;TouchLayout.setOpacity(sel,e.target.value/100);$("layoutAlphaVal").textContent=e.target.value+"%"});
 $("layoutAlpha")?.addEventListener("change",()=>TouchLayout.save());
 $("layoutReset")?.addEventListener("click",()=>{TouchLayout.reset();select(sel)});
 $("layoutDone")?.addEventListener("click",finish);
 return{start,finish,select,get editing(){return editing}}})();
if(window.ResizeObserver&&$("scr-game"))new ResizeObserver(()=>TouchLayout.apply()).observe($("scr-game"));
addEventListener("orientationchange",()=>setTimeout(()=>TouchLayout.apply(),250));
TouchLayout.apply();

/* ===== v40 設定面板：按鍵設定（電腦）＋觸控版面（手機／平板）；主選單與遊戲中都能開 ===== */
let settingsReturnFocus=null,settingsKeyboardOpen=false;
function setKeyStatus(msg,bad){const s=$("keyStatus");if(!s)return;s.textContent=msg||"";s.classList.toggle("bad",!!bad)}
function renderKeyRows(){
 const rows=$("keyRows");if(!rows)return;
 const cap=KeyCapture.slot;
 rows.innerHTML=KEY_ACTIONS.map(a=>'<div class="key-row" role="listitem"><span class="key-name">'+htmlText(a.name)+'</span>'+
  [0,1].map(i=>{
   const c=KeyInput.slot(a.id,i),on=cap&&cap.a===a.id&&cap.i===i;
   const label=on?"請按鍵…":(c?keyName(c):(i?"＋":"未設定"));
   return '<button type="button" class="key-slot'+(on?" capturing":"")+(c?"":" empty")+'" data-act="'+a.id+'" data-slot="'+i+'" aria-label="'+
    htmlText(a.name+"，"+(i?"副鍵":"主鍵")+"，目前"+(on?"等待按鍵":keyName(c)))+'">'+htmlText(label)+'</button>'}).join("")+'</div>').join("");
 const rb=$("keyReset");if(rb)rb.disabled=KeyInput.isDefault()}
function startKeyCapture(a,i){
 KeyCapture.slot={a,i};KeyInput.clear();renderKeyRows();
 setKeyStatus("請按下新的按鍵（Esc 取消，Backspace 清除這一格）");
 document.querySelector('#keyRows .key-slot.capturing')?.focus({preventScroll:true})}
function cancelKeyCapture(msg){
 if(!KeyCapture.slot)return;KeyCapture.slot=null;renderKeyRows();setKeyStatus(msg||"")}
document.addEventListener("keydown",e=>{
 const c=KeyCapture.slot;if(!c)return;
 e.preventDefault();e.stopPropagation();
 if(e.repeat)return;
 if(e.key==="Escape"){cancelKeyCapture("已取消");return}
 let res,name=KEY_ACTIONS.find(x=>x.id===c.a).name;
 if(e.key==="Backspace"||e.key==="Delete")res=KeyInput.clearSlot(c.a,c.i);
 else if(e.ctrlKey||e.metaKey||e.altKey)res={ok:false,reason:"請單獨按一個鍵，不要搭配 Ctrl／Alt／⌘"};
 else res=KeyInput.set(c.a,c.i,e.code);
 KeyCapture.slot=null;renderKeyRows();
 if(res.ok){setKeyStatus(e.key==="Backspace"||e.key==="Delete"?"已清除「"+name+"」這一格":"「"+name+"」改為 "+keyName(e.code)+(res.note?"（"+res.note+"）":""));renderKeyHints()}
 else setKeyStatus(res.reason||"無法設定這個按鍵",true);
 $("keyRows")?.querySelector('.key-slot[data-act="'+c.a+'"][data-slot="'+c.i+'"]')?.focus({preventScroll:true})},true);
function resetKeyMap(){cancelKeyCapture();KeyInput.reset();renderKeyRows();renderKeyHints();setKeyStatus("已還原預設按鍵")}
function refreshTouchSettings(){
 const d=TouchLayout.data,mode=d.joyMode;
 document.querySelectorAll('input[name="joyMode"]').forEach(r=>{r.checked=r.value===mode});
 const a=Math.round(d.alpha*100),r=$("setAlpha");if(r){r.value=a;$("setAlphaVal").textContent=a+"%"}
 const eb=$("layoutEditBtn");if(eb){const desk=isDesktop();eb.disabled=desk||!TouchLayout.supported;eb.title=desk?"電腦版沒有觸控鍵，請在手機或平板調整":(!TouchLayout.supported?"這個瀏覽器版本太舊，不支援調整按鍵位置":"")}
 syncResetBtn();
 const note=$("touchNote");if(note)note.textContent=isDesktop()?"電腦版以鍵盤操作；這一區在手機或平板上才會用到。":"在手機上按「調整按鍵位置」，拖曳每顆鍵到順手的地方。"}
function syncResetBtn(){const rb=$("layoutResetBtn");if(rb)rb.disabled=!TouchLayout.isCustom()}
function openSettings(){
 $("appVersion").textContent="版本 "+GAME_VERSION;
 const p=$("settingsPanel");if(!p||!p.classList.contains("hidden"))return;
 settingsReturnFocus=document.activeElement;settingsKeyboardOpen=!!settingsReturnFocus?.matches?.(":focus-visible");
 const help=$("helpPanel");if(help&&!help.classList.contains("hidden"))help.classList.add("hidden");
 KeyCapture.slot=null;renderKeyRows();setKeyStatus("");refreshTouchSettings();refreshMuteUI();
 const desk=isDesktop();$("setKeys").open=desk;$("setTouch").open=!desk;
 p.classList.remove("hidden");
 if(battleScene)pauseExplore();
 $("settingsClose")?.focus({preventScroll:true})}
function closeSettings(){
 const p=$("settingsPanel");if(!p||p.classList.contains("hidden"))return;
 cancelKeyCapture();p.classList.add("hidden");
 resumeExplore();
 try{if(settingsKeyboardOpen)settingsReturnFocus?.focus?.({preventScroll:true});else settingsReturnFocus?.blur?.()}catch(_){}
 settingsReturnFocus=null}
(function initSettingsUI(){
 /* 焦點陷阱：設定開著時 Tab／Shift+Tab 只在設定卡片內循環，不會跑到背後的遊戲按鈕 */
 document.addEventListener("keydown",e=>{
  if(e.key!=="Tab")return;
  const p=["cloudPanel","pausePanel","settingsPanel","slotPanel","roomPanel","jobPanel","bossMissingPanel","proofPanel"].map($).find(x=>x&&!x.classList.contains("hidden"));if(!p)return;
  const items=[...p.querySelectorAll("a[href],button,input,summary,[tabindex]")].filter(x=>!x.disabled&&x.offsetParent&&x.tabIndex>=0);
  if(!items.length)return;
  const i=items.indexOf(document.activeElement),last=items.length-1;
  if(e.shiftKey&&(i<=0)){e.preventDefault();items[last].focus()}
  else if(!e.shiftKey&&(i===-1||i===last)){e.preventDefault();items[0].focus()}
  else if(i===-1){e.preventDefault();items[0].focus()}},true);
 $("keyRows")?.addEventListener("click",e=>{
  const b=e.target.closest(".key-slot");if(!b)return;
  startKeyCapture(b.dataset.act,+b.dataset.slot)});
 document.addEventListener("click",e=>{
  if(KeyCapture.slot&&!e.target.closest(".key-slot"))cancelKeyCapture()});
 $("keyReset")?.addEventListener("click",resetKeyMap);
 document.querySelectorAll('input[name="joyMode"]').forEach(r=>r.addEventListener("change",()=>{if(r.checked){TouchLayout.setJoyMode(r.value);syncResetBtn()}}));
 $("setAlpha")?.addEventListener("input",e=>{TouchLayout.setAlpha(e.target.value/100);$("setAlphaVal").textContent=e.target.value+"%";syncResetBtn()});
 $("layoutEditBtn")?.addEventListener("click",()=>LayoutEditor.start());
 $("layoutResetBtn")?.addEventListener("click",()=>{TouchLayout.reset();refreshTouchSettings()});
 $("btnSettingsHelp")?.addEventListener("click",()=>{closeSettings();toggleHelp(true)});
 $("settingsClose")?.addEventListener("click",closeSettings);
 $("settingsPanel")?.addEventListener("pointerdown",e=>{if(e.target===$("settingsPanel"))closeSettings()});
 $("pausePanel")?.addEventListener("click",e=>{if(e.target===$("pausePanel"))closeMenu()}); /* 用 click：放開後才關，不會誤按到底下的攻擊鍵 */
 renderKeyHints()})();

