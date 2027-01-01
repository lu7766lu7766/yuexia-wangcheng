/* 地圖室的房間資料、石門與發車桿等零件、分區註冊。 */
"use strict";
/* ===== 專用零件：石門、發車桿、NPC、寶箱、伏擊、廢礦道裝飾 ===== */
function mapDoorPart(room,d){
  const s=room.s,im=s.textures.exists("m-door")
    ?s.add.image(d.x,GROUND_Y+6,"m-door").setOrigin(.5,1).setDisplaySize(96,GROUND_Y+12)
    :s.add.rectangle(d.x,GROUND_Y+6,84,GROUND_Y+12,0x3b4060).setOrigin(.5,1);
  im.setDepth(6.5);
  /* route：解開之後還要做一個能力動作才開（函式回傳動作代號，空字串＝不用） */
  const shut=()=>{const need=room.opened(d.flag)&&d.route?.(zoneWorld(room.zoneId),room);return !room.opened(d.flag)||!!need&&!room.routeDone(need)};
  let open=!shut();if(open)im.setVisible(false);
  room.walls.push({x:d.x,half:40,solid:true,art:im,on:shut});
  const lift=now=>{
    if(open)return;open=true;
    if(now){im.setVisible(false);return}
    zoneSfx("gate-open");s.fxShake(420,.004);
    s.tweens.add({targets:im,y:-12,duration:900,ease:"Quad.InOut",onComplete:()=>{im.setVisible(false);s.fxDust(d.x,GROUND_Y+2,1.5,.7)}});
  };
  return {solved:(flag,now)=>{if(flag===d.flag&&!shut())lift(now)},
    update:()=>{
      if(!shut())lift(false);
      else if(open){open=false;s.tweens.killTweensOf(im);im.setY(GROUND_Y+6).setVisible(true)} /* 重置、能力被收回：門再關上 */
    }};
}
/* 礦坑的高台：第一次往前走要二段跳踩上去；去過後面的房間就不用再做（回頭、舊存檔都不會被擋） */
const LEVER_LEAVE=45,LEVER_SETTLE=400; /* 按了發車以後，走開幾像素算取消；車停好後幾毫秒內的攻擊不算 */
const mapBootsNeed=w=>["map-7","map-r3"].some(k=>w.seen.includes(k))?"":"map-boots";

/* 發車桿：現在扳下去是發車還是叫車回來，問 view.leverAct；冒牌站跳出來的小怪還在，先打完 */
function mapLeverPart(room,d){
  const board=room.puzzle,foes=()=>FOES.off?0:room.s.mobs.getChildren().filter(m=>m.active&&!m.getData("dead")).length;
  const part=zoneControlPart(room,{...d,act:st=>board.view.leverAct(d.id,st),
    block:act=>act==="recall"&&board.host.state.room===8&&foes()?"先打倒冒牌站跳出來的小怪，再把車叫回來。":""});
  /* 連打攻擊不可以在車剛停好時又把它發出去：車還在動、或停好不到 0.4 秒，攻擊照常揮，不扳桿（往上照舊） */
  let moved=-1e9;
  const moving=()=>board.host.running||board.view.moving?.(),update=part.update;
  part.attackHold=()=>{if(moving())moved=room.s.time.now;return room.s.time.now-moved<LEVER_SETTLE};
  part.update=(...a)=>{if(moving())moved=room.s.time.now;update?.(...a)};
  return part;
}
/* 第 7 房解完後，兩岸發車桿可重複載人往返，不改已解狀態 */
function mapFerryPart(room,d){
  const base=mapLeverPart(room,d);
  const rightShore=()=>room.s.hero.x>(MAP_LAYOUTS[7].chasm.from+MAP_LAYOUTS[7].chasm.to)/2;
  return {
    r:base.r,glowAt:base.glowAt,attackHold:base.attackHold,
    mark:()=>room.opened("map-7")?"seen":base.mark(), /* 解開以後的往返工具不亮金 */
    use:()=>{
      if(!room.opened("map-7")){base.use();return}
      const right=rightShore();
      if(d.id==="launchW"&&right)room.mapFerry?.("right");
      else if(d.id==="launchE"&&!right)room.mapFerry?.("left");
      else room.say0("礦車在對岸，走近這一側的發車桿吧。");
    },
    update:base.update
  };
}
/* 往水晶礦道的捷徑開通了沒（主幹東翼那一邊也讀這裡；舊存檔的 trunk 旗標照認） */
const mapShortcutOpen=()=>{const w=Castle.world().zones["pro-03"];return !!(w?.short?.includes("trunk")||w?.solved?.includes("trunk"))}; /* 只讀不建（主幹也會問） */

