"use strict";
/* v85 共用守衛房：守衛醒來 → 出題 → 必須對戰 → 倒下演出 → 獎勵 → 結算，整套沿用 quest.js 的 QuestRoom；
   這裡只管「場地是一個畫面、接在城堡大地圖上」這件事。用哪個守衛、哪些題目和招式全由資料決定。
   資料＝guardData() 的結果，另外的 guard 欄：bg 背景貼圖鍵、exit [房,入口] 出口、ties {題目id:答錯時多一句}、
   after [按鈕字,房,入口] 打贏後回去看看、notes 結算要列出的線索。 */
const GUARD_SHIFT=1160; /* quest-rooms.js 的戰場從 1160 開始，左移後剛好一個畫面 */

/* 把一關的守衛資料搬進一個畫面寬的房間。extra 覆蓋：platforms、talk（併入）、quiz、result、guard、
   exit（出口門的 x）、startX、candles、scene。guard 另可帶 decor:[{key,x,h,alpha}]（站在地上的背景擺設）、
   backlight（守衛身後的光色，深色大門前身體才看得清楚） */
function guardData(stageId,extra){
  const base=QUEST_ROOMS[stageId],B=base.boss,S0=GUARD_SHIFT;
  return {...base,bg:null,width:1170,gate:0,startX:extra.startX??190,exit:extra.exit??90,keeper:-400,bossX:base.bossX-S0,platforms:extra.platforms,props:[],
    candles:extra.candles??base.candles.map(x=>x-S0),braziers:[],quiz:extra.quiz||base.quiz,
    scene:{...base.scene,braziers:null,...extra.scene},
    boss:{...B,left:B.left-S0,right:B.right-S0,...extra.boss},
    result:extra.result||base.result,talk:{...base.talk,...extra.talk},guard:extra.guard};
}

