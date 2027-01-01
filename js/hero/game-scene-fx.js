/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：技能鈕與血條、飄字、粒子特效、命中停格與震動。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  updateCooldownUI(){
    const skill=CLASS_SKILLS[this.cfg.jobKey], spell=MAGIC[this.cfg.jobKey], now=this.time.now;
    applySkillIcons(this.cfg.jobKey);
    this.updateActionButton("tDash",skill.name,0,1,0,skill.hold?"按住":"");
    this.updateActionButton("tMagic",spell.name,this.magicReadyAt-now,this.spellCd(),this.spellCost());
    const el=$("tAtk");if(!el)return;
    const w=this.weapon(),cd=this.form==="人"?w.cd:(w.formCd||w.cd);
    const chaining=this.comboCanContinue(now);
    const rest=this.form==="人"&&now<this.comboRestUntil?this.comboRestUntil-now:0;
    const left=chaining?0:rest||Math.max(0,cd-(now-this.lastAtk));
    const pct=left?Math.round(left/(rest?this.comboRestUntil-this.comboRestFrom:cd)*100):0;
    /* 手感優化：只在值變動時寫 DOM（修前每幀 setAttribute/style 約 140 次/秒的無效樣式重算） */
    if(this._cdPct!==pct){this._cdPct=pct;el.style.setProperty("--cd-pct",pct+"%")}
    const cooling=left>0;if(this._cdCooling!==cooling){this._cdCooling=cooling;el.classList.toggle("cooling",cooling)}
    const lab=chaining?"攻擊，可接下一段":cooling?`攻擊冷卻中 ${Math.ceil(left/100)/10} 秒`:"攻擊";
    if(this._cdChain!==chaining){this._cdChain=chaining;el.classList.toggle("combo-ready",chaining)}
    if(this._cdLabel!==lab){this._cdLabel=lab;el.setAttribute("aria-label",lab)}
  },
  updateActionButton(id,name,remaining,cd,cost=0,badge=""){
    const button=$(id), pct=Math.max(0,Math.ceil(remaining/cd*100));
    const low=cost>this.mana;
    const status=pct?"冷卻 "+Math.ceil(remaining/100)/10+" 秒":low?"魔力不足":"可用";
    const label=name+"，"+status+(cost?"，消耗 "+cost+" MP":badge?"，"+badge+"使用":"");
    if(button.getAttribute("aria-label")!==label)button.setAttribute("aria-label",label);
    const cache=this.actionButtonState??={};
    const state=name+"/"+pct+"/"+low+"/"+cost+"/"+badge;
    if(cache[id]===state)return;
    cache[id]=state;
    button.style.setProperty("--cd-pct",pct+"%");
    button.classList.toggle("cooling",pct>0);
    button.classList.toggle("state-nomana",low);
    button.querySelector(".skill-label b").textContent=name;
    const stateText=button.querySelector(".skill-state");
    if(stateText)stateText.textContent=cost?String(cost):""; /* 觸控鍵只留很小的 MP 數字；不足與否看 state-nomana 與 aria-label（badge 仍寫進 aria-label） */
  },
  hdFit(obj,h){const s=h/obj.frame.height;obj.setScale(s);obj.setData("baseScale",s);return s},
  drawHud() {
    if (this.hudG) this.hudG.setVisible(false);
    if (this.hudT) this.hudT.setVisible(false);
    return; /* DOM HUD（index.html 哥德血條）獨占，canvas HUD 退役避免重疊 */
    const g = this.hudG; if (!g) return;
    g.clear();
    g.fillStyle(0x000000, .65); g.fillRect(10, 10, 560, 42);
    g.lineStyle(2, 0xc9a227); g.strokeRect(10, 10, 560, 42);
    g.fillStyle(0x3a0a12); g.fillRect(18, 24, 190, 15);
    g.fillStyle(0xc0273d); g.fillRect(18, 24, 190 * Math.max(0, this.hp) / this.maxhp, 15);
    this.hudT.setText("HP " + Math.max(0, this.hp) + "/" + this.maxhp +
      "  擊殺 " + this.kills + "  愛心 " + this.hearts + "  形態 " + this.form);
  },
  floatText(x, y, txt, color, size, heartIcon, bg) {
    if (heartIcon) {
      const im = this.add.image(x - 34, y - 12, "heart", 0).setDepth(60).setDisplaySize(26, 26);
      this.tweens.add({ targets: im, y: y - 70, alpha: 0, duration: 900, onComplete: () => im.destroy() });
    }
    const crit=String(txt).includes("暴擊")||(size||0)>=34;
    this.floatSeq=(this.floatSeq||0)+1; /* v15 跳字錯開：左右交替+高度階梯，連擊不疊字 */
    const jx=bg?x:x+(this.floatSeq%2?14:-14)+Phaser.Math.Between(-4,4);
    if(!bg)y-=(this.floatSeq%3)*10;
    const style={ fontFamily: FLOAT_FONT, fontSize: (size || 24) + "px", fontStyle: "bold",
      color: color || "#ffe27a", stroke: "#14081e", strokeThickness: crit?7:5,
      shadow:FLOAT_SHADOW };
    if(bg)style.strokeThickness=7; /* bg＝提示句：不抖、不出畫面；不墊黑框，靠描邊讀 */
    const t = this.add.text(jx, y, txt, style)
      .setDepth(60).setOrigin(.5).setScale(.5).setAngle(bg?0:Phaser.Math.Between(-4,4));
    if(bg&&this.cameras?.main){
      const cam=this.cameras.main,half=t.width/2+16;
      t.setX(Phaser.Math.Clamp(t.x,cam.scrollX+half,cam.scrollX+cam.width-half));
    }
    /* 彈跳：先放大過衝再回穩，同時上飄淡出；暴擊更大更久 */
    this.tweens.add({targets:t,scaleX:crit?1.22:1.12,scaleY:crit?1.22:1.12,
      duration:120,ease:"Back.Out",onComplete:()=>{
        if(t.active)this.tweens.add({targets:t,scaleX:1,scaleY:1,duration:110,ease:"Quad.Out"})}});
    this.tweens.add({ targets: t, y: y-(crit?76:58), alpha: 0,
      duration: crit?1150:900, delay:crit?180:60, ease:"Quad.Out",
      onComplete: () => t.destroy() });
    return t;
  },
  /* ---------- FX 實作 ---------- */
  fxInit(){
    this.fxParts=[];this.fxGhosts=[];this.wolfEcho=null;this.fxFreezeUntil=0;this.fxShakeUntil=0;
    this.fxLastAmbient=0;this.fxLastTrail=0;this.fxLastGhost=0;this.fxLastDust=0;
    this.fxWasFloor=true;this.fxPrevVy=0;this.fallPeakY=GROUND_Y;this.jumpStretchUntil=0;
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const readMotion=()=>{this.fxReduced=!!reduced?.matches};
    readMotion();
    reduced?.addEventListener?.("change",readMotion);
    this.events.once("shutdown",()=>reduced?.removeEventListener?.("change",readMotion));
    FX_DEFS.forEach(d=>{
      if(!this.textures.exists(d.key)){ /* fallback 色塊 strip */
        const col=d.key.includes("smoke")||d.key.includes("dust")?"#8a93b8":"#f3d27a";
        this.textures.addSpriteSheet(d.key,fbCanvas(d.frames,d.fw,d.fh,(x,i,w,h)=>{
          /* v24 fallback 用柔和放射光暈+星點，禁止 C 字圓弧雜訊（門中央殘影根源） */
          const k=.55+.45*Math.sin(i/Math.max(1,d.frames-1)*Math.PI);
          const g=x.createRadialGradient(w/2,h/2,2,w/2,h/2,Math.min(w,h)*.48);
          g.addColorStop(0,"rgba(255,244,214,"+(.85*k)+")");
          g.addColorStop(.35,col+"aa");g.addColorStop(1,"rgba(0,0,0,0)");
          x.fillStyle=g;x.fillRect(0,0,w,h);
          x.fillStyle="rgba(255,244,214,"+(.9*k)+")";
          [[.5,.5],[.34,.4],[.66,.38],[.42,.64],[.6,.62]].forEach(([px,py])=>{
            x.beginPath();x.arc(w*px,h*py,Math.max(1.5,w/42),0,7);x.fill()});}),
          {frameWidth:d.fw,frameHeight:d.fh});
      }
      if(d.rate>0&&!this.anims.exists(d.key+"-play"))this.anims.create({key:d.key+"-play",
        frames:this.anims.generateFrameNumbers(d.key,{start:0,end:d.frames-1}),frameRate:d.rate,
        repeat:d.key==="fx-door-glow"?-1:0});
    });
    if(this.textures.exists("fx-magic-hit")&&!this.anims.exists("fx-magic-hit-play"))
      this.anims.create({key:"fx-magic-hit-play",frames:this.anims.generateFrameNumbers("fx-magic-hit",{start:0,end:3}),frameRate:21,repeat:0});
    if(this.textures.exists("fx-hit-hd")&&!this.anims.exists("fx-hit-hd-play"))
      this.anims.create({key:"fx-hit-hd-play",frames:this.anims.generateFrameNumbers("fx-hit-hd",{start:0,end:5}),frameRate:22,repeat:0});
  },
  fxJob(){return FX_JOB[this.cfg.jobKey]||FX_JOB.builder},
  fxOneShot(key,x,y,opts){
    opts=opts||{};
    const sp=this.add.sprite(x,y,key,0).setDepth(opts.depth||12);
    if(opts.blend!=="NORMAL")sp.setBlendMode(Phaser.BlendModes.ADD);
    if(opts.flip)sp.setFlipX(true);
    if(opts.display)sp.setDisplaySize(opts.display,opts.display);else if(opts.scale)sp.setScale(opts.scale);
    if(opts.alpha!==undefined)sp.setAlpha(opts.alpha);
    if(opts.tint)sp.setTint(opts.tint);
    if(opts.originY!==undefined)sp.setOrigin(.5,opts.originY);
    if(opts.angle)sp.setAngle(opts.angle);
    sp.play(key+"-play");
    sp.once("animationcomplete",()=>sp.destroy());
    this.time.delayedCall(opts.life||900,()=>sp.active&&sp.destroy());
    return sp;
  },
  fxParticle(o){
    const idx=FxUtil.pickSlot(this.fxParts,FX_MAX_PARTICLES);
    let p;
    if(idx===-1){p={spr:this.add.sprite(o.x,o.y,o.tex||"fx-particle",o.frame||0)};this.fxParts.push(p)}
    else p=this.fxParts[idx];
    Object.assign(p,{active:true,born:this.time.now,x:o.x,y:o.y,vx:o.vx||0,vy:o.vy||0,
      grav:o.grav||0,drag:o.drag||0,life:0,ttl:o.ttl||600,spin:o.spin||0,angle:o.angle||0,
      scale:o.scale||1,shrink:o.shrink||0,alpha0:o.alpha===undefined?1:o.alpha,fade:o.fade!==false});
    const sp=p.spr;
    sp.setTexture(o.tex||"fx-particle",o.frame||0).setPosition(o.x,o.y)
      .setDepth(o.depth||13).setVisible(true).setActive(true)
      .setBlendMode(o.blend==="NORMAL"?Phaser.BlendModes.NORMAL:Phaser.BlendModes.ADD)
      .setScale(p.scale).setAlpha(p.alpha0).setAngle(p.angle);
    if(o.tint)sp.setTint(o.tint);else sp.clearTint();
    return p;
  },
  fxBurst(x,y,o){
    o=o||{};let n=o.n||10;if(this.fxReduced)n=Math.ceil(n/2);
    const colors=o.colors||this.fxJob().parts,frames=o.frames||[0,1,2,3,7];
    const dir=o.dir===undefined?-Math.PI/2:o.dir,spread=o.spread===undefined?Math.PI*2:o.spread;
    const sp=o.speed||[60,260];
    for(let i=0;i<n;i++){
      const a=dir+(Math.random()-.5)*spread,v=Phaser.Math.Between(sp[0],sp[1]);
      this.fxParticle({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,grav:o.grav||420,
        drag:o.drag||1.2,ttl:Phaser.Math.Between(o.ttl?o.ttl[0]:320,o.ttl?o.ttl[1]:680),
        frame:frames[Math.floor(Math.random()*frames.length)],tex:o.tex,
        tint:colors[Math.floor(Math.random()*colors.length)],
        scale:(o.scale||1)*Phaser.Math.FloatBetween(.7,1.5),
        alpha:o.alpha,blend:o.blend,spin:Phaser.Math.FloatBetween(-.5,.5),
        shrink:o.shrink===undefined?.9:o.shrink,depth:o.depth});
    }
  },
  /* 狼影：依走過的距離等距留下銀藍色狼影，越舊越淡 */
  /* 急速狼影：世界座標的殘影在 10 倍速下一閃就出畫面，所以改成跟在狼身後的一串分身，
     由近到遠變淡變藍、腳步各差一格；剛到急速時從狼身上拉開，停下後留在原地淡出。 */
  wolfEchoes(delta){
    const af=this.autoForm,v=this.heroVisual;
    const on=af?.form==="狼"&&af.rush&&!af.bounce&&!this.fxReduced&&!this.dead;
    if(!on&&!this.wolfEcho?.live)return;
    const E=WOLF_ECHO,pool=(this.wolfEcho??={live:false,open:0,path:[],spr:[]});
    if(!on){
      let left=false;
      pool.open=0;pool.path.length=0;
      for(const g of pool.spr){g.alpha*=Math.exp(-delta/70);if(g.alpha<.03)g.setVisible(false);else left=true}
      pool.live=left;return;
    }
    this.syncHeroVisual();
    pool.live=true;pool.open=Math.min(1,pool.open+delta/160);
    pool.path.unshift([v.x,v.y]);pool.path.length=Math.min(pool.path.length,40);
    const first=pool.path.at(-1),n=this.textures.get(v.texture.key).frameTotal-1,now=Number(v.frame.name)||0;
    for(let k=0;k<E.alpha.length;k++){
      const d=E.gap*(k+1)*pool.open,g=pool.spr[k]??=this.add.sprite(0,0,v.texture.key,0);
      if(Math.abs(v.x-first[0])<d){g.setVisible(false);continue} /* 還沒跑過的地方不放分身 */
      let y=v.y;
      for(let i=1;i<pool.path.length;i++){const [px,py]=pool.path[i];if(Math.abs(v.x-px)>=d){y=py;break}}
      g.setTexture(v.texture.key,n>1?((now-(k+1))%n+n)%n:v.frame.name).setVisible(true).setDepth(9-k*.01)
        .setPosition(v.x-af.face*d,y).setOrigin(v.originX,v.originY).setFlipX(v.flipX).setScale(v.scaleX,v.scaleY)
        .setRotation(v.rotation).setAlpha(E.alpha[k]).setTint(E.tint[k]);
    }
  },
  wolfTrail(af,fromX,fromY,gap=84,ttl=480){
    if(this.fxReduced)return;
    const now=this.time.now,dt=Math.min(250,now-(af.trailAt??now));af.trailAt=now;
    const dx=this.hero.x-fromX,len=Math.abs(dx);
    let at=gap-(af.trail||0);
    for(let n=0;at<=len&&n<8;at+=gap,n++){
      const k=at/len;
      this.fxGhost(.78,ttl,{x:fromX+dx*k,y:fromY+(this.hero.y-fromY)*k},0x6f9dff,(1-k)*dt); /* 卡頓時一次補多道，較早經過的也較淡 */
    }
    af.trail=((af.trail||0)+len)%gap;
  },
  fxGhost(alpha,ttl,pos,tint,age=0){
    if(!this.heroVisual)return;
    this.syncHeroVisual();
    const v=this.heroVisual;
    const idx=FxUtil.pickSlot(this.fxGhosts,FX_MAX_GHOSTS);
    let g;
    if(idx===-1){g={spr:this.add.sprite(0,0,v.texture.key,0)};this.fxGhosts.push(g)}
    else g=this.fxGhosts[idx];
    Object.assign(g,{active:true,born:this.time.now-age,ttl:ttl||280,alpha0:alpha||.42});
    g.spr.setTexture(v.texture.key,v.frame.name)
      .setPosition(v.x+(pos?pos.x-this.hero.x:0),v.y+(pos?pos.y-this.hero.y:0)).setDepth(9).setVisible(true).setActive(true)
      .setOrigin(v.originX,v.originY).setFlipX(v.flipX).setScale(v.scaleX,v.scaleY)
      .setRotation(v.rotation).setAlpha(g.alpha0)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(tint??this.fxJob().ghost);
    const w=this.heroWeapon,on=!!w?.visible;
    if(on){
      g.arm??=this.add.image(0,0,w.texture.key).setBlendMode(Phaser.BlendModes.ADD);
      g.arm.setTexture(w.texture.key).setPosition(w.x+(pos?pos.x-this.hero.x:0),w.y+(pos?pos.y-this.hero.y:0)).setDepth(9)
        .setFlipX(w.flipX).setScale(w.scaleX,w.scaleY).setRotation(w.rotation).setAlpha(g.alpha0).setTint(tint??this.fxJob().ghost);
    }
    g.arm?.setVisible(on); /* v15 殘影不用tintFill死色塊，multiply保留細節 */
  },
  fxAttack(hit,shape){
    if(shape.kind==="star")return; /* 星星與爆光由 starShow 統一演出 */
    /* v59 紫晶法球：旋轉的光體＋朝飛行方向的晶石＋彗尾；段數越高晶石越多。 */
    const {kind,x,rx,ry,face}=shape,y=shape.y,reduced=this.fxReduced;
    const g=hit.fx??=this.add.graphics().setDepth(12);
    const shards=kind==="orb3"?3:kind==="orb2"?2:1;
    const skin=this.magicSkin||"",glow=this.tone(0,0x7a35e0),pale=this.tone(1,0xd9b0ff);
    if(!hit.orb&&this.textures.exists("fx-orb")&&this.textures.exists("fx-shard")){
      hit.orb=[this.add.image(x,y,"fx-orb"+skin).setDepth(12.1).setBlendMode(Phaser.BlendModes.ADD),
        ...Array.from({length:shards},()=>this.add.image(x,y,"fx-shard"+skin).setDepth(12.2))];
      g.once("destroy",()=>hit.orb.forEach(o=>o.destroy()));
    }
    g.clear().setPosition(x,y);
    if(hit.target?.body?.enable){ /* 被追蹤的目標身上轉著一圈細光弧，看得出法球鎖定誰 */
      const c=hit.target.body.center,r=Math.min(58,Math.max(hit.target.body.width,hit.target.body.height)*.62),spin=reduced?0:this.time.now*.006;
      g.lineStyle(2,pale,.6);
      for(let i=0;i<3;i++)g.beginPath().arc(c.x-x,c.y-y,r,spin+i*2.094,spin+i*2.094+1.1).strokePath();
    }
    const path=hit.orbPath??=[];
    path.unshift({x,y});if(path.length>7)path.length=7;
    if(!reduced)for(let i=path.length-1;i>0;i--){
      const a=path[i],b=path[i-1],k=1-i/path.length,w=ry*.85*k;
      const len=Math.hypot(b.x-a.x,b.y-a.y)||1,nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len,w0=ry*.85*Math.max(0,k-1/path.length);
      for(const [wide,color,alpha] of [[1,glow,.34],[.45,pale,.55]])
        g.fillStyle(color,alpha*k).fillPoints([{x:a.x-x+nx*w0*wide,y:a.y-y+ny*w0*wide},{x:b.x-x+nx*w*wide,y:b.y-y+ny*w*wide},
          {x:b.x-x-nx*w*wide,y:b.y-y-ny*w*wide},{x:a.x-x-nx*w0*wide,y:a.y-y-ny*w0*wide}],true);
    }
    if(!hit.orb){ /* 圖沒載到時的手繪版 */
      g.fillStyle(0x8443db,.8).fillEllipse(0,0,rx*1.7,ry*1.7);g.lineStyle(2,0xf4e2ff,.8).strokeEllipse(0,0,rx*1.9,ry*1.9);
      g.fillStyle(0xf3dfff,.95).fillPoints([{x:-rx*.6,y:0},{x:0,y:-ry*.35},{x:rx*.7,y:0},{x:0,y:ry*.35}],true);
      return;
    }
    const age=this.time.now-hit.hitStart,prev=path[1],tilt=prev?Math.atan2(y-prev.y,Math.abs(x-prev.x)||1)*face:0;
    const [body,...gems]=hit.orb;
    body.setPosition(x,y).setDisplaySize(rx*5,ry*5).setRotation(reduced?0:face*age*.014);
    gems.forEach((gem,i)=>{
      const a=reduced?i*2.1:age*.017+i*Math.PI*2/shards,far=shards>1?ry*.42:0;
      gem.setPosition(x-face*(shards>1?Math.cos(a)*rx*.18:0),y+Math.sin(a)*far).setFlipX(face<0).setRotation(tilt)
        .setDisplaySize(rx*(shards>1?1.25:1.7),ry*(shards>1?.52:.82)).setAlpha(.95);
    });
    if(!reduced&&this.time.now-(hit.dustAt||0)>28){
      hit.dustAt=this.time.now;
      this.fxBurst(x-face*rx*.6,y,{n:shards,dir:face>0?Math.PI:0,spread:1.4,speed:[20,90],grav:60,colors:[pale,this.tone(0,0x9a5cff),0xffe9c2],ttl:[180,360],scale:.8});
    }
  },
  /* v62 追蹤：前方射程內、轉得過去的最近一個敵人或咒卷；背後、牆後、射程外的與赤焰（要跳起來打）不追。 */
  orbTarget(hit,x,y,rx){
    const {face}=hit,ORB_TURN=this.orbTurn();let best=null,near=Infinity;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.urgent||hit.hitSet.has(m)||m.getData("dead"))continue;
      const {left,right}=m.body,edge=face>0?left:right,far=face>0?right:left,gap=(edge-x)*face-rx;
      if((far-x)*face<0||(edge-hit.originX)*face>hit.range||gap>=near)continue;
      if(hit.stopX!==undefined&&(edge-hit.stopX)*face>=0)continue;
      /* 飛到牠後緣（或射程盡頭、牆邊）之前追得上才鎖定；中途才換目標要先轉向，少給一點餘裕 */
      const reach=Math.max(0,Math.min((far-x)*face,hit.range-rx-(x-hit.originX)*face,hit.stopX===undefined?Infinity:(hit.stopX-x)*face-rx));
      if(Math.abs(this.orbAimY(y,m.body)-y)>reach*ORB_TURN+(hit.target===undefined||hit.target===m?rx:0))continue;
      near=gap;best=m;
    }
    return best;
  },
  /* 法球從杖尖朝目標走直線（目標移動就跟著修正）；沒有目標就維持高度水平飛。判定與畫面用同一條路。 */
  orbTurn(){return this.arm.tune?.turn??ORB_TURN},
  steerOrb(hit,shape){
    const fly=hit.fly??={x:shape.x,y:shape.y,slope:null},dx=Math.abs(shape.x-fly.x),ORB_TURN=this.orbTurn();
    if(ORB_TURN<1&&hit.tipLift!==undefined){ /* 不太會轉彎的杖：先從杖尖降到胸口高度，再直直飛出去 */
      const left=hit.profile.start+110-Math.abs(fly.x-hit.originX),low=hit.originY-hit.profile.lift;
      if(left>0){fly.y+=Phaser.Math.Clamp((low-fly.y)*Math.min(1,dx/left),-dx,dx);fly.x=shape.x;fly.slope=0;hit.target=null;return {...shape,y:fly.y}}
    }
    const target=hit.target=this.orbTarget(hit,fly.x,fly.y,shape.rx);
    let want=0,aim=null;
    if(target){
      const b=target.body,gap=((hit.face>0?b.left:b.right)-fly.x)*hit.face-shape.rx,run=Math.max(gap,1);
      aim=this.orbAimY(fly.y,b);want=Phaser.Math.Clamp((aim-fly.y)/run,-ORB_TURN,ORB_TURN);
    }
    /* 出手就對準；途中換方向則在 40 px 內轉過去 */
    fly.slope=fly.slope===null?want:fly.slope+(want-fly.slope)*Math.min(1,dx/40);
    let dy=fly.slope*dx;
    if(aim!==null&&dy*(aim-fly.y)>=0&&Math.abs(dy)>Math.abs(aim-fly.y))dy=aim-fly.y; /* 到了目標高度就不再往上／往下 */
    fly.x=shape.x;fly.y+=dy;
    return {...shape,y:fly.y};
  },
  orbAimY(y,{top,bottom}){const h=bottom-top;return Phaser.Math.Clamp(y,top+h*.12,bottom-h*.2)},
  /* 法球撞上目標：停下、在接觸點爆開，光、震動、停格與聲音同一刻發生。 */
  fxMagicHit(x,y,face,stage,from,wide=1){
    const size=([140,162,232][stage]||140)*wide,reduced=this.fxReduced;
    if(from&&!reduced){ /* 最後一小段路補成光痕，近身或掉幀時也看得到法球飛過去 */
      const g=this.add.graphics().setDepth(12),dx=x-from.x,dy=y-from.y,len=Math.hypot(dx,dy)||1,w=[9,11,16][stage];
      for(const [k,c,a] of [[1,this.tone(0,0x8a45f0),.6],[.45,this.tone(1,0xf0dcff),.95]])
        g.fillStyle(c,a).fillPoints([{x:from.x,y:from.y},{x:x-dy/len*w*k,y:y+dx/len*w*k},{x:x+dy/len*w*k,y:y-dx/len*w*k}],true);
      this.tweens.add({targets:g,alpha:0,duration:130,onComplete:()=>g.destroy()});
    }
    if(this.textures.exists("fx-magic-hit")){
      const sp=this.fxOneShot("fx-magic-hit"+(this.magicSkin||""),x,y,{display:size,depth:14,life:420,alpha:reduced?.6:stage===2?.84:1,flip:face<0});
      if(!reduced){const k=sp.scaleX;sp.setScale(k*.72);this.tweens.add({targets:sp,scaleX:k*1.12,scaleY:k*1.12,duration:210,ease:"Cubic.Out"})}
    }else this.fxSpark(x,y,size/118,0xc79bff,.9);
    if(reduced)return;
    /* 衝擊波與往後噴的晶屑 */
    const ring=this.add.graphics().setDepth(13).setPosition(x,y).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.addCounter({from:0,to:1,duration:[210,230,330][stage],onUpdate:tw=>{
      const p=tw.getValue(),e=1-(1-p)**3,r=size*(.12+.34*e),q=(1-p)**1.5;
      ring.clear().lineStyle(2+[12,14,22][stage]*q,this.tone(0,0x8f4dff),.6*q).strokeEllipse(0,0,r*1.8,r*1.9);
      ring.lineStyle(1+[4,5,8][stage]*q,this.tone(1,0xe6ccff),.8*q).strokeEllipse(0,0,r*1.8,r*1.9);
    },onComplete:()=>ring.destroy()});
    this.fxBurst(x,y,{n:[12,15,26][stage],dir:face>0?0:Math.PI,spread:2.3,speed:[130,[380,420,560][stage]],grav:520,
      colors:[0xffffff,this.tone(1,0xd9b0ff),this.tone(0,0x9a5cff),0xffe2a0],ttl:[260,560],scale:1.25,shrink:1});
  },
  fxSpark(x,y,scale,tint,alpha){ /* 接觸後的命中星爆 */
    if(this.textures.exists("fx-hit-hd")){
      this.fxOneShot("fx-hit-hd",x,y,{display:Math.round(118*(scale||1)),depth:14,life:300,alpha:alpha===undefined?.55:Math.max(alpha,.5),tint:tint||0xffd76a});
      } /* v28 星爆不疊純白核心 */
    else this.fxOneShot("fx-hit-spark",x,y,{scale:scale||1,life:420})},
  fxRing(x,y,tint,scale){this.fxOneShot("fx-impact-ring",x,y,
    {tint:tint||0xf3d27a,scale:scale||1,life:460})},
  fxDust(x,y,scale,alpha){this.fxOneShot("fx-dust",x,y,
    {blend:"NORMAL",scale:scale||1.25,alpha:alpha===undefined?.8:alpha,originY:.82,depth:8,life:640})},
  fxSmoke(x,y,scale){this.fxOneShot("fx-smoke",x,y,
    {blend:"NORMAL",scale:scale||1.15,alpha:.92,depth:11,life:720})},
  fxPillar(x,scale){this.fxOneShot("fx-light-pillar",x,GROUND_Y+4,
    {scale:scale||1,originY:1,depth:11,life:820})},
  fxHeartFlash(x,y){
    this.fxOneShot("fx-heart-flash",x,y,{life:420,scale:.7,alpha:.4});
    this.fxBurst(x,y,{n:10,dir:-Math.PI/2,spread:2.2,speed:[40,150],grav:-150,
      colors:[0xff9db0,0xe5484d,0xf3d27a],ttl:[420,780],shrink:.6});
  },
  /* 怪物倒下：一縷幽藍魂火往上飄散，不蓋任何字。 */
  fxSoul(x,y){
    if(this.fxReduced)return;
    this.fxBurst(x,y,{n:10,dir:-Math.PI/2,spread:.9,speed:[40,120],grav:-120,colors:[0x9fe0ff,0xd9f3ff,0xb79bff],ttl:[520,980],scale:1.15});
    this.fxRing(x,y,0x9fd8ff,.8);
  },
  fxDissolve(x,y,boss){
    this.fxBurst(x,y,{n:boss?34:18,speed:[50,boss?340:240],grav:520,
      colors:[0xe8e4d8,0xfff4d6,0xf3d27a,0x8a93b8],frames:[5,2,1,0],ttl:[420,900]});
    this.fxBurst(x,y-14,{n:boss?18:9,dir:-Math.PI/2,spread:1.8,speed:[36,130],grav:-190,
      colors:[0xc9a0ff,0xf3d27a],ttl:[560,1050],shrink:.55});
    this.fxRing(x,y,boss?0xc9a0ff:0xf3d27a,boss?1.9:1.05);
  },
  clearHitstop(){
    clearTimeout(this.fxFreezeTimer);this.fxFreezeTimer=null;
    this.fxFreezeUntil=0;
    if(!this.fxFrozen)return;
    this.fxFrozen=false;
    if(this.quakeFreeze)return; /* 地裂停格由自己的流程恢復。 */
    this.physics?.world?.resume();
    this.anims?.resumeAll();
  },
  fxHitstop(ms){
    if(this.fxReduced)ms=Math.round(ms*.4);
    this.fxFreezeUntil=Math.max(this.fxFreezeUntil,performance.now()+ms);
    if(this.fxFrozen)return;
    this.fxFrozen=true;
    this.physics.world.pause();
    this.anims.pauseAll();
    const release=()=>{
      const left=this.fxFreezeUntil-performance.now();
      if(left>4)this.fxFreezeTimer=setTimeout(release,left);
      else this.clearHitstop();
    };
    this.fxFreezeTimer=setTimeout(release,ms);
  },
  fxShake(dur,intensity){
    if(this.fxReduced)return;
    const now=this.time.now;if(now<this.fxShakeUntil)return;
    this.fxShakeUntil=now+110;
    this.cameras.main.shake(dur,intensity);
  },
  fxAmbient(time){
    if(time-this.fxLastAmbient<150)return;
    this.fxLastAmbient=time;
    const cam=this.cameras.main;
    const lit=this.candles.filter(c=>c.active&&c.getData("on")&&!c.getData("prop")&&
      c.x>cam.scrollX-40&&c.x<cam.scrollX+1000);
    if(lit.length&&Math.random()<.85){
      const c=lit[Math.floor(Math.random()*lit.length)];
      this.fxParticle({x:c.x+Phaser.Math.Between(-7,7),y:c.y-30,
        vx:Phaser.Math.Between(-14,14),vy:Phaser.Math.Between(-56,-28),grav:-14,
        drag:.4,ttl:Phaser.Math.Between(950,1650),tex:"fx-ember",
        frame:Phaser.Math.Between(0,3),scale:Phaser.Math.FloatBetween(.75,1.35),
        alpha:.92,shrink:.35,depth:8});
    }else{ /* 月光浮塵 */
      this.fxParticle({x:cam.scrollX+Phaser.Math.Between(30,930),
        y:Phaser.Math.Between(60,420),vx:Phaser.Math.Between(-9,9),
        vy:Phaser.Math.Between(5,17),grav:0,ttl:Phaser.Math.Between(1600,2600),
        frame:0,tint:0xaeb8dd,scale:.55,alpha:.32,shrink:.12,depth:4});
    }
    if(this.nearDoor&&this.nearDoor.glow&&Math.random()<.6)
      this.fxParticle({x:this.nearDoor.x+Phaser.Math.Between(-42,42),
        y:GROUND_Y-Phaser.Math.Between(10,190),vx:0,vy:-34,grav:-24,ttl:760,
        frame:3,tint:0xf3d27a,scale:.9,depth:9});
  },
  fxUpdate(time,delta){
    const dt=Math.min(delta||16,50);
    this.fxParts.forEach(p=>{if(!p.active)return;
      if(!FxUtil.step(p,dt)){p.active=false;p.spr.setVisible(false);return}
      p.spr.setPosition(p.x,p.y).setAngle(p.angle).setScale(p.scale)
        .setAlpha(p.fade?p.alpha0*Math.max(0,1-p.life/p.ttl):p.alpha0);});
    this.fxGhosts.forEach(g=>{if(!g.active)return;
      const k=(time-g.born)/g.ttl;
      if(k>=1){g.active=false;g.spr.setVisible(false);g.arm?.setVisible(false);return}
      g.arm?.setAlpha(g.alpha0*(1-k));
      g.spr.setAlpha(g.alpha0*(1-k))
        .setScale(g.spr.scaleX*1.003,g.spr.scaleY*1.003);});
    /* 手動狼形跑起來時，殘影和一鍵狼衝相同 */
    if(this.form==="狼"&&!this.autoForm&&Math.abs(this.hero.body.velocity.x)>260){
      const run=this.wolfRun;
      if(run&&time-run.trailAt<250)this.wolfTrail(run,run.x,run.y);
      else this.wolfRun={trailAt:time};
      this.wolfRun.x=this.hero.x;this.wolfRun.y=this.hero.y;this.wolfRun.trailAt=time;
    }else this.wolfRun=null;
    this.wolfEchoes(delta);
    this.bootsTrail(time);
    this.fxAmbient(time);
    /* 信使飛彈的尾焰：咒卷紫、赤焰紅 */
    if(time-this.fxLastTrail>52){
      this.fxLastTrail=time;
      if(this.letters)this.letters.getChildren().forEach(L=>{
        if(L.active)this.fxParticle({x:L.x-Math.sign(L.body?.velocity.x||0)*14,y:L.y+Phaser.Math.Between(-8,8),
          vx:Phaser.Math.Between(-24,24),vy:Phaser.Math.Between(-46,-8),grav:-70,ttl:360,frame:1,
          tint:L.urgent?0xff5a3c:0xa45cff,scale:1.25,alpha:.75,shrink:.4,depth:10.5});});
      if(this.form==="蝙蝠"||this.form==="霧")
        this.fxParticle({x:this.hero.x-this.face*18,y:this.hero.y+Phaser.Math.Between(-16,20),
          vx:-this.face*30,vy:12,grav:-24,ttl:520,frame:1,
          tint:this.form==="霧"?0xaeb8dd:0x6a3fd4,scale:1.1,alpha:.55,shrink:.8});
      if(this.form==="狼"&&Math.abs(this.hero.body.velocity.x)>260){
        if(this.hero.body.blocked.down)this.fxDust(this.hero.x-this.face*26,this.hero.body.bottom+2,1.05,.55);
      }
    }
  },
});
