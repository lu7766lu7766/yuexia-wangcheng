"use strict";
/* v70 每台裝置 10 個紀錄格，由玩家自己選格存。v74 另外有一格自動存檔（AUTO_STORE），不佔 10 格：
   有進度就寫，關掉分頁、換天再開都能從主選單接著玩。這個分頁裡進行中的一局仍放 sessionStorage 的 LIVE_STORE，撐過 iPhone 殺頁重載。 */
const SLOT_COUNT=10,SLOT_STORE="wangcheng-slots",AUTO_STORE="wangcheng-auto-v2",OLD_AUTO="wangcheng-auto",LIVE_STORE="wangcheng-live",OLD_STORE="wangcheng";
function blankState(){return {job:"builder",gender:"女版",cls:"112",lit:[],exp:{},log:[],clues:[],boss:100,used:[],tutorialDone:false,posX:120,started:false}}
/* v97 兩個分頁在同一瞬間存檔：localStorage 沒有鎖，兩頁都「先讀再寫」就會互蓋。背景的寫入（延遲寫、定時寫）與問完才寫的紀錄格
   排同一把鎖（拿到鎖時讀得到前一個人寫的）；沒有 navigator.locks 的瀏覽器照舊直接寫。關頁、切走、存檔燈的寫入一定要當場完成，不排隊。 */
const SAVE_LOCK="wangcheng-save";
/* 鎖交到手時，前一頁寫的內容偶爾還沒傳到這一頁（實測十次一次）：等一下再讀 */
function locked(fn){if(typeof navigator==="undefined"||!navigator.locks)return Promise.resolve(fn());
 return navigator.locks.request(SAVE_LOCK,async()=>{await new Promise(r=>setTimeout(r,50));return fn()})}
/* 讀不懂的紀錄先另外留一份原始資料，不會被之後的存檔蓋掉 */
function keepBroken(store,raw){ /* 回傳有沒有留好；空間不足留不下來時，寧可這次存檔失敗，也不把唯一的原文蓋掉 */
 const base=store+"-broken";
 try{for(let i=1;;i++){ /* 第二份以後另外編號，先前留好的不覆蓋 */
  const k=i>1?base+"-"+i:base,old=localStorage.getItem(k);if(old===raw)return true;
  if(old===null){localStorage.setItem(k,raw);return localStorage.getItem(k)===raw}}}catch(e){return false}}
function guardBroken(store,ok){
 const raw=localStorage.getItem(store);if(raw===null||raw==="null")return;
 try{if(ok(JSON.parse(raw)))return}catch(e){}
 if(!keepBroken(store,raw))throw new Error("broken save not kept")}
function readSlots(){
 let raw=null;
 try{raw=localStorage.getItem(SLOT_STORE);const o=JSON.parse(raw||"[]");
  if(Array.isArray(o))return Array.from({length:SLOT_COUNT},(_,i)=>isRecord(o[i])&&isRecord(o[i].data)?o[i]:null)}catch(e){}
 if(raw)keepBroken(SLOT_STORE,raw);
 return Array(SLOT_COUNT).fill(null)}
