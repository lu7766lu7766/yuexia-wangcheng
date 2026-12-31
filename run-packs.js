"use strict";
/* v95 跑圖房的怪加到約兩倍（使用者 2026-12-31：「探索地圖打怪部分我覺得還是不夠」）。
   原則：3～4 隻一組、近戰配遠程、每間最後有一隻菁英守路；不加血量，怪種只用那間本來就有的（貼圖不多載）。
   寫法跟 encounters.js 一樣是「x+代號」，再加兩樣：後面 @數字＝站的石台高度或飛的高度；* ＝菁英（3 級以前是普通的）。
   前面三段（字串）依序接在那間原本的第 1、2、3 波後面；{zone,mobs}＝另外多一波。座標是房間裡的最後座標（鏡射之後）。
   加在每一波的最後面、新的一波排最後，原本那幾隻的重生編號才不會變。 */
const RUN_PACK_KINDS={sk:"skeleton",gr:"grimoire",ga:"gargoyle",im:"imp",bg:"boneguard",rb:"rollbug",mm:"merman",rv:"raven",hd:"hound",ar:"archer",
  sp:"spider",gh:"ghost",mi:"mimic",ck:"clockwork",ik:"inkslime",ql:"quill",sh:"snakehead",ru:"rubble",pt:"portrait"};
const RUN_PACKS={
  /* 城門 */
  rampart:["560sk","2400sk","2760sk 2820hd 2940sk*",{zone:[420,740],mobs:"1040sk 1180hd"}],
  catacomb:["640sk 700im","1480sk 1650mm 1820im","2450mm 2860sk*",{zone:[1500,1720],mobs:"1990mm 2080sk 2150im"}],
  rooftops:["1220ar@250 800rv@200","1480ar@250 2100ar@250","2720im 2920ar*",{zone:[1480,1750],mobs:"2140rv@150 2330ar@360 2420rv@250"}],
  clockhall:["960sk 1180hd","1560rv 2420sk 2500hd","2720sk 2930hd* 2620rv"],
  /* 信使大廳 */
  "hall-r1":["760sk 860im","2060im 2380sk","2900rv 3000mm 3290sk*",{zone:[1880,2120],mobs:"2350rv 2470sk 2680im"}],
  "hall-r2":["880rv 1230sk 1290im","1480mm 1690im","2340sk 2470mm* 2560im"],
  "hall-r3":["2290sk 2180im","1450im 1330mm","700sk 430rv 330mm*",{zone:[1290,1480],mobs:"1060im 1020rv 1000sk"}],
  "hall-r4":["1800mm 1620rv","1100sk 1060rv",{zone:[700,1000],mobs:"470mm 340rv 250sk*"}],
  /* 地圖室 */
  "map-r1":["640gh 900sp","1450gh 1560sp","2760sp 3000gh 3090sp*",{zone:[1640,1860],mobs:"2080sp 2150gh"}],
  "map-r2":["620gh 1000gh","1600gh 1740sp","2990sp 3080gh*",{zone:[1500,1800],mobs:"2200gh 2480gh"}],
  "map-r3":["1960sp 1700gh","1400sp 1340gh 700gh","60gh 100sp*",{zone:[900,1200],mobs:"420gh 580gh"}],
  "map-r4":["820gh","1360sp 1520gh","1960gh 2160sp 2240gh*"],
  /* 分揀室 */
  "sort-r1":["2420sk 2240im","1280sk 880im","90ck* 250im",{zone:[950,1250],mobs:"480ga 550sk"}],
  "sort-r2":["1850sk 1600im","1120sk 900im","600im 250sk 180ck*",{zone:[1850,2100],mobs:"1450ga 1560ck"}],
  "sort-r3":["560sk 630im","1620sk","2270ga 2620sk",{zone:[2300,2600],mobs:"2860im 2960sk 3060ck*"}],
  "sort-r4":["1000im 1140sk","1300sk","1960sk 2060ga 2300ck*"],
  /* 回信室 */
  "reply-r1":["680gr 820ik","2180gr","2200ik 2420ga 2500ql*",{zone:[780,960],mobs:"1400gr 1560ga"}],
  "reply-r2":["700gr 900ga","1620ik 2200gr","2390ql 2520gr 2740ik*"],
  "reply-r3":["2540ik 2350gr","2040ql 1580gr","400gr 300ql*",{zone:[1600,1850],mobs:"1040gr 1120ik 1280ql"}],
  "reply-r4":["1420ik 1560gr","1110ql","700ik 400gr 120ql*"],
  /* 第 1 章 */
  "stack-r1":["2300bg 2380rb","1250rb 1150bg","240rb 290bg*"],
  "stack-r2":["700rb","2040bg 2160bg","3040rb 3180bg*"],
  "frames-r1":["720bg 880rb","1320bg 1370rb","2300bg 2350rb 2530bg*",{zone:[1180,1400],mobs:"1640bg 1740rb"}],
  "frames-r2":["560bg 720rb","1420rb 1620bg","2520rb 2620bg",{zone:[2300,2550],mobs:"2900bg* 2980rb 3060pt"}],
  "giant-r1":["900bg 1000rb","1560rb 1840bg","2560rb 2740bg*",{zone:[1550,1750],mobs:"2110bg 2200rb"}],
  "giant-r2":["1640bg 1400rb","1080bg 880rb","300rb 240bg*"],
  "giant-6":["1910rb 1560bg","2560bg 2820rb 2900bg*"]
};
const runPackList=text=>text.split(" ").map(word=>{
  const [,x,kind,elite,top]=/^(\d+)([a-z]{2})(\*?)(?:@(\d+))?$/.exec(word);
  return [+x,RUN_PACK_KINDS[kind],!!elite,...(top?[{top:+top}]:[])];
});
function applyRunPacks(rooms,packs=RUN_PACKS){
  for(const [key,list] of Object.entries(packs)){
    const waves=rooms[key]?.things?.find(t=>t.type==="run-course")?.waves;if(!waves)continue;
    list.forEach((add,i)=>{
      if(typeof add==="string")waves[i].mobs=[...waves[i].mobs,...runPackList(add)];
      else waves.push({zone:add.zone,mobs:runPackList(add.mobs)});
    });
  }
}
if(typeof ZONES!=="undefined")applyRunPacks(ZONES.rooms);
