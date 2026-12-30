"use strict";
/* v94 城門的跑圖房（城外棧道、地下墓道、城牆屋脊、大鐘機房）與改接法。
   主線 吊橋→棧道→前庭、城樓1→屋脊→3、水道1→墓道→3、鐘樓1→機房→3；城樓2、水道2、鐘樓2 變支線。
   舊房間的謎題、怪、守衛都不動，只接新的出入口。規格：docs/v94/跑圖與新怪.md。 */
const CITY_RUN=["rampart","catacomb","rooftops","clockhall"];
/* 新寶箱不進密語，所以只給回血和鍛造碎片（打怪本來就刷得到），不給月光碎片 */
const CITY_CACHE_SCRAPS=4;
const CITY_CHESTS=["rampart-cache","catacomb-cache","rooftops-cache","clockhall-cache","tower2-cache","water2-cache","belfry2-cache"];

/* {type:"run-veil",tint,alpha,fog,moon:{x,y,r}} 只壓背景：整間換一個色調、底下起霧、可掛一輪大月亮。畫在平台和怪後面 */
function runVeilPart(room,d){
  const s=room.s,w=room.data.width,L=s.padL||0,R=s.padR||0,full=w+L+R+400;
  if(d.alpha)s.add.rectangle((w+R-L)/2,270,full,560,d.tint??0x05070f,d.alpha).setDepth(1.3);
  if(d.moon){
    const {x,y,r}=d.moon;
    const moon=runBake(s,"run-g-moon-"+r,x,y,[-r*2,-r*2,r*4,r*4],g=>{
      for(let i=10;i;i--)g.fillStyle(0xffd9b0,.028).fillCircle(0,0,r+i*r*.09);
      g.fillStyle(0xf2d2ae,.82).fillCircle(0,0,r);
      g.fillStyle(0xe8c9a0,.55).fillCircle(-r*.3,-r*.2,r*.22).fillCircle(r*.28,r*.25,r*.15).fillCircle(r*.1,-r*.45,r*.1);
    }).setDepth(1.32).setScrollFactor(d.moon.sf??.35,0);
    moon.x=x-(1-(d.moon.sf??.35))*(x-585);
  }
  if(d.fog!==undefined){
    const key="run-g-fog";
    if(!s.textures.exists(key)){
      const g=s.make.graphics({x:0,y:0},false);
      for(let y=0;y<150;y+=3)g.fillStyle(0xffffff,(y/150)**1.6*.5).fillRect(0,y,8,3);
      g.generateTexture(key,8,150);g.destroy();
    }
    s.add.image(-L-200,GROUND_Y+70,key).setOrigin(0,1).setDisplaySize(full,190).setTint(d.fog).setAlpha(d.fogAlpha??.55).setDepth(1.34);
  }
  return {};
}

/* {type:"run-abyss",far,near,glow,mist} 坑裡畫遠處的屋頂、燈窗和一層薄霧：看得出掉下去很深。只畫在坑底，不碰石台邊 */
function runAbyssPart(room,d){
  const s=room.s,key="run-g-abyss-"+d.far+"-"+d.near;
  if(!s.textures.exists(key)){
    const g=s.make.graphics({x:0,y:0},false);
    const roofs=(color,base,list)=>{g.fillStyle(color,1);for(const [x,w,h,tip] of list){g.fillRect(x,base-h,w,h+20);g.fillTriangle(x-3,base-h,x+w/2,base-h-tip,x+w+3,base-h)}};
    roofs(d.far,46,[[8,34,6,14],[58,22,14,20],[96,46,4,12],[170,28,12,24],[214,40,6,10],[286,20,16,22],[322,52,5,13],[398,30,11,18],[446,44,7,11]]);
    g.fillStyle(d.glow,.75);for(const [x,y] of [[68,38],[182,39],[190,45],[294,37],[409,40],[466,44],[30,45]])g.fillRect(x,y,3,4);
    roofs(d.near,66,[[0,52,6,12],[76,38,12,16],[132,60,4,10],[238,44,14,18],[306,32,6,12],[364,58,10,14],[470,42,6,12]]);
    g.fillStyle(d.glow,.45);for(const [x,y] of [[92,60],[252,58],[262,58],[388,62]])g.fillRect(x,y,3,3);
    g.generateTexture(key,512,70);g.destroy();
  }
  const fog="run-g-mist";
  if(!s.textures.exists(fog)){
    const g=s.make.graphics({x:0,y:0},false);
    for(let i=0;i<9;i++)g.fillStyle(0xffffff,.05).fillEllipse(30+i*58,14+(i%3)*5,110,12+(i%2)*6);
    g.generateTexture(fog,512,32);g.destroy();
  }
  for(const gap of room.data.gaps||[]){
    const x=gap.from+22,w=gap.to-gap.from-44;if(w<=0)continue;
    s.add.tileSprite(x,540,w,62,key).setOrigin(0,1).setDepth(2.25).setTilePosition(gap.from%512,8);
    s.add.tileSprite(x,520,w,32,fog).setOrigin(0,.5).setDepth(2.26).setTint(d.mist??0x9fb4e8).setTilePosition(gap.from%300,0);
  }
  return {};
}

