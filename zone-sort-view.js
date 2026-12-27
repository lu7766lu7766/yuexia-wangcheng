"use strict";
/* v87 分揀室的輸送帶畫面：帶子、滾輪、擋板、各個台子、信與封蠟、地面拉桿。
   盤面與規則全在 puzzle-belts.js；座標＝遊戲畫面座標。房間資料在 zone-sort.js。 */
const SORT_ART="assets/hd87/";
const SORT_TEX={
  "s-bg-front":SORT_ART+"bg-sort-front.webp","s-bg-belt":SORT_ART+"bg-sort-belt.webp","s-bg-main":SORT_ART+"bg-sort-main.webp",
  "s-door":"assets/hd82/door-stone.webp","s-npc":"assets/hd73/sort-npc.webp",
  "z-chest-shut":"assets/hd83/chest-shut.webp","z-chest-open":"assets/hd83/chest-open.webp",
  ...Object.fromEntries(["belt","belt-dead","belt-broken","belt-spare","belt-arrow","roller","flap","handle","handle-go",
    "seal-green","seal-blue","seal-yellow","letter","letter-torn-1","letter-torn-2","letter-torn-3","patch-1","patch-2","patch-3",
    "outlet","inbox","desk-address"].map(n=>["s-"+n,SORT_ART+n+".webp"]))
};
/* 遊戲內顯示寬高（圖檔是 2 倍圖） */
const SORT_SIZE={belt:[64,26],"belt-dead":[64,26],"belt-broken":[80,60],"belt-spare":[90,40],"belt-arrow":[44,26],roller:[40,40],
  flap:[70,24],handle:[60,80],"handle-go":[60,90],"seal-green":[30,30],"seal-blue":[30,30],"seal-yellow":[30,30],"seal-red":[30,30],
  letter:[56,40],"letter-torn-1":[56,40],"letter-torn-2":[56,40],"letter-torn-3":[56,40],"patch-1":[24,24],"patch-2":[24,24],"patch-3":[24,24],
  outlet:[90,110],"outlet-broken":[90,110],inbox:[100,130],"desk-address":[130,120],"desk-write":[130,120],"rack-repair":[110,130],
  heap:[150,90],chute:[180,100],vent:[84,60],part:[40,40],"wall-window":[90,100],"lamp-red":[28,28],"lamp-green":[28,28],tray:[56,20]};
/* 缺角形狀 → 圖號：斜角（三角）、方口、弧口 */
const SORT_PIECE={triangle:1,square:2,round:3};
const SORT_STATION={green:"inbox",blue:"desk-address",yellow:"desk-write",red:"rack-repair"};

/* 還沒畫好的圖先用畫的頂著（z- 開頭：離開分區會一起丟）；圖檔補到後加進 SORT_TEX 就自動換掉 */
function sortStandIn(s,name){
  const key="z-cv-sort-"+name;if(s.textures.exists(key))return key;
  const [w,h]=SORT_SIZE[name]||[40,40],tex=s.textures.createCanvas(key,w*2,h*2),g=tex.getContext();
  g.scale(2,2);
  const box=(x,y,bw,bh,fill,line)=>{g.fillStyle=fill;g.fillRect(x,y,bw,bh);if(line){g.strokeStyle=line;g.lineWidth=2;g.strokeRect(x+1,y+1,bw-2,bh-2)}};
  const dot=(x,y,r,fill,line)=>{g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,7);g.fill();if(line){g.strokeStyle=line;g.lineWidth=2;g.stroke()}};
  const gear=(x,y,r,fill,hole)=>{g.fillStyle=fill;for(let i=0;i<8;i++){g.save();g.translate(x,y);g.rotate(i*Math.PI/4);g.fillRect(-r*.2,-r,r*.4,r*.6);g.restore()}dot(x,y,r*.68,fill);dot(x,y,r*.26,hole)};
  if(name==="seal-red"){dot(15,15,13,"#8c2430","#4a0f18");gear(15,15,8,"#ffd9c9","#8c2430")}
  else if(name.startsWith("lamp-")){dot(14,14,12,"#2a2430","#c09a4a");dot(14,14,8,name==="lamp-red"?"#ff6a5a":"#7dffb0")}
  else if(name==="desk-write"){box(8,46,114,70,"#3b2a22","#8a6a3a");box(2,40,126,10,"#6a4a30","#c09a4a");box(18,58,42,48,"#2a1d18","#6a5030");box(70,58,42,48,"#2a1d18","#6a5030");
    box(14,10,8,32,"#6a4a30");box(108,10,8,32,"#6a4a30");box(10,6,110,8,"#4a3524","#c09a4a");box(36,30,34,10,"#efe2c4");dot(92,32,8,"#c98a3a","#ffd98a")}
  else if(name==="rack-repair"){box(6,6,98,122,"#2c2a36","#8a7a5a");box(14,62,82,6,"#8a6a3a");box(14,104,82,6,"#8a6a3a");gear(38,36,20,"#9a8a6a","#2c2a36");gear(72,44,14,"#7a6c52","#2c2a36");box(30,74,50,28,"#4a4456","#9a8ab0")}
  else if(name==="outlet-broken"){box(8,18,74,84,"#4a3c34","#8a6a4a");box(20,46,50,9,"#0b0a14");g.strokeStyle="#1a1218";g.lineWidth=3;g.beginPath();g.moveTo(58,18);g.lineTo(46,50);g.lineTo(62,70);g.lineTo(50,102);g.stroke()}
  else if(name==="heap"){ /* 一堆信封 */
    for(let i=0;i<46;i++){const row=Math.floor(i/10),n=i%10,px=8+row*13+n*(w-34-row*26)/9,py=h-14-row*17-(n*7%5);
      g.save();g.translate(px+10,py+7);g.rotate(((i*37)%11-5)*.09);box(-13,-9,26,18,i%3?"#d9c9a3":"#c4b08a","#5a4630");g.strokeStyle="#7a6448";g.beginPath();g.moveTo(-13,-9);g.lineTo(0,1);g.lineTo(13,-9);g.stroke();g.restore()}}
  else if(name==="chute"){g.fillStyle="#4a3524";g.beginPath();g.moveTo(4,h-4);g.lineTo(w-4,h-4);g.lineTo(w-4,10);g.fill();g.strokeStyle="#c09a4a";g.lineWidth=4;g.beginPath();g.moveTo(4,h-6);g.lineTo(w-4,10);g.stroke();
    for(let i=0;i<7;i++){g.save();g.translate(28+i*20,h-14-i*11);g.rotate(-.5);box(-9,-6,18,12,"#d9c9a3","#5a4630");g.restore()}}
  else if(name==="vent"){box(0,0,w,h,"#2b2434","#b08d4a");box(8,8,w-16,h-16,"#07050c");g.fillStyle="#6a5a70";for(let y=13;y<h-10;y+=10)g.fillRect(10,y,w-20,4)}
  else if(name==="part")gear(20,20,18,"#e8c66a","#4a3820");
  else if(name==="wall-window"){g.fillStyle="#6a5a46";g.beginPath();g.moveTo(2,100);g.lineTo(2,40);g.arc(45,40,43,Math.PI,0);g.lineTo(88,100);g.fill();
    g.fillStyle="#0b0a14";g.beginPath();g.moveTo(12,92);g.lineTo(12,42);g.arc(45,42,33,Math.PI,0);g.lineTo(78,92);g.fill();box(2,90,86,10,"#8a7656","#c09a4a")}
  else if(name==="tray"){box(2,6,52,12,"#5a5666","#a9a0b4");box(2,2,6,8,"#a9a0b4");box(48,2,6,8,"#a9a0b4")}
  else box(0,0,w,h,"#6b4a2c","#ffdf8a");
  tex.refresh();return key;
}

