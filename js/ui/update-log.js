"use strict";
/* 主選單右上角小圖示的「更新日誌」：讀根目錄的 update_log.md，每一版列出時間與內容，新的在上面（使用者 2027-01-02）。
   只管讀檔、拆成資料、畫面板；要寫什麼改 update_log.md，樣式在 css/update-log.css。 */
const UpdateLog=(()=>{
 const HEAD=/^##\s*(v[\d.]+)\s*｜\s*(\d{4}-\d\d-\d\d)\s+(\d\d:\d\d)\s*$/;
 /* 文字 → [{ver,date,time,items}]。純函式：測試直接用；看不懂的行略過 */
 function parse(text){
  const out=[];
  for(const line of String(text).replace(/<!--[\s\S]*?-->/g,"").split(/\r?\n/)){
   const h=line.match(HEAD),item=line.match(/^-\s+(.+)$/);
   if(h)out.push({ver:h[1],date:h[2],time:h[3],items:[]});
   else if(item&&out.length)out.at(-1).items.push(item[1].trim());
  }
  return out;
 }
 const line=s=>htmlText(s).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");
 const html=list=>list.map((v,i)=>`<li${i?"":' class="is-now"'}><h3>${htmlText(v.ver)}${i?"":"<i>現在的版本</i>"}<time datetime="${v.date}T${v.time}">${v.date.replaceAll("-","/")}　${v.time}</time></h3><ul>${v.items.map(t=>`<li>${line(t)}</li>`).join("")}</ul></li>`).join("");
 let back=null,loaded=false;
 const panel=()=>document.getElementById("logPanel"),body=()=>document.getElementById("logList");
 async function load(){
  if(loaded)return;
  body().innerHTML='<li class="ulog-note">讀取中…</li>';
  try{
   const r=await fetch("update_log.md?v="+GAME_VERSION);if(!r.ok)throw new Error(r.status);
   const list=parse(await r.text());if(!list.length)throw new Error("空的");
   body().innerHTML=html(list);loaded=true;
  }catch(e){body().innerHTML='<li class="ulog-note">現在讀不到更新日誌，連上網路後再打開一次。</li>'}
 }
 function open(){
  const p=panel();if(!p||!p.classList.contains("hidden"))return;
  back=document.activeElement;p.classList.remove("hidden");body().scrollTop=0;body().focus({preventScroll:true});return load();
 }
 function close(){
  const p=panel();if(!p||p.classList.contains("hidden"))return;
  p.classList.add("hidden");back?.focus?.({preventScroll:true});back=null;
 }
 /* 上下鍵捲內容；捲到底再按才移到「關閉」（選單的方向鍵在 menu-nav.js，這裡先處理掉就不會跳走） */
 if(typeof document!=="undefined")body()?.addEventListener("keydown",e=>{
  const l=body(),dir={ArrowDown:1,ArrowUp:-1}[e.code];if(!dir||dir>0&&l.scrollTop+l.clientHeight>=l.scrollHeight-2)return;
  e.preventDefault();l.scrollBy({top:dir*90});
 });
 /* Tab 只在清單與「關閉」之間換，不會跑到背後的主選單 */
 if(typeof document!=="undefined")panel()?.addEventListener("keydown",e=>{
  if(e.key!=="Tab")return;
  const stops=[body(),...panel().querySelectorAll("button")],i=stops.indexOf(document.activeElement);
  e.preventDefault();stops[(i+(e.shiftKey?-1:1)+stops.length)%stops.length].focus({preventScroll:true});
 });
 return {parse,html,open,close};
})();
if(typeof module!=="undefined")module.exports=UpdateLog;
