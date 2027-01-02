"use strict";
/* v83 城門解謎版：城門分成幾個房間，一個房間一個目標。這裡是共用骨架、吊橋與前庭；城樓、水道、鐘樓在 zones-rooms.js，廣場在 zones-square.js。
   ZONES.on=false 時城門照舊走 quest-rooms.js。
   進度存在 S.quest["pro-01"].world（game.js 的 validWorld 整理）；save() 會重建物件，所以每次都重新取，不可以留舊參照。 */
const ZONE_ART="assets/hd82/";
const ZONE_MAP={x:962,top:96,bottom:212}; /* 右上小地圖佔的範圍 */
const ZONE_REACH=140,ZONE_COOL=450; /* 敲得到機關的距離；同一個機關多久內不再反應 */
/* 手機安全邊：左下搖桿到 x≈220、右下技能鈕從 x≈930 起。房間資料標 safe:true 的房，
   要按上的東西和球的出口都放在 [250, 房寬-250]，鏡頭不再往右讓位（padR=0），進房落點也收進安全範圍。 */
const ZONE_SAFE=250;
const ZONE_LIFT={feet:225,max:70}; /* 盤面房：腳站得比 feet 高，鏡頭往上讓；max＝地面剛好貼到畫面下緣 */
const zoneSafeX=(def,x)=>def?.safe&&!isDesktop()?Math.max(ZONE_SAFE+10,Math.min((def.width||1170)-ZONE_SAFE-20,x)):x;
const ZONE_KEYS=[["drop","水滴"],["moon","月亮"],["bell","鐘"]];
/* 貼圖鍵一律 z- 開頭（hero- 與 w- 換角色時會被清掉） */
const ZONE_TEX={
  "z-bg-bridge":ZONE_ART+"bg-bridge.webp","z-bg-court":ZONE_ART+"bg-court.webp",
  "z-bg-tower":ZONE_ART+"bg-tower.webp","z-bg-water":ZONE_ART+"bg-water.webp","z-bg-belfry":ZONE_ART+"bg-belfry.webp",
  "z-keeper":"assets/hd72/keeper.webp","z-gate":"assets/hd72/gate.webp","z-plinth":"assets/hd72/plinth.webp",
  "z-bg-square":"assets/hd83/bg-square.webp","z-bg-engine":"assets/hd83/bg-engine.webp",
  ...Object.fromEntries(["chandelier","chandelier-down","chandelier-chain","bridge-gear","engine-gear","water-pipe","water-surface"].map(n=>["z-"+n,"assets/hd83/"+n+".webp"])),
  ...Object.fromEntries(["mirror-right","mirror-up","mirror-wall","mirror-window","boards","lightstone-off","lightstone-on","lift",
    "valve-gold","valve-blue","crate","grate","slot","plate-off","plate-on","bell-sun","bell-moon","farbell-off","farbell-on"].map(n=>["z-"+n,ZONE_ART+n+".webp"])),
  "z-weir":"assets/hd98/water/weir.webp",
  ...Object.fromEntries(["shutter"].map(n=>["z-"+n,"assets/hd84/"+n+".webp"])),
  ...Object.fromEntries(["shut","open"].map(n=>["z-well-"+n,"assets/hd98/passage/stairs-"+n+".webp"])),
  ...Object.fromEntries(["barrel","chute","lever-off","lever-on","bridge","bridge-chain","door-stone","chest-shut","chest-open",
    ...["drop","moon","bell"].flatMap(k=>["lock-"+k,"lock-"+k+"-open","key-"+k])].map(n=>["z-"+n,(n.startsWith("chest-")?"assets/hd83/":ZONE_ART)+n+".webp"]))};
const SQUARE_Z_TEX=new Set(["z-bg-square","z-chandelier","z-chandelier-down","z-chandelier-chain","z-lever-off","z-lever-on"]);