function writeSlots(list){guardBroken(SLOT_STORE,Array.isArray);localStorage.setItem(SLOT_STORE,JSON.stringify(list))}
function classProgress(c){return isRecord(c)&&!!(c.lit?.length||ABILITY_KEYS.some(key=>abilityOwned(key,c)||!c.abilityVersion&&c.relicOverride?.[key]===true)||isRecord(c.exp)&&Object.keys(c.exp).length||c.hero?.lv>1||c.hero?.xp>0||c.clues?.length||c.moonShards>0||c.equipment?.length||c.loot?.own?.length||c.loot?.scraps>0||Number.isFinite(c.boss)&&c.boss<100||c.quest?.pass===true||isRecord(c.quest)&&Object.values(c.quest).some(q=>isRecord(q)&&(q.talk||q.found?.length||q.pass||q.lose>0||worldProgress(q.world)))||castleProgress(c))}
/* v85 大地圖：走到別的房間、啟用回音門、記下歇腳處、領過探索獎勵也算有進度 */
function castleProgress(c){return isRecord(c.castle)&&!!progressCastle(c.castle,isRecord(c.quest)?c.quest:{})}
/* v82 城門分區：解開機關、拿到東西、走到第二個房間才算有進度 */
function worldProgress(w){return isRecord(w)&&!!(w.solved?.length||w.keys?.length||w.chests?.length||w.short?.length||w.seen?.length>1)}
function hasProgress(o){return !!(isRecord(o)&&(o.started||classProgress(o)||isRecord(o.classes)&&Object.values(o.classes).some(classProgress)))}
function slotOf(state,note=""){
 const c=isRecord(state.classes)?state.classes[state.cls]:null,from=isRecord(c)?c:state;
 return {at:Date.now(),v:GAME_VERSION,note:note|| (state.fromPass?"由密語恢復":""),job:state.job,gender:state.gender,cls:String(state.cls||"112"),
  lit:Array.isArray(from.lit)?from.lit.length:0,lv:from.hero?.lv||1,boss:Number.isFinite(from.boss)?from.boss:100,data:state}}
/* v69 以前是自動存檔：搬進第一個空格，成功了才刪掉舊的 */
function moveOldSave(){
 const raw=localStorage.getItem(OLD_STORE);if(raw===null)return;
 let old;try{old=JSON.parse(raw)}catch(e){
  localStorage.setItem(OLD_STORE+"-broken",raw);localStorage.removeItem(OLD_STORE);
  alert("無法讀取本機存檔，原始資料已另外保留。可以開始新的冒險。");return}
 if(hasProgress(old)){
  const list=readSlots(),i=list.indexOf(null);if(i<0)return;
  list[i]=slotOf(old,"之前的自動存檔");
  try{writeSlots(list)}catch(e){return}
 }
 localStorage.removeItem(OLD_STORE)}
/* 大地圖的存檔裡只有「做到什麼」算進度：站在哪一房、一開局就站著的房間都不算；城門那份和 quest 裡是同一份，不重算 */
function progressCastle(c,quest){
 const zones=[];
 for(const [id,z] of Object.entries(isRecord(c.zones)?c.zones:{})){
  if(!isRecord(z))continue;
  const sid=typeof Castle!=="undefined"&&Castle.zone(id)?.stageId||id;
  if(quest?.[sid]?.world)continue;
  const part=[(Array.isArray(z.seen)?z.seen:[]).filter(r=>r!=="trunk-hall"&&r!=="cloud-pier"),z.solved,z.keys,z.chests,z.short,z.log];
  if(part.some(x=>x&&Object.keys(x).length))zones.push([id,...part]);
 }
 return zones.length||c.rest||c.echoes?.length||c.rewards?.length||c.lamps?.length?[zones,c.rest,c.echoes,c.rewards,...(c.lamps?.length?[c.lamps]:[])]:undefined}
/* 有沒有還沒存檔的進度：只看會影響遊戲的內容，走到哪裡、上課日期不算 */
function progressMark(){syncClass();return markOf(S)}
function markOf(state){
 const text=JSON.stringify([state.job,state.gender,state.cls,state.tutorialDone,state.classes],function(k,v){
  if(k==="castle"&&v)return progressCastle(v,this.quest);
  if(k==="gap"&&this&&"kills" in this)return undefined; /* v94 loot.gap＝多久沒遇到金色信鬼，換房就會加一：不算進度，不然會蓋掉另一個分頁的自動存檔 */
  return k==="lessonFrom"||k==="lessonDate"||k==="told"||k==="here"||k==="safe"?undefined:v}); /* told＝長廊講過哪幾句，here／safe＝城門裡走到哪，都不算進度 */
 let a=0xdeadbeef,b=0x41c6ce57;
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 return (a>>>0).toString(36)+(b>>>0).toString(36)}
/* 自動存檔：save() 之後 1.5 秒寫一次，切走分頁、回主選單、關頁前立刻補寫；內容沒變就不寫。
   剛開新局還沒有任何進度時不寫，上一局的自動存檔要等新的一局真的有進度才會被蓋掉。kept＝當時的進度也在紀錄格裡。 */
