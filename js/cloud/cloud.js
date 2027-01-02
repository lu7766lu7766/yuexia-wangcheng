"use strict";
/* 線上存檔的搬運（T-93、T-95）：載入登入元件、跳去 Google 與回來、上傳下載、登出、刪除。
   管：網路、登入、這台和線上之間搬東西。不管：該怎麼做（cloud-plan.js）、畫面（cloud/cloud-ui.js）、時數（playtime.js）。
   沒按過登入、這台也沒登入過的人：這支檔什麼網路要求都不發。
   守住三件事：同一局兩邊都有新的才自己合在一起（save-merge.js），不同局一定問；要蓋掉任何一份之前先放一份到紀錄格；只傳「主人＝現在登入的人」的進度；版次對不上就停下來。 */
const Cloud=(()=>{
 const KEY="wangcheng-cloud",PENDING="wangcheng-cloud-pending",DECLINED="wangcheng-cloud-no",OUT="wangcheng-cloud-out",LOGIN="wangcheng-login";
 const LOCK="wangcheng-cloud",TICK=5000,WAIT=20000,STATS_EVERY=600000,RECHECK=300000;
 const json=(store,key)=>{try{return JSON.parse(store.getItem(key))}catch(e){return null}};
 const readInfo=()=>[json(sessionStorage,KEY),json(localStorage,KEY)].find(v=>v&&typeof v.uid==="string"&&v.uid)||null;
 let info=readInfo(),loading=null,live=null,user=null,authReady=null,state=info?"wait":"out";
 let lastPush=0,lastStats=0,lastSync=0,pausedUntil=0,mile=null,needSync=false,queued=false,told=false,skipProfile=false,triedAt=0,chain=Promise.resolve();
 const tried=new Set(); /* 新開的一局，已經去對過一次線上的 */
 const later=new Set(); /* 這次開遊戲已經問過、玩家說等一下的（帳號:哪一局） */
 const student=()=>new URLSearchParams(location.search).get("mode")==="student";
 const role=()=>info?.role||"pending";
 const maySync=()=>role()==="member"||role()==="teacher"; /* 老師的進度也存線上，跟大家一樣（使用者 2027-01-02）；還沒查到身分前不動 */
 const needsSeat=()=>role()==="member"; /* 班級座號與投入狀況只有學生要記 */
 const sessionChanged=()=>dispatchEvent(new Event("cloud-session"));
 const random=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(b=>b.toString(16).padStart(2,"0")).join("");
 const sha=async t=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,"0")).join("");
 const set=next=>{state=next;if(typeof CloudUI!=="undefined")CloudUI.refresh()};
 const serial=fn=>(chain=chain.then(fn).catch(e=>{fail(e)}));
 const timed=p=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no({code:"timeout"}),WAIT))]);
 const across=fn=>navigator.locks?navigator.locks.request(LOCK,fn):fn(); /* 兩個分頁不同時傳 */

 function fail(e){
  const kind=CloudPlan.errorKind(e);
  console.warn("線上存檔",String(e?.code||e?.name||kind)); /* 只記代碼：錯誤物件可能帶著登入資料 */
  if(kind==="quota"){pausedUntil=Date.now()+CloudPlan.QUOTA_WAIT;set("quota");
   if(!told){told=true;setMsg("今天的線上存檔額度用完，進度先存在這台。",true)}return}
  set({offline:"offline",auth:"expired",denied:"denied"}[kind]||"error");
 }

 /* ---- 登入元件 ---- */
 function load(){
  return loading||=(async()=>{
   const [{initializeApp},A,F]=await Promise.all(["app","auth","firestore"].map(n=>import(CLOUD_CONFIG.sdk+"firebase-"+n+".js")));
   const app=initializeApp(CLOUD_CONFIG.firebase);
   /* 共用裝置只在這個分頁記得登入 */
   const auth=A.initializeAuth(app,{persistence:info?.shared?[A.browserSessionPersistence]:[A.indexedDBLocalPersistence,A.browserLocalPersistence]});
   const db=F.getFirestore(app);
   await auth.authStateReady();
   return live={A,F,auth,db};
  })().catch(e=>{loading=null;throw e});
 }
 function remember(){
  if(!info)return;
  const store=info.shared?sessionStorage:localStorage;
  try{(info.shared?localStorage:sessionStorage).removeItem(KEY);store.setItem(KEY,JSON.stringify(info))}catch(e){}
 }
 function forgetInfo(){info=null;try{localStorage.removeItem(KEY);sessionStorage.removeItem(KEY)}catch(e){}}

 /* ---- 跳去 Google 與回來 ---- */
 async function login(shared,{teacher=false}={}){
  const nonce=random(),mark=random(),hashed=await sha(nonce);
  if(hasLive())save(true); /* 跳走之前先把目前進度存進本機 */
  try{localStorage.setItem(LOGIN,JSON.stringify({state:mark,nonce,at:Date.now(),shared:!!shared,teacher,back:location.search+location.hash,resume:teacher||$("scr-game").classList.contains("hidden")?"title":"game"}))}
  catch(e){if(teacher)throw {code:"storage"};CloudUI.notice("這台的空間不足，沒辦法登入。");return}
  location.assign(CLOUD_CONFIG.signIn+"?"+new URLSearchParams({client_id:CLOUD_CONFIG.google,redirect_uri:location.origin+location.pathname.replace(/[^/]*$/,""),
   response_type:"id_token",scope:"openid email profile",state:mark,nonce:hashed,prompt:"select_account"}));
 }
 async function nonceFits(token,raw){
  try{return JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).nonce===await sha(raw)}catch(e){return false}}
 const BACK_ERRORS={state:"回來的不是剛才那一次登入，請再按一次。",access_denied:"沒有同意登入，或學校擋住了這個帳號。可以改用個人的 Google 帳號。"};
 const backError=code=>BACK_ERRORS[code]||"這次沒有登入成功，請再試一次。";

 async function authorize(){
  const back=CloudReturn.take();
  if(back?.error)CloudUI.notice(backError(back.error));
  if(!back?.idToken&&!info)return;
  if(student()&&!back?.idToken)return;
  const before=info;
  if(back?.idToken)info={uid:"",shared:back.shared};
  set("wait");
  try{await load()}catch(e){info=before;triedAt=Date.now();set(info?"load":"out");if(back?.idToken)CloudUI.notice("線上存檔這次連不上，進度先存在這台。下次打開再試。");return}
  let signedNow=false;
  if(back?.idToken){
   try{
    if(!await nonceFits(back.idToken,back.rawNonce))throw {code:"state"};
    await timed(live.A.signInWithCredential(live.auth,new live.A.OAuthProvider("google.com").credential({idToken:back.idToken,rawNonce:back.rawNonce})));
    signedNow=true;
   }catch(e){info=before;console.warn("線上存檔",String(e?.code||"login"));CloudUI.notice(backError(e?.code))}
  }
  user=live.auth.currentUser;
  live.A.onAuthStateChanged(live.auth,changed);
  if(!user){set(info?"expired":"out");return}
  const same=info?.uid===user.uid?info:before?.uid===user.uid?before:null;
  info={...same,uid:user.uid,shared:signedNow?back.shared:!!info?.shared};
  if(signedNow){
   if(back.teacher||role()!=="teacher")info.role="pending";
  }
  remember();sessionChanged();
  return back;
 }
 async function boot(){
  authReady=authorize();
  const back=await authReady;
  if(student())return;
  await serial(reconcile);
  if(back?.resume==="game"&&!$("scr-title").classList.contains("hidden"))continueGame(); /* 跳走前在遊戲裡：接著玩 */
 }
 function changed(next){
  if((next?.uid||"")===(user?.uid||""))return;
  user=next;later.clear();skipProfile=false;
  if(!next){info=readInfo();set(info?"expired":"out");sessionChanged();return}
  info={uid:next.uid,shared:!!info?.shared};remember();sessionChanged();serial(reconcile);
 }

 /* 老師身分只用資料庫確認；舊版即使已填過班級也先查一次，已確認的學生開頁沿用結果。 */
 function markTeacher(){
  info.role="teacher";delete info.cls;delete info.seat;remember();sessionChanged();
 }
 async function checkRole(uid){
  const snap=await timed(live.F.getDocFromServer(live.F.doc(live.db,"admins",uid)));
  if(user?.uid!==uid||role()!=="pending")return;
  if(snap.exists())markTeacher();
  else{info.role="member";remember()}
 }
 async function teacherSession(){
  if(state==="load"&&navigator.onLine!==false)boot();
  await authReady;
  if(state==="load")throw {code:"offline"};
  return user?.uid||"";
 }
 async function readStudents(){
  const uid=await teacherSession();
  if(!uid)throw {code:"unauthenticated"};
  if(navigator.onLine===false)throw {code:"offline"};
  const snap=await timed(live.F.getDocsFromServer(live.F.collection(live.db,"players")));
  if(user?.uid!==uid||live.auth.currentUser?.uid!==uid)throw {code:"unauthenticated"};
  if(role()!=="teacher")markTeacher(); /* players 的 list 也由相同的 admins 文件決定 */
  return snap.docs.map(doc=>({uid:doc.id,data:doc.data()}));
 }

 /* ---- 這台目前這一局（等同自動存檔） ---- */
 const markSafe=data=>{try{return markOf(data)}catch(e){return ""}};
 function localNow(){
  flushAuto();
  const a=readAuto();if(!a||!hasProgress(a.data))return null;
  const c=isRecord(a.data.cloud)?a.data.cloud:{};
  return {record:a,run:String(a.run||a.data.run||""),owner:String(c.uid||""),n:c.n||0,rev:String(c.rev||""),base:String(c.mark||""),back:!!c.back,mark:markSafe(a.data)};
 }
 const newRev=()=>random().slice(0,16);
 /* 改自動存檔上的「主人、版次」。只改和剛才看到的同一條：中途讀了別的紀錄就不動。版次記號換新，另一個分頁會知道要接上 */
 function stamp(from,cloud){
  return locked(()=>{
   const fits=c=>(c?.n||0)===from.n&&String(c?.rev||"")===from.rev&&String(c?.uid||"")===from.owner&&!!c?.back===!!from.back; /* back：上傳途中玩家讀回了同一版的紀錄格，那是新的決定，不可以洗掉 */
   const a=readAuto();
   if(a&&String(a.run||a.data.run||"")===from.run&&fits(a.data.cloud)){
    const old=a.rev||"";a.data.cloud=cloud;a.rev=newRev();
    try{localStorage.setItem(AUTO_STORE,JSON.stringify(a))}catch(e){return false}
    if(String(S.run||"")===from.run&&(S.autoRev||"")===old&&fits(S.cloud)){S.cloud=cloud;S.autoRev=a.rev;writeLive()}
   }else if(String(S.run||"")===from.run&&fits(S.cloud)){S.cloud=cloud;writeLive()}
   return true})
 }
 /* 線上讀回來的一律當不可信資料：走和紀錄格同一套檢查，壞掉回傳 null，不碰目前的進度 */
 function clean(data){
  const keep=S;
  try{normalizeState(JSON.parse(JSON.stringify(data)));return typeof S.cls==="string"&&S.cls.length<=12?JSON.parse(JSON.stringify(S)):null}
  catch(e){return null}
  finally{S=keep}
 }
 const saveRef=uid=>live.F.doc(live.db,"saves",uid),playerRef=uid=>live.F.doc(live.db,"players",uid);
 async function fetchRemote(uid){
  const snap=await timed(live.F.getDocFromServer(saveRef(uid)));if(!snap.exists())return null;
  const d=snap.data();let record=null;try{record=JSON.parse(d.data)}catch(e){}
  const ok=isRecord(record)&&isRecord(record.data);
  return {n:d.n,rev:String(d.rev),run:String(d.run),at:d.at?.toMillis?.()||0,sum:isRecord(d.sum)?d.sum:{},raw:String(d.data),
   data:ok?clean(record.data):null,mark:ok?markSafe(record.data):undefined};
 }
 async function fetchProfile(uid){
  const snap=await timed(live.F.getDocFromServer(playerRef(uid)));
  const p=snap.exists()?CloudPlan.profile(snap.data().cls,snap.data().seat):null;
  if(p&&user?.uid===uid&&needsSeat()){Object.assign(info,p);remember()}
 }

 /* ---- 放進紀錄格：沒選的那一份一定先存好才換 ---- */
 function put(list,i,entry){
  list[i]=entry;try{writeSlots(list)}catch(e){return false}
  return JSON.stringify(readSlots()[i]?.data)===JSON.stringify(entry.data);
 }
 async function backup(data,note){
  const mark=markSafe(data),entry={...slotOf(data),note};
  for(;;){
   const got=await locked(()=>{
    const list=readSlots();
    if(list.some(s=>s&&String(s.data.run||"")===String(data.run||"")&&markSafe(s.data)===mark))return true; /* 一樣的已經在格子裡 */
    const i=list.indexOf(null);return i<0?list:put(list,i,entry)});
   if(got===true)return true;
   if(got===false){await CloudUI.notice("這台的空間不足，備份存不下，進度沒有換。");return false}
   const i=await CloudUI.pickSlot(got);if(i===null)return false;
   const done=await locked(()=>{const list=readSlots();return JSON.stringify(list[i])===JSON.stringify(got[i])?put(list,i,entry):null}); /* 另一個分頁換過那一格：重問 */
   if(done!==null){if(!done)await CloudUI.notice("這台的空間不足，備份存不下，進度沒有換。");return done}
  }
 }

 /* ---- 換成線上那一份 ---- */
 function closePanels(){
  closeMenu(false);toggleHelp(false);closeSettings();closeSlots(false);closeRoomPanel();closeBossMissing();
  if(typeof closeJobPanel==="function")closeJobPanel();if(typeof closeProof==="function")closeProof();
 }
 async function takeCloud(uid,remote,local,mustBackup,merged=false){
  if(!merged&&local&&(mustBackup||local.run!==remote.run)&&!await backup(local.record.data,"這台原本的進度"))return false;
  /* 這個分頁手上另有一局、自動存檔裡沒有：一樣先放進紀錄格 */
  if(hasLive()&&String(S.run||"")!==remote.run&&(!local||String(S.run||"")!==local.run)&&unsaved()&&hasProgress({...S,started:false})&&!await backup(S,"這台原本的進度"))return false;
  if(user?.uid!==uid)return false;
  const playing=!$("scr-game").classList.contains("hidden")&&!bossArenaOn,title=!$("scr-title").classList.contains("hidden");
  closePanels();
  if(!playing&&!title)backToTitle();
  if(battleScene)battleScene.stale=true; /* 背後的場面是舊進度的，回遊戲時要重開 */
  if(typeof CastleRun!=="undefined")CastleRun.reset();
  adoptState({...remote.data,started:true,run:remote.run,cloud:{uid,n:remote.n,rev:remote.rev,mark:""}});
  if(!merged)S.cloud.mark=progressMark(); /* 合好的那份線上還沒有：記號留空，接著就會傳 */
  await locked(()=>{
   const rev=newRev();
   try{guardBroken(AUTO_STORE,o=>isRecord(o)&&isRecord(o.data));localStorage.setItem(AUTO_STORE,JSON.stringify({...slotOf(S),kept:false,run:S.run,rev}));S.autoRev=rev}
   catch(e){setMsg(AUTO_FULL)}
   autoStolen=false;autoMark=autoMarkNow();writeLive()});
  refreshChar();
  if(playing){enterFromJournal(true);setTimeout(()=>setMsg(merged?"兩份進度合在一起了。":"已接上線上的進度。"),1600)}else refreshTitle();
  return true;
 }
 const cloudCopy=(uid,remote)=>({...remote.data,started:true,run:remote.run,cloud:{uid,n:remote.n,rev:remote.rev,mark:remote.mark}});
 /* 兩份合成一份，換上合好的。人在哪、穿什麼照正在玩的；沒在玩就照比較新的那份。
    不同局才把兩份原檔各留一格：合起來不會少東西，所以格子滿了就不留、也不打斷玩家 */
 async function takeMerged(uid,remote,local){
  const mine=clean(local.record.data);if(!mine)return false;
  const sameRun=local.run===remote.run,playing=!$("scr-game").classList.contains("hidden"),here=playing||(local.record.at||0)>=remote.at;
  const data=SaveMerge.merge(here?mine:remote.data,here?remote.data:mine,{Castle,sameRun});data.playSec+=Playtime.take(uid,local.run);
  if(!sameRun){
   const spare=()=>readSlots().includes(null);
   /* 兩份都記上主人：之後讀回來就照讀的那份，不會又被問、又被合回去 */
   if(spare())await backup({...local.record.data,cloud:{uid,n:0,rev:"",mark:""}},"合在一起之前，這台的進度");
   if(spare())await backup(cloudCopy(uid,remote),"合在一起之前，線上的進度");
  }
  return takeCloud(uid,{...remote,data},local,false,true);
 }
 /* 別人的進度、玩家要開新的：放好那一份，新的一局記在自己名下（不用再問「這是你的嗎」） */
 async function startFresh(uid,local){
  if(!await backup(local.record.data,"別的帳號的進度")||user?.uid!==uid)return false;
  closePanels();if($("scr-title").classList.contains("hidden"))backToTitle();
  if(typeof CastleRun!=="undefined")CastleRun.reset();
  adoptState({...blankState(),transformMode:S.transformMode,cloud:{uid,n:0,rev:"",mark:""}});save();showSelect();return true;
 }

 /* ---- 選擇畫面要的摘要 ---- */
 function placeOf(data){try{return journalLocationText(data)}catch(e){return ""}}
 const playedSec=data=>(data.playSec||0)+Playtime.runSec(String(data.run||""));
 const localCard=local=>({...CloudPlan.summary(local.record.data,{place:placeOf(local.record.data),sec:playedSec(local.record.data)}),at:local.record.at||0});
 const cloudCard=remote=>({job:String(remote.sum.job||""),lv:Number(remote.sum.lv)||1,lit:Number(remote.sum.lit)||0,place:String(remote.sum.place||"").slice(0,80),sec:Number(remote.sum.sec)||0,at:remote.at});

 const declinedList=()=>{const v=json(localStorage,DECLINED);return Array.isArray(v)?v:[]};
 const declined=(uid,run)=>declinedList().includes(uid+":"+run);
 function setDeclined(uid,run,on){
  const rest=declinedList().filter(k=>k!==uid+":"+run);
  try{localStorage.setItem(DECLINED,JSON.stringify((on?[...rest,uid+":"+run]:rest).slice(-50)))}catch(e){}
 }
 const pendings=()=>{const v=json(localStorage,PENDING);return Array.isArray(v)?v:[]};
 function addPending(p){try{localStorage.setItem(PENDING,JSON.stringify([...pendings(),p].slice(-6)))}catch(e){}}
 function claimTime(uid,run){const sec=Playtime.take(uid,run);if(sec&&String(S.run||"")===run){S.playSec=(S.playSec||0)+sec;writeLive()}}

 /* ---- 登入或打開遊戲時：照設計稿那張表決定 ---- */
 async function reconcile(){
  if(!user||!live||student())return;
  const uid=user.uid;needSync=false;lastSync=Date.now();set("wait");
  let first;
  try{
   if(role()==="pending"){
    [first]=await Promise.all([fetchRemote(uid),checkRole(uid)]);
   }
  }catch(e){if(user?.uid===uid){fail(e);needSync=true}return}
  if(user?.uid!==uid)return;
  for(let round=0;round<4&&user?.uid===uid;round++){
   let remote;
   try{remote=round===0&&first!==undefined?first:await fetchRemote(uid);if(needsSeat()&&!info.cls)await fetchProfile(uid)}catch(e){fail(e);needSync=true;return}
   if(remote&&!remote.data){keepBroken(KEY,remote.raw);needSync=false;later.add(uid+":"+(localNow()?.run||""));set("broken");return}
   await CloudUI.calm();if(user?.uid!==uid||!maySync())return;
   const seen=localNow(),local=CloudPlan.adoptPending(uid,seen,remote,pendings());
   if(local!==seen)await stamp(seen,{uid,n:local.n,rev:local.rev,mark:local.base});
   const act=CloudPlan.decide(uid,local,remote),key=uid+":"+(local?.run||"");
   if(local&&local.owner===uid){claimTime(uid,local.run);mile=CloudPlan.milestone(local.record.data)}
   /* 問完要再看一次：問的時候另一個分頁可能換了進度 */
   const moved=()=>{const now=localNow();return !now||now.run!==local.run||now.owner!==local.owner};
   if(act==="idle"){set("new");break}
   if(act==="same"){done();break}
   if(act==="link"){await stamp(local,{uid,n:remote.n,rev:remote.rev,mark:local.mark});claimTime(uid,local.run);done();break}
   if(act==="download"){if(await takeCloud(uid,remote,localNow(),false))done();else{later.add(key);set("held")}break}
   if(act==="upload"){if(await pushNow(true)==="race")continue;break}
   if(act==="claim"){
    if(declined(uid,local.run)){set("mine-no");break}
    const answer=await CloudUI.claim(localCard(local));
    if(user?.uid!==uid)return;if(moved())continue;
    if(answer==="yes"){await stamp(local,{uid,n:0,rev:"",mark:""});claimTime(uid,local.run);if(await pushNow(true)==="race")continue}
    else{if(answer==="no")setDeclined(uid,local.run,true);later.add(key);set("mine-no")}
    break}
   if(act==="merge"){
    if(!await takeMerged(uid,remote,local)){later.add(key);set("held");break}
    if(await pushNow(true)==="race")continue;
    break}
   if(act==="rewind"){
    if(!await backup(cloudCopy(uid,remote),"讀回紀錄之前，線上的進度")){later.add(key);set("held");break}
    if(user?.uid!==uid)return;if(moved())continue;
    await stamp(localNow(),{uid,n:remote.n,rev:remote.rev,mark:""});claimTime(uid,local.run);
    if(await pushNow(true)==="race")continue;
    break}
   if(act==="choose"){
    const answer=await CloudUI.choose(localCard(local),cloudCard(remote),{mine:local.owner===uid,shared:!!info?.shared});
    if(user?.uid!==uid)return;if(moved())continue;
    if(answer==="both"){if(await takeMerged(uid,remote,localNow())){later.delete(key);if(await pushNow(true)==="race")continue;break}}
    if(answer==="cloud"&&await takeCloud(uid,remote,localNow(),true)){later.delete(key);done();break}
    if(answer==="local"&&await backup(cloudCopy(uid,remote),"線上那份進度")){
     if(user?.uid!==uid)return;if(moved())continue;
     await stamp(localNow(),{uid,n:remote.n,rev:remote.rev,mark:""});claimTime(uid,local.run);later.delete(key);
     if(await pushNow(true)==="race")continue;break}
    later.add(key);set("held");break}
   /* 別人的進度：絕不上傳 */
   const answer=await CloudUI.foreign(act==="foreign-cloud");
   if(user?.uid!==uid)return;if(moved())continue;
   later.add(key);
   if(answer==="cloud"&&remote&&await takeCloud(uid,remote,localNow(),true)){done();break}
   if(answer==="new"&&await startFresh(uid,localNow())){set("new");break}
   set("foreign");break;
  }
  if(user?.uid===uid&&needsSeat()&&!info.cls&&!skipProfile&&state!=="offline")await askProfile();
 }
 function done(){info.at=Date.now();remember();set("ok")}
 async function askProfile(){
  if(!user||!needsSeat())return;
  const uid=user.uid;
  const p=await CloudUI.profile({cls:info?.cls||(S.cls===blankState().cls?"":S.cls),seat:info?.seat||""}); /* 預設的班級不幫忙填，免得照著送出 */
  if(!p){skipProfile=true;return}
  if(user?.uid!==uid||!needsSeat())return;
  Object.assign(info,p);remember();CloudUI.refresh();await pushStats(true);
 }

 /* ---- 上傳 ---- 回傳 "ok" 傳好了／"clean" 沒有新的要傳／"race" 版次對不上／false 沒傳成 */
 async function pushNow(force){
  if(!user||!live)return false;
  if(!maySync())return "clean";
  const uid=user.uid,local=localNow();
  if(!local||local.owner!==uid)return "clean"; /* 這台目前沒有自己的進度：別人的絕不上傳 */
  if(later.has(uid+":"+local.run)||declined(uid,local.run)||autoBehind(local.record))return false;
  if(local.back)return "race"; /* 剛讀回舊的紀錄：先把線上那份放進紀錄格，才可以蓋 */
  if(local.mark===local.base){if(force&&Playtime.waiting(uid)>=30)await pushStats(true);return "clean"}
  if(!CloudPlan.shouldPush({uid,local,now:Date.now(),last:lastPush,force,pausedUntil}))return false;
  if(navigator.onLine===false){set("offline");return false}
  const result=await across(async()=>{
   const now=localNow();if(!now||now.owner!==uid||user?.uid!==uid||!maySync()||later.has(uid+":"+now.run))return false;
   if(now.mark===now.base)return "clean"; /* 另一個分頁剛傳過 */
   const data=JSON.stringify(now.record);if(CloudPlan.tooBig(data)){set("big");return false}
   lastPush=Date.now();mile=CloudPlan.milestone(now.record.data); /* 試過就算：傳不成也不要每 5 秒重打一次 */
   const rev=newRev(),sum=CloudPlan.summary(now.record.data,{place:placeOf(now.record.data),sec:playedSec(now.record.data)});
   addPending({uid,run:now.run,from:now.n,rev,mark:now.mark}); /* 傳到一半關頁，下次認得出是自己傳的 */
   try{
    await timed(live.F.runTransaction(live.db,async tx=>{
     const snap=await tx.get(saveRef(uid)),cur=snap.exists()?snap.data():null;
     if(live.auth.currentUser?.uid!==uid||!maySync())throw {code:"unauthenticated"};
     if((cur?.n||0)!==now.n||cur&&cur.rev!==now.rev)throw {code:"mismatch"};
     tx.set(saveRef(uid),{n:now.n+1,run:now.run.slice(0,64),rev,at:live.F.serverTimestamp(),ver:GAME_VERSION,sum,data});
    }));
   }catch(e){if(CloudPlan.errorKind(e)==="race")return "race";fail(e);return false}
   await stamp(now,{uid,n:now.n+1,rev,mark:now.mark});
   done();return "ok";
  });
  if(result==="ok")await pushStats(true);
  return result;
 }
 const cardsOf=data=>{
  const c=data.classes?.[data.cls]||{};
  return typeof LORE_CARDS==="undefined"?0:LORE_CARDS.filter(k=>loreGot(k.room,c.castle?.zones?.[k.zone]?.solved||c.quest?.[k.zone]?.world?.solved)).length};
 /* 投入狀況（players）：寫壞了也不影響存檔 */
 async function pushStats(force){
  if(!user||!live||!info?.cls||!needsSeat()||Date.now()<pausedUntil||navigator.onLine===false)return;
  const uid=user.uid;if(!force&&Date.now()-lastStats<STATS_EVERY)return;
  const a=readAuto(),mine=!!a&&a.data.cloud?.uid===uid,now=mine?CloudPlan.progressStats(a.data,cardsOf(a.data)):null,id=newRev();
  const profile={cls:info.cls,seat:info.seat},who=user;
  try{
   await timed(live.F.runTransaction(live.db,async tx=>{
    const snap=await tx.get(playerRef(uid)),cur=snap.exists()?snap.data():null;
    if(live.auth.currentUser?.uid!==uid||!needsSeat())throw {code:"unauthenticated"};
    const batch=Playtime.batch(uid,cur?.stats?.up||"",id);
    tx.set(playerRef(uid),{...CloudPlan.playerDoc({cur,batch,now,profile,email:who.email,name:who.displayName,ver:GAME_VERSION}),at:live.F.serverTimestamp()});
   }));
   Playtime.done(uid,id);lastStats=Date.now();
  }catch(e){if(CloudPlan.errorKind(e)==="quota")fail(e);else console.warn("線上存檔",String(e?.code||"stats"))}
 }
 const push=force=>serial(async()=>{if(await pushNow(force)==="race")await reconcile()});
 function wantSync(){if(queued)return;queued=true;serial(async()=>{try{await reconcile()}finally{queued=false}})}

 /* ---- 登出與刪除 ---- */
 function clearHere(uid){
  if($("scr-title").classList.contains("hidden"))backToTitle();
  const a=readAuto();if(a?.data.cloud?.uid===uid)localStorage.setItem(AUTO_STORE,"null"); /* 寫 null 而不是刪：很舊版的備份才不會冒出來 */
  if(S.cloud?.uid===uid){
   if(typeof CastleRun!=="undefined")CastleRun.reset();
   if(battleScene)battleScene.stale=true;
   adoptState({...blankState(),transformMode:S.transformMode});
   try{sessionStorage.removeItem(LIVE_STORE)}catch(e){}
  }
  autoStolen=false;autoMark=autoMarkNow();refreshTitle();
 }
 /* 拿掉主人記號：進度留在這台，下一個登入的帳號會被問一次 */
 async function strip(uid){
  await locked(()=>{
   if(S.cloud?.uid===uid){delete S.cloud;if(hasLive())writeLive()}
   const a=readAuto();
   if(a?.data.cloud?.uid===uid){
    delete a.data.cloud;const old=a.rev;a.rev=newRev();localStorage.setItem(AUTO_STORE,JSON.stringify(a));
    if(S.run===a.run&&S.autoRev===old){S.autoRev=a.rev;writeLive()}}
   const list=readSlots();let touched=false;
   for(const s of list)if(s?.data.cloud?.uid===uid){delete s.data.cloud;touched=true}
   if(touched)writeSlots(list)});
 }
 async function signOutHere(){
  forgetInfo();
  try{if(live)await live.A.signOut(live.auth);else indexedDB.deleteDatabase("firebaseLocalStorageDb")}catch(e){}
  user=null;later.clear();set("out");sessionChanged();
 }
 const tellOthers=(uid,clear)=>{try{localStorage.setItem(OUT,JSON.stringify({uid,clear,at:Date.now()}))}catch(e){}};
 /* 回傳 true＝登出了 */
 function logout(keepHere){
  let out=false;
  return serial(async()=>{
   if(!info)return;
   const uid=info.uid,shared=info.shared;
   if(hasLive())save(true);
   let pushed=true,elsewhere=false; /* pushed：這台的進度線上有了；elsewhere：線上現在是別一局 */
   const before=localNow();
   if(before&&before.owner===uid){
    let r=user&&live?await pushNow(true):false;
    if(r==="race"){await reconcile();r=await pushNow(true)}
    pushed=r==="ok"||r==="clean"||before.mark===before.base;
    /* 「沒有新的」只代表以前傳過；線上現在若換成別一局，清掉之前要另外留一份 */
    if(pushed&&r!=="ok"){try{const remote=user&&live&&navigator.onLine!==false?await fetchRemote(uid):undefined;elsewhere=remote!==undefined&&(!remote||remote.run!==before.run)}catch(e){}}
   }
   if(user&&live)await pushStats(true);
   if(!pushed&&!await CloudUI.unsent(navigator.onLine===false?"現在沒有網路":"這次傳不上去"))return;
   const plan=CloudPlan.logoutPlan({shared,keepHere,pushed}),local=localNow();
   if((plan.backup||plan.clear&&elsewhere)&&local&&local.owner===uid&&!await backup(local.record.data,"還沒傳上線的進度"))return;
   /* 這個分頁手上另一局自己的、還沒存的進度 */
   if(plan.clear&&hasLive()&&S.cloud?.uid===uid&&(!local||local.run!==String(S.run||""))&&unsaved()&&!await backup(S,"還沒傳上線的進度"))return;
   if(plan.clear)clearHere(uid);
   if(plan.strip)await strip(uid);
   tellOthers(uid,plan.clear);await signOutHere();out=true;
  }).then(()=>out);
 }
 /* 刪掉線上的兩份再登出；本機進度留著 */
 function erase(){
  let out=false;
  return serial(async()=>{
   if(!user||!live||navigator.onLine===false){set(navigator.onLine===false?"offline":"expired");return}
   const uid=user.uid,shared=info?.shared;
   const batch=live.F.writeBatch(live.db);batch.delete(saveRef(uid));batch.delete(playerRef(uid));
   await timed(batch.commit());
   Playtime.drop(uid);try{localStorage.removeItem(PENDING)}catch(e){}
   if(!shared)await strip(uid); /* 共用裝置留著記號，別人才不會被問「這是你的嗎」 */
   tellOthers(uid,false);await signOutHere();out=true;
  }).then(()=>out);
 }
 /* 教師清除本機紀錄：登入狀態一起清掉，重開後才不會又從線上抓回來 */
 function forget(){
  forgetInfo();
  try{for(const k of [PENDING,DECLINED,LOGIN,OUT,KEY+"-broken","wangcheng-trial"])localStorage.removeItem(k);
   for(const s of [localStorage,sessionStorage])for(const k of Object.keys(s))if(k.startsWith("firebase:"))s.removeItem(k);
   indexedDB.deleteDatabase("firebaseLocalStorageDb")}catch(e){}
  Playtime.forget();user=null;live?.A.signOut(live.auth).catch(()=>{});sessionChanged();
 }

 /* ---- 什麼時候傳 ---- */
 /* 打開遊戲那一刻剛好連不上：有網路時再試，不用等玩家重開 */
 function retryBoot(gap){
  if(state!=="load"||!info||live||navigator.onLine===false||Date.now()-triedAt<gap)return;
  triedAt=Date.now();boot();
 }
 function tick(){
  retryBoot(CloudPlan.GAP);
  if(!user||!live||queued||student())return;
  if(needSync){if(navigator.onLine!==false&&Date.now()>=pausedUntil&&Date.now()-lastSync>=CloudPlan.GAP)wantSync();return} /* 有網路回來的事件會立刻接；其他失敗隔 2 分鐘再試 */
  if(!maySync())return;
  const a=readAuto();if(!a||!hasProgress(a.data))return;
  const uid=user.uid,run=String(a.run||a.data.run||""),owner=a.data.cloud?.uid||"",key=uid+":"+run;
  if(later.has(key)||declined(uid,run))return;
  if(owner!==uid||a.data.cloud.back||!a.data.cloud.n&&!tried.has(key)){tried.add(key);wantSync();return} /* 新的一局、剛讀回來的、或別人的：先跟線上對清楚 */
  const now=CloudPlan.milestone(a.data),force=mile!==null&&now>mile;
  if(CloudPlan.shouldPush({uid,local:{owner,mark:markSafe(a.data),base:a.data.cloud.mark},now:Date.now(),last:lastPush,force,pausedUntil})){queued=true;serial(async()=>{try{if(await pushNow(force)==="race")await reconcile()}finally{queued=false}})}
  else if(Date.now()-lastStats>=STATS_EVERY&&Playtime.waiting(uid)>=60){lastStats=Date.now();serial(()=>pushStats(true))}
 }
 setInterval(tick,TICK);
 document.addEventListener("visibilitychange",()=>{
  if(!user)return;
  if(document.hidden)push(true);
  else if(!$("scr-title").classList.contains("hidden")&&Date.now()-lastSync>RECHECK)wantSync(); /* 放在背景很久、停在主選單：再看一次線上 */
 });
 addEventListener("pagehide",()=>{if(user)push(true)});
 addEventListener("online",()=>{if(!user){retryBoot(0);return}if(needSync)wantSync();else push(true)});
 addEventListener("offline",()=>{if(user)set("offline")});
 addEventListener("storage",e=>{
  if(e.key!==OUT||!e.newValue)return;
  const v=json({getItem:()=>e.newValue},OUT);if(!v?.uid)return;
  if(v.clear&&S.cloud?.uid===v.uid)clearHere(v.uid);
  else if(!v.clear&&S.cloud?.uid===v.uid){delete S.cloud;if(hasLive())writeLive()}
  if(info?.uid===v.uid){forgetInfo();user=null;live?.A.signOut(live.auth).catch(()=>{});set("out");sessionChanged()}
 });
 return {
  boot, /* 這幾支都載好之後由 cloud/cloud-entry.js 叫一次 */
  who:()=>maySync()?info?.uid||"":"",
  info:()=>info&&{...info,email:user?.email||"",signedIn:!!user},
  status:()=>state,
  run:()=>String(readAuto()?.run||""),
  login,logout,erase,forget,teacherSession,readStudents,
  /* 玩家按「現在存到線上」或「選要用哪一份」 */
  syncNow(){
   const uid=user?.uid;if(!uid)return serial(async()=>{});
   const run=this.run();later.delete(uid+":"+run);setDeclined(uid,run,false);pausedUntil=0;
   return serial(reconcile);
  },
  editProfile:()=>serial(async()=>{skipProfile=false;await askProfile()}),
  /* 玩家讀了一格紀錄：之前說過「先不選」也重新對一次 */
  loaded(){if(!user)return;later.delete(user.uid+":"+String(S.run||""));wantSync()},
  saved(){if(user)setTimeout(()=>push(true),0)} /* 按了存檔 */
 };
})();