const ZONES={
  on:true,stage:"pro-01",start:"bridge",
  /* 小地圖：格子位置（欄, 列）與相連的路 */
  map:{belfry:[1.35,0],bridge:[0,1],court:[1.35,1],engine:[2.2,1],square:[3.05,1],water:[.85,2],tower:[1.85,2]},
  links:[["bridge","court"],["court","engine"],["engine","square"],["court","belfry"],["court","water"],["court","tower"]],
  icons:{water:"drop",tower:"moon",belfry:"bell"},
  /* 同一區拆成幾個房間時，房間寫 node:"tower"，小地圖只佔一格，名字寫「城樓 2/3」（照 rooms 裡的先後） */
  names:{bridge:"吊橋外",court:"中央前庭",engine:"內門機房",square:"守衛廳",water:"地下水道",tower:"城樓",belfry:"鐘樓"},
  /* 房間：width 寬度、bg 背景、gaps 地面缺口、platforms 固定平台、mobs 小怪、solve 這間房要解開的旗標、things 機關與門。
     afterMobs：解開後才出現的小怪，range 是依地形留出的平地站位範圍。
     門的 to 指向還沒有資料的房間＝「還沒開」；at＝走過去以後站在哪扇門前。 */
  rooms:{
    bridge:{name:"吊橋外",width:1620,bg:"z-bg-bridge",platforms:[],gaps:[{from:930,to:1230}],solve:"bridge",
      earlyFight:true,mobs:[[620,"skeleton"],[775,"imp"]],
      afterMobs:{mobs:[[1375,"skeleton"]],range:[1355,1445],ready:room=>room.thing("deck").down},
      goal:"目標：把吊橋放下來",doneGoal:"目標：走過吊橋，進城門",
      intro:"橋吊在半空中，過不去！想辦法讓對岸的拉桿動起來。",
      doneText:"橋放下來了！走過去就進城了。",
      keeperTalk:["橋放下來了。進去吧，城門上的三道鎖在前庭等你。"],
      hints:[ /* at＝幾秒沒有進展；暫停、對話、看地圖不算 */
        {at:40,text:"對岸那根拉桿一拉，鐵鍊就會把橋放下來。"},
        {at:80,text:"石槽上的木桶好像能飛很遠。敲敲看！",glow:"barrel"},
        {at:120,text:"看好了——敲一下木桶，它會沿著虛線飛過去！",glow:"barrel",demo:"barrel"}],
      things:[
        {type:"door",id:"back",x:90,to:null,label:"返回長廊"},
        {type:"keeper",id:"keeper",x:232},
        {type:"barrel",id:"barrel",x:842,target:"lever"},
        {type:"bridge",id:"deck",from:930,to:1230,flag:"bridge"},
        {type:"lever",id:"lever",x:1308,flag:"bridge"},
        {type:"door",id:"toCourt",x:1526,to:"court",at:"toBridge",need:"bridge",needMsg:"橋還沒放下來，過不去。",label:"城門前庭"}]},
    court:{name:"中央前庭",width:2510,bg:"z-bg-court",ledge:"stone",platforms:[{x1:1440,x2:1610,top:GROUND_Y-125}],
      /* v95 拆掉電梯：左三階石台跳上鐘樓、右三階跳進城樓（左邊這組讓開 x545 的井和 x430 的存檔燈） */
      steps:[{x1:230,x2:390,top:360},{x1:80,x2:240,top:250},{x1:140,x2:300,top:140},
        {x1:1180,x2:1340,top:360},{x1:1290,x2:1450,top:250},{x1:1230,x2:1410,top:140}],
      alias:{"cut-water":"rest",belfry:"to-belfry"}, /* 拿掉的側井和舊鐘樓門：舊存檔落到安全入口 */
      mobs:[[830,"skeleton"],[1630,"imp"]],
      mobNote:"還沒拿到鑰匙時才出現",mobWhen:idx=>idx!==0||!zoneWorld(ZONES.stage).keys.length, /* v92 石座升起後，門前的骷髏不再出現：牠站的地方就是狼衝起跑點，會一直打斷 */
      /* v92 拿到第一把鑰匙回來，大門旁升起石座；化狼鑽過門前的矮拱，門上的獸印才亮。不擋路：人照樣走得過去 */
      abilityPickup:{key:"wolf",x:815,base:GROUND_Y,ready:()=>zoneWorld(ZONES.stage).keys.length>0,
        riseText:"大門旁的石座升起來了！",hint:"石座的紋樣暗著。化成狼，從這裡鑽過門前的矮拱。"},
      abilityRoute:{id:"court-arch",key:"wolf",kind:"crawl",fromX:880,toX:1020,block:false,safeBefore:815,safeAfter:1080,
        reason:"門上的獸印還暗著。",where:"石座在大門旁，拿到第一把鑰匙就升起來。",doneText:"獸印亮了！三道鎖加上獸印，內門機房就進得去。"},
      goal:textTable(
        [(w,room)=>!room.gateOpen,(w,room)=>"目標：找三把鑰匙打開城門（"+w.keys.length+"/3）"],
        [(w,room)=>zoneEngineDone(),"目標：走進守衛廳"],
        [(w,room)=>room.routeDone("court-arch"),"目標：走進內門機房"],
        [(w,room)=>abilityUsable("wolf"),"目標：化狼鑽過矮拱，點亮獸印"],
        "目標：到大門旁的石座拿獸印"),
      intro:textTable(
        [(w,room)=>S.lit.includes(ZONES.stage),"城門通了。守衛廳的石像已經倒下，往城裡走吧。"],
        [(w,room)=>!room.gateOpen,"城門上有三道鎖。三把鑰匙分別在水道、城樓和鐘樓。"],
        [(w,room)=>zoneEngineDone(),"城門打開了！走進大門，機房裡的門通往守衛廳。"],
        "城門打開了！門上的獸印還暗著，化成狼鑽過門前的矮拱。"),
      keeperTalk:(w,room)=>S.lit.includes(ZONES.stage)?["石像認可你了。往城裡走吧。"]
        :room.gateOpen?zoneEngineDone()?["內門開了！石像守衛就在後面的守衛廳。","牠會先考你一題，答對了才肯跟你過招。"]:["城門開了，裡面還有一道內門。","不過門上的獸印要亮著才進得去。大門旁的石座收著疾行獸印，化成狼鑽過矮拱就亮了。"]
        :["看到城門上的三道鎖了嗎？水滴的鑰匙在地下水道，月亮的在城樓，鐘的在鐘樓。","拉開地上的鐵柵，往下跳就是水道。石台往上跳：左邊是鐘樓，右邊是城樓。拿到第一把就回來看看大門旁邊。"],
      things:[
        {type:"door",id:"toBridge",x:100,to:"bridge",at:"toCourt",label:"回吊橋"},
        {type:"rest-mark",id:"rest-mark",x:1760},
        {type:"door",id:"water",x:545,to:"water1",at:"back",label:"地下水道",icon:"drop"},
        {type:"gate",id:"gate",x:965,at:"back",to:"engine1",needRoute:()=>zoneEngineDone()?"":"court-arch"},
        {type:"keeper",id:"keeper",x:1150},
        {type:"door",id:"tower",x:1325,to:"tower1",at:"back",label:"城樓",icon:"moon"},
        {type:"chest",id:"court-chest",x:1525,base:GROUND_Y-125},
        {type:"door",id:"belfry",x:1760,to:"belfry1",at:"back",label:"鐘樓",icon:"bell"},
        {type:"candle",id:"east-a",x:2200},{type:"candle",id:"east-b",x:2400},
        {type:"door",id:"toEngine",x:2000,to:"engine1",at:"back",label:"內門機房",when:()=>zoneEngineDone()}]} /* 大地圖上改走右邊的側廊 */
  }
};

