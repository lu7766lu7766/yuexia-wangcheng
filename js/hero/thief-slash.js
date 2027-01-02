/* 盜賊匕首式三連斬（T-08）：三種斬擊弧線，以及匕首隨揮動角度的透視（變窄、縮短、翻面）。併入 BattleScene.prototype */

/* 弧線寫在「面向右」的座標：x 從主角中心、y 從腳底算起。a0→a1 是刀走的方向（螢幕角度，-90 朝上、0 朝正前方、90 朝下）。
   下劈是立的弧；橫掃壓成很扁的橢圓（下緣靠鏡頭、上緣靠裡面）；上挑是由下往上的立弧。
   下劈與橫掃的前緣跟著判定外緣走（rx 由 front 算出），畫出來的多邊形就是碰撞用的多邊形。 */
const THIEF_ARC={
  chop:{cx:18,cy:-66,ry:66,a0:-100,a1:55,w:26},
  sweep:{cx:10,cy:-64,ry:23,a0:150,a1:-45,w:17},
  rise:{cx:14,cy:-74,rx:84,ry:78,a0:105,a1:-85,w:26}
};
/* 三層：寬而淡的刀風、中間的亮帶、最外緣的刃線。換了匕首就跟著武器的色調 */
const THIEF_LAYERS=[
  {kind:"slashBase",depth:1,color:0x3e8f96,alpha:.42,tone:0},
  {kind:"slashMid",depth:.55,color:0xb8dce2,alpha:.62,tone:1,full:true},
  {kind:"slashEdge",depth:.16,color:0xeeffff,alpha:.92}
];
/* 爆衝四個階段匕首的寬度比、長度比、翻面：收到身側→刀尖朝前刺→轉腕→收回 */
const THIEF_DASH_TURN=[[.8,1,0],[.45,.85,0],[.55,.9,1],[.8,1,0]];
const THIEF_AFTER_MS=110; /* 斬擊收掉後的殘影 */

