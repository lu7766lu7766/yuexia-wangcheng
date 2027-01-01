/* 回信室的房間資料、石門與 NPC 等零件、分區註冊。 */
"use strict";
/* ===== 專用零件：回信室石門、NPC、破石板、裂牆石縫、寶箱 ===== */
function replyNpcPart(room,d){
  const s=room.s,B=GROUND_Y+4;
  s.add.ellipse(d.x,B+2,70,12,0x000000,.42).setDepth(3);
  const im=s.textures.exists("r-npc")?s.add.image(d.x,B,"r-npc").setOrigin(.5,1).setDepth(8.2):null;
  if(im)im.setScale(164/im.height);
  room.plate(d.x,B-178,"抄寫師");
  let idx=0;
  const lines=["月門開了石頭會長高，過去後記得從另一側關掉！","開了兩道門，要照相反順序關才收得回去。","右邊的石板就是少了收尾符文撐爆的，往右邊開始吧。"];
  return {r:68,mark:()=>idx?"seen":"new",
    use:()=>{room.say("抄寫師","assets/hd73/reply-face.webp",[lines[idx%lines.length]]);idx++;playCue("npc-talk")},
    update:()=>{if(im)im.setFlipX(s.hero.x>d.x)}};
}
function replySlabPart(room,d){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("r-slab-burst"))s.add.image(d.x,B,"r-slab-burst").setOrigin(.5,1).setDisplaySize(160,200).setDepth(4.2);
  else if(s.textures.exists("r-slab"))s.add.image(d.x,B,"r-slab").setOrigin(.5,1).setScale(.34).setDepth(4.2);
  room.plate(d.x,B-208,"撐爆的石板");
  return {r:60,mark:()=>"seen",use:()=>{replyNote(2);room.say0("這塊石板少了收尾符文，後面的字全變大把它撐裂了！")}};
}
function replyCrackPart(room,d){
  const s=room.s,B=GROUND_Y+4,x=d.x;
  let face=null;
  if(s.textures.exists("r-crack"))face=s.add.image(x,B,"r-crack").setOrigin(.5,1).setDisplaySize(60,150).setDepth(6.1);
  else if(s.textures.exists("r-crack-wall"))face=s.add.image(x,B,"r-crack-wall").setOrigin(.5,1).setDisplaySize(102,210).setDepth(6.1);
  room.plate(x+6,B-220,"變霧穿過");
  room.walls.push({x,half:14,solid:true,art:face,on:()=>s.form!=="霧"&&s.hero.x>x});
  return {r:68,mark:()=>"seen",use:()=>room.say0("石縫很窄，變成霧也許穿得過去。")};
}
function replyAmbushPart(room,d){
  const s=room.s;let triggered=false;
  return {r:0,update:()=>{
    if(triggered||room.opened(d.flag)||Math.abs(s.hero.x-(d.triggerX||600))>=420)return;
    triggered=true;
    if(FOES.off){room.solve(d.flag);return}
    room.lockAmbush({flag:d.flag,mobs:d.mobs||[[520,"grimoire"],[780,"gargoyle"]],say:"墨水庫裡的飛書與石像鬼撲上來了！打退牠們，門就會開。",clearText:"怪物打退了，門開了。"});
  }};
}
function replyChestPart(room,d){
  const s=room.s,open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base??GROUND_Y;
  const im=s.add.image(d.x,base+4,open()?"z-chest-open":"z-chest-shut").setOrigin(.5,1).setDisplaySize(72,62).setDepth(6.4);
  return {r:56,mark:()=>open()?"seen":"new",use:()=>{
    if(open()){room.say0("寶箱已經空了。");return}
    zoneWorld(room.zoneId).chests.push(d.id);
    if(s.textures.exists("z-chest-open"))im.setTexture("z-chest-open").setDisplaySize(72,62);
    zoneSfx("chest-open");playCue("loot-get");s.fxRing(d.x,base-36,0xffd98a,1.5);s.fxPillar(d.x,.8);
    s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
    s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",22,false,"rgba(10,12,28,.88)");s.drawHud();
  }};
}
function replyDecorPart(room){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("r-crate")){
    s.add.image(500,B,"r-crate").setOrigin(.5,1).setDisplaySize(54,48).setDepth(3.4);
    s.add.image(552,B,"r-crate").setOrigin(.5,1).setDisplaySize(42,38).setDepth(3.3);
    s.add.image(880,B,"r-crate").setOrigin(.5,1).setDisplaySize(56,50).setDepth(3.4);
  }
  if(s.textures.exists("r-candle")){
    for(const cx of [310,610,940]){
      const c=s.add.image(cx,B,"r-candle").setOrigin(.5,1).setScale(.3).setDepth(3.5);
      s.add.image(cx,B-c.displayHeight+4,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc97a).setScale(1.05).setAlpha(.52).setDepth(3.6);
    }
  }
  return {};
}
function replyDoorPart(room,d){
  const s=room.s,im=s.textures.exists("r-door")
    ?s.add.image(d.x,GROUND_Y+6,"r-door").setOrigin(.5,1).setDisplaySize(96,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,84,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  const open=()=>room.opened(d.flag)||replyBypass(+d.flag.slice(6));
  if(open())im.setVisible(false);
  room.walls.push({x:d.x,half:40,solid:true,art:im,on:()=>!open()});
  return {solved:(flag,now)=>{
    if(flag!==d.flag||!im.visible)return;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-open");s.fxShake(360,.004);
    s.tweens.add({targets:im,y:-12,duration:820,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.4,.7)}});
  }};
}

