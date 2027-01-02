/* 大地圖存檔（Castle 的方法）：檢查、合併、舊存檔搬家、進出房間帶的血量魔力。 */
"use strict";
if(typeof Castle!=="undefined")Object.assign(Castle,{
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
      return castleWithTrod(castleWithPuzzle({
        here:id(w.here),safe:id(w.safe),
        solved:castleList(w.solved),
        keys:castleList(w.keys),
        chests:castleList(w.chests),
        short:castleList(w.short),
        seen:castleList(w.seen),
        log:castleLog(w.log)
      },castlePuzzle(w.puzzle)),castleTrod(w.trod));
    }
    /* 已註冊的區一律嚴格照清單過濾（無 strictSave 開關、無 64 筆上限、無寫死三把鑰匙） */
    const roomIds=Object.keys(z.rooms);
    return castleWithTrod(castleWithPuzzle({
      here:id(w.here)&&(!roomIds.length||roomIds.includes(w.here))?w.here:"",
      safe:id(w.safe),
      solved:castleList(w.solved,z.solved),
      keys:castleList(w.keys,z.keys),
      chests:castleChests(w.chests,z.chests),
      short:castleList(w.short,z.shorts),
      seen:castleList(w.seen,roomIds),
      log:castleLog(w.log)
    },castlePuzzle(w.puzzle,roomIds)),castleTrod(w.trod,roomIds));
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
    const z=this.zone(zoneId),puzzle={...b.puzzle,...a.puzzle};
    /* 盤面：同一間兩邊都有時以前面那份為準；只有後面那份解開（或打贏）就用後面的，不然旗標是開的、盤面卻還沒解 */
    const finished=(w,k)=>w.solved.includes(k)||w.puzzle?.[k]?.pass===true;
    for(const k of Object.keys(puzzle))if(!finished(a,k)&&finished(b,k)){if(b.puzzle?.[k])puzzle[k]=b.puzzle[k];else delete puzzle[k]}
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
    return castleWithTrod(castleWithPuzzle({
      here:a.here||b.here,
      safe:a.here?a.safe:(a.safe||b.safe),
      solved:union(a.solved,b.solved,solvedAllow),
      keys:union(a.keys,b.keys,keyAllow),
      chests:castleChests([...(a.chests||[]),...(b.chests||[])],chestAllow),
      short:union(a.short,b.short,shortAllow),
      seen:union(a.seen,b.seen,seenAllow),
      log
    },puzzle),castleTrodMerge(a,b));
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
        const trod=castleTrodMerge(dst,src);delete dst.trod;if(Object.keys(trod).length)dst.trod=trod;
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
});
