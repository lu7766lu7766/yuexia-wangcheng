/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：三職業大絕：地裂、影瞬、落星，以及施放時的姿勢。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  readMagicInput(){
    const face=this.kbMagicTap||BattleInput.magicTap;
    this.kbMagicTap=BattleInput.magicTap=false;
    if(face)this.startMagic(face);
  },
  startMagic(face){
    if(this.handsOff)return;
    const now=this.time.now, b=this.hero.body;
    if(this.cast||(this.dash&&!this.dash.hold)||this.dead||this.ended||this.form!=="人"||
       now<this.hurtUntil||now<this.atkPoseUntil||
       !(b.blocked.down||b.touching.down)||b.velocity.y!==0)return;
    const spell=MAGIC[this.cfg.jobKey];
    if(now<this.magicReadyAt){this.showDashHint(spell.name+"冷卻中","magic");return}
    const cost=this.spellCost();
    if(this.mana<cost){this.showDashHint("魔力不足，"+spell.name+"需要 "+cost+" MP","magic");return}
    if(this.dash)this.endHold(); /* 按住鐵壁／聚氣時可直接接魔法 */
    this.mana-=cost;
    this.magicReadyAt=now+this.spellCd();
    /* 地裂的統一動作時鐘：鎚頭觸地（release）後整個動作凍結 freeze ms（姿勢、判定、裂痕都不前進），之後才收招 */
    const freeze=spell.freeze&&!this.fxReduced?spell.freeze:0;
    let startup=spell.startup,recover=spell.recover;
    const qm=this.cfg.jobKey==="builder"&&this.motion?.quake;
    if(qm&&qm.events?.impact!=null){ /* 落地格與收招長度以動作資料為準（不含凍結） */
      const starts=this.motionStarts(qm);
      startup=starts[qm.events.impact];recover=qm.total-startup;
    }
    this.cast={spell,face,start:now,release:now+startup,freezeEnd:now+startup+freeze,
      end:now+startup+freeze+recover,t:0,startup,recover,freezeMs:freeze};
    if(this.cfg.jobKey==="appraiser")this.openStarShow(this.cast,b);
    if(this.cfg.jobKey==="mechanic")this.openBlinkFx(this.cast);
    this.quakeClockAt=now;
    this.face=face;
    this.comboQueued=false;this.comboStage=-1;this.queuedDash=0;this.atkBufferUntil=0;
    this.jumpBufferUntil=0;this.coyoteUntil=0;this.jumpPhase=null;
    this.resetHeroLean();this.hero.setVelocityX(0);
    this.showDashHint("");
    playSfx("magicStart");
  },
  /* 星星落在哪裡：前方最近的敵人（含 Boss）；前面沒人就落在固定距離 */
  starAim(face,b){
    const [near,far]=STARFALL.reach;let best=Infinity,foe=null;
    for(const m of this.foes()){
      if(!m?.body?.enable||m.getData("dead")||m.isBossLetter||m.eliteBolt)continue;
      const d=(m.body.center.x-b.center.x)*face;
      if(d>-20&&d<far+110&&Math.abs(m.body.bottom-b.bottom)<190&&d<best){best=d;foe=m}
    }
    return {foe,d:foe?Phaser.Math.Clamp(best,near,far):STARFALL.near,floor:foe?this.starFloor(foe.body.center.x,foe.body.bottom-10):null}; /* 敵人在高台上，星星就落在那一層 */
  },
  /* 星星落地的高度：站在高台上往外放，超出高台的星會落到下面的地板 */
  starFloor(x,foot){
    let floor=GROUND_Y;
    for(const p of this.ledges||[])if(foot<=p.top+2&&x>=p.x1-10&&x<=p.x2+10)floor=Math.min(floor,p.top);
    return floor;
  },
  prepareStars(cast,b){
    const {bolt,main}=STARFALL,{d:aim,floor}=this.starAim(cast.face,b);
    const star=(c,i,distance,at)=>{
      const x=b.center.x+cast.face*distance,hitStart=cast.release+at;
      const hit={magic:true,face:cast.face,originX:b.center.x,originY:floor??this.starFloor(x,b.bottom),startedAt:cast.start,
        stage:c===main?2:0,launched:true,barrier:true,starWave:i,big:c===main,hitSet:new Set(),spell:true,dmgMul:c.dmg,knock:c.knock,range:distance+c.rx,
        profile:{kind:"star",start:distance,lift:c.lift,rx:c.rx,ry:c.ry},hitStart,hitEnd:hitStart+170};
      this.setAttackBarrier(hit);
      return hit;
    };
    return [...[-46,40,-16,18].map((off,i)=>star(bolt,i,Math.max(70,aim+off),bolt.at+i*bolt.gap)),star(main,bolt.n,aim,main.at)];
  },
  launchMagic(cast){
    const b=this.hero.body,job=this.cfg.jobKey,face=cast.face;
    if(job==="builder"){
      this.launchQuake(face,b);
    }else if(job==="mechanic"){
      this.shadowBlink(face);
    }else{
      cast.stars=this.prepareStars(cast,b); /* 放出的當下再瞄一次，敵人在起手時走開也打得到 */
      this.attacks.push(...cast.stars);
      if(this.starShow)this.starShow.stars=cast.stars;
    }
    this.tutAdvance(2);
    playSfx("magic",{job});
  },
  /* 地裂起跳：蓄力下沉→躍起→最高點停頓→急速下砸（視覺抬升，物理身體不離地） */
  quakeLift(t,total=400){
    const own=this.motion?.quake;
    if(own?.isNew&&!own.lift)return 0;
    const r=total/400,k=(own?.isNew?own.lift:[[0,0],[90,-6],[200,44],[320,52],[372,28],[400,0]]).map(([a,b])=>[a*r,b]);
    for(let i=1;i<k.length;i++)if(t<=k[i][0])return Phaser.Math.Linear(k[i-1][1],k[i][1],(t-k[i-1][0])/(k[i][0]-k[i-1][0]));
    return 0;
  },
  /* v51 大地之鎚的揮擊弧：觸地那一刻，把空中後拉到砸落走過的鎚頭路徑一次補上（含躍起高度），之後淡出。 */
  quakeSwing(face,b){
    const m=this.motion?.quake,ev=m?.events;
    if(!m?.isNew||ev.swing===undefined)return;
    const starts=this.motionStarts(m),land=starts[ev.impact],now=this.time.now;
    this.clearTrail();
    const tr=this.trail=this.makeTrail();
    tr.quake=true;tr.stage=2;tr.atkSeq=this.atkSeq;
    const stopX=this.attackBarrier(b.center.x,b.bottom-70,face,60); /* 弧線與鎚頭殘影不畫過柵欄與橋中線 */
    const oy=b.bottom-120; /* 起跳到落地共用一個圓心，弧線才不會折一下 */
    for(let i=ev.swing;i<=ev.impact;i++){
      if(i===ev.impact-1)continue; /* 下撲那一格鎚子貼著身體，算進去弧線會凹一塊 */
      const at=i===ev.swing?starts[i+1]-1:starts[i],lift=this.quakeLift(at,land);
      const p=this.motionTip(m,i,b.center.x,b.bottom-lift,face,0),off=this.headOffset(m,i,face);
      if(p)tr.pts.unshift({x:p.x,y:p.y,t:now-(land-at)*.6,ox:b.center.x,oy,stopX,face,sweep:1,floor:b.bottom,hx:off[0],hy:off[1]});
    }
  },
  quakeSurface(x,y){
    const ledge=this.ledges.find(p=>Math.abs(y-p.top)<2&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)return [ledge.x1,ledge.x2];
    if(this.openField)return Math.abs(y-GROUND_Y)<2?this.quest?.groundSpan?.(x)??[this.worldL,this.worldW]:[x,x];
    const [bridgeLeft,bridgeRight]=DEMO.bridgeGap;
    if(Math.abs(y-GROUND_Y)>=2||x>bridgeLeft&&x<bridgeRight)return [x,x];
    const fence=this.fenceZone.body;
    if(x<fence.left)return [x<=bridgeLeft?0:bridgeRight, x<=bridgeLeft?bridgeLeft:fence.left];
    if(x<fence.right)return [x,x];
    return [fence.right,WORLD_W];
  },
  launchQuake(face,b){
    this.clearQuake();
    const x=b.center.x,y=b.bottom;
    const [left,right]=this.quakeSurface(x,y);
    const clamp=px=>Math.max(left,Math.min(right,px));
    const rear=clamp(x-face*80),front=clamp(x+face*(this.arm.tune?.quake||300));
    const qm=this.motion?.quake,qt=qm&&this.motionTip(qm,qm.events?.impact??0,x,y,face,0);
    const reachDx=qt?Phaser.Math.Clamp((qt.x-x)*face,30,140):this.cfg.sheet.endsWith("-m")?68:57;
    const impact=clamp(x+face*reachDx);
    const edges=[Math.min(rear,front),Math.max(rear,front)];
    const depth=y<GROUND_Y-2?25:40; /* 站在石台上，裂紋不往下穿出太多 */
    const bound=px=>Phaser.Math.Clamp(px,...edges);
    const offset=(dx,dy)=>({x:bound(impact+dx),y:Math.min(depth,dy)});
    const pit=[[-53,12],[-39,4],[-25,5],[-17,1],[5,4],[16,0],[23,6],[43,6],[52,13],
      [39,18],[30,25],[13,24],[2,31],[-14,25],[-30,28],[-42,20]].map(([dx,dy])=>offset(dx,dy));
    const slabs=[
      [-46,12,18,-1],[-33,21,23,-1],[-17,28,21,1],[7,28,24,-1],[27,24,18,1],[40,15,21,1],[18,10,19,1]
    ].map(([dx,y,w,dir])=>({x:bound(impact+dx),y:Math.min(depth-2,y),w,dir,start:0}));
    const paths=[];
    for(const end of [front,rear]){
      const length=Math.abs(end-impact),dir=Math.sign(end-impact);
      if(length<1)continue;
      const n=Math.ceil(length/24),branchEvery=Math.max(2,Math.round(n/4));
      const main=[{x:impact,y:12,w:17}];
      for(let i=1;i<=n;i++){
        const t=i/n,px=Phaser.Math.Linear(impact,end,t);
        const py=11+(i%2?1:-1)*Phaser.Math.Between(3,8)+t*6;
        const w=Phaser.Math.Linear(15,2.5,t);
        main.push({x:px,y:py,w});
        if(i%branchEvery===1&&i<n){
          const bx=bound(px+dir*Phaser.Math.Between(14,32)),y2=Phaser.Math.Between(depth-9,depth-2);
          paths.push({start:t*.7,points:[
            {x:px,y:py,w:Phaser.Math.Between(6,10)},
            {x:bound(Phaser.Math.Linear(px,bx,.55)-dir*5),y:Math.min(y2-3,py+8),w:5.5},
            {x:Phaser.Math.Linear(px,bx,.70),y:y2-3,w:3},
            {x:bx,y:y2,w:1.5}
          ]});
        }
        if(i%3===0&&i<n)slabs.push({x:px,y:py+4,w:Phaser.Math.Between(11,19),dir,start:t*.83});
      }
      paths.unshift({start:0,points:main});
    }
    const shards=Array.from({length:18},(_,i)=>({
      x:Phaser.Math.Between(-26,26),vx:Phaser.Math.Between(-154,154),vy:Phaser.Math.Between(128,265),
      size:Phaser.Math.Between(3,9),spin:Phaser.Math.FloatBetween(-8,9),
      color:[0x756960,0x9f9287,0x514a47,0xb3a49a][i%4]
    }));
    const dust=Array.from({length:12},(_,i)=>({
      dir:i%2?1:-1,pace:Phaser.Math.Between(60,190),width:Phaser.Math.Between(16,28),
      y:Phaser.Math.Between(2,16),delay:Phaser.Math.Between(0,90)
    }));
    this.quake={fx:this.add.graphics().setDepth(7).setPosition(0,y),debris:this.add.graphics().setDepth(9).setPosition(impact,y),
      paths,pit,slabs,shards,dust,start:null,edges,depth,art:this.quakeRocks(impact,front,face,edges,y)};
    const hit={hitSet:new Set(),face,originX:x,dmgMul:7,knock:125,stage:0,quake:true,spell:true};
    /* 傷害與震動等凍結結束、裂痕開始延伸時才結算 */
    this.quake.pending={hit,touches:target=>{
      const body=target.body;
      const min=body?.left??target.x,max=body?.right??target.x;
      const height=target===this.boss?130:95;
      return edges[0]<edges[1]&&max>edges[0]&&min<edges[1]&&
        (body?.top??target.y-36)<=y&&(body?.bottom??target.y)>=y-height;
    }};
    /* 觸地停格由場景時鐘管理；停格結束才結算傷害並讓裂縫開始延伸 */
    this.quakeSwing(face,b);
    const frozen=this.beginQuakeFreeze(60);
    if(!frozen)this.quake.start=this.time.now;
  },
  /* v75 岩脈：鎚頭落點往前一根接一根頂出岩柱（越遠越晚、中段最高），碎石拋起後落地，塵土貼地往兩邊捲。
     岩柱用裁切「從地面長出來」，不是放大淡入；全部限制在裂縫範圍內，不越過柵欄與橋緣。 */
  quakeRocks(impact,front,face,edges,y){
    if(!["rock","chunk","dust"].every(k=>this.textures.exists("fx-quake-"+k)))return null;
    const art={all:[],rocks:[],chunks:[],puffs:[],edges,y,face},span=Math.abs(front-impact);
    const n=Math.max(1,Math.round(span/44));
    for(let i=0;i<n;i++){
      const t=n>1?i/(n-1):0,x=impact+face*(26+(span-54)*t+(i%2?4:-4)),h=(86+46*Math.sin(Math.PI*(.16+.7*t)))*(i%2?.74:1);
      this.addQuakeRock(art,x,h,Math.abs(x-impact)*.5,[1,2,3,0][i%4],i%2?8.5:8.4);
    }
    if(!art.rocks.length)this.addQuakeRock(art,Phaser.Math.Clamp(impact,edges[0]+22,edges[1]-22),72,0,1,8.4); /* 貼著橋緣或高台邊：至少頂出一根 */
    const count=this.fxReduced?0:16;
    for(let i=0;i<count;i++){
      const far=i%3?0:Phaser.Math.FloatBetween(.2,.85),x=impact+face*span*far;
      const img=this.add.image(x,y,"fx-quake-chunk",i%8).setDepth(i%4?10.4:8.8).setVisible(false);
      art.all.push(img);
      art.chunks.push({img,x,delay:far*span*.5,vx:Phaser.Math.Between(-150,190)*face,vy:Phaser.Math.Between(190,400),spin:Phaser.Math.FloatBetween(-7,7),scale:Phaser.Math.FloatBetween(.09,.24)});
    }
    for(const [dir,delay,w] of this.fxReduced?[[face,0,130]]:[[1,0,150],[-1,0,140],[face,70,190],[face,150,170]]){
      const back=delay?impact+face*span*(delay/170)*.7:impact,pad=Math.min(20,(edges[1]-edges[0])/2),x=Phaser.Math.Clamp(back,edges[0]+pad,edges[1]-pad);
      const img=this.add.image(x,y+5,"fx-quake-dust",art.puffs.length%4).setOrigin(.5,1).setDepth(delay?8.3:10.3).setFlipX(dir<0).setVisible(false);
      art.all.push(img);art.puffs.push({img,x,dir,delay,w});
    }
    return art;
  },
  addQuakeRock(art,x,h,delay,frame,depth){
    const half=h*.29; /* 圖格四周有留白，岩石本體約占七成寬 */
    if(x-half<art.edges[0]||x+half>art.edges[1])return;
    const img=this.add.image(x,art.y+4,"fx-quake-rock",frame).setOrigin(.5,0).setDepth(depth).setFlipX(art.face<0).setVisible(false);
    art.all.push(img);art.rocks.push({img,h,delay});
  },
  /* 被震到的地面敵人腳下同一刻頂出一根，看得出是被地面撞飛的 */
  quakeUnder(hit){
    const art=this.quake?.art;
    if(!art)return;
    for(const target of [...hit.hitSet].slice(0,6)){
      const x=target.body?target.body.center.x:target.x;
      for(const r of art.rocks)if(Math.abs(r.img.x-x)<34)r.delay=0;
      if(!art.rocks.some(r=>Math.abs(r.img.x-x)<34))this.addQuakeRock(art,x,72,0,1,8.5);
    }
  },
  drawQuakeRocks(q,age){
    const a=q.art,reduced=this.fxReduced;
    for(const r of a.rocks){
      const t=age-r.delay,out=reduced?760:720+r.delay*.6;
      if(t<0&&!reduced)continue;
      let k=reduced?1:t<80?1.1*Math.sin(t/80*Math.PI/2):t<150?1.1-.1*(t-80)/70:1;
      if(t>out)k=Math.max(0,1-((t-out)/320)**2);
      const s=r.h/320,shown=Math.min(1,k);
      r.img.setVisible(k>.02).setScale(s,s*Math.max(1,k)).setCrop(0,0,256,320*shown).setY(a.y+4-r.h*k);
      if(reduced)r.img.setAlpha(t>out?k:1);
    }
    for(const c of a.chunks){
      const t=(age-c.delay)/1000;
      if(t<0)continue;
      const land=c.vy/460,k=Math.min(t,land),fade=Math.max(0,1-Math.max(0,t-land)/.35),x=Phaser.Math.Clamp(c.x+c.vx*k,...a.edges);
      c.img.setVisible(fade>0).setPosition(x,a.y+1-c.vy*k+460*k*k).setRotation(c.spin*k).setScale(c.scale).setAlpha(fade);
    }
    for(const p of a.puffs){
      const t=(age-p.delay)/620;
      p.img.setVisible(t>=0&&t<1);
      if(t<0||t>=1)continue;
      const w=p.w*(.55+.6*Math.sqrt(t));
      p.img.setPosition(Phaser.Math.Clamp(p.x+p.dir*46*Math.sqrt(t),...a.edges),a.y+6).setScale(w/384).setAlpha((p.delay?.85:.62)*Math.min(1,(1-t)*1.7));
    }
  },
  updateQuake(time){
    const q=this.quake;
    if(!q)return;
    if(q.start==null)return; /* 凍結中：傷害與裂痕都還沒開始 */
    const age=Math.max(0,time-q.start);
    if(q.pending){
      const {hit,touches}=q.pending;
      q.pending=null;
      this.hitAttackTargets(hit,touches);
      this.quakeUnder(hit);
      this.fxShake(260,.011);
    }
    const progress=this.fxReduced?1:Math.min(1,age/180);
    if(age>=1500){this.clearQuake();return}
    if(q.art)this.drawQuakeRocks(q,age);
    q.fx.setAlpha(1-Math.max(0,age-1200)/300);
    if(!q.groundDone){
      this.drawQuakeGround(q,progress);
      q.groundDone=progress===1;
    }
    const air=q.debris;
    if(this.fxReduced||age>680){
      if(q.debrisDrawn)air.clear();
      q.debrisDrawn=false;
      return;
    }
    air.clear();
    q.debrisDrawn=true;
    if(q.art)return;
    for(const s of q.dust){
      if(age<s.delay)continue;
      const t=(age-s.delay)/680,x=s.dir*(10+s.pace*t),w=s.width*(.6+t);
      const y=4-Math.sin(Math.PI*t)*s.y;
      air.fillStyle(t<.36?0x9c8e82:0x70645d,.19*(1-t)**2).fillPoints([
        {x:x-w,y:y+2},{x:x-w*.66,y:y-4},{x:x-w*.14,y:y-7},{x:x+w*.48,y:y-5},
        {x:x+w,y:y},{x:x+w*.43,y:y+4},{x:x-w*.53,y:y+5}
      ],true);
    }
    const t=age/1000;
    for(const s of q.shards){
      const y=6-s.vy*t+485*t*t,x=s.x+s.vx*t;
      if(y>9)continue;
      const a=s.spin*t,w=s.size;
      const c=Math.cos(a),d=Math.sin(a);
      const corners=[[-.58,.48],[-.42,-.31],[.21,-.62],[.61,-.24],[.49,.44]];
      const points=corners.map(([px,py])=>({x:x+w*(c*px-d*py),y:y+w*(d*px+c*py)}));
      air.fillStyle(s.color,.96).fillPoints(points,true);
      air.lineStyle(1,0xc0b2a6,.74).strokePoints(points.slice(1,3),false);
    }
  },
  drawQuakeGround(q,progress){
    const g=q.fx,lerp=Phaser.Math.Linear;
    g.clear();
    const vertex=(x,y)=>({x:Phaser.Math.Clamp(x,...q.edges),y:Phaser.Math.Clamp(y,0,q.depth)});
    for(const {start,points} of q.paths){
      const length=(points.length-1)*Math.max(0,(progress-start)/(1-start));
      for(let i=0;i<Math.ceil(length);i++){
        const p=points[i],next=points[i+1],t=Math.min(1,length-i);
        const x=lerp(p.x,next.x,t),y=lerp(p.y,next.y,t),w=lerp(p.w,next.w,t);
        const a=vertex(p.x,p.y-p.w*.48),b=vertex(x,y-w*.48);
        const c=vertex(x,y+w*.52),d=vertex(p.x,p.y+p.w*.52);
        g.fillStyle(0x0a0608,q.art?.86:1).fillPoints([a,b,c,d],true);
        if(q.art){if(start===0)g.lineStyle(1.2,0xb8642c,.5*(1-i/points.length)).lineBetween(p.x,p.y,x,y);continue} /* 手繪岩柱蓋在上面，裂縫只留暗溝和一點餘光 */
        g.lineStyle(start===0?2.2:1.5,0xb3a696,.81).lineBetween(a.x,a.y,b.x,b.y);
        g.lineStyle(start===0?1.6:1.1,0xc37643,.66).lineBetween(p.x,Math.min(q.depth,p.y+p.w*.26),x,Math.min(q.depth,y+w*.26));
      }
    }
    g.fillStyle(0x080608,q.art?.9:1).fillPoints(q.pit,true);
    if(q.art)return;
    g.lineStyle(2,0x8d8075,.82).strokePoints(q.pit.slice(0,9),false);
    g.lineStyle(1.6,0xb85d33,.65).strokePoints(q.pit.slice(9,15),false);
    for(const s of q.slabs){
      if(progress<s.start)continue;
      const lift=this.fxReduced?6:3+6*Math.min(1,(progress-s.start)*2+.25);
      const a=vertex(s.x-s.w*.52,s.y-lift*s.dir),b=vertex(s.x+s.w*.39,s.y-lift*(1-s.dir)*.65);
      const c=vertex(s.x+s.w*.54,s.y+3),d=vertex(s.x-s.w*.31,s.y+5);
      const e=vertex(d.x,d.y+5),f=vertex(c.x,c.y+5);
      g.fillStyle(0x352d2c).fillPoints([d,c,f,e],true);
      g.fillStyle(0x857b71).fillPoints([a,b,c,d],true);
      g.lineStyle(1.4,0xc2b7a7,.88).lineBetween(a.x,a.y,b.x,b.y);
    }
  },
  clearQuake(){
    if(this.quakeFreeze){this.quakeFreeze=null;if(!this.fxFrozen){this.physics?.world?.resume();this.anims?.resumeAll()}}
    this.quake?.fx.destroy();this.quake?.debris.destroy();this.quake?.art?.all.forEach(o=>o.destroy());
    this.quake=null;
  },
  /* 瞬殺：瞬間穿過前方一整段，路徑上每個敵人都吃一次高傷害斬擊，落地後短暫無敵。 */
  shadowBlink(face){
    const x0=this.hero.x,y0=this.hero.body.center.y,now=this.time.now;
    const dist=this.limitDash(face*BLINK_DISTANCE);
    const lo=Math.min(x0,x0+dist)-28,hi=Math.max(x0,x0+dist)+28;
    const hit={hitSet:new Set(),face,originX:x0,dmgMul:4.9,knock:300,stage:2,spell:true,ultimate:true,blink:true};
    this.hitAttackTargets(hit,target=>{
      const cx=target.body?target.body.center.x:target.x;
      const cy=target.body?target.body.center.y:target.y-24;
      return cx>=lo&&cx<=hi&&Math.abs(cy-y0)<(target===this.boss?150:115);
    });
    const struck=[...hit.hitSet].sort((a,b)=>(a.body?0:1)-(b.body?0:1)); /* 名額先給敵人，燭台排後面 */
    for(const target of struck){
      this.fxSlashMark(target.x,blinkChest(target),face,target);
    }
    this.fxBlinkCut(x0,x0+dist,this.hero.body.bottom-70,!struck.some(t=>t.body||t.isBossLetter));
    this.hero.setPosition(x0+dist,this.hero.y);
    this.hero.setVelocityX(0);
    this.syncHeroBody();
    this.invulnUntil=Math.max(this.invulnUntil,now+320);
    if(this.arm.fx==="phantom")this.empowerUp("phantom");
    this.updateBlinkFx(); /* 第一道斬弧與傷害、停格、命中聲同一幀畫出來 */
  },
  /* 起手：只壓暗背景與怪（主角在上層，保持亮）。 */
  openBlinkFx(cast){
    this.clearBlinkFx();
    const q=this.blinkFx={cast,start:this.time.now,at:null,marks:[],trace:null,mid:[],dim:null,g:null,glow:null};
    if(!this.fxReduced)q.dim=this.add.rectangle(585,270,1400,700,0x07030c).setScrollFactor(0).setDepth(9.5).setAlpha(0).setName("blink-dim");
    return q;
  },
  /* 命中那一刻開始計時；沒有經過起手（直接呼叫）也補得起來 */
  blinkStage(){
    const now=this.time.now;
    let q=this.blinkFx;
    if(!q||q.at!==null&&q.at!==now)q=this.openBlinkFx(null);
    if(q.at===null){
      q.at=now;
      q.glow=this.add.graphics().setDepth(13.9).setBlendMode(Phaser.BlendModes.ADD).setName("blink-glow");
      q.g=this.add.graphics().setDepth(14).setName("blink-cut");
    }
    return q;
  },
  clearBlinkFx(){
    const q=this.blinkFx;
    if(!q)return;
    this.blinkFx=null;
    q.dim?.destroy();q.g?.destroy();q.glow?.destroy();
  },
  fxSlashMark(x,y,face,target){
    const q=this.blinkStage();
    if(q.marks.length>=BLINK_FX.maxMarks)return;
    q.marks.push({x,y,face,target:target||null,seed:q.marks.length,
      size:target&&target===this.boss?1.35:target&&!target.body&&!target.isBossLetter?.7:1}); /* 守衛大一號、燭台小一號 */
  },
  fxBlinkCut(from,to,y,missed){
    const q=this.blinkStage(),span=to-from,face=Math.sign(span)||this.face,still=Math.abs(span)<8; /* 貼牆放不出距離：不畫光痕，月牙改斬在身前 */
    if(!still)q.trace={x0:from-face*26,y0:y+9,x1:to+face*46,y1:y-9};
    if(!missed)return;
    const at=k=>from+(still?face*(30+90*k):span*k);
    q.mid=[{x:at(.4),y:y+2,face,at:0,ang:-28,len:176,w:14,bend:.17},{x:at(.7),y:y-6,face,at:60,ang:42,len:210,w:18,bend:-.17}];
  },
  /* 月牙：沿弦放樣，內外兩條弧在兩端收尖、中段最厚。u0～u1 是目前畫出來的那一段（揮出、收掉用）。 */
  blinkCrescent(g,cx,cy,face,ang,len,bend,width,color,alpha,u0=0,u1=1,shift=0){
    if(alpha<=.01||width<=.2||u1-u0<.04)return;
    const c=Math.cos(ang),sn=Math.sin(ang),dir=Math.sign(bend)||1,outer=[],inner=[],n=14;
    const at=(along,off)=>({x:cx+face*(along*c-off*sn),y:cy+along*sn+off*c});
    for(let i=0;i<=n;i++){
      const k=i/n,u=u0+(u1-u0)*k,taper=Math.pow(Math.max(0,Math.sin(Math.PI*k)),1.15),
        spine=bend*len*(Math.sin(Math.PI*u)-.62)+dir*width*shift*taper,along=(u-.5)*len;
      outer.push(at(along,spine+dir*width*.5*taper));
      if(i>0&&i<n)inner.push(at(along,spine-dir*width*.5*taper));
    }
    g.fillStyle(color,alpha).fillPoints(outer.concat(inner.reverse()),true);
  },
  /* 一道斬弧：深紅外緣、金橘中層、近白光芯；t＝出現後經過的時間，gone＝開始收掉後的進度 */
  blinkArc(q,x,y,face,ang,len,bend,width,t,gone){
    if(t<0||gone>=1)return;
    const grow=Math.min(1,.7+t/30*.3),tail=gone*.9,
      pop=1+Math.max(0,1-t/45)*.3,w=width*pop*(1-gone*.62),a=1-gone*gone;
    this.blinkCrescent(q.glow,x,y,face,ang,len*1.04,bend,w*2.1,0x9a1022,.34*a,tail,grow,.02);
    this.blinkCrescent(q.g,x,y,face,ang,len,bend,w,0x8c0c1e,.95*a,tail,grow);
    this.blinkCrescent(q.g,x,y,face,ang,len*.94,bend,w*.6,0xff8a24,a,tail,grow,.16);
    this.blinkCrescent(q.g,x,y,face,ang,len*.86,bend,w*.25,0xfff0da,a,tail,grow,.62);
  },
  /* 橫貫光痕：兩端收尖的細線，亮頭由起點掃到終點，尾端隨後收掉 */
  blinkTrace(q,t){
    const l=q.trace;
    if(!l||t>=170)return;
    const head=Math.min(1,.55+t/32*.45),tail=Phaser.Math.Clamp((t-45)/125,0,1),fade=1-Phaser.Math.Clamp((t-100)/70,0,1);
    const line=(g,half,color,alpha)=>{
      const dx=l.x1-l.x0,dy=l.y1-l.y0,d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d,up=[],down=[];
      for(let i=0;i<=10;i++){
        const k=i/10,u=tail+(head-tail)*k,w=half*Math.pow(Math.max(0,Math.sin(Math.PI*k)),.7),x=l.x0+dx*u,y=l.y0+dy*u;
        up.push({x:x+nx*w,y:y+ny*w});
        if(i>0&&i<10)down.push({x:x-nx*w,y:y-ny*w});
      }
      g.fillStyle(color,alpha*fade).fillPoints(up.concat(down.reverse()),true);
    };
    if(head-tail<.04||fade<=.01)return;
    line(q.glow,7.5,0xb0182a,.5);
    line(q.g,3.2,0xff9a34,.9);
    line(q.g,1.6,0xfff6e8,1);
  },
  /* 收勢：斬弧碎成血紅與金色的細火星，往下飄落 */
  blinkEmbers(q,m,t){
    const age=t-BLINK_FX.shatter;
    if(age<0)return;
    const sec=age/1000,fade=1-Phaser.Math.Clamp((age-70)/(BLINK_FX.end-BLINK_FX.shatter-70),0,1);
    for(let i=0;i<BLINK_FX.embers;i++){
      const r=(i*.618+m.seed*.31)%1,r2=(i*.377+m.seed*.73)%1,
        vx=(r-.5)*360,vy=-120+r2*150,x=m.x+(r-.5)*150*m.size+vx*sec,y=m.y+(r2-.6)*96*m.size+vy*sec+330*sec*sec,
        size=(1.5+(i%3)*.55)*(1-sec*.9);
      if(size<=.2)continue;
      const fall=vy+660*sec,v=Math.hypot(vx,fall)||1,ux=vx/v,uy=fall/v,tail=size*(5+v/50); /* 順著飛行方向拉成細火星，不是紙屑 */
      q.g.fillStyle(i%2?0xffb648:0xd8203a,fade).fillPoints([
        {x:x+ux*size*2,y:y+uy*size*2},{x:x-uy*size,y:y+ux*size},{x:x-ux*tail,y:y-uy*tail},{x:x+uy*size,y:y-ux*size}
      ],true);
    }
  },
  updateBlinkFx(){
    const q=this.blinkFx;
    if(!q)return;
    const now=this.time.now,F=BLINK_FX,reduced=this.fxReduced;
    if(q.at===null){
      if(this.cast!==q.cast){this.clearBlinkFx();return} /* 起手被打斷 */
      q.dim?.setAlpha(F.dim*Math.min(1,(now-q.start)/F.dimIn));
      return;
    }
    const t=now-q.at;
    if(t>=(reduced?F.reducedEnd:F.end)){this.clearBlinkFx();return}
    if(q.dim){
      q.dim.setAlpha(F.dim*(1-Phaser.Math.Clamp((t-F.dimHold)/F.dimOut,0,1)));
      if(t>=F.dimHold+F.dimOut){q.dim.destroy();q.dim=null}
    }
    q.g.clear();q.glow.clear();
    this.blinkTrace(q,t);
    const arcs=reduced?F.reducedArcs:F.arcs,/* 小弧一道接一道收掉，最後的大弧才不會被前面的蓋成一團 */
    gone=(at,big)=>Phaser.Math.Clamp((t-at-F.hold*(big?1.5:1))/F.close,0,1);
    for(const m of q.mid)this.blinkArc(q,m.x,m.y,m.face,m.ang*Math.PI/180,m.len,m.bend,m.w,t-m.at,gone(m.at,true));
    const wide=q.marks.length>2?.85:1; /* 一次斬到三隻以上：最後的大弧各短一點，不連成一片 */
    for(const m of q.marks){
      const tg=m.target;
      if(tg){ /* 跟著被打退的敵人走；倒下消失或突然跳走就留在原位播完 */
        const x=tg.x,y=blinkChest(tg);
        if(tg.active&&Math.hypot(x-m.x,y-m.y)<120){m.x=x;m.y=y}else m.target=null;
      }
      const flip=m.seed%2?-1:1; /* 相鄰兩隻上下翻面，不會長得一模一樣 */
      arcs.forEach(([at,deg,len,w,bend,dx,dy],i)=>{
        const big=i===arcs.length-1,vary=!big&&i>0,
          ang=flip*(deg+(vary?((m.seed+i)%3-1)*9:0))*Math.PI/180,when=at+(vary?(m.seed*7)%12:0),long=len*(big?wide:1);
        this.blinkArc(q,m.x+m.face*dx*m.size,m.y+(big?1:flip)*dy*m.size,m.face,ang,long*m.size,flip*bend,w*m.size,t-when,gone(when,big));
        if(big&&!reduced&&t>=when&&t<when+70)this.blinkFlash(q,m.x,m.y-4,m.size,1-(t-when)/70);
      });
      if(!reduced)this.blinkEmbers(q,m,t);
    }
    if(!reduced&&!q.marks.length)q.mid.forEach((m,i)=>this.blinkEmbers(q,{x:m.x,y:m.y,seed:i,size:1},t));
  },
  /* 最後一道斬下時的短白閃：長短交錯的尖芒，不是圓 */
  blinkFlash(q,x,y,size,k){
    const star=(long,short,color,alpha)=>q.glow.fillStyle(color,alpha).fillPoints(Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6-.3,r=(i%2?short:i%4?long*.55:long)*size*(.7+.3*k);
      return {x:x+Math.cos(a)*r,y:y+Math.sin(a)*r*.8};
    }),true);
    star(132,22,0xffb45a,.6*k);
    star(84,22,0xfff2e4,.95*k);
  },
  /* 扳手上的寒光與收勢餘光用的小刃形 */
  blinkBlade(g,x0,y0,x1,y1,bend,width){
    const p=(x,y)=>({x,y});
    const x=(x0+x1)/2,y=(y0+y1)/2-bend;
    for(const [w,color,alpha] of [[width,0x8c0c1e,.75],[width*.58,0xff8a24,.95],[width*.19,0xfff0da,1]]){
      g.fillStyle(color,alpha).fillPoints([
        p(x0,y0),p(x,y-w),p(x1,y1),p(x,y+w*.44)
      ],true);
    }
  },
  blinkGlint(g,x,y,size,alpha=1){
    const star=(r,thin,color,a)=>g.fillStyle(color,a*alpha).fillPoints([
      {x,y:y-r*.62},{x:x+thin,y:y-thin},{x:x+r,y},{x:x+thin,y:y+thin},
      {x,y:y+r*.62},{x:x-thin,y:y+thin},{x:x-r,y},{x:x-thin,y:y-thin}
    ],true);
    star(size,size*.16,0xffb45a,.7);
    star(size*.7,size*.09,0xf2f4ff,1);
  },
  drawBlinkPose(cast,phase,progress,recovery){
    const {face,art}=cast,b=this.hero.body,g=this.actionFx.setPosition(0,0);
    const tip=art&&this.motionTip(art.motion,art.frame,b.center.x,b.bottom,face,0);
    const {x,y}=tip||{x:b.center.x-face*21,y:b.center.y-25};
    if(phase<2){ /* 起手：扳手尖端一點寒光 */
      const k=Phaser.Math.Clamp(progress,0,1);
      this.blinkBlade(g,x-face*19,y+13,x+face*16,y-12,4,2+2*k);
      this.blinkGlint(g,x,y,9+19*k);
    }else if(phase===3&&recovery<.9){ /* 收勢：扳手留一記餘光 */
      g.setAlpha(Phaser.Math.Clamp((.9-recovery)*3,0,1));
      this.blinkBlade(g,x-face*30,y+10,x+face*14,y-5,2,4);
      this.blinkGlint(g,x,y,17,.8);
    }
  },
  /* 地裂的統一場景時鐘：動作時間 cast.t 只在「沒凍結」時前進。長幀會被切成 觸地前 → 觸地 → 停格 → 停格後 逐段結算，
     落地姿勢、物理暫停、傷害與裂縫起點都由這一個時鐘決定，不會同一幀扣血了、物理卻才剛進停格。 */
  advanceQuakeClock(time){
    const last=this.quakeClockAt;
    this.quakeClockAt=time;
    let delta=last===undefined?0:Math.max(0,time-last);
    const cast=this.cast&&this.cast.t!==undefined?this.cast:null;
    for(let guard=0;guard<6;guard++){
      if(this.quakeFreeze){
        const use=Math.min(delta,this.quakeFreeze.left);
        this.quakeFreeze.left-=use;delta-=use;
        if(this.quakeFreeze.left>1e-6)break;
        this.endQuakeFreeze(time-delta);
        continue;
      }
      if(!cast||cast.landed){if(cast)cast.t+=delta;break}
      const use=Math.min(delta,cast.startup-cast.t);
      cast.t+=use;delta-=use;
      if(cast.t<cast.startup-1e-6)break;
      cast.t=cast.startup;cast.landed=cast.released=true;
      this.launchMagic(cast);
      if(!this.quakeFreeze&&this.quake&&this.quake.start==null)this.quake.start=time-delta;
    }
  },
  beginQuakeFreeze(ms){
    if(this.fxReduced||!(ms>0))return false;
    this.quakeFreeze={left:ms};
    this.physics?.world?.pause();this.anims?.pauseAll();
    return true;
  },
  endQuakeFreeze(startAt){
    this.quakeFreeze=null;
    if(!this.fxFrozen){this.physics?.world?.resume();this.anims?.resumeAll()}
    if(this.quake&&this.quake.start==null)this.quake.start=startAt;
  },
  updateMagicPose(time){
    const builder=this.cfg.jobKey==="builder";
    if(builder)this.advanceQuakeClock(time);
    const cast=this.cast;
    this.actionLift=0;
    if(!cast)return;
    if(builder&&cast.t!==undefined){
      if(cast.t>=cast.startup+cast.recover-1e-6&&!this.quakeFreeze){this.cast=null;this.actionLean=0;return}
      const quakeMotion=this.motion?.quake;
      this.actionLean=0;
      this.actionLift=cast.t<cast.startup?this.quakeLift(cast.t,cast.startup):0;
      if(quakeMotion){this.setHeroFrame(quakeMotion.key,quakeMotion.frame(this.motionFrameAt(quakeMotion,cast.t)));return}
      const phase=cast.t<cast.startup*.52?0:cast.t<cast.startup?1:2;
      if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,cast.spell.pose+phase);
      else if(!this.playHeroAnim("attack"))this.restoreHeroIdle();
      return;
    }
    const landed=time>=cast.release&&!cast.released;
    if(landed){
      cast.released=true;
      this.launchMagic(cast);
    }
    if(time>=cast.end&&!(landed&&builder)){this.cast=null;this.actionLean=0;return}
    const caster=!!this.starShow&&this.starShow.cast===cast;
    const progress=(time-cast.start)/cast.spell.startup;
    const recovery=(time-cast.release)/cast.spell.recover;
    const blink=this.cfg.jobKey==="mechanic";
    let phase=landed?2:progress<.52?0:progress<1?1:recovery<(builder?.72:blink?.25:.42)?2:3;
    if(caster&&time>=cast.release){ /* 法杖一路高舉，巨星墜下時才往下揮：看得出是她把星星拉下來的 */
      const t=time-cast.release,{at,fall}=STARFALL.main;
      phase=t<at-fall*.55?1:t<at+170?2:3;
    }
    this.actionLean=builder||blink?0:this.face*(phase===0?-.08:phase===1?-.13:phase===2?.16:.04);
    const art=cast.art=this.magicMotionPose(phase,recovery);
    if(art)this.setMotionFrame(art.motion,art.frame);
    else if(this.heroAttack2Sheet)this.setHeroFrame(this.heroAttack2Sheet,cast.spell.pose+phase);
    else if(phase<2&&this.heroJumpSheet)this.setJumpFrame(0);
    else if(!this.playHeroAnim("attack"))this.restoreHeroIdle();
    if(blink)this.drawBlinkPose(cast,phase,progress,recovery);
  },
  /* 步伐選格：先乘再除並加極小 epsilon，22～30 格每格等距，不因浮點誤差在邊界上少一格或重複一格 */
  runFrameAt(run,distance){return Math.max(0,Math.min(run.n-1,Math.floor(distance*run.n/run.stride+1e-9)))},
  magicMotionPose(phase,recovery){
    const caster=this.cfg.jobKey==="appraiser";
    const motion=this.motion?.[caster?"atk3":"atk2"];
    if(!motion?.isNew)return null;
    if(!caster&&motion.slash){ /* 匕首圖一下只有三格：蓄勢→橫掃到正前→收勢，最後收成接刀的低姿勢 */
      const end=this.motion?.atk3;
      if(phase===3&&recovery>=.78&&end?.isNew&&!end.sheets)return {motion:end,frame:end.n-1};
      return {motion,frame:Math.min(phase<2?0:phase-1,motion.n-1)}; /* 橫掃那一格跟命中同一刻出現 */
    }
    const release=motion.events?.release??2;
    const frames=caster?[0,release-1,release,motion.n-1]:[0,1,3,recovery<.78?0:motion.n-1];
    return {motion,frame:frames[phase]};
  },
  /* ===== v76 星落演出：天色壓暗 → 天頂展開星陣 → 四顆小星 → 巨星砸地。
     全部由場景時鐘推算，中斷（死亡、變身、進門）時 clearStarShow 一次收乾淨。 ===== */
  starImage(key,depth,frame=0){
    const real=this.textures.exists("fx-star-"+key),img=this.add.image(0,0,real?"fx-star-"+key:"arcane-light",real?frame:undefined);
    img.starArt=real;
    return img.setDepth(depth).setBlendMode(real&&key!=="sigil"?Phaser.BlendModes.NORMAL:Phaser.BlendModes.ADD).setVisible(false); /* 水晶要看得出實體，只有星陣與光暈用疊加 */
  },
  openStarShow(cast,b){
    this.clearStarShow();
    const {d:aim}=this.starAim(cast.face,b),{main}=STARFALL,cam=this.cameras.main;
    let x=b.center.x+cast.face*aim;
    const stop=this.attackBarrier(b.center.x,b.bottom-main.lift,cast.face,main.ry);
    if(stop!==undefined)x=stop-cast.face*Math.max((stop-x)*cast.face,235); /* 靠近柵欄、橋中線：星陣往法師這側挪，不展開到另一邊 */
    const q=this.starShow={cast,stars:null,spread:stop===undefined?.35:0,sparkAt:0,x,y:Math.max(cam.worldView.y+74,b.bottom-STARFALL.sky),foot:b.bottom,all:[],falls:[],booms:[],flash:0};
    const keep=o=>(q.all.push(o),o);
    /* 只壓暗背景與地板；角色和敵人在上層，仍看得清楚 */
    q.dim=keep(this.add.rectangle(585,270,1400,700,0x0b0322).setScrollFactor(0).setDepth(2.6).setAlpha(0));
    q.white=keep(this.add.rectangle(585,270,1400,700,0xe6d2ff).setScrollFactor(0).setDepth(2.7).setAlpha(0));
    q.halo=keep(this.add.image(q.x,q.y,"arcane-light").setDepth(2.8).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0));
    /* 星陣壓扁成從下方仰望的角度，裡面的圖自轉 */
    q.disc=this.starImage("sigil",3);q.disc.setVisible(true);
    q.inner=this.starImage("sigil",3);q.inner.setVisible(true);
    q.sky=keep(this.add.container(q.x,q.y,[q.disc,q.inner]).setDepth(3.2).setAlpha(0));
    q.ground=keep(this.add.image(0,0,"arcane-light").setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    q.staff=keep(this.add.graphics().setDepth(11).setBlendMode(Phaser.BlendModes.ADD));
  },
  clearStarShow(){
    const q=this.starShow;
    if(!q)return;
    this.starShow=null;
    q.all.forEach(o=>o.destroy());
  },
  staffTip(cast){
    this.syncHeroVisual();
    const v=this.heroVisual,art=this.cast===cast?cast.art:null,own=art&&v.texture.key===art.motion.key;
    const tip=own?art.motion.tip[art.frame]:v.texture.key===this.heroAttack2Sheet?STAR_CRYSTALS[this.cfg.sheet.slice(-1)][Math.min(1,Number(v.frame.name)||0)]:null;
    if(!tip)return {x:v.x+cast.face*30,y:v.y-60};
    const dx=(tip[0]-v.displayOriginX)*v.scaleX*cast.face,dy=(tip[1]-v.displayOriginY)*v.scaleY,c=Math.cos(v.rotation),s=Math.sin(v.rotation);
    return {x:v.x+dx*c-dy*s,y:v.y+dx*s+dy*c};
  },
  updateStarShow(time){
    const q=this.starShow;
    if(!q)return;
    const {cast}=q,{main,bolt,fade}=STARFALL,reduced=this.fxReduced,t=time-cast.release,rise=Phaser.Math.Clamp((time-cast.start)/cast.startup,0,1);
    const after=t-main.at,out=Phaser.Math.Clamp((after-120)/420,0,1);
    if(after>fade){this.clearStarShow();return}
    q.dim.setAlpha((reduced?.3:.62)*Math.min(1,rise*1.6)*(1-out));
    q.white.setAlpha(reduced||after<0?0:Math.max(0,.3*(1-after/80)));
    /* 星陣：先由小展開再緩緩轉動，巨星穿過之後散去 */
    const open=1-(1-rise)**3,gone=Phaser.Math.Clamp((t-main.at+main.fall*.5)/260,0,1),spin=reduced?0:(time-cast.start)/1000;
    const r=(reduced?1:.25+.75*open)*(1+gone*q.spread),tick=time-q.sparkAt>=15; /* 星屑按時間噴，120 Hz 螢幕不會多一倍 */
    if(tick)q.sparkAt=time;q.tick=tick;
    q.sky.setScale(r,r*.36).setAlpha(open*(1-gone));
    q.disc.setDisplaySize(470,470).setRotation(spin*.9);
    q.inner.setDisplaySize(265,265).setRotation(-spin*1.7).setAlpha(.8);
    const pulse=reduced?1:1+.08*Math.sin(time/45);
    q.halo.setDisplaySize(640*r*pulse,300*r*pulse).setAlpha(.8*open*(1-gone));
    /* 杖尖的光柱把星陣撐開；放出之後只留杖尖的亮點 */
    const g=q.staff.clear();
    if(this.cast===cast&&t<main.at+60){
      const p=this.staffTip(cast),beam=Phaser.Math.Clamp((rise-.45)/.4,0,1)*(1-Phaser.Math.Clamp((t-60)/240,0,1)),w=5+7*rise;
      if(beam>0)for(const [k,c,a] of [[1,STAR_VIOLET,.3],[.5,STAR_GOLD,.45],[.18,0xffffff,.9]])
        g.fillStyle(c,a*beam).fillPoints([{x:p.x-w*k*.5,y:p.y},{x:p.x+w*k*.5,y:p.y},{x:q.x+w*k*3,y:q.y},{x:q.x-w*k*3,y:q.y}],true);
      g.fillStyle(STAR_VIOLET,.32).fillCircle(p.x,p.y,9+9*rise);
      this.astralFlare(g,p.x,p.y,12+14*rise,18+22*rise,STAR_CORE,.95);
      if(!reduced&&tick&&rise<1&&Math.random()<.6){ /* 星屑往杖尖收攏 */
        const a=Math.random()*Math.PI*2,d=70+Math.random()*50;
        this.fxParticle({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,vx:-Math.cos(a)*d*3,vy:-Math.sin(a)*d*3,ttl:300,frame:1,tint:Math.random()<.4?STAR_GOLD:0xc79bff,scale:1.1,depth:12});
      }
    }
    if(q.stars)for(const hit of q.stars)this.drawStarFall(q,hit,time);
    for(const m of q.booms)this.drawStarBoom(m,time);
  },
  drawStarFall(q,hit,time){
    const c=hit.big?STARFALL.main:STARFALL.bolt,p=(time-hit.hitStart+c.fall)/c.fall,reduced=this.fxReduced;
    if(p<0||hit.boomed){hit.comet?.setVisible(false);if(hit.boomed&&hit.big)q.ground.setVisible(false);return}
    const shape=weaponAttackShape(hit,hit.hitStart),foot=hit.originY;
    if(!hit.comet){
      q.all.push(hit.comet=this.starImage("comet",hit.big?12.2:11.8,hit.big?0:1).setOrigin(.5,.88));
      if(hit.big)playSfx("stardive");
    }
    const k=reduced?1:Math.min(1,p)**(hit.big?1.9:1.4),sx=q.x+(hit.big?-hit.face*96:(hit.starWave-1.5)*74),sy=q.y-(hit.big?120:0);
    const x=sx+(shape.x-sx)*k,y=sy+(foot-6-sy)*k,h=hit.big?520*(.66+.34*k):180,w=hit.comet.starArt?h*.5:h*.34;
    hit.comet.setVisible(true).setPosition(x,y).setDisplaySize(w,h).setRotation(Math.atan2(foot-6-sy,shape.x-sx)-Math.PI/2).setAlpha(reduced?.8:Math.min(1,p*4));
    if(hit.big){ /* 落點先亮起來 */
      q.ground.setVisible(true).setPosition(shape.x,foot).setDisplaySize(shape.rx*(1.2+1.4*k),46+44*k).setAlpha(.25+.75*k);
      if(!reduced&&q.tick)for(let i=0;i<2;i++)this.fxParticle({x:x+Phaser.Math.Between(-34,34),y:y-Phaser.Math.Between(20,150),vx:Phaser.Math.Between(-60,60),vy:-Phaser.Math.Between(40,160),
        ttl:420,frame:i,tint:i?STAR_GOLD:0xc79bff,scale:1.5,shrink:1,depth:12});
    }
  },
  /* 星星觸地的那一刻：爆光、聲音、震動、停格 */
  starLand(hit){
    const q=this.starShow,shape=weaponAttackShape(hit,hit.hitStart),foot=hit.originY,now=this.time.now,reduced=this.fxReduced;
    playSfx("starfall",{big:hit.big});
    if(hit.big){
      this.fxShakeUntil=0;this.fxShake(420,.014);this.fxHitstop(120);
      if(this.bossFight)this.bossFight.lastShieldHit=-Infinity; /* 小星剛敲過護盾，巨星這一下仍要算數 */
    }
    if(!q)return;
    hit.comet?.setVisible(false);
    const room=hit.stopX===undefined?Infinity:Math.abs(hit.stopX-shape.x)*1.75; /* 靠近柵欄、橋中線時爆光跟著縮，不畫到另一邊 */
    const w=Math.min(hit.big?560:190,room),make=(key,depth,frame)=>{const i=this.starImage(key,depth,frame);q.all.push(i);return i};
    /* 爆光在敵人之上、主角之下：炸得再大也看得到法師 */
    const boom={at:now,x:shape.x,foot,w,big:hit.big,rx:Math.min(shape.rx,room/2),
      a:make("burst",hit.big?9.6:9.4,0).setOrigin(.5,.93),b:hit.big?make("burst",9.5,1).setOrigin(.5,.93).setFlipX(true):null,
      core:make("none",9.7),pillar:hit.big?make("none",9.3).setOrigin(.5,1):null,ring:this.add.graphics().setDepth(8.6).setBlendMode(Phaser.BlendModes.ADD).setPosition(shape.x,foot)};
    q.all.push(boom.ring);q.booms.push(boom);
    this.drawStarBoom(boom,now); /* 扣血的這一幀就看得到爆光，不晚一幀 */
    if(reduced)return;
    if(hit.big){
      this.fxBurst(shape.x,foot-12,{n:34,spread:2.7,speed:[180,640],grav:760,colors:[0xffffff,0xffe2a0,0xd9b0ff,0x9a5cff],ttl:[420,900],scale:1.7,shrink:1});
      this.fxBurst(shape.x,foot-30,{n:16,spread:3,speed:[30,150],grav:-70,colors:[0xffe2a0,0xc79bff],ttl:[700,1300],scale:1.1,shrink:.6});
    }else this.fxBurst(shape.x,foot-10,{n:7,spread:2.4,speed:[90,300],grav:620,colors:[0xffffff,0xffe2a0,0xc79bff],ttl:[220,460],scale:1.1,shrink:1});
  },
  drawStarBoom(m,time){
    const life=m.big?620:280,p=(time-m.at)/life,reduced=this.fxReduced;
    if(p>=1){[m.a,m.b,m.core,m.pillar].forEach(i=>i?.setVisible(false));m.ring.clear();return}
    const grow=reduced?1:1-(1-Math.min(1,p*2.4))**3,fade=p<.22?1:(1-(p-.22)/.78)**1.4,ratio=m.a.starArt?.75:.62;
    const w=m.w*(.5+.55*grow);
    m.a.setVisible(true).setPosition(m.x,m.foot+4).setDisplaySize(w,w*ratio*(m.big?1:.95)).setAlpha(fade*(reduced?.65:1));
    m.b?.setVisible(p>.06).setPosition(m.x,m.foot+4).setDisplaySize(w*1.06,w*ratio*(.7+.5*grow)).setAlpha(fade*.6);
    m.core.setVisible(true).setPosition(m.x,m.foot-m.w*.09).setDisplaySize(m.w*.8*(1-p*.6),m.w*.62*(1-p*.6)).setAlpha((1-p)**1.6);
    if(m.pillar)m.pillar.setVisible(true).setPosition(m.x,m.foot+70).setDisplaySize(170*(1-p*.75),760).setAlpha(.9*(1-p)**1.8);
    /* 貼地的衝擊波：兩圈粗光往外推，越遠越細 */
    const g=m.ring.clear();
    for(const [lag,color,width] of [[0,STAR_GOLD,m.big?16:7],[.14,STAR_VIOLET,m.big?22:9]]){
      const u=reduced?.8:Math.max(0,p*1.5-lag),r=m.rx*(1-(1-Math.min(1,u))**2.4),a=Math.max(0,1-u)**1.3;
      if(r>4&&a>0)g.lineStyle(width*a+1,color,.75*a).strokeEllipse(0,0,r*2,r*.36);
    }
  },
});