const THIEF_SCENE={
  /* 回傳 {polys（畫出也用來判定，只在身前）,full（含身後，給殘影用）}。head／tail 是弧上的 0～1；tip 給了就讓刀風根部接到刀尖 */
  thiefArcPolys(spec,o){
    const {x,foot,face,rx,tip,limit}=o,cx=x+face*spec.cx,cy=foot+spec.cy,rad=Math.PI/180;
    let {head,tail}=o,reach=0;
    if(tip){ /* 刀風最少要畫到刀現在的位置，剛出手那幾幀才不會只剩一小塊 */
      const phi=Math.atan2((tip.y-cy)/spec.ry,face*(tip.x-cx)/rx)/rad;
      reach=(phi-spec.a0)/(spec.a1-spec.a0);
      head=Phaser.Math.Clamp(reach+.1,head,1);
    }
    const span=Math.max(.02,head-tail),angle=u=>(spec.a0+(spec.a1-spec.a0)*(tail+span*u))*rad;
    const outer=u=>({x:cx+face*rx*Math.cos(angle(u)),y:cy+spec.ry*Math.sin(angle(u))});
    const thin=u=>{ /* 兩端收尖的月牙 */
      const p=outer(u),dx=p.x-cx,dy=p.y-cy,d=Math.hypot(dx,dy)||1,w=Math.min(spec.w*Math.sin(Math.PI*u)**.8,d*.8);
      return {x:p.x-dx/d*w,y:p.y-dy/d*w};
    };
    const us=Array.from({length:(this.fxReduced?8:14)+1},(_,i)=>i/(this.fxReduced?8:14));
    const front=(0-spec.a0)/(spec.a1-spec.a0); /* 正前方那一點一定取樣，前緣才剛好到判定外緣 */
    if(front>tail&&front<head)us.push((front-tail)/span);
    let um=0,pull=null;
    if(tip){
      um=Phaser.Math.Clamp((reach-tail)/span,.18,.82);
      const base=thin(um);pull={x:tip.x-base.x,y:tip.y-base.y};us.push(um);
    }
    us.sort((a,b)=>a-b);
    const inner=u=>{
      const p=thin(u);
      if(!pull)return p;
      const b=Math.sin(Math.PI/2*(u<um?u/um:(1-u)/(1-um)))**2;
      return {x:p.x+pull.x*b,y:p.y+pull.y*b};
    };
    const clip=(p,back)=>{
      let px=face*(p.x-x);
      if(limit!==undefined)px=Math.min(px,limit);
      if(back)px=Math.max(px,0);
      return {x:x+face*px,y:Math.min(p.y,foot+2)};
    };
    const O=us.map(outer),I=us.map(inner),polys=[],full=[];
    for(const layer of THIEF_LAYERS){
      if(layer.full&&this.fxReduced)continue;
      const pts=[...O,...I.map((p,i)=>({x:O[i].x+(p.x-O[i].x)*layer.depth,y:O[i].y+(p.y-O[i].y)*layer.depth})).reverse()];
      polys.push({kind:layer.kind,layer,pts:pts.map(p=>clip(p,true))});
      full.push({kind:layer.kind,layer,pts:pts.map(p=>clip(p,false))});
    }
    return {polys,full};
  },
  /* 第一、二下：刀走到哪就畫到哪，前緣停在判定外緣 */
  thiefWind(hit,shape){
    const spec=THIEF_ARC[hit.slash],r=shape.ring,face=hit.face;
    if(!spec||!r)return null;
    const x=shape.chest.x,foot=shape.chest.y+70,front=r.cx+face*r.rx,limit=face*(front-x);
    const head=.35+.65*(1-(1-Math.min(1,r.p/.7))**2);
    const arc=this.thiefArcPolys(spec,{x,foot,face,rx:Math.max(8,limit-spec.cx),head,tail:Math.max(0,head-.75),tip:shape.tip,limit});
    return {polys:arc.polys,full:arc.full,front};
  },
  thiefPaint(g,polys,fade){
    const own=this.arm.g.tone;
    for(const {layer,pts} of polys)g.fillStyle(own&&layer.tone!==undefined?own[layer.tone]:layer.color,layer.alpha*fade).fillPoints(pts,true);
  },
  /* 第三下是上挑後脫手：刀沒有近身判定（飛出去的匕首自己打），只畫由下往上那一道 */
  startRise(now){this.slashRise={seq:this.atkSeq,at:now,face:this.face,stop:this.attackBarrier(this.hero.body.center.x,this.hero.body.bottom-70,this.face,60)}},
  /* 畫在主角身後：上挑的弧、橫掃繞到背後的那一段，以及收掉後淡去的殘影 */
  drawSlashes(time){
    const rise=this.slashRise,last=this.slashLast;
    if(!rise&&!last){this.slashFx?.clear();return}
    const g=this.slashFx??=this.add.graphics().setDepth(9.1);
    g.clear();
    if(last){
      const age=time-last.at;
      if(last.seq!==this.atkSeq||age>=THIEF_AFTER_MS)this.slashLast=null;
      else if(age<1){ /* 身前那段由 hit.fx 畫；這裡只補身後 */
        const behind=last.full.map(p=>({layer:p.layer,pts:p.pts.map(q=>({x:last.face>0?Math.min(q.x,last.x):Math.max(q.x,last.x),y:q.y}))}));
        this.thiefPaint(g,behind,last.fade);
      }else this.thiefPaint(g,last.full,last.fade*.6*(1-age/THIEF_AFTER_MS));
    }
    if(rise){
      const age=time-rise.at;
      if(rise.seq!==this.atkSeq||age>=260){this.slashRise=null;return}
      if(age<35)return;
      const b=this.hero.body,head=.25+.75*(1-(1-Math.min(1,(age-35)/80))**2);
      const limit=rise.stop===undefined?undefined:rise.face*(rise.stop-b.center.x);
      const arc=this.thiefArcPolys(THIEF_ARC.rise,{x:b.center.x,foot:b.bottom,face:rise.face,rx:THIEF_ARC.rise.rx,head,tail:Math.max(0,head-.8),limit});
      this.thiefPaint(g,arc.full,age<150?1:1-(age-150)/110);
    }
  },
  clearSlashes(){this.slashRise=this.slashLast=null;this.slashFx?.clear()},

  /* ---- 匕首透視：同一張圖，依姿勢壓窄、縮短、翻面，露出刀背厚度與一條亮刃 ---- */
  buildWeaponEdges(){
    const make=()=>this.add.image(0,0,"__WHITE").setVisible(false);
    this.weaponEdges={back:make(),edge:make()};this.weaponTurn=null;
  },
  hideWeaponEdges(){this.weaponEdges?.back.setVisible(false);this.weaponEdges?.edge.setVisible(false)},
  /* a＝[x,y,角度,寬度比,長度比,翻面]；後三個沒寫就是正面原尺寸。過渡時三個值都連續變化 */
  turnWeapon(w,a,v,time){
    let want=[a[3]??1,a[4]??1,a[5]?1:0];
    const d=this.dash;
    if(d&&!d.hold&&this.cfg.jobKey==="mechanic")want=THIEF_DASH_TURN[d.phase]||want;
    const s=want[2]?-want[0]:want[0],l=want[1];
    let t=this.weaponTurn;
    if(!t||time-t.at>120)t=this.weaponTurn={s,l,at:time};
    else{const k=Math.min(1,(time-t.at)/24);t.s+=(s-t.s)*k;t.l+=(l-t.l)*k;t.at=time}
    const base=WEAPON_SCALE*(this.arm.tune?.size||1),thick=Math.max(.2,Math.abs(t.s)),turned=1-thick;
    if(this.cfg.jobKey==="mechanic"&&this.weaponKey){
      const key=this.gripTexture(this.weaponKey,t.l<.85);
      if(w.texture.key!==key)w.setTexture(key);
    }
    w.setScale(base*t.l,base*thick).setFlipY(t.s<0);
    const hurt=v.isTinted&&v.tintTopLeft!==this.quest?.roomLight?.tint; /* 燈光染的顏色不算受傷 */
    if(t.s<0&&!hurt)w.setTint(0xc4ccd6); /* 翻到背面暗一點 */
    const E=this.weaponEdges;
    if(!E)return;
    if(!w.visible||turned<.06){this.hideWeaponEdges();return}
    let nx=-Math.sin(w.rotation),ny=Math.cos(w.rotation);
    if(ny>0){nx=-nx;ny=-ny} /* 亮刃朝上、刀背厚度朝下 */
    const copy=(im,dist,depth)=>im.setTexture(w.texture.key).setVisible(true).setPosition(w.x+nx*dist,w.y+ny*dist)
      .setScale(w.scaleX,w.scaleY).setFlip(w.flipX,w.flipY).setRotation(w.rotation).setDepth(w.depth-depth);
    copy(E.back,-(.7+2.6*turned),.02).setTint(hurt?v.tintTopLeft:0x39404e).setAlpha(v.alpha);
    copy(E.edge,.5+1.3*turned,.01).setTintFill(hurt?v.tintTopLeft:0xc9d8e8).setAlpha(v.alpha*Math.min(.55,turned*.75));
  },
  /* 脫手飛出的匕首在空中翻轉：寬度跟著正弦變化，翻過去就是背面 */
  tumbleWeapon(img,spin,size=1){
    const w=Math.cos(spin*1.35),base=WEAPON_SCALE*size;
    img.setScale(base,base*Math.max(.2,Math.abs(w))).setFlipY(w<0);
    if(w<0)img.setTint(0xc4ccd6);else img.clearTint();
    return img;
  }
};
if(typeof BattleScene!=="undefined"&&BattleScene)Object.assign(BattleScene.prototype,THIEF_SCENE);
