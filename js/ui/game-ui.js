/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：介面流程：提示框、遊戲選單、按鍵對照、圖片預載、開始與進場、大地圖與房間面板、老師工具、課程與過關。 */
"use strict";
function revealAnswer(btn){
 const answer=btn.nextElementSibling;
 if(currentRoom){
  if(!revealedRooms.has(S.cls))revealedRooms.set(S.cls,new Set());
  revealedRooms.get(S.cls).add(currentRoom.id);
 }
 answer.classList.remove("hidden");btn.classList.add("hidden");playCue("quiz-ok");
 answer.scrollIntoView({block:"nearest"});
}
/* v21 單一提示框：所有 battleMsg 訊息改寫 tutorialMsg */
/* 一般探索提示約 6 秒淡出；練習、錯誤、讀題與教師提示持續（預設持續，避免漏掉錯誤訊息）。 */
const EXPLORE_HINT_MS=6000;
let exploreHintTimer=null;
function showTip(el,txt,fade){
 if(!el)return;
 clearTimeout(exploreHintTimer);el.classList.remove("hint-faded");el.textContent=txt;
 /* 盤面房的提示照字數停 4.5 秒起跳就收起來，讓出盤面上方 */
 const ms=document.body?.classList?.contains("in-puzzle")?Math.min(EXPLORE_HINT_MS*1.5,Math.max(4500,(txt||"").length*140)):EXPLORE_HINT_MS;
 if(fade&&txt)exploreHintTimer=setTimeout(()=>el.classList.add("hint-faded"),ms);
}
function setMsg(txt,fade=false){showTip($("tutorialMsg"),txt,fade);
 const old=$("battleMsg");if(old)old.textContent=txt}
function toggleHelp(show){const el=$("helpPanel");if(!el)return;
 if(show===true||show===undefined&&el.classList.contains("hidden"))renderKeyHints();
 el.classList.toggle("hidden",show===undefined?!el.classList.contains("hidden"):!show);
 if(!el.classList.contains("hidden")){if(battleScene)pauseExplore()}else resumeExplore()}
/* v64 遊戲選單：Esc 或右上角「選單」。說明／設定開著時 Esc 先關它們。 */
let menuReturnFocus=null;
function openMenu(){const p=$("pausePanel");if(!p||!p.classList.contains("hidden")||$("scr-game").classList.contains("hidden")||overlayOpen())return;
 menuReturnFocus=document.activeElement;refreshMuteUI();
 const inBoss=!!bossArenaOn;
 p.classList.toggle("is-boss",inBoss);
 const br=$("menuBossRow");if(br)br.hidden=!inBoss;
 $("menuJob").hidden=!Teacher.is(); /* v80 學生到歇腳間轉職 */
 if(typeof Story!=="undefined")Story.goalInto("menuStory"); /* v94 選單最上面一行：主線 */
 const mm=$("menuMeta");if(mm&&JOBS[S.job])mm.textContent=JOBS[S.job].name+"（"+S.gender+"）・"+S.cls+"班・"+S.lit.length+"/5房・線索 "+(S.clues?S.clues.length:0);
 if(inBoss&&battleScene?.bossFight)battleScene.bossFight.userPaused=true;
 p.classList.remove("hidden");if(battleScene)pauseExplore();
 $("menuSave").textContent=unsaved()?"存檔（有新進度）":"存檔";menuPage("main",false);
 (inBoss?$("menuBossResume"):$("menuResume"))?.focus({preventScroll:true})}
function closeMenu(resume=true){const p=$("pausePanel");if(!p||p.classList.contains("hidden"))return;
 const wasBoss=p.classList.contains("is-boss");
 p.classList.add("hidden");p.classList.remove("is-boss");
 const br=$("menuBossRow");if(br)br.hidden=true;
 if(wasBoss&&resume&&battleScene?.bossFight)battleScene.bossFight.userPaused=false;
 const back=menuReturnFocus;menuReturnFocus=null;if(resume)resumeExplore();
 if(resume&&document.body.dataset.input==="keyboard"&&back&&back!==document.body&&back.isConnected&&back.getClientRects?.().length)back.focus({preventScroll:true});
 else{back?.blur?.();document.activeElement?.blur?.();}}
/* 換到別的畫面時維持暫停，由那個畫面關閉時恢復 */
function menuGo(fn,resume=false){const fight=bossArenaOn&&battleScene?.bossFight;closeMenu(resume);if(fight)fight.userPaused=false;fn()} /* 最終 Boss：設定、說明關掉後要能接著打 */
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||e.repeat)return;
 if(typeof KeyCapture!=="undefined"&&KeyCapture.slot)return;
 if(menuPage.sub()){menuPage("main");return}
 if(overlayOpen()){closeMenu();toggleHelp(false);closeSettings();closeTeacher();closeSlots();closeRoomPanel();closeBossMissing();if(typeof closeJobPanel==="function")closeJobPanel();if(typeof closeProof==="function")closeProof();if(typeof CloudUI!=="undefined")CloudUI.dismiss();return}
 toggleHelp(false);
 if(!$("scr-game").classList.contains("hidden"))openMenu()});
function isDesktop(){return matchMedia("(hover:hover) and (pointer:fine)").matches}
function refreshInputMode(){document.body.dataset.input=isDesktop()?"keyboard":"touch"}
refreshInputMode();
if(window.matchMedia){const mq=matchMedia("(hover:hover) and (pointer:fine)");
 if(mq.addEventListener)mq.addEventListener("change",refreshInputMode)}
applyClass(S.cls);guardAuto(migratedLiveAbilities);refreshMuteUI();
/* ===== v40 按鍵設定：動作→按鍵（以 e.code 記錄，與鍵盤配置無關），可重新綁定並存 localStorage ===== */
const KEY_ACTIONS=[
 {id:"left",name:"向左移動",def:["ArrowLeft","KeyA"]},
 {id:"right",name:"向右移動",def:["ArrowRight","KeyD"]},
 {id:"jump",name:"跳躍（蝠、霧：上升）",def:["Space","KeyW"]},
 {id:"down",name:"蝠、霧下降",def:["ArrowDown","KeyS"]},
 {id:"attack",name:"攻擊",def:["KeyZ","KeyJ"]},
 {id:"skill",name:"職技",def:["KeyX","KeyK"]},
 {id:"magic",name:"魔法",def:["KeyC","KeyL"]},
 {id:"door",name:"互動",def:["ArrowUp",""]},
 {id:"wolf",name:"變身：狼衝",def:["Digit1",""]},
 {id:"bat",name:"變身：蝠飛",def:["Digit2",""]},
 {id:"mist",name:"變身：霧穿",def:["Digit3",""]}];
