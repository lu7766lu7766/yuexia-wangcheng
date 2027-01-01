"use strict";
/* 從 Google 登入頁跳回來的那一刻：網址上的憑證立刻拿走、清掉，原本的參數放回去（T-93）。
   一定要排在 index.html 的第一支，比任何讀網址的程式早。管：取走一次。不管：拿憑證登入（cloud.js）。
   憑證只放在記憶體裡，不寫進 console、localStorage、存檔。 */
const CloudReturn=(()=>{
 let got=null;
 try{
  const q=new URLSearchParams(location.hash.slice(1)||location.search.slice(1));
  if(q.has("id_token")||q.has("error")&&q.has("state")){
   let kept=null;try{kept=JSON.parse(localStorage.getItem("wangcheng-login"))}catch(e){}
   const back=typeof kept?.back==="string"&&/^[?#]/.test(kept.back)?kept.back:"";
   history.replaceState(null,"",location.pathname+back);
   try{localStorage.removeItem("wangcheng-login")}catch(e){}
   const same=!!kept&&kept.state===q.get("state")&&Date.now()-kept.at<600000; /* 是剛才按下去的那一次、十分鐘內 */
   got={shared:!!kept?.shared,teacher:kept?.teacher===true,resume:kept?.resume==="game"?"game":"title"};
   if(!same)got.error="state";
   else if(q.has("error"))got.error=q.get("error");
   else{got.idToken=q.get("id_token");got.rawNonce=kept.nonce}
  }
 }catch(e){}
 return {waiting:()=>!!got,take(){const v=got;got=null;return v}};
})();