let autoTimer=0,autoMark=null,autoFailed=false,autoStolen=false,stolenBase=null; /* autoStolen＝另一個分頁把自動存檔換成別的一局了；這邊有新進度時才會寫回來，不搶 */
/* v85 同一局開在兩個分頁：自動存檔每寫一次換一個版次 rev，這個分頁上次看到的版次記在 S.autoRev（和進度同一份，要嘛一起寫進分頁、要嘛都沒寫）。
   版次對不上＝另一個分頁已經往前玩了：這邊不可以拿舊的蓋回去，等玩家回到這個分頁就換成最新的那一份。 */
function writeLive(){try{sessionStorage.setItem(LIVE_STORE,JSON.stringify(S));return true}catch(e){return false}}
function autoBehind(a=readAuto()){return hasLive()&&!!S.run&&!!a&&a.run===S.run&&(a.rev||"")!==(S.autoRev||"")}
/* 正在做不能無聲打斷的事：打守衛、最終 Boss、看對話或答題、教材頁 */
function midTask(){const q=battleScene?.quest,on=id=>!$(id).classList.contains("hidden");
 return on("scr-main")||on("scr-game")&&(bossArenaOn||QuestUi.open||!!q?.fighting)}
let syncing=false;
function syncAuto(){
 const a=readAuto();if(deviceWiped||syncing||!autoBehind(a))return false;
 if(markOf(a.data)===progressMark()){ /* 內容一樣，只是那邊又寫過一次：認得版次就好，不打斷 */
  S.autoRev=a.rev;if(a.data.cloud)S.cloud=a.data.cloud;if(a.kept)for(const k of ["slot","slotAt","savedStep","savedMark"])S[k]=a.data[k];writeLive();return false}
 syncing=true;
 try{
  if(midTask())alert("這一局剛才在另一個分頁玩得比較新。\n按「確定」會換成最新的進度。");
  const playing=!$("scr-game").classList.contains("hidden")&&!bossArenaOn,title=!$("scr-title").classList.contains("hidden");
  closeMenu(false);toggleHelp(false);closeSettings();closeSlots(false);closeRoomPanel();closeBossMissing();
  if(typeof closeJobPanel==="function")closeJobPanel();if(typeof closeProof==="function")closeProof();
  if(!playing&&!title)backToTitle();
  if(battleScene)battleScene.stale=true; /* 背後的場面是舊進度的，回遊戲時要重開 */
  if(typeof CastleRun!=="undefined")CastleRun.reset();
  adoptState({...a.data,started:true,run:a.run||a.data.run});autoMark=autoMarkNow();autoStolen=false;save();refreshChar();
  if(playing){enterFromJournal(true);setTimeout(()=>setMsg("已接上另一個分頁的最新進度。"),1600)}else refreshTitle(); /* 進房會先寫房間說明，晚一點再講 */
 }finally{syncing=false}
 return true}
const AUTO_FULL="自動存檔失敗：這台裝置的空間不足。請清出空間，或改用旅誌密語留底。";
/* v84 以前的自動存檔只在還沒有新的時候讀一次；新舊版分頁同時開著也各寫各的，舊版不會蓋掉新進度 */
function readAuto(){
 let raw=null;
 try{raw=localStorage.getItem(AUTO_STORE)??localStorage.getItem(OLD_AUTO);const o=JSON.parse(raw??"null");
  if(isRecord(o)&&isRecord(o.data))return o}catch(e){}
 /* 讀不懂的自動存檔先留一份原文，之後的自動存檔才不會把它蓋掉 */
 if(raw&&raw!=="null")keepBroken(AUTO_STORE,raw);
 return null}
