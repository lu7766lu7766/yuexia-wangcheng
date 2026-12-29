"use strict";
/* v87 分揀室：房間資料、各房自己的零件、分區註冊。盤面規則在 puzzle-belts.js，盤面畫面在 zone-sort-view.js；
   框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。
   房：1 分揀前廳 → 2 兩色帶 → 3 斷帶間 → 4 退件桌 → 5 停擺的機器 → 6 廢信坑（伏擊）→ 7 共用帶 → 8 總分揀台 → 9 守衛房；
   10 密室在 6 的正上方（變蝠從通風口飛上去）。8 房推倒廢信堆就是通回主幹西翼的滑道。 */

const sortPic=(s,name,x,base,depth,k=1)=>s.add.image(x,base,"s-"+name).setOrigin(.5,1).setDisplaySize(SORT_SIZE[name][0]*k,SORT_SIZE[name][1]*k).setDepth(depth);

/* 分揀長：開場、卡住時指方向、信分完收尾 */
function sortNpcPart(room,d){
  const s=room.s,im=zoneImg(s,"s-npc",d.x,GROUND_Y+5,176,8.4);
  s.add.ellipse(d.x,GROUND_Y+6,74,12,0x000000,.42).setDepth(3);
  room.plate(d.x,GROUND_Y-192,"分揀長");
  let talked=false;
  const after="就像去圖書館借書：書號寫錯，是你要改；借書機壞了，就得等館員修。";
  const lines=()=>{
    if(S.lit.includes("pro-04"))return ["印章拿回來了！",after,"記得喔，收到回信才看得到印章；連回信都沒有，就什麼章也看不到。"];
    if(room.done("sort-8"))return ["信全分對了！守衛門開了，去找骨頭總管拿回印章。",after];
    if(room.done("sort-2"))return ["卡住的話，先看信上蓋的是什麼印，再看帶子指到哪一台。","信停住不動，就看帶子上的箭頭指哪邊。"];
    return ["回信堆成山啦！每一封都蓋了印章，可是新來的信使看不懂顏色。","看懂印章，就知道下一步該做什麼：收下、改地址、重寫，還是等一等。","往左走，把分信的帶子一間一間接好。"];
  };
  return {r:70,glowAt:[d.x,GROUND_Y-90],mark:()=>talked?"seen":"new",
    use:()=>{talked=true;room.say("分揀長","assets/hd73/sort-face.webp",lines())},
    update:()=>im.setFlipX(s.hero.x>d.x)};
}

/* 前廳牆上的四色口：四種印章各一個口，先認得顏色和圖案 */
function sortMouthsPart(room,d){
  const s=room.s;
  [["green",0x6ce0a4,"收下"],["blue",0x80c9ff,"改地址"],["yellow",0xf6cd70,"重寫"],["red",0xff8a8a,"等一等"]].forEach(([seal,color,word],i)=>{
    const x=d.x+i*120,y=166;
    const g=s.add.graphics().setDepth(3.2);
    g.fillStyle(0x241c28,.95).fillRoundedRect(x-40,y-48,80,82,{tl:40,tr:40,bl:6,br:6}).lineStyle(3,color,1).strokeRoundedRect(x-40,y-48,80,82,{tl:40,tr:40,bl:6,br:6});
    g.fillStyle(0x07050c,1).fillRect(x-28,y+6,56,12).fillStyle(0xb08d4a,1).fillRect(x-34,y+20,68,5);
    s.add.image(x,y-18,"s-seal-"+seal).setDisplaySize(40,40).setDepth(3.3);
    room.plate(x,y+50,word);
  });
  return {};
}

/* 廢信堆：密室和廢信坑的擺設。d.say 有寫的可以按上看看 */
function sortHeapPart(room,d){
  const s=room.s,k=d.k||1;
  softShadow(s,d.x,GROUND_Y+5,150*k,14,.5);
  sortPic(s,"heap",d.x,GROUND_Y+8,6.2,k);
  if(!d.say)return {};
  room.plate(d.x,GROUND_Y+6,d.label);
  return {r:60,glowAt:[d.x,GROUND_Y-60],mark:()=>"seen",use:()=>room.say0(d.say)};
}

/* 高處的通風口：裡面有路，跳不上去，要化蝠飛進去 */
function sortVentPart(room,d){
  const s=room.s,x=d.x;
  sortPic(s,"vent",x,d.top+30,3.4);
  room.plate(x,d.top+48,"通風口");
  return {};
}

