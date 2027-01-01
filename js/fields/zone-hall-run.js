"use strict";
/* v94 信使大廳的跑圖房（甲郵道長橋、乙沉水迴廊、丙信塔外牆、丁管線深處）與改接法。
   主線 1→2→甲→乙→5→6→（7→丙）→8→9；3、4、7 的謎題變支線。規格：docs/v94/跑圖與新怪.md。
   舊房間的謎題、怪、守衛都不動，只接新的出入口。 */
function hallRunRooms(){
  const run=(name,width,extra)=>({name,width,bg:"h-bg-pipe",ledge:"brass",hints:[],platforms:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{})});
  const step=(x1,x2,top,mat)=>({x1,x2,top,mat:mat||"brass"});
  const crumble=(x1,x2,top)=>({type:"run-crumble",id:"c"+x1+"-"+(top||0),x1,x2,...(top?{top}:{})});
  return {
    /* 甲：熱身（魚人）→崩落石台→擺錘刀混怪→喘息與寶箱。上路（銅台）難走，有寶箱 */
    "hall-r1":run("郵道長橋",3500,{bg:"run-bg-rampart",bgTop:true,
      foes:["merman","raven","skeleton","imp"],
      gaps:[{from:560,to:700},{from:900,to:1300},{from:1400,to:1720}],
      steps:[step(420,540,360),step(600,720,250),step(1320,1420,250),step(1650,1780,160),
        step(2820,2940,360,"stone"),step(2980,3120,250,"stone"),step(3140,3300,140,"stone")],
      goal:"目標：走過長橋，爬石階上去",
      intro:"長橋年久失修：裂開的石板一踩就掉，別停下來。",
      things:[
        {type:"run-course",id:"course",waves:[
          {zone:[0,420],mobs:[[630,"merman"],[840,"raven"]]},
          {zone:[1290,1430],mobs:[[1640,"raven"],[1860,"skeleton"],[2240,"merman"]]},
          {zone:[2350,2850],mobs:[[3080,"imp"],[3210,"raven"],[3360,"skeleton"]]}]},
        crumble(955,1065),crumble(1130,1240),crumble(1455,1550),crumble(1610,1690),
        crumble(800,880,250),crumble(960,1040,250),crumble(1120,1200,250),
        {type:"run-mover",id:"ferry",x1:1455,x2:1545,top:250,to:{x:80,top:228},period:1.8,pause:.8},
        {type:"run-blade",id:"blade1",x:1990,arc:20,period:2.6},
        {type:"run-blade",id:"blade2",x:2575,arc:16,period:2.6,phase:.5},
        candle("a",300),candle("b",1350),candle("c",660,250),candle("d",3050,250),candle("e",3440),
        decor("brazier",180),decor("brazier",3420),
        {type:"chest",id:"hall-r1-chest",x:1715,base:160},
        {type:"zone-sign",id:"sign-up",x:3220,text:"往上：沉水迴廊"},
        {type:"run-peek",id:"peek",x:3370,chest:"hall-4-chest",text:"支線：鈴室 →"},
        {type:"zone-sign",id:"sign-short",x:2890,y:300,text:"往下：總收發間",when:()=>hallShortcutOpen()}]}),
    /* 乙：熱身→乘著移動平台過水→地刺長廊混怪→畫板與往下的缺口。上路（銅台與升降台）有寶箱 */
    "hall-r2":run("沉水迴廊",2800,{bg:"run-bg-catacomb",bgTop:true,
      foes:["merman","raven","skeleton","imp"],
      gaps:[{from:560,to:1180},{from:1900,to:2240}],
      steps:[step(380,500,360),step(580,700,250),step(990,1130,160),step(1240,1420,250,"stone"),step(1700,1820,360,"stone")],
      goal:"目標：搭上移動平台，走到盡頭跳下缺口",
      intro:"水漫進了迴廊。看準平台靠過來的時候再跳上去。",
      things:[
        {type:"run-course",id:"course",waves:[
          {zone:[150,520],mobs:[[760,"merman"],[1040,"raven"]]},
          {zone:[1180,1330],mobs:[[1560,"skeleton"],[1780,"raven"],[2070,"merman"]]},
          {zone:[1850,2300],mobs:[[2400,"imp"],[2680,"raven"]]}]},
        {type:"run-mover",id:"ferryA",x1:600,x2:720,top:470,to:{x:180},period:2,pause:.8},
        /* 兩台渡船同一個週期、剛好相反：甲靠右停的時候乙靠左停，接得上 */
        {type:"run-mover",id:"ferryB",x1:930,x2:1050,top:470,to:{x:110},period:1.6,pause:1.2,phase:.5},
        {type:"run-mover",id:"lift",x1:810,x2:910,top:250,to:{top:165},period:1.5,pause:1},
        {type:"run-mover",id:"ferryC",x1:1925,x2:2075,top:470,to:{x:140},period:1.8,pause:.9},
        {type:"run-spikes",id:"sp1",x1:1330,x2:1430},
        {type:"run-spikes",id:"sp2",x1:1560,x2:1660,phase:.5},
        {type:"run-spikes",id:"sp3",x1:1300,x2:1360,top:250,phase:.25},
        candle("a",440),candle("b",1150,160),candle("c",1240),candle("d",1760,360),candle("e",2360),
        decor("candelabra",470),decor("candelabra",2470),
        {type:"chest",id:"hall-r2-chest",x:1060,base:160},
        {type:"run-tablet",id:"tablet",x:2390,title:"櫃台畫板",lines:["畫板上畫著三步：寄出、櫃台搖鈴、回信進匣子。","寄到了還不算完。回信回來，才知道對方真的收到了。"]},
        {type:"zone-sign",id:"sign-end",x:2620,y:300,text:"往下：暗管間"}]}),
    /* 丙：由右往左。落下吊燈兩段（跳起來打斷鏈子可以砸怪）→裂石台→左端跳回總收發間；左端裂牆後面是丁 */
    "hall-r3":run("信塔外牆",2900,{bg:"run-bg-rampart",bgTop:true,
      foes:["merman","raven","skeleton","imp"],
      gaps:[{from:2340,to:2470},{from:1500,to:1680},{from:760,to:960}],
      steps:[step(2150,2270,360,"stone"),step(1980,2090,250,"stone"),step(1220,1340,250,"stone"),step(1020,1180,160,"stone"),
        step(2620,2800,360),step(2720,2890,250),step(2670,2850,140), /* v95 右端跳回水車升降台 */
        step(390,550,360),step(260,420,250),step(350,510,140)], /* v95 左端跳回總收發間；右緣避開 x640 的吊燈 */
      goal:textTable(
        [(w,room)=>room.s.hero.x>1935&&room.s.hero.x<2480&&!room.thing("bird-gate1")?.isOpen(),"目標：放出信鳥，等牠把回信帶回來"],
        [(w,room)=>room.s.hero.x>990&&room.s.hero.x<1700&&!room.thing("bird-gate2")?.isOpen(),"目標：兩封回信都要有人接，石門才會開"],
        "目標：爬過外牆，從左端跳回總收發間"),
      intro:"信塔的外牆。頭上的吊燈鬆了：看到它晃，就快走。",
      things:[
        {type:"run-course",id:"course",waves:[
          {zone:[2500,2900],mobs:[[2400,"merman"],[2080,"raven"]]},
          {zone:[1700,1900],mobs:[[1590,"merman"],[1400,"skeleton"],[1150,"raven"]]},
          {zone:[700,950],mobs:[[640,"imp"],[540,"skeleton"]]}]},
        {type:"run-lamp",id:"l2",x:1755,y:235},
        /* v96 信鳥：第一站學會「放鳥、等牠回來」；第二站兩隻一遠一近，先放遠的剛好兩頭都接得到 */
        {type:"bird-gate",id:"bird-gate1",x:1935,flag:"hall-bird",back:220},
        {type:"bird-post",id:"bird1",x:2050,gate:"bird-gate1",r:140,window:{x:2260,y:130},stay:2.2,tone:"white",crows:[[2190,"raven"],[2290,"raven"]]},
        {type:"bird-gate",id:"bird-gate2",x:990,flag:"hall-r3",back:220},
        {type:"bird-post",id:"bird2",x:1400,gate:"bird-gate2",r:130,window:{x:1598,y:135},stay:2.4,tone:"white",crows:[[1480,"raven"]]},
        {type:"bird-post",id:"bird3",x:1090,gate:"bird-gate2",r:130,window:{x:1200,y:110},stay:.5,tone:"blue",crows:[[1200,"raven"]]},
        {type:"run-lamp",id:"l4",x:640,y:235},
        {type:"run-crumble",id:"c1",x1:1540,x2:1640},
        {type:"run-crumble",id:"c2",x1:805,x2:905},
        {type:"run-crumble",id:"u1",x1:1800,x2:1890,top:220},
        {type:"run-crumble",id:"u2",x1:1640,x2:1730,top:190},
        {type:"run-crumble",id:"u3",x1:1440,x2:1530,top:220},
        {type:"run-wall",id:"wall",x:200,flag:"hall-wall",say:"牆後面是一條通往管線深處的路！"},
        candle("a",2870),candle("b",2030,250),candle("c",1130,160),candle("d",330),
        decor("banner",900,150),
        {type:"chest",id:"hall-r3-chest",x:1070,base:160},
        {type:"run-tablet",id:"tablet",x:2535,title:"塔牆畫板",lines:["畫板上畫著：信送上樓，回信再送下來。","一去一回是一組。少了回信，這趟就還沒完。"]},
        {type:"zone-sign",id:"sign-end",x:700,y:300,text:"往上：總收發間"}]}),
    /* 丁（密境）：由右往左。地刺一段接一段，走到底有寶箱；原路回丙 */
    "hall-r4":run("管線深處",2400,{bg:"run-bg-clockhall",bgTop:true,
      foes:["raven","skeleton","merman"],
      gaps:[{from:1180,to:1320}],
      steps:[step(1760,1880,360,"iron"),step(1560,1680,250,"iron"),step(560,700,360,"iron"),step(360,480,250,"iron")],
      goal:"目標：走到管線最深處",
      intro:"很少人走到這裡。地刺一伸一縮，數著節奏走。",
      things:[
        {type:"run-course",id:"course",waves:[
          {zone:[2000,2400],mobs:[[1700,"skeleton"],[1500,"raven"]]},
          {zone:[1350,1600],mobs:[[1250,"merman"],[900,"raven"],[520,"skeleton"]]}]},
        {type:"run-spikes",id:"s1",x1:1980,x2:2080},
        {type:"run-spikes",id:"s2",x1:1760,x2:1860,phase:.35},
        {type:"run-spikes",id:"s3",x1:1500,x2:1620,phase:.7},
        {type:"run-spikes",id:"s4",x1:960,x2:1070},
        {type:"run-spikes",id:"s5",x1:760,x2:870,phase:.35},
        {type:"run-spikes",id:"s6",x1:380,x2:480,phase:.7},
        candle("a",2250),candle("b",1620,250),candle("c",630,360),candle("d",230),
        decor("books",250),decor("big-gear",1660),
        {type:"chest",id:"hall-r4-chest",x:120},
        {type:"zone-sign",id:"sign-end",x:150,text:"失落的郵袋"}]})
  };
}

