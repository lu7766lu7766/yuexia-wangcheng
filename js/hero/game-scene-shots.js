/* BattleScene 的一部分：主角丟出去的東西——迴旋刃與法球，每格更新與命中。出招與傷害在 game-scene-combat.js。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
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
});
