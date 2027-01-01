/* 城門・水道三房：水池、水閘與浮台的機關與房間資料。 */
"use strict";
Object.assign(ZONE_PARTS,{
  /* 水池：full 滿／false 空。水面慢慢升降；dryAfter＝拿到那把鑰匙後水全部退掉 */
  pool(room,d){
    const s=room.s,color=d.color||"drop",c=ZONE_WATER[color],empty=GROUND_Y+14,front=s.add.graphics().setDepth(10.52),back=s.add.graphics().setDepth(2.6);
    for(const x of [d.x1-12,d.x2-2])stoneSlab(s,x,GROUND_Y-16,14,16).setDepth(6).setTint(ZONE_STONE); /* 池邊石沿 */
    back.fillStyle(0x05070f,.55).fillRect(d.x1,GROUND_Y-12,d.x2-d.x1,12);
    back.lineStyle(2,c.pipe,.45).strokeRect(d.x1,GROUND_Y-12,d.x2-d.x1,12);
    const FY=d.floatY??ZONE_FLOAT,w=d.x2-d.x1,deep=GROUND_Y+8-FY,hex="#"+c.main.toString(16).padStart(6,"0");
    const water=s.add.tileSprite(d.x1,FY,w,deep,zoneArt(room,"z-cv-water-"+color+(d.floatY?"-"+FY:""),256,deep,(ctx,bg,fade)=>{
      const [img,ox,oy]=zoneMat(room,bg).water;
      if(img)ctx.drawImage(img,ox,oy,620,170,0,0,256,deep);else{ctx.fillStyle=hex;ctx.fillRect(0,0,256,deep)}
      ctx.globalCompositeOperation="color";ctx.fillStyle=hex;ctx.fillRect(0,0,256,deep);
      ctx.globalCompositeOperation="screen";ctx.fillStyle=fade(0,0,0,deep,[[0,hex],[.5,"rgba(0,0,0,0)"]]);ctx.globalAlpha=.55;ctx.fillRect(0,0,256,deep);
      ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
      ctx.fillStyle=fade(0,0,0,deep,[[0,"rgba(0,0,0,0)"],[1,"rgba(2,6,14,.72)"]]);ctx.fillRect(0,0,256,deep);
      for(let i=0;i<44;i++){const y=3+(i*29%(deep-16)),x=i*67%240,len=6+i*11%18;ctx.fillStyle="rgba(220,240,255,"+(.34-y/deep*.26)+")";ctx.fillRect(x,y,len,1)}
    })).setOrigin(0,0).setTileScale(.5,.5).setAlpha(.86).setDepth(10.5);
    const under=d.floatY?zoneSubmerged(room):null;
    const t={full:!!d.full,level:d.full?FY:empty,float:FY,x1:d.x1,x2:d.x2,
      set:(full,now)=>{if(t.full===full&&!now)return;t.full=full;if(now)t.level=full?FY:empty;else playSfx("dash")},
      dirty:()=>t.full!==!!d.full,
      reset:()=>{if(room.puzzleOpen)t.set(!!d.full)},
      solved:(flag,now)=>{if(now&&flag===room.data.solve)t.set(!(d.dryAfter&&zoneWorld().keys.includes(d.dryAfter))&&!!d.answer,true)},
      update:(time,dt)=>{
        if(d.dryAfter&&t.full&&zoneWorld().keys.includes(d.dryAfter))t.set(false);
        const want=t.full?FY:empty,step=dt*.09;t.level+=Phaser.Math.Clamp(want-t.level,-step,step);
        front.clear();const on=t.level<=GROUND_Y+4;water.setVisible(on);under?.(t);if(!on)return;
        water.y=t.level;const h=Math.max(1,GROUND_Y+8-t.level);if(Math.abs(water.height-h)>.5)water.setSize(w,h);
        water.tilePositionX=time*.012;water.tilePositionY=0;
        /* 水面線：下面一道暗、上面一道亮，再加幾點反光 */
        for(const [dy,width,tone,a] of [[2,4,0x04121c,.5],[0,2,0xd6f1ff,.75]]){
          front.lineStyle(width,tone,a).beginPath();
          for(let x=d.x1;;x+=12){const px=Math.min(x,d.x2),y=t.level+dy+Math.sin(px/21+time/260)*2.2;if(x===d.x1)front.moveTo(px,y);else front.lineTo(px,y);if(px>=d.x2)break}
          front.strokePath();
        }
        for(let i=0;i<w/44;i++){const gx=d.x1+((i*47+time*.02)%(w-14)),a=.5+Math.sin(time/300+i*2)*.4;front.fillStyle(0xffffff,Math.max(0,a)*.6).fillRect(gx,t.level+5+i*13%20,9,1.5)}
      }};
    return t;
  },
  /* 牆上的水管：顏色加圖案，從閥門接到它管的那一池 */
  pipe(room,d){
    const s=room.s,c=ZONE_WATER[d.color],hex="#"+c.pipe.toString(16).padStart(6,"0"),g=s.add.graphics().setDepth(2.52);
    const xs=d.points.map(p=>p[0]),ys=d.points.map(p=>p[1]),ox=Math.min(...xs)-16,oy=Math.min(...ys)-16;
    s.add.image(ox,oy,zoneArt(room,"z-cv-"+room.key+"-"+d.id,Math.max(...xs)-ox+16,Math.max(...ys)-oy+16,(ctx,bg,fade)=>{
      const src=zoneMat(room,bg).pipe;
      for(let i=1;i<d.points.length;i++){
        const [ax,ay]=d.points[i-1],[bx,by]=d.points[i],len=Math.hypot(bx-ax,by-ay),tube=zoneTube(src,hex,Math.ceil(len));
        ctx.save();ctx.translate(ax-ox,ay-oy);ctx.rotate(Math.atan2(by-ay,bx-ax));
        ctx.fillStyle="rgba(4,4,10,.65)";ctx.fillRect(-1,-8.5,len+2,18);ctx.drawImage(tube,0,-7,Math.ceil(len),14);tube.width=tube.height=0;
        ctx.fillStyle=hex;ctx.globalAlpha=.5;ctx.fillRect(0,-3.5,len,1.5);ctx.globalAlpha=1;
        ctx.restore();
      }
      const collar=(x,y,angle)=>zoneCollar(ctx,src,hex,x-ox,y-oy,angle);
      d.points.forEach(([x,y],i)=>{
        const near=d.points[i?i-1:1],angle=Math.atan2(y-near[1],x-near[0]);
        if(i&&i<d.points.length-1){
          const r=ctx.createRadialGradient(x-ox-3,y-oy-3,1,x-ox,y-oy,11);r.addColorStop(0,"#f6e2b0");r.addColorStop(.35,hex);r.addColorStop(1,"#14100c");
          ctx.fillStyle=r;ctx.beginPath();ctx.arc(x-ox,y-oy,10,0,7);ctx.fill();
          const next=d.points[i+1];
          for(const p of [near,next]){const a=Math.atan2(p[1]-y,p[0]-x);collar(x+Math.cos(a)*14,y+Math.sin(a)*14,a)}
        }else collar(x-Math.cos(angle)*5,y-Math.sin(angle)*5,angle);
      });
    })).setOrigin(0,0).setScale(.5).setDepth(2.5);
    const [ix,iy]=d.badge;g.fillStyle(0x04040a,.6).fillCircle(ix,iy+2,21).fillStyle(0x6a5226,1).fillCircle(ix,iy,20).fillStyle(0x0d1230,1).fillCircle(ix,iy,16);
    g.lineStyle(1.5,0xf2dca0,.8).strokeCircle(ix,iy,19).lineStyle(2,c.pipe,.9).strokeCircle(ix,iy,16);
    if(c.icon==="drop")room.drawIcon(g,"drop",ix,iy,1,0x6fd0ff);
    else{g.fillStyle(0xffd76a,1).fillCircle(ix,iy,7);g.lineStyle(2.5,0xffd76a,1);for(let a=0;a<8;a++){const r=a*Math.PI/4;g.lineBetween(ix+Math.cos(r)*10,iy+Math.sin(r)*10,ix+Math.cos(r)*15,iy+Math.sin(r)*15)}}
    return {};
  },
  /* 轉盤閥門：敲一下或按上，它管的水池滿／空互換 */
  valve(room,d){
    const s=room.s,B=d.base,c=ZONE_WATER[d.color];
    softShadow(s,d.x,B+4,80,12,.55);
    const hex="#"+c.pipe.toString(16).padStart(6,"0"),post=room.data.node==="engine"?zonePost(room,hex,d.color):valvePost(s,hex,d.color);
    s.add.image(d.x,B+2,post).setOrigin(.5,1).setScale(.5).setDepth(6.2);
    const key="z-valve-"+(d.color==="sun"?"gold":"blue"),has=s.textures.exists(key),im=s.add.image(d.x,B-72,has?key:zoneStandIn(s,62,62)).setDepth(6.4);
    if(has)im.setScale(94/im.height);
    room.plate(d.x,B-140,d.color==="sun"?"金閥門":"藍閥門");
    let turns=0;
    const t={r:66,y:B-72,glowAt:[d.x,B-72],box:{left:d.x-34,right:d.x+34,top:B-118,bottom:B-20},
      mark:()=>room.puzzleOpen?"new":"seen",
      use:()=>room.trigger(t),
      act:()=>{
        if(!d.keep&&zoneStuck(room,"水閥固定住了，水位就停在這裡。"))return; /* keep＝解開以後還能放水注水 */
        for(const id of d.pools){const p=room.thing(id);p.set(!p.full);room.say0(p.full?"嘩啦啦……水灌進來了。":"咕嚕嚕……水排掉了。")}
        room.tried(room.data.solve);playSfx("hit",{light:true});playCue("gear-equip",1.2);
        s.tweens.add({targets:im,angle:++turns*180,duration:420,ease:"Quad.Out"});
      },
      demo:()=>{s.fxRing(d.x,B-72,0x9fe8ff,1.6);s.tweens.add({targets:im,angle:{from:turns*180,to:turns*180+45},duration:320,yoyo:true,repeat:2})}};
    return t;
  },
  /* 鐵閘：上半是石牆，下半是鐵柵；水滿的時候關著，排乾就升上去 */
  grate(room,d){
    const s=room.s,H=210,top=GROUND_Y+6-H;
    if(s.textures.exists("z-door-stone"))s.add.image(d.x,-20,"z-door-stone").setOrigin(.5,0).setDisplaySize(96,top+26).setDepth(6.7);
    else s.add.rectangle(d.x,-20,88,top+26,0x3b4060).setOrigin(.5,0).setDepth(6.7);
    const im=s.textures.exists("z-grate")?s.add.image(d.x,GROUND_Y+6,"z-grate").setOrigin(.5,1).setDisplaySize(86,H).setDepth(6.6)
      :s.add.rectangle(d.x,GROUND_Y+6,70,H,0x2a2f45).setOrigin(.5,1).setDepth(6.6);
    stoneSlab(s,d.x-52,top-10,104,20).setDepth(6.8).setTint(ZONE_STONE);
    let want=false;
    const t={open:false,
      sync:()=>{
        const open=!room.thing(d.pool).full;if(open===want)return;want=open;s.tweens.killTweensOf(im);
        if(!open){t.open=false;s.tweens.add({targets:im,y:GROUND_Y+6,duration:420,ease:"Quad.In",onComplete:()=>{playSfx("hit",{crash:true});s.fxShake(160,.004)}})}
        else s.tweens.add({targets:im,y:top+20,duration:700,delay:350,ease:"Quad.InOut",onComplete:()=>{t.open=true}});
      },
      solved:(flag,now)=>{if(now&&flag===room.data.solve&&!room.thing(d.pool).full){want=true;t.open=true;im.y=top+20}}};
    room.walls.push({x:d.x,half:36,solid:true,art:im,shake:()=>Barrier.shake(s,im),on:()=>!t.open});
    return t;
  },
  /* 兩池中間的水閘：任一邊有水就關著，箱子過不去（只是畫面，推箱子的規則在 crate） */
  sluice(room,d){
    const s=room.s,g=s.add.graphics().setDepth(6.05);
    for(const x of [d.x-48,d.x+48])stonePillarStub(s,x,GROUND_Y-70,16).setDepth(6);
    const board=s.textures.exists("z-grate")?s.add.image(d.x,0,"z-grate").setOrigin(.5,0).setDisplaySize(84,66).setDepth(6.15)
      :s.add.rectangle(d.x,0,76,60,0x2a2f45).setOrigin(.5,0).setDepth(6.15);
    let lift=0;
    return {update:(time,dt)=>{
      const open=room.things.every(o=>o.type!=="pool"||!o.full&&o.level>GROUND_Y);
      lift=Phaser.Math.Clamp(lift+(open?dt:-dt)/450,0,1);
      const y=GROUND_Y-62-lift*96;board.y=y;g.clear();
      g.lineStyle(3,0x6b5a3a,1).lineBetween(d.x-30,0,d.x-30,y+4).lineBetween(d.x+30,0,d.x+30,y+4);
    }};
  },
  /* 會浮的木箱：只能停在固定的幾格。有水就推不動；那一格的池子滿了會浮起來當踏腳 */
  crate(room,d){
    const s=room.s,H=ZONE_CRATE,W=d.wide||H,ledge={x1:0,x2:0,top:9999,lift:true},floor=GROUND_Y-H; /* W＝箱子寬（可站的寬度） */
    const slotIm=s.textures.exists("z-slot")?s.add.image(d.slots[d.goal],GROUND_Y+4,"z-slot").setDisplaySize(112,24).setDepth(3.2):null;
    const slotGlow=s.add.image(d.slots[d.goal],GROUND_Y-8,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x5fd8ff).setScale(3,.8).setDepth(3.3);
    const art=(x,depth)=>{const im=zoneImg(s,"z-crate",x,GROUND_Y+4,H+4,depth,W+4);if(d.wide&&s.textures.exists("z-crate"))im.scaleX*=W/H;return im},im=art(d.slots[d.start],6.3);
    const pool=()=>room.thing(d.pools[t.slot]),lift={ledge,before:9999,step:()=>{},update:()=>{}};
    const place=x=>{t.x=x;im.x=x;ledge.x1=x-W/2;ledge.x2=x+W/2;t.box.left=x-W/2-4;t.box.right=x+W/2+4;t.glowAt[0]=x};
    /* 停下推到一半的動畫，畫面一定落在程式記的那一格：掉幀、切頁都一樣 */
    let slide=null;
    const settle=()=>{slide?.remove();slide=null;t.moving=false;place(d.slots[t.slot])};
    const wobble=text=>{room.say0(text);playSfx("hit",{light:true});s.tweens.add({targets:im,angle:{from:-5,to:5},duration:70,yoyo:true,repeat:2,onComplete:()=>im.setAngle(0)})};
    const soaked=()=>room.things.some(o=>o.type==="pool"&&o.full); /* 有水就推不動 */
    const t={r:66,slot:d.start,y:floor+H/2,moving:false,glowAt:[d.slots[d.start],floor+H/2],box:{left:0,right:0,top:floor-10,bottom:GROUND_Y},
      mark:()=>{const next=t.slot+(Math.sign(t.x-s.hero.x)||1);return room.puzzleOpen&&!soaked()&&next>=0&&next<d.slots.length?"new":"seen"},
      use:()=>room.trigger(t),
      act:by=>{
        if(t.moving||zoneStuck(room,"箱子卡在這裡就好。"))return;
        if(soaked()){wobble(room.things.some(o=>o.type==="sluice")?"水閘關著，箱子只晃了一下。先把水都排掉。":"箱子浮在水上推不動，先把水排掉。");return}
        const dir=by==="hit"?s.face:Math.sign(t.x-s.hero.x)||1,next=t.slot+dir;
        if(next<0||next>=d.slots.length){wobble(dir<0?"箱子到最左邊了。繞到箱子左邊，往右推。":"箱子到最右邊了。繞到箱子右邊，往左推。");return}
        t.slot=next;t.moving=true;room.tried(room.data.solve);playSfx("hit",{heavy:true});s.fxDust(t.x,GROUND_Y+2,1.2,.6);
        slide=s.tweens.addCounter({from:t.x,to:d.slots[next],duration:300,ease:"Quad.Out",onUpdate:tw=>place(tw.getValue()),onComplete:settle});
      },
      dirty:()=>t.slot!==(d.answerOn&&room.done(d.answerOn)?d.answer:d.start),
      reset:()=>{if(room.puzzleOpen){t.slot=d.start;settle()}},
      solved:(flag,now)=>{if(now&&(flag===room.data.solve||flag===d.answerOn)){t.slot=d.answer;settle()}},
      /* 水面高過地板就浮起來，頂面跟著水走，才站得上去；排乾就坐回地上（只是擺設） */
      sync:()=>{
        const p=d.pools[t.slot]&&pool(),wet=p&&p.level<GROUND_Y-30&&!t.moving,was=ledge.top;
        ledge.top=wet?Math.min(floor-2,p.level-30):9999;
        if(was>GROUND_Y)lift.before=ledge.top; /* 剛浮起來：只接從上面踩下來的人，站在旁邊的不會被吸上去 */
        t.base=GROUND_Y;t.box.top=(wet?ledge.top:floor)-6;t.box.bottom=wet?ledge.top+H:GROUND_Y;
        /* blocks＝箱身會擋月光（跟攻擊判定框分開，用實際高度） */
        if(d.blocks){const top=wet?ledge.top:floor;t.rect={left:t.x-W/2,right:t.x+W/2,top,bottom:top+H,crate:true}}
      },
      demo:()=>{const ghost=art(t.x,6.35).setAlpha(.45);s.tweens.add({targets:ghost,x:d.slots[d.goal],duration:1300,ease:"Sine.InOut",onComplete:()=>ghost.destroy()})},
      update:(time)=>{
        const wet=ledge.top<GROUND_Y;im.y=wet?ledge.top+H+Math.sin(time/300)*1.6:GROUND_Y+4;
        slotIm?.setAlpha(t.slot===d.goal?1:.75);slotGlow.setAlpha(t.slot===d.goal?.85:.35+Math.sin(time/260)*.18).setVisible(room.puzzleOpen);
        if(d.solveWhen==="float"&&room.puzzleOpen&&!t.moving&&t.slot===d.goal&&pool().full&&pool().level<=pool().float+2)room.solve(room.data.solve);
      }};
    place(d.slots[d.start]);
    room.lifts.push(lift);s.ledges.push(ledge);
    return t;
  },
  /* 天花板垂下來的感應板：木箱浮上來頂到它就亮 */
  plate(room,d){
    const s=room.s,fy=d.floatY??ZONE_FLOAT,y=fy-32,wide=d.wide||100,hang=wide*.4,g=s.add.graphics().setDepth(6);
    g.lineStyle(3,0x6b5a3a,1).lineBetween(d.x-hang,0,d.x-hang,y-wide*.52).lineBetween(d.x+hang,0,d.x+hang,y-wide*.52);
    const im=s.add.image(d.x,y+2,s.textures.exists("z-plate-off")?"z-plate-off":zoneStandIn(s,wide,22)).setOrigin(.5,1).setDepth(6.5);
    const fit=key=>{if(s.textures.exists(key)){im.setTexture(key);im.setScale(wide/im.width)}};
    /* 箱子浮著頂在正下方才算壓住 */
    const pressed=()=>{const crate=room.thing(d.crate),pool=room.thing(d.pool);return crate.slot===d.slot&&!crate.moving&&pool.full&&pool.level<=pool.float+2};
    let on=room.done(room.data.solve)||!!d.unlock&&room.done(d.unlock);fit(on?"z-plate-on":"z-plate-off"); /* 解過的重進不再響一次 */room.plate(d.x,y-(d.wide?52:82),"感應板");
    return {pressed,update:()=>{
      const push=pressed();
      if(push&&d.unlock&&!room.done(d.unlock)){room.solve(d.unlock);room.say0("感應板壓下，鏡子的鐵鍊鬆了。")}
      const now=room.done(room.data.solve)||!!d.unlock&&room.done(d.unlock)||push;
      if(now!==on){on=now;fit(now?"z-plate-on":"z-plate-off");if(now){playCue("quiz-ok",1.3);s.fxRing(d.x,y-20,0x9fe8ff,1.4)}}
    }};
  }
});

