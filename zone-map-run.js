"use strict";
/* v94 地圖室的跑圖房（水晶礦道、斷軌懸橋、蛛網豎坑、觀星露台）與改接法。
   主線 1→2→水晶礦道→斷軌懸橋→5→6→蛛網豎坑→8→9；3、4、7 的謎題變支線，裂牆後面是觀星露台。
   舊房間的謎題、怪、守衛都不動，只接新的出入口。規格：docs/v94/跑圖與新怪.md。 */
const MAP_RUN=["map-r1","map-r2","map-r3","map-r4"];
const MAP_RUN_CHESTS=["map-r1-chest","map-r2-chest","map-r3-chest","map-r4-chest","map-4-chest"];

/* {type:"run-stars"} 夜空的星點，只畫在上半部 */
function runStarsPart(room){
  const s=room.s,w=room.data.width+(s.padL||0)+(s.padR||0),key="run-g-stars";
  if(!s.textures.exists(key)){
    const g=s.make.graphics({x:0,y:0},false);
    for(let i=0;i<70;i++){const x=(i*173)%512,y=(i*89+i*i*7)%250,r=i%9?1:2.2;g.fillStyle(i%4?0xdfe8ff:0xffe9b0,i%3?.55:.95).fillCircle(x,y,r)}
    g.generateTexture(key,512,256);g.destroy();
  }
  s.add.tileSprite(-(s.padL||0),0,w,256,key).setOrigin(0,0).setDepth(1.33).setScrollFactor(.5,0);
  return {};
}

/* 真寶箱：打開之前頭上有一點金色閃光。裝成寶箱的怪不會發光，只會抖 */
function runMapGlint(room,x,y,open){
  const s=room.s,key="run-g-glint";
  if(!s.textures.exists(key)){
    const g=s.make.graphics({x:0,y:0},false);
    g.fillStyle(0xffe7a0,.25).fillCircle(16,16,10);
    g.fillStyle(0xfff6d0,1).fillPoints([{x:16,y:0},{x:19,y:13},{x:32,y:16},{x:19,y:19},{x:16,y:32},{x:13,y:19},{x:0,y:16},{x:13,y:13}],true);
    g.generateTexture(key,32,32);g.destroy();
  }
  const star=s.add.image(x,y,key).setDepth(5.7).setBlendMode(Phaser.BlendModes.ADD).setScale(.75);
  if(!s.fxReduced)s.tweens.add({targets:star,scale:.3,alpha:.35,angle:90,duration:700,yoyo:true,repeat:-1,repeatDelay:250});
  const check=s.time.addEvent({delay:200,loop:true,callback:()=>{if(star.active&&open()){star.destroy();check.remove()}}});
  if(open()){star.destroy();check.remove()}
}

/* {type:"run-mapchest",id,x,base,flag} 地圖室的寶箱；有 flag 的是支線獎勵，那一間解開才打得開 */
function runMapChestPart(room,d){
  const chest=mapChestPart(room,d),open=()=>zoneWorld(room.zoneId).chests.includes(d.id);
  runMapGlint(room,d.x+18,(d.base??GROUND_Y)-62,open);
  if(!d.flag)return chest;
  const locked=()=>!open()&&!room.done(d.flag);
  return {r:chest.r,
    mark:()=>locked()?"shut":chest.mark(),
    use:()=>{if(locked()){room.say0("箱子扣著。把這一間的貨送到，它才打得開。");return}chest.use()}};
}

