"use strict";
/* v94 分揀室、回信室跑圖房多的幾樣零件（其餘沿用 run-parts.js）：
   b-mood  房間氛圍：背景染色壓暗、光暈、飄浮物、墨河面、遠處大鐘擺。同一張背景的幾間房靠它分得出來。
   b-steam 蒸汽口：噴與停照固定節奏，停的時候走過去。
   b-belt  輸送帶：站在上面會被帶著走。
   b-scrap 廢齒輪堆與斷鍊（擺設）。
   只在地面畫，不擋路（蒸汽口除外，噴出來時碰到扣血，跟地刺同一套）。 */
const B_STEAM={off:1.6,on:1,warn:.45,height:122};
const B_BELT={speed:96,calm:1500};

/* 飄浮物：螢幕座標，出界就從另一頭回來。[顏色, 寬, 高, 水平速度, 垂直速度, 透明度] */
const B_MOTES={
  ember:[0xffb050,4,4,-8,-34,.75],
  dust:[0xb9d6a0,3,3,-46,3,.4],
  star:[0xdbe6ff,3,3,-4,6,.6],
  page:[0xf2ead2,13,9,-150,14,.55],
  ink:[0xc9a8ff,5,5,-6,-16,.45]
};

/* 柔邊的一團（中心濃、邊緣完全散掉）：蒸汽與噴口的小煙共用 */
function bPuff(s){
  const key="run-g-puff";
  if(!s.textures.exists(key)){
    const t=s.textures.createCanvas(key,64,64),ctx=t.context,g=ctx.createRadialGradient(32,32,2,32,32,32);
    g.addColorStop(0,"rgba(240,255,255,.95)");g.addColorStop(.45,"rgba(230,250,252,.45)");g.addColorStop(1,"rgba(220,245,250,0)");
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);t.refresh();
  }
  return key;
}

function bMoodPart(room,d){
  const s=room.s,bg=room._bgImg,tint=bg&&typeof bg.setTint==="function";
  if(tint)bg.setTint(d.tint);
  /* 背景上再蓋一層暗色：石台、主角、怪跟背景分得開 */
  s.add.rectangle(585,270,1900,560,d.shade??0x05060f,d.veil??.2).setScrollFactor(0).setDepth(1.26);
  for(const [x,y,color,scale,alpha] of d.glows||[])
    s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(color).setScale(scale*1.6,scale).setAlpha(alpha).setDepth(1.32);
  for(const x of d.beams||[]){
    const beam=runBake(s,"run-g-moonbeam",x,0,[-90,0,200,480],g=>{
      for(let i=0;i<6;i++)g.fillStyle(0xbfd4ff,.035).fillPoints([{x:-24+i*4,y:0},{x:24-i*4,y:0},{x:96-i*12,y:476},{x:-78+i*12,y:476}],true);
    });
    beam.setBlendMode(Phaser.BlendModes.ADD).setDepth(1.34);
  }
  /* 墨河：坑裡是會流的墨水面，不是黑洞 */
  const rivers=[];
  if(d.ink){
    if(!s.textures.exists("run-g-ink")){
      const g=s.make.graphics({x:0,y:0},false);
      /* 近黑的濃墨：只有波峰與零星油亮反光帶紫 */
      const wave=x=>6+Math.sin(x/128*Math.PI*4)*3+Math.sin(x/128*Math.PI*10)*1.2;
      for(let y=0;y<70;y+=5)g.fillStyle([0x1a1030,0x140b26,0x0f081d,0x0b0616][Math.min(3,y>>4)],1).fillRect(0,10+y,128,5);
      for(let x=0;x<128;x+=2){const y=wave(x);g.fillStyle(0x1e1238,1).fillRect(x,y,2,14).fillStyle(0xa48fe0,.32+.4*Math.max(0,Math.sin(x/128*Math.PI*4+2.4))).fillRect(x,y,2,1.6)}
      for(const [x,y,w,a] of [[10,24,34,.3],[70,30,44,.22],[30,42,22,.16],[88,50,26,.12]])g.fillStyle(0x8d78cf,a).fillEllipse(x+w/2,y,w,2.4);
      g.generateTexture("run-g-ink",128,80);g.destroy();
    }
    for(const gap of room.data.gaps||[])
      rivers.push(s.add.tileSprite((gap.from+gap.to)/2,GROUND_Y+44,gap.to-gap.from,80,"run-g-ink").setDepth(2.35));
  }
  /* 遠處的大鐘擺：只是背景，淡、在後面、不傷人 */
  let giant=null;
  if(d.giant&&s.textures.exists("run-art-pendulum"))
    giant=s.add.image(d.giant,-34,"run-art-pendulum").setOrigin(.5,0).setScale(1.16).setTint(0x42507e).setAlpha(.62).setDepth(1.4);
  const motes=[];
  const kind=B_MOTES[d.motes];
  if(kind&&!s.fxReduced){
    const [color,w,h,vx,vy,alpha]=kind;
    for(let i=0;i<16;i++){
      const x=(i*173+40)%1200,y=60+(i*97)%400;
      const o=d.motes==="page"?s.add.rectangle(x,y,w,h,color,alpha):s.add.ellipse(x,y,w,h,color,alpha);
      o.setScrollFactor(0).setDepth(3.4);
      motes.push({o,vx:vx*(.6+(i%5)*.2),vy:vy*(.6+(i%3)*.3),p:i*.9});
    }
  }
  return {tint:d.tint,
    update(time,dt){
      const sec=Math.min(.05,dt/1000);
      for(const m of motes){
        const o=m.o;o.x+=m.vx*sec;o.y+=(m.vy+Math.sin(time/600+m.p)*8)*sec;
        if(d.motes==="page")o.rotation=Math.sin(time/240+m.p)*.7;
        if(o.x<-80)o.x+=1330;else if(o.x>1250)o.x-=1330;
        if(o.y<30)o.y+=440;else if(o.y>470)o.y-=440;
      }
      for(const r of rivers)r.tilePositionX+=22*sec;
      if(giant&&!s.fxReduced)giant.rotation=Math.sin(time/1100)*.3;
    },
    dispose(){if(tint&&bg.scene)bg.clearTint()} /* 同一張背景會沿用到下一間 */
  };
}

