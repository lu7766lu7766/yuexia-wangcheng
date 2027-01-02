/* 城門（pro-01）自己的地道口、捷徑樣子與分區註冊。房間內容在 zones-rooms*.js。 */
"use strict";
/* ===== v84 城門換房／v93 走得通的城／v95 拆掉電梯：地道口是真的缺口，上下用石台往上跳、從地板口往下掉（資料在下面的 openings）。
   這裡只剩前庭自己的東西：石階地道口，和鑰匙捷徑的樣子 ===== */
const STAIRS={w:236,h:48}; /* 石階地道畫多大：跟背景那片石板地一樣深 */
const CITY_THINGS={court:{water:{type:"well",op:"water"}}};
const zoneCityFlag=id=>!!zonePeek(ZONES.stage)?.solved?.includes(id); /* 只看不寫：別區問路時不能生出空的紀錄 */
const zoneCityShort=id=>zoneWorld(ZONES.stage).short.includes(id);
const CITY_EXTRA={court:[
  {type:"cut",id:"art-cut-tower",x:2300,op:"cut-tower",open:()=>zoneCityShort("tower"),flag:"cut-tower",label:"望塔的地板口打開了：以後從上面跳下來就回到前庭。"},
  {type:"cut",id:"art-cut-belfry",x:820,op:"cut-belfry",open:()=>zoneCityShort("belfry"),flag:"cut-belfry",label:"回聲橋的地板口打開了：以後從上面跳下來就回到前庭。"},
  /* 哪一條路通哪一把鑰匙：圖案＋去哪裡，放在洞口正上方或正下方（使用者 2027-01-01：只有鈴鐺看不懂）。從上面掉下來的洞口上不去，不掛牌。
     往上的洞口貼著畫面上緣，會被血條和目標蓋住，所以放在洞口下面最高那階石台上；row＝圖案和字排成一列 */
  {type:"sign",id:"sign-belfry",x:164,y:116,row:true,icon:"bell",text:"往上：鐘樓"},{type:"sign",id:"sign-water",x:545,y:385,icon:"drop",text:"往下：地下水道"},
  {type:"sign",id:"sign-tower",x:1262,y:116,row:true,icon:"moon",text:"往上：城樓"},
  /* 歇腳口跟引水口同一種石階地道（沒有鐵柵）：走路經過不會掉，跳起來才落進去 */
  {type:"well",id:"art-rest-well",x:1760,op:"rest",open:true},
  {type:"grate-tip",id:"art-tip"}]};
