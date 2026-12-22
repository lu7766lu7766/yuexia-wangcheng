/* 《雲城協奏曲》v50 正式 Boss 戰（第一階段原型）。
   場地由 game.js 的 BattleScene（mode "boss"）建立；這裡管理戰鬥流程、戰場卡片答題與 DOM 橫幅。
   流程：破盾 → 安全答題（六步排序）→ 情境追問 → 完成階段（與黑板共用 completeBossStage）→ 重創演出。 */
/* stopLeft／stopRight 是衝撞停點與信使活動範圍（內縮到 740×360 的觸控鍵之外）；bandPad 讓紅光帶蓋到身體外緣。 */
const BOSS_ARENA={width:1170,heroX:230,bossX:880,bossY:340,stopLeft:250,stopRight:920,bandPad:60,answerX:960,
  platforms:[{x1:40,x2:232,top:348},{x1:938,x2:1130,top:348}]};
const BOSS_RULE={shield:50,hitCap:6,stunHitCap:10,shieldIcd:380,opening:800,minRun:160,
  letterWind:650,letterLock:250,letterSpeed:430,letterDamage:10,letterMana:6,
  /* 投信隔一發改成貼地飛的紅色急件：腳踩地面打不掉，跳起來（或站上浮台）就躲得掉，空中揮擊也能打破。 */
  lowWind:750,lowSpeed:315,lowHeight:18,lowCore:12,slamReach:170,
  chargeWind:750,chargeSpeed:950,chargeDamage:18,chargeHigh:72,stun:700,rest:900,
  pickGap:350,readLock:1500,armMs:700,aim:78,tolerance:54,
  stepX:[276,390,504,618,732,846],optionX:[353,581,809],resetX:467,submitX:695,
  cardY:GROUND_Y-80,cardH:64};