const KEY_STORE="yuexia-keymap-v1";
const KEY_BLOCKED=new Set(["Escape","Tab","Enter","NumpadEnter","CapsLock","ContextMenu","MetaLeft","MetaRight","OSLeft","OSRight",
 "ControlLeft","ControlRight","AltLeft","AltRight","NumLock","ScrollLock","Pause","PrintScreen","Insert","Delete","Backspace","Unidentified"]);
const KEY_VALID=/^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal)|Arrow(Left|Right|Up|Down)|Space|ShiftLeft|ShiftRight|Semicolon|Comma|Period|Slash|Backslash|IntlBackslash|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote|Home|End|PageUp|PageDown)$/;
function keyAllowed(code){return typeof code==="string"&&KEY_VALID.test(code)&&!KEY_BLOCKED.has(code)}
function keyName(code){
 if(!code)return "未設定";
 const fixed={ArrowLeft:"←",ArrowRight:"→",ArrowUp:"↑",ArrowDown:"↓",Space:"空白",Semicolon:";",Comma:",",Period:".",Slash:"/",
  Backslash:"\\",Quote:"'",BracketLeft:"[",BracketRight:"]",Minus:"-",Equal:"=",Backquote:"`",ShiftLeft:"左Shift",ShiftRight:"右Shift",
  Home:"Home",End:"End",PageUp:"PgUp",PageDown:"PgDn",NumpadAdd:"小鍵盤+",NumpadSubtract:"小鍵盤-",NumpadMultiply:"小鍵盤*",
  NumpadDivide:"小鍵盤/",NumpadDecimal:"小鍵盤."};
 if(fixed[code])return fixed[code];
 let m=/^Key([A-Z])$/.exec(code);if(m)return m[1];
 m=/^Digit(\d)$/.exec(code);if(m)return m[1];
 m=/^Numpad(\d)$/.exec(code);if(m)return "小鍵盤"+m[1];
 return code}
const KeyInput=(()=>{
 const down=new Set();
 const defaults=()=>{const m={};for(const a of KEY_ACTIONS)m[a.id]=a.def.slice();return m};
 function sanitize(raw){
  if(!raw||typeof raw!=="object")return defaults();
  const used=new Set(),out={};
  for(const a of KEY_ACTIONS)out[a.id]=["",""];
  /* 保留原本的格位（清掉主鍵、只留副鍵也照原樣）；先處理主鍵再處理副鍵，重複或無效的丟掉 */
  for(const i of [0,1])for(const a of KEY_ACTIONS){
   const c=Array.isArray(raw[a.id])?raw[a.id][i]:"";
   if(keyAllowed(c)&&!used.has(c)){out[a.id][i]=c;used.add(c)}}
  for(const a of KEY_ACTIONS)if(!out[a.id][0]&&!out[a.id][1]){
   const c=a.def.find(k=>k&&!used.has(k));
   if(!c)return defaults();
   out[a.id][0]=c;used.add(c)}
  return out};
 let map=defaults();
 try{const raw=localStorage.getItem(KEY_STORE);if(raw)map=sanitize(JSON.parse(raw))}catch(_){map=defaults()}
 const persist=()=>{try{localStorage.setItem(KEY_STORE,JSON.stringify(map))}catch(_){}};
 const nameOf=id=>KEY_ACTIONS.find(a=>a.id===id)?.name||id;
 return{
  down,
  codes:a=>(map[a]||[]).filter(Boolean),
  slot:(a,i)=>map[a]?.[i]||"",
  isDown:a=>(map[a]||[]).some(c=>c&&down.has(c)),
  actionsFor:code=>KEY_ACTIONS.filter(a=>map[a.id].includes(code)).map(a=>a.id),
  label:a=>{const c=(map[a]||[]).filter(Boolean);return c.length?c.map(keyName).join("／"):"未設定"},
  first:a=>{const c=(map[a]||[]).find(Boolean);return c?keyName(c):"未設定"},
  clear:()=>down.clear(),
  isDefault:()=>KEY_ACTIONS.every(a=>map[a.id][0]===a.def[0]&&map[a.id][1]===a.def[1]),
  reset(){map=defaults();persist()},
  /* 指定格子綁新鍵：被別的格子佔用時兩格互換；互換會讓對方完全沒有按鍵時拒絕 */
  set(a,slot,code){
   if(!map[a]||!keyAllowed(code))return{ok:false,reason:"這個按鍵不能使用"};
   const prev=map[a][slot];
   if(prev===code)return{ok:true,note:""};
   let holder=null;
   for(const b of KEY_ACTIONS)for(let j=0;j<2;j++)if(map[b.id][j]===code&&!(b.id===a&&j===slot))holder={id:b.id,j};
   if(holder){
    const other=map[holder.id][1-holder.j];
    if(!prev&&!other&&holder.id!==a)return{ok:false,reason:"「"+nameOf(holder.id)+"」至少要保留一個按鍵，請先為它設定其他按鍵"};
    map[holder.id][holder.j]=prev}
   map[a][slot]=code;persist();
   return{ok:true,note:holder&&holder.id!==a?"與「"+nameOf(holder.id)+"」互換":holder?"主副鍵互換":""}},
  clearSlot(a,slot){
   if(!map[a]||!map[a][slot])return{ok:true};
   if(!map[a][1-slot])return{ok:false,reason:"「"+nameOf(a)+"」至少要保留一個按鍵"};
   map[a][slot]="";persist();return{ok:true}}}})();
function isTyping(){return !!document.activeElement?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable=false])")}
/* 標題只等選角與每一間房都用得到的素材；戰鬥貼圖由所選角色和所在場景決定。
   舊長廊的石牆與亮門、Boss 門大地圖上看不到，等真的進到用得到的場景才抓（preload）。 */
