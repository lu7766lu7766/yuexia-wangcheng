/* 地圖上走過的角落：每間房照實際大小切成小格（寬約三分之一個畫面、高一個畫面），記下人真的到過哪幾格。
   只管紀錄與查詢，不管怎麼畫（castle-map.js、castle-map-mini.js）。
   存檔放在各區的 trod：{房號:"欄x列:到過的格子"}；整間走完就拿掉，所以「去過、但沒有這一筆」＝整間都走過（舊存檔、旅誌密語也是這樣）。 */
"use strict";
const CASTLE_CELL={w:390,h:540,max:30};
const castleCells=v=>{
  const t=typeof v==="string"&&/^(\d{1,2})x(\d{1,2}):([0-9a-z]{1,6})$/.exec(v);if(!t)return null;
  const c=+t[1],r=+t[2],m=parseInt(t[3],36);
  return c>0&&r>0&&c*r<=CASTLE_CELL.max&&m<2**(c*r)-1?{c,r,m}:null;
};
const castleCellText=({c,r,m})=>c+"x"+r+":"+m.toString(36);
const castleCellsFull=({c,r,m})=>m===2**(c*r)-1;
/* 換成另一種切法：房間改大改小之後，舊的紀錄照位置搬過去 */
const castleCellsAs=(t,c,r)=>{
  if(t.c===c&&t.r===r)return t;
  let m=0;
  for(let y=0;y<r;y++)for(let x=0;x<c;x++){
    const ox=Math.floor((x+.5)/c*t.c),oy=Math.floor((y+.5)/r*t.r);
    if(t.m>>(oy*t.c+ox)&1)m|=1<<(y*c+x);
  }
  return {c,r,m};
};
const castleTrod=(raw,roomIds)=>{
  const out={};if(typeof raw!=="object"||!raw||Array.isArray(raw))return out;
  for(const [room,v] of Object.entries(raw))if(castleOkId(room)&&(!roomIds||roomIds.includes(room))&&castleCells(v))out[room]=v;
  return out;
};
/* 兩份存檔合在一起：哪一份整間走過就算整間走過，都只走一部分就加起來 */
const castleTrodMerge=(a,b)=>{
  const out={};
  for(const k of new Set([...Object.keys(a.trod||{}),...Object.keys(b.trod||{})])){
    const x=castleCells(a.trod?.[k]),y=castleCells(b.trod?.[k]);
    if(!x&&a.seen?.includes(k)||!y&&b.seen?.includes(k))continue;
    if(!x||!y){out[k]=castleCellText(x||y);continue}
    const sum={c:x.c,r:x.r,m:x.m|castleCellsAs(y,x.c,x.r).m};
    if(!castleCellsFull(sum))out[k]=castleCellText(sum);
  }
  return out;
};
const castleWithTrod=(save,trod)=>Object.keys(trod).length?{...save,trod}:save;

if(typeof Castle!=="undefined")Object.assign(Castle,{
  /* 第一次走進來：從一格都沒有開始記 */
  trodStart(w,key){(w.trod||={})[key]="1x1:0"},
  /* 這間房走過的格子；null＝整間都走過 */
  trodOf(w,key){return castleCells(w?.trod?.[key])},
  /* 這間房該切成幾欄幾列 */
  trodGrid(key,width){
    const d=(typeof ZONES!=="undefined"&&ZONES.rooms[key])||{},n=(v,size,most)=>Math.max(1,Math.min(most,Math.round(v/size)));
    const r=n((d.rise||0)+540,CASTLE_CELL.h,4);
    return {c:n(width||d.width||1170,CASTLE_CELL.w,Math.floor(CASTLE_CELL.max/r)),r};
  },
  /* 人走到 at（房間裡左右、高低 0～1）：記下這一格；衝得很快時中間經過的那一格一起算（跳得更遠＝被送到別處，不算走過）。有新的格子才回傳 true */
  trodStep(w,key,at,width,run){
    const old=this.trodOf(w,key);if(!old||!at)return false;
    const {c,r}=this.trodGrid(key,width),cell=(v,n)=>Math.max(0,Math.min(n-1,Math.floor(v*n))),x=cell(at.x,c),y=cell(at.y,r);
    if(run.x===x&&run.y===y)return false;
    const from=run.y===y&&Math.abs(run.x-x)<=2?run.x:x,t={...castleCellsAs(old,c,r)},was=t.m;
    for(let i=Math.min(from,x);i<=Math.max(from,x);i++)t.m|=1<<(y*c+i);
    run.x=x;run.y=y;
    if(t.m===was&&old.c===c&&old.r===r)return false;
    if(castleCellsFull(t)){delete w.trod[key];if(!Object.keys(w.trod).length)delete w.trod}
    else w.trod[key]=castleCellText(t);
    return true;
  },
  /* 這個出口所在的那一格走過沒（沒走到的出口不先畫在地圖上） */
  trodExit(t,key,op){
    if(!t||!op)return !t;
    const d=(typeof ZONES!=="undefined"&&ZONES.rooms[key])||{},rise=d.rise||0,side=op.dir==="left"||op.dir==="right";
    const at=side?(op.dir==="left"?0:.999):Number.isFinite(op.x)?op.x/(d.width||1170):null;if(at===null)return true;
    const x=Math.max(0,Math.min(t.c-1,Math.floor(at*t.c)));
    const high=Number.isFinite(op.y)?(op.y+rise)/(GROUND_Y+rise):op.dir==="up"?0:1,y=Math.max(0,Math.min(t.r-1,Math.floor(high*t.r)));
    return !!(t.m>>(y*t.c+x)&1);
  }
});
