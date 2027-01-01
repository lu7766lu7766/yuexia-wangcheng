"use strict";
/* 教師專區的學生投入狀況。管：畫面、查詢結果的記憶體快取、下載與本機封存日期。
   不管：資料庫權限、登入流程、統計與匯出格式。 */
const TeacherCloud=(()=>{
 const Plan=TeacherCloudPlan,ARCHIVE="wangcheng-teacher-archive";
 const columns=[
  ["seat","座號"],["name","名字"],["sec","遊戲時數"],["week","最近 7 天時數"],["at","最後遊玩"],["lv","等級"],
  ["progress","進度"],["seen","地圖探索"],["kills","擊倒"],["downs","倒下"],["loot","寶物"],["cards","知識卡"],["ratio","答對率"]
 ];
 const messages={offline:"這次連不上，請確認網路再試。",quota:"今天的讀取額度用完了，請明天再試。",
  auth:"登入過期了，請重新登入。",denied:"這個帳號看不到學生資料",storage:"這台的空間不足，沒辦法登入。",
  other:"這次讀不到學生資料，請稍後再試。"};
 const panel=()=>$("teacherPanel"),card=()=>$("teacherCloudCard"),body=()=>$("teacherCloudBody");
 let cache=null,owner="",inFlight=null,issue="",view=0;
 let cls="",sort="seat",dir=1,archived=false,display=[],archiveDownloads=null;
 const savedDate=()=>{
  try{const day=localStorage.getItem(ARCHIVE);return Plan.validDay(day)?day:""}catch(e){return ""}
 };
 const btn=(act,label,type="")=>`<button type="button" data-cloud-act="${act}"${type?` class="${type}"`:""}>${label}</button>`;
 const message=(text,actions="")=>`<div class="tc-message"><p role="status">${text}</p>${actions}</div>`;
 const missing="—";
 const number=value=>value??missing;
 function hours(sec){
  if(sec==null)return missing;
  if(sec===0)return "0 分";
  if(sec<60)return "不到 1 分";
  const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);
  return (h?h+" 小時 ":"")+m+" 分";
 }

 function mount(){
  if(card())return;
  panel().insertAdjacentHTML("beforeend",`<div class="help-card menu-card teacher-cloud-card hidden" id="teacherCloudCard">
   <header><h2 id="teacherCloudTitle">學生投入狀況</h2>${btn("back","返回教師專區")}</header>
   <div id="teacherCloudBody"></div>
  </div>`);
  card().addEventListener("click",action);
  card().addEventListener("change",e=>{
   if(e.target.id==="tcClass"){cls=e.target.value;renderTable()}
   if(e.target.id==="tcArchived"){archived=e.target.checked;renderTable()}
  });
 }
 function open(){
  mount();
  panel().querySelector(".teacher-card").classList.add("hidden");
  card().classList.remove("hidden");panel().setAttribute("aria-labelledby","teacherCloudTitle");
  card().querySelector('[data-cloud-act="back"]').focus({preventScroll:true});
  issue=""; /* 上次沒讀成的（例如剛在主控台設好老師）：重新打開就再試 */
  draw(message("連線中…"));load(false);
 }
 function close(){
  view++;
  if(!card())return;
  card().classList.add("hidden");body().replaceChildren();display=[];archiveDownloads=null;
  panel().querySelector(".teacher-card").classList.remove("hidden");
  panel().setAttribute("aria-labelledby","teacherTitle");
 }
 function draw(html){body().innerHTML=html;body().scrollTop=0}
 function signIn(text="請用老師的 Google 帳號登入。"){
  draw(message(text,`<label class="tc-choice"><input type="checkbox" id="tcShared">這台是大家共用的</label>`+
   btn("login","用 Google 登入","primary")));
 }
 function error(kind){
  if(kind==="auth"){signIn(messages.auth);return}
  if(kind==="denied"){draw(message(messages.denied));return}
  draw(message(messages[kind]||messages.other,btn("retry","重新整理","primary")));
 }
 function resetData(){
  cache=null;owner="";issue="";inFlight=null;display=[];archiveDownloads=null;cls="";sort="seat";dir=1;archived=false;
 }
 addEventListener("cloud-session",()=>{
  if(!owner||Cloud.info()?.signedIn&&Cloud.info()?.uid===owner)return;
  resetData();view++;
  if(card()&&!card().classList.contains("hidden"))signIn(messages.auth);
 });

 async function load(force){
  const turn=++view;
  draw(message("連線中…"));
  try{
   await CloudEntry.load();
   const uid=await Cloud.teacherSession();
   if(turn!==view)return;
   if(!uid){signIn(Cloud.status()==="expired"?messages.auth:undefined);return}
   if(uid!==owner){resetData();owner=uid}
   if(force||!cache&&!issue){
    if(!inFlight){
     const request=Cloud.readStudents().then(entries=>{
      if(inFlight===request){cache=Plan.normalize(entries);issue=""}
     }).catch(e=>{
      if(inFlight===request){cache=null;issue=CloudPlan.errorKind(e)}
     }).finally(()=>{if(inFlight===request)inFlight=null});
     inFlight=request;
    }
    await inFlight;
   }
   if(turn!==view)return;
   if(issue){error(issue);return}
   renderTable();
  }catch(e){if(turn===view)error(typeof CloudPlan==="undefined"?"offline":CloudPlan.errorKind(e))}
 }

 function progress(s){
  if(s.lit===undefined&&s.guards===undefined&&s.boss===undefined)return missing;
  const cleared=s.boss===true?"已破關":s.boss===false?"未破關":missing;
  return `${number(s.lit)} 房 ／ ${number(s.guards)} 守衛 ／ ${cleared}`;
 }
 function row(r,i){
  const s=r.stats,ratio=Plan.ratio(s);
  const name=btn("student",htmlText(r.name||"查看"),"tc-name");
  const values=[hours(s.sec),hours(r.week),r.at===null?missing:slotTime(r.at),number(s.lv),progress(s),
   s.seen==null?missing:s.seen+" 房",number(s.kills),number(s.downs),number(s.loot),number(s.cards),
   ratio===null?missing:Math.round(ratio*100)+"%"];
  return `<tr><td class="tc-pin-seat">${number(r.seat)}</td><td class="tc-pin-name" data-row="${i}">${name}
   ${r.duplicate?`<span class="tc-duplicate">同座號</span>`:""}${!cls&&r.cls?`<small>${htmlText(r.cls)} 班</small>`:""}</td>
   ${values.map(v=>`<td>${htmlText(v)}</td>`).join("")}</tr>`;
 }
 function table(){
  const head=columns.map(([key,label],i)=>`<th scope="col"${i<2?` class="tc-pin-${key}"`:""}${key===sort?` aria-sort="${dir>0?"ascending":"descending"}"`:""}>
   ${btn("sort",label+(key===sort?(dir>0?" ↑":" ↓"):""))}</th>`).join("");
  return `<div class="tc-scroll" tabindex="0" role="region" aria-label="學生資料表"><table>
   <colgroup>${columns.map(([key])=>`<col class="tc-col-${key}">`).join("")}</colgroup>
   <thead><tr>${head}</tr></thead><tbody>${display.map(row).join("")}</tbody></table></div>`;
 }
 function renderTable(focus){
  const archive=savedDate(),options=Plan.classes(cache);
  if(cls&&!options.includes(cls))cls="";
  display=Plan.sorted(Plan.rowsFor(cache,{cls,archive,archived}),sort,dir);
  const stats=Plan.summary(display),previous=body().querySelector(".tc-scroll");
  const left=previous?.scrollLeft||0,top=previous?.scrollTop||0;
  draw(`<div class="tc-tools">
   <label>班級 <select id="tcClass" tabindex="0"><option value="">全部班級</option>${options.map(x=>`<option${x===cls?" selected":""}>${htmlText(x)}</option>`).join("")}</select></label>
   ${btn("refresh","重新整理")}${btn("csv-class","匯出這班 CSV")}${btn("csv-all","匯出全部 CSV")}${btn("archive","學期封存")}
  </div>
  <dl class="tc-summary"><div><dt>人數</dt><dd>${stats.people} 人</dd></div>
   <div><dt>平均時數</dt><dd>${hours(stats.average)}</dd></div>
   <div><dt>7 天內有玩</dt><dd>${stats.active} 人</dd></div></dl>
  ${archive?`<div class="tc-period"><span>已封存至 ${htmlText(archive)}</span><label class="tc-choice"><input type="checkbox" id="tcArchived"${archived?" checked":""}>看封存前的</label></div>`:""}
  ${display.length?table():`<p class="tc-empty">這段期間沒有學生資料。</p>`}`);
  body().querySelector('[data-cloud-act="csv-class"]').disabled=!cls;
  const scroll=body().querySelector(".tc-scroll");
  if(scroll&&focus){scroll.scrollLeft=left;scroll.scrollTop=top;scroll.querySelectorAll("th button")[focus-1]?.focus({preventScroll:true})}
 }
 function details(r,index){
  if(!r)return;
  const days=Object.entries(r.days).reverse(),peak=Math.max(1,...days.map(([,sec])=>sec));
  draw(`<div class="tc-tools">${btn("table","返回表格")}</div>
   <section class="tc-details"><h3>${htmlText(r.name||missing)} <small>${htmlText(r.cls)} ${r.seat??missing} 號</small></h3>
    <p class="tc-email">信箱 ${htmlText(r.email||missing)}</p><h4>每日時數</h4>
    ${days.length?`<ol class="tc-bars">${days.map(([day,sec])=>`<li><time datetime="${htmlText(day)}">${htmlText(day)}</time>
    <span class="tc-bar" aria-hidden="true"><span style="width:${100*sec/peak}%"></span></span><span>${hours(sec)}</span></li>`).join("")}</ol>`:"<p>還沒有每日紀錄。</p>"}</section>`);
  const back=body().querySelector('[data-cloud-act="table"]');
  back.dataset.row=index;back.focus({preventScroll:true});
 }
 function download(content,format,archive=false){
  const type=format==="csv"?"text/csv;charset=utf-8":"application/json;charset=utf-8";
  const link=document.createElement("a"),url=URL.createObjectURL(new Blob([content],{type}));
  link.href=url;link.download=(archive?"學期封存-":"學生投入-")+Plan.dayKey(Date.now())+"."+format;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function exportRows(oneClass){
  const rows=Plan.rowsFor(cache,{cls:oneClass?cls:"",archive:savedDate(),archived});
  download(Plan.csv(Plan.sorted(rows,sort,dir)),"csv");
 }
 function startArchive(){
  archiveDownloads={day:Plan.dayKey(Date.now()),csv:false,json:false};
  draw(message("先下載全部學生的 CSV 和 JSON，再完成封存。這台之後會顯示封存日後有玩的人，雲端資料會保留。",
   btn("archive-csv","下載全部 CSV")+btn("archive-json","下載全部 JSON")+
   '<p id="tcArchiveStatus" role="status"></p>'+btn("archive-done","完成封存","primary")+btn("table","返回表格")));
  body().querySelector('[data-cloud-act="archive-done"]').disabled=true;
  body().querySelector('[data-cloud-act="archive-csv"]').focus({preventScroll:true});
 }
 function archiveFile(format){
  if(format==="csv")download(Plan.csv(Plan.sorted(Plan.rowsFor(cache))),format,true);
  else download(JSON.stringify({archiveDate:archiveDownloads.day,players:cache},null,2),format,true);
  archiveDownloads[format]=true;
  $("tcArchiveStatus").textContent="已送出下載："+["csv","json"].filter(f=>archiveDownloads[f]).map(f=>f.toUpperCase()).join("、");
  body().querySelector('[data-cloud-act="archive-done"]').disabled=!(archiveDownloads.csv&&archiveDownloads.json);
 }
 function finishArchive(){
  if(!archiveDownloads?.csv||!archiveDownloads.json)return;
  try{localStorage.setItem(ARCHIVE,archiveDownloads.day)}
  catch(e){$("tcArchiveStatus").textContent="這台存不下封存日；下載的資料已送出。";return}
  archiveDownloads=null;archived=false;renderTable();
 }
 async function login(){
  if(navigator.onLine===false){error("offline");return}
  const shared=$("tcShared").checked;
  draw(message("要前往 Google 登入…"));
  try{await Cloud.login(shared,{teacher:true})}
  catch(e){if(!card().classList.contains("hidden"))signIn(messages[e?.code]||"這次沒辦法登入，請再試一次。")}
 }
 function action(event){
  const el=event.target.closest("button[data-cloud-act]");
  if(!el)return;
  const key=el.dataset.cloudAct;
  if(key==="back"){close();$("btnTeacherCloud").focus({preventScroll:true});return}
  if(key==="login"){login();return}
  if(key==="retry"||key==="refresh"){load(true);return}
  if(!cache)return;
  if(key==="sort"){
   const index=el.closest("th").cellIndex,next=columns[index][0];
   dir=sort===next?-dir:1;sort=next;renderTable(index+1);
  }
  if(key==="student"){const index=Number(el.closest("td").dataset.row);details(display[index],index)}
  if(key==="table"){
   const index=el.dataset.row;archiveDownloads=null;renderTable();
   const focus=index===undefined?body().querySelector('[data-cloud-act="archive"]'):body().querySelector(`[data-row="${Number(index)}"] button`);
   focus?.focus({preventScroll:true});
  }
  if(key==="csv-class"||key==="csv-all")exportRows(key==="csv-class");
  if(key==="archive")startArchive();
  if(key==="archive-csv"||key==="archive-json")archiveFile(key.slice(8));
  if(key==="archive-done")finishArchive();
 }
 return {open,close};
})();
