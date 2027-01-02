"use strict";
/* v94 回信室的跑圖房與改接法（共用零件在 run-parts.js、zone-b-parts.js）。
   甲 藏書高塔（往上爬）、乙 墨河渡橋（等節奏）、丙 飛頁長廊（橫衝）、丁 塔頂簷道（往下落，密境）。
   主線 1→2→甲→（3→4 支線｜乙）→5→6→（7 支線｜丙）→8→9。舊房間的謎題、怪、守衛都不動，只接新的出入口。 */
/* v95 地板蓋開關：單向缺口和解謎房的地板口平常蓋著，走過去不會誤掉；拉了才開，離開房間又蓋回去。
   {type:"run-winch",x,hatch,label,done,after?,jam?}；after 還沒成立時拉不動 */
const replyHatch=new Set();
function runWinchPart(room,d){
  const s=room.s;replyHatch.delete(d.hatch);
  const key=on=>on?"r-shut-lever":"r-open-lever";
  const im=s.textures.exists("r-open-lever")?s.add.image(d.x,GROUND_Y+4,key(false)).setOrigin(.5,1).setDisplaySize(62,80).setDepth(5.5)
    :s.add.rectangle(d.x,GROUND_Y-36,18,72,0xc9a86a).setDepth(5.5);
  room.plate(d.x,GROUND_Y-92,d.label);
  const stuck=()=>!!d.after&&!room.opened(d.after);
  return {r:46,glowAt:[d.x,GROUND_Y-48],
    mark:()=>stuck()?"shut":replyHatch.has(d.hatch)||!d.after?"seen":"new",
    use:()=>{
      if(stuck()){room.say0(d.jam);return}
      if(replyHatch.has(d.hatch)){room.say0("地板蓋已經打開了。");return}
      replyHatch.add(d.hatch);im.setTexture?.(key(true));zoneSfx("gate-open");room.say0(d.done);
    }};
}

