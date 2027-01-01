"use strict";
/* v94 城門的跑圖房（城外棧道、地下墓道、城牆屋脊、大鐘機房）與改接法。
   主線用走的：吊橋→棧道→前庭、城樓1→屋脊→3、水道1→墓道→3、鐘樓1→機房→3；城樓2、水道2、鐘樓2 是支線（v95 拆掉電梯：跳上石台進去、從地板口掉下來）。
   舊房間的謎題、怪、守衛都不動，只接新的出入口。規格：docs/v94/跑圖與新怪.md。 */
const CITY_RUN=["rampart","catacomb","rooftops","clockhall"];
/* 新寶箱不進密語，所以只給回血和鍛造碎片（打怪本來就刷得到），不給月光碎片 */
const CITY_CACHE_SCRAPS=4;
const CITY_CHESTS=["rampart-cache","catacomb-cache","rooftops-cache","clockhall-cache","tower2-cache","water2-cache","belfry2-cache"];

/* {type:"run-veil",tint,alpha,fog,moon:{x,y,r}} 只壓背景：整間換一個色調、底下起霧、可掛一輪大月亮。畫在平台和怪後面 */
function runVeilPart(room,d){
  const s=room.s,w=room.data.width,L=s.padL||0,R=s.padR||0,full=w+L+R+400,up=room.data.rise||0;
  if(d.alpha)s.add.rectangle((w+R-L)/2,270-up/2,full,560+up,d.tint??0x05070f,d.alpha).setDepth(1.3);
  /* 手繪月亮（裁自城牆背景）：柔邊、壓暗，不搶過主角 */
  if(d.moon&&runArt(s,"moon")){
    const {x,y,r}=d.moon,sf=d.moon.sf??.35;
    s.add.image(x-(1-sf)*(x-585),y,"run-art-moon").setDisplaySize(r*2.37,r*2.37).setScrollFactor(sf,0).setDepth(1.32).setAlpha(.62).setTint(d.moon.tint??0xd8c2bc);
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

/* {type:"run-abyss",art,mist} 坑裡疊一條遠處的屋頂（手繪屋頂裁縮壓暗）和一層薄霧：看得出掉下去很深。只畫在坑底，不碰石台邊 */
function runAbyssPart(room,d){
  const s=room.s,fog="run-g-mist";
  if(!s.textures.exists(fog)){
    const g=s.make.graphics({x:0,y:0},false);
    for(let i=0;i<9;i++)g.fillStyle(0xffffff,.05).fillEllipse(30+i*58,14+(i%3)*5,110,12+(i%2)*6);
    g.generateTexture(fog,512,32);g.destroy();
  }
  for(const gap of room.data.gaps||[]){
    const x=gap.from+22,w=gap.to-gap.from-44;if(w<=0)continue;
    if(runArt(s,d.art))s.add.tileSprite(x,540,w,72,"run-art-"+d.art).setOrigin(0,1).setDepth(2.25).setTilePosition(gap.from%760,16);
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
      if(d.loot){editLootGive(s,d.loot,d.x,base);return} /* 地圖編輯器設的內容（edit-loot.js） */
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
      steps:[step(1140,1240,360,"stone"),step(1330,1430,250,"stone"),step(1680,1800,160,"stone"),step(2440,2580,360,"stone")],
      goal:"目標：衝過棧道，進城門前庭",
      intro:"城牆外的棧道年久失修：裂開的石板一踩就掉。別停，往前衝！",
      things:[
        {type:"run-veil",id:"veil",tint:0x071233,alpha:.22,fog:0x6f8fd8,fogAlpha:.32},
        {type:"run-abyss",id:"abyss",art:"pit-night",mist:0x8fa8ee},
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
        {type:"run-cache",id:"rampart-cache",x:1740,base:160},
        {type:"zone-sign",id:"sign-end",x:2990,text:"往右：城門前庭"}]}),
    /* 地下墓道：等節奏。地刺像浪一樣一根接一根，跟在浪後面走；坑裡躲著魚人。往右走到雙水池是主線，爬石階上去是支線 */
    catacomb:run("地下墓道",3100,"z-bg-catacomb","iron",{
      foes:["merman","skeleton","imp"],
      gaps:[{from:760,to:900},{from:2200,to:2320},{from:2520,to:2640}],
      steps:[step(1040,1150,360,"iron"),step(1200,1320,250,"iron"),step(1380,1560,250,"iron"),step(1620,1740,160,"iron"),
        step(2660,2760,360,"stone"),step(2800,2940,250,"stone"),step(2680,2840,140,"stone")],
      goal:"目標：穿過地刺浪，往右走到雙水池",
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
        {type:"run-cache",id:"catacomb-cache",x:1680,base:160},
        {type:"run-peek",id:"peek",x:2420,y:196,chest:"water2-cache",text:"支線：浮箱間 ↑"},
        {type:"zone-sign",id:"sign-up",x:3000,text:"往右：雙水池"}]}),
    /* 城牆屋脊：往上爬。整條街是空的，在屋頂上跳；長屋脊上兩把大擺刀劃過月亮，寶箱就在兩把刀中間的高台 */
    rooftops:run("城牆屋脊",3000,"z-bg-rooftops","stone",{
      foes:["archer","raven","imp"],
      gaps:[{from:560,to:2460}],
      steps:[step(630,760,360,"stone"),step(860,1040,250,"stone"),step(1150,1300,250,"stone"),
        step(1400,2200,250,"stone"),step(1750,1850,160,"stone"),step(2270,2390,360,"stone"),
        step(2500,2660,360,"stone"),step(2700,2860,250,"stone"),step(2580,2740,140,"stone")], /* 最後三階：跳上雙鏡間 */
      goal:"目標：踩著屋脊到對面",
      intro:"腳下就是整條街。踩著屋脊過去，小心上面盪下來的大刀。",
      things:[
        {type:"run-veil",id:"veil",tint:0x1c0620,alpha:.2,fog:0xb45a86,fogAlpha:.3,moon:{x:1800,y:150,r:54,sf:.2}},
        {type:"run-abyss",id:"abyss",art:"pit-dusk",mist:0xd58ab0},
        {type:"run-tablet",id:"tablet",x:200,title:"城牆刻圖",lines:["刻圖上畫著一個人舉燈，光經過中間兩面鏡子，才傳到遠方的人手上。","中間斷一段就到不了。要送給遠方朋友的東西，也一樣得經過中間那段路。"]},
        {type:"run-course",id:"course",waves:[
          {zone:[400,560],mobs:[[985,"archer",false,{top:250}]]},
          {zone:[850,1100],mobs:[[1520,"raven",false,{top:160}],[2080,"raven",false,{top:160}]]},
          {zone:[2250,2560],mobs:[[2780,"raven",false,{top:300}],[2860,"archer"],[2950,"imp"]]}]},
        {type:"run-blade",id:"blade1",x:1645,floor:250,y:-150,arc:16,period:2.6},
        {type:"run-blade",id:"blade2",x:2000,floor:250,y:-150,arc:16,period:2.6,phase:.5},
        candle("a",330),candle("b",950,250),candle("c",1800,250),candle("d",2330,360),candle("e",2740),
        decor("banner",440,150),decor("brazier",2900),
        {type:"run-cache",id:"rooftops-cache",x:1800,base:160},
        {type:"run-peek",id:"peek",x:2400,y:196,chest:"tower2-cache",text:"支線：雙鏡間 ↑"},
        {type:"zone-sign",id:"sign-up",x:2910,text:"往右：望塔"}]}),
    /* 大鐘機房：搭平台橫越齒輪深坑，邊搭邊打。中段的升降台上去有寶箱 */
    clockhall:run("大鐘機房",3000,"z-bg-clockhall","brass",{
      foes:["hound","raven","skeleton"],
      gaps:[{from:620,to:900},{from:1300,to:2360}],
      steps:[step(950,1050,360,"brass"),step(940,1080,160,"brass"),
        step(2500,2660,360,"brass"),step(2700,2860,250,"brass"),step(2580,2740,140,"brass")], /* 最後三階：跳上雙升降台 */
      goal:"目標：搭平台橫越齒輪坑",
      intro:"齒輪深坑上只有來回跑的平台。看它靠過來再上去，路上別忘了抬頭。",
      things:[
        {type:"run-veil",id:"veil",tint:0x1a0e02,alpha:.26,fog:0xd8964a,fogAlpha:.28},
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[1080,"hound"]]},
          {zone:[1150,1320],mobs:[[1720,"raven"],[2040,"raven"]]},
          {zone:[2200,2450],mobs:[[2660,"hound"],[2780,"raven"],[2880,"skeleton"]]}]},
        {type:"run-mover",id:"ferryA",x1:620,x2:750,top:470,to:{x:150},period:1.8,pause:.9},
        {type:"run-mover",id:"lift",x1:1120,x2:1210,top:360,to:{top:160},period:1.5,pause:1},
        {type:"run-mover",id:"ferry",x1:1300,x2:1520,top:470,to:{x:840},period:3.4,pause:1},
        candle("a",420),candle("b",1000,360),candle("c",1240),candle("d",2440),candle("e",2900),
        decor("big-gear",300),decor("big-gear",1180),decor("big-gear",2420),
        {type:"run-cache",id:"clockhall-cache",x:990,base:160},
        {type:"run-peek",id:"peek",x:2420,y:196,chest:"belfry2-cache",text:"支線：雙升降台 ↑"},
        {type:"zone-sign",id:"sign-up",x:2910,text:"往右：回聲橋"}]})
  };
}