/* 城門的歇腳間：沿用全城共用的月光泉畫面；這裡只記「從哪裡進來、出去回哪」 */
ZONES.rooms["court-rest"]=springRoom({restBack:{zone:"court",at:"rest",room:"court-rest"}});

const ZONE_BG_LIFT=.6;
/* ===== 進出房間 ===== */
/* 目標與開場白的資料表：一列＝[什麼時候, 文字]，由上往下第一個成立的那一列；最後一項是都不成立時的文字。
   文字可以是字串，或（帶計數的）函式。tests/texts-v97.cjs 會把每一列、每一種狀態掃過。 */
function textTable(...rows){
  const last=rows.pop(),say=(text,w,room)=>typeof text==="function"?text(w,room):text;
  const pick=(w,room)=>{for(const [when,text] of rows)if(when(w,room))return say(text,w,room);return say(last,w,room)};
  pick.rows=[...rows,[null,last]];
  return pick;
}
/* 目標字襯底：深藍底往兩端淡出，上下各一條細金線 */
const goalBandTex=s=>{
  const key="goal-band";if(s.textures.exists(key))return key;
  const t=s.textures.createCanvas(key,512,40),c=t.getContext(),fade=(rgb,a)=>{const g=c.createLinearGradient(0,0,512,0);
    g.addColorStop(0,`rgba(${rgb},0)`);g.addColorStop(.2,`rgba(${rgb},${a})`);g.addColorStop(.8,`rgba(${rgb},${a})`);g.addColorStop(1,`rgba(${rgb},0)`);return g};
  c.fillStyle=fade("7,11,30",.74);c.fillRect(0,0,512,40);c.fillStyle=fade("216,180,92",.8);c.fillRect(0,0,512,1.5);c.fillRect(0,38.5,512,1.5);
  t.refresh();return key};
/* 樣式用：in-zone＝有小地圖的房間；in-puzzle＝盤面房（提示幾秒後收成只剩目標，目標併在提示框裡） */
const zoneBody=(on,puzzle)=>{document.body.classList.toggle("in-zone",on);document.body.classList.toggle("in-puzzle",!!(on&&puzzle));
  document.body.classList.remove("hero-high","stick-yield");if(!(on&&puzzle))delete $("tutorialMsg")?.dataset.goal};
