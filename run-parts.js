"use strict";
/* v94 跑圖房的機關零件：崩落石台、移動平台、擺錘刀、地刺、落下吊燈、裂牆、寶箱剪影、畫板，
   加一個管「安全落腳點、遭遇波次、近景剪影」的控制器。房間資料直接擺 {type:"run-…"}，做法見 docs/v94/跑圖與新怪.md。
   掉下去或踩到機關只扣 8% 血（不會因此倒下），回到最近一次踩穩的石台。圖都是現場畫的，之後可換成正式圖。 */
const RUN_TRAP={ratio:.08,again:900,safe:1200,edge:40};
const RUN_CRUMBLE={shake:.5,gone:3};
const RUN_SPIKE={off:1.4,on:.9,warn:.4,height:30};
const RUN_LAMP={sway:.6,gravity:2200,down:2.4,damage:60};
const RUN_BLADE_R=28;

/* 正式素材的固定路徑：圖還沒到或載入失敗，零件就用程式畫的樣子。size.json 記每樣道具「可站的上緣」在圖裡往下幾像素 */
const RUN_ART={dir:"assets/hd94/",size:null,
  props:{"run-crumble":"ledge-broken","run-mover":"lift","run-blade":"pendulum","run-spikes":"spikes","run-lamp":"chandelier","run-wall":"crack-wall"}};
/* 一間房要抓哪些圖（Castle.roomTextures 會一起載）；房間資料的 art 是背景名 */
function runArtFiles(key){
  const d=typeof ZONES!=="undefined"&&ZONES.rooms[key];if(!d)return [];
  const names=new Set((d.things||[]).map(t=>RUN_ART.props[t.type]).filter(Boolean));
  return [...(d.art?[["run-bg-"+d.art,RUN_ART.dir+"bg/"+d.art+".webp"]]:[]),...[...names].map(n=>["run-art-"+n,RUN_ART.dir+"props/"+n+".webp"])];
}
const runArt=(s,name)=>s.textures.exists("run-art-"+name)?"run-art-"+name:null;
/* 站得上去的道具：寬度照石台，可站的上緣對齊 top */
function runSlab(s,name,fallback,x,top,w){
  const key=runArt(s,name);if(!key)return stoneImage(s,fallback,x,top,6.2);
  const src=s.textures.get(key).getSourceImage(),e=RUN_ART.size?.[name],stand=e?.top??e?.stand??0;
  return s.add.image(x,top,key).setOrigin(0,stand/src.height).setScale(w/src.width).setDepth(6.2);
}

/* 這間房的共用狀態：第一個用到的零件建立 */
function runCtl(room){
  if(room.run)return room.run;
  if(!RUN_ART.size){RUN_ART.size={};fetch(RUN_ART.dir+"props/size.json").then(r=>r.ok?r.json():{}).then(j=>{RUN_ART.size=j}).catch(()=>{})}
  const s=room.s;
  const run=room.run={hazards:[],safe:null,at:-1e9,falls:0, /* safe＝null：還沒踩穩過，用進房的落點（那時缺口修正過了） */
    near:x=>Math.abs(s.hero.x-x)<640,
    sound(name,x,opts){if(run.near(x))playSfx(name,opts)},
    trap(text,fell){
      const now=s.time.now;
      if(s.dead||s.ended||room.phase==="scene")return false;
      if(!fell&&(now<s.invulnUntil||s.wolfSafe?.()))return false;
      const hurt=now-run.at>=RUN_TRAP.again,h=s.hero,[x,y]=run.safe||room.safe;
      run.at=now;run.falls++;
      if(typeof Carry!=="undefined")Carry.cancel();
      if(hurt){
        const lose=Math.min(Math.max(1,Math.round(s.maxhp*RUN_TRAP.ratio)),s.hp-1);
        if(lose>0){s.hp-=lose;s.floatText(x,y-110,"-"+lose,"#ff8a8a",26)}
        playSfx("hurt");
      }
      s.clearTrail?.();
      room.place(x,y);s.invulnUntil=now+RUN_TRAP.safe;s.drawHud();
      s.cameras.main.scrollX=Phaser.Math.Clamp(x-585,-s.padL,Math.max(-s.padL,room.data.width+s.padR-1170)); /* 直接切過去，不讓鏡頭橫掃半間房 */
      if(!s.fxReduced)s.cameras.main.fadeIn(220,5,6,20);
      s.fxSpark(x,y-50,.9,0xbfd6ff,.7);
      room.say0(text);
      return true;
    },
    /* 只記「一直都在」的落腳點：地面或固定石台，離缺口、邊緣和機關遠一點 */
    track(){
      const b=s.hero.body,x=s.hero.x,foot=b.bottom;
      if(s.dead||s.flying||s.autoForm||room.rider||!b.blocked.down||s.time.now<s.hurtUntil||s.time.now<run.at+300)return;
      let a=0,c=room.data.width;
      if(Math.abs(foot-GROUND_Y)<4){
        for(const g of room.openGaps()){if(g.to<=x)a=Math.max(a,g.to);else if(g.from>=x)c=Math.min(c,g.from);else return}
        for(const w of room.walls){if(!w.on())continue;if(w.x<=x)a=Math.max(a,w.x+w.half);else c=Math.min(c,w.x-w.half)}
      }else{
        const p=s.ledges.find(p=>!p.lift&&Math.abs(p.top-foot)<4&&x>=p.x1&&x<=p.x2);
        if(!p)return;
        a=p.x1;c=p.x2;
      }
      if(c-a<RUN_TRAP.edge*2)return;
      const to=Phaser.Math.Clamp(x,a+RUN_TRAP.edge,c-RUN_TRAP.edge);
      if(run.hazards.some(h=>Math.abs(h.top-foot)<8&&to>h.x1-30&&to<h.x2+30))return;
      run.safe=[to,Math.round(foot)];
    }
  };
  room.onFall=()=>run.trap("掉下去了！扣一點血，回到剛才踩穩的地方。",true);
  return run;
}