const zoneExtra=key=>castleOn()&&CITY_EXTRA[key]||[];
Object.assign(ZONE_PARTS,{
  sign(room,d){room.emblem(d.x,d.y,d.icon,true);if(d.row)room.plate(d.x+80,d.y,d.text);else room.plate(d.x,d.y-34,d.text);return {}},
  /* 通往月光泉的地板口：藍色月光和牌子，遠遠就認得出來 */
  "rest-mark"(room,d){
    const s=room.s,glow=s.add.image(d.x,GROUND_Y-70,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fb8ff).setScale(2.6,4.2).setAlpha(.5).setDepth(3.35);
    room.plate(d.x,GROUND_Y-192,castleOn()?"歇腳間・跳下去":"歇腳間");
    return {update:time=>glow.setAlpha(s.fxReduced?.45:.45+.12*Math.sin(time/520))};
  },
  /* 石階地道口（well）：開在走道後面那片石板地上，地板前緣不斷開，所以走過去不會掉。
     先按上拉開鐵柵（只要一次），之後從地面跳起來落進去；從高台走下來也掉不進去
     （開口要寫 stairs:true；缺口本身由 passage.js 管，這裡畫地道、決定這一刻踏不踏得住） */
  well(room,d){
    const s=room.s,B=d.base,open=()=>!!d.open||room.opened("well-open"),tex=()=>open()?"z-well-open":"z-well-shut";
    /* 圖沒載到就用替身（一塊暗色石板），不露出綠色的缺圖框 */
    const dress=im=>im.setTexture(s.textures.exists(tex())?tex():zoneStandIn(s,STAIRS.w,STAIRS.h)).setDisplaySize(STAIRS.w,STAIRS.h);
    const im=dress(s.add.image(d.x,B+1,"__WHITE").setOrigin(.5,1).setDepth(3.2));
    /* 人沉下去、冒上來時，走道前緣要擋在人前面：照原本那塊地板的花紋疊一條 */
    const tile=s.floorTiles.find(f=>Math.abs(f.x-d.x)<f.width/2),W=STAIRS.w+80;
    const front=tile&&s.add.tileSprite(d.x,tile.y,W,tile.height,"raw-floor").setTileScale(tile.tileScaleX,tile.tileScaleY)
      .setTilePosition((d.x-W/2-(tile.x-tile.width/2))/tile.tileScaleX,0).setDepth(10.6).setVisible(false);
    let fromFloor=false,high=false;
    const t={r:62,mark:()=>open()?"":"new",
      use:()=>{
        if(open())return;
        zoneWorld(room.zoneId).solved.push("well-open");save(true);
        dress(im);
        playCue("prop-stamp",.7);room.say0("鐵柵拉開了。跳起來，就會落進地道。");t.use=null;
      },
      update:()=>{
        const h=s.hero,b=h.body,H=room.passage?.holes.find(o=>o.op.id===d.op);
        front?.setVisible(Math.abs(h.x-d.x)<W/2&&b.bottom>B+1);
        if(!H?.lid)return;
        if(H.grate.length){for(const g of H.grate)g.destroy();H.grate=[]} /* 鐵柵畫在地道那張圖上，不再另外蓋 */
        const inside=h.x>H.x0&&h.x<H.x1;
        /* 卡頓時可能只看到「在空中」和「已經落地」兩格：從地面跳起、又落回地道口上，一樣要掉下去 */
        if(b.blocked.down&&open()&&fromFloor&&high&&inside&&Math.abs(b.bottom-B)<14){H.lid.body.enable=false;return}
        if(b.blocked.down){fromFloor=Math.abs(b.bottom-B)<14;high=false}
        else if(b.bottom<B-20)high=true;
        if(!H.shut&&!(open()&&fromFloor&&high)&&!(inside&&b.bottom>H.y+1))H.lid.body.enable=true;
      }};
    if(open())t.use=null;
    return t;
  },
  /* 蓋著鐵柵的口子：站上去、或在底下往上跳，說一次為什麼還不能走（原本籠子會講的話） */
  "grate-tip"(room){
    let last=null;
    return {update:()=>{
      const h=room.s.hero,b=h?.body;if(!b)return;
      const H=room.passage?.holes.find(o=>o.shut&&o.op.id!=="water"&&h.x>o.x0&&h.x<o.x1&&(o.up?!b.blocked.down:b.blocked.down&&Math.abs(b.bottom-o.y)<8));
      if(H&&H!==last&&H.why)showTip($("tutorialMsg"),H.why,true);
      if(H||b.blocked.down)last=H||null; /* 跳在半空、剛好飄出口子一下不重講 */
    }};
  },
  /* 鑰匙捷徑和支線掉下來的口。石台伸出、鐵柵抽開由 passage.js 做；這裡做它做不到的兩件事：
     只能從上面下來的頂口（arriveOnly）永遠算「關著」，另一頭打通後由這裡把鐵柵收掉；帶 flag 的捷徑打通後講一次、記一次 */
  cut(room,d){
    const s=room.s;let first=true;
    return {update:()=>{
      const H=room.passage?.holes.find(o=>o.op.id===d.op);if(!H||!d.open())return;
      const tell=!!d.flag&&first&&!zoneCityFlag(d.flag);first=false;
      if(H.op.arriveOnly&&!H.aside){
        /* 鐵柵往兩側抽開後留在口子旁邊：看得出開了（從上面掉得下來），這頭仍然只下不上 */
        const half=(H.x1-H.x0)/2;
        H.grate.forEach((g,i)=>{
          const x=g.getData("home")+(H.grate.length>1&&!i?-half:half);
          if(!tell)g.x=x;else s.tweens.add({targets:g,x,delay:600,duration:320,ease:"Cubic.easeIn"});
        });
        H.aside=true;
      }
      if(tell){
        /* 說出口的那一刻才記：0.6 秒內就離開的人，下次進來還聽得到 */
        room.later(600,()=>{zoneWorld(room.zoneId).solved.push(d.flag);save(true);playCue("gate-open");s.fxRing(d.x,d.ring??80,0xffe694,1.2);room.say0(d.label)});
      }
    }};
  }
});