/* {type:"b-steam",x1,x2,top,off,on,phase} 停 1.6 秒、噴 1 秒；噴之前 0.45 秒噴口發紅、冒小煙 */
function bSteamPart(room,d){
  const s=room.s,run=runCtl(room),top=d.top??GROUND_Y,w=d.x2-d.x1,mid=(d.x1+d.x2)/2,
    off=d.off??B_STEAM.off,on=d.on??B_STEAM.on,cycle=off+on,H=B_STEAM.height;
  /* 銅格柵：框、深色的洞、一根根銅條，四角鉚釘 */
  runBake(s,"run-g-grate-"+w,d.x1,top,[-4,-8,w+8,20],g=>{
    g.fillStyle(0x2a1a0e,1).fillRoundedRect(-3,-6,w+6,16,3);
    g.fillStyle(0x8a5a2b,1).fillRoundedRect(-1,-5,w+2,13,2);
    g.fillStyle(0x120a06,1).fillRect(5,-3,w-10,9);
    for(let x=9;x<w-9;x+=11){g.fillStyle(0xa8743a,1).fillRect(x,-3,5,9);g.fillStyle(0xd9a866,.8).fillRect(x,-3,1.5,9)}
    g.fillStyle(0xd9a866,.9).fillRect(0,-5,w,1.5);
    g.fillStyle(0x4a2f17,1);for(const x of [2,w-2]){g.fillCircle(x,-2,1.8);g.fillCircle(x,5,1.8)}
  }).setDepth(5.6);
  const glow=s.add.image(mid,top,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a3c)
    .setDisplaySize(w*1.9,46).setDepth(5.61).setAlpha(0);
  const puff=bPuff(s);
  const puffs=Array.from({length:12},()=>s.add.image(mid,top,puff).setDepth(7.1).setVisible(false));
  run.hazards.push({x1:d.x1,x2:d.x2,top});
  let clock=(d.phase??0)*cycle,was="in",rise=0;
  const part={out:false,state:"in",
    update(time,dt){
      if(!QuestUi.open)clock+=dt/1000;
      const c=clock%cycle,state=c>=off?"out":c>off-B_STEAM.warn?"warn":"in";
      if(state!==was){if(state==="warn")run.sound("ui-click",mid,{rate:1.7});else if(state==="out")run.sound("swing-claw",mid,{rate:1.6});was=state}
      part.state=state;part.out=state==="out";
      const heat=state==="warn"?(c-(off-B_STEAM.warn))/B_STEAM.warn:part.out?1:0;
      glow.setAlpha(heat*(state==="warn"?.65+Math.sin(time/45)*.25:.55));
      rise+=((part.out?1:state==="warn"?.2:0)-rise)*Math.min(1,dt/70);
      puffs.forEach((o,i)=>{
        if(part.out){ /* 一股往上衝、越高越散越淡的白氣 */
          const f=(time/460+i/puffs.length)%1;
          o.setVisible(rise>.04).setPosition(mid+Math.sin(time/130+i*2.4)*w*.34*f,top-6-f*(H-10)*rise)
            .setScale(w/64*(.5+f*1.15),(.55+f*.75)*Math.max(.35,rise)).setAlpha(.78*(1-f*f*.92));
        }else{ /* 噴之前：格柵縫冒幾小團煙 */
          const f=(time/560+i/4)%1,on=state==="warn"&&i<4;
          o.setVisible(on).setPosition(mid+(i-1.5)*w*.22+Math.sin(time/100+i*3)*3,top-6-f*40)
            .setScale(.3+f*.42).setAlpha(.85*(1-f)*Math.min(1,heat*2.5));
        }
      });
      if(part.out&&rise>.5&&!QuestUi.open&&!s.dead&&runTouch(s,d.x1+8,d.x2-8,top-H+8,top+2))run.trap("被蒸汽燙到了！等它停了再走過去。");
    }
  };
  return part;
}