/* ===== 房間資料建構 ===== */
/* v95 繞過第 7 房的支線：飛頁長廊盡頭的裂牆一破（reply-wall），雙層交錯的石頭、閘門、出口都鬆開。
   不寫 reply-7，題目還是沒解過 */
const replySaved=flag=>!!Castle.world().zones["pro-05"]?.solved?.includes(flag); /* 只讀：問一聲不生出空紀錄 */
const replyBypass=board=>board===7&&replySaved("reply-wall");
const replyFree=(room,board)=>room.opened("reply-"+board)||replyBypass(board);

function replyGateRoom(board,bg,doorX,text,extraThings=[]){
  const def=PuzzleGates.ROOMS[board],key="reply-"+board;
  const gaps=board===8?[{from:290,to:420},{from:960,to:1090}]:[];
  const things=[
    {type:"puzzle",id:"next",logic:()=>ReplyGatesAdapter,board,flag:key,view:replyGateView,settle:220},
    ...def.handles.map(h=>({type:"ctl",id:h.action,x:h.x,base:h.floor===0?GROUND_Y:def.zones[h.zone].y,r:56})),
    ...extraThings,
    {type:"reply-door",id:"exit",x:doorX,flag:key}
  ];
  return {name:def.name,width:def.width,safe:true,bg,ledge:"stone",gaps,platforms:[],solve:key,hintBy:"抄寫師",
    doneGoal:board===8?"目標：往右進守衛房":board===2?"目標：往右進下一間":"目標：往右走",
    things,...text};
}

/* 守衛房：沿用 quest-rooms.js 墨影，只換場地與結算線索 */
function replyGuardData(){
  return guardData("pro-05",{platforms:ZONES.rooms["reply-9"].platforms,exit:90,startX:190,
    candles:[],
    scene:{center:{...QUEST_ROOMS["pro-05"].scene.center,tint:0x8e92b8}},
    talk:{exit:"回失控長廊",tipAsk:"走近墨影，頭上出現符號就按上。",tipPass:"考驗已通過：走近墨影按上，直接開戰。",
      tipWon:"墨影退散了。",retry:"再想一想",goalAsk:"目標：接受墨影的考驗",goalFight:"目標：迎戰墨影"},
    guard:{bg:"r-bg-front",exit:["reply-8","to-guard"],after:["回回信室看看","reply-8","to-guard"],notes:REPLY_NOTES,
      backlight:0xffc890,decor:[{key:"r-frame-moon",x:360,h:210,alpha:.85},{key:"r-frame-full",x:810,h:210,alpha:.85}]}});
}