/* 捷徑礦車：掛在升降籠的位置上（籠子的圖換成礦車），站上去就走。op＝這一房的開口代號；
   away＝主幹那一頭：沒打通時車還在地圖室，這邊只有鐵軌 */
function mapCartPart(room,d){
  const s=room.s,x=d.x,has=k=>s.textures.exists(k);
  if(has("m-rail"))s.add.tileSprite(x,GROUND_Y-2,150,16,"m-rail").setTileScale(16/48).setDepth(3.2);
  const plate=d.label?room.plate(x,GROUND_Y-86,d.label):null;
  let C=null,car=null,front=null,ropes=null;
  const sync=()=>{
    if(!C||!car?.active)return;
    const riding=room.passage?.riding?.C===C,shut=!!Passage.why(room,C.H.op);
    car.setVisible(!(d.away&&shut)).setTint(shut?0x8892aa:0xffffff);
    front?.setPosition(C.box.x,C.box.y-4).setVisible(riding);
    ropes.setVisible(riding);
  };
  const mount=()=>{
    if(C)return;C=room.passage?.holes.find(h=>h.op.id===d.op)?.cage;if(!C)return;
    C.box.removeAll(true); /* 換掉籠子的圖 */
    ropes=s.add.graphics();ropes.lineStyle(3,0x2a2e48,.95).lineBetween(-26,-44,-26,-640).lineBetween(26,-44,26,-640);
    car=s.add.image(0,2,has("m-cart-stone")?"m-cart-stone":"m-cart").setOrigin(.5,1).setDisplaySize(92,68);
    C.box.add([ropes,car]);
    if(has("m-cart-front"))front=s.add.image(x,GROUND_Y,"m-cart-front").setOrigin(.5,1).setDisplaySize(90,39).setDepth((s.heroVisual?.depth??s.hero.depth)+.05).setVisible(false);
    s.events.on("postupdate",sync); /* 換房捲動時世界暫停，車身靠這裡跟著籠子走 */
    sync();
  };
  return {arrive:mount,update:()=>{mount();if(plate)plate.setAlpha(1)},dispose:()=>s.events.off("postupdate",sync)};
}

function mapChestPart(room,d){
  const s=room.s,open=()=>zoneWorld(room.zoneId).chests.includes(d.id),base=d.base??GROUND_Y;
  const im=s.add.image(d.x,base+4,open()?"m-chest-open":"m-chest-shut").setOrigin(.5,1).setDisplaySize(72,62).setDepth(6.4);
  return {
    r:56,
    mark:()=>open()?"seen":"new",
    use:()=>{
      if(open()){room.say0("寶箱已經空了。");return}
      zoneWorld(room.zoneId).chests.push(d.id);
      if(s.textures.exists("m-chest-open"))im.setTexture("m-chest-open").setDisplaySize(72,62);
      zoneSfx("chest-open");playCue("loot-get");s.fxRing(d.x,base-36,0xffd98a,1.5);s.fxPillar(d.x,.8);
      s.heal(Math.round(s.maxhp*.3),false);grantMoonShards(1,"寶箱",false);save(true);
      s.floatText(d.x,base-90,"月光碎片 +1","#ffe694",22,false,"rgba(10,12,28,.88)");s.drawHud();
    }
  };
}

function mapNpcPart(room,d){
  const s=room.s,base=d.base??GROUND_Y;
  s.add.ellipse(d.x,base+4,72,12,0x000000,.42).setDepth(3);
  const im=s.textures.exists("m-npc")?s.add.image(d.x,base+4,"m-npc").setOrigin(.5,1).setDepth(8.2):null;
  if(im)im.setScale(164/im.height);
  room.plate(d.x,base-178,d.label||"老製圖師");
  let idx=0;
  return {
    r:68,
    mark:()=>idx?"seen":"new",
    use:()=>{const lines=d.lines||["沿路往右走，先學會查名冊。"];room.say0(lines[idx%lines.length]);idx++;playCue("npc-talk")},
    update:()=>{if(im)im.setFlipX(s.hero.x>d.x)}
  };
}