/* v84 單一來源：已註冊區一律讀寫 S.castle.zones[區]，q.world 僅為相容舊程式的同一物件參照 */
function zoneWorld(zoneId){
  const zid=zoneId||(typeof battleScene!=="undefined"&&battleScene?.quest?.zoneId)||ZONES.stage;
  const z=typeof Castle!=="undefined"?Castle.zone(zid):null;
  const sid=z?.stageId||zid;
  const q=questState(sid);
  if(typeof Castle!=="undefined"&&z){
    const zs=Castle.zoneSave(z.id);
    if(q.world!==zs)q.world=zs;
    return zs;
  }
  return q.world||(q.world=validWorld({},zid));
}
/* 內門機房過了沒：三房解完；舊存檔（已點亮、答對待戰）本來就在城門裡面，不必重走 */
const ZONE_AMBUSH_SAY="機關驚動了守在這裡的怪物！打退牠們，門才會開。";
/* 只讀不建：問別區打通沒時不可生出空的分區紀錄，否則剛開局就被當成有沒存檔的進度 */
const zonePeek=id=>(typeof Castle!=="undefined"?Castle.world().zones[id]:null)||S.quest?.[id]?.world||null;
const zoneShortOpen=(id,...flags)=>{const w=zonePeek(id);return !!w&&(!!w.short?.includes("trunk")||flags.some(f=>!!w.solved?.includes(f)))};
const zoneEngineDone=()=>!!zonePeek(ZONES.stage)?.solved?.includes("engine3")||!!S.quest?.[ZONES.stage]?.pass||S.lit.includes(ZONES.stage);
const Zones={
  active:id=>ZONES.on&&id===ZONES.stage,
  data(key,at,keep={}){
    const zid=typeof Castle!=="undefined"?(Castle.zoneOf(key)||ZONES.stage):ZONES.stage;
    const stageId=typeof Castle!=="undefined"?(Castle.zone(zid)?.stageId||zid):ZONES.stage;
    const room=ZONES.rooms[key],things=[...room.things,...zoneExtra(key)];
    const thing=id=>things.find(t=>t.id===id),opening=id=>id&&typeof Castle!=="undefined"?Castle.openings(key).find(o=>o.id===id):null;
    /* 房間可宣告 entry（預設入口代號）：沒帶代號、或代號已經對不到東西時用它，舊的壞存檔（空字串）也救得回來 */
    if(at&&room.alias?.[at]&&(!thing(at)&&!opening(at)||typeof Castle!=="undefined"&&Castle.isEdgeReplacedDoor(key,at)))at=room.alias[at]; /* v93 拿掉的門、樓梯代號：舊存檔落到新的安全入口（換掉的舊門站的位置不安全時，也照別名走） */
    if(room.entry&&!thing(at)&&!opening(at))at=room.entry;
    if(!keep.opening&&room.trapEntry?.includes(at)&&!zonePeek(zid)?.solved?.includes(room.solve))at=room.entry; /* 還沒解開就從那一頭讀檔會被關住：改從正常的入口進來 */
    const named=thing(at);
    /* 大地圖的入口是開口代號（走邊緣、樓梯進來的），讀檔要落在同一個位置 */
    const op=named?null:opening(at);
    const door=named||(op?null:room.things.find(t=>t.type==="door"));
    const w=room.width||1170;
    const opX=op?(Number.isFinite(op.x)?op.x:op.dir==="left"?120:op.dir==="right"?w-120:w/2):undefined;
    /* 沒門的空房（如主幹過道）：預設站左入口或房間中央 */
    const baseX=door?door.x:op?.land?op.land[0]:opX??(keep.startX??(room.width?(isDesktop()?120:260):585)); /* 手機第一眼不能被搖桿蓋住 */
    const baseY=door?(door.base??GROUND_Y):op?(op.land?op.land[1]:op.y??GROUND_Y):(keep.startY??GROUND_Y);
    /* 手機左下是搖桿：進門後往房內站一點，看得出從哪扇門進來，人也不會被蓋住 */
    const x=zoneSafeX(room,door&&!isDesktop()?baseX+(baseX<585?100:-100):baseX);
    return {...sceneData("quest",stageId),zone:key,at:door?door.id:(at||""),startX:x,startY:baseY,...keep};
  },
  /* 從長廊進來：回到上次離開的房間（CASTLE.on 時經 resolveTarget，失效／未開放退回主幹） */
  start(){
    /* 上次就停在城門裡：回到那一間（失效就退回主幹）。人在別區時不能照搬，不然從地圖開城門會原地打轉 */
    if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&S.castle?.room&&S.castle.zone===ZONES.stage){
      const t=Castle.resolveTarget(S.castle.zone,S.castle.room,S.castle.entry);
      this.enter(t.room,t.entry);return;
    }
    const w=zoneWorld(ZONES.stage),known=Object.hasOwn(ZONES.rooms,w.here),pass=questState(ZONES.stage).pass; /* 人可能在主幹：要拿城門自己的進度 */
    /* 舊存檔本來就進過城門（已點亮或答對待戰）：吊橋算放下了，不會被擋在橋邊 */
    if(!known&&(pass||S.lit.includes(ZONES.stage))&&!w.solved.includes("bridge"))w.solved.push("bridge");
    if(!known&&pass){this.enter("square","back");return} /* 舊存檔答對待戰的：直接站在廣場 */
    this.enter(known?w.here:ZONES.start,known?w.safe:"");
  },
  enter(key,at,keep){
    if(key==="rest"&&!castleOn()){enterRest(undefined,keep?.back);return}
    if(ZONES.rooms[key]?.restBack&&!isSpringRoom(key)){enterRest(undefined,ZONES.rooms[key].restBack);return} /* 別區的歇腳間：同一個月光泉畫面 */
    const zid=typeof Castle!=="undefined"?(Castle.zoneOf(key)||ZONES.stage):ZONES.stage;
    if(typeof Castle!=="undefined"){
      const gate=Castle.gateStatus(zid);
      if(!gate.open){showTip?.($("tutorialMsg"),gate.reason,true);return false}
      Castle.markEntered(zid);
    }
    const stageId=typeof Castle!=="undefined"?(Castle.zone(zid)?.stageId||zid):ZONES.stage;
    if(typeof CastleRun!=="undefined")CastleRun.loadGen++;
    activeQuestId=stageId;QuestUi.close();resetBattleInput();
    phaserGame.scene.start("Explore",this.data(key,at,keep));return true;
  },
  /* v84 同場景內換房（已移除 restart 原型路徑）：未載完貼圖時停在暗場等載入，逾時退回備援背景 */
  /* opening＝出發房的那一個開口（給不完整的就照 Passage.resolve 找出實際那個，找不到不放行）。
     {reset:true,toX,toY}＝同房重置，不是穿越開口：不給換房無敵、不滑入、不捲動。arrived(新房)＝新房蓋好才叫（可能是載完圖以後） */
  edgeGo(fromRoom,toKey,dir,opening={}){
    if(!fromRoom||fromRoom.busy||!ZONES.rooms[toKey])return false;
    const reset=opening.reset===true&&toKey===fromRoom.key;
    if(!reset){
      try{opening=Passage.resolve(fromRoom.key,toKey,opening)}
      catch(e){console.error(e.message);fromRoom.say0?.("這條路的資料不完整，走不通。");return false}
    }
    const boat=Passage.isBoat(opening),trip=boat?fromRoom.passage?.sailing:null;
    if(boat&&(trip?.mode!=="load"||trip.boat.op.id!==opening.id))return false;
    const s=fromRoom.s,startPerf=performance.now();
    const fromZone=fromRoom.zoneId||Castle.zoneOf(fromRoom.key)||ZONES.stage;
    const toZone=Castle.zoneOf(toKey)||fromZone;
    const allowed=()=>{const gate=Castle.gateStatus(toZone);return !gate.open?gate.reason:reset?"":Passage.why(fromRoom,opening)};
    {const why=allowed();if(why){fromRoom.say0?.(why);return false}}
    if(!reset&&ZONES.rooms[toKey].restBack&&!isSpringRoom(toKey)){enterRest(undefined,ZONES.rooms[toKey].restBack);return true}
    /* 確定要換過去了才寫存檔：進過這一關、單向捷徑打通。載圖途中取消的話一個字都不能動 */
    const commit=()=>{
      Castle.commitCarry(carry);
      if(reset)return;
      Castle.markEntered(toZone);
      const zs=zoneWorld(fromZone),add=(list,v)=>{if(v&&!list.includes(v)){list.push(v);save(true)}};
      if(opening.oneWay)add(zs.short,opening.short);
      add(zs.solved,opening.setFlag); /* 舊的解題旗標（旅誌密語靠它記捷徑） */
    };
    const carry=Castle.snapshotCarry(s,fromRoom.key,toKey,dir,opening);
    /* 守衛房進出沿用既有 Explore 重啟流程，並帶走變身型態、冷卻與剩餘無敵 */
    if(fromRoom._isArena||!(fromRoom instanceof ZoneRoom)||ZONES.rooms[toKey].arena){
      fromRoom.busy=true;fromRoom.phase="scene";
      const next=this.data(toKey,opening.at||"",{hp:carry.hp,mana:carry.mana,startX:opening.toX,startY:opening.toY,carry,opening});
      if(opening.toX===undefined&&!next.at)next.startX=dir==="right"?84:(ZONES.rooms[toKey].width||1170)-84;
      const stageId=Castle.zone(toZone)?.stageId||toZone;
      commit();
      activeQuestId=stageId;QuestUi.close();resetBattleInput();
      phaserGame.scene.start("Explore",next);
      return true;
    }
    fromRoom.busy=true;fromRoom.phase="scene";
    const needTex=Castle.roomTextures(toKey).filter(([k])=>!s.textures.exists(k));
    let waited=false;
    const finish=()=>{
      if(s.quest!==fromRoom||fromRoom._disposed)return false;
      /* 交還操作的時間從這裡起算的基準：素材本來就在＝確認越界；要等圖＝圖到齊（等圖另外記） */
      const since=waited?performance.now():startPerf;
      commit();
      const slides=!reset&&!!dir&&opening.kind!=="door"&&!opening.teleport&&(Passage.isPass(opening)||dir==="left"||dir==="right");
      /* 拆舊房之前先拍下來；上下換房順便量舊房那個口在照片上的位置，新房捲進來時對齊它 */
      const shot=slides&&Passage.snapshot(fromRoom,!boat&&Passage.isPass(opening)&&opening.at?opening:null);
      const sameBg=fromRoom.data.bg===ZONES.rooms[toKey].bg&&s.textures.exists(fromRoom.data.bg);
      const keepBgImg=sameBg?fromRoom._bgImg:null;
      const drops=(s.drops||[]).splice(0); /* 舊房還沒撿的掉落物：到新房直接收進來 */
      /* 舊房的背景可能正好是下一間的牆面（倒影展廳往上到分島），那就不能丟 */
      fromRoom.dispose({keepBgTex:sameBg||Castle.roomTextures(toKey).some(([k])=>k===fromRoom.data.bg),keepBgImg:!!keepBgImg,clearKids:true});
      if(fromZone===ZONES.stage&&toZone!==fromZone)this.release(s,Castle.roomTextures(toKey).map(([k])=>k)); /* 走出城門：城門的圖丟掉 */
      for(const m of s.mobs.getChildren().slice()){
        m.getData("shadow")?.destroy();m.getData("hpBg")?.destroy();m.getData("hpFill")?.destroy();m.getData("warnTxt")?.destroy();
        if(m.elite)s.dropEliteLook?.(m);m.destroy();
      }
      s.mobs.clear(false,false);
      s.heartsGroup.clear(true,true);
      for(const l of s.letters.getChildren().slice())s.destroyLetter(l);
      s.clearFoeShots?.();
      s.letters.clear(false,false);
      s.clearAttacks?.();
      if(typeof Castle!=="undefined"&&Castle.pruneTextures)Castle.pruneTextures(s,toKey,fromZone);
      const nextDef=ZONES.rooms[toKey],gaps=nextDef.gaps||[];
      s.worldL=0;s.worldW=nextDef.width||1170;
      s.padL=nextDef.padL&&!isDesktop()?nextDef.padL:0;
      s.padR=nextDef.padR??(!nextDef.arena&&!nextDef.safe&&!isDesktop()?250:0);
      const rise=s.rise=nextDef.rise||0; /* 探索場地往上長的高度（zone-field.js） */
      s.physics.world.setBounds(0,-rise,s.worldW,540+rise);
      s.cameras.main.setBounds(-s.padL,-rise,s.worldW+s.padL+s.padR,540+rise);FieldRoom.view(s);
      if(s.groundCollider){s.physics.world.removeCollider(s.groundCollider);s.groundCollider=null}
      if(s.mobGroundCollider){s.physics.world.removeCollider(s.mobGroundCollider);s.mobGroundCollider=null}
      if(s.heartGroundCollider){s.physics.world.removeCollider(s.heartGroundCollider);s.heartGroundCollider=null}
      for(const c of s.platformColliders||[])s.physics.world.removeCollider(c);
      s.platformColliders=[];
      for(const g of s.grounds||[])g.destroy();
      for(const z of s.arenaPlatforms||[])z.destroy();
      const spans=Passage.spans(toKey,gaps,s.worldW);
      s.grounds=spans.map(([x1,x2])=>{
        const g=s.add.zone((x1+x2)/2,GROUND_Y+35,x2-x1,70);
        s.physics.add.existing(g,true);g.body.setSize(x2-x1,70);g.body.reset((x1+x2)/2,GROUND_Y+35);return g});
      s.ground=s.grounds[0];
      s.buildFloor(Passage.floorArt(toKey,gaps,s.worldW));
      s.ledges=(nextDef.platforms||[]).map(p=>({...p}));
      s.arenaPlatforms=s.ledges.map(p=>{
        const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
        const z=s.add.zone(cx,p.top+11,w,22);s.physics.add.existing(z,true);return z});
      s.groundCollider=s.physics.add.collider(s.hero,s.grounds,null,
        ()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=GROUND_Y+14,s);
      for(const zone of s.arenaPlatforms){
        const top=zone.body.top;
        s.platformColliders.push(s.physics.add.collider(s.hero,zone,null,()=>s.platformFromAbove(top),s));
      }
      s.mobGroundCollider=s.physics.add.collider(s.mobs,s.grounds);
      s.heartGroundCollider=s.physics.add.collider(s.heartsGroup,s.grounds);
      s.cfg={...s.cfg,questId:Castle.zone(toZone)?.stageId||toZone,zone:toKey,at:opening.at||""};
      activeQuestId=s.cfg.questId;
      const nextRoom=new ZoneRoom(s,{inScene:true,carry,edge:true,opening,bgImg:keepBgImg});
      s.quest=nextRoom;
      s.cameras.main.scrollX=Phaser.Math.Clamp(s.hero.x-585,-s.padL,Math.max(-s.padL,s.worldW+s.padR-1170));
      Castle.prefetchNeighbors(s,toKey,true);
      if(typeof Music!=="undefined")Music.refresh?.();
      for(const d of drops)s.takeDrop(d);
      const stat=CastleRun.stats&&{mode:fromZone===toZone?(sameBg?"same-bg":"diff-bg"):"cross-zone",ms:performance.now()-since,wait:since-startPerf,from:fromRoom.key,to:toKey,at:performance.now()};
      stat&&CastleRun.stats.push(stat);
      const back=!shot||shot.mouth===null?null:Passage.openings(toKey).find(o=>o.id===opening.at);
      if(shot)Passage.slide(nextRoom,dir,back&&{x:back.x,screen:shot.mouth,cageY:shot.cageY},since);
      else{Passage.dock(nextRoom);Passage.landed(nextRoom);if(stat)stat.ready=stat.done=performance.now()-since}
      opening.arrived?.(nextRoom);
      return true;
    };
    if(needTex.length){
      /* 等圖時留在舊畫面。失敗時渡船復位，其餘通路照常換房並用備援底色。 */
      const release=Passage.wait(s);
      const leave=()=>{s.events.off("resume",arrive);release()};
      s.events.once("shutdown",leave);
      if(trip)trip.cancelLoad=()=>{s.events.off("shutdown",leave);leave()};
      let loaded=true;
      const arrive=()=>{
        if(trip&&fromRoom.passage.sailing!==trip)return;
        if(battleScene===s&&s.quest===fromRoom&&!fromRoom._disposed&&s.sys?.isPaused?.()){s.events.once("resume",arrive);return} /* 載圖時按了暫停：等恢復才換房，不然會卡在鎖住的舊房間 */
        s.events?.off?.("shutdown",leave);
        release();
        if(trip)trip.cancelLoad=null;
        if(battleScene!==s||!s.sys?.isActive?.()||s.quest!==fromRoom||fromRoom._disposed)return;
        const why=allowed()||(boat&&!loaded?"碼頭的畫面沒載好，等一下再搭船。":"");
        if(why||s.dead){ /* 等的時候老師關了區、或倒下了：取消換房，籠子地板人鏡頭整套復位 */
          Passage.restore(fromRoom,!!why);Castle.reviveTextures?.(s,fromRoom);
          if(why)fromRoom.say0?.(why);
          return;
        }
        waited=true;
        finish();
      };
      if(s.imp){const m=s.imp;for(const k of ["shadow","hpBg","hpFill","warnTxt"])m.getData(k)?.destroy();m.destroy()} /* 金色信鬼換房本來就會跑掉：先收掉，牠的圖才讓得出位置 */
      Castle.pruneBeforeLoad?.(s,fromRoom.key,toKey);
      Castle.ensureRoomTextures(s,toKey).then(ok=>{loaded=ok;arrive()});
      return true;
    }
    return finish();
  },
  textures(key){
    const room=ZONES.rooms[key];if(!room)return [];
    const zid=typeof Castle!=="undefined"?Castle.zoneOf(key):null;
    const guard=room.nameless&&typeof NamelessBoss!=="undefined"?NamelessBoss.textures():
      room.arena?Object.entries(questTexMap((room.questData||squareData)())):[]; /* 守衛房另外要守衛、浮台那些圖 */
    if(zid&&zid!==ZONES.stage&&typeof Castle!=="undefined")return [...Castle.roomTextures(key),...guard];
    const {bg,ledge,arena}=room,list=[...Object.entries(ZONE_TEX).filter(([k])=>arena?(SQUARE_Z_TEX.has(k)||k===bg):(!k.startsWith("z-bg-")||k===bg)),...(typeof CastleMap!=="undefined"?CastleMap.roomArt(key):[]),...(typeof Passage!=="undefined"?Passage.roomArt(key):[]),...(typeof runArtFiles==="function"?runArtFiles(key):[]),...springArt(key)];
    if(arena)return [...list,...guard];
    return ledge?[...list,["quest-ledge-"+ledge,"assets/hd82/ledge-"+ledge+".webp"]]:list
  },
  /* 離開分區：載入的和房裡畫出來的（z-cv-*）一起丟；其他自註冊分區的貼圖也一併釋放。keep＝下一間馬上要用的 */
  release(scene,keep=[]){
    const extra=new Set(),stay=new Set(keep);
    const needFoes=castleOn()&&scene.cfg?.mode!=="quest"&&typeof sceneFoes==="function"?new Set(sceneFoes(scene.cfg).map(f=>"foe-"+f+"-s")):null;
    if(typeof Castle!=="undefined")for(const z of Object.values(Castle.zones))for(const k of Object.keys(z.textures||{}))if(!k.startsWith("z-"))extra.add(k);
    /* z-cm-fogblob 是現場畫的小霧團，每個有霧口的房間都在用（含還活著的這一間）：留著不丟 */
    for(const k of scene.textures.getTextureKeys()){
      if(k==="z-cm-fogblob"||stay.has(k))continue;
      if(/^(z-|quest-ledge-|f-(bgmix|card|pic|frame|beyond)-|h-elbow-|m-cv-|r-cv-|c1g-empty-|c1-carry-|p93-|stone-(pit|slab)-)/.test(k)||extra.has(k))scene.dropTexture(k);
      else if(needFoes&&/^foe-/.test(k)&&!needFoes.has(k))(scene.dropFoeTexture?scene.dropFoeTexture(k):scene.dropTexture(k));
    }
  },
  /* 開場時只留這一間要用的那一區的圖（大地圖上城門和主幹、渡口互相走得到） */
  releaseOthers(scene,key){
    if(key&&typeof Castle!=="undefined"&&Castle.pruneTextures){Castle.pruneTextures(scene,key,null);return}
    const zid=key&&typeof Castle!=="undefined"?Castle.zoneOf(key):null;
    if(!key||zid&&zid!==ZONES.stage){this.release(scene,key?this.textures(key).map(([k])=>k):[]);return}
    if(zid)for(const z of Object.keys(Castle.zones))if(z!==zid)Castle.releaseZoneTextures(scene,z,zid);
  }
};

