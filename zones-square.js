"use strict";
/* v83 守衛廳（房間代號 square）：石像守衛出題 → 必須對戰 → 獎勵。出題、三招、血量、倒下演出與結算全部沿用 quest.js 的城門房間，
   這裡只換場地（原戰場整段左移 SQUARE_SHIFT，剛好一個畫面）、加上吊燈與回前庭的路。 */
const SQUARE_SHIFT=1160;
/* 吊燈寬約 200：吊著時頂端 90，不壓到頭目血條與上方按鍵；砸中後燈圈掛在石像中心上方 rest 處；descend＝吊好前多久開始從畫面頂降下 */
const SQUARE_LAMP={x:405,bottom:294,h:204,cool:18000,reach:ZONE_REACH,rest:65,descend:1400};
/* 城門題的兩顆鈕用打勾打叉，不再用火焰與小鳥 */
if(typeof QUEST_ICON!=="undefined")QUEST_ICON.cross='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
const SQUARE_MARK={self:{icon:"check",tone:"yes"},far:{icon:"cross",tone:"no"}};
/* 兩塊浮台左右對稱，都在守衛衝撞的高度之上 */
const SQUARE_PLATFORMS=[{x1:185,x2:345,top:GROUND_Y-115},{x1:825,x2:985,top:GROUND_Y-115}];
/* 答錯時多一句，扣回剛剛親手做過的機關；題目與選項的解釋沿用原本的 */
const SQUARE_TIES={
  alarm:"就像鐘樓的鐘，它自己會走，時間到就響。",
  torch:"就像水道的閥門，手一轉，馬上就有反應。",
  camera:"就像城樓的鏡子，你一轉，眼前的光立刻照過去。",
  calc:"就像吊橋邊的木桶，一敲下去，當場看得到結果。",
  photos:"就像寶箱裡的東西，早就放在那裡，打開就看得到。",
  saved:"就像扣在上層的升降台，不用再等誰，走上去就好。",
  stopwatch:"就像鐘上的光圈，自己一格一格倒數。",
  message:"訊息在同學那邊，就像鐘樓要等遠方的鐘回敲，沒有網路就等不到。",
  live:"球場在遠方，就像望塔的光要等哨塔閃回來，線一斷就看不到。",
  bus:"公車在外面跑，就像遠方的鐘，要等它回應才知道在哪。",
  notice:"公告是遠方剛發的，就像前庭斷線的電報機，按了也收不到。",
  send:"照片要送到朋友那裡，就像月光要射出窗外、讓哨塔收到才算數。",
  stream:"影片還在遠方，就像橋沒放下時，對岸的東西過不來。",
  rain:"天氣一直在變，就像哨塔的回光，要遠方傳回來才知道。"
};
const SQUARE_CASTLE={
  self:"閥門、鏡子、城裡的鐘、鬧鐘、手電筒、拍照、計算機、存好的照片與影片",
  far:"望塔回光、遠方的鐘、斷線的電報機、同學的訊息、球賽直播、公車到站、停課公告"
};
const squareResult=base=>({...base.result,rows:base.result.rows.map(r=>({...r,icon:SQUARE_MARK[r.kind]?.icon||r.icon,castle:SQUARE_CASTLE[r.kind]||r.castle}))});
const squareQuiz=base=>base.quiz.map(q=>({...q,brazierFeed:false,wrongTitle:it=>"「"+it.name+"」分錯了",options:q.options.map(o=>({...o,...SQUARE_MARK[o.tone]}))}));

