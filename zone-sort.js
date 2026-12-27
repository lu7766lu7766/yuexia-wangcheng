"use strict";
/* v87 分揀室：房間資料與分區註冊。盤面規則在 puzzle-belts.js，盤面畫面在 zone-sort-view.js；
   框架在 zone-puzzle.js（解謎房）與 zone-guard.js（守衛房）。
   房：1 分揀前廳 → 2 兩色帶 → 3 斷帶間 → 4 退件桌 → 5 停擺的機器 → 6 廢信坑（伏擊）→ 7 共用帶 → 8 總分揀台 → 9 守衛房；10 密室。
   這一版先做 2、7、9（其餘房間確認後再接）。 */

/* 附件桿：一支桿輪著換三片缺角（按一次換下一片），裝錯看得到、立刻可以再換 */
function sortFitPart(room,d){
  const host=room.puzzle.host,view=room.puzzle.view,art=view.control(d.id,d),pieces=PuzzleBelts.rooms[d.board].pieces;
  const next=()=>"fit:"+pieces[(pieces.indexOf(host.state.piece)+1)%pieces.length];
  return {r:56,glowAt:art.glowAt,mark:()=>host.can(next())?"new":"seen",
    use:()=>{if(!host.running&&!host.act(next()))room.say0(art.why(host.state))}};
}

/* 盤面房：拉桿的位置全部照邏輯模組的 controls（畫面座標＝遊戲座標） */
function sortBeltRoom(board,slots,things,text){
  const data=PuzzleBelts.rooms[board],key="sort-"+board,floorY=f=>data.platforms.find(p=>p.floor===f).y;
  const list=[{type:"puzzle",id:"next",logic:()=>PuzzleBelts,board,flag:key,view:sortBeltView,slots},
    ...Object.values(data.controls).map(c=>c.type==="pieces"?{type:"sort-fit",id:"fit",x:c.x,base:floorY(c.floor),board}
      :{type:"ctl",id:c.action,x:c.x,base:floorY(c.floor)})];
  return {name:data.name,width:data.width,safe:true,bg:"s-bg-belt",ledge:"iron",gaps:[],
    platforms:data.platforms.filter(p=>p.floor!=="floor").map(p=>({x1:p.x1,x2:p.x2,top:p.y})),
    solve:key,hintBy:"分揀長",doneGoal:"目標：往右走，進下一間",
    things:[...list,{type:"sort-door",id:"exit",x:data.width-34,flag:key},...things],...text};
}
/* 提示三段：一句白話 → 下一步發光 → 做給你看 */
const sortHints=(first,second,at)=>[{at,text:first},{at:at+45,text:second,glow:"next"},{at:at+90,text:"看好了，下一步是這樣。",glow:"next",demo:"next"}];

function sortRooms(){
  return {
    "sort-2":sortBeltRoom(2,{x:420,y:236},[],{
      goal:"目標：兩封信都換成綠印，送進收件口",
      intro:"出信口一次送一封。拉放行桿之前，先看擋板指哪裡。",
      doneText:"兩封都收到了！右邊的石門開了。",
      hints:sortHints("藍印是對方搬家了：先送去改址台換新地址，換成綠印再送收件口。","擋板指哪邊，信就往哪邊走。亮燈那一台的放行桿才拉得動。",40)}),
    "sort-3":sortBeltRoom(3,null,[],{
      goal:"目標：讓信走到右邊的收件口",
      intro:"帶子斷了一截，拉放行桿只會掉下空托盤。先把路修好。",
      doneText:"信送到了！右邊的石門開了。",
      hints:sortHints("信還沒出來，掉下去的只是空托盤。先把斷掉的那一段補上。","帶子上的箭頭指哪邊，東西就往哪邊走。指反了就切轉向。",30)}),
    "sort-4":sortBeltRoom(4,{x:690,y:268},[],{
      goal:"目標：三封信都換成綠印，送進收件口",
      intro:"黃印的信缺了一角。拉附件桿換一片，缺口對得上才收。",
      doneText:"三封都收到了！右邊的石門開了。",
      hints:sortHints("黃印要到寫信桌補缺角，藍印要到改址台換地址。送錯台，信會原路退回。","補好角、換成綠印以後，看看回程擋板會把信帶去哪裡。",45)}),
    "sort-5":sortBeltRoom(5,{x:690,y:262},[],{
      goal:"目標：四封信都換成綠印，送進收件口",
      intro:"紅印是對方的機器壞了。再寄幾次都沒用，得上樓把零件送過去。",
      doneText:"四封都收到了！右邊的石門開了。",
      hints:sortHints("紅印的信停在待修架。零件箱在右邊，跳上去就是隔牆口。","零件送過去、燈轉綠，再回來放行。其他顏色的信照印章走。",50)}),
    "sort-8":sortBeltRoom(8,{x:808,y:262},[],{
      goal:()=>zoneWorld("pro-04").puzzle?.["sort-8"]?.settings?.outlet?"目標：四封信都換成綠印，送進收件口":"目標：先修好左邊的出信機",
      intro:"出信機壞了，一封信都出不來。修好它再開始分。",
      doneText:"四封都收到了！右邊往守衛房的石門開了。",
      hints:sortHints("四種印各一封。藍印改完地址會變黃印，還得再跑一趟寫信桌。","紅印的那一封要上樓修機器；黃印挑缺口對得上的附件。",60)}),
    "sort-7":sortBeltRoom(7,{x:374,y:304},[],{
      goal:"目標：四封信都換成綠印，送進收件口",
      intro:"改址台和回起點共用一段帶子。看帶子上的大箭頭，方向不對，信就停住。",
      doneText:"四封都收到了！右邊的石門開了。",
      hints:sortHints("一次只走一封。先看信上的印：藍色改地址、黃色補缺角、紅色修機器。","信停住不動的時候，看看共用帶的箭頭指哪邊。",60)}),
    "sort-9":{name:"守衛房",width:1170,arena:true,bg:"s-bg-main",ledge:"iron",gaps:[],
      platforms:[{x1:185,x2:345,top:GROUND_Y-115},{x1:825,x2:985,top:GROUND_Y-115}],
      questData:sortGuardData,make:scene=>new GuardRoom(scene,sortGuardData(),"sort-9"),
      things:[{type:"door",id:"back",x:270}]} /* 進出位置用；門與骨頭總管由 GuardRoom 畫 */
  };
}