function replyRunRooms(){
  const run=(name,width,bg,extra)=>({name,width,bg,bgTop:true,ledge:"stone",hints:[],platforms:[],...extra});
  const candle=(id,x,y)=>({type:"candle",id,x,...(y?{y}:{})});
  const decor=(name,x,y,k)=>({type:"run-decor",id:"decor-"+name+x,name,x,...(y?{y}:{}),...(k?{k}:{})});
  const step=(x1,x2,top)=>({x1,x2,top});
  const crumble=(id,x1,x2,top)=>({type:"run-crumble",id,x1,x2,top});
  const lamp=(id,x)=>({type:"run-lamp",id,x,y:220});
  const sign=(id,x,text,y)=>({type:"zone-sign",id,x,...(y?{y}:{}),text});
  return {
    /* 畫面上緣是天花板：最高層用 y160（主角高 142，再高頭就出畫面；天花板缺口底下那座例外，用 y140 才跳得上去），從那裡起跳升得起約 86px，同高的台之間空隙要 ≤90 */
  /* 甲（燭光暖黃）：熱身（墨漬怪）→踩著會塌的書架爬過墨坑→塔頂一路書架→盡頭跳進天花板缺口（乙）。地面往右接回忘了關 */
    "reply-r1":run("藏書高塔",2600,"run-bg-library",{
      foes:["inkslime","grimoire","quill","gargoyle"],
      gaps:[{from:880,to:1640}],
      steps:[step(790,890,360),step(1120,1260,160),step(1510,1610,360),step(1700,1900,160),step(1940,2100,140)],
      goal:"目標：爬過書架，從高台跳進天花板缺口",
      intro:"地板塌了一大段。書架撐不久，踩上去就往下一個跳。",
      entry:"to-2",
      things:[
        {type:"b-mood",id:"mood",tint:0xffd59a,veil:.3,shade:0x140a02,motes:"dust",
          glows:[[1190,120,0xffc46a,3,.34],[250,520,0xffb45a,3,.3],[2350,520,0xffb45a,3,.3]]},
        {type:"run-course",id:"course",waves:[
          {zone:[200,450],mobs:[[760,"quill"]]},
          {zone:[1100,1300],mobs:[[1780,"quill",false,{top:160}],[2100,"inkslime"],[1760,"gargoyle"],[1700,"grimoire"]]},
          {zone:[1680,1860],mobs:[[1760,"inkslime",false,{top:160}],[2320,"quill"]]}]},
        crumble("c1",950,1050,250),crumble("c2",1340,1440,250),crumble("c3",1340,1440,160),crumble("c4",1520,1620,160),
        candle("a",120),candle("b",840,360),candle("c",1220,160),candle("d",1560,360),candle("e",2160),
        decor("books",330),decor("books",2260),decor("candelabra",80),
        {type:"chest",id:"reply-r1-chest",x:1850,base:160},
        {type:"run-tablet",id:"tablet",x:360,title:"抄寫畫板",lines:["畫板上畫著一扇打開忘了關的窗，紙全被風吹跑了。","寫回信也一樣：打開的東西，最後要記得關上。"]},
        sign("sign-up",2190,"↑ 缺口：墨河渡橋",90),
        {type:"run-peek",id:"peek",x:2440,chest:"reply-4-chest",text:"支線：忘了關 →"}]}),
    /* 乙（墨紫）：三段墨河，看準渡板再跳。上層是高書架與吊台（寶箱） */
    "reply-r2":run("墨河渡橋",2800,"run-bg-library",{
      foes:["quill","grimoire","gargoyle","inkslime"],
      gaps:[{from:560,to:1340},{from:1680,to:2320}],
      steps:[step(420,520,360),step(620,720,250),step(1030,1200,160),step(2420,2580,360),step(2620,2780,250),step(2420,2580,140)],
      goal:"目標：搭渡板過墨河，踩右邊的石台跳進天花板缺口",
      intro:"墨水漲成河了。等渡板靠過來再跳上去。",
      entry:"to-r1",
      things:[
        {type:"b-mood",id:"mood",tint:0xa48ae6,veil:.3,shade:0x0c0420,motes:"ink",ink:true,
          glows:[[950,560,0x9a5cff,4.6,.32],[2000,560,0x9a5cff,4,.32]]},
        {type:"run-course",id:"course",waves:[
          {zone:[200,450],mobs:[[1400,"quill"]]},
          {zone:[1300,1500],mobs:[[1900,"grimoire"],[2000,"gargoyle"],[1450,"inkslime"]]},
          {zone:[1950,2150],mobs:[[2450,"inkslime"],[2700,"gargoyle"],[2600,"quill"]]}]},
        {type:"run-mover",id:"ferryA",x1:600,x2:720,top:470,to:{x:220,top:470},period:2,pause:.8},
        {type:"run-mover",id:"ferryB",x1:980,x2:1100,top:470,to:{x:170,top:470},period:1.6,pause:1.2,phase:.5},
        {type:"run-mover",id:"ferryC",x1:1720,x2:1840,top:470,to:{x:360,top:470},period:2.4,pause:1},
        {type:"run-mover",id:"lift",x1:850,x2:950,top:250,to:{top:165},period:1.6,pause:1},
        candle("a",300),candle("b",470,360),candle("c",1130,160),candle("d",1365),candle("e",2380),
        decor("candelabra",200),decor("books",1400),decor("banner",2560,150),
        {type:"chest",id:"reply-r2-chest",x:1165,base:160},
        {type:"run-tablet",id:"tablet",x:1420,title:"墨河畫板",lines:["畫板上畫著兩扇門，一扇套在另一扇裡面。","裡面那扇先關好，外面那扇才關得起來。"]},
        sign("sign-end",2360,"缺口在右：兩扇月門 →",150)]}),
    /* 丙（冷藍紙頁）：由右往左。頭上一整排吊燈，走到底下才會掉，別停。左端裂牆後面是丁 */
    "reply-r3":run("飛頁長廊",3200,"run-bg-library",{
      foes:["quill","grimoire","gargoyle","inkslime"],
      gaps:[{from:2100,to:2260},{from:1350,to:1520},{from:780,to:940}],
      steps:[step(1740,1860,360),step(1560,1700,250)],
      goal:textTable(
        [()=>zoneWorld("pro-05").solved.includes("reply-wall"),"目標：拉總閘絞盤，從地板缺口跳回墨水庫"],
        "目標：穿過長廊，打破左端的裂牆"),
      intro:"風把紙吹得到處飛。頭上的吊燈鬆了，看到它晃就快走。",
      entry:"to-reply6",
      things:[
        {type:"b-mood",id:"mood",tint:0xb8d2ff,veil:.34,shade:0x04101e,motes:"page",
          glows:[[2600,200,0xbcd8ff,2.6,.22],[1260,200,0xbcd8ff,2.6,.22]]},
        {type:"run-course",id:"course",waves:[
          {zone:[2750,3200],mobs:[[2450,"quill"]]},
          {zone:[2300,2550],mobs:[[1900,"grimoire"],[1650,"inkslime"],[1800,"gargoyle"]]},
          {zone:[1200,1400],mobs:[[700,"inkslime"],[560,"gargoyle"],[500,"quill"]]}]},
        lamp("lamp1",2600),lamp("lamp2",2420),lamp("lamp3",1990),lamp("lamp4",1260),lamp("lamp5",640),
        {type:"run-wall",id:"wall",x:230,flag:"reply-wall",say:"牆後面就是塔頂的屋簷！"},
        candle("a",2960),candle("b",2330),candle("c",1620,250),candle("d",1000),candle("e",520),
        decor("books",2760),decor("books",1140),
        {type:"chest",id:"reply-r3-chest",x:1630,base:250},
        {type:"run-winch",id:"winch",x:530,hatch:"reply-r3",after:"reply-wall",label:"總閘絞盤",
          jam:"絞盤的鐵鍊卡在左邊的裂牆上。先把牆打破。",done:"石頭的連動鬆開了！地板缺口打開，雙層交錯那一頭也通了。"},
        sign("sign-end",760,"↓ 絞盤旁缺口：墨水庫",200)]}),
    /* 丁（月夜藍，密境）：從裂牆走到屋簷上→沿簷角一路往下→地面兩座擺錘。走到底有寶箱 */
    "reply-r4":run("塔頂簷道",2400,"run-bg-rooftops",{
      foes:["quill","grimoire","gargoyle","inkslime"],
      gaps:[{from:1180,to:1340}],
      steps:[step(2060,2400,140),step(1760,1960,250),step(1440,1640,250),step(1140,1320,360)],
      goal:"目標：沿著屋簷往下，走到盡頭",
      intro:"爬到塔頂了。簷角一階一階往下，下面有擺錘在掃。",
      entry:"to-r3",
      things:[
        {type:"b-mood",id:"mood",tint:0x9db0e8,veil:.18,shade:0x030824,motes:"star",beams:[2180,1540,160]},
        {type:"run-course",id:"course",waves:[
          {zone:[1700,2400],mobs:[[1500,"quill"]]},
          {zone:[1450,1700],mobs:[[1050,"grimoire"],[620,"gargoyle"],[880,"inkslime"]]},
          {zone:[1000,1200],mobs:[[220,"inkslime"],[300,"quill"],[520,"gargoyle"]]}]},
        {type:"run-blade",id:"blade1",x:810,arc:20,period:2.6},
        {type:"run-blade",id:"blade2",x:330,arc:20,period:2.4,phase:.5},
        candle("a",2280,140),candle("b",1900,250),candle("c",1480,250),candle("d",1020),
        decor("banner",2380),decor("banner",1680,150),
        {type:"chest",id:"reply-r4-chest",x:90},
        sign("sign-end",150,"沒寄出的回信")]})
  };
}