function squareData(){
  const base=QUEST_ROOMS["pro-01"],B=base.boss,S0=SQUARE_SHIFT;
  return {...base,bg:null,width:1170,gate:0,startX:190,exit:90,keeper:-400,bossX:base.bossX-S0,platforms:SQUARE_PLATFORMS,props:[],
    candles:base.candles.map(x=>x-S0),braziers:[],quiz:squareQuiz(base), /* 守衛廳不放火盆：會跟吊燈擠在一起，也容易以為能操作 */
    scene:{...base.scene,center:null,braziers:null},
    boss:{...B,left:B.left-S0,right:B.right-S0},
    result:squareResult(base),
    talk:{...base.talk,exit:"回前庭",
      tipAsk:"走近石像，頭上出現符號就按上。",tipPass:"考驗已通過：走近石像按上，直接開戰。",
      tipWon:"石像認可你了。想再挑戰，走近按上就行。",retry:"先想一想",goalAsk:"目標：通過石像守衛的考驗",goalFight:"目標：迎戰城門守衛"}};
}

Object.assign(ZONES.rooms,{
  square:{name:"守衛廳",width:1170,arena:true,bg:"z-bg-square",ledge:"stone",gaps:[],platforms:SQUARE_PLATFORMS,
    things:[{type:"door",id:"back",x:90}]} /* 進出位置用；門與石像由 SquareRoom 畫 */
});