/* {type:"run-cache",id,x,base,flag} 跑圖房的寶箱。有 flag 的是支線獎勵：那一間解開才打得開 */
function runCachePart(room,d){
  const s=room.s,SHUT="z-chest-shut",OPEN="z-chest-open",base=d.base??GROUND_Y,open=()=>zoneWorld(room.zoneId).chests.includes(d.id),locked=()=>!!d.flag&&!room.done(d.flag);
  const im=zoneImg(s,open()?OPEN:SHUT,d.x,base+4,66,6.4,72);
  return {r:56,
    mark:()=>open()?"seen":locked()?"shut":"new",
    use:()=>{
      if(open()){room.say0("寶箱已經空了。");return}
      if(locked()){room.say0("箱子扣著。把這一間的機關解開，它才打得開。");return}
      zoneWorld(room.zoneId).chests.push(d.id);if(s.textures.exists(OPEN))im.setTexture(OPEN).setScale(66/im.height);
      playCue("loot-get");if(typeof zoneSfx==="function")zoneSfx("chest-open");s.fxRing(d.x,base-40,0xffd98a,1.6);s.fxPillar(d.x,.8);
      s.heal(Math.round(s.maxhp*.3),false);S.loot.scraps=Math.min(PASS_LIMIT,S.loot.scraps+CITY_CACHE_SCRAPS);save(true);
      s.floatText(d.x,base-90,"鍛造碎片 +"+CITY_CACHE_SCRAPS,"#ffe694",24,false,"rgba(10,12,28,.88)");s.drawHud();
    }};
}