/* 前廳斷橋。上層是棧道（走主線）、下層是斷橋（通守衛）：擋人的牆只擋腳在棧道以下的人 */
function mapTeaserBridgePart(room,d){
  const s=room.s,base=d.base??GROUND_Y,repaired=()=>room.opened("map-8"),walk=d.walk,below=()=>s.hero.body.bottom>walk+1;
  mapChasm(s,d.from||560,d.to||850);
  s.add.image(d.x,base+18,repaired()?"m-bridge-3":"m-bridge-0").setOrigin(.5,1).setDisplaySize(320,68).setDepth(3.6);
  room.plate(d.x,base-64,repaired()?"橋已補好・可過橋進守衛房":"斷橋・需運石料補齊");
  const guardSeal=room.plate(980,GROUND_Y-204,"守衛房（未開）").setVisible(!repaired());
  const wallX=(d.from||560)-14;
  /* 棧道下的整條石樑、右端撐住棧道的石柱（下層走到柱子就停，碰不到棧道那一層的出口） */
  const stone=(x,y,w,h,tint,depth)=>s.textures.exists("raw-floor")
    ?s.add.tileSprite(x,y,w,h,"raw-floor").setTileScale(.34,.34).setTint(tint).setDepth(depth)
    :s.add.rectangle(x,y,w,h,0x3a3f55,1).setDepth(depth);
  stone((d.walkFrom+room.data.width)/2,walk+22,room.data.width-d.walkFrom,16,0x8d97b6,2.9);
  const pillar=stone(d.pillar,(walk+base)/2+12,40,base-walk-24,0xaab4d0,3.2);
  /* 沒補橋：缺口前一道從石樑垂到地面的鐵柵 */
  const fence=s.add.graphics().setDepth(6.6);
  fence.fillStyle(0x3a3f55,1).fillRect(wallX-20,walk+30,40,10).fillRect(wallX-20,base-60,40,8);
  for(let x=wallX-14;x<=wallX+14;x+=14){
    fence.fillStyle(0x2a2e48,1).fillRect(x-3,walk+30,6,base-walk-30);
    fence.fillStyle(0x8d94b8,.9).fillRect(x-3,walk+30,2,base-walk-30);
  }
  fence.setVisible(!repaired());
  room.walls.push({x:wallX,half:18,solid:true,art:{o:fence,top:walk+30,bottom:base},shake:()=>Barrier.shake(s,fence),on:()=>!repaired()&&below()},
    {x:d.pillar,half:20,solid:true,art:pillar,on:below});
  if(repaired()){
    room.addFloor(d.from||560,d.to||850);
    if(s.groundCollider)s.physics.world.removeCollider(s.groundCollider);
    s.groundCollider=s.physics.add.collider(s.hero,s.grounds,null,()=>s.hero.body.velocity.y>=-20&&s.hero.body.bottom<=GROUND_Y+14,s);
  }
  const putBack=x=>{s.hero.x=x;s.hero.body.updateCenter?.();room.lastX=x};
  return {
    solved:flag=>{if(flag==="map-8"){guardSeal.setVisible(false);fence.setVisible(false)}},
    update:()=>{
      guardSeal.setVisible(!repaired());fence.setVisible(!repaired());
      if(!repaired()&&below()&&s.hero.x>(d.from||560)+4){putBack(wallX-44);s.hero.body.setVelocityX(Math.min(0,s.hero.body.velocity.x))}
      if(s.hero.y>GROUND_Y+45){putBack((d.from||560)-46);s.hero.y=GROUND_Y-10;s.hero.body.setVelocity(0,0)}
    }
  };
}
function mapMineDecorPart(room){
  const s=room.s,B=GROUND_Y+4;
  if(s.textures.exists("m-crate")){
    s.add.image(190,B,"m-crate").setOrigin(.5,1).setDisplaySize(58,52).setDepth(3.4);
    s.add.image(244,B,"m-crate").setOrigin(.5,1).setDisplaySize(44,40).setDepth(3.3);
    s.add.image(965,B,"m-crate").setOrigin(.5,1).setDisplaySize(56,50).setDepth(3.4);
  }
  if(s.textures.exists("m-candle")){
    for(const cx of [140,700,860,1030]){
      const c=s.add.image(cx,B,"m-candle").setOrigin(.5,1).setScale(.3).setDepth(3.5);
      s.add.image(cx,B-c.displayHeight+4,"dress-glow").setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb454).setScale(1.1).setAlpha(.55).setDepth(3.6);
    }
  }
  if(s.textures.exists("m-rail-dead"))s.add.tileSprite(370,B-6,200,16,"m-rail-dead").setTileScale(16/48).setDepth(3.2); /* 讓出 x485～635 往下的坑口 */
  if(s.textures.exists("m-cart"))s.add.image(370,B-30,"m-cart").setDisplaySize(74,56).setDepth(3.5);
  /* 右側裂牆：沿用 release-v84 的 crack-wall.webp */
  const wx=1122;
  const face=s.textures.exists("m-crack-wall")
    ?s.add.image(wx,B+4,"m-crack-wall").setOrigin(.5,1).setDisplaySize(102,204)
    :s.add.rectangle(wx,B+4,84,204,0x3b4060).setOrigin(.5,1);
  face.setDepth(5.8);
  /* 看得到的裂牆就擋在這裡，不讓人穿過圖、走到房邊才被看不見的東西擋住 */
  const above=EdgeWall.build(s,wx+26,true,0,B-190).setDepth(5.7); /* v95 裂牆上面也砌滿：站在高處石台往右，以前是被空氣擋住 */
  room.walls.push({x:wx,half:26,solid:true,art:[face,above],msg:()=>"裂牆擋著。變成狼才撞得過去。",on:()=>s.form!=="狼"&&s.hero.x<wx});
  room.plate(wx-18,B-210,"裂牆・狼撞開");
  return {};
}

