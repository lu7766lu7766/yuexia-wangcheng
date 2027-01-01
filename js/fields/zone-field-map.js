"use strict";
/* v97 探索場地「星圖穹頂」（地圖室）：三座星圖環把人一格一格帶上穹頂。設計：docs/設計稿_探索場地.md。
   主角機關是星圖環：站在環上的星台（或站在旁邊的星軸前）按「上」，整圈轉一格，星台帶著人走。
   按幾下都行、轉到哪都能再轉，掉下去只是回下層。位置：斷軌懸橋的右邊；最上層的絞盤放下星梯，從地面直接爬回頂層。 */
const FIELD_MAP={room:"stardome",flag:"map-dome",chests:["dome-ledge","dome-chart","dome-top"],top:-690,nook:{id:"dome-nook",x:900,floor:-690}};
const FIELD_MAP_BG="field-bg-map";
const STAR_TURN=1.1; /* 轉一格幾秒 */

/* 星台：銅框石板，中間一顆星（畫一次存成貼圖） */
const starSlab=(s,w,x,y)=>runBake(s,"field-g-starslab"+w,x,y,[0,0,w,26],g=>{
  g.fillStyle(0x0b0d18,.55).fillRoundedRect(0,3,w,23,6);
  g.fillStyle(0x4a3a1c,1).fillRoundedRect(0,0,w,22,5);
  g.fillStyle(0xc9a227,1).fillRect(2,0,w-4,4);
  g.fillStyle(0x1b2147,1).fillRect(6,7,w-12,11);
  g.lineStyle(2,0xe8c964,1).strokeRoundedRect(0,0,w,22,5);
  const star=(x,y,r)=>g.fillStyle(0xfff0b8,1).fillPoints([{x,y:y-r},{x:x+r*.28,y:y-r*.28},{x:x+r,y},{x:x+r*.28,y:y+r*.28},{x,y:y+r},{x:x-r*.28,y:y+r*.28},{x:x-r,y},{x:x-r*.28,y:y-r*.28}],true);
  star(w/2,12,8);star(w*.2,13,3.5);star(w*.8,11,3.5);
});
/* 星圖環本身：兩圈銅環、刻度和星座連線（轉的時候整張一起轉） */
const starRim=(s,r,x,y)=>runBake(s,"field-g-starrim"+r,x,y,[-r-14,-r-14,2*r+28,2*r+28],g=>{
  g.lineStyle(9,0x3a2d16,.9).strokeCircle(0,0,r);g.lineStyle(3,0xc9a227,.9).strokeCircle(0,0,r+3);g.lineStyle(2,0xc9a227,.6).strokeCircle(0,0,r*.72);
  const at=(a,k)=>({x:Math.cos(a)*k,y:Math.sin(a)*k});
  for(let i=0;i<48;i++){const a=i*Math.PI/24,p=at(a,r-(i%4?8:16)),q=at(a,r-3);g.lineStyle(2,0xe8c964,i%4?.45:.85).lineBetween(p.x,p.y,q.x,q.y)}
  const pts=Array.from({length:11},(_,i)=>at(i*2.399,r*(.2+((i*37)%50)/100)));
  g.lineStyle(1.5,0x8fa8ff,.4);for(let i=1;i<pts.length;i++)if(i%4)g.lineBetween(pts[i-1].x,pts[i-1].y,pts[i].x,pts[i].y);
  for(const [i,p] of pts.entries())g.fillStyle(i%3?0xdfe8ff:0xffe9b0,.85).fillCircle(p.x,p.y,i%3?2.4:4);
});

/* {type:"star-ring",id,cx,cy,r,n,step,dir,phase,w,console:[x,腳下高度]}
   n 座星台平均掛在環上（phase＝第一座的角度，往右是 0 度、往上是 90 度）；每按一下整圈轉 step 度（dir 1＝逆時針） */
