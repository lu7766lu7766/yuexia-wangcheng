"use strict";
/* v84 城堡大地圖通用多區契約＋切房規則＋跨房執行期狀態。
   CASTLE.on=false 時所有關卡與城門流程照舊（v83）；開著時啟用走過邊緣換房原型。
   新章節各自註冊到 Castle.zones，核心引擎不寫死 "pro-01"、64 筆上限或三把鑰匙。 */
const CASTLE={
  on:false,
  mode:"inscene", /* 原型比較："restart"（重啟 Explore 但減少重建）｜"inscene"（同場景內換房） */
  version:1,
  trunkZone:"trunk",
  trunkStart:"trunk-hall",
  edgeMargin:40, /* 離邊界多少 px 內開始算貼邊 */
  edgeBufferMs:60, /* 貼邊防誤觸緩衝（連續朝邊界推進才換房） */
  edgeNoBackMs:300, /* 進房後多久內不折返 */
  edgeInvulnMs:800, /* 進房無敵長度 */
  edgeInvulnCdMs:3000, /* 來回換房不反覆刷新無敵的冷卻窗 */
  wolfRampDelayMs:300, /* 狼極速／自動狼衝換房降速後，多久才重新累積 */
  saveThrottleMs:3000, /* 一般換房存檔節流 */
  mobRespawnMs:60000, /* 同區來回換房不復活剛打死的怪／不重掉寶 */
  milestones:[50,80,100], /* 本章探索裝備里程碑（每檔限領一次） */
  edgeReplace:{} /* 原型期用：開啟時改走邊緣換房而隱藏的舊門，例如 {tower1:["next"],tower2:["back"]} */
};