/* 盤面房的畫面。cfg 是房裡那個 puzzle 機關 */
function sortBeltView(room,state,cfg){
  const s=room.s,data=PuzzleBelts.rooms[cfg.board],nodes=data.nodes,B=GROUND_Y+4,calm=()=>s.fxReduced;
  const key=name=>s.textures.exists("s-"+name)?"s-"+name:sortStandIn(s,name);
  const size=name=>SORT_SIZE[name];
  const img=(name,x,y,depth,k=1)=>s.add.image(x,y,key(name)).setDisplaySize(size(name)[0]*k,size(name)[1]*k).setDepth(depth);
  const swap=(im,name,k=1)=>im.setTexture(key(name)).setDisplaySize(size(name)[0]*k,size(name)[1]*k);
  const stand=(name,x,base,depth)=>img(name,x,base,depth).setOrigin(.5,1);
  const glowAt=(x,y,tint,scale,depth)=>s.add.image(x,y,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(scale).setDepth(depth).setVisible(false);
  const sealColor={green:0x6ce0a4,blue:0x80c9ff,yellow:0xf6cd70,red:0xff8a8a};
  let current=state,running=false;
  /* 有些圖四周留白很多（內容偏在下緣）：裁成只有內容的貼圖再擺，位置和粗細才對 */
  const trim=(name,x,y,w,h,tag="")=>{
    const id="z-cv-sort-"+name+"-trim"+tag;if(s.textures.exists(id))return id;
    if(!s.textures.exists("s-"+name))return key(name);
    const tex=s.textures.createCanvas(id,w,h);tex.getContext().drawImage(s.textures.get("s-"+name).getSourceImage(),x,y,w,h,0,0,w,h);tex.refresh();return id;
  };

  /* ---------- 帶子 ---------- */
  const links=data.edges.filter(e=>!e.drop).map(edge=>{
    const a=nodes[edge.from],b=nodes[edge.to],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
    const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
    const src=s.textures.get(key("belt")).getSourceImage(),scale=26/src.height;
    const strip=s.add.tileSprite(mx,my,len,26,key("belt")).setTileScale(scale).setRotation(angle).setDepth(edge.shared?3.55:3.5);
    const count=len<70?0:edge.requires==="drive"?2:Math.max(1,Math.floor(len/(edge.shared?100:165))),k=edge.shared?1:.72;
    const arrows=Array.from({length:count},(_,i)=>({im:img("belt-arrow",mx,my,3.7,k),phase:(i+.5)/count}));
    return {edge,a,b,len,angle,strip,arrows,scale,flow:0,live:false};
  });
  /* 這一段帶子現在怎麼走：flow 1＝照 from→to，-1＝反著走；live＝擋板有通到；gone＝缺口還沒補 */
  const way=(e,st)=>({
    flow:(e.shared&&st.settings.reverse)||(e.requires==="drive"&&!st.settings.drive)?-1:1,
    live:!e.action||st.settings[e.action]===e.index,
    gone:e.requires==="spare"&&!st.settings.spare});
  const rollers=Object.values(nodes).filter(n=>["bend","fork","mouth","notch","drive"].includes(n.kind))
    .map(n=>img("roller",n.x,n.y,3.8,n.kind==="fork"?.95:.75));
  /* 擋板：一根橫桿打橫卡在不通的那一條帶子上，兩端有銅樁、中間一顆紅燈；帶面同時變暗 */
  const flapLit=()=>{
    const id="z-cv-sort-flap-lit";if(s.textures.exists(id))return id;
    const src=s.textures.get(trim("flap",2,27,136,19)).getSourceImage(),tex=s.textures.createCanvas(id,src.width,src.height),g=tex.getContext();
    g.drawImage(src,0,0);g.globalCompositeOperation="lighter";g.globalAlpha=.8;g.drawImage(src,0,0);tex.refresh();return id;
  };
  const bar=(x,y,angle,depth)=>{
    const back=s.add.graphics().fillStyle(0x07050c,.7).fillRoundedRect(-12,-30,24,60,7).lineStyle(2,0xd8434c,1).strokeRoundedRect(-11,-29,22,58,7);
    const rod=s.add.image(0,0,flapLit()).setDisplaySize(52,11).setRotation(Math.PI/2);
    const top=s.add.graphics();
    for(const end of [-27,27])top.fillStyle(0x3a2a14,1).fillCircle(0,end,6).fillStyle(0xe8c06a,1).fillCircle(0,end,4);
    top.fillStyle(0x3a0d12,1).fillCircle(0,0,6.5).fillStyle(0xff4a55,1).fillCircle(0,0,4.8).fillStyle(0xffd9d2,1).fillCircle(-1.6,-1.6,1.4);
    return s.add.container(x,y,[back,rod,top]).setRotation(angle).setDepth(depth);
  };
  const flaps={};
  const exitAngle=(n,index)=>{const t=nodes[n.exits[index]];return Math.atan2(t.y-n.y,t.x-n.x)};
  for(const [id,n] of Object.entries(nodes))if(n.exits){
    flaps[id]={n,bars:n.exits.map((_,i)=>{
      /* 放在兩條帶子已經分開的地方，才不會連通的那一條一起擋住 */
      const a=exitAngle(n,i),t=nodes[n.exits[i]],
        apart=Math.min(...n.exits.map((_,j)=>j===i?Math.PI:Math.abs(Phaser.Math.Angle.Wrap(exitAngle(n,j)-a)))),
        r=Phaser.Math.Clamp(40/Math.sin(Math.min(apart,Math.PI/2)),38,Math.hypot(t.x-n.x,t.y-n.y)*.66);
      return bar(n.x+Math.cos(a)*r,n.y+Math.sin(a)*r,a,3.9);
    })};
  }
  /* 通的那一條收起擋板，其他放下 */
  const flapShow=(f,chosen)=>f.bars.forEach((bar,i)=>bar.setVisible(i!==chosen));
  const sharedLink=links.find(l=>l.edge.shared);
  if(sharedLink)room.plate((sharedLink.a.x+sharedLink.b.x)/2,sharedLink.a.y-34,"共用帶");

  /* ---------- 台子 ---------- */
  const stations={};
  for(const [id,n] of Object.entries(nodes)){
    if(n.kind==="feed"){
      if(data.outlet){ /* 有出信機的房：出信口只是帶頭的一個銅框，機器在左邊 */
        const m=nodes.outlet,g=s.add.graphics().setDepth(3.42);
        g.fillStyle(0x241c28,1).fillRect(m.x+38,n.y-11,n.x-m.x-66,22).lineStyle(2,0xb08d4a,1).strokeRect(m.x+38,n.y-11,n.x-m.x-66,22);
        g.fillStyle(0x15121f,.95).fillRoundedRect(n.x-34,n.y-30,68,52,8).lineStyle(3,0xb08d4a,1).strokeRoundedRect(n.x-34,n.y-30,68,52,8);
      }else img("outlet",n.x,n.y-2,3.45);
      room.plate(n.x,n.y+(data.outlet?42:68),"出信口");
      stations[id]={n,lamp:img("lamp-green",n.x-(data.outlet?30:52),n.y-34,3.95)};
    }else if(n.kind==="outlet"){
      const machine=img("outlet-broken",n.x,n.y-2,3.45);room.plate(n.x,n.y+68,"出信機");
      stations[id]={n,machine,lamp:img("lamp-red",n.x-52,n.y-34,3.95)};
    }else if(n.kind==="station"){
      const name=SORT_STATION[n.seal];
      if(n.seal==="green")img(name,n.x,n.y-2,3.35);
      else{ /* 台子掛在牆上的鐵架，帶子從台面前面過 */
        const h=size(name)[1],foot=n.y+h/2+4;
        const g=s.add.graphics().setDepth(3.2);g.fillStyle(0x000000,.35).fillRect(n.x-66,foot+7,132,6).fillStyle(0x3a3240,1).fillRect(n.x-70,foot,140,8).fillStyle(0xb08d4a,1).fillRect(n.x-70,foot,140,2);
        for(const dx of [-56,56])g.fillStyle(0x3a3240,1).fillTriangle(n.x+dx-6,foot+8,n.x+dx+6,foot+8,n.x+dx,foot+24);
        img(name,n.x,n.y+4,3.3);
      }
      /* 收件口貼著右邊牆時，名牌改掛上面，不跟出口指示牌疊在一起 */
      const plate=room.plate(n.x,n.seal==="green"?n.y+(data.width-n.x<200?-82:78):n.y-62,n.name);
      if(n.seal!=="green")img("seal-"+n.seal,n.x-plate.width/2-15,n.y-62,9.2,.85);
      stations[id]={n,lamp:img("lamp-green",n.x+(n.seal==="green"?58:52),n.y-34,3.95)};
    }else if(n.kind==="mouth"){
      room.plate(n.x-44,n.y-30,"帶口");
      stations[id]={n,lamp:img("lamp-green",n.x,n.y-32,3.95)};
    }
  }
  for(const v of Object.values(stations))v.glow=glowAt(v.lamp.x,v.lamp.y,0x7dffb0,1.5,3.96);
  const rack=Object.values(stations).find(v=>v.n.seal==="red");
  /* 共用帶、轉向段的馬達：掛在帶子正下方，輪子和箭頭跟帶面同一個方向 */
  const motorNode=nodes.motor||Object.values(nodes).find(n=>n.kind==="drive");
  let motor=null;
  if(motorNode){
    const {x,y}=motorNode,dy=nodes.motor?0:8;
    s.add.graphics().setDepth(3.4).fillStyle(0x2b2434,1).fillRoundedRect(x-30,y+12+dy,60,34,6).lineStyle(2,0xb08d4a,1).strokeRoundedRect(x-30,y+12+dy,60,34,6);
    motor={wheel:img("roller",x,y+29+dy,3.45,.7),dir:st=>nodes.motor?(st.settings.reverse?-1:1):st.settings.drive?1:-1};
  }

  /* ---------- 斷帶：缺口是真的缺口，備用帶停在下面的架子上 ---------- */
  const spareLink=links.find(l=>l.edge.requires==="spare");
  let gap=null;
  if(spareLink){
    const {a,b,len}=spareLink,cx=(a.x+b.x)/2,y=a.y,parkY=y+66;
    const frame=s.add.graphics().setDepth(3.45); /* 帶子原本該在的位置：只剩空架子 */
    frame.fillStyle(0x8f86a8,.6);for(let x=a.x+34;x<b.x-40;x+=18)frame.fillRect(x,y-14,10,3).fillRect(x,y+11,10,3);
    const end=(x,left)=>s.add.image(x,y,trim("belt-broken",left?2:90,68,68,51,left?"-l":"-r")).setOrigin(left?0:1,.5).setDisplaySize(44,34).setDepth(3.75);
    const ends=[end(a.x+6,true),end(b.x-6,false)];
    const width=len-60,spare=trim("belt-spare",2,50,176,28),k=26/s.textures.get(spare).getSourceImage().height;
    const belt=s.add.tileSprite(0,0,width,26,spare).setTileScale(k);
    const edge=s.add.graphics().lineStyle(2,0xe8c06a,1).strokeRoundedRect(-width/2-3,-16,width+6,32,5); /* 銅框：看得出是一段可以推上去的帶子 */
    const park=s.add.container(cx,parkY,[belt,edge]).setDepth(3.7);
    const rack=s.add.graphics().setDepth(3.3).fillStyle(0x3a3240,1);
    for(const dx of [-width/2+14,width/2-14])rack.fillRect(cx+dx-4,parkY+12,8,22);
    const plate=room.plate(cx,parkY+34,"備用帶");
    gap={frame,ends,park,rack,plate,y,parkY};
  }
  /* 托盤落點：缺口下面的接盤箱，虛線指出東西會掉到哪 */
  if(nodes.trayPit){
    const {x,y}=nodes.trayPit,from=nodes.gap;
    const g=s.add.graphics().setDepth(3.1).fillStyle(0x9a8ab0,.55);
    for(let t=.18;t<.9;t+=.12)g.fillCircle(from.x+(x-from.x)*t,from.y+(y-from.y)*t,2);
    g.fillStyle(0x2b2434,1).fillRect(x-34,y-6,68,26).lineStyle(2,0xb08d4a,1).strokeRect(x-34,y-6,68,26).fillStyle(0x0b0a14,1).fillRect(x-29,y-6,58,9);
    room.plate(x-80,y+6,"托盤落點");
  }

  /* ---------- 隔牆口（樓上送零件） ---------- */
  let hatch=null;
  if(data.parts){
    const {x,stair}=data.parts,top=data.platforms[1].y;
    stand("wall-window",x,top,3.3);
    room.plate(x,top-114,"隔牆口");
    hatch={x,y:top-44,lamp:img("lamp-red",x+50,top-92,3.95),part:img("part",x,top-20,6.3)};
    /* 樓下的零件箱 */
    s.add.graphics().setDepth(3.4).fillStyle(0x000000,.4).fillEllipse(stair,B+1,66,11).fillStyle(0x4a3524,1).fillRect(stair-28,B-32,56,32)
      .lineStyle(2,0xc09a4a,1).strokeRect(stair-27,B-31,54,30).lineBetween(stair-27,B-31,stair+27,B-1);
    img("part",stair,B-40,3.45,.8);
    room.plate(stair,GROUND_Y-70,"零件箱");
  }

  /* ---------- 牆上的信格：出信順序 ---------- */
  const slot=cfg.slots,cells=[];
  if(slot){
    const n=data.queue.length,w=52,x0=slot.x-n*w/2,y=slot.y;
    s.add.graphics().setDepth(3.25).fillStyle(0x241c28,.94).fillRoundedRect(x0-8,y-30,n*w+16,60,8).lineStyle(2,0xb08d4a,1).strokeRoundedRect(x0-8,y-30,n*w+16,60,8);
    data.queue.forEach((seal,i)=>{
      const x=x0+w*i+w/2;
      const frame=s.add.graphics().setDepth(3.3);
      const paper=img("letter",x,y,3.35,.75),wax=img("seal-"+seal,x,y+4,3.4,.68);
      const tick=s.add.text(x,y,"✓",{fontFamily:FLOAT_FONT,fontSize:"30px",fontStyle:"bold",color:"#8dffb4",stroke:"#06210f",strokeThickness:6}).setOrigin(.5).setDepth(3.45);
      cells.push({x,y,frame,paper,wax,tick});
    });
    room.plate(slot.x,slot.y-44,"出信順序");
  }
  const drawSlots=done=>cells.forEach((c,i)=>{
    c.tick.setVisible(i<done);c.paper.setAlpha(i<done?.35:1);c.wax.setAlpha(i<done?.35:1);
    c.frame.clear().lineStyle(i===done?3:1,i===done?0xffe27a:0x6a5a70,1).strokeRoundedRect(c.x-23,c.y-22,46,44,5);
  });

  /* ---------- 信 ---------- */
  const makeLetter=()=>{
    const box=s.add.container(0,0).setDepth(6),paper=s.add.image(0,0,key("letter")),wax=s.add.image(0,5,key("seal-green")),patch=s.add.image(0,0,key("patch-1"));
    box.add([paper,patch,wax]);
    /* seal＝null 就是空托盤 */
    const look=(seal,piece)=>{
      if(!seal){
        swap(paper,"tray");paper.setPosition(0,9);wax.setVisible(false);patch.setVisible(false);return;
      }
      paper.setPosition(0,0);
      const torn=seal==="yellow"&&data.missing;
      swap(paper,torn?"letter-torn-"+SORT_PIECE[data.missing]:"letter");
      wax.setVisible(true);swap(wax,"seal-"+seal,.8);
      patch.setVisible(!!torn&&!!piece);
      if(torn&&piece){ /* 裝錯的附件歪歪地卡在缺口外面 */
        const corner={triangle:[-19,-12],square:[19,11],round:[19,-12]}[data.missing],n=SORT_PIECE[piece];
        swap(patch,"patch-"+n);patch.setPosition(corner[0]*1.15,corner[1]*1.3).setAngle(14);
      }
    };
    return {box,look,place:(x,y)=>box.setPosition(x,y-15),destroy:()=>box.destroy()};
  };
  const resting=makeLetter();
  const drawResting=st=>{
    const l=st.letter,empty=!l&&data.gap&&!PuzzleBelts.solved(st);
    resting.box.setVisible(!!l||empty);if(!l&&!empty)return;
    const n=nodes[l?l.at:"feed"];resting.look(l?l.seal:null,st.piece);resting.place(n.x,n.y);resting.box.setAlpha(1).setScale(1);
  };

  /* ---------- 地面拉桿 ---------- */
  const levers={};
  const releaseNode=id=>id.startsWith("release:")?id.slice(8):"";
  function lever(id,x,base){
    const kind=id.startsWith("release:")?"handle-go":"handle";
    const floor=base+4;
    s.add.ellipse(x,floor+1,62,11,0x000000,.4).setDepth(3);
    const glow=glowAt(x,floor-52,0xffd36a,2.4,6.3),post=stand(kind,x,floor,6.4);
    levers[id]={x,floor,post,glow};
    return levers[id];
  }
  /* 拉桿頭上的小牌子：現在指哪邊、拿的是哪一片 */
  const badge=(x,y,w,h)=>s.add.graphics().setDepth(6.42).fillStyle(0x15121f,.92).fillRoundedRect(x-w/2,y-h/2,w,h,10).lineStyle(2,0xb08d4a,1).strokeRoundedRect(x-w/2,y-h/2,w,h,10);
  /* 拉桿和它管的東西之間一條虛線：平常淡，走近那支拉桿時虛線和機關一起亮 */
  const link=(L,id,base)=>{
    const node=nodes[data.controls[id].node];
    const target=id==="fit"?nodes.yellow:node,radius=target.kind==="station"||target.kind==="outlet"?52:target.kind==="feed"?40:27;
    const line=s.add.graphics().setDepth(3.05),ring=s.add.graphics().setDepth(5.8).setVisible(false),light=glowAt(target.x,target.y,0xffd36a,2.6,5.7);
    ring.lineStyle(5,0x2a1806,.8).strokeCircle(target.x,target.y,radius).lineStyle(2.5,0xffe27a,1).strokeCircle(target.x,target.y,radius);
    L.focus=on=>{
      line.clear().fillStyle(on?0xffe27a:0x9a8ab0,on?1:.5);
      if(base===GROUND_Y)for(let y=node.y+(node.kind==="station"?92:30);y<base-122;y+=on?11:13)line.fillCircle(node.x,y,on?3:1.6);
      ring.setVisible(on);light.setVisible(on).setAlpha(.5);L.near=on;
    };
    L.focus(false);
  };
  /* 拉桿叫什麼：看名字就知道管哪一個。擋板有好幾支時，牌子和路口上寫同一個數字 */
  const forks=Object.values(data.controls).filter(c=>c.type==="fork"&&c.node!=="returnFork").sort((a,b)=>a.x-b.x).map(c=>c.node);
  const forkNo=node=>forks.length>1?"一二三四"[forks.indexOf(node)]||"":"";
  for(const id of forks){
    const no=forkNo(id);if(!no)continue;const n=nodes[id];
    s.add.graphics().setDepth(5.9).fillStyle(0x15121f,.95).fillCircle(n.x,n.y-31,12).lineStyle(2,0xb08d4a,1).strokeCircle(n.x,n.y-31,12);
    s.add.text(n.x,n.y-31,no,{fontFamily:FLOAT_FONT,fontSize:"15px",fontStyle:"bold",color:"#ffe9a8"}).setOrigin(.5).setDepth(5.95);
  }
  const leverName=id=>{
    if(id.startsWith("release:")){const n=nodes[releaseNode(id)];return "放行 "+(n.name||"出信口")}
    if(id==="reverse")return "切方向";
    if(id==="pushSpare")return "推備用帶";
    if(id==="turnDrive")return "切轉向";
    if(id==="repairOutlet")return "修出信機";
    if(id==="fit")return "附件";
    if(id==="flip:returnFork")return "回程擋板";
    const no=forkNo(data.controls[id].node);return no?"擋板 "+no:"擋板";
  };
  const tilt=(L,flip)=>{L.post.setFlipX(flip)};

  function draw(st){
    current=st;
    for(const l of links){
      const r=way(l.edge,st);l.flow=r.flow;l.live=r.live&&!r.gone;
      l.strip.setVisible(!r.gone);
      if(l.live){l.strip.setAlpha(1);if(l.edge.shared)l.strip.setTint(0x9fd8ff);else l.strip.clearTint()}
      else l.strip.setAlpha(1).setTint(0x50546c); /* 擋住、沒接通的帶子：暗的 */
      for(const a of l.arrows){
        a.im.setVisible(l.live).setRotation(l.angle+(l.flow<0?Math.PI:0));
        if(l.edge.shared)a.im.setTint(0xaee4ff);else if(l.edge.requires==="drive"&&l.flow<0)a.im.setTint(0xff8a6a);else a.im.clearTint();
      }
    }
    for(const [id,f] of Object.entries(flaps)){
      flapShow(f,st.settings["flip:"+id]);
      const L=levers["flip:"+id];
      if(L){tilt(L,st.settings["flip:"+id]>0);L.arrow.setRotation(exitAngle(f.n,st.settings["flip:"+id]))}
    }
    if(gap){
      const gone=!st.settings.spare;
      for(const o of [gap.frame,...gap.ends,gap.rack,gap.plate,gap.park])o.setVisible(gone);
      gap.park.y=gap.parkY;
    }
    if(levers.turnDrive){levers.turnDrive.arrow.setRotation(st.settings.drive?0:Math.PI);tilt(levers.turnDrive,st.settings.drive)}
    if(levers.reverse){levers.reverse.arrow.setRotation(st.settings.reverse?Math.PI:0);tilt(levers.reverse,st.settings.reverse)}
    if(levers.fit){
      data.pieces.forEach((p,i)=>{const chosen=st.piece===p;levers.fit.chips[i].setAlpha(chosen?1:.55).setScale(chosen?.62:.5)});
      levers.fit.ring.setPosition(levers.fit.x+(data.pieces.indexOf(st.piece)-1)*30,levers.fit.floor-104).setVisible(!!st.piece);
    }
    if(hatch){
      hatch.part.setVisible(!st.settings.machine&&st.position==="upper");
      swap(hatch.lamp,st.settings.machine?"lamp-green":"lamp-red");
    }
    for(const [id,v] of Object.entries(stations)){
      const waiting=!running&&st.letter?.at===id,broken=v.n.seal==="red"&&!st.settings.machine||!!v.machine&&!st.settings.outlet;
      if(v.machine)swap(v.machine,st.settings.outlet?"outlet":"outlet-broken");
      swap(v.lamp,broken?"lamp-red":"lamp-green");
      v.lamp.setAlpha(waiting||broken||v.machine||v.n.seal==="red"?1:.3);
      v.glow.setVisible(waiting||broken).setTint(broken?0xff6a5a:0x7dffb0);
      const L=levers["release:"+id];if(L)L.glow.setVisible(waiting);
    }
    if(!running){drawResting(st);drawSlots(st.delivered)}
  }

  /* ---------- 演出 ---------- */
  const flash=(x,y,text,color)=>s.floatText(x,y,text,color,24,false,"rgba(10,12,28,.9)");
  /* 換印：大印章當面蓋下去，落下那一刻換色、出聲、濺光 */
  function stampFx(x,y,seal,ms,land){
    const big=img("seal-"+seal,x,y-84,8.9,2.4);
    s.tweens.add({targets:big,y:y-10,displayWidth:38,displayHeight:38,duration:ms,ease:"Quad.In",onComplete:()=>{
      land();zoneSfx("stamp");s.fxSpark(x,y-12,1.4,sealColor[seal]);s.fxRing(x,y-10,sealColor[seal],1);s.fxShake(120,.003);
      s.tweens.add({targets:big,y:y-52,alpha:0,delay:90,duration:220,onComplete:()=>big.destroy()});
    }});
  }
  /* 沿著邏輯給的路走。ghost＝提示的示範：半透明、沒有聲音 */
  function travel(run,ghost,done){
    const stamping=new Set();
    const frames=run.trips.flatMap((t,trip)=>t.path.map((f,i)=>({...f,trip,i,cargo:t.cargo})));
    const who=makeLetter(),piece=current.piece;
    const first=frames[0];let seal=first.cargo==="letter"?first.seal:null,seen=0,trip=0,
      delivered=current.delivered-(ghost?0:run.trips.filter(t=>t.stop.status==="collected").length); /* 信格從出發前的封數往上加 */
    who.look(seal,piece);who.place(first.x,first.y);if(ghost)who.box.setAlpha(.5);
    const enter=f=>{ /* 走到這一格時發生的事 */
      if(f.trip!==trip){trip=f.trip;seal=f.seal;who.box.setAlpha(ghost?.5:1).setScale(1);who.look(seal,null)}
      if(!ghost&&f.bounce&&!frames[seen-2]?.bounce){
        const at=frames[seen-2]||f;zoneSfx("flap");playCue("quiz-wrong");s.fxSmoke(at.x,at.y-12,1);
        flash(at.x,at.y-50,"✕ 退回","#ff9a7a");
      }
      if(!f.stamped&&!f.falling&&f.seal!==seal&&!f.emptyTray){seal=f.seal;who.look(seal,piece)}
    };
    const into=(x,y)=>{ /* 進收件口 */
      if(ghost)return;
      delivered++;drawSlots(delivered);zoneSfx("reply-in");s.fxSpark(x,y-10,1.4,0x8dffb4);s.fxRing(x,y-10,0x8dffb4,1.2);flash(x,y-70,"收到了！","#a8ffc4");
    };
    const lastLetter={};frames.forEach((f,i)=>{if(!f.emptyTray)lastLetter[f.trip]=i});
    const step=v=>{
      while(seen<frames.length&&frames[seen].atMs<=v){
        const f=frames[seen];seen++;enter(f);
        if(run.trips[f.trip].stop.status==="collected"&&lastLetter[f.trip]===seen-1){
          into(f.x,f.y);
          if(frames[seen]?.emptyTray){seal=null;who.look(null)}else who.box.setAlpha(0); /* 信收走了；有回帶的房剩空托盤往回走 */
        }
      }
      const next=frames[seen],prev=frames[Math.max(0,seen-1)];
      if(!next){who.place(prev.x,prev.y);return}
      if(next.trip!==prev.trip){who.place(next.x,next.y);return}
      const span=next.atMs-prev.atMs,k=span?Phaser.Math.Clamp((v-prev.atMs)/span,0,1):1;
      if(next.stamped&&!stamping.has(seen)){
        stamping.add(seen);const mark=next.seal;
        if(ghost){seal=mark;who.look(mark,null)}
        else stampFx(next.x,next.y,mark,Math.max(90,span*.7),()=>{seal=mark;who.look(mark,null)});
      }
      who.place(Phaser.Math.Linear(prev.x,next.x,k),Phaser.Math.Linear(prev.y,next.y,next.falling?k*k:k));
    };
    const total=Math.max(run.durationMs,1);
    s.tweens.addCounter({from:0,to:total,duration:total,onUpdate:tw=>step(tw.getValue()),onComplete:()=>{step(total);done(who)}});
    return who;
  }
  let flying=null;
  function play(run,st){
    running=true;current=st;resting.box.setVisible(false);
    for(const v of Object.values(stations)){v.glow.setVisible(false)}
    for(const L of Object.values(levers))L.glow.setVisible(false);
    zoneSfxHold("belt-run");
    /* 換印是蓋在停著的信上時（裝好附件），路徑只有原地兩格 */
    const still=run.trips.length===1&&run.trips[0].path.every(f=>f.x===run.trips[0].path[0].x&&f.y===run.trips[0].path[0].y);
    if(still){zoneSfxStop("belt-run");zoneSfx("patch-in")}
    flying=travel(run,false,()=>{});
    return run.durationMs+(still?250:0);
  }
  const SAY={
    "wrong-seal":"這一台不收這種印，信原路退回去了。看看信上蓋的是什麼。",
    direction:"帶子正往反方向走，信停在原地等。切一下共用帶的方向。",
    "piece-needed":"信缺了一角。到附件桿挑一片，缺口對得上的那一片。",
    "repair-needed":"對方的機器壞了，信停在待修架。上樓從隔牆口送零件過去。",
    "drop-tray":"掉下來的是空托盤：帶子斷了，信還沒出來。",
    "drive-direction":"這段帶子轉反了，送不過去。",
    "no-belt":"帶子沒接到下一台。看看擋板指哪裡。",
    loop:"信在帶子上繞圈，出不來。看看擋板指哪裡。"};
  function done(run,st){
    zoneSfxStop("belt-run");running=false;flying?.destroy();flying=null;
    s.cameras.main.startFollow(s.hero,false,.08,.08);
    draw(st);
    const status=run.stop.status;
    if(PuzzleBelts.solved(st))return;
    if(status==="waiting")room.say0(st.letter.seal==="green"?"換成綠印了！切好擋板，再拉亮燈那台的放行桿。":"換好新印了！信停在台上等你放行。");
    else if(status==="collected")room.say0("收件口收到了！下一封在出信口等著。");
    else room.say0(SAY[status]||"信停下來了。");
  }

  const WHY={release:st=>PuzzleBelts.solved(st)?"信都送到了。":"這裡沒有信。到亮燈的那一台拉放行桿。",
    flip:()=>"這塊擋板已經不用動了。",reverse:()=>"共用帶已經不用切了。",
    sendParts:()=>"零件已經送過去，機器修好了。",pushSpare:()=>"備用帶已經接上了。",turnDrive:()=>"這段帶子不用再切了。",
    repairOutlet:()=>"出信機已經修好了。"};
  draw(state);
  return {
    lever,levers,
    thingFor:a=>a.startsWith("fit:")?"fit":a,
    point:a=>a==="walk:upper"?[data.parts.stair,data.platforms[1].y-40]:a==="walk:floor"?[data.parts.stair,GROUND_Y-60]:null,
    control(id,thing){
      const x=thing.x,base=thing.base??GROUND_Y,node=data.controls[id]?nodes[data.controls[id].node]:null;
      if(id==="sendParts"){
        /* 樓上這一件就是隔牆口本身 */
        return {glowAt:[x,base-44],why:WHY.sendParts};
      }
      const L=lever(id,x,base);
      if(node)link(L,id,base);
      room.plate(x,GROUND_Y+6,leverName(id));
      if(!id.startsWith("release:")){
        if(id==="fit"){
          badge(x,L.floor-104,100,32);
          L.chips=data.pieces.map((p,i)=>img("patch-"+SORT_PIECE[p],x+(i-1)*30,L.floor-104,6.5,.5));
          L.ring=s.add.graphics().setDepth(6.45);L.ring.lineStyle(2.5,0xffe27a,1).strokeCircle(0,0,15);
        }else if(id==="pushSpare"||id==="repairOutlet"){ /* 一次性的桿子不掛牌 */
        }else{badge(x,L.floor-102,44,32);L.arrow=img("belt-arrow",x,L.floor-102,6.5,.7)}
      }
      draw(current);
      const nodeId=releaseNode(id);
      return {glowAt:[x,base-56],why:id.startsWith("release:")?WHY.release:id==="fit"?st=>st.letter?.at==="yellow"&&st.letter.seal==="green"?"缺角已經補好了。":"寫信桌上還沒有缺角的信。":WHY[id]||WHY.flip,
        nodeId};
    },
    change(a,before,after){
      current=after;
      if(a.startsWith("flip:")){
        const f=flaps[a.slice(5)],L=levers[a];
        zoneSfx("flap");draw(after);
        const dropped=f.bars[before.settings[a]]; /* 剛放下的那一塊 */
        s.tweens.add({targets:dropped,scaleX:{from:1.8,to:1},scaleY:{from:.2,to:1},duration:220,ease:"Back.Out"});
        if(L)s.tweens.add({targets:L.post,scaleY:{from:L.post.scaleY*.9,to:L.post.scaleY},duration:170});
      }else if(a==="reverse"){zoneSfx("flap");draw(after);room.say0(after.settings.reverse?"共用帶改成往左走。":"共用帶改成往右走。")}
      else if(a.startsWith("fit:")){zoneSfx("patch-in");draw(after);room.say0("這一片對不上缺口。再換一片。")}
      else if(a==="sendParts"){
        draw(after);
        const flyer=img("part",hatch.x,data.platforms[1].y-20,8.8);
        zoneSfx("patch-in");
        s.tweens.add({targets:flyer,y:hatch.y,angle:360,scale:flyer.scale*.3,alpha:.2,duration:420,onComplete:()=>{
          flyer.destroy();zoneSfx("repair");s.fxRing(hatch.x,hatch.y,0x8dffb4,1.2);
          if(rack){s.fxSpark(rack.n.x,rack.n.y-30,1.6,0xffd98a);s.fxRing(rack.n.x,rack.n.y-20,0x8dffb4,1.3)}
        }});
        room.say0("分揀長在隔牆另一邊把機器修好了！待修架亮綠燈，可以放行了。");
      }else if(a==="pushSpare"){
        draw(after);zoneSfx("flap");
        if(gap){
          gap.park.setVisible(true).setY(gap.parkY);spareLink.strip.setAlpha(0);
          s.tweens.add({targets:gap.park,y:gap.y,duration:420,ease:"Quad.InOut",onComplete:()=>{gap.park.setVisible(false);spareLink.strip.setAlpha(1);s.fxSpark((spareLink.a.x+spareLink.b.x)/2,gap.y,1.2,0xffd98a)}});
        }
        room.say0(!before.letter&&after.letter?"帶子接好了，信出來了！拉出信口的放行桿。":"備用帶接上了。還要看看帶子轉的方向。");
      }else if(a==="turnDrive"){
        draw(after);zoneSfx("flap");
        room.say0(!before.letter&&after.letter?"方向對了，信出來了！拉出信口的放行桿。":after.settings.drive?"這段帶子改成往右轉。":"這段帶子又轉回往左了。");
      }else if(a==="repairOutlet"){
        draw(after);zoneSfx("repair");const m=nodes.outlet;s.fxRing(m.x,m.y,0x8dffb4,1.4);s.fxSpark(m.x,m.y-20,1.6,0xffd98a);
        room.say0("出信機修好了！第一封信到出信口了。");
      }else draw(after);
    },
    play,done,
    solved(){draw(current)},
    demo(a,st){
      if(a.startsWith("flip:")){
        const f=flaps[a.slice(5)],from=f.bars[PuzzleBelts.apply(st,a).settings[a]===0?f.n.exits.length-1:PuzzleBelts.apply(st,a).settings[a]-1];
        const ghost=bar(from.x,from.y,from.rotation,8.6).setAlpha(0);
        s.tweens.add({targets:ghost,alpha:.95,duration:420,yoyo:true,repeat:2,hold:200,onComplete:()=>ghost.destroy()});
      }else if(a.startsWith("release:")){
        const next=PuzzleBelts.apply(st,a);if(next.lastRun)travel(next.lastRun,true,who=>who.destroy());
      }else if(a==="reverse"&&sharedLink){
        const {a:p,b:q}=sharedLink,to=st.settings.reverse?0:Math.PI;
        const ghost=img("belt-arrow",(p.x+q.x)/2,p.y,8.6,1.4).setRotation(to).setTint(0xffe694).setAlpha(0);
        s.tweens.add({targets:ghost,alpha:.95,duration:420,yoyo:true,repeat:2,hold:200,onComplete:()=>ghost.destroy()});
      }else if(a==="pushSpare"||a==="turnDrive"||a==="repairOutlet"){
        const n=nodes[data.controls[a].node],ghost=img(a==="pushSpare"?"belt-arrow":"roller",n.x,a==="pushSpare"?n.y+60:n.y,8.6,1.3).setTint(0xffe694).setAlpha(0);
        if(a==="pushSpare")ghost.setRotation(-Math.PI/2);
        s.tweens.add({targets:ghost,alpha:.95,y:a==="pushSpare"?n.y+10:n.y,angle:ghost.angle+(a==="pushSpare"?0:180),duration:520,yoyo:true,repeat:1,hold:260,onComplete:()=>ghost.destroy()});
      }else if(a.startsWith("fit:")){
        const ghost=img("patch-"+SORT_PIECE[a.slice(4)],nodes.yellow.x,nodes.yellow.y-60,8.6).setAlpha(0);
        s.tweens.add({targets:ghost,alpha:.95,y:nodes.yellow.y-26,duration:520,yoyo:true,repeat:1,hold:260,onComplete:()=>ghost.destroy()});
      }
    },
    update(time,dt,host){
      /* 帶面一直在動：往哪邊走看得出來 */
      const move=calm()?0:dt*.045;
      for(const l of links){
        if(!l.live)continue;
        l.strip.tilePositionX-=move*l.flow/l.scale;
        const margin=Math.min(.3,30/l.len);
        for(const a of l.arrows){
          a.phase=(a.phase+move*l.flow/l.len+1)%1;
          const t=margin+a.phase*(1-margin*2);
          a.im.setPosition(l.a.x+(l.b.x-l.a.x)*t,l.a.y+(l.b.y-l.a.y)*t);
        }
      }
      if(motor&&!calm())motor.wheel.angle+=dt*.12*motor.dir(host.state);
      const beat=calm()?1:.82+Math.sin(time/180)*.18;
      for(const v of Object.values(stations))if(v.glow.visible)v.glow.setAlpha(beat*.85);
      for(const L of Object.values(levers)){
        if(L.glow.visible)L.glow.setAlpha(beat*.6);
        const h=s.hero,near=Math.abs(h.x-L.x)<=56&&Math.abs(h.body.bottom-(L.floor-4))<60;
        if(L.focus&&near!==L.near)L.focus(near);
      }
      /* 樓上樓下：人站在哪一層，盤面就在哪一層 */
      if(data.parts&&!host.running){
        const b=s.hero.body;
        if(b.blocked.down){
          const level=Math.abs(b.bottom-data.platforms[1].y)<10?"upper":Math.abs(b.bottom-GROUND_Y)<10?"floor":null;
          if(level&&level!==host.state.position&&host.act("walk:"+level))draw(host.state);
        }
      }
      if(running&&flying&&s.worldW+s.padR>1170){ /* 房間比畫面寬：鏡頭跟著信 */
        const cam=s.cameras.main,max=Math.max(0,s.worldW+s.padR-1170);
        cam.stopFollow();cam.scrollX+=(Phaser.Math.Clamp(flying.box.x-585,0,max)-cam.scrollX)*Math.min(1,dt/120);
      }
    }
  };
}