/* {type:"run-webs",at:[[x,y,半徑],…]} 蛛網：只是景，畫在石台後面 */
function runWebsPart(room,d){
  const s=room.s,key="run-g-web";
  if(!s.textures.exists(key)){
    const g=s.make.graphics({x:0,y:0},false),spokes=[.1,.3,.52,.78,1.02,1.26,1.46],long=[250,196,232,178,226,188,214],point=(a,r)=>({x:Math.cos(a)*r,y:Math.sin(a)*r});
    g.lineStyle(1.3,0xe8dcff,.85);
    spokes.forEach((a,i)=>{const p=point(a,long[i]);g.lineBetween(0,0,p.x,p.y)});
    for(const r of [40,72,108,148,180])for(let i=1;i<spokes.length;i++){
      const a=point(spokes[i-1],r),b=point(spokes[i],r),m=point((spokes[i-1]+spokes[i])/2,r*.9);
      g.lineBetween(a.x,a.y,m.x,m.y);g.lineBetween(m.x,m.y,b.x,b.y);
    }
    g.generateTexture(key,256,256);g.destroy();
  }
  for(const [x,y,r,flip] of d.at)s.add.image(x,y,key).setOrigin(flip?1:0,0).setFlipX(!!flip).setDisplaySize(r,r).setDepth(2).setAlpha(.34);
  return {};
}

/* {type:"run-note",x,title,lines,note} 手記石板：走主線的人在這裡也看得到支線教的那一條 */
function runNotePart(room,d){
  const board=runTabletPart(room,d);
  let read=false;
  return {r:board.r,mark:()=>read?"seen":"new",use:()=>{read=true;mapNote(d.note);room.say(d.title,"assets/hd73/map-face.webp",d.lines)}};
}

