"use strict";
/* v71 關卡開關：老師在試算表的「關卡開關」分頁打勾，每一列一個班、每一欄一關；遊戲只讀不寫，也不送出任何學生資料。
   讀不到有效資料時沿用上次有效的表；若只有能辨識班級的個別列有問題，其他列即時套用。
   沒有上次的內容就暫時開放，原因寫在教師專區。 */
const GATE_SHEET="13NWYtA8Q-Bs7eO6dGXVsHPcdPT3KjgS0V62-oA36uo4",GATE_TAB="關卡開關",GATE_STORE="wangcheng-gates";
const GATE_COLUMNS={"城門":"pro-01","信使大廳":"pro-02","地圖室":"pro-03","分揀室":"pro-04","回信室":"pro-05","Boss":"boss"};
/* v90 第 1 章的欄：老師還沒加這一欄時不算錯，整張表照讀（開不開放由 Castle.stageStatus 決定） */
const GATE_OPTIONAL={"疊石庭":"ch1-stack","懸門畫廊":"ch1-frames","石巨人之廳":"ch1-giant","無名骸骨":"ch1-boss"};
/* 老師可能寫「112」「１１２」「112 班」，都當成同一班 */
const gateClass=v=>String(v??"").normalize("NFKC").replace(/\s+/g,"").replace(/班$/,"");
const Gates={
 data:null,partial:null,failed:false,error:"",note:null, /* data 只保留最近一份完整有效的表 */
 busy:null,last:0,entered:new Set(),
 url(){return "https://docs.google.com/spreadsheets/d/"+GATE_SHEET+"/gviz/tq?tqx=out:csv&headers=1&sheet="+encodeURIComponent(GATE_TAB)},
 /* 找不到分頁時試算表會回傳第一個分頁，所以一定要核對欄名。 */
 parse(text){
  let parsed;try{parsed=parseCSV(text.replace(/^\ufeff/,""),true)}catch(e){return {error:"的 CSV 格式不完整"}}
  const [head=[],...rows]=parsed,tidy=s=>s.normalize("NFKC").trim().toLowerCase(),name=head.map(tidy);
  const want=["班級",...Object.keys(GATE_COLUMNS)],count=k=>name.filter(n=>n===tidy(k)).length;
  const missing=want.filter(k=>!count(k)),twice=[...new Set(name.filter(k=>k&&count(k)>1))].map(k=>[...want,...Object.keys(GATE_OPTIONAL)].find(n=>tidy(n)===k)||k);
  if(missing.length||twice.length){const list=a=>"「"+a.join("」「")+"」";
   return {error:[missing.length?"少了"+list(missing)+"欄":"",twice.length?list(twice)+"欄重複了":""].filter(Boolean).join("，")}}
  const at=name.indexOf("班級"),columns=Object.entries({...GATE_COLUMNS,...GATE_OPTIONAL}).map(([k,id])=>[name.indexOf(tidy(k)),id]).filter(([i])=>i>=0);
  const classes=Object.create(null),seen=new Set(),incomplete=[];
  const open=/^(true|1|v|✓|✔|是|開)$/i,shut=/^(false|0|否|關)?$/i;
  for(const row of rows){
   const cls=gateClass(row[at]);
   if(!cls){ /* 試算表預留的空列：勾選框沒勾也會傳回 FALSE */
    if(columns.some(([i])=>open.test((row[i]||"").trim())))return {error:"有一列勾了關卡卻沒填班級"};
    continue;
   }
   if(seen.has(cls))return {error:"的「"+cls+"」班重複了"};
   seen.add(cls);
   if(row.length!==name.length||columns.some(([i])=>{const v=row[i].trim();return !open.test(v)&&!shut.test(v)})){
    incomplete.push(cls);continue;
   }
   classes[cls]=columns.filter(([i])=>open.test(row[i].trim())).map(([,id])=>id);
  }
  const error=incomplete.length?"的「"+incomplete.join("」「")+"」班資料不完整":"";
  if(!Object.keys(classes).length)return {error:error||"沒有班級資料"};
  const columnsPresent=head.map(s=>s.normalize("NFKC").trim()).filter(Boolean);
  return {data:{at:Date.now(),classes,columns:columnsPresent},error,incomplete}},
 restore(){try{const d=JSON.parse(localStorage.getItem(GATE_STORE)||"null");if(isRecord(d)&&isRecord(d.classes)&&Object.keys(d.classes).length&&Object.values(d.classes).every(Array.isArray))this.data=d}catch(e){}},
 refresh(wait=60000){
  if(this.busy)return this.busy;
  if(Date.now()-this.last<wait)return Promise.resolve();
  this.last=Date.now();
  return this.busy=(async()=>{
   let timer=0;
   try{
    const stop=new AbortController();timer=setTimeout(()=>stop.abort(),8000);
    const res=await fetch(this.url(),{cache:"no-store",credentials:"omit",signal:stop.signal});
    if(!res.ok||!/csv/.test(res.headers.get("content-type")||""))throw Error("讀不到關卡開關");
    const read=this.parse(await res.text());this.failed=false;this.error=read.error||"";this.partial=null;
    if(read.data&&this.error){
     for(const cls of read.incomplete){const old=this.data?.classes;read.data.classes[cls]=Object.hasOwn(old||{},cls)?old[cls]:null}
     this.partial=read.data;
    }else if(read.data){
     this.data=read.data;
     try{localStorage.setItem(GATE_STORE,JSON.stringify(this.data))}catch(e){}
    }
   }catch(e){this.failed=true;this.error="";this.partial=null}
   finally{clearTimeout(timer);this.busy=null}
   gatesChanged();
  })()},
 /* 關著就回傳原因，開著回傳空字串。老師、已經點亮的、這次已經進去的都不擋 */
 closed(id){
  const d=this.partial||this.data;
  if(!d||Teacher.is()||(id==="boss"?S.boss<=0:S.lit.includes(id))||this.entered.has(S.cls+"/"+id))return "";
  const cls=gateClass(S.cls)||S.cls;
  if(!Object.hasOwn(d.classes,cls))return "老師還沒開放給「"+cls+"」班，班級選對了嗎？";
  const open=d.classes[cls];return !open||open.includes(id)?"":"老師還沒開放這一關";},
 enter(id){this.entered.add(S.cls+"/"+id)}
};
/* 開關或身分改變後，門牌、地圖、提示一起更新；剛開放的關不留著「還沒開放」的舊提示 */
function gatesChanged(){
 battleScene?.syncDoors?.();battleScene?.quest?.syncFogWalls?.();battleScene?.quest?.syncGates?.();renderMap();renderGates();
 if(Gates.note&&roomUnlock(Gates.note.id).open){for(const id of ["tutorialMsg","courseMsg"])if($(id).textContent===Gates.note.text)$(id).textContent="";Gates.note=null}
}
/* 教師專區：看得到每一班現在開了哪幾關；要改就到試算表打勾 */
function renderGates(){
 const box=$("gateInfo");if(!box||!Teacher.is())return;
 const d=Gates.partial||Gates.data,has=n=>!GATE_OPTIONAL[n]||!!d?.columns?.includes(n),trial=typeof TRIAL!=="undefined"&&TRIAL.on;
 const names=Object.entries({...GATE_COLUMNS,...GATE_OPTIONAL}).filter(([n])=>has(n)),unbuilt=Object.keys(GATE_OPTIONAL).filter(n=>!has(n));
 $("gateList").innerHTML=!d?"":Object.entries(d.classes).map(([cls,open])=>`<li><b>${htmlText(cls)} 班</b>${names.map(([n,id])=>`<span class="${!open||open.includes(id)?"is-open":""}">${n}</span>`).join("")}</li>`).join("");
 const wrong=Gates.error?"「"+GATE_TAB+"」分頁"+Gates.error+"。":Gates.failed?"現在連不上試算表。":"";
 box.classList.toggle("is-error",!!wrong);
 box.textContent=wrong?wrong+(Gates.partial?"有問題的班級沿用上次，沒有紀錄就先全開；其他班級已更新。":d?"沿用上次讀到的內容。":"先全部開放。"):d?"":"試算表的「"+GATE_TAB+"」分頁還沒填班級，目前每一關都開放。";
 if(d)box.textContent+="亮起來的是已開放，"+slotTime(d.at)+" 讀取。"+(unbuilt.length?"第 1 章的欄"+(unbuilt.length<4?"缺 "+unbuilt.length+" 欄":"還沒建")+(trial?"（測試期間算開放）。":"（算沒開放）。"):"");
}
async function reloadGates(){const b=$("btnGates");b.disabled=true;$("gateInfo").textContent="讀取中…";await Gates.refresh(0);b.disabled=false;renderGates()}
addEventListener("load",()=>{Gates.restore();gatesChanged();Gates.refresh();
 setInterval(()=>{if(!document.hidden)Gates.refresh()},180000)});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)Gates.refresh()});
