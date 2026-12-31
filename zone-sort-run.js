"use strict";
/* v94 分揀室的跑圖房與改接法（共用零件在 run-parts.js、zone-b-parts.js）。
   甲 齒輪大廳（往上爬）、乙 蒸汽長廊（等節奏）、丙 廢件輸送道（橫衝）、丁 鐘擺天井（往下落，密境）。
   主線 1→2→甲→（3→4 支線｜乙）→5→6→（7 支線｜丙）→8→9。舊房間的謎題、怪、守衛都不動，只接新的出入口。
   v95 拆掉電梯：房間之間只有缺口和石台。乙、丙的尾端是單向的（落下去、或從地板柵口爬上去），守衛房打贏後有一個滑回乙的地板口。 */
function sortRunRooms(){
  const run=(name,width,extra)=>({name,width,bg:"run-bg-clockhall",bgTop:true,ledge:"iron",hints:[],platforms:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y,k)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{}),...(k?{k}:{})});
  const step=(x1,x2,top)=>({x1,x2,top,mat:"iron"});
  const sign=(id,x,text,y)=>({type:"zone-sign",id,x,...(y?{y}:{}),text});
  return {
    /* 畫面上緣是天花板：最高層用 y160（主角高 142，再高頭就出畫面；天花板缺口底下那座例外，用 y140 才跳得上去），從那裡起跳升得起約 86px，同高的台之間空隙要 ≤90 */
  /* 甲（爐火橘）：熱身（發條衛兵）→大齒輪台一路升到屋頂→橫越高台→跳下去接回地面。最上層往左有天花板缺口（乙），半路有寶箱 */
    "sort-r1":run("齒輪大廳",3000,{
      foes:["clockwork","imp","skeleton","gargoyle"],
      gaps:[{from:1340,to:2050},{from:600,to:750}],
      steps:[step(2580,2700,360),step(2760,2880,250),
        step(1600,1760,160),step(1380,1500,250),step(1220,1320,360),
        step(1400,1520,160),step(1150,1320,160),step(780,1070,140),step(980,1090,360),step(1000,1100,250)],
      goal:"目標：搭大齒輪台上去，沿屋頂高台跳進天花板的缺口",
      intro:"爐口太寬，跳不過去。等中間那座大齒輪台降下來，站上去。",
      entry:"to-2",
      things:[
        {type:"b-mood",id:"mood",tint:0xffa862,veil:.24,shade:0x1a0602,motes:"ember",
          glows:[[1690,560,0xff7a2a,5,.75],[660,560,0xff7a2a,2.4,.6],[2400,520,0xff9a4a,3,.28],[200,520,0xff9a4a,3,.28]]},
        {type:"run-course",id:"course",waves:[
          {zone:[2650,3000],mobs:[[2320,"clockwork"]]},
          {zone:[1520,1800],mobs:[[1150,"imp"],[1235,"clockwork",false,{top:160}],[1000,"gargoyle"],[400,"skeleton"]]},
          {zone:[640,900],mobs:[[330,"imp"],[180,"skeleton"]]}]},
        {type:"run-mover",id:"gear",x1:1850,x2:2040,top:470,to:{top:160},period:3,pause:1.3},
        candle("a",2900),candle("b",2820,250),candle("c",1680,160),candle("d",1290,160),candle("e",520),candle("f",80),
        decor("brazier",2990),decor("big-gear",2450),decor("big-gear",1240,0,.55),decor("brazier",1310),decor("brazier",2085),decor("big-gear",420),
        {type:"chest",id:"sort-r1-chest",x:1220,base:160},
        {type:"run-tablet",id:"tablet",x:2180,title:"齒輪畫板",lines:["畫板上畫著一封蓋藍印的信：收件人搬家了。","藍印的信送去改址台換成綠印，才進得了收件口。"]},
        sign("sign-up",700,"↑ 缺口：蒸汽長廊",90),
        {type:"run-peek",id:"peek",x:230,chest:"sort-4-chest",text:"支線：← 斷帶間"}]}),
    /* 乙（蒸汽青）：三道蒸汽口各自的節奏→鍋爐坑→三道蒸汽像浪往左推。上層是高管線（寶箱）。走到底從地板缺口直落停擺的機器 */
    "sort-r2":run("蒸汽長廊",2600,{
      foes:["mimic","clockwork","imp","skeleton","gargoyle"],
      gaps:[{from:1180,to:1350}],
      steps:[step(2150,2260,360),step(1930,2040,250),step(1660,1800,250),step(1400,1540,250),step(1100,1240,250)],
      goal:"目標：等蒸汽停了再走，走到左邊盡頭跳下地板缺口",
      intro:"管線破了好幾處。蒸汽噴完會停一下，看準了走。",
      entry:"to-r1",
      things:[
        {type:"b-mood",id:"mood",tint:0x6fd8dc,veil:.26,shade:0x02151a,
          glows:[[2000,540,0x6ff0ff,3,.28],[760,540,0x6ff0ff,4.6,.34],[1265,560,0xffb070,2,.4]]},
        {type:"run-course",id:"course",waves:[
          {zone:[2150,2600],mobs:[[1720,"mimic"]]},
          {zone:[1500,1760],mobs:[[1060,"imp"],[970,"clockwork"],[820,"gargoyle"]]},
          {zone:[880,1120],mobs:[[520,"skeleton"],[440,"imp"],[370,"clockwork"]]}]},
        {type:"b-steam",id:"j1",x1:2030,x2:2100},
        {type:"b-steam",id:"j2",x1:1830,x2:1900,phase:.37},
        {type:"b-steam",id:"j3",x1:1520,x2:1590,phase:.7},
        {type:"b-steam",id:"u1",x1:1700,x2:1756,top:250,phase:.2},
        /* 一道浪：往左跑的人剛好踩在每一道停下來的那一刻 */
        {type:"b-steam",id:"w1",x1:900,x2:965},
        {type:"b-steam",id:"w2",x1:725,x2:790,phase:.71},
        {type:"b-steam",id:"w3",x1:550,x2:615,phase:.42},
        candle("a",2330),candle("b",1980,250),candle("c",1470,250),candle("d",1020),candle("e",250),
        decor("candelabra",2360),decor("candelabra",460),decor("big-gear",1650,0,.3),
        {type:"chest",id:"sort-r2-chest",x:1170,base:250},
        {type:"run-tablet",id:"tablet",x:2330,title:"管線畫板",lines:["畫板上畫著一封蓋黃印的信：缺了一角。","黃印是自己這邊的問題：檢查自己的信，補好再寄。"]},
        sign("sign-end",290,"↓ 缺口：停擺的機器（下去就上不來）")]}),
    /* 丙（廢件暗綠）：由右往左。輸送帶推著跑→腳下廢件接連崩落兩段。左端裂牆後面是丁 */
    "sort-r3":run("廢件輸送道",3200,{
      foes:["mimic","clockwork","imp","skeleton","gargoyle"],
      gaps:[{from:1900,to:2420},{from:980,to:1500}],
      steps:[step(2440,2540,360),step(1730,1840,360),step(1540,1680,250),step(340,500,360),step(540,700,250),step(340,500,140)],
      goal:"目標：衝過廢件堆，踩左邊的石台跳進天花板缺口",
      intro:"帶子還在轉，踩上去就被帶著跑。裂開的廢件板撐不住人，別停。",
      entry:"to-sort6",
      things:[
        {type:"b-mood",id:"mood",tint:0x7ea070,veil:.36,shade:0x061004,motes:"dust",
          glows:[[2160,560,0x86d05a,3.6,.34],[1240,560,0x86d05a,3.6,.34]]},
        {type:"run-course",id:"course",waves:[
          {zone:[2780,3200],mobs:[[2500,"mimic"]]},
          {zone:[2380,2620],mobs:[[1800,"clockwork"],[1640,"imp"],[1700,"gargoyle"],[1790,"mimic",false,{top:360}]]},/* 岔路矮台上那口「寶箱」也是寶箱怪 */
          {zone:[1520,1760],mobs:[[900,"skeleton"],[780,"clockwork"],[660,"imp"]]}]},
        {type:"b-belt",id:"belt-a",x1:2540,x2:2900},
        {type:"b-belt",id:"belt-b",x1:1600,x2:1840},
        {type:"b-belt",id:"belt-c",x1:620,x2:880},
        {type:"run-crumble",id:"c1",x1:2250,x2:2350},
        {type:"run-crumble",id:"c2",x1:2060,x2:2160},
        {type:"run-crumble",id:"c3",x1:1320,x2:1420},
        {type:"run-crumble",id:"c4",x1:1130,x2:1230},
        {type:"run-wall",id:"wall",x:240,flag:"sort-wall",say:"牆後面是一個往下的洞！"},
        candle("a",2860),candle("b",2490,360),candle("c",1610,250),candle("d",760),
        decor("big-gear",2980,0,.34),decor("big-gear",1520,0,.26),decor("brazier",960),
        ...[[2900,1,1],[2700,1.15,0],[1760,.8,1],[900,1,1],[760,.7,0],[330,1.2,0]].map(([x,k,flip])=>({type:"b-scrap",id:"scrap"+x,x,k,flip,kind:"gears"})),
        ...[[2880,170],[2470,130],[2150,250],[1720,150],[1200,270],[880,140],[420,200]].map(([x,len])=>({type:"b-scrap",id:"chain"+x,x,len,kind:"chain"})),
        {type:"chest",id:"sort-r3-chest",x:1625,base:250},
        sign("sign-end",640,"↑ 缺口：總分揀台",120)]}),
    /* 丁（月光藍，密境）：從洞口掉下來→三段高台一路往下→地面兩座擺錘。走到底有寶箱（旁邊的郵筒不太對勁） */
    "sort-r4":run("鐘擺天井",2400,{
      foes:["clockwork","imp","skeleton","mimic","gargoyle"],
      gaps:[{from:760,to:920}],
      steps:[step(2060,2300,140),step(1800,1940,250),step(1520,1660,360)],
      goal:"目標：一路往下，走到天井最深處",
      intro:"月光從上面照下來。大鐘擺一下一下地掃，看準了跳過去。",
      entry:"to-r3",
      things:[
        {type:"b-mood",id:"mood",tint:0x7f9cff,veil:.2,shade:0x02061e,motes:"star",beams:[2180,1360,520],giant:1500},
        {type:"run-course",id:"course",waves:[
          {zone:[1750,2400],mobs:[[1020,"clockwork"]]},
          {zone:[1360,1700],mobs:[[1000,"imp"],[640,"skeleton"],[900,"gargoyle"]]},
          {zone:[800,1120],mobs:[[260,"mimic"],[180,"imp"],[600,"clockwork"]]}]},
        {type:"run-blade",id:"blade1",x:1150,arc:20,period:2.6},
        {type:"run-blade",id:"blade2",x:480,arc:20,period:2.4,phase:.5},
        candle("a",2280,140),candle("b",1870,250),candle("c",1590,360),candle("d",960),
        decor("candelabra",2380),decor("banner",1180,150),decor("big-gear",70,0,.3),
        {type:"chest",id:"sort-r4-chest",x:130},
        sign("sign-end",150,"退不掉的舊件")]})
  };
}

