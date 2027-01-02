"use strict";
/* 兩份進度合在一起（T-114）：同一個人在兩台各玩了一段，合成一份。
   管：純計算，進來兩份檢查過的進度，出去一份新的，原本的兩份不動。不管：什麼時候合、備份、上傳（cloud.js）、問玩家（cloud-ui.js）。
   規則只有一條：打到的、解開的、走過的，兩份取聯集或較大的，合完不會比任何一份少；只能有一個答案的（人在哪、穿什麼、選哪個職業）用 lead 那份。
   數量取較大、不相加：同一份進度合幾次都一樣，不能靠換裝置刷東西。 */
const SaveMerge=(()=>{
 const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const obj=v=>isObj(v)?v:{},arr=v=>Array.isArray(v)?v:[],num=v=>Number.isFinite(v)?v:0;
 const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 /* 內容一樣的只留一個，順序照 lead、再接另一份多出來的 */
 const union=(a,b)=>{const seen=new Set();return [...arr(a),...arr(b)].filter(v=>{const k=JSON.stringify(v);return !seen.has(k)&&seen.add(k)})};
 const keysOf=(a,b)=>[...new Set([...Object.keys(obj(a)),...Object.keys(obj(b))])];
 const both=(a,b,fn)=>Object.fromEntries(keysOf(a,b).map(k=>[k,fn(obj(a)[k],obj(b)[k],k)]));
 const most=(a,b)=>both(a,b,(x,y)=>Number.isFinite(x)||Number.isFinite(y)?Math.max(num(x),num(y)):copy(x??y));

 /* 等級：等級高的那份（一樣就比經驗）；強化跟著走，另一份多選的也留 */
 function hero(a,b){
  const [hi,lo]=num(b?.lv)>num(a?.lv)||num(b?.lv)===num(a?.lv)&&num(b?.xp)>num(a?.xp)?[b,a]:[a,b];
  const out={...obj(hi)},picks={...obj(lo?.picks),...obj(hi?.picks)};
  if(Object.keys(picks).length)out.picks=picks;
  return out;
 }
 /* 裝備：件數與淬鍊取聯集，碎料與擊倒數取較大，穿在身上的照 lead */
 function loot(a,b){
  a=obj(a);b=obj(b);
  const wear={...obj(b.wear),...obj(a.wear),weapon:{...obj(b.wear?.weapon),...obj(a.wear?.weapon)}},temper=most(a.temper,b.temper);
  return {...b,...a,own:union(a.own,b.own),fresh:union(a.fresh,b.fresh),wear,scraps:Math.max(num(a.scraps),num(b.scraps)),kills:Math.max(num(a.kills),num(b.kills)),
   early:Math.max(num(a.early),num(b.early)),...(Object.keys(temper).length?{temper}:{})};
 }
 const answered=q=>arr(q?.first).filter(v=>typeof v==="boolean").length;
 /* 第一次作答：只有一份答過就用那份；兩份都答過用 lead 以外那份（比較早存的），不讓重答蓋掉第一次 */
 function study(a,b){
  return both(a,b,(x,y,k)=>{
   if(k==="review")return {...obj(x),...obj(y)};
   x=obj(x);y=obj(y);const long=arr(x.first).length>=arr(y.first).length?x:y;
   const out={...x,...y,first:arr(long.first).map((_,i)=>typeof arr(y.first)[i]==="boolean"?y.first[i]:typeof arr(x.first)[i]==="boolean"?x.first[i]:null),
    miss:Math.max(num(x.miss),num(y.miss)),lose:Math.max(num(x.lose),num(y.lose))};
   /* 次數要成對：拿次數多的那一份；有一份答過卻沒記次數（舊紀錄）就當不知道 */
   delete out.tries;delete out.hints;
   const counts=[x,y].filter(q=>answered(q));
   if(counts.length&&counts.every(q=>q.tries)){const t=counts.reduce((m,q)=>q.tries>m.tries?q:m);out.tries=t.tries;out.hints=num(t.hints)}
   return out;
  });
 }
 /* 大地圖：每一區交給 Castle.mergeZoneSave；人在哪、睡過哪張床照 lead */
 function castle(a,b,Castle){
  if(!a||!b)return copy(a||b);
  const out={...b,...a};
  for(const k of ["savepoint","fallen"])if(!a[k])delete out[k]; /* 沒有就是沒有，不從另一份撿回來 */
  for(const k of ["echoes","rewards","lamps"]){const list=union(a[k],b[k]);if(list.length||k!=="lamps")out[k]=list}
  out.rest=a.rest||b.rest||null;
  out.zones=both(a.zones,b.zones,(x,y,id)=>x&&y?Castle.mergeZoneSave(x,y,id):copy(x||y));
  return out;
 }
 function quest(a,b,zones,Castle){
  return both(a,b,(x,y,id)=>{
   x=obj(x);y=obj(y);
   const out={...y,...x,talk:!!(x.talk||y.talk),pass:!!(x.pass||y.pass),found:union(x.found,y.found),lose:Math.max(num(x.lose),num(y.lose))};
   if(x.answered||y.answered)out.answered=Math.max(num(x.answered),num(y.answered));
   const zid=Castle.zoneByStage(id)?.id||id,world=zones[zid]||(x.world&&y.world?Castle.mergeZoneSave(x.world,y.world,zid):x.world||y.world);
   if(world)out.world=copy(world);
   return out;
  });
 }
 /* 課堂明細：另一份多出來的排在前面，這堂從第幾筆開始跟著往後移 */
 function log(a,b){
  const mine=new Set(arr(a.log).map(v=>JSON.stringify(v))),extra=arr(b.log).filter(v=>!mine.has(JSON.stringify(v)));
  return {log:[...extra,...arr(a.log)],...(Number.isSafeInteger(a.lessonFrom)?{lessonFrom:a.lessonFrom+extra.length}:{})};
 }
 function klass(a,b,Castle){
  const world=castle(a.castle,b.castle,Castle),low=Math.min(Number.isFinite(a.boss)?a.boss:100,Number.isFinite(b.boss)?b.boss:100);
  const out={...b,...a,...log(a,b),boss:low,hero:hero(a.hero,b.hero),loot:loot(a.loot,b.loot),study:study(a.study,b.study),
   exp:most(a.exp,b.exp),relicLevels:most(a.relicLevels,b.relicLevels),moonShards:Math.max(num(a.moonShards),num(b.moonShards)),
   relics:both(a.relics,b.relics,(x,y)=>!!(x||y)),bossSubmit:a.bossSubmit||b.bossSubmit||null,quest:quest(a.quest,b.quest,obj(world?.zones),Castle)};
  for(const k of ["lit","clues","bossStages","bossSeen","equipment","shardsCollected","told","skipped"])out[k]=union(a[k],b[k]);
  for(const k of ["bossShardGranted","hallChest","jobPass"])out[k]=!!(a[k]||b[k]);
  if(world)out.castle=world;
  return copy(out);
 }

 /* lead＝人在哪、穿什麼照它（正在玩的、或比較新的那份）；run 一樣＝同一局分岔出去的，時數取較長，不同局才相加 */
 function merge(lead,other,{Castle,sameRun=false}){
  const own=s=>{const c=obj(obj(s.classes)[s.cls]);return isObj(c.castle)?c:{...c,castle:Castle.migrateLegacy(s)}}; /* 很舊的存檔還沒有大地圖那一份 */
  const out=copy({...other,...lead}),a=obj(lead.classes),b=obj(other.classes);
  const A={...a,[lead.cls]:own(lead)},B={...b,[other.cls]:own(other)};
  out.classes=both(A,B,(x,y)=>x&&y?klass(x,y,Castle):copy(x||y));
  /* 兩台目前的班級不一樣：還是同一個人，兩邊目前玩的那一份要合進現在這班 */
  if(lead.cls!==other.cls)out.classes[lead.cls]=klass(out.classes[lead.cls],B[other.cls],Castle);
  /* S 上的同名欄位只是目前班級的別名，讀進來時會重接；留著舊的反而會混淆 */
  for(const k of [...Object.keys(out.classes[lead.cls]),"cloud","autoRev","trialLevels"])delete out[k];
  out.tutorialDone=!!(lead.tutorialDone||other.tutorialDone);
  const sec=[num(lead.playSec),num(other.playSec)];out.playSec=sameRun?Math.max(...sec):sec[0]+sec[1];
  for(const k of ["slot","slotAt","savedStep","savedMark"])delete out[k]; /* 合好的這份還沒存進任何一格 */
  return out;
 }
 return {merge};
})();
if(typeof module!=="undefined")module.exports=SaveMerge;