if(typeof Castle!=="undefined")for(const [type,part] of [["run-veil",runVeilPart],["run-abyss",runAbyssPart],["run-cache",runCachePart]])Castle.registerPart(type,part);

/* 舊房的程式缺任何一支（快取沒更新齊）就整個不改接，讓首頁照舊提示重新載入 */
if(typeof Castle!=="undefined"&&Castle.zone("pro-01")&&["bridge","tower1","tower2","tower3","water1","water2","water3","belfry1","belfry2","belfry3"].every(k=>ZONES.rooms[k])){
  Object.assign(RUN_NEEDS,{"run-veil":["moon"],"run-abyss":["pit-night","pit-dusk"]});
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
  /* 支線房和尾房往右加寬一段放地板口：原本的位置會壓到房裡的機關和落點 */
  for(const key of ["tower2","water2","belfry2","tower3","water3","belfry3"])ZONES.rooms[key].width=zone.rooms[key].width=1560;
  /* 支線房：進來的地板口在最左邊，月鐘（belfry2）往右讓開。雙鏡間石門右邊現在是地板口，停在舊門前的舊存檔要放回石門左邊 */
  ZONES.rooms.belfry2.things.find(t=>t.id==="bell").x=275;
  ZONES.rooms.tower2.alias={next:"to-tower3"};
  /* 尾房：支線掉下來的口在最左邊，支線解開以前蓋著鐵柵 */
  for(const [key,x,op,from] of [["tower3",150,"to-tower2","tower2"],["water3",95,"to-water2","water2"],["belfry3",100,"to-belfry2","belfry2"]])
    ZONES.rooms[key].things.push({type:"cut",id:"art-drop",x,op,open:()=>zoneCityFlag(from+"-fight")});

  for(const key of ["tower2","water2","belfry2","tower3","water3","belfry3"])ZONES.rooms[key].things.push({type:"grate-tip",id:"art-tip"});
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land:[land,GROUND_Y],...extra});
  const patch=(room,id,change)=>Castle.setOpenings("pro-01",room,Castle.openings(room).map(o=>o.id===id?{...o,...change}:o));
  /* 換掉同代號的開口（整個換掉，不留舊欄位），其他照舊 */
  const swap=(room,...next)=>Castle.setOpenings("pro-01",room,[...Castle.openings(room).filter(o=>!next.some(n=>n.id===o.id)),...next]);
  const at=(x,y=GROUND_Y)=>({toX:x,toY:y});
  /* 吊橋→棧道→前庭 */
  patch("bridge","edge-court",{to:"rampart",at:"to-bridge",label:"城外棧道",...at(80)});
  patch("court","edge-bridge",{to:"rampart",at:"to-court",label:"城外棧道",...at(3110)});
  Castle.setOpenings("pro-01","rampart",[edge("to-bridge","left","bridge","edge-court",at(1526)),edge("to-court","right","court","edge-bridge",at(100))]);
  /* 城樓1→屋脊→望塔用走的；屋脊盡頭往上是雙鏡間（支線），解開後從另一頭掉進望塔 */
  patch("tower1","edge-next",{to:"rooftops",at:"to-tower1",...at(80)});
  Castle.setOpenings("pro-01","rooftops",[edge("to-tower1","left","tower1","edge-next",at(1080)),
    hole("to-tower2","up","tower2","edge-back",2660,2540),edge("to-tower3","right","tower3","to-roofs",at(80))]);
  swap("tower2",hole("edge-back","down","rooftops","to-tower2",90,200),
    hole("to-tower3","down","tower3","to-tower2",1320,880,{need:"tower2-fight",needMsg:"地板的鐵柵還蓋著，路不通。把光接到光石上、打退怪物才會開。"}));
  swap("tower3",hole("to-tower2","up","tower2","to-tower3",150,230,{arriveOnly:true,needMsg:"雙鏡間的地板口：只能從上面下來。"}),
    edge("to-roofs","left","rooftops","to-tower3",at(2910)));
  /* 水道1→墓道→雙水池用走的；墓道盡頭往上是浮箱間（支線） */
  patch("water1","to-water2",{to:"catacomb",at:"to-water1",...at(80)});
  Castle.setOpenings("pro-01","catacomb",[edge("to-water1","left","water1","to-water2",at(1080)),
    hole("to-water2","up","water2","to-water1",2760,2700),edge("to-water3","right","water3","to-tomb",at(80))]);
  swap("water2",hole("to-water1","down","catacomb","to-water2",90,200),
    hole("to-water3","down","water3","to-water2",1420,1300,{need:"water2-fight",needMsg:"地板的鐵柵還蓋著。讓箱子浮在發亮的卡槽上、打退怪物才會開。"}));
  swap("water3",hole("to-water2","up","water2","to-water3",95,200,{arriveOnly:true,needMsg:"浮箱間的地板口：只能從上面下來。"}),
    edge("to-tomb","left","catacomb","to-water3",at(3010)));
  /* 鐘樓1→大鐘機房→回聲橋用走的；機房盡頭往上是雙升降台（支線） */
  patch("belfry1","to-belfry2",{to:"clockhall",at:"to-belfry1",...at(80)});
  Castle.setOpenings("pro-01","clockhall",[edge("to-belfry1","left","belfry1","to-belfry2",at(1080,285)),
    hole("to-belfry2","up","belfry2","to-belfry1",2660,2540),edge("to-belfry3","right","belfry3","to-clock",at(80))]);
  swap("belfry2",hole("to-belfry1","down","clockhall","to-belfry2",90,200),
    hole("to-belfry3","down","belfry3","to-belfry2",1440,1300,{need:"belfry2-fight",needMsg:"地板的鐵柵還蓋著。換乘到右邊的升降台、打退怪物才會開。"}));
  swap("belfry3",hole("to-belfry2","up","belfry2","to-belfry3",100,250,{arriveOnly:true,needMsg:"雙升降台的地板口：只能從上面下來。"}),
    edge("to-clock","left","clockhall","to-belfry3",at(2910)));
  /* 舊台詞還指著原本的下一間：改成現在走得到的說法 */
  for(const key of ["tower2","water2","belfry2"])ZONES.rooms[key].doneGoal=textTable(
    [w=>w.solved.includes(key+"-fight"),"目標：從右邊的地板口跳下去"],
    "目標：打退怪物");
  Object.assign(ZONES.rooms.water2,{goal:"目標：讓箱子浮在發亮的卡槽上",intro:"高台上放著寶箱，跳不上去。地上有個會浮的箱子，和一格發亮的卡槽。"});
  ZONES.rooms.tower1.keeperTalk=["做得好。屋脊盡頭跳上石台，上面有一間兩面鏡子的房。"];
  ZONES.rooms.water1.keeperTalk=["閥門轉一下水就動，不用等誰。墓道盡頭的石台上面，還有個會浮的箱子。"];
  ZONES.rooms.belfry1.keeperTalk=["鐘聲只能讓平台動一陣子。機房盡頭跳上石台，那間有兩塊。"];
}
