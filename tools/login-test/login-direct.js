/* 登入測試頁：確認手機（瀏覽器、主畫面圖示）與學校帳號能不能登入、寫入、讀回。不屬於遊戲，不載入遊戲檔。
   登入方式＝整頁跳到 Google，登入完直接跳回這一頁，再把 Google 給的憑證交給 Firebase。
   不用 Firebase 內建的 signInWithPopup／Redirect：它會繞到 firebaseapp.com，iPhone 把不同網站的資料隔開，回來就找不到登入狀態（2027-01-01 iPhone 12 實測）。
   改這支檔要換新檔名：離線程式會一直用舊的那份。 */
import {FIREBASE_CONFIG,GOOGLE_CLIENT} from "./config-direct.js";
const SDK="https://www.gstatic.com/firebasejs/13.5.1/",KEEP="wangcheng-login-test",BACK=location.origin+location.pathname,$=id=>document.getElementById(id);
const say=(text,cls="")=>{const li=document.createElement("li");li.textContent=text;li.className=cls;$("log").append(li)};
const home=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
$("env").textContent=(home?"從主畫面圖示開啟":"從瀏覽器開啟")+"｜"+navigator.userAgent;
const WHY={"auth/operation-not-allowed":"Firebase 還沒啟用 Google 登入","auth/network-request-failed":"連不上網路","auth/invalid-credential":"Google 的憑證不被接受","permission-denied":"資料庫規則擋下",
  access_denied:"沒有同意登入，或學校擋住了這個帳號",state:"回來的不是剛才那一次登入，請再按一次"};
const fail=(what,e)=>say("✗ "+what+"："+(WHY[e.code]||e.message)+"（"+(e.code||"無代碼")+"）","bad");
const random=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(b=>b.toString(16).padStart(2,"0")).join("");
const sha=async t=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,"0")).join("");

/* 先準備好，按下去才能馬上跳走 */
const state=random(),nonce=random(),hashed=await sha(nonce);
function go(){
  localStorage.setItem(KEEP,JSON.stringify({state,nonce,at:Date.now()}));
  location.assign("https://accounts.google.com/o/oauth2/v2/auth?"+new URLSearchParams({client_id:GOOGLE_CLIENT,redirect_uri:BACK,response_type:"id_token",scope:"openid email profile",state,nonce:hashed,prompt:"select_account"}));
}
/* 從 Google 回來：核對是同一次登入，馬上把網址上的憑證清掉 */
function comeBack(){
  const q=new URLSearchParams(location.hash.slice(1)||location.search.slice(1));
  if(!q.get("id_token")&&!q.get("error"))return null;
  history.replaceState(null,"",BACK);
  let kept=null;try{kept=JSON.parse(localStorage.getItem(KEEP))}catch(e){}localStorage.removeItem(KEEP);
  if(q.get("error"))throw {code:q.get("error"),message:q.get("error")};
  if(!kept||kept.state!==q.get("state")||Date.now()-kept.at>600000)throw {code:"state"};
  return {idToken:q.get("id_token"),rawNonce:kept.nonce};
}
try{
  let token=null;try{token=comeBack();if(token)say("✓ 從 Google 回來了","ok")}catch(e){fail("登入",e)}
  const [{initializeApp},A,F]=await Promise.all(["app","auth","firestore"].map(n=>import(SDK+"firebase-"+n+".js")));
  const app=initializeApp(FIREBASE_CONFIG),auth=A.initializeAuth(app,{persistence:[A.indexedDBLocalPersistence,A.browserLocalPersistence]}),db=F.getFirestore(app);
  say("登入元件載入完成（還沒登入）");
  await auth.authStateReady();
  if(auth.currentUser&&!token)say("✓ 重新打開後還記得登入","ok");
  A.onAuthStateChanged(auth,u=>{$("try").disabled=$("out").disabled=!u;$("pop").disabled=!!u;if(u)say("✓ 登入成功："+u.email,"ok")});
  if(token)await A.signInWithCredential(auth,new A.OAuthProvider("google.com").credential(token)).catch(e=>fail("登入",e));
  $("pop").onclick=go;
  $("try").onclick=async()=>{
    const ref=F.doc(db,"saves",auth.currentUser.uid);
    try{
      const n=((await F.getDoc(ref)).data()?.n||0)+1;
      await F.setDoc(ref,{n,run:"test",rev:String(n),at:F.serverTimestamp(),ver:"test",sum:{},data:"{\"test\":true}"});
      (await F.getDocFromServer(ref)).data().n===n?say("✓ 存檔與讀回成功（第 "+n+" 次）","ok"):say("✗ 讀回的內容不對","bad");
    }catch(e){fail("存檔",e)}
  };
  $("out").onclick=async()=>{try{await F.deleteDoc(F.doc(db,"saves",auth.currentUser.uid));await A.signOut(auth);say("✓ 測試資料已刪除，已登出","ok")}catch(e){fail("刪除",e)}};
}catch(e){say("✗ 載入失敗："+e.message,"bad")}
