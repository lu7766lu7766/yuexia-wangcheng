"use strict";
/* v80 守衛倒下的演出與「歇腳間」。
   演出：最後一擊定住 → 全身迸光連環爆 → 由腳往上燒成灰 → 一顆光球緩緩落下 → 走過去接住，全身一亮、能力上升 → 才出結算。
   歇腳間：長廊上的小房間，對著月光泉按「上」→ 月光灌下、血魔慢慢補滿 → 自動存檔，再選要另存紀錄格或轉職。 */
const BOSS_FALL={tremble:1700,burn:1500,sink:950,wait:3000,step:420,rest:900};
const ROOM_HP=4; /* 每點亮一間房，生命上限固定加這麼多（算完職業、裝備、等級之後才加） */
function roomHpBonus(){return ROOM_HP*validLit(S.lit||[]).length}
const REST_ROOM={id:"rest",name:"歇腳間",width:1170,platforms:[],startX:250,exit:120,cage:100,font:585,far:890,farX:2340,art:"assets/hd80/"}; /* far：歇腳間第二扇門；farX：長廊另一頭的落點（第 4、5 間之間，不在任何門口） */
const REST_TEX={"rest-room":"assets/hd95/rest-room.webp","rest-font":"assets/hd80/rest-font.webp","door-rest":"assets/hd82/door-rest.webp","rest-cage":"assets/hd93/well-cage.webp"};
const REST_FAR_NEED=2;

