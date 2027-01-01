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
   box.className="cap";box.setAttribute("aria-hidden","true");tile.append(first);box.append(tile,rest);
   /* 花牌只是裝飾；另放一份給報讀軟體的整個詞（用 CSS 產生內容，textContent 不會變兩倍） */
   const say=document.createElement("span");say.className="sr-only cap-say";say.dataset.say=text;
   el.querySelectorAll(":scope>.cap,:scope>.cap-say").forEach(x=>x.remove());n.replaceWith(box,say);return;
  }
 }
 const watch=new MutationObserver(list=>{for(const el of new Set(list.map(m=>m.target.nodeType===3?m.target.parentNode:m.target)))if(el?.matches?.(PLACES))cap(el)});
 document.querySelectorAll(PLACES).forEach(el=>{cap(el);watch.observe(el,{childList:true,characterData:true,subtree:false})});
 document.querySelectorAll("#pausePanel .menu-grid>button").forEach((el,i)=>el.style.setProperty("--n",i));
 /* 畫布上的字（Phaser）畫下去就不會跟著字型到了重畫：進場前先等粗明體，最多 1.2 秒 */
 let fontWait=null;
 const fontsReady=()=>fontWait||(fontWait=Promise.race([
  Promise.resolve(document.fonts?.load?.('900 24px "Noto Serif TC"',"雲城信使")),new Promise(r=>setTimeout(r,1200))]).catch(()=>{}));
 fontsReady();
 return {cap,fontsReady};
})();
