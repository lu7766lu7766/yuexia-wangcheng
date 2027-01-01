/* 登入測試頁：確認手機（瀏覽器、主畫面圖示）與學校帳號能不能登入、寫入、讀回。不屬於遊戲，不載入遊戲檔。
   設定檔 ../../js/core/cloud-config.js 是公開的專案識別資料，不是密鑰；真正擋人的是資料庫規則。 */
const SDK="https://www.gstatic.com/firebasejs/13.5.1/",$=id=>document.getElementById(id);
const say=(text,cls="")=>{const li=document.createElement("li");li.textContent=text;li.className=cls;$("log").append(li)};
const home=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
$("env").textContent=(home?"從主畫面圖示開啟":"從瀏覽器開啟")+"｜"+navigator.userAgent;
const WHY={"auth/popup-blocked":"登入視窗被瀏覽器擋住","auth/popup-closed-by-user":"登入視窗關掉了，還沒完成（學校帳號被擋也會這樣）",
  "auth/unauthorized-domain":"這個網址還沒加進「授權網域」","auth/operation-not-allowed":"Firebase 還沒啟用 Google 登入","auth/admin-restricted-operation":"管理員限制了這個帳號",
  "auth/network-request-failed":"連不上網路","permission-denied":"資料庫規則還沒貼上，或規則擋下"};
const fail=(what,e)=>say("✗ "+what+"："+(WHY[e.code]||e.message)+"（"+(e.code||"無代碼")+"）","bad");
try{
  const {FIREBASE_CONFIG}=await import("../../js/core/cloud-config.js");
  const [{initializeApp},A,F]=await Promise.all(["app","auth","firestore"].map(n=>import(SDK+"firebase-"+n+".js")));
  const app=initializeApp(FIREBASE_CONFIG),auth=A.getAuth(app),db=F.getFirestore(app);
  say("✓ 登入元件載入完成","ok");$("pop").disabled=false;
  A.onAuthStateChanged(auth,u=>{
    $("try").disabled=$("out").disabled=!u;$("pop").disabled=!!u;
    if(u)say("✓ 已登入："+u.email,"ok");
  });
  $("pop").onclick=()=>{const g=new A.GoogleAuthProvider();g.setCustomParameters({prompt:"select_account"});A.signInWithPopup(auth,g).catch(e=>fail("登入",e))};
  $("try").onclick=async()=>{
    const ref=F.doc(db,"saves",auth.currentUser.uid);
    try{
      const old=await F.getDoc(ref),n=(old.data()?.n||0)+1;
      await F.setDoc(ref,{n,run:"test",rev:String(n),at:F.serverTimestamp(),ver:"test",sum:{},data:"{\"test\":true}"});
      const back=await F.getDocFromServer(ref);
      back.data().n===n?say("✓ 存檔與讀回成功（第 "+n+" 次）","ok"):say("✗ 讀回的內容不對","bad");
    }catch(e){fail("存檔",e)}
  };
  $("out").onclick=async()=>{try{await F.deleteDoc(F.doc(db,"saves",auth.currentUser.uid));await A.signOut(auth);say("✓ 測試資料已刪除，已登出","ok")}catch(e){fail("刪除",e)}};
}catch(e){say("✗ 載入失敗：專案設定還沒放進來，或網路擋住了（"+e.message+"）","bad")}
