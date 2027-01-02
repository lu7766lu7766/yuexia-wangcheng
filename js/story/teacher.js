"use strict";
/* 老師身分與測試模式開關（唯一判斷來源）：
   管：是否為老師 Google 帳號（問 Cloud 的 role==="teacher"，由資料庫 admins/{uid} 決定）、
       測試模式開關（預設關，綁在這台裝置與該老師 uid，登出或換帳號自動失效）、清除本機紀錄。
   不管：密碼登入（已移除）、登入畫面與網路（cloud/cloud.js、cloud/cloud-ui.js）。 */
const Teacher=(()=>{
 const TRIAL_STORE="wangcheng-trial";
 let lastTrial=false;
 const readTrial=()=>{
  try{
   const o=JSON.parse(localStorage.getItem(TRIAL_STORE)||"null");
   return o&&typeof o==="object"&&o.on===true&&typeof o.uid==="string"&&o.uid?o:null;
  }catch(e){return null}
 };
 const clearTrial=()=>{try{localStorage.removeItem(TRIAL_STORE)}catch(e){}};
 const cloudInfo=()=>typeof Cloud!=="undefined"?Cloud.info():null;
 const is=()=>{
  const info=cloudInfo();
  return !!(info&&info.signedIn&&info.role==="teacher"&&typeof Cloud!=="undefined"&&Cloud.status()!=="expired");
 };
 const trial=()=>{
  if(!is())return false;
  const saved=readTrial();
  return !!(saved&&saved.uid===cloudInfo().uid);
 };
 const mark=()=>{
  if(typeof document!=="undefined"&&document.body)document.body.dataset.role=is()?"teacher":"student";
 };
 function afterChange(){
  if(typeof reconcileAbilities==="function")reconcileAbilities();
  if(typeof gatesChanged==="function")gatesChanged();
  if(typeof refreshChar==="function")refreshChar();
  if(typeof S!=="undefined"&&typeof save==="function"&&!deviceWiped)save();
 }
 function setTrial(on){
  if(!is())return false;
  const uid=cloudInfo().uid;
  if(on){
   try{localStorage.setItem(TRIAL_STORE,JSON.stringify({uid,on:true}))}catch(e){return false}
  }else{
   clearTrial();
  }
  const now=trial();
  lastTrial=now;
  afterChange();
  if(typeof CloudUI!=="undefined")CloudUI.refresh();
  return now;
 }
 function syncSession(){
  const info=cloudInfo(),saved=readTrial();
  if(saved&&(!is()||saved.uid!==info.uid))clearTrial();
  mark();
  const now=trial();
  if(now!==lastTrial){lastTrial=now;afterChange()}
  else if(typeof gatesChanged==="function")gatesChanged();
 }
 if(typeof addEventListener==="function")addEventListener("cloud-session",syncSession);
 mark();
 return {is,trial,setTrial,clearTrial,syncSession};
})();

/* 清掉這台裝置上的全部紀錄格、自動存檔與登入狀態；按鍵、觸控鍵位置與音量設定留著 */
let deviceWiped=false;
function clearDevice(){
 if(!Teacher.is())return;
 const used=readSlots().filter(Boolean).length;
 if(!confirm("清除這台裝置上的全部紀錄？\n\n會刪掉 "+SLOT_COUNT+" 個紀錄格（目前有 "+used+" 個）、自動存檔和正在玩的這一局，回到第一次開啟的樣子。測試模式也會一起關掉。\n\n刪掉後無法復原；要留底請先記下旅誌密語。"))return;
 deviceWiped=true; /* 之後的 save() 不可以把舊紀錄寫回去 */
 for(const key of [OLD_STORE,OLD_STORE+"-broken",SLOT_STORE,SLOT_STORE+"-broken",AUTO_STORE,AUTO_STORE+"-broken",OLD_AUTO,"yuexia-student-v1","wangcheng-proof-seat"])localStorage.removeItem(key);
 for(const key of Object.keys(localStorage))if(/-broken-\d+$/.test(key))localStorage.removeItem(key); /* 第二份以後的備份 */
 for(const key of [LIVE_STORE,"wangcheng-ingame","wangcheng-booting","wangcheng-autoreload-at"])sessionStorage.removeItem(key);
 Teacher.clearTrial();
 if(typeof CloudEntry!=="undefined")CloudEntry.forget(); /* 線上登入一起清掉，重開後才不會又抓回來 */
 location.reload();
}
