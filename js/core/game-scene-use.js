/* BattleScene 的一部分：門與機關的互動——頭上的記號、按上或攻擊觸發。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  doorInRange(){
    if(this.quest)return this.quest.near();
    if(this.mode!=="explore"||this.dead||this.ended)return null;
    const distance=door=>Math.abs(door.x-this.hero.x);
    if(this.nearDoor&&this.nearDoor.id!=="chest"&&distance(this.nearDoor)<=115)return this.nearDoor;
    return this.doorSprites.find(d=>distance(d)<=90)||this.chestSpot();
  },
  updateDoorPrompt(){
    if(!this.heroMark)return;
    this.nearDoor=this.doorInRange();
    /* 剛進房時站在身邊的那扇門：離開過它以前，攻擊鍵不觸發，免得一進來揮武器就被送回去（按上照常） */
    if(this.arrivalRoom!==(this.quest||this)){this.arrivalRoom=this.quest||this;this.arrivalDoor=this.nearDoor}
    else if(this.arrivalDoor&&!this.sameUseTarget(this.arrivalDoor,this.nearDoor))this.arrivalDoor=null;
    const kind=this.markKind();
    if(kind===this.heroMark.kind)return;
    if(kind&&!this.heroMark.kind)this.heroMark.since=this.time.now; /* 剛出現時彈一下 */
    this.heroMark.kind=kind;
    if(kind)this.heroMark.im.setFrame(["new","seen","shut"].indexOf(kind));
  },
  /* 頭上符號的樣子：new＝還沒看過／該去的（金底驚嘆號）、seen＝看過了但還能再觸發（暗底）、shut＝還不能進（鎖頭）。
     飛行中按「上」是往上飛，不會觸發，所以不顯示。 */
  markKind(){
    const d=this.nearDoor;
    if(!d||this.dead||this.flying||this.cast||this.dash?.hold)return null;
    if(this.quest)return this.quest.markKind?.(d)??(this.quest.fresh(d)?"new":"seen");
    if(d.id==="chest")return hallChestOpenable()?"new":"shut";
    if(d.id!=="rest"&&!roomUnlock(d.id).open)return "shut";
    if(d.id==="rest")return this.hp<this.maxhp?"new":"seen"; /* 受傷了才用醒目的 */
    return (d.id==="boss"?hasSeal():S.lit.includes(d.id))?"seen":"new";
  },
  buildHeroMark(){
    const key="act-mark",W=120,H=150;
    if(!this.textures.exists(key))this.textures.addSpriteSheet(key,fbCanvas(3,W,H,(x,i)=>{
      const isNew=i===0,shut=i===2,rim=isNew?"#fff3c4":shut?"#8a90ad":"#d9b14a";
      x.lineJoin="round";x.lineCap="round";
      const g=x.createLinearGradient(0,44,0,136);
      if(isNew){g.addColorStop(0,"#ffe38a");g.addColorStop(1,"#d8941f")}
      else{g.addColorStop(0,shut?"#3a4060":"#2b3270");g.addColorStop(1,shut?"#1d2138":"#121642")}
      /* 圓牌＋朝下的小尖角（指著角色） */
      x.beginPath();x.arc(60,88,42,Math.PI*.62,Math.PI*2.38);x.lineTo(60,146);x.closePath();
      x.lineWidth=13;x.strokeStyle="rgba(12,8,24,.85)";x.stroke();x.fillStyle=g;x.fill();
      x.lineWidth=5;x.strokeStyle=rim;x.stroke();
      if(shut){
        x.strokeStyle="#d5daf0";x.lineWidth=7;x.beginPath();x.arc(60,80,12,Math.PI,0);x.lineTo(72,90);x.moveTo(48,80);x.lineTo(48,90);x.stroke();
        x.fillStyle="#d5daf0";x.fillRect(40,88,40,26);return}
      x.fillStyle=isNew?"#3a1d08":"#f3d27a";
      x.beginPath();x.moveTo(50,60);x.quadraticCurveTo(60,53,70,60);x.lineTo(64.5,95);x.quadraticCurveTo(60,99,55.5,95);x.closePath();x.fill();
      x.beginPath();x.arc(60,110,7.5,0,7);x.fill();
      /* 上方的小箭頭：按「上」 */
      x.beginPath();x.moveTo(42,30);x.lineTo(60,13);x.lineTo(78,30);
      x.lineWidth=17;x.strokeStyle="rgba(12,8,24,.85)";x.stroke();x.lineWidth=8;x.strokeStyle=isNew?"#ffe38a":"#d9b14a";x.stroke();
    }),{frameWidth:W,frameHeight:H});
    this.heroMark={kind:null,since:0,im:this.add.image(0,0,key,0).setOrigin(.5,1).setDepth(12.5).setVisible(false)};
  },
  placeHeroMark(time){
    const m=this.heroMark;if(!m)return;
    m.im.setVisible(!!m.kind);if(!m.kind)return;
    const pop=this.fxReduced?1:Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((time-m.since)/180,.2,1)),bob=this.fxReduced?0:Math.sin(time/230)*3;
    m.im.setScale(pop*(m.kind==="new"?.36:.31)).setPosition(this.hero.x,this.hero.body.bottom-(this.form==="狼"?92:this.carrying?188:156)+bob);
    /* 盤面房的高台、探索場地的最上層：符號會頂到血條、提示那一排時改掛在頭的旁邊（朝畫面中間那側） */
    const cam=this.cameras.main;
    if((this.quest?.data?.smallMap||this.rise>0)&&m.im.y-m.im.displayHeight-cam.scrollY<60)
      m.im.setPosition(this.hero.x+(this.hero.x-cam.scrollX<585?64:-64),this.hero.body.bottom-92+bob);
  },
  tryEnterDoor(target){
    if(this.ended||this.dead||this.cast||!canResumeExplore()||this.scene.isPaused()||this.mode!=="explore"&&!this.quest)return; /* 大絕放完才能進門 */
    if(this.dash?.hold)return; /* 格擋、聚氣中不觸發，跟頭上符號一致 */
    if(this.quest){const p=this.flying?null:target||this.quest.near();if(p){this.quest.use(p);return true}return}
    const door=target||this.doorInRange();
    if(!door){setMsg("附近沒有門，沿長廊走到房間門口即可進入。");return}
    if(this.flying){setMsg("變回人形才能進門");return}
    if(door.id==="chest"){this.openHallChest();return true}
    if(door.id==="rest"){enterRest();return true}
    const u=roomUnlock(door.id);
    if(!u.open){lockedMsg(door.id);return true}
    S.posX=Math.round(this.hero.x);save();
    if(door.id==="boss"){playSfx("door");showBoss()}else openRoom(door.id);
    return true;
  },
  attackUseReady(now){
    const q=this.quest;
    return this.form==="人"&&!this.flying&&!this.practicing&&!this.dash&&!this.cast&&!this.queuedDash&&
      now>=this.hurtUntil&&now>=this.atkPoseUntil&&now>=this.comboRestUntil&&
      !this.comboCanContinue(now)&&(!this.atkSeq||now-this.lastAtk>=800)&&now-this.lastMobDownAt>=1200&&
      !this.boomerang&&!this.attacks.some(a=>a.projectile)&&
      this.mode!=="battle"&&this.mode!=="boss"&&!q?.locked&&!q?.fighting&&!q?.ambushOn&&!q?.things?.some(t=>t.chasing?.());
  },
  sameUseTarget(a,b){
    /* 舊守衛房與長廊的寶箱每次查詢會建立新物件，座標和編號仍固定。 */
    return a===b||!!a&&!!b&&!this.quest?.things&&a.id===b.id&&a.x===b.x&&a.base===b.base;
  },
  /* 面前有要用武器敲的東西（閥門、木箱、鐘…）：它比頭上符號指的那樣更近、或那樣東西在背後，攻擊就去敲它。這間解完就不再讓 */
  facingStrikeable(target){
    const q=this.quest,h=this.hero,dx=target.x-h.x,reach=dx*this.face<-20?ZONE_REACH:Math.abs(dx);
    return !!q?.puzzleOpen&&!!q.things?.some(t=>t.box&&(t.x-h.x)*this.face>-20&&Math.abs(t.x-h.x)<=reach&&q.onLevel(t)&&!q.blocked(h.x,t.x));
  },
  attackUseTarget(){
    const mark=this.heroMark,b=this.hero.body;
    if(!mark?.im.visible||!["new","seen"].includes(mark.kind)||
      !(b.blocked.down||b.touching.down)||!this.attackUseReady(this.time.now))return null;
    const target=this.doorInRange();
    if(!target||!this.sameUseTarget(target,this.nearDoor)||target.box||target.upOnly||target.def?.upOnly||target.attackHold?.()||
      target===this.arrivalDoor||this.arrivalDoor&&this.sameUseTarget(target,this.arrivalDoor)||this.facingStrikeable(target)||
      !["new","seen"].includes(this.markKind()))return null;
    const view=this.cameras.main.worldView;
    const visible=o=>o.active&&o.visible&&o.body?.enable&&!o.getData("dead")&&
      Phaser.Geom.Intersects.RectangleToRectangle(view,o.getBounds());
    return this.mobs.getChildren().some(visible)||this.letters.getChildren().some(visible)?null:target;
  },
  /* 「上」和攻擊都在按下的當下處理：換房會整個重開場景，不能放在 update 裡做。同一幀只認先按的那一個。 */
  pressUp(){
    if(!BattleInput.used&&this.tryEnterDoor())BattleInput.used=true;
  },
  keyAttack(){if(!this.useByAttack())this.attack()},
  /* 回傳 true＝這一下攻擊已經用掉了（觸發互動，或同一幀剛按過上） */
  useByAttack(){
    if(BattleInput.used)return true;
    const target=this.attackUseTarget();if(!target)return false;
    if(this.carrying){
      if(Carry.canPutFromAttack(this)&&(!target.putHeld||target.putHeld()===false))Carry.nag();
    }else if(!this.tryEnterDoor(target))return false;
    BattleInput.used=true;this.atkBufferUntil=0;this.comboQueued=false;
    return true;
  },
});
