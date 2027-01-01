"use strict";
/* v94 第 1 章三區的跑圖房：每區兩間，接在解謎房旁邊。
   疊石庭：裂谷石橋（崩落石台，往左衝）、肋骨長階（升降肋台，往上爬）
   懸門畫廊：畫廊暗道（落下吊燈，往下落）、倒影展廳（鏡中地刺，等節奏）
   石巨人之廳：巨人腳下（踏步落石）、碎石工道（擺錘吊石，往左下去）
   主線 1→2→乙→5→6→丙→8→9；3、4、7 的謎題變支線。規格：docs/v94/跑圖與新怪.md。
   舊房間的謎題、怪、守衛都不動，只接新的出入口。房間元件的做法照 zone-hall-run.js。 */
(()=>{
  if(typeof Castle==="undefined"||typeof ZONES==="undefined"||!Castle.zone("ch1-stack")||!ZONES.rooms["stack-2"])return;
  const F=GROUND_Y,BG="run-bg-bonegorge";

  /* ---------- 房間資料的小工具 ---------- */
  const run=(name,width,extra)=>({name,width,bg:BG,bgTop:true,ledge:"stone",hints:[],platforms:[],gaps:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{})});
  const step=(x1,x2,top,mat)=>({x1,x2,top,mat:mat||"stone"});
  const crumble=(id,x1,x2,top)=>({type:"run-crumble",id,x1,x2,...(top?{top}:{})});
  const spikes=(id,x1,x2,phase)=>({type:"run-spikes",id,x1,x2,phase:phase||0});
  const mover=(id,x1,x2,top,to,more)=>({type:"run-mover",id,x1,x2,top,to,...more});
  const lamp=(id,x,y)=>({type:"run-lamp",id,x,y:y||225});
  const blade=(id,x,phase,more)=>({type:"run-blade",id,x,arc:20,period:2.6,phase:phase||0,...more});
  const sign=(id,x,text,floor,y)=>({type:"c1-sign",id,x,text,...(floor?{floor}:{}),...(y?{y}:{})});
  const chest=(id,x,base)=>({type:"chest",id,x,...(base?{base}:{})});
  const snake=(x,top)=>[x,"snakehead",false,{top}];
  /* 刻圖石板：左邊是刻在石頭上的標籤，右邊是它浮出來的樣子。more：y 掛的高度、codeW／showW 窄版欄寬。
     擺的位置要避開擺錘、怪的出生點、石台、吊燈與右上角小地圖，整塊都要看得到 */
  const tablet=(id,x,title,rows,more)=>({type:"c1-tablet",id,x,title,rows,...more});
  const mood=(id,color,alpha)=>({type:"c1-mood",id,color,alpha});

  /* ================= 六間房 ================= */
  const rooms={
    /* 疊石庭乙：從大中小的出口往左，一路衝過斷橋。上路（高處石台）有寶箱 */
    "stack-r1":run("裂谷石橋",3000,{
      foes:["snakehead","boneguard","rollbug"],
      gaps:[{from:620,to:900},{from:1450,to:2250}],
      steps:[step(2320,2440,360),step(2180,2280,250),step(1540,1640,160),step(1790,1860,F),step(2720,2840,360)],
      goal:"目標：跑過斷橋，從最左邊的缺口跳下去",
      intro:"整座橋都裂了：踩上去的石板會掉。別停下來！",
      things:[
        mood("mood",0xfff0d6,.2),
        {type:"run-course",id:"course",waves:[
          {zone:[2500,3000],mobs:[snake(2150,330)]},
          {zone:[1900,2350],mobs:[snake(1650,300),[1400,"boneguard"]]},
          {zone:[1000,1450],mobs:[snake(780,300),[520,"rollbug"],[380,"boneguard"]]}]},
        crumble("b1",2080,2190),crumble("b2",1920,2030),crumble("b3",1620,1730),crumble("b4",1490,1570),
        crumble("s1",760,850),crumble("s2",640,720),
        crumble("u1",2040,2120,250),crumble("u2",1880,1970,250),crumble("u3",1720,1810,250),
        {type:"c1-collapse",id:"collapse",at:1440,reset:2500,ids:["b1","b2","b3","b4"],say:"橋在你身後一節一節塌了！"},
        candle("a",2900),candle("b",2370,360),candle("c",1320),candle("d",960),candle("e",420),
        decor("brazier",2700),decor("brazier",330),decor("sarcophagus",1080),
        chest("stack-r1-chest",1590,160),
        tablet("t1",2560,"段落",[["<p>開城了</p>","開城了","p"],["<p>快進來</p>","快進來","p"],["只按 Enter 換行","開城了 快進來","p"]]),
        tablet("t2",1150,"清單",[["<ol><li>拔栓</li>…","1. 拔栓\n2. 推門","p"],["<ul><li>鹽</li>…","● 鹽\n● 蔥","p"]],{codeW:170,showW:120}),
        sign("sign-end",200,"↓ 雙塔")]}),

    /* 疊石庭丙：起點一塊沒寫完的公告石碑擋著路（機關在 zone-ch1-teach.js），再踩著一起一落的肋骨台往上爬 */
    "stack-r2":run("肋骨長階",3260,{bg:"c1s-bg-tower",
      foes:["rubble","snakehead","boneguard","rollbug"],
      gaps:[{from:1300,to:1800},{from:2220,to:2700}],
      steps:[step(1320,1400,360),step(1600,1690,250),step(1810,2140,250),step(1960,2040,160),step(2380,2460,160),step(2500,2690,250),step(2710,3260,160)],
      goal:textTable(
        [w=>w.solved.includes("stack-title"),"目標：爬到最高的肋骨台，從頂口跳上去"],
        "目標：讓擋路的大石變回原來大小"),
      intro:"公告石碑沒寫完，後面的字全變得跟標題一樣大。看看掉在地上的石塊。",
      things:[
        mood("mood",0xff8a24,.12),
        {type:"c1-ribs",id:"ribs",ribs:[1080,1520,1980,2440,2920],flames:[[1520,330,366],[1980,210,258],[2440,120,168],[3060,70,168]],say:"整排骨火亮了，頂口就在前面！"},
        {type:"run-course",id:"course",waves:[
          {zone:[900,1048],mobs:[[1255,"rubble"]]},
          {zone:[1460,1810],mobs:[[2080,"rollbug"],snake(2420,200)]},
          {zone:[2510,2810],mobs:[snake(3080,70),[3140,"boneguard"],[3220,"rollbug"]]}]},
        mover("r1",1450,1550,360,{top:250},{period:1.6,pause:1}),
        mover("r2",1700,1790,250,{x:0,top:360},{period:1.5,pause:1,phase:.5}),
        mover("r3",2240,2350,250,{x:90},{period:1.8,pause:1}),
        crumble("k1",2100,2180,160),crumble("k2",2240,2310,160),
        candle("a",960),candle("b",1860,250),candle("c",2500,160),candle("d",2760,160),
        decor("brazier",1180),decor("candelabra",2130),
        chest("stack-r2-chest",2420,160),
        tablet("t1",1080,"標題分大小",[["<h1>城門公告</h1>","城門公告","h1"],["<h2>宵禁時間</h2>","宵禁時間","h2"],["<h3>夜班</h3>","夜班","h3"]],{codeW:170,showW:140}),
        tablet("t2",2875,"清單裡的清單",[["<li>清溝\n  <ul><li>掃把</li></ul>\n</li>","1. 清溝\n     ● 掃把","p"]],{y:208,codeW:170,showW:130}),
        sign("sign-end",2900,"↑ 倒塔",160,60)]}),

    /* 畫廊乙：從高處的包廂一路往下，頭上吊燈、牆上畫中人 */
    "frames-r1":run("畫廊暗道",2600,{skipTex:/^(f-wall-|c1-key-wall)/,bg:"f-bg-gal-front",
      foes:["portrait","boneguard","rollbug"],
      gaps:[{from:1450,to:1590}],
      steps:[step(0,360,160),step(430,520,250),step(600,700,360),step(1720,1810,360),step(1850,1940,250),step(1990,2100,160)],
      goal:"目標：走下包廂，穿過暗道到地板缺口",
      intro:"沒有人看守的暗廊。吊燈鬆了：打斷鏈子，可以砸中下面的怪。",
      things:[
        mood("mood",0x6a0a1a,.26),
        {type:"c1-gallery",id:"gallery",frames:[520,760,1040,1280,1560,1860,2200],wake:1100,say:"燈亮了：整面牆的畫框都是空的。畫裡的人呢？"},
        {type:"run-course",id:"course",waves:[
          {zone:[0,520],mobs:[[800,"portrait"]]},
          {zone:[780,1120],mobs:[[1420,"rollbug"],[1660,"portrait"]]},
          {zone:[1760,2000],mobs:[[2400,"portrait"],[2470,"boneguard"],[2540,"rollbug"]]}]},
        lamp("l1",900),lamp("l2",1360),lamp("l3",1700),lamp("l4",2180),
        candle("a",200,160),candle("b",650,360),candle("c",1230),candle("d",2480),
        decor("banner",260,0),decor("candelabra",1380),
        chest("frames-r1-chest",2045,160),
        tablet("t1",1130,"門牌就是連結",[["<a href=\"crow.html\">\n  鴉島</a>","鴉島","a"],["<a href=\"deer.html\">\n  <img src=\"deer.png\">\n</a>","按圖就走","img"],["檔名打錯","404 找不到","bad"]],{codeW:195,showW:110}),
        sign("sign-end",2260,"↓ 描述對不上")]}),

    /* 畫廊丙：鏡子地板。地刺左右成對，倒影比本人快半拍 */
    "frames-r2":run("倒影展廳",2600,{skipTex:/^f-wall-(crow|deer)$/,bg:"f-wall-moon",
      foes:["portrait","boneguard","rollbug"],
      steps:[step(660,760,360),step(830,930,250),step(1010,1130,160),step(1210,1400,160),step(1480,1600,160),step(1690,1790,250),step(1860,1960,360)],
      goal:textTable(
        [(w,room)=>room.s.hero.x>2500&&!room.done("frames-blank"),"目標：兩扇門只差門牌上一行字，選對那一扇拿鑰匙開寶箱"],
        [(w,room)=>room.s.hero.x>2650,"目標：回左邊，踩石台跳上頂口"],
        "目標：看著倒影走過地刺，踩石台跳上頂口（再往右有寶箱）"),
      intro:"地板亮得像鏡子。倒影裡的地刺，比上面的早半拍伸出來。",
      things:[
        mood("mood",0x06244f,.22),
        {type:"c1-mirror",id:"mirror",frames:[620,980,1330,1680,2040],spikes:["sp1","sp2","sp3","sp4","sp5","sp6"]},
        {type:"run-course",id:"course",waves:[
          {zone:[0,330],mobs:[[640,"portrait"]]},
          {zone:[800,1100],mobs:[[1310,"boneguard"],[1520,"portrait"]]},
          {zone:[1760,2000],mobs:[[2260,"portrait"],[2340,"rollbug"],[2440,"boneguard"]]}]},
        spikes("sp1",500,590),spikes("sp2",780,870,.5),
        spikes("sp3",1180,1260),spikes("sp4",1360,1440,.5),
        spikes("sp5",1730,1820),spikes("sp6",2010,2100,.5),
        candle("a",240),candle("b",1070,160),candle("c",1540,160),candle("d",2400),
        decor("candelabra",420),decor("candelabra",2180),
        chest("frames-r2-chest",1305,160),
        tablet("t1",270,"畫框放圖",[["<img src=\"bridge.png\"\n  alt=\"扶手石橋\">","[橋的圖]","img"],["圖壞了，或看不見","扶手石橋","p"],["花邊：alt=\"\"","（直接跳過）","p"]]),
        tablet("t2",2295,"兩種門牌",[["<a href=\"a.html\">","換過去，原頁不見","p"],["<a href=\"a.html\"\n target=\"_blank\">","開新分頁，原頁還在","p"]],{codeW:170,showW:170,y:150}),
        sign("sign-end",2440,"↑ 迴廊總圖",F,F-175),sign("sign-doors",2730,"兩扇一樣的門 →")]}),

    /* 巨人乙：石巨人就在背後走。腳一踏，石頭落下 */
    "giant-r1":run("巨人腳下",2800,{bg:"c1g-bg-hall",
      foes:["rubble","boneguard","rollbug"],
      gaps:[{from:1100,to:1250},{from:1900,to:2050}],
      steps:[step(1330,1430,360),step(1470,1570,250),step(1610,1760,160)],
      goal:"目標：從巨人腳下穿過去，跳上右邊的頂口",
      intro:"地面在震：石巨人就在背後。地上出現黑影，石頭就要掉下來了。",
      things:[
        mood("mood",0x6a3206,.2),
        {type:"c1-stomp",id:"stomp",x:1450,from:560,to:2350,period:3.4},
        {type:"run-course",id:"course",waves:[
          {zone:[0,520],mobs:[[780,"rubble"]]},
          {zone:[950,1350],mobs:[[1620,"boneguard"],[1760,"rollbug"]]},
          {zone:[2070,2350],mobs:[[2600,"boneguard"],[2680,"rollbug"]]}]},
        candle("a",330),candle("b",980),candle("c",1690,160),candle("d",2420),
        decor("brazier",260),decor("brazier",2440),
        chest("giant-r1-chest",1685,160),
        tablet("t1",760,"訪客登記表",[["<form>","把欄位包在一起","p"],["<label for=\"n\">人數","人數","p"],["<input id=\"n\">","[        ]","p"],["<button>送出","［送出］","p"]]),
        sign("sign-end",2340,"↗ 退件",F,F-180)]}),

    /* 巨人丙：由右往左。從工架跳下來，穿過一排吊石錘 */
    "giant-r2":run("碎石工道",2800,{bg:"c1g-bg-works",
      foes:["rubble","boneguard","rollbug","snakehead"],
      gaps:[{from:2230,to:2380}],
      steps:[step(2430,2800,160),step(2330,2420,250),step(2140,2220,360),step(1400,1480,360),step(1260,1360,250),step(1020,1140,160)],
      goal:"目標：跳下工架，穿過吊石錘往左走",
      intro:"停工的石料道。吊石還在晃：數好節奏再穿過去。",
      things:[
        mood("mood",0x7a5212,.18),{type:"c1-works",id:"works",frames:[2620,1760,1180,480]},
        {type:"run-course",id:"course",waves:[
          {zone:[1900,2300],mobs:[[1500,"rubble"]]},
          {zone:[1300,1700],mobs:[[1000,"rollbug"],snake(1100,300)]},
          {zone:[800,1000],mobs:[[560,"boneguard"],[440,"rollbug"],[370,"boneguard"]]}]},
        blade("p1",1750),blade("p2",980,.5),blade("p3",540),
        candle("a",2700,160),candle("b",1900),candle("c",1100,160),candle("d",200),
        decor("brazier",1360),decor("brazier",180),
        chest("giant-r2-chest",1060,160),
        tablet("t1",2110,"版面三塊",[["<header>入城指南","頁首","h2"],["<main>走正門","主要內容","p"],["<footer>工務所","頁尾","p"],["讀螢幕能直接跳到","沒設樣式就照順序排","p"]]),
        tablet("t2",190,"上面那排頁籤",[["<nav>\n  閘門｜升空\n</nav>","[閘門] [升空]","a"]],{codeW:140,showW:140}),
        sign("sign-end",150,"← 起身廳",0,298)]})
  };
  Object.assign(ZONES.rooms,rooms);

  /* ================= 接進地圖 ================= */
  const chestAt={shut:"assets/hd83/chest-shut.webp",open:"assets/hd83/chest-open.webp"};
  const ART={
    "ch1-stack":{
      "c1-rib":"assets/hd94/ch1/c1-rib.webp",
      "c1-spine":"assets/hd94/ch1/c1-spine.webp",
      "c1-stele":"assets/hd94/ch1/c1-stele.webp",
      "c1-pillar":"assets/hd94/ch1/c1-pillar.webp"
    },
    "ch1-frames":{
      "c1-curtain":"assets/hd94/ch1/c1-curtain.webp",
      "c1-valance":"assets/hd94/ch1/c1-valance.webp",
      "c1-key-wall":"assets/hd94/ch1/c1-key-wall.webp",
      "c1-pull":"assets/hd94/ch1/c1-pull.webp",
      "c1-portrait":"assets/hd94/foes/foe-portrait-idle.webp"
    },
    "ch1-giant":{
      "c1-scaffold":"assets/hd94/ch1/c1-scaffold.webp",
      "c1-lantern":"assets/hd94/props/wall-lantern.webp"
    }
  };
  const join=(id,keys,sideChests)=>{
    const zone=Castle.zone(id);
    Object.assign(zone.textures,{...(keys.some(k=>ZONES.rooms[k].bg===BG)?{[BG]:"assets/hd94/bg/bonegorge.webp"}:{}),"z-chest-shut":chestAt.shut,"z-chest-open":chestAt.open},ART[id]);
    /* 存檔與密語照這個順序記：只能往後接 */
    zone.chests.push(...keys.map(k=>k+"-chest"),...sideChests.map(([,c])=>c));
    for(const key of keys){
      const d=ZONES.rooms[key];
      Castle.registerRoom(id,key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests:[key+"-chest"]});
    }
    return zone;
  };
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  /* v95 不搭籠子：上下房一律是缺口，往上的石台放在下面那一間 */
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land,...extra});
  /* when＝解開後才伸出的旗標（沒寫＝一直都在）；一律單向，不會把人關住 */
  const ledges=(key,when,...list)=>{const d=ZONES.rooms[key];d.steps=[...(d.steps||[]),...list.map(([x1,x2,top])=>({x1,x2,top,...(when?{when}:{})}))]};
  /* 環狀捷徑：打通前兩頭都是鐵柵；走過一次寫旗標，存檔與密語照舊 */
  const ring=(id,dir,to,at,flag,extra)=>edge(id,dir,to,at,{need:flag,oneWay:true,short:"trunk",setFlag:"trunk",needMsg:"鐵柵還沒升起：走到底的那一道機關解開就會通。",...extra});
  const add=(zid,room,...list)=>Castle.setOpenings(zid,room,[...Castle.zone(zid).openings[room],...list]);
  const widen=(zid,key,width)=>{ZONES.rooms[key].width=Castle.zone(zid).rooms[key].width=width};
  const push=(key,...things)=>ZONES.rooms[key].things.push(...things);
  /* 支線寶箱：解開這一間才打得開；支線門口看得到剪影 */
  const reward=(key,x,base)=>push(key,{type:"run-reward",id:key+"-chest",x,flag:key,...(base?{base}:{})});
  const peek=(id,x,key,text,y)=>({type:"run-peek",id,x,chest:key+"-chest",text,...(y?{y}:{})});
  /* 目標欄改寫：舊房走完之後，主線改往新房走 */
  const retarget=(key,field,change)=>{
    const d=ZONES.rooms[key],old=d[field];
    d[field]=typeof old==="function"?(w,room)=>change(old(w,room)):change(old);
  };
  /* ---------- 疊石庭 ---------- */
  const DOOR_Y=F-(F-120)*.9; /* zone-stack 的 VY(120)：大中小出口台 */
  join("ch1-stack",["stack-r1","stack-r2"],[["stack-4","stack-4-chest"],["stack-7","stack-7-chest"]]);
  widen("ch1-stack","stack-5",1500);
  widen("ch1-stack","stack-6",1420);
  ZONES.rooms["stack-6"].platforms=[{x1:1040,x2:1260,top:F-250},{x1:1360,x2:1420,top:F-250}]; /* 崖頂中間開一個往肋骨長階的缺口 */
  /* 出口台很高，跳起來頂到畫面上緣：洞收窄一點，往左跳得過去 */
  Castle.setOpenings("ch1-stack","stack-2",Castle.zone("ch1-stack").openings["stack-2"].map(o=>o.id==="to-3"?{...o,w:84}:o));
  add("ch1-stack","stack-2",edge("to-r1","left","stack-r1","to-stack2",{y:DOOR_Y,need:"stack-2",needMsg:"出口還扣著：先把塔疊到頂。",toX:2910,toY:F}));
  add("ch1-stack","stack-5",hole("to-r1","up","stack-r1","to-stack5",1390,[1290,F]));
  ledges("stack-5",null,[1270,1440,380],[1330,1500,290],[1270,1440,200],[1310,1490,110]); /* 解謎房跳得低，階差 90 */
  ZONES.rooms["stack-5"].edge={right:204}; /* 上兩階靠到右邊，地面出口的鐵柵只有 270 高：上面另外砌牆 */
  /* 支線沒解開就不能從出口台倒著走回去：過不了坑，會關在裡面 */
  Castle.setOpenings("ch1-stack","stack-5",Castle.zone("ch1-stack").openings["stack-5"].map(o=>o.id==="from-4"?{...o,need:"stack-4",needMsg:"那一頭的橋還沒鋪好，過去就回不來了。先從分段那一間走過去。"}:o));
  add("ch1-stack","stack-6",hole("to-r2","down","stack-r2","to-stack6",1310,[1180,F-250],{w:100,y:F-250,shaft:true,need:"stack-6",needMsg:"坑裡還有怪物，先打退牠們。"}));
  /* 右緣入口的預設落點正好在崖頂缺口上 */
  Castle.setOpenings("ch1-stack","stack-6",Castle.zone("ch1-stack").openings["stack-6"].map(o=>o.id==="to-7"?{...o,land:[1180,F-250]}:o));
  add("ch1-stack","stack-8",hole("to-r2","down","stack-r2","to-stack8",1720,[1600,F],{w:110}));
  Castle.setOpenings("ch1-stack","stack-r1",[
    edge("to-stack2","right","stack-2","to-r1",{toX:100,toY:DOOR_Y}),
    hole("to-stack5","down","stack-5","to-r1",200,[350,F])]);
  Castle.setOpenings("ch1-stack","stack-r2",[
    hole("to-stack6","up","stack-6","to-r2",250,[250,F]), /* 頂口避開左上角的血條；落點要在三塊標籤石左邊，落在中間一揮就解開了 */
    hole("to-stack8","up","stack-8","to-r2",2900,[3010,160],{y:160})]);
  ledges("stack-r2",null,[240,380,352],[160,310,234]); /* 兩階各差 118（跳得上、頂口搆得到）；頂台不高於 234：頭不頂到血條與地圖鈕 */
  push("stack-2",sign("sign-r1",80,"← 裂谷石橋",DOOR_Y,DOOR_Y-80),peek("peek",215,"stack-4","支線 ↓：分段",300));
  push("stack-5",sign("sign-r1",1215,"↑ 裂谷石橋",F,F-285));
  push("stack-6",sign("sign-r2",1310,"↓ 肋骨長階",F-250),peek("peek",1170,"stack-7","支線（崖上 →）：架中架",340));
  push("stack-8",sign("sign-r2",1720,"↓ 肋骨長階"));
  reward("stack-4",150);
  reward("stack-7",1330,F-(F-135)*.9);
  retarget("stack-2","doneGoal",()=>"目標：跳過洞口往左走（往下是支線）");
  retarget("stack-6","goal",t=>t==="目標：往右走"?"目標：從崖上的缺口跳下去（往右是支線）":t);

  const theme=(set,x,more)=>({type:"c1-theme",id:"theme-"+set+x,set,x,...more});
  push("stack-1",theme("steles",820));push("stack-10",theme("nest",585));

  /* ---------- 懸門畫廊 ---------- */
  join("ch1-frames",["frames-r1","frames-r2"],[["frames-4","frames-4-chest"],["frames-7","frames-7-chest"]]);
  widen("ch1-frames","frames-2",1520);
  add("ch1-frames","frames-2",hole("to-r1","up","frames-r1","to-frames2",1180,[1050,F],{need:"frames-2",needMsg:"頂口扣著：先走到鹿島。"}));
  ledges("frames-2","frames-2",[1190,1320,352],[1100,1250,234]); /* 靠左讓開右上的小地圖與地圖鈕 */
  add("ch1-frames","frames-5",hole("to-r1","up","frames-r1","to-frames5",380,[300,F]));
  ledges("frames-5",null,[180,330,352],[310,450,234]); /* 頂台靠右讓開左上的血條 */
  add("ch1-frames","frames-6",edge("to-r2","right","frames-r2","to-frames6",{need:"frames-ambush",needMsg:"怪物守著這裡，先把牠們打退。",
    needRoute:(w,room)=>Ch1Route.behind(room)?"":"frames-gap"}));
  add("ch1-frames","frames-8",hole("to-r2","down","frames-r2","to-frames8",170,[300,F],{w:110}));
  Castle.setOpenings("ch1-frames","frames-r1",[
    hole("to-frames2","down","frames-2","to-r1",105,[240,160],{y:160,shaft:true,need:"frames-2",needMsg:"下面的門樓還沒掛牌，下去就回不來了。"}),
    hole("to-frames5","down","frames-5","to-r1",2260,[2420,F],{w:110}),
    ring("to-f7","right","frames-7","to-r1","frames-8",{toX:420,toY:F})]);
  /* 左邊包廂切出缺口（沒帶入口代號時站上包廂，不掉進石槽） */
  ZONES.rooms["frames-r1"].entry="to-frames2";
  ZONES.rooms["frames-r1"].steps[0]=step(180,390,160);
  add("ch1-frames","frames-7",ring("to-r1","left","frames-r1","to-f7","frames-8",{toX:2470,toY:F,land:[420,F]}));
  Castle.setOpenings("ch1-frames","frames-r2",[
    edge("to-frames6","left","frames-6","to-r2"),
    hole("to-frames8","up","frames-8","to-r2",2560,[2430,F])]);
  ledges("frames-r2",null,[2500,2600,352],[2560,2690,234]);
  /* 倒著走進還沒解的房間會關在出口那一端：那幾扇邊緣門要等解開才通 */
  const lock=(key,id,flag)=>Castle.setOpenings("ch1-frames",key,Castle.zone("ch1-frames").openings[key].map(o=>o.id===id?{...o,need:flag,needMsg:"那一頭的機關還沒解，過去就回不來了。"}:o));
  lock("frames-4","to-f3","frames-3");lock("frames-5","to-f4","frames-4");lock("frames-8","to-f7","frames-7");
  /* 讀檔、重整照入口代號落點：沒寫 land 會落在離邊緣 120 的地方，第 8 房那裡正好是缺口 */
  Castle.setOpenings("ch1-frames","frames-8",Castle.zone("ch1-frames").openings["frames-8"].map(o=>o.id==="to-f7"?{...o,land:[400,F]}:o));
  /* 第 8 房一進門就是缺口：從畫中門走過來的人站到缺口右邊 */
  Castle.setOpenings("ch1-frames","frames-7",Castle.zone("ch1-frames").openings["frames-7"].map(o=>o.id==="to-f8"?{...o,toX:400,toY:F}:o));
  push("frames-2",sign("sign-r1",1430,"↑ 畫廊暗道",F,F-270),peek("peek",1450,"frames-4","支線 →：空畫框",170));
  push("frames-6",sign("sign-r2",1080,"倒影展廳 →"),peek("peek",390,"frames-7","支線 ↑：畫中門",170));
  push("frames-1",theme("frames",1140));
  push("giant-1",theme("parts",1290));push("giant-6",theme("parts",590));
  reward("frames-4",1880);
  reward("frames-7",2100);
  retarget("frames-2","doneGoal",()=>"目標：踩鹿島旁的石台跳上頂口（往右是支線）");
  retarget("frames-6","goal",t=>t==="目標：踩石台跳上缺口"?"目標：往右走（跳上缺口是支線）":t);

  /* ---------- 石巨人之廳 ---------- */
  join("ch1-giant",["giant-r1","giant-r2"],[["giant-4","giant-4-chest"],["giant-7","giant-7-chest"]]);
  widen("ch1-giant","giant-2",1900);
  /* v95 修石工地擴成一整片工地：井在左半邊、往碎石工道的缺口在右半邊，兩個洞各自對準大地圖上的那一間 */
  widen("ch1-giant","giant-6",3010);
  Object.assign(ZONES.rooms["giant-6"],{gaps:[{from:1660,to:1840}],
    steps:[step(1500,1620,360),step(1660,1790,250),step(1840,2010,160),step(2070,2190,250),step(2480,2600,360),step(2640,2780,250)]});
  ZONES.rooms["giant-6"].things.find(t=>t.id==="crack").x=2920;
  push("giant-6",{type:"c1-works",id:"works",frames:[1440,1960,2560]},
    {type:"run-course",id:"course",waves:[
      {zone:[1230,1560],mobs:[[1960,"boneguard"],[2060,"rollbug"]]},
      {zone:[1880,2280],mobs:[[2620,"rollbug"],[2720,"boneguard"],[2540,"rollbug"]]}]},
    blade("p1",2040,0,{arc:16}),candle("w1",1570,360),candle("w2",1925,160),candle("w3",2710,250),candle("w4",2860),decor("brazier",1400),decor("brazier",2800));
  /* 裂牆往右搬了：密室回來的落點也跟著搬到牆的這一側 */
  Castle.setOpenings("ch1-giant","giant-10",Castle.zone("ch1-giant").openings["giant-10"].map(o=>o.id==="to-6"?{...o,toX:2850}:o));
  add("ch1-giant","giant-2",hole("to-r1","down","giant-r1","to-giant2",1710,[1590,F],{w:110,need:"giant-2",needMsg:"深谷還沒過去。"}));
  add("ch1-giant","giant-5",hole("to-r1","down","giant-r1","to-giant5",105,[250,F],{w:110}));
  add("ch1-giant","giant-6",hole("to-r2","down","giant-r2","to-giant6",2350,[2250,F],{w:100,need:"giant-ambush",needMsg:"怪物守著這裡，先打退牠們。"}));
  /* 第 5 房的缺口在左邊：從第 4 房過來的人站遠一點 */
  const relink=(key,id,extra)=>Castle.setOpenings("ch1-giant",key,Castle.zone("ch1-giant").openings[key].map(o=>o.id===id?{...o,...extra}:o));
  relink("giant-4","to-5",{toX:400});
  relink("giant-5","to-4",{land:[400,F]}); /* 讀檔、重整也落在缺口右邊 */
  /* 倒著走進還沒解的房間會關住：第 7 房的高台、第 4 房的暗台要等那一間解開 */
  relink("giant-8","to-7",{need:"giant-7",needMsg:"那一頭的機關還沒解，上去就回不來了。"});
  relink("giant-5","to-4",{ready:()=>zoneShortOpen("ch1-giant","giant-4","giant-3"),grate:true,needMsg:"那一頭的高台還暗著，過去就回不來了。"});
  add("ch1-giant","giant-8",edge("to-r2","right","giant-r2","to-giant8"));
  Castle.setOpenings("ch1-giant","giant-r1",[
    hole("to-giant2","up","giant-2","to-r1",330,[430,F],{need:"giant-2",needMsg:"上面還扣著：先想辦法過深谷。"}),
    hole("to-giant5","up","giant-5","to-r1",2505,[2560,F]),
    ring("to-g7","right","giant-7","to-r1","giant-8",{toX:420,toY:F,setFlag:"giant-8"})]);
  ledges("giant-r1",null,[330,480,352],[200,370,234],[2560,2700,352],[2420,2545,234]);
  add("ch1-giant","giant-7",ring("to-r1","left","giant-r1","to-g7","giant-8",{toX:2700,toY:F,setFlag:"giant-8"}));
  Castle.setOpenings("ch1-giant","giant-r2",[
    hole("to-giant6","up","giant-6","to-r2",2560,[2690,160],{y:160}),
    edge("to-giant8","left","giant-8","to-r2")]);
  push("giant-2",sign("sign-r1",1710,"↓ 巨人腳下"),peek("peek",1835,"giant-4","支線 →：動力爐",170));
  push("giant-6",sign("sign-r2",2350,"↓ 碎石工道"),peek("peek",330,"giant-7","支線（井裡）：兩個巨人",200));
  push("giant-8",sign("sign-r2",1640,"碎石工道 →"));
  reward("giant-4",1480,240);
  reward("giant-7",2130,240);
  retarget("giant-2","doneGoal",()=>"目標：到對岸的缺口跳下去（往右是支線）");
  retarget("giant-6","goal",t=>t==="目標：從前面的井口下去"?"目標：跳過井口，穿過工地，從右邊的缺口下去（井裡是支線）":t);
})();
