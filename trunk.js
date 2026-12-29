"use strict";
/* v84 中央主幹：底層大廳、東翼樓梯、西翼豎井、上層迴廊，加上歇腳間與月光試煉場。
   舊信使長廊的東西都搬到這裡：各區的門（含點亮後的樣子）、尾端寶箱、點亮後的城堡變化、主線字幕與變身示範區。
   C 節範圍：x ∈ [-1, 2], y ∈ [-1, 2]。雲渡口在 pier.js。 */
(function registerTrunk(){
  if(typeof Castle==="undefined"||typeof ZONES==="undefined")return;
  const ART="assets/hd84/",OLD="assets/hd82/";
  const TEX={"t-bg-hall-low":ART+"bg-hall-low.webp","t-bg-hall-east":ART+"bg-hall-east.webp","t-bg-hall-west":ART+"bg-hall-west.webp",
    "t-bg-hall-up":ART+"bg-hall-up.webp","t-bg-trial":ART+"bg-trial.webp",
    ...Object.fromEntries(["arch-exit","ladder","shutter","crack-wall","crack-wall-broken","stairs-up","stairs-down"].map(n=>["t-"+n,ART+n+".webp"])),
    ...Object.fromEntries(["door-hall","door-hall-on","door-map","door-map-on","door-sort","door-sort-on","door-reply","door-reply-on",
      "chest-shut","chest-open","fence-iron","sign-stone","reset-bell","deco-bell","deco-tube","deco-gear","deco-letter","deco-floor-line"].map(n=>["t-"+n,OLD+n+".webp"])),
    "t-door-boss":"assets/hd27/door-boss.webp","t-door-lit":"assets/hd27/door-lit.webp",
    "p93-rest-arch":"assets/hd93/door-rest-arch.webp",
    /* 第 1 章升降台（底層大廳的裂口上）：跟 zone-ch1.js 同鍵同檔，兩邊都列，換區時才不會把正在用的圖丟掉 */
    "c1-lift":"assets/hd90/trunk/lift.webp","c1-lift-chain":"assets/hd90/trunk/lift-chain.webp",
    /* 東翼的地圖室捷徑礦車：跟 zone-map.js 同鍵同檔 */
    "m-cart-stone":"assets/hd86/cart-stone.webp","m-cart-front":"assets/hd86/cart-front.webp","m-rail":"assets/hd86/rail.webp"
  };
  const plate=(s,x,y,text,color="#fff4d6",size=19)=>s.add.text(x,y,text,{fontFamily:FLOAT_FONT,fontSize:size+"px",fontStyle:"bold",color,stroke:"#120a1c",strokeThickness:5,padding:{top:2,bottom:2}}).setOrigin(.5).setDepth(9.2);

  Object.assign(ZONE_PARTS,{
    /* 看得到的出口與擺設（樓梯、拱門、鐵柵…）；走法由房間開口決定 */
    prop(room,d){
      const s=room.s,im=zoneImg(s,d.tex,d.x,d.base+(d.dy??6),d.h,d.depth||3.4,d.w);
      if(d.flip)im.setFlipX(true);
      if(!d.noShadow)softShadow(s,d.x,d.base+5,im.displayWidth*.9,14,.45);
      if(d.label)room.plate(d.x,d.labelY??d.base-d.h-14,d.label);
      return {};
    },
    /* 舊式探索關卡與 Boss 的大門：老師沒開就上鎖，點亮後門換樣子 */
    zonedoor(room,d){
      const s=room.s,boss=d.zone==="boss",B=d.base,name=boss?"迷途信使":ROOMS.find(r=>r.id===d.zone).name;
      softShadow(s,d.x,B+5,150,16,.6);
      const im=s.add.image(d.x,B+8,zoneStandIn(s,126,236)).setOrigin(.5,1).setDepth(3.4);
      const lock=s.add.image(d.x,B+8,hallLockTexture(s)).setOrigin(.5,1).setScale(.5).setDepth(3.5);
      const title=room.plate(d.x,B-272,name),sub=plate(s,d.x,B-248,"","#c6cff0",16);
      let sig="";
      const sync=()=>{
        const u=roomUnlock(d.zone),lit=boss?hasSeal():u.open&&S.lit.includes(d.zone),next=!boss&&nextRoom()?.id===d.zone;
        const key=[u.open,lit,next,u.reason].join("|");if(key===sig)return;sig=key;
        const art=boss?(u.open?"t-door-lit":"t-door-boss"):"t-door-"+d.art+(lit?"-on":"");
        if(s.textures.exists(art))im.setTexture(art);
        im.setDisplaySize(Math.round(236*im.width/im.height),236);
        if(!u.open)im.setTint(0x5c5a74);else if(boss)im.setTint(0xd8b0ff);else im.clearTint();
        lock.setVisible(!u.open);
        title.setColor(!u.open?"#9aa0bd":lit||next?"#f6d98a":"#fff4d6");
        sub.setText(!u.open?"還沒開放":boss?(lit?"✓ 封印完成":"全班封印戰"):lit?"✓ 已點亮":next?"★ 推薦下一站":"");
      };
      sync();
      return {r:84,update:sync,
        mark:()=>!roomUnlock(d.zone).open?"shut":(boss?hasSeal():S.lit.includes(d.zone))?"seen":"new",
        use:()=>{
          const u=roomUnlock(d.zone);
          if(!u.open){lockedMsg(d.zone);room.say0("🔒 "+u.reason);return}
          const cw=Castle.world();cw.zone=room.zoneId;cw.room=room.key;cw.entry=d.id; /* 打完回到這扇門前 */
          playSfx("door");
          if(boss)showBoss();else openRoom(d.zone);
        }};
    },
    /* 各區捷徑的回程口：另一頭還沒打開時看得到、過不去 */
    shortcut(room,d){
      const s=room.s,open=()=>!!Castle.world().zones[d.zone]?.short?.includes(d.flag);
      if(d.to&&open()){d.base=GROUND_Y;d.labelY=GROUND_Y-d.h-14} /* 梯子放下來了：碰得到地面 */
      const im=zoneImg(s,open()&&d.openTex?d.openTex:d.tex,d.x,d.base+(d.dy??6),d.h,d.depth||3.2,d.w);
      if(!open())im.setTint(0xb8bdd8);
      const name=room.plate(d.x,d.labelY??d.base-d.h-14,d.label);
      /* 做好的區被老師關掉時，捷徑也標成鎖住 */
      const shut=()=>!!Castle.zone(d.zone)?.built&&!Castle.isOpen(d.zone),sync=()=>name.setText(d.label+(shut()?"（未開）":""));
      sync();
      /* d.to＝打通以後按上走回那一區（沒寫的只是看得到的回程口） */
      return {r:56,above:d.above||90,syncGates:sync,mark:()=>open()&&!shut()?"seen":"shut",use:()=>{
        if(shut())room.say0(Castle.gateStatus(d.zone).reason);
        else if(open()&&d.to&&ZONES.rooms[d.to])room.go(d.to,d.toAt);else room.say0(open()?"這條捷徑通了。":d.msg)}};
    },
    /* 燭台：打破掉愛心；剛打掉的不會馬上長回來 */
    candle(room,d){
      const s=room.s,id="c:"+d.id;
      if(typeof Castle!=="undefined"&&!Castle.canSpawnMob(room.key,id))return {};
      s.addCandle(d.x);const c=s.candles.at(-1);let gone=false;
      return {update:()=>{if(!gone&&(!c.active||!c.getData("on"))){gone=true;Castle.markMobKilled(room.key,id)}}};
    },
    /* 舊長廊尾端寶箱（點亮三間，鐵柵升起） */
    hallchest(room,d){
      const s=room.s;s.hallChest=null;s.buildHallChest(d.x,d.sign);
      return {r:90,
        mark:()=>S.hallChest?"seen":hallChestOpenable()?"new":"shut",
        use:()=>{if(S.hallChest){room.say0("寶箱已經空了。");return}s.openHallChest()}};
    },
    /* 點亮各區後，主幹多一樣變化（只加不減） */
    litdeco(room,d){
      const s=room.s,calm=s.fxReduced,has=k=>s.textures.exists(k),add=Phaser.BlendModes.ADD;
      let made=false;
      const hang=(x,y,key,h,depth)=>{const im=s.add.image(x,y,key).setOrigin(.5,0).setDepth(depth);im.setScale(h/im.height);return im};
      const build=()=>{
        if(made||!S.lit.includes(d.zone))return;made=true;
        if(d.kind==="bells"&&has("t-deco-bell"))d.xs.forEach((x,i)=>{
          const b=hang(x,-4,"t-deco-bell",104-(i%2)*18,1.6).setAngle(calm?0:-7);
          if(!calm)s.tweens.add({targets:b,angle:7,duration:1500+(i%3)*190,delay:i*230,yoyo:true,repeat:-1,ease:"Sine.InOut"});
        });
        else if(d.kind==="tubes"&&has("t-deco-tube"))d.xs.forEach(x=>{
          s.add.image(x,110,"dress-glow").setBlendMode(add).setTint(0xffc97a).setAlpha(.28).setDisplaySize(130,130).setDepth(1.55);
          hang(x,-6,"t-deco-tube",124,1.7);
        });
        else if(d.kind==="gears"&&has("t-deco-gear"))for(const [dx,y,size,dir] of [[0,120,104,1],[80,162,68,-1],[-66,170,52,-1]]){
          const im=s.add.image(d.x+dx,y,"t-deco-gear").setDisplaySize(size,size).setTint(0xb9aa96).setDepth(1.4);
          if(!calm)s.tweens.add({targets:im,angle:360*dir,duration:size*150,repeat:-1});
        }
        else if(d.kind==="letters"&&has("t-deco-letter"))for(let i=0;i<10;i++){
          const x=160+i*158,y=78+(i*67)%110,im=s.add.image(x,y,"t-deco-letter").setDepth(6.3).setAlpha(.85).setAngle((i*37)%30-15);
          im.setScale((28+(i*13)%14)/im.height);
          if(!calm)s.tweens.add({targets:im,y:y-16-(i%3)*6,angle:-im.angle,duration:2400+(i%4)*430,yoyo:true,repeat:-1,ease:"Sine.InOut"});
        }
        else if(d.kind==="line"&&has("t-deco-floor-line"))for(let x=d.from,i=0;x<d.to;x+=230,i++){
          const w=Math.min(235,d.to-x),im=s.add.image(x,GROUND_Y+17,"t-deco-floor-line").setOrigin(0,.5).setScale(.5).setCrop(0,0,w*2,35).setDepth(3.4).setAlpha(calm?.9:0);
          if(!calm)s.tweens.add({targets:im,alpha:.8,delay:i*260,duration:420});
        }
      };
      build();
      return {update:build};
    },
    /* v92 看得到、之後才拿得到的壁龕：石框裡一個箱子；沒做出指定的能力動作前，前面擋著一道矮牆 */
    niche(room,d){
      const s=room.s,B=d.base,g=s.add.graphics().setDepth(3.15),front=stoneSlab(s,d.x-52,B-32,104,32).setDepth(6.5);
      g.fillStyle(0x0b0e22,.85).fillRoundedRect(d.x-52,B-94,104,96,{tl:40,tr:40,bl:2,br:2});g.lineStyle(4,0x6c7398,.95).strokeRoundedRect(d.x-52,B-94,104,96,{tl:40,tr:40,bl:2,br:2});
      room.plate(d.x,B-110,d.label);
      return {update:()=>front.setVisible(!room.routeDone(d.route)&&!zoneWorld(room.zoneId).chests.includes(d.chest))};
    },
    /* 回到房間入口（試煉場深處的鈴，免得沒魔力時回不去） */
    homebell(room,d){
      const s=room.s;softShadow(s,d.x,d.base+4,80,14,.6);zoneImg(s,"t-reset-bell",d.x,d.base+5,82,6.4);
      room.plate(d.x,d.base-104,"回入口");
      return {r:56,mark:()=>"seen",use:()=>{playCue("prop-bell",1.2);room.place(d.to);s.fxPillar(d.to,.9)}};
    },
    /* 月光試煉場（舊長廊的變身示範）：斷橋的風、鐵柵 */
    trial(room,d){
      const s=room.s;
      room.walls.push({x:d.wind,half:5,solid:false,on:()=>s.form==="人",msg:()=>"橋下的風太大，跳不過去。用狼衝，或變蝠飛過去。"});
      const fence=s.textures.exists("t-fence-iron");
      if(fence)for(let i=-1;i<=1;i++){const im=s.add.image(d.fence+i*17,GROUND_Y+6,"t-fence-iron").setOrigin(.5,1).setDepth(6.6);im.setScale(262/im.height)}
      else zoneImg(s,"t-shutter",d.fence,GROUND_Y+6,262,6.6,70);
      softShadow(s,d.fence,GROUND_Y+4,90,16,.7);
      room.walls.push({x:d.fence,half:22,solid:true,on:()=>s.form!=="霧"&&s.hero.body.bottom>GROUND_Y-252,
        msg:()=>"鐵柵擋住了：用霧穿過去，或用蝠從上面飛過。"});
      return {};
    },
    /* 月光碎片：沿用舊示範區的識別碼，拿過的不再生 */
    shard(room,d){
      const s=room.s,taken=(S.shardsCollected||[]).includes(d.id);
      const glow=s.add.ellipse(d.x,d.y,64,64,0xf3d27a,.22).setDepth(7);
      const t=s.add.text(d.x,d.y,"☾",{fontSize:"44px",color:"#f3d27a",stroke:"#7a5a08",strokeThickness:3}).setOrigin(.5).setDepth(8);
      const lab=s.add.text(d.x,d.y+38,"月光碎片",{fontSize:"15px",color:"#fff4d6",stroke:"#000",strokeThickness:3}).setOrigin(.5).setDepth(8);
      if(taken){glow.setVisible(false);t.setVisible(false);lab.setVisible(false)}
      else s.tweens.add({targets:[t,glow],y:"-=8",duration:900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      (s.shardPickups||=[]).push({id:d.id,x:d.x,y:d.y,taken,glow,t,lab});
      return {};
    }
  });

  const MAP={"trunk-west":[0,1],"trunk-hall":[1,1],"trunk-east":[2,1],"trunk-upper":[1.5,0],"rest":[1,2],"trial-field":[2,2]};
  const LINKS=[["trunk-west","trunk-hall"],["trunk-hall","trunk-east"],["trunk-east","trunk-upper"],["trunk-upper","trunk-west"],["trunk-hall","rest"],["trunk-hall","trial-field"]];
  const NAMES={"trunk-hall":"底層大廳","trunk-east":"東翼樓梯","trunk-upper":"上層迴廊","trunk-west":"西翼豎井","rest":"歇腳間","trial-field":"月光試煉場"};
  const room=(key,o)=>({name:NAMES[key],node:key,width:1700,ledge:"stone",bgTop:true,gaps:[],platforms:[],bgm:"explore",hints:[],things:[],...o});

  Object.assign(ZONES.rooms,{
    "trunk-hall":room("trunk-hall",{bg:"t-bg-hall-low",
      mobs:[[960,"skeleton"]],
      alias:{trialDoor:"to-trial","door-pro-02":"to-hall1","hall-ladder":"short-hall"}, /* v93 門與梯子改成升降籠 */
      goal:"目標：選一條路出發",intro:"左右通往兩翼。右邊兩台升降籠，一台到信使大廳，一台到月光試煉場。",
      things:[
        {type:"candle",id:"a",x:390},
        {type:"door",id:"restDoor",x:540,to:"rest",label:"歇腳間",tex:"p93-rest-arch",h:240},
        {type:"c1rift",id:"rift",x:700},
        {type:"zone-sign",id:"sign-short",x:900,text:"信使大廳",when:()=>hallShortcutOpen()},
        {type:"candle",id:"b",x:990},
        {type:"zone-sign",id:"sign-hall",x:1180,text:"信使大廳"},
        {type:"litdeco",id:"deco-tubes",zone:"pro-02",kind:"tubes",xs:[420,700,1000,1330]},
        {type:"candle",id:"c",x:1630}]}),
    "trunk-east":room("trunk-east",{bg:"t-bg-hall-east",
      platforms:[{x1:760,x2:960,top:360},{x1:1040,x2:1345,top:256},{x1:540,x2:660,top:235}],
      steps:[{x1:1180,x2:1340,top:145}], /* v93 第三階：跳上天花板缺口 */
      alias:{"stairs-up":"to-upper","door-pro-03":"to-map1","map-shutter":"short-map"},
      mobs:[[640,"skeleton"],[990,"imp"]],
      /* v92 高處壁龕：化蝠飛到才打得開（二段跳踩得到那一層也不算） */
      abilityRoute:{id:"niche-bat",key:"bat",kind:"fly",fromX:540,toX:660,top:235,refill:false,safeBefore:500,safeAfter:700,markX:690,markY:185,
        reason:"高處的箱子扣著，要從空中飛上來才打得開。"},
      goal:"目標：踩著石台，跳上天花板的缺口",intro:"東翼。石台一階一階通到天花板的缺口。",
      things:[
        {type:"map-cart",id:"cart-map",op:"short-map",x:320,away:true},
        {type:"zone-sign",id:"sign-map",x:320,text:"地圖室",when:()=>mapShortcutOpen()},
        {type:"candle",id:"a",x:500},
        {type:"niche",id:"niche-bat",x:600,base:235,label:"高處壁龕",route:"niche-bat",chest:"trunk-bat"},
        {type:"chest",id:"trunk-bat",x:600,base:235,tex:"t-",needRoute:"niche-bat"},
        {type:"litdeco",id:"deco-line",zone:"pro-03",kind:"line",from:120,to:1405}]}),
    "trunk-upper":room("trunk-upper",{bg:"t-bg-hall-up",
      mobs:[[640,"grimoire"],[1150,"skeleton"]],
      steps:[{x1:760,x2:940,top:360},{x1:920,x2:1100,top:250},{x1:800,x2:980,top:140}], /* v93 三階通往回信室頂口 x890（避開 x640 籠與 x1210 Boss 門） */
      alias:{"stairs-down":"from-east","door-pro-05":"to-reply1","reply-ladder":"short-reply"},
      goal:"目標：看看高處的通道與門",intro:"上層迴廊。中間石台通往回信室，左邊往西翼，右邊地板的缺口通到東翼。",
      things:[
        {type:"hallchest",id:"hall-chest",x:250,sign:390},
        {type:"candle",id:"a",x:540},
        {type:"zonedoor",id:"door-boss",x:1210,zone:"boss"},
        {type:"candle",id:"b",x:1380},
        {type:"litdeco",id:"deco-letters",zone:"pro-05",kind:"letters"}]}),
    "trunk-west":room("trunk-west",{width:1170,bg:"t-bg-hall-west",
      steps:[{x1:340,x2:500,top:360},{x1:0,x2:280,top:256},{x1:645,x2:840,top:362},{x1:900,x2:1170,top:256}], /* v93 左上兩階往分揀前廳（避開地面 x200～350 的捷徑籠），右邊兩階往上層迴廊 */
      alias:{"door-pro-04":"to-sort1","sort-wall":"short-sort"},
      mobs:[[760,"gargoyle"],[570,"skeleton"]],
      /* v92 矮牆壁龕：化狼鑽過矮拱才打得開；不擋路，人照樣走得過去 */
      abilityRoute:{id:"niche-wolf",key:"wolf",kind:"crawl",fromX:830,toX:950,block:false,refill:false,safeBefore:795,safeAfter:990, /* 離右邊緣遠一點：狼點一下衝完不會直接衝出房間 */
        reason:"矮牆後的箱子扣著，扣環在矮拱裡面。"},
      goal:"目標：左邊回城門，高台往上層",intro:"西翼豎井。跳上石台，從右上方走到上層迴廊。",
      things:[
        {type:"candle",id:"a",x:560},
        {type:"niche",id:"niche-wolf",x:890,label:"矮牆壁龕",route:"niche-wolf",chest:"trunk-wolf"},
        {type:"chest",id:"trunk-wolf",x:890,tex:"t-",needRoute:"niche-wolf"},
        {type:"candle",id:"b",x:1040},
        {type:"litdeco",id:"deco-bells",zone:"pro-01",kind:"bells",xs:[120,320,560]},
        {type:"litdeco",id:"deco-gears",zone:"pro-04",kind:"gears",x:760}]}),
    "trial-field":room("trial-field",{bg:"t-bg-trial",
      gaps:[{from:430,to:610}],platforms:[{x1:1290,x2:1500,top:GROUND_Y-260}],
      entry:"fromHall",
      goal:"目標：用月光能力拿三片碎片",intro:"狼能衝過斷橋，霧能穿鐵柵，蝠能飛上高台。入口的升降籠可以回大廳。",
      things:[
        {type:"trial",id:"trial",wind:520,fence:960},
        {type:"shard",id:"demo-bridge",x:720,y:GROUND_Y-48},
        {type:"homebell",id:"home-mid",x:830,to:150}, /* v92 過了橋、過不了鐵柵（沒霧或沒魔）也回得去 */
        {type:"shard",id:"demo-fence",x:1110,y:GROUND_Y-48},
        {type:"shard",id:"demo-platform",x:1395,y:GROUND_Y-304},
        {type:"homebell",id:"home",x:1630,to:150}],
      signs:[[520,250,"斷橋・狼衝或蝠飛"],[960,168,"鐵柵・霧穿"],[1270,300,"高台・蝠飛"]]})
  });

  Castle.registerZone("trunk",{
    name:"中央主幹",prefix:"主幹",chapter:"pro",stageId:"hall",gateKey:"",legacyDefaultOpen:true,built:true,
    start:"trunk-hall",fallback:"trunk-hall",bgm:"explore",
    restRooms:["rest"],echoes:["echo-trunk"],solved:["ch1-crack"],chests:["trunk-bat","trunk-wolf"],
    textures:TEX,map:MAP,links:LINKS,names:NAMES,
    rooms:{
      "trunk-hall":{name:"底層大廳",kind:"trunk",grid:{x:0,y:0,w:2,h:1},bg:"t-bg-hall-low",ledge:"stone",bgm:"explore",width:1700},
      "trunk-east":{name:"東翼樓梯",kind:"trunk",grid:{x:2,y:0,w:1,h:1},bg:"t-bg-hall-east",ledge:"stone",bgm:"explore",width:1700,chests:["trunk-bat"]},
      "trunk-upper":{name:"上層迴廊",kind:"trunk",grid:{x:0,y:-1,w:3,h:1},bg:"t-bg-hall-up",ledge:"stone",bgm:"explore",width:1700,echoId:"echo-trunk"},
      "trunk-west":{name:"西翼豎井",kind:"trunk",grid:{x:-1,y:-1,w:1,h:3},bg:"t-bg-hall-west",ledge:"stone",bgm:"explore",width:1170,chests:["trunk-wolf"]},
      "rest":{name:"歇腳間",kind:"rest",grid:{x:0,y:1,w:1,h:1},width:1170,restId:"rest-hall"},
      "trial-field":{name:"月光試煉場",kind:"trunk",grid:{x:1,y:1,w:1,h:1},bg:"t-bg-trial",ledge:"stone",bgm:"explore",width:1700}
    },
    openings:{
      "trunk-west":[
        {id:"to-square",dir:"left",to:"square",at:"edge-trunk",y:GROUND_Y,band:[290,470], /* 霧只擋地面這一段，左上往分揀室的口留著 */
          ready:()=>zoneEngineDone(),needMsg:"這條路要從城門那邊打通：走吊橋進城，打開城門和內門。"},
        {id:"to-upper",dir:"right",to:"trunk-upper",at:"from-west",kind:"shaft",y:256,toX:120,toY:GROUND_Y},
        {id:"to-hall",dir:"right",to:"trunk-hall",at:"from-west",y:GROUND_Y},
        {id:"to-sort1",dir:"left",to:"sort-1",at:"to-trunk",y:256,grate:true,band:[0,285],needMsg:"分揀室還沒開放。"}, /* v93 分揀室：西翼高台左緣 */
        {id:"short-sort",dir:"up",to:"sort-8",at:"short-sort",pass:"ride",x:275,land:[420,GROUND_Y],
          ready:()=>{const w=zoneWorld("pro-04");return w.short.includes("trunk")||w.solved.includes("sort-short")},
          needMsg:"這條廢信滑道要從分揀室那一邊打通。"}
      ],
      "trunk-hall":[
        {id:"from-west",dir:"left",to:"trunk-west",at:"to-hall",toX:1086,toY:GROUND_Y},
        {id:"to-east",dir:"right",to:"trunk-east",at:"from-hall"},
        {id:"to-rest",dir:"down",to:"rest",at:"exit",kind:"door"},
        {id:"to-trial",dir:"down",to:"trial-field",at:"fromHall",pass:"ride",stopOnly:true,x:1470,land:[1335,GROUND_Y]},
        {id:"to-pier",dir:"left",to:"cloud-pier",at:"ferry",pass:"boat",x:230,w:200,land:[375,GROUND_Y]},
        {id:"to-lift",dir:"down",to:"ch1-lift",at:"up",pass:"ride",stopOnly:true,x:700,land:[805,GROUND_Y]}, /* v93 裂口升降籠 */
        {id:"to-hall1",dir:"down",to:"hall-1",at:"to-trunk",pass:"ride",stopOnly:true,x:1180,land:[1060,GROUND_Y]}, /* v93 郵袋輸送籠 → 信使大廳 */
        {id:"short-hall",dir:"down",to:"hall-8",at:"short-hall",pass:"ride",stopOnly:true,veil:true,x:900,w:100,land:[1010,GROUND_Y], /* v93 大廳捷徑的貨運升降籠 */
          ready:()=>hallShortcutOpen(),needMsg:"這台升降籠要從信使大廳那一邊打開。"}
      ],
      "trunk-east":[
        {id:"from-hall",dir:"left",to:"trunk-hall",at:"to-east"},
        {id:"to-map1",dir:"right",to:"map-1",at:"to-trunk",y:GROUND_Y,grate:true}, /* v93 走過右邊進地圖室 */
        {id:"short-map",dir:"down",to:"map-8",at:"short-map",pass:"ride",stopOnly:true,x:320,land:[460,GROUND_Y], /* v93 地圖室的捷徑礦車 */
          ready:()=>mapShortcutOpen(),needMsg:"軌道要從地圖室那一邊接通。"},
        {id:"to-upper",dir:"up",to:"trunk-upper",at:"from-east",pass:"hole",x:1255,land:[1100,GROUND_Y]},
        {id:"to-ch1",dir:"down",to:"ch1-lift",at:"from-east",pass:"ride",stopOnly:true,x:1540,w:100,land:[1425,GROUND_Y]}
      ],
      "trunk-upper":[
        {id:"from-west",dir:"left",to:"trunk-west",at:"to-upper",toX:1070,toY:256},
        {id:"from-east",dir:"down",to:"trunk-east",at:"to-upper",pass:"hole",x:1570,land:[1420,GROUND_Y]},
        {id:"to-reply1",dir:"up",to:"reply-1",at:"to-trunk",pass:"hole",x:890,land:[760,GROUND_Y]}, /* v93 回信室：上層迴廊三階石台頂口 */
        {id:"short-reply",dir:"up",to:"reply-8",at:"short-reply",pass:"ride",x:640,land:[500,GROUND_Y],
          ready:()=>{const w=zoneWorld("pro-05");return w.short.includes("trunk")||w.solved.includes("reply-short")},
          needMsg:"這台升降籠要從回信室那一邊放下來。"}
      ],
      "rest":[{id:"exit",dir:"up",to:"trunk-hall",at:"to-rest",kind:"door"}],
      "trial-field":[{id:"fromHall",dir:"up",to:"trunk-hall",at:"to-trial",pass:"ride",stopOnly:true,x:165,land:[290,GROUND_Y]}]
    }
  });
})();