/* 守衛是原本的骨頭總管：題目、招式、數值都沿用 quest-rooms.js，只換場地和幾句台詞 */
function sortGuardData(){
  return guardData("pro-04",{platforms:ZONES.rooms["sort-9"].platforms,exit:270,startX:370,
    candles:[],
    scene:{center:{...QUEST_ROOMS["pro-04"].scene.center,tint:0x6a628a}},
    talk:{exit:"回分揀廳",tipAsk:"走近骨頭總管，頭上出現符號就按上。",tipPass:"考驗已通過：走近骨頭總管按上，直接開戰。",
      tipWon:"印章拿回來了。想再挑戰，走近按上就行。",retry:"再想一想",goalAsk:"目標：接受骨頭總管的考驗",goalFight:"目標：迎戰骨頭總管"},
    guard:{bg:"s-bg-main",exit:["sort-2",""],after:["回分揀廳看看","sort-2",""],notes:QUEST_ROOMS["pro-04"].props.map(p=>p.note),
      backlight:0xd9b14a}});
}

/* 需要的程式少一支就整區不註冊：分揀室退回原本的房間，不會走進壞掉的地圖 */
if(typeof Castle!=="undefined"&&typeof PuzzleBelts!=="undefined"&&typeof ZONES!=="undefined"&&typeof sortBeltView==="function"
   &&typeof zoneControlPart==="function"&&typeof guardData==="function"&&typeof hallDoorPart==="function"){
  Castle.registerPart("sort-fit",sortFitPart);
  Castle.registerPart("sort-door",(room,d)=>hallDoorPart(room,{...d,tex:"s-door"}));
  Object.assign(ZONES.rooms,sortRooms());

  const grid=(x,y,w=1)=>({x,y,w,h:1});
  /* 往右走＝地圖往右：下排 1～6，上排 7～10（10 在廢信坑正上方） */
  const rooms={"sort-2":["兩色帶",grid(-7,0),"s-bg-belt"],"sort-3":["斷帶間",grid(-6,0),"s-bg-belt"],
    "sort-4":["退件桌",grid(-5,0),"s-bg-belt"],"sort-5":["停擺的機器",grid(-4,0,2),"s-bg-belt"],"sort-8":["總分揀台",grid(-6,-1,2),"s-bg-belt"],
    "sort-7":["共用帶",grid(-8,-1,2),"s-bg-belt"],"sort-9":["守衛房",grid(-4,-1),"s-bg-main",{kind:"guard",bossId:"pro-04"}]};
  Castle.registerZone("pro-04",{
    name:"分揀室",prefix:"分揀室",chapter:"pro",stageId:"pro-04",gateKey:"分揀室",legacyDefaultOpen:true,built:true,
    start:"sort-2",fallback:"trunk-hall",bgm:"search",
    shorts:["trunk"],
    solved:["sort-2","sort-3","sort-4","sort-5","sort-7","sort-8"],
    textures:SORT_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,bg,extra]])=>[key,{name,grid:g,bg,ledge:"iron",built:true,...extra}])),
    openings:{},
    extra:{
      /* 舊存檔已經點亮分揀室的：守衛房和所有房間直接走得進去，機關可自由玩 */
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-04")
    }
  });
}
