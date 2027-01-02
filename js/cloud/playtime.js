"use strict";
/* 遊戲時數、倒下與擊倒次數（T-95）。管：這台裝置上還沒傳上線的累積。不管：傳送（cloud.js）、合併算法（cloud-plan.js）。
   只算畫面在前景、60 秒內有操作的時間，一天一筆。沒登入時記在「這一局」名下，登入認領這一局時才算給那個帳號。 */
const Playtime=(()=>{
 const KEY="wangcheng-playtime",IDLE=60000,RUNS=20;
 let acted=-Infinity,ticked=performance.now(),sec=0,unsaved=0;
 const down=new Set();
 const blank=()=>({b:{},sending:{}});
 function read(){try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&typeof v.b==="object"&&typeof v.sending==="object")return v}catch(e){}return blank()}
 function write(v){
  const runs=Object.keys(v.b).filter(k=>k.startsWith("r:"));
  for(const k of runs.slice(0,Math.max(0,runs.length-RUNS)))delete v.b[k]; /* 很久沒玩的舊局只留最近幾筆 */
  try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}
 }
 const who=()=>typeof Cloud!=="undefined"?Cloud.who():"";
 const bucket=()=>{const uid=who();return uid?"u:"+uid:typeof S!=="undefined"&&S.run?"r:"+S.run:""};
 const day=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 function entry(v,k){return v.b[k]||(v.b[k]={days:{},downs:0,kills:0})}
 function merge(into,from){
  for(const [d,s] of Object.entries(from.days||{}))into.days[d]=(into.days[d]||0)+s;
  into.downs+=from.downs||0;into.kills+=from.kills||0;
 }
 const total=e=>Object.values(e?.days||{}).reduce((a,b)=>a+b,0);

 /* 累積的秒數寫下來；只有登入過的人才順手記在進度裡（選擇畫面顯示「玩了多久」） */
 function flush(){
  const add=Math.round(sec),k=bucket();if(!add||!k){return}
  sec-=add;const v=read(),e=entry(v,k),d=day();e.days[d]=(e.days[d]||0)+add;write(v);
  if(who()&&typeof S!=="undefined"&&S.started)S.playSec=(S.playSec||0)+add;
 }
 function tick(){
  const now=performance.now(),gap=Math.min(now-ticked,2000);ticked=now;
  if(document.hidden||!(down.size||now-acted<=IDLE))return;
  if(typeof S==="undefined"||!S.started||!document.getElementById("scr-title").classList.contains("hidden"))return; /* 停在主選單不算 */
  sec+=gap/1000;if(++unsaved>=10){unsaved=0;flush()}
 }
 const act=()=>{acted=performance.now()};
 for(const type of ["pointerdown","pointermove","wheel","touchstart","touchmove"])addEventListener(type,act,{capture:true,passive:true});
 addEventListener("pointerdown",e=>down.add("p"+e.pointerId),true);
 for(const type of ["pointerup","pointercancel"])addEventListener(type,e=>down.delete("p"+e.pointerId),true);
 addEventListener("keydown",e=>{act();down.add(e.code)},true);
 addEventListener("keyup",e=>{act();down.delete(e.code)},true);
 addEventListener("blur",()=>{down.clear();flush()});
 addEventListener("pagehide",flush);
 document.addEventListener("visibilitychange",()=>{down.clear();ticked=performance.now();if(document.hidden)flush()});
 setInterval(tick,1000);

 return {
  flush,
  /* kind＝"downs" 倒下、"kills" 擊倒 */
  count(kind){const k=bucket();if(!k)return;const v=read();entry(v,k)[kind]++;write(v)},
  runSec(run){return total(read().b["r:"+run])},
  /* 這一局認定是這個帳號的：沒登入時記下的搬過去，回傳搬了幾秒 */
  take(uid,run){
   const v=read(),from=v.b["r:"+run];if(!uid||!from)return 0;
   merge(entry(v,"u:"+uid),from);delete v.b["r:"+run];write(v);return total(from)},
  /* 要傳的一批。sent＝線上記得最後收到的批號：上次其實傳到了就丟掉，沒傳到就併回來一起傳 */
  batch(uid,sent,id){
   flush();const v=read(),old=v.sending[uid];
   if(old&&old.id!==sent)merge(entry(v,"u:"+uid),old);
   const e=v.b["u:"+uid]||{days:{},downs:0,kills:0};
   v.sending[uid]={id,days:e.days,downs:e.downs,kills:e.kills};delete v.b["u:"+uid];write(v);return v.sending[uid]},
  done(uid,id){const v=read();if(v.sending[uid]?.id===id){delete v.sending[uid];write(v)}},
  waiting(uid){const v=read(),e=v.b["u:"+uid],s=v.sending[uid];return total(e)+total(s)+(e?.downs||0)+(e?.kills||0)},
  drop(uid){const v=read();delete v.b["u:"+uid];delete v.sending[uid];write(v)},
  forget(){sec=0;try{localStorage.removeItem(KEY)}catch(e){}}
 };
})();