Object.assign(ZONES.rooms,{
  /* ---------- 水道一：認識排水 ---------- */
  water1:{name:"地下水道・引水口",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[{x1:545,x2:665,top:345}],solve:"water1",show:"valve",
    steps:[{x1:80,x2:240,top:360,mat:"iron"},{x1:80,x2:245,top:250,mat:"iron"},{x1:195,x2:365,top:140,mat:"iron"}],
    afterMobs:{mobs:[[725,"imp"],[890,"skeleton"]],range:[300,940]},
    goal:"目標：讓鐵閘升起來",doneGoal:"目標：走進下一間",
    intro:"鐵閘泡在水裡，關得緊緊的。牆上的水管接著那個藍色閥門。",doneText:"水排掉了，鐵閘升起來了！",
    keeperTalk:["閥門轉一下水就動，不用等誰。下一間有個會浮的箱子。"],
    hints:[{at:40,text:"順著藍色水管看過去，它接到哪裡？"},
      {at:80,text:"敲一下藍閥門。",glow:"valve"},
      {at:120,text:"看好了：閥門一轉，池子裡的水就會動。",glow:"valve",demo:"valve"}],
    rule:room=>{if(!room.thing("pool").full&&room.thing("grate").open)room.solve("water1")},
    things:[
      {type:"door",id:"back",x:90,to:"court",at:"water",label:"回前庭"},
      {type:"lamp",id:"lamp",x:905},
      {type:"pipe",id:"pipe",color:"drop",points:[[300,390],[300,200],[500,200],[500,456]],badge:[400,200]},
      {type:"valve",id:"valve",x:300,color:"drop",pools:["pool"]},
      {type:"pool",id:"pool",x1:420,x2:860,full:true,answer:false},
      {type:"chest",id:"water-chest",x:605,base:345},
      {type:"grate",id:"grate",x:760,pool:"pool"},
      zoneNext(1090,"water2","water1")]},
  /* ---------- 水道二：先擺箱子，再注水 ---------- */
  water2:{name:"地下水道・浮箱間",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[{x1:735,x2:1170,top:285}],solve:"water2",show:"crate",
    goal:"目標：爬上高台的門",doneGoal:"目標：踩著箱子上高台",
    intro:"高台上有扇門，跳不上去。地上有個會浮的箱子，和一格發亮的卡槽。",doneText:"箱子浮起來卡住了！",
    keeperTalk:["浮起來的箱子可以踩。"],
    hints:[{at:40,text:"箱子浮起來就能踩。要讓它浮在哪裡，才搆得到高台？",when:room=>room.thing("crate").slot!==2},
      {at:80,text:"趁沒水的時候，把箱子敲到發亮的卡槽。",glow:"crate",when:room=>room.thing("crate").slot!==2},
      {at:120,text:"箱子推到卡槽，再轉金閥門注水。",glow:"valve",demo:"crate"}],
    ambush:{flag:"water2-fight",mobs:[[420,"imp"],[500,"skeleton"],[610,"grimoire"]]},
    things:[
      {type:"door",id:"back",x:90,to:"water1",at:"next",label:"回上一間"},
      {type:"pipe",id:"pipe",color:"sun",points:[[270,390],[270,200],[500,200],[500,456]],badge:[385,200]},
      {type:"valve",id:"valve",x:270,color:"sun",pools:["pool"]},
      {type:"pool",id:"pool",x1:360,x2:720,color:"sun",full:false,answer:true},
      {type:"crate",id:"crate",slots:[430,550,670],pools:["pool","pool","pool"],start:0,goal:2,answer:2,solveWhen:"float"},
      {type:"lamp",id:"lamp",x:800},
      zoneNext(880,"water3","water2",{base:285,needMsg:"高台的門卡著。要讓箱子浮在發亮的卡槽上。",...zoneGuarded("water2-fight")})]},
  /* ---------- 水道三：兩個水池，順序不能錯 ---------- */
  water3:{name:"地下水道・雙水池",node:"water",width:1170,bg:"z-bg-water",ledge:"iron",gaps:[],platforms:[],solve:"water3",show:"crate",
    steps:[[1120,360],[1320,250],[1200,140]].map(([x1,top])=>({x1,x2:x1+160,top,mat:"iron",when:()=>castleOn()&&zoneWorld().short.includes("water")})), /* v95 往上回歇腳間 */
    goal:"目標：讓箱子頂到右邊的感應板",
    doneGoal:textTable(
      [w=>w.keys.includes("drop"),"目標：踩右邊的石台往上回前庭"],
      "目標：拿走水滴鑰匙"),
    intro:"箱子浮在左邊的金色水池裡。右邊的藍色水池上面，吊著一塊感應板。",doneText:"感應板亮了，石門升起來了！",
    keeperTalk:["水閘只有兩邊都沒水的時候才打開。"],
    hints:[{at:40,text:"箱子要到右邊去，可是中間的水閘關著。什麼時候它才會開？",when:room=>room.thing("crate").slot<2},
      {at:80,text:"兩個水池都排空，箱子才推得過去。",glow:"gold",when:room=>room.thing("crate").slot<2},
      {at:120,text:"排左池，把箱子敲到右邊的卡槽，再注滿右池。",glow:"crate",demo:"crate"}],
    things:[
      {type:"door",id:"back",x:90,to:"water2",at:"next",label:"回上一間"},
      {type:"lamp",id:"lamp",x:320},
      {type:"pipe",id:"pipeL",color:"sun",points:[[240,390],[240,205],[375,205],[375,456]],badge:[307,205]},
      {type:"pipe",id:"pipeR",color:"drop",points:[[858,390],[858,205],[790,205],[790,456]],badge:[824,205]},
      {type:"valve",id:"gold",x:240,color:"sun",pools:["left"]},
      {type:"pool",id:"left",x1:345,x2:535,color:"sun",full:true,answer:false,dryAfter:"drop"},
      {type:"sluice",id:"sluice",x:598},
      {type:"pool",id:"right",x1:662,x2:812,full:false,answer:true,dryAfter:"drop"},
      {type:"crate",id:"crate",slots:[430,598,737],pools:["left",null,"right"],start:0,goal:2,answer:2,solveWhen:"float"},
      {type:"plate",id:"plate",x:737,crate:"crate",pool:"right",slot:2},
      {type:"valve",id:"blue",x:858,color:"drop",pools:["right"]},
      {type:"stone",id:"stone",x:940,flag:"water3"},
      {type:"key",id:"key",x:1000,key:"drop",short:"water",need:"water3",way:"右邊伸出石台，往上跳就是歇腳間。"},
      {type:"cut",id:"art-cut-water",x:1280,ring:120,op:"short-water",open:()=>zoneCityShort("water"),flag:"cut-water",label:"水道的捷徑打通了：踩著石台往上，經過歇腳間回前庭。"},
      {type:"door",id:"home",x:1112,to:"court",at:"water",label:"回前庭",ready:room=>zoneWorld().keys.includes("drop"),needMsg:"台座上的鑰匙還沒拿。"}]}
});