/* 輸送帶的兩張圖（探索場地的高架帶子也用這一套） */
function bBeltArt(s,dir){
  /* 鐵板節：一節一塊鐵板、兩顆鉚釘，中間刻暗黃銅箭頭（箭頭指帶子走的方向） */
  const plate="run-g-beltplate"+dir;
  if(!s.textures.exists(plate)){
    const g=s.make.graphics({x:0,y:0},false);
    g.fillStyle(0x0d0c10,1).fillRect(0,0,48,26);
    g.fillStyle(0x3a3740,1).fillRect(2,3,44,20);
    g.fillStyle(0x57525c,1).fillRect(2,3,44,3);
    g.fillStyle(0x23212a,1).fillRect(2,19,44,4);
    for(const x of [8,40]){g.fillStyle(0x17151b,1).fillCircle(x,13,3.2);g.fillStyle(0x7d7682,1).fillCircle(x-.6,12.4,1.8)}
    const tip=dir<0?18:30,back=dir<0?30:18;
    g.lineStyle(4,0x1a1208,1).strokePoints([{x:back,y:8},{x:tip,y:14},{x:back,y:20}]);
    g.lineStyle(3,0x8c6b30,1).strokePoints([{x:back,y:7},{x:tip,y:13},{x:back,y:19}]);
    g.generateTexture(plate,48,26);g.destroy();
  }
  /* 兩端的齒輪 */
  const wheel="run-g-beltgear";
  if(!s.textures.exists(wheel)){
    const g=s.make.graphics({x:0,y:0},false);
    g.fillStyle(0x3a2b12,1);for(let i=0;i<10;i++){const a=i*Math.PI/5;g.fillCircle(22+Math.cos(a)*17,22+Math.sin(a)*17,4.2)}
    g.fillStyle(0x6e5324,1).fillCircle(22,22,17);
    g.fillStyle(0x1c150a,1).fillCircle(22,22,11);
    g.lineStyle(3.5,0x8c6b30,1);for(let i=0;i<3;i++){const a=i*Math.PI/3,cx=Math.cos(a)*12,cy=Math.sin(a)*12;g.lineBetween(22-cx,22-cy,22+cx,22+cy)}
    g.fillStyle(0xb8944a,1).fillCircle(22,22,4.5);
    g.generateTexture(wheel,44,44);g.destroy();
  }
  return {plate,wheel};
}

/* {type:"b-belt",x1,x2,dir:-1|1,speed} 地面上的輸送帶。掉下去剛回來的一下不推，免得又被送進坑裡 */
function bBeltPart(room,d){
  const s=room.s,run=runCtl(room),w=d.x2-d.x1,dir=d.dir??-1,speed=d.speed??B_BELT.speed,mid=(d.x1+d.x2)/2;
  const {plate,wheel}=bBeltArt(s,dir);
  const strip=s.add.tileSprite(mid,GROUND_Y+11,w,26,plate).setDepth(5.45);
  /* 兩端齒輪：跟著帶子轉 */
  const rollers=[d.x1,d.x2].map(x=>s.add.image(x,GROUND_Y+11,wheel).setDepth(5.47));
  const part={x1:d.x1,x2:d.x2,pushing:false,
    update(time,dt){
      if(QuestUi.open)return;
      const sec=Math.min(.05,dt/1000);
      strip.tilePositionX-=dir*speed*sec;
      for(const r of rollers)r.rotation+=dir*speed*sec/17;
      const b=s.hero.body,x=s.hero.x;
      part.pushing=!s.dead&&!s.flying&&b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<6&&x>=d.x1&&x<=d.x2&&s.time.now-run.at>B_BELT.calm;
      if(!part.pushing)return;
      const dx=dir*speed*sec;b.position.x+=dx;b.updateCenter();room.lastX+=dx;
    }
  };
  return part;
}

