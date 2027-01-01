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
  ...Object.fromEntries(["shutter","well-shut","well-open"].map(n=>["z-"+n,"assets/hd84/"+n+".webp"])),
  ...Object.fromEntries(["barrel","chute","lever-off","lever-on","bridge","bridge-chain","door-stone","chest-shut","chest-open","telegraph",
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
      mobWhen:idx=>idx!==0||!zoneWorld(ZONES.stage).keys.length, /* v92 石座升起後，門前的骷髏不再出現：牠站的地方就是狼衝起跑點，會一直打斷 */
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
        [(w,room)=>S.lit.includes(ZONES.stage)&&w.solved.includes("reply"),"城門通了。守衛廳的石像已經倒下，往城裡走吧。"],
        [(w,room)=>S.lit.includes(ZONES.stage),"舊電報機叮叮響著！過去看看。"],
        [(w,room)=>!room.gateOpen,"城門上有三道鎖。三把鑰匙分別在水道、城樓和鐘樓。"],
        [(w,room)=>zoneEngineDone(),"城門打開了！走進大門，機房裡的門通往守衛廳。"],
        "城門打開了！門上的獸印還暗著，化成狼鑽過門前的矮拱。"),
      keeperTalk:(w,room)=>S.lit.includes(ZONES.stage)?["石像認可你了。聽，電報機有回音了。"]
        :room.gateOpen?zoneEngineDone()?["內門開了！石像守衛就在後面的守衛廳。","牠會先考你一題，答對了才肯跟你過招。"]:["城門開了，裡面還有一道內門。","不過門上的獸印要亮著才進得去。大門旁的石座收著疾行獸印，化成狼鑽過矮拱就亮了。"]
        :["看到城門上的三道鎖了嗎？水滴的鑰匙在地下水道，月亮的在城樓，鐘的在鐘樓。","掀開井蓋跳下去是水道。石台往上跳：左邊是鐘樓，右邊是城樓。拿到第一把就回來看看大門旁邊。"],
      things:[
        {type:"door",id:"toBridge",x:100,to:"bridge",at:"toCourt",label:"回吊橋"},
        {type:"rest-mark",id:"rest-mark",x:1760},
        {type:"door",id:"water",x:545,to:"water1",at:"back",label:"地下水道",icon:"drop"},
        {type:"telegraph",id:"telegraph",x:700},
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
      s.buildFloor(spans);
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

/* ===== 機關元件：build(房間, 資料) 回傳 {r 按上的範圍, use 按上, box＋act 可以敲, mark 頭上符號, update, solved, reset, demo}
   資料的 base＝這樣東西站在哪一層（預設地面）；按上與敲都要在同一層 ===== */
/* 圖沒載到也要看得見：有碰撞、要操作的東西用金邊木塊頂著，不能變成看不到的牆 */
function zoneStandIn(s,w,h){
  w=Math.round(w);h=Math.round(h);const key="z-cv-miss-"+w+"x"+h;
  if(!s.textures.exists(key)){
    const tex=s.textures.createCanvas(key,w,h),c=tex.getContext();
    c.fillStyle="#6b4a2c";c.fillRect(0,0,w,h);c.fillStyle="#8a6338";c.fillRect(0,0,w,Math.max(3,h*.12));
    c.strokeStyle="#2a1a0c";c.lineWidth=3;c.beginPath();c.moveTo(4,4);c.lineTo(w-4,h-4);c.moveTo(w-4,4);c.lineTo(4,h-4);c.stroke();
    c.strokeStyle="#ffdf8a";c.lineWidth=3;c.strokeRect(1.5,1.5,w-3,h-3);tex.refresh();
  }
  return key;
}
const zoneImg=(s,key,x,base,h,depth,w=h*.6)=>{const has=s.textures.exists(key),im=s.add.image(x,base,has?key:zoneStandIn(s,w,h)).setOrigin(.5,1).setDepth(depth);if(has)im.setScale(h/im.height);return im};
const ZONE_PARTS={
  spring:(room,d)=>springPart(room,d), /* v95 月光泉（spring.js） */
  /* v92 能力石座：ready 成立才升起，按上或攻擊拿取。已經有能力的人只看到暗掉的紋樣和一句場景提示 */
  pedestal(room,d){
    const s=room.s,x=d.x,B=d.base,info=ABILITY_INFO[d.key];
    const rune=s.add.graphics({x,y:B+2}).setDepth(3.1);
    rune.lineStyle(3,0x6c7398,.55).strokeEllipse(0,0,86,14).lineStyle(2,0x6c7398,.4).strokeEllipse(0,0,56,9);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;rune.fillStyle(0x8a93b8,.5).fillCircle(Math.cos(a)*35,Math.sin(a)*5.5,2.4)}
    const group=s.add.container(x,B).setDepth(6.2);
    const art=(name,w,h,y,draw)=>{ /* 進容器的圖：抓到圖就放進同一個位置換掉 */
      const key="ab92-"+name,place=k=>{const im=s.add.image(0,y,k).setOrigin(.5,1);im.setScale(Math.min(w/im.width,h/im.height));return im};
      if(s.textures.exists(key)){const im=place(key);group.add(im);return}
      const g=s.add.graphics();draw(g);group.add(g);
      s.loadSceneImage?.(key,ABILITY_ART+name+".webp").then(ok=>{if(!ok||room._disposed||s.quest!==room||!group.active)return;const at=group.getIndex(g),im=place(key);group.addAt(im,at);g.destroy()});
    };
    art("pedestal",76,56,6,g=>{
      g.fillStyle(0x3b4060,1).fillRect(-30,-30,60,36).fillStyle(0x565d86,1).fillRect(-36,-40,72,12).fillRect(-34,0,68,6);
      g.lineStyle(2,0xc9a227,.9).strokeRect(-36,-40,72,12).lineStyle(2,0x8a93b8,.7).strokeCircle(0,-13,9);
    });
    const item=s.add.container(0,-64);group.add(item);
    const itemArt=()=>{
      const key="ab92-"+info.item,place=()=>abilityItemArt(s,d.key,48);
      if(s.textures.exists(key)){item.add(place());return}
      item.add(abilityIcon(s,d.key));
      s.loadSceneImage?.(key,ABILITY_ART+info.item+".webp").then(ok=>{if(!ok||room._disposed||s.quest!==room||!item.active)return;item.removeAll(true);item.add(place())});
    };
    itemArt();
    const halo=s.add.image(x,B-64,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd76a).setScale(2.2).setAlpha(0).setDepth(6.15);
    const plate=room.plate(x,B-112,info.name+"的石座");
    let up=0,told=false,show=null,skip=null,unbind=null;
    const owned=()=>abilityHeld(d.key);
    const ready=()=>!d.ready||!!d.ready(room);
    const raised=()=>!owned()&&up>=1;
    const t={r:44,key:d.key,glowAt:[x,B-64],
      mark:()=>raised()?"new":"seen",
      use:null,
      update:(time,dt)=>{
        const want=!owned()&&ready();
        if(want&&up===0){playCue("prop-stamp",.7);s.fxDust(x,B+2,1.4,.7);room.say0(d.riseText||"地上的石座升起來了！")}
        up=want?Math.min(1,up+dt/500):0;
        group.setVisible(up>0&&!show);group.y=B+(1-up)*52;group.setAlpha(Math.min(1,up*1.4));
        plate.setVisible(up>=1&&!show);halo.setVisible(up>=1&&!show).setAlpha(.45+Math.sin(time/300)*.15);
        item.y=-66+Math.sin(time/380)*4;
        t.use=raised()&&!show?take:null;
        rune.setVisible(owned()||up<1);rune.setAlpha(owned()?.55:.9);
        if(!told&&owned()&&ready()&&!room.locked&&Math.abs(s.hero.x-x)<60&&Math.abs(s.hero.body.bottom-B)<14){
          told=true;const route=room.route&&!room.route.done&&room.route.def.key===d.key;
          if(route)room.say0(d.hint||"石座的紋樣暗著。"+ABILITY_KIND[room.route.def.kind].how(d.key));
        }
      },
      dispose:()=>unbind?.()
    };
    const finish=()=>{
      if(!show)return;const {phase,parts}=show;show=null;unbind?.();unbind=null;
      for(const o of parts){s.tweens.killTweensOf(o);o.destroy()}
      room.phase=phase==="puzzle"&&!room.puzzleOpen?"explore":phase;
      resetBattleInput();resetSceneKeys();room.say0(abilityTeach(d.key)+(d.teachMore||""));
    };
    const take=()=>{
      if(show||owned()||!ready()||room.phase==="scene")return;
      const fresh=abilityGive(d.key,"pedestal");
      t.use=null;if(!fresh)return;
      told=true; /* 剛拿到的人聽按鍵教學，不要接著被場景提示蓋掉 */
      if(ABILITY_INFO[d.key].form!=="人")s.loadFormArt?.(d.key); /* 先抓變身圖，教完馬上能用 */
      if(typeof updateSkillUI==="function")updateSkillUI();
      const phase=room.phase;room.phase="scene";room.halt();
      playCue("loot-get");room.impact(90);s.fxPillar(x,1.6);s.fxRing(x,B-64,0xffe694,1.8);
      let big;
      if(s.textures.exists("ab92-"+info.item))big=abilityItemArt(s,d.key,60).setPosition(x,B-66);
      else big=abilityIcon(s,d.key).setPosition(x,B-66).setScale(1.4);
      big.setDepth(13);
      const label=s.add.text(x,B-190,"取得「"+info.name+"」",{fontFamily:FLOAT_FONT,fontSize:"30px",fontStyle:"bold",color:"#ffe694",stroke:"#120a1c",strokeThickness:7}).setOrigin(.5).setDepth(13);
      s.tweens.add({targets:big,y:B-150,duration:800,ease:"Sine.Out"});
      show={phase,parts:[big,label]};
      /* 可跳過：按任何鍵或點畫面（拿取的那一下不算） */
      const skipNow=e=>{if(e.repeat)return;if(performance.now()-began<220)return;e.preventDefault();e.stopImmediatePropagation();finish()},began=performance.now();
      addEventListener("keydown",skipNow,true);addEventListener("pointerdown",skipNow,true);
      unbind=()=>{removeEventListener("keydown",skipNow,true);removeEventListener("pointerdown",skipNow,true)};
      room.later(1400,finish);
    };
    t.finish=finish;
    return t;
  },
  /* 門：按上進出。還沒開的路、還沒解開的門、還沒打開的捷徑都顯示鎖頭 */
  door(room,d){
    if(d.when&&!d.when())return {}; /* 這扇門要過了某個進度才出現 */
    /* v84 改成走過邊緣換房的門不畫門框（路口的指路牌由 buildOpenWalls 畫） */
    if(typeof Castle!=="undefined"&&Castle.isEdgeReplacedDoor(room.key,d.id))return {};
    const s=room.s,B=d.base,known=d.to===null||d.to==="rest"||Object.hasOwn(ZONES.rooms,d.to);
    const spring=d.to==="rest"||!!ZONES.rooms[d.to]?.restBack; /* 通往月光泉的門 */
    const toZone=d.to&&d.to!=="rest"&&typeof Castle!=="undefined"?Castle.zoneOf(d.to):null;
    const gateWhy=()=>toZone?Castle.gateStatus(toZone).reason:"";
    const why=()=>!known?"這條路還沒開，晚一點再來。":gateWhy()||(d.need&&!room.opened(d.need)?d.needMsg||"機關還沒解開，過不去。":d.ready&&!d.ready(room)?d.readyMsg||d.needMsg||"機關還沒解開，過不去。":d.short&&!zoneWorld(room.zoneId).short.includes(d.short)?"這扇門要從另一邊打開。":room.routeBlock(d)); /* v92 最後才看能力動作做了沒 */
    softShadow(s,d.x,B+5,132,16,.6);
    const tall=d.tex&&d.h||190,im=zoneImg(s,d.tex||"door",d.x,B+8,tall,3.4); /* tex／h：分區自己的拱門 */
    if(spring){im.setTint(0xb9dcff); /* 跟長廊的歇腳間同一個藍色，門後再透一點月光，遠遠就認得出來 */
      s.add.image(d.x,B-96,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fb8ff).setScale(3.4,5.4).setAlpha(.62).setDepth(3.6)}
    if(!known){im.setTint(0x5a6284);for(const [y,a] of [[B-128,7],[B-68,-6]])zonePlank(s,d.x,y,a)} /* 木條封住 */
    if(d.icon)room.emblem(d.x,B-236,d.icon,known);
    /* 高處的門上方是提示框：名牌改寫在平台下面 */
    const plate=room.plate(d.x,B<320?B+34:B-tall-14,d.label+(known?"":"（還沒開）"));
    /* 機關沒解開，或石門還擋在前面：門牌先收起來，不然會浮在牆上 */
    const blocked=()=>!!d.need&&!room.opened(d.need)||room.things.some(o=>o.type==="stone"&&!o.open&&Math.abs(o.x-d.x)<150);
    return {r:66,update:()=>plate.setVisible(!blocked()),
      mark:()=>why()?"shut":d.to&&ZONES.rooms[d.to]&&!zoneWorld(toZone||room.zoneId).seen.includes(d.to)?"new":"seen",
      use:()=>{
        const no=why();if(no){room.say0(no);return}
        if(d.to===null){leaveQuest({hp:s.hp,mana:s.mana});return}
        if(d.to==="rest"){enterRest(undefined,{zone:room.key,at:d.id});return}
        if(ZONES.rooms[d.to]?.restBack){enterRest(undefined,ZONES.rooms[d.to].restBack);return}
        room.go(d.to,d.at);
      }};
  },
  /* 守門人：隨時可以主動問提示 */
  keeper(room,d){
    const s=room.s,im=zoneImg(s,"z-keeper",d.x,d.base+5,160,8.4);
    s.add.ellipse(d.x,d.base+6,74,12,0x000000,.42).setDepth(3);
    room.plate(d.x,d.base-178,"老守門人");
    let talked=false,egg=false;
    return {r:66,im,
      mark:()=>!talked&&room.puzzleOpen?"new":"seen",
      use:()=>{
        if(!egg&&s.form==="狼"){egg=true;room.say("老守門人","assets/hd72/face-keeper.webp",[STORY.eggs.wolf]);return} /* v94 彩蛋：變狼找守門人 */
        talked=true;room.askKeeper()},
      update:()=>im.setFlipX(s.hero.x>d.x)};
  },
  /* 石槽上的木桶：敲或按上，沿虛線飛去砸拉桿；1.5 秒後補一個 */
  barrel(room,d){
    const s=room.s,to=room.data.things.find(t=>t.id===d.target);
    const B=d.base,from={x:d.x+4,y:B-60},end={x:to.x-12,y:B-72},H=292; /* H＝弧線比兩端高出多少 */
    const at=p=>({x:Phaser.Math.Linear(from.x,end.x,p),y:Phaser.Math.Linear(from.y,end.y,p)-4*H*p*(1-p)});
    s.add.ellipse(d.x,B+5,120,12,0x000000,.4).setDepth(3);
    zoneImg(s,"z-chute",d.x,B+5,60,6.4,110);
    const im=zoneImg(s,"z-barrel",d.x-6,B-28,66,6.6,56); /* 底部坐進石槽的凹口 */
    const line=s.add.graphics().setDepth(5.8);
    const t={r:66,box:{left:d.x-44,right:d.x+44,top:B-106,bottom:B-4},y:B-60,glowAt:[d.x-6,B-60],flying:false,
      mark:()=>room.puzzleOpen&&!t.flying?"new":"seen", /* 木桶飛出去、還沒補上時按了沒用 */
      use:()=>room.trigger(t),
      act:()=>{
        if(t.flying)return;t.flying=true;im.setVisible(false);
        room.tried(to.flag);playSfx("hit",{light:true});playSfx("dash");s.fxDust(d.x,B-30,.9,.5);
        fly(1,900,()=>{s.fxBurst(end.x,end.y,{n:16,speed:[70,260],grav:620,colors:[0x8a5a2c,0xc98a45,0x4a2f18],blend:"NORMAL",ttl:[320,720],scale:1.3});
          playSfx("hit",{crash:true});s.fxShake(160,.005);room.things.find(o=>o.id===d.target)?.act?.("barrel")});
        room.later(1500,()=>{t.flying=false;im.setVisible(true).setAlpha(0);s.tweens.add({targets:im,alpha:1,duration:220});s.fxRing(im.x,im.y-30,0xffe2a0,.8)});
      },
      demo:()=>{if(!t.flying)fly(.5,1300)},
      update:()=>{ /* 虛線弧：讓人一眼看出木桶會飛去哪裡 */
        line.clear();if(!room.puzzleOpen)return;
        const off=(s.time.now/900)%1/22;
        for(let i=1;i<22;i++){const p=at(i/22+off);if(i<21)line.fillStyle(0x120a1c,.55).fillCircle(p.x,p.y,5).fillStyle(0xffe694,.8).fillCircle(p.x,p.y,3)}
      }};
    function fly(alpha,ms,done){
      const ball=zoneImg(s,"z-barrel",from.x,from.y,60,11).setOrigin(.5,.5).setAlpha(alpha);
      s.tweens.addCounter({from:0,to:1,duration:ms,onUpdate:tw=>{const k=tw.getValue(),p=at(k);ball.setPosition(p.x,p.y).setAngle(k*660)},onComplete:()=>{ball.destroy();done?.()}});
    }
    return t;
  },
  /* 吊橋：吊在缺口上方，拉桿一拉放下來才有地面；放下前缺口中間有強風，飛過去、衝過去都會被吹回來 */
  bridge(room,d){
    const s=room.s,up=GROUND_Y-262,w=d.to-d.from+44,cx=(d.from+d.to)/2,top=up-86;
    const wheel=s.add.graphics().setDepth(6.2); /* 銅滑輪蓋住鐵鍊的起點 */
    for(const x of [d.from-16,d.to+16]){
      stonePillar(s,x,top,22).setDepth(3.3);stoneSlab(s,x-22,top-14,44,14).setDepth(3.4);
      wheel.fillStyle(0x3a2a10,1).fillCircle(x,top+10,13).fillStyle(0xc9a227,1).fillCircle(x,top+10,10).fillStyle(0x6a4416,1).fillCircle(x,top+10,4);
      wheel.lineStyle(2,0xffe9a8,.8).beginPath().arc(x,top+10,8,Math.PI,Math.PI*1.5).strokePath();
    }
    const chains=[d.from-16,d.to+16].map(x=>s.textures.exists("z-bridge-chain")?s.add.tileSprite(x,top+10,12,10,"z-bridge-chain").setOrigin(.5,0).setDepth(6.1).setTileScale(.42,.42):null);
    const deck=s.add.image(cx,up,s.textures.exists("z-bridge")?"z-bridge":"__WHITE").setOrigin(.5,.2).setDisplaySize(w,44).setDepth(6);
    const place=y=>{deck.y=y;for(const c of chains)c?.setSize(12,Math.max(4,y-top-10))};
    const t={down:false,
      solved:(flag,now)=>{
        if(flag!==d.flag)return;
        const land=()=>{if(t.down)return;t.down=true;place(GROUND_Y);room.addFloor(d.from,d.to)};
        if(now){land();return}
        playCue("door");
        s.tweens.addCounter({from:up,to:GROUND_Y,duration:950,ease:"Quad.In",onUpdate:tw=>place(tw.getValue()),onComplete:()=>{
          land();playSfx("hit",{crash:true});s.fxShake(240,.007);for(let x=d.from;x<=d.to;x+=75)s.fxDust(x,GROUND_Y+2,1.2,.7)}});
      }};
    place(up);
    room.walls.push({x:cx,half:4,solid:false,gap:true,on:()=>!t.down});
    return t;
  },
  /* 拉桿：唯一可以用遠程打中的機關 */
  lever(room,d){
    const s=room.s;
    const B=d.base;softShadow(s,d.x,B+3,100,16,.7);zonePlinth(s,d.x,B+2,72,32,5.9);
    const im=zoneImg(s,"z-lever-off",d.x,B-22,88,6.3);
    const t={r:56,remote:true,box:{left:d.x-30,right:d.x+30,top:B-112,bottom:B-4},y:B-64,glowAt:[d.x,B-66],
      mark:()=>room.done(d.flag)?"seen":"new",
      use:()=>room.trigger(t),
      act:()=>{if(room.done(d.flag))return;playCue("gear-equip",.7);s.fxSpark(d.x,B-84,1.3,0xffe27a);room.solve(d.flag)},
      solved:flag=>{if(flag===d.flag&&s.textures.exists("z-lever-on"))im.setTexture("z-lever-on").setScale(88/im.height)}};
    return t;
  },
  /* 石門：從地面封到天花板，衝刺、狼衝、擊退、遠程都過不去；旗標完成才打開 */
  stone(room,d){
    const s=room.s,im=s.textures.exists("z-door-stone")?s.add.image(d.x,GROUND_Y+6,"z-door-stone").setOrigin(.5,1).setDisplaySize(104,GROUND_Y+12).setDepth(6.5)
      :s.add.rectangle(d.x,GROUND_Y+6,88,GROUND_Y+12,0x3b4060).setOrigin(.5,1).setDepth(6.5);
    const t={open:false,solved:(flag,now)=>{
      if(flag!==d.flag)return;
      if(now){t.open=true;im.setVisible(false);return}
      playCue("door");s.fxShake(420,.004);
      s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{t.open=true;im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.6,.7)}});
    }};
    room.walls.push({x:d.x,half:44,solid:true,art:im,on:()=>!(t.open&&room.done(d.flag))});
    return t;
  },
  /* 通用開關（閥門、鏡子、鐘…先用程式畫）：敲或按上換下一個狀態 */
  switch(room,d){
    const s=room.s,y=d.y??d.base-60,g=s.add.graphics().setDepth(6.4);
    if(d.label)room.plate(d.x,y-58,d.label);
    const draw=()=>{g.clear();g.fillStyle(0x2a3052,1).fillRect(d.x-6,y,12,d.base-y);g.fillStyle(0x6f7aa8,1).fillCircle(d.x,y,26);
      const a=t.state*Math.PI*2/(d.states||2)-Math.PI/2;g.lineStyle(7,0xffd76a,1).lineBetween(d.x,y,d.x+Math.cos(a)*26,y+Math.sin(a)*26)};
    const t={r:66,y,state:0,count:0,box:{left:d.x-30,right:d.x+30,top:y-30,bottom:y+30},glowAt:[d.x,y],
      mark:()=>"seen",use:()=>room.trigger(t),
      act:()=>{t.state=(t.state+1)%(d.states||2);t.count++;draw();playSfx("hit",{light:true});s.fxSpark(d.x,y,.9,0xffe27a);d.onChange?.(room,t.state)},
      dirty:()=>t.state!==0,
      reset:()=>{t.state=0;draw();d.onChange?.(room,0)}};
    draw();return t;
  },
  /* 寶箱：只能按上。tex＝這一區自己的寶箱圖（主幹用 t-，不另外載城門的） */
  chest(room,d){
    const s=room.s,SHUT=(d.tex||"z-")+"chest-shut",OPEN=(d.tex||"z-")+"chest-open",open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base;
    const im=zoneImg(s,open()?OPEN:SHUT,d.x,base+4,66,6.4,72);
    return {r:56,
      mark:()=>open()?"seen":room.routeBlock(d)?"shut":"new",
      use:()=>{
        if(open()){room.say0("寶箱已經空了。");return}
        const no=room.routeBlock(d);if(no){room.say0(no);return} /* v92 壁龕裡的寶箱：先做出能力動作 */
        zoneWorld(room.zoneId).chests.push(d.id);if(s.textures.exists(OPEN))im.setTexture(OPEN).setScale(66/im.height);
        playCue("loot-get");if(typeof zoneSfx==="function")zoneSfx("chest-open");s.fxRing(d.x,base-40,0xffd98a,1.6);s.fxPillar(d.x,.8);
        s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
        s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",24,false,"rgba(10,12,28,.88)");s.drawHud();
      }};
  },
  /* 舊電報機：線路斷了，按了沒反應 */
  telegraph(room,d){
    const s=room.s;
    const B=d.base;softShadow(s,d.x,B+4,124,18,.7);
    for(const x of [d.x-30,d.x+30])stonePillarStub(s,x,B-36,40).setDepth(5.9);
    stoneSlab(s,d.x-48,B-48,96,14).setDepth(6);
    zoneImg(s,"z-telegraph",d.x,B-44,58,6.2,80);
    room.plate(d.x,B-128,"舊電報機");
    let tried=false,next=0;
    /* 打贏石像以後線路接通：叮叮響到去收回信為止 */
    const ringing=()=>S.lit.includes(ZONES.stage)&&!room.done("reply");
    return {r:60,mark:()=>ringing()?"new":tried?"seen":"new",
      use:()=>{tried=true;
        if(S.lit.includes(ZONES.stage)){
          if(!room.done("reply")){zoneWorld(room.zoneId).solved.push("reply");save(true)}
          playCue("prop-bell",1.5);s.fxRing(d.x,B-70,0xffe694,1.2);
          room.say("舊電報機",ZONE_ART+"telegraph.webp",["（叮、叮叮！）線路接通了。","回信上寫著：「外哨恢復聯絡。謝謝你，把路接回來了。」"]);return;
        }
        playSfx("hit",{light:true});room.say("舊電報機",ZONE_ART+"telegraph.webp",["（喀、喀……）按下去一點反應也沒有。","線路斷了。要把話傳到遠方，得先把路接回去。"])},
      update:time=>{if(!ringing()||QuestUi.open||time<next)return;next=time+2600;playCue("prop-bell",1.9);s.fxRing(d.x,B-70,0xffe694,.9);
        s.floatText(d.x,B-150,"叮叮！","#ffe694",22,false,"rgba(10,12,28,.88)")}};
  },
  /* 城門與三道鎖：拿到哪把鑰匙，哪一道鎖就亮；三把到齊播一次開門 */
  gate(room,d){
    const s=room.s,B=d.base,im=zoneImg(s,"z-gate",d.x,B+6,392,3);
    softShadow(s,d.x,B+5,330,22,.55);
    const opened=()=>room.done("gate")||room.q.pass||S.lit.includes(ZONES.stage); /* 舊存檔：答對待戰或已經點亮的，城門是開的 */
    const locks=ZONE_KEYS.map(([k],i)=>zoneImg(s,"z-lock-"+k,d.x+(i-1)*66,B-162,78,3.2)); /* 掛在人頭頂上，站在門前不擋鎖 */
    const show=()=>{const keys=zoneWorld(room.zoneId).keys,o=opened();
      locks.forEach((l,i)=>{const k=ZONE_KEYS[i][0],tex="z-lock-"+k+(keys.includes(k)?"-open":"");if(s.textures.exists(tex))l.setTexture(tex).setScale(78/l.height);l.setVisible(!o&&s.textures.exists(tex))});
      im.setTint(o?0xffe9c0:0x9aa2d8)};
    show();room.plate(d.x,B-274,"城門");
    /* v92 門上的獸印：要先做完指定的能力動作才亮（用不到的時候收起來） */
    const seal=d.needRoute?s.add.graphics({x:d.x,y:B-236}).setDepth(3.25):null;
    let sealState="";
    const drawSeal=()=>{
      if(!seal)return;const id=room.needOf(d),lit=!!id&&room.routeDone(id),state=id?lit?"lit":"dim":"";
      if(state===sealState)return;
      const fresh=sealState==="dim"&&state==="lit";sealState=state;seal.clear();if(!state)return;
      seal.fillStyle(0x0d1230,.94).fillCircle(0,0,27);seal.lineStyle(3.5,lit?0xffe694:0x6c7398,1).strokeCircle(0,0,27);
      seal.fillStyle(lit?0xffe694:0x565d86,1).fillEllipse(0,7,22,17);for(const [x,y] of [[-14,-6],[-5,-14],[5,-14],[14,-6]])seal.fillCircle(x,y,5);
      if(fresh){playCue("quiz-ok",1.3);s.fxRing(d.x,B-236,0xffe694,1.5)}
    };
    drawSeal();
    return {r:100,opened,update:drawSeal,
      mark:()=>opened()&&ZONES.rooms[room.words(d.to)]&&!room.routeBlock(d)?"new":"shut",
      use:()=>{
        if(opened()){const to=room.words(d.to),no=room.routeBlock(d);if(no){playCue("door-locked");room.say0(no)}else if(ZONES.rooms[to])room.go(to,d.at);else room.say0("城門後面的守衛廳還沒開。");return}
        const have=zoneWorld(room.zoneId).keys,miss=ZONE_KEYS.filter(([k])=>!have.includes(k)).map(([,n])=>n);
        playCue("door-locked");room.say0(miss.length?"城門上有三道鎖，還差「"+miss.join("」「")+"」的鑰匙。":"三道鎖都解開了！");
      },
      keys:show,
      open:()=>{ /* 鏡頭先帶到城門，三道鎖依序亮起、碎掉，城門打開 */
        if(opened())return;room.phase="scene";room.halt();
        const cam=s.cameras.main;cam.stopFollow();cam.pan(d.x,270,450,"Sine.easeInOut");
        locks.forEach((l,i)=>room.later(500+i*420,()=>{playCue("shield-break",1+i*.12);s.fxRing(l.x,l.y-38,0xffe694,1.3);s.tweens.add({targets:l,alpha:0,y:l.y+60,angle:14,delay:260,duration:420})}));
        room.later(2100,()=>{playCue("stage-clear");s.fxShake(420,.006);s.fxPillar(d.x,2);room.solve("gate");show()});
        room.later(2900,()=>{cam.pan(s.hero.x,270,350,"Sine.easeInOut",true);room.later(360,()=>{cam.startFollow(s.hero,false,.08,.08);room.phase="explore";room.tip();
          resetBattleInput();resetSceneKeys()})}); /* 演出中一直按著的方向鍵、按上作廢：放開再按才算，免得一解鎖就走進旁邊的門 */
      },
      solved:flag=>{if(flag==="gate")show()}};
  },
  /* 會載人的平台：只上下移動（之後浮箱也用）。高度寫在 ledge.top，衝刺、狼、落地判定讀同一份。
     home＝平常停在哪一頭（"low" 預設／"high"）；start(秒) 開到另一頭，倒數完自己回家（秒＝null 不倒數；省略用 d.secs，預設 12）。
     meet＋pause＝經過這個高度時停幾秒（兩台交會換乘用）；t.left 是剩下的秒數。cycle＝兩頭來回，pause 是到頭停幾秒（預設 1） */
  lift(room,d){
    const s=room.s,home=d.home==="high"?d.high:d.low,away=home===d.low?d.high:d.low,ledge={x1:d.x1,x2:d.x2,top:home,lift:true},w=d.x2-d.x1;
    let im;
    if(s.textures.exists("z-lift"))im=s.add.image(d.x1+w/2,home,"z-lift").setOrigin(.5,.06).setDisplaySize(w,32).setDepth(6.2);
    else{im=s.add.graphics().setDepth(6.2);
      im.fillStyle(0x0b0e24,1).fillRect(0,0,w,18);im.fillStyle(0x6c7398,1).fillRect(2,0,w-4,12);im.fillStyle(0xeaf3ff,1).fillRect(2,0,w-4,3);im.fillStyle(0xc9a227,1).fillRect(10,11,w-20,3);
      im.setPosition(d.x1,home)}
    /* 兩條吊鏈：一看就知道這塊會上下動 */
    const chains=s.textures.exists("z-bridge-chain")?[d.x1+12,d.x2-12].map(x=>s.add.tileSprite(x,-10,10,home+10,"z-bridge-chain").setOrigin(.5,0).setDepth(2.6).setTileScale(.35,.35).setAlpha(.85)):[];
    s.ledges.push(ledge);
    const t={ledge,target:home,wait:0,left:null,total:null,locked:null,expired:0,high:d.high,low:d.low,
      solved:(flag,now)=>{if(now&&flag===room.data.solve&&d.answer!==undefined){t.lock(d.answer);ledge.top=d.answer}
        if(flag===d.lockFlag){t.lock(d.high);if(now)ledge.top=d.high}}, /* lockFlag＝中途扣住平台的旗標 */
      go:top=>{if(t.locked===null){t.target=top;t.left=null}},
      start:(secs=d.secs===undefined?12:d.secs)=>{if(t.locked===null){if(ledge.top===home)t.wait=d.delay||0;t.target=away;t.left=t.total=secs}}, /* delay＝敲完先停一下，讓人走上去 */
      reset:()=>{if(t.locked===null){t.target=home;t.left=null;t.wait=0}},
      dirty:()=>t.locked===null&&!d.cycle&&(t.target!==home||t.wait>0),
      /* 鎖住：不再倒數。call＝站到正下方，平台會下來接人再送回去 */
      lock:top=>{t.locked=top;t.target=top;t.left=null;t.wait=0},
      step:dt=>{
        if(t.locked!==null&&d.call){const h=s.hero,b=h.body;
          if(room.rider===t)t.target=t.locked;
          else t.target=Math.abs(b.bottom-GROUND_Y)<4&&h.x>d.x1&&h.x<d.x2?d.low:t.locked}
        if(t.left!==null&&(!d.hold||ledge.top===t.target)&&(t.left-=dt)<=0){t.left=null;t.target=home;t.expired++} /* hold＝到頂才開始倒數 */
        if(t.wait>0){t.wait-=dt;return}
        const from=ledge.top,gap=t.target-from,max=(d.speed||90)*dt;
        let top=Math.abs(gap)<=max?t.target:from+Math.sign(gap)*max;
        if(d.pause&&d.meet!==undefined&&from!==d.meet&&(from-d.meet)*(top-d.meet)<=0){top=d.meet;t.wait=d.pause}
        ledge.top=top;
        if(d.cycle&&top===t.target){t.wait=d.pause??1;t.target=top===d.high?d.low:d.high}
      },
      update:()=>{im.y=ledge.top;for(const c of chains)c.setSize(10,Math.max(4,ledge.top+10))}};
    room.lifts.push(t);
    return t;
  }
};

