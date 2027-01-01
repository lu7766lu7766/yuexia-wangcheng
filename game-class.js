/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：課堂與開機：擲骰點名、經驗與線索、黑板 Boss、計時、CSV、學生模式，以及網頁打開時先跑哪一段。 */
"use strict";
let rolledSeat=null;
function resetRoll(message="先擲骰，再選擇回答、援軍或跳過。"){
 rolledSeat=null;
 $("diceOut").textContent="？";$("expSeat").value="";
 $("diceNote").textContent=message;
 $("allyForm").classList.add("hidden");
}
function resetClassPanel(){
 currentRoom=null;resetRoll();$("clueIn").value="";$("expFeedback").textContent="";
 $("bossMsg").textContent="";$("bossFace").classList.remove("fallen");
}
function newLesson(){
 if(!confirm("開始新的一堂？保留累計 EXP、跳過卡使用紀錄與房間進度，重新抽座號。"))return;
 beginLesson(classState(S.cls),localDay());resetRoll("新的一堂開始了，先和鄰座討論 30 秒。");
 $("expFeedback").textContent="";save();renderExp();
}
function currentLesson(day=localDay()){
 const c=classState(S.cls);
 if(ensureLesson(c,day)){
  resetRoll("已跨日，本堂重新抽籤及計分。");$("expFeedback").textContent="";save();
 }
 return c;
}
function participation(day=localDay()){
 const points=new Map(),spoken=new Set();
 for(const row of S.log.slice(currentLesson(day).lessonFrom)){
  if(row[0]!==day||row[3]==="戰鬥獎勵")continue;
  const seat=+row[2];
  points.set(seat,(points.get(seat)||0)+Number(row[5]));
  if(row[4]==="開口回答"||row[4]==="召喚援軍")spoken.add(seat);
 }
 return {points,spoken};
}
function rollDice(){
 const pool=[],{spoken}=participation();
 if(!seatRangeValid(S.seatMin,S.seatMax))return resetRoll("請回選角頁調整座號範圍。");
 const used=new Set(S.used);
 for(let i=S.seatMin;i<=S.seatMax;i++)if(!used.has(i)){
  pool.push(i);if(!spoken.has(i))pool.push(i);
 }
 if(!pool.length)return resetRoll("本堂已全數點過，可切到 EXP 發放給自願回答者。");
 resetRoll("開口就有經驗，答錯不扣分。");
 rolledSeat=pool[Math.floor(Math.random()*pool.length)];S.used.push(rolledSeat);save();
 $("diceOut").textContent=rolledSeat+" 號";$("expSeat").value=rolledSeat;
}
function validSeat(seat){return Number.isInteger(seat)&&seat>=S.seatMin&&seat<=S.seatMax}
function summon(){
 currentLesson();
 if(rolledSeat===null){$("diceNote").textContent="請先擲骰點人。";return}
 $("allyForm").classList.remove("hidden");$("allySeat").value="";$("allySeat").focus();
}
function confirmAlly(){
 const day=localDay();currentLesson(day);
 const ally=+$("allySeat").value;
 if(rolledSeat===null||!validSeat(ally)||ally===rolledSeat){
  $("diceNote").textContent="請填另一位班內同學的座號。";return;
 }
 const results=[rolledSeat,ally].map(seat=>award(seat,2,"召喚援軍",day));
 finishRoll(results.join("、"));
}
function finishRoll(note){
 rolledSeat=null;$("allyForm").classList.add("hidden");$("diceNote").textContent=note;save();renderExp();
}
function skipCard(){
 const skipped=currentLesson().skipped;
 if(rolledSeat===null){$("diceNote").textContent="請先擲骰點人。";return}
 if(skipped.includes(rolledSeat)){$("diceNote").textContent="本區已用過跳過卡，可以請援軍一起回答。";return}
 skipped.push(rolledSeat);finishRoll(rolledSeat+" 號使用跳過卡，不扣分。");
}
function award(seat,n,why,date=localDay()){
 const {points,spoken}=participation(date);
 const first=why==="開口回答"&&!spoken.has(seat);
 const allowed=Math.max(0,10-(points.get(seat)||0)),amount=Math.min(n+(first?1:0),allowed);
 if(amount){
  S.exp[seat]=(+S.exp[seat]||0)+amount;
  S.log.push([date,S.cls,String(seat),currentRoom?.name||"",why,amount]);
 }
 return seat+" 號 +"+amount+" EXP"+(first&&amount>n?"（含首答 +1）":"")+(amount===allowed?"（本堂已滿 10）":"");
}
function addExp(n,why){
 const seat=+$("expSeat").value;
 if(!validSeat(seat)){$("expFeedback").textContent="請填 "+S.seatMin+"～"+S.seatMax+" 號。";return}
 const note=award(seat,n,why);$("expFeedback").textContent=note;
 if(rolledSeat===seat&&why==="開口回答")finishRoll(note);
 else{save();renderExp()}
}
function renderExp(){$("expLog").textContent=Object.entries(S.exp).map(([k,v])=>`${k}號：${v} EXP`).join("｜")||"尚無紀錄"}
function addClue(){const v=$("clueIn").value.trim();if(!v)return;S.clues.push(v);$("clueIn").value="";save();renderClues()}
function renderClues(){
 const button=$("lessonClue");
 if(button)button.textContent=S.clues.length?"線索 "+S.clues.length+" · "+S.clues.at(-1):"＋ 記下線索";
 $("clues").innerHTML=S.clues.map(c=>"• "+htmlText(c)).join("<br>")||'<span class="clue-empty">還沒有筆記</span>';
 if(typeof questNotesHtml==="function")$("studyNotes").innerHTML=questNotesHtml()}
