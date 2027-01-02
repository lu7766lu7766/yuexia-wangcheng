/* 原 game.js 拆出，載入順序見 index.html，不可調換。
   本檔：線索筆記、Boss 階段扣血、CSV 解析（供 gates.js 使用）、套用進度、單頁教材學生模式，以及網頁打開時先跑哪一段。 */
"use strict";
function resetClassPanel(){
 currentRoom=null;const ci=$("clueIn");if(ci)ci.value="";
}
function addClue(){const v=$("clueIn").value.trim();if(!v)return;S.clues.push(v);$("clueIn").value="";save();renderClues()}
function renderClues(){
 const button=$("lessonClue");
 if(button)button.textContent=S.clues.length?"線索 "+S.clues.length+" · "+S.clues.at(-1):"＋ 記下線索";
 const clues=$("clues");if(clues)clues.innerHTML=S.clues.map(c=>"• "+htmlText(c)).join("<br>")||'<span class="clue-empty">還沒有筆記</span>';
 const notes=$("studyNotes");if(notes&&typeof questNotesHtml==="function")notes.innerHTML=questNotesHtml()}
function bossHit(n,why,inBattle){if(!roomUnlock("boss").open||S.boss<=0||n<=0)return;S.boss=Math.max(0,S.boss-n);if(S.boss===0)S.jobPass=true;refreshChar();if(!inBattle)playSfx('hit');
 if(S.boss<=0){renderMap();
   if(!S.bossShardGranted){S.bossShardGranted=true;grantMoonShards(3,"擊退序章 Boss",!inBattle)}
   syncGear();updateSkillUI()}
 save(true)}
const BOSS_PHASE_DMG=[30,30,40];
/* 實戰完成階段的唯一入口：檢查未完成→寫階段→扣血→首次獎勵→儲存。 */
function completeBossStage(id,why,inBattle){
 if(!roomUnlock("boss").open||!(id in BOSS_PHASE_DMG)||S.bossStages.includes(id))return false;
 S.bossStages=validBossStages([...S.bossStages,id]);
 bossHit(BOSS_PHASE_DMG[id],why,inBattle);
 return true;
}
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
/* 換了一份進度（讀取紀錄、新的冒險、線上存檔）：所有畫面跟著更新 */
function afterStateChange(){
 if(battleScene?.mode==="quest"){battleScene.stale=true;QuestUi.close()} /* 換了進度：城門裡的場面是上一份的，回遊戲時從長廊重新開始 */
 Gates.entered.clear();revealedRooms.clear();roomReady.clear();resetClassPanel();pickedJob=S.job;pickedGender=S.gender;renderJobs();renderPreview();battleScene?.syncDoors();reconcileAbilities(false);save();renderMap();renderClues();}
function adoptState(data,legacyPass=false){
 if(typeof Carry!=="undefined")Carry.cancel(); /* 手上還抱著東西就換進度：先放回去，才不會把舊的盤面寫進新進度 */
 const migrated=normalizeState(JSON.parse(JSON.stringify(data))),auto=readAuto();
 S.autoRev=auto?.run===S.run?auto?.rev||"":"";
 applyClass(S.cls);
 if(migrated||legacyPass)preserveOtherAuto(auto);
 afterStateChange();
}
/* 學生單頁教材（?mode=student&room=pro-01..05）：網域練習在本機核對，不讀取遊戲存檔。 */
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
