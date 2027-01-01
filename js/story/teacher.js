/* ===== v67 教師版：學生版是預設，教師版要輸入密碼 =====
   身分只記在這個分頁（sessionStorage），關掉分頁或按「離開教師版」就回到學生版。
   這裡只放加鹽雜湊，不放密碼；換密碼請執行 node tools/teacher-password.cjs，它會直接改好下面的 KEY。
   這是單機網頁，密碼用來擋誤按與好奇，懂開發者工具的人仍可繞過；真正的成績以老師手上的紀錄為準。 */
const Teacher=(()=>{
 const KEY=/*KEY*/{salt:"1c5f30249b3cd95651aa5460a2c93a04",rounds:600000,hash:"ab5f455bd9aac8c736a7b6f394742e037e36c3fd353c03b2c06870a5cc78e33b"}/*KEY*/;
 const ROLE="wangcheng-role",TRIAL_STORE="wangcheng-trial",WAIT_STORE="wangcheng-teacher-wait",LIMIT=5,WAIT=30000;
 let on=false,fails=0,lockedUntil=0;
 /* 錯誤次數記在這台裝置，重新整理不能跳過等待 */
 try{const o=JSON.parse(localStorage.getItem(WAIT_STORE)||"null");fails=Math.min(LIMIT,Math.max(0,+o?.fails||0));lockedUntil=Math.min(Date.now()+WAIT,+o?.until||0)}catch(e){}
 const remember=()=>{try{fails||lockedUntil>Date.now()?localStorage.setItem(WAIT_STORE,JSON.stringify({fails,until:lockedUntil})):localStorage.removeItem(WAIT_STORE)}catch(e){}};
 try{on=sessionStorage.getItem(ROLE)==="teacher"}catch(e){}
 const mark=()=>{if(typeof document!=="undefined"&&document.body)document.body.dataset.role=on?"teacher":"student"};
 const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,"0")).join("");
 const bytes=text=>Uint8Array.from(text.match(/../g)||[],h=>parseInt(h,16));
 /* 大小寫、空白、連字號都不計較，手機比較好打 */
 const clean=text=>String(text).toLowerCase().replace(/[^a-z0-9]/g,"");
 async function digest(text,key){
  const raw=await crypto.subtle.importKey("raw",new TextEncoder().encode(clean(text)),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:bytes(key.salt),iterations:key.rounds},raw,256));
 }
 function set(value){
  if(on===value)return;
  on=value;try{on?sessionStorage.setItem(ROLE,"teacher"):sessionStorage.removeItem(ROLE)}catch(e){}mark();
  if(typeof reconcileAbilities==="function")reconcileAbilities();
 }
 mark();
 return {KEY,
  is:()=>on,
  enter:()=>set(true),
  leave:()=>set(false),
  /* 只核對密碼：回傳空字串＝正確，否則是給人看的原因；要不要進教師版由畫面決定 */
  async check(text){
   const left=Math.ceil((lockedUntil-Date.now())/1000);
   if(left>0)return "輸入錯誤太多次，請等 "+left+" 秒再試。";
   if(!clean(text))return "請輸入密碼。";
   if(typeof crypto==="undefined"||!crypto.subtle)return "這個瀏覽器無法驗證密碼，請改用正式網址（https）開啟。";
   if(await digest(text,KEY)===KEY.hash){fails=0;remember();return ""}
   if(++fails>=LIMIT){fails=0;lockedUntil=Date.now()+WAIT;remember();return "輸入錯誤太多次，請等 "+WAIT/1000+" 秒再試。"}
   remember();return "密碼不對，再試一次。";
  },
  /* 測試模式存在這台裝置；沒設定過就用程式裡的預設 */
  savedTrial(){try{const v=localStorage.getItem(TRIAL_STORE);return v==="1"?true:v==="0"?false:null}catch(e){return null}},
  saveTrial(v){try{localStorage.setItem(TRIAL_STORE,v?"1":"0")}catch(e){}}
 };
})();