function autoMarkNow(){const extra=typeof Castle!=="undefined"?Castle.autoMark(S):"";return [progressMark(),S.savedMark,S.resumeAt?.id,S.fromPass,extra].join("/")} /* 分區換房也要自動存 */
let journalTimer=0,journalLast=-Infinity;
function journalSaved(text){ /* text＝指定字樣（v94 存檔燈「已存檔」），不受 3 秒節流 */
 const el=$("journalSaved");if(!el||document.hidden||!$("scr-title").classList.contains("hidden")||!text&&performance.now()-journalLast<3000)return;
 journalLast=performance.now();clearTimeout(journalTimer);el.hidden=false;el.textContent=text||"已記入旅誌";
 journalTimer=setTimeout(()=>{el.hidden=true},1450)
}
function journalLocation(id){
 S.resumeAt={cls:S.cls,id}
}
function journalLocationText(state){
 const at=state?.resumeAt;if(!at||at.cls!==state.cls)return "";
 const room=ROOMS.find(r=>r.id===at.id),castle=typeof castleOn==="function"&&castleOn();
 if(castle&&at.id!=="boss"&&at.id!=="rest"){const txt=Castle.locationText(state);if(txt)return txt} /* 主幹、雲渡口不是上課的房間 */
 if(!room)return "上次停在"+(at.id==="boss"?"迷途信使戰前":at.id==="rest"?"歇腳間":castle?"主幹":"信使長廊");
 const q=state.classes?.[state.cls]?.quest?.[at.id]||state.quest?.[at.id];
 if(typeof Castle!=="undefined"){const txt=Castle.locationText(state);if(txt)return txt}
 if(typeof Zones!=="undefined"&&Zones.active(at.id)&&q?.world){ /* 相容備援：答對待戰的回廣場 */
  const here=ZONES.rooms[q.world.here]||ZONES.rooms[q.pass?"square":ZONES.start]||ZONES.rooms[ZONES.start];
  return "上次停在城門・"+here.name+"，"+(q.pass?"已通過考驗，可直接再戰":"鑰匙 "+(q.world.keys?.length||0)+"/3")}
 return "上次停在"+room.name+"，"+(q?.pass?"已通過考驗，可直接再戰":`線索 ${q?.found?.length||0}／4`)
}
/* 接著上次：那時在哪個房間就回那個房間（守衛戰回到開打前）；最終 Boss 回長廊，不直接開打。
   同一個分頁裡場面還在的話，原地接著玩。 */
function enterFromJournal(force){
 if(!force&&battleScene){enterExplore();return}
 const at=S.resumeAt,id=at?.cls===S.cls?at.id:null;
 /* v84 開啟大地圖時：讀檔／續玩目標若失效或老師未開放，走 resolveTarget 退回主幹 */
 if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&S.castle?.room){
  const t=Castle.resolveTarget(S.castle.zone,S.castle.room,S.castle.entry);
  if(t.fallback){S.castle.zone=t.zone;S.castle.room=t.room;S.castle.entry=t.entry;pendingJournalRoom=null;enterExplore(true);return}
 }
 pendingJournalRoom=id==="rest"||ROOM_IDS.has(id)&&roomUnlock(id).open?id:null;
 if(typeof castleOn==="function"&&castleOn()&&(id==="rest"||Castle.zoneByStage(id)))pendingJournalRoom=null; /* 大地圖的房間由 Castle.home 直接進 */
 enterExplore(force||!!pendingJournalRoom)
}
function lockedFlush(){locked(()=>flushAuto())}
function queueAuto(){if(!autoTimer)autoTimer=setTimeout(lockedFlush,1500)}
function flushAuto(note){
 clearTimeout(autoTimer);autoTimer=0;
 if(typeof S==="undefined"||deviceWiped||!hasLive()||!S.run)return false;
 const mark=autoMarkNow();if(mark===autoMark)return !autoStolen;
 if(autoStolen&&progressMark()===stolenBase)return false; /* 自動存檔現在是另一局的：光是換房、進出門不算新進度，不寫回去 */
 const previous=readAuto();
 if(autoBehind(previous))return false; /* 同一局在另一個分頁玩得比較新 */
 if(!S.fromPass&&previous?.run!==S.run&&!hasProgress({...S,started:false}))return false;
 if(note!=="loaded"&&battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x); /* loaded＝剛讀檔，場上還是上一份的人 */
 const rev=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 try{guardBroken(AUTO_STORE,o=>isRecord(o)&&isRecord(o.data));localStorage.setItem(AUTO_STORE,JSON.stringify({...slotOf(S),kept:!unsaved(),run:S.run,rev}));S.autoRev=rev;writeLive();autoMark=mark;autoFailed=autoStolen=false;if(note===true)journalSaved();return true}
 catch(e){if(!autoFailed){autoFailed=true;setMsg(AUTO_FULL)}return false}} /* iPhone 離開前不會跳提醒，所以當下就在畫面上說 */