/* 第 8 房的廢信堆：信分完後推下去，堆成通回主幹的滑道 */
function sortPilePart(room,d){
  const s=room.s,x=d.x,w=()=>zoneWorld(room.zoneId),
    pushed=()=>w().short.includes("trunk")||room.done("sort-short"),active=()=>room.opened("sort-8")||pushed();
  softShadow(s,x,GROUND_Y+5,130,14,.55);
  const heap=sortPic(s,"heap",x,GROUND_Y+8,6.1,.72),chute=sortPic(s,"chute",x,GROUND_Y+8,6.1,.72).setVisible(false);
  const plate=room.plate(x-56,GROUND_Y+6,"廢信堆"); /* 字往左挪：手機上房尾不壓到跳躍鍵 */
  let busy=false;
  const flat=()=>{heap.setVisible(false);chute.setVisible(true);plate.setText("滑道回主幹")};
  const keep=()=>{if(!w().short.includes("trunk"))w().short.push("trunk")}; /* 旗標名跟主幹那面裂牆一致 */
  return {glowAt:[x,GROUND_Y-60],
    /* 機器還沒修好時讓給旁邊的零件堆 */
    get r(){return !active()&&room.puzzle?.host.state.settings.machine===false?-1:64},
    mark:()=>active()&&!pushed()?"new":"seen",
    use:()=>{
      if(!active()){room.say0("一大堆退回的廢信，後面好像有風。現在推它還太早。");return}
      if(pushed()){room.go("trunk-west","sort-wall");return}
      if(busy)return;busy=true;
      zoneSfx("belt-flap");s.tweens.add({targets:heap,angle:-16,y:heap.y+14,scaleY:heap.scaleY*.6,duration:560,ease:"Quad.In"});
      room.cutscene(640,()=>{
        busy=false;keep();flat();s.fxShake(300,.005);s.fxDust(x,GROUND_Y+2,2,.8);
        room.solve("sort-short");room.say0("廢信堆滑下去，堆成一道通回主幹的滑道！");
      });
    },
    arrive:()=>{if(active()&&pushed()){keep();flat()}}
  };
}

/* 存檔格式：大地圖的存檔只收扁平的值（布林、整數、字串、陣列），盤面裡的巢狀物件重開遊戲會被丟掉。
   這裡把擋板設定攤成陣列（照房間設定的順序）、信攤成 [位置, 印章]；規則還是盤面模組自己的。 */
const SortBelts=typeof PuzzleBelts==="undefined"?null:{...PuzzleBelts,
  save(state){
    const {v,room,position,delivered,settings,letter,piece}=PuzzleBelts.save(state);
    return {v,room,position,delivered,set:Object.keys(PuzzleBelts.rooms[room].settings).map(k=>settings[k]),
      mail:letter?[letter.at,letter.seal]:[],...(piece&&{piece})};
  },
  load(id,record){
    if(!record||!Array.isArray(record.set)||!Array.isArray(record.mail))return PuzzleBelts.start(id);
    const room=PuzzleBelts.rooms[id],{v,position,delivered,set,mail}=record;
    return PuzzleBelts.load(id,{v,room:record.room,position,delivered,
      settings:Object.fromEntries(Object.keys(room.settings).map((k,i)=>[k,set[i]])),
      letter:mail.length?{at:mail[0],seal:mail[1]}:null,...(room.pieces&&{piece:record.piece??null})});
  }
};

/* 附件桿：一支桿輪著換三片缺角（按一次換下一片），裝錯看得到、立刻可以再換 */
function sortFitPart(room,d){
  const host=room.puzzle.host,view=room.puzzle.view,art=view.control(d.id,d),pieces=PuzzleBelts.rooms[d.board].pieces;
  const next=()=>"fit:"+pieces[(pieces.indexOf(host.state.piece)+1)%pieces.length];
  return {r:56,glowAt:art.glowAt,mark:()=>host.useful(next())?"new":"seen",
    use:()=>{if(!host.running&&!host.act(next()))room.say0(art.why(host.state))}};
}