function cityRunRooms(){
  const run=(name,width,bg,ledge,extra)=>({name,width,bg,bgTop:true,ledge,hints:[],platforms:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{})});
  const step=(x1,x2,top,mat)=>({x1,x2,top,mat});
  const crumble=(x1,x2,top)=>({type:"run-crumble",id:"c"+x1+"-"+(top||0),x1,x2,...(top?{top}:{})});
  return {
    /* 城外棧道：往右衝。先一塊棧板教「裂的會掉」，再一整排邊跑邊掉。上路（石台）有寶箱 */
    rampart:run("城外棧道",3200,"z-bg-rampart","stone",{
      foes:["hound","archer","skeleton"],
      gaps:[{from:760,to:940},{from:1300,to:2300}],
      steps:[step(1140,1240,360,"stone"),step(1330,1430,250,"stone"),step(1680,1800,140,"stone"),step(2440,2580,360,"stone")],
      goal:"目標：衝過棧道，進城門前庭",
      intro:"城牆外的棧道年久失修：裂開的石板一踩就掉。別停，往前衝！",
      things:[
        {type:"run-veil",id:"veil",tint:0x071233,alpha:.22,fog:0x6f8fd8,fogAlpha:.32},
        {type:"run-abyss",id:"abyss",far:0x1a2250,near:0x0d1230,glow:0xffc76a,mist:0x8fa8ee},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[660,"hound"]]},
          {zone:[920,1180],mobs:[[2420,"hound"],[2510,"archer",false,{top:360}]]},
          {zone:[2300,2600],mobs:[[2860,"skeleton"],[3000,"hound"],[3100,"archer"]]}]},
        crumble(760,850),crumble(850,940), /* 每塊 90：走一步過一塊，才不會走到一半掉下去 */
        
        crumble(1300,1400),crumble(1400,1500),crumble(1500,1600),
        crumble(1690,1790),crumble(1790,1890),
        crumble(1990,2090),crumble(2090,2200),crumble(2200,2300),
        crumble(1500,1590,250),
        candle("a",300),candle("b",1010),candle("c",1380,250),candle("d",2380),candle("e",2900),
        decor("brazier",170),decor("banner",2510,150),decor("brazier",3120),
        {type:"run-cache",id:"rampart-cache",x:1740,base:140},
        {type:"zone-sign",id:"sign-end",x:2990,text:"往右：城門前庭"}]}),
    /* 地下墓道：等節奏。地刺像浪一樣一根接一根，跟在浪後面走；坑裡躲著魚人。爬上石階搭籠子是主線，往右是支線 */
    catacomb:run("地下墓道",3100,"z-bg-catacomb","iron",{
      foes:["merman","skeleton","imp"],
      gaps:[{from:760,to:900},{from:2200,to:2320},{from:2520,to:2640}],
      steps:[step(1040,1150,360,"iron"),step(1200,1320,250,"iron"),step(1380,1560,250,"iron"),step(1620,1740,140,"iron"),
        step(2660,2760,360,"stone"),step(2800,2940,250,"stone")],
      goal:"目標：穿過地刺浪，爬石階搭升降籠",
      intro:"墓道的地刺一根接一根升起來。看準了，跟在浪後面走。",
      things:[
        {type:"run-veil",id:"veil",tint:0x02140f,alpha:.3,fog:0x5fd3a0,fogAlpha:.38},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[830,"merman"]]},
          {zone:[950,1150],mobs:[[2260,"merman"],[2440,"skeleton"]]},
          {zone:[2000,2300],mobs:[[2580,"merman"],[2740,"skeleton"],[3000,"imp"]]}]},
        ...[0,1,2,3,4,5].map(i=>({type:"run-spikes",id:"wave"+i,x1:1190+i*170,x2:1260+i*170,phase:(2-i*.26)%1})), /* 一根接一根往右升，間隔 100 站得住人 */
        {type:"run-spikes",id:"top",x1:1470,x2:1520,top:250,phase:.5},
        candle("a",420),candle("b",1090,360),candle("c",2120),candle("d",2830,250),
        decor("sarcophagus",560),decor("candelabra",1010),decor("sarcophagus",2440),
        {type:"run-cache",id:"catacomb-cache",x:1680,base:140},
        {type:"run-peek",id:"peek",x:3015,chest:"water2-cache",text:"支線：浮箱間 →"},
        {type:"zone-sign",id:"sign-up",x:2870,y:165,text:"升降籠：雙水池"}]}),
    /* 城牆屋脊：往上爬。整條街是空的，在屋頂上跳；長屋脊上兩把大擺刀劃過月亮，寶箱就在兩把刀中間的高台 */
    rooftops:run("城牆屋脊",3000,"z-bg-rooftops","stone",{
      foes:["archer","raven","imp"],
      gaps:[{from:560,to:2460}],
      steps:[step(630,760,360,"stone"),step(860,1040,250,"stone"),step(1150,1300,250,"stone"),
        step(1400,2200,250,"stone"),step(1750,1850,140,"stone"),step(2270,2390,360,"stone")],
      goal:"目標：踩著屋脊到對面",
      intro:"腳下就是整條街。踩著屋脊過去，小心上面盪下來的大刀。",
      things:[
        {type:"run-veil",id:"veil",tint:0x1c0620,alpha:.2,fog:0xb45a86,fogAlpha:.3,moon:{x:1800,y:150,r:66,sf:.2}},
        {type:"run-abyss",id:"abyss",far:0x30193c,near:0x170c20,glow:0xffb45a,mist:0xd58ab0},
        {type:"run-tablet",id:"tablet",x:200,title:"城牆刻圖",lines:["刻圖上畫著一個人舉燈，光經過中間兩面鏡子，才傳到遠方的人手上。","中間斷一段就到不了。要送給遠方朋友的東西，也一樣得經過中間那段路。"]},
        {type:"run-course",id:"course",waves:[
          {zone:[400,560],mobs:[[985,"archer",false,{top:250}]]},
          {zone:[850,1100],mobs:[[1520,"raven",false,{top:140}],[2080,"raven",false,{top:140}]]},
          {zone:[2250,2560],mobs:[[2780,"raven",false,{top:300}],[2860,"archer"],[2950,"imp"]]}]},
        {type:"run-blade",id:"blade1",x:1600,floor:250,y:-150,arc:16,period:2.6},
        {type:"run-blade",id:"blade2",x:2000,floor:250,y:-150,arc:16,period:2.6,phase:.5},
        candle("a",330),candle("b",950,250),candle("c",1800,250),candle("d",2330,360),candle("e",2740),
        decor("banner",440,150),decor("brazier",2900),
        {type:"run-cache",id:"rooftops-cache",x:1800,base:140},
        {type:"run-peek",id:"peek",x:2860,y:282,chest:"tower2-cache",text:"支線：雙鏡間 →"},
        {type:"zone-sign",id:"sign-up",x:2620,y:250,text:"升降籠：望塔"}]}),
    /* 大鐘機房：搭平台橫越齒輪深坑，邊搭邊打。中段的升降台上去有寶箱 */
    clockhall:run("大鐘機房",3000,"z-bg-clockhall","brass",{
      foes:["hound","raven","skeleton"],
      gaps:[{from:620,to:900},{from:1300,to:2360}],
      steps:[step(950,1050,360,"brass"),step(940,1080,140,"brass")],
      goal:"目標：搭平台橫越齒輪坑",
      intro:"齒輪深坑上只有來回跑的平台。看它靠過來再上去，路上別忘了抬頭。",
      things:[
        {type:"run-veil",id:"veil",tint:0x1a0e02,alpha:.26,fog:0xd8964a,fogAlpha:.28},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[1080,"hound"]]},
          {zone:[1150,1320],mobs:[[1720,"raven"],[2040,"raven"]]},
          {zone:[2200,2450],mobs:[[2660,"hound"],[2780,"raven"],[2880,"skeleton"]]}]},
        {type:"run-mover",id:"ferryA",x1:620,x2:750,top:470,to:{x:150},period:1.8,pause:.9},
        {type:"run-mover",id:"lift",x1:1120,x2:1210,top:360,to:{top:150},period:1.5,pause:1},
        {type:"run-mover",id:"ferry",x1:1300,x2:1520,top:470,to:{x:840},period:3.4,pause:1},
        candle("a",420),candle("b",1000,360),candle("c",1240),candle("d",2440),candle("e",2900),
        decor("big-gear",300),decor("big-gear",1180),decor("big-gear",2420),
        {type:"run-cache",id:"clockhall-cache",x:990,base:140},
        {type:"run-peek",id:"peek",x:2930,y:282,chest:"belfry2-cache",text:"支線：雙升降台 →"},
        {type:"zone-sign",id:"sign-up",x:2620,y:250,text:"升降籠：回聲橋"}]})
  };
}

