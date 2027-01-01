/* v97 拆檔後多的一道保險：進場前的預載完成後，要等全部程式檔跑完才往下走。
   原本 game.js 是一整個檔，圖片再快載完，場景也早就定義好了；拆開後，快取裡的圖可能比後面的 game-*.js 先到
   （接著上次續玩時會「畫面啟動失敗」）。一定要放在 game-ui.js 之後、game-class.js（開機那幾行）之前。 */
"use strict";
{
 const load=ensurePreloaded;
 const parsed=new Promise(done=>{if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",done,{once:true});else done()});
 ensurePreloaded=()=>load().then(ok=>parsed.then(()=>ok));
}
