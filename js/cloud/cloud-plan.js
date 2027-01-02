"use strict";
/* 線上存檔的規則（T-93、T-95）：本機和線上各種情況該怎麼做、要傳哪些統計、哪種錯誤算什麼。
   管：純計算。不管：畫面（cloud/cloud-ui.js）、網路與登入（cloud.js）、時數怎麼計（playtime.js）。可以直接用 node 測。 */
const CloudPlan=(()=>{
 const GAP=120000,MAX_CHARS=400000,MAX_BYTES=1000000,MAX_DAYS=400,QUOTA_WAIT=1800000;
 const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const num=v=>Number.isFinite(v)&&v>0?Math.floor(v):0;

 /* local：這台目前這一局，沒有進度＝null；{owner（誰的，""＝沒有主人）, run, n（上次對上的版次）, rev, base（那時的內容記號）, mark（現在的內容記號）, back（玩家剛從紀錄格讀回來的）}
    remote：線上那份，沒有＝null；{n, rev, run, mark}
    回傳：idle 沒事／same 一樣／link 內容一樣只要記下版次／download 用線上的／upload 傳上去／claim 問「這是你的進度嗎」／
         merge 同一局在兩邊都有新的，合在一起／choose 不是同一局、或這台的沒有主人，一定問玩家／
         rewind 玩家自己讀回舊的紀錄格：照他讀的那份，線上那份先放進紀錄格／foreign-cloud、foreign 別人的進度（絕不上傳；有、沒有自己的線上進度） */
 function decide(uid,local,remote){
  if(!local)return remote?"download":"idle";
  if(local.owner&&local.owner!==uid)return remote?"foreign-cloud":"foreign";
  if(remote&&remote.mark!==undefined&&remote.mark===local.mark&&remote.run===local.run)return local.owner===uid&&local.n===remote.n&&local.rev===remote.rev?"same":"link";
  if(!local.owner)return remote?"choose":"claim";
  if(!remote)return local.n>0?"claim":"upload"; /* 傳過但線上沒了（在別台刪掉）：要再問一次，不默默傳回去 */
  if(local.back)return "rewind";
  const dirty=local.mark!==local.base;
  if(remote.n===local.n&&remote.rev===local.rev)return dirty?"upload":"same";
  if(!dirty&&remote.n>local.n)return "download";
  return local.run===remote.run?"merge":"choose";
 }

 /* 上次傳到一半就關頁：線上那一版其實是這台傳的，認回來，不要問玩家 */
 function adoptPending(uid,local,remote,pending){
  if(!local||!remote||local.owner!==uid||local.back)return local; /* 讀回來的舊紀錄：線上那版就算是這台傳的，也比它新 */
  const hit=(Array.isArray(pending)?pending:[]).find(p=>isObj(p)&&p.uid===uid&&p.run===local.run&&p.from===local.n&&p.rev===remote.rev&&remote.n===p.from+1);
  return hit?{...local,n:remote.n,rev:remote.rev,base:hit.mark}:local;
 }

 /* 平常的上傳：只有自己的、有新進度才傳；force＝打贏守衛、按存檔、切走、登出 */
 function shouldPush({uid,local,now,last,force,held,pausedUntil=0}){
  if(!uid||held||!local||local.owner!==uid||local.mark===local.base||now<pausedUntil)return false;
  return !!force||now-last>=GAP;
 }

 /* 登出怎麼收：共用裝置一定清掉這台的這一局；沒傳上去就清，先放一份到紀錄格 */
 function logoutPlan({shared,keepHere,pushed}){
  const keep=!shared&&!!keepHere;
  return {clear:!keep,strip:keep,backup:!keep&&!pushed};
 }

 /* 錯誤分類：quota 額度用完／offline 沒網路／denied 被規則擋／auth 登入過期／race 版次變了／other */
 function errorKind(e){
  const code=String(e?.code||e?.message||"");
  if(code.includes("resource-exhausted"))return "quota";
  if(code==="mismatch")return "race";
  if(/unavailable|deadline-exceeded|network-request-failed|failed-precondition|timeout|offline|aborted|internal|cancelled/.test(code))return "offline";
  if(code.includes("unauthenticated")||code.includes("token-expired"))return "auth";
  if(code.includes("permission-denied"))return "denied";
  return "other";
 }

 /* 傳不傳得上去：字數照設定上限，位元組照資料庫一份文件的上限（中文一個字 3 位元組） */
 function tooBig(text){return text.length>MAX_CHARS||new TextEncoder().encode(text).length>MAX_BYTES}

 const classOf=state=>isObj(state?.classes)&&isObj(state.classes[state.cls])?state.classes[state.cls]:isObj(state)?state:{};
 const guardsWon=c=>Object.values(isObj(c.quest)?c.quest:{}).filter(q=>isObj(q)&&q.pass===true).length;

 /* 選擇畫面用的摘要（寫進線上那份的 sum，規則限 12 欄） */
 function summary(state,{place="",sec=0}={}){
  const c=classOf(state);
  return {job:String(state?.job||"builder").slice(0,12),lv:num(c.hero?.lv)||1,lit:Array.isArray(c.lit)?Math.min(c.lit.length,99):0,
   boss:Number.isFinite(c.boss)&&c.boss<=0,place:String(place).slice(0,80),sec:num(sec)};
 }
 /* 大事記號：點亮房間、打贏守衛、打贏最後一戰。變大就不等 2 分鐘 */
 function milestone(state){const c=classOf(state);return (Array.isArray(c.lit)?c.lit.length:0)+guardsWon(c)+(Number.isFinite(c.boss)&&c.boss<=0?1:0)}

 /* 投入狀況裡「看現在這一局就知道」的部分 */
 function progressStats(state,cards=0){
  const c=classOf(state),loot=isObj(c.loot)?c.loot:{},zones=isObj(c.castle?.zones)?c.castle.zones:{};
  let right=0,total=0;
  for(const [id,e] of Object.entries(isObj(c.study)?c.study:{})){
   if(id==="review"||!Array.isArray(e?.first))continue;
   for(const ok of e.first)if(typeof ok==="boolean"){total++;if(ok)right++}
  }
  return {lv:num(c.hero?.lv)||1,job:String(state?.job||"builder").slice(0,12),kills:num(loot.kills),loot:Array.isArray(loot.own)?loot.own.length:0,cards:num(cards),
   seen:Object.values(zones).reduce((a,z)=>a+(Array.isArray(z?.seen)?z.seen.length:0),0),
   lit:Array.isArray(c.lit)?c.lit.length:0,guards:guardsWon(c),boss:Number.isFinite(c.boss)&&c.boss<=0,right,total};
 }

 /* 一天一筆秒數；超過上限刪最舊的 */
 function mergeDays(old,add){
  const out={};
  for(const src of [old,add])for(const [day,sec] of Object.entries(isObj(src)?src:{}))
   if(/^\d{4}-\d{2}-\d{2}$/.test(day))out[day]=Math.min(86400,(out[day]||0)+num(sec));
  return Object.fromEntries(Object.keys(out).sort().slice(-MAX_DAYS).map(k=>[k,out[k]]));
 }

 /* players 那一份（規則 goodPlayer 允許的欄位；at 由 cloud.js 填）。
    cur＝線上原本那份，batch＝這次要加上去的 {id,days,downs,kills}，now＝progressStats（這台的進度不是本人的就給 null） */
 function playerDoc({cur,batch,now,profile,email,name,ver}){
  const old=isObj(cur?.stats)?cur.stats:{},add=isObj(batch)?batch:{},days=mergeDays(cur?.days,add.days);
  const sec=num(old.sec)+Object.values(mergeDays({},add.days)).reduce((a,b)=>a+b,0);
  const stats={...(now||{})};
  if(!now)for(const k of ["lv","job","loot","cards","seen","lit","guards","boss","right","total"])if(old[k]!==undefined)stats[k]=old[k];
  stats.sec=sec;stats.downs=num(old.downs)+num(add.downs);
  stats.kills=Math.max(num(old.kills)+num(add.kills),num(now?.kills)); /* 打怪數只增不減：換一局、舊存檔帶進來的都算得到 */
  stats.up=String(add.id||old.up||"").slice(0,40);
  return {cls:profile.cls,seat:profile.seat,name:String(name||"").slice(0,60),email:String(email||""),ver:String(ver).slice(0,16),stats,days};
 }

 /* 班級座號：班級英數 1～6 字，座號 1～99；不合回傳 null */
 function profile(cls,seat){
  const c=String(cls??"").trim(),text=String(seat??"").trim(),n=Number(text);
  return /^[0-9A-Za-z]{1,6}$/.test(c)&&/^\d{1,2}$/.test(text)&&n>=1&&n<=99?{cls:c,seat:n}:null;
 }

 return {GAP,MAX_CHARS,MAX_DAYS,QUOTA_WAIT,decide,adoptPending,shouldPush,logoutPlan,errorKind,tooBig,summary,milestone,progressStats,mergeDays,playerDoc,profile};
})();
if(typeof module!=="undefined")module.exports=CloudPlan;
