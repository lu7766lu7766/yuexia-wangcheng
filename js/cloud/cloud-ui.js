"use strict";
/* 線上存檔的畫面（T-93）：登入說明、班級座號、選哪一份進度、紀錄格滿了、登出與刪除、狀態字樣。樣式在 css/cloud.css。
   管：畫面與玩家按了什麼。不管：網路與搬運（cloud/cloud.js）、該怎麼做（cloud/cloud-plan.js）。
   打守衛、打王、答題、看劇情時不跳出來：問題先排著，等結束。 */
const CloudUI=(()=>{
 const TEXT={out:"還沒登入",wait:"連線中…",ok:"已存到線上",new:"已登入・還沒有可以存的進度",offline:"沒有網路，先存在這台",
  quota:"今天的線上存檔額度用完，進度先存在這台",expired:"登入過期了，請再登入一次",denied:"線上存檔暫時不能用，進度先存在這台",
  load:"線上存檔這次連不上，進度先存在這台",error:"這次沒存到線上，進度先存在這台",big:"進度太大，沒辦法存到線上，只存在這台",
  held:"線上還有另一份進度，還沒選",foreign:"這台的進度是別的帳號的，不會傳上線","mine-no":"這一局沒有存到線上",broken:"線上那份讀不出來，先不動它"};
 let asking=null,home=false,queue=Promise.resolve();
 const panel=()=>$("cloudPanel"),body=()=>$("cloudBody"),shown=()=>!panel().classList.contains("hidden");

 /* ---- 什麼時候不打擾 ---- */
 function busy(){
  if(enteringExplore||midTask()||overlayOpen("cloudPanel"))return true;
  if(typeof StoryBeats!=="undefined"&&StoryBeats.cap)return true;
  const s=battleScene,q=s?.quest;
  return !!q&&!$("scr-game").classList.contains("hidden")&&(s.dead||q.busy||q.ambushOn||["intro","fight","won","scene"].includes(q.phase));
 }
 const calm=()=>new Promise(done=>{const look=()=>busy()?setTimeout(look,500):done();look()});

 function show(){
  if(!shown()){panel().classList.remove("hidden");if(battleScene)pauseExplore()}
  body().scrollTop=0;
  (body().querySelector("button.primary")||body().querySelector("button"))?.focus({preventScroll:true});
 }
 function hide(){if(!shown())return;if(typeof TeacherCloud!=="undefined")TeacherCloud.close();panel().classList.add("hidden");home=false;document.activeElement?.blur?.();resumeExplore()}
 function draw(view,html){body().dataset.view=view;body().innerHTML=html}
 const button=(act,text,kind="")=>`<button type="button" data-act="${act}"${kind?` class="${kind}"`:""}>${text}</button>`;
 const acts=list=>`<div class="cloud-acts">${list.join("")}</div>`;
 const words=(...lines)=>`<div class="cloud-text">${lines.filter(Boolean).map(t=>`<p>${t}</p>`).join("")}</div>`;

 /* 問一件事，回傳玩家按的那顆；按 Esc 回傳 later。一次只問一件 */
 function ask(view,html,{later=null,answer,setup}={}){
  return queue=queue.then(()=>home&&shown()?null:calm()).then( /* 玩家自己開著面板（遊戲已暫停）：馬上問，不用等打完 */
   ()=>new Promise(done=>{
   home=false;asking={later,answer,done};draw(view,html);setup?.();show();
  }));
 }
 function reply(value){const a=asking;if(!a)return;asking=null;hide();a.done(value)}
 function dismiss(){if(!shown())return;if(asking)reply(asking.later);else hide()}

 /* ---- 時間與進度的寫法 ---- */
 function ago(at){const m=Math.floor((Date.now()-at)/60000);return m<1?"剛剛":m<60?m+" 分鐘前":m<1440?Math.floor(m/60)+" 小時前":slotTime(at)}
 const played=sec=>sec<60?"不到 1 分鐘":sec<3600?Math.floor(sec/60)+" 分鐘":Math.floor(sec/3600)+" 小時 "+Math.floor(sec%3600/60)+" 分鐘";
 function statusText(){const s=Cloud.status(),at=Cloud.info()?.at;return s==="ok"&&at?TEXT.ok+"・"+ago(at):TEXT[s]||TEXT.out}
 function card(data,title,extra=""){
  const job=JOBS[data.job==="engineer"?"mechanic":data.job]||JOBS.builder;
  return `<section class="cloud-save"><h3>${title}</h3><p>${htmlText(job.name)}・Lv ${Number(data.lv)||1}・${data.boss?"已破關":(Number(data.lit)||0)+"/5 房"}</p>
   ${data.place?`<p>${htmlText(data.place)}</p>`:""}<p>玩了 ${played(Number(data.sec)||0)}${data.at?"・"+slotTime(data.at):""}</p>${extra}</section>`;
 }

 /* 紀錄格一行就好：職業、等級、進度、時間 */
 const brief=s=>[(JOBS[s.job==="engineer"?"mechanic":s.job]||JOBS.builder).name,"Lv "+s.lv,s.boss<=0?"已破關":s.lit+"/5 房",slotTime(s.at)].join("・");

 /* ---- 各種問題 ---- */
 const claim=data=>ask("claim",words("這是你的進度嗎？存到線上以後，換一台也能接著玩。")+card(data,"這台的進度")+
  acts([button("yes","是我的，存到線上","primary"),button("no","不是我的"),button("later","先不要")]),{answer:act=>act==="later"?null:act});
 /* mine＝兩局都是這個帳號的（不同局）；shared＝大家共用的裝置：這台的進度多半是別人的，合併要再確認一次 */
 async function choose(local,remote,{mine=false,shared=false}={}){
  const newer=local.at>remote.at?"local":"cloud",tag=k=>k===newer?`<i class="cloud-new">比較新</i>`:"";
  const lead=shared&&!mine?"cloud":mine?newer:"both",pick=(act,text)=>button(act,text,act===lead?"primary":"");
  const both=pick("both",mine?"兩局合在一起":"是我的，合在一起"),cloud=pick("cloud","只用線上那份"),here=pick("local","只用這台這份");
  const text=shared&&!mine?["這台是大家共用的，這台的進度可能是別人的。","用線上那份的話，這台原本的會放進紀錄格。"]
   :mine?["這台和線上是兩局不同的冒險，要用哪一局？","沒選的那一局會放進紀錄格，之後讀得回來。"]
   :["這台的進度也是你的嗎？合在一起，兩邊打到的東西、解開的機關都會留著。","只用一份的話，另一份會放進紀錄格。"];
  const answer=await ask("choose",words(...text)+
   `<div class="cloud-saves">${card(remote,"線上那份"+tag("cloud"))}${card(local,"這台這份"+tag("local"))}</div>`+
   acts([...(lead==="both"?[both,cloud,here]:lead==="local"?[here,cloud,both]:[cloud,here,both]),button("later","先不選")]),{answer:act=>act==="later"?null:act});
  if(!shared||mine||answer!=="both"&&answer!=="local")return answer;
  const sure=await ask("sure",words("這台的進度真的是你的嗎？",answer==="both"?"合在一起以後，這台的進度會存進你的帳號。":"這台的進度會換掉你線上的那份。")+card(local,"這台的進度")+
   acts([button("back","不是，回去重選","primary"),button("yes","是我的")]),{later:"back",answer:act=>act});
  return sure==="yes"?answer:choose(local,remote,{mine,shared});
 }
 const foreign=hasCloud=>ask("foreign",words("這台的進度是另一個帳號的，不會傳到你的線上存檔。",hasCloud?"換進度之前，原本那份會放進紀錄格。":"開新的一局之前，原本那份會放進紀錄格。")+
  acts([hasCloud?button("cloud","接上我線上的進度","primary"):"",button("new","開新的一局",hasCloud?"":"primary"),button("later","先照現在這樣玩")]),{answer:act=>act==="later"?null:act});
 const pickSlot=list=>ask("slots",words("紀錄格滿了。要蓋掉哪一格，用來放沒選的那份？")+
  acts([...list.map((s,i)=>button("slot"+i,`第 ${i+1} 格：${s?htmlText(brief(s)):"空的"}`)),button("later","取消，先不換")]),
  {answer:act=>act==="later"?null:Number(act.slice(4))});
 const unsent=reason=>ask("unsent",words(htmlText(reason)+"，還有進度沒傳上去。","現在登出的話，沒傳上去的進度會放進這台的紀錄格。")+
  acts([button("stay","先不登出","primary"),button("go","還是登出","danger")]),{later:false,answer:act=>act==="go"});
 function profile({cls,seat}){
  return ask("profile",words("填班級和座號，老師才知道是誰。之後可以改。")+
   `<form class="cloud-form" novalidate><label>班級<input id="cloudCls" maxlength="6" autocomplete="off" autocapitalize="off" value="${htmlText(cls||"")}"></label>
    <label>座號<input id="cloudSeat" maxlength="2" inputmode="numeric" autocomplete="off" value="${htmlText(seat||"")}"></label><p id="cloudFormNote" role="alert"></p></form>`+
   acts([button("ok","存起來","primary"),button("later","之後再填")]),{answer:act=>{
    if(act==="later")return null;
    const p=CloudPlan.profile($("cloudCls").value,$("cloudSeat").value);
    if(!p){$("cloudFormNote").textContent="班級填英文或數字，座號填 1 到 99。";return undefined}
    return p}});
 }
 const notice=text=>ask("notice",words(htmlText(text))+acts([button("ok","知道了","primary")]),{later:true,answer:()=>true});

 /* ---- 主畫面：登入前的說明，或登入後的狀態 ---- */
 function renderHome(){
  const info=Cloud.info(),state=Cloud.status(),ticked=!!$("cloudShared")?.checked;
  if(!info||state==="expired"){
   draw("login",words(state==="out"?"":`<b class="cloud-status">${statusText()}</b>`,"登入以後，換一台手機或電腦也能接著玩。",
     "會記下你的 Google 信箱、名字、班級、座號、進度和遊玩狀況。遊玩狀況只有老師看得到。隨時可以登出或刪掉。")+
    `<div class="cloud-acts"><label class="cloud-check"><input type="checkbox" id="cloudShared"${ticked?" checked":""}>這台是大家共用的</label>
     ${button("login","用 Google 登入","primary")}${info?button("logout","登出"):""}${button("close","關閉")}</div>`);
   return;
  }
  const again={held:"選要用哪一份",foreign:"看看怎麼辦","mine-no":"把這一局存到線上"}[state]||"現在存到線上";
  if(info.signedIn&&info.role==="teacher"&&typeof Teacher!=="undefined"&&Teacher.is()){
   const trialOn=Teacher.trial();
   draw("teacher",`<div class="cloud-teacher-info">${words(`<b class="cloud-status">${statusText()}</b>`,info.email?"老師帳號："+htmlText(info.email):"")}
    <section class="gate-box"><p><a href="https://docs.google.com/spreadsheets/d/${GATE_SHEET}/edit" target="_blank" rel="noopener">到試算表打勾</a>決定哪一班開放哪一關，學生不用重開遊戲。<span id="gateInfo"></span></p>
     <button type="button" id="btnGates" data-act="gates">更新關卡開關</button>
     <ul id="gateList"></ul></section>
    <p id="teacherStatus" role="status" aria-live="polite"></p>${button("erase","刪掉線上資料")}</div>
    <div class="cloud-acts">
     ${["ok","new","wait"].includes(state)?"":button("sync",again,"primary")}
     <button type="button" id="btnTeacherCloud" data-lazy="css/teacher-cloud.css js/cloud/teacher-cloud-plan.js js/cloud/teacher-cloud.js" data-act="teacher-cloud">學生投入狀況</button>
     <button type="button" id="btnTrial" aria-pressed="${trialOn}" data-act="trial">測試模式：${trialOn?"開":"關"}</button>
     <p class="cloud-note">打開後裝備、變身、二段跳、等級全可試，也能進關著的關卡、換職業。登出就關掉。</p>
     <button type="button" id="btnClearDevice" class="danger" data-act="clear-device">清除本機紀錄</button>
     ${button("logout","登出")}${button("close","關閉","primary")}
    </div>`);
   if(typeof renderGates==="function")renderGates();
   return;
  }
  draw("home",words(`<b class="cloud-status">${statusText()}</b>`,info.email?"登入中："+htmlText(info.email):"",
    info.cls?htmlText(info.cls)+" 班・"+Number(info.seat)+" 號":"還沒填班級座號")+
   acts(info.signedIn?[button("sync",again,"primary"),button("profile","改班級座號"),button("logout","登出"),button("erase","刪掉線上資料"),button("close","關閉")]
    :[button("logout","登出"),button("close","關閉","primary")]));
 }
 function open(){if(asking){show();return}home=true;renderHome();show()}

 async function signOut(){
  const info=Cloud.info();
  const shared=!!info?.shared;
  const how=await ask("logout",words(shared?"登出後，這台的這一局會清掉，線上的那份還在。":"登出後，這台的這一局要清掉，還是留著？線上的那份都還在。")+
   acts(shared?[button("clear","登出","primary"),button("later","取消")]:[button("clear","登出，這台的進度清掉","primary"),button("keep","登出，進度留在這台"),button("later","取消")]),{answer:act=>act==="later"?null:act});
  if(how&&await Cloud.logout(how==="keep"))await notice("已經登出。");
 }
 async function erase(){
  const yes=await ask("erase",words("刪掉以後，線上的進度和遊玩紀錄都沒了，沒辦法復原。","這台的進度會留著。")+
   acts([button("yes","確定刪掉","danger"),button("later","取消","primary")]),{later:false,answer:act=>act==="yes"});
  if(!yes)return;
  await notice(await Cloud.erase()?"線上的資料刪掉了，也登出了。":"這次沒刪成，請在有網路時再試一次。");
 }
 async function openTeacherCloud(){
  if(!Teacher.is())return;
  const button=$("btnTeacherCloud");if(!button)return;
  button.disabled=true;
  try{
   await CloudEntry.teacher(button);
   if(Teacher.is()&&shown())TeacherCloud.open();
  }catch(e){
   const st=$("teacherStatus");if(st)st.textContent="這次打不開學生投入狀況，請確認網路再試。";
  }finally{if(button.isConnected)button.disabled=false}
 }
 const HOME={close:hide,login:()=>{for(const b of body().querySelectorAll("button"))b.disabled=true;Cloud.login($("cloudShared").checked).catch(()=>notice("這個瀏覽器現在沒辦法登入。"))},
  sync:()=>Cloud.syncNow(),profile:()=>Cloud.editProfile(),logout:signOut,erase,
  "teacher-cloud":openTeacherCloud,
  trial:()=>{if(!Teacher.is())return;Teacher.setTrial(!Teacher.trial());renderHome()},
  gates:()=>{if(typeof reloadGates==="function")reloadGates()},
  "clear-device":()=>{if(typeof clearDevice==="function")clearDevice()}};

 /* 要玩家處理、或這次沒存上去的狀態 */
 const trouble=()=>!["out","wait","ok","new"].includes(Cloud.status());
 function refresh(){
  CloudEntry.mark();
  if(home&&shown()&&!body().querySelector("button:disabled"))renderHome();
 }

 panel().addEventListener("click",e=>{
  if(e.target===panel()){if(!asking)hide();return} /* 問題要按按鈕回答，點旁邊不算 */
  const act=e.target.closest?.("button[data-act]")?.dataset.act;if(!act)return;
  if(!asking){HOME[act]?.();return}
  const value=asking.answer?asking.answer(act):act;
  if(value!==undefined)reply(value);
 });
 panel().addEventListener("submit",e=>{e.preventDefault();body().querySelector('[data-act="ok"]')?.click()});

 return {calm,busy,open,dismiss,refresh,trouble,statusText,claim,choose,foreign,pickSlot,unsent,profile,notice};
})();