/* v84 以通用多區契約註冊城門（pro-01）；主幹在獨立檔 trunk.js 自行註冊 */
if(typeof Castle!=="undefined"){
  Castle.registerZone("pro-01",{
    name:"城門",prefix:"城門",chapter:"pro",stageId:"pro-01",gateKey:"城門",legacyDefaultOpen:true,built:true,
    start:"bridge",fallback:"trunk-hall",bgm:"gate",
    restRooms:["court-rest"],echoes:["echo-court"],
    keys:[{id:"drop",name:"水滴",icon:"drop"},{id:"moon",name:"月亮",icon:"moon"},{id:"bell",name:"鐘",icon:"bell"}],
    chests:["court-chest","tower-chest","tower-sky","water-chest","belfry-chest","belfry-sky","engine-chest"],
    shorts:["water","tower","belfry"],
    solved:["bridge","gate","tower1","tower2","tower2-fight","tower3","water1","water2","water2-fight","water3",
      "belfry1","belfry2","belfry2-fight","belfry3","reply","engine1","engine2-chain","engine2","engine2-fight","engine3-lock","engine3",
      "well-open","cut-water","cut-tower","cut-belfry"],
    textures:ZONE_TEX,
    map:ZONES.map,links:ZONES.links,icons:ZONES.icons,names:ZONES.names,
    edgeReplace:{bridge:["back","toCourt"],court:["toBridge","tower","belfry","toEngine"],
      tower1:["back","next"],tower2:["back","next"],tower3:["back","home"],water1:["back","next"],water2:["back","next"],water3:["back","home"],
      belfry1:["back","next"],belfry2:["back","next"],belfry3:["back","home"],engine1:["back","next"],engine2:["back","next"],engine3:["back"]},
    openings:{
      /* v93 走得通的城：左右走邊緣，上下走缺口、跳台、升降籠；只有城門大門、守衛廳大門、歇腳間留門。
         toX／toY＝左右走過去站的位置（高台要寫 toY）。pass 開口的 land＝讀檔、重整時站的位置 */
      bridge:[{id:"edge-pier",dir:"left",to:"cloud-pier",at:"to-bridge",label:"雲渡口"},
        {id:"edge-court",dir:"right",to:"court",at:"toBridge",need:"bridge",needMsg:"橋還沒放下來，過不去。",label:"中央前庭",toX:100,toY:GROUND_Y}],
      court:[
        {id:"edge-bridge",dir:"left",to:"bridge",at:"toCourt",label:"吊橋外",toX:1526,toY:GROUND_Y},
        {id:"to-belfry",dir:"up",to:"belfry1",at:"to-court",pass:"hole",x:190,land:[420,GROUND_Y]}, /* 三階石台跳上鐘樓 */
        {id:"to-tower",dir:"up",to:"tower1",at:"to-court",pass:"hole",x:1325,land:[1130,GROUND_Y]}, /* 三階石台跳進城樓 */
        {id:"water",dir:"down",to:"water1",at:"to-court",pass:"hole",x:545,need:"well-open",stairs:true,needMsg:"鐵柵蓋著。站到旁邊按上拉開。",land:[430,GROUND_Y]},
        {id:"rest",dir:"down",to:"court-rest",at:"exit",pass:"hole",stairs:true,x:1760,land:[1640,GROUND_Y]}, /* 地板口掉進歇腳間 */
        {id:"gate",dir:"right",to:"engine1",at:"back",kind:"door",ready:()=>zoneCityFlag("gate")||zoneEngineDone(),needRoute:()=>zoneEngineDone()?"":"court-arch"}, /* 城門大門：鎖解開、獸印亮了按上走進去 */
        {id:"side-engine",dir:"right",to:"engine1",at:"to-court",grate:true,ready:()=>zoneEngineDone(),needMsg:"側廊的鐵柵還關著。內門機房的機關解完才會開。",toX:80,toY:GROUND_Y}, /* 機房解完，右邊的側廊也通了 */
        /* 鑰匙捷徑：只能從上面掉回前庭（水道那條改走歇腳間） */
        {id:"cut-tower",dir:"up",to:"tower3",at:"short-tower",pass:"hole",arriveOnly:true,x:2300,needMsg:"望塔的地板口：只能從上面下來。",land:[2300,GROUND_Y]},
        {id:"cut-belfry",dir:"up",to:"belfry3",at:"short-belfry",pass:"hole",arriveOnly:true,x:820,needMsg:"回聲橋的地板口：只能從上面下來。",land:[820,GROUND_Y]}
      ],
      belfry1:[{id:"to-court",dir:"down",to:"court",at:"to-belfry",pass:"hole",x:100,land:[300,GROUND_Y]},
        {id:"to-belfry2",dir:"right",to:"belfry2",at:"back",y:285,need:"belfry1",needMsg:"門還鎖著：要搭升降台，站到頂再離開。",label:"下一間",toX:80,toY:GROUND_Y}],
      belfry2:[{id:"to-belfry1",dir:"left",to:"belfry1",at:"next",label:"上一間",toX:1080,toY:285},
        {id:"to-belfry3",dir:"right",to:"belfry3",at:"back",y:212,need:"belfry2-fight",needMsg:"門還鎖著：要從左邊的升降台換到右邊，機關才接得上。",label:"下一間",toX:80,toY:GROUND_Y}],
      belfry3:[{id:"to-belfry2",dir:"left",to:"belfry2",at:"next",label:"上一間",toX:1080,toY:212},
        {id:"short-belfry",dir:"down",to:"court",at:"cut-belfry",pass:"hole",x:1320,needShort:"belfry",needMsg:"地板的鐵柵鎖著。拿到鐘的鑰匙才打得開。",land:[1160,GROUND_Y]}],
      tower1:[{id:"to-court",dir:"down",to:"court",at:"to-tower",pass:"hole",x:120,land:[290,GROUND_Y]},
        {id:"edge-next",dir:"right",to:"tower2",at:"edge-back",need:"tower1",label:"下一間",toX:80,toY:GROUND_Y}],
      tower2:[{id:"edge-back",dir:"left",to:"tower1",at:"edge-next",label:"上一間",toX:1080,toY:GROUND_Y},
        {id:"to-tower3",dir:"right",to:"tower3",at:"back",need:"tower2-fight",label:"下一間",toX:80,toY:GROUND_Y}],
      tower3:[{id:"to-tower2",dir:"left",to:"tower2",at:"next",label:"上一間",toX:1080,toY:GROUND_Y},
        {id:"short-tower",dir:"down",to:"court",at:"cut-tower",pass:"hole",x:1320,needShort:"tower",needMsg:"地板的鐵柵鎖著。拿到月亮的鑰匙才打得開。",land:[1160,GROUND_Y]}],
      water1:[{id:"to-court",dir:"up",to:"court",at:"water",pass:"hole",x:285,land:[280,GROUND_Y]},
        {id:"to-water2",dir:"right",to:"water2",at:"back",need:"water1",label:"下一間",toX:80,toY:GROUND_Y}],
      water2:[{id:"to-water1",dir:"left",to:"water1",at:"next",label:"上一間",toX:1080,toY:GROUND_Y},
        {id:"to-water3",dir:"right",to:"water3",at:"back",y:285,need:"water2-fight",needMsg:"高台的門卡著。要讓箱子浮在發亮的卡槽上。",label:"下一間",toX:80,toY:GROUND_Y}],
      water3:[{id:"to-water2",dir:"left",to:"water2",at:"next",label:"上一間",toX:1080,toY:285},
        {id:"short-water",dir:"up",to:"court-rest",at:"short-water",pass:"hole",x:1280,needShort:"water",needMsg:"上面的鐵柵鎖著。拿到水滴的鑰匙才打得開。",land:[1110,GROUND_Y]}],
      engine1:[{id:"to-court",dir:"left",to:"court",at:"gate",label:"回前庭",toX:965,toY:GROUND_Y}, /* 走出去就是從城門出來 */
        {id:"to-engine2",dir:"right",to:"engine2",at:"back",need:"engine1",label:"下一間",toX:80,toY:GROUND_Y},
        {id:"to-square",dir:"up",to:"square",at:"back",kind:"door",x:955,needMsg:"機房的機關還沒解完。",ready:()=>zoneEngineDone()}], /* v95 守衛廳就在機房樓上：解完以後這扇門才出現，不從前庭直接傳過去 */
      engine2:[{id:"to-engine1",dir:"left",to:"engine1",at:"next",label:"上一間",toX:1080,toY:GROUND_Y},
        {id:"to-engine3",dir:"right",to:"engine3",at:"back",need:"engine2-fight",label:"下一間",toX:80,toY:GROUND_Y}],
      engine3:[{id:"to-engine2",dir:"left",to:"engine2",at:"next",label:"上一間",toX:1080,toY:GROUND_Y},
        {id:"to-square",dir:"up",to:"square",at:"back",need:"engine3",kind:"door",oneWay:true}],
      "court-rest":[{id:"exit",dir:"up",to:"court",at:"rest",pass:"hole",x:285,land:[420,GROUND_Y]},
        {id:"short-water",dir:"down",to:"water3",at:"short-water",pass:"hole",x:980,land:[860,GROUND_Y],needShort:"water",needMsg:"地上的鐵柵鎖著。拿到水滴的鑰匙才打得開。"}],
      square:[{id:"exit",dir:"down",to:"engine1",at:"to-square",kind:"door"},{id:"edge-trunk",dir:"right",to:"trunk-west",at:"to-square",y:GROUND_Y-225},
        {id:"to-hall",dir:"right",to:"hall-1",at:"to-square",y:GROUND_Y,grate:true,ready:()=>S.lit.includes("pro-01"),needMsg:"城門的考驗還沒過，這條路走不通。"}]
    },
    rooms:{
      bridge:{name:"吊橋外",grid:{x:-8,y:2,w:2,h:1},bg:"z-bg-bridge",ledge:"stone",width:ZONES.rooms.bridge.width},
      court:{name:"中央前庭",grid:{x:-10,y:2,w:6,h:1},bg:"z-bg-court",ledge:"stone",width:2510,chests:["court-chest"]},
      "court-rest":{name:"歇腳間",kind:"rest",grid:{x:-6,y:3,w:1,h:1},width:1170,bg:"rest-bg-room",ledge:"stone",restId:"court-rest"},
      engine1:{name:"內門機房・升光間",node:"engine",grid:{x:-4,y:2,w:1,h:1},bg:"z-bg-engine",ledge:"brass",width:1170},
      engine2:{name:"內門機房・水光間",node:"engine",grid:{x:-3,y:2,w:1,h:1},bg:"z-bg-engine",ledge:"brass",width:1170},
      engine3:{name:"內門機房・總樞間",node:"engine",grid:{x:-2,y:2,w:1,h:1},bg:"z-bg-engine",ledge:"brass",width:1170,chests:["engine-chest"]},
      square:{name:"守衛廳",kind:"guard",grid:{x:-2,y:1,w:1,h:1},bg:"z-bg-square",ledge:"stone",width:1170,bossId:"pro-01"},
      belfry3:{name:"鐘樓・回聲橋",node:"belfry",grid:{x:-8,y:1,w:1,h:1},bg:"z-bg-belfry",ledge:"brass",width:1170},
      belfry2:{name:"鐘樓・雙升降台",node:"belfry",grid:{x:-9,y:0,w:2,h:1},bg:"z-bg-belfry",ledge:"brass",width:1170,chests:["belfry-chest","belfry-sky"],ambush:"belfry2-fight"},
      belfry1:{name:"鐘樓・鐘梯",node:"belfry",grid:{x:-10,y:1,w:1,h:1},bg:"z-bg-belfry",ledge:"brass",width:1170},
      tower1:{name:"城樓・鏡廳",node:"tower",grid:{x:-7,y:1,w:1,h:1},bg:"z-bg-tower",ledge:"stone",width:1170,chests:["tower-sky"]},
      tower2:{name:"城樓・雙鏡間",node:"tower",grid:{x:-6,y:0,w:2,h:1},bg:"z-bg-tower",ledge:"stone",width:1170,chests:["tower-chest"],ambush:"tower2-fight"},
      tower3:{name:"城樓・望塔",node:"tower",grid:{x:-5,y:1,w:1,h:1},bg:"z-bg-tower",ledge:"stone",width:1170},
      water1:{name:"地下水道・引水口",node:"water",grid:{x:-10,y:3,w:1,h:2},bg:"z-bg-water",ledge:"iron",width:1170},
      water2:{name:"地下水道・浮箱間",node:"water",grid:{x:-8,y:3,w:3,h:1},bg:"z-bg-water",ledge:"iron",width:1170,chests:["water-chest"],ambush:"water2-fight"},
      water3:{name:"地下水道・雙水池",node:"water",grid:{x:-6,y:4,w:2,h:1},bg:"z-bg-water",ledge:"iron",width:1170}
    }
  });
  /* 走出機房：側廊還沒通時回到大門前；通了以後，是從前庭右邊的側廊出來 */
  Object.defineProperties(Castle.openings("engine1").find(o=>o.id==="to-court")||{},{
    toX:{get:()=>zoneEngineDone()?undefined:965,enumerable:true,configurable:true},
    at:{get:()=>zoneEngineDone()?"side-engine":"gate",enumerable:true,configurable:true}});
  Castle.activeZoneId="pro-01";
}