function starRingPart(room,d){
  const s=room.s,{cx,cy,r,n,step,w=110}=d,dir=d.dir??1,phase=d.phase??0,[kx,kb]=d.console;
  const rim=starRim(s,r,cx,cy).setDepth(1.8).setAlpha(.9);
  s.add.image(cx,cy,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fa8ff).setDisplaySize(r*1.5,r*1.5).setAlpha(.2).setDepth(1.75);
  s.add.circle(cx,cy,17,0x3a2d16,1).setStrokeStyle(3,0xe8c964).setDepth(1.95);s.add.circle(cx,cy,7,0xfff0b8,1).setDepth(1.96);
  /* 星軸：星台都不在身邊時，也能在這裡把環轉過來 */
  softShadow(s,kx,kb+4,50,10,.5);
  runBake(s,"field-g-staraxis",kx,kb,[-24,-70,48,72],g=>{
    g.fillStyle(0x3a2d16,1).fillRect(-5,-46,10,46).fillRoundedRect(-20,-8,40,10,3);
    g.fillStyle(0xb08a3a,1).fillRect(-3,-46,3,40).fillRect(-16,-49,32,6);
    g.fillStyle(0x1b2147,1).fillCircle(0,-58,11);g.lineStyle(3,0xe8c964,1).strokeCircle(0,-58,11).strokeEllipse(0,-58,36,10);
    g.fillStyle(0xfff0b8,1).fillCircle(0,-58,4);
  }).setDepth(5.7);

  let angle=0,from=0,goal=0,t=1,turned=false;
  const pos=k=>{const a=Phaser.Math.DegToRad(phase+k*360/n+angle);return [cx+r*Math.cos(a),Math.round(cy-r*Math.sin(a))]};
  const arms=[],plats=[];
  for(let k=0;k<n;k++){
    const [x,top]=pos(k),ledge={x1:x-w/2,x2:x+w/2,top,lift:true};
    arms.push(s.add.rectangle(cx,cy,r,3,0xb08a3a,.75).setOrigin(0,.5).setDepth(1.9));
    const img=starSlab(s,w,ledge.x1,top).setDepth(6.2);
    const lift={ledge,
      step(dt){
        if(k===0&&t<1){t=Math.min(1,t+dt/STAR_TURN);angle=t<1?from+(goal-from)*t*t*(3-2*t):goal;if(t>=1){angle=goal=((goal%360)+360)%360;s.fxRing(cx,cy,0xffe9b0,.9)}}
        const [x,top]=pos(k),x1=x-w/2,dx=x1-ledge.x1;
        if(room.rider===lift&&dx){const b=s.hero.body;b.position.x+=dx;b.updateCenter();room.lastX+=dx}
        ledge.x1=x1;ledge.x2=x1+w;ledge.top=top;
      },
      update(){
        img.setPosition(ledge.x1,ledge.top);
        arms[k].setRotation(-Phaser.Math.DegToRad(phase+k*360/n+angle));
      }};
    s.ledges.push(ledge);room.lifts.push(lift);plats.push(lift);
  }
  const riding=()=>plats.includes(room.rider);
  const turn=()=>{
    if(t<1)return;
    from=angle;goal=angle+step*dir;t=0;
    zoneSfx("pipe-turn");
    if(!turned){turned=true;room.say0("星圖環轉了一格。站在星台上再按「上」或敲一下，就再往前轉一格。")}
  };
  /* 站在星台上：互動點跟著人走；不在星台上：在星軸前 */
  const axis={left:kx-26,right:kx+26,top:kb-92,bottom:kb-26};
  const calm=()=>!s.mobs.getChildren().some(m=>m.body?.enable&&!m.getData("dead")&&Math.abs(m.x-s.hero.x)<320&&Math.abs(m.y-s.hero.y)<220);
  const part={r:58,
    /* 敲也會轉：站在星台上，揮到身邊就算；旁邊有怪時不算，打架不會把腳下的環打轉 */
    get box(){if(!riding())return axis;const b=s.hero.body;return calm()?{left:b.center.x-90,right:b.center.x+90,top:b.top,bottom:b.bottom}:null},
    get x(){return riding()?s.hero.x:kx},
    get base(){return riding()?room.rider.ledge.top:kb},
    set x(v){},set base(v){}, /* 房間建零件時會照資料補座標，這裡一律自己算 */
    get glowAt(){return [this.x,this.base-70]},
    get turning(){return t<1},get worked(){return turned},
    get angle(){return ((angle%360)+360)%360},
    plats,
    mark:()=>turned?"seen":"new",
    use:()=>room.trigger(part,"use"),
    act:turn,
    update(){rim.setRotation(-Phaser.Math.DegToRad(angle));for(const p of plats)p.update()}};
  return part;
}

