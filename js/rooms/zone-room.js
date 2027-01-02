/* 一間房間的本體（ZoneRoom）：建場景、換房、互動、目標、每格更新。通路與能力障礙在 zone-room-route.js。 */
"use strict";
/* ===== 房間：跟 QuestRoom、RestRoom 用同一組介面，場景不必分辨 ===== */
class ZoneRoom{
  constructor(scene,opts={}){
    const s=this.s=scene,key=this.key=scene.cfg.zone,data=this.data=ZONES.rooms[key];
    this.zoneId=typeof Castle!=="undefined"?(Castle.zoneOf(key)||ZONES.stage):ZONES.stage;
    const zDef=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    this.id=zDef?.stageId||this.zoneId;
    this.roomName=(zDef?.prefix?zDef.prefix+"・":"")+data.name;this.busy=false;
    if(typeof Castle!=="undefined")Castle.enterMobRoom(key);
    this._inScene=!!opts.inScene;this._keepBg=false;this._timers=[];this._disposed=false;
    this._bgImg=opts.bgImg||null;this._beforeKids=new Set(s.children.list);
    if(opts.bgImg)this._beforeKids.add(opts.bgImg);
    this._beforeGrounds=new Set([...(s.grounds||[]),...(s.arenaPlatforms||[])]);
    this.edgeDwell=0;this.edgeDir=null;this.edgeLockUntil=0;
    this.walls=[];this.fogWalls=[];this.lifts=[];this.plates=[];this.rider=null;
    this.idle=0;this.hint=0;this.demoAt=0;this.toldAt=-1e9;this.shownKeys="";
    this.lastX=s.cfg.startX;this.entry=[s.cfg.startX,s.cfg.startY??GROUND_Y];this.safe=this.entry; /* 倒下回進房的門口；掉坑回最後踩穩的地方 */
    s.boss.setVisible(false).body.enable=false;s.boss.setData("dead",true);s.bossShadow.setVisible(false);
    QuestUi.bar(null);
    this.buildScenery(opts.bgImg);
    if(opts.inScene)this.drawInScenePlatforms();
    for(const [x,y,text] of data.signs||[])this.plate(x,y,text);
    this.phase=this.puzzleOpen?"puzzle":"explore";
    const over=castleOn()&&CITY_THINGS[key]||{};
    this.things=[...data.things,...zoneExtra(key)].map(raw=>{const d={base:GROUND_Y,...raw,...over[raw.id]};return Object.assign(ZONE_PARTS[d.type]?.(this,d)||{},{id:d.id,type:d.type,x:d.x??d.x1??d.slots?.[d.start],base:d.base,def:d})});
    this.buildAbility(); /* v92 石座與能力障礙 */
    this.buildOpenWalls();Passage.attach(this);AudioSfx.prepare(S.job,zoneSounds(this.zoneId)); /* 這一區自己的機關音效 */
    if(data.carry&&typeof Carry!=="undefined")Carry.load(s); /* 這一房有東西可抱：先抓抱姿圖 */
    if(typeof FOE_ART!=="undefined")s.readyFoes(roomFoes(key)); /* 房裡的演出（偷信鬼）在怪出場前就要用到 */
    const w=zoneWorld(this.zoneId),first=!w.seen.includes(key);w.here=key;w.safe=s.cfg.at||"";if(first){w.seen.push(key);if(typeof Castle!=="undefined")Castle.trodStart(w,key)}
    /* v84 一般換房節流存檔；首次進房／關鍵事件維持立即存 */
    if(typeof Castle!=="undefined"&&opts.edge&&!first){
      const cw=Castle.world();cw.zone=this.zoneId;cw.room=key;cw.entry=s.cfg.at||"";
      Castle.saveOnMove();
    }else{
      if(typeof Castle!=="undefined"){const cw=Castle.world();cw.zone=this.zoneId;cw.room=key;cw.entry=s.cfg.at||""}
      save(true);
    }
    for(const flag of zoneWorld(this.zoneId).solved)for(const t of this.things)t.solved?.(flag,true);
    for(const t of this.things){t.sync?.();t.arrive?.()} /* sync 每個物理步都跑；arrive 只有進房這一次 */
    this.ambushOn=false;this.memo={};this.fails=0;this.free=false; /* 鐘樓趕不上幾次、有沒有關掉倒數（只記這一次進房） */
    this.glow=s.add.image(0,0,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffcf4a).setDepth(7.8).setVisible(false);
    this.arrow=s.add.text(0,0,"▼",{fontFamily:FLOAT_FONT,fontSize:"30px",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setDepth(12.4).setVisible(false);
    const fixedNow=this.phase==="explore"&&!data.earlyFight; /* 下面通路、能力牆可能把 phase 改成演出，先記著 */
    this.calmUntil=s.time.now+ENTRY_CALM.ms;
    this.ambush();
    this.buildMap();zoneBody(true,data.safe);
    if(opts.carry&&typeof Castle!=="undefined")Castle.applyCarry(s,this,opts.carry,opts.opening);
    else if(!s.cfg.carry&&!s.cfg.walked)this.safeEntry(); /* v92 讀檔、傳送、重生：不落在能力牆裡或高台出口 */
    if(!opts.carry)Passage.settle(this); /* v93 也不落在缺口上 */
    /* 落點定了才擺怪：太靠近走進來的口就往裡挪（js/foes/entry-calm.js） */
    if(fixedNow)this.spawnRoomMobs(EntryCalm.place(this,this.availableMobs(data.mobs)),false,false);
    if(data.earlyFight){
      const mobs=EntryCalm.place(this,this.availableMobs(data.mobs));
      const nearEntry=({m:[x]})=>Math.abs(x-this.entry[0])<300;
      this.pendingEntryMobs=mobs.filter(nearEntry);
      this.spawnRoomMobs(mobs.filter(m=>!nearEntry(m)),false,true);
    }
    this.afterMobsDone=false;this.afterMobsAt=null;
    this.reenteringAfterMobs=!!data.afterMobs&&this.done(data.solve);
    if(this.reenteringAfterMobs)this.spawnAfterMobs(false);
    this.enterTrunk(!!opts.inScene);
    this.ghost=null;if(first&&data.show&&this.puzzleOpen)this.later(900,()=>this.thing(data.show)?.demo?.()); /* 新機關先演一次給你看 */
    const world=s.physics.world,onStep=dt=>this.step(dt); /* 關場時 s.physics.world 已經清掉，要先記住 */
    this._world=world;this._onStep=onStep;
    world.on("worldstep",onStep);
    this._onShutdown=()=>{this.dispose({keepBgTex:this._keepBg,keepBgImg:false})};
    s.events.once("shutdown",this._onShutdown);
    if(!opts.edge)s.cameras.main.fadeIn(180,5,6,20);
    this.tip();
    this.saveLamp=typeof SaveLamp!=="undefined"?SaveLamp.attach(this):null; /* v94 放在提示之後：回存檔點的那句話不被蓋掉 */
    this.roomLight=typeof RoomLight!=="undefined"?RoomLight.attach(this):null; /* 光影（js/ui/room-light.js） */
    if(typeof StoryBeats!=="undefined")StoryBeats.attach(this); /* v97 劇情推進點 */
    const gate=this.thing("gate"),kList=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):ZONE_KEYS;
    if(gate&&!gate.opened()&&kList.length&&zoneWorld(this.zoneId).keys.length===kList.length){this.phase="scene";this.later(500,()=>gate.open())} /* 一進門就鎖住，免得演出前跑掉 */
  }
  /* 原本長廊上的事：讀檔位置、主線字幕、第一堂課（在雲渡口上） */
  enterTrunk(inScene){
    const s=this.s,trunk=this.zoneId==="trunk",pier=this.key==="cloud-pier";
    if(!trunk&&!pier)return;
    journalLocation(this.id);
    if(inScene){ /* 同場景換房：練習只在渡口；離開就收掉，走回來再擺 */
      if(!pier&&s.tutorial)s.stopPractice();
      else if(pier&&!S.tutorialDone&&!s.tutorial)s.startPractice();
      if(trunk)s.hallNews();
    }
  }
  dispose({keepBgTex=false,keepBgImg=false,clearKids=false}={}){
    if(this._disposed)return;this._disposed=true;
    const s=this.s;
    Passage.detach(this);this.roomLight?.detach();
    if(typeof Lantern!=="undefined"&&Lantern.room===this)Lantern.clear(); /* 換房就收掉 */
    if(typeof StoryBeats!=="undefined")StoryBeats.detach(this);
    if(typeof ResetKey!=="undefined")ResetKey.hide();
    if(typeof HudFade!=="undefined")HudFade.sync(null);
    if(typeof Carry!=="undefined")Carry.cancel(); /* 換房：手上的東西先放回原位，再拆房間 */
    s.shardPickups=null;s.hallChest=null;
    this._world?.off("worldstep",this._onStep);
    if(this._onShutdown)s.events.off("shutdown",this._onShutdown);
    for(const ev of this._timers)ev?.remove?.(false);this._timers=[];
    for(const t of this.things||[])t.dispose?.(); /* 自己開的計時器、持續音效由零件收 */
    QuestUi.close();
    if(this._inScene||keepBgImg||clearKids){
      s.clearLesson?.(true);
      for(const o of s.ledgeArt||[])o.destroy();s.ledgeArt=null;
      const keep=keepBgImg&&this._bgImg?this._bgImg:null;
      /* 物件池（粒子、殘影和它的武器圖、狼影）跨房沿用：清掉了池子還指著它，下次出影子遊戲就停住 */
      const persist=new Set([...(s.fxParts||[]).map(p=>p.spr),...(s.fxGhosts||[]).flatMap(g=>[g.spr,g.arm]),...(s.wolfEcho?.spr||[]),
        s.hero,s.heroVisual,s.heroShadow,s.boss,s.bossShadow,s.hudG,s.hudT,s.bgFar,s.bgMid,s.bgFore,...(s.sayParts||[]), /* 主線字幕講到一半換房，繼續講完 */
        s.actionFx,s.effortFx,s.knowledgeAura,s.heroMark?.im,s.passageRT].filter(Boolean));
      /* 指著房內暫時圖的欄位一起歸零；物件池（影子）留著，但畫面上還亮著的舊影子要收掉 */
      s.clearTrail?.();
      s.eliteG?.destroy();s.eliteG=null;s.eliteDrawn=false;
      s.slashFx?.destroy();s.slashFx=s.slashRise=s.slashLast=null; /* 匕首刀風的畫布 */
      s.drops?.splice(0); /* 圖跟著房間拆掉；東西在掉出來時就已經入帳 */
      for(const g of s.fxGhosts||[]){g.active=false;g.spr.setVisible(false);g.arm?.setVisible(false)}
      if(s.wolfEcho){const E=s.wolfEcho;E.live=false;E.open=0;E.path.length=0;for(const g of E.spr)g?.setVisible(false)}
      s.wolfRun=null;
      const calm=o=>{s.tweens?.killTweensOf?.(o);o.list?.forEach?.(calm)}; /* 容器裡的小物件也有自己的動畫，要一起停 */
      for(const kid of s.children.list.slice()){
        if(this._beforeKids.has(kid)||this._beforeGrounds.has(kid)||kid===keep||persist.has(kid))continue;
        if(s.grounds?.includes(kid)||s.arenaPlatforms?.includes(kid))continue;
        calm(kid);
        kid.destroy?.();
      }
      s.candles=(s.candles||[]).filter(c=>c.active);
      if(!keep&&this._bgImg){s.tweens?.killTweensOf?.(this._bgImg);this._bgImg.destroy?.();this._bgImg=null}
    }
    if(!keepBgTex)s.dropTexture(this.data.bg);
    if(!keepBgImg)zoneBody(false);
  }
  drawInScenePlatforms(){
    const s=this.s,d=this.data;
    for(const p of d.platforms||[]){
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      softShadow(s,cx,p.top+36,w*1.1,22,.55);
      if(!s.roomLedge({ledge:d.ledge},p)){for(const x of [p.x1+26,p.x2-26])stoneCorbel(s,x,p.top+28);stoneSlab(s,p.x1,p.top,w,22)}
    }
  }
  get q(){return questState(this.id)}
  done(flag){return zoneWorld(this.zoneId).solved.includes(flag)}
  /* 門與邊緣開不開：解過了，或這一區對他整個放行（區定義的 free，例如舊存檔已點亮） */
  opened(flag){return this.done(flag)||!!(typeof Castle!=="undefined"&&Castle.zone(this.zoneId)?.free?.())}
  get gateOpen(){return !!this.thing("gate")?.opened()}
  /* 房間資料裡的字可以是固定字串，也可以跟著進度變 */
  words(v){return typeof v==="function"?v(zoneWorld(this.zoneId),this):v}
  get puzzleOpen(){return !!this.data.solve&&!this.done(this.data.solve)}
  get fighting(){return this.phase==="fight"}
  get shield(){return false}
  get vulnerable(){return this.phase!=="scene"} /* 探索時也會受傷 */
  get locked(){return QuestUi.open||this.busy||this.phase==="scene"}
  get rooted(){return this.locked} /* 場景看這個停住走路與跳躍 */
  /* 進演出、切房前收掉進行中的招式與一鍵變身 */
  halt(stick){
    const s=this.s;resetBattleInput(true,stick);s.clearClassActions();
    if(s.autoForm)s.revertForm("auto");
    s.jumpBufferUntil=0;s.hero.setVelocityX(0);
  }
  later(ms,run){const ev=this.s.time.delayedCall(ms,()=>{if(this.s.quest===this&&!this._disposed)run()});this._timers.push(ev);return ev}
  thing(id){return this.things.find(t=>t.id===id)}
  availableMobs(defs=[],offset=0){
    return defs.map((m,i)=>({m,idx:i+offset})).filter(({m,idx})=>!m[3]?.off&&(!this.data.mobWhen||this.data.mobWhen(idx))&&(!castleOn()||Castle.canSpawnMob(this.key,idx)))
      .map(e=>e.m[2]&&castleOn()&&!Castle.eliteBack(this.key,e.idx)?{...e,m:Object.assign([...e.m],{2:false})}:e); /* off＝地圖編輯器刪掉的（編號照留） */
  }
  spawnRoomMobs(entries,appear,stayOnGround){
    if(!entries.length)return;
    const s=this.s;
    s.spawnMobs(entries.map(({m})=>m));
    const spawned=s.mobs.getChildren().slice(-entries.length);
    spawned.forEach((m,i)=>{
      m.setData({spawnIdx:entries[i].idx,stayOnGround});
      if(appear){
        m.setData("appearUntil",s.time.now+500);
        m.setAlpha(.35);s.tweens.add({targets:m,alpha:1,duration:500});
        s.fxDust(m.x,(entries[i].m[3]?.top??GROUND_Y)+2,1.2,.7);
      }
    });
    EntryCalm.hold(this,spawned); /* 剛進房那一下生的怪先不動手 */
  }
  /* v94 一波幾隻都行：一隻一隻找離原站位最近、彼此隔 120 的平地；這次放不下的記著，走開再補。
     有 NPC 的房先挑離 NPC 380 以上的位置；patrol 只在「解開過、再進來」時出現，而且離入口 300 以上 */
  spawnAfterMobs(appear){
    const s=this.s,wave=this.data.afterMobs;
    if(wave.patrol&&!this.reenteringAfterMobs){this.afterMobsDone=true;return}
    const entries=this.afterPending??this.availableMobs(wave.mobs,this.data.mobs?.length||0);
    const view=s.cameras.main.worldView,mobile=appear&&!isDesktop();
    const xHero=appear?s.hero.x:this.entry[0];
    const [lo,hi]=wave.range;
    const spots=new Set(wave.mobs.map(([x])=>x));
    for(let x=lo;x<=hi;x+=20)spots.add(x);
    const living=s.mobs.getChildren().filter(m=>m.body?.enable&&!m.getData("dead"));
    const npcs=this.things.filter(t=>/npc|keeper|mason/.test(t.type)).map(t=>t.x),crowds=x=>npcs.some(n=>Math.abs(x-n)<380)?1:0;
    const fits=EntryCalm.filter(this);
    const allowed=[...spots].filter(x=>{
      if(Math.abs(x-xHero)<(appear?280:180)||Math.abs(x-this.entry[0])<(wave.patrol?300:160))return false;
      if(wave.avoid?.some(post=>Math.abs(x-post)<180))return false;
      if(mobile&&(x<view.x+180||x>view.right-240))return false;
      if(living.some(m=>Math.abs(x-m.x)<105))return false;
      const [a,b]=this.groundSpan(x);
      return b-a>=450&&x>=a+48&&x<=b-48;
    });
    const taken=[],now=[],rest=[];
    for(const {m,idx} of entries){
      /* 出入口淨空（entry-calm.js）：離走進來的口 420，退不到就盡量遠、最少 300；同樣遠時挑離別的口遠的。
         剛解開才驚動的怪（人已經在房裡）最後可以不管落點 */
      const open=gap=>allowed.filter(a=>taken.every(t=>Math.abs(a-t)>=gap)).sort((a,b)=>crowds(a)-crowds(b)||Math.abs(a-m[0])-Math.abs(b-m[0]));
      const rule=[ENTRY_CALM.near,(ENTRY_CALM.near+ENTRY_CALM.min)/2,ENTRY_CALM.min].flatMap(near=>[1,.5,0].map(k=>[near,ENTRY_CALM.home*k]));
      if(!this.reenteringAfterMobs)rule.push([0],[0,0]);
      let x;for(const [near,home] of rule){x=open(ENTRY_CALM.gap).find(a=>fits(a,m,near,home))??open(120).find(a=>fits(a,m,near,home));if(x!==undefined)break} /* 有位置就隔開一點，別一鎚掃光 */
      if(x===undefined){rest.push({m,idx});continue}
      taken.push(x);now.push({m:[x,...m.slice(1)],idx});
    }
    if(now.length){
      this.spawnRoomMobs(now,appear,true);
      if(appear&&!this.afterPending)this.say0("有怪物被驚動了！");
    }else if(entries.length)return;
    this.afterPending=rest.length?rest:null;
    this.afterMobsDone=!rest.length;
  }
  updateAfterMobs(time){
    const s=this.s;
    if(!this.data.afterMobs||this.afterMobsDone||!this.done(this.data.solve))return;
    if(this.locked||s.dead||s.fxFrozen||this.riding||this.puzzle?.host.running||this.giant?.busy||
      typeof Carry!=="undefined"&&Carry.busy()||
      this.data.afterMobs.ready?.(this)===false){
      this.afterMobsAt=null;return;
    }
    this.afterMobsAt??=time+(this.reenteringAfterMobs?0:600);
    if(time>=this.afterMobsAt)this.spawnAfterMobs(true);
  }
  updateEntryMobs(){
    if(!this.pendingEntryMobs?.length||this.locked||this.s.dead)return;
    const safe=({m:[x]})=>Math.abs(x-this.s.hero.x)>=300;
    const ready=this.pendingEntryMobs.filter(safe);
    if(!ready.length)return;
    this.pendingEntryMobs=this.pendingEntryMobs.filter(entry=>!safe(entry));
    this.spawnRoomMobs(ready,true,true);
  }
  /* 機關解開驚動怪物：打退了才開門（打過就記下來，不再出現） */
  ambush(now){ /* manual：房裡的演出自己決定什麼時候放怪（now） */
    const a=this.data.ambush;if(!a||a.manual&&!now||this.ambushOn||this.puzzleOpen||this.done(a.flag))return;
    this.lockAmbush(a);
  }
  /* 所有伏擊都走這裡（房間資料的、機關自己觸發的）：鎖住出口、放怪；清光後 update 解旗標 */
  lockAmbush(a){
    if(this.ambushOn||this.done(a.flag))return;
    this.ambushOn=true;this.ambushNow=a;this.waveNext=a.wave2||this.data.wave2||null;this.spawnAmbush(a.mobs,1000,!!a.lead);this.say0(a.say||ZONE_AMBUSH_SAY);
    /* v97 lead：怪現身後先站住這麼久，遠程職業看清楚再決定站哪裡 */
    if(a.lead)for(const m of this.s.mobs.getChildren().slice(-a.mobs.length))m.setData("lockUntil",this.s.time.now+a.lead);
  }
  /* 短演出：角色站定，演完回到探索 */
  cutscene(ms,run){this.phase="scene";this.halt(true);this.later(ms,()=>{this.phase=this.puzzleOpen?"puzzle":"explore";run?.()})}
  get mapTitle(){
    const z=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    const names=z?.names&&Object.keys(z.names).length?z.names:ZONES.names;
    const node=this.nodeOf(this.key),part=Object.keys(ZONES.rooms).filter(k=>this.nodeOf(k)===node);
    return part.length>1?(names[node]||this.data.name)+" "+(part.indexOf(this.key)+1)+"/"+part.length:this.data.name;
  }
  syncGates(){for(const t of this.things)t.syncGates?.()} /* 老師開關改變時，零件自己更新門牌 */
  /* 路口過不去時講的話：機關解了、只剩怪物守著，就叫人打怪 */
  needText(op){
    const base=(op.need||"").replace(/-fight$/,"");
    return base!==op.need&&this.done(base)?"怪物守著門，先把牠們打退。":op.needMsg||"機關還沒解開，石門後面的路不通。";
  }
  /* ---------- 井口、樓梯、梯子、升降台 ---------- */
  openingById(id){return Castle.openings(this.key).find(o=>o.id===id)}
  blockReason(op){return Passage.why(this,op)}
  /* pad＝升降台的圖：人跟平台一起移出畫面再換房 */
  takeOpening(op,pad){
    if(!op||this.busy||this.phase==="scene")return false;
    if(this.ambushOn){this.say0("怪物守著路，先把牠們打退。");return false}
    const why=this.blockReason(op);if(why){this.say0(why);return false}
    if(!pad)return Zones.edgeGo(this,op.to,op.dir,op);
    const s=this.s,h=s.hero,cam=s.cameras.main,y0=h.y,p0=pad.y,up=op.dir==="up";
    this.phase="scene";this.halt();h.setPosition(pad.x,y0);h.body.enable=false;playCue("prop-stamp",.8);
    s.tweens.add({targets:[h,pad],y:up?"-=360":"+=130",duration:750,ease:"Sine.easeIn",onComplete:()=>{
      if(s.quest!==this||this._disposed)return;
      h.body.enable=true;h.setPosition(pad.x,y0);s.syncHeroBody();pad.y=p0;this.lastX=pad.x;this.phase=this.puzzleOpen?"puzzle":"explore";
      Zones.edgeGo(this,op.to,op.dir,op);cam.fadeIn(220,5,6,20);
    }});
    this.later(470,()=>cam.fadeOut(260,5,6,20));
    return true;
  }
  /* ---------- 互動 ---------- */
  near(){
    const h=this.s.hero;if(!h||this.locked||this.s.dead)return null;
    const gap=t=>Math.abs(t.x-h.x),ok=t=>t.use&&gap(t)<=t.r&&this.onLevel(t);
    const fog=typeof CastleMap!=="undefined"?CastleMap.fogThings(this):[]; /* v84 霧牆前按上看原因 */
    return [...this.things,...fog].filter(ok).sort((a,b)=>gap(a)-gap(b))[0]||null;
  }
  /* 腳在那一層的上下（跳起來一點點還算）；隔著中台按不到、敲不到 */
  onLevel(t){const foot=this.s.hero.body.bottom;return foot<=t.base+14&&foot>t.base-(t.above||90)} /* 吊在半空的東西（above）跳起來打也算 */
  markKind(t){return t.mark?t.mark():"seen"}
  fresh(t){return this.markKind(t)==="new"}
  use(t){t.use()}
  /* 敲與按上共用：0.45 秒內同一個機關不重複觸發 */
  trigger(t,by){
    const now=this.s.time.now;
    if(this.phase==="scene"||now<(t.readyAt||0))return false;
    t.readyAt=now+ZONE_COOL;t.act(by);return true;
  }
  /* 可以敲的機關放進攻擊的碰撞表，揮武器和法球才碰得到 */
  hitBoxes(bodies){for(const t of this.things)if(t.box)bodies.set(t,t.box)}
  /* 只有普通攻擊算數：大絕、反傷、迴旋回程、裝備附傷都不會動到機關；同一次攻擊只算一次 */
  strike(hit,touches){
    if(hit.spell||hit.impact==="throwBack"||hit.impact==="proc")return;
    const seq=hit.seq??this.s.atkSeq,h=this.s.hero; /* 出手時就記好 seq，飛到一半接下一招也不會算錯 */
    for(const t of this.things){
      if(!t.box||t.seq===seq||!touches(t))continue;
      if(!t.remote&&(Math.abs(t.x-h.x)>ZONE_REACH||!this.onLevel(t)||this.blocked(h.x,t.x)))continue;
      t.seq=seq;
      if(this.trigger(t,"hit"))this.s.fxSpark(t.x,t.y,1,0xffe2a0);
    }
  }
  say(name,face,lines,done){this.halt();QuestUi.say("npc",lines,done,{talk:{npc:name},scene:{bossFace:face},art:ZONE_ART})}
  say0(text){showTip($("tutorialMsg"),text,true)} /* 不打斷操作的一句話 */
  /* 一間房分好幾段：提示帶 when 的，只在那一段講；解完的那一段不重播。level＝在 data.hints 裡的第幾句（從 1 算） */
  liveHint(level){const h=this.data.hints[level-1];return !!h&&(!h.when||h.when(this))}
  nextHint(){const i=this.data.hints.findIndex((h,i)=>i>=this.hint&&this.liveHint(i+1));return i+1}
  askKeeper(){
    const lines=this.puzzleOpen?null:this.words(this.data.keeperTalk);
    if(lines){this.say("老守門人","assets/hd72/face-keeper.webp",lines);return}
    let level=this.nextHint();for(let i=this.data.hints.length;!level&&i>0;i--)if(this.liveHint(i))level=i; /* 都聽過了：再講一次眼前這一段的最後一句 */
    this.say("老守門人","assets/hd72/face-keeper.webp",[this.hintText(this.data.hints[level-1])],()=>this.showHint(level));
  }
  /* 提示計時只有走到這次進房沒見過的盤面才歸零：來回扳同一支、換樓層都不算 */
  progress(sig){const seen=this.boards||(this.boards=new Set());if(!seen.has(sig)){seen.add(sig);this.idle=0}}
  /* 提示的話：now 可以照手上的狀況換一句 */
  hintText(h){
    if(this.puzzleOpen&&this.things.some(t=>t.tangled?.()))return "東西擺亂了。按右上角的「重置」，從頭來比較快。";
    return h.now?.(this)||h.text;
  }
  /* 提示三段：一句白話 → 要用的東西發金光 → 機關自己示範 */
  showHint(level){
    const h=this.data.hints[level-1];if(!h||!this.puzzleOpen)return;
    if(level>this.hint){const log=this.logOf(this.data.solve);log.hints++;save()}
    this.hint=Math.max(this.hint,level);this.demoAt=0;
    this.say0((this.data.hintBy||"守門人")+"："+this.hintText(h));playCue("npc-talk");
  }
  logOf(id){const w=zoneWorld(this.zoneId);return w.log[id]||(w.log[id]={tries:0,hints:0})}
  tried(flag){if(!this.done(flag))this.logOf(flag).tries++} /* 嘗試不算進展：亂敲的人一樣等得到提示 */
  solve(flag){
    if(this.done(flag))return;
    this.s.capSeen=heroCapNow();zoneWorld(this.zoneId).solved.push(flag);save(true);this.idle=0;this.hint=0;this.s.capCheck();
    playCue("quiz-ok");this.impact(90);
    for(const t of this.things)t.solved?.(flag);
    if(this.phase==="puzzle"&&!this.puzzleOpen){this.phase="explore";this.say0(this.data.doneText)}
    if(flag===this.data.solve&&this.data.ambush)this.later(1100,()=>this.ambush());
  }
  /* 重要時刻：短停一下，整個畫面亮一下（跟聲音同一刻） */
  impact(ms){
    const s=this.s;s.fxHitstop(ms);if(s.fxReduced)return;
    const f=s.add.rectangle(585,270,1400,540,0xffe2a0,.26).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(0).setDepth(30);
    s.tweens.add({targets:f,alpha:0,duration:320,onComplete:()=>f.destroy()});
  }
  /* 鑰匙與捷徑：之後三區拿到鑰匙時呼叫 */
  giveKey(key,short){
    const w=zoneWorld(this.zoneId);if(!w.keys.includes(key))w.keys.push(key);if(short&&!w.short.includes(short))w.short.push(short);save(true);
    const s=this.s,h=s.hero;playCue("loot-get");this.impact(130);s.fxPillar(h.x,1.2);
    if(s.textures.exists("z-key-"+key)){const im=zoneImg(s,"z-key-"+key,h.x,h.y-150,78,13);s.tweens.add({targets:im,y:im.y-50,alpha:0,delay:700,duration:700,onComplete:()=>im.destroy()})}
    this.thing("gate")?.keys();this.drawMap();
  }
  /* 機關解開、驚動的怪物還沒打退：目標先叫人打怪，清完才指路 */
  goal(){if(this.s.practicing)return "目標：練習戰鬥（可略過）";
    const d=this.data,solved=d.solve&&this.done(d.solve);return solved&&d.ambush&&!this.done(d.ambush.flag)?"目標：打退守在這裡的怪物":this.words(solved?d.doneGoal:d.goal)}
  tip(){if(this.s.practicing){this.s.tutMsg();return}
    if(this.ambushOn){this.say0(ZONE_AMBUSH_SAY);return} /* 重進還沒清怪的房間：打怪提示不可被房間說明蓋掉 */
    showTip($("tutorialMsg"),this.data.solve&&this.done(this.data.solve)?this.data.doneText:this.words(this.data.intro),true)}
  /* ---------- 每個物理步：先擋牆，再載人 ---------- */
  step(dt){
    const s=this.s,h=s.hero,b=h?.body;if(!b)return;
    const x=this.clampX(this.lastX,b.center.x);
    if(x!==b.center.x){b.position.x=x-b.halfWidth;b.updateCenter();b.setVelocityX(0)}
    this.lastX=x;
    if(b.velocity.y<0&&this.routeCeiling(x))b.setVelocityY(0); /* v92 低石樑底下跳不起來 */
    for(const L of this.lifts){ /* 講話時平台和倒數都停著 */
      L.before=L.ledge.top;if(!QuestUi.open)L.step(dt);
      if(L.before>GROUND_Y)L.before=L.ledge.top; /* 剛伸出來的橋：只接踩上去的人，不把地面上的吸上來 */
    }
    for(const t of this.things)t.sync?.();
    const on=L=>b.right>L.ledge.x1+4&&b.left<L.ledge.x2-4;
    let ride=this.rider;
    /* 起跳、變身（含一鍵狼衝，高度交給狼衝自己算）、走出邊緣立刻放開 */
    if(ride&&(!on(ride)||ride.ledge.top>GROUND_Y||b.velocity.y<0||s.form!==this.riderForm||s.autoForm||s.dead))ride=null;
    if(!ride&&!s.flying&&!s.autoForm&&!s.dead&&b.velocity.y>=0){ /* 用上一步的腳底位置判斷是不是從上面踩到；兩台重疊時站高的那台 */
      for(const L of this.lifts)
        if(on(L)&&b.prev.y+b.height<=L.before+4&&b.bottom>=L.ledge.top-1&&(!ride||L.ledge.top<ride.ledge.top))ride=L;
      if(ride)this.riderForm=s.form;
    }
    this.rider=ride;
    if(ride){b.position.y=ride.ledge.top-b.height;b.updateCenter();b.setVelocityY(0);b.blocked.down=true}
  }
  /* ---------- 掉下去、倒下 ---------- */
  place(x,y=GROUND_Y){
    const s=this.s;
    Passage.clearHits(this);
    if(s.autoForm)s.revertForm("auto");
    s.clearClassActions();s.jumpBufferUntil=0;s.coyoteUntil=0;s.jumpPhase=null;s.landUntil=0;
    s.fxWasFloor=true;s.fxPrevVy=0;s.fallPeakY=y;s.suppressLandUntil=s.time.now+320;
    s.hero.setPosition(x,y);s.hero.setVelocity(0,0);s.syncHeroBody();s.restoreHeroIdle();this.lastX=x;this.rider=null;
    this.routeForget(); /* 瞬移過去的那一段不算走過 */
  }
  onDown(){Passage.clearHits(this);if(this.passage?.sailing)Passage.restore(this,false);this.rider=null;this.resetRoute()}
  /* 探索倒下不算敗北：大地圖上喝過泉水就回歇腳間（從哪扇門進去喝的，出門就回哪裡）；否則回本房入口。血補一半、已解機關保留 */
  lost(quiet){
    Passage.clearHits(this);
    const s=this.s,halfHp=Math.ceil(s.maxhp/2);
    for(const t of this.things)t.lost?.(); /* 倒下：手上拿的小東西放回原位 */
    if(quiet)return; /* v94 有存檔點：接下來由 SaveLamp 帶回去 */
    if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&Castle.world().rest?.room){
      const rest=Castle.world().rest;
      s.hp=halfHp;
      const t=Castle.resolveTarget(rest.zone,rest.room);
      if(t.fallback){Zones.enter(t.room,t.entry,{hp:halfHp,mana:s.mana});return} /* 歇腳點那一區被老師關了：退回主幹 */
      enterRest(undefined,rest.zone===CASTLE.trunkZone?{zone:CASTLE.trunkStart,at:"restDoor"}:ZONES.rooms[rest.room]?.restBack||{zone:rest.room,at:"rest"});return;
    }
    this.resetRoute();
    const safe=this.unsafeSpot(...this.entry);if(safe!==null){this.entry=[safe,GROUND_Y];this.safe=this.entry}
    const [x,y]=Passage.safeSpot(this,...this.entry);this.place(x,y);s.arrivalRoom=null;s.hp=halfHp;s.invulnUntil=s.time.now+2000;s.drawHud();
    for(const m of s.mobs.getChildren()){
      m.setData("telegraphUntil",0);m.clearTint(); /* 出手預告和紅光一起清掉 */
      if(m.body?.enable){m.body.reset(m.getData("home"),m.getData("baseY"));m.setData("lockUntil",s.time.now+1200)}
    }
    s.fxPillar(x,.9);this.say0("倒下了……回到門口，血補到一半。解開的機關都還在。");
    if(this.ambushOn)this.restartAmbush(); /* v94 伏擊沒打完就倒下：整場重來 */
  }
  clueText(){
    const list=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):ZONE_KEYS.map(([id,name])=>({id,name}));
    return list.length?"鑰匙 "+zoneWorld(this.zoneId).keys.length+"/"+list.length:"";
  } /* 上方列不寫舊版的「線索」 */
  struck(){}
  won(){}
  look(){}
  update(time,dt){
    if(typeof ResetKey!=="undefined")ResetKey.sync(this);
    if(typeof HudFade!=="undefined")HudFade.sync(this);
    const s=this.s,h=s.hero,b=h.body,calm=s.fxReduced;
    const x=this.clampX(this.lastX,h.x); /* 狼衝、瞬移是直接改座標，這裡再擋一次 */
    if(x!==h.x){h.x=x;s.syncHeroBody()}
    this.lastX=x;
    this.saveLamp?.update(time);this.roomLight?.update(time,dt);
    const pits=this.openPits();
    if(b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<4&&!pits.some(g=>x>g.from-60&&x<g.to+60)&&!Passage.inCut(this,x,60))this.safe=[x,GROUND_Y]; /* 只記地面上的落腳點 */
    if(!s.flying&&b.bottom>GROUND_Y+30&&pits.some(g=>b.center.x>g.from&&b.center.x<g.to)){
      if(typeof Carry!=="undefined")Carry.cancel();
      if(this.onFall)this.onFall(); /* 跑圖房：扣一點血、回最近踩穩的石台（run-parts.js） */
      else{this.place(...this.safe);s.fxPillar(this.safe[0],.9);this.say0("掉下去了！回到橋前，不扣血。")}
    }
    if(this.overGap(h.x))s.heroShadow?.setAlpha(0);
    /* 狼衝中不搭平台（高度由狼衝決定），但平台從腳下升上來要托住，不然會穿過去 */
    if(s.autoForm?.form==="狼")for(const {ledge} of this.lifts)if(h.x>=ledge.x1&&h.x<=ledge.x2&&h.y>ledge.top&&h.y-ledge.top<=24){h.y=ledge.top;s.autoForm.vy=0;s.syncHeroBody()}
    for(const m of s.mobs.getChildren()){ /* 小怪也不穿牆 */
      if(!m.body?.enable||m.getData("noclip"))continue; /* 穿牆的幽魂、泡在坑裡的魚人、掛畫 */
      for(const w of this.walls)if(w.solid&&w.on()&&Math.abs(m.x-w.x)<w.half+20)m.x=w.x+Math.sign(m.getData("home")-w.x||1)*(w.half+20);
      const on=m.getData("ledge"); /* 站在石台上的基本怪：走到台邊就停（foe-ledge.js） */
      if(on){const x=FoeLedge.keep(m.x,on);if(x!==m.x){m.x=x;m.body.updateFromGameObject();m.setVelocityX(0);m.setData("dir",-m.getData("dir"))}continue}
      if(!m.getData("fly")&&!m.more?.perch)for(const g of this.openGaps())if(m.x>g.from-24&&m.x<g.to+24){ /* 小怪不掉進缺口 */
        m.x=m.x<(g.from+g.to)/2?g.from-24:g.to+24;m.body.updateFromGameObject();m.setVelocityX(0);
      }
      if(m.getData("stayOnGround")){
        const [a,b]=this.groundSpan(m.getData("home"));
        const x=Phaser.Math.Clamp(m.x,a+32,b-32);
        if(x!==m.x){m.x=x;m.body.updateFromGameObject();m.setVelocityX(0);m.setData("dir",x===a+32?1:-1)}
      }
    }
    this.routeStep();this.routeShow(time);
    for(const t of this.things)t.update?.(time,dt);
    if(typeof Lantern!=="undefined")Lantern.step(this,dt); /* v94 提燈少女 */
    if(typeof StoryBeats!=="undefined")StoryBeats.step(this,dt);
    if(this.ambushOn&&!this.waveTimer&&s.mobs.getChildren().every(m=>m.getData("dead")||!m.body?.enable)){
      const a=this.ambushNow||this.data.ambush;
      if(this.waveNext)this.nextWave(); /* v94 兩波 */
      else{this.ambushOn=false;this.solve(a.flag);this.say0(a.clearText||"怪物打退了，門開了。")}
    }
    if(this.puzzleOpen&&!s.dead)this.data.rule?.(this,this.rider);
    this.updateEntryMobs();
    this.updateAfterMobs(time);
    this.liftView(dt);this.fadeMap(dt);this.drawGoal();this.makeRoom(b);this.yieldStick(time);
    const keys=zoneWorld(this.zoneId).keys.join();if(keys!==this.shownKeys){this.shownKeys=keys;this.thing("gate")?.keys();this.drawMap()}
    /* 頭上出現符號時，那樣東西的名字往上讓開 */
    const at=s.heroMark?.kind?s.nearDoor:null;
    const cam=s.cameras.main,ease=Math.min(1,dt/90),area=this.mapArea||ZONE_MAP;
    /* 目標物的名字、和會壓到主角頭上符號的名字都往上讓；好幾塊一起讓時，離目標最近的放最下面，會疊到的再往上一格 */
    const up=[],crowd=p=>Math.abs(p.x-at.x)<70||Math.abs(p.x-s.hero.x)<p.t.width/2+28;
    if(at)for(const p of this.plates.filter(p=>(!p.show||p.show())&&p.y0<b.bottom&&crowd(p)).sort((m,n)=>Math.abs(m.x-at.x)-Math.abs(n.x-at.x))){
      let y=Math.min(p.y0,b.bottom-(s.carrying?258:226)); /* 抱著東西時頭上符號掛得更高 */
      while(up.some(q=>Math.abs(q.p.x-p.x)<(q.p.t.width+p.t.width)/2+8&&Math.abs(q.y-y)<28))y-=28;
      up.push({p,y});
    }
    for(const p of this.plates){
      if(p.show)p.t.setVisible(p.show());
      /* 只讓原本就在主角腳上方的名字往上讓：平台下面的名牌不能被拉到畫面外 */
      const want=up.find(q=>q.p===p)?.y??p.y0;p.t.y+=(want-p.t.y)*ease;
      /* 半截在畫面外、壓到右上小地圖、或中層的名字被推到目標文字那裡時淡掉（跟長廊門牌一樣） */
      const x=p.t.x-cam.scrollX,half=p.t.width/2,hide=x-half<6||x+half>1164||p.t.y-cam.scrollY<100&&p.t.y<p.y0-1||(p.gone||0)>s.time.now||x+half>area.x&&p.t.y-cam.scrollY>area.top&&p.t.y-cam.scrollY<area.bottom;
      p.t.alpha+=((hide?0:1)-p.t.alpha)*ease;
    }
    if(this.puzzleOpen&&!QuestUi.open&&!s.dead&&this.phase!=="scene"){
      this.idle+=dt;const level=this.nextHint();
      if(level&&this.idle>=this.data.hints[level-1].at*1000)this.showHint(level);
    }
    const h2=this.puzzleOpen&&this.liveHint(this.hint)?this.data.hints[this.hint-1]:null,target=h2?.glow?this.thing(this.words(h2.glow)):null;
    this.glow.setVisible(!!target);this.arrow.setVisible(!!target);
    if(target){
      const [gx,gy]=target.glowAt;
      this.glow.setPosition(gx,gy).setScale(3.2+(calm?0:Math.sin(time/160)*.4)).setAlpha(.75);
      this.arrow.setPosition(gx,gy-78+(calm?0:Math.sin(time/200)*7));
    }
    if(h2?.demo&&!QuestUi.open&&(this.demoAt+=dt)>=0){this.demoAt=-3500;this.thing(h2.demo)?.demo?.()}
  }
}