/* 站定左右掃場（含中途折返）能依序打到的位置順序；排序題的正解不可落在這些順序上。 */
function bossSweepOrders(n){
  const out=[];
  for(let k=0;k<n;k++)for(const d of [1,-1]){
    const seq=[];
    for(let i=k;i>=0&&i<n;i+=d)seq.push(i);
    for(let i=k-d;i>=0&&i<n;i-=d)seq.push(i);
    out.push(seq.join());
  }
  return out;
}
/* 從任一格起、固定方向繞一圈（含反向）的位置順序；「每輪換下一個起點繞場」走的就是這些。 */
function bossCycleOrders(n){
  const out=[];
  for(let k=0;k<n;k++)for(const d of [1,-1])out.push(Array.from({length:n},(_,i)=>((k+d*i)%n+n)%n).join());
  return out;
}
function bossShuffle(list){
  const a=list.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
/* 全排列（六步最多 720 種）。 */
function bossPermutations(n){
  if(n<=1)return [[...Array(n).keys()]];
  return bossPermutations(n-1).flatMap(p=>Array.from({length:n},(_,i)=>[...p.slice(0,i),n-1,...p.slice(i)]));
}
/* 這一輪是不是「看位置按」：單向或折返掃場，或重複前兩輪的同一套位置順序。picks 是這一輪依序按的 x。 */
function bossPositionHabit(picks,history){
  const slots=[...picks].sort((a,b)=>a-b);
  return bossSweepOrders(slots.length).includes(picks.map(x=>slots.indexOf(x)).join())||
    history.slice(-2).some(h=>h.filter(x=>picks.includes(x)).join()===picks.join());
}
/* 回傳值第 i 項＝（依正解順序）第 i 個待排步驟放在由左數來第幾個可用位置。
   avoid 依重要性排列：下一步正解不放在這些位置；接著排除「掃場或繞圈能一路打對」與和上次相同的排法。
   每個條件只在還有排法可選時套用。剩三張以下不排除掃場：全部排除後只剩一兩種排法，正解位置反而固定。 */
function bossStepLayout(n,{avoid=[],previous}={}){
  let pool=bossPermutations(n);
  const narrow=keep=>{const next=pool.filter(keep);if(next.length)pool=next};
  for(const i of avoid)narrow(p=>p[0]!==i);
  if(n>3){
    const swept=new Set([...bossSweepOrders(n),...bossCycleOrders(n)]);
    narrow(p=>!swept.has(p.join()));
  }
  narrow(p=>p.join()!==previous);
  return pool[Math.floor(Math.random()*pool.length)];
}
function bossCardLabel(text){
  if([...text].length<=4)return text;
  if(text.includes(" "))return text.replace(" ","\n");
  return [...text].slice(0,3).join("")+"\n"+[...text].slice(3).join("");
}

class BossFight{
  constructor(scene){
    this.s=scene;
    this.bank=window.LessonEngine.BOSS_BANK;
    this.phase="break";this.userPaused=false;
    this.shield=BOSS_RULE.shield;this.attack=null;this.nextAttack="letter";this.letterCount=0;this.kept=0;this.history=[];
    this.cards=[];this.picked=[];this.pending=null;this.lastPickAt=-Infinity;
    this.lastShieldHit=-Infinity;this.seen=new Set(); /* 破盾前兩招都要出過 */
    this.streak=0;this.hintLevel=0;this.feedback=null;this.question=null;
    this.lockUntil=0;this.after=null;this.shown=null;
    this.fx=scene.add.graphics().setDepth(8.5);
    this.shieldFx=scene.add.graphics().setDepth(9.5);
    this.warn=scene.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#fff2c4",
      stroke:"#7a0f1c",strokeThickness:5,padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(13).setVisible(false);
    this.boss=scene.boss;
    this.boss.setPosition(BOSS_ARENA.bossX,BOSS_ARENA.bossY);
    this.baseScale={x:this.boss.scaleX,y:this.boss.scaleY};
    this.home={x:BOSS_ARENA.bossX};
    scene.bossShadow.x=this.boss.x;
    this.buildArena();
    scene.events.once("shutdown",()=>BossUi.hide());
    /* 目標膠囊畫在主角頭上，卡片藏在身後時仍知道這一下打哪張。 */
    this.capsuleBg=scene.add.graphics().setDepth(12.5);
    this.capsule=scene.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#fff4d6",
      padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(12.6).setVisible(false);
    if(S.bossStages.includes(0)||S.boss<=0)this.enterBoard();
    else{this.attack={type:"rest",until:scene.time.now+BOSS_RULE.opening}}
    this.render();
  }
  get answering(){return this.phase==="answer"||this.phase==="followup"||this.phase==="wrong"}
  /* 破盾演出到答題結束：職技、魔法、變身一律不收 */
  get locked(){return this.phase==="shatter"||this.answering}
  letters(){return this.s.letters.getChildren().filter(l=>l.active)}

  /* ---------- 場地 ---------- */
  buildArena(){
    const s=this.s;
    s.bgFar.setTint(0x8d79d8);s.bgMid?.setTint(0xa996f0);s.bgFore?.setVisible(false);
    const arch=s.add.graphics().setDepth(3),x=585;
    arch.fillStyle(0x140f3a,.72);arch.fillRect(x-150,190,300,160);arch.fillTriangle(x-150,191,x,96,x+150,191);
    arch.lineStyle(5,0xc9a227,.85);
    arch.strokePoints([{x:x-150,y:350},{x:x-150,y:190},{x,y:96},{x:x+150,y:190},{x:x+150,y:350}]);
    arch.fillStyle(0xbfb0ff,.2);arch.fillCircle(x,158,34);
    const board=s.add.graphics().setDepth(4);
    board.fillStyle(0x5b3a1a,1);board.fillRoundedRect(x-126,214,252,100,10);
    board.fillStyle(0xf1e2bd,1);board.fillRoundedRect(x-118,222,236,84,6);
    s.add.text(x,244,"雲城公告板",{fontFamily:FLOAT_FONT,fontSize:"26px",fontStyle:"bold",color:"#3d2410",
      padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(5);
    this.lamps=["一","二","三"].map((n,i)=>{
      const g=s.add.graphics().setDepth(5);
      const t=s.add.text(x-64+i*64,280,n,{fontFamily:FLOAT_FONT,fontSize:"24px",fontStyle:"bold",color:"#f1e2bd",
        padding:{top:3,bottom:2}}).setOrigin(.5).setDepth(6);
      return {g,t,x:x-64+i*64};
    });
    this.lightBoard();
  }
  lightBoard(){
    this.lamps.forEach((l,i)=>{
      const on=S.bossStages.includes(i)||S.boss<=0;
      l.g.clear();
      if(on){l.g.fillStyle(0xffdf6b,.35);l.g.fillCircle(l.x,280,27)}
      l.g.fillStyle(on?0xe0a52a:0x6d6257,1);l.g.fillCircle(l.x,280,19);
      l.t.setColor(on?"#3d2410":"#f1e2bd");
    });
  }

  /* ---------- 破盾 ---------- */
  clearAttack(){
    this.attack={type:"rest",until:this.s.time.now+BOSS_RULE.rest};
    this.fx.clear();this.warn.setVisible(false);
    this.boss.setScale(this.baseScale.x,this.baseScale.y).setAngle(0);
  }
  clearLetters(){
    for(const l of [...this.s.letters.getChildren()])this.s.destroyLetter(l);
  }
  breakLetter(letter){
    const s=this.s;
    if(!letter.active)return;
    const body=s.hero.body;
    /* 急件要跳起來打：站在地上（或浮台上）揮到只彈開，不碎。 */
    if(letter.urgent&&(body.blocked.down||body.touching.down)){
      if(!letter.bounced){
        letter.bounced=true;s.fxSpark(letter.x,letter.y,.8,0xff8a8a);playSfx("hit",{light:true});
        s.floatText(Phaser.Math.Clamp(s.hero.x,140,BOSS_ARENA.width-140),s.hero.y-180,"急件要跳起來打！","#ffc4c4",22);
      }
      return;
    }
    s.fxSpark(letter.x,letter.y,1,0xffe3a3);
    s.fxBurst(letter.x,letter.y,{n:8,speed:[60,200],grav:300,colors:[0xf1e2bd,0xc9a227,0xe5484d],ttl:[200,420]});
    s.destroyLetter(letter);
    s.mana=Math.min(100,s.mana+BOSS_RULE.letterMana);
    s.floatText(s.hero.x,s.hero.y-150,"打碎信件 +"+BOSS_RULE.letterMana+" MP","#cbb6ff",20);
    playSfx("hit",{light:true});
  }
  /* 浮字：靠左時往下放，避開左上角的血條。 */
  textAt(dy){
    const b=this.boss,y=b.y-dy;
    return [Phaser.Math.Clamp(b.x,120,BOSS_ARENA.width-120),b.x<440?Math.max(y,300):y];
  }
  hitShield(dmg,face,crit,impact){
    const s=this.s,b=this.boss,now=s.time.now;
    if(this.phase!=="break"||!b.body.enable)return;
    if(now-this.lastShieldHit<BOSS_RULE.shieldIcd){ /* 間隔內的命中只給火花，不扣護盾 */
      s.fxSpark(b.x-face*34,b.y-20,.6,0x9fd8ff);return;
    }
    this.lastShieldHit=now;
    const cap=this.attack?.stage==="stun"?BOSS_RULE.stunHitCap:BOSS_RULE.hitCap;
    const floor=this.seen.size<2?1:0;
    const amount=Math.min(cap,dmg,this.shield-floor);
    this.shield-=amount;
    const melee=impact==="hammer"||impact==="wrench"||impact==="throw"||impact==="throwBack";
    if(melee){
      const c=s.meleeContact;
      s.fxMeleeHit(impact==="hammer"?"hammer":"wrench",c?c.x:b.x-face*30,c?c.y:b.body.center.y,face,s.meleeStage||0);
      s.meleeFeel(impact,s.meleeStage||0,this.shield<=0);
    }else if(impact!=="quake"){
      s.fxSpark(b.x-face*34,b.y-30,1.3);s.fxRing(b.x,b.y-8,0x9fd8ff,1.3);
      s.fxHitstop(FxUtil.hitstopMs(crit,this.shield<=0,true));s.fxShake(120,.003);
    }
    s.floatText(...this.textAt(120),amount>0?"護盾 -"+amount:"護盾撐住了！先看清招式",
      amount>0?"#9fe0ff":"#fff2c4",amount>0?28:22);
    s.hurtFlash(b,120);playSfx("hit",{crit});
    if(this.shield<=0)this.shatter();
    this.render();
  }
  shatter(){
    const s=this.s,b=this.boss;
    this.phase="shatter";this.clearAttack();this.clearLetters();this.shieldFx.clear();this.clearTips();
    b.body.enable=false;
    s.fxRing(b.x,b.y,0x9fd8ff,2.2);
    s.fxBurst(b.x,b.y,{n:30,speed:[120,420],grav:200,colors:[0x9fe0ff,0xffffff,0xc9a0ff],ttl:[300,700]});
    s.floatText(BOSS_ARENA.width/2,370,"護盾破裂！","#fff2c4",34);
    b.play("boss-hurt",true);
    s.time.delayedCall(700,()=>this.enterAnswer());
  }
  startAttack(){
    const s=this.s,b=this.boss,type=this.nextAttack;
    this.nextAttack=type==="letter"?"charge":"letter";
    let dir=Math.sign(s.hero.x-b.x)||-1;
    /* 主角那側已經沒有衝刺距離（信使停在端點）時改往另一側衝，招式仍看得見 */
    if(type==="charge"&&(this.wall(dir)-b.x)*dir<BOSS_RULE.minRun)dir=-dir;
    /* 投信一低一高輪流，第一封是貼地急件：站著不動一定會遇到。 */
    const low=type==="letter"&&this.letterCount++%2===0;
    this.attack={type,stage:"wind",start:s.time.now,dir,low,aim:{x:s.hero.x,y:s.hero.body.center.y-20}};
    b.play("boss-attack",true);
    playSfx("reveal");
  }
  wall(dir){return dir>0?BOSS_ARENA.stopRight:BOSS_ARENA.stopLeft}
  updateAttack(time,dt){
    const s=this.s,b=this.boss,a=this.attack,fx=this.fx;
    if(a.type==="rest"){
      fx.clear();
      const bob=Math.sin(time/450)*6,l=1-Math.exp(-dt/160);
      this.home.x=Phaser.Math.Clamp(this.home.x,BOSS_ARENA.stopLeft,BOSS_ARENA.stopRight);
      b.x+=(this.home.x-b.x)*l;b.y+=(BOSS_ARENA.bossY+bob-b.y)*l;
      b.setAngle(0);
      if(time>=a.until)this.startAttack();
      return;
    }
    const age=time-a.start;
    b.setFlipX(a.dir>0);
    if(a.type==="letter"){
      if(a.stage==="wind"){
        const wind=a.low?BOSS_RULE.lowWind:BOSS_RULE.letterWind,locked=age>=wind-BOSS_RULE.letterLock;
        if(!locked)a.aim={x:s.hero.x,y:s.hero.body.center.y-20};
        const from={x:b.x+a.dir*46,y:GROUND_Y-(a.low?BOSS_RULE.lowHeight:112)};
        const ang=a.low?(a.dir>0?0:Math.PI):Math.atan2(a.aim.y-from.y,a.aim.x-from.x);
        const reach=a.low?Math.abs((a.dir>0?BOSS_ARENA.width:0)-from.x):520;
        fx.clear();
        fx.lineStyle(locked?4:2,locked||a.low?0xff4d5e:0xf3d27a,locked?.9:.65);
        for(let d=0;d<reach;d+=34)fx.lineBetween(from.x+Math.cos(ang)*d,from.y+Math.sin(ang)*d,
          from.x+Math.cos(ang)*(d+20),from.y+Math.sin(ang)*(d+20));
        fx.fillStyle(a.low?0xb4232f:0xf1e2bd,1);fx.fillRect(from.x-18,from.y-13,36,26);
        fx.lineStyle(3,a.low?0xf3d27a:0x7a1f3d,1);fx.strokeRect(from.x-18,from.y-13,36,26);
        fx.lineBetween(from.x-18,from.y-13,from.x,from.y+2);fx.lineBetween(from.x,from.y+2,from.x+18,from.y-13);
        this.warn.setText(a.low?"貼地急件！跳起來":"投信！打碎它")
          .setPosition(Phaser.Math.Clamp(b.x,170,1000),b.y-148).setVisible(true);
        if(age>=wind){
          fx.clear();this.warn.setVisible(false);
          this.throwLetter(from,ang,a.low);this.seen.add("letter");
          a.stage="recover";a.start=time;
          b.play("boss-idle",true);
        }
      }else if(age>=500)this.clearAttack();
      return;
    }
    const low=GROUND_Y-100;
    if(a.stage==="wind"){
      const p=Math.min(1,age/250);
      b.y+=(low-b.y)*Math.min(1,dt/90);
      b.setScale(this.baseScale.x*(1+.08*p),this.baseScale.y*(1-.16*p));
      const end=this.wall(a.dir)+a.dir*BOSS_ARENA.bandPad,pulse=.3+.25*Math.abs(Math.sin(age/90));
      fx.clear();
      fx.fillStyle(0xff2d45,pulse);fx.fillRect(Math.min(b.x,end),GROUND_Y-BOSS_RULE.chargeHigh,Math.abs(end-b.x),BOSS_RULE.chargeHigh+6);
      fx.fillStyle(0xffd0d6,.9);
      for(let x=b.x+a.dir*90;a.dir>0?x<end-20:x>end+20;x+=a.dir*84)
        fx.fillTriangle(x-a.dir*12,GROUND_Y-52,x-a.dir*12,GROUND_Y-20,x+a.dir*14,GROUND_Y-36);
      this.warn.setText("衝撞！跳開或上平台").setPosition(Phaser.Math.Clamp(b.x,170,1000),b.y-138).setVisible(true);
      if(age>=BOSS_RULE.chargeWind){a.stage="dash";a.start=time;a.hit=false;this.seen.add("charge");
        this.warn.setVisible(false);fx.clear()}
    }else if(a.stage==="dash"){
      const wall=this.wall(a.dir);
      b.x+=a.dir*BOSS_RULE.chargeSpeed*dt/1000;b.y=low;
      if(time-(a.dustAt||0)>50){a.dustAt=time;s.fxDust(b.x-a.dir*50,GROUND_Y+2,1,.45)}
      /* 判定高度等於紅光帶：腳高過光帶（含輕點小跳）或站在浮台上就不會中。 */
      if(!a.hit&&Math.abs(s.hero.x-b.x)<64&&s.hero.body.bottom>GROUND_Y-BOSS_RULE.chargeHigh){a.hit=true;s.hurtHero(BOSS_RULE.chargeDamage,b.x-a.dir*40)}
      if((b.x-wall)*a.dir>=0){
        b.x=wall;a.stage="stun";a.start=time;this.home.x=wall;
        s.fxShake(200,.007);s.fxDust(wall+a.dir*40,GROUND_Y,1.6,.8);playSfx("land",{hard:true});
      }
    }else{
      b.setAngle(Math.sin(time/45)*5);
      this.warn.setText("✶ 撞暈了 ✶").setPosition(Phaser.Math.Clamp(b.x,170,1000),b.y-138).setVisible(true);
      if(age>=BOSS_RULE.stun){b.play("boss-idle",true);this.clearAttack()}
    }
  }
  throwLetter(from,ang,urgent=false){
    const s=this.s,speed=urgent?BOSS_RULE.lowSpeed:BOSS_RULE.letterSpeed;
    const letter=s.add.text(from.x,from.y,urgent?"急":"信",{fontFamily:FLOAT_FONT,fontSize:"28px",fontStyle:"bold",
      color:urgent?"#fff4d6":"#7a1f3d",backgroundColor:urgent?"#b4232f":"#f1e2bd",
      padding:{x:7,y:urgent?0:4}}).setOrigin(.5).setDepth(11);
    letter.isBossLetter=true;letter.urgent=urgent;
    s.physics.add.existing(letter);
    s.letters.add(letter);
    letter.body.setAllowGravity(false);
    if(urgent)letter.body.setSize(26,22); /* 判定比畫面小，輕點小跳的時機也寬一點 */
    letter.body.setVelocity(Math.cos(ang)*speed,Math.sin(ang)*speed);
    s.tweens.add({targets:letter,angle:{from:urgent?-5:-14,to:urgent?5:14},duration:160,yoyo:true,repeat:-1});
    s.time.delayedCall(3200,()=>{if(letter.active)s.destroyLetter(letter)}); /* 急件較慢，也要飛得完整個場地 */
  }
  onHeroDown(){
    this.clearLetters();this.pending=null;
    if(this.phase==="break")this.clearAttack();
  }
  onHeroRevive(){
    if(this.phase==="break")this.attack={type:"rest",until:this.s.time.now+1800};
  }

  /* ---------- 安全答題 ---------- */
  quietBoss(){
    this.clearAttack();this.attack=null;this.clearLetters();this.shieldFx.clear();
    this.boss.body.enable=false;
    this.boss.play("boss-idle",true);
    this.boss.anims.timeScale=.4;
    this.boss.setTint(0x8fa0d8).setFlipX(false).setDepth(7); /* 退到卡片後面 */
  }
  /* 進答題前把主角收回乾淨的人形：變身、按住中的職技、施法與殘留攻擊全部結束。 */
  settleHero(){
    const s=this.s;
    if(s.form!=="人")s.revertForm("teacher");
    s.clearClassActions();s.clearAttacks();s.clearQuake();
    s.holdFace=0;s.comboStage=-1;s.comboQueued=false;s.atkBufferUntil=0;s.atkPoseUntil=0;s.lockUntil=0;
    s.restoreHeroIdle();
  }
  /* 戰鬥中的提示（變身說明、魔力不足等）不帶進答題，免得蓋住卡片。 */
  clearTips(){setMsg("");this.s.showDashHint("")}
  enterAnswer(){
    const s=this.s;
    this.quietBoss();
    this.settleHero();
    this.clearTips();
    this.phase="answer";this.streak=0;this.hintLevel=0;this.feedback=null;this.picked=[];this.kept=0;
    this.dealSteps();
    this.render();
  }
  makeCard(kind,label,x,width){
    const s=this.s,y=BOSS_RULE.cardY;
    const g=s.add.graphics();
    const t=s.add.text(x,y,kind==="step"?bossCardLabel(label):label,{fontFamily:FLOAT_FONT,fontSize:"24px",fontStyle:"bold",
      color:"#2a1a0c",align:"center",padding:{top:3,bottom:2}}).setOrigin(.5);
    const mark=s.add.text(x,y-BOSS_RULE.cardH/2-18,"▼",{fontSize:"26px",color:"#ffe27a",stroke:"#3d2410",strokeThickness:4})
      .setOrigin(.5).setDepth(12).setVisible(false);
    const card={kind,label,x,y,width,g,t,mark,placed:false,lit:false,armedAt:s.time.now+(kind==="step"?250:BOSS_RULE.armMs)};
    this.cards.push(card);this.drawCard(card);
    return card;
  }
  drawCard(card){
    const {g,x,y,width,kind,lit,placed}=card,h=BOSS_RULE.cardH,armed=this.s.time.now>=card.armedAt;
    /* 卡片在主角（depth 10）身後、箭頭在身前；打哪張另由頭上膠囊標示。 */
    g.clear().setDepth(lit?8.1:7.6);card.t.setDepth(lit?8.15:7.65).setPosition(x,y);card.mark.setPosition(x,y-h/2-18);
    card.t.setVisible(!placed);card.mark.setVisible(lit&&!placed);
    if(placed){
      g.lineStyle(2,0xe9d9ac,.55);
      for(let dx=-width/2;dx<width/2;dx+=18){g.lineBetween(x+dx,y-h/2,x+Math.min(dx+10,width/2),y-h/2);g.lineBetween(x+dx,y+h/2,x+Math.min(dx+10,width/2),y+h/2)}
      return;
    }
    const fill=kind==="submit"?0xb9e6b4:kind==="reset"?0xc9d3ee:0xf4e6c2;
    g.fillStyle(0x000000,.4);g.fillRoundedRect(x-width/2+4,y-h/2+6,width,h,9);
    g.fillStyle(lit?0xfff6d8:fill,armed?1:.55);g.fillRoundedRect(x-width/2,y-h/2,width,h,9);
    g.lineStyle(lit?6:3,lit?0xffc93c:0x8a6410,1);g.strokeRoundedRect(x-width/2,y-h/2,width,h,9);
    card.armed=armed;
  }
  removeCards(filter=()=>true){
    this.cards=this.cards.filter(c=>{
      if(!filter(c))return true;
      c.g.destroy();c.t.destroy();c.mark.destroy();return false;
    });
  }
  dealSteps(){
    this.removeCards();
    const steps=this.bank.order.steps,layout=bossStepLayout(steps.length);
    this.kept=0;this.history=[];
    steps.forEach((label,i)=>this.makeCard("step",label,BOSS_RULE.stepX[layout[i]],106));
    this.syncSteps();
  }
  /* 只重排還沒放對的卡（保留的前段不動）。cards 依正解順序建立；avoid 是不可放下一步正解的 x。 */
  reshuffleSteps(avoid=[]){
    const cards=this.cards.filter(c=>c.kind==="step"&&!this.picked.includes(c.label));
    const slots=cards.map(c=>c.x).sort((a,b)=>a-b);
    const previous=cards.map(c=>slots.indexOf(c.x)).join();
    const layout=bossStepLayout(cards.length,{avoid:avoid.map(x=>slots.indexOf(x)),previous});
    cards.forEach((c,i)=>{c.x=slots[layout[i]];this.drawCard(c)});
  }
  /* 結束一輪（送出或重排）：回傳重排時下一步正解要避開的位置。picks 是本輪依序按的 x。
     剩四張以上：看得出照位置按（掃場、重複前兩輪）時，避開第一個放錯與最後放的兩格。
     剩三張：最多避開第一個放錯的那一格，而且只在直線掃過去或重複前兩輪時避開；避開兩格會讓正解固定在中間。
     剩兩張：兩種排法只能挑一種，看前一輪的先後猜這次會照舊還是反過來。 */
  endRound(miss){
    const picks=this.picked.slice(this.kept).map(label=>this.cards.find(c=>c.label===label).x);
    const left=picks.length-miss,recent=this.history.slice(-2);
    const habit=bossPositionHabit(picks,recent);
    this.history.push(picks);
    if(left>3)return habit?[picks[miss],picks.at(-1)]:[];
    if(left===3){
      const straight=picks.every((x,i)=>!i||x>picks[i-1])||picks.every((x,i)=>!i||x<picks[i-1]);
      const repeat=recent.some(h=>h.filter(x=>picks.includes(x)).join()===picks.join());
      return straight||repeat?[picks[miss]]:[];
    }
    if(left===2){
      const rest=picks.slice(miss),before=(recent.at(-1)||[]).filter(x=>rest.includes(x));
      return [before.length&&before[0]!==rest[0]?before[0]:rest[0]];
    }
    return [];
  }
  /* 依已放入的格子更新卡片；六格滿了才出現「送出／重排」。 */
  syncSteps(){
    const full=this.picked.length===this.bank.order.steps.length;
    this.cards.filter(c=>c.kind==="step").forEach(c=>{
      c.placed=this.picked.includes(c.label);c.g.setVisible(!full);
      this.drawCard(c);
      if(full){c.t.setVisible(false);c.mark.setVisible(false)}
    });
    this.removeCards(c=>c.kind==="submit"||c.kind==="reset");
    if(full){
      this.makeCard("reset","重排",BOSS_RULE.resetX,150);
      this.makeCard("submit","送出",BOSS_RULE.submitX,150);
    }
  }
  grounded(){
    const b=this.s.hero.body;
    return (b.blocked.down||b.touching.down)&&b.bottom>=GROUND_Y-10;
  }
  targetCard(face){
    if(this.phase!=="answer"&&this.phase!=="followup")return null;
    if(this.s.form!=="人"||!this.grounded())return null;
    const aim=this.s.hero.x+face*BOSS_RULE.aim;
    let best=null,bestD=BOSS_RULE.tolerance+.01;
    for(const c of this.cards){
      if(c.placed||!c.t.visible)continue;
      const d=Math.abs(c.x-aim);
      if(d<bestD){bestD=d;best=c}
    }
    return best;
  }
  drawCapsule(card){
    const s=this.s,t=this.capsule,g=this.capsuleBg;
    g.clear();t.setVisible(!!card);
    if(!card)return;
    t.setText("打："+card.label);
    const w=t.width+28,h=t.height+8;
    /* 腳底往上 168：在頭頂與金色箭頭之上，不壓到卡片；也不高過 245 以免鑽進橫幅。 */
    const x=Phaser.Math.Clamp(s.hero.x,120,BOSS_ARENA.width-120),y=Math.max(245,s.hero.y-168);
    t.setPosition(x,y);
    g.fillStyle(0x2a1458,.96);g.fillRoundedRect(x-w/2,y-h/2,w,h,h/2);
    g.lineStyle(3,0xf3d27a,1);g.strokeRoundedRect(x-w/2,y-h/2,w,h,h/2);
  }
  /* 現在按下去會放進哪張：有目標、已解鎖、主角閒著。 */
  strikeTarget(){
    const s=this.s,now=s.time.now,card=this.targetCard(s.face);
    if(!card||this.pending||now<card.armedAt||now-this.lastPickAt<BOSS_RULE.pickGap||
       s.dead||s.cast||s.dash||now<s.hurtUntil||now<s.atkPoseUntil)return null;
    return card;
  }
  /* 每次「新按下」普攻：揮一次第一段，最多提交一個高亮目標。連段、扳手回程、穿透、職技與魔法都不經過這裡。 */
  answerAttack(face){
    const s=this.s,now=s.time.now;
    if(this.phase!=="answer"&&this.phase!=="followup")return;
    if(this.pending||now-this.lastPickAt<BOSS_RULE.pickGap||s.dead||s.cast||s.dash||s.form!=="人"||
       now<s.hurtUntil||now<s.atkPoseUntil||!this.grounded())return;
    s.face=face;s.comboStage=-1;s.comboQueued=false;s.atkBufferUntil=0;
    const card=this.targetCard(face);
    this.lastPickAt=now;
    s.startComboStage(0,face);
    if(!card||now<card.armedAt)return;
    this.pending=card;
    s.time.delayedCall(V23Logic.comboTiming(s.weapon(),0).hitStart+40,()=>this.commit(card));
  }
  commit(card){
    if(this.pending!==card)return;
    this.pending=null;
    if((this.phase!=="answer"&&this.phase!=="followup")||!this.cards.includes(card))return;
    const s=this.s,top=card.y-BOSS_RULE.cardH/2;
    if(s.cfg.jobKey==="appraiser"){ /* 法球從卡片上方飛過，補一道劈到卡片的電弧 */
      const arc=s.add.graphics().setDepth(12);
      const pts=[[card.x-10,GROUND_Y-134],[card.x+9,GROUND_Y-124],[card.x-7,GROUND_Y-116],[card.x,top+6]];
      for(const [w,color] of [[9,0x8443db],[4,0xf3d27a],[1.5,0xfff4d6]]){
        arc.lineStyle(w,color,.95);
        for(let i=0;i<pts.length-1;i++)arc.lineBetween(...pts[i],...pts[i+1]);
      }
      s.tweens.add({targets:arc,alpha:0,duration:180,onComplete:()=>arc.destroy()});
    }
    s.fxSpark(card.x,top+8,.9,0xffd76a);playSfx("hit",{light:true});
    if(card.kind==="step"){
      this.picked.push(card.label);
      this.syncSteps();
      s.floatText(card.x,top-22,"第 "+this.picked.length+" 格","#ffe27a",22);
    }else if(card.kind==="reset"){
      /* 全部重排：照位置按的話，剛才的起點、終點與左右兩端都不放第一步（剩三張以下只避開起點）。 */
      const left=this.bank.order.steps.length-this.kept;
      const [from,to]=this.endRound(0);
      this.picked=[];this.kept=0;this.syncSteps();
      this.reshuffleSteps(from===undefined?[]:left>3?[from,BOSS_RULE.stepX[0],BOSS_RULE.stepX.at(-1),to]:[from]);
    }else if(card.kind==="submit")this.submitOrder();
    else this.submitOption(card);
    this.render();
  }
  submitOrder(){
    const order=this.bank.order,wrong=order.firstWrong(this.picked);
    if(wrong<0){this.streak=0;this.hintLevel=0;this.enterFollowup();return}
    const reason=order.reason(this.picked,wrong);
    const avoid=this.endRound(wrong-this.kept); /* 重排時不讓同一套按法直接變正解 */
    this.picked=this.picked.slice(0,wrong);this.kept=wrong; /* 保留正確的前段 */
    this.syncSteps();
    this.lock(reason+(wrong?"　前 "+wrong+" 格正確，幫你保留。":""),()=>{
      this.phase="answer";
      this.reshuffleSteps(avoid);
    });
  }
  lock(reason,after){
    this.streak++;
    if(this.streak>=2)this.hintLevel=Math.min(3,Math.max(this.hintLevel,this.streak-1));
    this.phase="wrong";this.after=after;this.feedback=reason;this.drawCapsule(null);
    this.lockUntil=this.s.time.now+BOSS_RULE.readLock;
  }
  /* 閱讀鎖定後的確認：只接受橫幅上的按鈕或非攻擊鍵。 */
  confirm(){
    if(this.phase!=="wrong"||this.userPaused||this.s.time.now<this.lockUntil)return;
    const after=this.after;this.after=null;this.feedback=null;
    after();
    this.cards.forEach(c=>{c.armedAt=Math.max(c.armedAt,this.s.time.now+350);this.drawCard(c);
      if(this.picked.length===this.bank.order.steps.length&&c.kind==="step"){c.t.setVisible(false);c.mark.setVisible(false)}});
    this.lastPickAt=this.s.time.now;
    this.render();
  }
  hint(){
    if(!this.answering)return;
    this.hintLevel=Math.min(3,this.hintLevel+1);
    this.render();
  }
  hintText(){
    if(!this.hintLevel)return "";
    const h=this.phase==="followup"||this.question?
      {where:"先找出題目說的是旅程中的哪一步。",how:"每一步都要等前一步的結果：沒拿到結果，下一步就不能開始。",
       example:"順序：輸入網址→查 DNS→送出請求→伺服器處理→回傳 HTML→畫出畫面。"}:this.bank.order.hints;
    return [h.where,h.how,h.example].slice(0,this.hintLevel).join("　／　");
  }

  /* ---------- 情境追問 ---------- */
  pickFollowup(exclude){
    const record=classState(S.cls),pool=this.bank.followups;
    const seen=(Array.isArray(record.bossSeen)?record.bossSeen:[]).filter(id=>pool.some(q=>q.id===id));
    const fresh=pool.filter(q=>!seen.includes(q.id)&&q.id!==exclude);
    const q=fresh.length?fresh[Math.floor(Math.random()*fresh.length)]
      :pool.find(x=>x.id===seen.find(id=>id!==exclude));
    record.bossSeen=[...seen.filter(id=>id!==q.id),q.id];save();
    return q;
  }
  /* missedX：上一題選錯的位置；新題的正解不放回那裡，一直打同一格不會中。 */
  enterFollowup(missedX){
    const q=this.pickFollowup(this.question?.id);
    const options=bossShuffle(q.options),missed=BOSS_RULE.optionX.indexOf(missedX);
    if(missed>=0&&options[missed].ok){
      const other=(missed+1+Math.floor(Math.random()*2))%options.length;
      [options[missed],options[other]]=[options[other],options[missed]];
    }
    this.question={...q,options};
    this.phase="followup";this.feedback=null;
    this.removeCards();
    this.question.options.forEach((o,i)=>{this.makeCard("option",o.card,BOSS_RULE.optionX[i],196).option=o});
    this.render();
  }
  submitOption(card){
    const o=card.option;
    if(o.ok){this.complete();return}
    const x=card.x;
    this.lock("「"+o.card+"」不對："+o.why+"　換一題再試。",()=>this.enterFollowup(x));
  }

  /* ---------- 完成 ---------- */
  complete(){
    const s=this.s,b=this.boss;
    const why=this.question.options.find(o=>o.ok).why;
    this.phase="heavy";this.removeCards();this.drawCapsule(null);this.feedback="答對了！"+why;
    completeBossStage(0,"實戰封印第一階段：六步旅程與情境追問完成");
    this.lightBoard();
    b.anims.timeScale=1;b.clearTint();b.play("boss-hurt",true);
    s.fxPillar(b.x,1.7);s.fxShake(420,.008);s.fxRing(b.x,b.y,0xffdf6b,2.4);
    s.fxPillar(585,1.3);
    const hit=s.floatText(830,330,"重創！-"+BOSS_PHASE_DMG[0],"#fff06a",48);
    if(hit){ /* 預設浮字淡得快：重創要停住讓全班看清楚，最後才淡出 */
      hit.setStroke("#7a0f1c",8).setShadow(0,0,"#ffdf6b",14,true,true);
      s.tweens.killTweensOf(hit);hit.setScale(1.35);
      s.tweens.add({targets:hit,scaleX:1,scaleY:1,duration:260,ease:"Back.Out"});
      s.tweens.add({targets:hit,y:296,duration:1700,ease:"Quad.Out"});
      s.tweens.add({targets:hit,alpha:0,delay:1350,duration:350,onComplete:()=>hit.destroy()});
    }
    s.tweens.add({targets:b,angle:14,y:GROUND_Y-112,duration:520,ease:"Back.In"});
    s.time.delayedCall(2000,()=>{this.phase="done";this.render()});
    this.render();
  }
  enterBoard(){
    this.phase="board";this.quietBoss();
    this.boss.setPosition(BOSS_ARENA.bossX,GROUND_Y-124).setAngle(12);
    this.s.bossShadow.x=this.boss.x;
  }

  /* ---------- 暫停 ---------- */
  togglePause(){
    this.userPaused=!this.userPaused;
    if(this.userPaused)pauseExplore();else resumeExplore();
    this.render();
  }

  update(time,dt){
    const s=this.s,b=this.boss;
    if(this.phase==="break"){
      this.updateAttack(time,dt);
      if(this.phase==="break"){
        const g=this.shieldFx,k=this.shield/BOSS_RULE.shield;
        g.clear();g.lineStyle(4,0x9fe0ff,.35+.5*k);g.fillStyle(0x6fc6ff,.06+.1*k);
        g.fillEllipse(b.x,b.y+8,170+Math.sin(time/240)*6,250);g.strokeEllipse(b.x,b.y+8,170+Math.sin(time/240)*6,250);
      }
      /* 跳起來揮擊會一路劈到腳下：身前近處的急件一併打碎（貼地的信，空中的武器本身碰不到）。 */
      const h=s.hero.body,slam=!h.blocked.down&&!h.touching.down&&s.comboStage>=0&&time<s.atkPoseUntil;
      for(const l of this.letters()){
        const ahead=(l.x-s.hero.x)*s.face;
        if(slam&&l.urgent&&ahead>-40&&ahead<BOSS_RULE.slamReach){this.breakLetter(l);continue}
        if(l.urgent&&time-(l.dustAt||0)>60){l.dustAt=time;s.fxDust(l.x,GROUND_Y+2,1,.35)}
        if(l.x<-60||l.x>BOSS_ARENA.width+60||l.y>GROUND_Y+20)s.destroyLetter(l);
      }
    }else if(this.answering){
      const l=1-Math.exp(-dt/220);
      b.x+=(BOSS_ARENA.answerX-b.x)*l;b.y+=(GROUND_Y-124+Math.sin(time/900)*3-b.y)*l;b.setAngle(10);
      const target=this.pending||this.targetCard(s.face);
      for(const c of this.cards){
        const lit=c===target&&time>=c.armedAt,armed=time>=c.armedAt;
        if(c.lit!==lit||(c.armed!==armed&&!c.placed)){
          c.lit=lit;this.drawCard(c);
          if(c.kind==="step"&&this.picked.length===this.bank.order.steps.length){c.t.setVisible(false);c.mark.setVisible(false)}
        }
      }
      if(this.phase==="wrong")this.render();
    }
    this.drawCapsule(this.strikeTarget());
    s.bossShadow.x=b.x;
  }
  view(){
    const hp="信使 HP "+S.boss;
    if(this.userPaused)return {title:"已暫停",status:hp,text:"按「繼續」回到戰場。"};
    if(this.phase==="break")return {title:"第一階段 · 破盾",status:hp+"　護盾 "+this.shield+"/"+BOSS_RULE.shield,
      text:"打掉護盾！信件可打碎回 MP；紅色急件貼地飛，跳起來躲或跳起來打；整排紅光就跳開或上平台。"};
    if(this.phase==="shatter")return {title:"護盾破裂",status:hp,text:"信使停下來了，接下來是安全答題。"};
    if(this.phase==="board")return {title:"封印戰",status:hp,
      text:S.boss<=0?"本班已完成封印。":"第一階段已封印。第二、三階段請用黑板完成。"};
    if(this.phase==="heavy")return {title:"重創！",status:hp,text:this.feedback};
    if(this.phase==="done")return {title:"第一階段完成！",status:hp,
      text:S.boss<=0?"本班已完成封印。":"第二、三階段請用黑板完成。"};
    const followup=!!this.question&&(this.phase==="followup"||this.phase==="wrong");
    const full=this.picked.length===this.bank.order.steps.length;
    return {
      title:followup?"情境追問（不會受傷）":"安全答題（不會受傷）",status:hp,
      text:followup?this.bank.premise+"\n"+this.question.text:full?"六格滿了：打「送出」檢查，或打「重排」重來。"
        :this.bank.premise+"\n排好「輸入網址→看到畫面」，走到卡片旁按攻擊（金框是目標）。",
      slots:followup?null:this.bank.order.steps.map((_,i)=>this.picked[i]||""),
      /* 主角會擋住身後那張卡：剩下的步驟照場上左到右列出來，不必走開就看得到。 */
      remain:!followup&&this.phase==="answer"&&!full?"剩餘步驟："+this.cards.filter(c=>c.kind==="step"&&!c.placed)
        .sort((a,b)=>a.x-b.x).map(c=>c.label).join("、"):"",
      options:followup?this.question.options.map(o=>({card:o.card,text:o.text})):null,
      feedback:this.phase==="wrong"?this.feedback:"",
      hint:this.hintText(),canHint:this.hintLevel<3,
      confirm:this.phase==="wrong"?{ready:this.s.time.now>=this.lockUntil}:null
    };
  }
  render(){
    const view=this.view();
    view.quiz=view.wide=this.answering;
    view.paused=this.userPaused;view.over=this.phase==="done"||this.phase==="board";
    const sig=JSON.stringify(view);
    if(sig===this.shown)return;
    this.shown=sig;BossUi.show(view);
  }
}

/* DOM 橫幅：題幹、進度、完整選項與錯因都在這裡（至少 14 CSS px）。 */
const BossUi={
  show(v){
    const root=$("bossUi"),game=$("scr-game");
    root.hidden=false;
    game.classList.add("boss-mode");game.classList.toggle("boss-quiz",!!v.quiz);
    root.classList.toggle("is-wide",!!v.wide);root.classList.toggle("is-over",!!v.over);
    game.classList.toggle("boss-over",!!v.over);
    root.classList.toggle("is-crowded",!!(v.feedback&&v.hint));
    $("bfTitle").textContent=v.title;$("bfStatus").textContent=v.status||"";
    $("bfText").textContent=v.text||"";
    const list=(el,items,fill)=>{
      el.hidden=!items;el.textContent="";
      (items||[]).forEach((item,i)=>{const li=document.createElement("li");fill(li,item,i);el.appendChild(li)});
    };
    list($("bfSlots"),v.slots,(li,label,i)=>{li.textContent=(i+1)+" "+(label||"？");li.classList.toggle("is-filled",!!label)});
    list($("bfOptions"),v.options,(li,o)=>{const b=document.createElement("b");b.textContent=o.card;li.append(b,"："+o.text)});
    $("bfRemain").textContent=v.remain||"";$("bfRemain").hidden=!v.remain;
    for(const [id,text] of [["bfFeedback",v.feedback],["bfHintOut",v.hint?"提示："+v.hint:""]]){
      $(id).textContent=text||"";$(id).hidden=!text;
    }
    const confirm=$("bfConfirm");
    confirm.hidden=!v.confirm;
    if(v.confirm){confirm.disabled=!v.confirm.ready;
      confirm.textContent=v.confirm.ready?(isDesktop()?"知道了，繼續（Enter）":"知道了，繼續"):"先讀一下原因…"}
    $("bfHint").hidden=!v.quiz||!v.canHint;
    $("bfPause").hidden=!!v.over;$("bfPause").textContent=v.paused?"繼續":"暫停";
  },
  hide(){
    const root=$("bossUi");if(!root)return;
    root.hidden=true;$("scr-game").classList.remove("boss-mode","boss-quiz","boss-over");
  }
};
(function initBossUi(){
  const fight=()=>bossArenaOn&&battleScene?.mode==="boss"?battleScene.bossFight:null;
  const actions={bfHint:()=>fight()?.hint(),bfPause:()=>fight()?.togglePause(),bfConfirm:()=>fight()?.confirm(),
    bfBoard:()=>returnBossToBoard(),bfLeave:()=>quitBossArena()};
  for(const [id,run] of Object.entries(actions)){
    const el=$(id);if(!el)continue;
    el.addEventListener("click",()=>{el.blur();run()});
    /* 另一指按著搖桿時，第二指不會產生 click */
    el.addEventListener("pointerup",e=>{if(!e.isPrimary){e.preventDefault();if(!el.disabled)run()}});
  }
  addEventListener("keydown",e=>{
    const f=fight();
    if(!f||f.phase!=="wrong"||e.repeat||e.ctrlKey||e.metaKey||e.altKey||!keyGameActive())return;
    const acts=KeyInput.actionsFor(e.code);
    if(acts.includes("attack"))return;
    if(e.code==="Enter"||e.code==="NumpadEnter"){if(e.target?.tagName!=="BUTTON")f.confirm()}
    else if(acts.includes("door"))f.confirm();
  });
})();