/* ===== 房間：跟 QuestRoom、RestRoom 用同一組介面，場景不必分辨 ===== */
class ZoneRoom{
  constructor(scene,opts={}){
    const s=this.s=scene,key=this.key=scene.cfg.zone,data=this.data=ZONES.rooms[key];
    this.zoneId=typeof Castle!=="undefined"?(Castle.zoneOf(key)||ZONES.stage):ZONES.stage;
    const zDef=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    this.id=zDef?.stageId||this.zoneId;
    this.roomName=(zDef?.prefix?zDef.prefix+"・":"")+data.name;this.busy=false;
    if(typeof Castle!=="undefined")Castle.enterMobRoom(key);
    this._inScene=!!opts.inScene;this._keepBg=false;this._timers=[];this._disposed=false;
    this._bgImg=opts.bgImg||null;this._beforeKids=new Set(s.children.list);
    if(opts.bgImg)this._beforeKids.add(opts.bgImg);
    this._beforeGrounds=new Set([...(s.grounds||[]),...(s.arenaPlatforms||[])]);
    this.edgeDwell=0;this.edgeDir=null;this.edgeLockUntil=0;
    this.walls=[];this.fogWalls=[];this.lifts=[];this.plates=[];this.rider=null;
    this.idle=0;this.hint=0;this.demoAt=0;this.toldAt=-1e9;this.shownKeys="";
    this.lastX=s.cfg.startX;this.entry=[s.cfg.startX,s.cfg.startY??GROUND_Y];this.safe=this.entry; /* 倒下回進房的門口；掉坑回最後踩穩的地方 */
    s.boss.setVisible(false).body.enable=false;s.boss.setData("dead",true);s.bossShadow.setVisible(false);
    QuestUi.bar(null);
    this.buildScenery(opts.bgImg);
    if(opts.inScene)this.drawInScenePlatforms();
    for(const [x,y,text] of data.signs||[])this.plate(x,y,text);
    this.phase=this.puzzleOpen?"puzzle":"explore";
    const over=castleOn()&&CITY_THINGS[key]||{};
    this.things=[...data.things,...zoneExtra(key)].map(raw=>{const d={base:GROUND_Y,...raw,...over[raw.id]};return Object.assign(ZONE_PARTS[d.type]?.(this,d)||{},{id:d.id,type:d.type,x:d.x??d.x1??d.slots?.[d.start],base:d.base,def:d})});
    this.buildAbility(); /* v92 石座與能力障礙 */
    this.buildOpenWalls();Passage.attach(this);AudioSfx.prepare(S.job,zoneSounds(this.zoneId)); /* 這一區自己的機關音效 */
    if(data.carry&&typeof Carry!=="undefined")Carry.load(s); /* 這一房有東西可抱：先抓抱姿圖 */
    if(typeof FOE_ART!=="undefined")s.readyFoes(roomFoes(key)); /* 房裡的演出（偷信鬼）在怪出場前就要用到 */
    const w=zoneWorld(this.zoneId),first=!w.seen.includes(key);w.here=key;w.safe=s.cfg.at||"";if(first)w.seen.push(key);
    /* v84 一般換房節流存檔；首次進房／關鍵事件維持立即存 */
    if(typeof Castle!=="undefined"&&opts.edge&&!first){
      const cw=Castle.world();cw.zone=this.zoneId;cw.room=key;cw.entry=s.cfg.at||"";
      Castle.saveOnMove();
    }else{
      if(typeof Castle!=="undefined"){const cw=Castle.world();cw.zone=this.zoneId;cw.room=key;cw.entry=s.cfg.at||""}
      save(true);
    }
    for(const flag of zoneWorld(this.zoneId).solved)for(const t of this.things)t.solved?.(flag,true);
    for(const t of this.things){t.sync?.();t.arrive?.()} /* sync 每個物理步都跑；arrive 只有進房這一次 */
    this.ambushOn=false;this.memo={};this.fails=0;this.free=false; /* 鐘樓趕不上幾次、有沒有關掉倒數（只記這一次進房） */
    this.glow=s.add.image(0,0,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffcf4a).setDepth(7.8).setVisible(false);
    this.arrow=s.add.text(0,0,"▼",{fontFamily:FLOAT_FONT,fontSize:"30px",color:"#ffdf6b",stroke:"#3d2410",strokeThickness:6}).setOrigin(.5).setDepth(12.4).setVisible(false);
    if(this.phase==="explore"&&!data.earlyFight)this.spawnRoomMobs(this.availableMobs(data.mobs),false,false);
    this.ambush();
    this.buildMap();zoneBody(true,data.safe);
    if(opts.carry&&typeof Castle!=="undefined")Castle.applyCarry(s,this,opts.carry,opts.opening);
    else if(!s.cfg.carry&&!s.cfg.walked)this.safeEntry(); /* v92 讀檔、傳送、重生：不落在能力牆裡或高台出口 */
    if(!opts.carry)Passage.settle(this); /* v93 也不落在缺口上 */
    if(data.earlyFight){
      const mobs=this.availableMobs(data.mobs);
      const nearEntry=({m:[x]})=>Math.abs(x-this.entry[0])<300;
      this.pendingEntryMobs=mobs.filter(nearEntry);
      this.spawnRoomMobs(mobs.filter(m=>!nearEntry(m)),false,true);
    }
    this.afterMobsDone=false;this.afterMobsAt=null;
    this.reenteringAfterMobs=!!data.afterMobs&&this.done(data.solve);
    if(this.reenteringAfterMobs)this.spawnAfterMobs(false);
    this.enterTrunk(!!opts.inScene);
    this.ghost=null;if(first&&data.show&&this.puzzleOpen)this.later(900,()=>this.thing(data.show)?.demo?.()); /* 新機關先演一次給你看 */
    const world=s.physics.world,onStep=dt=>this.step(dt); /* 關場時 s.physics.world 已經清掉，要先記住 */
    this._world=world;this._onStep=onStep;
    world.on("worldstep",onStep);
    this._onShutdown=()=>{this.dispose({keepBgTex:this._keepBg,keepBgImg:false})};
    s.events.once("shutdown",this._onShutdown);
    if(!opts.edge)s.cameras.main.fadeIn(180,5,6,20);
    this.tip();
    this.saveLamp=typeof SaveLamp!=="undefined"?SaveLamp.attach(this):null; /* v94 放在提示之後：回存檔點的那句話不被蓋掉 */
    if(typeof StoryBeats!=="undefined")StoryBeats.attach(this); /* v97 劇情推進點 */
    const gate=this.thing("gate"),kList=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):ZONE_KEYS;
    if(gate&&!gate.opened()&&kList.length&&zoneWorld(this.zoneId).keys.length===kList.length){this.phase="scene";this.later(500,()=>gate.open())} /* 一進門就鎖住，免得演出前跑掉 */
  }
  /* 原本長廊上的事：讀檔位置、主線字幕、第一堂課（在雲渡口上） */
  enterTrunk(inScene){
    const s=this.s,trunk=this.zoneId==="trunk",pier=this.key==="cloud-pier";
    if(!trunk&&!pier)return;
    journalLocation(this.id);
    if(inScene){ /* 同場景換房：練習只在渡口；離開就收掉，走回來再擺 */
      if(!pier&&s.tutorial)s.stopPractice();
      else if(pier&&!S.tutorialDone&&!s.tutorial)s.startPractice();
      if(trunk)s.hallNews();
    }
  }
  dispose({keepBgTex=false,keepBgImg=false,clearKids=false}={}){
    if(this._disposed)return;this._disposed=true;
    const s=this.s;
    Passage.detach(this);
    if(typeof Lantern!=="undefined"&&Lantern.room===this)Lantern.clear(); /* 換房就收掉 */
    if(typeof StoryBeats!=="undefined")StoryBeats.detach(this);
    if(typeof ResetKey!=="undefined")ResetKey.hide();
    if(typeof HudFade!=="undefined")HudFade.sync(null);
    if(typeof Carry!=="undefined")Carry.cancel(); /* 換房：手上的東西先放回原位，再拆房間 */
    s.shardPickups=null;s.hallChest=null;
    this._world?.off("worldstep",this._onStep);
    if(this._onShutdown)s.events.off("shutdown",this._onShutdown);
    for(const ev of this._timers)ev?.remove?.(false);this._timers=[];
    for(const t of this.things||[])t.dispose?.(); /* 自己開的計時器、持續音效由零件收 */
    QuestUi.close();
    if(this._inScene||keepBgImg||clearKids){
      s.clearLesson?.(true);
      for(const o of s.ledgeArt||[])o.destroy();s.ledgeArt=null;
      const keep=keepBgImg&&this._bgImg?this._bgImg:null;
      /* 物件池（粒子、殘影和它的武器圖、狼影）跨房沿用：清掉了池子還指著它，下次出影子遊戲就停住 */
      const persist=new Set([...(s.fxParts||[]).map(p=>p.spr),...(s.fxGhosts||[]).flatMap(g=>[g.spr,g.arm]),...(s.wolfEcho?.spr||[]),
        s.hero,s.heroVisual,s.heroShadow,s.boss,s.bossShadow,s.hudG,s.hudT,s.bgFar,s.bgMid,s.bgFore,...(s.sayParts||[]), /* 主線字幕講到一半換房，繼續講完 */
        s.actionFx,s.effortFx,s.knowledgeAura,s.heroMark?.im,s.passageRT].filter(Boolean));
      /* 指著房內暫時圖的欄位一起歸零；物件池（影子）留著，但畫面上還亮著的舊影子要收掉 */
      s.clearTrail?.();
      s.eliteG?.destroy();s.eliteG=null;s.eliteDrawn=false;
      s.slashFx?.destroy();s.slashFx=s.slashRise=s.slashLast=null; /* 匕首刀風的畫布 */
      s.drops?.splice(0); /* 圖跟著房間拆掉；東西在掉出來時就已經入帳 */
      for(const g of s.fxGhosts||[]){g.active=false;g.spr.setVisible(false);g.arm?.setVisible(false)}
      if(s.wolfEcho){const E=s.wolfEcho;E.live=false;E.open=0;E.path.length=0;for(const g of E.spr)g?.setVisible(false)}
      s.wolfRun=null;
      const calm=o=>{s.tweens?.killTweensOf?.(o);o.list?.forEach?.(calm)}; /* 容器裡的小物件也有自己的動畫，要一起停 */
      for(const kid of s.children.list.slice()){
        if(this._beforeKids.has(kid)||this._beforeGrounds.has(kid)||kid===keep||persist.has(kid))continue;
        if(s.grounds?.includes(kid)||s.arenaPlatforms?.includes(kid))continue;
        calm(kid);
        kid.destroy?.();
      }
      s.candles=(s.candles||[]).filter(c=>c.active);
      if(!keep&&this._bgImg){s.tweens?.killTweensOf?.(this._bgImg);this._bgImg.destroy?.();this._bgImg=null}
    }
    if(!keepBgTex)s.dropTexture(this.data.bg);
    if(!keepBgImg)zoneBody(false);
  }
  drawInScenePlatforms(){
    const s=this.s,d=this.data;
    for(const p of d.platforms||[]){
      const w=p.x2-p.x1,cx=(p.x1+p.x2)/2;
      softShadow(s,cx,p.top+36,w*1.1,22,.55);
      if(!s.roomLedge({ledge:d.ledge},p)){for(const x of [p.x1+26,p.x2-26])stoneCorbel(s,x,p.top+28);stoneSlab(s,p.x1,p.top,w,22)}
    }
  }
  get q(){return questState(this.id)}
  done(flag){return zoneWorld(this.zoneId).solved.includes(flag)}
  /* 門與邊緣開不開：解過了，或這一區對他整個放行（區定義的 free，例如舊存檔已點亮） */
  opened(flag){return this.done(flag)||!!(typeof Castle!=="undefined"&&Castle.zone(this.zoneId)?.free?.())}
  get gateOpen(){return !!this.thing("gate")?.opened()}
  /* 房間資料裡的字可以是固定字串，也可以跟著進度變 */
  words(v){return typeof v==="function"?v(zoneWorld(this.zoneId),this):v}
  get puzzleOpen(){return !!this.data.solve&&!this.done(this.data.solve)}
  get fighting(){return this.phase==="fight"}
  get shield(){return false}
  get vulnerable(){return this.phase!=="scene"} /* 探索時也會受傷 */
  get locked(){return QuestUi.open||this.busy||this.phase==="scene"}
  get rooted(){return this.locked} /* 場景看這個停住走路與跳躍 */
  /* 進演出、切房前收掉進行中的招式與一鍵變身 */
  halt(stick){
    const s=this.s;resetBattleInput(true,stick);s.clearClassActions();
    if(s.autoForm)s.revertForm("auto");
    s.jumpBufferUntil=0;s.hero.setVelocityX(0);
  }
  later(ms,run){const ev=this.s.time.delayedCall(ms,()=>{if(this.s.quest===this&&!this._disposed)run()});this._timers.push(ev);return ev}
  thing(id){return this.things.find(t=>t.id===id)}
  availableMobs(defs=[],offset=0){
    return defs.map((m,i)=>({m,idx:i+offset})).filter(({m,idx})=>!m[3]?.off&&(!this.data.mobWhen||this.data.mobWhen(idx))&&(!castleOn()||Castle.canSpawnMob(this.key,idx)))
      .map(e=>e.m[2]&&castleOn()&&!Castle.eliteBack(this.key,e.idx)?{...e,m:Object.assign([...e.m],{2:false})}:e); /* off＝地圖編輯器刪掉的（編號照留） */
  }
  spawnRoomMobs(entries,appear,stayOnGround){
    if(!entries.length)return;
    const s=this.s;
    s.spawnMobs(entries.map(({m})=>m));
    const spawned=s.mobs.getChildren().slice(-entries.length);
    spawned.forEach((m,i)=>{
      m.setData({spawnIdx:entries[i].idx,stayOnGround});
      if(appear){
        m.setData("appearUntil",s.time.now+500);
        m.setAlpha(.35);s.tweens.add({targets:m,alpha:1,duration:500});
        s.fxDust(m.x,(entries[i].m[3]?.top??GROUND_Y)+2,1.2,.7);
      }
    });
  }
  /* v94 一波幾隻都行：一隻一隻找離原站位最近、彼此隔 120 的平地；這次放不下的記著，走開再補。
     有 NPC 的房先挑離 NPC 380 以上的位置；patrol 只在「解開過、再進來」時出現，而且離入口 300 以上 */
  spawnAfterMobs(appear){
    const s=this.s,wave=this.data.afterMobs;
    if(wave.patrol&&!this.reenteringAfterMobs){this.afterMobsDone=true;return}
    const entries=this.afterPending??this.availableMobs(wave.mobs,this.data.mobs?.length||0);
    const view=s.cameras.main.worldView,mobile=appear&&!isDesktop();
    const xHero=appear?s.hero.x:this.entry[0];
    const [lo,hi]=wave.range;
    const spots=new Set(wave.mobs.map(([x])=>x));
    for(let x=lo;x<=hi;x+=20)spots.add(x);
    const living=s.mobs.getChildren().filter(m=>m.body?.enable&&!m.getData("dead"));
    const npcs=this.things.filter(t=>/npc|keeper|mason/.test(t.type)).map(t=>t.x),crowds=x=>npcs.some(n=>Math.abs(x-n)<380)?1:0;
    const allowed=[...spots].filter(x=>{
      if(Math.abs(x-xHero)<(appear?280:180)||Math.abs(x-this.entry[0])<(wave.patrol?300:160))return false;
      if(wave.avoid?.some(post=>Math.abs(x-post)<180))return false;
      if(mobile&&(x<view.x+180||x>view.right-240))return false;
      if(living.some(m=>Math.abs(x-m.x)<105))return false;
      const [a,b]=this.groundSpan(x);
      return b-a>=450&&x>=a+48&&x<=b-48;
    });
    const taken=[],now=[],rest=[];
    for(const {m,idx} of entries){
      const x=allowed.filter(a=>taken.every(t=>Math.abs(a-t)>=120)).sort((a,b)=>crowds(a)-crowds(b)||Math.abs(a-m[0])-Math.abs(b-m[0]))[0];
      if(x===undefined){rest.push({m,idx});continue}
      taken.push(x);now.push({m:[x,...m.slice(1)],idx});
    }
    if(now.length){
      this.spawnRoomMobs(now,appear,true);
      if(appear&&!this.afterPending)this.say0("有怪物被驚動了！");
    }else if(entries.length)return;
    this.afterPending=rest.length?rest:null;
    this.afterMobsDone=!rest.length;
  }
  updateAfterMobs(time){
    const s=this.s;
    if(!this.data.afterMobs||this.afterMobsDone||!this.done(this.data.solve))return;
    if(this.locked||s.dead||s.fxFrozen||this.riding||this.puzzle?.host.running||this.giant?.busy||
      typeof Carry!=="undefined"&&Carry.busy()||
      this.data.afterMobs.ready?.(this)===false){
      this.afterMobsAt=null;return;
    }
    this.afterMobsAt??=time+(this.reenteringAfterMobs?0:600);
    if(time>=this.afterMobsAt)this.spawnAfterMobs(true);
  }
  updateEntryMobs(){
    if(!this.pendingEntryMobs?.length||this.locked||this.s.dead)return;
    const safe=({m:[x]})=>Math.abs(x-this.s.hero.x)>=300;
    const ready=this.pendingEntryMobs.filter(safe);
    if(!ready.length)return;
    this.pendingEntryMobs=this.pendingEntryMobs.filter(entry=>!safe(entry));
    this.spawnRoomMobs(ready,true,true);
  }
  /* 機關解開驚動怪物：打退了才開門（打過就記下來，不再出現） */
  ambush(now){ /* manual：房裡的演出自己決定什麼時候放怪（now） */
    const a=this.data.ambush;if(!a||a.manual&&!now||this.ambushOn||this.puzzleOpen||this.done(a.flag))return;
    this.lockAmbush(a);
  }
  /* 所有伏擊都走這裡（房間資料的、機關自己觸發的）：鎖住出口、放怪；清光後 update 解旗標 */
  lockAmbush(a){
    if(this.ambushOn||this.done(a.flag))return;
    this.ambushOn=true;this.ambushNow=a;this.waveNext=a.wave2||this.data.wave2||null;this.spawnAmbush(a.mobs,1000,!!a.lead);this.say0(a.say||ZONE_AMBUSH_SAY);
    /* v97 lead：怪現身後先站住這麼久，遠程職業看清楚再決定站哪裡 */
    if(a.lead)for(const m of this.s.mobs.getChildren().slice(-a.mobs.length))m.setData("lockUntil",this.s.time.now+a.lead);
  }
  /* 短演出：角色站定，演完回到探索 */
  cutscene(ms,run){this.phase="scene";this.halt(true);this.later(ms,()=>{this.phase=this.puzzleOpen?"puzzle":"explore";run?.()})}
  /* ---------- 場景 ---------- */
  buildScenery(reuseBg){
    const s=this.s,d=this.data;
    s.bgFore?.setVisible(false);
    if(s.textures.exists(d.bg)){
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      const under=d.bgBase??56,im=reuseBg||s.add.image(0,GROUND_Y+under,d.bg);
      /* 換房沿用同一張背景時也要重算：兩房寬度可能不同 */
      im.setOrigin(0,1).setPosition(0,GROUND_Y+under).setScrollFactor(1).setDepth(1.2);
      {
        const scroll=d.width+s.padL+s.padR-1170; /* 背景要鋪滿鏡頭走得到的整段 */
        if(d.bgTop){ /* 主幹與渡口的背景：上緣對齊畫面頂，圖上的地板線剛好是 GROUND_Y */
          im.setOrigin(0,0).setPosition(0,0).setScale(Math.max(1,1290/im.width));
          const over=im.displayWidth-1170,sf=scroll>0?Math.min(1,over/scroll):0;
          im.setScrollFactor(sf,0);im.x=s.padL?-s.padL*sf:-(over-sf*scroll)/2;
        }else{
          im.setScale(Math.max(1290/im.width,(GROUND_Y+under)/im.height));
          const over=im.displayWidth-1170;
          if(scroll>0){const sf=over/scroll;im.setScrollFactor(sf,0);im.x=-s.padL*sf}else im.x=-s.padL-over/2;
        }
      }
      if(d.rise)FieldRoom.backdrop(s,im,d);
      if(d.smallMap)im.setScrollFactor(im.scrollFactorX,0); /* 盤面房鏡頭會往上讓，背景釘在畫面上 */
      this._bgImg=im;
      /* v94 解謎房背景提亮一階：同一張圖再疊一層加色，按原本亮度等比例變亮（暗處仍暗、不泛灰）；機關與線路畫在上面，還是最亮 */
      if(d.safe&&!d.arena)s.add.image(im.x,im.y,d.bg).setOrigin(im.originX,im.originY).setScale(im.scaleX,im.scaleY)
        .setScrollFactor(im.scrollFactorX,im.scrollFactorY).setDepth(1.21).setBlendMode(Phaser.BlendModes.ADD).setAlpha(ZONE_BG_LIFT).setName("bg-lift");
    }else if(d.bg){
      /* 貼圖逾時／載入失敗備援：畫石牆底色，絕不出現空背景 */
      s.bgFar.setVisible(false);s.bgMid.setVisible(false);
      this._bgImg=s.add.rectangle((d.width+s.padR-s.padL)/2,270,Math.max(1290,d.width+s.padL+s.padR+400),560,0x16192e,1).setDepth(1.2);
      if(d.smallMap)this._bgImg.setScrollFactor(1,0);
    }
    for(const {from,to} of d.gaps||[])for(const im of stonePit(s,from,to))im.setDepth(2.2);
  }
  plate(x,y,text){
    const t=this.s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:"19px",fontStyle:"bold",color:"#fff4d6",stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2);
    this.plates.push({t,x,y0:y});return t;
  }
  /* 水滴、月亮、鐘：三條路各一個圖案 */
  emblem(x,y,kind,lit){
    const g=this.s.add.graphics({x,y}).setDepth(9);
    g.fillStyle(0x0d1230,.92).fillCircle(0,0,19);g.lineStyle(2.5,lit?0xf3d27a:0x8a90ad,1).strokeCircle(0,0,19);
    this.drawIcon(g,kind,0,0,1,lit?{drop:0x6fd0ff,moon:0xffd27a,bell:0xffe27a}[kind]:0x9aa2bc);
    return g;
  }
  drawIcon(g,kind,x,y,k,color){
    g.fillStyle(color,1);
    if(kind==="drop")g.fillCircle(x,y+3*k,7*k).fillTriangle(x-6.4*k,y+.4*k,x+6.4*k,y+.4*k,x,y-12*k);
    else if(kind==="moon"){ /* 弦月：外弧減內弧 */
      const pts=[];for(let a=60;a<=300;a+=20)pts.push({x:x+Math.cos(a*Math.PI/180)*10*k+2*k,y:y+Math.sin(a*Math.PI/180)*10*k});
      for(let a=280;a>=80;a-=20)pts.push({x:x+Math.cos(a*Math.PI/180)*8*k+6*k,y:y+Math.sin(a*Math.PI/180)*8.6*k});g.fillPoints(pts,true)}
    else g.fillRoundedRect(x-7*k,y-8*k,14*k,14*k,{tl:7*k,tr:7*k,bl:0,br:0}).fillRect(x-10*k,y+5*k,20*k,3*k).fillCircle(x,y+11*k,2.6*k);
  }
  addFloor(from,to){
    const s=this.s,x=(from+to)/2,g=s.add.zone(x,GROUND_Y+35,to-from,70);
    s.physics.add.existing(g,true);g.body.setSize(to-from,70);g.body.reset(x,GROUND_Y+35);s.grounds.push(g);
    (this.floors||=[]).push([from,to]);
  }
  /* ---------- 右上角小地圖：亮框＝目前在哪，實心＝去過 ---------- */
  buildMap(){
    this.mapG=this.s.add.graphics().setScrollFactor(0).setDepth(49);
    this.mapT=this.s.add.text(0,0,"",{fontFamily:FLOAT_FONT,fontSize:"15px",fontStyle:"bold",color:"#fff4d6",stroke:"#05060f",strokeThickness:4}).setOrigin(.5,0).setScrollFactor(0).setDepth(49.1);
    this.goalT=this.s.add.text(585,66,"",{fontFamily:FLOAT_FONT,fontSize:"20px",fontStyle:"bold",color:"#ffe694",stroke:"#05060f",strokeThickness:5}).setOrigin(.5,0).setScrollFactor(0).setDepth(49.1);
    this.goalBand=this.s.add.image(585,66,goalBandTex(this.s)).setOrigin(.5,0).setScrollFactor(0).setDepth(49).setVisible(false);
    this.drawMap();
  }
  /* 目標字的襯底跟著字走：字收起來、淡掉、換行，襯底一起 */
  bandGoal(){
    const g=this.goalT,b=this.goalBand;if(!b)return;
    const on=g.visible&&!!g.text&&g.alpha>.02;b.setVisible(on);
    if(on)b.setPosition(g.x,g.y-3).setDisplaySize(g.width+150,g.height+6).setAlpha(g.alpha);
  }
  /* 手機的版面放不下上方目標列，改寫在提示框下面正中間：兩邊的門、圖示和按鈕都不會被壓到 */
  drawGoal(){
    const tip=$("tutorialMsg"),said=tip.textContent;
    if(this.data?.safe){ /* 盤面房：目標寫在提示框裡（樣式在 style.css），不另外蓋在盤面上 */
      const text=this.goal();if(tip.dataset.goal!==text)tip.dataset.goal=text;
      if(this.shownGoal!==""){this.shownGoal="";this.goalT.setText("")}
      return;
    }
    if(said!==this.saidTip){ /* 手機的提示常折成兩三行：目標讓到提示框下面，不被蓋住 */
      this.saidTip=said;const c=this.s.game.canvas.getBoundingClientRect(),b=tip.getBoundingClientRect();
      this.goalT.y=b.height&&c.height&&b.top-c.top<c.height/2?Math.max(66,Math.ceil((b.bottom-c.top)*540/c.height)+2):66;
    }
    const text=this.goal(),el=$("hudGoal");if(text===this.shownGoal)return;
    this.shownGoal=text;this.goalT.setText(!el||getComputedStyle(el).display==="none"?text:"");
  }
  /* 手機站上高台，頭和頭上的符號會頂到上方提示框：提示框改到腳下那條地板帶（樣式在 style.css），壓到人的目標字先收起來 */
  makeRoom(b){
    if(this.data?.safe)return; /* 盤面房的提示幾秒就收起來，不用搬到腳下（腳下是把手） */
    const high=b.bottom<240;
    if(high!==this.heroHigh){this.heroHigh=high;document.body.classList.toggle("hero-high",high);this.saidTip=null}
    /* 看的是頭和頭上符號跟那行字有沒有真的疊在一起（腳不必很高：站在門台上符號就頂到了） */
    const s=this.s,cam=s.cameras.main,g=this.goalT,m=s.heroMark,
      top=Math.min(b.top-10,m?.kind?m.im.y-m.im.displayHeight:Infinity)-cam.scrollY;
    const near=Math.abs(s.hero.x-cam.scrollX-585)<g.width/2+30&&top<g.y+g.height&&b.bottom-cam.scrollY>g.y;
    g.setAlpha(near?0:1);this.bandGoal();
  }
  /* 手機：寬房的鏡頭停在房尾時，拉桿或名牌會轉到左下搖桿底下（鏡頭再怎麼限制都會有一支在那裡）。
     沒在按搖桿時讓搖桿淡下去，看得見底下有什麼 */
  yieldStick(time){
    if(isDesktop()||time<(this.stickAt||0))return;this.stickAt=time+150;
    const base=$("joyBase");if(!base)return;
    const view=this.s.cameras.main.worldView,c=this.s.game.canvas.getBoundingClientRect(),b=base.getBoundingClientRect(),k=c.width/1170,m=c.height/540;
    document.body.classList.toggle("stick-yield",this.things.some(t=>{
      if(!t.use)return false;
      const x=c.left+(t.x-view.x)*k,y=c.top+((t.base??GROUND_Y)-40-view.y)*m;
      return x>b.left-20&&x<b.right+20&&y>b.top-20&&y<b.bottom+20;
    }));
  }
  nodeOf(key){return ZONES.rooms[key]?.node??key}
  get mapTitle(){
    const z=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    const names=z?.names&&Object.keys(z.names).length?z.names:ZONES.names;
    const node=this.nodeOf(this.key),part=Object.keys(ZONES.rooms).filter(k=>this.nodeOf(k)===node);
    return part.length>1?(names[node]||this.data.name)+" "+(part.indexOf(this.key)+1)+"/"+part.length:this.data.name;
  }
  /* 盤面房的高台貼著畫面頂：站上去鏡頭往上讓一點，人不鑽到血條和按鈕底下（最多讓到地面貼著畫面下緣） */
  liftView(dt){
    if(!this.data.smallMap)return;
    const s=this.s,b=s.hero.body;
    if(b.blocked.down||b.touching.down)this.standY=b.bottom;
    const want=Math.max(-ZONE_LIFT.max,Math.min(0,(this.standY??GROUND_Y)-ZONE_LIFT.feet)),now=this.lift||0;
    if(want===now)return;
    this.lift=Math.abs(want-now)<.5?want:now+(want-now)*Math.min(1,dt/160);
    s.cameras.main.setBounds(-s.padL,this.lift,s.worldW+s.padL+s.padR,540); /* 邊界高度剛好一個畫面，鏡頭就停在 lift */
  }
  /* 人站上右上高台、飛到小地圖底下時，小地圖慢慢淡掉，看得見人 */
  fadeMap(dt=16){
    if(!this.mapG)return;
    const small=!!this.data.smallMap,s=this.s,cam=s.cameras.main,a=this.mapArea||ZONE_MAP,x=s.hero.x-cam.scrollX,top=s.hero.body.bottom-cam.scrollY-(small?170:140);
    const want=x+50>a.x&&top<a.bottom?.2:small?.8:1,now=this.mapG.alpha,k=Math.abs(want-now)<.02?want:now+(want-now)*Math.min(1,dt/90);
    if(k!==now){this.mapG.setAlpha(k);this.mapT.setAlpha(k)}
  }
  drawMap(){ /* Y 要讓開右上角的地圖、裝備、選單鈕（手機上鈕比較大） */
    /* 有盤面的房：小地圖整塊縮成右上角的小圖示、收掉房名，不蓋到盤面右上的機關；一般房照原樣 */
    const small=!!(this.data.smallMap||this.data.things?.some(t=>t.type==="puzzle")),k=small?.42:1;
    const dx=this.mapDx=SafeArea.shiftLeft(this.s.game,1150); /* 右邊有瀏海的手機：整塊往左讓 */
    this.mapG.setScale(k).setPosition(1150*(1-k)-dx,96*(1-k)).setAlpha(small?.8:1);this.mapT.setVisible(!small);
    this.mapArea=small||dx?{x:1150-(1150-ZONE_MAP.x)*k-(small?4:0)-dx,top:ZONE_MAP.top,bottom:ZONE_MAP.top+(ZONE_MAP.bottom-ZONE_MAP.top)*k+(small?4:0)}:ZONE_MAP; /* 名牌要讓開的範圍跟著縮 */
    if(typeof CastleMap!=="undefined"&&CastleMap.active()){CastleMap.drawMini(this);return} /* v84 跟大地圖同一份資料 */
    const z=typeof Castle!=="undefined"?Castle.zone(this.zoneId):null;
    const mapData=z?.map&&Object.keys(z.map).length?z.map:ZONES.map;
    const links=z?.links?.length?z.links:ZONES.links;
    const icons=z?.icons&&Object.keys(z.icons).length?z.icons:ZONES.icons;
    const g=this.mapG.clear(),w=zoneWorld(this.zoneId),X=986,Y=114,cell=([c,r])=>[X+c*46,Y+r*26];
    g.fillStyle(0x070a1c,.74).fillRoundedRect(X-24,Y-18,188,110,9);g.lineStyle(1.5,0xc9a227,.7).strokeRoundedRect(X-24,Y-18,188,110,9);
    g.lineStyle(2,0x6c7398,.8);for(const [a,b] of links){if(!mapData[a]||!mapData[b])continue;const [x1,y1]=cell(mapData[a]),[x2,y2]=cell(mapData[b]);g.lineBetween(x1,y1,x2,y2)}
    for(const id in mapData){
      const [x,y]=cell(mapData[id]),here=id===this.nodeOf(this.key),seen=w.seen.some(k=>this.nodeOf(k)===id);
      g.fillStyle(here?0xf3d27a:seen?0x4a63a8:0x171c36,1).fillRoundedRect(x-17,y-10,34,20,4);
      g.lineStyle(here?2.5:1.2,here?0xfff4d6:0x8a93b8,1).strokeRoundedRect(x-17,y-10,34,20,4);
      const icon=icons[id];
      if(icon)this.drawIcon(g,icon,x,y,.62,w.keys.includes(icon)?0xffe27a:here?0x3a1d08:0xc8cde4);
    }
    this.mapT.setText(this.mapTitle).setPosition(X+70-dx,Y+66);
  }
  /* 霧牆與高處出口鎖牆：
     - 水平開口（left／right）：未開放＝邊緣整面實心霧牆；機關、伏擊等條件擋著＝落下的鐵柵（barrier.js）。
     - 垂直開口（up／down）：不可在房內切出整面牆（會把房間切成兩半），只記錄開口位置／尺寸的霧狀態並攔截觸發。 */
  buildOpenWalls(){
    this.fogWalls=[];
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return;
    const s=this.s,w=this.data.width||1170,ops=Castle.openings(this.key);
    for(const op of ops){
      const vertical=op.dir==="up"||op.dir==="down";
      if(Passage.isPass(op))continue; /* 缺口與升降籠：擋路物（鐵柵、鐵板）由 passage.js 畫 */
      const toZone=op.to?Castle.zoneOf(op.to):op.zone; /* 沒有 to＝那一區還沒做好：路口看得到，霧一直在 */
      if(toZone&&toZone!==this.zoneId&&!op.grate){
        const fx=vertical?(op.x??w/2):(op.dir==="right"?w-16:16);
        const fw=vertical?(op.w||90):36;
        const fh=vertical?(op.h||110):op.band?op.band[1]-op.band[0]:GROUND_Y; /* band＝[上,下]：霧只擋這一段高度 */
        const fy=vertical?(op.y??GROUND_Y)-fh/2:op.band?op.band[0]+fh/2:GROUND_Y/2;
        const fog={id:op.id,dir:op.dir,x:fx,y:op.y??GROUND_Y,w:fw,h:fh,zoneId:toZone,vertical,band:vertical?null:op.band||null,
          reason:()=>!op.to?op.needMsg||"這條路還在整修。":Castle.gateStatus(toZone).reason||op.needMsg,
          active:()=>!op.to||!Castle.gateStatus(toZone).open||!!(op.ready&&!op.ready()), /* ready：對面那一區還沒走到這裡 */
          sprite:null};
        fog.sprite=typeof CastleMap!=="undefined"?CastleMap.fogSprite(s,fog):s.add.rectangle(fx,fy,fw,fh,0x8ea4d8,.38).setDepth(7.6);
        this.fogWalls.push(fog);
        if(!vertical)this.walls.push({x:fx,half:18,solid:true,isFog:true,fog,on:op.band?()=>fog.active()&&s.hero.body.bottom>op.band[0]&&s.hero.body.bottom<op.band[1]+40:fog.active});
      }
      /* 垂直開口還是舊式樓梯／豎井的：站到跟前按上就走（v93 不畫箭頭、不冒驚嘆號） */
      if(vertical&&op.to&&op.kind!=="door"&&Number.isFinite(op.x)){ /* 還沒做好的上下路口只有霧牆，按上由霧牆說原因 */
        this.things.push({id:op.id,type:"passage",x:op.x,base:op.y??GROUND_Y,r:(op.w||90)/2,def:op,
          mark:()=>"",use:()=>this.takeOpening(op)});
      }
    }
    this.syncFogWalls();
  }
  syncGates(){for(const t of this.things)t.syncGates?.()} /* 老師開關改變時，零件自己更新門牌 */
  syncFogWalls(){
    for(const fog of this.fogWalls||[]){
      const on=fog.active();
      if(typeof CastleMap!=="undefined")CastleMap.setFog(this,fog,on);else fog.sprite?.setVisible?.(on);
    }
  }
  /* 路口過不去時講的話：機關解了、只剩怪物守著，就叫人打怪 */
  needText(op){
    const base=(op.need||"").replace(/-fight$/,"");
    return base!==op.need&&this.done(base)?"怪物守著門，先把牠們打退。":op.needMsg||"機關還沒解開，石門後面的路不通。";
  }
  /* ---------- 井口、樓梯、梯子、升降台 ---------- */
  openingById(id){return Castle.openings(this.key).find(o=>o.id===id)}
  blockReason(op){return Passage.why(this,op)}
  /* pad＝升降台的圖：人跟平台一起移出畫面再換房 */
  takeOpening(op,pad){
    if(!op||this.busy||this.phase==="scene")return false;
    if(this.ambushOn){this.say0("怪物守著路，先把牠們打退。");return false}
    const why=this.blockReason(op);if(why){this.say0(why);return false}
    if(!pad)return Zones.edgeGo(this,op.to,op.dir,op);
    const s=this.s,h=s.hero,cam=s.cameras.main,y0=h.y,p0=pad.y,up=op.dir==="up";
    this.phase="scene";this.halt();h.setPosition(pad.x,y0);h.body.enable=false;playCue("prop-stamp",.8);
    s.tweens.add({targets:[h,pad],y:up?"-=360":"+=130",duration:750,ease:"Sine.easeIn",onComplete:()=>{
      if(s.quest!==this||this._disposed)return;
      h.body.enable=true;h.setPosition(pad.x,y0);s.syncHeroBody();pad.y=p0;this.lastX=pad.x;this.phase=this.puzzleOpen?"puzzle":"explore";
      Zones.edgeGo(this,op.to,op.dir,op);cam.fadeIn(220,5,6,20);
    }});
    this.later(470,()=>cam.fadeOut(260,5,6,20));
    return true;
  }
  /* ---------- 互動 ---------- */
  near(){
    const h=this.s.hero;if(!h||this.locked||this.s.dead)return null;
    const gap=t=>Math.abs(t.x-h.x),ok=t=>t.use&&gap(t)<=t.r&&this.onLevel(t);
    const fog=typeof CastleMap!=="undefined"?CastleMap.fogThings(this):[]; /* v84 霧牆前按上看原因 */
    return [...this.things,...fog].filter(ok).sort((a,b)=>gap(a)-gap(b))[0]||null;
  }
  /* 腳在那一層的上下（跳起來一點點還算）；隔著中台按不到、敲不到 */
  onLevel(t){const foot=this.s.hero.body.bottom;return foot<=t.base+14&&foot>t.base-(t.above||90)} /* 吊在半空的東西（above）跳起來打也算 */
  markKind(t){return t.mark?t.mark():"seen"}
  fresh(t){return this.markKind(t)==="new"}
  use(t){t.use()}
  /* 敲與按上共用：0.45 秒內同一個機關不重複觸發 */
  trigger(t,by){
    const now=this.s.time.now;
    if(this.phase==="scene"||now<(t.readyAt||0))return false;
    t.readyAt=now+ZONE_COOL;t.act(by);return true;
  }
  /* 可以敲的機關放進攻擊的碰撞表，揮武器和法球才碰得到 */
  hitBoxes(bodies){for(const t of this.things)if(t.box)bodies.set(t,t.box)}
  /* 只有普通攻擊算數：大絕、反傷、迴旋回程、裝備附傷都不會動到機關；同一次攻擊只算一次 */
  strike(hit,touches){
    if(hit.spell||hit.impact==="throwBack"||hit.impact==="proc")return;
    const seq=hit.seq??this.s.atkSeq,h=this.s.hero; /* 出手時就記好 seq，飛到一半接下一招也不會算錯 */
    for(const t of this.things){
      if(!t.box||t.seq===seq||!touches(t))continue;
      if(!t.remote&&(Math.abs(t.x-h.x)>ZONE_REACH||!this.onLevel(t)||this.blocked(h.x,t.x)))continue;
      t.seq=seq;
      if(this.trigger(t,"hit"))this.s.fxSpark(t.x,t.y,1,0xffe2a0);
    }
  }
  say(name,face,lines,done){this.halt();QuestUi.say("npc",lines,done,{talk:{npc:name},scene:{bossFace:face},art:ZONE_ART})}
  say0(text){showTip($("tutorialMsg"),text,true)} /* 不打斷操作的一句話 */
  /* 一間房分好幾段：提示帶 when 的，只在那一段講；解完的那一段不重播。level＝在 data.hints 裡的第幾句（從 1 算） */
  liveHint(level){const h=this.data.hints[level-1];return !!h&&(!h.when||h.when(this))}
  nextHint(){const i=this.data.hints.findIndex((h,i)=>i>=this.hint&&this.liveHint(i+1));return i+1}
  askKeeper(){
    const lines=this.puzzleOpen?null:this.words(this.data.keeperTalk);
    if(lines){this.say("老守門人","assets/hd72/face-keeper.webp",lines);return}
    let level=this.nextHint();for(let i=this.data.hints.length;!level&&i>0;i--)if(this.liveHint(i))level=i; /* 都聽過了：再講一次眼前這一段的最後一句 */
    this.say("老守門人","assets/hd72/face-keeper.webp",[this.hintText(this.data.hints[level-1])],()=>this.showHint(level));
  }
  /* 提示計時只有走到這次進房沒見過的盤面才歸零：來回扳同一支、換樓層都不算 */
  progress(sig){const seen=this.boards||(this.boards=new Set());if(!seen.has(sig)){seen.add(sig);this.idle=0}}
  /* 提示的話：now 可以照手上的狀況換一句 */
  hintText(h){
    if(this.puzzleOpen&&this.things.some(t=>t.tangled?.()))return "東西擺亂了。按右上角的「重置」，從頭來比較快。";
    return h.now?.(this)||h.text;
  }
  /* 提示三段：一句白話 → 要用的東西發金光 → 機關自己示範 */
  showHint(level){
    const h=this.data.hints[level-1];if(!h||!this.puzzleOpen)return;
    if(level>this.hint){const log=this.logOf(this.data.solve);log.hints++;save()}
    this.hint=Math.max(this.hint,level);this.demoAt=0;
    this.say0((this.data.hintBy||"守門人")+"："+this.hintText(h));playCue("npc-talk");
  }
  logOf(id){const w=zoneWorld(this.zoneId);return w.log[id]||(w.log[id]={tries:0,hints:0})}
  tried(flag){if(!this.done(flag))this.logOf(flag).tries++} /* 嘗試不算進展：亂敲的人一樣等得到提示 */
  solve(flag){
    if(this.done(flag))return;
    zoneWorld(this.zoneId).solved.push(flag);save(true);this.idle=0;this.hint=0;
    playCue("quiz-ok");this.impact(90);
    for(const t of this.things)t.solved?.(flag);
    if(this.phase==="puzzle"&&!this.puzzleOpen){this.phase="explore";this.say0(this.data.doneText)}
    if(flag===this.data.solve&&this.data.ambush)this.later(1100,()=>this.ambush());
  }
  /* 重要時刻：短停一下，整個畫面亮一下（跟聲音同一刻） */
  impact(ms){
    const s=this.s;s.fxHitstop(ms);if(s.fxReduced)return;
    const f=s.add.rectangle(585,270,1400,540,0xffe2a0,.26).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(0).setDepth(30);
    s.tweens.add({targets:f,alpha:0,duration:320,onComplete:()=>f.destroy()});
  }
  /* 鑰匙與捷徑：之後三區拿到鑰匙時呼叫 */
  giveKey(key,short){
    const w=zoneWorld(this.zoneId);if(!w.keys.includes(key))w.keys.push(key);if(short&&!w.short.includes(short))w.short.push(short);save(true);
    const s=this.s,h=s.hero;playCue("loot-get");this.impact(130);s.fxPillar(h.x,1.2);
    if(s.textures.exists("z-key-"+key)){const im=zoneImg(s,"z-key-"+key,h.x,h.y-150,78,13);s.tweens.add({targets:im,y:im.y-50,alpha:0,delay:700,duration:700,onComplete:()=>im.destroy()})}
    this.thing("gate")?.keys();this.drawMap();
  }
  go(to,at){
    if(this.busy)return false;
    /* 淡出前先查老師開關；未開放絕不淡出黑畫面 */
    if(to&&to!=="rest"&&typeof Castle!=="undefined"){
      const toZone=Castle.zoneOf(to);
      if(toZone&&!Castle.isOpen(toZone)){this.say0(Castle.gateStatus(toZone).reason);return false}
      /* v92 保底：通往這一房的開口全都要能力動作時，零件自己呼叫 go 也過不去 */
      const all=Castle.openings(this.key).filter(o=>o.to===to),exact=all.filter(o=>o.at===at);
      const no=(exact.length?exact:all).map(o=>Passage.why(this,o)).find(Boolean); /* 同一房有幾個入口：照要走的那一個查，認不出是哪一個就全部都要過得去 */
      if(no){this.say0(no);return false}
    }
    const s=this.s,cam=s.cameras.main;this.busy=true;this.phase="scene";this.halt();
    cam.once("camerafadeoutcomplete",()=>{
      if(s.quest!==this)return;
      if(Zones.enter(to,at,{hp:s.hp,mana:s.mana,walked:true})===false){
        this.busy=false;this.phase=this.puzzleOpen?"puzzle":"explore";cam.fadeIn(120,5,6,20);
      }
    });
    cam.fadeOut(180,5,6,20);
    return true;
  }
  /* v84 多形態開口檢查（左右邊緣、上下樓梯／豎井／升降台、ability 能力閘、單向捷徑、老師霧牆、伏擊鎖） */
  checkEdge(time,dt,axis){
    this.routeStep(); /* v92 場景在狼衝收尾的同一格先問出口：動作先記下來 */
    if(typeof CASTLE==="undefined"||!CASTLE.on||typeof Castle==="undefined")return false;
    if(this.passage&&Passage.tick(this,time,dt))return true;
    if(this.busy||this.locked||this.s.dead||time<this.s.hurtUntil||time<this.edgeLockUntil){
      this.edgeDwell=0;this.edgeDir=null;return false;
    }
    const ops=Castle.openings(this.key);if(!ops.length)return false;
    const s=this.s,x=s.hero.x,y=s.hero.body.bottom,m=CASTLE.edgeMargin,w=s.worldW;
    /* 往上：站著按「進門」鍵走頭上符號那一套（tryEnterDoor，樓梯也是一樣可按的東西）；這裡接飛行中（按上或上升）和手機推搖桿。
       站著時手上抱著東西、或頭上符號指的是別樣東西，往上就歸那樣東西，不被旁邊的樓梯帶走 */
    const upPressed=(s.flying&&(KeyInput.isDown("door")||KeyInput.isDown("jump")||BattleInput.jump))||(BattleInput.axisY<-.45);
    const taken=op=>{if(s.flying)return false;const p=this.near();return !!(s.carrying||p&&p.id!==op.id)};
    const downPressed=KeyInput.isDown("down")||(BattleInput.axisY>.45);
    let hit=null;
    for(const op of ops){
      if(op.kind==="door"||!op.to||Passage.isPass(op))continue;
      /* 同一側有高低兩個出口才用高度分辨；只有一個出口時照舊不看高度 */
      const level=!Number.isFinite(op.y)||Math.abs(y-op.y)<52||!ops.some(o=>o!==op&&o.dir===op.dir&&o.kind!=="door"&&!Passage.isPass(o));
      const inEdge=(op.dir==="right"&&level&&x>=w-m&&(axis>.1||s.hero.body.velocity.x>10||s.autoForm?.face>0))
        ||(op.dir==="left"&&level&&x<=m&&(axis<-.1||s.hero.body.velocity.x<-10||s.autoForm?.face<0))
        ||((op.dir==="up"||op.dir==="down")&&Number.isFinite(op.x)&&Math.abs(x-op.x)<=(op.w||90)/2&&Math.abs(y-(op.y??GROUND_Y))<52&&(op.dir==="up"?upPressed&&!taken(op):downPressed));
      if(!inEdge)continue;
      const why=Passage.why(this,op);
      if(why){
        if(time-this.toldAt>1200){this.toldAt=time;this.say0(why)}
        continue;
      }
      if(op.needRoute&&op.kind==="stair"&&s.flying){ /* 飛著經過樓梯：往上往下是在調整高度，不是要上樓 */
        if(time-this.toldAt>1200){this.toldAt=time;this.say0("先變回人形，再走這條路。")}
        continue;
      }
      hit=op;break;
    }
    if(!hit){this.edgeDwell=0;this.edgeDir=null;return false}
    if(hit.dir==="up"||hit.dir==="down"){this.edgeDwell=0;this.edgeDir=null;return Zones.edgeGo(this,hit.to,hit.dir,hit)}
    if(this.edgeDir!==hit.dir){this.edgeDir=hit.dir;this.edgeDwell=dt}
    else this.edgeDwell+=dt;
    if(this.edgeDwell<CASTLE.edgeBufferMs&&!s.autoForm?.atExit)return false; /* 全速撞到開著的出口：不等那 60ms */
    this.edgeDwell=0;this.edgeDir=null;
    return Zones.edgeGo(this,hit.to,hit.dir,hit);
  }
  /* 全速狼衝頂到房間邊時問一聲：這一側、這個高度有沒有現在走得過的出口。有就不反彈，交給 checkEdge 換房 */
  dashExit(face){
    if(typeof CASTLE==="undefined"||!CASTLE.on||this.busy||QuestUi.open||this.s.dead||!["explore","puzzle"].includes(this.phase))return false;
    const ops=Castle.openings(this.key),dir=face>0?"right":"left",foot=this.s.hero.body.bottom;
    const side=o=>o.kind!=="door"&&!Passage.isPass(o);
    return ops.some(op=>side(op)&&op.to&&op.dir===dir&&!Passage.why(this,op)
      &&(!Number.isFinite(op.y)||Math.abs(foot-op.y)<52||!ops.some(o=>o!==op&&o.dir===op.dir&&side(o))));
  }
  /* ---------- v92 能力石座與能力障礙 ---------- */
  needOf(spec){const n=spec?.needRoute;return (typeof n==="function"?n(zoneWorld(this.zoneId),this):n)||""}
  /* 門、開口、寶箱共用的同一個判斷：空字串＝過得去。自己沒寫 needRoute 的門，看通往同一房的開口有沒有寫 */
  routeBlock(spec){
    if(!spec)return "";
    let id=this.needOf(spec);
    if(!id&&spec.type==="door"&&typeof spec.to==="string"&&typeof Castle!=="undefined"){
      const ops=Castle.openings(this.key).filter(o=>o.to===spec.to);
      if(ops.length&&ops.every(o=>this.needOf(o)))id=this.needOf(ops[0]);
    }
    return id?this.routeReason(id):"";
  }
  routeDone(id){return !!this.route&&this.route.def.id===id&&this.route.done}
  /* 只能由 routeStep 的實際移動判定呼叫 */
  completeRoute(id){
    const r=this.route;if(!r||r.def.id!==id||r.done)return false;
    r.done=true;r.armed=false;r.air=false;
    playCue("quiz-ok",1.2);this.routeArt?.done(true);
    r.def.onDone?.(this);
    if(r.def.doneText)this.say0(r.def.doneText);
    return true;
  }
  resetRoute(){
    const r=this.route;if(!r)return;
    const was=r.done;r.done=false;r.armed=false;r.air=false;this.routeForget();
    if(was)this.routeArt?.done(false);
  }
  routeForget(){const r=this.route;if(r){r.px=r.py=undefined;r.form="";r.hp=undefined;r.armed=false;r.air=false}}
  routeReason(id){
    const r=this.route;
    if(!r||r.def.id!==id)return "這裡要有對的能力才過得去。";
    if(r.done)return "";
    const d=r.def,kind=ABILITY_KIND[d.kind],see=d.reason||kind.see;
    return see+(abilityUsable(d.key)?(d.how||kind.how(d.key)):"還沒有「"+ABILITY_INFO[d.key].name+"」。"+(d.where||""));
  }
  /* 二段跳真的觸發（game.js airJump 呼叫）。不看 airJumped：霧也會改那個值 */
  onAirJump(){
    if(this.firstTry===false&&abilityHeld(this.data.abilityPickup.first))this.firstTry=true;
    const r=this.route;if(r&&r.def.kind==="doubleJump"&&!r.done&&this.s.form==="人")r.air=true;
  }
  /* 這一房的石座現在要給什麼（目標文字用） */
  pickupGoal(){
    const p=this.data.abilityPickup,first=p.first&&!abilityHeld(p.first);
    return p.first&&!first&&this.firstTry===false?"目標：跳到空中，再跳一次":"目標：到石座拿"+ABILITY_INFO[first?p.first:p.key].name;
  }
  /* 老師把能力放回石座：完成紀錄清掉；人正卡在牆裡就退回入口 */
  onAbilityReturned(key){
    const r=this.route;if(!r||r.def.key!==key)return;
    const inside=this.routeInside(this.s.hero.x);this.resetRoute();
    if(inside||this.routeHigh(this.s.hero.x,this.s.hero.body.bottom))this.routeRetreat();
  }
  buildAbility(){
    const data=this.data,def=data.abilityRoute;
    this.route=null;this.routeArt=null;this._artSwaps=[];
    if(def){
      const dir=Math.sign(def.toX-def.fromX)||1,block=def.block??(def.kind==="crawl"||def.kind==="mist");
      const d={...def,dir,block,safeBefore:def.safeBefore??def.fromX-dir*70,safeAfter:def.safeAfter??def.toX+dir*70};
      this.route={def:d,done:false,armed:false,air:false,form:""};
      this.routeArt=this.buildRouteArt(d);
    }
    const p=data.abilityPickup;
    if(p){
      const add=o=>{const d={base:GROUND_Y,...p,...o,type:"pedestal"};d.id="ability-"+d.key;
        this.things.push(Object.assign(ZONE_PARTS.pedestal(this,d),{id:d.id,type:d.type,x:d.x,base:d.base,def:d}))};
      /* v95 先後順序（使用者 2026-12-31：二段跳一定要比蝙蝠先拿到）：還沒有 first 的人，同一座石座先給 first，
         當場用一次以後才升起原本的道具。不管老師先開哪一區都一樣 */
      if(p.first&&!abilityHeld(p.first)){
        this.firstTry=false;
        add({key:p.first,teachMore:"試一次，石座會再升起來。"});
        add({ready:room=>(!p.ready||p.ready(room))&&abilityHeld(p.first)&&room.firstTry,riseText:p.nextText||"石座又升起來了！"});
      }else add();
    }
  }
  abilityArtSwap(from,to){this._artSwaps.push([from,to])}
  /* 能力牆（只有 block 的爬行、化霧）：做完或本來就是對的型態時沒有這道牆 */
  routeBarrier(){
    const r=this.route;if(!r||!r.def.block||r.done||this.routeFits(this.s.form))return null;
    return {x:r.def.fromX,dir:r.def.dir};
  }
  /* 這個型態、這個高度過不過得了（型態以外：狼要貼地，霧有高度缺口時要飄得夠高） */
  routeFits(form){
    const d=this.route.def,info=ABILITY_INFO[d.key],foot=this.s.hero.body.bottom;
    if(form!==info.form)return false;
    if(d.kind==="crawl")return foot>=(d.base??GROUND_Y)-24;
    if(d.kind==="mist"&&Number.isFinite(d.top))return foot<=d.top+14; /* 放開就停在空中會輕輕浮動，留一點寬容 */
    return true;
  }
  routeBumped(){
    const s=this.s,now=s.time.now;
    if(now-this.toldAt<1200)return;this.toldAt=now;this.say0(this.routeReason(this.route.def.id));
  }
  routeInside(x){
    const r=this.route;if(!r||!r.def.block)return false;
    return x>Math.min(r.def.fromX,r.def.toX)&&x<Math.max(r.def.fromX,r.def.toX);
  }
  routeHigh(x,foot){
    const r=this.route;if(!r||r.def.block||!Number.isFinite(r.def.top)||r.def.kind==="crawl")return false;
    const lo=Math.min(r.def.fromX,r.def.toX)-60,hi=Math.max(r.def.fromX,r.def.toX)+60;
    return foot<=r.def.top+40&&x>=lo&&x<=hi;
  }
  routeCeiling(x){const r=this.route;return !!r&&r.def.block&&r.def.kind==="crawl"&&!r.done&&this.s.form==="狼"&&this.routeInside(x)}
  /* 回到能力牆前面最近的合法地面；解題與伏擊紀錄不動 */
  routeRetreat(){
    const s=this.s;
    if(s.form!=="人")s.revertForm("death"); /* death＝不進冷卻：馬上能再試 */
    this.place(zoneSafeX(this.data,this.route.def.safeBefore),GROUND_Y);s.fxPillar(s.hero.x,.7);
  }
  /* 這個落點能不能用：不行回傳安全的 x */
  unsafeSpot(x,y){
    const r=this.route;if(!r)return null;
    return this.routeInside(x)||this.routeHigh(x,y)?zoneSafeX(this.data,r.def.safeBefore):null;
  }
  safeEntry(){
    const s=this.s,safe=this.unsafeSpot(...this.entry);if(safe===null)return;
    this.entry=[safe,GROUND_Y];this.safe=this.entry;this.lastX=safe;
    s.hero.setPosition(safe,GROUND_Y);s.hero.setVelocity(0,0);s.syncHeroBody();
  }
  /* 前後兩次位置的跨越判定。一格裡狼衝可能先跨過出口、再變回人形，所以那一段仍算原本的型態 */
  routeStep(){
    const r=this.route,s=this.s,b=s.hero?.body;if(!r||!b)return;
    const x=s.hero.x,y=b.bottom,px=r.px??x,py=r.py??y,was=r.form,hurt=r.hp!==undefined&&s.hp<r.hp;
    r.px=x;r.py=y;r.form=s.form;r.hp=s.hp;
    if(r.done)return;
    if(this.busy||this.phase==="scene")return;
    if(s.dead){r.armed=r.air=false;return}
    const d=r.def,need=ABILITY_INFO[d.key].form,form=s.form==="人"&&was===need?was:s.form;
    if(d.kind==="fly"){
      if(form===need&&!hurt&&abilitySwept(px,py,x,y,Math.min(d.fromX,d.toX),Math.max(d.fromX,d.toX),d.top+8))this.completeRoute(d.id);
      return;
    }
    if(d.kind==="doubleJump"){
      if(s.form!=="人"){r.air=false;return}
      const landed=b.blocked.down||b.touching.down;if(!landed||!r.air)return;
      r.air=false;
      if(x>=Math.min(d.fromX,d.toX)&&x<=Math.max(d.fromX,d.toX)&&Math.abs(y-d.top)<=8)this.completeRoute(d.id);
      return;
    }
    /* 爬行、化霧：從一端跨進去（前進方向）→ 帶著對的型態跨出另一端 */
    const ok=!hurt&&form===need&&(form!==s.form||this.routeFits(form));
    if(!r.armed){
      if(!ok)return;
      for(const [from,to] of d.block?[[d.fromX,d.toX]]:[[d.fromX,d.toX],[d.toX,d.fromX]]){
        const dir=Math.sign(to-from)||1;
        if((px-from)*dir<=0&&(x-from)*dir>0){r.armed={from,to,dir};break}
      }
      if(!r.armed)return;
    }
    const {from,to,dir}=r.armed;
    if(ok&&(x-to)*dir>=0){this.completeRoute(d.id);return}
    if((x-from)*dir<0){r.armed=false;return} /* 原路退回去了 */
    if(!ok){ /* 中途沒魔、換形態、受擊、被收回 */
      r.armed=false;
      if(d.block&&this.routeInside(x))this.routeRetreat();
      else if(d.block&&(x-to)*dir>=0)this.routeRetreat();
      else if(!hurt&&s.form===need)return;
      this.say0(ABILITY_KIND[d.kind].fail);
    }
  }
  /* 牆兩側的回魔光：清完伏擊、靠近就把魔力補到至少 60，免得卡在牆前面沒魔 */
  routeShow(time){
    const r=this.route;if(!r)return;
    this.routeArt.update(time);
    this._artSwaps=this._artSwaps.filter(([from,to])=>{if(!to.active)return false;to.setAlpha(from.alpha).setDepth(from.depth);return true});
    const s=this.s,a=this.data.ambush,clear=!this.ambushOn&&(!a||this.done(a.flag));
    for(const o of this.routeArt.orbs){
      o.lamp?.setTint(clear?0xffffff:0x5d6480);
      o.im.setVisible(clear).setAlpha(.5+Math.sin(time/260+o.x)*.2);
      if(clear&&!s.dead&&Math.abs(s.hero.x-o.x)<ABILITY_REFILL.reach&&s.mana<ABILITY_REFILL.mana&&s.form==="人"){
        s.mana=ABILITY_REFILL.mana;s.fxRing(o.x,GROUND_Y-50,0x8fd8ff,1.1);playCue("ui-click",1.6);s.drawHud();
      }
    }
  }
  /* 障礙的樣子。圖檔可換（art 指定檔名），缺檔退回程式畫的 */
  buildRouteArt(d){
    const s=this.s,kind=ABILITY_KIND[d.kind],lo=Math.min(d.fromX,d.toX),hi=Math.max(d.fromX,d.toX),w=hi-lo,cx=(lo+hi)/2,B=d.base??GROUND_Y;
    const name=d.art||(d.kind==="crawl"&&!d.block?"arch":kind.art);
    const pictured=(h,y,depth,draw)=>abilityArt(this,name,key=>{const im=s.add.image(cx,y,key).setOrigin(.5,1).setDepth(depth);im.setDisplaySize(Math.max(w,h*im.width/im.height),h);return im},()=>{const g=s.add.graphics().setDepth(depth);draw(g);return g});
    let body,marks=null;
    if(d.kind==="crawl"&&!d.block){
      body=pictured(118,B+4,3.6,g=>{ /* 比人矮一截：一看就知道要低下身子鑽 */
        const rx=w/2+6,spring=B-70,arc=(a,b,n=18)=>Array.from({length:n+1},(_,i)=>{const t=Math.PI+i*Math.PI/n;return {x:cx+Math.cos(t)*a,y:spring+Math.sin(t)*b}});
        g.fillStyle(0x565d86,1).fillPoints([...arc(rx,68),...arc(rx-20,46).reverse()],true);
        g.lineStyle(2,0x1c2040,1);const out=arc(rx,68,8),inner=arc(rx-20,46,8);for(let i=1;i<8;i++)g.lineBetween(out[i].x,out[i].y,inner[i].x,inner[i].y);
        g.lineStyle(3,0x8a93b8,1).strokePoints(arc(rx,68),false);g.lineStyle(3,0xc9a227,.9).strokePoints(arc(rx-20,46),false);
        for(const x of [cx-rx,cx+rx-20]){g.fillStyle(0x3b4060,1).fillRect(x,spring,20,B-spring);g.fillStyle(0x8a93b8,1).fillRect(x-4,spring-5,28,9).fillRect(x-4,B-8,28,8)}
        g.fillStyle(0x0d1230,1).fillCircle(cx,spring-57,13);g.lineStyle(2,0xc9a227,1).strokeCircle(cx,spring-57,13);
        g.fillStyle(0xffe694,.9).fillEllipse(cx,spring-53,10,8);for(const [px,py] of [[-7,-59],[-3,-63],[3,-63],[7,-59]])g.fillCircle(cx+px,spring+py,2.2);
      });
    }else if(d.kind==="crawl"){
      const top=B-190,under=B-100;
      body=pictured(B-top,B+4,d.block?6.6:3.6,g=>{
        g.fillStyle(0x3b4060,1).fillRect(lo,top,w,under-top);g.fillStyle(0x6c7398,1).fillRect(lo-4,top,w+8,8);
        g.lineStyle(2,0x1c2040,1);for(let x=lo+34;x<hi;x+=34)g.lineBetween(x,top+8,x,under);
        g.lineStyle(3,0xc9a227,.8).lineBetween(lo,under,hi,under);
        for(const x of [lo,hi-12])g.fillStyle(0x2a3052,1).fillRect(x,under,12,B-under);
      });
    }else if(d.kind==="mist"){
      const gap=Number.isFinite(d.top)?d.top:B-70;
      body=pictured(B+10,B+6,d.block?6.6:3.6,g=>{
        g.fillStyle(0x2a3052,.96).fillRect(cx-22,-10,44,gap-44).fillRect(cx-22,gap+10,44,B-gap-4);
        g.fillStyle(0x6c7398,1).fillRect(cx-28,gap-60,56,16).fillRect(cx-28,gap+10,56,16).fillRect(cx-28,B-10,56,16);
        g.lineStyle(3,0x1c2040,1).strokeRect(cx-22,-10,44,gap-44).lineBetween(cx-10,gap-44,cx+2,gap-20).lineBetween(cx+10,gap+10,cx-4,gap-14);
        g.fillStyle(0xbfe6ff,.28).fillEllipse(cx,gap-16,w*.8,22);
      });
    }else if(d.kind==="fly"){
      const y=(d.markY??d.top-64),x=d.markX??cx;
      body=abilityArt(this,name,key=>{const im=s.add.image(x,y,key).setDepth(3.6);im.setScale(64/Math.max(im.width,im.height));return im},()=>{
        const g=s.add.graphics({x,y}).setDepth(3.6);g.fillStyle(0x0d1230,.9).fillCircle(0,0,27);g.lineStyle(2.5,0xb18cff,1).strokeCircle(0,0,27);
        g.fillStyle(0xd9c6ff,1).fillPoints([{x:-22,y:-6},{x:-5,y:-2},{x:0,y:-12},{x:5,y:-2},{x:22,y:-6},{x:13,y:11},{x:0,y:5},{x:-13,y:11}],true);return g});
    }else{
      const y=d.top+2,x=d.markX??cx;
      body=abilityArt(this,name,key=>{const im=s.add.image(x,y,key).setOrigin(.5,0).setDepth(3.6);im.setScale(Math.min(w/im.width,48/im.height));return im},()=>{
        const g=s.add.graphics({x,y}).setDepth(6.3);g.lineStyle(4,0xbfd8ff,.95).beginPath().arc(0,30,13,Math.PI*.25,Math.PI*1.55).strokePath();
        g.fillStyle(0xbfd8ff,.9).fillTriangle(-6,54,6,54,0,44).fillTriangle(-6,66,6,66,0,56);return g});
    }
    /* 做到了：記號亮起金光；爬行的石樑碎石依序落下 */
    const glow=s.add.image(d.kind==="fly"?d.markX??cx:cx,d.kind==="fly"?d.markY??d.top-64:d.kind==="doubleJump"?d.top+24:B-60,"dress-glow")
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd76a).setScale(d.kind==="crawl"||d.kind==="mist"?4:2.6).setDepth(d.block?6.7:3.7).setVisible(false);
    const orbs=d.refill===false?[]:[d.safeBefore,d.safeAfter].filter((x,i,all)=>all.indexOf(x)===i).map(x=>{
      /* v93 光有來源：地上的月光燈座，水晶亮起來才會補魔力 */
      const lamp=s.textures.exists("p93-shrine")?s.add.image(x,GROUND_Y+2,"p93-shrine").setOrigin(.5,94/96).setDisplaySize(72,96).setDepth(3.5):null;
      return {x,lamp,im:s.add.image(x,GROUND_Y-(lamp?68:42),"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fd8ff).setScale(1.5).setDepth(3.55)};
    });
    return {orbs,body,
      done:on=>{
        glow.setVisible(on);
        if(!on)return;
        if(d.kind==="crawl"&&d.block)for(let i=0;i<4;i++)this.later(i*140,()=>{playSfx("hit",{light:true});s.fxBurst(lo+w*(i+.5)/4,B-100,{n:10,speed:[30,150],grav:900,colors:[0x6c7398,0x3b4060,0x8a93b8],blend:"NORMAL",ttl:[380,760],scale:1.4});s.fxDust(lo+w*(i+.5)/4,B+2,1,.6)});
        else{s.fxRing(glow.x,glow.y,0xffe694,1.5);s.fxPillar(glow.x,.7)}
      },
      update:time=>{
        if(glow.visible)glow.setAlpha(.55+Math.sin(time/240)*.15);
        /* 拱門：狼在裡面時畫在狼前面（看得出是鑽過去），人走過時畫在身後 */
        if(d.kind==="crawl"&&!d.block&&body.active)body.setDepth(s.form==="狼"?10.7:3.6).setAlpha(s.form==="狼"&&s.hero.x>lo-50&&s.hero.x<hi+50?.82:1);
      }};
  }
  /* 機關解開、驚動的怪物還沒打退：目標先叫人打怪，清完才指路 */
  goal(){if(this.s.practicing)return "目標：練習戰鬥（可略過）";
    const d=this.data,solved=d.solve&&this.done(d.solve);return solved&&d.ambush&&!this.done(d.ambush.flag)?"目標：打退守在這裡的怪物":this.words(solved?d.doneGoal:d.goal)}
  tip(){if(this.s.practicing){this.s.tutMsg();return}
    if(this.ambushOn){this.say0(ZONE_AMBUSH_SAY);return} /* 重進還沒清怪的房間：打怪提示不可被房間說明蓋掉 */
    showTip($("tutorialMsg"),this.data.solve&&this.done(this.data.solve)?this.data.doneText:this.words(this.data.intro),true)}
  /* ---------- 牆、缺口（game.js 的衝刺、狼衝、遠程、地裂都問這裡） ---------- */
  clampX(from,x){
    const s=this.s,b=s.hero.body,half=b.halfWidth;
    if(!s.flying&&b.bottom>GROUND_Y+14){ /* 已經掉到地面以下：坑壁擋著，不能橫移鑽回地面 */
      const g=this.openGaps().find(g=>from>g.from&&from<g.to);
      if(g)x=Phaser.Math.Clamp(x,g.from+half,g.to-half);
    }
    for(const w of this.walls){
      if(!w.on())continue;
      if(from<w.x){if(x>w.x-w.half-half){x=w.x-w.half-half;this.bumped(w)}}
      else if(x<w.x+w.half+half){x=w.x+w.half+half;this.bumped(w)}
    }
    const g=this.routeBarrier(); /* v92 能力牆只擋前進：from 在前側才擋 */
    if(g&&(from-g.x)*g.dir<0){
      const stop=g.x-g.dir*half;
      if((x-stop)*g.dir>0){x=stop;this.routeBumped()}
    }
    return x;
  }
  bumped(w){
    const s=this.s,now=s.time.now;
    if(w.isFog){if(now-this.toldAt>=1200){this.toldAt=now;this.say0(w.fog.reason())}return}
    if(w.solid&&!w.msg||now-this.toldAt<1500)return;
    this.toldAt=now;w.shake?.();this.say0(w.msg?w.msg():"橋下的風太大，跳不過去。先把吊橋放下來！");
    if(w.solid)return;
    playSfx("dash");
    for(let y=GROUND_Y-30;y>GROUND_Y-230;y-=50)s.fxBurst(w.x,y,{n:6,dir:s.hero.x<w.x?Math.PI:0,spread:.5,speed:[120,320],grav:-40,colors:[0xdfe8ff,0x9fc4ff],ttl:[260,520]});
  }
  /* 遠程與揮擊停在石門前（強風不擋）。top、bottom＝這一招掃過的高度：房間零件自己擋人的石牆，比它高才擋（站在牆頂往外打不擋） */
  wallStop(x,face,edge,top=this.s.hero.body.top,bottom=this.s.hero.body.bottom){
    for(const w of this.walls){
      if(!w.solid||!w.on()||(w.x-x)*face<=0)continue;
      const stop=w.x-face*w.half;if((stop-edge)*face<0)edge=stop;
    }
    for(const list of this.solids||[])for(const w of list()){
      const stop=face>0?w.x1:w.x2;
      if(bottom>w.top&&top<w.bottom&&((w.x1+w.x2)/2-x)*face>0&&(stop-edge)*face<0)edge=stop;
    }
    return edge;
  }
  blocked(a,b){return this.walls.some(w=>w.solid&&w.on()&&(w.x-a)*(w.x-b)<0)}
  openPits(){return (this.data.gaps||[]).filter(g=>!this.floors?.some(([a,b])=>a<=g.from&&b>=g.to))}
  /* 地面上現在踩不到東西的段落：致命深坑＋開著的通路缺口 */
  openGaps(){
    const holes=(this.passage?.holes||[]).filter(h=>h.lid&&!h.lid.body?.enable&&h.y>=GROUND_Y-1).map(h=>({from:h.x0,to:h.x1}));
    return holes.length?[...this.openPits(),...holes]:this.openPits();
  }
  overGap(x){return this.openGaps().some(g=>x>g.from&&x<g.to)}
  /* 爆衝、瞬移停在缺口邊、平台邊與牆前 */
  dashLimit(x,dir,distance){
    const s=this.s,b=s.hero.body;let stop=dir>0?s.worldW-36:s.worldL+36;
    const near=v=>{stop=dir>0?Math.min(stop,v):Math.max(stop,v)};
    for(const w of this.walls)if(w.on()&&(w.x-x)*dir>0)near(w.x-dir*(w.half+b.halfWidth));
    const gate=this.routeBarrier();if(gate&&gate.dir===dir&&(gate.x-x)*dir>=0)near(gate.x-dir*b.halfWidth);
    /* 房間零件自己擋人的石牆、石門（不在 walls 裡）：頂端比腳高、底端比頭低才擋 */
    for(const list of this.solids||[])for(const w of list())if(b.bottom>w.top&&b.top<w.bottom){const edge=dir>0?w.x1:w.x2;if((dir>0?w.x2:w.x1)*dir>x*dir)near(edge-dir*b.halfWidth)}
    for(const g of this.openGaps()){const edge=dir>0?g.from:g.to;if((edge-x)*dir>=0)near(edge-dir*8)}
    const ledge=s.ledges.find(p=>Math.abs(b.bottom-p.top)<3&&x>=p.x1-20&&x<=p.x2+20);
    if(ledge)near(dir>0?ledge.x2-8:ledge.x1+8);
    return dir*Math.max(0,Math.min(Math.abs(distance),(stop-x)*dir));
  }
  /* 地裂往前裂到哪：缺口和石門都不越過 */
  groundSpan(x){
    let left=this.s.worldL,right=this.s.worldW;
    for(const g of this.openGaps()){if(g.to<=x)left=Math.max(left,g.to);else if(g.from>=x)right=Math.min(right,g.from);else return [x,x]}
    return [this.wallStop(x,-1,left),this.wallStop(x,1,right)];
  }
  /* ---------- 每個物理步：先擋牆，再載人 ---------- */
  step(dt){
    const s=this.s,h=s.hero,b=h?.body;if(!b)return;
    const x=this.clampX(this.lastX,b.center.x);
    if(x!==b.center.x){b.position.x=x-b.halfWidth;b.updateCenter();b.setVelocityX(0)}
    this.lastX=x;
    if(b.velocity.y<0&&this.routeCeiling(x))b.setVelocityY(0); /* v92 低石樑底下跳不起來 */
    for(const L of this.lifts){ /* 講話時平台和倒數都停著 */
      L.before=L.ledge.top;if(!QuestUi.open)L.step(dt);
      if(L.before>GROUND_Y)L.before=L.ledge.top; /* 剛伸出來的橋：只接踩上去的人，不把地面上的吸上來 */
    }
    for(const t of this.things)t.sync?.();
    const on=L=>b.right>L.ledge.x1+4&&b.left<L.ledge.x2-4;
    let ride=this.rider;
    /* 起跳、變身（含一鍵狼衝，高度交給狼衝自己算）、走出邊緣立刻放開 */
    if(ride&&(!on(ride)||ride.ledge.top>GROUND_Y||b.velocity.y<0||s.form!==this.riderForm||s.autoForm||s.dead))ride=null;
    if(!ride&&!s.flying&&!s.autoForm&&!s.dead&&b.velocity.y>=0){ /* 用上一步的腳底位置判斷是不是從上面踩到；兩台重疊時站高的那台 */
      for(const L of this.lifts)
        if(on(L)&&b.prev.y+b.height<=L.before+4&&b.bottom>=L.ledge.top-1&&(!ride||L.ledge.top<ride.ledge.top))ride=L;
      if(ride)this.riderForm=s.form;
    }
    this.rider=ride;
    if(ride){b.position.y=ride.ledge.top-b.height;b.updateCenter();b.setVelocityY(0);b.blocked.down=true}
  }
  /* ---------- 掉下去、倒下 ---------- */
  place(x,y=GROUND_Y){
    const s=this.s;
    Passage.clearHits(this);
    if(s.autoForm)s.revertForm("auto");
    s.clearClassActions();s.jumpBufferUntil=0;s.coyoteUntil=0;s.jumpPhase=null;s.landUntil=0;
    s.fxWasFloor=true;s.fxPrevVy=0;s.fallPeakY=y;s.suppressLandUntil=s.time.now+320;
    s.hero.setPosition(x,y);s.hero.setVelocity(0,0);s.syncHeroBody();s.restoreHeroIdle();this.lastX=x;this.rider=null;
    this.routeForget(); /* 瞬移過去的那一段不算走過 */
  }
  onDown(){Passage.clearHits(this);if(this.passage?.sailing)Passage.restore(this,false);this.rider=null;this.resetRoute()}
  /* 探索倒下不算敗北：大地圖上喝過泉水就回歇腳間（從哪扇門進去喝的，出門就回哪裡）；否則回本房入口。血補一半、已解機關保留 */
  lost(quiet){
    Passage.clearHits(this);
    const s=this.s,halfHp=Math.ceil(s.maxhp/2);
    for(const t of this.things)t.lost?.(); /* 倒下：手上拿的小東西放回原位 */
    if(quiet)return; /* v94 有存檔點：接下來由 SaveLamp 帶回去 */
    if(typeof CASTLE!=="undefined"&&CASTLE.on&&typeof Castle!=="undefined"&&Castle.world().rest?.room){
      const rest=Castle.world().rest;
      s.hp=halfHp;
      const t=Castle.resolveTarget(rest.zone,rest.room);
      if(t.fallback){Zones.enter(t.room,t.entry,{hp:halfHp,mana:s.mana});return} /* 歇腳點那一區被老師關了：退回主幹 */
      enterRest(undefined,rest.zone===CASTLE.trunkZone?{zone:CASTLE.trunkStart,at:"restDoor"}:ZONES.rooms[rest.room]?.restBack||{zone:rest.room,at:"rest"});return;
    }
    this.resetRoute();
    const safe=this.unsafeSpot(...this.entry);if(safe!==null){this.entry=[safe,GROUND_Y];this.safe=this.entry}
    const [x,y]=Passage.safeSpot(this,...this.entry);this.place(x,y);s.arrivalRoom=null;s.hp=halfHp;s.invulnUntil=s.time.now+2000;s.drawHud();
    for(const m of s.mobs.getChildren()){
      m.setData("telegraphUntil",0);m.clearTint(); /* 出手預告和紅光一起清掉 */
      if(m.body?.enable){m.body.reset(m.getData("home"),m.getData("baseY"));m.setData("lockUntil",s.time.now+1200)}
    }
    s.fxPillar(x,.9);this.say0("倒下了……回到門口，血補到一半。解開的機關都還在。");
    if(this.ambushOn)this.restartAmbush(); /* v94 伏擊沒打完就倒下：整場重來 */
  }
  clueText(){
    const list=typeof Castle!=="undefined"?Castle.keyList(this.zoneId):ZONE_KEYS.map(([id,name])=>({id,name}));
    return list.length?"鑰匙 "+zoneWorld(this.zoneId).keys.length+"/"+list.length:"";
  } /* 上方列不寫舊版的「線索」 */
  struck(){}
  won(){}
  look(){}
  update(time,dt){
    if(typeof ResetKey!=="undefined")ResetKey.sync(this);
    if(typeof HudFade!=="undefined")HudFade.sync(this);
    const s=this.s,h=s.hero,b=h.body,calm=s.fxReduced;
    const x=this.clampX(this.lastX,h.x); /* 狼衝、瞬移是直接改座標，這裡再擋一次 */
    if(x!==h.x){h.x=x;s.syncHeroBody()}
    this.lastX=x;
    this.saveLamp?.update(time);
    const pits=this.openPits();
    if(b.blocked.down&&Math.abs(b.bottom-GROUND_Y)<4&&!pits.some(g=>x>g.from-60&&x<g.to+60)&&!Passage.inCut(this,x,60))this.safe=[x,GROUND_Y]; /* 只記地面上的落腳點 */
    if(!s.flying&&b.bottom>GROUND_Y+30&&pits.some(g=>b.center.x>g.from&&b.center.x<g.to)){
      if(typeof Carry!=="undefined")Carry.cancel();
      if(this.onFall)this.onFall(); /* 跑圖房：扣一點血、回最近踩穩的石台（run-parts.js） */
      else{this.place(...this.safe);s.fxPillar(this.safe[0],.9);this.say0("掉下去了！回到橋前，不扣血。")}
    }
    if(this.overGap(h.x))s.heroShadow?.setAlpha(0);
    /* 狼衝中不搭平台（高度由狼衝決定），但平台從腳下升上來要托住，不然會穿過去 */
    if(s.autoForm?.form==="狼")for(const {ledge} of this.lifts)if(h.x>=ledge.x1&&h.x<=ledge.x2&&h.y>ledge.top&&h.y-ledge.top<=24){h.y=ledge.top;s.autoForm.vy=0;s.syncHeroBody()}
    for(const m of s.mobs.getChildren()){ /* 小怪也不穿牆 */
      if(!m.body?.enable||m.getData("noclip"))continue; /* 穿牆的幽魂、泡在坑裡的魚人、掛畫 */
      for(const w of this.walls)if(w.solid&&w.on()&&Math.abs(m.x-w.x)<w.half+20)m.x=w.x+Math.sign(m.getData("home")-w.x||1)*(w.half+20);
      if(!m.getData("fly")&&!m.more?.perch)for(const g of this.openGaps())if(m.x>g.from-24&&m.x<g.to+24){ /* 小怪不掉進缺口 */
        m.x=m.x<(g.from+g.to)/2?g.from-24:g.to+24;m.body.updateFromGameObject();m.setVelocityX(0);
      }
      if(m.getData("stayOnGround")){
        const [a,b]=this.groundSpan(m.getData("home"));
        const x=Phaser.Math.Clamp(m.x,a+32,b-32);
        if(x!==m.x){m.x=x;m.body.updateFromGameObject();m.setVelocityX(0);m.setData("dir",x===a+32?1:-1)}
      }
    }
    this.routeStep();this.routeShow(time);
    for(const t of this.things)t.update?.(time,dt);
    if(typeof Lantern!=="undefined")Lantern.step(this,dt); /* v94 提燈少女 */
    if(typeof StoryBeats!=="undefined")StoryBeats.step(this,dt);
    if(this.ambushOn&&!this.waveTimer&&s.mobs.getChildren().every(m=>m.getData("dead")||!m.body?.enable)){
      const a=this.ambushNow||this.data.ambush;
      if(this.waveNext)this.nextWave(); /* v94 兩波 */
      else{this.ambushOn=false;this.solve(a.flag);this.say0(a.clearText||"怪物打退了，門開了。")}
    }
    if(this.puzzleOpen&&!s.dead)this.data.rule?.(this,this.rider);
    this.updateEntryMobs();
    this.updateAfterMobs(time);
    this.liftView(dt);this.fadeMap(dt);this.drawGoal();this.makeRoom(b);this.yieldStick(time);
    const keys=zoneWorld(this.zoneId).keys.join();if(keys!==this.shownKeys){this.shownKeys=keys;this.thing("gate")?.keys();this.drawMap()}
    /* 頭上出現符號時，那樣東西的名字往上讓開 */
    const at=s.heroMark?.kind?s.nearDoor:null;
    const cam=s.cameras.main,ease=Math.min(1,dt/90),area=this.mapArea||ZONE_MAP;
    /* 目標物的名字、和會壓到主角頭上符號的名字都往上讓；好幾塊一起讓時，離目標最近的放最下面，會疊到的再往上一格 */
    const up=[],crowd=p=>Math.abs(p.x-at.x)<70||Math.abs(p.x-s.hero.x)<p.t.width/2+28;
    if(at)for(const p of this.plates.filter(p=>(!p.show||p.show())&&p.y0<b.bottom&&crowd(p)).sort((m,n)=>Math.abs(m.x-at.x)-Math.abs(n.x-at.x))){
      let y=Math.min(p.y0,b.bottom-(s.carrying?258:226)); /* 抱著東西時頭上符號掛得更高 */
      while(up.some(q=>Math.abs(q.p.x-p.x)<(q.p.t.width+p.t.width)/2+8&&Math.abs(q.y-y)<28))y-=28;
      up.push({p,y});
    }
    for(const p of this.plates){
      if(p.show)p.t.setVisible(p.show());
      /* 只讓原本就在主角腳上方的名字往上讓：平台下面的名牌不能被拉到畫面外 */
      const want=up.find(q=>q.p===p)?.y??p.y0;p.t.y+=(want-p.t.y)*ease;
      /* 半截在畫面外、壓到右上小地圖、或中層的名字被推到目標文字那裡時淡掉（跟長廊門牌一樣） */
      const x=p.t.x-cam.scrollX,half=p.t.width/2,hide=x-half<6||x+half>1164||p.t.y-cam.scrollY<100&&p.t.y<p.y0-1||(p.gone||0)>s.time.now||x+half>area.x&&p.t.y-cam.scrollY>area.top&&p.t.y-cam.scrollY<area.bottom;
      p.t.alpha+=((hide?0:1)-p.t.alpha)*ease;
    }
    if(this.puzzleOpen&&!QuestUi.open&&!s.dead&&this.phase!=="scene"){
      this.idle+=dt;const level=this.nextHint();
      if(level&&this.idle>=this.data.hints[level-1].at*1000)this.showHint(level);
    }
    const h2=this.puzzleOpen&&this.liveHint(this.hint)?this.data.hints[this.hint-1]:null,target=h2?.glow?this.thing(this.words(h2.glow)):null;
    this.glow.setVisible(!!target);this.arrow.setVisible(!!target);
    if(target){
      const [gx,gy]=target.glowAt;
      this.glow.setPosition(gx,gy).setScale(3.2+(calm?0:Math.sin(time/160)*.4)).setAlpha(.75);
      this.arrow.setPosition(gx,gy-78+(calm?0:Math.sin(time/200)*7));
    }
    if(h2?.demo&&!QuestUi.open&&(this.demoAt+=dt)>=0){this.demoAt=-3500;this.thing(h2.demo)?.demo?.()}
  }
}

