/* BattleScene 的一部分（原本寫在 game-scene.js 的 class 裡）。要在 game-scene.js 之後、game-events.js 之前載入。
   本檔：近戰判定與刀光拖影。 */
"use strict";
if(BattleScene)Object.assign(BattleScene.prototype,{
  clearAttacks(){
    this.comboRestUntil=0;this.effortFx?.clear(); /* 受擊、變身、進答題都不帶著喘息 */
    this.attacks.forEach(hit=>hit.fx?.destroy());
    this.attacks.length=0;
    this.clearStarShow();this.clearChargeFx();this.clearBlinkFx();this.clearSlashes();
    this.attackSample=null;this.heroPath.length=0;
    this.meteors?.forEach(t=>this.dropMeteor(t));if(this.meteors)this.meteors.length=0;
    this.clearBoomerang();this.endLunge();
    if(this.trail){this.trail.pts.length=0;this.trail.g.clear();this.trail.heads?.forEach(h=>h.setVisible(false))} /* 死亡後 update 不再重畫，當場清掉 */
  },
  /* ===== v42 近戰：武器端座標、掃掠判定與可見外緣（氣壓環／風壓鞭）、拖影 ===== */
  motionStarts(motion){
    if(!motion.starts){
      let t=0;
      motion.starts=motion.ms.map(ms=>{const s=t;t+=ms;return s});
      motion.total=t;
    }
    return motion.starts;
  },
  motionFrameAt(motion,dt){
    const starts=this.motionStarts(motion);
    let i=0;
    while(i+1<starts.length&&dt+1e-4>=starts[i+1])i++; /* 容許浮點誤差（scene 時間是小數） */
    return i;
  },
  /* 第 i 格的武器端世界座標。與角色圖共用縮放、翻面、旋轉與原點：骨盆在 (x,foot)，素材 y 以虛擬地面線 footY 為 0。 */
  motionTip(motion,i,x,foot,face,tilt=this.heroTilt(),field="tip",squash=0){
    const t=motion[field]?.[i];
    if(!t)return null;
    const k=FORM_BODY["人"].display/(motion.statures?.[i]??motion.stature);
    const lx=face*(t[0]-motion.pivot[2*i])*k*(1+squash*.5);
    const ly=(t[1]-motion.pivot[2*i+1])*k*(1-squash),c=Math.cos(tilt),s=Math.sin(tilt);
    return {x:x+lx*c-ly*s,y:foot+lx*s+ly*c};
  },
  makeMeleeHit(stage,st,tm,motion,now){
    const b=this.hero.body,face=this.face,job=this.cfg.jobKey;
    const hit={melee:true,stage,seq:this.atkSeq,hitSet:new Set(),originX:b.center.x,originY:b.center.y,face,dmgMul:tm.dmgMul,knock:st.knock,
      job,impact:job==="builder"?"hammer":"wrench",ring:st.ring,motion,startedAt:now,hitStart:now+tm.hitStart,hitEnd:now+tm.hitEnd,
      sweep:st.sweep,range:st.ring.front+st.lunge[0],tipR:job==="builder"?17:10,trailFrom:now+tm.hitStart};
    if(job==="mechanic"&&motion?.slash){
      const n=this.attacks.filter(h=>h.melee&&h.seq===this.atkSeq).length;
      hit.slash=Array.isArray(motion.slash)?motion.slash[Math.min(n,1)]:motion.slash;
    }
    const t=motion&&this.motionTip(motion,this.motionFrameAt(motion,tm.hitStart),0,0,1,0);
    hit.contactFwd=t?t.x:70;
    hit.contactDy=t?t.y:-84; /* 相對地面線，往上為負：氣壓環從武器端高度長出來，再收斂到固定高度 */
    hit.stopX=this.attackBarrier(hit.originX,b.bottom-70,face,60);
    if(st.gust){
      /* 新圖以落點格為起點。回退到舊圖時，仍在出手窗內找前方的鎚頭。 */
      const tipAt=k=>motion&&this.motionTip(motion,k,0,0,1,0),g=st.gust;
      const impact=motion?.events?.impact;
      const starts=motion&&this.motionStarts(motion);
      let at=starts?.[impact]??g.at,i=motion?this.motionFrameAt(motion,at):0;
      if(motion&&impact===undefined){
        const cand=[];
        for(let k=i;k<motion.n&&(k===i||starts[k]<tm.hitEnd-60);k++)if(tipAt(k))cand.push(k);
        const far=Math.max(...cand.map(k=>tipAt(k).x));
        i=cand.find(k=>tipAt(k).x>=far*.8)??i;
        at=Math.max(at,starts[i]);
      }
      if(g.trail)hit.trailPose=g.trail; /* 弧線起點取蓄力尾端的鎚頭；光痕仍等命中窗開始才出現 */
      const e=tipAt(i)||{x:78,y:-84};
      hit.gust={at,fwd:e.x,dy:e.y,rough:Array.from({length:9},()=>Phaser.Math.FloatBetween(.65,1.25))};
    }
    return hit;
  },
  /* 時刻 tau 的近戰形狀：武器端、前一個取樣的武器端、武器柄起點與可見氣壓區（橢圓）。 */
  meleeShape(hit,tau,x,foot,prevTip){
    const m=hit.motion,dt=tau-hit.startedAt,face=hit.face;
    const tip=(m&&this.motionTip(m,this.motionFrameAt(m,dt),x,foot,face))||{x:x+face*70,y:foot-84};
    let ring=null,shape0=null;
    const gust=hit.gust,r=hit.ring,from=gust?hit.startedAt+gust.at:hit.hitStart,p=(tau-from)/(hit.hitEnd-from);
    if(gust){
      if(p>=-1e-6&&tau<=hit.hitEnd+1e-6)shape0=this.gustShape(hit,Phaser.Math.Clamp(p,0,1),x,foot);
    }else if(p>=0&&p<=1){
      const e=1-(1-Math.min(1,p/.65))**2;
      const rx=Phaser.Math.Linear(16,r.r,e);
      const frontEnd=Math.max(r.front,hit.contactFwd+r.r*.9);
      /* 前緣不得落在武器端後面：風痕根部永遠接在武器端，往前延伸到判定外緣 */
      const front=Math.max(Phaser.Math.Linear(hit.contactFwd+16,frontEnd,e),face*(tip.x-x)+10);
      let cx=x+face*(front-rx);
      if(hit.stopX!==undefined)cx=face>0?Math.min(cx,hit.stopX-rx):Math.max(cx,hit.stopX+rx);
      ring={cx,cy:r.cy==null?tip.y:foot+Phaser.Math.Linear(hit.contactDy,-r.cy,e),rx,ry:Phaser.Math.Linear(Math.min(10,r.ry),r.ry,e),p};
    }
    const clipX=px=>hit.stopX===undefined?px:face>0?Math.min(px,hit.stopX):Math.max(px,hit.stopX);
    tip.x=clipX(tip.x);
    const shape={tau,tip,prev:prevTip||tip,chest:{x,y:foot-70},ring:shape0?.ring||ring};
    shape.wind=shape0?shape0.wind:hit.slash?this.thiefWind(hit,shape):this.windGeometry(hit,shape);
    return shape;
  },
  /* 鎚頭接觸點下方的短塵爆，把塵土貼著地面向前推出。所有可見碎屑與塵團共用命中幾何。 */
  gustShape(hit,p,x,foot){
    const g=hit.gust,r=hit.ring,face=hit.face;
    if(g.world)({x,foot}=g.world);
    const e=1-(1-Math.min(1,p/.55))**2;
    const root=g.root||g,full=Math.max(r.front-g.fwd,18);
    const travel=Math.max(Phaser.Math.Linear(Math.min(24,full),full,e),Math.min(full,root.fwd-g.fwd+hit.tipR+1));
    const end=g.fwd+travel,front=x+face*end;
    const start=Math.min(root.fwd,end-8),headY=foot+root.dy;
    const edge=hit.stopX===undefined?front:face>0?Math.min(front,hit.stopX):Math.max(front,hit.stopX);
    const floorY=foot-2,cy=floorY-13,depth=(hit.stage===2?40:33)*(r.wide||1);
    const span=end-start,tick=Phaser.Math.Linear(10,depth,e);
    const point=(dx,y)=>({x:face>0?Math.min(x+dx,edge):Math.max(x-dx,edge),y:Math.min(y,foot+2)});
    const polys=[];
    const add=(kind,pts)=>{
      const xs=pts.map(v=>v.x),ys=pts.map(v=>v.y);
      const x0=Math.min(...xs),x1=Math.max(...xs);
      if(x1-x0>.5)polys.push({kind,pts,x0,x1,y0:Math.min(...ys),y1:Math.max(...ys)});
    };

    /* 從鎚頭包到落點，寬度集中在起點附近，沒有向空中延伸的長條。 */
    add("impact",this.smoothLoop([
      point(start-4,headY),point(start-10,Phaser.Math.Linear(headY,cy,.45)),point(start-5,floorY),
      point(start+Math.min(span,17),floorY),point(start+Math.min(span,24),cy-3),
      point(start+12,Phaser.Math.Linear(headY,cy,.52)),point(start+4,headY)
    ],2).map(q=>point(face*(q.x-x),q.y)));
    /* 鋸齒不規則的塵浪與內側較小的塵團，底部都貼著地面。 */
    const cloud=(from,to,scale,kind)=>{
      const top=[],bottom=[];
      for(let i=0;i<g.rough.length;i++){
        const u=i/(g.rough.length-1),f=Phaser.Math.Linear(from,to,u),dx=start+span*f;
        const height=Math.min(54,(11+tick*Math.sin(Math.PI*u)**.8)*g.rough[i])*scale;
        top.push(point(dx,floorY-height));
        bottom.unshift(point(dx,floorY-Math.sin(Math.PI*u)*3));
      }
      const outline=this.smoothLoop(top.concat(bottom),2);
      add(kind,outline.map(q=>point(face*(q.x-x),Math.max(floorY-54,q.y))));
    };
    cloud(0,1,1,"dust");
    cloud(.06,.92,.58,"dustCore");
    for(const [i,t] of [.18,.34,.49,.6,.74,.89].entries()){
      const dx=start+span*t,radius=2+g.rough[i]*2.5;
      const y=floorY-Phaser.Math.Linear(6,tick,t)*(.5+.4*g.rough[i]);
      add("grit",[point(dx-radius,y),point(dx,y-radius),point(dx+radius,y-1),point(dx+1,y+radius)]);
    }
    const rx=Math.min(r.r,span/2);
    return {ring:{cx:edge-face*rx,cy,rx,ry:tick,p},wind:{polys,front:edge}};
  },
  /* 封閉 Catmull-Rom：把控制點細分成圓滑輪廓 */
  smoothLoop(c,k){
    const n=c.length,out=[];
    for(let i=0;i<n;i++)for(let j=0;j<k;j++){
      const t=j/k,[a,b,d,e]=[c[(i+n-1)%n],c[i],c[(i+1)%n],c[(i+2)%n]];
      const h=(p0,p1,p2,p3)=>.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t*t*t);
      out.push({x:h(a.x,b.x,d.x,e.x),y:h(a.y,b.y,d.y,e.y)});
    }
    return out;
  },
  /* 矩形到線段（含掉幀補掃）與到橢圓的接觸；contact 回傳矩形上最靠近形狀的點，供命中特效定位。 */
  meleeTouches(shape,rect,r,contact){
    const along=(a,b,radius)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6));
      for(let i=0;i<=n;i++){
        const x=Phaser.Math.Linear(a.x,b.x,i/n),y=Phaser.Math.Linear(a.y,b.y,i/n);
        const px=Phaser.Math.Clamp(x,rect.left,rect.right),py=Phaser.Math.Clamp(y,rect.top,rect.bottom);
        if((px-x)**2+(py-y)**2<=radius*radius){contact.x=px;contact.y=py;return true}
      }
      return false;
    };
    if(along(shape.prev,shape.tip,r))return true;
    if(along(shape.chest,shape.tip,12))return true;
    if(shape.wind)for(const poly of shape.wind.polys){
      if(poly.x0!==undefined&&(poly.x1<rect.left||poly.x0>rect.right||poly.y1<rect.top||poly.y0>rect.bottom))continue;
      if(this.polyHitsRect(poly.pts,rect)){
        contact.x=Phaser.Math.Clamp(shape.wind.front,rect.left,rect.right);contact.y=Phaser.Math.Clamp(shape.ring.cy,rect.top,rect.bottom);
        return true;
      }
    }
    return false;
  },
  updateMelee(hit,time,hero,bodies,previous){
    const clip=Phaser.Math.Clamp,lerp=Phaser.Math.Linear,half=this.hero.body.halfHeight;
    const t0=Math.max(previous?.time??hit.startedAt,hit.startedAt),span=time-t0;
    const from=previous?.hero||{x:hit.originX,y:hit.originY};
    const path=this.heroPath,steps=path.length>>1;
    const at=tau=>{
      const f=span>0?clip((tau-t0)/span,0,1):1;
      if(steps<2)return {x:lerp(from.x,hero.x,f),foot:lerp(from.y,hero.y,f)+half};
      const k=Math.min(steps-1,Math.floor(f*steps)),r=f*steps-k; /* 第 k 步到第 k+1 步之間；最後一步以現在位置收尾 */
      const ax=k?path[2*k-2]:from.x,ay=k?path[2*k-1]:from.y,end=k===steps-1;
      return {x:lerp(ax,end?hero.x:path[2*k],r),foot:lerp(ay,end?hero.y:path[2*k+1],r)+half};
    };
    /* 軌跡：揮動期間每個更新取樣一次當下顯示格的武器端 */
    const trailTo=this.sweepUntil(hit);
    if(time>=hit.trailFrom&&time<=trailTo&&hit.job&&!hit.slash){
      const m=hit.motion,now=at(time),dt=time-hit.startedAt;
      if(m&&hit.job==="builder"&&!hit.trailSeeded){
        /* 首個畫面可能已跳到砸落格，先補記出手時的錘頭，弧線才會從過頭起點開始。 */
        const start=at(hit.trailFrom),frame=this.motionFrameAt(m,hit.trailPose??hit.trailFrom-hit.startedAt);
        const swing=m.isNew?m.events?.swing:undefined;
        if(swing!==undefined&&swing<frame)for(let k=swing;k<frame;k++){ /* v51 從背後的蓄力格補起，整道掄鎚弧一次出現 */
          const p=this.motionTip(m,k,start.x,start.foot,hit.face);
          if(p)this.trailAdd(hit,p,hit.trailFrom-(frame-k)*24,this.headOffset(m,k,hit.face));
        }
        const first=this.motionTip(m,frame,start.x,start.foot,hit.face);
        if(first)this.trailAdd(hit,first,hit.trailFrom,this.headOffset(m,frame,hit.face));
        hit.trailSeeded=true;
      }else if(m?.order&&!hit.trailSeeded){
        /* 重排過的動作（舊圖、空中）：命中窗一開就把前幾格走過的路補上，整道弧一次看得到（還在身後的不取，見 trailAdd） */
        hit.trailSeeded=true;
        const frame=this.motionFrameAt(m,dt);
        for(let k=Math.max(0,frame-2);k<frame;k++){
          const p=this.motionTip(m,k,now.x,now.foot,hit.face),t=time-(frame-k)*12,head=this.trail?.atkSeq===this.atkSeq&&this.trail.pts[0];
          if(p&&!(head&&head.t>=t))this.trailAdd(hit,p,t); /* 二連斬的第二下：不插到前一下的殘影後面 */
        }
      }
      const tip=(m&&this.motionTip(m,this.motionFrameAt(m,dt),now.x,now.foot,hit.face))||null;
      if(tip)this.trailAdd(hit,tip,time,this.headOffset(m,this.motionFrameAt(m,dt),hit.face));
    }
    if(hit.gust&&!hit.gust.world&&time>=hit.startedAt+hit.gust.at){
      const g=hit.gust,t=hit.motion&&this.motionTip(hit.motion,this.motionFrameAt(hit.motion,g.at),0,0,hit.face); /* 空中揮擊時身體會傾斜：根部取當下畫面上的鎚頭 */
      g.world=at(hit.startedAt+g.at);
      if(t)g.root={fwd:hit.face*t.x,dy:t.y};
    }
    const a=Math.max(t0,hit.hitStart),b=Math.min(time,hit.hitEnd);
    const shapes=[];
    if(time>=hit.hitStart&&b>=a&&(!previous||previous.time<=hit.hitEnd)){
      const taus=new Set([a,b]);
      const n=Math.max(1,Math.ceil((b-a)/8));
      for(let i=1;i<n;i++)taus.add(a+(b-a)*i/n);
      if(hit.motion)for(const s of this.motionStarts(hit.motion)){const tau=hit.startedAt+s;if(tau>a&&tau<b)taus.add(tau)}
      let prev=null;
      for(const tau of [...taus].sort((x,y)=>x-y)){
        const p=at(tau);
        if(!prev){
          /* 有完整蓄力格的揮擊：窗口前一刻鎚子還在背後，不能拿來當掃掠起點，否則會打到身後 */
          const own=hit.motion?.events?.swing!==undefined?Math.max(hit.hitStart,tau-1):tau-1,q=at(own);
          prev=this.meleeShape(hit,own,q.x,q.foot).tip;
        }
        const shape=this.meleeShape(hit,tau,p.x,p.foot,prev);
        prev=shape.tip;
        shapes.push(shape);
      }
    }
    if(shapes.length){
      const contact={};
      this.hitAttackTargets(hit,target=>{
        const rect=bodies.get(target);
        if(!rect)return false;
        const past=previous?.bodies.get(target)||rect;
        if(hit.stopX!==undefined){
          const edge=hit.face>0?"left":"right";
          if((rect[edge]-hit.stopX)*hit.face>=0&&(past[edge]-hit.stopX)*hit.face>=0)return false;
        }
        for(const shape of shapes){
          const f=span>0?clip((shape.tau-t0)/span,0,1):1;
          const box={left:lerp(past.left,rect.left,f),right:lerp(past.right,rect.right,f),
            top:lerp(past.top,rect.top,f),bottom:lerp(past.bottom,rect.bottom,f)};
          if(this.meleeTouches(shape,box,hit.tipR,contact)){this.meleeContact={x:contact.x,y:contact.y,tip:shape.tip};return true}
        }
        return false;
      });
      this.meleeEdge=shapes.at(-1);
    }
    /* 可見外緣＝判定外緣。長幀跨過出手窗尾端時，若畫面上還沒出現過完全展開的風痕，補畫一張完全展開的
       （判定已掃到那裡）；淡度至少一半，看得見。 */
    const late=time>hit.hitEnd,show=!late||!(hit.drawnP>=.65);
    if(time>=hit.hitStart&&show){
      const open=hit.gust?hit.startedAt+hit.gust.at:hit.hitStart;
      const tau=late?open+(hit.hitEnd-open)*.65:time,p=at(tau);
      const shape=(!late&&shapes.at(-1))||this.meleeShape(hit,tau,p.x,p.foot);
      if(late&&shape.ring){shape.catchup=true;shape.ring.p=Math.max(.5,hit.drawnP||0)} /* 不比上一張亮，淡出不回頭 */
      if(shape.ring)hit.drawnP=late?1:shape.ring.p;
      this.drawMeleeEdge(hit,shape);
      if(shape.wind?.polys.length)hit.fxAt=time;
    }
    if(!show)hit.fx?.destroy();
    return show||time<trailTo&&!!hit.job; /* 上撩的收勢比出手窗晚結束：判定已關閉，只留著記錄拖影 */
  },
  /* v42 修正：不畫任何封閉圓圈。戰士＝「鎚風」（從鎚頭沿揮擊方向推出的暖灰風痕與塵團），盜賊＝「甩動殘影」（兩條細銀灰線）。
     最前端一律夾在判定外緣（ring 前緣）上；根部接在該時刻的武器端座標。 */
  windGeometry(hit,shape){
    const r=shape.ring;
    if(!r)return null;
    const face=hit.face,R=shape.tip,front=r.cx+face*r.rx;
    const clamp=pts=>pts.map(p=>({x:face>0?Math.min(p.x,front):Math.max(p.x,front),y:p.y}));
    let dx=front-R.x,dy=r.cy-R.y,dist=Math.hypot(dx,dy);
    if(dist<4||dx*face<0){dx=face;dy=0;dist=Math.max(4,Math.abs(front-R.x))}
    return {polys:this.slashPolys(hit,shape,R,{x:R.x+dx,y:R.y+dy},dist,clamp),front};
  },
  /* v44 刺客第 1、2 段：貼身近戰「揮擊殘影」。沿扳手實際揮動方向，從扳手端畫一道短而柔的青藍弧形（兩端收尖的月牙），
     內側再一條更細的銀白弧線；弧線繞著肩膀向外微彎，末端剛好停在判定外緣（front）。不再畫兩道從手上射向遠方的斜長線／錐形。 */
  slashPolys(hit,shape,R,F,dist,clamp){
    const face=hit.face,C=shape.chest,rawLen=Math.max(4,dist);
    const dir={x:(F.x-R.x)/rawLen,y:(F.y-R.y)/rawLen};
    const isOld=!hit.motion?.isNew;
    /* v44 舊圖退回：一律將月牙弦長收斂至 54 px，使彎曲中心線總弧長嚴格 ≤ 58 px（新圖維持緊接扳手尖端 R） */
    const len=isOld?Math.min(rawLen,54):rawLen;
    const R0=isOld&&rawLen>len?{x:F.x-dir.x*len,y:F.y-dir.y*len}:R;
    let nx=-dir.y,ny=dir.x;
    const mx=(R0.x+F.x)/2-C.x,my=(R0.y+F.y)/2-C.y;
    if(nx*mx+ny*my<0){nx=-nx;ny=-ny} /* 弧線朝遠離肩膀的一側微彎 */
    const arc=(bulge,half,from)=>{
      const Q={x:(R0.x+F.x)/2+nx*bulge,y:(R0.y+F.y)/2+ny*bulge},A={x:Phaser.Math.Linear(R0.x,F.x,from),y:Phaser.Math.Linear(R0.y,F.y,from)};
      const P0={x:A.x+nx*bulge*from*.6,y:A.y+ny*bulge*from*.6},pts=[],steps=8,L=[],Rr=[];
      for(let i=0;i<=steps;i++){
        const u=i/steps,v=1-u;
        const x=v*v*P0.x+2*v*u*Q.x+u*u*F.x,y=v*v*P0.y+2*v*u*Q.y+u*u*F.y;
        const tx=2*v*(Q.x-P0.x)+2*u*(F.x-Q.x),ty=2*v*(Q.y-P0.y)+2*u*(F.y-Q.y),tl=Math.hypot(tx,ty)||1;
        const w=half*Math.sin(Math.PI*(.18+.82*u))*Math.min(1,len/60+.35);
        L.push({x:x-ty/tl*w,y:y+tx/tl*w});Rr.push({x:x+ty/tl*w,y:y-tx/tl*w});
      }
      return clamp([...L,...Rr.reverse()]);
    };
    return [{kind:"slash",pts:arc(Math.min(9,len*.14),hit.stage===1?6.5:5.5,0)}];
  },
  drawMeleeEdge(hit,shape){
    const g=hit.fx??=this.add.graphics().setDepth(hit.slash?9.2:11); /* 斬擊弧在人和匕首後面，不蓋住臉 */
    g.clear();
    const r=shape.ring,wind=shape.wind;
    if(!r||!wind)return;
    const fade=Math.max(.26,1-r.p)**1.08*(shape.catchup?.8:1);
    if(hit.slash){
      this.thiefPaint(g,wind.polys,fade);hit.edgeFront=wind.front;
      this.slashLast={full:wind.full,fade,at:this.time.now,seq:hit.seq,x:shape.chest.x,face:hit.face};
      return;
    }
    for(const poly of wind.polys){
      const [color,alpha]=MELEE_FX_TINTS[poly.kind];
      g.fillStyle(color,alpha*fade).fillPoints(poly.pts,true);
    }
    hit.edgeFront=wind.front;
  },
  /* 多邊形與矩形是否相交：頂點在矩形內、矩形角在多邊形內，或任一邊穿過矩形 */
  polyHitsRect(pts,rect){
    for(const p of pts)if(p.x>=rect.left&&p.x<=rect.right&&p.y>=rect.top&&p.y<=rect.bottom)return true;
    const inside=(x,y)=>{let c=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      if((pts[i].y>y)!==(pts[j].y>y)&&x<(pts[j].x-pts[i].x)*(y-pts[i].y)/(pts[j].y-pts[i].y)+pts[i].x)c=!c}return c};
    if(inside(rect.left,rect.top)||inside(rect.right,rect.top)||inside(rect.left,rect.bottom)||inside(rect.right,rect.bottom))return true;
    const ln=this._pl??=new Phaser.Geom.Line(),rc=this._pr??=new Phaser.Geom.Rectangle();
    rc.setTo(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      ln.setTo(pts[j].x,pts[j].y,pts[i].x,pts[i].y);
      if(Phaser.Geom.Intersects.LineToRectangle(ln,rc))return true;
    }
    return false;
  },
  /* ---- 拖影：沿武器端逐格實際座標內插的鈍頭條帶，畫在角色後方 ---- */
  /* 拖影記錄到什麼時候：戰士新圖記到揮擊的最後一格（上撩會一路掄到背後），收招的小幅回彈不記。 */
  sweepUntil(hit){
    const end=hit.motion?.isNew?hit.motion.events?.end:undefined;
    return end===undefined?hit.hitEnd+25:hit.startedAt+this.motionStarts(hit.motion)[end]+20;
  },
  /* 鎚頭中心相對武器端的位移：沿鎚柄往握點方向退 inset（男版武器端是尖端） */
  headOffset(motion,i,face){
    const inset=HAMMER_ASSETS[this.cfg.sheet]?.inset,t=inset&&motion?.tip?.[i],h=motion?.hand?.[i];
    if(!t||!h)return [0,0];
    const dx=h[0]-t[0],dy=h[1]-t[1],d=Math.hypot(dx,dy)||1;
    return [face*dx/d*inset,dy/d*inset];
  },
  trailAdd(hit,tip,time,off=[0,0]){
    const tr=this.trail??=this.makeTrail();
    const b=this.hero.body,fwd=hit.face*(tip.x-b.center.x);
    /* v49 新段／新攻擊重置軌跡；武器端還在臉部或後方時不取樣，避免拖影橫切角色臉部 */
    if(tr.atkSeq!==this.atkSeq||tr.stage!==hit.stage||tr.kind!==hit.job){
      tr.pts.length=0;tr.atkSeq=this.atkSeq;tr.quake=false;tr.stage=hit.stage;tr.kind=hit.job;
    }
    /* 僅對架構師過濾臉部後方取樣；戰士保留完整揮鎚軌跡以確保拖影前緣緊貼鎚頭（≤8px） */
    if(hit.job!=="builder"&&fwd<26)return;
    const last=tr.pts[0];
    if(last&&Math.hypot(last.x-tip.x,last.y-tip.y)<.5)return;
    /* 以各職業實際肩膀高度當圓心補弧，避免弧線向上穿過臉部 */
    const shoulderY=b.bottom-(hit.job==="builder"?95:108);
    tr.pts.unshift({x:tip.x,y:tip.y,t:time,ox:b.center.x,oy:shoulderY,stopX:hit.stopX,face:hit.face,
      sweep:hit.sweep,floor:b.bottom,hx:off[0],hy:off[1]});
  },
  makeTrail(){return {g:this.add.graphics().setDepth(9),pts:[],kind:"builder"}},
  drawTrail(time){
    const tr=this.trail;
    if(!tr)return;
    const builder=tr.kind==="builder",life=tr.quake?300:builder?165:105,W=builder?(tr.quake?48:42):20;
    const live=tr.quake?!this.dead&&!this.ended:tr.atkSeq===this.atkSeq&&time<this.atkPoseUntil;
    tr.pts=live?tr.pts.filter(p=>time-p.t<life):[];
    const g=tr.g;
    g.clear();
    tr.heads?.forEach(h=>h.setVisible(false));
    if(tr.pts.length<2)return;
    const pts=this.smoothTrail(tr.pts),n=pts.length;
    if(n<2)return;
    const u=pts.map(p=>Math.min(1,(time-p.t)/life)),nm=pts.map((_,i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;
      return {x:-dy/l,y:dx/l};
    });
    /* 鎚頭端最寬、往後漸細漸淡；沒有任何東西畫到鎚頭前面 */
    const arc=[0];
    for(let i=1;i<n;i++)arc.push(arc[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y));
    /* 粗細同時看時間與弧長：短時間掃過長弧時，尾端仍會收尖，不會像被切斷 */
    const width=builder?i=>W*(1-u[i])**.8*(1-arc[i]/(arc[n-1]||1))**.5
      :i=>W*(1-u[i])**1.2*(1-arc[i]/(arc[n-1]||1))**.7;
    if(builder)for(const p of pts){p.x+=p.hx;p.y+=p.hy} /* 帶子中心對到鎚頭正中 */
    const floorY=y=>pts[0].floor===undefined?y:Math.min(y,pts[0].floor+3);
    const clipX=(p,x)=>p.stopX===undefined?x:p.face>0?Math.min(x,p.stopX):Math.max(x,p.stopX); /* 不畫過柵欄與橋中線 */
    const band=(off,wid,color,alpha,tail)=>{
      for(let i=0;i<n-1;i++){
        const f0=Math.max(0,1-(u[i]+u[i+1])/2/tail);
        if(f0<=0)break;
        const at=(k,side)=>{const o=off*width(k)+side*wid(k);return {x:clipX(pts[k],pts[k].x+nm[k].x*o),y:floorY(pts[k].y+nm[k].y*o)}};
        g.fillStyle(color,alpha*f0**1.2).fillPoints([at(i,1),at(i+1,1),at(i+1,-1),at(i,-1)],true);
      }
    };
    if(builder){
      /* v51 重鎚：整顆鎚頭寬的掄動殘影。兩側柔、中間實，沒有任何細亮邊（細亮邊看起來像刀光）；再疊上同一把鎚的鎚頭 */
      const own=this.arm.g.tone,mix=k=>{const c=Phaser.Display.Color.Interpolate.ColorWithColor(...own.map(v=>Phaser.Display.Color.IntegerToColor(v)),3,k);return Phaser.Display.Color.GetColor(c.r,c.g,c.b)};
      const hue=own?[0,1,2,3].map(mix):[0x6e4a2c,0x9c6a36,0xc8924a,0xe8c07a];
      band(0,i=>width(i)*.58,hue[0],.26,1);
      band(0,i=>width(i)*.44,hue[1],.30,1);
      band(0,i=>width(i)*.29,hue[2],.34,1);
      band(0,i=>width(i)*.15,hue[3],.36,1);
      this.drawHammerHeads(tr,pts,u,arc);
    }else{
      /* v49 扳手：短而利落的冷銀金屬殘影 */
      band(0,i=>width(i)*.46,this.tone(0,0x94a8b4),.36,1);
      band(0,i=>width(i)*.19,this.tone(1,0xe0ecf2),.62,.85);
    }
  },
  /* v51 沿弧線留下幾顆漸淡的鎚頭（減少動態效果時不畫），一眼看得出是鐵鎚掄過去，不是刀光。 */
  drawHammerHeads(tr,pts,u,arc){
    const spec=HAMMER_ASSETS[this.cfg.sheet],own=!!this.arm.g.tone&&this.weaponKey,key=own||"fx-hammer-"+this.cfg.sheet.slice(-1); /* 換了鎚子，殘影也是同一把 */
    if(!spec||this.fxReduced||!this.textures.exists(key))return;
    const total=arc.at(-1),k=FORM_BODY["人"].display/300;
    if(total<90)return;
    if(tr.headKey!==key){tr.heads?.forEach(h=>h.destroy());tr.heads=null;tr.headKey=key}
    tr.heads??=Array.from({length:4},()=>this.add.image(0,0,key).setDepth(9).setOrigin(own?.5:spec.tipX/128,.5).setScale(own?WEAPON_SCALE*(this.arm.tune.size||1):k).setVisible(false));
    tr.heads.forEach((img,i)=>{img.scaleY=img.scaleX*(.62+i*.12)}); /* 掄過去時鎚頭由窄轉正，跟手上那把同一個轉法 */
    tr.heads.forEach((img,i)=>{
      const want=total*(.17+i*.19),j=arc.findIndex(a=>a>=want);
      if(j<0)return;
      const p=pts[j],dx=p.x-p.ox,dy=p.y-p.oy,d=Math.hypot(dx,dy)||1;
      const inset=own?0:spec.inset,x=p.x+dx/d*inset,y=p.y+dy/d*inset; /* 鎚頭中心在帶子上，尖端朝外 */
      if(p.stopX!==undefined&&(p.stopX-x)*p.face<20)return; /* 連鎚頭半寬都不越過柵欄與橋中線 */
      img.setPosition(x,y).setRotation(Math.atan2(dy,dx)).setAlpha((.8-i*.14)*Math.max(0,1-u[j])).setVisible(true);
    });
  },
  /* 把逐格的武器端座標補成平滑弧線：以肩膀為圓心內插角度與半徑（單調三次），每 ≤7 px 一點。第 0 點就是現在的武器端。 */
  smoothTrail(raw){
    const key=[raw[0]];
    for(let i=1;i<raw.length;i++){
      const a=key.at(-1),b=raw[i];
      if(Math.hypot(a.x-a.ox-(b.x-b.ox),a.y-a.oy-(b.y-b.oy))>=5)key.push(b);
    }
    if(key.length<2)return key;
    const K=key.map(p=>({stopX:p.stopX,face:p.face,floor:p.floor,hx:p.hx||0,hy:p.hy||0,t:p.t,ox:p.ox,oy:p.oy,r:Math.hypot(p.x-p.ox,p.y-p.oy),a:Math.atan2(p.y-p.oy,p.x-p.ox)}));
    for(let i=1;i<K.length;i++){
      let delta=Phaser.Math.Angle.Wrap(K[i].a-K[i-1].a);
      /* 由新到舊回看：過頂揮擊（sweep 1）與由下上撩（sweep -1）各有固定方向。兩格相距過半圈時，
         最短角會繞錯邊（穿過身體或腳下），改走真正揮過的那一側；小幅回彈不受影響。 */
      const s=key[i].sweep,want=s?-s*key[i].face:0;
      if(want&&delta*want<0&&Math.abs(delta)>1.7)delta+=want*Math.PI*2;
      K[i].a=K[i-1].a+delta;
    }
    const slope=f=>{
      const m=K.map((_,i)=>i<K.length-1?f(K[i+1])-f(K[i]):0);
      return K.map((_,i)=>i===0?m[0]:i===K.length-1?m[i-1]:m[i-1]*m[i]<=0?0:2*m[i-1]*m[i]/(m[i-1]+m[i]));
    };
    const sa=slope(p=>p.a),sr=slope(p=>p.r),out=[];
    for(let i=0;i<K.length-1;i++){
      const p=K[i],q=K[i+1],arc=Math.abs(q.a-p.a)*(p.r+q.r)/2+Math.abs(q.r-p.r),n=Math.max(1,Math.ceil(arc/3));
      const herm=(v0,v1,m0,m1,t)=>v0+(v1-v0)*t*t*(3-2*t)+m0*t*(1-t)**2-m1*t*t*(1-t);
      for(let j=i?1:0;j<=n;j++){
        const t=j/n,a=herm(p.a,q.a,sa[i],sa[i+1],t),r=herm(p.r,q.r,sr[i],sr[i+1],t),L=Phaser.Math.Linear;
        out.push({x:L(p.ox,q.ox,t)+Math.cos(a)*r,y:L(p.oy,q.oy,t)+Math.sin(a)*r,t:L(p.t,q.t,t),stopX:p.stopX,face:p.face,floor:p.floor,
          ox:L(p.ox,q.ox,t),oy:L(p.oy,q.oy,t),hx:L(p.hx,q.hx,t),hy:L(p.hy,q.hy,t)});
      }
    }
    return out;
  },
  clearTrail(){
    this.trail?.g.destroy();
    this.trail?.heads?.forEach(h=>h.destroy());
    this.trail=null;
  },
  /* ---- 命中特效：鈍擊（氣壓環、撞擊斑、碎屑）與金屬火花，停格與方向性震動 ---- */
  fxMeleeHit(kind,x,y,face,stage){
    if(kind==="hammer"){
      /* 朝打擊方向的不規則塵爆扇形（約 120°）＋鈍圓白斑，沒有完整圓環 */
      const g=this.add.graphics().setDepth(14).setPosition(x,y);
      const base=face>0?0:Math.PI,jit=Array.from({length:9},()=>.7+Math.random()*.5);
      this.tweens.addCounter({from:0,to:1,duration:170,onUpdate:tw=>{
        const p=tw.getValue(),e=1-(1-p)**2,R=Phaser.Math.Linear(16,64+stage*10,e);
        const fan=k=>[{x:0,y:0},...jit.map((j,i)=>{const a=base+(i/8-.5)*Math.PI*2/3;return {x:Math.cos(a)*R*j*k,y:Math.sin(a)*R*j*k*.8}})];
        g.clear();
        g.fillStyle(0x8a8074,.42*(1-p)).fillPoints(fan(1),true);
        g.fillStyle(0xc8b99b,.35*(1-p)).fillPoints(fan(.62),true);
        if(p<.32){
          const q=1-p/.32;
          g.fillStyle(0xffd27a,.42*q).fillCircle(0,0,26*(1+.35*(1-q)));
          g.fillStyle(0xfff4d6,.82*q).fillCircle(0,0,12*q+4);
        }
      },onComplete:()=>g.destroy()});
      if(!this.fxReduced){
        this.fxBurst(x,y,{n:8,dir:face>0?-.5:Math.PI+.5,spread:2,speed:[90,300],grav:520,colors:[0xffb84d,0xfff0c8],ttl:[260,520],shrink:.8});
        this.fxBurst(x,y,{n:5,dir:-Math.PI/2,spread:2.4,speed:[60,200],grav:620,colors:[0x4a4642,0x78726b],blend:"NORMAL",ttl:[300,600],scale:1.2});
      }
    }else{
      if(!this.fxReduced)this.fxBurst(x,y,{n:6,dir:face>0?-.3:Math.PI+.3,spread:1.6,speed:[150,380],grav:420,colors:[0xffe3a3,0xff8c2e],ttl:[90,150],shrink:1});
      const g=this.add.graphics().setDepth(14).setPosition(x,y);
      g.fillStyle(0xfff6e0,.9).fillCircle(0,0,16);
      this.tweens.add({targets:g,alpha:0,duration:30,onComplete:()=>g.destroy()});
    }
  },
  /* 命中的手感：只在打到敵人時停格與震動（揮空不停格）；減少動態效果時全部省略。 */
  meleeFeel(impact,stage,killed,crit){
    if(this.fxReduced)return;
    const w=this.weapon().stages[stage];
    const stop=impact==="throw"?0:impact==="throwBack"?35:(w?.stop||0);
    const magic=this.magicBlast?killed?35:crit?25:0:0;
    if(stop||killed&&impact!=="throw")this.fxHitstop(Math.max(stop,killed?60:0)+magic);
    const k=impact==='throw'||impact==='throwBack'?null:w?.kick,now=this.time.now;
    if(k&&now>=this.fxShakeUntil){
      this.fxShakeUntil=now+110;
      this.cameras.main.shake(k[2]||60,new Phaser.Math.Vector2(Math.abs(k[0])/1170,Math.abs(k[1])/540));
    }
  },
});