/* 開新局或讀別格之前要不要先問：目前這局，或上次留在自動存檔的那一局，還沒存進紀錄格 */
function atRisk(){const a=readAuto();return unsaved()||!!a&&!a.kept&&!(hasLive()&&a.run===S.run)}
function askLose(what){return !atRisk()||confirm("這一局還沒存進紀錄格，"+what+"後就會被蓋掉：\n"+slotLine(unsaved()?slotOf(S):readAuto())+"\n\n要繼續嗎？")}
function loadAuto(){
 const a=readAuto();if(!a)return false;
 if(syncAuto()){if($("scr-game").classList.contains("hidden"))enterFromJournal(true);return true}
 if(hasLive()&&S.run&&a.run===S.run){closeSlots(false);closeMenu(false);enterFromJournal(false);return true} /* 就是目前這局 */
 if(unsaved()&&!askLose("讀取自動存檔"))return false; /* 另一個分頁蓋過自動存檔時，這邊的進度只剩這一份 */
 closeSlots(false);closeMenu(false);if(typeof CastleRun!=="undefined")CastleRun.reset();adoptState({...a.data,started:true,run:a.run||a.data.run});
 autoMark=autoMarkNow();autoStolen=false;save(); /* 剛讀進來的不必再寫回去 */
 refreshChar();setMsg("接著上次的冒險。");enterFromJournal(true);return true}
function unsaved(){return !!S.started&&S.savedMark!==progressMark()}
function hasLive(){return !!S.started}
/* 這一格是不是目前這局：同一次存檔、同一班才算。別的分頁蓋過、換了班級或匯入 CSV 之後，要再問一次才能覆蓋 */
function isCurrentSlot(slot,i){return !!S.started&&!!slot&&S.slot===i&&slot.at===S.slotAt&&slot.cls===S.cls}
/* 選單按鈕上的提醒點：上次存檔之後有過關、升級、拿到裝備或打贏 Boss 才亮，不是每打一隻怪就亮 */
function stepMark(){return [S.cls,S.lit.length,S.hero.lv,S.loot.own.length,S.boss,...ABILITY_KEYS.map(key=>Number(abilityOwned(key)))].join("|")}
function markSaved(slot,at){S.slot=slot;S.slotAt=at;S.savedStep=stepMark();S.savedMark=progressMark()}
function needsSave(){return hasLive()&&S.savedStep!==stepMark()}
/* 不必問就當場存（回傳 true／false）；問過才存的回傳 Promise */
function saveToSlot(i){
 const list=readSlots();if(!(i>=0&&i<SLOT_COUNT)||!hasLive())return false;
 if(!list[i]||isCurrentSlot(list[i],i))return writeSlot(i);
 if(!confirm("第 "+(i+1)+" 格已經有紀錄：\n"+slotLine(list[i])+"\n\n要用現在的進度蓋掉嗎？"))return false;
 const seen=JSON.stringify(list[i]);
 /* 確認框開著的時候另一個分頁可能存了檔；這一格程式還沒收到通知，讓出一輪再重讀 */
 return new Promise(done=>setTimeout(()=>done(locked(()=>writeSlot(i,seen))),0))}