function bossUI(){
 const start=$("btnBossBattle");
 if(start){start.hidden=!canStartBossBattle();start.disabled=S.boss<=0;
  start.textContent=S.boss<=0?"封印已完成":"⚔ 開戰"}
 $("bossFace").classList.toggle("fallen",hasSeal());
 if(hasSeal())$("bossMsg").textContent="封印完成！全班取得信使之印，可通往下一章。";
 $("bossHpBar").style.width=Math.max(0,S.boss)+"%";$("bossHpText").textContent=`HP ${Math.max(0,S.boss)} / 100`;
 const done=!!(S.bossSubmit&&S.bossSubmit.done),btn=$("btnBossSubmit"),undo=$("btnBossUndo"),st=$("bossSubmitState");
 if(btn){btn.disabled=done||S.boss<=0;btn.textContent=done?"本班已結算":"依繳交率扣血"}
 if(undo)undo.disabled=!done;
 if(st)st.textContent=done?("已結算：繳交率 "+S.bossSubmit.rate+"%（門檻 "+S.bossSubmit.threshold+"%），扣 "+S.bossSubmit.damage+" HP"):""}
function bossHit(n,why,inBattle){if(!roomUnlock("boss").open||S.boss<=0||n<=0){bossUI();return}S.boss=Math.max(0,S.boss-n);if(S.boss===0)S.jobPass=true;bossUI();refreshChar();if(!inBattle)playSfx('hit');
 const f=$("bossFace");f.classList.remove("hit");void f.offsetWidth;f.classList.add("hit");
 $("bossMsg").textContent=why+"，Boss -"+n+" HP";
 if(S.boss<=0){bossUI();renderMap();
   if(!S.bossShardGranted){S.bossShardGranted=true;grantMoonShards(3,"擊退序章 Boss",!inBattle)}
   syncGear();updateSkillUI()}
 save(true)}
