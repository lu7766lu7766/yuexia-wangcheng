"use strict";
/* v97 首字花牌：把標題和選單項目的第一個字包成花牌（樣式在 ui-v97.css 的 .cap）。
   文字之後被程式改掉（例如「聲音開」變「聲音關」）會自動重包；讀出來的字不變。 */
const UI97=(()=>{
 const PLACES="#scr-title .title-main button>b,#btnContinue,#scr-select>h2,.help-card>h2,#slotTitle,#pausePanel .ui-char-nav button";
 function cap(el){
  for(const n of [...el.childNodes]){
   const text=n.nodeType===3?n.data.trim():"";
   if(text.length<2)continue;
   const box=document.createElement("span"),tile=document.createElement("i"),first=document.createElement("b"),rest=document.createElement("span");
   const [head,...tail]=text;first.textContent=head;rest.textContent=tail.join("");
   box.className="cap";box.setAttribute("role","img");box.setAttribute("aria-label",text); /* 報讀時是一整個詞，不要拆成兩段 */tile.append(first);box.append(tile,rest);
   el.querySelector(":scope>.cap")?.remove();n.replaceWith(box);return;
  }
 }
 const watch=new MutationObserver(list=>{for(const el of new Set(list.map(m=>m.target.nodeType===3?m.target.parentNode:m.target)))if(el?.matches?.(PLACES))cap(el)});
 document.querySelectorAll(PLACES).forEach(el=>{cap(el);watch.observe(el,{childList:true,characterData:true,subtree:false})});
 document.querySelectorAll("#pausePanel .menu-grid>button").forEach((el,i)=>el.style.setProperty("--n",i));
 return {cap};
})();