/* quest.js 沒載到（跳「重新載入」那條路）時不定義類別，避免連帶多噴錯誤 */
const GuardRoom=typeof QuestRoom==="function"?class GuardRoom extends QuestRoom{
  constructor(scene,data,key){
    super(scene,data);
    this.key=key;this.zoneId=(typeof Castle!=="undefined"&&Castle.zoneOf(key))||ZONES.stage;
    this.roomName=((typeof Castle!=="undefined"&&Castle.zone(this.zoneId)?.prefix)||this.data.name)+"・"+ZONES.rooms[key].name;
    this.edgeDwell=0;this.edgeDir=null;this.edgeLockUntil=0;this._disposed=false;
    const s=this.s,w=zoneWorld(this.zoneId);
    const at=typeof Castle!=="undefined"&&Castle.openings(key).some(o=>o.id===s.cfg.at)?s.cfg.at:"back"; /* 從哪個口進來就記哪個 */
    w.here=key;w.safe=at;if(!w.seen.includes(key)){w.seen.push(key);if(typeof Castle!=="undefined")Castle.trodStart(w,key)}
    if(typeof CASTLE!=="undefined"&&CASTLE.on){const cw=Castle.world();cw.zone=this.zoneId;cw.room=key;cw.entry=at} /* 重新整理要回到守衛房 */
    save(true);
    this.shownKeys="";
    this.entry=[s.cfg.startX,s.cfg.startY??GROUND_Y];this.safe=this.entry;
    this.walls=[];this.lastX=this.entry[0];this.toldAt=-1e9; /* 牆、缺口、安全復位和一般房同一套（檔尾借用 ZoneRoom 的方法） */
    Passage.attach(this);
    if(s.cfg.carry&&typeof Castle!=="undefined"){Castle.applyCarry(s,this,s.cfg.carry,s.cfg.opening);Passage.dock(this);Passage.landed(this)} /* 重開場景沒有捲動：畫面到位就是現在 */
    else Passage.settle(this);
    this.roomLight=typeof RoomLight!=="undefined"?RoomLight.attach(this):null; /* 光影（js/ui/room-light.js） */
    this.extras();this.buildDecor();this.buildMap();this.drawGoal();zoneBody(true);
    s.events.once("shutdown",()=>{Passage.detach(this);s.dropTexture(this.data.guard.bg);zoneBody(false)});
    s.cameras.main.fadeIn(180,5,6,20);
    this.tip();
  }
  extras(){} /* 場地自己的機關（例：守衛廳的吊燈） */
  buildDecor(){
    const s=this.s,g=this.data.guard;
    for(const d of g.decor||[])if(s.textures.exists(d.key))zoneImg(s,d.key,d.x,GROUND_Y+6,d.h,1.5).setAlpha(d.alpha??1).setTint(0x9aa6c8);
    this.backlight=g.backlight?this.glow(this.data.bossX,GROUND_Y-90,g.backlight,6,4.6).setAlpha(.55):null;
  }
  buildRoom(){
    const s=this.s,r=this.data,ctr=r.scene?.center;
    s.bgFore?.setVisible(false);
    if(s.textures.exists(r.guard.bg)){
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      this.bgPic=s.add.image(585,0,r.guard.bg).setOrigin(.5,0).setDepth(1.2); /* 原尺寸貼齊畫面頂，圖裡的地面線就在 GROUND_Y */
    }
    softShadow(s,r.exit,GROUND_Y+5,132,16,.6);zoneImg(s,"door",r.exit,GROUND_Y+8,190,3.4);
    this.plate(r.exit,GROUND_Y-204,r.talk.exit);
    if(r.plinth>0){
      const pl=r.scene.plinth;this.plinth=this.pic("quest-"+pl.key,r.bossX,GROUND_Y+6,pl.h,6.6);
      if(this.plinth)this.plinth.setDisplaySize(pl.w,pl.h);else this.plinth=s.add.graphics().setDepth(6.6).fillStyle(0x3b4060,1).fillRect(r.bossX-110,GROUND_Y-r.plinth,220,r.plinth+4);
    }else this.plinth=null;
    this.bowls=[];
    this.keeper=null;this.keeperGlow=this.glow(-400,0,0,1,0);this.mark=s.add.text(-400,0,"").setVisible(false);
    this.plates={};this.props=[];
    this.gate=ctr?this.pic("quest-"+ctr.key,r.bossX,GROUND_Y+6,ctr.h,4):null;
    if(this.gate&&ctr.tint!==undefined)this.gate.setTint(ctr.tint);
    this.gateGlow=ctr?this.glow(r.bossX,GROUND_Y-(ctr.glowY||170),ctr.glowColor??0xffd98a,ctr.glowScale||9,4.2).setAlpha(0):null;
  }
  /* ---------- 互動 ---------- */
  points(){const r=this.data;return [{id:"exit",x:r.exit},...(this.retired?[]:[{id:"statue",x:r.bossX,wide:150}])]}
  markKind(p){return this.fresh(p)?"new":"seen"}
  fresh(p){return p.id==="statue"&&!S.lit.includes(this.id)}
  use(p){
    if(p.id==="exit"){const [key,at]=this.data.guard.exit;Zones.enter(key,at,{hp:this.s.hp,mana:this.s.mana});return}
    this.meetStatue();
  }
  hitBoxes(){}
  strike(){}
  /* ---------- 文字 ---------- */
  tip(){
    const t=this.data.talk;if(this.phase!=="explore")return;
    showTip($("tutorialMsg"),this.q.pass?t.tipPass:S.lit.includes(this.id)?t.tipWon:t.tipAsk,true);
  }
  goal(){
    const t=this.data.talk;
    if(this.phase==="explore")return this.q.pass?t.goalFight:S.lit.includes(this.id)?t.goalWon:t.goalAsk;
    return this.phase==="won"?t.goalWon:t.goalBattle;
  }
  clueText(){
    const list=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):[];
    return list.length?"鑰匙 "+zoneWorld(this.zoneId).keys.length+"/"+list.length:"";
  }
  /* 左右邊緣有開口就能走出去（對戰、出題中不換房） */
  checkEdge(time,dt,axis){
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return false;
    if(this.passage&&Passage.tick(this,time,dt))return true;
    if(this.busy||this.phase!=="explore"||this.s.dead||time<this.s.hurtUntil||time<this.edgeLockUntil){
      this.edgeDwell=0;this.edgeDir=null;return false;
    }
    const ops=Castle.openings(this.key);if(!ops.length)return false;
    const s=this.s,x=s.hero.x,w=s.worldW,m=CASTLE.edgeMargin;
    const foot=s.hero.body.bottom; /* 高低兩個出口：站在哪一層走哪一個 */
    const level=op=>!Number.isFinite(op.y)||Math.abs(foot-op.y)<52||!ops.some(o=>o!==op&&o.dir===op.dir&&o.kind!=="door"&&!Passage.isPass(o));
    const hit=ops.find(op=>op.kind!=="door"&&level(op)&&(op.dir==="right"&&x>=w-m&&(axis>.1||s.hero.body.velocity.x>10||s.autoForm?.face>0)
      ||op.dir==="left"&&x<=m&&(axis<-.1||s.hero.body.velocity.x<-10||s.autoForm?.face<0)));
    if(!hit){this.edgeDwell=0;this.edgeDir=null;return false}
    if(this.edgeDir!==hit.dir){this.edgeDir=hit.dir;this.edgeDwell=dt}else this.edgeDwell+=dt;
    if(this.edgeDwell<CASTLE.edgeBufferMs&&!s.autoForm?.atExit)return false;
    this.edgeDwell=0;this.edgeDir=null;
    const why=Passage.why(this,hit);
    if(why){if(time-(this.toldAt??-1e9)>1200){this.toldAt=time;showTip($("tutorialMsg"),why,true)}return false}
    return Zones.edgeGo(this,hit.to,hit.dir,hit);
  }
  get puzzleOpen(){return false}
  wallStep(){
    const s=this.s,b=s.hero?.body;if(!b)return;
    const x=this.clampX(this.lastX,b.center.x);
    if(x!==b.center.x){b.position.x=x-b.halfWidth;b.updateCenter();b.setVelocityX(0)}
    this.lastX=x;
  }
  dispose(){this._disposed=true;Passage.detach(this)}
  judge(res,qdef){
    const tie=!res.ok&&this.data.guard.ties?.[res.item?.id];
    super.judge(tie?{...res,body:res.body+`<p class="q-tie">${htmlText(tie)}</p>`}:res,qdef);
  }
  /* ---------- 勝負 ---------- */
  result(first,list,got,drop){
    const r=this.data,notes=r.guard.notes||[];
    for(const n of notes){const t=(r.cluePrefix||r.name+"・")+n;if(!S.clues.includes(t))S.clues.push(t)}
    if(notes.length){save();renderClues()}
    super.result(first,[...list,...notes.map(n=>"線索　"+n)],got,drop);
  }
  /* 大地圖上「回主幹」要真的走到主幹（leaveQuest 是留在原房）：先把目前房間改成大廳再照原本的離開流程走，知識之力與獎勵提示才帶得過去 */
  toHall(old){if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"){const cw=Castle.world();cw.zone=CASTLE.trunkZone;cw.room=CASTLE.trunkStart;cw.entry=""}old()}
  lostChoices(){
    const name=typeof hallName==="function"?hallName():"長廊";
    return [["立刻再戰",()=>this.startFight()],["回守衛"+(this.data.guard.doorName||"房")+"入口",()=>Zones.enter(this.key,"back")],["先回"+name,()=>this.toHall(()=>leaveQuest())]];
  }
  resultChoices(done){
    const [label,key,at]=this.data.guard.after;
    const home=typeof hallName==="function"?"回到"+hallName():"回到長廊";
    return [[label,()=>{journalLocation(this.id);Zones.enter(key,at)}],...done.map(([text,act])=>text===home?[text,()=>this.toHall(act)]:[text,act])];
  }
  update(time,dt){
    super.update(time,dt);this.roomLight?.update(time,dt);
    {const s=this.s,x=this.clampX(this.lastX,s.hero.x);if(x!==s.hero.x){s.hero.x=x;s.syncHeroBody()}this.lastX=x} /* 狼衝是直接改座標 */
    this.mark.setVisible(false);
    const calm=this.phase==="explore";
    this.mapG.setVisible(calm);this.mapT.setVisible(calm);this.mapHere?.setVisible(calm);this.goalT.setVisible(calm);
    this.drawGoal();this.bandGoal();if(calm)this.fadeMap(dt); /* 走到小地圖底下就淡掉 */
    const b=this.boss;if(this.backlight)this.backlight.setPosition(b?.visible?b.x:this.data.bossX,b?.visible?b.y-70:GROUND_Y-90);
  }
}:null;
/* zones.js 沒載到時安靜跳過：城門會跳「重新載入」，這裡不要再多噴錯誤 */
if(GuardRoom){
  if(typeof ZoneRoom==="function")for(const name of ["buildMap","drawMap","fadeMap","drawIcon","nodeOf","drawGoal","fitGoal","bandGoal",
    "place","say0","routeForget","routeBarrier","routeBumped","clampX","bumped","wallStop","blocked","openPits","openGaps","overGap","dashLimit","dashExit"])GuardRoom.prototype[name]=ZoneRoom.prototype[name];
  Object.defineProperty(GuardRoom.prototype,"mapTitle",{get(){return this.roomName.split("・")[1]}});
}