/* 一個廢齒輪：齒、輪圈、輻條、軸心、左上高光；half＝斷掉只剩半個 */
function bGear(g,cx,cy,r,turn,body,lit,half){
  const n=Math.round(r/3.6),from=half?Math.PI:0;
  const at=(a,q)=>({x:cx+Math.cos(a)*q,y:cy+Math.sin(a)*q});
  for(let i=0;i<n;i++){
    const a=turn+i/n*Math.PI*2;if(half&&Math.sin(a)>.05)continue;
    const w=Math.PI/n*.55;
    g.fillStyle(0x140d06,1).fillPoints([at(a-w*1.3,r-2),at(a-w*.8,r+7),at(a+w*.8,r+7),at(a+w*1.3,r-2)],true);
    g.fillStyle(body,1).fillPoints([at(a-w,r-2),at(a-w*.6,r+5),at(a+w*.6,r+5),at(a+w,r-2)],true);
  }
  g.lineStyle(r*.36+3,0x140d06,1).beginPath();g.arc(cx,cy,r*.78,from,Math.PI*2);g.strokePath();
  g.lineStyle(r*.36,body,1).beginPath();g.arc(cx,cy,r*.78,from,Math.PI*2);g.strokePath();
  g.lineStyle(2,lit,.9).beginPath();g.arc(cx,cy,r*.9,Math.PI*1.05,Math.PI*1.7);g.strokePath();
  for(let i=0;i<4;i++){
    const a=turn+i*Math.PI/2;if(half&&Math.sin(a)>.05)continue;
    g.lineStyle(r*.17+2,0x140d06,1).lineBetween(cx,cy,at(a,r*.66).x,at(a,r*.66).y);
    g.lineStyle(r*.17,body,1).lineBetween(cx,cy,at(a,r*.66).x,at(a,r*.66).y);
  }
  g.fillStyle(0x140d06,1).fillCircle(cx,cy,r*.24+2);g.fillStyle(lit,1).fillCircle(cx,cy,r*.2);g.fillStyle(0x140d06,1).fillCircle(cx,cy,r*.08);
}
/* {type:"b-scrap",x,kind:"gears"|"chain",len,flip} 廢件堆與斷鍊：只是擺設，不擋路不傷人 */
function bScrapPart(room,d){
  const s=room.s;
  if(d.kind==="chain"){
    const len=d.len??190,key="run-g-snapchain-"+len;
    runBake(s,key,d.x,0,[-20,0,40,len+34],g=>{
      const link=(y,side)=>{
        const w=side?13:5,h=18;
        g.lineStyle(6,0x0c0d0a,1).strokeRoundedRect(-w/2,y,w,h,side?6:2.4);
        g.lineStyle(3,side?0x77705a:0x9a9070,1).strokeRoundedRect(-w/2,y,w,h,side?6:2.4);
      };
      let y=-4,i=0;for(;y<len;y+=13,i++)link(y,i%2===0);
      /* 最後一環扯斷了，裂口翹開 */
      for(const [w,c] of [[6,0x0c0d0a],[3,0x9a9070]]){g.lineStyle(w,c,1).beginPath();g.moveTo(-6,y+2);g.lineTo(-8,y+14);g.lineTo(-2,y+21);g.strokePath();
        g.beginPath();g.moveTo(5,y+1);g.lineTo(10,y+11);g.strokePath()}
    }).setDepth(2.5);
    return {};
  }
  const im=runBake(s,"run-g-scrappile",d.x,GROUND_Y,[-95,-92,190,100],g=>{
    g.fillStyle(0x15120c,.95).fillEllipse(0,0,178,22);
    bGear(g,34,-30,36,.3,0x6e5a2c,0xc2a055);
    bGear(g,-42,-18,26,1.1,0x5c4a33,0xa98a5c);
    bGear(g,-6,-4,30,.2,0x4f5046,0x97998a,true);
    bGear(g,66,-10,16,.7,0x6b3f26,0xb8764a);
    for(const [w,c] of [[13,0x140d06],[8,0x56604a]]){g.lineStyle(w,c,1).beginPath();g.moveTo(-84,-4);g.lineTo(-58,-40);g.lineTo(-30,-48);g.strokePath()}
    g.fillStyle(0x8c6b30,1);for(const [x,y] of [[-70,-4],[12,-6],[52,-2],[-24,-2]]){g.fillCircle(x,y,4);g.fillStyle(0x140d06,1).fillCircle(x,y,1.6);g.fillStyle(0x8c6b30,1)}
  }).setDepth(2.65);
  im.setFlipX(!!d.flip).setScale(d.k??1);
  return {};
}

if(typeof Castle!=="undefined"&&typeof runCtl==="function")
  for(const [type,part] of [["b-mood",bMoodPart],["b-steam",bSteamPart],["b-belt",bBeltPart],["b-scrap",bScrapPart]])Castle.registerPart(type,part);