/* {type:"star-vault",top} 穹頂裡的景：肋拱、星圖掛毯、地球儀與會眨的星。都在石台後面，不擋路 */
function starVaultPart(room,d){
  const s=room.s,W=room.data.width;
  /* 穹頂的肋拱 */
  runBake(s,"field-g-ribs-"+W,W/2,d.top-150,[-W/2,0,W,420],g=>{
    g.lineStyle(10,0x1a1f3f,.9);for(const k of [.18,.34,.5,.66,.82,.98])g.strokeEllipse(0,430,W*k,800);
    g.lineStyle(3,0x8a7440,.55);for(const k of [.18,.34,.5,.66,.82,.98])g.strokeEllipse(0,430,W*k,800);
  }).setDepth(1.45).setAlpha(.45); /* 淡一點，不然像電線橫過主角 */
  /* 掛在牆上的星圖 */
  for(const [x,y,k] of [[140,240,1],[960,300,.85],[1780,80,1.1],[900,-140,.8],[120,-620,.9]]){
    runBake(s,"field-g-starmap",x,y,[-66,-82,132,164],g=>{
      g.fillStyle(0x131a3c,1).fillRect(-60,-74,120,148);g.lineStyle(5,0x6d5a2c,1).strokeRect(-60,-74,120,148);
      g.fillStyle(0x8a7440,1).fillRect(-66,-82,132,10);
      g.lineStyle(1.5,0x8fa8ff,.6).strokeCircle(0,0,44).strokeCircle(0,0,28).lineBetween(-52,0,52,0).lineBetween(0,-62,0,62);
      for(let i=0;i<14;i++){const a=i*2.399,m=8+(i*29)%40;g.fillStyle(i%3?0xdfe8ff:0xffe9b0,.9).fillCircle(Math.cos(a)*m,Math.sin(a)*m,i%4?2:3.2)}
    }).setDepth(1.6).setScale(k).setAlpha(.85);
  }
  /* 會眨的星 */
  for(let i=0;i<34;i++){
    const x=30+(i*211)%(W-60),y=d.top-120+(i*137)%(GROUND_Y-d.top);
    const star=s.add.circle(x,y,i%5?1.8:3,i%4?0xdfe8ff:0xffe9b0,.8).setDepth(1.65);
    if(!s.fxReduced)s.tweens.add({targets:star,alpha:.15,duration:900+(i*173)%1400,delay:(i*331)%1500,yoyo:true,repeat:-1});
  }
  return {};
}