/* ===== v84 城門換房／v93 走得通的城／v95 拆掉電梯：井口是真的缺口，上下用石台往上跳、從地板口往下掉（資料在下面的 openings）。
   這裡只剩前庭自己的東西：井蓋，和鑰匙捷徑的樣子 ===== */
const CITY_THINGS={court:{water:{type:"well",op:"water"}}};
const zoneCityFlag=id=>!!zonePeek(ZONES.stage)?.solved?.includes(id); /* 只看不寫：別區問路時不能生出空的紀錄 */
const zoneCityShort=id=>zoneWorld(ZONES.stage).short.includes(id);
const CITY_EXTRA={court:[
  {type:"cut",id:"art-cut-tower",x:2300,op:"cut-tower",open:()=>zoneCityShort("tower"),flag:"cut-tower",label:"望塔的地板口打開了：以後從上面跳下來就回到前庭。"},
  {type:"cut",id:"art-cut-belfry",x:820,op:"cut-belfry",open:()=>zoneCityShort("belfry"),flag:"cut-belfry",label:"回聲橋的地板口打開了：以後從上面跳下來就回到前庭。"},
  /* 哪一條路通哪一把鑰匙：只留圖案，不掛房名牌 */
  {type:"sign",id:"sign-belfry",x:345,y:272,icon:"bell"},{type:"sign",id:"sign-water",x:565,y:385,icon:"drop"},
  {type:"sign",id:"sign-tower",x:1215,y:300,icon:"moon"},
  {type:"sign",id:"sign-drop-belfry",x:820,y:240,icon:"bell"},{type:"sign",id:"sign-drop-tower",x:2300,y:240,icon:"moon"},
  /* 歇腳口做成跟引水口同一種井（沒有蓋子）：走路經過不會掉，跳起來才落進去 */
  {type:"well",id:"art-rest-well",x:1760,op:"rest",open:true},
  {type:"grate-tip",id:"art-tip"}]};