const BOSS_PHASE_DMG=[30,30,40];
/* 黑板與實戰共用的唯一「完成階段」入口：檢查未完成→寫階段→扣血→首次獎勵→儲存。 */
function completeBossStage(id,why,inBattle){
 if(!roomUnlock("boss").open||!(id in BOSS_PHASE_DMG)||S.bossStages.includes(id))return false;
 S.bossStages=validBossStages([...S.bossStages,id]);
 bossHit(BOSS_PHASE_DMG[id],why,inBattle);
 return true;
}
function bossSubmit(){if(!roomUnlock("boss").open||S.boss<=0)return;if(S.bossSubmit&&S.bossSubmit.done){$("bossMsg").textContent="本班階段三已結算過，不會重複扣血；需要重算請按「復原結算」。";bossUI();return}
 const r=Math.min(100,Math.max(0,+$("submitRate").value||0));
 const th=Math.min(100,Math.max(1,+$("bossThreshold").value||80));
 const before=S.boss,damage=r>=th?before:Math.round(before*r/100);
 S.bossSubmit={done:true,rate:r,threshold:th,before,damage,stagesBefore:validBossStages(S.bossStages),passBefore:!!S.jobPass,at:new Date().toISOString()};
 save();bossHit(damage,"階段三繳交率"+r+"%（門檻"+th+"%"+(r>=th?"，達標封印扣完":"，未達門檻按比例")+"）");bossUI()}
function bossUndoSubmit(){if(!roomUnlock("boss").open||!S.bossSubmit||!S.bossSubmit.done)return;
 const sub=S.bossSubmit;
 let extraDmg=0;
 if(Array.isArray(sub.stagesBefore)){
  const prev=new Set(validBossStages(sub.stagesBefore));
  extraDmg=validBossStages(S.bossStages).filter(id=>!prev.has(id)).reduce((sum,id)=>sum+(BOSS_PHASE_DMG[id]||0),0);
 }else if(Number.isFinite(sub.damage)&&Number.isFinite(sub.before)){
  extraDmg=Math.max(0,Math.max(0,sub.before-Math.max(0,sub.damage))-S.boss);
 }
 S.boss=Math.min(100,Math.max(0,sub.before-extraDmg));if(S.boss>0&&sub.passBefore===false)S.jobPass=false;S.bossSubmit=null;syncGear();save();bossUI();refreshChar();renderMap();
 $("bossFace").classList.remove("fallen");$("bossMsg").textContent="已復原階段三結算，可重新輸入繳交率。"}
let timerLeft=0;
function fmtTime(t){return String(Math.floor(Math.max(0,t)/60)).padStart(2,"0")+":"+String(Math.max(0,t)%60).padStart(2,"0")}
function timerStart(sec){timerStop();const deadline=Date.now()+sec*1000;
 const tick=()=>{timerLeft=Math.max(0,Math.ceil((deadline-Date.now())/1000));const txt=fmtTime(timerLeft);
 $("timer").textContent=txt;$("timerSmall").textContent=txt;const gt=$("gameTimer");if(gt)gt.textContent="計時 "+txt;
 if(timerLeft<=0)timerStop()};tick();timerInt=setInterval(tick,1000)}