/* 程式畫的圖形每一格都要重新算點，很吃效能：畫一次存成貼圖再用。box＝[左,上,寬,高]（相對 x,y，x,y 也是旋轉縮放的中心） */
function runBake(s,key,x,y,[bx,by,w,h],draw){
  w=Math.ceil(w);h=Math.ceil(h);
  if(!s.textures.exists(key)){const g=s.make.graphics({x:0,y:0},false);g.translateCanvas(-bx,-by);draw(g);g.generateTexture(key,w,h);g.destroy()}
  return s.add.image(x,y,key).setOrigin(-bx/w,-by/h);
}

/* 主角（受擊箱，和怪打不打得到同一個）有沒有碰到一塊矩形 */
const runTouch=(s,left,right,top,bottom)=>{const b=s.heroHurtBox();return b.right>left&&b.left<right&&b.bottom>top&&b.top<bottom};

/* 石塊貼圖：裂痕（崩落石台）與銅邊（移動平台） */
function runSlabKey(s,kind,w){
  return stoneArt(s,"stone-slab-run-"+kind+w,w,30,({ctx,cut,fill,fade})=>{
    cut(525,38,w*2.4,62,0,0,w,24);
    if(kind==="crk"){
      fill("rgba(214,170,120,.30)",0,0,w,24);
      fill(fade(0,0,0,24,["rgba(0,0,0,0)","rgba(0,0,0,.2)","rgba(0,0,0,.6)"]),0,0,w,24);
      ctx.strokeStyle="rgba(12,8,16,.9)";ctx.lineWidth=1.6;
      for(let x=18;x<w-8;x+=34){ctx.beginPath();ctx.moveTo(x,2);ctx.lineTo(x+7,9);ctx.lineTo(x-2,14);ctx.lineTo(x+5,24);ctx.stroke()}
      fill("#ffe3b0",0,0,w,3);
      ctx.fillStyle="rgba(10,8,20,.85)";
      for(let x=10;x<w-14;x+=27){ctx.beginPath();ctx.moveTo(x,24);ctx.lineTo(x+7,30);ctx.lineTo(x+13,24);ctx.fill()}
    }else{
      fill("rgba(120,150,230,.24)",0,0,w,24);
      fill(fade(0,0,0,24,["rgba(0,0,0,0)","rgba(0,0,0,.5)"]),0,0,w,24);
      fill("#c9a227",0,0,w,4);fill("#fff0b8",0,0,w,1.5);fill("#8a6a18",0,19,w,5);
      ctx.fillStyle="#e8c65a";
      for(let x=9;x<w-4;x+=22){ctx.beginPath();ctx.arc(x,21.5,2,0,Math.PI*2);ctx.fill()}
    }
  });
}

