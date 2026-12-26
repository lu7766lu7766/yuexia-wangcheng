"use strict";
/* v71 關卡開關：老師在試算表的「關卡開關」分頁打勾，每一列一個班、每一欄一關；遊戲只讀不寫，也不送出任何學生資料。
   還沒有這個分頁＝全部開放。讀不到（斷網、學校擋住）或欄名填壞了就沿用這台裝置上次讀到的內容，
   沒有上次的內容就暫時全部開放，原因寫在教師專區。 */
const GATE_SHEET="13NWYtA8Q-Bs7eO6dGXVsHPcdPT3KjgS0V62-oA36uo4",GATE_TAB="關卡開關",GATE_STORE="wangcheng-gates";
const GATE_COLUMNS={"城門":"pro-01","信使大廳":"pro-02","地圖室":"pro-03","分揀室":"pro-04","回信室":"pro-05","Boss":"boss"};
/* 老師可能寫「112」「１１２」「112 班」，都當成同一班 */
const gateClass=v=>String(v??"").normalize("NFKC").replace(/\s+/g,"").replace(/班$/,"");
const Gates={
 data:null,failed:false,error:"",note:null, /* note＝最近一次「進不去」的提示，開放後要收掉 */
 busy:null,last:0,entered:new Set(),
 url(){return "https://docs.google.com/spreadsheets/d/"+GATE_SHEET+"/gviz/tq?tqx=out:csv&headers=1&sheet="+encodeURIComponent(GATE_TAB)},
 /* 找不到分頁時試算表會回傳第一個分頁，所以一定要核對欄名。
    回傳 {data}（null＝還沒開始用）或 {error}（看得出是這個分頁，但欄名缺了或重複了） */
 parse(text){
  const [head=[],...rows]=parseCSV(text),tidy=s=>s.normalize("NFKC").trim().toLowerCase(),name=head.map(tidy);
  const want=["班級",...Object.keys(GATE_COLUMNS)],count=k=>name.filter(n=>n===tidy(k)).length;
  if(!want.some(count))return {data:null};
  const missing=want.filter(k=>!count(k)),twice=want.filter(k=>count(k)>1);
  if(missing.length||twice.length){const list=a=>"「"+a.join("」「")+"」";
   return {error:[missing.length?"少了"+list(missing)+"欄":"",twice.length?list(twice)+"欄重複了":""].filter(Boolean).join("，")}}
  const at=name.indexOf("班級"),columns=Object.entries(GATE_COLUMNS).map(([k,id])=>[name.indexOf(tidy(k)),id]),classes={};
  for(const row of rows){
   const cls=gateClass(row[at]);if(!cls)continue;
   classes[cls]=columns.filter(([i])=>/^(true|1|v|✓|✔|是|開)$/i.test((row[i]||"").trim())).map(([,id])=>id);
  }
  return {data:Object.keys(classes).length?{at:Date.now(),classes}:null}}, /* 還沒填任何班級＝還沒開始用 */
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
    const read=this.parse(await res.text());this.failed=false;this.error=read.error||"";
    if(!this.error){ /* 填壞了就不動上次讀到的內容 */
     this.data=read.data;
     try{this.data?localStorage.setItem(GATE_STORE,JSON.stringify(this.data)):localStorage.removeItem(GATE_STORE)}catch(e){}
    }
   }catch(e){this.failed=true;this.error=""}
   finally{clearTimeout(timer);this.busy=null}
   gatesChanged();
  })()},
 /* 關著就回傳原因，開著回傳空字串。老師、已經點亮的、這次已經進去的都不擋 */
 closed(id){
  if(!this.data||Teacher.is()||(id==="boss"?S.boss<=0:S.lit.includes(id))||this.entered.has(S.cls+"/"+id))return "";
  const cls=gateClass(S.cls)||S.cls,open=Object.hasOwn(this.data.classes,cls)?this.data.classes[cls]:null;
  if(!open)return "老師還沒開放給「"+cls+"」班，班級選對了嗎？";
  return open.includes(id)?"":"老師還沒開放這一關";},
 enter(id){this.entered.add(S.cls+"/"+id)}
};
/* 開關或身分改變後，門牌、地圖、提示一起更新；剛開放的關不留著「還沒開放」的舊提示 */
function gatesChanged(){
 battleScene?.syncDoors?.();renderMap();renderGates();
 if(Gates.note&&roomUnlock(Gates.note.id).open){for(const id of ["tutorialMsg","courseMsg"])if($(id).textContent===Gates.note.text)$(id).textContent="";Gates.note=null}
}
/* 教師專區：看得到每一班現在開了哪幾關；要改就到試算表打勾 */
function renderGates(){
 const box=$("gateInfo");if(!box||!Teacher.is())return;
 const d=Gates.data,names=Object.entries(GATE_COLUMNS);
 $("gateList").innerHTML=!d?"":Object.entries(d.classes).map(([cls,open])=>`<li><b>${htmlText(cls)} 班</b>${names.map(([n,id])=>`<span class="${open.includes(id)?"is-open":""}">${n}</span>`).join("")}</li>`).join("");
 const wrong=Gates.error?"「"+GATE_TAB+"」分頁"+Gates.error+"。":Gates.failed?"現在連不上試算表。":"";
 box.classList.toggle("is-error",!!wrong);
 box.textContent=wrong?wrong+(d?"沿用上次讀到的內容。":"先全部開放。"):d?"":"試算表的「"+GATE_TAB+"」分頁還沒填班級，目前每一關都開放。";
 if(d)box.textContent+="亮起來的是已開放，"+slotTime(d.at)+" 讀取。";
}
async function reloadGates(){const b=$("btnGates");b.disabled=true;$("gateInfo").textContent="讀取中…";await Gates.refresh(0);b.disabled=false;renderGates()}
addEventListener("load",()=>{Gates.restore();gatesChanged();Gates.refresh();
 setInterval(()=>{if(!document.hidden)Gates.refresh()},180000)});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)Gates.refresh()});