/* seen＝問玩家時那一格的內容：已經不是那一筆，就照新的內容再問一次 */
function writeSlot(i,seen){
 const list=readSlots();if(!hasLive())return false;
 if(seen!==undefined&&JSON.stringify(list[i])!==seen){setTimeout(()=>saveToSlot(i),0);return false}
 if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x);
 syncClass();list[i]=slotOf(S);
 try{writeSlots(list)}catch(e){alert("存檔失敗：這台裝置的儲存空間不足。請先用「旅誌密語」留底。");return false}
 markSaved(i,list[i].at);if(autoStolen)autoMark=autoMarkNow(); /* 自動存檔現在是另一局的，這局已經有紀錄格，不去蓋它 */
 save();refreshChar();renderSlots("已存到第 "+(i+1)+" 格。");playCue("save-chime");
 if(typeof Cloud!=="undefined")Cloud.saved();return true}
function loadFromSlot(i){
 const slot=readSlots()[i];if(!slot)return false;
 if(!askLose("讀取第 "+(i+1)+" 格"))return false;
 closeSlots(false);closeMenu(false);if(typeof CastleRun!=="undefined")CastleRun.reset();adoptState(slot.data);
 S.started=true;markSaved(i,slot.at);
 if(isRecord(S.cloud))S.cloud={...S.cloud,mark:"",back:1}; /* 玩家自己要回到這一份：線上存檔照這份，線上那份先另外留好（cloud.js） */
 autoMark=null;save();flushAuto("loaded"); /* 當場寫好：內容剛好一樣也要寫（主人與版次換了）；晚 1.5 秒的話，還沒收尾的上傳會先改到舊的那份，之後就一直存不進去 */
 refreshChar();if(typeof Cloud!=="undefined")Cloud.loaded();
 setMsg("已讀取第 "+(i+1)+" 格。");playCue("save-chime");enterExplore(true);return true}
/* 從頭開始的一局：職業、班級都重選；變身操作方式是設定，照舊 */
function newAdventure(){
 flushAuto();if(!askLose("開始新的冒險"))return;
 if(typeof CastleRun!=="undefined")CastleRun.reset();
 const uid=typeof Cloud!=="undefined"?Cloud.who():""; /* 登入著開的新局就是這個人的 */
 adoptState({...blankState(),transformMode:S.transformMode,...(uid?{cloud:{uid,n:0,rev:"",mark:""}}:{})});save();showSelect()}

/* ===== 紀錄格畫面：主選單「翻開旅誌」、遊戲選單「存檔」「讀取」共用 ===== */
let slotMode="load",slotReturnFocus=null;
function slotTime(at){const d=new Date(at),p=n=>String(n).padStart(2,"0");return (d.getMonth()+1)+"/"+d.getDate()+" "+p(d.getHours())+":"+p(d.getMinutes())}
function slotLine(s){return (JOBS[s.job==="engineer"?"mechanic":s.job]?.name||JOBS.builder.name)+"（"+(s.gender==="男版"?"男":"女")+"）・"+s.cls+" 班・Lv "+s.lv+"・"+(s.boss<=0?"已破關":s.lit+"/5 房")}
function openSlots(mode){
 const p=$("slotPanel");if(!p||!p.classList.contains("hidden"))return;
 flushAuto();slotMode=mode;slotReturnFocus=document.activeElement;p.classList.remove("hidden");if(battleScene)pauseExplore();
 renderSlots(autoFailed?AUTO_FULL:mode==="save"?"進度會自動存檔。想另外留一份，就選一格存。":"選一格接著玩。");
 passReset();p.querySelector(".slot-card").scrollTop=0;const sc=p.querySelector(".ui-slot-scroll");if(sc)sc.scrollTop=0;$("slotClose").focus({preventScroll:true})}