/* 細吊鏈：一節一節的鏈環，看起來不像格線 */
function runChain(s,x,depth,alpha){
  const key=stoneArt(s,"stone-slab-run-chain",8,14,({ctx})=>{
    ctx.strokeStyle="#98a2cc";ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(4,7,2.6,5.6,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="#98a2cc";ctx.fillRect(3.2,0,1.6,3);ctx.fillRect(3.2,11,1.6,3);
  });
  return s.add.tileSprite(x,0,8,10,key).setOrigin(.5,0).setTileScale(.5).setDepth(depth).setAlpha(alpha);
}

/* {type:"run-course",waves:[{zone:[a,b],mobs:[...]}],backdrop:"bridge"|"pipes"|"tower"} 主角走進 zone 才出那一波 */
function runCoursePart(room,d){
  const s=room.s,run=runCtl(room),sent=new Set();
  if(d.backdrop&&!s.fxReduced)runBackdrop(s,d.backdrop,room.data.width);
  return {
    waves:d.waves||[],sent,
    update(){
      run.track();
      const x=s.hero.x;
      (d.waves||[]).forEach((w,i)=>{
        if(sent.has(i)||s.dead||x<w.zone[0]||x>w.zone[1])return;
        sent.add(i);
        const mobs=room.availableMobs(w.mobs,100*(i+1)).filter(({m})=>Math.abs(m[0]-x)>200);
        room.spawnRoomMobs(mobs,true,false);
      });
    }
  };
}

/* 近一層的剪影，走動時比背景快，看得出深度。減少動畫時不畫。只畫一段（寬 period），用重複貼圖鋪滿 */
const RUN_BACK={
  bridge:{period:390,left:-130,draw(g){
    const dark=0x070a18,rim=0x6f86c8;
    g.fillStyle(dark,.42).fillRect(10,90,34,400).fillRect(0,80,54,16);
    g.fillTriangle(2,80,27,42,52,80);
    g.lineStyle(2,rim,.28).lineBetween(44,96,44,470);
    for(const at of [27,27-390]){ /* 垂下來的索跨到下一段：兩邊都畫才接得起來 */
      g.lineStyle(3,dark,.45).beginPath();
      for(let i=0;i<=16;i++){const t=i/16,px=at+390*t,py=92+Math.sin(Math.PI*t)*150;i?g.lineTo(px,py):g.moveTo(px,py)}
      g.strokePath();
    }
  }},
  pipes:{period:420,left:-90,draw(g){
    g.fillStyle(0x070a18,.42).fillRect(10,0,34,480);
    for(const y of [64,236,400])g.fillRoundedRect(1,y,52,20,5);
  }},
  tower:{period:380,left:-140,draw(g){
    g.fillStyle(0x070a18,.45).fillRect(40,0,50,480);
    g.fillTriangle(2,480,40,260,40,480);g.fillTriangle(128,480,90,260,90,480);
    for(let y=120;y<420;y+=140){g.fillStyle(0xffd98a,.14).fillRoundedRect(58,y,14,32,{tl:7,tr:7,bl:0,br:0})}
  }}
};
function runBackdrop(s,kind,width){
  const speed=.5,span=(width-1170)*speed+1170+400,b=RUN_BACK[kind]||RUN_BACK.tower,key="run-g-back-"+kind;
  if(!s.textures.exists(key)){const g=s.make.graphics({x:0,y:0},false);b.draw(g);g.generateTexture(key,b.period,512);g.destroy()}
  return s.add.tileSprite(b.left,0,span+200,512,key).setOrigin(0,0).setDepth(1.6).setScrollFactor(speed,0);
}

/* {type:"run-crumble",x1,x2,top} 站上去抖 0.5 秒掉下去，3 秒後長回來 */
function runCrumblePart(room,d){
  const s=room.s,run=runCtl(room),top=d.top??GROUND_Y,w=d.x2-d.x1,mid=(d.x1+d.x2)/2,ledge={x1:d.x1,x2:d.x2,top,lift:true};
  for(const x of [d.x1+10,d.x2-10])runChain(s,x,2.6,.4).setSize(8,top);
  const img=runSlab(s,"ledge-broken",runSlabKey(s,"crk",w),d.x1,top,w);
  s.ledges.push(ledge);
  let state="idle",t=0,dust=0;
  const set=v=>{state=v;t=0};
  const part={ledge,get state(){return state},
    step(dt){
      if(state==="idle"){if(room.rider===part){set("shake");dust=0;run.sound("door-locked",mid,{rate:.8})}return}
      t+=dt;
      if(state==="shake"&&t>=RUN_CRUMBLE.shake){
        ledge.top=GROUND_Y+600;set("gone");run.sound("land-hard",mid,{rate:.8});
        s.fxDust(mid,top+10,1.1,.7);
        s.tweens.add({targets:img,y:top+150,angle:d.x1%2?7:-7,alpha:0,duration:520,ease:"Quad.in"});
      }else if(state==="gone"&&t>=RUN_CRUMBLE.gone){
        if(runTouch(s,d.x1,d.x2,top-2,top+30))return;
        ledge.top=top;set("idle");s.tweens.killTweensOf(img);
        img.setPosition(d.x1,top).setAngle(0).setAlpha(0);s.tweens.add({targets:img,alpha:1,duration:260});
      }
    },
    update(time,dt){
      if(state!=="shake")return;
      img.x=d.x1+Math.sin(time/18)*2.5;img.y=top+Math.sin(time/23)*1.5;
      if((dust-=dt)<=0){dust=140;s.fxDust(Phaser.Math.Between(d.x1+8,d.x2-8),top+28,.45,.55)}
    }
  };
  room.lifts.push(part);
  return part;
}

/* {type:"run-mover",x1,x2,top,to:{x:位移,top:高度},period,pause,phase} 兩點之間來回，載著人走 */
function runMoverPart(room,d){
  const s=room.s,w=d.x2-d.x1,to=d.to||{},dur=d.period??2.2,pause=d.pause??.7,cycle=dur+pause;
  const ledge={x1:d.x1,x2:d.x2,top:d.top,lift:true};
  runCtl(room);
  const chains=[0,1].map(()=>runChain(s,d.x1,2.6,.6)),img=runSlab(s,"lift",runSlabKey(s,"mov",w),d.x1,d.top,w);
  /* 軌道：看得出它會走到哪裡 */
  const ex=(to.x||0),ey=(to.top??d.top)-d.top; /* 相對起點中央 */
  runBake(s,"run-g-rail-"+[ex,ey].join("_"),d.x1+w/2,d.top+8,[Math.min(0,ex)-3,Math.min(0,ey)-3,Math.abs(ex)+6,Math.abs(ey)+6],g=>{
    g.fillStyle(0xc9a227,.45);
    for(let i=0,n=Math.max(2,Math.round(Math.hypot(ex,ey)/20));i<=n;i++)g.fillCircle(ex*i/n,ey*i/n,2);
  }).setDepth(2.5);
  s.ledges.push(ledge);
  let clock=(d.phase??0)*cycle*2;
  const draw=()=>{
    img.setPosition(ledge.x1,ledge.top);
    chains.forEach((c,i)=>{c.x=i?ledge.x2-10:ledge.x1+10;c.setSize(8,Math.max(4,ledge.top))});
  };
  const part={ledge,
    step(dt){
      clock+=dt;
      const c=clock%(cycle*2);
      let p=c<cycle?Math.min(1,c/dur):1-Math.min(1,(c-cycle)/dur);
      p=p*p*(3-2*p);
      const x1=d.x1+(to.x||0)*p,dx=x1-ledge.x1;
      if(room.rider===part&&dx){const b=s.hero.body;b.position.x+=dx;b.updateCenter();room.lastX+=dx}
      ledge.x1=x1;ledge.x2=x1+w;ledge.top=d.top+((to.top??d.top)-d.top)*p;
    },
    update:draw
  };
  draw();
  room.lifts.push(part);
  return part;
}

/* {type:"run-blade",x,len,y,arc,period,phase,floor} 擺錘刀：影子先到、刀後到，刀盪到面前時跳過去（幅度小才跳得過，不要加大） */
function runBladePart(room,d){
  const s=room.s,run=runCtl(room),floor=d.floor??GROUND_Y,py=d.y??24,len=d.len??(floor-48-py);
  const arc=Phaser.Math.DegToRad(d.arc??20),period=d.period??2.6,reach=len*Math.sin(arc);
  const arm=s.add.container(d.x,py).setDepth(7.2),art=runArt(s,"pendulum");
  if(art){const im=s.add.image(0,0,art).setOrigin(.5,0);im.setScale(len/im.height);arm.add(im)} /* 整支擺錘：上緣是軸，下緣是刀 */
  else{
    arm.add(runChain(s,0,7.2,1).setSize(8,len-40).setPosition(0,0));
    arm.add(runBake(s,"run-g-blade-"+len,0,0,[-58,len-58,116,66],g=>{
      g.fillStyle(0x3a4163,1).fillRect(-5,len-46,10,30);
      /* 月牙刀 */
      g.fillStyle(0xdfe7ff,1).beginPath();g.arc(0,len-38,52,Math.PI*.12,Math.PI*.88,false);g.arc(0,len-58,54,Math.PI*.74,Math.PI*.26,true);g.closePath();g.fillPath();
      g.lineStyle(2.5,0xffffff,.95).beginPath();g.arc(0,len-38,52,Math.PI*.12,Math.PI*.88,false);g.strokePath();
      g.fillStyle(0xc9a227,1).fillCircle(0,len-18,8);
    }));
  }
  runBake(s,"run-g-pivot",d.x,py,[-16,-16,32,32],g=>g.fillStyle(0x0b1020,1).fillCircle(0,0,13).lineStyle(3,0xc9a227,.9).strokeCircle(0,0,13)).setDepth(2.4);
  /* 掃過的範圍一直畫在地上：走進去以前就看得出危險 */
  const span=Math.ceil(reach+20);
  runBake(s,"run-g-mark-"+span,d.x,floor+4,[-span-2,-3,span*2+14,6],g=>{
    g.lineStyle(3,0xe5654f,.55);
    for(let x=-span;x<span;x+=18)g.lineBetween(x,0,x+9,0);
  }).setDepth(5.4);
  const shadow=s.add.ellipse(d.x,floor+3,96,13,0x000000,.4).setDepth(5.5);
  run.hazards.push({x1:d.x-reach-30,x2:d.x+reach+30,top:floor});
  let clock=(d.phase??0)*period,side=0;
  const part={tip:{x:d.x,y:py+len},
    update(time,dt){
      if(!QuestUi.open)clock+=dt/1000;
      const a=arc*Math.sin(clock*Math.PI*2/period),x=d.x+Math.sin(a)*len,y=py+Math.cos(a)*len-18;
      arm.rotation=-a;part.tip.x=x;part.tip.y=y;
      const low=1-Math.abs(a)/arc;
      shadow.setPosition(x,floor+3).setAlpha(.18+low*.34).setScale(.6+low*.55,1);
      const now=Math.sign(a)||side;
      if(side&&now!==side)run.sound("swing-claw",d.x,{rate:.65});
      side=now;
      if(QuestUi.open||s.dead)return;
      const b=s.heroHurtBox(),cx=Phaser.Math.Clamp(x,b.left,b.right),cy=Phaser.Math.Clamp(y,b.top,b.bottom);
      if(Math.hypot(x-cx,y-cy)<RUN_BLADE_R&&run.trap("被擺錘刀掃到了！刀盪到面前時，跳過去。"))s.fxSpark(x,y,1.2,0xffd98a,.9);
    }
  };
  return part;
}

/* {type:"run-spikes",x1,x2,top,off,on,phase} 地刺：縮着 1.4 秒、伸出 0.9 秒，出來前會抖 */
function runSpikesPart(room,d){
  const s=room.s,run=runCtl(room),top=d.top??GROUND_Y,w=d.x2-d.x1,off=d.off??RUN_SPIKE.off,on=d.on??RUN_SPIKE.on,cycle=off+on;
  runBake(s,"run-g-plate-"+w,d.x1,top,[-2,-6,w+4,12],g=>g.fillStyle(0x10132a,1).fillRect(0,-4,w,8).lineStyle(2,0xe5654f,.75).strokeRect(0,-4,w,8)).setDepth(5.6);
  const art=runArt(s,"spikes"),n=Math.max(2,Math.floor(w/18)),gap=w/n;
  const teeth=art?s.add.image(d.x1,top,art).setOrigin(0,1).setDisplaySize(w,RUN_SPIKE.height+6)
    :runBake(s,"run-g-teeth-"+w,d.x1,top,[0,-RUN_SPIKE.height-1,w,RUN_SPIKE.height+2],g=>{
      for(let i=0;i<n;i++){
        const x=gap*(i+.5);
        g.fillStyle(0xaab4d8,1).fillTriangle(x-8,0,x,-RUN_SPIKE.height,x+8,0);
        g.fillStyle(0xeef3ff,1).fillTriangle(x-2,0,x,-RUN_SPIKE.height,x+2,0);
      }
    });
  teeth.setDepth(7.1);
  const full=teeth.scaleY;teeth.scaleY=0;
  run.hazards.push({x1:d.x1,x2:d.x2,top});
  let clock=(d.phase??0)*cycle,was="in";
  const part={out:false,
    update(time,dt){
      if(!QuestUi.open)clock+=dt/1000;
      const c=clock%cycle,state=c>=off?"out":c>off-RUN_SPIKE.warn?"warn":"in";
      if(state!==was){if(state==="warn")run.sound("ui-click",d.x1,{rate:1.5});else if(state==="out")run.sound("foe-blade",d.x1,{rate:1.2});was=state}
      const want=state==="out"?1:state==="warn"?.24:0;
      teeth.scaleY+=(want*full-teeth.scaleY)*Math.min(1,dt/45);
      teeth.x=d.x1+(state==="warn"?Math.sin(time/16)*2:0);
      part.out=state==="out";
      if(part.out&&!QuestUi.open&&!s.dead&&runTouch(s,d.x1+6,d.x2-6,top-RUN_SPIKE.height+6,top+2))run.trap("被地刺扎到了！看它縮回去再過。");
    }
  };
  return part;
}

/* {type:"run-lamp",x,y,floor} 落下吊燈：走到下面先晃再掉；跳起來打斷鏈子，可以砸底下的怪 */
function runLampPart(room,d){
  const s=room.s,run=runCtl(room),floor=d.floor??GROUND_Y,y=d.y??210,has=k=>s.textures.exists(k);
  const chain=runChain(s,d.x,6.4,.95).setTint(0xd8c27a);
  const drawChain=to=>chain.setSize(8,Math.max(4,to)).setVisible(true);
  const hung=runArt(s,"chandelier")||"h-lamp";
  const img=has(hung)?s.add.image(d.x,y,hung).setOrigin(.5,1).setDisplaySize(100,102).setDepth(6.6)
    :s.add.rectangle(d.x,y,80,40,0xc9a227).setOrigin(.5,1).setDepth(6.6);
  const glow=has("dress-glow")?s.add.image(d.x,y-40,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc76a).setScale(2.6).setAlpha(.45).setDepth(6.3):null;
  const shadow=s.add.ellipse(d.x,floor+3,92,13,0x000000,.34).setDepth(5.5);
  run.hazards.push({x1:d.x-56,x2:d.x+56,top:floor});
  const box={left:d.x-38,right:d.x+38,top:y-130,bottom:y};
  let state="hang",t=0,v=0;
  drawChain(y-96);
  const set=k=>{state=k;t=0};
  const show=(key,h)=>{if(has(key)){img.setTexture(key);img.setDisplaySize(100,h)}};
  const drop=()=>{set("fall");v=60;part.box=null;chain.setVisible(false);run.sound("shield-break",d.x,{rate:1.3});s.fxSpark(d.x,y-100,.9,0xffe2a0,.8)};
  const smash=()=>{
    set("down");img.y=floor+4;show("h-lamp-down",46);glow?.setVisible(false);
    run.sound("crash",d.x);
    if(run.near(d.x))s.fxShake(200,.006);
    s.fxDust(d.x-30,floor,1.3,.8);s.fxDust(d.x+30,floor,1.3,.8);
    s.fxBurst(d.x,floor-14,{n:16,speed:[80,320],grav:520,colors:[0xffd76a,0xfff0b8,0xc9a227]});
    for(const m of s.mobs.getChildren())
      if(m.body?.enable&&!m.getData("dead")&&Math.abs(m.x-d.x)<96&&m.body.bottom>floor-140&&m.body.top<floor+8)
        s.damageMob(m,RUN_LAMP.damage,Math.sign(m.x-d.x)||1,false,0,160,"proc");
  };
  const part={x:d.x,y:y-50,base:floor,remote:true,box,glowAt:[d.x,y-50],get state(){return state},
    act(){if(state==="hang"||state==="sway")drop()},
    update(time,dt){
      if(QuestUi.open)return;
      const sec=dt/1000,h=s.hero,b=h.body;t+=sec;
      if(state==="hang"){
        if(!s.dead&&Math.abs(h.x-d.x)<56&&b.top>y-24&&b.bottom<=floor+6){set("sway");run.sound("door-locked",d.x,{rate:.6})}
      }else if(state==="sway"){
        img.angle=Math.sin(t*34)*7;
        if(t>=RUN_LAMP.sway){img.angle=0;drop()}
      }else if(state==="fall"){
        v+=RUN_LAMP.gravity*sec;img.y+=v*sec;
        if(!s.dead&&runTouch(s,d.x-42,d.x+42,img.y-70,img.y))run.trap("吊燈砸下來了！看到它晃就快走開。");
        if(img.y>=floor)smash();
      }else if(state==="down"){
        if(t>=RUN_LAMP.down){set("back");s.tweens.add({targets:img,alpha:0,duration:300})}
      }else if(state==="back"&&t>=1.2){
        set("hang");s.tweens.killTweensOf(img);show(hung,102);img.setPosition(d.x,y-70).setAlpha(0);
        s.tweens.add({targets:img,y,alpha:1,duration:420,ease:"Back.out"});
        drawChain(y-96);glow?.setVisible(true);part.box=box;
      }
      glow?.setAlpha(.36+Math.sin(time/210+d.x)*.09);
      shadow.setAlpha(state==="sway"?.6:state==="fall"?.7:.3);
    }
  };
  return part;
}

/* {type:"run-wall",x,flag} 裂牆：敲三下打破。整面到天花板，跳不過去 */
function runWallPart(room,d){
  const s=room.s,run=runCtl(room),base=d.base??GROUND_Y,x0=d.x-36;
  const rubble=()=>{
    runBake(s,"run-g-rubble-"+base,d.x,base,[-45,-18,96,20],g=>{
      for(const [dx,w,h] of [[-30,26,13],[-2,20,9],[20,28,16],[42,14,8]]){
        g.fillStyle(0x4a5076,1).fillRoundedRect(dx-w/2,-h,w,h,4);g.lineStyle(1.5,0x99a3cf,.7).strokeRoundedRect(dx-w/2,-h,w,h,4);
      }
    }).setDepth(5.6);
    runBake(s,"run-g-stub",x0,0,[0,0,72,60],g=>{
      g.fillStyle(0x4a5076,1).fillRect(0,0,72,20);g.fillTriangle(0,20,22,20,6,58);g.fillTriangle(44,20,72,20,60,46);
    }).setDepth(5.6);
  };
  if(room.done(d.flag)){rubble();return {broken:true}}
  let hp=d.hp??3;
  const key=stoneArt(s,"stone-slab-run-wall"+base,72,base,({cut,fill,fade})=>{
    for(let y=0,row=0;y<base;y+=47,row++){
      const h=Math.min(47,base-y),split=row%2?26:46;
      for(const [a,b,i] of [[0,split,0],[split,72,1]]){
        cut(300+((row*3+i)%7)*130,40+((row+i)%4)*55,(b-a)*3,h*3,a,y,b-a,h);
        fill("rgba(120,132,190,"+(row%2?.18:.1)+")",a,y,b-a,h);
        fill("rgba(225,235,255,.4)",a,y,b-a,1.5);fill("rgba(4,5,14,.85)",a,y+h-2,b-a,2);fill("rgba(4,5,14,.85)",b-2,y,2,h);
      }
    }
    fill(fade(0,0,72,0,["rgba(0,0,0,0)","rgba(0,0,0,.05)","rgba(0,0,0,.5)"]),0,0,72,base);
  });
  const art=runArt(s,"crack-wall");
  const g=art?s.add.image(x0,0,art).setOrigin(0,0).setDisplaySize(72,base).setDepth(6.4):stoneImage(s,key,x0,0,6.4),cracks=s.add.graphics().setDepth(6.45);
  const drawCracks=()=>{
    cracks.clear();
    const lines=[[[-6,-190],[8,-140],[-10,-96],[4,-40]],[[18,-250],[2,-196],[14,-150],[-16,-118],[-8,-64]],[[-24,-30],[0,-84],[24,-112],[14,-186],[30,-220]]];
    lines.slice(0,(d.hp??3)-hp+1).forEach(l=>{
      for(const [w,c,a] of [[6,0xffc76a,.35],[2.5,0x05060e,1]]){
        cracks.lineStyle(w,c,a).beginPath();
        l.forEach(([dx,dy],i)=>i?cracks.lineTo(d.x+dx,base+dy):cracks.moveTo(d.x+dx,base+dy));
        cracks.strokePath();
      }
    });
  };
  drawCracks();
  const rest=()=>{g.x=x0;cracks.x=0};
  const shake=()=>{s.tweens.killTweensOf([g,cracks]);rest();s.tweens.add({targets:[g,cracks],x:"+=6",duration:40,yoyo:true,repeat:3,onComplete:rest})};
  room.walls.push({x:d.x,half:36,solid:true,on:()=>hp>0,shake,art:{o:g,top:0,bottom:base},msg:()=>"牆上有一道裂縫透著光。敲敲看！"});
  const part={x:d.x,y:base-90,base,above:220,box:{left:x0-4,right:x0+76,top:base-280,bottom:base},glowAt:[d.x,base-90],
    get hp(){return hp},
    act(){
      if(hp<=0)return;
      hp--;shake();drawCracks();
      s.fxBurst(d.x+(s.hero.x<d.x?-32:32),base-90,{n:10,speed:[60,240],grav:600,colors:[0x99a3cf,0x565c84,0xffd98a]});
      run.sound("crash",d.x,{rate:1.5});
      if(hp>0)return;
      part.box=null;run.sound("boom",d.x);s.fxShake(220,.007);
      for(let y=40;y<base;y+=70)s.fxBurst(d.x,y,{n:8,speed:[90,360],grav:700,colors:[0x99a3cf,0x565c84,0x2b2f4d]});
      s.tweens.killTweensOf([g,cracks]);s.tweens.add({targets:[g,cracks],alpha:0,y:40,duration:260});
      rubble();
      room.solve(d.flag);
      if(d.say)room.say0(d.say);
    }
  };
  return part;
}

/* {type:"run-peek",x,text,chest} 支線入口的小窗：看得到寶箱的剪影；拿過之後變空窗 */
function runPeekPart(room,d){
  const s=room.s,y=d.y??GROUND_Y-176,taken=!!d.chest&&zoneWorld(room.zoneId).chests.includes(d.chest);
  runBake(s,"run-g-window",d.x,y,[-61,-65,122,118],g=>{
    g.fillStyle(0x070a18,.94).fillRoundedRect(-58,-62,116,112,{tl:56,tr:56,bl:6,br:6});
    g.lineStyle(4,0xc9a227,.95).strokeRoundedRect(-58,-62,116,112,{tl:56,tr:56,bl:6,br:6});
  }).setDepth(2.7);
  if(!taken){
    runBake(s,"run-g-window-glow",d.x,y+8,[-43,-43,86,86],g=>g.fillStyle(0xffd98a,.22).fillCircle(0,0,42)).setDepth(2.75);
    if(s.textures.exists("z-chest-shut")){
      const im=s.add.image(d.x,y+40,"z-chest-shut").setOrigin(.5,1).setDepth(2.8).setTintFill(0x1a1408);im.setScale(74/im.width);
    }
    const star=s.add.text(d.x+30,y-24,"✦",{fontFamily:FLOAT_FONT,fontSize:"24px",color:"#ffe9a8"}).setOrigin(.5).setDepth(2.9);
    if(!s.fxReduced)s.tweens.add({targets:star,alpha:.2,scale:.7,yoyo:true,repeat:-1,duration:620});
  }
  if(d.text)room.plate(d.x,y+70,d.text);
  return {taken};
}

/* {type:"run-reward",x,flag} 支線寶箱：這一間的機關解開才打得開 */
function runRewardPart(room,d){
  const chest=ZONE_PARTS.chest(room,d),open=()=>zoneWorld(room.zoneId).chests.includes(d.id);
  return {r:chest.r,
    mark:()=>!open()&&!room.done(d.flag)?"shut":chest.mark(),
    use:()=>{if(!open()&&!room.done(d.flag)){room.say0("箱子扣著。把這一間的信送通，它才打得開。");return}chest.use()}};
}

/* {type:"run-tablet",x,title,lines:[…]} 畫板：跳過支線的人在這裡看到同一招 */
function runTabletPart(room,d){
  const s=room.s,y=GROUND_Y-108;
  runBake(s,"run-g-tablet",d.x,y,[-62,-46,124,156],g=>{
    g.fillStyle(0x3b2a1a,1).fillRect(-4,34,8,74).fillRoundedRect(-60,-44,120,82,8);
    g.fillStyle(0xe9d9ae,1).fillRoundedRect(-52,-36,104,66,4);
    g.lineStyle(3,0x6a4c22,1);
    for(const dx of [-32,0,32])g.strokeRect(dx-10,-14,20,18);
    for(const dx of [-16,16]){g.lineBetween(dx-5,-5,dx+5,-5);g.lineBetween(dx+1,-9,dx+5,-5);g.lineBetween(dx+1,-1,dx+5,-5)}
  }).setDepth(5.6);
  room.plate(d.x,y-62,d.title||"畫板");
  let read=false;
  return {r:92,mark:()=>read?"seen":"new",use:()=>{read=true;room.say(d.title||"畫板","assets/hd73/hall-face.webp",d.lines)}};
}

if(typeof Castle!=="undefined")
  for(const [type,part] of [["run-course",runCoursePart],["run-crumble",runCrumblePart],["run-mover",runMoverPart],["run-blade",runBladePart],
    ["run-spikes",runSpikesPart],["run-lamp",runLampPart],["run-wall",runWallPart],["run-peek",runPeekPart],["run-reward",runRewardPart],["run-tablet",runTabletPart]])
    Castle.registerPart(type,part);