/* 立繪：這三張的舊圖右邊夾到別張圖的碎片，用清乾淨的版本。要立繪一律問這裡。 */
function heroPortrait(art){return "assets/hd97/portrait/portrait-"+art+".webp"}
const CRITICAL_ASSETS=[
 "assets/hd94/ui/menu-castle.webp","assets/hd97/ui/select-hall.webp","assets/hd13/floor-hd.webp","assets/hd94/props/door.webp",
 ...["builder","mechanic","appraiser"].flatMap(j=>["m","f"].map(g=>heroPortrait(j+"-"+g))),
 ...["builder","mechanic","appraiser"].map(j=>`assets/hd14/weapon-${j}.webp`)
];
const HERO_DIR="assets/hd65/";
/* v92.2 站立圖改用攻擊圖條裡的同一個人、同一個比例：以前站立圖是另一套較瘦、頭較小的畫法，一停下來像縮小。鑑定師兩套本來就一致 */
const motionFile=(art,action)=>HERO_MOTION[art]?.[action]?.new?.file||HERO_DIR+"hero-"+art+"-"+action+".webp"; /* v42 新動作圖的原圖路徑 */
const HERO_STAND_DIR=sheet=>/appraiser/.test(sheet)?HERO_DIR:"assets/hd922/";
const HERO_HURT_DIR=sheet=>/mechanic/.test(sheet)?"hd922":"hd65"; /* 盜賊受傷的最後兩格就是站立 */
const HERO_JUMP_DIR=sheet=>sheet==="hero-builder-m"?"hd95":"hd65"; /* v95 男戰士騰空兩格的頭髮缺一塊，用同一張圖的頭髮補回來 */
const FORM_ASSETS={wolf:"assets/hd53/form-wolf-low.webp",mist:"assets/hd23/form-mist-drift.webp",bat:"assets/hd23/form-bat-fly.webp"}; /* 實際下載裁好的那張（hero-pack.js） */
const CHARGE_ASSETS=Object.fromEntries(["m","f"].map(g=>
  ["hero-appraiser-"+g,HERO_DIR+"hero-appraiser-"+g+"-charge.webp"]));
const GUARD_ASSETS={
  "hero-builder-m":HERO_DIR+"hero-builder-m-guard.webp",
  "hero-builder-f":HERO_DIR+"hero-builder-f-guard.webp"
};
let preloadState={done:false,failed:[],promise:null,loaded:0};
function loadOneAsset(src){return new Promise((resolve,reject)=>{
 let tries=0;const attempt=()=>{const im=new Image();let settled=false;
  const timer=setTimeout(()=>{if(!settled){settled=true;fail()}},20000);
  const fail=()=>{clearTimeout(timer);if(++tries<3)setTimeout(attempt,400*tries);else reject(src)};
  im.onload=()=>{if(settled)return;settled=true;clearTimeout(timer);
    // 只解碼選角的六張小立繪，角色動畫長圖仍由 Phaser 按需載入。
    if(/\/(portrait|hero)-/.test(src)&&im.decode)im.decode().then(resolve,resolve);
    else resolve()};
  im.onerror=()=>{if(!settled){settled=true;fail()}};
  im.src=src+(tries?"?retry="+tries:"")};attempt()})}
function preloadAssets(list){
 const ov=$("loadingOverlay");if(ov)ov.classList.remove("hidden");
 const retry=$("loadRetry");if(retry)retry.classList.add("hidden");
 let done=0;const failed=[];
 const upd=()=>{const pct=Math.round(done/list.length*100);
   if($("loadFill"))$("loadFill").style.width=pct+"%";
   if($("loadText"))$("loadText").textContent=`載入城堡素材中… ${pct}%（${done}/${list.length}）`};
 upd();
 return Promise.all(list.map(src=>loadOneAsset(src).catch(()=>failed.push(src)).then(()=>{done++;upd()})))
  .then(()=>{preloadState.loaded+=list.length-failed.length;preloadState.failed=failed;
   if(failed.length){if($("loadText"))$("loadText").textContent=`有 ${failed.length} 張圖片載入失敗，請檢查網路後重試。`;
     if(retry)retry.classList.remove("hidden");throw failed}
   preloadState.done=true;if(ov)ov.classList.add("hidden");return true})}
function ensurePreloaded(){
 if(preloadState.done)return Promise.resolve(true);
 if(!preloadState.promise)preloadState.promise=preloadAssets(CRITICAL_ASSETS)
   .catch(e=>{preloadState.promise=null;throw e});
 return preloadState.promise}
/* 進長廊、停下來約 2 秒才做的事：放行配樂；練習做完了，就用低優先權先抓裝備小圖（裝備頁、結算、掉寶離線也有圖）
   和下一間開放、還沒點亮的關 */
const prefetchedRooms=new Set();let iconsKept=false;
const quietFetch=urls=>Promise.all(urls.map(url=>fetch(url,{priority:"low"}).then(res=>{if(!res.ok)throw Error("預抓失敗");return res.arrayBuffer()})));
/* v84 大地圖開著沒有長廊：主幹、雲渡口、城裡任何一間沒在打架的時候，停下來也做同樣的事 */
function idleSpot(scene){return scene.mode==="explore"||castleOn()&&!!scene.quest?.zoneId&&scene.quest.phase!=="intro"&&scene.quest.phase!=="fight"}
function loadWhenIdle(scene){
 const later=()=>scene.time.delayedCall(2000,run);
 const run=()=>{
  if(battleScene!==scene)return;
  if(!idleSpot(scene))return castleOn()?later():undefined;
  if(document.hidden||Math.abs(scene.hero.body.velocity.x)>1||!scene.hero.body.blocked.down)return later();
  if(typeof Music!=="undefined")Music.allow?.();
  if(scene.practicing)return later();
  if(!iconsKept){iconsKept=true;quietFetch(GEAR.map(gearIcon)).catch(()=>iconsKept=false)}
  if(castleOn()&&scene.quest?.zoneId)Castle.prefetchNeighbors(scene,scene.quest.key,true); /* 隔壁房的背景與小怪先抓，走過去不必等 */
  const r=nextRoom(),data=r&&questRoomData(r.id);
  if(!data||prefetchedRooms.has(r.id))return;
  const f=typeof FOE_ART==="undefined"?null:FOE_ART[data.boss?.pose];
  prefetchedRooms.add(r.id);
  /* 下一關是分區房間（城門、信使大廳）時，先抓走進去那一間的圖（舊單一房間那些圖用不到了） */
  const zone=castleOn()&&Castle.zone(r.id),door=zone&&zone.rooms[zone.start]?.built?zone.start:typeof Zones!=="undefined"&&Zones.active(r.id)?ZONES.start:null;
  const art=door?Zones.textures(door).map(e=>e[1]):Object.values(questTexMap(r.id));
  quietFetch([...new Set([...art,...(f?[FOE_DIR+f.file]:[])])]).catch(()=>prefetchedRooms.delete(r.id));
 };
 later()
}
function retryPreload(){const list=preloadState.failed.length?preloadState.failed.slice():CRITICAL_ASSETS;
 preloadState.promise=preloadAssets(list).catch(e=>{preloadState.promise=null;throw e});
 return preloadState.promise.catch(()=>{})}
async function showSelect(){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();try{await ensurePreloaded()}catch(e){return}setBg("select");showScreen("scr-select");
 $("topbar").classList.add("hidden");pickedJob=S.job;pickedGender=S.gender;applyClass(S.cls);renderJobs();renderPreview()}