/* 跨房執行期狀態：不進存檔，避免來回換房刷無敵、鳳凰羽、掉寶或重複預抓 */
const CastleRun={
  phoenixUsed:new Set(),
  edgeInvulnCdUntil:0,
  edgeLockUntil:0,
  wolfRampReadyAt:0,
  mobRespawn:new Map(),
  lastMoveSaveAt:0,
  moveSaveTimer:0,
  prefetched:new Set(),
  stats:null, /* 原型量測記錄器（測試掛載） */
  reset(){
    this.phoenixUsed.clear();this.edgeInvulnCdUntil=0;this.edgeLockUntil=0;
    this.wolfRampReadyAt=0;this.mobRespawn.clear();this.lastMoveSaveAt=0;
    clearTimeout(this.moveSaveTimer);this.moveSaveTimer=0;this.prefetched.clear();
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
const castleLog=(raw)=>{
  const out={};
  if(typeof raw!=="object"||!raw||Array.isArray(raw))return out;
  for(const [k,v] of Object.entries(raw)){
    if(!castleOkId(k)||typeof v!=="object"||!v||Array.isArray(v))continue;
    out[k]={tries:castleCount(v.tries),hints:castleCount(v.hints),...(typeof v.first==="boolean"?{first:v.first}:{})};
  }
  return out;
};

const Castle={
  zones:{},
  roomIndex:{}, /* roomKey -> zoneId */
  activeZoneId:null,
  /* 通用註冊：區、房、座標格、開口、能力閘、歇腳間、回音門、老師欄位、鑰匙／寶箱清單 */
  registerZone(id,def){
    if(!castleOkId(id))throw Error("無效的區代號："+id);
    const z={
      id,
      name:def.name||id,
      chapter:def.chapter||"pro",
      stageId:def.stageId??id,
      gateKey:def.gateKey||"",
      legacyDefaultOpen:!!def.legacyDefaultOpen,
      built:def.built!==false,
      start:def.start||"",
      fallback:def.fallback||CASTLE.trunkStart,
      restRooms:Array.isArray(def.restRooms)?[...def.restRooms]:[],
      echoes:Array.isArray(def.echoes)?[...def.echoes]:[],
      keys:Array.isArray(def.keys)?[...def.keys]:[],
      chests:Array.isArray(def.chests)?[...def.chests]:[],
      shorts:Array.isArray(def.shorts)?[...def.shorts]:[],
      solved:Array.isArray(def.solved)?[...def.solved]:[],
      rewards:Array.isArray(def.rewards)?[...def.rewards]:[],
      strictSave:!!def.strictSave,
      rooms:{},
      openings:{},
      ...(def.extra||{})
    };
    this.zones[id]=z;
    if(def.rooms)for(const [rk,rdef] of Object.entries(def.rooms))this.registerRoom(id,rk,rdef);
    if(def.openings)for(const [rk,list] of Object.entries(def.openings))z.openings[rk]=list.map(o=>({...o}));
    if(def.edgeReplace)for(const [rk,ids] of Object.entries(def.edgeReplace))CASTLE.edgeReplace[rk]=[...ids];
    if(!this.activeZoneId)this.activeZoneId=id;
    return z;
  },
  registerRoom(zoneId,roomKey,def={}){
    const z=this.zones[zoneId];if(!z)throw Error("尚未註冊的區："+zoneId);
    const grid=def.grid||{x:0,y:0,w:1,h:1};
    const r={
      id:roomKey,zone:zoneId,name:def.name||roomKey,node:def.node??roomKey,
      grid:{x:grid.x||0,y:grid.y||0,w:Math.max(1,grid.w||1),h:Math.max(1,grid.h||1)},
      kind:def.kind||"room", /* room | rest | echo | guard | boss | trunk | secret */
      built:def.built!==false,
      ability:def.ability||null, /* null | "wolf" | "bat" | "mist" */
      bg:def.bg||"",
      width:def.width||1170,
      openings:Array.isArray(def.openings)?def.openings.map(o=>({...o})):(z.openings[roomKey]||[]),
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
  zone(id){return id&&Object.hasOwn(this.zones,id)?this.zones[id]:null},
  zoneIds(){return Object.keys(this.zones)},
  zoneByStage(stageId){return Object.values(this.zones).find(z=>z.stageId===stageId)||null},
  zoneOf(roomKey){return this.roomIndex[roomKey]||null},
  roomDef(roomKey){const zid=this.zoneOf(roomKey);return zid?this.zones[zid].rooms[roomKey]||null:null},
  zoneKeys(zoneId){const z=this.zone(zoneId);return z&&z.keys.length?z.keys:null},
  zoneChests(zoneId){const z=this.zone(zoneId);return z&&z.chests.length?z.chests:null},
  zoneFlags(zoneId){const z=this.zone(zoneId);return z&&z.solved.length?z.solved:null},
  activeStageId(){return this.activeZoneId?this.zones[this.activeZoneId]?.stageId||this.activeZoneId:null},
  /* 目前房間啟用的邊緣開口（CASTLE.on=false 時回傳空陣列，維持舊門運作） */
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
  /* 單一老師開關檢查：步行、傳送、讀檔、重生都呼叫這支。
     新章節欄位可缺，缺＝未開；老師身分、已通關、已進入者放行。 */
  gateStatus(zoneId){
    const z=this.zone(zoneId);
    if(!z)return {open:false,reason:"找不到這一區"};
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
    if(cols&&z.gateKey&&!cols.includes(z.gateKey)&&!z.legacyDefaultOpen)return {open:false,reason:"老師還沒開放這一區"};
    const open=d.classes[cls];
    if(!open)return {open:true,reason:""};
    const key=open.includes(stageId)||open.includes(z.id)||(z.gateKey&&open.includes(z.gateKey));
    return key?{open:true,reason:""}:{open:false,reason:"老師還沒開放這一區"};
  },
  isOpen(zoneId){return this.gateStatus(zoneId).open},
  /* 讀檔、傳送、重生目標解析：認不得或未開放一律退回主幹 */
  resolveTarget(zoneId,roomKey,entry=""){
    const z=this.zone(zoneId)||this.zone(this.zoneOf(roomKey));
    if(!z||!z.rooms[roomKey]||!z.rooms[roomKey].built)return {zone:CASTLE.trunkZone,room:CASTLE.trunkStart,entry:"",fallback:true};
    if(!this.isOpen(z.id))return {zone:CASTLE.trunkZone,room:CASTLE.trunkStart,entry:"",fallback:true};
    return {zone:z.id,room:roomKey,entry:castleOkId(entry)?entry:"",fallback:false};
  },
  /* ===== 存檔契約（第 6 節）：按區分開存，無 64 筆上限、無寫死三把鑰匙 ===== */
  validZoneSave(raw,zoneId){
    const w=typeof raw==="object"&&raw&&!Array.isArray(raw)?raw:{};
    const z=this.zone(zoneId);
    const keyAllow=z&&z.keys.length?z.keys:(zoneId==="pro-01"?["drop","moon","bell"]:null);
    const strict=!!(z&&z.strictSave);
    const chestAllow=strict&&z.chests.length?z.chests:null;
    const solvedAllow=strict&&z.solved.length?z.solved:null;
    const shortAllow=strict&&z.shorts.length?z.shorts:null;
    const seenAllow=strict&&Object.keys(z.rooms).length?Object.keys(z.rooms):null;
    return {
      seen:castleList(w.seen,seenAllow),
      solved:castleList(w.solved,solvedAllow),
      keys:castleList(w.keys,keyAllow),
      chests:castleList(w.chests,chestAllow),
      short:castleList(w.short,shortAllow),
      log:castleLog(w.log)
    };
  },
  validCastleWorld(raw){
    const w=typeof raw==="object"&&raw&&!Array.isArray(raw)?raw:{};
    const id=v=>castleOkId(v)?v:"";
    const rest=typeof w.rest==="object"&&w.rest&&!Array.isArray(w.rest)&&castleOkId(w.rest.room)
      ?{zone:id(w.rest.zone),room:id(w.rest.room),id:id(w.rest.id)}:null;
    const zones={};
    if(typeof w.zones==="object"&&w.zones&&!Array.isArray(w.zones)){
      for(const [zid,zv] of Object.entries(w.zones)){
        if(!castleOkId(zid)||typeof zv!=="object"||!zv||Array.isArray(zv))continue;
        if(Object.keys(this.zones).length&&!this.zone(zid)&&!/^(pro|ch\d+|trunk)[\w-]*$/.test(zid))continue;
        zones[zid]=this.validZoneSave(zv,zid);
      }
    }
    return {
      v:CASTLE.version,
      zone:id(w.zone),
      room:id(w.room),
      entry:id(w.entry),
      rest,
      echoes:castleList(w.echoes),
      rewards:castleList(w.rewards),
      zones
    };
  },
  world(){
    if(typeof S==="undefined")return this.validCastleWorld({});
    if(!S.castle)S.castle=this.migrateLegacy(S);
    return S.castle;
  },
  zoneSave(zoneId){
    const cw=this.world();
    if(!cw.zones[zoneId])cw.zones[zoneId]=this.validZoneSave({},zoneId);
    return cw.zones[zoneId];
  },
  /* 舊存檔遷移（第 6 節）：長廊→主幹對應房；城門→原房；歇腳間→同一間；認不得→主幹 */
  migrateLegacy(state){
    const base=this.validCastleWorld(state?.castle);
    if(state?.castle&&base.zone&&base.room)return base;
    const clsData=(state?.classes&&state.cls&&state.classes[state.cls])||state||{};
    const quest=clsData.quest&&typeof clsData.quest==="object"?clsData.quest:{};
    /* 把各區舊的 q.world 搬進 castle.zones[zoneId] */
    for(const [qid,q] of Object.entries(quest)){
      if(!q||typeof q!=="object"||!q.world||typeof q.world!=="object")continue;
      const zid=this.zoneByStage(qid)?.id||qid;
      if(!base.zones[zid])base.zones[zid]=this.validZoneSave(q.world,zid);
      else{
        const dst=base.zones[zid],src=this.validZoneSave(q.world,zid);
        for(const k of ["seen","solved","keys","chests","short"])dst[k]=castleList([...dst[k],...src[k]]);
        dst.log={...src.log,...dst.log};
      }
    }
    const at=state?.resumeAt&&state.resumeAt.cls===state.cls?state.resumeAt.id:"";
    if(at==="rest"){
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
  /* 給 slots.js 使用的通用位置文字與變更標記（不再寫死 pro-01） */
  activeZoneFor(state){
    const at=state?.resumeAt;if(!at||at.cls!==state?.cls)return null;
    return this.zoneByStage(at.id)||this.zone(at.id);
  },
  autoMark(state){
    const parts=[];
    const cw=state?.castle;
    if(cw)parts.push(cw.zone+":"+cw.room+":"+cw.entry);
    for(const z of Object.values(this.zones)){
      const sid=z.stageId||z.id;
      const w=sid&&state?.quest?.[sid]?.world;
      if(w)parts.push(sid+":"+w.here+":"+w.safe);
    }
    return parts.join("|");
  },
  locationText(state){
    const at=state?.resumeAt;if(!at||at.cls!==state?.cls)return "";
    const z=this.activeZoneFor(state);if(!z)return "";
    const sid=z.stageId||z.id;
    const q=state.classes?.[state.cls]?.quest?.[sid]||state.quest?.[sid];
    const cw=state.classes?.[state.cls]?.castle||state.castle;
    const w=q?.world||cw?.zones?.[z.id];
    if(!w||typeof ZONES==="undefined"||!ZONES.rooms)return "";
    const roomKey=q?.world?.here||cw?.room||w.here;
    const here=ZONES.rooms[roomKey]||ZONES.rooms[q?.pass?"square":z.start]||ZONES.rooms[z.start];
    if(!here)return "";
    const total=z.keys.length||3;
    return "上次停在"+z.name+"・"+here.name+"，"+(q?.pass?"已通過考驗，可直接再戰":"鑰匙 "+(w.keys?.length||0)+"/"+total);
  },
  /* ===== 換房規則（第 2 節） ===== */
  isPhoenixUsed(zoneId){return CastleRun.phoenixUsed.has(zoneId||this.activeZoneId||"")},
  markPhoenixUsed(zoneId){CastleRun.phoenixUsed.add(zoneId||this.activeZoneId||"")},
  resetPhoenix(zoneId){if(zoneId)CastleRun.phoenixUsed.delete(zoneId);else CastleRun.phoenixUsed.clear()},
  canSpawnMob(roomKey,idx){
    const map=CastleRun.mobRespawn.get(roomKey);if(!map)return true;
    const until=map.get(idx);return !until||castleNow()>=until;
  },
  markMobKilled(roomKey,idx){
    if(!roomKey)return;
    let map=CastleRun.mobRespawn.get(roomKey);
    if(!map){map=new Map();CastleRun.mobRespawn.set(roomKey,map)}
    map.set(idx,castleNow()+CASTLE.mobRespawnMs);
  },
  /* 換房節流存檔；關鍵事件仍由呼叫端用 save(true) 立即寫 */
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
  /* 鄰房背景先抓：同區共用背景不重複抓 */
  prefetchNeighbors(scene,roomKey){
    if(!scene?.textures||typeof ZONES==="undefined"||!ZONES.rooms)return;
    const ops=this.openings(roomKey);
    for(const op of ops){
      const next=ZONES.rooms[op.to];if(!next?.bg)continue;
      const bgKey=next.bg,url=typeof ZONE_TEX!=="undefined"?ZONE_TEX[bgKey]:null;
      if(!url||scene.textures.exists(bgKey)||CastleRun.prefetched.has(bgKey))continue;
      CastleRun.prefetched.add(bgKey);
      const im=new Image();im.decoding="async";
      im.onload=()=>{if(scene.textures?.game?.isBooted&&!scene.textures.exists(bgKey))scene.textures.addImage(bgKey,im)};
      im.src=url;
    }
  },
  /* 落點避開牆與敵人 */
  edgeSafeLanding(scene,room,dir,fromY){
    const w=room.data.width||1170,margin=84;
    let x=dir==="right"?margin:dir==="left"?w-margin:(scene.hero?.x??w/2);
    let y=Number.isFinite(fromY)?Math.max(120,Math.min(GROUND_Y,fromY)):GROUND_Y;
    /* 避開實心石門牆 */
    const half=scene.hero?.body?.halfWidth||20;
    for(const wall of room.walls||[]){
      if(!wall.solid||!wall.on?.())continue;
      if(Math.abs(x-wall.x)<wall.half+half+16){
        x=dir==="right"?wall.x-wall.half-half-20:wall.x+wall.half+half+20;
      }
    }
    /* 避開仍活著的小怪（往房內偏移） */
    const mobs=scene.mobs?.getChildren?.()||[];
    for(let tries=0;tries<4;tries++){
      const hit=mobs.find(m=>m?.body?.enable&&!m.getData("dead")&&Math.abs(m.x-x)<72&&Math.abs(m.y-y)<96);
      if(!hit)break;
      x+=(dir==="right"?80:-80);
    }
    x=Math.max(48,Math.min(w-48,x));
    return {x,y};
  },
  /* 越界快照：保留面向、一般跑速、空中垂直速度、變身型態、血魔、剩餘冷卻 */
  snapshotCarry(scene,fromKey,toKey,dir){
    const now=scene.time.now,pnow=castleNow(),b=scene.hero?.body;
    const st=scene.cfg?.stats||{speed:3};
    const fst=typeof formStats==="function"?formStats(scene.form):null;
    const normalMax=st.speed*80*(fst?fst.speedMul:(scene.gear?.speed||1));
    let vx=b?.velocity?.x||0,vy=b?.velocity?.y||0;
    let wolfDowngraded=false;
    /* 狼極速／一鍵自動狼衝降回一般狼跑，0.3 秒後重新累積 */
    if(scene.form==="狼"&&(scene.autoForm||Math.abs(vx)>normalMax+1)){
      wolfDowngraded=true;
      vx=Math.sign(vx||scene.face||1)*Math.min(Math.abs(vx)||normalMax,normalMax);
      CastleRun.wolfRampReadyAt=pnow+CASTLE.wolfRampDelayMs;
    }else if(Math.abs(vx)>normalMax){
      vx=Math.sign(vx)*normalMax;
    }
    const cdLeft={};
    for(const [f,t] of Object.entries(scene.transformCdUntilByForm||{}))cdLeft[f]=Math.max(0,t-now);
    const invulnLeft=Math.max(0,(scene.invulnUntil||0)-now);
    const magicLeft=Math.max(0,(scene.magicReadyAt||0)-now);
    const dashLeft=Math.max(0,(scene.dashCdUntil||0)-now);
    const grantEdgeInvuln=pnow>=CastleRun.edgeInvulnCdUntil;
    if(grantEdgeInvuln)CastleRun.edgeInvulnCdUntil=pnow+CASTLE.edgeInvulnCdMs;
    CastleRun.edgeLockUntil=pnow+CASTLE.edgeNoBackMs;
    return {
      fromKey,toKey,dir,atPerf:pnow,
      face:scene.face||1,
      vx,vy,
      form:scene.form||"人",
      hp:scene.hp,mana:scene.mana,
      cdLeft,magicLeft,dashLeft,invulnLeft,
      grantEdgeInvuln,wolfDowngraded,
      wasAirborne:!(b?.blocked?.down||b?.touching?.down)&&scene.hero?.y<GROUND_Y-4,
      fromY:scene.hero?.y??GROUND_Y
    };
  },
  /* 進房還原快照：不刷新無敵（冷卻窗內只留剩餘時間）、不刷新鳳凰羽／菁英／掉寶 */
  applyCarry(scene,room,carry){
    if(!carry)return;
    const now=scene.time.now;
    const land=this.edgeSafeLanding(scene,room,carry.dir,carry.wasAirborne?carry.fromY:GROUND_Y);
    scene.face=carry.face;
    scene.hp=Math.max(1,Math.min(scene.maxhp,carry.hp));
    scene.mana=Math.max(0,Math.min(scene.maxMana||100,carry.mana));
    /* 變身型態保留；若狼剛從極速／自動衝刺降速，切回可控的一般狼跑 */
    if(carry.form&&carry.form!=="人"){
      scene.autoForm=null;
      if(scene.form!==carry.form){
        scene.form=carry.form;
        if(typeof scene.applyFormVisual==="function")scene.applyFormVisual(carry.form);
      }
      if(carry.wolfDowngraded)scene.wolfRampReadyAt=now+CASTLE.wolfRampDelayMs;
    }else if(scene.autoForm){
      scene.autoForm=null;
    }
    scene.hero.setPosition(land.x,land.y);
    scene.hero.setVelocity(carry.vx,carry.wasAirborne?carry.vy:0);
    scene.syncHeroBody();
    room.lastX=land.x;
    room.entry=[land.x,GROUND_Y];
    room.safe=[land.x,GROUND_Y];
    /* 剩餘冷卻還原 */
    for(const [f,left] of Object.entries(carry.cdLeft||{}))if(left>0)scene.transformCdUntilByForm[f]=now+left;
    if(carry.magicLeft>0)scene.magicReadyAt=now+carry.magicLeft;
    if(carry.dashLeft>0)scene.dashCdUntil=now+carry.dashLeft;
    /* 進房無敵：只有不在冷卻窗內才給 0.8s，否則維持原本剩餘時間（不可來回穿門刷新） */
    const wantInvuln=carry.grantEdgeInvuln?Math.max(carry.invulnLeft||0,CASTLE.edgeInvulnMs):(carry.invulnLeft||0);
    scene.invulnUntil=now+wantInvuln;
    room.edgeLockUntil=now+CASTLE.edgeNoBackMs;
    room.edgeDwell=0;room.edgeDir=null;
    scene.drawHud();
  },
  /* 探索度統計（供乙：大地圖畫面與里程碑獎勵使用） */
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