/* 樓下的零件堆：按上拿一個（圖示跟著走），拿到樓上的隔牆口才送得出去 */
function sortPartsPart(room,d){
  const {view,host}=room.puzzle,fixed=()=>host.state.settings.machine;
  return {r:46,glowAt:[d.x,GROUND_Y-40],
    mark:()=>!fixed()&&!view.holding()?"new":"seen",
    use:()=>{
      if(fixed())room.say0("機器已經修好了，用不到零件了。");
      else if(view.holding())room.say0("手上已經拿著一個零件。帶去樓上的隔牆口。");
      else view.take();
    },
    dirty:()=>view.holding(),
    lost:()=>view.letGo()};
}

/* 盤面房：拉桿的位置全部照邏輯模組的 controls（畫面座標＝遊戲座標） */
function sortBeltRoom(board,slots,things,text){
  const data=PuzzleBelts.rooms[board],key="sort-"+board,floorY=f=>data.platforms.find(p=>p.floor===f).y;
  const list=[{type:"puzzle",id:"next",logic:()=>SortBelts,board,flag:key,view:sortBeltView,slots},
    ...Object.values(data.controls).map(c=>c.type==="pieces"?{type:"sort-fit",id:"fit",x:c.x,base:floorY(c.floor),board}
      :{type:"ctl",id:c.action,x:c.x,base:floorY(c.floor)}),
    ...(data.parts?[{type:"sort-parts",id:"parts-pile",x:data.parts.pile}]:[])];
  const goal=text.goal,lit=()=>S.lit.includes("pro-04"),west=board<=5;
  return {name:data.name,width:data.width,safe:true,bg:"s-bg-belt",ledge:"iron",gaps:[],entry:"to-"+(board===7?6:board===8?7:board-1),
    platforms:data.platforms.filter(p=>p.floor!=="floor").map(p=>({x1:p.x1,x2:p.x2,top:p.y})),
    solve:key,hintBy:"分揀長",doneGoal:west?"目標：往左走，進下一間":"目標：往右走，進下一間",
    things:[...list,{type:"sort-door",id:"exit",x:west?34:data.width-34,flag:key},...things],...text,
    goal:(w,room)=>lit()?(west?"目標：往左走，或留下來分信":"目標：往右走，或留下來分信"):typeof goal==="function"?goal(w,room):goal};
}
/* 提示三段：一句白話 → 下一步發光 → 做給你看 */
const sortHints=(first,second,at)=>[{at,text:first},{at:at+45,text:second,glow:"next"},{at:at+90,text:"看好了，下一步是這樣。",glow:"next",demo:"next"}];

/* 要送零件的房：拿到零件以後，第二句提示換成下一步 */
const partHints=list=>(Object.assign(list[1],{
  now:room=>room.puzzle.view.holding()?"拿好零件了。爬上樓，從隔牆口送過去。":"",
  when:room=>!room.puzzle.host.state.settings.machine}),list);

/* 沒有盤面的房（前廳、廢信坑、密室） */
const sortPlainRoom=(name,bg,things,extra)=>({name,width:1170,safe:true,bg,ledge:"iron",gaps:[],platforms:[],things,...extra});

