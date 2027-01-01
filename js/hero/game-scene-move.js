/* BattleScene 的一部分：主角的移動輸入、衝刺、步態與地震浮空。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  moveAxis(){
    const keys=(KeyInput.isDown("right")?1:0)-(KeyInput.isDown("left")?1:0);
    const axis=keys||BattleInput.axisX;
    return typeof EdgeBrake==="undefined"?axis:EdgeBrake.filter(this,axis);
  },
  attackDirection(){
    const axis=this.moveAxis();
    return Math.abs(axis)>.1?Math.sign(axis):this.face;
  },
  comboCanContinue(now){
    return this.form==="人"&&this.comboStage>=0&&this.comboStage<2&&
      now>=this.comboCancelAt&&now<=this.comboGraceUntil&&
      (now<this.comboStageEnd||now-this.lastAtk>=this.weapon().cd);
  },
  dashDirection(forSkill=false){
    if(!this.kbReady||this.dead||this.ended||!canResumeExplore()||this.scene.isPaused())return false;
    if(!forSkill&&(this.cast||(this.dash&&!this.dash.hold)))return false;
    const axis=this.moveAxis();
    return Math.abs(axis)>.05?Math.sign(axis):this.face;
  },
  skillHeld(){return KeyInput.isDown("skill")||BattleInput.dash},
  releaseHoldInput(cancelled){
    if(this.skillHeld())return;
    this.holdFace=0;this.holdSoundPlayed=false;
    if(cancelled)this.queuedDash=0;
    if(cancelled||this.time.now>=this.dash?.minUntil)this.endHold();
  },
  readDashInput(priority=false){
    const tap=this.kbDashTap||BattleInput.dashTap,skill=CLASS_SKILLS[this.cfg.jobKey];
    const held=skill.hold&&this.skillHeld();
    this.kbDashTap=BattleInput.dashTap=false;
    if(this.dashHintUntil&&this.time.now>=this.dashHintUntil)this.showDashHint("");
    if(tap&&held&&!this.dash?.hold)this.holdFace=tap;
    if(!held)this.releaseHoldInput(false);
    if(skill.hold&&(priority||this.kbJumpTap||BattleInput.jumpTap||BattleInput.attackTap||
       this.kbMagicTap||BattleInput.magicTap))return;
    if(tap||held||this.queuedDash)this.startDash(tap,held);
  },
  showDashHint(text,action="dash"){
    if(text&&this.time.now<this.dashHintUntil)return;
    this.dashHintUntil=text?this.time.now+450:0;
    const el=$("dashHint");
    if(el&&el.textContent!==text){el.dataset.action=action;el.textContent=text}
  },
  startDash(tap,held=false){
    if(this.handsOff){this.queuedDash=0;return}
    const now=this.time.now,b=this.hero.body,skill=CLASS_SKILLS[this.cfg.jobKey];
    if(this.cast||this.form!=="人"||this.autoForm||this.dead||this.ended||
       this.scene.isPaused()||!canResumeExplore()||now<this.hurtUntil||
       !(b.blocked.down||b.touching.down)||b.velocity.y!==0){
      this.queuedDash=0;return;
    }
    if(this.dash){
      if(!skill.hold&&tap)this.queuedDash=tap;
      return;
    }
    if(now<this.atkPoseUntil){
      if(!tap||held)return;
      if(this.atkPoseUntil-now>DASH.buffer){this.showDashHint("還不能用職技，等收招");return}
      this.queuedDash=tap;this.comboQueued=false;this.atkBufferUntil=0;
      this.showDashHint("");
      return;
    }
    if(held&&(this.comboQueued||now<this.atkBufferUntil)){
      if(!tap)return;
      this.comboQueued=false;this.atkBufferUntil=0; /* 喘息中先按了攻擊又改按職技：以後按的為準 */
    }
    const face=tap||this.queuedDash||(held&&(this.holdFace||this.dashDirection(true)));
    this.queuedDash=0;
    if(!face)return;
    this.showDashHint("");
    this.face=face;
    this.dash={step:0,phase:-1,startedAt:now,skill,distance:this.limitDash(face*skill.distance)};
    this.holdFace=0;
    if(skill.hold){
      /* 按住型職技：放開才結束，格擋期間以 hurtHero 直接擋下傷害。 */
      this.dash.hold=skill.hold;this.dash.minUntil=now+skill.minHold;this.dash.phase=0;
    }else this.invulnUntil=Math.max(this.invulnUntil,now+DASH.invulnerable);
    this.comboQueued=false;this.comboStage=-1;this.atkBufferUntil=0;
    this.jumpPhase=null;this.jumpBufferUntil=0;this.coyoteUntil=0;this.landSquashUntil=0;
    this.resetHeroLean();
    this.hero.setVelocityX(0);
    if(!skill.hold)playSfx("dash");else if(!this.holdSoundPlayed)skill.hold==="charge"?playSfx("magicStart"):playCue("gear-equip",.85);
    if(held)this.holdSoundPlayed=true;
  },
  limitDash(distance){
    const b=this.hero.body, x=b.center.x,dir=Math.sign(distance);
    if(!dir)return 0;
    let stop=dir>0?this.worldW-36:this.worldL+36;
    if(this.openField)return this.quest?.dashLimit?.(x,dir,distance)??dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
    const [left,right]=DEMO.bridgeGap;
    // 停在支撐面內，保留重力與正常步行掉落。
    if(dir>0&&x<BRIDGE_MID)stop=Math.min(stop,left-8);
    if(dir<0&&x>BRIDGE_MID)stop=Math.max(stop,right+8);
    const ledge=this.ledges.find(p=>Math.abs(b.bottom-p.top)<2&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)stop=dir>0?Math.min(stop,ledge.x2-8):Math.max(stop,ledge.x1+8);
    const fence=this.fenceZone.body;
    if(b.bottom>fence.top){
      if(dir>0&&x<fence.center.x)stop=Math.min(stop,fence.left-b.halfWidth);
      if(dir<0&&x>fence.center.x)stop=Math.max(stop,fence.right+b.halfWidth);
    }
    return dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
  },
  showBridgeBarrier(){
    const wall=this.bridgeBarrier;
    if(wall.visible)return;
    wall.setVisible(true).setAlpha(1);
    setMsg(this.form==="霧"?"霧穿不過斷橋，請用狼或蝠":"人形跳不過，請用狼或蝠");
    const hide=()=>wall.setVisible(false);
    if(this.fxReduced)this.time.delayedCall(750,hide);
    else this.tweens.add({targets:wall,alpha:0,delay:300,duration:450,onComplete:hide});
  },
  stepHeroMotion(){
    this.fallPeakY=Math.min(this.fallPeakY,this.hero.body.bottom);
    const b=this.hero.body;
    if(this.flying){ /* 每個物理子步都守住上下界，掉幀時也不會衝過頭 */
      const top=GROUND_Y-formStats(this.form).cap-(this.rise||0);
      if(b.bottom>GROUND_Y&&!this.flySink){b.position.y=GROUND_Y-b.height;b.updateCenter();if(b.velocity.y>0)b.setVelocityY(0)}
      else if(b.velocity.y<0&&b.bottom<top){
        if(b.prev.y+b.height>=top){b.position.y=top-b.height;b.updateCenter()}
        b.setVelocityY(0);
      }
    }
    /* 原有全跳就能越過缺口。只擋向右穿越中線的非通行形態，保留重力與回程。 */
    if(b.prev.x+b.halfWidth<=BRIDGE_MID&&b.center.x>BRIDGE_MID&&this.form!=="狼"&&this.form!=="蝙蝠"){
      b.position.x=BRIDGE_MID-b.halfWidth;b.updateCenter();b.setVelocityX(0);
      this.showBridgeBarrier();
    }
    const lg=this.lunge;
    if(lg){
      if(this.dash||this.cast||this.dead||this.form!=="人")this.endLunge();
      else{
        lg.step++;
        if(lg.step>lg.delay){
          if(lg.distance===null)lg.distance=this.limitDash(lg.face*lg.px);
          const k=lg.step-lg.delay,f=t=>1-(1-t)**2;
          this.hero.setVelocityX(lg.distance*(f(Math.min(1,k/lg.total))-f((k-1)/lg.total))*240);
          lg.active=true;
          if(k>=lg.total)this.lunge=null;
        }
      }
    }
    if(this.attacks.length)this.heroPath.push(b.center.x,b.center.y); /* 兩次更新之間的實際路徑：長幀時照這條路取樣，不用直線估 */
    const d=this.dash;
    if(!d)return;
    if(d.hold){d.step++;this.hero.setVelocityX(0);return}
    const [start,,brake,end]=d.skill.phases;
    if(++d.step>=end){this.dash=null;this.hero.setVelocityX(0);return}
    this.hero.setVelocityX(dashSpeed(d.distance,d.step,start,brake));
  },
  stepQuakeAir(dt){
    // 以 Arcade 實際步進計時，hitstop 暫停物理時不消耗拋物線的時間。
    if(!this.quakeAir.size)return;
    for(const [target,left] of this.quakeAir){
      if(!target.active||!target.body||target.getData("dead")){
        this.quakeAir.delete(target);
      }else if(left<=dt+1e-7||!target.body.enable){
        target.setVelocityY(0);
        target.body.setAllowGravity(false).setGravityY(0);
        this.quakeAir.delete(target);
      }else{
        this.quakeAir.set(target,left-dt);
      }
    }
  },
});