function mapRunRooms(){
  const run=(name,width,bg,ledge,extra)=>({name,width,bg,bgTop:true,ledge,hints:[],platforms:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{})});
  const step=(x1,x2,top,mat)=>({x1,x2,top,mat:mat||"iron"});
  const crumble=(x1,x2,top)=>({type:"run-crumble",id:"c"+x1+"-"+(top||0),x1,x2,...(top?{top}:{})});
  return {
    /* 水晶礦道：往右走。吊燈是主角：躲它，也能打斷鍊子拿它砸怪 */
    "map-r1":run("水晶礦道",3400,"m-bg-deepmine","iron",{
      foes:["spider","ghost"],
      gaps:[{from:1200,to:1340},{from:2200,to:2330}],
      steps:[step(1060,1160,360),step(1220,1320,250),step(1420,1520,160),step(2440,2560,360),step(2600,2720,250),step(2760,2900,140)],
      goal:"目標：爬上石階，鑽進上面的洞",
      intro:"礦燈的鍊子鬆了：看到它晃就快走開。怪在底下的時候，打斷鍊子砸牠！",
      things:[
        {type:"run-veil",id:"veil",tint:0x021018,alpha:.24,fog:0x58d8f0,fogAlpha:.24},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[760,"spider"]]},
          {zone:[950,1250],mobs:[[1690,"spider"],[1800,"spider"]]},
          {zone:[1950,2300],mobs:[[2420,"ghost"],[2640,"spider"],[2860,"ghost"]]}]},
        {type:"run-lamp",id:"l1",x:520,y:225},
        {type:"run-lamp",id:"l2",x:1660,y:215},
        {type:"run-lamp",id:"l3",x:1840,y:215},
        {type:"run-lamp",id:"l4",x:2610,y:170},
        crumble(1200,1270),crumble(1270,1340),
        candle("a",300),candle("b",920),candle("c",2070),candle("d",2660,250),
        decor("books",180),
        {type:"run-mapchest",id:"map-r1-chest",x:1470,base:160},
        {type:"run-peek",id:"peek",x:3290,chest:"map-4-chest",text:"支線：轉盤間 →"},
        {type:"zone-sign",id:"sign-short",x:3100,y:300,text:"往下：補橋總站",when:()=>mapShortcutOpen()},
        {type:"zone-sign",id:"sign-up",x:2760,y:215,text:"往上：斷軌懸橋"}]}),
    /* 斷軌懸橋：橫越深淵。兩塊礦車板接力，再衝過一截一截鬆掉的斷軌 */
    "map-r2":run("斷軌懸橋",3200,"m-bg-rooftops","iron",{
      foes:["spider","ghost","mimic"],
      gaps:[{from:500,to:1500},{from:1800,to:2600}],
      steps:[step(620,720,360,"iron"),step(780,880,250,"iron"),step(940,1060,160,"iron"),step(2680,2760,360,"iron"),step(2820,2960,250,"iron")],
      goal:"目標：搭礦車板越過深淵",
      intro:"橋斷了一大截。礦車板來回跑，看它靠過來再上去。",
      things:[
        {type:"run-veil",id:"veil",tint:0x042026,alpha:.46,fog:0x35c0a6,fogAlpha:.3},
        {type:"run-abyss",id:"abyss",art:"pit-night",mist:0x58c8b0},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[760,"ghost"]]},
          {zone:[1100,1400],mobs:[[1660,"spider"],[2080,"ghost"]]},
          {zone:[2300,2650],mobs:[[2900,"mimic",false,{top:250}],[2850,"spider"],[2960,"ghost"],[2780,"spider"]]}]},
        {type:"run-mover",id:"cartA",x1:500,x2:660,top:470,to:{x:460},period:2.6,pause:1},
        {type:"run-mover",id:"cartB",x1:1120,x2:1280,top:470,to:{x:220},period:2.6,pause:1,phase:.5},
        crumble(1800,1900),crumble(1900,2000),crumble(2100,2200),crumble(2200,2300),crumble(2400,2500),crumble(2500,2600),
        candle("a",420),candle("b",1540),candle("c",2680),candle("d",830,250),
        decor("brazier",260),decor("brazier",3170),
        {type:"run-mapchest",id:"map-r2-chest",x:1000,base:160},
        {type:"run-note",id:"note",x:1600,note:2,title:"站牌手記",lines:["寄貨的地址要寫三樣，順序是：城 → 房間 → 要找什麼。","先認城，再認房間，最後才是東西。"]},
        {type:"zone-sign",id:"sign-end",x:3050,y:300,text:"往下：換號房"}]}),
    /* 蛛網豎坑：往下落。從高台進來一層層下去；第二段爬上去再落下，寶箱要「掉對地方」 */
    "map-r3":run("蛛網豎坑",2800,"m-bg-deepmine","iron",{
      foes:["spider","ghost"],
      gaps:[{from:1520,to:2440}],
      steps:[step(420,700,160),step(740,860,250),step(920,1040,360),step(1400,1520,360),step(1580,1700,250),
        step(1760,1900,160),step(1930,2030,250),step(2060,2200,160),step(2260,2360,250),step(2420,2520,360),
        step(2560,2720,250),step(2620,2780,140)], /* v95 右端跳回補橋總站 */
      goal:"目標：爬下豎坑，走到最左邊跳上石台",
      intro:"坑裡都是蛛網，蜘蛛會從頭上掉下來。一層一層往下走。",
      things:[
        {type:"run-veil",id:"veil",tint:0x3a0852,alpha:.44,fog:0xc664e6,fogAlpha:.44},
        {type:"run-webs",id:"webs",at:[[0,0,300],[700,0,220],[1120,0,260,true],[1180,0,200],[1900,0,320],[2480,0,240,true],[2800,0,300,true]]},
        {type:"run-course",id:"course",waves:[
          {zone:[0,760],mobs:[[990,"spider"]]},
          {zone:[800,1060],mobs:[[1270,"spider"],[1900,"ghost"]]},
          {zone:[2150,2500],mobs:[[2720,"spider"],[2640,"ghost"]]}]},
        {type:"run-wall",id:"wall",x:200,flag:"map-wall",say:"牆後面有一道往上的石階，吹得到夜風。"},
        {type:"run-wall",id:"web",x:1140,flag:"map-web",say:"擋路的石堆敲開了！"},
        candle("a",520,160),candle("b",780),candle("c",1340),candle("d",2620),
        decor("sarcophagus",330),decor("big-gear",1040),
        {type:"run-mapchest",id:"map-r3-chest",x:1980,base:250},
        {type:"zone-sign",id:"sign-end",x:2700,y:340,text:"往上：補橋總站"}]}),
    /* 觀星露台（密境）：往上爬。兩支大鐘擺守著最高處的寶箱 */
    "map-r4":run("觀星露台",2400,"m-bg-rooftops","stone",{
      foes:["spider","ghost"],
      gaps:[{from:1100,to:1800}],
      steps:[step(1860,1980,360,"stone"),step(1700,1820,250,"stone"),step(1050,1620,250,"stone"),step(940,1010,360,"stone"),step(480,900,250,"stone"),step(220,430,160,"stone")],
      goal:"目標：爬到露台最高處",
      intro:"很少人上得來的露台，星星看得好清楚。小心頭上盪的大鐘擺。",
      things:[
        {type:"run-veil",id:"veil",tint:0x030a2c,alpha:.55,fog:0x5a78e0,fogAlpha:.22,moon:{x:700,y:120,r:52,sf:.2}},
        {type:"run-stars",id:"stars"},
        {type:"run-abyss",id:"abyss",art:"pit-night",mist:0x8ea6ff},
        {type:"run-course",id:"course",waves:[
          {zone:[2000,2400],mobs:[[1760,"ghost"]]},
          {zone:[1350,1800],mobs:[[1000,"ghost"],[800,"spider"]]},
          {zone:[950,1200],mobs:[[700,"ghost"],[560,"spider"],[330,"spider"]]}]},
        {type:"run-blade",id:"blade1",x:1330,floor:250,y:-150,arc:16,period:2.6},
        {type:"run-blade",id:"blade2",x:690,floor:250,y:-150,arc:14,period:2.6,phase:.5},
        candle("a",2200),candle("b",1110,250),candle("c",860,250),candle("d",170),
        decor("candelabra",2300),decor("banner",1600,150),
        {type:"run-mapchest",id:"map-r4-chest",x:340,base:160},
        {type:"zone-sign",id:"sign-end",x:200,text:"星圖露台"}]})
  };
}

