"use strict";
/* 教師投入狀況的資料整理、篩選、排序、統計與匯出格式。
   管：純計算。不管：登入、讀取資料庫、畫面、下載。 */
const TeacherCloudPlan=(()=>{
 const DAY_MS=86400000,MAX_DAYS=400,MAX_COUNT=1e9,MAX_DATE=Date.UTC(2200,0,1);
 const locale=new Intl.Collator("zh-Hant",{numeric:true});
 const counts=["sec","lv","kills","downs","loot","cards","seen","lit","guards","right","total"];
 const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
 const short=(v,max)=>typeof v==="string"?v.slice(0,max):"";
 const count=(v,max=MAX_COUNT)=>Number.isSafeInteger(v)&&v>=0?Math.min(v,max):null;
 const dayKey=time=>{
  const d=new Date(time);
  return new Date(time-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
 };
 function validDay(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value);
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
 }
 function atMillis(at){
  try{
   const n=at?.toMillis?.();
   return Number.isFinite(n)&&n>=Date.UTC(2000,0,1)&&n<MAX_DATE?Math.floor(n):null;
  }catch(e){return null}
 }
 function cleanDays(days){
  if(!obj(days))return {};
  return Object.fromEntries(Object.keys(days).filter(validDay).sort().slice(-MAX_DAYS)
   .map(day=>[day,count(days[day],86400)]).filter(([,sec])=>sec!==null));
 }
 function normalize(entries){
  return entries.map(({uid,data})=>{
   const d=obj(data)?data:{},s=obj(d.stats)?d.stats:{},stats={};
   for(const key of counts){
    const n=count(s[key]);if(n!==null)stats[key]=n;
   }
   if(typeof s.boss==="boolean")stats.boss=s.boss;
   if(typeof s.job==="string")stats.job=short(s.job,12);
   if(typeof s.up==="string")stats.up=short(s.up,40);
   if(stats.right>stats.total)stats.right=stats.total;
   return {uid:short(uid,1500),cls:typeof d.cls==="string"&&/^[0-9A-Za-z]{1,6}$/.test(d.cls)?d.cls:"",
    seat:Number.isInteger(d.seat)&&d.seat>=1&&d.seat<=99?d.seat:null,
    name:short(d.name,60),email:short(d.email,320),at:atMillis(d.at),ver:short(d.ver,16),stats,days:cleanDays(d.days)};
  });
 }
 const classes=rows=>[...new Set(rows.map(r=>r.cls).filter(Boolean))].sort(locale.compare);
 const ratio=s=>s.total>0&&s.right!==undefined?s.right/s.total:null;
 function after(row,archive,today){
  const played=Object.entries(row.days);
  if(played.length)return played.some(([day,sec])=>sec>0&&day>archive&&day<=today);
  return row.stats.sec>0&&row.at!==null&&dayKey(row.at)>archive&&dayKey(row.at)<=today;
 }

 function rowsFor(rows,{cls="",archive="",archived=false,today=dayKey(Date.now())}={}){
  const cutoff=Date.parse(today),start=new Date(cutoff-6*DAY_MS).toISOString().slice(0,10),seats=new Map();
  const visible=rows.filter(r=>(!cls||r.cls===cls)&&(!archive||after(r,archive,today)!==archived));
  const key=r=>r.cls&&r.seat!==null?r.cls+":"+r.seat:null;
  for(const r of rows){const k=key(r);if(k)seats.set(k,(seats.get(k)||0)+1)}
  return visible.map(r=>({...r,duplicate:seats.get(key(r))>1,
   week:Object.entries(r.days).reduce((sum,[day,sec])=>day>=start&&day<=today?sum+sec:sum,0)}));
 }
 function summary(rows){
  const sec=rows.reduce((sum,r)=>sum+(r.stats.sec||0),0);
  return {people:rows.length,average:rows.length?Math.round(sec/rows.length):0,active:rows.filter(r=>r.week>0).length};
 }
 const by={seat:r=>r.seat,name:r=>r.name||null,sec:r=>r.stats.sec,week:r=>r.week,at:r=>r.at,lv:r=>r.stats.lv,
  progress:r=>r.stats.lit===undefined&&r.stats.guards===undefined&&r.stats.boss===undefined?null:
   [r.stats.lit||0,r.stats.guards||0,Number(!!r.stats.boss)],
  seen:r=>r.stats.seen,kills:r=>r.stats.kills,downs:r=>r.stats.downs,loot:r=>r.stats.loot,cards:r=>r.stats.cards,ratio:r=>ratio(r.stats)};
 function compare(a,b,dir=1){
  if(a==null)return b==null?0:1;
  if(b==null)return -1;
  if(Array.isArray(a))return dir*(a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
  return dir*(typeof a==="number"?a-b:locale.compare(a,b));
 }
 function sorted(rows,key="seat",dir=1){
  const primary=Object.hasOwn(by,key)?by[key]:by.seat;
  return [...rows].sort((a,b)=>compare(primary(a),primary(b),dir)||compare(a.seat,b.seat)||
   locale.compare(a.cls,b.cls)||locale.compare(a.name,b.name)||locale.compare(a.uid,b.uid));
 }

 /* 公式防護只套用文字；雙引號、逗號與換行照 CSV 規格保留。 */
 function csvCell(value){
  let text=String(value??"");
  if(typeof value==="string"&&/^(?:[\t\r\n]|\s*[=+\-@])/u.test(text))text="'"+text;
  return /[",\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
 }
 const CSV=[
  ["班級",r=>r.cls],["座號",r=>r.seat],["名字",r=>r.name],["信箱",r=>r.email],
  ["遊玩秒數",r=>r.stats.sec],["最近 7 天秒數",r=>r.week],["最後遊玩",r=>r.at===null?"":new Date(r.at).toISOString()],
  ["等級",r=>r.stats.lv],["職業",r=>r.stats.job],["點亮房間",r=>r.stats.lit],["守衛",r=>r.stats.guards],
  ["破關",r=>r.stats.boss===undefined?"":Number(r.stats.boss)],["地圖探索",r=>r.stats.seen],["擊倒",r=>r.stats.kills],
  ["倒下",r=>r.stats.downs],["寶物",r=>r.stats.loot],["知識卡",r=>r.stats.cards],
  ["答對",r=>r.stats.right],["題數",r=>r.stats.total],["答對率",r=>ratio(r.stats)===null?"":(ratio(r.stats)*100).toFixed(1)+"%"],
  ["每日秒數",r=>JSON.stringify(r.days)],["版本",r=>r.ver],["同步批次",r=>r.stats.up],["帳號編號",r=>r.uid],
  ["同座號",r=>r.duplicate?"是":""]
 ];
 function csv(rows){
  const lines=[CSV.map(([name])=>csvCell(name)).join(",")];
  for(const row of rows)lines.push(CSV.map(([,get])=>csvCell(get(row))).join(","));
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
 }
 return {dayKey,validDay,normalize,classes,ratio,rowsFor,summary,sorted,csv};
})();
if(typeof module!=="undefined")module.exports=TeacherCloudPlan;