/* {type:"star-chart",shade} 暗道的外牆做成一整面星圖櫃：走近整片淡掉，裡面是星圖夾層 */
function starChartPart(room,d){
  const s=room.s;
  return {arrive(){
    const t=room.thing(d.shade),def=t?.def,g=t?.shade;if(!g)return;
    const w=def.x2-def.x1,h=def.y2-def.y1,p=s.add.graphics();
    p.fillStyle(0x161c40,1).fillRect(def.x1,def.y1,w,h);
    for(let i=0;i<5;i++){
      const x=def.x1+w*(i+.5)/5,y=def.y1+h*.55,r=Math.min(w/11,h*.34);
      p.lineStyle(3,0x8a7440,1).strokeCircle(x,y,r).strokeCircle(x,y,r*.62);
      p.lineStyle(1.5,0x8fa8ff,.6).lineBetween(x-r,y,x+r,y).lineBetween(x,y-r,x,y+r);
      for(let j=0;j<7;j++){const a=(j+i)*2.399,m=r*(.2+((j*31)%70)/100);p.fillStyle(j%3?0xdfe8ff:0xffe9b0,.95).fillCircle(x+Math.cos(a)*m,y+Math.sin(a)*m,j%3?2:3)}
    }
    p.lineStyle(7,0x3a2d16,1).strokeRect(def.x1,def.y1,w,h).lineStyle(3,0xb08a3a,1).strokeRect(def.x1,def.y1,w,h);
    p.fillStyle(0x3a2d16,1).fillRoundedRect(def.x1+w/2-66,def.y1-14,132,28,6).lineStyle(2,0xb08a3a,1).strokeRoundedRect(def.x1+w/2-66,def.y1-14,132,28,6);
    g.add(p);
    g.add(s.add.text(def.x1+w/2,def.y1,"星圖夾層",{fontFamily:FLOAT_FONT,fontSize:"17px",fontStyle:"bold",color:"#fff0c2"}).setOrigin(.5));
  }};
}

if(typeof Castle!=="undefined")for(const [type,part] of [["star-ring",starRingPart],["star-vault",starVaultPart],["star-chart",starChartPart]])Castle.registerPart(type,part);

