"use strict";
/* v84 城堡多區契約與切房引擎（CASTLE.on=false 時退回 v83）。 */
const CASTLE={
  on:true,
  version:1,
  trunkZone:"trunk",
  trunkStart:"trunk-hall",
  edgeMargin:40,
  edgeBufferMs:60,
  edgeNoBackMs:300,
  edgeInvulnMs:800,
  edgeInvulnCdMs:3000,
  wolfRampDelayMs:300,
  saveThrottleMs:3000,
  mobRespawnMs:60000,
  loadTimeoutMs:5000,
  foeTimeoutMs:60000,
  milestones:[50,80,100],
  bounds:{
    "cloud-pier":{x1:-10,x2:-9,y1:1,y2:4},
    "pro-01":{x1:-8,x2:-2,y1:1,y2:4},
    "trunk":{x1:-1,x2:2,y1:-1,y2:2},
    "pro-02":{x1:-1,x2:5,y1:3,y2:5},
    "pro-03":{x1:3,x2:8,y1:-2,y2:2},
    "pro-04":{x1:-8,x2:-2,y1:-4,y2:0},
    "pro-05":{x1:-1,x2:2,y1:-5,y2:-2},
    "boss":{x1:-1,x2:2,y1:-7,y2:-6},
    "ch1":{x1:-4,x2:8,y1:7,y2:12}
  },
  edgeReplace:{} /* 啟用時改走邊緣換房而隱藏的舊門，例如 {tower1:["next"],tower2:["back"]} */
};

/* 跨房執行期狀態：不進存檔；換存檔格、新遊戲、換班、讀密語、回標題時呼叫 reset() */
const CastleRun={
  phoenixUsed:new Set(),
  edgeInvulnCdUntil:0,
  edgeLockUntil:0,
  wolfRampReadyAt:0,
  mobRespawn:new Map(),
  mobRoom:"", /* 人現在在哪一間（怪的重生用）；歇腳間、守衛廳這些沒有小怪的記成空的 */
  lastMoveSaveAt:0,
  moveSaveTimer:0,
  prefetched:new Set(),
  prefetchGen:0,
  loadGen:0,
  stats:null, /* 量測記錄器（測試掛載） */
  reset(){
    this.phoenixUsed.clear();this.edgeInvulnCdUntil=0;this.edgeLockUntil=0;
    this.wolfRampReadyAt=0;this.mobRespawn.clear();this.mobRoom="";this.lastMoveSaveAt=0;
    clearTimeout(this.moveSaveTimer);this.moveSaveTimer=0;this.prefetched.clear();
    this.prefetchGen++;this.loadGen++;
  }
};

const castleOkId=v=>typeof v==="string"&&/^[\w:-]{1,36}$/.test(v);
const castleNow=()=>typeof performance!=="undefined"?performance.now():Date.now();
const castleList=(v,allow)=>{
  const set=Array.isArray(allow)?new Set(allow):null;
  const out=[],seen=new Set();
  for(const x of Array.isArray(v)?v:[]){
    if(!castleOkId(x)||seen.has(x)||(set&&!set.has(x)))continue;
    seen.add(x);out.push(x);
  }
  return out;
};
const castleCount=v=>Number.isInteger(v)&&v>0?Math.min(v,99999):0;
const castleLog=raw=>{
  const out={};
  if(typeof raw!=="object"||!raw||Array.isArray(raw))return out;
  for(const [k,v] of Object.entries(raw)){
    if(!castleOkId(k)||typeof v!=="object"||!v||Array.isArray(v))continue;
    out[k]={tries:castleCount(v.tries),hints:castleCount(v.hints),...(typeof v.first==="boolean"?{first:v.first}:{})};
  }
  return out;
};
/* v85 解謎房的盤面紀錄 {房號:紀錄}：內容由各邏輯模組 load 自己驗，這裡只擋掉奇形怪狀的東西 */
const castlePuzzle=(raw,roomIds)=>{
  const out={},plain=v=>typeof v==="object"&&!!v&&!Array.isArray(v);
  if(!plain(raw))return out;
  const ok=v=>typeof v==="boolean"||Number.isSafeInteger(v)||castleOkId(v);
  for(const [room,rec] of Object.entries(raw)){
    if(!castleOkId(room)||(roomIds&&!roomIds.includes(room))||!plain(rec))continue;
    const clean={};
    for(const [k,v] of Object.entries(rec).slice(0,16))
      if(castleOkId(k)&&(ok(v)||Array.isArray(v)&&v.length<=64&&v.every(ok)))clean[k]=Array.isArray(v)?v.slice():v;
    out[room]=clean;
  }
  return out;
};
const castleWithPuzzle=(save,puzzle)=>Object.keys(puzzle).length?{...save,puzzle}:save;
const castleNormKey=k=>typeof k==="string"?{id:k,name:k,icon:k}:{id:k.id,name:k.name||k.id,icon:k.icon||k.id};
const castleOverlap=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
/* 上下的缺口：站在缺口底下，對面那一間就要在頭上（或腳下）那一直行。
   把缺口的位置換算成大地圖上的直行，差太多就回傳說明（一直行約一個畫面寬） */
const CASTLE_COL={edge:.25,off:1};
const CASTLE_TEX_ROOM=12*1048576; /* 換房時留給下一間的空位 */
const CASTLE_TEX_CAP=128*1048576; /* 貼圖記憶體預算：v96 主角動作圖裁掉透明邊後，一間房約 75～95 MiB，其餘給鄰房預抓；以前是 164.5 */
const CASTLE_TEX_IMP=7*1048576; /* 一張小怪圖的空位 */
/* 還沒載的圖大概多大 */
const texGuess=k=>(/-bg-|^f-wall-|^c1-key-wall$/.test(k)?3.6:/^foe-.*-s$/.test(k)?6.2:.6)*1048576;
const SPARE_TEX=/^(foe-.*-s|f-wall-.*|c1-key-wall)$/; /* 隨時可以先放掉、要用再載的圖 */
const castleOffset=(key,grid,op,to)=>{
  if(op.dir!=="up"&&op.dir!=="down"||op.pass===undefined||op.pass==="boat"||!Number.isFinite(op.x))return "";
  const wide=k=>(typeof ZONES!=="undefined"&&ZONES.rooms[k]?.width)||1170,at=grid.x+op.x/wide(key)*grid.w,t=to.grid;
  if(at<t.x-CASTLE_COL.edge||at>t.x+t.w+CASTLE_COL.edge)return `缺口在第 ${at.toFixed(2)} 直行，對面的房間卻在 ${t.x}～${t.x+t.w}`;
  const back=(Castle.zones[to.zone]?.openings?.[to.id]||[]).find(o=>o.id===op.at);
  if(!Number.isFinite(back?.x))return "";
  const there=t.x+back.x/wide(to.id)*t.w;
  return Math.abs(there-at)>CASTLE_COL.off?`兩邊的缺口左右差了 ${Math.abs(there-at).toFixed(2)} 直行（最多 ${CASTLE_COL.off}）`:"";
};
const castleAdjacent=(a,b,dir)=>{
  if(dir==="right")return a.x+a.w===b.x&&a.y<b.y+b.h&&b.y<a.y+a.h;
  if(dir==="left")return b.x+b.w===a.x&&a.y<b.y+b.h&&b.y<a.y+a.h;
  if(dir==="down")return a.y+a.h===b.y&&a.x<b.x+b.w&&b.x<a.x+a.w;
  if(dir==="up")return b.y+b.h===a.y&&a.x<b.x+b.w&&b.x<a.x+a.w;
  return false;
};