/* ===== v92 能力：石座與能力障礙（規格在 docs/共識_v92_能力道具.md）=====
   能力持有與發放由存檔端提供 abilityOwned／abilityAvailable／grantAbility；沒載到時退回舊的遺物判定。
   房間資料：abilityPickup {key,x,base,ready(room),hint,first}（first＝要先有的能力，沒有就由同一座石座先給）、
             abilityRoute {id,key,kind,fromX,toX,top,block,exitId,safeBefore,safeAfter,…}、門或開口寫 needRoute（字串或函式）。
   完成紀錄只存在這次進房（跟著房間物件丟掉），完成只由下面的實際移動判定呼叫。 */
const ABILITY_INFO={
  wolf:{name:"疾行獸印",form:"狼",action:"wolf",button:"狼",item:"item-wolf"},
  mist:{name:"透明薄紗",form:"霧",action:"mist",button:"霧",item:"item-mist"},
  bat:{name:"天空羽翼",form:"蝙蝠",action:"bat",button:"蝠",item:"item-bat",size:88},
  airJump:{name:"月影之靴",form:"人",action:"jump",button:"跳躍",item:"item-boots"}
};
const ABILITY_ART="assets/hd92/ability/"; /* 六區共用、合計約 330KB：載過就常駐（ab92-*），不隨換區釋放 */
/* 石座上的道具圖。羽翼又扁又暗：放大一些，再疊一層加亮，遠遠也看得出是翅膀 */
function abilityItemArt(s,key,base){
  const {item,size=48}=ABILITY_INFO[key],k="ab92-"+item,im=s.add.image(0,0,k),box=s.add.container(0,0,[im]);
  im.setScale(base/48*size/Math.max(im.width,im.height));
  if(size>48)box.add([.95,.6].map(a=>s.add.image(0,0,k).setScale(im.scaleX).setBlendMode(Phaser.BlendModes.ADD).setTint(0xc8b8ff).setAlpha(a)));
  return box;
}
const ABILITY_REFILL={mana:60,reach:70}; /* 清完伏擊後，走到能力牆兩側的回魔光就補到這麼多 */
const abilityHeld=key=>typeof abilityOwned==="function"?!!abilityOwned(key):key==="airJump"?typeof airJumpUnlocked==="function"&&airJumpUnlocked():typeof relicUnlocked==="function"&&relicUnlocked(key);
const abilityUsable=key=>typeof abilityAvailable==="function"?!!abilityAvailable(key):abilityHeld(key);
function abilityGive(key,source){
  if(typeof grantAbility==="function")return !!grantAbility(key,source);
  if(key==="airJump"||typeof S==="undefined")return true; /* 存檔端沒載到時的保底：變身照舊記在遺物上 */
  (S.relics||(S.relics={wolf:false,mist:false,bat:false}))[key]=true;save(true);return true;
}
/* 拿到能力時的一句按鍵教學：桌機講玩家現在設定的鍵，手機講按鈕名稱 */
function abilityPress(key){
  const a=ABILITY_INFO[key];
  return isDesktop()?"按 "+KeyInput.first(a.action):"按「"+a.button+"」鈕";
}
function abilityTeach(key){
  const press=abilityPress(key)+(isDesktop()?" ":""); /* 手機的按鈕名稱後面不用空格 */
  return key==="wolf"?press+"化成狼衝出去，按住越衝越快。低矮的地方用狼鑽過去。"
    :key==="mist"?press+"化成霧，上下左右飄；再按一次變回人形。細縫飄得過去。"
    :key==="bat"?press+"化成蝠，上下左右飛；再按一次變回人形。"
    :"跳到空中後，再"+abilityPress(key)+"一次，就能二段跳。";
}
/* 四種障礙的預設說法：see＝看得到的樣子，how＝有能力時怎麼做 */
const ABILITY_KIND={
  crawl:{see:"矮拱太低，人鑽不過去。",how:key=>"化成狼，從這一頭鑽到另一頭（"+abilityPress(key)+"）。",fail:"停在半路了。退回這一頭，再化狼鑽一次。",art:"low-beam"},
  mist:{see:"只剩一道細縫，人過不去。",how:key=>"化成霧，從這一頭飄到另一頭（"+abilityPress(key)+"）。",fail:"霧散了。退回這一頭，再化霧飄一次。",art:"pipe-slit"},
  fly:{see:"太高了，跳不上去。",how:key=>"化成蝠，飛到羽翼記號那裡（"+abilityPress(key)+"）。",fail:"沒飛到。回到地面再試一次。",art:"wing-mark"},
  doubleJump:{see:"台子太高，一次跳不上去。",how:key=>"跳到空中再"+abilityPress(key)+"一次，落在台子上。",fail:"沒踩到台子。再跳一次。",art:"moon-ledge"}
};
/* 圖還沒畫好或抓不到：先用程式畫的，抓到了才換掉。不走場景的載入清單，缺檔不算載入失敗 */
function abilityArt(room,name,place,draw){
  const s=room.s,key="ab92-"+name;
  if(s.textures.exists(key))return place(key);
  const stand=draw();
  if(s.loadSceneImage)s.loadSceneImage(key,ABILITY_ART+name+".webp").then(ok=>{
    if(!ok||room._disposed||s.quest!==room||!stand.active)return;
    const im=place(key);im.setDepth(stand.depth).setAlpha(stand.alpha);stand.setVisible(false);room.abilityArtSwap(stand,im);
  });
  return stand;
}
/* 道具的程式畫圖示（圖檔 item-*.webp 還沒有時用） */
function abilityIcon(s,key){
  const g=s.add.graphics();g.fillStyle(0x0d1230,.95).fillCircle(0,0,21);g.lineStyle(3,0xffd76a,1).strokeCircle(0,0,21);g.fillStyle(0xffe694,1);
  if(key==="wolf"){g.fillEllipse(0,6,18,14);for(const [px,py] of [[-11,-5],[-4,-11],[4,-11],[11,-5]])g.fillCircle(px,py,4)}
  else if(key==="mist")for(const [px,py,w] of [[-4,-8,22],[3,0,26],[-2,8,20]])g.fillEllipse(px,py,w,6);
  else if(key==="bat")g.fillPoints([{x:-17,y:-6},{x:-4,y:-2},{x:0,y:-10},{x:4,y:-2},{x:17,y:-6},{x:10,y:8},{x:0,y:4},{x:-10,y:8}],true);
  else{g.fillRect(-7,-12,9,18).fillRect(-7,3,17,8)}
  return g;
}
/* 線段 (x0,y0)→(x1,y1) 有沒有進到 x∈[lo,hi]、y<=top 的範圍（掉幀、狼極速一步跨很遠也抓得到） */
function abilitySwept(x0,y0,x1,y1,lo,hi,top){
  let t0=0,t1=1;const dx=x1-x0,dy=y1-y0;
  for(const [p,q] of [[-dx,x0-lo],[dx,hi-x0],[dy,top-y0]]){
    if(!p){if(q<0)return false;continue}
    const t=q/p;if(p<0){if(t>t1)return false;if(t>t0)t0=t}else{if(t<t0)return false;if(t<t1)t1=t}
  }
  return true;
}