if(typeof Castle!=="undefined"&&Castle.zone("pro-03")&&typeof ZONES!=="undefined"&&ZONES.rooms["map-r2"]&&typeof zoneSignPart==="function"){
  FIELD_BLOCKS.push(FIELD_MAP);
  const F=FIELD_MAP,T=F.top,step=(x1,x2,top)=>({x1,x2,top,mat:"iron",...(x2-x1>260?{tile:true}:{})});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y!==undefined?{y}:{})}),chest=(id,x,base)=>({type:"run-cache",id,x,base});
  const ladder=(x1,x2,top)=>({...step(x1,x2,top),when:F.flag}); /* 星梯：絞盤轉開才有 */
  ZONES.rooms[F.room]={name:"星圖穹頂",width:1900,rise:1000,bg:FIELD_MAP_BG,bgTop:true,ledge:"iron",hints:[],gaps:[],
    foes:["skeleton","grimoire","spider","ghost"],
    platforms:[
      step(820,1250,80), /* 第一層迴廊 */
      step(230,350,40), /* 進門就看得到的星匣台：要靠第一座環才上得去 */
      step(480,1300,-330), /* 中層：底下是星圖夾層（暗），上面走外廊 */
      step(1140,1240,-420),step(900,1080,-512),step(560,700,-512), /* 外廊斷一截，靠移動星板接；掉下去就是夾層 */
      step(420,1700,T)], /* 穹頂 */
    steps:[ladder(1740,1860,360),ladder(1720,1840,245),ladder(1760,1880,130),ladder(1720,1840,15),ladder(1760,1880,-100),
      ladder(1720,1840,-215),ladder(1760,1880,-330),ladder(1720,1840,-450),ladder(1760,1880,-570)],
    goal:textTable([(w,room)=>room.done(F.flag),"目標：到處看看，右邊的星梯一路通到地面"],"目標：轉動星圖環爬上穹頂，放下星梯"),
    intro:"穹頂下掛著三座星圖環。站上星台按「上」，整圈就轉一格，把你帶著走。最上面有座絞盤。",
    things:[
      {type:"run-veil",id:"veil",tint:0x0b0a2c,alpha:.5,fog:0x8a86e0,fogAlpha:.22},
      {type:"star-vault",id:"vault",top:T},
      {type:"field-shade",id:"shade",x1:660,x2:1060,y1:-494,y2:-328},{type:"star-chart",id:"chart",shade:"shade"},
      {type:"run-course",id:"course",waves:[ /* 骷髏不吃 {top}，會掉到地面：高層只放蜘蛛、魔導書、幽靈。蜘蛛的 top 是倒掛的高度，要比那一層高，才會落在那一層 */
        {zone:[300,800],y:[380,600],mobs:[[1000,"skeleton"],[1220,"spider"],[1450,"grimoire"]]},
        {zone:[380,820],y:[-60,300],mobs:[[1040,"spider",false,{top:-170}],[1180,"grimoire",false,{top:80}]]},
        {zone:[1240,1700],y:[-400,-180],mobs:[[900,"spider",false,{top:-460}],[620,"ghost",false,{top:-330}]]},
        {zone:[1060,1300],y:[-600,-400],mobs:[[620,"spider",false,{top:-640}],[930,"grimoire",false,{top:-512}]]},
        {zone:[200,600],y:[-900,-560],mobs:[[1000,"ghost",false,{top:T}],[1200,"spider",false,{top:T-230}],[1380,"grimoire",true,{top:T}]]}]},
      /* 第一座環：四座星台，地面就踩得上 */
      {type:"star-ring",id:"ring-a",cx:560,cy:240,r:180,n:4,step:45,console:[780,GROUND_Y]},
      /* 第二座：三座星台，順時針 */
      {type:"star-ring",id:"ring-b",cx:1460,cy:-60,r:190,n:3,step:60,dir:-1,phase:210,w:100,console:[1200,80]},
      /* 第三座：日月兩座星台，一次轉四分之一圈 */
      {type:"star-ring",id:"ring-c",cx:330,cy:-470,r:170,n:2,step:90,phase:90,w:120,console:[560,-330]},
      {type:"run-blade",id:"swing",x:1050,y:-300,floor:80,arc:16}, /* 迴廊的擺錘：掛在中層地板底下；左邊留一段讓人從星台跳上來站穩 */
      {type:"run-mover",id:"drift",x1:790,x2:900,top:-512,to:{x:-90},period:1.7,pause:.9},
      {type:"run-spikes",id:"spike",x1:940,x2:990,top:-512},
      candle("a",420),candle("b",1650),candle("c",860,80),candle("d",1260,-330),candle("e",760,-330),candle("f",700,-512),candle("g",760,T),candle("h",1660,T),
      chest(F.chests[0],290,40),chest(F.chests[1],730,-330),chest(F.chests[2],1640,T),
      {type:"field-winch",id:"winch",x:1540,base:T,flag:F.flag,need:["ring-a","ring-b","ring-c"],lock:"絞盤鎖著，鏈子連到三座星圖環。每一座都要轉過，燈才會亮。",say:"鏈子一節一節放下去，右邊降出一道星梯，一直通到地面。"},
      {type:"zone-sign",id:"sign-in",x:170,y:300,text:"站上星台按上 ↑"}]};
  addFieldNook(F,ZONES.rooms[F.room]);
  const D=ZONES.rooms[F.room],z=Castle.zone("pro-03");
  z.textures[FIELD_MAP_BG]="assets/hd97/bg/field-map.webp";
  Castle.registerRoom("pro-03",F.room,{name:D.name,bg:D.bg,ledge:D.ledge,width:D.width,chests:F.chests});
  z.chests.push(...F.chests);z.solved.push(F.flag); /* 沒登記的旗標讀檔時會被清掉；只能往後接 */
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  Castle.setOpenings("pro-03",F.room,[edge("to-r2","left","map-r2","to-dome")]);
  Castle.setOpenings("pro-03","map-r2",[...Castle.openings("map-r2"),edge("to-dome","right",F.room,"to-r2",{land:[3440,GROUND_Y]})]);
  ZONES.rooms["map-r2"].width=Castle.roomDef("map-r2").width=3500; /* 右端接長：原本落點離「往下：換號房」的洞只有 35px，按著走回來的人會直接掉下去 */
  ZONES.rooms["map-r2"].things.push({type:"zone-sign",id:"sign-dome",x:3370,y:250,text:"星圖穹頂 →"});
}