/* ===== 教師專區畫面：沒登入顯示密碼，登入後顯示工具（主選單與遊戲中的「選單」都能開） ===== */
let teacherReturnFocus=null,teacherTry=0;
function openTeacher(){
 const p=$("teacherPanel");if(!p||!p.classList.contains("hidden"))return;
 teacherReturnFocus=document.activeElement;p.classList.remove("hidden");$("teacherEnter").disabled=false;
 if(battleScene)pauseExplore();
 renderTeacher();
}
function closeTeacher(){
 const p=$("teacherPanel");if(!p||p.classList.contains("hidden"))return;
 if(typeof TeacherCloud!=="undefined")TeacherCloud.close();
 teacherTry++;$("teacherPw").value="";showTeacherPw(false);p.classList.add("hidden"); /* 關掉視窗＝取消還在進行的驗證 */
 teacherReturnFocus?.blur?.();teacherReturnFocus=null;document.activeElement?.blur?.();resumeExplore();
}
async function openTeacherCloud(){
 if(!Teacher.is())return;
 const button=$("btnTeacherCloud"),turn=teacherTry;
 button.disabled=true;
 try{
  await CloudEntry.teacher(button);
  if(Teacher.is()&&turn===teacherTry)TeacherCloud.open();
 }catch(e){
  if(turn===teacherTry)$("teacherStatus").textContent="這次打不開學生投入狀況，請確認網路再試。";
 }finally{button.disabled=false}
}
function renderTeacher(message=""){
 const on=Teacher.is();
 $("teacherLogin").classList.toggle("hidden",on);$("teacherZone").classList.toggle("hidden",!on);
 $("teacherStatus").textContent=message;
 const key=$("btnTeacher"),name=on?"教師專區":"教師版";key.title=name;key.setAttribute("aria-label",name);key.setAttribute("aria-pressed",String(on));$("teacherBadge").hidden=!on;
 if(on){
  $("teacherInfo").textContent=S.cls+" 班・已點亮 "+S.lit.length+"/5 房・戰鬥等級 "+S.hero.lv;
  renderGates();
  const trial=$("btnTrial");
  trial.textContent="測試模式："+(TRIAL.on?"開":"關");trial.setAttribute("aria-pressed",String(TRIAL.on));
  if(trial.nextElementSibling)trial.nextElementSibling.textContent="教師可以試穿裝備、試用變身和二段跳。能力的持有狀態照原進度。";
 }
 if(!$("teacherPanel").classList.contains("hidden"))$(on?"teacherClose":"teacherPw").focus({preventScroll:true});
}
/* 還沒輸入時按「顯示」不會有變化，改成提醒先輸入 */
function toggleTeacherPw(){
 const pw=$("teacherPw"),show=pw.type==="password";
 if(show&&!pw.value){$("teacherStatus").textContent="先輸入密碼，再按「顯示」就看得到內容。";pw.focus({preventScroll:true});return}
 $("teacherStatus").textContent="";showTeacherPw(show);
}
function showTeacherPw(show){
 $("teacherPw").type=show?"text":"password";$("teacherPwShow").textContent=show?"隱藏":"顯示";$("teacherPwShow").setAttribute("aria-pressed",String(show));
}
async function teacherLogin(event){
 event.preventDefault();
 const btn=$("teacherEnter"),turn=++teacherTry;
 btn.disabled=true;$("teacherStatus").textContent="確認中…";
 let why;try{why=await Teacher.check($("teacherPw").value)}catch(e){why="驗證時出錯，請再試一次。"}
 if(turn!==teacherTry)return;
 btn.disabled=false;
 if(!why){$("teacherPw").value="";Teacher.enter();dropRoomView();showTeacherPw(false);gatesChanged();refreshChar()}
 renderTeacher(why);
 if(why)$("teacherPw").select(); /* 打錯先留著，按「顯示」看得到錯在哪；直接重打會整個蓋掉 */
}
/* 換身分時收掉剛才開著的房間，「回房間」才不會露出另一種身分的畫面 */
function dropRoomView(){currentRoom=null;$("view-room").textContent=""}
function teacherLeave(){Teacher.leave();dropRoomView();save();refreshChar();closeTeacher();renderTeacher();gatesChanged();toolsTab("clues")} /* 試穿的裝備先脫下 */
/* 教師測試模式可試穿裝備、試變身及二段跳。 */
function setTrial(on){
 if(!Teacher.is())return;
 TRIAL.on=AIR_JUMP.trial=!!on;Teacher.saveTrial(TRIAL.on);
 reconcileAbilities();save();renderTeacher();
}
/* 學期末清掉這台裝置上的全部紀錄格與正在玩的這一局，按鍵與觸控鍵位置、音效開關留著 */
let deviceWiped=false;
function clearDevice(){
 if(!Teacher.is())return;
 const used=readSlots().filter(Boolean).length;
 if(!confirm("清除這台裝置上的全部紀錄？\n\n會刪掉 "+SLOT_COUNT+" 個紀錄格（目前有 "+used+" 個）、自動存檔和正在玩的這一局，回到第一次開啟的樣子。測試模式也會一起關掉。\n\n刪掉後無法復原；要留底請先讀取那一格，再按「匯出 CSV」。"))return;
 deviceWiped=true; /* 之後的 save() 不可以把舊紀錄寫回去 */
 for(const key of [OLD_STORE,OLD_STORE+"-broken",SLOT_STORE,SLOT_STORE+"-broken",AUTO_STORE,AUTO_STORE+"-broken",OLD_AUTO,"yuexia-student-v1","wangcheng-proof-seat"])localStorage.removeItem(key);
 for(const key of Object.keys(localStorage))if(/-broken-\d+$/.test(key))localStorage.removeItem(key); /* 第二份以後的備份 */
 for(const key of [LIVE_STORE,"wangcheng-ingame","wangcheng-booting","wangcheng-autoreload-at"])sessionStorage.removeItem(key);
 if(typeof CloudEntry!=="undefined")CloudEntry.forget(); /* 線上登入一起清掉，重開後才不會又抓回來 */
 Teacher.saveTrial(false);location.reload();
}