if(typeof Castle!=="undefined"&&Castle.zone("pro-02")&&ZONES.rooms["hall-1"]){
  Object.assign(ZONES.rooms,hallRunRooms());
  const zone=Castle.zone("pro-02");
  /* 存檔與密語照這個順序記：只能往後接 */
  zone.solved.push("hall-wall","hall-bird","hall-r3");
  zone.chests.push("hall-r1-chest","hall-r2-chest","hall-r3-chest","hall-r4-chest","hall-4-chest");
  for(const [key,chests,extra] of [["hall-r1",["hall-r1-chest"]],["hall-r2",["hall-r2-chest"]],["hall-r3",["hall-r3-chest"]],["hall-r4",["hall-r4-chest"],{kind:"secret"}]]){
    const d=ZONES.rooms[key];
    Castle.registerRoom("pro-02",key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests,...extra});
  }
  Castle.zone("pro-02").rooms["hall-4"].chests.push("hall-4-chest");
  /* 第 5、7、8 房往右加寬：缺口要離從隔壁走進來的落點、機關和巡邏怪遠一點 */
  for(const [key,width] of [["hall-5",1650],["hall-7",1745],["hall-8",1950]])ZONES.rooms[key].width=zone.rooms[key].width=width;
  /* v95 捷徑：第 8 房推倒信櫃後牆上伸出石台，跳回郵道長橋（旗標 hall-short 照舊寫） */
  ZONES.rooms["hall-8"].steps=[[540,700,360],[390,550,250],[300,480,140]].map(([x1,x2,top])=>({x1,x2,top,mat:"brass",when:()=>hallShortcutOpen()}));

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land,...extra});
  const rewire=(room,id,change,add=[])=>{
    const list=zone.openings[room].map(o=>o.id===id?{...o,...change}:o);
    Castle.setOpenings("pro-02",room,[...list,...add]);
  };
  const shortShut="鐵柵鎖著：要從總收發間那一邊打開。";
  rewire("hall-2","to-hall3",{to:"hall-r1",at:"to-hall2"});
  rewire("hall-3","to-hall2",{to:"hall-r1",at:"to-hall3"});
  /* 沉水迴廊的尾端掉進暗管間：單向，暗管間這頭只看得到鐵柵（沒解謎也能往左走出去） */
  rewire("hall-5",null,null,[hole("to-r2","up","hall-r2","to-hall5",1500,[1500,GROUND_Y],{arriveOnly:true})]);
  rewire("hall-7",null,null,[hole("to-r3","down","hall-r3","to-hall7",1420,[1280,GROUND_Y])]);
  rewire("hall-8",null,null,[hole("to-r3","down","hall-r3","to-hall8",1650,[1530,GROUND_Y]),
    hole("short-hall","up","hall-r1","to-hall8",390,[470,GROUND_Y],{oneWay:true,short:"trunk",setFlag:"hall-short",
      ready:hallShortcutOpen,needMsg:"信櫃還擋著，推倒它石台才伸得出來。"})]);
  Castle.setOpenings("pro-02","hall-r1",[edge("to-hall2","left","hall-2","to-hall3"),edge("to-hall3","right","hall-3","to-hall2"),
    hole("to-r2","up","hall-r2","to-r1",3220,[3400,GROUND_Y]),
    hole("to-hall8","down","hall-8","short-hall",2890,[2785,GROUND_Y],{ready:hallShortcutOpen,needMsg:shortShut})]);
  Castle.setOpenings("pro-02","hall-r2",[hole("to-r1","down","hall-r1","to-r2",140,[320,GROUND_Y]),
    hole("to-hall5","down","hall-5","to-r2",2620,[2450,GROUND_Y])]);
  Castle.setOpenings("pro-02","hall-r3",[hole("to-hall7","up","hall-7","to-r3",2760,[2620,GROUND_Y]),
    hole("to-hall8","up","hall-8","to-r3",420,[560,GROUND_Y]),edge("to-r4","left","hall-r4","to-r3")]);
  Castle.setOpenings("pro-02","hall-r4",[edge("to-r3","right","hall-r3","to-r4")]);
  /* 3、4、7 的謎題是支線：在門口直接寫清楚往哪裡走 */
  ZONES.rooms["hall-7"].things.push({type:"zone-sign",id:"sign-r3",x:1420,y:200,text:"往下：繞過水車"});
  ZONES.rooms["hall-4"].things.push({type:"run-reward",id:"hall-4-chest",x:330,flag:"hall-4"});
}