/* 機關底座：現成的石雕台座縮小再壓暗 */
function zonePlinth(s,x,base,w,h,depth){
  const key=stoneArt(s,"z-cv-plinth-"+w+"x"+h,w,h,({ctx,fill,fade})=>{
    const src=["z-plinth","quest-plinth"].find(k=>s.textures.exists(k)); /* 守衛廳貼圖預算緊，沿用石像自己的底座圖，不另外多載 */
    if(src){ctx.imageSmoothingQuality="high";ctx.drawImage(s.textures.get(src).getSourceImage(),0,0,w,h)}
    else fill("#3a3644",0,0,w,h);
    ctx.globalCompositeOperation="source-atop";fill(fade(0,0,0,h,["rgba(10,8,24,.08)","rgba(10,8,24,.5)"]),0,0,w,h);ctx.globalCompositeOperation="source-over";
  });
  return stoneImage(s,key,x-w/2,base-h).setDepth(depth);
}

/* 封門的木條：木紋漸層、上緣受光、下緣暗影、銅釘 */
function zonePlank(s,x,y,angle){
  const key=stoneArt(s,"stone-plank",118,22,({ctx,fill,fade})=>{
    fill("rgba(0,0,0,.45)",3,4,115,18);fill(fade(0,0,0,18,["#7a5530","#55381d","#2f1d0d"]),0,0,115,18);
    fill("rgba(255,222,170,.45)",0,0,115,2);fill("rgba(0,0,0,.55)",0,16,115,2);fill("rgba(0,0,0,.5)",113,0,2,18);
    for(const [gx,gy,gw] of [[8,5,40],[30,11,56],[70,6,30],[14,13,18]])fill("rgba(25,14,4,.45)",gx,gy,gw,1);
    for(const nx of [10,105]){ctx.fillStyle="#3a2a10";ctx.beginPath();ctx.arc(nx,9,4.5,0,7);ctx.fill();ctx.fillStyle="#d9b14a";ctx.beginPath();ctx.arc(nx-.6,8.4,3,0,7);ctx.fill()}
  });
  return s.add.image(x,y,key).setScale(.5).setAngle(angle).setDepth(3.5);
}