/* ===== 註冊回信室分區（全 10 房依序接入） ===== */
if(typeof Castle!=="undefined"&&typeof PuzzleGates!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  for(const [t,p] of [["reply-door",replyDoorPart],["reply-npc",replyNpcPart],["reply-slab",replySlabPart],
    ["reply-crack",replyCrackPart],["reply-chest",replyChestPart],["reply-decor",replyDecorPart],["reply-ambush",replyAmbushPart]]){
    Castle.registerPart(t,p);
  }
  Object.assign(ZONES.rooms,{
    "reply-1":{name:"抄寫前廳",width:1580,safe:true,padR:250,earlyFight:true,mobs:[[1150,"grimoire"],[1305,"gargoyle"]],entry:"to-trunk",bg:"r-bg-front",ledge:"stone",gaps:[],platforms:[],hints:[],
      goal:textTable(
        [()=>S.lit.includes("pro-05"),"目標：回信室已點亮，可自由探索或回上層迴廊"],
        [()=>zoneWorld("pro-05").solved.includes("reply-8"),"目標：到失控長廊盡頭的守衛房"],
        "目標：往右探索回信室"),
      intro:textTable(
        [()=>S.lit.includes("pro-05"),"石門都恢復平靜了，往右或回上層迴廊都可以。"],
        [()=>zoneWorld("pro-05").solved.includes("reply-8"),"失控長廊的機關收好了，往盡頭的守衛房去吧！"],
        "這裡是抄寫前廳，可以和抄寫師聊聊再往右走。"),
      things:[
        {type:"reply-npc",id:"npc",x:620},
        {type:"reply-slab",id:"slab",x:780},
        {type:"reply-chest",id:"reply-c1",x:920}
      ]},
    "reply-2":{...replyGateRoom(2,"r-bg-gate",1136,{
      goal:"目標：到右邊的出口",
      intro:"前面的石牆太高過不去。看看左邊的門和牆邊的石槽。",
      doneText:"石頭縮回了！右邊的門開了。",
      hints:[
        {at:40,text:"打開月門，注意房裡哪些石頭會跟著變化。"},
        {at:80,text:"翻過石牆後，出口前好像也有東西擋著。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
      /* v95 沒有升降籠：回主幹要往左走過這間房。解開後石牆右邊伸出一塊踏石，從這一側也翻得回去 */
      steps:[{x1:680,x2:740,top:380,when:"reply-2"}]},
    "reply-3":{...replyGateRoom(3,"r-bg-gate",1136,{
      afterMobs:{mobs:[[740,"grimoire"],[890,"gargoyle"]],range:[290,940]},
      goal:"目標：升起右邊的閘門",
      intro:"這間房好像有人忘了什麼，出口被擋住了。",
      doneText:"閘門升起了！天花板缺口下面伸出石台，往上通門中門。",
      doneGoal:"目標：踩著石台跳進天花板缺口",
      hints:[
        {at:40,text:"進房時已經有一道門開著，高處似乎有東西可以碰。"},
        {at:80,text:"石頭縮回去之後，右邊的閘門把手才走得到。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
      steps:[{x1:970,x2:1130,top:360},{x1:940,x2:1100,top:250},{x1:770,x2:930,top:140}].map(p=>({...p,when:"reply-3"})),
      entry:"to-reply2"},
    "reply-4":{...replyGateRoom(4,"r-bg-gate",36,{
      goal:"目標：拉起右邊的鎖閘，再從最左邊離開",
      intro:"高台分成兩段，中間還有吊橋沒放下。",
      doneText:"鎖閘拉起了！最左邊的出口也開了。",
      doneGoal:"目標：往左進下一間",
      hints:[
        {at:45,text:"看看橫樑上的燈，亮起的順序代表什麼？"},
        {at:90,text:"若關門沒反應，留意發黃圈的那一道。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-reply3"},
    "reply-5":{...replyGateRoom(5,"r-bg-gate",36,{
      afterMobs:{mobs:[[610,"grimoire"],[760,"gargoyle"]],range:[280,1240]},
      goal:"目標：到對面的高台，再打開出口閘門",
      intro:"房裡有兩道不同的月門，各自連著不同的石頭。",
      doneText:"出口閘門開了！往左進下一間。",
      doneGoal:"目標：往左進下一間",
      hints:[
        {at:45,text:"新月和滿月刻紋對應各自的石頭，留意它們會停在哪裡。"},
        {at:90,text:"兩道都開著時，高台之間似乎才走得通。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-reply4"},
    "reply-6":{name:"墨水庫",width:1170,safe:true,noReset:true,bg:"r-bg-gate",ledge:"stone",gaps:[],hints:[],
      entry:"to-reply7", /* v93 沒帶入口時站在石門內側、缺口下方的地面（原本是靠那扇門決定） */
      foes:["grimoire","gargoyle"],
      /* v92 往第 7 房的門在左邊高台上（單跳上不去）；石門往右移到高台外側，伏擊清掉以前照樣走不到左邊 */
      platforms:[{x1:140,x2:340,top:275},{x1:760,x2:920,top:GROUND_Y-110}],
      solve:"reply-ambush",
      /* v93 二段跳踩上落台以後，才伸出通往天花板缺口的石台。
         v95：飛頁長廊的裂牆破了以後多一階，不會二段跳也上得去 */
      steps:[{x1:160,x2:320,top:165,when:room=>room.routeDone("reply-boots")||room.opened("reply-wall")},
        {x1:380,x2:540,top:370,when:"reply-wall"}],
      abilityPickup:{key:"airJump",x:660,ready:room=>room.opened("reply-ambush"),
        riseText:"墨水庫中間的石座升起來了！",hint:"石座的紋樣暗著。跳起來以後再跳一次，踩上左邊的高台。"},
      abilityRoute:{id:"reply-boots",key:"airJump",kind:"doubleJump",fromX:340,toX:140,top:275,markX:240,safeBefore:470,safeAfter:180,refill:false,
        reason:"上面的缺口，要二段跳踩上左邊的高台才會伸出石台。",where:"石座在房間中間，打退怪物就升起來。",doneText:"踩上落台了！往上的石台伸出來了。"},
      goal:textTable(
        [(w,room)=>!zoneWorld("pro-05").solved.includes("reply-ambush"),"目標：打退墨水庫的怪物"],
        "目標：打退怪物後前往左邊"),
      doneGoal:textTable(
        [(w,room)=>room.routeDone("reply-boots")||room.opened("reply-wall"),"目標：踩著石台跳進上面的缺口"],
        [(w,room)=>abilityUsable("airJump"),"目標：二段跳上左邊的高台"],
        "目標：到石座拿月影之靴"),
      intro:textTable(
        [(w,room)=>room.done("reply-ambush"),"左邊高台上方有一個缺口。"],
        "空氣裡都是濃墨味，小心周圍動靜！"),
      doneText:"伏擊清空了！左邊的石門開了，裡面高台上方有缺口。",
      things:[
        {type:"reply-decor",id:"decor",x:585},
        {type:"reply-ambush",id:"ambush",x:620,flag:"reply-ambush",triggerX:620,mobs:[[520,"grimoire"],[780,"gargoyle"]]},
        {type:"reply-crack",id:"crack",x:86},
        {type:"reply-door",id:"exit",x:390,flag:"reply-ambush"}
      ]},
    "reply-7":replyGateRoom(7,"r-bg-gate",1624,{
      entry:"to-reply6", /* v93 沒帶入口時站在缺口右邊 */
      goal:textTable(
        [()=>replyBypass(7),"目標：裂牆一破石頭都鬆開了，往右走"],
        "目標：抵達右邊的出口閘門"),
      intro:textTable(
        [()=>replyBypass(7),"飛頁長廊的牆一破，這裡的石頭和閘門也鬆開了。想解題也可以。"],
        "上下兩層交錯著不同的石頭，頂上還有機關。"),
      doneText:"出口開了！往右進失控長廊。",
      doneGoal:"目標：往右進失控長廊",
      hints:[
        {at:45,text:"下層和上層各自需要留意不同刻紋的石頭。"},
        {at:90,text:"上方的踏板壓下去時，右邊的橋似乎會有反應。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},[]),
    "reply-8":{...replyGateRoom(8,"r-bg-long",1644,{
      goal:"目標：走到長廊盡頭，別留下開著的門",
      intro:"長廊上有好幾道門與移台。左上角可隨時開關追逐。",
      doneText:"長廊盡頭的門開了！守衛房在裡面，門後面的地板口掉回兩扇月門。",
      hints:[
        {at:45,text:"留意橫樑燈亮起的先後，後面關門的順序會用到。"},
        {at:90,text:"移台會接起地面缺口；若關錯，發亮的那一道還開著。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},
      [{type:"door",id:"to-guard",x:1590,to:"reply-9",at:"back",need:"reply-8",label:"守衛房"}]),
      width:2040,padL:180,entry:"to-reply7",alias:{"to-r3":"to-reply7"}}, /* v95 出口門後面多一段地板口；房尾多留一截，手機的跳、攻擊鍵才不會蓋住缺口 */
    "reply-9":{name:"守衛房",width:1170,arena:true,bg:"r-bg-front",ledge:"stone",gaps:[],
      platforms:[{x1:230,x2:390,top:GROUND_Y-140},{x1:780,x2:940,top:GROUND_Y-140}],
      questData:replyGuardData,make:scene=>new GuardRoom(scene,replyGuardData(),"reply-9"),
      things:[{type:"door",id:"back",x:90}]},
    "reply-10":{name:"石縫密室",width:1170,safe:true,bg:"r-bg-gate",ledge:"stone",gaps:[],hints:[],
      platforms:[{x1:460,x2:710,top:GROUND_Y-115}],
      goal:"目標：探索石縫密室",intro:"穿過石縫進到密室了，看看裡面藏了什麼。",
      things:[
        {type:"reply-chest",id:"reply-c2",x:585,base:GROUND_Y-115},
        {type:"reply-chest",id:"reply-c3",x:860}
      ]}
  });

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const cell=(name,g,extra)=>({name,grid:g,bg:"r-bg-gate",ledge:"stone",built:!!ZONES.rooms[extra?.key],width:ZONES.rooms[extra?.key]?.width,...extra});
  const rooms={
    "reply-1":["抄寫前廳",grid(0,-2),{bg:"r-bg-front"}],
    "reply-2":["一開一關",grid(1,-2)],
    "reply-3":["忘了關",grid(2,-2)],
    "reply-4":["門中門",grid(2,-3)],
    "reply-5":["兩扇月門",grid(1,-3)],
    "reply-6":["墨水庫",grid(0,-3)],
    "reply-7":["雙層交錯",grid(0,-4)],
    "reply-8":["失控長廊",grid(1,-4,2),{bg:"r-bg-long"}],
    "reply-9":["守衛房",grid(2,-5),{kind:"guard",bg:"r-bg-front",bossId:"pro-05"}],
    "reply-10":["石縫密室",grid(-1,-3),{kind:"secret",ability:"mist"}]
  };
  Castle.registerZone("pro-05",{
    name:"回信室",prefix:"回信室",chapter:"pro",stageId:"pro-05",gateKey:"回信室",legacyDefaultOpen:true,built:true,
    start:"reply-1",fallback:"trunk-upper",bgm:"reply",
    chests:["reply-c1","reply-c2","reply-c3"],
    shorts:["trunk"],
    solved:["reply-2","reply-3","reply-4","reply-5","reply-ambush","reply-7","reply-8","reply-short"],
    textures:REPLY_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      "reply-1":[edge("to-trunk","down","trunk-upper","to-reply1",{pass:"hole",x:310,land:[450,GROUND_Y]}),
        edge("to-reply2","right","reply-2","to-reply1")],
      "reply-2":[edge("to-reply1","left","reply-1","to-reply2"),edge("to-reply3","right","reply-3","to-reply2",{need:"reply-2"})],
      "reply-3":[edge("to-reply2","left","reply-2","to-reply3"),edge("to-reply4","up","reply-4","to-reply3",{pass:"hole",x:830,land:[880,GROUND_Y],need:"reply-3",needMsg:"右邊的閘門還沒升起，天花板的鐵柵打不開。"})],
      "reply-4":[edge("to-reply3","down","reply-3","to-reply4",{pass:"hole",x:915,w:120,land:[780,GROUND_Y]}),edge("to-reply5","left","reply-5","to-reply4",{need:"reply-4",toX:420})],
      "reply-5":[edge("to-reply4","right","reply-4","to-reply5",{x:420,need:"reply-3",needMsg:"門中門要先從「忘了關」走過一次。"}),edge("to-reply6","left","reply-6","to-reply5",{need:"reply-5"}),
        edge("short-reply","up","reply-8","short-reply",{pass:"hole",x:1200,w:120,land:[1200,GROUND_Y],arriveOnly:true,needMsg:"這個缺口只能從上面下來，跳不回去。"})],
      "reply-6":[edge("to-reply5","right","reply-5","to-reply6"),edge("to-reply7","up","reply-7","to-reply6",{pass:"hole",x:240,land:[460,GROUND_Y],need:"reply-ambush",needRoute:w=>w.solved.includes("reply-wall")?"":"reply-boots"}),
        edge("to-secret","left","reply-10","to-reply6",{ability:"mist"})],
      "reply-7":[edge("to-reply6","down","reply-6","to-reply7",{pass:"hole",x:50,w:100,land:[280,GROUND_Y]}),edge("to-reply8","right","reply-8","to-reply7",{
        ready:()=>["reply-7","reply-wall"].some(replySaved)||!!Castle.zone("pro-05")?.free?.(),needMsg:"出口還鎖著，先把這間的機關解開。"})],
      "reply-8":[edge("to-reply7","left","reply-7","to-reply8"),edge("to-guard","up","reply-9","to-reply8",{kind:"door",need:"reply-8"}),
        edge("short-reply","down","reply-5","short-reply",{pass:"hole",x:1800,w:130,land:[1700,GROUND_Y],need:"reply-8",needMsg:"出口還鎖著，先把長廊收好。",oneWay:true,short:"trunk",setFlag:"reply-short"})],
      "reply-9":[edge("to-reply8","down","reply-8","to-guard",{kind:"door"})],
      "reply-10":[edge("to-reply6","right","reply-6","to-secret",{toX:170})] /* 落在石縫這一側：能力被放回也走得回去 */
    },
    extra:{
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-05"),
      enter(){
        const z=Castle.zone("pro-05"),fromTrunk=Castle.world().zone===CASTLE.trunkZone,
          here=[Castle.world().room,zoneWorld("pro-05").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-05").pass&&!S.lit.includes("pro-05")?"reply-9":fromTrunk?z.start:here||z.start;
        Zones.enter(key,key==="reply-9"?"back":fromTrunk?"to-trunk":key==="reply-8"?"to-reply7":"");
      }
    }
  });
}
