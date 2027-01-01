/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：主角畫面：蓄力與衝刺姿勢、身體與衣裝、步伐、跳躍。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  /* 光暈線、金色亮芯、內外兩道交錯星紋。aspect 1 是天幕，較扁是地面。 */
  astralSeal(g,x,y,r,aspect,phase,alpha,marks=12){
    const point=(a,k)=>({x:x+Math.cos(a)*r*k,y:y+Math.sin(a)*r*aspect*k});
    for(const [width,color,opacity] of [[5,STAR_VIOLET,.26],[1,STAR_GOLD,.84]]){
      g.lineStyle(width,color,alpha*opacity)
        .strokeEllipse(x,y,r*2,r*2*aspect).strokeEllipse(x,y,r*1.67,r*1.67*aspect);
      for(const [k,spin] of [[.78,phase],[.52,-phase+Math.PI/6]]){
        for(let side=0;side<2;side++){
          const a=spin+side*Math.PI;
          g.strokePoints([point(a,k),point(a+2*Math.PI/3,k),point(a+4*Math.PI/3,k)],true,true);
        }
      }
    }
    g.lineStyle(1,STAR_CORE,alpha*.76).beginPath();
    for(let i=0;i<marks;i++){
      const a=i*2*Math.PI/marks-phase*.5,p=point(a,.87),q=point(a+.035,.965),z=point(a+.09,.9);
      g.moveTo(p.x,p.y).lineTo(q.x,q.y).lineTo(z.x,z.y);
    }
    g.strokePath();
  },
  astralFlare(g,x,y,w,h,color,alpha,down=h){
    const a=w*.13,b=Math.min(h,down)*.13;
    g.fillStyle(color,alpha).fillPoints([
      {x,y:y-h},{x:x+a,y:y-b},{x:x+w,y},{x:x+a,y:y+b},
      {x,y:y+down},{x:x-a,y:y+b},{x:x-w,y},{x:x-a,y:y-b}
    ],true);
  },
  /* 按住型職技的維持與結束：放開、跳躍、離地或受傷才解除。 */
  holdActive(time=this.time.now){
    const d=this.dash;
    return !!d?.hold&&(this.skillHeld()||time<d.minUntil);
  },
  updateHold(time,jumpEdge){
    const d=this.dash;
    if(!d?.hold)return;
    const b=this.hero.body;
    const grounded=b.blocked.down||b.touching.down;
    if(jumpEdge||!grounded||!this.holdActive(time))this.endHold();
  },
  updateHoldPose(d){
    const now=this.time.now,g=this.actionFx,b=this.hero.body,face=this.face;
    g.setPosition(b.center.x,b.bottom);
    if(d.hold==="guard"){
      this.actionLean=0;
      if(this.heroGuard)this.setHeroFrame(this.heroGuard,"__BASE");
      else this.restoreHeroIdle();
      const color=0xffcb55,flicker=d.guardAt!==undefined&&now-d.guardAt<130;
      if(!this.heroGuard){
        /* 盾牌圖沒載到：手繪一面盾，玩家仍看得出正在防禦 */
        const shield=k=>[[0,-46],[22,-39],[19,-18],[0,-5],[-19,-18],[-22,-39]].map(([x,y])=>({x:face*36+x*k,y:-50+y*k}));
        g.fillStyle(0x24345e,.95).fillPoints(shield(1.35),true);
        g.lineStyle(3,color,.95).strokePoints(shield(1.35),true);
      }
      g.lineStyle(2,color,flicker?.85:.42).strokeEllipse(0,-3,78,16);
      if(flicker&&this.heroGuard){
        const p=1-(now-d.guardAt)/130,sx=face*34,sy=-95;
        g.fillStyle(0xffc96c,.17*p).fillCircle(sx,sy,22+8*(1-p));
        g.fillStyle(0xffe0a0,.24*p).fillCircle(sx,sy,13+6*(1-p));
        g.lineStyle(2,0xffefd0,.55*p).strokeCircle(sx,sy,11+19*(1-p));
      }
      return;
    }
    this.updateChargePose(d,b,now);
  },
  chargeContentBounds(frame){
    if(this.chargeBounds?.frame===frame)return this.chargeBounds;
    const {cutX,cutY,cutWidth:w,cutHeight:h}=frame;
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(frame.source.image,cutX,cutY,w,h,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h).data;
    canvas.width=canvas.height=0;
    let left=w,right=-1,top=h;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(pixels[4*(y*w+x)+3]<96)continue;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);
    }
    return this.chargeBounds={frame,x:right<0?w/2:(left+right)/2,y:right<0?0:top};
  },
  updateChargePose(d,b,now){
    if(this.heroCharge)this.setHeroFrame(this.heroCharge,"__BASE");
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,11);
    else this.restoreHeroIdle();

    this.syncHeroVisual();
    const v=this.heroVisual,bounds=this.chargeContentBounds(v.frame);
    const center=v.x+(bounds.x-v.displayOriginX)*v.scaleX*(v.flipX?-1:1);
    const height=(v.displayOriginY-bounds.y)*v.scaleY;
    d.textX=center;d.textY=b.bottom-height-20;
    const g=this.chargeFx,front=this.actionFx,age=now-d.startedAt,reduced=this.fxReduced;
    /* 減少動態效果：不閃、不抖、沒有電弧，但氣焰仍緩慢上升，不會看成一張靜態圖 */
    const t=age/1000*(reduced?.3:1), rise=reduced?1:Phaser.Math.Clamp(age/120,0,1);
    g.clear().setPosition(center,b.bottom+2).setAlpha(.32+.68*rise);
    front.setPosition(center,b.bottom+2).setAlpha(rise);
    /* 紫金「爆氣」：火舌一道接一道從腳底往上竄，長短與左右每格都在變，看起來一直在閃。
       整體亮度只以 1.9 Hz 起伏，低於 WCAG 每秒 3 次強閃門檻；快速的部分是火舌形狀，不是整片明暗。 */
    const fl=this.chargeFlicker(t,reduced),pulse=fl.glow,top=(height+46)*fl.spike*rise;
    this.chargeGlow.setPosition(center,b.bottom+2).setDisplaySize(196+34*fl.peak,64+10*fl.peak).setAlpha(rise*pulse*.8).setVisible(true);
    this.chargeColumn.setPosition(center,b.bottom-height*.45).setDisplaySize(170+30*fl.peak,height*1.5)
      .setAlpha(rise*.42*pulse).setVisible(true);
    this.placeChargeFlames(center,b.bottom+4,top,pulse*rise,t);
    this.astralSeal(g,0,0,76,.28,t*1.3,Math.min(1,pulse*1.08),18);
    /* 地面氣浪：一圈接一圈往外推 */
    for(let i=0;i<2;i++){
      const p=(t*.95+i/2)%1,r=58+52*p;
      g.lineStyle(2.5*(1-p)+.5,i?0xe3cbff:0xffe3a3,.6*Math.sin(Math.PI*p)*rise).strokeEllipse(0,0,r*2,r*.56);
    }
    if(!reduced){
      /* 氣電弧：紫白／淡金折線，每 400 ms 換位置（2.5 Hz < 3 Hz 光敏門檻），在時槽內自然淡入淡出 */
      const arcHz=2.5,phaseArc=t*arcHz,slot=Math.floor(phaseArc),slotEnv=Math.sin(Math.PI*(phaseArc-slot));
      for(let k=0;k<4;k++){
        const seed=slot*5+k*17,r1=this.chargeRand(seed),r2=this.chargeRand(seed+1),r3=this.chargeRand(seed+2);
        if(r3<.18)continue; /* 偶爾少一道，節奏不呆板 */
        const dir=r1<.5?-1:1;
        let x=dir*(30+r2*34),y=-(6+this.chargeRand(seed+3)*height*.42);
        const pts=[{x,y}],segs=4+Math.floor(this.chargeRand(seed+4)*3);
        for(let i=0;i<segs;i++){
          x+=(this.chargeRand(seed+10+i)-.45)*dir*16;y-=9+this.chargeRand(seed+20+i)*15;
          pts.push({x,y});
        }
        const gold=k%2===1,env=slotEnv*pulse*rise;
        front.lineStyle(3.2,gold?0xffc65a:0xb98cff,.26*env).strokePoints(pts,false);
        front.lineStyle(1.6,gold?0xfff0c4:0xf3eaff,.68*env).strokePoints(pts,false);
      }
    }
    for(let i=0;i<17;i++){
      const p=(t*(1.05+i%3*.28)+i/17)%1;
      const dir=i%2===0?1:-1,x=dir*(44+24*Math.sin(i*2+p*2)),y=-p*(i<5?70:height+40)-5;
      if(i<5){
        const size=3+i%3;
        g.fillStyle(0xa491b7,.88*(1-p)).fillTriangle(x-size,y+2,x+size,y+1,x+dir*p*5,y-size);
      }else if(i<11){
        /* 光絲：拉長的上衝線條，讓向上的速度看得見 */
        g.lineStyle(2,i%3?0xe3caff:0xffe3a3,.8*Math.sin(Math.PI*p)*rise).lineBetween(x,y,x*.97,y-16-i%4*5);
      }else{
        this.astralFlare(g,x,y,2+i%3,4+i%4,i%3?0xe3caff:STAR_GOLD,.82*(1-p)*rise);
      }
    }
    if(!reduced&&age<260){
      const p=age/260,r=24+108*p;
      g.lineStyle(2,0xe3cbff,.68*(1-p)).strokeEllipse(0,0,r*2,r*.56);
    }
  },
  /* 聚氣明暗：1.9 Hz（任意 1 秒視窗最多 2 個亮峰，低於 WCAG 每秒 3 次強閃門檻）。 */
  chargeFlicker(t,reduced){
    if(reduced)return {glow:.8,spike:1,peak:0};
    const s=.5+.5*Math.sin(t*2*Math.PI*1.9);
    return {glow:.62+.38*s,spike:.92+.14*s,peak:s**3};
  },
  /* 決定性偽亂數（同一個時槽同一組形狀，換槽就換形狀；不用 Math.random，離開重進不留狀態） */
  chargeRand(n){
    let x=(n*2654435761)>>>0;
    x=((x^(x>>>15))*2246822519)>>>0;x=((x^(x>>>13))*3266489917)>>>0;
    return ((x^(x>>>16))>>>0)/4294967296;
  },
  /* 氣焰：重用同一批火舌貼圖。每道有自己的速度與編號，從腳底生起、拉長、往中間收攏、在頭頂散掉後換一道新的。
     前 16 道是外圈深紫，中 12 道亮紫，再來 5 道淡金貼身，最後 5 道在人像前面蓋過衣襬。 */
  placeChargeFlames(x,y,height,power,t){
    const reduced=this.fxReduced;
    this.chargeFlames.forEach((flame,i)=>{
      const layer=i<16?0:i<28?1:i<33?2:3;
      const run=t*([1.5,1.9,2.2,1.4][layer]+i%4*.17)+this.chargeRand(i+900),p=run%1,id=Math.floor(run)*41+i;
      const r=n=>this.chargeRand(id*7+n),jitter=reduced?.5:this.chargeRand(Math.floor(t*20)*29+i);
      const dir=i%2?1:-1,spread=[30+38*r(1),4+46*r(1),4+36*r(1),8+38*r(1)][layer];
      const edge=spread/64,grow=Math.sin(Math.PI*Math.min(1,p*.92+.08));
      const sway=reduced?0:4*Math.sin(t*12+i*1.7)*p;
      const tall=height*[.98,.96,.8,.34][layer]*(1.12-.42*edge)*(.8+.4*r(2));
      flame.setPosition(x+dir*spread*(1-.62*p*p)+sway,y-p*height*[.34,.36,.36,.42][layer]*(1.15-.5*edge))
        .setDisplaySize([66,54,38,22][layer]*(.8+.4*r(3))*(1-.4*p),tall*(.35+.65*grow)*(.86+.28*jitter))
        .setRotation(dir*(.13*edge-.2*p*edge)+(reduced?0:.05*Math.sin(t*9+i)))
        .setFlipX(r(4)<.5).setAlpha(power*[.72,.46,.46,.36][layer]*Math.min(1,p*8)*Math.min(1,(1-p)*2.2)).setVisible(true);
    });
  },
  updateChargeText(d,time,gain){
    d.manaGain=(d.manaGain||0)+gain;
    const text=this.chargeText;
    if(time>=(d.nextTextAt??d.startedAt+800)){
      const amount=Math.round(d.manaGain);
      d.nextTextAt=(d.nextTextAt??d.startedAt+800)+800;d.textAt=time;d.manaGain=0;
      text.setText("+"+amount+" MP").setVisible(amount>0);
    }
    if(text.visible){
      const progress=Math.min(1,(time-d.textAt)/730);
      text.setPosition(d.textX,d.textY-(this.fxReduced?0:progress*23)).setAlpha(1-progress);
    }
  },
  updateDashPose(){
    const d=this.dash;
    if(d.hold){this.updateHoldPose(d);return}
    const [start,peak,brake]=d.skill.phases;
    const phase=d.step<start?0:d.step<peak?1:d.step<brake?2:3;
    const motion=Math.sin(Math.PI*Math.min(1,Math.max(0,(d.step-start)/(brake-start))));
    this.actionLean=this.face*motion*.23;
    const phaseChanged=phase!==d.phase;
    if(phaseChanged){
      d.phase=phase;
      const run=this.motion?.run;
      if(run)this.setHeroFrame(run.key,run.frame(Math.floor(phase*(run.n-1)/3)));
      else if(this.heroJumpSheet)this.setJumpFrame([0,2,4,5][phase]);
      else this.restoreHeroIdle();
    }
    if(!this.fxReduced&&((phase===1&&motion>.42&&!d.burstShown)||(phase===2&&phaseChanged))){
      if(phase===1)d.burstShown=true;
      this.syncHeroVisual();
      this.fxGhost(.28,120);
    }
    const g=this.actionFx, b=this.hero.body;
    const color=0x61eadd;
    g.setPosition(b.center.x,b.bottom);
    if(motion>.06){
      const dir=Math.sign(d.distance)||this.face;
      g.lineStyle(3,color,.35+motion*.45).strokeEllipse(-dir*12,-4,74*motion+14,16);
      if(!this.fxReduced)for(let i=0;i<4;i++){
        const y=-14-i*12, x=-dir*(10+i*4);
        g.lineBetween(x,y,x-dir*(24+i*10)*motion,y+4*dir);
      }
    }
  },
  clearClassActions(){
    this.clearBoomerang();this.endLunge();this.actionLift=0;
    if(this.dash||this.cast){
      this.hero?.setVelocityX(0);
      this.dash=this.cast=null;
      this.actionLean=0;
      this.restoreHeroIdle();
    }
    this.queuedDash=0;
    this.kbDashTap=this.kbMagicTap=BattleInput.dashTap=BattleInput.magicTap=false;
    this.actionFx?.clear();
    this.clearChargeFx();this.clearStarShow();this.clearBlinkFx();
    if(this.attacks?.some(hit=>hit.magic)){
      this.attacks=this.attacks.filter(hit=>{
        if(hit.magic)hit.fx?.destroy();
        return !hit.magic;
      });
      if(!this.attacks.length)this.attackSample=null;
    }
    this.showDashHint("");
  },
  syncHeroBody(){
    const b=this.hero.body;
    if(!b)return;
    b.updateFromGameObject();
    b.prev.copy(b.position);
    /* 手動定位已寫入 Game Object，避免 Arcade postUpdate 再套用這次位移。 */
    b.prevFrame.copy(b.position);
  },
  setHeroBody(spec){
    const h=this.hero;
    h.body.setSize(spec.w,spec.h,false);
    h.body.setOffset(h.displayOriginX-spec.w/2,h.displayOriginY-spec.h);
    this.syncHeroBody();
  },
  heroOnFloor(){
    const b=this.hero.body,x=this.hero.x;
    return b.blocked.down||b.touching.down||
      (b.bottom>=GROUND_Y-3&&b.velocity.y>=-40&&
       !(!this.openField&&x>DEMO.bridgeGap[0]&&x<DEMO.bridgeGap[1])&&!this.quest?.overGap?.(x));
  },
  /* Phaser 已完成物理更新與動畫換幀，再將目前幀的支撐軸與腳底投影到世界座標。 */
  /* 這一刻的身體傾斜。角色圖到這一幀最後才套用，武器端與握點要用同一個值，不能讀圖上一幀的旋轉。 */
  heroTilt(){
    const b=this.hero.body,grounded=b.blocked.down||b.touching.down;
    if(this.airTilt!==null&&this.airTilt!==undefined&&!grounded&&!this.dead&&this.form==="人"&&this.heroVisual.texture.key===this.heroJumpSheet)return this.airTilt;
    return this.form==="人"&&grounded&&!this.dead?(this.actionLean||this.gait.lean||0):this.heroLean;
  },
  syncHeroVisual(){
    if(this.fallFx&&!this.dead)HeroFall.end(this);
    if(this.downed){
      if(!this.dead)HeroDown.clear(this); /* v94 任何一條復活路徑，活過來的第一格就收掉倒地圖與地上的武器 */
      else if(this.downed.lying){HeroDown.place(this);this.placeHeroMark(this.time.now);return}
    }
    const h=this.hero, v=this.heroVisual, frame=v.frame;
    if(frame!==this.heroVisualFrame){
      this.heroVisualFrame=frame;
      const pose=this.heroPoses[v.texture.key], number=Number(frame.name)||0;
      const i=pose&&2*number<pose[1].length?2*number:0;
      const x=pose?pose[1][i]:frame.realWidth/2;
      const y=pose?pose[1][i+1]:frame.realHeight;
      const stature=pose?(Array.isArray(pose[0])?pose[0][i/2]:i===pose[1].length-2&&pose[2]||pose[0]):frame.realHeight;
      this.heroVisualScale=FORM_BODY[this.form].display/stature;
      this.heroVisualShift=frame.realWidth/2-x;
      this.heroVisualLift=v.texture.key===this.heroJumpSheet?(this.jumpTilts?HERO_JUMP_ART.lift:HERO_JUMP_LIFT)[number]:0;
      v.setOrigin(.5,y/frame.realHeight);
    }
    const time=this.time.now, human=this.form==="人";
    const grounded=h.body.blocked.down||h.body.touching.down;
    /* 職技用跳躍圖的靜止格，整段共用比例；跳躍時才套用各格頭身校正。 */
    const base=this.dash&&v.texture.key===this.heroJumpSheet
      ?FORM_BODY[this.form].display/(this.heroPoses[this.heroJumpSheet][0][3]||this.heroPoses[this.heroJumpSheet][0]):this.heroVisualScale;
    const stillImage=human&&v.texture.key===this.cfg.sheet&&v.frame.name==="__BASE";
    const moving=Math.abs(h.body.velocity.x)>24,airAttack=v.texture.key===this.airAttackArt?.key;
    const charge=this.dash?.hold==="charge";
    const age=charge?time-this.dash.startedAt:0;
    const breathe=charge?(this.fxReduced?0:Math.sin(age/95)*.014*Math.min(1,age/120)):
      stillImage&&!this.dead?(moving?Math.sin(time/78)*.01:Math.sin(time/520)*.006):0;
    const squash=human&&!this.dead&&!airAttack?Math.max(0,(this.landSquashUntil-time)/110)*.025:0;
    const stretch=human&&!this.dead&&!airAttack&&!this.fxReduced?Math.max(0,(this.jumpStretchUntil-time)/70)*.05:0;
    v.setScale(base*(1+squash*.5-stretch*.55),base*(1+breathe-squash+stretch));
    const face=human&&time<this.atkPoseUntil?this.atkPoseFace:this.face;
    v.setFlipX(face<0);
    /* 貼地的素材幀已有傾斜姿勢。空中傾斜時以支撐點為旋轉中心。 */
    const tilt=this.heroTilt();
    v.setRotation(tilt);
    const shift=face*this.heroVisualShift*v.scaleX;
    v.setPosition(h.x+shift*Math.cos(tilt),h.y-(this.dash?0:this.heroVisualLift)-this.actionLift+shift*Math.sin(tilt)+this.takeoffLag(time));
    this.applyAirSpin(time);
    this.syncDress(time);
    this.placeHeroMark(time);
  },
  /* ===== v65 紙娃娃：武器是獨立的一層，跟著每一格的握點；衣服換色；靴子、光靈各有光；光環只有數值，腳下不畫圈（v68） ===== */
  buildDress(){
    const sheet=this.cfg.sheet,art=sheet.slice(5),A=WEAPON_ANCHORS[art]||{};
    this.weaponMap=new Map([[sheet,A.idle],[sheet+"-hurt-sheet",A.hurt],[this.heroJumpSheet,A.jump],[this.airAttackArt?.key,this.airAttackArt?.frames.map(f=>f[3])],[this.heroCharge,A.charge],[this.heroGuard,A.guard],
      ...["run","atk1","atk2","atk3","quake"].map(k=>["hero42-"+art+"-"+k,A[k]])].filter(([k,v])=>k&&v));
    const front=WEAPON_FRONT[art]||[],keys={guard:this.heroGuard,run:"hero42-"+art+"-run"};
    this.weaponFront=front===true?new Set(this.weaponMap.keys()):new Set(front.map(k=>keys[k]));
    this.heroWeapon=this.add.image(0,0,"__WHITE").setVisible(false).setDepth(9.9);
    this.buildWeaponEdges();
    if(!this.textures.exists("dress-glow"))this.textures.addCanvas("dress-glow",fbCanvas(1,64,64,x=>{
      const g=x.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(.18,"rgba(255,255,255,.85)");g.addColorStop(.42,"rgba(255,255,255,.28)");g.addColorStop(1,"rgba(255,255,255,0)");
      x.fillStyle=g;x.fillRect(0,0,64,64)}));
    const add=Phaser.BlendModes.ADD,glow=(key,depth)=>this.add.image(0,0,key).setDepth(depth).setBlendMode(add).setVisible(false);
    this.gearSceneInit();
    this.dress={orb:glow("dress-glow",9.6),core:glow("dress-glow",9.7),step:0};
    HatLayer.build(this);BootLayer.build(this);SpiritLayer.build(this);HaloLayer.build(this);
    this.dressHero();
  },
  /* 手拿的扳手中間要露出手套：把握把那一小段挖掉，丟出去時仍用完整的圖 */
  gripTexture(key,wide=false){
    if(this.cfg.jobKey!=="mechanic"||!this.textures.exists(key))return key;
    const grip=key+(wide?"-grip2":"-grip"); /* 縮短時洞要寬一點，手套才露得出來 */
    if(!this.textures.exists(grip)){
      const c=document.createElement("canvas");c.width=c.height=192;const x=c.getContext("2d");
      x.drawImage(this.textures.get(key).getSourceImage(),0,0);x.clearRect(wide?76:83,0,wide?40:26,192);
      this.textures.addCanvas(grip,c);
    }
    return grip;
  },
  /* 換裝：武器圖、衣服顏色、光的顏色 */
  dressHero(){
    if(!this.heroWeapon)return;
    const job=this.cfg.jobKey,key=weaponTexture(this.arm.g.id,this.cfg.sheet),base=weaponTexture("w-"+job+"-0",this.cfg.sheet);
    const use=this.textures.exists(key)?key:this.weaponKey&&this.textures.exists(this.weaponKey)?this.weaponKey:base;
    this.weaponKey=this.textures.exists(use)?use:null;
    if(this.weaponKey)this.heroWeapon.setTexture(this.gripTexture(this.weaponKey));
    const dye=gearById(wornId("outfit"))?.dye,pipes=this.renderer?.pipelines,band=CLOTH_HUE[job];
    if(pipes?.add){
      if(!pipes.has("HeroCloth")){try{pipes.add("HeroCloth",new HeroClothPipeline(this.game))}catch(e){console.warn("換色著色器無法使用",e)}}
      const p=pipes.has("HeroCloth")&&pipes.get("HeroCloth");
      if(p)p.cloth=dye?[...band,dye[0],1,dye[1],dye[2]]:null;
    }
    this.syncCloth();
    const tone=slot=>gearById(wornId(slot))?.tone;
    this.dress.boots=tone("boots");this.dress.charm=tone("charm");
    this.toneMagic();
    if(this.dress.charm)this.dress.orb.setTint(this.dress.charm);
    HatLayer.dress(this);BootLayer.dress(this);SpiritLayer.dress(this);
  },
  /* 換色只用在人形：狼、蝙蝠、霧維持自己的顏色 */
  syncCloth(){
    const pipes=this.renderer?.pipelines,p=pipes?.has?.("HeroCloth")&&pipes.get("HeroCloth");
    if(p&&p.cloth&&this.form==="人")this.heroVisual.setPipeline("HeroCloth");
    else if(pipes)this.heroVisual.resetPipeline();
  },
  syncDress(time){
    const w=this.heroWeapon,v=this.heroVisual,d=this.dress;
    if(!w||!d)return;
    const human=this.form==="人",a=human&&this.weaponKey&&this.weaponMap.get(v.texture.key)?.[Number(v.frame.name)||0];
    w.setVisible(!!a&&v.visible);
    if(a){
      const f=v.flipX?-1:1,dx=(a[0]-v.displayOriginX)*v.scaleX*f,dy=(a[1]-v.displayOriginY)*v.scaleY,c=Math.cos(v.rotation),s=Math.sin(v.rotation);
      w.setPosition(v.x+dx*c-dy*s,v.y+dx*s+dy*c).setFlipX(f<0)
        .setRotation(v.rotation+f*Phaser.Math.DegToRad(a[2])).setAlpha(v.alpha).setDepth(this.weaponFront.has(v.texture.key)?10.1:9.9);
      if(v.isTinted)w.setTint(v.tintTopLeft);else w.clearTint();
      this.turnWeapon(w,a,v,time);
    }else{this.weaponTurn=null;this.hideWeaponEdges()}
    HatLayer.sync(this);BootLayer.sync(this);HaloLayer.sync(this);
    const h=this.hero,show=human&&!this.dead,still=this.fxReduced;
    d.orb.setVisible(show&&!!d.charm);d.core.setVisible(show&&!!d.charm);
    if(show&&d.charm){
      const goal=h.x-this.face*46,gone=d.ox===undefined||Math.abs(goal-d.ox)>220; /* 慢半拍跟在身後 */
      d.ox=gone?goal:d.ox+(goal-d.ox)*.14;d.oy=gone?h.y-136:d.oy+(h.y-136-d.oy)*.2;
      const y=d.oy+(still?0:7*Math.sin(time/380)),k=still?1:1+.1*Math.sin(time/170);
      d.orb.setPosition(d.ox,y).setScale(.92*k);d.core.setPosition(d.ox,y).setScale(.3*k);
      SpiritLayer.sync(this,true,d.ox,y);
    }else SpiritLayer.sync(this,false);
  },
  /* 靴子：跑動時腳邊留下一點光 */
  bootsTrail(time){
    const d=this.dress,b=this.hero.body;
    if(!d?.boots||this.form!=="人"||this.fxReduced||Math.abs(b.velocity.x)<60||time-d.step<46)return;
    d.step=time;
    this.fxParticle({x:this.hero.x-this.face*Phaser.Math.Between(4,26),y:b.bottom-Phaser.Math.Between(2,20),vx:-this.face*46,vy:-14,grav:-30,ttl:430,
      frame:3,tint:d.boots,scale:1.5,alpha:.85,shrink:1.6,depth:9.5});
  },
  playHeroPose(key,rate=1){
    const v=this.heroVisual;
    if(!this.anims.exists(key))return false;
    if(v.anims.currentAnim?.key!==key||!v.anims.isPlaying)v.play(key);
    v.anims.timeScale=rate;
    return true;
  },
  playHeroAnim(action,rate){
    const key=this.cfg.sheet+"-"+action;
    return this.playHeroPose(key+"-anim",rate)||this.playHeroPose(key,rate);
  },
  setHeroFrame(key,frame){
    const v=this.heroVisual;
    if(v.texture.key!==key||String(v.frame.name)!==String(frame)||v.anims.isPlaying)v.stop().setTexture(key,frame);
    v.anims.timeScale=1;
  },
  setMotionFrame(motion,i){this.setHeroFrame(motion.sheets?motion.sheets[i]:motion.key,motion.frame(i))},
  resetHeroLean(){
    if(this.heroAttackLean)this.heroAttackLean.stop();
    this.heroAttackLean=null;
    this.heroLean=0;
  },
  restoreHeroIdle(){
    if(!this.heroVisual?.active||this.form!=="人"||this.dead)return;
    if(this.time.now<this.atkPoseUntil)return;
    /* 鑑定師重擊後拄著法杖喘氣，移動或做其他動作就中斷 */
    const heavy=this.motion?.atk3,pant=heavy?.events?.pant;
    if(pant!=null&&this.time.now<this.comboRestUntil){
      /* v57 喘息是同一段動作的後半：慢慢撐住杖、喘一口、再站直，剛好接回第一下的起手 */
      this.setHeroFrame(heavy.key,heavy.frame(Math.max(pant,this.motionFrameAt(heavy,this.time.now-this.comboRestFrom))));return}
    /* 盜賊連擊的空檔停在收招的備戰姿勢，腳不動；真的停手了才併腳站直，連打時不會一站一蹲 */
    const ready=this.comboStage>=0&&this.motion?.["atk"+(this.comboStage+1)];
    if((ready?.order||ready?.hold)&&this.hero.body.blocked.down&&!this.cast&&!this.dash){this.setMotionFrame(ready,ready.n-1);return}
    if(!this.playHeroAnim("idle"))this.setHeroFrame(this.cfg.sheet,"__BASE");
  },
  applyFormVisual(form){
    const h=this.hero,v=this.heroVisual;
    this.resetHeroLean();
    this.tweens.killTweensOf(v);
    v.stop().clearTint().setAlpha(form==="霧"?.8:1);
    if(this.formGlow&&v.postFX)v.postFX.remove(this.formGlow);
    this.formGlow=null;
    this.syncCloth();
    if(form==="人")this.restoreHeroIdle();
    else{
      this.playFormAnim();
      if(form==="蝙蝠"){
        v.setTint(0xe2d4ff);
        if(v.postFX)this.formGlow=v.postFX.addGlow(0xb18cff,.85,0,false,.16,12);
      }
    }
    this.setHeroBody(FORM_BODY[form]);
    h.body.setAllowGravity(form!=="蝙蝠"&&form!=="霧");
    h.body.setGravityY(0);
    this.syncHeroVisual();
  },
  playFormAnim(){
    const af=this.autoForm;
    if(af?.bounce){this.setHeroFrame(this.heroVisual.texture.key,3);return} /* 收腳的那一格 */
    this.playHeroPose(this.formAnims[FORM_RELIC[this.form]],af?.form==="狼"&&af.top?1+af.v/af.top:1); /* 越快腿動得越快 */
  },
  /* 無 hd23 跳躍素材時沿用基礎動畫或待機圖。 */
  setJumpFrame(n){
    if(this.jumpTilts)n=this.jumpArtFrame(n);
    else if(this.time.now<this.airPoseUntil&&n&&n<5)n=this.cfg.jobKey==="mechanic"?2:0; /* 二段跳：架構師縮身翻一圈，攻城師先屈膝再蹬 */
    if(this.heroJumpSheet)this.setHeroFrame(this.heroJumpSheet,n);
    else if(!this.playHeroAnim("jump"))this.restoreHeroIdle();
  },
  /* v60 鑑定師的跳躍：先蹲再躍起、頂點收腿、下落、俯身伸腳、蹲落。同一姿勢的兩格輪流出，頭髮與衣襬會飄。 */
  jumpArtFrame(n){
    const A=HERO_JUMP_ART,now=this.time.now;
    if(n===0||n===5){this.airTilt=null;return n?A.land:A.crouch}
    if(now-this.takeoffAt<A.push&&n<3){this.airTilt=0;this.airTiltAt=now;return A.crouch}
    const pose=now<this.airPoseUntil?"apex":n<3?"leap":n===3?"apex":this.hero.body.velocity.y>540?"dive":"fall";
    const goal=this.face*Phaser.Math.DegToRad(this.jumpTilts[pose]);
    const dt=Math.min(50,now-(this.airTiltAt||now));this.airTiltAt=now;
    this.airTilt=this.airTilt==null?goal:this.airTilt+(goal-this.airTilt)*(1-Math.exp(-dt/55));
    return A[pose][this.fxReduced?0:Math.floor(now/A.flap)%2];
  },
  /* 起跳時身體已經在上升，畫面上的腳先留在地上蹬一下再追上去：不拖慢操作，但看得出是「跳」出去的。 */
  takeoffLag(time){
    const A=HERO_JUMP_ART,age=time-this.takeoffAt;
    if(!this.jumpTilts||this.form!=="人"||this.dead||age<0||age>=A.push+A.release||this.heroVisual.texture.key!==this.heroJumpSheet)return 0;
    return Math.max(0,this.takeoffY-this.hero.y)*Math.min(1,1-(age-A.push)/A.release);
  },
  /* 架構師二段跳：以身體中心翻一圈 */
  applyAirSpin(time){
    const age=time-this.airSpinAt,v=this.heroVisual;
    if(!(age>=0&&age<320)||this.fxReduced||this.form!=="人"||this.dead||v.texture.key!==this.heroJumpSheet)return;
    const p=age/320,a=this.airSpinFace*Math.PI*2*(1-(1-p)**2),c=Math.cos(a),s=Math.sin(a);
    const cx=this.hero.x,cy=this.hero.y-66,dx=v.x-cx,dy=v.y-cy;
    v.setPosition(cx+dx*c-dy*s,cy+dx*s+dy*c).setRotation(v.rotation+a);
  },
  resetAirJump(){this.airJumped=false;this.airPoseUntil=0;this.airSpinAt=this.takeoffAt=-1e9;this.takeoffY=0;this.airTilt=null},
  /* 快落地時按跳，留給落地後的那一跳，不浪費二段跳 */
  landingSoon(){
    const b=this.hero.body,x=this.hero.x;
    if(b.velocity.y<=0)return false;
    let floor=!this.openField&&this.overBridgeGap(x)||this.quest?.overGap?.(x)?Infinity:GROUND_Y;
    for(const p of this.ledges||[])if(b.bottom<=p.top+2&&x>=p.x1-20&&x<=p.x2+20)floor=Math.min(floor,p.top);
    return floor-b.bottom<b.velocity.y*.09;
  },
  airJump(time,held){
    const h=this.hero,job=this.cfg.jobKey,y=h.body.bottom+2;
    this.airJumped=true;this.jumpBufferUntil=0;this.coyoteUntil=0;
    this.jumpPhase="air";this.jumpCut=!held;
    h.setVelocityY(-HUMAN_JUMP.air*(held?1:JUMP_TAP_MUL));
    this.fallPeakY=Math.min(this.fallPeakY,h.body.bottom);
    this.jumpStretchUntil=time+90;this.takeoffAt=-1e9;
    this.airPoseUntil=time+(job==="mechanic"?320:job==="builder"?75:70);
    if(job==="mechanic"){this.airSpinAt=time;this.airSpinFace=this.face}
    playSfx("jump",{form:this.form,air:true});
    this.airStep(h.x,y,job);
    this.quest?.onAirJump?.();
  },
  /* 二段跳腳下的踏點：三職各自的顏色，鑑定師是魔法陣 */
  airStep(x,y,job){
    const color=job==="builder"?0xffd070:job==="mechanic"?0x61eadd:0xb98cff,light=job==="builder"?0xfff0c4:job==="mechanic"?0xd6fffa:0xf0e2ff;
    const g=this.add.graphics().setDepth(8).setBlendMode(Phaser.BlendModes.ADD).setPosition(x,y).setName("air-step");
    g.fillStyle(color,.28).fillEllipse(0,0,92,22);
    g.lineStyle(3,color,.95).strokeEllipse(0,0,92,22).lineStyle(1.5,light,.95).strokeEllipse(0,0,78,18);
    if(job==="appraiser"){
      /* 兩個交疊的三角形，壓扁成地上的六芒星 */
      for(const o of [0,Math.PI/3]){
        const p=[0,1,2].map(i=>{const a=o+i*Math.PI*2/3;return [Math.cos(a)*37,Math.sin(a)*8.6]});
        g.lineStyle(1.8,light,.9);p.forEach((q,i)=>{const r=p[(i+1)%3];g.lineBetween(q[0],q[1],r[0],r[1])});
      }
    }
    g.setScale(.45);
    this.tweens.add({targets:g,scale:this.fxReduced?1:1.35,duration:150,ease:"Cubic.easeOut"});
    this.tweens.add({targets:g,alpha:0,delay:120,duration:230,onComplete:()=>g.destroy()});
    if(job==="builder")this.fxDust(x,y+4,1.25,.6);
    this.fxBurst(x,y,{n:job==="mechanic"?8:12,dir:Math.PI/2,spread:2.4,speed:[50,190],grav:120,
      colors:[color,light],ttl:[240,480],shrink:.8});
    if(!this.fxReduced)this.fxGhost(.3,170);
  },
  updateGait(dt,floor,speed){
    const gait=this.gait,b=this.hero.body,x=b.center.x;
    const dx=gait.x===null?0:x-gait.x;
    gait.x=x;
    const vx=b.velocity.x, gap=Math.abs(dx);
    const walking=floor&&gap>.02&&gap<speed*.3&&Math.abs(vx)>6;
    const run=this.motion?.run;
    const ratio=Math.min(1,Math.abs(vx)/speed);
    const tilt=walking?vx/speed*.055:0;
    gait.lean+=(tilt-gait.lean)*Math.min(1,dt/65);
    if(!walking){
      // 物理可能未執行子步。停下時讓最後一個支撐姿勢短暫定住。
      const settling=this.time.now-gait.movedAt<48&&run&&this.heroVisual.texture.key===run.key;
      if(!settling)this.restoreHeroIdle();
      return;
    }
    gait.movedAt=this.time.now;
    if(!run){
      if(!this.playHeroAnim("walk",Math.max(.45,ratio*1.6)))this.restoreHeroIdle();
      return;
    }
    /* 步伐由位移驅動：一輪的世界位移＝stride，格數 n 以資料為準 */
    gait.distance=(gait.distance+gap)%run.stride;
    const i=this.runFrameAt(run,gait.distance);
    this.setHeroFrame(run.key,run.frame(i));
    if(typeof SfxWorld!=="undefined")SfxWorld.run(this,run,i,ratio);
  },
});