function timerStop(){$("mobileTimer").open=false;if(timerInt)clearInterval(timerInt)}
function csvCell(v){v=String(v==null?"":v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}
function exportCSV(){syncClass();const c=currentLesson();
 let csv="日期,班級,座號,房間,事件,EXP\n"+S.log.map(r=>r.map(csvCell).join(",")).join("\n");
 csv+="\n\n座號,總EXP\n"+Object.entries(S.exp).map(([k,v])=>k+","+v).join("\n");
 csv+="\n\n#雲城協奏曲存檔（匯入可還原）\n";
 csv+="班級,"+csvCell(S.cls)+"\n職業,"+S.job+"\n外觀,"+S.gender+"\n";
 csv+="已點亮房間,"+S.lit.join("|")+"\nBossHP,"+S.boss+"\n";
 csv+="Boss互動階段,"+validBossStages(S.bossStages).join("|")+"\n";
 csv+="Boss已見題,"+validBossSeen(c.bossSeen).join("|")+"\n";
 csv+="座號範圍,"+S.seatMin+","+S.seatMax+"\n已點座號,"+S.used.join("|")+"\n";
 csv+="線索,"+S.clues.map(csvCell).join("|")+"\n";
 csv+="裝備,"+(S.equipment||[]).map(it=>[it.slot,it.name,it.room].join(":")).join("|")+"\n";
 csv+="裝備庫,"+csvCell(JSON.stringify(S.loot))+"\n";
 csv+="戰鬥等級,"+S.hero.lv+","+S.hero.xp+"\n";
 csv+="升級強化,"+csvCell(JSON.stringify({picks:S.hero.picks,spent:S.hero.spent}))+"\n";
 csv+="Boss結算,"+(S.bossSubmit?csvCell(JSON.stringify(S.bossSubmit)):"")+"\n";
 csv+="能力版本,"+c.abilityVersion+"\n";
 csv+="難度,"+Difficulty.get()+"\n";
 csv+="遺物,"+ABILITY_KEYS.map(k=>k+":"+Number(abilityOwned(k))).join("|")+"\n";
 csv+="遺物等級,"+Object.keys(RELICS).map(k=>k+":"+savedRelicLevel(k)).join("|")+"\n";
 csv+="月光碎片,"+(S.moonShards||0)+"\n";
 csv+="已拾碎片,"+(S.shardsCollected||[]).join("|")+"\n";
 csv+="本堂起點,"+c.lessonFrom+"\n本堂日期,"+c.lessonDate+"\n跳過卡,"+c.skipped.join("|")+"\n封印碎片已領,"+Number(c.bossShardGranted)+"\n";
 csv+="線索原文,"+csvCell(JSON.stringify(S.clues))+"\n";
 csv+="換職業機會,"+Number(!!S.jobPass)+"\n";
 csv+="探索關卡,"+csvCell(JSON.stringify(validQuest(S.quest)))+"\n";
 csv+="學習紀錄,"+csvCell(JSON.stringify({...validStudy(S.study),hallChest:!!S.hallChest,told:S.told||[]}))+"\n";
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv"}));a.download="雲城協奏曲_"+S.cls+"班_存檔.csv";a.click()}
function importCSV(){if(Teacher.is()&&askLose("匯入 CSV"))$("csvFile").click()}
function parseCSV(t,strict=false){const rows=[];let row=[],cell="",q=false,quoted=false;
 for(let i=0;i<t.length;i++){const ch=t[i];
  if(q){if(ch==='"'&&t[i+1]==='"'){cell+='"';i++}else if(ch==='"'){q=false;quoted=true}else cell+=ch}
  else if(ch===","){row.push(cell);cell="";quoted=false}
  else if(ch==="\n"){row.push(cell);rows.push(row);row=[];cell="";quoted=false}
  else if(ch!=="\r"){
   if(strict&&(quoted||ch==='"'&&cell))throw Error("CSV 引號位置不正確");
   if(ch==='"')q=true;else cell+=ch;
  }}
 if(strict&&q)throw Error("CSV 引號沒有結束");
 if(cell||row.length||strict&&quoted){row.push(cell);rows.push(row)}return rows}
function csvDay(value,label){
 const match=/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(value?.trim());
 if(match){
  const day=match[1]+"-"+match[3].padStart(2,"0")+"-"+match[4].padStart(2,"0");
  const date=new Date(day+"T00:00:00Z");
  if(Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day)return day;
 }
 throw Error(label+"無法辨識，請填有效日期（例如 2026-12-18 或 2026/12/18）。");
}
/* 換了一份進度（匯入 CSV、讀取紀錄、新的冒險）：所有畫面跟著更新 */
function afterStateChange(){
 if(battleScene?.mode==="quest"){battleScene.stale=true;QuestUi.close()} /* 換了進度：城門裡的場面是上一份的，回遊戲時從長廊重新開始 */
 Gates.entered.clear();revealedRooms.clear();roomReady.clear();resetClassPanel();pickedJob=S.job;pickedGender=S.gender;renderJobs();renderPreview();battleScene?.syncDoors();reconcileAbilities(false);save();renderMap();renderClues();renderExp();bossUI();}
function adoptState(data,legacyPass=false){
 if(typeof Carry!=="undefined")Carry.cancel(); /* 手上還抱著東西就換進度：先放回去，才不會把舊的盤面寫進新進度 */
 const migrated=normalizeState(JSON.parse(JSON.stringify(data))),auto=readAuto();
 S.autoRev=auto?.run===S.run?auto?.rev||"":"";
 applyClass(S.cls);
 if(migrated||legacyPass)preserveOtherAuto(auto);
 afterStateChange();
}
$("csvFile").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f||!Teacher.is())return;
 try{
  const t=await f.text();if(!Teacher.is())return;
  const rows=parseCSV(t.replace(/^\ufeff/,""));
  const kv={};let log=[],exp={},section="log";
  rows.forEach((r,i)=>{if(r.every(cell=>!cell.trim()))return;
   if(r[0]==="日期"||/^#.*存檔（匯入可還原）$/.test(r[0]))return; /* 新舊遊戲名存檔標記都接受 */
   if(r[0]==="座號"&&r[1]==="總EXP"){section="exp";return}
   if(["班級","職業","外觀","已點亮房間","BossHP","Boss互動階段","Boss已見題","座號範圍","已點座號","線索","裝備","裝備庫","戰鬥等級","Boss結算","能力版本","遺物","遺物覆寫","遺物等級","月光碎片","已拾碎片","本堂起點","本堂日期","跳過卡","封印碎片已領","線索原文","探索關卡","換職業機會","學習紀錄","升級強化","難度"].includes(r[0])){kv[r[0]]=r.slice(1);section="meta";return}
   if(section==="exp"&&/^\d+$/.test(r[0]))exp[r[0]]=+r[1]||0;
   else if(section==="log"){
    const date=csvDay(r[0],"第 "+(i+1)+" 列的日期");
    if(r.length<6)throw Error("第 "+(i+1)+" 列的紀錄不完整，請保留日期至 EXP 共六欄。");
    log.push([date,...r.slice(1,6)]);
   }});
  // 完整驗證後才覆寫班級。舊版可缺堂次欄位，只有起點時由 ensureLesson 推算日期。
  const lessonDate=kv["本堂日期"]?csvDay(kv["本堂日期"][0],"本堂日期"):undefined;
  const from=kv["本堂起點"]?.[0]?.trim();
  if((kv["本堂起點"]||lessonDate)&&(!/^\d+(?:\.0+)?$/.test(from)||Number(from)>log.length))
   throw Error("本堂起點須為 0 到 "+log.length+" 的整數，請確認原始存檔的紀錄筆數。");
  const cls=(kv["班級"]&&kv["班級"][0])||(log[0]&&log[0][1])||S.cls;
  const replaces=!!kv["已點亮房間"],previous=cls===S.cls?S:Object.hasOwn(S.classes,cls)?S.classes[cls]:null;
  const lit=replaces?validLit(kv["已點亮房間"].join(",").split("|")):Array.isArray(previous?.lit)?previous.lit:[];
  const hp=kv["BossHP"]?.[0]?.trim();
  const boss=kv["BossHP"]?(hp&&Number.isFinite(+hp)?+hp:100):(replaces?100:previous?.boss??100);
  const phaseCells=(kv["Boss互動階段"]?.join(",")||"").split("|").map(s=>s.trim()).filter(Boolean);
  if(phaseCells.some(s=>!/^[0-2]$/.test(s)))throw Error("Boss互動階段只能填 0、1、2。");
  const stages=validBossStages(kv["Boss互動階段"]?phaseCells:replaces?[]:previous?.bossStages);
  let submission=replaces?null:previous?.bossSubmit;
  if(kv["Boss結算"]?.[0]){try{submission=JSON.parse(kv["Boss結算"].join(","))}catch{submission=null}}
  if(replaces||kv["BossHP"]||kv["Boss互動階段"]||kv["Boss結算"]){
   if(boss<0||boss>100)throw Error("BossHP 須介於 0 和 100。");
   if((boss<100||stages.length||submission?.done)&&!ROOMS.every(r=>lit.includes(r.id)))throw Error("Boss 進度須先點亮五間房間。");
   const total=ids=>ids.reduce((sum,id)=>sum+BOSS_PHASE_DMG[id],0);
   const stageHp=100-total(stages);
   /* 舊 CSV 的 HP 可能已有未逐關記錄的扣血。這些存檔後來完成的階段仍須扣足。 */
   if(submission?.done){
    const {before,damage,stagesBefore}=submission;
    if(!Number.isFinite(before)||!Number.isFinite(damage)||before<0||before>100||damage<0||damage>before)
     throw Error("Boss結算的扣血資料不完整。");
    const known=Array.isArray(stagesBefore),earlier=validBossStages(stagesBefore);
    const after=Math.max(0,before-damage-total(stages.filter(id=>known&&!earlier.includes(id))));
    if(boss>stageHp||boss>after||known&&(boss!==after||earlier.some(id=>!stages.includes(id))))throw Error("BossHP 與教師結算及互動階段不符。");
   }else if(boss>stageHp)throw Error("BossHP 與已完成的互動階段不符。");
  }
  syncClass();const c=classState(cls);
  if(kv["已點亮房間"]){
   Object.assign(c,blankClass());
   c.skipped=(kv["跳過卡"]?.[0]||"").split("|").filter(Boolean).map(Number);
   c.bossShardGranted=kv["封印碎片已領"]?kv["封印碎片已領"][0]==="1":boss===0;
  }
  if(log.length)c.log=log;
  if(kv["已點亮房間"]||log.length){
   c.lessonFrom=from?Number(from):undefined;
   c.lessonDate=lessonDate;
  }
  if(Object.keys(exp).length)c.exp=exp;
  else if(log.length){c.exp={};log.forEach(r=>{if(r[2])c.exp[r[2]]=(c.exp[r[2]]||0)+(+r[5]||0)})}
  if(kv["已點亮房間"])c.lit=lit;
  if(kv["BossHP"])c.boss=boss;
  if(kv["Boss互動階段"])c.bossStages=stages;
  if(kv["Boss已見題"])c.bossSeen=validBossSeen(kv["Boss已見題"].join(",").split("|"));
  if(kv["座號範圍"]&&seatRangeValid(...kv["座號範圍"].map(Number))){c.seatMin=+kv["座號範圍"][0]||1;c.seatMax=+kv["座號範圍"][1]||40}
  if(kv["已點座號"])c.used=kv["已點座號"].join(",").split("|").filter(Boolean).map(Number);
  if(kv["線索"])c.clues=kv["線索"].join(",").split("|").filter(Boolean);
  if(kv["線索原文"]){try{const clues=JSON.parse(kv["線索原文"][0]);if(Array.isArray(clues))c.clues=clues.map(String)}catch{}}
  if(kv["裝備"])c.equipment=kv["裝備"].join(",").split("|").filter(Boolean).map(x=>{const[a,b,room]=x.split(":");return{slot:a,name:b,room}});
  if(kv["裝備庫"]){try{c.loot=validLoot(JSON.parse(kv["裝備庫"][0]))}catch{c.loot=freshLoot()}}
  if(kv["戰鬥等級"])c.hero=validHero({lv:kv["戰鬥等級"][0],xp:kv["戰鬥等級"][1]});
  if(kv["升級強化"]){try{c.hero=validHero({...c.hero,...JSON.parse(kv["升級強化"][0])})}catch{}}
  if(kv["Boss結算"]?.[0])c.bossSubmit=submission;
  const parseKvList=(v)=>{const o={};(v||[]).join(",").split("|").filter(Boolean).forEach(x=>{const i=x.indexOf(":");if(i>0)o[x.slice(0,i)]=x.slice(i+1)});return o};
  if(kv["遺物"]){const o=parseKvList(kv["遺物"]);for(const k of ABILITY_KEYS)if(o[k]==="0"||o[k]==="1")c.relics[k]=o[k]==="1"}
  const oldAbilities=!kv["能力版本"]&&(replaces||kv["遺物"]||kv["遺物覆寫"]);
  if(oldAbilities){
   delete c.abilityVersion;
   c.relicOverride={};
   const overrides=parseKvList(kv["遺物覆寫"]);
   for(const k of ABILITY_KEYS)if(overrides[k]==="0"||overrides[k]==="1")c.relicOverride[k]=overrides[k]==="1";
  }
  if(kv["遺物等級"]){const o=parseKvList(kv["遺物等級"]);Object.keys(RELICS).forEach(k=>{if(o[k])c.relicLevels[k]=Math.min(3,Math.max(1,+o[k]||1))})}
  if(kv["月光碎片"])c.moonShards=Math.max(0,+kv["月光碎片"][0]||0);
  if(kv["已拾碎片"])c.shardsCollected=kv["已拾碎片"].join(",").split("|").filter(Boolean);
  if(kv["探索關卡"]&&kv["探索關卡"][0]){try{c.quest=JSON.parse(kv["探索關卡"][0])}catch{c.quest={}}}
  if(kv["學習紀錄"]&&kv["學習紀錄"][0]){try{const d=JSON.parse(kv["學習紀錄"][0]);c.study=validStudy(d);c.hallChest=d?.hallChest===true;c.told=Array.isArray(d?.told)?d.told.map(String):[]}catch{c.study=validStudy()}}
  if(kv["換職業機會"])c.jobPass=kv["換職業機會"][0]==="1";else if(kv["BossHP"]||kv["已點亮房間"])c.jobPass=c.boss===0; /* 只有課堂紀錄的檔不動它 */
  if(kv["難度"])c.difficulty=difficultyId(kv["難度"][0]);else if(kv["已點亮房間"])delete c.difficulty; /* 舊 CSV＝中間 */
  const job=kv["職業"]?.[0];if(job==="engineer")S.job="mechanic";else if(Object.hasOwn(JOBS,job))S.job=job;
  if(kv["外觀"]&&(kv["外觀"][0]==="男版"||kv["外觀"][0]==="女版"))S.gender=kv["外觀"][0];
  const migrated=migrateAbilities(c,replaces?{...c,castle:null}:c);
  S.started=true;delete S.slot;applyClass(cls);
  if(migrated)preserveOtherAuto();
  afterStateChange();
  alert("已還原 "+cls+" 班存檔：點亮 "+c.lit.length+"/5 房、EXP "+Object.values(c.exp).reduce((a,b)=>a+b,0)+"、Boss HP "+c.boss);
 }catch(err){alert("CSV 還原失敗："+err.message)}};
$("bossFace").setAttribute("role","img");$("bossFace").setAttribute("aria-label","迷途信使");
/* 學生模式：網域練習在本機核對，不讀取班級成績。 */
function urlPractice(){
 const labels=["協定","網域","路徑"];
 return `<div class="url-practice">${window.PROLOGUE.urls.map((url,i)=>`
  <div class="url-row"><code>${htmlText(url)}</code>
   ${labels.map(label=>`<input aria-label="第 ${i+1} 題${label}" placeholder="${label}" autocapitalize="none" spellcheck="false">`).join("")}
   <button type="button">核對</button><output aria-live="polite"></output>
  </div>`).join("")}</div>`;
}
function bindUrlPractice(row,i){
 const url=new URL(window.PROLOGUE.urls[i]),fields=row.querySelectorAll("input"),out=row.querySelector("output");
 row.querySelector("button").onclick=()=>{
  const [scheme,host,path]=Array.from(fields,input=>input.value.trim());
  const checks=[scheme.toLowerCase().replace(/:(\/\/)?$/,"")===url.protocol.slice(0,-1),
   host.toLowerCase()===url.hostname,path===url.pathname];
  const tips=["協定在 :// 前","保留完整網域","路徑從 / 到 ? 之前"];
  out.textContent=checks.every(Boolean)?"✓ 三項都找到了！":tips.filter((_,i)=>!checks[i]).join("、");
  out.scrollIntoView({block:"nearest"});
 };
 fields.forEach(input=>input.oninput=()=>{out.textContent=""});
}
const params=new URLSearchParams(location.search);
if(params.get("mode")==="student"){
 $("loadingOverlay").classList.add("hidden");preloadState.done=true;
 const r=ROOMS.find(x=>x.id===params.get("room"))||ROOMS[0];
 setBg("room");showScreen("scr-student");
 $("scr-student").innerHTML=`<div class="card student-card"><h2><span class="dia" aria-hidden="true"></span> ${htmlText(r.name)}｜學生模式</h2>
 <nav class="sub-tabs" aria-label="學生模式頁籤">
 <button class="sel-tab" data-student-tab="task" onclick="studentTab('task')">互動闖關・任務</button>
 <button data-student-tab="sandbox" onclick="studentTab('sandbox')">HTML 沙盒</button></nav>
 <div class="student-pane" data-student-pane="task">
 <div id="studentLessonHost" class="ls-root"></div>
 <details class="ls-details ls-student-brief"><summary>本關課堂任務</summary><p><b>基本：</b>${htmlText(r.basic)}</p><p><b>挑戰：</b>${htmlText(r.challenge)}</p></details>
 ${r.id==="pro-03"?`<details class="ls-legacy-url" open><summary>進階延伸：鍵盤手打核對網址</summary>${urlPractice()}</details>`:""}</div>
 <div class="student-pane hidden" data-student-pane="sandbox"><div class="sandbox-grid">
 <textarea id="code" aria-label="HTML 程式碼"><h1>我的暱稱</h1>\n<p>我覺得伺服器像＿＿，因為＿＿。</p></textarea>
 <iframe id="prev" sandbox="" title="作品預覽"></iframe></div>
 <div><button id="openHtml">開啟作品</button><input class="hidden" type="file" id="htmlFile" accept=".htm,.html,text/html">
 <button class="primary" onclick="dl()">下載我的作品 .html</button></div></div></div>`;
 if(window.LessonEngine){
  window.LessonEngine.mountRoom($("studentLessonHost"),r,{mode:"student"});
 }
 document.querySelectorAll(".url-row").forEach(bindUrlPractice);
 const upd=()=>{const safe=window.LessonEngine?window.LessonEngine.sanitizeHtml($("code").value):htmlText($("code").value);$("prev").srcdoc="<!DOCTYPE html><meta charset=\"utf-8\"><body>"+safe+"</body>"};
 $("code").oninput=upd;upd();
 $("openHtml").onclick=()=>$("htmlFile").click();
 $("htmlFile").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value="";
  try{$("code").value=await file.text();upd()}catch{alert("作品讀取失敗，請重新選擇 HTML 檔。")}
 };
 window.dl=()=>{
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\ufeff",$("code").value],{type:"text/html;charset=utf-8"}));
  a.download="我的第一封回信.html";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
}else{const resume=takeAutoResume();
 if(resume){showTitle();enterFromJournal(true)}else{showTitle();ensurePreloaded().catch(()=>{})}}