if(typeof Castle!=="undefined"&&Castle.zone("pro-04")&&ZONES.rooms["sort-1"]&&Castle.parts["b-mood"]){
  Object.assign(ZONES.rooms,sortRunRooms());
  const zone=Castle.zone("pro-04");
  zone.textures["run-bg-clockhall"]="assets/hd94/bg/clockhall.webp";
  /* 存檔與密語照這個順序記：只能往後接 */
  zone.solved.push("sort-wall");
  zone.chests.push("sort-r1-chest","sort-r2-chest","sort-r3-chest","sort-r4-chest","sort-4-chest");
  for(const [key,extra] of [["sort-r1"],["sort-r2"],["sort-r3"],["sort-r4",{kind:"secret"}]]){
    const d=ZONES.rooms[key];
    Castle.registerRoom("pro-04",key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests:[key+"-chest"],...extra});
  }
  zone.rooms["sort-4"].chests.push("sort-4-chest");

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land,...extra});
  const rewire=(room,id,change,add=[])=>Castle.setOpenings("pro-04",room,[...zone.openings[room].map(o=>o.id===id?{...o,...change}:o),...add]);
  rewire("sort-2","to-3",{to:"sort-r1",at:"to-2"});
  rewire("sort-3","to-2",{to:"sort-r1",at:"to-3"});
  /* 乙掉進停擺的機器、丙爬上總分揀台：都是單向，接收的那一頭只有鐵柵，不會再掉回去 */
  rewire("sort-5",null,null,[hole("to-r2","up","sort-r2","to-sort5",240,[320,GROUND_Y],{arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})]);
  rewire("sort-6",null,null,[hole("to-r3","up","sort-r3","to-sort6",245,[300,GROUND_Y],{need:"sort-ambush",needMsg:"天花板的鐵柵還鎖著。打退廢信堆裡的小鬼，它才會開。"})]);
  rewire("sort-8",null,null,[hole("to-r3","down","sort-r3","to-sort8",160,[320,GROUND_Y],{w:130,arriveOnly:true,needMsg:"這道鐵柵只能從下面頂上來。"})]);
  /* 總管打贏後，守衛房右邊的地板蓋滑開，掉回蒸汽長廊（往前面繞回來的環）。對戰中蓋子關著。
     手機的跳、攻擊鍵在最右下角，缺口放在鍵的左邊才看得到 */
  rewire("sort-9",null,null,[hole("short-sort","down","sort-r2","short-sort",940,[820,GROUND_Y],{w:120,oneWay:true,short:"trunk",setFlag:"sort-short",
    ready:()=>S.lit.includes("pro-04")||!!Castle.world().zones["pro-04"]?.solved?.includes("sort-short"),needMsg:"這塊地板蓋扣得很緊。打贏骨頭總管，它才會滑開。"})]);
  Castle.setOpenings("pro-04","sort-r1",[edge("to-2","right","sort-2","to-3"),edge("to-3","left","sort-3","to-2"),
    hole("to-r2","up","sort-r2","to-r1",870,[1000,140])]);
  Castle.setOpenings("pro-04","sort-r2",[hole("to-r1","down","sort-r1","to-r2",2480,[2300,GROUND_Y]),
    hole("to-sort5","down","sort-5","to-r2",110,[300,GROUND_Y],{oneWay:true}),
    hole("short-sort","up","sort-9","short-sort",2200,[2200,360],{arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})]);
  Castle.setOpenings("pro-04","sort-r3",[hole("to-sort6","down","sort-6","to-r3",3060,[2920,GROUND_Y]),
    hole("to-sort8","up","sort-8","to-r3",420,[560,GROUND_Y],{oneWay:true}),
    hole("to-r4","down","sort-r4","to-r3",105,[230,GROUND_Y],{w:130})]);
  Castle.setOpenings("pro-04","sort-r4",[hole("to-r3","up","sort-r3","to-r4",2180,[2180,140])]);
  /* 廢信坑左邊的石台：小鬼打退後才從牆裡伸出來，往上接廢件輸送道 */
  const out={when:"sort-ambush",mat:"iron"};
  (ZONES.rooms["sort-6"].steps||=[]).push({x1:150,x2:310,top:360,...out},{x1:360,x2:520,top:250,...out},{x1:170,x2:330,top:140,...out});
  /* 3、4、7 變成支線：在門口直接寫清楚往哪裡走 */
  ZONES.rooms["sort-6"].things.push({type:"zone-sign",id:"sign-r3",x:440,y:120,text:"↑ 缺口：廢件輸送道"});
  ZONES.rooms["sort-4"].things.push({type:"run-reward",id:"sort-4-chest",x:985,flag:"sort-4"});
}