if(typeof Castle!=="undefined"&&Castle.zone("pro-05")&&ZONES.rooms["reply-1"]&&Castle.parts["b-mood"]){
  Object.assign(ZONES.rooms,replyRunRooms());
  const zone=Castle.zone("pro-05");
  zone.textures["run-bg-library"]="assets/hd94/bg/library.webp";
  zone.textures["run-bg-rooftops"]="assets/hd94/bg/rooftops.webp";
  /* 存檔與密語照這個順序記：只能往後接 */
  zone.solved.push("reply-wall","reply-hatch");
  zone.chests.push("reply-r1-chest","reply-r2-chest","reply-r3-chest","reply-r4-chest","reply-4-chest");
  for(const [key,extra] of [["reply-r1"],["reply-r2"],["reply-r3"],["reply-r4",{kind:"secret"}]]){
    const d=ZONES.rooms[key];
    Castle.registerRoom("pro-05",key,{name:d.name,bg:d.bg,ledge:d.ledge,width:d.width,chests:[key+"-chest"],...extra});
  }
  zone.rooms["reply-4"].chests.push("reply-4-chest");

  Castle.registerPart("run-winch",runWinchPart);
  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const hole=(id,dir,to,at,x,land,extra)=>edge(id,dir,to,at,{pass:"hole",x,land,...extra});
  const rewire=(room,id,change,add=[])=>Castle.setOpenings("pro-05",room,[...zone.openings[room].map(o=>o.id===id?{...o,...change}:o),...add]);
  const lid=(hatch,needMsg="地板蓋扣著。拉旁邊的開關才會打開。")=>({ready:()=>replyHatch.has(hatch),needMsg});
  rewire("reply-2","to-reply3",{to:"reply-r1",at:"to-2"});
  rewire("reply-3","to-reply2",{to:"reply-r1",at:"to-3"});
  /* 解謎房的兩個地板口：平常蓋著，拉開關才打開，兩邊都走得通 */
  rewire("reply-4","to-reply3",{...lid("reply-4"),need:"reply-3"});
  rewire("reply-5",null,null,[hole("to-r2","down","reply-r2","to-reply5",750,[855,GROUND_Y],lid("reply-5"))]);
  ZONES.rooms["reply-4"].things.push({type:"run-winch",id:"hatch",x:1080,hatch:"reply-4",label:"地板蓋",done:"地板蓋打開了，可以跳回忘了關。"});
  ZONES.rooms["reply-5"].things.push({type:"run-winch",id:"hatch",x:520,hatch:"reply-5",label:"地板蓋",done:"地板蓋打開了，可以跳回墨河渡橋。"});
  /* 墨水庫往上接飛頁長廊；從長廊另一個缺口跳下來的，落在房間中段 */
  rewire("reply-6",null,null,[hole("to-r3","up","reply-r3","to-reply6",835,[860,GROUND_Y],{need:"reply-ambush",needMsg:"天花板的鐵柵還鎖著。打退墨水庫裡的怪物，它才會開。"}),
    hole("from-r3","up","reply-r3","to-ink",560,[560,GROUND_Y],{w:130,arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})]);
  (ZONES.rooms["reply-6"].steps||=[]).push({x1:970,x2:1120,top:250,when:"reply-ambush"},{x1:760,x2:920,top:140,when:"reply-ambush"});
  Castle.setOpenings("pro-05","reply-r1",[edge("to-2","left","reply-2","to-reply3"),edge("to-3","right","reply-3","to-reply2"),
    hole("to-r2","up","reply-r2","to-r1",2020,[2020,140])]);
  Castle.setOpenings("pro-05","reply-r2",[hole("to-r1","down","reply-r1","to-r2",120,[290,GROUND_Y]),
    hole("to-reply5","up","reply-5","to-r2",2500,[2500,GROUND_Y])]);
  Castle.setOpenings("pro-05","reply-r3",[hole("to-reply6","down","reply-6","to-r3",3060,[2900,GROUND_Y]),
    hole("to-ink","down","reply-6","from-r3",420,[560,GROUND_Y],{w:130,oneWay:true,...lid("reply-r3","地板蓋關著。拉旁邊的總閘絞盤才會打開。")}),
    edge("to-r4","left","reply-r4","to-r3",{toX:2310,toY:140})]);
  ZONES.rooms["reply-r3"].alias={"to-reply8":"to-ink"};
  Castle.setOpenings("pro-05","reply-r4",[edge("to-r3","right","reply-r3","to-r4",{y:140,land:[2290,140],toX:90,toY:GROUND_Y})]);
  /* 3、4、7 變成支線：在門口直接寫清楚往哪裡走 */
  /* v97 回程捷徑：藏書高塔左端正下方就是上層迴廊。洞口蓋著鐵柵，扳旁邊的拉桿才打開（不小心掉下去要繞一大圈），只下不上。
     從回信室深處回主幹少走「一開一關」和「抄寫前廳」兩間 */
  Castle.setOpenings("pro-05","reply-r1",[...zone.openings["reply-r1"],hole("short-trunk","down","trunk-upper","short-tower",480,[640,GROUND_Y],{oneWay:true,need:"reply-hatch",needMsg:"鐵柵蓋著。扳旁邊的拉桿才會打開。"})]);
  RUN_FILES.hatch=[["z-plinth",ZONE_TEX["z-plinth"]],["z-lever-off",ZONE_TEX["z-lever-off"]],["z-lever-on",ZONE_TEX["z-lever-on"]]];
  Castle.setOpenings("trunk","trunk-upper",[...Castle.zone("trunk").openings["trunk-upper"],
    hole("short-tower","up","reply-r1","short-trunk",1800,[1680,GROUND_Y],{arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})]);
  ZONES.rooms["reply-r1"].things.push({type:"hatch",id:"hatch-down",x:620,flag:"reply-hatch",say:"鐵柵打開了。從洞口下去，就是上層迴廊。"});
  ZONES.rooms["trunk-upper"].things.push({type:"cut",id:"art-cut-tower",x:1800,op:"short-tower",open:()=>true});
  ZONES.rooms["reply-6"].things.push({type:"zone-sign",id:"sign-r3",x:697,y:110,text:"↑ 缺口：飛頁長廊"});
  ZONES.rooms["reply-4"].things.push({type:"run-reward",id:"reply-4-chest",x:430,flag:"reply-4"});
}