function closeSlots(resume=true){
 const p=$("slotPanel");if(!p||p.classList.contains("hidden"))return;
 p.classList.add("hidden");slotReturnFocus?.blur?.();slotReturnFocus=null;document.activeElement?.blur?.();
 if(!$("scr-title").classList.contains("hidden"))refreshTitle();if(resume)resumeExplore()}
function renderSlots(message=""){
 const art=s=>typeof UI94!=="undefined"?UI94.slotArt(s):{face:"",zone:""};
 /* 要換行就換在「・」，不要把一個詞拆成兩行 */
 const line=s=>htmlText(slotLine(s)).split("・").map(t=>`<i class="ui-seg">${t}</i>`).join("・");
 if($("slotPanel").classList.contains("hidden"))return;
 const saving=slotMode==="save",list=readSlots(),auto=saving?null:readAuto(),now=auto&&hasLive()&&auto.run===S.run;
 $("slotTitle").textContent=saving?"存檔":"讀取紀錄";$("slotStatus").textContent=message;
 $("slotList").innerHTML=(auto?`<button type="button" class="slot is-auto${now?" is-now":""}" onclick="loadAuto()"><b>自動</b>${art(auto).face}<span>${line(auto)}<small>${slotTime(auto.at)}・自動存檔，不佔下面 10 格${auto.data.fromPass?"・由密語恢復":""}${now?"・目前這局":""}</small></span>${art(auto).zone}</button>`:"")+list.map((s,i)=>`<button type="button" class="slot${s?"":" is-empty"}${isCurrentSlot(s,i)?" is-now":""}" data-slot="${i}" ${!saving&&!s?"disabled":""} onclick="${saving?"saveToSlot":"loadFromSlot"}(${i})">
  <b>${i+1}</b>${art(s).face}<span>${s?line(s)+`<small>${slotTime(s.at)}${s.note?"・"+htmlText(s.note):""}${isCurrentSlot(s,i)?"・目前這局":""}</small>`:"空的紀錄格"}</span>${art(s).zone}</button>`).join("")}
/* 別的分頁存了檔：這裡的主選單與紀錄格跟著更新 */
addEventListener("storage",e=>{if(typeof S==="undefined")return; /* 別的分頁存檔時，這一頁可能還在載入 */
 if(e.key!==SLOT_STORE&&e.key!==AUTO_STORE)return;if(e.key===AUTO_STORE&&!autoStolen&&hasLive()&&readAuto()?.run!==S.run){autoStolen=true;stolenBase=progressMark()}if(e.key===AUTO_STORE&&document.hasFocus())syncAuto();if(!$("scr-title").classList.contains("hidden"))refreshTitle();renderSlots($("slotStatus").textContent)});
/* 切走、關掉分頁前補寫自動存檔；寫不進去，或被另一個分頁換掉時才提醒 */
addEventListener("pagehide",()=>flushAuto());
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushAuto();else syncAuto()});
addEventListener("blur",()=>flushAuto()); /* 兩個視窗並排：點到另一個視窗前先寫好 */
addEventListener("focus",()=>syncAuto());
setInterval(lockedFlush,20000);
/* 舊分頁恢復或讀進遷移資料時，等玩家有新進度才取代其他局的自動存檔。 */
function preserveOtherAuto(a=readAuto()){
 if(!hasLive()||!a||a.run&&a.run===S.run)return;
 autoStolen=true;autoMark=autoMarkNow();stolenBase=progressMark();
}
function guardAuto(migrated){
 const a=readAuto();
 if(autoBehind(a)){
  const run=S.run;normalizeState(a.data);applyClass(S.cls);S.started=true;S.run=run;S.autoRev=a.rev;
  if(a.kept)S.savedMark=progressMark();
  writeLive();return
 }
 preserveOtherAuto(a);
 if(migrated&&hasLive())writeLive();
}
let leaveQuietly=false;
addEventListener("beforeunload",e=>{if(flushAuto()||leaveQuietly||deviceWiped||!(autoFailed||autoStolen)||!unsaved()||!hasProgress({...S,started:false}))return;e.preventDefault();e.returnValue=""});