const BOSS_HUSK=0x8b90aa; /* 倒下的守衛：冷掉的石灰藍 */
const WORLD_SCENE={
  whiteFlash(alpha,ms){
    const r=this.add.rectangle(585,270,1500,760,0xffffff,this.fxReduced?alpha*.3:alpha).setScrollFactor(0).setDepth(45);
    this.tweens.add({targets:r,alpha:0,duration:ms,ease:"Quad.Out",onComplete:()=>r.destroy()});
  },
  /* o：floor＝守衛站在地上時的中心高度、burn＝燒起來（信使不燒，只是跪下）、keep＝火燒過後身體留在原地（守衛打贏後不再出現，回來看到的也是這個樣子）、lines＝接住光球後一行行浮出的字、
     onBurst＝守衛消失那一刻、done＝演完。守衛的倒下在按下最後一擊時就已經存檔，中途離開也不會少拿。 */
  bossFall(b,o={}){
    const s=this,calm=s.fxReduced,add=Phaser.BlendModes.ADD,x0=b.x,y0=b.y,floor=o.floor??b.y,w=(o.fig?o.h*.8:b.displayWidth)*.6,h=o.h||b.displayHeight,colors=[0xfff4d6,0xffd98a,0xff9a4a];
    const at=(ms,run)=>s.time.delayedCall(ms,run),rnd=(a,c)=>a+Math.random()*(c-a);
    s.invulnUntil=Math.max(s.invulnUntil||0,s.time.now+16000);
    if(typeof Music!=="undefined")Music.duck?.([.25,3.4]);
    s.fxHitstop(420);s.whiteFlash(.8,420);playCue("boss-heavy",.86);s.fxShake(360,.009);s.fxRing(b.x,b.y,0xfff4d6,2.6);
    const cam=s.cameras.main;cam.stopFollow();cam.pan(b.x,270,460,"Sine.easeInOut");if(!calm)cam.zoomTo(1.1,520,"Sine.easeOut"); /* 鏡頭先看守衛，光球落下才回到主角 */
    const rays=s.add.graphics().setDepth(b.depth-.1).setBlendMode(add),core=s.add.image(b.x,b.y,"dress-glow").setBlendMode(add).setTint(0xffe2a0).setDepth(b.depth+.4).setScale(1).setAlpha(0);
    const spokes=Array.from({length:11},(_,i)=>({a:i*Math.PI*2/11+rnd(-.2,.2),len:rnd(260,470),w:rnd(.045,.1),from:i/13}));
    /* 一、定住發抖，光從身體裡迸出來 */
    at(180,()=>s.tweens.addCounter({from:0,to:1,duration:BOSS_FALL.tremble,onUpdate:tw=>{
      const p=tw.getValue(),j=calm?0:3+9*p,y=y0+(floor-y0)*p*p;
      b.setPosition(x0+rnd(-j,j),y+rnd(-j,j)*.4);
      if(Math.floor(p*BOSS_FALL.tremble/240)%2)b.setTint(0xff9a7a);else b.clearTint();
      core.setPosition(b.x,b.y).setAlpha(.25+.65*p).setScale(1.2+4*p);
      rays.clear();
      for(const r of spokes){const q=Phaser.Math.Clamp((p-r.from)*4,0,1);if(!q)continue;
        const a=r.a+(calm?0:p*.35),L=r.len*q,c=Math.cos,n=Math.sin;
        for(const [l,v,f] of [[1,1,.09],[.86,.8,.09],[.7,.62,.1],[.52,.46,.12],[.34,.32,.16]])
          rays.fillStyle(0xffe9b8,f*q).fillPoints([{x:b.x,y:b.y},{x:b.x+c(a-r.w*v)*L*l,y:b.y+n(a-r.w*v)*L*l},{x:b.x+c(a+r.w*v)*L*l,y:b.y+n(a+r.w*v)*L*l}],true)}
    },onComplete:burst}));
    /* 連環爆越來越密 */
    for(let t=260,gap=330,i=0;t<BOSS_FALL.tremble+100;t+=gap,gap=Math.max(95,gap*.84),i++)at(t,()=>{
      const x=b.x+rnd(-w,w)*.5,y=b.y+rnd(-h,h)*.36;
      s.fxSpark(x,y,rnd(.9,1.6),0xffc46a,.85);s.fxBurst(x,y,{n:calm?4:9,speed:[80,300],grav:260,colors,ttl:[260,620],scale:1.2});
      if(i%2===0)playCue(i%4?"kill":"crash",rnd(.72,.95));if(!calm)s.fxShake(90,.003);
    });
    /* 二、炸開，從腳往上燒成灰 */
    function burst(){
      rays.destroy();s.whiteFlash(.92,760);s.fxShake(620,.013);playCue("boss-heavy",.7);playCue("boom",.8);
      for(const [d,k] of [[0,3],[130,2.2],[280,1.5]])at(d,()=>s.fxRing(x0,floor,0xffe2a0,k));
      s.fxPillar(x0,2.3);s.fxBurst(x0,floor,{n:34,speed:[140,520],grav:420,colors,ttl:[420,1000],scale:1.7});
      if(!calm)cam.zoomTo(1,700,"Sine.easeInOut");
      b.clearTint().setPosition(x0,floor).setAngle(0);o.onBurst?.();
      s.tweens.add({targets:core,alpha:0,duration:700,onComplete:()=>core.destroy()});
      if(o.burn===false){at(500,soul);return}
      b.setTint(0x6a4a52);
      const fw=b.frame.realWidth,fh=b.frame.realHeight,line=s.add.graphics().setDepth(b.depth+.3).setBlendMode(add);
      const foot=o.fig?o.fig.foot:fh,head=o.fig?Math.max(0,o.fig.foot-o.fig.stature*1.05):0; /* 圖集的格子比身體大：從腳底線燒到頭頂 */
      s.tweens.addCounter({from:0,to:1,duration:BOSS_FALL.burn,ease:"Sine.easeIn",onUpdate:tw=>{
        const p=tw.getValue(),cut=foot-(foot-head)*p,y=b.y+(cut-b.originY*fh)*b.scaleY,hw=w*.55*(1-.45*p);
        if(!o.keep)b.setCrop(0,0,fw,p<.01?fh:p>.99?0:cut);s.bossShadow.setAlpha(.45*(1-p));
        line.clear().fillStyle(0xff7a2a,.4).fillEllipse(x0,y,hw*2.3,26).fillStyle(0xffd98a,.75).fillEllipse(x0,y,hw*1.6,9);
        if(!calm||Math.random()<.3)s.fxBurst(x0+rnd(-hw,hw),y,{n:3,dir:-Math.PI/2,spread:.9,speed:[50,210],grav:-170,colors:[0xffb24a,0xff7a2a,0xfff0b8,0x8a7a86],ttl:[520,1250],scale:1.1,shrink:.5});
      },onComplete:()=>{if(o.keep)b.setTint(BOSS_HUSK);else{b.setVisible(false).setCrop();b.clearTint()}s.bossShadow.setVisible(false);line.destroy()}});
      playCue("foe-roar",.6);at(BOSS_FALL.burn*.72,soul);
    }
    /* 三、光球落下，等玩家來接；太久沒來就自己飛過去 */
    function soul(){
      musicSting("win");cam.panEffect.reset();cam.startFollow(s.hero,false,.08,.08);
      const y1=GROUND_Y-74,orb=s.add.container(x0,floor-10).setDepth(12.2);
      const halo=s.add.image(0,0,"dress-glow").setBlendMode(add).setTint(0xffd98a).setScale(3.2),mid=s.add.image(0,0,"dress-glow").setBlendMode(add).setTint(0xfff4d6).setScale(1.5),
        dot=s.add.graphics().fillStyle(0xfff0c0,1).fillCircle(0,0,13).fillStyle(0xffffff,1).fillCircle(-3,-3,7).lineStyle(2,0xffc65a,1).strokeCircle(0,0,14.5);
      orb.add([halo,mid,dot]).setScale(.2);
      const beam=s.add.image(x0,y1-120,"dress-glow").setBlendMode(add).setTint(0xffe2a0).setDepth(8.2).setScale(1,7).setAlpha(0);
      s.tweens.add({targets:orb,scale:1,duration:380,ease:"Back.Out"});
      s.tweens.add({targets:orb,y:y1,duration:BOSS_FALL.sink,ease:"Sine.easeInOut",onComplete:()=>{
        s.tweens.add({targets:beam,alpha:.5,duration:300});
        const born=s.time.now,tick=(time,delta)=>{
          const hx=s.hero.x,hy=s.hero.body.center.y,home=s.time.now-born>BOSS_FALL.wait,q=1-Math.exp(-delta/130);
          if(home){orb.x+=(hx-orb.x)*q;orb.y+=(hy-orb.y)*q}else orb.y=y1+(calm?0:Math.sin(time/300)*6);
          halo.setScale(calm?3.2:3.2+.4*Math.sin(time/170));beam.x=orb.x;
          if(Math.abs(orb.x-hx)<62&&Math.abs(orb.y-hy)<120){stop();take()}
        },stop=()=>{s.events.off("update",tick);s.events.off("shutdown",stop)};
        s.events.on("update",tick);s.events.once("shutdown",stop);
      }});
      /* 四、接住：全身一亮、補滿、能力一行行浮出來 */
      const take=()=>{
        s.tweens.add({targets:beam,alpha:0,duration:260,onComplete:()=>beam.destroy()});orb.destroy();
        if(s.form!=="人")s.revertForm("toggle");
        const hx=s.hero.x,hy=s.hero.body.center.y;
        s.whiteFlash(.45,520);playCue("level-up");s.fxPillar(hx,1.8);s.fxRing(hx,hy,0xffe2a0,2.2);s.fxShake(160,.004);
        s.fxBurst(hx,hy,{n:30,dir:-Math.PI/2,spread:2.6,speed:[90,360],grav:-90,colors:[0xffffff,0xffe2a0,0xffc65a],ttl:[520,1150],scale:1.4});
        const aura=s.add.image(hx,hy,"dress-glow").setBlendMode(add).setTint(0xffe2a0).setDepth(8.8).setScale(5).setAlpha(.9);
        s.tweens.add({targets:aura,alpha:0,scale:7.5,duration:1300,onUpdate:()=>aura.setPosition(s.hero.x,s.hero.body.center.y),onComplete:()=>aura.destroy()});
        s.maxhp=heroMaxHp(s.gear);s.hp=s.maxhp;s.mana=s.maxMana||100;s.drawHud();
        const lines=o.lines||[];
        lines.forEach((t,i)=>at(120+i*BOSS_FALL.step,()=>{const f=s.floatText(s.hero.x,s.hero.body.bottom-190,t,"#ffe694",28,false,"rgba(10,12,28,.88)");if(i&&f)playCue("prop-spark",1+.08*i)}));
        at(120+lines.length*BOSS_FALL.step+BOSS_FALL.rest,()=>o.done?.());
      };
    }
  }
};
if(BattleScene)Object.assign(BattleScene.prototype,WORLD_SCENE);