class SquareRoom extends QuestRoom{
  constructor(scene){
    super(scene,squareData());
    this.key="square";this.zoneId=typeof Castle!=="undefined"?(Castle.zoneOf("square")||ZONES.stage):ZONES.stage;
    this.roomName=((typeof Castle!=="undefined"&&Castle.zone(this.zoneId)?.prefix)||"城門")+"・"+ZONES.rooms.square.name;
    this.edgeDwell=0;this.edgeDir=null;this.edgeLockUntil=0;this._disposed=false;
    const s=this.s,w=zoneWorld(this.zoneId);w.here="square";w.safe="back";if(!w.seen.includes("square"))w.seen.push("square");
    if(castleOn()){const cw=Castle.world();cw.zone=this.zoneId;cw.room="square";cw.entry="back"} /* 重新整理要回到守衛廳 */
    save(true);
    this.shownKeys="";this.lampCool=0;this.lampTold=false;
    if(s.cfg.carry&&typeof Castle!=="undefined"){
      const c=s.cfg.carry;Castle.applyCarry(s,this,c,s.cfg.opening);
    }
    this.buildLamp();this.buildMap();this.drawGoal();zoneBody(true);
    /* 右邊走出去就是主幹：寫出來才知道有這條路 */
    this.trunkSign=castleOn()?this.plate(this.data.width-70,GROUND_Y-175,"主幹 ▶"):null;
    s.events.once("shutdown",()=>{s.dropTexture("z-bg-square");zoneBody(false)});
    s.cameras.main.fadeIn(180,5,6,20);
    this.tip();
  }
  buildRoom(){
    const s=this.s,r=this.data;
    s.bgFore?.setVisible(false);
    if(s.textures.exists("z-bg-square")){
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      s.add.image(585,0,"z-bg-square").setOrigin(.5,0).setDepth(1.2); /* 原尺寸貼齊畫面頂，圖裡的地面線就在 GROUND_Y */
    }
    softShadow(s,r.exit,GROUND_Y+5,132,16,.6);zoneImg(s,"door",r.exit,GROUND_Y+8,190,3.4);
    this.plate(r.exit,GROUND_Y-204,r.talk.exit);
    if(r.plinth>0){
      const pl=r.scene.plinth;this.plinth=this.pic("quest-"+pl.key,r.bossX,GROUND_Y+6,pl.h,6.6);
      if(this.plinth)this.plinth.setDisplaySize(pl.w,pl.h);else this.plinth=s.add.graphics().setDepth(6.6).fillStyle(0x3b4060,1).fillRect(r.bossX-110,GROUND_Y-r.plinth,220,r.plinth+4);
    }else this.plinth=null;
    this.bowls=[];
    this.keeper=null;this.keeperGlow=this.glow(-400,0,0,1,0);this.mark=s.add.text(-400,0,"").setVisible(false);
    this.plates={};this.props=[];this.gate=null;this.gateGlow=null;
  }
  /* ---------- 吊燈：守衛蓄力時敲拉桿，燈砸下去打斷、砸暈；約 18 秒後吊好可再用。不用也打得過 ---------- */
  buildLamp(){
    const s=this.s,L=SQUARE_LAMP,top=L.bottom-L.h;
    this.lampChain=s.textures.exists("z-chandelier-chain")?s.add.tileSprite(L.x,-20,15,top+28,"z-chandelier-chain").setOrigin(.5,0).setDepth(6.2).setTileScale(.5,.5)
      :s.add.rectangle(L.x,-20,6,top+28,0x8a6a2a).setOrigin(.5,0).setDepth(6.2);
    this.lampGlow=s.add.image(L.x,top,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd76a).setDepth(6.15).setAlpha(0);
    this.lamp=s.textures.exists("z-chandelier")?s.add.image(L.x,L.bottom,"z-chandelier").setOrigin(.5,1).setDepth(9.1):s.add.rectangle(L.x,L.bottom,120,40,0xc9a227).setOrigin(.5,1).setDepth(9.1);
    if(this.lamp.height>0&&s.textures.exists("z-chandelier"))this.lamp.setScale(L.h/this.lamp.height);
    this.lampW=this.lamp.displayWidth;this.lampCut=false;this.lampAway=false;this.stuck=null;
    softShadow(s,L.x,GROUND_Y+3,100,16,.7);zonePlinth(s,L.x,GROUND_Y+2,72,32,5.9);
    this.leverIm=zoneImg(s,"z-lever-off",L.x,GROUND_Y-22,88,6.3);
    this.leverName=this.plate(L.x,GROUND_Y+20,"吊燈拉桿"); /* 寫在拉桿腳下：上面是吊燈、警示字和頭上的符號，不放進會往上讓的 plates */
    this.lever={id:"lever",x:L.x,base:GROUND_Y,box:{left:L.x-30,right:L.x+30,top:GROUND_Y-112,bottom:GROUND_Y-4}};
  }
  get lampReady(){return this.lampCool<=0}
  /* 守衛正在原地蓄力（衝撞、震波）且燈吊好了 */
  get lampWindow(){const a=this.act;return this.phase==="fight"&&this.lampReady&&!!a&&a.stage==="wind"&&(a.name==="charge"||a.name==="slam")}
  /* 吊著、砸落兩張圖用同一個顯示寬度，砸下時不會忽大忽小；砸落的那張以中心為準，才好歪掛在石像身上 */
  lampArt(key){
    if(!this.s.textures.exists(key)||!this.lamp.setTexture)return;
    this.lamp.setTexture(key);this.lamp.setScale(this.lampW/this.lamp.width);this.lamp.setOrigin(.5,key==="z-chandelier"?1:.5);
  }
  /* 砸下去：鍊子斷在半截，掛在上面晃 */
  cutChain(){
    const c=this.lampChain;this.lampCut=true;c.setSize(c.width,20+(SQUARE_LAMP.bottom-SQUARE_LAMP.h+8)/2);
    this.s.tweens.add({targets:c,angle:{from:16,to:-16},duration:240,ease:"Sine.InOut",yoyo:true,repeat:3,onComplete:()=>c.setAngle(0)});
  }
  /* 燈掛回鐵鍊上 */
  hangLamp(y){
    this.s.tweens.killTweensOf([this.lamp,this.lampChain,this.lampGlow]);
    this.lampCut=this.lampAway=false;this.stuck=null;this.lampArt("z-chandelier");this.lampChain.setAngle(0);
    this.lampChain.x=this.lampGlow.x=SQUARE_LAMP.x;this.lamp.setPosition(SQUARE_LAMP.x,y).setAngle(0).setAlpha(1).setDepth(9.1);this.fitChain();
  }
  fitChain(){const c=this.lampChain;if(!this.lampCut)c.setSize(c.width,Math.max(8,this.lamp.y-SQUARE_LAMP.h+28))}
  pull(){
    const s=this.s,now=s.time.now;if(now<(this.pullAt||0))return;this.pullAt=now+450;
    if(!this.lampWindow){
      playSfx("hit",{light:true});
      s.floatText(SQUARE_LAMP.x,GROUND_Y-150,this.lampReady?"等石像蓄力再拉！":"吊燈還沒吊好","#ffe694",22,false,"rgba(10,12,28,.88)");return;
    }
    this.dropLamp();
  }
  dropLamp(){
    const s=this.s,b=this.boss,L=SQUARE_LAMP,a={name:this.act.name,stage:"open",t:0,len:1e9,lamp:"fall"};
    this.act=a;this.lampCool=L.cool;this.lampAway=true;this.fx.clear();this.warn.setVisible(false);b.clearTint();b.setScale(this.k);
    if(s.textures.exists("z-lever-on"))this.leverIm.setTexture("z-lever-on").setScale(88/this.leverIm.height);
    playCue("gear-equip",.7);
    const x=b.x;this.lamp.setDepth(9.5); /* 在石像前面、主角後面 */
    s.tweens.add({targets:[this.lamp,this.lampChain,this.lampGlow],x,duration:120,ease:"Sine.Out",onComplete:()=>{
      this.cutChain();s.tweens.add({targets:this.lamp,y:this.floorY-L.rest+this.lampW*.21,duration:170,ease:"Quad.In",onComplete:()=>this.lampHit(a,x)})}});
  }
  /* 石像換姿勢、燈圈壓上去、停格、聲音、光、震動都在同一格 */
  lampHit(a,x){
    const s=this.s,b=this.boss;if(s.quest!==this)return;
    if(this.act===a){a.lamp="stun";a.t=0;a.len=this.v(this.data.boss.moveParams.charge.open)*QUEST_HARD.open;this.painUntil=s.time.now+260;this.stepPose(s.time.now)}
    const y=this.floorY-SQUARE_LAMP.rest;
    this.lampArt("z-chandelier-down");this.lamp.setPosition(x,y).setAngle(b.flipX?11:-11);
    this.stuck={act:a,dx:x-b.x,y};
    s.fxHitstop(130);playSfx("hit",{crash:true});s.fxShake(320,.012);
    s.fxBurst(x,y+20,{n:30,speed:[160,460],grav:800,colors:[0xfff6c8,0xffd76a,0xc9a227],ttl:[320,800],scale:1.4});
    /* 光墊在燈的後面，不把燈蓋掉 */
    const flash=s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0b8).setScale(4.6).setAlpha(.9).setDepth(9.3);
    s.tweens.add({targets:flash,alpha:0,duration:280,onComplete:()=>flash.destroy()});
    if(b.body?.enable)s.hurtFlash(b,120);
  }
  /* 暈眩結束：石像抖一抖把燈甩下去，碎片和煙散掉 */
  shakeOff(){
    const s=this.s,l=this.lamp,side=this.boss.flipX?-1:1;this.stuck=null;
    playSfx("hit",{light:true});s.fxSmoke(l.x,l.y+20,1.8);
    s.fxBurst(l.x,l.y,{n:30,speed:[140,440],grav:900,colors:[0xfff6c8,0xc9a227,0x8a6a2a,0x55566a],ttl:[360,800],scale:1.5});
    s.tweens.add({targets:l,x:l.x+side*120,y:GROUND_Y-24,angle:side*50,alpha:0,duration:420,ease:"Quad.In",onComplete:()=>l.setPosition(SQUARE_LAMP.x,-60).setAngle(0)});
  }
  followLamp(){
    const k=this.stuck;if(!k)return;
    if(this.act!==k.act)this.shakeOff();else this.lamp.setPosition(this.boss.x+k.dx,k.y);
  }
  /* 吊好一盞新的：從畫面頂降下 */
  hoist(){this.hangLamp(0);this.s.tweens.add({targets:this.lamp,y:SQUARE_LAMP.bottom,duration:SQUARE_LAMP.descend,ease:"Sine.Out"})}
  resetLamp(){
    this.lampCool=0;this.lampTold=false;this.hangLamp(SQUARE_LAMP.bottom);
    if(this.s.textures.exists("z-lever-off"))this.leverIm.setTexture("z-lever-off").setScale(88/this.leverIm.height);
  }
  stepLamp(time,dt){
    if(this.lampCool>0&&!this.s.physics.world.isPaused&&!QuestUi.open&&(this.lampCool-=dt)<=0){
      if(this.s.textures.exists("z-lever-off"))this.leverIm.setTexture("z-lever-off").setScale(88/this.leverIm.height);
      playCue("ui-click",1.4);this.s.fxRing(SQUARE_LAMP.x,SQUARE_LAMP.bottom-40,0xffe694,1);
    }
    if(this.lampAway&&!this.stuck&&this.lampCool<=SQUARE_LAMP.descend)this.hoist();
    const on=this.lampWindow;
    if(on&&!this.lampTold){
      this.lampTold=true;this.lampFirst=this.act;playCue("npc-talk");
      showTip($("tutorialMsg"),"守門人：石像在蓄力！快敲拉桿，讓吊燈砸下去！",true);
    }
    const strong=on&&this.lampFirst===this.act;
    this.fitChain();
    this.lampGlow.setAlpha(on?(strong?.95:.6)+Math.sin(time/70)*.15:0).setScale(strong?5.6:4).setY(this.lamp.y-SQUARE_LAMP.h*.55);
    if(on)this.lampChain.setAlpha(.7+.3*Math.abs(Math.sin(time/70)));else this.lampChain.setAlpha(1);
  }
  /* 戰鬥中名牌只在燈可用時出現，而且讓位給「離開紅圈」之類的警示字 */
  leverPlate(){
    const p=this.leverName,fight=this.phase==="fight"||this.phase==="intro";
    p.setVisible((!fight||this.lampReady&&!this.act?.lamp)&&!(this.warn.visible&&Phaser.Geom.Intersects.RectangleToRectangle(p.getBounds(),this.warn.getBounds())));
  }
  /* ---------- 互動 ---------- */
  points(){const r=this.data;return [{id:"exit",x:r.exit},{id:"statue",x:r.bossX,wide:150}]}
  near(){
    const h=this.s.hero;
    if(this.phase==="fight")return h&&!this.s.dead&&Math.abs(h.x-this.lever.x)<=66&&h.body.bottom>GROUND_Y-90?this.lever:null;
    return super.near();
  }
  markKind(p){return p===this.lever?this.lampWindow?"new":"seen":this.fresh(p)?"new":"seen"}
  fresh(p){return p.id==="statue"&&!S.lit.includes(this.id)}
  use(p){
    if(p===this.lever){this.pull();return}
    if(p.id==="exit"){Zones.enter("court","gate",{hp:this.s.hp,mana:this.s.mana});return}
    this.meetStatue();
  }
  hitBoxes(bodies){if(this.phase==="fight"&&!this.s.dead)bodies.set(this.lever,this.lever.box)}
  /* 只有普通攻擊敲得到拉桿（跟其他機關一樣），同一次攻擊只算一次 */
  strike(hit,touches){
    const t=this.lever,h=this.s.hero;
    if(this.phase!=="fight"||hit.spell||hit.impact==="throwBack"||hit.impact==="proc")return;
    const seq=hit.seq??this.s.atkSeq;
    if(t.seq===seq||!touches(t)||Math.abs(t.x-h.x)>SQUARE_LAMP.reach||h.body.bottom<=GROUND_Y-90)return;
    t.seq=seq;this.s.fxSpark(t.x,GROUND_Y-70,1,0xffe2a0);this.pull();
  }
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
    const list=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):ZONE_KEYS.map(([id,name])=>({id,name}));
    return list.length?"鑰匙 "+zoneWorld(this.zoneId).keys.length+"/"+list.length:"";
  }
  /* 守衛廳右緣跨區通主幹（CASTLE.on 開啟時有效；對戰／出題中不換房） */
  checkEdge(time,dt,axis){
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return false;
    if(this.busy||this.phase!=="explore"||this.s.dead||time<this.s.hurtUntil||time<this.edgeLockUntil){
      this.edgeDwell=0;this.edgeDir=null;return false;
    }
    const ops=Castle.openings(this.key);if(!ops.length)return false;
    const s=this.s,x=s.hero.x,w=s.worldW;
    const hit=ops.find(op=>op.dir==="right"&&x>=w-CASTLE.edgeMargin&&(axis>.1||s.hero.body.velocity.x>10||s.autoForm?.face>0));
    if(!hit){this.edgeDwell=0;this.edgeDir=null;return false}
    if(this.edgeDir!==hit.dir){this.edgeDir=hit.dir;this.edgeDwell=dt}else this.edgeDwell+=dt;
    if(this.edgeDwell<CASTLE.edgeBufferMs)return false;
    this.edgeDwell=0;this.edgeDir=null;
    return Zones.edgeGo(this,hit.to,hit.dir,hit);
  }
  dispose(){this._disposed=true}
  judge(res,qdef){
    const tie=!res.ok&&SQUARE_TIES[res.item?.id];
    super.judge(tie?{...res,body:res.body+`<p class="q-tie">${htmlText(tie)}</p>`}:res,qdef);
  }
  /* ---------- 對戰與勝負 ---------- */
  startFight(){this.resetLamp();super.startFight()}
  step(time,dt){
    if(this.act?.lamp==="fall"){this.moveWaves(time,dt);return} /* 燈還在半空：守衛僵在原姿勢，砸中那一格才換 */
    super.step(time,dt);
    if(this.act?.lamp==="stun")this.say("✶ 砸暈了！快攻擊 ✶","#ffe27a");
  }
  lostChoices(){return [["立刻再戰",()=>this.startFight()],["回守衛廳入口",()=>Zones.enter("square","back")],["先回"+hallName(),()=>this.toHall(()=>leaveQuest())]]}
  lost(){this.resetLamp();super.lost()}
  /* 大地圖上「回主幹」要真的走到主幹（leaveQuest 是留在原房）：先把目前房間改成大廳再照原本的離開流程走，知識之力與獎勵提示才帶得過去 */
  toHall(old){if(castleOn()){const cw=Castle.world();cw.zone=CASTLE.trunkZone;cw.room=CASTLE.trunkStart;cw.entry=""}old()}
  resultChoices(done){return [["回前庭看看",()=>{journalLocation(this.id);Zones.enter("court","gate")}],
    ...done.map(([text,act])=>text==="回到"+hallName()?[text,()=>this.toHall(act)]:[text,act])]}
  update(time,dt){
    super.update(time,dt);
    this.mark.setVisible(false);
    this.followLamp();this.stepLamp(time,dt);this.leverPlate();
    const calm=this.phase==="explore";this.trunkSign?.setVisible(calm);
    this.mapG.setVisible(calm);this.mapT.setVisible(calm);this.goalT.setVisible(calm);
    this.drawGoal();
  }
}
for(const name of ["buildMap","drawMap","drawIcon","nodeOf","drawGoal"])SquareRoom.prototype[name]=ZoneRoom.prototype[name];
Object.defineProperty(SquareRoom.prototype,"mapTitle",{get(){return this.roomName.split("・")[1]}});

/* 主選單在城門分區這三支載入前就畫好了：房間都登記完，停在哪一區要重寫一次（放在最後載入的這支） */
if(ZONES.on&&!$("scr-title").classList.contains("hidden"))refreshTitle();
