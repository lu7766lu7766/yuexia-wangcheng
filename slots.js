"use strict";
/* v70 手動存檔：每台裝置 10 個紀錄格。遊戲中的進度只放在這個分頁（sessionStorage 的 LIVE_STORE），
   用來撐過 iPhone 殺頁重載；關掉分頁就沒了。要留下來，必須自己按「存檔」選一格。 */
const SLOT_COUNT=10,SLOT_STORE="wangcheng-slots",LIVE_STORE="wangcheng-live",OLD_STORE="wangcheng";
function blankState(){return {job:"builder",gender:"女版",cls:"112",lit:[],exp:{},log:[],clues:[],boss:100,used:[],tutorialDone:false,posX:120,started:false}}
/* 讀不懂的紀錄先另外留一份原始資料，不會被之後的存檔蓋掉 */
function readSlots(){
 let raw=null;
 try{raw=localStorage.getItem(SLOT_STORE);const o=JSON.parse(raw||"[]");
  if(Array.isArray(o))return Array.from({length:SLOT_COUNT},(_,i)=>isRecord(o[i])&&isRecord(o[i].data)?o[i]:null)}catch(e){}
 try{if(raw&&!localStorage.getItem(SLOT_STORE+"-broken"))localStorage.setItem(SLOT_STORE+"-broken",raw)}catch(e){}
 return Array(SLOT_COUNT).fill(null)}
function writeSlots(list){localStorage.setItem(SLOT_STORE,JSON.stringify(list))}
function classProgress(c){return isRecord(c)&&!!(c.lit?.length||isRecord(c.exp)&&Object.keys(c.exp).length||c.hero?.lv>1||c.hero?.xp>0||c.clues?.length||c.moonShards>0||c.equipment?.length||c.loot?.own?.length||c.loot?.scraps>0||Number.isFinite(c.boss)&&c.boss<100||isRecord(c.quest)&&Object.values(c.quest).some(q=>isRecord(q)&&(q.talk||q.found?.length||q.pass||q.lose>0)))}
function hasProgress(o){return !!(isRecord(o)&&(o.started||classProgress(o)||isRecord(o.classes)&&Object.values(o.classes).some(classProgress)))}
function slotOf(state,note=""){
 const c=isRecord(state.classes)?state.classes[state.cls]:null,from=isRecord(c)?c:state;
 return {at:Date.now(),v:GAME_VERSION,note,job:state.job,gender:state.gender,cls:String(state.cls||"112"),
  lit:Array.isArray(from.lit)?from.lit.length:0,lv:from.hero?.lv||1,boss:Number.isFinite(from.boss)?from.boss:100,data:state}}
/* v69 以前是自動存檔：搬進第一個空格，成功了才刪掉舊的 */
function moveOldSave(){
 const raw=localStorage.getItem(OLD_STORE);if(raw===null)return;
 let old;try{old=JSON.parse(raw)}catch(e){
  localStorage.setItem(OLD_STORE+"-broken",raw);localStorage.removeItem(OLD_STORE);
  alert("無法讀取本機存檔，原始資料已另外保留。可以開始新的冒險，或在選角頁匯入 CSV。");return}
 if(hasProgress(old)){
  const list=readSlots(),i=list.indexOf(null);if(i<0)return;
  list[i]=slotOf(old,"之前的自動存檔");
  try{writeSlots(list)}catch(e){return}
 }
 localStorage.removeItem(OLD_STORE)}
/* 有沒有還沒存檔的進度：只看會影響遊戲的內容，走到哪裡、上課日期不算 */
function progressMark(){
 syncClass();
 const text=JSON.stringify([S.job,S.gender,S.cls,S.tutorialDone,S.classes],(k,v)=>k==="lessonFrom"||k==="lessonDate"?undefined:v);
 let a=0xdeadbeef,b=0x41c6ce57;
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 return (a>>>0).toString(36)+(b>>>0).toString(36)}
function unsaved(){return !!S.started&&S.savedMark!==progressMark()}
function hasLive(){return !!S.started}
/* 這一格是不是目前這局：同一次存檔、同一班才算。別的分頁蓋過、換了班級或匯入 CSV 之後，要再問一次才能覆蓋 */
function isCurrentSlot(slot,i){return !!S.started&&!!slot&&S.slot===i&&slot.at===S.slotAt&&slot.cls===S.cls}
/* 選單按鈕上的提醒點：上次存檔之後有過關、升級、拿到裝備或打贏 Boss 才亮，不是每打一隻怪就亮 */
function stepMark(){return [S.cls,S.lit.length,S.hero.lv,S.loot.own.length,S.boss].join("|")}
function markSaved(slot,at){S.slot=slot;S.slotAt=at;S.savedStep=stepMark();S.savedMark=progressMark()}
function needsSave(){return hasLive()&&S.savedStep!==stepMark()}
function saveToSlot(i){
 const list=readSlots();if(!(i>=0&&i<SLOT_COUNT)||!hasLive())return false;
 if(list[i]&&!isCurrentSlot(list[i],i)&&!confirm("第 "+(i+1)+" 格已經有紀錄：\n"+slotLine(list[i])+"\n\n要用現在的進度蓋掉嗎？"))return false;
 if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x);
 syncClass();list[i]=slotOf(S);
 try{writeSlots(list)}catch(e){alert("存檔失敗：這台裝置的儲存空間不足。請先用「匯出 CSV」留底。");return false}
 markSaved(i,list[i].at);save();refreshChar();renderSlots("已存到第 "+(i+1)+" 格。");return true}