if(typeof Castle!=="undefined")for(const [type,part] of [["run-veil",runVeilPart],["run-abyss",runAbyssPart],["run-cache",runCachePart]])Castle.registerPart(type,part);

/* 舊房的程式缺任何一支（快取沒更新齊）就整個不改接，讓首頁照舊提示重新載入 */
if(typeof Castle!=="undefined"&&Castle.zone("pro-01")&&["bridge","tower1","tower2","tower3","water1","water2","water3","belfry1","belfry2","belfry3"].every(k=>ZONES.rooms[k])){
  Object.assign(ZONES.rooms,cityRunRooms());
  const zone=Castle.zone("pro-01");
  for(const id of CITY_RUN)ZONE_TEX["z-bg-"+id]=zone.textures["z-bg-"+id]="assets/hd94/bg/"+id+".webp";
  zone.chests.push(...CITY_CHESTS);
  for(const [key,chest] of [["rampart","rampart-cache"],["catacomb","catacomb-cache"],["rooftops","rooftops-cache"],["clockhall","clockhall-cache"]]){
    const d=ZONES.rooms[key];
    Castle.registerRoom("pro-01",key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests:[chest]});
  }
  /* 支線房的獎勵：解開那一間的機關才打得開 */
  for(const [key,x,base] of [["tower2",390,GROUND_Y],["water2",990,285],["belfry2",1000,212]]){
    ZONES.rooms[key].things.push({type:"run-cache",id:key+"-cache",x,base,flag:key});
    zone.rooms[key].chests.push(key+"-cache");
  }
  /* 第三間往右加寬一段放新的升降籠：原本的位置會壓到房裡的機關和落點 */
  for(const key of ["tower3","water3","belfry3"])ZONES.rooms[key].width=zone.rooms[key].width=1560;

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const cage=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"ride",w:110,stopOnly:true,x,land,...extra});
  const rewire=(room,id,change,add=[])=>{
    const list=Castle.openings(room).map(o=>o.id===id?{...o,...change}:o);
    Castle.setOpenings("pro-01",room,[...list,...add]);
  };
  const at=(x,y=GROUND_Y)=>({toX:x,toY:y});
  /* 吊橋→棧道→前庭 */
  rewire("bridge","edge-court",{to:"rampart",at:"to-bridge",label:"城外棧道",...at(80)});
  rewire("court","edge-bridge",{to:"rampart",at:"to-court",label:"城外棧道",...at(3110)});
  Castle.setOpenings("pro-01","rampart",[edge("to-bridge","left","bridge","edge-court",at(1526)),edge("to-court","right","court","edge-bridge",at(100))]);
  /* 城樓1→屋脊→（籠）望塔；屋脊往右是雙鏡間（支線） */
  rewire("tower1","edge-next",{to:"rooftops",at:"to-tower1",...at(80)});
  rewire("tower2","edge-back",{to:"rooftops",at:"to-tower2",...at(2910)});
  rewire("tower3",null,null,[cage("to-roofs","down","rooftops","to-tower3",1440,[1300,GROUND_Y])]);
  Castle.setOpenings("pro-01","rooftops",[edge("to-tower1","left","tower1","edge-next",at(1080)),edge("to-tower2","right","tower2","edge-back",at(80)),
    cage("to-tower3","up","tower3","to-roofs",2660,[2540,GROUND_Y])]);
  /* 水道1→墓道→（籠）雙水池；墓道往右是浮箱間（支線） */
  rewire("water1","to-water2",{to:"catacomb",at:"to-water1",...at(80)});
  rewire("water2","to-water1",{to:"catacomb",at:"to-water2",...at(3010)});
  rewire("water3",null,null,[cage("to-tomb","down","catacomb","to-water3",1440,[1300,GROUND_Y])]);
  Castle.setOpenings("pro-01","catacomb",[edge("to-water1","left","water1","to-water2",at(1080)),edge("to-water2","right","water2","to-water1",at(80)),
    cage("to-water3","up","water3","to-tomb",2870,[2720,GROUND_Y],{y:250})]);
  /* 鐘樓1→大鐘機房→（籠）回聲橋；機房往右是雙升降台（支線） */
  rewire("belfry1","to-belfry2",{to:"clockhall",at:"to-belfry1",...at(80)});
  rewire("belfry2","to-belfry1",{to:"clockhall",at:"to-belfry2",...at(2910)});
  rewire("belfry3",null,null,[cage("to-clock","down","clockhall","to-belfry3",1440,[1300,GROUND_Y])]);
  Castle.setOpenings("pro-01","clockhall",[edge("to-belfry1","left","belfry1","to-belfry2",at(1080,285)),edge("to-belfry2","right","belfry2","to-belfry1",at(80)),
    cage("to-belfry3","up","belfry3","to-clock",2660,[2540,GROUND_Y])]);
  /* 舊台詞還指著原本的下一間：改成現在走得到的說法 */
  ZONES.rooms.tower1.keeperTalk=["做得好。過了屋脊往右，有一間兩面鏡子的房。"];
  ZONES.rooms.water1.keeperTalk=["閥門轉一下水就動，不用等誰。墓道右邊還有個會浮的箱子。"];
  ZONES.rooms.belfry1.keeperTalk=["鐘聲只能讓平台動一陣子。機房右邊那間有兩塊。"];
}