const Castle={
  zones:{},
  roomIndex:{}, /* roomKey -> zoneId（全域唯一） */
  parts:{}, /* 各區自行擴充的機關零件（不可互相覆蓋） */
  activeZoneId:null,
  /* 通用區註冊：區、房、座標格、開口、能力閘、歇腳間、回音門、老師欄位、貼圖、配樂、鑰匙 */
  registerZone(id,def){
    if(!castleOkId(id))throw Error("無效的區代號："+id);
    const keys=(Array.isArray(def.keys)?def.keys:[]).map(castleNormKey);
    const bounds=def.bounds||CASTLE.bounds[id]||null;
    const z={
      id,
      name:def.name||id,
      prefix:def.prefix??def.name??id,
      chapter:def.chapter||"pro",
      stageId:def.stageId??id,
      gateKey:def.gateKey||"",
      legacyDefaultOpen:!!def.legacyDefaultOpen,
      built:def.built!==false,
      start:def.start||"",
      fallback:def.fallback||CASTLE.trunkStart,
      bgm:def.bgm||"search",
      bounds:bounds?{...bounds}:null,
      restRooms:Array.isArray(def.restRooms)?[...def.restRooms]:[],
      echoes:Array.isArray(def.echoes)?[...def.echoes]:[],
      keys:keys.map(k=>k.id),
      keyDefs:keys,
      chests:Array.isArray(def.chests)?[...def.chests]:[],
      shorts:Array.isArray(def.shorts)?[...def.shorts]:[],
      solved:Array.isArray(def.solved)?[...def.solved]:[],
      rewards:Array.isArray(def.rewards)?[...def.rewards]:[],
      textures:def.textures&&typeof def.textures==="object"?{...def.textures}:{},
      map:def.map&&typeof def.map==="object"?{...def.map}:{},
      links:Array.isArray(def.links)?def.links.map(l=>[...l]):[],
      icons:def.icons&&typeof def.icons==="object"?{...def.icons}:{},
      names:def.names&&typeof def.names==="object"?{...def.names}:{},
      rooms:{},
      openings:{},
      ...(def.extra||{})
    };
    this.zones[id]=z;
    if(def.parts)for(const [type,fn] of Object.entries(def.parts))this.registerPart(type,fn);
    if(def.rooms)for(const [rk,rdef] of Object.entries(def.rooms))this.registerRoom(id,rk,rdef);
    if(def.openings)for(const [rk,list] of Object.entries(def.openings))this.setOpenings(id,rk,list);
    if(def.edgeReplace)for(const [rk,ids] of Object.entries(def.edgeReplace))CASTLE.edgeReplace[rk]=[...ids];
    if(!this.activeZoneId&&id!==CASTLE.trunkZone)this.activeZoneId=id;
    return z;
  },
  /* 房間註冊：全域唯一，重複註冊立即丟錯 */
  registerRoom(zoneId,roomKey,def={}){
    const z=this.zones[zoneId];if(!z)throw Error("尚未註冊的區："+zoneId);
    if(Object.hasOwn(this.roomIndex,roomKey)){
      throw Error("房間代號重複："+roomKey+"（已屬於 "+this.roomIndex[roomKey]+"，不可再註冊給 "+zoneId+"）");
    }
    const grid=def.grid||{x:0,y:0,w:1,h:1};
    const r={
      id:roomKey,zone:zoneId,name:def.name||roomKey,node:def.node??roomKey,
      grid:{x:grid.x||0,y:grid.y||0,w:Math.max(1,grid.w||1),h:Math.max(1,grid.h||1)},
      kind:def.kind||"room", /* room | rest | echo | guard | boss | trunk | secret */
      built:def.built!==false,
      ability:def.ability||null, /* null | "wolf" | "bat" | "mist" */
      bg:def.bg||"",
      ledge:def.ledge||"",
      bgm:def.bgm||"",
      width:def.width||1170,
      openings:Array.isArray(def.openings)?def.openings.map(o=>({...o})):[],
      chests:Array.isArray(def.chests)?[...def.chests]:[],
      ambush:def.ambush||null,
      restId:def.restId||null,
      echoId:def.echoId||null,
      bossId:def.bossId||null,
      nextGoal:def.nextGoal||null
    };
    z.rooms[roomKey]=r;
    if(r.openings.length)z.openings[roomKey]=r.openings;
    this.roomIndex[roomKey]=zoneId;
    return r;
  },
  setOpenings(zoneId,roomKey,list){
    const z=this.zones[zoneId];if(!z)throw Error("尚未註冊的區："+zoneId);
    const ops=(Array.isArray(list)?list:[]).map(o=>({...o}));
    z.openings[roomKey]=ops;
    if(z.rooms[roomKey])z.rooms[roomKey].openings=ops;
  },
  /* 各區自行擴充機關零件：不可互相覆蓋 */
  registerPart(type,fn){
    if(typeof fn!=="function")throw Error("機關零件必須是函式："+type);
    if(Object.hasOwn(this.parts,type)||(typeof ZONE_PARTS!=="undefined"&&Object.hasOwn(ZONE_PARTS,type)&&this.parts[type]!==fn)){
      throw Error("機關零件名稱重複，不可覆蓋："+type);
    }
    this.parts[type]=fn;
    if(typeof ZONE_PARTS!=="undefined")ZONE_PARTS[type]=fn;
  },
  /* 註冊表完整性檢查（A.7）：重疊、越界、斷路、缺回程（非單向）、方向與方格不相鄰 */
  check(){
    const errs=[],cells=new Map(),stale=new Set(this.pending);
    for(const z of Object.values(this.zones)){
      for(const r of Object.values(z.rooms)){
        if(z.bounds){
          const b=z.bounds,g=r.grid;
          if(g.x<b.x1||g.x+g.w-1>b.x2||g.y<b.y1||g.y+g.h-1>b.y2){
            errs.push(`越界：${z.id}/${r.id} (${g.x},${g.y} ${g.w}x${g.h}) 超出範圍 x[${b.x1},${b.x2}] y[${b.y1},${b.y2}]`);
          }
        }
        for(let x=r.grid.x;x<r.grid.x+r.grid.w;x++){
          for(let y=r.grid.y;y<r.grid.y+r.grid.h;y++){
            const k=x+","+y;
            if(cells.has(k))errs.push(`重疊：(${k}) 同時屬於 ${cells.get(k)} 與 ${z.id}/${r.id}`);
            else cells.set(k,z.id+"/"+r.id);
          }
        }
      }
    }
    for(const z of Object.values(this.zones)){
      for(const [fromKey,ops] of Object.entries(z.openings)){
        const from=z.rooms[fromKey];
        if(!from){errs.push(`開口來源不存在：${z.id}/${fromKey}`);continue}
        for(const op of ops){
          if(!op.to)continue;
          const to=this.roomDef(op.to);
          if(!to){errs.push(`斷路：${z.id}/${fromKey}.${op.id} → 不存在的房 ${op.to}`);continue}
          if(!op.oneWay){
            const toZone=this.zones[to.zone];
            const back=(toZone?.openings[to.id]||[]).some(b=>b.to===fromKey);
            if(!back)errs.push(`缺回程：${z.id}/${fromKey}.${op.id} → ${to.zone}/${to.id} 沒有回到 ${fromKey} 的開口`);
          }
          /* v95 使用者：往哪裡走，就要到大地圖上那一邊緊鄰的房間（門、升降籠也一樣）。例外只有渡船（中間隔著雲海）和直通地底的深井（deep，要在同一直行） */
          if(op.deep){const a=from.grid,b=to.grid;if(b.x>=a.x+a.w||a.x>=b.x+b.w)errs.push(`深井不在同一直行：${z.id}/${fromKey}.${op.id} → ${op.to}`)}
          else if(op.pass==="boat"){if(op.dir==="left"?to.grid.x>=from.grid.x:to.grid.x<=from.grid.x)errs.push(`船的方向不符：${z.id}/${fromKey}.${op.id}（${op.dir}）→ ${op.to}`)}
          else if(op.dir&&!castleAdjacent(from.grid,to.grid,op.dir)){
            const mark=z.id+"/"+from.id+"."+op.id;
            if(this.pending.includes(mark)){stale.delete(mark);continue} /* v93 還沒改成新出口的舊開口 */
            errs.push(`方向不符：${z.id}/${fromKey}.${op.id} (${op.dir}) 與 ${to.zone}/${to.id} 方格不相鄰`);
          }
          const off=castleOffset(fromKey,from.grid,op,to);if(off)errs.push(`左右對不上：${z.id}/${fromKey}.${op.id} (${op.dir}) → ${op.to} ${off}`);
        }
        for(const op of ops){
          if(op.short&&z.shorts.length&&!z.shorts.includes(op.short)){
            errs.push(`未知捷徑旗標：${z.id}/${fromKey}.${op.id} 的 short「${op.short}」不在 ${z.id}.shorts 清單內`);
          }
          if(op.needShort&&z.shorts.length&&!z.shorts.includes(op.needShort)){
            errs.push(`未知捷徑旗標：${z.id}/${fromKey}.${op.id} 的 needShort「${op.needShort}」不在 ${z.id}.shorts 清單內`);
          }
          if(op.setFlag&&z.solved.length&&!z.solved.includes(op.setFlag)){ /* 不在清單的旗標，讀檔時會被清掉 */
            errs.push(`未知解題旗標：${z.id}/${fromKey}.${op.id} 的 setFlag「${op.setFlag}」不在 ${z.id}.solved 清單內`);
          }
        }
      }
    }
    for(const mark of stale)errs.push(`待辦清單過期：${mark} 已經相鄰或不存在，從 castle-grid.js 的 pending 拿掉`);
    if(typeof Passage!=="undefined"&&typeof ZONES!=="undefined")for(const z of Object.values(this.zones))
      for(const [fromKey,ops] of Object.entries(z.openings))for(const op of ops) /* 凡是宣告了 pass 的都驗，寫壞的也不能漏掉 */
        if(op.pass!==undefined)for(const why of this.checkPass(fromKey,op))errs.push(`通路資料：${z.id}/${fromKey}.${op.id} ${why}`);
    return errs;
  },
  /* v93 缺口、升降籠、飛行通道逐一驗：配對、方向、落點與支撐面、範圍、飛行碰得到 */
  checkPass(fromKey,op){
    const errs=[],from=this.roomDef(fromKey),width=ZONES.rooms[fromKey]?.width||from?.width||1170;
    const raw=key=>this.zones[this.zoneOf(key)]?.openings?.[key]||[]; /* 直接讀登記的資料：大地圖開關關著也要驗得出來 */
    const kinds=["hole","ride","flight","boat"],boat=op.pass==="boat";
    if(!kinds.includes(op.pass))errs.push(`pass「${op.pass}」不是 hole／ride／flight／boat`);
    if(!op.id)errs.push("沒有代號 id");
    if(boat?op.dir!=="left"&&op.dir!=="right":op.dir!=="up"&&op.dir!=="down")
      errs.push(boat?"船的方向 dir 要是 left 或 right":"方向 dir 要是 up 或 down");
    if((boat||op.w!==undefined)&&!(Number.isFinite(op.w)&&op.w>=PASSAGE.minWidth))
      errs.push(`通路淨寬 w=${op.w} 不合理（至少 ${PASSAGE.minWidth}）`);
    if(op.short&&!op.oneWay)errs.push("short 要和 oneWay:true 一起寫，旗標才寫得進去");
    if(!Number.isFinite(op.x))errs.push("缺口中心 x 沒寫");
    else{const [a,b]=Passage.range(op);if(a<0||b>width)errs.push(`缺口 ${a}～${b} 超出房寬 ${width}`)}
    if(!op.to||!this.roomDef(op.to))errs.push("沒有寫得出來的目的房 to");
    else{
      const back=raw(op.to).find(o=>o.id===op.at);
      if(!back)errs.push(`配對不到：${op.to} 沒有代號 ${op.at||"(空)"} 的開口`);
      else{
        if(!kinds.includes(back.pass))errs.push(`配對的 ${op.to}.${back.id} 不是缺口、升降籠、飛行通道或船`);
        else if(back.dir===op.dir)errs.push(`方向不成對：兩邊都是 ${op.dir}`);
        if(boat!==(back.pass==="boat"))errs.push(`船要兩邊都是 boat（對面是 ${back.pass||"無"}）`);
        if(boat&&back.dir!==(op.dir==="left"?"right":"left")&&back.dir!==op.dir)errs.push("兩端船的方向要相反");
        if((op.pass==="ride")!==(back.pass==="ride"))errs.push(`升降籠要兩邊都是 ride（對面是 ${back.pass||"無"}）`);
        if(op.arriveOnly&&back.arriveOnly)errs.push("兩邊都是 arriveOnly，沒有人走得過去");
        if((boat||!op.oneWay)&&(back.to!==fromKey||back.at!==op.id))errs.push(`配對的 ${op.to}.${back.id} 沒有指回 ${fromKey}.${op.id}`);
      }
    }
    /* land＝從這個口進到本房時的落腳點：和執行期同一個判斷（Passage.safeRanges） */
    const land=op.land;
    if(!Array.isArray(land)||!Number.isFinite(land[0])||!Number.isFinite(land[1]))errs.push("沒有寫落點 land:[x,y]");
    else{
      const [x,y]=land;
      if(x<PASSAGE.side||x>width-PASSAGE.side)errs.push(`落點 x=${x} 超出房寬 ${width}`);
      else if(boat&&Math.abs(x-op.x)<op.w/2+PASSAGE.clear)errs.push(`落點 x=${x} 離船邊不到 ${PASSAGE.clear}`);
      else if(!Passage.safeAt(fromKey,x,y,raw(fromKey)))
        errs.push(`落點 ${x},${y} 不安全：要在一直都在的地面或台面（platforms／steps／supports）上，離缺口邊至少 ${PASSAGE.clear}`);
    }
    if(op.pass==="flight"){
      const forms=[].concat(op.ability||[]);
      if(!forms.length||forms.some(f=>!PASSAGE.flyers.includes(f)))errs.push("飛行通道要寫 ability（bat、mist，可兩個）");
      else for(const f of forms){
        const relic=typeof RELICS!=="undefined"?RELICS[f]:null,ceil=GROUND_Y-(relic?.tiers?.[0]?.cap||240),line=Passage.seam(op);
        if(line<ceil+8||line>GROUND_Y-120)errs.push(`飛行觸發高度 ${line} ${f} 碰不到或太低（要在 ${ceil+8}～${GROUND_Y-120}）`);
      }
    }
    return errs;
  },
  /* v93 搬格子後還沒改好的舊開口（castle-grid.js 填）。整合完要是空的 */
  pending:[],
  zone(id){return id&&Object.hasOwn(this.zones,id)?this.zones[id]:null},
  zoneIds(){return Object.keys(this.zones)},
  zoneByStage(stageId){return Object.values(this.zones).find(z=>z.stageId===stageId)||null},
  zoneOf(roomKey){return this.roomIndex[roomKey]||null},
  roomDef(roomKey){const zid=this.zoneOf(roomKey);return zid?this.zones[zid].rooms[roomKey]||null:null},
  keyList(zoneId){const z=this.zone(zoneId);return z?z.keyDefs:[]},
  zoneKeys(zoneId){const z=this.zone(zoneId);return z&&z.keys.length?z.keys:null},
  activeStageId(){return this.activeZoneId?this.zones[this.activeZoneId]?.stageId||this.activeZoneId:null},
  /* 目前房間啟用的邊緣／垂直／門開口（CASTLE.on=false 時回傳空陣列） */
  openings(roomKey){
    if(!CASTLE.on)return [];
    const zid=this.zoneOf(roomKey);if(!zid)return [];
    const list=this.zones[zid].openings[roomKey];
    return Array.isArray(list)?list:[];
  },
  isEdgeReplacedDoor(roomKey,doorId){
    if(!CASTLE.on)return false;
    const ids=CASTLE.edgeReplace[roomKey];
    return Array.isArray(ids)&&ids.includes(doorId);
  },
  /* 單一老師開關檢查：沒有 gateKey 的區（如主幹）永遠開放；
     新章節欄位可缺，缺＝未開；老師身分、已通關、已進入者放行。 */
  /* v90 可以缺欄的老師開關（第 1 章）：欄不存在時，測試期間（TRIAL.on）算開放，上課期間算沒開。
     column＝試算表欄名、stageId＝這一關的 id；還沒註冊成區的關（例如 Boss 房）也能問。 */
  stageStatus(column,stageId){
    const yes={open:true,reason:""},no={open:false,reason:"老師還沒開放這一區"},trial=typeof TRIAL!=="undefined"&&TRIAL.on;
    if(typeof Teacher!=="undefined"&&Teacher.is?.())return yes;
    if(typeof S!=="undefined"&&Array.isArray(S.lit)&&S.lit.includes(stageId))return yes;
    if(typeof Gates!=="undefined"&&typeof S!=="undefined"&&Gates.entered?.has(S.cls+"/"+stageId))return yes;
    /* 第 1 章打贏的紀錄在各區自己的存檔，不在 S.lit */
    if(typeof Chapter1!=="undefined"&&(stageId==="ch1-boss"?Chapter1.beaten():Chapter1.cleared(stageId)))return yes;
    const d=typeof Gates!=="undefined"?Gates.partial||Gates.data:null;
    if(!d)return trial?yes:no;
    const cls=typeof gateClass==="function"?(gateClass(S.cls)||S.cls):String(S?.cls||"");
    if(!Object.hasOwn(d.classes,cls))return {open:false,reason:"老師還沒開放給「"+cls+"」班，班級選對了嗎？"};
    if(!Array.isArray(d.columns)||!d.columns.includes(column))return trial?yes:no;
    const open=d.classes[cls];
    return !open||open.includes(stageId)?yes:no;
  },
  /* 從大地圖走進第 1 章的關：這一輪先記下來，老師中途關欄不會把已經在裡面的人趕出去 */
  markEntered(zoneId){const z=this.zone(zoneId);if(z?.optionalGate&&typeof Gates!=="undefined")Gates.enter(z.stageId||z.id)},
  gateStatus(zoneId){
    const z=this.zone(zoneId);
    if(!z)return {open:false,reason:"找不到這一區"};
    if(!z.built)return {open:false,reason:"這一區還在整修，之後才會開放"};
    if(z.anyOf){ /* 幾關裡開了任何一關，通往它們的路就開 */
      const all=z.anyOf.map(([column,id])=>this.stageStatus(column,id));
      return all.find(g=>g.open)||all[0];
    }
    if(z.optionalGate)return this.stageStatus(z.gateKey,z.stageId||z.id);
    if(!z.gateKey)return {open:true,reason:""};
    const stageId=z.stageId||z.id;
    if(typeof Teacher!=="undefined"&&Teacher.is?.())return {open:true,reason:""};
    if(typeof S!=="undefined"&&(stageId==="boss"?S.boss<=0:Array.isArray(S.lit)&&S.lit.includes(stageId)))return {open:true,reason:""};
    if(typeof Gates!=="undefined"&&typeof S!=="undefined"&&Gates.entered?.has(S.cls+"/"+stageId))return {open:true,reason:""};
    if(typeof Gates==="undefined"||(!Gates.data&&!Gates.partial)){
      return z.legacyDefaultOpen?{open:true,reason:""}:{open:false,reason:"老師還沒開放這一區"};
    }
    const d=Gates.partial||Gates.data;
    const cls=typeof gateClass==="function"?(gateClass(S.cls)||S.cls):String(S?.cls||"");
    if(!Object.hasOwn(d.classes,cls))return {open:false,reason:"老師還沒開放給「"+cls+"」班，班級選對了嗎？"};
    const cols=Array.isArray(d.columns)?d.columns:null;
    if(cols&&!cols.includes(z.gateKey)&&!z.legacyDefaultOpen)return {open:false,reason:"老師還沒開放這一區"};
    const open=d.classes[cls];
    if(!open)return {open:true,reason:""};
    const ok=open.includes(stageId)||open.includes(z.id)||open.includes(z.gateKey);
    return ok?{open:true,reason:""}:{open:false,reason:"老師還沒開放這一區"};
  },
  isOpen(zoneId){return this.gateStatus(zoneId).open},
  /* 第一堂操作課還沒上完、也沒點亮過任何一關 */
  isFresh(state=typeof S!=="undefined"?S:null){return !state?.tutorialDone&&!(state?.lit||[]).length&&!!this.zone("cloud-pier")},
  /* 沒有原地可回時的落腳處：還沒上完第一堂課的人是雲渡口，其他人是主幹大廳 */
  fallback(){
    const pier=this.isFresh()&&this.zone("cloud-pier");
    return pier?{zone:"cloud-pier",room:pier.start,entry:"",fallback:true}:{zone:CASTLE.trunkZone,room:CASTLE.trunkStart,entry:"",fallback:true};
  },
  /* 讀檔、傳送、重生目標解析：認不得／未製作／未開放一律退回主幹 */
  resolveTarget(zoneId,roomKey,entry=""){
    const z=this.zone(zoneId)||this.zone(this.zoneOf(roomKey));
    if(!z||!z.rooms[roomKey]||!z.rooms[roomKey].built)return this.fallback();
    if(!this.isOpen(z.id))return this.fallback();
    return {zone:z.id,room:roomKey,entry:castleOkId(entry)?entry:"",fallback:false};
  },
  /* 大地圖開著時沒有「長廊」：任何要回長廊的地方都改回學生目前所在的房間（讀檔、打完關卡、離開 Boss 戰、獎勵戰結束） */
  home(keep={}){
    const cw=this.world(),t=cw.room?this.resolveTarget(cw.zone,cw.room,cw.entry):this.fallback();
    const extra={};for(const k of ["entryMessage","buffTopic","hp","mana","safe"])if(keep[k]!==undefined)extra[k]=keep[k]; /* 不帶長廊的 x 座標：站位由房間入口決定 */
    const spot=this.spot;this.spot=null; /* 畫面重建前站的位置，只用一次 */
    if(spot?.room===t.room)Object.assign(extra,{startX:spot.x,startY:spot.y});
    return Zones.data(t.room,t.entry,extra);
  },
  /* ===== 存檔契約（A.3 單一來源＋A.5 嚴格照註冊表驗證） ===== */
  knownRewards(){
    const set=new Set(),chapters=new Set();
    for(const z of Object.values(this.zones)){
      chapters.add(z.chapter||"pro");
      for(const r of z.rewards)set.add(r);
    }
    for(const ch of chapters)for(const m of CASTLE.milestones)set.add(ch+":"+m);
    return [...set];
  },
  knownEchoes(){
    const set=new Set();
    for(const z of Object.values(this.zones))for(const e of z.echoes)set.add(e);
    return [...set];
  },
  validZoneSave(raw,zoneId){
    const w=typeof raw==="object"&&raw&&!Array.isArray(raw)?raw:{};
    const id=v=>castleOkId(v)?v:"";
    const z=this.zone(zoneId);
    if(!z){
      /* 未註冊但格式合法的區原樣保留，讓舊程式讀新存檔不掉資料 */
      return castleWithPuzzle({
        here:id(w.here),safe:id(w.safe),
        solved:castleList(w.solved),
        keys:castleList(w.keys),
        chests:castleList(w.chests),
        short:castleList(w.short),
        seen:castleList(w.seen),
        log:castleLog(w.log)
      },castlePuzzle(w.puzzle));
    }
    /* 已註冊的區一律嚴格照清單過濾（無 strictSave 開關、無 64 筆上限、無寫死三把鑰匙） */
    const roomIds=Object.keys(z.rooms);
    return castleWithPuzzle({
      here:id(w.here)&&(!roomIds.length||roomIds.includes(w.here))?w.here:"",
      safe:id(w.safe),
      solved:castleList(w.solved,z.solved),
      keys:castleList(w.keys,z.keys),
      chests:castleList(w.chests,z.chests),
      short:castleList(w.short,z.shorts),
      seen:castleList(w.seen,roomIds),
      log:castleLog(w.log)
    },castlePuzzle(w.puzzle,roomIds));
  },
  validCastleWorld(raw){
    const w=typeof raw==="object"&&raw&&!Array.isArray(raw)?raw:{};
    const id=v=>castleOkId(v)?v:"";
    const hasReg=Object.keys(this.zones).length>0;
    const rawZone=id(w.zone),rawRoom=id(w.room);
    const z=rawZone?this.zone(rawZone):null;
    /* 已註冊區要檢查房間屬於該區；未註冊但格式合法的區原樣保留 */
    const zone=rawZone;
    const room=z?(Object.hasOwn(z.rooms,rawRoom)?rawRoom:""):rawRoom;
    const rest=typeof w.rest==="object"&&w.rest&&!Array.isArray(w.rest)&&castleOkId(w.rest.room)
      ?{zone:id(w.rest.zone),room:id(w.rest.room),id:id(w.rest.id)}:null;
    if(rest?.zone==="pro-01"&&rest.room==="court")rest.room="court-rest"; /* v94 前庭的歇腳門改成走得進去的房間 */
    if(w.savepoint?.kind==="spring"&&w.savepoint.zone==="pro-01"&&w.savepoint.room==="court")w.savepoint={...w.savepoint,room:"court-rest"};
    const zones={};
    if(typeof w.zones==="object"&&w.zones&&!Array.isArray(w.zones)){
      for(const [zid,zv] of Object.entries(w.zones)){
        if(!castleOkId(zid)||typeof zv!=="object"||!zv||Array.isArray(zv))continue;
        zones[zid]=this.validZoneSave(zv,zid);
      }
    }
    /* v94 存檔點、點亮過的燈、Boss 倒下時打到哪一段：沒有就不放欄位（舊存檔維持原樣） */
    const sp=w.savepoint,f=w.fallen,lamps=castleList(w.lamps);
    const savepoint=sp&&(sp.kind==="lamp"||sp.kind==="spring")&&castleOkId(sp.room)?{kind:sp.kind,zone:id(sp.zone),room:sp.room}:null;
    const fallen=f&&castleOkId(f.room)&&[1,2,3].includes(f.stage)?{room:f.room,stage:f.stage}:null;
    const echoesAllow=hasReg?this.knownEchoes():null;
    const rewardsAllow=hasReg?this.knownRewards():null;
    return {
      v:CASTLE.version,
      zone,
      room,
      entry:id(w.entry),
      rest,
      echoes:castleList(w.echoes,echoesAllow),
      rewards:castleList(w.rewards,rewardsAllow),
      zones,
      ...(savepoint?{savepoint}:{}),...(lamps.length?{lamps}:{}),...(fallen?{fallen}:{})
    };
  },
  world(){
    if(typeof S==="undefined")return this.validCastleWorld({});
    if(!S.castle)S.castle=this.migrateLegacy(S);
    return S.castle;
  },
  /* 兩份進度都在時取聯集（相容退回舊快取分頁玩過再回新版不掉進度） */
  mergeZoneSave(castleRaw,legacyRaw,zoneId){
    const a=this.validZoneSave(castleRaw,zoneId),b=this.validZoneSave(legacyRaw,zoneId);
    const z=this.zone(zoneId);
    const union=(x,y,allow)=>castleList([...(x||[]),...(y||[])],allow);
    const log={...b.log};
    for(const [k,v] of Object.entries(a.log)){
      const prev=log[k];
      if(!prev){log[k]=v;continue}
      log[k]={
        tries:Math.max(prev.tries||0,v.tries||0),
        hints:Math.max(prev.hints||0,v.hints||0),
        ...(typeof v.first==="boolean"?{first:v.first}:typeof prev.first==="boolean"?{first:prev.first}:{})
      };
    }
    const solvedAllow=z?z.solved:null,keyAllow=z?z.keys:null,chestAllow=z?z.chests:null,shortAllow=z?z.shorts:null,seenAllow=z?Object.keys(z.rooms):null;
    return castleWithPuzzle({
      here:a.here||b.here,
      safe:a.here?a.safe:(a.safe||b.safe),
      solved:union(a.solved,b.solved,solvedAllow),
      keys:union(a.keys,b.keys,keyAllow),
      chests:union(a.chests,b.chests,chestAllow),
      short:union(a.short,b.short,shortAllow),
      seen:union(a.seen,b.seen,seenAllow),
      log
    },{...b.puzzle,...a.puzzle}); /* 同一間兩邊都有時以大地圖那份為準 */
  },
  /* 唯一來源：S.castle.zones[zoneId] */
  zoneSave(zoneId){
    const cw=this.world();
    if(!cw.zones[zoneId])cw.zones[zoneId]=this.validZoneSave({},zoneId);
    return cw.zones[zoneId];
  },
  /* 舊存檔遷移：長廊→主幹對應房；城門→原房；歇腳間→同一間；認不得→主幹 */
  migrateLegacy(state){
    const base=this.validCastleWorld(state?.castle);
    if(state?.castle&&base.zone&&base.room)return base;
    const clsData=(state?.classes&&state.cls&&state.classes[state.cls])||state||{};
    const quest=clsData.quest&&typeof clsData.quest==="object"?clsData.quest:{};
    for(const [qid,q] of Object.entries(quest)){
      if(!q||typeof q!=="object"||!q.world||typeof q.world!=="object")continue;
      const zid=this.zoneByStage(qid)?.id||qid;
      const src=this.validZoneSave(q.world,zid);
      if(!base.zones[zid])base.zones[zid]=src;
      else{
        const dst=base.zones[zid];
        if(!dst.here&&src.here)dst.here=src.here;
        if(!dst.safe&&src.safe)dst.safe=src.safe;
        for(const k of ["seen","solved","keys","chests","short"])dst[k]=castleList([...dst[k],...src[k]]);
        dst.log={...src.log,...dst.log};
      }
    }
    const at=state?.resumeAt&&state.resumeAt.cls===state.cls?state.resumeAt.id:"";
    if((!at||at==="hall")&&this.isFresh(state)){
      /* 新冒險（還沒上過第一堂操作課）：從雲渡口下船開始 */
      base.zone="cloud-pier";base.room=this.zone("cloud-pier").start;base.entry="";
    }else if(at==="rest"){
      base.zone=CASTLE.trunkZone;base.room="rest";base.entry="exit";
      base.rest={zone:CASTLE.trunkZone,room:"rest",id:"rest-hall"};
    }else if(!at||at==="hall"||at==="boss"){
      base.zone=CASTLE.trunkZone;base.room=CASTLE.trunkStart;base.entry="";
    }else{
      const z=this.zoneByStage(at)||this.zone(at);
      const q=z?quest[z.stageId||z.id]:null;
      const w=q?.world;
      if(z&&w&&w.here&&(!Object.keys(z.rooms).length||z.rooms[w.here])){
        base.zone=z.id;base.room=w.here;base.entry=castleOkId(w.safe)?w.safe:"";
      }else if(z&&q?.pass&&z.rooms?.square){
        base.zone=z.id;base.room="square";base.entry="back";
      }else if(z&&z.start){
        base.zone=z.id;base.room=z.start;base.entry="";
      }else{
        base.zone=CASTLE.trunkZone;base.room=CASTLE.trunkStart;base.entry="";
      }
    }
    return base;
  },
  activeZoneFor(state){
    const at=state?.resumeAt;if(!at||at.cls!==state?.cls)return null;
    return this.zoneByStage(at.id)||this.zone(at.id);
  },
  autoMark(state){
    const parts=[];
    const cw=state?.castle;
    if(cw)parts.push(cw.zone+":"+cw.room+":"+cw.entry);
    if(cw?.savepoint)parts.push("save:"+cw.savepoint.kind+":"+cw.savepoint.room);
    for(const z of Object.values(this.zones)){
      const sid=z.stageId||z.id;
      const w=cw?.zones?.[z.id]||state?.quest?.[sid]?.world;
      if(w)parts.push(sid+":"+w.here+":"+w.safe);
    }
    return parts.join("|");
  },
  locationText(state){
    const at=state?.resumeAt;if(!at||at.cls!==state?.cls)return "";
    let z=this.activeZoneFor(state);if(!z)return "";
    const cw=state.classes?.[state.cls]?.castle||state.castle;
    /* 大地圖開著時，人在哪以目前房間為準（打完守衛記的是主幹，人其實還在城裡），讀回來也是照這個房間進 */
    const at2=CASTLE.on&&cw?.room&&this.zone(cw.zone)?.rooms[cw.room]?cw:null;
    if(at2)z=this.zone(at2.zone);
    const sid=z.stageId||z.id;
    const q=state.classes?.[state.cls]?.quest?.[sid]||state.quest?.[sid];
    const w=cw?.zones?.[z.id]||q?.world;
    if(!w||typeof ZONES==="undefined"||!ZONES.rooms)return "";
    const roomKey=at2?.room||w.here||cw?.room||q?.world?.here;
    const here=ZONES.rooms[roomKey]||ZONES.rooms[q?.pass?"square":z.start]||ZONES.rooms[z.start];
    if(!here)return "";
    const total=z.keys.length;
    const label=z.prefix||z.name;
    const tail=q?.pass?"已通過考驗，可直接再戰":total?"鑰匙 "+(w.keys?.length||0)+"/"+total:"探索中";
    return "上次停在"+label+"・"+here.name+"，"+tail;
  },
  /* ===== 貼圖查詢與預抓（A.8 跨區／不同背景安全載入） ===== */
  roomTextures(roomKey){
    const r=this.roomDef(roomKey),z=r?this.zone(r.zone):null;
    const list=[];
    if(r?.bg){
      const url=(z?.textures?.[r.bg])||(typeof ZONE_TEX!=="undefined"?ZONE_TEX[r.bg]:null);
      if(url)list.push([r.bg,url]);
    }
    if(r?.ledge)list.push(["quest-ledge-"+r.ledge,"assets/hd82/ledge-"+r.ledge+".webp"]);
    if(z?.textures){
      const sq=typeof ZONES!=="undefined"&&r.zone===ZONES.stage&&ZONES.rooms[roomKey]?.arena,skip=typeof ZONES!=="undefined"&&ZONES.rooms[roomKey]?.skipTex; /* skipTex：這間用不到的大圖 */
      for(const [k,u] of Object.entries(z.textures)){
        if(skip?.test(k)&&k!==r?.bg)continue;
        if(sq?SQUARE_Z_TEX.has(k)||k===r?.bg:!k.includes("-bg-")||k===r?.bg)list.push([k,u]);
      }
    }
    if(typeof runArtFiles==="function")list.push(...runArtFiles(roomKey)); /* v94 跑圖房的正式素材 */
    if(typeof CastleMap!=="undefined")list.push(...CastleMap.roomArt(roomKey)); /* v84 霧牆與回音門的圖 */
    if(typeof Passage!=="undefined")list.push(...Passage.roomArt(roomKey)); /* v93 缺口、跳台、拱框的圖 */
    if(typeof springArt==="function")list.push(...springArt(roomKey)); /* v95 月光泉 */
    if(typeof saveLampArt==="function")list.push(...saveLampArt(roomKey)); /* v94 存檔燈 */
    if(typeof roomFoes==="function")for(const kind of roomFoes(roomKey))list.push(["foe-"+kind+"-s",foeFile(kind,true)]); /* 這間會出場的小怪 */
    return list;
  },
  textureBytes(scene){
    let b=0;
    for(const k of scene.textures.getTextureKeys())for(const s of scene.textures.get(k).source)b+=s.width*s.height*4;
    return b;
  },
  /* 畫面上現在有東西在用的貼圖（含包在容器裡的） */
  usedTextures(scene){
    const used=new Set(),walk=list=>{for(const o of list){if(o.texture?.key)used.add(o.texture.key);if(Array.isArray(o.list))walk(o.list)}};
    walk(scene.children.list);
    return used;
  },
  pruneBeforeLoad(scene,fromKey,toKey){
    if(!scene?.textures)return;
    CastleRun.prefetchGen++;CastleRun.prefetched.clear();
    const keep=new Set([...this.roomTextures(fromKey),...this.roomTextures(toKey)].map(([k])=>k));
    const drop=[],used=this.usedTextures(scene); /* 畫面上還在用的（例如臨時跑出來的金色信鬼）一張都不能放，不然畫到一半會壞掉 */
    for(const k of scene.textures.getTextureKeys()){
      if(keep.has(k)||used.has(k))continue;
      if((k.includes("-bg-")&&!k.startsWith("f-bgmix-"))||/^foe-.*-s$/.test(k))drop.push(k);
    }
    /* 抱東西的動作圖（約 5 MiB）：下一間不搬東西、現在也沒抱著，就先讓出位置；換房取消時，下次抱起來會自己再載 */
    if(typeof ZONES==="undefined"||!ZONES.rooms[toKey]?.carry)for(const k of scene.textures.getTextureKeys())if(k.startsWith("c1-carry-")&&!used.has(k))drop.push(k);
    const put=k=>/^foe-.*-s$/.test(k)&&scene.dropFoeTexture?scene.dropFoeTexture(k):scene.dropTexture(k);
    drop.forEach(put);
    if(fromKey===toKey)return;
    /* 兩間的小怪圖會同時在：快到手機的上限時，舊房已經不在場上的先放掉；畫廊的牆面圖鋪完就不再用，下一間不需要的也一起（換房取消時由 reviveTextures 載回來） */
    const next=new Set(this.roomTextures(toKey).map(([k])=>k));
    const room=Math.max(CASTLE_TEX_ROOM,[...next].reduce((n,k)=>n+(scene.textures.exists(k)?0:texGuess(k)),0)); /* 空位照下一間實際要載多少來留 */
    for(const k of scene.textures.getTextureKeys().slice()){
      if(!/^(foe-.*-s|f-wall-.*|c1-key-wall)$/.test(k)||next.has(k)||used.has(k))continue;
      if(this.textureBytes(scene)<=CASTLE_TEX_CAP-room)break;
      put(k);
    }
  },
  /* 換房取消、人留在原地：剛才讓出去的圖載回來，小怪之後還會出場 */
  reviveTextures(scene,room){
    if(!room?.key||typeof roomFoes!=="function"||this.roomTextures(room.key).every(([k])=>scene.textures.exists(k)))return;
    this.trimTextures(scene,room.key,SPARE_TEX,CASTLE_TEX_CAP-CASTLE_TEX_ROOM);
    this.ensureRoomTextures(scene,room.key).then(ok=>{this.trimTextures(scene,room.key,SPARE_TEX);if(ok&&scene.quest===room&&!room._disposed)scene.readyFoes?.(roomFoes(room.key))});
  },
  /* 房間蓋好之後臨時還要多載圖（金色信鬼）：先讓出位置。這一間的牆面圖鋪完就不再用，下次進來會自己再載 */
  spareRoom(scene,roomKey){
    const cap=CASTLE_TEX_CAP-CASTLE_TEX_IMP;
    this.trimTextures(scene,roomKey,SPARE_TEX,cap);
    if(this.textureBytes(scene)>cap)this.trimTextures(scene,null,/^(f-wall-.*|c1-key-wall)$/,cap);
  },
  async ensureRoomTextures(scene,roomKey){
    const need=this.roomTextures(roomKey).filter(([k])=>!scene.textures.exists(k));
    if(!need.length)return true;
    let active=true;
    const gen=++CastleRun.loadGen,startRoom=scene.quest;
    const alive=()=>active&&gen===CastleRun.loadGen&&battleScene===scene&&!!scene.textures?.game?.isBooted&&(!startRoom||scene.quest===startRoom&&!startRoom._disposed);
    const load=async(k,u)=>alive()&&!!scene.loadSceneImage&&await scene.loadSceneImage(k,u,alive);
    const loadFoe=async(k,u)=>{
      if(await load(k,u))return true;
      if(!alive())return false;
      if(await load(k,u+"?retry=1"))return true;
      if(!alive())return false;
      await load(...FOE_BACKUP[k.slice(4,-2)]);return false};
    const within=(list,ms)=>{let t;return Promise.race([Promise.all(list),new Promise(res=>{t=setTimeout(()=>res([false]),ms)})]).finally(()=>clearTimeout(t))};
    const isFoe=([k])=>k.startsWith("foe-");
    try{
      const ok=await Promise.all([
        within(need.filter(e=>!isFoe(e)).map(e=>load(...e)),CASTLE.loadTimeoutMs),
        within(need.filter(isFoe).map(e=>loadFoe(...e)),CASTLE.foeTimeoutMs)]);
      return ok.flat().every(Boolean)}
    catch{return false}
    finally{active=false}
  },
  staleKey(k,toZone,keepZCv,keepBgMix,zoneKeys,withFoes){
    return zoneKeys.has(k)||k.startsWith("c1-carry-")
      ||(k.startsWith("f-bgmix-")&&k!==keepBgMix)
      ||(k.startsWith("h-elbow-")&&toZone!=="pro-02")
      ||(k.startsWith("m-cv-")&&toZone!=="pro-03")
      ||(k.startsWith("r-cv-")&&toZone!=="pro-05")
      ||(k.startsWith("c1g-empty-")&&toZone!=="ch1-giant")
      ||((k.startsWith("f-card-")||k.startsWith("f-pic-")||k.startsWith("f-frame-"))&&toZone!=="ch1-frames")
      ||(k.startsWith("z-cv-")&&!keepZCv)
      ||(withFoes&&(k.startsWith("quest-ledge-")||k.startsWith("p93-")||k.startsWith("stone-pit-")||k.startsWith("stone-slab-")||/^(run-(art|g)|foe)-/.test(k))); /* 跑圖房的道具圖：下一間用不到就放掉 */
  },
  allZoneKeys(){
    const s=new Set();
    for(const z of Object.values(this.zones))for(const k of Object.keys(z.textures||{}))s.add(k);
    if(typeof ZONE_TEX!=="undefined")for(const k of Object.keys(ZONE_TEX))s.add(k);
    return s;
  },
  pruneTextures(scene,toKey,fromZoneId=null){
    if(!scene?.textures)return;
    CastleRun.loadGen++;CastleRun.prefetchGen++;CastleRun.prefetched.clear();
    const toZone=this.zoneOf(toKey),z=this.zone(toZone),zr=typeof ZONES!=="undefined"?ZONES.rooms[toKey]:null;
    const keep=new Set(this.roomTextures(toKey).map(([k])=>k));
    const sq=typeof ZONES!=="undefined"&&toZone===ZONES.stage&&zr?.arena;
    if(z?.textures&&!sq)for(const k of Object.keys(z.textures))if(!k.includes("-bg-"))keep.add(k);
    keep.add("z-cm-fog");keep.add("z-cm-fogblob");
    if(typeof ZONES!=="undefined"&&typeof ZONE_TEX!=="undefined"&&toZone===ZONES.stage){
      if(zr?.arena){for(const k of SQUARE_Z_TEX)keep.add(k)}
      else for(const k of Object.keys(ZONE_TEX))if(!k.startsWith("z-bg-"))keep.add(k);
      if(zr?.bg)keep.add(zr.bg);
    }
    if(typeof roomFoes==="function"&&!zr?.arena){
      const rs=[toKey];
      for(const op of this.openings(toKey))if(op.to&&this.zoneOf(op.to)===toZone)rs.push(op.to);
      for(const rk of rs)for(const kind of roomFoes(rk))keep.add("foe-"+kind+"-s");
    }
    if(zr?.arena){
      if(zr.nameless&&typeof NamelessBoss!=="undefined")for(const [k] of NamelessBoss.textures())keep.add(k);
      else{
        const qd=zr.questData?.()||(!zr.questData&&typeof squareData==="function"?squareData():null);
        if(qd&&typeof questTexMap==="function")for(const k of Object.keys(questTexMap(qd)))keep.add(k);
        const pose=qd?.boss?.pose;
        if(pose){keep.add("foe-"+pose);if(pose==="guard-mason"&&typeof MASON_HEAD_ART!=="undefined")keep.add(MASON_HEAD_ART[0])}
      }
    }
    const zk=this.allZoneKeys(),kz=fromZoneId===toZone&&(toZone==="pro-01"||toZone==="pro-04"||toZone==="cloud-pier");
    const km=typeof toKey==="string"&&toKey.startsWith("frames-")?"f-bgmix-"+toKey.slice(7):"";
    for(const k of scene.textures.getTextureKeys().slice()){
      if(keep.has(k)||!this.staleKey(k,toZone,kz,km,zk,true))continue;
      if(/^foe-.*-s$/.test(k)&&scene.dropFoeTexture)scene.dropFoeTexture(k);
      else scene.dropTexture(k);
    }
    /* 守衛廳要擺主角整套招式和大守衛，用不到能力道具圖和畫裡的對面：直接放掉 */
    if(zr?.arena)for(const k of scene.textures.getTextureKeys().slice())if(!keep.has(k)&&/^(ab92-|f-beyond-)/.test(k))scene.dropTexture(k);
    this.trimTextures(scene,toKey,/^(foe-.*-s|ab92-|f-beyond-|f-wall-|c1-key-wall)/); /* 新房還沒蓋，這些放掉很安全 */
  },
  /* 隔壁房的小怪、能力道具圖、畫裡的對面留著是為了走過去不必等；超過手機的貼圖預算就放掉這一間用不到的（走過去前會再載、再畫） */
  trimTextures(scene,roomKey,spare,cap=CASTLE_TEX_CAP){
    let bytes=this.textureBytes(scene);
    if(bytes<=cap)return;
    const own=new Set(roomKey?this.roomTextures(roomKey).map(([k])=>k):[]),used=this.usedTextures(scene); /* 臨時跑出來的金色信鬼不在房間清單裡 */
    for(const k of scene.textures.getTextureKeys().slice()){
      if(own.has(k)||used.has(k)||!spare.test(k))continue;
      if(/^foe-/.test(k)&&scene.dropFoeTexture)scene.dropFoeTexture(k);else scene.dropTexture(k);
      if((bytes=this.textureBytes(scene))<=cap)return;
    }
  },
  releaseZoneTextures(scene,fromZoneId,toZoneId){
    if(!scene?.textures||!fromZoneId||fromZoneId===toZoneId)return;
    CastleRun.loadGen++;
    const keep=new Set(Object.keys(this.zone(toZoneId)?.textures||{}));
    keep.add("z-cm-fog");keep.add("z-cm-fogblob");
    if(typeof ZONES!=="undefined"&&typeof ZONE_TEX!=="undefined"&&toZoneId===ZONES.stage)
      for(const k of Object.keys(ZONE_TEX))keep.add(k);
    const zk=this.allZoneKeys(),kz=toZoneId==="pro-01"||toZoneId==="pro-04"||toZoneId==="cloud-pier";
    for(const k of scene.textures.getTextureKeys().slice()){
      if(!keep.has(k)&&this.staleKey(k,toZoneId,kz,"",zk,false))scene.dropTexture(k);
    }
  },
  /* ===== 換房規則（第 2 節） ===== */
  isPhoenixUsed(zoneId){return CastleRun.phoenixUsed.has(zoneId||this.activeZoneId||"")},
  markPhoenixUsed(zoneId){CastleRun.phoenixUsed.add(zoneId||this.activeZoneId||"")},
  resetPhoenix(zoneId){if(zoneId)CastleRun.phoenixUsed.delete(zoneId);else CastleRun.phoenixUsed.clear()},
  canSpawnMob(roomKey,idx){
    const map=CastleRun.mobRespawn.get(roomKey);if(!map)return true;
    const until=map.get(idx);return !until||castleNow()>=until;
  },
  /* 使用者 2027-01-01：離開地圖再回來，怪要重生。從別間走進來就全部放回去；同一間重建（重置）不算離開。
     菁英掉裝備機率高，不能一直進出門刷：60 秒內回來先是普通的那一種（eliteBack）。燭台會掉愛心，照舊等 60 秒 */
  enterMobRoom(roomKey){
    if(CastleRun.mobRoom===roomKey)return;
    CastleRun.mobRoom=roomKey;
    const map=CastleRun.mobRespawn.get(roomKey);if(!map)return;
    for(const [id,until] of [...map])if(typeof id==="number"){map.delete(id);if(this.canSpawnMob(roomKey,"e:"+id))map.set("e:"+id,until)}
  },
  eliteBack(roomKey,idx){return this.canSpawnMob(roomKey,"e:"+idx)},
  markMobKilled(roomKey,idx){
    if(!roomKey)return;
    let map=CastleRun.mobRespawn.get(roomKey);
    if(!map){map=new Map();CastleRun.mobRespawn.set(roomKey,map)}
    map.set(idx,castleNow()+CASTLE.mobRespawnMs);
  },
  saveOnMove(){
    const now=castleNow();
    if(typeof sessionStorage!=="undefined"&&typeof LIVE_STORE==="string"&&typeof S!=="undefined"){
      try{syncClass?.();sessionStorage.setItem(LIVE_STORE,JSON.stringify(S))}catch(e){}
    }
    if(now-CastleRun.lastMoveSaveAt>=CASTLE.saveThrottleMs){
      CastleRun.lastMoveSaveAt=now;
      clearTimeout(CastleRun.moveSaveTimer);CastleRun.moveSaveTimer=0;
      if(typeof flushAuto==="function")flushAuto(false);
      return;
    }
    if(!CastleRun.moveSaveTimer){
      CastleRun.moveSaveTimer=setTimeout(()=>{
        CastleRun.moveSaveTimer=0;CastleRun.lastMoveSaveAt=castleNow();
        if(typeof flushAuto==="function")flushAuto(false);
      },Math.max(100,CASTLE.saveThrottleMs-(now-CastleRun.lastMoveSaveAt)));
    }
  },
  flushMoveSave(){
    if(CastleRun.moveSaveTimer){
      clearTimeout(CastleRun.moveSaveTimer);CastleRun.moveSaveTimer=0;
      CastleRun.lastMoveSaveAt=castleNow();
      if(typeof flushAuto==="function")flushAuto(false);
    }
  },
  prefetchNeighbors(scene,roomKey,walkOnly){
    if(!scene?.textures||scene.mode!=="quest"||scene.cfg?.mode!=="quest")return;
    const origin=scene.quest;
    if(!origin||origin._disposed||(walkOnly&&origin.key!==roomKey))return;
    if(walkOnly&&typeof ZONES!=="undefined"&&ZONES.rooms[roomKey]?.arena)return;
    if(walkOnly)this.trimTextures(scene,roomKey,SPARE_TEX); /* 房間蓋好、畫完之後再量一次（只放隔壁的小怪圖與牆面圖） */
    const gen=CastleRun.prefetchGen,myZone=this.zoneOf(roomKey);
    const ops=[...this.openings(roomKey)];
    if(walkOnly)ops.sort((a,b)=>(a.dir==="left"?1:0)-(b.dir==="left"?1:0));
    let budget=walkOnly?this.textureBytes(scene):0;
    const CAP=CASTLE_TEX_CAP,LOAD_CAP=CASTLE_TEX_CAP+1048576;
    for(const op of ops){
      if(!op.to||op.arriveOnly||(walkOnly&&op.kind==="door"))continue;
      const def=this.roomDef(op.to);
      if(!def?.built||!this.isOpen(def.zone))continue;
      if(walkOnly&&def.zone!==myZone)continue;
      for(const [k,url] of this.roomTextures(op.to)){
        if(scene.textures.exists(k)||CastleRun.prefetched.has(k))continue;
        if(walkOnly){
          const est=texGuess(k);
          if(budget+est>CAP)continue;
          budget+=est;
        }
        CastleRun.prefetched.add(k);
        const im=new Image();im.decoding="async";
        im.onload=()=>{
          if(gen===CastleRun.prefetchGen)CastleRun.prefetched.delete(k);
          if(gen!==CastleRun.prefetchGen||!scene.textures?.game?.isBooted||scene.mode!=="quest"||scene.cfg?.mode!=="quest"||scene.quest!==origin||origin._disposed||(walkOnly&&origin.zoneId!==myZone))return;
          if(walkOnly&&this.textureBytes(scene)+im.naturalWidth*im.naturalHeight*4>LOAD_CAP)return;
          if(!scene.textures.exists(k))scene.textures.addImage(k,im);
        };
        im.onerror=()=>{if(gen===CastleRun.prefetchGen)CastleRun.prefetched.delete(k)};
        im.src=url;
      }
    }
  },
  edgeSafeLanding(scene,room,dir,fromY,opening={}){
    const w=room.data.width||1170,margin=84;
    let x=Number.isFinite(opening.toX)?opening.toX:dir==="right"?margin:dir==="left"?w-margin:(scene.hero?.x??w/2);
    /* v93 兩邊開口都寫了高度（高低出口）：落在對面那個開口的高度 */
    const back=Number.isFinite(opening.y)&&opening.at?this.openings(room.key).find(o=>o.id===opening.at):null;
    let y=Number.isFinite(opening.toY)?opening.toY:Number.isFinite(back?.y)?back.y:Number.isFinite(fromY)?Math.max(120,Math.min(GROUND_Y,fromY)):GROUND_Y;
    const half=scene.hero?.body?.halfWidth||20;
    for(const wall of room.walls||[]){
      if(!wall.solid||!wall.on?.())continue;
      if(Math.abs(x-wall.x)<wall.half+half+16){
        x=wall.edge?wall.x>0?wall.x-wall.half-half-20:wall.half+half+20:dir==="right"?wall.x-wall.half-half-20:wall.x+wall.half+half+20;
      }
    }
    const mobs=scene.mobs?.getChildren?.()||[];
    for(let tries=0;tries<4;tries++){
      const hit=mobs.find(m=>m?.body?.enable&&!m.getData("dead")&&Math.abs(m.x-x)<72&&Math.abs(m.y-y)<96);
      if(!hit)break;
      x+=(dir==="right"?80:-80);
    }
    x=Math.max(48,Math.min(w-48,x));
    if(typeof zoneSafeX==="function")x=zoneSafeX(room.data,x); /* 手機：落點不壓在搖桿、技能鈕下面 */
    return {x,y};
  },
  snapshotCarry(scene,fromKey,toKey,dir,opening={}){
    const now=scene.time.now,pnow=castleNow(),b=scene.hero?.body;
    const st=scene.cfg?.stats||{speed:3};
    const fst=typeof formStats==="function"?formStats(scene.form):null;
    const normalMax=st.speed*80*(fst?fst.speedMul:(scene.gear?.speed||1));
    let vx=b?.velocity?.x||0,vy=b?.velocity?.y||0;
    let wolfDowngraded=false;
    if(scene.form==="狼"&&(scene.autoForm||Math.abs(vx)>normalMax+1)){
      wolfDowngraded=true;
      vx=Math.sign(vx||scene.face||1)*Math.min(Math.abs(vx)||normalMax,normalMax);
    }else if(Math.abs(vx)>normalMax){
      vx=Math.sign(vx)*normalMax;
    }
    const cdLeft={};
    for(const [f,t] of Object.entries(scene.transformCdUntilByForm||{}))cdLeft[f]=Math.max(0,t-now);
    const invulnLeft=Math.max(0,(scene.invulnUntil||0)-now);
    const magicLeft=Math.max(0,(scene.magicReadyAt||0)-now);
    const dashLeft=Math.max(0,(scene.dashCdUntil||0)-now);
    const grantEdgeInvuln=!opening.reset&&pnow>=CastleRun.edgeInvulnCdUntil;
    return {
      fromKey,toKey,dir,atPerf:pnow,
      face:scene.face||1,
      vx,vy,
      form:scene.form||"人",
      auto:scene.autoForm&&scene.form==="狼"?{left:Math.max(0,scene.autoForm.until-now),hold:scene.autoForm.hold,gone:scene.autoForm.gone||0}:null, /* 一鍵狼衝要在新房接著跑完 */
      holeDX:Passage.isPass(opening)&&scene.hero?scene.hero.x-opening.x:0, /* 擺到新房之前先量：偏離缺口中心多少 */
      hp:scene.hp,mana:scene.mana,
      cdLeft,magicLeft,dashLeft,invulnLeft,
      grantEdgeInvuln,wolfDowngraded,
      wasAirborne:!(b?.blocked?.down||b?.touching?.down)&&scene.hero?.y<GROUND_Y-4,
      fromY:scene.hero?.y??GROUND_Y
    };
  },
  /* 換房確定成功才寫冷卻。snapshotCarry 只算不寫：載圖途中取消的話什麼都不能少 */
  commitCarry(carry){
    const pnow=castleNow();
    if(carry.wolfDowngraded)CastleRun.wolfRampReadyAt=pnow+CASTLE.wolfRampDelayMs;
    if(carry.grantEdgeInvuln)CastleRun.edgeInvulnCdUntil=pnow+CASTLE.edgeInvulnCdMs;
    CastleRun.edgeLockUntil=pnow+CASTLE.edgeNoBackMs;
  },
  applyCarry(scene,room,carry,opening={}){
    if(!carry)return;
    const now=scene.time.now;
    const reset=!!opening.reset; /* 同房重置：回到給定的進房位置，不做任何穿越開口的事 */
    const land=reset?{x:opening.toX,y:opening.toY}:this.edgeSafeLanding(scene,room,carry.dir,carry.wasAirborne?carry.fromY:GROUND_Y,opening);
    scene.face=carry.face;
    scene.hp=Math.max(1,Math.min(scene.maxhp,carry.hp));
    scene.mana=Math.max(0,Math.min(scene.maxMana||100,carry.mana));
    if(carry.form&&carry.form!=="人"){
      scene.autoForm=null;
      const formKey={狼:"wolf",蝙蝠:"bat",霧:"mist"}[carry.form];
      const hasSheet=!formKey||scene.textures?.exists?.("form-"+formKey+"-sheet");
      if(scene.form!==carry.form){
        scene.form=carry.form;
        if(hasSheet&&typeof scene.applyFormVisual==="function")scene.applyFormVisual(carry.form);
        else if(formKey&&typeof scene.loadFormArt==="function"){
          scene.loadFormArt(formKey).then(ok=>{if(ok&&scene.quest===room&&!scene.dead&&scene.form===carry.form)scene.applyFormVisual?.(carry.form)});
        }
      }
      if(carry.wolfDowngraded)scene.wolfRampReadyAt=now+CASTLE.wolfRampDelayMs;
    }else if(scene.autoForm){
      scene.autoForm=null;
    }
    if(!reset&&room.passage&&Math.abs(land.y-GROUND_Y)<4)land.x=Passage.safeSpot(room,land.x)[0];
    scene.hero.setPosition(land.x,land.y);
    scene.hero.setVelocity(carry.vx,carry.wasAirborne?carry.vy:0);
    scene.syncHeroBody();
    room.lastX=land.x;
    room.entry=[land.x,land.y];
    room.safe=reset&&Passage.supported(room,land.x,land.y)?room.entry:Passage.safeSpot(room,land.x,GROUND_Y);
    /* v92 換房末端照目的房的規矩收尾：禁變身的房（還沒解開時）與剛用能力穿過的出口，一律變回人形、不帶飛行、狼衝和殘留速度。
       禁二段跳由 game.js 起跳時看 data.noAirJump，這裡只把空中跳過的紀錄清掉 */
    const noForm=!!room.data?.noForm&&!room.done?.(room.data.solve);
    if(noForm||opening?.needRoute){
      scene.autoForm=null;
      if(scene.form&&scene.form!=="人"){scene.form="人";scene.batRising=false;scene.applyFormVisual?.("人")}
      scene.hero.body?.setAllowGravity?.(true);
      scene.syncHeroBody();scene.hero.setVelocity(0,0);
    }
    if(room.data?.noAirJump)scene.resetAirJump?.();
    for(const [f,left] of Object.entries(carry.cdLeft||{}))if(left>0)scene.transformCdUntilByForm[f]=now+left;
    if(carry.magicLeft>0)scene.magicReadyAt=now+carry.magicLeft;
    if(carry.dashLeft>0)scene.dashCdUntil=now+carry.dashLeft;
    /* 一鍵狼衝：左右走出去的在新房接著衝（照降速規矩），放開就照平常收尾變回人形；
       上下穿缺口、能力出口、禁變身房一律直接變回人形，不留「狼形卻沒有衝刺狀態」 */
    if(carry.form==="狼"&&carry.auto){
      const through=Passage.isPass(opening)||noForm||!!opening.needRoute;
      if(through){
        scene.form="人";scene.applyFormVisual?.("人");scene.hero.body?.setAllowGravity?.(true);scene.syncHeroBody();
      }else scene.autoForm={form:"狼",start:now,last:now,until:now+carry.auto.left,face:carry.face,startX:land.x,startY:land.y,hold:carry.auto.hold,
        gone:Math.max(carry.auto.gone,typeof WOLF_RUN!=="undefined"?WOLF_RUN.tap:0)}; /* 起步那一小段舊房走過了 */
    }
    const wantInvuln=carry.grantEdgeInvuln?Math.max(carry.invulnLeft||0,CASTLE.edgeInvulnMs):(carry.invulnLeft||0);
    scene.invulnUntil=now+wantInvuln;
    room.edgeLockUntil=now+CASTLE.edgeNoBackMs;
    room.edgeDwell=0;room.edgeDir=null;
    if(!reset)Passage.arrive(room,carry,opening); /* v93 缺口、升降籠：抵達的位置和速度照通路規矩 */
    scene.drawHud();
  },
  evalProgress(chapter="pro"){
    const cw=this.world(),zones=Object.values(this.zones).filter(z=>z.chapter===chapter&&z.built);
    let explored=0,total=0;const byZone={};
    for(const z of zones){
      const builtRooms=Object.values(z.rooms).filter(r=>r.built);
      const seen=new Set((cw.zones[z.id]?.seen)||[]);
      const got=builtRooms.filter(r=>seen.has(r.id)).length;
      explored+=got;total+=builtRooms.length;
      byZone[z.id]={explored:got,total:builtRooms.length,pct:builtRooms.length?Math.round(got*100/builtRooms.length):0,open:this.isOpen(z.id)};
    }
    const pct=total?Math.round(explored*100/total):0;
    const claimed=cw.rewards||[];
    const claimable=CASTLE.milestones.filter(m=>pct>=m&&!claimed.includes(chapter+":"+m));
    return {chapter,explored,total,pct,byZone,claimed,claimable};
  }
};
/* 大地圖要靠分區程式（zones*.js、trunk.js、pier.js）與 quest.js。缺任何一支（舊快取、網路斷一半）就整套退回信使長廊，
   城門照舊走 game.js roomFailed 的「重新載入」；存檔裡的大地圖進度原封不動，下次載齊就回到原處 */
if(typeof addEventListener==="function")addEventListener("DOMContentLoaded",()=>{
  let ok=false;
  try{ok=typeof startQuest==="function"&&zonesReady()&&["trunk","cloud-pier","pro-01"].every(id=>!!Castle.zone(id))}catch(e){}
  if(!ok)CASTLE.on=false;
  /* v85 重新整理時存檔比分區程式早讀進來，大地圖那份還沒檢查過：缺欄位、壞掉的這時補齊，不可以進場才報錯 */
  else if(typeof S!=="undefined"&&S.classes){for(const id of Object.keys(S.classes))classState(id);applyClass(S.cls)}
  /* 重新整理後的「別搶另一局的自動存檔」是在地圖載入前記的基準，這裡照載齊後的算法重記一次 */
  if(typeof autoStolen!=="undefined"&&autoStolen&&typeof progressMark==="function")stolenBase=progressMark();
  /* 主選單在分區程式載入前就畫過一次，「上次停在哪」要等地圖都在才寫得出房名 */
  if(typeof refreshTitle==="function"&&$("scr-title")&&!$("scr-title").classList.contains("hidden"))refreshTitle();
});