function mapAmbushPart(room,d){
  const s=room.s;let triggered=false;
  return {
    r:0,
    update:()=>{
      if(triggered||room.done(d.flag)||s.hero.x<=(d.triggerX||380))return;
      triggered=true;
      if(FOES.off){room.solve(d.flag);return}
      room.lockAmbush({flag:d.flag,mobs:d.mobs||[[640,"grimoire"],[820,"skeleton"]],say:"礦坑裡的飛書和骷髏湧出來了！打退牠們，路就會開。",clearText:"怪物打退了，路開了。"});
    }
  };
}

/* ===== 房間建構 ===== */
function mapRailRoom(board,bg,doorX,text,extraDoors=[]){
  const data=PuzzleRails.ROOM_DEFS[board],layout=MAP_LAYOUTS[board],key="map-"+board;
  const ctlType=id=>board===7&&id.startsWith("launch")?"map-ferry":/^(launch|pull:)/.test(id)?"map-lever":"ctl";
  const things=[
    {type:"puzzle",id:"next",logic:()=>MapRailsAdapter,board,flag:key,view:mapRailView,flags:mapRoomFlags(board)},
    ...Object.entries(layout.controls).map(([id,cfg])=>({type:ctlType(id),id,x:cfg.x,r:54})),
    ...extraDoors,
    {type:"map-door",id:"exit",x:doorX,flag:key}
  ];
  const gaps=layout.chasm?[layout.chasm]:layout.bridge?.from?[{from:layout.bridge.from,to:layout.bridge.to}]:[];
  return {name:data.name,width:layout.width,safe:true,bg,ledge:"wood",gaps,platforms:[],solve:key,hintBy:"老製圖師",
    clueText:board===8?()=>"斷橋 "+(zoneWorld("pro-03").puzzle?.["map-8"]?.br||0)+"/3":undefined,
    doneGoal:board===8?"目標：往左過橋進守衛房":board===7?"目標：往左進補橋總站":board===5?"目標：往右跳下礦車井":board===4?"目標：往右進換號":board===3?"目標：往右進兩段路":"目標：往右進轉盤間",things,...text};
}