if(typeof Castle!=="undefined")for(const [type,part] of [["run-stars",runStarsPart],["run-webs",runWebsPart],["run-mapchest",runMapChestPart],["run-note",runNotePart]])Castle.registerPart(type,part);

/* 舊房的程式缺任何一支就整個不改接 */
if(typeof Castle!=="undefined"&&Castle.zone("pro-03")&&["map-1","map-2","map-3","map-4","map-5","map-6","map-8"].every(k=>ZONES.rooms[k])){
  Object.assign(ZONES.rooms,mapRunRooms());
  /* v95 方向照大地圖：伏擊坑在右上、補橋總站在左上、觀星露台在右邊，所以這兩間左右翻面 */
  for(const key of ["map-r3","map-r4"])ZONES.rooms[key]=mirrorRoom(ZONES.rooms[key]);
  const zone=Castle.zone("pro-03");
  for(const id of ["deepmine","rooftops"])MAP_TEX["m-bg-"+id]=zone.textures["m-bg-"+id]="assets/hd94/bg/"+id+".webp";
  MAP_TEX["z-chest-shut"]=zone.textures["z-chest-shut"]="assets/hd83/chest-shut.webp"; /* 支線門口的寶箱剪影 */
  /* 存檔與密語照這個順序記：只能往後接 */
  zone.solved.push("map-web","map-wall");
  zone.chests.push(...MAP_RUN_CHESTS);
  for(const [key,extra] of [["map-r1"],["map-r2"],["map-r3"],["map-r4",{kind:"secret"}]]){
    const d=ZONES.rooms[key];
    Castle.registerRoom("pro-03",key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests:[key+"-chest"],...extra});
  }
  /* 第 4 房的支線獎勵 */
  ZONES.rooms["map-4"].things.push({type:"run-mapchest",id:"map-4-chest",x:1600,flag:"map-4"});
  zone.rooms["map-4"].chests.push("map-4-chest");
  /* 第 8 房往右加寬一段：往下的缺口要離從隔壁走進來的落點和歸位鈴遠一點 */
  ZONES.rooms["map-8"].width=zone.rooms["map-8"].width=2500;
  /* v95 捷徑：第 8 房補好橋，牆上伸出石台（跨在斷橋上），跳回水晶礦道（旗標 trunk 照舊寫） */
  ZONES.rooms["map-8"].steps=[[340,500,360],[220,380,250],[330,500,140]].map(([x1,x2,top])=>({x1,x2,top,mat:"iron",when:"map-8"}));
  ZONES.rooms["map-8"].things.push({type:"zone-sign",id:"sign-r1",x:440,y:300,text:"往上：水晶礦道",when:()=>zoneWorld("pro-03").solved.includes("map-8")||mapShortcutOpen()});
  ZONES.rooms["map-r2"].entry="to-r1"; /* 沒指定入口時從礦道上來那一側進，不要掉進橋頭的洞 */
  ZONES.rooms["map-2"].doneGoal="目標：往右進水晶礦道";

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land,...extra});
  const rewire=(room,id,change,add=[])=>{
    const list=Castle.openings(room).map(o=>o.id===id?{...o,...change}:o);
    Castle.setOpenings("pro-03",room,[...list,...add]);
  };
  const at=(x,y=GROUND_Y)=>({toX:x,toY:y});
  rewire("map-2","to-map3",{to:"map-r1",at:"to-map2"});
  rewire("map-3","to-map2",{to:"map-r1",at:"to-map3"});
  /* 斷軌懸橋的尾端掉進換號房：單向，換號房這頭只看得到鐵柵（沒解謎也能往左走出去） */
  rewire("map-5",null,null,[hole("to-r2","up","map-r2","to-map5",1340,[1340,GROUND_Y],{arriveOnly:true})]);
  rewire("map-6",null,null,[hole("to-r3","down","map-r3","to-map6",560,[450,GROUND_Y],{need:"map-ambush",needMsg:"坑口的鐵柵關著。怪物打退了才會開。",needRoute:mapBootsNeed})]);
  rewire("map-8",null,null,[hole("to-r3","down","map-r3","to-map8",2100,[1980,GROUND_Y]),
    hole("short-map","up","map-r1","to-map8",420,[660,GROUND_Y],{need:"map-8",oneWay:true,short:"trunk",setFlag:"trunk",needMsg:"牆上的石台還收著，補好橋才伸得出來。"})]);
  Castle.setOpenings("pro-03","map-r1",[edge("to-map2","left","map-2","to-map3",at(1090)),edge("to-map3","right","map-3","to-map2",at(80)),
    hole("to-r2","up","map-r2","to-r1",2840,[2700,GROUND_Y]),
    hole("to-map8","down","map-8","short-map",3100,[2960,GROUND_Y],{ready:mapShortcutOpen,needMsg:"鐵柵鎖著：要從補橋總站那一邊打通。"})]);
  Castle.setOpenings("pro-03","map-r2",[hole("to-r1","down","map-r1","to-r2",150,[290,GROUND_Y]),
    hole("to-map5","down","map-5","to-r2",3050,[2930,GROUND_Y])]);
  Castle.setOpenings("pro-03","map-r3",[hole("to-map6","up","map-6","to-r3",2300,[2160,160],{y:160}),
    hole("to-map8","up","map-8","to-r3",100,[220,GROUND_Y]),edge("to-r4","right","map-r4","to-r3",at(80))]);
  Castle.setOpenings("pro-03","map-r4",[edge("to-r3","left","map-r3","to-r4",at(2710))]);
}
