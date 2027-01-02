/* 通路的樣子（Passage 的方法）：缺口、石台、柵欄、升降籠、渡船、左右拱門怎麼畫。規則與換房在 passage.js。 */
"use strict";
if(typeof Passage!=="undefined")Object.assign(Passage,{
  /* ---------- 房間裡的通路物件 ---------- */
  img(s,key,x,y,ox=.5,oy=.5){return s.textures.exists(key)?s.add.image(x,y,key).setOrigin(ox,oy).setScale(.5):null},
  attach(room){
    this.detach(room);
    const s=room.s,data=ZONES.rooms[room.key]||{},ops=this.openings(room.key),width=data.width||1170;
    const st=room.passage={holes:[],sides:[],steps:[],boats:[],names:[],perch:null,drift:null,riding:null,sailing:null,dead:false,toldAt:-1e9,stuck:0};
    for(const op of ops){
      if(this.isBoat(op))st.boats.push(this.buildBoat(room,op));
      else if(this.isPass(op))st.holes.push(this.buildHole(room,op));
      else if((op.dir==="left"||op.dir==="right")&&op.kind!=="door"&&op.to)this.buildSide(room,st,op,width);
    }
    const tops=st.holes.filter(h=>h.up);
    if(tops.length&&s.textures.exists("p93-trim")){ /* 天花板簷樑：缺口處斷開 */
      let x=0;
      for(const [a,b] of [...tops.map(h=>[h.x0,h.x1]).sort((m,n)=>m[0]-n[0]),[width,width]]){
        if(a>x)s.add.tileSprite((x+a)/2,24,a-x,48,"p93-trim").setDepth(2.1).setTileScale(.5,.5);
        x=b;
      }
    }
    for(const def of data.steps||[])st.steps.push(this.buildStep(room,def));
    EdgeWall.attach(room,width); /* 走不出去的那一側砌牆（edge-wall.js） */
    this.boatThings(room,st.boats);
    const world=s.physics.world;
    st.world=world;st.onStep=dt=>this.step(room,dt);
    world.on("worldstep",st.onStep);
    return st;
  },
  detach(room){
    const st=room?.passage;if(!st||st.dead)return;
    st.dead=true;st.world?.off("worldstep",st.onStep);
    if(st.sailing)this.stopBoat(room);
    this.dropPerch(room);
  },
  /* 單向踏面：只從上方承接。zone 放進 s.arenaPlatforms，換房時引擎一起清 */
  ledgeZone(room,x1,x2,top,isOn){
    const s=room.s,zone=s.add.zone((x1+x2)/2,top+11,x2-x1,22);
    s.physics.add.existing(zone,true);
    (s.arenaPlatforms||(s.arenaPlatforms=[])).push(zone);
    const col=s.physics.add.collider(s.hero,zone,null,()=>(!isOn||isOn())&&s.platformFromAbove(top),s);
    (s.platformColliders||(s.platformColliders=[])).push(col);
    return {zone,col};
  },
  buildHole(room,op){
    const s=room.s,[x0,x1]=this.range(op),y=this.y(op),up=op.dir==="up",cx=op.x;
    const H={op,x0,x1,y,up,shut:false,why:"",lid:null,grate:[],cage:null,flight:op.pass==="flight",armed:false,upHit:0};
    if(H.flight){
      this.mouth(s,H);
      H.grate=this.grate(room,cx,this.seam(op)+(up?-22:22),x1-x0);
      H.shut=!!this.barred(room,op); /* 口子永遠看得到；機關沒開才蓋鐵柵（型態不對不算關） */
      if(!H.shut)for(const g of H.grate)g.setVisible(false);
      return H;
    }
    if(up){
      /* 頂口：樓板開了口，看得到上面那一段石牆；洞口只有簷樑那麼高，下緣是一道石邊，不蓋到房間的背景 */
      const tint=op.light??0xbfd0ff;
      this.shaftWall(s,"p93-sky",x0,x1,0,PASSAGE.beam,1.9);
      this.shade(s,x0,x1,0,PASSAGE.beam,2,{bottom:.35});
      this.lining(s,x0,x1,0,PASSAGE.beam,2.05);
      s.textures.exists("p93-trim")&&s.add.tileSprite((x0+x1)/2,PASSAGE.beam-3,x1-x0,6,"p93-trim").setTileScale(.5,.5).setTilePosition(0,52).setDepth(2.08);
      this.frame(s,"p93-ceil",x0,x1,0,0,2.3);
      s.textures.exists("p93-shaft")&&s.add.image(cx,0,"p93-shaft").setOrigin(125/180,0).setScale(.5).setDepth(2.4)
        .setBlendMode(Phaser.BlendModes.ADD).setAlpha(.22).setTint(tint);
      H.grate=this.grate(room,cx,26,x1-x0);
    }else{
      if(y>=GROUND_Y-1){ /* 地板缺口：看得到往下的石牆與下面透上來的光，不是致命深坑的黑 */
        const h=540-GROUND_Y;
        this.floorCut(s,x0,x1,h);
        if(s.textures.exists("dress-glow"))for(const [w,tall,a] of [[1,56,.5],[.8,170,.3]]) /* 下面那一房的燈光透上來：下得去的洞是亮的，坑是黑的 */
          s.add.image(cx,GROUND_Y+h,"dress-glow").setDisplaySize((x1-x0)*w,tall).setDepth(2.39).setBlendMode(Phaser.BlendModes.ADD).setTint(op.light??0xffb765).setAlpha(a);
        this.holeSign(s,op,cx,x1-x0,y);
        const zone=s.add.zone(cx,GROUND_Y+35,x1-x0,70);
        s.physics.add.existing(zone,true);(s.grounds||(s.grounds=[])).push(zone);H.lid=zone;
      }else{
        if(op.shaft){this.chute(room,x0,x1,y);this.holeSign(s,op,cx,x1-x0,y)}
        H.lid=this.ledgeZone(room,x0,x1,y).zone;
      }
      if(op.pass==="hole"){
        if(y<GROUND_Y-1)this.frame(s,"p93-floor",x0,x1,y,15/84,2.4);
        H.grate=this.grate(room,cx,y+5,x1-x0);
      }
    }
    if(op.pass==="ride")H.cage=this.buildCage(room,H);
    H.shut=!!this.why(room,op);
    if(H.cage)this.hideCage(room,H);
    if(H.lid)H.lid.body.enable=(op.pass==="ride"&&!H.hidden)||(op.pass!=="ride"&&H.shut);
    if(!H.shut)for(const g of H.grate)g.setVisible(false);
    return H;
  },
  /* 飛行通道的牆洞：碎石比淨寬多伸出一點，洞心對齊原本的口子。 */
  mouth(s,H){
    const top=this.seam(H.op)-52,w=H.x1-H.x0,tint=H.op.light??0x8fb8ff;
    if(s.textures.exists("p93-breach")){
      const x=(H.x0+H.x1)/2,y=top+28;
      /* 分揀室的舊通風柵只是裝飾，會蓋住同一個飛行口。 */
      s.children.list.find(o=>o.texture?.key==="s-vent"&&o.x===x&&o.y===top+52)?.setVisible(false);
      s.add.image(x,y,"p93-breach").setDisplaySize(w+24,80).setDepth(2.15);
      s.add.image(x,y+(H.up?5:-5),"dress-glow").setDisplaySize(w-30,32).setDepth(2.2)
        .setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setAlpha(.14);
      return;
    }
    const g=s.add.graphics().setDepth(2.15);
    g.fillStyle(0x070b18,.92).fillRoundedRect(H.x0,top,w,56,14);
    g.lineStyle(9,0x3a3f55,1).strokeRoundedRect(H.x0,top,w,56,14);
    g.lineStyle(2,0xc6ccf0,.75).strokeRoundedRect(H.x0-4,top-4,w+8,64,16);
    const glow=s.add.graphics().setDepth(2.2).setBlendMode(Phaser.BlendModes.ADD);
    glow.fillGradientStyle(tint,tint,tint,tint,H.up?0:.3,H.up?0:.3,H.up?.3:0,H.up?.3:0).fillRect(H.x0+10,top+6,w-20,44);
  },
  /* 洞裡的石牆。圖照 150 寬畫，窄的洞只取中間一段，磚的大小全城一樣 */
  shaftWall(s,key,x0,x1,y,h,depth){
    const w=x1-x0;
    if(!s.textures.exists(key)){s.add.rectangle((x0+x1)/2,y+h/2,w,h,0x1a2238).setDepth(depth);return}
    const im=s.add.image((x0+x1)/2,y,key).setOrigin(.5,0).setDepth(depth),k=Math.max(w*2/im.width,1)*.5;
    im.setScale(k,h/im.height).setCrop((im.width-w/k)/2,0,w/k,im.height);
  },
  /* 洞裡的陰影：樓板壓下來的暗、兩側往中間退開的暗 */
  shade(s,x0,x1,y,h,depth,{top=0,bottom=0}={}){
    const g=s.add.graphics().setDepth(depth),c=0x03040a,half=h/2;
    if(top)g.fillGradientStyle(c,c,c,c,top,top,0,0).fillRect(x0,y,x1-x0,half);
    if(bottom)g.fillGradientStyle(c,c,c,c,0,0,bottom,bottom).fillRect(x0,y+half,x1-x0,half);
    g.fillGradientStyle(c,c,c,c,.6,0,.6,0).fillRect(x0,y,34,h);
    g.fillGradientStyle(c,c,c,c,0,.6,0,.6).fillRect(x1-34,y,34,h);
  },
  /* 樓板的切面：缺口左右各露一條石磚，看得出樓板有厚度 */
  lining(s,x0,x1,y,h,depth){
    const t=s.textures.exists("raw-floor");
    for(const side of [0,1]){
      const x=side?x1-7:x0+7;
      if(t)s.add.tileSprite(x,y+h/2,14,h,"raw-floor").setTileScale(.34,.34).setTint(0xb4bed6).setDepth(depth);
      const g=s.add.graphics().setDepth(depth+.01),L=x-7;
      g.fillGradientStyle(0x03040a,0x03040a,0x03040a,0x03040a,side?.5:0,side?0:.5,side?.5:0,side?0:.5).fillRect(L,y,14,h);
    }
  },
  /* 缺口兩側的斷面：圖中間留 150 的洞，拆成左右半張貼到實際缺口的兩邊 */
  frame(s,key,x0,x1,y,oy,depth){
    if(!s.textures.exists(key))return;
    for(const half of [0,1]){
      const im=s.add.image(half?x1-75:x0+75,y,key).setOrigin(.5,oy).setScale(.5).setDepth(depth);
      im.setCrop(half?im.width/2:0,0,im.width/2,im.height);
    }
  },
  /* 洞裡的牌子：往下的箭頭＋去哪一間。全城的地板口都自動有，不用每間寫 */
  holeSign(s,op,cx,w,y){
    const name=Castle.roomDef(op.to)?.name;if(!name)return;
    const d=y<GROUND_Y-1?3.2:2.46,style={fontFamily:FLOAT_FONT,fontStyle:"bold",color:"#ffe9bd",stroke:"#120a10",strokeThickness:4};
    const t=s.add.text(cx,y+48,name,{...style,fontSize:"18px"}).setOrigin(.5).setDepth(d),max=w-16;
    if(t.width>max)t.setScale(max/t.width);
    const a=s.add.graphics({x:cx,y:y+24}).setDepth(d);
    a.fillStyle(0x120a10,.8).fillTriangle(-15,-8,15,-8,0,11).fillStyle(0xffd98a,1).fillTriangle(-10,-5,10,-5,0,7);
    if(!s.fxReduced)s.tweens.add({targets:a,y:a.y+5,duration:760,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  },
  /* 走道地板的洞口：後牆＋左右角石，都用地板同一批石塊砌；角石咬進兩邊的石磚，接縫才看不出來。寬窄都能用 */
  floorCut(s,x0,x1,h){
    const k=.21,M=150*k; /* 跟地板石磚同一個尺；角石伸進地板 150 圖像素 */
    this.shaftWall(s,"p98-back",x0,x1,GROUND_Y,h,1.9);
    if(!s.textures.exists("p98-rim")){this.shade(s,x0,x1,GROUND_Y,h,2,{top:.6});return this.lining(s,x0,x1,GROUND_Y,h,2.1)}
    for(const right of [0,1])s.add.image(right?x1+M:x0-M,GROUND_Y,"p98-rim").setOrigin(right,0).setScale(k).setFlipX(!!right).setDepth(2.4);
  },
  barred(room,op){return this.blocker(room.key,{...op,ability:null},room)},
  /* 兩半鐵柵：解開時往兩側抽開 */
  grate(room,x,y,w){
    const s=room.s,out=[];
    if(s.textures.exists("p93-grate"))for(const half of [0,1]){
      const im=s.add.image(x,y,"p93-grate").setDepth(3.2);
      im.setScale((w+18)/im.width,.5).setCrop(half?im.width/2:0,0,im.width/2,im.height);
      im.setData("home",x);out.push(im);
    }else{
      const g=s.add.rectangle(x,y,w+18,12,0x3a3f55,1).setStrokeStyle(2,0x8d94b8).setDepth(3.2);
      g.setData("home",x);out.push(g);
    }
    return out;
  },
  setShut(room,H,shut){
    const s=room.s,was=H.shut;H.shut=shut;
    if(was===shut)return;
    const dist=(H.x1-H.x0)/2;
    H.grate.forEach((g,i)=>{
      s.tweens.killTweensOf(g);
      const away=g.getData("home")+(H.grate.length>1?(i?dist:-dist):dist);
      if(shut){g.setVisible(true).setAlpha(1);s.tweens.add({targets:g,x:g.getData("home"),duration:220})}
      else s.tweens.add({targets:g,x:away,alpha:0,duration:s.fxReduced?250:320,ease:"Cubic.easeIn",onComplete:()=>g.active&&g.setVisible(false)});
    });
    if(!shut&&H.grate.length)playCue("gate-open");
  },
  /* 塔身的石槽：平台以下兩側是牆，地面上走不進缺口 */
  chute(room,x0,x1,y){
    const s=room.s,h=GROUND_Y-y-4,g=s.add.graphics().setDepth(2.15),sides=[];
    if(s.textures.exists("raw-floor")){ /* 整座石槽是砌出來的：裡面暗、兩側的牆亮一階 */
      s.add.tileSprite((x0+x1)/2,y+4+h/2,x1-x0,h,"raw-floor").setTileScale(.34,.34).setTint(0x66718f).setDepth(2.1);
      for(const x of [x0-11,x1+11])sides.push(s.add.tileSprite(x,y+4+h/2,22,h,"raw-floor").setTileScale(.34,.34).setTint(0xd4dbec).setDepth(2.2));
    }else{g.fillStyle(0x12141f,1).fillRect(x0,y+4,x1-x0,h);for(const x of [x0-22,x1])g.fillStyle(0x3a3f55,1).fillRect(x,y+4,22,h);sides.push(...[0,1].map(()=>({o:g,top:y+4,bottom:GROUND_Y})))}
    g.fillGradientStyle(0x04050b,0x04050b,0x04050b,0x04050b,.1,.1,.62,.62).fillRect(x0,y+4,x1-x0,h);
    const edge=s.add.graphics().setDepth(2.25);
    edge.fillGradientStyle(0x000000,0x000000,0x000000,0x000000,.6,0,.6,0).fillRect(x0,y+4,30,h);
    edge.fillGradientStyle(0x000000,0x000000,0x000000,0x000000,0,.6,0,.6).fillRect(x1-30,y+4,30,h);
    edge.lineStyle(2,0xc2cbe0,.35).lineBetween(x0-22,y+4,x0-22,GROUND_Y);edge.lineBetween(x1+22,y+4,x1+22,GROUND_Y);
    for(const [i,x] of [x0-10,x1+10].entries())room.walls?.push({x,half:10,solid:true,art:sides[i],msg:()=>"石槽的牆太滑，只能從上面落下去。",on:()=>s.hero.body.bottom>y+30});
  },
  /* ---------- 跳台 ---------- */
  stepArt(s,x1,x2,top,mat){
    const key="p93-step-"+mat,w=x2-x1,out=[];
    if(s.textures.exists(key)){
      const n=Math.max(1,Math.ceil(w/230)),seg=w/n;
      for(let i=0;i<n;i++){
        const im=s.add.image(x1+seg*(i+.5),top,key).setOrigin(.5,4/72).setDepth(3);
        im.setDisplaySize(seg*192/172,72);out.push(im);
      }
      return out;
    }
    const g=s.add.graphics().setDepth(3),bone=mat==="bone";
    g.fillStyle(bone?0x7d8f92:0x6c7298,1).fillRoundedRect(x1,top,w,18,4);
    g.fillStyle(bone?0x49595f:0x3e4368,1);
    for(const x of [x1+18,x2-18])g.fillTriangle(x-16,top+18,x+16,top+18,x,top+52);
    g.lineStyle(2,bone?0xd8e2d4:0xc6ccf0,.8).lineBetween(x1+3,top+2,x2-3,top+2);
    return [g];
  },
  stepOn(room,def){
    const w=def.when;
    return w===undefined?true:typeof w==="function"?!!w(room):this.opened(room,w);
  },
  buildStep(room,def){
    const s=room.s,step={def,on:false,art:[],slot:null,ledge:{x1:def.x1,x2:def.x2,top:def.top,passage:true}};
    step.zone=this.ledgeZone(room,def.x1,def.x2,def.top,()=>step.on).zone;
    step.zone.body.enable=false;
    if(def.when!==undefined&&s.textures.exists("p93-slot")){
      step.slot=s.add.image((def.x1+def.x2)/2,def.top,"p93-slot").setOrigin(.5,4/40).setDepth(2.2);
      step.slot.setDisplaySize((def.x2-def.x1)*192/172,40);
    }
    step.art=this.stepArt(s,def.x1,def.x2,def.top,def.mat||"stone");
    for(const a of step.art)a.setVisible(false);
    if(this.stepOn(room,def))this.setStep(room,step,true,0);
    return step;
  },
  /* ---------- 升降籠 ---------- */
  /* show：台子還沒升起之類的時候，籠子先不出現，也不能踩 */
  hideCage(room,H){
    H.hidden=!!H.op.show&&!H.op.show(room);
    H.cage.box.setVisible(!H.hidden);H.cage.plate.setVisible(!H.hidden&&!!this.why(room,H.op));
    if(H.op.show&&H.lid&&!room.passage?.riding)H.lid.body.enable=!H.hidden;
  },
  buildCage(room,H){
    const s=room.s,w=H.x1-H.x0,c=s.add.container(H.op.x,H.y).setDepth(3.4);
    if(s.textures.exists("p93-cage"))c.add(s.add.image(0,0,"p93-cage").setOrigin(.5,.9).setScale(.5*w/PASSAGE.width,.5*Math.max(.82,Math.min(1,w/PASSAGE.width))));
    else if(s.textures.exists("c1-lift")&&s.textures.exists("c1-lift-chain")){
      for(const x of [-w/2+10,w/2-10])c.add(s.add.tileSprite(x,4,28,620,"c1-lift-chain").setOrigin(.5,1).setTileScale(.35,.35).setAlpha(.9));
      c.add(s.add.image(0,-5,"c1-lift").setOrigin(.5,.05).setDisplaySize(w+22,42));
    }else{
      const g=s.add.graphics();
      g.lineStyle(5,0x2a2e48,1).lineBetween(0,-600,0,-150);
      g.fillStyle(0x5a3d28,1).fillRect(-w/2+6,-2,w-12,14);
      g.lineStyle(3,0xc9a86a,1).strokeRect(-w/2+6,-2,w-12,14);
      for(const x of [-w/2+8,w/2-12]){g.fillStyle(0x4a5074,1).fillRect(x,-150,5,150)}
      g.fillStyle(0x4a5074,1).fillRect(-w/2+6,-158,w-12,10);
      g.lineStyle(2,0x8d94b8,.9).strokeRect(-w/2+6,-158,w-12,10);
      c.add(g);
    }
    /* 沒開放：鐵板蓋住，籠子不動 */
    let plate;
    if(s.textures.exists("p93-grate")){plate=s.add.image(H.op.x,H.y+3,"p93-grate").setDepth(3.6);plate.setScale((w+8)/plate.width,.5)}
    else{
      plate=s.add.graphics().setDepth(3.6);
      plate.fillStyle(0x3a3f55,1).fillRect(H.x0,H.y-4,w,14);plate.lineStyle(2,0x8d94b8,1).strokeRect(H.x0,H.y-4,w,14);
    }
    return {box:c,plate,armed:false,stand:0,H};
  },
  cageAt(room,C,offset){
    C.box.y=C.H.y+offset;
    const s=room.s,b=s.hero.body;
    /* 人和碰撞框一起對到籠底：Arcade 可能還留著上一房或上一格的位移，不同步人會浮起來或沉下去。 */
    s.hero.setPosition(C.H.op.x,C.H.y+offset);s.syncHeroBody();room.lastX=C.H.op.x;
    b.setVelocity(0,0);b.blocked.down=true;
  },
  /* 升降籠抵達：籠子跟著捲動一起進站，交還操作時一定已經停好 */
  dock(room){
    if(!room.s.hero?.body)return; /* 捲動途中場景被重開 */
    const trip=room.passage?.sailing;
    if(trip?.mode==="arrive"){this.stopBoat(room,true);return}
    const r=room.passage?.riding;
    if(r?.mode!=="arrive")return;
    r.t=r.dur||PASSAGE.ride;this.rideStep(room,0);
    room.s.syncHeroBody(); /* 發車定位和到站落在同一格時，免得物理結算把這段位移再加一次、人浮在籠子上方 */
  },
  /* ---------- 渡船 ---------- */
  buildBoat(room,op){
    const s=room.s,[x0,x1]=this.range(op),y=GROUND_Y;
    const box=s.add.container(op.x,y).setDepth(4.1);
    const sprite=this.img(s,"p93-boat",0,0,.5,45/64);
    if(sprite)box.add(sprite.setFlipX(op.dir==="left"));
    else box.add(s.add.rectangle(0,11,x1-x0,22,0x523b3b).setStrokeStyle(2,0xc3986d));
    /* 船停在石岸切出來的水道裡：水要不透明，才不會像一塊半透明方框蓋在石磚上。走道照樣連通。 */
    const quay=s.add.graphics().setDepth(4),L=x0-8,R=x1+8,H=90;
    quay.fillStyle(0x05070f,1).fillRect(L-5,y+1,R-L+10,H);
    quay.fillGradientStyle(0x1d4a63,0x1d4a63,0x060d1c,0x060d1c,1).fillRect(L,y+7,R-L,H);
    quay.fillGradientStyle(0x04060e,0x04060e,0x04060e,0x04060e,.75,.75,0,0).fillRect(L,y+7,R-L,16); /* 船底的影子 */
    for(const [x,w] of [[L-9,9],[R,9]]){quay.fillStyle(0x3b4660,1).fillRect(x,y,w,H);quay.fillStyle(0x8fa3c4,.8).fillRect(x,y,w,3);quay.fillStyle(0x05070f,.6).fillRect(x===R?x:x+w-2,y+3,2,H)}
    /* 月光碎在水面上：幾道短波紋慢慢左右晃 */
    [[.24,34,46],[.62,42,58],[.4,54,38],[.78,64,30]].forEach(([k,dy,w],i)=>{
      const wave=s.add.ellipse(L+(R-L)*k,y+dy,w,2.4,i%2?0x7fc4dc:0xb9e2ee,.42).setDepth(4.05);
      if(!s.fxReduced)s.tweens.add({targets:wave,x:wave.x+(i%2?-9:9),scaleX:.7,alpha:.2,duration:1500+i*260,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    });
    return {op,box,x0,x1,y};
  },
  /* ---------- 左右出口：拱框、鐵柵（barrier.js）、跨區名 ---------- */
  buildSide(room,st,op,width){
    const s=room.s,right=op.dir==="right",y=this.y(op),zone=Castle.zoneOf(op.to);
    if(op.arch!==false){
      const key=/^ch1/.test(room.zoneId)?"p93-arch-crypt":"p93-arch",scale=y<GROUND_Y-120?.36:.5;
      /* 半截石拱：柱子貼在畫面邊、拱往房內彎 */
      if(s.textures.exists(key))s.add.image(right?width+6:-6,y+2,key).setOrigin(right?126/128:2/128,319/320).setFlipX(right).setScale(scale).setDepth(8);
    }
    this.barrier(room,st,op,width); /* 擋著的時候要看得到：落下的鐵柵（barrier.js） */
    if(zone&&zone!==room.zoneId){ /* 只有跨大區的路口，走近才淡入區名 */
      const high=y<GROUND_Y-120,t=s.add.text(right?width-(high?270:120):(high?270:120),high?y-60:y-190, /* 高處的出口：字放在拱門內側，不壓到上方按鈕與小地圖 */
        Castle.zone(zone)?.name||"",{fontFamily:FLOAT_FONT,fontSize:"22px",color:"#e8ecff",stroke:"#120a1c",strokeThickness:5}).setOrigin(.5).setDepth(9.35).setAlpha(0);
      st.names.push({t,x:right?width:0,y});
    }
  },
});