/* ===== 註冊地圖室分區 ===== */
if(typeof Castle!=="undefined"&&typeof PuzzleRails!=="undefined"&&typeof ZONES!=="undefined"&&typeof zoneControlPart==="function"&&typeof guardData==="function"){
  Castle.registerPart("map-door",mapDoorPart);
  Castle.registerPart("map-lever",mapLeverPart);
  Castle.registerPart("map-ferry",mapFerryPart);
  Castle.registerPart("map-cart",mapCartPart);
  Castle.registerPart("map-chest",mapChestPart);
  Castle.registerPart("map-npc",mapNpcPart);
  Castle.registerPart("map-bridge-teaser",mapTeaserBridgePart);
  Castle.registerPart("map-mine-decor",mapMineDecorPart);
  Castle.registerPart("map-ambush",mapAmbushPart);
  Object.assign(ZONES.rooms,{
    "map-1":{name:"製圖前廳",width:1170,safe:true,entry:"to-trunk",bg:"m-bg-map-room",ledge:"wood",gaps:[{from:560,to:850}],platforms:[],hints:[],
      alias:{"to-map1":"to-map2"}, /* v93 名冊閣的門改成上層棧道走過去 */
      steps:[{x1:360,x2:520,top:GROUND_Y-115,mat:"brass"},{x1:500,x2:1170,top:GROUND_Y-235,mat:"brass"}], /* 石階＋棧道：走主線；下層斷橋通守衛 */
      goal:textTable(
        [()=>S.lit.includes("pro-03"),"目標：地圖室已點亮，可自由探索或回主幹"],
        [()=>zoneWorld("pro-03").solved.includes("map-8"),"目標：走下層過橋進守衛房"],
        "目標：踩石階上棧道，往右走"),
      intro:textTable(
        [()=>S.lit.includes("pro-03"),"航線已經恢復，下層過橋或回主幹都可以。"],
        [()=>zoneWorld("pro-03").solved.includes("map-8"),"斷橋已經補好了，走下層過橋進守衛房吧！"],
        "這裡是地圖室前廳，踩石階上棧道，就能往裡面走。"),
      things:[
        {type:"map-npc",id:"npc",x:240,label:"老製圖師",lines:["踩石階上棧道，往右走就是名冊閣。站牌只寫號碼、不寫城名，進房後點畫面上的「名冊」就能查各城是幾號！","下面那座斷橋通往守衛房，學會查名冊、一路運石到總站補好三段石料，就能走過去。"]},
        {type:"map-chest",id:"map-c1",x:355},
        {type:"map-bridge-teaser",id:"teaser",x:705,from:560,to:850,walk:GROUND_Y-235,walkFrom:500,pillar:1150,label:"斷橋・需運石料補齊"},
        {type:"door",id:"to-guard",x:980,to:"map-9",at:"back",need:"map-8",label:"守衛房"}
      ]},
    "map-2":mapRailRoom(2,"m-bg-map-room",1136,{
      earlyFight:true,mobs:[[585,"skeleton"],[755,"grimoire"]],
      afterMobs:{mobs:[[770,"skeleton"],[900,"grimoire"]],range:[300,940]},
      goal:"目標：把貨送到白塔城",
      intro:textTable(
        [()=>MapRosterUI.hasOpened(),"站牌只寫號碼，點「名冊」核對白塔城是幾號，再撥道岔發車。"],
        "站牌只寫號碼！點發亮的「名冊」查白塔城是幾號，再撥道岔發車。"),
      doneText:"白塔城收到貨了！右邊的門開了。",
      hints:[
        {at:18,text:"不知道白塔城是幾號？點發亮的「名冊」（城名號碼對照表）查一下。",now:()=>MapRosterUI.hasOpened()?"不知道白塔城是幾號？點「名冊」（城名號碼對照表）核對一下。":"不知道白塔城是幾號？點發亮的「名冊」（城名號碼對照表）查一下。"},
        {at:50,text:"查好白塔城的號碼後，撥動道岔讓亮起來的軌道連到那個號碼站，再拉發車桿。",glow:"next"},
        {at:90,text:"看好了，先按發亮的這一樣。",glow:"next",demo:"next"}]}),
    "map-3":mapRailRoom(3,"m-bg-map-room",1136,{
      goal:"目標：把貨送到金獅港",
      intro:"站牌只寫號碼，先點「名冊」查金獅港是幾號，再轉動中間的大轉盤。",
      doneText:"金獅港收到貨了！右邊的門開了。",
      hints:[
        {at:25,text:"點「名冊」查金獅港是幾號，再留意進站軌連到轉盤哪一邊。"},
        {at:80,text:"轉動轉盤，讓金色亮線指到目標站牌。",glow:"next"},
        {at:120,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-4":mapRailRoom(4,"m-bg-map-room",1700,{
      afterMobs:{mobs:[[1180,"skeleton"],[1360,"grimoire"]],range:[300,1500]},
      goal:textTable(
        [()=>(zoneWorld("pro-03").puzzle?.["map-4"]?.oi||0)>=2,"目標：往右進下一間"],
        ()=>{const i=zoneWorld("pro-03").puzzle?.["map-4"]?.oi||0,o=PuzzleRails.R4_ORDERS[Math.min(i,1)];return "目標：送往 "+o.city+"・"+o.room+"（"+i+"/2）"}),
      intro:"軌道分成了兩段，先看看名冊怎麼寫。",
      doneText:"兩趟都送達了！右邊通往換號的門開了。",
      hints:[
        {at:45,text:"點「名冊」留意城號與房碼有什麼對應。"},
        {at:90,text:"走錯了就再扳一次桿子，把車叫回來重來。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-5":mapRailRoom(5,"m-bg-map-room",1820,{
      goal:textTable(
        [()=>!zoneWorld("pro-03").puzzle?.["map-5"]?.sn,"目標：弄清楚新漆的號碼"],
        [()=>zoneWorld("pro-03").puzzle?.["map-5"].st>=2,"目標：往右跳下礦車井"],
        ()=>"目標：完成兩趟貨運（"+(zoneWorld("pro-03").puzzle?.["map-5"].st||0)+"/2）"),
      intro:"舊名冊有污漬，好像有條短程線可以去看看。",
      doneText:"兩趟貨運都送達了！右邊地板的礦車井打開了。",
      hints:[
        {at:45,text:"轉盤旁亮著鎖頭代表貨運未開，留意觀光線通往哪裡。"},
        {at:90,text:"看過新漆號碼後，舊號會劃掉，照新號碼送貨。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),
    "map-6":{name:"礦坑",width:1170,pier:true,safe:true,noReset:true,bg:"m-bg-mine",ledge:"wood",gaps:[],
      /* v95 二段跳在這裡拿到（一定比分揀室的蝠早）：左邊高台單跳上不去，踩上去石門才開 */
      platforms:[{x1:150,x2:330,top:275},{x1:740,x2:900,top:GROUND_Y-110}],solve:"map-ambush",hints:[],
      abilityPickup:{key:"airJump",x:690,ready:room=>room.opened("map-ambush"),
        riseText:"礦坑中間的石座升起來了！",hint:"石座的紋樣暗著。跳起來以後再跳一次，踩上左邊的高台。"},
      abilityRoute:{id:"map-boots",key:"airJump",kind:"doubleJump",fromX:330,toX:150,top:275,markX:240,safeBefore:430,safeAfter:430,refill:false,
        reason:"石門連著左邊的高台，要二段跳踩上去才會開。",where:"石座在房間中間，打退怪物就升起來。",doneText:"高台沉了一下，石門和坑口的鐵柵都開了！"},
      steps:[{x1:880,x2:1060,top:GROUND_Y-215,mat:"iron"},{x1:920,x2:1100,top:GROUND_Y-325,mat:"iron"}], /* v93 接右邊石台，跳回礦車井 */
      goal:"目標：打退礦坑裡的怪物",intro:"礦坑裡有動靜，小心周圍！",
      doneGoal:textTable(
        [(w,room)=>!mapBootsNeed(w,room)||room.routeDone("map-boots"),"目標：往左走，或跳下缺口到豎坑"],
        [(w,room)=>abilityUsable("airJump"),"目標：二段跳上左邊的高台"],
        (w,room)=>room.pickupGoal()),
      doneText:"伏擊清空了！左邊高台上有個月亮記號。",
      things:[
        {type:"map-mine-decor",id:"decor",x:585},
        {type:"map-ambush",id:"ambush",x:420,flag:"map-ambush",triggerX:300,mobs:[[620,"grimoire"],[810,"skeleton"]]},
        {type:"map-door",id:"exit",x:46,flag:"map-ambush",route:mapBootsNeed}
      ]},
    "map-7":{...mapRailRoom(7,"m-bg-mine",44,{
      goal:textTable(
        [()=>!zoneWorld("pro-03").puzzle?.["map-7"]?.u,"目標：到對岸看看鎖台"],
        "目標：返回東岸"),
      intro:"深谷走不過去，看看礦車能通到哪裡。",
      doneText:"雙向通車了！左邊的門開了。",
      hints:[
        {at:45,text:"東岸和西岸各有轉盤與道岔，留意亮線通到哪裡。"},
        {at:90,text:"到對岸開鎖後，從月台開車返回東岸。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]}),entry:"to-map6"},
    "map-8":{...mapRailRoom(8,"m-bg-station",45,{
      goal:textTable(
        [()=>(zoneWorld("pro-03").puzzle?.["map-8"]?.br||0)>=3,"目標：往左過橋進守衛房"],
        ()=>{const b=zoneWorld("pro-03").puzzle?.["map-8"]?.br||0,o=PuzzleRails.R8_ORDERS[Math.min(b,2)];return "目標：送三趟石料補橋（"+b+"/3）下一站："+o.city}),
      intro:"總站的招牌好像不太對勁，仔細核對名冊。",
      doneText:"斷橋補好了！左邊的守衛門開了，過橋吧！",
      hints:[
        {at:45,text:"注意站牌上的徽章、軌道顏色與名字是不是都對得上名冊。"},
        {at:90,text:"亮起來的機關可以先動。",glow:"next"},
        {at:135,text:"看好了，下一步按這裡。",glow:"next",demo:"next"}]},
      [{type:"door",id:"to-guard",x:52,to:"map-9",at:"back",need:"map-8",label:"守衛房"}]),entry:"to-map7",foes:["skeleton","grimoire"]}, /* 送到冒牌站會跳出來 */
    "map-9":{name:"守衛房",width:1170,arena:true,bg:"m-bg-map-room",ledge:"wood",gaps:[],
      platforms:[{x1:220,x2:380,top:GROUND_Y-120},{x1:790,x2:950,top:GROUND_Y-120}], /* v92 浮台降到 120：裸裝單跳穩穩上得去 */
      questData:mapGuardData,make:scene=>new GuardRoom(scene,mapGuardData(),"map-9"),
      things:[{type:"door",id:"back",x:1080}]},
    "map-10":{name:"廢礦道",width:1170,safe:true,bg:"m-bg-mine",ledge:"wood",gaps:[],platforms:[{x1:520,x2:760,top:GROUND_Y-115}],hints:[],
      goal:"目標：探索廢礦道",intro:"穿過裂牆進到廢礦道了，看看裡面藏了什麼。",
      things:[
        {type:"map-chest",id:"map-c2",x:640,base:GROUND_Y-115},
        {type:"map-chest",id:"map-c3",x:900}
      ]}
  });

  const edge=(id,dir,to,at,extra)=>({id,dir,to,at,...extra});
  const grid=(x,y,w=1)=>({x,y,w,h:1});
  const cell=(name,g,extra)=>({name,grid:g,bg:"m-bg-map-room",ledge:"wood",built:!!ZONES.rooms[extra?.key],...extra});
  const rooms={
    "map-1":["製圖前廳",grid(3,0)],
    "map-2":["名冊閣",grid(4,0)],
    "map-3":["轉盤間",grid(5,0)],
    "map-4":["兩段路",grid(6,0)],
    "map-5":["換號",grid(7,0)],
    "map-6":["礦坑",grid(7,1),{bg:"m-bg-mine"}],
    "map-7":["自己上車",grid(6,1),{bg:"m-bg-mine"}],
    "map-8":["補橋總站",grid(4,1,2),{bg:"m-bg-station"}],
    "map-9":["守衛房",grid(3,1),{kind:"guard",bg:"m-bg-map-room",bossId:"pro-03"}],
    "map-10":["廢礦道",grid(8,1),{kind:"secret",bg:"m-bg-mine",ability:"wolf"}]
  };
  Castle.registerZone("pro-03",{
    name:"地圖室",prefix:"地圖室",chapter:"pro",stageId:"pro-03",gateKey:"地圖室",legacyDefaultOpen:true,built:true,
    start:"map-1",fallback:"trunk-hall",bgm:"atlas",
    chests:["map-c1","map-c2","map-c3"],
    shorts:["trunk"],
    solved:["map-2","map-3","map-4","map-5","map-ambush","map-7","map-8","trunk"],
    textures:MAP_TEX,
    rooms:Object.fromEntries(Object.entries(rooms).map(([key,[name,g,extra]])=>[key,cell(name,g,{...extra,key})])),
    openings:{
      "map-1":[edge("to-trunk","left","trunk-east","to-map1"),edge("to-map2","right","map-2","to-map1",{y:GROUND_Y-235,land:[1080,GROUND_Y-235]}),
        edge("to-guard","down","map-9","to-map1",{kind:"door",need:"map-8"})],
      "map-2":[edge("to-map1","left","map-1","to-map2",{y:GROUND_Y}),edge("to-map3","right","map-3","to-map2",{need:"map-2"})],
      "map-3":[edge("to-map2","left","map-2","to-map3"),edge("to-map4","right","map-4","to-map3",{need:"map-3"})],
      "map-4":[edge("to-map3","left","map-3","to-map4"),edge("to-map5","right","map-5","to-map4",{need:"map-4"})],
      "map-5":[edge("to-map4","left","map-4","to-map5"),edge("to-map6","down","map-6","to-map5",{pass:"hole",x:1740,land:[1560,GROUND_Y],need:"map-5",needMsg:"兩趟貨運送到了，礦車井的鐵柵才會打開。"})],
      "map-6":[edge("to-map5","up","map-5","to-map6",{pass:"hole",x:1000,land:[1000,GROUND_Y]}),edge("to-map7","left","map-7","to-map6",{need:"map-ambush",needRoute:mapBootsNeed,toX:1420}),
        edge("to-secret","right","map-10","to-map6",{ability:"wolf"})],
      "map-7":[edge("to-map6","right","map-6","to-map7",{toX:100}),edge("to-map8","left","map-8","to-map7",{need:"map-7",toX:1810})],
      "map-8":[edge("to-map7","right","map-7","to-map8",{toX:300}),edge("to-guard","left","map-9","to-map8",{kind:"door",need:"map-8",toX:980})],
      "map-9":[edge("to-map8","right","map-8","to-guard",{toX:480}),edge("to-map1","up","map-1","to-guard",{kind:"door"})],
      "map-10":[edge("to-map6","left","map-6","to-secret")]
    },
    extra:{
      free:()=>Array.isArray(S.lit)&&S.lit.includes("pro-03"),
      enter(){
        const z=Castle.zone("pro-03"),here=[Castle.world().room,zoneWorld("pro-03").here].find(k=>z.rooms[k]?.built);
        const key=questState("pro-03").pass&&!S.lit.includes("pro-03")?"map-9":here||z.start;
        Zones.enter(key,key==="map-9"?"back":"");
      }
    }
  });
}

/* 守衛沿用 v73 失序的地圖冊：題目、招式、數值全照 quest-rooms.js，只換場地與台詞 */
function mapGuardData(){
  return guardData("pro-03",{platforms:ZONES.rooms["map-9"].platforms,exit:1080,startX:980,
    talk:{exit:"回地圖室",tipAsk:"走近失序的地圖冊，頭上出現符號就按上。",tipPass:"考驗已通過：走近地圖冊按上，直接開戰。",
      tipWon:"航線恢復了。",retry:"再想一想",goalAsk:"目標：接受地圖冊的考驗",goalFight:"目標：馴服失序的地圖冊"},
    guard:{bg:"m-bg-map-room",exit:["map-1","to-guard"],after:["回地圖室看看","map-1","to-guard"],notes:MAP_NOTES}});
}