$("cls").addEventListener("change",()=>{
 const cls=$("cls").value.trim();
 if(Object.hasOwn(S.classes,cls)){
  const c=classState(cls);$("seatMin").value=c.seatMin;$("seatMax").value=c.seatMax;
 }
});
function startGame(){
 const min=+$("seatMin").value,max=+$("seatMax").value;
 if(!seatRangeValid(min,max)){alert("請輸入由小到大的正整數座號，範圍最多 1000 人。");return}
 if(document.activeElement?.blur)document.activeElement.blur();
 S.job=pickedJob;S.gender=pickedGender;syncClass();applyClass($("cls").value.trim()||"112");
 renderKeyHints();
 S.seatMin=min;S.seatMax=max;$("seatMin").value=min;$("seatMax").value=max;
 const fresh=Intro.due(); /* 全新的一局才播開場（intro.js） */
 resetClassPanel();S.started=true;S.posX=300;
 if(!S.savedMark&&!hasProgress({...S,started:false}))markSaved(-1,0); /* 剛開局、什麼都還沒做，不必提醒存檔 */
 save();if(fresh)Intro.play();enterExplore(true)
}
function continueGame(){syncAuto();if(hasLive())enterFromJournal(false);else loadAuto()}
let enteringExplore=false,enterAgain=false,pendingJournalRoom=null;
/* v84 大地圖開著時沒有「信使長廊」：進場、讀檔、打完回來都是主幹的房間，字樣跟著換 */
function castleOn(){return typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"}
function hallName(){return castleOn()?"主幹":"長廊"}
const PIER_PRACTICE_X=1340,PIER_BOARD_X=[600,1150]; /* 雲渡口上陪練骷髏、上課石碑站的位置 */
const PIER_NUDGE_X=1470,PIER_NUDGE_STONE_X=1575; /* 快走出右緣時提醒沒做完的練習 */
async function enterExplore(force){
 if(enteringExplore){enterAgain=enterAgain||!!force;return} /* 剛進場又換了一份進度：等這次進完再重開，不可以吞掉 */
 enteringExplore=true;
 try{await ensurePreloaded()}catch(e){enteringExplore=false;return}
 if(typeof UI97!=="undefined")await UI97.fontsReady();
 setInGameFlag(true); /* v30 就算 iOS 殺頁重載，也直接回遊戲不回主選單 */
 setBooting(true); /* 場景建立完成才清掉 */
 setBg("battle");showScreen("scr-game");$("topbar").classList.add("hidden");applySkillIcons(S.job);
 try{refreshChar();startExplore(force)}catch(err){console.error(err);
  setMsg("進入城堡時出了點狀況，正在重新嘗試…");
  setTimeout(()=>{try{startExplore(true)}catch(e2){console.error(e2);bootFailed()}},600)}
 finally{setTimeout(()=>{enteringExplore=false;if(enterAgain){enterAgain=false;enterExplore(true)}},800)}}
function grantDrop(room){const g=GEAR.find(g=>g.room===room.id);if(!g)return null;
 if(!S.equipment)S.equipment=[];
 if(S.equipment.some(it=>it.room===room.id))return null;
 const it={slot:g.slot,name:g.name,room:room.id};S.equipment.push(it);if(!S.loot.fresh.includes(g.id))S.loot.fresh.push(g.id);return it}
function refreshChar(){$("btnEquip")?.classList.toggle("has-new",S.loot.fresh.length>0||gearTrial()&&S.gearSeen!==66);$("btnMenu")?.classList.toggle("needs-save",needsSave()); /* 拿到新裝備、或測試期間還沒看過新的裝備頁 */
 const j=JOBS[S.job];const ai=$("atkIcon");if(ai)ai.src="assets/hd14/weapon-"+S.job+".webp";
 $("gameHud").textContent=`${j.name}（${S.gender}）・${S.cls}班・已點亮 ${S.lit.length}/5 房・Boss HP ${S.boss}`;
 $("hud").textContent=`${j.name}｜已點亮 ${S.lit.length}/5 房｜Boss HP ${S.boss}`}
function showMain(){showScreen("scr-main");$("topbar").classList.remove("hidden");
 const j=JOBS[S.job];$("charTitle").textContent=`${j.name}（${S.gender}）・${S.cls}班`;
 $("hud").textContent=`${j.name}｜已點亮 ${S.lit.length}/5 房｜Boss HP ${S.boss}`;
 renderEquip();
 renderMap();renderClues();renderExp();refreshChar();renderRelicPanel();updateSkillUI()}
function roomUnlock(id){const shut=ROOM_IDS.has(id)?Gates.closed(id):"";if(shut)return {open:false,reason:shut};
 if(id==="boss"){const miss=ROOMS.filter(r=>!S.lit.includes(r.id));
   return miss.length?{open:false,reason:"先完成「"+miss[0].name+"」等 "+miss.length+" 間房間，解鎖 Boss 封印戰"}:Gates.closed("boss")?{open:false,reason:Gates.closed("boss")}:{open:true,reason:""}}
 return ROOM_IDS.has(id)?{open:true,reason:""}:{open:false,reason:"找不到這間房間"}}
function hasSeal(){return roomUnlock("boss").open&&S.boss<=0}
function renderMap(){
 if(typeof Story!=="undefined"){Story.refresh();Story.goalInto("mapStory")} /* v94 地圖頁的信封鈕、主線目標 */
 const boss=roomUnlock("boss"),tab=$("bossTab"),next=nextRoom();
 tab.disabled=!boss.open;tab.title=boss.reason;
 tab.textContent=boss.open?"Boss":"Boss · "+S.lit.length+"/5";
 $("bossMapStatus").textContent=boss.open?"":"🔒 "+boss.reason;
 if(typeof CastleMap!=="undefined"){CastleMap.render(); /* v84 開著大地圖：換成全圖，學生沒有直達卡片 */
  if(CastleMap.active()&&!Teacher.is()){$("map").innerHTML="";return}}
 $("map").innerHTML=ROOMS.map(r=>{
  const lit=S.lit.includes(r.id),recommended=r===next,open=roomUnlock(r.id).open;
  return `<button type="button" class="card room ${lit?'lit':recommended?'recommended':open?'':'locked'}" onclick="openRoom('${r.id}')">${SVG_ROOM[r.id]}<b>${htmlText(r.name)}</b><span class="small">${htmlText(lit?r.topic:r.mission)}</span><i class="room-kind${isQuestRoom(r.id)?" is-quest":""}">${lit?'✓ 完成':recommended?'★ 推薦下一站':open?roomKind(r.id):'🔒 還沒開放'}</i></button>`
 }).join("")
 +`<div class="card room ${hasSeal()?'lit':'locked'}">${SVG_ROOM.castle}<b>石骨迴廊</b><span class="small">${hasSeal()?'已取得信使之印 · 下章待開放':'需信使之印'}</span></div>`}
function isQuestRoom(id){return typeof questRoomData==="function"&&!!questRoomData(id)}
function roomKind(id){return isQuestRoom(id)?"探索關卡":"互動教材"}
function roomExitNotice(){
 return currentRoom&&!$("scr-main").classList.contains("hidden")&&!S.lit.includes(currentRoom.id)
  ?"進度已保留，尚未點亮":"";
}
function lockedMsg(id){
 Gates.refresh(10000); /* 老師可能剛開放：順便再讀一次 */
 const message="🔒 "+roomUnlock(id).reason;playCue("door-locked");
 $("courseMsg").textContent=message;
 setMsg(message);Gates.note={id,text:message};
}
/* 手感優化：暫停時清空所有輸入（觸控軸＋Phaser 鍵盤狀態），暫停期間放開的鍵不會在恢復後卡成持續移動 */
function resetSceneKeys(){KeyInput.clear();try{if(battleScene&&battleScene.input&&battleScene.input.keyboard)battleScene.input.keyboard.resetKeys()}catch(e){}}
function pauseExplore(){resetBattleInput();resetSceneKeys();battleScene?.clearHitstop();
 if(phaserGame&&phaserGame.scene.isActive("Explore"))phaserGame.scene.pause("Explore")}
/* 手感優化：只有遊戲畫面可見、且沒有說明面板蓋著時才恢復（Esc／回到分頁不再偷偷把背後的遊戲跑起來） */
function overlayOpen(except){return ["cloudPanel","introLayer","helpPanel","settingsPanel","pausePanel","teacherPanel","slotPanel","roomPanel","jobPanel","bossMissingPanel","proofPanel","ch1BoardModal","lorePanel","letterPanel","storyReplay","storyScene"].some(id=>{const h=id!==except&&$(id);return h&&!h.classList.contains("hidden")})||!!document.body?.classList?.contains("layout-editing")}
function canResumeExplore(){const g=$("scr-game");
 return !!g&&!g.classList.contains("hidden")&&!overlayOpen()}
/* 背後的場面已經不是目前這份進度：角色換了，或城門裡換了進度（stale）→ 不可以沿用，要重開長廊 */
function heroChanged(){return !!battleScene?.cfg&&battleScene.mode!=="boss"&&(battleScene.stale||battleScene.cfg.sheet!==heroSheetKey())}
function resumeExplore(){if(recoverIfLost())return;if(!canResumeExplore()||bossArenaOn&&battleScene?.bossFight?.userPaused)return;
 /* 匯入存檔換了職業或外觀：背後還是原本那個人，用新的角色重開長廊 */
 if(!bossArenaOn&&!enteringExplore&&heroChanged()&&phaserGame?.scene.isPaused("Explore")){enterExplore(true);return}
 if(phaserGame&&phaserGame.scene.isPaused("Explore"))phaserGame.scene.resume("Explore")}
function mainTab(name){
 document.body.dataset.tab=name||""; /* v64 地圖與裝備是遊戲畫面，計時、匯出、重置只留在課堂頁 */
 $("returnRoom").classList.toggle("hidden",!currentRoom||!name);
 document.querySelectorAll("[data-main-tab]").forEach(b=>b.classList.toggle("sel-tab",b.dataset.mainTab===name))}
function toolsTab(name){if(!Teacher.is())name="clues"; /* 學生版只有線索欄 */
 const main=$("scr-main");if(main)main.scrollTop=0;document.querySelectorAll("[data-tools-tab]").forEach(b=>b.classList.toggle("sel-tab",b.dataset.toolsTab===name));
 document.querySelectorAll("[data-tools-pane]").forEach(pn=>pn.classList.toggle("hidden",pn.dataset.toolsPane!==name));
 if(name==="relics")renderRelicPanel();
 if(name==="clues"&&typeof Lore!=="undefined")Lore.renderBook()}

/* ===== 教師面板：按班級管理能力與遺物等級 ===== */
const teacherAbilityActions=key=>`<button onclick="teacherRelic('${key}','grant')" ${abilityOwned(key)?"disabled":""}>補發</button>
 <button onclick="teacherRelic('${key}','return')" ${abilityOwned(key)?"":"disabled"}>放回石座</button>`;
function renderRelicPanel(){
 const el=$("relicPanel");if(!el)return;
 const cards=Object.entries(RELICS).map(([k,r])=>{
  const lv=savedRelicLevel(k),un=relicUnlocked(k),st=r.tiers[lv-1],next=r.tiers[lv];
  const pips=[1,2,3].map(i=>`<span class="tier-pip${i<=lv?" on":""}">${i}</span>`).join("");
  const canUp=abilityOwned(k)&&lv<3&&(S.moonShards||0)>=UPGRADE_COST;
  return `<div class="relic-card${un?"":" locked"}">
   <h3>${r.form}・${r.name} <span class="tier-pips">${pips}</span></h3>
   <p class="small"><b>${abilityStatus(k)}</b>${un?"":"，"+ABILITY_SEARCH}</p>
   <p class="small">目前 Lv${lv}：${st.desc}${next?`<br>下一階 Lv${lv+1}：${next.desc}`:"<br>已滿階"}</p>
   <p class="relic-actions">
    ${teacherAbilityActions(k)}
    <button class="primary" ${canUp?"":"disabled"} onclick="upgradeRelic('${k}')">${lv>=3?"已滿階":"升級（"+UPGRADE_COST+" 碎片）"}</button>
   </p></div>`}).join("");
 el.innerHTML=`<p class="relic-head"><b>變身模式：${S.transformMode==="manual"?"手動形態（示範）":"一鍵自動化"}</b>
  <button onclick="toggleTransformMode()">${S.transformMode==="manual"?"切回一鍵自動化":"切換手動形態（老師示範）"}</button></p>
  <p class="small">蝠與霧：點一下變身，上下左右控制方向，持續耗魔，再點一次或魔力用完就變回人形；霧比蝠慢。狼（預設一鍵）：點一下衝0.45秒自動變回，按住會越衝越快，直到放開或魔力用完，高速撞到柵欄、牆或 Boss 會彈回來。手動形態讓狼也變成點一下開、再點一下關，供老師示範。</p>
  <p class="relic-head"><b>${htmlText(S.cls)} 班</b>・月光碎片 <b>${S.moonShards||0}</b> 枚
  <button onclick="teacherShards(1)">碎片 +1</button>
  <button onclick="teacherShards(3)">碎片 +3</button>
  <button onclick="teacherShards(-1)">碎片 −1</button></p>
  <div class="relic-grid">${cards}<div class="relic-card${airJumpUnlocked()?"":" locked"}">
   <h3>二段跳・${AIR_JUMP.name}</h3>
   <p class="small"><b>${abilityStatus("airJump")}</b>${airJumpUnlocked()?"，空中再按一次跳。":"，"+ABILITY_SEARCH}</p>
   <p class="relic-actions">${teacherAbilityActions("airJump")}</p>
  </div></div>
  <p class="small">補發與放回石座只影響目前班級。放回後可以回城裡再拿。
  碎片來源：完成房間 +1、擊退序章 Boss +3、示範區拾取。升級立即生效（狼衝撞／霧減耗／蝠減耗加速）。</p>
  <p><button onclick="teleportDemo()">前往變身示範區（斷橋／柵欄／高台）</button>
  <button onclick="teleportGate()">回城門口</button></p>`;
}
function toggleTransformMode(){
 S.transformMode=S.transformMode==="manual"?"auto":"manual";save();renderRelicPanel();updateSkillUI();
 if(battleScene&&battleScene.autoForm&&S.transformMode==="manual")battleScene.autoForm=null;
 setMsg(S.transformMode==="manual"?"已切換手動形態模式（老師示範）：同鍵再按變回人形。":"已切回一鍵自動化：狼點一下衝刺並自動變回，按住越衝越快到魔力用完。");}
function teacherRelic(key,act){
 if(!Teacher.is()||!ABILITY_KEYS.includes(key))return;
 if(act==="grant"&&grantAbility(key,"teacher"))setMsg(abilityName(key)+"已補發給 "+S.cls+" 班。");
 if(act==="return"&&returnAbility(key))setMsg(abilityName(key)+"已放回石座。");
}
function teacherShards(n){S.moonShards=Math.max(0,(S.moonShards||0)+n);save();renderRelicPanel()}
function upgradeRelic(key){
 const lv=savedRelicLevel(key);
 if(!Object.hasOwn(RELICS,key)||!abilityOwned(key))return;
 if(lv>=3){setMsg(RELICS[key].name+" 已滿階。");return}
 if((S.moonShards||0)<UPGRADE_COST){setMsg("月光碎片不足：升級需要 "+UPGRADE_COST+" 枚（目前 "+(S.moonShards||0)+"）。");return}
 S.moonShards-=UPGRADE_COST;S.relicLevels[key]=lv+1;if(isRecord(S.trialLevels))delete S.trialLevels[key];save();renderRelicPanel();updateSkillUI();showMainEquipRefresh();
 playCue("level-up");
 setMsg(RELICS[key].name+" 升級 Lv"+(lv+1)+"："+RELICS[key].tiers[lv].desc+"（消耗 "+UPGRADE_COST+" 碎片，剩 "+S.moonShards+"）");
}
function teleportDemo(){if(castleOn())teleportRoom("trial-field","月光試煉場 · 狼過斷橋、霧穿鐵柵、蝠上高台；缺少的遺物可由老師補發。");else teleportHero(DEMO.bridgeCheckpoint,"示範區 · 向右依序使用狼、霧、蝠，缺少的遺物可由老師補發。")}
function teleportGate(){if(castleOn())teleportRoom("bridge","回到城門口。");else teleportHero(300,"回到城門口。")}
function teleportRoom(key,msg){
 const w=Castle.world();w.zone=Castle.zoneOf(key);w.room=key;w.entry="";save();
 if(battleScene&&battleActive){closeTools();Zones.enter(key,"",{entryMessage:msg})}
 setMsg(msg);
}
function teleportHero(x,msg){
 S.posX=x;save();
 if(battleScene&&battleScene.hero&&battleActive){
  if(battleScene.autoForm||battleScene.flying)battleScene.revertForm("teacher");
  battleScene.clearClassActions();
  battleScene.face=1;battleScene.arrivalRoom=null;
  battleScene.fallPeakY=GROUND_Y;battleScene.wolfRun=null; /* 殘影不從舊位置拉過來 */
  battleScene.hero.setPosition(x,GROUND_Y);battleScene.hero.setVelocity(0,0); /* v31 傳送靴底貼地 */
  if(battleScene.hero.body)battleScene.syncHeroBody&&battleScene.syncHeroBody();
  battleScene.cameras.main.centerOn(x,GROUND_Y);
  closeTools();}
 setMsg(msg);
}
/* 技能鍵四態：鎖定/可用/冷卻/缺魔（目前形態=可用且高亮，同鍵切回人形） */
function updateSkillUI(){
 let lockChanged=false;
 document.querySelectorAll(".skill-transform[data-form]").forEach(btn=>{
  const form=btn.dataset.form,key=FORM_RELIC[form],st=relicStats(key);
  const active=!!(battleScene&&battleScene.form===form);
  const unlocked=relicUnlocked(key);
  const mana=battleScene?battleScene.mana:100;
  const cdLeft=battleScene?Math.max(0,(((battleScene.transformCdUntilByForm||{})[form])||0)-battleScene.time.now):0; /* v25 各形態獨立冷卻 */
  const state=V23Logic.skillState({active,unlocked,cdLeft,mana,entry:st.entry});
  /* 手感優化：DOM 只在值變動時寫入：同值 setAttribute/dataset 也會觸發 MutationObserver 與樣式重算 */
  if(btn.dataset.state!==state)btn.dataset.state=state;
  const locked=state==="locked";
  if(btn.classList.contains("state-locked")!==locked){
   btn.classList.toggle("state-locked",locked);lockChanged=true;
  }
  if(btn.getAttribute("aria-disabled")!==String(locked))btn.setAttribute("aria-disabled",String(locked));
  btn.classList.toggle("state-cooldown",state==="cooldown");
  btn.classList.toggle("state-nomana",state==="nomana");
  btn.classList.toggle("state-available",state==="available");
  btn.classList.toggle("state-active",active);
  /* 變身冷卻：和攻擊鍵一樣的扇形遮罩（以看到冷卻時的剩餘時間為滿格），與缺魔（變灰＋紅框）分得開 */
  if(state==="cooldown"){btn._cdTotal=Math.max(btn._cdTotal||0,cdLeft)}else btn._cdTotal=0;
  const cdPct=state==="cooldown"?Math.round(cdLeft/btn._cdTotal*100):0;
  if(btn._cdPct!==cdPct){btn._cdPct=cdPct;btn.style.setProperty("--cd-pct",cdPct+"%")}
  const badge=btn.querySelector(".skill-state");
  const label=active?"變身中":state==="locked"?"還沒拿到":state==="cooldown"?Math.ceil(cdLeft/1000)+"秒冷卻":
   state==="nomana"?"MP不足":(st.entry?"MP"+st.entry:"可用");
  if(badge&&badge.textContent!==label)badge.textContent=label;
  const al="變身"+form+"（"+RELICS[key].name+"）"+(active?(S.transformMode==="manual"||form!=="狼"?"，變身中，再按變回人形":"，變身中，按住持續衝刺，放開變回人形"):"，"+label);
  if(btn.getAttribute("aria-label")!==al)btn.setAttribute("aria-label",al);
 });
 if(lockChanged)dispatchEvent(new Event("touch-layout-refresh"));
 syncExploreDim();
}
function syncExploreDim(){
 const g=$("scr-game");if(!g)return;
 /* v84 主幹和雲渡口取代了長廊，是走路打怪的地方，按鍵照長廊的樣子不變淡 */
 const explore=!!(battleScene&&battleScene.mode==="quest"&&battleScene.quest?.phase==="explore"&&!["trunk","cloud-pier"].includes(battleScene.quest.zoneId));
 g.classList.toggle("quest-explore",explore);
}
function roomTab(name){document.querySelectorAll("[data-room-tab]").forEach(b=>b.classList.toggle("sel-tab",b.dataset.roomTab===name));
 document.querySelectorAll("[data-room-pane]").forEach(pn=>pn.classList.toggle("hidden",pn.dataset.roomPane!==name))}
function studentTab(name){document.querySelectorAll("[data-student-tab]").forEach(b=>b.classList.toggle("sel-tab",b.dataset.studentTab===name));
 document.querySelectorAll("[data-student-pane]").forEach(pn=>pn.classList.toggle("hidden",pn.dataset.studentPane!==name))}
function openTools(view){Talents.armed=0; /* 上次按了一下沒確定的，不留到這次 */
 if(view==="tools"&&!Teacher.is())toolsTab("clues");if(view==="equip"){ /* 新拿到的標「新」，並直接翻到那一頁 */
  gearNew=new Set(S.loot.fresh);const g=S.loot.fresh.map(gearById).find(g=>!g.job||g.job===S.job);if(g){gearTab=g.slot;gearPick=null}
  if(S.gearSeen!==66||S.loot.fresh.length){S.gearSeen=66;S.loot.fresh.length=0;save()}}
 $("courseMsg").textContent=roomExitNotice();pauseExplore();showMain();mainTab(view);
 $("equip").classList.toggle("hidden",view!=="equip");
 $("view-map").classList.toggle("hidden",view!=="map");
 $("view-tools").classList.toggle("hidden",view!=="tools");
 $("view-room").classList.add("hidden");$("view-boss").classList.add("hidden");
 if(view==="status")Status.render();if(view==="map"){setBg("map");renderMap()}}
function closeTools(){const notice=roomExitNotice();if(notice)setMsg(notice);showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");resumeExplore();refreshChar();requestAnimationFrame(()=>refreshScale())}
function showMap(){$("courseMsg").textContent=roomExitNotice();pauseExplore();showMain();mainTab("map");$("equip").classList.add("hidden");setBg("map");$("view-map").classList.remove("hidden");$("view-room").classList.add("hidden");$("view-boss").classList.add("hidden");$("view-tools").classList.add("hidden");renderMap()}
let roomLessonMode="teacher"; /* 只有教師版能選「教師帶領」；學生版一律自己闖關 */
const roomReady=new Map(); /* 學生中途離開房間再回來，已完成的步驟還在（重新整理就重來） */
function roomProgress(id){const key=S.cls+"/"+id;if(!roomReady.has(key))roomReady.set(key,new Set());return roomReady.get(key)}
function roomModeSet(mode){
 roomLessonMode=mode==="student"?"student":"teacher";
 if(currentRoom&&!$("view-room").classList.contains("hidden"))openLesson(currentRoom.id);
}
let bossMissingReturnFocus=null;
function openBossMissing(msg){
 const p=$("bossMissingPanel");if(!p)return;
 bossMissingReturnFocus=document.activeElement;
 const m=$("bossMissingMsg");if(m&&msg)m.textContent=msg;
 p.classList.remove("hidden");if(battleScene)pauseExplore();
 p.querySelector("button")?.focus({preventScroll:true})}
function closeBossMissing(){
 const p=$("bossMissingPanel");if(!p||p.classList.contains("hidden"))return;
 p.classList.add("hidden");bossMissingReturnFocus?.blur?.();bossMissingReturnFocus=null;
 document.activeElement?.blur?.();
 if($("scr-game").classList.contains("hidden"))closeTools();else resumeExplore()}
function showBoss(){if(!roomUnlock("boss").open){lockedMsg("boss");return}
 /* 共識 1／23：學生端不開黑板、不掛 completeBossStage；直接進戰場，缺資源則顯示重載／回長廊。 */
 if(!Teacher.is()){
  const host=$("bossInteractiveHost");if(host)host.textContent="";
  if(S.boss<=0){setMsg("封印已完成！可回"+hallName()+"探索或查看地圖。");return}
  startBossBattle();return}
 journalLocation("boss");save(true);leaveBossArena();
 $("courseMsg").textContent=roomExitNotice();
 document.querySelectorAll(".boss-task").forEach((el,i)=>el.textContent=window.PROLOGUE.boss[i]);currentRoom=null;pauseExplore();showMain();mainTab("boss");$("equip").classList.add("hidden");setBg("boss");$("view-map").classList.add("hidden");$("view-room").classList.add("hidden");$("view-boss").classList.remove("hidden");$("view-tools").classList.add("hidden");
 const w=$("bossWrap");w.style.animation="none";void w.offsetWidth;w.style.animation="";$("bossMsg").textContent="";
 const host=$("bossInteractiveHost");
 if(host&&window.LessonEngine){
  S.bossStages=validBossStages(S.bossStages);
  if(S.boss>=100&&S.bossStages.length&&!S.bossSubmit){S.bossStages.length=0;save()}
  window.LessonEngine.mountBoss(host,{
   isPhaseDone:id=>S.bossStages.includes(id),
   completePhase:completeBossStage,
   /* 快取還是舊版 lesson.js 時只會呼叫這兩個：扣血一樣收斂到 completeBossStage。 */
   markPhaseDone:()=>{},
   onDamage:(dmg,why,id)=>completeBossStage(id,why)
  });
 }
 bossUI()}
function returnToRoom(){
 if(!currentRoom||!roomUnlock(currentRoom.id).open)return;
 $("courseMsg").textContent="";setBg("room");mainTab("");
 for(const id of ["equip","view-tools","view-map","view-boss"])$(id).classList.add("hidden");
 $("view-room").classList.remove("hidden");renderClues();
}
/* v73 有關卡資料的房間是探索關卡，沒有資料或資料載不到就開互動教材。點亮過（或老師）可以自己選要進哪一種 */
let roomPanelId="pro-01";
function openRoom(id){
 const u=roomUnlock(id);if(!u.open){lockedMsg(id);return}
 if(typeof startQuest!=="function"){roomFailed(id);return}
 if(!Teacher.is()&&!S.lit.includes(id)){startQuest(id);return}
 if(typeof canStartQuest!=="function"||!canStartQuest(id)){roomFailed(id);return}
 openRoomPanel(id)}
/* 關卡沒載入完整：老師改用教材帶課；學生只能重新載入或回長廊，不能拿教材代替對戰 */
function roomFailed(id){if(Teacher.is())openLesson(id);else openRoomPanel(id,true)}
let roomReturnFocus=null;
function openRoomPanel(id,failed=false){
 const p=$("roomPanel");if(!p.classList.contains("hidden"))return;
 roomPanelId=id||"pro-01";p.dataset.failed=failed?"1":"";
 const room=ROOMS.find(r=>r.id===roomPanelId),name=room?.name||roomPanelId,lit=S.lit.includes(roomPanelId);
 roomReturnFocus=document.activeElement;
 $("roomTitle").innerHTML='<span class="dia" aria-hidden="true"></span> '+htmlText(name);
 $("roomQuest").textContent=failed?"重新載入":lit?"走進去看看":"進入探索關卡";$("roomLesson").textContent=lit?"複習"+name+"教材":"開啟"+name+"教材";
 $("roomLesson").classList.toggle("hidden",failed);$("roomBack").textContent=failed?"回"+hallName():"返回";
 $("roomNote").textContent=failed?"這一關沒有載入完整。請重新載入，或先回"+hallName()+"。":lit?"這裡的守衛已經倒下，不會再出現。":"學生點"+name+"會直接進探索關卡；上課講解用教材。";
 p.classList.remove("hidden");if(battleScene)pauseExplore();$("roomQuest").focus({preventScroll:true})}
function roomGo(){
 if($("roomPanel").dataset.failed){location.reload();return}
 closeRoomPanel(false);startQuest(roomPanelId)}
function roomBack(){
 const failed=$("roomPanel").dataset.failed;closeRoomPanel();
 if(failed&&!$("scr-main").classList.contains("hidden"))closeTools()}
function closeRoomPanel(resume=true){
 const p=$("roomPanel");if(!p||p.classList.contains("hidden"))return;
 p.classList.add("hidden");roomReturnFocus?.blur?.();roomReturnFocus=null;document.activeElement?.blur?.();if(resume)resumeExplore()}
function openLesson(id){const u=roomUnlock(id);if(!u.open){lockedMsg(id);return}$("courseMsg").textContent=currentRoom?.id===id?"":roomExitNotice();setBg("room");playSfx('door');currentRoom=ROOMS.find(r=>r.id===id);const r=Object.fromEntries(Object.entries(currentRoom).map(([k,v])=>[k,htmlText(v)]));
 pauseExplore();showMain();$("view-map").classList.add("hidden");$("view-boss").classList.add("hidden");$("view-tools").classList.add("hidden");$("view-room").classList.remove("hidden");
 $("equip").classList.add("hidden");mainTab("");
 const revealed=revealedRooms.get(S.cls)?.has(id),lit=S.lit.includes(id);
 $("view-room").innerHTML=`<div class="card room-card">
 <div class="lesson-strip">
  <h2>${r.name}</h2><span>${r.goal}</span>
  <div class="ls-mode-row teacher-only" role="group" aria-label="上課模式切換">
   <button type="button" class="ls-mode-pill${roomLessonMode==="teacher"?" is-active":""}" onclick="roomModeSet('teacher')">教師帶領</button>
   <button type="button" class="ls-mode-pill${roomLessonMode==="student"?" is-active":""}" onclick="roomModeSet('student')">個人闖關</button>
  </div>
  <button id="lessonClue" onclick="openTools('tools');toolsTab('clues')"></button>
 </div>
 <div id="lessonHost" class="ls-root"></div>
</div>`;
 if(window.LessonEngine){
  window.LessonEngine.mountRoom($("lessonHost"),currentRoom,{
   mode:Teacher.is()?roomLessonMode:"student",
   progress:roomProgress(id),
   lit,
   readOnly:!Teacher.is(),
   revealed,
   onFinish:(battle)=>finishRoom(battle),
   onBattle:()=>finishRoom(true)
  });
 }
 renderClues()}
function hint(i){const out=$("hintOut");if(out)out.textContent="提示："+currentRoom.hints[i]}
/* 點亮房間與發獎：教材頁和探索關卡共用。list＝拿到什麼，gift＝首通送的武器，message＝回長廊顯示的一行字 */
function awardRoom(room,xp=0){
 const first=!S.lit.includes(room.id),list=[];
 if(first){S.lit.push(room.id);battleScene?.syncDoors()}
 const got=grantDrop(room),gift=first?roomGift(S.loot,S.job,room.id):null,leveled=gainHeroXp((first?HERO_LEVEL.room:0)+xp);
 if(first)grantMoonShards(1,"完成"+room.name,false);
 const next=nextRoom();
 if(gift)list.push(gift.g?GEAR_RARE[gift.g.rare].name+"武器「"+gift.g.name+"」":"鍛造碎片 +"+gift.scraps);
 if(got)list.push("獲得「"+got.name.replace(/^稱號：/,"")+"」");
 if(first)list.push("月光碎片 +1");
 if(leveled)list.push("升到 Lv "+leveled);
 const parts=[room.name+(first?"點亮！":"已點亮"),...list];
 parts.push("下一站："+(next?.name||(S.lit.length<ROOMS.length?"等老師開放下一關":S.boss>0?"Boss 封印戰":"已完成序章")));
 if(first)parts.push("記得到選單存檔");
 return {first,list,gift,message:parts.join("・"),short:[parts[0],...parts.slice(1+list.length)].join("・")}}
function finishRoom(battle){if(!currentRoom||!roomUnlock(currentRoom.id).open)return;
 if(!Teacher.is()){closeTools();return} /* 學生的教材只能看：不點亮、不發獎 */
 const topic=currentRoom.topic,{first,message}=awardRoom(currentRoom);
 playCue("stage-clear");save();refreshChar();showMainEquipRefresh();updateSkillUI();
 if(battle)startBattle(message,first?topic:"");else{closeTools();if(first)battleScene?.activateKnowledgeBuff?.(topic);setMsg(message)}
}
function showMainEquipRefresh(){renderEquip()}