function sortRooms(){
  return {
    "sort-1":sortPlainRoom("分揀前廳","s-bg-front",[
      {type:"sort-mouths",id:"mouths",x:410},
      {type:"sort-npc",id:"chief",x:600},
      {type:"door",id:"to-guard",x:900,to:"sort-9",at:"back",label:"守衛房",ready:room=>room.opened("sort-8"),readyMsg:"守衛門鎖著。信全部分對了，它才會開。"}
    ],{width:1580,padR:250,entry:"to-trunk",alias:{"door-pro-04":"to-trunk"},earlyFight:true,mobs:[[1140,"imp"],[1295,"skeleton"]],goal:w=>S.lit.includes("pro-04")?"目標：印章拿回來了，到處看看或回主幹":w.solved.includes("sort-8")?"目標：到守衛房找骨頭總管"
        :w.solved.includes("sort-2")?"目標：往左走，把信分完":"目標：往左走，開始分信",
      intro:w=>S.lit.includes("pro-04")?"回信又看得懂了。":w.solved.includes("sort-8")?"信全分對了，守衛門開了。"
        :w.solved.includes("sort-2")?"分信的帶子接到一半了。卡住就找分揀長問問。":"回信堆成山了，分揀長忙不過來。"}),
    "sort-6":sortPlainRoom("廢信坑","s-bg-belt",[
      {type:"sort-heap",id:"heap-a",x:380,k:.9},
      {type:"sort-vent",id:"to-secret",x:707.5,top:200},
      {type:"sort-heap",id:"heap-b",x:1060,k:.8}
    ],{entry:"to-5",platforms:[{x1:795,x2:995,top:230}],
      /* v93 真的化蝠落上 y230 平台後才伸出 y130 上行石台，通往 x850～990 頂口 */
      steps:[{x1:835,x2:1005,top:130,when:room=>room.routeDone("sort-flight"),mat:"iron"}],
      abilityPickup:{key:"bat",x:560,ready:room=>room.opened("sort-ambush"),
        riseText:"廢信堆旁的石座升起來了！",hint:"石座的紋樣暗著。化成蝠，飛到右邊高台上的羽翼記號。"},
      abilityRoute:{id:"sort-flight",key:"bat",kind:"fly",fromX:795,toX:995,top:230,markX:826,markY:168,safeBefore:640,safeAfter:930,
        reason:"上面的缺口還沒打開，先化蝠飛到高台的羽翼記號。",where:"石座在廢信坑裡，打退怪物就升起來。",doneText:"羽翼記號亮了！上面的石台伸出來了，跳上去就是共用帶。"},
      ambush:{flag:"sort-ambush",say:"廢信堆裡鑽出小鬼！打退牠們，路才打得開。",mobs:[[520,"imp"],[680,"skeleton"],[860,"imp"]]},
      goal:(w,room)=>!w.solved.includes("sort-ambush")?"目標：打退怪物":room.routeDone("sort-flight")?"目標：踩著石台跳進上面的缺口"
        :abilityUsable("bat")?"目標：化蝠飛到高台的羽翼記號":"目標：到石座拿天空羽翼",intro:"廢信堆得比人還高。高處有個缺口和一個通風口。"}),
    "sort-10":sortPlainRoom("密室","s-bg-front",[
      {type:"sort-heap",id:"old",x:540,label:"舊信堆",say:"一疊退回來的舊信，地址都寫錯了。沒改對之前，寄幾次都一樣。"},
      {type:"chest",id:"sort-vent-chest",x:780}
    ],{entry:"to-6",mobs:[[900,"imp"]],goal:w=>w.chests.includes("sort-vent-chest")?"目標：從左邊的缺口跳回廢信坑":"目標：看看通風口後面藏了什麼",intro:"分揀長找不到的舊信，都堆在這裡。"}),
    "sort-2":sortBeltRoom(2,{x:420,y:236},[],{
      goal:"目標：兩封信都換成綠印，送進收件口",
      intro:"兩封信，兩種印章，一次只出一封。",
      doneText:"兩封都收到了！左邊的石門開了。",
      hints:sortHints("看看信上蓋的是什麼印：藍色是對方搬家了。哪一台收藍印？","擋板指哪邊，信就往哪邊走。亮燈那一台的放行桿才拉得動。",40)}),
    "sort-3":sortBeltRoom(3,null,[],{
      afterMobs:{mobs:[[760,"imp"],[900,"skeleton"]],range:[290,940]},
      goal:"目標：讓信走到右邊的收件口",
      intro:"帶子斷了一截，信過不來。",
      doneText:"信送到了！左邊的石門開了。",
      hints:sortHints("看清楚掉下去的是什麼：是空托盤，信還沒出來。帶子哪一段是空的？","帶子上的箭頭指哪邊，東西就往哪邊走。",30)}),
    "sort-4":sortBeltRoom(4,{x:690,y:268},[],{
      goal:"目標：三封信都換成綠印，送進收件口",
      intro:"退件堆裡有一封黃印的信，缺了一角。",
      doneText:"三封都收到了！左邊的石門開了。",
      hints:sortHints("看看每封信蓋什麼顏色的印，哪一台收那個顏色。黃印那封還缺了一角。","補好角、換成綠印以後，看看回程擋板會把信帶去哪裡。",45)}),
    "sort-5":sortBeltRoom(5,{x:690,y:262},[],{
      afterMobs:{mobs:[[1200,"imp"],[1380,"skeleton"]],range:[300,1480]},
      goal:"目標：四封信都換成綠印，送進收件口",
      intro:"紅印是對方的機器壞了，寄幾次都一樣。",
      doneText:"四封都收到了！左邊的石門開了。",
      hints:partHints(sortHints("看看待修架的燈：紅燈是那邊的機器還壞著。哪裡能送東西過去？","右邊有一堆零件，先拿一個。",50))}),
    "sort-8":sortBeltRoom(8,{x:808,y:262},[],{
      alias:{"pile":"short-sort"},
      goal:()=>SortBelts.load(8,zoneWorld("pro-04").puzzle?.["sort-8"]).settings.outlet?"目標：四封信都換成綠印，送進收件口":"目標：讓左邊的出信機出信",
      intro:"出信機壞了，一封信都出不來。",
      doneText:"四封都收到了！右邊往守衛房的石門和往主幹的滑道籠開了。",
      hints:sortHints("四種印各一封。看清楚藍印在改址台換完以後，變成什麼顏色。","紅印的那一封要先拿零件修機器；黃印挑缺口對得上的附件。",60)}),
    "sort-7":sortBeltRoom(7,{x:374,y:304},[],{
      goal:"目標：四封信都換成綠印，送進收件口",
      intro:"改址台和回起點共用同一段帶子。",
      doneText:"四封都收到了！右邊的石門開了。",
      hints:sortHints("一次只走一封。先看信上的印：藍色改地址、黃色補缺角、紅色修機器。","信停住不動的時候，看看共用帶的箭頭指哪邊。",60)}),
    "sort-9":{name:"守衛房",width:1170,arena:true,bg:"s-bg-main",ledge:"iron",gaps:[],
      platforms:[{x1:260,x2:420,top:GROUND_Y-115},{x1:750,x2:910,top:GROUND_Y-115}], /* 左邊讓出回分揀廳的門與手機的落點 */
      questData:sortGuardData,make:scene=>new GuardRoom(scene,sortGuardData(),"sort-9"),
      things:[{type:"door",id:"back",x:90}]} /* 進出位置用；門與骨頭總管由 GuardRoom 畫 */
  };
}