function loadFromSlot(i){
 const slot=readSlots()[i];if(!slot)return false;
 if(unsaved()&&!confirm("目前這局還沒存檔，讀取後就會不見。\n\n要讀取第 "+(i+1)+" 格嗎？"))return false;
 closeSlots(false);closeMenu(false);adoptState(slot.data);
 S.started=true;markSaved(i,slot.at);save();refreshChar();
 setMsg("已讀取第 "+(i+1)+" 格。");enterExplore(true);return true}
/* 從頭開始的一局：職業、班級都重選；平靜模式與變身操作方式是設定，照舊 */
function newAdventure(){
 if(unsaved()&&!confirm("目前這局還沒存檔，開始新的冒險就會不見。\n\n要重新開始嗎？"))return;
 adoptState({...blankState(),calmMode:S.calmMode,transformMode:S.transformMode});save();showSelect()}

/* ===== 紀錄格畫面：主選單「翻開旅誌」、遊戲選單「存檔」「讀取」共用 ===== */
let slotMode="load",slotReturnFocus=null;
function slotTime(at){const d=new Date(at),p=n=>String(n).padStart(2,"0");return (d.getMonth()+1)+"/"+d.getDate()+" "+p(d.getHours())+":"+p(d.getMinutes())}
function slotLine(s){return (JOBS[s.job==="engineer"?"mechanic":s.job]?.name||"建城師")+"（"+(s.gender==="男版"?"男":"女")+"）・"+s.cls+" 班・Lv "+s.lv+"・"+(s.boss<=0?"已破關":s.lit+"/5 房")}
function openSlots(mode){
 const p=$("slotPanel");if(!p||!p.classList.contains("hidden"))return;
 slotMode=mode;slotReturnFocus=document.activeElement;p.classList.remove("hidden");if(battleScene)pauseExplore();
 renderSlots(mode==="save"?"選一格存檔。遊戲不會自動存檔，離開前記得存。":"選一格接著玩。");
 $("slotClose").focus({preventScroll:true})}
function closeSlots(resume=true){
 const p=$("slotPanel");if(!p||p.classList.contains("hidden"))return;
 p.classList.add("hidden");slotReturnFocus?.blur?.();slotReturnFocus=null;document.activeElement?.blur?.();
 if(!$("scr-title").classList.contains("hidden"))refreshTitle();if(resume)resumeExplore()}
function renderSlots(message=""){
 if($("slotPanel").classList.contains("hidden"))return;
 const saving=slotMode==="save",list=readSlots();
 $("slotTitle").textContent=saving?"存檔":"讀取紀錄";$("slotStatus").textContent=message;
 $("slotList").innerHTML=list.map((s,i)=>`<button type="button" class="slot${s?"":" is-empty"}${isCurrentSlot(s,i)?" is-now":""}" data-slot="${i}" ${!saving&&!s?"disabled":""} onclick="${saving?"saveToSlot":"loadFromSlot"}(${i})">
  <b>${i+1}</b><span>${s?htmlText(slotLine(s))+`<small>${slotTime(s.at)}${s.note?"・"+htmlText(s.note):""}${isCurrentSlot(s,i)?"・目前這局":""}</small>`:"空的紀錄格"}</span></button>`).join("")}
/* 別的分頁存了檔：這裡的主選單與紀錄格跟著更新 */
addEventListener("storage",e=>{if(e.key!==SLOT_STORE)return;if(!$("scr-title").classList.contains("hidden"))refreshTitle();renderSlots($("slotStatus").textContent)});
/* 關掉或重新整理分頁前提醒（iPhone 不支援這種提醒，所以遊戲選單也會標出來） */
let leaveQuietly=false;
addEventListener("beforeunload",e=>{if(leaveQuietly||deviceWiped||!unsaved())return;e.preventDefault();e.returnValue=""});
