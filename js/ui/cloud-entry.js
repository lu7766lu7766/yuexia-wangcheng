"use strict";
/* 線上存檔的入口（T-93）：沒登入過的人只載到這一支；按下「線上存檔」、這台登入過、或剛從 Google 跳回來，才把其餘幾支載進來。
   要載哪些寫在 index.html 這支的 data-lazy（離線清單工具 tools/sw-list.cjs 也照那一行：不放必載清單）。
   管：什麼時候載、還沒載好時的那兩個入口。不管：載好之後的畫面（cloud-ui.js）與搬運（core/cloud.js）。 */
const CloudEntry=(()=>{
 const files=(document.currentScript?.dataset.lazy||"").split(/\s+/).filter(Boolean);
 let ready=false;
 const stored=()=>{try{return !!(sessionStorage.getItem("wangcheng-cloud")||localStorage.getItem("wangcheng-cloud"))}catch(e){return false}};
 const add=url=>new Promise((ok,no)=>{
  const css=url.includes(".css?"),node=document.createElement(css?"link":"script");
  if(css){node.rel="stylesheet";node.href=url}else node.src=url;
  node.onload=ok;node.onerror=()=>{node.remove();no(new Error("load"))};document.head.append(node);
 });
 function loader(paths,loaded){
  let next=0,loading=null;
  return ()=>loading||=(async()=>{
   const urls=paths.map(f=>f+"?v="+GAME_VERSION);
   while(next<urls.length){await add(urls[next]);next++} /* 載到一半斷線：下次從沒載到的那支接著載 */
   await loaded?.();
   navigator.serviceWorker?.ready.then(r=>r.active?.postMessage({type:"KEEP",urls})).catch(()=>{});
  })().catch(e=>{loading=null;throw e});
 }
 const load=loader(files,async()=>{
  if(document.readyState!=="complete")await new Promise(r=>addEventListener("load",r,{once:true}));
  ready=true;Cloud.boot();
 });
 let teacher;
 const FAIL="線上存檔這次連不上，進度先存在這台。下次再試。";
 function open(){load().then(()=>CloudUI.open(),()=>{alert(FAIL);resumeExplore()})}
 if(CloudReturn.waiting())load().catch(()=>alert(FAIL));
 else if(stored())load().catch(()=>{});
 addEventListener("online",()=>{if(!ready&&stored())load().catch(()=>{})});

 /* 主選單右上角的 Google 圖示：登入過就亮綠點 */
 function mark(){
  const b=$("btnCloudIco"),on=stored();if(!b)return;
  b.classList.toggle("on",on);b.title=on?"線上存檔："+(ready?CloudUI.statusText():"已登入"):"用 Google 登入，換一台也能接著玩";b.setAttribute("aria-label",b.title);
 }
 mark();

 return {
  open,load,mark,
  teacher(button){
   teacher||=loader(button.dataset.lazy.split(/\s+/));
   return teacher();
  },
  fromSlots(){closeSlots(false);open()},
  /* 紀錄面板最上面那一列 */
  slotRow(show){
   if(ready){CloudUI.slotRow(show);return}
   const row=$("slotCloud");if(!row)return;
   row.hidden=!show;$("slotCloudNote").textContent=stored()?"連線中…":"還沒登入";
  },
  /* 教師清除本機紀錄 */
  forget(){
   setTimeout(mark);
   if(ready){Cloud.forget();return}
   try{localStorage.removeItem("wangcheng-cloud");sessionStorage.removeItem("wangcheng-cloud");indexedDB.deleteDatabase("firebaseLocalStorageDb")}catch(e){}
   Playtime.forget();
  }
 };
})();