/* 守衛是原本的骨頭總管：題目、招式、數值都沿用 quest-rooms.js，只換場地和幾句台詞 */
function sortGuardData(){
  return guardData("pro-04",{platforms:ZONES.rooms["sort-9"].platforms,
    candles:[],
    scene:{center:{...QUEST_ROOMS["pro-04"].scene.center,tint:0x6a628a}},
    talk:{exit:"回分揀廳",tipAsk:"走近骨頭總管，頭上出現符號就按上。",tipPass:"考驗已通過：走近骨頭總管按上，直接開戰。",
      tipWon:"印章拿回來了。想再挑戰，走近按上就行。",retry:"再想一想",goalAsk:"目標：接受骨頭總管的考驗",goalFight:"目標：迎戰骨頭總管"},
    guard:{bg:"s-bg-main",exit:["sort-1","to-guard"],after:["回分揀廳看看","sort-1","to-guard"],notes:QUEST_ROOMS["pro-04"].props.map(p=>p.note),
      backlight:0xd9b14a}});
}

/* 需要的程式少一支就整區不註冊：分揀室退回原本的房間，不會走進壞掉的地圖 */
if(typeof Castle!=="undefined"&&typeof PuzzleBelts!=="undefined"&&typeof ZONES!=="undefined"&&typeof sortBeltView==="function"
   &&typeof zoneControlPart==="function"&&typeof guardData==="function"&&typeof GuardRoom==="function"&&typeof hallDoorPart==="function"){
  for(const [type,part] of [["sort-fit",sortFitPart],["sort-npc",sortNpcPart],["sort-mouths",sortMouthsPart],["sort-heap",sortHeapPart],
    ["sort-vent",sortVentPart],["sort-pile",sortPilePart],["sort-parts",sortPartsPart],["sort-door",(room,d)=>hallDoorPart(room,{...d,tex:"s-door"})]])Castle.registerPart(type,part);
  Object.assign(ZONES.rooms,sortRooms());

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  /* 往右走＝地圖往右：下排 1～6，上排 7～10（10 在廢信坑正上方） */
  const rooms={
    "sort-1":["分揀前廳",grid(-8,0),"s-bg-front"],"sort-2":["兩色帶",grid(-7,0)],"sort-3":["斷帶間",grid(-6,0)],
    "sort-4":["退件桌",grid(-5,0)],"sort-5":["停擺的機器",grid(-4,0,2)],"sort-6":["廢信坑",grid(-2,0)],
    "sort-7":["共用帶",grid(-8,-1,2)],"sort-8":["總分揀台",grid(-6,-1,2)],
    "sort-9":["守衛房",grid(-4,-1),"s-bg-main",{kind:"guard",bossId:"pro-04"}],"sort-10":["密室",grid(-2,-1),"s-bg-front",{kind:"secret"}]
  };
  Castle.registerZone("pro-04",{
    name:"分揀室",prefix:"分揀室",chapter:"pro",stageId:"pro-04",gateKey:"分揀室",legacyDefaultOpen:true,built:true,
    start:"sort-1",fallback:"trunk-hall",bgm:"search",
    shorts:["trunk"],
    chests:["sort-vent-chest"],
    solved:["sort-2","sort-3","sort-4","sort-5","sort-ambush","sort-7","sort-8","sort-short"],
    textures:SORT_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,bg,extra]])=>[key,{name,grid:g,bg:bg||"s-bg-belt",ledge:"iron",built:true,width:ZONES.rooms[key]?.width,...extra}])),
    openings:{
      /* 下排向西前進（sort-1↔2…5↔6），sort-1 右緣接主幹西翼高台 y256 */
      "sort-1":[edge("to-2","left","sort-2","to-1"),edge("to-trunk","right","trunk-west","to-sort1",{y:GROUND_Y,arch:false}),
        edge("to-guard","down","sort-9","to-sort1",{kind:"door",need:"sort-8"})],
      "sort-2":[edge("to-1","right","sort-1","to-2"),edge("to-3","left","sort-3","to-2",{need:"sort-2"})],
      "sort-3":[edge("to-2","right","sort-2","to-3"),edge("to-4","left","sort-4","to-3",{need:"sort-3"})],
      "sort-4":[edge("to-3","right","sort-3","to-4"),edge("to-5","left","sort-5","to-4",{need:"sort-4"})],
      "sort-5":[edge("to-4","right","sort-4","to-5"),edge("to-6","left","sort-6","to-5",{need:"sort-5"})],
      "sort-6":[edge("to-5","right","sort-5","to-6"),edge("to-7","up","sort-7","to-6",{pass:"hole",x:920,w:140,land:[930,230],need:"sort-ambush",needRoute:"sort-flight"}),
        edge("to-secret","up","sort-10","to-6",{pass:"flight",ability:"bat",x:707.5,w:95,y:230,land:[660,GROUND_Y]})],
      "sort-7":[edge("to-6","down","sort-6","to-7",{pass:"hole",x:130,w:100,land:[230,GROUND_Y]}),
        edge("to-8","right","sort-8","to-7",{need:"sort-7"})],
      "sort-8":[edge("to-7","left","sort-7","to-8"),edge("to-guard","right","sort-9","to-sort8",{need:"sort-8"}),
        edge("short-sort","down","trunk-west","short-sort",{pass:"ride",x:1450,land:[1260,GROUND_Y],need:"sort-8",oneWay:true,short:"trunk",setFlag:"sort-short"})],
      "sort-9":[edge("to-sort8","left","sort-8","to-guard"),edge("to-sort1","down","sort-1","to-guard",{kind:"door"})],
      "sort-10":[edge("to-6","down","sort-6","to-secret",{pass:"hole",x:300,w:100,land:[480,GROUND_Y]})]
    },
    extra:{
      /* 舊存檔已經點亮分揀室的：守衛房和所有房間直接走得進去，機關可自由玩 */
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-04"),
      /* 從地圖或房門進分揀室：考驗過了還沒打贏就直接去守衛房；從主幹的大門走進來是第 1 房；其他回上次離開的房間 */
      enter(){
        const z=Castle.zone("pro-04"),fromTrunk=Castle.world().zone===CASTLE.trunkZone,
          here=[Castle.world().room,zoneWorld("pro-04").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-04").pass&&!S.lit.includes("pro-04")?"sort-9":fromTrunk?z.start:here||z.start,w=zoneWorld("pro-04");
        /* 回上次的房間要帶上次的入口代號（站回同一側） */
        Zones.enter(key,key==="sort-9"?"back":fromTrunk?"to-trunk":key===w.here?w.safe:"");
      }
    }
  });
}