const zoneExtra=key=>castleOn()&&CITY_EXTRA[key]||[];
Object.assign(ZONE_PARTS,{
  sign(room,d){room.emblem(d.x,d.y,d.icon,true);return {}},
  /* 通往月光泉的地板口：藍色月光和牌子，遠遠就認得出來 */
  "rest-mark"(room,d){
    const s=room.s,glow=s.add.image(d.x,GROUND_Y-70,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0x6fb8ff).setScale(2.6,4.2).setAlpha(.5).setDepth(3.35);
    room.plate(d.x,GROUND_Y-192,castleOn()?"歇腳間・跳下去":"歇腳間");
    return {update:time=>glow.setAlpha(s.fxReduced?.45:.45+.12*Math.sin(time/520))};
  },
  /* 井口：先按上掀蓋子（只要一次），之後從地面跳起來落進去。走路經過、從高台走下來都掉不進去，
     沿路直走不會誤掉（缺口本身由 passage.js 管，這裡只決定這一刻井口上有沒有蓋子） */
  well(room,d){
    const s=room.s,B=d.base,open=()=>!!d.open||room.opened("well-open"),tex=()=>open()?"z-well-open":"z-well-shut";
    softShadow(s,d.x,B+5,150,16,.6);
    const im=zoneImg(s,tex(),d.x,B+6,68,6.4,124);
    let fromFloor=false,high=false;
    const t={r:62,mark:()=>open()?"":"new",
      use:()=>{
        if(open())return;
        zoneWorld(room.zoneId).solved.push("well-open");save(true);
        if(s.textures.exists(tex()))im.setTexture(tex()).setScale(68/s.textures.get(tex()).getSourceImage().height);
        playCue("prop-stamp",.7);room.say0("井蓋掀開了。跳起來，落進井裡！");t.use=null;
      },
      update:()=>{
        const h=s.hero,b=h.body,H=room.passage?.holes.find(o=>o.op.id===d.op);
        if(!H?.lid)return;
        if(H.grate.length){for(const g of H.grate)g.destroy();H.grate=[]} /* 井蓋就是這張圖，不再蓋鐵柵 */
        const inside=h.x>H.x0&&h.x<H.x1;
        /* 卡頓時可能只看到「在空中」和「已經落地」兩格：從地面跳起、又落回井口上，一樣要掉下去 */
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
        zoneWorld(room.zoneId).solved.push(d.flag);save(true);
        room.later(600,()=>{playCue("gate-open");s.fxRing(d.x,d.ring??80,0xffe694,1.2);room.say0(d.label)});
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
        {id:"water",dir:"down",to:"water1",at:"to-court",pass:"hole",x:545,need:"well-open",needMsg:"井蓋蓋著。站到旁邊按上掀開。",land:[430,GROUND_Y]},
        {id:"rest",dir:"down",to:"court-rest",at:"exit",pass:"hole",x:1760,land:[1640,GROUND_Y]}, /* 地板口掉進歇腳間 */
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
