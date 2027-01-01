/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：出招與傷害：連段、迴旋刃、法球、打怪打王、主角受傷倒下。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  /* v23 攻擊：人形12幀三連段（取消窗接續、判定窗hitSet每擊一次、連段外武器冷卻保留）；
     變身形態攻擊保留武器冷卻，狼撲擊/蝠霧放射，判定窗同樣hitSet。 */
  attack(direction=this.attackDirection()) {
    if(this.carrying){this.atkBufferUntil=0;this.comboQueued=false;if(!this.quest?.locked)Carry.nag();return}
    if(this.dash?.hold&&!this.ended&&!this.dead){
      this.face=direction;
      this.endHold();
    }
    if(this.cast&&this.quakeFreeze&&!this.ended&&!this.dead){this.atkBufferUntil=this.cast.end+160;this.bufferedAttackFace=direction;return} /* 地裂停格中按攻擊：收招後接上（鍵盤直接進這裡） */
    if(this.quest?.locked||this.bossFight?.phase==="heavy")return;
    if(this.bossFight?.answering&&!this.ended)return;
    if (this.ended || this.dead || this.dash || this.cast || this.time.now<this.hurtUntil || !this.hero) return;
    const now=this.time.now,w=this.weapon();
    // 防呆：正常更新會先消耗收招後的職技，若其他入口提前呼叫 attack，也別讓新攻擊搶走這一幀。
    if(this.queuedDash&&now>=this.atkPoseUntil)return;
    this.bufferedAttackFace=direction;
    if (this.form !== "人") {
      if (now - this.lastAtk < (w.formCd || w.cd)) { this.atkBufferUntil = now + 160; return; }
      this.face=direction;
      this.lastAtk = now; this.tutAdvance(2); playSfx("attack",{job:this.cfg.jobKey,form:this.form});
      this.atkSeq++;
      this.attacks.push({stage:0,seq:this.atkSeq,hitSet:new Set(),originX:this.hero.x,
        originY:this.hero.body.center.y,face:this.face,
        range:w.formRange+(this.form==="狼"?34:0),knock:w.formKnock,
        dmgMul:this.form==="狼"?1.1:this.form==="蝙蝠"?.85:.75,
        hitStart:now+70,hitEnd:now+230});
      if (this.form === "狼") {
        this.hero.setVelocityX(this.face * Math.max(620,this.cfg.stats.speed*80*relicStats("wolf").speedMul));
        this.fxGhost(.45);this.fxDust(this.hero.x-this.face*24,this.hero.body.bottom+2,1.2,.65);
        this.fxBurst(this.hero.x+this.face*34,this.hero.body.center.y,{n:8,
          dir:this.face>0?0:Math.PI,spread:1.1,speed:[90,260],grav:260,colors:[0xaeb8dd,0xf3d27a]});
      } else {
        this.fxBurst(this.hero.x+this.face*30,this.hero.body.center.y,{n:9,
          dir:this.face>0?0:Math.PI,spread:1.5,speed:[70,220],grav:40});
        if(this.form==="蝙蝠")this.hero.setVelocityX(this.face*360);
      }
      this.updateCooldownUI();return;
    }
    if(this.comboCanContinue(now)){this.startComboStage(this.comboStage+1,direction);return}
    if(this.comboStage>=0&&now<this.comboStageEnd){
      if(this.comboStage<2)this.comboQueued=true; /* 重擊揮出中多按的不記：否則一秒後會自己多打一發 */
      return;
    }
    if(now<this.comboRestUntil){ /* 重擊後喘息：只有快喘完時（手指剛按下）才接上，早按的不算 */
      if(this.comboRestUntil-now<=REST_BUFFER_MS)this.atkBufferUntil=this.comboRestUntil+80;
      return}
    if(now-this.lastAtk<w.cd){
      this.atkBufferUntil=this.lastAtk+w.cd+180;
      if(this.comboStage>=0&&this.comboStage<2&&now<this.comboGraceUntil)this.comboQueued=true;
      return;
    }
    this.startComboStage(0,direction);
  },
  startComboStage(stage,direction=this.face){
    const now=this.time.now,w=this.weapon(),st=w.stages[stage],tm=V23Logic.comboTiming(w,stage);
    const motion=this.comboMotion=this.airComboMotion(stage,st,tm,this.motion?.["atk"+(stage+1)]);
    this.queuedDash=0;
    this.comboStage=stage;this.comboQueued=false;this.atkBufferUntil=0;
    this.comboStageStart=now;this.comboStageEnd=now+tm.dur;
    this.comboCancelAt=now+tm.cancelAt;this.comboGraceUntil=this.comboStageEnd+tm.grace;
    this.comboRestUntil=st.rest&&!(this.empower?.kind==="phantom"&&now<this.empower.until)?this.comboStageEnd+st.rest*this.gear.rest:0;this.comboRestFrom=now;
    this.lastAtk=now;this.tutAdvance(2);playSfx("attack",{job:this.cfg.jobKey,stage});
    this.atkSeq++;
    /* 取消接下一段前，先把前一段補掃到命中窗尾端或現在（長幀不漏判），再讓它結束，兩段不重疊 */
    if(this.attacks.some(h=>h.melee))this.updateAttacks(this.time.now);
    /* 前一段剩下的近戰判定與軌跡立刻結束 */
    this.attacks=this.attacks.filter(h=>{if(!h.melee)return true;
      const fx=h.fx; /* 這一幀才畫出來的補畫還沒上過畫面：留到至少顯示一次再清 */
      if(fx&&h.fxAt===now)this.time.delayedCall(34,()=>fx.destroy());else fx?.destroy();
      return false});
    this.face=direction;
    if(st.boomerang){this.startBoomerang(st,motion,now);if(motion?.slash)this.startRise(now)}
    else if(st.hits){ /* 斬切扳第三段：一口氣兩下 */
      this.heroPath.length=0;const seq=this.atkSeq;
      for(const [at,span] of st.hits)this.attacks.push(this.makeMeleeHit(stage,st,{...tm,hitStart:at,hitEnd:at+span},motion,now));
      this.time.delayedCall(st.lead,()=>{if(this.atkSeq===seq&&this.comboStage===2)playSfx("attack",{job:this.cfg.jobKey,stage:1})});
    }else if(st.ring)this.heroPath.length=0,this.attacks.push(this.makeMeleeHit(stage,st,tm,motion,now));
    else this.attacks.push({stage,seq:this.atkSeq,hitSet:new Set(),originX:this.hero.body.center.x,
      originY:this.hero.body.center.y,face:this.face,range:st.range,dmgMul:tm.dmgMul,knock:st.knock,
      profile:st.shape,projectile:st.proj,motion,job:this.cfg.jobKey,launchFoot:this.hero.y,
      startedAt:now,hitStart:now+tm.hitStart,hitEnd:now+tm.hitEnd});
    if(this.arm.fx==="double"){const a=this.attacks.at(-1);this.attacks.push({...a,hitSet:new Set(),hitStart:a.hitStart+90,hitEnd:a.hitEnd+90})}
    this.atkPoseFace=this.face;this.comboStrikeShown=false;
    this.atkPoseToken=(this.atkPoseToken||0)+1;
    if(motion)this.setMotionFrame(motion,0);
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,tm.frameStart);
    else if(!this.playHeroAnim("attack",Math.max(.75,430/st.dur)))this.restoreHeroIdle();
    this.atkPoseUntil=this.comboStageEnd;
    const body=this.hero.body;
    if(body.blocked.down||body.touching.down){
      this.hero.setVelocityX(0);
    }
    this.lockUntil=this.comboStageEnd+w.tail;
    /* 前踏：依攻擊進度累積位移（在 stepHeroMotion 逐物理步套用），不再設一次速度被加減速吃掉 */
    this.endLunge();
    this.lunge=st.lunge&&st.lunge[0]&&this.hero.body&&(this.hero.body.blocked.down||this.hero.body.touching.down)
      ?{face:this.face,px:st.lunge[0],delay:Math.round(st.lunge[1]*.24),total:Math.max(1,Math.round((st.lunge[2]-st.lunge[1])*.24)),step:0,distance:null}:null;
    this.resetHeroLean();this.gait.lean=0; /* 跑步接攻擊：第一幀就不帶步態傾斜 */
    if(!motion?.isAir)this.heroAttackLean=this.tweens.add({targets:this,heroLean:Phaser.Math.DegToRad(this.face*(stage===1?-8:7+stage*2)),
      duration:Math.min(150,tm.dur*.35),yoyo:true,ease:"Quad.Out"});
    Talents.swing(this);
    this.updateCooldownUI();
  },
  updateHeroAttackFrame(time){
    if(this.comboStage<0)return;
    const stage=this.comboStage,w=this.weapon(),st=w.stages[stage];
    const motion=this.comboMotion,elapsed=time-this.comboStageStart;
    if(motion?.isAir&&elapsed>=motion.settle&&this.heroOnFloor()&&this.heroJumpSheet){
      const landEnd=Math.max(this.landUntil||0,this.comboStageStart+motion.settle+85);
      if(time<landEnd)this.setJumpFrame(5);
      else if(!this.playHeroAnim("idle"))this.setHeroFrame(this.cfg.sheet,"__BASE");
      return;
    }
    if(motion){
      this.setMotionFrame(motion,this.motionFrameAt(motion,elapsed));
      return;
    }
    if(!this.heroAttack2Sheet)return;
    const strikeAt=this.comboStageStart+st.startup;
    const swingAt=(this.comboStageStart+strikeAt)/2,contactAt=strikeAt;
    const recoverAt=Math.max(strikeAt+90,(strikeAt+this.comboCancelAt)/2);
    let frame=0;
    if(time>=recoverAt&&this.comboStrikeShown)frame=3;
    else if(time>=contactAt){frame=2;this.comboStrikeShown=true}
    else if(time>=swingAt)frame=1;
    this.setHeroFrame(this.heroAttack2Sheet,stage*4+frame);
  },
  /* 普攻的「使勁」：鑑定師蓄力時杖尖聚光、推出時後腳揚塵、重擊後冒汗喘氣；三職重擊後腳下有喘息條，走完才能再打 */
  drawEffort(time){
    if(this.form!=="人"||this.dead||this.cast)return;
    const g=this.effortFx,b=this.hero.body,stage=this.comboStage,w=this.weapon(),reduced=this.fxReduced;
    const motion=this.comboMotion,st=w.stages[stage];
    if(st?.proj&&motion&&time<this.atkPoseUntil){
      const dt=time-this.comboStageStart,face=this.atkPoseFace,q=dt/st.startup;
      if(q<1){
        const tip=this.motionTip(motion,this.motionFrameAt(motion,dt),this.hero.x,this.hero.y,face);
        if(tip){
          const size=[1,1.2,1.7][stage],r=30*size;
          g.fillStyle(0xb981ff,.22+.3*q).fillCircle(tip.x,tip.y,(5+9*q)*size);
          g.fillStyle(0xf4e2ff,.5+.5*q).fillCircle(tip.x,tip.y,(2+4*q)*size);
          if(!reduced){
            /* 光絲由四周往杖尖收：每條起點錯開，越靠近越亮 */
            for(let i=0,n=7+stage*3;i<n;i++){
              const k=(q*1.6+i*.37)%1,a=i*2.4+.5,far=(1-k)*r+6,c=Math.cos(a),sn=Math.sin(a),len=6+10*size*(1-k);
              g.lineStyle(k<.5?1.5:2.5,i%3?0xd9b3ff:0xfff1db,.25+.65*k)
                .lineBetween(tip.x+c*far,tip.y+sn*far,tip.x+c*(far+len),tip.y+sn*(far+len));
            }
          }
        }
      }else if(this.effortSeq!==this.atkSeq){
        this.effortSeq=this.atkSeq;
        if(b.blocked.down||b.touching.down)this.fxDust(this.hero.x-face*24,b.bottom+2,[.8,1,1.4][stage],.6);
        if(stage===2)this.fxShake(110,.004);
      }
    }
    if(time<this.comboStageEnd||time>=this.comboRestUntil)return;
    const total=this.comboRestUntil-this.comboStageEnd,left=this.comboRestUntil-time,x=this.hero.x-21,y=b.bottom+7;
    g.fillStyle(0x05060f,.72).fillRect(x-1,y-1,44,6);
    g.fillStyle(left<90?0xfff4d6:0xf3d27a,.95).fillRect(x,y,42*(1-left/total),4);
    if(!reduced&&this.cfg.jobKey==="appraiser"&&time-(this.sweatAt||0)>190){
      this.sweatAt=time;
      this.fxBurst(this.hero.x+this.face*50,b.bottom-116,{n:2,dir:-Math.PI/2,spread:2.4,speed:[50,110],grav:460,
        colors:[0xbfe6ff,0xe6f6ff],ttl:[300,460],scale:.55,blend:"NORMAL"});
    }
  },
  attackBarrier(x,y,face,ry){
    if(this.openField){const edge=face>0?this.worldW:this.worldL;return this.quest?.wallStop?.(x,face,edge,y-ry,y+ry)??edge}
    let stop=(x<=BRIDGE_MID?face>0:face<0)?BRIDGE_MID:undefined;
    const fence=this.fenceZone.body;
    if(y+ry>=fence.top&&y-ry<=fence.bottom&&(fence.center.x-x)*face>0){
      const edge=face>0?fence.left:fence.right;
      if(stop===undefined||(edge-x)*face<(stop-x)*face)stop=edge;
    }
    return stop;
  },
  setAttackBarrier(hit){
    if(hit.barrierChecked||!(hit.projectile||hit.barrier))return;
    hit.barrierChecked=true;
    const {lift,ry}=hit.profile,extra=(hit.tipLift??lift)-lift;
    hit.stopX=this.attackBarrier(hit.originX,hit.originY-lift-extra/2,hit.face,ry+Math.abs(extra)/2);
    if(hit.stopX!==undefined){
      const span=(hit.stopX-hit.originX)*hit.face;
      if(span<2*hit.profile.rx)hit.profile={...hit.profile,rx:Math.max(1,span/2)};
    }
  },
  /* ===== v42 盜賊第三段：真的丟出去的扳手（獨立物件）去程→折返→回手接住 ===== */
  foes(){
    const weak=this.quest?.weakTarget;
    return [...this.mobs.getChildren().filter(m=>!m.getData("untouchable")),this.boss,...weak?.body.enable?[weak]:[],...(this.bossFight?this.bossFight.letters():this.eliteBolts())];
  },
  attackBodies(){
    const bodies=new Map();
    for(const target of this.foes()){
      if(!target?.body?.enable||target.getData("dead"))continue;
      bodies.set(target,hurtBox(target));
    }
    for(const cd of this.candles){
      if(!cd.active||!cd.getData("on"))continue;
      const halfWidth=cd.displayWidth*.24,halfHeight=cd.displayHeight*.5;
      bodies.set(cd,{left:cd.x-halfWidth,right:cd.x+halfWidth,top:cd.y-halfHeight,bottom:cd.y+halfHeight});
    }
    this.quest?.hitBoxes?.(bodies);
    return bodies;
  },
  startBoomerang(st,motion,now){
    this.clearBoomerang();
    const b=this.hero.body,face=this.face;
    /* 時間點以動作資料的 release／catch 事件為準（舊圖資料剛好是 90／410）；去程 42%、折返停留 11%、回程 47% */
    const starts=motion?this.motionStarts(motion):null,ev=motion?.events;
    const release=ev?.release!=null?starts[ev.release]:st.release,catchAt=ev?.catch!=null?starts[ev.catch]:st.catch;
    const span=catchAt-release,tm={release,catch:catchAt,arrive:release+span*.422,turn:release+span*.531};
    this.boomerang={face,startedAt:now,motion,st:{...st,...tm},shared:new Map(),
      out:{seq:this.atkSeq,hitSet:new Set(),stage:2,dmgMul:st.dmg,knock:st.outKnock,impact:"throw",part:0,face},
      back:{hitSet:new Set(),stage:2,dmgMul:st.dmg,knock:st.knock,impact:"throwBack",part:1,face},
      released:false,pos:null,target:null,spin:0,lastHeroX:b.center.x,
      sample:{time:now,hero:{x:b.center.x,foot:b.bottom},bodies:this.attackBodies()}};
    this.boomerang.out.shared=this.boomerang.back.shared=this.boomerang.shared;
    this.boomerang.out.originX=this.boomerang.back.originX=b.center.x;
  },
  /* 結束前踏：前踏進行中被中斷（暫停、受傷、變身…）要同時清掉水平速度，否則恢復後會再滑一段 */
  endLunge(){
    if(this.lunge?.active&&this.hero?.body)this.hero.setVelocityX(0);
    this.lunge=null;
  },
  clearBoomerang(){
    const bm=this.boomerang;
    if(!bm)return;
    bm.fx?.destroy();bm.img?.destroy();bm.twin?.destroy();
    this.boomerang=null;
  },
  boomHand(bm,dt,hero){
    const m=bm.motion;
    const hand=m&&m.hand?this.motionTip(m,this.motionFrameAt(m,dt),hero.x,hero.foot,bm.face,undefined,"hand"):null;
    return hand||{x:hero.x+bm.face*34,y:hero.foot-88};
  },
  /* 扳手在時刻 tau 的位置：去程固定世界座標、折返停留、回程追「當時」的手；全程不越過柵欄／橋中線 */
  boomPos(bm,tau,heroAt){
    const st=bm.st,dt=tau-bm.startedAt,R=34,face=bm.face;
    const clampX=x=>bm.stop===undefined?x:face>0?Math.min(x,bm.stop-R):Math.max(x,bm.stop+R);
    let x,y;
    if(dt<=st.arrive){
      const p=Math.max(0,(dt-st.release)/(st.arrive-st.release)),e=1-(1-p)**2;
      x=Phaser.Math.Linear(bm.start.x,bm.target.x,e);y=Phaser.Math.Linear(bm.start.y,bm.target.y,e);
    }else if(dt<=st.turn){x=bm.target.x;y=bm.target.y}
    else{
      const hand=this.boomHand(bm,dt,heroAt(tau)),p=Math.min(1,(dt-st.turn)/(st.catch-st.turn)),e=p*p;
      x=Phaser.Math.Linear(bm.target.x,hand.x,e);y=Phaser.Math.Linear(bm.target.y,hand.y,e);
    }
    return {x:clampX(x),y};
  },
  /* 雙飛齒輪扳的第二把：走上方的弧線，出手與接住時和第一把會合 */
  boomArc(bm,tau){const {release,catch:end}=bm.st;return 74*Math.sin(Math.PI*Phaser.Math.Clamp((tau-bm.startedAt-release)/(end-release),0,1))},
  updateBoomerang(time){
    const bm=this.boomerang;
    if(!bm)return;
    const st=bm.st,b=this.hero.body,R=34,lerp=Phaser.Math.Linear;
    if(this.dead||this.ended||this.form!=="人"||Math.abs(b.center.x-bm.lastHeroX)>260){this.clearBoomerang();return}
    bm.lastHeroX=b.center.x;
    const prev=bm.sample,hero={x:b.center.x,foot:b.bottom},bodies=this.attackBodies();
    const t0=prev.time,tEnd=Math.min(time,bm.startedAt+st.catch);
    const span=time-t0;
    const heroAt=tau=>{const f=span>0?Phaser.Math.Clamp((tau-t0)/span,0,1):1;return {x:lerp(prev.hero.x,hero.x,f),foot:lerp(prev.hero.foot,hero.foot,f)}};
    const tRel=bm.startedAt+st.release;
    if(!bm.released&&tEnd>=tRel){
      /* 從實際握點出手；起點、目標都限制在柵欄／橋中線同側；飛行高度從握點降到身體高度 */
      bm.released=true;
      const h=heroAt(tRel),hand=this.boomHand(bm,st.release,h),flightY=h.foot-60;
      bm.stop=this.attackBarrier(h.x,flightY,bm.face,40)??(bm.face>0?WORLD_W:0); /* 沒有柵欄時以世界邊界為限，扳手不飛出畫面 */
      let tx=h.x+bm.face*(st.reach-R);
      if(bm.stop!==undefined)tx=bm.face>0?Math.min(tx,bm.stop-R):Math.max(tx,bm.stop+R);
      let sx=hand.x;
      if(bm.stop!==undefined)sx=bm.face>0?Math.min(sx,bm.stop-R):Math.max(sx,bm.stop+R);
      if((tx-sx)*bm.face<0)tx=sx;
      bm.start={x:sx,y:hand.y};bm.target={x:tx,y:flightY};
      /* 判定從身體前方掃到手上：手伸得再遠，貼身的怪也打得到（不隨圖的大小變）。跟起點、目標一樣不可以越過牆 */
      const nx=h.x+bm.face*Math.min(R,Math.abs(sx-h.x));
      bm.near={x:bm.face>0?Math.min(nx,bm.stop-R):Math.max(nx,bm.stop+R),y:flightY};
    }
    if(bm.released){
      /* 依去程、折返、回程與接住分段補掃：每 8ms 取一點，並含各階段邊界 */
      const taus=new Set(),from=Math.max(t0,tRel);
      for(const k of [0,st.arrive,st.turn,st.catch].map(v=>bm.startedAt+(v===0?st.release:v)))if(k>=from&&k<=tEnd)taus.add(k);
      taus.add(from);taus.add(tEnd);
      const n=Math.max(1,Math.ceil((tEnd-from)/8));
      for(let i=1;i<n;i++)taus.add(from+(tEnd-from)*i/n);
      const list=[...taus].sort((a,c)=>a-c),pts=list.map(tau=>({tau,pos:this.boomPos(bm,tau,heroAt)}));
      for(const part of [bm.out,bm.back]){
        const seg=pts.filter(q=>part===bm.back?q.tau-bm.startedAt>st.turn:q.tau-bm.startedAt<=st.turn);
        if(!seg.length)continue;
        if(part===bm.out&&bm.near){seg.unshift({tau:seg[0].tau,pos:bm.near});bm.near=null}
        this.hitAttackTargets(part,target=>[0,...(this.arm.fx==="twin"?[1]:[])].some(lane=>{
          const rect=bodies.get(target);
          if(!rect)return false;
          const past=prev.bodies.get(target)||rect;
          for(let i=0;i<seg.length;i++){
            const f=span>0?Phaser.Math.Clamp((seg[i].tau-t0)/span,0,1):1;
            const box={left:lerp(past.left,rect.left,f),right:lerp(past.right,rect.right,f),top:lerp(past.top,rect.top,f),bottom:lerp(past.bottom,rect.bottom,f)};
            const at=q=>lane?{x:q.pos.x,y:q.pos.y-this.boomArc(bm,q.tau)}:q.pos;
            const a=at(seg[i?i-1:0]),c=at(seg[i]),m=Math.max(1,Math.ceil(Math.hypot(c.x-a.x,c.y-a.y)/10));
            for(let k=0;k<=m;k++){
              const x=lerp(a.x,c.x,k/m),y=lerp(a.y,c.y,k/m);
              const px=Phaser.Math.Clamp(x,box.left,box.right),py=Phaser.Math.Clamp(y,box.top,box.bottom);
              if((px-x)**2+(py-y)**2<=R*R){this.meleeContact={x:px,y:py};return true}
            }
          }
          return false;
        }));
      }
      bm.pos=pts.at(-1).pos;
      bm.spin=(tEnd-tRel)*Math.PI*2*3/1000; /* 1080°/s */
    }
    bm.sample={time,hero,bodies};
    if(time>=bm.startedAt+st.catch){
      const hand=this.boomHand(bm,st.catch,hero);
      if(!this.fxReduced)this.fxBurst(hand.x,hand.y,{n:4,dir:-Math.PI/2,spread:2.4,speed:[60,160],grav:300,colors:[0xffe3a3,0xdce4e8],ttl:[100,160],shrink:1});
      this.clearBoomerang();
      return;
    }
    if(bm.released)this.drawBoomerang(bm,time);
  },
  drawBoomerang(bm,time){
    const g=bm.fx??=this.add.graphics().setDepth(12);
    g.clear();
    const {x,y}=bm.pos,a=bm.spin,c=Math.cos(a),s=Math.sin(a);
    const real=!!this.weaponKey;
    const half=real?31:30;
    const lanes=this.arm.fx==="twin"?[[y,a],[y-this.boomArc(bm,Math.min(time,bm.startedAt+bm.st.catch)),-a]]:[[y,a]];
    if(this.arm.fx==="chain"){ /* 鎖鏈：手到扳手之間一節一節的鍊環 */
      const h=this.boomHand(bm,time-bm.startedAt,bm.sample.hero),d=Math.hypot(x-h.x,y-h.y),n=Math.floor(d/13),r=Math.atan2(y-h.y,x-h.x);
      for(let i=1;i<n;i++){const t=i/n,px=h.x+(x-h.x)*t,py=h.y+(y-h.y)*t+Math.sin(Math.PI*t)*10,w=i%2?6:2.4;
        g.lineStyle(2.4,i%2?this.tone(1):this.tone(0),1).strokePoints(Array.from({length:9},(_,k)=>{const q=k*Math.PI/4,u=Math.cos(q)*7,v=Math.sin(q)*w*.6;return {x:px+u*Math.cos(r)-v*Math.sin(r),y:py+u*Math.sin(r)+v*Math.cos(r)}}),false)}
    }
    if(!this.fxReduced)for(const [y,a] of lanes){
      /* 兩道短弧殘影，跟著兩端開口、各約 60°，由濃到淡 */
      for(const end of [0,Math.PI]){
        for(let k=0;k<6;k++){
          const a0=a+end-k*Math.PI/18,a1=a+end-(k+1)*Math.PI/18;
          g.lineStyle(3,this.tone(1,0xb8c2c8),.35*(1-k/6)).lineBetween(x+Math.cos(a0)*half,y+Math.sin(a0)*half,x+Math.cos(a1)*half,y+Math.sin(a1)*half);
        }
      }
    }
    if(real){
      const sp=bm.img??=this.add.image(x,y,this.weaponKey).setDepth(12.5).setScale(WEAPON_SCALE);
      this.tumbleWeapon(sp,a).setPosition(x,y).setRotation(a);
      if(lanes[1])(bm.twin??=this.add.image(x,y,this.weaponKey).setDepth(12.4).setScale(WEAPON_SCALE)).setPosition(x,lanes[1][0]).setRotation(lanes[1][1]),this.tumbleWeapon(bm.twin,lanes[1][1]);
      return;
    }
    const P=pts=>pts.map(([px,py])=>({x:x+px*c-py*s,y:y+px*s+py*c}));
    g.fillStyle(0x9aa4aa,1).fillPoints(P([[-26,-4],[10,-4],[10,4],[-26,4]]),true);
    g.fillStyle(0xdce4e8,1).fillPoints(P([[8,-10],[26,-10],[26,-4],[17,-4],[17,4],[26,4],[26,10],[8,10]]),true);
    g.lineStyle(1.5,0x3a4046,.9).strokePoints(P([[8,-10],[26,-10],[26,-4],[17,-4],[17,4],[26,4],[26,10],[8,10]]),true);
  },
  updateAttacks(time){
    if(!this.attacks.length)return;
    const previous=this.attackSample,bodies=new Map();
    const hero={x:this.hero.body.center.x,y:this.hero.body.center.y,
      foot:this.hero.y-this.actionLift,tilt:this.heroTilt()};
    for(const target of this.foes()){
      if(!target?.body?.enable||target.getData("dead"))continue;
      bodies.set(target,hurtBox(target));
    }
    for(const cd of this.candles){
      if(!cd.active||!cd.getData("on"))continue;
      const halfWidth=cd.displayWidth*.24,halfHeight=cd.displayHeight*.5;
      bodies.set(cd,{left:cd.x-halfWidth,right:cd.x+halfWidth,top:cd.y-halfHeight,bottom:cd.y+halfHeight});
    }
    this.quest?.hitBoxes?.(bodies);
    this.attacks=this.attacks.filter(hit=>{
      if(hit.melee)return this.updateMelee(hit,time,hero,bodies,previous);
      if(time<hit.hitStart){
        return true;
      }
      if(hit.profile&&(!previous||previous.time<hit.hitEnd)){
        /* 掉幀時補掃上一幀到本幀的路徑，起訖都裁在出手窗內。 */
        const sampleStart=previous?.time??hit.startedAt;
        const fromTime=Math.max(hit.hitStart,sampleStart),toTime=Math.min(time,hit.hitEnd);
        const span=time-sampleStart;
        const fromFraction=span>0?(fromTime-sampleStart)/span:1;
        const toFraction=span>0?(toTime-sampleStart)/span:1;
        if(!hit.launched){
          /* 前搖期間仍可走跳，主特效以武器實際出手時的位置發出。 */
          const start=previous?.hero||{x:hit.originX,y:hit.originY,foot:hit.launchFoot,tilt:0};
          const lerp=Phaser.Math.Linear;
          hit.originX=lerp(start.x,hero.x,fromFraction);
          hit.originY=lerp(start.y,hero.y,fromFraction);
          if(hit.projectile&&hit.motion){
            const frame=this.motionFrameAt(hit.motion,hit.hitStart-hit.startedAt);
            const foot=lerp(start.foot,hero.foot,fromFraction),tilt=lerp(start.tilt,hero.tilt,fromFraction);
            const squash=hit.motion.isAir?0:Math.max(0,(this.landSquashUntil-hit.hitStart)/110)*.025;
            const tip=this.motionTip(hit.motion,frame,hit.originX,foot,hit.face,tilt,"tip",squash);
            if(tip){
              hit.baseStart=hit.profile.start;
              hit.baseLift=hit.profile.lift;
              hit.profile={...hit.profile,start:(tip.x-hit.originX)*hit.face};
              hit.tipLift=hit.originY-tip.y;
            }
            /* 障礙物仍從角色一側查起，杖尖即使伸過牆面，法球也會貼著近側截止。 */
          }
          hit.launched=true;
          if(hit.projectile){
            playSfx("cast",{stage:hit.stage});
            const at=weaponAttackShape(hit,hit.hitStart);
            if(this.textures.exists("fx-magic-hit"))this.fxOneShot("fx-magic-hit"+(this.magicSkin||""),at.x,at.y,{display:[52,60,88][hit.stage],depth:12.4,life:110,alpha:.75});
          }
        }
        this.setAttackBarrier(hit);
        if(hit.profile.kind==="star"&&!hit.boomed){hit.boomed=true;this.starLand(hit)} /* 光、聲、震動、停格都在結算傷害的同一幀 */
        const steer=hit.projectile?shape=>this.steerOrb(hit,shape):shape=>shape;
        /* 本幀要檢查的高位路徑 [起, 訖, 起比例, 訖比例]；同幀到牆時在 clip 切開，避免把「飛到牆邊再停住」誤拉成整幀等速。 */
        const {start,rx}=hit.profile,travel=hit.range-rx-start;
        const clip=hit.stopX!==undefined&&travel>0
          ?hit.hitStart+(hit.hitEnd-hit.hitStart)*(((hit.stopX-hit.originX)*hit.face-rx-start)/travel):NaN;
        const clipFraction=span>0?(clip-sampleStart)/span:1;
        /* 卡頓時一幀會飛很遠：切成每段最多 24 px 逐段追蹤，才不會跨過近處的目標。 */
        const cuts=[[fromTime,fromFraction]],leg=(t,f)=>{
          const [t0,f0]=cuts.at(-1),n=hit.projectile?Math.max(1,Math.ceil(Math.abs(weaponAttackShape(hit,t).x-weaponAttackShape(hit,t0).x)/24)):1;
          for(let i=1;i<=n;i++)cuts.push([t0+(t-t0)*i/n,f0+(f-f0)*i/n]);
        };
        if(clip>fromTime&&clip<toTime)leg(clip,clipFraction);
        leg(toTime,toFraction);
        const path=cuts.map(([t,f])=>[steer(weaponAttackShape(hit,t)),f]),to=path.at(-1)[0];
        const sweeps=path.slice(1).map(([b,fb],i)=>[path[i][0],b,path[i][1],fb]);
        let close=null;
        if(!hit.closeChecked&&hit.baseStart!==undefined){
          hit.closeChecked=true; /* 杖尖到角色之間的貼身補掃，只做一次 */
          const {rx}=hit.profile,clamp=x=>hit.stopX===undefined?x:hit.face>0?Math.min(x,hit.stopX-rx):Math.max(x,hit.stopX+rx);
          close=weaponAttackShape(hit,hit.hitStart);
          sweeps.push([{...close,x:clamp(hit.originX+hit.face*hit.baseStart)},close,fromFraction,fromFraction]);
        }
        /* 低位補掃：飛行中只用來點燭台；敵人與飛彈只在貼身那一段補掃，不會被看不見的低線隔空打到。 */
        const lows=hit.tipLift===undefined?[]:sweeps.map(([a,b,fa,fb])=>
          [weaponAttackLowShape(hit,a),weaponAttackLowShape(hit,b),fa,fb]),nearLows=close?lows.slice(-1):[];
        if(time<=hit.hitEnd)this.fxAttack(hit,to);
        const reaches=target=>{
          const bounds=bodies.get(target);
          if(!bounds)return false;
          const past=previous?.bodies.get(target)||bounds;
          if(hit.stopX!==undefined){
            // A body touching the near face can be hit. A body entirely behind it cannot.
            const edge=hit.face>0?"left":"right";
            if((bounds[edge]-hit.stopX)*hit.face>=0&&(past[edge]-hit.stopX)*hit.face>=0)return false;
          }
          const touching=([a,b,fa,fb])=>weaponAttackTouches(a,b,bounds,past,fa,fb);
          if(sweeps.some(touching))return true;
          return (target.body?nearLows:lows).some(touching);
        };
        if(hit.projectile){if(this.detonateOrb(hit,to,reaches,bodies))return false}
        else this.hitAttackTargets(hit,reaches);
      }else if(!hit.profile&&time<=hit.hitEnd){
        /* 變身攻擊沿用原本撲擊／放射範圍。 */
        this.hitAttackTargets(hit,target=>{
          const candle=!target.body,dx=target.x-hit.originX;
          const range=candle?Math.max(84,hit.range*.58):hit.range;
          const dy=Math.abs((candle?target.y:target.body.center.y)-hit.originY);
          return (Math.abs(dx)<42||(Math.abs(dx)<range&&Math.sign(dx)===hit.face))&&
            (target===this.boss?dy<140:dy<=(candle?110:98));
        });
      }
      if(time<=hit.hitEnd)return true;
      if(hit.projectile&&hit.fx&&!this.fxReduced) /* 飛到射程盡頭：散成光屑 */
        this.fxBurst(hit.fly.x,hit.fly.y,{n:7,dir:hit.face>0?0:Math.PI,spread:2.6,speed:[20,110],grav:20,colors:[this.tone(1,0xd9b0ff),this.tone(0,0x9a5cff),0xffe9c2],ttl:[180,380]});
      hit.fx?.destroy();
      return false;
    });
    this.attackSample=this.attacks.length?{time,hero,bodies}:null;
    this.heroPath.length=0;
  },
  /* v59 法球打到第一個敵人就炸開，波及範圍內的其他敵人；燭台與信使的信件擋不住它。回傳是否已引爆。 */
  detonateOrb(hit,shape,reaches,bodies){
    const {face}=hit,edge=face>0?"left":"right";
    let first=null;
    for(const m of this.foes()){
      const box=bodies.get(m);
      if(!box||m.isBossLetter||!m.body.enable||!reaches(m))continue;
      if(!first||(box[edge]-first.box[edge])*face<0)first={m,box};
    }
    if(!first){this.hitAttackTargets(hit,reaches);return false}
    if(this.arm.fx==="pierce")return this.pierceOrb(hit,reaches,bodies);
    const {box}=first,w=box.right-box.left,radius=this.weapon().stages[hit.stage].blast;
    /* 爆點在目標靠近法師的那一側、身體裡面一點；貼身時不跑到法師背後 */
    let x=box[edge]+face*Math.min(30,w*.45);
    if((x-hit.originX)*face<10)x=hit.originX+face*10;
    if(hit.stopX!==undefined)x=face>0?Math.min(x,hit.stopX-2):Math.max(x,hit.stopX+2);
    const y=this.orbAimY(shape.y,box),from=hit.orbPath?.[1]||{x:hit.originX+face*hit.profile.start,y:shape.y};
    const inBlast=target=>{
      const b=bodies.get(target);if(!b||target.isBossLetter)return false;
      if(hit.stopX!==undefined&&(b[edge]-hit.stopX)*face>=0)return false;
      const dx=Math.max(b.left-x,0,x-b.right),dy=Math.max(b.top-y,0,y-b.bottom),ahead=((b.left+b.right)/2-x)*face>-w/2;
      return radius>0&&ahead&&Math.hypot(dx,dy*1.25)<=radius;
    };
    this.fxMagicHit(x,y,face,hit.stage,(x-from.x)*face>0?from:null,this.weapon().stages[hit.stage].wide);
    if(hit.stage===2&&first.m!==this.boss&&!first.m.getData("fly"))this.fxDust(x,box.bottom+2,1.6,.6); /* 塵土揚在怪物腳下 */
    this.magicBlast=hit;hit.direct=first.m;
    try{this.hitAttackTargets(hit,t=>t===first.m||inBlast(t)||(t.isBossLetter||!t.body)&&reaches(t))}
    finally{this.magicBlast=null}
    hit.fx?.destroy();
    return true;
  },
  /* 貫星雷棱杖：不爆炸，由近到遠一隻一隻貫穿，每多穿一隻更痛 */
  pierceOrb(hit,reaches,bodies){
    const {face}=hit,base=hit.baseMul??=hit.dmgMul*.8,edge=face>0?"left":"right";
    const line=this.foes().filter(m=>bodies.has(m)&&!m.isBossLetter&&m.body.enable&&!hit.hitSet.has(m)&&reaches(m)).sort((a,b)=>(bodies.get(a)[edge]-bodies.get(b)[edge])*face);
    this.magicBlast=hit;
    try{for(const m of line){
      const b=bodies.get(m);hit.dmgMul=base*(1+.1*(this.arm.tune?.k||1)*(hit.pierced||0));hit.pierced=(hit.pierced||0)+1;
      this.fxMagicHit((b.left+b.right)/2,this.orbAimY(hit.fly.y,b),face,hit.stage===2?1:0,null);
      this.hitAttackTargets(hit,t=>t===m);
    }}finally{this.magicBlast=null}
    this.hitAttackTargets(hit,t=>(t.isBossLetter||!t.body)&&reaches(t));
    return false;
  },
  hitAttackTargets(hit,touches){
    const st=this.cfg.stats,G=this.gear,arm=this.armStrike(hit),landed=[],critOf=t=>!!arm.boost||Math.random()<critRate(st.crit+G.crit+arm.crit+(arm.fx==="frost"&&this.chilled(t)?.15*(this.arm.tune?.k||1):0),hit.stage===2&&!hit.spell),
      critMul=(st.critMul||2)+G.critMul,low=this.hp<this.maxhp*.4,up=!this.hero.body.blocked.down&&!this.hero.body.touching.down,
      power=(G.atk+Talents.atk(this,hit))*this.lvMul*(hit.spell?G.magic*Talents.ultMul(this):1)*(hit.spell?1:1+(low?G.rage:0)+(up?G.air:0)); /* 低血與跳擊相加，不連乘；魔法不吃（攻城師、架構師的大絕在 Talents.ultMul 另外補低血那份） */
    this.breaking=!!hit.spell||hit.stage===2; /* 重擊與魔法打得斷菁英怪的招式 */
    this.blinkStrike=!!hit.blink; /* 瞬殺的斬弧自己演，不疊通用星爆與光環 */
    this.gearShield=Math.max(G.shield,hit.spell?G.capMagic??G.magic:1); /* 取較大的一個，不連乘：Boss 護盾不會兩下就破 */
    for(const target of this.foes()){
      if(!target?.body?.enable||hit.hitSet.has(target)||!touches(target))continue;
      hit.hitSet.add(target);
      if(target.eliteBolt){this.breakEliteBolt(target);continue}
      if(target.isBossLetter){this.bossFight.breakLetter(target);continue}
      if(this.quest?.receiveHit&&(target===this.boss||target===this.quest.weakTarget)){
        this.quest.receiveHit(hit,target,hit.face,hit.impact);continue;
      }
      let crit,dmg;
      if(hit.shared){
        /* 回力鏢去程與回程共用同一次暴擊／傷害骰：去程拿一半、回程拿其餘。 */
        let roll=hit.shared.get(target);
        if(!roll){
          const c=critOf(target);
          roll={crit:c,total:Math.max(2,Math.round(st.atk*power*arm.mul*hit.dmgMul*(c?critMul:1)*(.8+Math.random()*.5)))};
          hit.shared.set(target,roll);
        }
        crit=roll.crit;
        const first=Math.max(1,Math.floor(roll.total/2));
        dmg=hit.part===0?first:Math.max(1,roll.total-first);
      }else{
        crit=critOf(target);
        dmg=Math.max(1,Math.round(st.atk*power*arm.mul*hit.dmgMul*(hit.direct&&target!==hit.direct?this.weapon().splash||1:1)*(crit?critMul:1)*(.8+Math.random()*.5)));
      }
      if(this.time.now<(this.knowledgeBuffUntil||0))dmg=Math.max(1,Math.round(dmg*1.25));
      const kd=hit.quake?(Math.sign(target.x-hit.originX)||hit.face):hit.face;
      const impact=hit.impact||(hit.quake?"quake":null);
      this.meleeStage=hit.stage;landed.push(target);
      if(target===this.boss)this.damageBoss(dmg,kd,crit,impact);
      else this.damageMob(target,dmg,kd,crit,hit.stage,hit.knock,impact,hit);
      if(hit.quake&&target!==this.boss&&target.body.enable){
        target.setVelocityY(-310);
        if(!target.body.allowGravity||this.quakeAir.has(target)){
          target.body.setGravityY(550).setAllowGravity(true);
          this.quakeAir.set(target,.350);
        }
      }
    }
    this.gearShield=1;this.hitCap=null;this.breaking=false;this.blinkStrike=false;
    if(landed.length&&arm.fx)this.armEffect(hit,landed,arm);
    this.quest?.strike?.(hit,touches);
    this.candles.forEach(cd=>{
      if(!cd.active||!cd.getData("on")||hit.hitSet.has(cd)||!touches(cd))return;
      hit.hitSet.add(cd);
      if(cd.getData("prop")){this.fxSpark(cd.x,cd.y-60,1);playSfx("hit",{light:true});this.quest?.look(cd.getData("prop"));return} /* 探索關卡：敲一下就會動 */
      cd.setData("on",false);
      playSfx("hit",{light:true});
      const meleeImpact=hit.impact==="hammer"||hit.impact==="wrench"||hit.impact==="throw"||hit.impact==="throwBack";
      if(meleeImpact)this.fxMeleeHit(hit.impact==="hammer"?"hammer":"wrench",cd.x,cd.y-24,hit.face,hit.stage||0);
      else if(!hit.quake)this.fxSpark(cd.x,cd.y-24,1.05);
      if(!meleeImpact&&!hit.quake)this.fxBurst(cd.x,cd.y-22,{n:12,speed:[50,240],grav:340,tex:"fx-ember",
        frames:[0,1,2,3],colors:[0xffd76a,0xc9a227,0x69d98a],ttl:[300,300],alpha:.65,shrink:.5});
      this.fxBurst(cd.x,cd.y-10,{n:7,speed:[40,150],grav:420,frames:[2,5],
        colors:[0xffd76a,0x69d98a,0x2e8a5a],ttl:[300,300],alpha:.6});
      this.tweens.add({targets:cd,alpha:0,y:cd.y+14,duration:300,
        onComplete:()=>cd.destroy()});
      const heart=this.heartsGroup.create(cd.x,cd.y-46,"heart",0).setDepth(9);
      this.hdFit(heart,38);this.fxHeartFlash(cd.x,cd.y-52);
      heart.body.setSize(30,30);
      heart.setVelocity(Phaser.Math.Between(-40,40),-190);heart.setBounce(.45);
      this.tweens.add({targets:heart,scaleX:heart.scaleX*1.18,scaleY:heart.scaleY*1.18,
        duration:320,yoyo:true,repeat:-1});
    });
  },
  /* 命中聲跟著打人的東西走：狼爪、鐵鎚、扳手、法術 */
  hitSource(impact){
    if(this.form!=="人")return this.form==="霧"?"magic":"claw";
    if(impact==="hammer"||impact==="quake")return "hammer";
    if(impact)return "wrench";
    return {builder:"hammer",mechanic:"wrench",appraiser:"magic"}[this.cfg.jobKey];
  },
  damageMob(m,dmg,face,crit,stage,knock=190,impact,hit){
    if(!m.body?.enable||m.getData("dead")||m.getData("untouchable"))return;
    const foe=(this.stoneFoeHit?.(m,face,hit)??1)*(this.moreFoeHit?.(m,face,hit)??1),blocked=foe<1,weak=blocked?null:this.weakFoeHit(m,hit,impact),mul=weak||!blocked&&this.weakUlt(m,hit,impact)?foe*WEAK_MUL:foe; /* v97 弱點（weakness.js） */
    if(mul!==1)dmg=Math.max(1,Math.round(dmg*mul));
    m.setData("hp",m.getData("hp")-dmg);
    m.setData("hpUntil",this.time.now+3000);
    const killed=m.getData("hp")<=0;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=this.meleeContact;
      this.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:m.x-face*20,c?c.y:m.body.center.y,face,this.meleeStage||0);
    }else if(this.magicBlast){
      if(crit)this.fxRing(m.x,m.body.center.y,0xffd98a,1.3); /* 爆光由 fxMagicHit 畫在接觸點 */
    }else if(!impact&&!this.blinkStrike){
      const builderHit=this.cfg.jobKey==="builder",spell=this.hitSource(impact)==="magic";
      this.fxSpark(m.x-face*20,m.y-38,(crit?1.2:1)*(builderHit?1.12:1),builderHit?0xffc93c:spell?0xc79bff:undefined,builderHit?.55:undefined);
      this.fxBurst(m.x,m.y-24,{n:crit?14:8,dir:face>0?-.35:Math.PI+.35,
        spread:1.5,speed:[80,crit?330:250],grav:420,ttl:[300,300],alpha:.62,
        colors:builderHit?[0xffd76a,0xc9a227,0x69d98a,0x2e8a5a]:undefined});
      if(crit)this.fxRing(m.x,m.y-14,0xffb84d,1.15);
    }
    if(blocked){
      this.fxSpark(m.x-face*22,m.body.center.y,.8,0xffdf9c,.5);
      this.fxHitstop(FxUtil.hitstopMs(false,false,false));
      playSfx("hit",{guard:true,light:true});
    }else if(impact==="proc");
    else if(melee||this.magicBlast)this.meleeFeel(impact,this.meleeStage||0,killed,crit);
    else if(impact!=="quake"){
      this.fxHitstop(FxUtil.hitstopMs(crit,killed,false));
      this.fxShake(killed?150:100,killed?.0034:crit?.003:.0022);
    }
    const word=weak?this.weakShow(m,weak):"";
    this.floatText(m.x,m.y-96,(crit?"暴擊 ":"")+word+dmg+(crit?"!":""),
      crit?"#ffb84d":word?"#ffc46b":impact==="proc"?"#bfe8ff":"#ffe27a",crit?36:impact==="proc"?19:24);
    if(!blocked){
      if(impact==="proc"){if(killed)playSfx("hit",{light:true})}
      else{
        this.hurtFlash(m,this.magicBlast?170:120,null,this.hitSource(impact)==="magic");
        playSfx("hit",{crit,killed,src:this.hitSource(impact),stage:this.meleeStage||0});
      }
    }
    if(typeof SfxWorld!=="undefined"&&(killed||!blocked&&impact!=="proc"))SfxWorld.foe(m.getData("kind"),killed,this.time.now); /* 打到誰聽得出來：接在命中聲後面 */
    if(killed){
      m.setData("dead",true);this.kills++;this.lastMobDownAt=this.time.now;m.recoil?.stop();
      if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&this.quest?.key&&m.getData("spawnIdx")!==undefined)Castle.markMobKilled(this.quest.key,m.getData("spawnIdx"));
      m.setVelocityX(0);if(m.body)m.body.enable=false;
      m.clearTint();this.fxDissolve(m.x,m.y-12,false);this.fxSoul(m.x,m.y-20);
      m.getData("hpBg")?.destroy();m.getData("hpFill")?.destroy();m.getData("warnTxt")?.destroy();
      m.setData({hpBg:null,hpFill:null,warnTxt:null});
      m.play(m.getData("pre")+"-die",true);
      const stone=typeof STONE_FOES!=="undefined"&&STONE_FOES[m.getData("kind")]||m.more;
      this.moreFoeDied?.(m);
      this.tweens.add({targets:m,alpha:0,...(stone?{}:{angle:face*24,y:m.y+10}),duration:700,ease:"Quad.In"});
      this.time.delayedCall(750,()=>{if(m.active){m.getData("shadow").destroy();m.destroy()}});
      if(m.elite){this.endEliteAct(m);this.dropEliteLook(m)}
      if(!m.getData("practice")&&!m.getData("noReward")){
        this.killReward(m);
        this.dropLoot(m.x,m.y,{kind:m.getData("kind"),elite:!!m.elite}); /* 菁英怪依 LOOT.elite 機率掉寶 */
        if(this.mode==="explore"&&!m.elite&&!m.getData("noRespawn"))this.respawns.push({kind:m.getData("kind"),home:m.getData("home"),opt:m.getData("opt"),at:this.time.now+LOOT.respawn});
      }
      this.drawHud();
    }else if(blocked){return}
    else if(m.elite&&impact!=="proc"&&!this.breaking&&stage!==2&&(m.elite.armor||m.elite.act&&m.elite.act.stage!=="rest")){
      this.fxSpark(m.x-face*24,m.body.center.y,.7,0xffe2a0,.5); /* 撐住了：照樣扣血，但打不退、打不斷 */
    }else if(impact!=="proc"&&!this.foeFlinch(m,face,hit)){
      this.fxSpark(m.x-face*24,m.body.center.y,.6,0xffe2a0,.45); /* v95 連續被打斷幾次後會硬撐一招：照樣扣血，但打不退（flinch.js） */
    }else if(impact!=="proc"){
      if(m.elite)this.breakElite(m);
      const orb=this.cfg.jobKey==="appraiser"&&!hit?.spell&&this.mobTune?.(m),kb=orb?orb.orbKnock:1; /* v94 房裡小怪不會被法球一路推著走 */
      m.play(m.getData("pre")+"-hurt",true);if(m.more)m.more.shown=null;
      m.setData("lockUntil",this.time.now+(m.flinch?.now===this.time.now?FLINCH.stun:orb?orb.orbStun:200));
      if(this.magicBlast&&!this.fxReduced){ /* 被炸得往後仰，再站回來 */
        m.recoil?.stop();m.lean=face*[9,11,18][stage]; /* 角度每幀由敵人更新處重設，後仰量另外記 */
        m.recoil=this.tweens.add({targets:m,lean:0,duration:[210,230,320][stage],ease:"Back.Out"});
      }
      m.setPosition(m.x+face*(this.cfg.jobKey==="builder"||this.magicBlast?16:8*kb),m.y);m.body.setDragX(950);m.setVelocityX(face*knock*kb); /* v31 不用body.reset免漂移 */
      this.time.delayedCall(230,()=>{if(m.active&&m.body)m.body.setDragX(0)});
    }
  },
  damageBoss(dmg,face,crit,impact){
    if(this.bossFight){this.bossFight.hitShield(dmg,face,crit,impact);return}
    if(this.quest?.receiveHit){this.quest.receiveHit(null,this.boss,face,impact);return}
    if(!this.boss?.body.enable||this.boss.getData("dead"))return;
    if(this.quest&&(!this.quest.fighting||this.quest.shield)){if(impact!=="proc")this.fxSpark(this.boss.x-face*40,this.boss.body.center.y,.8,0xffe2a0,.6);return} /* 咆哮時打不動 */
    this.boss.setData("hp",this.boss.getData("hp")-dmg);
    const killed=this.boss.getData("hp")<=0;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=this.meleeContact;
      this.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:this.boss.x-face*30,c?c.y:this.boss.body.center.y,face,this.meleeStage||0);
    }else if(this.magicBlast){
      this.fxRing(this.boss.x,this.boss.y-8,crit?0xffd98a:0xc9a0ff,crit?1.6:1.25);
    }else if(!impact&&!this.blinkStrike){
      this.fxSpark(this.boss.x-face*34,this.boss.y-34,crit?1.7:1.3);
      this.fxBurst(this.boss.x,this.boss.y-8,{n:crit?22:13,
        dir:face>0?-.3:Math.PI+.3,spread:1.8,speed:[100,420],grav:430,
        colors:[0xf3d27a,0xfff4d6,0xc9a0ff,0xe5484d]});
      this.fxRing(this.boss.x,this.boss.y-8,crit?0xffb84d:0xc9a0ff,crit?1.6:1.25);
    }
    if(impact==="proc");
    else if(melee||this.magicBlast)this.meleeFeel(impact,this.meleeStage||0,killed,crit);
    else if(impact!=="quake"){
      this.fxHitstop(FxUtil.hitstopMs(crit,killed,true));
      this.fxShake(killed?260:120,killed?.004:.003);
    }
    this.floatText(this.boss.x,this.boss.y-110,(crit?"暴擊 ":"")+dmg+(crit?"!":""),
      crit?"#ffb84d":"#ffe27a",crit?38:impact==="proc"?20:26);
    if(impact!=="proc"||killed){
      this.hurtFlash(this.boss,120,null,this.hitSource(impact)==="magic");playSfx("hit",{crit,killed,src:this.hitSource(impact),stage:this.meleeStage||0});
      if(typeof SfxWorld!=="undefined")SfxWorld.foe(this.quest?this.quest.data?.boss?.pose:"messenger",killed,this.time.now,true)}
    if(this.quest){this.quest.struck();if(killed)this.quest.won();return}
    if(killed){
      this.boss.setData("dead",true);this.boss.body.enable=false;this.bossDown=true;this.kills++;
      this.boss.clearTint();this.fxDissolve(this.boss.x,this.boss.y,true);
      this.fxPillar(this.boss.x,1.7);this.boss.play("boss-die",true);
      this.tweens.killTweensOf(this.boss);
      setMsg("迷途信使被擊退了！（正式封印還是要靠全班問答喔）");
      this.time.delayedCall(1100,()=>this.boss.active&&this.boss.setAlpha(.35));
      this.dropLoot(this.boss.x,this.boss.y,{kind:"boss"}); /* 獎勵戰守衛必掉稀有以上 */
      this.earnXp(HERO_LEVEL.guard,this.boss.x,this.boss.y-150);
      this.drawHud();
    }else if(impact!=="proc"){
      if(impact!=="quake"&&impact!=="throw"){
        this.boss.setPosition(this.boss.x+face*7,this.boss.y); /* v31 不用body.reset免漂移 */
        this.boss.body.setDragX(800);this.boss.setVelocityX(face*105);
        this.time.delayedCall(260,()=>{if(this.boss.active){this.boss.setVelocityX(0);this.boss.body.setDragX(0)}});
      }
      this.boss.play("boss-hurt",true);
      this.time.delayedCall(320,()=>{
        if(this.boss.active&&!this.boss.getData("dead"))this.boss.play("boss-idle",true)});
    }
  },
  /* v23 狼高速衝撞：速度夠快撞到怪造成衝撞傷害（依階），每怪有冷卻不連刷 */
  wolfRamCheck(time,fromX=this.hero.x){
    if(this.form!=="狼"||(this.autoForm&&!this.autoForm.rush)||(!this.autoForm&&Math.abs(this.hero.body.velocity.x)<320))return;
    this.meleeStage=0;
    // 一鍵位移由軌跡指定，物理速度為零。檢查這一幀實際走過的整段。
    const st=relicStats("wolf"),face=this.autoForm?.face||Math.sign(this.hero.body.velocity.x)||this.face;
    const ramDmg=time<(this.knowledgeBuffUntil||0)?Math.max(1,Math.round(st.ramDmg*1.25)):st.ramDmg;
    const distance=x=>Math.max(Math.min(fromX,this.hero.x)-x,x-Math.max(fromX,this.hero.x),0);
    const reach=m=>{const up=this.hero.body.center.y-m.body.center.y;return up<WOLF_REACH.up&&up>-WOLF_REACH.down};
    this.mobs.getChildren().forEach(m=>{
      if(!m.body.enable||time<(m.getData("ramUntil")||0))return;
      if(distance(m.x)<62&&reach(m)){
        m.setData("ramUntil",time+st.ramCd);
        this.fxBurst(m.x,m.body.center.y,{n:10,dir:face>0?0:Math.PI,spread:1.4,
          speed:[90,300],grav:300,colors:[0xaeb8dd,0xf3d27a]});
        this.damageMob(m,ramDmg,face,false,2);
        if(m.active&&m.body&&!m.getData("dead"))m.setVelocityX(face*st.ramKnock);
      }});
    if(this.boss?.body.enable&&
       time>=(this.boss.getData("ramUntil")||0)&&
       distance(this.boss.x)<78&&
       Math.abs(this.boss.body.center.y-this.hero.body.center.y)<110){
      this.boss.setData("ramUntil",time+st.ramCd);
      this.damageBoss(ramDmg,face,false);
    }
  },
  /* 急速狼衝無敵：小怪、咒卷、赤焰、Boss 突進都傷不到；急速撞到實物彈回的途中也算 */
  wolfSafe(){const af=this.autoForm;return af?.form==="狼"&&!!(af.rush||af.bounce?.safe)},
  hurtHero(dmg, fromX) {
    const now = this.time.now;
    if(this.ended||this.dead)return;
    if(this.wolfSafe()){
      if(!(now-this.wolfSafeAt<140)){this.wolfSafeAt=now;this.fxSpark(this.hero.x+this.face*34,this.hero.body.center.y,.8,0xbfd6ff,.5)}
      return;
    }
    if(this.quest&&!(this.quest.vulnerable??this.quest.fighting))return;
    if(this.bossFight&&this.bossFight.phase!=="break")return; /* 答題與演出期間零傷害 */
    if(this.dash?.hold==="guard"&&this.holdActive(now)){
      /* 按住格擋期間擋下所有傷害，沒有時間限制。 */
      if(this.dash.guardAt===undefined||now-this.dash.guardAt>140){
        playSfx("hit",{light:true,guard:true});
        this.fxSpark(this.hero.x+this.face*30,this.hero.body.center.y-8,.85,0xffd76a,.5);
        if(this.arm.fx==="counter")this.empowerUp("counter");
        Talents.blocked(this);
      }
      this.dash.guardAt=now;
      return;
    }
    if(now<this.invulnUntil){
      if(this.arm.fx==="phantom"&&this.dash&&!this.dash.hold)this.empowerUp("phantom"); /* 爆衝閃過攻擊 */
      return;
    }
    if(this.gear.dodge&&Math.random()<this.gear.dodge){
      this.invulnUntil=now+700;this.gearText("呱！","#ffe27a",160);this.fxDust(this.hero.x,this.hero.body.bottom+2,1.2,.7);playSfx("dash");return}
    if(this.gear.thorn){this.thornBack();if(this.ended||this.quest?.phase==="won"||this.bossFight?.locked)return} /* 反傷剛好打贏或破盾：算玩家贏，這一下不再扣血 */
    dmg=Math.max(1,Math.round(dmg*this.gear.taken*Talents.ward(this)*(this.arm.fx==="meteor"&&this.dash?.hold==="charge"?.7:1)));
    if(this.cast&&this.form==="人"&&this.hp>dmg){ /* v60 施放大絕中挨打照樣扣血，但招式不中斷、人不被打退 */
      this.invulnUntil=now+900;this.hp-=dmg;playSfx("hurt");
      this.fxSpark(this.hero.x,this.hero.body.center.y,.9);
      this.floatText(this.hero.x,this.hero.y-100,"-"+dmg,"#ff8a8a",26);
      this.hurtFlash(this.heroVisual,130,()=>{if(!this.dead&&this.form==="人")this.heroVisual.clearTint()});
      this.drawHud();
      return;
    }
    this.clearClassActions();
    this.invulnUntil = now + 900;
    if(this.form==="霧")dmg=Math.max(1,Math.round(dmg*relicStats("mist").takenMul)); /* 霧減傷依階，非無敵 */
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearAttacks();this.jumpPhase=null;
    this.jumpBufferUntil=0; /* 受擊後不自動補跳先前排隊的跳躍 */
    this.hp -= dmg; playSfx("hurt");
    /* 助跑中的狼衝挨打就中斷；彈回途中或在斷橋上方則繼續（急速無敵，走不到這裡） */
    const af=this.autoForm;
    if(af?.form==="狼"&&!af.bounce&&!this.overBridgeGap(this.hero.x))this.revertForm("hurt");
    this.fxRing(this.hero.x,this.hero.y-10,0xe5484d,1.1);
    this.fxSpark(this.hero.x,this.hero.y-18,1.05);
    this.fxBurst(this.hero.x,this.hero.y-14,{n:12,speed:[80,300],grav:420,
      colors:[0xe5484d,0xff9db0,0xfff4d6]});
    this.fxHitstop(55);this.fxShake(150,.006);
    this.floatText(this.hero.x, this.hero.y - 100, "-" + dmg, "#ff8a8a", 26); /* v15 跳字上移24 */
    this.hero.setVelocityX((this.hero.x < fromX ? -1 : 1) * 230);
    this.hero.setVelocityY(-240);
    if(this.form==="人"){
      this.atkPoseUntil=0;
      this.resetHeroLean();
      if(!this.playHeroAnim("hurt",1.15))this.restoreHeroIdle();
      this.hurtUntil=now+360;this.lockUntil=now+360;
      const token=(this.atkPoseToken=(this.atkPoseToken||0)+1);
      this.time.delayedCall(360,()=>{if(token===this.atkPoseToken)this.restoreHeroIdle()});
    }
    /* 受擊已取消攻擊姿勢還原排程 */
    const v=this.heroVisual;
    this.hurtFlash(v,130,()=>{
      if(this.dead)return;
      if(this.form==="蝙蝠")v.setTint(0xe2d4ff);
      else v.clearTint();
    });
    this.tweens.add({ targets:v, alpha:.35, duration:90, yoyo:true, repeat:4,
      onComplete:()=>v.active&&v.setAlpha(this.form==="霧"?.8:1) });
    this.drawHud();
    if (this.hp <= 0) this.die();
  },
  die() {
    if(this.quest?.phase==="won"){this.hp=Math.max(1,this.hp);return} /* 已經打贏就不會再倒下 */
    if(Talents.endure(this)||this.phoenix())return;
    if(typeof Carry!=="undefined")Carry.cancel(); /* 倒下：手上的東西回到原位 */
    HeroDown.clear(this);
    resetBattleInput();resetSceneKeys();this.clearAttacks();this.clearElites();this.clearMoreFoes?.();
    if(this.form!=="人")this.revertForm("death"); /* v23 死亡回人形 */
    this.dead = true; this.hp = 0; this.drawHud();
    this.wolfEcho?.spr.forEach(g=>g.setVisible(false));this.wolfEcho=null; /* 倒下後畫面不再更新，狼影不能定格 */
    this.updateDoorPrompt();$("skipPractice").hidden=true;
    this.fxSmoke(this.hero.x,this.hero.y+6,1.3);this.fxDissolve(this.hero.x,this.hero.y-10,false);
    this.fxShake(260,.008);
    playCue("hero-down");
    playSfx(SfxWorld.fallKey(),{rate:HERO_FALL.voice[this.cfg.jobKey]||1});
    const spot=this.mode!=="battle"&&typeof SaveLamp!=="undefined"?SaveLamp.spot():null; /* v94 有存檔點就回存檔點 */
    this.quest?.onDown();if(this.quest||this.bossFight||this.mode==="battle")musicSting("lose");
    if(!this.quest)setMsg(spot?"倒下了…回到存檔點。":this.bossFight?"倒下了…原地復活，已完成的進度保留。":"倒下了…讀檔重打，答錯不扣分，戰鬥也不扣分。",!!this.bossFight||!!spot);
    this.bossFight?.onHeroDown();
    this.hero.setVelocityX(0);
    this.heroVisual.clearTint().setTint(0xb8a88f); /* v15 倒下暖灰保留細節 */
    this.resetHeroLean();
    /* v94 有倒地圖：往後仰、著地換躺平；沒載到就照舊整張轉倒 */
    const lie=HeroDown.ready(this);
    HeroFall.start(this);
    if(lie)HeroDown.start(this);
    else{
      HeroDown.warm(this);
      this.tweens.add({targets:this,heroLean:Phaser.Math.DegToRad(this.face*82),duration:650});
      if(!this.bossFight&&!this.quest)this.tweens.add({targets:this.hero,y:GROUND_Y-26,duration:650});
    }
    const rise=()=>LoopGuard.must(() => {
      this.riseNow=null;Talents.refill();
      if(spot)SaveLamp.respawn(this,spot);
      else if(this.mode==="battle")this.finish("倒下讀檔重打");
      else if(this.bossFight){this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        this.hero.setVelocity(0,0);this.syncHeroBody();this.invulnUntil=this.time.now+2000;this.drawHud();
        this.fxPillar(this.hero.x,.9);playCue("hero-revive");this.bossFight.onHeroRevive();}
      else if(this.quest){this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        if(typeof Castle!=="undefined")Castle.resetPhoenix(this.quest.zoneId||this.quest.id);
        this.hero.setVelocity(0,0);this.syncHeroBody();this.drawHud();playCue("hero-revive");this.quest.lost();}
      else{this.dead=false;this.hp=this.maxhp;this.heroVisual.clearTint();this.resetHeroLean();this.restoreHeroIdle();
        this.hero.setPosition(120,GROUND_Y-60);this.hero.setVelocity(0,0);this.syncHeroBody();this.suppressLandUntil=this.time.now+500;this.drawHud();
        this.fxPillar(this.hero.x,.9);playCue("hero-revive");this.tutMsg();
        setMsg("在城門口讀檔重生，不扣分，繼續探索。",true);}
    });
    this.riseNow=rise; /* 倒下太久沒起來時的保險（loop-guard.js） */
    const up=lie?()=>HeroDown.whenLying(this,rise):rise; /* 半空倒下先落地躺好才起來 */
    if(this.mode==="battle"||typeof SaveLamp==="undefined")this.time.delayedCall(1600,up);
    else SaveLamp.fall(this,!!spot,up);
  },
  /* 所有信件（獎勵戰與 Boss 戰）都由這裡銷毀：旋轉用的循環 Tween 要一起收掉。 */
  destroyLetter(letter){this.tweens.killTweensOf(letter);letter.destroy()},
  /* v62 信使的飛彈：咒卷（裹紫焰的羊皮卷）與赤焰（貼地滑行的火）。缺圖時用手繪版。圖一律朝左。 */
  makeBolt(x,y,urgent,face){
    const key=urgent?"fx-boss-flame":"fx-boss-scroll";
    if(!this.textures.exists(key))boltFallback(this,key,urgent);
    const bolt=this.add.image(x,y,key).setDepth(11).setFlipX(face>0);
    const h=urgent?52:46,ox=urgent?.27:.3; /* 錨點在卷軸／火頭上，尾焰拖在後面不算判定 */
    bolt.setDisplaySize(h*bolt.width/bolt.height,h).setOrigin(face>0?1-ox:ox,urgent?.62:.5);
    return bolt;
  },
  /* 碰撞框以畫面像素指定，中心對準飛彈座標（與圖的大小、裁切無關）。 */
  boltBody(bolt,w,h){
    const kx=bolt.scaleX,ky=bolt.scaleY;
    bolt.body.setSize(w/kx,h/ky,false).setOffset(bolt.displayOriginX-w/kx/2,bolt.displayOriginY-h/ky/2);
  },
  bossThrow() {
    if (this.mode!=="battle" || this.ended || this.dead || !this.boss || this.boss.getData("dead")) return;
    if (Math.abs(this.boss.x - this.hero.x) > 560) return;
    this.boss.play("boss-attack", true);
    const side=this.hero.x>this.boss.x?1:-1;
    this.fxBurst(this.boss.x+side*36,this.boss.y,{n:10,dir:side>0?0:Math.PI,spread:2.4,
      speed:[30,120],grav:-60,colors:[0xe5484d,0xf3d27a,0xc9a0ff],ttl:[300,560],shrink:.6});
    this.fxRing(this.boss.x+side*36,this.boss.y,0x7a1f3d,.8);
    this.time.delayedCall(360, () => {
      if (this.ended || this.dead || !this.boss?.body.enable) return;
      this.boss.play("boss-idle", true);
      const face=this.hero.x>this.boss.x?1:-1,letter=this.makeBolt(this.boss.x+face*40,this.boss.y,false,face);
      this.physics.add.existing(letter);
      this.letters.add(letter); /* 群組 add 會把速度、重力設回預設，一定要先入群組再設定 */
      letter.body.setAllowGravity(false);
      this.boltBody(letter,30,24);
      const ang = Math.atan2(this.hero.y - letter.y, this.hero.x - letter.x);
      letter.body.setVelocity(Math.cos(ang) * 270, Math.sin(ang) * 270);
      const right=Math.cos(ang)>0; /* 貼得很近時方向可能相反，圖跟著實際飛的方向 */
      if(right!==face>0)letter.setFlipX(right).setOrigin(1-letter.originX,.5),this.boltBody(letter,30,24);
      letter.setRotation(right?ang:ang-Math.PI);
      this.time.delayedCall(2600, () => letter.active && this.destroyLetter(letter));
    });
  },
});
