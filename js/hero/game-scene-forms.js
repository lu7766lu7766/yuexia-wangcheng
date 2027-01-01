/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：變身：切換、蝠飛、狼衝與回彈、變回人形。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  /* v23 變身：同鍵開關、他鍵直接切換、無到期只耗魔；遺物未解鎖/冷卻/缺魔擋下並提示 */
  transform(f) {
    if (this.handsOff) return;
    if (this.ended || this.dead || (this.dash&&!this.dash.hold) || this.cast || !this.hero) return;
    const now = this.time.now;
    if(this.autoForm&&this.form===f)return; /* v25 衝刺中的狼連點忽略；他形態可連招接續 */
    const chained=!!(this.autoForm&&this.form!==f);
    if (this.form === f) {
      if(now-this.lastTransformAt<(this.flying?200:450))return; /* 防 pointerdown+click/鍵盤重複誤觸 */
      if(this.flying||S.transformMode==="manual")this.revertForm("toggle");
      return; }
    const key=FORM_RELIC[f]; if(!key)return;
    if(!relicUnlocked(key)){
      setMsg("還沒拿到「"+RELICS[key].name+"」。"+ABILITY_SEARCH,true);return}
    if (this.quest?.data?.noForm && !this.quest.done(this.quest.data.solve)) return this.quest.say0?.("這裡變身會把石頭撞亂，用走的就好。");
    if(!this.formAnims[key]){
      const token=this.transformArtToken={};
      setMsg("正在準備"+RELICS[key].name+"…");
      this.loadFormArt(key).then(ok=>{
        if(ok&&this.transformArtToken===token&&battleScene===this&&canResumeExplore())this.transform(f);
      });
      return
    }
    this.transformArtToken=null;
    const cdUntil=(this.transformCdUntilByForm||{})[f]||0;
    if(now<cdUntil){
      setMsg(f+"冷卻中，還要 "+Math.ceil((cdUntil-now)/1000)+" 秒（其他形態可連招）。");
      updateSkillUI();return}
    if(S.transformMode==="manual"&&now-this.lastTransformAt<180)return; /* 防連點誤觸；連招不受限 */
    const st=relicStats(key);
    if(this.mana<st.entry){
      setMsg("魔力不足：變身"+f+"需要 "+st.entry+" 魔力（目前 "+Math.floor(this.mana)+"）。");
      updateSkillUI();return}
    if(chained){const prev=this.autoForm.form;this.transformCdUntilByForm[prev]=now+(AUTO_FORM_CD[prev]||1200);this.autoForm=null}
    this.mana-=st.entry;this.lastTransformAt=now;playSfx("transform",{form:f});
    this.fxSmoke(this.hero.x,this.hero.body.center.y,f==="狼"?.9:1.2);
    /* v27 狼衝刺起點：銀藍+淡金、無白光、alpha收斂 */
    this.fxBurst(this.hero.x,this.hero.body.center.y,f==="狼"
      ?{n:14,speed:[40,190],grav:90,ttl:[280,560],alpha:.55,scale:.85,colors:[0xaeb8dd,0xd8e6ff,0xf3d27a]}
      :{n:16,speed:[50,230],grav:120,ttl:[340,720]});
    this.fxGhost(f==="狼"?.32:.5);
    this.atkPoseToken=(this.atkPoseToken||0)+1;
    this.atkPoseUntil=0;this.hurtUntil=0;this.landSquashUntil=0;
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearClassActions();this.clearAttacks();this.jumpPhase=null;
    this.form=f;this.formUntil=0;this.flyLowTold=this.flyCapTold=false;
    const auto=f==="狼"&&S.transformMode!=="manual"; /* 蝠與霧一律是開關式 */
    this.autoForm=auto?{form:f,start:now,until:now+AUTO_FORM_MS[f],face:this.face,startX:this.hero.x,startY:this.hero.y,hold:true}:null;
    this.applyFormVisual(f);
    /* 狼的身體比人寬：貼著柵欄變身會卡進柵欄，先退回自己那一側，才不會被推到對面 */
    if(f==="狼"){
      const x=this.fenceClamp(this.hero.x,this.hero.x,this.hero.y);
      if(x!==this.hero.x){this.hero.setPosition(x,this.hero.y);this.syncHeroBody()}
    }
    else if(f==="蝙蝠")this.leaveFence(); /* 在柵欄裡由霧變蝠：先移到柵欄外 */
    if(this.autoForm){this.autoForm.startX=this.hero.x;this.autoForm.startY=this.hero.y} /* v27 衝刺起點以貼地後位置為準 */
    if(f==="狼")this.hero.setVelocityX(this.face*Math.max(Math.abs(this.hero.body.velocity.x),
      this.cfg.stats.speed*80*st.speedMul*.85)); /* 狼高速衝起步 */
    else this.hero.setVelocityY(this.hero.body.bottom<=GROUND_Y-st.cap-(this.rise||0)+2?0:f==="蝙蝠"?-430:-310); /* 變身先離地一點，再由玩家控制 */
    const right=isDesktop()?"按住 "+KeyInput.first("right"):"推搖桿往右";
    if(f==="狼")setMsg((auto?"一鍵變身：狼（":"手動變身：狼（")+RELICS[key].name+" Lv"+relicLevel(key)+"）"+
      (auto?"按住越衝越快，出現狼影就無敵。":"高速衝撞，魔力回復中；同鍵再按變回人形。"),true);
    else if(f==="蝙蝠"&&this.hero.x>=DEMO.x&&this.hero.x<DEMO.bridgeGap[1])setMsg("蝠："+right+"飛過斷橋，到對岸再點一次變回人形。",true);
    else setMsg(f+(f==="蝙蝠"?"：上下左右飛":"：上下左右飄，可穿過鐵柵欄")+"，再點一次變回人形。",true);
    updateSkillUI();this.drawHud();
  },
  /* 不是霧的形態不能留在柵欄裡：推到最近一側 */
  leaveFence(){
    const fx=DEMO.fenceX;
    if(this.openField||Math.abs(this.hero.x-fx)>=44||this.hero.body.bottom<=GROUND_Y-DEMO.fenceH)return;
    this.hero.setPosition(fx+(this.hero.x<fx?-1:1)*46,this.hero.y);this.syncHeroBody();
  },
  /* v61 蝠與霧：上下左右直接控速，放開就停在空中輕輕浮動；不低於地面，斷橋上方也不會沉下去。 */
  flyStep(time,dt,stats){
    const b=this.hero.body,rooted=!!this.quest?.rooted,stick=rooted?0:BattleInput.axisY,mag=Math.abs(stick); /* 講話、演出時停在原地 */
    b.setAllowGravity(false);b.setGravityY(0);
    const up=KeyInput.isDown("jump")||BattleInput.jump||(KeyInput.down.has("ArrowUp")&&KeyInput.actionsFor("ArrowUp").includes("door"));
    const keys=rooted?0:(KeyInput.isDown("down")?1:0)-(up?1:0);
    /* 搖桿幾乎橫推時不帶上下，免得平飛一直飄高飄低 */
    const y=keys||(mag>.22&&mag>.3*Math.abs(BattleInput.axisX)?Math.sign(stick)*Math.min(1,(mag-.1)/.6):0);
    const top=GROUND_Y-stats.cap-(this.rise||0),vy=b.velocity.y,acc=1900*dt/1000;
    const target=y?y*stats.riseSpeed:Math.sin(time/260)*14;
    let v=vy+Phaser.Math.Clamp(target-vy,-acc,acc);
    if(b.bottom<=top+2&&y<0&&this.form==="霧"&&this.hero.x>DEMO.fenceX&&!this.flyCapTold){this.flyCapTold=true;setMsg("霧飄不到高台，要用蝠飛上去。",true)}
    if(b.bottom<top)v=Math.max(v,Math.min(160,(top-b.bottom)*6)); /* 超過上限就緩緩降回來 */
    else if(v<0)v=Math.max(v,(top-b.bottom)*1000/dt);
    const hole=!!this.quest?.passage?.holes.some(h=>h.lid&&!h.lid.body?.enable&&this.hero.x>h.x0&&this.hero.x<h.x1&&h.y>=GROUND_Y-1);
    if(b.bottom>=GROUND_Y&&!hole){
      if(b.bottom>GROUND_Y){this.hero.y-=b.bottom-GROUND_Y;this.syncHeroBody()}
      v=Math.min(v,0);
    }else if(v>0&&!(hole&&y>0))v=Math.min(v,(GROUND_Y-b.bottom)*1000/dt);
    this.flySink=hole&&y>0; /* 開著的地板缺口上按著下：蝠與霧掉得下去（stepHeroMotion 的地板夾限一起放行） */
    this.hero.setVelocityY(v);
    this.batRising=this.form==="蝙蝠"&&y<0;
    if(this.form==="霧"&&b.bottom<GROUND_Y-8&&!b.blocked.down)this.airJumped=true; /* 飄過霧就要落地才能再二段跳（中途換成狼也一樣），否則不用蝠也上得了高台 */
    if(this.mana<FLY_LOW_MANA&&!this.flyLowTold){this.flyLowTold=true;setMsg("魔力快用完了，用完會變回人形掉下去。",true)}
  },
  /* 狼在柵欄高度內：從哪一側來就停在哪一側（fromX＝這一步之前的位置） */
  fenceClamp(fromX,x,bottom){
    const fence=this.fenceZone.body;
    if(this.openField)return this.quest?.clampX?.(fromX,x)??x;
    if(bottom<=fence.top)return x;
    const side=fromX<fence.center.x?-1:1,edge=fence.center.x+side*(fence.halfWidth+FORM_BODY["狼"].w/2);
    return side<0?Math.min(x,edge):Math.max(x,edge);
  },
  wolfHeld(){return KeyInput.isDown("wolf")||BattleInput.wolf},
  overBridgeGap(x){return !this.openField&&x>DEMO.bridgeGap[0]-8&&x<DEMO.bridgeGap[1]+8},
  /* 一鍵狼衝：點一下是 0.45 秒、約 280px 的短衝，不耗魔。按住則越衝越快，0.92 秒後到 10 倍，0.45 秒後開始耗魔。
     助跑滿 560px 進入急速（af.rush）：無敵、撞得開怪，直到煞車停下；在那之前碰到怪會受傷、狼衝中斷（wolfStumble）。
     反推先煞車再掉頭；放開或魔力用完會煞車滑一小段；人在斷橋上方時先衝到對岸才結束，不會半路掉下去。
     高速撞到柵欄、場地盡頭或 Boss 會彈回來，仍按著就重新起跑；低速碰到就直接停下。 */
  stepWolfDash(af,time,base,delta=16){
    /* 暫停、切分頁或長卡頓回來時，中間那段時間不算進衝刺，只走正常的一幀，否則會瞬移 */
    const wait=time-(af.last??af.start),lost=wait>Math.max(250,delta*1.5)?wait-delta:0;
    if(lost){
      af.start+=lost;af.until+=lost;af.last=(af.last??af.start-lost)+lost;
      if(af.tap)af.tap.at+=lost;
      if(af.bounce)af.bounce.at+=lost;
    }
    const R=WOLF_RUN,last=af.last??af.start,dt=Math.max(0,time-last)/1000,over=time>=af.until;
    af.last=time;af.top=base*R.top;af.v??=base;af.run??=0;af.ran??=0;af.gone??=0;
    if(af.hold&&!this.wolfHeld())af.hold=false;
    if(af.bounce)return this.stepWolfBounce(af,time);
    const axis=this.moveAxis(),running=af.hold&&this.mana>0,back=Math.abs(axis)>.3&&Math.sign(axis)!==af.face;
    const glide=()=>{const k=Math.exp(-dt/R.skid),d=af.v*R.skid*(1-k);af.v*=k;return d};
    const gap=over&&this.overBridgeGap(this.hero.x),v0=af.v;
    let step;
    if(running&&back&&af.v>base*1.5){step=glide();af.run=af.ran=0}
    else if(running&&this.wolfRampReadyAt&&time<this.wolfRampReadyAt){
      step=base*dt;af.run=0;af.ran=0;af.v=base; /* v84 換房後狼降回一般跑速，0.3 秒後才重新累積 */
    }
    else if(running){
      if(!af.rush)af.ranRush=false; /* 重新起跑 */
      if(back){af.face=Math.sign(axis);af.run=af.ran=0}
      const dist=t=>base*(t+(R.top-1)*(t<R.ramp?t**3/(3*R.ramp**2):t-R.ramp*2/3));
      step=dist(af.run+dt)-dist(af.run);
      af.run+=dt;af.ran+=step;af.v=base*(1+(R.top-1)*Math.min(1,af.run/R.ramp)**2);
    }else if(last<af.until&&(af.tap||af.gone<R.tap)){
      af.tap??={at:last,gone:af.gone};
      const q=Phaser.Math.Clamp((time-af.tap.at)/(af.until-af.tap.at),0,1);
      step=af.tap.gone+(R.tap-af.tap.gone)*(1-(1-q)**2)-af.gone;af.v=0;
    }else{
      af.run=af.ran=0;step=glide();
    }
    if(gap&&!running){step=Math.max(step,base*dt);af.v=Math.max(af.v,base)}
    af.gone+=step;
    const from=this.hero.x,want=from+af.face*step;
    let y=this.hero.y;
    const fence=this.fenceZone.body,fenced=this.fenceClamp(from,want,y);
    let x=Phaser.Math.Clamp(fenced,this.worldL+36,this.worldW-36);
    const boss=(af.rush||af.ran>=R.rush||Math.max(v0,af.v)>=base*R.bounce)&&this.wolfBossStop(from,x,y);
    if(boss)x=boss;
    /* 用擋住後實際跑到的距離判定，低幀才不會在牆前多算；急速一直保持到煞車停下 */
    if(af.ran-(step-Math.abs(x-from))>=R.rush){if(!af.rush)this.wolfRushFx(af);af.rush=af.ranRush=true}
    else if(running&&af.v<=base*1.5)af.rush=false;
    if(x!==want&&step>0)af.v=v0+(af.v-v0)*Phaser.Math.Clamp(Math.abs(x-from)/step,0,1); /* 碰到那一刻的速度，低幀也不高估 */
    const fast=af.v>=base*R.bounce||running&&af.rush;
    if(over){ /* 起步維持高度；之後離開平台就會落下，斷橋上方照樣踏得過去 */
      let floor=GROUND_Y;
      for(const p of this.ledges)if(y<=p.top+2&&x>=p.x1-20&&x<=p.x2+20)floor=Math.min(floor,p.top);
      if(!this.openField&&y<=fence.top+2&&Math.abs(x-fence.center.x)<fence.halfWidth+FORM_BODY["狼"].w/2)floor=Math.min(floor,fence.top);
      if(y<floor){af.vy=Math.min(900,(af.vy||0)+1720*dt);y=Math.min(floor,y+af.vy*dt)}
      if(y>=floor)af.vy=0;
    }
    this.hero.setPosition(x,y);
    af.atExit=false;
    if(over&&running&&!this.fxReduced&&time-(af.fxAt||0)>75){
      af.fxAt=time;
      if(y>=GROUND_Y-2)this.fxDust(x-af.face*30,y+3,1.05,.5);
    }
    if(x!==want){
      if(fenced!==want&&(over||af.hold)&&!af.told){af.told=true;setMsg("鐵柵欄擋住了狼：用霧穿過去，或用蝠飛越。")}
      if(boss&&!af.rush&&this.wolfHurt(this.boss.x))return false;
      if(!boss&&fenced===want&&this.quest?.dashExit?.(af.face)){af.atExit=true;return false} /* 開著的出口：不反彈、不降速，這一格就換房 */
      if(fast){this.startWolfBounce(af,time);return false}
      af.run=af.ran=0;af.v=base; /* 頂著牆不會累積速度 */
      return over;
    }
    if(!over||running||af.v>base*1.2||this.overBridgeGap(x))return false;
    if(af.hold)setMsg("魔力用完，狼衝結束。人形每秒回復 8 魔力。");
    return true;
  },
  /* 還沒到急速就碰到怪：受傷、狼衝中斷。只看前方，背後的怪不算；斷橋上方不中斷，免得半路掉下去。 */
  wolfStumble(af,fromX){
    if(af.rush||af.bounce||af.done&&af.ranRush||this.time.now<this.invulnUntil||this.overBridgeGap(this.hero.x))return false;
    const h=this.hero,dir=af.face,b=h.body;let near=null,stop=Infinity;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.isBossLetter||m.getData("dead")||m.getData("practice"))continue;
      if(b.top>=m.body.bottom||b.bottom<=m.body.top||(m.x-fromX)*dir<=0)continue;
      const gap=(m.x-fromX)*dir-(b.halfWidth+m.body.halfWidth);
      if((h.x-fromX)*dir>=gap&&gap<stop){stop=gap;near=m}
    }
    if(!near)return false;
    const x=h.x;
    h.setPosition(fromX+dir*Math.max(0,stop),h.y);this.syncHeroBody();
    if(this.wolfHurt(near.x))return true;
    h.setPosition(x,h.y);this.syncHeroBody();return false;
  },
  wolfHurt(fromX){
    const hp=this.hp;this.hurtHero(this.foeDmg(8),fromX);
    if(this.hp===hp)return false;
    if(!this.dead)setMsg("還沒衝到急速就撞到怪，會受傷、狼衝也會中斷。先拉開距離助跑，出現狼影就無敵！");
    return true;
  },
  wolfRushFx(af){ /* 到急速的那一刻：音爆圈＋塵土，提示「現在無敵、撞得開怪」 */
    const x=this.hero.x-af.face*20,y=this.hero.y;
    playSfx("boom");
    if(this.fxReduced)return;
    this.fxRing(x,y-30,0xbfd6ff,1.5);this.fxDust(x-af.face*30,y+3,1.5,.7);
  },
  /* 高速衝向 Boss：這一步會碰到就停在牠身前（0＝沒碰到）。小怪會被撞開，不擋路。 */
  wolfBossStop(from,to,bottom){
    const b=this.boss;
    if(!b?.body?.enable||b.getData("dead")||Math.abs(b.body.center.y-(bottom-FORM_BODY["狼"].h/2))>=110)return 0;
    const dir=Math.sign(to-from),edge=b.x-dir*70;
    return dir&&(edge-from)*dir>0&&(to-edge)*dir>=0?edge:0;
  },
  startWolfBounce(af,time){
    const R=WOLF_RUN,x=this.hero.x,y=this.hero.y,power=Phaser.Math.Clamp(af.v/af.top,0,1);
    let to=Phaser.Math.Clamp(x-af.face*R.bounceDist*(.6+.4*power),this.worldL+36,this.worldW-36);
    if(this.overBridgeGap(to))to=x>DEMO.bridgeGap[1]?DEMO.bridgeGap[1]+30:DEMO.bridgeGap[0]-30; /* 不彈進斷橋 */
    af.bounce={at:time,x,y,to,power,safe:!!af.rush};af.run=af.ran=0;af.v=0;af.vy=0;
    const hitX=x+af.face*34,hitY=y-46;
    this.fxSpark(hitX,hitY,.7+power*.3,0xdfe8ff,.6);
    this.fxRing(hitX,hitY,0xaeb8dd,1+power*.7);
    this.fxBurst(hitX,hitY,{n:12+Math.round(power*10),dir:af.face>0?Math.PI:0,spread:1.7,speed:[120,420],grav:520,colors:[0xaeb8dd,0xf3d27a,0xdfe8ff]});
    this.fxDust(x,y+3,1.4,.7);
    if(this.fenceArt?.active&&Math.abs(hitX-DEMO.fenceX)<40&&!this.fxReduced&&!this.fenceShake?.isPlaying()) /* 柵欄被撞得晃一下 */
      this.fenceShake=this.tweens.add({targets:this.fenceArt,x:DEMO.fenceX-26+af.face*5,duration:45,yoyo:true,repeat:2});
    this.fxHitstop(60);this.fxShake(200,.005+power*.007);
    playSfx("hit",{crit:true,crash:true});
  },
  stepWolfBounce(af,time){
    af.rush=false;
    const b=af.bounce,q=Phaser.Math.Clamp((time-b.at)/WOLF_RUN.bounceMs,0,1);
    this.hero.setPosition(b.x+(b.to-b.x)*(1-(1-q)**2),b.y-WOLF_RUN.bounceHop*(.6+.4*b.power)*Math.sin(q*Math.PI));
    this.heroLean=-af.face*.42*Math.sin(q*Math.PI); /* 仰頭往後彈 */
    if(q<1)return false;
    af.bounce=null;this.heroLean=0;
    if(this.hero.y>=GROUND_Y-2)this.fxDust(this.hero.x,this.hero.y+3,1,.5);
    return !(af.hold&&this.mana>0);
  },
  /* 急速時鏡頭跟緊（0→1），狼才不會衝出畫面；停下後慢慢放回平常的跟隨 */
  wolfCamera(dt){
    const af=this.autoForm,want=af?.form==="狼"&&af.top?Phaser.Math.Clamp((af.v/af.top-.1)/.5,0,1):0,k=this.wolfCam||0;
    this.wolfCam=want||k>.01?k+(want-k)*(1-Math.exp(-dt/(want>k?60:220))):0;
    return this.wolfCam;
  },
  /* v23 變回人形：煙霧粒子；魔力耗盡冷卻3秒、手動切回0.8秒、死亡/老師收回不冷卻 */
  revertForm(reason) {
    if(this.form==="人"||!this.hero)return;
    const now=this.time.now;
    const autoDone=reason==="auto"?this.autoForm:null;const prevForm=this.form;const formFeet=this.hero.y;
    this.autoForm=null;
    this.fxSmoke(this.hero.x,this.hero.body.center.y,1.05);
    this.fxBurst(this.hero.x,this.hero.body.center.y,{n:14,speed:[45,200],grav:110,ttl:[320,680]});
    this.fxGhost(.45);playSfx("transform",{revert:true,form:prevForm});
    this.form="人";this.formUntil=0;this.batRising=false;
    this.comboStage=-1;this.comboQueued=false;this.atkBufferUntil=0;this.clearAttacks();this.jumpPhase=null;
    this.applyFormVisual("人");
    this.leaveFence(); /* 霧在柵欄內變回：推到最近一側，不卡牆 */
    this.jumpBufferUntil=0; /* 飛行中按住的「上」不能變成一次跳躍 */
    const cdForm=autoDone?autoDone.form:prevForm;
    if(cdForm&&cdForm!=="人")this.transformCdUntilByForm[cdForm]=now+(reason==="auto"?(AUTO_FORM_CD[cdForm]||1200):reason==="mana"?3000:reason==="death"||reason==="teacher"?0:800);
    this.transformCdUntil=this.transformCdUntilByForm[cdForm]||0;
    if(autoDone&&autoDone.form==="狼"){ /* v26 狼收尾：空中接 falling，地面貼地且殘影提前淡出 */
      const airborne=formFeet<GROUND_Y-8&&!this.hero.body.blocked.down&&!this.hero.body.touching.down;
      if(airborne){this.jumpPhase="air";this.jumpCut=true;
        this.hero.setVelocityY(Math.max(this.hero.body.velocity.y,190));
        this.setJumpFrame(4); /* falling 幀 */
        [0,40,80].forEach((d,i)=>this.time.delayedCall(d,()=>{if(this.hero&&!this.ended)
          this.fxGhost(.26-i*.07,160,{x:this.hero.x-autoDone.face*i*14,y:this.hero.y-i*7})}));}
      else{this.jumpPhase="land";this.landUntil=now+280; /* v27 著地幀 hold 至 idle 切換，靴底貼地 */this.hero.setVelocityY(0);this.setJumpFrame(5);
        [0,40,80].forEach((d,i)=>this.time.delayedCall(d,()=>{if(this.hero&&!this.ended){
          this.fxGhost(.28-i*.08,170)}}));
        this.fxDust(this.hero.x-autoDone.face*30,this.hero.y+3,1,.38);}}
    this.lastTransformAt=now;
    if(autoDone&&this.practicing)this.tutMsg();
    if(reason==="mana")setMsg("魔力耗盡，變回人形（變身冷卻 3 秒，人形回復 8/s）。");
    else if(reason==="toggle"){if(this.practicing)this.tutMsg();else setMsg("變回人形。",true)}
    /* v24 auto 結束不跳「變回人形」提示，避免誤觸感 */
    updateSkillUI();this.drawHud();
  },
  hurtFlash(obj,ms,restoreTint,magic){ /* v15 受擊暖金：multiply tint(藍通道70%)保留細節+暖金glow提亮，不用fill死白 */
    if(!obj||!obj.active)return;
    obj.setTint(magic?this.tone(1,0xcf9dff):0xffd9a3); /* 法術染紫晶光 */
    let glow=null;
    try{if(obj.postFX)glow=obj.postFX.addGlow(magic?this.tone(0,0xa85cff):0xffb84d,magic?2.4:.55,0,false,.12,10)}catch(e){}
    this.time.delayedCall(ms||120,()=>{ if(!obj.active)return;
      if(restoreTint)restoreTint();
      else if(!obj.getData||!obj.getData("dead"))obj.clearTint();
      try{if(glow&&obj.postFX)obj.postFX.remove(glow)}catch(e){} });
  },
});