/* ===== 歇腳間 ===== */
/* 大地圖上「從別區走進歇腳間」：回傳那一區代號（主幹大廳的門回傳 null） */
function restOrigin(back){
  if(!castleOn()||!back||back.zone===CASTLE.trunkStart)return null;
  return Castle.zoneOf(back.zone);
}
function enterRest(startX,back){ /* back：從城門的房間進來（{zone,at}），離開時回到那扇門 */
  if(!phaserGame||!BattleScene||!$("questUi")){openSlots("save");return}
  if(castleOn()){ /* v95 大地圖上的歇腳間是普通房間（spring.js） */
    const s=battleScene,hurt=s?.hero?.active&&!s.dead;
    Zones.enter(springRoomOf(back),startX?"":"exit",{...(hurt&&s.hp<s.maxhp?{hp:s.hp}:{}),...(hurt?{mana:s.mana}:{}),...(startX?{startX,startY:GROUND_Y}:{})});return;
  }
  if(battleScene?.mode==="explore"&&battleScene.hero?.active)S.posX=Math.round(battleScene.hero.x);
  if(castleOn()&&!back)back={zone:CASTLE.trunkStart,at:"restDoor"}; /* 大地圖上歇腳間的門在主幹底層大廳 */
  const s=battleScene,keep=(s?.mode==="explore"||back)&&s?.hero?.active&&!s.dead?{...(s.hp<s.maxhp?{hp:s.hp}:{}),mana:s.mana}:{}; /* 帶著傷走進來，喝了泉水才會好；滿血換職業，換完也是滿的 */
  const origin=restOrigin(back);
  activeQuestId=null;journalLocation(!back?"rest":!castleOn()?ZONES.stage:origin?Castle.zone(origin).stageId:"rest");save(true);resetBattleInput(); /* 從城門進來的，重新整理要回到城門那一區 */
  battleActive=true;bossArenaOn=false;currentRoom=null;setMsg("");
  showScreen("scr-game");$("topbar").classList.add("hidden");setBg("battle");playSfx("door");
  phaserGame.scene.start("Explore",{...sceneData("quest","rest"),...keep,...(startX?{startX}:{}),...(back?{back}:{})});
  requestAnimationFrame(()=>refreshScale());
}
/* 跟 QuestRoom 用同一組介面，場景不必分辨是哪一種房間 */
class RestRoom{
  constructor(scene){
    const s=this.s=scene;this.id="rest";this.roomName=REST_ROOM.name;this.phase="explore";this.busy=false;this.flow=0;
    if(scene.cfg.back?.room)this.key=scene.cfg.back.room; /* 第 1 章起的歇腳間在大地圖上有自己的房號 */
    s.boss.setVisible(false).body.enable=false;s.boss.setData("dead",true);s.bossShadow.setVisible(false);
    s.bgFore?.setVisible(false);
    if(s.textures.exists("rest-room")){s.bgMid.setVisible(false);s.bgFar.setVisible(false);const im=s.add.image(585,GROUND_Y+4,"rest-room").setOrigin(.5,1).setDepth(1.2);im.setScale(Math.max(1290/im.width,(GROUND_Y+4)/im.height))}
    const add=Phaser.BlendModes.ADD,x=REST_ROOM.font,glow=(px,py,c,k,d)=>s.add.image(px,py,"dress-glow").setBlendMode(add).setTint(c).setScale(k).setDepth(d);
    /* v94 出口是升降籠：走到上面站一下就回去，跟城裡其他的升降籠一樣 */
    this.cage=s.add.container(REST_ROOM.exit,GROUND_Y).setDepth(3.4);this.stand=0;this.armed=false;
    if(s.textures.exists("rest-cage")){const w=REST_ROOM.cage,p=PASSAGE.width;this.cage.add(s.add.image(0,0,"rest-cage").setOrigin(.5,.9).setScale(.5*w/p,.5*Math.max(.82,Math.min(1,w/p))))}
    const back=s.cfg.back;
    this.plate(REST_ROOM.exit,GROUND_Y-222,!back?"返回長廊":back.zone==="court"?"回到前庭":"回到"+(ZONES.rooms[back.zone]?.name||"前庭"));
    /* 點亮兩間之後，多一扇直接通到長廊深處的門 */
    this.farOpen=!s.cfg.back&&validLit(S.lit).length>=REST_FAR_NEED;
    if(this.farOpen){
      const im=s.add.image(REST_ROOM.far,GROUND_Y+8,s.textures.exists("door-rest")?"door-rest":"door").setOrigin(.5,1).setDepth(6);
      im.setScale(214/im.height);
      glow(REST_ROOM.far,GROUND_Y+10,0x9fd0ff,1,6.2).setDisplaySize(180,34).setAlpha(.5);
      this.plate(REST_ROOM.far,GROUND_Y-222,"往長廊深處");
    }
    s.add.ellipse(x,GROUND_Y+5,250,18,0x000000,.45).setDepth(3);
    if(s.textures.exists("rest-font")){const im=s.add.image(x,GROUND_Y+8,"rest-font").setOrigin(.5,1).setDepth(6.6);im.setScale(REST_FONT_H/im.height)}
    else{const g=s.add.graphics().setDepth(6.6);g.fillStyle(0x3b4060,1).fillRect(x-90,GROUND_Y-60,180,64).fillStyle(0x8fd0ff,1).fillEllipse(x,GROUND_Y-60,160,26)}
    this.halo=glow(x,GROUND_Y-REST_FONT_H*.62,0x9fd0ff,5,6.5);this.beam=glow(x,GROUND_Y-230,0xbfe0ff,1,6.3).setScale(3.4,9);
    this.name=this.plate(x,GROUND_Y-REST_FONT_H-24,"月光泉");this.name.setData("y0",this.name.y);
    /* v84 進歇腳間就記 seen（讓探索度到得了 100%）；開啟大地圖時同步 castle.zone/room */
    if(typeof Castle!=="undefined"){
      const hall=s.cfg.back?.room,ts=Castle.zoneSave(hall?Castle.zoneOf(hall):CASTLE.trunkZone); /* back.room＝地圖上這一間歇腳間（第 1 章起） */
      if(!ts.seen.includes(hall||"rest"))ts.seen.push(hall||"rest");
      if(typeof CASTLE!=="undefined"&&CASTLE.on){ /* 從別區進來的：存檔仍指向那一間，重新整理回到原處 */
        const cw=Castle.world(),origin=restOrigin(s.cfg.back);
        cw.zone=origin||CASTLE.trunkZone;cw.room=hall||(origin?s.cfg.back.zone:"rest");cw.entry=hall?"":origin?s.cfg.back.at||"":"exit";
      }
      save();
    }
    s.events.once("shutdown",()=>{QuestUi.close();for(const k in REST_TEX)s.dropTexture(k)});
    this.tip();
    if(typeof SaveLamp!=="undefined")SaveLamp.arrived(s);
  }
  plate(x,y,text){return this.s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#fff4d6",stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2)}
  get fighting(){return false}
  get locked(){return QuestUi.open||this.busy}
  get rooted(){return this.busy}
  near(){
    const h=this.s.hero;if(this.locked||this.s.dead||!h)return null;
    if(Math.abs(h.x-REST_ROOM.font)<=130)return {id:"font",x:REST_ROOM.font};
    return this.farOpen&&Math.abs(h.x-REST_ROOM.far)<=78?{id:"far",x:REST_ROOM.far}:null;
  }
  /* 站上升降籠停一下就出發（走過去不會觸發；剛到站要先走開） */
  board(time,dt){
    const s=this.s,h=s.hero,b=h?.body;if(!b||this.busy||QuestUi.open||s.dead)return;
    if(Math.abs(h.x-REST_ROOM.exit)>=REST_ROOM.cage/2-12){this.armed=true;this.stand=0;return}
    this.stand=this.armed&&b.blocked.down&&Math.abs(b.velocity.x)<30&&Math.abs(s.moveAxis())<=.05&&s.form==="人"&&time>=s.hurtUntil?this.stand+dt:0;
    if(this.stand<PASSAGE.board)return;
    this.busy=true;h.setVelocity(0,0);b.moves=false;playCue("prop-stamp",.7);
    s.tweens.add({targets:[this.cage,h],y:"-=150",duration:PASSAGE.ride,ease:"Sine.easeInOut",onComplete:()=>this.leave()});
  }
  leave(){
    const keep={hp:this.s.hp,mana:this.s.mana},back=this.s.cfg.back;
    if(!back)leaveQuest(keep);
    else if(!castleOn())Zones.enter(back.zone,back.at,keep);
    else{const t=Castle.resolveTarget(Castle.zoneOf(back.zone),back.zone,back.at);Zones.enter(t.room,t.entry,keep)} /* 人在泉前時那一區被關了：從主幹出去，不能關在裡面 */
  }
  fresh(p){return p.id==="font"&&this.s.hp<this.s.maxhp}
  use(p){
    const keep={hp:this.s.hp,mana:this.s.mana};
    if(p.id==="far"){S.posX=REST_ROOM.farX;save();playSfx("door");leaveQuest({...keep,startX:REST_ROOM.farX,safe:true})}
    else this.drink();
  }
  look(){}
  struck(){}
  onDown(){}
  lost(){this.busy=false}
  goal(){return "目標：在月光泉歇一會"}
  tip(){showTip($("tutorialMsg"),"在月光泉前"+useHint()+"休息。",true)}
  /* 月光灌下、血魔慢慢滿，再存檔、開選單 */
  drink(){
    const s=this.s,calm=s.fxReduced,x=REST_ROOM.font,hp0=s.hp,mp0=s.mana,mpMax=s.maxMana||100;
    if(this.busy)return;
    if(s.form!=="人")s.revertForm("toggle");
    s.clearClassActions();s.clearAttacks();s.comboStage=-1;s.comboQueued=false;s.atkBufferUntil=0;s.jumpBufferUntil=0;s.atkPoseUntil=0;s.restoreHeroIdle();
    this.busy=true;s.hero.setVelocityX(0);s.face=s.hero.x>x?-1:1;
    const full=hp0>=s.maxhp&&mp0>=mpMax,ms=full?900:1700,add=Phaser.BlendModes.ADD;
    playCue("prop-bell",.8);playCue("charge",.8);
    const col=s.add.image(s.hero.x,GROUND_Y-150,"dress-glow").setBlendMode(add).setTint(0xbfe0ff).setDepth(8.6).setScale(2.6,8).setAlpha(0);
    s.tweens.add({targets:col,alpha:.8,duration:360});this.flow=1;
    let last=0;
    s.tweens.addCounter({from:0,to:1,duration:ms,onUpdate:tw=>{
      const p=tw.getValue(),hx=s.hero.x,t=p*ms;
      s.hp=Math.round(hp0+(s.maxhp-hp0)*p);s.mana=mp0+(mpMax-mp0)*p;s.drawHud();col.x=hx;
      if(t-last>(calm?200:55)){last=t; /* 水光從泉裡升起，繞進身體 */
        s.fxBurst(x+Phaser.Math.Between(-60,60),GROUND_Y-REST_FONT_H*.5,{n:2,dir:Math.atan2(-120,hx-x),spread:.7,speed:[120,260],grav:-60,colors:[0xffffff,0xbfe0ff,0x7fc4ff],ttl:[520,900],scale:1.2,shrink:.4});
        s.fxBurst(hx+Phaser.Math.Between(-30,30),GROUND_Y-6,{n:1,dir:-Math.PI/2,spread:.4,speed:[90,220],grav:-90,colors:[0xffffff,0xd9f0ff,0xffe2a0],ttl:[620,1100],scale:1.1,shrink:.5})}
    },onComplete:()=>{
      s.hp=s.maxhp;s.mana=mpMax;s.drawHud();this.flow=0;
      Talents.refill();if(typeof Castle!=="undefined"){Castle.resetPhoenix();this.drunk()} /* 歇腳間補滿：恢復不倒與鳳凰羽，記下在哪一間喝的 */
      playCue("heart-heal");s.fxRing(s.hero.x,s.hero.body.center.y,0xbfe0ff,2);s.fxPillar(s.hero.x,1.3);
      s.tweens.add({targets:col,alpha:0,duration:420,onComplete:()=>col.destroy()});
      save();const kept=flushAuto();
      s.time.delayedCall(520,()=>{this.busy=false;if(kept)playCue("save-chime");this.menu(kept)});
    }});
  }
  drunk(){Castle.world().rest={zone:CASTLE.trunkZone,room:"rest",id:"rest-hall"};if(typeof SaveLamp!=="undefined")SaveLamp.spring()}
  menu(kept){
    const note="想換職業隨時可以換，等級和裝備都帶得走；升級強化也可以免費重選。";
    const list=[["換職業",()=>openJobPanel()],["重選強化",()=>Talents.openPicks()],["繼續冒險",null]];
    QuestUi.card("月光泉",`<p>血和魔力都補滿了${kept?"，進度也自動存好了":""}。</p><p class="q-hint">${note}</p>`,list,"is-rest");
  }
  update(time,dt){this.board(time,dt);this.shimmer(time,dt)}
  shimmer(time,dt){
    const s=this.s,wave=s.fxReduced?0:Math.sin(time/420),k=this.flow;
    this.pour=(this.pour||0)+(k-(this.pour||0))*Math.min(1,dt/160);
    this.halo.setAlpha(.5+.1*wave+.35*this.pour).setScale(5+.3*wave+2*this.pour);this.beam.setAlpha(.2+.05*wave+.4*this.pour);
    const y0=this.name.getData("y0"),want=s.heroMark?.kind&&s.nearDoor?.id==="font"?Math.min(y0,s.hero.body.bottom-226):y0;
    this.name.y+=(want-this.name.y)*Math.min(1,dt/90);
    if(!s.fxReduced&&Math.random()<dt/260)s.fxBurst(REST_ROOM.font+Phaser.Math.Between(-70,70),GROUND_Y-REST_FONT_H*.45,{n:1,dir:-Math.PI/2,spread:.5,speed:[20,60],grav:-30,colors:[0xbfe0ff,0xffffff],ttl:[900,1700],scale:.8,shrink:.4,alpha:.7});
  }
}
const REST_FONT_H=216;
